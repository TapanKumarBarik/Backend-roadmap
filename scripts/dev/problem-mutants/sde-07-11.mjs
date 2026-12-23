export default {
  "floyd-warshall-algorithm": [
    [
      "middle town in the innermost loop",
      "for k in range(n):\n        for i in range(n):\n            for j in range(n):",
      "for i in range(n):\n        for j in range(n):\n            for k in range(n):"
    ],
    [
      "last parallel road wins",
      "if w < d[u-1][v-1]:\n            d[u-1][v-1] = w",
      "d[u-1][v-1] = w"
    ],
    [
      "roads work both ways",
      "d[u-1][v-1] = w",
      "d[u-1][v-1] = d[v-1][u-1] = w"
    ],
    [
      "unreachable printed as infinity",
      "-1 if x == INF else x",
      "x"
    ],
    [
      "nonzero diagonal",
      "d[i][i] = 0",
      "d[i][i] = INF"
    ],
    [
      "wrong comparison",
      "if d[i][k] + d[k][j] < d[i][j]:",
      "if d[i][k] + d[k][j] > d[i][j]:"
    ],
    [
      "last town never a stopover",
      "for k in range(n):",
      "for k in range(n - 1):"
    ],
    [
      "first town never a stopover",
      "for k in range(n):",
      "for k in range(1, n):"
    ],
    [
      "rows and columns swapped",
      "if w < d[u-1][v-1]:\n            d[u-1][v-1] = w",
      "if w < d[v-1][u-1]:\n            d[v-1][u-1] = w"
    ]
  ],
  "sheldon-and-pair-of-cities": [
    [
      "roads work one way",
      "d[u-1][v-1] = d[v-1][u-1] = w",
      "d[u-1][v-1] = w"
    ],
    [
      "last parallel road wins",
      "if w < d[u-1][v-1]:\n            d[u-1][v-1] = d[v-1][u-1] = w",
      "d[u-1][v-1] = d[v-1][u-1] = w"
    ],
    [
      "last town never a stopover",
      "for k in range(n):",
      "for k in range(n - 1):"
    ],
    [
      "first town never a stopover",
      "for k in range(n):",
      "for k in range(1, n):"
    ],
    [
      "unreachable printed as infinity",
      "-1 if d[a-1][b-1] == INF else d[a-1][b-1]",
      "d[a-1][b-1]"
    ],
    [
      "nonzero diagonal",
      "d[i][i] = 0",
      "d[i][i] = INF"
    ],
    [
      "answers in reverse order",
      "for a, b in queries]",
      "for a, b in queries[::-1]]"
    ],
    [
      "wrong comparison",
      "if dik + dk[j] < di[j]:",
      "if dik + dk[j] > di[j]:"
    ],
    [
      "query indices not shifted",
      "d[a-1][b-1] == INF else d[a-1][b-1]",
      "d[a-1][b-1] == INF else d[a-1][b-2]"
    ]
  ],
  "shortest-distance-in-a-maze": [
    [
      "count rolls instead of cells",
      "if n and d + n < best.get((nr, nc), float('inf')):\n                best[(nr, nc)] = d + n\n                heapq.heappush(heap, (d + n, nr, nc))",
      "if n and d + 1 < best.get((nr, nc), float('inf')):\n                best[(nr, nc)] = d + 1\n                heapq.heappush(heap, (d + 1, nr, nc))"
    ],
    [
      "stop when passing the destination",
      "nr += dr\n                nc += dc\n                n += 1",
      "nr += dr\n                nc += dc\n                n += 1\n                if [nr, nc] == list(destination):\n                    break"
    ],
    [
      "walls ignored",
      "maze[nr + dr][nc + dc] == \"0\"",
      "maze[nr + dr][nc + dc] != \"9\""
    ],
    [
      "one direction missing",
      "((-1, 0), (1, 0), (0, -1), (0, 1))",
      "((-1, 0), (1, 0), (0, -1))"
    ],
    [
      "unreachable returns zero",
      "return -1",
      "return 0"
    ],
    [
      "top row is a wall",
      "0 <= nr + dr < rows",
      "0 < nr + dr < rows"
    ],
    [
      "right edge is not checked",
      "0 <= nc + dc < cols",
      "0 <= nc + dc <= cols"
    ],
    [
      "start counted as a step",
      "best = {tuple(start): 0}\n    heap = [(0, start[0], start[1])]",
      "best = {tuple(start): 1}\n    heap = [(1, start[0], start[1])]"
    ]
  ],
  "largest-distance-between-nodes-of-a-tree": [
    [
      "path must pass through the root",
      "best = max(best, top1 + top2)",
      "best = top1 + top2"
    ],
    [
      "only the deepest branch",
      "best = max(best, top1 + top2)",
      "best = max(best, top1)"
    ],
    [
      "second branch never recorded",
      "elif h > top2:",
      "elif h > 99999:"
    ],
    [
      "height off by one",
      "h = down[v] + 1",
      "h = down[v]"
    ],
    [
      "old deepest branch is lost",
      "top1, top2 = h, top1",
      "top1 = h"
    ],
    [
      "root is always node 0",
      "root = v",
      "root = 0"
    ],
    [
      "counts nodes instead of edges",
      "return best",
      "return best + 1"
    ],
    [
      "height is the second branch",
      "down[u] = top1",
      "down[u] = top2"
    ]
  ],
  "maximum-depth": [
    [
      "a value equal to the limit is lost",
      "bisect_right(rows[d], limit)",
      "bisect_left(rows[d], limit)"
    ],
    [
      "a depth past the last level crashes",
      "if d >= len(rows):",
      "if d > len(rows):"
    ],
    [
      "the value after the position",
      "rows[d][k - 1] if k else -1",
      "rows[d][k] if k else -1"
    ],
    [
      "no answer is zero",
      "if k else -1",
      "if k else 0"
    ],
    [
      "levels are not sorted",
      "sorted(values[v] for v in level)",
      "[values[v] for v in level]"
    ],
    [
      "only the first child is followed",
      "for c in kids[u]]",
      "for c in kids[u][:1]]"
    ],
    [
      "smallest value of the level",
      "rows[d][k - 1] if k else -1",
      "rows[d][0] if k else -1"
    ],
    [
      "root is always node 0",
      "root = v",
      "root = 0"
    ]
  ],
  "make-circle": [
    [
      "groups are not checked",
      "return len({find(c) for c in used}) == 1",
      "return True"
    ],
    [
      "balance is not checked",
      "if any(balance):",
      "if False:"
    ],
    [
      "second letter instead of last",
      "ord(w[-1]) - 97",
      "ord(w[1]) - 97"
    ],
    [
      "balance counts both ends as leaving",
      "balance[b] -= 1",
      "balance[b] += 1"
    ],
    [
      "sum instead of every letter",
      "if any(balance):",
      "if sum(balance) != 0:"
    ],
    [
      "words never joined",
      "parent[find(a)] = find(b)",
      "pass"
    ],
    [
      "needs at least two groups",
      "== 1",
      "== 2"
    ],
    [
      "first letter taken from the end",
      "ord(w[0]) - 97",
      "ord(w[-1]) - 97"
    ]
  ],
  "wire-the-campus": [
    [
      "zero is a free cable",
      "if c and not inside[t] and c < best[t]:",
      "if not inside[t] and c < best[t]:"
    ],
    [
      "most expensive building next",
      "best[t] < best[v]",
      "best[t] > best[v]"
    ],
    [
      "route cost instead of cable cost",
      "best[t] = c",
      "best[t] = best[v] + c"
    ],
    [
      "disconnected still returns a total",
      "if best[v] == INF:\n            return -1",
      "if best[v] == INF:\n            return total"
    ],
    [
      "start building costs one",
      "best[0] = 0",
      "best[0] = 1"
    ],
    [
      "most expensive cable only",
      "total += best[v]",
      "total = max(total, best[v])"
    ],
    [
      "never improves a remembered price",
      "c < best[t]:",
      "c < best[t] and best[t] == INF:"
    ]
  ]
};
