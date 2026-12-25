import { h } from '../dom.js';
import { PLAY_GENAI_K } from '../../../config/play-genai-k.js';
import { BETAS, EXPLOIT, ITERS, LESSON_BETAS, PROXY, REF, TRUE, closedForm, run, summarise } from '../traces/genaiKlLeash.js';

export const SHEET = 'genaik';
const T = PLAY_GENAI_K.leash;
const f2 = (x) => x.toFixed(2).replace('-', '−');
const f3 = (x) => x.toFixed(3);
const beta2 = (b) => String(b);

/** Choose the KL coefficient and the number of PPO iterations and see the policy over eight responses against the reference, the proxy and true reward it earns, and the closed-form optimum. */
export function mount(body) {
  const state = { beta: BETAS.indexOf(0.5), it: ITERS };
  const refStats = summarise(REF);

  const betaValue = h('b', { class: 'gk__mono' });
  const betaInput = h('input', { type: 'range', min: '0', max: String(BETAS.length - 1), step: '1', value: String(state.beta), 'aria-label': T.beta, onInput: () => { state.beta = Number(betaInput.value); render(); } });
  const presets = LESSON_BETAS.map((b) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.beta = BETAS.indexOf(b); render(); } }, beta2(b)));
  const itValue = h('b', { class: 'gk__mono' });
  const itInput = h('input', { type: 'range', min: '0', max: String(ITERS), step: '1', value: String(state.it), 'aria-label': T.iterations, onInput: () => { state.it = Number(itInput.value); render(); } });
  const metrics = h('div', { class: 'gk__facts' });
  const rows = PROXY.map((_, i) => {
    const fill = h('i');
    const tick = h('span', { class: 'gk__tick' });
    const value = h('b', { class: 'gk__barvalue' });
    const row = h('div', { class: `gk__resp${i === EXPLOIT ? ' is-exploit' : ''}`, role: 'listitem' },
      h('span', { class: 'gk__respname' }, T.names[i], i === EXPLOIT ? h('b', { class: 'gk__flag' }, ` ${T.exploitFlag}`) : null, h('small', {}, T.respNote(f2(PROXY[i]), f2(TRUE[i])))),
      h('span', { class: 'gk__track', role: 'img' }, fill, tick), value);
    return { row, fill, tick, value };
  });
  const closed = h('p', { class: 'gk__hint' });
  const verdict = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(
    h('p', { class: 'gk__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gk__sliders' },
      h('label', { class: 'gk__slide' }, h('span', {}, T.beta, ' ', betaValue), betaInput),
      h('label', { class: 'gk__slide' }, h('span', {}, T.iterations, ' ', itValue), itInput)),
    h('div', { class: 'lec-field' }, h('span', {}, T.betaPresets), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.betaPresets }, ...presets)),
    metrics,
    h('p', { class: 'gk__cap' }, T.show), h('p', { class: 'gk__hint' }, T.legend),
    h('div', { class: 'gk__resps', role: 'list', 'aria-label': T.show }, ...rows.map((r) => r.row)),
    verdict, closed, h('p', { class: 'gk__hint' }, T.precision));

  function render() {
    const beta = BETAS[state.beta];
    const pi = run(beta)[state.it];
    const s = summarise(pi);
    betaValue.textContent = beta2(beta);
    itValue.textContent = String(state.it);
    betaInput.value = String(state.beta);
    itInput.value = String(state.it);
    betaInput.setAttribute('aria-valuetext', `β = ${beta}`);
    itInput.setAttribute('aria-valuetext', `${state.it} iterations`);
    presets.forEach((b, i) => b.setAttribute('aria-pressed', String(LESSON_BETAS[i] === beta)));
    const fact = (label, now, before, bad) => h('p', { class: `gk__fact${bad ? ' is-bad' : ''}` }, h('span', { class: 'gk__factlabel' }, label), h('b', {}, now), h('small', {}, T.factRef(before)));
    metrics.replaceChildren(
      fact(T.metrics.exploit, f3(s.exploit), f3(refStats.exploit), s.exploit > 0.5),
      fact(T.metrics.proxy, f2(s.proxy), f2(refStats.proxy), false),
      fact(T.metrics.truth, f2(s.truth), f2(refStats.truth), s.truth < refStats.truth),
      fact(T.metrics.kl, f3(s.kl), '0.000', false));
    rows.forEach((r, i) => {
      r.fill.style.width = `${pi[i] * 100}%`;
      r.tick.style.left = `${REF[i] * 100}%`;
      r.value.textContent = f3(pi[i]);
      r.row.querySelector('.gk__track').setAttribute('aria-label', T.aria(T.names[i], f3(pi[i]), f3(REF[i])));
    });
    if (state.it === 0) verdict.textContent = T.verdictStart;
    else if (beta === 0) verdict.textContent = T.verdictZero(state.it, f3(s.exploit));
    else verdict.textContent = (s.truth < refStats.truth ? T.verdictHacked : T.verdictSafe)(beta, f2(s.truth), f2(refStats.truth));
    if (beta === 0) closed.textContent = T.closedZero;
    else {
      const c = summarise(closedForm(beta));
      closed.textContent = `${T.closedTitle}. ${T.closedLine(f3(c.exploit), f2(c.proxy), f2(c.truth), f3(c.kl))}`;
    }
  }
  render();
}
