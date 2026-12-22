# Binary Search Trees 1
*How one comparison can rule out thousands of keys*

> [!oneline] At every fork, name the keys you can safely ignore. For a search you follow one path. For a check you carry an interval. For two trees you compare their next smallest keys.

## The missing departure

A station board lists departures at 07:10, 07:25, 07:40, 08:00, 08:15, 08:30 and 08:55. A passenger asks for the train at 07:35. There is no exact match. Can you tell them which train they just missed and which one they can still catch?

Start with the middle departure, 08:00. It could be the next train. Anything later is a worse choice. Turn left to 07:25. This could be the previous train. Anything earlier is worse. Turn right to 07:40. That improves the next train. The left link is empty. The two answers are **07:25 and 07:40**.

```mermaid
flowchart TD
  A["08:00|first upper candidate"]:::blue --> B["07:25|best lower"]:::green
  A --> C["08:30"]:::grey
  B --> D["07:10"]:::grey
  B --> E["07:40|best upper"]:::green
  C --> F["08:15"]:::grey
  C --> G["08:55"]:::grey
```
Figure: The passenger needs two neighbors. Three visited departures settle both answers.

A **binary tree** gives each node at most two children. A **binary search tree** adds a promise about everything reachable through those links. Read it from any node, even one deep inside the tree.

| Region around a key x | What you may assume | What you still have to check |
|---|---|---|
| Entire left subtree | Every key is below x | How far below x the keys lie |
| Node itself | One stored key | Whether it equals the target |
| Entire right subtree | Every key is above x | How many keys lie there |

Throughout this guide each key occurs once. Several trains may actually depart together. Store a list of trains at that time, or order by the pair (time, train ID). In the second design the question “next train at this time” needs a tie rule. Decide that before choosing a comparison.

> [!model] Imagine each link carrying a permitted interval. Entering a left link lowers the ceiling. Entering a right link raises the floor. Older restrictions stay in force.

## Search begins with a promise

For the rest of this guide use a small index of parcel lockers. The numbers are identifiers, so gaps are ordinary. The diagram is a map you can return to while working the problems.

```mermaid
flowchart TD
 A["40"]:::dark --> B["18"]:::blue
 A --> C["65"]:::blue
 B --> D["7"]:::green
 B --> E["30"]:::green
 E --> H["24"]:::orange
 E --> I["36"]:::orange
 C --> F["52"]:::green
 C --> G["81"]:::green
```
Figure: Nine keys, four occupied levels. Inorder gives 7, 18, 24, 30, 36, 40, 52, 65, 81.

**Try first.** Which lockers can you eliminate before reaching 24? Draw a line through them. Repeat with 26 and notice where the two walks separate.

A scan in ascending order sees 7, 18 and 24. For 81 it sees all nine. A tree search can take more comparisons for a particular key, especially one near the start of the scan. The useful guarantee is a limit in terms of height.

| At | Looking for 24 | What the comparison excludes |
|---|---|---|
| 40 | Left | 40 and the three keys on its right |
| 18 | Right | 18 and 7 |
| 30 | Left | 30 and 36 |
| 24 | Match | Stop with this node |

For 26 the last comparison at 24 points right. That link is empty. Why does an empty link prove absence? Before each step, if the key exists it must occur in the current subtree. The comparison preserves that statement. An empty subtree contains no possible witness.

```pseudo
function find(root, x)
    p = root
    while p is not missing
        if x equals p.key then return p
        if x < p.key then p = p.left
        else p = p.right
    return missing
```

> [!mistakes] When search lies
> If someone moves 52 under 18, searching for 52 still goes right at 40. The algorithm can report absence even while a full scan sees 52. Search assumes order. Validation establishes it.

## Insert at the first empty link

Insert 26 into a fresh copy of the locker tree. Search already found the only legal place. The path gave the restrictions x < 40, x > 18, x < 30 and x > 24. Their intersection is **(24, 30)**.

```mermaid
flowchart LR
 A["40|below 40"]:::blue --> B["18|above 18"]:::blue
 B --> C["30|below 30"]:::blue
 C --> D["24|above 24"]:::blue
 D --> E["26|new leaf"]:::green
```
Figure: Only the right link of 24 changes. All previously stored keys stay where they were.

