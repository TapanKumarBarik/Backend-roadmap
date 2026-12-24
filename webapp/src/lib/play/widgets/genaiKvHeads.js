import { h } from '../dom.js';
import { PLAY_GENAI_E } from '../../../config/play-genai-e.js';
import { num } from '../format.js';
import { CONTEXTS, HEAD_SIZES, PRESETS, QUERY_HEADS, asMha, attentionParams, bytesText, divisors, kvBytesPerToken, sequencesThatFit, summary, table } from '../traces/genaiKvHeads.js';

export const SHEET = 'genaie';
const T = PLAY_GENAI_E.kv;
/** @type {Array<[string, { layers: number, heads: number, kvHeads: number, headDim: number }]>} */
const PRESET_ORDER = [['llama8b', PRESETS.llama8b], ['llamaMha', { ...PRESETS.llama8b, kvHeads: 32 }], ['llamaMqa', { ...PRESETS.llama8b, kvHeads: 1 }], ['gpt2', PRESETS.gpt2]];
const pct = (x) => String(Math.round(x * 1000) / 10);

/** Query heads, key/value heads, head size, layers and context length in; the attention weights of a block, the cache per token and per sequence out. */
export function mount(body) {
  const { layers, heads, kvHeads, headDim } = PRESETS.llama8b;
  const state = { layers, heads, kvHeads, headDim, context: 4, budget: 16 };

  const presetButtons = PRESET_ORDER.map(([key, p]) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm ge__wrapbtn', onClick: () => { Object.assign(state, { layers: p.layers, heads: p.heads, kvHeads: p.kvHeads, headDim: p.headDim }); render(); } }, T.presetNames[key]));

  const select = (label, options, key, show = num) => {
    const input = h('select', { class: 'lec-input ge__select', 'aria-label': label, onChange: () => { state[key] = Number(input.value); if (key === 'heads') state.kvHeads = nearestDivisor(state.heads, state.kvHeads); render(); } });
    return { input, options, key, show, node: h('label', { class: 'ge__field' }, h('span', {}, label), input) };
  };
  const sHeads = select(T.heads, QUERY_HEADS, 'heads');
  const sKv = select(T.kvHeads, [], 'kvHeads');
  const sDim = select(T.headDim, HEAD_SIZES, 'headDim');

  const slider = (label, key, min, max, step, show) => {
    const value = h('b', { class: 'ge__mono' });
    const input = h('input', { type: 'range', min, max, step, value: String(state[key]), 'aria-label': label, onInput: () => { state[key] = Number(input.value); render(); } });
    return { key, show, value, input, node: h('label', { class: 'ge__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sLayers = slider(T.layers, 'layers', 1, 96, 1, num);
  const sContext = slider(T.context, 'context', 0, CONTEXTS.length - 1, 1, (i) => num(CONTEXTS[i]));
  const budget = h('input', { type: 'number', class: 'lec-input ge__number', min: '1', max: '2048', step: '1', value: String(state.budget), 'aria-label': T.budget, onInput: () => { state.budget = Math.min(2048, Math.max(1, Math.round(Number(budget.value)) || 1)); render(false); } });

  const kindLine = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const facts = h('div', { class: 'ge__facts' });
  const note = h('p', { class: 'ge__hint' });
  const tableBox = h('div', { class: 'ge__tablewrap' });

  body.replaceChildren(
    h('p', { class: 'ge__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'ge__row', role: 'group', 'aria-label': T.presets }, ...presetButtons))),
    h('div', { class: 'ge__fields' }, sHeads.node, sKv.node, sDim.node),
    h('div', { class: 'ge__sliders' }, sLayers.node, sContext.node, h('label', { class: 'ge__slide' }, h('span', {}, T.budget), budget, h('small', {}, T.budgetNote))),
    kindLine, facts, note,
    h('h4', { class: 'ge__h' }, T.tableTitle), tableBox,
    h('p', { class: 'ge__hint' }, T.limit));

  function render(full = true) {
    const cfg = { layers: state.layers, heads: state.heads, kvHeads: state.kvHeads, headDim: state.headDim };
    const tokens = CONTEXTS[state.context];
    const s = summary(cfg, tokens);
    const mha = asMha(cfg);
    if (full) {
      const fill = (sel, options) => { sel.input.replaceChildren(...options.map((o) => h('option', { value: String(o) }, sel.show(o)))); };
      fill(sHeads, QUERY_HEADS.includes(state.heads) ? QUERY_HEADS : [...QUERY_HEADS, state.heads].sort((a, b) => a - b));
      fill(sKv, divisors(state.heads));
      fill(sDim, HEAD_SIZES.includes(state.headDim) ? HEAD_SIZES : [...HEAD_SIZES, state.headDim].sort((a, b) => a - b));
      sHeads.input.value = String(state.heads);
      sKv.input.value = String(state.kvHeads);
      sDim.input.value = String(state.headDim);
      presetButtons.forEach((b, i) => { const p = PRESET_ORDER[i][1]; b.setAttribute('aria-pressed', String(p.layers === cfg.layers && p.heads === cfg.heads && p.kvHeads === cfg.kvHeads && p.headDim === cfg.headDim)); });
      for (const sl of [sLayers, sContext]) { sl.value.textContent = sl.show(state[sl.key]); sl.input.value = String(state[sl.key]); sl.input.setAttribute('aria-valuetext', sl.show(state[sl.key])); }
    }
    const preset = PRESET_ORDER.find(([, p]) => p.layers === cfg.layers && p.heads === cfg.heads && p.kvHeads === cfg.kvHeads && p.headDim === cfg.headDim);
    const name = preset ? T.presetNames[preset[0]] : 'This layout';
    kindLine.textContent = T.kindLine(name, T.kindNames[s.kind], cfg.kvHeads, cfg.heads, s.group, num(s.hidden));
    const p = s.params;
    const f = T.facts;
    facts.replaceChildren(
      fact(f.block, num(p.block), f.blockHow(num(p.q), num(p.k))),
      fact(f.all, num(p.all), f.allHow(cfg.layers)),
      fact(f.removed, num(s.paramsRemoved), s.paramsRemoved > 0 ? f.removedHow(`${pct(s.paramsRemovedShare)}%`) : f.removedNone),
      fact(f.perToken, num(s.perToken), f.perTokenHow(cfg.layers, cfg.kvHeads, cfg.headDim, num(s.perToken))),
      fact(f.perSequence(num(tokens)), bytesText(s.perSequence), f.perSequenceHow(`${pct(s.shareOfMha)}%`)),
      fact(f.fit, num(sequencesThatFit(cfg, tokens, state.budget)), f.fitHow(state.budget, num(tokens))));
    note.textContent = T.note({ kv: cfg.kvHeads, perToken: num(s.perToken), tokens: num(tokens), sequence: bytesText(s.perSequence), mhaPerToken: num(s.mhaPerToken), mhaSequence: bytesText(kvBytesPerToken(mha) * tokens), block: num(p.block), mhaBlock: num(attentionParams(mha).block) });
    const rows = table(cfg, tokens);
    tableBox.replaceChildren(h('table', { class: 'ge__table' },
      h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...rows.map((r) => h('tr', { class: r.kvHeads === cfg.kvHeads ? 'is-now' : '' },
        h('th', { scope: 'row' }, num(r.kvHeads), r.kvHeads === cfg.kvHeads ? ' ◀' : ''),
        h('td', { class: 'ge__left' }, r.kind),
        h('td', {}, num(r.blockParams)), h('td', {}, num(r.perToken)), h('td', {}, bytesText(r.sequenceGiB * 2 ** 30)),
        h('td', {}, h('span', { class: 'ge__meter' }, h('i', { style: `width:${Math.max(1.5, r.shareOfMha * 100)}%` })), ` ${pct(r.shareOfMha)}%`))))));
  }
  render();
}

function nearestDivisor(heads, wanted) {
  const options = divisors(heads);
  return [...options].reverse().find((d) => d <= wanted) ?? options.at(-1);
}

function fact(label, value, how) {
  return h('div', { class: 'ge__fact' }, h('span', { class: 'ge__factlabel' }, label), h('b', { class: 'ge__mono' }, value), h('small', {}, how));
}

