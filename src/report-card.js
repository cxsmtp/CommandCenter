/**
 * The quarter's report card: an SE's own work, or a team's, counted from the records only — never a guess.
 *
 *   won        POVs whose stage became Won this quarter (the day of that change; the end date if none was recorded),
 *              and their ACV, against the quarter's target
 *   pipeline   open POVs whose closing quarter (as in Salesforce) is this quarter, and their ACV
 *   coverage   that pipeline's ACV over the ACV still to win for the target
 *   winRate    Won over Won + Lost, for POVs decided in the last 12 months
 *   onTime     POVs closed this quarter (completed, won or lost) by the end date agreed when they started, with
 *              2 days' grace; how often each end date was moved is shown with it
 *   upToDate   open POVs with nothing to put right today (the same check as the end-of-day email)
 *   meetings   customer meetings held this quarter
 *
 * Targets are set per quarter: one for every SE (the default) and, where given, one per person. A team's target is
 * the sum of its SEs'.
 */
import { STAGES } from './opportunities.js';
import { compliance, agreedEnd } from './effectiveness.js';

const DAY = 86_400_000;
const OPEN = ['first_call', 'discovery', 'technical', 'on_hold', 'pov', 'completed'];
const GRACE = 2;

export const quarterOf = (t) => {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
};
/** The quarter's first and last days, how many days it has and which day of it `now` is. */
export function quarterSpan(now = Date.now()) {
  const d = new Date(now);
  const q = Math.floor(d.getUTCMonth() / 3);
  const start = Date.UTC(d.getUTCFullYear(), q * 3, 1);
  const end = Date.UTC(d.getUTCFullYear(), q * 3 + 3, 1) - DAY;
  const days = Math.round((end - start) / DAY) + 1;
  const day = Math.min(days, Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - start) / DAY) + 1);
  return { quarter: quarterOf(now), start: new Date(start).toISOString().slice(0, 10), end: new Date(end).toISOString().slice(0, 10), days, day };
}

const dayOf = (t) => new Date(t).toISOString().slice(0, 10);

/** When a POV's stage last became one of `keys` (from its history); else its end date; else null. */
function reached(opp, keys) {
  const names = keys.map((k) => STAGES[k]);
  const h = (opp.history ?? []).filter((x) => /^Stage: /.test(x.what ?? '') && names.some((n) => x.what.endsWith(`→ ${n}`)));
  if (h.length) return h[h.length - 1].at;
  return opp.endDate ? `${opp.endDate}T12:00:00Z` : null;
}

const held = (s, today) => s.date <= today && (s.status === 'done' || Boolean(s.notes || s.did));
const sum = (list, f) => list.reduce((t, x) => t + (f(x) ?? 0), 0);
const clean = (n) => (Number.isFinite(n) && n >= 0 ? n : null);

/** A quarter's target for one person: { wins, acv } (null where none is set). */
export function targetOf(targets, userId, quarter) {
  const t = targets?.[quarter] ?? {};
  const own = t.people?.[userId] ?? {};
  return { wins: clean(own.wins) ?? clean(t.wins), acv: clean(own.acv) ?? clean(t.acv) };
}

