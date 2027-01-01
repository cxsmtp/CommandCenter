// Weekly emails: what each SE is to complete (Salesforce, success criteria, the manager's notes) and each account manager
// (MEDDIC, the opportunity), drafted for the manager. Kendra never sends them: download, press Send in Outlook, mark as
// sent. What was asked is remembered, so the next one is a reminder with only what is still open.
import { esc, api, when, day, toast, attempt, ask } from '../core.js';
import { ideas } from '../suggest.js';
import { getEmail, getTitle, isGmail, mailName } from '../mail-app.js';

let d = null;
let due = '';
let note = '';
let open = '';
let fieldsOpen = false;

const NOTES = [{ i: '📋', t: 'These records go into this week’s forecast review.' }, { i: '⏰', t: 'I will go through what is left in our next 1:1.' }, { i: '🙋', t: 'Call me if anything here is blocked.' }];
const STATE = {
  new: ['accent', '✉️ To send'],
  remind: ['bad', '⏰ Reminder'],
  sent: ['', '📨 Sent'],
  clear: ['ok', '🎉 All done'],
};
const ready = (p) => ['new', 'remind'].includes(p.state) && p.n > 0;
const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function rowHtml(p) {
  const [cls, label] = STATE[p.state];
  const k = esc(p.key);
  const last = p.last;
  const bits = [
    p.n ? `<b>${p.n}</b> open on ${count(p.povs.length, p.kind === 'am' ? 'deal' : 'POV')}` : '',
    p.urgent ? `<span class="bad-t">${p.urgent} urgent</span>` : '',
    last && p.done ? `<span class="ok-t">✓ ${p.done} done</span>` : '',
    last && p.still ? `${p.still} asked before` : '',
    last && p.fresh ? `${p.fresh} new` : '',
  ].filter(Boolean).join(' · ');
  return `<li class="ch-row" data-key="${k}">
    <div class="ch-who"><b>${esc(p.name)}</b> <span class="badge ${cls}">${label}${p.state === 'remind' && p.reminder > 1 ? ` ${p.reminder}` : ''}</span>
      <span class="small muted">${bits}${last ? ` · 📨 ${esc(day(last.at))}, due ${esc(day(last.due))}` : ''}</span>
      ${p.unread ? `<span class="small warn-t">☁️ Salesforce not read since: ${p.unread} may be done already</span>` : ''}
      ${p.kind === 'am' && !p.email && p.n ? `<form class="ch-mail" data-mailfor="${k}"><input name="email" type="email" required placeholder="📧 Their email address" aria-label="Email address of ${esc(p.name)}">${p.guess ? ideas([{ i: '💡', t: p.guess }], 'email') : ''}<button class="btn sm">Save</button></form>` : ''}
      ${p.kind === 'se' && !p.email && p.n ? '<span class="small warn-t">No email address in Kendra (Settings → People)</span>' : ''}</div>
    <div class="ch-acts">
      ${p.n ? `<button type="button" class="btn ghost sm" data-see="${k}" aria-expanded="${open === p.key}">👁 ${open === p.key ? 'Close' : 'See'}</button>` : ''}
      ${p.n && p.email ? `<button type="button" class="btn sm" data-get="${k}" title="${getTitle()}">${isGmail() ? '✉️ Gmail' : '⬇️ Email'}</button>` : ''}
      ${p.drafted ? `<button type="button" class="btn sm primary" data-sent="${k}">✅ I sent it</button>` : ''}
    </div>
    ${open === p.key ? '<div class="ch-view"><p class="small muted">Drafting…</p></div>' : ''}
  </li>`;
}

