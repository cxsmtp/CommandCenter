// Encryption at rest, self-repair, checked backups and restore, encrypted video seeking.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { Db } from '../src/db.js';
import { Vault } from '../src/vault.js';
import { Backups } from '../src/backups.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mrdn-'));

test('every record is encrypted on disk, and a record written before encryption still reads', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'legacy.json'), JSON.stringify({ old: 'plain' }));
  const db = new Db(dir);
  assert.deepEqual(db.read('legacy', null), { old: 'plain' });
  db.write('people', [{ name: 'Priya Rao', email: 'priya@acme.example' }]);
  const raw = fs.readFileSync(path.join(dir, 'people.json'));
  assert.ok(Vault.isEncrypted(raw));
  assert.ok(!raw.includes('Priya'), 'no plain text on disk');
  assert.deepEqual(new Db(dir).read('people', []), [{ name: 'Priya Rao', email: 'priya@acme.example' }]);
});

test('a damaged record repairs itself from its previous copy, then from a backup', () => {
  const dir = tmp();
  const db = new Db(dir);
  db.write('notes', ['one']);
  db.write('notes', ['one', 'two']);
  fs.writeFileSync(path.join(dir, 'notes.json'), 'garbage');
  const again = new Db(dir);
  assert.deepEqual(again.read('notes', []), ['one'], 'from notes.json.prev');
  assert.equal(again.repairs[0].from, 'its previous copy');

  const backups = new Backups({ dataDir: dir, vault: again.vault });
  again.write('notes', ['from backup']);
  backups.take('auto');
  fs.writeFileSync(path.join(dir, 'notes.json'), 'garbage');
  fs.writeFileSync(path.join(dir, 'notes.json.prev'), 'garbage');
  const third = new Db(dir);
  assert.deepEqual(third.read('notes', []), ['from backup']);
  assert.match(third.repairs[0].from, /^backup .*-auto$/);
});

test('backups: checked when taken, never hold the key, copied off the server, and restore with an undo', () => {
  const dir = tmp();
  const off = tmp();
  const db = new Db(dir);
  db.write('opportunities', [{ id: 'a' }]);
  fs.mkdirSync(path.join(dir, 'snapshots'));
  fs.writeFileSync(path.join(dir, 'snapshots', 'x.json'), '{}');
  const b = new Backups({ dataDir: dir, vault: db.vault, offsiteDir: off });
  const name = b.take('manual');
  const [listed] = b.list();
  assert.equal(listed.name, name);
  assert.equal(listed.verified, true);
  assert.equal(listed.offsite, true);
  assert.ok(!fs.existsSync(path.join(b.root, name, 'secret.key')), 'the key is never in a backup');
  assert.ok(!fs.existsSync(path.join(b.root, name, 'snapshots')), 'snapshots are read again, not backed up');

  db.write('opportunities', [{ id: 'a' }, { id: 'b' }]);
  const r = b.restore(name);
  assert.deepEqual(new Db(dir).read('opportunities', []), [{ id: 'a' }]);
  assert.ok(b.list().some((x) => x.name === r.undo), 'the data before the restore is kept');

  // A backup changed after it was taken is refused.
  fs.appendFileSync(path.join(b.root, name, 'opportunities.json'), 'x');
  assert.equal(b.verify(name).ok, false);
  assert.throws(() => b.restore(name), /cannot be restored/);
});

test('encrypted videos can be read from any byte, for seeking', async () => {
  const dir = tmp();
  const v = new Vault(dir);
  const plain = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251));
  const file = path.join(dir, 'v.mp4');
  await new Promise((res, rej) => Readable.from([plain.subarray(0, 1234), plain.subarray(1234)]).pipe(v.encryptingStream()).pipe(fs.createWriteStream(file)).on('finish', res).on('error', rej));
  assert.ok(!fs.readFileSync(file).includes(plain.subarray(100, 140)));
  assert.equal(v.plainSize(file), 5000);
  const read = async (s, e) => Buffer.concat(await v.readStream(file, s, e).toArray());
  assert.deepEqual(await read(0, 4999), plain);
  assert.deepEqual(await read(17, 300), plain.subarray(17, 301));
  assert.deepEqual(await read(4095, 4999), plain.subarray(4095));
  assert.deepEqual(v.decrypt(fs.readFileSync(file)), plain);
});

