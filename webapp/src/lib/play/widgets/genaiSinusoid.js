import { h } from '../dom.js';
import { PLAY_GENAI_E } from '../../../config/play-genai-e.js';
import { num } from '../format.js';
import { BASES, D_CHOICES, cell, shiftTest, wavelengthFacts, wavelength, worstGap } from '../traces/genaiSinusoid.js';

export const SHEET = 'genaie';
const T = PLAY_GENAI_E.sin;
const ROWS = 64;
const CELL_H = 5;
const SHOWN_PAIRS = 6;
const wave = (x) => (x >= 1000 ? num(Math.round(x)) : x.toFixed(x < 100 ? 2 : 1));
const f3 = (x) => (Math.abs(x) < 0.0005 ? '0.000' : x.toFixed(3));
const exp = (x) => (x === 0 ? '0' : x.toExponential(1));
const baseText = (b) => num(b);

// The picture's colours are fixed on purpose: a heat map reads the same on a light or a dark page, and every number is also written out below it.
function colour(v) {
  const t = Math.max(-1, Math.min(1, v));
  const mid = [244, 244, 244];
  const hot = [200, 82, 20];
  const cold = [35, 100, 190];
  const end = t >= 0 ? hot : cold;
  const a = Math.abs(t);
  return mid.map((m, i) => Math.round(m + (end[i] - m) * a));
}

