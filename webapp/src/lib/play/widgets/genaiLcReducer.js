import { h, whole } from '../dom.js';
import { PLAY_GENAI_U } from '../../../config/play-genai-u.js';
import { LAB_HOPS, LIST_REDUCERS, PROGRAM2_HOPS, WRITE_REDUCERS, doubling, parallelWrites, row } from '../traces/genaiLcReducer.js';

export const SHEET = 'genaiu';
const T = PLAY_GENAI_U.reducer;
const num = (x) => x.toLocaleString('en-US');
const NAMES = { add: 'operator.add', last20: 'keep the last 20', last5: 'keep the last 5' };

/** What a reducer does to the writes of a node: a list that doubles when a node returns the whole state (and the two bounded reducers of the lab), and two parallel writes of 3 and 5 under five reducers. */
export function mount(body) {
  const s = { red: 'add', hops: 10, a: 3, b: 5, redB: 'add' };

  const redSel = h('select', { class: 'lec-input gu__select', 'aria-label': T.reducerLabel, onChange: () => { s.red = redSel.value; renderA(); } }, ...LIST_REDUCERS.map((r) => h('option', { value: r.id }, T.reducers[r.id])));
  const hopsValue = h('b', { class: 'gu__mono' });
  const hopsRange = h('input', { type: 'range', min: '1', max: '20', step: '1', 'aria-label': T.hopsLabel, onInput: () => { s.hops = whole(hopsRange.value, 1, 20, s.hops); renderA(); } });
  const resultA = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const bars = h('div', { class: 'gu__bars' });
  const tableA = h('div', { class: 'gu__tablewrap' });

  const num2 = (label, key) => {
    const input = h('input', { type: 'number', class: 'lec-input gu__num', step: '1', min: '-99', max: '99', 'aria-label': label, onInput: () => { s[key] = whole(input.value, -99, 99, s[key]); renderB(); } });
    input.value = String(s[key]);
    return h('label', { class: 'gu__field' }, h('span', {}, label), input);
  };
  const redSelB = h('select', { class: 'lec-input gu__select', 'aria-label': T.reducerB, onChange: () => { s.redB = redSelB.value; renderB(); } }, ...WRITE_REDUCERS.map((r) => h('option', { value: r.id }, T.reducersB[r.id])));
  const verdictB = h('p', { class: 'gu__verdict', role: 'status', 'aria-atomic': 'true' });
  const stepsB = h('p', { class: 'gu__hint gu__mono' });

  body.append(h('p', { class: 'gu__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('h4', { class: 'gu__h' }, T.partA),
    h('label', { class: 'gu__field' }, h('span', {}, T.reducerLabel), redSel),
    h('label', { class: 'gu__slide' }, h('span', {}, T.hopsLabel, ' ', hopsValue), hopsRange),
    resultA, bars, h('p', { class: 'gu__hint' }, T.scale), h('p', { class: 'gu__hint' }, T.hide),
    h('h4', { class: 'gu__h' }, T.tableTitle), tableA,
    h('h4', { class: 'gu__h' }, T.partB), h('p', { class: 'gu__hint' }, T.toyB),
    h('div', { class: 'gu__sliders' }, num2(T.writeA, 'a'), num2(T.writeB, 'b')),
    h('label', { class: 'gu__field' }, h('span', {}, T.reducerB), redSelB), verdictB, stepsB, h('p', { class: 'gu__hint' }, T.minNote));

  function renderA() {
    const cap = LIST_REDUCERS.find((r) => r.id === s.red).cap;
    const r = row(s.hops, cap);
    hopsValue.textContent = String(s.hops); hopsRange.value = String(s.hops);
    hopsRange.setAttribute('aria-valuetext', T.hopsValue(s.hops));
    redSel.value = s.red;
    resultA.textContent = T.result(s.hops, NAMES[s.red], num(r.partial), num(r.whole), cap == null && r.whole === doubling(s.hops));
    const bar = (what, n) => h('div', { class: 'gu__bar', role: 'img', 'aria-label': T.barLabel(what, num(n)) },
      h('span', { class: 'gu__barname' }, what), h('span', { class: 'gu__bartrack' }, h('i', { class: 'gu__barfill', style: `width: ${(Math.log2(n + 1) / 20) * 100}%` })), h('span', { class: 'gu__barval' }, num(n)));
    bars.replaceChildren(bar(T.partial, r.partial), bar(T.whole, r.whole));
    const hopsList = [...new Set([...PROGRAM2_HOPS, ...LAB_HOPS, s.hops])].sort((x, y) => x - y);
    tableA.replaceChildren(h('table', { class: 'gu__table gu__table--num' }, h('thead', {}, h('tr', {}, ...T.tableHead.map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, ...hopsList.map((t) => { const x = row(t, cap); return h('tr', { class: t === s.hops ? 'is-now' : '' }, h('th', { scope: 'row' }, String(t)), h('td', {}, num(x.partial)), h('td', {}, num(x.whole))); }))));
  }

  function renderB() {
    const r = parallelWrites(s.a, s.b, s.redB);
    redSelB.value = s.redB;
    verdictB.className = `gu__verdict ${r.error ? 'gu__verdict--bad' : 'gu__verdict--ok'}`;
    verdictB.textContent = r.error ? T.errorB(r.error) : T.resultB(r.result);
    stepsB.textContent = r.error ? '' : T.steps(r.steps);
    stepsB.hidden = !!r.error;
  }
  renderA();
  renderB();
}
