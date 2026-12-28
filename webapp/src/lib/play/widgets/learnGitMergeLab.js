import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive Git Merge (--no-ff) vs Rebase vs Squash commit-graph explorer. */
export function mount(body) {
  const state = { strategy: 'merge' };

  const btnMerge = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.strategy = 'merge'; render(); } }, 'Merge (--no-ff)');
  const btnRebase = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.strategy = 'rebase'; render(); } }, 'Rebase + FF');
  const btnSquash = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.strategy = 'squash'; render(); } }, 'Squash Merge');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Strategy'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Git integration strategy' }, btnMerge, btnRebase, btnSquash))
  );

  const svg = s('svg', { viewBox: '0 0 520 155', class: 'mlfit__svg', role: 'img' });
  const cells = ['History Shape', 'Feature SHAs', 'New Commits on main', 'Safe on Shared Branch?'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    btnMerge.setAttribute('aria-pressed', String(state.strategy === 'merge'));
    btnRebase.setAttribute('aria-pressed', String(state.strategy === 'rebase'));
    btnSquash.setAttribute('aria-pressed', String(state.strategy === 'squash'));

    if (state.strategy === 'merge') {
      cells[0].value.textContent = '2-Parent Graph';
      cells[1].value.textContent = 'Preserved';
      cells[2].value.textContent = '1 merge + 2';
      cells[3].value.textContent = 'Yes (Never rewrites)';
      status.textContent = 'Merge (--no-ff) preserves exact commit SHAs and branch topology, safe for shared branches.';
      svg.replaceChildren(
        s('line', { x1: 60, y1: 50, x2: 420, y2: 50, stroke: '#3b82f6', 'stroke-width': '3' }),
        s('path', { d: 'M 140 50 L 200 105 L 300 105 L 380 50', fill: 'none', stroke: '#f59e0b', 'stroke-width': '3' }),
        ...[60, 140, 380].map((x) => s('circle', { cx: x, cy: 50, r: 9, fill: '#3b82f6' })),
        ...[200, 300].map((x) => s('circle', { cx: x, cy: 105, r: 9, fill: '#f59e0b' }))
      );
    } else if (state.strategy === 'rebase') {
      cells[0].value.textContent = 'Linear';
      cells[1].value.textContent = 'Rewritten (new SHAs)';
      cells[2].value.textContent = '2 replayed';
      cells[3].value.textContent = 'No (Avoid on shared)';
      status.textContent = 'Rebase replays feature commits atop main for a clean linear bisect history, but rewrites SHAs.';
      svg.replaceChildren(
        s('line', { x1: 60, y1: 75, x2: 440, y2: 75, stroke: '#3b82f6', 'stroke-width': '3' }),
        ...[60, 150, 240].map((x) => s('circle', { cx: x, cy: 75, r: 9, fill: '#3b82f6' })),
        ...[330, 420].map((x) => s('circle', { cx: x, cy: 75, r: 9, fill: '#10b981' }))
      );
    } else {
      cells[0].value.textContent = 'Linear (1 Commit)';
      cells[1].value.textContent = 'Collapsed';
      cells[2].value.textContent = '1 squashed';
      cells[3].value.textContent = 'Yes (on main)';
      status.textContent = 'Squash collapses all PR commits into one clean commit on main; easy to revert with a single git revert.';
      svg.replaceChildren(
        s('line', { x1: 60, y1: 75, x2: 360, y2: 75, stroke: '#3b82f6', 'stroke-width': '3' }),
        ...[60, 150, 240].map((x) => s('circle', { cx: x, cy: 75, r: 9, fill: '#3b82f6' })),
        s('circle', { cx: 340, cy: 75, r: 11, fill: '#10b981' })
      );
    }
  }

  render();
}
