/**
 * What a POV's tenant has ever proven, kept for the whole POV: every engine, scan type and scan origin seen in a
 * completed scan, with when it was first and last seen and a scan that shows it. The dashboards read the last 7 days;
 * success criteria are judged on this record, so a SAST scan from three weeks ago still counts.
 *
 * The first read of a tenant takes its whole scan history; later reads only what is new since the last (with a day
 * of overlap), so the record stays complete even when the server was down for a while.
 */
const MAX_KEYS = 200;
const MAX_PROJECTS = 400;
/**
 * The record's version. A record of an older version is read again from the whole history at the next read (once):
 * version 2 (1.0.107) keeps what each project proved, and an engine only when it finished in the scan.
 */
export const PROOF_VERSION = 2;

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
export function mergeProof(proof, scans, { tenant = '', at = new Date().toISOString(), complete = true } = {}) {
  const p = proof && proof.tenant === tenant && proof.v === PROOF_VERSION ? structuredClone(proof) : emptyProof(tenant);
  p.projects ??= {};
  p.seen ??= [];
  const seenIds = new Set(p.seen);
  const note = (bucket, key, s) => {
    if (!key) return;
    const k = String(key).toLowerCase().slice(0, 120);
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
  for (const s of scans ?? []) {
    if (!s?.id || !done(s)) continue;
    // An engine counts when it finished in the scan (its own status Completed); older reads only knew the list.
    const finished = s.done && Object.keys(s.done).length ? Object.keys(s.done) : s.engines ?? [];
    for (const e of finished) note(p.engines, e, s);
    // The same, per project: a POV's own projects (its plan's repositories, its muted ones left out) are judged alone.
    const pid = s.projectId || s.projectName;
    if (pid && (p.projects[pid] || Object.keys(p.projects).length < MAX_PROJECTS)) {
      const pr = (p.projects[pid] ??= { name: s.projectName ?? '', engines: {}, scanTypes: {}, origins: {} });
      for (const e of finished) note(pr.engines, e, s);
      if (s.scanType && s.scanType !== 'none') note(pr.scanTypes, s.scanType, s);
      for (const o of [s.origin, s.originRaw, s.userAgent]) note(pr.origins, o, s);
      if (s.incremental) note((pr.modes ??= {}), 'incremental', s);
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
    for (const o of [s.origin, s.originRaw, s.userAgent]) note(p.origins, o, s);
    if (!seenIds.has(s.id)) {
      seenIds.add(s.id);
      p.scans += 1;
    }
  }
  // Remember recent scan ids only (the overlap between reads), not the whole history.
  p.seen = [...seenIds].slice(-2000);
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
 * The record for some of the tenant's projects only (`ids`), in the same shape: what those projects proved. The
 * speed and scan totals stay the tenant's.
 */
export function scopedProof(proof, ids) {
  if (!proof?.projects || !ids?.length) return proof;
  const out = { ...proof, engines: {}, scanTypes: {}, origins: {}, modes: {}, scans: 0, scoped: ids.length };
  const fold = (into, from) => {
    for (const [k, v] of Object.entries(from ?? {})) {
      const cur = into[k];
      if (!cur) into[k] = { ...v };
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
    fold(out.engines, pr.engines);
    fold(out.scanTypes, pr.scanTypes);
    fold(out.origins, pr.origins);
    fold(out.modes, pr.modes);
  }
  return out;
}
