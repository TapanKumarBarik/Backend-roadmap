// The small drawing at the right of a lecture's hero strip (lectureHero.js): one per topic, drawn from a handful of numbers so each is exact (the bits really add
// up to 90, the prefix sums really are running totals). Plain SVG strings with no colours of their own: the classes (m-line, m-fill, m-tint, m-soft, m-ink, m-text)
// take the page's topic colour and its light or dark theme from styles/lecture-hue.css. This file is loaded by the build's pre-render step in plain Node as well
// as by the app, so it imports nothing.

/** The topics a lecture can be drawn in, named by the hero's marker (`<!-- hero: bits -->`): the label over the strip, and the colour (one of the six in styles/lecture-hue.css; two topics may share one). */
export const HERO_TOPICS = {
  bits: { label: 'Bits and number systems', hue: 'bits' },
  complexity: { label: 'Time and space', hue: 'complexity' },
  arrays: { label: 'Arrays', hue: 'arrays' },
  prefix: { label: 'Prefix sums', hue: 'prefix' },
  matrices: { label: 'Matrices', hue: 'matrices' },
  maths: { label: 'Maths for code', hue: 'maths' },
  method: { label: 'How to solve a problem', hue: 'maths' },
  program: { label: 'How the program works', hue: 'program' },
  hld: { label: 'High-level design', hue: 'hld' },
  lld: { label: 'Low-level design', hue: 'lld' },
  sorting: { label: 'Sorting', hue: 'arrays' },
  hashing: { label: 'Hashing', hue: 'prefix' },
  strings: { label: 'Strings', hue: 'maths' },
  recursion: { label: 'Recursion', hue: 'matrices' },
  subsequence: { label: 'Subsequences', hue: 'complexity' },
  linkedlist: { label: 'Linked lists', hue: 'hld' },
  search: { label: 'Binary search', hue: 'arrays' },
  stack: { label: 'Stacks', hue: 'complexity' },
  databases: { label: 'Databases', hue: 'hld' },
  os: { label: 'Operating systems', hue: 'arrays' },
  networking: { label: 'Computer networks', hue: 'prefix' },
  graphs: { label: 'Graphs', hue: 'prefix' },
  tree: { label: 'Trees', hue: 'matrices' },
  queue: { label: 'Queues', hue: 'prefix' },
  heap: { label: 'Heaps', hue: 'arrays' },
  python: { label: 'Python', hue: 'maths' }
};

