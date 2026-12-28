import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive Docker layer-cache and multi-stage image size explorer. */
export function mount(body) {
  const state = { order: 'manifest-first', multistage: true };

  const btnNaive = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.order = 'copy-all-first'; render(); } }, 'COPY . . Before Deps');
  const btnSmart = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.order = 'manifest-first'; render(); } }, 'Copy Manifest First');
  const btnSingle = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.multistage = false; render(); } }, 'Single Stage');
  const btnMulti = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.multistage = true; render(); } }, 'Multi-Stage Slim');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Layer Order'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Dockerfile layer order' }, btnNaive, btnSmart)),
    h('div', { class: 'lec-field' }, h('span', {}, 'Build Pattern'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Build pattern' }, btnSingle, btnMulti))
  );

  const svg = s('svg', { viewBox: '0 0 520 165', class: 'mlfit__svg', role: 'img' });
  const cells = ['Image Size', 'Cached on Code Edit', 'Rebuild Time', 'Risk'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    btnNaive.setAttribute('aria-pressed', String(state.order === 'copy-all-first'));
    btnSmart.setAttribute('aria-pressed', String(state.order === 'manifest-first'));
    btnSingle.setAttribute('aria-pressed', String(!state.multistage));
    btnMulti.setAttribute('aria-pressed', String(state.multistage));

    const sizeMb = state.multistage ? 135 : 920;
    const cachedLayers = state.order === 'manifest-first' ? '3 / 4 layers' : '1 / 4 layers';
    const rebuildSec = state.order === 'manifest-first' ? '2s' : '68s';
    const risk = !state.multistage ? 'Ships gcc & build tools' : state.order === 'copy-all-first' ? 'Busts dep cache' : 'Optimal';

    cells[0].value.textContent = `${sizeMb} MB`;
    cells[1].value.textContent = cachedLayers;
    cells[2].value.textContent = rebuildSec;
    cells[3].value.textContent = risk;
    status.textContent = `On a 1-line app.py change: ${cachedLayers} hit cache (${rebuildSec} rebuild), final image = ${sizeMb} MB.`;

    const layers = state.order === 'manifest-first'
      ? [
          { label: 'FROM python:3.12-slim', cached: true },
          { label: 'COPY requirements.txt + pip install', cached: true },
          { label: 'COPY app/ .', cached: false }
        ]
      : [
          { label: 'FROM python:3.12', cached: true },
          { label: 'COPY . .  (invalidated!)', cached: false },
          { label: 'RUN pip install (re-runs!)', cached: false }
        ];

    svg.replaceChildren(
      ...layers.map((ly, i) => s('g', {},
        s('rect', { x: 24, y: 18 + i * 46, width: 472, height: 34, rx: 4, fill: ly.cached ? '#10b981' : '#f59e0b', 'fill-opacity': '0.2', stroke: ly.cached ? '#10b981' : '#f59e0b' }),
        s('text', { x: 38, y: 40 + i * 46, 'font-size': '12', fill: 'currentColor' }, `${ly.label}  —  ${ly.cached ? 'CACHED' : 'REBUILD'}`)
      ))
    );
  }

  render();
}
