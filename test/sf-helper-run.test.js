// The Salesforce helper itself, run against a pretend Chrome and a pretend Salesforce.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../src/sf-helper/background.js', import.meta.url), 'utf8');
const urlOf = (i) => `https://northwind.my.salesforce.com/00O${i}?export=1`;

/** `answer(i, n)`: 'ok' | 'login' | 'fail' for the n-th request (from 1) of file i. */
async function read(count, answer, { quiet = false, rules = null } = {}) {
  const seen = { tabs: 0, most: 0, now: 0, asked: [] };
  const times = {};
  let connect;
  let tabOpen = false;
  const ev = () => ({ addListener() {} });
  const chrome = {
    runtime: { id: 'x', getManifest: () => ({ version: '1.11.0' }), onConnect: { addListener: (f) => (connect = f) }, onUpdateAvailable: ev(), onStartup: ev(), onInstalled: ev(), reload() {} },
    downloads: { onCreated: ev() },
    scripting: { executeScript: async () => [{ result: { title: 'Report', text: '' } }] },
    tabs: { create: async ({ url }) => ((seen.tabs += 1), (tabOpen = true), { id: 1, url }), get: async () => ({ id: 1, url: urlOf(0), status: 'complete' }), remove: async () => (tabOpen = false), query: async () => [] },
  };
  const fetch = async (u, o) => {
    assert.equal(o.redirect, 'manual', 'no request ever follows to the page that sends a code');
    const i = Number(/00O(\d+)/.exec(u)[1]);
    times[i] = (times[i] ?? 0) + 1;
    seen.asked.push(i);
    seen.most = Math.max(seen.most, (seen.now += 1));
    await new Promise((r) => setTimeout(r, 15));
    seen.now -= 1;
    const a = answer(i, times[i], seen);
    if (a === 'login') return { type: 'opaqueredirect' };
    return { type: 'basic', ok: a === 'ok', status: a === 'ok' ? 200 : 503, url: u, redirected: false, headers: { get: () => 'text/csv' }, text: async () => `file ${i}` };
  };
  vm.runInNewContext(src, { chrome, fetch, URL, setTimeout, clearTimeout, console });
  const msgs = [];
  const done = await new Promise((resolve) => {
    let hear;
    connect({ name: 'kendra-sf', onMessage: { addListener: (f) => (hear = f) }, postMessage: (m) => (msgs.push(m), m.done && resolve(m.done)) });
    hear({ urls: Array.from({ length: count }, (_, i) => urlOf(i)), rules: { tabPollMs: 500, peekDelayMs: 0, ...rules }, quiet });
  });
  return { done: JSON.parse(JSON.stringify(done)), seen, msgs, tabOpen };
}
const oks = (d) => d.map((x) => Boolean(x.ok));

test('the first file alone, the others four at a time, each handed over as it comes, all in their place', async () => {
  const r = await read(9, () => 'ok');
  assert.deepEqual(r.done.map((x) => x.text), Array.from({ length: 9 }, (_, i) => `file ${i}`));
  assert.equal(r.seen.most, 4);
  assert.equal(r.msgs.filter((m) => m.file).length, 9);
  assert.equal(r.seen.tabs, 0);
  assert.equal((await read(9, () => 'ok', { rules: { lanes: 1 } })).seen.most, 1, 'Kendra’s rules can turn it down');
});

test('a sign-in on the first file: one tab, one code, then the rest', async () => {
  const r = await read(6, (i, n, s) => (s.tabs ? 'ok' : 'login'));
  assert.deepEqual(oks(r.done), Array(6).fill(true));
  assert.equal(r.seen.tabs, 1);
  assert.equal(r.tabOpen, false);
});

test('a sign-in wanted half way: still one tab, and every file comes; a busy Salesforce is asked once more', async () => {
  const r = await read(8, (i, n, s) => (i >= 3 && !s.tabs ? 'login' : i === 1 && n === 1 ? 'fail' : 'ok'));
  assert.deepEqual(oks(r.done), Array(8).fill(true));
  assert.equal(r.seen.tabs, 1);
});

test('never more than two codes in one read, however many files are left', async () => {
  const r = await read(8, (i, n, s) => (i === 0 ? 'ok' : 'login'));
  assert.ok(r.seen.tabs <= 2);
  assert.equal(oks(r.done).filter(Boolean).length, 1);
  assert.equal(r.done.length, 8);
});

test('a quiet read never opens a tab: it stops and says a sign-in is needed', async () => {
  const a = await read(5, () => 'login', { quiet: true });
  assert.deepEqual([a.seen.tabs, a.seen.asked.length, a.done[0].login], [0, 1, true]);
  const b = await read(5, (i) => (i < 2 ? 'ok' : 'login'), { quiet: true });
  assert.equal(b.seen.tabs, 0);
  assert.deepEqual(oks(b.done).slice(0, 2), [true, true]);
});
