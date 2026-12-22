# LCA and Problems on Trees
*When two routes meet*

> [!oneline] Every simple path has a unique highest node. Two arms can meet there, but only one arm can continue to a parent. This distinction explains both diameter and maximum path sum.

## When two routes meet

A request fans out across services. Call 2 stalled, and call 9 timed out. Which call started both branches? Call IDs tell you nothing about execution order. Follow the links in this trace and find the deepest shared caller.

```mermaid
flowchart TD
  N0["7"]:::blue --> N1["4"]:::green
  N0 --> N2["1"]:::blue
  N1 --> N3["2"]:::green
  N1 --> N4["9"]:::green
  N2 --> N5["8"]:::blue
  N2 --> N6["3"]:::blue
```
Figure: Two calls share a caller. Calls 2 and 9 meet at 4. Call 7 is higher.

Where do 2 and 9 meet? What if the targets are 4 and 9?

Both answers are 4. A node belongs to its own subtree. The root 7 is also a common ancestor, but a lower one exists.

## 1 · Find the lowest common ancestor

Save the two paths [7,4,2] and [7,4,9]. The last position before they diverge is 4. Finding the paths can visit the entire tree, and copying a growing path on every call can be quadratic on a chain.

Return the current node if it is a target. Otherwise ask both children. Two nonempty replies mean the targets split here. With one reply, pass it up. Compare node identities. This short version assumes both nodes exist.

| Call | Left | Right | Return |
| --- | --- | --- | --- |
| 2 | target | — | 2 |
| 9 | target | — | 9 |
| 4 | 2 | 9 | 4 |
| 7 | 4 | empty | 4 |

A single traversal takes O(n) time and O(h) stack space for h occupied levels. The edge distance between two nodes is the sum of their depths minus twice the depth of their LCA. The shared part of the route was counted twice.

> [!worked] Find the deepest shared caller
> An inventory service accepts references to two categories. One may have been deleted. A search returning the other reference would silently claim a false ancestor. Carry a two-bit presence mask alongside the answer.
>
> | Subtree | First | Second | Mask |
> | --- | --- | --- | --- |
> | First alone | yes | no | 01 |
> | Other branch | no | yes | 10 |
> | Merge | yes | yes | 11 |
> | Deleted second | yes | no | 01 |

Assign each target a bit independently so even matching references set both. Process children before testing the current mask. The first complete subtree in postorder is the lowest one because all complete subtrees form a single ancestor chain. Return missing if the final mask is incomplete.

```pseudo
answer = missing
visit(p)
    if p is missing return 0
    bits = visit(p.left) OR visit(p.right)
    if p is first then set bit 0
    if p is second then set bit 1
    if bits equals 3 and answer is missing then answer = p
    return bits
visit(root)
return answer
```

## 2 · Walk exactly C edges

From 4, which calls are two edges away?

Call 1 alone. The first wave contains 2, 9 and 7. The only new neighbor in the second wave is 1.

Compute an LCA for every possible endpoint. Repeating an O(n) traversal n times costs O(n²).

Store each child's parent once. Start a breadth-first search at the target. Mark nodes when enqueued and expand one complete wave at a time. If the target is absent return an empty list. Sort just the final wave as requested.

| Distance | Wave | Already seen |
| --- | --- | --- |
| 0 | 4 | — |
| 1 | 2 9 7 | 4 |
| 2 | 1 | 7 |
| 3 | 8 3 | 1 |

For r results this costs O(n + r log r) time and O(n) space. With distinct integer keys you can use values for lookup. Repeated display labels require identities.

> [!worked] List nodes C edges away
> A service graph is actually a tree with links both ways. Starting at a leaf A of parent B, B has another child C and parent D. The monitoring console wants only servers three hops away. D has another child E and no parent.
>
> | Round | Remove | Append |
> | --- | --- | --- |
> | 0 | A | B |
> | 1 | B | C D |
> | 2 | C D | E |
> | 3 | stop | answer E |

The queue length at the start of a round isolates the current layer from new entries. If you consume the growing queue until empty, one iteration can traverse every distance. On a genuine tree the incoming edge suffices to prevent reversal. A visited set generalizes to graphs with cycles.

