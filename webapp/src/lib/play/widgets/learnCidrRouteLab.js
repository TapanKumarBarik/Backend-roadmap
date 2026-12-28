import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive Azure VNet & subnet CIDR usable-IP calculator (accounts for 5 Azure-reserved IPs). */
export function mount(body) {
  const state = { vnetPrefix: 16, subPrefix: 24, cloud: 'azure' };

  const vVal = h('b');
  const sVal = h('b');
  const vInput = h('input', { type: 'range', min: 16, max: 24, step: 2, value: '16', 'aria-label': 'VNet CIDR prefix', onInput: () => { state.vnetPrefix = +vInput.value; if (state.subPrefix < state.vnetPrefix) state.subPrefix = state.vnetPrefix; render(); } });
  const sInput = h('input', { type: 'range', min: 20, max: 29, step: 1, value: '24', 'aria-label': 'Subnet CIDR prefix', onInput: () => { state.subPrefix = Math.max(state.vnetPrefix, +sInput.value); render(); } });

  const btnAz = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.cloud = 'azure'; render(); } }, 'Azure (−5 IPs)');
  const btnStd = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.cloud = 'std'; render(); } }, 'RFC Std (−2 IPs)');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'VNet ', vVal), vInput)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Subnet ', sVal), sInput)),
    h('div', { class: 'lec-field' }, h('span', {}, 'Reserved'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Reserved IP rule' }, btnAz, btnStd))
  );

  const svg = s('svg', { viewBox: '0 0 520 145', class: 'mlfit__svg', role: 'img' });
  const cells = ['Total Subnet IPs', 'Reserved IPs', 'Usable Host IPs', 'Max Subnets in VNet'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    vVal.textContent = `/${state.vnetPrefix}`;
    sVal.textContent = `/${state.subPrefix}`;
    btnAz.setAttribute('aria-pressed', String(state.cloud === 'azure'));
    btnStd.setAttribute('aria-pressed', String(state.cloud === 'std'));

    const total = 2 ** (32 - state.subPrefix);
    const reserved = state.cloud === 'azure' ? 5 : 2;
    const usable = Math.max(0, total - reserved);
    const maxSubs = 2 ** (state.subPrefix - state.vnetPrefix);

    cells[0].value.textContent = total.toLocaleString();
    cells[1].value.textContent = String(reserved);
    cells[2].value.textContent = usable.toLocaleString();
    cells[3].value.textContent = maxSubs.toLocaleString();
    status.textContent = `A /${state.subPrefix} subnet has ${total} addresses (${usable} usable); ${maxSubs.toLocaleString()} fit inside a /${state.vnetPrefix} VNet.`;

    const wRes = Math.max(12, (reserved / total) * 440);
    const wUse = Math.max(8, 440 - wRes);
    svg.replaceChildren(
      s('rect', { x: 36, y: 46, width: wRes, height: 32, rx: 4, fill: '#ef4444' }),
      s('rect', { x: 36 + wRes, y: 46, width: wUse, height: 32, rx: 4, fill: '#10b981' }),
      s('text', { x: 36, y: 108, 'font-size': '12', fill: 'currentColor' }, `Red = ${reserved} reserved · Green = ${usable.toLocaleString()} usable host IPs`)
    );
  }

  render();
}
