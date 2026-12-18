# Linked List 2
*a cycle and its start, merging two sorted lists, sorting a list, and reordering a list*

> [!oneline] Every list problem here is the same few moves: two pointers at different speeds (to meet in a cycle, or to find the middle), a dummy node and a tail (to build a list by linking nodes on), a cut at a node kept behind the middle, and a join of the pieces. The work is in the pointers, so each problem is checked on the shortest lists (one node, two nodes, a node that points at itself, a cycle that starts at the head), where the links go wrong.

## A cycle: two pointers that meet

The task: say whether a singly linked list has a cycle (some next points back at an earlier node, possibly itself), find the node where it begins, and remove it by cutting one link.

The slow way keeps every node met in a set; the first node met twice is the start of the cycle. It is O(n) time, but the set holds every node: 100,000 of them for 100,000 nodes.

Start both pointers at the head. Move the slow one by one node and the fast one by two while the fast one and the node after it exist. If the list ends there is no cycle. If there is a cycle, the fast one gains one node on the slow one each round inside it, so they meet. The meeting node is inside the cycle but not always its start.

Let a be the number of nodes before the cycle. When they meet, the slow pointer has moved a + b (b is how far it is into the cycle) and the fast one twice as many, so a + b is a whole number of laps. Walking a nodes on from the meeting node therefore reaches the start of the cycle. So put one pointer back at the head and move both one node at a time: they are on the same node after a moves, and it is the start. To remove the loop, walk once round the cycle from the start to the node whose next is the start, and set that next to nothing. Every node stays.

```pseudo
function cycle_start(head)                      // O(n) time, O(1) memory
    slow = head
    fast = head
    while fast is not nothing and fast.next is not nothing
        slow = slow.next
        fast = fast.next.next
        if slow is fast
            walker = head
            while walker is not slow
                walker = walker.next
                slow = slow.next
            return walker
    return nothing

function remove_loop(head)
    start = cycle_start(head)
    if start is nothing return head
    last = start
    while last.next is not start
        last = last.next
    last.next = nothing
    return head
```

> [!worked] 1 -> 2 -> 3 -> 4 -> 5 -> 6, and the 6 points back at the 3
> Round 1: slow 2, fast 3. Round 2: slow 3, fast 5. Round 3: slow 4, fast 3. Round 4: slow 5, fast 5: they meet on the 5. Walker from 1 and slow from 5 move together: 2 and 6, then 3 and 3. The start is 3 (a = 2). The last node of the cycle is 6, and 6.next = nothing gives 1 -> 2 -> 3 -> 4 -> 5 -> 6.

> [!mistakes]
> - Testing fast.next.next before fast.next: an error at the end of the list.
> - Taking the meeting node for the start of the cycle.
> - Cutting the loop at the meeting node: nodes are lost from the list.
> - Forgetting that a node that points at itself is both the start and the last node of its cycle.

## Merge two sorted lists: a dummy node and a tail

The task: join two sorted lists into one sorted list by reusing their nodes. On equal values the node from the first list goes first (a stable merge).

The slow way copies all the values, sorts them and builds new nodes: it creates n new nodes, sorts again values already in order, and throws the old nodes away.

Start the answer with a dummy node and keep tail, its last node. Each round, link the smaller front node after the tail and move that list on. Take the second list's node only when its value is strictly smaller, so equal values keep their order. When one list is used up, link the other on whole.

```pseudo
function merge(first, second)                   // n - 1 comparisons at most
    dummy = new node
    tail = dummy
    while first is not nothing and second is not nothing
        if second.value < first.value
            tail.next = second
            second = second.next
        else
            tail.next = first
            first = first.next
        tail = tail.next
    if first is not nothing then tail.next = first else tail.next = second
    return dummy.next
```

> [!worked] 1 -> 2 -> 4 and 1 -> 3 -> 4
> Compare 1 and 1 (take the first), 2 and 1 (take the second), 2 and 3 (take 2), 4 and 3 (take 3), 4 and 4 (take the first). The first list is used up and the last 4 is linked on whole: 5 comparisons, and 1 -> 1 -> 2 -> 3 -> 4 -> 4.

> [!mistakes]
> - No dummy node, so the first node needs its own code.
> - Writing <= for the second list: the merge is no longer stable.
> - Copying the rest of a list one node at a time instead of linking it on.

## Sort a list: merge sort on the nodes

The task: sort a singly linked list in O(n log n) time by relinking the nodes, keeping equal values in their order.

The slow way copies the values into an array, sorts it and writes the values back: it is correct, but it needs an array of n values and it moves values and not nodes.

