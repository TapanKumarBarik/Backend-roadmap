# Day 84. Build with scripts/dev/code-problem-builder.py.
MODULE = 'sde-program/07-advanced-dsa-4/09-graphs-3/README.md'
PROBLEMS = [
    P(
        slug='cycle-in-directed-graph',
        title='Cycle in Directed Graph',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='beginner',
        description='Detect a cycle in a directed graph.',
        statement=r'''Write `has_cycle(n, edges)`. There are n jobs labelled 1 through n. Each pair `[u, v]` says that job u must finish before job v can start. Return `True` if some job has to wait, directly or through other jobs, for itself. Otherwise return `False`.

- A pair `[u, u]` is a loop of length one.
- Pairs may repeat and come in any order, and some jobs may appear in no pair.
- n and the number of pairs are at most 100000. A chain of that length is a valid input, so a search that calls itself once per job can run out of stack.

**Examples**

```python
has_cycle(3, [[1,2],[2,3]])           # False
has_cycle(3, [[1,2],[2,3],[3,1]])     # True
has_cycle(4, [[1,2],[1,3],[2,4],[3,4]])  # False
```''',
        starter=r'''def has_cycle(n, edges):
    """True if some job must finish before itself."""
    ...''',
        tests=r'''assert has_cycle(3, [[1,2],[2,3]]) == False
assert has_cycle(3, [[1,2],[2,3],[3,1]]) == True
assert has_cycle(4, [[1,2],[1,3],[2,4],[3,4]]) == False
assert has_cycle(1, []) == False
assert has_cycle(1, [[1,1]]) == True
assert has_cycle(5, [[1,2],[3,3]]) == True
assert has_cycle(5, [[2,1],[3,2],[4,3],[5,4]]) == False
assert has_cycle(2, [[1,2],[2,1]]) == True
assert has_cycle(2, [[1,2],[1,2],[1,2]]) == False
assert has_cycle(6, [[1,2],[3,4],[4,5],[5,3]]) == True
assert has_cycle(6, [[6,5],[5,4],[4,6]]) == True
assert has_cycle(7, [[1,2],[1,3],[2,4],[3,4],[4,5],[4,6],[5,7],[6,7]]) == False
assert has_cycle(7, [[1,2],[1,3],[2,4],[3,4],[4,5],[4,6],[5,7],[6,7],[7,4]]) == True
assert has_cycle(4, []) == False
def lcg(seed):
    state = seed
    while True:
        state = (state * 7919 + 13) % 1000003
        yield state
def cycle_slow(n, edges):
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append(v)
    for s in range(1, n + 1):
        seen, stack = set(), [s]
        while stack:
            u = stack.pop()
            for v in out[u]:
                if v == s:
                    return True
                if v not in seen:
                    seen.add(v)
                    stack.append(v)
    return False
def random_maps():
    rnd = lcg(7)
    for _ in range(120):
        n = 1 + next(rnd) % 7
        edges = [[1 + next(rnd) % n, 1 + next(rnd) % n] for _ in range(next(rnd) % 10)]
        yield n, edges
assert all(has_cycle(n, e) == cycle_slow(n, e) for n, e in random_maps())
assert sum(cycle_slow(n, e) for n, e in random_maps()) > 40
assert has_cycle(30000, [[i, i + 1] for i in range(1, 30000)]) == False
assert has_cycle(30000, [[i, i % 30000 + 1] for i in range(1, 30001)]) == True
assert has_cycle(30000, [[i + 1, i] for i in range(1, 30000)] + [[1, 30000]]) == True
assert has_cycle(30000, [[i, i + 1] for i in range(1, 29999)] + [[1, 30000]]) == False''',
        solution=r'''def has_cycle(n, edges):
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append(v)
    # 0 = not met, 1 = on the path being walked, 2 = finished
    state = [0] * (n + 1)
    for s in range(1, n + 1):
        if state[s]:
            continue
        state[s] = 1
        frames = [(s, 0)]
        while frames:
            u, j = frames[-1]
            if j == len(out[u]):
                state[u] = 2
                frames.pop()
                continue
            frames[-1] = (u, j + 1)
            v = out[u][j]
            if state[v] == 1:
                return True
            if state[v] == 0:
                state[v] = 1
                frames.append((v, 0))
    return False''',
        hints=[
            'Two different paths can reach the same job without any path leading back. What is different about a job you reach again *while you are still exploring it*?',
            'Give each job three states: not met, on the path you are walking, finished. A road into a job that is on the path closes a loop.',
            'Walk with your own stack of (job, next road) pairs so a chain of 100000 jobs does not need 100000 nested calls, and do not forget a road from a job to itself.',
        ],
        explanation=r'''Group the roads by their first job. Walk depth first from every job that has not been met, and give each job one of three states: not met (0), on the path being walked (1), finished (2). When the walk reaches a job in state 1, that job is waiting for the job that is exploring it, so the roads form a loop. A job in state 2 was explored completely and found no way back to the path, so reaching it again by another road is harmless: this is why "I have seen this job" is not enough, since the diamond 1 to 2 to 4 and 1 to 3 to 4 reaches job 4 twice and has no loop. A road from a job to itself reaches a job in state 1, so it needs no special case.

The walk keeps its own stack of (job, index of the next road) pairs, advancing the index before it descends, so a chain of 100000 jobs needs no recursion. Every road is read once: O(n + m) time and O(n + m) space.

Another route to the same answer: place the jobs that wait for nothing, over and over (Kahn's algorithm); a loop is there exactly when some jobs can never be placed.''',
    ),
    P(
        slug='topological-sort',
        title='Topological Sort',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        description='Return the lexicographically smallest topological order of a DAG.',
        statement=r'''Write `smallest_order(n, edges)`. There are n tasks labelled 1 through n. Each pair `[u, v]` says that task u must come before task v. The pairs contain **no loop**. Return a list of all n tasks in which every pair has u earlier than v. If several lists work, return the **smallest** one: compare lists from the first position, so the first task should be as small as possible, then the second, and so on.

- Pairs may repeat, and some tasks may appear in no pair.
- n and the number of pairs are at most 100000.

**Examples**

```python
smallest_order(3, [[3,1]])        # [2, 3, 1]
smallest_order(3, [[1,3],[2,3]])  # [1, 2, 3]
smallest_order(3, [])             # [1, 2, 3]
```''',
        starter=r'''def smallest_order(n, edges):
    """The smallest list of 1..n with u before v for every [u, v]."""
    ...''',
        tests=r'''assert smallest_order(3, [[3,1]]) == [2, 3, 1]
assert smallest_order(4, [[1,4],[2,4],[3,4]]) == [1, 2, 3, 4]
assert smallest_order(3, []) == [1, 2, 3]
assert smallest_order(3, [[1,3],[2,3]]) == [1, 2, 3]
assert smallest_order(1, []) == [1]
assert smallest_order(6, [[2,1],[3,5],[5,1],[3,4],[6,4]]) == [2, 3, 5, 1, 6, 4]
assert smallest_order(6, [[1,2],[5,3],[1,5],[4,3],[4,6]]) == [1, 2, 4, 5, 3, 6]
assert smallest_order(4, [[4,3],[3,2],[2,1]]) == [4, 3, 2, 1]
assert smallest_order(5, [[2,1],[2,1],[3,1],[3,1]]) == [2, 3, 1, 4, 5]
assert smallest_order(5, [[5,1],[1,2],[2,3],[3,4]]) == [5, 1, 2, 3, 4]
assert smallest_order(6, [[3,1],[4,2],[5,6]]) == [3, 1, 4, 2, 5, 6]
assert smallest_order(4, [[1,2],[1,2],[3,2]]) == [1, 3, 2, 4]
def lcg(seed):
    state = seed
    while True:
        state = (state * 7919 + 13) % 1000003
        yield state
def order_slow(n, edges):
    placed, order = set(), []
    for _ in range(n):
        blocked = {v for u, v in edges if u not in placed}
        free = [v for v in range(1, n + 1) if v not in placed and v not in blocked]
        placed.add(free[0])
        order.append(free[0])
    return order
def random_dags():
    rnd = lcg(11)
    for _ in range(120):
        n = 1 + next(rnd) % 8
        labels = list(range(1, n + 1))
        for i in range(n - 1, 0, -1):
            j = next(rnd) % (i + 1)
            labels[i], labels[j] = labels[j], labels[i]
        edges = []
        for _ in range(next(rnd) % 12 if n > 1 else 0):
            a = next(rnd) % (n - 1)
            b = a + 1 + next(rnd) % (n - 1 - a)
            edges.append([labels[a], labels[b]])
        yield n, edges
assert all(smallest_order(n, e) == order_slow(n, e) for n, e in random_dags())
assert smallest_order(30000, [[i + 1, i] for i in range(1, 30000)]) == list(range(30000, 0, -1))
assert smallest_order(30000, [[i, i + 1] for i in range(1, 30000)]) == list(range(1, 30001))
assert smallest_order(30000, [[30000, i] for i in range(1, 30000)]) == [30000] + list(range(1, 30000))
assert smallest_order(30000, [[i, 30000] for i in range(1, 30000)]) == list(range(1, 30001))''',
        solution=r'''import heapq


def smallest_order(n, edges):
    out = [[] for _ in range(n + 1)]
    waiting = [0] * (n + 1)
    for u, v in edges:
        out[u].append(v)
        waiting[v] += 1
    # tasks with nothing in front of them are free now
    ready = [v for v in range(1, n + 1) if waiting[v] == 0]
    heapq.heapify(ready)
    order = []
    while ready:
        u = heapq.heappop(ready)
        order.append(u)
        for v in out[u]:
            waiting[v] -= 1
            if waiting[v] == 0:
                heapq.heappush(ready, v)
    return order''',
        hints=[
            'Which tasks can go first? Which tasks become possible when one is done?',
            'For every task keep the number of roads still waiting to arrive. A task is free when that number is zero, and finishing a task lowers the number of every task it points to.',
            'A queue of free tasks gives *a* valid order. To get the smallest one, always take the smallest free task: what structure hands you that?',
        ],
        explanation=r'''**The idea.** A task can be placed once every task in front of it has been placed. Keep, for each task, the number of roads arriving from tasks that are not placed yet: the task is **free** when that number is zero. Placing a task lowers the number of each task it points to by one, and a task whose number reaches zero becomes free. Repeat until nothing is free. Because the roads have no loop, every task is placed eventually.

**The smallest order.** Whenever several tasks are free, the smallest list takes the smallest free one: any larger one would make the list bigger at this position, and the smallest free task stays free later, so taking it first costs nothing. A min-heap of the free tasks hands that task back each time. A plain queue would give a valid order that is not the smallest (the oldest free task is served first, not the smallest).

**Duplicates.** A pair that appears twice adds two to the count and is read twice when its first task is placed, so it cancels out.

**Complexity.** Every road is read once and every task enters and leaves the heap once: O(E + V log V) time, O(V + E) space.''',
    ),
    P(
        slug='possibility-of-finishing',
        title='Possibility of Finishing',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        description='Given course prerequisites, check whether all courses can be finished (detect a cycle).',
        statement=r'''Write `can_finish(n, prerequisites)`. A student must take n courses, numbered 1 through n, one at a time. Each pair `[course, first]` in `prerequisites` says that `first` has to be taken before `course`. Return `True` if the student can take all n courses, otherwise `False`.

- A course may list itself as a prerequisite. That can never be satisfied.
- Pairs may repeat and come in any order. Some courses may appear in no pair.
- n and the number of pairs are at most 100000.

In the examples, `[2,1]` means course 1 comes first, and `[2,1],[1,2]` means each needs the other.

**Examples**

```python
can_finish(2, [[2,1]])         # True
can_finish(2, [[2,1],[1,2]])   # False
can_finish(3, [])              # True
```''',
        starter=r'''def can_finish(n, prerequisites):
    """True if all courses 1..n can be taken."""
    ...''',
        tests=r'''assert can_finish(2, [[2, 1]]) == True
assert can_finish(2, [[2, 1], [1, 2]]) == False
assert can_finish(3, []) == True
assert can_finish(1, []) == True
assert can_finish(1, [[1, 1]]) == False
assert can_finish(6, [[1,2],[5,3],[1,5],[4,3],[4,6]]) == True
assert can_finish(6, [[1,2],[5,3],[1,5],[4,3],[4,6],[3,1]]) == False
assert can_finish(4, [[2,1],[2,1],[3,2],[4,3]]) == True
assert can_finish(4, [[2,1],[3,2],[4,3],[1,4]]) == False
assert can_finish(5, [[1,2],[1,3],[2,4],[3,4],[4,5]]) == True
assert can_finish(5, [[1,2],[1,3],[2,4],[3,4],[4,5],[5,2]]) == False
assert can_finish(6, [[2,1],[4,3],[5,4],[6,5],[4,6]]) == False
assert can_finish(3, [[2,3]]) == True
def lcg(seed):
    state = seed
    while True:
        state = (state * 7919 + 13) % 1000003
        yield state
def finish_slow(n, pairs):
    from itertools import permutations
    for order in permutations(range(1, n + 1)):
        where = {c: i for i, c in enumerate(order)}
        if all(where[first] < where[course] for course, first in pairs):
            return True
    return False
def random_lists():
    rnd = lcg(7)
    for _ in range(120):
        n = 1 + next(rnd) % 5
        yield n, [[1 + next(rnd) % n, 1 + next(rnd) % n] for _ in range(next(rnd) % 8)]
assert all(can_finish(n, p) == finish_slow(n, p) for n, p in random_lists())
assert 15 < sum(finish_slow(n, p) for n, p in random_lists()) < 100
assert can_finish(30000, [[i + 1, i] for i in range(1, 30000)]) == True
assert can_finish(30000, [[i, i + 1] for i in range(1, 30000)]) == True
assert can_finish(30000, [[i + 1, i] for i in range(1, 30000)] + [[1, 30000]]) == False
assert can_finish(30000, [[1, i] for i in range(2, 30001)]) == True
assert can_finish(30000, [[1, i] for i in range(2, 30001)] + [[30000, 1]]) == False''',
        solution=r'''from collections import deque


def can_finish(n, prerequisites):
    out = [[] for _ in range(n + 1)]
    waiting = [0] * (n + 1)
    for course, first in prerequisites:
        out[first].append(course)
        waiting[course] += 1
    # a course with no unfinished prerequisite can be taken now
    ready = deque(c for c in range(1, n + 1) if waiting[c] == 0)
    taken = 0
    while ready:
        c = ready.popleft()
        taken += 1
        for d in out[c]:
            waiting[d] -= 1
            if waiting[d] == 0:
                ready.append(d)
    return taken == n''',
        hints=[
            'Read each pair as a one-way road. Which direction does it run?',
            'A course that has no unfinished prerequisite can be taken now. Taking it may free other courses.',
            'Count how many courses you manage to take this way. If it is fewer than n, which courses are left?',
        ],
        explanation=r'''**The idea.** Read `[course, first]` as a road from `first` to `course`. The student can take every course exactly when there is an order of the courses in which each road points forward, and such an order exists exactly when the roads contain no loop. So this is loop detection in a directed graph, and Kahn's algorithm answers it.

**The procedure.** For each course count its unfinished prerequisites (a repeated pair counts twice, and is read twice later). Put the courses with a count of zero in a queue. Take a course from the queue, count it, and lower the count of every course that needs it by one; a course whose count reaches zero joins the queue. At the end, if `taken` equals n every course was taken. If not, the courses never taken are on a loop or wait for a loop: each of them still has an unfinished prerequisite that itself can never be taken.

**Mistakes.** Reading the pair the wrong way round changes the order the courses are taken in but not whether a loop exists, so the answer survives; forgetting that `[c, c]` is a loop does not (its count never reaches zero, which the counting already handles). A recursive search over a chain of 100000 courses can overflow the stack.

**Complexity.** Every pair is read once and every course is queued at most once: O(n + p) time and space for p pairs.''',
    ),
    P(
        slug='dijkstra',
        title='Dijkstra',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        description='Find the shortest distance from a source to every node in a weighted graph.',
        statement=r'''Write `dijkstra(n, roads, source)`. There are n stops labelled 1 through n. Each road `[u, v, minutes]` is **one-way**: it lets you drive from u to v in `minutes` minutes. Return a list of n numbers: the element at index `i` is the fewest minutes needed to drive from `source` to stop `i + 1`, or `-1` if that stop cannot be reached. The source itself takes 0.

- `minutes` is an integer from 0 to 1000000000 (zero is allowed).
- Roads may repeat, may join a stop to itself, and come in any order.
- n is at most 100000 and there are at most 200000 roads.

**Examples**

```python
dijkstra(3, [[1,2,4],[2,3,1]], 1)
# [0, 4, 5]
dijkstra(3, [[1,2,1],[2,3,1],[1,3,3]], 1)
# [0, 1, 2]: the direct road is slower
dijkstra(3, [[2,3,1]], 1)
# [0, -1, -1]
```''',
        starter=r'''def dijkstra(n, roads, source):
    """Fewest minutes from source to each stop 1..n (-1 if none)."""
    ...''',
        tests=r'''assert dijkstra(3, [[1,2,4],[2,3,1]], 1) == [0, 4, 5]
assert dijkstra(3, [[1,2,4],[1,3,9],[2,3,1]], 1) == [0, 4, 5]
assert dijkstra(3, [[2,3,1]], 1) == [0, -1, -1]
assert dijkstra(3, [[1,2,1],[2,3,1],[1,3,3]], 1) == [0, 1, 2]
assert dijkstra(1, [], 1) == [0]
assert dijkstra(6, [[1,2,4],[1,3,1],[3,2,2],[2,4,1],[3,4,5],[4,5,3],[6,5,1]], 1) == [0, 3, 1, 4, 7, -1]
assert dijkstra(6, [[1,2,4],[1,3,1],[3,2,2],[2,4,1],[3,4,5],[4,5,3],[6,5,1]], 6) == [-1, -1, -1, -1, 1, 0]
assert dijkstra(4, [[1,2,0],[2,3,0],[3,4,0]], 1) == [0, 0, 0, 0]
assert dijkstra(3, [[1,1,5],[1,2,3],[2,2,1],[2,3,2]], 1) == [0, 3, 5]
assert dijkstra(3, [[1,2,5],[1,2,3],[1,2,7]], 1) == [0, 3, -1]
assert dijkstra(3, [[2,1,1],[3,2,1]], 3) == [2, 1, 0]
assert dijkstra(3, [[2,1,1],[3,2,1]], 1) == [0, -1, -1]
assert dijkstra(2, [[1,2,1000000000]], 1) == [0, 1000000000]
assert dijkstra(4, [[1,2,1000000000],[2,3,1000000000],[3,4,1000000000]], 1) == [0, 1000000000, 2000000000, 3000000000]
assert dijkstra(5, [[1,2,10],[1,3,1],[3,4,1],[4,2,1],[2,5,1]], 1) == [0, 3, 1, 2, 4]
def lcg(seed):
    state = seed
    while True:
        state = (state * 7919 + 13) % 1000003
        yield state
def relax_all(n, roads, source):
    inf = float("inf")
    dist = [inf] * (n + 1)
    dist[source] = 0
    changed = True
    while changed:
        changed = False
        for u, v, w in roads:
            if dist[u] + w < dist[v]:
                dist[v] = dist[u] + w
                changed = True
    return [-1 if d == inf else d for d in dist[1:]]
def random_maps():
    rnd = lcg(7)
    for _ in range(120):
        n = 1 + next(rnd) % 7
        roads = [[1 + next(rnd) % n, 1 + next(rnd) % n, next(rnd) % 10] for _ in range(next(rnd) % 15)]
        yield n, roads, 1 + next(rnd) % n
assert all(dijkstra(n, r, s) == relax_all(n, r, s) for n, r, s in random_maps())
ladder = [[i, i + 1, 1] for i in range(1, 8000)] + [[i, i + 2, 3] for i in range(1, 7999)]
assert dijkstra(8000, ladder, 1)[-1] == 7999
assert dijkstra(8000, ladder, 1)[:5] == [0, 1, 2, 3, 4]
assert dijkstra(8000, list(reversed(ladder)), 8000)[0] == -1
wide = [[1, i, i % 7] for i in range(2, 30001)] + [[i, 30000, 3] for i in range(2, 30000)]
assert dijkstra(30000, wide, 1)[-1] == 3''',
        solution=r'''import heapq


def dijkstra(n, roads, source):
    out = [[] for _ in range(n + 1)]
    for u, v, w in roads:
        out[u].append((v, w))
    INF = float("inf")
    dist = [INF] * (n + 1)
    dist[source] = 0
    # (distance, stop) pairs: the smallest distance comes out first
    heap = [(0, source)]
    while heap:
        d, u = heapq.heappop(heap)
        if d > dist[u]:
            continue
        for v, w in out[u]:
            if d + w < dist[v]:
                dist[v] = d + w
                heapq.heappush(heap, (dist[v], v))
    return [-1 if d == INF else d for d in dist[1:]]''',
        hints=[
            'A search that marks a stop the first time it finds it (BFS) is wrong here. Why? Find a map where the first road found is not the cheapest.',
            'Among the stops whose time is not final yet, the one with the smallest current time cannot be improved: any other route to it passes through a stop that is at least as far away. Take that stop and update the stops its roads lead to.',
            'Finding the smallest of a changing set is what a heap does. Push (time, stop) whenever a stop gets a better time, and skip a pair that comes out with a time larger than the stop has now.',
        ],
        explanation=r'''**Why not BFS.** BFS marks a stop the first time it finds it, which is right when each road costs the same, because the first road found is also the cheapest. With different minutes the first road found can be the slower one, and the stop is never looked at again.

**The idea.** Keep for every stop the best time found so far (infinity at the start, 0 at the source). Among the stops that are not final, take the one with the smallest time. Nothing can make it smaller: any other route to it passes through some other unfinished stop that is already at least as far, and then adds minutes that are not negative. So its time is final, and each of its roads is tried once: if `time[u] + minutes` beats the time of the stop at the other end, update it.

**The heap.** Finding the closest unfinished stop by scanning costs n looks per round, which is too slow for 100000 stops. A heap of (time, stop) pairs hands it back in O(log n). A stop can be pushed several times, once for each improvement; the old pairs stay in the heap and are skipped when they come out with a time larger than the stop's current one. The test is `d > dist[u]`: the pair that set the time has `d == dist[u]` and must be used.

**Negative minutes.** The argument needs minutes that are not negative: zero is fine, but a negative road can make a stop that was already taken better. The statement promises non-negative minutes.

**Complexity.** At most one push for each road plus the first: O((n + m) log n) time, O(n + m) space.''',
    ),
    P(
        slug='reversing-edges',
        title='Reversing Edges',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        description='Find the minimum number of edges to reverse to create a path from node 1 to node A (0-1 BFS).',
        statement=r'''Write `min_reversals(n, edges)`. There are n stops labelled 1 through n and one-way roads: each pair `[u, v]` lets you drive from u to v. You may **flip** any set of roads, so that a flipped `[u, v]` lets you drive from v to u instead. Return the fewest roads you must flip so that stop n can be reached from stop 1, or `-1` if no set of flips is enough.

- Stop 1 is the start and stop n is the destination. If n is 1 the answer is 0.
- Roads may repeat, may join a stop to itself, and come in any order.
- n and the number of roads are at most 100000.

**Examples**

```python
min_reversals(3, [[1,2],[2,3]])   # 0
min_reversals(3, [[2,1],[2,3]])   # 1
min_reversals(3, [[1,2]])         # -1
```''',
        starter=r'''def min_reversals(n, edges):
    """Fewest roads to flip for a route from stop 1 to stop n."""
    ...''',
        tests=r'''assert min_reversals(3, [[1,2],[2,3]]) == 0
assert min_reversals(3, [[2,1],[2,3]]) == 1
assert min_reversals(3, [[1,2]]) == -1
assert min_reversals(1, []) == 0
assert min_reversals(1, [[1,1]]) == 0
assert min_reversals(2, []) == -1
assert min_reversals(2, [[2,1]]) == 1
assert min_reversals(5, [[1,2],[3,2],[3,4],[5,4]]) == 2
assert min_reversals(4, [[2,1],[2,3],[4,3]]) == 2
assert min_reversals(6, [[i + 1, i] for i in range(1, 6)]) == 5
assert min_reversals(4, [[1,2],[2,4],[1,3],[4,3]]) == 0
assert min_reversals(4, [[1,3],[3,4],[2,1],[2,4]]) == 0
assert min_reversals(4, [[1,2],[1,2],[2,1],[3,4]]) == -1
assert min_reversals(5, [[1,5],[2,1],[3,2]]) == 0
assert min_reversals(5, [[5,1],[1,2],[2,3]]) == 1
assert min_reversals(5, [[1,2],[2,3],[3,4],[4,5],[5,4],[3,3]]) == 0
assert min_reversals(7, [[1,2],[3,2],[3,4],[5,4],[5,6],[7,6]]) == 3
assert min_reversals(3, [[2,2],[1,2],[3,2]]) == 1
def lcg(seed):
    state = seed
    while True:
        state = (state * 7919 + 13) % 1000003
        yield state
def reversals_slow(n, edges):
    best = -1
    for mask in range(1 << len(edges)):
        out = [[] for _ in range(n + 1)]
        for i, (u, v) in enumerate(edges):
            if mask >> i & 1:
                u, v = v, u
            out[u].append(v)
        seen, stack = {1}, [1]
        while stack:
            for v in out[stack.pop()]:
                if v not in seen:
                    seen.add(v)
                    stack.append(v)
        size = bin(mask).count("1")
        if n in seen and (best == -1 or size < best):
            best = size
    return best
def random_maps():
    rnd = lcg(7)
    for _ in range(120):
        n = 1 + next(rnd) % 6
        yield n, [[1 + next(rnd) % n, 1 + next(rnd) % n] for _ in range(next(rnd) % 8)]
assert all(min_reversals(n, e) == reversals_slow(n, e) for n, e in random_maps())
assert sum(reversals_slow(n, e) > 0 for n, e in random_maps()) > 10
assert min_reversals(30000, [[i + 1, i] for i in range(1, 30000)]) == 29999
assert min_reversals(30000, [[i, i + 1] for i in range(1, 30000)]) == 0
assert min_reversals(30000, [[i + 1, i] if i % 2 else [i, i + 1] for i in range(1, 30000)]) == 15000
assert min_reversals(30000, [[i, 1] for i in range(2, 30001)]) == 1''',
        solution=r'''import heapq


def min_reversals(n, edges):
    out = [[] for _ in range(n + 1)]
    for u, v in edges:
        out[u].append((v, 0))     # along the road: free
        out[v].append((u, 1))     # against the road: flip it, cost 1
    INF = float("inf")
    dist = [INF] * (n + 1)
    dist[1] = 0
    heap = [(0, 1)]
    while heap:
        d, u = heapq.heappop(heap)
        if d > dist[u]:
            continue
        for v, w in out[u]:
            if d + w < dist[v]:
                dist[v] = d + w
                heapq.heappush(heap, (dist[v], v))
    return -1 if dist[n] == INF else dist[n]''',
        hints=[
            'Driving along a road is free. What does it cost to drive against one?',
            'Give every road two edges: u to v with cost 0, and v to u with cost 1 (the road is flipped). A route that drives against k roads needs exactly those k flips.',
            'Now it is a shortest-path problem with costs 0 and 1. Run a heap-based shortest path from stop 1 and read the distance to stop n; it can stay infinite.',
        ],
        explanation=r'''**The idea.** Driving **along** a road costs nothing. Driving **against** a road is possible if you flip it, and costs one flip. A route from 1 to n that drives against k roads needs exactly those k roads flipped (a shortest route never uses the same road twice, so no road is flipped for nothing and none is needed twice). So the fewest flips is the cheapest journey in a graph where every road `[u, v]` appears twice: as `u to v` with cost 0 and as `v to u` with cost 1.

**The search.** Run Dijkstra's algorithm with a heap from stop 1 on that graph; the costs are not negative. The answer is the distance to stop n, or -1 if it is still infinite, which happens only when 1 and n are in different groups even if every road may be flipped.

**Why not BFS.** The costs are 0 and 1, not all 1. A plain BFS counts roads, so a long route along the roads would look worse than a short route that needs flips. (A deque can replace the heap, because the costs are only 0 and 1: 0-1 BFS, with the zero-cost edges pushed to the front.)

**Complexity.** 2m edges: O((n + m) log n) time, O(n + m) space.''',
    ),
]
