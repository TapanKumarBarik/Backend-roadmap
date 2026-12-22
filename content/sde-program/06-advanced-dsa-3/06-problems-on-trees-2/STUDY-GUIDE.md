# Problems on Trees 2
*Can you restore a tree from a log?*

> [!oneline] Use a queue when a record describes a whole level or a pair of child slots. Use a subtree total when the answer depends on everything below an edge. Use a remaining target when the question follows one root-to-leaf route.

## Can you restore a tree from a log?

A worker restarts halfway through processing an expression tree. Its log contains 5, 2, 8. Did 8 sit beside 2 or under it? A recovery format has to preserve the shape, including links that went nowhere.

```mermaid
flowchart TD
  N0["5"]:::green --> N1["2"]:::green
  N0 --> N2["8"]:::green
  N1 --> N3["1"]:::blue
  N1 --> N4["3"]:::blue
  N2 --> N5["7"]:::blue
  N2 --> N6["9"]:::blue
```
Figure: Read one level at a time. Start with 5. Queue 2 before 8.

Remove 2 and its whole branch. What must come immediately after 5 in the log?

A missing marker, then 8. The full output is [5,−1,8,7,9,−1,−1,−1,−1]. Only real parents produce slots.

## 1 · Write a lossless snapshot

Storing just the values in breadth-first order makes a left-only child indistinguishable from a right-only child. Storing implicit heap positions can leave exponentially many holes on a long chain.

Write the root once. For each real parent taken from a FIFO queue, write its left and right values in order, using −1 for missing links. Queue real children only. Keys must be nonnegative and the empty tree is [].

| Parent | Append | Queue after |
| --- | --- | --- |
| start | 5 | 5 |
| 5 | −1 8 | 8 |
| 8 | 7 9 | 7 9 |
| 7 | −1 −1 | 9 |
| 9 | −1 −1 | empty |

For a nonempty tree of n nodes, the output has 1 + 2n entries. Time is O(n), with O(w) extra space for maximum level width w. Keep even the trailing missing markers in this format.

> [!worked] Save the shape
> A compact encoder drops all final nulls. For a tree with just a root 0 and a left child 6, compare the streams. A consumer expects two explicit slots per parent.
>
> | Format | Stream | Issue |
> | --- | --- | --- |
> | Full | 0 6 −1 −1 −1 | self-contained |
> | Trimmed | 0 6 | requires implicit suffix |
> | Values only | 0 6 | side ambiguous |

There are n−1 real child edges and 2n child slots, hence n+1 missing markers. The count checks the length but cannot detect swapping a real child with its sibling slot. Validate the structure and the data independently.

```pseudo
if root missing return []
write root and queue it
while queue has parents
    p = take front
    for c in [p.left, p.right]
        if c missing write −1
        otherwise write c.value and queue c
```

## 2 · Rebuild from the parent queue

Decode [4,−1,6,2,−1,−1,−1]. Whose left child is 2?

It belongs to 6. The missing left child of 4 consumes no pair of its own.

Array formulas 2i+1 and 2i+2 assume every possible parent has space. Here index 3 belongs to the next real parent, even if an earlier position was empty.

Create the root, queue it and start the cursor at one. Pop each parent, consume two tokens and attach freshly allocated children in order. Enqueue each real child immediately.

| Parent | Cursor before | Children | Cursor after |
| --- | --- | --- | --- |
| 4 | 1 | missing 6 | 3 |
| 6 | 3 | 2 missing | 5 |
| 2 | 5 | both missing | 7 |

Each slot is read once. The reconstructed nodes cost O(n) and the queue uses O(w) more. The exercise guarantees valid input. A real decoder should reject truncated pairs and trailing data.

> [!worked] Restore the shape
> An importer receives [1,−1,−1,3,−1]. Its length is odd, yet the extra data has no parent. Track the number of pending parents before allocating the entire result.
>
> | Tokens | Pending before | Pending after |
> | --- | --- | --- |
> | 1 | 0 | 1 |
> | −1 −1 | 1 | 0 |
> | 3 −1 | 0 | reject |

After a pair the number pending changes by real children minus one. Zero means the tree has closed. At end of stream any positive count is a truncated tree. This permits an O(1) space validation pass before construction.

