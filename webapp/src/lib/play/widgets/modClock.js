import { h, s } from '../dom.js';
import { PLAY } from '../../../config/play.js';
import { clockFacts, mod } from '../traces.js';

const T = PLAY.clock;
const CENTER = 110;
const RADIUS = 84;
const spot = (k, m, radius) => [CENTER + radius * Math.sin((2 * Math.PI * k) / m), CENTER - radius * Math.cos((2 * Math.PI * k) / m)];

/** A slider with its name and its value written beside it. */
function slider(label, min, max, value, onInput) {
  const output = h('output', { class: 'mc__value' }, String(value));
  const input = h('input', { type: 'range', class: 'lec-step__range', min: String(min), max: String(max), value: String(value), 'aria-label': label });
  input.addEventListener('input', () => { output.textContent = input.value; onInput(Number(input.value)); });
  return { input, el: h('label', { class: 'mc__slider' }, h('span', {}, label), input, output) };
}

/** The remainder on a clock (lecture 16): a hand goes `a` steps round `m` positions, and reducing before adding or multiplying changes nothing. */
export function mount(body) {
  const state = { m: 12, a: 17, b: 29 };
  const face = s('svg', { viewBox: '0 0 220 220', class: 'mc__face', role: 'img' });
  const ring = s('g', {});
  const hand = s('line', { x1: CENTER, y1: CENTER, class: 'mc__hand' });
  const hub = s('circle', { cx: CENTER, cy: CENTER, r: 5, class: 'mc__hub' });
  const lapText = s('text', { x: CENTER, y: CENTER + 28, 'text-anchor': 'middle', class: 'mc__lap' });
  face.append(s('circle', { cx: CENTER, cy: CENTER, r: RADIUS, class: 'mc__ring' }), ring, hand, hub, lapText);

  const equation = h('p', { class: 'mc__equation', 'aria-live': 'polite' });
  const table = h('ul', { class: 'mc__table' });

  const sliders = [
    slider(T.m, 2, 24, state.m, (v) => { state.m = v; refresh(true); }),
    slider(T.a, 0, 120, state.a, (v) => { state.a = v; refresh(); }),
    slider(T.b, 0, 120, state.b, (v) => { state.b = v; refresh(); })
  ];

  function drawRing() {
    ring.replaceChildren();
    for (let k = 0; k < state.m; k += 1) {
      const [x, y] = spot(k, state.m, RADIUS);
      const mark = s('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: state.m > 16 ? 3 : 4, class: 'mc__tick', 'data-at': k });
      ring.append(mark);
      if (state.m <= 12 || k === 0) {
        const [lx, ly] = spot(k, state.m, RADIUS + 17);
        ring.append(s('text', { x: lx.toFixed(1), y: (ly + 4).toFixed(1), 'text-anchor': 'middle', class: 'mc__num' }, String(k)));
      }
    }
  }

  /** Two ways to the same remainder: the working of each, and a note on the second when they agree (they always do). */
  function pair(first, second, firstLabel, secondLabel) {
    const same = first.value === second.value;
    return [
      h('li', { class: 'mc__row' }, h('span', { class: 'mc__how' }, firstLabel), h('span', { class: 'mc__work' }, first.text), h('b', { class: 'mc__result' }, String(first.value))),
      h('li', { class: 'mc__row' }, h('span', { class: 'mc__how' }, secondLabel), h('span', { class: 'mc__work' }, second.text), h('b', { class: 'mc__result' }, String(second.value), same ? h('span', { class: 'mc__same' }, T.same) : ' ≠'))
    ];
  }

  function refresh(rebuild) {
    if (rebuild) drawRing();
    const { m, a, b } = state;
    const { laps, at } = clockFacts(a, m);
    const [hx, hy] = spot(at, m, RADIUS - 14);
    hand.setAttribute('x2', hx.toFixed(1));
    hand.setAttribute('y2', hy.toFixed(1));
    ring.querySelectorAll('.mc__tick').forEach((tick) => tick.classList.toggle('is-here', Number(tick.dataset.at) === at));
    lapText.textContent = T.handNote(laps);
    face.setAttribute('aria-label', T.face(m, at));
    equation.textContent = T.laps(a, laps, m, at);

    const ra = mod(a, m);
    const rb = mod(b, m);
    const sum = { text: `(${a} + ${b}) mod ${m} = ${a + b} mod ${m}`, value: mod(a + b, m) };
    const sumReduced = { text: `(${ra} + ${rb}) mod ${m} = ${ra + rb} mod ${m}`, value: mod(ra + rb, m) };
    const product = { text: `(${a} × ${b}) mod ${m} = ${a * b} mod ${m}`, value: mod(a * b, m) };
    const productReduced = { text: `(${ra} × ${rb}) mod ${m} = ${ra * rb} mod ${m}`, value: mod(ra * rb, m) };
    table.replaceChildren(...pair(sum, sumReduced, T.add, T.addReduced), ...pair(product, productReduced, T.mul, T.mulReduced));
  }

  body.replaceChildren(h('div', { class: 'mc' },
    h('div', { class: 'mc__top' }, face, h('div', { class: 'mc__read' }, equation, table)),
    h('div', { class: 'mc__sliders' }, ...sliders.map((x) => x.el))));
  drawRing();
  refresh();
  return null;
}
