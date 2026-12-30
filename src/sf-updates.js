/**
 * What the SE should put right in Salesforce, from what Kendra knows (Kendra reads Salesforce; it does not write to
 * it). Each item: { key, field (Salesforce's name), salesforce (what it says), kendra (the value to put), why }.
 *   - the toolchain fields, where Kendra knows tools Salesforce does not have
 *   - Success Criteria Met, from the POV's success criteria
 *   - Technical status and next steps, drafted from the latest meeting notes and open tasks, in the team's own form
 *     ("8Dec26HG: …"), when Salesforce's is empty or older than Kendra's latest notes
 */
import { TOOLCHAIN, toolchainFromSalesforce, sfToolOf, isNoTool, isGitlabCi } from './toolchain.js';
import { techNoteDate, techFlagsOf, techTagsLost, TECH_RETIRED, sfWhereOfField } from './salesforce.js';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SF_FIELD = { scm: 'Source Repository', ide: 'IDE', feedback: 'Bug tracking', cicd: 'Build management' };
const initials = (name) => String(name ?? '').split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).slice(0, 3).join('');
const short = (s, n) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trim()}…` : t;
};

/** "25 Dec 26 – AB": the start of the one-line update, the day and the SE's initials, as the process writes it. */
export const techStamp = (day, name) => {
  const [y, m, d] = String(day).split('-').map(Number);
  return `${d} ${MON[m - 1]} ${String(y).slice(2)} – ${initials(name)}`;
};

/** The POV has its APMA in Kendra (POV plan & APMA). */
export const hasApma = (opp) => Boolean(opp?.apma && (opp.apma.overall || opp.apma.date || opp.apma.file || (opp.apma.dimensions ?? []).some((x) => x.current || x.desired)));

// The status line every "Technical status and next steps" starts with (SFDC Technical Status Update process): the
// team's task codes, each with ✅ done, 🕓 planned or in progress, 🔶 a concern for the manager, ❌ tried and not
// successful (its reason in the one-line update). RFP only where the opportunity has one.
export const TECH_TAGS = [['Demo', 'progress'], ['POV', 'progress'], ['APMA', 'progress'], ['CONF', 'done'], ['FTR', 'progress'], ['AI', 'progress'], ['DA', 'progress']];
/** The codes of the process: the minimum expected on every opportunity, and RFP as the opportunity needs. */
export const TECH_CODES = [...TECH_TAGS.map(([n]) => n.toUpperCase()), 'RFP'];
/** What proves a code in the POV: its success criteria, every one met. */
export const TECH_PROOF = { FTR: ['fusion', 'ai-triage', 'ai-remediation'], AI: ['aisc', 'llm-scanner', 'mcp-scanner', 'skills-scanner'], DA: ['dev-assist', 'mcp'] };
const TAG_MARK = { done: '✅', progress: '🕓', concern: '🔶', no: '❌' };
const CODE_NAME = { DEMO: 'Demo', POV: 'POV', APMA: 'APMA', CONF: 'CONF', FTR: 'FTR', AI: 'AI', DA: 'DA', RFP: 'RFP' };
/** Codes written before the process (T&R and Fusion are FTR; RFP/RFI and RFI are RFP), as the process's codes. */
export function normalTags(had) {
  const out = { ...had };
  const old = ['T&R', 'FUSION'].filter((k) => k in out);
  if (old.length && !('FTR' in out)) {
    const v = old.map((k) => out[k]);
    out.FTR = v.includes('no') ? 'no' : v.includes('concern') ? 'concern' : v.every((x) => x === 'done') ? 'done' : 'progress';
  }
  for (const k of old) delete out[k];
  for (const k of TECH_RETIRED) delete out[k];
  for (const k of ['RFP/RFI', 'RFI']) if (k in out) {
    out.RFP ??= out[k];
    delete out[k];
  }
  return out;
}
/**
 * The status line for a POV, as the process wants it: the codes as the SE last set them in Salesforce (the defaults
 * where none is set), put right from what Kendra knows, and why. What the SE judged is kept: 🔶 (a concern for their
 * manager) and ❌ stay unless Kendra knows the code is done. Kendra sets:
 *   - POV ✅ once the POV is over (❌ when its result is unsuccessful), 🕓 while planned or running;
 *   - Demo ✅ once a Demo task the SE created is seen in Salesforce, ❌ while there is none (never from Solution Demos);
 *   - RFP ✅ / 🕓 by the RFP / RFI task, only where the opportunity has one;
 *   - APMA ✅ once Kendra has the APMA;
 *   - FTR, AI, DA ✅ once proven in the POV (every success criterion of their capabilities met), ❌ when the POV is
 *     over with one of them not met (the reason goes in the one-line update).
 * Codes marked N/A are left out (the line holds only the applicable codes); codes the SE added are kept.
 * @returns {{ line: string, changed: string[], reasons: string[] }}
 */
export function techTagPlan(opp, sf = opp?.salesforce ?? {}) {
  const had = normalTags(techFlagsOf(sf.techStatus) ?? {});
  const state = new Map(TECH_TAGS.map(([name, def]) => [name.toUpperCase(), had[name.toUpperCase()] ?? def]));
  for (const [k, v] of Object.entries(had)) if (!state.has(k)) state.set(k, v);
  const changed = [];
  const reasons = [];
  // The fact behind each tag Kendra sets, for the "Why" next to the suggestion.
  const facts = {};
  const judged = (k) => ['concern', 'no'].includes(state.get(k));
  const set = (k, v, why) => {
    if (state.get(k) === v) return;
    state.set(k, v);
    if (why) changed.push(why);
  };
  const over = ['completed', 'won', 'lost'].includes(opp?.stage);
  if (over) {
    set('POV', opp?.povResult === 'unsuccessful' ? 'no' : 'done', opp?.povResult === 'unsuccessful' ? 'POV completed, not successful' : 'POV completed');
    facts.POV = `the POV is ${opp.stage} in Kendra${opp?.povResult ? ` (result: ${opp.povResult})` : ''}`;
  } else if (!judged('POV')) {
    set('POV', 'progress');
    facts.POV = `the POV is not finished${opp?.endDate ? ` (it ends ${opp.endDate})` : ''}`;
  }
  if (over && opp?.povResult === 'unsuccessful') reasons.push('POV: not successful');
  // Demo is green once a Demo task the SE created is seen in Salesforce (whatever its status), and off (❌) while the
  // POV report, which holds Demo tasks, has none for the opportunity. Solution Demos (MEDDIC report) plays no part;
  // with no Demo task row in the report at all, Demo stays as the SE set it.
  if (sf.demoTask) {
    set('DEMO', 'done', 'demo done');
    facts.DEMO = `a Demo task is in Salesforce${sf.demoTask.subject ? ` (“${sf.demoTask.subject}”${sf.demoTask.status ? `, ${sf.demoTask.status}` : ''})` : ''}`;
  } else if (sf.demoTask === null && state.get('DEMO') !== 'na') {
    set('DEMO', 'no');
    facts.DEMO = 'the POV report has Demo tasks, but none on this opportunity';
    reasons.push('Demo: no Demo task in Salesforce');
  }
  if (sf.rfpTask) {
    if (sf.rfpTask.done) set('RFP', 'done', 'RFP completed');
    else if (!judged('RFP')) set('RFP', 'progress');
    facts.RFP = `the RFP task in Salesforce is ${sf.rfpTask.done ? 'completed' : sf.rfpTask.status ? `“${sf.rfpTask.status}”` : 'open'}`;
  }
  if (hasApma(opp)) {
    set('APMA', 'done', 'APMA done');
    facts.APMA = `the APMA is recorded in Kendra${opp.apma?.date ? ` (${opp.apma.date})` : ''}`;
  }
  for (const [k, ids] of Object.entries(TECH_PROOF)) {
    const cs = (opp?.criteria ?? []).filter((c) => ids.includes(c.capabilityId || c.capRef) && c.status !== 'na');
    if (!cs.length) continue;
    const miss = cs.filter((c) => c.status === 'not_met');
    const metN = cs.filter((c) => c.status === 'met').length;
    if (cs.every((c) => c.status === 'met') || (over && miss.length)) facts[k] = `${metN} of ${cs.length} ${CODE_NAME[k]} criteria met in Kendra${miss.length ? `; not met: ${miss.slice(0, 2).map((c) => c.title).join(', ')}` : ''}`;
    if (cs.every((c) => c.status === 'met')) set(k, 'done', `${CODE_NAME[k]} proven in the POV`);
    else if (over && miss.length) {
      set(k, 'no');
      reasons.push(`${CODE_NAME[k]}: ${miss.slice(0, 2).map((c) => c.title).join(', ')} not met`);
    }
  }
  const line = [...state].filter(([, v]) => v !== 'na').map(([k, v]) => `${CODE_NAME[k] ?? k}${TAG_MARK[v] ?? '🕓'}`).join(' ');
  return { line, changed, reasons, facts };
}
/** The status line alone (see techTagPlan). */
export const techTagLine = (opp, sf) => techTagPlan(opp, sf).line;
/** The text without its tag line (the first line, when it holds two tags or more). */
const withoutTags = (text) => {
  const lines = String(text ?? '').split(/\n/);
  const first = lines.findIndex((l) => l.trim());
  return first >= 0 && techFlagsOf(lines[first]) ? lines.slice(first + 1).join('\n').replace(/^\s*\n/, '') : String(text ?? '');
};

/** Tools of the Azure DevOps family: one "Azure DevOps (on-prem)" in Salesforce covers them all. */
const AZURE_DEVOPS = /^azure\s*(devops|pipelines?|repos|boards|artifacts|test\s*plans|devops\s*server|tfs)\b|^(tfs|team\s*foundation)/i;

/** Each tag that changes, from what to what, and the fact behind it: "Demo 🕓 → ❌: the POV report has … ". */
function tagWhy(want, has, facts, retiredOn) {
  const mark = (v) => TAG_MARK[v] ?? '🕓';
  const parts = Object.entries(want)
    .filter(([k, v]) => has[k] !== v)
    .map(([k, v]) => `${CODE_NAME[k] ?? k} ${k in has ? `${mark(has[k])} → ` : ''}${mark(v)}: ${facts[k] ?? (k in has ? 'as Kendra records it' : 'missing from the line, added as not started yet')}`);
  if (retiredOn.length) parts.push(`${retiredOn.join(', ')}: retired, taken off the line`);
  return parts.join(' · ');
}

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
    const field = c.key === 'feedback' ? 'bugTracking' : c.key === 'cicd' ? 'build' : c.key;
    const main = sf[field] ?? '';
    const now = sfToolOf(sf, field).text;
    // Salesforce's picklists have one Azure option, "Azure DevOps (on-prem)": it stands for every Azure DevOps tool
    // (Pipelines, Repos, Boards, Artifacts, Azure DevOps itself), so none of them is asked for on top of it.
    const azureThere = /azure\s*devops/i.test(String(now));
    // GitLab Runners, GitLab CI/CD and GitLab Pipelines are one tool; Salesforce's option for it is "GitLab Runners".
    const ci = (t) => c.key === 'cicd' && isGitlabCi(t);
    const ciThere = String(now).split(/;\s*/).some(ci);
    const missing = [...new Set(ours.filter((t) => !theirs.includes(t) && !(azureThere && AZURE_DEVOPS.test(t)) && !(ciThere && ci(t))).map((t) => (ci(t) ? 'GitLab Runners' : t)))];
    if (missing.length) {
      out.push({ key: `tool-${c.key}`, field: SF_FIELD[c.key], salesforce: now, kendra: [...new Set([...String(main).split(/;\s*/).filter((x) => x && !isNoTool(x)), ...missing])].join('; '), why: `Kendra’s toolchain has ${missing.join(', ')}` });
    }
  }
  if ('languages' in sf && opp.toolchain?.languages) {
    const norm = (s) => String(s ?? '').toLowerCase().split(/[;,]\s*/).map((x) => x.trim()).filter(Boolean);
    const missing = norm(opp.toolchain.languages).filter((l) => !norm(sfToolOf(sf, 'languages').text).includes(l));
    if (missing.length) out.push({ key: 'tool-languages', field: 'Development languages', salesforce: sfToolOf(sf, 'languages').text, kendra: [...new Set([...String(sf.languages ?? '').split(/;\s*/).filter((x) => x && !isNoTool(x)), ...opp.toolchain.languages.split(/,\s*/).filter(Boolean)])].join('; '), why: `Kendra has ${missing.join(', ')}` });
  }
  // Success Criteria Met, from the criteria: Yes when every must-have is met; No once the POV is over with one not met.
  const must = (opp.criteria ?? []).filter((c) => c.priority !== 'nice' && c.status !== 'na');
  if ('successMet' in sf && must.length) {
    const met = must.filter((c) => c.status === 'met').length;
    const over = ['completed', 'won', 'lost'].includes(opp.stage);
    const want = met === must.length ? 'Yes' : over ? 'No' : '';
    if (want && String(sf.successMet ?? '').trim().toLowerCase() !== want.toLowerCase()) out.push({ key: 'success', field: 'Success Criteria Met', salesforce: sf.successMet ?? '', kendra: want, why: `${met} of ${must.length} must-have success criteria met in Kendra` });
  }
  // Technical status and next steps: from the latest meeting with notes.
  if ('techStatus' in sf && ['pov', 'technical', 'discovery', 'completed'].includes(opp.stage)) {
    const today = new Date(now).toISOString().slice(0, 10);
    const met = (opp.sessions ?? []).filter((s) => s.date && s.date <= today && (s.did || s.notes)).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    const sfAt = techNoteDate(sf.techStatus);
    // Always starting with the status line (Demo🕓 POV🕓 APMA🕓 CONF✅ FTR🕓 AI🕓 DA🕓), put right from what Kendra knows.
    // A tag line that lost its emoji on the way (an .xls export) is left as it is: Kendra cannot tell its states.
    const plan = techTagsLost(sf.techStatus) ? { line: '', changed: [], reasons: [] } : techTagPlan(opp, sf);
    const tags = plan.line;
    const body = withoutTags(sf.techStatus);
    const newNote = met && (!sfAt || sfAt < met.date);
    // Wrong when a tag is missing or in another state (the spacing the SE writes it with does not matter).
    const want = techTagsLost(sf.techStatus) ? {} : techFlagsOf(tags) ?? {};
    const has = normalTags(techFlagsOf(String(sf.techStatus ?? '').split(/\n/).find((l) => l.trim()) ?? '') ?? {});
    const retiredOn = Object.keys(techFlagsOf(String(sf.techStatus ?? '').split(/\n/).find((l) => l.trim()) ?? '') ?? {}).filter((k) => TECH_RETIRED.includes(k));
    const tagsWrong = Object.entries(want).some(([k, v]) => has[k] !== v) || retiredOn.length > 0;
    if (newNote || tagsWrong) {
      // The one-line update under it: the day, the SE's initials and a short update (the field has a character limit),
      // with the reason of each ❌ Kendra sets; from the latest meeting, else from what changed in the status line.
      let line = '';
      const why = plan.reasons.length ? ` ${plan.reasons.join('; ')}.` : '';
      if (newNote) {
        const next = [met.ourNext].filter(Boolean).map((x) => short(x, 80));
        line = `${techStamp(met.date, ownerName)} ${short(met.did || met.notes, 180)}${next.length ? ` Next: ${next.join('; ')}.` : ''}${why}`;
      } else if (plan.changed.length || why) line = `${techStamp(today, ownerName)} ${plan.changed.length ? `${plan.changed.join('; ')}.` : ''}${why}`.replace(/\s+/g, ' ').trim();
      const reason = [newNote ? `${sfAt ? `Salesforce’s latest note is from ${sfAt}` : 'Salesforce has no dated note'}; Kendra has the ${met.title || 'meeting'} of ${met.date}` : '', tagsWrong ? tagWhy(want, has, plan.facts ?? {}, retiredOn) : ''].filter(Boolean).join('; ');
      out.push({ key: 'tech', field: 'Technical status and next steps', salesforce: sf.techStatus ?? '', kendra: [tags, line, body].filter((x) => String(x).trim()).join('\n'), why: reason });
    }
  }
  for (const u of out) u.where ??= sfWhereOfField(u.field);
  return out;
}
