import { h, s, whole } from '../dom.js';
import { PLAY_GENAI_T } from '../../../config/play-genai-t.js';
import { NAME_SIZES, SUMMARISE, TURNS, WINDOWS_RUN, closedForm, messagesAt, nameTest, percent, perTurn, storedAtEnd, total } from '../traces/genaiLcMemory.js';

export const SHEET = 'genait';
const T = PLAY_GENAI_T.memory;
const num = (x) => x.toLocaleString('en-US');
const MODES = ['all', 'window', 'summarise'];

/** What a memory strategy sends to the model over twenty turns (Program 3), and, below it, which window still holds the name of Section 3 (the lab). */
export function mount(body) {
  const state = { mode: 'window', n: 6, nameN: 6, pin: false };

  const modeButtons = MODES.map((m) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.mode = m; render(); } }, T.modes[m]));
  const value = h('b', { class: 'gt__mono' });
  const range = h('input', { type: 'range', min: '1', max: '39', step: '1', 'aria-label': T.windowLabel, onInput: () => { state.n = whole(range.value, 1, 39, state.n); render(); } });
  const slide = h('label', { class: 'gt__slide' }, h('span', {}, T.windowLabel, ' ', value), range);
  const presets = h('div', { class: 'gt__btnrow', role: 'group', 'aria-label': T.presets }, h('span', { class: 'gt__hint' }, T.presets),
    ...WINDOWS_RUN.map((n) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.mode = 'window'; state.n = n; render(); } }, String(n))));
  const caption = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const chart = h('div', { class: 'gt__chart' });
  const facts = h('div', { class: 'gt__facts' });
  const extra = h('p', { class: 'gt__hint' });

  const nameValue = h('b', { class: 'gt__mono' });
  const nameRange = h('input', { type: 'range', min: '1', max: '17', step: '1', 'aria-label': T.nameLabel, onInput: () => { state.nameN = whole(nameRange.value, 1, 17, state.nameN); renderName(); } });
  const pinBox = h('input', { type: 'checkbox', id: 'gt-mem-pin', onChange: () => { state.pin = pinBox.checked; renderName(); } });
  const namePresets = h('div', { class: 'gt__btnrow', role: 'group', 'aria-label': T.namePresets }, h('span', { class: 'gt__hint' }, T.namePresets),
    ...[6, 10, 16, 17].map((n) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.nameN = n; renderName(); } }, String(n))));
  const strip = h('div', { class: 'gt__cells', role: 'group', 'aria-label': T.nameStrip });
  const nameCaption = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const nameFacts = h('div', { class: 'gt__facts' });

  body.append(h('p', { class: 'gt__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.modeLabel), h('div', { class: 'lec-seg gt__segwrap', role: 'group', 'aria-label': T.modeLabel }, ...modeButtons))),
    slide, presets, caption, facts, h('h4', { class: 'gt__h' }, T.chartTitle), chart, extra,
    h('h4', { class: 'gt__h' }, T.nameTitle), h('p', { class: 'gt__hint' }, T.nameToy),
    h('label', { class: 'gt__slide' }, h('span', {}, T.nameLabel, ' ', nameValue), nameRange), namePresets,
    h('label', { class: 'gt__check', for: 'gt-mem-pin' }, pinBox, ' ', T.pin), strip, nameCaption, nameFacts, h('p', { class: 'gt__hint' }, T.nameBoundary));

  const fact = (label, big, how) => h('p', { class: 'gt__fact' }, h('span', { class: 'gt__factlabel' }, label), h('b', {}, big), h('small', {}, how));

  function drawChart(series, dots) {
    const W = 320; const H = 160; const L = 40; const R = 8; const B = 22; const Tp = 8;
    const top = Math.max(...perTurn(), 1);
    const px = (k) => L + ((k - 1) / (TURNS - 1)) * (W - L - R);
    const py = (v) => Tp + (1 - v / top) * (H - Tp - B);
    const path = (vals) => vals.map((v, i) => `${i ? 'L' : 'M'}${px(i + 1).toFixed(1)} ${py(v).toFixed(1)}`).join(' ');
    const name = T.modes[state.mode];
    chart.replaceChildren(s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'gt__svg', role: 'img', 'aria-label': T.chartLabel(name, num(series[0]), num(series[TURNS - 1]), num(dots ? SUMMARISE.total : series.reduce((a, b) => a + b, 0))) },
      s('line', { class: 'gt__axis', x1: L, x2: W - R, y1: H - B, y2: H - B }), s('line', { class: 'gt__axis', x1: L, x2: L, y1: Tp, y2: H - B }),
      ...[1, 5, 10, 15, 20].map((k) => s('text', { class: 'gt__tick', x: px(k), y: H - 8, 'text-anchor': 'middle' }, String(k))),
      s('text', { class: 'gt__tick', x: L - 4, y: Tp + 8, 'text-anchor': 'end' }, num(top)), s('text', { class: 'gt__tick', x: L - 4, y: H - B, 'text-anchor': 'end' }, '0'),
      s('path', { class: 'gt__curve gt__curve--all', d: path(perTurn()) }),
      dots ? null : s('path', { class: 'gt__curve gt__curve--you', d: path(series) }),
      ...(dots ? Object.entries(SUMMARISE.points).map(([k, v]) => s('circle', { class: 'gt__dot', cx: px(Number(k)), cy: py(v), r: 4 })) : []),
      s('text', { class: 'gt__tick gt__tick--a', x: W - R, y: py(perTurn()[TURNS - 1]) - 5, 'text-anchor': 'end' }, T.chartAll)),
      h('p', { class: 'gt__hint' }, T.chartAxis));
  }

  function render() {
    const { mode, n } = state;
    value.textContent = T.windowValue(n);
    range.value = String(n);
    range.setAttribute('aria-valuetext', T.windowValue(n));
    slide.hidden = mode !== 'window';
    presets.hidden = mode !== 'window';
    modeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(MODES[i] === mode)));
    const all = total();
    const series = mode === 'window' ? perTurn(n) : perTurn();
    const sum = mode === 'summarise' ? SUMMARISE.total : mode === 'window' ? total(n) : all;
    const share = `${percent(sum, all)}%`;
    caption.textContent = mode === 'all' ? T.caption.all(num(all), num(closedForm(TURNS))) : mode === 'window' ? T.caption.window(n, num(sum), share, messagesAt(TURNS) > n) : T.caption.summarise(num(sum), share);
    const lastTokens = mode === 'summarise' ? SUMMARISE.points[20] : series[TURNS - 1];
    const stored = mode === 'summarise' ? SUMMARISE.stored : storedAtEnd(mode === 'window' ? n : null);
    facts.replaceChildren(fact(T.total, num(sum), T.totalHow(share)), fact(T.last, num(lastTokens), mode === 'window' ? T.lastHow(Math.min(n, messagesAt(TURNS))) : mode === 'all' ? T.lastHow(messagesAt(TURNS)) : T.dotsNote),
      fact(T.stored, String(stored), mode === 'all' ? T.storedAll : mode === 'window' ? T.storedWindow : T.storedSummary));
    drawChart(series, mode === 'summarise');
    extra.textContent = mode === 'summarise' ? T.summaryCost(SUMMARISE.summariserCalls.length, SUMMARISE.summariserCalls.join(', ')) : '';
    extra.hidden = mode !== 'summarise';
  }

  function renderName() {
    const { nameN: n, pin } = state;
    nameValue.textContent = String(n);
    nameRange.value = String(n);
    nameRange.setAttribute('aria-valuetext', String(n));
    pinBox.checked = pin;
    const r = nameTest(n, pin);
    const keptSet = new Set(r.kept);
    strip.replaceChildren(...NAME_SIZES.map((_, i) => h('span', { class: `gt__cell${keptSet.has(i) ? ' is-kept' : ' is-cut'}${i === 0 ? ' is-name' : ''}`, role: 'img', 'aria-label': T.cell(i, keptSet.has(i) ? T.kept : T.cut, i === 0) }, String(i + 1))));
    nameCaption.textContent = T.nameAnswer(r.answer, r.tokens, n, pin);
    nameFacts.replaceChildren(fact(T.answerLabel, r.answer, T.answerHow(r.remembers)), fact(T.tokensLabel, String(r.tokens), T.tokensHow(nameTest(null).tokens)));
  }

  render();
  renderName();
}
