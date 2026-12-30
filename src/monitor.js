/**
 * Keeps every POV tenant fresh: reads each one every REFRESH_MINUTES (10 by default) and keeps the latest read, the
 * one before (for what changed) and a short history for trend lines. Snapshots are saved, so a restart shows the
 * last known state straight away. Only opportunities whose POV is running are read on the clock; any other is read
 * when someone asks.
 *
 * Built for hundreds of tenants at once:
 *   - at most CC_READ_CONCURRENCY tenants (5) are read at the same time, in short bursts; the rest queue, a person's
 *     "Refresh now" ahead of the clock
 *   - the first reads after a start are spread over the whole interval, never all at once
 *   - each tenant keeps its client, so its sign-in token is reused until it expires
 *   - the slow parts (credits, IAM people, AI settings) are read every hour, the rest every interval
 *   - a failing tenant backs off (2×, 4×… up to 15 minutes)
 *   - off the clock (cadence()): on hold or cancelled every 3 days; completed, won or lost only near the licence end;
 *     a disabled tenant of such a POV never again; a refused key once a day. "Refresh" on the POV reads it at once
 *     (that tenant only), and an Admin's Refresh reads them all.
 */
import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { collect, summarize, healthOf, scansSince, rangeView, rangeFrom, RANGES } from './collector.js';
import { CxClient } from './cxone/client.js';
import { Vault } from './vault.js';
import { begin } from './busy.js';
import { mergeProofGently, historyFrom, proofScans } from './proof.js';

const SLOW_EVERY_MS = 60 * 60_000;
const MAX_BACKOFF_MS = 60 * 60_000;
const IDLE_READ_MS = 6 * 60 * 60_000;
const DAILY_MS = 24 * 60 * 60_000;
const WEEK_MS = 7 * DAILY_MS;
const STOPPED_MS = 365 * DAILY_MS; // never on the clock again; Refresh still reads it

