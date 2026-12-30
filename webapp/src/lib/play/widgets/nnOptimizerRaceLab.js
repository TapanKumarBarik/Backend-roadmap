import { h, s } from '../dom.js';

export const SHEET = 'ml';

const OPTS = ['sgd', 'momentum', 'rmsprop', 'adam'];
const OPT_LABELS = { sgd: 'SGD', momentum: 'Momentum', rmsprop: 'RMSprop', adam: 'Adam' };

function runOptimizer(opt, lr, steps = 25) {
  let x = -3.6;
  let y = 1.4;
  let vx = 0;
  let vy = 0;
  let sx = 0;
  let sy = 0;
  const path = [{ x, y }];
  let diverged = false;

  for (let t = 1; t <= steps; t++) {
    const gx = x;
    const gy = 10 * y;

    if (opt === 'sgd') {
      x -= lr * gx;
      y -= lr * gy;
    } else if (opt === 'momentum') {
      vx = 0.85 * vx + gx;
      vy = 0.85 * vy + gy;
      x -= lr * vx;
      y -= lr * vy;
    } else if (opt === 'rmsprop') {
      sx = 0.9 * sx + 0.1 * gx * gx;
      sy = 0.9 * sy + 0.1 * gy * gy;
      x -= lr * gx / (Math.sqrt(sx) + 1e-8);
      y -= lr * gy / (Math.sqrt(sy) + 1e-8);
    } else {
      vx = 0.9 * vx + 0.1 * gx;
      vy = 0.9 * vy + 0.1 * gy;
      sx = 0.99 * sx + 0.01 * gx * gx;
      sy = 0.99 * sy + 0.01 * gy * gy;
      const mxh = vx / (1 - 0.9 ** t);
      const myh = vy / (1 - 0.9 ** t);
      const vxh = sx / (1 - 0.99 ** t);
      const vyh = sy / (1 - 0.99 ** t);
      x -= lr * mxh / (Math.sqrt(vxh) + 1e-8);
      y -= lr * myh / (Math.sqrt(vyh) + 1e-8);
    }

    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 8 || Math.abs(y) > 8) {
      diverged = true;
      path.push({ x: Math.max(-4.5, Math.min(4.5, x)), y: Math.max(-2.2, Math.min(2.2, y)) });
      break;
    }
    path.push({ x, y });
  }

  const last = path[path.length - 1];
  const finalLoss = 0.5 * (last.x * last.x + 10 * last.y * last.y);
  return { path, stepsRun: path.length - 1, finalLoss, diverged };
}

/** Interactive 2D optimizer race on an anisotropic quadratic bowl f(x, y) = 0.5(x^2 + 10y^2). */
export function mount(body) {
  const state = { opt: 'adam', lr: 0.14 };

  const lrVal = h('b');
  const lrInput = h('input', {
    type: 'range',
    min: 0.02,
    max: 0.30,
    step: 0.01,
    value: '0.14',
    'aria-label': 'Learning rate',
    onInput: () => { state.lr = +lrInput.value; render(); }
  });

  const btns = OPTS.map((k) => ({
    k,
    el: h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.opt = k; render(); } }, OPT_LABELS[k])
  }));

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Optimizer'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Optimizer' }, ...btns.map((b) => b.el))),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Learning Rate ', lrVal), lrInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 175', class: 'mlfit__svg', role: 'img' });
  const cells = ['Optimizer', 'Steps Run', 'Final Loss', 'Convergence'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  const toX = (x) => 260 + x * 52;
  const toY = (y) => 88 - y * 34;

  function render() {
    lrVal.textContent = `η = ${state.lr.toFixed(2)}`;
    for (const b of btns) b.el.setAttribute('aria-pressed', String(b.k === state.opt));

    const res = runOptimizer(state.opt, state.lr, 25);
    const regime = res.diverged ? 'Diverged' : res.finalLoss < 0.05 ? 'Converged' : res.finalLoss < 1.0 ? 'Slow / Oscillating' : 'High Loss';

    cells[0].value.textContent = OPT_LABELS[state.opt];
    cells[1].value.textContent = `${res.stepsRun} / 25`;
    cells[2].value.textContent = res.diverged ? '>100 (∞)' : res.finalLoss.toFixed(4);
    cells[3].value.textContent = regime;
    status.textContent = `${OPT_LABELS[state.opt]} at η=${state.lr.toFixed(2)} on f(x,y)=0.5(x²+10y²): ${res.stepsRun} steps, final loss ${res.diverged ? '>100 (diverged)' : res.finalLoss.toFixed(4)} (${regime}).`;

    const contours = [1, 3, 6, 12].map((c) => s('ellipse', {
      cx: 260,
      cy: 88,
      rx: Math.sqrt(2 * c) * 52,
      ry: Math.sqrt((2 * c) / 10) * 34,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-opacity': '0.18',
      'stroke-dasharray': '3 3'
    }));

    const pts = res.path.map((p) => `${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`).join(' ');
    const strokeColor = res.diverged ? '#ef4444' : res.finalLoss < 0.05 ? '#10b981' : '#3b82f6';
    const last = res.path[res.path.length - 1];

    svg.replaceChildren(
      ...contours,
      s('line', { x1: 20, y1: 88, x2: 500, y2: 88, stroke: 'currentColor', 'stroke-opacity': '0.15' }),
      s('line', { x1: 260, y1: 12, x2: 260, y2: 164, stroke: 'currentColor', 'stroke-opacity': '0.15' }),
      s('circle', { cx: 260, cy: 88, r: 4, fill: '#10b981', 'fill-opacity': '0.5' }),
      s('polyline', { points: pts, fill: 'none', stroke: strokeColor, 'stroke-width': '2.2', 'stroke-linejoin': 'round' }),
      ...res.path.map((p, i) => s('circle', { cx: toX(p.x), cy: toY(p.y), r: i === 0 ? 4.5 : 2.5, fill: i === 0 ? '#f59e0b' : strokeColor })),
      s('circle', { cx: toX(last.x), cy: toY(last.y), r: 4.5, fill: strokeColor, stroke: '#fff', 'stroke-width': '1.2' }),
      s('text', { x: 18, y: 20, 'font-size': '11', fill: 'currentColor' }, 'Start (-3.6, 1.4) → Minimum (0, 0)')
    );
  }

  render();
}
