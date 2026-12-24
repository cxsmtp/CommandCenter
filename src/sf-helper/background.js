// Kendra Salesforce helper: fetches Salesforce report exports with the Salesforce session already open in this
// browser, for the Kendra page that asks. It fetches nothing else: only report exports (export=1) on Salesforce hosts.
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
/** Resolves when the given tab finishes loading a new page or is closed, or after a minute. */
const tabMovedOrMinute = (tabId) => new Promise((resolve) => {
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    chrome.tabs.onUpdated.removeListener(onUpd);
    chrome.tabs.onRemoved.removeListener(onRem);
    clearTimeout(t);
    setTimeout(resolve, 1500);
  };
  const onUpd = (id, info) => id === tabId && info.status === 'complete' && end();
  const onRem = (id) => id === tabId && end();
  chrome.tabs.onUpdated.addListener(onUpd);
  chrome.tabs.onRemoved.addListener(onRem);
  const t = setTimeout(end, 60_000);
});

// What Salesforce answered, for Kendra's log: status, type, size, where it ended up and a page's title. Never the
// session or the cookies.
async function fetchOne(url) {
  const t0 = Date.now();
  const res = await fetch(url, { credentials: 'include', redirect: 'follow', cache: 'no-store' });
  const text = await res.text();
  const type = res.headers.get('content-type') || '';
  const html = /text\/html/i.test(type) || /^\s*</.test(text);
  const info = { status: res.status, type: type.split(';')[0], bytes: text.length, ms: Date.now() - t0, landed: res.url.split('?')[0], redirected: res.redirected };
  if (html) info.title = (text.match(/<title[^>]*>([^<]{0,160})/i)?.[1] || '').trim();
  if (!res.ok) return { ok: false, ...info, why: `Salesforce answered ${res.status}` };
  if (html) return { ok: false, login: true, ...info, why: 'Salesforce sent a page, not the file: a sign-in or its verification code is needed' };
  return { ok: true, ...info, rows: Math.max(0, text.split('\n').filter((l) => l.trim()).length - 1), text };
}
const say = (port, text) => port.postMessage({ log: text });

let loginTab = null;
async function run(urls, port) {
  const out = [];
  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    if (!allowed(url)) {
      out.push({ url, ok: false, why: 'Not a Salesforce report export' });
      continue;
    }
    port.postMessage({ progress: { done: i, total: urls.length } });
    say(port, `helper ${chrome.runtime.getManifest().version}: fetching ${i + 1}/${urls.length}`);
    let r = await fetchOne(url).catch((e) => ({ ok: false, why: `The helper could not reach Salesforce: ${String(e.message || e)}` }));
    say(port, `answer ${i + 1}: ${r.ok ? 'file' : 'no file'} · status ${r.status ?? '—'} · ${r.type || '—'} · ${r.bytes ?? 0} bytes · ${r.ms ?? '?'} ms${r.redirected ? ` · redirected to ${r.landed}` : ''}${r.title ? ` · page "${r.title}"` : ''}${r.why ? ` · ${r.why}` : ''}`);
    // One sign-in or verification code for the whole read: only the first file may wait for it. The rest are fetched
    // after Salesforce let the first one in, with the same session; if Salesforce asks again, the read stops there
    // rather than set off another code.
    if (r.login && i > 0) {
      say(port, `Salesforce asked again for a sign-in or code on file ${i + 1}: stopped, so that it sends no more codes`);
      out.push({ url, ...r, why: 'Salesforce asked again for a sign-in or its code: stopped (see the Salesforce log)' });
      for (const rest of urls.slice(i + 1)) out.push({ url: rest, ok: false, why: 'Not asked: the read stopped' });
      break;
    }
    if (r.login) {
      // Not signed in, or Salesforce wants its verification code: Salesforce asks for the code when a report is
      // exported (not when it is opened), so the tab opens the export itself; there Salesforce asks for the sign-in or
      // the code (typed into Salesforce, never here), and then downloads that file.
      port.postMessage({ login: true });
      say(port, 'sign-in or verification code needed for the first file: opened it in a Salesforce tab; the other files wait');
      if (!loginTab) loginTab = await chrome.tabs.create({ url });
      // Asking again while the code is being entered can make Salesforce send another code (and, after a few, make
      // you wait): try again only when the Salesforce tab has moved on (the code accepted) or closed, and otherwise
      // once a minute, for 10 minutes.
      const until = Date.now() + 10 * 60_000;
      while (r.login && Date.now() < until) {
        await tabMovedOrMinute(loginTab?.id);
        r = await fetchOne(url).catch((e) => ({ ok: false, why: String(e.message || e) }));
        say(port, r.login ? 'still waiting for the sign-in or the code in the Salesforce tab' : 'Salesforce let us in');
      }
      if (loginTab) {
        chrome.tabs.remove(loginTab.id).catch(() => {});
        loginTab = null;
      }
      port.postMessage({ login: false });
      if (r.login) {
        say(port, 'no sign-in or code within 10 minutes: the read stopped');
        out.push({ url, ...r, why: 'No sign-in or code within 10 minutes' });
        for (const rest of urls.slice(i + 1)) out.push({ url: rest, ok: false, why: 'Not asked: the read stopped' });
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
