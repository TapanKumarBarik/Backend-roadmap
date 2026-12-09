import { h, s, whole } from '../dom.js';
import { PLAY } from '../../../config/play.js';
import { createStepper } from '../stepper.js';
import { josephus, josephusEverySecond } from '../traces.js';

const T = PLAY.circle;
const SIZE = 220;
const CENTER = SIZE / 2;
const RING = 92;
const EVERY = [2, 3, 4];
const MAX_PEOPLE = 100;

const spot = (index, n) => [CENTER + RING * Math.sin((2 * Math.PI * index) / n), CENTER - RING * Math.cos((2 * Math.PI * index) / n)];
/** The dot shrinks as the circle fills, and the numbers inside only fit while the dots are big enough. */
const dotFor = (n) => (n <= 16 ? 11 : n <= 30 ? 7.5 : n <= 60 ? 4.6 : 2.9);

/** The circle of people where every k-th one leaves (lecture 16), round by round, until one is left. */
export function mount(body) {
  let n = 12;
  let k = 2;
  let run = josephus(n, k);
  let people = [];
  let leftText = null;

  const number = h('input', { type: 'number', class: 'lec-input', min: '2', max: String(MAX_PEOPLE), value: String(n), inputmode: 'numeric' });
  const everyButtons = EVERY.map((every) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(every === k), onClick: () => change(n, every) }, T.everyOf(every)));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('label', { class: 'lec-field' }, h('span', {}, T.people), number),
    h('div', { class: 'lec-field' }, h('span', {}, T.every), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.every }, ...everyButtons))));

  function build(stage) {
    const radius = dotFor(n);
    people = Array.from({ length: n }, (_, index) => {
      const [x, y] = spot(index, n);
      const title = s('title', {});
      const label = n <= 30 ? s('text', { x: x.toFixed(1), y: (y + radius * 0.36).toFixed(1), 'text-anchor': 'middle', class: 'jo__num', style: `font-size:${(radius * 1.05).toFixed(1)}px` }, String(index + 1)) : null;
      const el = s('g', { class: 'jo__p is-in' }, title, s('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: radius, class: 'jo__dot' }), label);
      return { el, title };
    });
    leftText = s('text', { x: CENTER, y: CENTER + 4, 'text-anchor': 'middle', class: 'jo__left' });
    const svg = s('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'jo__svg', role: 'img', 'aria-label': T.face(n, k) },
      s('circle', { cx: CENTER, cy: CENTER, r: RING, class: 'jo__ring' }),
      ...people.map((p) => p.el),
      leftText,
      s('text', { x: CENTER, y: CENTER + 20, 'text-anchor': 'middle', class: 'jo__left-note' }, T.centre));
    stage.replaceChildren(h('div', { class: 'jo' }, svg));
  }

  /** What person `p` is at step `i`: counted in this round, leaving now, gone, still in, or (at the end) the one left. */
  function stateOf(p, i) {
    if (i === 0) return 'in';
    const step = run.steps[i - 1];
    if (i === run.steps.length && p === run.survivor) return 'last';
    if (p === step.out) return 'out';
    if (!step.left.includes(p)) return 'gone';
    return step.counted.includes(p) ? 'counted' : 'in';
  }

  const stepper = createStepper(body, {
    label: 'The circle of people', unit: T.unit, count: run.steps.length + 1, autoPlayMs: 1300, build,
    render(i) {
      people.forEach(({ el, title }, index) => {
        const state = stateOf(index + 1, i);
        el.setAttribute('class', `jo__p is-${state}`);
        title.textContent = T.person(index + 1, T.states[state]);
      });
      leftText.textContent = String(i === 0 ? n : run.steps[i - 1].left.length);
    },
    caption(i) {
      if (i === 0) return T.start(n, k);
      const step = run.steps[i - 1];
      let words = T.step(step.counted, step.out, i, run.steps.length, step.left.length);
      if (i === run.steps.length) {
        words += ' ' + T.last(run.survivor);
        if (k === 2) {
          const power = 2 ** Math.floor(Math.log2(n));
          words += T.formula(n, power, n - power, josephusEverySecond(n));
        }
      }
      return words;
    }
  });

  function change(nextN, nextEvery) {
    n = nextN;
    k = nextEvery;
    run = josephus(n, k);
    everyButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(EVERY[i] === k)));
    build(stepper.stage);
    stepper.setCount(run.steps.length + 1, 0);
  }
  number.addEventListener('input', () => {
    const next = whole(number.value, 2, MAX_PEOPLE, n);
    if (number.value !== '' && next !== n) change(next, k);
  });
  return () => stepper.stop();
}