A list with no node or one node is sorted. Otherwise find the middle with a slow and a fast pointer and keep before, the node one step behind the slow one. Cut the list there (before.next = nothing), or the first half still reaches the second and the recursion never ends. Sort each half the same way, then merge them. The sizes halve, so 100,000 nodes split 18 levels deep (17 rounds of merging), and each level merges every node once.

```pseudo
function sort_list(head)                        // O(n log n) time, O(log n) calls
    if head is nothing or head.next is nothing return head
    before = nothing
    slow = head
    fast = head
    while fast is not nothing and fast.next is not nothing
        before = slow
        slow = slow.next
        fast = fast.next.next
    before.next = nothing
    return merge(sort_list(head), sort_list(slow))
```

> [!worked] 4 -> 2 -> 1 -> 3
> Cut into 4 -> 2 and 1 -> 3, and those into single nodes. Merge 4 and 2: 2 -> 4. Merge 1 and 3: 1 -> 3. Merge these: 1 -> 2 -> 3 -> 4. Three levels deep.

> [!mistakes]
> - Forgetting the cut: the recursion never ends.
> - An unstable merge (<= for the second list).
> - Sorting by writing values back and calling it relinking.

## Reorder a list: the middle, a reversed half, a weave

The task: turn L0 -> L1 -> ... -> Ln into L0 -> Ln -> L1 -> Ln-1 -> ... by relinking the nodes.

The slow way puts the nodes in an array and links them from both ends with two indexes: easy, and O(n) time, but it holds an array of n nodes.

A list cannot be read backwards, but it can be reversed. Find the end of the first half with a slow and a fast pointer (the loop stops when fast.next or fast.next.next is nothing, so with an odd number of nodes the middle node is in the first half) and cut the list there. Reverse the second half with three variables. Then weave: link a node of the front half to a node of the back half, and that node to the next node of the front half, saving both next pointers first, until the back half is used up.

```pseudo
function reorder(head)                          // O(n) time, O(1) memory
    if head is nothing or head.next is nothing return head
    slow = head
    fast = head
    while fast.next is not nothing and fast.next.next is not nothing
        slow = slow.next
        fast = fast.next.next
    back = slow.next
    slow.next = nothing
    prev = nothing
    while back is not nothing                   // reverse the second half
        after = back.next
        back.next = prev
        prev = back
        back = after
    front = head
    back = prev
    while back is not nothing                   // weave
        front_next = front.next
        back_next = back.next
        front.next = back
        back.next = front_next
        front = front_next
        back = back_next
    return head
```

> [!worked] 1 -> 2 -> 3 -> 4 -> 5 -> 6
> The slow pointer stops on 3: the halves are 1 -> 2 -> 3 and 4 -> 5 -> 6, and the second reversed is 6 -> 5 -> 4. The weave gives 1 -> 6 -> 2 -> 5 -> 3 -> 4.

> [!mistakes]
> - Forgetting slow.next = nothing: the last node ends up pointing at itself.
> - Changing front.next before saving it: the rest of the front half is lost.
> - Finding the middle one node too early or too late for an odd length.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| does a list loop back on itself | a slow and a fast pointer | O(n) time, O(1) memory |
| where does the loop begin | meet, then walk from the head and the meeting node | the same |
| remove the loop | the start, then the node before the start in the cycle | the same |
| join two sorted lists | a dummy node, a tail, take the smaller | one comparison per node |
| sort a list | cut at the middle, sort the halves, merge | O(n log n), O(log n) calls |
| front, back, front, back | the middle, reverse the second half, weave | O(n), O(1) memory |
| a list that must keep its nodes | change next, never the value | no copying |

## A recipe

1. **Draw the list** for the shortest cases: no node, one node, two nodes, a node that points at itself, a cycle that starts at the head.
2. **Say which node you need:** the meeting node, the start of the cycle, the last node of the cycle, the node before the middle.
3. **Use a dummy node and a tail** to build a list by linking nodes on.
4. **Cut before you recurse:** keep the node before the middle and set its next to nothing.
5. **Save the next pointers before you change a link** when two lists are woven.
6. **Check against the same operation on an array** for every small size.

