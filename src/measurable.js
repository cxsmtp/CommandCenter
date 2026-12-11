/**
 * Whether a success criterion asks for more than "the capability was used": a number, a share, a time, "every"
 * repository, "under" or "at least" something. Checkmarx One shows that a capability was used; it does not judge such a
 * condition, so the tenant's evidence is not enough on its own: the SE checks the condition and confirms.
 *
 * Returns the words that make it measurable (for the line shown to the SE), or '' when there are none.
 */
import { PROVEN } from './wording.js';

const UNITS = '%|percent|per\\s*cent|repos?|repositor(?:y|ies)|projects?|scans?|apps?|applications?|services?|pipelines?|builds?|branches|pull\\s*requests?|prs?|merge\\s*requests?|teams?|developers?|devs?|users?|engineers?|findings?|results?|vulnerabilit(?:y|ies)|vulns?|issues?|tickets?|secrets?|packages?|dependencies|images?|containers?|endpoints?|apis?|languages?|lines?|loc|kloc|seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|x|times';
const RULES = [
  // A count or a share: "20 repositories", "under 10%", "3 pipelines", "within 15 minutes".
  new RegExp(`\\b\\d+(?:[.,]\\d+)?\\s*(?:${UNITS})(?![a-z])`, 'i'),
  // A comparison with a number: "at least 5", "less than 2", "below 10", "reduce by 30".
  /\b(?:at\s+least|at\s+most|no\s+more\s+than|more\s+than|less\s+than|fewer\s+than|under|below|above|over|within|up\s+to|reduc(?:e|es|ed|ing)\s+(?:\w+\s+){0,3}by|cut\s+(?:\w+\s+){0,3}by|improv(?:e|es|ed|ing)\s+(?:\w+\s+){0,3}by|increas(?:e|es|ed|ing)\s+(?:\w+\s+){0,3}by)\s*[<>≤≥~]?\s*\d/i,
  /[<>≤≥]\s*=?\s*\d/,
  // Everything of a kind: "every repository", "all pipelines", "100% of projects".
  /\b(?:every|all(?:\s+of)?(?:\s+the)?|each|100\s*%\s*of)\s+(?:our\s+|their\s+|the\s+)?(?:critical\s+|main\s+|in-scope\s+|production\s+)?(?:repos?|repositor(?:y|ies)|projects?|apps?|applications?|services?|pipelines?|builds?|branches|pull\s*requests?|prs?|merge\s*requests?|teams?|developers?|languages?|business\s+units?|scans?|findings?|vulnerabilit(?:y|ies))\b/i,
  // A rate or a quality bar.
  /\bfalse[\s-]*positives?\s*(?:rate|ratio|below|under|<|of)\b|\b(?:zero|no)\s+(?:false[\s-]*positives?|critical|high)\b|\baccuracy\s+of\b/i,
];

/** The criterion's own words: its title, the customer's statement and what is tested (Kendra's added sentence aside). */
const wordsOf = (c) => [c.title, c.statement, String(c.test ?? '').replace(PROVEN, '')].filter(Boolean).join(' · ');

export function measurable(c) {
  const words = wordsOf(c);
  for (const re of RULES) {
    const m = re.exec(words);
    if (m) return m[0].trim().replace(/\s+/g, ' ');
  }
  return '';
}
