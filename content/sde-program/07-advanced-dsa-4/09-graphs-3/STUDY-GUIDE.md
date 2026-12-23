# Graphs 3
*From "this must happen before that" to the fastest route, and the structure that keeps groups together*

> [!oneline] Arrows that mean "before" can be ordered exactly when they contain no loop, and a count of what each job waits for both orders them and detects the loop. When roads cost different amounts, replace the queue of BFS by a heap of tentative times: the closest unfinished stop is final. When groups grow one road at a time, give each group a root and let every stop point towards it.

## 1 · Six jobs and the road that closes a loop

A build has six jobs. An arrow from u to v means that u must finish before v may start. The five arrows are 2 to 1, 3 to 5, 5 to 1, 3 to 4 and 6 to 4. Jobs 2, 3 and 6 wait for nothing. Job 5 waits for 3, job 4 waits for 3 and 6, and job 1 waits for 2 and 5.

```mermaid
flowchart LR
  J3["3|free"]:::green --> J5["5|waits for 3"]:::blue
  J5 --> J1["1|waits for 2, 5"]:::blue
  J2["2|free"]:::green --> J1
  J3 --> J4["4|waits for 3, 6"]:::blue
  J6["6|free"]:::green --> J4
```
Figure: The five roads. Three jobs are free at the start.

Now someone adds a sixth arrow, from 1 to 3. Job 3 has to finish before 5, 5 before 1, and 1 before 3. None of them can ever start. A **cycle** is a walk along the arrows that returns to where it began, and in a graph of "before" arrows a cycle means the work is impossible.

```mermaid
flowchart LR
  J3["3|free no more"]:::pink --> J5["5"]:::pink
  J5 --> J1["1"]:::pink
  J1 --> J3
  J2["2|free"]:::green --> J1
  J3 --> J4["4"]:::grey
  J6["6|free"]:::green --> J4
```
Figure: With the road 1 to 3, jobs 3, 5 and 1 wait for each other. Job 4 waits for 3, so it can never start either.

### First attempt · Search for a way back from every job

For each job, search along the arrows and ask whether the search ever reaches that job again. Six jobs cost 12 visits when there is no cycle, and 4 when the cycle is found early. The cost is the sum of the sizes of the reachable sets, and a chain of 800 jobs makes it 320,400 visits, because the job at position s reaches 800 − s + 1 jobs and 800 × 801 / 2 is 320,400. A chain of 100,000 jobs would cost 5,000,050,000.

```pseudo
for each job s
    search from s along the arrows
    if the search reaches s again
        return "cycle"
return "no cycle"
```

### The tempting repair: one shared record of visits

Graphs 1 made component counting fast by sharing one visited set between all the starting jobs. Sharing it here and declaring "met before" a cycle is wrong. The map with the arrows 1 to 2, 1 to 3, 2 to 4 and 3 to 4 reaches job 4 by two different roads, and nothing leads back to job 1. On 300 random small maps, this rule was wrong on 31.

A repeat visit is a cycle only when the road arrives at a job that is **still waiting for us**: a job on the path being walked right now. That needs three states, not two.

| State | Meaning |
|---|---|
| not met | The search has never reached it. |
| on the path | The search entered it and has not left it: it waits for the jobs explored below it. |
| finished | Everything it can reach was explored, and nothing led back to the path. |

```pseudo
state[job] = not met for every job
for each job s with state not met
    state[s] = on the path
    keep a stack of (job, index of the next arrow to try), starting with (s, 0)
    while the stack is not empty
        (u, j) = top of the stack
        if j equals the number of arrows leaving u
            state[u] = finished
            remove the top
            continue
        advance the index of the top to j + 1
        v = the j-th arrow's destination
        if state[v] is on the path
            return "cycle"
        if state[v] is not met
            state[v] = on the path
            push (v, 0)
return "no cycle"
```

An arrow from a job to itself reaches a job whose state is on the path, so no special case is needed. Each arrow is read once, so the time is O(V + E). The stack of pairs replaces recursion, so a chain of 100,000 jobs needs no deep call stack.

