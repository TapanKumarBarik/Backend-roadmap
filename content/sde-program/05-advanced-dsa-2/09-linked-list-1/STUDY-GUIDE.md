# Linked List 1
*the middle with a slow and a fast pointer, a reversed range, and reversing in groups of k*

> [!oneline] Every list problem here is the same few moves: walk to the right node, keep the node before it (a dummy node makes the head an ordinary node), flip next pointers with three variables so that nothing is lost, and join the two ends in the right order. A slow and a fast pointer find the middle without counting. The work is in the pointers, so each problem is checked on the shortest lists (one node, two nodes, the range at the head, the range at the end), where the joins go wrong.

## Delete the middle: a slow pointer and a fast pointer

The task: remove the node at place n // 2 (counting from 0) of a singly linked list; with two middles, the second one. A list of one node becomes empty.

The slow way counts the nodes and then walks n // 2 steps: 150,000 steps for 100,000 nodes, with a second pass.

Start two pointers at the head. Move the slow one by one node and the fast one by two while the fast one and the node after it exist. When the loop stops, the fast one has gone twice as far as the slow one, so the slow one is at place n // 2: the fast one is on the last node for an odd n and off the end for an even n. The loop runs n // 2 rounds, in one pass. To remove the node, change the next of the node before it, so keep a pointer before one step behind the slow one.

```pseudo
function delete_middle(head)                    // one pass, O(1) memory
    if head.next is nothing return nothing
    before = nothing
    slow = head
    fast = head
    while fast is not nothing and fast.next is not nothing
        before = slow
        slow = slow.next
        fast = fast.next.next
    before.next = slow.next
    return head
```

> [!worked] 10 -> 20 -> 30 -> 40
> Round 1: before 10, slow 20, fast 30. Round 2: before 20, slow 30, fast off the end. before.next = slow.next links 20 to 40: 10 -> 20 -> 40.

> [!mistakes]
> - Testing fast.next before fast: an error on an empty end.
> - Forgetting the one-node list, which has no node before its middle.
> - Stopping one round early and removing the first of two middles.

## Reverse a range: three variables and two joins

The task: reverse the nodes from place left to place right (counting from 1) by changing the next pointers, not the values.

Copying the values into an array, reversing that part and writing them back visits every node twice (200,000 visits for 100,000 nodes and a range of 4) and moves values, so a node that someone else points at changes its value.

Put a dummy node in front of the head, so that the node before the range exists even when left is 1, and walk to it. Flip the next of right - left + 1 nodes with prev (the part already flipped, nothing at first), cur (the node being flipped) and nxt (the rest of the list, saved before the link changes, or it is lost). After the loop prev is the old node at place right, now first in the range, and cur is the node after the range. Two joins mend the list: the old first node of the range, which before.next still points at, is now its last, so link it to cur; then link before to prev. The order matters: the first join reads before.next, which the second changes.

```pseudo
function reverse_between(head, left, right)     // one pass, O(1) memory
    dummy = new node before head
    before = dummy
    repeat left - 1 times: before = before.next
    prev = nothing
    cur = before.next
    repeat right - left + 1 times
        nxt = cur.next
        cur.next = prev
        prev = cur
        cur = nxt
    before.next.next = cur                      // old first node, now last
    before.next = prev
    return dummy.next
```

> [!worked] 1..7 with left 2 and right 5
> Four links are flipped (nodes 2, 3, 4 and 5). prev is 5 and cur is 6. Node 2 is linked to 6, then 1 is linked to 5: 1 -> 5 -> 4 -> 3 -> 2 -> 6 -> 7.

> [!mistakes]
> - No dummy node, so left = 1 needs a special case.
> - Setting cur.next = prev before saving cur.next.
> - The joins in the wrong order: the old last node of the range is linked to the node after it and the nodes between are cut out.
> - Returning head instead of dummy.next.

## K reverse: the same flip for each group

The task: reverse the list in groups of k nodes; a last group of fewer than k nodes stays as it is.

Count the nodes: there are n // k whole groups. For each group, flip its k nodes as in the last section, join first.next = cur (to the next group) and before.next = prev (to the new first node of the group), and let the old first node of the group be the new before: it is now the last node of the group.

```pseudo
function k_reverse(head, k)                     // two passes, O(1) memory
    n = number of nodes
    dummy = new node before head
    before = dummy
    repeat n / k times (whole groups)
        first = before.next
        prev = nothing
        cur = first
        repeat k times
            nxt = cur.next
            cur.next = prev
            prev = cur
            cur = nxt
        first.next = cur
        before.next = prev
        before = first
    return dummy.next
```

> [!worked] 1..8 with k = 3
> Two whole groups: 3 2 1 and 6 5 4. The nodes 7 and 8 stay. Result: 3 -> 2 -> 1 -> 6 -> 5 -> 4 -> 7 -> 8.

