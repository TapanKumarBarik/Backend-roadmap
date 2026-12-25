import { h } from '../dom.js';
import { PLAY_GENAI_N } from '../../../config/play-genai-n.js';
import { EXAMPLES, FORMATS, decode, encode, formula, fromHex, repr, split, stepAt, toHex } from '../traces/genaiBits.js';

export const SHEET = 'genain';
const T = PLAY_GENAI_N.bits;
const KEYS = Object.keys(FORMATS);

/** Pick a format, type a number or click bits, and see the three fields, the value the formula rebuilds, and what rounding did. */
export function mount(body) {
  const state = { key: 'fp16', text: '0.1', typed: 0.1, bits: encode(0.1, 'fp16') };

  const fmtButtons = KEYS.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.key = k; state.bits = encode(state.typed ?? decode(state.bits, state.key).value, k); render(); } }, FORMATS[k].name));
  const input = h('input', { type: 'text', class: 'lec-input gn__num', inputmode: 'decimal', autocapitalize: 'off', spellcheck: 'false', value: state.text, 'aria-label': T.input, onInput: () => typed(input.value) });
  const exButtons = [
    ...EXAMPLES.map((x, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { typed(String(x)); input.value = state.text; } }, T.exampleNames[i])),
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { typed('2049'); input.value = state.text; } }, '2049'),
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => pattern('fp16', '4680') }, T.patternExample),
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => pattern('fp16', '0001') }, T.subnormalExample)
  ];
  const invalid = h('p', { class: 'gn__hint is-bad', role: 'alert', hidden: true }, T.invalid);
  const fields = h('div', { class: 'gn__fields' });
  const hex = h('p', { class: 'gn__hint gn__mono' });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const facts = h('div', { class: 'gn__facts' });
  const note = h('p', { class: 'gn__hint' });

  body.replaceChildren(
    h('p', { class: 'gn__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.format), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.format }, ...fmtButtons)),
      h('label', { class: 'lec-field' }, h('span', {}, T.input), input)),
    h('div', { class: 'lec-field' }, h('span', {}, T.examples), h('div', { class: 'lec-seg gn__segwrap', role: 'group', 'aria-label': T.examples }, ...exButtons)),
    invalid, fields, hex, result, facts, note);

  function typed(text) {
    state.text = text;
    const t = text.trim();
    const word = /^([+-]?)inf(inity)?$/i.exec(t);
    const x = word ? (word[1] === '-' ? -Infinity : Infinity) : t === '' ? NaN : Number(t);
    const ok = t !== '' && !(Number.isNaN(x) && !/^[+-]?nan$/i.test(t));
    invalid.hidden = ok;
    input.setAttribute('aria-invalid', String(!ok));
    if (!ok) return;
    state.typed = x;
    state.bits = encode(x, state.key);
    render(true);
  }

  function pattern(key, word) {
    state.key = key;
    state.bits = fromHex(word, key);
    state.typed = null;
    invalid.hidden = true;
    render();
  }

  function render(keepText) {
    const f = FORMATS[state.key];
    const d = decode(state.bits, state.key);
    if (!keepText) { state.text = Number.isFinite(d.value) ? repr(d.value) : (Number.isNaN(d.value) ? 'nan' : String(d.value)); input.value = state.text; input.setAttribute('aria-invalid', 'false'); }
    fmtButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(KEYS[i] === state.key)));
    const parts = split(state.bits, state.key);
    const offset = { sign: 0, exp: 1, man: 1 + f.ebits };
    const group = (name, bits) => h('div', { class: `gn__group gn__${name}` },
      h('span', { class: 'gn__gname' }, T.groups[name](bits.length)),
      h('div', { class: 'gn__bits', role: 'group', 'aria-label': T.groups[name](bits.length) },
        ...bits.map((b, i) => h('button', {
          type: 'button', class: `gn__bit${b ? ' is-on' : ''}`, 'aria-pressed': String(Boolean(b)),
          'aria-label': T.bitLabel(name, i + 1, bits.length, b),
          onClick: () => { state.bits = state.bits.map((v, j) => (j === offset[name] + i ? 1 - v : v)); state.typed = null; render(); }
        }, String(b)))));
    fields.replaceChildren(group('sign', parts.sign), group('exp', parts.exp), group('man', parts.man));
    hex.textContent = T.hexLine(toHex(state.bits), state.bits.length);
    const value = d.value;
    const shown = Number.isFinite(value) ? repr(value) : (Number.isNaN(value) ? 'nan' : (value > 0 ? 'inf' : '-inf'));
    result.textContent = T.result(f.name, [parts.sign, parts.exp, parts.man].map((a) => a.join('')).join(' '), formula(state.bits, state.key), shown);
    const step = stepAt(state.bits, state.key);
    const out = [];
    const fact = (label, val, how) => h('p', { class: 'gn__fact' }, h('span', { class: 'gn__factlabel' }, label), h('b', {}, val), how ? h('small', {}, how) : null);
    out.push(fact(T.stored, shown, T.kinds[d.kind]));
    if (state.typed !== null && Number.isFinite(state.typed)) {
      const err = Number.isFinite(value) ? Math.abs(state.typed - value) : null;
      out.push(fact(T.typed, repr(state.typed), err === 0 ? T.exact : null));
      out.push(fact(T.error, err === null ? T.overflow : (err === 0 ? '0' : err.toExponential(2)), err && state.typed ? T.relative((err / Math.abs(state.typed)).toExponential(2), (2 ** -(f.mbits + 1)).toExponential(2)) : null));
    } else if (state.typed === null) {
      out.push(fact(T.typed, T.byHand, T.byHandHow));
    }
    out.push(fact(T.step, step === null ? T.none : (step < 1e-4 || step >= 1e6 ? step.toExponential(3) : String(step)), step === null ? null : T.stepHow(f.mbits)));
    facts.replaceChildren(...out);
    note.textContent = T.note[state.key];
  }
  render();
}
