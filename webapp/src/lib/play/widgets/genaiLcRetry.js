import { h, whole } from '../dom.js';
import { PLAY_GENAI_S } from '../../../config/play-genai-s.js';
import { DEFAULTS, PRESETS, RECORDED, ladder, maxRequests, recordedFor, worstOf } from '../traces/genaiLcRetry.js';

export const SHEET = 'genais';
const T = PLAY_GENAI_S.retry;
const num = (x) => x.toLocaleString('en-US');
const KEYS = [{ key: 'sdk', label: T.sdk }, { key: 'framework', label: T.framework }, { key: 'worker', label: T.worker }];
const same = (a, b) => a.sdk === b.sdk && a.framework === b.framework && a.worker === b.worker;

/** Program 2 of lesson 00 with a slider per layer (SDK, with_retry, worker): the requests one failing call can send, the worst wall time, and Program 1's recorded run beside it. */
export function mount(body) {
  const state = { ...DEFAULTS };
  const rows = KEYS.map(({ key, label }) => {
    const value = h('b', { class: 'gs__mono' });
    const input = h('input', { type: 'range', min: '1', max: '6', step: '1', 'aria-label': label, onInput: () => { state[key] = whole(input.value, 1, 6, state[key]); render(); } });
    return { key, value, input, node: h('label', { class: 'gs__slide' }, h('span', {}, label, ' ', value), input) };
  });
  const presets = PRESETS.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(state, p.attempts); render(); } }, T.presets[p.id]));
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const facts = h('div', { class: 'gs__facts' });
  const ladderBox = h('div', { class: 'gs__tablewrap' });
  const recordedBox = h('div', { class: 'gs__tablewrap' });
  const match = h('p', { class: 'gs__hint' });

  body.append(h('p', { class: 'gs__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gs__btnrow', role: 'group', 'aria-label': T.presetsLabel }, h('span', { class: 'gs__hint' }, T.presetsLabel), ...presets),
    h('div', { class: 'gs__sliders' }, ...rows.map((r) => r.node)), result, facts,
    h('h4', { class: 'gs__h' }, T.ladderTitle), ladderBox,
    h('h4', { class: 'gs__h' }, T.recordedTitle), recordedBox, match, h('p', { class: 'gs__hint' }, T.note));

  function render() {
    for (const r of rows) { r.value.textContent = String(state[r.key]); r.input.value = String(state[r.key]); r.input.setAttribute('aria-valuetext', `${state[r.key]} attempts`); }
    presets.forEach((b, i) => b.setAttribute('aria-pressed', String(same(PRESETS[i].attempts, state))));
    const requests = maxRequests(state);
    const { seconds } = worstOf(state);
    result.textContent = T.caption(state, requests, seconds);
    const fact = (label, value, how) => h('p', { class: 'gs__fact' }, h('span', { class: 'gs__factlabel' }, label), h('b', {}, value), h('small', {}, how));
    facts.replaceChildren(fact(T.requests, num(requests), T.requestsHow(state, requests)), fact(T.wall, `${num(Number(seconds.toFixed(1)))} s`, T.wallHow));
    ladderBox.replaceChildren(h('table', { class: 'gs__table' }, h('thead', {}, h('tr', {}, ...T.ladderHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...ladder(state).map((l) => h('tr', {}, h('th', { scope: 'row' }, T.layers[l.layer]), h('td', {}, String(l.attempts)), h('td', {}, num(l.below)))))));
    const hit = recordedFor(state);
    recordedBox.replaceChildren(h('table', { class: 'gs__table' }, h('thead', {}, h('tr', {}, ...T.recordedHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...RECORDED.map((r) => h('tr', { class: hit.includes(r) ? 'is-now' : '' }, h('th', { scope: 'row' }, r.label), h('td', {}, String(r.requests)), h('td', {}, T.recordedSeconds(r.seconds)))))));
    match.textContent = hit.length ? T.recordedMatch(hit) : T.recordedNone;
  }
  render();
}
