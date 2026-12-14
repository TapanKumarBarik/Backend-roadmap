import { h } from '../dom.js';

const KEYS = ['user:10', 'user:21', 'user:32', 'user:43', 'user:54', 'user:65', 'user:76', 'user:87'];

function simpleHash(s) {
  let hVal = 0;
  for (let i = 0; i < s.length; i++) hVal = (hVal * 31 + s.charCodeAt(i)) >>> 0;
  return hVal;
}

/** Interactive Modulo Hashing vs Consistent Hashing Ring key movement comparator. */
export function mount(body) {
  let nodes = 3;
  let algo = 'mod';

  const modBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { algo = 'mod'; refresh(); } }, 'hash(k) % N');
  const ringBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { algo = 'ring'; refresh(); } }, 'Consistent Hashing Ring');
  const addBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { nodes = nodes === 3 ? 4 : 3; refresh(); } });

  const mapEl = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.86em' });
  const movedEl = h('p', { style: 'margin:0 0 4px;font-weight:700' });
  const noteEl = h('p', { style: 'margin:0;font-size:0.92em', 'aria-live': 'polite' });

  function owner(key, n, kind) {
    const hv = simpleHash(key) % 360;
    if (kind === 'mod') return `N${(simpleHash(key) % n) + 1}`;
    const ring = n === 3 ? [90, 210, 330] : [90, 180, 210, 330];
    const idx = ring.findIndex((pos) => hv <= pos);
    const chosen = idx === -1 ? 0 : idx;
    const names = n === 3 ? ['N1', 'N2', 'N3'] : ['N1', 'N4', 'N2', 'N3'];
    return names[chosen];
  }

  function refresh() {
    modBtn.setAttribute('aria-pressed', String(algo === 'mod'));
    ringBtn.setAttribute('aria-pressed', String(algo === 'ring'));
    addBtn.textContent = nodes === 3 ? 'Scale: 3 -> 4 Nodes' : 'Reset: 3 Nodes';
    addBtn.setAttribute('aria-pressed', String(nodes === 4));

    let moved = 0;
    const pairs = KEYS.map((k) => {
      const prev = owner(k, 3, algo);
      const cur = owner(k, nodes, algo);
      if (prev !== cur) moved += 1;
      return `${k}->${cur}${prev !== cur ? '*' : ''}`;
    });

    mapEl.textContent = pairs.join('  |  ');
    const pct = Math.round((moved / KEYS.length) * 100);
    movedEl.textContent = nodes === 3
      ? `3 Nodes active (${KEYS.length} keys placed). Click "Scale: 3 -> 4 Nodes".`
      : `Keys remapped (*): ${moved} / ${KEYS.length} (${pct}%)`;
    noteEl.textContent = nodes === 4 && algo === 'mod'
      ? 'CACHE STAMPEDE: Modulo hashing shuffled most keys across nodes when N changed from 3 to 4!'
      : nodes === 4
        ? 'STABLE: Only keys falling in Node 4\'s arc moved—all other cached keys stayed put.'
        : 'Compare how many keys (*) relocate when adding a 4th shard.';
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Sharding algorithm' }, modBtn, ringBtn),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Cluster size' }, addBtn)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      mapEl, movedEl, noteEl
    )
  );
  refresh();
  return null;
}
