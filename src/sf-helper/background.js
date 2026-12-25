// Kendra Salesforce helper: fetches Salesforce report exports with the Salesforce session already open in this
// browser, for the Kendra page that asks. It fetches nothing else: only report exports (export=1) on Salesforce hosts.
//
// One verification code per read. Salesforce sends its code (SMS, email…) when a page of its verification flow is
// loaded, so the helper never loads one itself:
//   - the first file is checked without following redirects: a redirect means a sign-in or a code is needed;
//   - then only the Salesforce tab the helper opens loads the verification page (the one code), and the helper waits
//     for that tab to leave the sign-in and verification pages, without asking Salesforce anything meanwhile;
//   - the files are then fetched; if Salesforce wants a code again, the read stops there.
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
const VERIFY = /\/_ui\/identity\/verification|\/login|\/secur\/|identity\/verification|\/saml|okta/i;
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
    if (/can.?t send you a verification code|too many verifications|try again later/i.test(t)) return 'limit';
    if (/insufficient privileges|do(?:n.?t| not) have (?:the )?(?:access|permission)|data not available|report (?:was )?not found|can.?t (?:view|access) (?:this|the) report/i.test(t)) return 'denied';
    if (/verification code|verify your identity|enter (the )?code/i.test(t)) return 'code';
    if (/log ?in|sign ?in|password|okta/i.test(t)) return 'signin';
    return 'other';
  } catch {
    return 'unknown';
  }
}

/**
 * Waits until the tab is off the sign-in and verification pages (or closed), up to 10 minutes: 'through', 'limit'
 * (Salesforce will not send a code now: no use waiting) or 'timeout'.
 */
async function waitForTab(tabId, port, url) {
  const until = Date.now() + 10 * 60_000;
  let last = '';
  let saidAt = 0;
  let lastShows = '';
  let peekedFor = '';
  let checkedAt = Date.now();
  while (Date.now() < until) {
    await sleep(2000);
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
    if (tabUrl && SF_HOST.test(new URL(tabUrl).hostname) && !VERIFY.test(tabUrl) && tab.status === 'complete') return { how: 'through' };
    // Once the code is accepted, Salesforce sends the tab the file itself: a download, so the tab stays on the
    // verification page. Every 10 seconds the helper asks for the file quietly (without following a redirect, so no
    // code is sent): when it comes, the sign-in is done.
    if (Date.now() - checkedAt > 10_000) {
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
      await sleep(800);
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
const MAX_CODES = 2;
async function run(urls, port) {
  const out = [];
  let codes = 0;
  const stopRest = (from, why) => {
    for (const rest of urls.slice(from)) out.push({ url: rest, ok: false, why });
  };
  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    if (!allowed(url)) {
      out.push({ url, ok: false, why: 'Not a Salesforce report export' });
      continue;
    }
    port.postMessage({ progress: { done: i, total: urls.length } });
    say(port, `helper ${chrome.runtime.getManifest().version}: fetching ${i + 1}/${urls.length}`);
    // Never following a redirect: a redirect is Salesforce sending to its sign-in or verification page, and loading
    // that page is what sends a code; only the Salesforce tab ever loads it.
    let r = await fetchOne(url, { follow: false }).catch((e) => ({ ok: false, why: `The helper could not reach Salesforce: ${String(e.message || e)}` }));
    say(port, line(i, r));
    // A sign-in or code: Salesforce usually trusts the session for some minutes after one code, so this is rare after
    // the first file. Each one opens the Salesforce tab (where the one code is sent); at most 2 per read.
    if (r.login && codes >= MAX_CODES) {
      say(port, `Salesforce asked for a sign-in or code again on file ${i + 1}, after ${codes} already: stopped, so that it sends no more codes`);
      out.push({ url, ...r, why: 'Salesforce asked again for a sign-in or its code: stopped (see the Salesforce log)' });
      stopRest(i + 1, 'Not asked: the read stopped');
      break;
    }
    if (r.login) {
      codes++;
      port.postMessage({ login: true, file: i + 1, again: codes > 1 });
      say(port, `sign-in or verification code needed on file ${i + 1}${codes > 1 ? ' (again: Salesforce no longer trusted the session)' : ''}: opened it in a Salesforce tab (the one code is sent there); the other files wait`);
      if (!loginTab) loginTab = await chrome.tabs.create({ url });
      const waited = await waitForTab(loginTab.id, port, url);
      const how = waited.how;
      if (loginTab) {
        chrome.tabs.remove(loginTab.id).catch(() => {});
        loginTab = null;
      }
      port.postMessage({ login: false });
      if (how !== 'through') {
        const why = how === 'limit' ? "Salesforce's limit: it cannot send a verification code now (too many in the last hour)" : how === 'denied' ? 'Your Salesforce user cannot open this report: it has to be shared with you (a report folder you can view)' : 'No sign-in or code within 10 minutes';
        say(port, `${why}: the read stopped`);
        out.push({ url, ...r, limit: how === 'limit', denied: how === 'denied', why });
        stopRest(i + 1, 'Not asked: the read stopped');
        break;
      }
      r = waited.r ?? (await fetchOne(url, { follow: false }).catch((e) => ({ ok: false, why: `The helper could not reach Salesforce: ${String(e.message || e)}` })));
      say(port, `after the sign-in: ${line(i, r)}`);
      if (r.login) {
        say(port, 'Salesforce still wants a sign-in or code after the tab: stopped, so that it sends no more codes');
        out.push({ url, ...r });
        stopRest(i + 1, 'Not asked: the read stopped');
        break;
      }
    }
    out.push({ url, ...r });
  }
  port.postMessage({ done: out });
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'kendra-sf') return;
  port.onMessage.addListener((m) => {
    if (Array.isArray(m?.urls)) run(m.urls.slice(0, 200), port);
  });
});
