// One pre-scaled row from the video. The four values represent one coordinate.
const values = [2, 5, 8, 4];
const names = ['DB', 'Queue', 'Pay', 'Deploy'];
const scores = (last = 0) => [0, Math.log(2), Math.log(4), last];
const sum = xs => xs.reduce((a, b) => a + b, 0);
const fmt = n => String(Number(n.toFixed(5)));
const count = n => n.toLocaleString('en-US');
const lengths = [1024, 2048, 4096, 8192, 16384, 32768];
const probabilities = s => {
  const w = s.map(x => Math.exp(x - Math.max(...s)));
  return w.map(x => x / sum(w));
};
const full = s => sum(probabilities(s).map((p, i) => p * values[i]));
const lastScore = ['Deployment score', 0, -4, 6, 0.25];

export function mergeTrace(s, v, width, keep = s.length, rescale = true) {
  const trace = [];
  let max = -Infinity, mass = 0, numerator = 0;
  for (let i = 0; i < keep; i += width) {
    const tile = s.slice(i, Math.min(i + width, keep));
    const next = Math.max(max, ...tile);
    const scale = rescale ? Math.exp(max - next) : 1;
    mass *= scale;
    numerator *= scale;
    tile.forEach((x, j) => {
      const w = Math.exp(x - next);
      mass += w;
      numerator += w * v[i + j];
    });
    max = next;
    trace.push({ max, scale, mass, numerator, output: numerator / mass });
  }
  return trace;
}

