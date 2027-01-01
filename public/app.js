import { oppTitle, $, esc, api, state, can, local, toast, ago, attempt, openDialog, closeDialog, sheetsSettled, purgeDrafts } from './core.js';
import { renderDashboard, redrawPortfolio } from './views/dashboard.js';
import { renderOpportunity } from './views/opportunity.js';
import { renderSettings, placeFields } from './views/settings.js';
import { openNewOpportunity } from './views/new-opportunity.js';
import { renderInsights } from './views/insights.js';
import { renderAudit } from './views/audit.js';
import { openFind } from './views/find.js';
import { refreshGuide } from './views/quick-guide.js';
import { renderTodo } from './views/todo.js';
import { renderChase } from './views/chase.js';
import { startHelp } from './help.js';
import { startIdeas } from './suggest.js';
import { startAutoRead } from './sf-read.js';

startHelp();
startIdeas();
startAutoRead();

// ——— The detail drawer: a POV opened from a list, on the right half, the list still in view ———
let drawerFor = '';
let drawerReturn = null;
async function renderDrawer(r) {
  let el = document.getElementById('drawer');
  if (!r.open || !['dashboard', 'insights'].includes(r.view)) {
    if (el) {
      el.remove();
      document.getElementById('drawerScrim')?.remove();
      document.body.classList.remove('drawer-open');
      drawerReturn?.focus?.();
      drawerFor = '';
    }
    return;
  }
  if (!el) {
    drawerReturn = document.activeElement;
    el = Object.assign(document.createElement('aside'), { id: 'drawer', className: 'drawer' });
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'POV details');
    el.innerHTML = `<div class="drawer-bar"><button class="btn ghost sm" data-drawer="close" aria-label="Close (Esc)">✕ Close</button><span class="spacer"></span><a class="btn ghost sm" data-drawer="full">Open full page ↗</a></div><div class="drawer-body"></div>`;
    // Over the page, not beside it: a backdrop behind the panel closes it when clicked.
    const scrim = Object.assign(document.createElement('div'), { className: 'drawer-scrim', id: 'drawerScrim' });
    scrim.addEventListener('click', () => closeDrawer());
    document.body.append(scrim, el);
    document.body.classList.add('drawer-open');
  }
  const body = el.querySelector('.drawer-body');
  el.querySelector('[data-drawer="full"]').setAttribute('href', `#/opp/${encodeURIComponent(r.open)}/${r.openTab || 'overview'}`);
  const keep = drawerFor === r.open ? body.scrollTop : 0;
  await renderOpportunity(body, r.open, r.openTab, { crumbs: () => {}, drawer: { base: `#/${r.view}`, open: r.open } });
  body.scrollTop = keep;
  if (drawerFor !== r.open) el.querySelector('[data-drawer="close"]').focus();
  drawerFor = r.open;
}
export function closeDrawer() {
  const r = route();
  location.hash = `#/${r.view}`;
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.getElementById('drawer') && !document.querySelector('#dialog[open]')) closeDrawer();
});
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-drawer="close"]')) closeDrawer();
});

const root = $('#root');

// ——— Looks and modes ———
const LUXE = new Set(['maison', 'calibre', 'joaillier', 'hypercar']);
const media = matchMedia('(prefers-color-scheme: dark)');
export function applyLook(prefs = {}) {
  const s = state.session?.settings ?? {};
  // The Admin may set one look for everyone (Settings → Organisation); otherwise each person's own, else the default.
  const own = s.lookForAll ? {} : prefs;
  // (The Checkmarx look of 1.0.122 is the deck cover's only: chosen then, it reads as the default.)
  const theme = (own.theme !== 'checkmarx' && own.theme) || s.defaultTheme || 'orbit';
  const mode = own.mode || s.defaultMode || 'light';
  document.documentElement.dataset.look = theme;
  document.documentElement.toggleAttribute('data-lux', LUXE.has(theme));
  document.documentElement.dataset.theme = mode === 'dark' || (mode === 'auto' && media.matches) ? 'dark' : 'light';
  local.set('cc.look', { theme, mode });
}
media.addEventListener('change', () => applyLook(state.session?.user?.prefs));

