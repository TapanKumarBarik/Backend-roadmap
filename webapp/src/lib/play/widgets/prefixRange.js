import { h } from '../dom.js';
import { PLAY_PREFIX } from '../../../config/play-prefix.js';
import { cellRow } from '../cells.js';
import { prefixArray, rangeSum } from '../traces/prefix.js';

export const SHEET = 'prefix';
const T = PLAY_PREFIX.range;

/** Pick a range of the array and see its sum as one subtraction of two prefix sums (lecture 11). */
export function mount(body) {
  const values = T.values;
  const P = prefixArray(values);
  let l = 1;
  let r = 5;
  let anchor = null; // the first click of a range, until the second one arrives

  const aRow = cellRow(values, { label: T.arrayLabel, onPick: (i) => pick(i) });
  const pRow = cellRow(P, { label: T.prefixLabel });
  const line = h('p', { class: 'wb__line', 'aria-live': 'polite' });
  const buttons = T.asked.map(([from, to]) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => set(from, to) }, T.ask(from, to)));

  function pick(i) {
    if (anchor == null) {
      anchor = i;
      set(i, i, T.started(i));
    } else {
      const from = Math.min(anchor, i);
      const to = Math.max(anchor, i);
      anchor = null;
      set(from, to);
    }
  }

  function set(from, to, text) {
    l = from;
    r = to;
    if (text == null) anchor = null;
    aRow.mark((i) => (i >= l && i <= r ? 'hit' : 'dim'));
    pRow.mark((k) => (k === l || k === r + 1 ? 'now' : 'dim'));
    pRow.pointers({ l, 'r + 1': r + 1 });
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.asked[i][0] === l && T.asked[i][1] === r)));
    const { total, high, low } = rangeSum(P, l, r);
    line.textContent = text ?? T.line(l, r, high, low, total, r - l + 1);
  }

  body.replaceChildren(h('div', { class: 'pf' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons)),
    h('p', { class: 'ds__label' }, T.arrayLabel), aRow.el,
    h('p', { class: 'ds__label' }, T.prefixLabel), pRow.el,
    h('p', { class: 'pf__hint' }, T.hint),
    line));
  set(l, r);
  return null;
}
