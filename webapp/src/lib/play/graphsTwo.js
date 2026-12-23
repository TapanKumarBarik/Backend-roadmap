import { h, s } from './dom.js';
import { cellGrid } from './cells.js';
import { createStepper } from './stepper.js';
import { spread, cycleWalk, teamWalk } from './traces/graphsTwo.js';
import { GRAPHS_TWO } from '../../config/play-graphs-two.js';

// The three pieces of lecture 80 share one stylesheet group with the sorting pieces (the legend and the cells), the way the pieces of lecture 79 do.
export const SHEET = 'sorting';

const accent = 'var(--area)';
const soft = 'var(--area-tint)';
const idle = 'var(--bg-sunken)';
const edge = 'var(--fg-muted)';
const danger = 'var(--danger)';

const key = (swatch, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch ${swatch}`, 'aria-hidden': 'true' }), words);

/** Choice buttons above a piece; `change(i)` is called with the index. */
function choices(body, label, names, change) {
  const buttons = names.map((name, i) => h('button', {
    type: 'button',
    class: 'ui-btn ui-btn--sm',
    'aria-pressed': String(!i),
    onClick() {
      buttons.forEach((button, j) => button.setAttribute('aria-pressed', String(i === j)));
      change(i);
    }
  }, name));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' },
    h('span', {}, label), h('div', { class: 'lec-seg', role: 'group', 'aria-label': label }, ...buttons))));
}

function text(x, y, msg, fill = 'var(--fg)', anchor = 'middle', size = 14) {
  return s('text', { x, y, fill, 'font-size': size, 'font-weight': 600, 'text-anchor': anchor }, String(msg));
}

/** A road between two stops, drawn from the edge of one circle to the edge of the other. */
function road(a, b, color, width, dashed) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = ((b[0] - a[0]) / length) * 17;
  const dy = ((b[1] - a[1]) / length) * 17;
  return s('line', { x1: a[0] + dx, y1: a[1] + dy, x2: b[0] - dx, y2: b[1] - dy, stroke: color, 'stroke-width': width, 'stroke-dasharray': dashed ? '5 4' : null });
}

/** Rot spreading through the crate (the Rotten Oranges section): one frame for each minute, every rotten orange spreading at the same time. */
export function mountSpread(body) {
  const T = GRAPHS_TWO.spread;
  let frames = spread(0);
  const rows = frames[0].when.length;
  const cols = frames[0].when[0].length;
  const blank = Array.from({ length: rows }, () => Array(cols).fill(''));
  let grid = cellGrid(blank, { label: T.grid });
  const freshEl = h('b', { class: 'ar__n' });
  const minuteEl = h('b', { class: 'ar__n' });
  choices(body, T.label, T.variants, (i) => {
    frames = spread(i);
    stepper.setCount(frames.length, 0);
  });
  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: frames.length, autoPlayMs: 1800,
    build(stage) {
      grid = cellGrid(blank, { label: T.grid });
      stage.replaceChildren(h('div', { class: 'rw' }, h('p', { class: 'ds__label' }, T.grid), grid.el,
        h('div', { class: 'ar__meters' },
          h('p', { class: 'ar__meter' }, h('span', {}, T.fresh), freshEl),
          h('p', { class: 'ar__meter' }, h('span', {}, T.minute), minuteEl)),
        h('p', { class: 'fl__legend' }, key('is-hit', T.legend.hit), key('is-now', T.legend.now), key('is-done', T.legend.done), key('', T.legend.fresh), key('is-dim', T.legend.empty))));
    },
    render(i) {
      const frame = frames[i];
      const last = frames.at(-1);
      const base = last.grid;
      const isNew = new Set(frame.news.map(([r, c]) => `${r},${c}`));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const t = frame.when[r][c];
          grid.value(r, c, t >= 0 ? t : base[r][c] === 1 ? 'F' : '–');
        }
      }
      grid.mark((r, c) => {
        const t = frame.when[r][c];
        if (t < 0) return base[r][c] === 1 ? '' : 'dim';
        if (t === 0) return 'hit';
        return isNew.has(`${r},${c}`) && frame.kind === 'minute' ? 'now' : 'done';
      });
      freshEl.textContent = String(frame.fresh);
      minuteEl.textContent = String(frame.minute);
    },
    caption(i) {
      const frame = frames[i];
      if (frame.kind === 'start') return T.start(frame.news.length, frame.fresh);
      if (frame.kind === 'minute') return T.step(frame.minute, frame.news, frame.fresh);
      return T.done(frame.answer, frame.minute, frame.fresh);
    }
  });
  return () => stepper.stop();
}

const CYCLE_AT = [null, [28, 108], [98, 108], [168, 52], [168, 164], [248, 164], [304, 64]];

/** The cycle check of "Cycle in Undirected Graph": read one entry of a list at a time and see which road is the one we came along. */
export function mountCycle(body) {
  const T = GRAPHS_TWO.cycle;
  let walk = cycleWalk(false);
  const svg = s('svg', { viewBox: '0 0 334 240', width: '100%', height: 240, role: 'img' });
  choices(body, T.label, T.variants, (i) => {
    walk = cycleWalk(Boolean(i));
    stepper.setCount(walk.frames.length, 0);
  });
  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: walk.frames.length, autoPlayMs: 1600,
    build(stage) {
      stage.replaceChildren(svg, h('p', { class: 'fl__legend' }, key('is-hit', T.legend.now), key('is-range', T.legend.seen), h('span', {}, T.legend.roads)));
    },
    render(i) {
      const frame = walk.frames[i];
      svg.replaceChildren();
      const current = frame.kind === 'begin' || frame.kind === 'done' ? null : [frame.u, frame.v];
      for (const [u, v] of walk.roads) {
        const found = frame.parent[v] === u || frame.parent[u] === v;
        const here = current && ((current[0] === u && current[1] === v) || (current[0] === v && current[1] === u));
        let color = edge;
        let width = 1.4;
        if (found) { color = accent; width = 3; }
        if (here) { width = 4; color = frame.kind === 'clash' ? danger : frame.kind === 'parent' ? edge : accent; }
        svg.append(road(CYCLE_AT[u], CYCLE_AT[v], color, width, here && frame.kind === 'parent'));
      }
      for (let u = 1; u <= 6; u++) {
        const [cx, cy] = CYCLE_AT[u];
        const active = current ? current[0] === u : frame.u === u && frame.kind === 'begin';
        const clash = frame.kind === 'clash' && frame.v === u;
        svg.append(s('circle', { cx, cy, r: 16, fill: active ? accent : frame.seen[u] ? soft : idle, stroke: clash ? danger : frame.seen[u] ? accent : edge, 'stroke-width': clash ? 4 : 1.5 }),
          text(cx, cy + 5, u, active ? 'var(--area-fg)' : 'var(--fg)'));
        if (frame.parent[u] && (u === 3 || u === 4)) svg.append(text(cx - 22, cy + 4, `from ${frame.parent[u]}`, edge, 'end', 12));
        else if (frame.parent[u]) svg.append(text(cx, cy + 34, `from ${frame.parent[u]}`, edge, 'middle', 12));
      }
      svg.append(text(16, 218, `${T.stack}   ${frame.stack.join('   ') || '—'}`, 'var(--fg)', 'start'),
        text(16, 236, `${T.reads}   ${frame.reads}`, 'var(--fg)', 'start'));
      svg.setAttribute('aria-label', `${captionOf(i)} ${T.stack}: ${frame.stack.join(', ') || 'empty'}. ${T.reads}: ${frame.reads}.`);
    },
    caption: captionOf
  });
  function captionOf(i) {
    const frame = walk.frames[i];
    if (frame.kind === 'begin') return T.begin(frame.u);
    if (frame.kind === 'parent') return T.parent(frame.u, frame.v);
    if (frame.kind === 'new') return T.fresh(frame.u, frame.v);
    if (frame.kind === 'clash') return T.clash(frame.u, frame.v, frame.parent[frame.u]);
    return T.done(walk.reads);
  }
  return () => stepper.stop();
}

const TEAM_AT = [null, [62, 38], [182, 38], [182, 118], [62, 118], [62, 190]];

/** The two-team search of "Check Bipartite Graph": a queue, a team for each stop, and the road that does not fit. */
export function mountTeams(body) {
  const T = GRAPHS_TWO.teams;
  let walk = teamWalk(false);
  const svg = s('svg', { viewBox: '0 0 334 262', width: '100%', height: 262, role: 'img' });
  choices(body, T.label, T.variants, (i) => {
    walk = teamWalk(Boolean(i));
    stepper.setCount(walk.frames.length, 0);
  });
  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: walk.frames.length, autoPlayMs: 1600,
    build(stage) {
      stage.replaceChildren(svg, h('p', { class: 'fl__legend' }, key('is-hit', T.legend.one), key('is-range', T.legend.two), key('', T.legend.none), key('is-now', T.legend.now)));
    },
    render(i) {
      const frame = walk.frames[i];
      svg.replaceChildren();
      const current = frame.kind === 'begin' || frame.kind === 'done' ? null : [frame.u, frame.v];
      for (const [u, v] of walk.roads) {
        const here = current && ((current[0] === u && current[1] === v) || (current[0] === v && current[1] === u));
        const both = frame.team[u] && frame.team[v];
        let color = both ? accent : edge;
        let width = both ? 2.4 : 1.4;
        if (here) { width = 4.5; color = frame.kind === 'clash' ? danger : accent; }
        svg.append(road(TEAM_AT[u], TEAM_AT[v], color, width, false));
      }
      for (let u = 1; u <= 5; u++) {
        const [cx, cy] = TEAM_AT[u];
        const team = frame.team[u];
        const active = current ? current[0] === u : frame.u === u;
        const clash = frame.kind === 'clash' && (frame.u === u || frame.v === u);
        const fill = team === 1 ? accent : team === 2 ? soft : idle;
        svg.append(s('circle', { cx, cy, r: 17, fill, stroke: clash ? danger : team ? accent : edge, 'stroke-width': clash ? 4 : active ? 3 : 1.5 }),
          text(cx, cy + 5, u, team === 1 ? 'var(--area-fg)' : 'var(--fg)'),
          text(cx + (u === 2 || u === 3 ? 30 : -30), cy + 5, team === 1 ? 'A' : team === 2 ? 'B' : '', edge, 'middle', 13));
      }
      svg.append(text(16, 238, `${T.queue}   ${frame.queue.join('   ') || '—'}`, 'var(--fg)', 'start'),
        text(16, 257, `${T.reads}   ${frame.reads}`, 'var(--fg)', 'start'));
      svg.setAttribute('aria-label', `${captionOf(i)} ${T.queue}: ${frame.queue.join(', ') || 'empty'}. ${T.reads}: ${frame.reads}.`);
    },
    caption: captionOf
  });
  function captionOf(i) {
    const frame = walk.frames[i];
    const letter = (t) => (t === 1 ? 'A' : 'B');
    if (frame.kind === 'begin') return T.begin(frame.u);
    if (frame.kind === 'new') return T.fresh(frame.u, frame.v, letter(frame.team[frame.v]));
    if (frame.kind === 'ok') return T.ok(frame.u, frame.v);
    if (frame.kind === 'clash') return T.clash(frame.u, frame.v, letter(frame.team[frame.u]));
    return T.done(walk.reads, walk.frames.at(-1).team.slice(1).map(letter));
  }
  return () => stepper.stop();
}
