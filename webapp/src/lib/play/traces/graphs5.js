// The traces behind the Graphs 5 pieces: the six towns and ten cables of the lecture (Kruskal and Prim), the five towns of the Floyd-Warshall example, and the rolling
// maze. Every frame comes from running the algorithm; graphs5.test.js checks them against the numbers the lecture prints.

/** [town, town, price]; the towns are 1 to 6. */
export const CABLES = [[1, 2, 6], [1, 3, 1], [1, 4, 5], [2, 3, 5], [2, 5, 3], [3, 4, 5], [3, 5, 6], [3, 6, 4], [4, 6, 2], [5, 6, 6]];
const TOWNS = 6;

const label = (i) => CABLES[i][0] + '-' + CABLES[i][1];

/**
 * Kruskal on the lecture's cables: cheapest first, take a cable when it joins two groups.
 * @returns {{ taken: number[], rejected: number[], current: number | null, groups: number[][], total: number, note: string }[]}
 */
export function kruskalFrames() {
  const order = CABLES.map((c, i) => i).sort((a, b) => CABLES[a][2] - CABLES[b][2] || a - b);
  const group = Array.from({ length: TOWNS + 1 }, (_, i) => i);
  const taken = [];
  const rejected = [];
  let total = 0;
  const groups = () => {
    const by = new Map();
    for (let t = 1; t <= TOWNS; t++) by.set(group[t], [...(by.get(group[t]) || []), t]);
    return [...by.values()];
  };
  const frames = [{ taken: [], rejected: [], current: null, groups: groups(), total: 0, note: 'Six towns start as six groups. Sort the ten cables by price, cheapest first.' }];
  for (const i of order) {
    if (taken.length === TOWNS - 1) break;
    const [a, b, w] = CABLES[i];
    if (group[a] === group[b]) {
      rejected.push(i);
      frames.push({ taken: [...taken], rejected: [...rejected], current: i, groups: groups(), total, note: `Cable ${label(i)} (${w}): towns ${a} and ${b} are already in one group. Skip it, it would close a cycle.` });
    } else {
      const old = group[a];
      for (let t = 1; t <= TOWNS; t++) if (group[t] === old) group[t] = group[b];
      taken.push(i);
      total += w;
      frames.push({ taken: [...taken], rejected: [...rejected], current: i, groups: groups(), total, note: `Cable ${label(i)} (${w}): it joins two groups. Take it. Total ${total}.` });
    }
  }
  frames.at(-1).note += ' Five cables join six towns, so stop.';
  return frames;
}

/**
 * Prim on the same cables from town 1: always take the cheapest cable that leaves the tree.
 * @returns {{ inside: number[], taken: number[], candidates: number[], current: number | null, total: number, note: string }[]}
 */
export function primFrames() {
  const inside = new Set([1]);
  const taken = [];
  let total = 0;
  const crossing = () => CABLES.map((c, i) => i).filter((i) => inside.has(CABLES[i][0]) !== inside.has(CABLES[i][1]));
  const frames = [{ inside: [1], taken: [], candidates: crossing(), current: null, total: 0, note: 'Start with town 1 alone. The cables that leave the tree are the candidates.' }];
  while (inside.size < TOWNS) {
    const candidates = crossing();
    const pick = candidates.reduce((best, i) => (CABLES[i][2] < CABLES[best][2] ? i : best), candidates[0]);
    const [a, b, w] = CABLES[pick];
    const added = inside.has(a) ? b : a;
    inside.add(added);
    taken.push(pick);
    total += w;
    frames.push({ inside: [...inside], taken: [...taken], candidates: crossing(), current: pick, total, note: `Of ${candidates.length} candidates the cheapest is ${label(pick)} (${w}). Town ${added} joins the tree. Total ${total}.` });
  }
  return frames;
}

/** The five towns and five two-way roads of the lecture's all-pairs example. */
export const ROADS = [[1, 2, 4], [2, 3, 3], [1, 3, 9], [3, 4, 2], [2, 4, 8]];
export const ROAD_TOWNS = 5;

/**
 * Floyd-Warshall: one frame per round. Frame k holds the table when towns 1 to k may be used as stopovers.
 * @returns {{ k: number, d: number[][], changed: [number, number, number, number][], note: string }[]}
 */
