import { h, whole } from '../dom.js';
import { PLAY } from '../../../config/play.js';
import { createStepper } from '../stepper.js';
import { factorScan, primeScan } from '../traces.js';

// Two pieces that look at the numbers 1, 2, 3, … one at a time and ask "does i divide n?": counting the factors in pairs, and testing a prime by trial division (lecture 4).

/** A number box and a row of numbers to try; `choose(n)` is called with the one the reader picked. */
function numberControls(label, max, min, value, presets, tryLabel, choose) {
  const input = h('input', { type: 'number', class: 'lec-input', min: String(min), max: String(max), value: String(value), inputmode: 'numeric' });
  const buttons = presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => choose(p) }, String(p)));
  input.addEventListener('input', () => {
    const next = whole(input.value, min, max, null);
    if (input.value !== '' && next != null) choose(next);
  });
  return {
    input, buttons,
    el: h('div', { class: 'lec-controls' },
      h('label', { class: 'lec-field' }, h('span', {}, label), input),
      tryLabel ? h('div', { class: 'lec-field' }, h('span', {}, tryLabel), h('div', { class: 'lec-seg', role: 'group', 'aria-label': tryLabel }, ...buttons)) : h('div', { class: 'lec-seg', role: 'group' }, ...buttons))
  };
}

const markPresets = (controls, presets, n) => controls.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(presets[i] === n)));

/** One cell per i that the loop can try: it takes a state as the loop reaches it (`state` is 'now', 'yes', 'no' or 'later'). */
function cell(i, states, words) {
  const el = h('span', { class: 'ds__cell' }, String(i));
  return { el, set(state) { el.className = `ds__cell is-${state}`; el.setAttribute('aria-label', words.cell(i, states[state])); } };
}

/** Counting the factors of n with the pairs loop (lecture 4): i from 1 while i × i ≤ n, two factors for every i that divides n. */
export function mountFactors(body) {
  const T = PLAY.factors;
  const PRESETS = [12, 36, 97, 100];
  let n = 36;
  let run = factorScan(n);
  let cells = [];
  let pairs = null;
  let found = null;
  let tally = null;

  const controls = numberControls(T.number, 9999, 1, n, PRESETS, T.tryThese, (next) => change(next));
  body.replaceChildren(controls.el);

  function build(stage) {
    cells = run.steps.map((step) => cell(step.i, T.states, T));
    pairs = h('div', { class: 'ds__chips' });
    found = h('div', { class: 'ds__chips ds__chips--out' });
    tally = h('p', { class: 'ds__tally' });
    stage.replaceChildren(h('div', { class: 'ds' },
      h('p', { class: 'ds__label' }, T.tried),
      h('div', { class: 'ds__cells' }, ...cells.map((c) => c.el)),
      h('div', { class: 'ds__line' }, h('span', { class: 'ds__label' }, T.pairs), pairs),
      h('div', { class: 'ds__line' }, h('span', { class: 'ds__label' }, T.factors), found),
      tally));
  }

  const stepper = createStepper(body, {
    label: 'Counting factors in pairs', unit: T.unit, count: run.steps.length + 1, autoPlayMs: 900, build,
    render(i) {
      cells.forEach((c, j) => c.set(j === i - 1 ? 'now' : j < i - 1 ? (run.steps[j].divides ? 'yes' : 'no') : 'later'));
      const done = run.steps.slice(0, i).filter((s) => s.divides);
      pairs.replaceChildren(...(done.length ? done.map((s) => h('span', { class: 'ds__chip' }, `${s.i} × ${s.other}`)) : [h('span', { class: 'ds__none' }, T.none)]));
      found.replaceChildren(...(done.length ? done.flatMap((s) => (s.square ? [s.i] : [s.i, s.other])).sort((a, b) => a - b).map((f) => h('span', { class: 'ds__chip ds__chip--out' }, String(f))) : [h('span', { class: 'ds__none' }, T.none)]));
      tally.textContent = T.tally(i, n.toLocaleString('en-US'));
    },
    caption(i) {
      if (i === 0) return T.start(n);
      const step = run.steps[i - 1];
      const words = step.divides ? T.divides(n, step) : T.skips(n, step);
      return i === run.steps.length ? `${words} ${T.stop(n, step.i + 1, step.count, run.steps.length, n.toLocaleString('en-US'))}` : words;
    }
  });

  function change(next) {
    n = next;
    run = factorScan(n);
    controls.input.value = String(n);
    markPresets(controls, PRESETS, n);
    build(stepper.stage);
    stepper.setCount(run.steps.length + 1, 0);
  }
  markPresets(controls, PRESETS, n);
  return () => stepper.stop();
}