> [!mistakes]
> - Reversing a short last group.
> - before = prev instead of before = first: the next group starts at the wrong node.
> - Forgetting first.next = cur, which cuts the list.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| the middle of a list, without counting | a slow and a fast pointer | one pass, O(1) memory |
| remove a node you reach by walking | a pointer one step behind | one pass |
| the head may change | a dummy node in front | none |
| reverse a part or a whole list | three variables, and two joins | O(length of the part) |
| reverse in groups | count first, then flip each whole group | two passes |
| a list that must keep its nodes | change next, never the value | no copying |

## A recipe

1. **Draw the list** for the shortest cases: one node, two nodes, the range at the head, the range at the end.
2. **Say which node you need:** the middle, the node before it, the node before the range.
3. **Put a dummy node in front** so that the head is an ordinary node.
4. **Flip with three variables,** and save the rest of the list before you change a link.
5. **Join the ends in the right order.**
6. **Check against the same operation on an array** for every small size and range.

```mermaid
flowchart TD
  Q["A list problem:<br>find, remove or reverse"] --> W{"What do you<br>need to reach?"}
  W -->|"the middle"| M["Slow and fast pointers<br>keep before for a removal"]
  W -->|"a range"| R["Dummy node, walk to before<br>flip with prev, cur, nxt"]
  W -->|"every group of k"| G["Count, then the range flip<br>before = first"]
  R --> J["Join the end first,<br>then the front"]
  G --> J
  M --> E["Check one node,<br>two nodes, head, end"]
  J --> E
```
Figure: Choosing the moves for a linked list problem.

> [!model] Children hold hands in a line and the teacher stands at one end. She sends two children along the line, one taking one step at a time and the other two. When the quick one reaches the end, the slow one is in the middle, and nobody was counted. To turn the middle three round, each lets go of the hand in front and takes the hand of the one who stood behind, and the hands that were let go of are taken up again at both ends.

> [!say] "I find the middle with a slow and a fast pointer: when the fast one runs off the end the slow one is at place n // 2, in one pass and with no count. To delete it I keep a pointer one step behind. To reverse a range I put a dummy node in front so the head is ordinary, walk to the node before the range, and flip the next of the nodes in it with prev, cur and next, saving the rest of the list first. Then two joins, in the right order: the old first node of the range to the node after it, and the node before the range to the old last node. For groups of k I count first, flip each whole group the same way, and the old first node of a group is the node before the next one. I check the one-node, two-node, head and end cases against the same operation on an array."

## Key terms

- **Slow and fast pointers:** two pointers that move along the list at different speeds, one node and two nodes per round.
- **Before pointer:** a pointer one step behind another, kept so that the link before a node can be changed.
- **Dummy node:** a node placed in front of the head so that the head has a node before it.
- **Flip:** turning the next of a node round to point at the node that came before it.
- **Range:** the nodes from place left to place right, counting from 1.
- **Join:** the link that connects the reversed range to the part of the list before or after it.
- **Group:** k neighbouring nodes that are reversed together.
- **Relink:** to change next pointers and never values, so that the nodes stay the same objects.

## Interview questions

### Find the middle of a linked list in one pass. {basic}

Keep two pointers at the head. Move the slow one by one node and the fast one by two while the fast one and its next exist. When the loop stops, the slow one is at the middle (the second of two). O(n) time, O(1) memory, no count.

### Delete the middle node of a linked list. {basic}

The same two pointers, with a third pointer one step behind the slow one. When the loop stops, link the node behind to the node after the slow one. A list of one node becomes empty. O(n) time, O(1) memory.

### Reverse a linked list from position m to n. {tricky}

Put a dummy node in front of the head and walk to the node before position m. Flip the next pointers of n - m + 1 nodes with prev, cur and next (keeping the rest of the list before changing a link). Then link the old first node of the range to the node after it, and the node before the range to the old last node, in that order. O(n) time, O(1) memory.

### Reverse a linked list in groups of k. {tricky}

Count the nodes, then for each whole group flip its k nodes and join it to the part before and the part after; the old first node of the group is the node before the next group. A last group with fewer than k nodes stays as it is. O(n) time, O(1) memory.

### Why is it better to change the links than to swap the values? {scenario}

Nodes can be referred to from elsewhere (an iterator, a map, another list), and swapping values makes those references see different data; values can also be large objects that are expensive to copy. Relinking changes a constant number of pointers per node.

> [!cheat]
> - Middle: slow by 1, fast by 2, while fast and fast.next exist; place n // 2.
> - Delete the middle: a before pointer; a one-node list becomes empty.
> - Range: dummy node, walk left - 1, flip right - left + 1 nodes, before.next.next = cur, then before.next = prev.
> - Groups: count, n // k whole groups, first.next = cur, before.next = prev, before = first.
> - Save nxt before changing a link. Return dummy.next.

**Further reading:** Wikipedia, "Linked list"
