# Linked List 3
*swapping pairs, copying a list with random pointers, flattening sorted columns, and an LRU cache*

> [!oneline] The pointers are the data structure. A dummy node and a pointer behind make every change of links the same; a dictionary, or a trick of position, finds the copy of a node; a merge, taken in pairs, joins many sorted lists; and a doubly linked list with a dictionary gives O(1) removal from the middle. Each problem is checked on the shortest lists (none, one node, two nodes, a pointer to itself, a pointer to nothing), where the links go wrong.

## Swap nodes in pairs: three links and a pointer behind

The task: swap the first and second nodes, the third and fourth, and so on, by changing links, not values. An odd last node stays.

The slow way swaps the values of each pair: it writes 100,000 values for 100,000 nodes, and a node that someone else points at changes its value.

The head changes, so put a dummy node in front and let before be the node before the pair. For a pair first, second: first.next = second.next (past the pair), second.next = first, before.next = second. The first line reads second.next, which the second changes, so the order matters. After the swap first is the last node of the pair, so it is the node before the next pair.

```pseudo
function swap_pairs(head)                       // one pass, O(1) memory
    dummy = new node before head
    before = dummy
    while before.next is not nothing and before.next.next is not nothing
        first = before.next
        second = first.next
        first.next = second.next
        second.next = first
        before.next = second
        before = first
    return dummy.next
```

> [!worked] 1 -> 2 -> 3 -> 4 -> 5
> First pair (1, 2): 1 is linked to 3, 2 to 1, the dummy node to 2: 2 -> 1 -> 3 -> 4 -> 5, and before is 1. Second pair (3, 4): 3 is linked to 5, 4 to 3, before (1) to 4: 2 -> 1 -> 4 -> 3 -> 5, and before is 3. One node follows before, so the loop stops.

> [!mistakes]
> - Setting second.next before first.next: the rest of the list is lost.
> - before = second instead of before = first.
> - Swapping values and calling it relinking.
> - Returning head instead of dummy.next.

## Copy a list with a random pointer

The task: copy a list whose nodes also have a random pointer to any node (or nothing). The copy has all new nodes and its random pointers point at the new nodes.

The difficulty: the node a random points at may not have been copied yet. A dictionary from each old node to its copy solves it in two passes (copy all the nodes, then wire next and random through the dictionary), with O(n) extra memory: 100,000 entries for 100,000 nodes.

Weaving needs no dictionary: the list itself remembers where each copy is. First insert every copy right after its old node, so a becomes a, a', and the copy of any node is its next. Then the copy's random is old.random.next. The old random pointers are not changed, so they still work. Last, pull the two lists apart, which also restores the original.

```pseudo
function copy_random_list(head)                 // three passes, O(1) extra memory
    if head is nothing return nothing
    node = head
    while node is not nothing                   // 1: a copy after each node
        copy = new node with node.value
        copy.next = node.next
        node.next = copy
        node = copy.next
    node = head
    while node is not nothing                   // 2: the copy's random
        if node.random is not nothing
            node.next.random = node.random.next
        node = node.next.next
    new_head = head.next
    node = head
    while node is not nothing                   // 3: pull the lists apart
        copy = node.next
        after = copy.next
        node.next = after
        if after is nothing then copy.next = nothing else copy.next = after.next
        node = after
    return new_head
```

> [!worked] a -> b -> c with a.random = c and b.random = a
> Woven: a -> a' -> b -> b' -> c -> c'. a'.random = a.random.next = c'. b'.random = b.random.next = a'. c'.random is nothing. Pulled apart: a' -> b' -> c' and the original a -> b -> c.

> [!mistakes]
> - Pointing the copy's random at the old node.
> - Leaving the copies woven into the original.
> - Setting the randoms in the pass that pulls the lists apart: the copies are no longer next to the old nodes.
> - Not handling an empty list.

## Flatten sorted columns: merge k lists in pairs

The task: a top row of nodes is linked by next, and each is the first node of a sorted column linked by down. Flatten into one sorted list linked by down, with every next set to nothing, reusing the nodes.

The slow way collects all the values, sorts them and builds new nodes: it ignores that every column is already sorted. Merging the columns one after another reuses the nodes, but the growing list is walked again for every column: about N times k over 2 comparisons. For 64 columns of 100 nodes that is 205,480.

Collect the first node of every column before merging (merging changes the down links). Merge them in pairs, then the results in pairs, until one list is left: about log2(k) rounds that each touch every node once. For the same 64 columns that is 38,266 comparisons in 6 rounds. Finish by setting the next of every node to nothing.