> [!worked] The diamond
> The arrows 1 to 2, 1 to 3, 2 to 4 and 3 to 4. Enter 1 (on the path), enter 2, enter 4. Job 4 has no arrows, so it becomes finished, and so does 2. Back at 1, the second arrow leads to 3: enter 3. Its arrow reaches 4, whose state is finished, so nothing happens. All jobs finish. The answer is no cycle, and "met before" would have said cycle at the moment 3 looked at 4.

> [!mistakes] Frequent errors with directed cycles
> Using the undirected rule (skip the parent, any other met vertex is a cycle) on a directed graph. Using a plain visited set. Forgetting a job that appears in no arrow: it is not a cycle, but it must not break the loop over jobs. Recursing on a chain of 100,000 jobs. Treating the arrow `[u, u]` as harmless.

## 2 · Ordering the work

A **topological order** lists all jobs so that every arrow points forward. It exists exactly when there is no cycle. If there is a cycle, no order can exist, since the first job of the cycle in the list would need a job after it to come first.

### First attempt · Rescan the roads each round

Each round, read every arrow to find which jobs still have an unplaced job in front, then place the smallest job that is not blocked. If every job left is blocked, a cycle is in the way. On the six jobs this produces the order 2, 3, 5, 1, 6, 4 and costs 30 arrow reads, which is 6 rounds of 5 arrows. A chain of 800 jobs costs 639,200 reads, and a chain of 100,000 would cost 9,999,900,000.

```pseudo
placed = empty set
repeat n times
    blocked = empty set
    for each arrow (u, v)
        if u is not in placed, add v to blocked
    free = jobs that are neither placed nor blocked, smallest first
    if free is empty
        fail with "cycle"
    place the first of free
```

### One observation: placing a job changes only its own successors

Rescanning rereads every arrow for the sake of a handful of changes. Keep, for every job, **the number of unplaced jobs in front of it**. A job whose number is zero is free. Placing a job lowers the number of each job it points to, by one per arrow, and any number that reaches zero adds a job to the free ones. Each arrow is read exactly once, when its first job is placed: 5 reads for the six jobs instead of 30. A repeated pair counts twice when the numbers are built and is read twice later, so repeated pairs need no special treatment.

| Placed | Lowers | Free afterwards |
|---|---|---|
| (start) | | 2, 3, 6 |
| 2 | job 1 (2 to 1) | 3, 6 |
| 3 | jobs 5 and 4 | 6, 5 |
| 6 | job 4 (now 0) | 5, 4 |
| 5 | job 1 (now 0) | 4, 1 |
| 4 | | 1 |
| 1 | | |

This table uses a first-in, first-out queue of free jobs, and gives the order 2, 3, 6, 5, 4, 1: valid, since every arrow points forward, but not the smallest.

```pseudo
waiting[v] = number of arrows arriving at v
free = queue of the jobs with waiting equal to 0
order = empty list
while free is not empty
    u = remove the front of free
    append u to order
    for each arrow (u, v)
        waiting[v] = waiting[v] - 1
        if waiting[v] equals 0
            add v to the back of free
if the length of order is less than n
    the jobs not in order are on a cycle or wait for one
```

### The smallest order needs a heap

The queue serves the oldest free job. Job 6 was free from the start, so it goes before 5, although 5 is smaller. The smallest order takes, whenever several jobs are free, the smallest label. A min-heap of free jobs gives exactly that, and the rest is unchanged. The result is 2, 3, 5, 1, 6, 4, the same as the slow way. Each job enters and leaves the heap once, and each arrow is read once, so the time is O(E + V log V). On 300 random acyclic maps the queue order was not the smallest 88 times, and the heap order matched the slow way every time.

Why is taking the smallest free job right? Any smallest list has to start with a free job, since every other job has someone in front of it. Of the free jobs, a list that starts with a larger one is larger at position one, so the smallest free job goes first. The same argument applies to every later position, because placing a job never makes another free job blocked again.

```pseudo
free = min-heap of the jobs with waiting equal to 0
while free is not empty
    u = remove the smallest job from free
    append u to order
    for each arrow (u, v)
        lower waiting[v] by one
        if waiting[v] equals 0, push v onto free
```

### Another way · Finishing order, reversed

