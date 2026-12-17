// To do: where an SE lands when they sign in. Every POV of theirs with something to put right, most urgent first, each
// thing with one button that opens the very place it is done. The same checks as the daily email (GET /todo), so
// what is done here is gone from the list (and from the email) as soon as it is saved.
import { esc, api, state, stageBadge } from '../core.js';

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

function itemHtml(i, first) {
  const [what, where] = split(i.action);
  return `<li class="td-item ${i.level}">
    <span class="td-dot" aria-hidden="true"></span>
    <div class="td-text"><b>${esc(i.text)}</b><span class="small muted">${esc(i.step)}${where ? ` · ${esc(where)}` : ''}</span></div>
    <a class="btn ${first ? 'primary' : ''} td-go" href="${esc(i.href)}">${esc(what)} ${ARROW}</a>
  </li>`;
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
  if (!n) return `${head}<section class="panel td-empty"><div class="td-check" aria-hidden="true">✓</div><p>Nothing is waiting on you.${d.upToDate ? ` ${d.upToDate} POV${d.upToDate === 1 ? '' : 's'} checked.` : ''}</p></section>`;
  let first = true;
  const cards = d.povs
    .map((p) => {
      const items = p.items.map((i) => {
        const h = itemHtml(i, first);
        first = false;
        return h;
      });
      return `<section class="panel td-pov">
        <header><a href="#/opp/${encodeURIComponent(p.id)}" class="td-name">${esc(p.customer)}</a>${stageBadge(p.stage)}${p.late ? '<span class="badge bad">Past its end date</span>' : ''}<span class="td-n">${p.items.length}</span></header>
        <ul class="td-list">${items.join('')}</ul>
      </section>`;
    })
    .join('');
  return `${head}${cards}${d.upToDate ? `<p class="small muted td-foot">${d.upToDate} other POV${d.upToDate === 1 ? ' is' : 's are'} up to date.</p>` : ''}`;
}

export async function renderTodo(main, { crumbs }) {
  crumbs('<h2 style="font-size:16px">To do</h2>');
  const draw = () => {
    const html = `<div class="td">${pageHtml(last)}</div>`;
    if (main.tdHtml !== html || !main.querySelector('.td')) {
      main.innerHTML = html;
      main.tdHtml = html;
    }
  };
  draw();
  last = await api('/todo');
  draw();
}