```pseudo
function merge_down(a, b)                       // two sorted lists, by down
    dummy = new node
    tail = dummy
    while a is not nothing and b is not nothing
        if b.value < a.value
            tail.down = b
            b = b.down
        else
            tail.down = a
            a = a.down
        tail = tail.down
    if a is not nothing then tail.down = a else tail.down = b
    return dummy.down

function flatten(head)                          // O(N log k) for N nodes in k columns
    lists = the first node of every column, by next
    if lists is empty return nothing
    while lists has more than one list
        merged = empty
        for each pair lists[i], lists[i + 1]
            add merge_down(lists[i], lists[i + 1]) to merged
        if the count is odd, add the last list to merged
        lists = merged
    set next to nothing on every node of lists[0], walking by down
    return lists[0]
```

> [!worked] the columns 1 -> 4, 2 -> 3 -> 9 and 5
> Round 1: merge the first two: 1 -> 2 -> 3 -> 4 -> 9; the third list, 5, is carried to the next round. Round 2: merge 1 -> 2 -> 3 -> 4 -> 9 with 5: 1 -> 2 -> 3 -> 4 -> 5 -> 9.

> [!mistakes]
> - Merging before collecting the columns: the next links of the top row are the only way to find them.
> - Forgetting to clear next at the end.
> - Merging one after another: O(N · k).

## An LRU cache: a dictionary and a doubly linked list

The task: a cache that holds at most capacity entries; when it is full and a new key arrives it drops the entry used least recently. get and put both count as a use, and both must be O(1).

The slow way keeps a dictionary for the values and a list of the keys, oldest first. Every use scans the list for the key and moves it to the end: for a cache of 300 entries and 10,000 operations on 600 keys it looks at 725,474 keys.

Keep the keys in a doubly linked list, oldest first, between two sentinel links (they hold no key, so no real link is first or last). The dictionary maps each key to its link, which is found in O(1). A use unlinks the link (link.prev.next = link.next and link.next.prev = link.prev) and appends it before the newest sentinel. To drop the oldest entry, unlink the link after the oldest sentinel and delete its key from the dictionary. The same 10,000 operations make 16,216 link changes, whatever the capacity.

```pseudo
class LRU(capacity)
    links = empty dictionary from key to link
    oldest, newest = two sentinel links, joined to each other

    function unlink(link)
        link.prev.next = link.next
        link.next.prev = link.prev

    function append(link)                       // most recently used end
        link.prev = newest.prev
        link.next = newest
        newest.prev.next = link
        newest.prev = link

    function get(key)
        link = links[key]
        if link is nothing return nothing
        unlink(link)
        append(link)
        return link.value

    function put(key, value)
        link = links[key]
        if link is not nothing
            link.value = value
            unlink(link)
            append(link)
            return
        if links has capacity entries
            old = oldest.next
            unlink(old)
            delete links[old.key]
        link = new link with key and value
        links[key] = link
        append(link)
```

> [!worked] capacity 2: put a = 1, put b = 2, get a, put c = 3, get b, get a
> After the puts the order is a, b. get a gives 1 and the order is b, a. put c finds the cache full and drops b: a, c. get b gives nothing. get a gives 1: c, a. The keys at the end, oldest first, are c and a.

> [!mistakes]
> - Moving a key to the newest end on put but not on get.
> - A singly linked list: the link before the one to remove is not known.
> - No sentinel links: special cases for the first and the last link.
> - Forgetting to delete the key of the dropped link from the dictionary.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| change the places of neighbouring nodes | a dummy node, a pointer behind, three links | one pass, O(1) memory |
| copy nodes that point at each other | a dictionary old to new, or weave the copies in | O(n), with O(n) or O(1) extra memory |
| merge many sorted lists | merge in pairs | O(N log k) |
| remove from the middle in O(1) | a doubly linked list | a few pointer changes |
| find a key and its place in O(1) | a dictionary from key to link | O(1) per operation |
| the least recently used | a list ordered by use, with the oldest at one end | O(1) per operation |
| a list that must keep its nodes | change links, never the value | no copying |

## A recipe

1. **Draw the list** for the shortest cases: none, one node, two nodes, a pointer to itself, a pointer to nothing.
2. **Say which links change** and write them in the order that does not lose one.
3. **Keep a pointer behind** (or a dummy node in front) so that the change is the same for the first node.
4. **Find the copy of a node** with a dictionary or by its position in the woven list.
5. **Merge in pairs** when there are many sorted lists.
6. **Use sentinel links** in a doubly linked list so that no link is first or last.
7. **Check against a simple model,** an array or a dictionary, on many small random inputs.

