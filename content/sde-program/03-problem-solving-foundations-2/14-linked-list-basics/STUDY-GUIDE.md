# Linked List Basics
*nodes that point at nodes: building, walking, inserting, removing and reversing a list, and when an array is better*

> [!oneline] A linked list is a head and a chain of nodes, each holding a value and a reference to the next. Inserting after a node you hold, and removing a node whose predecessor you hold, are a few pointer changes of constant cost; reaching an index costs a walk of that many links. A dummy node removes the special case of the head, three variables reverse a list, and two pointers at different speeds find its middle and any cycle. An array is the other way round: constant-time access, and the items after a place shift to make room.

## Nodes and references

An array keeps its items side by side in memory, so the place of the item at index i is found by arithmetic. A **linked list** keeps its items anywhere, and each item says where the next one is. The item together with that information is a **node**: a **value** and a **reference** (also called a pointer or a link) to the next node. The reference of the last node leads nowhere, and is written `None` in Python and `null` in JavaScript.

The whole list is one reference, to the first node, called the **head**. Every other node is reached by starting at the head and following `next` links. An empty list is a head that is `None`: it is not a special kind of list, it is no node at all.

```mermaid
flowchart LR
  H["head"]:::grey --> A["10|next"]:::blue
  A --> B["20|next"]:::blue
  B --> C["30|next"]:::blue
  C --> D["40|next"]:::blue
  D --> N["None"]:::grey
```
Figure: A list of four nodes. The head is only a reference; each node holds a value and a reference to the next, and the last reference leads to nothing.

```pseudo
class Node
    value
    next                                     // a reference to the next node, or none

function from_values(values)
    head = none
    for each value of values, from the last to the first
        head = a new Node holding value, whose next is head       // points at the rest
    return head
```

The list is built from the back, so that each new node can point at the part that is already built. Wikipedia's article defines the structure in the same terms: a linear collection of data elements whose order is not given by their physical placement in memory, in which each node contains data and a link to the next node.

> [!worked] Reference, not copy
> Take the list 10, 20, 30, 40, and let a second variable name its second node. Changing the value through the second name changes the second value of the list as seen from the head: 10, 99, 30, 40. There is one node and two names for it. This is the same fact as the grid of repeated rows in the last lecture, where three rows were one list, and it is why linked-list code is a matter of **which names refer to which nodes**.

> [!mistakes]
> - Treating the head as the whole list: it is one node, and the rest hangs from it.
> - Forgetting the empty list: the head is `None` and has no `next`.
> - Thinking that assigning a node to a new variable copies it.

## Walking

Every operation on a list that looks at its items is a variation of one loop: start at the head, do something with the node, move to `next`, stop at none.

```pseudo
function length(head)
    count = 0
    node = head
    while node is not none
        count = count plus 1
        node = node.next
    return count

function contains(head, value)
    node = head
    while node is not none
        if node.value equals value then return yes
        node = node.next
    return no
```

The cost is one step for each node: O(n). The empty list is handled by the loop itself, which does not run, so there is no case for it.

**Reaching an index.** There is no address to compute, so to reach the node at index i you start at the head and follow i links, visiting i + 1 nodes. For a list of 1,000 items that is 1 node for index 0, 11 for index 10, 501 for index 500, and 1,000 for the last. Doing it for **every** index, one at a time and each time from the head, visits 1 + 2 + … + 1,000 = 500,500 nodes, where a single walk along the list visits 1,000. So a list is never indexed in a loop: you walk it once and carry the node along.

> [!worked] A list walked with a counter
> For the list 4, 8, 15, 16, 23: to find the value at index 3, start with `node` at the 4 and follow 3 links (to the 8, the 15 and the 16): the answer is 16 after visiting 4 nodes. To find it for every index you would walk 1 + 2 + 3 + 4 + 5 = 15 nodes, against 5 for one walk.

> [!mistakes]
> - Asking for the item at index i inside a loop over i.
> - Reading `node.next` when `node` is none.
> - Counting the nodes visited as i rather than i + 1.

## Inserting

There are three places to insert a node, and they cost differently.

**At the head.** The new node points at the old head and becomes the head. One step, however long the list.

**After a node you already hold.** Two pointer changes: the new node's `next` is set to the node's `next`, and then the node's `next` is set to the new node. One step.

**At index i.** First walk to the node before the place: that is i − 1 steps. Then insert after it, as above.