function html() {
  if (!d) return '<p class="muted">Drafting this week’s emails…</p>';
  const list = d.people.filter(ready);
  const can = list.filter((p) => p.email);
  const drafted = d.people.filter((p) => p.drafted);
  const old = !d.readAt || Date.now() - Date.parse(d.readAt) > 12 * 3_600_000;
  const group = (kind, title, what) => {
    const rows = d.people.filter((p) => p.kind === kind);
    return `<section class="panel"><div class="head"><h3>${title}</h3><span class="small muted">${what}</span></div>${rows.length ? `<ul class="ch-list">${rows.map(rowHtml).join('')}</ul>` : '<div class="body"><p class="muted" style="margin:0">🎉 Nothing to ask</p></div>'}</section>`;
  };
  return `<div class="td-head"><div><h1>Weekly emails</h1>
      <p class="muted">${isGmail() ? '✉️ Open in Gmail → 📤 send' : '⬇️ Download → 📤 send from Outlook'} → ✅ mark as sent. Next time only what is still open.</p></div>
      <div class="td-links"><a class="btn" href="#/todo/team">Team to do</a></div></div>
    <section class="panel"><div class="body ch-top">
      <label class="field">⏰ Due by<input type="date" name="due" value="${esc(due)}" min="${esc(d.today)}"></label>
      <label class="field ch-note">💬 Your own words on top (optional)<textarea name="note" rows="2">${esc(note)}</textarea></label>
      ${ideas(NOTES, 'note')}
      <div class="ch-go">${can.length && isGmail() ? '<span class="small">✉️ Press <b>Gmail</b> beside each</span>' : can.length ? `<button type="button" class="btn ${drafted.length ? '' : 'primary'}" data-all>⬇️ Download ${can.length === 1 ? 'the email' : `all ${can.length}`}</button>` : list.length ? '' : '<b class="ok-t">🎉 Nothing to send now</b>'}
        ${drafted.length ? `<button type="button" class="btn primary" data-allsent>✅ I sent ${drafted.length === 1 ? `${esc(drafted[0].name)}’s` : `all ${drafted.length}`}</button>` : ''}
        ${list.length > can.length ? `<span class="small warn-t">📧 ${list.length - can.length} without an email address</span>` : ''}
        <span class="small ${old ? 'warn-t' : 'muted'}">☁️ Salesforce read ${d.readAt ? esc(when(d.readAt)) : 'never'}${old ? ' · <a href="#/settings/meddic">read it first</a>' : ''}</span></div>
    </div></section>
    ${group('se', 'SEs', '☁️ Salesforce tasks · 🎯 success criteria · 📣 your notes')}
    ${group('am', 'Account managers', '🩺 MEDDIC · ☁️ the opportunity')}
    ${d.fields.length ? `<details class="panel ch-log ch-fields" ${fieldsOpen ? 'open' : ''}><summary><h3>New from your reports</h3><span class="small muted">${d.fields.length}</span></summary><div class="table-wrap"><table><thead><tr><th>Salesforce field</th><th>Filled</th><th>Ask when empty</th></tr></thead><tbody>${d.fields.map((x) => `<tr><td><b>${esc(x.label)}</b></td><td data-v="${x.on ? x.filled / x.on : 0}">${x.filled} of ${x.on}</td><td><span class="seg" role="group" aria-label="Who is asked for ${esc(x.label)}">${[['', '🙅 Nobody'], ['se', '🛠️ SE'], ['am', '💼 Account manager']].map(([k, l]) => `<button type="button" class="btn sm ${x.ask === k ? 'primary' : 'ghost'}" aria-pressed="${x.ask === k}" data-field="${esc(x.label)}" data-ask="${k}">${l}</button>`).join(' ')}</span></td></tr>`).join('')}</tbody></table></div></details>` : ''}
    ${d.log.length ? `<details class="panel ch-log"><summary><h3>Sent emails</h3><span class="small muted">${d.log.length}</span></summary><div class="table-wrap"><table><thead><tr><th>Sent</th><th>To</th><th>Subject</th><th>Asked</th><th>By</th><th></th></tr></thead><tbody>${d.log.map((x) => `<tr><td data-v="${esc(x.at)}">${esc(when(x.at))}</td><td>${esc(x.name)}</td><td>${esc(x.subject)}</td><td>${x.n}</td><td>${esc(x.byName)}</td><td><button type="button" class="btn ghost sm" data-old="${esc(x.id)}">👁 See</button>${x.mine ? `<button type="button" class="btn ghost sm" data-unsent="${esc(x.id)}">Not sent</button>` : ''}</td></tr>`).join('')}</tbody></table></div></details>` : ''}`;
}

/** The email as it will look, in a frame of its own: nothing in it runs. */
const frame = (x) => `<p class="small" style="margin:0 0 6px"><b>To</b> ${esc(x.to.join(', ') || '—')}${x.cc.length ? ` · <b>Cc</b> ${esc(x.cc.join(', '))}` : ''}<br><b>${esc(x.subject)}</b></p><iframe class="ch-frame" sandbox="" title="${esc(x.subject)}" srcdoc="${esc(x.html)}"></iframe>`;