```pseudo
if target is absent return []
queue = [target] and seen = {target}
repeat C times
    if queue empty return []
    repeat initial queue length times
        p = remove front
        for each unseen neighbor of p
            mark neighbor and append it
return sorted keys in queue
```

## 3 · Measure the diameter

How long is the route from 2 through 7 to 8?

Four edges. Five calls appear along it. Every leaf is two edges below 7, so four is also the diameter.

At every node separately compute the height of each child. In a chain the suffix lengths add to a quadratic number of visits.

Let a missing child report zero occupied levels. Each child height is exactly the number of edges you can take from the current node into that child. Save their sum as a candidate. Return one plus the larger height.

| Node | Left height | Right height | Candidate | Return |
| --- | --- | --- | --- | --- |
| 2 | 0 | 0 | 0 | 1 |
| 4 | 1 | 1 | 2 | 2 |
| 1 | 1 | 1 | 2 | 2 |
| 7 | 2 | 2 | 4 | 3 |

Each node merges two integers once. Time is O(n) and stack space O(h). The best candidate may belong to a node far below the root.

> [!worked] Find the longest route
> A root has one child X. From X two separate chains extend three edges each. A dashboard reports a longest path of four because it only measures from the root.
>
> | Pivot | Left reach | Right reach | Candidate |
> | --- | --- | --- | --- |
> | End leaf | 0 | 0 | 0 |
> | X | 3 | 3 | 6 |
> | Root | 4 | 0 | 4 |

For any pair of endpoints, the path turns at their LCA. Replacing each side with the deepest available endpoint cannot shorten it. Trying every pivot therefore covers the optimal pair. A path ending at the pivot uses zero for one side.

```pseudo
best = 0
levels(p)
    if p is missing return 0
    a = levels(p.left)
    b = levels(p.right)
    best = max(best, a + b)
    return 1 + max(a, b)
levels(root)
return best
```

## 4 · Maximize a nonempty path sum

Replace the root value by −20. Is joining the best left and right arms still a good idea?

The best arms give 4 + 9 = 13 and 1 + 8 = 9. Crossing costs 20, leaving 2. Staying inside the left subtree gives 2 + 4 + 9 = 15.

Start a walk at every node and try every endpoint. Even reusing running sums gives O(n²) work.

Use postorder again. A negative child gain can be dropped. Score the pivot with both useful arms, then return its value plus the better arm. Initialize the best score from a real node so a negative tree cannot choose an empty path.

| Pivot | Left gain | Right gain | Score | Return |
| --- | --- | --- | --- | --- |
| 4 | 2 | 9 | 15 | 13 |
| 1 | 8 | 3 | 12 | 9 |
| −20 | 13 | 9 | 2 | −7 |

The running best and the returned value serve different callers. The whole traversal costs O(n) time and O(h) stack space. A third arm would create a fork.

> [!worked] Find the best signed path
> A pricing engine gives a rebate of 12 at the root and losses of 30 and 2 at its children. The loss of 30 has a child worth 40. Can a profitable descendant rescue an expensive connection?
>
> | Pivot | Useful left | Useful right | Through | Up |
> | --- | --- | --- | --- | --- |
> | 40 | 0 | 0 | 40 | 40 |
> | −30 | 40 | 0 | 10 | 10 |
> | −2 | 0 | 0 | −2 | −2 |
> | 12 | 10 | 0 | 22 | 22 |

Prune by aggregate gain. Dropping an entire negative node before examining its children discards the winning singleton 40. For a required root-to-leaf route even negative arms may be compulsory. In that variant only actual leaves can terminate a route.

```pseudo
best = root.value
gain(p)
    if p is missing return 0
    a = max(0, gain(p.left))
    b = max(0, gain(p.right))
    best = max(best, p.value + a + b)
    return p.value + max(a, b)
gain(root)
return best
```

## 5 · Trace the outside edge

Which IDs do you see walking anticlockwise around the original trace?

7, 4, 2, 9, 8, 3, 1. The two bottom corners appear only once.

Recording each level's endpoints misses leaves inside a wide level. A full drawing with coordinates adds unnecessary sorting and storage.

Emit the root once. Follow the left rim preferring left and falling back to right. Skip leaves on both rims. Collect leaves left to right from the two subtrees, then append the right rim in reverse with the opposite preference.