/** Is n prime, by trial division (lecture 4): the easy cases first, then the odd i from 3 while i × i ≤ n, stopping at the first that divides n. */
export function mountPrime(body) {
  const T = PLAY.prime;
  const PRESETS = [1, 2, 51, 91, 97, 121]; // the numbers of the lecture's Practice 4
  let n = 91;
  let run = primeScan(n);
  let candidates = [];
  let cells = [];
  let checks = {};
  let verdict = null;

  const controls = numberControls(T.number, 9999, 0, n, PRESETS, T.tryThese, (next) => change(next));
  body.replaceChildren(controls.el);

  function build(stage) {
    candidates = [];
    for (let i = 3; i * i <= n; i += 2) candidates.push(i);
    cells = candidates.map((i) => cell(i, T.states, T));
    checks = Object.fromEntries(Object.keys(T.checks).map((key) => [key, h('span', { class: 'ds__check' }, T.checks[key])]));
    verdict = h('p', { class: 'ds__verdict', 'aria-live': 'polite' });
    stage.replaceChildren(h('div', { class: 'ds' },
      h('div', { class: 'ds__line' }, h('span', { class: 'ds__label' }, T.easy), h('div', { class: 'ds__chips' }, ...Object.values(checks))),
      candidates.length ? h('p', { class: 'ds__label' }, T.tried) : null,
      candidates.length ? h('div', { class: 'ds__cells' }, ...cells.map((c) => c.el)) : null,
      verdict));
  }

  const last = () => run.steps.length + 1;
  const stepper = createStepper(body, {
    label: 'Is it prime? Trial division', unit: T.unit, count: run.steps.length + 2, autoPlayMs: 1000, build,
    render(i) {
      const atEnd = i === last();
      const tried = atEnd ? run.steps.length : Math.max(0, i - 1); // the cells before this one have their answer
      cells.forEach((c, j) => c.set(j < tried ? (run.steps[j].divides ? 'yes' : 'no') : j === tried && i > 0 && !atEnd ? 'now' : 'later'));
      for (const [key, el] of Object.entries(checks)) el.classList.toggle('is-hit', atEnd && key === run.reason); // the easy case that decided it
      verdict.textContent = atEnd ? verdictText() : '';
      verdict.className = `ds__verdict${atEnd ? (run.prime ? ' is-prime' : ' is-composite') : ''}`;
    },
    caption(i) {
      if (i === 0) return T.start(n);
      if (i === last()) return verdictText();
      const step = run.steps[i - 1];
      return step.divides ? T.divides(n, step.i) : T.skips(n, step.i);
    }
  });

  function verdictText() {
    if (run.reason === 'factor') return T.verdict.factor(n, run.factor);
    if (run.reason === 'none') return T.verdict.none(n, candidates.at(-1) ?? null);
    return T.verdict[run.reason](n);
  }

  function change(next) {
    n = next;
    run = primeScan(n);
    controls.input.value = String(n);
    markPresets(controls, PRESETS, n);
    build(stepper.stage);
    stepper.setCount(run.steps.length + 2, 0);
  }
  markPresets(controls, PRESETS, n);
  return () => stepper.stop();
}
