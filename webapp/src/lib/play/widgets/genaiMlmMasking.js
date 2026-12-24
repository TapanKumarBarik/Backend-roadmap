import { h } from '../dom.js';
import { numberControls, markPresets } from '../controls.js';
import { PLAY_GENAI_I } from '../../../config/play-genai-i.js';
import { BERT_RATE, LESSON_RATE, LESSON_SEED, LESSON_SENTENCE, MAX_DRAWS, STREAM_SEED, STREAM_SIZES, drawsFor, expectedScored, framed, streamCounts } from '../traces/genaiMlm.js';

export const SHEET = 'genaii';
const T = PLAY_GENAI_I.mlm;
const SEEDS = [7, 0, 1, 2, 3, 42];
const STREAM_SEEDS = [0, 1, 2, 3];
const RATES = [LESSON_RATE, BERT_RATE];

/** Choose a seed, a sentence and a rate to see which words BERT's rule chooses and what each becomes, then watch the counts over many words settle at 15% and 80/10/10. */
export function mount(body) {
  const state = { text: LESSON_SENTENCE, seed: LESSON_SEED, rate: LESSON_RATE, draws: 3, streamSeed: STREAM_SEED };

  const input = h('input', { type: 'text', class: 'lec-input gi__wide', value: state.text, maxlength: '140', autocapitalize: 'off', spellcheck: 'false', 'aria-label': T.sentence,
    onInput: () => { state.text = input.value; state.draws = 3; render(); } });
  const seedControls = numberControls(T.seed, 9999, 0, state.seed, SEEDS, T.seedTry, (n) => { state.seed = n; state.draws = 3; seedControls.input.value = String(n); render(); });
  const rateButtons = RATES.map((r) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm gi__wrap', onClick: () => { state.rate = r; state.draws = 3; render(); } }, T.rates[r]));
  const more = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.draws = Math.min(MAX_DRAWS, state.draws + 1); render(); } }, T.more);
  const reset = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.draws = 3; render(); } }, T.reset);
  const drawsBox = h('div', { class: 'gi__draws', role: 'list' });
  const legend = h('p', { class: 'gi__hint' });
  const reproduces = h('p', { class: 'gi__hint', role: 'status' });

  const streamControls = numberControls(T.streamSeed, 9999, 0, state.streamSeed, STREAM_SEEDS, null, (n) => { state.streamSeed = n; streamControls.input.value = String(n); render(); });
  const countsTable = h('table', { class: 'gi__tbl gi__counts' });
  const streamNote = h('p', { class: 'gi__hint' });
  const literal = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const lessonRun = h('p', { class: 'gi__hint' });
  const expected = h('p', { class: 'gi__hint' });

  const sec = (title, ...nodes) => h('section', { class: 'gi__sec' }, h('h4', { class: 'gi__h' }, title), ...nodes);
  body.append(h('p', { class: 'gi__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('label', { class: 'lec-field gi__fieldwide' }, h('span', {}, T.sentence), input)),
    seedControls.el,
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.rate), h('div', { class: 'lec-seg gi__segwrap', role: 'group', 'aria-label': T.rate }, ...rateButtons)),
      h('div', { class: 'lec-field' }, h('div', { class: 'lec-seg', role: 'group' }, more, reset))),
    drawsBox, legend, reproduces,
    sec(T.countsTitle, h('div', { class: 'lec-controls' }, streamControls.el), h('div', { class: 'gi__scroll' }, countsTable), literal, streamNote, lessonRun, expected));

  function draw(d, k, tokens) {
    const chips = d.inputs.map((shown, i) => {
      const s = d.scored.find((x) => x.index === i);
      const same = s && s.kind === 'random' && shown === s.word;
      return h('li', { class: `gi__tok${s ? ` is-${s.kind}` : ''}`, 'aria-label': T.chipLabel(s ? s.word : shown, shown, s ? s.kind : null, T) },
        h('b', { class: 'gi__mono' }, shown),
        s ? h('small', {}, T.kinds[s.kind]) : null,
        s && s.kind !== 'keep' && s.word !== shown ? h('small', { class: 'gi__was' }, `was ${s.word}`) : null,
        same ? h('small', { class: 'gi__was', title: T.sameTitle }, T.sameShort) : null);
    });
    return h('div', { class: 'gi__draw', role: 'listitem' },
      h('h5', { class: 'gi__drawh' }, T.drawTitle(k)),
      h('ul', { class: 'gi__toks' }, ...chips),
      h('p', { class: 'gi__hint gi__mono' }, `${T.scoredLine}: ${d.scored.length ? d.list : T.noneScored}`),
      h('p', { class: 'gi__hint' }, T.drawNote(tokens - 2, d.scored.length, state.rate)));
  }

  function render() {
    const tokens = framed(state.text);
    input.setAttribute('aria-invalid', String(tokens.length < 3));
    markPresets(seedControls, SEEDS, state.seed);
    markPresets(streamControls, STREAM_SEEDS, state.streamSeed);
    rateButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(RATES[i] === state.rate)));
    more.disabled = state.draws >= MAX_DRAWS;
    reset.disabled = state.draws === 3;
    const draws = drawsFor(tokens, state.seed, state.rate, state.draws);
    drawsBox.replaceChildren(...draws.map((d, i) => draw(d, i + 1, tokens.length)));
    legend.textContent = T.legend;
    const fromLesson = state.text.trim().toLowerCase() === LESSON_SENTENCE && state.seed === LESSON_SEED && state.rate === LESSON_RATE;
    reproduces.textContent = fromLesson ? T.reproduces : '';
    reproduces.hidden = !fromLesson;

    const runs = STREAM_SIZES.map((n) => streamCounts(n, state.streamSeed));
    const bar = (share) => h('i', { class: 'gi__bar', 'aria-hidden': 'true', style: `width:${Math.min(100, share * 100).toFixed(1)}%` });
    const cell = (n, share, of) => h('td', { class: 'gi__mono' }, h('span', { class: 'gi__n' }, T.cellCount(n)), h('span', { class: 'gi__pct' }, T.cellShare(share)), bar(of ?? share));
    countsTable.replaceChildren(
      h('thead', {}, h('tr', {}, ...T.countsHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {},
        ...runs.map((r) => h('tr', {}, h('th', { scope: 'row', class: 'gi__mono' }, r.size.toLocaleString('en-US')),
          cell(r.chosen, r.chosenShare), cell(r.masked, r.maskedShare), cell(r.random, r.randomShare), cell(r.unchanged, r.unchangedShare))),
        h('tr', { class: 'is-rule' }, h('th', { scope: 'row' }, T.expected), ...T.expectedCells.map((t) => h('td', { class: 'gi__mono' }, t)))));
    const big = runs[runs.length - 1];
    literal.textContent = T.literal(big.literalShare);
    streamNote.textContent = T.streamNote;
    lessonRun.textContent = state.streamSeed === STREAM_SEED ? T.fromLesson : '';
    lessonRun.hidden = state.streamSeed !== STREAM_SEED;
    expected.textContent = T.expectedLine(expectedScored(512).toFixed(1));
  }
  render();
}
