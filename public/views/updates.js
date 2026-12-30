// Updates: the one place people write about a POV, on its Overview. The SE says what is new and their manager gets it to
// read; the manager says what they need and the SE gets it on their to-do. Newest first, both in one conversation.
import { esc, api, state, ago, when, day, avatar, attempt, ask, $, $$ } from '../core.js';
import { ideas, forUpdate, forAsk, forAnswer, forBlocker } from '../suggest.js';

const SHOWN = 6;
const first = (name) => String(name ?? '').split(' ')[0];

/** The conversation, newest first: what people wrote (notes) and what the manager asked (managerNotes). */
function feedOf(o) {
  return [
    ...(o.notes ?? []).map((n) => ({ ...n, kind: 'note' })),
    ...(o.managerNotes ?? []).map((n) => ({ ...n, kind: 'ask' })),
  ].sort((a, b) => Number(b.kind === 'ask' && !b.done) - Number(a.kind === 'ask' && !a.done) || String(b.at).localeCompare(String(a.at)));
}

/** How it is going, in one tap. Stuck asks who it waits on, and the POV then shows as Blocked. */
const MOODS = [['on', '🟢', 'On track'], ['slip', '🟡', 'Slipping'], ['stuck', '🔴', 'Stuck']];

export function updatesPanel(d, { person, canEdit }) {
  const o = d.opportunity;
  const me = state.session.user.id;
  const se = first(person(o.ownerId)) || 'the SE';
  const boss = first(d.row?.managers?.[0]?.name);
  const isSe = me === o.ownerId;
  const today = new Date().toISOString().slice(0, 10);
  const list = feedOf(o);
  const item = (n) => {
    const isAsk = n.kind === 'ask';
    const mine = n.by === me;
    const who = n.byName || person(n.by) || 'Someone';
    const late = isAsk && !n.done && n.due && n.due < today;
    const read = n.review?.open ? (d.canDirect ? '<span class="badge warn">New for you</span>' : `<span class="small muted">${boss ? `${esc(boss)} has not read it yet` : 'Not read yet'}</span>`) : n.review?.byName ? `<span class="small muted" title="${esc(when(n.review.at))}">Read by ${esc(first(n.review.byName))}</span>` : '';
    const acts = [
      isAsk && !n.done && isSe ? `<input class="up-r" name="reply" placeholder="What came of it?" aria-label="What came of it (optional)"><button type="button" class="btn sm primary" data-up-done>✅ Done</button>${ideas(forAnswer(d), 'reply')}` : '',
      n.review?.open && d.canDirect ? '<button type="button" class="btn sm primary" data-up-read>👍 Got it</button><button type="button" class="btn sm" data-up-reply>↩️ Reply</button>' : '',
      isAsk && n.done && (isSe || d.canDirect) ? '<button type="button" class="btn sm ghost" data-up-undo>↩️ Not done</button>' : '',
      mine && (isAsk ? d.canDirect : canEdit) ? '<button type="button" class="btn sm ghost" data-up-del>Remove</button>' : '',
    ].join('');
    return `<li class="up${isAsk && !n.done ? ' open' : ''}" data-up="${esc(n.id)}" data-kind="${n.kind}">
      ${avatar(who)}
      <div class="up-b"><div class="up-h"><b>${mine ? 'You' : esc(who)}</b><span class="small muted" title="${esc(when(n.at))}">${esc(ago(n.at))}</span>${isAsk ? (n.done ? '<span class="badge ok">Done</span>' : `<span class="badge ${late ? 'bad' : 'warn'}">For ${isSe ? 'you' : esc(se)}${n.due ? ` by ${esc(day(n.due))}${late ? ', overdue' : ''}` : ''}</span>`) : ''}${isAsk && n.done ? '' : read}</div>
        <div class="up-t">${esc(n.text)}</div>
        ${isAsk && n.reply ? `<div class="up-a"><b>${esc(n.doneBy === me ? 'You' : first(person(n.doneBy || o.ownerId)))}</b> ${esc(n.reply)}</div>` : ''}${isAsk && n.done && read ? `<div class="up-seen">${read}</div>` : ''}
        ${acts ? `<div class="up-acts">${acts}</div>` : ''}</div>
    </li>`;
  };
  const form = d.canDirect
    ? `<form id="upForm" class="up-form" data-to="se"><textarea name="text" rows="2" required placeholder="💬 For ${esc(se)}…" aria-label="Write to ${esc(se)}"></textarea>${ideas(forAsk(d), 'text')}<div class="row center"><label class="small muted" title="By when (optional)">⏰ <input type="date" name="due" aria-label="By when (optional)" min="${today}"></label><span class="spacer"></span><button class="btn primary">📣 Send to ${esc(se)}</button></div></form>`
    : canEdit
      ? `<form id="upForm" class="up-form" data-to="boss">
        <div class="moods" role="radiogroup" aria-label="How is it going?">${MOODS.map(([k, i, t]) => `<label class="mood"><input type="radio" name="mood" value="${k}"><span>${i} ${t}</span></label>`).join('')}</div>
        <textarea name="text" rows="2" placeholder="💬 What’s new?" aria-label="What is new on this POV"></textarea>
        <div data-for="news">${ideas(forUpdate(d), 'text')}</div>
        <div data-for="stuck" hidden><label class="small">⏳ Waiting on <select name="owner"><option value="customer">🏢 The customer</option><option value="checkmarx">🛠️ Checkmarx</option><option value="">🙋 Nobody, it is me</option></select></label>${ideas(forBlocker(d), 'text')}</div>
        <div class="row center"><span class="small muted" title="The customer never sees it">🔒 ${boss ? `Only ${esc(boss)} and your team` : 'Only your team'}</span><span class="spacer"></span><button class="btn primary">📣 Post</button></div></form>`
      : '';
  return `<section class="panel updates" id="updates"><div class="head"><h3>Updates</h3></div>
    ${form}
    ${list.length ? `<ul class="up-list">${list.slice(0, SHOWN).map(item).join('')}</ul>${list.length > SHOWN ? `<details class="up-older"><summary class="small muted">${list.length - SHOWN} older</summary><ul class="up-list">${list.slice(SHOWN).map(item).join('')}</ul></details>` : ''}` : `<p class="up-none muted small">${d.canDirect ? `📭 Nothing from ${esc(se)} yet` : '👆 One tap is enough'}</p>`}
  </section>`;
}

