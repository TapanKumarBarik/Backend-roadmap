import { h } from '../dom.js';
import { PLAY_GENAI_L } from '../../../config/play-genai-l.js';
import { BLOCKS, NF4, UNIFORM, bitsPerWeight, errorAt, gaps, outlierBlock, roundOne } from '../traces/genaiNf4.js';

export const SHEET = 'genail';
const T = PLAY_GENAI_L.nf4;
const f4 = (x) => (x < 0 ? `−${Math.abs(x).toFixed(4)}` : x.toFixed(4));
const f5 = (x) => x.toFixed(5);
const LEVELS = { nf4: NF4, uniform: UNIFORM };

/** The 16 NF4 levels against 16 even ones, one weight to round by hand, and the round-trip error at four block sizes with and without one outlier. */
export function mount(body) {
  const state = { weight: 0.1, outlier: false, block: 64 };

  const ticks = {};
  const rows = Object.keys(LEVELS).map((k) => {
    ticks[k] = LEVELS[k].map((v) => h('i', { class: 'gl__tick', style: `left:${((v + 1) * 50).toFixed(3)}%` }));
    const marker = h('b', { class: 'gl__marker', 'aria-hidden': 'true' });
    ticks[k].marker = marker;
    return h('div', { class: 'gl__rulerrow' }, h('span', { class: 'gl__rowname' }, T.rows[k]), h('span', { class: 'gl__ruler' }, ...ticks[k], marker));
  });
  const rulerBox = h('div', { class: 'gl__rulerbox', role: 'img', 'aria-label': T.rulerLabel }, ...rows);
  const weightValue = h('b', { class: 'gl__mono' });
  const weight = h('input', { type: 'range', min: '-1', max: '1', step: '0.005', value: String(state.weight), 'aria-label': T.weight, onInput: () => { state.weight = Number(weight.value); render(); } });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const gapLine = h('p', { class: 'gl__hint' });
  const outlier = h('input', { type: 'checkbox', onChange: () => { state.outlier = outlier.checked; render(); } });
  const blockButtons = BLOCKS.map((b) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.block = b; render(); } }, T.blockSizes(b)));
  const tableBox = h('div', { class: 'gl__tablewrap' });
  const summary = h('p', { class: 'gl__hint', role: 'status', 'aria-atomic': 'true' });
  const blockLine = h('p', { class: 'gl__hint' });

  body.replaceChildren(
    h('p', { class: 'gl__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('h4', { class: 'gl__h' }, T.rulerTitle), rulerBox,
    h('label', { class: 'gl__slide' }, h('span', {}, T.weight, ' ', weightValue), weight),
    result, gapLine,
    h('h4', { class: 'gl__h' }, T.errorTitle),
    h('label', { class: 'gl__check' }, outlier, ' ', T.outlier),
    tableBox, h('p', { class: 'gl__hint' }, T.tableNote), summary,
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.blockLabel), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.blockLabel }, ...blockButtons))),
    h('h4', { class: 'gl__h' }, T.blockTitle), blockLine);

  function render() {
    const v = state.weight;
    weightValue.textContent = T.weightValue(v.toFixed(3).replace('-', '−'));
    weight.setAttribute('aria-valuetext', T.weightValue(v.toFixed(3)));
    const lines = [];
    for (const k of Object.keys(LEVELS)) {
      const r = roundOne(LEVELS[k], v, 1);
      ticks[k].forEach((t, i) => t.classList.toggle('is-hit', i === r.index));
      ticks[k].marker.style.left = `${((Math.min(1, Math.max(-1, v)) + 1) * 50).toFixed(3)}%`;
      lines.push(T.readout(T.rows[k], v.toFixed(3).replace('-', '−'), f4(r.level), f4(Math.abs(v - r.level))));
    }
    result.textContent = lines.join(' ');
    const g = gaps(NF4);
    gapLine.textContent = `${T.readoutNote} ${T.gapsLine(g[7].toFixed(3), g[0].toFixed(3))}`;

    blockButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(BLOCKS[i] === state.block)));
    const head = h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)));
    const rowsOut = BLOCKS.map((b) => {
      const e = errorAt(b, state.outlier);
      return h('tr', { class: b === state.block ? 'is-now' : '' }, h('th', { scope: 'row' }, String(b)), h('td', {}, bitsPerWeight(b).toFixed(b <= 256 ? 3 : 4)), h('td', {}, f5(e.nf4)), h('td', {}, f5(e.uniform)));
    });
    tableBox.replaceChildren(h('table', { class: 'gl__table' }, h('thead', {}, head), h('tbody', {}, ...rowsOut)));
    const e64 = errorAt(64, state.outlier);
    const e16 = errorAt(16384, state.outlier);
    summary.textContent = state.outlier ? T.withOutlier(f5(e64.nf4), f5(e16.nf4), (e16.nf4 / e64.nf4).toFixed(1)) : T.noOutlier(f5(e64.nf4), f5(e64.uniform));
    const o = outlierBlock(state.block, state.outlier);
    blockLine.textContent = T.blockLine(o.size, o.scale.toFixed(4), o.stepNf4.toFixed(4), o.zerosNf4);
  }
  render();
}
