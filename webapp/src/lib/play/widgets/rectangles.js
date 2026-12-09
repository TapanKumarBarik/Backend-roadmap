import { h, s } from '../dom.js';
import { PLAY_MATHS } from '../../../config/play-maths.js';
import { sharedRectangle } from '../traces/problems.js';

export const SHEET = 'maths';
const T = PLAY_MATHS.rectangles;
const PAD = 0.6; // room for the axis numbers, in the drawing's own units

/** Two rectangles with sides along the axes: they overlap exactly when their x ranges and their y ranges both do (lecture 15). */
export function mount(body) {
  const size = T.size;
  let a = [...T.cases[0].a];
  let b = [...T.cases[0].b];

  const buttons = T.cases.map((c, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { a = [...c.a]; b = [...c.b]; draw(i); } }, c.label));
  const inputs = T.fields.map((name, k) => {
    const input = h('input', { type: 'number', class: 'lec-input rc__input', min: '0', max: String(size), step: '1', value: String(b[k]), inputmode: 'numeric', 'aria-label': `B ${name}` });
    input.addEventListener('input', () => {
      if (input.value === '') return;
      b[k] = Math.min(size, Math.max(0, Math.round(Number(input.value))));
      draw(-1);
    });
    return input;
  });

  const ticks = Array.from({ length: size + 1 }, (_, v) => v);
  const picture = s('svg', { class: 'rc__svg', viewBox: `${-PAD} ${-0.3} ${size + PAD + 0.4} ${size + PAD + 0.3}`, role: 'img', 'aria-label': T.figure },
    ...ticks.map((v) => s('line', { class: 'rc__grid', x1: v, y1: 0, x2: v, y2: size })),
    ...ticks.map((v) => s('line', { class: 'rc__grid', x1: 0, y1: v, x2: size, y2: v })),
    ...ticks.map((v) => s('text', { class: 'rc__tick', x: v, y: size + 0.55, 'text-anchor': 'middle' }, String(v))),
    ...ticks.map((v) => s('text', { class: 'rc__tick', x: -0.2, y: size - v + 0.12, 'text-anchor': 'end' }, String(v))));
  const shapeA = s('rect', { class: 'rc__a' });
  const shapeB = s('rect', { class: 'rc__b' });
  const shapeShared = s('rect', { class: 'rc__shared' });
  picture.append(shapeA, shapeB, shapeShared);
  const line = h('p', { class: 'wb__line', 'aria-live': 'polite' });

  function place(el, r) {
    el.setAttribute('x', String(r[0]));
    el.setAttribute('y', String(size - r[3]));
    el.setAttribute('width', String(Math.max(0, r[2] - r[0])));
    el.setAttribute('height', String(Math.max(0, r[3] - r[1])));
  }

  function draw(caseIndex) {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === caseIndex)));
    inputs.forEach((input, k) => { if (document.activeElement !== input) input.value = String(b[k]); }); // never rewrite the box the reader is typing in
    const valid = b[0] < b[2] && b[1] < b[3];
    place(shapeA, a);
    place(shapeB, valid ? b : [0, 0, 0, 0]);
    if (!valid) {
      place(shapeShared, [0, 0, 0, 0]);
      line.textContent = T.bad;
      return;
    }
    const result = sharedRectangle(a, b);
    place(shapeShared, result.box || [0, 0, 0, 0]);
    line.textContent = T.line(a, b, result);
  }

  body.replaceChildren(h('div', { class: 'rc' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons)),
    h('div', { class: 'rc__fig' }, picture),
    h('div', { class: 'lec-field' }, h('span', {}, T.move), h('div', { class: 'rc__inputs' }, ...inputs)),
    line));
  draw(0);
  return null;
}
