import { h, whole } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_O } from '../../../config/play-genai-o.js';
import { bubble, bubbleOfIdeal, microBatchesFor, rows, simulate, text } from '../traces/genaiPipeline.js';

export const SHEET = 'genaio';
const T = PLAY_GENAI_O.pipe;
const PRESETS = { gpipe: { p: 4, m: 4, kind: 'gpipe' }, f1b: { p: 4, m: 8, kind: '1f1b' }, one: { p: 4, m: 1, kind: 'gpipe' } };
const KINDS = { gpipe: 'gpipe', f1b: '1f1b' };
const CELL = 15; // the narrowest a tick is drawn, in px; a longer timeline scrolls sideways and the step you are on is kept in view

/** Step through a synchronous pipeline tick by tick (stages p, micro-batches m, GPipe or 1F1B): who runs what, the idle share against the formula, and the activations held. */
export function mount(body) {
  const state = { p: 4, m: 4, kind: 'gpipe' };
  let run = simulate(state.p, state.m, state.kind);
  let cells = [];
  let stepper = null;

  const kindButtons = Object.keys(KINDS).map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.kind = KINDS[k]; rebuild(); } }, T.kinds[k]));
  const presetButtons = Object.keys(PRESETS).map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(state, PRESETS[k]); rebuild(); } }, T.presetNames[k]));
  const slider = (label, lo, hi, key, unit) => {
    const value = h('b', { class: 'go__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: '1', value: String(state[key]), 'aria-label': label, onInput: () => { state[key] = whole(input.value, lo, hi, state[key]); rebuild(); } });
    return { show() { value.textContent = String(state[key]); input.value = String(state[key]); input.setAttribute('aria-valuetext', `${state[key]} ${unit}`); }, node: h('label', { class: 'go__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const pSlide = slider(T.stages, 2, 8, 'p', 'stages');
  const mSlide = slider(T.micro, 1, 32, 'm', 'micro-batches');
  const scroller = h('div', { class: 'go__gridwrap' });
  const legend = h('ul', { class: 'go__legend' }, h('li', {}, h('i', { class: 'go__sw go__sw--f' }, '0'), T.legend.f), h('li', {}, h('i', { class: 'go__sw go__sw--b' }, 'a'), T.legend.b), h('li', {}, h('i', { class: 'go__sw' }, '·'), T.legend.idle));
  const facts = h('div', { class: 'go__facts' });
  const note = h('p', { class: 'go__hint' });

  body.append(h('p', { class: 'go__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.kindLabel), h('div', { class: 'lec-seg go__segwrap', role: 'group', 'aria-label': T.kindLabel }, ...kindButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'lec-seg go__segwrap', role: 'group', 'aria-label': T.presets }, ...presetButtons))),
    h('div', { class: 'go__sliders' }, pSlide.node, mSlide.node));

  function fillGrid() {
    const strings = text(run);
    cells = [];
    const inner = h('div', { class: 'go__grid', style: `min-width: ${30 + run.makespan * CELL}px` },
      ...rows(run).map((line, s) => h('div', { class: 'go__row', role: 'img', 'aria-label': T.rowLabel(s, strings[s]) },
        h('span', { class: 'go__stage', 'aria-hidden': 'true' }, `S${s}`),
        h('span', { class: 'go__cells', style: `grid-template-columns: repeat(${run.makespan}, minmax(0, 1fr))`, 'aria-hidden': 'true' }, ...line.map((c, t) => {
          const el = h('i', { class: `go__cell${c ? ` go__cell--${c.op === 'F' ? 'f' : 'b'}` : ''}` });
          cells.push({ el, t, c });
          return el;
        })))));
    scroller.replaceChildren(inner);
  }

  function paint(tick) {
    let now = null;
    for (const { el, t, c } of cells) {
      el.classList.toggle('is-future', t >= tick);
      el.classList.toggle('is-now', t === tick - 1);
      el.textContent = t < tick ? (c ? c.char : '·') : '';
      if (t === tick - 1 && !now) now = el;
    }
    if (!now) { scroller.scrollLeft = 0; return; }
    const a = now.getBoundingClientRect();
    const b = scroller.getBoundingClientRect();
    if (a.left < b.left + 34 || a.right > b.right - 8) scroller.scrollLeft += a.left - b.left - b.width / 2;
  }

  function doing(tick) {
    if (tick === 0) return T.atStart;
    const parts = run.timeline.map((line, s) => {
      const t = line.find((x) => x.start <= tick - 1 && tick - 1 < x.end);
      return t ? T.doing(s, t.op, t.i) : T.waiting(s);
    });
    return `${parts.join('. ')}.`;
  }

  function showFacts() {
    const { p, m } = state;
    const other = simulate(p, m, state.kind === 'gpipe' ? '1f1b' : 'gpipe');
    const need = microBatchesFor(p);
    const ideal = bubbleOfIdeal(p, m).toFixed(4);
    const fact = (label, value, how) => h('p', { class: 'go__fact' }, h('span', { class: 'go__factlabel' }, label), h('b', {}, value), h('small', {}, how));
    facts.replaceChildren(
      fact(T.makespan, String(run.makespan), T.makespanHow(run.ideal)),
      fact(T.idle, run.idle.toFixed(4), T.idleHow(p, m, bubble(p, m).toFixed(4))),
      fact(T.held, String(run.held), state.kind === 'gpipe' ? T.heldHow.gpipe(m) : T.heldHow.f1b(p, m)),
      fact(T.ofIdeal, ideal, T.ofIdealHow(ideal)),
      fact(T.need, String(need), T.needHow(p, need)));
    note.textContent = Math.abs(other.idle - run.idle) < 1e-12 ? T.sameIdle : '';
  }

  function rebuild() {
    run = simulate(state.p, state.m, state.kind);
    pSlide.show(); mSlide.show();
    kindButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.values(KINDS)[i] === state.kind)));
    presetButtons.forEach((b, i) => { const k = Object.values(PRESETS)[i]; b.setAttribute('aria-pressed', String(k.p === state.p && k.m === state.m && k.kind === state.kind)); });
    fillGrid();
    showFacts();
    if (stepper) stepper.setCount(run.makespan + 1, 0);
  }

  rebuild();
  stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: run.makespan + 1,
    build(stage) { stage.replaceChildren(scroller, legend); },
    render: (i) => paint(i),
    caption: (i) => `${T.caption(i, run.makespan, doing(i))}${i === run.makespan ? ` ${T.allDone(run.p * run.makespan - run.p * run.ideal, run.p * run.makespan, run.idle.toFixed(4))}` : ''}`
  });
  body.append(facts, note);
}
