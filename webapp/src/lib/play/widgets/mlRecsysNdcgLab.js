import { h, s } from '../dom.js';

export const SHEET = 'ml';

const INITIAL_ITEMS = [
  { id: 'Item A', rel: 1 },
  { id: 'Item B', rel: 3 },
  { id: 'Item C', rel: 0 },
  { id: 'Item D', rel: 2 },
  { id: 'Item E', rel: 1 }
];

function computeMetrics(items) {
  const dcg = items.reduce((acc, it, idx) => acc + ((2 ** it.rel - 1) / Math.log2(idx + 2)), 0);
  const ideal = [...items].sort((a, b) => b.rel - a.rel);
  const idcg = ideal.reduce((acc, it, idx) => acc + ((2 ** it.rel - 1) / Math.log2(idx + 2)), 0);
  const firstRelIdx = items.findIndex((it) => it.rel >= 2);
  const mrr = firstRelIdx === -1 ? 0 : 1 / (firstRelIdx + 1);
  return { dcg, idcg, ndcg: idcg > 0 ? dcg / idcg : 0, mrr };
}

/** Interactive ranking & NDCG@5 calculator: reorder 5 items and watch DCG, IDCG, NDCG, and MRR move. */
export function mount(body) {
  const items = INITIAL_ITEMS.map((x) => ({ ...x }));

  const listWrap = h('div', { class: 'lec-controls' });
  const svg = s('svg', { viewBox: '0 0 520 155', class: 'mlfit__svg', role: 'img' });
  const cells = ['DCG@5', 'IDCG@5', 'NDCG@5', 'MRR (rel>=2)'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(listWrap, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function move(idx, delta) {
    const next = idx + delta;
    if (next < 0 || next >= items.length) return;
    const tmp = items[idx];
    items[idx] = items[next];
    items[next] = tmp;
    render();
  }

  function render() {
    listWrap.replaceChildren(
      ...items.map((it, idx) => h('div', { class: 'lec-field' },
        h('span', {}, `#${idx + 1} ${it.id} (rel=${it.rel})`),
        h('div', { class: 'lec-seg' },
          h('button', { class: 'ui-btn ui-btn--sm', type: 'button', disabled: idx === 0, onClick: () => move(idx, -1) }, '↑'),
          h('button', { class: 'ui-btn ui-btn--sm', type: 'button', disabled: idx === items.length - 1, onClick: () => move(idx, 1) }, '↓')
        )
      ))
    );

    const m = computeMetrics(items);
    cells[0].value.textContent = m.dcg.toFixed(2);
    cells[1].value.textContent = m.idcg.toFixed(2);
    cells[2].value.textContent = m.ndcg.toFixed(3);
    cells[3].value.textContent = m.mrr.toFixed(3);
    status.textContent = `Current ranking gives NDCG@5 = ${m.ndcg.toFixed(3)} and MRR = ${m.mrr.toFixed(3)}. Put rel=3 at #1 and rel=2 at #2 to reach NDCG@5 = 1.000.`;

    svg.replaceChildren(
      ...items.map((it, idx) => {
        const gain = (2 ** it.rel - 1) / Math.log2(idx + 2);
        const w = Math.max(8, (gain / 7) * 320);
        return s('g', {},
          s('text', { x: 16, y: 26 + idx * 28, 'font-size': '12', fill: 'currentColor' }, `#${idx + 1} ${it.id} (rel=${it.rel})`),
          s('rect', { x: 135, y: 12 + idx * 28, width: w, height: 18, rx: 3, fill: it.rel >= 2 ? '#10b981' : '#6366f1' }),
          s('text', { x: 142 + w, y: 26 + idx * 28, 'font-size': '11', fill: 'currentColor' }, `+${gain.toFixed(2)}`)
        );
      })
    );
  }

  render();
}
