import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { buildCustomProgram, readCustomAnswer, suggestInput } from './customRun.js';

// The program is real Python: when Python is on the machine, run it the way the browser's worker does (the harness's run_snippet), otherwise the shape is all that is checked.
const python = (() => { for (const name of ['python3', 'python']) { try { execFileSync(name, ['-c', '1']); return name; } catch { /* try the next */ } } return null; })();
const runIt = (code, input) => {
  const { program } = buildCustomProgram(code, input);
  return JSON.parse(execFileSync(python, ['-I', '-c', 'import sys, json\nsys.path.insert(0, "webapp/public/runner")\nimport harness\nprint(json.dumps(harness.run_snippet(sys.stdin.read())))'], { input: program, encoding: 'utf8' }));
};

test('the program is the learner\'s code, then the runner, and it says how many lines the code has', () => {
  const { program, codeLines } = buildCustomProgram('def f(x):\n    return x + 1\n\n\n', 'f(2)');
  assert.equal(codeLines, 2);
  assert.ok(program.startsWith('def f(x):\n    return x + 1\n\ndef __cw_run'));
  assert.ok(program.includes('__cw_run("f(2)")'));
});

test('what is typed is carried into the program as a string, whatever it holds', () => {
  const input = 'print("a\\nb")\n"""quoted"""\n# it\'s';
  const { program } = buildCustomProgram('x = 1', input);
  assert.ok(program.includes(`__cw_run(${JSON.stringify(input)})`));
});

test('the answer of a run says what was printed and where an error came from', () => {
  assert.deepEqual(readCustomAnswer({ stdout: '3\n', error: null, line: null }, 2), { output: '3', error: null });
  assert.deepEqual(readCustomAnswer({ stdout: '', error: 'ZeroDivisionError: division by zero', line: 2 }, 2), { output: '', error: 'ZeroDivisionError: division by zero (line 2 of your code)' });
  assert.deepEqual(readCustomAnswer({ stdout: 'x', error: 'NameError: name y is not defined', line: 9 }, 2), { output: 'x', error: 'NameError: name y is not defined' });
  assert.deepEqual(readCustomAnswer(null, 2), { output: '', error: null });
});

test('a first function or class in the starting code suggests a line to try', () => {
  assert.equal(suggestInput('def two_sum(nums, target):\n    ...'), 'two_sum(nums, target)');
  assert.equal(suggestInput('def f(a: int, b=2, *rest, **kw):\n    ...'), 'f(a, b)');
  assert.equal(suggestInput('class Library:\n    def __init__(self):\n        ...'), 'x = Library()\nx');
  assert.equal(suggestInput('print(1)'), '');
  assert.equal(suggestInput(undefined), '');
});

test('run for real: the value of the last expression is printed, prints come first, statements work, and errors say where', { skip: python ? false : 'no Python on this machine' }, () => {
  const code = 'def add(a, b):\n    print("adding")\n    return a + b\n';
  assert.deepEqual(runIt(code, 'add(2, 3)'), { stdout: 'adding\n5\n', error: null, line: null });
  assert.equal(runIt(code, 'x = add(1, 1)\nprint(x * 10)').stdout, 'adding\n20\n');
  assert.equal(runIt(code, 'None').stdout, '');
  assert.equal(runIt(code, '[1, 2]').stdout, '[1, 2]\n');
  const bad = runIt('def f():\n    return 1 / 0\n', 'f()');
  assert.match(bad.error, /ZeroDivisionError/);
  assert.equal(bad.line, 2);
  const typo = runIt(code, 'add(1,');
  assert.match(typo.error, /SyntaxError/);
  const after = readCustomAnswer(typo, buildCustomProgram(code, 'add(1,').codeLines);
  assert.doesNotMatch(after.error, /line/);
});