export const experiments = [
  {
    name: 'Local trap', start: 689, title: 'Why do two correct averages give a wrong answer?',
    task: 'Database and queue return 4. Payments and deployment return 7.2. Move the slider until the combination matches the full row of 6.',
    controls: [['Tickets for A out of 8', 4, 0, 8]],
    run(a) {
      const mix = (a * 4 + (8 - a) * 7.2) / 8;
      return { lines: ['A · 1 + 2 tickets    B · 4 + 1 tickets', '(' + a + ' × 4 + ' + (8 - a) + ' × 7.2) / 8'],
        bars: [['A', a / 8], ['B', 1 - a / 8]], answer: 'Mixed output ' + fmt(mix) + ' · gap ' + fmt(Math.abs(6 - mix)),
        note: a === 3 ? 'Correct. Each ticket now has the same influence.' : 'Each tile needs its share of total weight. Count the tickets in A.' };
    }
  },
  {
    name: 'Full row', start: 578, title: 'Which incident carries the most weight?',
    task: 'Raise the last score past ln 4. The first three scores stay fixed. Predict which probabilities will fall.',
    controls: [lastScore],
    run(last) {
      const s = scores(last), p = probabilities(s);
      return { lines: ['Scores · ' + s.map(fmt).join(' / '), 'Values · 2 / 5 / 8 / 4'], bars: names.map((n, i) => [n, p[i]]),
        answer: 'Weighted value ' + fmt(full(s)), note: 'The denominator belongs to the entire row. A large last score pulls the answer toward 4.' };
    }
  },
  {
    name: 'Storage', start: 342, title: 'Can the square fit?',
    task: 'Double the prompt. Compare a single materialized score tensor with Q at width 64, batch one, two bytes per element.',
    controls: [['Tokens', 4096, lengths], ['Heads', 16, [1, 8, 16, 32]]],
    run(n, h) {
      const mib = cols => count(n * h * cols * 2 / 2 ** 20) + ' MiB';
      return { lines: ['Q · ' + mib(64), 'Scores · ' + mib(n), 'Scores and probabilities · ' + mib(2 * n)],
        answer: 'One square is ' + n / 64 + '× the size of Q', note: 'This counts storage if allocated together. It excludes weights, other layers and workspace.' };
    }
  },
  {
    name: 'Stability', start: 795, title: 'Shift every score together',
    task: 'Raise the offset to 1,000. What happens to the largest exponential? Try −1,000 as well.',
    controls: [['Offset', 700, -1000, 1000, 50]],
    run(k) {
      const s = scores().map(x => x + k), raw = sum(s.map(Math.exp));
      return { lines: ['Direct mass · ' + (!Number.isFinite(raw) ? 'overflow' : raw === 0 ? 'all weights underflow' : raw.toExponential(3)),
        'Subtract max · ' + fmt(Math.max(...s)), 'Shifted mass · 2'],
        answer: 'Stable result ' + fmt(full(s)), note: 'The common factor cancels in the ratio. The largest shifted exponential is always 1 for a nonempty finite row.' };
    }
  },
  {
    name: 'Online merge', start: 1024, title: 'Carry the old total into a new scale',
    task: 'Change tile width, then raise the last score to 4. Disable rescaling to see exactly when the method breaks. Each line shows scale, mass and numerator.',
    controls: [lastScore, ['Tile width', 2, [1, 2, 3, 4]], ['Rescale both totals', true]],
    run(last, width, correct) {
      const s = scores(last), t = mergeTrace(s, values, width, 4, correct), o = t.at(-1).output;
      return { lines: t.map((r, i) => 'Tile ' + (i + 1) + ' · ×' + fmt(r.scale) + ' → ' + fmt(r.mass) + ' / ' + fmt(r.numerator)),
        answer: 'Output ' + fmt(o) + ' · reference ' + fmt(full(s)),
        note: !correct && Math.abs(o - full(s)) > 1e-9 ? 'The old totals now have too much influence. Restore rescaling.' : 'Divide the final numerator by the mass. One tile needs no correction to earlier totals.' };
    }
  },
  {
    name: 'Tile order', start: 1255, title: 'Walk a two-by-two tile grid',
    task: 'Advance one visit at a time. Each tile contains four scores. Switch to a query-first schedule and watch which block stays in place.',
    controls: [['Visit', 2, 1, 4], ['Query first', false], ['Causal', true]],
    run(step, query, causal) {
      const order = query ? [0, 1, 2, 3] : [0, 2, 1, 3], now = order[step - 1];
      const tiles = [0, 1, 2, 3].map(i => (now === i ? '▶ ' : '') + 'Q' + (1 + (i >> 1)) + ' K' + (1 + i % 2));
      const valid = causal ? [3, 0, 4, 3][now] : 4;
      return { rows: [[tiles.slice(0, 2), 0], [tiles.slice(2), 0]],
        lines: [query ? 'Hold Q, scan K/V' : 'Hold K/V, scan Q'],
        answer: tiles[now] + ' · ' + valid + ' allowed',
        note: !valid ? 'Skip the entire future tile.' : valid === 3 ? 'A diagonal tile needs an internal mask.' : 'Every pair in this tile is allowed.' };
    }
  },
  {
    name: 'Causal mask', start: 1374, title: 'What does a future key contribute?',
    task: 'Move the query down the sequence. Then hide every key, as a padding error might do.',
    controls: [['Query position', 3, 1, 4], ['Hide all keys', false]],
    run(n, empty) {
      const keep = empty ? 0 : n, r = mergeTrace(scores(), values, 2, keep).at(-1);
      return { rows: [[names, keep]], lines: [keep + ' of 4 keys visible'],
        answer: r ? 'Output ' + fmt(r.output) : 'No valid distribution',
        note: r ? 'Renormalize over visible keys only. Future scores contribute zero mass.' : 'An empty row has zero mass. The Python reference raises an error. Check your backend’s policy.' };
    }
  },
  {
    name: 'Scaling', start: 1495, title: 'Does every cost grow at the same rate?',
    task: 'Double N for one dense head. The two saved numbers per query are the reference maximum and mass.',
    controls: [['Sequence length', 2048, lengths]],
    run(n) {
      return { lines: ['Dense pairs · ' + count(n * n), 'Causal pairs · ' + count(n * (n + 1) / 2)],
        answer: count(2 * n) + ' saved row statistics', note: 'The two statistics grow linearly. Dense score work still grows quadratically at fixed width.' };
    }
  },
  {
    name: 'Recompute', start: 1618, title: 'Recover one probability without storing P',
    task: 'Pick one record. Recreate its probability using its score and the two saved row statistics.',
    controls: [['Record', 'Queue', names]],
    run(record) {
      const i = names.indexOf(record), p = probabilities(scores())[i];
      return { lines: ['Maximum ln 4 · shifted mass 2', 'exp(' + fmt(scores()[i]) + ' − ln 4) / 2'],
        answer: 'p = ' + fmt(p) + ' · contribution ' + fmt(p * values[i]), note: 'During training the kernel can rebuild the score from Q and K, then use the saved statistics.' };
    }
  },
  {
    name: 'Gradients', start: 1742, title: 'Check the slope two ways',
    task: 'Change the record. Compare a tiny score perturbation with p × (value − output) for unit upstream gradient.',
    controls: [['Record', 'Pay', names], ['Step size', 0.01, [0.1, 0.01, 0.001]]],
    run(record, h) {
      const i = names.indexOf(record), s = scores(), p = probabilities(s)[i];
      const at = delta => full(s.map((v, j) => j === i ? v + delta : v));
      return { lines: ['Score derivative · ' + fmt(p * (values[i] - full(s))), 'Value derivative · ' + fmt(p)],
        answer: 'Central difference ' + ((at(h) - at(-h)) / (2 * h)).toFixed(8), note: 'A negative score derivative means that increasing this score pulls the mixture down.' };
    }
  },
  {
    name: 'The race', start: 1872, title: 'Read Figure 2 on three scales',
    task: 'Compare work, traffic and runtime for the same forward and backward pass. Bars are relative to the larger measurement.',
    controls: [['Measurement', 'Time', ['Work', 'Traffic', 'Time']]],
    run(metric) {
      const [a, b, unit] = { Work: [66.6, 75.2, 'GFLOPs'], Traffic: [40.3, 4.4, 'GB'], Time: [41.7, 7.3, 'ms'] }[metric];
      return { bars: [['Base', a / Math.max(a, b)], ['Flash', b / Math.max(a, b)]],
        answer: a + ' vs ' + b + ' ' + unit, note: 'Dao et al. · A100, batch 64, 16 heads, width 64, N = 1,024. The traffic counter measures bytes transferred.' };
    }
  },
  {
    name: 'Parallelism', start: 2002, title: 'Split a long prompt across workers',
    task: 'Give each worker one block of 128 query rows. Compare available tasks against assigning one worker per head.',
    controls: [['Tokens', 2048, lengths], ['Batch', 1, [1, 2, 4, 8]]],
    run(n, b) {
      return { lines: ['16 heads per sequence × ' + b + ' sequences', 'Per head · ' + b * 16 + ' tasks'],
        answer: 'By query block · ' + count(b * 16 * Math.ceil(n / 128)) + ' tasks', note: 'This counts independent forward tasks in a simplified schedule. Available tasks do not predict occupancy or speedup.' };
    }
  },
  {
    name: 'Latency', start: 2127, title: 'What will your customer notice?',
    task: 'Start with a 100 ms request. Change the share spent in attention, holding everything else fixed.',
    controls: [['Attention time (ms)', 40, 0, 100, 5], ['Kernel speedup', 5, 1, 10]],
    run(t, k) {
      const total = 100 - t + t / k;
      return { lines: ['Other work · ' + (100 - t) + ' ms', 'Attention · ' + fmt(t / k) + ' ms'],
        answer: fmt(total) + ' ms · ' + (100 / total).toFixed(2) + '× overall', note: 'This model assumes sequential costs. Measure end-to-end latency separately.' };
    }
  },
  {
    name: 'Decode', start: 2256, title: 'Which dimension disappears?',
    task: 'Compare a dense prompt with one new query attending to the same number of visible keys. Count score entries per head.',
    controls: [['Keys', 4096, lengths], ['Single query', true]],
    run(n, one) {
      return { lines: [(one ? '1' : count(n)) + ' queries × ' + count(n) + ' keys'],
        answer: count(one ? n : n * n) + ' score entries', note: one ? 'The KV cache still has to be read. Next, explore how PagedAttention manages its storage.' : 'This is the dense rectangle before any causal pruning. A fused kernel can avoid saving it.' };
    }
  }
];
