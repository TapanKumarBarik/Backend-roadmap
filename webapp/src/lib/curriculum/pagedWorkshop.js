// Four-slot pages make the video's physical layout small enough to inspect.
const placements = [[5, 1, 7], [2, 6, 0], [7, 5, 1], [1, 0, 3]];
const pages = (n, width = 4) => Math.ceil(n / width);
const range = n => Array.from({ length: n }, (_, i) => i);
const placement = ['Placement', 1, [1, 2, 3, 4]];
const fmt = n => n.toLocaleString('en-US', { maximumFractionDigits: 3 });
const cell = (text, state = 'live') => [String(text), state];

export function slot(table, size, position) {
  return table[Math.floor(position / size)] * size + position % size;
}

// Store pairs via the table and follow the same mapping during both reductions.
// The deliberate extra reads in Mask test touch synthetic sentinels only.
export function mappedRow(table, size, records, query, length = records.length) {
  const pool = Array.from({ length: (Math.max(...table) + 1) * size }, () => [0, 100]);
  records.forEach((pair, i) => { pool[slot(table, size, i)] = pair; });
  const read = i => pool[slot(table, size, i)];
  let max = -Infinity, sum = 0, mass = 0;
  for (let i = 0; i < length; i++) max = Math.max(max, query * read(i)[0]);
  for (let i = 0; i < length; i++) {
    const [key, value] = read(i);
    const w = Math.exp(query * key - max);
    sum += w * value;
    mass += w;
  }
  return { pool, output: sum / mass };
}

export function fork(copy) {
  const pool = { 5: [0, 1, 2, 3], 1: [4, 5, '·', '·'] };
  const direct = [5, 1], transfer = [5, 1];
  if (copy) {
    pool[7] = [...pool[1]];
    direct[1] = 7;
  }
  pool[direct[1]][2] = 'D';
  pool[transfer[1]][2] = 'T';
  return [direct, transfer].map(t => [t[1], pool[t[1]][2]]);
}