A common first attempt keeps walking until the current pointer is missing and assigns a new node to that local variable. The parent still points to nothing. Keep the parent, or let the recursive call return the revised subtree root and connect that result.

```pseudo
function put(p, x)
    if p is missing then return new node(x)
    if x < p.key then p.left = put(p.left, x)
    else if x > p.key then p.right = put(p.right, x)
    return p

root = put(root, 26)
```

> [!worked] Two insertions that explain the return value
> Start from an empty root. The call for 40 immediately returns a node. The caller must save it. The call for 18 starts at 40, receives a new left child and returns 40 again. A second call for 18 reaches equality and leaves both links alone.

The insertion preserves order because the new leaf satisfies every inherited restriction. Other subtrees retain exactly the same keys. The recursive version keeps one pending return per visited level. An iterative implementation can attach directly with one parent pointer.

## Price the shape before quoting a complexity

We count **height h in occupied levels**. An empty tree has h = 0 and a leaf has h = 1. Sources that count edges give the same nonempty tree height h − 1. A comparison here means inspecting one node, even when an implementation uses two boolean tests.

```mermaid
flowchart TD
 A["4"]:::dark --> B["2"]:::blue
 A --> C["6"]:::blue
 B --> D["1"]:::green
 B --> E["3"]:::green
 C --> F["5"]:::green
 C --> G["7"]:::green
```
Figure: Inserting 4, 2, 6, 1, 3, 5, 7 costs 0 + 1 + 1 + 2 + 2 + 2 + 2 = 10 visits.

```mermaid
flowchart LR
 A["1"]:::dark --> B["2"]:::blue --> C["3"]:::blue --> D["4"]:::blue --> E["5"]:::orange --> F["6"]:::orange --> G["7"]:::orange
```
Figure: Inserting the same keys in increasing order costs 0 + 1 + 2 + 3 + 4 + 5 + 6 = 21 visits.

Each level holds at most twice as many keys as the one above it. In h levels the capacity is 1 + 2 + 4 + … + 2^(h−1) = 2^h − 1. Sixteen levels can hold 65,535 keys. Seventeen can hold 131,071. A tree of 100,000 keys therefore needs at least 17 levels. It can still have 100,000.

> [!worked] An import that gets slower with every row
> In a sorted import the next key walks past every earlier key. Pairing the first and last costs, then the second and second-last, gives n(n−1)/2. For 100,000 rows this is **4,999,950,000** node visits. Reversing the input merely changes the direction of the chain.

## Problem 1 · Build a balanced tree from sorted keys

You have a sorted export [4, 9, 13, 21, 26, 32]. Your teammate suggests appending each key using ordinary insertion. You can now predict the cost. Another idea is to insert the middle key first, then the middle of each half. This repairs the shape but repeatedly searches down from the root.

**The observation.** A recursive call already knows the parent link that wants its answer. Construct the subtree there directly. Use an inclusive start and an exclusive end, so a range of length zero has lo = hi.

| Slice [lo, hi) | Middle index | Root | Left and right slices |
|---|---|---|---|
| [0, 6) | 3 | 21 | [0, 3) and [4, 6) |
| [0, 3) | 1 | 9 | [0, 1) and [2, 3) |
| [4, 6) | 5 | 32 | [4, 5) and [6, 6) |
| [4, 5) | 4 | 26 | Both empty |

```mermaid
flowchart TD
 A["21|index 3"]:::dark --> B["9"]:::blue
 A --> C["32"]:::blue
 B --> D["4"]:::green
 B --> E["13"]:::green
 C -- left --> F["26"]:::green
```
Figure: With six keys either middle can lead to a valid answer. The example picks the upper middle.

```pseudo
function build(a, lo, hi)
    if lo >= hi then return missing
    mid = lo + floor((hi - lo) / 2)
    p = new node(a[mid])
    p.left = build(a, lo, mid)
    p.right = build(a, mid + 1, hi)
    return p
```

**Why balance follows.** The two sizes are equal or differ by one. The height of this construction on m positive keys is floor(log₂ m) + 1, since its largest child has floor(m/2) keys. Sizes one apart cross at most one power of two. The heights differ by at most one at every split.

Each index becomes one node. Construction takes O(n) time, O(log n) stack space and n output nodes. Copying slices at every level would add O(n log n) total copying.

