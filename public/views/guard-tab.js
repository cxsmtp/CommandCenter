// Light Credit Guard, a POV's credit budgets: what the tenant's credits went on in the last 7, 10 or 30 days, by
// action, user, project and application; budgets on a user, a group, a project, an application or the whole tenant,
// for all credits, AI Triage & Remediation, or Fusion; and a restriction when one is used up (the users' AI roles
// removed, or Fusion and Auto Triage turned off on the projects), lifted with what it changed given back.
// Drawn on the POV page and on the customer view, by itself.
import { esc, api, fmt, toast, attempt, ask, when, openDialog, closeDialog } from '../core.js';

const KIND = { all: 'All credits', ai: 'AI Triage & Remediation', fusion: 'Fusion' };
const SCOPE = { tenant: 'Whole tenant', user: 'User', group: 'Group', project: 'Project', application: 'Application' };
const STATE = { ok: ['ok-t', 'Within budget'], warn: ['warn-t', 'Near the budget'], over: ['bad-t', 'Used up'], restricted: ['bad-t', 'Restricted'] };
const r2 = (v) => Math.round(v * 100) / 100;

export function guardTab() {
  return '<div id="guardTab" class="guard"><section class="panel"><div class="body"><p class="muted" style="margin:0">Reading the tenant’s credits…</p></div></section></div>';
}

