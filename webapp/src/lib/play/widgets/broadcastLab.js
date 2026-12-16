import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { PRESETS, broadcast, countOf, parseShape, showShape } from '../ml/broadcast.js';

export const SHEET = 'ml';
const T = PLAY_ML.broadcast;

const W = 520;
const H = 120;
const CELL = 16;
const MAX_DRAWN = 8; // the picture is only drawn when every size is at most this

/** Two shapes lined up on the right, axis by axis, with the result (or the pair that fails), the memory it needs, and a picture for small 2-D shapes. */
export function mount(body) {
  const state = { a: '(3, 1)', b: '(1, 4)', itemsize: 8 };

  const input = (label, key) => {
    const field = h('input', { type: 'text', class: 'mlbc__input', value: state[key], spellcheck: 'false', autocomplete: 'off', 'aria-label': label, onInput: () => { state[key] = field.value; render(); } });
    return { field, node: h('label', { class: 'mlbc__field' }, h('span', {}, label), field) };
  };
  const inA = input(T.shapeA, 'a');
  const inB = input(T.shapeB, 'b');
  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const presetButtons = PRESETS.map((p) => button(`${showShape(p.a)} + ${showShape(p.b)}`, () => {
    state.a = showShape(p.a);
    state.b = showShape(p.b);
    inA.field.value = state.a;
    inB.field.value = state.b;
    render();
  }));
  const sizeButtons = [4, 8].map((n) => button(T.size(n), () => { state.itemsize = n; render(); }));

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlbc__svg', role: 'img', 'aria-label': T.label });
  const tableBody = h('tbody');
  const table = h('table', { class: 'mlbc__table' },
    h('thead', {}, h('tr', {}, ...T.columns.map((c) => h('th', { scope: 'col' }, c)))), tableBody);
  const readout = (name) => { const value = h('b'); return { value, node: h('div', { class: 'mlfit__cell' }, h('span', {}, name), value) }; };
  const cells = { shape: readout(T.rShape), count: readout(T.rCount), bytes: readout(T.rBytes) };
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(
    h('div', { class: 'lec-controls' }, inA.node, inB.node, h('div', { class: 'lec-field' }, h('span', {}, T.itemsize), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.itemsize }, ...sizeButtons))),
    h('div', { class: 'lec-controls mlbc__presets' }, ...presetButtons),
    h('div', { class: 'mlfit__stage' }, svg),
    h('div', { class: 'mlbc__tablewrap' }, table),
    h('div', { class: 'mlfit__grid4' }, ...Object.values(cells).map((c) => c.node)),
    status);

  /** A block of cells; the ones past `real` are the copies that broadcasting only pretends to make. */
  function block(x, y, rows, cols, realRows, realCols, cls) {
    const g = s('g', { 'aria-hidden': 'true' });
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const real = i < realRows && j < realCols;
        g.append(s('rect', { class: `mlbc__cell ${cls}${real ? '' : ' mlbc__cell--ghost'}`, x: x + j * CELL, y: y + i * CELL, width: CELL, height: CELL }));
      }
    }
    return g;
  }

  function drawPicture(a, b, shape) {
    svg.replaceChildren();
    const two = (sh) => (sh.length === 1 ? [1, sh[0]] : sh);
    const small = (sh) => sh.length <= 2 && Math.max(...sh) <= MAX_DRAWN;
    if (!small(a) || !small(b) || (shape && !small(shape))) {
      svg.setAttribute('viewBox', `0 0 ${W} 70`);
      svg.append(s('text', { class: 'mlbc__note', x: W / 2, y: 38, 'text-anchor': 'middle' }, shape || !small(a) || !small(b) ? T.tooBig : T.noPicture));
      return;
    }
    const [ar, ac] = two(a);
    const [br, bc] = two(b);
    const [rr, rc] = shape ? two(shape) : [Math.max(ar, br), Math.max(ac, bc)];
    const baseY = 40;
    svg.setAttribute('viewBox', `0 0 ${W} ${baseY + rr * CELL + 16}`);
    const parts = [
      { label: T.picA, rows: shape ? rr : ar, cols: shape ? rc : ac, realRows: ar, realCols: ac, cls: 'mlbc__cell--a' },
      { label: T.picB, rows: shape ? rr : br, cols: shape ? rc : bc, realRows: br, realCols: bc, cls: 'mlbc__cell--b' }
    ];
    if (shape) parts.push({ label: T.picResult, rows: rr, cols: rc, realRows: rr, realCols: rc, cls: 'mlbc__cell--out' });
    let x = 12;
    parts.forEach((p, i) => {
      svg.append(s('text', { class: 'mlbc__title', x, y: 24 }, p.label), block(x, baseY, p.rows, p.cols, p.realRows, p.realCols, p.cls));
      const width = p.cols * CELL;
      if (i < 2) svg.append(s('text', { class: 'mlbc__op', x: x + width + 20, y: baseY + (p.rows * CELL) / 2 + 6, 'text-anchor': 'middle' }, i === 0 ? '+' : '='));
      x += width + 44;
    });
    if (!shape) svg.append(s('text', { class: 'mlbc__fail', x: x - 8, y: baseY + 14 }, T.picFail));
  }

  function render() {
    const a = parseShape(state.a);
    const b = parseShape(state.b);
    for (const [btn, n] of sizeButtons.map((x, i) => [x, [4, 8][i]])) btn.setAttribute('aria-pressed', String(n === state.itemsize));
    inA.field.setAttribute('aria-invalid', String(!a));
    inB.field.setAttribute('aria-invalid', String(!b));
    tableBody.replaceChildren();
    if (!a || !b) {
      svg.replaceChildren();
      svg.append(s('text', { class: 'mlbc__note', x: W / 2, y: H / 2, 'text-anchor': 'middle' }, T.noPicture));
      cells.shape.value.textContent = '—';
      cells.count.value.textContent = '—';
      cells.bytes.value.textContent = '—';
      status.textContent = T.badInput;
      return;
    }
    const result = broadcast(a, b);
    for (const row of result.rows) {
      tableBody.append(h('tr', { class: row.why === 'clash' ? 'mlbc__clash' : '' },
        h('td', {}, String(row.fromRight)),
        h('td', {}, row.a === null ? '·' : String(row.a)),
        h('td', {}, row.b === null ? '·' : String(row.b)),
        h('td', {}, row.out === null ? '✗' : String(row.out)),
        h('td', {}, T.why[row.why](row))));
    }
    drawPicture(a, b, result.shape);
    if (result.shape) {
      const count = countOf(result.shape);
      cells.shape.value.textContent = showShape(result.shape);
      cells.count.value.textContent = count.toLocaleString('en-US');
      cells.bytes.value.textContent = T.bytes(count * state.itemsize);
      status.textContent = T.ok(showShape(result.shape), result.rows.some((r) => r.why === 'missing'));
    } else {
      const clash = result.rows.find((r) => r.why === 'clash');
      cells.shape.value.textContent = T.error;
      cells.count.value.textContent = '—';
      cells.bytes.value.textContent = '—';
      status.textContent = T.fail(clash.a, clash.b, clash.fromRight);
    }
  }

  render();
}
