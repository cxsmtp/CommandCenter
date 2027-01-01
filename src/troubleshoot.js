/**
 * One view of a POV's Salesforce data, to see what is missing and why: the POV and MEDDIC report rows as Salesforce
 * gives them now, what Kendra holds, field by field, what the person has on the screen, and Kendra's log for the POV.
 * It only looks: nothing it reads is put on the POV.
 */
import { SF_LABELS, id18, mapColumns, matchRecords, opportunityIdOf, readTable, recordsOf, sameId, taskUrlOf } from './salesforce.js';

export const REPORTS = { pov: 'POV report', meddic: 'MEDDIC report' };
const LINES = 200;
const MORE = { name: 'Opportunity name', account: 'Account', subject: 'POC task', taskId: 'POC task ID', taskStatus: 'POC task status', se: 'SE (assigned to)', startDate: 'Start date', endDate: 'End date', closeQuarter: 'Closed quarter', techStatus: 'Technical status and next steps', taskComments: 'Comments on the POC task', demoTask: 'Demo task', rfpTask: 'RFP / RFI task' };
const labelOf = (k) => MORE[k] ?? SF_LABELS[k] ?? k;
const empty = (v) => v === undefined || v === null || v === '';
const show = (v) => (empty(v) ? '—' : typeof v === 'object' ? [v.subject, v.status].filter(Boolean).join(' · ') || JSON.stringify(v) : String(v));
const same = (a, b) => (empty(a) && empty(b)) || JSON.stringify(a) === JSON.stringify(b);

/** Kendra's log of one POV's Salesforce reads: the last 200 lines of each POV, kept with the data. */
export class PovLog {
  constructor(db) {
    this.db = db;
  }
  read(id) {
    return this.db.read('povlog', {})[id] ?? [];
  }
  /** entries: [{ id, text, level }]; POVs no longer in Kendra (`ids`) lose theirs. */
  add(entries, ids = null) {
    if (!entries.length) return;
    const all = { ...this.db.read('povlog', {}) };
    const at = new Date().toISOString();
    for (const e of entries) all[e.id] = [...(all[e.id] ?? []), { at, level: e.level ?? 'info', text: String(e.text).slice(0, 1500) }].slice(-LINES);
    if (ids) for (const k of Object.keys(all)) if (!ids.has(k)) delete all[k];
    this.db.write('povlog', all);
  }
}

/** One report as it came, read the way an import reads it: { kind, ok, why, rows, heads, unread, cols, rec, tasks, others }. */
export async function readOne(kind, got, opp) {
  const out = { kind, label: REPORTS[kind], url: got?.url ?? '', ok: Boolean(got?.ok), why: String(got?.why ?? '').slice(0, 300), rows: 0, heads: [], unread: [], fresh: [], cols: [], rec: null, how: '', tasks: [], others: [] };
  if (!out.ok) return out;
  try {
    const rows = await readTable(Buffer.from(got.text ?? '', 'utf8'), { name: `${out.label}.csv` });
    const map = mapColumns(rows);
    if (map) {
      out.heads = rows[map.header].map((h) => String(h ?? ''));
      const used = new Set(Object.values(map.cols));
      const extra = new Set(map.extra.map((x) => x.i));
      out.fresh = map.extra.map((x) => x.label);
      out.unread = out.heads.filter((h, i) => h && !used.has(i) && !extra.has(i));
      const at = (r, k) => String(r[map.cols[k]] ?? '').trim();
      const sfId = opportunityIdOf(opp.salesforceUrl) || opp.salesforce?.id || '';
      if (map.cols.id !== undefined && map.cols.subject !== undefined) out.tasks = rows.slice(map.header + 1).filter((r) => sameId(at(r, 'id').replace(/[^A-Za-z0-9]/g, ''), sfId)).map((r) => ({ subject: at(r, 'subject'), status: at(r, 'taskStatus') }));
    }
    const { records, columns } = recordsOf(rows);
    out.rows = records.length;
    out.cols = columns;
    const { matched, unmatched } = matchRecords(records, [opp]);
    if (matched.length) Object.assign(out, { rec: matched[0].rec, how: matched[0].how });
    out.others = unmatched.map((r) => r.id || r.name);
  } catch (e) {
    Object.assign(out, { ok: false, why: `Salesforce answered, but not with the report: ${e.message}` });
  }
  return out;
}

