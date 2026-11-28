// Interactive search and category tab filtering for /tools/ hub.
import './shell.js';

const searchInput = document.getElementById('hub-search');
const clearBtn = document.getElementById('hub-search-clear');
const tabs = Array.from(document.querySelectorAll('.tool-hub-tab'));
const cards = Array.from(document.querySelectorAll('.tool-hub .tool-card'));
const countEl = document.getElementById('hub-count');
const emptyEl = document.getElementById('hub-empty');
const resetEmptyBtn = document.getElementById('hub-reset-empty');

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
