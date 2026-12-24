import { h } from '../dom.js';
import { PLAY_GENAI_D } from '../../../config/play-genai-d.js';
import { num } from '../format.js';
import { DILUTION_S, MAX_EXP, MEMORY_N, MIN_EXP, dilution, dilutionTable, halfLength, layerCost, scoreMatrix, scoreNeeded } from '../traces/genaiDilution.js';

export const SHEET = 'genaid';
const T = PLAY_GENAI_D.dilution;
const LENGTHS = [8, 64, 512, 4096, 32768, 131072];

/** A weight the way the lesson prints it (4 decimals), or in exponent form when it is too small for that to show anything. */
const w4 = (x) => (x === 0 ? '0' : x < 0.0001 ? x.toExponential(2).replace('e-', ' × 10^−') : x.toFixed(4));
/** Bytes the way the lesson's table writes them: MiB (0.5 MiB, 32 MiB, 2,048 MiB, 32,768 MiB), KiB or bytes when a MiB would round to nothing. */
const size = (bytes) => {
  if (bytes >= 2 ** 18) return `${(bytes / 2 ** 20).toLocaleString('en-US', { maximumFractionDigits: 1 })} MiB`;
  if (bytes >= 1024) return `${(bytes / 1024).toLocaleString('en-US', { maximumFractionDigits: 1 })} KiB`;
  return `${bytes} bytes`;
};
const f1 = (x) => x.toLocaleString('en-US', { maximumFractionDigits: 1 });
const sText = (s) => (Number.isInteger(s) ? String(s) : s.toFixed(1));

