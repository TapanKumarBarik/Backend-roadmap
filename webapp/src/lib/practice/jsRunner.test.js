// What a run of a lesson's JavaScript example is (public/runner/js-core.js), with the same engine files the browser's worker loads (scripts/lib/jsSandbox.mjs).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadSandbox } from '../../../../scripts/lib/jsSandbox.mjs';

let run;
before(async () => { ({ run } = await loadSandbox()); });

test('a program prints what Node would print, and says nothing went wrong', async () => {
  const r = await run('const a = [3, 1, 2].sort();\nconsole.log(a, { total: 2n ** 70n }, "done");\nconsole.log((1234567.5).toLocaleString("en-US"));');
  assert.equal(r.stdout, '[ 1, 2, 3 ] { total: 1180591620717411303424n } done\n1,234,567.5\n');
  assert.equal(r.error, null);
  assert.equal(r.line, null);
});

test('an error stops the program, keeps what it printed, and names the line', async () => {
  const r = await run('console.log("before");\nfunction f(o) { return o.x; }\nf(null);\nconsole.log("after");');
  assert.equal(r.stdout, 'before\n');
  assert.match(r.error, /^TypeError: /);
  assert.equal(r.line, 2);
  const thrown = await run('console.log(1);\nthrow new RangeError("too big");');
  assert.equal(thrown.error, 'RangeError: too big');
  assert.equal(thrown.line, 2);
  assert.match((await run('let x = ;')).error, /^SyntaxError: /);
});

test('a program that never ends is stopped, and the engine can run the next one', async () => {
  const stopped = await run('let n = 0;\nwhile (true) { n++; }', { timeoutMs: 300 });
  assert.match(stopped.error, /^Stopped: the program ran for more than 0.3 seconds/);
  assert.equal((await run('console.log("still works")')).stdout, 'still works\n');
});

test('a program that uses too much memory, or prints too much, is stopped', async () => {
  const memory = await run('const keep = []; while (true) keep.push(new Array(10000).fill(1));', { memoryBytes: 16 * 1024 * 1024, timeoutMs: 5000 });
  assert.match(memory.error, /out of memory/);
  const loud = await run('for (;;) console.log("x".repeat(1000));');
  assert.equal(loud.truncated, true);
  assert.match(loud.error, /printed too much/);
  assert.ok(loud.stdout.length < 400000);
});

test('calling itself too deeply is a JavaScript error the program can catch, not the end of the engine', async () => {
  const r = await run('let depth = 0;\nfunction down() { depth++; down(); }\ntry { down(); } catch (e) { console.log(e.name, depth > 500); }');
  assert.equal(r.error, null);
  assert.match(r.stdout, /^InternalError true\n$/);
  assert.equal((await run('console.log("next")')).stdout, 'next\n', 'and the next run works');
});

test('the program can reach nothing but the language: no page, network, files, timers or modules', async () => {
  const r = await run(['window', 'document', 'fetch', 'XMLHttpRequest', 'WebSocket', 'localStorage', 'process', 'require', 'setTimeout', 'importScripts', 'self', 'navigator', 'indexedDB']
    .map((name) => `console.log("${name}", typeof ${name});`).join('\n'));
  for (const line of r.stdout.trim().split('\n')) assert.match(line, / undefined$/, line);
});

test('runs do not share anything', async () => {
  await run('globalThis.leak = 41; var shared = 1;');
  assert.equal((await run('console.log(typeof leak, typeof shared)')).stdout, 'undefined undefined\n');
});

test('what a promise was waiting for runs before the program is over', async () => {
  const r = await run('Promise.resolve(5).then((v) => console.log("later", v));\nconsole.log("first");');
  assert.equal(r.stdout, 'first\nlater 5\n');
});

test('console.error and console.warn print too, console.group indents, and %s %d fill in values', async () => {
  const r = await run('console.error("bad");\nconsole.group("outer");\nconsole.log("inner %s is %d", "x", 3);\nconsole.groupEnd();\nconsole.log("flat");');
  assert.equal(r.stdout, 'bad\nouter\n  inner x is 3\nflat\n');
});
