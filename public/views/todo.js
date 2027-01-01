// To do: where an SE lands when they sign in. Every POV of theirs with something to put right, most urgent first, each
// thing with one button that opens the very place it is done. The same checks as the daily email (GET /todo), so
// what is done here is gone from the list (and from the email) as soon as it is saved.
import { reviewsHtml } from './updates.js';
import { oppTitle, esc, api, state, stageBadge, day, toast, attempt, ask, local, excludeTodo, excludedHtml } from '../core.js';
import { ideas, forExcluded, forTrial } from '../suggest.js';
import { getEmail, getLabel, getTitle } from '../mail-app.js';

let step = '';

let last = null;

// Every SE and every opportunity starts closed; the ones a person opened stay open (and the ones closed stay closed)
// when they come back, reload, or the list is drawn again. Kept in their browser, per person.
const openKey = () => `cc.todo.open.${state.session?.user?.id ?? ''}`;
const isOpen = (k) => local.get(openKey(), []).includes(k);
function keepOpen(k, open) {
  const others = local.get(openKey(), []).filter((x) => x !== k);
  local.set(openKey(), open ? [...others, k].slice(-500) : others);
}
const fold = (k) => `data-fold="${esc(k)}"${isOpen(k) ? ' open' : ''}`;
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

function itemHtml(i, first, oppId, other = false, canExclude = false) {
  const [what, where] = split(i.action);
  // Someone else's: what is to be done and a way to the place; the SE does it (no notes sent for them).
  if (other) return `<li class="td-item ${i.level}"><span class="td-dot" aria-hidden="true"></span><div class="td-text"><b>${esc(i.text)}</b><span class="small muted">${esc(i.step)} · ${esc(what)}${where ? ` (${esc(where)})` : ''}</span></div><span class="td-acts"><a class="btn ghost td-go" href="${esc(i.href)}">Open ${ARROW}</a>${canExclude ? `<button type="button" class="btn ghost td-go" data-exclude="${esc(i.key)}" data-opp="${esc(oppId)}" data-text="${esc(i.text)}">🚫 Exclude</button>` : ''}</span></li>`;
  // Meeting notes not sent yet: the email is downloaded as a draft (the PDF attached) and sent from the SE's own mail —
  // Kendra never emails a customer itself — or marked as sent another way.
  const notes = i.key.startsWith('send-notes-') ? i.key.slice('send-notes-'.length) : '';
  const acts = notes
    ? `<span class="td-acts"><button type="button" class="btn ${first ? 'primary' : ''} td-go" data-eml="${esc(notes)}" data-opp="${esc(oppId)}" title="${getTitle()}">${getLabel()}</button><button type="button" class="btn ghost td-go" data-sent="${esc(notes)}" data-opp="${esc(oppId)}">Already sent</button><a class="btn ghost td-go" href="${esc(i.href)}" title="Open the meeting">Open</a></span>`
    : `<span class="td-acts"><a class="btn ${first ? 'primary' : ''} td-go" href="${esc(i.href)}"${/^https:/.test(i.href) ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(what)} ${ARROW}</a>${doneButtons(i, oppId)}</span>`;
  return `<li class="td-item ${i.level}">
    <span class="td-dot" aria-hidden="true"></span>
    <div class="td-text"><b>${esc(i.text)}</b>${i.how ? `<span class="small">${esc(i.how)}</span>` : ''}<span class="small muted">${esc(i.step)}${where && !notes ? ` · ${esc(where)}` : notes ? ' · send it from your own mail' : ''}</span></div>
    ${acts}
  </li>`;
}

/** What closes an item right here: done in Salesforce, the support case raised, a manager's ask done, the tenant
 *  kept for production (the one reason a closed POV's tenant goes on). */
function doneButtons(i, oppId) {
  const o = esc(oppId);
  const k = esc(i.key);
  const t = esc(i.text);
  if (i.done === 'sf') return `<button type="button" class="btn ghost td-go" data-done="${k}" data-kind="sf" data-opp="${o}" data-text="${t}" title="Gone from the list until the next Salesforce read checks it">Done in Salesforce</button>`;
  if (i.key.startsWith('manager-')) return `<button type="button" class="btn ghost td-go" data-mdone="${esc(i.key.slice(8))}" data-opp="${o}">Done</button>`;
  if (i.done === 'case') return `<button type="button" class="btn ghost td-go" data-done="${k}" data-kind="case" data-opp="${o}" data-text="${t}" title="Gone from the list for a week, while support disables the tenant">Support case raised</button>${i.production ? `<button type="button" class="btn ghost td-go" data-prod data-opp="${o}">Keep for production</button>` : ''}`;
  return '';
}

