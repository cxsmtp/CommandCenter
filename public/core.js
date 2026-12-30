// Shared helpers for every view: the API, escaping, formatting, the dialog, toasts and the app's state.
import { colourIndex } from './tenant-colour.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fmt = (n) => (n === null || n === undefined || Number.isNaN(n) ? '—' : Number(n).toLocaleString());
export const tc = (c) => `var(--tc-${colourIndex(c)})`;
// A name's first and last initials: "Varun Kumar Mahavir" is VM, "Bhavani Singh" BS, "Sam" S.
export const initials = (name) => {
  const w = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return '?';
  return (w.length === 1 ? w[0][0] : `${w[0][0]}${w[w.length - 1][0]}`).toUpperCase();
};
/** A person's own colour, the same everywhere: one of the eight the looks have (--tc-0 to --tc-7). */
export const faceTone = (name) => [...String(name ?? '').trim().toLowerCase()].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7) % 8;
/** First names by ID, with the last name's initial where two people share one. */
export function firstNames(people) {
  const parts = people.map((p) => [p.id, String(p.name ?? '').trim().split(/\s+/)]);
  const n = {};
  for (const [, w] of parts) n[w[0]] = (n[w[0]] ?? 0) + 1;
  return Object.fromEntries(parts.map(([id, w]) => [id, n[w[0]] > 1 && w.length > 1 ? `${w[0]} ${w.at(-1)[0]}.` : w[0]]));
}
/** A person in a busy list: their initials in their colour (`first`: with their first name), the whole name on hover. */
export const nameChip = (name, { email = '', note = '', first = false } = {}) => (String(name ?? '').trim() ? `<abbr class="ini${first ? ' ini-n' : ''}" data-tone="${faceTone(name)}" title="${esc([name, email, note].filter(Boolean).join(' · '))}" aria-label="${esc(name)}"><i>${esc(initials(name))}</i>${first ? ` <span>${esc(String(name).trim().split(/\s+/)[0])}</span>` : ''}</abbr>` : '');

export const state = { session: null, meta: null, users: null, tree: null, overview: null };
export const can = (p) => state.session?.permissions?.includes(p);

export const local = {
  get(k, d = null) {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
};

export class ApiError extends Error {}

// ——— Staying connected ———
// While Kendra restarts (an update, a restore) requests wait and try again for up to 45 s, with a small notice,
// instead of failing. A session that ended opens a sign-in box over the page: nothing on screen is lost, and the
// request that met the end runs again once signed in.
const RETRY_MS = 45_000;
let reconnecting = 0;
function reconnectNotice(on) {
  reconnecting = Math.max(0, reconnecting + (on ? 1 : -1));
  let el = document.getElementById('reconnect');
  if (!reconnecting) return el?.remove();
  if (!el) {
    el = Object.assign(document.createElement('div'), { id: 'reconnect', role: 'status', textContent: 'Kendra is restarting — reconnecting…' });
    document.body.append(el);
  }
}
let reauth = null;
function signInAgain() {
  reauth ??= new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dialog reauth';
    d.innerHTML = `<form class="dbody" id="reauthF" data-no-draft><h2>Your session ended</h2><p class="muted" style="margin:0">Sign in to carry on. Everything on this page stays as it is.</p>
      <label class="field">Email<input name="email" type="email" autocomplete="username" required value="${esc(state.session?.user?.email ?? '')}"></label>
      <label class="field">Password<input name="password" type="password" autocomplete="current-password" required autofocus></label>
      <p class="form-error" role="alert"></p>
      <div class="dialog-actions"><button type="button" class="btn ghost" data-out>Go to the sign-in page</button><span class="spacer"></span><button class="btn primary">Sign in</button></div></form>`;
    document.body.append(d);
    d.showModal();
    const done = (ok) => {
      d.close();
      d.remove();
      reauth = null;
      resolve(ok);
    };
    d.addEventListener('cancel', (e) => e.preventDefault());
    d.querySelector('[data-out]').addEventListener('click', () => done(false));
    d.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const r = await fetch('/api/login', { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: f.email.value, password: f.password.value }) }).catch(() => null);
      const j = (await r?.json().catch(() => ({}))) ?? {};
      if (r?.ok) {
        if (state.session) state.session.expiresAt = j.expiresAt;
        return done(true);
      }
      f.querySelector('.form-error').textContent = j.error || 'Kendra cannot be reached right now.';
    });
  });
  return reauth;
}