const W = 240;
const H = 132;
const svg = (body, label) => `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
const f = (n) => Math.round(n * 10) / 10;

/** 01011010: eight switches, each worth twice the one to its right; the ones are on. */
function bits() {
  const value = [0, 1, 0, 1, 1, 0, 1, 0];
  const place = [128, 64, 32, 16, 8, 4, 2, 1];
  const total = value.reduce((sum, b, i) => sum + b * place[i], 0);
  const size = 24;
  const gap = 5;
  const x0 = (W - (8 * size + 7 * gap)) / 2;
  const cells = value.map((b, i) => {
    const x = f(x0 + i * (size + gap));
    return `<rect x="${x}" y="46" width="${size}" height="${size}" class="${b ? 'm-fill' : 'm-box'}"/>`
      + `<text x="${f(x + size / 2)}" y="63" text-anchor="middle" class="${b ? 'm-ink' : 'm-text'} m-mono">${b}</text>`
      + `<text x="${f(x + size / 2)}" y="90" text-anchor="middle" class="m-soft m-mono">${place[i]}</text>`;
  }).join('');
  return svg(`<text x="${W / 2}" y="26" text-anchor="middle" class="m-text m-big">${total}</text>${cells}`
    + `<path d="M${f(x0)} 100 H${f(x0 + 8 * size + 7 * gap)}" class="m-line"/><text x="${W / 2}" y="119" text-anchor="middle" class="m-soft m-mono">each place is worth twice the next</text>`, `The bits 01011010 are the number ${total}`);
}

/** n, n log n and n squared: how fast the work grows. Each curve is named at its right end. */
function complexity() {
  const left = 22;
  const bottom = 104;
  const width = 156;
  const height = 84;
  const growth = { n: (t) => t * 0.34, nlogn: (t) => (t * Math.log2(1 + 15 * t) / 4) * 0.75, n2: (t) => t * t };
  const curve = (fn) => Array.from({ length: 21 }, (_, i) => {
    const t = i / 20;
    return `${f(left + t * width)},${f(bottom - Math.min(1, fn(t)) * height)}`;
  }).join(' ');
  const end = (fn) => f(bottom - Math.min(1, fn(1)) * height);
  const label = (fn, text, cls) => `<text x="${left + width + 7}" y="${f(Number(end(fn)) + 4)}" class="${cls} m-mono">${text}</text>`;
  return svg(`<path d="M${left} 12 V${bottom} H${left + width + 4}" class="m-line"/>`
    + `<polyline points="${curve(growth.n)}" class="m-soft-line"/>`
    + `<polyline points="${curve(growth.nlogn)}" class="m-mid-line"/>`
    + `<polyline points="${curve(growth.n2)}" class="m-strong-line"/>`
    + label(growth.n2, 'n²', 'm-ink2') + label(growth.nlogn, 'n log n', 'm-ink2') + label(growth.n, 'n', 'm-soft')
    + `<text x="${left + width / 2}" y="${bottom + 18}" text-anchor="middle" class="m-soft m-mono">input size</text>`, 'Work against input size: n, n log n and n squared');
}

/** Cells with an index under each, a pointer over one, and a subarray bracketed under three. */
function arrays() {
  const value = [7, 3, 9, 4, 8, 2];
  const size = 30;
  const x0 = (W - value.length * size) / 2;
  const cells = value.map((v, i) => {
    const x = f(x0 + i * size);
    const inside = i >= 1 && i <= 3;
    return `<rect x="${x}" y="46" width="${size}" height="${size}" class="${inside ? 'm-fill' : 'm-box'}"/>`
      + `<text x="${f(x + size / 2)}" y="66" text-anchor="middle" class="${inside ? 'm-ink' : 'm-text'} m-mono">${v}</text>`
      + `<text x="${f(x + size / 2)}" y="94" text-anchor="middle" class="m-soft m-mono">${i}</text>`;
  }).join('');
  const px = f(x0 + 4 * size + size / 2);
  const bx1 = f(x0 + size + 3);
  const bx2 = f(x0 + 4 * size - 3);
  return svg(cells
    + `<path d="M${px} 40 v-14 m-5 9 l5 5 l5 -5" class="m-line m-thick" fill="none"/><text x="${px}" y="20" text-anchor="middle" class="m-ink2 m-mono">i</text>`
    + `<path d="M${bx1} 104 v6 H${bx2} v-6" class="m-line m-thick" fill="none"/><text x="${f((bx1 + bx2) / 2)}" y="126" text-anchor="middle" class="m-soft m-mono">a subarray</text>`, 'An array of six numbers with a pointer and a subarray');
}

/** Bars for the values, a staircase for their running total. */
function prefix() {
  const value = [3, 1, 4, 1, 5, 2];
  const running = value.reduce((all, v) => [...all, (all[all.length - 1] || 0) + v], []);
  const size = 30;
  const x0 = (W - value.length * size) / 2;
  const unit = 4.2;
  const base = 112;
  const bars = value.map((v, i) => `<rect x="${f(x0 + i * size + 5)}" y="${f(base - v * unit)}" width="${size - 10}" height="${f(v * unit)}" class="m-tint-fill"/>`
    + `<text x="${f(x0 + i * size + size / 2)}" y="${base + 14}" text-anchor="middle" class="m-soft m-mono">${v}</text>`).join('');
  const steps = running.map((p, i) => `${f(x0 + i * size + size / 2)},${f(base - p * 5.2 - 6)}`);
  const dots = running.map((p, i) => `<circle cx="${f(x0 + i * size + size / 2)}" cy="${f(base - p * 5.2 - 6)}" r="3.4" class="m-fill"/>`
    + `<text x="${f(x0 + i * size + size / 2)}" y="${f(base - p * 5.2 - 14)}" text-anchor="middle" class="m-ink2 m-mono">${p}</text>`).join('');
  return svg(`<path d="M${f(x0)} ${base} H${f(x0 + value.length * size)}" class="m-line"/>${bars}<polyline points="${steps.join(' ')}" class="m-strong-line"/>${dots}`, `Six values and their running totals ${running.join(', ')}`);
}

/** A grid with its main diagonal filled and one cell picked out. */
function matrices() {
  const n = 4;
  const size = 20;
  const gap = 4;
  const x0 = (W - (n * size + (n - 1) * gap)) / 2;
  const y0 = 12;
  const cells = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = f(x0 + c * (size + gap));
      const y = f(y0 + r * (size + gap));
      const cls = r === c ? 'm-fill' : r === 1 && c === 2 ? 'm-pick' : 'm-box';
      cells.push(`<rect x="${x}" y="${y}" width="${size}" height="${size}" class="${cls}"/>`);
    }
  }
  const bottom = y0 + n * size + (n - 1) * gap;
  return svg(`${cells.join('')}<text x="${W / 2}" y="${bottom + 20}" text-anchor="middle" class="m-soft m-mono">the diagonal is i = j</text>`, 'A four by four grid with its diagonal filled');
}

/** The remainder on a clock: 17 mod 12 = 5. */
function maths() {
  const cx = 62;
  const cy = 62;
  const r = 42;
  const spot = (k, radius) => [f(cx + radius * Math.sin((k * Math.PI) / 6)), f(cy - radius * Math.cos((k * Math.PI) / 6))];
  const ticks = Array.from({ length: 12 }, (_, k) => {
    const [x, y] = spot(k, r);
    return k === 5 ? `<circle cx="${x}" cy="${y}" r="6.5" class="m-fill"/>` : `<circle cx="${x}" cy="${y}" r="3" class="m-soft-fill"/>`;
  }).join('');
  const [hx, hy] = spot(5, r - 12);
  return svg(`<circle cx="${cx}" cy="${cy}" r="${r}" class="m-line" fill="none"/>${ticks}<path d="M${cx} ${cy} L${hx} ${hy}" class="m-strong-line"/><circle cx="${cx}" cy="${cy}" r="3" class="m-fill"/>`
    + `<text x="176" y="56" text-anchor="middle" class="m-text m-big2">17 mod 12</text><text x="176" y="84" text-anchor="middle" class="m-big2 m-ink2">= 5</text>`
    + `<text x="176" y="106" text-anchor="middle" class="m-soft m-mono">the remainder</text>`, '17 mod 12 is 5, shown on a clock face');
}

/** The loop of solving a problem: read it, solve it slowly, count the work, cut the waste, and round again. */
function method() {
  const box = (x, y, n, text, cls) => `<rect x="${x}" y="${y}" width="100" height="34" class="${cls}"/>`
    + `<text x="${x + 9}" y="${y + 22}" class="${cls === 'm-fill' ? 'm-ink' : 'm-text'} m-mono">${n} ${text}</text>`;
  const arrow = (d) => `<path d="${d}" class="m-line m-thick" fill="none"/>`;
  return svg(box(8, 18, 1, 'read', 'm-fill') + box(132, 18, 2, 'brute force', 'm-box')
    + box(132, 76, 3, 'count work', 'm-box') + box(8, 76, 4, 'cut waste', 'm-box')
    + arrow('M110 35 H130 m-6 -4 l6 4 l-6 4') + arrow('M182 54 V74 m-4 -6 l4 6 l4 -6')
    + arrow('M130 93 H110 m6 -4 l-6 4 l6 4') + arrow('M58 74 V54 m-4 6 l4 -6 l4 6')
    + `<text x="${W / 2}" y="126" text-anchor="middle" class="m-soft m-mono">and round again</text>`, 'The loop of solving a problem: read, brute force, count the work, cut the waste');
}

/** The 182 lectures of the program as one grid of 26 by 7, the first one marked: you are here. */
function program() {
  const total = 182;
  const cols = 26;
  const size = 7;
  const gap = 2;
  const x0 = (W - (cols * (size + gap) - gap)) / 2;
  const y0 = 22;
  const cells = Array.from({ length: total }, (_, i) => {
    const x = f(x0 + (i % cols) * (size + gap));
    const y = f(y0 + Math.floor(i / cols) * (size + gap));
    return `<rect x="${x}" y="${y}" width="${size}" height="${size}" class="${i === 0 ? 'm-fill' : 'm-soft-fill'}"/>`;
  }).join('');
  const bottom = y0 + Math.ceil(total / cols) * (size + gap) - gap;
  return svg(`<text x="${f(x0)}" y="13" class="m-ink2 m-mono">you are here</text>${cells}`
    + `<text x="${W / 2}" y="${bottom + 24}" text-anchor="middle" class="m-soft m-mono">${total} lectures, one at a time</text>`, `The ${total} lectures of the program as a grid, the first one marked`);
}

/** An arrow from one point to another, the head drawn as two short strokes. */
function arrowTo(x1, y1, x2, y2) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const wing = (turn) => `${f(x2 - 7 * Math.cos(angle + turn))} ${f(y2 - 7 * Math.sin(angle + turn))}`;
  return `<path d="M${f(x1)} ${f(y1)} L${f(x2)} ${f(y2)} M${wing(0.5)} L${f(x2)} ${f(y2)} L${wing(-0.5)}" class="m-line" fill="none"/>`;
}

/** One request through a system: the user, a load balancer, two app servers and the database. */
function hld() {
  const box = (x, y, w, name, cls) => `<rect x="${x}" y="${y}" width="${w}" height="32" class="${cls}"/>`
    + `<text x="${f(x + w / 2)}" y="${y + 20}" text-anchor="middle" class="${cls === 'm-fill' ? 'm-ink' : 'm-text'} m-mono">${name}</text>`;
  return svg(box(4, 50, 42, 'user', 'm-box') + box(66, 50, 36, 'LB', 'm-box') + box(124, 16, 44, 'app', 'm-box') + box(124, 84, 44, 'app', 'm-box') + box(190, 50, 46, 'DB', 'm-fill')
    + arrowTo(46, 66, 64, 66) + arrowTo(102, 58, 122, 38) + arrowTo(102, 74, 122, 94) + arrowTo(168, 38, 188, 58) + arrowTo(168, 94, 188, 74)
    + `<text x="${W / 2}" y="126" text-anchor="middle" class="m-soft m-mono">boxes and arrows</text>`, 'One request through a system: a user, a load balancer, two app servers and a database');
}

/** Three classes and how they relate: a cart owns its lines (a diamond), and depends on a discount (an arrow). */
function lld() {
  const cart = { x: 74, y: 8, w: 92, h: 46 };
  const line = { x: 6, y: 78, w: 84, h: 32 };
  const discount = { x: 150, y: 78, w: 84, h: 32 };
  const mid = (b) => f(b.x + b.w / 2);
  const title = (b, name) => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" class="m-box"/><text x="${mid(b)}" y="${b.y + 20}" text-anchor="middle" class="m-text m-mono">${name}</text>`;
  const ownX = cart.x + 26;
  const useX = cart.x + cart.w - 26;
  const edge = cart.y + cart.h;
  return svg(title(cart, 'Cart') + `<path d="M${cart.x} ${cart.y + 27} H${cart.x + cart.w}" class="m-line"/><text x="${mid(cart)}" y="${cart.y + 41}" text-anchor="middle" class="m-soft m-mono">total()</text>`
    + title(line, 'CartLine') + title(discount, 'Discount')
    + `<polygon points="${ownX},${edge} ${ownX + 5},${edge + 7} ${ownX},${edge + 14} ${ownX - 5},${edge + 7}" class="m-fill"/>`
    + `<path d="M${ownX - 4} ${edge + 12} L${mid(line)} ${line.y}" class="m-line"/>`
    + arrowTo(useX, edge, mid(discount), discount.y)
    + `<text x="${W / 2}" y="126" text-anchor="middle" class="m-soft m-mono">classes, jobs, links</text>`, 'Three classes: a cart that owns its lines and depends on a discount');
}

