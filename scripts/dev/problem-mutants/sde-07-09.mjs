export default {
  "cycle-in-directed-graph": [
    ["seen means cycle", "if state[v] == 1:", "if state[v] != 0:"],
    ["finished counts as on the path", "if state[v] == 1:", "if state[v] == 2:"],
    ["skip self-loops", "v = out[u][j]", "v = out[u][j]\n            if v == u:\n                continue"],
    ["start only at job 1", "for s in range(1, n + 1):", "for s in range(1, 2):"],
    ["skip the last job", "for s in range(1, n + 1):", "for s in range(1, n):"],
    ["roads both ways", "out[u].append(v)", "out[u].append(v)\n        out[v].append(u)"],
    ["never finish a job", "state[u] = 2", "state[u] = 1"],
    ["ignore the last road of a job", "if j == len(out[u]):", "if j >= len(out[u]) - 1:"]
  ],
  "topological-sort": [
    ["queue order", "u = heapq.heappop(ready)", "u = ready.pop(0)"],
    ["largest free task first", "u = heapq.heappop(ready)", "u = max(ready)\n        ready.remove(u)"],
    ["repeated pairs count once", "waiting[v] += 1", "waiting[v] = 1"],
    ["free with one road left", "if waiting[v] == 0:", "if waiting[v] <= 1:"],
    ["miss the last task", "for v in range(1, n + 1) if waiting[v] == 0]", "for v in range(1, n) if waiting[v] == 0]"],
    ["forget to lower the count", "waiting[v] -= 1", "waiting[v] -= 0"],
    ["roads backwards", "out[u].append(v)", "out[v].append(u)"]
  ],
  "possibility-of-finishing": [
    ["off by one", "return taken == n", "return taken >= n - 1"],
    ["any course taken", "return taken == n", "return taken > 0"],
    ["miss the last course", "for c in range(1, n + 1) if waiting[c] == 0", "for c in range(1, n) if waiting[c] == 0"],
    ["only the first course freed", "for d in out[c]:", "for d in out[c][:1]:"],
    ["never lower the count", "waiting[d] -= 1", "waiting[d] -= 0"],
    ["a self prerequisite is fine", "waiting[course] += 1", "waiting[course] += (course != first)"]
  ],
  "dijkstra": [
    ["first found is final", "if d + w < dist[v]:", "if dist[v] == INF:"],
    ["two-way roads", "out[u].append((v, w))", "out[u].append((v, w))\n        out[v].append((u, w))"],
    ["unreachable as zero", "-1 if d == INF else d", "0 if d == INF else d"],
    ["ignore zero minutes", "if d + w < dist[v]:", "if w > 0 and d + w < dist[v]:"],
    ["push the road length", "heapq.heappush(heap, (dist[v], v))", "heapq.heappush(heap, (w, v))"],
    ["the source is not free", "dist[source] = 0", "dist[source] = 1"],
    ["skip the pair that set the time", "if d > dist[u]:", "if d >= dist[u]:"],
    ["only the first road of a stop", "for v, w in out[u]:", "for v, w in out[u][:1]:"]
  ],
  "reversing-edges": [
    ["a flip is free", "out[v].append((u, 1))", "out[v].append((u, 0))"],
    ["driving along costs one", "out[u].append((v, 0))", "out[u].append((v, 1))"],
    ["no flipping", "out[v].append((u, 1))", "pass"],
    ["wrong destination", "return -1 if dist[n] == INF else dist[n]", "return -1 if dist[n - 1] == INF else dist[n - 1]"],
    ["wrong start", "dist[1] = 0\n    heap = [(0, 1)]", "dist[n] = 0\n    heap = [(0, n)]"],
    ["unreachable as zero", "return -1 if dist[n] == INF else dist[n]", "return 0 if dist[n] == INF else dist[n]"],
    ["count roads, not flips", "if d + w < dist[v]:", "if dist[v] == INF:"]
  ]
};
