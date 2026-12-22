# Binary Search Trees 2
*A cancellation that preserves the index*

> [!oneline] The ordered sequence gives a useful way to check a tree edit. After deleting one key, inorder should give the old sequence with exactly that key removed. The same order also exposes swapped keys and answers rank queries.

## A cancellation that preserves the index

Your ticket service keeps the available seat numbers in a search tree. Seat 8 sells. It happens to be the root, with cheaper seats to its left and more expensive seats to its right. Clearing the root would lose both groups. How do you remove a single key and keep every other lookup correct?

```mermaid
flowchart TD
  N0["8"]:::green --> N1["3"]:::blue
  N0 --> N2["12"]:::green
  N1 --> N3["1"]:::blue
  N1 --> N4["6"]:::blue
  N2 --> N5["10"]:::green
  N2 --> N6["14"]:::blue
```
Figure: Follow the successor. Replace 8 with 10. Keep both subtrees.

Sell 8 in the tree above. Could 12 simply take its place while 10 remains on the right?

No. In that arrangement 10 would be smaller than its new ancestor 12 yet still on its right. The smallest key on the right is 10. Copy 10 into the old position and remove its old occurrence.

## 1 · Delete a key without losing its children

A complete rebuild collects all n keys, removes 8, then constructs a new tree. That can restore balance, but touches all n records even if the sold seat was a leaf.

Search until the key matches. A leaf returns an empty link. A node with one child returns that child. With two children, go right once and then left as far as possible. This successor has no left child, so its own deletion reduces to an easier case. Save the returned root at every level.

| Case | Return to the caller | Reason |
| --- | --- | --- |
| Leaf | Empty link | No keys survive below it |
| Only left | Left child | All of its keys still fit |
| Only right | Right child | Same argument |
| Two children | Repaired node | The successor takes this key’s place |

A recursive edit takes O(h) time and O(h) call space. A successful deletion can change the height. Replacing a key in a record also requires moving its associated payload.

> [!worked] Remove a two-child key
> Delete 20 from an index with left child 9 and right child 35. The left child of 35 is 25, and 25 has a right child 28. Which link is most likely to disappear in a buggy implementation?
>
> | Link | Before | After |
> | --- | --- | --- |
> | Root key | 20 | 25 |
> | Root left | 9 | 9 |
> | Root right | 35 | 35 |
> | Left of 35 | 25 | 28 |

The easily missed link is 28. The successor is the first node on the right side with no left child. It can still own a right subtree. That entire subtree is above 25 and below 35, so it belongs in the old position of 25. Dropping the old node without reconnecting 28 loses a valid record.

```pseudo
remove(p, key)
if p is missing return missing
if key < p.key then p.left = remove(p.left, key)
else if key > p.key then p.right = remove(p.right, key)
else if p.left is missing return p.right
else if p.right is missing return p.left
else
    s = minimum(p.right)
    p.record = s.record
    p.right = remove(p.right, s.key)
return p
```

## 2 · Find the kth smallest key

In the original tree, which seat has rank four? Can you stop before visiting 12?

The first four visits in inorder are 1, 3, 6 and 8. Returning 8 immediately avoids visiting the right subtree.

Collecting all keys in a list makes indexing easy but spends O(n) time and memory even for k = 1. Sorting that list would repeat work the tree has already done.

Push the left spine. Pop the next smallest node, decrease k and stop at zero. Only after consuming a node should you descend into its right subtree. A stack entry represents a node whose turn has not yet arrived.

| Pop | Keys still needed | Next move |
| --- | --- | --- |
| 1 | 3 | Return to 3 |
| 3 | 2 | Enter 6 |
| 6 | 1 | Return to 8 |
| 8 | 0 | Stop |

The first descent costs at most h pushes. Every popped key accounts for one visit and at most h nodes remain pending. Time is O(h + k) with O(h) storage.

> [!worked] Find a rank
> A dashboard asks for rank six in a tree rooted at 30 with four keys on its left. The right child 50 has one left child 40. Suppose every node stores its subtree size. How many ranks can you skip?
>
> | Node | Local rank sought | Decision |
> | --- | --- | --- |
> | 30 | 6 | Skip four smaller keys and 30 |
> | 50 | 1 | Left size one, turn left |
> | 40 | 1 | No smaller key remains |

