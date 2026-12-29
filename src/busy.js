/**
 * What the server is doing, so a stall can say what it was doing at the time.
 *
 * Work is labelled while it runs (each API request, each backup, each tenant read). A sampler wakes every 200 ms; when
 * it wakes more than a second late, the server was blocked, and the work running in that gap (or that ended in it) is
 * recorded with the stall: "blocked 2.2 s while: backup (auto), GET /api/overview". Only in memory: the last 100 stalls.
 */

import os from 'node:os';
import v8 from 'node:v8';
import { PerformanceObserver, performance } from 'node:perf_hooks';

const live = new Map();
// Garbage collections Node reports (start, end in ms since 1970), the last 200: a stall that overlaps one says so.
const gcs = [];
let gcObserver = null;
function watchGc() {
  if (gcObserver) return;
  try {
    gcObserver = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        const from = performance.timeOrigin + e.startTime;
        gcs.push({ from, to: from + e.duration, ms: e.duration });
      }
      if (gcs.length > 200) gcs.splice(0, gcs.length - 200);
    });
    gcObserver.observe({ entryTypes: ['gc'] });
  } catch {
    gcObserver = null;
  }
}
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
    recent.push({ label: e.label, from: e.at, to: Date.now(), heldMs: e.heldMs ?? 0 });
    if (recent.length > 200) recent.shift();
  };
}

