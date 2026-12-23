import { h } from '../dom.js';
import { PLAY_GENAI_F } from '../../../config/play-genai-f.js';
import { num } from '../format.js';
import { EPSILONS, LESSON_X, describe, hasNaN, hugeStream, layerNorm, meanShare, rmsNorm, transform } from '../traces/genaiNorm.js';

export const SHEET = 'genaif';
const T = PLAY_GENAI_F.norm;
const SCALES = [100, 10, 1, 0.1, 0.01, 0.003, 0.001, 0.0001];
const OFFSETS = [0, 1, 10, 100, 1000, 100000];
const SIZES = [10, 100, 255, 300, 1000, 10000, 100000];
const BIG_INDEX = 2;
const f4 = (x) => { if (!Number.isFinite(x)) return 'NaN'; const s = Number(x.toFixed(4)); return String(Object.is(s, -0) ? 0 : s); };
const pct = (x) => `${(x * 100).toFixed(x > 0.9995 && x < 1 ? 2 : 1)}%`;
const epsName = (e) => T.epsNames[e === 0 ? '0' : e.toExponential(0)] ?? String(e);

/** Edit a token, scale and shift it, and compare LayerNorm and RMSNorm: the mean and variance they use, the output, what RMSNorm drops, epsilon at the edges, and a residual stream where one entry has grown huge. */
export function mount(body) {
  const state = { x: LESSON_X.slice(), scale: 2, offset: 0, gamma: 1, beta: 0, eps: 0, residual: false, size: 3 };

  const inputs = state.x.map((v, i) => h('input', { type: 'number', step: 'any', class: 'lec-input gf__num', value: String(v), 'aria-label': T.entry(i),
    onInput: () => { const t = Number(inputs[i].value); if (inputs[i].value !== '' && Number.isFinite(t)) { state.x[i] = t; render(); } } }));
  const setX = (x) => { state.x = x.slice(); inputs.forEach((n, i) => { n.value = String(x[i]); }); render(); };
  const presetButtons = [[T.presets.lesson, LESSON_X], [T.presets.constant, [5, 5, 5, 5]]].map(([label, x]) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => setX(x) }, label));
  const slider = (name, key, min, max, step, show) => {
    const value = h('b', { class: 'gf__mono' });
    const input = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(state[key]), 'aria-label': name, onInput: () => { state[key] = Number(input.value); render(); } });
    return { value, input, key, show, node: h('label', { class: 'gf__slide' }, h('span', {}, name, ' ', value), input) };
  };
  const sScale = slider(T.scale, 'scale', 0, SCALES.length - 1, 1, (i) => `× ${SCALES[i]}`);
  const sOffset = slider(T.offset, 'offset', 0, OFFSETS.length - 1, 1, (i) => `+ ${num(OFFSETS[i])}`);
  const sGamma = slider(T.gamma, 'gamma', 0, 3, 0.25, (g) => String(g));
  const sBeta = slider(T.beta, 'beta', -2, 2, 0.5, (b) => String(b));
  const epsButtons = EPSILONS.map((e, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm gf__wrap', onClick: () => { state.eps = i; render(); } }, epsName(e)));
  const residual = h('input', { type: 'checkbox', onChange: () => { state.residual = residual.checked; render(); } });
  const sSize = slider(T.residualSize, 'size', 0, SIZES.length - 1, 1, (i) => num(SIZES[i]));
  const resBox = h('div', { class: 'gf__resbox' }, sSize.node);

  const stats = h('dl', { class: 'gf__meters' });
  const seen = h('p', { class: 'gf__hint gf__mono' });
  const table = h('div', { class: 'gf__outtable', role: 'table', 'aria-label': T.outTitle });
  const dropsNote = h('p', { class: 'gf__hint' });
  const edgeNote = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const resNote = h('div', { class: 'gf__hint' });

  body.append(
    h('p', { class: 'gf__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.vector), h('div', { class: 'gf__inline' }, ...inputs)),
      h('div', { class: 'lec-field' }, h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.vector }, ...presetButtons))),
    h('div', { class: 'gf__sliders' }, sScale.node, sOffset.node, sGamma.node, sBeta.node),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.eps), h('div', { class: 'lec-seg gf__segwrap', role: 'group', 'aria-label': T.eps }, ...epsButtons))),
    h('label', { class: 'gf__check' }, residual, ' ', T.residual), resBox, resNote,
    h('h4', { class: 'gf__h' }, T.seenTitle), seen, stats,
    h('h4', { class: 'gf__h' }, T.outTitle), table, dropsNote, edgeNote);

  function render() {
    const eps = EPSILONS[state.eps];
    epsButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === state.eps)));
    for (const sl of [sScale, sOffset, sGamma, sBeta, sSize]) { sl.value.textContent = sl.show(state[sl.key]); sl.input.value = String(state[sl.key]); sl.input.setAttribute('aria-valuetext', sl.show(state[sl.key])); }
    residual.checked = state.residual;
    resBox.hidden = !state.residual;
    let x = transform(state.x, SCALES[state.scale], OFFSETS[state.offset]);
    let big = null;
    if (state.residual) { big = hugeStream(x, BIG_INDEX, SIZES[state.size]); x = big.stream; }

    const ln = layerNorm(x, { eps, gamma: state.gamma, beta: state.beta });
    const rn = rmsNorm(x, { eps, gamma: state.gamma });
    const share = meanShare(x);
    seen.textContent = `x = ${T.seen(x.map(f4).join(', '))}`;
    const meter = (label, value) => h('div', { class: 'gf__meter' }, h('dt', {}, label), h('dd', {}, value));
    stats.replaceChildren(meter(T.mean, f4(ln.mean)), meter(T.variance, f4(ln.variance)), meter(T.meanSquare, f4(rn.meanSquare)), meter(T.meanShare, pct(share)));

    const d1 = describe(ln.out);
    const d2 = describe(rn.out);
    const cell = (v) => h('span', { class: 'gf__mono', role: 'cell' }, v);
    const rowOf = (label, a, b, cls = '') => h('div', { class: `gf__orow${cls}`, role: 'row' }, h('span', { role: 'rowheader' }, label), cell(a), cell(b));
    table.replaceChildren(
      h('div', { class: 'gf__orow gf__ohead', role: 'row' }, ...T.cols.map((t) => h('span', { role: 'columnheader' }, t))),
      rowOf(T.rowsOut, ln.out.map(f4).join('  '), rn.out.map(f4).join('  '), ' is-main'),
      rowOf(T.rowMean, f4(d1.mean), f4(d2.mean)),
      rowOf(T.rowMs, f4(d1.meanSquare), f4(d2.meanSquare)),
      rowOf(T.rowLen, f4(d1.length), f4(d2.length)));
    dropsNote.textContent = T.drops(pct(share));

    const constant = ln.variance === 0 && !state.residual;
    const plain = state.gamma === 1 && state.beta === 0 && eps > 0;
    const short = plain && Number.isFinite(d1.length) && d1.length < 1.95 && ln.variance > 0 && rn.meanSquare > 0;
    edgeNote.textContent = constant ? T.constantNote : short ? `${T.shortNote(f4(d1.length))} ${T.lenNote(2)}` : T.lenNote(2);
    edgeNote.classList.toggle('is-bad', hasNaN(ln.out) || hasNaN(rn.out));
    if (hasNaN(ln.out) || hasNaN(rn.out)) edgeNote.textContent = `${T.nan}. ${edgeNote.textContent}`;

    resNote.replaceChildren(...(big ? [
      h('p', {}, T.residualNote),
      h('p', {}, T.residualLine(pct(big.share), rn.out.filter((_, i) => i !== BIG_INDEX).map(f4).join(', '), f4(rn.out[BIG_INDEX]))),
      h('p', {}, T.float16Line(num(SIZES[state.size]), num(big.square), big.overflowsFloat16), ' ', T.epsLine)] : []));
  }
  render();
}