export async function api(path, { method = 'GET', body } = {}) {
  const started = Date.now();
  let waiting = false;
  try {
    for (;;) {
      let res;
      try {
        res = await fetch(`/api${path}`, { method, headers: { 'X-Requested-With': 'Kendra', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
      } catch {
        // Not reached at all (the server is between processes): nothing was done, so it is safe to try again.
        if (Date.now() - started < RETRY_MS) {
          if (!waiting) reconnectNotice((waiting = true));
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        throw new ApiError('Kendra cannot be reached. Check your connection, then try again.');
      }
      const data = await res.json().catch(() => ({}));
      if (res.status === 503 && data.restarting && Date.now() - started < RETRY_MS) {
        if (!waiting) reconnectNotice((waiting = true));
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      if (res.status === 401 && path !== '/login') {
        if (state.session?.user && (await signInAgain())) continue;
        document.dispatchEvent(new CustomEvent('cc:signed-out'));
        throw new ApiError('Sign in first.');
      }
      if (!res.ok) throw new ApiError(data.error || `${res.status} ${res.statusText}`);
      return data;
    }
  } finally {
    if (waiting) reconnectNotice(false);
  }
}

// ——— Drafts: what someone is typing is kept until it is saved ———
// Any form with an id keeps its typed values (not passwords or files) per page, for a day. If the page reloads or the
// form opens again before it was saved, they are put back.
const DRAFT_DAY = 86_400_000;
const draftKey = (f) => `cc.draft.${state.session?.user?.id ?? ''}.${location.hash.split('?')[0]}.${f.id}`;
// Never kept: passwords, keys, secrets and tokens (by type, by name, or a form or field marked data-no-draft).
const SECRET = /pass|secret|token|api.?key|private|credential|(^|_)key$/i;
const draftable = (el) => el.name && !['password', 'file', 'hidden', 'submit', 'button'].includes(el.type) && !SECRET.test(el.name) && el.dataset?.noDraft == null && el.autocomplete !== 'new-password';
// Drafts written before secrets were left out, and other people's drafts on this browser, go.
export function purgeDrafts({ all = false } = {}) {
  try {
    const me = state.session?.user?.id ?? '';
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith('cc.draft.')) continue;
      let bad = all || !me || !k.startsWith(`cc.draft.${me}.`);
      if (!bad) {
        try {
          const d = JSON.parse(localStorage.getItem(k) ?? 'null');
          bad = !d || Object.keys(d.values ?? {}).some((n) => SECRET.test(n)) || Date.now() - d.at > DRAFT_DAY;
        } catch {
          bad = true;
        }
      }
      if (bad) localStorage.removeItem(k);
    }
  } catch {}
}
let draftTimer;
document.addEventListener('input', (e) => {
  const f = e.target.closest?.('form[id]');
  if (!f || f.dataset.noDraft != null || !draftable(e.target)) return;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    const values = {};
    for (const el of f.elements) if (draftable(el)) values[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    try {
      localStorage.setItem(draftKey(f), JSON.stringify({ at: Date.now(), values }));
    } catch {}
  }, 400);
});
// Sent: the draft is done with, at once (a form that stays on the page must not refill itself after Add or Save).
document.addEventListener('submit', (e) => {
  const f = e.target;
  if (!f.id) return;
  clearTimeout(draftTimer);
  try {
    localStorage.removeItem(draftKey(f));
  } catch {}
  f.querySelector('.draft-note')?.remove();
}, true);
new MutationObserver(() => {
  for (const f of document.querySelectorAll('form[id]:not([data-draft-checked])')) {
    f.dataset.draftChecked = '1';
    let d;
    try {
      d = JSON.parse(localStorage.getItem(draftKey(f)) ?? 'null');
    } catch {}
    if (!d || Date.now() - d.at > DRAFT_DAY || f.dataset.noDraft != null) continue;
    let changed = 0;
    for (const el of f.elements) {
      if (!draftable(el) || !(el.name in d.values)) continue;
      const v = d.values[el.name];
      if (el.type === 'checkbox' ? el.checked !== v : el.value !== v) {
        el.type === 'checkbox' ? (el.checked = v) : (el.value = v);
        changed += 1;
      }
    }
    if (changed) {
      const note = Object.assign(document.createElement('p'), { className: 'small draft-note', innerHTML: 'Put back what you were typing. <button type="button" class="linkish">Discard it</button>' });
      note.querySelector('button').addEventListener('click', () => {
        localStorage.removeItem(draftKey(f));
        note.remove();
        f.reset();
      });
      f.prepend(note);
    }
  }
}).observe(document.documentElement, { childList: true, subtree: true });

/** POST that returns a file: saved through a temporary link. */
export async function download(path, body, fallbackName = 'download') {
  // A deck takes a few seconds to make: say so, then say it is done.
  const slow = setTimeout(() => toast('Preparing the file…'), 600);
  // The browser's time zone: files are named with the date and time they were made, as the person reads it.
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {}
  if (zone && !/[?&]tz=/.test(path)) path += `${path.includes('?') ? '&' : '?'}tz=${encodeURIComponent(zone)}`;
  let res;
  try {
    res = await fetch(`/api${path}`, { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { 'X-Requested-With': 'Kendra', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } finally {
    clearTimeout(slow);
  }
  if (!res.ok) throw new ApiError((await res.json().catch(() => ({}))).error || `${res.status} ${res.statusText}`);
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast(`Downloaded: ${decodeURIComponent(name)}`);
}

export function ago(iso) {
  const t = Date.parse(iso ?? '');
  if (!t) return '—';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 0) {
    const f = -s;
    if (f < 3600) return `in ${Math.ceil(f / 60)} min`;
    if (f < 86400) return `in ${Math.round(f / 3600)} h`;
    return `in ${Math.round(f / 86400)} d`;
  }
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}
export const when = (iso) => (iso ? new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—');
// One formatter for every date on a page (toLocaleDateString builds a new one each call: slow over hundreds of rows).
const DAY_FMT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const dayMemo = new Map();
export const day = (d) => {
  if (!d) return '—';
  let v = dayMemo.get(d);
  if (v === undefined) {
    const t = new Date(d.length === 10 ? `${d}T12:00:00` : d);
    v = Number.isNaN(t.getTime()) ? 'Invalid Date' : DAY_FMT.format(t);
    if (dayMemo.size > 5000) dayMemo.clear();
    dayMemo.set(d, v);
  }
  return v;
};

let toastTimer;
export function toast(message, { bad = false } = {}) {
  document.querySelector('.toast')?.remove();
  const el = Object.assign(document.createElement('div'), { className: `toast${bad ? ' bad' : ''}`, textContent: message });
  el.setAttribute('role', 'status');
  document.body.append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), bad ? 6000 : 3000);
}

/** Run an action, saying what went wrong if it fails. */
export async function attempt(fn, ok) {
  try {
    const r = await fn();
    if (ok) toast(ok);
    return r;
  } catch (error) {
    toast(error.message, { bad: true });
    return undefined;
  }
}

// ——— Dialogs and sheets ———
// One dialog element for forms (#dialog) and one for questions (#ask), both native <dialog> (focus stays inside,
// Escape closes). On a phone they are full-height sheets. The phone's Back button closes the one on top instead of
// leaving the page, and focus goes back to what opened it.
const openStack = [];
// Back steps we take ourselves when a sheet closes by its own button: their popstate must not close the next sheet.
let ownBacks = 0;
function track(d) {
  const opener = document.activeElement;
  history.pushState({ meridianSheet: openStack.length + 1 }, '');
  openStack.push(d);
  d.addEventListener(
    'close',
    () => {
      const i = openStack.indexOf(d);
      if (i >= 0) openStack.splice(i, 1);
      // Closed by a button or Escape: take back the history entry we added (not when Back closed it).
      if (!d.dataset.closedByBack && history.state?.meridianSheet) {
        ownBacks += 1;
        history.back();
      }
      delete d.dataset.closedByBack;
      if (opener && document.contains(opener)) opener.focus?.({ preventScroll: true });
    },
    { once: true },
  );
}
addEventListener('popstate', () => {
  if (ownBacks > 0) {
    ownBacks -= 1;
    return;
  }
  const top = openStack.at(-1);
  if (top?.open) {
    top.dataset.closedByBack = '1';
    top.close('');
  }
});

/** Resolves once the Back steps of closed sheets have happened, so a navigation made after a dialog is not undone. */
export const sheetsSettled = (limit = 600) =>
  new Promise((resolve) => {
    const end = Date.now() + limit;
    const check = () => (ownBacks > 0 && Date.now() < end ? setTimeout(check, 15) : resolve());
    setTimeout(check, 0);
  });

/** The form dialog: `html` inside, `onOpen(el)` to wire it. Resolves with its return value when it closes. */
export function openDialog(html, { wide = false, onOpen } = {}) {
  const d = $('#dialog');
  d.className = `dialog${wide ? ' wide' : ''}`;
  d.innerHTML = html;
  // Said out loud as a modal dialog, named by its heading.
  d.setAttribute('role', 'dialog');
  d.setAttribute('aria-modal', 'true');
  const h = d.querySelector('h1, h2, h3');
  if (h) {
    h.id ||= 'dialogTitle';
    d.setAttribute('aria-labelledby', h.id);
  } else d.removeAttribute('aria-labelledby');
  d.showModal();
  track(d);
  onOpen?.(d);
  return new Promise((resolve) => d.addEventListener('close', () => resolve(d.returnValue), { once: true }));
}
export const closeDialog = (value = '') => $('#dialog').close(value);

/**
 * The app's own question, never the browser's: `ask('Remove this note?', { ok: 'Remove', danger: true })` resolves
 * true or false; with `input` it resolves the text typed (or null when cancelled). Focus starts on Cancel for a
 * destructive question.
 */
export function ask(message, { title = '', ok = 'OK', cancel = 'Cancel', danger = false, input = null, placeholder = '', detail = '', type = 'text', min = '', max = '', suggest = '' } = {}) {
  let d = $('#ask');
  if (!d) {
    d = Object.assign(document.createElement('dialog'), { id: 'ask', className: 'dialog ask' });
    document.body.append(d);
  }
  d.setAttribute('role', 'alertdialog');
  d.setAttribute('aria-modal', 'true');
  d.innerHTML = `<form method="dialog" class="ask-form">
    ${title ? `<h2>${esc(title)}</h2>` : ''}<p class="ask-msg">${esc(message)}</p>${detail ? `<p class="muted small" style="margin:0">${esc(detail)}</p>` : ''}
    ${input === null ? '' : type === 'textarea' ? `<textarea name="answer" rows="4" placeholder="${esc(placeholder)}">${esc(input)}</textarea>` : `<input name="answer" type="${type === 'date' ? 'date' : 'text'}" value="${esc(input)}" placeholder="${esc(placeholder)}" ${min ? `min="${esc(min)}"` : ''} ${max ? `max="${esc(max)}"` : ''} autocomplete="off">`}
    ${input === null ? '' : suggest}
    <div class="dialog-actions"><button value="cancel" class="btn" ${danger ? 'autofocus' : ''}>${esc(cancel)}</button><button value="ok" class="btn ${danger ? 'danger-fill' : 'primary'}" ${danger ? '' : 'autofocus'}>${esc(ok)}</button></div>
  </form>`;
  d.showModal();
  track(d);
  if (input !== null) d.querySelector('[name=answer]').focus();
  return new Promise((resolve) =>
    d.addEventListener('close', () => {
      const yes = d.returnValue === 'ok';
      resolve(input !== null ? (yes ? d.querySelector('[name=answer]').value : null) : yes);
    }, { once: true }),
  );
}

/** A button that cannot be pressed twice while its action runs. */
export async function busy(button, fn) {
  if (button?.disabled) return undefined;
  if (button) button.disabled = true;
  try {
    return await fn();
  } finally {
    if (button) button.disabled = false;
  }
}

export function formData(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') {
      if (el.dataset.list) (out[el.name] ??= []).push(...(el.checked ? [el.value] : []));
      else out[el.name] = el.checked;
    } else if (el.type === 'radio') {
      if (el.checked) out[el.name] = el.value;
    } else out[el.name] = el.value;
  }
  return out;
}

export async function copy(textValue) {
  try {
    await navigator.clipboard.writeText(textValue);
    toast('Copied');
  } catch {
    toast('Could not copy here; select the text and copy it.', { bad: true });
  }
}

// ——— Shared bits of markup ———
export const HEALTH = { healthy: 'Healthy', attention: 'Failed scans', idle: 'Quiet (3+ days)', failed: 'Cannot read', loading: 'Reading…' };
export const KIND = {
  completed: ['✓', 'Scan completed'],
  failed: ['✕', 'Scan failed'],
  partial: ['◐', 'Scan partly completed'],
  canceled: ['⊘', 'Scan canceled'],
  running: ['▶', 'Scan running'],
  queued: ['…', 'Scan queued'],
  project: ['+', 'Project created'],
  other: ['•', 'Scan'],
};

export function sevBar(f) {
  if (!f || !f.total) return '<div class="sevbar"></div>';
  const sum = Math.max(1, f.critical + f.high + f.medium + f.low);
  return `<div class="sevbar">${['critical', 'high', 'medium', 'low'].map((s) => `<span class="s-${s}" style="width:${(100 * f[s]) / sum}%" title="${s}: ${f[s]}"></span>`).join('')}</div>`;
}
export function sevLegend(f, delta) {
  if (!f) return '<div class="sev-legend">Results not read yet</div>';
  const d = (v) => (v > 0 ? ` <span class="delta-up">▲${v}</span>` : v < 0 ? ` <span class="delta-down">▼${-v}</span>` : '');
  return `<div class="sev-legend"><span>Critical <b>${fmt(f.critical)}</b>${delta ? d(delta.critical) : ''}</span><span>High <b>${fmt(f.high)}</b>${delta ? d(delta.high) : ''}</span><span>Medium <b>${fmt(f.medium)}</b></span><span>Low <b>${fmt(f.low)}</b></span></div>`;
}
export function spark(trend) {
  const pts = (trend ?? []).map((t) => t.ch);
  if (pts.length < 2) return '';
  const max = Math.max(...pts, 1);
  const min = Math.min(...pts, 0);
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * 108 + 1).toFixed(1)},${(26 - ((v - min) / Math.max(1, max - min)) * 24).toFixed(1)}`).join('');
  return `<svg class="spark" viewBox="0 0 110 28" role="img" aria-label="Critical and high results over time"><path d="${d}"/></svg>`;
}
export function progressBar(p, { label = true } = {}) {
  return `${label ? `<div class="prog-line"><span>Success criteria ${p.met}/${p.total}${p.must ? ` · must-haves ${p.mustMet}/${p.must}` : ''}</span><b>${p.percent}%</b></div>` : ''}<div class="progress" title="${p.percent}%"><span style="width:${p.percent}%"></span></div>`;
}
/** A ring gauge: the share of success criteria completed. */
export function ring(p, { size = 56, label = true } = {}) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const pct = p.total ? p.percent : 0;
  return `<span class="ring" style="width:${size}px;height:${size}px" title="${p.met} of ${p.total} criteria completed successfully"><svg viewBox="0 0 56 56" aria-hidden="true"><circle class="ring-track" cx="28" cy="28" r="${r}"/><circle class="ring-fill" cx="28" cy="28" r="${r}" stroke-dasharray="${((c * pct) / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 28 28)"/></svg>${label ? `<b>${p.total ? `${pct}<small>%</small>` : '—'}</b>` : ''}</span>`;
}
const FORECAST_CLASS = { 'on-track': 'ok', done: 'ok', 'at-risk': 'warn', 'no-pace': 'warn', late: 'bad', none: '' };
export const forecastLine = (f) => (f ? `<div class="fc fc-${esc(f.state)} ${FORECAST_CLASS[f.state] ?? ''}"><span class="fc-dot"></span>${esc(f.label)}</div>` : '');
export const scanTypeBadge = (t) => (t === 'fusion' ? '<span class="badge fusion">Fusion</span>' : t === 'last' ? '<span class="badge last">LAST</span>' : '');
export const stageBadge = (stage) => `<span class="badge ${stage === 'pov' ? 'accent' : stage === 'won' ? 'ok' : stage === 'lost' ? 'bad' : stage === 'cancelled' ? 'warn' : ''}">${esc(state.meta?.stages?.[stage] ?? stage)}</span>`;
export function daysBadge(r) {
  if (r.stage !== 'pov' || r.daysLeft === null || r.daysLeft === undefined) return '';
  const d = r.daysLeft;
  return `<span class="badge ${d < 0 ? 'bad' : d <= 7 ? 'warn' : ''}">${d < 0 ? `${-d} d over` : d === 0 ? 'ends today' : `${d} d left`}</span>`;
}
export function alertList(alerts, muted) {
  if (!alerts?.length) return '';
  return `<div class="alerts">${alerts.map((a) => `<div class="a ${muted ? 'muted' : a.level === 'bad' ? 'bad-t' : 'warn-t'}"><span class="dot ${muted ? '' : a.level}"></span>${esc(a.what)}</div>`).join('')}${muted ? '<div class="a muted small">Muted</div>' : ''}</div>`;
}

/** A sortable table. `columns`: [{ label, key(row), html(row), n }]. Sorting is kept per table id. */
const sorts = local.get('cc.sorts', {});
export function table(id, columns, rows, { rowAttrs = () => '', empty = 'None.' } = {}) {
  const s = sorts[id] ?? { col: null, dir: 1 };
  const sorted = s.col === null || !columns[s.col] ? rows : [...rows].sort((a, b) => {
    const x = columns[s.col].key(a);
    const y = columns[s.col].key(b);
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''))) * s.dir;
  });
  return `<div class="table-wrap"><table data-table="${id}"><thead><tr>${columns.map((c, i) => `<th class="${c.n ? 'n' : ''}" ${c.key ? `data-col="${i}"` : ''}>${c.label}${s.col === i ? (s.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>${
    sorted.length ? sorted.map((r) => `<tr ${rowAttrs(r)}>${columns.map((c) => `<td class="${c.n ? 'n' : ''}" data-label="${esc(String(c.label).replace(/<[^>]+>/g, ''))}">${c.html(r)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${columns.length}" class="muted">${empty}</td></tr>`
  }</tbody></table></div>`;
}
document.addEventListener('click', (e) => {
  const th = e.target.closest('th[data-col]');
  if (!th) return;
  const id = th.closest('table').dataset.table;
  const col = Number(th.dataset.col);
  sorts[id] = { col, dir: sorts[id]?.col === col ? -sorts[id].dir : 1 };
  local.set('cc.sorts', sorts);
  document.dispatchEvent(new CustomEvent('cc:rerender'));
});

/** People as <option>s, indented by their place in the tree. */
export function peopleOptions(selected = '', { any = false, anyLabel = 'Everyone' } = {}) {
  const out = any ? [`<option value="">${esc(anyLabel)}</option>`] : [];
  const walk = (nodes, depth) => {
    for (const n of nodes) {
      out.push(`<option value="${esc(n.id)}" ${n.id === selected ? 'selected' : ''}>${'  '.repeat(depth)}${depth ? '└ ' : ''}${esc(n.name)} · ${esc(n.roleLabel)}</option>`);
      walk(n.reports ?? [], depth + 1);
    }
  };
  walk(state.tree ?? [], 0);
  return out.join('');
}

export const avatar = (name) => `<span class="avatar" data-tone="${faceTone(name)}" aria-hidden="true">${esc(initials(name))}</span>`;
export async function reloadPeople() {
  const people = await api('/users');
  state.users = people.users;
  state.tree = people.tree;
}

/**
 * An SVG picture as a PNG with a transparent background, for the presentations (PowerPoint takes PNG or JPEG). Drawn
 * by the browser as a picture (no script in it runs), up to `max` pixels on its longest side, made smaller until it
 * fits in `limit` bytes. Any other file comes back as it is.
 */
export async function pngFromSvg(file, { max = 1600, limit = 200 * 1024 } = {}) {
  const isSvg = file && (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name ?? ''));
  if (!isSvg) return file;
  const text = await file.text();
  // As a data: address (the page's policy shows pictures from itself and data: only).
  const url = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(text)))}`;
  {
    const img = await new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(new Error('That SVG could not be drawn.'));
      i.src = url;
    });
    // Its own size, else its viewBox's shape.
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    const vb = /viewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(text);
    if (vb && (!w || !h || w === 150)) [w, h] = [Number(vb[1]), Number(vb[2])];
    if (!w || !h) [w, h] = [400, 200];
    for (let side = max; side >= 200; side = Math.round(side * 0.7)) {
      const k = side / Math.max(w, h);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k));
      c.height = Math.max(1, Math.round(h * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
      if (blob && blob.size <= limit) return new File([blob], (file.name || 'logo').replace(/\.svg$/i, '') + '.png', { type: 'image/png' });
    }
    throw new Error('That SVG is too detailed to fit in 200 KB as a picture.');
  }
}

