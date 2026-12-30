// Kendra Salesforce helper: fetches Salesforce report exports with the Salesforce session already open in this
// browser, for the Kendra page that asks. It fetches nothing else: only report exports (export=1) on Salesforce hosts.
//
// One verification code per read. Salesforce sends its code (SMS, email…) when a page of its verification flow is
// loaded, so the helper never loads one itself:
//   - the first file is checked without following redirects: a redirect means a sign-in or a code is needed;
//   - then only the Salesforce tab the helper opens loads the verification page (the one code), and the helper waits
//     for that tab to leave the sign-in and verification pages, without asking Salesforce anything meanwhile;
//   - the files are then fetched; if Salesforce wants a code again, the read stops there.
// How pages are recognised and how long it waits come from Kendra with each read (the rules): no new zip for those.
const SF_HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.(my\.salesforce\.com|lightning\.force\.com)$/;
const allowed = (u) => {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && SF_HOST.test(x.hostname) && x.searchParams.get('export') === '1';
  } catch {
    return false;
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The rules: how each Salesforce page is recognised and how long to wait. Kendra sends its own with every read (so a fix
// reaches this helper without a new zip); these are used for whatever Kendra does not send or sends wrong. Data only:
// patterns are compiled here, numbers kept within bounds, and what may be fetched (above) is never a rule.
const DEFAULT_RULES = {
  version: 0,
  verify: '/_ui/identity/verification|/login|/secur/|identity/verification|/saml|okta',
  pages: [
    ['limit', 'can.?t send you a verification code|too many verifications|try again later'],
    ['denied', 'insufficient privileges|do(?:n.?t| not) have (?:the )?(?:access|permission)|data not available|report (?:was )?not found|can.?t (?:view|access) (?:this|the) report'],
    ['code', 'verification code|verify your identity|enter (the )?code'],
    ['signin', 'log ?in|sign ?in|password|okta'],
  ],
  maxCodes: 2,
  waitMinutes: 10,
  tabPollMs: 2000,
  quietPollSeconds: 10,
  peekDelayMs: 800,
  lanes: 4,
};
const STATES = ['limit', 'denied', 'code', 'signin'];
const pattern = (src, fallback) => {
  try {
    if (typeof src === 'string' && src.length > 0 && src.length <= 1000) return new RegExp(src, 'i');
  } catch {}
  return new RegExp(fallback, 'i');
};
const within = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
function compileRules(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const D = DEFAULT_RULES;
  const pages = (Array.isArray(r.pages) ? r.pages : D.pages)
    .filter((p) => Array.isArray(p) && STATES.includes(p[0]))
    .slice(0, 12)
    .map(([state, src]) => [state, pattern(src, D.pages.find(([s]) => s === state)[1])]);
  return {
    version: Number.isFinite(Number(r.version)) ? Number(r.version) : 0,
    verify: pattern(r.verify, D.verify),
    pages: pages.length ? pages : D.pages.map(([s, src]) => [s, new RegExp(src, 'i')]),
    maxCodes: within(r.maxCodes, 1, 3, D.maxCodes),
    waitMs: within(r.waitMinutes, 1, 30, D.waitMinutes) * 60_000,
    tabPollMs: within(r.tabPollMs, 500, 10_000, D.tabPollMs),
    quietPollMs: within(r.quietPollSeconds, 5, 120, D.quietPollSeconds) * 1000,
    peekDelayMs: within(r.peekDelayMs, 0, 5000, D.peekDelayMs),
    lanes: Math.trunc(within(r.lanes, 1, 6, D.lanes)),
  };
}
let RULES = compileRules(DEFAULT_RULES);
const say = (port, text) => port.postMessage({ log: text });

// What Salesforce answered, for Kendra's log: status, type, size, where it ended up and a page's title. Never the
// session or the cookies.
async function fetchOne(url, { follow = true } = {}) {
  const t0 = Date.now();
  const res = await fetch(url, { credentials: 'include', redirect: follow ? 'follow' : 'manual', cache: 'no-store' });
  if (res.type === 'opaqueredirect') return { ok: false, login: true, redirect: true, status: 'redirect', ms: Date.now() - t0, why: 'Salesforce redirects the export: a sign-in or its verification code is needed' };
  const text = await res.text();
  const type = res.headers.get('content-type') || '';
  const html = /text\/html/i.test(type) || /^\s*</.test(text);
  const info = { status: res.status, type: type.split(';')[0], bytes: text.length, ms: Date.now() - t0, landed: res.url.split('?')[0], redirected: res.redirected };
  if (html) info.title = (text.match(/<title[^>]*>([^<]{0,160})/i)?.[1] || '').trim();
  if (!res.ok) return { ok: false, ...info, why: `Salesforce answered ${res.status}` };
  if (html) return { ok: false, login: true, ...info, why: 'Salesforce sent a page, not the file: a sign-in or its verification code is needed' };
  return { ok: true, ...info, rows: Math.max(0, text.split('\n').filter((l) => l.trim()).length - 1), text };
}
const line = (i, r) => `answer ${i + 1}: ${r.ok ? 'file' : 'no file'} · status ${r.status ?? '—'} · ${r.type || '—'} · ${r.bytes ?? 0} bytes · ${r.ms ?? '?'} ms${r.redirected ? ` · redirected to ${r.landed}` : ''}${r.title ? ` · page "${r.title}"` : ''}${r.rows !== undefined ? ` · ${r.rows} rows` : ''}${r.why ? ` · ${r.why}` : ''}`;

/** What the Salesforce tab shows, read from the page already there (nothing is loaded or asked of Salesforce). */
async function peek(tabId) {
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId }, func: () => ({ title: document.title, text: (document.body?.innerText || '').slice(0, 3000) }) });
    const t = `${res?.result?.title ?? ''} ${res?.result?.text ?? ''}`;
    return RULES.pages.find(([, re]) => re.test(t))?.[0] ?? 'other';
  } catch {
    return 'unknown';
  }
}