A depth-first search finishes a job only after every job reachable from it has finished. So the jobs listed by finishing time, latest first, put every job before the jobs that depend on it. On the six jobs this gives 6, 3, 4, 5, 2, 1, a valid order that is nothing like the smallest one. This method also returns a list on a graph with a cycle, and then the list is not an order at all, so it has to be paired with the three states of the first section.

```mermaid
flowchart TD
  A["Rescan|every round"]:::grey --> B["Count|waiting per job"]:::blue
  B --> C["Queue|valid order"]:::green
  B --> D["Heap|smallest order"]:::green
  B --> E["Not placed|means cycle"]:::pink
```
Figure: The counts turn the rescan into one read per arrow. The structure holding the free jobs decides which order comes out.

| Method | Free jobs kept in | Order | Time |
|---|---|---|---|
| Rescan | no structure | smallest | O(V · E) |
| Counts and a queue | first in, first out | a valid order | O(V + E) |
| Counts and a heap | smallest first | the smallest order | O(E + V log V) |
| DFS finishing, reversed | the call stack | a valid order | O(V + E) |

> [!worked] When the counter stops short
> Add the arrow 1 to 3. Counts: job 1 waits for 2 and 5, job 3 waits for 1, job 4 for 3 and 6, job 5 for 3. Free: 2 and 6. Place 2 (job 1 now waits only for 5), then 6 (job 4 now waits only for 3). Nothing is free. Two of six are placed. Jobs 1, 3, 4 and 5 remain: three are on the loop and job 4 waits for it.

> [!mistakes] Frequent errors with the order
> Reading the same list of pairs backwards. Using a queue when the question asks for the smallest order. Ignoring the number of placed jobs and returning a short list as if it were an order. Rebuilding the counts for every round. Pushing a job onto the free list when its count drops to one rather than zero.

## 3 · "Can all the courses be taken?"

A list of pairs [course, first] says that first must be taken before course. The pair is written with the dependent course first, so the arrow runs from `first` to `course`. Reading the pair the other way round reverses all arrows, and the answer to a question about the existence of a cycle does not change, but an order would.

### First attempt · Try every order

There are 720 orders of six courses. The pairs [1, 2], [5, 3], [1, 5], [4, 3] and [4, 6] are the six jobs of the previous section, and 40 of the 720 orders respect them. Adding [3, 1] leaves none. Fifteen courses would need 1,307,674,368,000 orders.

### The observation: the order is not needed, only whether one exists

An order exists exactly when the arrows have no cycle. The counting method already tells: it places a course whenever nothing in front is unplaced. If it places all n, an order exists. If it places fewer, the rest are on a cycle or behind one. With the pair [3, 1] it places 2 of the 6.

```pseudo
build waiting[] and the list of arrows from the pairs, first pointing to course
placed = 0
queue = courses with waiting equal to 0
while queue is not empty
    take a course, placed = placed + 1
    lower the count of each course that needs it, queue those that reach 0
return placed equals n
```

On 300 random lists, 86 were possible, the counter agreed with the slow way on all of them, and it agreed with the colour search of the first section too. A chain of 100,000 courses is decided after 99,999 reads.

> [!mistakes] Frequent errors with the course question
> Forgetting that a course can list itself, which is a cycle of length one. Numbering from 0 when the statement numbers from 1. Returning true when the pairs contain a cycle that does not touch the course you started with. Using a recursive search for a chain of 100,000 courses.

## 4 · Copying a graph

To copy a graph the program must remember two things at once: whether a node has been copied, and which node is its copy. Keep a list of (original, copy) pairs and search it from the front, and every node costs a scan. The square 1, 2, 3, 4 needs 27 looks. A ring of 800 nodes needs 960,401. A dictionary from original node to copy answers both questions in one lookup: the same ring needs 1,600.

```mermaid
flowchart LR
  A["1"]:::blue --- B["2"]:::blue
  B --- C["3"]:::blue
  C --- D["4"]:::blue
  D --- A
  A -.- A2["1'|copy"]:::green
  B -.- B2["2'|copy"]:::green
```
Figure: The map holds a copy for every original it has met. A copy points only at other copies.