```pseudo
function insert_first(head, value)
    return a new Node holding value, whose next is head          // the new head

function insert_after(node, value)
    new = a new Node holding value
    new.next = node.next                         // 1. point at what comes next
    node.next = new                              // 2. then link it in
```

**The order of the two changes is the whole point.** The node's old `next` is the only reference to the rest of the list. If `node.next = new` is done first, that reference is gone, and `new.next = node.next` then copies the new node's own address into itself. The rule is: **copy first, then link.** Before you overwrite a pointer, make sure that nothing you need is reachable only through it.

> [!worked] Putting 7 after 5 in 3, 5, 9
> Hold the node 5. Make the new node 7. **Copy:** the 7 now points at the 9, which is where the 5 pointed. Nothing in the list has changed yet, since nothing points at the 7. **Link:** the 5 now points at the 7. The list reads 3, 5, 7, 9. In the wrong order: the 5 points at the 7 first, the only pointer to the 9 is overwritten, and then the 7 is made to point at what the 5 points at, the 7 itself. The list reads 3, 5, 7, 7, 7, ... and the 9 is lost.

> [!worked] Why the list is never "moved"
> Inserting into the middle of a list of 1,000 items changes two references and moves no node. Inserting into the middle of an array of 1,000 items moves, on average, half of them one place along. That is the whole advantage of the list, and its price is that you have to be at the place already.

> [!mistakes]
> - Linking first and copying second.
> - Forgetting that inserting at the head changes the head: the function must return the new head, or the list must hold it.
> - Inserting at index i by walking i steps instead of i − 1, and so landing one node too far.

## Removing

To take a node out you change the `next` of the node **before** it, so that it skips over the one being removed. For every node but the head, you are holding that node while you look at `node.next`. For the **head** there is no node before it, so it is a case of its own: the head becomes `head.next`.

```pseudo
function remove_first_match(head, value)          // with a case for the head
    if head is none then return head
    if head.value equals value then return head.next
    node = head
    while node.next is not none
        if node.next.value equals value
            node.next = node.next.next                  // skip over it
            return head
        node = node.next
    return head
```

A **dummy node** gives every node, the head included, a node before it, and the special case goes. The dummy is a node put in front of the head, holding nothing; at the end the answer is `dummy.next`. Wikipedia describes the same device as a sentinel node: an extra node added before the first data record, which simplifies and speeds up some list-handling algorithms, at the price of a little extra space.

```pseudo
function remove_first_match(head, value)          // with a dummy node
    dummy = a new Node whose next is head
    node = dummy
    while node.next is not none
        if node.next.value equals value
            node.next = node.next.next
            return dummy.next
        node = node.next
    return dummy.next
```

> [!worked] Taking 6 out of 2, 4, 6, 8
> Put the dummy in front: dummy, 2, 4, 6, 8. `node` is the dummy; its next is 2, not 6, so move on. `node` is the 2; its next is 4, not 6. `node` is the 4; its next is 6: set the 4's `next` to what the 6 points at, the 8. The list is 2, 4, 8, and nothing points at the 6. The same code removes the 2 (the dummy's next is 2) and the 8, with no case for either.

**Removing every match.** To remove all nodes with a value, the loop does not stop at the first. The point to get right: after removing `node.next`, a new node has taken its place and has not been looked at, so **do not move `node` on**. Move it on only when nothing was removed. A version that always moves on leaves the second of two equal neighbours behind.

**Taking care of the tail.** If the list also keeps a reference to its last node, a **tail**, so that adding at the end takes one step, every operation has to keep it true. The first node added to an empty list is both head and tail. Removing the last node must move the tail back to the node before it, and removing the only node must make the tail none. Forgetting that is the bug that this lecture's first problem is set to find: the next addition at the end attaches to a node that is no longer in the list, and the new item vanishes.

> [!mistakes]
> - Looking at `node.val` instead of `node.next.val`: by then it is too late to unlink the node.
> - Moving on after a removal.
> - Returning the old head when the head was removed.
> - Leaving the tail pointing at a node that has been taken out.

## Reversing

To reverse a list in place, turn every link round. Three variables walk along the list: **previous**, the front of the part that has already been reversed (none at first); **current**, the node being turned; and **following**, a remembered copy of the rest of the list. Each node takes three steps, and their order is the whole trick.