> [!mistakes] How to grade multiple correct answers
> Comparing the root against one expected key rejects valid trees. Check the inorder sequence against the input and compute child heights bottom up. Check the difference at every node. Two equal-height chains under one root can still hide imbalance further down.

## Problem 2 · Find the first broken promise

A team restores a saved index. The root is 40. Its left child is 18, and 18 has a right child 45. The immediate comparisons 18 < 40 and 45 > 18 both pass. Searching for 45 would choose the wrong side at 40.

```mermaid
flowchart TD
 A["40|unrestricted"]:::dark -- left --> B["18|below 40"]:::blue
 A -- right --> C["65|above 40"]:::green
 B -- right --> D["45|must be in (18, 40)"]:::pink
```
Figure: The right turn raises the lower bound to 18. It cannot erase the upper bound of 40.

**A correct slow solution.** At every node, scan all left descendants for a key too large and all right descendants for a key too small. Then check each child subtree. A chain of n keys forces (n−1) + (n−2) + … + 1 descendant checks.

**Carry the constraint instead.** A frame stores a node and the tightest lower and upper limits supplied by its ancestors. Initially both are absent. Here are three frames for the failed restore.

| Node | Lower | Upper | Decision |
|---|---|---|---|
| 40 | Open | Open | Pass. Send 40 down as an upper limit on the left. |
| 18 | Open | 40 | Pass. Retain 40 and send 18 as a lower limit. |
| 45 | 18 | 40 | Fail. Report the key and its allowed interval. |

```pseudo
function valid(root)
    work = [(root, missing, missing)]
    while work is not empty
        p, lo, hi = pop(work)
        if p is missing then continue
        if lo exists and p.key <= lo then return false
        if hi exists and p.key >= hi then return false
        push(work, (p.right, p.key, hi))
        push(work, (p.left, lo, p.key))
    return true
```

The stack keeps a pending sibling for each level on the active path. That is O(h) space. Each real node produces two child frames and is processed once, so a successful check is O(n). An early failure can finish much sooner.

> [!say] A second proof for an interview
> Inorder visits the entire left subtree before its root and the entire right subtree after it. If the resulting sequence increases strictly, every left descendant precedes a larger root and every right descendant follows a smaller one. The converse follows by applying the same argument recursively.

**Boundaries that expose bugs.** An empty tree passes. A repeated key fails even if it lies three levels below its equal ancestor. Zero and negative keys are ordinary data. Using the smallest representable integer as an exclusive starting bound can reject a valid minimum. Optional bounds avoid that trap.

## Problem 3 · Keep both neighbors in one walk

Return to the original nine lockers. A parcel must go as close as possible to locker 27. Before choosing the closest one, find the largest key ≤ 27 and the smallest key ≥ 27. A full traversal can collect every key, then a scan can pick the neighbors. That works in O(n) time even when the answer sits near the root.

**What can a turn tell us?** At 18 the entire left side is smaller than 18. We can stop considering it for either answer. But 18 itself could still be the floor. Save it before moving right. At 30 we can make the mirror argument.

| Node | Decision | Best floor | Best ceil | Candidate still worth exploring |
|---|---|---|---|---|
| 40 | Left | — | 40 | Below 40 |
| 18 | Right | 18 | 40 | Between 18 and 40 |
| 30 | Left | 18 | 30 | Between 18 and 30 |
| 24 | Right | 24 | 30 | Between 24 and 30 |
| Empty | Stop | 24 | 30 | None |

Here the two distances are equal. A service that promises the **nearest** locker needs a rule for a tie. The exercise returns both keys and leaves that decision to the caller.

```pseudo
function neighbors(p, x)
    below, above = missing, missing
    while p exists
        if p.key equals x then return (x, x)
        if p.key < x
            below = p.key
            p = p.right
        else
            above = p.key
            p = p.left
    return (below, above)
```

> [!worked] One tree, four independent requests
> | Request | Floor | Ceil | What this checks |
> |---|---|---|---|
> | 36 | 36 | 36 | Equality ends both searches |
> | 1 | — | 7 | A previous floor must be cleared |
> | 90 | 81 | — | The old ceil must be cleared too |
> | 27 | 24 | 30 | A missing key between two leaves |

