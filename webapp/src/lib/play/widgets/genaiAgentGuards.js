import { h, whole } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_Q } from '../../../config/play-genai-q.js';
import { DEFAULTS, GUARDS, SCENARIOS, halfLife, pyJson, runAgent, runSuccess, sentTokens, stepsWithin } from '../traces/genaiAgentGuards.js';

export const SHEET = 'genaiq';
const T = PLAY_GENAI_Q.guards;
const fmt = (n) => n.toLocaleString('en-US');
const FIELDS = { maxSteps: [1, 12, 1], maxTokens: [200, 5000, 100], maxSeconds: [5, 200, 5], repeatLimit: [1, 8, 1], stallLimit: [1, 8, 1], errorLimit: [1, 8, 1], stepSeconds: [1, 30, 1] };

/** The lesson's agent loop with its six guards, stepped one model turn at a time (a scripted policy, not a model), and the arithmetic of long runs as sliders. */
export function mount(body) {
  const state = { scenario: SCENARIOS[0], opts: { ...DEFAULTS } };
  let run = null;
  let stepper = null;

  const scenarioButtons = SCENARIOS.map((s) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.scenario = s; state.opts = { ...DEFAULTS, ...s.set }; rebuild(); } }, T.scenarios[s.id]));
  const inputs = Object.entries(FIELDS).map(([key, [lo, hi, step]]) => {
    const input = h('input', { type: 'number', class: 'lec-input gq__num', min: String(lo), max: String(hi), step: String(step), inputmode: 'numeric', 'aria-label': T.settings[key], onInput: () => { if (input.value === '') return; state.opts[key] = whole(input.value, lo, hi, state.opts[key]); rebuild(false); } });
    return { key, input, node: h('label', { class: 'gq__field' }, h('span', {}, T.settings[key]), input) };
  });
  const summary = h('p', { class: 'gq__hint', role: 'status', 'aria-atomic': 'true' });
  const why = h('p', { class: 'gq__hint' });
  const rows = GUARDS.map((id) => ({ id, name: h('th', { scope: 'row' }, T.guardNames[id]), reading: h('td', {}), state: h('td', {}) }));
  const table = h('div', { class: 'gq__tablewrap' }, h('table', { class: 'gq__table' }, h('thead', {}, h('tr', {}, ...T.guardsHead.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, ...rows.map((r) => h('tr', { 'data-guard': r.id }, r.name, r.reading, r.state)))));

  body.append(h('p', { class: 'gq__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-field' }, h('span', {}, T.scenarioLabel), h('div', { class: 'lec-seg gq__segwrap', role: 'group', 'aria-label': T.scenarioLabel }, ...scenarioButtons)),
    h('h4', { class: 'gq__h' }, T.settingsTitle), h('div', { class: 'gq__fields' }, ...inputs.map((x) => x.node)));

  const call = (d) => `${d.action}(${pyJson(d.args)})`;
  const observed = (obs) => { const one = obs.replace(/\n/g, ' / '); return one.length > 90 ? T.obsLong(one.slice(0, 60), obs.length) : one; };

  function paint(i) {
    const f = i > 0 ? run.frames[i - 1] : null;
    for (const r of rows) {
      const g = f ? f.guards.find((x) => x.id === r.id) : null;
      r.reading.textContent = g && g.value !== null ? T.reading(g.value, g.limit) : '-';
      r.state.textContent = g ? `${g.state === 'fired' ? `${T.firedMark}: ` : ''}${T.state[g.state]}` : T.state.start;
      r.state.parentElement.className = g ? `gq__g gq__g--${g.state}` : 'gq__g';
    }
  }

  function words(i) {
    if (i === 0) return T.atStart(state.opts.maxSteps);
    const f = run.frames[i - 1];
    const parts = [f.decision.action === 'final' ? T.askedFinal(f.decision.args.text) : T.askedTool(call(f.decision))];
    parts.push(T.prompt(f.prompt, f.sentTotal));
    if (f.must) parts.push(T.extraTurn);
    if (f.decision.action !== 'final') parts.push(f.observation === null ? T.refused : T.returned(observed(f.observation)));
    parts.push(T.clock(f.seconds));
    if (f.stop) parts.push(T.ends(f.stop), T.why[f.stop]);
    return T.caption(i, run.frames.length, parts);
  }

  function rebuild(syncInputs = true) {
    run = runAgent(state.scenario.policy, state.opts);
    scenarioButtons.forEach((b, k) => b.setAttribute('aria-pressed', String(SCENARIOS[k] === state.scenario)));
    if (syncInputs) for (const x of inputs) x.input.value = String(state.opts[x.key]);
    summary.textContent = T.summary(run);
    why.textContent = T.why[run.stop];
    if (stepper) stepper.setCount(run.frames.length + 1, 0);
  }

  rebuild();
  stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: run.frames.length + 1, autoPlayMs: 1800,
    build(stage) { stage.replaceChildren(table); },
    render: (i) => paint(i),
    caption: (i) => words(i)
  });
  body.append(summary, why);

  // the arithmetic of long runs
  const m = { p: 95, n: 10, S: 400, d: 150, budget: 20000 };
  const slide = (label, key, lo, hi, step, show) => {
    const value = h('b', { class: 'gq__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: String(step), value: String(m[key]), 'aria-label': label, onInput: () => { m[key] = whole(input.value, lo, hi, m[key]); math(); } });
    return { show() { value.textContent = show(m[key]); input.setAttribute('aria-valuetext', show(m[key])); }, node: h('label', { class: 'gq__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sl = [slide(T.p, 'p', 80, 99, 1, (v) => (v / 100).toFixed(2)), slide(T.n, 'n', 1, 40, 1, String), slide(T.S, 'S', 100, 2000, 100, fmt), slide(T.d, 'd', 25, 400, 25, fmt), slide(T.budget, 'budget', 5000, 50000, 1000, fmt)];
  const facts = h('div', { class: 'gq__facts' });
  body.append(h('h4', { class: 'gq__h' }, T.mathTitle), h('p', { class: 'gq__hint' }, T.mathToy), h('div', { class: 'gq__sliders' }, ...sl.map((x) => x.node)), facts);
  const fact = (label, value, how) => h('p', { class: 'gq__fact' }, h('span', { class: 'gq__factlabel' }, label), h('b', {}, value), h('small', {}, how));
  function math() {
    sl.forEach((x) => x.show());
    const p = m.p / 100;
    const total = sentTokens(m.S, m.d, m.n);
    const fresh = m.S + m.n * m.d;
    const buys = stepsWithin(m.S, m.d, m.budget);
    facts.replaceChildren(
      fact(T.allRight, runSuccess(p, m.n).toFixed(3), T.allRightHow(p, m.n)),
      fact(T.half, `${halfLife(p)} steps`, T.halfHow(p)),
      fact(T.sent, fmt(total), T.sentHow(m.S, m.d, m.n, fresh, (total / fresh).toFixed(1))),
      fact(T.buys, `${buys} steps`, T.buysHow(buys + 1, sentTokens(m.S, m.d, buys + 1))));
  }
  math();
}