```pseudo
function reverse(head)
    previous = none
    current = head
    while current is not none
        following = current.next             // 1. remember the rest
        current.next = previous              // 2. turn the link round
        previous = current                   // 3. step forward
        current = following
    return previous                          // the new head
```

If the link were turned before the rest was remembered, the rest of the list would be lost, the same mistake as in the insert.

> [!worked] The list 1, 2, 3, 4, 5
> Start: previous none, current 1. **Node 1:** following = 2; the 1's next becomes none; previous is 1, current is 2. **Node 2:** following = 3; the 2's next becomes 1; previous is 2, current is 3. **Node 3:** following = 4; the 3's next becomes 2. **Node 4:** following = 5; the 4's next becomes 3. **Node 5:** following = none; the 5's next becomes 4; previous is 5, current is none, so the loop ends. The list is 5, 4, 3, 2, 1, the old head 1 points at none, and the new head is the 5.

It takes O(n) time and O(1) extra memory, and, being a loop, it works for any length. The recursive version is shorter to write and runs out of stack at a depth of about a thousand in Python.

> [!mistakes]
> - Turning the link before remembering the next node.
> - Returning `current`, which is none at the end, and not `previous`.
> - Forgetting that the old head must end up pointing at none.

## Two pointers at different speeds

Move **slow** one node at a time and **fast** two nodes at a time.

