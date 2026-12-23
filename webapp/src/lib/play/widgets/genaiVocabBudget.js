import { h } from '../dom.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { num } from '../format.js';
import { PRESETS, breakdown, configFor, largestVocab, lessonRows, readCost, toyCurve } from '../traces/genaiVocab.js';

export const SHEET = 'genaib';
const T = PLAY_GENAI.vocab;
const QUICK = [32000, 64000, 128256, 256000, 500000];
const SHARES = [0.1, 0.15, 0.2, 0.25, 0.35, 0.5];
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const billions = (n) => `${(n / 1e9).toFixed(2)}B`;
const GB = (bytes) => (bytes / 1e9).toFixed(2);

/** Sliders for vocabulary size, hidden size and layers over a Llama-style config: where the parameters are, the vocabulary's share, the largest vocabulary a body can carry, and a toy of what each entry buys. */
export function mount(body) {
  const state = { preset: 'llama1b', vocab: PRESETS.llama1b.vocab, hidden: PRESETS.llama1b.hidden, layers: PRESETS.llama1b.layers, tied: PRESETS.llama1b.tied, share: 0.2, merges: 40 };
  const curve = toyCurve();
  const rowsData = lessonRows(curve);

  const presetButtons = Object.keys(PRESETS).map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { const p = PRESETS[k]; Object.assign(state, { preset: k, vocab: p.vocab, hidden: p.hidden, layers: p.layers, tied: p.tied }); render(); } }, T.presetNames[k]));
  const slider = (name, key, min, max, step, show) => {
    const value = h('b', { class: 'gb__mono' });
    const input = h('input', { type: 'range', min, max, step, value: String(state[key]), 'aria-label': name, onInput: () => { state[key] = Number(input.value); render(); } });
    return { value, input, key, show, node: h('label', { class: 'gb__slide' }, h('span', {}, name, ' ', value), input) };
  };
  const sV = slider(T.vocab, 'vocab', 8000, 520000, 1000, num);
  const sD = slider(T.hidden, 'hidden', 512, 8192, 256, num);
  const sL = slider(T.layers, 'layers', 2, 80, 1, num);
  const quick = QUICK.map((v) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.vocab = v; render(); } }, num(v)));
  const tied = h('input', { type: 'checkbox', onChange: () => { state.tied = tied.checked; render(); } });
  const stack = h('div', { class: 'gb__stack', role: 'img' });
  const legend = h('ul', { class: 'gb__legend' });
  const rows = h('div', { class: 'gb__params', role: 'table', 'aria-label': T.breakdownTitle });
  const shareLine = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const matchLine = h('p', { class: 'gb__hint' });
  const shareButtons = SHARES.map((s) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.share = s; render(); } }, `${Math.round(s * 100)}%`));
  const limitBox = h('div', { class: 'gb__limit', role: 'table' });
  const limitLine = h('p', { class: 'gb__hint' });
  const readLine = h('p', { class: 'gb__hint' });
  const toyBody = h('div', { class: 'gb__toytable', role: 'table', 'aria-label': T.toyTitle });
  const toyInput = h('input', { type: 'range', min: '0', max: String(curve.length - 1), step: '1', value: String(state.merges), 'aria-label': T.toySlider, onInput: () => { state.merges = Number(toyInput.value); renderToy(); } });
  const toyValue = h('b', { class: 'gb__mono' });
  const toyLine = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(
    h('p', { class: 'gb__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.presets }, ...presetButtons))),
    h('div', { class: 'gb__sliders' }, sV.node, sD.node, sL.node),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.quickVocab), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.quickVocab }, ...quick)), h('label', { class: 'gb__check' }, tied, ' ', T.tied)),
    h('h4', { class: 'gb__h' }, T.breakdownTitle), stack, legend, rows, shareLine, matchLine,
    h('h4', { class: 'gb__h' }, T.limitTitle), h('p', { class: 'gb__hint' }, T.limitNote), h('div', { class: 'lec-controls' }, h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.limitHead[0] }, ...shareButtons)), limitBox, limitLine,
    h('h4', { class: 'gb__h' }, T.readTitle), readLine,
    h('h4', { class: 'gb__h' }, T.toyTitle), h('p', { class: 'gb__hint' }, T.toyNote), toyBody,
    h('label', { class: 'gb__slide' }, h('span', {}, T.toySlider, ' ', toyValue), toyInput), toyLine);

  const base = () => PRESETS[state.preset];
  const current = () => configFor(base(), { hidden: state.hidden, layers: state.layers, vocab: state.vocab, tied: state.tied });

  function render() {
    presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(PRESETS)[i] === state.preset)));
    quick.forEach((b, i) => b.setAttribute('aria-pressed', String(QUICK[i] === state.vocab)));
    shareButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(SHARES[i] === state.share)));
    tied.checked = state.tied;
    for (const sl of [sV, sD, sL]) { sl.value.textContent = sl.show(state[sl.key]); sl.input.value = String(state[sl.key]); sl.input.setAttribute('aria-valuetext', sl.show(state[sl.key])); }
    const cfg = current();
    const b = breakdown(cfg);
    const parts = [['vocab', b.vocabParams], ['attention', b.attention * cfg.layers], ['mlp', b.mlp * cfg.layers], ['norms', (b.norms * cfg.layers) + cfg.hidden]];
    stack.setAttribute('aria-label', parts.map(([k, n]) => `${T.legend[k]} ${pct(n / b.total)}`).join(', '));
    stack.replaceChildren(...parts.map(([k, n]) => h('i', { class: `gb__seg gb__seg--${k}`, style: `width:${Math.max(0.4, (n / b.total) * 100)}%`, title: `${T.legend[k]}: ${num(n)}` })));
    legend.replaceChildren(...parts.map(([k, n]) => h('li', { class: `gb__lg gb__lg--${k}` }, h('i', { 'aria-hidden': 'true' }), `${T.legend[k]} ${pct(n / b.total)}`)));
    const row = (key, work, value, extra = '') => h('div', { class: `gb__prow${extra}`, role: 'row' }, h('span', {}, T.rows[key]), h('span', { class: 'gb__work gb__mono' }, work), h('b', { class: 'gb__mono' }, num(value)));
    rows.replaceChildren(
      row('embedding', T.work.embedding(num(cfg.vocab), num(cfg.hidden)), b.embedding),
      row('output', T.work.output(num(cfg.vocab), num(cfg.hidden), cfg.tied), b.output),
      row('attention', T.work.attention(cfg.layers, num(b.attention)), b.attention * cfg.layers),
      row('mlp', T.work.mlp(cfg.layers, num(b.mlp)), b.mlp * cfg.layers),
      row('norms', T.work.norms(cfg.layers, num(cfg.hidden)), (b.norms * cfg.layers) + cfg.hidden),
      row('total', `${billions(b.total)}`, b.total, ' is-total'));
    shareLine.textContent = `${T.share(pct(b.share))} ${T.fp16(GB(b.total * 2))}`;
    const p = base();
    const isPreset = cfg.hidden === p.hidden && cfg.layers === p.layers && cfg.vocab === p.vocab && cfg.tied === p.tied;
    matchLine.textContent = isPreset ? T.matches(p.name, num(b.total)) : T.custom;

    const body0 = b.body;
    limitBox.replaceChildren(h('div', { class: 'gb__prow gb__phead', role: 'row' }, ...T.limitHead.map((t) => h('span', {}, t))),
      h('div', { class: 'gb__prow', role: 'row' }, h('span', {}, `${Math.round(state.share * 100)}%`), h('b', { class: 'gb__mono' }, num(largestVocab(state.share, true, body0, cfg.hidden))), h('b', { class: 'gb__mono' }, num(largestVocab(state.share, false, body0, cfg.hidden)))));
    const limit = largestVocab(state.share, cfg.tied, body0, cfg.hidden);
    limitLine.textContent = T.limitCurrent(num(cfg.vocab), pct(b.share), cfg.vocab > limit);
    const rd = readCost(cfg.vocab, cfg.hidden, 1000);
    readLine.textContent = T.readLine(GB(rd.bytes), rd.ms.toFixed(2), num(cfg.hidden));
    renderToy();
  }

  function renderToy() {
    const mine = curve[state.merges];
    toyValue.textContent = String(state.merges);
    toyInput.setAttribute('aria-valuetext', String(state.merges));
    toyBody.replaceChildren(h('div', { class: 'gb__prow gb__phead gb__cols-toy', role: 'row' }, ...T.toyHead.map((t) => h('span', {}, t))),
      ...rowsData.map((r) => h('div', { class: `gb__prow gb__cols-toy${r.k === state.merges ? ' is-chosen' : ''}`, role: 'row' },
        h('span', { class: 'gb__mono' }, num(r.vocab)), h('span', { class: 'gb__mono' }, num(r.tokens)), h('span', { class: 'gb__mono' }, num(r.tableKiB)), h('span', { class: 'gb__mono' }, r.gain == null ? '' : r.gain.toFixed(2)))));
    toyLine.textContent = T.toyYours(state.merges, num(mine.vocab), num(mine.tokens));
  }
  render();
}