```pseudo
if the node is none, return none
copies[node] = a new node with the same value
queue = [node]
while queue is not empty
    current = remove the front
    for each neighbour of current
        if neighbour is not in copies
            copies[neighbour] = a new node with the neighbour's value
            add neighbour to queue
        append copies[neighbour] to the neighbours of copies[current]
return copies[node]
```

The copy goes into the map before the neighbours are visited. If it did not, a neighbour that leads back to this node would find no copy and create a second one, and on a graph with a cycle the copying would never end. A shallow copy, which gives the new node the original's list of neighbours, points at the originals: the check printed that it does. The cost is O(V + E) time and O(V) space for the map.

## 5 · Roads that cost different amounts

Graphs 1 counted roads. Now each road has minutes. Seven roads: 1 to 2 takes 4, 1 to 3 takes 1, 3 to 2 takes 2, 2 to 4 takes 1, 3 to 4 takes 5, 4 to 5 takes 3 and 6 to 5 takes 1. The fastest times from stop 1 are 0, 3, 1, 4, 7, and stop 6 cannot be reached.

```mermaid
flowchart LR
  S1["1|0"]:::green -->|4| S2["2|3"]:::green
  S1 -->|1| S3["3|1"]:::green
  S3 -->|2| S2
  S2 -->|1| S4["4|4"]:::green
  S3 -->|5| S4
  S4 -->|3| S5["5|7"]:::green
  S6["6|never"]:::grey -->|1| S5
```
Figure: The big number is the stop, the small one its fastest time from stop 1.

### First attempt · BFS, adding minutes

BFS marks a stop the first time it is found and never looks again. With one minute per road the first road found is also the cheapest. With different minutes it is not. The road 1 to 2 finds stop 2 at 4 minutes, and the cheaper route 1, 3, 2 costs 3 but meets a stop that is already marked. BFS reports 0, 4, 1, 5, 8 for stops 1 to 5. Stops 2, 4 and 5 are wrong.

### Second attempt · Relax every road until nothing improves

Start with 0 at the source and "unknown" elsewhere. One pass tries every road u to v with the rule: if the time to u plus the road's minutes beats the time to v, update v. Repeat until a whole pass changes nothing. This is right, and needs 2 passes (14 road tries) on the example. On a ladder of stops whose roads are listed from the far end, each pass advances one stop, and 400 stops need 318,800 tries.

```pseudo
time[source] = 0, time[v] = infinity for every other stop
repeat
    changed = false
    for each road (u, v, minutes)
        if time[u] + minutes < time[v]
            time[v] = time[u] + minutes
            changed = true
until changed is false
```

### The observation: the closest unfinished stop is final

Among the stops whose time is not final, take the one with the smallest current time, say v. Suppose some other route to v were shorter. That route starts at the source, which is final, and has to leave the final stops somewhere, at an unfinished stop w, before it reaches v. The time of w is at least the time of v (v is the smallest among the unfinished), and the rest of the route adds minutes that are not negative. So the route is no shorter than the current time of v. Therefore v is final, and each of its roads need be tried only once. This is the argument CP-Algorithms gives, by induction, and it is where the requirement of non-negative minutes comes from.

Finding v by scanning all the stops costs n looks per round. Each road is tried once (797 tries on the ladder of 400) but the scans cost 160,000 looks, and 100,000 stops would need 10,000,000,000.

### Let a heap find the closest stop

A heap of (time, stop) pairs hands back the smallest in O(log n). Whenever a road improves a stop, push a new pair. The older pair for that stop stays in the heap with a larger time; when it comes out, its time is bigger than the stop's current time, and it is skipped. The test is "bigger than", because the pair that set the current time is equal to it and must be used.

| Pair taken | Stop final at | Improves | Heap afterwards |
|---|---|---|---|
| (0, 1) | 1 at 0 | 2 to 4, 3 to 1 | (1,3) (4,2) |
| (1, 3) | 3 at 1 | 2 to 3, 4 to 6 | (3,2) (4,2) (6,4) |
| (3, 2) | 2 at 3 | 4 to 4 | (4,2) (4,4) (6,4) |
| (4, 2) | skipped: older | | (4,4) (6,4) |
| (4, 4) | 4 at 4 | 5 to 7 | (6,4) (7,5) |
| (6, 4) | skipped: older | | (7,5) |
| (7, 5) | 5 at 7 | | empty |

