// The frames behind the pieces of Graphs 4 (lecture 82): a knight spreading over a board, a double-ended queue on a grid of walls, and the sorted walk of Kruskal.
// Each one runs the real algorithm and records what the piece shows; graphsFour.test.js checks the frames against the numbers the lecture prints.

const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];

const copy = (grid) => grid.map((row) => row.slice());

/**
 * A knight in the corner of an n by n board, one frame for each layer of squares: the squares first reached with exactly d jumps. `looks` counts the eight jumps
 * tried from every square already served, as in the lecture's program.
 * @param {number} n
 */
export function knightLayers(n) {
  const dist = Array.from({ length: n }, () => Array(n).fill(-1));
  dist[0][0] = 0;
  let layer = [[0, 0]];
  let reached = 1;
  let looks = 0;
  let d = 0;
  const frames = [{ d, fresh: [[0, 0]], dist: copy(dist), reached, looks, done: false, note: 'The knight stands on square (1, 1): distance 0. Nothing has been tried yet.' }];
  while (layer.length) {
    const next = [];
    for (const [r, c] of layer) {
      for (const [dr, dc] of JUMPS) {
        looks++;
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < n && nc >= 0 && nc < n && dist[nr][nc] === -1) {
          dist[nr][nc] = d + 1;
          next.push([nr, nc]);
        }
      }
    }
    if (!next.length) {
      const lost = n * n - reached;
      frames.push({ d, fresh: [], dist: copy(dist), reached, looks, done: true,
        note: `Serve the ${layer.length} square${layer.length === 1 ? '' : 's'} at distance ${d}: nothing new. The queue is empty after ${looks} looks. ` +
          (lost ? `${lost} square${lost === 1 ? '' : 's'} can never be reached (they stay blank).` : 'Every square was reached.') });
      break;
    }
    d++;
    reached += next.length;
    frames.push({ d, fresh: next, dist: copy(dist), reached, looks, done: false,
      note: `Serve the squares at distance ${d - 1}: ${next.length} new square${next.length === 1 ? '' : 's'} at distance ${d}. ${reached} of ${n * n} reached after ${looks} looks.` });
    layer = next;
  }
  return frames;
}

/** The grid of the lecture: 1 is a wall. The walk goes from the top left to the bottom right, and entering a wall costs 1. */
export const WALL_GRID = ['01011', '01000', '00011', '00110'];

/**
 * 0-1 BFS on WALL_GRID, one frame for each cell taken from the front of the deque. A free cell goes to the front, a wall to the back.
 */
export function zeroOneDeque(rows = WALL_GRID) {
  const R = rows.length;
  const C = rows[0].length;
  const wall = (r, c) => Number(rows[r][c]);
  const dist = Array.from({ length: R }, () => Array(C).fill(R * C + 1));
  dist[0][0] = wall(0, 0);
  /** @type {{ r: number, c: number, d: number }[]} */
  const deque = [{ r: 0, c: 0, d: dist[0][0] }];
  const parent = Array.from({ length: R }, () => Array(C).fill(null));
  let pops = 0;
  let front = 0;
  let back = 0;
  const snap = (cell, pushedFront, pushedBack, note) => ({
    cell, dist: copy(dist), deque: deque.map((e) => ({ ...e })), parent: parent.map((row) => row.slice()), pops, front, back, pushedFront, pushedBack, note
  });
  const frames = [snap(null, [], [], 'The start cell goes in the deque with its own cost. A cell with a wall on it costs 1 to enter.')];
  while (deque.length) {
    const { r, c } = deque.shift();
    pops++;
    const pf = [];
    const pb = [];
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= R || nc < 0 || nc >= C) continue;
      const w = wall(nr, nc);
      if (dist[r][c] + w < dist[nr][nc]) {
        dist[nr][nc] = dist[r][c] + w;
        parent[nr][nc] = [r, c];
        if (w) { deque.push({ r: nr, c: nc, d: dist[nr][nc] }); back++; pb.push([nr, nc]); }
        else { deque.unshift({ r: nr, c: nc, d: dist[nr][nc] }); front++; pf.push([nr, nc]); }
      }
    }
    const cell = `(${r + 1}, ${c + 1})`;
    const said = [];
    if (pf.length) said.push(`${pf.length} free cell${pf.length === 1 ? '' : 's'} to the front`);
    if (pb.length) said.push(`${pb.length} wall${pb.length === 1 ? '' : 's'} to the back`);
    frames.push(snap([r, c], pf, pb, `Take ${cell} from the front, with ${dist[r][c]} wall${dist[r][c] === 1 ? '' : 's'} so far. ${said.length ? said.join(' and ') + '.' : 'Nothing new to add.'}`));
  }
  const last = frames.at(-1);
  last.note += ` The deque is empty: ${pops} cells taken, the bottom right costs ${dist[R - 1][C - 1]} wall${dist[R - 1][C - 1] === 1 ? '' : 's'}.`;
  return frames;
}

/** The five islands and seven bridges of the lecture: [from, to, cost]. */
export const BRIDGES = [[1, 2, 4], [1, 3, 1], [2, 3, 2], [2, 4, 7], [3, 4, 3], [3, 5, 8], [4, 5, 5]];

/**
 * Kruskal's walk over BRIDGES, one frame for each bridge in the order it is looked at: cheapest first, or (to show that the order is the whole idea) dearest first.
 * @param {boolean} dearestFirst
 */
export function kruskalWalk(dearestFirst = false) {
  const order = BRIDGES.map((b, i) => i).sort((p, q) => (dearestFirst ? BRIDGES[q][2] - BRIDGES[p][2] : BRIDGES[p][2] - BRIDGES[q][2]) || p - q);
  const parent = [0, 1, 2, 3, 4, 5];
  const find = (x) => { while (parent[x] !== x) x = parent[x] = parent[parent[x]]; return x; };
  const status = BRIDGES.map(() => 'waiting');
  let cost = 0;
  let built = 0;
  const snap = (current, note) => ({ current, status: status.slice(), group: [1, 2, 3, 4, 5].map((v) => find(v)), cost, built, note });
  const frames = [snap(-1, `Five islands, seven offered bridges. ${dearestFirst ? 'Look at the dearest bridge first.' : 'Look at the cheapest bridge first.'} Each island is its own group.`)];
  for (const i of order) {
    const [a, b, w] = BRIDGES[i];
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) {
      status[i] = 'skipped';
      frames.push(snap(i, `Bridge ${a}-${b} costs ${w}. Islands ${a} and ${b} are already in one group, so it would only close a loop: skip it.`));
    } else {
      parent[ra] = rb;
      status[i] = 'built';
      cost += w;
      built++;
      frames.push(snap(i, `Bridge ${a}-${b} costs ${w}. They are in different groups: build it. ${built} bridge${built === 1 ? '' : 's'} built, total ${cost}${built === 4 ? '. All five islands are one group now' : ''}.`));
    }
  }
  return frames;
}
