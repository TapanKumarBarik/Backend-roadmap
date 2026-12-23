# Graphs 1
*From a list of connections to a route you can defend*

> [!oneline] Choose what a vertex represents, decide which moves are legal, then choose the order in which to explore them. A queue answers a distance question. A stack follows a branch. A shared record of visits separates connected groups.

## 1 · Model a notification network

A product team wants to send an order update from a checkout service to a phone. A message crosses one link per round. A service forwards a particular update the first time it receives it. The team wants to know which services receive the update, how soon the phone can display it and whether a disconnected reporting service will ever see it.

```mermaid
flowchart TD
  A["A|Checkout"]:::blue --> B["B|Billing"]:::blue
  A --> C["C|Alerts"]:::green
  B --> D["D|Archive"]:::blue
  C --> D
  C --> E["E|Phone"]:::green
  D --> E
  F["F|Reports"]:::grey
```
Figure: Six services and six directed links. Reports has no link. The fastest route to the phone goes through Alerts.

A service is a vertex. The ability to forward a message in one round is a directed edge. A log entry showing that Billing once received a message from Checkout establishes the direction A to B. It says nothing about a return channel. Always decide what an arrow means before storing it.

### Three questions, three different outputs

| Request | Answer for this network | Evidence |
|---|---|---|
| Can A reach E? | Yes | A, B, D, E is one route |
| Fewest links to E | Two | A, C, E and no direct link |
| Who misses the broadcast? | F | The queue empties before F appears |

A witness is concrete evidence for a claim. Any valid route proves reachability. A route of length two gives an upper bound on the minimum. To certify that two is best we also have to rule out routes of length zero or one. The order used by breadth-first search supplies that missing argument.

> [!model] The message ID matters
> In a real broadcast each service might keep a separate visited record per message. Reusing the marks from yesterday’s notification would suppress today’s update. A new independent search needs fresh marks.

## 2 · Pick a representation by counting work

The raw feed contains the pairs AB, AC, BD, CD, CE and DE. The service registry supplies the six names separately. If you build the registry from the pairs, F disappears before the algorithm even starts.

### First attempt · Search the log

To print all exits for a vertex, test the departure of every pair. For all six vertices that is 36 departure checks. On a sparse graph most of those checks reject a row. An adjacency list groups the pairs once, paying six appends and the cost of making six empty lists.

```pseudo
for each registered service u
    create empty lists outgoing[u] and incoming[u]
for each delivery link (u,v)
    append v to outgoing[u]
    append u to incoming[v]
```

| Service | Outgoing | Incoming | Outdegree | Indegree |
|---|---|---|---|---|
| A | B, C | — | 2 | 0 |
| B | D | A | 1 | 1 |
| C | D, E | A | 2 | 1 |
| D | E | B, C | 1 | 2 |
| E | — | C, D | 0 | 2 |
| F | — | — | 0 | 0 |

Each degree column adds up to six. A discrepancy is a quick clue that a link was lost or doubled on only one side. E and F have identical outgoing lists. Incoming lists distinguish a sink that receives messages from a completely isolated service.

### Compare the cost of a lookup

An adjacency matrix M stores the presence of u to v in row u and column v. M[C,E] is one. M[E,C] is zero. A direct-link question reads a single cell, while enumerating all recipients from C reads six. In a list it reads only two entries.

| Representation | Storage | Enumerate exits from u | Test a particular edge |
|---|---|---|---|
| Flat pairs | O(E) plus registry | O(E) | O(E) |
| Unsorted lists | O(V + E) | O(1 + outdegree) | O(1 + outdegree) |
| Matrix | O(V²) | O(V) | O(1) |

At 10,000 vertices, a byte per matrix cell needs 100,000,000 bytes. A packed bit per cell needs 12,500,000 bytes. For 30,000 directed edges, a packed list of four-byte destination IDs uses 120,000 bytes before row offsets and container overhead. Compare payloads under explicit assumptions. An interpreter’s object layout can change the actual memory use considerably.

> [!worked] When two deliveries share the same endpoints
> For simple reachability, duplicates only waste scans. For a transport model, two parallel links might use different carriers or prices. A binary matrix loses that distinction. Ask whether the application needs to remember which link was used.

