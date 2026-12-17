import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { crossEntropy, gradient, naiveSoftmax, ovrScores, overflowShift, stableSoftmax } from '../ml/m3Softmax.js';

export const SHEET = 'ml';
const T = PLAY_ML.m3softmax;

const W = 520;
const H = 250;
const X0 = 118;
const X1 = 410;
const f4 = (x) => (Number.isNaN(x) ? 'NaN' : x.toFixed(4));

/** Three logits, an optional shift of all of them and the true class: the softmax probabilities (stable and naive), the one-vs-rest scores read from the same numbers, the loss and its gradient p - y. */
export function mount(body) {
  const state = { z: T.presets[0].z.slice(), c: 0, truth: 2 };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const presetField = h('div', { class: 'lec-field' }, h('span', {}, T.preset), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.preset }, ...T.presets.map((p) => button(p.name, () => { state.z = p.z.slice(); state.c = 0; render(); }))));
  const truthButtons = T.classes.map((name, k) => ({ k, node: button(name, () => { state.truth = k; render(); }) }));
  const truthField = h('div', { class: 'lec-field' }, h('span', {}, T.truth), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.truth }, ...truthButtons.map((b) => b.node)));
  const sliders = T.classes.map((name, k) => {
    const value = h('b');
    const input = h('input', { type: 'range', min: -12, max: 12, step: 0.001, value: state.z[k], 'aria-label': T.logit(name), onInput: () => { state.z[k] = +input.value; render(); } });
    return { k, value, input, node: h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, T.logit(name), ' ', value), input)) };
  });
  const shiftValue = h('b');
  const shiftInput = h('input', { type: 'range', min: 0, max: 1000, step: 10, value: 0, 'aria-label': T.shift, onInput: () => { state.c = +shiftInput.value; render(); } });
  const shiftNode = h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, T.shift, ' ', shiftValue), shiftInput));

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlsm__svg', role: 'img' });
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 mlsm__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(h('div', { class: 'lec-controls' }, presetField, truthField), ...sliders.map((x) => x.node), shiftNode, h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend), grid, status);

  const text = (cls, x, y, content, anchor = 'start') => s('text', { class: cls, x, y, 'text-anchor': anchor }, content);

  function render() {
    const shifted = state.z.map((v) => v + state.c);
    const soft = stableSoftmax(shifted);
    const ovr = ovrScores(shifted);
    const naive = naiveSoftmax(shifted);
    const nan = naive.filter(Number.isNaN).length;
    const grad = gradient(shifted, state.truth);
    const loss = crossEntropy(shifted, state.truth);
    sliders.forEach((x) => { x.value.textContent = String(+state.z[x.k].toFixed(3)); x.input.value = state.z[x.k]; });
    shiftValue.textContent = String(state.c);
    shiftInput.value = String(state.c);
    shiftInput.setAttribute('aria-valuetext', `c = ${state.c}`);
    truthButtons.forEach((b) => b.node.setAttribute('aria-pressed', String(state.truth === b.k)));

    svg.setAttribute('aria-label', T.summarySvg(soft.map(f4), ovr.map(f4)));
    svg.replaceChildren();
    const px = (v) => X0 + v * (X1 - X0);
    svg.append(s('line', { class: 'mlsm__axis', x1: X0, x2: X0, y1: 4, y2: H - 36 }), s('line', { class: 'mlsm__one', x1: px(1), x2: px(1), y1: 4, y2: H - 36 }), text('mlsm__tick', px(1), H - 28, '1', 'middle'));
    T.classes.forEach((name, k) => {
      const y = 10 + k * 72;
      svg.append(text(`mlsm__name${state.truth === k ? ' mlsm__name--true' : ''}`, X0 - 10, y + 34, name, 'end'));
      svg.append(s('rect', { class: 'mlsm__bar mlsm__bar--soft', x: X0, y, width: Math.max(1, soft[k] * (X1 - X0)), height: 24 }), text('mlsm__num', px(soft[k]) + 6, y + 17, f4(soft[k])));
      svg.append(s('rect', { class: 'mlsm__bar mlsm__bar--ovr', x: X0, y: y + 28, width: Math.max(1, ovr[k] * (X1 - X0)), height: 24 }), text('mlsm__num', px(ovr[k]) + 6, y + 45, f4(ovr[k])));
    });
    svg.append(s('rect', { class: 'mlsm__bar mlsm__bar--soft mlsm__key', x: X0, y: H - 24, width: 10, height: 10 }), text('mlsm__tick', X0 + 14, H - 15, T.softLabel));
    svg.append(s('rect', { class: 'mlsm__bar mlsm__bar--ovr mlsm__key', x: X0 + 110, y: H - 24, width: 10, height: 10 }), text('mlsm__tick', X0 + 124, H - 15, T.ovrLabel));

    const sumOvr = ovr.reduce((a, b) => a + b, 0);
    const vals = [f4(soft.reduce((a, b) => a + b, 0)), f4(sumOvr), f4(loss), grad.map((g) => g.toFixed(3)).join(', '), nan === 0 ? T.naiveOk : T.naiveBad(nan, state.z.length)];
    cells.forEach((c, i) => { c.value.textContent = vals[i]; });
    status.textContent = T.status({ edge: overflowShift(state.z).toFixed(1), c: state.c, nan, k: state.z.length, sumOvr: f4(sumOvr), best: T.classes[soft.indexOf(Math.max(...soft))], truth: T.classes[state.truth] });
  }

  render();
}
