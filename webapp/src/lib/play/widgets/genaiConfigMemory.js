import { h } from '../dom.js';
import { PLAY_GENAI_M } from '../../../config/play-genai-m.js';
import { num } from '../format.js';
import { CARDS, GIB, MODELS, headDim, kvPerToken, mhaFactor, parts, plan, pyFixed, sequencesThatFit, whichPreset } from '../traces/genaiConfigMemory.js';

export const SHEET = 'genaim';
const T = PLAY_GENAI_M.config;
const CTX = [512, 1024, 2048, 4096, 8192, 16384, 32768, 131072];
const SLIDERS = [['layers', 1, 96, 1], ['hidden', 256, 8192, 64], ['heads', 1, 64, 1], ['kvHeads', 1, 64, 1], ['ffn', 512, 30208, 64], ['vocab', 1024, 160000, 64]];
const PARTS = ['embed', 'output', 'attention', 'mlp', 'router', 'norms'];
const gib = (bytes, d = 2) => pyFixed(bytes / GIB, d);

/** Type a model's config.json fields (or pick one of ten real ones) and read off its parameters, its weights at 16, 8 and 4 bits, its KV cache and the memory of a serving plan. */
export function mount(body) {
  const start = MODELS.find((m) => m.key === 'mistral');
  const state = { cfg: { ...start }, users: 10, ctx: 8192, card: 'big' };
  const set = (key, v) => {
    state.cfg[key] = v;
    if (key === 'heads' && state.cfg.kvHeads > v) state.cfg.kvHeads = v;
    if (key === 'kvHeads' && v > state.cfg.heads) state.cfg.kvHeads = state.cfg.heads;
  };

  const presets = MODELS.map((m) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.cfg = { ...m }; render(); } }, m.name));
  const sliders = SLIDERS.map(([key, min, max, step]) => {
    const value = h('b', { class: 'gm__mono' });
    const input = h('input', { type: 'range', min, max, step, value: String(state.cfg[key]), 'aria-label': T.fields[key], onInput: () => { set(key, Number(input.value)); render(); } });
    return { key, value, input, node: h('label', { class: 'gm__slide' }, h('span', {}, T.fields[key], ' ', value), input) };
  });
  const check = (label, key) => {
    const input = h('input', { type: 'checkbox', onChange: () => { state.cfg[key] = input.checked; render(); } });
    return { input, key, node: h('label', { class: 'gm__check' }, input, ' ', label) };
  };
  const tied = check(T.tied, 'tied');
  const bias = check(T.bias, 'qkvBias');
  const moeInput = h('input', { type: 'checkbox', onChange: () => { Object.assign(state.cfg, moeInput.checked ? { experts: 8, topK: 2 } : { experts: 1, topK: 1 }); render(); } });
  const headLine = h('p', { class: 'gm__hint' });
  const matchLine = h('p', { class: 'gm__hint', role: 'status', 'aria-atomic': 'true' });
  const partsBox = h('div', { class: 'gm__rows' });
  const memBox = h('div', { class: 'gm__rows' });
  const kvBox = h('div', { class: 'gm__rows' });
  const usersValue = h('b', { class: 'gm__mono' });
  const users = h('input', { type: 'range', min: '1', max: '128', step: '1', value: String(state.users), 'aria-label': T.users, onInput: () => { state.users = Number(users.value); render(); } });
  const ctxValue = h('b', { class: 'gm__mono' });
  const ctx = h('input', { type: 'range', min: '0', max: String(CTX.length - 1), step: '1', value: String(CTX.indexOf(state.ctx)), 'aria-label': T.context, onInput: () => { state.ctx = CTX[Number(ctx.value)]; render(); } });
  const cardButtons = Object.keys(CARDS).map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.card = k; render(); } }, T.cardNames[k]));
  const planBox = h('div', { class: 'gm__rows' });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(
    h('p', { class: 'gm__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'lec-seg gm__segwrap', role: 'group', 'aria-label': T.presets }, ...presets))),
    h('div', { class: 'gm__sliders' }, ...sliders.map((s) => s.node)),
    h('div', { class: 'gm__checks' }, tied.node, bias.node, h('label', { class: 'gm__check' }, moeInput, ' ', T.moe)),
    headLine, matchLine,
    h('h4', { class: 'gm__h' }, T.partsTitle), partsBox,
    h('h4', { class: 'gm__h' }, T.memTitle), memBox,
    h('h4', { class: 'gm__h' }, T.kvTitle), kvBox,
    h('h4', { class: 'gm__h' }, T.planTitle), h('p', { class: 'gm__hint' }, T.planNote),
    h('div', { class: 'gm__sliders' },
      h('label', { class: 'gm__slide' }, h('span', {}, T.users, ' ', usersValue), users),
      h('label', { class: 'gm__slide' }, h('span', {}, T.context, ' ', ctxValue), ctx)),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.card), h('div', { class: 'lec-seg gm__segwrap', role: 'group', 'aria-label': T.card }, ...cardButtons))),
    planBox, result);

  const row = (label, note, value, cls = '') => h('div', { class: `gm__row${cls}` }, h('span', {}, label, note ? h('small', {}, note) : null), h('b', { class: 'gm__mono' }, value));

  function render() {
    const c = state.cfg;
    const preset = whichPreset(c);
    presets.forEach((b, i) => b.setAttribute('aria-pressed', String(preset?.key === MODELS[i].key)));
    for (const s of sliders) { s.value.textContent = num(c[s.key]); s.input.value = String(c[s.key]); s.input.setAttribute('aria-valuetext', num(c[s.key])); }
    tied.input.checked = c.tied;
    bias.input.checked = c.qkvBias;
    moeInput.checked = c.experts > 1;
    const hd = headDim(c);
    headLine.textContent = T.headLine(num(hd), c.hidden % c.heads === 0, c.heads % c.kvHeads === 0);

    const p = parts(c);
    partsBox.replaceChildren(
      ...PARTS.filter((k) => k !== 'router' || p.router > 0).map((k) => row(T.parts[k], T.partsWork[k](c), num(p[k]))),
      row(T.total, `${pyFixed(p.total / 1e9, 2)}B`, num(p.total), ' is-total'));
    if (preset) {
      const diff = p.total - preset.files / 2;
      matchLine.textContent = T.matchesFile(preset.name, num(preset.files / 2), diff, preset.key === 'llama2' ? T.llama2Why : '');
    } else matchLine.textContent = T.custom;

    const w = p.total;
    memBox.replaceChildren(
      row(T.mem16, T.mem16Note, `${gib(w * 2)} GiB`),
      row(T.mem8, '', `${gib(w)} GiB`),
      row(T.mem4, T.mem4Note, `${gib(w * 0.5)} GiB`),
      row(T.train, T.trainNote, `${gib(w * 16, 1)} GiB`),
      ...(c.experts > 1 ? [row(T.active(c.topK, c.experts), T.activeNote, `${pyFixed(parts(c, true).total / 1e9, 2)}B = ${gib(parts(c, true).total * 2, 1)} GiB`)] : []));

    const kv = kvPerToken(c);
    const caches = state.users * state.ctx * kv;
    kvBox.replaceChildren(
      row(T.kvToken, T.kvTokenNote(c.layers, c.kvHeads, num(hd)), `${num(kv)} B`),
      row(T.kvMha, T.kvMhaNote(c.heads, c.kvHeads), `${num(mhaFactor(c))}x`),
      row(T.kv4k, '', `${gib(kv * 4096)} GiB`),
      row(T.kv32k8, '', `${pyFixed((kv * 32768 * 8) / GIB, 1)} GiB`));

    usersValue.textContent = num(state.users);
    users.setAttribute('aria-valuetext', T.usersValue(state.users));
    ctxValue.textContent = num(state.ctx);
    ctx.value = String(CTX.indexOf(state.ctx));
    ctx.setAttribute('aria-valuetext', T.ctxValue(num(state.ctx)));
    cardButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(CARDS)[i] === state.card)));
    const e = plan(c, state.users, state.ctx);
    const cap = CARDS[state.card];
    const ok = e.total <= cap;
    const fit = sequencesThatFit(c, cap, state.ctx);
    planBox.replaceChildren(
      row(T.planWeights, '', `${gib(e.weights)} GiB`),
      row(T.planKv(num(state.users), num(state.ctx)), '', `${gib(caches)} GiB`),
      row(T.planOverhead, T.planOverheadNote, `${gib(e.overhead)} GiB`),
      row(T.planTotal, '', `${gib(e.total)} GiB`, ' is-total'));
    result.textContent = T.result(gib(e.total), T.cardNames[state.card], ok, num(state.ctx), num(fit));
  }
  render();
}
