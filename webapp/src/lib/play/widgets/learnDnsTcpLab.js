import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive DNS + TCP + TLS handshake RTT & first-byte latency explorer. */
export function mount(body) {
  const state = { mode: 'cold-tls13', rtt: 40 };

  const btnCold12 = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.mode = 'cold-tls12'; render(); } }, 'Cold + TLS 1.2');
  const btnCold13 = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.mode = 'cold-tls13'; render(); } }, 'Cold + TLS 1.3');
  const btnWarm = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.mode = 'warm'; render(); } }, 'Warm Keep-Alive');

  const rVal = h('b');
  const rInput = h('input', { type: 'range', min: 10, max: 120, step: 10, value: '40', 'aria-label': 'Network RTT in ms', onInput: () => { state.rtt = +rInput.value; render(); } });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Connection'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Connection state' }, btnCold12, btnCold13, btnWarm)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Base RTT ', rVal), rInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 155', class: 'mlfit__svg', role: 'img' });
  const cells = ['DNS + TCP + TLS', 'HTTP Request', 'Total Network RTTs', 'TTFB (10ms App)'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    btnCold12.setAttribute('aria-pressed', String(state.mode === 'cold-tls12'));
    btnCold13.setAttribute('aria-pressed', String(state.mode === 'cold-tls13'));
    btnWarm.setAttribute('aria-pressed', String(state.mode === 'warm'));
    rVal.textContent = `${state.rtt} ms`;

    const dns = state.mode === 'warm' ? 0 : 1;
    const tcp = state.mode === 'warm' ? 0 : 1;
    const tls = state.mode === 'warm' ? 0 : state.mode === 'cold-tls13' ? 1 : 2;
    const http = 1;
    const totalRtt = dns + tcp + tls + http;
    const ttfb = totalRtt * state.rtt + 10;

    cells[0].value.textContent = `${dns + tcp + tls} RTT`;
    cells[1].value.textContent = '1 RTT';
    cells[2].value.textContent = `${totalRtt} RTTs`;
    cells[3].value.textContent = `${ttfb} ms`;
    status.textContent = `With ${state.rtt} ms RTT and 10 ms app time: TTFB = ${ttfb} ms (${dns} DNS + ${tcp} TCP + ${tls} TLS + 1 HTTP).`;

    const phases = [
      { name: 'DNS', n: dns, color: '#6366f1' },
      { name: 'TCP', n: tcp, color: '#3b82f6' },
      { name: 'TLS', n: tls, color: '#f59e0b' },
      { name: 'HTTP', n: http, color: '#10b981' }
    ].filter((p) => p.n > 0);

    let x = 24;
    const unitW = 88;
    svg.replaceChildren(
      ...phases.map((p) => {
        const w = p.n * unitW - 6;
        const g = s('g', {},
          s('rect', { x, y: 48, width: w, height: 34, rx: 4, fill: p.color }),
          s('text', { x: x + w / 2, y: 70, 'text-anchor': 'middle', 'font-size': '12', 'font-weight': '600', fill: '#fff' }, `${p.name} (${p.n})`)
        );
        x += p.n * unitW;
        return g;
      }),
      s('text', { x: 24, y: 118, 'font-size': '12', fill: 'currentColor' }, `Total setup + request = ${totalRtt} × ${state.rtt}ms + 10ms = ${ttfb}ms`)
    );
  }

  render();
}
