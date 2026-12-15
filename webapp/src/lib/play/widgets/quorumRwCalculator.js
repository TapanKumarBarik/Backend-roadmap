import { h } from '../dom.js';

const PRESETS = [
  { id: 'strict', label: 'N=3, W=2, R=2 (Strong)', n: 3, w: 2, r: 2 },
  { id: 'fast-read', label: 'N=3, W=3, R=1 (Fast Read)', n: 3, w: 3, r: 1 },
  { id: 'fast-write', label: 'N=3, W=1, R=3 (Fast Write)', n: 3, w: 1, r: 3 },
  { id: 'eventual', label: 'N=3, W=1, R=1 (Eventual)', n: 3, w: 1, r: 1 }
];

/** Interactive Dynamo-style N/W/R Quorum overlap & fault tolerance explorer. */
export function mount(body) {
  let active = 'strict';

  const btns = PRESETS.map((p) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { active = p.id; refresh(); } }, p.label)
  );

  const overlapEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const faultEl = h('p', { style: 'margin:0;opacity:0.9;font-size:0.92em', 'aria-live': 'polite' });

  function refresh() {
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(PRESETS[i].id === active)));
    const p = PRESETS.find((x) => x.id === active) || PRESETS[0];
    const strong = p.w + p.r > p.n;
    const writeTol = p.n - p.w;
    const readTol = p.n - p.r;

    overlapEl.textContent = `W + R = ${p.w} + ${p.r} = ${p.w + p.r} ${strong ? '>' : '<='} N (${p.n}) -> ${strong ? 'STRONG OVERLAP (sees latest write)' : 'NO GUARANTEED OVERLAP (stale reads possible)'}`;
    faultEl.textContent = `Write availability: tolerates ${writeTol} node down | Read availability: tolerates ${readTol} node down.`;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Quorum configuration' }, ...btns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      overlapEl, faultEl
    )
  );
  refresh();
  return null;
}
