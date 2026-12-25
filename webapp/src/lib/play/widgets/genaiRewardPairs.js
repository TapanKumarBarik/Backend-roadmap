import { h } from '../dom.js';
import { PLAY_GENAI_K } from '../../../config/play-genai-k.js';
import { LESSON_GAPS, LESSON_SCORES, NAMES, SLIP, gapRow, passes, ranking } from '../traces/genaiRewardPairs.js';

export const SHEET = 'genaik';
const T = PLAY_GENAI_K.reward;
const f4 = (x) => x.toFixed(4).replace('-', '−');
const f3 = (x) => x.toFixed(3).replace('-', '−');
const num = (x) => String(x).replace('-', '−');

/** Move the score gap of one comparison and see the loss and the pull on it, as written and with a 10% slip; edit four scores and a shift and see six pairs and one mean loss. */
export function mount(body) {
  const state = { gap: 1, scores: LESSON_SCORES.slice(), shift: 0 };

  // one comparison
  const gapValue = h('b', { class: 'gk__mono' });
  const gapInput = h('input', { type: 'range', min: '-6', max: '12', step: '0.5', value: String(state.gap), 'aria-label': T.gap, onInput: () => { state.gap = Number(gapInput.value); render(); } });
  const presets = LESSON_GAPS.map((d) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.gap = d; render(); } }, num(d)));
  const gapTable = h('div', { class: 'gk__tablewrap' });
  const pullPlain = h('i');
  const pullSlip = h('i');
  const pullPlainNum = h('b', { class: 'gk__barvalue' });
  const pullSlipNum = h('b', { class: 'gk__barvalue' });
  const gapLine = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const bar = (label, fill, value, kind) => h('p', { class: `gk__bar gk__bar--${kind}` }, h('span', { class: 'gk__barlabel' }, label), h('span', { class: 'gk__track', 'aria-hidden': 'true' }, fill), value);

  // a ranking
  const scoreInputs = NAMES.map((name, i) => h('input', { type: 'number', class: 'lec-input gk__number', step: '0.1', value: String(state.scores[i]), 'aria-label': T.score(name), onInput: () => { const v = Number(scoreInputs[i].value); if (Number.isFinite(v) && scoreInputs[i].value !== '') { state.scores[i] = v; render(); } } }));
  const shiftValue = h('b', { class: 'gk__mono' });
  const shiftInput = h('input', { type: 'range', min: '-100', max: '100', step: '1', value: '0', 'aria-label': T.shift, onInput: () => { state.shift = Number(shiftInput.value); render(); } });
  const addHundred = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.shift = 100; render(); } }, T.addHundred);
  const reset = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.scores = LESSON_SCORES.slice(); state.shift = 0; scoreInputs.forEach((el, i) => { el.value = String(state.scores[i]); }); render(); } }, T.reset);
  const pairTable = h('div', { class: 'gk__tablewrap' });
  const meanLine = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const passLine = h('p', { class: 'gk__hint' });

  body.replaceChildren(
    h('p', { class: 'gk__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('h4', { class: 'gk__h' }, T.gapTitle),
    h('div', { class: 'gk__sliders' }, h('label', { class: 'gk__slide' }, h('span', {}, T.gap, ' ', gapValue), gapInput)),
    h('div', { class: 'lec-field' }, h('span', {}, T.gapPresets), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.gapPresets }, ...presets)),
    gapTable,
    h('div', { class: 'gk__bars' }, h('p', { class: 'gk__cap' }, T.pull), bar(T.rowPlain, pullPlain, pullPlainNum, 'plain'), bar(T.rowSlip, pullSlip, pullSlipNum, 'slip')),
    gapLine,
    h('h4', { class: 'gk__h' }, T.rankTitle),
    h('p', { class: 'gk__hint' }, T.rankIntro),
    h('div', { class: 'lec-controls' }, ...NAMES.map((name, i) => h('label', { class: 'lec-field' }, h('span', {}, name), scoreInputs[i]))),
    h('div', { class: 'gk__sliders' }, h('label', { class: 'gk__slide' }, h('span', {}, T.shift, ' ', shiftValue), shiftInput)),
    h('div', { class: 'gk__row' }, addHundred, reset),
    pairTable, meanLine, passLine);

  function table(head, rows) {
    return h('table', { class: 'gk__table' },
      h('thead', {}, h('tr', {}, ...head.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...rows.map((r) => h('tr', { class: r.cls || null }, h('th', { scope: 'row' }, ...r.head), ...r.cells.map((c) => h('td', {}, c))))));
  }

  function render() {
    const d = state.gap;
    gapValue.textContent = num(d);
    gapInput.value = String(d);
    gapInput.setAttribute('aria-valuetext', `d = ${num(d)}`);
    presets.forEach((b, i) => b.setAttribute('aria-pressed', String(LESSON_GAPS[i] === d)));
    const plain = gapRow(d, 0);
    const slip = gapRow(d, SLIP);
    const row = (label, r) => ({ head: [label], cells: [f4(r.p), f4(r.loss), f4(r.grad)] });
    gapTable.replaceChildren(table(T.columns, [row(T.rowPlain, plain), row(T.rowSlip, slip)]));
    pullPlain.style.width = `${Math.abs(plain.grad) * 100}%`;
    pullSlip.style.width = `${Math.abs(slip.grad) * 100}%`;
    pullPlainNum.textContent = f4(Math.abs(plain.grad));
    pullSlipNum.textContent = f4(Math.abs(slip.grad));
    gapLine.textContent = d < 0 ? T.gapWrong(Math.abs(d), Math.abs(plain.grad), Math.abs(slip.grad)) : T.gapLine(num(d), Math.abs(plain.grad), Math.abs(slip.grad));

    shiftValue.textContent = state.shift > 0 ? `+${state.shift}` : num(state.shift);
    shiftInput.value = String(state.shift);
    shiftInput.setAttribute('aria-valuetext', `${state.shift}`);
    const r = ranking(state.scores, state.shift);
    const at0 = ranking(state.scores, 0).mean;
    pairTable.replaceChildren(table(T.pairHead, r.rows.map((p) => ({ cls: p.d < 0 ? 'is-wrong' : null, head: [T.pairName(NAMES[p.i], NAMES[p.j]), p.d < 0 ? h('small', {}, ` ${T.wrongMark}`) : null], cells: [f3(p.d), f3(p.p), f3(p.loss)] }))));
    meanLine.textContent = T.meanLine(r.mean.toFixed(6), at0.toFixed(6), state.shift !== 0, r.wrong);
    const k = passes(NAMES.length);
    passLine.textContent = T.passes(NAMES.length, k.pairs, k.separate, k.batched);
  }
  render();
}