/** "2027-Q1" as people say it: "Q1 2027". */
export const quarterLabel = (q) => (/^\d{4}-Q[1-4]$/.test(String(q ?? '')) ? `${q.slice(5)} ${q.slice(0, 4)}` : '');
/** The quarter a date falls in, and the next six quarters from this one (the closing quarters an SE can pick). */
export const quarterOf = (d = new Date()) => `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
export function nextQuarters(n = 6, from = new Date()) {
  const out = [];
  let y = from.getUTCFullYear();
  let q = Math.floor(from.getUTCMonth() / 3) + 1;
  for (let i = 0; i < n; i += 1) {
    out.push(`${y}-Q${q}`);
    q += 1;
    if (q > 4) [q, y] = [1, y + 1];
  }
  return out;
}
/** A select of the closing quarter: the next six, and the one saved if it is outside them. */
export function quarterSelect(name, value = '') {
  const list = nextQuarters(6);
  if (value && !list.includes(value)) list.unshift(value);
  return `<select name="${name}"><option value="">Not set</option>${list.map((q) => `<option value="${q}" ${q === value ? 'selected' : ''}>${quarterLabel(q)}</option>`).join('')}</select>`;
}

/** An ACV in US dollars as people read it: "$120K", "$1,250K"; under a thousand "$800". */
/** A POV's title everywhere: its opportunity's name (Salesforce's, once read), else the customer. */
export const oppTitle = (x) => String(x?.name ?? '').trim() || String(x?.customer ?? '');
/** The customer under the title, when the title does not already say it. */
export const oppSub = (x) => {
  const t = oppTitle(x);
  const c = String(x?.customer ?? '');
  const loose = (v) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
  return c && t !== c && !loose(t).includes(loose(c)) ? c : '';
};
// The one way money is written everywhere: US dollars, $940, $102.2K, $1.2M.
export const acvText = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? '' : Number(v) >= 1e6 ? `$${(Number(v) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 1 })}M` : Number(v) >= 1000 ? `$${(Number(v) / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}K` : `$${Math.round(Number(v))}`);
/** The same for a form field: "120K". */
export const acvInput = (v) => (v === null || v === undefined || v === '' ? '' : Number(v) >= 1000 ? `${Number(v) / 1000}K` : String(v));

/**
 * Search as you type under an input: from the second letter, the items whose words start with what is typed (any
 * word: first name, last name, email), best first; arrows and Enter pick, Esc closes. `items` is a list or a function
 * giving one: { label, sub?, value? }. `onPick(item)` is called with the item chosen.
 */
export function typeahead(input, items, { onPick, min = 2, max = 8 } = {}) {
  const box = document.createElement('div');
  box.className = 'ta-list';
  box.setAttribute('role', 'listbox');
  box.hidden = true;
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('aria-autocomplete', 'list');
  input.after(box);
  let shown = [];
  let at = 0;
  const words = (t) => String(t ?? '').toLowerCase().split(/[\s.@_-]+/).filter(Boolean);
  const score = (it, q) => {
    const label = String(it.label ?? '').toLowerCase();
    if (label.startsWith(q)) return 0;
    if (words(it.label).some((w) => w.startsWith(q))) return 1;
    if (words(it.sub).some((w) => w.startsWith(q))) return 2;
    if (q.length >= 3 && `${label} ${String(it.sub ?? '').toLowerCase()}`.includes(q)) return 3;
    return -1;
  };
  const draw = () => {
    box.innerHTML = shown.map((it, i) => `<div role="option" class="ta-item${i === at ? ' on' : ''}" data-i="${i}" aria-selected="${i === at}"><b>${esc(it.label)}</b>${it.sub ? `<span>${esc(it.sub)}</span>` : ''}</div>`).join('');
    box.hidden = !shown.length;
  };
  const find = () => {
    const q = input.value.trim().toLowerCase();
    if (q.length < min) return ((shown = []), draw());
    const list = typeof items === 'function' ? items() : items;
    shown = list.map((it) => [it, score(it, q)]).filter(([, n]) => n >= 0).sort((a, b) => a[1] - b[1] || String(a[0].label).localeCompare(String(b[0].label))).slice(0, max).map(([it]) => it);
    at = 0;
    draw();
  };
  const pick = (it) => {
    shown = [];
    draw();
    onPick?.(it);
  };
  input.addEventListener('input', find);
  input.addEventListener('focus', find);
  input.addEventListener('keydown', (e) => {
    if (box.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      at = (at + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length;
      draw();
    } else if (e.key === 'Enter' && shown[at]) {
      e.preventDefault();
      e.stopPropagation();
      pick(shown[at]);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      shown = [];
      draw();
    }
  });
  // A mousedown, not a click: it lands before the input loses its focus.
  box.addEventListener('mousedown', (e) => {
    const el = e.target.closest('[data-i]');
    if (!el) return;
    e.preventDefault();
    pick(shown[Number(el.dataset.i)]);
  });
  input.addEventListener('blur', () => setTimeout(() => ((shown = []), draw()), 120));
  return { refresh: find };
}

/** A manager takes a to-do off a POV, or a trial not in Kendra (“trial-<Salesforce id>”) off the lists (the reason is asked for) or puts it back. True once it is saved. */
export async function excludeTodo(oppId, key, text, { back = false, suggest = '' } = {}) {
  let reason = '';
  if (!back) {
    reason = await ask(text, { title: '🚫 Exclude this to-do', ok: 'Exclude', input: '', placeholder: '💬 Why? The SE sees it', detail: 'It leaves every list and email until you put it back.', suggest });
    if (reason === null) return false;
    if (!reason.trim()) return toast('Give a reason, or tap one', { bad: true }), false;
  }
  return Boolean(await attempt(async () => (await (String(oppId).startsWith('trial-') ? api('/salesforce/trials', { method: 'POST', body: { id: oppId.slice(6), act: back ? 'restore' : 'dismiss', why: reason.trim() } }) : api(`/opportunities/${encodeURIComponent(oppId)}/todo-exclude`, { method: 'POST', body: { key, text, reason: reason.trim(), back } })), true), back ? 'Back on the list' : 'Excluded: the SE is told why'));
}
/** The to-dos taken off a POV, folded: what, why and by whom, with the way back for a manager. */
export const excludedHtml = (list, oppId, canPutBack) =>
  list?.length
    ? `<details class="todo-later"><summary class="small muted">🚫 ${list.length} excluded</summary><div class="todo">${list.map((x) => `<div><span class="t">${esc(x.text)}<small>💬 ${esc(x.reason)} · ${esc(x.by)}, ${esc(day(x.at.slice(0, 10)))}</small></span>${canPutBack ? `<button type="button" class="btn sm" data-unexclude="${esc(x.key)}" data-opp="${esc(oppId)}" data-text="${esc(x.text)}">↩️ Put back</button>` : ''}</div>`).join('')}</div></details>`
    : '';
