import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { ITEMSIZES, LINE, OPS, SHAPES, apply, baseLayout } from '../ml/strides.js';

export const SHEET = 'ml';
const T = PLAY_ML.strides;

const W = 520;
const H = 320;
const LEFT = { x: 14, y: 30, w: 200, h: 240 };
const RIGHT = { x: 250, y: 30, w: 256, h: 240 };

/** An array as a buffer and a header: pick a shape, a number size, a memory order and an operation, and see which bytes the operation reads. */
export function mount(body) {
  const state = { shape: 'large', itemsize: 4, order: 'C', op: 'column' };

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlst__svg', role: 'img', 'aria-label': T.label });
  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const seg = (name, keys, labels, key) => {
    const buttons = keys.map((k) => button(labels[k], () => { state[key] = k; render(); }));
    return { buttons, keys, key, node: h('div', { class: 'lec-field' }, h('span', {}, name), h('div', { class: 'lec-seg', role: 'group', 'aria-label': name }, ...buttons)) };
  };
  const shapeSeg = seg(T.shape, Object.keys(SHAPES), T.shapes, 'shape');
  const sizeSeg = seg(T.itemsize, ITEMSIZES.map(String), Object.fromEntries(ITEMSIZES.map((n) => [String(n), T.sizeLabel(n)])), 'itemsize');
  const orderSeg = seg(T.order, ['C', 'F'], T.orders, 'order');
  const opSeg = seg(T.op, OPS, T.ops, 'op');
  const segs = [shapeSeg, sizeSeg, orderSeg, opSeg];

  const readout = (name) => { const value = h('b'); return { value, node: h('div', { class: 'mlfit__cell' }, h('span', {}, name), value) }; };
  const cells = { shape: readout(T.rShape), strides: readout(T.rStrides), shares: readout(T.rShares), contiguous: readout(T.rContiguous), read: readout(T.rRead), lines: readout(T.rLines), useful: readout(T.rUseful) };
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(
    h('div', { class: 'lec-controls' }, shapeSeg.node, sizeSeg.node, orderSeg.node),
    h('div', { class: 'lec-controls' }, opSeg.node),
    h('div', { class: 'mlfit__stage' }, svg),
    h('div', { class: 'mlfit__grid4' }, ...Object.values(cells).map((c) => c.node)),
    status);

  function render() {
    const [rows, cols] = SHAPES[state.shape];
    const itemsize = Number(state.itemsize);
    const base = baseLayout(rows, cols, itemsize, state.order);
    const pick = { row: Math.min(1, rows - 1), col: Math.min(Math.floor(cols / 3) + 1, cols - 1) };
    const result = apply(base, state.op, pick);
    const read = new Map(result.elements.map((e, k) => [`${e.i},${e.j}`, k + 1]));
    const total = rows * cols;
    const perLine = LINE / itemsize;
    const lineCount = Math.ceil((total * itemsize) / LINE);
    const touched = new Set(result.elements.map((e) => Math.floor(e.byte / LINE)));

    svg.replaceChildren();
    // the array as you index it
    const cell = Math.min(LEFT.w / cols, LEFT.h / rows);
    svg.append(s('text', { class: 'mlst__title', x: LEFT.x, y: 18 }, T.logical(rows, cols)));
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const order = read.get(`${i},${j}`);
        svg.append(s('rect', { class: order ? 'mlst__cell mlst__cell--on' : 'mlst__cell', x: LEFT.x + j * cell, y: LEFT.y + i * cell, width: cell, height: cell }));
        if (order && cell >= 17 && result.elements.length <= 40) svg.append(s('text', { class: 'mlst__num', x: LEFT.x + j * cell + cell / 2, y: LEFT.y + i * cell + cell / 2 + 4, 'text-anchor': 'middle' }, String(order)));
      }
    }
    // the buffer, one cache line to a row
    const mem = Math.min(RIGHT.w / perLine, RIGHT.h / lineCount, 22);
    svg.append(s('text', { class: 'mlst__title', x: RIGHT.x, y: 18 }, T.memory(lineCount, LINE)));
    for (let line = 0; line < lineCount; line++) {
      const y = RIGHT.y + line * mem;
      if (touched.has(line)) svg.append(s('rect', { class: 'mlst__line', x: RIGHT.x - 3, y: y - 1, width: perLine * mem + 6, height: mem + 2 }));
    }
    for (let k = 0; k < total; k++) {
      const x = RIGHT.x + (k % perLine) * mem;
      const y = RIGHT.y + Math.floor(k / perLine) * mem;
      const i = state.order === 'F' ? k % rows : Math.floor(k / cols);
      const j = state.order === 'F' ? Math.floor(k / rows) : k % cols;
      svg.append(s('rect', { class: read.has(`${i},${j}`) ? 'mlst__cell mlst__cell--on' : 'mlst__cell', x, y, width: mem, height: mem }));
    }

    cells.shape.value.textContent = `(${result.shape.join(', ')})`;
    cells.strides.value.textContent = `(${result.strides.join(', ')})`;
    cells.shares.value.textContent = result.copy ? T.copy : T.view;
    cells.contiguous.value.textContent = result.cContiguous ? T.yes : T.no;
    cells.read.value.textContent = String(result.elements.length);
    cells.lines.value.textContent = String(result.fetches);
    cells.useful.value.textContent = `${Math.round(result.useful * 100)}%`;

    for (const sg of segs) sg.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(String(sg.keys[i]) === String(state[sg.key]))));
    svg.setAttribute('aria-label', T.summary(result, rows, cols));
    status.textContent = `${T.head[state.op]} ${T.made(result)} ${T.usage(result)}`;
  }

  render();
}
