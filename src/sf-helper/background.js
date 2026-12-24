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

/** Waits until the tab is off the sign-in and verification pages (or closed), up to 10 minutes; true if it is. */
async function waitForTab(tabId, port) {
  const until = Date.now() + 10 * 60_000;
  let last = '';
  let saidAt = 0;
  while (Date.now() < until) {
    await sleep(2000);
    let tab;
    try {
      tab = await chrome.tabs.get(tabId);
    } catch {
      say(port, 'the Salesforce tab was closed: trying the files');
      return true;
    }
    const url = tab.url || tab.pendingUrl || '';
    const where = url ? new URL(url).pathname : '(a page outside Salesforce, e.g. Okta)';
    if (where !== last || Date.now() - saidAt > 60_000) {
      say(port, `Salesforce tab is on ${where}${tab.status === 'loading' ? ' (loading)' : ''}`);
      last = where;
      saidAt = Date.now();
    }
    if (url && SF_HOST.test(new URL(url).hostname) && !VERIFY.test(url) && tab.status === 'complete') return true;
  }
  return false;
}

let loginTab = null;
async function run(urls, port) {
  const out = [];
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
    if (r.login && i > 0) {
      say(port, `Salesforce asked again for a sign-in or code on file ${i + 1}: stopped, so that it sends no more codes`);
      out.push({ url, ...r, why: 'Salesforce asked again for a sign-in or its code: stopped (see the Salesforce log)' });
      stopRest(i + 1, 'Not asked: the read stopped');
      break;
    }
    if (r.login) {
      // The one code: the tab loads the export, Salesforce shows its sign-in or verification page there (and sends its
      // code), and downloads the file once you are through. Nothing is asked of Salesforce while you are on it.
      port.postMessage({ login: true });
      say(port, 'sign-in or verification code needed: opened the first file in a Salesforce tab (the one code is sent there); the other files wait');
      if (!loginTab) loginTab = await chrome.tabs.create({ url });
      const through = await waitForTab(loginTab.id, port);
      if (loginTab) {
        chrome.tabs.remove(loginTab.id).catch(() => {});
        loginTab = null;
      }
      port.postMessage({ login: false });
      if (!through) {
        say(port, 'no sign-in or code within 10 minutes: the read stopped');
        out.push({ url, ...r, why: 'No sign-in or code within 10 minutes' });
        stopRest(i + 1, 'Not asked: the read stopped');
        break;
      }
      r = await fetchOne(url, { follow: false }).catch((e) => ({ ok: false, why: `The helper could not reach Salesforce: ${String(e.message || e)}` }));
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
