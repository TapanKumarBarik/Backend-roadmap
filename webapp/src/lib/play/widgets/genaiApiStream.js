import { h, whole } from '../dom.js';
import { PLAY_GENAI_V } from '../../../config/play-genai-v.js';
import { BYTE_ROWS, PREFILL, TIMING_ROWS, timing, wire } from '../traces/genaiApiStream.js';

export const SHEET = 'genaiv';
const T = PLAY_GENAI_V.stream;
const num = (x) => x.toLocaleString('en-US');

/** Section 3 of lesson 03 with sliders for the answer length, the speed and the prefill: the wait with and without streaming along one time axis, and the bytes the stream costs. */
export function mount(body) {
  const state = { tokens: 200, rate: 20, tenths: Math.round(PREFILL * 10) };
  const slider = (label, lo, hi, step, key, show) => {
    const value = h('b', { class: 'gv__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: String(step), 'aria-label': label, onInput: () => { state[key] = whole(input.value, lo, hi, state[key]); render(); } });
    return { show() { value.textContent = show(state[key]); input.value = String(state[key]); input.setAttribute('aria-valuetext', show(state[key])); }, node: h('label', { class: 'gv__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sTokens = slider(T.tokensLabel, 10, 1000, 10, 'tokens', T.tokensValue);
  const sRate = slider(T.rateLabel, 10, 100, 10, 'rate', T.rateValue);
  const sPrefill = slider(T.prefillLabel, 0, 20, 1, 'tenths', (v) => T.prefillValue(v / 10));
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const lanes = h('div', { class: 'gv__lanes2' });
  const facts = h('div', { class: 'gv__facts' });

  const timingRows = TIMING_ROWS.map(([n, r]) => {
    const t = timing(n, r);
    const set = h('button', { type: 'button', class: 'ui-btn ui-btn--sm gv__try', onClick: () => { Object.assign(state, { tokens: n, rate: r, tenths: Math.round(PREFILL * 10) }); render(); } }, T.timingRow(n, r));
    const tr = h('tr', {}, h('th', { scope: 'row' }, set), h('td', {}, `${t.total.toFixed(2)} s`), h('td', {}, `${t.first.toFixed(2)} s`), h('td', {}, `${t.total.toFixed(2)} s`));
    return { n, r, tr };
  });
  const byteRows = BYTE_ROWS.map((n) => {
    const w = wire(n);
    return { n, tr: h('tr', {}, h('th', { scope: 'row' }, num(n)), h('td', {}, num(w.streamed)), h('td', {}, num(w.one)), h('td', {}, `${w.ratio.toFixed(1)}x`), h('td', {}, w.perToken.toFixed(0))) };
  });
  const head = (cols) => h('thead', {}, h('tr', {}, ...cols.map((t) => h('th', { scope: 'col' }, t))));

  body.append(h('p', { class: 'gv__toy' }, h('b', {}, 'Toy. '), T.toy), h('div', { class: 'gv__sliders' }, sTokens.node, sRate.node, sPrefill.node), result,
    h('h4', { class: 'gv__h' }, T.laneTitle), lanes, h('p', { class: 'gv__hint' }, T.legend), facts,
    h('h4', { class: 'gv__h' }, T.timingTitle), h('div', { class: 'gv__tablewrap' }, h('table', { class: 'gv__table' }, head(T.timingHead), h('tbody', {}, ...timingRows.map((x) => x.tr)))),
    h('h4', { class: 'gv__h' }, T.bytesTitle), h('div', { class: 'gv__tablewrap' }, h('table', { class: 'gv__table' }, head(T.bytesHead), h('tbody', {}, ...byteRows.map((x) => x.tr)))),
    h('p', { class: 'gv__hint' }, T.note));

  function render() {
    sTokens.show(); sRate.show(); sPrefill.show();
    const prefill = state.tenths / 10;
    const t = timing(state.tokens, state.rate, prefill);
    const w = wire(state.tokens);
    result.textContent = T.caption(state.tokens, state.rate, t, w);
    const lane = (id, waitShare, text) => h('div', { class: 'gv__lane2', role: 'img', 'aria-label': T.laneLabel(T.lanes[id], text) },
      h('p', { class: 'gv__lanehead' }, T.lanes[id], ' ', h('span', { class: 'gv__lanetext' }, text)),
      h('div', { class: 'gv__track' }, h('i', { class: 'gv__seg gv__seg--hidden', style: `width: ${(waitShare * 100).toFixed(3)}%` }), h('i', { class: 'gv__seg gv__seg--visible', style: `width: ${((1 - waitShare) * 100).toFixed(3)}%` })));
    lanes.replaceChildren(lane('plain', 1, T.laneText.plain(t)), lane('stream', t.first / t.total, T.laneText.stream(t)));
    const fact = (label, v, how) => h('p', { class: 'gv__fact' }, h('span', { class: 'gv__factlabel' }, label), h('b', {}, v), h('small', {}, how));
    facts.replaceChildren(fact(T.first, `${t.first.toFixed(2)} s`, T.firstHow(t)), fact(T.plain, `${t.total.toFixed(2)} s`, T.plainHow(t)), fact(T.streamed, num(w.streamed), T.streamedHow(w)), fact(T.one, num(w.one), T.oneHow(w)));
    timingRows.forEach((x) => x.tr.classList.toggle('is-now', x.n === state.tokens && x.r === state.rate && state.tenths === Math.round(PREFILL * 10)));
    byteRows.forEach((x) => x.tr.classList.toggle('is-now', x.n === state.tokens));
  }
  render();
}