At a node with L keys on the left, its own local rank is L + 1. A right turn discards exactly L + 1 candidates. A left turn keeps the requested rank unchanged. This converts a repeated query into one path, at the cost of maintaining a size after every edit.

```pseudo
select(p, k)
while p exists
    r = 1 + size(p.left)
    if k equals r return p
    if k < r then p = p.left
    else
        k = k - r
        p = p.right
return missing
```

## 3 · Recover a swapped pair

A damaged index yields 1, 10, 6, 8, 3, 12, 14. Which two entries moved?

10 and 3. The first drop is 10 to 6 and the last is 8 to 3. The smaller misplaced key is 3, even though the first drop ends at 6.

Sorting a copy and comparing positions takes O(n log n) time and O(n) space. The promise that exactly two keys were exchanged lets us keep only the endpoints of the drops.

Inorder should increase strictly. At the first drop save the previous key. At every drop update the smaller endpoint to the current key. With adjacent swapped ranks there is just one drop. Return the smaller endpoint first, as required by this exercise.

| Read | Saved large | Saved small |
| --- | --- | --- |
| 1 then 10 | — | — |
| 6 | 10 | 6 |
| 8 | 10 | 6 |
| 3 | 10 | 3 |
| 12 then 14 | 10 | 3 |

One inorder traversal takes O(n) time. Beyond its O(h) stack, only the previous key and two endpoints are needed.

> [!worked] Find exchanged keys
> Compare these two damaged histories. Start from 2, 5, 7, 11, 13. First exchange adjacent values 5 and 7. Then start again and exchange 2 and 11. Is the number of drops the number of wrong entries?
>
> | History | Drops | Recovered pair |
> | --- | --- | --- |
> | 2 7 5 11 13 | 7 to 5 | 5 and 7 |
> | 11 5 7 2 13 | 11 to 5 and 7 to 2 | 2 and 11 |

A large key moved earlier rises above the following key. A small key moved later sits below the preceding key. When their positions touch those observations describe one edge. For separated positions they describe two. Values outside the exchanged positions kept their relative order.

```pseudo
first = last = previous = missing
for key in inorder(root)
    if previous exists and previous > key
        if first is missing then first = previous
        last = key
    previous = key
return (last, first)
```

## 4 · Find a fork and count edges

Find the distance from 1 to 6. What part of both searches should be ignored?

Both start at 8 and go to 3. Their paths split there. The route is 1 → 3 → 6, so its length is two edges.

Building two full ancestor lists uses O(h) storage. For a strict BST the comparisons themselves tell you how long the common part lasts.

Order the targets. While both lie below the current key, go left. While both lie above, go right. At a split or equality, restart a search for each endpoint from this node. Count moves. If either walk misses, return the missing result even if the split looked plausible.

| Endpoints | Split | Distance |
| --- | --- | --- |
| 1 and 6 | 3 | 1 + 1 |
| 3 and 6 | 3 | 0 + 1 |
| 6 and 10 | 8 | 2 + 2 |
| 5 and 10 | 8 | Missing 5 |

Three walks of height at most h take O(h) time and O(1) auxiliary space. In an unordered tree these comparisons cannot identify an ancestor.

> [!worked] Measure a route
> Two records have depths 5 and 7. Their lowest common ancestor has depth 3. Draw both root paths. How much of the 12-edge total was counted twice?
>
> | Quantity | Edges | Contribution |
> | --- | --- | --- |
> | Root to fork | 3 | Subtract twice |
> | Fork to first | 2 | Keep |
> | Fork to second | 4 | Keep |

The distance is 5 + 7 − 2 × 3 = 6. The formula also handles an ancestor as an endpoint. If the shallower node is the fork, the shorter arm contributes zero. If both references name the same node, both arms are empty.

