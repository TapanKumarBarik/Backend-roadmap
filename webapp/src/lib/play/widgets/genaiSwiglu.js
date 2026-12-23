import { h } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_F } from '../../../config/play-genai-f.js';
import { num } from '../format.js';
import { LESSON_X, MODELS, W_DOWN, hiddenMemory, modelCounts, swiglu, twoThirdsWidth } from '../traces/genaiSwiglu.js';

export const SHEET = 'genaif';
const T = PLAY_GENAI_F.swiglu;
const f4 = (x) => { const s = Number(x.toFixed(4)); return String(Object.is(s, -0) ? 0 : s); };
const list = (v) => v.map(f4).join(', ');
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const OTHER_X = [2, 0.5];

/** Step a token through a gated feed-forward network (gate with SiLU, up, product, down), swap the gate and up matrices to see the silent bug, and count the weights of real models. */
export function mount(body) {
  const state = { x: LESSON_X.slice(), swap: false, step: 0, model: 'llama8b', dff: MODELS.llama8b.dff, gated: true };

  const inputs = [0, 1].map((i) => h('input', { type: 'number', step: '0.5', min: '-9', max: '9', class: 'lec-input gf__num', value: String(state.x[i]), 'aria-label': T.xLabel(i),
    onInput: () => { const v = Number(inputs[i].value); if (Number.isFinite(v)) { state.x[i] = Math.max(-9, Math.min(9, v)); refresh(); } } }));
  const presetButtons = /** @type {Array<[string, number[]]>} */ ([[T.presetLesson, LESSON_X], [T.presetOther, OTHER_X]]).map(([label, x]) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.x = x.slice(); inputs.forEach((n, i) => { n.value = String(state.x[i]); }); refresh(); } }, label));
  const swap = h('input', { type: 'checkbox', onChange: () => { state.swap = swap.checked; refresh(); } });
  const swapNote = h('p', { class: 'gf__hint' });
  const rowsBox = h('div', { class: 'gf__flow', role: 'list' });
  const matrixBox = h('div', { class: 'gf__matrixbox' });
  const outNote = h('p', { class: 'gf__hint' });

  body.append(
    h('p', { class: 'gf__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.x), h('div', { class: 'gf__inline' }, ...inputs)),
      h('div', { class: 'lec-field' }, h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.x }, ...presetButtons))),
    h('label', { class: 'gf__check' }, swap, ' ', T.swap), swapNote);

  const stepper = createStepper(body, {
    label: T.label2, unit: T.unit, count: T.steps.length,
    build(stage) { stage.replaceChildren(h('h4', { class: 'gf__steptitle' }), rowsBox, matrixBox); },
    render(i, stage) { state.step = i; draw(stage); },
    caption(i) { return caption(i); }
  });

  const modelButtons = Object.keys(MODELS).map((key) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { const m = MODELS[key]; Object.assign(state, { model: key, dff: m.dff, gated: m.gated }); refresh(); } }, T.models[key]));
  const dffInput = h('input', { type: 'range', step: '256', 'aria-label': T.dff, onInput: () => { state.dff = Number(dffInput.value); refresh(); } });
  const dffValue = h('b', { class: 'gf__mono' });
  const gatedBox = h('input', { type: 'checkbox', onChange: () => { state.gated = gatedBox.checked; refresh(); } });
  const countRows = h('div', { class: 'gf__params', role: 'table', 'aria-label': T.countsTitle });
  const countNote = h('p', { class: 'gf__hint', role: 'status', 'aria-atomic': 'true' });
  const ruleNote = h('p', { class: 'gf__hint' });
  const memNote = h('p', { class: 'gf__hint' });
  body.append(
    h('h4', { class: 'gf__h' }, T.countsTitle),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.countsTitle }, ...modelButtons))),
    h('div', { class: 'gf__sliders' }, h('label', { class: 'gf__slide' }, h('span', {}, T.dff, ' ', dffValue), dffInput), h('label', { class: 'gf__check' }, gatedBox, ' ', T.gated)),
    countRows, countNote, ruleNote, h('h4', { class: 'gf__h' }, T.memoryTitle), memNote);

  function result() { return swiglu(state.x, state.swap); }

  function caption(i) {
    const r = result();
    const c = T.captions;
    return [c[0](list(r.x)), c[1](list(r.gate)), c[2](list(r.gate), list(r.activated)), c[3](list(r.up)), c[4](list(r.activated), list(r.up), list(r.hidden)), c[5](list(r.hidden), list(r.out))][i];
  }

  function matrixTable(name, m) {
    return h('figure', { class: 'gf__mat' }, h('figcaption', {}, name),
      h('table', { class: 'gf__m' }, h('tbody', {}, ...m.map((row) => h('tr', {}, ...row.map((v) => h('td', {}, String(v))))))));
  }

  function draw(stage) {
    const i = state.step;
    const r = result();
    stage.querySelector('.gf__steptitle').textContent = `${T.unit} ${i}: ${T.steps[i]}`;
    const values = [r.x, r.gate, r.activated, r.up, r.hidden, r.out];
    const names = [T.flows[0], T.flows[1], T.flows[2], T.flows[3], T.flows[4], T.flows[5]];
    // each row appears with the step that makes it: x at 0, the gate at 1, SiLU at 2, up at 3, hidden at 4, output at 5
    rowsBox.replaceChildren(...values.map((v, k) => h('div', { class: `gf__frow${k === i ? ' is-now' : ''}${k > i ? ' is-later' : ''}`, role: 'listitem' },
      h('span', { class: 'gf__fname gf__mono' }, names[k]),
      h('span', { class: 'gf__vec' }, ...(k > i ? [h('i', { class: 'gf__chipv', 'aria-hidden': 'true' }, '·')] : v.map((t) => h('i', { class: 'gf__chipv gf__mono' }, f4(t))))))));
    const used = [null, [state.swap ? `${T.upName} (${T.swapUsed})` : T.gateName, r.gateMatrix], null, [state.swap ? `${T.gateName} (${T.swapUsed})` : T.upName, r.upMatrix], null, [T.downName, W_DOWN]][i];
    matrixBox.replaceChildren(...(used ? [matrixTable(used[0], used[1])] : []));
    const good = swiglu(state.x, false).out;
    const bad = swiglu(state.x, true).out;
    outNote.textContent = i === 5 ? T.outputNote(list(r.out), list(good), state.swap) : '';
    if (i === 5) matrixBox.append(h('div', { class: 'gf__compare' },
      h('p', { class: `gf__cmp${state.swap ? '' : ' is-chosen'}` }, h('b', {}, T.rightLabel), h('code', {}, `(${list(good)})`)),
      h('p', { class: `gf__cmp${state.swap ? ' is-chosen' : ''}` }, h('b', {}, T.wrongLabel), h('code', {}, `(${list(bad)})`)), outNote));
  }

  function refresh() {
    swapNote.textContent = state.swap ? T.swapOn : T.swapOff;
    presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String([LESSON_X, OTHER_X][i].every((v, k) => v === state.x[k]))));
    stepper.setCount(T.steps.length, state.step);
    drawAll();
  }

  function drawAll() {
    Object.keys(MODELS).forEach((key, i) => modelButtons[i].setAttribute('aria-pressed', String(key === state.model)));
    const m = MODELS[state.model];
    dffInput.min = String(m.dffRange[0]);
    dffInput.max = String(m.dffRange[1]);
    dffInput.value = String(state.dff);
    dffInput.setAttribute('aria-valuetext', num(state.dff));
    dffValue.textContent = num(state.dff);
    gatedBox.checked = state.gated;
    const c = modelCounts(m, { dff: state.dff, gated: state.gated });
    const row = (key, work, value, extra = '') => h('div', { class: `gf__prow${extra}`, role: 'row' }, h('span', { role: 'cell' }, T.rows[key]), h('span', { class: 'gf__work gf__mono', role: 'cell' }, work), h('b', { class: 'gf__mono', role: 'cell' }, value));
    countRows.replaceChildren(
      row('matrix', T.work.matrix(num(m.d), num(state.dff)), num(c.matrix)),
      row('ffn', T.work.ffn(c.matrices, m.bias && !state.gated), num(c.ffn)),
      row('attention', T.work.attention, num(c.attention)),
      row('total', T.work.total(m.layers), num(c.total), ' is-total'),
      row('share', T.work.share(m.layers, pct(c.ffnShare)), pct(c.ffnShare)));
    const atLesson = state.dff === m.dff && state.gated === m.gated;
    countNote.textContent = atLesson ? T.atLesson(m.name, pct(c.ffnShare)) : T.changed(m.name);
    ruleNote.textContent = state.model === 'gpt2'
      ? T.rule(m.d, num(3072), num(twoThirdsWidth(3072)), true)
      : T.ruleLlama(m.d, num(m.dff), (Math.round(((2 * 4 * m.d) / 3) * 10) / 10).toFixed(1));
    const mem = hiddenMemory(state.dff);
    memNote.textContent = T.memory(num(state.dff), mem.one.toFixed(2), mem.pair.toFixed(2), mem.chunked.toFixed(2));
  }
  refresh();
}
