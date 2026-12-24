/**
 * What the SE should put right in Salesforce, from what Kendra knows (Kendra reads Salesforce; it does not write to
 * it). Each item: { key, field (Salesforce's name), salesforce (what it says), kendra (the value to put), why }.
 *   - the toolchain fields, where Kendra knows tools Salesforce does not have
 *   - Success Criteria Met, from the POV's success criteria
 *   - Technical status and next steps, drafted from the latest meeting notes and open tasks, in the team's own form
 *     ("8Dec26HG: …"), when Salesforce's is empty or older than Kendra's latest notes
 */
import { TOOLCHAIN, toolchainFromSalesforce } from './toolchain.js';
import { techNoteDate } from './salesforce.js';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SF_FIELD = { scm: 'Source Repository', ide: 'IDE', feedback: 'Bug tracking', cicd: 'Build management' };
const initials = (name) => String(name ?? '').split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).slice(0, 3).join('');
const short = (s, n) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trim()}…` : t;
};

/** "8Dec26HG" for a day and a person. */
export const techStamp = (day, name) => {
  const [y, m, d] = String(day).split('-').map(Number);
  return `${d}${MON[m - 1]}${String(y).slice(2)}${initials(name)}`;
};

export function sfUpdatesOf(opp, { ownerName = '', now = Date.now() } = {}) {
  const sf = opp?.salesforce;
  if (!sf) return [];
  const out = [];
  // The toolchain: tools Kendra knows (the SE's discovery) that the Salesforce field does not name.
  const there = toolchainFromSalesforce(sf) ?? {};
  for (const c of TOOLCHAIN) {
    if (!SF_FIELD[c.key] || !(c.key === 'feedback' ? 'bugTracking' in sf : c.key === 'cicd' ? 'build' in sf : c.key in sf)) continue;
    const ours = opp.toolchain?.[c.key]?.tools ?? [];
    const theirs = there[c.key]?.tools ?? [];
    const missing = ours.filter((t) => !theirs.includes(t));
    if (missing.length) {
      const now = sf[c.key === 'feedback' ? 'bugTracking' : c.key === 'cicd' ? 'build' : c.key] ?? '';
      out.push({ key: `tool-${c.key}`, field: SF_FIELD[c.key], salesforce: now, kendra: [...new Set([...String(now).split(/;\s*/).filter(Boolean), ...missing])].join('; '), why: `Kendra’s toolchain has ${missing.join(', ')}` });
    }
  }
  if ('languages' in sf && opp.toolchain?.languages) {
    const norm = (s) => String(s ?? '').toLowerCase().split(/[;,]\s*/).map((x) => x.trim()).filter(Boolean);
    const missing = norm(opp.toolchain.languages).filter((l) => !norm(sf.languages).includes(l));
    if (missing.length) out.push({ key: 'tool-languages', field: 'Development languages', salesforce: sf.languages ?? '', kendra: [...new Set([...String(sf.languages ?? '').split(/;\s*/).filter(Boolean), ...opp.toolchain.languages.split(/,\s*/).filter(Boolean)])].join('; '), why: `Kendra has ${missing.join(', ')}` });
  }
  // Success Criteria Met, from the criteria: Yes when every must-have is met; No once the POV is over with one not met.
  const must = (opp.criteria ?? []).filter((c) => c.priority !== 'nice' && c.status !== 'na');
  if ('successMet' in sf && must.length) {
    const met = must.filter((c) => c.status === 'met').length;
    const over = ['completed', 'won', 'lost'].includes(opp.stage);
    const want = met === must.length ? 'Yes' : over ? 'No' : '';
    if (want && String(sf.successMet ?? '').trim().toLowerCase() !== want.toLowerCase()) out.push({ key: 'success', field: 'Success Criteria Met', salesforce: sf.successMet ?? '', kendra: want, why: `${met} of ${must.length} must-have success criteria met in Kendra` });
  }
  // Technical status and next steps: from the latest meeting with notes, and the open tasks.
  if ('techStatus' in sf && ['pov', 'technical', 'discovery', 'completed'].includes(opp.stage)) {
    const today = new Date(now).toISOString().slice(0, 10);
    const met = (opp.sessions ?? []).filter((s) => s.date && s.date <= today && (s.did || s.notes)).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    const sfAt = techNoteDate(sf.techStatus);
    if (met && (!sfAt || sfAt < met.date)) {
      const open = (opp.tasks ?? []).filter((t) => !t.done).slice(0, 3).map((t) => t.title);
      const next = [met.ourNext, ...open].filter(Boolean).map((x) => short(x, 120));
      const line = `${techStamp(met.date, ownerName)}: ${short(met.did || met.notes, 300)}${next.length ? ` Next: ${next.join('; ')}.` : ''}`;
      out.push({ key: 'tech', field: 'Technical status and next steps', salesforce: sf.techStatus ?? '', kendra: `${line}${sf.techStatus ? `\n${sf.techStatus}` : ''}`, why: `${sfAt ? `Salesforce’s latest note is from ${sfAt}` : 'Salesforce has no dated note'}; Kendra has the ${met.title || 'meeting'} of ${met.date}` });
    }
  }
  return out;
}
