import { h, s, whole } from '../dom.js';
import { PLAY_GENAI_P } from '../../../config/play-genai-p.js';
import { COVERS, DEFAULTS, HUMANS, breakEven, byHuman, compare, table, verdict } from '../traces/genaiAgentCost.js';

export const SHEET = 'genaip';
const T = PLAY_GENAI_P.cost;
const money = (x) => x.toFixed(3);
const pct = (x) => `${(x * 100).toFixed(1)}%`;

// One slider per input. State holds the lesson's own units (shares as 0..1, money as is); `to` and `from` convert to and from the slider's whole numbers.
const share = { lo: 0, hi: 100, to: (v) => v / 100, from: (x) => Math.round(x * 100), shown: (x) => `${Math.round(x * 100)}%` };
const cents = { lo: 1, hi: 50, to: (v) => v / 100, from: (x) => Math.round(x * 100), shown: (x) => x.toFixed(2) };
const SLIDERS = [
  { key: 'cover', label: T.cover, ...share, step: 1 },
  { key: 'human', label: T.human, lo: 1, hi: 40, step: 1, to: (v) => v / 2, from: (x) => Math.round(x * 2), shown: (x) => x.toFixed(2) },
  { key: 'pW', label: T.pW, ...share, lo: 1, step: 1 },
  { key: 'pA', label: T.pA, ...share, lo: 1, step: 1 },
  { key: 'costW', label: T.costW, ...cents, step: 1 },
  { key: 'costA', label: T.costA, ...cents, step: 1 }
];

