import { h } from '../dom.js';
import { PLAY } from '../../../config/play.js';
import { bitRow } from '../bitRow.js';
import { lowestBitRows } from '../traces.js';

const T = PLAY.lowest;

/** The two tricks on the lowest 1 bit (lecture 6): flip the bits of n and see n − 1, n & (n − 1), −n and n & −n in eight bits. */
export function mount(body) {
  let n = T.presets[0]; // 180, the number of the lecture's example
  const flip = (i) => { n ^= 1 << (7 - i); refresh(); };
  const rows = {
    n: bitRow(T.rows.n, flip),
    minusOne: bitRow(T.rows.minusOne, null),
    cleared: bitRow(T.rows.cleared, null),
    negated: bitRow(T.rows.negated, null),
    isolated: bitRow(T.rows.isolated, null)
  };
  const presets = T.presets.map((value) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { n = value; refresh(); } }, String(value)));
  const reads = h('p', { class: 'bt__note', 'aria-live': 'polite' });
  const notes = h('ul', { class: 'lb__notes' }, ...['minusOne', 'cleared', 'negated', 'isolated'].map((key) => h('li', { 'data-note': key }, T.notes[key])));

  function refresh() {
    const r = lowestBitRows(n);
    rows.n.update(r.n, null, r.isolated);
    rows.minusOne.update(r.minusOne, r.n);
    rows.cleared.update(r.cleared, r.n);
    rows.negated.update(r.negated, null);
    rows.isolated.update(r.isolated, r.n);
    presets.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === n)));
    reads.textContent = (r.n === 0 ? T.zero : T.reads(r.n, r.cleared, r.isolated)) + ' ' + T.changed;
  }

  body.replaceChildren(h('div', { class: 'bt lb' },
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.flip), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.preset }, ...presets))),
    rows.n.el, rows.minusOne.el,
    h('div', { class: 'bt__rule', 'aria-hidden': 'true' }),
    rows.cleared.el,
    h('div', { class: 'lb__gap', 'aria-hidden': 'true' }),
    rows.negated.el,
    h('div', { class: 'bt__rule', 'aria-hidden': 'true' }),
    rows.isolated.el,
    notes, reads));
  refresh();
  return null;
}
