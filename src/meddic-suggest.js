// MEDDIC in Salesforce, helped: for each field that does not count yet, what the SE could write, from what is
// already there and what Kendra knows (discovery, the toolchain, the success criteria, the people, the dates), and
// talking points to ask the customer where Kendra knows too little. Kendra drafts; the SE checks and pastes it.
import { meddicCheck } from './salesforce.js';

const clean = (v, n = 400) => {
  const t = String(v ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trim()}…` : t;
};
const list = (xs) => [...new Set(xs.map((x) => clean(x, 80)).filter(Boolean))];
const join = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0] ?? '');
const quarter = (q) => String(q ?? '').replace(/^(\d{4})-(Q[1-4])$/, '$2 $1');
const looseName = (s) => String(s ?? '').toLowerCase().replace(/[^a-z]/g, '');

/** What Kendra knows of the customer, gathered once for every field. */
function known(opp) {
  const d = opp.discovery ?? {};
  const tc = opp.toolchain ?? {};
  const tools = (k) => list(tc[k]?.tools ?? []);
  const scm = list([...tools('scm'), ...(d.scm ?? [])]);
  const ci = list([...tools('cicd'), ...(d.ci ?? [])]);
  const tracking = list([...tools('feedback'), ...(d.tracking ?? [])]);
  const ide = list([...tools('ide'), ...(d.ide ?? [])]);
  const languages = clean(tc.languages || d.languages, 120);
  const must = (opp.criteria ?? []).filter((c) => c.priority !== 'nice' && c.status !== 'na').map((c) => clean(c.title, 90));
  const people = (opp.stakeholders ?? []).filter((p) => p.side === 'customer' && p.name);
  return { d, scm, ci, tracking, ide, languages, must, people, sf: opp.salesforce ?? {} };
}

/** A person for a people field: who on the customer side has that role or title. */
function personFor(k, key) {
  const by = (test) => k.people.find(test);
  const title = (re) => (p) => re.test(String(p.title ?? ''));
  const p =
    key === 'champion' ? by((x) => x.povRole === 'Champion') ?? by((x) => x.povRole === 'POV admin')
    : key === 'ciso' ? by(title(/\bciso\b|chief information security|head of (information )?security/i))
    : key === 'dtChampion' ? by(title(/\b(cto|cio|vp|head|director)\b.*\b(engineering|development|devops|technology|digital)\b|\bcto\b|\bcio\b/i)) ?? by((x) => x.povRole === 'Executive sponsor')
    : key === 'economicBuyer' ? by((x) => x.povRole === 'Decision maker') ?? by((x) => x.povRole === 'Executive sponsor')
    : null;
  return p ? { text: p.name, from: `${p.povRole || 'customer contact'}${p.title ? `, ${p.title}` : ''} on the POV team (Customer tab)` } : null;
}

/** The draft and talking points for one field. */
function draftFor(key, k, current) {
  const { d, sf } = k;
  const pts = [];
  const add = (...xs) => pts.push(...xs.filter(Boolean));
  const kept = current ? `${current.replace(/[.\s]+$/, '')}. ` : '';
  const stack = [k.scm.length && `code in ${join(k.scm)}`, k.ci.length && `builds in ${join(k.ci)}`, k.tracking.length && `issues in ${join(k.tracking)}`].filter(Boolean);
  switch (key) {
    case 'painPoints': {
      const from = [clean(d.painPoints, 300), clean(d.goals, 200)].filter(Boolean);
      add(!d.painPoints && 'What does it cost them today when a vulnerability reaches production, and who finds it?',
        k.tracking.length ? `How do findings reach developers today (into ${join(k.tracking)}), and how many are ignored?` : 'How do findings reach developers today, and how many are ignored?',
        d.currentTools && `What is not working with ${clean(d.currentTools, 80)}?`,
        k.languages && `Which of ${k.languages} has the least coverage today?`);
      const text = from.length ? `${kept}${from.join('. ')}` : current ? `${kept}${stack.length ? `With ${join(stack)}, ` : ''}they struggle to …` : '';
      return { text: clean(text, 600), from: from.length ? 'discovery notes' : '', pts, input: from.join('. ') };
    }
    case 'painMetrics': {
      const facts = [d.teamSize && `${clean(d.teamSize, 40)} developers`, k.languages && `${k.languages}`, k.scm.length && `repositories in ${join(k.scm)}`].filter(Boolean);
      add('How many findings a month, and how long does triage take today (hours per week)?', 'Mean time to fix a critical vulnerability today?', 'How many false positives do developers push back on?', !d.teamSize && 'How many developers write code, and how many repositories?');
      const text = facts.length ? `${kept}${facts.join('; ')}: today … hours a week on triage, … days to fix a critical` : '';
      return { text: clean(text, 500), from: facts.length ? 'discovery and the POV toolchain' : '', pts, input: facts.join('; ') };
    }
    case 'priorities': {
      const from = [clean(d.goals, 250), d.aiAssistants && `secure the code written with ${clean(d.aiAssistants, 80)}`].filter(Boolean);
      add('What is on the CISO’s or CTO’s plan this year (audit, cloud move, AI coding, platform consolidation)?', d.aiAssistants ? `How do they govern code written with ${clean(d.aiAssistants, 60)}?` : 'Do developers use AI coding assistants, and is that governed?', d.competition && `Why look beyond ${clean(d.competition, 60)} now?`);
      return { text: clean(from.length ? `${kept}${from.join('; ')}` : '', 500), from: from.length ? 'discovery and Salesforce' : '', pts, input: from.join('; ') };
    }
    case 'useCases': {
      const uses = [...k.must.slice(0, 4), stack.length && `Scan ${join(stack.filter((x) => x.startsWith('code')).map((x) => x.replace('code in ', ''))) || 'their repositories'}${k.ci.length ? ` in ${join(k.ci)} pipelines` : ''}${k.tracking.length ? ` with findings sent to ${join(k.tracking)}` : ''}`, k.ide.length && `Fix in the IDE (${join(k.ide)})`].filter(Boolean);
      add('Which applications or teams go first?', 'Which pipeline gate (block, warn) do they want?', !k.must.length && 'Agree the success criteria: they become the use cases.');
      return { text: clean(uses.length ? `${kept}${uses.join('; ')}` : '', 600), from: uses.length ? (k.must.length ? 'the success criteria and the toolchain' : 'the toolchain') : '', pts, input: uses.join('; ') };
    }
    case 'compelling': {
      const when = [clean(d.timeline, 160), sf.closeDate && `decision by ${sf.closeDate}`, !sf.closeDate && sf.closeQuarter && `decision in ${quarter(sf.closeQuarter)}`].filter(Boolean);
      add('What happens if nothing changes by then (audit finding, renewal of the current tool, a release)?', d.currentTools && `When does ${clean(d.currentTools, 60)} renew?`);
      return { text: clean(when.length ? `${kept}${when.join('; ')}` : '', 300), from: when.length ? 'discovery and the closing date' : '', pts, input: clean(d.timeline, 160) };
    }
    case 'demos':
      return { text: '', from: '', pts: sf.demoTask?.done ? ['The Demo task is completed in Salesforce: tick Solution Demos.'] : ['Show the solution demo, log the Demo task, then tick Solution Demos.'] };
    default:
      return { text: '', from: '', pts };
  }
}

/**
 * The suggestion for every MEDDIC field: what the SE could write (none when it counts already) and talking points.
 * `input`: only what the SE noted, without what Salesforce has or blanks to fill (for the account manager's email).
 * @returns {Record<string, { text: string, from: string, input: string, points: string[] }>}
 */
export function meddicSuggestions(opp) {
  const k = known(opp);
  const sf = k.sf;
  const out = {};
  for (const key of ['painPoints', 'compelling', 'painMetrics', 'priorities', 'champion', 'useCases', 'demos', 'ciso', 'dtChampion', 'economicBuyer']) {
    // What is there, unless it is a placeholder ("n/a", "TBD"): that is not kept in the draft.
    const raw = key === 'demos' ? '' : clean(sf[key], 600);
    const current = raw && meddicCheck(key, raw, {}).why?.includes('placeholder') ? '' : raw;
    if (sf.meddicAt && meddicCheck(key, sf[key], sf).ok) continue;
    if (['champion', 'ciso', 'dtChampion', 'economicBuyer'].includes(key)) {
      const p = personFor(k, key);
      const role = { champion: 'champion', ciso: 'CISO', dtChampion: 'D&T champion', economicBuyer: 'economic buyer' }[key];
      const same = p && looseName(p.text) === looseName(current);
      out[key] = { text: p && !same ? p.text : '', from: p && !same ? p.from : '', input: p && !same ? p.text : '', points: [`Who is the ${role}? Their name, as in Salesforce’s contacts.`] };
      continue;
    }
    const r = draftFor(key, k, current);
    // Only a draft that says more than what is there.
    out[key] = { text: r.text && r.text !== current ? r.text : '', from: r.text && r.text !== current ? r.from : '', input: clean(r.input, 600), points: r.pts.slice(0, 4) };
  }
  return out;
}
