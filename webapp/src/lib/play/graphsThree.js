import { h, s } from './dom.js';
import { createStepper } from './stepper.js';
import { topoSteps, dijkstraSteps, unionSteps, JOBS, LOOP_ROAD, MINUTES, GROUP_STOPS } from './traces/graphsThree.js';
import { GRAPHS3 } from '../../config/play-graphs3.js';

export const SHEET = 'sorting';

const ink = 'var(--fg)';
const muted = 'var(--fg-muted)';
const accent = 'var(--area)';
const soft = 'var(--area-tint)';
const idle = 'var(--bg-sunken)';
const edge = 'var(--fg-muted)';
// an em space keeps its width in SVG text, where a run of ordinary spaces collapses to one
const GAP = '\u2003';

function text(x, y, msg, fill = ink, size = 14, anchor = 'middle', weight = 600) {
  return s('text', { x, y, fill, 'font-size': size, 'font-weight': weight, 'text-anchor': anchor }, String(msg));
}

/** An arrow from a to b, ending short of the circle at b (radius 15). */
function arrow(a, b, color, { width = 1.6, dashed = false, opacity = 1 } = {}) {
  const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) - 17;
  return s('g', { transform: `translate(${a[0]} ${a[1]}) rotate(${angle})`, opacity },
    s('path', { d: `M16 0 H${length - 6}`, stroke: color, 'stroke-width': width, 'stroke-dasharray': dashed ? '5 4' : null }),
    s('path', { d: `M${length} 0 l-8 -4 v8 Z`, fill: color }));
}

function stateOfNode(isPlaced, isFree, isActive) {
  return { fill: isPlaced ? accent : isFree ? soft : idle, stroke: isPlaced || isFree ? accent : edge, width: isActive ? 4 : isFree ? 2.5 : 1.5, textFill: isPlaced ? 'var(--area-fg)' : ink };
}

function circle(at, label, st) {
  return [s('circle', { cx: at[0], cy: at[1], r: 15, fill: st.fill, stroke: st.stroke, 'stroke-width': st.width }), text(at[0], at[1] + 5, label, st.textFill)];
}