/** How to clear the list: a chip per step with how many are in it and how each is done; one picks the step shown. */
function guideHtml(d) {
  const all = d.povs.flatMap((p) => p.items);
  const quick = all.filter((i) => i.done || i.key.startsWith('manager-')).length;
  const steps = (d.guide ?? []).map((g) => ({ ...g, n: all.filter((i) => i.stepKey === g.key).length })).filter((g) => g.n);
  const other = all.filter((i) => !(d.guide ?? []).some((g) => g.key === i.stepKey)).length;
  if (other) steps.push({ key: 'other', title: 'Anything else', how: 'Open it: the button goes to the place it is done.', n: other });
  const cur = steps.find((g) => g.key === step);
  return `<section class="panel td-guide"><div class="body stack" style="gap:8px">
    <p style="margin:0">🔴 Red first. Press, save, gone.${quick ? ` ☁️ Already done in Salesforce? Press <b>Done in Salesforce</b>.` : ''}</p>
    <div class="td-steps"><button type="button" class="chip-btn ${step ? '' : 'on'}" data-step="">All ${all.length}</button>${steps.map((g) => `<button type="button" class="chip-btn ${g.key === step ? 'on' : ''}" data-step="${esc(g.key)}" title="${esc(g.how)}">${esc(g.title)} ${g.n}</button>`).join('')}</div>
    ${cur ? `<p class="small muted" style="margin:0">${esc(cur.how)}</p>` : ''}
  </div></section>`;
}

/** How many things are to be put right on a POV: a question (who the main technical contact is) is not one. */
const toDo = (p) => p.items.filter((i) => i.level !== 'info').length;

