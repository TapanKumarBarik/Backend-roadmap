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
  method: { label: 'How to solve a problem', hue: 'maths' }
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

const MOTIFS = { bits, complexity, arrays, prefix, matrices, maths, method };

/** The drawing for a topic of HERO_TOPICS, as an SVG string. */
export function motifSvg(topic) {
  return Object.hasOwn(MOTIFS, topic) ? MOTIFS[topic]() : '';
}