/** Six values as bars, in the order they came and after a sort. */
function sorting() {
  const value = [5, 2, 8, 1, 7, 3];
  const order = value.slice().sort((a, b) => a - b);
  const bar = 14;
  const gap = 3;
  const unit = 9;
  const base = 104;
  const width = value.length * (bar + gap) - gap;
  const x1 = 6;
  const x2 = W - 6 - width;
  const bars = (list, x0, cls) => list.map((v, i) => {
    const x = f(x0 + i * (bar + gap));
    return `<rect x="${x}" y="${base - v * unit}" width="${bar}" height="${v * unit}" class="${cls}"/>`
      + `<text x="${f(x + bar / 2)}" y="${base + 16}" text-anchor="middle" class="m-soft m-mono">${v}</text>`;
  }).join('');
  return svg(bars(value, x1, 'm-soft-fill') + bars(order, x2, 'm-fill')
    + `<path d="M${x1 + width + 8} 62 H${x2 - 8} m-6 -4 l6 4 l-6 4" class="m-line m-thick" fill="none"/>`
    + `<text x="${f((x1 + width + x2) / 2)}" y="50" text-anchor="middle" class="m-soft m-mono">sort</text>`, `The values ${value.join(', ')} as bars, then in order: ${order.join(', ')}`);
}

