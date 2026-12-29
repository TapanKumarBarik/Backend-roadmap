import { h, whole } from '../dom.js';
import { PLAY_GENAI_Y } from '../../../config/play-genai-y.js';
import { pyFixed } from '../traces/genaiPromptFormat.js';
import { GRADES, MAX_DROP, RUN_A, RUN_B, SLICES, dcg, dcgPieces, idealGrades, metrics, sliceGate } from '../traces/genaiRagMetrics.js';

export const SHEET = 'genaiy';
const T = PLAY_GENAI_Y.metrics;
const three = (x) => pyFixed(x, 3);
const signed = (x) => `${x >= 0 ? '+' : '-'}${pyFixed(Math.abs(x), 3)}`;
const NDCG = ['exp', 'linear', 'paper'];
/** @type {[string, (m: any) => number][]} */
const ROWS = [['hit', (m) => m.hit], ['recall', (m) => m.recall], ['precision', (m) => m.precision], ['rr', (m) => m.rr], ['ap', (m) => m.ap], ['exp', (m) => m.ndcg.exp], ['linear', (m) => m.ndcg.linear], ['paper', (m) => m.ndcg.paper]];

/** Program 1 of lesson 12: a ranked list you can reorder and regrade, the six metrics of it beside the lesson's runs A and B, the terms of nDCG, and the slice gate. */
export function mount(body) {
  const state = { order: [...RUN_A], grades: { ...GRADES }, k: 3, prose: SLICES.prose[2], sku: SLICES.sku[2] };

  const kValue = h('b', { class: 'gy__mono' });
  const kRange = h('input', { type: 'range', min: '1', max: '5', step: '1', 'aria-label': T.kLabel, onInput: () => { state.k = whole(kRange.value, 1, 5, state.k); render(); } });
  const loadA = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.order = [...RUN_A]; render(); } }, T.loadA);
  const loadB = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.order = [...RUN_B]; render(); } }, T.loadB);
  const resetGrades = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.grades = { ...GRADES }; render(); } }, T.resetGrades);

  const move = (i, to) => {
    if (to < 0 || to >= state.order.length) return;
    [state.order[i], state.order[to]] = [state.order[to], state.order[i]];
    render();
    const row = rows[to];
    (row.up.disabled ? row.down : row[to < i ? 'up' : 'down']).focus();
  };
  const rows = state.order.map((_, i) => {
    const doc = h('span', { class: 'gy__id' });
    const select = h('select', { class: 'lec-input gy__select', onChange: () => { state.grades[state.order[i]] = whole(select.value, 0, 3, 0); render(); } }, ...T.grades.map((g, v) => h('option', { value: String(v) }, g)));
    const up = h('button', { type: 'button', class: 'ui-btn ui-btn--sm gy__move', onClick: () => move(i, i - 1) }, '\u2191');
    const down = h('button', { type: 'button', class: 'ui-btn ui-btn--sm gy__move', onClick: () => move(i, i + 1) }, '\u2193');
    const place = h('span', { class: 'gy__place' });
    return { place, el: h('li', { class: 'gy__rank' }, place, doc, select, h('span', { class: 'gy__moves' }, up, down)), doc, select, up, down };
  });
  const caption = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const tableBox = h('div', { class: 'gy__tablewrap' });
  const dcgBox = h('div', { class: 'gy__tablewrap' });
  const dcgLine = h('p', { class: 'gy__hint' });
  const gateBox = h('div', { class: 'gy__tablewrap' });
  const gateVerdict = h('p', { class: 'gy__verdict', role: 'status', 'aria-atomic': 'true' });
  const sliceSlider = (label, key, hi) => {
    const value = h('b', { class: 'gy__mono' });
    const input = h('input', { type: 'range', min: '0', max: String(hi), step: '1', 'aria-label': label, onInput: () => { state[key] = whole(input.value, 0, hi, state[key]); render(); } });
    return { show() { value.textContent = String(state[key]); input.value = String(state[key]); input.setAttribute('aria-valuetext', `${state[key]} of ${hi}`); }, node: h('label', { class: 'gy__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const proseSlider = sliceSlider(T.gateProse, 'prose', 80);
  const skuSlider = sliceSlider(T.gateSku, 'sku', 20);

  body.append(h('p', { class: 'gy__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('h4', { class: 'gy__h' }, T.rankTitle), h('ol', { class: 'gy__ranks' }, ...rows.map((r) => r.el)),
    h('div', { class: 'gy__btnrow' }, loadA, loadB, resetGrades),
    h('label', { class: 'gy__slide' }, h('span', {}, T.kLabel, ' ', kValue), kRange),
    caption, h('h4', { class: 'gy__h' }, T.tableTitle), tableBox, h('p', { class: 'gy__hint' }, T.tableNote),
    h('h4', { class: 'gy__h' }, T.dcgTitle), dcgBox, dcgLine,
    h('h4', { class: 'gy__h' }, T.gateTitle), h('p', { class: 'gy__hint' }, T.gateToy), h('div', { class: 'gy__sliders' }, proseSlider.node, skuSlider.node), gateBox, gateVerdict, h('p', { class: 'gy__hint' }, T.gateNote));

  const table = (head, trs, extra = '') => h('table', { class: `gy__table ${extra}` }, h('thead', {}, h('tr', {}, ...head.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, ...trs));

  function render() {
    const k = state.k;
    kValue.textContent = String(k);
    kRange.value = String(k);
    kRange.setAttribute('aria-valuetext', `k = ${k}`);
    state.order.forEach((d, i) => {
      const r = rows[i];
      r.doc.textContent = d;
      r.place.replaceChildren(T.place(i + 1), i < k ? '' : h('small', {}, T.cut));
      r.select.value = String(state.grades[d]);
      r.select.setAttribute('aria-label', T.gradeLabel(d));
      r.up.disabled = i === 0;
      r.down.disabled = i === state.order.length - 1;
      r.up.setAttribute('aria-label', T.up(d));
      r.down.setAttribute('aria-label', T.down(d));
      r.el.classList.toggle('is-in', i < k);
    });
    const mine = metrics(state.order, state.grades, k);
    const a = metrics(RUN_A, state.grades, k);
    const b = metrics(RUN_B, state.grades, k);
    const differ = ROWS.filter(([, f]) => three(f(a)) !== three(f(b))).map(([id]) => id);
    const rest = ROWS.length - differ.length;
    const runs = differ.length === 0 ? T.runsSame : differ.every((id) => NDCG.includes(id)) ? T.runsOnlyNdcg(differ.length, rest) : T.runsOther([...differ.filter((id) => !NDCG.includes(id)).map((id) => T.short[id]), ...(differ.some((id) => NDCG.includes(id)) ? ['nDCG'] : [])].join(', '), rest);
    caption.textContent = T.caption(k, { hit: mine.hit, recall: three(mine.recall), precision: three(mine.precision), rr: three(mine.rr), ap: three(mine.ap), ndcg: three(mine.ndcg.exp) }, runs);
    tableBox.replaceChildren(table(T.tableHead, ROWS.map(([id, f]) => {
      const diff = three(f(a)) !== three(f(b));
      return h('tr', {}, h('th', { scope: 'row' }, T.names[id]), h('td', {}, three(f(mine))), h('td', {}, three(f(a))), h('td', {}, three(f(b))), h('td', { class: diff ? 'is-bad' : 'is-ok' }, h('small', {}, diff ? T.differ : T.same)));
    })));

    const pieces = dcgPieces(state.order, state.grades, k);
    const got = dcg(pieces.map((p) => p.grade));
    const ideal = dcg(idealGrades(state.grades, k));
    dcgBox.replaceChildren(table(T.dcgHead, pieces.map((p) => h('tr', {}, h('th', { scope: 'row' }, String(p.rank)), h('td', {}, p.doc), h('td', {}, String(p.grade)), h('td', {}, String(p.gain)), h('td', {}, three(p.value))))));
    dcgLine.textContent = ideal === 0 ? T.dcgNone : T.dcgLine(three(got), three(ideal), three(got / ideal));

    proseSlider.show(); skuSlider.show();
    const g = sliceGate({ prose: [80, SLICES.prose[1], state.prose], sku: [20, SLICES.sku[1], state.sku] });
    gateBox.replaceChildren(table(T.gateHead, [...g.rows, g.all].map((r) => h('tr', { class: g.failed.includes(r.name) ? 'is-bad-row' : '' }, h('th', { scope: 'row' }, r.name), h('td', {}, String(r.queries)), h('td', {}, three(r.before)), h('td', {}, three(r.after)),
      h('td', {}, signed(r.change), g.failed.includes(r.name) ? h('small', {}, `below -${MAX_DROP}`) : null)))));
    gateVerdict.textContent = T.gateVerdict(g.failed);
    gateVerdict.className = `gy__verdict gy__verdict--${g.pass ? 'ok' : 'bad'}`;
  }
  render();
}
