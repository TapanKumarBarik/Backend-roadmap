import { h, s } from '../dom.js';

export const SHEET = 'ml';

const PRECISIONS = {
  fp32: { label: 'FP32', bytes: 4, rmse: '0.0000', tBase: 18, tSample: 1.6 },
  fp16: { label: 'FP16', bytes: 2, rmse: '0.0002', tBase: 10, tSample: 0.7 },
  int8: { label: 'INT8', bytes: 1, rmse: '0.0038', tBase: 6, tSample: 0.4 }
};

/** Interactive Quantization (FP32/FP16/INT8) and Dynamic Batching throughput vs latency explorer. */
export function mount(body) {
  const state = { prec: 'fp16', batch: 16 };

  const btns = Object.keys(PRECISIONS).map((k) => ({
    k,
    el: h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.prec = k; render(); } }, PRECISIONS[k].label)
  }));

  const bVal = h('b');
  const bInput = h('input', {
    type: 'range',
    min: 1,
    max: 64,
    step: 1,
    value: '16',
    'aria-label': 'Dynamic batch size B',
    onInput: () => { state.batch = +bInput.value; render(); }
  });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Precision'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Weight precision' }, ...btns.map((b) => b.el))),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Batch Size ', bVal), bInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 175', class: 'mlfit__svg', role: 'img' });
  const cells = ['Weight Memory', 'Quant RMSE', 'Request Latency', 'Throughput'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    bVal.textContent = `B = ${state.batch}`;
    for (const b of btns) b.el.setAttribute('aria-pressed', String(b.k === state.prec));

    const p = PRECISIONS[state.prec];
    const memMb = 100 * p.bytes; // 100M params model
    const latencyMs = p.tBase + state.batch * p.tSample;
    const throughput = (state.batch / latencyMs) * 1000;

    cells[0].value.textContent = `${memMb} MB (${(4 / p.bytes).toFixed(0)}× smaller)`;
    cells[1].value.textContent = p.rmse;
    cells[2].value.textContent = `${latencyMs.toFixed(1)} ms`;
    cells[3].value.textContent = `${throughput.toFixed(0)} req/s`;
    status.textContent = `100M model in ${p.label} uses ${memMb} MB (RMSE ${p.rmse}). At batch B=${state.batch}, latency is ${latencyMs.toFixed(1)} ms and throughput reaches ${throughput.toFixed(0)} req/s.`;

    const memW = (memMb / 400) * 165;
    const curvePts = [];
    for (let b = 1; b <= 64; b += 3) {
      const tp = (b / (p.tBase + b * p.tSample)) * 1000;
      const x = 265 + (b / 64) * 230;
      const y = 145 - Math.min(115, (tp / 2100) * 115);
      curvePts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    const curX = 265 + (state.batch / 64) * 230;
    const curY = 145 - Math.min(115, (throughput / 2100) * 115);

    svg.replaceChildren(
      s('text', { x: 18, y: 20, 'font-size': '11', fill: 'currentColor' }, '100M Weight Memory (MB)'),
      s('rect', { x: 18, y: 42, width: 165, height: 22, rx: 4, fill: '#9ca3af' }),
      s('text', { x: 24, y: 57, 'font-size': '11', fill: '#fff' }, 'FP32: 400 MB'),
      s('rect', { x: 18, y: 82, width: memW, height: 22, rx: 4, fill: '#10b981' }),
      s('text', { x: 24, y: 97, 'font-size': '11', 'font-weight': '600', fill: 'currentColor' }, `${p.label}: ${memMb} MB`),
      s('text', { x: 18, y: 132, 'font-size': '11', fill: 'currentColor' }, `Quant RMSE: ${p.rmse}`),
      s('text', { x: 265, y: 20, 'font-size': '11', fill: 'currentColor' }, 'Throughput (req/s) vs Batch B'),
      s('line', { x1: 265, y1: 145, x2: 495, y2: 145, stroke: 'currentColor', 'stroke-opacity': '0.25' }),
      s('polyline', { points: curvePts.join(' '), fill: 'none', stroke: '#3b82f6', 'stroke-width': '2.2' }),
      s('circle', { cx: curX, cy: curY, r: 4.5, fill: '#10b981' })
    );
  }

  render();
}
