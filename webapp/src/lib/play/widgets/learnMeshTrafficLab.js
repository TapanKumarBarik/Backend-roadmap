import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive Service Mesh retry storm & mTLS call-chain amplification explorer. */
export function mount(body) {
  const state = { hops: 3, retries: 2 };

  const hVal = h('b');
  const rVal = h('b');
  const hInput = h('input', { type: 'range', min: 1, max: 5, step: 1, value: '3', 'aria-label': 'Service call depth hops', onInput: () => { state.hops = +hInput.value; render(); } });
  const rInput = h('input', { type: 'range', min: 0, max: 4, step: 1, value: '2', 'aria-label': 'Retries per hop', onInput: () => { state.retries = +rInput.value; render(); } });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Call Depth ', hVal), hInput)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Retries / Hop ', rVal), rInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 145', class: 'mlfit__svg', role: 'img' });
  const cells = ['Depth (Hops)', 'Retries / Hop', 'Leaf Amplification', 'Retry Storm Risk'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    hVal.textContent = `${state.hops} hops`;
    rVal.textContent = `${state.retries} retries`;

    const amp = (1 + state.retries) ** state.hops;
    const risk = amp >= 27 ? 'Severe Storm' : amp >= 9 ? 'Elevated' : 'Bounded';

    cells[0].value.textContent = String(state.hops);
    cells[1].value.textContent = String(state.retries);
    cells[2].value.textContent = `${amp}×`;
    cells[3].value.textContent = risk;
    status.textContent = `1 edge failure across ${state.hops} hops with ${state.retries} retries per hop amplifies to (1+${state.retries})^${state.hops} = ${amp}× downstream requests.`;

    const wA = Math.min(330, (amp / 125) * 330);
    svg.replaceChildren(
      s('text', { x: 18, y: 55, 'font-size': '12', fill: 'currentColor' }, 'Leaf Traffic'),
      s('rect', { x: 110, y: 39, width: Math.max(8, wA), height: 24, rx: 4, fill: amp >= 27 ? '#ef4444' : amp >= 9 ? '#f59e0b' : '#10b981' }),
      s('text', { x: 118 + Math.max(8, wA), y: 55, 'font-size': '12', 'font-weight': '600', fill: 'currentColor' }, `${amp}× requests`)
    );
  }

  render();
}