// ——— Routing ———
/** Where Kendra opens: leaders on Insights, SEs on their To do list, or the person's own choice. */
export function homeView() {
  const u = state.session?.user;
  if (['insights', 'dashboard', 'todo'].includes(u?.prefs?.home)) return u.prefs.home;
  return u && u.role !== 'associate' ? 'insights' : 'todo';
}
export function route() {
  const [path, query = ''] = location.hash.split('?');
  let [, view = '', id = '', tab = ''] = path.split('/');
  // Pages that moved into Settings keep their old addresses.
  const moved = { team: 'teams', people: 'people', catalog: 'capabilities' };
  if (moved[view]) [view, id] = ['settings', moved[view]];
  const q = new URLSearchParams(query);
  return { view: view || homeView(), id, tab, open: q.get('open') ?? '', openTab: q.get('tab') ?? '' };
}
const svg = (d) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  dashboard: svg('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l5.5-5.5"/><circle cx="12" cy="12" r="0.8" fill="currentColor"/>'),
  team: svg('<circle cx="12" cy="5.5" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="18" r="2.2"/><path d="M12 7.7V12M12 12l-5 4M12 12l5 4"/>'),
  catalog: svg('<path d="M12 3.5l8.5 4.5L12 12.5 3.5 8z"/><path d="M3.5 12L12 16.5 20.5 12M3.5 16L12 20.5 20.5 16"/>'),
  settings: svg('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  more: svg('<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'),
  refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  ext: svg('<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  help: svg('<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4"/><circle cx="12" cy="17" r="0.6" fill="currentColor"/>'),
  out: svg('<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/>'),
  audit: svg('<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>'),
  insights: svg('<path d="M4 19h16"/><path d="M7 15l3.5-4 3 2.5L18 8"/><circle cx="18" cy="8" r="1.4"/>'),
  cloud: svg('<path d="M7 18h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 9.2 4.4 4.4 0 0 0 7 18z"/><path d="M12 11v5M9.5 13.5L12 16l2.5-2.5"/>'),
  ftr: svg('<rect x="3.5" y="5" width="17" height="12" rx="2"/><path d="M8 21h8M12 17v4M7.5 13l3-3 2 2 4-4"/>'),
};
// As in the FTR command center: a short menu; People, Teams, Capabilities, the Audit log and the rest are in Settings.
const NAV = [['Work', [['dashboard', ICON.dashboard, 'Portfolio'], ['insights', ICON.insights, 'Insights'], ['audit', ICON.audit, 'Audit', 'audit.view'], ['settings/meddic', ICON.cloud, 'Get Salesforce data', ['settings.manage', 'opps.edit.team']], ['settings', ICON.settings, 'Settings']]]];

// The Kendra mark; its tooltip says what the name means.
const KENDRA_MEANING = 'Kendra (केन्द्र, Sanskrit for “centre”): the centre for the best solution engineers to manage the growth.';
const logoSrc = () => (state.session?.settings?.brand?.logoAt ? `/api/brand/logo?v=${encodeURIComponent(state.session.settings.brand.logoAt)}` : '/logo.png');
const markHtml = () => `<img class="brand-logo" src="${logoSrc()}" alt="${esc(state.session?.settings?.orgName || 'Kendra')}" title="${KENDRA_MEANING}" width="40" height="40">`;
/** The browser tab's icon: the Admin's (Settings → Branding), else Kendra's. */
function applyIcon() {
  const at = state.session?.settings?.brand?.iconAt;
  for (const l of document.querySelectorAll('link[rel="icon"]')) {
    if (!l.dataset.orig) l.dataset.orig = l.getAttribute('href');
    l.setAttribute('href', at ? `/api/brand/icon?v=${encodeURIComponent(at)}` : l.dataset.orig);
  }
}
function shell() {
  const u = state.session.user;
  const r = route();
  const attention = state.overview?.totals?.needsAttention ?? 0;
  root.innerHTML = `<div class="shell">
    <nav class="nav" id="nav" aria-label="Main">
      <div class="brand" title="${KENDRA_MEANING}">${markHtml()}<span><span class="brand-name">${esc(state.session.settings.orgName || 'Kendra')}</span><span class="brand-tag">${esc(state.session.settings.brand?.tagline ?? 'One line of sight')}</span></span></div>
      <div class="nav-main">${NAV[0][1].filter(([, , , need]) => !need || [need].flat().some((n) => can(n))).map(([id, ico, label]) => `<a href="#/${id}" ${(id.includes('/') ? location.hash === `#/${id}` : r.view === id && !(id === 'settings' && location.hash === '#/settings/meddic')) || (id === 'dashboard' && r.view === 'opp') ? 'aria-current="page"' : ''}><span class="ico">${ico}</span>${label}${id === 'dashboard' && attention ? `<span class="badge-n" title="Need attention">${attention}</span>` : ''}</a>`).join('')}</div>
      <div class="nav-low">
        <div class="nav-guide" id="navGuide"></div>
        ${state.session.linked?.ftr ? `<a href="/link/ftr?to=%2F" target="_blank" rel="noopener" title="The FTR Credits Command Center, signed in as you"><span class="ico">${ICON.ext}</span>FTR command center</a>` : ''}
        <a href="#/settings/help"><span class="ico">${ICON.help}</span>Get help</a>
        ${state.session.version ? `<a class="nav-version" href="#/settings/${can('settings.manage') ? 'updates' : 'about'}" title="${can('settings.manage') ? 'Versions and updates' : 'About Kendra'}">Kendra ${esc(state.session.version)}</a>` : ''}${state.session.stage === 'staging' ? '<span class="stage-pill" title="This installation is marked Staging: new versions are tried here first">Staging</span>' : ''}
        <div class="nav-links"><a href="#/settings/about">About</a><span>·</span><a href="#/settings/about">Licence</a></div>
        <div class="nav-lic">Internal use only</div>
      </div>
    </nav>
    <div>
      ${state.session.viewing ? `<div class="viewas-bar" role="status"><span>👁 Viewing Kendra as <b>${esc(state.session.viewing.name)}</b>: what they see, read-only. Nothing can be changed.</span><button class="btn sm primary" data-action="viewas-stop">Back to my own view</button></div>` : ''}
      <header class="topbar">
        <button class="btn ghost menu-btn" data-action="menu" aria-label="Menu">☰</button>
        <div class="crumbs" id="crumbs"></div>
        <button class="btn ghost tb-find" data-action="find" title="Search opportunities, people and pages (Ctrl K)" aria-label="Search"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><span class="tb-find-t">Search</span><kbd>${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd></button>
        <span class="refresh-note" id="refreshNote" aria-live="polite"></span>
        ${can('settings.manage') ? '<button class="btn ghost" data-action="refresh-all" title="On a POV: read its tenant now. Elsewhere: read every POV tenant now, whatever its schedule (Admins)">Refresh</button>' : ''}
        <span class="tb-me"><button class="tb-who" data-action="me" aria-haspopup="true" aria-expanded="false"><b>${esc(u.name)}</b><small>${esc(u.roleLabel)}</small></button>
          <span class="tb-menu" id="meMenu" hidden><a href="#/settings/profile">Your profile &amp; look</a><a href="#/settings/help">Get help</a><button type="button" data-action="signout">Sign out</button></span></span>
        <button class="btn ghost bell" data-action="notices" aria-label="Notifications" aria-haspopup="dialog" title="Notifications"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/></svg><span class="badge-n" id="bellN" ${state.session.unread ? '' : 'hidden'}>${state.session.unread > 99 ? '99+' : state.session.unread || ''}</span></button>
      </header>
      <main id="main"></main>
    </div>
    <nav class="tabbar" aria-label="Main">
      <a href="#/dashboard" ${r.view === 'dashboard' || r.view === 'opp' ? 'aria-current="page"' : ''}>${ICON.dashboard}Portfolio${attention ? `<span class="badge-n">${attention}</span>` : ''}</a>
      <a href="#/insights" ${r.view === 'insights' ? 'aria-current="page"' : ''}>${ICON.insights}Insights</a>
      ${can('opps.create') ? `<button type="button" class="tab-new" data-action="new-opp"><span class="ico">${ICON.plus}</span>New</button>` : '<span></span>'}
      <a href="#/settings/people" ${r.view === 'settings' && ['people', 'teams'].includes(r.id) ? 'aria-current="page"' : ''}>${ICON.team}People</a>
      <button type="button" data-action="more" ${r.view === 'settings' && !['people', 'teams'].includes(r.id) ? 'aria-current="page"' : ''}>${ICON.more}More</button>
    </nav>
  </div>`;
}

/** The phone's "More": everything that is not on the tab bar, and who is signed in. */
function openMore() {
  const u = state.session.user;
  openDialog(
    `<div class="dbody more-sheet"><div class="row center"><div style="flex:1"><b>${esc(u.name)}</b><div class="small muted">${esc(u.roleLabel)} · ${esc(u.email)}</div></div><button class="btn" data-close>Done</button></div>
      <nav class="more-list">
        <a href="#/settings/capabilities">${ICON.catalog}<span>Capabilities & templates</span></a>
        ${can('audit.view') ? `<a href="#/audit">${ICON.audit}<span>Audit</span></a>` : ''}
        <a href="#/settings">${ICON.settings}<span>Settings</span></a>
        ${can('settings.manage') ? `<button type="button" data-action="refresh-all">${ICON.refresh}<span>Read every POV tenant now</span></button>` : ''}
        <button type="button" data-action="signout">${ICON.out}<span>Sign out</span></button>
        ${state.session.version ? `<a href="#/settings/${can('settings.manage') ? 'updates' : 'about'}" class="small muted" style="padding:10px 14px">Kendra ${esc(state.session.version)}</a>` : ''}
      </nav></div>`,
    { onOpen: (d) => {
      d.querySelector('[data-close]').addEventListener('click', () => closeDialog());
      for (const a of d.querySelectorAll('a')) a.addEventListener('click', () => closeDialog());
    } },
  );
}

const crumbs = (html) => {
  const el = $('#crumbs');
  if (el) el.innerHTML = html;
};

let rendering = Promise.resolve();
let renderingHash = null;
export function render() {
  // Drawing the same page again waits its turn; going to another page never waits for one still loading (a big
  // team's Team to do took long enough that a click on the menu seemed to do nothing). The page left behind is not
  // drawn when its data comes (each page checks it is still the one open).
  const go = () => {
    renderingHash = location.hash;
    return renderNow().finally(() => {
      if (renderingHash === location.hash) renderingHash = null;
    });
  };
  const leaving = renderingHash !== null && renderingHash !== location.hash;
  rendering = (leaving ? go() : rendering.then(go)).catch((e) => toast(e.message, { bad: true }));
  return rendering;
}
/** The menu shows where we are: the entry with this very address, else the one its page belongs to. */
function markPlace(r) {
  const here = `#/${location.hash.replace(/^#\/?/, '').split('?')[0]}`;
  for (const menu of document.querySelectorAll('.nav, .tabbar')) {
    const links = [...menu.querySelectorAll('a[href^="#/"]:not(.nav-links a, .nav-version)')];
    const at = (h) => links.find((a) => a.getAttribute('href') === h);
    const phone = menu.classList.contains('tabbar');
    const on = at(here) ?? (here === '#/todo/emails' ? at('#/todo/team') : null) ?? (r.view === 'opp' ? at('#/dashboard') : phone && r.view === 'settings' && ['people', 'teams'].includes(r.id) ? at('#/settings/people') : at(`#/${r.view}`));
    const more = menu.querySelector('[data-action="more"]');
    for (const a of [...links, ...(more ? [more] : [])]) {
      if (a === (on ?? more)) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
  }
}
async function renderNow() {
  if (!state.session?.user) return;
  if (!$('#main')) shell();
  refreshGuide();
  const r = route();
  const startHash = location.hash;
  markPlace(r);
  // A redraw of the same page keeps what was open (sections, folds) and where the page was.
  const same = lastHash === location.hash;
  const folds = same ? foldsOf(document) : null;
  const y = same ? scrollY : null;
  const inner = same ? scrollsOf($('#main')) : null;
  lastHash = location.hash;
  lastRenderAt = Date.now();
  held = false;
  // The same page drawn again (new data): what was open and where the page was are put back before the browser
  // paints (a MutationObserver runs before the next frame), so nothing folds, jumps or flashes.
  let keep = null;
  if (folds) {
    let done = false;
    const put = () => {
      if (done) return;
      done = true;
      keep?.disconnect();
      restoreFolds(document, folds);
      if (y !== null && Math.abs(scrollY - y) > 1) scrollTo(0, y);
      restoreScrolls($('#main'), inner);
    };
    keep = new MutationObserver(put);
    keep.observe($('#main'), { childList: true });
    keep.put = put;
  }
  if (r.view === 'opp') await renderOpportunity($('#main'), r.id, r.tab, { crumbs });
  else if (r.view === 'settings') await renderSettings($('#main'), r.id, { crumbs, applyLook });
  else if (r.view === 'insights') await renderInsights($('#main'), { crumbs });
  else if (r.view === 'todo' && r.id === 'emails' && can('opps.edit.team')) await renderChase($('#main'), { crumbs });
  else if (r.view === 'todo') await renderTodo($('#main'), { crumbs, team: r.id === 'team' });
  else if (r.view === 'audit' && can('audit.view')) await renderAudit($('#main'), { crumbs });
  else await renderDashboard($('#main'), { crumbs, open: r.open });
  keep?.put();
  // Someone went to another page while this one loaded: that page draws itself (and its drawer).
  if (location.hash !== startHash) return;
  const drawerFolds = folds && document.getElementById('drawer') ? foldsOf(document.getElementById('drawer')) : null;
  await renderDrawer(r);
  if (drawerFolds) restoreFolds(document.getElementById('drawer'), drawerFolds);
  refreshNote();
}
let lastHash = '';
let lastRenderAt = 0;
// A POV page, or a POV open in the drawer, is being read: new reads wait (at most 15 min) or for "Show the new read".
let held = false;
const HOLD_MS = 15 * 60_000;
const reading = () => route().view === 'opp' || Boolean(route().open);
/** Every fold on the page (details, by its id or the text of its summary) and whether it is open. */
function foldsOf(scope) {
  const out = new Map();
  for (const el of scope.querySelectorAll('details')) {
    const key = el.id || el.querySelector('summary')?.textContent.trim().replace(/\s+/g, ' ').replace(/[\d,.]+/g, '#').slice(0, 80);
    if (key) out.set(key, el.open);
  }
  return out;
}
function restoreFolds(scope, folds) {
  for (const el of scope.querySelectorAll('details')) {
    const key = el.id || el.querySelector('summary')?.textContent.trim().replace(/\s+/g, ' ').replace(/[\d,.]+/g, '#').slice(0, 80);
    if (key && folds.has(key)) el.open = folds.get(key);
  }
}
/** Where each panel that scrolls on its own (a Portfolio list, a wide table) was: by its kind and place on the page. */
function scrollsOf(scope) {
  const out = new Map();
  if (!scope) return out;
  const seen = new Map();
  for (const el of scope.querySelectorAll('*')) {
    if (el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth) continue;
    const kind = `${el.tagName}.${el.id || el.className}`;
    const n = (seen.get(kind) ?? 0) + 1;
    seen.set(kind, n);
    if (el.scrollTop || el.scrollLeft) out.set(`${kind}#${n}`, [el.scrollTop, el.scrollLeft]);
  }
  return out;
}
function restoreScrolls(scope, saved) {
  if (!scope || !saved?.size) return;
  const seen = new Map();
  for (const el of scope.querySelectorAll('*')) {
    if (el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth) continue;
    const kind = `${el.tagName}.${el.id || el.className}`;
    const n = (seen.get(kind) ?? 0) + 1;
    seen.set(kind, n);
    const at = saved.get(`${kind}#${n}`);
    if (at) [el.scrollTop, el.scrollLeft] = at;
  }
}
/** Someone asked for the latest (Refresh now): the next read is drawn as soon as it lands. */
let wanted = 0;
document.addEventListener('cc:want-update', () => (wanted = Date.now()));

function refreshNote() {
  const el = $('#refreshNote');
  if (!el) return;
  if (held && reading()) {
    if (!el.querySelector('[data-show-new]')) el.innerHTML = '<button type="button" class="btn sm" data-show-new title="Pages you are reading are redrawn every 15 minutes, or now with this">New data read · show it</button>';
    return;
  }
  if (!state.overview) return;
  const rows = state.overview.rows ?? [];
  if (rows.some((x) => x.live?.refreshing)) return (el.textContent = 'Reading Checkmarx One…');
  const next = rows.filter((x) => x.tenant).map((x) => Date.parse(x.live?.nextAt ?? '')).filter(Boolean);
  if (!next.length) return (el.textContent = `Tenants read every ${everyText(state.overview.intervalMinutes)}`);
  const s = Math.max(0, Math.round((Math.min(...next) - Date.now()) / 1000));
  // A read already due (or a POV with no tenant to read) shows no frozen 0:00.
  if (!s) return (el.textContent = `Tenants read every ${everyText(state.overview.intervalMinutes)}`);
  // In whole minutes: a clock ticking every second in the bar reads as the page refreshing.
  el.textContent = `Next read in ${everyText(Math.max(1, Math.ceil(s / 60)))} · every ${everyText(state.overview.intervalMinutes)}`;
}
setInterval(refreshNote, 30_000);
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-show-new]')) return;
  state.overview = null;
  render();
});
// A held read is drawn once the page has stood 15 minutes.
setInterval(() => {
  if (held && document.visibilityState === 'visible' && Date.now() - lastRenderAt >= HOLD_MS && !busy()) {
    state.overview = null;
    render();
  }
}, 30_000);

