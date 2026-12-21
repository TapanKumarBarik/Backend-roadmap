// Mutants for the SDE Program's track 06, lecture 60 problems (scripts/dev/problem-sources/sde-06-01-queues.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly.
export default {
  'n-integers-containing-only-1-2-3': [
    ['the children go in in the wrong order', 'queue.append(x * 10 + 1)\n        queue.append(x * 10 + 2)\n        queue.append(x * 10 + 3)', 'queue.append(x * 10 + 3)\n        queue.append(x * 10 + 2)\n        queue.append(x * 10 + 1)'],
    ['no number ends in 3 below the first three', 'queue.append(x * 10 + 3)', 'pass'],
    ['no number ends in 1', 'queue.append(x * 10 + 1)', 'pass'],
    ['the queue starts without 3', 'deque([1, 2, 3])', 'deque([1, 2])'],
    ['one number too many', 'while len(out) < a:', 'while len(out) <= a:'],
    ['a stack, not a queue', 'queue.popleft()', 'queue.pop()'],
  ],
  'perfect-numbers': [
    ['no mirror image', 'return half + half[::-1]', 'return half'],
    ['a middle digit, so the length is odd', 'return half + half[::-1]', 'return half + half[-2::-1]'],
    ['the half is repeated, not mirrored', 'return half + half[::-1]', 'return half + half'],
    ['one half too far', 'for _ in range(a - 1):', 'for _ in range(a):'],
    ['one half too few', 'for _ in range(a - 1):', 'for _ in range(a - 2):'],
    ['a 2 before a 1', 'queue.append(half + "1")\n        queue.append(half + "2")', 'queue.append(half + "2")\n        queue.append(half + "1")'],
    ['the queue starts with 2 before 1', 'deque(["1", "2"])', 'deque(["2", "1"])'],
  ],
  'task-scheduling': [
    ['running a task costs nothing', '        queue.popleft()\n        time += 1', '        queue.popleft()'],
    ['moving a task costs nothing', 'queue.append(queue.popleft())\n            time += 1', 'queue.append(queue.popleft())'],
    ['the wanted task is never looked for', 'while queue[0] != want:', 'while False:'],
    ['a task stays in the queue after it is run', '        queue.popleft()\n        time += 1', '        time += 1'],
    ['a moved task is dropped, not put at the back', 'queue.append(queue.popleft())', 'queue.popleft()'],
    ['the first unit is not counted', 'time = 0\n    for want in b:', 'time = -1\n    for want in b:'],
  ],
  'reversing-elements-of-queue': [
    ['the rest is not sent round to the back', 'for _ in range(len(a) - b):\n        queue.append(queue.popleft())', 'pass'],
    ['one item too few is reversed', 'for _ in range(b):\n        stack.append(queue.popleft())', 'for _ in range(max(b - 1, 0)):\n        stack.append(queue.popleft())'],
    ['the stack is read from the bottom', 'queue.append(stack.pop())', 'queue.append(stack.pop(0))'],
    ['the rest goes round once too often', 'for _ in range(len(a) - b):', 'for _ in range(len(a) - b + 1):'],
    ['the rest goes round once too seldom', 'for _ in range(len(a) - b):', 'for _ in range(max(len(a) - b - 1, 0)):'],
  ],
};
