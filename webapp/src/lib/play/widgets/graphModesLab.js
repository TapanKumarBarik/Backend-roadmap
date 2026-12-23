import { h } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { GRAPHS, finiteDifference, forwardSteps, inputsOf, reverseSteps } from '../ml/nnGraphModes.js';

export const SHEET = 'ml';
const T = PLAY_ML.nngraph;

const num = (x, d = 4) => {
  if (!Number.isFinite(x)) return '∞';
  const a = Math.abs(x);
  const t = a !== 0 && (a < 1e-3 || a >= 1e5) ? x.toExponential(2) : String(Number(x.toFixed(d)));
  return t.replace('-', '−');
};

/** One small graph, two ways to differentiate it: step the reverse sweep (adding or, as a bug, overwriting) or the forward sweep for one chosen input, and count the sweeps each needs. */
export function mount(body) {
  const state = { g: 1, mode: 'reverse', seed: 0, overwrite: false, t: -1, found: {} };
  const graph = () => GRAPHS[state.g];
  const name = (k) => graph().nodes[k].label || `v${k + 1}`;
  const formula = (k) => {
    const n = graph().nodes[k];
    const a = (n.args || []).map(name);
    if (n.op === 'input') return T.input(num(n.value));
    if (n.op === 'const') return T.constant(num(n.value));
    if (n.op === 'add') return `${a[0]} + ${a[1]}`;
    if (n.op === 'mul') return `${a[0]} · ${a[1]}`;
    if (n.op === 'exp') return `exp(${a[0]})`;
    return `σ(${a[0]})`;
  };
  const sweep = () => (state.mode === 'reverse' ? reverseSteps(graph(), { overwrite: state.overwrite }) : forwardSteps(graph(), inputsOf(graph())[state.seed]));

  const choice = (label, pressed, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', 'aria-pressed': String(pressed), onClick }, label);
  const graphRow = h('div', { class: 'lec-controls', role: 'group', 'aria-label': T.graphLabel });
  const modeRow = h('div', { class: 'lec-controls', role: 'group', 'aria-label': T.modeLabel });
  const seedRow = h('div', { class: 'lec-controls', role: 'group', 'aria-label': T.seedLabel });
  const bug = h('input', { type: 'checkbox', 'aria-label': T.bug, onChange: () => { state.overwrite = bug.checked; state.t = -1; render(); } });
  const bugLabel = h('label', { class: 'mlcr__bug' }, bug, ' ', T.bug);
  const next = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { go(1); } }, T.next);
  const finish = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { go(Infinity); } }, T.finish);
  const reset = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.t = -1; render(); } }, T.reset);
  const tbody = h('tbody');
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const summary = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(
    graphRow, modeRow, seedRow,
    h('div', { class: 'lec-controls' }, bugLabel, next, finish, reset),
    h('div', { class: 'mlbc__tablewrap' }, h('table', { class: 'mlsum__table nngs__table' }, h('thead', {}, h('tr', {}, ...T.head.map((c, i) => h('th', { scope: 'col', class: i === 3 ? 'nngs__col' : '' }, i === 3 ? '' : c)))), tbody)),
    status, summary);
  const slopeHead = body.querySelector('th.nngs__col');

  function go(by) {
    const total = sweep().steps.length;
    state.t = Math.min(total - 1, state.t + (by === Infinity ? total : by));
    if (state.t === total - 1) record();
    render();
  }

  /** A finished sweep writes down the slopes it found. */
  function record() {
    const { steps } = sweep();
    const last = steps[steps.length - 1];
    const ins = inputsOf(graph());
    const store = (state.found[graph().id] ||= {});
    if (state.mode === 'reverse') {
      store.reverse = ins.map((k) => last.adjoints[k]);
      store.reverseBug = state.overwrite;
    } else {
      (store.forward ||= {})[state.seed] = last.tangents[last.tangents.length - 1];
    }
  }

  function render() {
    const g = graph();
    const ins = inputsOf(g);
    const reverse = state.mode === 'reverse';
    const { values, steps } = sweep();
    const cur = state.t >= 0 ? steps[state.t] : null;

    graphRow.replaceChildren(...GRAPHS.map((x, i) => choice(x.expr, state.g === i, () => { state.g = i; state.seed = 0; state.t = -1; render(); })));
    modeRow.replaceChildren(choice(T.modes.reverse, reverse, () => { state.mode = 'reverse'; state.t = -1; render(); }), choice(T.modes.forward, !reverse, () => { state.mode = 'forward'; state.t = -1; render(); }));
    seedRow.style.display = reverse ? 'none' : '';
    seedRow.replaceChildren(...ins.map((k, i) => choice(`${T.seedPrefix} ${name(k)}`, state.seed === i, () => { state.seed = i; state.t = -1; render(); })));
    bugLabel.style.display = reverse ? '' : 'none';
    bug.checked = state.overwrite;
    next.disabled = state.t >= steps.length - 1;
    finish.disabled = state.t >= steps.length - 1;
    slopeHead.textContent = reverse ? T.head[3] : T.headForward;

    // the row of the node being visited, and the nodes it pushes to (reverse) or draws from (forward)
    const visiting = cur ? cur.node : -1;
    const touched = new Set(cur ? (reverse ? cur.updates.map((u) => u.to) : cur.parts.map((p) => p.from)) : []);
    tbody.replaceChildren(...g.nodes.map((n, k) => {
      let shown = '–';
      if (cur) {
        if (reverse) shown = num(cur.adjoints[k]);
        else if (k <= cur.node) shown = num(cur.tangents[k]);
      }
      const cls = k === visiting ? 'nngs__row nngs__row--now' : touched.has(k) ? 'nngs__row nngs__row--touched' : 'nngs__row';
      return h('tr', { class: cls, 'aria-current': k === visiting ? 'step' : null },
        h('th', { scope: 'row', style: 'text-transform: none' }, name(k)), h('td', {}, formula(k)), h('td', {}, num(values[k])), h('td', {}, shown));
    }));

    status.textContent = describe(cur, reverse, steps.length);
    summary.textContent = summarise(g, ins, reverse);
  }

  function describe(cur, reverse, total) {
    if (!cur) return reverse ? T.startReverse : T.startForward(name(inputsOf(graph())[state.seed]));
    const k = cur.node;
    if (reverse) {
      if (cur.seed) return T.seed(name(k));
      if (!cur.updates.length) return T.leaf(name(k), num(cur.adjoints[k]));
      return T.reverseStep(name(k), num(cur.adjoints[k]), cur.updates.map((u) => T.update(num(u.slope), num(u.delta), name(u.to), num(u.before), num(u.after), state.overwrite)).join(' '), state.t, total - 1);
    }
    if (!cur.parts.length) return T.forwardLeaf(name(k), num(cur.tangents[k]));
    return T.forwardStep(name(k), cur.parts.map((p) => `${num(p.slope)} × ${num(p.tangent)}`).join(' + '), num(cur.tangents[k]));
  }

  function summarise(g, ins, reverse) {
    const store = state.found[g.id] || {};
    const slow = finiteDifference(g);
    const rows = [];
    if (store.reverse) rows.push(T.reverseDone(ins.map((k, i) => `${name(k)} ${num(store.reverse[i])}`).join(', '), store.reverseBug, ins.map((k, i) => (Math.abs(store.reverse[i] - slow[i]) > 1e-6 ? name(k) : null)).filter(Boolean).join(', ')));
    const seeds = Object.keys(store.forward || {}).map(Number);
    if (seeds.length) rows.push(T.forwardDone(seeds.length, ins.length, seeds.map((i) => `${name(ins[i])} ${num(store.forward[i])}`).join(', ')));
    rows.push(T.slow(ins.map((k, i) => `${name(k)} ${num(slow[i])}`).join(', '), 2 * ins.length));
    return rows.join(' ') + (reverse ? '' : ` ${T.forwardNeeds(ins.length)}`);
  }

  render();
}
