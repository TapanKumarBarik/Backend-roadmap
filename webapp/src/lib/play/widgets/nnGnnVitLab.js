import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive GNN over-smoothing & ViT patch-token cost explorer. */
export function mount(body) {
  const state = { mode: 'gnn', layers: 4, patch: 16 };

  const btnGnn = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.mode = 'gnn'; render(); } }, 'GNN Over-Smoothing');
  const btnVit = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.mode = 'vit'; render(); } }, 'ViT Patch Tokens');

  const lVal = h('b');
  const pVal = h('b');
  const lInput = h('input', { type: 'range', min: 1, max: 12, step: 1, value: '4', 'aria-label': 'GNN message passing layers', onInput: () => { state.layers = +lInput.value; render(); } });
  const pInput = h('input', { type: 'range', min: 8, max: 32, step: 8, value: '16', 'aria-label': 'ViT patch size', onInput: () => { state.patch = +pInput.value; render(); } });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Explorer'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Explorer mode' }, btnGnn, btnVit)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'GNN Layers ', lVal), lInput)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'ViT Patch ', pVal), pInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 165', class: 'mlfit__svg', role: 'img' });
  const cells = ['Metric A', 'Metric B', 'Cost / Diversity', 'Status'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    btnGnn.setAttribute('aria-pressed', String(state.mode === 'gnn'));
    btnVit.setAttribute('aria-pressed', String(state.mode === 'vit'));
    lVal.textContent = `L = ${state.layers}`;
    pVal.textContent = `${state.patch}×${state.patch}`;

    if (state.mode === 'gnn') {
      const cosSim = 1 - 0.72 * (0.68 ** (state.layers - 1));
      const distinct = Math.max(0.02, 1 - cosSim);
      cells[0].span.textContent = 'Depth L';
      cells[0].value.textContent = String(state.layers);
      cells[1].span.textContent = 'Node Cos Sim';
      cells[1].value.textContent = cosSim.toFixed(3);
      cells[2].span.textContent = 'Feature Diversity';
      cells[2].value.textContent = `${(distinct * 100).toFixed(1)}%`;
      cells[3].span.textContent = 'Regime';
      cells[3].value.textContent = cosSim > 0.90 ? 'Over-Smoothed' : 'Discriminative';
      status.textContent = `At ${state.layers} GCN layers without residual connections, repeated neighborhood averaging pushes node cosine similarity to ${cosSim.toFixed(3)}.`;

      const barW = cosSim * 300;
      svg.replaceChildren(
        s('text', { x: 18, y: 55, 'font-size': '12', fill: 'currentColor' }, 'Node Cosine Sim'),
        s('rect', { x: 145, y: 39, width: barW, height: 22, rx: 4, fill: cosSim > 0.90 ? '#ef4444' : '#3b82f6' }),
        s('text', { x: 153 + barW, y: 55, 'font-size': '11', fill: 'currentColor' }, cosSim.toFixed(3)),
        s('text', { x: 18, y: 110, 'font-size': '12', fill: 'currentColor' }, 'Signal Retained'),
        s('rect', { x: 145, y: 94, width: Math.max(4, distinct * 300), height: 22, rx: 4, fill: '#10b981' })
      );
    } else {
      const gridN = 224 / state.patch;
      const tokens = Math.round(gridN * gridN) + 1;
      const attnOps = tokens * tokens;
      cells[0].span.textContent = 'Patch Grid';
      cells[0].value.textContent = `${gridN.toFixed(0)}×${gridN.toFixed(0)}`;
      cells[1].span.textContent = 'Seq Tokens N';
      cells[1].value.textContent = String(tokens);
      cells[2].span.textContent = 'Attention N²';
      cells[2].value.textContent = `${(attnOps / 1000).toFixed(1)}K`;
      cells[3].span.textContent = 'Granularity';
      cells[3].value.textContent = state.patch === 8 ? 'Dense / Costly' : state.patch === 16 ? 'ViT-B/16 Standard' : 'Fast / Coarse';
      status.textContent = `On a 224×224 image, patch size ${state.patch} produces ${tokens} tokens (+[CLS]) and ${attnOps.toLocaleString()} self-attention pairs per head.`;

      const wT = Math.min(310, (tokens / 800) * 310);
      svg.replaceChildren(
        s('text', { x: 18, y: 55, 'font-size': '12', fill: 'currentColor' }, 'Sequence Tokens'),
        s('rect', { x: 145, y: 39, width: wT, height: 22, rx: 4, fill: '#3b82f6' }),
        s('text', { x: 153 + wT, y: 55, 'font-size': '11', fill: 'currentColor' }, `${tokens} tokens`),
        s('text', { x: 18, y: 110, 'font-size': '12', fill: 'currentColor' }, 'O(N²) Attention'),
        s('rect', { x: 145, y: 94, width: Math.min(310, (attnOps / 620000) * 310), height: 22, rx: 4, fill: '#f59e0b' }),
        s('text', { x: 153 + Math.min(310, (attnOps / 620000) * 310), y: 110, 'font-size': '11', fill: 'currentColor' }, `${(attnOps / 1000).toFixed(1)}K pairs`)
      );
    }
  }

  render();
}