/** What is missing and why, worst first, and each field: the report now against Kendra. */
export function diagnose(opp, reports, { held = false, when = (t) => t } = {}) {
  const findings = [];
  const say = (level, text) => findings.push({ level, text });
  const sf = opp.salesforce ?? null;
  const linked = opportunityIdOf(opp.salesforceUrl);
  const id = id18(linked || sf?.id || '');
  if (!linked) say(id ? 'warn' : 'bad', id ? `The POV has no valid Salesforce opportunity link; the ID an earlier report gave (${id}) is used.` : 'The POV has no valid Salesforce opportunity link: Kendra cannot ask Salesforce for it. Add the link on the POV.');
  const compare = [];
  for (const r of reports) {
    if (!r.ok) {
      say('bad', `${r.label}: not read now. ${r.why || 'No answer.'}`);
      continue;
    }
    if (!r.rec) {
      say('bad', r.rows ? `${r.label}: ${r.rows} row${r.rows === 1 ? '' : 's'} came back, none for this opportunity (${id}).` : `${r.label}: Salesforce was asked for ${id} and gave no row. The report’s own filters (such as its dates, task type or owner), or what this Salesforce user may see, leave it out.`);
      continue;
    }
    if (r.others.length) say('warn', `${r.label}: other opportunities came back too (${r.others.length}): the report’s Opp ID filter is not the one Kendra fills in.`);
    if (r.kind === 'pov') {
      const list = r.tasks.map((t) => `${t.subject || 'no subject'} (${t.status || 'no status'})`).join(', ');
      if (!r.cols.includes('subject')) say('bad', 'POV report: it has no Subject column, so Kendra cannot tell which task is the POC task.');
      else if (!r.rec.subject) say('bad', `POV report: there is a row, but no POC task on it. Tasks in the report: ${list || 'none'}.`);
      else if (!r.rec.taskId) say('bad', r.cols.includes('taskId') ? `POV report: the POC task is there (${show(r.rec.subject)}), but its Classic URL / Activity ID cell holds no task ID, so there is no link.` : `POV report: the POC task is there (${show(r.rec.subject)}), but the report has no Classic URL or Activity ID column, so there is no link.`);
      else if (!sameId(r.rec.taskId, sf?.taskId)) say('bad', `The POC task is in Salesforce (${show(r.rec.subject)}, ${show(r.rec.taskStatus)}), but Kendra ${sf?.taskId ? 'has another one' : 'does not have it'}.`);
      const demo = r.rec.demoTask;
      if (demo && !sf?.demoTask && !held) say('warn', `The Demo task is in Salesforce now (${show(demo)}), but it was not in the last read${sf?.from?.subject?.at ? ` (${when(sf.from.subject.at)})` : ''}. Get Salesforce data brings it in.`);
      const link = taskUrlOf(opp.salesforceUrl, r.rec.taskId);
      if (link) compare.push({ report: r.label, field: 'SFDC task link on the POV', salesforce: link, kendra: show(opp.sfTaskUrl), same: String(opp.sfTaskUrl ?? '').includes(String(r.rec.taskId).slice(0, 15)), why: opp.sfTaskUrl ? 'Another task’s link is on the POV.' : 'Filled in when a read brings the POC task.' });
      for (const k of ['startDate', 'endDate']) if (r.rec[k]) compare.push({ report: r.label, field: `${labelOf(k)} on the POV`, salesforce: r.rec[k], kendra: show(opp[k]), same: opp[k] === r.rec[k], why: opp[k] === r.rec[k] ? '' : 'Filled in from the POC task by a read.' });
    }
    for (const [label, x] of Object.entries(r.rec.extra ?? {})) {
      const mine = sf?.extra?.[label];
      const ok = same(x.v, mine?.v) || (empty(x.v) && Boolean(mine) && mine.kind !== r.kind);
      compare.push({ report: r.label, field: label, salesforce: show(x.v), kendra: show(mine?.v), same: ok, why: ok ? '' : mine ? 'Salesforce says something else now.' : 'A new column: the next read brings it in.' });
    }
    for (const [k, v] of Object.entries(r.rec)) {
      if (['id', 'povTasks', 'extra'].includes(k)) continue;
      const mine = sf?.[k];
      const src = sf?.from?.[k];
      // Empty in this report, filled by the other one (Type): kept on purpose, so not a difference a read would settle.
      const keeps = Boolean(sf) && empty(v) && src?.kind && src.kind !== r.kind;
      const ok = same(v, mine) || (k === 'taskId' && sameId(v, mine)) || keeps;
      let why = '';
      if (keeps) why = `Empty in this report; Kendra keeps what ${src.file || `the ${src.kind} report`} had.`;
      if (!ok) {
        if (held) why = 'The POV is over: only its name, stage, tasks, comments and extra columns are still kept up to date.';
        else if (!sf) why = 'No report row was ever put on this POV.';
        else if (empty(v)) why = 'Emptied in Salesforce since the last read.';
        else if (!src) why = 'Never read for this POV.';
        else why = `Kendra read it ${when(src.at)} from ${src.file || 'a report'}; Salesforce says something else now.`;
      }
      compare.push({ report: r.label, field: labelOf(k), salesforce: show(v), kendra: show(mine), same: ok, why });
    }
    const off = compare.filter((c) => c.report === r.label && !c.same).length;
    if (off) say('warn', `${r.label}: ${off} field${off === 1 ? '' : 's'} differ from Kendra.${held ? ' The POV is over: only its name, stage, tasks, comments and extra columns are still updated.' : ' The next Get Salesforce data should bring them in; if they still differ after it, share this file.'}`);
    else say('ok', `${r.label}: everything Kendra reads from it is the same in Kendra.`);
  }
  const RANK = { bad: 0, warn: 1, ok: 2 };
  return { id, findings: findings.sort((a, b) => RANK[a.level] - RANK[b.level]), compare };
}

