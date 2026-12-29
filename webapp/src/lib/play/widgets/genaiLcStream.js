import { h } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_S } from '../../../config/play-genai-s.js';
import { STEPS, VARIANTS, emitted, received, schedule, shown, timeOf } from '../traces/genaiLcStream.js';

export const SHEET = 'genais';
const T = PLAY_GENAI_S.stream;

/** Program 2 of lesson 05: ten words 50 ms apart go down four chains, and at each 50 ms moment the caller has received different chunks, depending on the step after the parser. */
export function mount(body) {
  const lanes = VARIANTS.map((v) => {
    const sched = schedule(v);
    const cells = Array.from({ length: STEPS }, (_, k) => {
      const t = timeOf(k + 1);
      const n = sched.filter((c) => c.t === t).length;
      return { t, n, el: h('span', { class: 'gs__slot' }) };
    });
    const count = h('b', { class: 'gs__mono' });
    const text = h('code', { class: 'gs__out' });
    const el = h('li', { class: 'gs__lane' },
      h('p', { class: 'gs__lanehead' }, h('span', { class: 'gs__lanename' }, T.chains[v.id]), ' ', count),
      h('div', { class: 'gs__slots', 'aria-hidden': 'true' }, ...cells.map((c) => c.el)),
      h('p', { class: 'gs__out-row' }, h('span', { class: 'gs__outlabel' }, T.textLabel), ' ', text),
      h('p', { class: 'gs__hint' }, T.explain[v.id]));
    return { v, cells, count, text, el };
  });
  const list = h('ul', { class: 'gs__lanes', 'aria-label': T.lanesLabel }, ...lanes.map((l) => l.el));
  const recorded = h('div', { class: 'gs__tablewrap' }, h('table', { class: 'gs__table' }, h('thead', {}, h('tr', {}, ...T.recordedHead.map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, ...VARIANTS.map((v) => h('tr', {}, h('th', { scope: 'row' }, T.chains[v.id]), h('td', {}, String(v.chunks)), h('td', {}, T.recordedMs(v.recorded.first)), h('td', {}, T.recordedMs(v.recorded.total)))))));
  const counts = (i) => VARIANTS.map((v) => ({ name: T.short[v.id], n: received(v, timeOf(i)).length }));

  createStepper(body, {
    label: T.label, unit: T.unit, count: STEPS + 1,
    build(stage) { stage.replaceChildren(h('p', { class: 'gs__toy' }, h('b', {}, 'Toy. '), T.toy), h('p', { class: 'gs__hint' }, T.slots), list); },
    render(i) {
      const t = timeOf(i);
      lanes.forEach((l) => {
        l.cells.forEach((c, k) => { const reached = k + 1 <= i; c.el.className = `gs__slot${reached ? ' is-reached' : ''}${reached && c.n ? ' is-hit' : ''}${k + 1 === i ? ' is-now' : ''}`; c.el.textContent = reached && c.n ? String(c.n) : ''; });
        const got = received(l.v, t).length;
        l.count.textContent = T.got(got);
        l.text.textContent = shown(l.v, t) || T.nothing;
      });
    },
    caption(i) {
      return i === 0 ? T.start : i === STEPS ? T.end(timeOf(i), counts(i)) : T.step(timeOf(i), emitted(timeOf(i)), counts(i));
    }
  });
  body.append(h('h4', { class: 'gs__h' }, T.recordedTitle), recorded, h('p', { class: 'gs__hint' }, T.note));
}
