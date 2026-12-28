import { h, s } from '../dom.js';

export const SHEET = 'ml';

const FORMATS = {
  fp32: { label: 'FP32', bytes: 4, range: '1e±38', speed: '1.0×', loss: '0.00%' },
  bf16: { label: 'BF16', bytes: 2, range: '1e±38 (8e)', speed: '2.4×', loss: '<0.05%' },
  fp16: { label: 'FP16', bytes: 2, range: '6e-5..65504', speed: '2.4×', loss: 'Needs Scaler' },
  int8: { label: 'INT8', bytes: 1, range: '−128..127', speed: '4.1×', loss: '~0.3%' },
  int4: { label: 'INT4', bytes: 0.5, range: '−8..7', speed: '6.2×', loss: '~1.2%' }
};

/** Interactive precision, VRAM weight footprint, and quantization trade-off explorer. */
export function mount(body) {
  const state = { fmt: 'bf16', paramsM: 120 };

  const pVal = h('b');
  const pInput = h('input', { type: 'range', min: 20, max: 500, step: 20, value: '120', 'aria-label': 'Model parameters in millions', onInput: () => { state.paramsM = +pInput.value; render(); } });
  const btns = Object.keys(FORMATS).map((k) => ({
    k,
    el: h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.fmt = k; render(); } }, FORMATS[k].label)
  }));

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Parameters ', pVal), pInput)),
    h('div', { class: 'lec-field' }, h('span', {}, 'Dtype'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Numeric precision' }, ...btns.map((b) => b.el)))
  );

  const svg = s('svg', { viewBox: '0 0 520 155', class: 'mlfit__svg', role: 'img' });
  const cells = ['Weight VRAM', 'Dynamic Range', 'Throughput Gain', 'Accuracy Delta'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    pVal.textContent = `${state.paramsM}M`;
    for (const b of btns) b.el.setAttribute('aria-pressed', String(b.k === state.fmt));

    const f = FORMATS[state.fmt];
    const fp32Mb = state.paramsM * 4;
    const curMb = state.paramsM * f.bytes;

    cells[0].value.textContent = `${curMb.toFixed(0)} MB`;
    cells[1].value.textContent = f.range;
    cells[2].value.textContent = f.speed;
    cells[3].value.textContent = f.loss;
    status.textContent = `${state.paramsM}M weights in ${f.label} use ${curMb.toFixed(0)} MB (vs ${fp32Mb.toFixed(0)} MB in FP32).`;

    const w32 = Math.min(320, (fp32Mb / 2000) * 320);
    const wC = Math.min(320, Math.max(6, (curMb / 2000) * 320));
    svg.replaceChildren(
      s('text', { x: 18, y: 48, 'font-size': '12', fill: 'currentColor' }, 'FP32 Baseline'),
      s('rect', { x: 135, y: 32, width: w32, height: 22, rx: 4, fill: '#9ca3af' }),
      s('text', { x: 143 + w32, y: 48, 'font-size': '11', fill: 'currentColor' }, `${fp32Mb} MB`),
      s('text', { x: 18, y: 104, 'font-size': '12', fill: 'currentColor' }, `${f.label} Weights`),
      s('rect', { x: 135, y: 88, width: wC, height: 22, rx: 4, fill: '#10b981' }),
      s('text', { x: 143 + wC, y: 104, 'font-size': '11', 'font-weight': '600', fill: 'currentColor' }, `${curMb.toFixed(0)} MB`)
    );
  }

  render();
}
