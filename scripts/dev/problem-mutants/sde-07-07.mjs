export default {
  "path-in-directed-graph": [
    [
      "reverse all arrows",
      "out[u].append(v)",
      "out[v].append(u)"
    ],
    [
      "wrong start",
      "stack = [1]",
      "stack = [n]"
    ],
    [
      "treat as two-way",
      "out[u].append(v)",
      "out[u].append(v)\n        out[v].append(u)"
    ],
    [
      "only first neighbor",
      "in out[u]:",
      "in out[u][:1]:"
    ],
    [
      "reject zero length",
      "seen = {1}",
      "if n == 1: return False\n    seen = {1}"
    ],
    [
      "stop at dead end",
      "if u == n:",
      "if not out[u] and u != n: return False\n        if u == n:"
    ],
    [
      "skip last edge",
      "in edges:",
      "in edges[:-1]:"
    ]
  ],
  "first-depth-first-search": [
    [
      "reverse the query",
      "while b != c and b != 1:",
      "b, c = c, b\n    while b != c and b != 1:"
    ],
    [
      "skip the first branch",
      "return b == c",
      "return b == c and c != 2"
    ],
    [
      "only direct children",
      "while b != c and b != 1:",
      "if b != c and b != 1:"
    ],
    [
      "assume sorted means reachable",
      "return b == c",
      "return b == c or c > 1"
    ],
    [
      "root unreachable",
      "return b == c",
      "return b == c and c != 1"
    ],
    [
      "reject same node",
      "while b != c and b != 1:",
      "if b == c: return False\n    while b != c and b != 1:"
    ],
    [
      "skip a parent",
      "parent[b-1]",
      "parent[b-2]"
    ]
  ]
};
