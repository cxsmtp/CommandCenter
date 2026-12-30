// Runs on the Kendra page only: tells it the helper is here and passes its requests to the helper.
// Installed from the Chrome Web Store (Chrome then keeps it up to date by itself), it answers only Kendra's requests for
// the store helper, so a copy loaded from a zip alongside it is never asked too (Salesforce is asked once).
(() => {
  // Once per page: put back into a page that still has a working copy (Chrome's own update tells the helper it was
  // installed), it does nothing, so one press is one read. A copy orphaned by a helper update does not count.
  if (window.__kendraSfAlive?.()) return;
  window.__kendraSfAlive = () => Boolean(chrome.runtime?.id);
  const m = chrome.runtime.getManifest();
  const store = Boolean(m.update_url);
  const root = document.documentElement;
  if (store) root.dataset.kendraSfHelperStore = m.version;
  else root.dataset.kendraSfHelper = m.version;
  const want = store ? 'fetch-store' : 'fetch';
  window.addEventListener('message', (e) => {
    if (e.source !== window || e.data?.kendraSf !== want || !Array.isArray(e.data.urls)) return;
    // A copy left behind by an update (the helper restarted under it) does not answer: the new one does.
    if (!chrome.runtime?.id) return;
    let port;
    try {
      port = chrome.runtime.connect({ name: 'kendra-sf' });
    } catch {
      return;
    }
    port.onMessage.addListener((x) => window.postMessage({ kendraSf: 'reply', id: e.data.id, ...x }, window.location.origin));
    port.postMessage({ urls: e.data.urls, rules: e.data.rules ?? null, quiet: e.data.quiet === true });
  });
})();