**Floor versus predecessor.** For a stored key of 30 the floor is 30. The strict predecessor is 24, the rightmost key in its left subtree. In a strict predecessor search, equality directs the search left and cannot become a candidate.

**Many queries.** With q requests, separate walks use O(qh) time on a nonempty tree and O(1) working storage per walk. For a static tree, one inorder pass builds an array in O(n) time and space. Each query can then use binary search in O(log n). The array helps most when the tree is tall and updates are rare.

## Problem 4 · Can this preorder be a single path?

Preorder records a node before its children. If every internal node has exactly one child, the traversal has no choice. The next key is always the current node’s only child. A path can turn left and right many times.

```mermaid
flowchart LR
 A["40"]:::dark -- left --> B["18"]:::blue -- right --> C["30"]:::blue -- left --> D["24"]:::blue -- right --> E["27"]:::green
```
Figure: A zigzag can be a valid chain. A monotonicity test would reject this example.

A slow check asks at each position whether **all** later keys lie on one side of the current key. For five keys that can take 4 + 3 + 2 + 1 comparisons. With 100,000 increasing keys the same test does almost five billion comparisons.

Instead, keep the tightest interval that all future keys must satisfy. A left turn replaces the upper limit. A right turn replaces the lower limit. Test the arriving child against both limits immediately.

| Parent → child | Interval after the turn | Pass? |
|---|---|---|
| 40 → 18 | (−∞, 40) | Yes |
| 18 → 30 | (18, 40) | Yes |
| 30 → 24 | (18, 30) | Yes |
| 24 → 27 | (24, 30) | Yes |
| 27 → 35 | (27, 30) | No. The old limit 30 still matters. |

```pseudo
function oneChild(pre)
    low, high = minusInfinity, plusInfinity
    for i from 1 through length(pre) - 1
        parent, child = pre[i - 1], pre[i]
        if child < parent then high = parent
        else low = parent
        if child <= low or child >= high then return false
    return true
```

**Proof in both directions.** A legal chain can never leave an ancestor’s permitted side, so it passes every check. Conversely, if all checks pass, connect consecutive keys on the side indicated by their comparison. Each child obeys all older restrictions, so these links construct a valid BST with the required preorder. The scan uses O(n) time and two bounds.

> [!mistakes] The input contract changes the answer
> The sequence [8, 3, 9, 4] cannot be a BST preorder. Once 9 enters the right subtree of 8, the later 4 cannot return to the left. A shortcut that assumes a valid preorder can misclassify the sequence. The practice problem permits invalid input, so preserve the bounds.

## Problem 5 · Add the keys shared by two trees

Two depots send sorted locker IDs from separate indexes. A reconciliation job needs the **sum** of the IDs present in both. A direct approach searches for each key of A inside B. Two long chains can make that painfully expensive. A set of all A keys gives fast membership checks but holds every key in memory.

The trees already encode sorted order. Traverse each in inorder, pausing after each yielded key. Compare only the two keys at the heads of these streams.

```mermaid
flowchart LR
 A["A|2, 6, 9, 15, 20"]:::blue --> M["Compare heads|advance the smaller"]:::dark
 B["B|1, 6, 8, 15, 21"]:::orange --> M
 M --> E["On equality|add once, advance both"]:::green
```
Figure: The two shapes can be different. Their inorder streams expose the same ordering.

| A | B | Reason for moving | Running sum |
|---|---|---|---|
| 2 | 1 | Advance B to 6, then A to 6 | 0 |
| 6 | 6 | Add 6 and advance both | 6 |
| 9 | 8 | Drop 8, then 9. Both heads reach 15. | 6 |
| 15 | 15 | Add 15 and advance both | 21 |
| 20 | 21 | Advance A. A is exhausted. | 21 |

**How to pause a traversal.** Store the path of ancestors still waiting for their turn. Descend left until the link is empty. Pop the next smallest node. Before the next yield, enter its right subtree and repeat the left descent. Each stream needs its own independent stack.

```pseudo
iterator sortedKeys(p)
    waiting = empty stack
    while p exists or waiting is not empty
        while p exists
            push(waiting, p)
            p = p.left
        p = pop(waiting)
        yield p.key
        p = p.right
```