// ——— Live updates ———
// New reads are drawn at most every 30 s, and only once the person has left the page alone for a few seconds.
const QUIET_MS = 30_000;
let lastTouch = 0;
// Moving the mouse counts too: the page is never drawn again under a pointer that is on its way somewhere.
for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll']) addEventListener(ev, () => (lastTouch = Date.now()), { passive: true, capture: true });
/** What the Portfolio shows, without the read times that change at every tenant read: equal means nothing to draw. */
const TIMES = new Set(['at', 'nextAt', 'readAt', 'refreshing', 'checkedAt', 'lastAt', 'since']);
const shown = (o) => JSON.stringify(o, (k, v) => (TIMES.has(k) ? undefined : v));
function busy() {
  if (Date.now() - wanted < 120_000) return $('#dialog').open || document.activeElement?.matches('input, textarea, select');
  return Boolean(
    Date.now() - lastTouch < 8000 ||
      $('#dialog').open ||
      document.querySelector('dialog[open], #noticePanel') ||
      document.activeElement?.matches('input, textarea, select, [contenteditable]') ||
      String(getSelection?.() ?? '').length,
  );
}
let pending;
function connectStream() {
  const es = new EventSource('/api/stream');
  // With hundreds of tenants a read lands every few seconds: the page draws again at most every 5 s, and only while
  // it is on screen (once more when it comes back).
  let dirty = false;
  let lastDraw = 0;
  const draw = () => {
    if (!dirty || document.visibilityState !== 'visible') return;
    // Never re-draw under someone's typing, an open dialog, a menu, or while they scroll, click or select text.
    if (busy()) return void setTimeout(draw, 3000);
    // Someone reading a POV is not redrawn under them: the read waits up to 15 minutes, or until they ask for it.
    if (reading() && Date.now() - wanted > 120_000 && Date.now() - lastRenderAt < HOLD_MS) {
      held = true;
      refreshNote();
      return;
    }
    wanted = 0;
    dirty = false;
    lastDraw = Date.now();
    // On the Portfolio: the list is fetched first and the page drawn again only when something it shows changed (most
    // tenant reads change nothing on screen, and a full redraw is what made the page stutter).
    if (route().view === 'dashboard' && state.overview && !route().open) {
      const key = state.overviewKey ?? '';
      api(`/overview${key ? `?owner=${encodeURIComponent(key)}` : ''}`)
        .then((fresh) => {
          if ((state.overviewKey ?? '') !== key || route().view !== 'dashboard') return;
          const same = shown(fresh) === shown(state.overview);
          state.overview = fresh;
          refreshNote();
          if (!same) redrawPortfolio();
        })
        .catch(() => {});
      return;
    }
    state.overview = null;
    render();
  };
  document.addEventListener('visibilitychange', draw);
  es.addEventListener('notice', (e) => {
    try {
      const d = JSON.parse(e.data);
      setUnread(d.unread);
      if (document.visibilityState === 'visible') toast(d.text);
      if ($('#noticePanel')) openNotices(true);
    } catch {}
  });
  es.addEventListener('update', (e) => {
    // A read starting changes nothing on the page; only what it found does.
    try {
      if (JSON.parse(e.data)?.refreshing) return;
    } catch {}
    dirty = true;
    if (pending) return;
    pending = setTimeout(() => {
      pending = null;
      draw();
    }, Math.max(800, (Date.now() - wanted < 120_000 ? 2000 : QUIET_MS) - (Date.now() - lastDraw)));
  });
  es.onerror = () => {
    es.close();
    // Find out at once whether this was a restart (api() waits it out) or the end of the session (it asks to sign in).
    setTimeout(() => state.session?.user && api('/session').then((s) => (newVersion(s), connectStream())).catch(() => {}), 2000);
  };
}

