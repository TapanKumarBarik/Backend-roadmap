import { h } from '../dom.js';

const PARTITIONS = 4;
const CONSUMERS = [1, 2, 4, 6];

/** Interactive Kafka Consumer Group partition assignment & parallelism explorer. */
export function mount(body) {
  let c = 2;

  const btns = CONSUMERS.map((n) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { c = n; refresh(); } }, `${n} consumer${n > 1 ? 's' : ''}`)
  );

  const assignEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const noteEl = h('p', { style: 'margin:0;opacity:0.9;font-size:0.92em', 'aria-live': 'polite' });

  function refresh() {
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(CONSUMERS[i] === c)));
    const active = Math.min(c, PARTITIONS);
    const idle = Math.max(0, c - PARTITIONS);
    const perConsumer = (PARTITIONS / active).toFixed(active === 1 ? 0 : 1);

    assignEl.textContent = `Topic: ${PARTITIONS} partitions | Group: ${c} consumers -> ${active} active (~${perConsumer} partitions each), ${idle} idle`;
    noteEl.textContent = idle > 0
      ? `Max parallelism is capped at P=${PARTITIONS}: adding consumers beyond P leaves ${idle} consumer(s) completely idle.`
      : c === PARTITIONS
        ? '1:1 mapping: every consumer owns 1 partition — maximum per-partition throughput without idle consumers.'
        : 'Each consumer handles multiple partitions sequentially; scaling up to 4 consumers increases throughput cleanly.';
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Consumer group size' }, ...btns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      assignEl, noteEl
    )
  );
  refresh();
  return null;
}