/** The lecture's eight keys in a table of seven buckets, key mod 7: a key that lands in a bucket already in use is drawn dark. */
function hashing() {
  const keys = [18, 41, 22, 44, 59, 32, 31, 73];
  const m = 7;
  const buckets = Array.from({ length: m }, () => []);
  for (const key of keys) buckets[key % m].push(key);
  const rows = buckets.map((chain, b) => {
    const y = 5 + b * 17;
    const chips = chain.map((key, i) => {
      const x = 124 + i * 30;
      return `<rect x="${x}" y="${y}" width="26" height="15" class="${i ? 'm-fill' : 'm-box'}"/>`
        + `<text x="${x + 13}" y="${y + 11.5}" text-anchor="middle" class="${i ? 'm-ink' : 'm-text'} m-mono">${key}</text>`;
    }).join('');
    return `<text x="90" y="${y + 11.5}" text-anchor="end" class="m-soft m-mono">${b}</text><rect x="95" y="${y}" width="24" height="15" class="m-box"/>${chips}`;
  }).join('');
  return svg(`<text x="4" y="58" class="m-ink2 m-mono">key mod ${m}</text>${arrowTo(6, 66, 80, 66)}${rows}`, `The keys ${keys.join(', ')} in a table of ${m} buckets, by key mod ${m}`);
}

