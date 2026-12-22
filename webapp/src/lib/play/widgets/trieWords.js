import { h, s } from '../dom.js';
import { createStepper } from '../stepper.js';
import { paths, dictionary, wordTrace, numbers, bits, bitTrace } from '../traces/trie.js';
import { TRIE as T } from '../../../config/play-trie.js';

export const SHEET = 'sorting';

export function mountTrie(body, binary) {
  const copy = binary ? T.bits : T.words;
  function trace(value) {
    if (binary) return bitTrace(value).map((step) => ({
      prefix: step.prefix, legend: T.bits.legend(step), caption: T.bits.caption(step, value)
    }));
    return wordTrace(value).map((step) => ({
      prefix: step.prefix, legend: T.words.legend(step), caption: T.words.caption(step, value)
    }));
  }
  const keys = binary ? numbers.map(bits) : dictionary;
  let query = copy.queries[0];
  let steps = trace(query);
  const buttons = copy.queries.map((value) => h('button', {
    type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(query === value),
    onClick() {
      query = value;
      steps = trace(value);
      buttons.forEach((btn, i) => btn.setAttribute('aria-pressed', String(copy.queries[i] === query)));
      stepper.setCount(steps.length);
    }
  }, String(value)));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, copy.choose),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': copy.choose }, ...buttons))));
  const svg = s('svg', { viewBox: '0 0 300 226', width: '100%', height: 226, 'aria-hidden': 'true' });
  const layout = new Map();
  const nodes = paths(keys).map(({ prefix, terminal }) => {
    const columns = keys.flatMap((key, i) => key.startsWith(prefix) ? [55 + 95 * i] : []);
    const x = (columns[0] + columns.at(-1)) / 2;
    const y = 21 + prefix.length * 46;
    layout.set(prefix, { x, y });
    if (prefix) {
      const parent = layout.get(prefix.slice(0, -1));
      svg.prepend(s('line', { x1: parent.x, y1: parent.y, x2: x, y2: y,
        stroke: 'var(--fg-muted)', 'stroke-width': 1.6 }));
    }
    if (terminal) svg.append(s('rect', { x: x - 33, y: y - 18, width: 66, height: 36,
      rx: 12, stroke: 'var(--fg-muted)', fill: 'none' }));
    const box = s('rect', { x: x - 30, y: y - 15, width: 60, height: 30, rx: 9, stroke: 'var(--fg-muted)' });
    const label = s('text', { x, y: y + 5, 'text-anchor': 'middle', 'font-weight': 700, 'font-size': 15 }, prefix || T.root);
    svg.append(box, label);
    return { prefix, box, label };
  });
  const result = h('p', { class: 'fl__legend' });
  const stepper = createStepper(body, {
    label: copy.title, unit: T.unit, count: steps.length,
    build(stage) { stage.replaceChildren(svg, result); },
    render(i) {
      const step = steps[i];
      for (const { prefix, box, label } of nodes) {
        const active = step.prefix === prefix;
        box.setAttribute('fill', active ? 'var(--area)' : step.prefix.startsWith(prefix) ? 'var(--area-tint)' : 'var(--bg-sunken)');
        label.setAttribute('fill', active ? 'var(--area-fg)' : 'var(--fg)');
      }
      result.textContent = step.legend;
    },
    caption(i) { return steps[i].caption; }
  });
  return () => stepper.stop();
}

export function mount(body) {
  return mountTrie(body, false);
}