```mermaid
flowchart TD
  Q["A list problem:<br>cycle, merge, sort<br>or reorder"] --> W{"What is it<br>about?"}
  W -->|"a loop"| C["Slow and fast pointers<br>meet, then walk from the head"]
  W -->|"two lists into one"| M["Dummy node and tail<br>take the smaller"]
  W -->|"a whole list in order"| S["Cut at the middle,<br>sort halves, merge"]
  W -->|"front and back"| R["Middle, reverse the half,<br>weave"]
  C --> X["Cut the link of the<br>last node of the cycle"]
  S --> M
  X --> E["Check one node, two nodes,<br>a node that points at itself"]
  M --> E
  R --> E
```
Figure: Choosing the moves for a linked list problem with a cycle, a merge, a sort or a reorder.

> [!model] Two runners start together on a path that leads into a circular track, in fog. One runs at a steady pace and the other at twice that pace. If the path ends in a wall the fast runner reaches it first. If it leads into the track, the fast runner laps the slow one and they meet on the track. Now one goes back to the start of the path and both walk at the same pace: they next stand on the same spot where the path joins the track.

> [!say] "To find a cycle I keep a slow and a fast pointer; if they meet there is a cycle, and if the fast one reaches the end there is none, with O(1) memory. To find where it begins I put one pointer back at the head and move both one node at a time: the nodes before the cycle plus the steps into it make a whole number of laps, so they meet at the start. To remove the loop I walk round the cycle to the node whose next is the start and set that next to nothing. To merge two sorted lists I use a dummy node and a tail and take the smaller front node each time, the first list's node on equal values, so the merge is stable; when one list is used up I link the other on whole. To sort a list I cut it at the middle, keeping the node before it so that the cut is clean, sort each half and merge: O(n log n), no array, no value moved. To reorder a list I find the middle, reverse the second half and weave, saving both next pointers first. I check the one-node, two-node and self-loop cases against the same operation on an array."

## Key terms

- **Cycle:** a list in which some node's next points at an earlier node (or itself), so that following next never ends.
- **Tortoise and hare:** another name for the slow and the fast pointer that meet inside a cycle (Floyd's algorithm).
- **Meeting node:** the node where the two pointers are on the same node; it is inside the cycle, not always at its start.
- **Start of the cycle:** the first node of the cycle that you meet when you walk from the head.
- **Dummy node:** a node placed in front of an answer or the head so that the first node is linked like every other one.
- **Tail:** the last node of the list that is being built, to which the next node is linked.
- **Stable:** a sort or a merge that keeps equal values in the order they had.
- **Merge sort:** sorting by cutting a list in two, sorting each half and merging.
- **Weave:** to link the nodes of two lists in turn, one from each.

## Interview questions

### Does a linked list have a cycle? {basic}

Keep two pointers at the head. Move one by one node and the other by two while the fast one and its next exist. If they ever meet there is a cycle; if the fast one reaches the end there is none. O(n) time, O(1) memory. A set of the nodes seen also works, with O(n) memory.

### Where does the cycle begin? {tricky}

Find the meeting node as above, then start a second pointer at the head and move both one node at a time; they meet at the start of the cycle. The nodes before the cycle plus the steps into it are a whole number of laps, so the meeting node is as far from the start (going round) as the head is.

### Remove the loop from a linked list. {tricky}

Find the start of the cycle, then walk round the cycle from the start until the node whose next is the start, and set its next to nothing. Every node stays. A node that points at itself is its own start and last node.

### Merge two sorted linked lists. {basic}

Use a dummy node and a tail. Each round link the smaller of the two front nodes after the tail and move that list on; take the node from the first list on equal values for a stable merge. When one list is used up, link the other on whole. O(n + m) time, O(1) memory, no new node.

### Sort a linked list in O(n log n) time. {tricky}

Merge sort: if there are no nodes or one node it is sorted. Otherwise find the middle with a slow and a fast pointer, cut the list there, sort each half, and merge them. It needs only O(log n) memory for the recursion, no extra array, and it is stable.

### Reorder a list as first, last, second, second to last, and so on. {scenario}

Find the middle and cut the list there, reverse the second half, then weave the two halves one node at a time, saving the next pointers before the links change. O(n) time, O(1) memory.

> [!cheat]
> - Cycle: slow by 1, fast by 2, while fast and fast.next exist; meeting means a cycle.
> - Start: walker from the head and the slow pointer from the meeting node, one step each, until they are the same node.
> - Remove the loop: the node whose next is the start gets next = nothing.
> - Merge: dummy node and tail; second.value < first.value takes the second; link the rest on whole.
> - Sort: cut with before.next = nothing, sort each half, merge; 17 rounds for 100,000 nodes.
> - Reorder: middle and cut, reverse the second half, weave with both next pointers saved.

**Further reading:** Wikipedia, "Cycle detection", "Merge sort" and "Linked list"
