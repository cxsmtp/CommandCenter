// A POV left out of Insights (a test, internal or demo POV) stays on the Portfolio and counts nowhere in Insights.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('left out of Insights: on the Portfolio, not in any Insights number, and back when asked', async () => {
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  const { createApp } = await import('../src/server.js');
  const app = createApp({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'kendra-insights-off-')), startBackground: false });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}/api`;
  const H = { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' };
  try {
    const cookie = (await fetch(`${base}/login`, { method: 'POST', headers: H, body: JSON.stringify({ email: 'admin@meridian.local', password: 'admin-password-123' }) })).headers.get('set-cookie').split(';')[0];
    const A = { ...H, Cookie: cookie };
    const call = async (p, method = 'GET', body) => (await fetch(base + p, { method, headers: A, body: body ? JSON.stringify(body) : undefined })).json();
    await call('/opportunities', 'POST', { customer: 'Real Bank', stage: 'pov' });
    const { opportunity: internal } = await call('/opportunities', 'POST', { customer: 'Internal', stage: 'pov' });
    assert.equal((await call('/insights')).totals.running, 2);
    await call(`/opportunities/${internal.id}`, 'PATCH', { insightsOff: true });
    assert.equal((await call('/insights')).totals.running, 1, 'Insights counts only Real Bank');
    const rows = (await call('/overview')).rows;
    assert.ok(rows.some((r) => r.id === internal.id && r.insightsOff), 'still on the Portfolio, marked');
    await call(`/opportunities/${internal.id}`, 'PATCH', { insightsOff: false });
    assert.equal((await call('/insights')).totals.running, 2, 'counted again');
  } finally {
    app.server.close();
    app.stop?.();
  }
});
