import { h, s } from './dom.js';
import { createStepper } from './stepper.js';
import { cellGrid } from './cells.js';
import { CABLES, kruskalFrames, primFrames, floydFrames, ROAD_TOWNS, MAZE, START, GOAL, mazeFrames } from './traces/graphs5.js';
import { GRAPHS_FIVE } from '../../config/play-graphs-five.js';

// The three Graphs 5 pieces share one file so the shared drawing helpers are loaded once; each widget in widgets/ is a one-line wrapper.
export const SHEET = 'sorting';

const ink = 'var(--fg)';
const accent = 'var(--area)';
const soft = 'var(--area-tint)';
const idle = 'var(--bg-sunken)';
const edge = 'var(--fg-muted)';

function text(x, y, msg, fill = ink, size = 14, anchor = 'middle') {
  return s('text', { x, y, fill, 'font-size': size, 'font-weight': 600, 'text-anchor': anchor }, String(msg));
}

/** Two buttons that switch between two ways of running one trace, drawn like the other graph pieces. */
function chooser(body, { label, variants }, onPick) {
  const buttons = variants.map((name, i) => h('button', {
    type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(!i),
    onClick() {
      buttons.forEach((button, j) => button.setAttribute('aria-pressed', String(i === j)));
      onPick(i);
    }
  }, name));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' },
    h('span', {}, label), h('div', { class: 'lec-seg', role: 'group', 'aria-label': label }, ...buttons))));
}

// ---- Kruskal and Prim on the same six towns ----
const TOWN_AT = [null, [36, 88], [100, 26], [166, 88], [100, 150], [240, 26], [296, 100]];

function drawCables(svg, frame, prim) {
  CABLES.forEach(([a, b, w], i) => {
    const [x1, y1] = TOWN_AT[a];
    const [x2, y2] = TOWN_AT[b];
    const taken = frame.taken.includes(i);
    const current = frame.current === i;
    const skipped = !prim && frame.rejected.includes(i);
    const candidate = prim && frame.candidates.includes(i) && !taken;
    const color = taken || current || candidate ? accent : edge;
    svg.append(s('line', {
      x1, y1, x2, y2, stroke: color, 'stroke-width': taken ? 4 : current ? 3 : candidate ? 2 : 1.4,
      'stroke-dasharray': skipped ? '5 4' : candidate ? '2 4' : null, opacity: skipped ? 0.7 : 1, 'stroke-linecap': 'round'
    }));
    svg.append(s('text', {
      x: (x1 + x2) / 2, y: (y1 + y2) / 2 + 4, fill: current || taken ? accent : ink, 'font-size': 12, 'font-weight': 700, 'text-anchor': 'middle',
      stroke: 'var(--bg)', 'stroke-width': 4, 'paint-order': 'stroke'
    }, String(w)));
  });
}

export function mountMst(body) {
  const T = GRAPHS_FIVE.mst;
  let prim = false;
  /** @type {any[]} */
  let frames = kruskalFrames();
  chooser(body, T, (i) => {
    prim = Boolean(i);
    frames = prim ? primFrames() : kruskalFrames();
    stepper.setCount(frames.length);
  });
  const svg = s('svg', { viewBox: '0 0 334 211', width: '100%', height: 211, role: 'img' });
  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: frames.length,
    build(stage) { stage.replaceChildren(svg, h('p', { class: 'fl__legend' }, T.legend)); },
    render(i) {
      const frame = frames[i];
      svg.replaceChildren();
      drawCables(svg, frame, prim);
      for (let t = 1; t < TOWN_AT.length; t++) {
        const [cx, cy] = TOWN_AT[t];
        const joined = prim ? frame.inside.includes(t) : frame.groups.some((g) => g.length > 1 && g.includes(t));
        svg.append(s('circle', { cx, cy, r: 15, fill: joined ? accent : idle, stroke: joined ? accent : edge, 'stroke-width': 1.5 }),
          text(cx, cy + 5, t, joined ? 'var(--area-fg)' : ink));
      }
      const line = prim
        ? T.tree + '   ' + frame.inside.join(' ')
        : T.groups + '   ' + frame.groups.map((g) => '{' + g.join(' ') + '}').join(' ');
      svg.append(text(167, 184, line, ink, 13), text(167, 204, T.total + '   ' + frame.total, ink, 13));
      svg.setAttribute('aria-label', frame.note + ' ' + line + '. ' + T.total + ' ' + frame.total + '.');
    },
    caption(i) { return frames[i].note; }
  });
  return () => stepper.stop();
}

