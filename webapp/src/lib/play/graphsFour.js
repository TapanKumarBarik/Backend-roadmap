import { h, s } from './dom.js';
import { createStepper } from './stepper.js';
import { knightLayers, zeroOneDeque, kruskalWalk, WALL_GRID, BRIDGES } from './traces/graphsFour.js';
import { GRAPHS_FOUR } from '../../config/play-graphs-four.js';

export const SHEET = 'sorting';

const ink = 'var(--fg)';
const accent = 'var(--area)';
const soft = 'var(--area-tint)';
const idle = 'var(--bg-sunken)';
const edge = 'var(--fg-muted)';
const wallFill = 'var(--border-strong)';

function text(x, y, msg, fill = ink, size = 14, anchor = 'middle', weight = 600) {
  return s('text', { x, y, fill, 'font-size': size, 'font-weight': weight, 'text-anchor': anchor }, String(msg));
}

/** A row of buttons that picks one of several variants; `pick(i)` is called with the index. */
function chooser(body, label, names, first, pick) {
  const buttons = names.map((name, i) => h('button', {
    type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === first),
    onClick() {
      buttons.forEach((button, j) => button.setAttribute('aria-pressed', String(i === j)));
      pick(i);
    }
  }, name));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' },
    h('span', {}, label), h('div', { class: 'lec-seg', role: 'group', 'aria-label': label }, ...buttons))));
}

export function mountKnight(body) {
  const W = GRAPHS_FOUR.knight;
  let frames = knightLayers(8);
  chooser(body, W.label, W.variants, 2, (i) => {
    frames = knightLayers(W.sizes[i]);
    stepper.setCount(frames.length);
  });
  const svg = s('svg', { viewBox: '0 0 334 244', width: '100%', height: 244, role: 'img' });
  const stepper = createStepper(body, {
    label: W.label, unit: W.unit, count: frames.length,
    build(stage) { stage.replaceChildren(svg, h('p', { class: 'fl__legend' }, W.legend)); },
    render(i) {
      const f = frames[i];
      const n = f.dist.length;
      const cell = Math.min(40, Math.floor(208 / n));
      const x0 = Math.round((334 - n * cell) / 2);
      svg.replaceChildren();
      f.dist.forEach((row, r) => row.forEach((d, c) => {
        const x = x0 + c * cell;
        const y = 4 + r * cell;
        const fresh = d >= 0 && d === f.d && !f.done;
        const seen = d >= 0;
        svg.append(s('rect', { x, y, width: cell - 2, height: cell - 2, rx: 4, fill: fresh ? accent : seen ? soft : idle, stroke: seen ? accent : edge, 'stroke-width': 1.2 }));
        if (seen) svg.append(text(x + (cell - 2) / 2, y + (cell - 2) / 2 + 5, d, fresh ? 'var(--area-fg)' : ink, cell < 24 ? 12 : 14));
      }));
      svg.append(text(167, 232, `${W.reached(f.reached, n * n)}   ·   ${W.looks(f.looks)}`, edge, 13));
      svg.setAttribute('aria-label', f.note + ' ' + svg.textContent);
    },
    caption(i) { return frames[i].note; }
  });
}

export function mountDeque(body) {
  const W = GRAPHS_FOUR.deque;
  const frames = zeroOneDeque();
  body.replaceChildren();
  const svg = s('svg', { viewBox: '0 0 334 224', width: '100%', height: 224, role: 'img' });
  const R = WALL_GRID.length;
  const C = WALL_GRID[0].length;
  createStepper(body, {
    label: W.label, unit: W.unit, count: frames.length,
    build(stage) { stage.replaceChildren(svg, h('p', { class: 'fl__legend' }, W.legend)); },
    render(i) {
      const f = frames[i];
      const waiting = new Set(f.deque.map((e) => `${e.r},${e.c}`));
      const route = new Set();
      if (i === frames.length - 1) {
        let at = [R - 1, C - 1];
        while (at) { route.add(at.join()); at = f.parent[at[0]][at[1]]; }
      }
      svg.replaceChildren();
      for (let r = 0; r < R; r++) {
        for (let c = 0; c < C; c++) {
          const x = 42 + c * 50;
          const y = 6 + r * 39;
          const wall = WALL_GRID[r][c] === '1';
          const d = f.dist[r][c];
          const seen = d <= R * C;
          const now = f.cell && f.cell[0] === r && f.cell[1] === c;
          const marked = waiting.has(`${r},${c}`) || route.has(`${r},${c}`);
          svg.append(s('rect', { x, y, width: 46, height: 34, rx: now ? 17 : 6,
            fill: now ? accent : wall ? wallFill : seen ? soft : idle,
            stroke: marked || now ? accent : edge, 'stroke-width': marked || now ? 3 : 1.2 }));
          if (seen) svg.append(text(x + 23, y + 22, d, now ? 'var(--area-fg)' : ink));
        }
      }
      const line = f.deque.map((e) => `(${e.r + 1},${e.c + 1}):${e.d}`).join('  ') || W.empty;
      svg.append(text(167, 183, `${W.front}  ${line}  ${W.back}`, ink, 12), text(167, 207, W.taken(f.pops, f.front, f.back), edge, 12));
      svg.setAttribute('aria-label', f.note + ' ' + svg.textContent);
    },
    caption(i) { return frames[i].note; }
  });
}

const spots = [null, [38, 100], [112, 32], [150, 148], [238, 42], [296, 134]];

export function mountKruskal(body) {
  const W = GRAPHS_FOUR.kruskal;
  let frames = kruskalWalk(false);
  chooser(body, W.label, W.variants, 0, (i) => {
    frames = kruskalWalk(Boolean(i));
    stepper.setCount(frames.length);
  });
  const svg = s('svg', { viewBox: '0 0 334 196', width: '100%', height: 196, role: 'img' });
  const stepper = createStepper(body, {
    label: W.label, unit: W.unit, count: frames.length,
    build(stage) { stage.replaceChildren(svg, h('p', { class: 'fl__legend' }, W.legend)); },
    render(i) {
      const f = frames[i];
      svg.replaceChildren();
      BRIDGES.forEach(([a, b, w], k) => {
        const [x1, y1] = spots[a];
        const [x2, y2] = spots[b];
        const state = f.status[k];
        const now = f.current === k;
        const built = state === 'built';
        if (now) svg.append(s('line', { x1, y1, x2, y2, stroke: accent, 'stroke-width': 9, 'stroke-opacity': 0.25, 'stroke-linecap': 'round' }));
        svg.append(s('line', { x1, y1, x2, y2, stroke: built ? accent : edge, 'stroke-width': built ? 4 : 1.6, 'stroke-dasharray': state === 'skipped' ? '5 4' : null }));
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        svg.append(s('rect', { x: mx - 9, y: my - 9, width: 18, height: 17, rx: 4, fill: idle, stroke: now ? accent : 'none' }), text(mx, my + 4, w, state === 'skipped' ? edge : ink, 12));
      });
      for (let v = 1; v <= 5; v++) {
        const [cx, cy] = spots[v];
        svg.append(s('circle', { cx, cy, r: 15, fill: soft, stroke: accent, 'stroke-width': 1.5 }), text(cx, cy + 5, v));
      }
      svg.append(text(167, 188, W.total(f.built, f.cost), edge, 13));
      svg.setAttribute('aria-label', f.note + ' ' + svg.textContent);
    },
    caption(i) { return frames[i].note; }
  });
}
