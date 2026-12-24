import { h, s } from '../dom.js';
import { PLAY_GENAI_E } from '../../../config/play-genai-e.js';
import { num } from '../format.js';
import { BASES, HAND, HEAD_WIDTHS, LLAMA, TARGET_LENGTHS, TRAIN_LENGTHS, angleRows, compareWithAdded, fullTurns, headScore, headScorePaired, pairScore } from '../traces/genaiRope.js';

export const SHEET = 'genaie';
const T = PLAY_GENAI_E.rope;
const MAX_POS = 8200;
const PRESETS = [[0, 3, 0.3], [10, 13, 0.3], [100, 103, 0.3], [1000, 1003, 0.3], [0, 7, 0.3], [8000, 8007, 0.3]];
const LESSON_ROWS = [[0, 3], [10, 13], [100, 103], [1000, 1003]];
const f6 = (x) => x.toFixed(6);
const f5 = (x) => x.toFixed(5);
const f4 = (x) => x.toFixed(4);
const f3 = (x) => x.toFixed(3);
const speedText = (x) => (x < 0.001 ? x.toExponential(3) : x.toFixed(4));
const wave = (x) => num(Math.round(x));
const degrees = (v) => ((Math.atan2(v[1], v[0]) * 180) / Math.PI).toFixed(1);

