import { h, whole } from '../dom.js';
import { PLAY_GENAI_AA } from '../../../config/play-genai-aa.js';
import { DEFAULTS, MAX_N, NS, RECORDED, independenceFromAverage, situations } from '../traces/genaiMaVote.js';
import { pyFixed } from '../traces/genaiPromptFormat.js';

export const SHEET = 'genaiaa';
const T = PLAY_GENAI_AA.vote;
const pct = (x, d = 1) => pyFixed(100 * x, d);

/** Lesson 09: what a majority of n independent calls buys, and how that changes when questions differ in difficulty, next to the lesson's measured vote on real samples. */
export function mount(body) {
  const state = { n: 9, q: Math.round(DEFAULTS.q * 100), share: Math.round(DEFAULTS.share * 100), easy: Math.round(DEFAULTS.qEasy * 100), hard: Math.round(DEFAULTS.qHard * 100) };
  const slider = (key, label, min, max, step) => {
    const value = h('b', { class: 'gaa__mono' });
    const input = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), 'aria-label': label, onInput: () => { state[key] = whole(input.value, min, max, state[key]); refresh(); } });
    return { key, value, input, el: h('label', { class: 'gaa__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sliders = [slider('n', T.nLabel, 1, MAX_N, 2), slider('q', T.qLabel, 50, 99, 1), slider('share', T.shareLabel, 0, 100, 5), slider('easy', T.easyLabel, 50, 99, 1), slider('hard', T.hardLabel, 1, 50, 1)];
  const reset = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(state, { n: 9, q: 75, share: 70, easy: 99, hard: 20 }); refresh(); } }, T.resetLabel);
  const status = h('p', { class: 'gaa__verdict', role: 'status', 'aria-live': 'polite' });
  const head = h('tr', {});
  const tbody = h('tbody', {});

  function refresh() {
    const settings = { q: state.q / 100, share: state.share / 100, qEasy: state.easy / 100, qHard: state.hard / 100 };
    for (const s of sliders) {
      s.input.value = String(state[s.key]);
      s.value.textContent = s.key === 'n' ? String(state.n) : T.pct(state[s.key] / 100);
      s.input.setAttribute('aria-valuetext', s.key === 'n' ? `${state.n} calls` : T.pct(state[s.key] / 100));
    }
    const ns = [...NS, state.n];
    const rows = situations(ns, settings);
    head.replaceChildren(...T.head(state.n).map((t) => h('th', { scope: 'col' }, t)));
    tbody.replaceChildren(...rows.map((r) => {
      const label = r.id === 'alike' ? T.sets.alike(settings.q.toFixed(2)) : r.id === 'two' ? T.sets.two(T.pct(settings.share), settings.qEasy.toFixed(2), settings.qHard.toFixed(2), r.mean.toFixed(3)) : T.sets[r.id];
      return h('tr', {}, h('th', { scope: 'row' }, label), ...r.values.map((v, i) => h('td', { class: i === ns.length - 1 ? 'is-me' : '' }, pct(v))));
    }));
    const two = rows[3];
    status.textContent = T.caption(state.n, two.mean.toFixed(3), pct(two.values[0]), pct(two.values[ns.length - 1]));
  }

  body.append(h('p', { class: 'gaa__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gaa__sliders' }, ...sliders.map((s) => s.el)),
    h('div', { class: 'gaa__btnrow' }, reset),
    h('h4', { class: 'gaa__h' }, T.title), status,
    h('div', { class: 'gaa__tablewrap' }, h('table', { class: 'gaa__table' }, h('thead', {}, head), tbody)),
    h('p', { class: 'gaa__hint' }, T.note));
  refresh();

  const ind = independenceFromAverage(NS);
  body.append(h('h4', { class: 'gaa__h' }, T.recordedTitle),
    h('div', { class: 'gaa__tablewrap' }, h('table', { class: 'gaa__table' }, h('thead', {}, h('tr', {}, ...T.recordedHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {},
        h('tr', {}, h('th', { scope: 'row' }, T.recordedRows.independent), ...ind.map((v) => h('td', {}, pct(v)))),
        h('tr', {}, h('th', { scope: 'row' }, T.recordedRows.measured), ...NS.map((n) => h('td', { class: 'is-win' }, pct(RECORDED.majority[n]))))))),
    h('p', { class: 'gaa__hint' }, T.recordedFact(RECORDED.split), ' ', T.recordedLoss(RECORDED.passAt9, RECORDED.majorityOf9Right)));
}
