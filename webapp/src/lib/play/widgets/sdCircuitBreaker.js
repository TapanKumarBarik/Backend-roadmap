import { h } from '../dom.js';

/** Interactive Circuit Breaker state machine (CLOSED -> OPEN -> HALF_OPEN -> CLOSED). */
export function mount(body) {
  let state = 'CLOSED';
  let failures = 0;
  let log = 'Circuit CLOSED: requests flow normally to downstream Payments API.';

  const okBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => send(true) }, 'Send Req (Downstream OK)');
  const failBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => send(false) }, 'Send Req (Downstream 500)');
  const coolBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => {
    if (state === 'OPEN') {
      state = 'HALF_OPEN';
      log = 'Cooldown elapsed -> HALF_OPEN: next single request acts as a health probe.';
    } else {
      log = 'Cooldown only transitions an OPEN circuit to HALF_OPEN.';
    }
    refresh();
  } }, 'Wait Cooldown');
  const resetBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => {
    state = 'CLOSED'; failures = 0;
    log = 'Reset to CLOSED.';
    refresh();
  } }, 'Reset');

  function send(healthy) {
    if (state === 'OPEN') {
      log = 'FAST-FAIL (0 ms): Circuit is OPEN — rejected locally without touching dying downstream!';
    } else if (state === 'CLOSED') {
      if (healthy) {
        failures = 0;
        log = '200 OK — downstream healthy, failure counter = 0.';
      } else {
        failures += 1;
        if (failures >= 3) {
          state = 'OPEN';
          log = '3 consecutive failures -> Circuit TRIPPED to OPEN! Failing fast to protect thread pools.';
        } else {
          log = `500 Error (${failures}/3 failures before tripping).`;
        }
      }
    } else {
      if (healthy) {
        state = 'CLOSED'; failures = 0;
        log = 'HALF_OPEN probe succeeded -> Circuit CLOSED! Traffic restored.';
      } else {
        state = 'OPEN';
        log = 'HALF_OPEN probe failed -> Circuit re-OPENED for another cooldown window.';
      }
    }
    refresh();
  }

  const stateEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace)' });
  const logEl = h('p', { style: 'margin:0', 'aria-live': 'polite' });

  function refresh() {
    stateEl.textContent = `State: ${state}  |  Consecutive Failures: ${failures} / 3`;
    logEl.textContent = log;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Requests' }, okBtn, failBtn),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Timers' }, coolBtn, resetBtn)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      stateEl, logEl
    )
  );
  refresh();
  return null;
}
