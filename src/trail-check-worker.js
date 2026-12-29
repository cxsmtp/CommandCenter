/**
 * Checks one stream of the audit trail from its first record to its last, in a thread of its own (trail-check.js), so
 * the server keeps answering however long the log has become. It only reads the files.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { Vault } from './vault.js';
import { Trail } from './trail.js';

const trail = new Trail({ dataDir: workerData.dataDir, vault: new Vault(workerData.dataDir) });
const result = trail.verify(workerData.stream);
trail.stop();
parentPort.postMessage(result);
