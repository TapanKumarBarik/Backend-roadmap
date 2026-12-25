import { h } from '../dom.js';
import { PLAY_GENAI_J } from '../../../config/play-genai-j.js';
import { IGNORE, MICRO, PAIRS, analyse, denominators } from '../traces/genaiSftMask.js';

export const SHEET = 'genaij';
const T = PLAY_GENAI_J.mask;
const list = (xs) => `[${xs.join(', ')}]`;

/** Two instruction and response pairs and two switches in; the padded batch with the label of every position, how many carry loss, and the loss averaged three ways. */
export function mount(body) {
  const state = { pairs: PAIRS.map((p) => [...p]), eos: true, maskPrompt: true, micro: MICRO.map((m) => ({ ...m })) };

  const textBox = (label, i, j) => h('input', { type: 'text', class: 'lec-input gj__text', value: state.pairs[i][j], maxlength: '120', 'aria-label': `${T.exampleLabel(i)}: ${label}`, autocomplete: 'off', spellcheck: 'false', onInput: (e) => { state.pairs[i][j] = e.target.value; render(); } });
  const exampleFields = state.pairs.map((_, i) => h('div', { class: 'gj__pair' }, h('b', { class: 'gj__mono' }, T.exampleLabel(i)),
    h('label', { class: 'gj__field' }, h('span', {}, T.instruction), textBox(T.instruction, i, 0)), h('label', { class: 'gj__field' }, h('span', {}, T.response), textBox(T.response, i, 1))));
  const eos = h('input', { type: 'checkbox', checked: true, onChange: () => { state.eos = eos.checked; render(); } });
  const mask = h('input', { type: 'checkbox', checked: true, onChange: () => { state.maskPrompt = mask.checked; render(); } });

  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const gridBox = h('div', { class: 'gj__batch', role: 'group', 'aria-label': T.gridLabel });
  const notes = h('div', {});
  const microInputs = state.micro.flatMap((m, i) => [
    h('label', { class: 'gj__field' }, h('span', {}, T.microTokens(i)), h('input', { type: 'number', class: 'lec-input gj__number', min: '0', max: '1000', step: '1', value: String(m.tokens), 'aria-label': T.microTokens(i), onInput: (e) => { m.tokens = Math.max(0, Math.min(1000, Math.round(Number(e.target.value)) || 0)); renderMicro(); } })),
    h('label', { class: 'gj__field' }, h('span', {}, T.microLoss(i)), h('input', { type: 'number', class: 'lec-input gj__number', min: '0', max: '20', step: '0.1', value: String(m.loss), 'aria-label': T.microLoss(i), onInput: (e) => { m.loss = Math.max(0, Math.min(20, Number(e.target.value) || 0)); renderMicro(); } }))]);
  const microBox = h('div', { class: 'gj__tablewrap' });
  const weightLine = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(
    h('p', { class: 'gj__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gj__pairs' }, ...exampleFields),
    h('div', { class: 'gj__checks' },
      h('label', { class: 'gj__check' }, eos, ' ', T.eos),
      h('label', { class: 'gj__check' }, mask, ' ', T.maskPrompt), h('small', {}, T.maskNote)),
    status, h('h4', { class: 'gj__h' }, T.gridTitle), gridBox, notes,
    h('h4', { class: 'gj__h' }, T.microTitle), h('p', { class: 'gj__hint' }, T.microToy), h('div', { class: 'gj__fields' }, ...microInputs), microBox, weightLine);

  function render() {
    const out = analyse(state.pairs, { eos: state.eos, maskPrompt: state.maskPrompt });
    const empty = state.pairs.some(([i, r]) => !i.trim() || !r.trim());
    status.textContent = `${T.count(out.scored, out.real, Math.round(out.share * 100))}${empty ? ` ${T.empty}` : ''}`;
    gridBox.replaceChildren(...out.rows.map((row, i) => h('div', { class: 'gj__example' },
      h('p', { class: 'gj__hint' }, T.perExample(i, row.prompt, row.answer, row.ids.length - row.real)),
      h('ul', { class: 'gj__cells' }, ...row.ids.map((id, k) => h('li', { class: `gj__cell${row.labels[k] === IGNORE ? ' is-ignored' : ' is-scored'}`, 'aria-label': T.cellLabel(row.tokens[k], id, row.labels[k]) },
        h('span', { class: 'gj__tok' }, row.tokens[k]), h('span', { class: 'gj__id gj__mono' }, String(id)), h('b', { class: 'gj__lab gj__mono' }, String(row.labels[k]))))),
      h('p', { class: 'gj__code gj__mono' }, `${T.idsRow}: ${list(row.ids)}`),
      h('p', { class: 'gj__code gj__mono' }, `${T.labelsRow}: ${list(row.labels)}`))));
    notes.replaceChildren(...[h('ul', { class: 'gj__legend' }, h('li', {}, h('i', { class: 'gj__swatch is-on', 'aria-hidden': 'true' }), ' ', T.legend.scored), h('li', {}, h('i', { class: 'gj__swatch', 'aria-hidden': 'true' }), ' ', T.legend.ignored)),
      state.eos ? null : h('p', { class: 'gj__hint' }, T.noEos), h('p', { class: 'gj__hint' }, T.padNote)].filter(Boolean));
    renderMicro();
  }

  function renderMicro() {
    const d = denominators(state.micro);
    const row = (label, value) => h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, value.toFixed(3)));
    microBox.replaceChildren(h('table', { class: 'gj__table' }, h('tbody', {}, row(T.rows.mean, d.mean), row(T.rows.naive, d.naive), row(T.rows.sum, d.sum))));
    weightLine.textContent = d.weights.length === 2 && d.ratio > 1.0000001 ? T.weightLine(d.weights[0], d.weights[1], d.ratio) : T.weightSame;
  }
  render();
}
