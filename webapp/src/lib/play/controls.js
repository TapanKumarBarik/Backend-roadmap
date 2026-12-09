import { h, whole } from './dom.js';

/**
 * A number box and a row of numbers to try (several pieces ask the reader for one number). `choose(n)` is called with the number the reader typed or picked;
 * `format` says how a number is written on its button.
 */
export function numberControls(label, max, min, value, presets, tryLabel, choose, format = (n) => String(n)) {
  const input = h('input', { type: 'number', class: 'lec-input', min: String(min), max: String(max), value: String(value), inputmode: 'numeric' });
  const buttons = presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => choose(p) }, format(p)));
  input.addEventListener('input', () => {
    const next = whole(input.value, min, max, null);
    if (input.value !== '' && next != null) choose(next);
  });
  return {
    input, buttons,
    el: h('div', { class: 'lec-controls' },
      h('label', { class: 'lec-field' }, h('span', {}, label), input),
      tryLabel ? h('div', { class: 'lec-field' }, h('span', {}, tryLabel), h('div', { class: 'lec-seg', role: 'group', 'aria-label': tryLabel }, ...buttons)) : h('div', { class: 'lec-seg', role: 'group' }, ...buttons))
  };
}

/** Shows which preset is the current number. */
export const markPresets = (controls, presets, n) => controls.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(presets[i] === n)));