```pseudo
if stream empty return empty tree
read and validate root then queue it
while queue not empty
    require two more slots
    p = take front
    attach and enqueue each real child in slot order
require cursor equals length
return root
```

## 3 · Subtract the even levels

In the original snapshot compute odd levels minus even levels with root at level 1.

5 − (2 + 8) + (1 + 3 + 7 + 9) = 15.

Collect every level as a list, then revisit the lists to sum them. This stores n values even on a chain.

Freeze the queue length, add each value multiplied by the current sign and flip the sign once per complete level. Alternatively pass a flipped sign to each recursive child.

| Level | Values | Contribution | Running |
| --- | --- | --- | --- |
| 1 | 5 | 5 | 5 |
| 2 | 2 8 | −10 | −5 |
| 3 | 1 3 7 9 | 20 | 15 |

Breadth-first scanning takes O(n) time and O(w) space. With signed values subtracting a loss increases the answer. Do not take the absolute value.

> [!worked] Compute a signed level sum
> A signed budget tree has root −4, children −7 and 6 and a grandchild −2 under 6. Re-rooting a child subtree makes its own root odd again. How can you combine two such local answers?
>
> | Subtree | Own value | Child results | Difference |
> | --- | --- | --- | --- |
> | −7 | −7 | 0 and 0 | −7 |
> | 6 | 6 | −2 and 0 | 8 |
> | Root | −4 | −7 and 8 | −5 |

Every descendant changes parity when attached under one new parent. Subtract both local differences to flip all those signs in a single operation. The recursive version uses O(h) memory, which is useful for wide shallow trees.

```pseudo
difference(p)
    if p missing return 0
    return p.value - difference(p.left) - difference(p.right)
```

## 4 · Cut two equal components

Can you cut the original tree once to make equal sums?

No. The total is 35. Two equal integer sums would have an even total.

Remove each edge temporarily and rescan both components. A tree with n nodes has n−1 edges, so this takes O(n²) time and requires restoring links.

Collect subtree sums in postorder. For total T, look for a non-root sum s with 2s = T. Excluding the root ensures that a real edge gets cut.

| Root of branch | Sum | Twice sum |
| --- | --- | --- |
| 2 | 6 | 12 |
| 8 | 24 | 48 |
| 5 | 35 | excluded |

A set of proper sums gives O(n) expected time and O(n) space. Two passes use O(h) stack space instead. A zero total needs a proper zero subtree.

> [!worked] Split into equal sums
> Compare a zero root with children 3 and −3 against a zero root with two zero leaves. A shortcut that checks whether half the total occurs anywhere says yes to both.
>
> | Instance | Total | Proper sums | Cut possible |
> | --- | --- | --- | --- |
> | Opposite leaves | 0 | 3 and −3 | no |
> | Zero leaves | 0 | 0 and 0 | yes |
> | Single zero | 0 | none | no |

Each edge has one child endpoint. Its removal isolates exactly that child's subtree, and the remainder stays connected. This proves necessity and sufficiency even with negative weights. Avoid flooring a half on odd totals.

```pseudo
T = sum of whole tree
found = false
subtotal(p)
    if p missing return 0
    s = p.value + subtotal(p.left) + subtotal(p.right)
    if p differs from root and 2 * s equals T then found = true
    return s
subtotal(root)
return found
```

## 5 · Link neighbors across gaps

Remove 3 and 7. Who follows 1 on the last level?

9 follows 1 even though their parents differ. The final node 9 points to null.

Searching separately for each node's neighbor rescans levels. A queue solves it directly but stores a whole frontier.

For the queue version, reset the previous node at every level. Connect it to each new node as you dequeue. Clear the final link explicitly because earlier runs may have left stale pointers.

| Level | Queue at start | Links |
| --- | --- | --- |
| 1 | 5 | 5 → null |
| 2 | 2 8 | 2 → 8 → null |
| 3 | 1 9 | 1 → 9 → null |

Time is O(n). Queue memory is O(w). An alternative uses the links you just built as the next queue and only a head and tail pointer.

