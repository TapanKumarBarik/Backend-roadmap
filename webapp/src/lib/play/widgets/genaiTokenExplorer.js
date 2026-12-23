import { h } from '../dom.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { num } from '../format.js';
import { CL100K, CORPUS, SAMPLES, measure, show, trainTokenizer } from '../traces/genaiTokens.js';

export const SHEET = 'genaib';
const T = PLAY_GENAI.tokens;
const SHOWN = 160; // tokens drawn at most; the counts always cover the whole text
const REFERENCE = { lab: 'lab', hello: 'hello', hindi: 'hindi', strawberry: 'strawberry', appleSpace: 'appleSpace' };

/** Type any text, see it cut into tokens with ids on a small byte-level vocabulary trained here, and the count against one token per byte, per character and per word. */
export function mount(body) {
  const tok = trainTokenizer();
  const state = { text: SAMPLES.lab };

  const area = h('textarea', { class: 'gb__area', rows: '3', maxlength: '600', 'aria-label': T.input, spellcheck: 'false', onInput: () => { state.text = area.value; render(); } });
  area.value = state.text;
  const presets = Object.keys(T.sampleNames).map((key) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.text = SAMPLES[key]; area.value = state.text; render(); } }, T.sampleNames[key]));
  const meters = h('dl', { class: 'gb__meters' });
  const list = h('ol', { class: 'gb__tokens', 'aria-label': T.listLabel });
  const notes = h('div', { class: 'gb__notes', role: 'status', 'aria-atomic': 'true' });
  const bars = h('div', { class: 'gb__bars' });
  const reference = h('p', { class: 'lec-step__caption' });
  const merges = h('p', { class: 'gb__hint gb__mono' });

  body.replaceChildren(
    h('p', { class: 'gb__toy' }, h('b', {}, 'Toy. '), T.toy(tok.merges.length, num([...CORPUS].length))),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.samples), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.samples }, ...presets))),
    h('label', { class: 'gb__field' }, h('span', {}, T.input), area),
    meters, list, notes, h('h4', { class: 'gb__h' }, T.compareTitle), bars, reference,
    h('h4', { class: 'gb__h' }, T.vocabTitle), h('p', { class: 'gb__hint' }, T.vocabLine(tok.merges.length, tok.size)), merges);

  merges.textContent = tok.merges.slice(0, 14).map((m) => show({ bytes: tok.bytes[m.id], text: new TextDecoder().decode(Uint8Array.from(tok.bytes[m.id])) })).join('  ');

  const meter = (label, value) => h('div', { class: 'gb__meter' }, h('dt', {}, label), h('dd', {}, value));

  function render() {
    const m = measure(tok, state.text);
    presets.forEach((b, i) => b.setAttribute('aria-pressed', String(state.text === SAMPLES[Object.keys(T.sampleNames)[i]])));
    meters.replaceChildren(meter(T.tokens, num(m.count)), meter(T.characters, num(m.chars)), meter(T.words, num(m.words)), meter(T.bytes, num(m.bytes)),
      meter(T.charsPer, m.count ? m.charsPerToken.toFixed(2) : '-'), meter(T.bytesPer, m.count ? m.bytesPerToken.toFixed(2) : '-'));

    const shown = m.tokens.slice(0, SHOWN);
    list.replaceChildren(...shown.map((t, i) => h('li', { class: `gb__tok gb__h${i % 4}${t.text == null ? ' is-byte' : ''}`, title: `bytes: ${t.bytes.join(' ')}` },
      h('span', { class: 'gb__piece' }, show(t)), h('small', { class: 'gb__id' }, String(t.id)))));
    if (m.tokens.length > SHOWN) list.append(h('li', { class: 'gb__more' }, T.more(m.tokens.length - SHOWN)));
    list.hidden = !m.tokens.length;

    const lines = [];
    if (!m.tokens.length) lines.push(h('p', { class: 'gb__hint' }, T.empty));
    else {
      lines.push(h('p', { class: 'gb__hint' }, T.spaceNote));
      if (m.cut) lines.push(h('p', { class: 'gb__hint' }, T.cutNote(m.cut)));
      if (m.roundTrip) lines.push(h('p', { class: 'gb__hint' }, T.roundTrip));
    }
    notes.replaceChildren(...lines);

    const top = Math.max(m.bytes, m.chars, m.words, m.count, 1);
    const row = (label, n, cls) => h('div', { class: `gb__bar ${cls}` }, h('span', { class: 'gb__barlabel' }, label), h('span', { class: 'gb__track', 'aria-hidden': 'true' }, h('i', { style: `width:${(n / top) * 100}%` })), h('b', { class: 'gb__mono' }, num(n)));
    bars.replaceChildren(row(T.byByte, m.bytes, ''), row(T.byChar, m.chars, ''), row(T.byToy, m.count, 'is-toy'), row(T.byWord, m.words, ''));

    const key = Object.keys(REFERENCE).find((k) => SAMPLES[k] === state.text);
    reference.textContent = key ? T.reference(CL100K[key].count, CL100K[key].note) : T.noReference;
  }
  render();
}
