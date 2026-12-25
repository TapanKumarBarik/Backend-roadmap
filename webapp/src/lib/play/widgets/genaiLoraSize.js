import { h } from '../dom.js';
import { PLAY_GENAI_L } from '../../../config/play-genai-l.js';
import { num } from '../format.js';
import { MATRICES, MODELS, TARGET_SETS, size } from '../traces/genaiLoraSize.js';

export const SHEET = 'genail';
const T = PLAY_GENAI_L.lora;
const MODEL_KEYS = Object.keys(MODELS);
const SET_KEYS = Object.keys(TARGET_SETS);
const MAX_RANK = 128;
const pct = (x) => (x < 0.1 ? x.toFixed(3) : x.toFixed(2));
const sameSet = (a, b) => a.length === b.length && a.every((m) => b.includes(m));

/** Pick a model, the matrices that get an adapter and a rank r; see how many numbers the adapter has, where they are, and the training memory against full fine-tuning. */
export function mount(body) {
  const state = { model: 'llama', targets: [...TARGET_SETS.all], r: 16 };

  const modelButtons = MODEL_KEYS.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.model = k; render(); } }, T.models[k]));
  const setButtons = SET_KEYS.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.targets = [...TARGET_SETS[k]]; render(); } }, T.sets[k]));
  const checks = MATRICES.map((m) => {
    const box = h('input', { type: 'checkbox', 'aria-label': T.matrixLabel(m), onChange: () => { state.targets = MATRICES.filter((x) => (x === m ? box.checked : state.targets.includes(x))); render(); } });
    return { box, node: h('label', { class: 'gl__check' }, box, ' ', m) };
  });
  const rankValue = h('b', { class: 'gl__mono' });
  const rank = h('input', { type: 'range', min: '1', max: String(MAX_RANK), step: '1', value: String(state.r), 'aria-label': T.rank, onInput: () => { state.r = Number(rank.value); render(); } });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const facts = h('div', { class: 'gl__facts' });
  const tableBox = h('div', { class: 'gl__tablewrap' });
  const memory = h('div', { class: 'gl__mem' });
  const memoryNote = h('p', { class: 'gl__hint' });

  body.replaceChildren(
    h('p', { class: 'gl__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.modelLabel), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.modelLabel }, ...modelButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.setsLabel), h('div', { class: 'lec-seg gl__segwrap', role: 'group', 'aria-label': T.setsLabel }, ...setButtons))),
    h('div', { class: 'gl__checks' }, ...checks.map((c) => c.node)),
    h('label', { class: 'gl__slide' }, h('span', {}, rankValue), rank),
    result, facts,
    h('h4', { class: 'gl__h' }, T.tableTitle), tableBox, h('p', { class: 'gl__hint' }, T.tableFormula),
    h('h4', { class: 'gl__h' }, T.memoryTitle), memory, memoryNote);

  const fact = (label, value, note) => h('p', { class: 'gl__fact' }, h('span', { class: 'gl__factlabel' }, label), h('b', {}, value), note ? h('small', {}, note) : null);

  function render() {
    const s = size(state.model, state.targets, state.r);
    const c = s.model;
    modelButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(MODEL_KEYS[i] === state.model)));
    setButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(sameSet(TARGET_SETS[SET_KEYS[i]], state.targets))));
    checks.forEach((x, i) => { x.box.checked = state.targets.includes(MATRICES[i]); });
    rankValue.textContent = T.rankValue(state.r);
    rank.value = String(state.r);
    rank.setAttribute('aria-valuetext', T.rankValue(state.r));

    const setName = SET_KEYS.map((k) => (sameSet(TARGET_SETS[k], state.targets) ? T.sets[k] : null)).find(Boolean) || `${s.targets.length} matrices`;
    result.textContent = s.targets.length ? T.sumLine(setName, state.r, num(s.adapter), pct(s.pctOfBlock)) : T.none;
    facts.replaceChildren(
      fact(T.facts.adapter, num(s.adapter), T.factNotes.adapter(c.layers)),
      fact(T.facts.ofBlock, `${pct(s.pctOfBlock)}%`, T.factNotes.ofBlock(num(s.block))),
      fact(T.facts.ofTotal, `${pct(s.pctOfTotal)}%`, T.factNotes.ofTotal(num(s.total))),
      fact(T.facts.file, `${s.fileMB.toFixed(1)} MB`, T.factNotes.file),
      fact(T.facts.perRank, num(s.perRank)));

    const head = h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)));
    const rows = s.rows.map((r) => h('tr', {}, h('th', { scope: 'row' }, r.name), h('td', {}, `${num(r.dIn)} x ${num(r.dOut)}`), h('td', {}, num(r.each)), h('td', {}, num(r.all))));
    rows.push(h('tr', { class: 'is-now' }, h('th', { scope: 'row' }, T.tableTotal), h('td', {}, ''), h('td', {}, num(s.oneBlock)), h('td', {}, num(s.adapter))));
    tableBox.replaceChildren(h('table', { class: 'gl__table' }, h('thead', {}, head), h('tbody', {}, ...rows)));

    const top = Math.max(s.fullGB, s.loraGB);
    const bar = (label, gb, parts) => h('div', { class: 'gl__bar' },
      h('span', { class: 'gl__barlabel' }, label),
      h('span', { class: 'gl__track', role: 'img', 'aria-label': `${label}: ${T.gb(gb.toFixed(1))}` }, ...parts),
      h('b', { class: 'gl__mono' }, T.gb(gb.toFixed(1))));
    memory.replaceChildren(
      bar(T.fullLabel, s.fullGB, [h('i', { class: 'gl__seg gl__seg--full', style: `width:${(s.fullGB / top) * 100}%` })]),
      bar(T.loraLabel, s.loraGB, [h('i', { class: 'gl__seg gl__seg--base', style: `width:${(s.baseGB / top) * 100}%` }), h('i', { class: 'gl__seg gl__seg--adapter', style: `width:${(s.adapterStateGB / top) * 100}%` })]),
      h('p', { class: 'gl__hint gl__mono' }, T.loraSplit(s.baseGB.toFixed(1), s.adapterStateGB.toFixed(2))),
      h('p', { class: 'gl__hint' }, T.ratio(s.ratio.toFixed(1)), ' ', T.baseShare(((100 * s.baseGB) / s.loraGB).toFixed(0))),
      h('p', { class: 'gl__hint' }, T.fits(s.fullGB.toFixed(1), s.loraGB.toFixed(1), s.fullGB < 24, s.loraGB < 24)));
    memoryNote.textContent = T.memoryNote;
  }
  render();
}