/** Two queues, one slot pool: a person's refresh goes ahead of the clock's. */
class Lanes {
  #high = [];
  #low = [];
  active = 0;
  constructor(limit) {
    this.limit = limit;
  }
  get waiting() {
    return this.#high.length + this.#low.length;
  }
  /** Someone asked for one that waits in the clock's queue: it goes ahead. */
  hurry(key) {
    const i = this.#low.findIndex((r) => r.key === key);
    if (i >= 0) this.#high.push(...this.#low.splice(i, 1));
  }
  async run(task, { high = false, key = '' } = {}) {
    if (this.active >= this.limit) await new Promise((resolve) => (high ? this.#high : this.#low).push(Object.assign(resolve, { key })));
    else this.active += 1;
    try {
      return await task();
    } finally {
      const next = this.#high.shift() ?? this.#low.shift();
      if (next) next();
      else this.active -= 1;
    }
  }
}

const HISTORY = 288; // 48 hours at 10 minutes
const SAFE_ID = /^[0-9a-f-]{36}$/;

export class Monitor extends EventEmitter {
  #source;
  #dir;
  #intervalMs;
  #collect;
  #state = new Map();
  #lanes;
  #clients = new Map(); // id → { key, client }: the sign-in token is reused between reads
  #ranges = new Map(); // `${id}|${range}` → { at, key, view | promise }: the tenant tab's longer ranges, for a few minutes
  #vault;
  stats = { reads: 0, failures: 0, lastReadMs: 0, startedAt: new Date().toISOString() };

  /**
   * @param {object} o
   * @param {{ ids(): string[], polled(id): boolean, connection(id): object }} o.source
   */
  constructor({ source, dataDir, intervalMinutes = 10, collectFn = collect, concurrency = Number(process.env.CC_READ_CONCURRENCY) || 5 }) {
    super();
    this.setMaxListeners(0);
    this.#lanes = new Lanes(Math.max(1, concurrency));
    this.#source = source;
    this.#dir = path.join(dataDir, 'snapshots');
    this.#vault = new Vault(dataDir);
    this.#collect = collectFn;
    this.setInterval(intervalMinutes);
    fs.mkdirSync(this.#dir, { recursive: true, mode: 0o700 });
  }

  get intervalMs() {
    return this.#intervalMs;
  }

  setInterval(minutes) {
    this.#intervalMs = Math.min(24 * 60, Math.max(1, Number(minutes) || 10)) * 60_000;
  }

  #entry(id) {
    let entry = this.#state.get(id);
    if (!entry) {
      entry = { snapshot: null, previous: null, error: null, history: [], proof: null, refreshing: null, timer: null, nextAt: null, failures: 0, slowAt: 0 };
      if (SAFE_ID.test(id)) {
        try {
          Object.assign(entry, this.#vault.readJson(path.join(this.#dir, `${id}.json`)), { refreshing: null, timer: null, nextAt: null, slowAt: 0 });
        } catch {}
      }
      this.#state.set(id, entry);
    }
    return entry;
  }

  async #persist(id, entry) {
    if (!SAFE_ID.test(id)) return;
    const done = begin(`tenant read (${this.#source.connection?.(id)?.tenant ?? id}): saving its data`);
    try {
      await this.#write(id, entry);
    } finally {
      done();
    }
  }

  async #write(id, entry) {
    // A snapshot is a cache of what Checkmarx One says: no previous copy is needed, the next read rebuilds it.
    const json = JSON.stringify({ snapshot: entry.snapshot, previous: entry.previous, error: entry.error, history: entry.history, failures: entry.failures, proof: entry.proof, baseline: entry.baseline ?? null });
    const done = begin(`tenant read (${this.#source.connection?.(id)?.tenant ?? id}): encrypting and writing ${(json.length / 1048576).toFixed(1)} MB`);
    try {
      const file = path.join(this.#dir, `${id}.json`);
      await this.#vault.writeFileSoon(file, json);
      // The POV was deleted while its data was being written: nothing of it stays.
      if (this.#state.get(id) !== entry) await fs.promises.rm(file, { force: true });
    } finally {
      done();
    }
  }

  /** The first reads, spread over the interval (at most 10 minutes), the stalest first. */
  start() {
    const ids = this.#source.ids().sort((a, b) => (Date.parse(this.#entry(a).snapshot?.at ?? '') || 0) - (Date.parse(this.#entry(b).snapshot?.at ?? '') || 0));
    const span = Math.min(this.#intervalMs, 10 * 60_000);
    ids.forEach((id, i) => this.schedule(id, Math.round(2000 + (i * span) / Math.max(1, ids.length))));
  }

  /** How the reading is going: for Settings and the health check. */
  load() {
    const entries = [...this.#state.values()];
    const ids = this.#source.ids();
    return { ...this.stats, tenants: ids.length, daily: ids.filter((id) => this.dailyWhy(id)).length, reading: this.#lanes.active, queued: this.#lanes.waiting, limit: this.#lanes.limit, failing: entries.filter((e) => e.error && e.failures).length, intervalMinutes: this.#intervalMs / 60_000 };
  }

  /**
   * How often a tenant is read, by where its POV is:
   *   - running or planned: on the clock (every REFRESH_MINUTES, 30 by default);
   *   - on hold or cancelled: every 3 days, and no more once the tenant is disabled or gone;
   *   - completed, won or lost: not at all until 3 days before its licence ends, then once a day until it is disabled
   *     (the SE is reminded to raise a support case to disable it); never again once it is disabled or gone.
   * Refresh on the POV reads it at any time.
   */
  cadence(id) {
    const entry = this.#entry(id);
    const stage = this.#source.stage?.(id) ?? '';
    const err = entry.error;
    const dead = Boolean(err && (['tenant-disabled', 'tenant-gone'].includes(err.kind) || err.status === 400));
    const refused = Boolean(err && (err.kind === 'key-invalid' || [401, 403].includes(err.status)));
    // Only the licence dates are needed (the whole summary goes through every user and scan of the tenant).
    const end = entry.snapshot?.identity?.license?.end ?? '';
    const now = Date.now();
    if (['completed', 'won', 'lost'].includes(stage) || (!stage && this.#source.closed?.(id) && stage !== 'cancelled')) {
      if (dead || refused) return { mode: 'stopped', why: 'POV finished, tenant disabled', ms: STOPPED_MS };
      if (!end) return { mode: 'expiry', why: 'POV finished: licence end not known, read weekly', ms: WEEK_MS };
      const near = Date.parse(`${end}T00:00:00Z`) - 3 * DAILY_MS;
      if (now < near) return { mode: 'expiry', why: `POV finished: read again near the licence end (${end})`, ms: Math.max(DAILY_MS, near - (Date.parse(entry.snapshot?.at ?? '') || now)) };
      return { mode: 'expiry', why: `POV finished: licence ends ${end}, read daily until the tenant is disabled`, ms: DAILY_MS };
    }
    if (['cancelled', 'on_hold'].includes(stage)) {
      if (dead) return { mode: 'stopped', why: `${stage === 'on_hold' ? 'On hold' : 'Cancelled'}, tenant disabled`, ms: STOPPED_MS };
      return { mode: 'slow', why: `${stage === 'on_hold' ? 'On hold' : 'Cancelled'}: read every 3 days`, ms: 3 * DAILY_MS };
    }
    if (refused) return { mode: 'daily', why: 'key refused', ms: DAILY_MS };
    if (dead) return { mode: 'daily', why: 'tenant disabled or gone', ms: DAILY_MS };
    if (!err && end && Date.parse(end) < now) return { mode: 'daily', why: 'licence ended', ms: DAILY_MS };
    return { mode: 'live', why: '', ms: 0 };
  }

  /** Why a tenant is not read on the clock, or '' when it is. */
  dailyWhy(id) {
    return this.cadence(id).why;
  }

  /** A finished POV's tenant: its licence end and whether it still answers (for the reminder to have it disabled). */
  tenantLife(id) {
    const entry = this.#entry(id);
    const err = entry.error;
    const dead = Boolean(err && (['tenant-disabled', 'tenant-gone'].includes(err.kind) || err.status === 400 || err.kind === 'key-invalid' || [401, 403].includes(err.status)));
    const lic = entry.snapshot?.identity?.license ?? null;
    return { start: lic?.start ?? '', end: lic?.end ?? '', answering: Boolean(entry.snapshot) && !dead, gone: Boolean(err && (['tenant-disabled', 'tenant-gone'].includes(err.kind) || (err.status === 400 && err.kind !== 'key-invalid'))), readAt: entry.error?.at ?? entry.snapshot?.at ?? null };
  }

  #nextDelay(entry, id = null) {
    // Off the clock (finished, on hold, cancelled, a refused key, a disabled tenant): its own pace (cadence above).
    const c = id ? this.cadence(id) : null;
    if (c && c.mode !== 'live') return c.ms;
    if (entry.error) return Math.min(15 * 60_000, this.#intervalMs * 2 ** Math.min(entry.failures, 6));
    if (id && !this.#source.polled(id)) return IDLE_READ_MS;
    // In flight or planned: every interval, quiet or not (the POVs that matter most).
    return this.#intervalMs;
  }

  #clientFor(id, connection) {
    const key = `${connection.apiKey}|${connection.baseUrl}|${connection.iamUrl}`;
    const hit = this.#clients.get(id);
    if (hit?.key === key) return hit.client;
    const client = new CxClient(connection);
    this.#clients.set(id, { key, client });
    return client;
  }

  stop() {
    for (const entry of this.#state.values()) clearTimeout(entry.timer);
  }

  /** Re-time every POV after the interval changed. */
  reschedule() {
    for (const id of this.#source.ids()) this.schedule(id);
  }

  schedule(id, delayMs) {
    const entry = this.#entry(id);
    if (delayMs === undefined || delayMs === null) {
      // What is left of the wait since the last read, so a restart does not read early (or never).
      const lastAt = Date.parse(entry.error?.at ?? entry.snapshot?.at ?? '') || 0;
      const wait = this.#nextDelay(entry, id);
      delayMs = lastAt ? Math.max(5_000, lastAt + wait - Date.now()) : wait;
    }
    clearTimeout(entry.timer);
    entry.nextAt = Date.now() + delayMs;
    // A timer waits at most a day (longer ones overflow): it wakes, sees it is not due, and waits again.
    entry.timer = setTimeout(() => this.refresh(id).catch(() => {}), Math.min(delayMs, DAILY_MS));
    entry.timer.unref?.();
  }

  forget(id) {
    const entry = this.#state.get(id);
    if (entry) clearTimeout(entry.timer);
    this.#state.delete(id);
    this.#clients.delete(id);
    if (SAFE_ID.test(id)) fs.rmSync(path.join(this.#dir, `${id}.json`), { force: true });
    this.emit('update', { id, removed: true });
  }

  refresh(id, { force = false } = {}) {
    const entry = this.#entry(id);
    if (!this.#source.ids().includes(id)) return Promise.resolve(null);
    // Not on the clock (not running, or read once a day): not read before its time, unless someone asks.
    const lastAt = Date.parse(entry.error?.at ?? entry.snapshot?.at ?? '') || 0;
    const wait = this.#nextDelay(entry, id);
    if (!force && wait > this.#intervalMs * 3 && Date.now() - lastAt < wait - 60_000) {
      this.schedule(id);
      return Promise.resolve(entry.snapshot);
    }
    if (force && entry.refreshing) this.#lanes.hurry(id);
    entry.refreshing ??= (async () => {
      this.emit('update', { id, refreshing: true });
      const started = Date.now();
      const name = this.#source.connection?.(id)?.tenant ?? id;
      const done = begin(`tenant read (${name})`);
      try {
        const connection = this.#source.connection(id);
        const slow = force || !entry.snapshot || Date.now() - entry.slowAt >= SLOW_EVERY_MS;
        // The proof record: the whole scan history the first time (or for another tenant), then what is new.
        const sameTenant = entry.proof?.tenant === connection.tenant;
        const snapshot = await this.#lanes.run(() => this.#collect(connection, { client: this.#clientFor(id, connection), previous: entry.snapshot, slow, historyFrom: historyFrom(sameTenant ? entry.proof : null), scope: this.#source.scope?.(id) ?? null }), { high: force });
        const scansOk = !(snapshot.errors ?? []).some((e) => e.part === 'scans');
        const nScans = (snapshot.scans?.length ?? 0) + (snapshot.older?.length ?? 0);
        const merged = begin(`tenant read (${name}): adding ${nScans} scans to its proof record`);
        try {
          entry.proof = await mergeProofGently(sameTenant ? entry.proof : null, [...(snapshot.scans ?? []), ...(snapshot.older ?? [])], { tenant: connection.tenant, at: snapshot.at, complete: scansOk });
        } finally {
          merged();
        }
        delete snapshot.older;
        // The Analytics numbers at the start of the POV (its first answer), to show what changed by the end.
        if (snapshot.analytics && (!entry.baseline || !sameTenant)) entry.baseline = { at: snapshot.at, ...snapshot.analytics };
        if (slow) entry.slowAt = Date.now();
        entry.failures = 0;
        entry.previous = entry.snapshot;
        entry.snapshot = snapshot;
        entry.error = null;
        const f = snapshot.findings;
        entry.history.push({ at: snapshot.at, critical: f?.critical ?? null, high: f?.high ?? null, total: f?.total ?? null, scans24h: summarize(snapshot)?.scans24h ?? 0, running: snapshot.active?.length ?? 0, creditsUsed: snapshot.credits?.used ?? null });
        entry.history = entry.history.slice(-HISTORY);
      } catch (error) {
        entry.failures = (entry.failures ?? 0) + 1;
        this.stats.failures += 1;
        // Since when it fails, and why: the tenant disabled or gone, the key refused, or the tenant unreachable.
        entry.error = { at: new Date().toISOString(), since: entry.error?.since ?? new Date().toISOString(), message: String(error.message ?? error).slice(0, 400), status: error.status ?? 0, kind: error.kind ?? '', failures: entry.failures };
        // A refused key: drop the cached client, so a replaced key is used at once.
        if ([400, 401, 403].includes(error.status)) this.#clients.delete(id);
      } finally {
        this.stats.reads += 1;
        this.stats.lastReadMs = Date.now() - started;
        try {
          await this.#persist(id, entry);
        } catch {}
        entry.refreshing = null;
        done();
        this.schedule(id);
        this.emit('update', { id });
      }
      return entry.snapshot;
    })();
    return entry.refreshing;
  }

  refreshAll(ids = this.#source.ids()) {
    return Promise.all(ids.map((id) => this.refresh(id, { force: this.#source.polled(id) })));
  }

  snapshot(id) {
    return this.#entry(id).snapshot;
  }

  /** Everything the tenant has proven during the POV (engines, scan types, origins, with when and an example). */
  proof(id) {
    return this.#entry(id).proof;
  }

  /** The Analytics numbers now, and at the start of the POV. */
  analytics(id) {
    const e = this.#entry(id);
    return e.snapshot?.analytics ? { now: e.snapshot.analytics, start: e.baseline ?? null } : null;
  }

  /** The proving scans of the whole POV: the record's examples and the latest read's scans. */
  provingSnapshot(id) {
    const e = this.#entry(id);
    if (!e.snapshot && !e.proof) return null;
    const seen = new Set((e.snapshot?.scans ?? []).map((s) => s.id));
    return { ...(e.snapshot ?? {}), scans: [...(e.snapshot?.scans ?? []), ...proofScans(e.proof).filter((s) => !seen.has(s.id))] };
  }

  /** What the dashboards show of one tenant. */
  live(id, now = Date.now()) {
    const entry = this.#entry(id);
    // Worked out once per read and per 30 s: every list, page and count asks for the same tenant again and again.
    const bucket = Math.floor(now / 30_000);
    const memo = entry.memo;
    const summary =
      memo && memo.snapshot === entry.snapshot && memo.previous === entry.previous && memo.bucket === bucket
        ? memo.summary
        : (entry.memo = { snapshot: entry.snapshot, previous: entry.previous, bucket, summary: summarize(entry.snapshot, entry.previous, now) }).summary;
    return {
      health: entry.refreshing && !summary ? 'loading' : healthOf(summary, entry.error, now),
      summary,
      error: entry.error,
      refreshing: Boolean(entry.refreshing),
      nextAt: entry.nextAt ? new Date(entry.nextAt).toISOString() : null,
      daily: this.dailyWhy(id),
      trend: entry.history.slice(-48).map((h) => ({ at: h.at, ch: (h.critical ?? 0) + (h.high ?? 0), scans24h: h.scans24h, running: h.running })),
    };
  }

  history(id) {
    return this.#entry(id).history;
  }

  /**
   * The tenant tab over 30, 60 or 90 days or the tenant's whole history: its scans read from the tenant (a read on its
   * own, not the regular one), kept for 5 minutes or until the next regular read.
   */
  async range(id, range, { povId = id, now = Date.now(), fresh = false } = {}) {
    if (!(range in RANGES)) range = '30';
    const entry = this.#entry(id);
    const connection = this.#source.connection(id);
    const key = `${connection.tenant}|${connection.baseUrl}|${entry.snapshot?.at ?? ''}`;
    const slot = `${id}|${range}`;
    const hit = this.#ranges.get(slot);
    if (!fresh && hit?.key === key && now - hit.at < 5 * 60_000) return hit.promise;
    const from = rangeFrom(range, now);
    const max = range === 'all' || range === '90' ? 20_000 : 5_000;
    const promise = this.#lanes
      .run(() => scansSince(this.#clientFor(id, connection), from, max), { high: true })
      .then((scans) => rangeView(entry.snapshot, scans, { range, from, povId, now, capped: scans.length >= max }));
    this.#ranges.set(slot, { at: now, key, promise });
    promise.catch(() => this.#ranges.delete(slot));
    for (const [k, v] of this.#ranges) if (now - v.at > 10 * 60_000) this.#ranges.delete(k);
    return promise;
  }
}
