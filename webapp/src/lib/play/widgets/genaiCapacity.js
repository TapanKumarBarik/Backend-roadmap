import { h } from '../dom.js';
import { PLAY_GENAI_G } from '../../../config/play-genai-g.js';
import { FACTORS, REQUESTS, auxFor, capacityFor, hasMeasuredP, lessonAux, smallestFactor } from '../traces/genaiCapacity.js';

export const SHEET = 'genaig';
const T = PLAY_GENAI_G.capacity;
const MIN_STEP = 10; // factor 0.50
const MAX_STEP = 60; // factor 3.00
const MAX_COUNT = 200;
const f2 = (x) => x.toFixed(2);
const f4 = (x) => x.toFixed(4);
const pct1 = (x) => `${(x * 100).toFixed(1)}%`;
const pct0 = (x) => `${(x * 100).toFixed(0)}%`;
const stepOf = (factor) => Math.round(factor / 0.05);

/** Set how many tokens each of 4 experts is asked for and the capacity factor: tokens dropped against slots left empty, the factor that is enough, and the Switch auxiliary loss of that load. */
export function mount(body) {
  const { before, after } = lessonAux();
  const PRESETS = {
    even: REQUESTS.even, section3: REQUESTS.section3, hot: REQUESTS.hot, before: before.counts, after: after.counts, one: [64, 0, 0, 0]
  };
  const state = { counts: REQUESTS.section3.slice(), step: stepOf(1.0), pMode: 'measured', preset: 'section3' };

  const presetButtons = Object.keys(PRESETS).map((name) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.counts = PRESETS[name].slice(); state.preset = name; render(); } }, T.presetNames[name]));
  const inputs = state.counts.map((v, e) => h('input', { type: 'number', min: '0', max: String(MAX_COUNT), step: '1', class: 'lec-input gg__num', value: String(v), 'aria-label': T.countLabel(e),
    onInput: () => { const n = Number(inputs[e].value); if (inputs[e].value !== '' && Number.isInteger(n) && n >= 0 && n <= MAX_COUNT) { state.counts[e] = n; state.preset = null; render(); } } }));
  const total = h('b', { class: 'gg__mono' });
  const factorValue = h('b', { class: 'gg__mono' });
  const factorInput = h('input', { type: 'range', min: String(MIN_STEP), max: String(MAX_STEP), step: '1', value: String(state.step), 'aria-label': T.factor, onInput: () => { state.step = Number(factorInput.value); render(); } });
  const factorButtons = FACTORS.map((f) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.step = stepOf(f); render(); } }, f2(f)));
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const slots = h('ul', { class: 'gg__slots', 'aria-label': T.slotsTitle });
  const legend = h('ul', { class: 'gg__legend' },
    h('li', {}, h('i', { class: 'gg__sw gg__sw--kept' }), T.legend.kept), h('li', {}, h('i', { class: 'gg__sw gg__sw--empty' }), T.legend.empty), h('li', {}, h('i', { class: 'gg__sw gg__sw--dropped' }), T.legend.dropped));
  const facts = h('div', { class: 'gg__facts' });
  const useNeed = h('button', { type: 'button', class: 'ui-btn ui-btn--sm' });
  const tableBox = h('div', { class: 'gg__tablewrap' });
  const pButtons = Object.keys(T.pModes).map((m) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.pMode = m; render(); } }, T.pModes[m]));
  const pNote = h('p', { class: 'gg__hint' });
  const auxBox = h('div', { class: 'gg__tablewrap' });
  const auxResult = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const auxNote = h('p', { class: 'gg__hint' });

  body.replaceChildren(
    h('p', { class: 'gg__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'lec-seg gg__segwrap', role: 'group', 'aria-label': T.presets }, ...presetButtons))),
    h('div', { class: 'gg__inline' }, ...inputs.map((input, e) => h('label', { class: 'gg__numlabel' }, h('span', {}, `E${e}`), input)), h('p', { class: 'gg__hint' }, total)),
    h('div', { class: 'gg__sliders' }, h('label', { class: 'gg__slide' }, h('span', {}, T.factor, ' ', factorValue), factorInput)),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.factorButtons), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.factorButtons }, ...factorButtons))),
    result,
    h('h4', { class: 'gg__h' }, T.slotsTitle), slots, legend, facts, h('div', { class: 'gg__row' }, useNeed),
    h('h4', { class: 'gg__h' }, T.tableTitle), tableBox, h('p', { class: 'gg__hint' }, T.tableNote),
    h('h4', { class: 'gg__h' }, T.auxTitle), h('p', { class: 'gg__formula' }, T.auxFormula), h('p', { class: 'gg__hint' }, T.auxHow),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.pLabel), h('div', { class: 'lec-seg gg__segwrap', role: 'group', 'aria-label': T.pLabel }, ...pButtons))),
    pNote, auxBox, auxResult, auxNote);

  const fact = (label, value, how, kind) => h('p', { class: `gg__fact${kind ? ` gg__fact--${kind}` : ''}` }, h('span', { class: 'gg__factlabel' }, label), h('b', {}, value), how ? h('small', {}, how) : null);

  function render() {
    const factor = state.step * 0.05; // as the lesson's grid computes it
    const counts = state.counts;
    presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(PRESETS)[i] === state.preset)));
    inputs.forEach((n, e) => { n.value = String(counts[e]); });
    const sum = counts.reduce((a, b) => a + b, 0);
    total.textContent = T.totalNow(sum);
    factorValue.textContent = f2(factor);
    factorInput.value = String(state.step);
    factorInput.setAttribute('aria-valuetext', `${T.factor} ${f2(factor)}`);
    factorButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(state.step === stepOf(FACTORS[i]))));

    const r = capacityFor(counts, factor);
    result.textContent = sum === 0 ? T.resultNone : T.result(f2(factor), r.capacity, r.dropped, r.total, pct1(r.droppedShare), r.empty, r.slots, pct0(r.emptyShare));

    // one row of slots per expert: the width is relative to the larger of the slots and the tokens asked, so every row shares one scale
    const widest = Math.max(1, r.capacity, ...counts);
    slots.replaceChildren(...counts.map((c, e) => {
      const kept = Math.min(c, r.capacity);
      const dropped = Math.max(0, c - r.capacity);
      const empty = Math.max(0, r.capacity - c);
      const seg = (cls, n) => (n > 0 ? h('i', { class: `gg__seg gg__seg--${cls}`, style: `width:${(n / widest * 100).toFixed(2)}%` }) : null);
      return h('li', { class: 'gg__slot' },
        h('span', { class: 'gg__slotline' }, T.slotLine(e, c, r.capacity, kept, dropped, empty)),
        h('span', { class: 'gg__bar', role: 'img', 'aria-label': T.slotLine(e, c, r.capacity, kept, dropped, empty) }, seg('kept', kept), seg('empty', empty), seg('dropped', dropped)));
    }));

    const need = smallestFactor(counts);
    facts.replaceChildren(
      fact(T.facts.capacity, String(r.capacity), T.facts.capacityHow(f2(factor), r.total, r.n)),
      fact(T.facts.dropped, String(r.dropped), T.facts.droppedHow(pct1(r.droppedShare)), r.dropped ? 'bad' : null),
      fact(T.facts.empty, String(r.empty), T.facts.emptyHow(r.slots, pct0(r.emptyShare)), r.empty ? 'warn' : null),
      fact(T.facts.need, need ? f2(need.factor) : '—', need ? T.facts.needHow(need.dropped, need.empty, pct0(need.emptyShare)) : T.facts.needNone));
    useNeed.hidden = !need;
    if (need) { useNeed.textContent = T.setNeed(f2(need.factor)); useNeed.onclick = () => { state.step = stepOf(need.factor); render(); }; }

    tableBox.replaceChildren(h('table', { class: 'gg__table' },
      h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...FACTORS.map((fct) => {
        const x = capacityFor(counts, fct);
        return h('tr', { class: state.step === stepOf(fct) ? 'is-now' : null },
          h('th', { scope: 'row' }, f2(fct)), h('td', {}, String(x.capacity)), h('td', {}, sum ? `${x.dropped} (${pct1(x.droppedShare)})` : '0'), h('td', {}, String(x.empty)));
      }))));

    // the auxiliary loss of the same load
    const measuredHere = hasMeasuredP(counts);
    pButtons[0].disabled = !measuredHere;
    const mode = state.pMode === 'measured' && !measuredHere ? 'follows' : state.pMode;
    pButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(T.pModes)[i] === mode)));
    pNote.textContent = T.pModeNotes[mode];
    const aux = auxFor(counts, mode);
    auxBox.replaceChildren(h('table', { class: 'gg__table' },
      h('thead', {}, h('tr', {}, ...T.auxHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...counts.map((c, e) => h('tr', {},
        h('th', { scope: 'row' }, String(e)), h('td', {}, String(c)), h('td', {}, aux.f[e].toFixed(3)), h('td', {}, aux.P[e].toFixed(3)), h('td', {}, (aux.f[e] * aux.P[e]).toFixed(4)))))));
    auxResult.textContent = sum === 0 ? T.resultNone : T.auxResult(f4(aux.loss), '1.0000', f4(counts.length));
    auxNote.textContent = [T.auxSource[aux.source], aux.source === 'measured' ? T.auxFromLesson : '', aux.source === 'follows' && sum ? T.auxNoteFollows : '', aux.source === 'idle' ? T.auxNoteIdle : ''].filter(Boolean).join(' ');
  }
  render();
}