```pseudo
while p exists and p.key is outside [a, b]
    move toward both keys
if p is missing return missing
leftSteps = stepsFrom(p, a)
rightSteps = stepsFrom(p, b)
if either walk failed return missing
return leftSteps + rightSteps
```

## 5 · Rebuild a long chain

Inserting increasing keys into an empty plain BST produces a chain. Which key should be the root of [2, 4, 7, 8, 10, 12]?

Either middle works. Picking the upper middle gives 8 with three smaller keys and two larger ones.

Reinserting the sorted traversal into an empty plain BST recreates the chain. Six inserts already take 15 comparisons against existing nodes.

Collect keys in inorder once. For a half-open slice choose its middle, build the left slice ending there, and start the right slice one index later. The caller connects the returned subtrees directly.

| Slice | Middle key | Child sizes |
| --- | --- | --- |
| [0, 6) | 8 | 3 and 2 |
| [0, 3) | 4 | 1 and 1 |
| [4, 6) | 12 | 1 and 0 |

The rebuild costs O(n) time and a temporary O(n) list. It restores balance once. Uncontrolled future inserts can make another chain.

> [!worked] Rebuild from sorted input
> A maintenance job imports 1,023 ordered records. A plain ascending insertion visits 1,023 × 1,022 / 2 = 522,753 existing nodes. How many occupied levels can a midpoint rebuild use?
>
> | Level | Capacity there | Total capacity |
> | --- | --- | --- |
> | 1 | 1 | 1 |
> | 2 | 2 | 3 |
> | 5 | 16 | 31 |
> | 10 | 512 | 1,023 |

The capacity up to level h is 2^h − 1. Exactly ten levels suffice for 1,023 keys. The same result cannot be promised after an arbitrary series of writes. In a service, decide whether rebuild pauses fit the workload or whether to maintain balance continuously.

```pseudo
build(lo, hi)
if lo >= hi then return missing
mid = lo + floor((hi - lo) DIV 2)
p = new node(keys[mid])
p.left = build(lo, mid)
p.right = build(mid + 1, hi)
return p
```

## Design lab · A leaderboard with cancellations

The event desk sells numbered passes. The operator can withdraw a pass, restore one or ask for the median available number. Every key is distinct. The existing tree only stores the key and two child links. A sequence of rank requests repeatedly walks the same prefix.

```mermaid
flowchart TD
  A["40|size 7"]:::blue --> B["20|size 3"]:::green
  A --> C["70|size 3"]:::blue
  B --> D["10|size 1"]:::grey
  B --> E["30|size 1"]:::grey
  C --> F["60|size 1"]:::green
  C --> G["80|size 1"]:::grey
```
Figure: The fourth key is 40. Its successor 60 sits two links away.

### Make the size checkable

Store size zero for an empty link. A real node contributes itself plus both child sizes. This local equation lets an auditor verify the entire index with a postorder traversal. Recompute rather than decrementing unconditionally. A cancellation may ask for an absent key.

```pseudo
refresh(p)
    p.size = 1 + size(p.left) + size(p.right)
    return p

audit(p)
    if p missing return 0
    measured = 1 + audit(p.left) + audit(p.right)
    require measured equals p.size
    return measured
```

### Withdraw 40, then withdraw it again

Move 60 into the root record. The recursive call to erase 60 from below 70 makes the old successor link empty. Refresh 70 first and the new root second. The former left region stays intact. The second request follows 60, 20, 30 and stops at a missing right link.

```mermaid
flowchart TD
  A["60|size 6"]:::green --> B["20|size 3"]:::blue
  A --> C["70|size 2"]:::green
  B --> D["10"]:::grey
  B --> E["30"]:::grey
  C --> G["80"]:::grey
```
Figure: Two stored sizes changed. A retry must leave them at six and two.

| Request | Root rank | Local decision | Answer |
|---|---|---|---|
| Third | 4 | Left, then right | 30 |
| Fourth | 4 | Stop at root | 60 |
| Fifth | 4 | First in right subtree | 70 |
| Seventh | 4 | Rank exceeds size | Missing |