| Part | Emit | Avoid |
| --- | --- | --- |
| Root | 7 | repeating it |
| Left | 4 | leaf 2 |
| Leaves | 2 9 8 3 | internal calls |
| Right | 1 | leaf 3 |

Leaf collection dominates at O(n) time. The recursion and buffered right rim cost O(h) beyond the answer. A lone root is already complete.

> [!worked] Trace the outline
> A right-only tree has nodes A, B, C, D from top to bottom. A developer uses the right branch as a fallback even when choosing where to start the left rim. Trace the duplication.
>
> | Pass | Correct output | Reason |
> | --- | --- | --- |
> | Root | A | emit once |
> | Left | empty | no left child |
> | Leaves | D | only leaf |
> | Right | C B | reverse order |

Choose the two starting children strictly. Only after entering the correct subtree may you switch direction around a missing child. This keeps the two rims disjoint even on a chain. A set of labels would erase distinct nodes that happen to share a value.

```pseudo
if root missing return []
answer = [root]
append nonleaves along left rim from root.left
append leaves below root.left in left-first order
append leaves below root.right in left-first order
append reversed nonleaves along right rim from root.right
return values of answer
```

## Design lab · Repeated requests on a stable tree

A dashboard receives thousands of queries about the same call graph. In a single trace the parent of a call never changes. The dashboard has time to prepare a table once. Start with a small map and ask for the distance between A and F.

```mermaid
flowchart TD
  R["R|depth 0"]:::blue --> B["B|depth 1"]:::green
  R --> C["C|depth 1"]:::grey
  B --> A["A|depth 2"]:::green
  B --> D["D|depth 2"]:::green
  D --> E["E|depth 3"]:::grey
  D --> F["F|depth 3"]:::green
```
Figure: A and F meet at B. A climbs once and F climbs twice.

### Align the depths before comparing

Build a parent map and a depth map with one traversal. Move only the deeper reference until both depths agree. If the nodes now coincide, the shallower original endpoint was an ancestor. Otherwise move both one step until their identities agree.

| Phase | First | Second | Edges paid |
|---|---|---|---|
| Start | A | F | 0 |
| Align | A | D | 1 |
| Rise together | B | B | 3 |

The first meeting must be the deepest common ancestor. The equal-depth pointers remain level with one another. If a lower common ancestor existed, both would already have passed through it at the same step.

### Trade space for fewer jumps

Store the ancestor one, two, four and eight edges above each node. Two consecutive jumps of length two make the four-edge entry. Use a missing marker for an ancestor beyond the root. A chain of 1,024 levels needs powers through 512 to describe any legal ascent of at most 1,023 edges.

```pseudo
up[v, 0] = parent[v]
for k from 1 through largest exponent
    for each v
        mid = up[v, k - 1]
        up[v, k] = missing if mid missing else up[mid, k - 1]
```

```mermaid
flowchart LR
  A["Depth 13"]:::blue --> B["Depth 5|jump 8"]:::green
  B --> C["Depth 1|jump 4"]:::green
  C --> D["Root|jump 1"]:::green
```
Figure: Thirteen levels of ascent need three selected jumps.

Once aligned, inspect jump sizes from largest to smallest. Take a simultaneous jump only when both destinations exist and differ. This preserves a strict gap below the meeting point. After the smallest size, the two distinct nodes have the same parent. Return that parent. If alignment already produced identical nodes, return immediately.

> [!mistakes] Keep the preprocessing assumption visible
> A table for n nodes takes O(n log n) construction time and space and answers one query in O(log n). Reparenting a branch can invalidate depths and jump pointers for every descendant. For a single query, the ordinary traversal avoids this setup.

## Implementation lab

Build a trace inspector. Give each call an ID separate from its latency. Look up the shared caller of two IDs and list the IDs two hops from it. Then label each node with a signed performance gain. Show a trace where the longest route and the largest gain use different endpoints.

### Checks to run by hand

| Task | Watch for | Rule |
|---|---|---|
| Find the deepest shared caller | Comparing labels instead of references | Merge target sightings from both children. |
| List nodes C edges away | Following a parent straight back | Cross parent links and stop after exactly C waves. |
| Find the longest route | Checking only the root | Score both arms but return one height. |
| Find the best signed path | Allowing an empty path | Keep the pivot even when both arms lose value. |
| Trace the outline | Collecting a leaf twice | Leave both corners to the leaf pass. |

