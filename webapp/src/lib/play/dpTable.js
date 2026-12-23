import { h, s } from './dom.js';
import { createStepper } from './stepper.js';
import { traces } from './traces/dpTables.js';
import { DP } from '../../config/play-dp.js';

export const SHEET = 'sorting';

export function mountTable(body, index) {
  const config = DP.tables[index];
  let trace = traces[index](false);
  const buttons = config.variants.map((text, i) => h('button', {
    type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(!i),
    onClick() {
      buttons.forEach((el, j) => el.setAttribute('aria-pressed', String(i === j)));
      trace = traces[index](Boolean(i));
      stepper.setCount(trace.steps.length);
    }
  }, text));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, config.label),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': config.label }, ...buttons))));
  const height = trace.rows.length * 38 + 36;
  const svg = s('svg', { viewBox: `0 0 334 ${height}`, width: '100%', height, 'aria-hidden': 'true' });
  const w = Math.min(61, 280 / trace.columns.length);
  const start = (334 - trace.columns.length*w + 46)/2;
  const label = (x, y, value) => s('text', { x, y, 'font-size': 14, 'font-weight': 600, fill: 'var(--fg)', 'text-anchor': 'middle' }, String(value));
  trace.columns.forEach((value, j) => svg.append(label(start + w*(j+0.5), 20, value)));
  const cells = trace.rows.flatMap((value, r) => {
    const y = 29 + 38*r;
    svg.append(label(start-24, y+21, value));
    return trace.columns.map((_, c) => {
      const x = start + c*w;
      const rect = s('rect', { x: x+2, y, width: w-4, height: 33, rx: 5 });
      const text = label(x+w/2, y+21, '');
      svg.append(rect, text);
      return { r, c, rect, text };
    });
  });
  const legend = h('p', { class: 'fl__legend' }, DP.legend);
  const stepper = createStepper(body, {
    label: config.label, unit: DP.unit, count: trace.steps.length,
    build(stage) { stage.replaceChildren(svg, legend); },
    render(i) {
      const frame = trace.steps[i];
      for (const { r, c, rect, text } of cells) {
        const current = r === frame.r && c === frame.c;
        const source = frame.sources.some(([a,b]) => a === r && b === c);
        rect.setAttribute('fill', current ? 'var(--area)' : source ? 'var(--area-tint)' : 'var(--bg-sunken)');
        rect.setAttribute('stroke', source ? 'var(--area)' : 'var(--fg-muted)');
        rect.setAttribute('stroke-width', source ? '2' : '0.6');
        text.setAttribute('fill', current ? 'var(--area-fg)' : 'var(--fg)');
        text.textContent = String(frame.cells[r][c]);
      }
    },
    caption(i) { return trace.steps[i].note; }
  });
  return () => stepper.stop();
}
