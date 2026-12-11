import { h } from '../dom.js';
import { PLAY_STRINGS } from '../../../config/play-strings.js';
import { charTable } from '../traces/strings.js';

export const SHEET = 'strings';
const T = PLAY_STRINGS.codes;

/** Each character of a text as its ASCII code and its bits, and what flipping the bit worth 32 does: right for a letter, damage for anything else (lecture 21). */
export function mount(body) {
  let text = T.presets[0].text;
  let every = false;

  const input = h('input', { type: 'text', class: 'lec-input sg__text', value: text, maxlength: '12', autocomplete: 'off', spellcheck: 'false', 'aria-label': T.text });
  const presetButtons = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { text = p.text; input.value = text; change(); } }, p.label));
  const modeButtons = [false, true].map((flag) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { every = flag; change(); } }, flag ? T.modes.every : T.modes.letters));
  const result = h('div', { class: 'sg' });
  input.addEventListener('input', () => { text = input.value; change(); });
  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('label', { class: 'lec-field' }, h('span', {}, T.text), input),
      h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...presetButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.flip), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.flip }, ...modeButtons))),
    result);

  function bitsOf(bits) {
    // the third bit from the left is the one worth 32
    return h('span', { class: 'cc__bits' }, bits.slice(0, 2), h('b', { class: 'cc__bit' }, bits[2]), bits.slice(3));
  }

  function after(row) {
    if (!row.changed) return T.unchanged;
    return row.flippedCh === null ? `${row.flipped}: ${T.control}` : `${row.flippedCh === ' ' ? '␣' : row.flippedCh} (${row.flipped})`;
  }

  function draw() {
    const rows = charTable(text, every);
    if (!rows.length) { result.replaceChildren(h('p', { class: 'cc__note' }, T.empty)); return; }
    result.replaceChildren(
      h('div', { class: 'cc__wrap' }, h('table', { class: 'cc__table' },
        h('thead', {}, h('tr', {}, ...T.columns.map((c) => h('th', { scope: 'col' }, c)))),
        h('tbody', {}, ...rows.map((r) => h('tr', { class: `cc__row${r.changed ? ' is-changed' : ''}${r.damaged ? ' is-damaged' : ''}` },
          h('td', {}, h('span', { class: 'cc__ch' }, r.ch === ' ' ? '␣' : r.ch)),
          h('td', {}, String(r.code)),
          h('td', {}, bitsOf(r.bits)),
          h('td', {}, T.kinds[r.kind]),
          h('td', { class: 'cc__after' }, after(r))))))),
      h('p', { class: 'cc__note' }, T.bitNote),
      h('p', { class: 'cc__summary', 'aria-live': 'polite' }, T.summary(rows, every)));
  }

  function change() {
    presetButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i].text === text)));
    modeButtons.forEach((button, i) => button.setAttribute('aria-pressed', String((i === 1) === every)));
    draw();
  }
  change();
  return () => {};
}