```pseudo
function sharedSum(a, b)
    A, B = sortedKeys(a), sortedKeys(b)
    x, y = nextOrMissing(A), nextOrMissing(B)
    total = 0
    while x exists and y exists
        if x < y then x = nextOrMissing(A)
        else if x > y then y = nextOrMissing(B)
        else
            total = total + x
            x, y = nextOrMissing(A), nextOrMissing(B)
    return total
```

**Why a skipped key is safe.** If x < y, every remaining key in B is at least y. Thus no remaining key can equal x. This is the same reasoning used in merging sorted arrays. Each node is pushed and popped at most once. Time is O(n + m) and the two stacks together need O(h₁ + h₂) space.

> [!worked] A test that catches an early exit
> A emits −2, 0, 8 and B emits 0, 8. Their shared sum is 8. Stopping on a zero key loses the later 8. A missing marker must be distinct from every valid key.

## Problem 6 · Count keys inside a closed range

A maintenance request covers lockers **24 through 65 inclusive**. The original tree holds 24, 30, 36, 40, 52 and 65 inside this range. We need a count of six. A full scan inspects nine keys. A narrower request on a larger tree is where skipping whole branches pays off.

```mermaid
flowchart TD
 A["40|count"]:::green --> B["18|go right"]:::orange
 A --> C["65|count, go left"]:::green
 B -.-> D["7|skip"]:::grey
 B --> E["30|count"]:::green
 E --> H["24|count"]:::green
 E --> I["36|count"]:::green
 C --> F["52|count"]:::green
 C -.-> G["81|skip"]:::grey
```
Figure: Green keys contribute one each. We inspect 18 to reach 30. The two grey nodes are never visited.

| Key at p | Count p? | Which paths can still help? |
|---|---|---|
| Below low | No | Right only |
| Equal to low | Yes | Right if low < high |
| Strictly inside | Yes | Both |
| Equal to high | Yes | Left if low < high |
| Above high | No | Left only |

```pseudo
function count(p, low, high)
    if p is missing or low > high then return 0
    answer = 0
    if low <= p.key and p.key <= high then answer = 1
    if low < p.key then answer += count(p.left, low, high)
    if p.key < high then answer += count(p.right, low, high)
    return answer
```

**Why O(h + k)?** There are k matching keys. Outside the interval, visited keys below low are on the search path toward low. Those above high are on the search path toward high. These two boundary paths add at most two tree heights. Recursion keeps one path live. An explicit depth-first stack is safer for a deep chain.

> [!worked] A request for just one key
> With [30, 30] the walk visits 40, 18 and 30. Count 30 once. Neither child qualifies. Changing the counting comparison to a strict one loses the only result. With [31, 31] the answer is zero.

## A design extension · When counting dominates

Suppose the maintenance dashboard refreshes thousands of counts while the tree barely changes. Can we return a count without visiting each match? Add a stored size to every subtree. For an empty child use size zero. At a node the size is one plus both child sizes.

To count keys below x, walk down from the root. At a node smaller than x you can take the **entire left subtree plus the node** at once. At a node greater than or equal to x, turn left without adding anything.

```pseudo
function lessThan(p, x)
    total = 0
    while p exists
        if p.key < x
            total += size(p.left) + 1
            p = p.right
        else p = p.left
    return total
```

Use the same walk with ≤ to count keys at most x. For low ≤ high the inclusive count is **atMost(high) − lessThan(low)**. This works even when keys are timestamps or strings with no convenient “next integer”.

> [!worked] Verify against the six green lockers
> Eight locker keys are at most 65. Two are strictly below 24. Subtracting yields six. At 40 the first walk can count 40 and its five left descendants in a single step.

The query now takes O(h). The cost moves to updates. After an insertion, recompute the sizes along the return path. An index can still answer exact searches correctly while stale sizes silently corrupt range counts. Check size at each node when validating the augmented tree.

## Choose a representation for the workload

| Workload | First choice | Trade-off to explain |
|---|---|---|
| Fixed, sorted timetable | Sorted array and binary search | Fast reads. A middle insertion shifts later entries. |
| Membership queries only | Hash set | Expected constant lookup. No ordered neighbors by default. |
| Ordered keys with frequent changes | Balanced ordered map | Logarithmic walks with extra work to preserve shape. |
| One intersection of two BSTs | Two inorder iterators | Linear pass with only the pending paths stored. |
| Frequent range counts | Balanced tree with subtree sizes | Fast rank queries require correct size maintenance. |

