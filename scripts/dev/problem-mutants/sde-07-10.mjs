export default {
  "knight-on-chess-board": [
    ["a jump is missing", "(1, -2), (2, -1), (-1, -2), (-2, -1))", "(1, -2), (2, -1), (-1, -2), (-2, 1))"],
    ["only four of the jumps", "(1, -2), (2, -1), (-1, -2), (-2, -1))", "(1, 2), (2, 1), (-1, 2), (-2, 1))"],
    ["a one-square step in place of a jump", "(2, 1), (-1, 2)", "(1, 1), (-1, 2)"],
    ["last row is off the board", "1 <= nr <= rows", "1 <= nr < rows"],
    ["last column is off the board", "1 <= nc <= cols", "1 <= nc < cols"],
    ["table made with rows and columns swapped", "[[-1] * (cols + 1) for _ in range(rows + 1)]", "[[-1] * (rows + 1) for _ in range(cols + 1)]"],
    ["the start is counted as one move", "dist[sr][sc] = 0", "dist[sr][sc] = 1"],
    ["a stack in place of a queue", "queue.popleft()", "queue.pop()"],
    ["no answer is reported as 0", "\n    return -1", "\n    return 0"],
    ["the target row and column are swapped", "sr, sc = start\n    tr, tc = target", "sr, sc = start\n    tc, tr = target"]
  ],
  "fewest-walls-to-break": [
    ["every move costs one", "w = grid[nr][nc]", "w = 1"],
    ["the start cell is free", "dist[0][0] = grid[0][0]", "dist[0][0] = 0"],
    ["the answer is read from another corner", "return dist[rows - 1][cols - 1]", "return dist[rows - 1][0]"],
    ["only down and right", "((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1))", "((r + 1, c), (r, c + 1))"],
    ["diagonal moves", "((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1))", "((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1), (r + 1, c + 1))"],
    ["the start distance is too small to ever improve", "dist = [[rows * cols + 1] * cols for _ in range(rows)]", "dist = [[1] * cols for _ in range(rows)]"],
    ["a wall costs two", "w = grid[nr][nc]", "w = 2 * grid[nr][nc]"]
  ],
  "batches": [
    ["more than, not at least", "total[x] >= need", "total[x] > need"],
    ["strength ignored", "if find(x) == x and total[x] >= need)", "if find(x) == x)"],
    ["totals are not added", "total[a] += total[b]", "total[a] += 0"],
    ["a repeated pair adds a batch to itself", "if a != b:", "if True:"],
    ["students are counted, not batches", "if find(x) == x and total[x] >= need)", "if total[find(x)] >= need)"],
    ["the total goes to the wrong leader", "total[a] += total[b]", "total[b] += total[a]"],
    ["strengths start at zero", "total = [0] + list(strength)", "total = [0] * (n + 1)"],
    ["the pointers are cut instead of shortened", "parent[x] = parent[parent[x]]", "parent[x] = x"],
    ["labels counted from zero", "a, b = find(u), find(v)", "a, b = find(u - 1), find(v - 1)"]
  ],
  "commutable-islands": [
    ["the dearest bridges first", "key=lambda e: e[2])", "key=lambda e: e[2], reverse=True)"],
    ["no loop check", "if ra != rb:", "if True:"],
    ["sorted by an island, not the cost", "key=lambda e: e[2])", "key=lambda e: e[0])"],
    ["groups are never joined", "parent[ra] = rb", "parent[ra] = ra"],
    ["the cheapest bridge is skipped", "sorted(bridges, key=lambda e: e[2])", "sorted(bridges, key=lambda e: e[2])[1:]"],
    ["each bridge costs one", "cost += w", "cost += 1"],
    ["the last bridge is skipped", "sorted(bridges, key=lambda e: e[2])", "sorted(bridges, key=lambda e: e[2])[:-1]"]
  ],
  "construction-cost": [
    ["costs reduced before they are compared", "key=lambda e: e[2])", "key=lambda e: e[2] % 1000000007)"],
    ["a disconnected country gets a cost", "if joined == n - 1 else -1", "if True else -1"],
    ["one road too many is demanded", "joined == n - 1", "joined == n"],
    ["roads are not counted", "joined += 1", "joined += 0"],
    ["no remainder", "cost % 1000000007 if", "cost if"],
    ["the wrong modulus", "cost % 1000000007 if", "cost % 998244353 if"],
    ["no loop check", "if ru != rv:", "if True:"],
    ["the dearest roads first", "key=lambda e: e[2])", "key=lambda e: e[2], reverse=True)"],
    ["groups are never joined", "parent[ru] = rv", "parent[ru] = ru"]
  ],
  "damaged-roads": [
    ["a road that is fine is treated as missing (across)", "if across[r][c] >= 0:", "if across[r][c] > 0:"],
    ["a road that is fine is treated as missing (down)", "if down[r][c] >= 0:", "if down[r][c] > 0:"],
    ["missing roads are built (across)", "if across[r][c] >= 0:", "if across[r][c] >= -1:"],
    ["the city below is in the wrong column", "(r + 1) * cols + c))", "(r + 1) * cols + c + 1))"],
    ["one column too few", "cols = len(across[0]) + 1", "cols = len(across[0])"],
    ["never reports that cities are cut off", "if joined == rows * cols - 1 else -1", "if True else -1"],
    ["the dearest roads first", "edges.sort()", "edges.sort(reverse=True)"],
    ["each road costs one", "cost += w", "cost += 1"],
    ["groups are never joined", "parent[ra] = rb", "parent[ra] = ra"]
  ],
  "edge-in-mst": [
    ["groups are merged while they are decided", "answer[k] = 1 if find(edges[k][0]) != find(edges[k][1]) else 0", "answer[k] = 1 if find(edges[k][0]) != find(edges[k][1]) else 0\n            ra, rb = find(edges[k][0]), find(edges[k][1])\n            if ra != rb:\n                parent[ra] = rb"],
    ["the answer is inverted", "!= find(edges[k][1]) else 0", "== find(edges[k][1]) else 0"],
    ["nothing is ever merged", "                parent[ra] = rb\n        i = j", "                pass\n        i = j"],
    ["the heaviest edges first", "key=lambda i: edges[i][2])", "key=lambda i: -edges[i][2])"],
    ["one edge at a time instead of one weight", "while j < len(order) and edges[order[j]][2] == edges[order[i]][2]:", "while j < i + 1:"],
    ["only the first edge of a group is decided", "        for k in group:\n            answer[k]", "        for k in group[:1]:\n            answer[k]"]
  ]
};
