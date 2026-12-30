import { h, s } from '../dom.js';

export const SHEET = 'ml';

const EDGES = [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 4]];
const ADJ = [[0, 1, 2], [0, 1, 2, 3], [0, 1, 2, 4], [1, 3, 4], [2, 3, 4]];
const INIT_FEATS = [1.0, 0.2, 0.8, 0.0, 0.5];
const POS = [
  [52, 50],
  [125, 42],
  [92, 118],
  [195, 50],
  [175, 126]
];

function propagateGnn(hops) {
  let feats = [...INIT_FEATS];
  for (let k = 0; k < hops; k++) {
    feats = feats.map((_, i) => {
      const nbrs = ADJ[i];
      return nbrs.reduce((sum, j) => sum + feats[j], 0) / nbrs.length;
    });
  }
  const mean = feats.reduce((a, b) => a + b, 0) / feats.length;
  const std = Math.sqrt(feats.reduce((a, b) => a + (b - mean) ** 2, 0) / feats.length);
  return { feats, std };
}

/** Interactive 5-node GNN message-passing (1-3 hops) & ViT patch-token scaling explorer. */
export function mount(body) {
  const state = { hops: 1, img: 224, patch: 16 };

  const hopBtns = [1, 2, 3].map((k) => ({
    k,
    el: h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.hops = k; render(); } }, `${k} Hop${k > 1 ? 's' : ''}`)
  }));

  const img224 = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.img = 224; render(); } }, '224×224');
  const img384 = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.img = 384; render(); } }, '384×384');
  const p16 = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.patch = 16; render(); } }, 'P=16');
  const p32 = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.patch = 32; render(); } }, 'P=32');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'GNN Hops'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'GNN message passing hops' }, ...hopBtns.map((b) => b.el))),
    h('div', { class: 'lec-field' }, h('span', {}, 'ViT Image'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'ViT image resolution' }, img224, img384)),
    h('div', { class: 'lec-field' }, h('span', {}, 'Patch Size'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'ViT patch size' }, p16, p32))
  );

  const svg = s('svg', { viewBox: '0 0 520 175', class: 'mlfit__svg', role: 'img' });
  const cells = ['GNN Hops', 'Node Feature Std', 'ViT Tokens N', 'Attention O(N²)'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    for (const b of hopBtns) b.el.setAttribute('aria-pressed', String(b.k === state.hops));
    img224.setAttribute('aria-pressed', String(state.img === 224));
    img384.setAttribute('aria-pressed', String(state.img === 384));
    p16.setAttribute('aria-pressed', String(state.patch === 16));
    p32.setAttribute('aria-pressed', String(state.patch === 32));

    const { feats, std } = propagateGnn(state.hops);
    const gridN = state.img / state.patch;
    const tokens = gridN * gridN + 1;
    const attnPairs = tokens * tokens;

    cells[0].value.textContent = `${state.hops} hop${state.hops > 1 ? 's' : ''}`;
    cells[1].value.textContent = std.toFixed(3);
    cells[2].value.textContent = `${tokens} (${gridN}×${gridN}+1)`;
    cells[3].value.textContent = `${(attnPairs / 1000).toFixed(1)}K`;
    status.textContent = `GNN after ${state.hops} hop(s): 5-node feature std drops to ${std.toFixed(3)} (over-smoothing). ViT ${state.img}×${state.img} with P=${state.patch} yields N=${tokens} tokens (${attnPairs.toLocaleString()} O(N²) pairs).`;

    const nodes = [
      s('text', { x: 18, y: 18, 'font-size': '11', fill: 'currentColor' }, `5-Node GNN (${state.hops}-Hop Mean Agg)`),
      s('text', { x: 270, y: 18, 'font-size': '11', fill: 'currentColor' }, `ViT ${state.img}px / P=${state.patch} (${gridN}×${gridN} grid)`)
    ];

    for (const [u, v] of EDGES) {
      nodes.push(s('line', { x1: POS[u][0], y1: POS[u][1], x2: POS[v][0], y2: POS[v][1], stroke: 'currentColor', 'stroke-opacity': '0.3', 'stroke-width': '1.6' }));
    }

    feats.forEach((val, idx) => {
      const [cx, cy] = POS[idx];
      const fill = val > 0.65 ? '#10b981' : val < 0.35 ? '#3b82f6' : '#f59e0b';
      nodes.push(
        s('circle', { cx, cy, r: 16, fill, 'fill-opacity': '0.25', stroke: fill, 'stroke-width': '1.8' }),
        s('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', 'font-size': '11', 'font-weight': '600', fill: 'currentColor' }, val.toFixed(2))
      );
    });

    const wT = Math.min(200, (tokens / 580) * 200);
    const wA = Math.min(200, (attnPairs / 335000) * 200);
    nodes.push(
      s('text', { x: 270, y: 55, 'font-size': '11', fill: 'currentColor' }, 'Tokens N'),
      s('rect', { x: 270, y: 62, width: Math.max(8, wT), height: 20, rx: 3, fill: '#3b82f6' }),
      s('text', { x: 278 + Math.max(8, wT), y: 76, 'font-size': '11', fill: 'currentColor' }, String(tokens)),
      s('text', { x: 270, y: 112, 'font-size': '11', fill: 'currentColor' }, 'Attention O(N²)'),
      s('rect', { x: 270, y: 119, width: Math.max(8, wA), height: 20, rx: 3, fill: '#f59e0b' }),
      s('text', { x: 278 + Math.max(8, wA), y: 133, 'font-size': '11', fill: 'currentColor' }, `${(attnPairs / 1000).toFixed(1)}K`)
    );

    svg.replaceChildren(...nodes);
  }

  render();
}
