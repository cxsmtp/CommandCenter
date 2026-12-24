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

async function fetchOne(url) {
  const res = await fetch(url, { credentials: 'include', redirect: 'follow', cache: 'no-store' });
  const text = await res.text();
  const html = /text\/html/i.test(res.headers.get('content-type') || '') || /^\s*</.test(text);
  if (!res.ok) return { ok: false, status: res.status, why: `Salesforce answered ${res.status}` };
  if (html) return { ok: false, login: true, why: 'Not signed in to Salesforce' };
  return { ok: true, text };
}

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
    let r = await fetchOne(url).catch((e) => ({ ok: false, why: String(e.message || e) }));
    if (r.login) {
      // Not signed in, or Salesforce wants its verification code (sent after a few minutes without a read): open
      // the report itself in a tab, where Salesforce asks for the sign-in or the code; try again every 5 seconds for
      // 10 minutes and carry on by itself once Salesforce lets it in. The code is typed into Salesforce, never here.
      port.postMessage({ login: true });
      const u = new URL(url);
      if (!loginTab) loginTab = await chrome.tabs.create({ url: `${u.origin}${u.pathname}` });
      for (let t = 0; t < 120 && r.login; t++) {
        await sleep(5000);
        r = await fetchOne(url).catch((e) => ({ ok: false, why: String(e.message || e) }));
      }
      if (!r.login && loginTab) {
        chrome.tabs.remove(loginTab.id).catch(() => {});
        loginTab = null;
        port.postMessage({ login: false });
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
