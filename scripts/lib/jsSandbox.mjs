// The engine behind the lessons' JavaScript Run button, loaded in Node: the same files the browser's worker (public/runner/js-worker.js) loads, so the
// unit tests and scripts/check/check-js-examples.mjs judge an example the way a reader's browser will.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './config.mjs';

const RUNNER = path.join(ROOT, 'webapp', 'public', 'runner');
const VERSION = 'quickjs-0.32.0';

export const consoleSourcePath = path.join(RUNNER, 'js-console.js');

/** @returns {Promise<{ run: (source: string, limits?: Record<string, number>) => Promise<{ stdout: string, error: string | null, line: number | null, truncated: boolean }> }>} */
export async function loadSandbox() {
  const { loadQuickJS } = await import(pathToFileURL(path.join(RUNNER, VERSION, 'quickjs.mjs')).href);
  const { createRunner } = await import(pathToFileURL(path.join(RUNNER, 'js-core.js')).href);
  const QuickJS = await loadQuickJS({ wasmBinary: fs.readFileSync(path.join(RUNNER, VERSION, 'emscripten-module.wasm')) });
  return createRunner(QuickJS, fs.readFileSync(consoleSourcePath, 'utf8'));
}
