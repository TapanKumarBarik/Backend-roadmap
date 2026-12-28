import { h } from '../dom.js';

export const SHEET = 'ml';

/** Interactive Static Secret vs Managed Identity vs Workload Identity Federation comparator. */
export function mount(body) {
  const state = { auth: 'wif' };

  const btnSecret = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.auth = 'secret'; render(); } }, 'Static Client Secret');
  const btnMi = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.auth = 'mi'; render(); } }, 'Azure Managed Identity');
  const btnWif = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.auth = 'wif'; render(); } }, 'Workload Identity (OIDC)');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Auth Pattern'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Workload authentication pattern' }, btnSecret, btnMi, btnWif))
  );

  const cells = ['Stored Secrets', 'Token Lifetime', 'Rotation Burden', 'Leak Blast Radius'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, grid, status);

  function render() {
    btnSecret.setAttribute('aria-pressed', String(state.auth === 'secret'));
    btnMi.setAttribute('aria-pressed', String(state.auth === 'mi'));
    btnWif.setAttribute('aria-pressed', String(state.auth === 'wif'));

    if (state.auth === 'secret') {
      cells[0].value.textContent = '1+ long-lived';
      cells[1].value.textContent = '90–365 days';
      cells[2].value.textContent = 'Manual / Outage-Prone';
      cells[3].value.textContent = 'High (Usable Anywhere)';
      status.textContent = 'Static secrets risk accidental git/log leaks and scheduled-expiry outages.';
    } else if (state.auth === 'mi') {
      cells[0].value.textContent = '0 (Platform IMDS)';
      cells[1].value.textContent = '24h auto-rotated';
      cells[2].value.textContent = 'Zero';
      cells[3].value.textContent = 'Low (Azure-bound)';
      status.textContent = 'Managed Identity eliminates stored credentials for workloads running natively on Azure.';
    } else {
      cells[0].value.textContent = '0 (Federated OIDC)';
      cells[1].value.textContent = '5–60 min short-lived';
      cells[2].value.textContent = 'Zero';
      cells[3].value.textContent = 'Minimal (Subject-Scoped)';
      status.textContent = 'Workload Identity Federation exchanges signed Kubernetes/GitHub OIDC tokens for short-lived cloud tokens with zero stored secrets.';
    }
  }

  render();
}
