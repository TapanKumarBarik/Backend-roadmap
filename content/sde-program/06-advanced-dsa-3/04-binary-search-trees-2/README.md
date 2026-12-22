# Binary Search Trees 2

<!-- hero: tree -->
**Track 06: Advanced DSA 3 · Lecture 63 of 182 · Day 65** · Prerequisites: [Binary Search Trees 1](../03-binary-search-trees-1/README.md) and [Tree traversals](../../05-advanced-dsa-2/14-trees-1/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/06-advanced-dsa-3/04-binary-search-trees-2.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. Save the new subtree root after every deletion.
> 2. Count inorder visits from one and stop at k.
> 3. Keep the high end of the first drop and the low end of the last.
> 4. Look for the fork, then confirm both endpoints.
> 5. Pick a midpoint and exclude it from both halves.

## Roadmap

Your ticket service keeps the available seat numbers in a search tree. Seat 8 sells. It happens to be the root, with cheaper seats to its left and more expensive seats to its right. Clearing the root would lose both groups. How do you remove a single key and keep every other lookup correct?

> [!key] The ordered sequence gives a useful way to check a tree edit. After deleting one key, inorder should give the old sequence with exactly that key removed. The same order also exposes swapped keys and answers rank queries.

![Follow the successor. 8 connects to 3. 8 connects to 12. 3 connects to 1. 3 connects to 6. 12 connects to 10. 12 connects to 14.](images/overview.svg)

*Replace 8 with 10. Keep both subtrees.*

Throughout this lecture h counts occupied levels on the longest root-to-leaf path. Keys are distinct. The JavaScript examples use N to construct a node, and the Python examples use N as a short name for TreeNode.

## Delete a key without losing its children

### By hand

Sell 8 in the tree above. Could 12 simply take its place while 10 remains on the right?

<details><summary>Reveal the reasoning</summary>

No. In that arrangement 10 would be smaller than its new ancestor 12 yet still on its right. The smallest key on the right is 10. Copy 10 into the old position and remove its old occurrence.

</details>

### Step 1 · Start with a direct approach

A complete rebuild collects all n keys, removes 8, then constructs a new tree. That can restore balance, but touches all n records even if the sold seat was a leaf.

### Step 2 · Save the new subtree root after every deletion

Search until the key matches. A leaf returns an empty link. A node with one child returns that child. With two children, go right once and then left as far as possible. This successor has no left child, so its own deletion reduces to an easier case. Save the returned root at every level.

| Case | Return to the caller | Reason |
| --- | --- | --- |
| Leaf | Empty link | No keys survive below it |
| Only left | Left child | All of its keys still fit |
| Only right | Right child | Same argument |
| Two children | Repaired node | The successor takes this key’s place |

The example below removes every key from 0 to 15 in turn (a leaf, one child, two children and an absent key) and compares the result with the sorted list minus that key. A recursive edit takes O(h) time and O(h) call space. A successful deletion can change the height. Replacing a key in a record also requires moving its associated payload.

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def erase(p, key):
    if not p:
        return None
    if key < p.val:
        p.left = erase(p.left, key)
    elif key > p.val:
        p.right = erase(p.right, key)
    else:
        if not p.left:
            return p.right
        if not p.right:
            return p.left
        s = p.right
        while s.left:
            s = s.left
        p.val = s.val
        p.right = erase(p.right, s.val)
    return p

N = TreeNode
def inorder(p):
    return inorder(p.left) + [p.val] + inorder(p.right) if p else []


def sample():
    return N(8, N(3, N(1), N(6)), N(12, N(10), N(14)))


keys = [1, 3, 6, 8, 10, 12, 14]
for x in range(16):
    assert inorder(erase(sample(), x)) == [k for k in keys if k != x]
t = erase(sample(), 8)
print(t.val, inorder(t))
print(inorder(erase(sample(), 1)), inorder(erase(sample(), 5)))
small = N(5, N(2, None, N(3)))
print(inorder(erase(small, 2)), erase(N(5, N(2, None, N(3))), 5).val)
```

```text
10 [1, 3, 6, 10, 12, 14]
[3, 6, 8, 10, 12, 14] [1, 3, 6, 8, 10, 12, 14]
[3, 5] 2
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function erase(p, key) {
  if (!p) return null;
  if (key < p.val) p.left = erase(p.left, key);
  else if (key > p.val) p.right = erase(p.right, key);
  else {
    if (!p.left) return p.right;
    if (!p.right) return p.left;
    let s = p.right;
    while (s.left) s = s.left;
    p.val = s.val;
    p.right = erase(p.right, s.val);
  }
  return p;
}

function inorder(p) {
  return p ? [...inorder(p.left), p.val, ...inorder(p.right)] : [];
}
const sample = () => N(8, N(3, N(1), N(6)), N(12, N(10), N(14)));
const keys = [1, 3, 6, 8, 10, 12, 14];
for (let x = 0; x < 16; x++) {
  const want = keys.filter(k => k !== x);
  if (JSON.stringify(inorder(erase(sample(), x))) !== JSON.stringify(want)) throw Error("Mismatch");
}
const t = erase(sample(), 8);
console.log(t.val, JSON.stringify(inorder(t)));
console.log(JSON.stringify(inorder(erase(sample(), 1))), JSON.stringify(inorder(erase(sample(), 5))));
const small = N(5, N(2, null, N(3)));
console.log(JSON.stringify(inorder(erase(small, 2))), erase(N(5, N(2, null, N(3))), 5).val);
```

```text
10 [1,3,6,10,12,14]
[3,6,8,10,12,14] [1,3,6,8,10,12,14]
[3,5] 2
```

````

## Find the kth smallest key

### By hand

In the original tree, which seat has rank four? Can you stop before visiting 12?

<details><summary>Reveal the reasoning</summary>

The first four visits in inorder are 1, 3, 6 and 8. Returning 8 immediately avoids visiting the right subtree.

</details>

### Step 1 · Start with a direct approach

Collecting all keys in a list makes indexing easy but spends O(n) time and memory even for k = 1. Sorting that list would repeat work the tree has already done.

### Step 2 · Count inorder visits from one and stop at k

Push the left spine. Pop the next smallest node, decrease k and stop at zero. Only after consuming a node should you descend into its right subtree. A stack entry represents a node whose turn has not yet arrived.

![The fourth pop returns 8. The three later keys stay unread.](images/rank.svg)

*The fourth pop returns 8. The three later keys stay unread.*

| Pop | Keys still needed | Next move |
| --- | --- | --- |
| 1 | 3 | Return to 3 |
| 3 | 2 | Enter 6 |
| 6 | 1 | Return to 8 |
| 8 | 0 | Stop |

The first descent costs at most h pushes. Every popped key accounts for one visit and at most h nodes remain pending. Time is O(h + k) with O(h) storage.

Choose inorder. Predict which value will be fourth before stepping through the example.

<!-- play: traversal-stack -->

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def kth_smallest(root, k):
    stack = []                       # nodes whose left subtree we are still walking down
    node = root
    while stack or node is not None:
        while node is not None:      # go as far left as possible
            stack.append(node)
            node = node.left
        node = stack.pop()           # the next value in sorted order
        k -= 1
        if k == 0:
            return node.val
        node = node.right

N = TreeNode
t = N(8, N(3, N(1), N(6)), N(12, N(10), N(14)))
print(kth_smallest(t,4))
```

```text
8
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function kth_smallest(p, k) {
  const stack = [];
  while (p || stack.length) {
    while (p) {
      stack.push(p);
      p = p.left;
    }
    p = stack.pop();
    if (--k === 0) return p.val;
    p = p.right;
  }
}

const t = N(8, N(3, N(1), N(6)), N(12, N(10), N(14)));
console.log(JSON.stringify(kth_smallest(t,4)));
```

```text
8
```

````

[Solve Kth Smallest Element in a BST in the Practice Center](/practice/code/kth-smallest-in-bst/)

### Faster ranks with stored sizes

If the same tree answers many rank questions, store the number of keys in each subtree. At a node with `L` keys on its left, rank `L + 1` is the node itself, a smaller rank lies left, and a larger rank lies right after subtracting `L + 1`. One query now costs O(h) however large k is. The price is that every insertion and deletion must update the sizes on the path back to the root, which is why “search works but rank fails” after a careless edit.

````carousel

```python
class Node:
    def __init__(self, val, left=None, right=None):
        self.val, self.left, self.right = val, left, right
        self.size = 1 + (left.size if left else 0) + (right.size if right else 0)


def kth(p, k):
    while p:
        left = p.left.size if p.left else 0
        if k == left + 1:
            return p.val
        if k <= left:
            p = p.left
        else:
            k -= left + 1
            p = p.right
    return None


t = Node(8, Node(3, Node(1), Node(6)), Node(12, Node(10), Node(14)))
keys = [1, 3, 6, 8, 10, 12, 14]
assert all(kth(t, i + 1) == keys[i] for i in range(7))
print(kth(t, 4), kth(t, 8), kth(t, 0))
```

```text
8 None None
```

<!-- slide -->

```javascript
function Node(val, left = null, right = null) {
  const size = 1 + (left ? left.size : 0) + (right ? right.size : 0);
  return {val, left, right, size};
}
function kth(p, k) {
  while (p) {
    const left = p.left ? p.left.size : 0;
    if (k === left + 1) return p.val;
    if (k <= left) p = p.left;
    else { k -= left + 1; p = p.right; }
  }
  return null;
}
const t = Node(8, Node(3, Node(1), Node(6)), Node(12, Node(10), Node(14)));
const keys = [1, 3, 6, 8, 10, 12, 14];
for (let i = 0; i < 7; i++) if (kth(t, i + 1) !== keys[i]) throw Error("Mismatch");
console.log(kth(t, 4), kth(t, 8), kth(t, 0));
```

```text
8 null null
```

````

## Recover a swapped pair

### By hand

A damaged index yields 1, 10, 6, 8, 3, 12, 14. Which two entries moved?

<details><summary>Reveal the reasoning</summary>

10 and 3. The first drop is 10 to 6 and the last is 8 to 3. The smaller misplaced key is 3, even though the first drop ends at 6.

</details>

### Step 1 · Start with a direct approach

Sorting a copy and comparing positions takes O(n log n) time and O(n) space. The promise that exactly two keys were exchanged lets us keep only the endpoints of the drops.

### Step 2 · Keep the high end of the first drop and the low end of the last

Inorder should increase strictly. At the first drop save the previous key. At every drop update the smaller endpoint to the current key. With adjacent swapped ranks there is just one drop. Return the smaller endpoint first, as required by this exercise.

![Only positions two and five differ from the sorted reference.](images/recovery.svg)

*Only positions two and five differ from the sorted reference.*

| Read | Saved large | Saved small |
| --- | --- | --- |
| 1 then 10 | — | — |
| 6 | 10 | 6 |
| 8 | 10 | 6 |
| 3 | 10 | 3 |
| 12 then 14 | 10 | 3 |

One inorder traversal takes O(n) time. Beyond its O(h) stack, only the previous key and two endpoints are needed.

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def swapped(root):
    stack = []
    prev = first = last = None
    while root or stack:
        while root:
            stack.append(root)
            root = root.left
        root = stack.pop()
        if prev is not None and prev > root.val:
            if first is None:
                first = prev
            last = root.val
        prev = root.val
        root = root.right
    return [last, first]

N = TreeNode
print(swapped(N(2,N(3),N(1))))
print(swapped(N(8, N(10, N(1), N(6)), N(12, N(3), N(14)))))
```

```text
[1, 3]
[3, 10]
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function swapped(root) {
  let prev = null, first = null, last = null;
  function walk(p) {
    if (!p) return;
    walk(p.left);
    if (prev && prev.val > p.val) {
      first ??= prev.val;
      last = p.val;
    }
    prev = p;
    walk(p.right);
  }
  walk(root);
  return [last, first];
}
console.log(JSON.stringify(swapped(N(2,N(3),N(1)))));
console.log(JSON.stringify(swapped(N(8, N(10, N(1), N(6)), N(12, N(3), N(14))))));
```

```text
[1,3]
[3,10]
```

````

[Solve Recover Binary Search Tree in the Practice Center](/practice/code/recover-binary-search-tree/)

## Find a fork and count edges

### By hand

Find the distance from 1 to 6. What part of both searches should be ignored?

<details><summary>Reveal the reasoning</summary>

Both start at 8 and go to 3. Their paths split there. The route is 1 → 3 → 6, so its length is two edges.

</details>

### Step 1 · Start with a direct approach

Building two full ancestor lists uses O(h) storage. For a strict BST the comparisons themselves tell you how long the common part lasts.

### Step 2 · Find the split and verify the endpoints

Order the targets. While both lie below the current key, go left. While both lie above, go right. At a split or equality, restart a search for each endpoint from this node. Count moves. If either walk misses, return the missing result even if the split looked plausible.

| Endpoints | Split | Distance |
| --- | --- | --- |
| 1 and 6 | 3 | 1 + 1 |
| 3 and 6 | 3 | 0 + 1 |
| 6 and 10 | 8 | 2 + 2 |
| 5 and 10 | 8 | Missing 5 |

Three walks of height at most h take O(h) time and O(1) auxiliary space. In an unordered tree these comparisons cannot identify an ancestor.

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def distance(root, a, b):
    lo, hi = sorted((a, b))
    p = root
    while p and not lo <= p.val <= hi:
        p = p.left if p.val > hi else p.right
    steps = 0
    for x in (lo, hi):
        q = p
        while q and q.val != x:
            q = q.left if x < q.val else q.right
            steps += 1
        if q is None:
            return -1
    return steps

N = TreeNode
t = N(8, N(3, N(1), N(6)), N(12, N(10), N(14)))
print(distance(t,6,10))
print(distance(t,1,6), distance(t,3,6), distance(t,5,10), distance(t,6,6))
```

```text
4
2 1 -1 0
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function distance(p, a, b) {
  function steps(node, x) {
    let d = 0;
    while (node && node.val !== x) {
      node = x < node.val ? node.left : node.right;
      d++;
    }
    return node ? d : -1;
  }
  while (p) {
    if (p.val > Math.max(a, b)) p = p.left;
    else if (p.val < Math.min(a, b)) p = p.right;
    else {
      const x = steps(p, a), y = steps(p, b);
      return x < 0 || y < 0 ? -1 : x + y;
    }
  }
  return -1;
}

const t = N(8, N(3, N(1), N(6)), N(12, N(10), N(14)));
console.log(JSON.stringify(distance(t,6,10)));
console.log(distance(t,1,6), distance(t,3,6), distance(t,5,10), distance(t,6,6));
```

```text
4
2 1 -1 0
```

````

[Solve Distance between Nodes of BST in the Practice Center](/practice/code/distance-between-nodes-of-bst/)

The split is the lowest common ancestor (LCA) when both keys exist. In an unordered tree the same comparisons are unsafe. Return a matching reference from each branch and combine both replies at the first shared ancestor. [Try the general LCA problem](/practice/code/lowest-common-ancestor/).

## Rebuild a long chain

### By hand

Inserting increasing keys into an empty plain BST produces a chain. Which key should be the root of [2, 4, 7, 8, 10, 12]?

<details><summary>Reveal the reasoning</summary>

Either middle works. Picking the upper middle gives 8 with three smaller keys and two larger ones.

</details>

### Step 1 · Start with a direct approach

Reinserting the sorted traversal into an empty plain BST recreates the chain. Six inserts already take 15 comparisons against existing nodes.

### Step 2 · Pick a midpoint and exclude it from both halves

Collect keys in inorder once. For a half-open slice choose its middle, build the left slice ending there, and start the right slice one index later. The caller connects the returned subtrees directly.

| Slice | Middle key | Child sizes |
| --- | --- | --- |
| [0, 6) | 8 | 3 and 2 |
| [0, 3) | 4 | 1 and 1 |
| [4, 6) | 12 | 1 and 0 |

The rebuild costs O(n) time and a temporary O(n) list. It restores balance once. Uncontrolled future inserts can make another chain.

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def build_bst(values):
    def build(lo, hi):
        if lo >= hi:
            return None
        mid = (lo + hi) // 2
        return TreeNode(values[mid], build(lo, mid), build(mid + 1, hi))
    return build(0, len(values))

N = TreeNode
print(build_bst([1,3,6,8,10,12,14]).val)
```

```text
8
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function build_bst(keys) {
  function build(lo, hi) {
    if (lo >= hi) return null;
    const m = Math.floor((lo + hi) / 2);
    return N(keys[m], build(lo, m), build(m + 1, hi));
  }
  return build(0, keys.length);
}
console.log(JSON.stringify(build_bst([1,3,6,8,10,12,14]).val));
```

```text
8
```

````

[Solve Sorted Array To Balanced BST in the Practice Center](/practice/code/sorted-array-to-balanced-bst/)

## Tricks and traps

| Task | Watch for | Rule |
|---|---|---|
| Remove a two-child key | Losing the successor’s right child | Save the new subtree root after every deletion. |
| Find a rank | Counting pushes instead of pops | Count inorder visits from one and stop at k. |
| Find exchanged keys | Stopping at the first descent | Keep the high end of the first drop and the low end of the last. |
| Measure a route | Treating a split as proof of presence | Look for the fork, then confirm both endpoints. |
| Rebuild from sorted input | Reinserting in ascending order | Pick a midpoint and exclude it from both halves. |

## Cheat sheet

- **Subtree root.** A recursive edit takes O(h) time and O(h) call space. A successful deletion can change the height. Replacing a key in a record also requires moving its associated payload.
- **Rank.** The first descent costs at most h pushes. Every popped key accounts for one visit and at most h nodes remain pending. Time is O(h + k) with O(h) storage.
- **Descent.** One inorder traversal takes O(n) time. Beyond its O(h) stack, only the previous key and two endpoints are needed.
- **Split point.** Three walks of height at most h take O(h) time and O(1) auxiliary space. In an unordered tree these comparisons cannot identify an ancestor.
- **Midpoint.** The rebuild costs O(n) time and a temporary O(n) list. It restores balance once. Uncontrolled future inserts can make another chain.

## Practice

**1.** The successor has a right child. What happens to it?

<details><summary>Answer</summary>

It takes the successor’s old link. The successor cannot have a left child but its right child must survive.

</details>

**2.** A left subtree has 6 nodes. What is the root’s rank?

<details><summary>Answer</summary>

7. Six keys come before it in one-based order.

</details>

**3.** How many descents follow one adjacent swap in sorted distinct keys?

<details><summary>Answer</summary>

One. Only the exchanged neighbors reverse their ordering.

</details>

**4.** A split exists, but one requested key is absent. Return what for the distance exercise?

<details><summary>Answer</summary>

−1. A split identifies a potential fork but does not prove membership.

</details>

## Project · Build a seat allocator

Build a seat allocator. Load seven sorted keys, sell the median, then repeat the sale. After each change, compare inorder with the remaining list. Ask for the third available seat and the number of edges from it to the cheapest seat. Record how many nodes the rank query visits before and after rebuilding.

## Interview questions

> [!interview] Does copying the successor preserve node identity?
> No. A client holding a reference to the old node now observes a different record. If identity is part of the interface, transplant the successor node and repair its links instead. Check both the root case and a successor immediately to the right.

> [!interview] Why might search work while rank selection fails?
> Key order and stored sizes are separate invariants. Deleting a node without fixing an ancestor’s size can leave comparisons correct and send a rank query into the wrong subtree. Recompute sizes from the edited link back to the root.

> [!interview] Would this repair arbitrary corruption?
> The reasoning depends on exactly one exchanged pair and strict keys. For untrusted input, validate the candidate repair by checking all inherited bounds or a fresh inorder traversal. A sequence with three drops cannot come from one swap of distinct keys.

> [!interview] What changes in the general ancestor exercise?
> The editor supplies two actual nodes in an unordered binary tree. Use identity, descend both sides, and combine their answers. Equal numeric values cannot identify an object. The next lecture works through that case.

> [!interview] How do you verify a rebuild when two shapes are valid?
> Compare the inorder output with the input, then compute both child heights bottom up. A difference greater than one at any node breaks the balance requirement. A root-only check misses deep chains.

## Quiz

1. Which node can replace a key with two children?
2. How many nodes can deleting the maximum from an n-node right chain visit?
3. With 3 keys on the left, which local rank on the right gives overall rank 9?
4. How many descents follow one adjacent swap in sorted distinct keys?
5. How far is a stored key from itself?
6. What range follows midpoint m on the right of [lo, hi)?

<details><summary>Check your answers</summary>

1. Minimum of the right subtree. The minimum leaves every remaining right key larger.
2. n. The maximum sits at the deepest link.
3. 5. Skip the three smaller keys and the pivot itself.
4. One. Only the exchanged neighbors reverse their ordering.
5. 0. The path traverses no edge.
6. [m+1, hi). The midpoint already belongs to the parent.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/binary-search-trees-2/)

## Glossary

- **Subtree root** — The link a caller must reconnect after an edit.
- **Rank** — A position in increasing order, starting at one.
- **Descent** — Two consecutive inorder keys in decreasing order.
- **Split point** — The first key between two requested keys, inclusive.
- **Midpoint** — A choice that gives each half nearly the same number of keys.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Recover Binary Search Tree | Find exchanged keys | Hard | [Solve it now](/practice/code/recover-binary-search-tree/) |
| Kth Smallest Element in a BST | Find a rank | Medium | [Solve it now](/practice/code/kth-smallest-in-bst/) |
| Lowest Common Ancestor | Merge the two target paths without assuming order | Medium | [Solve it now](/practice/code/lowest-common-ancestor/) |
| Distance between Nodes of BST | Measure a route | Medium | [Solve it now](/practice/code/distance-between-nodes-of-bst/) |

## Go deeper on the site

- [Lecture 63 on the problem map](/practice/problem-map/#lecture-63)
- [Queues and deques](../02-queues-and-deques/README.md)
- [Advanced DSA 3](../README.md)

## Further reading & sources

- [Princeton Algorithms · Binary Search Trees](https://algs4.cs.princeton.edu/32bst/)

## Next

Previous: [Binary Search Trees 1](../03-binary-search-trees-1/README.md) · Next: [LCA and Problems on Trees](../05-lca-and-problems-on-trees/README.md) · Track overview: [Track: Advanced DSA 3](../README.md)
