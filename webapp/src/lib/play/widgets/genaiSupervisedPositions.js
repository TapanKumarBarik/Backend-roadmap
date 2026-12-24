import { h } from '../dom.js';
import { PLAY_GENAI_H } from '../../../config/play-genai-h.js';
import { num } from '../format.js';
import { GPT2_RUNS, LESSON_ROWS, OBJECTIVES, counter, strip, supervised } from '../traces/genaiSupervised.js';

export const SHEET = 'genaih';
const T = PLAY_GENAI_H.positions;
/** The preset runs, in the order of the buttons: the lesson's three table rows, then its three GPT-2 runs. */
/** @type {Array<[string, { prompt: number, generated: number }]>} */
const RUNS = [['l20x100', LESSON_ROWS[0]], ['l20x500', LESSON_ROWS[1]], ['l1000x500', LESSON_ROWS[2]], ['g6x30', GPT2_RUNS[0]], ['g6x90', GPT2_RUNS[1]], ['g6x150', GPT2_RUNS[2]]];
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const one = (x) => x.toFixed(1);
const positionsText = (objective, x) => (objective === 'prefix' ? one(x) : num(x));

/** A text length, an objective and a masking rate in; how many positions give a loss. A prompt, a number of new tokens and a step in; positions fed with the cache on and off. */
export function mount(body) {
  const state = { n: 512, rate: 15, objective: 'masked', prompt: 20, generated: 100, steps: 100 };

  const slider = (label, key, min, max, step, show, after) => {
    const value = h('b', { class: 'gh__mono' });
    const input = h('input', { type: 'range', min, max, step, value: String(state[key]), 'aria-label': label, onInput: () => { state[key] = Number(input.value); if (after) after(); render(); } });
    return { key, show, value, input, node: h('label', { class: 'gh__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sN = slider(T.textLength, 'n', 16, 4096, 16, num);
  const sRate = slider(T.rate, 'rate', 5, 50, 1, (v) => `${v}%`);
  const toEnd = () => { state.steps = state.generated; };
  const sPrompt = slider(T.prompt, 'prompt', 1, 2000, 1, num, toEnd);
  const sGenerated = slider(T.generated, 'generated', 1, 1000, 1, num, toEnd);
  const sStep = slider(T.step, 'steps', 0, 1000, 1, num);

  const objectiveButtons = OBJECTIVES.map((key) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.objective = key; render(); } }, T.objectives[key]));
  const runButtons = RUNS.map(([key, run]) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.prompt = run.prompt; state.generated = run.generated; state.steps = run.generated; render(); } }, T.presetNames[key]));
  const nextBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.steps = Math.min(state.generated, state.steps + 1); render(); } }, T.next);
  const endBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.steps = state.generated; render(); } }, T.toEnd);
  const againBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.steps = 0; render(); } }, T.restart);

  const signalBox = h('div', { class: 'gh__tablewrap' });
  const stripBox = h('div', { class: 'gh__stripbox' });
  const reads = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const counters = h('div', { class: 'gh__counters' });
  const ratio = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const workBox = h('div', { class: 'gh__tablewrap' });
  const workNote = h('p', { class: 'gh__hint' });

  body.replaceChildren(
    h('p', { class: 'gh__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gh__sliders' }, sN.node, sRate.node),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.objective), h('div', { class: 'gh__row', role: 'group', 'aria-label': T.objective }, ...objectiveButtons))),
    h('h4', { class: 'gh__h' }, T.signalTitle), signalBox, stripBox, reads,
    h('h4', { class: 'gh__h' }, T.generationTitle),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'gh__row', role: 'group', 'aria-label': T.presets }, ...runButtons))),
    h('div', { class: 'gh__sliders' }, sPrompt.node, sGenerated.node, sStep.node),
    h('div', { class: 'gh__row' }, nextBtn, endBtn, againBtn),
    counters, ratio,
    h('h4', { class: 'gh__h' }, T.workTitle), workBox, workNote,
    h('p', { class: 'gh__hint' }, T.limit));

  function render() {
    state.steps = Math.min(state.steps, state.generated);
    const rate = state.rate / 100;
    for (const sl of [sN, sRate, sPrompt, sGenerated, sStep]) {
      if (sl === sStep) sl.input.max = String(state.generated);
      sl.input.value = String(state[sl.key]);
      sl.value.textContent = sl.show(state[sl.key]);
      sl.input.setAttribute('aria-valuetext', sl.show(state[sl.key]));
    }
    objectiveButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(OBJECTIVES[i] === state.objective)));
    runButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(RUNS[i][1].prompt === state.prompt && RUNS[i][1].generated === state.generated)));
    nextBtn.disabled = state.steps >= state.generated;
    endBtn.disabled = state.steps >= state.generated;
    againBtn.disabled = state.steps === 0;

    const sup = supervised(state.n, rate);
    signalBox.replaceChildren(h('table', { class: 'gh__table' },
      h('thead', {}, h('tr', {}, ...T.signalHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...OBJECTIVES.map((key) => h('tr', { class: key === state.objective ? 'is-now' : '' },
        h('th', { scope: 'row' }, T.objectives[key]),
        h('td', {}, positionsText(key, sup[key].positions)),
        h('td', {}, h('span', { class: 'gh__meter' }, h('i', { style: `width:${Math.max(1.5, sup[key].share * 100)}%` })), ` ${pct(sup[key].share)}`))))));

    const cells = strip(state.n, state.objective, rate);
    const lit = cells.filter(Boolean).length;
    stripBox.replaceChildren(
      h('div', { class: 'gh__strip', role: 'img', 'aria-label': T.stripLabel(T.objectives[state.objective], lit, cells.length) }, ...cells.map((on) => h('i', { class: on ? 'is-on' : '' }))),
      h('p', { class: 'gh__hint' }, h('span', { class: 'gh__swatch is-on', 'aria-hidden': 'true' }), ` ${T.legendOn}  `, h('span', { class: 'gh__swatch', 'aria-hidden': 'true' }), ` ${T.legendOff}. ${T.stripNote[state.objective]}`));
    const times = state.objective === 'causal' ? 1 : sup[state.objective].timesCausal;
    reads.textContent = T.reads(T.objectives[state.objective], times === null ? null : one(times));

    const c = counter(state.prompt, state.generated, state.steps);
    const box = (key, total, latest) => h('div', { class: `gh__counter gh__counter--${key}` },
      h('span', { class: 'gh__factlabel' }, T[key]),
      h('b', { class: 'gh__mono' }, num(total)),
      h('small', {}, T.fedSoFar),
      h('small', {}, c.steps > 0 ? T.fedNow(num(latest)) : T.fedNow('0')),
      h('small', {}, T.fedHow[key]));
    counters.replaceChildren(box('on', c.on, c.latestOn), box('off', c.off, c.latestOff));
    ratio.textContent = T.ratio(c.ratio === null ? null : one(c.ratio));

    workBox.replaceChildren(h('table', { class: 'gh__table' },
      h('thead', {}, h('tr', {}, ...T.workHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {},
        h('tr', {}, h('th', { scope: 'row' }, T.workRows.recompute), h('td', {}, num(c.attention.recompute))),
        h('tr', {}, h('th', { scope: 'row' }, T.workRows.keep), h('td', {}, num(c.attention.keep))))));
    workNote.textContent = T.workRatio(one(c.attention.ratio));
  }
  render();
}