```pseudo
time[source] = 0, every other time is infinity
heap = [(0, source)]
while heap is not empty
    (d, u) = remove the smallest pair
    if d is greater than time[u], continue
    for each road (u, v, minutes)
        if d + minutes < time[v]
            time[v] = d + minutes
            push (time[v], v)
return time, with -1 for infinity
```

Each push happens because a road improved a stop, so there are at most E pushes besides the first. The time is O((V + E) log V). On the ladder of 400 the heap pops 798 pairs, 398 of them old, against 160,000 scan looks. A ladder of 20,000 stops finishes in 39,998 pops. The three versions agreed on 300 random maps with minutes from 0 to 9.

> [!worked] A road of minus ten
> Roads 1 to 2 (4), 1 to 3 (5), 3 to 2 (−10) and 2 to 4 (1). The version that scans for the closest unfinished stop finishes 2 at 4 and tries 2 to 4: stop 4 at 5. Then 3 at 5 improves stop 2 to −5, but stop 2 is already final and its roads are not tried again, so stop 4 stays at 5. Trying every road gives −4. The proof depended on "minutes that are not negative".

> [!mistakes] Frequent errors with shortest times
> Using BFS because "it is a graph search". Allowing a negative road. Marking a stop final when it is first pushed instead of when it is taken. Comparing with "greater or equal" so that the pair that set the time is thrown away, which leaves every stop at −1 including the neighbours of the source. Reporting infinity instead of −1 for a stop that cannot be reached. Forgetting that a road is one-way.

## 6 · Reversing the fewest roads

The roads are one-way and flipping a road costs one. What is the fewest flips so that stop n can be reached from stop 1? On five stops with the roads 1 to 2, 3 to 2, 3 to 4 and 5 to 4, the answer is 2: flip 3 to 2 and 5 to 4.

Trying every set of flips, smallest sets first, needed 10 sets on this example. When every road points the wrong way, all of them have to flip, and the number of sets tried is 2 to the power of the number of roads: 256, 1,024 and 4,096 for 8, 10 and 12 roads, and 1,073,741,824 for 30.

### The observation: driving against a road costs one

Driving **along** a road costs nothing. Driving **against** it is possible if the road is flipped, and costs one flip. A journey that drives against k roads needs exactly those k flips, since a shortest journey never uses the same road twice. So the fewest flips is the cheapest journey in the graph where every road u to v appears twice: u to v at cost 0 and v to u at cost 1. That is a shortest-path problem with costs 0 and 1, and the heap version above solves it. The answer is the time to stop n, or −1 if it stays infinite, which can only mean that 1 and n are in different groups of the undirected graph.

```pseudo
for each road (u, v)
    add the edge u to v with cost 0
    add the edge v to u with cost 1
run the heap version of shortest times from stop 1
return time[n], or -1 if it is infinite
```

The check compared this with trying all sets on 300 random maps, 49 of which needed a flip, and agreed on all of them. A chain of 20,000 stops with every road backwards needed 19,999 flips and 20,000 heap pops. Because the costs are only 0 and 1, a double-ended queue can replace the heap: zero-cost edges go to the front. That is 0-1 BFS, in Graphs 4.

> [!mistakes] Frequent errors with flips
> Running BFS, which counts roads and not flips. Adding only the reverse edges. Giving both directions the same cost. Forgetting that stop 1 may equal stop n (answer 0). Returning the infinity as the answer.

## 7 · Groups that grow one road at a time

Roads arrive in the order 1-2, 3-4, 5-6, 2-3, 1-4, 6-7, 4-5 on seven stops. The number of groups after each is 6, 5, 4, 3, 3, 2, 1. The road 1-4 joins nothing, because 1 and 4 were already together through 2 and 3; such a road would close a loop.

```mermaid
flowchart BT
  U1["1"]:::blue --> U2["2"]:::blue
  U2 --> U4["4|root"]:::green
  U3["3"]:::blue --> U4
  U5["5"]:::blue --> U6["6|root"]:::green
  U7["7|root"]:::green
```
Figure: After the first four roads. The parents of stops 1 to 7 are 2, 4, 4, 4, 6, 6, 7.

