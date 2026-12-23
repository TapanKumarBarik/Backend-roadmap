import { h } from '../dom.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { TABLES, draw, entropyBits, pipeline } from '../traces/genaiNextToken.js';

export const SHEET = 'genai';
const T = PLAY_GENAI.next;
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const f2 = (x) => x.toFixed(2);

/** Sliders for temperature, top-k and top-p over eight logits: the sorted bars, who survives each cut, the renormalised probabilities, and 1000 seeded draws. */
export function mount(body) {
  const state = { table: 'spread', temperature: 1, topK: 8, topP: 1, seed: 0, counts: null, drawnWith: null };

  const tableButtons = Object.keys(TABLES).map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.table = k; state.counts = null; render(); } }, T.tables[k]));
  const slider = (name, key, min, max, step, show) => {
    const value = h('b');
    const input = h('input', { type: 'range', min, max, step, value: String(state[key]), 'aria-label': name, onInput: () => { state[key] = Number(input.value); state.counts = null; render(); } });
    return { value, input, key, show, node: h('label', { class: 'gn__slide' }, h('span', {}, name, ' ', value), input) };
  };
  const sT = slider(T.temperature, 'temperature', 0, 2, 0.05, (v) => (v === 0 ? `0 (${T.greedy})` : f2(v)));
  const sK = slider(T.topK, 'topK', 1, 8, 1, (v) => (v >= 8 ? T.off : String(v)));
  const sP = slider(T.topP, 'topP', 0.1, 1, 0.05, (v) => (v >= 1 ? T.off : f2(v)));
  const logitLine = h('p', { class: 'gn__hint gn__mono' });
  const rows = h('div', { class: 'gn__nt', role: 'table' });
  const summary = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const drawBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--primary', onClick: () => { state.seed += 1; state.counts = draw(current().rows, 1000, state.seed); state.drawnWith = state.seed; render(); } }, T.draw);
  const hist = h('div', { class: 'gn__hist' });
  const histNote = h('p', { class: 'gn__hint', role: 'status' });

  body.replaceChildren(
    h('p', { class: 'gn__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.table), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.table }, ...tableButtons))),
    h('div', { class: 'gn__sliders' }, sT.node, sK.node, sP.node), logitLine, h('p', { class: 'gn__hint' }, T.order),
    h('div', { class: 'gn__thead gn__cols-nt' }, ...T.head.map((t) => h('span', {}, t))), rows, h('p', { class: 'gn__hint' }, T.legend), summary,
    h('div', { class: 'gn__drawbar' }, drawBtn, h('span', { class: 'gn__mono gn__seed' })), hist, histNote);

  const current = () => pipeline(TABLES[state.table], { temperature: state.temperature, topK: state.topK >= 8 ? 0 : state.topK, topP: state.topP });

  function render() {
    tableButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(TABLES)[i] === state.table)));
    for (const sl of [sT, sK, sP]) { sl.value.textContent = sl.show(state[sl.key]); sl.input.setAttribute('aria-valuetext', sl.show(state[sl.key])); }
    const table = TABLES[state.table];
    logitLine.textContent = `${T.table}: ${table.tokens.map((t, i) => `${t} ${table.logits[i].toFixed(1)}`).join(', ')}`;
    const r = current();
    rows.replaceChildren(...r.rows.map((row) => {
      const cut = !row.keptP;
      const why = !row.keptK ? T.cutK : !row.keptP ? T.cutP : '';
      return h('div', { class: `gn__ntrow${cut ? ' is-cut' : ''}`, role: 'row' },
        h('b', { class: 'gn__w' }, row.token, why ? h('small', {}, ` ${why}`) : null),
        h('span', { class: 'gn__weight' }, h('span', { class: 'gn__bar', 'aria-hidden': 'true' }, h('i', { style: `width:${row.p * 100}%` })), h('span', { class: 'gn__mono' }, pct(row.p))),
        h('span', { class: 'gn__mono gn__strong' }, cut ? '0' : pct(row.final)));
    }));
    const kept = r.rows.filter((x) => x.keptP);
    summary.textContent = `${T.summary(sT.show(state.temperature), sK.show(state.topK), sP.show(state.topP))} ${T.kept(r.kept, pct(kept.reduce((s, x) => s + x.p, 0)))} ${T.entropy(f2(entropyBits(r.rows.map((x) => x.p))), f2(entropyBits(r.rows.map((x) => x.final))))}`;
    body.querySelector('.gn__seed').textContent = state.seed ? T.seed(state.seed) : '';
    if (state.counts) {
      const max = Math.max(...state.counts, ...r.rows.map((x) => x.final * 1000));
      hist.replaceChildren(...r.rows.map((row, i) => h('div', { class: 'gn__col' },
        h('span', { class: 'gn__colbar', style: `height:${(state.counts[i] / max) * 100}%` }),
        h('i', { class: 'gn__colmark', style: `bottom:${(row.final * 1000 / max) * 100}%`, title: `${T.expected}: ${(row.final * 1000).toFixed(0)}` }),
        h('small', {}, h('span', {}, row.token), h('b', { class: 'gn__mono' }, String(state.counts[i]))))));
      const outside = r.rows.reduce((s, row, i) => s + (row.final === 0 ? state.counts[i] : 0), 0);
      histNote.textContent = T.drawnNote(state.drawnWith, outside);
    } else {
      hist.replaceChildren();
      histNote.textContent = T.noDraw;
    }
  }
  render();
}
