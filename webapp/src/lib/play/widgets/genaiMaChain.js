import { h, whole } from '../dom.js';
import { PLAY_GENAI_Z } from '../../../config/play-genai-z.js';
import { pyFixed } from '../traces/genaiPromptFormat.js';
import { RECORDED_SIMULATION, describe } from '../traces/genaiMaChain.js';

export const SHEET = 'genaiz';
const T = PLAY_GENAI_Z.chain;
const four = (x) => pyFixed(x, 4);
const two = (x) => pyFixed(x, 2);

/** Lesson 00's Program 2: the chance that a chain of agents works, p^n c^(n-1), with the stage quality each specialist needs to match one agent and what a check buys. */
export function mount(body) {
  const state = { p: 92, c: 95, n: 5, single: 80 }; // percent, so a slider step is exact
  const slider = (label, key, lo, hi, show) => {
    const value = h('b', { class: 'gz__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: '1', 'aria-label': label, onInput: () => { state[key] = whole(input.value, lo, hi, state[key]); render(); } });
    return { show() { value.textContent = show(state[key]); input.value = String(state[key]); input.setAttribute('aria-valuetext', show(state[key])); }, node: h('label', { class: 'gz__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const pct = (v) => two(v / 100);
  const sliders = [slider(T.pLabel, 'p', 50, 100, pct), slider(T.cLabel, 'c', 50, 100, pct), slider(T.nLabel, 'n', 1, 8, String), slider(T.singleLabel, 'single', 50, 99, pct)];
  const presets = [
    { id: 'lesson', apply: () => Object.assign(state, { p: 92, c: 95, n: 5, single: 80 }), on: () => state.p === 92 && state.c === 95 && state.n === 5 && state.single === 80 },
    { id: 'perfect', apply: () => Object.assign(state, { p: 100, c: 95, n: 8 }), on: () => state.p === 100 && state.c === 95 && state.n === 8 }
  ].map(({ id, apply, on }) => ({ on, el: h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { apply(); render(); } }, T.presets[id]) }));
  const caption = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const ceiling = h('p', { class: 'gz__hint' });
  const chainBox = h('div', { class: 'gz__tablewrap' });
  const needTitle = h('h4', { class: 'gz__h' });
  const needBox = h('div', { class: 'gz__tablewrap' });
  const checkTitle = h('h4', { class: 'gz__h' });
  const checkBox = h('div', { class: 'gz__tablewrap' });

  body.append(h('p', { class: 'gz__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gz__sliders' }, ...sliders.map((s) => s.node)),
    h('div', { class: 'gz__btnrow', role: 'group', 'aria-label': T.presetsLabel }, h('span', { class: 'gz__hint' }, T.presetsLabel), ...presets.map((x) => x.el)),
    caption, h('h4', { class: 'gz__h' }, T.chainTitle), chainBox, h('p', { class: 'gz__hint' }, T.simNote), ceiling,
    needTitle, needBox, h('p', { class: 'gz__hint' }, T.needNote), checkTitle, checkBox, h('p', { class: 'gz__hint' }, T.checkNote));

  const table = (head, rows, extra = '') => h('table', { class: `gz__table ${extra}` }, h('thead', {}, h('tr', {}, ...head.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, ...rows));

  function render() {
    sliders.forEach((s) => s.show());
    presets.forEach((x) => x.el.setAttribute('aria-pressed', String(x.on())));
    const p = state.p / 100;
    const c = state.c / 100;
    const single = state.single / 100;
    const d = describe({ p, c, n: state.n, single });
    caption.textContent = T.caption(state.n, two(p), two(c), four(d.chain), two(single), d.beatsSingle);
    const atLesson = state.p === 92 && state.c === 95;
    chainBox.replaceChildren(table(T.chainHead, d.rows.map((r) => h('tr', { class: r.n === state.n ? 'is-now' : '' },
      h('th', { scope: 'row' }, String(r.n)), h('td', {}, four(r.success)), h('td', {}, atLesson && RECORDED_SIMULATION[r.n] !== undefined ? four(RECORDED_SIMULATION[r.n]) : T.noSim)))));
    ceiling.textContent = state.n > 1 ? T.ceiling(state.n, two(c), four(d.ceiling)) : '';
    needTitle.textContent = T.needTitle(two(single));
    needBox.replaceChildren(table(T.needHead, d.need.map((r) => h('tr', {}, h('th', { scope: 'row' }, String(r.n)),
      ...r.cells.map((x) => (x.need === null ? h('td', { class: 'is-bad' }, T.impossible) : h('td', {}, four(x.need)))))), 'gz__table--grid'));
    checkTitle.textContent = T.checkTitle(state.n, two(c));
    checkBox.replaceChildren(table(T.checkHead, d.checks.map((r) => h('tr', {}, h('th', { scope: 'row' }, T.checkRow(r.v)), h('td', {}, four(r.stage)), h('td', {}, four(r.chain))))));
  }
  render();
}
