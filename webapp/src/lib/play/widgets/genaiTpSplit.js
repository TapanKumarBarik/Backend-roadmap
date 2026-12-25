import { h, whole } from '../dom.js';
import { PLAY_GENAI_O } from '../../../config/play-genai-o.js';
import { DEGREES, MODELS, SIZES, TOKENS, blockSize, commCost, dataParallelGB, divides, fitsAt, mlpSplit, statesGiB } from '../traces/genaiTpSplit.js';

export const SHEET = 'genaio';
const T = PLAY_GENAI_O.tp;
const num = (x) => x.toLocaleString('en-US');

/** Cut one MLP block over P GPUs, by columns then rows or the wrong way, and see the error, what each GPU holds, and what the all-reduces of a whole model cost over NVLink and PCIe. */
export function mount(body) {
  const state = { P: 8, cut: 'columns', model: 'mistral', tokens: TOKENS };
  const seg = (label, names, key, set) => {
    const buttons = Object.keys(names).map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { set(k); render(); } }, names[k]));
    return { buttons, node: h('div', { class: 'lec-field' }, h('span', {}, label), h('div', { class: 'lec-seg go__segwrap', role: 'group', 'aria-label': label }, ...buttons)), keys: Object.keys(names), key };
  };
  const gpus = seg(T.gpus, Object.fromEntries(DEGREES.map((P) => [P, String(P)])), 'P', (k) => { state.P = Number(k); });
  const cuts = seg(T.cutLabel, T.cuts, 'cut', (k) => { state.cut = k; });
  const models = seg(T.modelLabel, T.models, 'model', (k) => { state.model = k; });
  const tokens = h('input', { type: 'number', class: 'lec-input go__num', min: '1', max: '1048576', step: '1', value: String(state.tokens), 'aria-label': T.tokensLabel, onInput: () => { state.tokens = whole(tokens.value, 1, 1048576, state.tokens); render(); } });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const mats = h('div', { class: 'go__mats' });
  const note = h('p', { class: 'go__hint' });
  const facts = h('div', { class: 'go__facts' });
  const real = h('div', { class: 'go__facts' });
  const comm = h('div', { class: 'go__facts' });
  const commNote = h('p', { class: 'go__hint' });
  const divide = h('p', { class: 'go__hint', role: 'status' });
  const states = h('div', { class: 'go__tablewrap' });
  const fact = (label, value, how, kind) => h('p', { class: `go__fact${kind ? ` go__fact--${kind}` : ''}` }, h('span', { class: 'go__factlabel' }, label), h('b', {}, value), how ? h('small', {}, how) : null);
  const heading = (t) => h('h4', { class: 'go__h' }, t);

  body.append(h('p', { class: 'go__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, gpus.node, cuts.node), result, heading(T.stripsTitle), mats, note, facts,
    heading(T.realTitle), real,
    heading(T.commTitle), h('div', { class: 'lec-controls' }, models.node, h('label', { class: 'lec-field' }, h('span', {}, T.tokensLabel), tokens)), comm, commNote, divide,
    heading(T.statesTitle), states, h('p', { class: 'go__hint' }, T.statesNote));

  const strips = (P, vertical, what) => h('div', { class: `go__strips${vertical ? ' go__strips--col' : ''}`, role: 'img', 'aria-label': `${what[0]}: ${P} strips` },
    ...Array.from({ length: P }, (_, g) => h('i', { class: `go__strip go__strip--${g % 4}`, title: T.strip(g, what[1]) }, String(g))));

  function render() {
    const { P, cut } = state;
    gpus.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(DEGREES[i] === P)));
    cuts.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(cuts.keys[i] === cut)));
    models.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(models.keys[i] === state.model)));
    const run = mlpSplit(P, cut);
    const what = T.stripWhat[cut];
    const errText = run.error === 0 ? '0' : run.error < 1e-3 ? run.error.toExponential(1) : run.error.toFixed(2);
    result.textContent = T.result(P, cut, errText, T.cutShort);
    mats.replaceChildren(
      h('figure', { class: 'go__mat' }, h('figcaption', {}, T.matrixA), strips(P, cut === 'rows', [T.matrixA, what[0]])),
      h('figure', { class: 'go__mat' }, h('figcaption', {}, T.matrixB), cut === 'columns' ? strips(P, true, [T.matrixB, what[1]]) : h('div', { class: 'go__strips', role: 'img', 'aria-label': T.allOfB }, h('i', { class: 'go__strip go__strip--0' }, T.allOfB))));
    note.textContent = `${T.holds(cut, P)} ${cut === 'columns' ? T.noteColumns : T.noteRows}`;
    facts.replaceChildren(
      fact(T.errorLabel, errText, P === 1 ? T.errorOne : cut === 'columns' ? T.errorColumns : T.errorRows, P > 1 && cut === 'rows' ? 'bad' : null),
      fact(T.sumsLabel, P === 1 ? '0' : cut === 'columns' ? '1' : '2', P === 1 ? '' : cut === 'columns' ? T.sumsColumns : T.sumsRows));
    const b = blockSize(P, state.tokens);
    real.replaceChildren(fact(T.weights, num(b.weights), T.weightsHow(b.weights, b.weightsMiB)), fact(T.payload, `${num(b.payloadMiB)} MiB`, T.payloadHow));

    const m = MODELS[state.model];
    const c = commCost(state.model, P, state.tokens);
    if (!c) { comm.replaceChildren(); commNote.textContent = T.noComm; } else if (P === 1) { comm.replaceChildren(); commNote.textContent = T.oneGpu; } else {
      comm.replaceChildren(fact(T.tensor, `${num(c.tensorMiB)} MiB`, T.tensorHow(state.tokens, m.hidden)), fact(T.layer, `${num(c.perLayerMiB)} MiB`, T.layerHow),
        fact(T.step, `${c.stepGB.toFixed(2)} GB`, T.stepHow(c.allReduces)), fact(T.time, `${c.nvlinkMs.toFixed(1)} to ${c.pcieMs.toFixed(1)} ms`, `${T.timeHow(c.nvlinkMs, c.pcieMs)}. ${T.pcieRatio(c.pcieMs / c.nvlinkMs)}.`, 'warn'));
      commNote.textContent = state.model === 'mistral' ? T.dataParallel(dataParallelGB(P)) : '';
    }
    const d = divides(state.model, P);
    divide.textContent = `${T.divideTitle} ${d.bad.length ? T.divideNo(m.name, d.bad, P) : T.divideYes(m.name, d.fields, P)}`;

    states.replaceChildren(h('table', { class: 'go__table' }, h('thead', {}, h('tr', {}, ...T.statesHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...Object.keys(SIZES).map((k) => h('tr', {}, h('th', { scope: 'row' }, T.sizes[k]),
        ...DEGREES.map((Q) => h('td', { class: Q === P ? 'is-now' : null }, T.statesCell(statesGiB(k, Q))))
        , h('td', {}, T.firstFit(fitsAt(k))))))));
  }
  render();
}
