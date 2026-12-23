# Day 86. Build with scripts/dev/code-problem-builder.py.
MODULE = 'sde-program/07-advanced-dsa-4/11-graphs-5/README.md'
PROBLEMS = [
    P(
        slug='floyd-warshall-algorithm',
        title='Floyd Warshall Algorithm',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        description='Build the table of shortest distances between every pair of cities in a weighted directed graph.',
        statement=r'''Write `all_pairs(n, roads)`. There are n cities labelled 1 through n. Each road [u, v, w] is a one-way road from u to v that costs w, and 1 ≤ w ≤ 10000. Return an n by n list of lists: row i - 1 and column j - 1 hold the cost of the cheapest route from city i to city j. The entry is 0 on the diagonal and -1 when there is no route. Several roads may join the same pair (use the cheapest), and a road may start and end in the same city (it never helps). n is at most 100.

**Examples**

```python
all_pairs(3, [[1,2,4],[2,3,1]])
# [[0,4,5],[-1,0,1],[-1,-1,0]]
all_pairs(2, [[1,2,5],[1,2,3]])
# [[0,3],[-1,0]]
```''',
        starter=r'''def all_pairs(n, roads):
    ...''',
        tests=r'''assert all_pairs(3, [[1,2,4],[2,3,1]]) == [[0,4,5],[-1,0,1],[-1,-1,0]]
assert all_pairs(2, [[1,2,5],[1,2,3]]) == [[0,3],[-1,0]]
assert all_pairs(1, []) == [[0]]
assert all_pairs(3, []) == [[0,-1,-1],[-1,0,-1],[-1,-1,0]]
assert all_pairs(2, [[1,1,2],[2,2,1]]) == [[0,-1],[-1,0]]
assert all_pairs(3, [[1,2,1],[2,3,1],[3,1,1]]) == [[0,1,2],[2,0,1],[1,2,0]]
assert all_pairs(4, [[1,2,10],[1,3,3],[3,2,3],[2,4,1],[3,4,8]]) == [[0,6,3,7],[-1,0,-1,1],[-1,3,0,4],[-1,-1,-1,0]]
assert all_pairs(4, [[4,3,1],[3,2,1],[2,1,1]]) == [[0,-1,-1,-1],[1,0,-1,-1],[2,1,0,-1],[3,2,1,0]]
assert all_pairs(3, [[1,3,1],[3,2,1]]) == [[0,2,1],[-1,0,-1],[-1,1,0]]
assert all_pairs(3, [[2,1,1],[1,3,1]]) == [[0,-1,1],[1,0,2],[-1,-1,0]]
assert all_pairs(4, [[4,2,3],[3,1,6],[3,1,6],[1,3,6],[3,4,6]]) == [[0,15,6,12],[-1,0,-1,-1],[6,9,0,6],[-1,3,-1,0]]
n = 100
chain = [[i, i + 1, 1] for i in range(1, n)]
assert all_pairs(n, chain) == [[j - i if j >= i else -1 for j in range(n)] for i in range(n)]''',
        solution=r'''def all_pairs(n, roads):
    INF = float('inf')
    d = [[INF] * n for _ in range(n)]
    for i in range(n):
        d[i][i] = 0
    for u, v, w in roads:
        if w < d[u-1][v-1]:
            d[u-1][v-1] = w
    for k in range(n):
        for i in range(n):
            for j in range(n):
                if d[i][k] + d[k][j] < d[i][j]:
                    d[i][j] = d[i][k] + d[k][j]
    return [[-1 if x == INF else x for x in row] for row in d]''',
        hints=['Start from a table: 0 on the diagonal, the cheapest road for each joined pair, and "infinity" everywhere else.', 'Allow one more city as a stopover each round: the best route from i to j either avoids city k or goes i to k and then k to j.', 'The stopover city k is the outermost loop. Put it innermost and some routes are never found.'],
        explanation='Let d[i][j] be the cheapest route that uses only the first k cities as stopovers. Adding city k+1 as a stopover can only help in one way: go to it, then leave it, so the new value is the smaller of the old d[i][j] and d[i][k+1] + d[k+1][j]. Repeat for k = 1 to n, with k as the outermost loop: all i and j for one k before the next k. After the last round every stopover is allowed, so the table holds the true distances. Time O(n^3), space O(n^2). Unreachable pairs keep infinity and are printed as -1. Keeping the cheapest of several roads between a pair, and ignoring self-loops (the diagonal stays 0), are the two details that decide the small tests.',
    ),
    P(
        slug='sheldon-and-pair-of-cities',
        title='Sheldon and Pair of Cities',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        description='Answer many shortest-distance questions between pairs of cities on an undirected weighted map.',
        statement=r'''Write `city_distances(n, roads, queries)`. There are n cities labelled 1 through n. Each road [u, v, w] joins u and v in both directions at cost w, with 1 ≤ w ≤ 10000. Each query [a, b] asks for the cost of the cheapest route between cities a and b. Return the answers in the order of the queries; the answer is 0 when a equals b and -1 when no route exists. Several roads may join the same pair. n is at most 100 and there are at most 100000 queries.

**Examples**

```python
city_distances(4, [[1,2,4],[2,3,3],[3,4,2]],
               [[1,4],[2,2]])   # [9, 0]
city_distances(3, [[1,2,5]], [[1,3],[2,1]])
# [-1, 5]
```''',
        starter=r'''def city_distances(n, roads, queries):
    ...''',
        tests=r'''assert city_distances(4, [[1,2,4],[2,3,3],[3,4,2]], [[1,4],[2,2]]) == [9, 0]
assert city_distances(3, [[1,2,5]], [[1,3],[2,1]]) == [-1, 5]
assert city_distances(4, [[1,2,4],[2,3,3],[3,4,2]], [[1,4],[4,1],[2,2],[1,3]]) == [9,9,0,7]
assert city_distances(1, [], [[1,1]]) == [0]
assert city_distances(3, [[1,2,5]], []) == []
assert city_distances(4, [[1,2,10],[1,2,3],[2,3,1],[1,3,9],[3,4,2]], [[1,4],[3,1],[4,2]]) == [6,4,3]
assert city_distances(3, [[2,2,4]], [[2,2],[1,2]]) == [0,-1]
assert city_distances(5, [[5,1,5],[3,5,5],[4,3,5],[3,2,1],[4,5,5],[3,3,8]], [[1,2],[2,1],[4,1],[1,1]]) == [11,11,10,0]
assert city_distances(4, [[1,3,1],[3,2,1],[2,4,1]], [[1,4],[4,1],[1,2]]) == [3,3,2]
assert city_distances(5, [[1,2,2],[3,4,2]], [[1,2],[1,3],[3,4],[5,5],[5,1]]) == [2,-1,2,0,-1]
n = 100
ring = [[i, i % n + 1, 1] for i in range(1, n + 1)]
asks = [[1 + (i * 7) % n, 1 + (i * 13) % n] for i in range(50000)]
want = [min(abs(a - b), n - abs(a - b)) for a, b in asks]
assert city_distances(n, ring, asks) == want''',
        solution=r'''def city_distances(n, roads, queries):
    INF = float('inf')
    d = [[INF] * n for _ in range(n)]
    for i in range(n):
        d[i][i] = 0
    for u, v, w in roads:
        if w < d[u-1][v-1]:
            d[u-1][v-1] = d[v-1][u-1] = w
    for k in range(n):
        dk = d[k]
        for i in range(n):
            dik = d[i][k]
            if dik == INF:
                continue
            di = d[i]
            for j in range(n):
                if dik + dk[j] < di[j]:
                    di[j] = dik + dk[j]
    return [-1 if d[a-1][b-1] == INF else d[a-1][b-1] for a, b in queries]''',
        hints=['Many questions on one map: build one table of all distances first, then answer each question by reading it.', 'Roads work in both directions, so write each road into two cells, and keep the cheaper one when two roads join the same pair.', 'Let one city at a time act as a stopover (outermost loop) and improve every pair through it.'],
        explanation='Running a search for each query costs a search per question and 100,000 questions are too many. All pairs fit in one n by n table built by Floyd-Warshall: for each stopover k, for every pair (i, j), keep the smaller of d[i][j] and d[i][k] + d[k][j]. That is O(n^3) once, 1,000,000 steps for n = 100, and then every query is a table lookup in O(1). Write each undirected road into both cells, keep the cheapest of parallel roads, leave the diagonal at 0, and print -1 where the table still holds infinity. The stopover loop must be the outermost one.',
    ),
    P(
        slug='shortest-distance-in-a-maze',
        title='Shortest Distance in a Maze',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        description='A ball rolls until it hits a wall; find the shortest distance for it to stop at the destination.',
        statement=r'''Write `shortest_roll(maze, start, destination)`. The maze is a list of equal-length strings; "0" is an open cell and "1" is a wall. A ball at rest can be rolled up, down, left or right. It keeps rolling until the next cell is a wall or the edge of the maze, and only then stops (it may not stop earlier, and it may roll through the destination without stopping). start and destination are [row, column] with 0-based indices, and both are open cells. The distance of a route is the number of cells the ball enters, not counting the start cell. Return the smallest distance for the ball to come to rest on the destination, or -1 if it cannot. If start equals destination the answer is 0. The maze has at most 100 rows and 100 columns.

**Examples**

```python
shortest_roll(["00000"], [0,0], [0,4])  # 4
shortest_roll(["00000"], [0,0], [0,2])  # -1
```''',
        starter=r'''def shortest_roll(maze, start, destination):
    ...''',
        tests=r'''assert shortest_roll(["00000"], [0,0], [0,4]) == 4
assert shortest_roll(["00000"], [0,0], [0,2]) == -1
assert shortest_roll(["001100","000000","000001","001000","000010"], [0,5], [4,3]) == 6
assert shortest_roll(["001100","000000","000001","001000","000010"], [2,2], [2,2]) == 0
assert shortest_roll(["00100"], [0,0], [0,1]) == 1
assert shortest_roll(["00100"], [0,4], [0,3]) == 1
assert shortest_roll(["000000","000100","000010","100000","000000"], [0,0], [4,0]) == 10
assert shortest_roll(["010","101","010"], [1,1], [0,1]) == -1
assert shortest_roll(["0"], [0,0], [0,0]) == 0
assert shortest_roll(["000000","010000","000101","001000","000011"], [1,2], [3,3]) == 9
assert shortest_roll(["001000","000001","010000","000000","000001"], [2,4], [0,1]) == 7
assert shortest_roll(["0000","0000"], [0,0], [1,3]) == 4
assert shortest_roll(["0000","0000"], [0,0], [1,1]) == -1
assert shortest_roll(["0"*100]*100, [0,0], [99,99]) == 198
walls = ["".join("1" if (7*r + 13*c) % 11 == 0 else "0" for c in range(60)) for r in range(60)]
assert shortest_roll(walls, [0,1], [59,59]) == 123''',
        solution=r'''import heapq

def shortest_roll(maze, start, destination):
    rows, cols = len(maze), len(maze[0])
    goal = tuple(destination)
    best = {tuple(start): 0}
    heap = [(0, start[0], start[1])]
    while heap:
        d, r, c = heapq.heappop(heap)
        if d > best[(r, c)]:
            continue
        if (r, c) == goal:
            return d
        for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nr, nc, n = r, c, 0
            while (0 <= nr + dr < rows and 0 <= nc + dc < cols
                   and maze[nr + dr][nc + dc] == "0"):
                nr += dr
                nc += dc
                n += 1
            if n and d + n < best.get((nr, nc), float('inf')):
                best[(nr, nc)] = d + n
                heapq.heappush(heap, (d + n, nr, nc))
    return -1''',
        hints=['The nodes are the cells where the ball can come to rest, and one edge is a whole roll in one direction.', 'An edge costs the number of cells it covers, not 1, so a plain queue finds the fewest rolls and not the shortest distance.', 'Use a heap ordered by distance (Dijkstra) and accept the destination only when the ball stops on it, never while it rolls through.'],
        explanation='Treat every cell where the ball can stop as a node and every roll as an edge whose cost is the number of cells it crosses. These costs differ, so a breadth-first search that counts rolls answers a different question: fewest rolls, not shortest distance. Dijkstra with a heap settles the closest stop first. From a settled stop, roll in each of the four directions until the next cell is a wall or the edge; if the ball moved at all, relax the stop it ended on. The destination counts only when it is popped as a stop, so a ball that rolls past it does not count. Each stop is settled once and rolls at most 4 times, and a roll is at most 100 cells long, so the work is about 4 stops times 100 cells times a heap step.',
    ),
    P(
        slug='largest-distance-between-nodes-of-a-tree',
        title='Largest Distance between nodes of a Tree',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        description='Find the diameter (the longest path) of a tree given by parent links.',
        statement=r'''Write `tree_diameter(parent)`. A tree has nodes 0 through n - 1. The list parent has n entries: parent[i] is the parent of node i, and exactly one entry is -1, the root. A parent may have a larger label than its child. Return the largest number of edges on any path between two nodes of the tree. A single node gives 0. n is at most 100000, so a recursive solution may run out of stack.

**Examples**

```python
tree_diameter([-1,0,0,0])  # 2
tree_diameter([-1,0,1,1,2,3,4,5])  # 6
```''',
        starter=r'''def tree_diameter(parent):
    ...''',
        tests=r'''assert tree_diameter([-1,0,0,0]) == 2
assert tree_diameter([-1,0,1,1,2,3,4,5]) == 6
assert tree_diameter([-1]) == 0
assert tree_diameter([-1,0]) == 1
assert tree_diameter([2,2,-1,2,3]) == 3
assert tree_diameter([-1,0,1,1,2,3]) == 4
assert tree_diameter([-1,0,1,0,3]) == 4
assert tree_diameter([-1,0,0,2,3]) == 4
assert tree_diameter([-1,0,0,1,1,2,2]) == 4
assert tree_diameter([3,3,3,-1,3]) == 2
assert tree_diameter([1,2,3,4,5,-1]) == 5
assert tree_diameter([-1] + [(i - 1) // 2 for i in range(1, 63)]) == 10
n = 100000
assert tree_diameter([-1] + list(range(n - 1))) == n - 1
assert tree_diameter(list(range(1, n)) + [-1]) == n - 1''',
        solution=r'''def tree_diameter(parent):
    n = len(parent)
    kids = [[] for _ in range(n)]
    root = 0
    for v, p in enumerate(parent):
        if p < 0:
            root = v
        else:
            kids[p].append(v)
    order = [root]
    i = 0
    while i < len(order):
        order.extend(kids[order[i]])
        i += 1
    down = [0] * n
    best = 0
    for u in reversed(order):
        top1 = top2 = 0
        for v in kids[u]:
            h = down[v] + 1
            if h > top1:
                top1, top2 = h, top1
            elif h > top2:
                top2 = h
        down[u] = top1
        best = max(best, top1 + top2)
    return best''',
        hints=['The longest path bends at one node: it goes down one branch and down another.', 'For each node you need the two deepest branches below it. The path that bends there has their sum as its length.', 'Visit nodes children-first with a list built top-down and walked in reverse; no recursion.'],
        explanation='Any path in a tree has a highest node, where it turns from going up to going down. So the answer is the largest, over all nodes u, of the sum of the two longest downward branches below u (one branch if u has a single child, zero for a leaf). Compute down[u], the height below u, children before parents. Build child lists from the parent links, list the nodes top-down starting at the root, and process that list in reverse so a node is handled after all its children. This runs in O(n) time and space without recursion, and it does not assume that the path passes through the root or that parents have smaller labels. A second method runs a breadth-first search from any node, takes the farthest node a, and searches again from a; both give the same answer.',
    ),
    P(
        slug='maximum-depth',
        title='Maximum Depth',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        description='Answer queries for the largest value at a given depth of a tree that does not exceed a limit.',
        statement=r'''Write `best_at_depth(parent, values, queries)`. A tree has nodes 0 through n - 1. parent[i] is the parent of node i, and exactly one entry is -1, the root (depth 0; a child is one deeper than its parent). values[i] is a positive number stored at node i. Each query [d, limit] asks for the largest value among the nodes at depth d that is at most limit. Return the answers in order, with -1 when no node at depth d has such a value (including when the tree is not that deep). n and the number of queries are at most 100000.

**Examples**

```python
best_at_depth([-1,0,0,1], [5,9,4,7],
              [[1,5],[2,7],[1,3]])  # [4, 7, -1]
```''',
        starter=r'''def best_at_depth(parent, values, queries):
    ...''',
        tests=r'''assert best_at_depth([-1,0,0,1], [5,9,4,7], [[1,5],[2,7],[1,3]]) == [4,7,-1]
assert best_at_depth([-1,0,0,1,1,2,2,3], [5,9,4,7,2,8,6,3], [[2,7],[2,5],[1,3],[3,3],[5,100]]) == [7,2,-1,3,-1]
assert best_at_depth([-1], [5], [[0,5],[0,4],[1,9]]) == [5,-1,-1]
assert best_at_depth([-1,0,0,0], [1,3,3,2], [[1,3],[1,2],[1,1],[1,0]]) == [3,2,-1,-1]
assert best_at_depth([-1,0,1,2,3,4], [4,9,1,7,3,8], [[2,1],[2,0],[5,8],[3,100]]) == [1,-1,8,7]
assert best_at_depth([3,3,-1,2], [10,20,5,6], [[2,15],[2,25],[2,9],[1,6],[1,5]]) == [10,20,-1,6,-1]
assert best_at_depth([-1,0,0], [5,6,6], [[1,6],[1,100],[0,5],[0,4]]) == [6,6,5,-1]
assert best_at_depth([-1,0,0,0,0], [9,8,2,5,2], [[1,2],[1,4],[1,8],[1,1]]) == [2,2,8,-1]
n = 100000
vals = list(range(n))
par = [-1] + [(i - 1) // 2 for i in range(1, n)]
asks = [[i % 18, (i * 37) % (2 * n)] for i in range(n)]
want = []
for d, x in asks:
    lo, hi = 2 ** d - 1, min(2 ** (d + 1) - 2, n - 1)
    want.append(-1 if lo > n - 1 or x < lo else min(x, hi))
assert best_at_depth(par, vals, asks) == want''',
        solution=r'''from bisect import bisect_right

def best_at_depth(parent, values, queries):
    n = len(parent)
    kids = [[] for _ in range(n)]
    root = 0
    for v, p in enumerate(parent):
        if p < 0:
            root = v
        else:
            kids[p].append(v)
    rows = []
    level = [root]
    while level:
        rows.append(sorted(values[v] for v in level))
        level = [c for u in level for c in kids[u]]
    answers = []
    for d, limit in queries:
        if d >= len(rows):
            answers.append(-1)
            continue
        k = bisect_right(rows[d], limit)
        answers.append(rows[d][k - 1] if k else -1)
    return answers''',
        hints=['Scanning the whole tree for every query is n times q steps. Do the tree work once.', 'Walk the tree level by level and keep the values of each level in their own sorted list.', 'For a query, find the last value in that level that is at most the limit with a binary search; a depth past the last level has no answer.'],
        explanation='One pass builds the levels: start with the root, and the next level is all the children of the current one. Sort the values of each level once (n log n in total). A query then asks for the largest value at most the limit inside one sorted list, which is the entry just before the first value above the limit: binary search with bisect_right, then step back one place; if nothing is at most the limit the answer is -1. The same -1 covers a depth that does not exist. Time is O((n + q) log n), against n times q for scanning. Using bisect_left would lose a value equal to the limit.',
    ),
    P(
        slug='make-circle',
        title='Make Circle',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        description='Check whether all words can be chained into a circle where each word ends with the letter the next one starts with.',
        statement=r'''Write `can_circle(words)`. words is a list of non-empty lowercase words. Return True if all of them can be placed in one circle, each used exactly once, so that the last letter of every word equals the first letter of the next word, and the last letter of the final word equals the first letter of the first word. Otherwise return False. Only the first and last letter of each word matter. A single word forms a circle with itself when it ends with the letter it starts with. There are at most 100000 words.

**Examples**

```python
can_circle(["ab", "bc", "ca"])  # True
can_circle(["ab", "ba", "cd", "dc"])  # False
```''',
        starter=r'''def can_circle(words):
    ...''',
        tests=r'''assert can_circle(["ab", "bc", "ca"]) == True
assert can_circle(["ab", "ba", "cd", "dc"]) == False
assert can_circle(["aba"]) == True
assert can_circle(["ab"]) == False
assert can_circle(["ae", "bc", "da", "ab", "ea", "cd"]) == True
assert can_circle(["ae", "bc", "da", "ab", "eb", "cd"]) == False
assert can_circle(["tab", "bat"]) == True
assert can_circle(["ab", "bc", "ca", "ab", "bc", "ca"]) == True
assert can_circle(["ab", "bc"]) == False
assert can_circle(["aa", "aa", "aa"]) == True
assert can_circle(["ab", "bc", "cd"]) == False
assert can_circle(["zebra", "apple", "aza"]) == False
assert can_circle(["ab", "bb", "bb", "ba"]) == True
assert can_circle(["ab", "bc", "ca", "dd"]) == False
around = [chr(97 + i % 26) + chr(97 + (i + 1) % 26) for i in range(99996)]
assert can_circle(around) == True
assert can_circle(["ab", "ba"] * 25000 + ["cd", "dc"] * 25000) == False''',
        solution=r'''def can_circle(words):
    parent = list(range(26))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    balance = [0] * 26
    used = set()
    for w in words:
        a, b = ord(w[0]) - 97, ord(w[-1]) - 97
        balance[a] += 1
        balance[b] -= 1
        used.add(a)
        used.add(b)
        parent[find(a)] = find(b)
    if any(balance):
        return False
    return len({find(c) for c in used}) == 1''',
        hints=['Draw each word as an arrow from its first letter to its last letter. A circle through all words uses every arrow once.', 'Every time the circle arrives at a letter it must leave it again: for each letter, the words that start with it must be as many as the words that end with it.', 'Equal counts are not enough: two separate loops are balanced but cannot be one circle. All letters that appear must be in one connected group.'],
        explanation='Treat letters as nodes and each word as a directed edge from its first letter to its last. A circle that uses every word once is a closed walk over every edge, an Eulerian circuit. It exists exactly when two things hold. First, every letter has as many outgoing edges as incoming ones, since each visit to a letter uses one of each. Second, every letter that appears belongs to one connected group, ignoring directions, which stops two separate loops from passing as one. Count the balance per letter and union the two letters of each word with a small union-find over 26 letters. Time O(n), space O(1). Testing every order of the words would be n factorial.',
    ),
    P(
        slug='wire-the-campus',
        title='Wire the Campus',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        description='Find the cheapest set of cables that connects every building, given a table of cable prices.',
        statement=r'''Write `cheapest_network(cost)`. cost is an n by n list of lists describing n buildings. For i different from j, cost[i][j] is the price of a cable between buildings i and j, or 0 if no cable can be laid there. The table is symmetric and the diagonal is 0. Prices are positive integers. Return the smallest total price of a set of cables that lets every building reach every other one (directly or through other buildings), or -1 if that is impossible. One building needs no cable, so the answer is 0. n is at most 500.

**Examples**

```python
cheapest_network([[0,2,9],[2,0,3],[9,3,0]])  # 5
cheapest_network([[0,4,0],[4,0,0],[0,0,0]])  # -1
```''',
        starter=r'''def cheapest_network(cost):
    ...''',
        tests=r'''assert cheapest_network([[0,2,9],[2,0,3],[9,3,0]]) == 5
assert cheapest_network([[0,4,0],[4,0,0],[0,0,0]]) == -1
assert cheapest_network([[0]]) == 0
assert cheapest_network([[0,0],[0,0]]) == -1
assert cheapest_network([[0,7],[7,0]]) == 7
assert cheapest_network([[0,4,0,0],[4,0,0,0],[0,0,0,2],[0,0,2,0]]) == -1
assert cheapest_network([[0,2,9,0],[2,0,3,8],[9,3,0,1],[0,8,1,0]]) == 6
assert cheapest_network([[0,5,1],[5,0,1],[1,1,0]]) == 2
assert cheapest_network([[0,1,5,2],[1,0,1,0],[5,1,0,1],[2,0,1,0]]) == 3
six = [[0,6,1,5,0,0],[6,0,5,0,3,0],[1,5,0,5,6,4],[5,0,5,0,0,2],[0,3,6,0,0,6],[0,0,4,2,6,0]]
assert cheapest_network(six) == 15
n = 300
line = [[abs(i - j) for j in range(n)] for i in range(n)]
assert cheapest_network(line) == n - 1
n = 400
big = [[0 if i == j or (i + j) % 7 == 0 else 1 + (i*i + j*j + 3*i*j) % 17 for j in range(n)] for i in range(n)]
assert cheapest_network(big) == 1057''',
        solution=r'''def cheapest_network(cost):
    n = len(cost)
    INF = float('inf')
    best = [INF] * n
    inside = [False] * n
    best[0] = 0
    total = 0
    for _ in range(n):
        v = -1
        for t in range(n):
            if not inside[t] and (v == -1 or best[t] < best[v]):
                v = t
        if best[v] == INF:
            return -1
        inside[v] = True
        total += best[v]
        for t in range(n):
            c = cost[v][t]
            if c and not inside[t] and c < best[t]:
                best[t] = c
    return total''',
        hints=['Grow one connected group from building 0, always adding one more building.', 'For each building outside the group, remember the cheapest cable that joins it to the group. Add the outside building whose remembered price is smallest.', 'A price of 0 means no cable, not a free cable. If the cheapest remaining building has no cable to the group, the buildings cannot all be connected.'],
        explanation='This is a minimum spanning tree, and with a full table of prices Prim\'s method is the simplest. Keep best[t], the cheapest cable from building t to the group built so far. Each round pick the outside building with the smallest best[t], add its price to the total, then offer its cables to the others: if cost[v][t] beats best[t], update it. The cheapest cable leaving a group is always part of some cheapest network, which is why this greedy choice is safe. If the smallest remaining best[t] is still infinity, some buildings cannot be reached and the answer is -1. Time O(n^2) and space O(n), with no heap. Treating 0 as a free cable, or adding the whole path cost as Dijkstra does, gives wrong totals.',
    ),
]
