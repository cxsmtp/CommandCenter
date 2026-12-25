/**
 * What the SE should put right in Salesforce, from what Kendra knows (Kendra reads Salesforce; it does not write to
 * it). Each item: { key, field (Salesforce's name), salesforce (what it says), kendra (the value to put), why }.
 *   - the toolchain fields, where Kendra knows tools Salesforce does not have
 *   - Success Criteria Met, from the POV's success criteria
 *   - Technical status and next steps, drafted from the latest meeting notes and open tasks, in the team's own form
 *     ("8Dec26HG: …"), when Salesforce's is empty or older than Kendra's latest notes
 */
import { TOOLCHAIN, toolchainFromSalesforce } from './toolchain.js';
import { techNoteDate, techFlagsOf, techTagsLost } from './salesforce.js';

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

/** The POV has its APMA in Kendra (POV plan & APMA). */
export const hasApma = (opp) => Boolean(opp?.apma && (opp.apma.overall || opp.apma.date || opp.apma.file || (opp.apma.dimensions ?? []).some((x) => x.current || x.desired)));

// The tag line every "Technical status and next steps" starts with, as the team writes it by default.
export const TECH_TAGS = [['Demo', 'progress'], ['POV', 'progress'], ['APMA', 'progress'], ['CONF', 'done'], ['T&R', 'progress'], ['AI', 'progress'], ['DA', 'progress'], ['Fusion', 'progress']];
const TAG_MARK = { done: '✅', progress: '🕓', no: '❌', na: 'N/A' };
/**
 * The tag line for a POV: the tags as the SE last set them in Salesforce (the default ones where none is set), with
 * what Kendra knows put right: POV ✅ once the POV is completed, won or lost (🕓 before); Demo ✅ once Solution Demos is
 * ticked in Salesforce; APMA ✅ once Kendra has the APMA; T&R ✅ once Triage and Remediation Assist are proven in the POV
 * (their criteria met), Fusion ✅ once Fusion SAST is. Tags the SE added of their own are kept, after the default ones.
 */
export function techTagLine(opp, sf = opp?.salesforce ?? {}) {
  const had = techFlagsOf(sf.techStatus) ?? {};
  const state = new Map(TECH_TAGS.map(([name, def]) => [name, had[name.toUpperCase()] ?? def]));
  for (const [k, v] of Object.entries(had)) if (!TECH_TAGS.some(([n]) => n.toUpperCase() === k)) state.set(k, v);
  state.set('POV', ['completed', 'won', 'lost'].includes(opp?.stage) ? 'done' : 'progress');
  // Demo: ✅ once the Demo task is completed in Salesforce (or Solution Demos ticked), 🕓 while it is open.
  if (sf.demoTask) state.set('Demo', sf.demoTask.done ? 'done' : 'progress');
  if (sf.demos === true) state.set('Demo', 'done');
  // RFP / RFI: only when the opportunity has such a task; ✅ once completed, 🕓 while open.
  if (sf.rfpTask) {
    const key = ['RFP/RFI', 'RFP', 'RFI'].find((k) => state.has(k)) ?? 'RFP/RFI';
    state.set(key, sf.rfpTask.done ? 'done' : 'progress');
  }
  if (hasApma(opp)) state.set('APMA', 'done');
  // Proven in the POV: every success criterion of those capabilities met (at least one on the POV).
  const proven = (ids) => {
    const cs = (opp?.criteria ?? []).filter((c) => ids.includes(c.capabilityId || c.capRef) && c.status !== 'na');
    return cs.length > 0 && cs.every((c) => c.status === 'met');
  };
  if (proven(['ai-triage', 'ai-remediation'])) state.set('T&R', 'done');
  if (proven(['fusion'])) state.set('Fusion', 'done');
  return [...state].map(([n, v]) => `${n}${TAG_MARK[v] ?? '🕓'}`).join(' ');
}
/** The text without its tag line (the first line, when it holds two tags or more). */
const withoutTags = (text) => {
  const lines = String(text ?? '').split(/\n/);
  const first = lines.findIndex((l) => l.trim());
  return first >= 0 && techFlagsOf(lines[first]) ? lines.slice(first + 1).join('\n').replace(/^\s*\n/, '') : String(text ?? '');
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
    // Always starting with the tag line (Demo🕓 POV🕓 APMA🕓 CONF✅ T&R🕓 AI🕓 DA🕓 Fusion🕓), put right from what Kendra knows.
    // A tag line that lost its emoji on the way (an .xls export) is left as it is: Kendra cannot tell its states.
    const tags = techTagsLost(sf.techStatus) ? '' : techTagLine(opp, sf);
    const body = withoutTags(sf.techStatus);
    const newNote = met && (!sfAt || sfAt < met.date);
    // Wrong when a tag is missing or in another state (the spacing the SE writes it with does not matter).
    const want = techTagsLost(sf.techStatus) ? {} : techFlagsOf(tags) ?? {};
    const has = techFlagsOf(String(sf.techStatus ?? '').split(/\n/).find((l) => l.trim()) ?? '') ?? {};
    const tagsWrong = Object.entries(want).some(([k, v]) => has[k] !== v);
    if (newNote || tagsWrong) {
      let line = '';
      if (newNote) {
        const open = (opp.tasks ?? []).filter((t) => !t.done).slice(0, 3).map((t) => t.title);
        const next = [met.ourNext, ...open].filter(Boolean).map((x) => short(x, 120));
        line = `${techStamp(met.date, ownerName)}: ${short(met.did || met.notes, 300)}${next.length ? ` Next: ${next.join('; ')}.` : ''}`;
      }
      const why = [newNote ? `${sfAt ? `Salesforce’s latest note is from ${sfAt}` : 'Salesforce has no dated note'}; Kendra has the ${met.title || 'meeting'} of ${met.date}` : '', tagsWrong ? `the tag line should read ${tags}` : ''].filter(Boolean).join('; ');
      out.push({ key: 'tech', field: 'Technical status and next steps', salesforce: sf.techStatus ?? '', kendra: [tags, line, body].filter((x) => String(x).trim()).join('\n'), why });
    }
  }
  return out;
}
