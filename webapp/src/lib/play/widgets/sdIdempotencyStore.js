import { h } from '../dom.js';

/** Interactive Idempotency-Key store simulator (201, replay 201, 422 mismatch, 409 in-flight). */
export function mount(body) {
  let stored = null; // { hash, status, body }
  let inFlight = false;
  let lastResp = 'Store empty. Send POST /payments with Idempotency-Key: k1.';

  const send50 = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => post('amount=50') }, 'POST {amount: 50}');
  const send99 = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => post('amount=99') }, 'POST {amount: 99} (Diff Body)');
  const flightBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => {
    inFlight = !inFlight;
    lastResp = inFlight ? 'Simulated concurrent in-flight lock for key k1.' : 'In-flight lock cleared.';
    refresh();
  } });
  const resetBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => {
    stored = null; inFlight = false;
    lastResp = 'Idempotency store cleared.';
    refresh();
  } }, 'Reset');

  function post(payload) {
    if (inFlight) {
      lastResp = '409 Conflict — key k1 is currently in_progress; client should retry with backoff.';
    } else if (!stored) {
      stored = { hash: payload, body: `{"payment_id":"pay_901","${payload}"}` };
      lastResp = `201 Created — charged ONCE and cached response for key k1 (${payload}).`;
    } else if (stored.hash !== payload) {
      lastResp = `422 Unprocessable Entity — key k1 already used with ${stored.hash}, rejected ${payload}!`;
    } else {
      lastResp = `201 Created (REPLAYED) — returned cached ${stored.body}; zero duplicate charge!`;
    }
    refresh();
  }

  const storeEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.9em' });
  const respEl = h('p', { style: 'margin:0', 'aria-live': 'polite' });

  function refresh() {
    flightBtn.textContent = inFlight ? 'Release In-Flight Lock' : 'Simulate Concurrent In-Flight';
    flightBtn.setAttribute('aria-pressed', String(inFlight));
    storeEl.textContent = `Key k1: ${inFlight ? 'IN_PROGRESS' : stored ? `DONE (${stored.hash})` : 'NOT_FOUND'}`;
    respEl.textContent = lastResp;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Payment requests' }, send50, send99),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Concurrency' }, flightBtn, resetBtn)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      storeEl, respEl
    )
  );
  refresh();
  return null;
}