> [!mistakes] A size bug can hide behind correct inorder output
> A stale count under 70 leaves the sorted keys unchanged. It can still cause a later rank query to skip the wrong number of records. Run both checks after a leaf removal, a one-child removal, a two-child removal and a retry.

### Decide whether indexing pays

For a static set with frequent rank queries a sorted array gives direct access by index. On a changing set it may shift many records per write. A size field reduces rank lookup to one descent but cannot repair a skewed tree. Measure the deepest search path and the number of writes before promising logarithmic response time.

## Implementation lab

Build a seat allocator. Load seven sorted keys, sell the median, then repeat the sale. After each change, compare inorder with the remaining list. Ask for the third available seat and the number of edges from it to the cheapest seat. Record how many nodes the rank query visits before and after rebuilding.

### Checks to run by hand

| Task | Watch for | Rule |
|---|---|---|
| Remove a two-child key | Losing the successor’s right child | Save the new subtree root after every deletion. |
| Find a rank | Counting pushes instead of pops | Count inorder visits from one and stop at k. |
| Find exchanged keys | Stopping at the first descent | Keep the high end of the first drop and the low end of the last. |
| Measure a route | Treating a split as proof of presence | Look for the fork, then confirm both endpoints. |
| Rebuild from sorted input | Reinserting in ascending order | Pick a midpoint and exclude it from both halves. |

## Practice with explanations

**1. Which node can replace a key with two children?**

Minimum of the right subtree. The minimum leaves every remaining right key larger.

**2. Delete the root 4 with only child 7. What is the new root?**

7. The caller saves the surviving child returned by deletion.

**3. Which order yields increasing keys in a strict BST?**

Inorder. The left region precedes the root and the right follows.

**4. With 3 keys on the left, which local rank on the right gives overall rank 9?**

5. Skip the three smaller keys and the pivot itself.

**5. Which pair is misplaced in 1, 7, 5, 3, 9?**

3 and 7. The first high and last low restore increasing order.

**6. What does increasing inorder imply about shape?**

Nothing about balance. Chains can have the same inorder as balanced trees.

**7. How far is a stored key from itself?**

0. The path traverses no edge.

**8. How many occupied levels suffice for 31 sorted keys?**

5. Five full levels hold 1 + 2 + 4 + 8 + 16 keys.

## Key terms

- **Subtree root** — The link a caller must reconnect after an edit.
- **Rank** — A position in increasing order, starting at one.
- **Descent** — Two consecutive inorder keys in decreasing order.
- **Split point** — The first key between two requested keys, inclusive.
- **Midpoint** — A choice that gives each half nearly the same number of keys.

## Interview questions

### Does copying the successor preserve node identity? {basic}

No. A client holding a reference to the old node now observes a different record. If identity is part of the interface, transplant the successor node and repair its links instead. Check both the root case and a successor immediately to the right.

### Why might search work while rank selection fails? {tricky}

Key order and stored sizes are separate invariants. Deleting a node without fixing an ancestor’s size can leave comparisons correct and send a rank query into the wrong subtree. Recompute sizes from the edited link back to the root.

### Would this repair arbitrary corruption? {scenario}

The reasoning depends on exactly one exchanged pair and strict keys. For untrusted input, validate the candidate repair by checking all inherited bounds or a fresh inorder traversal. A sequence with three drops cannot come from one swap of distinct keys.

### What changes in the general ancestor exercise? {tricky}

The editor supplies two actual nodes in an unordered binary tree. Use identity, descend both sides, and combine their answers. Equal numeric values cannot identify an object. The next lecture works through that case.

### How do you verify a rebuild when two shapes are valid? {scenario}

Compare the inorder output with the input, then compute both child heights bottom up. A difference greater than one at any node breaks the balance requirement. A root-only check misses deep chains.

> [!cheat]
> - **Remove a two-child key** — Save the new subtree root after every deletion.
> - **Find a rank** — Count inorder visits from one and stop at k.
> - **Find exchanged keys** — Keep the high end of the first drop and the low end of the last.
> - **Measure a route** — Look for the fork, then confirm both endpoints.
> - **Rebuild from sorted input** — Pick a midpoint and exclude it from both halves.