/**
 * Waits until the tab is off the sign-in and verification pages (or closed), up to 10 minutes: 'through', 'limit'
 * (Salesforce will not send a code now: no use waiting) or 'timeout'.
 */
async function waitForTab(tabId, port, url) {
  const until = Date.now() + RULES.waitMs;
  let last = '';
  let saidAt = 0;
  let lastShows = '';
  let peekedFor = '';
  let checkedAt = Date.now();
  while (Date.now() < until) {
    await sleep(RULES.tabPollMs);
    let tab;
    try {
      tab = await chrome.tabs.get(tabId);
    } catch {
      say(port, 'the Salesforce tab was closed: trying the files');
      return { how: 'through' };
    }
    const tabUrl = tab.url || tab.pendingUrl || '';
    const where = tabUrl ? new URL(tabUrl).pathname : '(a page outside Salesforce, e.g. Okta)';
    if (where !== last || Date.now() - saidAt > 60_000) {
      say(port, `Salesforce tab is on ${where}${tab.status === 'loading' ? ' (loading)' : ''}`);
      last = where;
      saidAt = Date.now();
    }
    if (tabUrl && SF_HOST.test(new URL(tabUrl).hostname) && !RULES.verify.test(tabUrl) && tab.status === 'complete') return { how: 'through' };
    // Once the code is accepted, Salesforce sends the tab the file itself: a download, so the tab stays on the
    // verification page. Every 10 seconds the helper asks for the file quietly (without following a redirect, so no
    // code is sent): when it comes, the sign-in is done.
    if (Date.now() - checkedAt > RULES.quietPollMs) {
      checkedAt = Date.now();
      const r = await fetchOne(url, { follow: false }).catch(() => null);
      if (r?.ok) {
        say(port, 'Salesforce let us in (the file came while the tab stayed on its page)');
        return { how: 'through', r };
      }
    }
    // What the tab shows is read once per page it loads (not over and over: reading a page is not free).
    const key = `${tabUrl}|${tab.status}`;
    if (tab.status === 'complete' && key !== peekedFor) {
      peekedFor = key;
      await sleep(RULES.peekDelayMs);
      const shows = await peek(tabId);
      if (shows !== lastShows) {
        port.postMessage({ tabState: shows });
        if (shows !== 'unknown') say(port, `the Salesforce tab shows: ${{ limit: "Salesforce's limit: it cannot send a code now (too many in the last hour)", code: 'the verification code is asked', signin: 'the sign-in', denied: 'no access: your Salesforce user cannot open this report', other: 'another page' }[shows]}`);
        lastShows = shows;
      }
      if (shows === 'limit') return { how: 'limit' };
      if (shows === 'denied') return { how: 'denied' };
    }
  }
  return { how: 'timeout' };
}