> [!worked] Link sparse siblings
> A worker reuses nodes with old next links, including a cycle at the root. Build the new chain left to right using only child links and the already repaired current level.
>
> | Action | Head below | Tail below |
> | --- | --- | --- |
> | Visit first parent with no children | empty | empty |
> | Append child A | A | A |
> | Append child B | A | B |
> | Finish level | A | B points to null |

Clear the root's stale link before starting. Never follow a child’s next pointer while constructing its level. By induction every chain is terminated before it becomes the input chain, so the traversal cannot enter an old cycle.

```pseudo
if root missing return missing
root.next = null
level = root
while level exists
    head = tail = null
    for p along repaired level
        for each real child from left to right
            if tail exists set tail.next = child else head = child
            tail = child
    if tail exists then tail.next = null
    level = head
return root
```

## 6 · Require a leaf at the target

Does target 7 succeed on the original tree?

No. The route 5 → 2 already sums to 7 but must continue. The four leaf totals are 8, 10, 20 and 22.

Copy each path and sum it at the leaf. A tall tree with many short side branches repeats long prefixes.

Subtract each value on entry. At a leaf compare the residual with zero. At an internal node ask whether either real branch succeeds. Missing nodes always fail.

| Target | After 5 | After 2 | At 1 | At 3 |
| --- | --- | --- | --- | --- |
| 7 | 2 | 0 | −1 | −3 |
| 10 | 5 | 3 | 2 | 0 |

Each node receives one remaining amount, giving O(n) time and O(h) stack space. Negative keys make early rejection on overshoot unsafe.

> [!worked] Test a complete route
> A route runs through 8, 5 and −6. Target 7 is below even the first value. A pruning rule designed for positive-only weights loses this route.
>
> | Node | Incoming | Outgoing | Decision |
> | --- | --- | --- | --- |
> | 8 | 7 | −1 | continue |
> | 5 | −1 | −6 | continue |
> | −6 | −6 | 0 | leaf succeeds |

A valid cutoff requires a lower and upper bound on what any remaining suffix can contribute. For repeated queries compute minimum and maximum downward leaf sums per node. A target outside that interval is impossible. Inside, gaps can still exist.

```pseudo
exists(p, remaining)
    if p missing return false
    remaining = remaining - p.value
    if p is leaf return remaining equals 0
    return exists(p.left, remaining) OR exists(p.right, remaining)
```

## Design lab · A streaming restore validator

A message contains one snapshot, split across arbitrary network packets. The receiver must reject damage without allocating a partially trusted tree. A packet can stop in the middle of a child pair. A missing second slot therefore means wait for more input until the message itself ends.

```mermaid
flowchart LR
  A["Token source"]:::blue --> B["Check slots|and key range"]:::green
  B --> C["Build from|valid message"]:::blue
  B --> D["Reject|invalid frame"]:::red
```
Figure: Validate a bounded message before creating its nodes, or stage the new tree until validation finishes.

### A constant-space shape check

Start a nonempty stream with one open slot for the root. Every real token consumes one slot and creates two, increasing the budget by one. Every missing token consumes one slot without replacement. The first token must be real. Reject further tokens once the budget reaches zero.

```pseudo
if message empty accept empty tree
require first token is nonnegative
slots = 1
for token in message
    require slots > 0
    require token is an integer at least -1
    slots -= 1
    if token is real then slots += 2
require slots equals 0
```

| Received part | Slots after each token | Decision |
|---|---|---|
| 8, 0 | 2, 3 | Wait |
| −1, −1 | 2, 1 | Wait |
| 6, −1 | 2, 1 | Wait |
| −1 | 0 | Accept at message end |

```mermaid
flowchart TD
  A["8"]:::blue --> B["0|real key"]:::green
  A --> C["Missing"]:::grey
  B --> D["Missing"]:::grey
  B --> E["6"]:::green
```
Figure: The key zero is real. Its right child 6 consumes the fifth token.

### Which damage can still get through?

The stream [8,−1,0,−1,6,−1,−1] has the same length and the same set of real keys. It also satisfies the budget. It encodes a different tree because zero moved to the right. Shape validation establishes that some tree fits the bytes. To test preservation compare the rebuilt tree with a trusted reference.

