/**
 * What a POV's tenant has ever proven, kept for the whole POV: every engine, scan type and scan origin seen in a
 * completed scan, with when it was first and last seen and a scan that shows it. The dashboards read the last 7 days;
 * success criteria are judged on this record, so a SAST scan from three weeks ago still counts.
 *
 * The first read of a tenant takes its whole scan history; later reads only what is new since the last (with a day
 * of overlap), so the record stays complete even when the server was down for a while.
 */
const MAX_KEYS = 1000;
const MAX_PROJECTS = 5000;
const MAX_PROJECT_KEYS = 60;
/**
 * The record's version. A record of an older version is read again from the whole history at the next read (once):
 * version 2 (1.0.107) keeps what each project proved, and an engine only when it finished in the scan; version 3
 * (1.0.111) keeps every project of a large tenant (compactly) and scan origins without their version numbers, so a
 * tenant with thousands of scans and hundreds of tool versions no longer fills the record before Jenkins is reached;
 * version 4 (1.0.113) keeps a scan tag that names a CI or IDE tool (a pipeline running the CLI: --tags bamboo).
 */
export const PROOF_VERSION = 4;

/**
 * A scan origin as kept: lower case, without version numbers or the part in brackets ("Jenkins-Plugin/2.0.13 (Linux)"
 * is "jenkins-plugin", "python-requests/2.31.0" is "python-requests"). One key per tool, not per tool version.
 */
