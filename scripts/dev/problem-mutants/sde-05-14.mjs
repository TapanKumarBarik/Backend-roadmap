// Mutants for the SDE Program's track 05, lecture 58 problems (scripts/dev/problem-sources/sde-05-14-trees-1.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly.
export default {
  'nodes-count': [
    ['the root is not counted', 'count = 0\n    stack', 'count = -1\n    stack'],
    ['a count of 2 for each node', 'count += 1', 'count += 2'],
    ['the left child is never visited', 'if node.left:\n            stack.append(node.left)\n        if node.right', 'if node.right'],
    ['the right child is never visited', 'if node.right:\n            stack.append(node.right)', 'pass'],
    ['an empty tree has one node', 'stack = [root] if root else []', 'stack = [root]'],
  ],
  'nodes-sum': [
    ['the value is added twice', 'total += node.val', 'total += 2 * node.val'],
    ['the left child is never visited', 'if node.left:\n            stack.append(node.left)\n        if node.right', 'if node.right'],
    ['the right child is never visited', 'if node.right:\n            stack.append(node.right)', 'pass'],
    ['only the positive values are added', 'total += node.val', 'total += max(node.val, 0)'],
    ['the root is added twice', 'total = 0', 'total = root.val if root else 0'],
  ],
  'tree-height': [
    ['the empty tree has height 0', 'return -1', 'return 0'],
    ['the root has depth 1', 'stack = [(root, 0)]', 'stack = [(root, 1)]'],
    ['the left child is never visited', 'if node.left:\n            stack.append((node.left, depth + 1))\n        if node.right', 'if node.right'],
    ['the right child is never visited', 'if node.right:\n            stack.append((node.right, depth + 1))', 'pass'],
    ['the depth of the left child does not grow', 'stack.append((node.left, depth + 1))', 'stack.append((node.left, depth))'],
    ['the last depth, not the largest', 'best = max(best, depth)', 'best = depth'],
  ],
  'nodes-max': [
    ['the start is 0', 'best = root.val', 'best = 0'],
    ['the smallest value, not the largest', 'if node.val > best:', 'if node.val < best:'],
    ['the left child is never visited', 'if node.left:\n            stack.append(node.left)\n        if node.right', 'if node.right'],
    ['the right child is never visited', 'if node.right:\n            stack.append(node.right)', 'pass'],
  ],
  'preorder-traversal': [
    ['the left child is pushed first', 'if node.right:\n            stack.append(node.right)\n        if node.left:\n            stack.append(node.left)', 'if node.left:\n            stack.append(node.left)\n        if node.right:\n            stack.append(node.right)'],
    ['the left child is never visited', 'if node.left:\n            stack.append(node.left)', 'pass'],
    ['the right child is never visited', 'if node.right:\n            stack.append(node.right)', 'pass'],
    ['the answer is reversed', 'return out', 'return out[::-1]'],
  ],
  'inorder-traversal': [
    ['the node is added when it is pushed', 'stack.append(cur)\n            cur = cur.left', 'out.append(cur.val)\n            stack.append(cur)\n            cur = cur.left'],
    ['the right child is never visited', 'cur = cur.right', 'cur = None'],
    ['the loop stops when there is no current node', 'while cur or stack:', 'while cur:'],
    ['the answer is reversed', 'return out', 'return out[::-1]'],
    ['the right side goes first', 'cur = cur.left\n        cur = stack.pop()', 'cur = cur.right\n        cur = stack.pop()'],
  ],
  'postorder-traversal': [
    ['the answer is not reversed', 'return out[::-1]', 'return out'],
    ['the right child is pushed first', 'if node.left:\n            stack.append(node.left)\n        if node.right:\n            stack.append(node.right)', 'if node.right:\n            stack.append(node.right)\n        if node.left:\n            stack.append(node.left)'],
    ['the left child is never visited', 'if node.left:\n            stack.append(node.left)', 'pass'],
    ['the right child is never visited', 'if node.right:\n            stack.append(node.right)', 'pass'],
  ],
};