### First attempt · Count the groups again after each road

After each road, search from every stop and count the groups. Seven stops and seven roads cost 49 visits, since every recount visits every stop. A chain of 800 stops costs 639,200 visits, and 100,000 stops would cost 9,999,900,000.

### Observation 1: name each group by a root

A road affects two groups and no others. Give each group one stop as its **root**. Every other stop has a **parent**, closer to the root. A root is its own parent. Two stops are in the same group when walking up from each of them ends at the same root. A road joins two groups when the roots differ: hang one root under the other.

```pseudo
parent[v] = v for every stop v
find(x)
    while parent[x] is not x
        x = parent[x]
    return x
union(u, v)
    a = find(u), b = find(v)
    if a equals b, return false
    parent[a] = b
    return true
```

On the example this takes 5 steps up in total. But if every road is 1-k, stop 1 gets deeper with each road. The steps grow as the square: 4,851 for 100 stops, 79,401 for 400 and 318,801 for 800.

### Observation 2: the smaller group goes under the larger

Store the size of each group. When joining two roots, hang the smaller group under the larger one. A stop's depth grows by one only when its group is the smaller of the two, and then the group at least doubles. A group has at most n stops, so no stop is deeper than log₂ n. The same roads now cost 98, 398 and 798 steps for 100, 400 and 800 stops.

### Observation 3: shorten the path while walking it

A stop that is deep is walked every time it is asked about. While walking up, point each stop on the way at its grandparent. The path to the root is halved for every later walk. CP-Algorithms proves the bound for the full form of this idea, pointing every stop of the path at the root, together with the size rule: the average cost per operation is the inverse Ackermann function, at most 4 for any size you can store. The one-pass halving used here is a variant, and its effect was measured: joining 1,024 stops in pairs, then pairs of pairs, and then looking up the deepest stop 1,000 times costs 12,026 steps with the size rule alone and 2,022 with halving.

```pseudo
find(x)
    while parent[x] is not x
        parent[x] = parent[parent[x]]
        x = parent[x]
    return x
union(u, v)
    a = find(u), b = find(v)
    if a equals b, return false
    if size[a] is greater than size[b], swap a and b
    parent[a] = b
    size[b] = size[b] + size[a]
    return true
```

The return value of union is what the spanning-tree algorithms use: `false` means the road would close a loop. On the example the sequence is true, true, true, true, false, true, true. All three versions agreed with the slow recount on 300 random lists. For 100,000 stops joined to stop 1, the finished version needs 99,998 steps for 99,999 roads.

> [!mistakes] Frequent errors with union-find
> Comparing two stops instead of their roots. Joining a stop to another stop and not their roots. Forgetting to add the sizes after a join. Counting a road inside a group as a merge. Treating a self-road (a stop with itself) as an error: it joins nothing, and it is a handy way to ask about one stop.

## 8 · Choosing the tool

| Question | Tool | The one thing to remember |
|---|---|---|
| Is there a loop in the arrows | three states | A road to a finished job is not a loop |
| An order that respects every arrow | counts and a queue | A job is placed when its count reaches zero |
| The smallest such order | counts and a heap | A queue is not the smallest |
| Can every course be taken | the number placed | The pair runs from `first` to `course` |
| Copy a graph | a map from original to copy | The copy goes into the map first |
| Fastest times, unequal roads | heap of (time, stop) | No negative minutes; skip older pairs |
| Fewest flips | costs 0 and 1 | Both directions of every road |
| Groups that grow | roots, size, halving | Compare roots |

> [!model] A queue at a ticket counter, a priority line, a family tree
> Kahn's algorithm is a counter: the next job is the one with nobody left in front. Dijkstra's algorithm is a priority line: the person who has been waiting least in terms of travel time gets served. Union-find is a family tree turned upside down: ask anyone who their eldest ancestor is and compare ancestors, never the people.

## Key terms

