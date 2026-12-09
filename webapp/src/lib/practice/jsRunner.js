// Runs a JavaScript example from a lesson, in the browser, on the spot. The work is done by a web worker that holds QuickJS, a small JavaScript engine compiled to
// WebAssembly (public/runner/js-worker.js), so what a learner writes cannot reach the page, the network or their storage, and nothing they write leaves their
// machine. The worker is shared by every example (lib/practice/workerClient.js): started on the first Run, ended a minute after the last one finishes.
//
// A run that takes longer than JS_RUNNER.timeoutMs is stopped by ending the worker, which is the only way to stop code the engine could not interrupt; a fresh
// worker is started at once for the next run.
import { JS_RUNNER } from '../../config/code.js';
import { createWorkerClient } from './workerClient.js';

const client = createWorkerClient({ url: JS_RUNNER.worker, module: true, idleStopMs: JS_RUNNER.idleStopMs });

/**
 * Runs a piece of JavaScript from a lesson on its own: { stdout, error, line } (public/runner/js-core.js; `error` is null when it ran to the end).
 * Rejects with a RunnerError (lib/practice/workerClient.js).
 * @param {{ code: string, timeoutMs?: number }} job
 * @returns {Promise<{ stdout: string, error: string | null, line: number | null, truncated: boolean }>}
 */
export async function runJsSnippet({ code, timeoutMs = JS_RUNNER.timeoutMs }) {
  const release = client.acquire();
  try {
    return await client.call({ type: 'snippet', code }, { timeoutMs });
  } finally {
    release();
  }
}