function segmented(body, label, variants, onPick) {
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

// ---- Kahn's algorithm on the six jobs

const JOB_AT = [null, [98, 104], [28, 112], [47, 34], [234, 98], [148, 34], [306, 44]];

function renderTopo(svg, frame, loop, T, kind) {
  const roads = loop ? [...JOBS, LOOP_ROAD] : JOBS;
  for (const road of roads) {
    const extra = road === LOOP_ROAD;
    const spent = frame.placed.includes(road[0]);
    svg.append(arrow(JOB_AT[road[0]], JOB_AT[road[1]], extra ? accent : edge, { dashed: extra, opacity: spent ? 0.35 : 1, width: extra ? 2 : 1.6 }));
  }
  for (let v = 1; v < JOB_AT.length; v++) {
    const at = JOB_AT[v];
    const placed = frame.placed.includes(v);
    svg.append(...circle(at, v, stateOfNode(placed, frame.free.includes(v), frame.active === v)));
    svg.append(text(at[0] + 19, at[1] + 22, placed ? '' : frame.waiting[v], frame.waiting[v] === 0 ? accent : muted, 13, 'start', 700));
  }
  const line = (y, label, value) => svg.append(text(8, y, label, muted, 12, 'start', 600), text(150, y, value, ink, 14, 'start', 700));
  line(178, T.free[kind], frame.free.join(GAP) || T.none);
  line(204, T.placed, frame.placed.join(GAP) || T.none);
  line(230, T.reads, frame.reads);
}

export function mountTopo(body) {
  const T = GRAPHS3.topo;
  let kind = T.kinds[0];
  let steps = topoSteps(kind);
  segmented(body, T.label, T.variants, (i) => {
    kind = T.kinds[i];
    steps = topoSteps(kind);
    stepper.setCount(steps.length);
  });
  const svg = s('svg', { viewBox: '0 0 334 240', width: '100%', role: 'img' });
  const stepper = createStepper(body, {
    label: 'Kahn\'s algorithm on six jobs', unit: T.unit, count: steps.length,
    build(stage) { stage.replaceChildren(svg, h('p', { class: 'fl__legend' }, T.legend)); },
    render(i) {
      svg.replaceChildren();
      renderTopo(svg, steps[i], kind === 'loop', T, kind);
      svg.setAttribute('aria-label', steps[i].note);
    },
    caption(i) { return steps[i].note; }
  });
  return () => stepper.stop();
}

// ---- Dijkstra and BFS on the weighted map

// where the time under each stop goes, so that no road runs through it
const TIME_DY = [0, 30, -21, 30, 30, -21, 30];
const STOP_AT = [null, [28, 86], [117, 38], [117, 124], [218, 86], [301, 86], [301, 132]];

function renderMap(svg, frame, T, kind) {
  for (const [u, v, w] of MINUTES) {
    const a = STOP_AT[u];
    const b = STOP_AT[v];
    const hot = frame.active === u && frame.active !== 0;
    svg.append(arrow(a, b, hot ? accent : edge, { width: hot ? 2.6 : 1.6 }));
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    svg.append(text((a[0] + b[0]) / 2 - Math.sin(angle) * 12, (a[1] + b[1]) / 2 + Math.cos(angle) * 12 + 5, w, hot ? accent : muted, 13, 'middle', 700));
  }
  for (let v = 1; v < STOP_AT.length; v++) {
    const at = STOP_AT[v];
    const final = frame.done.includes(v);
    const found = frame.dist[v] !== null;
    svg.append(...circle(at, v, stateOfNode(final, found && !final, frame.active === v)));
    svg.append(text(at[0], at[1] + TIME_DY[v], frame.dist[v] === null ? T.unknown : frame.dist[v], final ? accent : muted, 13, 'middle', 700));
  }
  const pairs = kind === 'heap' ? frame.list.map(([d, u]) => `(${d},${u})`) : frame.list.map(String);
  const line = (y, label, value) => svg.append(text(8, y, label, muted, 12, 'start', 600), text(150, y, value, ink, 14, 'start', 700));
  line(190, kind === 'heap' ? T.heap : T.queue, pairs.join(GAP) || T.empty);
  line(216, T.times, frame.dist.slice(1).map((d) => (d === null ? T.unknown : d)).join(GAP));
}

export function mountDijkstra(body) {
  const T = GRAPHS3.dijkstra;
  let kind = T.kinds[0];
  let steps = dijkstraSteps(kind);
  segmented(body, T.label, T.variants, (i) => {
    kind = T.kinds[i];
    steps = dijkstraSteps(kind);
    stepper.setCount(steps.length);
  });
  const svg = s('svg', { viewBox: '0 0 334 232', width: '100%', role: 'img' });
  const stepper = createStepper(body, {
    label: 'The fastest times from stop 1', unit: T.unit, count: steps.length,
    build(stage) { stage.replaceChildren(svg, h('p', { class: 'fl__legend' }, T.legend)); },
    render(i) {
      svg.replaceChildren();
      renderMap(svg, steps[i], T, kind);
      svg.setAttribute('aria-label', steps[i].note);
    },
    caption(i) { return steps[i].note; }
  });
  return () => stepper.stop();
}

// ---- Union-find: parent pointers drawn as arcs over a row of stops

const BASE = 124;
const spot = (i) => 25 + (i - 1) * 40.5;

function arc(child, parent, hot) {
  const x1 = spot(child);
  const x2 = spot(parent);
  const peak = 12 + 0.28 * Math.abs(x2 - x1);
  const y = BASE - 15;
  const control = [(x1 + x2) / 2, y - 2 * peak];
  const tangent = Math.atan2(y - control[1], x2 - control[0]);
  const deg = (tangent * 180) / Math.PI;
  const color = hot ? accent : edge;
  return s('g', {},
    s('path', { d: `M${x1} ${y} Q${control[0]} ${control[1]} ${x2} ${y - 1}`, fill: 'none', stroke: color, 'stroke-width': hot ? 2.4 : 1.5 }),
    s('path', { d: 'M0 0 l-8 -4 v8 Z', fill: color, transform: `translate(${x2} ${y - 1}) rotate(${deg})` }));
}

function renderUnion(svg, frame, T) {
  const active = frame.road || [];
  for (let i = 1; i <= GROUP_STOPS; i++) {
    if (frame.parent[i] !== i) svg.append(arc(i, frame.parent[i], active.includes(i)));
  }
  for (let i = 1; i <= GROUP_STOPS; i++) {
    const root = frame.parent[i] === i;
    const st = stateOfNode(root, false, active.includes(i));
    svg.append(...circle([spot(i), BASE], i, st));
  }
  const row = (y, label, values) => svg.append(text(8, y, label, muted, 12, 'start', 600), text(160, y, values, ink, 14, 'start', 700));
  row(170, T.parent, frame.parent.slice(1).join(GAP));
  row(194, T.size, frame.size.slice(1).join(GAP));
  row(218, T.groups, frame.groups);
  row(242, T.steps, frame.steps);
}

export function mountUnion(body) {
  const T = GRAPHS3.union;
  let halve = T.halves[0];
  let frames = unionSteps(halve);
  segmented(body, T.label, T.variants, (i) => {
    halve = T.halves[i];
    frames = unionSteps(halve);
    stepper.setCount(frames.length);
  });
  const svg = s('svg', { viewBox: '0 0 334 250', width: '100%', role: 'img' });
  const stepper = createStepper(body, {
    label: 'Union-find on eight stops', unit: T.unit, count: frames.length,
    build(stage) { stage.replaceChildren(svg, h('p', { class: 'fl__legend' }, T.legend)); },
    render(i) {
      svg.replaceChildren();
      renderUnion(svg, frames[i], T);
      svg.setAttribute('aria-label', frames[i].note);
    },
    caption(i) { return frames[i].note; }
  });
  return () => stepper.stop();
}
