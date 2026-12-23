# Day 82. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='path-in-directed-graph',
        title='Path in Directed Graph',
        topic='graphs-and-backtracking',
        module='sde-program/07-advanced-dsa-4/07-graphs-1/README.md',
        difficulty='beginner',
        description='Check whether there is a path from node 1 to node A in a directed graph.',
        statement=r'''Write `has_path(n, edges)`. There are n stations labelled 1 through n. Each pair [u, v] permits travel from u to v. Return True if station n can be reached from 1, otherwise False. Zero moves are allowed. Routes may include repeated edges, self-loops and cycles. The edge list can be in any order. Both n and the number of routes are at most 100000, with n at least one.

**Examples**

```python
has_path(4, [[1,2],[2,4]])  # True
has_path(3, [[1,2],[3,2]])  # False
```''',
        starter=r'''def has_path(n, edges):
    ...''',
        tests=r'''assert has_path(4, [[1,2],[2,4]]) == True
assert has_path(3, [[1,2],[3,2]]) == False
assert has_path(1, []) == True
assert has_path(2, []) == False
assert has_path(4, [[3,4],[2,3],[1,2]]) == True
assert has_path(5, [[1,1],[1,2],[2,1],[1,3],[3,5]]) == True
assert has_path(4, [[1,2],[1,2],[2,1],[3,4]]) == False
assert has_path(3, [[1,3]]) == True
assert has_path(4, [[4,1],[2,1],[2,4]]) == False
assert has_path(5, [[1,4],[1,2],[2,3],[3,5]]) == True
assert has_path(5, [[1,2],[2,5],[1,3]]) == True
assert has_path(5000, [[i,i+1] for i in range(1,5000)]) == True''',
        solution=r'''def has_path(n, edges):
    out = [[] for _ in range(n+1)]
    for u, v in edges:
        out[u].append(v)
    seen = {1}
    stack = [1]
    while stack:
        u = stack.pop()
        if u == n:
            return True
        for v in out[u]:
            if v not in seen:
                seen.add(v)
                stack.append(v)
    return False''',
        hints=['Which stations can you leave from 1?', 'Store each destination only under its source.', 'Mark a station as soon as you schedule it. This prevents repeated work on cycles.'],
        explanation='Group edges by departure station. Start from 1 and mark each new destination when it enters the stack. Every marked station has a route from 1. If a reachable station were missing at the end, the first missing station on its route would have a marked predecessor that should have added it. Each station enters at most once. O(n + m) time and space for m edges, including the lists.',
    ),
    P(
        slug='first-depth-first-search',
        title='First Depth First Search',
        topic='graphs-and-backtracking',
        module='sde-program/07-advanced-dsa-4/07-graphs-1/README.md',
        difficulty='intermediate',
        description='Given parent links of a tree, check whether node B is reachable from node C (DFS).',
        statement=r'''Write `reachable(parent, b, c)`. A rooted tree has nodes 1 through n. The list parent has length n. Its first entry is 1 for the root. For each node i from 2 through n there is one arrow from parent[i-1] to i. Every parent has a smaller label than its child. Return True if you can go from c to b following arrows, including zero moves. Otherwise return False. Both labels are valid and 1 ≤ n ≤ 100000.

**Examples**

```python
reachable([1,1,1,2],4,2)  # True
reachable([1,1,1,2],2,4)  # False
```''',
        starter=r'''def reachable(parent, b, c):
    ...''',
        tests=r'''assert reachable([1,1,1,2],4,2) == True
assert reachable([1,1,1,2],2,4) == False
assert reachable([1],1,1) == True
assert reachable([1,1,2],3,3) == True
assert reachable([1,1,1,2,3,4],6,2) == True
assert reachable([1,1,1,2,3,4],6,3) == False
assert reachable([1,1,1,2,3,4],6,1) == True
assert reachable([1,1,2,3],1,4) == False
assert reachable([1,1,1],3,2) == False
assert reachable([1,1,1,3,3],5,3) == True
assert reachable([1]+list(range(1,5000)),5000,2500) == True''',
        solution=r'''def reachable(parent, b, c):
    while b != c and b != 1:
        b = parent[b-1]
    return b == c''',
        hints=['Which label is the destination?', 'A forward search can start at c using lists of children.', 'Start at b instead and follow its unique chain of parents until you meet c or reach the root.'],
        explanation='Every node has a unique path from the root. A downward route from c to b exists exactly when that path passes through c. Walking up from b tests this directly. Stop at the root before reading its self reference. The walk takes O(h + 1) time for a tree of height h and O(1) extra space. Building child lists and doing DFS from c also works in O(n) time and space.',
    ),
]
