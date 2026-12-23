// Running the learner's code on an input of their own, in the same worker that judges the tests (a Python problem only: a SQL or Cypher problem is judged on
// its data, there is no "input" to try). The harness's run_snippet runs one piece of code on its own, so the learner's code and what they typed are joined into one
// program: the code first, then a few lines that run what was typed in the code's own namespace and, as a notebook does, print the value of the last expression.
// Nothing about the judge changes. Pure: text in, text out.

/** The name of the program's own function, kept apart from anything a learner may name. */
const ENTRY = '__cw_run';

/**
 * The program to run: `code`, a blank line, then the runner for `input`. `codeLines` is how many lines the learner's own code has, so an error on a later
 * line is known to be in the input and not in the code.
 * @param {string} code
 * @param {string} input
 * @returns {{ program: string, codeLines: number }}
 */
export function buildCustomProgram(code, input) {
  const own = String(code).replace(/\s+$/, '');
  const runner = [
    `def ${ENTRY}(source):`,
    '    import ast as __ast',
    '    try:',
    "        tree = __ast.parse(source, '<your input>')",
    '    except SyntaxError as problem:',
    '        problem.lineno = None  # a line of the input, not of the learner\'s code: the screen must not point at the code',
    '        raise',
    '    last = None',
    '    if tree.body and isinstance(tree.body[-1], __ast.Expr):',
    '        last = __ast.Expression(tree.body.pop().value)',
    "    exec(compile(tree, '<your input>', 'exec'), globals())",
    '    if last is not None:',
    "        value = eval(compile(__ast.fix_missing_locations(last), '<your input>', 'eval'), globals())",
    '        if value is not None:',
    '            print(repr(value))',
    `${ENTRY}(${JSON.stringify(String(input))})`
  ].join('\n');
  return { program: `${own}\n\n${runner}\n`, codeLines: own.split('\n').length };
}

/**
 * What to show for a run_snippet answer ({ stdout, error, line }): `{ output, error }`, where `error` says where the failure was when it is known
 * ("on line 4 of your code"). An error on a line past the learner's code came from the input or the runner, so no line is given.
 * @param {{ stdout: string, error: string | null, line: number | null }} answer
 * @param {number} codeLines
 */
export function readCustomAnswer(answer, codeLines) {
  const output = answer && typeof answer.stdout === 'string' ? answer.stdout.replace(/\n$/, '') : '';
  if (!answer || !answer.error) return { output, error: null };
  const inCode = Number.isInteger(answer.line) && answer.line >= 1 && answer.line <= codeLines;
  return { output, error: inCode ? `${answer.error} (line ${answer.line} of your code)` : answer.error };
}

/**
 * A line to try, written from the starting code: the first `def f(a, b)` becomes `f(a, b)` and a first `class C` becomes `c = C()`. Used as a hint in the empty
 * box, never run. Returns '' when the code names nothing.
 * @param {string} starter
 */
export function suggestInput(starter) {
  const text = String(starter || '');
  const fn = /^def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/m.exec(text);
  if (fn) {
    const args = fn[2].split(',').map((a) => a.split(':')[0].split('=')[0].trim()).filter((a) => a && a !== 'self' && !a.startsWith('*'));
    return `${fn[1]}(${args.join(', ')})`;
  }
  const cls = /^class\s+([A-Za-z_]\w*)/m.exec(text);
  if (cls) return `x = ${cls[1]}()\nx`;
  return '';
}
