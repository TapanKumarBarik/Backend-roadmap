import { h } from '../dom.js';

export const SHEET = 'ml';

/** Interactive Kubernetes Pod Security & Admission Policy-as-Code checker. */
export function mount(body) {
  const state = { nonRoot: true, readOnlyFs: true, dropCaps: true, noPrivEsc: true };

  const mkToggle = (label, key) => h('button', {
    class: 'ui-btn ui-btn--sm',
    type: 'button',
    onClick: () => { state[key] = !state[key]; render(); }
  }, label);

  const bRoot = mkToggle('runAsNonRoot', 'nonRoot');
  const bFs = mkToggle('readOnlyRootFilesystem', 'readOnlyFs');
  const bCaps = mkToggle('drop ALL caps', 'dropCaps');
  const bEsc = mkToggle('allowPrivilegeEscalation=false', 'noPrivEsc');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'SecurityContext Controls'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Pod security controls' }, bRoot, bFs, bCaps, bEsc))
  );

  const cells = ['Passed Controls', 'Restricted PSS', 'Container Escape Risk', 'Admission'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, grid, status);

  function render() {
    bRoot.setAttribute('aria-pressed', String(state.nonRoot));
    bFs.setAttribute('aria-pressed', String(state.readOnlyFs));
    bCaps.setAttribute('aria-pressed', String(state.dropCaps));
    bEsc.setAttribute('aria-pressed', String(state.noPrivEsc));

    const passed = [state.nonRoot, state.readOnlyFs, state.dropCaps, state.noPrivEsc].filter(Boolean).length;
    const allowed = state.nonRoot && state.dropCaps && state.noPrivEsc;

    cells[0].value.textContent = `${passed} / 4`;
    cells[1].value.textContent = allowed ? 'Compliant' : 'Violated';
    cells[2].value.textContent = passed === 4 ? 'Minimal' : passed >= 2 ? 'Moderate' : 'Critical';
    cells[3].value.textContent = allowed ? 'ADMIT' : 'DENY (Webhook)';
    status.textContent = allowed
      ? 'Pod satisfies Kubernetes Restricted Pod Security Standard and OPA Gatekeeper admission policies.'
      : 'Admission webhook rejects pod: missing non-root, cap drop, or privilege-escalation guard.';
  }

  render();
}
