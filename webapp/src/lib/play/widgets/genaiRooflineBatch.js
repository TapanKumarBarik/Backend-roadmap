import { h } from '../dom.js';
import { PLAY_GENAI_M } from '../../../config/play-genai-m.js';
import { num } from '../format.js';
import { BATCHES, DEVICES, DEVICE_KEYS, MEASURED, MODELS, MODEL_KEYS, aiMatmul, attainable, decodeStep, lastMemoryBatch, layerBreakEven, operations, ridge, sweepIntensity } from '../traces/genaiRoofline.js';

export const SHEET = 'genaim';
const T = PLAY_GENAI_M.roofline;
const ms = (s) => (s * 1e3).toFixed(3);
const gb = (bytes) => (bytes >= 1e10 ? String(Math.round(bytes / 1e9)) : (bytes / 1e9).toFixed(2));
const tf = (x) => (x / 1e12).toFixed(2);

/** Pick a GPU and a model, slide the batch size, and see one decode step as two times: reading the weights and doing the arithmetic. The longer one is the step. */
export function mount(body) {
  const state = { dev: 'h100', model: 'b7', i: 0 };
  const seg = (label, keys, names, key) => h('div', { class: 'lec-field' }, h('span', {}, label), h('div', { class: 'lec-seg gm__segwrap', role: 'group', 'aria-label': label },
    ...keys.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state[key] = k; render(); } }, names[k]))));
  const devField = seg(T.device, DEVICE_KEYS, Object.fromEntries(DEVICE_KEYS.map((k) => [k, T.deviceNames[k]])), 'dev');
  const modelField = seg(T.model, MODEL_KEYS, Object.fromEntries(MODEL_KEYS.map((k) => [k, T.modelNames[k]])), 'model');
  const devButtons = [...devField.querySelectorAll('button')];
  const modelButtons = [...modelField.querySelectorAll('button')];
  const value = h('b', { class: 'gm__mono' });
  const input = h('input', { type: 'range', min: '0', max: String(BATCHES.length - 1), step: '1', value: '0', 'aria-label': T.batch, onInput: () => { state.i = Number(input.value); render(); } });
  const roofs = h('p', { class: 'gm__hint' });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const bars = h('div', { class: 'gm__bars' });
  const facts = h('div', { class: 'gm__rows' });
  const opsBox = h('div', { class: 'gm__scroll' });
  const measuredBox = h('div', { class: 'gm__scroll' });
  const measuredLine = h('p', { class: 'gm__hint', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(
    h('p', { class: 'gm__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, devField, modelField),
    h('label', { class: 'gm__slide' }, h('span', {}, T.batch, ' ', value), input),
    roofs, result, bars, facts,
    h('h4', { class: 'gm__h' }, T.opsTitle), h('p', { class: 'gm__hint' }, T.opsNote), opsBox,
    h('h4', { class: 'gm__h' }, T.measuredTitle), h('p', { class: 'gm__hint' }, T.measuredNote), measuredBox, measuredLine);

  const cell = (text, cls = '') => h('td', { class: cls }, text);
  const head = (cols) => h('thead', {}, h('tr', {}, ...cols.map((c) => h('th', { scope: 'col' }, c))));
  const row = (label, work, val) => h('div', { class: 'gm__row' }, h('span', {}, label, work ? h('small', {}, work) : null), h('b', { class: 'gm__mono' }, val));

  function render() {
    const dev = DEVICES[state.dev];
    const model = MODELS[state.model];
    const B = BATCHES[state.i];
    devButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(DEVICE_KEYS[i] === state.dev)));
    modelButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(MODEL_KEYS[i] === state.model)));
    value.textContent = num(B);
    input.value = String(state.i);
    input.setAttribute('aria-valuetext', `${num(B)} sequences`);
    roofs.textContent = T.roofs(tf(dev.peak), num(Math.round(dev.bw / 1e9)), Math.round(ridge(dev)));

    const s = decodeStep(dev, model, B);
    result.textContent = T.result(num(B), ms(s.step), s.bound, num(Math.round(s.total)), num(Math.round(s.perUser)));
    const longest = Math.max(s.memory, s.compute);
    const bar = (label, t, limits) => h('div', { class: `gm__bar${limits ? ' is-step' : ''}` }, h('span', { class: 'gm__barlabel' }, label, limits ? h('small', {}, T.limits) : null),
      h('span', { class: 'gm__track' }, h('i', { style: `width:${Math.max(0.5, (t / longest) * 100)}%` })), h('b', { class: 'gm__mono' }, `${ms(t)} ms`));
    bars.replaceChildren(bar(T.readWeights(gb(model.bytes)), s.memory, s.bound === 'memory'), bar(T.arithmetic(num(B)), s.compute, s.bound === 'compute'));

    const last = lastMemoryBatch(dev, model);
    const ai = aiMatmul(B, 4096, 4096, 2);
    facts.replaceChildren(
      row(T.factRidge, T.factRidgeNote, `${Math.round(ridge(dev))} FLOP/B`),
      row(T.factLast, T.factLastNote(num(last + 1)), num(last)),
      row(T.factLayer(num(B)), T.factLayerNote(ai >= ridge(dev)), `${ai.toFixed(2)} FLOP/B`),
      row(T.factBreak, T.factBreakNote, num(layerBreakEven(dev))));

    opsBox.replaceChildren(h('table', { class: 'gm__tbl' }, head(T.opsHead), h('tbody', {}, ...operations().map(({ name, ai: x }) => {
      const a = attainable(dev, x);
      return h('tr', {}, cell(name, 'gm__name'), cell(x.toFixed(2), 'gm__mono'), cell(`${tf(a.roof)}T`, 'gm__mono'), cell(`${(a.share * 100).toFixed(1)}%`, 'gm__mono'), cell(T.bound[a.bound]));
    }))));

    const m = MEASURED.find((r) => r.B === B);
    measuredBox.replaceChildren(h('table', { class: 'gm__tbl is-wide' }, head(T.measuredHead), h('tbody', {}, ...MEASURED.map((r) => h('tr', { class: r.B === B ? 'is-chosen' : '' },
      cell(num(r.B), 'gm__mono'), cell(sweepIntensity(r.B).toFixed(2), 'gm__mono'), cell(r.ms.toFixed(3), 'gm__mono'), cell(num(r.total), 'gm__mono'), cell(r.roof.toFixed(2), 'gm__mono'), cell(r.tflops.toFixed(2), 'gm__mono'), cell(r.ratio.toFixed(2), 'gm__mono'), cell(T.bound[r.bound]))))));
    measuredLine.textContent = T.measuredNow(num(B), m.ms.toFixed(3), num(m.total), m.tflops.toFixed(2), m.roof.toFixed(2), m.ratio.toFixed(2), T.bound[m.bound]);
  }
  render();
}
