# Day 83. Build with scripts/dev/code-problem-builder.py.
MODULE = 'sde-program/07-advanced-dsa-4/08-graphs-2/README.md'
PROBLEMS = [
    P(
        slug='coloring-a-cycle-graph',
        title='Coloring a Cycle Graph',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='beginner',
        description='Find the minimum number of colours needed to colour a cycle graph (2 if even length, 3 if odd).',
        related=[
            {'slug': 'is-bipartite-graph', 'why': 'Two colours are enough exactly when the graph can be split into two groups.'},
        ],
        statement=r'''Write `cycle_colours(n)`. A ring road has n stops numbered 1 through n. Stop i is joined to stop i + 1, and stop n is joined to stop 1. Paint every stop with a colour so that two stops joined by a road never share a colour. Return the smallest number of colours that makes this possible.

- n is at least 3.
- n can be as large as 1,000,000,000, so you cannot paint the stops one by one.

**Examples**

```python
cycle_colours(4)  # 2
cycle_colours(5)  # 3
```''',
        starter=r'''def cycle_colours(n):
    ...''',
        tests=r'''assert cycle_colours(4) == 2
assert cycle_colours(5) == 3
assert cycle_colours(3) == 3
assert cycle_colours(6) == 2
assert cycle_colours(7) == 3
assert cycle_colours(10) == 2
assert cycle_colours(11) == 3
assert cycle_colours(100001) == 3
assert cycle_colours(1000000000) == 2
assert cycle_colours(999999999) == 3''',
        solution=r'''def cycle_colours(n):
    # walking round the ring, colours alternate; the walk closes up
    # cleanly only when the number of stops is even
    return 2 if n % 2 == 0 else 3''',
        hints=[
            'Paint stop 1 with colour A. What colour can stop 2 have if you want to use as few colours as possible?',
            'Going round the ring, the colours alternate A, B, A, B. Where does the walk meet stop 1 again, and what colour does the last stop need?',
            'When n is odd the last stop touches a B and an A, so two colours cannot work, but three always can: give the last stop a third colour.',
        ],
        explanation=r'''**The idea.** With two colours there is no choice: once stop 1 is A, stop 2 must be B, stop 3 must be A, and so on. Stop i gets A when i is odd and B when i is even. The ring closes when stop n meets stop 1. If n is even, stop n is B and stop 1 is A, so the closing road is fine and two colours work. If n is odd, stop n would be A, the same colour as stop 1, so two colours fail on every odd ring.

**Three always suffices.** For odd n give stops 1 to n - 1 the alternating A, B colours (stop n - 1 is B) and give stop n a third colour C. It touches B and A, never C. One colour is impossible because every stop has a neighbour.

**Cost.** One remainder: O(1) time and space. Painting the stops is only needed to see the pattern.

**Usual mistakes.** Answering 2 for every cycle, or looking at n % 3. The parity of n is the only thing that matters. A two-colouring of a graph exists exactly when it has no cycle of odd length, which is what the next problems build on.''',
    ),
    P(
        slug='check-bipartite-graph',
        title='Check Bipartite Graph',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        description='Check whether an undirected graph is bipartite.',
        related=[
            {'slug': 'is-bipartite-graph', 'why': 'The same question with an adjacency list and nodes numbered from 0.'},
            {'slug': 'coloring-a-cycle-graph', 'why': 'A ring is two-colourable exactly when it has an even number of stops.'},
        ],
        statement=r'''Write `is_bipartite(n, roads)`. There are n stops numbered 1 through n. Each pair [u, v] in `roads` is a two-way road between u and v. Return True if the stops can be split into two teams so that every road joins stops of different teams, and False if no such split exists.

- The map may fall apart into several separate groups, and some stops may have no road at all.
- The same road can be listed more than once.
- A road can join a stop to itself, which can never join two different teams.
- 1 ≤ n ≤ 100,000 and there are at most 300,000 roads, so the search must not use recursion deeper than a few hundred levels.

**Examples**

```python
is_bipartite(4, [[1,2],[2,3],[3,4],[4,1]])
# True: teams {1, 3} and {2, 4}
is_bipartite(3, [[1,2],[2,3],[3,1]])
# False: a triangle
```''',
        starter=r'''def is_bipartite(n, roads):
    ...''',
        tests=r'''def ring(n):
    return [[i, i % n + 1] for i in range(1, n + 1)]
assert is_bipartite(4, [[1,2],[2,3],[3,4],[4,1]]) == True
assert is_bipartite(3, [[1,2],[2,3],[3,1]]) == False
assert is_bipartite(1, []) == True
assert is_bipartite(5, []) == True
assert is_bipartite(2, [[1,1]]) == False
assert is_bipartite(3, [[1,2],[3,1]]) == True
assert is_bipartite(3, [[2,3],[2,3],[3,2]]) == True
assert is_bipartite(5, [[1,2],[3,4],[4,5],[5,3]]) == False
assert is_bipartite(7, [[1,2],[2,3],[3,4],[4,1],[5,6],[6,7]]) == True
assert is_bipartite(5, [[1,2],[2,3],[3,4],[4,1],[4,5]]) == True
assert is_bipartite(5, [[1,2],[2,3],[3,4],[4,1],[4,5],[2,4]]) == False
assert is_bipartite(6, [[i, j] for i in (1,2,3) for j in (4,5,6)]) == True
assert is_bipartite(4, [[i, j] for i in range(1,5) for j in range(i+1,5)]) == False
assert is_bipartite(6, [[5,4],[4,3],[3,2],[2,1],[6,6]]) == False
assert is_bipartite(100000, [[i, i + 1] for i in range(1, 100000)]) == True
assert is_bipartite(100000, ring(100000)) == True
assert is_bipartite(99999, ring(99999)) == False''',
        solution=r'''from collections import deque


def is_bipartite(n, roads):
    adj = [[] for _ in range(n + 1)]
    for u, v in roads:
        adj[u].append(v)
        adj[v].append(u)
    team = [0] * (n + 1)              # 0 = not met yet, otherwise 1 or 2
    for start in range(1, n + 1):     # every separate group needs a search
        if team[start]:
            continue
        team[start] = 1
        queue = deque([start])
        while queue:
            u = queue.popleft()
            for v in adj[u]:
                if team[v] == 0:
                    team[v] = 3 - team[u]      # forced onto the other team
                    queue.append(v)
                elif team[v] == team[u]:
                    return False               # a road inside one team
    return True''',
        hints=[
            'Put stop 1 on team 1. Which team must each of its neighbours be on? And their neighbours?',
            'Search the map and give every newly met stop the team opposite to the stop you reached it from. A neighbour that already has a team is not a problem unless the team is the same as yours.',
            'The map can have several groups: start a fresh search from every stop that still has no team. A road from a stop to itself is a clash, and the search finds it because the neighbour has your own team.',
        ],
        explanation=r'''**The idea.** Fix the team of one stop and the team of every stop reachable from it is forced: the neighbours of a team-1 stop must be team 2, their neighbours team 1, and so on. So a search does not guess, it deduces. The map is bipartite exactly when no road ever joins two stops that the search put on the same team.

**Why it is enough.** A clash means two stops u and v with a road between them and the same team. Both teams were deduced from the same start, so the two routes from the start have the same parity and the roads joined together form an odd cycle, which no split can fix. If the search ends with no clash, the teams it wrote down are a valid split.

**Several groups.** Stops that cannot be reached from stop 1 form their own groups. Each group is independent, so begin a new search at every stop that is still unmet. Forgetting this is the usual bug: the first group is fine and a later group has the odd cycle.

**Cost.** Each stop is queued once and each road is read twice: O(n + m) time and O(n + m) space. A queue (or an explicit stack) avoids the recursion limit on a ring of 100,000 stops.

**Usual mistakes.** Starting only at stop 1; marking a stop when it is taken out of the queue instead of when it is put in; treating a repeated road as a problem (it joins the same two teams again, which is fine) while forgetting that a road from a stop to itself always is.''',
    ),
    P(
        slug='construct-roads',
        title='Construct Roads',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='beginner',
        description='Count the extra roads that can be added to a tree while keeping it bipartite.',
        related=[
            {'slug': 'check-bipartite-graph', 'why': 'The map must still split into two teams after the new roads.'},
        ],
        statement=r'''Write `extra_roads(n, roads)`. A kingdom has n cities numbered 1 through n and n - 1 two-way roads. Every city can be reached from every other one, and there is only one route between two cities (the roads form a tree). The king wants to build new two-way roads. A new road joins two different cities that are not already joined by a road, and no pair of cities gets two roads. After the building, the cities must still be splittable into two teams so that every road, old or new, joins cities of different teams.

Return the largest number of new roads the king can build.

- 1 ≤ n ≤ 100,000.
- The roads are listed in any order.

**Examples**

```python
extra_roads(4, [[1,2],[2,3],[3,4]])  # 1
extra_roads(5, [[1,2],[1,3],[1,4],[1,5]])
# 0: a new road between two leaves makes a triangle
```''',
        starter=r'''def extra_roads(n, roads):
    ...''',
        tests=r'''assert extra_roads(4, [[1,2],[2,3],[3,4]]) == 1
assert extra_roads(5, [[1,2],[1,3],[1,4],[1,5]]) == 0
assert extra_roads(1, []) == 0
assert extra_roads(2, [[1,2]]) == 0
assert extra_roads(3, [[1,2],[2,3]]) == 0
assert extra_roads(7, [[1,2],[1,3],[1,4],[4,5],[4,6],[6,7]]) == 6
assert extra_roads(6, [[6,5],[5,4],[4,3],[3,2],[2,1]]) == 4
assert extra_roads(8, [[5,8],[2,5],[8,1],[3,2],[6,3],[7,6],[4,7]]) == 9
assert extra_roads(6, [[3,1],[3,2],[3,4],[4,5],[4,6]]) == 4
assert extra_roads(100000, [[i, i + 1] for i in range(1, 100000)]) == 2499900001
assert extra_roads(100000, [[1, i] for i in range(2, 100001)]) == 0
assert extra_roads(100000, [[i // 2, i] for i in range(2, 100001)]) == 2460083901''',
        solution=r'''from collections import deque


def extra_roads(n, roads):
    adj = [[] for _ in range(n + 1)]
    for u, v in roads:
        adj[u].append(v)
        adj[v].append(u)
    team = [0] * (n + 1)
    team[1] = 1
    sizes = [0, 1, 0]                 # sizes[t] = cities on team t
    queue = deque([1])
    while queue:
        u = queue.popleft()
        for v in adj[u]:
            if team[v] == 0:
                team[v] = 3 - team[u]
                sizes[team[v]] += 1
                queue.append(v)
    # every pair on opposite teams could hold a road; n - 1 already do
    return sizes[1] * sizes[2] - (n - 1)''',
        hints=[
            'A tree has no odd cycle, so its cities split into two teams in exactly one way (up to swapping the names). Which team does each city belong to?',
            'A new road between two cities of the same team makes an odd cycle with the tree path between them. A new road between cities of different teams keeps the split valid, and all of them can be built together.',
            'Count the pairs of cities on opposite teams: a times b. Then remove the n - 1 pairs that already have a road.',
        ],
        explanation=r'''**The idea.** The tree has no cycle at all, so it splits into two teams in exactly one way: colour the cities alternately going out from city 1. Let a cities be on one team and b on the other, a + b = n.

**Which roads are safe.** A new road between two cities of the same team closes a cycle with the tree path between them, and that path has an even number of roads, so the cycle is odd. No split works any more. A new road between cities of opposite teams keeps the same split valid, and you can build all of them at once because every road still joins different teams.

**Count.** There are a * b pairs on opposite teams. The n - 1 roads of the tree are among them (a tree road always joins opposite teams), so the answer is a * b - (n - 1). A star has a = 1, b = n - 1 and the answer is 0.

**Cost.** One search to colour the tree: O(n). Testing every missing pair with a bipartite check would be O(n^2) checks of O(n) each.

**Usual mistakes.** Forgetting to subtract the roads that already exist; counting a * b / 2; using the number of cities on one team only; assuming city 1 is a leaf or that the roads come in parent-first order. The answer can reach about 2.5 billion, which is no problem in Python and needs a 64-bit integer in other languages.''',
    ),
    P(
        slug='cycle-in-undirected-graph',
        title='Cycle in Undirected Graph',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='beginner',
        description='Detect a cycle in an undirected graph.',
        related=[
            {'slug': 'check-bipartite-graph', 'why': 'A cycle of odd length is what stops a graph from being two-colourable.'},
            {'slug': 'number-of-islands', 'why': 'The same marking rule, on a grid.'},
        ],
        statement=r'''Write `has_cycle(n, roads)`. There are n stops numbered 1 through n. Each pair [u, v] in `roads` is a two-way road between u and v. Return True if you can leave some stop, follow roads without using the same road twice, and arrive back at the stop you started from. Return False otherwise.

- No road joins a stop to itself, and no pair of stops is listed twice.
- The map may fall apart into several groups, and the cycle can be in any of them.
- 1 ≤ n ≤ 100,000 and there are at most 100,000 roads. Do not use deep recursion.

**Examples**

```python
has_cycle(3, [[1,2],[2,3],[3,1]])  # True
has_cycle(3, [[1,2],[2,3]])        # False
```''',
        starter=r'''def has_cycle(n, roads):
    ...''',
        tests=r'''assert has_cycle(3, [[1,2],[2,3],[3,1]]) == True
assert has_cycle(3, [[1,2],[2,3]]) == False
assert has_cycle(2, [[1,2]]) == False
assert has_cycle(3, [[1,2],[3,1]]) == False
assert has_cycle(1, []) == False
assert has_cycle(4, []) == False
assert has_cycle(4, [[1,2],[2,3],[3,4],[4,1]]) == True
assert has_cycle(5, [[1,2],[3,4],[4,5],[5,3]]) == True
assert has_cycle(4, [[2,3],[3,4],[4,2]]) == True
assert has_cycle(5, [[1,2],[2,3],[3,4],[4,5],[5,3]]) == True
assert has_cycle(7, [[1,2],[1,3],[1,4],[4,5],[4,6],[6,7]]) == False
assert has_cycle(7, [[1,2],[1,3],[1,4],[4,5],[4,6],[6,7],[5,6]]) == True
assert has_cycle(10, [[1,2],[2,3],[3,4],[5,6],[6,7],[8,9],[9,10]]) == False
assert has_cycle(100000, [[i, i + 1] for i in range(1, 100000)]) == False
assert has_cycle(100000, [[i, i % 100000 + 1] for i in range(1, 100001)]) == True''',
        solution=r'''def has_cycle(n, roads):
    adj = [[] for _ in range(n + 1)]
    for u, v in roads:
        adj[u].append(v)
        adj[v].append(u)
    seen = [False] * (n + 1)
    parent = [0] * (n + 1)
    for start in range(1, n + 1):     # every group needs its own search
        if seen[start]:
            continue
        seen[start] = True
        stack = [start]
        while stack:
            u = stack.pop()
            for v in adj[u]:
                if v == parent[u]:
                    continue          # the road we just came along
                if seen[v]:
                    return True       # reached by another way: a cycle
                seen[v] = True
                parent[v] = u
                stack.append(v)
    return False''',
        hints=[
            'Search the map and mark each stop when you first meet it. What does it mean if you reach a stop that is already marked?',
            'Careful: the stop you came from is always marked, and that is just the road you walked along. Remember each stop\'s parent and ignore it.',
            'Any other marked neighbour means a second route to it, so the two routes together close a cycle. Start a search in every group, not only at stop 1. A map with a cycle has more roads than a forest on the same stops could have.',
        ],
        explanation=r'''**The idea.** Search the map and record, for each stop, the stop it was first reached from (its parent). The roads that discovered a new stop form a forest, with no cycle. Any other road leads from a stop to a stop that was already reached some other way, and the road together with the two tree routes forms a cycle. So: a marked neighbour that is not your parent means a cycle.

**The parent matters.** Every road you walk along leads back to a marked stop, namely the one you came from. Without the parent test every map with a road would be reported as having a cycle. Because the map has no repeated roads, skipping the parent skips exactly the road you used.

**Several groups.** The cycle may sit in a group that stop 1 never reaches, so a new search starts at every unmarked stop.

**Cost.** Each stop is stacked once and each road is read twice: O(n + m) time and O(n + m) space. A stack instead of recursion keeps a path of 100,000 stops from overflowing the call stack.

**A second way to see it.** A forest on n stops with g groups has exactly n - g roads, and every extra road closes a cycle. So the map has a cycle exactly when the number of roads is larger than n - g, where g counts the groups.

**Usual mistakes.** Starting only at stop 1; forgetting the parent; marking a stop only when it is taken off the stack, which lets two stops both stack the same neighbour.''',
    ),
    P(
        slug='distance-of-nearest-cell',
        title='Distance of nearest cell',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        description='For every cell of a binary matrix, find the distance to the nearest 1 (multi-source BFS).',
        related=[
            {'slug': 'rotting-oranges', 'why': 'The same search with several starting cells, where the answer is the largest distance.'},
            {'slug': 'shortest-path-in-a-grid', 'why': 'A grid search from one cell.'},
        ],
        statement=r'''Write `nearest_one(grid)`. The grid is a rectangle of 0s and 1s. Return a grid of the same size whose cell (r, c) holds the smallest number of up, down, left or right steps you need to go from (r, c) to a cell that contains 1. A cell that contains 1 has distance 0. You may walk through any cell, including cells that contain 0.

- The grid contains at least one 1 and has between 1 and 40,000 cells; its rows and columns are not necessarily equal.
- Return a new grid. The tests compare it with the expected grid.

**Examples**

```python
nearest_one([[0,0,0,1],
             [0,0,0,0],
             [1,0,0,0]])
# [[2,2,1,0],
#  [1,2,2,1],
#  [0,1,2,2]]
nearest_one([[1]])  # [[0]]
```''',
        starter=r'''def nearest_one(grid):
    ...''',
        tests=r'''def valid_distances(grid, got):
    # a grid of distances is right exactly when: 1s are 0, nothing else
    # is 0, neighbours differ by at most 1, and every other cell has a
    # neighbour that is one step closer
    rows, cols = len(grid), len(grid[0])
    assert len(got) == rows and all(len(row) == cols for row in got), 'wrong shape'
    for r in range(rows):
        for c in range(cols):
            assert (got[r][c] == 0) == (grid[r][c] == 1), 'zero at (%d, %d)' % (r, c)
            closer = False
            for a, b in ((r+1, c), (r-1, c), (r, c+1), (r, c-1)):
                if 0 <= a < rows and 0 <= b < cols:
                    assert abs(got[a][b] - got[r][c]) <= 1, 'jump at (%d, %d)' % (r, c)
                    closer = closer or got[a][b] == got[r][c] - 1
            assert got[r][c] == 0 or closer, 'no way down from (%d, %d)' % (r, c)
    return True
assert nearest_one([[0,0,0,1],[0,0,0,0],[1,0,0,0]]) == [[2,2,1,0],[1,2,2,1],[0,1,2,2]]
assert nearest_one([[1]]) == [[0]]
assert nearest_one([[0,0,1]]) == [[2,1,0]]
assert nearest_one([[0],[0],[1],[0]]) == [[2],[1],[0],[1]]
assert nearest_one([[1,1],[1,1]]) == [[0,0],[0,0]]
assert nearest_one([[1,0,0],[0,0,0],[0,0,0],[0,0,0]]) == [[0,1,2],[1,2,3],[2,3,4],[3,4,5]]
assert nearest_one([[0,0,0,0,0],[0,0,1,0,0],[0,0,0,0,0]]) == [[3,2,1,2,3],[2,1,0,1,2],[3,2,1,2,3]]
assert nearest_one([[0,0,0],[0,0,0],[0,0,0],[0,0,1]]) == [[5,4,3],[4,3,2],[3,2,1],[2,1,0]]
wide = [[0] * 200 for _ in range(200)]
wide[0][0] = 1
assert valid_distances(wide, nearest_one(wide))
assert nearest_one(wide)[199][199] == 398
dots = [[1 if (r * 200 + c) % 7 == 3 else 0 for c in range(200)] for r in range(200)]
assert valid_distances(dots, nearest_one(dots))''',
        solution=r'''from collections import deque


def nearest_one(grid):
    rows, cols = len(grid), len(grid[0])
    dist = [[-1] * cols for _ in range(rows)]
    queue = deque()
    for r in range(rows):             # every 1 starts the search at once
        for c in range(cols):
            if grid[r][c] == 1:
                dist[r][c] = 0
                queue.append((r, c))
    while queue:
        r, c = queue.popleft()
        for a, b in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= a < rows and 0 <= b < cols and dist[a][b] == -1:
                dist[a][b] = dist[r][c] + 1
                queue.append((a, b))
    return dist''',
        hints=[
            'For one cell you could scan the whole grid for 1s. That repeats the same work for every cell. Can you do all the cells together?',
            'Breadth-first search visits cells in order of distance from its start. Put every cell that holds a 1 in the queue before the search begins, each with distance 0.',
            'Mark a cell with its distance when you put it in the queue, and only enqueue neighbours that have no distance yet. Check the bounds before reading a neighbour: a negative index wraps round to the other side in Python.',
        ],
        explanation=r'''**The idea.** The distance of a cell is the number of steps to the *nearest* 1. A breadth-first search from one cell finds distances in layers: distance 0, then 1, then 2. Start the search from all the 1s at once (a multi-source search): put them all in the queue with distance 0 and run the ordinary loop. Layer k of this search is exactly the set of cells whose nearest 1 is k steps away, because a cell is reached the first time any 1 reaches it, and the first time is the shortest one.

**Why not one search per 1.** Searching from every 1 separately and keeping the smallest value works but costs (number of 1s) times (number of cells). The slow idea of measuring every cell against every 1 is the same product. With 2,000 ones on a 200 by 200 grid that is 80 million measurements; one multi-source search reads each cell once.

**Cost.** Every cell is queued once and looks at 4 neighbours: O(rows * cols) time and space.

**Walking through zeros.** Nothing blocks a path in this problem, so the answer equals |r - a| + |c - b| for the nearest 1 at (a, b). The search is the way to find the nearest 1 for all cells at once; when some cells are walls (Rotten Oranges has empty cells) only the search gives the right distances.

**Usual mistakes.** Starting the search from the first 1 only; marking cells when they leave the queue; allowing diagonal steps; swapping rows and columns on a grid that is not square; letting a negative index wrap round in Python.''',
    ),
    P(
        slug='valid-path',
        title='Valid Path',
        topic='graphs-and-backtracking',
        module=MODULE,
        difficulty='intermediate',
        description='Check whether you can go from (0,0) to (x,y) in a rectangle without touching any circle.',
        related=[
            {'slug': 'number-of-islands', 'why': 'Another graph that is never written down: the neighbours of a cell come from a rule.'},
            {'slug': 'rotting-oranges', 'why': 'A grid search with blocked cells.'},
        ],
        statement=r'''Write `valid_path(x, y, r, circles)`. A rectangle has its lower left corner at (0, 0) and its upper right corner at (x, y). You may stand only on points with whole-number coordinates inside the rectangle, borders included. `circles` is a list of centres [cx, cy] of circles that all have radius r. A point is blocked if it lies inside a circle or on its edge, that is if (px - cx)² + (py - cy)² ≤ r². In one move you go from a point to any of its 8 neighbours (up, down, left, right and the four diagonals) as long as the new point is inside the rectangle and not blocked. Return True if you can get from (0, 0) to (x, y), and False otherwise. If either of those two points is blocked the answer is False.

- 0 ≤ x, y ≤ 100, 1 ≤ r ≤ 100 and there are at most 1,000 circles. Every centre lies inside the rectangle.

**Examples**

```python
valid_path(6, 4, 1, [[3,0],[3,4]])        # True
valid_path(6, 4, 1, [[3,0],[3,4],[3,2]])  # False
```''',
        starter=r'''def valid_path(x, y, r, circles):
    ...''',
        tests=r'''assert valid_path(6, 4, 1, [[3,0],[3,4]]) == True
assert valid_path(6, 4, 1, [[3,0],[3,4],[3,2]]) == False
assert valid_path(0, 0, 1, []) == True
assert valid_path(3, 3, 1, [[0,0]]) == False
assert valid_path(3, 3, 1, [[3,3]]) == False
assert valid_path(2, 2, 1, [[1,1]]) == False
assert valid_path(4, 0, 1, [[2,0]]) == False
assert valid_path(3, 3, 1, [[0,2],[2,0]]) == True
assert valid_path(5, 5, 100, [[2,2]]) == False
assert valid_path(8, 4, 1, [[4,0],[4,4]]) == True
assert valid_path(8, 3, 1, [[4,0],[4,2]]) == False
assert valid_path(10, 10, 2, [[0,10],[3,9],[6,8]]) == True
assert valid_path(10, 10, 2, [[0,10],[3,9],[6,8],[9,7]]) == False
assert valid_path(100, 100, 3, [[10 * k, 5 + 10 * j] for k in range(10) for j in range(10)]) == True
assert valid_path(100, 100, 5, [[10 * k, 50] for k in range(11)]) == False
assert valid_path(100, 100, 5, [[10 * k, 50] for k in range(10)]) == True
assert valid_path(100, 100, 2, [[(37 * i) % 101, (53 * i) % 101] for i in range(1000)]) == False''',
        solution=r'''from collections import deque


def valid_path(x, y, r, circles):
    blocked = [[False] * (y + 1) for _ in range(x + 1)]
    for cx, cy in circles:            # a circle marks only its own square
        for px in range(max(0, cx - r), min(x, cx + r) + 1):
            for py in range(max(0, cy - r), min(y, cy + r) + 1):
                if (px - cx) ** 2 + (py - cy) ** 2 <= r * r:
                    blocked[px][py] = True
    if blocked[0][0] or blocked[x][y]:
        return False
    seen = [[False] * (y + 1) for _ in range(x + 1)]
    seen[0][0] = True
    queue = deque([(0, 0)])
    while queue:
        px, py = queue.popleft()
        if px == x and py == y:
            return True
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                nx, ny = px + dx, py + dy
                if 0 <= nx <= x and 0 <= ny <= y:
                    if not seen[nx][ny] and not blocked[nx][ny]:
                        seen[nx][ny] = True
                        queue.append((nx, ny))
    return False''',
        hints=[
            'Think of every allowed point as a stop and every legal move as a road. You never have to write the roads down: the 8 neighbours of a point follow from its coordinates.',
            'First decide which points are blocked, once, in a table. Then run an ordinary breadth-first (or depth-first) search from (0, 0) that skips blocked and already seen points.',
            'To fill the table quickly, let each circle mark only the points of the square around its centre instead of asking every circle about every point. Touching the edge counts, so use ≤.',
        ],
        explanation=r'''**The idea.** The rectangle is a graph you never write down. Its vertices are the free whole-number points and its edges are the 8 moves, so a search can ask "which neighbours does this point have?" by adding -1, 0 or 1 to each coordinate. The answer is True exactly when (0, 0) can reach (x, y) in that graph.

**Blocked points.** Decide once which points lie within r of a centre. A search that asks every circle each time it looks at a point repeats the same test up to 8 times for every blocked point. A table that tests each of the (x + 1)(y + 1) points against each circle does it once, which is about 10 million tests for 1,000 circles on a 101 by 101 grid. Letting each circle mark only the (2r + 1)² points around its centre costs at most 1,000 * (2r + 1)² tests, far fewer when r is small.

**Search.** Mark a point when it is put in the queue, so that each point enters once. At most 8 neighbours per point give O(x * y) time after the table is built.

**Details the tests check.** A point exactly r away is blocked (≤, not <). A path may squeeze diagonally between two blocked points that touch only at a corner. The start or the end being blocked gives False, even if the rest is free. A circle can reach beyond the rectangle; clip its square to 0..x and 0..y, or negative indexes will wrap round in Python and block the wrong points.

**Usual mistakes.** Using 4 moves; < instead of ≤; painting the whole square and not only the circle; swapping x and y in the table.''',
    ),
]