export const experiments = [
  {
    name: 'Free space', start: 0, title: 'Eight free slots. Why is the passenger waiting?',
    task: 'A and B each own a block. Try to fit six train tokens into one run. Then allow separate blocks. Each row is one physical block.',
    controls: [['Positions needed', 6, 1, 10], ['Allocate by block', false]],
    run(n, paged) {
      const fits = n <= (paged ? 8 : 4);
      const grid = range(4).map(i => ['P' + i, range(4).map(j => {
        if (i % 2) return cell(i === 1 ? 'A' : 'B', 'busy');
        const k = 2 * i + j;
        if (fits && k < n) return cell(k);
        return fits && paged && k < pages(n) * 4 ? cell('tail', 'warn') : cell('·', 'empty');
      })]);
      return { grid, lines: ['Before admission · 8 free · longest run 4'],
        answer: fits ? 'Admitted · ' + n + ' positions' : 'Waiting · needs ' + n,
        note: fits ? 'Numbers mark the train’s logical positions. A tail belongs to its owner.' : n > 8 ? 'Even the combined space is too small.' : 'One continuous gap cannot fit the request. Try allocating by block.' };
    }
  },
  {
    name: 'KV size', start: 242, title: 'How many bytes travel with each token?',
    task: 'Use 32 full-attention layers, width 128, two bytes per element and independent histories. Try reducing the KV heads while keeping query heads fixed.',
    controls: [['KV heads', 8, [1, 2, 4, 8, 16, 32]], ['Tokens per request', 4096, 256, 8192, 256], ['Requests', 16, 1, 32]],
    run(h, n, r) {
      const bytes = 2 * 32 * h * 128 * 2;
      return { lines: ['K + V · ' + bytes / 1024 + ' KiB per token', fmt(n * bytes / 2 ** 20) + ' MiB per request'],
        answer: fmt(n * bytes * r / 2 ** 30) + ' GiB live KV',
        note: 'This is the unsharded payload. Budget separately for weights, padding, workspace and runtime overhead.' };
    }
  },
  {
    name: 'Address', start: 604, title: 'Find token 9 in physical memory',
    task: 'Move the position across a block boundary. Then change the placement. The highlighted cell shows the physical slot, not the token ID.',
    controls: [['Zero-based position', 9, 0, 9], placement],
    run(i, p) {
      const t = placements[p - 1], b = Math.floor(i / 4);
      return { grid: t.map((v, j) => ['P' + v, range(4).map(k => cell(v * 4 + k, i === j * 4 + k ? 'live' : j * 4 + k >= 10 ? 'empty' : 'busy'))]),
        lines: ['Table [' + t.join(', ') + ']', 'Logical block ' + b + ' · offset ' + i % 4],
        answer: t[b] + ' × 4 + ' + i % 4 + ' = slot ' + slot(t, 4, i), note: 'The offset survives translation. The table supplies the physical block.' };
    }
  },
  {
    name: 'Mask test', start: 722, title: 'Catch a read past the live tail',
    task: 'All scores are zero. Move the ten values to new blocks, then let the reader include two stale values of 100.',
    controls: [placement, ['Include unused slots', false]],
    run(p, stale) {
      const t = placements[p - 1], n = stale ? 12 : 10;
      const { pool, output } = mappedRow(t, 4, range(10).map(i => [0, i + 1]), 1, n);
      return { grid: t.map((v, j) => ['P' + v, range(4).map(k => cell(pool[v * 4 + k][1], j * 4 + k < 10 ? 'live' : stale ? 'warn' : 'empty'))]),
        lines: ['Read ' + n + ' positions · equal weights'],
        answer: 'Attention output ' + output, note: stale ? 'Bug reproduced. Both stale values enter the sum and the denominator.' : 'Only the ten live values count. Changing the table preserves the answer.' };
    }
  },
  {
    name: 'Growth', start: 844, title: 'When does the next allocation happen?',
    task: 'Process 12 positions, then 13. The allocator hands out blocks 5, 1, 7 and 3. Release the request when it finishes.',
    controls: [['Processed positions', 10, 1, 16], ['Finish request', false]],
    run(n, done) {
      const used = done ? 0 : pages(n), t = [5, 1, 7, 3];
      return { grid: t.map((p, j) => ['P' + p, range(4).map(k => {
        const i = 4 * j + k;
        return j >= used ? cell('·', 'empty') : i < n ? cell(i) : cell('tail', 'warn');
      })]), answer: used + ' owned · ' + (4 - used) + ' free',
      note: done ? 'No other owners or cached blocks in this example.' : 'Last write at slot ' + slot(t, 4, n - 1) + '. Unused tail slots · ' + (4 * used - n) + '.' };
    }
  },
  {
    name: 'Batching', start: 966, title: 'Can C take the open seat?',
    task: 'Two workers serve A for 2 rounds, B for 5 and C for 3. Each column is one round. Let C start as soon as A finishes.',
    controls: [['Continuous batching', false]],
    run(on) {
      const first = on ? 'AACCC' : 'AA···CCC', second = on ? 'BBBBB' : 'BBBBB···';
      const seats = s => [...s].map(x => cell(x, x === '·' ? 'empty' : x === 'C' ? 'live' : 'busy'));
      return { grid: [['Seat 1', seats(first)], ['Seat 2', seats(second)]],
        lines: ['10 useful steps · ' + (first.length * 2) + ' possible'],
        answer: first.length + ' rounds · ' + fmt(500 / first.length) + '% occupied',
        note: 'Round duration is fixed in this model. Real batches can have different costs.' };
    }
  },
  {
    name: 'Pressure', start: 1079, title: 'Who owns the three empty slots?',
    task: 'Six blocks. A holds eight positions, B starts with thirteen. Both want to append. Try releasing B.',
    controls: [['Positions in B', 13, 9, 16], ['Release B', false]],
    run(n, release) {
      const b = release ? 0 : pages(n), free = 4 - b;
      return { grid: [['Pool', range(6).map(i => i < 2 ? cell('A', 'busy') : i < b + 2 ? cell('B') : cell('·', 'empty'))]],
        lines: ['B’s private tail · ' + (release ? 0 : 4 * b - n) + ' unused'],
        answer: free + ' free blocks · A ' + (free ? 'can grow' : 'must wait'),
        note: release ? 'B has returned its blocks.' : n % 4 ? 'B can append inside its tail. A cannot borrow that space.' : 'Both requests need a new block for the next write.' };
    }
  },
  {
    name: 'Fork', start: 1205, title: 'Protect two candidate answers',
    task: 'Direct writes D. Transfer writes T at the same logical position. Turn off copying and inspect the final read from each branch.',
    controls: [['Copy the shared tail before writing', true]],
    run(copy) {
      const [d, t] = fork(copy);
      const row = pair => [cell('P5', 'busy'), cell('P' + pair[0], copy ? 'live' : 'warn'), cell(pair[1], copy ? 'live' : 'warn')];
      return { grid: [['Direct', row(d)], ['Transfer', row(t)]], lines: ['First block · tail block · read back'],
        answer: d[1] === 'D' ? 'Isolated · D and T' : 'Collision · both read T',
        note: 'Both branches can share the full first block. A shared partial tail needs a private destination before divergent writes.' };
    }
  },
  {
    name: 'Prefix', start: 1325, title: 'How much prompt work can we reuse?',
    task: 'Two prompts share a run of leading token IDs. Only full, compatible four-token blocks are reusable. The new prompt has fourteen tokens.',
    controls: [['Matching leading positions', 10, 0, 13], ['Matching blocks still resident', true]],
    run(m, warm) {
      const hit = warm ? Math.floor(m / 4) * 4 : 0;
      return { grid: range(4).map(j => ['L' + j, range(4).map(k => {
        const i = j * 4 + k;
        return i >= 14 ? cell('·', 'empty') : cell(i, i < hit ? 'live' : i < m ? 'warn' : 'busy');
      })]), answer: hit + ' reusable · ' + (14 - hit) + ' to process',
      note: 'Green means reusable. Amber matches the text but needs computation. Check the cache context as well as the tokens.' };
    }
  },
  {
    name: 'Block size', start: 1458, title: 'Trade tail waste against table entries',
    task: 'Pack independent lengths 3, 5 and 9. Each cell shows live positions out of capacity for one block.',
    controls: [['Slots per block', 4, [2, 4, 8]]],
    run(size) {
      const grid = [3, 5, 9].map(n => [n + ' live', range(pages(n, size)).map(i => {
        const used = Math.min(n - i * size, size);
        return cell(used + '/' + size, used === size ? 'live' : 'warn');
      })]);
      const entries = grid.reduce((total, row) => total + row[1].length, 0);
      return { grid, answer: entries + ' entries · ' + (entries * size - 17) + ' unused',
        note: 'A smaller block reduces slack for these lengths but increases the number of entries to maintain.' };
    }
  },
  {
    name: 'Prefill', start: 1582, title: 'Make room for a long prompt',
    task: 'Each active stream decodes one token per round. Spend the remaining budget on a 12-token document. Cells show prompt tokens per round.',
    controls: [['Token budget', 6, 4, 8], ['Decode streams', 2, 1, 3]],
    run(cap, active) {
      const per = cap - active, rounds = pages(12, per);
      const chunks = range(rounds).map(i => cell(Math.min(per, 12 - i * per)));
      return { grid: range(pages(rounds, 6)).map(i => ['From ' + (i * 6 + 1), chunks.slice(i * 6, i * 6 + 6)]),
        answer: rounds + ' rounds · up to ' + per + ' prompt tokens each', note: 'This is a token budget. The scheduler also needs free KV space.' };
    }
  },
  {
    name: 'Benchmark', start: 1832, title: 'What did the paper average?',
    task: 'Two replies finish in 2 and 3 seconds. Change the length of the second. Compare averaging per request with pooling all tokens.',
    controls: [['Second output length', 30, 10, 60, 5]],
    run(n) {
      return { lines: ['First · 2 s / 10 = 200 ms per token', 'Second · 3 s / ' + n + ' = ' + fmt(3000 / n) + ' ms per token'],
        answer: 'Request mean ' + fmt((200 + 3000 / n) / 2) + ' ms/token',
        note: 'Pooling weights longer replies more heavily. That gives ' + fmt(5000 / (10 + n)) + ' ms/token.' };
    }
  },
  {
    name: 'Latency', start: 1960, title: 'Did the passenger wait before or during the reply?',
    task: 'Four tokens arrive. The first two inter-token gaps are 50 ms each. Change the first arrival time and the final gap independently.',
    controls: [['First token (ms)', 400, 50, 1200, 50], ['Last gap (ms)', 100, 10, 500, 10]],
    run(first, gap) {
      return { lines: ['Arrival times in ms', [0, 50, 100, 100 + gap].map(x => x + first).join(' → ')],
        answer: 'First ' + first + ' ms · mean gap ' + fmt((100 + gap) / 3) + ' ms', note: 'Four arrivals have three gaps. A long pause at the end can disappear in the average.' };
    }
  },
  {
    name: 'Capacity', start: 2200, title: 'Will the next batch fit?',
    task: 'Start with a 55 GiB KV pool, 128 KiB per token and 16 tokens per block. Each request has the same 2,048-token prefix plus 256 private positions.',
    controls: [['Requests', 100, 10, 240, 10], ['Share the full prefix', true]],
    run(n, share) {
      const blocks = (share ? 1 : n) * 128 + n * 16;
      return { lines: ['Pool · 28,160 blocks', 'Required · ' + fmt(blocks) + ' blocks'],
        answer: fmt(blocks / 512) + ' GiB · ' + (blocks <= 28160 ? 'fits' : 'over capacity'),
        note: 'This snapshot assumes one fully resident shared prefix when enabled. Allow additional room for generation and concurrent activity.' };
    }
  }
];
