import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive SOLID & Dependency Inversion coupling and testability explorer. */
export function mount(body) {
  const state = { dip: true, providers: 2 };

  const btnTight = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.dip = false; render(); } }, 'Concrete (new Stripe())');
  const btnDip = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.dip = true; render(); } }, 'Interface (DIP + DI)');
  const pVal = h('b');
  const pInput = h('input', { type: 'range', min: 1, max: 5, step: 1, value: '2', 'aria-label': 'Payment providers', onInput: () => { state.providers = +pInput.value; render(); } });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Architecture'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Coupling mode' }, btnTight, btnDip)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Providers ', pVal), pInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 140', class: 'mlfit__svg', role: 'img' });
  const cells = ['Edits to CheckoutService', 'Unit Test Setup', 'OCP Compliance', 'Coupling'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    btnTight.setAttribute('aria-pressed', String(!state.dip));
    btnDip.setAttribute('aria-pressed', String(state.dip));
    pVal.textContent = String(state.providers);

    cells[0].value.textContent = state.dip ? '0 edits (New class)' : `${state.providers} if/else branches`;
    cells[1].value.textContent = state.dip ? 'In-memory Fake (0ms)' : 'Live HTTP / Monkeypatch';
    cells[2].value.textContent = state.dip ? 'Open/Closed' : 'Violated';
    cells[3].value.textContent = state.dip ? 'Abstract (Low)' : 'Concrete (High)';
    status.textContent = state.dip
      ? `CheckoutService depends only on PaymentGateway interface; adding provider #${state.providers} requires zero changes to CheckoutService.`
      : `CheckoutService instantiates concrete SDKs directly; every new provider forces edits inside core business logic.`;

    svg.replaceChildren(
      s('rect', { x: 24, y: 42, width: 145, height: 48, rx: 6, fill: '#3b82f6', 'fill-opacity': '0.2', stroke: '#3b82f6' }),
      s('text', { x: 96, y: 70, 'text-anchor': 'middle', 'font-size': '12', fill: 'currentColor' }, 'CheckoutService'),
      s('rect', { x: 205, y: 42, width: 120, height: 48, rx: 6, fill: state.dip ? '#10b981' : '#ef4444', 'fill-opacity': '0.2', stroke: state.dip ? '#10b981' : '#ef4444' }),
      s('text', { x: 265, y: 70, 'text-anchor': 'middle', 'font-size': '12', fill: 'currentColor' }, state.dip ? '«interface» Gateway' : 'if/else Switch'),
      s('rect', { x: 360, y: 42, width: 135, height: 48, rx: 6, fill: '#f59e0b', 'fill-opacity': '0.2', stroke: '#f59e0b' }),
      s('text', { x: 427, y: 70, 'text-anchor': 'middle', 'font-size': '12', fill: 'currentColor' }, `${state.providers} Provider(s)`)
    );
  }

  render();
}
