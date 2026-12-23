export default {
  "coloring-a-cycle-graph": [
    ["always two", "return 2 if n % 2 == 0 else 3", "return 2"],
    ["always three", "return 2 if n % 2 == 0 else 3", "return 3"],
    ["parity swapped", "n % 2 == 0", "n % 2 == 1"],
    ["look at n % 3", "n % 2 == 0", "n % 3 == 0"],
    ["only the smallest odd ring needs three", "n % 2 == 0", "n % 2 == 0 or n > 3"],
    ["four colours for an odd ring", "else 3", "else 4"]
  ],
  "check-bipartite-graph": [
    [
      "search only the group of stop 1",
      "for start in range(1, n + 1):",
      "for start in range(1, 2):"
    ],
    [
      "never report a clash",
      "elif team[v] == team[u]:",
      "elif False:"
    ],
    [
      "neighbours on the same team",
      "team[v] = 3 - team[u]",
      "team[v] = team[u]"
    ],
    [
      "ignore roads from a stop to itself",
      "for u, v in roads:",
      "for u, v in roads:\n        if u == v:\n            continue"
    ],
    [
      "skip the last road",
      "for u, v in roads:",
      "for u, v in roads[:-1]:"
    ],
    [
      "always true",
      "return False",
      "return True"
    ],
    [
      "only one direction of each road",
      "adj[v].append(u)",
      "pass"
    ]
  ],
  "construct-roads": [
    [
      "forget the roads that exist",
      "return sizes[1] * sizes[2] - (n - 1)",
      "return sizes[1] * sizes[2]"
    ],
    [
      "subtract n",
      "- (n - 1)",
      "- n"
    ],
    [
      "halve the pairs",
      "return sizes[1] * sizes[2] - (n - 1)",
      "return sizes[1] * sizes[2] // 2 - (n - 1)"
    ],
    [
      "count one team twice",
      "return sizes[1] * sizes[2] - (n - 1)",
      "return sizes[1] * sizes[1] - (n - 1)"
    ],
    [
      "do not count the first city",
      "sizes = [0, 1, 0]",
      "sizes = [0, 0, 0]"
    ],
    [
      "same team for neighbours",
      "team[v] = 3 - team[u]",
      "team[v] = team[u]"
    ],
    [
      "count every pair of cities",
      "return sizes[1] * sizes[2] - (n - 1)",
      "return n * (n - 1) // 2 - (n - 1)"
    ],
    [
      "only the roads of the first city",
      "for v in adj[u]:",
      "for v in adj[u][:1]:"
    ]
  ],
  "cycle-in-undirected-graph": [
    [
      "forget the parent",
      "if v == parent[u]:",
      "if False:"
    ],
    [
      "search only the group of stop 1",
      "for start in range(1, n + 1):",
      "for start in range(1, 2):"
    ],
    [
      "skip the last road",
      "for u, v in roads:",
      "for u, v in roads[:-1]:"
    ],
    [
      "always report a cycle",
      "    return False",
      "    return True"
    ],
    [
      "only one direction of each road",
      "adj[v].append(u)",
      "pass"
    ],
    [
      "never remember the parent",
      "parent[v] = u",
      "pass"
    ]
  ],
  "distance-of-nearest-cell": [
    [
      "diagonal steps",
      "for a, b in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):",
      "for a, b in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1), (r + 1, c + 1), (r - 1, c - 1), (r + 1, c - 1), (r - 1, c + 1)):"
    ],
    [
      "start from the first 1 only",
      "if grid[r][c] == 1:",
      "if grid[r][c] == 1 and not queue:"
    ],
    [
      "ones are at distance one",
      "dist[r][c] = 0",
      "dist[r][c] = 1"
    ],
    [
      "rows and columns swapped",
      "dist = [[-1] * cols for _ in range(rows)]",
      "dist = [[-1] * rows for _ in range(cols)]"
    ],
    [
      "negative index wraps round",
      "if 0 <= a < rows and 0 <= b < cols and dist[a][b] == -1:",
      "if a < rows and b < cols and dist[a][b] == -1:"
    ],
    [
      "never stop at the border row",
      "if 0 <= a < rows and 0 <= b < cols and dist[a][b] == -1:",
      "if 0 <= a < rows - 1 and 0 <= b < cols and dist[a][b] == -1:"
    ],
    [
      "distance grows by two",
      "dist[a][b] = dist[r][c] + 1",
      "dist[a][b] = dist[r][c] + 2"
    ],
    [
      "only down and right",
      "for a, b in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):",
      "for a, b in ((r + 1, c), (r, c + 1)):"
    ]
  ],
  "valid-path": [
    [
      "four moves only",
      "for dy in (-1, 0, 1):",
      "for dy in (-1, 0, 1):\n                if dx and dy:\n                    continue"
    ],
    [
      "touching the edge is allowed",
      "<= r * r:",
      "< r * r:"
    ],
    [
      "do not check the start",
      "if blocked[0][0] or blocked[x][y]:",
      "if blocked[x][y]:"
    ],
    [
      "a circle blocks its whole square",
      "if (px - cx) ** 2 + (py - cy) ** 2 <= r * r:",
      "if True:"
    ],
    [
      "a circle blocks only its centre",
      "if (px - cx) ** 2 + (py - cy) ** 2 <= r * r:",
      "if px == cx and py == cy:"
    ],
    [
      "x and y swapped in the table",
      "blocked = [[False] * (y + 1) for _ in range(x + 1)]",
      "blocked = [[False] * (x + 1) for _ in range(y + 1)]"
    ],
    [
      "square not clipped on the low side",
      "for px in range(max(0, cx - r), min(x, cx + r) + 1):",
      "for px in range(cx - r, min(x, cx + r) + 1):"
    ],
    [
      "never reach the far corner",
      "if px == x and py == y:",
      "if px == x and py == y - 1:"
    ],
    [
      "walls of the rectangle are not walls",
      "if 0 <= nx <= x and 0 <= ny <= y:",
      "if 0 <= nx <= x and 0 <= ny:"
    ],
    [
      "radius counted as diameter",
      "<= r * r:",
      "<= 4 * r * r:"
    ]
  ]
};