/** One POV's card: its name, stage, whether it is late, and, once opened, what is to be put right. */
function povCard(p, items, where) {
  const bad = p.items.filter((i) => i.level === 'bad').length;
  return `<details class="panel td-pov" ${fold(`${where}:${p.id ?? p.external}`)}>
        <summary>${p.external ? `<a href="${esc(p.external)}" target="_blank" rel="noopener noreferrer" class="td-name">${esc(oppTitle(p))} ↗</a><span class="badge">Not in Kendra</span>` : p.id.startsWith('trial-') ? `<span class="td-name">${esc(oppTitle(p))}</span><span class="badge">Not in Kendra</span>` : `<a href="#/opp/${encodeURIComponent(p.id)}" class="td-name">${esc(oppTitle(p))}</a>`}${stageBadge(p.stage)}${p.via ? `<span class="badge" title="The main technical contact is the partner">Via ${esc(p.via.replace(/^the partner$/, 'a partner'))}</span>` : ''}${p.late ? '<span class="badge bad">Past its end date</span>' : ''}<span class="spacer"></span>${bad ? `<span class="badge bad">${bad} urgent</span>` : ''}${toDo(p) ? `<span class="td-n">${toDo(p)}</span>` : p.items.length ? '<span class="small muted">a question</span>' : '<span class="small ok-t">✓</span>'}</summary>
        ${items.length ? `<ul class="td-list">${items.join('')}</ul>` : ''}${excludedHtml(p.excluded, p.id, p.canExclude)}
      </details>`;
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
        (s) => `<details class="panel td-se" ${fold(`se:${s.id ?? s.name}`)}>
      <summary><b>${esc(s.name)}</b>${s.team && s.team !== s.name ? `<span class="small muted">${esc(s.team)}’s team</span>` : ''}<span class="spacer"></span>${s.waited?.length ? `<span class="badge warn" title="${esc(s.waited.map((w) => `${w.customer}: ${w.text} (${w.days} working days)`).join('\n'))}">⏰ ${s.waited.length} waiting 5+ days</span>` : ''}${s.bad ? `<span class="badge bad">${s.bad} urgent</span>` : ''}${s.items ? `<span class="td-n">${s.items}</span>` : '<span class="small ok-t">✓ Up to date</span>'}<span class="muted small">${s.open} open POV${s.open === 1 ? '' : 's'}</span></summary>
      <div class="td-se-body">${s.povs.length ? s.povs.map((p) => povCard(p, p.items.map((i) => itemHtml(i, false, p.id, true, p.canExclude)), 'team')).join('') : '<p class="small muted" style="margin:0">Nothing waiting on them.</p>'}</div>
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

/** Trials still running on POVs added late or cancelled, and whether a support case to stop each is on record. Folded, and
 *  gone when there are none (or once an Admin turns it off: Settings → Organisation). */
function casesHtml(list) {
  if (!list?.length) return '';
  const no = list.filter((x) => !x.caseUrl).length;
  return `<details class="panel" ${fold('cases')}><summary class="body"><b>Trials to stop</b> <span class="small muted">${list.length} still running on a POV added late or cancelled${no ? ` · ${no} without a support case` : ''}</span></summary><div class="table-wrap"><table><thead><tr><th>POV</th><th>SE</th><th>Why</th><th>Trial ends</th><th>Support case</th></tr></thead><tbody>${list.map((x) => `<tr><td><a href="#/opp/${encodeURIComponent(x.id)}">${esc(x.customer)}</a></td><td>${esc(x.se)}</td><td>${x.kind === 'late' ? 'Added late' : 'POV cancelled'}</td><td data-v="${esc(x.end)}">${x.end ? esc(day(x.end)) : '—'}</td><td>${x.caseUrl ? `<a href="${esc(x.caseUrl)}" target="_blank" rel="noopener noreferrer">Open ↗</a>` : '<span class="muted">None yet</span>'}</td></tr>`).join('')}</tbody></table></div></details>`;
}

/** Team to do: a manager's page, a bucket per SE under them. */
function teamPageHtml(d) {
  if (!d) return '<p class="muted">Reading your team’s POVs…</p>';
  const n = (d.team ?? []).reduce((t, x) => t + x.items, 0);
  const head = `<div class="td-head">
    <div><h1>Team to do</h1>
    <p class="muted">${d.team?.length ? (n ? '📌 What your SEs still have to do, urgent first' : '🎉 Everyone on your team is up to date') : 'Nobody under you carries an open POV.'}</p></div>
    <div class="td-links"><a class="btn primary" href="#/todo/emails" title="What each SE and account manager is to complete, drafted for you to send">📧 Weekly emails</a><a class="btn" href="#/todo">My to do</a><a class="btn ghost" href="#/dashboard">Go to the Portfolio</a></div>
  </div>`;
  return `${head}${teamHtml(d.team)}${casesHtml(d.cases)}`;
}

function pageHtml(d) {
  const name = (d?.name || state.session?.user?.name || '').split(' ')[0];
  if (!d) return '<p class="muted">Reading your POVs…</p>';
  const n = d.povs.reduce((t, p) => t + toDo(p), 0);
  const asked = d.povs.filter((p) => p.items.some((i) => i.level === 'info')).length;
  const bad = d.povs.reduce((t, p) => t + p.items.filter((i) => i.level === 'bad').length, 0);
  const head = `<div class="td-head">
    <div><h1>${esc(greet())}${name ? `, ${esc(name)}` : ''}</h1>
    <p class="muted">${n ? `📌 ${n} to do on ${d.povs.filter(toDo).length} of your ${d.open} POV${d.open === 1 ? '' : 's'}${bad ? ` · <b class="td-badtext">🔴 ${bad} first</b>` : ''}` : d.open ? `🎉 All ${d.open} of your POVs are up to date. Thank you.${asked ? ` One question on ${asked} of them.` : ''}` : 'You have no open POVs of your own.'}</p></div>
    <div class="td-links"><a class="btn ${n ? '' : 'primary'}" href="#/dashboard">Go to the Portfolio</a><a class="btn ghost" href="#/settings/guide">User guide</a></div>
  </div>`;
  const toRead = reviewsHtml(d.reviews);
  if (!n && toRead) return `${head}${toRead}${teamLink(d.team)}`;
  if (!n) return `${head}<section class="panel td-empty"><div class="td-check" aria-hidden="true">✓</div><p>Nothing is waiting on you.${d.upToDate ? ` ${d.upToDate} POV${d.upToDate === 1 ? '' : 's'} checked.` : ''}</p></section>${teamLink(d.team)}`;
  let first = true;
  const cards = d.povs
    .map((p) => ({ ...p, items: step ? p.items.filter((i) => (step === 'other' ? !(d.guide ?? []).some((g) => g.key === i.stepKey) : i.stepKey === step)) : p.items }))
    .filter((p) => p.items.length)
    .map((p) => {
      const items = p.items.map((i) => {
        const h = itemHtml(i, first, p.id);
        first = false;
        return h;
      });
      return povCard(p, items, 'mine');
    })
    .join('');
  return `${head}${toRead}${guideHtml(d)}${cards}${d.upToDate ? `<p class="small muted td-foot">${d.upToDate} other POV${d.upToDate === 1 ? ' is' : 's are'} up to date.</p>` : ''}${teamLink(d.team)}`;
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
  // The list can take a while for a big team: if someone has gone to another page meanwhile, it is not drawn over it.
  const here = location.hash;
  const fresh = await api('/todo');
  if (location.hash !== here) return;
  last = fresh;
  draw();
  if (main.tdWired) return;
  main.tdWired = true;
  // "toggle" does not bubble: caught on its way down.
  main.addEventListener('toggle', (e) => e.target.dataset?.fold && keepOpen(e.target.dataset.fold, e.target.open), true);
  main.addEventListener('click', async (e) => {
    const s = e.target.closest('[data-step]');
    if (s && main.querySelector('.td')) {
      step = s.dataset.step;
      main.tdDraw();
      return;
    }
    const x = e.target.closest('[data-exclude],[data-unexclude]');
    if (x && main.querySelector('.td')) {
      const back = 'unexclude' in x.dataset;
      if (await excludeTodo(x.dataset.opp, back ? x.dataset.unexclude : x.dataset.exclude, x.dataset.text, { back, suggest: ideas(x.dataset.opp.startsWith('trial-') ? forTrial() : forExcluded(), 'answer') })) {
        last = await api('/todo');
        main.tdDraw();
        document.dispatchEvent(new CustomEvent('cc:rerender'));
      }
      return;
    }
    const q = e.target.closest('[data-done],[data-mdone],[data-prod],[data-read]');
    if (q && main.querySelector('.td')) {
      const opp = encodeURIComponent(q.dataset.opp);
      if ('prod' in q.dataset) {
        const yes = await ask('Keep this tenant after the POV because it becomes the customer’s production tenant?', { title: 'Keep the tenant', ok: 'Yes, it goes to production', detail: 'A tenant does not go on after its POV closes; this is the only reason to keep it. It is recorded on the POV and in the audit log.' });
        if (!yes) return;
      }
      q.disabled = true;
      const ok = await attempt(async () => {
        if ('prod' in q.dataset) await api(`/opportunities/${opp}/tenant-production`, { method: 'POST', body: { keep: true } });
        else if (q.dataset.read) await api(`/opportunities/${opp}/updates/${encodeURIComponent(q.dataset.read)}/reviewed`, { method: 'POST', body: {} });
        else if (q.dataset.mdone) await api(`/opportunities/${opp}/manager-notes/${encodeURIComponent(q.dataset.mdone)}`, { method: 'PATCH', body: { done: true } });
        else await api(`/opportunities/${opp}/todo-done`, { method: 'POST', body: { key: q.dataset.done, kind: q.dataset.kind, text: q.dataset.text } });
        return true;
      });
      q.disabled = false;
      if (!ok) return;
      toast('prod' in q.dataset ? 'Kept for production: recorded on the POV' : q.dataset.kind === 'sf' ? 'Marked done: the next Salesforce read checks it' : q.dataset.kind === 'case' ? 'Marked done: back in a week if the tenant still works' : q.dataset.read ? 'Thanks: they know you read it' : 'Done: your manager will see it');
      last = await api('/todo');
      main.tdDraw();
      document.dispatchEvent(new CustomEvent('cc:rerender'));
      return;
    }
    const b = e.target.closest('[data-eml],[data-sent]');
    if (!b || !main.querySelector('.td')) return;
    const opp = encodeURIComponent(b.dataset.opp);
    const sid = encodeURIComponent(b.dataset.eml ?? b.dataset.sent);
    b.disabled = true;
    let say = 'Marked as sent';
    const ok = await attempt(async () => {
      if (b.dataset.eml) {
        const m = await api(`/opportunities/${opp}/sessions/${sid}/mail`, { method: 'POST', body: {} });
        say = await getEmail(`/opportunities/${opp}/email/eml`, { to: m.to, cc: m.cc, subject: m.subject, body: m.body, attachNotes: b.dataset.eml, template: 'notes' }, 'notes.eml');
      } else await api(`/opportunities/${opp}/sessions/${sid}/sent`, { method: 'POST', body: {} });
      return true;
    });
    b.disabled = false;
    if (!ok) return;
    if (say) toast(say);
    last = await api('/todo');
    main.tdDraw();
    document.dispatchEvent(new CustomEvent('cc:rerender'));
  });
}
