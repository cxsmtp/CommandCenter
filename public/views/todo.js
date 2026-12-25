// To do: where an SE lands when they sign in. Every POV of theirs with something to put right, most urgent first, each
// thing with one button that opens the very place it is done. The same checks as the daily email (GET /todo), so
// what is done here is gone from the list (and from the email) as soon as it is saved.
import { oppTitle, esc, api, state, stageBadge, download, toast, attempt } from '../core.js';

let last = null;
const ARROW = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const greet = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};
/** "Add the SFDC task link (Edit details)" → the button says what to do; where it is done goes under it. */
const split = (action) => {
  const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(action);
  return m ? [m[1], m[2]] : [action, ''];
};

function itemHtml(i, first, oppId, other = false) {
  const [what, where] = split(i.action);
  // Someone else's: what is to be done and a way to the place; the SE does it (no notes sent for them).
  if (other) return `<li class="td-item ${i.level}"><span class="td-dot" aria-hidden="true"></span><div class="td-text"><b>${esc(i.text)}</b><span class="small muted">${esc(i.step)} · ${esc(what)}${where ? ` (${esc(where)})` : ''}</span></div><a class="btn ghost td-go" href="${esc(i.href)}">Open ${ARROW}</a></li>`;
  // Meeting notes not sent yet: the email is downloaded as a draft (the PDF attached) and sent from the SE's own mail —
  // Kendra never emails a customer itself — or marked as sent another way.
  const notes = i.key.startsWith('send-notes-') ? i.key.slice('send-notes-'.length) : '';
  const acts = notes
    ? `<span class="td-acts"><button type="button" class="btn ${first ? 'primary' : ''} td-go" data-eml="${esc(notes)}" data-opp="${esc(oppId)}" title="Opens in Outlook or your mail app with the notes PDF attached: check it and press Send there">Download the email (.eml)</button><button type="button" class="btn ghost td-go" data-sent="${esc(notes)}" data-opp="${esc(oppId)}">Already sent</button><a class="btn ghost td-go" href="${esc(i.href)}" title="Open the meeting">Open</a></span>`
    : `<a class="btn ${first ? 'primary' : ''} td-go" href="${esc(i.href)}">${esc(what)} ${ARROW}</a>`;
  return `<li class="td-item ${i.level}">
    <span class="td-dot" aria-hidden="true"></span>
    <div class="td-text"><b>${esc(i.text)}</b><span class="small muted">${esc(i.step)}${where && !notes ? ` · ${esc(where)}` : notes ? ' · download the draft and send it from your own mail' : ''}</span></div>
    ${acts}
  </li>`;
}

/** One POV's card: its name, stage, whether it is late, and what is to be put right. */
function povCard(p, mkItem) {
  return `<section class="panel td-pov">
        <header><a href="#/opp/${encodeURIComponent(p.id)}" class="td-name">${esc(oppTitle(p))}</a>${stageBadge(p.stage)}${p.late ? '<span class="badge bad">Past its end date</span>' : ''}<span class="td-n">${p.items.length}</span></header>
        <ul class="td-list">${p.items.map(mkItem).join('')}</ul>
      </section>`;
}

/** The manager's team: a bucket per SE with what they have to put right, those with the most urgent first. */
function teamHtml(team) {
  if (!team?.length) return '';
  const waiting = team.filter((s) => s.items);
  const total = team.reduce((n, s) => n + s.items, 0);
  return `<section class="td-team">
    <div class="td-team-head"><h2>By SE</h2><span class="muted small">${total ? `${total} thing${total === 1 ? '' : 's'} to put right across ${waiting.length} of ${team.length} SE${team.length === 1 ? '' : 's'}` : `All ${team.length} SE${team.length === 1 ? ' is' : 's are'} up to date`}</span></div>
    ${team
      .map(
        (s) => `<details class="panel td-se" ${s.bad ? 'open' : ''}>
      <summary><b>${esc(s.name)}</b>${s.team && s.team !== s.name ? `<span class="small muted">${esc(s.team)}’s team</span>` : ''}<span class="spacer"></span>${s.bad ? `<span class="badge bad">${s.bad} urgent</span>` : ''}${s.items ? `<span class="td-n">${s.items}</span>` : '<span class="small ok-t">✓ Up to date</span>'}<span class="muted small">${s.open} open POV${s.open === 1 ? '' : 's'}</span></summary>
      <div class="td-se-body">${s.povs.length ? s.povs.map((p) => povCard(p, (i) => itemHtml(i, false, p.id, true))).join('') : '<p class="small muted" style="margin:0">Nothing waiting on them.</p>'}</div>
    </details>`,
      )
      .join('')}
  </section>`;
}

/** On My to do, for a manager: one line to the team's. */
function teamLink(team) {
  if (!team?.length) return '';
  const n = team.reduce((t, x) => t + x.items, 0);
  return `<p class="small muted td-foot"><a href="#/todo/team">Team to do</a>: ${n ? `${n} thing${n === 1 ? '' : 's'} to put right across your team` : 'your team is up to date'}.</p>`;
}