// ——— Read every POV tenant now: progress while it runs, then what it found ———
// The top bar's Refresh: on a POV (its page, or open in the drawer) only that POV's tenant is read; elsewhere all of them.
async function refreshHere() {
  const r = route();
  const id = r.view === 'opp' ? r.id : r.open;
  if (id) {
    try {
      await api(`/opportunities/${encodeURIComponent(id)}/refresh`, { method: 'POST' });
    } catch (error) {
      // No tenant on this POV: say so, rather than reading every tenant.
      return toast(error.message, { bad: true });
    }
    toast('Reading this POV’s tenant: the page shows it in a moment.');
    document.dispatchEvent(new CustomEvent('cc:want-update'));
    return;
  }
  return refreshAllTenants();
}
/** Minutes as people say them: "30 min", "8 h", "1 h 30 min". */
export function everyText(min) {
  const m = Number(min) || 0;
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}
async function refreshAllTenants() {
  let job;
  try {
    job = await api('/refresh', { method: 'POST' });
  } catch (error) {
    return toast(error.message, { bad: true });
  }
  if (!job?.total) return toast('No POV has a tenant connected yet.');
  let bar = document.getElementById('refreshBar');
  if (!bar) {
    bar = Object.assign(document.createElement('div'), { id: 'refreshBar', className: 'refresh-bar', role: 'status' });
    document.body.append(bar);
  }
  const KIND = { 'tenant-disabled': 'tenant disabled', 'tenant-gone': 'tenant gone', 'key-invalid': 'API key refused', unreachable: 'cannot be reached', read: 'cannot be read' };
  const draw = (j) => {
    const pct = Math.round((100 * j.done) / Math.max(1, j.total));
    const finished = Boolean(j.doneAt);
    bar.innerHTML = `<div class="rb-top"><b>${finished ? 'Every POV tenant read' : `Reading POV tenants… ${j.done} of ${j.total}`}</b><button type="button" class="btn sm ghost" aria-label="Close">✕</button></div>
      <div class="rb-track"><span style="width:${pct}%"></span></div>
      <div class="small">${j.ok} read${j.proven ? ` · <span class="ok-t">${j.proven} criteria newly proven</span>` : ''}${j.problems.length ? ` · <span class="bad-t">${j.problems.length} with a problem</span>` : ''}</div>
      ${j.problems.length ? `<ul class="rb-list">${j.problems.map((p) => `<li><a href="#/opp/${encodeURIComponent(p.id)}/tenant">${esc(oppTitle(p))}</a>: <b>${esc(KIND[p.kind] ?? p.kind)}</b> <span class="muted small">${esc(p.message)}</span></li>`).join('')}</ul>` : ''}`;
    bar.querySelector('button').addEventListener('click', () => bar.remove());
  };
  draw(job);
  while (!job.doneAt) {
    await new Promise((r) => setTimeout(r, 1500));
    try {
      job = (await api('/refresh')) ?? job;
    } catch {
      break;
    }
    if (!document.body.contains(bar)) return;
    draw(job);
  }
  document.dispatchEvent(new CustomEvent('cc:rerender'));
}

