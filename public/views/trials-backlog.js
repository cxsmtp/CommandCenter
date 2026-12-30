// Trials not in Kendra, on the Portfolio of Admins and managers: the opportunities the trials report (read first at
// every Salesforce read) has with a trial, that no POV in Kendra holds. Each is added in one click, for its SE, with
// everything Salesforce gave filled in; a running trial with no POC task in Salesforce is shown red.
import { esc, api, attempt, ask, table, state, peopleOptions, toast, acvText, local, day } from '../core.js';
import { ideas } from '../suggest.js';

let cache = null;
let cacheAt = 0;
let showSet = false;
let openPick = '';
/** The trials tab's own find, group and filters (the Portfolio's bar works on POVs): kept per browser. */
const tv = local.get('cc.trialsView', { q: '', group: '', f: {} });
const keepView = () => local.set('cc.trialsView', tv);
const closingText = (r) => (r.closeQuarter ? r.closeQuarter.replace(/^(\d{4})-(Q\d)$/, '$2 $1') : '—');
/** What each filter and group reads off a trial. */
const FIELDS = {
  se: ['SE', (r) => r.seUser?.name ?? (r.se || '—')],
  owner: ['Account manager', (r) => r.owner || '—'],
  stage: ['Stage', (r) => r.stage || '—'],
  closing: ['Closing', closingText],
  trial: ['Trial', (r) => r.trialStatus || '—'],
  task: ['POC task', (r) => (TASK[r.taskState] ?? TASK.unknown)[1]],
  type: ['Type', (r) => r.type || '—'],
};
const matches = (r) => {
  const q = tv.q.trim().toLowerCase();
  if (q && ![r.account, r.name, r.se, r.seUser?.name, r.owner, r.stage, r.id].some((x) => String(x ?? '').toLowerCase().includes(q))) return false;
  return Object.entries(tv.f ?? {}).every(([k, vals]) => !vals?.length || !FIELDS[k] || vals.includes(FIELDS[k][1](r)));
};
/** The bar above the trials table: find, group by and a multi-select per field. */
function barHtml(rows) {
  const pick = (k) => {
    const [label, get] = FIELDS[k];
    const vals = [...new Set(rows.map(get))].sort((a, b) => a.localeCompare(b));
    const on = tv.f?.[k] ?? [];
    return `<details class="tv-pick"><summary class="btn sm ${on.length ? 'primary' : ''}">${esc(label)}${on.length ? ` (${on.length})` : ''}</summary><div class="tv-menu panel">${vals.map((v) => `<label class="row small" style="gap:6px;padding:2px 0"><input type="checkbox" data-tvf="${k}" value="${esc(v)}" ${on.includes(v) ? 'checked' : ''}> ${esc(v)} <span class="muted">${rows.filter((r) => get(r) === v).length}</span></label>`).join('')}</div></details>`;
  };
  const any = Object.values(tv.f ?? {}).some((v) => v?.length) || tv.q;
  return `<div class="row tv-bar" style="gap:8px;flex-wrap:wrap;align-items:center">
    <input type="search" data-tvq placeholder="Find a customer, opportunity, SE or account manager" value="${esc(tv.q)}" aria-label="Find a trial" style="flex:1;min-width:220px">
    <label class="small muted">Group by <select data-tvg aria-label="Group the trials by"><option value="">None</option>${Object.entries(FIELDS).map(([k, [l]]) => `<option value="${k}" ${tv.group === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
    <span class="small muted">Filter</span>${Object.keys(FIELDS).map(pick).join('')}
    ${any ? '<button type="button" class="btn sm ghost" data-tvclear>Clear</button>' : ''}
  </div>`;
}
/** The panel as last drawn: the Portfolio draws it at once on a redraw, so the page keeps its height and its place. */
let lastHtml = '';
export const trialsDrawn = () => lastHtml;
/** Redraws after an action without the page moving. */
const stay = async (fn) => {
  const y = scrollY;
  await fn();
  if (Math.abs(scrollY - y) > 1) scrollTo(0, y);
  requestAnimationFrame(() => Math.abs(scrollY - y) > 1 && scrollTo(0, y));
};

const load = async (fresh = false) => {
  if (!fresh && cache && Date.now() - cacheAt < 60_000) return cache;
  try {
    cache = await api('/salesforce/trials');
  } catch {
    cache = { rows: [], denied: true };
  }
  cacheAt = Date.now();
  return cache;
};

const money = (n) => (Number.isFinite(n) && n !== null ? acvText(n) || '$0' : '—');
const TASK = {
  no: ['bad-t', 'None in Salesforce'],
  yes: ['ok-t', 'Yes'],
  unknown: ['muted', 'Not read yet'],
};

/** The panel's HTML into `box` (nothing for someone who does not bring Salesforce in, or with no backlog). */
/** What Salesforce sent last time, so an empty backlog says why, and the way round it. */
function diagHtml(d) {
  const g = d.diag;
  if (!g) return '<p class="small" style="margin:0">Export the report from Salesforce and drop the file under Get Salesforce data: Kendra reads it the same way.</p>';
  const why = !g.dataRows
    ? 'Salesforce sent the columns but no rows: the report showed no opportunities to the person whose browser read it. Check the report’s owner scope ("All opportunities", not "My opportunities") and that its folder is shared with them.'
    : !g.idColumn
      ? `Salesforce sent ${g.dataRows} rows without an Opportunity ID column: add the Opportunity ID column to the report.`
      : `Salesforce sent ${g.dataRows} rows, ${g.withId} with an Opportunity ID.`;
  return `<p class="small" style="margin:0">${esc(why)}${g.kept ? ' The trials of the last good read are kept.' : ''}</p>
    <p class="small" style="margin:0">Or export the report from Salesforce and drop the file under Get Salesforce data: Kendra reads it the same way.${d.hasFile ? ' <a href="/api/salesforce/trials/file" download>Open what Salesforce sent</a>' : ''}</p>`;
}

export async function trialsBacklog(box, { always = false } = {}) {
  if (!box) return;
  const role = state.session?.user?.role;
  if (!['team_lead', 'leader', 'vp', 'admin'].includes(role)) return;
  const y = scrollY;
  const d = await load();
  if (d.denied || !box.isConnected) return;
  const open = d.rows.filter((r) => !r.pov && !r.dismissed);
  const setAside = d.rows.filter((r) => !r.pov && r.dismissed);
  if (!open.length && !setAside.length) {
    // As a tab: what to do to fill it, never a blank page.
    box.innerHTML = always
      ? `<section class="panel" style="margin:0 0 12px"><div class="body stack" style="gap:8px">${
          !d.configured
            ? `<p style="margin:0"><b>The trials report is not set yet.</b> An Admin pastes its Salesforce link under Get Salesforce data → The Salesforce reports; every read then brings in the trials, and those not in Kendra are listed here.</p><div><a class="btn primary" href="#/settings/meddic">Set the trials report</a></div>`
            : !d.at
              ? `<p style="margin:0"><b>The trials report has not been read yet.</b> Read Salesforce: the trials come in first, and those not in Kendra are listed here. Or export the report from Salesforce and drop the file under Get Salesforce data.</p>${d.lastTry ? `<p class="small ${d.lastTry.level === 'info' ? 'muted' : 'warn-t'}" style="margin:0">Last try ${esc(new Date(d.lastTry.at).toLocaleString())}: ${esc(d.lastTry.text)}</p>` : ''}<div><a class="btn primary" href="#/settings/meddic">Read everything from Salesforce</a></div>`
              : !d.rows.length
                ? `<p style="margin:0" class="warn-t"><b>The trials report came back with no opportunities</b> (read ${esc(new Date(d.at).toLocaleString())}).</p>${diagHtml(d)}`
                : `<p style="margin:0"><b>Every trial is in Kendra.</b> <span class="muted">${d.rows.length} opportunit${d.rows.length === 1 ? 'y' : 'ies'} with a trial in the trials report, read ${esc(new Date(d.at).toLocaleString())}${d.by ? ` by ${esc(d.by)}` : ''}; each is a POV in Kendra (matched by its Salesforce opportunity ID).</span></p>`
        }</div></section>`
      : '';
    lastHtml = box.innerHTML;
    return;
  }
  const noTask = open.filter((r) => r.running && r.taskState === 'no').length;
  const base = showSet ? setAside : open;
  const shown = base.filter(matches);
  const cols = [
    { label: 'Customer', key: (r) => r.account, html: (r) => `<b>${esc(r.account)}</b><div class="small muted">${esc(r.name)}</div>` },
    { label: 'SE', key: (r) => r.seUser?.name ?? r.se, html: (r) => (r.seUser ? esc(r.seUser.name) : `${esc(r.se || '—')}${r.se ? '<div class="small warn-t">not in Kendra by that name</div>' : ''}`) },
    { label: 'Account manager', key: (r) => r.owner, html: (r) => `${esc(r.owner || '—')}${r.ownerRole ? `<div class="small muted">${esc(r.ownerRole)}</div>` : ''}` },
    { label: 'Stage', key: (r) => r.stage, html: (r) => `${esc(r.stage || '—')}${r.type ? `<div class="small muted">${esc(r.type)}</div>` : ''}` },
    { label: 'Created', key: (r) => r.createdDate || '', html: (r) => `${esc(r.createdDate || '—')}${r.leadSource ? `<div class="small muted">${esc(r.leadSource)}</div>` : ''}` },
    { label: 'Closing', key: (r) => r.closeQuarter, html: (r) => esc(r.closeQuarter ? r.closeQuarter.replace(/^(\d{4})-(Q\d)$/, '$2 $1') : '—') },
    // ACV converted (USD). A renewal's is renewal money: it does not become the POV's ACV (new business and upsell only).
    { label: 'ACV (USD)', n: true, key: (r) => r.acv ?? -1, html: (r) => (r.acv !== null && /renewal/i.test(r.type ?? '') ? `${money(r.acv)} <span class="muted small" title="A renewal: not counted as the POV's ACV (new business and upsell only)">renewal</span>` : money(r.acv)) },
    { label: 'Trial', key: (r) => r.trialStatus, html: (r) => esc(r.trialStatus || '—') },
    { label: 'POC task', key: (r) => r.taskState, html: (r) => { const [c, l] = TASK[r.taskState] ?? TASK.unknown; return `<span class="${c}">${r.running && r.taskState === 'no' ? '<b>' : ''}${l}${r.running && r.taskState === 'no' ? '</b>' : ''}</span>`; } },
    {
      label: '',
      html: (r) =>
        r.dismissed
          ? `<span class="small muted">Set aside by ${esc(r.dismissed.by)}${r.dismissed.why ? `: ${esc(r.dismissed.why)}` : ''}</span> <button class="btn sm" data-trial="restore" data-id="${esc(r.id)}">Put back</button>`
          : `<div class="row" style="gap:6px;flex-wrap:nowrap">${r.seUser?.mine ? '' : `<select data-trial-se="${esc(r.id)}" aria-label="SE of the POV"><option value="">Choose the SE…</option>${peopleOptions('')}</select>`}${/closed\s*(won|lost)/i.test(r.stage ?? '') ? (r.disableAsk ? `<span class="small muted">${esc(r.disableAsk.by)} asked ${esc(r.disableAsk.seName)} to disable the tenant</span>` : `<button class="btn sm primary" data-trial="disable" data-id="${esc(r.id)}" title="The deal is ${/won/i.test(r.stage) ? 'won' : 'lost'}: no POV; its SE has the trial tenant disabled">Ask the SE to disable the tenant</button>`) : `${r.parked ? `<span class="small muted" title="Moved back from Kendra by ${esc(r.parked.by)} on ${esc(day(r.parked.at))}. Add to Kendra brings it back as it was, with what was written on it.">Was in Kendra${r.parked.kept ? `: ${esc(r.parked.kept)} kept` : ''}</span>` : ''}<button class="btn sm primary" data-trial="add" data-id="${esc(r.id)}"${r.parked ? ' title="Brings the POV back as it was"' : ''}>${r.parked ? 'Bring back to Kendra' : 'Add to Kendra'}</button>`}<button class="btn sm ghost" data-trial="dismiss" data-id="${esc(r.id)}" title="Not a POV (an NFR licence, a duplicate…)">Set aside</button>${r.link ? `<a class="btn sm ghost" href="${esc(r.link)}" target="_blank" rel="noopener">Salesforce</a>` : ''}</div>`,
    },
  ];
  box.innerHTML = `<section class="panel trials-backlog ${noTask ? 'bad-edge' : ''}" style="margin:0 0 12px"><div class="head"><h3>Trials not in Kendra <span class="muted">(${open.length})</span></h3>
      ${noTask ? `<span class="small bad-t"><b>${noTask} running without a POC task in Salesforce</b></span>` : ''}
      <span class="small muted" style="margin-left:auto">From the trials report${d.at ? `, read ${esc(new Date(d.at).toLocaleString())}` : ''}</span></div>${d.diag?.kept ? `<div class="small warn-t" style="margin:4px 0">The last read (${esc(new Date(d.diag.at).toLocaleString())}) came back with no opportunities; these are from the last good read. ${diagHtml(d)}</div>` : ''}
    <div class="body stack" style="gap:8px">
      <p class="small muted" style="margin:0">Opportunities with a trial in Salesforce that no POV in Kendra holds. A deal already won or lost has no POV to add: <b>Ask the SE to disable the tenant</b> puts it on their to-do list. <b>Add to Kendra</b> makes the POV for its SE with what Salesforce has (customer, opportunity, account manager, closing quarter, ACV, the POC task if there is one); the next Salesforce read brings the rest (POV and MEDDIC reports). A running trial with no POC task goes on its SE’s to-do list as urgent.</p>
      ${barHtml(base)}
      ${shown.length < base.length ? `<p class="small muted" style="margin:0">${shown.length} of ${base.length} shown</p>` : ''}
      ${(() => {
        const opts = { rowAttrs: (r) => (r.running && r.taskState === 'no' && !r.dismissed ? 'class="row-bad"' : ''), empty: base.length ? 'No trial matches the find and filters.' : showSet ? 'Nothing set aside.' : 'Every trial is in Kendra.' };
        if (!tv.group || !FIELDS[tv.group] || !shown.length) return table('trials-backlog', cols, shown, opts);
        const get = FIELDS[tv.group][1];
        const groups = [...new Set(shown.map(get))].sort((a, b) => a.localeCompare(b));
        return groups.map((g) => { const rs = shown.filter((r) => get(r) === g); const acv = rs.reduce((t, r) => t + (Number.isFinite(r.acv) && !/renewal/i.test(r.type ?? '') ? r.acv : 0), 0); return `<h4 style="margin:10px 0 4px">${esc(g)} <span class="muted small">${rs.length} · ${money(acv)}</span></h4>${table('trials-backlog', cols, rs, opts)}`; }).join('');
      })()}
      ${setAside.length || showSet ? `<div><button class="btn sm ghost" data-trial="toggle">${showSet ? `Back to the trials not in Kendra (${open.length})` : `Set aside (${setAside.length})`}</button></div>` : ''}
    </div></section>`;
  lastHtml = box.innerHTML;
  if (Math.abs(scrollY - y) > 1) scrollTo(0, y);
  const redraw = () => stay(() => trialsBacklog(box, { always }));
  const q = box.querySelector('[data-tvq]');
  q?.addEventListener('input', () => {
    tv.q = q.value;
    keepView();
    clearTimeout(q._t);
    q._t = setTimeout(async () => {
      const at = q.selectionStart;
      await redraw();
      const again = box.querySelector('[data-tvq]');
      again?.focus();
      again?.setSelectionRange(at, at);
    }, 250);
  });
  box.querySelector('[data-tvg]')?.addEventListener('change', (e) => {
    tv.group = e.target.value;
    keepView();
    redraw();
  });
  box.querySelectorAll('[data-tvf]').forEach((c) =>
    c.addEventListener('change', () => {
      const k = c.dataset.tvf;
      tv.f ??= {};
      const set = new Set(tv.f[k] ?? []);
      if (c.checked) set.add(c.value);
      else set.delete(c.value);
      tv.f[k] = [...set];
      keepView();
      openPick = k;
      redraw();
    }),
  );
  box.querySelector('[data-tvclear]')?.addEventListener('click', () => {
    tv.q = '';
    tv.f = {};
    keepView();
    redraw();
  });
  if (openPick) {
    box.querySelector(`[data-tvf="${openPick}"]`)?.closest('details')?.setAttribute('open', '');
    openPick = '';
  }
  box.querySelectorAll('[data-trial]').forEach((b) =>
    b.addEventListener('click', async () => {
      const act = b.dataset.trial;
      if (act === 'toggle') {
        showSet = !showSet;
        return stay(() => trialsBacklog(box));
      }
      const row = d.rows.find((r) => r.id === b.dataset.id);
      if (act === 'dismiss') {
        const why = await ask(`Set aside the trial of ${row.account}? It stays out of this list until you put it back.`, { title: 'Not a POV', ok: 'Set aside', input: '', placeholder: 'Why', suggest: ideas([{ i: '🧪', t: 'NFR licence' }, { i: '👯', t: 'Duplicate' }, { i: '🏠', t: 'Internal test' }, { i: '🤝', t: 'Partner trial' }], 'answer') });
        if (why === null) return;
        return attempt(async () => {
          await api('/salesforce/trials', { method: 'POST', body: { id: row.id, act, why } });
          await stay(async () => {
            await load(true);
            await trialsBacklog(box);
          });
        }, 'Set aside');
      }
      if (act === 'restore')
        return attempt(async () => {
          await api('/salesforce/trials', { method: 'POST', body: { id: row.id, act } });
          await stay(async () => {
            await load(true);
            await trialsBacklog(box);
          });
        }, 'Put back');
      const ownerId = box.querySelector(`[data-trial-se="${CSS.escape(row.id)}"]`)?.value || row.seUser?.id || '';
      if (act === 'disable') {
        if (!ownerId) {
          toast(`Choose the SE first${row.se ? ` (${row.se} is not in Kendra by that name)` : ''}.`);
          box.querySelector(`[data-trial-se="${CSS.escape(row.id)}"]`)?.focus();
          return;
        }
        return attempt(async () => {
          const r = await api('/salesforce/trials', { method: 'POST', body: { id: row.id, act, seId: ownerId } });
          await stay(async () => {
            await load(true);
            await trialsBacklog(box);
          });
          toast(`${r.se} has it on their to-do list`);
        });
      }
      if (!ownerId && !row.parked) {
        toast(`Choose the SE of ${row.account}’s POV first${row.se ? ` (${row.se} is not in Kendra by that name)` : ''}.`);
        box.querySelector(`[data-trial-se="${CSS.escape(row.id)}"]`)?.focus();
        return;
      }
      attempt(async () => {
        const r = await api('/salesforce/trials', { method: 'POST', body: { id: row.id, act: 'add', ownerId } });
        await stay(async () => {
          await load(true);
          await trialsBacklog(box);
        });
        if (r.noTask && !r.restored) toast(`${row.account} is in Kendra. No POC task in Salesforce yet: its SE is asked to create it at their next sign-in.`);
        document.dispatchEvent(new CustomEvent('cc:rerender'));
      }, row.parked ? `${row.account} is back in Kendra as it was${row.parked.kept ? `, with ${row.parked.kept}` : ''}` : `${row.account} added to Kendra`);
    }),
  );
}

/** The tab's count: trials not in Kendra, in red when one runs without a POC task. */
export async function trialsCount(el) {
  if (!el || !['team_lead', 'leader', 'vp', 'admin'].includes(state.session?.user?.role)) return;
  const d = await load();
  if (d.denied || !el.isConnected) return;
  const open = d.rows.filter((r) => !r.pov && !r.dismissed);
  const bad = open.filter((r) => r.running && r.taskState === 'no').length;
  // Never a 0 that only means "not read": the report not set, or never brought in, says so.
  if (!d.configured || !d.at) {
    el.textContent = d.configured ? 'not read yet' : 'not set';
    el.className = 'warn-t small';
    el.title = d.configured ? 'The trials report has not been brought in yet: read Salesforce (Get Salesforce data)' : 'Set the trials report link under Get Salesforce data → The Salesforce reports';
    return;
  }
  el.textContent = String(open.length);
  el.title = `From the trials report read ${new Date(d.at).toLocaleString()}: ${d.rows.length} opportunities with a trial`;
  if (bad) el.insertAdjacentHTML('afterend', ` <span class="bad-t small" title="Running without a POC task in Salesforce">· ${bad} no POC task</span>`);
}
