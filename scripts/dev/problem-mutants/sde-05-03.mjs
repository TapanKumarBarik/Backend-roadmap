// Mutants for the SDE Program's track 05, lecture 47 problems (scripts/dev/problem-sources/sde-05-03-binary-search-3.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose: `lo = mid + 1` changed to `lo = mid` (the loop never ends where the range cannot shrink, and the harness would wait for 30 s), and a low end of 0 for the books and the
// boards (a limit below the biggest book is a no for the greedy count anyway, so the answer is the same).
export default {
  'allocate-books': [
    ['the book that does not fit is lost', 'load = p', 'load = 0'],
    ['one student too many is an error', 'if students > len(pages):', 'if students >= len(pages):'],
    ['exactly students students are not enough', 'if needed <= students:', 'if needed < students:'],
    ['one student reads everything is not reached', 'lo, hi = max(pages), sum(pages)', 'lo, hi = max(pages), sum(pages) - 1'],
    ['a block of exactly the limit is not allowed', 'if load + p > mid:', 'if load + p >= mid:'],
    ['fewer books than students is not an error', 'return -1', 'return 0'],
  ],
  'painters-partition-problem': [
    ['the unit time is forgotten', 'return lo * unit_time % 10000003', 'return lo % 10000003'],
    ['no modulus', 'return lo * unit_time % 10000003', 'return lo * unit_time'],
    ['a wrong modulus', '% 10000003', '% 10000007'],
    ['more painters than boards is an error', 'lo, hi = max(boards), sum(boards)', 'if painters > len(boards):\n        return -1\n    lo, hi = max(boards), sum(boards)'],
    ['the board that does not fit is lost', 'load = length', 'load = 0'],
    ['exactly painters painters are not enough', 'if needed <= painters:', 'if needed < painters:'],
  ],
  'food-packets-distribution': [
    ['the answer is the first yes', 'return lo - 1', 'return lo'],
    ['the top candidate may be a no', 'lo, hi = 1, max(stocks) + 1', 'lo, hi = 1, max(stocks)'],
    ['exactly people people are impossible', 'if fed < people:', 'if fed <= people:'],
    ['the search starts at 0', 'lo, hi = 1, max(stocks) + 1', 'lo, hi = 0, max(stocks) + 1'],
    ['the packets of a stock are not whole', 'fed += s // mid', 'fed += s / mid'],
  ],
  'aggressive-cows': [
    ['the stalls are not sorted', 'stalls = sorted(stalls)', 'stalls = list(stalls)'],
    ['a distance of exactly d is not allowed', 'if position - last >= mid:', 'if position - last > mid:'],
    ['the answer is the first yes', 'return lo - 1', 'return lo'],
    ['the top candidate may be a no', '// (cows - 1) + 1', '// (cows - 1)'],
    ['exactly cows cows are impossible', 'if placed < cows:', 'if placed <= cows:'],
    ['the last cow is never moved', 'last = position', 'pass'],
  ],
};