/** HELLO in boxes with the code of each letter under it, and the same word in small letters, every code 32 higher. */
function strings() {
  const size = 30;
  const x0 = (W - 5 * size) / 2;
  const row = (y, word, cls) => [...word].map((c, i) => `<rect x="${f(x0 + i * size)}" y="${y}" width="${size}" height="26" class="${cls}"/>`
    + `<text x="${f(x0 + i * size + size / 2)}" y="${y + 18}" text-anchor="middle" class="${cls === 'm-fill' ? 'm-ink' : 'm-text'} m-mono">${c}</text>`).join('');
  const codes = (y, word) => [...word].map((c, i) => `<text x="${f(x0 + i * size + size / 2)}" y="${y}" text-anchor="middle" class="m-soft m-mono">${c.charCodeAt(0)}</text>`).join('');
  return svg(row(8, 'HELLO', 'm-box') + codes(48, 'HELLO') + `<text x="${W / 2}" y="72" text-anchor="middle" class="m-ink2 m-mono">+ 32</text>`
    + row(84, 'hello', 'm-fill') + codes(124, 'hello'), 'HELLO is 72, 69, 76, 76, 79 and hello is 104, 101, 108, 108, 111');
}

/** factorial(3) as a staircase of calls, each waiting on the next, down to the base case 0! = 1. */
function recursion() {
  const rows = ['3! = 3 x 2!', '2! = 2 x 1!', '1! = 1 x 0!', '0! = 1'];
  const calls = rows.map((text, i) => `<rect x="${12 + i * 20}" y="${6 + i * 26}" width="122" height="22" class="${i === 3 ? 'm-fill' : 'm-box'}"/>`
    + `<text x="${20 + i * 20}" y="${21 + i * 26}" class="${i === 3 ? 'm-ink' : 'm-text'} m-mono">${text}</text>`).join('');
  return svg(calls + `<text x="${W / 2}" y="124" text-anchor="middle" class="m-soft m-mono">answers come back: 1, 1, 2, 6</text>`,
    'factorial(3) calls factorial(2), factorial(1) and factorial(0), which is 1; the answers 1, 1, 2, 6 come back up');
}

/** "ace" taken out of "abcde": the kept letters (positions 0, 2 and 4) filled, the skipped ones empty, and the three of them in the same order below. */
function subsequence() {
  const size = 30;
  const x0 = (W - 5 * size) / 2;
  const kept = [0, 2, 4];
  const top = [...'abcde'].map((c, i) => `<rect x="${f(x0 + i * size)}" y="14" width="${size}" height="26" class="${kept.includes(i) ? 'm-fill' : 'm-box'}"/>`
    + `<text x="${f(x0 + i * size + size / 2)}" y="32" text-anchor="middle" class="${kept.includes(i) ? 'm-ink' : 'm-soft'} m-mono">${c}</text>`
    + `<text x="${f(x0 + i * size + size / 2)}" y="9" text-anchor="middle" class="m-soft m-mono">${i}</text>`).join('');
  const x1 = (W - 3 * size) / 2;
  const below = kept.map((at, k) => `<path d="M${f(x0 + at * size + size / 2)} 42 L${f(x1 + k * size + size / 2)} 68" class="m-line" fill="none"/>`
    + `<rect x="${f(x1 + k * size)}" y="70" width="${size}" height="26" class="m-fill"/>`
    + `<text x="${f(x1 + k * size + size / 2)}" y="88" text-anchor="middle" class="m-ink m-mono">${'abcde'[at]}</text>`).join('');
  return svg(top + below + `<text x="${W / 2}" y="118" text-anchor="middle" class="m-ink2 m-mono">3 of the 5 letters, in order</text>`,
    'ace is a subsequence of abcde: the letters a, c and e, at positions 0, 2 and 4, kept in the same order');
}

