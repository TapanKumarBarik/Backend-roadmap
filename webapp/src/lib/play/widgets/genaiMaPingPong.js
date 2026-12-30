import { h } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_Z } from '../../../config/play-genai-z.js';
import { DEFAULT_LIMIT, LIMIT, run } from '../traces/genaiMaPingPong.js';

export const SHEET = 'genaiz';
const T = PLAY_GENAI_Z.pingpong;
const fmt = (n) => n.toLocaleString('en-US');

/** Lesson 03's Program 3: a supervisor loop with two workers that each need the other, stepped one node run at a time, with the naive supervisor and the one that counts (who is next, what was said) pairs. */
export function mount(body) {
  const state = { mode: 'naive' };
  let current = run(state.mode);
  let stepper = null;

  const modeButtons = Object.keys(T.modes).map((id) => ({ id, el: h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.mode = id; rebuild(); } }, T.modes[id]) }));
  const tbody = h('tbody', {});
  const countsBox = h('p', { class: 'gz__fact' });
  const seenBox = h('div', { class: 'gz__tablewrap' });
  const seenTitle = h('h4', { class: 'gz__h' }, T.seenTitle);
  const seenNote = h('p', { class: 'gz__hint' }, T.seenNote);
  const naiveNote = h('p', { class: 'gz__hint' }, T.naiveNote);
  let rows = [];

  function buildRows() {
    rows = current.steps.map((s) => {
      const what = h('td', { class: 'gz__left' });
      return { s, what, el: h('tr', {}, h('th', { scope: 'row' }, String(s.n)), h('td', { class: 'gz__node' }, s.node), what) };
    });
    tbody.replaceChildren(...rows.map((r) => r.el));
  }

  function paint(i) {
    rows.forEach((r, k) => {
      const reached = k + 1 <= i;
      r.el.className = `${reached ? '' : 'is-later'}${k + 1 === i ? ' is-now' : ''}${reached && r.s.tripped ? ' is-bad-row' : ''}`.trim();
      r.what.textContent = reached ? (r.s.answer ? T.answered(r.s.node, r.s.answer) : r.s.line) : T.notYet;
    });
    const at = i > 0 ? current.steps[i - 1] : null;
    const c = at ? at.counts : { supervisor: 0, billing: 0, compliance: 0 };
    countsBox.replaceChildren(h('span', { class: 'gz__factlabel' }, T.countsTitle), h('b', {}, `${c.supervisor} / ${c.billing} / ${c.compliance}`), h('small', {}, T.countsHead.join(' / ')));
    const guarded = state.mode === 'guarded';
    seenTitle.hidden = !guarded; seenBox.hidden = !guarded; seenNote.hidden = !guarded; naiveNote.hidden = guarded;
    if (guarded) {
      const seen = at ? at.seen : [];
      seenBox.replaceChildren(seen.length
        ? h('table', { class: 'gz__table' }, h('thead', {}, h('tr', {}, ...T.seenHead.map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', {}, ...seen.map((x) => h('tr', { class: at.tripped === x.pair ? 'is-bad-row' : '' }, h('th', { scope: 'row' }, x.pair), h('td', {}, `${x.count}${at.tripped === x.pair ? `: ${T.tripped}` : ''}`)))))
        : h('p', { class: 'gz__hint' }, T.seenEmpty));
    }
  }

  function words(i) {
    if (i === 0) return T.start(state.mode, LIMIT);
    const s = current.steps[i - 1];
    let text = T.step(s);
    if (i === current.steps.length) text += state.mode === 'naive' ? T.limitEnd(LIMIT, s.counts, fmt(DEFAULT_LIMIT), Math.round(DEFAULT_LIMIT / LIMIT)) : T.escalateEnd(current.steps.length);
    return text;
  }

  function rebuild() {
    current = run(state.mode);
    modeButtons.forEach((b) => b.el.setAttribute('aria-pressed', String(b.id === state.mode)));
    buildRows();
    if (stepper) stepper.setCount(current.steps.length + 1, 0);
  }

  body.append(h('p', { class: 'gz__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gz__btnrow', role: 'group', 'aria-label': T.modeLabel }, h('span', { class: 'gz__hint' }, T.modeLabel), ...modeButtons.map((b) => b.el)));
  buildRows();
  stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: current.steps.length + 1, autoPlayMs: 900,
    build(stage) {
      stage.replaceChildren(h('div', { class: 'gz__tablewrap' }, h('table', { class: 'gz__table gz__table--grid' }, h('thead', {}, h('tr', {}, ...T.head.map((t) => h('th', { scope: 'col' }, t)))), tbody)), countsBox, seenTitle, seenBox, seenNote, naiveNote);
    },
    render(i) { paint(i); },
    caption: (i) => words(i)
  });
  rebuild();
}
