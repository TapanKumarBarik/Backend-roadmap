// Lesson 11 of the GPU track (pipeline parallelism and ZeRO): Program A's event simulator for a synchronous pipeline, written out in JavaScript so a piece can draw the lesson's own
// timelines. An operation starts when its stage is free and its input has arrived: a forward on stage s needs the forward of the same micro-batch on stage s - 1, a backward needs the
// backward on stage s + 1 (the last stage: its own forward). Forward takes 1 tick and backward 2, as in the lesson.

/** Per-stage ordered list of operations: { op: 'F' | 'B', i } for the forward or backward of micro-batch i. 'gpipe' is all forwards then all backwards; '1f1b' is a warm-up, then one forward and one backward. */
export function scheduleOps(p, m, kind) {
  const ops = [];
  for (let s = 0; s < p; s += 1) {
    if (kind === 'gpipe') {
      ops.push([...Array.from({ length: m }, (_, i) => ({ op: 'F', i })), ...Array.from({ length: m }, (_, i) => ({ op: 'B', i }))]);
    } else {
      const warm = Math.min(p - s - 1, m);
      const seq = Array.from({ length: warm }, (_, i) => ({ op: 'F', i }));
      let f = warm;
      let b = 0;
      while (b < m) {
        if (f < m) { seq.push({ op: 'F', i: f }); f += 1; }
        seq.push({ op: 'B', i: b }); b += 1;
      }
      ops.push(seq);
    }
  }
  return ops;
}

/** Run the schedule. Returns the makespan in ticks, the idle share of the p x makespan stage-ticks, the most micro-batches a stage holds at once (forward done, backward not), and each stage's timeline. */
export function simulate(p, m, kind = 'gpipe', tF = 1, tB = 2) {
  const ops = scheduleOps(p, m, kind);
  const end = new Map();
  const free = new Array(p).fill(0);
  const next = new Array(p).fill(0);
  const timeline = Array.from({ length: p }, () => []);
  let remaining = ops.reduce((n, o) => n + o.length, 0);
  while (remaining) {
    let progressed = false;
    for (let s = 0; s < p; s += 1) {
      while (next[s] < ops[s].length) {
        const { op, i } = ops[s][next[s]];
        const dep = op === 'F' ? (s > 0 ? `F${i}.${s - 1}` : null) : (s < p - 1 ? `B${i}.${s + 1}` : `F${i}.${s}`);
        if (dep !== null && !end.has(dep)) break;
        const start = Math.max(free[s], dep ? end.get(dep) : 0);
        const dur = op === 'F' ? tF : tB;
        free[s] = start + dur;
        end.set(`${op}${i}.${s}`, free[s]);
        timeline[s].push({ op, i, start, end: start + dur });
        next[s] += 1; remaining -= 1; progressed = true;
      }
    }
    if (!progressed) throw new Error('deadlock');
  }
  const makespan = Math.max(...free);
  const busy = p * m * (tF + tB);
  let held = 0;
  for (const line of timeline) {
    let live = 0;
    for (const t of line) { live += t.op === 'F' ? 1 : -1; held = Math.max(held, live); }
  }
  return { p, m, kind, makespan, ideal: m * (tF + tB), idle: 1 - busy / (p * makespan), held, timeline };
}

/** One character per tick for each stage, as the lesson's draw(): the digit of a forward, a letter for a backward (a = micro-batch 0), a dot for an idle tick. */
export function rows(run) {
  return run.timeline.map((line) => {
    const cells = new Array(run.makespan).fill(null);
    for (const t of line) for (let k = t.start; k < t.end; k += 1) cells[k] = { op: t.op, i: t.i, char: t.op === 'F' ? String(t.i % 10) : String.fromCharCode(97 + (t.i % 26)) };
    return cells;
  });
}
export const text = (run) => rows(run).map((r) => r.map((c) => (c ? c.char : '.')).join(''));

/** The formula (p - 1) / (m + p - 1): the idle share of the timeline whatever the forward and backward times. */
export const bubble = (p, m) => (p - 1) / (m + p - 1);
/** The Megatron-LM paper's convention, (p - 1) / m, as a share of the ideal compute time. */
export const bubbleOfIdeal = (p, m) => (p - 1) / m;
/** The least m with (p - 1) / (m + p - 1) under 5%. */
export function microBatchesFor(p, limit = 0.05) {
  for (let m = 1; m < 100000; m += 1) if (bubble(p, m) < limit) return m;
  return null;
}
