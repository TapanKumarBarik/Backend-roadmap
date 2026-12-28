// Lesson 08 (agents): Program 1's topo_levels (Kahn's algorithm) and critical_path on the lesson's own six-task plan, with durations you can change. Pure functions, no DOM.
// The three timings the lesson prints are one at a time (the sum), wave by wave (every wave waits for its slowest task) and the critical path (the longest chain by duration).

/** The plan Program 1 accepts: id, what it does, its tool and its depends_on list. */
export const PLAN = [
  { id: 't1', goal: 'find the Pro plan limit', tool: 'search', depends_on: [] },
  { id: 't2', goal: 'find the Enterprise plan limit', tool: 'search', depends_on: [] },
  { id: 't3', goal: 'find the refund window', tool: 'search', depends_on: [] },
  { id: 't4', goal: 'compare the two limits', tool: 'calc', depends_on: ['t1', 't2'] },
  { id: 't5', goal: 'write the summary', tool: 'write_note', depends_on: ['t3', 't4', 't6'] },
  { id: 't6', goal: 'read the refund policy text', tool: 'read_file', depends_on: ['t3'] }
];
/** The durations of the lesson's section 3, in seconds. */
export const LESSON_SECONDS = { t1: 4, t2: 6, t3: 3, t4: 1, t5: 5, t6: 7 };

/** Kahn's algorithm: waves of ids (each sorted), or null when there is a cycle. */
export function topoLevels(tasks = PLAN) {
  const deps = new Map(tasks.map((t) => [t.id, new Set(t.depends_on)]));
  const waves = [];
  const done = new Set();
  while (deps.size) {
    const ready = [...deps].filter(([, d]) => [...d].every((x) => done.has(x))).map(([id]) => id).sort();
    if (!ready.length) return null;
    waves.push(ready);
    for (const id of ready) { done.add(id); deps.delete(id); }
  }
  return waves;
}

/** The longest chain by duration: [length, path of ids], with the lesson's tie-breaks (the first maximum, in wave order and then in depends_on order). */
export function criticalPath(seconds, tasks = PLAN) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const finish = new Map();
  for (const wave of topoLevels(tasks)) for (const id of wave) finish.set(id, seconds[id] + Math.max(0, ...byId.get(id).depends_on.map((d) => finish.get(d))));
  const firstMax = (ids, key) => ids.reduce((best, id) => (key(id) > key(best) ? id : best));
  const end = firstMax([...finish.keys()], (id) => finish.get(id));
  const path = [end];
  while (byId.get(path[path.length - 1]).depends_on.length) path.push(firstMax(byId.get(path[path.length - 1]).depends_on, (d) => finish.get(d)));
  return [finish.get(end), path.reverse()];
}

/**
 * Everything the piece draws for one set of durations: the waves, the three timings, the critical path, and for every task its start and end under the two schedules
 * (wave by wave, and as soon as its dependencies are done) and its slack (how much later it could finish without delaying the plan).
 */
export function schedule(seconds, tasks = PLAN) {
  const waves = topoLevels(tasks);
  const [critical, path] = criticalPath(seconds, tasks);
  const waveLen = waves.map((w) => Math.max(...w.map((id) => seconds[id])));
  const waveTotal = waveLen.reduce((a, b) => a + b, 0);
  const sequential = tasks.reduce((a, t) => a + seconds[t.id], 0);
  const finish = {};
  for (const wave of waves) for (const id of wave) finish[id] = seconds[id] + Math.max(0, ...tasks.find((t) => t.id === id).depends_on.map((d) => finish[d]));
  const latest = {};
  for (const wave of [...waves].reverse()) {
    for (const id of wave) {
      const next = tasks.filter((t) => t.depends_on.includes(id));
      latest[id] = next.length ? Math.min(...next.map((n) => latest[n.id] - seconds[n.id])) : critical;
    }
  }
  const starts = {};
  let at = 0;
  waves.forEach((w, k) => { for (const id of w) starts[id] = at; at += waveLen[k]; });
  const rows = tasks.map((t) => ({
    id: t.id, goal: t.goal, tool: t.tool, depends_on: t.depends_on, seconds: seconds[t.id],
    wave: waves.findIndex((w) => w.includes(t.id)) + 1,
    waveStart: starts[t.id], asapStart: finish[t.id] - seconds[t.id], asapEnd: finish[t.id],
    slack: latest[t.id] - finish[t.id], onPath: path.includes(t.id)
  }));
  const tied = rows.filter((r) => r.slack === 0 && !r.onPath).map((r) => r.id);
  return { waves, waveLen, waveTotal, sequential, critical, path, rows, barrier: waveTotal - critical, tied };
}