**The middle.** When fast reaches the end, slow has gone half as far: it is on the middle node. For an even length it is on the second of the two middle nodes, with this loop condition (fast and fast's next are both not none). It needs one pass and does not need the length.

**A cycle.** If the last node points back at an earlier node, the list has a loop and no end. fast gets into the loop and goes round it; slow gets in later. Inside the loop, each step fast gains one node on slow (it moves two, slow moves one), so the gap between them shrinks by one at each step and must reach zero: **they meet**. If there is no loop, fast reaches the end first.

```pseudo
function middle(head)
    slow = head
    fast = head
    while fast is not none and fast.next is not none
        slow = slow.next
        fast = fast.next.next
    return slow                                     // none for an empty list

function has_cycle(head)
    slow = head
    fast = head
    while fast is not none and fast.next is not none
        slow = slow.next
        fast = fast.next.next
        if slow is fast then return yes             // the same node, not an equal value
    return no
```

> [!worked] A list that loops
> The nodes 1, 2, 3, 4, 5, 6, with the 6 pointing back at the 3. Slow and fast both start on the 1. **Step 1:** slow 2, fast 3. **Step 2:** slow 3, fast 5. **Step 3:** slow 4, fast goes from 5 to 6 to 3: fast 3. **Step 4:** slow 5, fast goes from 3 to 4 to 5: fast 5. They are the same node after 4 steps: a cycle. The same code on 1 to 6 with no loop ends when fast falls off the end.

> [!worked] The middle of seven, and of six
> For 1 to 7: slow goes 1, 2, 3, 4 and fast goes 1, 3, 5, 7 in 3 steps; fast is on the last node (its next is none), so the loop ends with slow on the 4, the middle. For 1 to 6: slow goes to the 4 in 3 steps, and fast goes 1, 3, 5, and then falls off the end; slow is on the 4, the second of the middle pair 3 and 4.

The alternative for a cycle is to remember every node seen, in a set, and stop at the first one seen twice. It is as simple, and uses memory for every node: the two pointers use two variables.

> [!mistakes]
> - Comparing the values of slow and fast, not the nodes: equal values can be in different nodes.
> - Reading `fast.next.next` without checking `fast.next`.
> - Not saying which middle is meant for an even length.

## A list or an array

| | Array (a dynamic array) | Singly linked list |
|---|---|---|
| The item at index i | one step | follow i links |
| Insert at the front | shift every item | one pointer change |
| Insert at the end | one step when there is room | one step with a tail, a walk without |
| Insert at index i, from the head | shift the items after it | walk to it, then a pointer change |
| Remove a node whose predecessor you hold | shift the items after it | one pointer change |
| Memory per item | the item | the item and a reference |
| Neighbours in memory | side by side | wherever they were made |

Wikipedia's comparison gives lookup by index as Θ(n) in a linked list and Θ(1) in an array or a dynamic array, and insertion at the beginning as Θ(1) in a list and Θ(n) in a dynamic array. It lists the drawbacks of a linked list as linear access time, no random access, the storage taken by the links (which can exceed the size of the data by a factor of two or more) and worse **cache locality**: the items of an array are next to each other, so when the processor loads one it has loaded its neighbours too.

> [!worked] Where the list wins and where it does not
> For 1,000 items, inserting at the front moves 1,000 items in an array and walks 0 nodes in a list. At index 500 the array moves 500 and the list walks 499: the same order of work, because getting to the place is the list's cost. Near the end the array moves 1 item and the list walks 998: the array wins. At the very end a tail makes the list free. And taking 5,000 items off the front, one at a time, from 5,000: the array moves 12,497,500 items in all and the list changes 5,000 references. Building a list of n items by adding at the end, without a tail, walks 0 + 1 + … + (n − 1) nodes: 10 for 5 items, 49,995,000 for 10,000. With a tail it walks none.

"Insertion is O(1) in a linked list" is true only when you already hold the node. The cheap operation is the insertion, not the finding of the place. Python's tutorial says of its own list that appends and pops from the end are fast, and inserts or pops from the beginning are slow because all the other elements are shifted by one, and recommends `collections.deque` for a queue. The deque documentation says that its appends and pops at either end are O(1), that a list pays O(n) memory movement for `pop(0)` and `insert(0, v)`, and that a deque's indexed access is O(1) at both ends but O(n) in the middle.

In practice an array is the first choice. A linked list is the choice for a queue, for a structure whose nodes already exist and are being rewired (an LRU cache keeps its items in a list so that moving one to the front is a pointer change), and for code that holds on to nodes.

## An iterator over a nested list

An **iterator** gives the items of a collection one at a time, remembering its place, and does not build the whole sequence first. For a **nested list** such as `[[1, [2]], 3]`, a list whose items are integers or lists to any depth, the iterator has to remember where it is in **each** list it is inside, and that is a **stack of iterators**: one for each level, with the list being read at the top.

```pseudo
class NestedIterator
    stack = a list holding an iterator over the nested list
    kept = none
    has_kept = no

    function has_next()
        while has_kept is no and the stack is not empty
            ask the iterator at the top for its next item
            if it has no more items then remove it from the stack     // one level up
            otherwise if the item is a list then put an iterator over it on the stack
            otherwise kept = the item, has_kept = yes
        return has_kept

    function next()
        if has_next() is no then raise an error
        has_kept = no
        return kept
```

The integer has to be **kept**, because `has_next` has to find it to know that it is there, and it can be asked twice in a row. A version that returns the integer and forgets it loses one each time.

> [!worked] The nested list [[1, [2]], 3]
> The list is `[[1, [2]], 3]`. The stack holds an iterator over the outer list. `has_next`: the top gives the list `[1, [2]]`, so an iterator over it is put on the stack; the top gives 1: kept. `next` returns 1. `has_next`: the top gives `[2]`, so a third iterator is pushed; the top gives 2: kept. `next` returns 2. `has_next`: the top has no more, so it is removed; the one below has no more, so it is removed; the outer iterator gives 3: kept. `next` returns 3. `has_next`: the outer iterator has no more, so it is removed; the stack is empty, and the answer is no.

The nesting may be thousands of levels deep, and a recursive flatten raises a `RecursionError` at about a thousand in Python. The stack of iterators lives on the heap and is only as deep as the nesting. And it is **lazy**: a part of the nested list that has not been reached has not been looked at. The same idea, a stack that remembers the path, walks a tree in order without recursion.

> [!mistakes]
> - Flattening the whole list in the constructor.
> - A `has_next` that uses up the integer it finds.
> - Forgetting to remove an iterator that has no more items.

## A recipe

1. **Draw the nodes and the arrows** for the smallest case that has every case: an empty list, one node, two nodes, a longer list.
2. **Write the pointer changes in order** on the drawing. Before you overwrite a `next`, ask whether anything else still reaches what it pointed at.
3. **Find the node before.** For an insert or a remove, hold the predecessor; a dummy node makes the head one.
4. **Keep the extra fields true.** A tail and a size must be right after every operation, in the first node added, the last removed and the empty list.
5. **Walk once,** carrying the node, and never ask for an index in a loop.
6. **Check against a Python list** on many small random operations.

> [!model] A chain of paper clips. To add a clip in the middle, you open the chain at one point, hook in the new clip, and close it: nothing else moves. To reach the fifth clip, though, you have to count along the chain from the end you are holding. An array is a row of boxes with numbers on them: you can reach box five at once, but making room for a new box in the middle means sliding the others along.

> [!say] "A linked list is a head and a chain of nodes, each with a value and a reference to the next. Inserting after a node I hold is two pointer changes, copy first and then link; removing a node needs the node before it, so I use a dummy in front to make the head ordinary. Reaching an index is a walk, so I never index in a loop. I reverse with previous, current and following, and I find the middle and a cycle with a slow and a fast pointer. Against an array, the list wins at the front and for rewiring, and the array wins by index and in practice, so I'd say which operations the program does most."

## Key terms

- **Node:** a value and a reference to the next node.
- **Head:** the first node; the list is the head.
- **Tail:** the last node, when the list keeps a reference to it so that adding at the end costs one step.
- **Reference, pointer:** the link from a node to another, none when it leads nowhere.
- **Singly linked list:** each node points at the next only. **Doubly linked list:** each node points at the next and the previous.
- **Dummy (sentinel) node:** an extra node in front of the head, so that the head is not a special case.
- **Traversal:** walking from the head, following `next`.
- **In place:** changing the links of the list itself, using a constant amount of extra memory.
- **Slow and fast pointers:** two references that move one and two nodes a step; they find the middle, and they meet inside a cycle.
- **Cycle:** a list whose last node points back at an earlier node.
- **Iterator:** an object that gives the items of a collection one at a time and remembers its place.

## Interview questions

### Reverse a linked list. {basic}

Walk with three variables: `previous` (none at first), `current` (the head) and `following`. In the loop remember `following = current.next`, turn the link with `current.next = previous`, then step: `previous = current`, `current = following`. Return `previous`. O(n) time and O(1) memory, and it works for any length because it is a loop. Say why the order of the first two lines matters.

### Find the middle of a linked list. {basic}

Move `slow` one node and `fast` two nodes at a time, while `fast` and `fast.next` exist. When the loop ends, `slow` is the middle: for an even length, the second of the two middle nodes. One pass, no length needed. Test the empty list and a list of one node.

### Detect a cycle in a linked list. {tricky}

Two pointers, one at twice the speed. If there is a cycle they meet, because inside the loop the fast pointer gains one node on the slow one at each step; if the fast pointer reaches the end there is none. O(n) time and O(1) memory, against a set of the nodes seen, which is O(n) memory. Compare nodes, not values.

### Remove the nth node from the end. {tricky}

Use a dummy node in front, and two pointers n apart: move the first n nodes ahead, then move both until the first is at the last node; the second is then the node before the one to remove. One pass, and removing the head is no special case.

### When would you use a linked list and not an array? {scenario}

When the operations are at the ends or at a node already held, and not by index: a queue, a free list, an LRU cache. An array wins by index, by cache locality and by memory per item, and is the default. Python's own advice is `collections.deque` for a queue and not a list.

### Why is insertion into a linked list O(1), but insertion by index O(n)? {scenario}

The insertion itself, after a node you hold, is two pointer changes. Getting to the node before index i takes i − 1 steps. It is O(1) only when you already have the node, and O(n) when you have to find it. An array's insertion is the reverse: finding the place is free, and making room costs.

### Flatten a nested list lazily. {scenario}

Keep a stack of iterators, one for each level of nesting. To find the next integer, look at the top iterator: a list is pushed as a new iterator, an integer is kept, and an iterator that is finished is popped. Keep the found integer until `next` takes it, so that `has_next` can be called twice. No recursion, memory proportional to the depth, and parts of the list that are not reached are never looked at.

> [!cheat]
> - Node: value and next; list: the head; empty list: the head is none.
> - Walk: `node = head; while node: ...; node = node.next`. Never index in a loop (500,500 visits for 1,000).
> - Insert after a node you hold: `new.next = node.next` first, then `node.next = new`. Wrong order: the rest is lost.
> - Remove: change the `next` of the node before; a dummy in front removes the head case; after a removal do not move on.
> - Tail and size: the first node is head and tail; removing the last moves the tail back; the only node leaves both none.
> - Reverse: following, then turn, then step; return previous.
> - Slow and fast: the middle when fast ends; a cycle when they meet (compare nodes).
> - Costs: index Θ(n) against Θ(1); insert at the front Θ(1) against Θ(n); a list wins at the front and for rewiring, an array in practice.
> - Nested iterator: a stack of iterators; keep the found integer; no recursion.

**Further reading:** Wikipedia, "Linked list" · Python tutorial, "Using lists as queues" · Python documentation, "collections.deque"
