// The pieces of lecture 80 (Graphs 2). Every frame comes from running the real algorithm on the lecture's own map, so the numbers on the page are the lecture's numbers.

/** The crate of the Rotten Oranges section: 2 rotten, 1 fresh, 0 empty. */
export const crate = [[2, 1, 1, 0], [1, 1, 0, 1], [0, 1, 1, 2]];

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Rot spreading through the crate one minute at a time, from every rotten orange at once. `variant` 0 keeps both rotten oranges, 1 keeps the left one only (the other
 * cell is empty), 2 keeps the right one only. A frame is the state after a minute: `when[r][c]` is the minute an orange rotted (-1 for a fresh orange or an empty cell),
 * `news` the cells that rotted in this minute, `fresh` how many fresh oranges are left. The last frame says whether anything is left over.
 */
export function spread(variant) {
  const grid = crate.map((row) => row.slice());
  if (variant === 1) grid[2][3] = 0;
  if (variant === 2) grid[0][0] = 0;
  const rows = grid.length;
  const cols = grid[0].length;
  /** @type {number[][]} */
  const when = grid.map((row) => row.map((v) => (v === 2 ? 0 : -1)));
  let fresh = grid.flat().filter((v) => v === 1).length;
  let layer = [];
  grid.forEach((row, r) => row.forEach((v, c) => { if (v === 2) layer.push([r, c]); }));
  const frames = [{ kind: 'start', minute: 0, when: when.map((row) => row.slice()), news: layer.slice(), fresh }];
  let minute = 0;
  while (layer.length) {
    const next = [];
    for (const [r, c] of layer) {
      for (const [dr, dc] of STEPS) {
        const a = r + dr;
        const b = c + dc;
        if (a < 0 || a >= rows || b < 0 || b >= cols) continue;
        if (grid[a][b] === 1 && when[a][b] === -1) {
          when[a][b] = minute + 1;
          fresh--;
          next.push([a, b]);
        }
      }
    }
    if (!next.length) break;
    minute++;
    frames.push({ kind: 'minute', minute, when: when.map((row) => row.slice()), news: next.slice(), fresh });
    layer = next;
  }
  frames.push({ kind: 'done', minute, when: when.map((row) => row.slice()), news: [], fresh, answer: fresh ? -1 : minute, grid });
  return frames;
}

/** The six stops of the cycle section: roads 1-2, 2-3, 3-4, 4-5, and with `extra` also 2-4. Stop 6 has no road. */
export function cycleMap(extra) {
  const roads = [[1, 2], [2, 3], [3, 4], [4, 5]];
  if (extra) roads.push([2, 4]);
  return { n: 6, roads };
}

function lists(n, roads) {
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v] of roads) {
    adj[u].push(v);
    adj[v].push(u);
  }
  return adj;
}

/**
 * The search of "Cycle in Undirected Graph", one frame for each start of a group and each entry of a list that is read. `kind` is `begin` (a new group starts at `u`),
 * `parent` (the entry is the road we came along), `new` (a stop not met before is marked), `clash` (a marked stop that is not the parent: a cycle) or `done` (every group
 * searched, no cycle). `reads` counts the entries read so far; the lecture's program prints the same count.
 */
export function cycleWalk(extra) {
  const { n, roads } = cycleMap(extra);
  const adj = lists(n, roads);
  const seen = Array(n + 1).fill(false);
  const parent = Array(n + 1).fill(0);
  const frames = [];
  let reads = 0;
  const snap = (kind, u, v, stack) => frames.push({ kind, u, v, reads, seen: seen.slice(), parent: parent.slice(), stack: stack.slice() });
  for (let start = 1; start <= n; start++) {
    if (seen[start]) continue;
    seen[start] = true;
    const stack = [start];
    snap('begin', start, 0, stack);
    while (stack.length) {
      const u = stack.pop();
      for (const v of adj[u]) {
        reads++;
        if (v === parent[u]) { snap('parent', u, v, stack); continue; }
        if (seen[v]) { snap('clash', u, v, stack); return { roads, frames, answer: true, clash: [u, v], reads }; }
        seen[v] = true;
        parent[v] = u;
        stack.push(v);
        snap('new', u, v, stack);
      }
    }
  }
  snap('done', 0, 0, []);
  return { roads, frames, answer: false, clash: null, reads };
}

/** The five stops of the bipartite section: a square 1-2-3-4 with a tail 4-5, and with `extra` also the road 2-4. */
export function teamMap(extra) {
  const roads = [[1, 2], [2, 3], [3, 4], [4, 1], [4, 5]];
  if (extra) roads.push([2, 4]);
  return { n: 5, roads };
}

/**
 * The two-team search of "Check Bipartite Graph" with a queue. `kind` is `begin`, `new` (a stop gets the team opposite to the one it was reached from), `ok` (a marked
 * stop on the other team) or `clash` (a road inside one team: no split exists), `done` when every road was read without a clash.
 */
export function teamWalk(extra) {
  const { n, roads } = teamMap(extra);
  const adj = lists(n, roads);
  const team = Array(n + 1).fill(0);
  const frames = [];
  let reads = 0;
  const snap = (kind, u, v, queue) => frames.push({ kind, u, v, reads, team: team.slice(), queue: queue.slice() });
  for (let start = 1; start <= n; start++) {
    if (team[start]) continue;
    team[start] = 1;
    const queue = [start];
    snap('begin', start, 0, queue);
    for (let head = 0; head < queue.length; head++) {
      const u = queue[head];
      for (const v of adj[u]) {
        reads++;
        if (team[v] === 0) {
          team[v] = 3 - team[u];
          queue.push(v);
          snap('new', u, v, queue.slice(head + 1));
        } else if (team[v] === team[u]) {
          snap('clash', u, v, queue.slice(head + 1));
          return { roads, frames, answer: false, clash: [u, v], reads };
        } else snap('ok', u, v, queue.slice(head + 1));
      }
    }
  }
  snap('done', 0, 0, []);
  return { roads, frames, answer: true, clash: null, reads };
}
