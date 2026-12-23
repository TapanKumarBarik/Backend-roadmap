import { h } from '../dom.js';
import { num } from '../format.js';
import { PLAY_GENAI } from '../../../config/play-genai.js';
import { DESIGNS, FIXED_DESIGNS, POLICY, REQUEST, callsCost, layerTable, loop, policy } from '../traces/genaiStackLoad.js';

export const SHEET = 'genai';
const T = PLAY_GENAI.stack;
const VIEWS = ['request', 'retries', 'loop'];
const usd = (x, d = 4) => `$${x.toFixed(d)}`;
const sec = (x) => { const t = Number(x.toFixed(3)); return `${Number.isInteger(t * 10) ? t.toFixed(1) : String(t)} s`; };
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const f3 = (x) => x.toFixed(3);
const money = (x) => `$${x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Three views of the lesson's sketch: one request layer by layer; retries, a fallback provider and a cache; and a review loop with no cap. Every number is an assumption of the lesson. */
export function mount(body) {
  const state = { view: 'request', passages: REQUEST.passages, p: 0.1, retries: 2, providers: 1, hit: 0, rounds: 3 };

  const viewButtons = VIEWS.map((v) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.view = v; render(); } }, T.views[v]));
  const panels = Object.fromEntries(VIEWS.map((v) => [v, h('div', { class: 'gn__panel' })]));

  /** A labelled range input that writes its value into state[key] and redraws. */
  const slider = (name, key, min, max, step, show) => {
    const value = h('b');
    const input = h('input', { type: 'range', min, max, step, value: String(state[key]), 'aria-label': name, onInput: () => { state[key] = Number(input.value); render(); } });
    return { key, show, value, input, node: h('label', { class: 'gn__slide' }, h('span', {}, name, ' ', value), input) };
  };
  const preset = (label, set) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(state, set); render(); } }, label);

  // ---- view 1: one request, layer by layer ----
  const sPass = slider(T.passages, 'passages', 0, 12, 1, (v) => String(v));
  const layerRows = h('div', { class: 'gn__layers', role: 'table' });
  const reqNote = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  panels.request.append(
    h('p', { class: 'gn__hint' }, T.requestAssume),
    h('div', { class: 'gn__sliders' }, sPass.node), h('div', { class: 'lec-seg gn__presets', role: 'group', 'aria-label': T.presets }, preset(T.fourPassages, { passages: 4 }), preset(T.eightPassages, { passages: 8 })),
    h('div', { class: 'gn__thead gn__cols-layers' }, ...T.layerHead.map((t) => h('span', {}, t))), layerRows, reqNote);

  // ---- view 2: retries, fallback, cache ----
  const sP = slider(T.p, 'p', 0, 1, 0.01, (v) => v.toFixed(2));
  const sR = slider(T.retries, 'retries', 0, 3, 1, (v) => String(v));
  const sV = slider(T.providers, 'providers', 1, 3, 1, (v) => String(v));
  const sH = slider(T.hit, 'hit', 0, 0.9, 0.05, (v) => `${Math.round(v * 100)}%`);
  const cards = h('div', { class: 'gn__cards' });
  const retryNote = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const designRows = h('div', { class: 'gn__designs', role: 'table' });
  panels.retries.append(
    h('p', { class: 'gn__hint' }, T.policyAssume(POLICY.timeout, POLICY.backoff, POLICY.okSeconds)),
    h('div', { class: 'gn__sliders' }, sP.node, sR.node, sV.node, sH.node),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'lec-seg gn__presets', role: 'group', 'aria-label': T.presets },
      preset(T.pre.table, { p: 0.1, retries: 2, providers: 1, hit: 0 }), preset(T.pre.half, { p: 0.5, retries: 3, providers: 1, hit: 0 }),
      preset(T.pre.down, { p: 1, retries: 3, providers: 1, hit: 0 }), preset(T.pre.worst, { p: 1, retries: 2, providers: 3, hit: 0 }), preset(T.pre.cache, { p: 0, retries: 0, providers: 1, hit: 0.3 })))),
    cards, retryNote,
    h('h4', { class: 'gn__h' }, T.designsTitle), designRows);

  // ---- view 3: a loop with no cap ----
  const sL = slider(T.rounds, 'rounds', 1, 100, 1, (v) => String(v));
  const loopRows = h('div', { class: 'gn__layers', role: 'table' });
  const loopNote = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  panels.loop.append(
    h('p', { class: 'gn__hint' }, T.loopAssume),
    h('div', { class: 'gn__sliders' }, sL.node), h('div', { class: 'lec-seg gn__presets', role: 'group', 'aria-label': T.presets }, preset(T.rounds3, { rounds: 3 }), preset(T.rounds10, { rounds: 10 }), preset(T.rounds85, { rounds: 85 })),
    h('div', { class: 'gn__thead gn__cols-loop' }, ...T.loopHead.map((t) => h('span', {}, t))), loopRows, loopNote);

  body.replaceChildren(
    h('p', { class: 'gn__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.view), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.view }, ...viewButtons))),
    ...Object.values(panels));

  const sliders = [sPass, sP, sR, sV, sH, sL];
  function render() {
    viewButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(VIEWS[i] === state.view)));
    VIEWS.forEach((v) => { panels[v].hidden = v !== state.view; });
    for (const sl of sliders) { sl.input.value = String(state[sl.key]); sl.value.textContent = sl.show(state[sl.key]); sl.input.setAttribute('aria-valuetext', sl.show(state[sl.key])); }
    if (state.view === 'request') renderRequest();
    else if (state.view === 'retries') renderRetries();
    else renderLoop();
  }

  function renderRequest() {
    const t = layerTable({ passages: state.passages });
    const base = layerTable();
    layerRows.replaceChildren(...t.layers.map((l) => h('div', { class: `gn__lrow gn__cols-layers${l.id === 'model' ? ' is-best' : ''}`, role: 'row' },
      h('b', { class: 'gn__w' }, `${l.layer} ${T.layerNames[l.id]}`),
      h('span', { class: 'gn__weight' }, h('span', { class: 'gn__bar', 'aria-hidden': 'true' }, h('i', { style: `width:${l.share * 100}%` })), h('span', { class: 'gn__mono' }, pct(l.share))),
      h('span', { class: 'gn__mono' }, f3(l.seconds)), h('span', { class: 'gn__mono' }, l.dollars.toFixed(5)))),
    h('div', { class: 'gn__lrow gn__cols-layers gn__total', role: 'row' }, h('b', { class: 'gn__w' }, T.total), h('span'), h('span', { class: 'gn__mono' }, f3(t.totalSeconds)), h('span', { class: 'gn__mono' }, t.totalDollars.toFixed(5))));
    const dollarChange = state.passages === REQUEST.passages ? '' : ` ${T.vsFour(Math.round((t.totalDollars / base.totalDollars - 1) * 100))}`;
    reqNote.textContent = `${T.promptLine(state.passages, num(t.inTokens), usd(t.totalDollars, 5), f3(t.totalSeconds), pct(t.modelShare))}${dollarChange}`;
  }

  function renderRetries() {
    const r = policy({ p: state.p, retries: state.retries, providers: state.providers, hit: state.hit });
    const card = (label, value, note) => h('div', { class: 'gn__card' }, h('span', { class: 'gn__cardlabel' }, label), h('b', { class: 'gn__mono' }, value), note ? h('small', {}, note) : null);
    cards.replaceChildren(
      card(T.cards.calls, f3(r.expectedCalls), state.hit ? T.cards.callsCache(f3(r.expectedCallsWithCache)) : T.cards.callsNote(r.attempts)),
      card(T.cards.wait, sec(r.expectedWaitWithCache), state.hit ? T.cards.waitCache : T.cards.waitNote),
      card(T.cards.worst, sec(r.worstWait), T.cards.worstNote),
      card(T.cards.fail, r.allFail < 0.0005 && r.allFail > 0 ? '< 0.1%' : pct(r.allFail), T.cards.failNote(r.attempts)),
      card(T.cards.cost, `$${r.dollarsPer1000.toFixed(2)}`, T.cards.costNote));
    retryNote.textContent = state.p >= 1 ? T.down(r.attempts, state.retries + 1, state.providers) : T.upNote(f3(r.expectedCalls), pct(state.p), state.retries, state.providers);
    designRows.replaceChildren(...DESIGNS.map(([providers, retries]) => {
      const w = policy({ providers, retries }).worstWait;
      const on = providers === state.providers && retries === state.retries;
      const row = h('button', { type: 'button', class: `gn__drow gn__mono${on ? ' is-on' : ''}`, 'aria-pressed': String(on), onClick: () => { state.providers = providers; state.retries = retries; render(); } },
        h('span', {}, T.designName(providers, retries)), h('b', {}, sec(w)));
      return row;
    }));
  }

  function renderLoop() {
    const here = loop(state.rounds);
    const rows = [...FIXED_DESIGNS.map(([id, calls]) => [T.designs[id], callsCost(calls), false]), [T.cappedLoop(state.rounds), here, true]];
    loopRows.replaceChildren(...rows.map(([name, c, hot]) => h('div', { class: `gn__lrow gn__cols-loop${hot ? ' is-best' : ''}`, role: 'row' },
      h('b', { class: 'gn__w' }, name), h('span', { class: 'gn__mono' }, String(c.calls)), h('span', { class: 'gn__mono' }, usd(c.dollars)), h('span', { class: 'gn__mono' }, `${c.seconds.toFixed(1)} s`), h('span', { class: 'gn__mono' }, money(c.perDay)))));
    loopNote.textContent = state.rounds === 3 ? T.loopThree(here.calls, usd(here.dollars), here.seconds.toFixed(1)) : T.loopMore(state.rounds, here.calls, usd(here.dollars), here.seconds.toFixed(1), here.timesThreeRounds.toFixed(1), money(here.perDay));
  }
  render();
}
