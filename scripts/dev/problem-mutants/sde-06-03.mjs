// Day 64. Check structural constraints and the boundaries of each search.
export default {
  'sorted-array-to-balanced-bst': [
    ['missing leaf', 'lo >= hi', 'lo + 1 >= hi'],
    ['skipped next key', 'mid + 1, hi', 'mid + 2, hi'],
    ['unbalanced splits', 'mid = (lo + hi) // 2', 'mid = lo if hi - lo <= 10 else (lo + hi) // 2']
  ],
  'floor-and-ceil-in-bst': [
    ['miss exact match', 'lo = hi = x', 'hi = x'],
    ['lose floor', 'lo = node.val', 'lo = None'],
    ['reverse pair', '(lo, hi)', '(hi, lo)']
  ],
  'check-for-bst-with-one-child': [
    ['admit duplicates', 'low < child < high', 'low <= child <= high'],
    ['forget upper bound', 'low < child < high', 'low < child'],
    ['forget lower bound', 'low < child < high', 'child < high']
  ],
  'common-nodes-in-two-bst': [
    ['count instead of sum', 'total += x', 'total += 1'],
    ['stop at zero', 'x is not None and y is not None', 'x and y'],
    ['ignore negatives', 'total += x', 'total += max(0, x)']
  ],
  'bst-nodes-in-a-range': [
    ['open left end', 'low <= node.val', 'low < node.val'],
    ['open right end', 'node.val <= high', 'node.val < high'],
    ['skip right subtree', 'node.val < high and node.right', 'False']
  ]
};
