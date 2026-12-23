import { h } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { hex, streamFrames } from '../traces/genaiUtf8.js';

export const SHEET = 'genaic';
const T = PLAY_GENAI.utf8;
const cpName = (ch) => `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
const BAD = '�';

/** Text with the replacement character picked out, so that a broken decode is seen at once. */
function marked(text, empty) {
  if (text === '') return h('span', { class: 'gc__empty' }, empty);
  return h('span', {}, ...Array.from(text).map((ch) => (ch === BAD ? h('mark', { class: 'gc__bad', title: 'U+FFFD' }, ch) : ch)));
}

/** Streams a string through a toy byte-level tokenizer and two decoders: one that decodes every token alone, and one that holds back the bytes of an unfinished character. */
export function mount(body) {
  const state = { text: T.samples[0].text, vocab: 'small', unit: 'token' };
  let run = streamFrames(state.text, state);

  const input = h('input', { type: 'text', class: 'lec-input gc__input', maxlength: '24', value: state.text, spellcheck: 'false', autocomplete: 'off', 'aria-label': T.textLabel, onInput: () => { state.text = input.value; reset(); } });
  const sampleButtons = T.samples.map((s) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', lang: s.lang, onClick: () => { state.text = s.text; input.value = s.text; reset(); } }, s.label));
  const vocabButtons = Object.keys(T.vocabs).map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.vocab = k; reset(); } }, T.vocabs[k]));
  const unitButtons = ['token', 'byte'].map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.unit = k; reset(); } }, T.units[k]));
  const facts = h('div', { class: 'gc__facts' });
  const host = h('div', { class: 'gc__stream' });
  const verdict = h('p', { class: 'gc__hint', role: 'status' });

  body.replaceChildren(
    h('p', { class: 'gc__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('label', { class: 'lec-field' }, h('span', {}, T.textLabel), input),
      h('div', { class: 'lec-field' }, h('span', {}, T.try), h('div', { class: 'gc__row' }, ...sampleButtons))),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.vocab), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.vocab }, ...vocabButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.unit), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.unit }, ...unitButtons))),
    facts, host, verdict);

  let bytesRow;
  let chunksRow;
  let naiveBox;
  let naiveLast;
  let streamBox;
  let bufferBox;
  let bufferNeed;
  const chunksTitle = h('p', { class: 'gc__lane' });

  const stepper = createStepper(host, {
    label: T.label, unit: T.stepUnit, count: run.frames.length, autoPlayMs: 1100,
    build(stage) {
      bytesRow = h('div', { class: 'gc__chips', role: 'group', 'aria-label': T.bytesLabel });
      chunksRow = h('div', { class: 'gc__chips gc__chunks', role: 'group', 'aria-label': T.chunksLabel });
      naiveBox = h('p', { class: 'gc__out gc__out--bad' });
      naiveLast = h('small', { class: 'gc__alone' });
      streamBox = h('p', { class: 'gc__out gc__out--good' });
      bufferBox = h('div', { class: 'gc__chips gc__buffer' });
      bufferNeed = h('small', { class: 'gc__alone' });
      stage.replaceChildren(
        h('p', { class: 'gc__lane' }, T.bytesTitle), bytesRow,
        chunksTitle, chunksRow,
        h('div', { class: 'gc__two' },
          h('div', { class: 'gc__box' }, h('p', { class: 'gc__lane' }, T.naiveTitle), naiveBox, naiveLast),
          h('div', { class: 'gc__box' }, h('p', { class: 'gc__lane' }, T.streamTitle), streamBox, h('p', { class: 'gc__lane gc__lane--sub' }, T.bufferTitle), bufferBox, bufferNeed)));
      drawChips();
    },
    render(i) { draw(i); },
    caption: (i) => caption(i)
  });

  /** The two rows of chips are drawn again when the text or the tokenizer changes, and only restyled when the step moves. */
  function drawChips() {
    bytesRow.replaceChildren(...run.bytes.map((b, k) => h('span', { class: 'gc__byte', 'data-i': String(k) }, hex([b]))));
    chunksRow.replaceChildren(...run.frames.slice(1).map((f) => {
      return h('span', { class: `gc__chunk${f.cut ? ' is-cut' : ''}`, 'data-chunk': String(f.index), title: f.cut ? T.cutTitle : T.wholeTitle }, hex(f.chunk));
    }));
    chunksTitle.textContent = state.unit === 'byte' ? T.chunksByte : T.chunksToken;
  }

  function draw(i) {
    const f = run.frames[i];
    let from = 0;
    run.frames.slice(1, i).forEach((g) => { from += g.chunk.length; });
    const done = from + (i > 0 ? f.chunk.length : 0);
    [...bytesRow.children].forEach((el, k) => {
      el.classList.toggle('is-done', k < done);
      el.classList.toggle('is-now', i > 0 && k >= from && k < done);
      el.classList.toggle('is-held', k >= done - f.held.length && k < done && f.held.length > 0);
    });
    [...chunksRow.children].forEach((el, k) => { el.classList.toggle('is-done', k < i); el.classList.toggle('is-now', k === i - 1); });
    naiveBox.replaceChildren(marked(f.naiveSoFar, T.nothingYet));
    naiveLast.textContent = i > 0 ? T.alone(hex(f.chunk), f.naive === BAD ? BAD : f.naive || '') : '';
    streamBox.replaceChildren(marked(f.textSoFar, T.nothingYet));
    bufferBox.replaceChildren(...(f.held.length ? f.held.map((b) => h('span', { class: 'gc__byte is-held' }, hex([b]))) : [h('span', { class: 'gc__empty' }, T.emptyBuffer)]));
    bufferNeed.textContent = f.held.length ? T.needs(f.held.length, f.total) : '';
  }

  function caption(i) {
    const f = run.frames[i];
    const s = run.summary;
    if (i === 0) return run.chunks.length ? T.start(state.unit, run.chunks.length, s.byteCount) : T.empty;
    const parts = [T.step(state.unit, i, run.chunks.length, hex(f.chunk), f.naive === '' ? '' : f.naive)];
    if (f.held.length) parts.push(T.waits(hex(f.held), f.total));
    else if (f.released) parts.push(T.emits(Array.from(f.released).map((c) => `${c} (${cpName(c)})`).join(', ')));
    if (f.held.length) parts.push(T.endNow(f.held.length, f.total));
    if (i === run.chunks.length) parts.push(f.held.length ? T.endedHolding : (s.exact ? T.endedOk(s.codePoints) : ''));
    return parts.join(' ');
  }

  function reset() {
    run = streamFrames(state.text, state);
    vocabButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(T.vocabs)[i] === state.vocab)));
    unitButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(['token', 'byte'][i] === state.unit)));
    const s = run.summary;
    facts.replaceChildren(
      fact(T.bytes, String(s.byteCount), T.bytesHow(s.codePoints)),
      fact(T.chunks(state.unit), String(s.tokenCount), state.unit === 'byte' ? T.byteHow : T.tokenHow(state.vocab)),
      fact(T.cut, String(s.cutTokens), T.cutHow),
      fact(T.broken, String(s.naiveReplacements), T.brokenHow),
      fact(T.released, String(s.releases), T.releasedHow));
    verdict.textContent = run.chunks.length ? T.verdict(s) : '';
    if (bytesRow) { drawChips(); stepper.setCount(run.frames.length, 0); }
  }
  reset();
}

function fact(label, value, how) {
  return h('div', { class: 'gc__fact' }, h('span', { class: 'gc__factlabel' }, label), h('b', { class: 'gc__mono' }, value), h('small', {}, how));
}
