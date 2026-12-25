import { h, s } from '../dom.js';
import { PLAY_GENAI_J } from '../../../config/play-genai-j.js';
import { BUDGETS, LIMITS, best, clampSize, curve, rules, split } from '../traces/genaiBudget.js';

export const SHEET = 'genaij';
const T = PLAY_GENAI_J.budget;
const W = 320;
const H = 220;
const M = { left: 40, right: 14, top: 24, bottom: 54 };
const sci = (x) => x.toExponential(2).replace('e+', 'e');
const ratioText = (r) => (r >= 100 ? r.toFixed(0) : r.toFixed(1));
const tokenText = (d) => (d >= 1e12 ? `${(d / 1e12).toFixed(2)}T` : `${(d / 1e9).toFixed(d >= 1e11 ? 0 : 1)}B`);
const axisSize = (e) => (e < 9 ? `${10 ** (e - 6)}M` : e < 12 ? `${10 ** (e - 9)}B` : `${10 ** (e - 12)}T`);
const sizeText = (n) => (n >= 1e12 ? `${(n / 1e12).toFixed(1)}T` : `${(n / 1e9).toFixed(n >= 1e11 ? 0 : 1)}B`);

/** A training budget and a model size in; the tokens that leave, the predicted loss along the budget, what each of four rules picks, and what serving costs out. */
export function mount(body) {
  const state = { c: BUDGETS.lesson, n: Math.sqrt(BUDGETS.lesson / 120) };

  const presetButtons = Object.keys(T.presetNames).map((key) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.c = BUDGETS[key]; state.n = clampSize(state.n, state.c); render(); } }, T.presetNames[key]));
  const slider = (label, min, max, step, onInput) => {
    const value = h('b', { class: 'gj__mono' });
    const input = h('input', { type: 'range', min, max, step, 'aria-label': label, onInput: () => { onInput(Number(input.value)); render(); } });
    return { value, input, node: h('label', { class: 'gj__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sBudget = slider(T.budget, LIMITS.minExp, LIMITS.maxExp, 0.01, (v) => { state.c = 10 ** v; state.n = clampSize(state.n, state.c); });
  const sSize = slider(T.size, 7, 13, 0.01, (v) => { state.n = clampSize(10 ** v, state.c); });
  const sizeBox = h('input', { type: 'number', class: 'lec-input gj__number', min: '0.01', step: 'any', 'aria-label': T.sizeBox, onInput: () => { const v = Number(sizeBox.value); if (Number.isFinite(v) && v > 0) { state.n = clampSize(v * 1e9, state.c); render(false); } } });

  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const chartBox = h('div', { class: 'gj__chartbox' });
  const facts = h('div', { class: 'gj__facts' });
  const rulesBox = h('div', { class: 'gj__tablewrap' });
  const flat = h('p', { class: 'gj__hint' }, T.flat);
  const outside = h('p', { class: 'gj__hint' }, T.outside);

  body.replaceChildren(
    h('p', { class: 'gj__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'gj__row', role: 'group', 'aria-label': T.presets }, ...presetButtons))),
    h('div', { class: 'gj__sliders' }, sBudget.node, sSize.node, h('label', { class: 'gj__field' }, h('span', {}, T.sizeBox), sizeBox)),
    status, chartBox, h('h4', { class: 'gj__h' }, T.factsTitle), facts, flat, outside,
    h('h4', { class: 'gj__h' }, T.rulesTitle), rulesBox, h('p', { class: 'gj__hint' }, T.limit));

  function render(writeBox = true) {
    const sp = split(state.c, state.n);
    const low = best(state.c);
    const over = sp.loss - low.loss;
    const exponent = Math.log10(state.c);
    sBudget.input.value = String(exponent);
    sBudget.value.textContent = sci(state.c);
    sBudget.input.setAttribute('aria-valuetext', `${sci(state.c)} FLOPs`);
    sSize.input.value = String(Math.log10(state.n));
    sSize.value.textContent = sizeText(state.n);
    sSize.input.setAttribute('aria-valuetext', `${sizeText(state.n)} parameters`);
    if (writeBox) sizeBox.value = String(Number((state.n / 1e9).toPrecision(3)));
    status.textContent = T.lead(state.c, state.n, sp.d, sp.ratio, sp.loss, over);
    chartBox.replaceChildren(chart(state.c, sp, low), legend());
    const fact = (label, value, note) => h('p', { class: 'gj__fact' }, h('span', { class: 'gj__factlabel' }, label), h('b', {}, value), note ? h('small', {}, note) : null);
    facts.replaceChildren(fact(T.facts.tokens, tokenText(sp.d), '= C / (6 N)'), fact(T.facts.ratio, ratioText(sp.ratio), 'D / N'), fact(T.facts.loss, sp.loss.toFixed(3), `${T.facts.over}: ${T.factOver(over)}`), fact(T.facts.serve, sci(sp.serve), '2 N × 1e12'));
    const list = rules(state.c);
    rulesBox.replaceChildren(h('table', { class: 'gj__table' },
      h('thead', {}, h('tr', {}, ...T.rulesHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...list.map((r) => h('tr', {}, h('th', { scope: 'row' }, `${T.ruleMarks[r.key]} ${T.ruleNames[r.key]}`), h('td', {}, sizeText(r.n)), h('td', {}, tokenText(r.d)), h('td', {}, ratioText(r.ratio)), h('td', {}, r.loss.toFixed(3)),
        h('td', { class: 'gj__left' }, h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-label': T.useRule(T.ruleNames[r.key]), onClick: () => { state.n = clampSize(r.n, state.c); render(); } }, T.useWord)))))));
    outside.hidden = !(state.n > 16e9 || sp.d > 500e9);
  }

  function chart(c, sp, low) {
    const centre = Math.log10(low.n);
    const lo = Math.min(centre - 1.5, Math.log10(state.n) - 0.2);
    const hi = Math.max(centre + 1.5, Math.log10(state.n) + 0.2);
    const pts = curve(c, lo, hi, 80);
    const top = Math.min(Math.max(...pts.map((p) => p.loss)), low.loss + 0.6);
    const bottom = low.loss - 0.02;
    const x = (n) => M.left + ((Math.log10(n) - lo) / (hi - lo)) * (W - M.left - M.right);
    const y = (v) => M.top + (1 - (Math.min(top, Math.max(bottom, v)) - bottom) / (top - bottom)) * (H - M.top - M.bottom);
    const decades = [];
    for (let e = Math.ceil(lo); e <= hi; e += 1) decades.push(e);
    const yTicks = [0, 1, 2, 3].map((i) => bottom + ((top - bottom) * i) / 3);
    const marks = [];
    for (const r of rules(c)) {
      const l = Math.log10(r.n);
      if (l < lo || l > hi) continue;
      const near = marks.find((m) => Math.abs(x(m.n) - x(r.n)) < 14);
      if (near) near.text += `/${T.ruleMarks[r.key]}`; else marks.push({ n: r.n, text: T.ruleMarks[r.key] });
    }
    return s('svg', { class: 'gj__chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${T.chartLabel}. ${T.legend.curve}, ${T.legend.chosen}, ${T.legend.best}.` },
      ...yTicks.map((v) => s('g', {}, s('line', { class: 'gj__grid', x1: M.left, x2: W - M.right, y1: y(v), y2: y(v) }), s('text', { class: 'gj__tick', x: M.left - 5, y: y(v) + 4, 'text-anchor': 'end' }, v.toFixed(2)))),
      ...decades.map((e) => s('text', { class: 'gj__tick', x: x(10 ** e), y: H - M.bottom + 15, 'text-anchor': 'middle' }, axisSize(e))),
      s('line', { class: 'gj__axis', x1: M.left, x2: W - M.right, y1: H - M.bottom, y2: H - M.bottom }),
      s('line', { class: 'gj__axis', x1: M.left, x2: M.left, y1: M.top, y2: H - M.bottom }),
      s('text', { class: 'gj__tick', x: M.left - 30, y: 13 }, T.yAxis),
      s('text', { class: 'gj__tick', x: (M.left + W - M.right) / 2, y: H - 4, 'text-anchor': 'middle' }, T.xAxis),
      s('polyline', { class: 'gj__curve gj__curve--plain', points: pts.map((p) => `${x(p.n).toFixed(1)},${y(p.loss).toFixed(1)}`).join(' ') }),
      ...marks.map((m) => s('g', {}, s('line', { class: 'gj__rule', x1: x(m.n), x2: x(m.n), y1: H - M.bottom, y2: H - M.bottom + 5 }), s('text', { class: 'gj__ruletext', x: x(m.n), y: H - M.bottom + 31, 'text-anchor': 'middle' }, m.text))),
      s('polygon', { class: 'gj__diamond', points: `${x(low.n)},${y(low.loss) - 6} ${x(low.n) + 6},${y(low.loss)} ${x(low.n)},${y(low.loss) + 6} ${x(low.n) - 6},${y(low.loss)}` }),
      s('circle', { class: 'gj__ring', cx: x(sp.n), cy: y(sp.loss), r: 6 }));
  }
  render();
}

function legend() {
  const item = (mark, text) => h('li', {}, mark ? h('i', { class: `gj__mark gj__mark--${mark}`, 'aria-hidden': 'true' }) : null, ' ', text);
  return h('ul', { class: 'gj__legend' }, item('plain', T.legend.curve), item('ring', T.legend.chosen), item('diamond', T.legend.best), item(null, T.legend.marks));
}
