import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive Vanilla RNN vs LSTM gradient survival explorer across sequence length T. */
export function mount(body) {
  const state = { len: 25, w: 0.85, forget: 0.94 };

  const tVal = h('b');
  const wVal = h('b');
  const fVal = h('b');
  const tInput = h('input', { type: 'range', min: 5, max: 60, step: 5, value: '25', 'aria-label': 'Sequence length T', onInput: () => { state.len = +tInput.value; render(); } });
  const wInput = h('input', { type: 'range', min: 0.60, max: 1.15, step: 0.05, value: '0.85', 'aria-label': 'RNN recurrent weight w', onInput: () => { state.w = +wInput.value; render(); } });
  const fInput = h('input', { type: 'range', min: 0.50, max: 0.99, step: 0.01, value: '0.94', 'aria-label': 'LSTM forget gate f', onInput: () => { state.forget = +fInput.value; render(); } });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Length ', tVal), tInput)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'RNN |w| ', wVal), wInput)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'LSTM f_t ', fVal), fInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 165', class: 'mlfit__svg', role: 'img' });
  const cells = ['Seq Length T', 'RNN ∂h_T/∂h_1', 'LSTM ∂c_T/∂c_1', 'Long-Range Signal'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    tVal.textContent = `T = ${state.len}`;
    wVal.textContent = state.w.toFixed(2);
    fVal.textContent = state.forget.toFixed(2);

    const rnnGrad = state.w ** state.len;
    const lstmGrad = state.forget ** state.len;

    cells[0].value.textContent = String(state.len);
    cells[1].value.textContent = rnnGrad > 100 ? '>100 (Explodes)' : rnnGrad < 0.001 ? '<0.001 (Vanishes)' : rnnGrad.toFixed(3);
    cells[2].value.textContent = lstmGrad.toFixed(3);
    cells[3].value.textContent = lstmGrad > 0.1 ? 'Preserved (LSTM)' : 'Attenuated';
    status.textContent = `Over ${state.len} steps: Vanilla RNN multiplies by w^T (${rnnGrad.toExponential(2)}), whereas LSTM's additive cell highway carries f_t^T (${lstmGrad.toFixed(3)}).`;

    const barW = (g) => Math.min(310, Math.max(4, Math.min(1.5, g) * 200));
    svg.replaceChildren(
      s('text', { x: 18, y: 52, 'font-size': '12', fill: 'currentColor' }, 'Vanilla RNN'),
      s('rect', { x: 120, y: 36, width: barW(rnnGrad), height: 22, rx: 4, fill: rnnGrad > 2 ? '#f59e0b' : rnnGrad < 0.05 ? '#ef4444' : '#3b82f6' }),
      s('text', { x: 128 + barW(rnnGrad), y: 52, 'font-size': '11', fill: 'currentColor' }, rnnGrad < 0.001 ? '<0.001' : rnnGrad.toFixed(3)),
      s('text', { x: 18, y: 108, 'font-size': '12', fill: 'currentColor' }, 'LSTM Cell Gate'),
      s('rect', { x: 120, y: 92, width: barW(lstmGrad), height: 22, rx: 4, fill: '#10b981' }),
      s('text', { x: 128 + barW(lstmGrad), y: 108, 'font-size': '11', fill: 'currentColor' }, lstmGrad.toFixed(3))
    );
  }

  render();
}
