import { h } from '../dom.js';
import { PLAY_GENAI_X } from '../../../config/play-genai-x.js';
import { BALL_DIMS, predictedSpread, simulate, volume } from '../traces/genaiEmbConcentration.js';
import { pyFixed } from '../traces/genaiEmbMath.js';

export const SHEET = 'genaix';
const T = PLAY_GENAI_X.concentration;
const num = (x) => x.toLocaleString('en-US');
const AXIS_MAX = 3;

/** Section 4 of lesson 04: the six rows of random points and the 5-degrees-of-freedom sheet, one stop of the slider each, with the 120 distances of the first query drawn as ticks. */
export function mount(body) {
  const { rows, sheet } = simulate();
  const stops = [...rows.map((r) => ({ ...r, sheet: false })), { ...sheet, sheet: true }];
  let now = 3;
  const value = h('b', { class: 'gx__mono' });
  const slider = h('input', { type: 'range', min: '0', max: String(stops.length - 1), step: '1', 'aria-label': T.sliderLabel, onInput: () => { now = Number(slider.value); render(); } });
  const track = h('div', { class: 'gx__strip', role: 'img' });
  const extremes = h('p', { class: 'gx__hint' });
  const facts = h('div', { class: 'gx__facts' });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const tableBox = h('div', { class: 'gx__tablewrap' });
  const volumeBox = h('div', { class: 'gx__tablewrap' }, h('table', { class: 'gx__table' }, h('thead', {}, h('tr', {}, ...T.volumeHead.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, ...BALL_DIMS.map((d) => { const v = volume(d); return h('tr', {}, h('th', { scope: 'row' }, String(d)), h('td', {}, `10^${pyFixed(v.log10Ball, 1)}`), h('td', {}, `${pyFixed(v.shell, 4)}%`)); }))));

  body.append(h('p', { class: 'gx__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('label', { class: 'gx__slide' }, h('span', {}, T.sliderLabel, ': ', value), slider), result, track, extremes, facts,
    h('h4', { class: 'gx__h' }, T.tableTitle), tableBox, h('p', { class: 'gx__hint' }, T.note),
    h('h4', { class: 'gx__h' }, T.volumeTitle), volumeBox, h('p', { class: 'gx__hint' }, T.volumeNote));

  function render() {
    const s = stops[now];
    slider.value = String(now);
    value.textContent = T.stops(s.d, s.sheet);
    slider.setAttribute('aria-valuetext', T.stops(s.d, s.sheet));
    const ratios = s.first.map((x) => x / s.firstMean);
    const near = Math.min(...ratios);
    const far = Math.max(...ratios);
    track.setAttribute('aria-label', `${T.stripTitle(s.d, s.sheet)}. ${T.extremes(near, far)}`);
    track.replaceChildren(h('span', { class: 'gx__stripcap' }, T.stripLabel),
      h('span', { class: 'gx__rail' }, ...ratios.map((r) => h('i', { class: `gx__tick${r === near ? ' is-near' : r === far ? ' is-far' : ''}`, style: `left: ${(Math.min(r, AXIS_MAX) / AXIS_MAX * 100).toFixed(2)}%` }))),
      h('span', { class: 'gx__axis', 'aria-hidden': 'true' }, ...T.axis.map((t) => h('span', {}, t))));
    extremes.textContent = `${T.stripTitle(s.d, s.sheet)}. ${T.extremes(near, far)}`;
    const fact = (label, v, how) => h('p', { class: 'gx__fact' }, h('span', { class: 'gx__factlabel' }, label), h('b', {}, v), h('small', {}, how));
    facts.replaceChildren(fact(T.facts.mean, pyFixed(s.mean, 2), T.meanHow), fact(T.facts.spread, pyFixed(s.ratio, 3), T.spreadHow(s.sheet, pyFixed(predictedSpread(s.d), 3))), fact(T.facts.contrast, pyFixed(s.contrast, 2), T.contrastHow));
    result.textContent = T.caption(s.d, s.sheet, s.contrast, pyFixed(s.ratio, 3));
    tableBox.replaceChildren(h('table', { class: 'gx__table' }, h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...stops.map((r, i) => h('tr', { class: i === now ? 'is-now' : '' }, h('th', { scope: 'row' }, r.sheet ? T.sheetRow : num(r.d)), h('td', {}, pyFixed(r.mean, 2)), h('td', {}, pyFixed(r.ratio, 3)),
        h('td', {}, r.sheet ? '-' : pyFixed(predictedSpread(r.d), 3)), h('td', {}, pyFixed(r.contrast, 2)))))));
  }
  render();
}
