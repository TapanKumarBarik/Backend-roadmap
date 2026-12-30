import { h, whole } from '../dom.js';
import { PLAY_GENAI_Z } from '../../../config/play-genai-z.js';
import { ANSWER, DEFAULT_CONVERSATION, LESSON_CONVERSATIONS, MAX_TURNS, USER, cleanConversation, compare } from '../traces/genaiMaHandoff.js';

export const SHEET = 'genaiz';
const T = PLAY_GENAI_Z.handoff;
const fmt = (n) => n.toLocaleString('en-US');

/** Lesson 05's Program 1: what a conversation costs, in calls and in tokens read, under a sticky swarm and under a supervisor with specialists as tools. Type a conversation, one letter per turn. */
export function mount(body) {
  const state = { conv: DEFAULT_CONVERSATION, user: USER, answer: ANSWER };
  const input = h('input', { type: 'text', class: 'lec-input gz__text', value: state.conv, maxlength: String(MAX_TURNS), autocomplete: 'off', spellcheck: 'false', 'aria-label': T.textLabel, onInput: () => {
    const cleaned = cleanConversation(input.value);
    if (cleaned !== input.value) input.value = cleaned;
    state.conv = cleaned; render();
  } });
  const slider = (label, key, lo, hi, step) => {
    const value = h('b', { class: 'gz__mono' });
    const range = h('input', { type: 'range', min: String(lo), max: String(hi), step: String(step), 'aria-label': label, onInput: () => { state[key] = whole(range.value, lo, hi, state[key]); render(); } });
    return { show() { value.textContent = String(state[key]); range.value = String(state[key]); range.setAttribute('aria-valuetext', `${state[key]} tokens`); }, node: h('label', { class: 'gz__slide' }, h('span', {}, label, ' ', value), range) };
  };
  const user = slider(T.userLabel, 'user', 20, 400, 10);
  const answer = slider(T.answerLabel, 'answer', 50, 600, 10);
  const presets = LESSON_CONVERSATIONS.map((conv) => ({ conv, el: h('button', { type: 'button', class: 'ui-btn ui-btn--sm gz__mono', onClick: () => { state.conv = conv; render(); input.focus(); } }, conv) }));
  const caption = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const ledgerBox = h('div', { class: 'gz__tablewrap' });
  const tableBox = h('div', { class: 'gz__tablewrap' });

  body.append(h('p', { class: 'gz__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('label', { class: 'gz__field' }, h('span', {}, T.textLabel), input),
    h('div', { class: 'gz__btnrow', role: 'group', 'aria-label': T.presetsLabel }, h('span', { class: 'gz__hint' }, T.presetsLabel), ...presets.map((p) => p.el)),
    h('div', { class: 'gz__sliders' }, user.node, answer.node),
    caption, h('h4', { class: 'gz__h' }, T.ledgerTitle), ledgerBox, h('p', { class: 'gz__hint' }, T.ledgerNote),
    h('h4', { class: 'gz__h' }, T.tableTitle), tableBox, h('p', { class: 'gz__hint' }, T.tableNote));

  const table = (head, rows, extra = '') => h('table', { class: `gz__table ${extra}` }, h('thead', {}, h('tr', {}, ...head.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, ...rows));

  function render() {
    user.show(); answer.show();
    if (input.value !== state.conv) input.value = state.conv;
    presets.forEach((p) => p.el.setAttribute('aria-pressed', String(p.conv === state.conv)));
    const r = compare(state.conv, state.user, state.answer);
    if (!state.conv) {
      caption.textContent = T.empty;
      ledgerBox.replaceChildren();
    } else {
      caption.textContent = T.caption(state.conv, r.switches, { calls: r.swarm.calls, ctx: fmt(r.swarm.ctx) }, { calls: r.supervisor.calls, ctx: fmt(r.supervisor.ctx) }, r.ratio === null ? null : r.ratio.toFixed(1));
      ledgerBox.replaceChildren(table(T.ledgerHead, r.swarm.turns.map((t, i) => h('tr', { class: t.handed ? 'is-now' : '' },
        h('th', { scope: 'row' }, `${t.turn} ${t.topic}`), h('td', { class: 'gz__left' }, t.handed ? T.hands(t.from, t.topic) : T.answers(t.topic)),
        h('td', {}, String(t.calls)), h('td', {}, fmt(t.ctx)), h('td', {}, String(r.supervisor.turns[i].calls)), h('td', {}, fmt(r.supervisor.turns[i].ctx)))), 'gz__table--grid'));
    }
    tableBox.replaceChildren(table(T.tableHead, LESSON_CONVERSATIONS.map((conv) => {
      const c = compare(conv, state.user, state.answer);
      return h('tr', { class: conv === state.conv ? 'is-now' : '' }, h('th', { scope: 'row', class: 'gz__wrap' }, conv), h('td', {}, String(c.switches)), h('td', {}, String(c.swarm.calls)),
        h('td', {}, fmt(c.swarm.ctx)), h('td', {}, String(c.supervisor.calls)), h('td', {}, fmt(c.supervisor.ctx)));
    }), 'gz__table--grid'));
  }
  render();
}