## 3 · BFS as a delivery schedule

Start a stopwatch at A. At the end of each round write the services receiving their first copy. A first attempt rereads the complete edge list every round. Two rounds already cost twelve edge checks to find E. A long chain might release just one new vertex per scan.

### Move the work to a queue

Store a distance and parent for each vertex. An unknown distance is a distinct value such as −1. The source is already reached at time zero. A new neighbor receives its mark, parent and queue position together. The queue’s oldest entry is on the left.

| Remove | Roads tested | Newly marked | Waiting | Parent written |
|---|---|---|---|---|
| Start | — | A | A | None |
| A | AB, AC | B, C | B, C | Both from A |
| B | BD | D | C, D | D from B |
| C | CD, CE | E | D, E | E from C |
| D | DE | — | E | Unchanged |
| E | — | — | Empty | Unchanged |

B and C could both deliver to D. When C sees D, D already has a queue position. Marking at removal would leave a window in which C could enqueue a second copy. The same problem arises at E. In a graph that repeatedly splits and rejoins, those copies can multiply.

```pseudo
for each v
    distance[v] = unknown
    parent[v] = none
distance[source] = 0
enqueue source
while queue has entries
    u = remove front
    for each v in outgoing[u]
        if distance[v] is known, skip this edge
        distance[v] = distance[u] + 1
        parent[v] = u
        enqueue v
```

### Why a later delivery cannot be earlier

Suppose the front vertex has distance d. Other waiting vertices are at distance d or d+1. Its newly discovered neighbors join the back with distance d+1. After the last d leaves, the smallest waiting distance has risen by one. This holds initially because only A is waiting.

Suppose the first distance assigned to a vertex was too large. On a genuinely shorter route the previous vertex would belong to an earlier layer. Processing that previous vertex would already have discovered the destination. This contradicts a later first discovery. The argument relies on each edge adding the same cost.

> [!worked] Two equally short witnesses
> D has two shortest routes, A–B–D and A–C–D. Reversing the order of the first two outgoing links changes D’s parent from B to C. The distance stays two. A test that insists on B silently assumes a tie rule.

## 4 · Reconstruct and audit a shortest path

The queue tells us what to explore next. Its contents alone cannot recreate a journey. D and E sit beside each other in the queue even though they have different parents.

| Vertex | A | B | C | D | E | F |
|---|---|---|---|---|---|---|
| Distance | 0 | 1 | 1 | 2 | 2 | −1 |
| Parent | — | A | A | B | C | — |

Follow E back through C to A. Each link decreases the distance by exactly one, so there are precisely two backward steps. The final reversal produces A, C, E. Test for unreachable destinations before following the first parent.

```pseudo
if distance[target] is unknown
    return no route
route = empty list
u = target
while u exists
    append u to route
    u = parent[u]
reverse route
return route
```

### Prove a report is correct without repeating the search

For a proposed distance table, first check the source has distance zero and only the source has that value. Every reached nonsource vertex must have a real incoming edge from a parent whose distance is one smaller. Following these parents supplies an actual path of the claimed length.

Next examine every edge from a reached vertex u. Its destination v must also be reached and satisfy distance[v] ≤ distance[u] + 1. Otherwise the table missed a reachable vertex or a shorter route. Starting at distance zero and applying the inequality along any route shows the reported distance can never exceed that route’s length. Together these two tests certify optimality.

> [!mistakes] A plausible route can still be too long
> Someone reports E at distance three with parent D. The path A, B, D, E exists. But edge CE leaves a vertex at distance one, so E must be at most two away. The edge check exposes what the parent check misses.

### Reverse the question

A support engineer asks which services can send a message to E. From E, a forward search stops at once. Instead use incoming lists. Starting at E discovers C and D, followed by A and B. F remains outside. Reversing every edge turns a many-sources-to-one question into one ordinary traversal.

## 5 · DFS and the work left behind

A depth-first search suspends the current service when it discovers an unseen neighbor. Imagine checking the notification chain one service at a time. Start at A, choose B, then D, then E. The phone receives a message through three links. This proves reachability. The two-link route through C can wait until the first branch returns.

