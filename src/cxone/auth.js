// Taken from CxMissionZero (cxsmtp/CxDetectionDateBaseReminder, src/cxone/auth.js).
import { networkReason } from './client.js';
import { checkServiceUrl, scrubText } from './endpoints.js';
/**
 * Checkmarx One authentication.
 *
 * An API key is exchanged for a short-lived access token using the OIDC
 * refresh-token grant against the tenant's realm, with the well-known
 * `ast-app` public client.  Tokens are cached until shortly before expiry.
 */

export { decodeApiKey } from './endpoints.js';

const EXPIRY_SKEW_MS = 30_000;

export class AuthError extends Error {
  constructor(message, status = 401) {
    // Whatever the IAM host answered, no token or key ever reaches a message or a log.
    super(scrubText(message));
    this.name = 'AuthError';
    this.status = status;
  }
}

export class TokenProvider {
  #connection;
  #token = null;
  #expiresAt = 0;
  #inFlight = null;

  /** @param {{tokenUrl: string, apiKey: string}} connection */
  constructor(connection) {
    this.#connection = connection;
  }

  /** Drop the cached token; the next call re-authenticates. */
  reset() {
    this.#token = null;
    this.#expiresAt = 0;
    this.#inFlight = null;
  }

  async getToken() {
    if (this.#token && Date.now() < this.#expiresAt) return this.#token;
    // Collapse concurrent refreshes into a single token request.
    this.#inFlight ??= this.#fetchToken().finally(() => {
      this.#inFlight = null;
    });
    return this.#inFlight;
  }

  async #fetchToken() {
    const { apiKey } = this.#connection;
    if (!this.#connection.tokenUrl) throw new AuthError('No Checkmarx One IAM URL is configured for this session.');
    if (!apiKey) throw new AuthError('No Checkmarx One API key is configured for this session.');
    // The key goes only to a checked address: https, a real host, never a metadata or link-local one.
    let tokenUrl;
    try {
      tokenUrl = checkServiceUrl(this.#connection.tokenUrl, 'IAM URL');
    } catch (error) {
      throw new AuthError(error.message, 400);
    }

    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: 'ast-app',
      refresh_token: apiKey,
    });

    let response;
    try {
      response = await fetch(tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(60_000),
      });
    } catch (error) {
      throw Object.assign(new AuthError(`Could not reach the Checkmarx One IAM host at ${new URL(tokenUrl).host}: ${networkReason(error)}.`, 502), { cause: error, kind: 'unreachable' });
    }

    if (!response.ok) {
      const detail = scrubText((await response.text().catch(() => '')).slice(0, 300));
      const hint =
        response.status === 400 || response.status === 401
          ? 'The API key is invalid, revoked or expired.'
          : detail;
      // The answer's own words (and status) say which of several reasons it was: src/troubleshoot.js.
      // Which it is, from Checkmarx One's own answer: the tenant switched off (or gone), or the key itself.
      const kind = connectionProblem(response.status, detail);
      const said = {
        'tenant-disabled': `The Checkmarx One tenant is disabled (${response.status}: ${/realm not enabled/i.test(detail) ? 'Realm not enabled' : 'access denied'}). The key may be fine: ask for the tenant to be enabled again.`,
        'tenant-gone': `The Checkmarx One tenant does not exist any more (${response.status}): it was deleted or renamed.`,
        'key-invalid': `Checkmarx One refuses the API key (${response.status}): it was revoked, has expired, or belongs to another tenant. Paste a new key.`,
      }[kind];
      throw Object.assign(new AuthError(said ?? `Checkmarx One rejected the API key (${response.status} ${response.statusText}). ${hint}`.trim()), { httpStatus: response.status, detail, kind: kind ?? 'key-invalid' });
    }

    const data = await response.json();
    if (!data.access_token) throw new AuthError('Authentication response did not contain an access_token.');

    this.#token = data.access_token;
    const lifetimeMs = (Number(data.expires_in) || 600) * 1000;
    this.#expiresAt = Date.now() + Math.max(lifetimeMs - EXPIRY_SKEW_MS, 5_000);
    return this.#token;
  }
}

/**
 * Why Checkmarx One's sign-in refused: 'tenant-disabled' (the realm is switched off: "Realm not enabled", or access
 * denied for the whole realm), 'tenant-gone' (no such realm), or 'key-invalid' (the key revoked, expired, for another
 * tenant: invalid_grant, "Token is not active", "Session not active").
 */
export function connectionProblem(status, detail = '') {
  const d = String(detail);
  if (/realm\s+not\s+enabled|realm\s+is\s+disabled|tenant\s+(is\s+)?disabled/i.test(d)) return 'tenant-disabled';
  if (/realm\s+does\s+not\s+exist|realm\s+not\s+found/i.test(d) || status === 404) return 'tenant-gone';
  if (status === 403 && /access_denied/i.test(d) && !/invalid_grant|token/i.test(d)) return 'tenant-disabled';
  if ([400, 401, 403].includes(status)) return 'key-invalid';
  return null;
}