/** Move the sequence length and the score of one position: the weight it keeps in the softmax, the weight the others share, the n x n score table in memory, and the cost against a recurrent layer. */
export function mount(body) {
  const state = { exp: 12, s: 10 };

  const slider = (label, min, max, step, key) => {
    const value = h('b', { class: 'gd__mono' });
    const input = h('input', { type: 'range', min, max, step, value: String(state[key]), 'aria-label': label, onInput: () => { state[key] = Number(input.value); render(); } });
    return { value, input, node: h('label', { class: 'gd__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sN = slider(T.length, MIN_EXP, MAX_EXP, 1, 'exp');
  const sS = slider(T.score, 0, 20, 0.5, 's');
  const lengthButtons = LENGTHS.map((n) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.exp = Math.round(Math.log2(n)); render(); } }, num(n)));
  const scoreButtons = DILUTION_S.map((s) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.s = s; render(); } }, String(s)));

  const bar = h('div', { class: 'gd__split', role: 'img' }, h('i', { class: 'gd__one' }), h('i', { class: 'gd__rest' }));
  const legend = h('ul', { class: 'gd__legend' }, h('li', { class: 'gd__chip gd__chip--one' }, h('i'), T.barOne), h('li', { class: 'gd__chip gd__chip--rest' }, h('i'), T.barRest));
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const facts = h('div', { class: 'gd__facts' });
  const tableWrap = h('div', { class: 'gd__tablewrap' });
  const memFacts = h('div', { class: 'gd__facts' });
  const memWrap = h('div', { class: 'gd__tablewrap' });
  const costFacts = h('div', { class: 'gd__facts' });
  const costNote = h('p', { class: 'gd__hint' });

  const fact = (label, value, note) => h('p', { class: 'gd__fact' }, h('span', { class: 'gd__factlabel' }, label), h('b', {}, value), h('small', {}, note));

  body.replaceChildren(
    h('p', { class: 'gd__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('p', { class: 'gd__formula gd__mono' }, T.formula),
    h('div', { class: 'gd__sliders' }, sN.node, sS.node),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.lessonRows), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.lessonRows }, ...lengthButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.lessonScores), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.lessonScores }, ...scoreButtons))),
    bar, legend, result,
    h('h4', { class: 'gd__h' }, T.factsTitle), facts,
    h('h4', { class: 'gd__h' }, T.tableTitle), tableWrap, h('p', { class: 'gd__hint' }, T.tableNote),
    h('h4', { class: 'gd__h' }, T.memoryTitle), memFacts, memWrap,
    h('h4', { class: 'gd__h' }, T.costTitle), costFacts, costNote, h('p', { class: 'gd__hint' }, T.unitsNote));

  function render() {
    const n = 2 ** state.exp;
    const s = state.s;
    const r = dilution(n, s);
    sN.value.textContent = num(n);
    sN.input.value = String(state.exp);
    sN.input.setAttribute('aria-valuetext', `n = ${num(n)}, ${T.lengthOf(state.exp)}`);
    sS.value.textContent = sText(s);
    sS.input.value = String(s);
    sS.input.setAttribute('aria-valuetext', `s = ${sText(s)}`);
    lengthButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(LENGTHS[i] === n)));
    scoreButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(DILUTION_S[i] === s)));

    const pct = r.weight * 100;
    bar.setAttribute('aria-label', T.barLabel(w4(r.weight)));
    bar.firstChild.style.width = `${Math.max(pct, 0.6)}%`;
    bar.lastChild.style.width = `${Math.max(100 - pct, 0.6)}%`;
    bar.firstChild.textContent = pct >= 24 ? w4(r.weight) : '';
    bar.lastChild.textContent = 100 - pct >= 24 ? w4(r.others) : '';
    result.textContent = T.result(n, sText(s), w4(r.weight), w4(r.others), w4(r.each));

    const half = halfLength(s);
    facts.replaceChildren(
      fact(T.facts.half, num(Math.round(half)), T.facts.halfNote(sText(s))),
      fact(T.facts.need, n > 1 ? scoreNeeded(n, 0.9).toFixed(1) : '0', T.facts.needNote(num(n))),
      fact(T.facts.oneHop, '1', T.facts.oneHopNote));

    tableWrap.replaceChildren(h('table', { class: 'gd__table' },
      h('thead', {}, h('tr', {}, ...T.tableHead.map((t, i) => h('th', { scope: 'col', class: i > 0 && DILUTION_S[i - 1] === s ? 'is-col' : null }, t)))),
      h('tbody', {}, ...dilutionTable().map((row) => h('tr', { class: row.n === n ? 'is-now' : null },
        h('th', { scope: 'row' }, num(row.n), row.n === n ? h('small', {}, ` ← ${T.tableNow}`) : null),
        ...row.cells.map((c, i) => h('td', { class: row.n === n && DILUTION_S[i] === s ? 'is-hit' : null }, w4(c))))))));

    const m = scoreMatrix(n);
    const base = scoreMatrix(512);
    memFacts.replaceChildren(
      fact(T.memory.scores, num(m.scores), T.memory.scoresNote(n)),
      fact(T.memory.size, size(m.bytes), T.memory.sizeNote),
      fact(T.memory.grow, n === 512 ? '1 ×' : `${f1(m.scores / base.scores)} ×`, T.memory.growNote(f1(n / 512), f1(m.scores / base.scores))));
    memWrap.replaceChildren(h('table', { class: 'gd__table' },
      h('thead', {}, h('tr', {}, ...T.memoryHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...MEMORY_N.map((k) => { const row = scoreMatrix(k); return h('tr', { class: k === n ? 'is-now' : null }, h('th', { scope: 'row' }, num(k)), h('td', {}, num(row.scores)), h('td', {}, size(row.bytes))); }))));

    const c = layerCost(n);
    costFacts.replaceChildren(
      fact(T.cost.attention, num(c.attention), `n = ${num(n)}, d = 512`),
      fact(T.cost.recurrent, num(c.recurrent), `n = ${num(n)}, d = 512`),
      fact(T.cost.ratio, c.ratio.toLocaleString('en-US', { maximumFractionDigits: 3 }), `${num(n)} / 512`));
    costNote.textContent = T.cost.note(n, c.ratio);
  }
  render();
}
