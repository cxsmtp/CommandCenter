import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { wipDeck } from '../src/wip.js';
import { withNewSlides, cleanLayout, DEFAULT_LAYOUT } from '../src/deck-templates.js';

const texts = async (buf) => {
  const z = await JSZip.loadAsync(buf);
  const names = Object.keys(z.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(/(\d+)\.xml/.exec(a)[1]) - Number(/(\d+)\.xml/.exec(b)[1]));
  return Promise.all(names.map(async (n) => {
    const xml = await z.file(n).async('string');
    return { text: [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(' '), pics: [...xml.matchAll(/<p:pic>/g)].length };
  }));
};
const png = (w, h) => {
  const b = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  return `image/png;base64,${b.toString('base64')}`;
};

test('the final presentation: what was achieved (screenshots up to 4 a slide, else drawn), what was not completed', async () => {
  const criteria = [
    { id: 'a', title: 'SAST on the pilot apps', state: 'done', confirmedBy: 'Sam', confirmedAt: '2026-12-01', scans: [] },
    { id: 'b', title: 'Jira tickets from findings', state: 'done', autoProof: { sentence: 'A ticket created in Jira from a SAST finding' }, scans: [{ project: 'web-portal', branch: 'main', at: '2026-12-02', why: ['sast engine'] }] },
    { id: 'c', title: 'SSO with Okta', state: 'missed', notMet: { reason: 'Okta change window missed', shown: 'SSO on our own tenant', alternative: 'Feedback to product: SAML test mode', caseUrl: 'https://checkmarx.my.salesforce.com/500AB0000000001' } },
    { id: 'd', title: 'IDE plugin rollout', state: 'planned' },
  ];
  const screenshots = [1, 2, 3, 4, 5].map((n) => ({ caption: `Scan ${n}`, w: 1600, h: 900, criterionId: 'a', data: png() })).concat([{ caption: 'Analytics', w: 1600, h: 900, criterionId: '', data: png() }]);
  const opp = { id: 'x', customer: 'Northwind Media', criteria: [], sessions: [], stakeholders: [] };
  const buf = await wipDeck(opp, { story: { criteria, goals: [] }, mode: 'results', screenshots, layout: { results: { main: ['cover', 'achieved', 'screenshots'], appendix: ['notDone'] } } });
  const s = await texts(buf);
  const all = s.map((x) => x.text).join(' | ');
  assert.match(all, /What was achieved in Checkmarx One/);
  const a = s.filter((x) => x.text.includes('SAST on the pilot apps'));
  assert.equal(a.length, 2, 'five screenshots: two slides, four then one');
  assert.deepEqual(a.map((x) => x.pics), [4, 1]);
  const b = s.find((x) => x.text.includes('Jira tickets from findings'));
  assert.match(b.text, /Drawn from Checkmarx One data/, 'no screenshot: drawn, and labelled so');
  assert.match(b.text, /web-portal/);
  assert.ok(!/screenshot/i.test(b.text), 'never called a screenshot');
  // The screenshot for no criterion stays with the POV screenshots; the criterion's are not shown twice.
  assert.equal(s.filter((x) => /Analytics/.test(x.text)).length, 1);
  assert.equal(s.filter((x) => /Scan 1/.test(x.text)).length, 1);
  const nd = s.find((x) => x.text.includes('What was not completed'));
  for (const t of ['SSO with Okta', 'Okta change window missed', 'SSO on our own tenant', 'SAML test mode', 'Support case', 'IDE plugin rollout', 'Still open when the POV ended']) assert.ok(nd.text.includes(t), t);
});

test('slides added later join older saved orders, and stay out of orders saved since', () => {
  const old = cleanLayout({ results: { main: ['cover', 'tests', 'closing'], appendix: ['evidence', 'notes'] }, wip: DEFAULT_LAYOUT.wip });
  const now = withNewSlides(old);
  assert.deepEqual(now.results.main, ['cover', 'tests', 'achieved', 'closing']);
  assert.deepEqual(now.results.appendix, ['evidence', 'notDone', 'notes']);
  const chosen = withNewSlides({ ...old, known: ['achieved', 'notDone'] });
  assert.deepEqual(chosen.results, old.results, 'taken out by a person: kept out');
  assert.deepEqual(withNewSlides(now), now, 'never twice');
});