```mermaid
flowchart TD
  Q["A list problem with<br>more than one pointer"] --> W{"What is it<br>about?"}
  W -->|"change neighbours"| S["Dummy node, before,<br>three links"]
  W -->|"copy with random"| C["Weave the copies in<br>or use a dictionary"]
  W -->|"many sorted lists"| F["Merge in pairs"]
  W -->|"least recently used"| L["Dictionary to link<br>and a doubly linked list"]
  S --> E["Check none, one, two nodes,<br>a pointer to itself"]
  C --> E
  F --> E
  L --> E
```
Figure: Choosing the moves for a linked list problem with more than one pointer.

> [!model] A small desk holds only the three books used last. Each time a book is used it goes on top of the pile, and when a fourth comes the one at the bottom goes back to the shelf. Finding a book in a pile means looking through it; but if every book is tied to its neighbours by a string and a card index says where each book sits, any book can be pulled out and put on top without looking at the others.

> [!say] "To swap pairs I put a dummy node in front and keep a pointer before the pair; for first and second I set first.next to second.next, second.next to first and before.next to second, then before to first. To copy a list with random pointers I either keep a dictionary from old node to copy, or weave each copy in right after its old node, so the copy's random is old.random.next, and then pull the two lists apart and restore the original. To flatten sorted columns I treat them as k sorted lists and merge them in pairs, which is O(N log k), where merging one after another is O(N times k). For an LRU cache I use a dictionary from key to link and a doubly linked list ordered by use between two sentinel links: get and put unlink the link and append it at the newest end, and when full I drop the link after the oldest sentinel and delete its key. Everything is a dictionary lookup and a few pointer changes, so it is O(1). I check the short lists and the pointer-to-itself cases against a simple model."

## Key terms

- **Pair swap:** exchanging the places of two neighbouring nodes by changing links.
- **Random pointer:** an extra pointer of a node that can point at any node of the list, or at nothing.
- **Deep copy:** a copy in which every node is new and every pointer points inside the copy.
- **Weave:** putting each copy right after its old node, so that a copy is found by the next of the old node.
- **Column:** a sorted list linked by down, starting at a node of the top row.
- **Doubly linked list:** a list in which every link has a prev as well as a next.
- **Sentinel:** a link that holds no key and marks an end of a list, so that no real link is first or last.
- **LRU:** least recently used; the entry that was used longest ago, which is dropped first.
- **Eviction:** dropping an entry from a cache to make room.

## Interview questions

### Swap every two adjacent nodes of a linked list. {basic}

Put a dummy node in front and keep before, the node before the pair. For first and second set first.next = second.next, second.next = first, before.next = second, then before = first. Return dummy.next. O(n) time, O(1) memory, no recursion and no values copied.

### Copy a linked list with a random pointer. {tricky}

Two passes with a dictionary from each old node to its copy, or three passes with O(1) memory: insert each copy after its old node, set each copy's random to old.random.next, and pull the two lists apart. Restore the original.

### Flatten a list of sorted columns. {tricky}

It is merging k sorted lists: collect the first node of each column, merge them in pairs until one list is left (O(N log k)), and set the next of every node to nothing. Merging one after another is O(N times k).

### Design an LRU cache with O(1) get and put. {scenario}

A dictionary from key to a link, and a doubly linked list of links ordered by use, between two sentinel links. On get or put, unlink the link and append it at the most recent end; when full, drop the link after the oldest sentinel and delete its key. Every operation is a dictionary lookup and a few pointer changes.

### Why does the LRU cache need a doubly linked list and not a singly linked one? {tricky}

To remove a link from the middle you must change the next of the link before it. With a dictionary you reach the link in O(1), but only a prev pointer gives you the link before it in O(1); in a singly linked list you would have to walk from the start to find it.

> [!cheat]
> - Swap pairs: dummy node; three links in order; before = first; return dummy.next.
> - Copy with random: dictionary, or weave a, a', b, b'; the copy's random is old.random.next; restore the original.
> - Flatten: collect the column heads first; merge in pairs; clear next.
> - LRU: dictionary to link, doubly linked list with two sentinels; get and put unlink and append at the newest end.
> - Check none, one, two nodes, a pointer to itself, a pointer to nothing.

**Further reading:** Wikipedia, "Doubly linked list", "Cache replacement policies" and "Linked list"
