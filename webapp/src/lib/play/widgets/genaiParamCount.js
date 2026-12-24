import { h } from '../dom.js';
import { PLAY_GENAI_H } from '../../../config/play-genai-h.js';
import { num } from '../format.js';
import { PRESETS, PRESET_KEYS, blockParts, check, gap, parts, whichPreset } from '../traces/genaiParamCount.js';

export const SHEET = 'genaih';
const T = PLAY_GENAI_H.params;
const pct = (x) => `${(x * 100).toFixed(1)}%`;

/** Layers, width, vocabulary, positions, a final-norm switch and weight tying in; the parameter count by part, against the file, and the gap to another model out. */
export function mount(body) {
  const start = PRESETS.gpt2s;
  const state = { layers: start.layers, width: start.width, vocab: start.vocab, positions: start.positions, finalNorm: start.finalNorm, tied: start.tied, base: 'gpt1' };

  const presetButtons = PRESET_KEYS.map((key) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(state, shapeOf(PRESETS[key])); render(); } }, PRESETS[key].name));

  const slider = (label, key, min, max, step) => {
    const value = h('b', { class: 'gh__mono' });
    const input = h('input', { type: 'range', min, max, step, value: String(state[key]), 'aria-label': label, onInput: () => { state[key] = Number(input.value); render(); } });
    return { key, value, input, node: h('label', { class: 'gh__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const numberBox = (label, key, max) => {
    const input = h('input', { type: 'number', class: 'lec-input gh__number', min: '1', max: String(max), step: '1', value: String(state[key]), 'aria-label': label, onInput: () => { state[key] = Math.min(max, Math.max(1, Math.round(Number(input.value)) || 1)); render(false); } });
    return { key, input, node: h('label', { class: 'gh__field' }, h('span', {}, label), input) };
  };
  const sLayers = slider(T.layers, 'layers', 1, 96, 1);
  const sWidth = slider(T.width, 'width', 64, 4096, 64);
  const nVocab = numberBox(T.vocab, 'vocab', 1000000);
  const nPositions = numberBox(T.positions, 'positions', 1000000);
  const finalNorm = h('input', { type: 'checkbox', onChange: () => { state.finalNorm = finalNorm.checked; render(); } });
  const tied = h('input', { type: 'checkbox', onChange: () => { state.tied = tied.checked; render(); } });
  const baseSelect = h('select', { class: 'lec-input gh__select', 'aria-label': T.compare, onChange: () => { state.base = baseSelect.value; render(); } },
    ...PRESET_KEYS.map((key) => h('option', { value: key }, PRESETS[key].name)));

  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const facts = h('div', { class: 'gh__facts' });
  const gapLine = h('p', { class: 'gh__hint' });
  const tableBox = h('div', { class: 'gh__tablewrap' });

  body.replaceChildren(
    h('p', { class: 'gh__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'gh__row', role: 'group', 'aria-label': T.presets }, ...presetButtons))),
    h('div', { class: 'gh__sliders' }, sLayers.node, sWidth.node),
    h('div', { class: 'gh__fields' }, nVocab.node, nPositions.node),
    h('div', { class: 'gh__checks' },
      h('label', { class: 'gh__check' }, finalNorm, ' ', T.finalNorm),
      h('label', { class: 'gh__check' }, tied, ' ', T.tied),
      h('small', {}, T.tiedNote)),
    status, facts,
    h('h4', { class: 'gh__h' }, T.tableTitle),
    h('label', { class: 'gh__field gh__compare' }, h('span', {}, T.compare), baseSelect),
    tableBox, gapLine,
    h('p', { class: 'gh__hint' }, T.limit));

  function render(full = true) {
    const cfg = { layers: state.layers, width: state.width, vocab: state.vocab, positions: state.positions, finalNorm: state.finalNorm, tied: state.tied };
    const p = parts(cfg);
    const base = PRESETS[state.base];
    const g = gap(cfg, base);
    const key = whichPreset(cfg);
    const name = key ? PRESETS[key].name : 'This model';
    if (full) {
      for (const sl of [sLayers, sWidth]) { sl.value.textContent = num(state[sl.key]); sl.input.value = String(state[sl.key]); sl.input.setAttribute('aria-valuetext', num(state[sl.key])); }
      for (const nb of [nVocab, nPositions]) if (document.activeElement !== nb.input) nb.input.value = String(state[nb.key]);
      finalNorm.checked = state.finalNorm;
      tied.checked = state.tied;
      baseSelect.value = state.base;
      presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESET_KEYS[i] === key)));
    }

    if (key) {
      const c = check(key);
      status.textContent = T.check.file(name, num(c.formula), num(c.file), String(c.diff)) + (c.paper ? T.check.paper(num(c.paper), c.ratio.toFixed(3)) : T.check.noPaper);
    } else {
      status.textContent = T.check.none;
    }

    const b = blockParts(cfg.width);
    facts.replaceChildren(
      fact(T.factTotal, num(p.total), T.factTotalHow((p.total / 1e6).toFixed(1))),
      fact(T.factBlock, num(p.block), T.factBlockHow(num(cfg.width), num(b.attention), num(b.mlp), num(b.norms))),
      fact(T.factShare, pct(p.embeddingShare), T.factShareHow(num(cfg.vocab), num(cfg.width))));

    /** @type {Array<[string, string, number, number]>} */
    const rows = [
      ['tokens', T.how.tokens(num(cfg.vocab), num(cfg.width)), p.tokens, g.tokens],
      ['positions', T.how.positions(num(cfg.positions), num(cfg.width)), p.positions, g.positions],
      ['blocks', T.how.blocks(num(cfg.layers), num(p.block)), p.blocks, g.blocks],
      ['finalNorm', cfg.finalNorm ? T.how.finalNormOn(num(cfg.width)) : T.how.finalNormOff, p.finalNorm, g.finalNorm],
      ['output', cfg.tied ? T.how.outputTied : T.how.outputOwn(num(cfg.vocab), num(cfg.width)), p.output, g.output]
    ];
    tableBox.replaceChildren(h('table', { class: 'gh__table' },
      h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)), h('th', { scope: 'col' }, T.diffHead(base.name)))),
      h('tbody', {},
        ...rows.map(([k, how, n, d]) => h('tr', {},
          h('th', { scope: 'row' }, T.rows[k]),
          h('td', { class: 'gh__left' }, how),
          h('td', {}, num(n)),
          h('td', {}, h('span', { class: 'gh__meter' }, h('i', { style: `width:${Math.max(n > 0 ? 1.5 : 0, (n / p.total) * 100)}%` })), ` ${pct(n / p.total)}`),
          h('td', {}, signedNum(d)))),
        h('tr', { class: 'is-total' }, h('th', { scope: 'row' }, T.rows.total), h('td', {}), h('td', {}, num(p.total)), h('td', {}, '100.0%'), h('td', {}, signedNum(g.total))))));

    const moved = Object.keys(T.gap.parts).filter((k) => g[k] !== 0);
    gapLine.textContent = g.total === 0 && moved.length === 0
      ? T.gap.lead(name, base.name, 0)
      : `${T.gap.lead(name, base.name, g.total)}: ${moved.map((k) => `${T.gap.parts[k]} ${signedNum(g[k])}`).join(', ')}. ${g.sameBlocks && g.blocks === 0 ? T.gap.sameBlocks(num(cfg.layers), num(cfg.width)) : T.gap.noBlocks}`;
  }
  render();
}

function shapeOf(p) {
  return { layers: p.layers, width: p.width, vocab: p.vocab, positions: p.positions, finalNorm: p.finalNorm, tied: p.tied };
}

/** A count with its sign: 7,510,272 for more, −3 for fewer, 0 for none (a real minus sign). */
function signedNum(n) {
  if (n === 0) return '0';
  return n > 0 ? num(n) : `−${num(-n)}`;
}

function fact(label, value, how) {
  return h('div', { class: 'gh__fact' }, h('span', { class: 'gh__factlabel' }, label), h('b', { class: 'gh__mono' }, value), h('small', {}, how));
}