// The file the Salesforce tab downloads once the code is accepted is the same report the helper fetches: it is
// cancelled and taken off the downloads list, so no copy of the report is left in the Downloads folder.
chrome.downloads?.onCreated.addListener((item) => {
  if (!loginTab) return;
  const u = item.finalUrl || item.url || '';
  if (allowed(u) || (item.tabId !== undefined && item.tabId === loginTab?.id)) {
    chrome.downloads.cancel(item.id).catch(() => {});
    chrome.downloads.erase({ id: item.id }).catch(() => {});
  }
});

let loginTab = null;
/**
 * The files of one read. The first alone (it tells whether Salesforce wants a sign-in or a code); then the others side by
 * side, never following a redirect, so none of them can send a code; then, one at a time, whichever did not come.
 * Each file is handed over as it comes. `quiet`: a read nobody pressed: it stops where a sign-in or a code is needed.
 */
async function run(urls, port, quiet = false) {
  const out = [];
  let codes = 0;
  let stopped = false;
  const give = (i, r) => {
    out[i] = { url: urls[i], ...r };
    port.postMessage({ file: { i, ...out[i] } });
    port.postMessage({ progress: { done: out.filter(Boolean).length, total: urls.length } });
  };
  // Never following a redirect: a redirect is Salesforce sending to its sign-in or verification page, and loading
  // that page is what sends a code; only the Salesforce tab ever loads it.
  const get = (i) => fetchOne(urls[i], { follow: false }).catch((e) => ({ ok: false, why: `The helper could not reach Salesforce: ${String(e.message || e)}` }));
  const ask = async (i) => {
    say(port, `helper ${chrome.runtime.getManifest().version}: fetching ${i + 1}/${urls.length}`);
    const r = await get(i);
    say(port, line(i, r));
    return r;
  };
  /** One file, with the Salesforce tab when a sign-in or a code is needed. */
  const careful = async (i, r) => {
    if (!r.login) return give(i, r);
    if (quiet) {
      say(port, 'a sign-in or code is needed: this read was not pressed by anyone, so it stopped');
      stopped = true;
      return give(i, { ...r, why: 'Salesforce wants a sign-in or its code: press Read' });
    }
    // Salesforce usually trusts the session for some minutes after one code, so this is rare after the first file. Each
    // one opens the Salesforce tab (where the one code is sent); at most 2 per read.
    if (codes >= RULES.maxCodes) {
      say(port, `Salesforce asked for a sign-in or code again on file ${i + 1}, after ${codes} already: stopped, so that it sends no more codes`);
      stopped = true;
      return give(i, { ...r, why: 'Salesforce asked again for a sign-in or its code: stopped (see the Salesforce log)' });
    }
    codes++;
    port.postMessage({ login: true, file: i + 1, again: codes > 1 });
    say(port, `sign-in or verification code needed on file ${i + 1}${codes > 1 ? ' (again: Salesforce no longer trusted the session)' : ''}: opened it in a Salesforce tab (the one code is sent there); the other files wait`);
    if (!loginTab) loginTab = await chrome.tabs.create({ url: urls[i] });
    const waited = await waitForTab(loginTab.id, port, urls[i]);
    const how = waited.how;
    if (loginTab) {
      chrome.tabs.remove(loginTab.id).catch(() => {});
      loginTab = null;
    }
    port.postMessage({ login: false });
    if (how !== 'through') {
      const why = how === 'limit' ? "Salesforce's limit: it cannot send a verification code now (too many in the last hour)" : how === 'denied' ? 'Your Salesforce user cannot open this report: it has to be shared with you (a report folder you can view)' : `No sign-in or code within ${Math.round(RULES.waitMs / 60_000)} minutes`;
      say(port, `${why}: the read stopped`);
      stopped = true;
      return give(i, { ...r, limit: how === 'limit', denied: how === 'denied', why });
    }
    const again = waited.r ?? (await get(i));
    say(port, `after the sign-in: ${line(i, again)}`);
    if (again.login) {
      say(port, 'Salesforce still wants a sign-in or code after the tab: stopped, so that it sends no more codes');
      stopped = true;
    }
    return give(i, again);
  };
  port.postMessage({ progress: { done: 0, total: urls.length } });
  const todo = [];
  urls.forEach((u, i) => (allowed(u) ? todo.push(i) : give(i, { ok: false, why: 'Not a Salesforce report export' })));
  if (todo.length) {
    const first = todo.shift();
    await careful(first, await ask(first));
  }
  // Side by side. A sign-in wanted meanwhile, or a file that did not come, is left for the end.
  const later = new Map();
  const queue = stopped ? [] : todo.slice();
  let signin = false;
  await Promise.all(Array.from({ length: Math.min(RULES.lanes, queue.length) }, async () => {
    while (queue.length && !signin) {
      const i = queue.shift();
      const r = await ask(i);
      if (r.ok) give(i, r);
      else later.set(i, r);
      if (r.login) signin = true;
    }
  }));
  for (const i of todo) {
    if (out[i]) continue;
    if (stopped) {
      give(i, { ok: false, why: 'Not asked: the read stopped' });
      continue;
    }
    // A sign-in may have been given since for another file: asked once more before a tab is opened for it.
    await careful(i, later.get(i)?.login && !codes ? later.get(i) : await ask(i));
  }
  port.postMessage({ done: out });
}

