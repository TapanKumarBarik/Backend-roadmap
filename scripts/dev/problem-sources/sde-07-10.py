# Day 85. Build with scripts/dev/code-problem-builder.py.
MODULE = 'sde-program/07-advanced-dsa-4/10-graphs-4/README.md'
PROBLEMS = [
    P(
        slug='knight-on-chess-board',
        title='Knight On Chess Board',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        related=['shortest-path-in-a-grid', 'number-of-islands'],
        description='Find the minimum knight moves between two squares on an A x B board.',
        statement=r'''Write `knight_moves(rows, cols, start, target)`. A chess knight stands on a board with `rows` rows and `cols` columns. A square is written `[row, col]` and both numbers count from 1. One move goes two squares along a row or a column and one square across, and the knight must stay on the board.

Return the fewest moves from `start` to `target`. Return 0 if they are the same square and -1 if no sequence of moves arrives. Both squares are on the board and 1 ≤ rows, cols ≤ 300.

**Examples**

```python
knight_moves(8, 8, [1, 1], [1, 2])  # 3
knight_moves(3, 3, [1, 1], [2, 2])  # -1
```''',
        starter=r'''def knight_moves(rows, cols, start, target):
    ...''',
        tests=r'''assert knight_moves(8, 8, [1, 1], [1, 2]) == 3
assert knight_moves(3, 3, [1, 1], [2, 2]) == -1
assert knight_moves(1, 1, [1, 1], [1, 1]) == 0
assert knight_moves(8, 8, [4, 5], [4, 5]) == 0
assert knight_moves(8, 8, [1, 1], [8, 8]) == 6
assert knight_moves(3, 3, [1, 1], [3, 3]) == 4
assert knight_moves(3, 3, [2, 2], [1, 1]) == -1
assert knight_moves(2, 2, [1, 1], [2, 2]) == -1
assert knight_moves(1, 5, [1, 1], [1, 2]) == -1
assert knight_moves(2, 3, [1, 1], [2, 3]) == 1
assert knight_moves(2, 3, [1, 1], [1, 3]) == -1
assert knight_moves(5, 7, [2, 3], [5, 6]) == 2
assert knight_moves(10, 10, [5, 5], [1, 10]) == 3
assert all(knight_moves(5, 5, [3, 3], [3 + a, 3 + b]) == 1 for a, b in [(1, 2), (2, 1), (-1, 2), (-2, 1), (1, -2), (2, -1), (-1, -2), (-2, -1)])
assert knight_moves(3, 300, [1, 1], [3, 300]) == 151
assert knight_moves(2, 300, [1, 1], [2, 300]) == -1
assert knight_moves(200, 200, [1, 1], [200, 200]) == 134
assert knight_moves(300, 300, [1, 1], [300, 300]) == 200''',
        solution=r'''from collections import deque


def knight_moves(rows, cols, start, target):
    sr, sc = start
    tr, tc = target
    dist = [[-1] * (cols + 1) for _ in range(rows + 1)]
    dist[sr][sc] = 0
    queue = deque([(sr, sc)])
    jumps = ((1, 2), (2, 1), (-1, 2), (-2, 1),
             (1, -2), (2, -1), (-1, -2), (-2, -1))
    while queue:
        r, c = queue.popleft()
        if (r, c) == (tr, tc):
            return dist[r][c]
        for dr, dc in jumps:
            nr, nc = r + dr, c + dc
            if 1 <= nr <= rows and 1 <= nc <= cols and dist[nr][nc] == -1:
                dist[nr][nc] = dist[r][c] + 1
                queue.append((nr, nc))
    return -1''',
        hints=['The squares of the board are the vertices and a knight move is an edge. What does a search by layers give you on a graph whose edges all cost one move?', 'Keep a table of distances, one cell for each square, and mark a square the moment you put it in the queue.', 'Stop and answer -1 when the queue runs dry. Small boards such as 3 by 3 have squares no sequence of jumps can reach.'],
        explanation='The squares are the vertices and each of the up to eight jumps is an edge, so every edge costs one move. A first-in, first-out queue serves squares in layers of equal distance. Mark a square when it enters the queue, which keeps it from being queued twice, and its first mark is its shortest distance: a shorter route would pass through an earlier layer, whose square would already have queued it. Each square enters once and tries eight jumps, so the time is O(rows x cols) and so is the table. Trying every sequence of k jumps instead costs up to 8^k, and the cost only drops once visited squares are remembered.',
    ),
    P(
        slug='fewest-walls-to-break',
        title='Fewest Walls to Break',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        related=['shortest-path-in-a-grid', 'knight-on-chess-board'],
        description='Walk from the top-left to the bottom-right of a grid where entering a wall costs 1: find the cheapest route (0-1 BFS).',
        statement=r'''Write `fewest_walls(grid)`. The grid is a list of rows and each cell is 0 (open) or 1 (a wall). You stand on the top-left cell and want to reach the bottom-right one. A step goes up, down, left or right onto a neighbouring cell. You may step onto a wall by breaking it, and that costs 1 each time you enter a wall cell. Open cells are free.

The route's cost is the number of wall cells on it, and the start and end count if they are walls. Return the smallest cost. Every cell can be entered, so an answer always exists. 1 ≤ rows, cols ≤ 300.

**Examples**

```python
fewest_walls([[0, 1], [1, 0]])  # 1
fewest_walls([[0, 1, 0], [0, 0, 0]])  # 0
```''',
        starter=r'''def fewest_walls(grid):
    ...''',
        tests=r'''assert fewest_walls([[0, 1], [1, 0]]) == 1
assert fewest_walls([[0, 1, 0], [0, 0, 0]]) == 0
assert fewest_walls([[0]]) == 0
assert fewest_walls([[1]]) == 1
assert fewest_walls([[1, 0], [0, 1]]) == 2
assert fewest_walls([[1, 1, 1], [1, 1, 1], [1, 1, 1]]) == 5
assert fewest_walls([[0, 1, 1, 0, 1, 0, 1]]) == 4
assert fewest_walls([[0, 1, 0, 0], [0, 1, 0, 1], [0, 0, 0, 0]]) == 0
assert fewest_walls([[0, 1, 1], [1, 1, 1], [1, 1, 0]]) == 3
assert fewest_walls([[0, 0, 0, 0], [1, 1, 1, 0], [0, 0, 0, 0], [0, 1, 1, 1], [0, 0, 0, 0]]) == 0
tall = [[0] for _ in range(300)]
tall[150][0] = 1
assert fewest_walls(tall) == 1
maze = [[1 if (i * 7 + j * 13 + i * j) % 5 in (0, 1) else 0 for j in range(200)] for i in range(200)]
assert fewest_walls(maze) == 2
stripes = [[1 if (i * 3 + j * 5) % 4 else 0 for j in range(150)] for i in range(150)]
assert fewest_walls(stripes) == 149
snake = [[0] * 60 for _ in range(60)]
for i in range(1, 60, 2):
    for j in range(60):
        snake[i][j] = 1
    snake[i][59 if (i // 2) % 2 == 0 else 0] = 0
assert fewest_walls(snake) == 1''',
        solution=r'''from collections import deque


def fewest_walls(grid):
    rows, cols = len(grid), len(grid[0])
    dist = [[rows * cols + 1] * cols for _ in range(rows)]
    dist[0][0] = grid[0][0]
    todo = deque([(0, 0)])
    while todo:
        r, c = todo.popleft()
        for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= nr < rows and 0 <= nc < cols:
                w = grid[nr][nc]
                if dist[r][c] + w < dist[nr][nc]:
                    dist[nr][nc] = dist[r][c] + w
                    if w:
                        todo.append((nr, nc))
                    else:
                        todo.appendleft((nr, nc))
    return dist[rows - 1][cols - 1]''',
        hints=['A plain search by layers counts steps, not walls. A detour with no walls can beat the short way through two of them.', 'Every move costs 0 (onto an open cell) or 1 (onto a wall). The distances in the queue never differ by more than 1.', 'Put a cell reached at no extra cost at the front of a double-ended queue and a cell reached at cost 1 at the back. Accept a new distance only when it is smaller.'],
        explanation='This is a shortest-path problem where each move costs 0 or 1. Dijkstra with a heap works in O(cells log cells). Because the costs are only 0 and 1, the cheapest unfinished distance is always d or d+1, so a double-ended queue does the heap\'s job: a free move goes to the front, a costly move to the back, and the front is always the smallest distance known. A cell may be queued twice with different distances; the strict `<` test lets only an improvement through, so every cell is improved at most a few times and the whole run is O(rows x cols). A plain BFS on steps would answer a different question.',
    ),
    P(
        slug='batches',
        title='Batches',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        related=['number-of-islands'],
        description='Find the number of connected groups of students whose combined strength meets a threshold (DSU / DFS).',
        statement=r'''Write `batches(strength, friends, need)`. There are n students labelled 1 to n, and `strength[i - 1]` is the strength of student i. Each pair `[u, v]` in `friends` makes u and v friends, and friendship goes both ways. Friends of friends belong to the same batch, so a batch is a largest group of students joined by chains of friendships. A student with no friends is a batch on their own.

Return how many batches have a total strength of at least `need`. A pair may appear twice, and a pair may name one student twice. 1 ≤ n ≤ 100000 and 0 ≤ strength ≤ 10^9.

**Examples**

```python
batches([5, 4, 3], [[1, 2]], 9)  # 1
batches([5, 4, 3], [[1, 2]], 3)  # 2
```''',
        starter=r'''def batches(strength, friends, need):
    ...''',
        tests=r'''assert batches([5, 4, 3], [[1, 2]], 9) == 1
assert batches([5, 4, 3], [[1, 2]], 3) == 2
assert batches([5, 4, 3, 2, 1], [[1, 2], [2, 3], [4, 5]], 8) == 1
assert batches([1, 1, 1], [], 1) == 3
assert batches([1, 1, 1], [], 2) == 0
assert batches([7], [], 7) == 1
assert batches([3, 3, 3, 3], [[1, 2], [3, 4], [2, 1], [1, 1]], 6) == 2
assert batches([2, 2, 2, 2, 2], [[5, 4], [4, 3], [3, 2], [2, 1]], 10) == 1
assert batches([2, 2, 2, 2, 2], [[5, 4], [4, 3], [3, 2], [2, 1]], 11) == 0
assert batches([0, 0, 0], [[1, 2]], 0) == 2
assert batches([9, 1, 9, 1], [[1, 2], [3, 4]], 10) == 2
assert batches([4, 5, 6, 7, 8, 9], [[1, 6], [2, 5], [3, 4]], 12) == 3
assert batches([1] * 100000, [[i, i + 1] for i in range(1, 100000)], 100000) == 1
seed = [11]
def rnd(m):
    seed[0] = (seed[0] * 7919 + 13) % 1000003
    return seed[0] % m
n = 50000
power = [rnd(1000) for _ in range(n)]
pairs = [[1 + rnd(n), 1 + rnd(n)] for _ in range(40000)]
assert batches(power, pairs, 0) == 12327
assert batches(power, pairs, 500) == 7377
assert batches(power, pairs, 3000) == 202
assert batches(power, pairs, 10000) == 5''',
        solution=r'''def batches(strength, friends, need):
    n = len(strength)
    parent = list(range(n + 1))
    total = [0] + list(strength)

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for u, v in friends:
        a, b = find(u), find(v)
        if a != b:
            parent[b] = a
            total[a] += total[b]
    return sum(1 for x in range(1, n + 1)
               if find(x) == x and total[x] >= need)''',
        hints=['A batch is a connected group. Which tool from the lecture on graphs counts connected groups?', 'Give every student a leader. Two friends join by making one leader point at the other, and the leader keeps the total strength of the batch.', 'Add the two totals only when the leaders differ, or a repeated pair adds a batch to itself. Count only leaders at the end, and use at least, not more than.'],
        explanation='Treat each student as a vertex and each friendship as an edge: a batch is a connected component. Union-find keeps one leader for each batch. `find` follows the leader pointers up and shortens them as it goes, and joining two batches points one leader at the other and adds the totals once. A repeated pair or a pair with one student twice finds equal leaders and does nothing. At the end the students that are their own leader are the batches, and the answer counts those whose stored total is at least `need`. A search from each unvisited student (Graphs 1) gives the same answer. Time is close to O(n + m).',
    ),
    P(
        slug='commutable-islands',
        title='Commutable Islands',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        related=['batches'],
        description='Find the minimum cost to connect all islands with bridges (minimum spanning tree).',
        statement=r'''Write `min_bridge_cost(n, bridges)`. There are n islands labelled 1 to n. Each entry `[a, b, cost]` says a two-way bridge between islands a and b can be built for `cost`. Return the smallest total cost of a set of bridges that lets you travel from any island to any other, possibly crossing several bridges on the way.

It is guaranteed that such a set exists. The same pair of islands may be offered several times at different costs, and no bridge joins an island to itself. 1 ≤ n ≤ 10000, at most 100000 bridges, and 1 ≤ cost ≤ 10^6.

**Examples**

```python
min_bridge_cost(3, [[1,2,4],[2,3,1],[1,3,2]])  # 3
min_bridge_cost(2, [[1,2,9],[1,2,5]])  # 5
```''',
        starter=r'''def min_bridge_cost(n, bridges):
    ...''',
        tests=r'''assert min_bridge_cost(3, [[1,2,4],[2,3,1],[1,3,2]]) == 3
assert min_bridge_cost(2, [[1,2,9],[1,2,5]]) == 5
assert min_bridge_cost(1, []) == 0
assert min_bridge_cost(4, [[1,2,1],[2,3,4],[1,4,3],[4,3,2],[1,3,10]]) == 6
assert min_bridge_cost(3, [[1,2,5],[2,3,5],[1,3,5]]) == 10
assert min_bridge_cost(4, [[1,2,7],[2,3,7],[3,4,7]]) == 21
assert min_bridge_cost(4, [[1,2,1],[3,4,1],[2,3,100]]) == 102
assert min_bridge_cost(5, [[1,2,2],[1,3,3],[1,4,6],[1,5,9],[2,3,1],[4,5,1]]) == 10
assert min_bridge_cost(4, [[1,2,3],[2,3,3],[3,4,3],[4,1,1],[1,3,1]]) == 5
assert min_bridge_cost(6, [[1,2,8],[2,3,5],[3,4,1],[4,5,2],[5,6,9],[1,6,3],[2,5,4]]) == 18
seed = [11]
def rnd(m):
    seed[0] = (seed[0] * 7919 + 13) % 1000003
    return seed[0] % m
n = 3000
bridges = [[i, i + 1, 1 + rnd(50)] for i in range(1, n)]
bridges += [[1 + rnd(n), 1 + rnd(n), 1 + rnd(60)] for _ in range(9000)]
bridges = [b for b in bridges if b[0] != b[1]]
assert min_bridge_cost(n, bridges) == 26771''',
        solution=r'''def min_bridge_cost(n, bridges):
    parent = list(range(n + 1))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    cost = 0
    for a, b, w in sorted(bridges, key=lambda e: e[2]):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
            cost += w
    return cost''',
        hints=['You need n - 1 bridges. Which bridge would you certainly build?', 'The cheapest bridge that joins two islands not yet connected is always safe to build. Walk the bridges from cheapest to dearest.', 'Keep a leader for each connected group of islands, and skip a bridge whose two ends already have the same leader: it would only close a loop.'],
        explanation='This is the minimum spanning tree problem. Sort the bridges by cost and look at them in that order. A bridge between two islands that are already connected can only close a loop, so skip it; otherwise build it. The cheapest bridge that leaves a group is safe, because any tree that does without it can swap it in for a dearer bridge crossing the same gap and get no worse. Union-find answers "already connected?" in near-constant time, so the cost is the sort: O(m log m). That is Kruskal\'s algorithm.',
    ),
    P(
        slug='construction-cost',
        title='Construction Cost',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        related=['commutable-islands', 'batches'],
        description='Find the minimum cost to connect all nodes of a weighted graph (MST), modulo 1e9+7.',
        statement=r'''Write `build_cost(n, roads)`. There are n towns labelled 1 to n. Each entry `[u, v, w]` says a two-way road between towns u and v can be built for `w`. A pair of towns may appear several times, and a road may join a town to itself.

Choose roads so that every town can reach every other, as cheaply as possible. Return the total cost of the cheapest choice modulo 1000000007, or -1 if no choice connects all the towns. Compare the real costs when choosing roads and take the remainder only of the final total. 1 ≤ n ≤ 100000, at most 100000 roads, and 1 ≤ w ≤ 10^12.

**Examples**

```python
build_cost(3, [[1,2,5],[2,3,7],[1,3,9]])  # 12
build_cost(3, [[1,2,5]])  # -1
```''',
        starter=r'''def build_cost(n, roads):
    ...''',
        tests=r'''assert build_cost(3, [[1,2,5],[2,3,7],[1,3,9]]) == 12
assert build_cost(3, [[1,2,5]]) == -1
assert build_cost(1, []) == 0
assert build_cost(1, [[1,1,4]]) == 0
assert build_cost(2, [[1,2,9],[1,2,5],[2,2,1]]) == 5
assert build_cost(3, [[1,2,500000003],[2,3,500000004]]) == 0
assert build_cost(2, [[1,2,1000000008],[1,2,5]]) == 5
assert build_cost(2, [[1,2,1000000008]]) == 1
assert build_cost(3, [[1,2,10**12],[2,3,10**12],[1,3,10**12 - 1]]) == (2 * 10**12 - 1) % 1000000007
assert build_cost(4, [[1,2,3],[3,4,3]]) == -1
assert build_cost(4, [[1,2,1],[2,3,1],[3,1,1],[3,4,6]]) == 8
assert build_cost(5, [[5,4,2],[4,3,2],[3,2,2],[2,1,2],[1,5,1]]) == 7
seed = [11]
def rnd(m):
    seed[0] = (seed[0] * 7919 + 13) % 1000003
    return seed[0] % m
n = 2000
roads = [[i, i + 1, 10**11 + rnd(10**6) * 1000 + rnd(1000)] for i in range(1, n)]
roads += [[1 + rnd(n), 1 + rnd(n), 10**11 + rnd(10**9)] for _ in range(6000)]
assert build_cost(n, roads) == 828117004
assert build_cost(n + 1, roads) == -1''',
        solution=r'''def build_cost(n, roads):
    parent = list(range(n + 1))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    cost = joined = 0
    for u, v, w in sorted(roads, key=lambda e: e[2]):
        ru, rv = find(u), find(v)
        if ru != rv:
            parent[ru] = rv
            cost += w
            joined += 1
    return cost % 1000000007 if joined == n - 1 else -1''',
        hints=['The cheapest way to connect everything is a minimum spanning tree. How many roads does it have?', 'The remainder belongs to the final answer only. If you shrink every cost before comparing, a dear road can look cheap.', 'Count the roads you accept. Fewer than n - 1 means some towns were never joined, and the answer is -1.'],
        explanation='Sort the roads by their real cost and walk them from cheapest to dearest, building a road only when its two towns have different leaders in union-find (skip a loop, a self-road and a repeated pair automatically). A tree over n towns has exactly n - 1 roads, so counting the accepted roads tells whether everything was joined. Reducing the costs modulo 10^9+7 before sorting would reorder them, because a cost of 10^9+8 would look like 1; so add the real costs and reduce once at the end (Python integers do not overflow, in a language with fixed-width integers use a 64-bit sum and reduce at the end, or reduce after each addition). O(m log m) time.',
    ),
    P(
        slug='damaged-roads',
        title='Damaged Roads',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='advanced',
        related=['commutable-islands', 'construction-cost'],
        description='Repair roads in a grid of cities at minimum total cost so that all cities are connected (MST).',
        statement=r'''Write `repair_cost(across, down)`. Cities stand on a grid of R rows and C columns, and the city in row r and column c (both counted from 0) has a road to each neighbour. `across[r][c]` is the cost of repairing the road between city (r, c) and city (r, c + 1). `down[r][c]` is the cost of the road between (r, c) and (r + 1, c). A cost of 0 means the road is already fine, and -1 means no road can be built there.

Return the smallest total repair cost after which every city can reach every other, or -1 if that cannot be done. `across` has R rows of C - 1 numbers and `down` has R - 1 rows of C numbers, and an empty row is `[]`. 1 ≤ R, C ≤ 200 and every cost is -1 or between 0 and 10^6.

**Examples**

```python
repair_cost([[3, 0]], [])  # 3
repair_cost([[1], [2]], [[5, -1]])  # 8
```''',
        starter=r'''def repair_cost(across, down):
    ...''',
        tests=r'''assert repair_cost([[3, 0]], []) == 3
assert repair_cost([[1], [2]], [[5, -1]]) == 8
assert repair_cost([[]], []) == 0
assert repair_cost([[2, 3]], []) == 5
assert repair_cost([[], [], []], [[2], [7]]) == 9
assert repair_cost([[0, 0], [0, 0]], [[0, 0, 0]]) == 0
assert repair_cost([[1, 1], [1, 1]], [[1, 1, 1]]) == 5
assert repair_cost([[-1], [-1]], [[1, 1]]) == -1
assert repair_cost([[-1], [4]], [[3, 3]]) == 10
assert repair_cost([[2, -1], [5, 5]], [[1, 1, 7]]) == 16
assert repair_cost([[-1, -1], [4, 4]], [[3, 3, 3]]) == 17
assert repair_cost([[4, 4], [4, 4], [4, 4]], [[1, 9, 9], [9, 9, 1]]) == 26
assert repair_cost([[5], [5], [5]], [[1, -1], [-1, 1]]) == 17
assert repair_cost([[7, 7], [7, 7]], [[0, 0, 0]]) == 14
assert repair_cost([[0, 4], [9, 9]], [[9, 0, 9]]) == 22
seed = [11]
def rnd(m):
    seed[0] = (seed[0] * 7919 + 13) % 1000003
    return seed[0] % m
across = [[rnd(9) - 1 if rnd(3) else 0 for c in range(59)] for r in range(60)]
down = [[rnd(9) - 1 for c in range(60)] for r in range(59)]
assert repair_cost(across, down) == 3952
assert repair_cost([[0] * 199 for _ in range(200)], [[0] * 200 for _ in range(199)]) == 0
assert repair_cost([[1] * 199 for _ in range(200)], [[2] * 200 for _ in range(199)]) == 40198''',
        solution=r'''def repair_cost(across, down):
    rows = len(across)
    cols = len(across[0]) + 1
    edges = []
    for r in range(rows):
        for c in range(cols - 1):
            if across[r][c] >= 0:
                edges.append((across[r][c], r * cols + c, r * cols + c + 1))
    for r in range(rows - 1):
        for c in range(cols):
            if down[r][c] >= 0:
                edges.append((down[r][c], r * cols + c, (r + 1) * cols + c))
    edges.sort()
    parent = list(range(rows * cols))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    cost = joined = 0
    for w, a, b in edges:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
            cost += w
            joined += 1
    return cost if joined == rows * cols - 1 else -1''',
        hints=['Number the cities 0 to R x C - 1 by position. Each road is then an edge between two numbers.', 'Count only the right and the down road of each city, so no road appears twice, and leave out the roads marked -1.', 'This is a minimum spanning tree. Roads that cost 0 sort first and join cities for free. If fewer than R x C - 1 roads join, the answer is -1.'],
        explanation='Number each city r x C + c and turn every buildable road into an edge (cost, city, city). Listing only the road to the right and the road below each city gives each road exactly once. The task is then a minimum spanning tree: sort the edges, and accept an edge whose two cities have different leaders in union-find. A road that is already fine costs 0 and sorts first, so those cities are merged before anything is paid for. Count the accepted edges: a connected set of R x C cities needs R x C - 1 of them, and fewer means the answer is -1. O(R x C log(R x C)) time.',
    ),
    P(
        slug='edge-in-mst',
        title='Edge in MST',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='advanced',
        related=['commutable-islands', 'construction-cost'],
        description='For each edge, decide whether it can be part of some minimum spanning tree.',
        statement=r'''Write `in_some_mst(n, edges)`. A connected, undirected graph has vertices 1 to n and edges `[u, v, w]` of weight w. A minimum spanning tree (MST) is a set of n - 1 edges that joins every vertex and has the smallest possible total weight. A graph can have several of them.

Return a list with one entry for each edge, in the order given: 1 if that edge is in at least one MST, otherwise 0. An edge from a vertex to itself is never in a tree. Parallel edges are allowed. 1 ≤ n ≤ 100000, at most 200000 edges, and 1 ≤ w ≤ 10^9.

**Examples**

```python
edges = [[1, 2, 1], [2, 3, 1], [1, 3, 1]]
in_some_mst(3, edges)  # [1, 1, 1]
edges = [[1, 2, 1], [2, 3, 1], [1, 3, 2]]
in_some_mst(3, edges)  # [1, 1, 0]
```''',
        starter=r'''def in_some_mst(n, edges):
    ...''',
        tests=r'''assert in_some_mst(3, [[1,2,1],[2,3,1],[1,3,1]]) == [1, 1, 1]
assert in_some_mst(3, [[1,2,1],[2,3,1],[1,3,2]]) == [1, 1, 0]
assert in_some_mst(1, []) == []
assert in_some_mst(2, [[1,2,4],[1,2,4]]) == [1, 1]
assert in_some_mst(2, [[1,2,4],[1,2,5]]) == [1, 0]
assert in_some_mst(2, [[1,2,3],[1,1,1]]) == [1, 0]
assert in_some_mst(4, [[1,2,1],[2,3,1],[3,4,1],[4,1,1]]) == [1, 1, 1, 1]
assert in_some_mst(4, [[1,2,1],[2,3,2],[3,4,3],[4,1,3]]) == [1, 1, 1, 1]
assert in_some_mst(4, [[1,2,1],[2,3,2],[3,4,3],[4,1,4]]) == [1, 1, 1, 0]
assert in_some_mst(4, [[1,2,2],[2,3,2],[1,3,2],[3,4,1]]) == [1, 1, 1, 1]
assert in_some_mst(4, [[1,2,1],[3,4,1],[2,3,5],[1,4,5],[1,3,6]]) == [1, 1, 1, 1, 0]
assert in_some_mst(5, [[1,2,1],[1,2,2],[2,3,2],[3,4,2],[2,4,2],[4,5,3],[3,5,3],[1,5,9]]) == [1, 0, 1, 1, 1, 1, 1, 0]
assert in_some_mst(3, [[1,2,5],[1,2,5],[2,3,1]]) == [1, 1, 1]
seed = [11]
def rnd(m):
    seed[0] = (seed[0] * 7919 + 13) % 1000003
    return seed[0] % m
n = 2000
edges = [[1 + rnd(i - 1) if i > 1 else 1, i, 1 + rnd(30)] for i in range(2, n + 1)]
edges += [[1 + rnd(n), 1 + rnd(n), 1 + rnd(30)] for _ in range(4000)]
answer = in_some_mst(n, edges)
assert len(answer) == 5999 and sum(answer) == 2093
assert sum((i + 1) * a for i, a in enumerate(answer)) == 6217202''',
        solution=r'''def in_some_mst(n, edges):
    order = sorted(range(len(edges)), key=lambda i: edges[i][2])
    parent = list(range(n + 1))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    answer = [0] * len(edges)
    i = 0
    while i < len(order):
        j = i
        while j < len(order) and edges[order[j]][2] == edges[order[i]][2]:
            j += 1
        group = order[i:j]
        for k in group:
            answer[k] = 1 if find(edges[k][0]) != find(edges[k][1]) else 0
        for k in group:
            ra, rb = find(edges[k][0]), find(edges[k][1])
            if ra != rb:
                parent[ra] = rb
        i = j
    return answer''',
        hints=['An edge of weight w can be in an MST only if its two ends cannot already be joined by edges lighter than w.', 'Handle the edges in groups of equal weight. Decide every edge of a group first, using the components made by lighter groups.', 'Only after all edges of the group have been decided, merge their ends. If you merge while deciding, a triangle of three equal edges loses its third edge.'],
        explanation='Process the edges in increasing weight, one group of equal weights at a time. When a group starts, the union-find holds exactly the components that edges lighter than this weight can make. An edge of the group whose ends lie in different components is in some MST: the lighter edges cannot join its ends, so some tree must use an edge of this weight to cross, and this edge can be that one. An edge whose ends are already joined is in none, because a lighter path connects them and swapping would make a cheaper tree. Decide the whole group before merging any of it, since the edges of one group are alternatives of each other. Then merge the group. O(m log m) for the sort and near-linear for the rest.',
    ),
]