const line = (l) => `${l.at} ${String(l.level ?? 'info').toUpperCase().padEnd(5)} ${l.text}`;

/** What the file holds, by name: a summary first, then each source as it is. */
export function troubleFiles({ opp, version, by, at, reports, texts, diag, held, log, screen, facts }) {
  const sf = opp.salesforce;
  const summary = [
    `KENDRA · TROUBLESHOOTING ONE POV`,
    `${opp.customer}${opp.name ? ` · ${opp.name}` : ''}`,
    `Made ${at} by ${by} · Kendra ${version}`,
    `Kendra ID ${opp.id} · stage ${opp.stage}${held ? ' (over: no longer updated from Salesforce)' : ''}`,
    `Opportunity ID asked ${diag.id || 'none'} · link ${opp.salesforceUrl || 'none'}`,
    `Last put on the POV from Salesforce: ${sf?.importedAt ? `${sf.importedAt} (${sf.file || 'no file name'})` : 'never'}`,
    '',
    'WHAT KENDRA FOUND',
    ...diag.findings.map((f) => `- [${f.level.toUpperCase()}] ${f.text}`),
    '',
    'THE REPORTS NOW',
    ...reports.flatMap((r) => [
      `${r.label}: ${r.ok ? `${r.rows} opportunit${r.rows === 1 ? 'y' : 'ies'}, this one ${r.rec ? `found by ${r.how === 'id' ? 'ID' : 'name'}` : 'not found'}` : `not read (${r.why || 'no answer'})`}`,
      `  asked: ${r.url || 'no report link is set'}`,
      ...(r.heads.length ? [`  columns: ${r.heads.join(' | ')}`] : []),
      ...(r.unread.length ? [`  columns Kendra does not read: ${r.unread.join(' | ')}`] : []),
      ...(r.fresh?.length ? [`  new columns, kept by their own name: ${r.fresh.join(' | ')}`] : []),
      ...(r.tasks.length ? [`  tasks: ${r.tasks.map((t) => `${t.subject || '—'} (${t.status || '—'})`).join(', ')}`] : []),
    ]),
    '',
    'FIELD BY FIELD (≠ first)',
    ...(diag.compare.length ? [...diag.compare].sort((a, b) => a.same - b.same).flatMap((c) => [`${c.same ? '=' : '≠'} ${c.report} · ${c.field}`, `    Salesforce: ${c.salesforce}`, `    Kendra:     ${c.kendra}`, ...(c.why ? [`    Why:        ${c.why}`] : [])]) : ['Nothing to compare: no report row.']),
    '',
  ].join('\n');
  const files = { '1 Summary.txt': summary, '2 On the screen.txt': screen || 'Not sent.', '3 What Kendra holds.json': JSON.stringify(facts, null, 2), '4 Kendra log.txt': log.length ? [...log].sort((a, b) => (a.at < b.at ? -1 : 1)).map(line).join('\n') : 'No lines for this POV yet.' };
  for (const [kind, text] of Object.entries(texts)) if (text) files[`${kind === 'pov' ? 5 : 6} ${REPORTS[kind]}.csv`] = text;
  return files;
}
