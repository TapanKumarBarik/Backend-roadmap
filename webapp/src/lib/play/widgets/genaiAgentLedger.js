import { h, whole } from '../dom.js';
import { PLAY_GENAI_P } from '../../../config/play-genai-p.js';
import { history, ledger, lastN, standInReply, trimByTurns, withoutResult } from '../traces/genaiAgentLedger.js';

export const SHEET = 'genaip';
const T = PLAY_GENAI_P.ledger;
const MODES = { last: 'last', turns: 'turns' };

/** The lesson's two-turn history as a ledger: cut it to a window (the last n messages, or whole turns), and see which tool messages lose their call and which calls lose their result. */
export function mount(body) {
  const full = history();
  const state = { mode: MODES.last, n: 3, drop: false };
  const base = () => (state.drop ? withoutResult(full, 'call_2b') : full);
  const windowOf = (messages, mode, n) => (mode === MODES.last ? lastN(messages, n) : trimByTurns(messages, n));

  const modeButtons = Object.keys(MODES).map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.mode = k; render(); } }, T.modes[k]));
  const value = h('b', { class: 'gp__mono' });
  const word = h('span', {});
  const range = h('input', { type: 'range', min: '1', max: '11', step: '1', 'aria-label': T.sliderLabel, onInput: () => { state.n = whole(range.value, 1, 11, state.n); render(); } });
  const dropBox = h('input', { type: 'checkbox', id: 'gp-ledger-drop', onChange: () => { state.drop = dropBox.checked; render(); } });
  const strip = h('div', { class: 'gp__strip', role: 'group', 'aria-label': T.stripLabel });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const rows = h('ol', { class: 'gp__ledger', 'aria-label': T.ledgerLabel });
  const check = h('ul', { class: 'gp__msgs' });
  const reply = h('p', { class: 'gp__hint' });

  body.append(h('p', { class: 'gp__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.modeLabel), h('div', { class: 'lec-seg gp__segwrap', role: 'group', 'aria-label': T.modeLabel }, ...modeButtons))),
    h('label', { class: 'gp__slide' }, h('span', {}, word, ' ', value), range),
    h('label', { class: 'gp__check', for: 'gp-ledger-drop' }, dropBox, ' ', T.drop),
    h('h4', { class: 'gp__h' }, T.stripTitle), strip, result, rows,
    h('h4', { class: 'gp__h' }, T.checkTitle), check, reply, h('p', { class: 'gp__hint' }, T.note));

  const describe = (m) => {
    if (m.role === 'assistant' && m.tool_calls) return T.asks(m.tool_calls.map((c) => `${c.id} (${JSON.parse(c.function.arguments).order_id})`).join(', '));
    if (m.role === 'tool') return T.result_(m.tool_call_id, m.content);
    return `${JSON.stringify(m.content)}`;
  };

  function render() {
    const messages = base();
    const kept = windowOf(messages, state.mode, state.n);
    const keptSet = new Set(kept);
    const { problems, marks } = ledger(kept);
    const first = kept.length ? kept[0].role : null;
    value.textContent = String(state.n);
    range.value = String(state.n);
    range.setAttribute('aria-valuetext', T.sliderValue(state.mode, state.n));
    word.textContent = state.mode === MODES.last ? T.sliderLast : T.sliderTurns;
    modeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(MODES)[i] === state.mode)));
    dropBox.checked = state.drop;

    strip.replaceChildren(...Array.from({ length: 11 }, (_, k) => {
      const n = k + 1;
      const count = ledger(windowOf(messages, state.mode, n)).problems.length;
      return h('button', { type: 'button', class: `gp__chip${count ? ' is-bad' : ''}`, 'aria-pressed': String(n === state.n), 'aria-label': T.chipLabel(n, count), onClick: () => { state.n = n; render(); } }, h('b', {}, String(n)), h('small', {}, count ? T.chipBad(count) : T.chipOk));
    }));

    let w = 0;
    rows.replaceChildren(...messages.map((m, i) => {
      const isKept = keptSet.has(m);
      const mark = isKept ? marks.get(w) : null;
      if (isKept) w += 1;
      const status = !isKept ? T.cut : mark ? T[mark.kind](mark.ids.join(', ')) : T.kept;
      return h('li', { class: `gp__msg${isKept ? '' : ' is-cut'}${mark ? ` is-${mark.kind}` : ''}` },
        h('span', { class: 'gp__idx' }, String(i)), h('span', { class: 'gp__role' }, m.role), h('span', { class: 'gp__what' }, describe(m)), h('span', { class: 'gp__status' }, status));
    }));

    result.textContent = T.summary(state.mode, state.n, kept.length, messages.length, first, problems.length);
    check.replaceChildren(...(problems.length ? problems.map((p) => h('li', {}, p)) : [h('li', {}, T.noProblems)]));
    reply.textContent = T.standIn(standInReply(problems), problems.length > 1);
  }
  render();
}