/** A linked list of four nodes, 10, 20, 30 and 40: each node a value and a small cell for the arrow to the next one, the head marked, and the last arrow ending in nothing. */
function linkedlist() {
  const values = [10, 20, 30, 40];
  const valueW = 28;
  const cellW = 16;
  const gap = 18;
  const nodeW = valueW + cellW;
  const x0 = (W - (4 * nodeW + 3 * gap)) / 2;
  const y = 44;
  const nodes = values.map((v, i) => {
    const x = x0 + i * (nodeW + gap);
    const arrow = i < 3
      ? arrowTo(x + valueW + cellW / 2, y + 15, x + nodeW + gap - 1, y + 15)
      : `<path d="M${f(x + valueW + 3)} ${y + 24} L${f(x + valueW + cellW - 3)} ${y + 6}" class="m-line" fill="none"/>`;
    return `<rect x="${f(x)}" y="${y}" width="${valueW}" height="30" class="${i === 0 ? 'm-fill' : 'm-box'}"/><text x="${f(x + valueW / 2)}" y="${y + 20}" text-anchor="middle" class="${i === 0 ? 'm-ink' : 'm-text'} m-mono">${v}</text>`
      + `<rect x="${f(x + valueW)}" y="${y}" width="${cellW}" height="30" class="m-box"/>${arrow}`;
  }).join('');
  return svg(`<text x="${f(x0 + valueW / 2)}" y="30" text-anchor="middle" class="m-ink2 m-mono">head</text>${arrowTo(x0 + valueW / 2, 33, x0 + valueW / 2, y - 1)}${nodes}`
    + `<text x="${W / 2}" y="108" text-anchor="middle" class="m-soft m-mono">each node: a value and the next node</text>`,
  'A linked list of four nodes, 10, 20, 30 and 40: the head points at the first, each node points at the next, and the last points at nothing');
}

/** A stack of four plates, 10, 20, 30 and 40 (pushed in that order): only the top one, 40, is marked, with an arrow in for a push and an arrow out for a pop. */
function stack() {
  const values = [10, 20, 30, 40];
  const w = 64;
  const h = 22;
  const x = (W - w) / 2;
  const base = 112;
  const plates = values.map((v, i) => {
    const y = base - (i + 1) * (h + 3);
    const top = i === values.length - 1;
    return `<rect x="${f(x)}" y="${y}" width="${w}" height="${h}" class="${top ? 'm-fill' : 'm-box'}"/><text x="${f(x + w / 2)}" y="${y + 15}" text-anchor="middle" class="${top ? 'm-ink' : 'm-text'} m-mono">${v}</text>`;
  }).join('');
  const topY = base - values.length * (h + 3);
  return svg(plates
    + arrowTo(x - 40, topY - 6, x - 6, topY + 8)
    + `<text x="${f(x - 40)}" y="${topY - 12}" text-anchor="middle" class="m-ink2 m-mono">push</text>`
    + arrowTo(x + w + 6, topY + 8, x + w + 40, topY - 6)
    + `<text x="${f(x + w + 40)}" y="${topY - 12}" text-anchor="middle" class="m-ink2 m-mono">pop</text>`
    + `<text x="${W / 2}" y="126" text-anchor="middle" class="m-soft m-mono">last in, first out</text>`,
  'A stack of four plates, 10, 20, 30 and 40, pushed in that order: only the top plate, 40, can be taken, with an arrow for a push and an arrow for a pop');
}

/** A queue of four people, 10, 20, 30 and 40 (joined in that order): only the front one, 10, is marked, with an arrow out at the front and an arrow in at the back. */
function queue() {
  const values = [10, 20, 30, 40];
  const w = 40;
  const gap = 4;
  const x0 = (W - (values.length * (w + gap) - gap)) / 2;
  const y = 48;
  const cells = values.map((v, i) => {
    const x = x0 + i * (w + gap);
    return `<rect x="${f(x)}" y="${y}" width="${w}" height="28" class="${i === 0 ? 'm-fill' : 'm-box'}"/><text x="${f(x + w / 2)}" y="${y + 19}" text-anchor="middle" class="${i === 0 ? 'm-ink' : 'm-text'} m-mono">${v}</text>`;
  }).join('');
  const end = x0 + values.length * (w + gap) - gap;
  return svg(cells
    + arrowTo(x0 - 4, y + 14, x0 - 30, y + 14) + `<text x="${f(x0 - 17)}" y="${y - 8}" text-anchor="middle" class="m-ink2 m-mono">out</text>`
    + arrowTo(end + 30, y + 14, end + 4, y + 14) + `<text x="${f(end + 17)}" y="${y - 8}" text-anchor="middle" class="m-ink2 m-mono">in</text>`
    + `<text x="${W / 2}" y="112" text-anchor="middle" class="m-soft m-mono">first in, first out</text>`,
  'A queue of four people, 10, 20, 30 and 40, who joined in that order: only the front one, 10, is served next, with an arrow out at the front and an arrow in at the back');
}

