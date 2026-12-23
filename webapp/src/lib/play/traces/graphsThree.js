// The frames of the three Graphs 3 pieces. Each runs the lecture's algorithm on the lecture's own map and records what a step changed; the numbers the lecture
// prints (the order 2 3 6 5 4 1 and 2 3 5 1 6 4, the times 0 3 1 4 7 -1, the counts 6 5 4 3 3 2 1) are checked in graphsThree.test.js.

/** Six jobs: [u, v] means u must finish before v starts. */
export const JOBS = [[2, 1], [3, 5], [5, 1], [3, 4], [6, 4]];
/** The extra road that closes the loop 3, 5, 1. */
export const LOOP_ROAD = [1, 3];
export const JOB_COUNT = 6;

/** [from, to, minutes]: the weighted map of the Dijkstra section. */
export const MINUTES = [[1, 2, 4], [1, 3, 1], [3, 2, 2], [2, 4, 1], [3, 4, 5], [4, 5, 3], [6, 5, 1]];
export const STOP_COUNT = 6;

/** Seven roads that join pairs, then pairs of pairs, on eight stops, then four questions about stop 1 (a road from a stop to itself). */
export const JOINS = [[1, 2], [3, 4], [5, 6], [7, 8], [2, 4], [6, 8], [4, 8], [1, 1], [1, 1], [1, 1], [1, 1]];
export const GROUP_STOPS = 8;

/**
 * Kahn's algorithm on the six jobs.
 * @param {string} kind 'queue' | 'heap' | 'loop'. queue: first in, first out; heap: smallest free job first; loop: the heap with the extra road 1 to 3
 */
export function topoSteps(kind) {
  const roads = kind === 'loop' ? [...JOBS, LOOP_ROAD] : JOBS;
  const out = Array.from({ length: JOB_COUNT + 1 }, () => []);
  const waiting = Array(JOB_COUNT + 1).fill(0);
  for (const [u, v] of roads) {
    out[u].push(v);
    waiting[v]++;
  }
  const free = [];
  for (let v = 1; v <= JOB_COUNT; v++) if (waiting[v] === 0) free.push(v);
  const placed = [];
  let reads = 0;
  const steps = [];
  const shown = () => (kind === 'queue' ? [...free] : [...free].sort((a, b) => a - b));
  const record = (active, note) => steps.push({ active, free: shown(), waiting: [...waiting], placed: [...placed], reads, note });
  record(0, 'Count the roads arriving at each job. Jobs ' + shown().join(', ') + ' wait for nothing, so they are free.');
  while (free.length) {
    const u = kind === 'queue' ? free.shift() : free.splice(free.indexOf(Math.min(...free)), 1)[0];
    placed.push(u);
    const lowered = [];
    const freed = [];
    for (const v of out[u]) {
      reads++;
      waiting[v]--;
      lowered.push(v);
      if (waiting[v] === 0) {
        free.push(v);
        freed.push(v);
      }
    }
    const taken = kind === 'queue' ? 'the oldest free job' : 'the smallest free job';
    let note = 'Place job ' + u + ', ' + taken + '.';
    if (lowered.length) note += ' It lowers the count of ' + lowered.join(', ') + '.';
    else note += ' No road leaves it.';
    if (freed.length) note += ' Job' + (freed.length > 1 ? 's ' : ' ') + freed.join(', ') + (freed.length > 1 ? ' are' : ' is') + ' now free.';
    record(u, note);
  }
  const last = steps.at(-1);
  if (placed.length === JOB_COUNT) {
    last.note += ' All ' + JOB_COUNT + ' jobs are placed after ' + reads + ' road reads: ' + placed.join(' ') + '.';
  } else {
    const stuck = [];
    for (let v = 1; v <= JOB_COUNT; v++) if (!placed.includes(v)) stuck.push(v);
    last.stuck = stuck;
    last.note += ' No job is free, but only ' + placed.length + ' of ' + JOB_COUNT + ' are placed. Jobs ' + stuck.join(', ') + ' are on the loop or wait for it.';
  }
  return steps;
}

/**
 * Dijkstra's algorithm with a heap, or the search of Graphs 1 adding up minutes, on the weighted map from stop 1.
 * @param {string} kind 'heap' or 'bfs'
 */
