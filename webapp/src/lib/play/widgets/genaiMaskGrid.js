import { h } from '../dom.js';
import { PLAY_GENAI_D } from '../../../config/play-genai-d.js';
import { NEG, SCORES, TYPES, allowedGrid, countAllowed, emptyRows, leakTests, maskedWeights } from '../traces/genaiMask.js';

export const SHEET = 'genaid';
const T = PLAY_GENAI_D.mask;
const SIZES = [4, 8];
const FILLS = ['neg', 'zero'];
const fillValue = (f) => (f === 'neg' ? NEG : 0);
const fillText = (f) => (f === 'neg' ? '−∞' : '0');
const w3 = (x) => (Number.isNaN(x) ? T.nanWord : String(Math.round(x * 1000) / 1000));
const pct1 = (x) => (Number.isNaN(x) ? T.nanWord : `${(x * 100).toFixed(1)}%`);
const moved = (x) => (x === 0 ? '0.0' : String(Math.round(x * 10000) / 10000));
const scoreText = (x) => String(x).replace('-', '−');

/** A small token grid with five mask types: which cells a query may read, what a forbidden score written as -infinity or as 0 does to each row, and the leak tests of the lesson. */
export function mount(body) {
  const state = { n: 4, type: 'causal', pad: 0, window: 3, prefix: 3, fill: 'zero' };

  const buttons = (items, label, pick, name) => h('div', { class: 'lec-seg', role: 'group', 'aria-label': label }, ...items.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { pick(item); render(); } }, name(item))));
  const sizeButtons = buttons(SIZES, T.size, (n) => { state.n = n; state.window = Math.min(state.window, n); state.prefix = Math.min(state.prefix, n); }, (n) => T.sizes[n]);
  const typeButtons = buttons(TYPES, T.type, (t) => { state.type = t; if (t === 'padding' && state.pad < 1) state.pad = 1; }, (t) => T.types[t]);
  const fillButtons = buttons(FILLS, T.fill, (f) => { state.fill = f; }, (f) => T.fills[f]);

  const slider = (label, key, min, max) => {
    const value = h('b', { class: 'gd__mono' });
    const input = h('input', { type: 'range', min, max, step: '1', value: String(state[key]), 'aria-label': label, onInput: () => { state[key] = Number(input.value); render(); } });
    const node = h('label', { class: 'gd__slide' }, h('span', {}, label, ' ', value), input);
    return { key, value, input, node };
  };
  const sPad = slider(T.pad, 'pad', 0, 3);
  const sWin = slider(T.window, 'window', 1, 8);
  const sPre = slider(T.prefix, 'prefix', 0, 8);
  const fillField = h('div', { class: 'lec-field' }, h('span', {}, T.fill), fillButtons);

  const typeNote = h('p', { class: 'gd__hint' });
  const grid = h('div', { class: 'gm__grid', role: 'table' });
  const count = h('p', { class: 'gd__hint' });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const rowsBox = h('div', { class: 'gm__rows' });
  const leakBox = h('div', { class: 'gm__leak' });
  const shapeNote = h('p', { class: 'gd__hint' });

  body.replaceChildren(
    h('p', { class: 'gd__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.size), sizeButtons),
      h('div', { class: 'lec-field' }, h('span', {}, T.type), typeButtons),
      fillField),
    typeNote,
    h('div', { class: 'gd__sliders' }, sPad.node, sWin.node, sPre.node),
    h('h4', { class: 'gd__h' }, T.gridTitle), grid, count, result,
    rowsBox, leakBox, shapeNote);

  function render() {
    const n = state.n;
    const small = n === 4;
    const opts = { pad: state.pad, window: state.window, prefix: state.prefix };
    sizeButtons.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(SIZES[i] === n)));
    typeButtons.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(TYPES[i] === state.type)));
    fillButtons.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(FILLS[i] === state.fill)));
    fillField.hidden = !small;
    typeNote.textContent = T.typeNote[state.type];

    sPad.input.min = state.type === 'padding' ? '1' : '0';
    sWin.input.max = String(n);
    sPre.input.max = String(n);
    sWin.node.hidden = state.type !== 'window';
    sPre.node.hidden = state.type !== 'prefix';
    for (const sl of [sPad, sWin, sPre]) { sl.input.value = String(state[sl.key]); sl.value.textContent = String(state[sl.key]); sl.input.setAttribute('aria-valuetext', `${state[sl.key]}`); }

    const allowed = allowedGrid(state.type, n, opts);
    const cells = n * n;
    const yes = countAllowed(allowed);
    const fill = fillValue(state.fill);
    grid.style.setProperty('--gm-n', String(n));
    grid.setAttribute('aria-label', T.gridLabel(T.types[state.type], yes, cells));
    const head = [h('span', { class: 'gm__corner', role: 'columnheader' }, ''), ...Array.from({ length: n }, (_, j) => h('span', { class: `gm__colhead${j < state.pad ? ' is-pad' : ''}`, role: 'columnheader' }, T.colName(j), j < state.pad ? h('small', {}, T.padSlot) : null))];
    const body2 = allowed.flatMap((row, i) => [
      h('span', { class: 'gm__rowhead', role: 'rowheader' }, T.rowName(i)),
      ...row.map((ok, j) => {
        const text = small ? (ok ? scoreText(SCORES[i][j]) : fillText(state.fill)) : (ok ? '#' : '.');
        const label = `${T.rowName(i)}, ${T.colName(j)}: ${ok ? T.cellYes : T.cellNo}${small ? `, ${text}` : ''}`;
        return h('span', { class: `gm__cell ${ok ? 'is-yes' : 'is-no'}${j < state.pad ? ' is-padcol' : ''}`, role: 'cell', 'aria-label': label }, text);
      })]);
    grid.replaceChildren(...head, ...body2);
    count.textContent = T.allowedCount(yes, cells);

    shapeNote.textContent = small ? '' : `${T.shapeNote} ${T.shapeOnly}`;
    rowsBox.hidden = !small;
    leakBox.hidden = !small;
    if (!small) { rowsBox.replaceChildren(); leakBox.replaceChildren(); result.textContent = `${T.types[state.type]}: ${T.allowedCount(yes, cells)}`; return; }

    const rows = maskedWeights(SCORES, allowed, fill);
    const empty = emptyRows(allowed);
    rowsBox.replaceChildren(
      h('h4', { class: 'gd__h' }, T.rowsTitle),
      h('div', { class: 'gd__tablewrap' }, h('table', { class: 'gd__table' },
        h('thead', {}, h('tr', {}, ...T.rowHead.map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, ...rows.map((r, i) => h('tr', { class: r.nothingToRead ? 'is-empty' : null },
          h('th', { scope: 'row' }, String(i), r.nothingToRead ? h('small', {}, ` ${T.nothing}`) : null),
          h('td', { class: 'gd__mono' }, `[${r.weights.map((x, j) => (allowed[i][j] ? w3(x) : `${w3(x)}*`)).join(', ')}]`),
          h('td', { class: r.forbidden > 0 || Number.isNaN(r.forbidden) ? 'is-bad' : null }, pct1(r.forbidden))))))),
      h('p', { class: 'gd__hint' }, '* ', T.cellNo),
      ...(empty.length ? [h('p', { class: 'gd__hint is-alert' }, state.fill === 'neg' ? T.nanNote : T.uniformNote)] : []));

    const leaks = leakTests(allowed, fill);
    const verdict = (xs) => (xs.some((x) => x > 0) ? T.verdict.leaks : T.verdict.clean);
    leakBox.replaceChildren(
      h('h4', { class: 'gd__h' }, T.leakTitle),
      h('div', { class: 'gd__tablewrap' }, h('table', { class: 'gd__table' },
        h('thead', {}, h('tr', {}, ...T.leakHead.map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {},
          h('tr', {}, h('th', { scope: 'row' }, T.leakLast), h('td', {}, T.leakLastRows), h('td', { class: leaks.lastToken.some((x) => x > 0) ? 'is-bad' : 'is-good' }, `[${leaks.lastToken.map(moved).join(', ')}]`)),
          h('tr', {}, h('th', { scope: 'row' }, T.leakPad), h('td', {}, T.leakPadRows), h('td', { class: leaks.padSlot.some((x) => x > 0) ? 'is-bad' : 'is-good' }, `[${leaks.padSlot.map(moved).join(', ')}]`))))),
      h('p', { class: 'gd__hint' }, `${T.leakNote} ${verdict(leaks.lastToken)}${state.pad === 0 ? ` ${T.verdict.padOnlyNote}` : ''}`));
    result.textContent = T.result(T.types[state.type], fillText(state.fill), rows.map((r) => pct1(r.forbidden)).join(', '), `[${leaks.lastToken.map(moved).join(', ')}]`, `[${leaks.padSlot.map(moved).join(', ')}]`);
  }
  render();
}
