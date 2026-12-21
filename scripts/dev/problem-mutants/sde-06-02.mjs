// Mutants for the SDE Program's track 06, lecture 61 problems (scripts/dev/problem-sources/sde-06-02-queues-and-deques.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly.
export default {
  'parking-ice-cream-truck': [
    ['the front is never dropped when it leaves the window', 'if dq[0] <= i - b:', 'if False:'],
    ['the front is dropped one step too late', 'if dq[0] <= i - b:', 'if dq[0] < i - b:'],
    ['the front is dropped one step too early', 'if dq[0] <= i - b:', 'if dq[0] <= i - b + 1:'],
    ['nothing is ever dropped from the back', 'while dq and a[dq[-1]] <= v:', 'while False:'],
    ['the smaller are kept and the larger dropped', 'while dq and a[dq[-1]] <= v:', 'while dq and a[dq[-1]] >= v:'],
    ['the first window is answered too late', 'if i >= b - 1:', 'if i >= b:'],
    ['the first window is answered too early', 'if i >= b - 1:', 'if i >= b - 2:'],
    ['the answer is read from the back', 'out.append(a[dq[0]])', 'out.append(a[dq[-1]])'],
    ['the front is dropped from the wrong end', 'dq.popleft()', 'dq.pop()'],
  ],
  'sum-of-min-and-max': [
    ['the smallest is left out', ' + a[small[0]]) % mod', ') % mod'],
    ['the largest is left out', 'total + a[big[0]] + a[small[0]]', 'total + a[small[0]]'],
    ['the smallest is subtracted', 'a[big[0]] + a[small[0]]', 'a[big[0]] - a[small[0]]'],
    ['the deque for the smallest drops the wrong way', 'while small and a[small[-1]] >= v:', 'while small and a[small[-1]] <= v:'],
    ['the deque for the largest drops the wrong way', 'while big and a[big[-1]] <= v:', 'while big and a[big[-1]] >= v:'],
    ['the front of the deque for the smallest is never dropped', 'if small[0] <= i - b:', 'if False:'],
    ['the front of the deque for the largest is never dropped', 'if big[0] <= i - b:', 'if False:'],
    ['no modulo', '% mod\n    return total', '\n    return total'],
    ['the wrong modulus', '10 ** 9 + 7', '10 ** 9 + 9'],
    ['the first window is answered too late', 'if i >= b - 1:', 'if i >= b:'],
    ['the largest is dropped from the front when it has left the window by one more', 'if big[0] <= i - b:', 'if big[0] <= i - b + 1:'],
  ],
  'unique-letter': [
    ['only one repeated letter is dropped from the front', 'while queue and count[queue[0]] > 1:', 'if queue and count[queue[0]] > 1:'],
    ['a letter is dropped only when it has repeated twice', 'count[queue[0]] > 1', 'count[queue[0]] > 2'],
    ['the answer is read from the back', 'out.append(queue[0] if queue else "#")', 'out.append(queue[-1] if queue else "#")'],
    ['the wrong sign for none', '"#"', '"?"'],
    ['the letter is not counted', 'count[ch] = count.get(ch, 0) + 1', 'count[ch] = count.get(ch, 0)'],
    ['the letter is not put in the queue', 'queue.append(ch)', 'pass'],
    ['the last answer is dropped', 'return "".join(out)', 'return "".join(out[:-1])'],
    ['the letters are dropped from the back', 'queue.popleft()', 'queue.pop()'],
  ],
};