/** Cost per resolved request of a workflow and an agent, with the lesson's Program 3 inputs as sliders: coverage, what a person costs, each design's success rate and cost of an attempt. */
export function mount(body) {
  const state = { ...DEFAULTS };
  const rows = SLIDERS.map(({ key, label, lo, hi, step, to, from, shown }) => {
    const value = h('b', { class: 'gp__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: String(step), 'aria-label': label, onInput: () => { state[key] = to(whole(input.value, lo, hi, from(state[key]))); render(); } });
    return { key, from, shown, value, input, node: h('label', { class: 'gp__slide' }, h('span', {}, label, ' ', value), input) };
  });
  const reset = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(state, DEFAULTS); render(); } }, T.reset);
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const cards = h('div', { class: 'gp__facts' });
  const chart = h('div', { class: 'gp__chart' });
  const tableBox = h('div', { class: 'gp__tablewrap' });
  const humans = h('ul', { class: 'gp__list' });

  body.append(h('p', { class: 'gp__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gp__sliders' }, ...rows.map((r) => r.node)), h('div', { class: 'gp__btnrow' }, reset),
    result, cards, h('h4', { class: 'gp__h' }, T.chartTitle), chart, h('h4', { class: 'gp__h' }, T.tableTitle), tableBox, h('h4', { class: 'gp__h' }, T.humansTitle), humans, h('p', { class: 'gp__hint' }, T.note));

  function drawChart(x) {
    const W = 320; const H = 150; const L = 34; const R = 8; const B = 24; const Tp = 8;
    const costAt = (cover) => compare(state, cover);
    const top = Math.max(costAt(0).workflow.cost, costAt(0).agent.cost, 0.01);
    const px = (cover) => L + cover * (W - L - R);
    const py = (cost) => Tp + (1 - cost / top) * (H - Tp - B);
    const mark = (cover, cls, label, row) => (cover >= 0 && cover <= 1 ? [s('line', { class: cls, x1: px(cover), x2: px(cover), y1: Tp, y2: H - B }), s('text', { class: 'gp__tick', x: px(cover), y: Tp + 9 + row * 11, 'text-anchor': cover > 0.6 ? 'end' : 'start', dx: cover > 0.6 ? -3 : 3 }, label)] : []);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': T.chartLabel(money(costAt(0).workflow.cost), money(costAt(1).workflow.cost), money(costAt(0).agent.cost)), class: 'gp__svg' },
      s('line', { class: 'gp__axis', x1: L, x2: W - R, y1: H - B, y2: H - B }), s('line', { class: 'gp__axis', x1: L, x2: L, y1: Tp, y2: H - B }),
      ...[0, 0.5, 1].map((c) => s('text', { class: 'gp__tick', x: px(c), y: H - 9, 'text-anchor': c === 0 ? 'start' : c === 1 ? 'end' : 'middle' }, `${c * 100}%`)),
      s('text', { class: 'gp__tick', x: 2, y: Tp + 8 }, top.toFixed(2)), s('text', { class: 'gp__tick', x: 2, y: H - B }, '0'),
      s('line', { class: 'gp__curve gp__curve--w', x1: px(0), y1: py(costAt(0).workflow.cost), x2: px(1), y2: py(costAt(1).workflow.cost) }),
      s('line', { class: 'gp__curve gp__curve--a', x1: px(0), y1: py(costAt(0).agent.cost), x2: px(1), y2: py(costAt(1).agent.cost) }),
      ...mark(state.cover, 'gp__mark', T.chartYou, 0), ...(x > 0 && x < 1 ? mark(x, 'gp__mark gp__mark--be', T.chartBreak, 1) : []),
      s('text', { class: 'gp__tick gp__tick--w', x: px(0.03), y: Math.min(py(costAt(0).workflow.cost) + 26, H - B - 4) }, T.workflow),
      s('text', { class: 'gp__tick gp__tick--a', x: px(0.5), y: py(costAt(0).agent.cost) - 4, 'text-anchor': 'middle' }, T.agent));
    chart.replaceChildren(svg, h('p', { class: 'gp__hint' }, T.chartAxis));
  }

  function render() {
    for (const r of rows) { const x = state[r.key]; r.value.textContent = r.shown(x); r.input.value = String(r.from(x)); r.input.setAttribute('aria-valuetext', r.shown(x)); }
    const c = compare(state, state.cover);
    const x = breakEven(state);
    const v = verdict(state);
    result.textContent = T.result(Math.round(state.cover * 100), money(c.workflow.cost), money(c.agent.cost), c.workflow.cost === c.agent.cost ? 'same' : c.cheaper, v.kind === 'inside' ? x.toFixed(3) : null);
    const card = (name, o, win) => h('p', { class: `gp__fact${win ? ' gp__fact--win' : ''}` }, h('span', { class: 'gp__factlabel' }, name), h('b', {}, money(o.cost)), h('small', {}, T.cardHow(pct(o.resolved), win)));
    cards.replaceChildren(card(T.workflow, c.workflow, c.workflow.cost < c.agent.cost), card(T.agent, c.agent, c.agent.cost < c.workflow.cost),
      h('p', { class: 'gp__fact' }, h('span', { class: 'gp__factlabel' }, T.breakEven), h('b', {}, v.kind === 'inside' ? x.toFixed(3) : '-'), h('small', {}, T.breakEvenHow(v.kind, x.toFixed(3)))));
    drawChart(x);
    const covers = COVERS.includes(state.cover) ? COVERS : [...COVERS, state.cover].sort((a, b) => b - a);
    tableBox.replaceChildren(h('table', { class: 'gp__table gp__table--num' }, h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...table(state, covers).map((r) => h('tr', { class: r.cover === state.cover ? 'is-now' : '' }, h('th', { scope: 'row' }, `${Math.round(r.cover * 100)}%`),
        h('td', {}, money(r.workflow.cost)), h('td', {}, pct(r.workflow.resolved)), h('td', {}, money(r.agent.cost)), h('td', {}, pct(r.agent.resolved)), h('td', {}, T.names[r.cheaper]))))));
    humans.replaceChildren(...byHuman(state, HUMANS).map((r) => h('li', {}, T.humanRow(r.human.toFixed(2), r.cover >= 1 || r.cover <= 0 ? T.noCross(r.cover >= 1 ? 'agent' : 'workflow') : r.cover.toFixed(3)))));
  }
  render();
}
