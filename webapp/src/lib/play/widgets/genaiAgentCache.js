import { h, whole } from '../dom.js';
import { PLAY_GENAI_R } from '../../../config/play-genai-r.js';
import { DEFAULTS, VARIANTS, ledger, noCacheCost } from '../traces/genaiAgentCache.js';

export const SHEET = 'genair';
const T = PLAY_GENAI_R.cache;

/** Twelve calls of an agent run against the lesson's stand-in prompt cache: pick how the prompt is assembled and see which tokens are read from the cache, which are written, and what the bill is. */
export function mount(body) {
  const state = { variant: 'stable', min: DEFAULTS.minPrefix, read: Math.round(DEFAULTS.read * 100), write: Math.round(DEFAULTS.write * 100) };
  const params = () => ({ minPrefix: state.min, read: state.read / 100, write: state.write / 100 });

  const buttons = VARIANTS.map((v) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.variant = v; update(); } }, T.variants[v]));
  const slider = (label, lo, hi, step, get, set, show) => {
    const value = h('b', { class: 'gr__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: String(step), 'aria-label': label, onInput: () => { set(whole(input.value, lo, hi, get())); update(); } });
    return { sync() { value.textContent = show(get()); input.value = String(get()); input.setAttribute('aria-valuetext', show(get())); }, node: h('label', { class: 'gr__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const minSlide = slider(T.minLabel, 0, 2048, 32, () => state.min, (v) => { state.min = v; }, (v) => v.toLocaleString('en-US'));
  const readSlide = slider(T.readLabel, 0, 100, 5, () => state.read, (v) => { state.read = v; }, (v) => `${(v / 100).toFixed(2)} x`);
  const writeSlide = slider(T.writeLabel, 100, 200, 5, () => state.write, (v) => { state.write = v; }, (v) => `${(v / 100).toFixed(2)} x`);
  const reset = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.min = DEFAULTS.minPrefix; state.read = Math.round(DEFAULTS.read * 100); state.write = Math.round(DEFAULTS.write * 100); update(); } }, T.reset);

  const why = h('p', { class: 'gr__hint' });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const rows = h('ol', { class: 'gr__ledger', 'aria-label': T.ledgerTitle });
  const legend = h('ul', { class: 'gr__legend' }, h('li', {}, h('i', { class: 'gr__sw gr__sw--read' }), T.legendRead), h('li', {}, h('i', { class: 'gr__sw gr__sw--write' }), T.legendWrite));
  const shortNote = h('p', { class: 'gr__hint' });
  const facts = h('div', { class: 'gr__facts' });

  body.append(h('p', { class: 'gr__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.variantLabel), h('div', { class: 'lec-seg gr__segwrap', role: 'group', 'aria-label': T.variantLabel }, ...buttons))),
    why, result, h('h4', { class: 'gr__h' }, T.ledgerTitle), rows, legend, shortNote, facts,
    h('div', { class: 'gr__sliders' }, minSlide.node, readSlide.node, writeSlide.node), h('div', { class: 'gr__btnrow' }, reset), h('p', { class: 'gr__hint' }, T.hint));

  const fact = (label, value, how, kind) => h('p', { class: `gr__fact${kind ? ` gr__fact--${kind}` : ''}` }, h('span', { class: 'gr__factlabel' }, label), h('b', {}, value), h('small', {}, how));

  function update() {
    for (const s of [minSlide, readSlide, writeSlide]) s.sync();
    VARIANTS.forEach((v, i) => buttons[i].setAttribute('aria-pressed', String(v === state.variant)));
    const l = ledger(state.variant, params());
    const none = noCacheCost('stable'); // the lesson's reference: the stable prompts with no cache at all, 0.02378
    const noneText = none.toFixed(5);
    why.textContent = T.why[state.variant];
    result.textContent = T.result(T.variants[state.variant], l, noneText);
    const widest = Math.max(...VARIANTS.flatMap((v) => ledger(v, params()).rows.map((r) => r.sent)));
    rows.replaceChildren(...l.rows.map((r) => h('li', { class: 'gr__row', 'aria-label': T.ledgerLabel(r.step, T.rowText(r)) },
      h('b', { 'aria-hidden': 'true' }, String(r.step)),
      h('span', { class: 'gr__rowbar', 'aria-hidden': 'true', style: `width: ${(r.sent / widest * 100).toFixed(2)}%` },
        h('i', { class: 'gr__read', style: `flex: ${r.cached} 0 0` }), h('i', { class: 'gr__write', style: `flex: ${r.written} 0 0` })),
      h('span', { class: 'gr__rowtext', 'aria-hidden': 'true' }, T.rowText(r)))));
    shortNote.textContent = l.tooShort > 0 && l.cached > 0 ? T.short(l.tooShort) : '';
    const ratio = l.cost / none;
    const costHow = T.costHow(noneText, ratio > 1 ? `${ratio.toFixed(2)} times as much` : `${(ratio * 100).toFixed(0)}% of it`);
    facts.replaceChildren(
      fact(T.sent, l.sent.toLocaleString('en-US'), T.sentHow),
      fact(T.cached, l.cached.toLocaleString('en-US'), T.cachedHow(`${(l.share * 100).toFixed(1)}%`), l.cached === 0 ? 'bad' : null),
      fact(T.cost, l.cost.toFixed(5), costHow, ratio > 1 ? 'bad' : 'ok'));
  }
  update();
}
