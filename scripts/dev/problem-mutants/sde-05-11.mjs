// Mutants for the SDE Program's track 05, lecture 55 problems (scripts/dev/problem-sources/sde-05-11-linked-list-3.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly.
export default {
  'swap-list-nodes-in-pairs': [
    ['the first of the pair is not linked past the pair', 'first.next = second.next', 'first.next = None'],
    ['the second is not put in front', 'second.next = first', 'pass'],
    ['the node before is not linked to the second', 'before.next = second', 'pass'],
    ['the next pair is found after the wrong node', 'before = first', 'before = second'],
    ['the last pair is not swapped', 'while before.next is not None and before.next.next is not None:', 'while before.next is not None and before.next.next is not None and before.next.next.next is not None:'],
    ['the loop does not look for a second node', 'while before.next is not None and before.next.next is not None:', 'while before.next is not None:'],
    ['the head is returned, not the dummy next', 'return dummy.next', 'return head'],
  ],
  'copy-list-with-random-pointer': [
    ['the copy is not put after the old node', 'node.next = copy', 'pass'],
    ['the copy points at the old random node', 'node.next.random = node.random.next', 'node.next.random = node.random'],
    ['the original is not restored', 'node.next = after', 'pass'],
    ['the copies are linked to old nodes', 'copy.next = after.next if after is not None else None', 'copy.next = after'],
    ['an empty list is not handled', 'if head is None:\n        return None', 'pass'],
    ['a missing random is not skipped', 'if node.random is not None:', 'if True:'],
    ['the random pass goes one node at a time', 'node = node.next.next', 'node = node.next'],
  ],
  'flatten-a-linked-list': [
    ['the larger goes first', 'if b.val < a.val:', 'if b.val > a.val:'],
    ['the rest of the second list is lost', 'tail.down = a if a is not None else b', 'tail.down = a'],
    ['the rest of the first list is lost', 'tail.down = a if a is not None else b', 'tail.down = b'],
    ['next is not cleared', 'node.next = None', 'pass'],
    ['an odd list is dropped', 'if len(lists) % 2 == 1:', 'if False:'],
    ['two lists are left unmerged', 'while len(lists) > 1:', 'while len(lists) > 2:'],
    ['the last pair is not merged', 'for i in range(0, len(lists) - 1, 2):', 'for i in range(0, len(lists) - 2, 2):'],
    ['the lists are merged one after another', 'for i in range(0, len(lists) - 1, 2):\n            merged.append(merge_down(lists[i], lists[i + 1]))\n        if len(lists) % 2 == 1:\n            merged.append(lists[-1])', 'merged.append(merge_down(lists[0], lists[1]))\n        merged.extend(lists[2:])'],
  ],
};