export const originKey = (v) =>
  String(v ?? '')
    .toLowerCase()
    .replace(/\(.*$/, '')
    .replace(/[\/\s_-]*v?\d+(?:\.\d+)*[\w.+-]*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);

const done = (s) => /completed|partial/i.test(String(s?.status ?? ''));
const atOf = (s) => s.updatedAt ?? s.createdAt ?? null;
const example = (s) => ({ id: s.id, projectId: s.projectId ?? '', project: s.projectName, branch: s.branch, at: atOf(s), startedAt: s.createdAt, initiator: s.initiator, origin: s.origin, engines: s.engines, scanType: s.scanType, status: s.status, ...(s.done ? { done: s.done } : {}) });

/** An empty record for a tenant. */
export const emptyProof = (tenant = '') => ({ v: PROOF_VERSION, tenant, syncedTo: null, scans: 0, engines: {}, scanTypes: {}, origins: {}, projects: {} });

/** Where the next read should start fetching scans from: everything the first time, since the last read after. */
export function historyFrom(proof) {
  if (!proof?.syncedTo || proof.v !== PROOF_VERSION) return '2000-01-01T00:00:00.000Z';
  return new Date(Date.parse(proof.syncedTo) - 86_400_000).toISOString();
}

/** Add a read's scans to the record. `complete` says the scans were read without error, so the record can move on. */
export function mergeProof(proof, scans, opts) {
  const work = merging(proof, scans, opts);
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

/** The same, letting the server answer others every few hundred scans (a first read can bring thousands). */
export async function mergeProofGently(proof, scans, opts) {
  const work = merging(proof, scans, opts);
  let step = work.next();
  while (!step.done) {
    await new Promise((r) => setImmediate(r));
    step = work.next();
  }
  return step.value;
}

function* merging(proof, scans, { tenant = '', at = new Date().toISOString(), complete = true } = {}) {
  const p = proof && proof.tenant === tenant && proof.v === PROOF_VERSION ? structuredClone(proof) : emptyProof(tenant);
  p.projects ??= {};
  p.seen ??= [];
  const seenIds = new Set(p.seen);
  const note = (bucket, key, s) => {
    if (!key) return;
    const k = String(key).toLowerCase().slice(0, 120);
    if (!k) return;
    const cur = bucket[k];
    const when = atOf(s);
    if (!cur) {
      if (Object.keys(bucket).length >= MAX_KEYS) return;
      bucket[k] = { first: when, last: when, count: 1, firstScan: example(s), lastScan: example(s) };
      return;
    }
    if (!seenIds.has(s.id)) cur.count += 1;
    if (Date.parse(when) < Date.parse(cur.first)) Object.assign(cur, { first: when, firstScan: example(s) });
    if (Date.parse(when) > Date.parse(cur.last)) Object.assign(cur, { last: when, lastScan: example(s) });
  };
  let projectCount = Object.keys(p.projects).length;
  const mark = (bucket, key, s) => {
    const k = String(key ?? '').toLowerCase().slice(0, 120);
    if (!k) return;
    const when = atOf(s);
    const cur = bucket[k];
    if (!cur) {
      if (Object.keys(bucket).length < MAX_PROJECT_KEYS) bucket[k] = { f: when, l: when, n: 1, fs: s.id, ls: s.id };
      return;
    }
    if (!seenIds.has(s.id)) cur.n += 1;
    if (Date.parse(when) < Date.parse(cur.f)) Object.assign(cur, { f: when, fs: s.id });
    if (Date.parse(when) > Date.parse(cur.l)) Object.assign(cur, { l: when, ls: s.id });
  };
  let n = 0;
  const added = [];
  for (const s of scans ?? []) {
    n += 1;
    if (n % 500 === 0) yield;
    if (!s?.id || !done(s)) continue;
    const origins = [...new Set([s.origin, s.originRaw, s.userAgent, s.toolTag].map(originKey).filter(Boolean))];
    // An engine counts when it finished in the scan (its own status Completed); older reads only knew the list.
    const finished = s.done && Object.keys(s.done).length ? Object.keys(s.done) : s.engines ?? [];
    for (const e of finished) note(p.engines, e, s);
    // The same, per project: a POV's own projects (its plan's repositories, its muted ones left out) are judged alone.
    // Kept compactly (first, last, count and the two scan ids), so a tenant with thousands of projects fits.
    const pid = s.projectId || s.projectName;
    if (pid && !p.projects[pid] && projectCount >= MAX_PROJECTS) p.projectsCapped = true;
    else if (pid) {
      if (!p.projects[pid]) projectCount += 1;
      const pr = (p.projects[pid] ??= { name: String(s.projectName ?? '').slice(0, 200), e: {}, t: {}, o: {} });
      for (const e of finished) mark(pr.e, e, s);
      if (s.scanType && s.scanType !== 'none') mark(pr.t, s.scanType, s);
      for (const o of origins) mark(pr.o, o, s);
      if (s.incremental) mark((pr.m ??= {}), 'incremental', s);
    }
    if (s.incremental) note(p.modes ??= {}, 'incremental', s);
    // SAST times, incremental and full, on each project (the last 20 of each), for the scan speed criterion.
    const secs = s.done?.sast;
    if (Number.isFinite(secs) && !seenIds.has(s.id) && s.projectName) {
      p.speed ??= {};
      const k = String(s.projectName).slice(0, 120);
      const row = (p.speed[k] ??= { inc: [], full: [] });
      (s.incremental ? row.inc : row.full).push(secs);
      row.inc = row.inc.slice(-20);
      row.full = row.full.slice(-20);
      if (Object.keys(p.speed).length > 200) delete p.speed[Object.keys(p.speed)[0]];
    }
    if (s.scanType && s.scanType !== 'none') note(p.scanTypes, s.scanType, s);
    for (const o of origins) note(p.origins, o, s);
    if (!seenIds.has(s.id)) {
      seenIds.add(s.id);
      added.push(s.id);
      p.scans += 1;
    }
  }
  // Remember recent scan ids only (the overlap between reads), not the whole history.
  // Scans come newest first: turned round, so the newest are the ones remembered.
  p.seen = [...p.seen, ...added.reverse()].slice(-2000);
  if (complete) p.syncedTo = at;
  return p;
}

/** The record's proving scans, as a list like a snapshot's scans (first and last of each thing seen). */
export function proofScans(proof) {
  const out = new Map();
  for (const bucket of [proof?.engines, proof?.scanTypes, proof?.origins]) for (const v of Object.values(bucket ?? {})) for (const s of [v.firstScan, v.lastScan]) if (s?.id && !out.has(s.id)) out.set(s.id, s);
  return [...out.values()].map((s) => ({ id: s.id, projectName: s.project, branch: s.branch, status: s.status || 'Completed', createdAt: s.startedAt, updatedAt: s.at, initiator: s.initiator, origin: s.origin, engines: s.engines ?? [], scanType: s.scanType }));
}

/**
 * The record for some of the tenant's projects only, in the same shape: what those projects proved. `scope` is a list
 * of project ids (those the plan names), or { exclude: [...] } (every project but the muted ones). The speed and scan
 * totals stay the tenant's. A record too large to keep every project, scoped by leaving some out, stays whole.
 */
export function scopedProof(proof, scope) {
  if (!proof?.projects || !scope) return proof;
  const exclude = Array.isArray(scope) ? null : new Set(scope.exclude ?? []);
  if (exclude && (!exclude.size || proof.projectsCapped)) return proof;
  const ids = exclude ? Object.keys(proof.projects).filter((id) => !exclude.has(id)) : scope;
  if (!exclude && !ids.length) return proof;
  const out = { ...proof, engines: {}, scanTypes: {}, origins: {}, modes: {}, scans: 0, scoped: ids.length };
  // A project's entry, compact (version 3) or whole (version 2, until the tenant is read again), as a whole one.
  const whole = (v, id, name) =>
    v.count !== undefined ? { ...v } : { first: v.f, last: v.l, count: v.n, firstScan: { id: v.fs, projectId: id, project: name, at: v.f }, lastScan: { id: v.ls, projectId: id, project: name, at: v.l } };
  const fold = (into, from, id, name) => {
    for (const [k, raw] of Object.entries(from ?? {})) {
      const v = whole(raw, id, name);
      const cur = into[k];
      if (!cur) into[k] = v;
      else {
        cur.count += v.count;
        if (Date.parse(v.first) < Date.parse(cur.first)) Object.assign(cur, { first: v.first, firstScan: v.firstScan });
        if (Date.parse(v.last) > Date.parse(cur.last)) Object.assign(cur, { last: v.last, lastScan: v.lastScan });
      }
    }
  };
  for (const id of ids) {
    const pr = proof.projects[id];
    if (!pr) continue;
    fold(out.engines, pr.e ?? pr.engines, id, pr.name);
    fold(out.scanTypes, pr.t ?? pr.scanTypes, id, pr.name);
    fold(out.origins, pr.o ?? pr.origins, id, pr.name);
    fold(out.modes, pr.m ?? pr.modes, id, pr.name);
  }
  return out;
}
