// Every section's title has its "?" words (public/help.js): a new section without them fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HELP, TAB_HELP, helpFor } from '../public/help.js';

const dir = new URL('../public/views/', import.meta.url);
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js') && f !== 'show.js').map((f) => [f, fs.readFileSync(new URL(f, dir), 'utf8')]);

test('every section title in the app is explained by its “?”', () => {
  const missing = [];
  let seen = 0;
  for (const [f, src] of files)
    for (const m of src.matchAll(/(?:class="(?:head|st-ph)[^"]*"[^>]*><h[23][^>]*>|<summary><h3>|class="sec-title"[^>]*>)([^<$]+)/g)) {
      const title = m[1].replaceAll('&amp;', '&').trim();
      if (!title) continue;
      seen += 1;
      if (!helpFor(title)) missing.push(`${f}: ${title}`);
    }
  assert.ok(seen > 60, `${seen} titles found`);
  assert.deepEqual(missing, []);
});

test('the words are short and plain, and a title with a name or a number after it is still found', () => {
  for (const [k, v] of [...Object.entries(HELP), ...Object.values(TAB_HELP)]) assert.ok(v.length > 15 && v.length < 260, `${k}: ${v.length}`);
  assert.equal(helpFor('Tenant · northwind'), HELP.Tenant);
  assert.equal(helpFor('Backups (12)'), HELP.Backups);
  assert.equal(helpFor('Tenants of others'), '');
  const src = files.find(([f]) => f === 'opportunity.js')[1];
  const tabs = [...src.slice(src.indexOf('const TABS'), src.indexOf('];', src.indexOf('const TABS'))).matchAll(/\['(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual(tabs.filter((t) => !TAB_HELP[t]), []);
});
