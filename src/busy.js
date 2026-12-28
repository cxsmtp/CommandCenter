/**
 * What the server is doing, so a stall can say what it was doing at the time.
 *
 * Work is labelled while it runs (each API request, each backup, each tenant read). A sampler wakes every 200 ms; when
 * it wakes more than a second late, the server was blocked, and the work running in that gap (or that ended in it) is
 * recorded with the stall: "blocked 2.2 s while: backup (auto), GET /api/overview". Only in memory: the last 100 stalls.
 */

const live = new Map();
const recent = [];
let seq = 0;
export const stalls = [];

/** Starts a labelled piece of work; call what it returns when it ends. */
export function begin(label) {
  const id = ++seq;
  live.set(id, { label: String(label).slice(0, 160), at: Date.now() });
  return () => {
    const e = live.get(id);
    if (!e) return;
    live.delete(id);
    recent.push({ label: e.label, from: e.at, to: Date.now() });
    if (recent.length > 200) recent.shift();
  };
}

/** Runs fn (sync or async) under a label. */
export function track(label, fn) {
  const end = begin(label);
  try {
    const r = fn();
    if (r && typeof r.then === 'function') return r.finally(end);
    end();
    return r;
  } catch (error) {
    end();
    throw error;
  }
}

/** The work that ran at some point between from and to: still running, or ended in that time. */
export function during(from, to) {
  const out = new Map();
  for (const e of live.values()) if (e.at <= to) out.set(e.label, (out.get(e.label) ?? 0) + 1);
  for (const e of recent) if (e.to >= from && e.from <= to) out.set(e.label, (out.get(e.label) ?? 0) + 1);
  return [...out].map(([label, n]) => (n > 1 ? `${label} (×${n})` : label));
}

/** One stall: when it started, how long, and what ran in it. */
export function noteStall(from, ms) {
  stalls.unshift({ at: new Date(from).toISOString(), ms: Math.round(ms), during: during(from, from + ms) });
  stalls.length = Math.min(stalls.length, 100);
}

let timer = null;
/** The sampler: a stall is a wake-up more than a second late. */
export function startSampler(everyMs = 200, overMs = 1000) {
  if (timer) return;
  let last = Date.now();
  timer = setInterval(() => {
    const now = Date.now();
    const late = now - last - everyMs;
    if (late > overMs) noteStall(last + everyMs, late);
    last = now;
  }, everyMs);
  timer.unref?.();
}
export function stopSampler() {
  clearInterval(timer);
  timer = null;
}

/** The stalls since a time, the longest first; and what they had in common. */
export function stallsSince(sinceMs) {
  const list = stalls.filter((s) => Date.parse(s.at) >= sinceMs);
  const byCause = new Map();
  for (const s of list) for (const c of s.during.length ? s.during : ['nothing Kendra labels (garbage collection, the disk or the machine itself)']) {
    const k = c.replace(/ \(×\d+\)$/, '');
    const e = byCause.get(k) ?? { cause: k, count: 0, longestMs: 0 };
    e.count += 1;
    e.longestMs = Math.max(e.longestMs, s.ms);
    byCause.set(k, e);
  }
  return { list: list.slice().sort((a, b) => b.ms - a.ms), causes: [...byCause.values()].sort((a, b) => b.count - a.count || b.longestMs - a.longestMs) };
}
