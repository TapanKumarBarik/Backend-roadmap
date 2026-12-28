// Each experiment describes its inputs, video start and the values drawn in the readout.
// The offline workshop uses the same definitions. All sizes are raw, unshared KV payloads.
const fmt = n => n.toLocaleString('en-US', { maximumFractionDigits: 3 });
const triangle = n => n * (n + 1) / 2;

export function workCounts(prompt, outputs) {
  const stored = prompt + outputs - 1;
  let rebuilt = 0, pairs = 0;
  for (let n = prompt; n <= stored; n++) {
    rebuilt += n;
    pairs += triangle(n);
  }
  return { stored, rebuilt, pairs, cachedPairs: triangle(stored) };
}

export function trainHead(value, key) {
  const scores = [0, key, 2, 0];
  const terms = scores.map(s => Math.exp(s - Math.max(...scores)));
  const sum = terms.reduce((a, b) => a + b);
  const weights = terms.map(x => x / sum);
  return { weights, output: weights[1] * value + weights[2] * 20 };
}

export function allocation(size, released) {
  const requests = released ? [5, 2] : [5, 3, 2];
  const blocks = requests.map(n => Math.ceil(n / size));
  const live = requests.reduce((a, b) => a + b);
  const reserved = blocks.reduce((a, b) => a + b) * size;
  return { blocks, live, reserved };
}

export function capacity(prompt, reply, budget) {
  // 128 KiB per position, with budget in GiB. Reserve even the final sampled token.
  const slots = budget * 8192;
  return { before: Math.floor(slots / prompt), after: Math.floor(slots / (prompt + reply)) };
}

