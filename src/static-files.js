// The page's own files (public/), sent once per version.
//
// Everything a page loads is asked for under /a/<id>/, where <id> is worked out from the files themselves: the browser
// keeps each one for good and asks for nothing again until a version changes them. index.html (never kept) names the
// current id, one stylesheet in place of four, and every module the page needs, so they load side by side instead of
// each being discovered by the one before it. The plain addresses (/app.js) still work.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const TEXT = /\.(html|js|css|svg|json)$/;
const FOREVER = 'public, max-age=31536000, immutable';
const ASSET = /^\/a\/([\w-]+)(\/.*)$/;
const br = (raw) => brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });

/** The modules a module imports at once (not import() ones), as addresses from public/. */
export function importsOf(text, from) {
  return [...text.matchAll(/^(?:import|export)\s[^;'"]*?['"](\.{1,2}\/[^'"]+\.js)['"]/gm)].map((m) => path.posix.join(path.posix.dirname(from), m[1]));
}

export function createStatic(dir, types) {
  const cache = new Map();

  /** A file, read again only when it changed; null when there is none. */
  function get(rel) {
    const target = path.normalize(path.join(dir, rel));
    if (target !== dir && !target.startsWith(dir + path.sep)) return null;
    let st;
    try {
      st = fs.statSync(target);
    } catch {
      return null;
    }
    if (!st.isFile()) return null;
    const had = cache.get(target);
    if (had && had.mtime === st.mtimeMs && had.size === st.size) return had;
    const hit = made(fs.readFileSync(target), path.extname(target));
    hit.mtime = st.mtimeMs;
    hit.size = st.size;
    cache.set(target, hit);
    return hit;
  }
  const made = (raw, ext) => ({ raw, ext, text: TEXT.test(ext) && raw.length > 1024, etag: `"${createHash('sha256').update(raw).digest('base64url').slice(0, 20)}"` });

  /** Every script and stylesheet, and an id that changes when any of them does. Looked at again at most once a second. */
  let known = { at: 0, id: '', files: [] };
  function current() {
    if (Date.now() - known.at < 1000) return known;
    const files = [];
    const walk = (d) => {
      for (const e of fs.readdirSync(path.join(dir, d), { withFileTypes: true })) {
        const rel = `${d}/${e.name}`;
        if (e.isDirectory()) walk(rel);
        else if (/\.(js|css)$/.test(e.name)) files.push(rel);
      }
    };
    walk('');
    files.sort();
    const h = createHash('sha256');
    for (const f of files) h.update(f).update(get(f)?.etag ?? '');
    known = { at: Date.now(), id: h.digest('base64url').slice(0, 12), files };
    return known;
  }

  function modulesOf(entry) {
    const seen = new Set();
    const walk = (f) => {
      const hit = seen.has(f) ? null : get(f);
      if (!hit) return;
      seen.add(f);
      for (const x of importsOf(hit.raw.toString('utf8'), f)) walk(x);
    };
    walk(entry);
    seen.delete(entry);
    return [...seen];
  }

  /** The page with its files named by version: one stylesheet, and its modules asked for at once. */
  function page(rel) {
    const plain = get(rel);
    if (!plain) return null;
    const { id } = current();
    const key = `${rel}|${id}|${plain.etag}`;
    const had = cache.get(rel);
    if (had?.key === key) return had;
    let text = plain.raw.toString('utf8');
    const sheets = [];
    text = text.replace(/[ \t]*<link rel="stylesheet" href="(\/[^"]+\.css)">\n?/g, (_, href) => (sheets.push(href), sheets.length === 1 ? '<!--sheet-->' : ''));
    const entry = text.match(/<script type="module" src="(\/[^"]+\.js)">/)?.[1];
    text = text
      .replace('<!--sheet-->', `  <link rel="stylesheet" href="/a/${id}/all.css?${sheets.map((s) => s.slice(1, -4)).join('+')}">\n`)
      .replace(/(<script[^>]* src=")(\/[^"]+\.js")/g, `$1/a/${id}$2`)
      .replace('</head>', `${entry ? modulesOf(entry).map((m) => `  <link rel="modulepreload" href="/a/${id}${m}">\n`).join('') : ''}</head>`);
    const hit = Object.assign(made(Buffer.from(text), '.html'), { key });
    cache.set(rel, hit);
    return hit;
  }

  /** The stylesheets one after the other, as one file. */
  function sheet(query, id) {
    const names = query.split('+').filter((n) => /^[\w/-]+$/.test(n)).slice(0, 12);
    const key = `sheet|${id}|${names.join('+')}`;
    if (!cache.has(key)) {
      const parts = names.map((n) => get(`/${n}.css`));
      if (!parts.length || parts.some((p) => !p)) return null;
      for (const k of cache.keys()) if (k.startsWith('sheet|') && !k.startsWith(`sheet|${id}|`)) cache.delete(k);
      cache.set(key, made(Buffer.concat(parts.flatMap((p) => [p.raw, Buffer.from('\n')])), '.css'));
    }
    return cache.get(key);
  }

  /** Answers a GET for a page or one of its files; `none()` when there is no such file. */
  return function serve(req, res, url, none) {
    let at;
    try {
      at = decodeURIComponent(url.pathname);
    } catch {
      return none();
    }
    const asset = at.match(ASSET);
    const { id } = current();
    let hit;
    if (asset) hit = asset[2] === '/all.css' ? sheet(url.search.slice(1), id) : get(asset[2]);
    else if (at === '/' || !path.extname(at)) hit = page('/index.html');
    else hit = at.endsWith('.html') ? page(at) : get(at);
    if (!hit) return none();
    // Kept for good only under the id it belongs to: an older page asking after an update gets the file of today, unkept.
    const keep = asset ? (asset[1] === id ? FOREVER : 'no-cache') : hit.ext === '.woff2' ? 'public, max-age=2592000' : 'no-cache';
    const headers = {
      'Content-Type': types[hit.ext] ?? 'application/octet-stream',
      'Cache-Control': keep,
      ETag: hit.etag,
      Vary: 'Accept-Encoding',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
    };
    if (req.headers['if-none-match'] === hit.etag) return void res.writeHead(304, headers).end();
    const accepts = String(req.headers['accept-encoding'] ?? '');
    // Compressed once, when first asked for.
    const how = !hit.text ? '' : /\bbr\b/.test(accepts) ? 'br' : /\bgzip\b/.test(accepts) ? 'gzip' : '';
    const body = how === 'br' ? (hit.br ??= br(hit.raw)) : how === 'gzip' ? (hit.gz ??= gzipSync(hit.raw, { level: 6 })) : hit.raw;
    res.writeHead(200, { ...headers, 'Content-Length': body.length, ...(how ? { 'Content-Encoding': how } : {}) });
    return void res.end(req.method === 'HEAD' ? undefined : body);
  };
}