/** Team to do: a manager's page, a bucket per SE under them. */
function teamPageHtml(d) {
  if (!d) return '<p class="muted">Reading your team’s POVs…</p>';
  const name = (d.name || state.session?.user?.name || '').split(' ')[0];
  const n = (d.team ?? []).reduce((t, x) => t + x.items, 0);
  const head = `<div class="td-head">
    <div><h1>Team to do</h1>
    <p class="muted">${d.team?.length ? (n ? `What the SEs under you${name ? `, ${esc(name)},` : ''} have to put right, a bucket per SE: urgent ones first. Each Open goes to the place it is done; it leaves this list as soon as the SE saves it.` : 'Everyone on your team is up to date.') : 'Nobody under you carries an open POV.'}</p></div>
    <div class="td-links"><a class="btn" href="#/todo">My to do</a><a class="btn ghost" href="#/dashboard">Go to the Portfolio</a></div>
  </div>`;
  return `${head}${teamHtml(d.team)}`;
}

function pageHtml(d) {
  const name = (d?.name || state.session?.user?.name || '').split(' ')[0];
  if (!d) return '<p class="muted">Reading your POVs…</p>';
  const n = d.povs.reduce((t, p) => t + p.items.length, 0);
  const bad = d.povs.reduce((t, p) => t + p.items.filter((i) => i.level === 'bad').length, 0);
  const head = `<div class="td-head">
    <div><h1>${esc(greet())}${name ? `, ${esc(name)}` : ''}</h1>
    <p class="muted">${n ? `${n} thing${n === 1 ? '' : 's'} to put right on ${d.povs.length} of your ${d.open} POV${d.open === 1 ? '' : 's'}${bad ? ` — <b class="td-badtext">${bad} first</b>, in red` : ''}. Each button opens the place it is done; it leaves this list as soon as it is saved.` : d.open ? `All ${d.open} of your POVs are up to date. Thank you.` : 'You have no open POVs of your own.'}</p></div>
    <div class="td-links"><a class="btn ${n ? '' : 'primary'}" href="#/dashboard">Go to the Portfolio</a><a class="btn ghost" href="#/settings/guide">User guide</a></div>
  </div>`;
  if (!n) return `${head}<section class="panel td-empty"><div class="td-check" aria-hidden="true">✓</div><p>Nothing is waiting on you.${d.upToDate ? ` ${d.upToDate} POV${d.upToDate === 1 ? '' : 's'} checked.` : ''}</p></section>${teamLink(d.team)}`;
  let first = true;
  const cards = d.povs
    .map((p) => {
      const items = p.items.map((i) => {
        const h = itemHtml(i, first, p.id);
        first = false;
        return h;
      });
      return `<section class="panel td-pov">
        <header><a href="#/opp/${encodeURIComponent(p.id)}" class="td-name">${esc(oppTitle(p))}</a>${stageBadge(p.stage)}${p.late ? '<span class="badge bad">Past its end date</span>' : ''}<span class="td-n">${p.items.length}</span></header>
        <ul class="td-list">${items.join('')}</ul>
      </section>`;
    })
    .join('');
  return `${head}${cards}${d.upToDate ? `<p class="small muted td-foot">${d.upToDate} other POV${d.upToDate === 1 ? ' is' : 's are'} up to date.</p>` : ''}${teamLink(d.team)}`;
}

export async function renderTodo(main, { crumbs, team = false }) {
  crumbs(`<h2 style="font-size:16px">${team ? 'Team to do' : 'My to do'}</h2>`);
  const draw = () => {
    const html = `<div class="td">${team ? teamPageHtml(last) : pageHtml(last)}</div>`;
    if (main.tdHtml !== html || !main.querySelector('.td')) {
      main.innerHTML = html;
      main.tdHtml = html;
    }
  };
  main.tdDraw = draw;
  draw();
  last = await api('/todo');
  draw();
  if (main.tdWired) return;
  main.tdWired = true;
  main.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-eml],[data-sent]');
    if (!b || !main.querySelector('.td')) return;
    const opp = encodeURIComponent(b.dataset.opp);
    const sid = encodeURIComponent(b.dataset.eml ?? b.dataset.sent);
    b.disabled = true;
    const ok = await attempt(async () => {
      if (b.dataset.eml) {
        const m = await api(`/opportunities/${opp}/sessions/${sid}/mail`, { method: 'POST', body: {} });
        await download(`/opportunities/${opp}/email/eml`, { to: m.to, cc: m.cc, subject: m.subject, body: m.body, attachNotes: b.dataset.eml, template: 'notes' }, 'notes.eml');
      } else await api(`/opportunities/${opp}/sessions/${sid}/sent`, { method: 'POST', body: {} });
      return true;
    });
    b.disabled = false;
    if (!ok) return;
    toast(b.dataset.eml ? 'Draft downloaded: open it, check it and press Send' : 'Marked as sent');
    last = await api('/todo');
    main.tdDraw();
    document.dispatchEvent(new CustomEvent('cc:rerender'));
  });
}
