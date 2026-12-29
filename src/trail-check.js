/**
 * Whether the audit trail is intact, without making anyone wait for it: every record is checked against the one before
 * it, which takes longer as the log grows (seconds, after months). It runs in its own thread (trail-check-worker.js),
 * one at a time per stream, and the last result is kept for the pages and the health check that show it.
 */
import { Worker } from 'node:worker_threads';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export class TrailCheck {
  #trail;
  #dataDir;
  #last = {};
  #running = {};
  #workers = new Set();
  #stopped = false;

  constructor({ trail, dataDir }) {
    this.#trail = trail;
    this.#dataDir = dataDir;
  }

  #once(stream) {
    // What is waiting to be written is written first: the thread reads the files.
    this.#trail.flush(stream);
    return new Promise((resolve, reject) => {
      const w = new Worker(new URL('./trail-check-worker.js', import.meta.url), { workerData: { dataDir: this.#dataDir, stream } });
      this.#workers.add(w);
      w.unref();
      w.once('message', resolve);
      w.once('error', reject);
      w.once('exit', (code) => {
        this.#workers.delete(w);
        reject(new Error(`the check ended early (${code})`));
      });
    });
  }

  /** Checks the whole stream now; people asking at the same time share one check. */
  run(stream = 'changes') {
    this.#running[stream] ??= (async () => {
      const t0 = Date.now();
      let r;
      // A record being written, or a day being sealed, while the thread reads can look broken: only a break that is
      // still there on a third look is one.
      for (let i = 0; i < 3 && !this.#stopped; i += 1) {
        if (i) await pause(1000);
        r = await this.#once(stream);
        if (r.ok) break;
      }
      if (r) this.#last[stream] = { ...r, at: new Date().toISOString(), ms: Date.now() - t0 };
      return this.#last[stream] ?? null;
    })().finally(() => delete this.#running[stream]);
    return this.#running[stream];
  }

  /** The last result, or null when the first check has not finished. */
  last(stream = 'changes') {
    return this.#last[stream] ?? null;
  }

  /** For a page: the last result at once (checked again behind it when older than maxAgeMs); the first one is waited for a little. */
  async show(stream = 'changes', { maxAgeMs = 10 * 60_000, waitMs = 5000 } = {}) {
    const last = this.last(stream);
    if (last && Date.now() - Date.parse(last.at) < maxAgeMs) return last;
    const next = this.run(stream).catch((error) => {
      console.error(`Audit trail: the check could not run: ${error.message}`);
      return null;
    });
    if (last) return last;
    return (await Promise.race([next, new Promise((r) => setTimeout(() => r(null), waitMs).unref())])) ?? { checking: true };
  }

  stop() {
    this.#stopped = true;
    for (const w of this.#workers) w.terminate();
  }
}