// ——— Updates (from the Chrome Web Store): never a browser restart. Each read asks Chrome to look for a new version;
// one found is taken at once when no read is running, or as soon as the read ends. The helper then puts itself back
// into the Kendra tabs already open, so nobody reloads anything. ———
let reading = 0;
let updateWaiting = false;
const takeUpdate = () => {
  if (updateWaiting && reading === 0) chrome.runtime.reload();
};
chrome.runtime.onUpdateAvailable?.addListener(() => {
  updateWaiting = true;
  takeUpdate();
});
const lookForUpdate = () => {
  try {
    chrome.runtime.requestUpdateCheck?.().catch?.(() => {});
  } catch {}
};
chrome.runtime.onStartup?.addListener(lookForUpdate);
chrome.runtime.onInstalled?.addListener(async () => {
  const matches = chrome.runtime.getManifest().content_scripts?.[0]?.matches ?? [];
  try {
    for (const tab of await chrome.tabs.query({ url: matches })) chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] }).catch(() => {});
  } catch {}
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'kendra-sf') return;
  port.onMessage.addListener((m) => {
    if (!Array.isArray(m?.urls)) return;
    lookForUpdate();
    RULES = compileRules(m.rules ?? DEFAULT_RULES);
    say(port, `helper ${chrome.runtime.getManifest().version} · rules ${m.rules ? `v${RULES.version} from Kendra` : 'built in'}`);
    reading++;
    run(m.urls.slice(0, 200), port, m.quiet === true).finally(() => {
      reading = Math.max(0, reading - 1);
      setTimeout(takeUpdate, 1000);
    });
  });
});
