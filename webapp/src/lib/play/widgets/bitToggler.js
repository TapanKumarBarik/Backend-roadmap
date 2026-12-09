import { h } from '../dom.js';
import { PLAY } from '../../../config/play.js';
import { BIT_OPS, writtenAs } from '../traces.js';

const T = PLAY.bits;
const WEIGHTS = [128, 64, 32, 16, 8, 4, 2, 1];
const START = { a: 0b01011010, b: 0b00001111, op: 'and' }; // 90 and 15: the mask keeps the low four bits of A

/** A row of eight cells: switches the reader can flip (A and B), or the result, which only shows. `update(value, differsFrom)` redraws it. */
function bitRow(name, onFlip) {
  const cells = WEIGHTS.map((weight, i) => {
    const place = 7 - i;
    const parts = [h('span', { class: 'bt__v' }, '0'), h('span', { class: 'bt__w', 'aria-hidden': 'true' }, String(weight))];
    const cell = onFlip
      ? h('button', { type: 'button', class: 'bt__bit', 'aria-pressed': 'false', onClick: () => onFlip(i) }, ...parts)
      : h('span', { class: 'bt__bit', role: 'img' }, ...parts);
    cell.dataset.place = String(place);
    return cell;
  });
  const tag = h('span', { class: 'bt__tag' }, name);
  const number = h('span', { class: 'bt__num' });
  const el = h('div', { class: 'bt__row' }, tag, h('div', { class: 'bt__bits', role: 'group', 'aria-label': T.switches(name) }, ...cells), number);
  return {
    el,
    tag,
    update(value, differsFrom) {
      const written = writtenAs(value);
      cells.forEach((cell, i) => {
        const on = (value >> (7 - i)) & 1;
        cell.classList.toggle('is-on', on === 1);
        cell.classList.toggle('is-changed', differsFrom != null && ((value ^ differsFrom) >> (7 - i) & 1) === 1);
        cell.firstChild.textContent = String(on);
        cell.setAttribute('aria-label', T.bit(name, 7 - i, WEIGHTS[i], on === 1));
        if (onFlip) cell.setAttribute('aria-pressed', String(on === 1));
      });
      number.textContent = T.equals(written.unsigned, written.hex);
    }
  };
}

/** The bit toggler of lecture 5: two rows of switches, an operation, and the result, with the number written in every base the lecture uses. */
export function mount(body) {
  const state = { ...START };
  const flip = (key) => (i) => { state[key] ^= 1 << (7 - i); refresh(); };
  const rowA = bitRow(T.rowA, flip('a'));
  const rowB = bitRow(T.rowB, flip('b'));
  const rowR = bitRow(T.result, null);

  const opButtons = Object.entries(BIT_OPS).map(([key, op]) => h('button', {
    type: 'button', class: 'ui-btn ui-btn--sm bt__op', 'aria-pressed': 'false', onClick: () => { state.op = key; refresh(); }
  }, op.label));
  const reads = Object.keys(T.reads).map((key) => {
    const value = h('dd', {});
    return { key, value, el: h('div', { class: 'bt__read' }, h('dt', {}, T.reads[key]), value) };
  });
  const note = h('p', { class: 'bt__note', 'aria-live': 'polite' });
  const use = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.a = BIT_OPS[state.op].run(state.a, state.b); refresh(); } }, T.useResult);
  const reset = h('button', { type: 'button', class: 'ui-btn ui-btn--sm ui-btn--ghost', onClick: () => { Object.assign(state, START); refresh(); } }, T.reset);

  function refresh() {
    const op = BIT_OPS[state.op];
    const result = op.run(state.a, state.b);
    rowA.update(state.a);
    rowB.update(state.b);
    rowB.el.hidden = !op.binary;
    rowR.tag.textContent = op.label;
    rowR.update(result, state.a);
    const written = writtenAs(result);
    for (const { key, value } of reads) value.textContent = written[key];
    opButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(Object.keys(BIT_OPS)[i] === state.op)));
    note.textContent = T.notes[state.op] + ' ' + (result !== state.a ? T.changed : '');
  }

  body.replaceChildren(h('div', { class: 'bt' },
    rowA.el,
    h('div', { class: 'bt__ops', role: 'group', 'aria-label': T.ops }, ...opButtons),
    rowB.el,
    h('div', { class: 'bt__rule', 'aria-hidden': 'true' }),
    rowR.el,
    h('dl', { class: 'bt__reads' }, ...reads.map((r) => r.el)),
    note,
    h('div', { class: 'bt__actions' }, use, reset)));
  refresh();
  return null;
}
