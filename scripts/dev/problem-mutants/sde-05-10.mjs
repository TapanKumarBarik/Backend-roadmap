// Mutants for the SDE Program's track 05, lecture 54 problems (scripts/dev/problem-sources/sde-05-10-linked-list-2.py).
// Each is [name, text found exactly once in the solution, what it becomes]; every one must fail some test, and quickly.
export default {
  'remove-loop-from-linked-list': [
    ['the fast pointer moves one node', 'fast = fast.next.next', 'fast = fast.next'],
    ['the loop is cut at the meeting node', 'start = head\n', 'start = slow\n'],
    ['the cut stops one node early', 'while last.next is not start:', 'while last.next.next is not start:'],
    ['the loop is not cut', 'last.next = None', 'last.next = start'],
    ['nothing is returned', 'return head', 'return None'],
    ['the fast pointer is not tested', 'while fast is not None and fast.next is not None:', 'while fast is not None:'],
    ['the walk to the start is one step short', 'while start is not slow:\n                start = start.next\n                slow = slow.next', 'while start.next is not slow:\n                start = start.next\n                slow = slow.next'],
  ],
  'reorder-list': [
    // 'the middle is one node late' (the first half one node longer) is left out: for an even length the weave still gives the same order, so it is an equivalent mutant
    ['the middle is one node early', 'while fast.next is not None and fast.next.next is not None:', 'while fast.next is not None and fast.next.next is not None and fast.next.next.next is not None:'],
    ['the first half is not cut', 'slow.next = None', 'pass'],
    ['the second half starts at the middle', 'back = slow.next', 'back = slow'],
    ['the back half is not linked on', 'back.next = front_next', 'back.next = None'],
    ['the front half is not linked to the back', 'front.next = back', 'front.next = front.next'],
    ['the reversal does not flip', 'back.next = prev', 'pass'],
    ['the front half does not move on', 'front = front_next', 'front = front'],
    ['the back half does not move on', 'back = back_next', 'back = back.next'],
  ],
  'sort-list': [
    ['the merge is not stable', 'if second.val < first.val:', 'if second.val <= first.val:'],
    ['the first half is not cut', 'before.next = None', 'pass'],
    ['the rest of the second list is lost', 'tail.next = first if first is not None else second', 'tail.next = first'],
    ['the rest of the first list is lost', 'tail.next = first if first is not None else second', 'tail.next = second'],
    ['sorted in descending order', 'if second.val < first.val:', 'if second.val > first.val:'],
    ['the slow pointer is not moved', 'slow = slow.next\n        fast', 'fast'],
    ['the second half is the head', 'merge_sorted(sort_list(head), sort_list(slow))', 'merge_sorted(sort_list(head), sort_list(head))'],
    ['the fast pointer moves one node', 'fast = fast.next.next', 'fast = fast.next'],
  ],
};
