import { h } from '../dom.js';
import { PLAY_GENAI_G } from '../../../config/play-genai-g.js';
import { BATCHES, EXPERT_CHOICES, LAYERS, MAX_BATCH, TOPK_CHOICES, atBatch, isReady, lessonSequence, readGb } from '../traces/genaiExpertsTouched.js';

export const SHEET = 'genaig';
const T = PLAY_GENAI_G.touched;
const f1 = (x) => x.toFixed(1);
const f2 = (x) => x.toFixed(2);
const pct = (x) => `${(x * 100).toFixed(1)}%`;

/** Move the batch size, the number of experts and k: how many experts a decoding step needs in each layer, and how many bytes of expert weights that is. */
export function mount(body) {
  const state = { experts: 8, topK: 2, batch: 1, seed: 0 };
  let ticket = 0;

  const batchValue = h('b', { class: 'gg__mono' });
  const batchInput = h('input', { type: 'range', min: '1', max: String(MAX_BATCH), step: '1', value: '1', 'aria-label': T.batch, onInput: () => { state.batch = Number(batchInput.value); render(); } });
  const batchButtons = BATCHES.map((b) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.batch = b; render(); } }, String(b)));
  const expertButtons = EXPERT_CHOICES.map((e) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.experts = e; state.topK = Math.min(state.topK, e); render(); } }, String(e)));
  const kButtons = TOPK_CHOICES.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.topK = k; render(); } }, String(k)));
  const again = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.seed += 1; render(); } }, T.drawAgain);
  const back = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.seed = 0; render(); } }, T.lessonRun);
  const source = h('p', { class: 'gg__hint' });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const facts = h('div', { class: 'gg__facts' });
  const barsTitle = h('h4', { class: 'gg__h' }, T.barsTitle);
  const bars = h('ul', { class: 'gg__rows' });

  body.replaceChildren(
    h('p', { class: 'gg__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.experts), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.experts }, ...expertButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.topK), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.topK }, ...kButtons))),
    h('div', { class: 'gg__sliders' }, h('label', { class: 'gg__slide' }, h('span', {}, T.batch, ' ', batchValue), batchInput)),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.lessonBatches), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.lessonBatches }, ...batchButtons))),
    h('div', { class: 'gg__row' }, again, back),
    source, result, facts, barsTitle, bars, h('p', { class: 'gg__hint' }, T.note));

  const fact = (label, value, how) => h('p', { class: 'gg__fact' }, h('span', { class: 'gg__factlabel' }, label), h('b', {}, value), how ? h('small', {}, how) : null);

  function draw() {
    const { experts, topK, batch, seed } = state;
    const seq = lessonSequence(experts, topK, seed);
    const now = atBatch(experts, topK, batch, seed);
    const all = readGb(experts);
    const one = readGb(topK);
    facts.classList.remove('is-stale');
    bars.classList.remove('is-stale');
    result.textContent = T.result(batch, topK, experts, f2(now.avg), f2(now.formula), f1(now.gb), pct(now.gb / all), f1(all));
    facts.replaceChildren(
      fact(T.facts.touched, f2(now.avg), T.facts.touchedHow(f2(now.formula))),
      fact(T.facts.read, `${f1(now.gb)} GB`, T.facts.readHow(LAYERS)),
      fact(T.facts.share, pct(now.gb / all), T.facts.shareHow(f1(all), f1(one))),
      fact(T.facts.perToken, `${f1(now.perToken)} GB`, T.facts.perTokenHow));
    bars.replaceChildren(...seq.rows.map((r) => h('li', { class: `gg__rowitem${r.batch === batch ? ' is-now' : ''}` },
      h('span', { class: 'gg__rowlabel' }, T.barLabel(r.batch)),
      h('span', { class: 'gg__track', role: 'img', 'aria-label': `${T.barLabel(r.batch)}: ${T.barText(f2(r.avg), experts, f2(r.formula))}` }, h('i', { style: `width:${(r.share * 100).toFixed(1)}%` })),
      h('span', { class: 'gg__rowtext' }, T.barGb(f1(r.gb)), h('small', {}, ` ${T.barText(f2(r.avg), experts, f2(r.formula))}`)))));
    source.textContent = [seq.fromLesson ? T.source.lesson : T.source.other(experts, topK, seed), !now.inTable ? T.source.notRow(batch) : ''].filter(Boolean).join(' ');
  }

  function render() {
    const { experts, topK, batch, seed } = state;
    batchValue.textContent = String(batch);
    batchInput.value = String(batch);
    batchInput.setAttribute('aria-valuetext', `${batch}`);
    expertButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(EXPERT_CHOICES[i] === experts)));
    kButtons.forEach((b, i) => { b.setAttribute('aria-pressed', String(TOPK_CHOICES[i] === topK)); b.disabled = TOPK_CHOICES[i] > experts; });
    batchButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(BATCHES[i] === batch)));
    back.disabled = seed === 0;
    const mine = ++ticket;
    if (isReady(experts, topK, seed)) { draw(); return; }
    result.textContent = T.computing;
    facts.classList.add('is-stale');
    bars.classList.add('is-stale');
    setTimeout(() => { if (mine === ticket) draw(); }, 20);
  }
  render();
}