// ——— A new version on the server: the open page moves to it (an open tab keeps running the code it loaded) ———
let loadedVersion = null;
let versionBar = null;
function newVersion(s) {
  const v = s?.version;
  if (!v || !loadedVersion || v === loadedVersion) return;
  // Never reloaded under someone at work: only while the tab is out of sight. On screen, a bar offers it, and the tab
  // moves to the new version by itself the next time it is out of sight.
  if (document.hidden) return void location.reload();
  if (versionBar) return;
  document.addEventListener('visibilitychange', () => document.hidden && location.reload(), { once: true });
  versionBar = Object.assign(document.createElement('div'), { id: 'sessionWarn', role: 'status' });
  versionBar.innerHTML = `Kendra ${esc(v)} is ready. <button class="btn sm primary" type="button">Reload</button>`;
  versionBar.querySelector('button').addEventListener('click', () => location.reload());
  document.body.append(versionBar);
}
// Every two minutes, and whenever the tab comes back into view.
setInterval(() => state.session?.user && api('/session').then(newVersion).catch(() => {}), 120_000);
document.addEventListener('visibilitychange', () => !document.hidden && state.session?.user && api('/session').then((s) => (setUnread(s?.unread ?? 0), newVersion(s))).catch(() => {}));

// ——— Notifications: the bell's count and its list ———
function setUnread(n) {
  if (state.session) state.session.unread = n;
  const b = $('#bellN');
  if (!b) return;
  b.hidden = !n;
  b.textContent = n > 99 ? '99+' : String(n || '');
}
function closeNotices() {
  $('#noticePanel')?.remove();
  document.removeEventListener('click', outsideNotices, true);
}
function outsideNotices(e) {
  if (!e.target.closest('#noticePanel, [data-action="notices"]')) closeNotices();
}
async function openNotices(redraw = false) {
  let panel = $('#noticePanel');
  if (!panel) {
    if (redraw) return;
    panel = Object.assign(document.createElement('div'), { id: 'noticePanel', className: 'notice-panel', role: 'dialog' });
    panel.setAttribute('aria-label', 'Notifications');
    panel.innerHTML = '<div class="np-head"><b>Notifications</b></div><p class="small muted" style="padding:12px">Reading…</p>';
    document.body.append(panel);
    setTimeout(() => document.addEventListener('click', outsideNotices, true));
  }
  let d;
  try {
    d = await api('/notices');
  } catch {
    panel.innerHTML = '<div class="np-head"><b>Notifications</b></div><p class="small muted" style="padding:12px">They could not be read just now. Close and open the bell to try again.</p>';
    return;
  }
  const icon = { proven: '✓', quiet: '◔', end: '⏱', key: '⚿', chase: '📧', behind: '⏰' };
  panel.innerHTML = `<div class="np-head"><b>Notifications</b>${d.unread ? '<button class="btn sm" data-np-all>Mark all read</button>' : ''}</div>
    ${d.items.length ? `<ul class="np-list">${d.items.slice(0, 60).map((n) => `<li class="${n.read ? '' : 'unread'} np-${esc(n.kind)}" data-np="${esc(n.id)}" ${n.oppId ? `data-np-go="#/opp/${esc(n.oppId)}"` : n.kind === 'chase' ? 'data-np-go="#/todo/emails"' : n.kind === 'behind' ? 'data-np-go="#/todo/team"' : ''} tabindex="0"><span class="np-i" aria-hidden="true">${icon[n.kind] ?? '•'}</span><span class="np-t">${esc(n.text)}<small class="muted">${esc(ago(n.at))}</small></span></li>`).join('')}</ul>` : '<p class="small muted" style="padding:12px 14px">Nothing yet. Kendra tells you here when a criterion is proven in the tenant, a POV goes quiet, its end date is near, or an API key is about to expire.</p>'}
    <div class="np-foot small muted">Email them to you too: <a href="#/settings/profile">Settings → Profile</a></div>`;
  panel.querySelector('[data-np-all]')?.addEventListener('click', async () => {
    const r = await api('/notices/read', { method: 'POST', body: {} }).catch(() => null);
    if (r) setUnread(r.unread), openNotices(true);
  });
  const go = async (li) => {
    if (li.classList.contains('unread')) {
      const r = await api('/notices/read', { method: 'POST', body: { ids: [li.dataset.np] } }).catch(() => null);
      if (r) setUnread(r.unread);
    }
    closeNotices();
    if (li.dataset.npGo) location.hash = li.dataset.npGo;
  };
  for (const li of panel.querySelectorAll('[data-np]')) {
    li.addEventListener('click', () => go(li));
    li.addEventListener('keydown', (e) => e.key === 'Enter' && go(li));
  }
}
addEventListener('hashchange', closeNotices);
document.addEventListener('keydown', (e) => e.key === 'Escape' && $('#noticePanel') && closeNotices());