- **Cycle** — a walk along the arrows that returns to its starting vertex.
- **DAG** — a directed graph with no cycle.
- **Topological order** — a list of the vertices in which every arrow points forward.
- **In-degree** — the number of arrows arriving at a vertex.
- **Kahn's algorithm** — place a vertex when its in-degree among the unplaced reaches zero.
- **Relaxation** — improving a stop's time because a road gives a shorter way.
- **Stale pair** — an older, longer heap entry for a stop that has since improved.
- **Root** — the stop that names a group in union-find.
- **Union by size** — hanging the smaller group under the larger.
- **Path halving** — pointing a stop at its grandparent while walking up.

## Interview questions

### Why is "I have seen this node" not enough to find a cycle in a directed graph? {basic}

Two different paths can reach the same node, and that is not a loop. A loop needs a road back to a node that is still on the current path. The search keeps three states and calls it a cycle only when a road reaches a node that is on the path.

### How does Kahn's algorithm tell you there is a cycle? {basic}

It places fewer nodes than the graph has. Every node outside every cycle and not waiting for one eventually has its count reach zero, so the nodes never placed are on a cycle or wait for one.

### What is the cost of the topological order with a heap, and why? {basic}

O(E + V log V). Each arrow is read once. Each node enters the heap once, when its count reaches zero, and leaves it once, and each of those costs O(log V).

### How do you get the lexicographically smallest topological order? {tricky}

Keep the free nodes in a min-heap and always take the smallest. A queue gives a valid order but serves the oldest free node, which is not always the smallest. The greedy choice is right because the smallest free node can be placed first at no cost, and placing a node never blocks another free node.

### Can a DFS finishing order be used for the smallest order? {tricky}

No. Reversed finishing order gives a valid order, but which one depends on the order in which the search starts and explores. It is not designed to be the smallest.

### Why does Dijkstra's algorithm fail with a negative road, and what do you use instead? {tricky}

The argument that the closest unfinished stop is final assumes that the rest of any other route adds minutes that are not negative. A negative road can make a longer route shorter after a stop was finalised. Trying every road repeatedly (Bellman-Ford) handles negative roads, at the price of repeated passes.

### In the heap version, why skip a pair that comes out with a time larger than the stop's time? {tricky}

Each improvement pushes a new pair and leaves the old one in the heap. When an old pair comes out, the stop has already been finished with a better time, so using it would only repeat work or, worse, relax roads with a larger time. The pair that set the time is equal to it and is used, so the test is "greater than".

### A delivery map gives some one-way roads that can be turned around at a cost. How do you find the cheapest set of turns? {scenario}

Give each road two edges: along it at cost 0, and against it at cost 1. The cheapest journey from the start to the destination uses exactly the roads it drives against, so its cost is the fewest turns. With costs 0 and 1 a double-ended queue can replace the heap.

### A build tool must run jobs in dependency order and report a cycle readably. What do you do? {scenario}

Count what each job waits for, place free jobs from a queue or heap, and compare the number placed with the number of jobs. When it is smaller, report the jobs not placed, or run the three-state search on them to print one actual cycle for the user.

### Roads of a network arrive one at a time and after each you must answer "are these two stops connected?". Which structure, and what does it cost? {scenario}

Union-find with the size rule and path halving. Each road is one union, each question is two finds, and the average cost per operation is nearly constant. The count of groups is one less each time a union joins two roots.

> [!say] The sentence for an interviewer
> "A directed graph can be ordered exactly when it has no cycle. I count what each node waits for and place a node when its count reaches zero. If I cannot place everything, there is a cycle. For the shortest time with unequal positive roads I use a heap, because the closest unfinished stop is final. For groups that grow I use union-find with a root per group."

> [!cheat]
> - A loop in a directed graph is a road into a node that is on the current path. Seen before is not enough.
> - Count what each node waits for. Zero means free. Placed fewer than n means a cycle.
> - A queue gives a valid order. A heap gives the smallest. Reversed DFS finishing gives a valid order.
> - A course pair runs from the first course to the dependent one.
> - Clone: put the copy in the map before visiting the neighbours.
> - BFS counts roads. Unequal roads need a heap, non-negative minutes, and the test "greater than" to skip old pairs.
> - Fewest flips: cost 0 along a road, cost 1 against it, shortest path.
> - Union-find: compare roots, hang the smaller under the larger, halve the path.
