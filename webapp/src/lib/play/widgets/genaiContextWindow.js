import { h } from '../dom.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { num } from '../format.js';
import { FRAMING, LEASE, MODELS, attentionMadds, fitCount, fitWindow, kvBytesPerToken, kvGiB, llama70, pagedGiB, promptWork, pyFixed, reservedGiB, uniform } from '../traces/genaiContext.js';

export const SHEET = 'genaic';
const T = PLAY_GENAI.context;
const LENGTHS = [1000, 8000, 32000, 85000, 131072];
const pct1 = (x) => `${(x * 100).toFixed(1)}%`;
const f1 = (x) => x.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const gib = (x) => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Three arithmetic panels of lesson 11: what fits in a window, what the KV cache of a request takes, and where the quadratic part of attention starts to dominate. */
export function mount(body) {
  const state = { ...LEASE, model: 'llama31-70b', gqa: true, bytes: 2, tokens: 85000, pool: 400, power: 0 };

  // ── window ──
  const sliders = [];
  const slider = (key, label, min, max, step, show = num) => {
    const value = h('b');
    const input = h('input', { type: 'range', min, max, step, value: String(state[key]), 'aria-label': label, onInput: () => { state[key] = Number(input.value); render(); } });
    sliders.push({ key, show, value, input });
    return h('label', { class: 'gc__slide' }, h('span', {}, label, ' ', value), input);
  };
  const presetButtons = T.presets.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(state, LEASE, p.set); render(); } }, p.label));
  const bar = h('div', { class: 'gc__stack', role: 'img' });
  const barAfter = h('div', { class: 'gc__stack', role: 'img' });
  const legend = h('ul', { class: 'gc__legend' }, ...T.segments.map((s, i) => h('li', { class: `gc__chip gc__lg${i}` }, h('i'), s)));
  const turns = h('div', { class: 'gc__turns', role: 'img' });
  const windowNote = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const windowFacts = h('p', { class: 'gc__hint gc__mono' });

  // ── KV cache ──
  const modelSelect = h('select', { class: 'lec-input gc__select', 'aria-label': T.model, onChange: () => { state.model = modelSelect.value; render(); } },
    ...Object.entries(MODELS).map(([k, m]) => h('option', { value: k }, `${m.name} (${m.attention})`)));
  const gqaButtons = [true, false].map((on) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.gqa = on; render(); } }, on ? T.gqaOn : T.gqaOff));
  const byteButtons = [2, 1].map((b) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.bytes = b; render(); } }, T.bytes[b]));
  const lengthButtons = LENGTHS.map((n) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.tokens = n; render(); } }, num(n)));
  const kvFacts = h('div', { class: 'gc__facts' });
  const kvNote = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const kvTable = h('div', { class: 'gc__tablewrap' });

  // ── attention ──
  const powerInput = h('input', { type: 'range', min: '0', max: '7', step: '1', value: String(state.power), 'aria-label': T.promptLength, onInput: () => { state.power = Number(powerInput.value); render(); } });
  const powerValue = h('b');
  const workFacts = h('div', { class: 'gc__facts' });
  const shareBar = h('div', { class: 'gc__share', role: 'img' });
  const workNote = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const workTable = h('div', { class: 'gc__tablewrap' });

  body.replaceChildren(
    h('p', { class: 'gc__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('h4', { class: 'gc__h' }, T.h.window),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.tryThese), h('div', { class: 'gc__row' }, ...presetButtons))),
    h('div', { class: 'gc__sliders' },
      slider('window', T.window, 128, 8192, 64), slider('reserve', T.reserve, 0, 2000, 10), slider('system', T.system, 0, 300, 1),
      slider('user', T.user, 1, 300, 1), slider('assistant', T.assistant, 1, 400, 1), slider('question', T.question, 1, 300, 1), slider('exchanges', T.exchanges, 0, 40, 1)),
    h('p', { class: 'gc__hint' }, T.framing),
    h('p', { class: 'gc__cap' }, T.beforeLabel), bar, h('p', { class: 'gc__cap' }, T.afterLabel), barAfter, legend, turns, windowFacts, windowNote,
    h('h4', { class: 'gc__h' }, T.h.kv),
    h('div', { class: 'lec-controls' },
      h('label', { class: 'lec-field' }, h('span', {}, T.model), modelSelect),
      h('div', { class: 'lec-field' }, h('span', {}, T.gqa), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.gqa }, ...gqaButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.precision), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.precision }, ...byteButtons))),
    h('div', { class: 'gc__sliders' }, slider('pool', T.pool, 40, 1000, 10), slider('tokens', T.tokens, 256, 131072, 256)),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.lengths), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.lengths }, ...lengthButtons))),
    kvFacts, kvNote, h('p', { class: 'gc__hint' }, T.tableTitle), kvTable,
    h('h4', { class: 'gc__h' }, T.h.work),
    h('p', { class: 'gc__hint' }, T.workIntro),
    h('div', { class: 'gc__sliders' }, h('label', { class: 'gc__slide' }, h('span', {}, T.promptLength, ' ', powerValue), powerInput)),
    workFacts, shareBar, workNote, workTable);

  function render() {
    for (const s of sliders) { s.value.textContent = s.show(state[s.key]); s.input.value = String(state[s.key]); s.input.setAttribute('aria-valuetext', s.show(state[s.key])); }

    // window
    const exchanges = uniform(state.exchanges, state.user, state.assistant);
    const r = fitWindow({ window: state.window, reserve: state.reserve, system: state.system, exchanges, question: state.question });
    const per = state.user + state.assistant + 2 * FRAMING.perMessage;
    const head = FRAMING.start + (state.system > 0 ? state.system + FRAMING.perMessage : 0);
    const draw = (node, kept, label) => {
      const parts = [head, kept * per, state.question + FRAMING.perMessage, FRAMING.generation, state.reserve];
      const total = parts.reduce((a, b) => a + b, 0);
      const scale = Math.max(total, state.window);
      node.setAttribute('aria-label', label);
      node.replaceChildren(...parts.map((v, i) => (v > 0 ? h('span', { class: `gc__seg gc__seg${i}`, style: `width:${(v / scale) * 100}%`, title: `${T.segments[i]}: ${num(v)}` }) : null)),
        h('span', { class: 'gc__limit', style: `left:${(state.window / scale) * 100}%`, title: `${T.window}: ${num(state.window)}` }));
      node.classList.toggle('is-over', total > state.window);
    };
    draw(bar, state.exchanges, T.barLabel(num(r.whole), num(state.reserve), num(state.window)));
    draw(barAfter, r.kept, T.barLabel(num(r.promptKept), num(state.reserve), num(state.window)));
    turns.setAttribute('aria-label', T.turnsLabel(r.dropped, r.kept));
    turns.replaceChildren(...exchanges.map((_, i) => h('span', { class: `gc__turn${i < r.dropped ? ' is-dropped' : ''}`, title: i < r.dropped ? T.droppedTitle(i + 1) : T.keptTitle(i + 1) }, String(i + 1))));
    windowFacts.textContent = T.facts(num(r.whole), num(state.reserve), num(r.whole + state.reserve), num(state.window), per);
    windowNote.textContent = windowSentence(r);

    // KV cache
    const spec = MODELS[state.model];
    const opt = { kvHeads: state.gqa ? spec.kvHeads : spec.heads, bytes: state.bytes };
    const perToken = kvBytesPerToken(spec, opt);
    const paged = pagedGiB(spec, state.tokens, opt);
    const reserved = reservedGiB(spec, opt);
    const fitPaged = fitCount(state.pool, paged);
    const fitReserved = fitCount(state.pool, reserved);
    const waste = Math.ceil(state.tokens / 16) * 16 - state.tokens;
    lengthButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(LENGTHS[i] === state.tokens)));
    gqaButtons.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 0) === state.gqa)));
    byteButtons.forEach((b, i) => b.setAttribute('aria-pressed', String([2, 1][i] === state.bytes)));
    modelSelect.value = state.model;
    kvFacts.replaceChildren(
      fact(T.kvHeads, `${opt.kvHeads} / ${spec.heads}`, state.gqa ? T.sharing(spec.heads / spec.kvHeads) : T.noSharing),
      fact(T.perToken, `${num(perToken / 1024)} KiB`, `2 × ${spec.layers} × ${opt.kvHeads} × ${spec.headDim} × ${state.bytes} = ${num(perToken)} B`),
      fact(T.perRequest(num(state.tokens)), `${gib(paged)} GiB`, T.blocks(num(Math.ceil(state.tokens / 16)), waste)),
      fact(T.fitBlocks, `${num(fitPaged)}`, T.inPool(state.pool)),
      fact(T.fitReserved, `${num(fitReserved)}`, T.reservedNote(gib(reserved))));
    kvNote.textContent = T.kvNote({ name: spec.name, tokens: num(state.tokens), gib: gib(paged), pool: state.pool, fit: fitPaged, reserved: fitReserved, forty: num(Math.round(40 * paged)), times: (40 * paged / state.pool).toFixed(1), gqa: state.gqa, heads: opt.kvHeads });
    kvTable.replaceChildren(h('table', { class: 'gc__table' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, T.modelCol), h('th', { scope: 'col' }, T.kibCol), ...[4096, 32768, 131072].map((n) => h('th', { scope: 'col' }, num(n))))),
      h('tbody', {}, ...Object.entries(MODELS).map(([k, m]) => {
        const o = { kvHeads: state.gqa ? m.kvHeads : m.heads, bytes: state.bytes };
        return h('tr', { class: k === state.model ? 'is-now' : '' }, h('th', { scope: 'row' }, `${m.name} (${m.attention})`), h('td', {}, num(kvBytesPerToken(m, o) / 1024)), ...[4096, 32768, 131072].map((n) => h('td', {}, pyFixed(kvGiB(m, n, o), 2))));
      }))));

    // attention against the rest
    const n = 1024 * 2 ** state.power;
    const w = promptWork(n);
    const model = llama70();
    powerValue.textContent = num(n);
    powerInput.setAttribute('aria-valuetext', `${num(n)} tokens`);
    const madds = attentionMadds(n, 128);
    workFacts.replaceChildren(
      fact(T.linear, `${f1(w.linear)} TFLOPs`, T.linearHow(f1(model.perTokenLinear / 1e9))),
      fact(T.attention, `${f1(w.attention)} TFLOPs`, T.attentionHow(num(model.perTokenSquare))),
      fact(T.share, pct1(w.share), T.shareHow),
      fact(T.madds, num(madds), T.maddsHow(num(attentionMadds(n, 128, true)), pyFixed(attentionMadds(n, 128, true) / madds, 3))));
    shareBar.setAttribute('aria-label', T.shareLabel(pct1(w.share)));
    shareBar.replaceChildren(h('span', { class: 'gc__sharea', style: `width:${w.linear / w.total * 100}%` }, T.linear), h('span', { class: 'gc__shareb', style: `width:${w.share * 100}%` }, T.attention));
    const prev = state.power > 0 ? promptWork(n / 2).total : null;
    workNote.textContent = T.workNote({ n: num(n), share: pct1(w.share), growth: prev ? (w.total / prev).toFixed(2) : null, cross: num(Math.round(model.crossover)), causal: num(Math.round(2 * model.crossover)), over: n > model.crossover });
    workTable.replaceChildren(h('table', { class: 'gc__table' },
      h('thead', {}, h('tr', {}, ...T.workHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...Array.from({ length: 8 }, (_, i) => {
        const m = 1024 * 2 ** i;
        const x = promptWork(m);
        return h('tr', { class: i === state.power ? 'is-now' : '' }, h('th', { scope: 'row' }, num(m)), h('td', {}, f1(x.linear)), h('td', {}, f1(x.attention)), h('td', {}, pct1(x.share)), h('td', {}, i > 0 ? (x.total / promptWork(m / 2).total).toFixed(2) : '-'));
      }))));
  }

  function windowSentence(r) {
    const need = r.whole + state.reserve;
    if (r.wholeFits) return T.fitsAll(num(r.whole), num(state.reserve), num(need), num(state.window), num(state.window - need));
    const head = T.doesNotFit(num(r.whole), num(state.reserve), num(need), num(state.window), num(need - state.window), r.largestMaxTokens > 0 ? num(r.largestMaxTokens) : null);
    if (!r.fits) return `${head} ${T.cannotEvenQuestion(num(r.promptKept))}`;
    return `${head} ${T.dropped(r.dropped, state.exchanges, num(r.promptKept), num(state.reserve), num(r.promptKept + state.reserve), num(r.perExchange))}`;
  }
  render();
}

function fact(label, value, how) {
  return h('div', { class: 'gc__fact' }, h('span', { class: 'gc__factlabel' }, label), h('b', { class: 'gc__mono' }, value), h('small', {}, how));
}