export function floydFrames() {
  const n = ROAD_TOWNS;
  const d = Array.from({ length: n + 1 }, () => Array(n + 1).fill(Infinity));
  for (let i = 1; i <= n; i++) d[i][i] = 0;
  for (const [a, b, w] of ROADS) {
    d[a][b] = Math.min(d[a][b], w);
    d[b][a] = Math.min(d[b][a], w);
  }
  const copy = () => d.slice(1).map((row) => row.slice(1));
  const frames = [{ k: 0, d: copy(), changed: [], note: 'Round 0: only direct roads. Town 5 has none, so its row and column stay empty.' }];
  for (let k = 1; k <= n; k++) {
    const changed = [];
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= n; j++) {
        if (d[i][k] + d[k][j] < d[i][j]) {
          changed.push([i, j, d[i][j], d[i][k] + d[k][j]]);
          d[i][j] = d[i][k] + d[k][j];
        }
      }
    }
    const pairs = changed.filter(([i, j]) => i < j);
    const say = pairs.map(([i, j, before, after]) => `${i}-${j}: ${before === Infinity ? 'no route' : before} → ${after}`).join('; ');
    frames.push({ k, d: copy(), changed, note: `Round ${k}: town ${k} may be a stopover. ` + (pairs.length ? `Better routes: ${say}.` : 'No pair gets cheaper.') });
  }
  return frames;
}

/** The maze of the lecture: 0 open, 1 wall. The ball starts at the top right and must stop at the cell marked G. */
export const MAZE = ['001100', '000000', '000001', '001000', '000010'];
export const START = [0, 5];
export const GOAL = [4, 3];
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/** Rolls from (r, c) in direction (dr, dc) until the next cell is a wall or the edge. */
export function roll(r, c, dr, dc) {
  let n = 0;
  while (MAZE[r + dr]?.[c + dc] === '0') {
    r += dr;
    c += dc;
    n++;
  }
  return { r, c, n };
}

/**
 * Walks the maze two ways. 'cells' is Dijkstra with a heap: the closest stop is settled next and a roll costs the cells it covers. 'rolls' is a queue: the stop with the fewest
 * rolls is served next, and the route it finds is measured in cells afterwards.
 * @param {'cells' | 'rolls'} mode
 * @returns {{ settled: { r: number, c: number, d: number }[], current: { r: number, c: number, d: number } | null, moves: { from: number[], to: number[], n: number }[], route: number[][], note: string }[]}
 */
export function mazeFrames(mode) {
  const key = (r, c) => r + ',' + c;
  const dist = new Map([[key(...START), 0]]);
  const parent = new Map();
  const todo = [{ r: START[0], c: START[1], d: 0 }];
  const settled = [];
  const frames = [{ settled: [], current: null, moves: [], route: [], note: mode === 'cells' ? 'The ball waits at S. A roll is one move, but it costs the cells it covers.' : 'The ball waits at S. Count rolls: serve the stop with the fewest rolls first.' }];
  const routeTo = (r, c) => {
    const path = [[r, c]];
    let at = key(r, c);
    while (parent.has(at)) {
      const p = parent.get(at);
      path.unshift([p.r, p.c]);
      at = key(p.r, p.c);
    }
    return path;
  };
  const cellsOf = (path) => path.slice(1).reduce((sum, [r, c], i) => sum + Math.abs(r - path[i][0]) + Math.abs(c - path[i][1]), 0);
  for (;;) {
    let at = 0;
    for (let i = 1; i < todo.length; i++) if (todo[i].d < todo[at].d) at = i; // equal keys keep the older stop first
    if (mode === 'rolls') at = 0;
    if (!todo.length) break;
    const cur = todo.splice(at, 1)[0];
    if (mode === 'cells' && cur.d > dist.get(key(cur.r, cur.c))) continue;
    settled.push(cur);
    const moves = [];
    if (cur.r === GOAL[0] && cur.c === GOAL[1]) {
      const route = routeTo(cur.r, cur.c);
      const text = mode === 'cells'
        ? `The ball stops on G at distance ${cur.d}. The heap guarantees nothing closer is left.`
        : `The ball stops on G after ${route.length - 1} rolls, and that route covers ${cellsOf(route)} cells.`;
      frames.push({ settled: [...settled], current: cur, moves, route, note: text });
      break;
    }
    for (const [dr, dc] of DIRS) {
      const to = roll(cur.r, cur.c, dr, dc);
      if (!to.n) continue;
      moves.push({ from: [cur.r, cur.c], to: [to.r, to.c], n: to.n });
      const next = mode === 'cells' ? cur.d + to.n : cur.d + 1;
      const k = key(to.r, to.c);
      if (!dist.has(k) || (mode === 'cells' && next < dist.get(k))) {
        dist.set(k, next);
        parent.set(k, { r: cur.r, c: cur.c });
        todo.push({ r: to.r, c: to.c, d: next });
      }
    }
    frames.push({ settled: [...settled], current: cur, moves, route: [], note: mode === 'cells'
      ? `Settle the stop at distance ${cur.d}. It rolls ${moves.length} way${moves.length === 1 ? '' : 's'}; each stop it reaches gets distance ${cur.d} plus the cells rolled.`
      : `Serve the stop after ${cur.d} roll${cur.d === 1 ? '' : 's'}. Each stop it reaches counts one more roll, however long the roll is.` });
  }
  return frames;
}