## Practice with explanations

**1. Two nodes have the same label. How do you test whether one is the target?**

Compare references. Labels and depths need not identify nodes.

**2. Only one target is present. What can the short LCA recursion return?**

The surviving target. One nonempty reply bubbles up unless presence is verified.

**3. Which nodes are distance zero from a present target?**

Just the target. The starting frontier is the target alone.

**4. When should BFS mark a new node seen?**

At enqueue time. An enqueued node already has its shortest distance.

**5. What is a singleton’s edge diameter?**

0. One vertex has no edges.

**6. How many child arms may a path returning upward use?**

At most one. The edge to the parent already consumes one of two possible path links.

**7. A root −6 has leaves −3 and −9. What is the best nonempty sum?**

−3. The least negative singleton wins.

**8. Which pass owns the bottom corners of a boundary?**

Leaf pass. Excluding leaves from each rim avoids duplication.

## Key terms

- **LCA** — The deepest node whose subtree contains both targets.
- **Frontier** — All nodes reached at the same distance for the first time.
- **Diameter** — The largest edge count on any simple path.
- **Gain** — The best sum starting at a node and following one downward arm.
- **Boundary** — Root, left rim, leaves and reversed right rim in that order.

## A second way to verify the diameter

Imagine a tree of relay stations with equal transmission time on every link. After adding reverse links, you can start from any station, find a farthest station U, then start again from U and find a farthest station V. The second distance is the diameter. Keep predecessors during the second walk to print the actual route.

```mermaid
flowchart TD
  A["Station B"]:::blue --> C["Station A"]:::green
  A --> D["Station D"]:::blue
  A --> R["Station R"]:::blue
  D --> F["Station F"]:::grey
  D --> E["Station E"]:::grey
  R --> K["Station C"]:::green
```
Figure: The earlier service tree seen from B. At distance two the first walk can choose C, E or F.

Choose C. From C the successive waves are R, then B, then A and D, then E and F. Either final station gives four edges. The postorder algorithm agrees. At B the two arms towards A and D have lengths one and two. At R the arm through B reaches three edges and C adds one more.

### Why the farthest station works

Root the tree at the arbitrary start. Pick a longest path X to Y and let L be its highest vertex. A farthest station U has depth at least that of either endpoint. If U is below L, choose the endpoint whose path from L does not share the first edge towards U. Replacing the other endpoint by U cannot shorten the route. If U is outside the subtree of L, its meeting point with X is even higher, so replacing Y by U also cannot shorten the route.

The original path already had maximum length. The replacement therefore gives another longest path with U at one end. A second breadth-first search from U finds the required distance. On a single station there are no edges and both searches return the same station.

> [!mistakes] The argument uses the unique path property
> In a network with cycles there can be shortcuts between branches. The reasoning about the first shared ancestor no longer applies. Also, a farthest station in number of edges need not maximize a sum of signed values.

## Interview questions

### Why can the quick version stop at a target? {basic}

With both references guaranteed, its partner is below it or outside its subtree. In the first case the target is the answer. In the second its identity is enough evidence for a higher split. The presence-checking version must keep looking.

### How could you answer one distance query without a parent map? {tricky}

Save the root-to-target path. Collect descendants C levels below the target. For each ancestor d edges up, include it when d equals C or explore its opposite child to depth C minus d minus one. These regions are disjoint.

### How would you print the endpoints? {scenario}

Return the deepest descendant together with its height. Whenever the sum improves, save the two descendants, substituting the pivot on an empty side. Reconstruct the route once at the end to avoid copying every partial route.

### What if all values are negative? {tricky}

Every extra node decreases the sum. A single largest node wins. Clipping child contributions is safe because the pivot remains compulsory in each candidate.

### Why use a separate leaf pass? {scenario}

Leaves can sit between the rims at different depths. A left-first depth-first traversal preserves their horizontal order even when a shallow leaf appears after a much deeper one.

> [!cheat]
> - **Find the deepest shared caller** — Merge target sightings from both children.
> - **List nodes C edges away** — Cross parent links and stop after exactly C waves.
> - **Find the longest route** — Score both arms but return one height.
> - **Find the best signed path** — Keep the pivot even when both arms lose value.
> - **Trace the outline** — Leave both corners to the leaf pass.