/** A heat map of the sinusoidal table with sliders for d_model and the base, the wavelength of each pair, and the lesson's shift test (a row at pos + k is the row at pos turned). */
export function mount(body) {
  const state = { d: 3, base: 2, pos: 3, k: 5, picked: null, sweep: null };

  const slider = (label, key, min, max, show) => {
    const value = h('b', { class: 'ge__mono' });
    const input = h('input', { type: 'range', min, max, step: 1, value: String(state[key]), 'aria-label': label, onInput: () => { state[key] = Number(input.value); if (key === 'd' || key === 'base') state.sweep = null; state.picked = null; render(); } });
    return { key, show, value, input, node: h('label', { class: 'ge__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sD = slider(T.dModel, 'd', 0, D_CHOICES.length - 1, (i) => num(D_CHOICES[i]));
  const sBase = slider(T.base, 'base', 0, BASES.length - 1, (i) => baseText(BASES[i]));
  const sPos = slider(T.pos, 'pos', 0, 500, num);
  const sK = slider(T.offset, 'k', 1, 100, num);

  const canvas = h('canvas', { class: 'ge__canvas', role: 'img', width: '8', height: '8', tabindex: '0' });
  const picture = h('p', { class: 'ge__hint ge__mono' });
  const pickLine = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const legend = h('div', { class: 'ge__scale', 'aria-hidden': 'true' }, h('span', {}, T.legend[0]), h('i', {}), h('span', {}, T.legend[1]), h('i', { class: 'is-flip' }), h('span', {}, T.legend[2]));
  const marks = h('p', { class: 'ge__hint' });
  const waveBox = h('div', { class: 'ge__tablewrap' });
  const waveSummary = h('p', { class: 'ge__hint' });
  const shiftBox = h('div', { class: 'ge__tablewrap' });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const pairsNote = h('p', { class: 'ge__hint' });
  const sweepOut = h('p', { class: 'ge__hint', role: 'status' });
  const sweepButton = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { const d = D_CHOICES[state.d]; const base = BASES[state.base]; state.sweep = worstGap(d, base, 100, 20); render(); } }, T.sweep);

  canvas.addEventListener('click', (e) => pick(e.clientX, e.clientY));
  canvas.addEventListener('keydown', (e) => {
    const d = D_CHOICES[state.d];
    const p = state.picked || { row: 0, dim: 0 };
    const step = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key];
    if (!step) return;
    e.preventDefault();
    state.picked = { row: Math.min(ROWS - 1, Math.max(0, p.row + step[0])), dim: Math.min(d - 1, Math.max(0, p.dim + step[1])) };
    render();
  });

  body.replaceChildren(
    h('p', { class: 'ge__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'ge__sliders' }, sD.node, sBase.node),
    picture,
    canvas, legend, h('p', { class: 'ge__hint' }, T.colours), pickLine,
    h('h4', { class: 'ge__h' }, T.waveTitle), h('p', { class: 'ge__hint' }, T.waveNote), waveBox, waveSummary,
    h('h4', { class: 'ge__h' }, T.shiftTitle), h('p', { class: 'ge__hint' }, T.shiftNote),
    h('div', { class: 'ge__sliders' }, sPos.node, sK.node),
    result, marks, shiftBox, pairsNote,
    h('div', { class: 'lec-controls' }, sweepButton), sweepOut,
    h('p', { class: 'ge__hint' }, T.limits));

  const start = () => Math.max(0, Math.floor((state.pos - 12) / 8) * 8);

  function pick(clientX, clientY) {
    const d = D_CHOICES[state.d];
    const r = canvas.getBoundingClientRect();
    const dim = Math.min(d - 1, Math.max(0, Math.floor(((clientX - r.left) / r.width) * d)));
    const row = Math.min(ROWS - 1, Math.max(0, Math.floor(((clientY - r.top) / r.height) * ROWS)));
    state.picked = { row, dim };
    render();
  }

  function draw(d, base, first) {
    const cw = Math.max(1, Math.floor(512 / d));
    canvas.width = d * cw;
    canvas.height = ROWS * CELL_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(canvas.width, canvas.height);
    for (let row = 0; row < ROWS; row += 1) {
      for (let dim = 0; dim < d; dim += 1) {
        const [r, g, b] = colour(cell(first + row, dim, d, base));
        for (let y = 0; y < CELL_H; y += 1) {
          for (let x = 0; x < cw; x += 1) {
            const o = ((row * CELL_H + y) * canvas.width + dim * cw + x) * 4;
            img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    const outline = (pos, dashed) => {
      const row = pos - first;
      if (row < 0 || row >= ROWS) return;
      const y = row * CELL_H;
      ctx.save();
      ctx.setLineDash(dashed ? [6, 4] : []);
      ctx.lineWidth = dashed ? 2 : 3;
      ctx.strokeStyle = '#fff';
      ctx.strokeRect(1, y + 0.5, canvas.width - 2, CELL_H - 1);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#000';
      ctx.strokeRect(1, y + 0.5, canvas.width - 2, CELL_H - 1);
      ctx.restore();
    };
    outline(state.pos, false);
    outline(state.pos + state.k, true);
    if (state.picked) {
      const x = state.picked.dim * cw;
      const y = state.picked.row * CELL_H;
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#000';
      ctx.strokeRect(x + 1, y + 1, cw - 2 > 0 ? cw - 2 : 1, CELL_H - 2);
    }
  }

  function render() {
    const d = D_CHOICES[state.d];
    const base = BASES[state.base];
    for (const sl of [sD, sBase, sPos, sK]) { sl.value.textContent = sl.show(state[sl.key]); sl.input.value = String(state[sl.key]); sl.input.setAttribute('aria-valuetext', sl.show(state[sl.key])); }
    const first = start();
    draw(d, base, first);
    picture.textContent = `${T.start(first, first + ROWS - 1)} ${d - 1}, d_model = ${d}, base ${baseText(base)}.`;
    canvas.setAttribute('aria-label', `${picture.textContent} ${T.colours}`);

    if (state.picked) {
      const { row, dim } = state.picked;
      const pos = first + row;
      const i = Math.floor(dim / 2);
      pickLine.textContent = T.pick(pos, dim, dim % 2 === 0 ? T.sinName : T.cosName, i, f3(cell(pos, dim, d, base)), wave(wavelength(i, d, base)));
    } else pickLine.textContent = T.pickHint;

    const facts = wavelengthFacts(d, base, ROWS);
    const rows = [[T.waveRows.first, 0], [T.waveRows.middle, facts.middle.index], [T.waveRows.last, facts.last.index]].filter(([, i], n, all) => all.findIndex(([, j]) => j === i) === n);
    waveBox.replaceChildren(h('table', { class: 'ge__table' },
      h('thead', {}, h('tr', {}, ...T.waveHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...rows.map(([name, i]) => {
        const w = wavelength(i, d, base);
        return h('tr', {}, h('th', { scope: 'row' }, `${i} (${name})`), h('td', {}, wave(w)), h('td', {}, w <= ROWS ? T.yes : T.no));
      }))));
    waveSummary.textContent = `${T.summary(facts.pairs, facts.turned, ROWS)} ${T.limit(num(Math.round(facts.limit)))}`;

    const t = shiftTest(state.pos, state.k, d, base);
    const target = state.pos + state.k;
    const shown = t.pairs.slice(0, SHOWN_PAIRS);
    shiftBox.replaceChildren(h('table', { class: 'ge__table' },
      h('thead', {}, h('tr', {}, ...T.shiftHead.map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, ...shown.map((p) => h('tr', {},
        h('th', { scope: 'row' }, String(p.i)),
        h('td', {}, T.turns((p.turns % 1).toFixed(3))),
        h('td', {}, `${f3(p.rotSin)}, ${f3(p.rotCos)}`),
        h('td', {}, `${f3(p.nextSin)}, ${f3(p.nextCos)}`),
        h('td', {}, exp(p.gap)))))));
    pairsNote.textContent = T.pairsShown(Math.min(SHOWN_PAIRS, t.pairs.length), t.pairs.length);
    result.textContent = T.result({ target, worst: exp(t.worst), pairs: t.pairs.length, pos: state.pos, dot: t.dotNow.toFixed(6), k: state.k, dotZero: t.dotAtZero.toFixed(6) });
    const inside = (p) => p - first >= 0 && p - first < ROWS;
    marks.textContent = [inside(state.pos) || inside(target) ? T.rowMarks(state.pos, target) : '', !inside(state.pos) ? T.rowOutside(state.pos) : '', !inside(target) ? T.rowOutside(target) : ''].filter(Boolean).join(' ');
    sweepOut.textContent = state.sweep == null ? T.sweepStale : T.sweepResult(d, baseText(base), exp(state.sweep));
  }
  render();
}
