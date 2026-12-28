import { h } from '../dom.js';

export const SHEET = 'ml';

const ROLES = ['Owner (u)', 'Group (g)', 'Other (o)'];
const BITS = [
  { label: 'r (4)', val: 4, ch: 'r' },
  { label: 'w (2)', val: 2, ch: 'w' },
  { label: 'x (1)', val: 1, ch: 'x' }
];

/** Interactive Linux chmod octal, symbolic, and umask permission calculator. */
export function mount(body) {
  const state = { perms: [7, 5, 5], umask: 22 };

  const gridWrap = h('div', { class: 'lec-controls' });
  const umaskBtn22 = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.umask = 22; render(); } }, 'umask 022');
  const umaskBtn27 = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.umask = 27; render(); } }, 'umask 027');
  const umaskWrap = h('div', { class: 'lec-field' },
    h('span', {}, 'New File Default'),
    h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'umask preset' }, umaskBtn22, umaskBtn27)
  );

  const cells = ['Octal Mode', 'Symbolic (ls -l)', 'New File (666 − umask)', 'New Dir (777 − umask)'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const metrics = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(gridWrap, umaskWrap, metrics, status);

  function toggleBit(roleIdx, bitVal) {
    state.perms[roleIdx] ^= bitVal;
    render();
  }

  function render() {
    umaskBtn22.setAttribute('aria-pressed', String(state.umask === 22));
    umaskBtn27.setAttribute('aria-pressed', String(state.umask === 27));

    gridWrap.replaceChildren(
      ...ROLES.map((role, rIdx) => h('div', { class: 'lec-field' },
        h('span', {}, role),
        h('div', { class: 'lec-seg', role: 'group', 'aria-label': role },
          ...BITS.map((b) => {
            const on = (state.perms[rIdx] & b.val) !== 0;
            return h('button', {
              class: 'ui-btn ui-btn--sm',
              type: 'button',
              'aria-pressed': String(on),
              onClick: () => toggleBit(rIdx, b.val)
            }, b.label);
          })
        )
      ))
    );

    const octal = `0${state.perms.join('')}`;
    const sym = '-' + state.perms.map((p) => BITS.map((b) => ((p & b.val) ? b.ch : '-')).join('')).join('');
    const newFile = state.umask === 22 ? '0644 (-rw-r--r--)' : '0640 (-rw-r-----)';
    const newDir = state.umask === 22 ? '0755 (drwxr-xr-x)' : '0750 (drwxr-x---)';

    cells[0].value.textContent = octal;
    cells[1].value.textContent = sym;
    cells[2].value.textContent = newFile;
    cells[3].value.textContent = newDir;
    status.textContent = `chmod ${state.perms.join('')} file -> ${sym}. Directories need x to traverse (cd).`;
  }

  render();
}
