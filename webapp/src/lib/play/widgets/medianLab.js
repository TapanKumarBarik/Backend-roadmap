import { h, s } from '../dom.js';
import { PLAY_APPROACH } from '../../../config/play-approach.js';
import { moveCost, bestTargets, meanTarget, costCurve } from '../traces/approach.js';

export const SHEET = 'approach';
const T = PLAY_APPROACH.height;
const W = 300;
const H = 96;
const PAD = { left: 8, right: 8, top: 10, bottom: 8 };

/** The total moves to bring every height to one target, as the target slides along the line: the cost bottoms out at the median, not at the average (lecture 18). */
export function mount(body) {
  let preset = T.presets[0];
  let values = preset.values;
  let low = 0;
  let high = 0;
  let best = 0;
  let mean = 0;
  let target = 0;
  let lo = 0;
  let spread = 1;
  let bars = [];
  let marker = null;
  let meanDot = null;
  let yOf = (c) => c;

  const presetButtons = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => pick(p) }, p.label));
  const slider = h('input', { type: 'range', class: 'lec-step__range', step: '1', 'aria-label': T.target });
  const out = h('output', { class: 'md__t' });
  const toMedian = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => set(low) }, T.toMedian);
  const toMean = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => set(mean) }, T.toMean);
  const list = h('div', { class: 'md__rows', role: 'group', 'aria-label': T.rows });
  const hint = h('p', { class: 'md__hint' }, T.hint);
  const curve = h('div', { class: 'md__curve' });
  const totalEl = h('b', { class: 'ar__n' });
  const note = h('p', { class: 'md__note', 'aria-live': 'polite' });
  const meanNote = h('p', { class: 'md__note md__note--quiet' });

  body.replaceChildren(
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...presetButtons))),
    h('div', { class: 'md' },
      h('div', { class: 'lec-controls' },
        h('label', { class: 'lec-field md__size' }, h('span', {}, T.target), h('span', { class: 'md__slide' }, slider, out)),
        h('div', { class: 'lec-seg', role: 'group' }, toMedian, toMean)),
      hint, list,
      h('p', { class: 'ar__meter' }, totalEl, h('span', {}, T.total)),
      curve, note, meanNote));

  const x = (t) => PAD.left + ((t - lo) / spread) * (W - PAD.left - PAD.right);

  function build() {
    const sorted = values.slice().sort((p, q) => p - q);
    lo = sorted[0];
    spread = Math.max(1, sorted[sorted.length - 1] - lo);
    ({ low, high, cost: best } = bestTargets(values));
    mean = meanTarget(values);
    slider.min = String(lo);
    slider.max = String(lo + spread);
    bars = values.map((v) => {
      const bar = h('span', { class: 'md__bar' });
      const dist = h('span', { class: 'md__d' });
      list.append(h('div', { class: 'md__row' }, h('b', { class: 'md__h' }, String(v)), h('span', { class: 'md__track' }, bar), dist));
      return { bar, dist };
    });
    const points = costCurve(values);
    const top = Math.max(1, ...points.map((p) => p.cost));
    const y = (c) => H - PAD.bottom - (c / top) * (H - PAD.top - PAD.bottom);
    yOf = y;
    marker = { line: s('line', { class: 'md__at', y1: PAD.top - 4, y2: H - PAD.bottom }), dot: s('circle', { class: 'md__dot', r: 5 }) };
    meanDot = s('circle', { class: 'md__meandot', r: 5, cx: x(mean), cy: y(moveCost(values, mean).total) });
    curve.replaceChildren(
      s('svg', { class: 'md__svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': T.curve, preserveAspectRatio: 'xMidYMid meet' },
        s('polyline', { class: 'md__line', points: points.map((p) => `${x(p.t).toFixed(1)},${y(p.cost).toFixed(1)}`).join(' ') }),
        s('line', { class: 'md__best', x1: x(low).toFixed(1), x2: x(high).toFixed(1), y1: y(best).toFixed(1), y2: y(best).toFixed(1) }),
        meanDot, marker.line, marker.dot),
      h('p', { class: 'md__axis' }, h('span', {}, T.axis.from(lo)), h('span', {}, T.axis.label), h('span', {}, T.axis.to(lo + spread))),
      h('p', { class: 'md__keys' },
        h('span', { class: 'md__key' }, h('i', { class: 'md__swatch is-now', 'aria-hidden': 'true' }), T.keys.now),
        h('span', { class: 'md__key' }, h('i', { class: 'md__swatch is-best', 'aria-hidden': 'true' }), T.keys.best),
        h('span', { class: 'md__key' }, h('i', { class: 'md__swatch is-mean', 'aria-hidden': 'true' }), T.keys.mean)));
    meanNote.textContent = `${T.best(low, high, best)} ${T.mean(mean, moveCost(values, mean).total, best)}`;
  }

  function refresh() {
    const { distances, total } = moveCost(values, target);
    out.textContent = String(target);
    slider.value = String(target);
    distances.forEach((d, i) => {
      bars[i].bar.style.width = `${((d / spread) * 100).toFixed(1)}%`;
      bars[i].dist.textContent = String(d);
    });
    totalEl.textContent = total.toLocaleString('en-US');
    const atBest = total === best;
    note.textContent = atBest ? T.atBest(best) : T.above(total - best);
    note.classList.toggle('is-best', atBest);
    const cy = yOf(total);
    marker.line.setAttribute('x1', x(target).toFixed(1));
    marker.line.setAttribute('x2', x(target).toFixed(1));
    marker.dot.setAttribute('cx', x(target).toFixed(1));
    marker.dot.setAttribute('cy', cy.toFixed(1));
    presetButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
    toMedian.setAttribute('aria-pressed', String(target >= low && target <= high));
    toMean.setAttribute('aria-pressed', String(target === mean));
  }

  function set(next) {
    target = Math.min(lo + spread, Math.max(lo, Math.round(next)));
    refresh();
  }

  function pick(next) {
    preset = next;
    values = next.values;
    list.replaceChildren();
    build();
    set(lo);
  }

  slider.addEventListener('input', () => set(Number(slider.value)));
  build();
  set(lo); // open on the lowest height, so the reader has somewhere to go
}
