import { h, whole } from '../dom.js';
import { numberControls, markPresets } from '../controls.js';
import { num } from '../format.js';
import { PLAY_GENAI_I } from '../../../config/play-genai-i.js';
import { LESSON_DOCUMENTS, LESSON_HELD_OUT, LESSON_SEED, LESSON_SENTENCE, LESSON_TOKENS, LESSON_TRAIN, causalPairs, corpusCounts, leakDemo, maskedPair, wordsOf } from '../traces/genaiPairs.js';

export const SHEET = 'genaii';
const T = PLAY_GENAI_I.pairs;
const SEEDS = [3, 0, 1, 2, 4, 5];
const PRESETS = [['cat', LESSON_SENTENCE], ['held', LESSON_HELD_OUT.join(' ')]];
const f3 = (x) => (x === null ? '–' : x.toFixed(3));

/** Type a sentence and see the (input, target) pairs the two pretraining objectives make from it, where the loss counts, how many free labels a corpus gives, and the label-shift bug. */
export function mount(body) {
  const state = { text: LESSON_SENTENCE, seed: LESSON_SEED, documents: LESSON_DOCUMENTS, tokens: LESSON_TOKENS, held: 'lesson' };

  const input = h('input', { type: 'text', class: 'lec-input gi__wide', value: state.text, maxlength: '90', autocapitalize: 'off', spellcheck: 'false', 'aria-label': T.sentence,
    onInput: () => { state.text = input.value; render(); } });
  const presetButtons = PRESETS.map(([key, text]) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm gi__wrap', title: T.presetNotes[key], onClick: () => { state.text = text; input.value = text; render(); } }, T.presets[key]));
  const summary = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const causalList = h('div', { class: 'gi__pairs', role: 'table', 'aria-label': T.causalTitle });
  const causalNote = h('p', { class: 'gi__hint' });
  const causalCells = h('div', { class: 'gi__cells', role: 'list', 'aria-label': T.positionTitle });
  const seedControls = numberControls(T.seed, 999, 0, state.seed, SEEDS, T.seedTry, (n) => { state.seed = n; seedControls.input.value = String(n); render(); });
  const maskedLine = h('p', { class: 'gi__hint gi__mono' });
  const maskedCells = h('div', { class: 'gi__cells', role: 'list', 'aria-label': T.positionTitle });
  const maskedNote = h('p', { class: 'gi__hint' });

  const docInput = h('input', { type: 'number', class: 'lec-input gi__num', min: '1', max: '100000000', value: String(state.documents), inputmode: 'numeric', 'aria-label': T.documents,
    onInput: () => { const n = whole(docInput.value, 1, 100000000, null); if (docInput.value !== '' && n != null) { state.documents = n; render(); } } });
  const tokInput = h('input', { type: 'number', class: 'lec-input gi__num', min: '1', max: '1000000', value: String(state.tokens), inputmode: 'numeric', 'aria-label': T.tokens,
    onInput: () => { const n = whole(tokInput.value, 1, 1000000, null); if (tokInput.value !== '' && n != null) { state.tokens = n; render(); } } });
  const corpusRows = h('div', { class: 'gi__rows' });
  const corpusLine = h('p', { class: 'gi__hint' });

  const heldButtons = Object.keys(T.heldOptions).map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm gi__wrap', onClick: () => { state.held = k; render(); } }, T.heldOptions[k]));
  const bugIntro = h('p', { class: 'gi__hint' });
  const bugTable = h('table', { class: 'gi__tbl' });
  const unseen = h('p', { class: 'gi__hint' });
  const lossTable = h('table', { class: 'gi__tbl gi__losses' });
  const verdict = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  const sec = (title, ...nodes) => h('section', { class: 'gi__sec' }, h('h4', { class: 'gi__h' }, title), ...nodes);
  body.append(h('p', { class: 'gi__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('label', { class: 'lec-field gi__fieldwide' }, h('span', {}, T.sentence), input),
      h('div', { class: 'lec-field' }, h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.presetsLabel }, ...presetButtons))),
    summary,
    sec(T.causalTitle, causalList, causalNote, causalCells),
    sec(T.maskedTitle, seedControls.el, maskedLine, maskedCells, maskedNote),
    sec(T.corpusTitle,
      h('div', { class: 'lec-controls' }, h('label', { class: 'lec-field' }, h('span', {}, T.documents), docInput), h('label', { class: 'lec-field' }, h('span', {}, T.tokens), tokInput)),
      corpusRows, corpusLine),
    sec(T.bugTitle, bugIntro, h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.heldTitle), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.heldTitle }, ...heldButtons))),
      h('div', { class: 'gi__scroll' }, bugTable), unseen, h('div', { class: 'gi__scroll' }, lossTable), verdict, h('p', { class: 'gi__hint' }, T.reading)));

  function cell(top, bottom, cls = '') {
    return h('div', { class: `gi__cell${cls}`, role: 'listitem' }, h('b', { class: 'gi__mono' }, top), h('span', {}, bottom));
  }

  function render() {
    const words = wordsOf(state.text);
    input.setAttribute('aria-invalid', String(words.length < 2));
    presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(state.text.trim().toLowerCase() === PRESETS[i][1])));
    const pairs = causalPairs(words);
    summary.textContent = words.length < 2 ? T.tooShort : T.summary(words.length, pairs.length);

    causalList.replaceChildren(pairs.length
      ? h('div', { class: 'gi__prow gi__phead', role: 'row' }, ...T.pairHead.map((t) => h('span', { role: 'columnheader' }, t)))
      : null, ...pairs.map((p) => h('div', { class: 'gi__prow', role: 'row' }, h('span', { class: 'gi__mono', role: 'cell' }, p.context.join(' ')), h('b', { class: 'gi__mono', role: 'cell' }, `→ ${p.target}`))));
    causalNote.textContent = words.length ? T.causalNote(words.length) : '';
    causalCells.replaceChildren(...words.map((w, i) => cell(w, T.causalCell(i + 1 < words.length ? words[i + 1] : null), i + 1 < words.length ? ' is-scored' : '')));

    markPresets(seedControls, SEEDS, state.seed);
    const m = maskedPair(words, state.seed);
    maskedLine.textContent = m ? T.maskedLine(m.masked.join(' '), m.target, state.seed, m.position, words.length) : '';
    maskedCells.replaceChildren(...(m ? m.masked.map((w, i) => cell(w, T.maskedCell(i === m.position, m.target), i === m.position ? ' is-scored' : '')) : []));
    maskedNote.textContent = words.length ? T.maskedNote : '';

    const c = corpusCounts(state.documents, state.tokens);
    corpusRows.replaceChildren(...[['human', c.humanLabels], ['causal', c.causal], ['masked', c.masked]].map(([k, v]) => h('p', { class: 'gi__row' }, h('span', {}, T.corpusRows[k]), h('b', { class: 'gi__mono' }, num(v)))));
    corpusLine.textContent = T.corpusLine(Number((c.causal / c.humanLabels).toFixed(0)).toLocaleString('en-US'));

    const typed = state.held === 'typed';
    heldButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(T.heldOptions)[i] === state.held)));
    const held = typed ? words : LESSON_HELD_OUT;
    const d = leakDemo(held);
    bugIntro.textContent = T.bugIntro(LESSON_TRAIN.length, d.V, d.blind.toFixed(3));
    bugTable.replaceChildren(
      h('thead', {}, h('tr', {}, ...T.bugHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...d.rows.map((r) => h('tr', {},
        h('td', { class: 'gi__mono' }, r.input), h('td', { class: 'gi__mono' }, r.correctTarget ?? T.noTarget), h('td', { class: 'gi__mono' }, f3(r.correctLoss)),
        h('td', { class: 'gi__mono' }, r.bugTarget), h('td', { class: 'gi__mono' }, f3(r.bugLoss))))));
    unseen.textContent = d.unseen.length ? T.unseen(d.unseen) : '';
    unseen.hidden = !d.unseen.length;
    lossTable.replaceChildren(
      h('thead', {}, h('tr', {}, ...T.lossHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {},
        h('tr', {}, h('th', { scope: 'row' }, T.lossRows.shifted), h('td', { class: 'gi__mono' }, f3(d.shifted.train)), h('td', { class: 'gi__mono' }, f3(d.shifted.held))),
        h('tr', { class: 'is-bug' }, h('th', { scope: 'row' }, T.lossRows.unshifted), h('td', { class: 'gi__mono' }, f3(d.unshifted.train)), h('td', { class: 'gi__mono' }, f3(d.unshifted.held)))));
    const t = (x) => (x === null ? T.heldNone : x.toFixed(3));
    verdict.textContent = d.shifted.held === null ? T.verdictOne : T.verdict({ shifted: { train: t(d.shifted.train), held: t(d.shifted.held) }, unshifted: { train: t(d.unshifted.train), held: t(d.unshifted.held) } });
  }
  render();
}