// Control tuples are [label, initial, minimum, maximum, step] or [label, initial, choices].
export const experiments = [
  {
    name: 'Token replay', start: 101, title: 'Which word is still waiting?',
    task: 'Move one pass at a time. The bright tokens already have keys and values. The last token is the newest prediction.',
    controls: [['Pass', 1, 1, 3]],
    run(pass) {
      const tokens = ['The', 'train', 'leaves', 'at', 'six', '.'];
      const n = pass + 2;
      return { rows: [[tokens.slice(0, n + 1), n]], answer: n + ' cached · ' + (n + 1) + ' visible',
        note: pass === 3 ? 'Stop here. The period stays outside the cache.' : 'Next input is “' + tokens[n] + '”. Append only that token.' };
    }
  },
  {
    name: 'Attention', start: 620, title: 'Change the cargo, then the address',
    task: 'Set the train value to 20. Then change its key to 3. Which edit changes the share of attention? The query is [2, 0, 0, 0].',
    controls: [['Train value', 10, 0, 30], ['Train key', 1, -2, 4, .5]],
    run(value, key) {
      const { weights, output } = trainHead(value, key);
      return { bars: weights.map((w, i) => [['The', 'train', 'leaves', 'at'][i], w]),
        answer: 'Output ≈ ' + output.toFixed(2), note: 'Scaled scores [0, ' + key + ', 2, 0]. Values [0, ' + value + ', 20, 0].' };
    }
  },
  {
    name: 'Work saved', start: 201, title: 'How much work repeats?',
    task: 'Prefill produces the first prediction. Compare the input rows and visible query–key pairs for one full-attention head.',
    controls: [['Prompt tokens', 3, 1, 200], ['Output tokens', 3, 1, 100]],
    run(prompt, count) {
      const { stored, rebuilt, pairs, cachedPairs } = workCounts(prompt, count);
      return { lines: ['Full rerun · ' + fmt(rebuilt) + ' rows · ' + fmt(pairs) + ' pairs',
        'Cached · ' + fmt(stored) + ' rows · ' + fmt(cachedPairs) + ' pairs'],
        answer: fmt(rebuilt - stored) + ' repeated rows avoided', note: 'Measure actual speed separately. The new query still reads earlier keys and values.' };
    }
  },
  {
    name: 'Memory', start: 1489, title: 'Will the cache fit in 6 GiB?',
    task: 'Use equal head widths and independent requests. For the final chapter challenge, try 16 layers, 4 KV heads, width 64 and 2,048 positions.',
    controls: [['Layers', 32, 1, 96], ['KV heads', 8, 1, 32], ['Head width', 128, 32, 256, 32],
      ['Bytes per scalar', 2, [1, 2, 4]], ['Positions', 8192, 256, 32768, 256], ['Requests', 1, 1, 32]],
    run(layers, heads, width, bytes, n, batch) {
      const per = 2 * layers * heads * width * bytes;
      const total = per * n * batch / 2 ** 30;
      return { lines: [fmt(per / 1024) + ' KiB per position', fmt(per * n / 2 ** 20) + ' MiB per request'],
        bars: [['Used', Math.min(1, total / 6)]], answer: fmt(total) + ' GiB total',
        note: fmt(Math.abs(6 - total)) + (total > 6 ? ' GiB over budget.' : ' GiB left.') + ' Raw payload only.' };
    }
  },
  {
    name: 'Head sharing', start: 1714, title: 'How many KV heads do eight queries need?',
    task: 'Choose a model layout. Each chip shows the KV head assigned to one query head, in query order. The first group is highlighted.',
    controls: [['KV heads', 2, [1, 2, 4, 8]]],
    run(h) {
      const labels = Array.from({ length: 8 }, (_, i) => 'Q' + (i + 1) + ' → KV' + (1 + Math.floor(i * h / 8)));
      return { rows: [[labels, 8 / h]], answer: h / 8 * 100 + '% of MHA storage',
        note: (h === 1 ? 'Multi-query' : h === 8 ? 'Multi-head' : 'Grouped-query') + ' attention. Changing this grouping requires compatible model weights.' };
    }
  },
  {
    name: 'Paging', start: 1827, title: 'Can ten live tokens fill twelve slots?',
    task: 'Amber needs five slots, Blue three and Green two. Requests own separate whole blocks. Release Blue to see how much space returns.',
    controls: [['Slots per block', 2, 1, 6], ['Blue finishes', false]],
    run(size, released) {
      const { blocks, live, reserved } = allocation(size, released);
      const names = released ? ['Amber', 'Green'] : ['Amber', 'Blue', 'Green'];
      return { lines: blocks.map((b, i) => names[i] + ' · ' + b + (b === 1 ? ' block' : ' blocks') + ' · ' + b * size + ' slots'),
        answer: reserved + ' slots needed / 12', note: live + ' live and ' + (reserved - live) + ' unused in those blocks. ' +
          (reserved > 12 ? 'Over capacity.' : 'These requests fit.') };
    }
  },
  {
    name: 'Prefix reuse', start: 1948, title: 'Where do the prompts diverge?',
    task: 'Both requests use the same model and are allowed to share. Only complete blocks of two tokens before the first edit are reusable.',
    controls: [['First edited token', 5, 1, 6]],
    run(edit) {
      const first = ['Use', 'our', 'train', 'guide', 'for', 'refunds'];
      const second = first.slice();
      second[edit - 1] = ['Read', 'the', 'bus', 'manual', 'about', 'tickets'][edit - 1];
      const n = 2 * Math.floor((edit - 1) / 2);
      return { rows: [[first, n], [second, n]], answer: n + ' reusable positions',
        note: 'Matching words after the edit have different preceding context.' };
    }
  },
  {
    name: 'Mask check', start: 2311, title: 'Can the first new query see the second?',
    task: 'Append two tokens at once. Each row shows key positions starting at zero. Highlighted keys are visible to that query.',
    controls: [['Cached positions', 4, 0, 8]],
    run(n) {
      const labels = Array.from({ length: n + 2 }, (_, i) => i);
      return { rows: [[labels, n + 1], [labels, n + 2]], answer: (n + 1) + ' then ' + (n + 2) + ' visible keys',
        note: 'The old prefix stays visible to both queries. The first new query cannot read the last key.' };
    }
  },
  {
    name: 'Reply space', start: 1602, title: 'Leave room for the answer',
    task: 'Assume 128 KiB per position. Reserve the entire reply allowance for every request, including the last token. Ignore allocator overhead.',
    controls: [['Prompt length', 8192, 256, 16384, 256], ['Reply allowance', 2048, 0, 8192, 256], ['Cache budget (GiB)', 6, 1, 24]],
    run(prompt, reply, budget) {
      const { before, after } = capacity(prompt, reply, budget);
      return { lines: ['Prompt only · ' + before + ' requests', 'With replies · ' + after + ' requests'],
        answer: fmt((prompt + reply) / 8192) + ' GiB per request',
        note: after ? (before - after) + ' fewer requests when every answer has room to grow.' : 'Even one full reservation exceeds this budget.' };
    }
  },
  {
    name: 'Speed test', start: 2434, title: 'Separate the first token from the rest',
    task: 'Simulate one request. Keep output length fixed and change the first-token delay. Which speed stays the same?',
    controls: [['First token (ms)', 320, 20, 2000, 20], ['Output tokens', 11, 2, 100], ['Gap per token (ms)', 50, 5, 200, 5]],
    run(first, count, gap) {
      const elapsed = first + (count - 1) * gap;
      return { lines: [fmt(elapsed) + ' ms to finish', (count - 1) + ' gaps after the first token', fmt(1000 * count / elapsed) + ' tokens/s including startup'],
        answer: fmt(1000 / gap) + ' tokens/s during decode', note: 'These are illustrative timings for one request. Compare equal workloads after warm-up.' };
    }
  }
];
