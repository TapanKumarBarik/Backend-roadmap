import { h } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_K } from '../../../config/play-genai-k.js';
import { BETAS, CHECKPOINTS, LESSON_BETA, REF, REWARD, constantSpread, implicit, optimum, run } from '../traces/genaiDpoTabular.js';

export const SHEET = 'genaik';
const T = PLAY_GENAI_K.dpo;
const f3 = (x) => x.toFixed(3);
const f4 = (x) => x.toFixed(4).replace('-', '−');
const z = (x) => (x < 1e6 ? x.toFixed(4) : x.toExponential(3).replace('e+', ' × 10^'));

/** Step through DPO on four answers: the policy after each checkpoint against the reference and the exact optimum, the loss, and the implicit reward against the true one. */
export function mount(body) {
  const state = { beta: LESSON_BETA, at: 0 };

  const betaButtons = BETAS.map((b) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.beta = b; refresh(); } }, String(b)));
  const title = h('h4', { class: 'gk__steptitle' });
  const bars = ['0', '1', '2', '3'].map((_, i) => {
    const fill = h('i');
    const tick = h('span', { class: 'gk__tick' });
    const dot = h('span', { class: 'gk__dot' });
    const value = h('b', { class: 'gk__barvalue' });
    const track = h('span', { class: 'gk__track', role: 'img' }, fill, tick, dot);
    return { row: h('div', { class: 'gk__resp', role: 'listitem' }, h('span', { class: 'gk__respname' }, T.answer(i)), track, value), fill, tick, dot, value, track };
  });
  const table = h('div', { class: 'gk__tablewrap' });
  const facts = h('div', { class: 'gk__facts' });
  const optimumLine = h('p', { class: 'gk__hint' });

  body.append(h('p', { class: 'gk__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-field' }, h('span', {}, T.beta), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.beta }, ...betaButtons)),
    h('p', { class: 'gk__hint' }, T.betaNote));

  const stepper = createStepper(body, {
    label: T.stepLabel, unit: T.unit, count: CHECKPOINTS.length,
    build(stage) {
      stage.replaceChildren(title, h('p', { class: 'gk__cap' }, T.probTitle), h('p', { class: 'gk__hint' }, T.legend), h('div', { class: 'gk__resps', role: 'list', 'aria-label': T.probTitle }, ...bars.map((b) => b.row)), table, facts, optimumLine);
    },
    render(i) { state.at = i; renderStep(); },
    caption(i) { return captionFor(i); }
  });

  function record(i) { return run(state.beta)[CHECKPOINTS[i]]; }

  function captionFor(i) {
    const r = record(i);
    if (i === 0) return T.startCaption(f4(r.loss));
    let text = T.stepCaption(r.step, f4(r.loss), f4(r.gap), f4(constantSpread(r.pi, state.beta)));
    if (r.step === CHECKPOINTS.at(-1)) text += r.gap < 0.0005 ? T.floor(f4(r.loss)) : T.slow(r.step, f4(r.gap));
    else if (r.gap < 0.00005) text += T.floor(f4(r.loss));
    return text;
  }

  function renderStep() {
    const beta = state.beta;
    const r = record(state.at);
    const { pi: star, Z } = optimum(beta);
    title.textContent = state.at === 0 ? T.startTitle : T.stepTitle(r.step);
    bars.forEach((b, i) => {
      b.fill.style.width = `${r.pi[i] * 100}%`;
      b.tick.style.left = `${REF[i] * 100}%`;
      b.dot.style.left = `${star[i] * 100}%`;
      b.value.textContent = f3(r.pi[i]);
      b.track.setAttribute('aria-label', T.aria(T.answer(i), f3(r.pi[i]), f3(REF[i]), f3(star[i])));
    });
    const imp = implicit(r.pi, beta);
    table.replaceChildren(h('table', { class: 'gk__table' },
      h('thead', {}, h('tr', {}, ...T.head.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...REWARD.map((rw, i) => h('tr', {}, h('th', { scope: 'row' }, T.answer(i)), h('td', {}, String(rw)), h('td', {}, f4(imp[i])), h('td', {}, f4(imp[i] - rw)))))));
    const fact = (label, value) => h('p', { class: 'gk__fact' }, h('span', { class: 'gk__factlabel' }, label), h('b', {}, value));
    facts.replaceChildren(fact(T.metrics.loss, f4(r.loss)), fact(T.metrics.gap, f4(r.gap)), fact(T.metrics.spread, f4(constantSpread(r.pi, beta))));
    optimumLine.textContent = T.optimumLine(z(Z), f4(-beta * Math.log(Z)));
  }

  function refresh() {
    betaButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(BETAS[i] === state.beta)));
    stepper.setCount(CHECKPOINTS.length, state.at);
  }
  refresh();
}