test('a password can be reset from the server console when nobody can sign in', async () => {
  const { execFileSync } = await import('node:child_process');
  const { createApp } = await import('../src/server.js');
  const dir = tmp();
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  const app = createApp({ dataDir: dir, startBackground: false });
  app.server.close();
  const out = execFileSync(process.execPath, ['src/reset-password.js', 'Admin@Meridian.local'], { env: { ...process.env, CC_DATA_DIR: dir }, encoding: 'utf8' });
  const pw = /password for admin@meridian\.local:\s+(\S+)/.exec(out)?.[1];
  assert.ok(pw, out);
  // A server started afterwards (the restart) takes it; the person must choose their own.
  const again = createApp({ dataDir: dir, startBackground: false });
  await new Promise((r) => again.server.listen(0, '127.0.0.1', r));
  try {
    const r = await fetch(`http://127.0.0.1:${again.server.address().port}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@meridian.local', password: pw }) });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).user.mustChangePassword, true);
    assert.ok(again.audit.list({ limit: 5 }).some((e) => /reset from the server console/.test(e.what)));
  } finally {
    again.server.close();
  }
  assert.throws(() => execFileSync(process.execPath, ['src/reset-password.js', 'nobody@x.com'], { env: { ...process.env, CC_DATA_DIR: dir }, stdio: 'pipe' }));
});

test('the audit trail: chained, encrypted, sealed by day, carried on after a restart, and any change shows', async () => {
  const { Trail } = await import('../src/trail.js');
  const dir = tmp();
  const vault = new Vault(dir);
  const t = new Trail({ dataDir: dir, vault });
  t.change({ by: 'u1', byName: 'Vera', type: 'people', what: 'Added Sam' });
  t.access({ by: 'u1', byName: 'Vera', method: 'GET', path: '/api/overview', status: 200 });
  t.stop();
  const day = new Date().toISOString().slice(0, 10);
  const raw = fs.readFileSync(path.join(dir, 'audit', 'changes', `${day}.log`), 'utf8');
  assert.ok(!raw.includes('Added Sam'), 'encrypted on disk');

  // A restart carries the chain on.
  const t2 = new Trail({ dataDir: dir, vault });
  t2.change({ by: 'u1', byName: 'Vera', type: 'people', what: 'Added Ana' });
  assert.deepEqual(t2.verify('changes'), { ok: true, records: 2, from: t2.verify('changes').from });
  assert.deepEqual(t2.query('changes').records.map((r) => r.what), ['Added Ana', 'Added Sam']);
  assert.equal(t2.query('access').records[0].path, '/api/overview');

  // Sealing a day keeps every record and the chain.
  t2.maintain(Date.now() + 86_400_000);
  assert.ok(fs.existsSync(path.join(dir, 'audit', 'changes', `${day}.arc`)));
  assert.equal(t2.verify('changes').ok, true);
  t2.stop();

  // A record removed from the middle breaks the chain.
  const t3dir = tmp();
  const v3 = new Vault(t3dir);
  const t3 = new Trail({ dataDir: t3dir, vault: v3 });
  for (const w of ['a', 'b', 'c']) t3.change({ what: w });
  t3.stop();
  const f = path.join(t3dir, 'audit', 'changes', `${day}.log`);
  const lines = fs.readFileSync(f, 'utf8').trim().split('\n');
  fs.writeFileSync(f, `${lines[0]}\n${lines[2]}\n`);
  const t4 = new Trail({ dataDir: t3dir, vault: v3 });
  const v = t4.verify('changes');
  assert.equal(v.ok, false);
  assert.match(v.reason, /missing/);
  t4.stop();
});

test('the audit trail starts the next day: yesterday’s records carry the chain on (the server once failed to start here)', async (t) => {
  const { Trail } = await import('../src/trail.js');
  const dir = tmp();
  const vault = new Vault(dir);
  const day1 = new Trail({ dataDir: dir, vault });
  day1.change({ by: 'u1', byName: 'Vera', type: 'people', what: 'Added Sam' });
  day1.stop();
  // The next morning the server starts again.
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 86_400_000 });
  const day2 = new Trail({ dataDir: dir, vault });
  day2.change({ by: 'u1', byName: 'Vera', type: 'people', what: 'Added Kim' });
  day2.stop();
  t.mock.timers.reset();
  const v = day2.verify('changes');
  assert.equal(v.ok, true);
  assert.equal(v.records, 2);
});

test('a sign-in survives a restart; sign-out and a password change end sessions everywhere else', async () => {
  const { Users } = await import('../src/users.js');
  const dir = tmp();
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  const db1 = new Db(dir);
  const u1 = new Users(db1);
  u1.ensureAdmin?.();
  const admin = db1.read('users', [])[0];
  const a = u1.signIn(admin.email, 'admin-password-123');
  const b = u1.signIn(admin.email, 'admin-password-123');
  u1.stop();
  // The server restarts (an update, a crash): the same browser is still signed in.
  const u2 = new Users(new Db(dir));
  assert.equal(u2.fromToken(a.token)?.id, admin.id);
  assert.ok(u2.expiresAt(a.token));
  // A password change keeps this session and ends the other.
  u2.changePassword(admin.id, 'admin-password-123', 'a-brand-new-password', a.token);
  assert.ok(u2.fromToken(a.token));
  assert.equal(u2.fromToken(b.token), null);
  u2.signOut(a.token);
  u2.stop();
  const u3 = new Users(new Db(dir));
  assert.equal(u3.fromToken(a.token), null, 'signed out stays signed out after a restart');
  u3.stop();
});

test('a changed encryption key never wipes the accounts: Kendra refuses to start and says why', async () => {
  const dir = tmp();
  const saved = process.env.CC_SECRET;
  try {
    process.env.CC_SECRET = 'the-original-secret';
    const db = new Db(dir);
    db.write('users', [{ id: 'u1', email: 'a@x.com' }]);
    db.write('opportunities', [{ id: 'o1' }]);
    assert.ok(fs.existsSync(path.join(dir, 'key.fingerprint')));
    // Started again without its secret (or with another one).
    process.env.CC_SECRET = 'a-different-secret';
    assert.throws(() => new Db(dir), (e) => e.code === 'STATE' && e.exitCode === 78 && /original key/.test(e.message));
    // Old data without the fingerprint file: the key must still open the accounts.
    fs.rmSync(path.join(dir, 'key.fingerprint'));
    assert.throws(() => new Db(dir), (e) => e.code === 'STATE');
    // The right key: everything is there.
    process.env.CC_SECRET = 'the-original-secret';
    assert.equal(new Db(dir).read('users', []).length, 1);
    // A damaged accounts file with no good copy stops the start instead of becoming an empty list.
    fs.writeFileSync(path.join(dir, 'opportunities.json'), 'garbage');
    fs.rmSync(path.join(dir, 'opportunities.json.prev'), { force: true });
    assert.throws(() => new Db(dir).read('opportunities', []), (e) => e.code === 'STATE' && /opportunities\.json/.test(e.message));
  } finally {
    if (saved === undefined) delete process.env.CC_SECRET;
    else process.env.CC_SECRET = saved;
  }
});

test('one server per data folder, crash leftovers cleared, Node.js checked, Admins emailed about trouble and recovery', async () => {
  const { lockDataDir, preflight, nodeSatisfies, AdminAlerts } = await import('../src/stability.js');
  const dir = tmp();
  // Another live server holds the folder: refused. A dead one's lock is taken over.
  fs.writeFileSync(path.join(dir, 'instance.lock'), JSON.stringify({ pid: process.ppid, host: (await import('node:os')).hostname(), at: Date.now() }));
  assert.throws(() => lockDataDir(dir), (e) => e.code === 'STATE' && /Another Kendra/.test(e.message));
  fs.writeFileSync(path.join(dir, 'instance.lock'), JSON.stringify({ pid: 999999, host: (await import('node:os')).hostname(), at: Date.now() }));
  const release = lockDataDir(dir);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'instance.lock'), 'utf8')).pid, process.pid);
  release();
  assert.ok(!fs.existsSync(path.join(dir, 'instance.lock')));
  // Half-saved files from a crash (older than 10 minutes) go; fresh ones stay.
  const old = path.join(dir, 'users.json.123.abc123.tmp');
  fs.writeFileSync(old, 'x');
  fs.utimesSync(old, new Date(Date.now() - 3_600_000), new Date(Date.now() - 3_600_000));
  fs.writeFileSync(path.join(dir, 'fresh.json.1.aa.tmp'), 'x');
  const notes = preflight(dir);
  assert.ok(!fs.existsSync(old) && fs.existsSync(path.join(dir, 'fresh.json.1.aa.tmp')));
  assert.ok(notes.some((n) => /half-saved/.test(n)));
  assert.equal(nodeSatisfies('>=20', '22.1.0'), true);
  assert.equal(nodeSatisfies('>=24', '22.1.0'), false);
  // The Admins: told once a check is bad twice in a row, told again when it works, and of self-fixes.
  const db = new Db(tmp());
  const sent = [];
  let level = 'bad';
  const corrections = [];
  const alerts = new AdminAlerts({ db, org: 'Kendra', mailer: { configured: true, send: async (m) => sent.push(m) }, admins: () => ['ops@x.com'], checks: () => [{ key: 'backup', label: 'Backups', level, text: 'The last backup failed.', fix: 'Check the disk.' }], corrections: () => corrections });
  await alerts.tick();
  assert.equal(sent.length, 0, 'not on the first bad check');
  await alerts.tick();
  assert.equal(sent.length, 1);
  assert.match(sent[0].body, /Needs attention — Backups[\s\S]*Check the disk/);
  await alerts.tick();
  assert.equal(sent.length, 1, 'told once');
  level = 'ok';
  await alerts.tick();
  assert.match(sent[1].body, /Working again — Backups/);
  corrections.unshift({ at: new Date().toISOString(), what: 'Memory high', action: 'restarted cleanly' });
  await alerts.tick();
  assert.match(sent[2].body, /Fixed by itself — Memory high/);
});

test('backups link what never changes, and a restore is put in place at the next start', async () => {
  const dir = tmp();
  const db = new Db(dir);
  db.write('opportunities', [{ id: 'o1', customer: 'Before' }]);
  fs.mkdirSync(path.join(dir, 'demos'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'demos', 'video.bin'), Buffer.alloc(200_000, 7));
  const b = new Backups({ dataDir: dir, vault: db.vault });
  const first = b.take('manual');
  const second = b.take('manual');
  const v1 = fs.statSync(path.join(dir, 'backups', first, 'demos', 'video.bin'));
  const v2 = fs.statSync(path.join(dir, 'backups', second, 'demos', 'video.bin'));
  assert.equal(v1.ino, v2.ino, 'the video is linked, not copied again');
  assert.equal(b.manifest(second).files['demos/video.bin'].sha256, b.manifest(first).files['demos/video.bin'].sha256);
  // A staged restore changes nothing now; the next start puts it in place before anything is read.
  db.write('opportunities', [{ id: 'o1', customer: 'After' }]);
  const r = b.restore(first, { staged: true });
  assert.equal(r.staged, true);
  assert.equal(new Db(dir).read('opportunities', [])[0].customer, 'After');
  assert.equal(new Backups({ dataDir: dir, vault: db.vault }).applyPending(), first);
  assert.equal(new Db(dir).read('opportunities', [])[0].customer, 'Before');
  assert.equal(new Backups({ dataDir: dir, vault: db.vault }).applyPending(), null, 'applied once');
});

test('the troubleshooting report: everything to see what went wrong, and no secrets', async () => {
  const dir = tmp();
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  const { createApp } = await import('../src/server.js');
  const app = createApp({ dataDir: dir, startBackground: false });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  try {
    const login = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'X-Requested-With': 'Kendra', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@meridian.local', password: 'admin-password-123' }) });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const r = await fetch(`${base}/api/system/report`, { headers: { Cookie: cookie } });
    assert.equal(r.status, 200);
    const text = await r.text();
    const rep = JSON.parse(text);
    assert.ok(rep.version && rep.checks.length && 'signedIn' in rep && Array.isArray(rep.recentErrors));
    assert.ok(!text.includes('admin-password-123') && !text.includes(cookie.split('=')[1]), 'no passwords or session tokens');
    const h = await (await fetch(`${base}/healthz`)).json();
    assert.equal(h.ok, true);
    assert.equal(h.signedIn, 1);
  } finally {
    app.server.close();
  }
});

test('the template’s own slides: items found through groups, boxed by exact name (never by prefix)', async () => {
  const { textShapes, markShapes } = await import('../src/wip.js');
  const sp = (name, x, y) => `<p:sp><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="500000" cy="180000"/></a:xfrm></p:spPr><p:txBody><a:p><a:r><a:t>${name}</a:t></a:r></a:p></p:txBody></p:sp>`;
  const xml = `<p:spTree>${sp('GitHub', 100, 100)}<p:grpSp><p:grpSpPr><a:xfrm><a:off x="1000000" y="2000000"/><a:ext cx="2000000" cy="2000000"/><a:chOff x="0" y="0"/><a:chExt cx="1000000" cy="1000000"/></a:xfrm></p:grpSpPr>${sp('GitHub Copilot', 10, 20)}${sp('BitBucket Pipeline', 30, 40)}</p:grpSp></p:spTree>`;
  const shapes = textShapes(xml);
  const copilot = shapes.find((s) => s.text === 'GitHub Copilot');
  assert.deepEqual([copilot.x, copilot.y, copilot.w], [1000020, 2000040, 1000000], 'the group’s offset and scale applied');
  const boxes = markShapes(shapes, ['GitHub Copilot', 'Bitbucket Pipelines']);
  assert.equal((boxes.match(/<p:sp>/g) ?? []).length, 2, 'Copilot and the pipeline (plural or not), not GitHub');
});

test('filling the template’s own slides: runs replaced in place, table rows cloned with the template’s style, left to right', async () => {
  const { replaceRuns, fillCover, fillTestPlan, fillEnvironment } = await import('../src/template-fill.js');
  assert.equal(replaceRuns('<a:t>a</a:t><a:t>b &amp; c</a:t>', (i, t) => (i === 1 ? `${t}!` : undefined)), '<a:t>a</a:t><a:t>b &amp; c!</a:t>');
  const cover = fillCover('<p:spTree><a:r><a:rPr lang="en-US" sz="5400"/><a:t>Customer Name</a:t></a:r><a:t>Guide</a:t></p:spTree>', { customer: 'Northwind Media International Holdings', results: true, people: [{ name: 'Sam', title: 'SE' }], date: '1st December 2026' });
  assert.match(cover, /<a:t>Northwind Media International Holdings<\/a:t>/);
  assert.match(cover, /<a:t>Results<\/a:t>/);
  assert.match(cover, /Sam \| SE/);
  assert.ok(!/sz="5400"/.test(cover), 'the name is sized to fit one line');
  const cell = (t, style = true) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p>${t ? `<a:r>${style ? '<a:rPr lang="en-US" sz="1000"/>' : ''}<a:t>${t}</a:t></a:r>` : '<a:endParaRPr lang="en-US"/>'}</a:p></a:txBody><a:tcPr/></a:tc>`;
  const tp = fillTestPlan(`<p:sp><a:t>Test Plan Overview</a:t></p:sp><p:sp><a:p><a:r><a:rPr lang="en-US"/><a:t>A long description of what this goal is about.</a:t></a:r></a:p></p:sp><p:sp><a:t>1</a:t></p:sp><a:tbl><a:tr h="1">${cell('Seamless IDE')}${cell('Install it')}${cell('Embeds security')}</a:tr><a:tr h="1">${cell('Two')}${cell('x')}${cell('y')}</a:tr></a:tbl>`, { number: 3, title: 'Find flaws early', statement: 'Before release.', rows: [{ title: 'SAST', result: 'Completed', color: '3CCF8E', test: 'Scan two apps', benefit: 'Fewer flaws' }] });
  assert.match(tp, /<a:t>3<\/a:t>/);
  assert.match(tp, /Find flaws early[\s\S]*Before release/);
  assert.equal((tp.match(/<a:tr\b/g) ?? []).length, 1, 'one row per criterion');
  assert.match(tp, /<a:t>SAST<\/a:t>[\s\S]*3CCF8E[\s\S]*Completed[\s\S]*Scan two apps[\s\S]*Fewer flaws/);
  const env = fillEnvironment(`<a:tbl><a:tr h="1">${cell('Environment Details')}${cell('')}</a:tr><a:tr h="1">${cell('POV duration')}${cell('', false)}</a:tr></a:tbl>`, { env: { 'POV duration': '4 weeks' } });
  assert.match(env, /<a:pPr algn="l" rtl="0"\/><a:r><a:rPr lang="en-US" sz="1000"\/><a:t>4 weeks<\/a:t>/, 'styled like its label, left to right');
});

test('installed versions run only as installed; the restore drill; the error log rotates; a peek never renews a session', async () => {
  const { writeManifest, verifyManifest, ErrorLog } = await import('../src/stability.js');
  const dir = tmp();
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src', 'server.js'), 'console.log(1)');
  writeManifest(dir);
  assert.equal(verifyManifest(dir).ok, true);
  fs.writeFileSync(path.join(dir, 'src', 'server.js'), 'console.log(2)');
  assert.deepEqual(verifyManifest(dir).changed, ['src/server.js'], 'a changed file is caught');
  assert.equal(verifyManifest(tmp()).checked, false, 'no manifest: trusted (versions from before)');
  // The launcher falls back to the image's own version.
  const { chooseDir } = await import('../src/launcher.js');
  const data = tmp();
  const vdir = path.join(data, 'app', 'versions', '9.9.9');
  fs.mkdirSync(path.join(vdir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(vdir, 'src', 'server.js'), 'x');
  writeManifest(vdir);
  assert.equal(chooseDir({ active: '9.9.9' }, data, '/builtin'), vdir);
  fs.writeFileSync(path.join(vdir, 'src', 'server.js'), 'tampered');
  assert.equal(chooseDir({ active: '9.9.9' }, data, '/builtin'), '/builtin');
  // The log never grows past its size.
  const logDir = tmp();
  const log = new ErrorLog(logDir, { maxBytes: 200, keep: 2 });
  for (let i = 0; i < 30; i += 1) log.write('error', `line ${i} `.repeat(5));
  assert.ok(fs.statSync(log.file).size < 600 && fs.existsSync(`${log.file}.1`) && !fs.existsSync(`${log.file}.3`));
  // The drill restores the newest backup into a scratch folder and reads it back.
  const ddir = tmp();
  const db = new Db(ddir);
  db.write('users', [{ id: 'u1' }]);
  db.write('opportunities', []);
  db.write('settings', {});
  const b = new Backups({ dataDir: ddir, vault: db.vault });
  b.take('manual');
  const r = b.drill({ open: (d) => { fs.copyFileSync(path.join(ddir, 'secret.key'), path.join(d, 'secret.key')); const x = new Db(d); return { users: x.read('users', []).length, opportunities: x.read('opportunities', []).length, settings: true }; } });
  assert.equal(r.ok, true, r.message);
  assert.equal(r.users, 1);
  assert.ok(!fs.readdirSync(ddir).some((n) => n.startsWith('.drill-')), 'the scratch folder is gone');
  // A peek at the session does not renew it.
  const { Users } = await import('../src/users.js');
  const udb = new Db(tmp());
  process.env.CC_ADMIN_PASSWORD = 'admin-password-123';
  const users = new Users(udb);
  users.ensureAdmin();
  users.sessionMs = 3_600_000;
  const { token } = users.signIn('admin@meridian.local', 'admin-password-123');
  const before = users.expiresAt(token);
  await new Promise((r2) => setTimeout(r2, 5));
  users.sessionMs = 7_200_000;
  users.fromToken(token, { slide: false });
  assert.equal(users.expiresAt(token), before);
  users.fromToken(token);
  assert.notEqual(users.expiresAt(token), before, 'use renews it');
  users.stop();
});

test('software integrity: a changed file shows as a bad health check, a genuine install as genuine', async () => {
  const { integrityCheck } = await import('../src/health.js');
  const at = new Date().toISOString();
  const bad = integrityCheck({ at, ok: false, checked: true, changed: ['src/server.js'] }, '1.0.9');
  assert.equal(bad.level, 'bad');
  assert.match(bad.text, /src\/server\.js/);
  assert.match(integrityCheck({ at, ok: true, checked: true, changed: [] }, '1.0.9').text, /^Genuine/);
  assert.match(integrityCheck({ at, ok: true, checked: false, changed: [] }, '1.0.9').text, /image’s own version/);
  assert.equal(integrityCheck(null, '1.0.9'), null);
});

test('a stall says what ran during it: the watchdog note names it, and the Admins get a daily summary instead of "fixed by itself"', async () => {
  const busy = await import('../src/busy.js');
  const { Watchdog } = await import('../src/health.js');
  const { AdminAlerts } = await import('../src/stability.js');
  busy.stalls.length = 0;
  const notes = [];
  const wd = new Watchdog({ monitor: { load: () => ({ reads: 0, tenants: 0, intervalMinutes: 15 }) }, onNote: (w, a) => notes.push(`${w} — ${a}`) });
  // A real stall: the event loop held for 2.3 s inside a labelled backup.
  busy.startSampler(50, 1000);
  await new Promise((r) => setTimeout(r, 120));
  busy.track('backup (auto)', () => {
    const until = Date.now() + 2300;
    while (Date.now() < until);
  });
  await new Promise((r) => setTimeout(r, 120));
  busy.stopSampler();
  assert.ok(busy.stalls[0], 'stall recorded');
  assert.ok(busy.stalls[0].ms > 2000, String(busy.stalls[0].ms));
  assert.deepEqual(busy.stalls[0].during, ['backup (auto)']);
  wd.tick(Date.now());
  assert.ok(notes.some((n) => /The server was blocked for 2\.\d s while: backup \(auto\)\. Most likely: Kendra itself was busy for the whole time with: backup \(auto\).*\[.*cpu=\d+ms gc=\d+ms.*\] — recorded/.test(n)), notes.join(' | '));
  // Two more, so the day's summary goes out.
  busy.noteStall(Date.now() - 5000, 2600);
  busy.noteStall(Date.now() - 3000, 2100);
  const sent = [];
  const db = new Db(tmp());
  const alerts = new AdminAlerts({ db, org: 'Kendra', mailer: { configured: true, send: async (m) => sent.push(m) }, admins: () => ['ops@x.com'], checks: () => [], corrections: () => wd.corrections });
  await alerts.tick();
  assert.equal(sent.length, 1);
  assert.doesNotMatch(sent[0].body, /Fixed by itself/, 'a stall is not fixed, only recorded');
  assert.match(sent[0].subject, /Slow spots/);
  assert.match(sent[0].body, /stopped answering 3 times for more than 2 s[\s\S]*backup \(auto\): \d times?[\s\S]*What to do: most stalls come with a backup/);
  await alerts.tick();
  assert.equal(sent.length, 1, 'once a day');
});

test('a stall says what most likely caused it: no CPU from the machine, memory clean-up, or the work that ran', async () => {
  const { explain, stallLine } = await import('../src/busy.js');
  const base = { at: '2026-12-29T00:00:00.000Z', ms: 2000, mem: { heapMb: 900, limitMb: 1000, rssMb: 1200 }, machine: { load: 6, cpus: 2, freeMb: 50, totalMb: 4000 } };
  assert.match(explain({ ...base, cpuMs: 200, gcMs: 0, during: [] }), /did not give Kendra the CPU.*overloaded \(load 6 on 2 CPUs\).*swapped/);
  assert.match(explain({ ...base, cpuMs: 1900, gcMs: 1500, during: ['tenant read (northwind)'] }), /garbage collection\) took 1\.5 s.*nearly full \(900 of 1000 MB\)/);
  assert.match(explain({ ...base, mem: { heapMb: 100, limitMb: 1000 }, cpuMs: 1900, gcMs: 0, during: ['tenant read (northwind): encrypting and writing 40.0 MB'] }), /busy for the whole time with: tenant read \(northwind\): encrypting and writing 40\.0 MB/);
  assert.match(stallLine({ ...base, cpuMs: 200, gcMs: 0, during: ['x'] }), /2000ms cpu=200ms gc=0ms heap=900\/1000MB .*load=6\/2cpu free=50\/4000MB during=\[x\]/);
});

test('the audit log is checked in its own thread: the server keeps answering, and a removed record is still found', async () => {
  const { TrailCheck } = await import('../src/trail-check.js');
  const { Trail } = await import('../src/trail.js');
  const dir = tmp();
  const vault = new Vault(dir);
  const t = new Trail({ dataDir: dir, vault });
  for (let i = 0; i < 300; i += 1) t.access({ by: 'a', byName: 'A', method: 'GET', path: `/api/x/${i}`, status: 200 });
  const checks = new TrailCheck({ trail: t, dataDir: dir });
  assert.equal(checks.last('access'), null);
  const [a, b] = await Promise.all([checks.run('access'), checks.run('access')]);
  assert.equal(a, b, 'one check at a time');
  assert.equal(a.ok, true);
  assert.equal(a.records, 300);
  // A search gives what a query gives.
  const match = (r) => r.path.endsWith('7');
  assert.deepEqual(await t.search('access', { match, limit: 10 }), t.query('access', { match, limit: 10 }));
  // One line taken out of the file: found, and shown as the last result.
  const day = fs.readdirSync(path.join(dir, 'audit', 'access'))[0];
  const file = path.join(dir, 'audit', 'access', day);
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.splice(100, 1);
  fs.writeFileSync(file, lines.join('\n'));
  assert.equal((await checks.run('access')).ok, false);
  assert.equal((await checks.show('access')).ok, false);
  checks.stop();
  t.stop();
});

test('a stall names the work that held the server, not what only ran at the same time', async () => {
  const busy = await import('../src/busy.js');
  busy.stalls.length = 0;
  const from = Date.now();
  const endOther = busy.begin('MEDDIC gate check');
  busy.track('alert check', () => { while (Date.now() - from < 400); });
  busy.noteStall(from, 400, { cpuMs: 400 });
  endOther();
  assert.deepEqual(busy.stalls[0].during, ['alert check']);
  busy.stalls.length = 0;
});