/** A min-heap of seven values drawn as a tree, 1 on top (marked), and below it the same seven values as a list, level by level. */
function heap() {
  const values = [1, 3, 2, 6, 4, 5, 9];
  const at = [[120, 16], [66, 44], [174, 44], [39, 72], [93, 72], [147, 72], [201, 72]];
  const kids = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]];
  const lines = kids.map(([a, b]) => `<path d="M${at[a][0]} ${at[a][1] + 10} L${at[b][0]} ${at[b][1] - 10}" class="m-line" fill="none"/>`).join('');
  const nodes = at.map(([cx, cy], i) => `<circle cx="${cx}" cy="${cy}" r="10" class="${i === 0 ? 'm-fill' : 'm-box'}"/><text x="${cx}" y="${cy + 4}" text-anchor="middle" class="${i === 0 ? 'm-ink' : 'm-text'} m-mono">${values[i]}</text>`).join('');
  const w = 26;
  const gap = 2;
  const x0 = (W - (values.length * (w + gap) - gap)) / 2;
  const cells = values.map((v, i) => {
    const x = f(x0 + i * (w + gap));
    return `<rect x="${x}" y="98" width="${w}" height="20" class="${i === 0 ? 'm-fill' : 'm-box'}"/><text x="${f(x + w / 2)}" y="112" text-anchor="middle" class="${i === 0 ? 'm-ink' : 'm-text'} m-mono">${v}</text>`;
  }).join('');
  return svg(lines + nodes + cells + `<text x="${W / 2}" y="130" text-anchor="middle" class="m-soft m-mono">the smallest is always on top</text>`,
    'A heap of seven values drawn as a tree with 1 on top, children 3 and 2, and below them 6, 4, 5 and 9, and under the tree the same seven values in a row, level by level');
}

/** Three names pointing at three values (age, name and score), the way Python holds them: a name is a tag, and the value is a separate thing it points at. */
function python() {
  const rows = [['age', '30'], ['name', '"Asha"'], ['score', '15']];
  const out = rows.map(([name, value], i) => {
    const y = 18 + i * 34;
    return `<rect x="30" y="${y}" width="64" height="26" class="m-fill"/><text x="62" y="${y + 18}" text-anchor="middle" class="m-ink m-mono">${name}</text>`
      + arrowTo(98, y + 13, 140, y + 13)
      + `<rect x="144" y="${y}" width="70" height="26" class="m-box"/><text x="179" y="${y + 18}" text-anchor="middle" class="m-text m-mono">${value}</text>`;
  }).join('');
  return svg(out + `<text x="${W / 2}" y="126" text-anchor="middle" class="m-soft m-mono">a name points at a value</text>`,
    'Three names, age, name and score, each with an arrow to its value: 30, the text Asha and 15');
}

/** A binary tree of seven nodes, 1 to 7: the root on top with two children, each with two children, the root marked and every line from a parent to a child. */
function tree() {
  const at = [[120, 24], [60, 62], [180, 62], [30, 100], [90, 100], [150, 100], [210, 100]];
  const kids = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]];
  const lines = kids.map(([a, b]) => `<path d="M${at[a][0]} ${at[a][1] + 11} L${at[b][0]} ${at[b][1] - 11}" class="m-line" fill="none"/>`).join('');
  const nodes = at.map(([cx, cy], i) => `<circle cx="${cx}" cy="${cy}" r="12" class="${i === 0 ? 'm-fill' : 'm-box'}"/><text x="${cx}" y="${cy + 5}" text-anchor="middle" class="${i === 0 ? 'm-ink' : 'm-text'} m-mono">${i + 1}</text>`).join('');
  return svg(lines + nodes + `<text x="${W / 2}" y="126" text-anchor="middle" class="m-soft m-mono">a root, and two children for each node</text>`,
    'A binary tree of seven nodes, 1 to 7: the root 1 on top with children 2 and 3, node 2 with children 4 and 5 and node 3 with children 6 and 7');
}

