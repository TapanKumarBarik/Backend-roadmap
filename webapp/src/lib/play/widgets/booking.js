import { h, s } from '../dom.js';
import { createStepper } from '../stepper.js';
import { bookings, scheduleTrace } from '../traces/booking.js';
import { BOOKING as T } from '../../../config/play-booking.js';

export const SHEET = 'sorting';

export function mount(body) {
  let steps = scheduleTrace(true);
  const buttons = T.rules.map((label, i) => h('button', {
    class: 'ui-btn ui-btn--sm', type: 'button', 'aria-pressed': String(!i),
    onClick() {
      steps = scheduleTrace(i === 0);
      buttons.forEach((btn, j) => btn.setAttribute('aria-pressed', String(i === j)));
      stepper.setCount(steps.length);
    }
  }, label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.order),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.order }, ...buttons))));
  const svg = s('svg', { viewBox: '0 0 320 180', width: '100%', height: 195, 'aria-hidden': 'true' });
  const x = (hour) => 34 + 30 * hour;
  for (let i = 0; i <= 9; i++) {
    svg.append(s('text', { x: x(i), y: 14, fill: 'var(--fg)', 'text-anchor': 'middle', 'font-size': 13 }, String(i)),
      s('line', { x1: x(i), x2: x(i), y1: 21, y2: 175, stroke: 'var(--fg-muted)', opacity: 0.25 }));
  }
  const bars = bookings.map(({ id, start, end }, i) => {
    const y = 26 + i * 30;
    const rect = s('rect', { x: x(start), y, width: x(end)-x(start), height: 21, rx: 4, stroke: 'var(--fg-muted)' });
    const text = s('text', { x: x((start+end)/2), y: y+15, 'text-anchor': 'middle', 'font-size': 13 });
    svg.append(s('text', { x: 7, y: y+15, fill: 'var(--fg)', 'font-size': 14 }, id), rect, text);
    return { rect, text, id, label: `${start}–${end}` };
  });
  const marker = s('line', { y1: 21, y2: 175, stroke: 'var(--area)', 'stroke-dasharray': '4 2', 'stroke-width': 2 });
  svg.append(marker);
  const legend = h('p', { class: 'fl__legend' });
  const stepper = createStepper(body, {
    label: T.title, unit: T.unit, count: steps.length,
    build(stage) { stage.replaceChildren(svg, legend); },
    render(i) {
      const frame = steps[i];
      for (const { rect, text, id, label } of bars) {
        const ok = frame.kept.includes(id);
        rect.setAttribute('fill', ok ? 'var(--area)' : 'var(--bg-sunken)');
        rect.setAttribute('stroke-width', frame.id === id ? '3' : '1');
        text.setAttribute('fill', ok ? 'var(--area-fg)' : 'var(--fg)');
        text.textContent = (frame.seen.includes(id) ? ok ? '✓ ' : '× ' : '') + label;
      }
      marker.setAttribute('x1', String(x(frame.free)));
      marker.setAttribute('x2', String(x(frame.free)));
      legend.textContent = T.result(frame.kept, frame.fee);
    },
    caption(i) { return T.caption(steps[i]); }
  });
  return () => stepper.stop();
}
