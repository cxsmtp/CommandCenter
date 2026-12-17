/**
 * Salesforce, read straight from its API: the opportunities Kendra's POVs link to (stage, amount, close date, owner…),
 * the same fields the opportunities report brings in, without anyone exporting a report.
 *
 * Off until an Admin sets it up (Settings → Salesforce → Salesforce API). It uses a Salesforce connected app with the
 * OAuth 2.0 client credentials flow: the app's consumer key and secret, and a "Run As" user whose access decides what
 * Kendra may read. Kendra only reads (SOQL queries on Opportunity); it never writes to Salesforce this way.
 *
 * The secret is sealed with the instance key and never goes to the browser. A change that does not sign in goes back to
 * the last settings that did.
 */
import { fail } from './db.js';

export const SF_API_VERSION = 'v61.0';
const FIELDS = ['Id', 'Name', 'Account.Name', 'StageName', 'Amount', 'CloseDate', 'Probability', 'ForecastCategoryName', 'NextStep', 'Owner.Name', 'Type', 'LastActivityDate'];
const BATCH = 150; // ids per query, well inside SOQL's length limit

/** https://acme.my.salesforce.com from what an Admin pastes (with or without https://, a path, or a Lightning host). */
export function instanceOf(value) {
  const s = String(value ?? '').trim();
  if (!s) return '';
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    throw fail(400, 'The Salesforce address is like https://yourcompany.my.salesforce.com.');
  }
  if (u.protocol !== 'https:') throw fail(400, 'Salesforce is reached over https.');
  const host = u.hostname.toLowerCase().replace(/\.lightning\.force\.com$/, '.my.salesforce.com');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.(salesforce\.com|force\.com|cloudforce\.com|salesforce\.mil|sfcrmproducts\.cn)$/.test(host)) throw fail(400, 'That is not a Salesforce address: it is like https://yourcompany.my.salesforce.com.');
  return `https://${host}`;
}

/** A SOQL string literal. */
const lit = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** One Opportunity row as the record the report import makes. */
export function recordOf(row) {
  const rec = { id: String(row.Id ?? ''), name: String(row.Name ?? ''), account: String(row.Account?.Name ?? '') };
  if (row.StageName) rec.stage = String(row.StageName);
  if (row.ForecastCategoryName) rec.forecast = String(row.ForecastCategoryName);
  if (row.NextStep) rec.nextStep = String(row.NextStep).slice(0, 500);
  if (row.Owner?.Name) rec.owner = String(row.Owner.Name);
  if (row.Type) rec.type = String(row.Type);
  if (row.CloseDate) rec.closeDate = String(row.CloseDate).slice(0, 10);
  if (row.LastActivityDate) rec.lastActivity = String(row.LastActivityDate).slice(0, 10);
  if (Number.isFinite(row.Amount)) rec.amount = { value: row.Amount, currency: String(row.CurrencyIsoCode ?? '') };
  if (Number.isFinite(row.Probability)) rec.probability = row.Probability;
  return rec;
}

export class SfApi {
  #settings;
  #open;
  #fetch;
  #token = null;
  constructor({ settings, open, fetchFn = null }) {
    this.#settings = settings;
    this.#open = open;
    this.#fetch = fetchFn;
  }

  get ready() {
    const s = this.#settings();
    return Boolean(s.enabled && s.instanceUrl && s.clientId && s.clientSecret);
  }

  forget() {
    this.#token = null;
  }

  async #call(url, init = {}) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 30_000);
    try {
      return await (this.#fetch ?? globalThis.fetch)(url, { ...init, signal: ctl.signal });
    } catch (error) {
      throw fail(502, `Salesforce did not answer: ${error.name === 'AbortError' ? 'no answer in 30 seconds' : error.message}`);
    } finally {
      clearTimeout(t);
    }
  }

  /** An access token from the connected app (client credentials), kept until Salesforce refuses it. */
  async token(s = this.#settings(), { fresh = false } = {}) {
    if (!s.instanceUrl || !s.clientId || !s.clientSecret) throw fail(400, 'Give the Salesforce address, the connected app’s consumer key and its consumer secret.');
    if (this.#token && !fresh && this.#token.for === `${s.instanceUrl}|${s.clientId}`) return this.#token;
    const r = await this.#call(`${s.instanceUrl}/services/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: s.clientId, client_secret: this.#open(s.clientSecret) }).toString(),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) {
      const why = j.error_description || j.error || `HTTP ${r.status}`;
      throw fail(r.status === 400 || r.status === 401 ? 401 : 502, `Salesforce refused the sign-in: ${why}. Check the consumer key and secret, that the connected app has the client credentials flow on, and its Run As user.`);
    }
    this.#token = { access: j.access_token, base: j.instance_url || s.instanceUrl, for: `${s.instanceUrl}|${s.clientId}` };
    return this.#token;
  }

  /** A SOQL query, every page of it. */
  async query(soql, s = this.#settings()) {
    let tok = await this.token(s);
    let url = `${tok.base}/services/data/${SF_API_VERSION}/query?q=${encodeURIComponent(soql)}`;
    const rows = [];
    for (let page = 0; url && page < 50; page++) {
      let r = await this.#call(url, { headers: { Authorization: `Bearer ${tok.access}`, Accept: 'application/json' } });
      if (r.status === 401) {
        tok = await this.token(s, { fresh: true });
        r = await this.#call(url, { headers: { Authorization: `Bearer ${tok.access}`, Accept: 'application/json' } });
      }
      const j = await r.json().catch(() => null);
      if (!r.ok) throw fail(r.status === 403 ? 403 : 502, `Salesforce refused the query: ${(Array.isArray(j) ? j[0]?.message : j?.message) || `HTTP ${r.status}`}`);
      rows.push(...(j.records ?? []));
      url = j.done || !j.nextRecordsUrl ? '' : `${tok.base}${j.nextRecordsUrl}`;
    }
    return rows;
  }

  /** Signs in and reads one opportunity: whether these settings work, and as whom. */
  async test(s = this.#settings()) {
    this.forget();
    const rows = await this.query('SELECT Id FROM Opportunity LIMIT 1', s);
    return { ok: true, sample: rows.length };
  }

  /** The opportunities with these IDs (15 or 18 characters), as report records. */
  async opportunities(ids) {
    const want = [...new Set(ids.filter((x) => /^006[A-Za-z0-9]{12}([A-Za-z0-9]{3})?$/.test(x)))];
    const out = [];
    for (let i = 0; i < want.length; i += BATCH) {
      const part = want.slice(i, i + BATCH);
      const rows = await this.query(`SELECT ${FIELDS.join(', ')} FROM Opportunity WHERE Id IN (${part.map(lit).join(', ')})`);
      out.push(...rows.map(recordOf));
    }
    return out;
  }
}
