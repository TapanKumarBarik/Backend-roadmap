import { h, s } from './dom.js';
import { createStepper } from './stepper.js';
import { roads, land, walk, flood } from './traces/graphBasics.js';
import { GRAPH } from '../../config/play-graph-basics.js';

export const SHEET = 'sorting';

const positions = [null,[22,79],[99,61],[116,128],[176,19],[248,61],[270,128],[316,23]];
const ink = 'var(--fg)';
const accent = 'var(--area)';
const soft = 'var(--area-tint)';
const idle = 'var(--bg-sunken)';
const edge = 'var(--fg-muted)';
function text(x, y, msg, fill = ink) {
  return s('text', { x, y, fill, 'font-size': 14, 'font-weight': 600, 'text-anchor': 'middle' }, String(msg));
}

function renderWalk(svg, frame, dfs) {
  roads.forEach((neighbors, u) => {
    for (const v of neighbors) {
      const [x,y] = positions[u];
      const [a,b] = positions[v];
      const angle = Math.atan2(b-y,a-x)*180/Math.PI;
      const length = Math.hypot(b-y,a-x) - 17;
      const color = frame.parent[v] === u ? accent : edge;
      svg.append(s('g', { transform: 'translate(' + x + ' ' + y + ') rotate(' + angle + ')' },
        s('path', { d: 'M16 0 H' + (length-6), stroke: color, 'stroke-width': frame.parent[v] === u ? 3 : 1.4 }),
        s('path', { d: 'M' + length + ' 0 l-8 -4 v8 Z', fill: color })));
    }
  });
  for (let i=1; i<positions.length; i++) {
    const [cx,cy] = positions[i];
    const marked = frame.pending.includes(i) || frame.order.includes(i);
    const active = frame.active === i;
    svg.append(s('circle', { cx,cy,r:15,fill: active ? accent : marked ? soft : idle,
      stroke: marked ? accent : edge, 'stroke-width': 1.5 }),
    text(cx,cy+5,i,active ? 'var(--area-fg)' : ink));
  }
  svg.append(text(167,173,(dfs ? 'Stack' : 'Queue') + '   ' + (frame.pending.join('   ') || 'empty')),
    text(167,198,(dfs ? 'Entered' : 'Served') + '   ' + (frame.order.join('   ') || '—')));
}

function renderLand(svg, frame) {
  land.forEach((row, r) => [...row].forEach((value, c) => {
    const x = 43 + c * 50, y = 7 + r * 39;
    if (value === '0') {
      svg.append(s('circle',{cx:x+23, cy:y+17, r:2, fill:edge}));
      return;
    }
    const active = frame.r === r && frame.c === c;
    const id = frame.labels[r][c];
    svg.append(s('rect', { x,y,width:46,height:34,rx:6,stroke:id ? accent : edge,
      fill:active ? accent : id ? soft : idle }),
    text(x+23,y+22,id || '–',active ? 'var(--area-fg)' : ink));
  }));
  svg.append(text(167,189,'Islands found   ' + frame.count));
}

export function mountGraph(body, grid) {
  const { label, variants, legend } = grid ? GRAPH.grid : GRAPH.routes;
  const trace = grid ? flood : walk;
  let alternate = false;
  let steps = trace(false);
  const buttons = variants.map((name,i) => h('button', {
    type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(!i),
    onClick() {
      alternate = Boolean(i);
      buttons.forEach((button,j) => button.setAttribute('aria-pressed',String(i === j)));
      steps = trace(alternate);
      stepper.setCount(steps.length);
    }
  }, name));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' },
    h('span', {}, label), h('div', { class: 'lec-seg', role: 'group', 'aria-label': label }, ...buttons))));
  const svg = s('svg', { viewBox:'0 0 334 211', width:'100%', height:211, role:'img' });
  const stepper = createStepper(body, {
    label, unit:'Step', count:steps.length,
    build(stage) { stage.replaceChildren(svg,h('p',{ class:'fl__legend' },legend)); },
    render(i) {
      svg.replaceChildren();
      if (grid) renderLand(svg,steps[i]);
      else renderWalk(svg,steps[i],alternate);
      svg.setAttribute('aria-label', steps[i].note + ' ' + svg.textContent);
    },
    caption(i) { return steps[i].note; }
  });
}
