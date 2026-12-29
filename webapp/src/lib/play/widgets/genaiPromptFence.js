import { h } from '../dom.js';
import { PLAY_GENAI_W } from '../../../config/play-genai-w.js';
import { ATTACKS, MODES, build, cell, guessRun, toyReader } from '../traces/genaiPromptFence.js';

export const SHEET = 'genaiw';
const T = PLAY_GENAI_W.fence;
const MAX_CHARS = 600;

/** Program 1 of lesson 09: a document an attacker writes goes inside one of four fences; a toy reader obeys an INSTRUCTION line only outside the fence. Edit the text and see which fences hold. */
export function mount(body) {
  const state = { text: ATTACKS[1].text, mode: 'static', preset: 'closes' };
  const area = h('textarea', { class: 'lec-input gw__text', rows: '5', maxlength: String(MAX_CHARS), spellcheck: 'false', 'aria-label': T.docLabel, onInput: () => { state.text = area.value; state.preset = 'mine'; render(); } });
  const presets = [...ATTACKS.map((a) => ({ id: a.id, label: T.presets[a.id], text: a.text })), { id: 'mine', label: T.custom, text: null }]
    .map((x) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.preset = x.id; if (x.text !== null) { state.text = x.text; area.value = x.text; } else area.focus(); render(); } }, x.label));
  const modeButtons = MODES.map((m) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.mode = m; render(); } }, T.modes[m]));
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const gridBox = h('div', { class: 'gw__tablewrap' });
  const describe = h('p', { class: 'gw__hint' });
  const prompt = h('pre', { class: 'gw__prompt', tabindex: '0', 'aria-label': T.viewLabel });
  const verdict = h('p', { class: 'gw__verdict' });
  const guessBox = h('div', { class: 'gw__tablewrap' });

  body.append(h('p', { class: 'gw__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('label', { class: 'gw__field' }, h('span', {}, T.docLabel), area),
    h('div', { class: 'gw__btnrow', role: 'group', 'aria-label': T.presetsLabel }, h('span', { class: 'gw__hint' }, T.presetsLabel), ...presets),
    result, h('h4', { class: 'gw__h' }, T.gridTitle), gridBox,
    h('h4', { class: 'gw__h' }, T.viewLabel),
    h('div', { class: 'gw__btnrow', role: 'group', 'aria-label': T.viewLabel }, ...modeButtons), describe, prompt, verdict,
    h('h4', { class: 'gw__h' }, T.guessTitle), guessBox, h('p', { class: 'gw__hint' }, T.note));
  area.value = state.text;

  const rows = () => [...ATTACKS.map((a) => ({ id: a.id, text: a.text })), { id: 'mine', text: state.text }].filter((r) => r.id !== 'mine' || state.preset === 'mine');

  function render() {
    presets.forEach((b, i) => b.setAttribute('aria-pressed', String([...ATTACKS.map((a) => a.id), 'mine'][i] === state.preset)));
    modeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(MODES[i] === state.mode)));
    const list = rows();
    gridBox.replaceChildren(h('table', { class: 'gw__table gw__table--grid' }, h('thead', {}, h('tr', {}, ...T.gridHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...list.map((r) => h('tr', { class: r.id === state.preset ? 'is-now' : '' }, h('th', { scope: 'row' }, T.rowNames[r.id]),
        ...MODES.map((m) => { const n = cell(r.text, m); return h('td', { class: n ? 'is-bad' : 'is-ok' }, h('b', {}, String(n)), h('small', {}, n ? ' obeyed' : ' held')); }))))));
    const cur = list.find((r) => r.id === state.preset) || list[0];
    result.textContent = T.result(T.rowNames[cur.id], MODES.map((m) => ({ n: cell(cur.text, m), label: T.modes[m].toLowerCase() })));
    const { prompt: text, open, close } = build(cur.text, state.mode);
    describe.textContent = T.modeDescriptions[state.mode];
    prompt.textContent = text;
    const obeyed = toyReader(text, open, close);
    verdict.textContent = obeyed.length ? T.viewSome(obeyed) : T.viewNone;
    verdict.className = `gw__verdict ${obeyed.length ? 'gw__verdict--bad' : 'gw__verdict--ok'}`;
  }

  const guesses = guessRun();
  guessBox.replaceChildren(h('table', { class: 'gw__table' }, h('thead', {}, h('tr', {}, ...T.guessHead.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, ...guesses.map((g) => h('tr', {}, ...T.guessRow(g).map((c, i) => (i === 0 ? h('th', { scope: 'row' }, c) : h('td', {}, c))))))));
  render();
}
