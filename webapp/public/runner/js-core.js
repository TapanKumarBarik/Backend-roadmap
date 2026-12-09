// What running a JavaScript example is: the code goes into QuickJS (a small JavaScript engine compiled to WebAssembly, quickjs-0.32.0/), which has no network,
// no page, no storage and no timers, only the language itself and the `console` that js-console.js builds. The worker (js-worker.js) runs this file in the
// browser and scripts/dev/run-js-examples.mjs (and the unit test) run it with Node, so a lesson's example is judged by the same code in both places.
//
// run(source) resolves { stdout, error, line, truncated }: `error` is null when the code ran to the end, `line` is the line of the program where it stopped.
// It rejects with an error whose `fatal` is true when the engine itself stopped (the browser ran out of stack under it, or it aborted): it can run nothing
// more, and whoever holds it must start a fresh one.

/** Limits of one run. The page also ends the worker when a run takes much longer (lib/practice/jsRunner.js), which is what stops a loop the engine cannot interrupt. */
// stackBytes is deliberately small: the engine counts its own stack, but the browser limits the real one (about a megabyte, differently in each), and when the
// real one runs out first the engine is left broken. In a Chromium worker 256 KB (about 1,500 nested calls) already breaks it and 192 KB does not; 128 KB (about 700 plain
// calls) is the middle: the deepest lecture example needs more than 96 KB (scripts/check/check-js-examples.mjs fails the build if one outgrows it). The odd program can still
// break the engine whatever the number (JSON.stringify of something 100,000 levels deep is not counted by the engine); the page then says so and starts a fresh worker.
export const LIMITS = { timeoutMs: 8000, memoryBytes: 128 * 1024 * 1024, stackBytes: 128 * 1024, outputChars: 200000 };

/**
 * @param {any} QuickJS the module from newQuickJSWASMModuleFromVariant
 * @param {string} consoleSource the text of js-console.js
 */
export function createRunner(QuickJS, consoleSource) {
  /** @param {string} source @param {Partial<typeof LIMITS>} [limits] */
  async function run(source, limits = {}) {
    const { timeoutMs, memoryBytes, stackBytes, outputChars } = { ...LIMITS, ...limits };
    const runtime = QuickJS.newRuntime();
    runtime.setMemoryLimit(memoryBytes);
    runtime.setMaxStackSize(stackBytes);
    const deadline = Date.now() + timeoutMs;
    let timedOut = false;
    runtime.setInterruptHandler(() => {
      if (Date.now() > deadline) { timedOut = true; return true; }
      return false;
    });
    const vm = runtime.newContext();
    let stdout = '';
    let truncated = false;
    let error = null;
    let line = null;
    let fatal = null;
    try {
      const write = vm.newFunction('write', (text) => {
        if (stdout.length >= outputChars) { truncated = true; throw new Error('too much output'); }
        stdout += vm.getString(text);
      });
      const install = vm.unwrapResult(vm.evalCode(consoleSource, 'console.js'));
      vm.unwrapResult(vm.callFunction(install, vm.undefined, write, vm.global)).dispose();
      install.dispose();
      write.dispose();

      const result = vm.evalCode(source, 'example.js');
      if (result.error) {
        error = describe(vm.dump(result.error));
        line = lineOf(vm.dump(result.error));
        result.error.dispose();
      } else {
        result.value.dispose();
        // Promises: let what was waiting run (there are no timers, so this is the whole of it).
        for (let i = 0; i < 1000 && runtime.hasPendingJob(); i++) {
          const jobs = runtime.executePendingJobs();
          if (jobs.error) { error = describe(vm.dump(jobs.error)); line = lineOf(vm.dump(jobs.error)); jobs.error.dispose(); break; }
        }
      }
    } catch (e) {
      if (isFatal(e)) fatal = e;
      else error = describe({ name: 'Error', message: e && e.message ? e.message : String(e) });
    } finally {
      try {
        vm.dispose();
        runtime.dispose();
      } catch (e) {
        if (isFatal(e)) fatal = fatal || e;
      }
    }
    if (fatal) throw Object.assign(new Error('The JavaScript engine stopped after a fatal error'), { fatal: true, cause: fatal });
    if (timedOut) error = `Stopped: the program ran for more than ${timeoutMs >= 1000 ? Math.round(timeoutMs / 1000) : timeoutMs / 1000} seconds`;
    else if (truncated) error = 'Stopped: the program printed too much';
    return { stdout, error, line, truncated };
  }
  return { run };
}

/** What the engine or the browser throws when the engine can no longer be used. */
function isFatal(e) {
  return (typeof WebAssembly !== 'undefined' && e instanceof WebAssembly.RuntimeError) || /Aborted\(|Maximum call stack size exceeded|memory access out of bounds|unreachable/i.test(String(e && e.message));
}

function describe(thrown) {
  if (thrown && typeof thrown === 'object' && 'message' in thrown) return `${thrown.name || 'Error'}: ${thrown.message}`;
  if (typeof thrown === 'string') return `Uncaught ${JSON.stringify(thrown)}`;
  return `Uncaught ${String(thrown)}`;
}

function lineOf(thrown) {
  const stack = thrown && typeof thrown === 'object' ? String(thrown.stack || '') : '';
  const match = /example\.js:(\d+)/.exec(stack);
  return match ? Number(match[1]) : null;
}
