import { h, whole } from '../dom.js';
import { PLAY_GENAI_S } from '../../../config/play-genai-s.js';
import { PRINTED, costToReach, costWith, formula, simulate } from '../traces/genaiLcRepair.js';

export const SHEET = 'genais';
const T = PLAY_GENAI_S.repair;
const MAX_R = 8;
const key = (p, r) => `${p}|${r}`;
const cache = new Map();
/** The lesson's simulation (200,000 requests, seed 0), kept for the slider positions already seen. */
function sim(p, r) {
  const k = key(p, r);
  if (!cache.has(k)) cache.set(k, simulate(p, r));
  return cache.get(k);
}

/** Program 6 of lesson 04 with sliders for p, the repairs allowed and what a repair costs: the formula, the simulation with the lesson's seed, and the lesson's twelve rows recomputed. */
export function mount(body) {
  const state = { pct: 35, r: 5, c: 10 };
  const p = () => state.pct / 100;
  const slider = (id, label, lo, hi, show) => {
    const value = h('b', { class: 'gs__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: '1', 'aria-label': label, onInput: () => { state[id] = whole(input.value, lo, hi, state[id]); render(); } });
    return { show() { value.textContent = show(state[id]); input.value = String(state[id]); input.setAttribute('aria-valuetext', show(state[id])); }, node: h('label', { class: 'gs__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sp = slider('pct', T.p, 1, 99, (v) => (v / 100).toFixed(2));
  const sr = slider('r', T.r, 0, MAX_R, (v) => String(v));
  const sc = slider('c', T.c, 10, 30, (v) => (v / 10).toFixed(1));
  const presets = [0.95, 0.6, 0.35].map((v) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.pct = Math.round(v * 100); render(); } }, T.presetNames[v]));
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const facts = h('div', { class: 'gs__facts' });
  const tableBox = h('div', { class: 'gs__tablewrap' });
  const bars = h('div', { class: 'gs__bars' });
  const lessonBox = h('div', { class: 'gs__tablewrap' });

  body.append(h('p', { class: 'gs__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gs__btnrow', role: 'group', 'aria-label': T.presetsLabel }, h('span', { class: 'gs__hint' }, T.presetsLabel), ...presets),
    h('div', { class: 'gs__sliders' }, sp.node, sr.node, sc.node), result, facts,
    h('h4', { class: 'gs__h' }, T.tableTitle), tableBox, h('h4', { class: 'gs__h' }, T.barsTitle), bars,
    h('h4', { class: 'gs__h' }, T.lessonTitle), lessonBox, h('p', { class: 'gs__hint' }, T.note));

  // The lesson's twelve rows are fixed: compute them once, when the piece is mounted.
  const lessonRows = PRINTED.map(([pp, rr]) => { const pn = Number(pp); const rn = Number(rr); const f = formula(pn, rn); const s = sim(pn, rn); return [pn.toFixed(2), String(rn), f.calls.toFixed(3), s.calls.toFixed(3), f.fail.toFixed(4), s.fail.toFixed(4)]; });
  lessonBox.replaceChildren(h('table', { class: 'gs__table' }, h('thead', {}, h('tr', {}, ...T.lessonHead.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, ...lessonRows.map((row) => h('tr', {}, ...row.map((cell, j) => (j === 0 ? h('th', { scope: 'row' }, cell) : h('td', {}, cell))))))));
  const lessonTrs = [...lessonBox.querySelectorAll('tbody tr')];

  function render() {
    sp.show(); sr.show(); sc.show();
    const pv = p();
    const c = state.c / 10;
    presets.forEach((b, i) => b.setAttribute('aria-pressed', String([95, 60, 35][i] === state.pct)));
    const f = formula(pv, state.r);
    const s = sim(pv, state.r);
    result.textContent = T.caption(pv, state.r, f.calls, f.fail);
    const fact = (label, value, how) => h('p', { class: 'gs__fact' }, h('span', { class: 'gs__factlabel' }, label), h('b', {}, value), h('small', {}, how));
    facts.replaceChildren(fact(T.calls, f.calls.toFixed(3), T.callsHow(s.calls)), fact(T.fail, `${(f.fail * 100).toFixed(2)}%`, T.failHow(s.fail)),
      fact(T.cost, costWith(pv, state.r, c).toFixed(3), T.costHow(c)), fact(T.reach, Number.isFinite(costToReach(pv, state.r, 4)) ? costToReach(pv, state.r, 4).toFixed(2) : '-', T.reachHow(costToReach(pv, state.r, 4))));
    const shown = [...new Set([0, 1, 2, 5, state.r])].sort((a, b) => a - b);
    tableBox.replaceChildren(h('table', { class: 'gs__table' }, h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...shown.map((r) => { const ff = formula(pv, r); const ss = sim(pv, r); return h('tr', { class: r === state.r ? 'is-now' : '' }, h('th', { scope: 'row' }, String(r)), h('td', {}, ff.calls.toFixed(3)), h('td', {}, ss.calls.toFixed(3)), h('td', {}, ff.fail.toFixed(4)), h('td', {}, ss.fail.toFixed(4))); }))));
    const top = Math.max(formula(pv, 0).fail, 1e-9);
    bars.replaceChildren(...Array.from({ length: MAX_R + 1 }, (_, r) => {
      const ff = formula(pv, r).fail;
      return h('div', { class: `gs__bill${r === state.r ? ' is-now' : ''}`, role: 'img', 'aria-label': T.barLabel(r, ff) },
        h('span', { class: 'gs__billn' }, String(r)), h('span', { class: 'gs__billbar' }, h('i', { class: 'gs__seg', style: `width: ${(ff / top) * 100}%` })), h('span', { class: 'gs__billv' }, `${(ff * 100).toFixed(2)}%`));
    }));
    lessonTrs.forEach((tr, i) => tr.classList.toggle('is-now', PRINTED[i][0] === pv && PRINTED[i][1] === state.r));
  }
  render();
}