| Property | Original | Changed |
|---|---|---|
| Diameter | 2 | 2 |
| Odd minus even | 14 | 14 |
| Boundary | 8, 0, 6 | 8, 6, 0 |
| First child side | Left | Right |

> [!mistakes] Check pointer ownership separately
> A decoder may reuse a child object twice when equal labels appear. A correct copy allocates one fresh node for each real token. Mutate one reconstructed leaf in a test and confirm its sibling and the input tree stay unchanged.

### Limit the allocation

For a valid nonempty message of length m, the node count is (m−1)/2. Reject oversized messages before allocating nodes. For batched data keep the message boundary explicit so an empty snapshot can be distinguished from a missing packet.

## Implementation lab

Write a snapshot checker. Encode the example, rebuild it, then encode again and compare every slot. Compare its diameter and boundary before and after. Corrupt one missing slot and verify that either your validator rejects the snapshot or the reconstructed shape changes.

### Checks to run by hand

| Task | Watch for | Rule |
|---|---|---|
| Save the shape | Discarding the final nulls | Write two slots for every real node. |
| Restore the shape | Indexing a compact stream like a heap | Only real parents consume pairs. |
| Compute a signed level sum | Starting the root at level zero | Flip the sign after a complete level. |
| Split into equal sums | Accepting the whole tree | Only a proper subtree can sit below a cut. |
| Link sparse siblings | Following stale pointers | Keep a tail across parents and terminate each level. |
| Test a complete route | Stopping early at an internal node | Require zero remaining at a real leaf. |

## Practice with explanations

**1. How many tokens encode 5 real nodes in the full format?**

11. The root uses one token and each parent produces two.

**2. Which keys make a numeric −1 marker unsafe?**

Keys including −1. A marker must be distinct from every valid key.

**3. What does [2,−1,5,−1,−1] describe?**

A right child 5. The first child slot is left and missing.

**4. The parent queue is empty but unread slots remain. What should a strict decoder do?**

Reject the stream. No parent owns the remaining slots.

**5. What operation preserves level parity for every node?**

Swap two child subtrees of one node. Sibling subtrees keep their depths.

**6. Why exclude the root in an equal cut?**

It has no incoming edge. A real edge must separate two nonempty parts.

**7. Where should the final node on a level point?**

Null. The chain must terminate even if an older link exists.

**8. A target is reached at an internal node. What must path sum do?**

Keep exploring to a leaf. A remaining suffix could contribute zero.

## Key terms

- **Slot** — A place for a left or right child, including a missing link.
- **Cursor** — The index of the next unread slot.
- **Level parity** — Whether a node lies on an odd or even numbered level.
- **Proper subtree** — A subtree rooted below the original root.
- **Next link** — A pointer to the next real node on the same level.
- **Residual** — The amount a remaining path must still supply.

## Interview questions

### How would you store signed keys too? {basic}

Use a reserved token outside the numeric domain, such as a typed null. Version the format so an older consumer cannot mistake a real negative key for an empty slot.

### Why test both round trips? {tricky}

Encoding a decoded valid stream should give the identical stream. Decoding an encoded tree should give an independent tree with equal shape and values. Two matching bugs can still agree, so include a known hand-written stream.

### Does changing left and right matter? {scenario}

Swapping children preserves every depth. The signed difference and diameter stay fixed, but the snapshot and the boundary order can change.

### How many different cuts work? {tricky}

Count qualifying non-root nodes, including repeated sums. A set collapses duplicates. With n zero nodes, all n−1 edges work.

### Why does connecting siblings fail? {scenario}

The last child of one parent can be followed by the first child of a much later parent. Keep the tail across all parents on the current level, including childless ones.

### How do you list matching paths without copying at every node? {scenario}

Push the current value into a shared buffer, copy only at successful leaves and pop before returning. The work includes the total size of the paths actually returned.

> [!cheat]
> - **Save the shape** — Write two slots for every real node.
> - **Restore the shape** — Only real parents consume pairs.
> - **Compute a signed level sum** — Flip the sign after a complete level.
> - **Split into equal sums** — Only a proper subtree can sit below a cut.
> - **Link sparse siblings** — Keep a tail across parents and terminate each level.
> - **Test a complete route** — Require zero remaining at a real leaf.
