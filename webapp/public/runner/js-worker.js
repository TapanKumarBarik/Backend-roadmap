// The JavaScript runner of the lessons. It lives in a worker of its own, so nothing a learner writes can touch the page or stop it responding, and it is a
// plain file served from this site (never from another). The code does not run in the browser's own JavaScript but in QuickJS, a small engine compiled to
// WebAssembly (quickjs-0.32.0/, MIT, see README.txt), which has no network, no page, no storage and no timers: what a learner writes can print and compute,
// and nothing else. The rules for a run are in js-core.js and the console is js-console.js. A run that takes too long is stopped by the engine, and by the page
// ending the worker if the engine cannot (lib/practice/jsRunner.js).
import { loadQuickJS } from './quickjs-0.32.0/quickjs.mjs';
import { createRunner } from './js-core.js';

let runner = null;
let dead = false; // the engine hit a fatal error (the browser's stack ran out under it): it cannot run anything more, and the page starts a fresh worker

const ready = (async () => {
  const [QuickJS, consoleSource] = await Promise.all([
    loadQuickJS(),
    fetch(new URL('./js-console.js', import.meta.url)).then((res) => {
      if (!res.ok) throw new Error(`js-console.js: ${res.status}`);
      return res.text();
    })
  ]);
  runner = createRunner(QuickJS, consoleSource);
  self.postMessage({ type: 'ready' });
})().catch((error) => {
  self.postMessage({ type: 'broken', message: String((error && error.message) || error) });
  throw error;
});

self.onmessage = async ({ data }) => {
  if (data.type !== 'snippet') return;
  if (dead) { self.postMessage({ type: 'failed', id: data.id, fatal: true, message: 'The JavaScript engine stopped after a fatal error' }); return; }
  try {
    await ready;
    const result = await runner.run(data.code);
    self.postMessage({ type: 'result', id: data.id, result });
  } catch (error) {
    const fatal = !!(error && error.fatal);
    if (fatal) dead = true;
    self.postMessage({ type: 'failed', id: data.id, fatal, message: String((error && error.message) || error), detail: fatal ? String((error.cause && error.cause.message) || error.cause || '') : '' });
  }
};
