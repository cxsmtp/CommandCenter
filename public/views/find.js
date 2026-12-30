// One search for the whole of Kendra (Ctrl K, or ⌘K on a Mac): opportunities, people and pages, found from the
// second letter typed. It reads what the page already holds first, so it opens at once.
import { esc, api, state, can } from '../core.js';
import { findInPortfolio } from './dashboard.js';
import { settingsPages } from './settings.js';

let people = null;
let rowsAt = 0;
let rows = null;
const wide = () => matchMedia('(min-width: 1100px)').matches;

async function load() {
  const now = Date.now();
  if (state.overview?.rows) rows = state.overview.rows;
  else if (!rows || now - rowsAt > 60_000) {
    rows = (await api('/overview').catch(() => null))?.rows ?? rows ?? [];
    rowsAt = now;
  }
  if (!people || now - people.at > 60_000) people = { at: now, list: (await api('/users').catch(() => null))?.users ?? people?.list ?? [] };
}

function items() {
  const out = [];
  for (const r of rows ?? []) {
    out.push({ kind: 'Opportunity', label: r.customer, sub: [r.owner?.name, r.accountManager?.name, r.tenant?.tenant, r.status?.label].filter(Boolean).join(' · '), go: wide() ? `#/dashboard?open=${encodeURIComponent(r.id)}` : `#/opp/${encodeURIComponent(r.id)}` });
  }
  const seen = new Set();
  const person = (name, sub, extra = {}) => {
    const k = String(name ?? '').trim().toLowerCase();
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push({ kind: 'Person', label: name, sub, person: name, ...extra });
  };
  for (const u of people?.list ?? []) person(u.name, [u.roleLabel ?? u.role, u.email].filter(Boolean).join(' · '));
  for (const r of rows ?? []) if (r.accountManager?.name) person(r.accountManager.name, ['Account manager', r.accountManager.email].filter(Boolean).join(' · '));
  out.push({ kind: 'Page', label: 'Portfolio', sub: 'Every POV', go: '#/dashboard' }, { kind: 'Page', label: 'Insights', sub: 'Trends and the team', go: '#/insights' });
  if (can('audit.view')) out.push({ kind: 'Page', label: 'Audit', sub: 'Who did what, when', go: '#/audit' });
  if (can('opps.edit.team')) out.push({ kind: 'Page', label: 'Weekly emails', sub: 'To the SEs and the account managers', keys: 'salesforce reminder urgent eml account manager chase', go: '#/todo/emails' });
  for (const [k, l, g] of settingsPages()) out.push({ kind: 'Page', label: l, sub: `Settings · ${g}`, keys: g, go: `#/settings/${k}` });
  if (can('opps.create')) out.push({ kind: 'Action', label: 'New opportunity', sub: 'Start a POV', action: 'new-opp' });
  return out;
}

const words = (t) => String(t ?? '').toLowerCase().split(/[\s.@_·-]+/).filter(Boolean);
const initials = (t) => words(t).map((w) => w[0]).join('');
function score(it, q) {
  const label = String(it.label ?? '').toLowerCase();
  if (label.startsWith(q)) return 0;
  if (words(it.label).some((w) => w.startsWith(q))) return 1;
  if (q.length >= 2 && initials(it.label).startsWith(q)) return 2;
  const more = it.keys ?? it.sub;
  if (words(more).some((w) => w.startsWith(q))) return 3;
  if (q.length >= 3 && `${label} ${String(more ?? '').toLowerCase()}`.includes(q)) return 4;
  return -1;
}
const ORDER = { Opportunity: 0, Person: 1, Action: 2, Page: 3 };

export async function openFind() {
  if (!state.session?.user || document.getElementById('findBox')) return;
  const back = document.activeElement;
  const wrap = document.createElement('div');
  wrap.id = 'findBox';
  wrap.className = 'find-back';
  wrap.innerHTML = `<div class="find" role="dialog" aria-modal="true" aria-label="Search Kendra">
    <input type="search" id="findQ" placeholder="Search opportunities, people and pages" autocomplete="off" aria-controls="findList" aria-autocomplete="list">
    <div class="find-list" id="findList" role="listbox"></div>
    <div class="find-foot small muted"><span>↑ ↓ to move · Enter to open · Esc to close</span><span>2 letters are enough</span></div>
  </div>`;
  document.body.append(wrap);
  const q = wrap.querySelector('#findQ');
  const list = wrap.querySelector('#findList');
  let shown = [];
  let at = 0;
  let all = [];
  const close = () => {
    wrap.remove();
    back?.focus?.();
  };
  const draw = () => {
    const t = q.value.trim().toLowerCase();
    if (t.length < 2) {
      list.innerHTML = `<div class="find-hint muted small">Type 2 letters: a customer, an SE, an account manager, a tenant or a page.</div>`;
      shown = [];
      return;
    }
    shown = all.map((it) => [it, score(it, t)]).filter(([, n]) => n >= 0).sort((a, b) => a[1] - b[1] || ORDER[a[0].kind] - ORDER[b[0].kind] || String(a[0].label).localeCompare(String(b[0].label))).slice(0, 12).map(([it]) => it);
    at = Math.min(at, Math.max(0, shown.length - 1));
    list.innerHTML = shown.length
      ? shown.map((it, i) => `<div role="option" class="find-item${i === at ? ' on' : ''}" data-i="${i}" aria-selected="${i === at}"><span class="find-kind">${esc(it.kind)}</span><span class="find-text"><b>${esc(it.label)}</b>${it.sub ? `<span>${esc(it.sub)}</span>` : ''}</span></div>`).join('')
      : `<div class="find-hint muted small">Nothing matches “${esc(q.value.trim())}”.</div>`;
    list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  };
  const pick = (it) => {
    if (!it) return;
    close();
    if (it.action) return document.querySelector(`[data-action="${it.action}"]`)?.click();
    if (it.person) {
      findInPortfolio(it.person);
      if (location.hash.startsWith('#/dashboard')) document.dispatchEvent(new Event('cc:rerender'));
      else location.hash = '#/dashboard';
      return;
    }
    location.hash = it.go;
  };
  q.addEventListener('input', () => ((at = 0), draw()));
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (shown.length) at = (at + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length;
      draw();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(shown[at]);
    }
  });
  wrap.addEventListener('keydown', (e) => e.key === 'Escape' && (e.stopPropagation(), close()));
  wrap.addEventListener('mousedown', (e) => {
    const el = e.target.closest('[data-i]');
    if (el) return (e.preventDefault(), pick(shown[Number(el.dataset.i)]));
    if (e.target === wrap) close();
  });
  q.focus();
  draw();
  await load();
  all = items();
  if (document.getElementById('findBox') === wrap) draw();
}

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openFind();
  }
});
