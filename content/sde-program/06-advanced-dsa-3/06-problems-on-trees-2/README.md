# Problems on Trees 2

<!-- hero: tree -->
**Track 06: Advanced DSA 3 · Lecture 65 of 182 · Day 67** · Prerequisites: [LCA and Problems on Trees](../05-lca-and-problems-on-trees/README.md) and [Tree traversals](../../05-advanced-dsa-2/14-trees-1/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/06-advanced-dsa-3/06-problems-on-trees-2.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. Write two slots for every real node.
> 2. Only real parents consume pairs.
> 3. Flip the sign after a complete level.
> 4. Only a proper subtree can sit below a cut.
> 5. Keep a tail across parents and terminate each level.
> 6. Require zero remaining at a real leaf.

## Roadmap

A worker restarts halfway through processing an expression tree. Its log contains 5, 2, 8. Did 8 sit beside 2 or under it? A recovery format has to preserve the shape, including links that went nowhere.

> [!key] Use a queue when a record describes a whole level or a pair of child slots. Use a subtree total when the answer depends on everything below an edge. Use a remaining target when the question follows one root-to-leaf route.

![Read one level at a time. 5 connects to 2. 5 connects to 8. 2 connects to 1. 2 connects to 3. 8 connects to 7. 8 connects to 9.](images/overview.svg)

*Start with 5. Queue 2 before 8.*

## Write a lossless snapshot

### By hand

Remove 2 and its whole branch. What must come immediately after 5 in the log?

<details><summary>Reveal the reasoning</summary>

A missing marker, then 8. The full output is [5,−1,8,7,9,−1,−1,−1,−1]. Only real parents produce slots.

</details>

### Step 1 · Start with a direct approach

Storing just the values in breadth-first order makes a left-only child indistinguishable from a right-only child. Storing implicit heap positions can leave exponentially many holes on a long chain.

### Step 2 · Write two slots for every real node

Write the root once. For each real parent taken from a FIFO queue, write its left and right values in order, using −1 for missing links. Queue real children only. Keys must be nonnegative and the empty tree is [].

| Parent | Append | Queue after |
| --- | --- | --- |
| start | 5 | 5 |
| 5 | −1 8 | 8 |
| 8 | 7 9 | 7 9 |
| 7 | −1 −1 | 9 |
| 9 | −1 −1 | empty |

For a nonempty tree of n nodes, the output has 1 + 2n entries. Time is O(n), with O(w) extra space for maximum level width w. Keep even the trailing missing markers in this format.

Follow the queue. Imagine writing two child slots each time a real node leaves it.

<!-- play: level-queue -->

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def encode(root):
    from collections import deque
    if root is None:
        return []
    q = deque([root])
    out = [root.val]
    while q:
        p = q.popleft()
        for child in (p.left, p.right):
            out.append(child.val if child else -1)
            if child:
                q.append(child)
    return out

N = TreeNode
t = N(5, N(2, N(1), N(3)), N(8, N(7), N(9)))
print(encode(N(5,None,t.right)))
print(encode(None), encode(N(1)), encode(N(1, N(2))))
```

```text
[5, -1, 8, 7, 9, -1, -1, -1, -1]
[] [1, -1, -1] [1, 2, -1, -1, -1]
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function encode(root) {
  if (!root) return [];
  let wave = [root];
  const out = [root.val];
  while (wave.length) {
    const next = [];
    for (const p of wave) {
      for (const c of [p.left, p.right]) {
        out.push(c ? c.val : -1);
        if (c) next.push(c);
      }
    }
    wave = next;
  }
  return out;
}

const t = N(5, N(2, N(1), N(3)), N(8, N(7), N(9)));
console.log(JSON.stringify(encode(N(5,null,t.right))));
console.log(JSON.stringify([encode(null), encode(N(1)), encode(N(1, N(2)))]));
```

```text
[5,-1,8,7,9,-1,-1,-1,-1]
[[],[1,-1,-1],[1,2,-1,-1,-1]]
```

````

[Solve Serialize Binary Tree in the Practice Center](/practice/code/serialize-level-order-tree/)

### Check the restored shape

In the full seven-node tree the diameter is four edges, from 1 via 2, 5 and 8 to 9. The anticlockwise boundary is 5, 2, 1, 3, 7, 9, 8. Compute those again after decoding. A mirror preserves the diameter but changes the boundary, so compare the encoded slots as well.

## Rebuild from the parent queue

### By hand

Decode [4,−1,6,2,−1,−1,−1]. Whose left child is 2?

<details><summary>Reveal the reasoning</summary>

It belongs to 6. The missing left child of 4 consumes no pair of its own.

</details>

### Step 1 · Start with a direct approach

Array formulas 2i+1 and 2i+2 assume every possible parent has space. Here index 3 belongs to the next real parent, even if an earlier position was empty.

### Step 2 · Only real parents consume pairs

Create the root, queue it and start the cursor at one. Pop each parent, consume two tokens and attach freshly allocated children in order. Enqueue each real child immediately.

![Slots 3 and 4 belong to the next real parent, node 6.](images/slots.svg)

*Slots 3 and 4 belong to the next real parent, node 6.*

| Parent | Cursor before | Children | Cursor after |
| --- | --- | --- | --- |
| 4 | 1 | missing 6 | 3 |
| 6 | 3 | 2 missing | 5 |
| 2 | 5 | both missing | 7 |

Each slot is read once. The reconstructed nodes cost O(n) and the queue uses O(w) more. The exercise guarantees valid input. A real decoder should reject truncated pairs and trailing data.

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def decode(values):
    from collections import deque
    if not values:
        return None
    root = TreeNode(values[0])
    q = deque([root])
    it = iter(values)
    next(it)  # skip the root
    while q:
        p = q.popleft()
        for side in ('left', 'right'):
            x = next(it)
            if x != -1:
                child = TreeNode(x)
                setattr(p, side, child)
                q.append(child)
    return root

N = TreeNode
print(decode([4,-1,6,2,-1,-1,-1]).right.left.val)
def shape(p):
    return None if p is None else [p.val, shape(p.left), shape(p.right)]


print(shape(decode([5,-1,8,7,9,-1,-1,-1,-1])))
print(decode([]), decode([7,-1,-1]).val)
```

```text
2
[5, None, [8, [7, None, None], [9, None, None]]]
None 7
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function decode(values) {
  if (!values.length) return null;
  const root = N(values[0]);
  let wave = [root], i = 1;
  while (wave.length) {
    const next = [];
    for (const p of wave) {
      for (const side of ["left", "right"]) {
        const key = values[i++];
        if (key !== -1) {
          p[side] = N(key);
          next.push(p[side]);
        }
      }
    }
    wave = next;
  }
  return root;
}
console.log(JSON.stringify(decode([4,-1,6,2,-1,-1,-1]).right.left.val));
function shape(p) {
  return p ? [p.val, shape(p.left), shape(p.right)] : null;
}
console.log(JSON.stringify(shape(decode([5,-1,8,7,9,-1,-1,-1,-1]))));
console.log(decode([]), decode([7,-1,-1]).val);
```

```text
2
[5,null,[8,[7,null,null],[9,null,null]]]
null 7
```

````

[Solve Deserialize Binary Tree in the Practice Center](/practice/code/deserialize-binary-tree/)

## Subtract the even levels

### By hand

In the original snapshot compute odd levels minus even levels with root at level 1.

<details><summary>Reveal the reasoning</summary>

5 − (2 + 8) + (1 + 3 + 7 + 9) = 15.

</details>

### Step 1 · Start with a direct approach

Collect every level as a list, then revisit the lists to sum them. This stores n values even on a chain.

### Step 2 · Flip the sign after a complete level

Freeze the queue length, add each value multiplied by the current sign and flip the sign once per complete level. Alternatively pass a flipped sign to each recursive child.

| Level | Values | Contribution | Running |
| --- | --- | --- | --- |
| 1 | 5 | 5 | 5 |
| 2 | 2 8 | −10 | −5 |
| 3 | 1 3 7 9 | 20 | 15 |

Breadth-first scanning takes O(n) time and O(w) space. With signed values subtracting a loss increases the answer. Do not take the absolute value.

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def level_difference(root):
    from collections import deque
    q = deque([root] if root else [])
    total, sign = 0, 1
    while q:
        for _ in range(len(q)):
            p = q.popleft()
            total += sign * p.val
            if p.left:
                q.append(p.left)
            if p.right:
                q.append(p.right)
        sign = -sign
    return total

N = TreeNode
t = N(5, N(2, N(1), N(3)), N(8, N(7), N(9)))
print(level_difference(t))
print(level_difference(N(5)), level_difference(N(5,N(9),N(-4))))
```

```text
15
5 0
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function level_difference(p) {
  if (!p) return 0;
  return p.val - level_difference(p.left) - level_difference(p.right);
}

const t = N(5, N(2, N(1), N(3)), N(8, N(7), N(9)));
console.log(JSON.stringify(level_difference(t)));
console.log(level_difference(N(5)), level_difference(N(5,N(9),N(-4))));
```

```text
15
5 0
```

````

[Solve Odd and Even Levels in the Practice Center](/practice/code/odd-and-even-levels/)

## Cut two equal components

### By hand

Can you cut the original tree once to make equal sums?

<details><summary>Reveal the reasoning</summary>

No. The total is 35. Two equal integer sums would have an even total.

</details>

### Step 1 · Start with a direct approach

Remove each edge temporarily and rescan both components. A tree with n nodes has n−1 edges, so this takes O(n²) time and requires restoring links.

### Step 2 · Only a proper subtree can sit below a cut

Collect subtree sums in postorder. For total T, look for a non-root sum s with 2s = T. Excluding the root ensures that a real edge gets cut.

| Root of branch | Sum | Twice sum |
| --- | --- | --- |
| 2 | 6 | 12 |
| 8 | 24 | 48 |
| 5 | 35 | excluded |

A set of proper sums gives O(n) expected time and O(n) space. Two passes use O(h) stack space instead. A zero total needs a proper zero subtree.

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def can_split(root):
    parts = []
    def total(p):
        if not p:
            return 0
        value = p.val + total(p.left) + total(p.right)
        if p is not root:
            parts.append(value)
        return value
    whole = total(root)
    return any(2 * value == whole for value in parts)

N = TreeNode
t = N(5, N(2, N(1), N(3)), N(8, N(7), N(9)))
print(can_split(t))
print(can_split(N(1,N(2),N(3))), can_split(N(0,N(0))), can_split(N(5)), can_split(N(7,N(-3),N(3))))
```

```text
False
True True False False
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function can_split(root) {
  const sums = new Set();
  function sum(p) {
    if (!p) return 0;
    const s = p.val + sum(p.left) + sum(p.right);
    if (p !== root) sums.add(s);
    return s;
  }
  const total = sum(root);
  return sums.has(total / 2);
}

const t = N(5, N(2, N(1), N(3)), N(8, N(7), N(9)));
console.log(JSON.stringify(can_split(t)));
console.log(can_split(N(1,N(2),N(3))), can_split(N(0,N(0))), can_split(N(5)), can_split(N(7,N(-3),N(3))));
```

```text
false
true true false false
```

````

[Solve Equal Tree Partition in the Practice Center](/practice/code/equal-tree-partition/)

## Link neighbors across gaps

### By hand

Remove 3 and 7. Who follows 1 on the last level?

<details><summary>Reveal the reasoning</summary>

9 follows 1 even though their parents differ. The final node 9 points to null.

</details>

### Step 1 · Start with a direct approach

Searching separately for each node's neighbor rescans levels. A queue solves it directly but stores a whole frontier.

### Step 2 · Keep a tail across parents and terminate each level

For the queue version, reset the previous node at every level. Connect it to each new node as you dequeue. Clear the final link explicitly because earlier runs may have left stale pointers.

| Level | Queue at start | Links |
| --- | --- | --- |
| 1 | 5 | 5 → null |
| 2 | 2 8 | 2 → 8 → null |
| 3 | 1 9 | 1 → 9 → null |

Time is O(n). Queue memory is O(w). An alternative uses the links you just built as the next queue and only a head and tail pointer.

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right
        self.next = None


def connect(root):
    from collections import deque
    q = deque([root] if root else [])
    while q:
        prev = None
        for _ in range(len(q)):
            p = q.popleft()
            if prev:
                prev.next = p
            prev = p
            if p.left:
                q.append(p.left)
            if p.right:
                q.append(p.right)
        prev.next = None
    return root

N = TreeNode
print(connect(N(5,N(2,N(1)),N(8,None,N(9)))).left.left.next.val)
r = connect(N(5,N(2,N(1)),N(8,None,N(9))))
print(r.next, r.left.next.val, r.right.next, r.left.left.next.val, r.left.left.next.next)
```

```text
9
None 8 None 9 None
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function connect(root) {
  let wave = root ? [root] : [];
  while (wave.length) {
    const next = [];
    wave.forEach((p, i) => {
      p.next = wave[i+1] ?? null;
      if (p.left) next.push(p.left);
      if (p.right) next.push(p.right);
    });
    wave = next;
  }
  return root;
}
console.log(JSON.stringify(connect(N(5,N(2,N(1)),N(8,null,N(9)))).left.left.next.val));
const r = connect(N(5,N(2,N(1)),N(8,null,N(9))));
console.log(r.next, r.left.next.val, r.right.next, r.left.left.next.val, r.left.left.next.next);
```

```text
9
null 8 null 9 null
```

````

[Solve Next Pointer Binary Tree in the Practice Center](/practice/code/next-pointer-binary-tree/)

## Require a leaf at the target

### By hand

Does target 7 succeed on the original tree?

<details><summary>Reveal the reasoning</summary>

No. The route 5 → 2 already sums to 7 but must continue. The four leaf totals are 8, 10, 20 and 22.

</details>

### Step 1 · Start with a direct approach

Copy each path and sum it at the leaf. A tall tree with many short side branches repeats long prefixes.

### Step 2 · Require zero remaining at a real leaf

Subtract each value on entry. At a leaf compare the residual with zero. At an internal node ask whether either real branch succeeds. Missing nodes always fail.

![Only the route to leaf 3 reaches the target of 10.](images/targets.svg)

*Only the route to leaf 3 reaches the target of 10.*

| Target | After 5 | After 2 | At 1 | At 3 |
| --- | --- | --- | --- | --- |
| 7 | 2 | 0 | −1 | −3 |
| 10 | 5 | 3 | 2 | 0 |

Each node receives one remaining amount, giving O(n) time and O(h) stack space. Negative keys make early rejection on overshoot unsafe.

### Run the example

````carousel

```python
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def has_path_sum(root, target_sum):
    if root is None:
        return False
    remaining = target_sum - root.val
    if root.left is None and root.right is None:      # a leaf: the path ends here
        return remaining == 0
    return has_path_sum(root.left, remaining) or has_path_sum(root.right, remaining)

N = TreeNode
t = N(5, N(2, N(1), N(3)), N(8, N(7), N(9)))
print(has_path_sum(t,7))
print(has_path_sum(t,8), has_path_sum(t,13), has_path_sum(t,5), has_path_sum(N(-1,N(-2)),-3), has_path_sum(None,0))
```

```text
False
True False False True False
```

<!-- slide -->

```javascript
function N(val, left = null, right = null) {
  return {val, left, right};
}

function has_path_sum(p, target) {
  if (!p) return false;
  const need = target - p.val;
  if (!p.left && !p.right) return need === 0;
  return has_path_sum(p.left, need) || has_path_sum(p.right, need);
}

const t = N(5, N(2, N(1), N(3)), N(8, N(7), N(9)));
console.log(JSON.stringify(has_path_sum(t,7)));
console.log(has_path_sum(t,8), has_path_sum(t,13), has_path_sum(t,5), has_path_sum(N(-1,N(-2)),-3), has_path_sum(null,0));
```

```text
false
true false false true false
```

````

[Solve Path Sum in the Practice Center](/practice/code/path-sum/)

## Tricks and traps

| Task | Watch for | Rule |
|---|---|---|
| Save the shape | Discarding the final nulls | Write two slots for every real node. |
| Restore the shape | Indexing a compact stream like a heap | Only real parents consume pairs. |
| Compute a signed level sum | Starting the root at level zero | Flip the sign after a complete level. |
| Split into equal sums | Accepting the whole tree | Only a proper subtree can sit below a cut. |
| Link sparse siblings | Following stale pointers | Keep a tail across parents and terminate each level. |
| Test a complete route | Stopping early at an internal node | Require zero remaining at a real leaf. |

## Cheat sheet

- **Slot.** For a nonempty tree of n nodes, the output has 1 + 2n entries. Time is O(n), with O(w) extra space for maximum level width w. Keep even the trailing missing markers in this format.
- **Cursor.** Each slot is read once. The reconstructed nodes cost O(n) and the queue uses O(w) more. The exercise guarantees valid input. A real decoder should reject truncated pairs and trailing data.
- **Level parity.** Breadth-first scanning takes O(n) time and O(w) space. With signed values subtracting a loss increases the answer. Do not take the absolute value.
- **Proper subtree.** A set of proper sums gives O(n) expected time and O(n) space. Two passes use O(h) stack space instead. A zero total needs a proper zero subtree.
- **Next link.** Time is O(n). Queue memory is O(w). An alternative uses the links you just built as the next queue and only a head and tail pointer.
- **Residual.** Each node receives one remaining amount, giving O(n) time and O(h) stack space. Negative keys make early rejection on overshoot unsafe.

## Practice

**1.** Which stream represents an empty tree here?

<details><summary>Answer</summary>

[]. An empty tree has no root token.

</details>

**2.** Who consumes a child pair during decoding?

<details><summary>Answer</summary>

Each real parent. Even leaves receive two empty markers.

</details>

**3.** Can an odd total split into equal integer sums?

<details><summary>Answer</summary>

Never. Twice any integer is even.

</details>

**4.** Which information must survive across different parents on one level when linking their children?

<details><summary>Answer</summary>

Last child appended. The next child can belong to a later parent.

</details>

## Project · Check a saved snapshot

Write a snapshot checker. Encode the example, rebuild it, then encode again and compare every slot. Compare its diameter and boundary before and after. Corrupt one missing slot and verify that either your validator rejects the snapshot or the reconstructed shape changes.

## Interview questions

> [!interview] How would you store signed keys too?
> Use a reserved token outside the numeric domain, such as a typed null. Version the format so an older consumer cannot mistake a real negative key for an empty slot.

> [!interview] Why test both round trips?
> Encoding a decoded valid stream should give the identical stream. Decoding an encoded tree should give an independent tree with equal shape and values. Two matching bugs can still agree, so include a known hand-written stream.

> [!interview] Does changing left and right matter?
> Swapping children preserves every depth. The signed difference and diameter stay fixed, but the snapshot and the boundary order can change.

> [!interview] How many different cuts work?
> Count qualifying non-root nodes, including repeated sums. A set collapses duplicates. With n zero nodes, all n−1 edges work.

> [!interview] Why does connecting siblings fail?
> The last child of one parent can be followed by the first child of a much later parent. Keep the tail across all parents on the current level, including childless ones.

> [!interview] How do you list matching paths without copying at every node?
> Push the current value into a shared buffer, copy only at successful leaves and pop before returning. The work includes the total size of the paths actually returned.

## Quiz

1. How many tokens encode 5 real nodes in the full format?
2. How many absent child slots occur for n positive nodes?
3. The parent queue is empty but unread slots remain. What should a strict decoder do?
4. Can an odd total split into equal integer sums?
5. Where should the final node on a level point?
6. Why can a partial sum larger than the target still succeed?

<details><summary>Check your answers</summary>

1. 11. The root uses one token and each parent produces two.
2. n + 1. Subtract the n−1 real links from 2n slots.
3. Reject the stream. No parent owns the remaining slots.
4. Never. Twice any integer is even.
5. Null. The chain must terminate even if an older link exists.
6. Later values may be negative. Negative suffixes can lower the sum.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/problems-on-trees-2/)

## Glossary

- **Slot** — A place for a left or right child, including a missing link.
- **Cursor** — The index of the next unread slot.
- **Level parity** — Whether a node lies on an odd or even numbered level.
- **Proper subtree** — A subtree rooted below the original root.
- **Next link** — A pointer to the next real node on the same level.
- **Residual** — The amount a remaining path must still supply.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Deserialize Binary Tree | Restore the shape | Medium | [Solve it now](/practice/code/deserialize-binary-tree/) |
| Serialize Binary Tree | Save the shape | Medium | [Solve it now](/practice/code/serialize-level-order-tree/) |
| Odd and Even Levels | Compute a signed level sum | Easy | [Solve it now](/practice/code/odd-and-even-levels/) |
| Equal Tree Partition | Split into equal sums | Medium | [Solve it now](/practice/code/equal-tree-partition/) |
| Next Pointer Binary Tree | Link sparse siblings | Easy | [Solve it now](/practice/code/next-pointer-binary-tree/) |
| Path Sum | Test a complete route | Easy | [Solve it now](/practice/code/path-sum/) |

## Go deeper on the site

- [Lecture 65 on the problem map](/practice/problem-map/#lecture-65)
- [Queues and deques](../02-queues-and-deques/README.md)
- [Advanced DSA 3](../README.md)

## Further reading & sources

- [OpenDSA · Binary Tree Traversals](https://opendsa-server.cs.vt.edu/ODSA/Books/Everything/html/BinaryTreeTraversal.html)

## Next

Previous: [LCA and Problems on Trees](../05-lca-and-problems-on-trees/README.md) · Next: [Tries 1](../07-tries-1/README.md) · Track overview: [Track: Advanced DSA 3](../README.md)