```mermaid
flowchart TD
  A["A|enter 1, leave 10"]:::blue --> B["B|enter 2, leave 7"]:::blue
  B --> D["D|enter 3, leave 6"]:::blue
  D --> E["E|enter 4, leave 5"]:::green
  A --> C["C|enter 8, leave 9"]:::green
```
Figure: The DFS tree records discovery edges only. The original links from C to D and E still exist.

### A list of visits is a slow membership test

Checking whether each neighbor already occurs in an output list can take V comparisons per edge. Use a mark indexed by vertex instead. With constant-time marks the traversal examines each outgoing list once. There is one more concern. A chain as long as the input can exhaust a runtime’s recursion stack.

### Store the suspended call explicitly

A stack that holds only vertices is enough for many reachability checks. To match recursive entry and exit events exactly, store both the active vertex and the index of its next edge. The following cursor starts at zero.

```pseudo
mark start and record its entry
push (start, 0)
while stack is not empty
    (u, i) = top frame
    if i equals the number of exits at u
        record exit from u
        remove the top frame
    otherwise
        v = outgoing[u][i]
        replace top frame with (u, i + 1)
        if v is unmarked
            mark v and record its entry
            push (v, 0)
```

| Event | Stack after event | Reason |
|---|---|---|
| Enter B | A1, B0 | A will next inspect C |
| Enter D | A1, B1, D0 | B used its only exit |
| Enter E | A1, B1, D1, E0 | D used its only exit |
| Finish E, D, B | A1 | Resume exactly where A paused |
| Enter C | A2, C0 | D and E are already marked |

The clock in the figure advances only on entry or exit. Discovery of D happens inside B’s lifetime. Both of D’s timestamps are inside B’s pair. C starts after B finishes. This nesting lets a DFS tree answer many ancestry questions even though some original edges never became tree edges.

## 6 · Connected groups and the direction trap

Consider a different network with seven registered terminals. Every link now carries traffic in both directions. The links are 1–2, 2–3, 1–3, 4–5 and 5–6. The last terminal has no links.

A search from every terminal would process the first three terminals three times each and do the same for the next three. Including the singleton gives 19 visits. Leave the previous marks in place instead. Every new start proves a new group exists.

```pseudo
component = array of unassigned labels
count = 0
for each vertex s in the registry
    if component[s] is assigned, continue
    count = count + 1
    assign s to count and push s
    while stack has entries
        u = pop
        for each neighbor v of u
            if v is unassigned
                assign v to count and push v
```

| New start | Labels assigned | Members | Size |
|---|---|---|---|
| 1 | Group 1 | 1, 2, 3 | 3 |
| 4 | Group 2 | 4, 5, 6 | 3 |
| 7 | Group 3 | 7 | 1 |

After labeling, a same-group question costs a single comparison. Adding edge 3–4 merges the first two groups. The old labels now give the wrong answer for 1 and 6. Recompute after changes unless you maintain a data structure specifically for updates.

### Why undirected edges matter

With only X to Y, a search from X marks both vertices. Starting the outer loop at Y instead produces two launches. The graph has stayed fixed. A property called a component count should be independent of the order of the labels.

| Interpretation | Question | Result for X to Y |
|---|---|---|
| Forward search | Who can X reach? | X and Y |
| Weak connectivity | Connected if arrows are ignored? | One group |
| Strong connectivity | Can each go back to the other? | Two groups |

> [!say] An interview answer
> I will first confirm that each connection works both ways. If the input contains directed edges, I need to know whether a one-way chain is enough to put its endpoints in the same group.

## 7 · Flood fill without an edge list

An image service receives four rows of five pixels. A one means foreground. The task is to count separate shapes and record the area of each. A shared side permits a move. The coordinates start at zero.

| Row | Column 0 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| 0 | 1 | 1 | 0 | 0 | 1 |
| 1 | 1 | 0 | 1 | 1 | 0 |
| 2 | 0 | 1 | 0 | 0 | 0 |
| 3 | 0 | 0 | 0 | 0 | 1 |

