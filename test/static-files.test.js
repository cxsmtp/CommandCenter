// The page's own files: kept for good under their version, never under an older one (src/static-files.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { createStatic, importsOf } from '../src/static-files.js';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const PUBLIC = path.resolve(import.meta.dirname, '../public');

async function site(t, dir) {
  const serve = createStatic(dir, TYPES);
  const server = http.createServer((req, res) => serve(req, res, new URL(req.url, 'http://x'), () => res.writeHead(404).end()));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  // node:http sends the address exactly as written, and does not unpack the answer.
  return (at, headers = {}) =>
    new Promise((resolve, reject) =>
      http.get({ port: server.address().port, host: '127.0.0.1', path: at, headers }, (res) => {
        const parts = [];
        res.on('data', (d) => parts.push(d)).on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
      }).on('error', reject));
}
function small(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'static-'));
  const dir = path.join(root, 'public');
  fs.mkdirSync(path.join(dir, 'views'), { recursive: true });
  const put = (f, s) => fs.writeFileSync(path.join(dir, f), s);
  fs.writeFileSync(path.join(root, 'secret.js'), 'secret');
  put('index.html', '<html><head>\n<link rel="stylesheet" href="/one.css">\n<link rel="stylesheet" href="/two.css">\n<script type="module" src="/app.js"></script>\n</head></html>');
  put('one.css', 'a{}');
  put('two.css', 'b{}');
  put('app.js', "import { x } from './views/x.js';\nawait import('./views/later.js');\n");
  put('views/x.js', `export const x = 1;\n// ${'x'.repeat(2000)}`);
  put('views/later.js', 'export {};');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return { dir, put };
}
const idOf = (html) => html.match(/\/a\/([\w-]+)\/app\.js/)[1];

test('the page names one stylesheet, its version and the modules it needs at once', async (t) => {
  const { dir } = small(t);
  const get = await site(t, dir);
  const r = await get('/');
  const html = r.body.toString();
  const id = idOf(html);
  assert.equal(r.headers['cache-control'], 'no-cache');
  assert.equal(html.match(/rel="stylesheet"/g).length, 1);
  assert.match(html, new RegExp(`/a/${id}/all\\.css\\?one\\+two`));
  assert.match(html, new RegExp(`modulepreload" href="/a/${id}/views/x\\.js`));
  assert.ok(!html.includes('later.js'), 'a module asked for later is not loaded at once');
  const css = await get(`/a/${id}/all.css?one+two`);
  assert.equal(css.body.toString(), 'a{}\nb{}\n');
  assert.match(css.headers['cache-control'], /immutable/);
});

test('an update changes the id; a page of the older version gets today’s file, not kept', async (t) => {
  const { dir, put } = small(t);
  const get = await site(t, dir);
  const old = idOf((await get('/')).body.toString());
  assert.match((await get(`/a/${old}/app.js`)).headers['cache-control'], /immutable/);
  put('views/later.js', 'export const v = 22;');
  await new Promise((r) => setTimeout(r, 1100));
  assert.notEqual(idOf((await get('/')).body.toString()), old);
  const late = await get(`/a/${old}/views/later.js`);
  assert.equal(late.status, 200);
  assert.equal(late.headers['cache-control'], 'no-cache');
  assert.match(late.body.toString(), /22/);
});

test('files are sent compressed when asked, answered 304 when unchanged, and only from public/', async (t) => {
  const { dir } = small(t);
  const get = await site(t, dir);
  const plain = await get('/views/x.js');
  assert.equal(plain.headers['content-encoding'], undefined);
  assert.equal(brotliDecompressSync((await get('/views/x.js', { 'Accept-Encoding': 'gzip, br' })).body).toString(), plain.body.toString());
  assert.equal(gunzipSync((await get('/views/x.js', { 'Accept-Encoding': 'gzip' })).body).toString(), plain.body.toString());
  assert.equal((await get('/views/x.js', { 'If-None-Match': plain.headers.etag })).status, 304);
  assert.match(plain.headers['content-security-policy'], /default-src 'self'/);
  for (const at of ['/%2e%2e%2fsecret.js', '/a/x/%2e%2e%2f%2e%2e%2fsecret.js', '/a/x/..%2fsecret.js', '/a/x/all.css?../secret', '/a/x/all.css?none', '/a/x/all.css', '/%E0%A4%A.js', '/none.js']) assert.equal((await get(at)).status, 404, at);
});

test('every module the real page imports exists and is preloaded', async (t) => {
  const get = await site(t, PUBLIC);
  for (const page of ['/', '/show.html']) {
    const html = (await get(page)).body.toString();
    for (const [, at] of html.matchAll(/(?:href|src)="(\/a\/[^"]+)"/g)) assert.equal((await get(at)).status, 200, at);
  }
  const app = fs.readFileSync(path.join(PUBLIC, 'app.js'), 'utf8');
  assert.ok(importsOf(app, '/app.js').includes('/core.js'));
});

/** Contrast of the words' colours on the page and on panels, in every look, light and dark. */
test('muted, green, amber, red and link text can be read in every look', () => {
  const css = ['styles', 'luxe', 'orbit'].map((f) => fs.readFileSync(path.join(PUBLIC, `${f}.css`), 'utf8')).join('\n');
  const blocks = [...css.matchAll(/:root((?:\[[^\]]+\])*)(?:,[^{]*)? \{([^}]*)\}/g)].map((m) => ({ when: [...m[1].matchAll(/data-(look|theme)="(\w+)"/g)].map((x) => [x[1], x[2]]), vars: Object.fromEntries([...m[2].matchAll(/--([\w-]+): (#[0-9a-fA-F]{3,6})\b/g)].map((x) => [x[1], x[2]])) }));
  const lum = (c) => {
    const h = c.length === 4 ? c.replace(/[0-9a-f]/gi, '$&$&') : c;
    const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const looks = new Set(blocks.flatMap((b) => b.when.filter(([k]) => k === 'look').map(([, v]) => v)));
  assert.ok(looks.size >= 12, [...looks].join());
  const faint = [];
  for (const look of [...looks, 'command']) for (const theme of ['light', 'dark']) {
    const at = { look, theme };
    const v = Object.assign({}, ...blocks.filter((b) => b.when.every(([k, x]) => at[k] === x)).sort((a, b) => a.when.length - b.when.length).map((b) => b.vars));
    for (const k of ['ink', 'muted', 'ok', 'warn', 'bad', 'accent']) for (const on of ['bg', 'panel']) if (ratio(v[k], v[on]) < 4.45) faint.push(`${look} ${theme}: ${k} on ${on} ${ratio(v[k], v[on]).toFixed(2)}`);
    if (ratio(v['accent-ink'], v.accent) < 4.45) faint.push(`${look} ${theme}: button ${ratio(v['accent-ink'], v.accent).toFixed(2)}`);
  }
  assert.deepEqual(faint, []);
});
