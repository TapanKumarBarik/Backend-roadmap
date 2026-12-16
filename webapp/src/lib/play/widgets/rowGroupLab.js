import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { COLUMNS, DEFAULT_FILTER, GROUP_SIZES, ORDERS, RANGES, ROWS, bound, prune } from '../ml/rowGroups.js';

export const SHEET = 'ml';
const T = PLAY_ML.rowgroups;
const W = 640;
const H = 96;
const n = (x) => x.toLocaleString('en-US');

/** Filter a real table stored in Parquet row groups: which groups does the reader skip, and how much is decoded? The photograph's pixels, stored in two orders. */
export function mount(body) {
  const state = { order: 'photo', size: 10000, column: 'y', low: 0, high: 30, wanted: new Set(['r']) };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const seg = (name, keys, labelOf, onPick, current) => {
    const buttons = keys.map((k) => button(labelOf(k), () => { onPick(k); render(); }));
    return { buttons, keys, current, node: h('div', { class: 'lec-field' }, h('span', {}, name), h('div', { class: 'lec-seg', role: 'group', 'aria-label': name }, ...buttons)) };
  };
  const segs = [
    seg(T.order, ORDERS, (k) => T.orders[k], (k) => { state.order = k; }, () => state.order),
    seg(T.size, GROUP_SIZES, (k) => n(k), (k) => { state.size = k; }, () => state.size),
    seg(T.column, COLUMNS, (k) => T.columns[k], (k) => { state.column = k; [state.low, state.high] = DEFAULT_FILTER[k]; }, () => state.column),
  ];
  const input = (label, key) => {
    const el = h('input', { type: 'number', class: 'mlrg__num', 'aria-label': label, inputmode: 'numeric' });
    el.addEventListener('input', () => {
      state[key] = bound(el.value, state.column, state[key]);
      render(false);
    });
    return { el, node: h('label', { class: 'lec-field' }, h('span', {}, label), el) };
  };
  const lowInput = input(T.low, 'low');
  const highInput = input(T.high, 'high');
  const checks = COLUMNS.map((c) => {
    const box = h('input', { type: 'checkbox', 'aria-label': T.columns[c] });
    box.addEventListener('change', () => { if (box.checked) state.wanted.add(c); else state.wanted.delete(c); render(false); });
    return { c, box, node: h('label', { class: 'mlrg__check' }, box, T.columns[c]) };
  });
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlrg__svg', role: 'img', 'aria-label': T.label });
  const tableBody = h('tbody');
  const table = h('table', { class: 'mlsum__table' }, h('thead', {}, h('tr', {}, ...T.header.map((c) => h('th', { scope: 'col' }, c)))), tableBody);
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(
    h('div', { class: 'lec-controls' }, ...segs.map((x) => x.node)),
    h('div', { class: 'lec-controls' }, lowInput.node, highInput.node, h('div', { class: 'lec-field' }, h('span', {}, T.wanted), h('div', { class: 'mlrg__checks' }, ...checks.map((c) => c.node)))),
    svg,
    h('div', { class: 'mlbc__tablewrap' }, table),
    status);

  function render(syncInputs = true) {
    const [lo, hi] = RANGES[state.column];
    if (state.low > state.high) [state.low, state.high] = [state.high, state.low];
    if (syncInputs) {
      lowInput.el.value = state.low;
      highInput.el.value = state.high;
    }
    for (const el of [lowInput.el, highInput.el]) { el.min = lo; el.max = hi; }
    checks.forEach((c) => { c.box.checked = state.wanted.has(c.c); });
    const r = prune({ order: state.order, size: state.size, column: state.column, low: state.low, high: state.high, wanted: [...state.wanted] });

    svg.replaceChildren();
    const gap = r.groups > 40 ? 1 : 3;
    const w = (W - 24 - gap * (r.groups - 1)) / r.groups;
    r.read.forEach((on, g) => svg.append(s('rect', { class: on ? 'mlrg__on' : 'mlrg__off', x: 12 + g * (w + gap), y: 30, width: w, height: 40 })));
    svg.append(
      s('text', { class: 'mlrg__note', x: 12, y: 18 }, T.strip(r.groups, n(state.size))),
      s('text', { class: 'mlrg__note', x: W - 12, y: 18, 'text-anchor': 'end' }, T.legend),
      s('text', { class: 'mlrg__note', x: 12, y: 90 }, T.first), s('text', { class: 'mlrg__note', x: W - 12, y: 90, 'text-anchor': 'end' }, T.last));
    svg.setAttribute('aria-label', T.summarySvg(r.readGroups, r.groups));

    const share = (a, b) => `${((a / b) * 100).toFixed(1)}%`;
    const rows = [
      [T.rows.groups, `${r.readGroups} of ${r.groups}`, share(r.readGroups, r.groups)],
      [T.rows.rows, n(r.rowsRead), share(r.rowsRead, ROWS)],
      [T.rows.values, `${n(r.values)} (${r.columns} column${r.columns === 1 ? '' : 's'})`, share(r.values, r.wholeTable)],
      [T.rows.matches, n(r.matches), r.rowsRead ? T.perRead(share(r.matches, r.rowsRead)) : '-'],
    ];
    tableBody.replaceChildren(...rows.map((row) => h('tr', {}, ...row.map((c, j) => h(j === 0 ? 'th' : 'td', j === 0 ? { scope: 'row' } : {}, c)))));
    for (const sg of segs) sg.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(String(sg.keys[i]) === String(sg.current()))));
    status.textContent = T.summary(r.readGroups, r.groups, n(r.values), n(r.wholeTable));
  }

  render();
}
