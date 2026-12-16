import { h } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { PRESETS, parseRows, summarise } from '../ml/groupSummary.js';

export const SHEET = 'ml';
const T = PLAY_ML.groupby;

/** 3 decimals at most, no trailing zeros; null as a dash. */
const num = (x) => (x === null ? '—' : String(Number(x.toFixed(3))));

/** A table of key, value rows grouped the way pandas groupby does: missing keys, size against count, and the mean of the rows against the mean of the group means. */
export function mount(body) {
  const first = PRESETS[0];
  const state = { text: first.text, dropna: true, preset: first.id };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const area = h('textarea', {
    class: 'mlbc__input mlgb__area', rows: '8', spellcheck: 'false', 'aria-label': T.rows,
    onInput: () => { state.text = area.value; state.preset = ''; render(); }
  });
  area.value = state.text;
  const presetButtons = PRESETS.map((p) => button(T.presets[p.id], () => { state.text = p.text; state.preset = p.id; area.value = p.text; render(); }));
  const dropButtons = [button(T.dropped, () => { state.dropna = true; render(); }), button(T.kept, () => { state.dropna = false; render(); })];

  const tableBody = h('tbody');
  const table = h('table', { class: 'mlbc__table' }, h('thead', {}, h('tr', {}, ...T.columns.map((c) => h('th', { scope: 'col' }, c)))), tableBody);
  const readout = (name) => { const value = h('b'); return { value, node: h('div', { class: 'mlfit__cell' }, h('span', {}, name), value) }; };
  const cells = { total: readout(T.rTotal), groups: readout(T.rGroups), rows: readout(T.rRows), means: readout(T.rMeans) };
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(
    h('label', { class: 'mlbc__field' }, h('span', {}, T.rows), area),
    h('div', { class: 'lec-controls mlbc__presets' }, ...presetButtons),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.missingKeys), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.missingKeys }, ...dropButtons))),
    h('div', { class: 'mlbc__tablewrap' }, table),
    h('div', { class: 'mlfit__grid4' }, ...Object.values(cells).map((c) => c.node)),
    status);

  function render() {
    const parsed = parseRows(state.text);
    area.setAttribute('aria-invalid', String(Boolean(parsed.error !== undefined)));
    presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i].id === state.preset)));
    dropButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Boolean(i) === !state.dropna)));
    tableBody.replaceChildren();
    if (!parsed.rows) {
      for (const c of Object.values(cells)) c.value.textContent = '—';
      status.textContent = parsed.error ? T.badLine(parsed.error) : T.badInput;
      return;
    }
    const r = summarise(parsed.rows, { dropna: state.dropna });
    for (const g of r.groups) {
      tableBody.append(h('tr', {},
        h('td', {}, g.key === null ? T.missingKey : g.key), h('td', {}, String(g.size)), h('td', {}, String(g.count)), h('td', {}, num(g.sum)), h('td', {}, num(g.mean))));
    }
    cells.total.value.textContent = num(r.total);
    cells.groups.value.textContent = num(r.sumOfGroups);
    cells.rows.value.textContent = num(r.meanOfRows);
    cells.means.value.textContent = num(r.meanOfMeans);
    const lost = r.total - r.sumOfGroups;
    const parts = [];
    if (r.missingKeyRows && state.dropna) parts.push(T.lost(r.missingKeyRows, num(lost)));
    else if (r.missingKeyRows) parts.push(T.keptGroup(r.missingKeyRows));
    if (r.meanOfRows !== null && r.meanOfMeans !== null) {
      parts.push(Math.abs(r.meanOfRows - r.meanOfMeans) < 5e-4 ? T.sameMean : T.differentMean(num(r.meanOfRows), num(r.meanOfMeans)));
    }
    status.textContent = parts.length ? parts.join(' ') : T.nothing;
  }

  render();
}