// ——— Clicks shared by every view ———
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-action]');
  const action = a?.dataset.action;
  if (action === 'menu') return $('#nav').classList.toggle('open');
  if (action === 'more') return openMore();
  if (action === 'me') {
    const m = $('#meMenu');
    m.hidden = !m.hidden;
    a.setAttribute('aria-expanded', String(!m.hidden));
    return;
  }
  if (!e.target.closest('.tb-me') && $('#meMenu') && !$('#meMenu').hidden) $('#meMenu').hidden = true;
  if (action === 'signout') {
    // What was being typed stays on this browser no longer than the session.
    purgeDrafts({ all: true });
    await api('/logout', { method: 'POST' }).catch(() => {});
    location.hash = '';
    location.reload();
    return;
  }
  if (action === 'new-opp') {
    e.preventDefault();
    const id = await openNewOpportunity();
    if (id) {
      await sheetsSettled();
      location.hash = `#/opp/${id}`;
    }
    return;
  }
  if (action === 'refresh-all') return refreshHere();
  if (action === 'find') return openFind();
  if (action === 'notices') return $('#noticePanel') ? closeNotices() : openNotices();
  const go = e.target.closest('[data-go]');
  if (go && !e.target.closest('a, button, input, select, textarea, label')) {
    location.hash = go.dataset.go;
    $('#nav')?.classList.remove('open');
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('[data-go][tabindex]')) location.hash = e.target.dataset.go;
});
let lastView = '';
addEventListener('hashchange', () => {
  $('#nav')?.classList.remove('open');
  // Opening or moving inside the drawer keeps the list where it was.
  const r = route();
  if (r.view !== lastView || r.view === 'opp') scrollTo(0, 0);
  lastView = r.view;
  render();
});
document.addEventListener('cc:rerender', () => (refreshGuide({ minAge: 3000 }), render()));
document.addEventListener('cc:signed-out', () => {
  state.session = { ...(state.session ?? {}), user: null };
  showLogin();
});
// Relative times stay true between reads.
// (Every 5 minutes, and only when nobody is working on the page.)
setInterval(() => document.visibilityState === 'visible' && !reading() && !busy() && render(), 5 * 60_000);