export async function renderChase(main, { crumbs }) {
  crumbs('<h2 style="font-size:16px">Weekly emails</h2>');
  const here = location.hash;
  const at = () => location.hash === here && main.querySelector('.ch');
  const draw = () => {
    const logOpen = main.querySelector('.ch-log:not(.ch-fields)')?.open;
    fieldsOpen = main.querySelector('.ch-fields')?.open ?? d?.fields.some((x) => !x.ask && Date.now() - Date.parse(x.first) < 7 * 86_400_000) ?? false;
    main.innerHTML = `<div class="td ch">${html()}</div>`;
    main.tdHtml = '';
    if (logOpen) main.querySelector('.ch-log:not(.ch-fields)')?.setAttribute('open', '');
    if (open) show();
  };
  const show = async () => {
    const key = open;
    const x = await attempt(() => api('/chase/preview', { method: 'POST', body: { who: [key], due, note } }));
    const box = main.querySelector(`.ch-row[data-key="${CSS.escape(key)}"] .ch-view`);
    if (x && box && open === key) box.innerHTML = frame(x);
  };
  const load = async () => {
    const fresh = await api('/chase');
    if (location.hash !== here) return;
    d = fresh;
    if (!due || due < d.today) due = d.due;
    if (open && !d.people.some((p) => p.key === open && p.n)) open = '';
    draw();
  };
  if (!d || !main.querySelector('.ch')) draw();
  await load();
  if (main.chWired) return;
  main.chWired = true;
  let later;
  main.addEventListener('input', (e) => {
    if (!at()) return;
    if (e.target.name === 'due' && e.target.value) due = e.target.value;
    else if (e.target.name === 'note') note = e.target.value;
    else return;
    clearTimeout(later);
    if (open) later = setTimeout(show, 500);
  });
  main.addEventListener('submit', async (e) => {
    const f = e.target.closest('[data-mailfor]');
    if (!f || !at()) return;
    e.preventDefault();
    if (await attempt(() => api('/chase/address', { method: 'POST', body: { who: [f.dataset.mailfor], email: f.elements.email.value } }), 'Saved for every week')) await load();
  });
  main.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-see],[data-get],[data-sent],[data-all],[data-allsent],[data-old],[data-unsent],[data-field]');
    if (!b || !at()) return;
    const x = b.dataset;
    if ('see' in x) {
      open = open === x.see ? '' : x.see;
      return draw();
    }
    if ('field' in x) {
      if (await attempt(() => api('/chase/field', { method: 'POST', body: { label: x.field, ask: x.ask } }), x.ask ? 'Asked for in the weekly emails' : 'Not asked for')) await load();
      return;
    }
    if ('old' in x) {
      const m = await attempt(() => api(`/chase/sent/${encodeURIComponent(x.old)}`));
      if (!m) return;
      const dl = Object.assign(document.createElement('dialog'), { className: 'dialog ch-dialog' });
      dl.innerHTML = `${frame(m)}<div class="dialog-actions"><button type="button" class="btn">Close</button></div>`;
      dl.addEventListener('click', (ev) => ev.target.closest('.btn') && dl.close());
      dl.addEventListener('close', () => dl.remove());
      document.body.append(dl);
      return dl.showModal();
    }
    if ('unsent' in x && !(await ask('Take it off the sent emails?', { title: 'Not sent', ok: 'Take it off', detail: 'What it asked no longer counts as asked.' }))) return;
    b.disabled = true;
    const who = 'all' in x ? d.people.filter((p) => ready(p) && p.email).map((p) => p.key) : 'allsent' in x ? d.people.filter((p) => p.drafted).map((p) => p.key) : [x.get ?? x.sent];
    const ok = await attempt(async () => {
      if ('get' in x || 'all' in x) await getEmail('/chase/eml', { who, due, note }, who.length > 1 ? 'Weekly emails.zip' : 'email.eml');
      else if ('unsent' in x) await api(`/chase/sent/${encodeURIComponent(x.unsent)}`, { method: 'DELETE' });
      else await api('/chase/sent', { method: 'POST', body: { who } });
      return true;
    });
    b.disabled = false;
    if (!ok) return;
    toast('get' in x || 'all' in x ? `Send it from ${mailName()}, then press “I sent it”` : 'unsent' in x ? 'Taken off' : '📨 Logged: the reminder is drafted if it is not done in time');
    await load();
  });
}
