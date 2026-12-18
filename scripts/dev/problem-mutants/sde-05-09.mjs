// Mutants for the SDE Program's track 05, lecture 53 problems (scripts/dev/problem-sources/sde-05-09-linked-list-1.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly.
export default {
  'delete-middle-node': [
    ['a one-node list is not emptied', 'if head.next is None:\n        return None', 'if head.next is None:\n        return head'],
    ['the first middle of two is removed', 'while fast is not None and fast.next is not None:', 'while fast.next is not None and fast.next.next is not None:'],
    ['the node after the middle is removed', 'before.next = slow.next', 'before.next = slow.next.next if slow.next else None'],
    ['the middle is not removed', 'before.next = slow.next', 'before.next = slow'],
    ['the fast pointer moves one node', 'fast = fast.next.next', 'fast = fast.next'],
    ['the slow pointer does not move', 'slow = slow.next', 'slow = slow'],
    ['before is not behind', 'before = slow', 'before = fast'],
  ],
  'reverse-linked-list-between': [
    ['no dummy: the walk is one short', 'for _ in range(left - 1):', 'for _ in range(left - 2):'],
    ['one node too few is flipped', 'for _ in range(right - left + 1):', 'for _ in range(right - left):'],
    ['one node too many is flipped', 'for _ in range(right - left + 1):', 'for _ in range(right - left + 2):'],
    ['the end is not joined', 'before.next.next = cur', 'pass'],
    ['the front is not joined', 'before.next = prev', 'pass'],
    ['the head is returned, not the dummy next', 'return dummy.next', 'return head'],
    ['the rest is lost in the flip', 'nxt = cur.next\n        cur.next = prev', 'nxt = None\n        cur.next = prev'],
    ['the joins are in the wrong order', 'before.next.next = cur\n    before.next = prev', 'before.next = prev\n    before.next.next = cur'],
  ],
  'k-reverse-linked-list': [
    ['a short last group is reversed too', 'for _ in range(n // k):', 'for _ in range((n + k - 1) // k):'],
    ['the last whole group is missed', 'for _ in range(n // k):', 'for _ in range(n // k - 1):'],
    ['the group is joined to the wrong node', 'first.next = cur', 'first.next = None'],
    ['the next group starts at the wrong node', 'before = first', 'before = prev'],
    ['the part before is not joined', 'before.next = prev', 'pass'],
    ['one node too few in a group', 'for _ in range(k):', 'for _ in range(k - 1):'],
    ['the count is one short', 'n += 1', 'n += 2'],
  ],
};
