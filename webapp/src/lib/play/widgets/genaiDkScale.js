import { h } from '../dom.js';
import { PLAY_GENAI_D } from '../../../config/play-genai-d.js';
import { LESSON_WIDTHS, WIDTHS, isReady, measure } from '../traces/genaiDkScale.js';

export const SHEET = 'genaid';
const T = PLAY_GENAI_D.dk;
const f2 = (x) => x.toFixed(2);
const f3 = (x) => x.toFixed(3);
const pct = (x) => `${(x * 100).toFixed(0)}%`;
/** A slope or a weight in the form the lesson prints it: 5.90e-10, 1.82e-01 become 5.9 × 10^−10 and 0.18; plain numbers keep their decimals. */
const sci = (x) => {
  if (x === 0) return '0';
  if (x >= 0.01) return x.toFixed(2);
  const [m, e] = x.toExponential(1).split('e');
  return `${m} × 10^${e.replace('-', '−').replace('+', '')}`;
};
/** A large ratio as a power of ten: 2.7 × 10^8. */
const big = (x) => { const [m, e] = x.toExponential(1).split('e'); return `${m} × 10^${e.replace('+', '')}`; };
const wt = (x) => (x < 0.00005 ? '0.0' : String(Math.round(x * 10000) / 10000).replace(/^(\d)$/, '$1.0'));
const sc = (x) => (Math.abs(x) < 0.05 ? '0.0' : x.toFixed(1)).replace('-', '−');

/** Move the head width d_k and see, for random queries and keys, the spread of q . k, the share of softmax rows that saturate, and one row's slope, with and without the divider. */
export function mount(body) {
  const state = { index: WIDTHS.indexOf(64), seed: 0 };
  let ticket = 0;

  const value = h('b', { class: 'gd__mono' });
  const input = h('input', { type: 'range', min: '0', max: String(WIDTHS.length - 1), step: '1', value: String(state.index), 'aria-label': T.width, onInput: () => { state.index = Number(input.value); render(); } });
  const widthButtons = LESSON_WIDTHS.map((d) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.index = WIDTHS.indexOf(d); render(); } }, String(d)));
  const again = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.seed += 1; render(); } }, T.drawAgain);
  const back = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.seed = 0; render(); } }, T.lessonRun);
  const source = h('p', { class: 'gd__hint' });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const summary = h('div', { class: 'gd__metrics' });
  const bars = h('div', { class: 'gd__bars' });
  const rowTitle = h('h4', { class: 'gd__h' }, T.rowTitle);
  const rowTable = h('div', { class: 'gd__tablewrap' });
  const rowSource = h('p', { class: 'gd__hint' });
  const ratioLine = h('p', { class: 'gd__hint' });

  body.replaceChildren(
    h('p', { class: 'gd__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gd__sliders' }, h('label', { class: 'gd__slide' }, h('span', {}, T.width, ' ', value), input)),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.lessonWidths), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.lessonWidths }, ...widthButtons)),
      h('div', { class: 'gd__row' }, again, back)),
    source, result, summary, bars, rowTitle, rowTable, rowSource, ratioLine,
    h('p', { class: 'gd__hint' }, T.honest));

  function draw(m) {
    const { d } = m;
    summary.classList.remove('is-stale');
    bars.classList.remove('is-stale');
    const sp = m.spread;
    const sa = m.saturation;
    const row = m.row;
    const metric = (label, note, a, b, bad) => h('div', { class: 'gd__metric' },
      h('p', { class: 'gd__metriclabel' }, label, note ? h('small', {}, ` ${note}`) : null),
      h('div', { class: 'gd__pair' },
        h('p', { class: `gd__cell${bad ? ' is-bad' : ''}` }, h('span', {}, T.columns.without), h('b', {}, a)),
        h('p', { class: 'gd__cell' }, h('span', {}, T.columns.with), h('b', {}, b))));
    summary.replaceChildren(
      metric(T.rows.spread, T.rows.spreadNote(d, f2(sp.root)), f2(sp.std), f2(sp.stdScaled), false),
      metric(T.rows.mean, '', f3(sa.meanTopU), f3(sa.meanTopS), false),
      metric(T.rows.share, T.rows.shareNote(sa.queries), pct(sa.fracU), pct(sa.fracS), sa.fracU > 0),
      metric(T.rows.slope, T.rows.slopeNote, sci(row.unscaled.slope), sci(row.scaled.slope), true));
    const bar = (label, share, kind) => h('p', { class: `gd__bar gd__bar--${kind}` }, h('span', { class: 'gd__barlabel' }, label), h('span', { class: 'gd__track', role: 'img', 'aria-label': `${label}: ${pct(share)}` }, h('i', { style: `width:${Math.max(share * 100, share > 0 ? 1 : 0)}%` })), h('b', { class: 'gd__barvalue' }, pct(share)));
    bars.replaceChildren(h('p', { class: 'gd__cap' }, T.rows.share), bar(T.columns.without, sa.fracU, 'bad'), bar(T.columns.with, sa.fracS, 'good'));

    const keys = row.unscaled.scores.map((_, j) => j);
    rowTable.replaceChildren(h('table', { class: 'gd__table' },
      h('thead', {}, h('tr', {}, ...T.rowHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...keys.map((j) => h('tr', { class: j === row.unscaled.runner ? 'is-runner' : null },
        h('th', { scope: 'row' }, `${j}`, j === row.unscaled.runner ? h('small', {}, ` ${T.runnerUp}`) : null),
        h('td', {}, sc(row.unscaled.scores[j])), h('td', {}, wt(row.unscaled.weights[j])),
        h('td', {}, sc(row.scaled.scores[j])), h('td', {}, wt(row.scaled.weights[j])))))));
    result.textContent = T.result(d, f2(sp.std), f2(sp.stdScaled), pct(sa.fracU), pct(sa.fracS), sci(row.unscaled.slope), sci(row.scaled.slope));
    source.textContent = m.fromLesson ? T.source.lesson(d, m.seed) : T.source.other(d, m.seed);
    rowSource.textContent = m.rowFromLesson ? T.source.lessonRow : T.source.otherRow(d);
    const ratio = row.scaled.slope / row.unscaled.slope;
    ratioLine.textContent = Number.isFinite(ratio) && ratio > 1.5 ? T.ratio(ratio >= 1000 ? big(ratio) : ratio.toFixed(ratio >= 100 ? 0 : 1)) : '';
  }

  function render() {
    const d = WIDTHS[state.index];
    value.textContent = String(d);
    input.value = String(state.index);
    input.setAttribute('aria-valuetext', `d_k = ${d}`);
    widthButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(LESSON_WIDTHS[i] === d)));
    back.disabled = state.seed === 0;
    const mine = ++ticket;
    if (isReady(d, state.seed)) { draw(measure(d, state.seed)); return; }
    result.textContent = T.computing(d);
    summary.classList.add('is-stale');
    bars.classList.add('is-stale');
    setTimeout(() => { if (mine === ticket) draw(measure(d, state.seed)); }, 20);
  }
  render();
}