Listing pairs of eight foreground cells requires 28 comparisons. Instead, each cell knows the four positions to test from its coordinates. A direct neighbor check tries up, down, left and right. Check the bounds before looking up a pixel. Never infer that the position after the last column is its horizontal neighbor in flattened storage.

```pseudo
for each coordinate (r,c) in row order
    if water or already labeled, continue
    create a new label with area zero
    mark (r,c) with that label and push it
    while stack has entries
        (i,j) = pop
        increment the area for this label
        for each of the four side neighbors (x,y)
            if outside the image, continue
            if foreground and unlabeled
                mark (x,y) with this label and push it
```

| Row | Column 0 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| 0 | A | A | — | — | B |
| 1 | A | — | C | C | — |
| 2 | — | D | — | — | — |
| 3 | — | — | — | — | E |

The areas in discovery order are 3, 1, 2, 1 and 1. Their sum equals the eight foreground pixels. Changing the rule to allow diagonals joins A to C and D. C also touches B at a corner. E remains separate, leaving groups of seven and one.

### Extension · Measure the perimeter

For every land cell count sides touching water or the outside of the image. A side touching previously visited land remains internal. Keep the original image available while measuring.

Shape A has three cells contributing twelve sides before overlap. Its two shared sides remove four contributions. Its perimeter is eight. C is a domino with perimeter six. Three single cells contribute twelve more. The total perimeter is 26. Joining two regions only at a corner changes connectivity without removing a shared side.

> [!mistakes] The disappearing coastline
> A destructive fill that changes every visited cell to water makes the next cell mistake its visited neighbor for a shoreline. Use a separate label table or a third value meaning visited land.

## 8 · Practice workbook

### Path in Directed Graph

There are five stations. Roads are 1 to 2, 2 to 5 and 1 to 3. Station 4 is isolated. The target is 5. Store outgoing lists and use a stack, pushing 2 before 3. Which observation would make it safe to report failure?

| Step | Stack after work | Decision |
|---|---|---|
| Start | 1 | Mark 1 |
| Pop 1 | 2, 3 | Both exits are legal |
| Pop 3 | 2 | Dead end, continue |
| Pop 2 | 5 | Target discovered |

A dead end finishes one branch. Failure requires exhausting every pending branch without finding the target. Reverse the second road to 5 to 2. The same input now has no path to 5. A mistaken undirected implementation returns true on both examples.

**Boundary case.** For one station and no roads, source and target are already equal. Test that equality before requiring the presence of an outgoing road.

### First Depth First Search

The parent entries for nodes one through six are 1, 1, 1, 2, 3, 4. The root points to itself as a convention. Actual travel runs from parent to child. The input names the destination b before the start c.

```mermaid
flowchart TD
  R["1|root"]:::blue --> A["2"]:::green
  R --> B["3"]:::grey
  A --> C["4"]:::green
  B --> D["5"]:::grey
  C --> E["6"]:::green
```
Figure: A downward path from 2 reaches 6. Walking upward from 6 checks the same fact using only the parent array.

Building child lists and searching from c costs linear time and space. With only one query you can exploit the unique parent. Starting at 6, the upward chain is 6, 4, 2, 1. Stop when the start is found or the root is reached. The search never loops at the root.

```pseudo
u = destination
while u differs from start and u differs from root
    u = parent entry for node u
return u equals start
```

For a large batch of queries on the same tree, give every vertex entry and exit timestamps during one DFS. A vertex c is an ancestor of b, allowing equality, exactly when entry[c] ≤ entry[b] and exit[b] ≤ exit[c]. This buys constant-time queries after linear preprocessing. Changing the tree can invalidate the timestamps.

### Number of Islands

Predict the count before writing a loop. For a failed case, first check the allowed directions, then the bounds, then whether you counted cells instead of flood starts.

| Input rows | Side-only count | Bug exposed |
|---|---|---|
| Empty grid | 0 | Reading row zero too early |
| 000 | 0 | Starting a flood on water |
| 101 | 2 | Wrapping a negative column |
| 10 and 01 | 2 | Accidentally permitting a diagonal |
| 111 and 101 | 1 | Counting each run separately |
| 1, 0 and 1 as three rows | 2 | Assuming width equals height |

