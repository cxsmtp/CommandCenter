// Runs on the Kendra page only: tells it the helper is here and passes its requests to the helper.
document.documentElement.dataset.kendraSfHelper = chrome.runtime.getManifest().version;
window.addEventListener('message', (e) => {
  if (e.source !== window || e.data?.kendraSf !== 'fetch' || !Array.isArray(e.data.urls)) return;
  const port = chrome.runtime.connect({ name: 'kendra-sf' });
  port.onMessage.addListener((m) => window.postMessage({ kendraSf: 'reply', id: e.data.id, ...m }, window.location.origin));
  port.postMessage({ urls: e.data.urls, rules: e.data.rules ?? null });
});
