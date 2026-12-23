import { h } from '../dom.js';
import { PLAY_GENAI_F } from '../../../config/play-genai-f.js';
import { MODES, SETS, SET_KEYS, compare, countDistinct, factorial } from '../traces/genaiPosition.js';

export const SHEET = 'genaif';
const T = PLAY_GENAI_F.position;
const f3 = (x) => (Math.abs(x) < 0.0005 ? '0.000' : x.toFixed(3)).replace('-0.000', '0.000');
const vec = (v) => `[${v.map((t) => t.toFixed(3).replace(/^-0\.000$/, '0.000')).join(', ')}]`;
const gapText = (g) => (g < 1e-9 ? (g === 0 ? '0.0e+00' : g.toExponential(1)) : g.toFixed(3));

/** Pick a sentence, reorder its words, and choose what the attention layer is given: the words come out as the same vectors in a different order (equivariance), or really change. */
export function mount(body) {
  const state = { set: 'three', mode: 'bare', k: 0, seed: 7 };
  const total = () => factorial(SETS[state.set].words.length);

  const setButtons = SET_KEYS.map((key) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.set = key; state.k = Math.min(state.k, total() - 1); render(); } }, T.sets[key]));
  const modeButtons = MODES.map((key) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm gf__wrap', onClick: () => { state.mode = key; render(); } }, T.modes[key]));
  const setNote = h('p', { class: 'gf__hint' });
  const modeNote = h('p', { class: 'gf__hint' });
  const slider = h('input', { type: 'range', min: '1', step: '1', value: '1', 'aria-label': T.slider, onInput: () => { state.k = Number(slider.value) - 1; render(); } });
  const sliderValue = h('b', { class: 'gf__mono' });
  const chips = h('p', { class: 'gf__chips', 'aria-label': T.order });
  const cards = h('div', { class: 'gf__cards', role: 'list', 'aria-label': T.head });
  const verdict = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const countBox = h('div', { class: 'gf__counts', role: 'table', 'aria-label': T.countTitle });
  const countLine = h('p', { class: 'gf__hint' });
  const button = (label, onClick) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick }, label);

  body.append(
    h('p', { class: 'gf__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.sentence), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.sentence }, ...setButtons))),
    setNote,
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.layer), h('div', { class: 'lec-seg gf__segwrap', role: 'group', 'aria-label': T.layer }, ...modeButtons))),
    modeNote,
    h('div', { class: 'gf__orderbar' },
      h('label', { class: 'gf__slide' }, h('span', {}, T.order, ' ', sliderValue), slider),
      h('div', { class: 'gf__quick' },
        button(T.written, () => { state.k = 0; render(); }),
        button(T.reverse, () => { state.k = total() - 1; render(); }),
        button(T.shuffle, () => { state.seed = (state.seed * 1103515245 + 12345) % 2147483648; state.k = (state.k + 1 + (state.seed >> 8) % (total() - 1)) % total(); render(); }))),
    chips,
    h('h4', { class: 'gf__h' }, T.head), cards, verdict,
    h('h4', { class: 'gf__h' }, T.countTitle), h('p', { class: 'gf__hint' }, T.countNote), countBox, countLine, h('p', { class: 'gf__hint' }, T.lessonHint));

  function render() {
    const set = SETS[state.set];
    const n = total();
    SET_KEYS.forEach((key, i) => setButtons[i].setAttribute('aria-pressed', String(key === state.set)));
    MODES.forEach((key, i) => modeButtons[i].setAttribute('aria-pressed', String(key === state.mode)));
    setNote.textContent = T.setNotes[state.set];
    modeNote.textContent = T.modeNotes[state.mode];
    slider.max = String(n);
    slider.value = String(state.k + 1);
    slider.setAttribute('aria-valuetext', T.orderOf(state.k + 1, n));
    sliderValue.textContent = T.orderOf(state.k + 1, n);

    const result = compare(state.set, state.k, state.mode);
    const words = 'sentence' in result ? result.sentence : set.words;
    chips.replaceChildren(h('span', { class: 'gf__sr' }, T.sentenceNow(words)), ...words.map((w, i) => h('span', { class: `gf__chip gf__w${set.words.indexOf(w)}`, 'aria-hidden': 'true' }, h('small', {}, String(i + 1)), w)));

    if ('error' in result) {
      cards.replaceChildren();
      verdict.textContent = T.verdictError(result.error);
      verdict.classList.add('is-bad');
    } else {
      verdict.classList.remove('is-bad');
      cards.replaceChildren(...result.rows.map((r) => h('div', { class: `gf__card${r.gap < 1e-9 ? ' is-same' : ' is-diff'}`, role: 'listitem' },
        h('p', { class: 'gf__cardhead' }, h('span', { class: `gf__chip gf__w${r.was}` }, r.word), h('span', { class: 'gf__hint' }, T.wasAt(r.was, r.at)),
          h('b', { class: 'gf__tag' }, r.gap < 1e-9 ? T.same : T.differs(gapText(r.gap)))),
        h('p', { class: 'gf__line' }, h('span', {}, T.before), h('code', {}, vec(r.before))),
        h('p', { class: 'gf__line' }, h('span', {}, T.after), h('code', {}, vec(r.after))))));
      const changed = result.rows.filter((r) => r.gap >= 1e-9).length;
      verdict.textContent = state.k === 0 ? T.verdictSameWritten
        : result.same ? T.verdictSame(gapText(result.wordGap), gapText(result.pooledGap))
          : T.verdictDiffers(changed, result.rows.length, gapText(result.wordGap), f3(result.pooledGap));
    }

    countBox.replaceChildren(h('div', { class: 'gf__crow gf__chead', role: 'row' }, ...T.countHead.map((t) => h('span', { role: 'columnheader' }, t))),
      ...MODES.map((mode) => {
        const c = countDistinct(state.set, mode);
        return h('div', { class: `gf__crow${mode === state.mode ? ' is-chosen' : ''}`, role: 'row' },
          h('span', { role: 'cell' }, T.modes[mode]),
          h('b', { class: 'gf__mono', role: 'cell' }, 'error' in c ? T.countError : String(c.distinct)),
          h('span', { class: 'gf__mono', role: 'cell' }, String(c.total)));
      }));
    const c = countDistinct(state.set, state.mode);
    countLine.textContent = 'error' in c ? `${T.modes[state.mode]}: ${c.error}.` : T.countLine(T.modes[state.mode], c.distinct, c.total);
  }
  render();
}
