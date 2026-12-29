import { h, whole } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_X } from '../../../config/play-genai-x.js';
import { K, LISTS, N, NPROBES, NQ, build, listSizes, meanAt, probes } from '../traces/genaiEmbIvf.js';
import { pyFixed } from '../traces/genaiEmbMath.js';

export const SHEET = 'genaix';
const T = PLAY_GENAI_X.ivf;
const num = (x) => x.toLocaleString('en-US');
const pct = (share) => pyFixed(share * 100, 0);

/** Section 4 of lesson 13: a toy IVF index probed list by list for one query, with the exact top 10 as the ruler, and the lesson's table of mean recall from all 50 queries. */
export function mount(body) {
  build();
  let q = 0;
  let at = 0;
  const cells = Array.from({ length: LISTS }, () => h('span', { class: 'gx__slot' }));
  const neighbours = Array.from({ length: K }, () => h('span', { class: 'gx__slot gx__slot--wide' }));
  const facts = h('div', { class: 'gx__facts' });
  const tableBox = h('div', { class: 'gx__tablewrap' });
  const input = h('input', { type: 'number', min: '0', max: String(NQ - 1), step: '1', value: '0', class: 'gx__num', inputmode: 'numeric', 'aria-label': T.queryLabel,
    onInput: () => { if (input.value === '') return; q = whole(input.value, 0, NQ - 1, q); stepper.go(at); } });
  const sizes = listSizes();

  // The query box sits above the stage: the stage takes the arrow keys for stepping, which a number field needs for itself.
  body.append(h('p', { class: 'gx__toy' }, h('b', {}, 'Toy. '), T.toy), h('label', { class: 'gx__slide gx__slide--row' }, h('span', {}, T.queryLabel), input));
  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: LISTS + 1,
    build(stage) {
      stage.replaceChildren(h('p', { class: 'gx__hint' }, T.stageTitle), h('div', { class: 'gx__slots gx__slots--10', 'aria-hidden': 'true' }, ...cells),
        h('p', { class: 'gx__hint' }, T.neighboursLabel), h('div', { class: 'gx__slots gx__slots--5', 'aria-hidden': 'true' }, ...neighbours), facts);
    },
    render(i) {
      at = i;
      const ps = probes(q);
      const upto = ps.slice(0, i);
      cells.forEach((c, k) => {
        const p = ps[k];
        const reached = k < i;
        c.className = `gx__slot${reached ? ' is-reached' : ''}${reached && p.found ? ' is-hit' : ''}${k === i - 1 ? ' is-now' : ''}`;
        c.textContent = reached ? String(p.found) : '';
      });
      const rank = build().per[q].exact;
      const listOf = build().listOf;
      neighbours.forEach((n, r) => {
        const probe = ps.find((p) => p.centre === listOf[rank[r]]).probe;
        const found = probe <= i;
        n.className = `gx__slot gx__slot--wide${found ? ' is-hit is-reached' : ''}`;
        n.textContent = found ? `${r + 1}: probe ${probe}` : `${r + 1}: -`;
        n.title = found ? T.foundAt(r + 1, probe) : T.missing(r + 1);
      });
      const cur = i ? upto[i - 1] : { hits: 0, scored: 0, recall: 0 };
      const mean = i ? meanAt(i) : null;
      const fact = (label, v, how) => h('p', { class: 'gx__fact' }, h('span', { class: 'gx__factlabel' }, label), h('b', {}, v), h('small', {}, how));
      facts.replaceChildren(fact(T.facts.found, `${cur.hits} / ${K}`, T.foundHow(cur.hits)), fact(T.facts.scored, num(cur.scored), T.scoredHow(pct(cur.scored / N))),
        fact(T.facts.mean, mean ? pyFixed(mean.recall, 3) : '-', T.meanHow), fact(T.facts.meanScored, mean ? num(Number(pyFixed(mean.scored, 0))) : '-', mean ? T.scoredHow(pct(mean.share)) : ''));
      tableBox.replaceChildren(h('table', { class: 'gx__table' }, h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, ...NPROBES.map((n) => { const m = meanAt(n); return h('tr', { class: n === i ? 'is-now' : '' }, h('th', { scope: 'row' }, String(n)), h('td', {}, pyFixed(m.recall, 3)), h('td', {}, pyFixed(m.scored, 0)), h('td', {}, `${pct(m.share)}%`)); }))));
    },
    caption(i) {
      if (i === 0) return T.start(q);
      const p = probes(q)[i - 1];
      return i === LISTS ? T.stepEnd(p) : T.step(p, { recall: pyFixed(p.recall, 1), share: pct(p.scored / N) });
    }
  });
  body.append(h('h4', { class: 'gx__h' }, T.tableTitle), tableBox, h('p', { class: 'gx__hint' }, T.sizes(sizes.min, sizes.max)), h('p', { class: 'gx__hint' }, T.note));
}
