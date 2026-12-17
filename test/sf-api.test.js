// Salesforce read through its API: the sign-in, the queries, and the records as the report import makes them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SfApi, instanceOf, recordOf } from '../src/sf-api.js';

const json = (status, body) => ({ ok: status < 400, status, json: async () => body });

test('the Salesforce address: a My Domain over https, a Lightning address read as its My Domain, nothing else', () => {
  assert.equal(instanceOf('acme.my.salesforce.com'), 'https://acme.my.salesforce.com');
  assert.equal(instanceOf('https://acme.lightning.force.com/lightning/page/home'), 'https://acme.my.salesforce.com');
  assert.equal(instanceOf(''), '');
  assert.throws(() => instanceOf('https://evil.example.com'), /not a Salesforce address/);
  assert.throws(() => instanceOf('http://acme.my.salesforce.com'), /https/);
});

test('signs in with the connected app, reads the linked opportunities in batches, and signs in again when the token lapses', async () => {
  const calls = [];
  let tokens = 0;
  let expireOnce = true;
  const fetchFn = async (url, init = {}) => {
    calls.push({ url, init });
    if (url.endsWith('/services/oauth2/token')) {
      const form = new URLSearchParams(init.body);
      assert.equal(form.get('grant_type'), 'client_credentials');
      assert.equal(form.get('client_secret'), 'the-secret');
      tokens++;
      return json(200, { access_token: `tok${tokens}`, instance_url: 'https://acme.my.salesforce.com' });
    }
    if (expireOnce) {
      expireOnce = false;
      return json(401, [{ message: 'Session expired' }]);
    }
    const q = decodeURIComponent(new URL(url).searchParams.get('q'));
    assert.match(q, /^SELECT Id, Name, Account\.Name, StageName, Amount/);
    const ids = [...q.matchAll(/'(006\w+)'/g)].map((m) => m[1]);
    return json(200, { done: true, records: ids.map((Id) => ({ Id, Name: `Opp ${Id}`, Account: { Name: 'Northwind Media' }, StageName: 'Negotiation', Amount: 120000, CloseDate: '2027-03-31', Probability: 60, Owner: { Name: 'Sam Seller' } })) });
  };
  const api = new SfApi({ settings: () => ({ enabled: true, instanceUrl: 'https://acme.my.salesforce.com', clientId: 'key', clientSecret: 'sealed' }), open: () => 'the-secret', fetchFn });
  assert.equal(api.ready, true);
  const ids = Array.from({ length: 160 }, (_, i) => `006${String(i).padStart(12, '0')}`);
  const recs = await api.opportunities([...ids, 'not-an-id', "006'; DROP"]);
  assert.equal(recs.length, 160, 'every linked opportunity, in two queries');
  assert.equal(tokens, 2, 'signed in again after the 401');
  assert.deepEqual(recs[0].amount, { value: 120000, currency: '' });
  assert.equal(recs[0].stage, 'Negotiation');
  assert.equal(recs[0].owner, 'Sam Seller');
  assert.ok(calls.every((c) => !String(c.url).includes('DROP')), 'nothing that is not an opportunity ID goes into a query');
});

test('a refused sign-in says what to check', async () => {
  const api = new SfApi({ settings: () => ({ instanceUrl: 'https://acme.my.salesforce.com', clientId: 'key', clientSecret: 'x' }), open: () => 'wrong', fetchFn: async () => json(400, { error: 'invalid_client', error_description: 'invalid client credentials' }) });
  await assert.rejects(api.test(), /refused the sign-in: invalid client credentials.*client credentials flow/);
});

test('a row as a report record', () => {
  assert.deepEqual(recordOf({ Id: '006A', Name: 'N', StageName: 'Closed Won', CloseDate: '2027-01-01', Probability: 100, ForecastCategoryName: 'Closed' }), { id: '006A', name: 'N', account: '', stage: 'Closed Won', forecast: 'Closed', closeDate: '2027-01-01', probability: 100 });
});