## 9 · Design lab · Audit a message relay

Return to the six-service network. A new retry channel sends messages from D back to B. A second copy of the C to E link appears in the configuration. The reporting service remains isolated. Predict which results must change before running a search.

### Reason about each edit separately

The retry channel closes a cycle between B and D. It creates a route from D to B but cannot improve the existing one-hop route from A to B. The duplicate entry gives C another way to try the same recipient. It adds work to the scan. E already has a mark when that second copy is inspected.

| Measurement from A | Original | With both edits |
|---|---|---|
| Reachable services including A | 5 | 5 |
| Outgoing entries inspected | 6 | 8 |
| Queue insertions including A | 5 | 5 |
| First arrival at E | Round 2 | Round 2 |
| Services missing the update | F | F |

### What if the direct Alerts delivery fails?

Remove both copies of C to E. The shortest remaining routes to E run through D. D is still two hops from A, so E moves to round three. The retry channel adds no shorter route. Removing just one copy leaves the distance at two. Decide whether a configuration change removes one physical link or all links between two services.

### Test without trusting the implementation

On small networks use a slow reference. Start with a set containing only the source. For each round, copy that set, then add destinations whose sources were present before the round. Record when each vertex first joins. Stop when the set no longer grows. Comparing against a queue implementation checks layer boundaries independently of queue order.

```pseudo
reached = set containing source
repeat
    after = copy of reached
    for each directed edge (u,v)
        if u belongs to reached, add v to after
    if after equals reached, stop
    record the new arrivals in this round
    reached = after
```

For added confidence, shuffle the edges. Distances must stay the same even when parents change. Duplicate one edge. Reachability must stay fixed. Insert an isolated vertex. The reachable set from A must remain the same and the undirected component count must increase by one. These checks need no precomputed list of paths.

## Key terms

- **Vertex** — one distinct entity or state in the model.
- **Edge** — an allowed transition between vertices.
- **Hop** — one traversal of an edge.
- **Adjacency list** — stored neighbors indexed by vertex.
- **Frontier** — work discovered but still pending.
- **Discovery edge** — the link that first reaches a vertex.
- **Component** — a maximal connected group in an undirected graph.
- **Implicit graph** — neighbors come from a rule, such as legal grid moves.
- **Self-loop** — an edge that starts and ends at the same vertex.
- **Parallel edges** — multiple links with the same endpoints and direction.

## Interview questions

### Why does linear traversal include V when some vertices have no edges? {basic}

Initializing the distance table touches every vertex. A component scan must also visit the registry to find isolated vertices. Even a network without links can have a large answer.

### Is the first route found by DFS ever shortest? {tricky}

Yes. A tree has only one simple path between connected vertices, and a fortunate neighbor order can also find a shortest route in a general graph. DFS alone gives no minimum-hop guarantee on arbitrary graphs.

### Can two valid BFS implementations disagree? {tricky}

They can differ in the order of equal-distance vertices and the chosen parent on a tie. With the same graph and source, their reachable sets and minimum hop counts must agree.

### Why mark a grid cell when it is pushed? {basic}

Two adjacent cells can both lead to the same unprocessed neighbor. Marking immediately ensures only one stack entry and one contribution to the area.

### How would you answer many questions about who can reach the phone? {scenario}

Build incoming lists once and search backward from the phone. Store the reached set. Each subsequent query becomes a membership test until the network changes.

### What would change if one link took ten rounds? {scenario}

A layer would represent a hop count rather than elapsed time. With nonnegative link delays, use a shortest-path method such as Dijkstra’s and compare accumulated time. Decide whether the extra delay is per link or per service when modeling it.

> [!cheat]
> - Draw one edge and state its direction before writing a loop.
> - Preserve isolated vertices by allocating from the registry.
> - Use BFS for minimum hops and keep the first parent for a route.
> - Use DFS frames for exact return order and an ordinary stack for reachability.
> - Mark before scheduling and share marks across component starts.
> - Test empty inputs, cycles, duplicates, dead ends and diagonal contact.
> - Verify a route by replaying its edges and comparing its length with the distance.
