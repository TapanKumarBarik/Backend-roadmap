import { h } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { CORPORA, encodeWord, fewestTokens, mergesOf, train, vocabAfter } from '../traces/genaiBpe.js';

export const SHEET = 'genaib';
const T = PLAY_GENAI.bpe;
const KEYS = Object.keys(CORPORA);
const TIES = /** @type {Array<'first' | 'smallest' | 'largest'>} */ (['first', 'smallest', 'largest']);
const tieOf = (key) => /** @type {'first' | 'smallest' | 'largest'} */ (CORPORA[key].tie);
const label = (pair) => `${pair[0]} + ${pair[1]}`;

/** Step through BPE training on a small corpus: the pair counts that decide each merge, the corpus after it, the vocabulary, and the merges replayed on a word of your own. */
export function mount(body) {
  const state = { corpus: 'walkthrough', tie: tieOf('walkthrough'), index: 0, word: CORPORA.walkthrough.replay, reverse: false };
  let run = trainRun();

  function trainRun() {
    const c = CORPORA[state.corpus];
    return train(c.words, { tie: state.tie, endMarker: c.endMarker, maxMerges: c.limit, minCount: c.minCount ?? 1 });
  }

  const corpusButtons = KEYS.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm gb__wrap', onClick: () => { state.corpus = k; state.tie = tieOf(k); state.word = CORPORA[k].replay; wordInput.value = state.word; refresh(); } }, T.corpora[k]));
  const tieButtons = TIES.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.tie = k; refresh(); } }, T.ties[k]));
  const lessonRule = h('p', { class: 'gb__hint' });
  const title = h('h4', { class: 'gb__steptitle' });
  const table = h('div', { class: 'gb__pairs', role: 'table', 'aria-label': T.countsTitle });
  const tableNote = h('p', { class: 'gb__hint' });
  const corpusBox = h('div', { class: 'gb__corpus', tabindex: '0', role: 'group', 'aria-label': T.corpusWords });
  const tokensLine = h('p', { class: 'gb__hint gb__mono' });
  const vocabBox = h('div', { class: 'gb__vocab' });
  const vocabLine = h('p', { class: 'gb__hint gb__mono' });
  const wordInput = h('input', { type: 'text', class: 'lec-input gb__word', maxlength: '24', value: state.word, 'aria-label': T.replayInput, autocapitalize: 'off', spellcheck: 'false', onInput: () => { state.word = wordInput.value.toLowerCase().replace(/[^a-z]/g, ''); renderReplay(); } });
  const reverse = h('input', { type: 'checkbox', onChange: () => { state.reverse = reverse.checked; renderReplay(); } });
  const replay = h('div', { class: 'gb__replay', role: 'status', 'aria-atomic': 'true' });
  const replayLine = h('p', { class: 'gb__hint' });

  const wrap = (t, node) => h('section', { class: 'gb__sec' }, h('h4', { class: 'gb__h' }, t), node);
  body.append(h('p', { class: 'gb__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.corpus), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.corpus }, ...corpusButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.tie), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.tie }, ...tieButtons))), lessonRule);

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: run.steps.length + 1,
    build(stage) { stage.replaceChildren(title, h('div', { class: 'gb__cols' }, wrap(T.countsTitle, h('div', {}, table, tableNote)), wrap(T.corpusNow, h('div', {}, corpusBox, tokensLine))), wrap(T.vocabTitle, h('div', {}, vocabBox, vocabLine))); },
    render(i) { state.index = i; renderStep(); },
    caption(i) { return captionFor(i); }
  });

  body.append(h('section', { class: 'gb__sec gb__replaysec' }, h('h4', { class: 'gb__h' }, T.replayTitle),
    h('div', { class: 'lec-controls' }, h('label', { class: 'lec-field' }, h('span', {}, T.replayInput), wordInput), h('label', { class: 'gb__check' }, reverse, ' ', T.reverse)),
    replay, replayLine));

  function captionFor(i) {
    const c = CORPORA[state.corpus];
    if (i === 0) return `${T.startCaption(run.initial.corpus.length, run.initial.tokens)} ${c.endMarker ? T.endMarkerNote : T.noMarkerNote}`;
    const s = run.steps[i - 1];
    return `${T.stepCaption(s.rank, s.pair, s.count, s.tied, state.tie, T.ties)}${s.tokens === run.initial.corpus.reduce((n, w) => n + w.freq, 0) ? ` ${T.doneCaption(s.rank)}` : ''}`;
  }

  function renderStep() {
    const i = state.index;
    const step = i ? run.steps[i - 1] : null;
    const prev = i > 1 ? run.steps[i - 2] : null;
    title.textContent = i ? `${T.unit} ${i}: ${label(step.pair)} → ${step.token}` : T.startTitle;
    const rows = i ? step.table : [];
    table.replaceChildren(...(rows.length
      ? [h('div', { class: 'gb__prow gb__phead', role: 'row' }, ...T.pairsHead.map((t) => h('span', {}, t))), ...rows.map((r) => {
        const chosen = r.pair[0] === step.pair[0] && r.pair[1] === step.pair[1];
        const tied = r.count === step.count;
        return h('div', { class: `gb__prow${chosen ? ' is-chosen' : ''}${tied && !chosen ? ' is-tied' : ''}`, role: 'row' },
          h('b', { class: 'gb__mono' }, label(r.pair), chosen ? h('small', {}, ` ${T.winner}`) : tied ? h('small', {}, ` ${T.tiedMark}`) : null),
          h('span', { class: 'gb__bartrack', 'aria-hidden': 'true' }, h('i', { style: `width:${(r.count / step.table[0].count) * 100}%` })),
          h('span', { class: 'gb__mono gb__strong' }, String(r.count)));
      })]
      : [h('p', { class: 'gb__hint' }, T.noCounts)]));
    tableNote.textContent = i ? T.morePairs(step.pairs) : '';
    tableNote.hidden = !i;
    const corpus = i ? step.corpus : run.initial.corpus;
    corpusBox.replaceChildren(...corpus.map(({ symbols, freq }) => h('div', { class: 'gb__word-row' }, h('span', { class: 'gb__freq gb__mono' }, `${freq}×`),
      h('span', { class: 'gb__syms' }, ...symbols.map((s) => h('span', { class: `gb__sym${i && s === step.token ? ' is-new' : ''}` }, s))))));
    tokensLine.textContent = T.tokensNow(i ? step.tokens : run.initial.tokens, i ? (prev ? prev.tokens : run.initial.tokens) : null);
    const learned = run.steps.slice(0, i);
    vocabBox.replaceChildren(...run.base.map((s) => h('span', { class: 'gb__entry' }, s)), ...learned.map((s, k) => h('span', { class: `gb__entry is-merge${k === i - 1 ? ' is-new' : ''}` }, s.token)));
    vocabLine.textContent = T.vocabLine(run.base.length, i, run.base.length + i);
    renderReplay();
  }

  function renderReplay() {
    const c = CORPORA[state.corpus];
    const word = state.word;
    wordInput.setAttribute('aria-invalid', String(!word));
    const learned = run.steps.slice(0, state.index);
    const merges = state.reverse ? [...mergesOf(learned)].reverse() : mergesOf(learned);
    if (!word) { replay.replaceChildren(h('p', { class: 'gb__hint' }, T.badWord)); replayLine.textContent = ''; return; }
    const r = encodeWord(word, merges, c.endMarker);
    const chips = (tokens) => h('span', { class: 'gb__syms' }, ...tokens.map((s) => h('span', { class: 'gb__sym' }, s)));
    const lines = [h('div', { class: 'gb__rline' }, h('b', { class: 'gb__mono' }, T.replayStart), chips(r.start))];
    for (const t of r.trace) lines.push(h('div', { class: 'gb__rline' }, h('b', { class: 'gb__mono' }, T.replayRule(t.rank, t.pair)), chips(t.tokens)));
    if (!r.trace.length) lines.push(h('p', { class: 'gb__hint' }, T.replayNone));
    lines.push(h('div', { class: 'gb__rline is-final' }, h('b', { class: 'gb__mono' }, T.replayFinal), chips(r.tokens)));
    replay.replaceChildren(...lines);
    const vocab = vocabAfter(run.base, run.steps, state.index);
    const best = fewestTokens(word + (c.endMarker || ''), vocab);
    replayLine.textContent = Number.isFinite(best) && !state.reverse ? T.greedyLine(r.tokens.length, best) : (state.reverse ? T.reverseNote : '');
  }

  function refresh() {
    run = trainRun();
    corpusButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(KEYS[i] === state.corpus)));
    tieButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(TIES[i] === state.tie)));
    lessonRule.textContent = T.lessonRule(T.ties[CORPORA[state.corpus].tie]);
    stepper.setCount(run.steps.length + 1, Math.min(state.index, run.steps.length));
  }
  refresh();
}