/** Runs fn (sync or async) under a label. */
export function track(label, fn) {
  const end = begin(label);
  const mine = live.get(seq);
  try {
    const r = fn();
    // How long it kept the server to itself before giving it back: what tells the cause of a stall from a bystander.
    if (mine) mine.heldMs = Date.now() - mine.at;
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

/** The work that itself held the server for most of that time: the cause, when there is one. */
function holders(from, ms) {
  return [...new Set([...live.values()].map((e) => ({ ...e, from: e.at })).concat(recent).filter((e) => (e.heldMs ?? 0) >= ms * 0.6 && e.from <= from + ms && e.from + e.heldMs >= from).map((e) => e.label))];
}

const MB = (n) => Math.round(n / 1048576);
/**
 * One stall: when it started, how long, and what ran in it. `cpuMs` is the CPU time Kendra itself used in that time
 * (when known): far less than the stall means the machine gave Kendra no CPU (another program, too little CPU, or
 * memory being swapped to disk).
 */
export function noteStall(from, ms, { cpuMs = null } = {}) {
  // What only happened to run at the same time is left out when the work that held the server is known.
  const held = holders(from, ms);
  const what = held.length ? held : during(from, from + ms);
  const gc = gcs.filter((g) => g.to >= from && g.from <= from + ms).reduce((t, g) => t + g.ms, 0);
  let mem = null;
  let machine = null;
  try {
    const m = process.memoryUsage();
    mem = { heapMb: MB(m.heapUsed), rssMb: MB(m.rss), limitMb: MB(v8.getHeapStatistics().heap_size_limit) };
    machine = { load: Math.round(os.loadavg()[0] * 10) / 10, cpus: os.cpus().length || 1, freeMb: MB(os.freemem()), totalMb: MB(os.totalmem()) };
  } catch {}
  if (gc >= 100) what.push(`garbage collection ${(gc / 1000).toFixed(1)} s (memory in use ${mem ? `${mem.heapMb} MB, ${mem.rssMb} MB in all` : 'unknown'})`);
  if (cpuMs !== null && cpuMs < ms * 0.4) what.push(`the machine: Kendra got the CPU for only ${Math.round((100 * cpuMs) / ms)}% of that time (another program, too little CPU, or memory swapped to disk)`);
  else if (cpuMs !== null && !what.length) what.push('work in Kendra that has no label yet (Kendra was running all that time)');
  stalls.unshift({ at: new Date(from).toISOString(), ms: Math.round(ms), during: what, cpuMs: cpuMs === null ? null : Math.round(cpuMs), gcMs: Math.round(gc), mem, machine });
  stalls.length = Math.min(stalls.length, 100);
}

let timer = null;
/** The sampler: a stall is a wake-up more than a second late. */
export function startSampler(everyMs = 200, overMs = 1000) {
  if (timer) return;
  watchGc();
  let last = Date.now();
  let lastCpu = process.cpuUsage();
  timer = setInterval(() => {
    const now = Date.now();
    const cpu = process.cpuUsage();
    const late = now - last - everyMs;
    if (late > overMs) noteStall(last + everyMs, late, { cpuMs: (cpu.user - lastCpu.user + cpu.system - lastCpu.system) / 1000 });
    last = now;
    lastCpu = cpu;
  }, everyMs);
  timer.unref?.();
}
export function stopSampler() {
  clearInterval(timer);
  timer = null;
  gcObserver?.disconnect();
  gcObserver = null;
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

const sec = (ms) => `${(ms / 1000).toFixed(1)} s`;
/**
 * What most likely went wrong in one stall, in plain words, from what was measured: memory clean-up, a machine that
 * gave Kendra no CPU, or a named piece of work.
 */
export function explain(st) {
  const m = st.mem;
  const k = st.machine;
  const full = m && m.limitMb ? m.heapMb / m.limitMb : 0;
  const share = st.cpuMs === null || st.cpuMs === undefined ? null : st.cpuMs / Math.max(1, st.ms);
  const busyBox = k && k.load > k.cpus;
  const lowMem = k && k.totalMb && k.freeMb / k.totalMb < 0.1;
  const isWork = (d) => !d.startsWith('garbage') && !d.startsWith('the machine') && !d.startsWith('work in Kendra');
  if (st.gcMs >= st.ms * 0.5)
    return `Memory clean-up (garbage collection) took ${sec(st.gcMs)} of the ${sec(st.ms)}. ${full > 0.7 ? `Kendra's memory was nearly full (${m.heapMb} of ${m.limitMb} MB): give the container more memory.` : `Kendra held ${m?.heapMb ?? '?'} MB at the time; something made a lot of short-lived data${st.during.some(isWork) ? ` (what ran: ${st.during.filter(isWork).join(', ')})` : ''}.`}`;
  if (share !== null && share < 0.4)
    return `The machine did not give Kendra the CPU: Kendra ran for only ${sec(st.cpuMs)} of the ${sec(st.ms)}.${busyBox ? ` The machine was overloaded (load ${k.load} on ${k.cpus} CPU${k.cpus === 1 ? '' : 's'}): something else on it is using the CPU, or it needs more CPU.` : ''}${lowMem ? ` Free memory was low (${k.freeMb} of ${k.totalMb} MB), so memory was probably being swapped to disk: give it more memory.` : ''}${!busyBox && !lowMem ? ' The machine looked quiet, so this is usually the host pausing the container (a busy VM host, or a CPU limit on the container).' : ''}`;
  const named = st.during.filter(isWork);
  if (named.length) return `Kendra itself was busy for the whole time with: ${named.join(', ')}. That is the work to make faster.`;
  if (st.gcMs >= 100) return `Memory clean-up (garbage collection) took ${sec(st.gcMs)} of it, and the rest was work in Kendra that has no label yet.`;
  return 'Kendra was running the whole time, but on work that has no label yet: send this report so it can be labelled.';
}

/** One stall as one technical line to copy to whoever looks after Kendra. */
export function stallLine(st) {
  const m = st.mem ?? {};
  const k = st.machine ?? {};
  return `${st.at} ${st.ms}ms cpu=${st.cpuMs ?? '?'}ms gc=${st.gcMs ?? 0}ms heap=${m.heapMb ?? '?'}/${m.limitMb ?? '?'}MB rss=${m.rssMb ?? '?'}MB load=${k.load ?? '?'}/${k.cpus ?? '?'}cpu free=${k.freeMb ?? '?'}/${k.totalMb ?? '?'}MB during=[${(st.during ?? []).join(' | ')}]`;
}
