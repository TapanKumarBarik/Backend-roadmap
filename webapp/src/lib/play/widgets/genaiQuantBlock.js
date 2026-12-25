import { h } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_L } from '../../../config/play-genai-l.js';
import { num } from '../format.js';
import { FORMATS, QK, firstBlock, hex, quantize, restore, wholeMatrix } from '../traces/genaiQuantBlock.js';

export const SHEET = 'genail';
const T = PLAY_GENAI_L.quant;
const minus = (s) => s.replace('-', '−');
const f5 = (x) => minus(`${x < 0 ? '' : '+'}${x.toFixed(5)}`);
const fullNum = (x) => minus(String(x));
const STEPS = T.titles.length;

/** Step through the quantization of one block of 32 weights: the scale, the rounding, the bytes, what comes back; then the size and error of all 512 blocks. */
export function mount(body) {
  const x = firstBlock();
  const state = { format: 'q4_0', step: 0 };
  let q = quantize(state.format, x);

  const formatButtons = FORMATS.map((f) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.format = f; refresh(); } }, T.formats[f]));
  body.append(h('p', { class: 'gl__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.formatLabel), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.formatLabel }, ...formatButtons))));

  const title = h('h4', { class: 'gl__steptitle' });
  const facts = h('div', { class: 'gl__facts' });
  const cells = x.map((_, i) => ({ main: h('b', { class: 'gl__mono' }), sub: h('small', { class: 'gl__mono' }), node: null, i }));
  cells.forEach((c) => { c.node = h('div', { class: 'gl__cell', title: T.cellIndex(c.i) }, h('span', { class: 'gl__idx' }, String(c.i)), c.main, c.sub); });
  const grid = h('div', { class: 'gl__cells', role: 'group', 'aria-label': T.stepLabel }, ...cells.map((c) => c.node));
  const byteNote = h('p', { class: 'gl__hint' }, T.bytesNote);
  const bytes = h('div', { class: 'gl__bytes' });
  const totalsNote = h('p', { class: 'gl__hint' }, T.totalsNote);

  const fact = (label, value) => h('p', { class: 'gl__fact' }, h('span', { class: 'gl__factlabel' }, label), h('b', {}, value));
  const bigIndex = () => x.reduce((best, v, i) => (Math.abs(v) > Math.abs(x[best]) ? i : best), 0);

  const stepper = createStepper(body, {
    label: T.stepLabel, unit: T.unit, count: STEPS,
    build(stage) { stage.replaceChildren(title, facts, grid, byteNote, bytes, totalsNote); },
    render(i) { state.step = i; renderStep(); },
    caption(i) { return captionFor(i); }
  });

  function info() {
    const back = restore(q);
    const errs = x.map((v, i) => Math.abs(v - back[i]));
    const worstAt = errs.indexOf(Math.max(...errs));
    const m = wholeMatrix(state.format);
    const at = bigIndex();
    return { q, back, errs, worstAt, m, at };
  }

  function captionFor(i) {
    const { back, errs, worstAt, m, at } = info();
    const f = state.format;
    const o = {
      amax: q.amax.toFixed(5), signed: f5(q.signed ?? 0), d: fullNum(q.d), scale: fullNum(q.scale), at,
      top: f === 'q8_0' ? Math.abs(q.codes[at]) : q.nibbles[at],
      n: q.bytes.length, bits: ((8 * q.bytes.length) / QK).toFixed(2),
      w0: f5(x[0]), b0: f5(back[0]), worst: errs[worstAt].toFixed(5), worstAt,
      blocks: m.blocks, bytes: num(m.bytes), fp16: num(m.fp16Bytes), rmse: m.rmse.toFixed(5), relative: m.relative.toFixed(4)
    };
    return T.captions[i](f, o);
  }

  function renderStep() {
    const i = state.step;
    const { back, errs, worstAt, m, at } = info();
    const f = state.format;
    title.textContent = `${T.titles[i]}`;
    const showCells = i < 6;
    grid.hidden = !showCells;
    bytes.hidden = i !== 4;
    byteNote.hidden = i !== 4;
    cells.forEach((c) => {
      const isTop = i >= 1 && i <= 3 && c.i === at;
      c.node.classList.toggle('is-top', isTop);
      c.node.classList.toggle('is-worst', i === 5 && c.i === worstAt);
      if (i < 3) { c.main.textContent = f5(x[c.i]); c.sub.textContent = ''; }
      else if (i === 3 || i === 4) { c.main.textContent = String(f === 'q8_0' ? q.codes[c.i] : q.nibbles[c.i]).replace('-', '−'); c.sub.textContent = f === 'q8_0' ? '' : `(${String(q.codes[c.i]).replace('-', '−')})`; }
      else { c.main.textContent = f5(back[c.i]); c.sub.textContent = `± ${errs[c.i].toFixed(5)}`; }
    });
    const out = [];
    if (i === 1) {
      out.push(f === 'q8_0' ? fact(T.scaleFacts.largest, q.amax.toFixed(5)) : fact(T.scaleFacts.signedLargest, f5(q.signed)), fact(T.scaleFacts.exact, fullNum(q.d)));
    } else if (i === 2) {
      out.push(fact(T.scaleFacts.exact, fullNum(q.d)), fact(T.scaleFacts.stored, fullNum(q.scale)), fact(T.scaleFacts.bits, `0x${(q.bytes[1] * 256 + q.bytes[0]).toString(16).padStart(4, '0')}`));
    } else if (i === 6) {
      out.push(fact(T.totalsLabels.bytes, `${num(m.bytes)} (${m.bytesPerBlock} a block)`), fact(T.totalsLabels.bits, m.bits.toFixed(2)), fact(T.totalsLabels.rmse, m.rmse.toFixed(5)), fact(T.totalsLabels.relative, m.relative.toFixed(4)));
    }
    facts.replaceChildren(...out);
    facts.hidden = !out.length;
    totalsNote.hidden = i !== 6;
    bytes.replaceChildren(...q.bytes.map((b, k) => h('span', { class: `gl__byte${k < 2 ? ' is-scale' : ''}`, title: T.byteLabel(k, hex([b])) }, hex([b]))));
  }

  function refresh() {
    q = quantize(state.format, x);
    formatButtons.forEach((b, k) => b.setAttribute('aria-pressed', String(FORMATS[k] === state.format)));
    stepper.go(state.step);
  }
  refresh();
}
