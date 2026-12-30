// The Salesforce helper's rules: how it recognises each Salesforce page and how long it waits. Kendra sends them with
// every read, so a change here reaches every installed helper (1.9.0 and later) without a new zip. Data only: the
// helper compiles the patterns itself, and what it may fetch (report exports, export=1, on Salesforce hosts) stays fixed
// in the helper, out of reach of any rule.
export const HELPER_RULES = {
  version: 1,
  // A tab address on Salesforce's (or the identity provider's) sign-in and verification pages.
  verify: '/_ui/identity/verification|/login|/secur/|identity/verification|/saml|okta',
  // What the Salesforce tab shows, checked in this order against its title and text.
  pages: [
    ['limit', 'can.?t send you a verification code|too many verifications|try again later'],
    ['denied', 'insufficient privileges|do(?:n.?t| not) have (?:the )?(?:access|permission)|data not available|report (?:was )?not found|can.?t (?:view|access) (?:this|the) report'],
    ['code', 'verification code|verify your identity|enter (the )?code'],
    ['signin', 'log ?in|sign ?in|password|okta'],
  ],
  // Sign-ins or codes Salesforce may ask for in one read before the helper stops (so it never sends more codes).
  maxCodes: 2,
  // How long the helper waits for the sign-in or code in the Salesforce tab.
  waitMinutes: 10,
  // While it waits: how often it looks at the tab, and how often it quietly asks for the file (no redirect followed).
  tabPollMs: 2000,
  quietPollSeconds: 10,
  // After a page loads in the tab: how long before reading what it shows.
  peekDelayMs: 800,
  // Files fetched side by side (1.11.0 and later).
  lanes: 4,
};

/** The helper Kendra builds (the download): 1.9.0 and later take these rules. */
export const HELPER_VERSION = '1.11.0';
/**
 * The oldest helper a read still runs with. An older helper that works is never stopped or nagged: it reads as it
 * always did, with its own built-in rules. Raised only when a change to the helper's own code is truly needed.
 */
export const HELPER_MIN = '1.8.0';
