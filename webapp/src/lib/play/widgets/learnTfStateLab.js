import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive Terraform state locking and drift detection explorer. */
export function mount(body) {
  const state = { remoteLock: true, outOfBand: false };

  const btnRemote = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.remoteLock = true; render(); } }, 'Remote Backend + Lock');
  const btnLocal = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.remoteLock = false; render(); } }, 'Local State (No Lock)');
  const btnClean = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.outOfBand = false; render(); } }, 'IaC Only');
  const btnDrift = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.outOfBand = true; render(); } }, 'Manual Console Edit');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Backend'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'State backend' }, btnRemote, btnLocal)),
    h('div', { class: 'lec-field' }, h('span', {}, 'Cloud State'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Cloud state' }, btnClean, btnDrift))
  );

  const svg = s('svg', { viewBox: '0 0 520 145', class: 'mlfit__svg', role: 'img' });
  const cells = ['Concurrent Apply', 'State Drift', 'Plan Outcome', 'Safety'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    btnRemote.setAttribute('aria-pressed', String(state.remoteLock));
    btnLocal.setAttribute('aria-pressed', String(!state.remoteLock));
    btnClean.setAttribute('aria-pressed', String(!state.outOfBand));
    btnDrift.setAttribute('aria-pressed', String(state.outOfBand));

    cells[0].value.textContent = state.remoteLock ? 'Serialized (Safe)' : 'Race / Corrupt Risk';
    cells[1].value.textContent = state.outOfBand ? 'Detected (~ update)' : '0 resources';
    cells[2].value.textContent = state.outOfBand ? 'Reverts manual edit' : 'No changes';
    cells[3].value.textContent = state.remoteLock && !state.outOfBand ? 'Production Safe' : 'Action Needed';
    status.textContent = state.remoteLock
      ? (state.outOfBand ? 'terraform plan refreshes live cloud state, detects manual drift, and plans a revert.' : 'Remote backend lease lock prevents two CI runners from corrupting state simultaneously.')
      : 'Local terraform.tfstate cannot lock across teammates and risks duplicate or orphaned cloud resources.';

    svg.replaceChildren(
      s('rect', { x: 24, y: 36, width: 135, height: 50, rx: 6, fill: '#3b82f6', 'fill-opacity': '0.2', stroke: '#3b82f6' }),
      s('text', { x: 91, y: 66, 'text-anchor': 'middle', 'font-size': '12', fill: 'currentColor' }, 'main.tf (Desired)'),
      s('rect', { x: 192, y: 36, width: 135, height: 50, rx: 6, fill: state.remoteLock ? '#10b981' : '#ef4444', 'fill-opacity': '0.2', stroke: state.remoteLock ? '#10b981' : '#ef4444' }),
      s('text', { x: 259, y: 66, 'text-anchor': 'middle', 'font-size': '12', fill: 'currentColor' }, state.remoteLock ? 'Remote State + Lock' : 'Local State (Unlocked)'),
      s('rect', { x: 360, y: 36, width: 135, height: 50, rx: 6, fill: state.outOfBand ? '#f59e0b' : '#10b981', 'fill-opacity': '0.2', stroke: state.outOfBand ? '#f59e0b' : '#10b981' }),
      s('text', { x: 427, y: 66, 'text-anchor': 'middle', 'font-size': '12', fill: 'currentColor' }, state.outOfBand ? 'Cloud (Drifted!)' : 'Cloud (In Sync)')
    );
  }

  render();
}
