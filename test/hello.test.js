// The Portfolio's hello: the quarter in a sentence, from the report card's figures.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.document ??= { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], documentElement: { dataset: {} } };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.MutationObserver ??= class { observe() {} };
globalThis.addEventListener ??= () => {};
const { sayQuarter, greeting, helloHtml } = await import('../public/views/hello.js');
const { firstNames, faceTone } = await import('../public/core.js');

const fig = (count, acv = 0, more = {}) => ({ won: { count, acv }, pipeline: { count: 0, acv: 0 }, ...more });
const span = { quarter: '2026-Q4', day: 40, days: 92 };
const card = (people, o = {}) => ({ span, self: false, people, team: fig(people.reduce((n, p) => n + p.won.count, 0), people.reduce((n, p) => n + p.won.acv, 0)), ...o });
const who = (id, name, n, acv = 0) => ({ id, name, ...fig(n, acv) });

test('a team: what it won, and well done to those who did, never a name for anything else', () => {
  const t = sayQuarter(card([who('a', 'Sam Engineer', 2, 30000), who('b', 'Kim Other', 0), who('c', 'Ada Bee', 1, 10000)]), { needs: 2, open: 5 });
  assert.match(t, /^Your team has won <b>3 POVs<\/b> worth <b>\$40K<\/b> this quarter 🎉 Well done, Ada and Sam!$/);
  assert.ok(!/Kim/.test(t));
});

test('nothing needs you only when nothing does; the last days of the quarter are said', () => {
  const c = card([who('a', 'Sam Engineer', 0)], { self: true, span: { ...span, day: 91 } });
  c.team = { ...c.team, streak: 6, pipeline: { count: 1, acv: 5000 } };
  assert.equal(sayQuarter(c, { needs: 0, open: 3 }), '<b>1 POV</b> worth <b>$5K</b> can still close this quarter 💪 Everything up to date <b>6 days</b> in a row 🔥 1 day left in Q4 2026. Nothing needs you right now ☕');
  assert.ok(!/Nothing needs you/.test(sayQuarter(c, { needs: 1, open: 3 })));
  assert.equal(sayQuarter(null, { needs: 0, open: 0 }), '');
});

test('faces: first names, the last initial only where two share one, a colour that stays; names are escaped', () => {
  assert.deepEqual(firstNames([{ id: 1, name: 'Sam Engineer' }, { id: 2, name: 'Sam Other' }, { id: 3, name: 'Kim' }]), { 1: 'Sam E.', 2: 'Sam O.', 3: 'Kim' });
  assert.equal(faceTone('Sam Engineer'), faceTone(' sam engineer '));
  const html = helloHtml({ user: { name: '<b>Tia' }, card: card([who('a', 'Sam <i>', 1), who('b', 'Kim', 0)]), needs: 0, open: 1, now: new Date(2026, 1, 1, 9) });
  assert.ok(html.includes('Good morning, &lt;b&gt;Tia') && !html.includes('<i>'));
  assert.equal((html.match(/data-rc-se/g) ?? []).length, 2);
  assert.equal(greeting(20)[0], 'Good evening');
});