// ——— Sign-in ———
// ——— Before signing in: "Forgot your password?", a new password from the emailed link, joining with a work address ———
function authCard(inner) {
  root.innerHTML = `<div class="login"><div class="panel stack" style="gap:12px">${inner}</div></div>`;
}
const hashParams = () => new URLSearchParams(location.hash.split('?')[1] ?? '');
function selfService() {
  const path = location.hash.split('?')[0];
  if (path === '#/forgot' || (path === '#/join' && !hashParams().get('token'))) {
    const join = path === '#/join';
    authCard(`<div class="brand" style="padding:0">${markHtml()}<h1 style="font-size:20px">${join ? `Join ${esc(state.session?.settings?.orgName || 'Kendra')}` : 'Forgot your password?'}</h1></div>
      <p class="muted" style="margin:0">${join ? 'Enter your work email. If it may join, a link is emailed to you: open it to give your name, who you report to and a password.' : 'Enter the email you sign in with. If it has an account, a link to choose a new password is emailed to it.'}</p>
      <form id="ssForm" class="stack" style="gap:10px"><label class="field">Work email<input name="email" type="email" autocomplete="username" required autofocus></label>
      <p class="form-error" id="ssErr" role="alert"></p><button class="btn primary">${join ? 'Email me a link to join' : 'Email me a link'}</button></form>
      <p class="small" style="margin:0"><a href="#/login?linked=none">Back to sign in</a></p>`);
    $('#ssForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const r = await api(join ? '/auth/join' : '/auth/forgot', { method: 'POST', body: { email: e.target.email.value } });
        authCard(`<h1 style="font-size:20px">Check your inbox</h1><p class="muted" style="margin:0">${esc(r.message)}</p><p class="small" style="margin:0"><a href="#/login?linked=none">Back to sign in</a></p>`);
      } catch (error) {
        $('#ssErr').textContent = error.message;
      }
    });
    return true;
  }
  if (path === '#/reset' || path === '#/join') {
    const token = hashParams().get('token') ?? '';
    const join = path === '#/join';
    (async () => {
      let info;
      try {
        info = await api(join ? '/auth/join/check' : '/auth/reset/check', { method: 'POST', body: { token } });
      } catch (error) {
        return authCard(`<h1 style="font-size:20px">This link no longer works</h1><p class="muted" style="margin:0">${esc(error.message)}</p><p class="small" style="margin:0"><a href="#/${join ? 'join' : 'forgot'}">Ask for a new one</a> · <a href="#/login?linked=none">Sign in</a></p>`);
      }
      authCard(`<div class="brand" style="padding:0">${markHtml()}<h1 style="font-size:20px">${join ? 'Join' : 'Choose a new password'}</h1></div>
        <p class="muted" style="margin:0">${join ? `As <b>${esc(info.email)}</b>.` : `For ${esc(info.email)}. Every place it is signed in is signed out.`}</p>
        <form id="ssForm" class="stack" style="gap:10px">
          ${join ? `<label class="field">Your name<input name="name" required autofocus></label><label class="field">Title<input name="title" placeholder="e.g. Solution Engineer"></label>
            <label class="field">Who you report to<select name="managerId"><option value="">Choose…</option>${info.managers.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} · ${esc(m.role)}${m.region ? ` · ${esc(m.region)}` : ''}</option>`).join('')}</select></label>` : ''}
          <label class="field">${join ? 'Password' : 'New password'} <span class="small muted">10 characters or more</span><input name="password" type="password" autocomplete="new-password" minlength="10" required ${join ? '' : 'autofocus'}></label>
          <p class="form-error" id="ssErr" role="alert"></p><button class="btn primary">${join ? 'Join and sign in' : 'Save the new password'}</button></form>`);
      $('#ssForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        try {
          if (join) {
            await api('/auth/join/finish', { method: 'POST', body: { token, name: f.name.value, title: f.title.value, managerId: f.managerId.value, password: f.password.value } });
            location.hash = '#/';
            await start();
          } else {
            await api('/auth/reset', { method: 'POST', body: { token, password: f.password.value } });
            authCard('<h1 style="font-size:20px">Your password is changed</h1><p class="muted" style="margin:0">Sign in with it now.</p><p style="margin:0"><a class="btn primary" href="#/login?linked=none">Sign in</a></p>');
          }
        } catch (error) {
          $('#ssErr').textContent = error.message;
        }
      });
    })();
    return true;
  }
  return false;
}
addEventListener('hashchange', () => !state.session?.user && (selfService() || (/^#\/login/.test(location.hash) && showLogin())));

function showLogin(message = '') {
  if (selfService()) return;
  const ftr = state.session?.linked?.ftr;
  let tried = false;
  try {
    tried = sessionStorage.getItem('kendra.linkTried') === '1';
  } catch {}
  if (ftr && !tried && !/[?&]linked=none/.test(location.hash) && !message) {
    try {
      sessionStorage.setItem('kendra.linkTried', '1');
    } catch {}
    const back = location.hash && !location.hash.startsWith('#/login') ? `/${location.hash}` : '/';
    location.replace(`${ftr}/link/kendra/authorize?to=${encodeURIComponent(back)}`);
    root.innerHTML = '<div class="login"><div class="panel" style="padding:24px">Checking your FTR command center sign-in…</div></div>';
    return;
  }

  root.innerHTML = `<div class="login"><form class="panel" id="loginForm">
    <div class="brand" style="padding:0">${markHtml()}<h1 style="font-size:20px">${esc(state.session?.settings?.orgName || 'Kendra')}</h1></div>
    <p class="muted" style="margin:0">Every POV, the technical value it proves and the revenue it moves — in one line of sight.</p>
    <label class="field">Email<input name="email" type="email" autocomplete="username" required autofocus></label>
    <label class="field">Password<input name="password" type="password" autocomplete="current-password" required></label>
    <p class="form-error" id="loginError" role="alert">${esc(message)}</p>
    <button class="btn primary">Sign in</button>
    <p class="small" style="margin:0" id="ssLinks"></p>
    <p class="muted small" style="margin:0">First start? The Admin's password is in the server log.</p>
  </form></div>`;
  api('/auth/options').then((o) => {
    // The password link on its own line; joining as a button of its own below it (its words may wrap).
    const el = document.getElementById('ssLinks');
    if (el) el.innerHTML = `${o.reset ? '<a href="#/forgot">Forgot your password?</a>' : ''}${o.join ? `<a class="btn join-btn" href="#/join"><span>New here? Get access</span><small>with your ${o.join.domains.map((d) => `@${esc(d)}`).join(' or ')} email</small></a>` : ''}`;
    if (o.sso && document.getElementById('loginForm')) {
      const btn = document.createElement('a');
      btn.className = 'btn sso-btn';
      btn.href = '/saml/login';
      btn.textContent = o.sso.label;
      const form = document.getElementById('loginForm');
      form.querySelector('.btn.primary').insertAdjacentHTML('afterend', '<div class="or"><span>or</span></div>');
      form.querySelector('.or').after(btn);
      if (o.sso.adminsOnlyPasswords) form.querySelector('.btn.primary').insertAdjacentHTML('beforebegin', '<p class="small muted" style="margin:0">Passwords are kept for Admins: everyone else signs in with single sign-on.</p>');
    }
  }).catch(() => {});
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api('/login', { method: 'POST', body: { email: f.email.value, password: f.password.value } });
      await start();
    } catch (error) {
      $('#loginError').textContent = error.message;
    }
  });
}

function mustChangePassword() {
  root.innerHTML = `<div class="login"><form class="panel" id="pwForm">
    <h1 style="font-size:20px">Choose your password</h1>
    <p class="muted" style="margin:0">You signed in with a password someone else set. Choose your own (10 characters or more).</p>
    <label class="field">Current password<input name="current" type="password" autocomplete="current-password" required></label>
    <label class="field">New password<input name="next" type="password" autocomplete="new-password" minlength="10" required></label>
    <p class="form-error" id="pwError" role="alert"></p>
    <button class="btn primary">Save and continue</button>
  </form></div>`;
  $('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/me/password', { method: 'POST', body: { current: e.target.current.value, next: e.target.next.value } });
      await start();
    } catch (error) {
      $('#pwError').textContent = error.message;
    }
  });
}

let streaming = false;
async function start() {
  // Signed in here before: what every page needs is asked for beside the session, not after it.
  const ask = (p) => fetch(`/api${p}`, { headers: { 'X-Requested-With': 'Kendra' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const early = !streaming && local.get('cc.in') ? { meta: ask('/meta'), users: ask('/users') } : null;
  state.session = await api('/session');
  local.set('cc.in', Boolean(state.session.user));
  purgeDrafts();
  loadedVersion = loadedVersion ?? state.session.version ?? null;
  applyLook(state.session.user?.prefs);
  applyIcon();
  if (!state.session.user) return showLogin();
  if (state.session.user.mustChangePassword) return mustChangePassword();
  const [meta, people] = await Promise.all([early?.meta.then((v) => v ?? api('/meta')) ?? api('/meta'), early?.users.then((v) => v ?? api('/users')) ?? api('/users')]);
  state.meta = meta;
  state.users = people.users;
  state.tree = people.tree;
  root.innerHTML = '';
  await render();
  askPlace();
  urgentAtSignIn();
  // What opens on a button is fetched while nothing else happens, so the button answers at once.
  (window.requestIdleCallback ?? ((f) => setTimeout(f, 3000)))(() => Promise.all([import('./views/criteria-wizard.js'), import('./views/quick-pov.js')]).catch(() => {}), { timeout: 8000 });
  if (!streaming) {
    streaming = true;
    connectStream();
  }
}

start().catch((e) => showLogin(e.message));

// ——— At sign-in: a running trial with no POC task in Salesforce, asked of its SE at once (once a session) ———
async function urgentAtSignIn() {
  const u = state.session?.user;
  if (!u || state.session.viewing || sessionStorage.getItem('cc.trialAsked') === u.id) return;
  try {
    const t = await api('/todo');
    const hit = (t.povs ?? []).filter((p) => p.items.some((i) => i.key === 'trial-no-task'));
    if (!hit.length) return;
    sessionStorage.setItem('cc.trialAsked', u.id);
    openDialog(`<h2 class="bad-t">Create the POC task in Salesforce now</h2>
      <p>The trial is running in Salesforce, but the opportunity has no POC task, so the POV is not on record:</p>
      <ul>${hit.map((p) => `<li><a href="#/opp/${encodeURIComponent(p.id)}" data-close>${esc(oppTitle(p))}</a></li>`).join('')}</ul>
      <p class="small muted">Open the opportunity in Salesforce and create its POC task (Subject with POC, assigned to you, with its start and end dates). Kendra sees it at the next Salesforce read.</p>
      <div class="dialog-actions"><button class="btn" data-close>Later</button><a class="btn primary" href="#/todo" data-close>Open my to-do list</a></div>`);
    $('#dialog').querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeDialog()));
  } catch {
    /* no to-do list: nothing to ask */
  }
}

// ——— Where someone works: asked once at sign-in when not given (their supervisor may have set it already) ———
async function askPlace() {
  const u = state.session?.user;
  if (!u || state.session.viewing || u.prefs?.tz) return;
  try {
    if (sessionStorage.getItem('cc.placeAsked') === u.id) return;
    sessionStorage.setItem('cc.placeAsked', u.id);
  } catch {}
  const d = await api('/daily-mail').catch(() => null);
  if (!d) return;
  openDialog(`<form id="placeForm" class="dbody"><h2>Where do you work?</h2>
    <p class="muted">Your daily email comes at your own time, where you are: what to do on your POVs, on top of your day. Your time zone is taken from this computer; change it if it is not right.</p>
    <div class="row" style="gap:12px;flex-wrap:wrap">${placeFields(d.me, d.hour)}</div>
    <div class="dialog-actions"><button type="button" class="btn ghost" data-close>Ask me next time</button><button class="btn primary">Save</button></div></form>`, {
    onOpen: (dlg) => {
      dlg.querySelector('[data-close]').addEventListener('click', () => closeDialog());
      dlg.querySelector('#placeForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target;
        const r = await attempt(() => api('/me', { method: 'PATCH', body: { prefs: { tz: f.tz.value, location: f.location.value, mailHour: f.mailHour.value === '' ? null : Number(f.mailHour.value) } } }), 'Saved');
        if (r?.user) state.session.user = r.user;
        if (r) closeDialog();
      });
    },
  });
}

// ——— A warning before a session ends ———
// Five minutes before, a bar offers to stay signed in (one request renews the session); the sign-in box would
// otherwise only open on the next click, with nothing lost either way.
let warnBar = null;
let lastPeek = 0;
setInterval(() => {
  const exp = Date.parse(state.session?.expiresAt ?? '');
  if (!state.session?.user || !exp) return;
  const left = exp - Date.now();
  if (left > 5 * 60_000 || left <= 0) {
    warnBar?.remove();
    warnBar = null;
    return;
  }
  // Use renews a session: ask (without renewing it) whether it really ends soon before saying so.
  if (!warnBar && Date.now() - lastPeek > 25_000) {
    lastPeek = Date.now();
    fetch('/api/session', { headers: { 'X-Requested-With': 'Kendra', 'X-Peek': '1' } })
      .then((r) => r.json())
      .then((s) => {
        if (s?.expiresAt) state.session.expiresAt = s.expiresAt;
      })
      .catch(() => {});
    return; // shown on the next look if it still ends within five minutes
  }
  if (warnBar) return void (warnBar.querySelector('b').textContent = `${Math.max(1, Math.round(left / 60_000))} min`);
  warnBar = Object.assign(document.createElement('div'), { id: 'sessionWarn', role: 'alert' });
  warnBar.innerHTML = `Your session ends in <b>${Math.max(1, Math.round(left / 60_000))} min</b>. <button class="btn sm primary" type="button">Stay signed in</button>`;
  warnBar.querySelector('button').addEventListener('click', async () => {
    const s = await api('/session').catch(() => null);
    if (s?.expiresAt) state.session.expiresAt = s.expiresAt;
    warnBar?.remove();
    warnBar = null;
  });
  document.body.append(warnBar);
}, 30_000);

// An Admin viewing Kendra as someone else goes back to their own view.
document.addEventListener('click', async (e) => {
  if (!e.target.closest('[data-action="viewas-stop"]')) return;
  try {
    await api('/view-as/stop', { method: 'POST', body: {} });
  } finally {
    location.hash = '#/settings/people';
    location.reload();
  }
});
