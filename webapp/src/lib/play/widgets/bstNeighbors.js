import { h, s } from '../dom.js';
import { createStepper } from '../stepper.js';
import { neighborTrace, seats } from '../traces/bst.js';
import { BST as T } from '../../../config/play-bst.js';

export const SHEET = 'sorting';

export function mount(body) {
  let target = T.targets[0];
  let steps = neighborTrace(target);
  const buttons = T.targets.map((x) => h('button', {
    type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(target === x), onClick: () => choose(x)
  }, String(x)));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));
  const svg = s('svg', { viewBox: '0 0 320 208', width: '100%', height: 220, 'aria-hidden': 'true' });
  for (const node of seats) {
    for (const id of [node.left, node.right]) {
      if (id === null) continue;
      const child = seats[id];
      svg.append(s('line', { x1: node.x, y1: node.y, x2: child.x, y2: child.y, stroke: 'var(--fg-muted)', 'stroke-width': 1.5 }));
    }
  }
  const nodes = seats.map(({ x, y, key }) => {
    const circle = s('circle', { cx: x, cy: y, r: 18, stroke: 'var(--fg-muted)' });
    const label = s('text', { x, y: y + 5, 'text-anchor': 'middle', 'font-weight': 700, 'font-size': 16 }, String(key));
    svg.append(circle, label);
    return { circle, label };
  });
  const result = h('p', { class: 'fl__legend' });
  const stepper = createStepper(body, {
    label: T.title, unit: T.unit, count: steps.length,
    build(stage) { stage.replaceChildren(svg, result); },
    render(i) {
      const step = steps[i];
      nodes.forEach(({ circle, label }, j) => {
        const candidate = seats[j].key === step.floor || seats[j].key === step.ceil;
        circle.setAttribute('fill', step.at === j ? 'var(--area)' : candidate ? 'var(--area-tint)' : 'var(--bg-sunken)');
        circle.setAttribute('stroke-width', candidate ? '3' : '1');
        label.setAttribute('fill', step.at === j ? 'var(--area-fg)' : 'var(--fg)');
      });
      result.textContent = T.result(step.floor ?? T.empty, step.ceil ?? T.empty);
    },
    caption(i) {
      const { move, at } = steps[i];
      return T[move](target, seats[at]?.key);
    }
  });
  function choose(x) {
    target = x;
    steps = neighborTrace(x);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.targets[i] === x)));
    stepper.setCount(steps.length);
  }
  return () => stepper.stop();
}
