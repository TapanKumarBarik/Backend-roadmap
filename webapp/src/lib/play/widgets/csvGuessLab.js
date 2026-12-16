import { h } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { PRESETS, parseCells, readColumn } from '../ml/csvGuess.js';

export const SHEET = 'ml';
const T = PLAY_ML.csv;

/** One column of text as read_csv would load it: its dtype, what each cell becomes, and how many cells no longer say what the file said. */
export function mount(body) {
  const first = PRESETS[2];
  const state = { text: first.values.join(', '), declared: false, keepNa: true, preset: first.id };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const field = h('input', {
    type: 'text', class: 'mlbc__input mlcsv__input', value: state.text, spellcheck: 'false', autocomplete: 'off', 'aria-label': T.cells,
    onInput: () => { state.text = field.value; state.preset = ''; render(); }
  });
  const presetButtons = PRESETS.map((p) => button(T.presets[p.id], () => { state.text = p.values.join(', '); state.preset = p.id; field.value = state.text; render(); }));
  const toggle = (name, offLabel, onLabel, key) => {
    const buttons = [button(offLabel, () => { state[key] = false; render(); }), button(onLabel, () => { state[key] = true; render(); })];
    return { buttons, key, node: h('div', { class: 'lec-field' }, h('span', {}, name), h('div', { class: 'lec-seg', role: 'group', 'aria-label': name }, ...buttons)) };
  };
  const dtypeToggle = toggle(T.declare, T.guessed, T.declared, 'declared');
  const naToggle = toggle(T.naStrings, T.naKept, T.naMissing, 'keepNa');

  const tableBody = h('tbody');
  const table = h('table', { class: 'mlbc__table' }, h('thead', {}, h('tr', {}, ...T.columns.map((c) => h('th', { scope: 'col' }, c)))), tableBody);
  const readout = (name) => { const value = h('b'); return { value, node: h('div', { class: 'mlfit__cell' }, h('span', {}, name), value) }; };
  const cells = { dtype: readout(T.rDtype), changed: readout(T.rChanged), missing: readout(T.rMissing) };
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(
    h('label', { class: 'mlbc__field' }, h('span', {}, T.cells), field),
    h('div', { class: 'lec-controls mlbc__presets' }, ...presetButtons),
    h('div', { class: 'lec-controls' }, dtypeToggle.node, naToggle.node),
    h('div', { class: 'mlbc__tablewrap' }, table),
    h('div', { class: 'mlfit__grid4' }, ...Object.values(cells).map((c) => c.node)),
    status);

  function render() {
    const values = parseCells(state.text);
    field.setAttribute('aria-invalid', String(!values));
    presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i].id === state.preset)));
    for (const t of [dtypeToggle, naToggle]) t.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(Boolean(i) === state[t.key])));
    tableBody.replaceChildren();
    if (!values) {
      for (const c of Object.values(cells)) c.value.textContent = '—';
      status.textContent = T.badInput;
      return;
    }
    const r = readColumn(values, { declared: state.declared, keepDefaultNa: state.keepNa });
    r.cells.forEach((c, i) => {
      const damaged = c.missing ? c.text !== '' : c.shown !== c.text;
      tableBody.append(h('tr', { class: damaged ? 'mlbc__clash' : '' },
        h('td', {}, String(i)),
        h('td', {}, c.text === '' ? T.empty : c.text),
        h('td', {}, c.missing ? (state.declared ? T.na : T.nan) : c.shown === '' ? T.empty : c.shown),
        h('td', {}, damaged ? T.changed : T.same)));
    });
    cells.dtype.value.textContent = r.dtype;
    cells.changed.value.textContent = `${r.changed} of ${r.cells.length}`;
    cells.missing.value.textContent = String(r.cells.filter((c) => c.missing).length);
    status.textContent = r.changed === 0 ? T.clean : T.damaged(r.changed, r.cells.length, r.dtype);
  }

  render();
}
