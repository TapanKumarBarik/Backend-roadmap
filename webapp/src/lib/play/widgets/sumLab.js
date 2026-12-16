import { h } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { ADDENDS, COUNTS, METHODS, digitsOf, sumCopies } from '../ml/summation.js';

export const SHEET = 'ml';
const T = PLAY_ML.sum;

/** 3 significant digits; big and small numbers as m e n. */
const fmtError = (x) => (x === 0 ? '0' : x.toExponential(2).replace('e-', ' × 10⁻').replace('e+', ' × 10⁺'));

/** Add n copies of one number four ways: one at a time in float32, pairwise, Kahan's compensated sum, and in float64. Shows how far each ends from the exact sum. */
export function mount(body) {
  const state = { n: 1000000, addend: 'tenth' };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const seg = (name, keys, labelOf, key) => {
    const buttons = keys.map((k) => button(labelOf(k), () => { state[key] = k; render(); }));
    return { buttons, keys, key, node: h('div', { class: 'lec-field' }, h('span', {}, name), h('div', { class: 'lec-seg', role: 'group', 'aria-label': name }, ...buttons)) };
  };
  const countSeg = seg(T.count, COUNTS, (n) => n.toLocaleString('en-US'), 'n');
  const addendSeg = seg(T.addend, Object.keys(ADDENDS), (k) => T.addends[k], 'addend');
  const tableBody = h('tbody');
  const table = h('table', { class: 'mlsum__table' }, h('thead', {}, h('tr', {}, ...T.columns.map((c) => h('th', { scope: 'col' }, c)))), tableBody);
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(
    h('div', { class: 'lec-controls' }, countSeg.node, addendSeg.node),
    h('div', { class: 'mlbc__tablewrap' }, table),
    status);

  function render() {
    const value = ADDENDS[state.addend];
    const results = METHODS.map((m) => sumCopies(m, value, state.n));
    tableBody.replaceChildren();
    for (const r of results) {
      const digits = digitsOf(r.error);
      tableBody.append(h('tr', {},
        h('td', {}, T.methods[r.method]),
        h('td', {}, r.got.toLocaleString('en-US', { maximumFractionDigits: 4 })),
        h('td', {}, fmtError(r.error)),
        h('td', {}, h('span', { class: 'mlsum__bar', style: `width:${Math.round((digits / 16) * 100)}%`, 'aria-hidden': 'true' }), ` ${digits.toFixed(1)}`)));
    }
    for (const sg of [countSeg, addendSeg]) sg.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(String(sg.keys[i]) === String(state[sg.key]))));
    const exact = results[0].exact;
    const worst = results.reduce((a, b) => (b.error > a.error ? b : a));
    status.textContent = worst.error === 0 ? T.allExact(state.n.toLocaleString('en-US')) : T.summary(state.n.toLocaleString('en-US'), exact.toLocaleString('en-US', { maximumFractionDigits: 4 }), T.methods[worst.method], fmtError(worst.error));
  }

  render();
}
