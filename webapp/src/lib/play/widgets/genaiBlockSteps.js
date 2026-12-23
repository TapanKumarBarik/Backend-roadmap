import { h } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { num } from '../format.js';
import { SIZES, TOKENS, blockFrames, blockParams } from '../traces/genaiBlock.js';

export const SHEET = 'genai';
const T = PLAY_GENAI.block;
const KEYS = ['tokens', 'embed', 'position', 'attention', 'norm1', 'ffn', 'norm2'];
const f2 = (x) => (Math.abs(x) < 0.005 ? '0.00' : x.toFixed(2)).replace('-0.00', '0.00');
const f3 = (x) => x.toFixed(3);

/** A matrix as a table whose cells are tinted by their value (blue for positive, orange for negative), so the shapes and the changes from step to step can be seen. */
/** @param {number[][]} rows @param {{ rowLabels?: string[], small?: boolean, scale?: number, digits?: (x: number) => string }} [options] */
function matrixTable(rows, { rowLabels, small = false, scale = 2.5, digits = f2 } = {}) {
  const table = h('table', { class: `gn__m${small ? ' gn__m--small' : ''}` },
    h('tbody', {}, ...rows.map((row, i) => h('tr', {}, rowLabels ? h('th', { scope: 'row' }, rowLabels[i]) : null,
      ...row.map((x) => h('td', { class: `gn__cell ${x < 0 ? 'neg' : 'pos'}`, style: `--a:${Math.min(1, Math.abs(x) / scale).toFixed(2)}` }, digits(x)))))));
  return h('div', { class: 'gn__mwrap' }, table);
}
const block = (title, node) => h('figure', { class: 'gn__fig' }, h('figcaption', {}, title), node);