export function dijkstraSteps(kind) {
  const out = Array.from({ length: STOP_COUNT + 1 }, () => []);
  for (const [u, v, w] of MINUTES) out[u].push([v, w]);
  const dist = Array(STOP_COUNT + 1).fill(null);
  dist[1] = 0;
  const steps = [];
  const done = [];
  /** @type {any[]} the queue of stops (bfs) or the heap of [time, stop] pairs */
  const list = kind === 'bfs' ? [1] : [[0, 1]];
  const sorted = () => (kind === 'bfs' ? [...list] : [...list].sort((a, b) => a[0] - b[0] || a[1] - b[1]));
  const record = (active, note, extra = {}) => steps.push({ active, stale: false, dist: [...dist], done: [...done], list: sorted(), note, ...extra });
  record(0, kind === 'bfs' ? 'Stop 1 is at 0 minutes and waits in the queue.' : 'Stop 1 is at 0 minutes. The heap holds the pair (0, 1).');
  if (kind === 'bfs') {
    for (let head = 0; head < list.length; head++) {
      const u = list[head];
      const found = [];
      for (const [v, w] of out[u]) {
        if (dist[v] === null) {
          dist[v] = dist[u] + w;
          list.push(v);
          found.push(v + ' at ' + dist[v]);
        }
      }
      done.push(u);
      const queue = list.slice(head + 1);
      steps.push({ active: u, stale: false, dist: [...dist], done: [...done], list: queue,
        note: 'Serve stop ' + u + '. ' + (found.length ? 'It finds ' + found.join(', ') + ' for the first time, so those distances are never looked at again.' : 'It finds no new stop.') });
    }
    steps.at(-1).note += ' Stops 2, 4 and 5 are too long: BFS marked stop 2 at 4 minutes through the road 1 to 2, and the route 1, 3, 2 costs 3.';
    return steps;
  }
  while (list.length) {
    list.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const [d, u] = list.shift();
    if (d > dist[u]) {
      record(u, 'Take the pair (' + d + ', ' + u + '). Stop ' + u + ' already has ' + dist[u] + ' minutes, so this older, longer pair is skipped.', { stale: true });
      continue;
    }
    done.push(u);
    const better = [];
    for (const [v, w] of out[u]) {
      if (dist[v] === null || d + w < dist[v]) {
        dist[v] = d + w;
        list.push([dist[v], v]);
        better.push(v + ' to ' + dist[v]);
      }
    }
    record(u, 'Take the pair (' + d + ', ' + u + '): stop ' + u + ' is final at ' + d + '. ' + (better.length ? 'Its roads improve stop ' + better.join(', stop ') + ', and each gets a pair in the heap.' : 'No road improves anything.'));
  }
  steps.at(-1).note += ' The heap is empty. Stop 6 was never reached.';
  return steps;
}

/**
 * Union-find on eight stops: seven roads that join pairs, pairs of pairs and the halves, then four questions about stop 1. The smaller group always goes under the larger.
 * @param {boolean} halve shorten the path while walking it: point each stop at its grandparent
 */
export function unionSteps(halve) {
  const parent = Array.from({ length: GROUP_STOPS + 1 }, (_, i) => i);
  const size = Array(GROUP_STOPS + 1).fill(1);
  let groups = GROUP_STOPS;
  let steps = 0;
  const frames = [];
  const record = (road, note, extra = {}) => frames.push({ road, parent: [...parent], size: [...size], groups, steps, note, ...extra });
  function find(x) {
    const walked = [x];
    while (parent[x] !== x) {
      if (halve) parent[x] = parent[parent[x]];
      x = parent[x];
      steps++;
      walked.push(x);
    }
    return { root: x, walked };
  }
  record(null, 'Eight stops, each its own group and its own root. A root is its own parent.');
  JOINS.forEach(([u, v], index) => {
    const before = steps;
    const a = find(u);
    const b = find(v);
    const walked = steps - before;
    const question = index >= 7;
    let note;
    let joined = false;
    if (a.root !== b.root) {
      let small = a.root;
      let big = b.root;
      if (size[small] > size[big]) [small, big] = [big, small];
      const tie = size[small] === size[big];
      parent[small] = big;
      size[big] += size[small];
      groups--;
      joined = true;
      const why = tie ? 'The groups are the same size, so root ' + small + ' goes under ' + big + '.' : 'The smaller group, rooted at ' + small + ', goes under ' + big + '.';
      note = 'Road ' + u + '-' + v + ': the roots are ' + a.root + ' and ' + b.root + '. ' + why + ' Walked ' + walked + ' steps up.';
    } else if (question) {
      note = 'Question: where is stop ' + u + '? Walk up from ' + u + ': ' + a.walked.join(' to ') + (halve ? ' (each step points the stop at its grandparent)' : '') + '. That is ' + walked + ' steps for the two asks.';
    } else {
      note = 'Road ' + u + '-' + v + ' joins nothing: both stops have the root ' + a.root + '.';
    }
    record([u, v], note, { joined, question });
  });
  return frames;
}