/** Ten sorted items, the middle one looked at: the five before it are thrown away, and the target 23 is found in three looks. */
function search() {
  const value = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91];
  const w = 20;
  const gap = 2;
  const x0 = (W - (value.length * (w + gap) - gap)) / 2;
  const y = 48;
  const cells = value.map((v, i) => {
    const x = f(x0 + i * (w + gap));
    const cls = i === 4 ? 'm-fill' : i < 4 ? 'm-soft-fill' : 'm-box';
    const ink = i === 4 ? 'm-ink' : i < 4 ? 'm-soft' : 'm-text';
    return `<rect x="${x}" y="${y}" width="${w}" height="28" class="${cls}"/><text x="${f(x + w / 2)}" y="${y + 18}" text-anchor="middle" class="${ink} m-mono">${v}</text>`;
  }).join('');
  const mid = x0 + 4 * (w + gap) + w / 2;
  return svg(cells
    + `<text x="${f(mid)}" y="34" text-anchor="middle" class="m-ink2 m-mono">look here</text>`
    + `<path d="M${f(mid)} 38 V${y - 2}" class="m-line" fill="none"/>`
    + `<text x="${W / 2}" y="104" text-anchor="middle" class="m-soft m-mono">half is thrown away with every look</text>`,
  'Ten sorted numbers, the middle one marked as the place to look and the five before it faded, because a look at the middle throws half of the list away');
}

function graphs() {
  const at = [[22,60],[76,23],[78,94],[142,25],[150,91],[211,57]];
  const links = [[0,1],[0,2],[1,3],[2,4],[3,4],[3,5],[4,5]];
  const lines = links.map(([a,b]) => `<path d="M${at[a]} L${at[b]}" class="m-line" fill="none"/>`).join('');
  const circles = at.map(([x,y],i) => `<circle cx="${x}" cy="${y}" r="12" class="${i ? 'm-box' : 'm-fill'}"/><text x="${x}" y="${y+5}" text-anchor="middle" class="${i ? 'm-text' : 'm-ink'} m-mono">${i+1}</text>`).join('');
  return svg(lines + circles + '<text x="120" y="126" text-anchor="middle" class="m-soft m-mono">6 vertices, 7 edges</text>',
    'Six vertices with seven undirected edges. The search starts at vertex 1.');
}

function databases() {
  const rows = [[1,'A'],[2,'B'],[3,'A']];
  const labels = ['ID','Key','Key','Name'];
  const columns = [25,66,163,206];
  const headings = labels.map((label,i) => `<text x="${columns[i]}" y="24" class="m-text m-mono" text-anchor="middle">${label}</text>`).join('');
  const cell = (x,y,value) => `<rect x="${x-20}" y="${y-12}" width="40" height="24" class="${value === 'A' ? 'm-fill' : 'm-box'}"/><text x="${x}" y="${y+5}" text-anchor="middle" class="${value === 'A' ? 'm-ink' : 'm-text'} m-mono">${value}</text>`;
  const table = (data,base) => data.map((row,i) => row.map((v,j) => cell(columns[base+j],44+27*i,v)).join('')).join('');
  return svg(headings + '<path class="m-line" fill="none" d="M86 44 H143 M86 98 L143 44"/>' + table(rows,0) + table([['A','Ada'],['B','Bo']],2),
    'Two rows refer to the same key A in the lookup table.');
}

function os() {
  const blocks = ['A','A','B','B','A','A','A'].map((v,i) =>
    `<rect x="${13+31*i}" y="47" width="28" height="34" class="${v==='B' ? 'm-fill' : 'm-box'}"/><text x="${27+31*i}" y="69" text-anchor="middle" class="${v==='B' ? 'm-ink' : 'm-text'} m-mono">${v}</text>`).join('');
  return svg(blocks + '<text x="120" y="107" text-anchor="middle" class="m-soft m-mono">CPU time</text>',
    'One CPU runs job A for two units, B for two, then A for three.');
}

function networking() {
  return svg('<path d="M35 44 H205 L196 38 M205 44 L196 50 M205 82 H35 L44 76 M35 82 L44 88" class="m-line" fill="none"/>' +
    '<rect x="10" y="30" width="24" height="67" rx="5" class="m-box"/><rect x="206" y="30" width="24" height="67" rx="5" class="m-fill"/>' +
    '<text x="120" y="34" text-anchor="middle" class="m-text m-mono">Request</text><text x="120" y="104" text-anchor="middle" class="m-text m-mono">Response</text>',
    'A client sends a request and the server replies.');
}

const MOTIFS = { bits, complexity, arrays, prefix, matrices, maths, method, program, hld, lld, sorting, hashing, strings, recursion, subsequence, linkedlist, search, stack, databases, os, networking, graphs, tree, queue, heap, python };

/** The drawing for a topic of HERO_TOPICS, as an SVG string. */
export function motifSvg(topic) {
  return Object.hasOwn(MOTIFS, topic) ? MOTIFS[topic]() : '';
}
