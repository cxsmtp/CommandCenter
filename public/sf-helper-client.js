// The Kendra Salesforce helper (the browser extension) as a page talks to it: which one is there, and asking it for
// report files. Used by Get Salesforce data and by a POV's troubleshooting.
/** The helper from the Chrome Web Store is used when it is there, even with an older copy from a zip alongside it. */
export const fromStore = () => Boolean(document.documentElement.dataset.kendraSfHelperStore);
export const helper = () => document.documentElement.dataset.kendraSfHelperStore || document.documentElement.dataset.kendraSfHelper;
/** Versions compared as numbers (1.10.0 is after 1.9.0). */
export const older = (a, b) => {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
};
/** The files of these report addresses, in order: [{ ok, text, why, limit }]; `onMsg` hears each step. */
export const viaHelper = (urls, rules, onMsg = () => {}, { quiet = false } = {}) => new Promise((resolve) => {
  const id = Math.random().toString(36).slice(2);
  const on = (e) => {
    if (e.source !== window || e.data?.kendraSf !== 'reply' || e.data.id !== id) return;
    onMsg(e.data);
    if (e.data.done) {
      window.removeEventListener('message', on);
      resolve(e.data.done);
    }
  };
  window.addEventListener('message', on);
  window.postMessage({ kendraSf: fromStore() ? 'fetch-store' : 'fetch', id, urls, rules: rules ?? null, quiet }, window.location.origin);
});
