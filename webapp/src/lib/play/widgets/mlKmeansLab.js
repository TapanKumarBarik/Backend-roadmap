import { h, s } from '../dom.js';

export const SHEET = 'ml';

const POINTS = [
  { x: 1.5, y: 2.0 }, { x: 2.0, y: 1.4 }, { x: 2.4, y: 2.6 }, { x: 1.8, y: 2.9 },
  { x: 5.5, y: 6.2 }, { x: 6.0, y: 5.8 }, { x: 6.4, y: 6.7 }, { x: 5.8, y: 7.1 },
  { x: 8.2, y: 2.1 }, { x: 8.8, y: 1.7 }, { x: 9.1, y: 2.8 }, { x: 8.5, y: 2.5 }
];
const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899'];

function runKmeans(k, iters) {
  const centroids = POINTS.slice(0, k).map((p) => ({ x: p.x, y: p.y }));
  let assign = POINTS.map(() => 0);
  for (let step = 0; step <= iters; step++) {
    assign = POINTS.map((p) => {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = (p.x - centroids[c].x) ** 2 + (p.y - centroids[c].y) ** 2;
        if (d < bestD) { bestD = d; best = c; }
      }
      return best;
    });
    if (step < iters) {
      for (let c = 0; c < k; c++) {
        const mem = POINTS.filter((_, i) => assign[i] === c);
        if (mem.length > 0) {
          centroids[c] = {
            x: mem.reduce((a, m) => a + m.x, 0) / mem.length,
            y: mem.reduce((a, m) => a + m.y, 0) / mem.length
          };
        }
      }
    }
  }
  const wcss = POINTS.reduce((a, p, i) => {
    const c = centroids[assign[i]];
    return a + (p.x - c.x) ** 2 + (p.y - c.y) ** 2;
  }, 0);
  return { centroids, assign, wcss };
}

/** Interactive K-Means stepper: pick K (2..4) and step Lloyd iterations to watch WCSS converge. */
export function mount(body) {
  const state = { k: 3, iter: 2 };

  const kVal = h('b');
  const iterVal = h('b');
  const kInput = h('input', { type: 'range', min: 2, max: 4, step: 1, value: '3', 'aria-label': 'Number of clusters K', onInput: () => { state.k = +kInput.value; render(); } });
  const iterInput = h('input', { type: 'range', min: 0, max: 5, step: 1, value: '2', 'aria-label': 'Lloyd iterations', onInput: () => { state.iter = +iterInput.value; render(); } });
  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Clusters ', kVal), kInput)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Iteration ', iterVal), iterInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 220', class: 'mlfit__svg', role: 'img' });
  const cells = ['K', 'Iteration', 'Inertia (WCSS)', 'Status'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    kVal.textContent = `K = ${state.k}`;
    iterVal.textContent = `t = ${state.iter}`;
    const { centroids, assign, wcss } = runKmeans(state.k, state.iter);

    cells[0].value.textContent = String(state.k);
    cells[1].value.textContent = String(state.iter);
    cells[2].value.textContent = wcss.toFixed(2);
    cells[3].value.textContent = state.iter >= 3 ? 'Converged' : 'Updating';
    status.textContent = `K=${state.k}, iteration ${state.iter}: within-cluster sum of squares (WCSS) = ${wcss.toFixed(2)}.`;

    const px = (x) => 40 + ((x - 0.5) / 9.5) * 440;
    const py = (y) => 200 - ((y - 0.5) / 7.5) * 175;
    svg.replaceChildren(
      ...POINTS.map((p, i) => {
        const c = centroids[assign[i]];
        return s('line', { x1: px(p.x), y1: py(p.y), x2: px(c.x), y2: py(c.y), stroke: COLORS[assign[i]], 'stroke-opacity': '0.35', 'stroke-width': '1.5' });
      }),
      ...POINTS.map((p, i) => s('circle', { cx: px(p.x), cy: py(p.y), r: 6, fill: COLORS[assign[i]] })),
      ...centroids.map((c, idx) => s('rect', {
        x: px(c.x) - 6, y: py(c.y) - 6, width: 12, height: 12, rx: 2,
        fill: COLORS[idx], stroke: '#111827', 'stroke-width': '2'
      }))
    );
  }

  render();
}
