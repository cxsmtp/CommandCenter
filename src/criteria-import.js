/**
 * Success criteria from the customer: read from what they sent (a spreadsheet, a CSV, or lines pasted from an email or
 * a document), each with the business goal it serves, and its words read for the Checkmarx One capability that would
 * prove it in the tenant.
 *
 * Kendra only suggests: the SE decides, on the criteria page, whether a criterion is tracked automatically (proven by
 * the tenant's evidence) or kept manual (marked completed by hand once shown).
 */
import { text } from './db.js';
import { evidencePhrases, evidenceSentence } from './wording.js';
import { measurable } from './measurable.js';

/** Column names a customer's sheet may use, for each thing Kendra keeps. */
const COLUMNS = {
  title: /^(success\s*)?(criteri(on|a)|requirement|use\s*case|test(\s*case)?|item|title|name|what|description|success\s*criteria)$/i,
  statement: /^(details?|description|notes?|acceptance(\s*criteria)?|how(\s*to\s*test)?|expected(\s*result)?|measure(ment)?|comments?)$/i,
  goal: /^(business\s*)?(goal|objective|outcome|driver|theme|category|area)s?$/i,
  priority: /^(priority|must|importance|mandatory|required|must\s*have|moscow|weight)$/i,
};

/** Words in the customer's sheets that mean must-have, or nice to have. */
const MUST = /^(must|must[\s-]*have|mandatory|required|high|critical|p0|p1|yes|y|1|true|key)$/i;
const NICE = /^(nice|nice[\s-]*to[\s-]*have|optional|should|could|low|medium|p2|p3|no|n|0|false|wish)$/i;

/**
 * Rows of a table (the first one its header, when it names a criterion column), or the lines of pasted text, as
 * criteria: { title, statement, goalText, priority }. Bullets, numbering and blank lines are dropped.
 */
export function readCriteria({ table = null, pasted = '' } = {}) {
  const out = [];
  if (Array.isArray(table) && table.length) {
    const head = (table[0] ?? []).map((h) => String(h ?? '').trim());
    const col = Object.fromEntries(Object.entries(COLUMNS).map(([k, re]) => [k, head.findIndex((h) => re.test(h))]));
    // A column cannot be two things: a "Description" column is the criterion when there is no other.
    if (col.statement === col.title) col.statement = -1;
    const hasHead = col.title >= 0;
    const rows = hasHead ? table.slice(1) : table;
    for (const r of rows) {
      const cell = (i) => (i >= 0 ? String(r[i] ?? '').trim() : '');
      const title = hasHead ? cell(col.title) : String(r.find((x) => String(x ?? '').trim()) ?? '').trim();
      if (!title) continue;
      out.push({ title, statement: hasHead ? cell(col.statement) : '', goalText: hasHead ? cell(col.goal) : '', priority: priorityOf(hasHead ? cell(col.priority) : '') });
    }
  } else {
    for (const line of String(pasted ?? '').split(/\r?\n/)) {
      // "1.", "1)", "a.", "-", "*", "•", "[ ]", "☐" at the start of a line are list marks, not words.
      const t = line.replace(/^\s*(?:[-*•·▪◦–—]|\[\s?[xX ]?\s?\]|[☐☑✓✔]|\(?\d{1,3}[.)]|\(?[a-zA-Z][.)](?=\s))\s*/, '').trim();
      if (t.length < 3) continue;
      // "Must: …" or "… (nice to have)"
      const tag = /^\s*(must(?:[\s-]*have)?|nice(?:[\s-]*to[\s-]*have)?|optional|mandatory)\s*[:–-]\s*/i.exec(t) ?? /\s*[([](must(?:[\s-]*have)?|nice(?:[\s-]*to[\s-]*have)?|optional|mandatory)[)\]]\s*$/i.exec(t);
      const title = tag ? t.replace(tag[0], '').trim() : t;
      if (title.length < 3) continue;
      out.push({ title, statement: '', goalText: '', priority: priorityOf(tag?.[1] ?? '') });
    }
  }
  const seen = new Set();
  return out
    .map((c) => ({ title: text(c.title.charAt(0).toUpperCase() + c.title.slice(1), 300), statement: text(c.statement, 200), goalText: text(c.goalText, 120), priority: c.priority }))
    .filter((c) => c.title && !seen.has(c.title.toLowerCase()) && seen.add(c.title.toLowerCase()))
    .slice(0, 200);
}

function priorityOf(v) {
  const s = String(v ?? '').trim();
  if (MUST.test(s)) return 'must';
  if (NICE.test(s)) return 'nice';
  return 'must';
}

