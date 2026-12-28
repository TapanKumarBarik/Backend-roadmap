import { h, whole } from '../dom.js';
import { PLAY_GENAI_R } from '../../../config/play-genai-r.js';
import { PRESETS, RECORDED, attempts, pass, recordedFinal } from '../traces/genaiAgentReflect.js';

export const SHEET = 'genair';
const T = PLAY_GENAI_R.reflect;
const PRESET_ORDER = ['blind80', 'blind50', 'gated80', 'lab'];

/** Move the three rates of a critique pass and the gate: the formula and the lesson's 100,000-answer simulation side by side, what K attempts cost, and the recorded real-model run. */
export function mount(body) {
  const state = { ...PRESETS.blind80 };
  const att = { p: 72, ratio: 15 };

  const slider = (label, lo, hi, step, get, set, show) => {
    const value = h('b', { class: 'gr__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: String(step), 'aria-label': label, onInput: () => { set(whole(input.value, lo, hi, get())); update(); } });
    return { sync() { value.textContent = show(get()); input.value = String(get()); input.setAttribute('aria-valuetext', show(get())); }, node: h('label', { class: 'gr__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const pct = (v, d = 0) => `${(v / 10).toFixed(d)}%`;
  const accSlide = slider(T.acc, 50, 990, 5, () => Math.round(state.acc0 * 1000), (v) => { state.acc0 = v / 1000; }, (v) => pct(v, 1));
  const fixSlide = slider(T.fix, 0, 100, 1, () => Math.round(state.pFix * 100), (v) => { state.pFix = v / 100; }, (v) => `${v}%`);
  const brkSlide = slider(T.brk, 0, 50, 1, () => Math.round(state.pBreak * 100), (v) => { state.pBreak = v / 100; }, (v) => `${v}%`);
  const gate = h('input', { type: 'checkbox', id: `gr-gate-${Math.random().toString(36).slice(2, 8)}`, onChange: () => { state.gate = gate.checked; update(); } });
  const gateLabel = h('label', { class: 'gr__check', for: gate.id }, gate, h('span', {}, T.gate));
  const presets = PRESET_ORDER.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(state, PRESETS[k]); update(); } }, T.presetNames[k]));

  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const bars = h('ul', { class: 'gr__bars', 'aria-label': T.barsTitle });
  const facts = h('div', { class: 'gr__facts' });
  const attBox = h('div', { class: 'gr__tablewrap' });
  const pSlide = slider(T.pLabel, 5, 99, 1, () => att.p, (v) => { att.p = v; }, (v) => `${(v / 100).toFixed(2)}`);
  const rSlide = slider(T.ratioLabel, 10, 30, 1, () => att.ratio, (v) => { att.ratio = v; }, (v) => `${(v / 10).toFixed(1)}`);

  const fact = (label, value, how, kind) => h('p', { class: `gr__fact${kind ? ` gr__fact--${kind}` : ''}` }, h('span', { class: 'gr__factlabel' }, label), h('b', {}, value), h('small', {}, how));
  const bar = (label, v, after, tick) => h('li', { class: 'gr__bar' }, h('span', {}, label),
    h('span', { class: 'gr__track', 'aria-hidden': 'true' }, h('i', { class: `gr__fill${after ? ' gr__fill--after' : ''}`, style: `width: ${(v * 100).toFixed(2)}%` }), tick == null ? null : h('i', { class: 'gr__tick', style: `left: ${(tick * 100).toFixed(2)}%` })),
    h('b', {}, v.toFixed(3)));

  const rec = RECORDED;
  const recRow = (name, right, lost, won) => h('tr', {}, h('th', { scope: 'row' }, name), h('td', {}, `${right} of ${rec.tasks}`), h('td', {}, lost), h('td', {}, won));
  const recTable = h('div', { class: 'gr__tablewrap' }, h('table', { class: 'gr__table gr__table--num' },
    h('thead', {}, h('tr', {}, ...T.recHead.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {},
      recRow(T.recRows.first, rec.firstRight, '-', '-'),
      recRow(T.recRows.blind, rec.blind.final, `${rec.blind.rightToWrong} of ${rec.firstRight}`, `${rec.blind.wrongToRight} of ${rec.firstWrong}`),
      recRow(T.recRows.gated, rec.gated.final, `${rec.gated.rightToWrong} of ${rec.firstRight}`, `${rec.gated.fixed} of ${rec.firstWrong}`))));

  body.append(h('p', { class: 'gr__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.presetsLabel), h('div', { class: 'lec-seg gr__segwrap', role: 'group', 'aria-label': T.presetsLabel }, ...presets))),
    h('div', { class: 'gr__sliders' }, accSlide.node, fixSlide.node, brkSlide.node), gateLabel,
    result, h('h4', { class: 'gr__h' }, T.barsTitle), bars, facts,
    h('h4', { class: 'gr__h' }, T.attemptsTitle), h('p', { class: 'gr__hint' }, T.attemptsNote),
    h('div', { class: 'gr__sliders' }, pSlide.node, rSlide.node), attBox, h('p', { class: 'gr__hint' }, T.attemptsAfter),
    h('h4', { class: 'gr__h' }, T.recTitle), h('p', { class: 'gr__hint' }, T.recNote), recTable,
    h('p', { class: 'gr__hint' }, T.recAfter(recordedFinal(rec.blind.rightToWrong, rec.blind.wrongToRight), recordedFinal(rec.gated.rightToWrong, rec.gated.fixed))));

  function update() {
    for (const s of [accSlide, fixSlide, brkSlide, pSlide, rSlide]) s.sync();
    gate.checked = state.gate;
    brkSlide.node.querySelector('input').disabled = state.gate;
    PRESET_ORDER.forEach((k, i) => { const p = PRESETS[k]; presets[i].setAttribute('aria-pressed', String(p.acc0 === state.acc0 && p.pFix === state.pFix && p.pBreak === state.pBreak && p.gate === state.gate)); });
    const r = pass(state.acc0, state.pFix, state.pBreak, state.gate);
    result.textContent = T.result(r, state);
    bars.replaceChildren(bar(T.barBefore, state.acc0, false), bar(T.barFormula, r.formula, true, state.acc0), bar(T.barSim, r.simulated, true, state.acc0));
    const needText = state.gate ? '0.000' : r.need.toFixed(3);
    const needHow = state.gate ? T.needGate : r.canPay ? T.needHow(state.acc0, state.pBreak) : `${T.needHow(state.acc0, state.pBreak)}: ${T.needOver}`;
    facts.replaceChildren(
      fact(T.need, needText, needHow, !state.gate && !r.canPay ? 'bad' : null),
      fact(T.change, `${r.change >= 0 ? '+' : ''}${(r.change * 100).toFixed(1)}`, T.changeHow(r.change * 100), r.change > 1e-12 ? 'ok' : r.change < -1e-12 ? 'bad' : null),
      fact(T.gain, r.formula.toFixed(3), T.gainHow),
      fact(T.sim, r.simulated.toFixed(3), T.simHow));
    const p = att.p / 100;
    const ratio = att.ratio / 10;
    attBox.replaceChildren(h('table', { class: 'gr__table gr__table--num' },
      h('thead', {}, h('tr', {}, ...T.attemptHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...[1, 2, 3, 4, 5, 6].map((K) => { const a = attempts(p, K, ratio); const [k, c, plus, un] = T.attemptRow(K, a.cost, (a.cost - 1) * 100, a.unresolved * 100); return h('tr', {}, h('th', { scope: 'row' }, k), h('td', {}, c), h('td', {}, plus), h('td', {}, un)); }))));
  }
  update();
}