/** Steps through one transformer block with real arithmetic on random weights, and counts the parameters of any block size. */
export function mount(body) {
  const state = { causal: true, d: 8, heads: 2, ff: 32, index: 0 };
  let frames = blockFrames({ causal: true });

  const maskButtons = T.maskOptions.map((label, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.causal = i === 0; frames = blockFrames({ causal: state.causal }); mask.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j))); stepper.setCount(frames.length, state.index); } }, label));
  const mask = maskButtons;
  maskButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === 0)));
  const title = h('h4', { class: 'gn__steptitle' });
  const chain = h('p', { class: 'gn__chain gn__mono' });
  const how = h('p', { class: 'gn__hint' });
  const view = h('div', { class: 'gn__view' });

  body.append(h('p', { class: 'gn__toy' }, h('b', {}, 'Toy. '), T.toy), h('p', { class: 'gn__hint' }, T.layout),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.mask), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.mask }, ...maskButtons))));

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: frames.length,
    build(stage) { stage.replaceChildren(title, chain, how, view); },
    render(i) {
      state.index = i;
      const f = frames[i];
      const step = T.steps[KEYS[i]];
      title.textContent = `${i}. ${step.title}`;
      chain.textContent = `${step.chain}  ·  ${step.shape}`;
      how.textContent = step.how;
      const nodes = [];
      if (f.key === 'tokens') {
        nodes.push(h('ul', { class: 'gn__ids' }, ...TOKENS.map((t, j) => h('li', {}, h('b', {}, t), h('span', { class: 'gn__mono' }, String(f.ids[j]))))));
      } else if (f.key === 'embed') {
        nodes.push(block(T.matrixLabel('x', '(4, 8)'), matrixTable(f.tensors[0].rows, { rowLabels: TOKENS })));
      } else if (f.key === 'position') {
        nodes.push(block(T.matrixLabel('position', '(4, 8)'), matrixTable(f.positions, { rowLabels: TOKENS })), block(T.matrixLabel('x + position', '(4, 8)'), matrixTable(f.tensors[0].rows, { rowLabels: TOKENS })));
      } else if (f.key === 'attention') {
        f.heads.forEach((head, hd) => nodes.push(block(`${T.headLabel(hd + 1)}: weights (4, 4)`, matrixTable(head.weights, { rowLabels: TOKENS, scale: 1, digits: f2 }))));
        nodes.push(block(T.matrixLabel('attention output', '(4, 8)'), matrixTable(f.tensors[0].rows, { rowLabels: TOKENS })));
      } else if (f.key === 'ffn') {
        nodes.push(block(T.hidden, matrixTable(f.activated, { rowLabels: TOKENS, small: true, digits: (x) => f2(x).replace(/^(-?)0\./, '$1.') })), block(T.matrixLabel('feed-forward output', '(4, 8)'), matrixTable(f.tensors[0].rows, { rowLabels: TOKENS })));
      } else {
        nodes.push(block(T.matrixLabel(f.tensors[0].name, '(4, 8)'), matrixTable(f.tensors[0].rows, { rowLabels: TOKENS })));
      }
      view.replaceChildren(...nodes);
    },
    caption(i) {
      const f = frames[i];
      const k = KEYS[i];
      if (k === 'tokens') return T.captions.tokens(TOKENS);
      if (k === 'embed') return T.captions.embed(f.tensors[0].rows[0].map(f2).join(', '));
      if (k === 'position') return T.captions.position();
      if (k === 'attention') return T.captions.attention(1, frames[3].heads[0].weights[3].map(f2).join(', '), state.causal);
      if (k === 'norm1' || k === 'norm2') {
        const row = f.tensors[0].rows[1];
        const mean = row.reduce((a, b) => a + b, 0) / row.length;
        const sd = Math.sqrt(row.reduce((a, b) => a + (b - mean) ** 2, 0) / row.length);
        return k === 'norm1' ? T.captions.norm1(f3(Math.abs(mean) < 5e-4 ? 0 : mean), f3(sd)) : T.captions.norm2();
      }
      return T.captions.ffn();
    }
  });

  // ---- parameter count ----
  const field = (name, key, min, max) => {
    const input = h('input', { type: 'number', class: 'lec-input gn__num', min, max, value: String(state[key]), inputmode: 'numeric', 'aria-label': name,
      onInput: () => { const v = Math.round(Number(input.value)); if (Number.isFinite(v) && v >= min && v <= max) { state[key] = v; countRender(); } } });
    return { input, node: h('label', { class: 'lec-field' }, h('span', {}, name), input) };
  };
  const fd = field(T.d, 'd', 2, 20000);
  const fh = field(T.heads, 'heads', 1, 512);
  const ff = field(T.ff, 'ff', 1, 100000);
  const sizeButtons = SIZES.map((sz) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.d = sz.d; state.heads = sz.heads; state.ff = sz.ff; fd.input.value = String(sz.d); fh.input.value = String(sz.heads); ff.input.value = String(sz.ff); countRender(); } }, T.sizes[sz.id]));
  const lines = h('div', { class: 'gn__params', role: 'table' });
  const sizeNote = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.append(h('h4', { class: 'gn__h' }, T.paramsTitle),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.size), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.paramsTitle }, ...sizeButtons)), fd.node, fh.node, ff.node),
    h('p', { class: 'gn__formula gn__mono' }, T.formula), lines, sizeNote, h('p', { class: 'gn__hint' }, T.paramsNote));

  function countRender() {
    const { d, heads, ff: f } = state;
    const p = blockParams(d, f, heads);
    sizeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(SIZES[i].d === d && SIZES[i].heads === heads && SIZES[i].ff === f)));
    const row = (name, work, value, total = false) => h('div', { class: `gn__prow${total ? ' is-total' : ''}`, role: 'row' }, h('span', {}, name), h('span', { class: 'gn__mono gn__work' }, work), h('b', { class: 'gn__mono' }, num(value)));
    lines.replaceChildren(
      row(T.rows.attention, `4 × ${num(d)}² + 4 × ${num(d)}`, p.attention),
      row(T.rows.feedForward, `2 × ${num(d)} × ${num(f)} + ${num(f)} + ${num(d)}`, p.feedForward),
      row(T.rows.norms, `4 × ${num(d)}`, p.norms),
      row(T.rows.total, '', p.total, true));
    const size = SIZES.find((sz) => sz.d === d && sz.heads === heads && sz.ff === f && sz.layers);
    sizeNote.textContent = !p.valid ? T.badHeads(d, heads)
      : size ? `${T.headSize(d, heads, p.headSize)} ${T.models(num(size.layers * p.total), num(size.layers * p.total + 50257 * d + 1024 * d + 2 * d), size.layers)}`
        : T.headSize(d, heads, p.headSize);
  }
  countRender();
  return () => stepper.stop();
}
