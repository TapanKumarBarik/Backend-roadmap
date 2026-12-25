import { h } from '../dom.js';
import { PLAY_GENAI_M } from '../../../config/play-genai-m.js';
import { num } from '../format.js';
import { CARDS, MIB, MODEL_KEYS, MODELS, SCENARIOS, SERVE_WIDTHS, TRAIN_WIDTHS, counted, largest, ledger, sequencesThatFit } from '../traces/genaiVramLedger.js';

export const SHEET = 'genaim';
const T = PLAY_GENAI_M.ledger;
const CTX = [256, 512, 1024, 2048, 4096, 8192, 16384, 32768];
const CATS = ['weights', 'gradients', 'optimizer', 'kv'];
const mib = (bytes) => num(Math.round(bytes / MIB));

/** Choose a model, serving or training, how wide the weights are, how many sequences and how long: the bytes in each category, against a 6,086 MiB laptop GPU and an 80 GiB card. */
export function mount(body) {
  const state = { model: 'llama8b', mode: 'infer', bpw: 0.5, batch: 16, ctx: 4096 };
  const apply = (s) => Object.assign(state, { model: s.model, mode: s.mode, bpw: s.bpw, batch: s.batch || state.batch, ctx: s.ctx || state.ctx });

  const presets = SCENARIOS.map((s) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm gm__wrap', onClick: () => { apply(s); render(); } }, s.label));
  const modelButtons = MODEL_KEYS.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.model = k; render(); } }, MODELS[k].name));
  const modeButtons = ['infer', 'train'].map((m) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.mode = m; state.bpw = 2; render(); } }, T.modes[m]));
  const widthFor = (mode, list) => list.map((w) => ({ mode, w, node: h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.bpw = w; render(); } }, T.widths[mode][String(w)]) }));
  const widthButtons = [...widthFor('infer', SERVE_WIDTHS), ...widthFor('train', TRAIN_WIDTHS)];
  const widthBox = h('div', { class: 'lec-seg gm__segwrap', role: 'group', 'aria-label': T.width }, ...widthButtons.map((b) => b.node));
  const usersValue = h('b', { class: 'gm__mono' });
  const users = h('input', { type: 'range', min: '1', max: '64', step: '1', value: '16', 'aria-label': T.users, onInput: () => { state.batch = Number(users.value); render(); } });
  const ctxValue = h('b', { class: 'gm__mono' });
  const ctx = h('input', { type: 'range', min: '0', max: String(CTX.length - 1), step: '1', value: '4', 'aria-label': T.context, onInput: () => { state.ctx = CTX[Number(ctx.value)]; render(); } });
  const serveControls = h('div', { class: 'gm__sliders' },
    h('label', { class: 'gm__slide' }, h('span', {}, T.users, ' ', usersValue), users),
    h('label', { class: 'gm__slide' }, h('span', {}, T.context, ' ', ctxValue), ctx));
  const trainNote = h('p', { class: 'gm__hint' }, T.trainNote);
  const stack = h('div', { class: 'gm__stack', role: 'img' });
  const rows = h('div', { class: 'gm__rows' });
  const cards = h('div', { class: 'gm__cards' });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const lever = h('p', { class: 'gm__hint' });
  const matchLine = h('p', { class: 'gm__hint' });

  body.replaceChildren(
    h('p', { class: 'gm__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'lec-seg gm__segwrap', role: 'group', 'aria-label': T.presets }, ...presets))),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.model), h('div', { class: 'lec-seg gm__segwrap', role: 'group', 'aria-label': T.model }, ...modelButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.mode), h('div', { class: 'lec-seg gm__segwrap', role: 'group', 'aria-label': T.mode }, ...modeButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.width), widthBox)),
    serveControls, trainNote,
    stack, rows, cards, result, lever, matchLine);

  function render() {
    const widths = state.mode === 'infer' ? SERVE_WIDTHS : TRAIN_WIDTHS;
    if (!widths.includes(state.bpw)) state.bpw = widths[0];
    presets.forEach((b, i) => { const s = SCENARIOS[i]; b.setAttribute('aria-pressed', String(isSame(s))); });
    modelButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(MODEL_KEYS[i] === state.model)));
    modeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(['infer', 'train'][i] === state.mode)));
    for (const b of widthButtons) { b.node.hidden = b.mode !== state.mode; b.node.setAttribute('aria-pressed', String(b.mode === state.mode && b.w === state.bpw)); }
    serveControls.hidden = state.mode !== 'infer';
    trainNote.hidden = state.mode !== 'train';
    usersValue.textContent = num(state.batch);
    users.value = String(state.batch);
    users.setAttribute('aria-valuetext', T.usersValue(state.batch));
    ctxValue.textContent = num(state.ctx);
    ctx.value = String(CTX.indexOf(state.ctx));
    ctx.setAttribute('aria-valuetext', T.ctxValue(num(state.ctx)));

    const l = ledger(state.model, state.mode, state.bpw, state.batch, state.ctx);
    const total = counted(l);
    const parts = CATS.filter((k) => l[k] > 0);
    stack.setAttribute('aria-label', parts.map((k) => `${T.cats[k]} ${mib(l[k])} MiB`).join(', '));
    stack.replaceChildren(...parts.map((k) => h('i', { class: `gm__seg gm__seg--${k}`, style: `width:${(l[k] / total) * 100}%`, title: `${T.cats[k]}: ${mib(l[k])} MiB` })));
    rows.replaceChildren(
      ...CATS.map((k) => h('div', { class: `gm__row gm__row--${k}${l[k] === 0 ? ' is-zero' : ''}` }, h('span', {}, h('i', { class: 'gm__key', 'aria-hidden': 'true' }), T.cats[k], h('small', {}, T.catNote[k])), h('b', { class: 'gm__mono' }, `${mib(l[k])} MiB`))),
      h('div', { class: 'gm__row' }, h('span', {}, T.na, h('small', {}, T.naNote)), h('b', { class: 'gm__mono' }, 'n/a')),
      h('div', { class: 'gm__row is-total' }, h('span', {}, T.total), h('b', { class: 'gm__mono' }, `${mib(total)} MiB`)));

    cards.replaceChildren(...Object.keys(CARDS).map((k) => {
      const ok = total <= CARDS[k];
      const pct = (total / CARDS[k]) * 100;
      return h('div', { class: `gm__card${ok ? ' is-ok' : ' is-no'}` }, h('span', { class: 'gm__cardname' }, T.cardNames[k]),
        h('span', { class: 'gm__track' }, h('i', { style: `width:${Math.min(100, pct)}%` })),
        h('b', { class: 'gm__mono' }, `${ok ? T.yes : T.no} (${pct < 1000 ? pct.toFixed(0) : '999+'}%)`));
    }));
    const top = largest(l);
    const fitsLaptop = total <= CARDS.laptop;
    const fitsBig = total <= CARDS.big;
    result.textContent = T.result(mib(total), T.cats[top], mib(l[top]), fitsLaptop, fitsBig);
    if (state.mode === 'infer') {
      const a = sequencesThatFit(state.model, state.bpw, state.ctx, CARDS.laptop);
      const b = sequencesThatFit(state.model, state.bpw, state.ctx, CARDS.big);
      lever.textContent = T.lever(num(state.ctx), num(a), num(b), mib(MODELS[state.model].params * state.bpw), mib(MODELS[state.model].kvPerToken * state.ctx));
    } else {
      lever.textContent = T.leverTrain(((l.weights + l.gradients + l.optimizer) / l.weights).toFixed(1));
    }
    const s = SCENARIOS.find(isSame);
    matchLine.textContent = s ? T.matches(s.label) : T.custom;
  }

  function isSame(s) {
    return s.model === state.model && s.mode === state.mode && s.bpw === state.bpw && (s.mode === 'train' || (s.batch === state.batch && s.ctx === state.ctx));
  }
  render();
}
