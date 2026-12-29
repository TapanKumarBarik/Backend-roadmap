import { h } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_V } from '../../../config/play-genai-v.js';
import { CAPACITIES, SCENARIOS, accepted, run, scenario } from '../traces/genaiApiBucket.js';

export const SHEET = 'genaiv';
const T = PLAY_GENAI_V.bucket;

/** Section 4 of lesson 16: requests go through a token bucket one at a time, and the level, the refill and the refusal of each one can be seen; the bucket's size and the pattern of the traffic can be changed. */
export function mount(body) {
  const state = { id: 'burst', capacity: 60 };
  let rows = run(state.id, state.capacity);
  let ctl = null;
  let items = [];

  const scenarioBtns = SCENARIOS.map((s) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.id = s.id; if (!s.capacities.includes(state.capacity)) state.capacity = s.capacities[0]; reset(); } }, T.scenarios[s.id]));
  const capBox = h('div', { class: 'lec-seg gv__segwrap', role: 'group', 'aria-label': T.capacityLabel });
  const list = h('ol', { class: 'gv__reqs', 'aria-label': T.listLabel });
  const meterText = h('p', { class: 'gv__metertext' });
  const meterBar = h('div', { class: 'gv__meter', role: 'img' }, h('i', { class: 'gv__meterfill' }));
  const tally = h('div', { class: 'gv__tablewrap' });

  body.append(h('p', { class: 'gv__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.scenarioLabel), h('div', { class: 'lec-seg gv__segwrap', role: 'group', 'aria-label': T.scenarioLabel }, ...scenarioBtns)),
      h('div', { class: 'lec-field' }, h('span', {}, T.capacityLabel), capBox)));

  function paint() {
    scenarioBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(SCENARIOS[i].id === state.id)));
    const caps = scenario(state.id).capacities;
    capBox.replaceChildren(...caps.map((c) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(c === state.capacity), disabled: caps.length === 1 ? true : null, onClick: () => { state.capacity = c; reset(); } }, T.capacities(c))));
    rows = run(state.id, state.capacity);
    items = rows.map((r) => {
      const verdict = h('span', { class: 'gv__v' });
      const level = h('span', { class: 'gv__lv' });
      const el = h('li', { class: 'gv__req' }, h('span', { class: 'gv__idx' }, String(rows.indexOf(r) + 1)), h('span', { class: 'gv__t' }, T.time(r.t)), verdict, level);
      return { el, verdict, level, r };
    });
    list.replaceChildren(...items.map((x) => x.el));
    const cells = (id, cap) => h('td', { class: state.id === id && state.capacity === cap ? 'is-now' : '' }, T.tally(accepted(run(id, cap))));
    tally.replaceChildren(h('table', { class: 'gv__table' }, h('thead', {}, h('tr', {}, ...T.tallyHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...CAPACITIES.map((c) => h('tr', {}, h('th', { scope: 'row' }, T.tallyRows[c]), cells('burst', c), cells('steady', c))))));
  }
  function reset() { paint(); ctl.setCount(rows.length + 1, 0); }
  paint();

  ctl = createStepper(body, {
    label: T.label, unit: T.unit, count: rows.length + 1, autoPlayMs: 1100,
    build(stage) { stage.replaceChildren(meterText, meterBar, list); },
    render(i) {
      const last = i > 0 ? rows[i - 1] : null;
      const level = last ? last.level : state.capacity;
      meterText.textContent = T.meter(level, state.capacity);
      meterBar.setAttribute('aria-label', T.meterLabel(level, state.capacity));
      meterBar.firstChild.style.width = `${((level / state.capacity) * 100).toFixed(2)}%`;
      items.forEach((x, k) => {
        const done = k < i;
        x.el.className = `gv__req${done ? (x.r.accepted ? ' is-ok' : ' is-no') : ' is-wait'}${k === i - 1 ? ' is-now' : ''}`;
        x.verdict.textContent = done ? (x.r.accepted ? T.accepted : T.rejected) : T.pending;
        x.level.textContent = done ? T.levelAfter(x.r.level) : '';
      });
    },
    caption(i) {
      if (i === 0) return T.start(state.capacity);
      return T.step(i, rows[i - 1], state.capacity) + (i === rows.length ? T.end(accepted(rows), rows.length) : '');
    }
  });
  body.append(h('h4', { class: 'gv__h' }, T.tallyTitle), tally, h('p', { class: 'gv__hint' }, T.note));
}