// ---- Floyd-Warshall, one round for each stopover town ----
export function mountFloyd(body) {
  const T = GRAPHS_FIVE.floyd;
  const frames = floydFrames();
  const labels = Array.from({ length: ROAD_TOWNS }, (_, i) => String(i + 1));
  let grid = null;
  let title = null;
  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: frames.length, autoPlayMs: 1800,
    build(stage) {
      grid = cellGrid(frames[0].d.map((row) => row.map(() => '')), { label: T.grid, rowLabels: labels, colLabels: labels });
      title = h('p', { class: 'ds__label' });
      stage.replaceChildren(h('div', { class: 'sp' }, title, grid.el), h('p', { class: 'fl__legend' }, T.legend));
    },
    render(i) {
      const frame = frames[i];
      const changed = new Set(frame.changed.map(([a, b]) => (a - 1) + ',' + (b - 1)));
      frame.d.forEach((row, a) => row.forEach((v, b) => grid.value(a, b, v === Infinity ? '–' : v)));
      grid.mark((a, b) => (changed.has(a + ',' + b) ? 'hit' : i > 0 && (a === i - 1 || b === i - 1) ? 'range' : a === b ? 'done' : ''));
      grid.point(i > 0 ? { row: i - 1, col: i - 1 } : {});
      title.textContent = T.stopover(i);
    },
    caption(i) { return frames[i].note; }
  });
  return () => stepper.stop();
}

// ---- The rolling maze ----
const CELL_W = 48;
const CELL_H = 34;
const X0 = 23;
const Y0 = 6;
const centre = (r, c) => [X0 + c * CELL_W + CELL_W / 2, Y0 + r * (CELL_H + 2) + CELL_H / 2];

export function mountMaze(body) {
  const T = GRAPHS_FIVE.maze;
  let byRolls = false;
  let frames = mazeFrames('cells');
  chooser(body, T, (i) => {
    byRolls = Boolean(i);
    frames = mazeFrames(byRolls ? 'rolls' : 'cells');
    stepper.setCount(frames.length);
  });
  const svg = s('svg', { viewBox: '0 0 334 211', width: '100%', height: 211, role: 'img' });
  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: frames.length, autoPlayMs: 1400,
    build(stage) { stage.replaceChildren(svg, h('p', { class: 'fl__legend' }, T.legend)); },
    render(i) {
      const frame = frames[i];
      svg.replaceChildren();
      const done = new Map(frame.settled.map((stop) => [stop.r + ',' + stop.c, stop.d]));
      MAZE.forEach((row, r) => [...row].forEach((value, c) => {
        const [cx, cy] = centre(r, c);
        const x = cx - CELL_W / 2 + 1;
        const y = cy - CELL_H / 2;
        const key = r + ',' + c;
        const now = frame.current && frame.current.r === r && frame.current.c === c;
        if (value === '1') {
          svg.append(s('rect', { x, y, width: CELL_W - 2, height: CELL_H, rx: 5, fill: edge, opacity: 0.55 }));
          return;
        }
        svg.append(s('rect', { x, y, width: CELL_W - 2, height: CELL_H, rx: 5, fill: now ? accent : done.has(key) ? soft : idle, stroke: done.has(key) ? accent : edge, 'stroke-width': 1.2 }));
        const isStart = r === START[0] && c === START[1];
        const isGoal = r === GOAL[0] && c === GOAL[1];
        const shown = done.has(key) ? done.get(key) : isStart ? 'S' : isGoal ? 'G' : '';
        if (shown !== '') svg.append(text(cx, cy + 5, shown, now ? 'var(--area-fg)' : ink));
        if (isGoal && done.has(key)) svg.append(text(x + 8, y + 11, 'G', now ? 'var(--area-fg)' : accent, 10, 'start'));
        if (isStart && done.has(key)) svg.append(text(x + 8, y + 11, 'S', now ? 'var(--area-fg)' : accent, 10, 'start'));
      }));
      for (const move of frame.moves) {
        const [x1, y1] = centre(...move.from);
        const [x2, y2] = centre(...move.to);
        svg.append(s('line', { x1, y1, x2, y2, stroke: accent, 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.85 }),
          s('circle', { cx: x2, cy: y2, r: 4, fill: accent }));
      }
      if (frame.route.length > 1) {
        svg.append(s('polyline', { points: frame.route.map(([r, c]) => centre(r, c).join(',')).join(' '), fill: 'none', stroke: accent, 'stroke-width': 4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      }
      const last = frame.current;
      const line = T.settled + '   ' + frame.settled.length + (last ? '     ' + T.current + '   ' + last.d : '');
      svg.append(text(167, 204, line, ink, 13));
      svg.setAttribute('aria-label', frame.note + ' ' + line + '.');
    },
    caption(i) { return frames[i].note; }
  });
  return () => stepper.stop();
}
