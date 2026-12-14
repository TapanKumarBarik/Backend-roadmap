import { h } from '../dom.js';

const STEPS = [
  {
    title: '0. Initial State',
    client: 'CLOSED',
    server: 'LISTEN',
    packet: 'No packet in flight yet.',
    detail: 'Server binds socket and calls listen() on port 443. Client prepares to call connect().'
  },
  {
    title: '1. SYN (Client -> Server)',
    client: 'SYN_SENT',
    server: 'LISTEN',
    packet: 'SYN | seq = 1000 | ack = 0',
    detail: 'Client picks random Initial Sequence Number (ISN = 1000) and sends SYN. Consumes 1 sequence number.'
  },
  {
    title: '2. SYN-ACK (Server -> Client)',
    client: 'SYN_SENT',
    server: 'SYN_RCVD',
    packet: 'SYN, ACK | seq = 5000 | ack = 1001',
    detail: 'Server acknowledges client ISN (ack = 1000 + 1) and sends its own ISN = 5000.'
  },
  {
    title: '3. ACK (Client -> Server)',
    client: 'ESTABLISHED',
    server: 'ESTABLISHED',
    packet: 'ACK | seq = 1001 | ack = 5001',
    detail: 'Client acknowledges server ISN (ack = 5000 + 1). Both sides are ESTABLISHED; HTTP/TLS data can flow!'
  }
];

/** Interactive TCP 3-way handshake step-through with sequence/ACK numbers and state machine. */
export function mount(body) {
  let step = 0;

  const btns = STEPS.map((s, i) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { step = i; refresh(); } }, `Step ${i}`)
  );

  const statesEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace)' });
  const pktEl = h('p', { style: 'margin:0 0 4px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const detailEl = h('p', { style: 'margin:0', 'aria-live': 'polite' });

  function refresh() {
    const s = STEPS[step];
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === step)));
    statesEl.textContent = `${s.title}  |  Client: ${s.client}  |  Server: ${s.server}`;
    pktEl.textContent = `Packet: ${s.packet}`;
    detailEl.textContent = s.detail;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Handshake step' }, ...btns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      statesEl, pktEl, detailEl
    )
  );
  refresh();
  return null;
}