A plain BST is useful when learning the comparisons. In a design interview, ask which operations the service promises, whether inputs arrive in sorted order, and whether latency must be predictable. The same data can justify different structures.

## Practice on paper

Cover the worked answers. For each exercise, record the path or state that proves your answer.

1. Insert 16, 9, 23, 12, 11, 14. Which link receives 13? Which keys are its tightest bounds?
2. On the same original tree, move 14 to the left of 23. Which comparison first proves the result invalid?
3. Use that original tree to answer queries 10, 16 and 25. Record where the missing side occurs.
4. Decide whether [16, 9, 12, 11, 13] is a single chain. Is it a valid preorder of some BST?
5. Merge [−4, 0, 5, 8] and [−4, 2, 5, 10]. What sum and what count do you obtain?
6. A teammate says counting keys in a balanced tree always takes O(log n). Give a query that disproves this for the basic traversal.

> [!worked] Answers with the decisive step
> 1. Follow 16 → 9 → 12 → 14. Attach 13 on the left, strictly between 12 and 14.
> 2. The right turn at 16 requires every later descendant to exceed 16. The comparison of 14 with its new parent 23 passes.
> 3. The pairs are (9, 11), (16, 16) and (23, missing). The right link at 23 is empty.
> 4. After 12 → 11 the ceiling is 12. The next 13 breaks the chain, but it can be the right child of 12 in a branching tree.
> 5. The shared keys are −4 and 5. Their sum is 1 and their count is 2.
> 6. Ask for the entire key range. A traversal without stored sizes must count all n matches.

## Key terms

- **Strict BST** — every left descendant is smaller and every right descendant larger.
- **Height** — occupied levels on the longest path in this guide.
- **Depth** — edges from the root to a given node.
- **Balance** — the two child heights differ by at most one at every node in the construction exercise.
- **Preorder** — root, left, right.
- **Inorder** — left, root, right.
- **Open interval** — both endpoints are excluded.
- **Closed interval** — both endpoints are included.
- **Floor and ceil** — nearest ordered neighbors allowing equality.
- **Rank** — number of keys strictly smaller than the query.

## Interview questions

### What does a failed lookup prove? {basic}

In a valid BST each comparison preserves the only subtree that could hold the target. At an empty link that set is empty. If the tree has been corrupted, the same walk can miss an existing key.

### Is a balanced tree always a BST? {basic}

No. A root of 5 with left child 9 and right child 2 has equal child heights but violates both ordering conditions. Shape and key order are independent properties.

### Why does the local child check fail? {tricky}

With 40 above 18 and 45 to the right of 18, the two edges look legal in isolation. The path places 45 below an upper bound of 40. Carry bounds or check for strictly increasing inorder.

### Can you validate with constant auxiliary memory? {tricky}

Ordinary recursion and explicit stacks require O(h). A threaded inorder traversal can temporarily reuse empty links to get back to ancestors. Every temporary link must be restored, even after finding a violation. For shared or immutable trees I would use the explicit stack.

### How do you support multiple entries at one key? {scenario}

Store a count or list at one node, or compare unique composite keys. Clarify whether range counts refer to distinct keys or individual records. That choice also determines the meaning of a subtree size.

### What if an input file is already sorted? {scenario}

If the keys are available together, build from middle indices in linear time. For continuous online updates choose a structure that maintains balance. Replaying sorted inserts into a plain tree can take quadratic time.

### Which tests would catch the most likely mistakes? {scenario}

Use an empty tree, a hidden ancestor violation, an exact neighbor query, a target outside each extreme, a repeated preorder key, a shared zero followed by a positive match and a singleton range. Compare the outputs on small generated trees with simple sorted-list answers.

> [!cheat]
> - **Find or insert** — follow one path. Save the returned root.
> - **Build** — choose the middle of [lo, hi) and exclude it from both children.
> - **Validate** — inherited limits are strict. Carry both.
> - **Neighbors** — right saves floor, left saves ceil, equality settles both.
> - **One child** — each next key must fit every earlier turn.
> - **Common sum** — advance the smaller head. On equality add once and advance both.
> - **Range** — include the endpoints. Prune beyond them.
> - **Cost** — name height h, matches k and any extra storage before simplifying.

