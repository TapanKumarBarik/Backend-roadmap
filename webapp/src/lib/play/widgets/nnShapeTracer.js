import { h } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { BATCHES, BUGS, PRESETS, totals, trace } from '../ml/nnShapeTrace.js';

export const SHEET = 'ml';
const T = PLAY_ML.nnsh;

const group = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const shape = (s) => `(${s.join(', ')})`;
const bytes = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(2)} MiB` : n >= 1024 ? `${(n / 1024).toFixed(1)} KiB` : `${n} bytes`);

/** A batch walked through a stack of layers: the shape of every matrix, the cost of every layer, and what NumPy says when a shape is wrong. */
export function mount(body) {
  const state = { net: 'digits', bug: 'none', index: 5 };

  const seg = (label, items, key) => {
    const buttons = items.map(({ id, text }) => ({ id, node: h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state[key] = id; render(); } }, text) }));
    return { buttons, node: h('div', { class: 'lec-field' }, h('span', {}, label), h('div', { class: 'lec-seg', role: 'group', 'aria-label': label }, ...buttons.map((b) => b.node))) };
  };
  const nets = seg(T.netName, Object.keys(PRESETS).map((id) => ({ id, text: PRESETS[id].join('-') })), 'net');
  const bugs = seg(T.bugName, BUGS.map((id) => ({ id, text: T.bugs[id] })), 'bug');
  const batchValue = h('b');
  const slider = h('input', { type: 'range', min: 0, max: BATCHES.length - 1, step: 1, value: state.index, 'aria-label': T.batch, onInput: () => { state.index = +slider.value; render(); } });
  const list = h('ol', { class: 'nnsh__rows' });
  const verdict = h('p', { class: 'nnsh__verdict', role: 'status', 'aria-atomic': 'true' });
  const cells = [0, 1, 2, 3].map(() => ({ span: h('span'), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 nnsh__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));

  body.replaceChildren(
    h('p', { class: 'mlgd__hint' }, T.hint),
    h('div', { class: 'lec-controls' }, nets.node),
    h('div', { class: 'lec-controls' }, bugs.node),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, T.batch, ' B = ', batchValue), slider)),
    list, verdict, grid);

  function line(r) {
    const left = `${shape(r.x)} @ ${shape(r.w)} + (${r.bias},)`;
    return r.z ? `${left} -> ${shape(r.z)}` : left;
  }

  function render() {
    const batch = BATCHES[state.index];
    const widths = PRESETS[state.net];
    for (const b of nets.buttons) b.node.setAttribute('aria-pressed', String(b.id === state.net));
    for (const b of bugs.buttons) b.node.setAttribute('aria-pressed', String(b.id === state.bug));
    batchValue.textContent = String(batch);
    slider.value = String(state.index);
    slider.setAttribute('aria-valuetext', `B = ${batch}`);

    const t = trace({ batch, widths, bug: state.bug });
    list.replaceChildren(...t.rows.map((r) => h('li', { class: `nnsh__row nnsh__row--${r.status}` },
      h('span', { class: 'nnsh__tag' }, T.layer(r.layer), ' ', T.status[r.status]),
      h('code', { class: 'nnsh__line' }, line(r)),
      r.error ? h('span', { class: 'nnsh__err' }, r.error) : null,
      r.why ? h('span', { class: 'nnsh__why' }, T.why[r.why]) : null)));
    const tot = totals(batch, widths);
    verdict.className = `nnsh__verdict nnsh__verdict--${t.verdict}`;
    verdict.textContent = t.verdict === 'error' ? T.verdict.error(t.failedAt) : t.verdict === 'silent' ? T.verdict.silent(shape(t.output)) : T.verdict.ok(shape(t.output));
    const names = [T.cellParams, T.cellMacs, T.cellKept, T.cellWeights];
    const vals = [group(tot.params), group(tot.macs), bytes(tot.kept), bytes(tot.weightBytes)];
    cells.forEach((cell, i) => { cell.span.textContent = names[i]; cell.value.textContent = vals[i]; });
  }

  render();
}
