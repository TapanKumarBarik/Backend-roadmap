import { h } from '../dom.js';

const MODES = {
  '1rtt': [
    {
      title: '1. ClientHello + key_share (0.5 RTT)',
      wire: 'Client -> Server: TLS 1.3 ClientHello, supported cipher suites, ECDHE key_share',
      note: 'Unlike TLS 1.2 (which needed 2 RTTs), TLS 1.3 sends its ECDHE public key share in the very first flight.'
    },
    {
      title: '2. ServerHello + Cert + Finished (1.0 RTT)',
      wire: 'Server -> Client: ServerHello, key_share, {EncryptedExtensions, Certificate, CertificateVerify, Finished}',
      note: 'Server derives handshake keys immediately and encrypts its certificate and Finished MAC in the same flight.'
    },
    {
      title: '3. Client Finished + First App Data (1.0 RTT)',
      wire: 'Client -> Server: {Finished} + {HTTP GET /api/orders}',
      note: 'Client verifies the server cert and sends its first encrypted HTTP request immediately—only 1 RTT of TLS overhead!'
    }
  ],
  '0rtt': [
    {
      title: '1. Resumed Session Ticket + Early Data (0 RTT)',
      wire: 'Client -> Server: ClientHello + pre_shared_key (PSK) + {Early Data: GET /catalog}',
      note: 'Client reuses a PSK from a prior session to send encrypted HTTP data in the very first packet (0 extra RTTs).'
    },
    {
      title: '2. Replay Risk Warning!',
      wire: 'Server: Accepts 0-RTT ONLY for idempotent reads (GET); rejects POST /payments',
      note: 'An attacker can capture and replay the 0-RTT first packet—never allow state-mutating writes in 0-RTT early data.'
    }
  ]
};

/** Interactive TLS 1.3 1-RTT vs 0-RTT handshake step-through. */
export function mount(body) {
  let mode = '1rtt';
  let idx = 0;

  const mode1Btn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { mode = '1rtt'; idx = 0; refresh(); } }, '1-RTT Full Handshake');
  const mode0Btn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { mode = '0rtt'; idx = 0; refresh(); } }, '0-RTT PSK Resumption');
  const stepBox = h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'TLS step' });

  const titleEl = h('p', { style: 'font-weight:700;margin:0 0 6px' });
  const wireEl = h('p', { style: 'margin:0 0 4px;font-family:var(--font-mono,monospace);font-size:0.9em' });
  const noteEl = h('p', { style: 'margin:0', 'aria-live': 'polite' });

  function refresh() {
    mode1Btn.setAttribute('aria-pressed', String(mode === '1rtt'));
    mode0Btn.setAttribute('aria-pressed', String(mode === '0rtt'));
    const steps = MODES[mode];
    if (idx >= steps.length) idx = 0;
    stepBox.replaceChildren(...steps.map((_, i) =>
      h('button', {
        type: 'button',
        class: 'ui-btn ui-btn--sm',
        'aria-pressed': String(i === idx),
        onClick: () => { idx = i; refresh(); }
      }, `Flight ${i + 1}`)
    ));
    const cur = steps[idx];
    titleEl.textContent = cur.title;
    wireEl.textContent = cur.wire;
    noteEl.textContent = cur.note;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Handshake mode' }, mode1Btn, mode0Btn),
      stepBox
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      titleEl, wireEl, noteEl
    )
  );
  refresh();
  return null;
}
