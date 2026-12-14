import { h } from '../dom.js';

const CAPACITY = 5;
const REFILL_PER_SEC = 2;

/** Interactive Token Bucket rate limiter playground. */
export function mount(body) {
  let tokens = CAPACITY;
  let accepted = 0;
  let rejected = 0;
  let lastMsg = 'Bucket starts full (5 tokens, refills 2 tokens/sec).';

  const send1 = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => send(1) }, 'Send 1 Req');
  const send4 = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => send(4) }, 'Burst 4 Reqs');
  const tick1 = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => advance(1) }, '+1s Refill');
  const resetBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => {
    tokens = CAPACITY; accepted = 0; rejected = 0;
    lastMsg = 'Bucket reset to 5 tokens.';
    refresh();
  } }, 'Reset');

  function send(count) {
    let ok = 0;
    let deny = 0;
    for (let i = 0; i < count; i++) {
      if (tokens >= 1) { tokens -= 1; accepted += 1; ok += 1; }
      else { rejected += 1; deny += 1; }
    }
    lastMsg = deny > 0
      ? `Sent ${count}: ${ok} allowed (200 OK), ${deny} throttled (429 Too Many Requests).`
      : `Sent ${count}: all ${ok} allowed (200 OK).`;
    refresh();
  }

  function advance(sec) {
    const before = tokens;
    tokens = Math.min(CAPACITY, tokens + sec * REFILL_PER_SEC);
    lastMsg = `Elapsed +${sec}s: refilled +${tokens - before} tokens (capped at ${CAPACITY}).`;
    refresh();
  }

  const barEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace)' });
  const statsEl = h('p', { style: 'margin:0 0 4px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const msgEl = h('p', { style: 'margin:0', 'aria-live': 'polite' });

  function refresh() {
    const dots = '●'.repeat(tokens) + '○'.repeat(CAPACITY - tokens);
    barEl.textContent = `Bucket: [${dots}]  ${tokens} / ${CAPACITY} tokens`;
    statsEl.textContent = `200 OK: ${accepted}  |  429 Limited: ${rejected}  |  Rate: ${REFILL_PER_SEC} tok/s`;
    msgEl.textContent = lastMsg;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Traffic' }, send1, send4),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Time' }, tick1, resetBtn)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      barEl, statsEl, msgEl
    )
  );
  refresh();
  return null;
}