export async function mountGuard(box, oppId, { present = false } = {}) {
  if (!box) return;
  const base = `/opportunities/${encodeURIComponent(oppId)}/guard`;
  let days = 30;
  let d;
  const alive = () => document.body.contains(box);

  async function read(force = false) {
    try {
      d = await api(`${base}?days=${days}${force ? '&force=1' : ''}`);
    } catch (e) {
      box.innerHTML = `<section class="panel"><div class="body"><p class="bad-t" style="margin:0">${esc(e.message)}</p></div></section>`;
      return false;
    }
    return true;
  }

  const tile = (v, l, sub = '') => `<div class="kpi"><b>${v}</b><span>${esc(l)}</span>${sub ? `<small class="muted">${sub}</small>` : ''}</div>`;
  const top = (title, list, unit = 'credits') => `<div class="cg-top"><h4>${esc(title)}</h4>${list.length ? `<table class="tbl"><thead><tr><th>Name</th><th class="num">Credits</th><th class="num">Actions</th></tr></thead><tbody>${list.slice(0, 8).map((x) => `<tr><td>${esc(x.name)}</td><td class="num">${fmt(x.credits)}</td><td class="num">${fmt(x.count)}</td></tr>`).join('')}</tbody></table>` : `<p class="small muted" style="margin:0">No ${unit} in the window.</p>`}</div>`;

  function chart(byDay) {
    const max = Math.max(1, ...byDay.map((x) => x.credits));
    return `<div class="cg-chart" role="img" aria-label="Credits a day">${byDay.map((x) => `<i style="height:${Math.max(2, Math.round((x.credits / max) * 100))}%" title="${esc(x.day)}: ${fmt(x.credits)} credits"></i>`).join('')}</div>`;
  }

  function draw() {
    if (!alive()) return;
    if (!d.hasTenant) {
      box.innerHTML = '<section class="panel"><div class="body"><p class="muted" style="margin:0">Connect the customer’s Checkmarx One tenant on the Tenant tab first.</p></div></section>';
      return;
    }
    const b = d.breakdown;
    box.innerHTML = `
      <div class="lmz-head">
        <div><h2 class="sec-title" style="margin:0">Light Credit Guard</h2><p class="small muted" style="margin:2px 0 0">Budgets on credits by user, group, project or application, and for Fusion. A light version to show during the POV.</p></div>
        <div class="row center" style="gap:8px"><div class="seg" role="group" aria-label="Window">${[7, 10, 30].map((n) => `<button type="button" data-days="${n}" aria-pressed="${days === n}">Last ${n} days</button>`).join('')}</div><button class="btn ghost sm" data-act="reread" title="Read the credits again">↻</button></div>
      </div>
      ${d.errors?.length ? `<p class="small ${d.activityOk ? 'muted' : 'bad-t'}">${d.errors.map(esc).join(' · ')}</p>` : ''}
      <section class="panel"><div class="head"><h3>Where the credits went</h3><span class="small muted">read ${esc(when(d.readAt))}</span></div><div class="body stack">
        <div class="kpis">
          ${tile(fmt(b.total), 'credits used', `${fmt(b.events)} actions in ${days} days`)}
          ${tile(fmt(b.byKind.ai), 'by AI Triage & Remediation')}
          ${tile(fmt(b.byKind.fusion), 'by Fusion')}
          ${d.pool?.available != null ? tile(fmt(d.pool.available), 'left in the tenant', d.pool.total ? `of ${fmt(d.pool.total)}` : '') : ''}
        </div>
        ${chart(b.byDay)}
        <div class="cg-tops">${top('By action', b.byAction)}${top('By user', b.byUser)}${top('By project', b.byProject)}${b.byApplication.length ? top('By application', b.byApplication) : ''}</div>
      </div></section>
      <section class="panel"><div class="head"><h3>Budgets</h3>${d.canEdit ? '<button class="btn primary sm" data-act="add">Add a budget</button>' : ''}</div>
        ${d.budgets.length ? `<table class="tbl"><thead><tr><th>Budget</th><th>On</th><th class="num">Used</th><th class="num">Budget</th><th style="width:18%">Used</th><th>State</th>${d.canEdit ? '<th></th>' : ''}</tr></thead><tbody>
          ${d.budgets.map((x) => `<tr><td><b>${esc(KIND[x.kind])}</b><div class="small muted">${fmt(x.days)} days · warns at ${fmt(x.warnAt)}%${x.enforce ? ' · restricts by itself' : ''}</div></td><td>${esc(SCOPE[x.scope])}${x.target ? `: ${esc(x.target.label)}` : ''}</td><td class="num">${fmt(x.used)}</td><td class="num">${fmt(x.credits)}</td><td><div class="bar-track"><i style="width:${Math.min(100, x.pct)}%" class="${x.state === 'ok' ? '' : x.state === 'warn' ? 'warn' : 'bad'}"></i></div><span class="small muted">${fmt(x.pct)}%</span></td><td>${x.usageKnown ? `<span class="${STATE[x.state][0]}">${STATE[x.state][1]}</span>` : '<span class="muted">Usage not known</span>'}${x.restriction ? `<div class="small muted">${x.restriction.targets.map((t) => `${esc(t.label)}: ${esc(t.what)}`).join('<br>')}</div><div class="small muted">by ${esc(x.restriction.by)}, ${esc(when(x.restriction.at))}</div>` : ''}</td>
            ${d.canEdit ? `<td class="row" style="gap:6px;justify-content:flex-end">${x.restriction ? `<button class="btn sm primary" data-lift="${esc(x.id)}">Lift</button>` : x.canRestrict ? `<button class="btn sm ${x.state === 'over' ? 'danger-fill' : ''}" data-restrict="${esc(x.id)}">Restrict</button>` : ''}<button class="btn sm ghost" data-edit="${esc(x.id)}">Change</button><button class="btn sm ghost" data-del="${esc(x.id)}" aria-label="Remove">✕</button></td>` : ''}</tr>`).join('')}
        </tbody></table>` : `<p class="empty-line" style="padding:16px">No budgets yet.${d.canEdit ? ' Add one to show how credits can be governed: for example 100 credits of AI Triage & Remediation a week for a developer, or 300 credits of Fusion for a project.' : ''}</p>`}
        <p class="small muted" style="padding:0 16px 14px;margin:0">A restriction on a user or group removes their AI roles (AI Triage & Remediation: create-ai-triage, triage-with-ai, create-ai-remediation, remediate-with-ai; Fusion: create-fusion-scan, manage-fusion); roles that come through a group or a broad role such as ast-admin stay. On a project or application it turns Fusion and Auto Triage off. Lift gives back exactly what was changed.</p>
      </section>
      ${d.restrictions.length ? `<details class="panel fold-panel"><summary><h3>Restrictions so far</h3><span class="small muted">${fmt(d.restrictions.length)}</span></summary><table class="tbl"><thead><tr><th>When</th><th>Budget</th><th>What changed</th><th>Lifted</th></tr></thead><tbody>${d.restrictions.map((r) => `<tr><td>${esc(when(r.at))}<div class="small muted">${esc(r.by)}</div></td><td>${esc(r.budget)}</td><td>${r.targets.map((t) => `${esc(t.label)}: ${esc(t.what)}`).join('<br>')}${r.problems?.length ? `<div class="small warn-t">${r.problems.map(esc).join('<br>')}</div>` : ''}</td><td>${r.liftedAt ? `${esc(when(r.liftedAt))}<div class="small muted">${esc(r.liftedBy ?? '')}</div>` : '<b class="bad-t">Not yet</b>'}</td></tr>`).join('')}</tbody></table></details>` : ''}`;
    wire();
  }

  function budgetForm(x = null) {
    const t = d.targets;
    const opts = (scope, sel) => (scope === 'tenant' ? '' : (t[`${scope}s`] ?? []).map((o) => `<option value="${esc(o.id)}" ${o.id === sel ? 'selected' : ''}>${esc(o.label)}</option>`).join(''));
    openDialog(
      `<form id="cgF" class="dbody"><h2>${x ? 'Change the budget' : 'Add a budget'}</h2>
        <div class="row"><label class="field">For<select name="scope">${Object.entries(SCOPE).map(([k, l]) => `<option value="${k}" ${(x?.scope ?? 'user') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="field grow" id="cgTarget">Which<select name="targetId">${opts(x?.scope ?? 'user', x?.target?.id)}</select></label></div>
        <div class="row"><label class="field">Credits on<select name="kind">${Object.entries(KIND).map(([k, l]) => `<option value="${k}" ${(x?.kind ?? 'ai') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="field">Credits<input type="number" name="credits" min="1" max="1000000" step="1" required value="${esc(x?.credits ?? '')}" placeholder="100"></label>
          <label class="field">Over<select name="days">${[7, 10, 30].map((n) => `<option value="${n}" ${(x?.days ?? 7) === n ? 'selected' : ''}>${n} days</option>`).join('')}</select></label>
          <label class="field">Warn at<input type="number" name="warnAt" min="1" max="100" value="${esc(x?.warnAt ?? 80)}"></label></div>
        <label class="check"><input type="checkbox" name="enforce" ${x?.enforce ? 'checked' : ''}> Restrict by itself when it is used up <span class="small muted">(otherwise it is watched, and you restrict it)</span></label>
        <div class="dialog-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`,
      {
        onOpen(dl) {
          const f = dl.querySelector('#cgF');
          const syncTarget = () => {
            const scope = f.scope.value;
            dl.querySelector('#cgTarget').hidden = scope === 'tenant';
            f.targetId.innerHTML = opts(scope, x?.scope === scope ? x?.target?.id : '');
            if (scope !== 'tenant' && !f.targetId.options.length) f.targetId.innerHTML = `<option value="">No ${scope} found in the tenant</option>`;
          };
          syncTarget();
          f.scope.addEventListener('change', syncTarget);
          dl.querySelector('[data-close]').addEventListener('click', () => closeDialog());
          f.addEventListener('submit', async (e) => {
            e.preventDefault();
            const body = { scope: f.scope.value, targetId: f.targetId.value, kind: f.kind.value, credits: Number(f.credits.value), days: Number(f.days.value), warnAt: Number(f.warnAt.value), enforce: f.enforce.checked };
            const out = await attempt(() => api(x ? `${base}/budgets/${encodeURIComponent(x.id)}?days=${days}` : `${base}/budgets?days=${days}`, { method: x ? 'PUT' : 'POST', body }), 'Budget saved');
            if (out) {
              d = out;
              closeDialog();
              draw();
            }
          });
        },
      },
    );
  }

  function wire() {
    for (const b of box.querySelectorAll('[data-days]'))
      b.addEventListener('click', async () => {
        days = Number(b.dataset.days);
        if (await read()) draw();
      });
    box.querySelector('[data-act="reread"]')?.addEventListener('click', async () => (await read(true)) && draw());
    box.querySelector('[data-act="add"]')?.addEventListener('click', () => budgetForm());
    for (const b of box.querySelectorAll('[data-edit]')) b.addEventListener('click', () => budgetForm(d.budgets.find((x) => x.id === b.dataset.edit)));
    for (const b of box.querySelectorAll('[data-del]'))
      b.addEventListener('click', async () => {
        if (!(await ask('Remove this budget?', { ok: 'Remove', danger: true }))) return;
        const out = await attempt(() => api(`${base}/budgets/${encodeURIComponent(b.dataset.del)}?days=${days}`, { method: 'DELETE' }), 'Budget removed');
        if (out) ((d = out), draw());
      });
    for (const b of box.querySelectorAll('[data-restrict]'))
      b.addEventListener('click', async () => {
        const x = d.budgets.find((y) => y.id === b.dataset.restrict);
        const who = x.scope === 'user' || x.scope === 'group' ? `${x.scope === 'user' ? 'This user' : 'Every member of this group'} loses ${x.kind === 'fusion' ? 'the Fusion roles' : x.kind === 'ai' ? 'the AI Triage & Remediation roles' : 'the AI Triage & Remediation and Fusion roles'} in the customer’s tenant until you lift it.` : `${x.kind === 'ai' ? 'Auto Triage is' : x.kind === 'fusion' ? 'Fusion is' : 'Fusion and Auto Triage are'} turned off on ${x.scope === 'project' ? 'the project' : 'the application’s projects'} until you lift it.`;
        if (!(await ask(`Restrict ${x.target?.label ?? ''} now?`, { detail: `${who} Lift gives back exactly what was changed.`, ok: 'Restrict', danger: true }))) return;
        b.disabled = true;
        const out = await attempt(() => api(`${base}/restrict/${encodeURIComponent(x.id)}?days=${days}`, { method: 'POST', body: {} }));
        if (out) {
          d = out;
          toast(`Restricted: ${fmt(out.restricted.targets)} change${out.restricted.targets === 1 ? '' : 's'}${out.restricted.problems.length ? ` · ${out.restricted.problems[0]}` : ''}`);
          draw();
        } else b.disabled = false;
      });
    for (const b of box.querySelectorAll('[data-lift]'))
      b.addEventListener('click', async () => {
        b.disabled = true;
        const out = await attempt(() => api(`${base}/lift/${encodeURIComponent(b.dataset.lift)}?days=${days}`, { method: 'POST', body: {} }));
        if (out) {
          d = out;
          toast(out.lifted.problems.length ? `Lifted, but not all given back: ${out.lifted.problems[0]}` : 'Lifted: everything given back', { bad: Boolean(out.lifted.problems.length) });
          draw();
        } else b.disabled = false;
      });
  }

  if (await read()) draw();
  // Budgets that restrict by themselves are checked each time the credits are read: every 2 minutes while open.
  const tick = setInterval(async () => {
    if (!alive()) return clearInterval(tick);
    if (document.visibilityState !== 'visible' || document.querySelector('dialog[open]')) return;
    if (await read()) draw();
  }, 120_000);
  void present;
}
