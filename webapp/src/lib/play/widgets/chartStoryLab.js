import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { INTERVAL, LOW, MEANS, PETALS, baselineStory, emptyInside, histogram, peaks, verdict } from '../ml/chartStory.js';

export const SHEET = 'ml';
const T = PLAY_ML.chartStory;

const W = 520;
const H = 230;
const X0 = 46; // left edge of the plot
const X1 = 504; // right edge
const Y0 = 190; // the floor of the plot
const Y1 = 18; // the top

/** The same data told two ways: slide the bin width of a histogram of 150 petal lengths, or slide the axis baseline under two bars whose means differ by 4.5%. */
export function mount(body) {
  const state = { mode: 'bins', width: 20, base: 145 };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const modeButtons = Object.keys(T.modes).map((k) => button(T.modes[k], () => { state.mode = k; render(); }));
  const modeSeg = h('div', { class: 'lec-field' }, h('span', {}, T.mode), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.mode }, ...modeButtons));

  const sliderValue = h('b');
  const sliderName = h('span');
  const input = h('input', { type: 'range', min: 1, max: 30, step: 1, onInput: () => { state[state.mode === 'bins' ? 'width' : 'base'] = +input.value; render(); } });
  const control = h('div', { class: 'mlgd__eta mlcs__control' }, h('label', {}, h('span', {}, sliderName, ' ', sliderValue), input));

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlcs__svg', role: 'img' });
  const cells = [h('div', { class: 'mlfit__cell' }), h('div', { class: 'mlfit__cell' }), h('div', { class: 'mlfit__cell' }), h('div', { class: 'mlfit__cell' })];
  const cellSpans = cells.map(() => h('span'));
  const cellValues = cells.map(() => h('b'));
  cells.forEach((c, i) => c.append(cellSpans[i], cellValues[i]));
  const grid = h('div', { class: 'mlfit__grid4 mlcs__grid' }, ...cells);
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(h('div', { class: 'lec-controls' }, modeSeg), control, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  const label = (x, y, text, cls = '', anchor = 'middle') => s('text', { class: `mlcs__label ${cls}`, x, y, 'text-anchor': anchor }, text);

  function drawBins(counts) {
    const top = Math.max(...counts);
    const bw = (X1 - X0) / counts.length;
    const yOf = (n) => Y0 - (n / top) * (Y0 - Y1);
    counts.forEach((n, i) => {
      if (n > 0) svg.append(s('rect', { class: 'mlcs__bar', x: X0 + i * bw + (bw > 6 ? 1 : 0.3), y: yOf(n), width: Math.max(bw - (bw > 6 ? 2 : 0.6), 1), height: Y0 - yOf(n) }));
    });
    svg.append(s('line', { class: 'mlcs__axis', x1: X0, x2: X1, y1: Y0, y2: Y0 }), s('line', { class: 'mlcs__axis', x1: X0, x2: X0, y1: Y0, y2: Y1 }));
    for (let cm = 1; cm <= 7; cm++) {
      const x = X0 + ((cm * 10 - LOW) / (counts.length * state.width)) * (X1 - X0);
      if (cm * 10 - LOW <= counts.length * state.width + 1e-9) svg.append(label(x, Y0 + 18, String(cm)));
    }
    svg.append(label((X0 + X1) / 2, H - 6, T.xBins), label(X0 - 6, Y1 + 4, String(top), '', 'end'), label(X0 - 6, Y0, '0', '', 'end'));
  }

  function drawBars(base) {
    const hi = 165;
    const yOf = (v) => Y0 - ((v - base) / (hi - base)) * (Y0 - Y1);
    [{ v: MEANS.a, k: 'a', x: 150 }, { v: MEANS.b, k: 'b', x: 330 }].forEach(({ v, k, x }) => {
      svg.append(s('rect', { class: `mlcs__bar mlcs__bar--${k}`, x, y: yOf(v), width: 110, height: Y0 - yOf(v) }));
      svg.append(label(x + 55, yOf(v) - 6, v.toFixed(1)), label(x + 55, Y0 + 18, T.groups[k]));
    });
    svg.append(s('line', { class: 'mlcs__axis', x1: X0, x2: X1, y1: Y0, y2: Y0 }), s('line', { class: 'mlcs__axis', x1: X0, x2: X0, y1: Y0, y2: Y1 }));
    svg.append(label(X0 - 6, Y0, String(base), '', 'end'), label(X0 - 6, Y1 + 4, String(hi), '', 'end'));
  }

  function render() {
    modeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(T.modes)[i] === state.mode)));
    svg.replaceChildren();
    if (state.mode === 'bins') {
      input.min = 1; input.max = 30; input.value = String(state.width);
      sliderName.textContent = T.width;
      sliderValue.textContent = T.cm(state.width / 10);
      input.setAttribute('aria-valuetext', T.cm(state.width / 10));
      svg.setAttribute('aria-label', T.labelBins);
      const counts = histogram(PETALS, state.width);
      drawBins(counts);
      const tall = Math.max(...counts);
      const vals = [String(counts.length), String(tall), String(emptyInside(counts)), String(peaks(counts))];
      T.binCells.forEach((name, i) => { cellSpans[i].textContent = name; cellValues[i].textContent = vals[i]; });
      status.textContent = T.verdicts[verdict(counts)];
    } else {
      input.min = 0; input.max = 148; input.value = String(state.base);
      sliderName.textContent = T.base;
      sliderValue.textContent = String(state.base);
      input.setAttribute('aria-valuetext', String(state.base));
      svg.setAttribute('aria-label', T.labelBase);
      drawBars(state.base);
      const r = baselineStory(state.base);
      const vals = [String(state.base), `${r.seen.toFixed(2)} ×`, `${r.truth.toFixed(2)} ×`, `${r.lie.toFixed(1)} ×`];
      T.baseCells.forEach((name, i) => { cellSpans[i].textContent = name; cellValues[i].textContent = vals[i]; });
      status.textContent = T.baseStatus(r.lie, INTERVAL.low, INTERVAL.high);
    }
  }

  render();
}
