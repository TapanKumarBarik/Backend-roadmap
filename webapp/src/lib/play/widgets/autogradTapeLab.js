import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { PRESETS, describe, forward, layout, numericGradients, parseFormula, stateAt, timeline } from '../ml/autogradTape.js';

export const SHEET = 'ml';
const T = PLAY_ML.autogradTape;

const W = 520;
const ROW = 92;
const BOX_H = 62;
let counter = 0;

/** Four significant digits, with a real minus sign; a number that is not finite is shown as it is. */
function fmt(x) {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'NaN' : x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  const text = a >= 1e5 || a < 1e-3 ? x.toExponential(2) : String(Number(x.toPrecision(4)));
  return text.replace('-', '−');
}

/** Builds the graph of a formula, then walks the forward pass and the backward sweep one step at a time, showing every value and every gradient. */
export function mount(body) {
  const id = `nnag-${++counter}`;
  let preset = PRESETS[1];
  let formula = preset.formula;
  let vals = { ...preset.values };
  let graph = parseFormula(formula);
  let fwd = null;
  let steps = [];
  let t = 0;

  const formulaInput = h('input', { type: 'text', id: `${id}-formula`, class: 'nnag__formula', value: formula, spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-describedby': `${id}-status` });
  const presetButtons = PRESETS.map((p) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => choose(p) }, p.label));
  const varsBox = h('div', { class: 'hs-fields nnag__vars' });
  const status = h('p', { class: 'lec-step__caption nnag__status', id: `${id}-status`, role: 'status', 'aria-atomic': 'true' });

  const back = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => go(t - 1) }, T.back);
  const next = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => go(t + 1) }, T.next);
  const toEnd = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => go(steps.length) }, T.toEnd);
  const restart = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => go(0) }, T.restart);
  const slider = h('input', { type: 'range', min: 0, max: 0, step: 1, value: 0, 'aria-label': T.slider, onInput: () => go(Number(slider.value)) });
  const stepNo = h('p', { class: 'nnag__stepno' });
  const say = h('p', { class: 'lec-step__caption nnag__say', role: 'status', 'aria-atomic': 'true' });

  const svg = s('svg', { class: 'mlfit__svg nnag__svg', role: 'img', 'aria-label': T.label });
  const stage = h('div', { class: 'nnag__stage', tabindex: '0', role: 'group', 'aria-label': T.label }, svg);
  const table = h('div', { class: 'nnag__table', role: 'table', 'aria-label': T.tableLabel });

  const cell = (name) => { const value = h('b'); return { value, node: h('div', { class: 'mlfit__cell' }, h('span', {}, name), value) }; };
  const outCell = cell(T.out);
  const nodesCell = cell(T.nodes);
  const checkCell = cell(T.check);
  const grid = h('div', { class: 'mlfit__grid4 nnag__grid' }, outCell.node, nodesCell.node, checkCell.node);

  body.replaceChildren(
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.presets }, ...presetButtons))),
    h('label', { class: 'lec-field nnag__formula-field', for: `${id}-formula` }, h('span', {}, T.formula), formulaInput),
    varsBox,
    status,
    h('div', { class: 'lec-controls nnag__nav' }, back, next, toEnd, restart),
    h('label', { class: 'nnag__slider' }, h('span', {}, T.slider), slider),
    stepNo,
    say,
    stage,
    table,
    grid);

  function choose(p) {
    preset = p;
    formula = p.formula;
    vals = { ...p.values };
    formulaInput.value = formula;
    t = 0;
    rebuild();
  }

  formulaInput.addEventListener('input', () => {
    formula = formulaInput.value;
    t = 0;
    rebuild();
  });

  function varField(name) {
    const input = h('input', { type: 'number', step: 'any', value: String(vals[name]), 'aria-label': T.variable(name), onInput: () => {
      const v = Number(input.value);
      if (input.value.trim() === '' || !Number.isFinite(v)) { status.textContent = T.needNumber(name); return; }
      vals[name] = v;
      compute();
      render();
    } });
    return h('label', {}, h('span', {}, name), input);
  }

  /** The formula changed: parse it, make a field for each variable, and start over. */
  function rebuild() {
    graph = parseFormula(formula);
    presetButtons.forEach((b, k) => b.setAttribute('aria-pressed', String(PRESETS[k] === preset && formula === preset.formula)));
    if (graph.ok) {
      for (const name of graph.variables) if (!Number.isFinite(vals[name])) vals[name] = preset.values[name] ?? 1;
      varsBox.replaceChildren(...graph.variables.map(varField));
      compute();
    } else {
      varsBox.replaceChildren();
      steps = [];
    }
    render();
  }

  function compute() {
    fwd = forward(graph, vals);
    steps = timeline(graph, fwd.values);
    t = Math.min(t, steps.length);
  }

  function go(to) {
    t = Math.max(0, Math.min(steps.length, to));
    render();
  }

  function drawGraph(state, at) {
    const { pos, levels, widest } = layout(graph);
    const boxW = Math.min(150, Math.floor(W / widest) - 12);
    const height = (levels - 1) * ROW + BOX_H + 24;
    svg.setAttribute('viewBox', `0 0 ${W} ${height}`);
    svg.style.minWidth = `${Math.max(360, widest * 98)}px`;
    const cx = (i) => pos[i].x * W;
    const top = (i) => 12 + pos[i].level * ROW;
    const current = at.phase === 'backward' ? at : null;
    const edges = [];
    graph.nodes.forEach((n, i) => n.inputs.forEach((j, k) => {
      const on = current && current.node === i && current.input === j && current.use === k;
      const x2 = cx(j) + (n.inputs.length === 2 && n.inputs[0] === n.inputs[1] ? (k === 0 ? -8 : 8) : 0);
      edges.push(s('line', { class: `nnag__edge${on ? ' nnag__edge--on' : ''}`, x1: cx(i), y1: top(i), x2, y2: top(j) + BOX_H }));
    }));
    const boxes = graph.nodes.map((n, i) => {
      const isShown = state.shown[i];
      const hot = (at.phase === 'forward' && at.node === i) || (current && (current.node === i || current.input === i)) || (at.phase === 'seed' && at.node === i);
      const g = s('g', { class: `nnag__node${isShown ? '' : ' nnag__node--hidden'}${hot ? ' nnag__node--on' : ''}`, transform: `translate(${cx(i) - boxW / 2} ${top(i)})`, 'aria-hidden': 'true' });
      const op = n.op === 'var' || n.op === 'const' ? '' : n.op === 'pow' ? `^${n.exponent}` : n.op;
      g.append(
        s('rect', { width: boxW, height: BOX_H, rx: 6 }),
        s('text', { x: boxW / 2, y: 19, 'text-anchor': 'middle', class: 'nnag__name' }, op ? `${n.name}  ${op}` : n.name),
        s('text', { x: boxW / 2, y: 38, 'text-anchor': 'middle', class: 'nnag__val' }, isShown ? fmt(fwd.values[i]) : '?'),
        s('text', { x: boxW / 2, y: 55, 'text-anchor': 'middle', class: 'nnag__grad' }, t > graph.nodes.length ? `∂ ${fmt(state.grads[i])}` : '∂ –'));
      return g;
    });
    svg.replaceChildren(...edges, ...boxes);
  }

  function drawTable(state) {
    const seeded = t > graph.nodes.length;
    const head = h('div', { class: 'nnag__row nnag__row--head', role: 'row' }, h('span', { role: 'columnheader' }, T.colNode), h('span', { role: 'columnheader' }, T.colValue), h('span', { role: 'columnheader' }, T.colGrad));
    const rows = graph.nodes.map((n, i) => {
      const parts = state.contributions[i].map((c) => fmt(c.add));
      const grad = seeded ? (i === graph.root ? '1' : parts.length ? `${parts.join(' + ')}${parts.length > 1 ? ` = ${fmt(state.grads[i])}` : ''}` : (n.op === 'var' || n.op === 'const' ? '0' : '0')) : '–';
      return h('div', { class: `nnag__row${state.shown[i] ? '' : ' nnag__row--hidden'}`, role: 'row' },
        h('span', { role: 'cell' }, describe(graph, n)),
        h('span', { role: 'cell' }, state.shown[i] ? fmt(fwd.values[i]) : '?'),
        h('span', { role: 'cell' }, grad));
    });
    table.replaceChildren(head, ...rows);
  }

  function caption(at, state) {
    if (!at || at.phase === 'none') return T.start;
    const nm = (i) => graph.nodes[i].name;
    if (at.phase === 'forward') return T.forwardStep(describe(graph, graph.nodes[at.node]), fmt(fwd.values[at.node]));
    if (at.phase === 'seed') return T.seed(nm(at.node));
    const c = state.contributions[at.input].at(-1);
    const total = state.contributions[at.input].length;
    return T.backStep(nm(at.node), nm(at.input), fmt(c.local), fmt(c.upstream), fmt(c.add), fmt(state.grads[at.input]), total);
  }

  function render() {
    presetButtons.forEach((b, k) => b.setAttribute('aria-pressed', String(PRESETS[k] === preset && formula === preset.formula)));
    if (!graph.ok) {
      status.textContent = graph.error;
      for (const el of [back, next, toEnd, restart, slider]) el.disabled = true;
      svg.replaceChildren();
      table.replaceChildren();
      stepNo.textContent = '';
      say.textContent = '';
      for (const c of [outCell, nodesCell, checkCell]) c.value.textContent = '–';
      return;
    }
    const state = stateAt(graph, fwd.values, steps, t);
    const at = t > 0 ? steps[t - 1] : { phase: 'none' };
    status.textContent = fwd.finite ? '' : T.notFinite;
    back.disabled = t === 0;
    restart.disabled = t === 0;
    next.disabled = t === steps.length;
    toEnd.disabled = t === steps.length;
    slider.disabled = false;
    slider.max = String(steps.length);
    slider.value = String(t);
    slider.setAttribute('aria-valuetext', T.stepOf(t, steps.length));
    stepNo.textContent = T.stepOf(t, steps.length);
    say.textContent = t === steps.length ? `${caption(at, state)} ${T.done}` : caption(at, state);
    drawGraph(state, at);
    drawTable(state);
    outCell.value.textContent = fmt(fwd.values[graph.root]);
    nodesCell.value.textContent = `${graph.nodes.length}`;
    const finished = stateAt(graph, fwd.values, steps, steps.length).grads;
    const numeric = numericGradients(graph, vals);
    let gap = 0;
    for (const name of graph.variables) {
      const node = graph.nodes.findIndex((n) => n.variable === name);
      gap = Math.max(gap, Math.abs(finished[node] - numeric[name]));
    }
    checkCell.value.textContent = fwd.finite && Number.isFinite(gap) ? gap.toExponential(1) : '–';
  }

  rebuild();
}
