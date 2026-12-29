import { h } from '../dom.js';
import { PLAY_GENAI_X } from '../../../config/play-genai-x.js';
import { DOCS, LAB_B, QUERY, THRESHOLDS, agree, convert, score } from '../traces/genaiEmbMetrics.js';

export const SHEET = 'genaix';
const T = PLAY_GENAI_X.metrics;
const f3 = (x) => x.toFixed(3);
const vec = (v) => `[${v.map((x) => Number(x.toFixed(3))).join(', ')}]`;

/** Section 3 and Part 1 of lesson 03: one query and four documents scored by dot product, cosine and L2 distance, with every number editable and a switch that divides each vector by its length. */
export function mount(body) {
  const state = { query: [...QUERY], docs: DOCS.map((d) => ({ id: d.id, v: [...d.v] })), normalise: false, percent: 85 };
  const inputs = [];
  const field = (who, vector, i) => {
    const input = h('input', { type: 'number', step: '0.1', class: 'gx__num', inputmode: 'decimal', 'aria-label': (i ? T.yLabel : T.xLabel)(who), value: String(vector[i]),
      onInput: () => { const x = Number(input.value); if (input.value !== '' && Number.isFinite(x)) { vector[i] = x; render(); } } });
    inputs.push({ input, vector, i });
    return input;
  };
  const row = (name, who, vector) => h('div', { class: 'gx__vec' }, h('span', { class: 'gx__vname' }, name), field(who, vector, 0), field(who, vector, 1));
  const vectorsBox = h('div', { class: 'gx__vecs' }, row(T.queryLabel, T.queryLabel, state.query), ...state.docs.map((d) => row(d.id, T.docLabel(d.id), d.v)));
  const reset = (lab) => {
    const from = [QUERY, ...DOCS.map((d) => (lab && d.id === 'B' ? LAB_B : d.v))];
    [state.query, ...state.docs.map((d) => d.v)].forEach((v, k) => v.splice(0, 2, ...from[k]));
    for (const x of inputs) x.input.value = String(x.vector[x.i]);
    render();
  };
  const presets = [['lesson', false], ['lab', true]].map(([id, lab]) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => reset(lab) }, T.presets[id]));
  const check = h('input', { type: 'checkbox', onChange: () => { state.normalise = check.checked; render(); } });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const tableBox = h('div', { class: 'gx__tablewrap' });
  const ranks = h('div', { class: 'gx__ranks' });
  const note = h('p', { class: 'gx__hint' });
  const slider = h('input', { type: 'range', min: '0', max: '99', step: '1', 'aria-label': T.thresholdLabel, onInput: () => { state.percent = Number(slider.value); render(); } });
  const sliderValue = h('b', { class: 'gx__mono' });
  const facts = h('div', { class: 'gx__facts' });
  const convTable = h('div', { class: 'gx__tablewrap' });

  body.append(h('p', { class: 'gx__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gx__btnrow', role: 'group', 'aria-label': T.presetsLabel }, h('span', { class: 'gx__hint' }, T.presetsLabel), ...presets),
    vectorsBox, h('label', { class: 'gx__check' }, check, ' ', T.normalise), result, tableBox, ranks, note,
    h('h4', { class: 'gx__h' }, T.thresholdTitle),
    h('label', { class: 'gx__slide' }, h('span', {}, T.thresholdLabel, ' ', sliderValue), slider), facts, convTable, h('p', { class: 'gx__hint' }, T.thresholdNote),
    h('h4', { class: 'gx__h' }, T.recordedTitle),
    h('div', { class: 'gx__tablewrap' }, h('table', { class: 'gx__table' }, h('thead', {}, h('tr', {}, ...T.recordedHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...T.recordedRows.map((r) => h('tr', {}, h('th', { scope: 'row' }, r[0]), ...r.slice(1).map((c) => h('td', {}, c))))))),
    h('p', { class: 'gx__hint' }, T.recordedNote));

  function render() {
    const s = score(state.query, state.docs, state.normalise);
    result.textContent = agree(s.rankings) ? T.same(s.rankings) : T.differ(s.rankings);
    note.textContent = agree(s.rankings) ? T.sameNote : T.differNote;
    tableBox.replaceChildren(h('table', { class: 'gx__table' }, h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...s.rows.map((r) => h('tr', {}, h('th', { scope: 'row' }, r.id), h('td', {}, vec(r.v)), h('td', {}, f3(r.norm)), h('td', {}, f3(r.dot)), h('td', {}, f3(r.cos)), h('td', {}, f3(r.l2)))))));
    ranks.replaceChildren(...['dot', 'cosine', 'l2'].map((k) => h('p', { class: 'gx__rank' }, h('span', { class: 'gx__ranklabel' }, T.rankLabels[k]), h('b', { class: 'gx__mono' }, s.rankings[k].join(' > ')))));
    const t = state.percent / 100;
    const c = convert(t);
    slider.value = String(state.percent);
    slider.setAttribute('aria-valuetext', T.thresholdValue(t));
    sliderValue.textContent = T.thresholdValue(t);
    const fact = (key, value) => h('p', { class: 'gx__fact' }, h('span', { class: 'gx__factlabel' }, T.thresholdFacts[key]), h('b', {}, value), h('small', {}, T.thresholdHow[key]));
    facts.replaceChildren(fact('distance', c.distance.toFixed(2)), fact('l2', c.l2.toFixed(4)), fact('slip', c.admitted.toFixed(5)));
    convTable.replaceChildren(h('table', { class: 'gx__table' }, h('thead', {}, h('tr', {}, ...T.thresholdHead.map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, ...THRESHOLDS.map((u) => h('tr', { class: u === t ? 'is-now' : '' }, h('th', { scope: 'row' }, u.toFixed(2)), h('td', {}, (1 - u).toFixed(2)), h('td', {}, convert(u).l2.toFixed(4)))))));
  }
  render();
}