/** The figures for a set of POVs ([{ opp, row }]) against a target { wins, acv }. */
export function figures(list, target, { now = Date.now() } = {}) {
  const span = quarterSpan(now);
  const today = dayOf(now);
  const inQ = (at) => at && at.slice(0, 10) >= span.start && at.slice(0, 10) <= span.end;
  const brief = (opp, extra = {}) => ({ id: opp.id, customer: opp.customer, name: opp.name ?? '', ownerId: opp.ownerId, acv: Number.isFinite(opp.acv) ? opp.acv : null, ...extra });
  // One ACV per Salesforce opportunity, however many POVs share it (the others' count as none).
  const seenAcv = new Set();
  const counted = list.filter(({ opp }) => !opp.insightsOff).map((x) => {
    const id = String(x.row?.sfId ?? '');
    if (!id || !Number.isFinite(x.opp.acv)) return x;
    if (seenAcv.has(id)) return { ...x, opp: { ...x.opp, acv: null } };
    seenAcv.add(id);
    return x;
  });

  const won = counted.filter(({ opp }) => opp.stage === 'won' && inQ(reached(opp, ['won']))).map(({ opp }) => brief(opp, { at: reached(opp, ['won']).slice(0, 10) }));
  const yearAgo = new Date(now - 365 * DAY).toISOString();
  const decided = counted.filter(({ opp }) => ['won', 'lost'].includes(opp.stage)).map(({ opp }) => ({ opp, at: reached(opp, [opp.stage]) })).filter((x) => x.at && x.at >= yearAgo);
  const closed = counted
    .filter(({ opp }) => ['completed', 'won', 'lost'].includes(opp.stage) && opp.endDate)
    .map(({ opp }) => ({ opp, at: reached(opp, ['completed', 'won', 'lost']) }))
    .filter((x) => inQ(x.at))
    .map(({ opp, at }) => {
      // Against the end date agreed when the POV started: moving it does not make a late POV on time.
      const end = agreedEnd(opp);
      const late = Math.round((Date.parse(at.slice(0, 10)) - Date.parse(end)) / DAY);
      return brief(opp, { at: at.slice(0, 10), endDate: end, movedTo: end !== opp.endDate ? opp.endDate : '', moves: (opp.endMoves ?? []).length, late: late > GRACE ? late : 0 });
    });
  const pipeline = counted.filter(({ opp }) => !['won', 'lost', 'cancelled'].includes(opp.stage) && opp.closeQuarter === span.quarter).map(({ opp, row }) => brief(opp, { stage: opp.stage, endDate: opp.endDate ?? '' }));
  const open = counted.filter(({ opp }) => OPEN.includes(opp.stage)).map(({ opp, row }) => brief(opp, { items: compliance(opp, row ?? {}, { now }).map((i) => i.text) }));
  const meetings = counted.flatMap(({ opp }) => (opp.sessions ?? []).filter((s) => s.type !== 'followup_email' && held(s, today) && s.date >= span.start && s.date <= span.end).map((s) => ({ ...brief(opp), date: s.date, title: s.title ?? '' })));

  const wonAcv = sum(won, (x) => x.acv);
  const pipeAcv = sum(pipeline, (x) => x.acv);
  const left = target.acv !== null ? Math.max(0, target.acv - wonAcv) : null;
  const wins = decided.filter((x) => x.opp.stage === 'won').length;
  return {
    target,
    won: { count: won.length, acv: wonAcv, list: won },
    pace: { wins: target.wins !== null ? Math.round((target.wins * span.day) / span.days * 10) / 10 : null, acv: target.acv !== null ? Math.round((target.acv * span.day) / span.days) : null },
    pipeline: { count: pipeline.length, acv: pipeAcv, list: pipeline, left, coverage: left ? Math.round((100 * pipeAcv) / left) : null },
    winRate: { won: wins, decided: decided.length, pct: decided.length ? Math.round((100 * wins) / decided.length) : null, list: decided.map(({ opp, at }) => brief(opp, { stage: opp.stage, at: at.slice(0, 10) })) },
    onTime: { ok: closed.filter((x) => !x.late).length, total: closed.length, list: closed },
    upToDate: { ok: open.filter((x) => !x.items.length).length, total: open.length, list: open },
    meetings: { count: meetings.length, list: meetings },
  };
}

/**
 * The report card for what a viewer sees: [{ opp, row }] of every POV in view, `people` the SEs in it
 * ([{ id, name }]). Returns { span, team, people: [{ id, name, ...figures }] }.
 */
export function reportCard(list, people, targets, { now = Date.now() } = {}) {
  const span = quarterSpan(now);
  const each = people.map((p) => ({ id: p.id, name: p.name, ...figures(list.filter(({ opp }) => opp.ownerId === p.id), targetOf(targets, p.id, span.quarter), { now }) }));
  const add = (k) => (each.some((p) => p.target[k] !== null) ? sum(each, (p) => p.target[k]) : null);
  const team = figures(list, { wins: add('wins'), acv: add('acv') }, { now });
  return { span, team, people: each };
}

/** A target as typed (a count, or ACV in K or M): a number, or null to clear it. */
export function cleanTarget(v, { money = false } = {}) {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const s = String(v).trim().replace(/[$,\s]/g, '');
  const m = /^(\d+(?:\.\d+)?)([kKmM]?)$/.exec(s);
  if (!m) throw Object.assign(new Error(money ? 'Give the ACV target as a number, like 500K or 1.2M.' : 'Give the target as a whole number.'), { status: 400 });
  const n = Number(m[1]) * (m[2].toLowerCase() === 'k' ? 1e3 : m[2].toLowerCase() === 'm' ? 1e6 : 1);
  if (!money && (m[2] || !Number.isInteger(n))) throw Object.assign(new Error('Give the target as a whole number.'), { status: 400 });
  if (n > (money ? 1e10 : 10000)) throw Object.assign(new Error('That target is too large.'), { status: 400 });
  return Math.round(n);
}