/** How customers say it, beyond the capability's own keywords. */
const SAYINGS = {
  sast: ['static code', 'code scanning', 'source code scan', 'scan our code', 'scan the code', 'code vulnerabilities', 'sql injection', 'xss', 'owasp top 10', 'languages', 'scan source code'],
  sca: ['open-source', 'third party', 'libraries', 'vulnerable packages', 'vulnerable dependencies', 'transitive'],
  secrets: ['secrets', 'tokens in code', 'passwords in code', 'leaked keys'],
  iac: ['infrastructure as code', 'misconfiguration', 'cloud templates'],
  containers: ['containers', 'docker images', 'base image', 'container images'],
  apisec: ['apis', 'api inventory', 'api discovery'],
  dast: ['dynamic testing', 'running application', 'web application scan', 'authenticated scan'],
  'dev-assist': ['in the ide', 'as code is written', 'ai coding assistant', 'ai-generated code', 'ai generated code'],
  'ai-remediation': ['auto fix', 'automatic fix', 'fix suggestions', 'pull request with the fix', 'remediation guidance'],
  'ai-triage': ['prioritise', 'prioritize', 'exploitable', 'reachability'],
  sbom: ['software bill of materials', 'bill of materials'],
  policy: ['fail the build', 'block the build', 'quality gate', 'security gate', 'break builds'],
  analytics: ['reports', 'reporting', 'executive report', 'trend', 'compliance report'],
  'risk-orchestration': ['single view', 'one view', 'correlat', 'unified view', 'single pane'],
  arm: ['application risk', 'business criticality', 'risk ranking'],
  webhook: ['every pull request', 'each pull request', 'on every commit', 'scan on commit', 'pr scan', 'merge request'],
  'scheduled-scans': ['nightly', 'weekly scan', 'on a schedule'],
  sso: ['single sign-on', 'single sign on', 'ad integration', 'active directory'],
  rbac: ['role-based', 'role based', 'access control'],
  jira: ['tickets', 'ticketing'],
  'triage-workflow': ['mark false positives', 'triage results', 'result states'],
  speed: ['scan duration', 'scan speed', 'how long a scan takes', 'false positives', 'accuracy'],
  malicious: ['malware', 'malicious', 'typosquatting'],
  'llm-scanner': ['llm', 'prompt injection'],
  aisc: ['ai models', 'models used', 'ai components'],
};

function wordIn(hay, needle) {
  const n = String(needle).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return n.length > 1 && new RegExp(`(^|[^a-z0-9])${n}`, 'i').test(hay);
}

/**
 * The capability that would prove these words in the tenant: the best match among the catalogue's capabilities (their
 * keywords, their name, and how customers say it), with the words that matched, the sentence that says what proves it,
 * any condition the tenant cannot judge ("20 repositories": the SE checks it), and up to two others to pick instead.
 * `null` when no capability's words are in them.
 */
export function trackingFor(words, catalog) {
  const hay = ` ${String(words ?? '').toLowerCase()} `;
  if (hay.trim().length < 3) return null;
  const scored = [];
  for (const cap of catalog.list()) {
    const terms = [...new Set([...(cap.detect?.keywords ?? []), String(cap.name ?? '').replace(/\s*\(.*\)$/, ''), ...(SAYINGS[cap.id] ?? [])].map((t) => String(t).toLowerCase().trim()).filter((t) => t.length > 1))];
    const hits = terms.filter((t) => wordIn(hay, t));
    if (!hits.length) continue;
    // Longer, more specific words count for more ("static analysis" over "sast"); a matched name counts twice.
    const score = hits.reduce((n, t) => n + Math.min(t.length, 24) + (t === String(cap.name).toLowerCase() ? 8 : 0), 0);
    scored.push({ cap, hits, score });
  }
  if (!scored.length) return null;
  scored.sort((a, b) => b.score - a.score || (evidencePhrases(b.cap).length ? 1 : 0) - (evidencePhrases(a.cap).length ? 1 : 0));
  const pick = ({ cap, hits }) => ({ capabilityId: cap.id, name: cap.name, provable: evidencePhrases(cap).length > 0, matched: hits.slice(0, 4), sentence: evidenceSentence(cap) });
  return { ...pick(scored[0]), condition: measurable({ title: String(words ?? '') }), others: scored.slice(1, 3).map(pick) };
}

/** The tracking Kendra can offer for a criterion the SE has not decided on: typed in, or from the customer. */
export function trackingOffer(c, catalog) {
  if (c.capabilityId || c.capRef) return null;
  const t = trackingFor([c.title, c.statement].filter(Boolean).join(' · '), catalog);
  // Kept manual by the SE: still offered in the criterion's sheet (they may change their mind), not on the page.
  return t && t.provable ? { ...t, manual: c.tracking === 'manual' } : null;
}

/**
 * The business goal a customer's goal words mean: one the POV has, or one from the bank, by its title (or key). An
 * empty match means "a new business goal in their words" when there are words, none when there are not.
 */
export function goalFor(goalText, { povGoals = [], bankGoals = [] } = {}) {
  const t = String(goalText ?? '').trim().toLowerCase();
  if (!t) return '';
  const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const nt = norm(t);
  for (const g of [...povGoals, ...bankGoals]) if (g.key === t || norm(g.title) === nt) return g.key;
  // Most of the words the same ("Secure the supply chain" and "Secure the software supply chain").
  const words = new Set(nt.split(' ').filter((w) => w.length > 3));
  let best = { key: '', share: 0 };
  for (const g of [...povGoals, ...bankGoals]) {
    const gw = norm(g.title).split(' ').filter((w) => w.length > 3);
    if (!gw.length || !words.size) continue;
    const share = gw.filter((w) => words.has(w)).length / Math.max(gw.length, words.size);
    if (share > best.share) best = { key: g.key, share };
  }
  return best.share >= 0.6 ? best.key : '';
}

/** The key of a business goal in the team's own words. */
export const ownGoalKey = (title) => `own-${String(title ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'goal'}`;
