// Mutants for the SDE Program's track 03, lecture 30 problems (scripts/dev/problem-sources/sde-03-14-linked-list-basics.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly: a mutant that only a timeout would catch is not listed.
// Left out on purpose: dropping the `pop` of a finished iterator and never setting `found` in the nested iterator (both loop for ever, which only a timeout would catch).
export default {
  'linked-list': [
    ['the tail is not moved back when the last node goes', 'if node is self.tail:', 'if False:'],
    ['the tail is not cleared when the list empties', 'self.tail = None\n        self.size -= 1', 'pass\n        self.size -= 1'],
    ['the size is not decreased by remove', 'self.size -= 1\n                return True', 'return True'],
    ['the first node is not the tail', 'if self.tail is None:\n            self.tail = node', 'pass'],
    ['the first node added at the end is not the head', 'if self.tail is None:\n            self.head = node', 'if False:\n            self.head = node'],
    ['one index too many', 'index > self.size', 'index > self.size + 1'],
    ['negative indexes are allowed', 'index < 0 or index > self.size', 'index > self.size'],
    ['the walk is one node too long', 'for _ in range(index - 1):', 'for _ in range(index):'],
    ['the rest of the list is lost', 'before.next = Node(value, before.next)', 'before.next = Node(value)'],
    ['a node in the middle stays', 'before.next = node.next', 'pass'],
    ['remove_first answers with the next value', 'return node.value', 'return self.head.value'],
    ['len is one too many', 'return self.size', 'return self.size + 1'],
    ['to_list skips a node', 'out.append(node.value)\n            node = node.next', 'out.append(node.value)\n            node = node.next.next'],
  ],
  'flatten-nested-list-iterator': [
    ['next without has_next', 'if not self.has_next():', 'if False:'],
    ['nothing left gives None', 'raise IndexError("no more integers")', 'return None'],
    ['lists are not entered', 'self.stack.append(iter(x))', 'pass'],
    ['lists are given as items', 'if isinstance(x, list):', 'if False:'],
    ['only the outer list is read', 'x = next(self.stack[-1])', 'x = next(self.stack[0])'],
  ],
  'remove-linked-list-elements': [
    ['the other nodes are removed', 'node.next.val == val', 'node.next.val != val'],
    ['the head is looked at, not the next node', 'node.next.val == val', 'node.val == val'],
    ['it steps on after a removal', 'if node.next.val == val:\n            node.next = node.next.next\n        else:\n            node = node.next', 'if node.next.val == val:\n            node.next = node.next.next\n        node = node.next'],
    ['the old head is returned', 'return dummy.next', 'return head'],
    ['the dummy leads nowhere', 'dummy = ListNode(0, head)', 'dummy = ListNode(0, None)'],
    ['two nodes are skipped', 'node.next = node.next.next', 'node.next = node.next.next.next'],
  ],
  'delete-duplicates-sorted-list': [
    ['it steps on after a skip', 'if node.next.val == node.val:\n            node.next = node.next.next\n        else:\n            node = node.next', 'if node.next.val == node.val:\n            node.next = node.next.next\n        node = node.next'],
    ['the different values are removed', 'node.next.val == node.val', 'node.next.val != node.val'],
    ['it stops one pair early', 'while node is not None and node.next is not None:', 'while node.next is not None and node.next.next is not None:'],
    ['the last node is returned', 'return head', 'return node'],
    ['two nodes are skipped', 'node.next = node.next.next', 'node.next = node.next.next.next'],
  ],
};
