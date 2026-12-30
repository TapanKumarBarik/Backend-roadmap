import { h, s } from '../dom.js';

export const SHEET = 'ml';

function softmax(logits) {
  const maxL = Math.max(...logits);
  const exps = logits.map((z) => Math.exp(z - maxL));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

/** Interactive LSTM gate retention (10 steps) and scaled vs unscaled 3-token Self-Attention explorer. */
export function mount(body) {
  const state = { ft: 0.90, it: 0.30, ot: 0.80, scaled: true };

  const fVal = h('b');
  const iVal = h('b');
  const oVal = h('b');
  const fInput = h('input', { type: 'range', min: 0.1, max: 1.0, step: 0.05, value: '0.90', 'aria-label': 'Forget gate f_t', onInput: () => { state.ft = +fInput.value; render(); } });
  const iInput = h('input', { type: 'range', min: 0.0, max: 1.0, step: 0.1, value: '0.30', 'aria-label': 'Input gate i_t', onInput: () => { state.it = +iInput.value; render(); } });
  const oInput = h('input', { type: 'range', min: 0.1, max: 1.0, step: 0.1, value: '0.80', 'aria-label': 'Output gate o_t', onInput: () => { state.ot = +oInput.value; render(); } });

  const btnScaled = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.scaled = true; render(); } }, '÷ √d_k (Scaled)');
  const btnUnscaled = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.scaled = false; render(); } }, 'Unscaled');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Forget ', fVal), fInput)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Input ', iVal), iInput)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Output ', oVal), oInput)),
    h('div', { class: 'lec-field' }, h('span', {}, 'Attention'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Attention scaling' }, btnScaled, btnUnscaled))
  );

  const svg = s('svg', { viewBox: '0 0 520 175', class: 'mlfit__svg', role: 'img' });
  const cells = ['10-Step Memory', 'Final h_10', 'Attn Top Weight', 'Softmax Entropy'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    fVal.textContent = `f_t = ${state.ft.toFixed(2)}`;
    iVal.textContent = `i_t = ${state.it.toFixed(2)}`;
    oVal.textContent = `o_t = ${state.ot.toFixed(2)}`;
    btnScaled.setAttribute('aria-pressed', String(state.scaled));
    btnUnscaled.setAttribute('aria-pressed', String(!state.scaled));

    // 10-step LSTM cell state c_t starting from c_0 = 1.0 + input write i_t * 0.5 at step 1
    const cStates = [];
    let c = 1.0 + state.it * 0.5;
    for (let t = 1; t <= 10; t++) {
      c = state.ft * c;
      cStates.push(c);
    }
    const retention = state.ft ** 10;
    const h10 = state.ot * Math.tanh(cStates[9]);

    // 3-token Self-Attention with d_k = 64 (sqrt(d_k) = 8)
    const rawLogits = [12.0, 4.0, -2.0];
    const logits = state.scaled ? rawLogits.map((z) => z / 8) : rawLogits;
    const probs = softmax(logits);
    const entropy = -probs.reduce((acc, p) => acc + (p > 1e-9 ? p * Math.log2(p) : 0), 0);

    cells[0].value.textContent = `${(retention * 100).toFixed(1)}%`;
    cells[1].value.textContent = h10.toFixed(3);
    cells[2].value.textContent = `${(probs[0] * 100).toFixed(1)}%`;
    cells[3].value.textContent = `${entropy.toFixed(2)} bits`;
    status.textContent = `LSTM (f=${state.ft.toFixed(2)}, i=${state.it.toFixed(2)}, o=${state.ot.toFixed(2)}) retains ${(retention * 100).toFixed(1)}% cell memory at step 10; ${state.scaled ? '√d_k-scaled' : 'unscaled'} attention entropy = ${entropy.toFixed(2)} bits.`;

    const nodes = [
      s('text', { x: 18, y: 18, 'font-size': '11', fill: 'currentColor' }, 'LSTM Cell State c_t (t=1..10)'),
      s('text', { x: 295, y: 18, 'font-size': '11', fill: 'currentColor' }, '3-Token Softmax Weights'),
      s('line', { x1: 18, y1: 148, x2: 260, y2: 148, stroke: 'currentColor', 'stroke-opacity': '0.25' })
    ];

    for (let t = 0; t < 10; t++) {
      const hPx = Math.min(112, Math.max(3, (cStates[t] / 1.5) * 112));
      const x = 20 + t * 24;
      nodes.push(s('rect', { x, y: 148 - hPx, width: 18, height: hPx, rx: 2, fill: retention < 0.15 ? '#ef4444' : '#10b981' }));
    }

    const tokLabels = ['Tok 1', 'Tok 2', 'Tok 3'];
    probs.forEach((p, idx) => {
      const y = 42 + idx * 38;
      const wPx = Math.max(3, p * 145);
      nodes.push(
        s('text', { x: 295, y: y + 15, 'font-size': '11', fill: 'currentColor' }, tokLabels[idx]),
        s('rect', { x: 336, y, width: wPx, height: 20, rx: 3, fill: state.scaled ? '#3b82f6' : '#f59e0b' }),
        s('text', { x: 342 + wPx, y: y + 14, 'font-size': '11', fill: 'currentColor' }, `${(p * 100).toFixed(1)}%`)
      );
    });

    svg.replaceChildren(...nodes);
  }

  render();
}
