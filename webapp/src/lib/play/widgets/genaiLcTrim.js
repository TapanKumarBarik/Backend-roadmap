import { h, whole } from '../dom.js';
import { PLAY_GENAI_S } from '../../../config/play-genai-s.js';
import { history, label, naiveKept, orphans, pick, standIn, startsWith, trimKept } from '../traces/genaiLcTrim.js';

export const SHEET = 'genais';
const T = PLAY_GENAI_S.trim;
const MODES = ['naive', 'trim', 'own'];

/** Program 5 of lesson 02: the nine-message history cut by position, by trim_messages, or by hand, with the lesson's orphans() check and the stand-in server's refusal. */
export function mount(body) {
  const messages = history();
  const state = { mode: 'naive', k: 2, n: 5, own: new Set(messages.map((_, i) => i)) };
  const kept = () => (state.mode === 'naive' ? naiveKept(messages, state.k) : state.mode === 'trim' ? trimKept(messages, state.n) : [...state.own].sort((a, b) => a - b));

  const modeButtons = MODES.map((m) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.mode = m; render(); } }, T.modes[m]));
  const value = h('b', { class: 'gs__mono' });
  const word = h('span', {});
  const range = h('input', { type: 'range', min: '1', max: '8', step: '1', 'aria-label': T.sliderLabel, onInput: () => { const key = state.mode === 'naive' ? 'k' : 'n'; state[key] = whole(range.value, 1, key === 'k' ? 8 : 10, state[key]); render(); } });
  const slide = h('label', { class: 'gs__slide' }, h('span', {}, word, ' ', value), range);
  const ownHint = h('p', { class: 'gs__hint' }, T.ownHint);
  const checks = messages.map((m, i) => h('input', { type: 'checkbox', 'aria-label': T.pick(i, label(m)), onChange: (e) => {
    if (state.mode !== 'own') { state.own = new Set(kept()); state.mode = 'own'; }
    if (e.target.checked) state.own.add(i); else state.own.delete(i);
    render();
  } }));
  const rowEls = messages.map((m, i) => ({ status: h('span', { class: 'gs__status' }), el: null, i }));
  rowEls.forEach((r) => {
    const m = messages[r.i];
    const text = m.kind === 'Tool' ? T.rowText.Tool(m.id, m.text) : m.kind === 'AI' ? T.rowText.AI(m.calls, m.text) : T.rowText.plain(m.text);
    r.el = h('li', { class: 'gs__msg' }, checks[r.i], h('span', { class: 'gs__idx' }, String(r.i)), h('span', { class: 'gs__role' }, label(m)), h('span', { class: 'gs__what' }, text), r.status);
  });
  const ledger = h('ol', { class: 'gs__ledger', 'aria-label': T.ledgerLabel }, ...rowEls.map((r) => r.el));
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const starts = h('p', { class: 'gs__hint' });
  const refusal = h('p', { class: 'gs__verdict' });
  const tableBox = h('div', { class: 'gs__tablewrap' });

  body.append(h('p', { class: 'gs__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-field' }, h('span', {}, T.modeLabel), h('div', { class: 'lec-seg gs__segwrap', role: 'group', 'aria-label': T.modeLabel }, ...modeButtons)),
    slide, ownHint, ledger, result, starts, refusal,
    h('h4', { class: 'gs__h' }, T.tableTitle), tableBox, h('p', { class: 'gs__hint' }, T.note));

  const cellOf = (indexes) => { const list = pick(messages, indexes); return T.cell(list.length, orphans(list)); };

  function render() {
    const indexes = kept();
    const set = new Set(indexes);
    const list = pick(messages, indexes);
    const bad = orphans(list);
    modeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(MODES[i] === state.mode)));
    slide.hidden = state.mode === 'own';
    ownHint.hidden = state.mode !== 'own';
    if (state.mode !== 'own') {
      const key = state.mode === 'naive' ? 'k' : 'n';
      range.max = state.mode === 'naive' ? '8' : '10';
      range.value = String(state[key]);
      value.textContent = String(state[key]);
      word.textContent = state.mode === 'naive' ? T.sliderNaive : T.sliderTrim;
      range.setAttribute('aria-valuetext', `${state[key]}`);
    }
    // the orphan marks: a tool message in the kept list whose call is not in the AI message before it
    const flagged = new Set();
    let pending = new Set();
    for (const i of indexes) {
      const m = messages[i];
      if (m.kind === 'AI') pending = new Set(m.calls || []);
      if (m.kind === 'Tool') { if (!pending.has(m.id)) flagged.add(i); pending.delete(m.id); }
    }
    rowEls.forEach((r) => {
      const isKept = set.has(r.i);
      const isBad = flagged.has(r.i);
      r.el.className = `gs__msg${isKept ? '' : ' is-cut'}${isBad ? ' is-orphan' : ''}`;
      r.status.textContent = !isKept ? T.cut : isBad ? T.orphan(messages[r.i].id) : T.kept;
      checks[r.i].checked = isKept;
    });
    result.textContent = T.result(list.map(label), bad);
    starts.textContent = T.starts(startsWith(messages, indexes));
    refusal.textContent = bad.length ? `${T.standIn(standIn(bad))} ${T.standInNote}` : T.standIn(null);
    refusal.className = `gs__verdict ${bad.length ? 'gs__verdict--bad' : 'gs__verdict--ok'}`;
    tableBox.replaceChildren(h('table', { class: 'gs__table' }, h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...Array.from({ length: 10 }, (_, j) => {
        const size = j + 1;
        const now = (state.mode === 'naive' && state.k === size) || (state.mode === 'trim' && state.n === size);
        return h('tr', { class: now ? 'is-now' : '' }, h('th', { scope: 'row' }, String(size)), h('td', {}, size <= 8 ? cellOf(naiveKept(messages, size)) : T.cellNone), h('td', {}, cellOf(trimKept(messages, size))));
      }))));
  }
  render();
}