/** Where to write: the box, in view and ready to type in. */
export function focusUpdates() {
  const box = $('#updates');
  box?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  box?.querySelector('textarea')?.focus({ preventScroll: true });
}

export function wireUpdates(main, d, rerender) {
  const base = `/opportunities/${encodeURIComponent(d.opportunity.id)}`;
  const se = first(d.row?.owner?.name) || 'the SE';
  const read = (id) => api(`${base}/updates/${encodeURIComponent(id)}/reviewed`, { method: 'POST', body: {} });
  let replyTo = '';
  const form = $('#upForm', main);
  // Tapped again, a mood is taken off.
  let mood = '';
  form?.addEventListener('click', (e) => {
    if (e.target.name !== 'mood') return;
    if (mood === e.target.value) e.target.checked = false;
    mood = form.querySelector('[name="mood"]:checked')?.value ?? '';
    form.querySelector('[data-for="news"]').hidden = mood === 'stuck';
    form.querySelector('[data-for="stuck"]').hidden = mood !== 'stuck';
    form.text.placeholder = mood === 'stuck' ? '💬 What is it waiting for?' : '💬 What’s new?';
  });
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const said = f.text.value.trim();
    const m = MOODS.find(([k]) => k === mood);
    if (!said && (!m || mood === 'stuck')) return void f.text.focus();
    const text = m ? `${m[1]} ${m[2]}${said ? `: ${said}` : ''}` : said;
    const btn = f.querySelector('button.primary');
    btn.disabled = true;
    const toSe = f.dataset.to === 'se';
    const ok = await attempt(async () => {
      await (toSe ? api(`${base}/manager-notes`, { method: 'POST', body: { text: f.text.value, due: f.due.value } }) : api(`${base}/notes`, { method: 'POST', body: { text } }));
      if (mood === 'stuck' && f.owner.value) await api(`${base}/blocker`, { method: 'PUT', body: { owner: f.owner.value, text: said } });
      if (toSe && replyTo) await read(replyTo);
      return true;
    }, toSe ? `Sent: it is on ${se}’s to-do` : 'Posted');
    btn.disabled = false;
    if (ok) rerender();
  });
  for (const li of $$('[data-up]', main)) {
    const id = li.dataset.up;
    const act = (sel, fn) => li.querySelector(sel)?.addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      if (await fn()) rerender();
      else e.target.disabled = false;
    });
    const patch = (body, msg) => attempt(async () => (await api(`${base}/manager-notes/${encodeURIComponent(id)}`, { method: 'PATCH', body }), true), msg);
    act('[data-up-done]', () => {
      const reply = li.querySelector('.up-r')?.value.trim();
      return patch({ done: true, ...(reply ? { reply } : {}) }, 'Done: your manager will see it');
    });
    act('[data-up-undo]', () => patch({ done: false }, 'Open again'));
    act('[data-up-read]', () => attempt(async () => (await read(id), true), `Thanks: ${se} knows you read it`));
    act('[data-up-del]', async () => {
      if (!(await ask('Remove this? It is gone for everyone.', { ok: 'Remove', danger: true }))) return false;
      return attempt(async () => (await api(`${base}/${li.dataset.kind === 'ask' ? 'manager-notes' : 'notes'}/${encodeURIComponent(id)}`, { method: 'DELETE' }), true), 'Removed');
    });
    li.querySelector('[data-up-reply]')?.addEventListener('click', () => {
      replyTo = id;
      focusUpdates();
    });
  }
}

// ——— A manager's reading list, on My to do ———
export function reviewsHtml(reviews) {
  if (!reviews?.length) return '';
  const n = reviews.reduce((t, p) => t + p.updates.length, 0);
  return `<section class="panel td-reviews"><div class="head"><h3>Updates to read</h3><span class="small muted">${n} from your team</span></div><ul class="up-list">${reviews
    .flatMap((p) => p.updates.map((u) => `<li class="up">${avatar(u.by || p.se)}<div class="up-b"><div class="up-h"><b>${esc(u.by || p.se)}</b><span class="small muted">on</span><a href="#/opp/${encodeURIComponent(p.id)}"><b>${esc(p.customer)}</b></a><span class="small muted" title="${esc(when(u.at))}">${esc(ago(u.at))}</span></div><div class="up-t">${esc(u.text)}</div></div><div class="up-acts"><button type="button" class="btn sm primary" data-read="${esc(u.id)}" data-opp="${esc(p.id)}">👍 Got it</button><a class="btn sm" href="#/opp/${encodeURIComponent(p.id)}">↩️ Reply</a></div></li>`))
    .join('')}</ul></section>`;
}
