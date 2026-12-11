// The words of the pieces of Recursion 1 (lecture 22). Kept apart from the other groups so that the first piece a reader opens loads only the words of its own group.

const fmt = (n) => n.toLocaleString('en-US');

export const PLAY_RECURSION = {
  // a step-through: the calls and returns of a recursive function, and the stack of calls that are waiting
  trace: {
    functions: [
      { id: 'factorial', label: 'factorial(n)', n: 4, min: 0, max: 7, presets: [3, 5, 7] },
      { id: 'digits', label: 'digit_sum(n)', n: 1729, min: 0, max: 99999, presets: [1729, 405, 99999] },
      { id: 'fibonacci', label: 'fib(n)', n: 4, min: 0, max: 6, presets: [3, 4, 6] }
    ],
    choose: 'The function',
    n: 'Its input (n)',
    tryN: 'Try an input',
    unit: 'Step',
    stackLabel: 'The call stack: the calls that are waiting, the newest on top',
    emptyStack: 'no call is waiting',
    meters: { depth: 'calls waiting now', deepest: 'most waiting at once', calls: 'calls so far' },
    frame: { called: 'just called', waits: (child) => `waits for ${child}`, base: (value) => `base case: answers ${value} at once`, returns: (value, expr) => `returns ${value}${expr ? ` (${expr})` : ''}` },
    start: (label) => `${label} will call itself on a smaller input until a call reaches a base case. Each call puts a frame on the stack, and each return takes one off. Step through to watch.`,
    call: (s) => {
      const by = s.stack.length > 1 ? ` by ${s.stack[s.stack.length - 2]}` : '';
      return `${s.label} is called${by}. Its frame goes on top of the stack: ${s.stack.length} call${s.stack.length === 1 ? ' is' : 's are'} waiting.`;
    },
    base: (s) => `${s.label} is a base case: it knows its answer, ${s.value}, without calling anything.`,
    ret: (s) => {
      const to = s.stack.length > 1 ? ` to ${s.stack[s.stack.length - 2]}` : '';
      return `${s.label} returns ${s.value}${s.expr && !/^(the base case|one digit|a base case)$/.test(s.expr) ? ` (${s.expr})` : ''}${to}. Its frame comes off the stack.`;
    },
    done: (s) => `The first call has returned ${fmt(s.value)}. ${fmt(s.calls)} call${s.calls === 1 ? '' : 's'} in all, and at most ${s.deepest} waiting at once.`
  },

  // a playground: how many calls plain recursive Fibonacci makes, against the same function that writes its answers down
  repeats: {
    choose: 'The size',
    n: 'Which Fibonacci number (n)',
    tryN: 'Try a size',
    presets: [5, 10, 20, 30],
    meters: { value: 'fib(n)', plain: 'calls, plain recursion', memo: 'calls, answers written down', ratio: 'times as many calls' },
    chipsLabel: 'How many times each value is asked for in plain recursion',
    tooMany: 'Choose n of 12 or less to list them all.',
    chip: (k, count) => `fib(${k}) × ${count}`,
    summary: (n, run) => {
      if (n < 2) return `fib(${n}) is a base case: one call, nothing to repeat.`;
      const worst = run.asked[1];
      return `Plain recursion calls the function ${fmt(run.plain)} times for fib(${n}). fib(1) alone is asked for ${fmt(worst)} times. Writing each answer down the first time makes it ${fmt(run.memo)} calls.`;
    },
    ratio: (run) => (run.memo ? fmt(Math.round(run.plain / run.memo)) : '1')
  }
};
