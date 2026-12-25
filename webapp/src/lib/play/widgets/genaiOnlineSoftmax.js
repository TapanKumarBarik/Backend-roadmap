import { h } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_N } from '../../../config/play-genai-n.js';
import { ACCESSES, BIG_LOGITS, LESSON_LOGITS, naiveSoftmax, onlineSteps, randomLogits, safeSoftmax, softmaxFrom } from '../traces/genaiOnlineSoftmax.js';

export const SHEET = 'genain';
const T = PLAY_GENAI_N.softmax;
const KEYS = Object.keys(T.data);
const CHUNKS = { lesson: [1, 2, 3, 6], big: [1, 2, 3], random: [1, 7, 64, 1000] };
const FIRST = { lesson: 2, big: 1, random: 64 };
const f4 = (x) => (Number.isFinite(x) ? x.toFixed(4) : x === Infinity ? 'inf' : x === -Infinity ? '−inf' : 'nan');
const g = (x) => String(x).replace('-', '−');
const fm = (x) => (Number.isInteger(x) ? g(x) : g(f4(x))); // a logit or a maximum: 3, not 3.0000

/** Logits arrive in chunks: keep the running maximum m and running sum d, and rescale d whenever m rises. Step through it, change the chunk size, switch the rescale off. */
export function mount(body) {
  const state = { data: 'lesson', chunk: 2, bug: false, index: 0 };
  let random = null;
  const logits = () => (state.data === 'lesson' ? LESSON_LOGITS : state.data === 'big' ? BIG_LOGITS : (random ||= randomLogits()));
  let run = onlineSteps(logits(), state.chunk);

  const dataButtons = KEYS.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.chunk = k === state.data ? state.chunk : FIRST[k]; state.data = k; state.index = 0; refresh(); } }, T.data[k]));
  const chunkButtons = [1, 2, 3, 6, 7, 64, 1000].map((c) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.chunk = c; refresh(); } }, String(c)));
  const bug = h('input', { type: 'checkbox', onChange: () => { state.bug = bug.checked; refresh(); } });
  const rule = h('p', { class: 'gn__formula' }, T.rule);
  const strip = h('div', { class: 'gn__strip', role: 'group', 'aria-label': T.stripLabel });
  const pair = h('div', { class: 'gn__pair' });
  const update = h('p', { class: 'gn__update gn__mono' });
  const log = h('div', { class: 'gn__log', role: 'table', 'aria-label': T.logLabel });
  const verdict = h('div', { class: 'gn__verdict' });

  body.append(h('p', { class: 'gn__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-field' }, h('span', {}, T.dataLabel), h('div', { class: 'lec-seg gn__segwrap', role: 'group', 'aria-label': T.dataLabel }, ...dataButtons)),
      h('div', { class: 'lec-field' }, h('span', {}, T.chunkLabel), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.chunkLabel }, ...chunkButtons)),
      h('label', { class: 'gn__check' }, bug, ' ', T.bugLabel)),
    rule);

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: run.steps.length + 1,
    build(stage) { stage.replaceChildren(strip, pair, update, log); },
    render(i) { state.index = i; renderStep(); },
    caption(i) { return captionFor(i); }
  });
  body.append(verdict);

  function captionFor(i) {
    if (i === 0) return T.startCaption(logits().length, state.chunk, Math.ceil(logits().length / state.chunk));
    const s = run.steps[i - 1];
    return T.stepCaption(i, s.lo + 1, s.lo + s.size, fm(s.chunkMax), s.risen && i > 1, state.bug, fm(s.m), f4(s.d));
  }

  function renderStep() {
    const i = state.index;
    const x = logits();
    const s = i ? run.steps[i - 1] : null;
    if (x.length <= 12) {
      strip.hidden = false;
      strip.replaceChildren(...x.map((v, k) => {
        const seen = s && k < s.lo + s.size;
        const now = s && k >= s.lo && k < s.lo + s.size;
        return h('span', { class: `gn__logit${now ? ' is-now' : ''}${seen ? '' : ' is-wait'}` }, h('b', {}, g(v)), h('small', {}, now ? T.inChunk : seen ? T.seen : T.waiting));
      }));
    } else { strip.hidden = true; strip.replaceChildren(); }
    const m = s ? s.m : -Infinity;
    const d = s ? s.d : 0;
    pair.replaceChildren(
      h('p', { class: 'gn__big' }, h('span', {}, 'm'), h('b', { class: 'gn__mono' }, s ? fm(m) : T.none), h('small', {}, T.mHow)),
      h('p', { class: 'gn__big' }, h('span', {}, 'd'), h('b', { class: 'gn__mono' }, s ? f4(d) : '0'), h('small', {}, T.dHow)));
    if (!s) update.textContent = T.noUpdate;
    else if (i === 1) update.textContent = T.firstUpdate(f4(s.chunkSum), f4(s.d));
    else update.textContent = state.bug
      ? T.bugUpdate(f4(s.dBefore), f4(s.chunkSum), f4(s.d), s.risen)
      : T.update(f4(s.dBefore), f4(s.scale), f4(s.chunkSum), f4(s.d), s.risen);
    update.classList.toggle('is-bad', Boolean(s && state.bug && s.risen && i > 1));
    const shown = run.steps.slice(Math.max(0, i - 8), i);
    log.replaceChildren(
      h('div', { class: 'gn__lrow gn__lhead', role: 'row' }, ...T.logHead.map((t) => h('span', { role: 'columnheader' }, t))),
      ...shown.map((r) => h('div', { class: `gn__lrow${r === s ? ' is-now' : ''}`, role: 'row' },
        h('span', { class: 'gn__mono', role: 'cell' }, `${run.steps.indexOf(r) + 1}`), h('span', { class: 'gn__mono', role: 'cell' }, fm(r.chunkMax)), h('span', { class: 'gn__mono', role: 'cell' }, fm(r.m)),
        h('span', { class: 'gn__mono', role: 'cell' }, state.bug ? T.leftOut : f4(r.scale)), h('span', { class: 'gn__mono', role: 'cell' }, f4(r.d)))));
    renderVerdict(i === run.steps.length);
  }

  function renderVerdict(done) {
    verdict.hidden = !done;
    if (!done) { verdict.replaceChildren(); return; }
    const x = logits();
    const ref = safeSoftmax(x);
    const y = softmaxFrom(x, run.m, run.d);
    const diff = Math.max(...y.map((v, k) => Math.abs(v - ref.y[k])));
    const rows = [];
    rows.push(h('p', { class: 'gn__hint' }, T.verdictLine(fm(run.m), f4(run.d), fm(ref.m), f4(ref.d), diff < 1e-12 ? T.same : T.differs(diff.toExponential(1)))));
    if (x.length <= 12) rows.push(h('p', { class: 'gn__hint gn__mono' }, T.softmaxLine(y.map(f4).join('  '))));
    else rows.push(h('p', { class: 'gn__hint gn__mono' }, T.firstOutput(y[0].toFixed(6), ref.y[0].toFixed(6))));
    if (state.data === 'big') rows.push(h('p', { class: 'gn__hint' }, T.naiveLine(String(Math.exp(1000)), naiveSoftmax(x).map(f4).join(', '))));
    rows.push(h('p', { class: 'gn__hint' }, T.accessLine(ACCESSES.safe.reads, ACCESSES.safe.writes, ACCESSES.online.reads, ACCESSES.online.writes)));
    verdict.replaceChildren(h('h4', { class: 'gn__h' }, T.verdictTitle), ...rows);
  }

  function refresh() {
    run = onlineSteps(logits(), state.chunk, { rescale: !state.bug });
    dataButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(KEYS[i] === state.data)));
    [1, 2, 3, 6, 7, 64, 1000].forEach((c, i) => { chunkButtons[i].hidden = !CHUNKS[state.data].includes(c); chunkButtons[i].setAttribute('aria-pressed', String(c === state.chunk)); });
    stepper.setCount(run.steps.length + 1, Math.min(state.index, run.steps.length));
  }
  refresh();
}