/** The lesson's hand example with two sliders for the positions, a full Llama 3 8B query and key, and the angles each pair reaches when a model trained on one length runs on a longer one. */
export function mount(body) {
  const state = { m: 0, n: 3, theta: 0.3, keep: false, layout: 'halves', head: 128, base: 1, train: 1, target: 1 };

  const slider = (label, key, min, max, step, show, onChange) => {
    const value = h('b', { class: 'ge__mono' });
    const input = h('input', { type: 'range', min, max, step, value: String(state[key]), 'aria-label': label, onInput: () => onChange(Number(input.value)) });
    return { key, show, value, input, node: h('label', { class: 'ge__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sM = slider(T.m, 'm', 0, MAX_POS, 1, num, (v) => { if (state.keep) { const off = state.n - state.m; state.m = v; state.n = Math.min(MAX_POS, Math.max(0, v + off)); } else state.m = v; render(); });
  const sN = slider(T.n, 'n', 0, MAX_POS, 1, num, (v) => { state.n = v; render(); });
  const sTheta = slider(T.theta, 'theta', 0.05, 1.5, 0.05, (v) => v.toFixed(2), (v) => { state.theta = v; render(); });
  const keep = h('input', { type: 'checkbox', onChange: () => { state.keep = keep.checked; render(); } });
  const presetButtons = PRESETS.map(([m, n, theta], i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(state, { m, n, theta }); render(); } }, T.presetNames[i]));

  const svg = s('svg', { class: 'ge__plot', viewBox: '-1.5 -1.5 3 3', role: 'img', preserveAspectRatio: 'xMidYMid meet' });
  const pairLine = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const handNote = h('p', { class: 'ge__hint' });
  const addedBox = h('div', { class: 'ge__tablewrap' });

  const layoutButtons = Object.keys(T.layouts).map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm ge__wrapbtn', onClick: () => { state.layout = k; render(); } }, T.layouts[k]));
  const headFacts = h('div', { class: 'ge__facts' });
  const headLine = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const headMatches = h('p', { class: 'ge__hint' });

  const select = (label, options, key, show) => {
    const input = h('select', { class: 'lec-input ge__select', 'aria-label': label, onChange: () => { state[key] = Number(input.value); render(); } },
      ...options.map((o, i) => h('option', { value: String(key === 'head' ? o : i) }, show(o))));
    return { input, key, node: h('label', { class: 'ge__field' }, h('span', {}, label), input) };
  };
  const sHead = select(T.head, HEAD_WIDTHS, 'head', num);
  const sBase = select(T.base, BASES, 'base', num);
  const sTrain = select(T.train, TRAIN_LENGTHS, 'train', num);
  const sTarget = select(T.target, TARGET_LENGTHS, 'target', num);
  const angleBox = h('div', { class: 'ge__tablewrap' });
  const angleLine = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const ratioLine = h('p', { class: 'ge__hint' });

  body.replaceChildren(
    h('p', { class: 'ge__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('h4', { class: 'ge__h' }, T.positions),
    h('div', { class: 'ge__sliders' }, sM.node, sN.node),
    h('div', { class: 'lec-controls' }, h('label', { class: 'ge__check' }, keep, ' ', T.keep), h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'ge__row', role: 'group', 'aria-label': T.presets }, ...presetButtons))),
    h('h4', { class: 'ge__h' }, T.pairTitle), h('p', { class: 'ge__hint' }, T.pairNote),
    h('div', { class: 'ge__sliders' }, sTheta.node),
    svg, pairLine, handNote,
    h('h4', { class: 'ge__h' }, T.addedTitle), h('p', { class: 'ge__hint' }, T.addedNote), addedBox,
    h('h4', { class: 'ge__h' }, T.headTitle), h('p', { class: 'ge__hint' }, T.headNote(num(LLAMA.base))),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.layout), h('div', { class: 'ge__row', role: 'group', 'aria-label': T.layout }, ...layoutButtons))),
    headFacts, headLine, headMatches,
    h('h4', { class: 'ge__h' }, T.angleTitle), h('p', { class: 'ge__hint' }, T.angleNote),
    h('div', { class: 'ge__fields' }, sHead.node, sBase.node, sTrain.node, sTarget.node),
    angleLine, ratioLine, angleBox,
    h('p', { class: 'ge__hint' }, T.limits));

  function plot(r) {
    const arrow = (v, dashed, tip, label, dy) => [
      s('line', { x1: 0, y1: 0, x2: v[0], y2: -v[1], class: `ge__arrow${dashed ? ' is-dashed' : ''}` }),
      s('circle', { cx: v[0], cy: -v[1], r: 0.06, class: `ge__tip${tip ? ' is-hollow' : ''}` }),
      s('text', { x: v[0] + (v[0] >= 0 ? 0.09 : -0.09), y: -v[1] + dy, class: 'ge__plottext', 'text-anchor': v[0] >= 0 ? 'start' : 'end' }, label)
    ];
    svg.setAttribute('aria-label', T.plotLabel({ aq: degrees(r.rq), ak: degrees(r.rk), score: f6(r.score) }));
    svg.replaceChildren(
      s('circle', { cx: 0, cy: 0, r: 1, class: 'ge__unit' }),
      s('line', { x1: -1.45, y1: 0, x2: 1.45, y2: 0, class: 'ge__axis' }),
      s('line', { x1: 0, y1: -1.45, x2: 0, y2: 1.45, class: 'ge__axis' }),
      ...arrow(r.rq, false, false, T.plotQ, -0.08),
      ...arrow(r.rk, true, true, T.plotK, 0.2));
  }

  function render() {
    for (const sl of [sM, sN, sTheta]) { sl.value.textContent = sl.show(state[sl.key]); sl.input.value = String(state[sl.key]); sl.input.setAttribute('aria-valuetext', sl.show(state[sl.key])); }
    keep.checked = state.keep;
    presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i][0] === state.m && PRESETS[i][1] === state.n && PRESETS[i][2] === state.theta)));

    const r = pairScore(state.m, state.n, { theta: state.theta });
    plot(r);
    const v = (p) => `${f4(p[0])}, ${f4(p[1])}`;
    pairLine.textContent = T.pairLine({ angleQ: f3(r.angleQ), rq: v(r.rq), angleK: f3(r.angleK), rk: v(r.rk), score: f6(r.score), offset: r.offset, angleBetween: f3(r.angleBetween), fromOffset: f6(r.fromOffset), normRq: f6(r.normRq), normQ: f6(r.normQ) });
    handNote.textContent = state.theta === HAND.theta && r.offset === 3 ? T.handNote : '';
    handNote.hidden = !handNote.textContent;

    const addedRows = [...LESSON_ROWS.map(([m, n]) => ({ label: `(${m}, ${n})`, ...compareWithAdded(m, n), mine: false })), { label: `${T.addedYours}: (${state.m}, ${state.n})`, ...compareWithAdded(state.m, state.n), mine: true }];
    addedBox.replaceChildren(h('table', { class: 'ge__table' },
      h('thead', {}, h('tr', {}, ...T.addedHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...addedRows.map((a) => h('tr', { class: a.mine ? 'is-now' : '' }, h('th', { scope: 'row' }, a.label), h('td', {}, f6(a.rope)), h('td', {}, f6(a.added)))))));

    layoutButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(T.layouts)[i] === state.layout)));
    const hs = state.layout === 'paired' ? { ...headScore(state.m, state.n, 'interleaved'), score: headScorePaired(state.m, state.n) } : headScore(state.m, state.n, state.layout);
    headFacts.replaceChildren(fact(T.headFacts.score, f5(hs.score), T.layouts[state.layout]), fact(T.headFacts.offset, num(hs.offset), `n ${state.n} − m ${state.m}`), fact(T.headFacts.norm, f5(hs.normRq), `${f5(hs.normQ)} before`));
    headLine.textContent = T.headLine({ layout: T.layouts[state.layout].toLowerCase(), m: num(state.m), n: num(state.n), score: f5(hs.score), normQ: f5(hs.normQ), normRq: f5(hs.normRq) });
    headMatches.textContent = T.headMatches;

    sHead.input.value = String(state.head);
    sBase.input.value = String(state.base);
    sTrain.input.value = String(state.train);
    sTarget.input.value = String(state.target);
    const base = BASES[state.base];
    const train = TRAIN_LENGTHS[state.train];
    const target = TARGET_LENGTHS[state.target];
    const rows = angleRows(state.head, base, train, target);
    const turns = fullTurns(state.head, base, train);
    angleLine.textContent = T.anglesFact({ done: turns.done, pairs: turns.pairs, length: num(train), longest: wave(turns.longest) });
    ratioLine.textContent = T.anglesRatio(Math.max(1, target / train), num(train), num(target));
    angleBox.replaceChildren(h('table', { class: 'ge__table' },
      h('thead', {}, h('tr', {}, ...T.angleHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...rows.map((a) => h('tr', {},
        h('th', { scope: 'row' }, String(a.pair)), h('td', {}, speedText(a.speed)), h('td', {}, f4(a.seen)),
        h('td', {}, f4(a.asIs), h('small', { class: 'ge__tag' }, a.beyond ? ` ${T.beyond}` : ` ${T.within}`)),
        h('td', {}, f4(a.scaled)), h('td', {}, f4(a.doubled)))))));
  }
  render();
}

function fact(label, value, how) {
  return h('div', { class: 'ge__fact' }, h('span', { class: 'ge__factlabel' }, label), h('b', { class: 'ge__mono' }, value), h('small', {}, how));
}
