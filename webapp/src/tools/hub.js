// Interactive search, category tab filtering, and lab icons for /tools/ hub.
import './shell.js';

const LAB_ICONS = {
  'load-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  'subnet-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="5" rx="1"/><rect x="2" y="16" width="6" height="5" rx="1"/><rect x="16" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M5 16v-4h14v4"/></svg>',
  'tcp-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l4-8 4 5 4-9 6 12"/></svg>',
  'hash-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="4" r="2" fill="currentColor"/><circle cx="19" cy="15" r="2" fill="currentColor"/><circle cx="5" cy="15" r="2" fill="currentColor"/></svg>',
  'rate-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14l4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>',
  'bloom-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14M15 5v14M3 12h18"/></svg>',
  'lld-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="7" height="6" rx="1"/><rect x="14" y="4" width="7" height="6" rx="1"/><rect x="8" y="14" width="8" height="6" rx="1"/><path d="M6.5 10v2h11v-2M12 12v2"/></svg>',
  'raft-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="6" r="3"/><circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="M10.5 8.5 6.5 15.5M13.5 8.5l4 7M8 18h8"/></svg>',
  'vc-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="11" cy="17" r="2" fill="currentColor"/></svg>',
  'sqlopt-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"/></svg>',
  'stream-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h12l4 6-4 6H4z"/><path d="M9 10l2 2-2 2"/></svg>',
  'est-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/></svg>',
  'auth-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  'k8s-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l8.5 5v10L12 22l-8.5-5V7z"/><circle cx="12" cy="12" r="3"/></svg>',
  'dbi-h': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10V7a5 5 0 0 1 10 0v3"/><rect x="4" y="10" width="16" height="11" rx="2"/><circle cx="12" cy="15.5" r="1.5" fill="currentColor"/></svg>'
};

const DEFAULT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 10l3 2.5L7 15M13 15h4"/></svg>';

const searchInput = document.getElementById('hub-search');
const clearBtn = document.getElementById('hub-search-clear');
const tabs = Array.from(document.querySelectorAll('.tool-hub-tab'));
const cards = Array.from(document.querySelectorAll('.tool-hub .tool-card'));
const groups = Array.from(document.querySelectorAll('.lab-group'));
const countEl = document.getElementById('hub-count');
const emptyEl = document.getElementById('hub-empty');
const resetEmptyBtn = document.getElementById('hub-reset-empty');

for (const card of cards) {
  const tag = card.querySelector('.tool-hub__tag');
  if (tag && !card.querySelector('.tool-hub__head')) {
    const head = document.createElement('div');
    head.className = 'tool-hub__head';
    const iconBox = document.createElement('span');
    iconBox.className = 'tool-hub__icon';
    iconBox.setAttribute('aria-hidden', 'true');
    const key = card.getAttribute('aria-labelledby') || '';
    iconBox.innerHTML = LAB_ICONS[key] || DEFAULT_ICON;
    tag.before(head);
    head.append(iconBox, tag);
  }
}

for (const t of tabs) {
  const cat = t.dataset.cat;
  if (cat && cat !== 'all') t.insertAdjacentHTML('beforeend', ` <span class="tool-hub-tab__n">${cards.filter((c) => c.dataset.cat === cat).length}</span>`);
}

let activeCat = 'all';

function applyFilter() {
  const q = (searchInput?.value || '').trim().toLowerCase();
  if (clearBtn) clearBtn.hidden = !q;

  let shown = 0;
  for (const card of cards) {
    const cat = card.dataset.cat || '';
    const text = card.textContent.toLowerCase();
    const matchCat = activeCat === 'all' || cat === activeCat;
    const matchQuery = !q || text.includes(q);
    const visible = matchCat && matchQuery;
    card.hidden = !visible;
    if (visible) shown++;
  }

  for (const g of groups) {
    const here = Array.from(g.querySelectorAll('.tool-card'));
    const n = here.filter((c) => !c.hidden).length;
    g.hidden = n === 0;
    const label = g.querySelector('.lab-group__n');
    if (label) label.textContent = n === here.length ? `${n} labs` : `${n} of ${here.length}`;
  }

  if (countEl) countEl.textContent = `Showing ${shown} of ${cards.length} labs`;
  if (emptyEl) emptyEl.hidden = shown > 0;
}

for (const tab of tabs) {
  tab.addEventListener('click', () => {
    activeCat = tab.dataset.cat || 'all';
    for (const t of tabs) {
      const on = t === tab;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    applyFilter();
  });
}

searchInput?.addEventListener('input', applyFilter);

clearBtn?.addEventListener('click', () => {
  if (searchInput) searchInput.value = '';
  applyFilter();
  searchInput?.focus();
});

resetEmptyBtn?.addEventListener('click', () => {
  activeCat = 'all';
  if (searchInput) searchInput.value = '';
  for (const t of tabs) {
    const on = t.dataset.cat === 'all';
    t.classList.toggle('is-active', on);
    t.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  applyFilter();
});

document.addEventListener('keydown', (e) => {
  if (e.key === '/' && document.activeElement !== searchInput && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    searchInput?.focus();
  }
});

applyFilter();
