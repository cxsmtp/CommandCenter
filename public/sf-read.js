// One read of Salesforce through the helper: the trials report first (the POV report is then asked for the trials not in
// Kendra too), then the POV and MEDDIC reports side by side, each file brought into Kendra as soon as it is there.
// Used by Get Salesforce data and by the quiet read Kendra does by itself while it is open (never asks for a sign-in
// or a verification code: it stops, and the next press does).
import { api, state } from './core.js';
import { helper, older, viaHelper } from './sf-helper-client.js';

/** The helper that fetches files side by side and can read quietly. */
export const QUIET_HELPER = '1.11.0';
export const reportPlan = (d) => ['pov', 'meddic'].flatMap((k) => (d.batches?.[k] ?? []).filter((b) => b.download).map((b, i, all) => ({ url: b.download, name: `${k === 'pov' ? 'POV' : 'MEDDIC'} report${all.length > 1 ? ` ${i + 1}` : ''}.csv` })));

/** One file into Kendra; throws what went wrong. */
export async function importFile(f, { auto = false } = {}) {
  const res = await fetch('/api/salesforce/import', { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'X-File-Name': encodeURIComponent(f.name), 'Content-Type': f.type || 'application/octet-stream', ...(auto ? { 'X-Auto-Read': '1' } : {}) }, body: f });
  const r = await res.json();
  if (!res.ok) throw new Error(r.error || res.statusText);
  return r;
}

let running = false;
export const isReading = () => running;

/**
 * Reads everything: { d, plan, got, files, results: [{ name, r } | { name, error }], limit, signin }.
 * `note(text, level)` for the Salesforce log, `onMsg` for what the helper says as it goes.
 */
export async function readAll(d, { quiet = false, note = () => {}, onMsg = () => {} } = {}) {
  running = true;
  try {
    const files = [];
    const results = [];
    const take = async (name, text) => {
      const f = new File([text], name, { type: 'text/csv' });
      files.push(f);
      const x = { name };
      try {
        x.r = await importFile(f, { auto: quiet });
      } catch (e) {
        x.error = e.message;
      }
      results.push(x);
      return x;
    };
    const hear = (m) => {
      if (m.log) note(m.log, /no file|gave up|could not|needed|stopped|redirects/.test(m.log) ? 'warn' : 'info');
      onMsg(m);
    };
    const trialsUrl = d.batches?.trials?.[0]?.download;
    if (trialsUrl) {
      note(`asking the trials report: ${trialsUrl}`);
      const [t] = await viaHelper([trialsUrl], d.helperRules, hear, { quiet });
      if (t?.ok) {
        const x = await take('Trials report.csv', t.text);
        // What the trials report brought in is said in the log only, as it always was.
        files.pop();
        results.pop();
        note(x.r?.trials ? `trials report: ${x.r.trials.rows} opportunities with a trial, ${x.r.trials.missing} not in Kendra` : 'trials report: not brought in', x.r?.trials ? 'info' : 'warn');
        d = await api('/meddic-gate').catch(() => d);
      } else note(`trials report not brought in: ${t?.why ?? 'no answer'}`, 'warn');
      if (t?.limit || (quiet && t?.login)) return { d, plan: [], got: [], files, results, limit: Boolean(t.limit), signin: Boolean(t.login) };
    }
    const plan = reportPlan(d);
    plan.forEach((p, i) => note(`asking ${i + 1}/${plan.length} ${p.name}: ${p.url}`));
    // Brought in one at a time and in the order asked, while the next ones are still on their way.
    const ready = [];
    let next = 0;
    let chain = Promise.resolve();
    const pump = () => {
      for (; ready[next]; next += 1) {
        const [p, g] = [plan[next], ready[next]];
        if (g.ok) chain = chain.then(() => take(p.name, g.text));
      }
    };
    const got = plan.length ? await viaHelper(plan.map((p) => p.url), d.helperRules, (m) => {
      if (m.file) {
        ready[m.file.i] = m.file;
        pump();
      }
      hear(m);
    }, { quiet }) : [];
    got.forEach((g, i) => (ready[i] ??= g));
    pump();
    await chain;
    return { d, plan, got, files, results, limit: got.some((g) => g.limit), signin: got.some((g) => g.login && !g.ok) };
  } finally {
    running = false;
  }
}

/** Every few minutes Kendra asks its server whether a read is due (Admins only, one an hour for each), and does it quietly. */
export function startAutoRead() {
  const look = async () => {
    const s = state.session;
    if (!s?.user || s.viewing || s.user.role !== 'admin' || running || !helper() || older(helper(), QUIET_HELPER)) return;
    const say = (body) => api('/salesforce/auto', { method: 'POST', body });
    try {
      if (!(await say({})).go) return;
      const lines = [];
      const x = await readAll(await api('/meddic-gate'), { quiet: true, note: (text, level = 'info') => /answer|asking/.test(text) || lines.push({ at: new Date().toISOString(), level, text: `by itself: ${text}` }) });
      await say({ done: x.signin ? 'signin' : x.got.length && x.got.every((g) => g.ok) && x.results.every((r) => r.r) ? 'ok' : 'failed', lines: lines.slice(0, 60) });
    } catch {
      /* the next hour tries again */
    }
  };
  setTimeout(look, 20_000);
  setInterval(look, 5 * 60_000);
}
