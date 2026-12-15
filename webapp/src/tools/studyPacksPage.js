// Interactive search, category tabs, SVG icons, and section-grid enhancement for /study-packs/.

const SECTION_ICONS = {
  'computer-science': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 9h6v6H9zM9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4"/></svg>',
  'oop-solid': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16M6 10h12M8 10v10M16 10v10M12 4l8 6H4l8-6z"/></svg>',
  patterns: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M10.8 7.2 7.2 15.8M13.2 7.2l3.6 8.6M8.5 18h7"/></svg>',
  'case-studies': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 13l3 2.5L8 18M13 18h4"/></svg>',
  interview: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V7a3 3 0 0 1 6 0v4"/></svg>',
  azure: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a5 5 0 0 1-.5-9.97A6 6 0 0 1 20 11a4 4 0 0 1-2.5 8Z"/></svg>'
};

const PDF_ICON = '<svg class="sp-file-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 15h6M9 11h2"/></svg>';
const DL_ICON = '<svg class="sp-dl-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>';

function classifySection(sec) {
  const id = sec.getAttribute('aria-labelledby') || '';
  if (id.includes('computer-science')) return 'computer-science';
  if (id.includes('lld-python')) return 'oop-solid';
  if (id.includes('lld-patterns')) return 'patterns';
  if (id.includes('lld-case-studies')) return 'case-studies';
  if (id.includes('lld-concurrency')) return 'interview';
  return 'azure';
}

function decorateSections(sections) {
  for (const sec of sections) {
    const cat = classifySection(sec);
    sec.dataset.cat = cat;

    const h2 = sec.querySelector(':scope > h2');
    if (h2 && !h2.querySelector('.sp-sec-icon')) {
      const icon = document.createElement('span');
      icon.className = 'sp-sec-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = SECTION_ICONS[cat] || SECTION_ICONS.azure;
      h2.prepend(icon);
    }

    const cards = [...sec.querySelectorAll(':scope > .study-pack')];
    if (cards.length > 0 && !sec.querySelector(':scope > .study-cards-grid')) {
      const grid = document.createElement('div');
      grid.className = 'study-cards-grid';
      cards[0].before(grid);
      for (const card of cards) grid.append(card);
    }

    for (const link of sec.querySelectorAll('.study-files a')) {
      if (!link.querySelector('.sp-file-ico')) {
        link.insertAdjacentHTML('afterbegin', PDF_ICON);
      }
      const li = link.closest('li');
      if (li && !li.querySelector('.sp-dl-ico')) {
        li.insertAdjacentHTML('beforeend', DL_ICON);
      }
    }
  }
}

function initStudyPacksPage() {
  const searchInput = document.getElementById('sp-search');
  const clearBtn = document.getElementById('sp-clear');
  const countEl = document.getElementById('sp-count');
  const emptyEl = document.getElementById('sp-empty');
  const tabs = [...document.querySelectorAll('.sp-tab')];
  const sections = [...document.querySelectorAll('.study-section')];
  const featured = document.getElementById('sp-featured');

  if (!searchInput || sections.length === 0) return;

  decorateSections(sections);

  let activeCat = 'all';

  function applyFilter() {
    const q = searchInput.value.trim().toLowerCase();
    clearBtn.hidden = q.length === 0;

    if (featured) {
      featured.hidden = q.length > 0 || activeCat !== 'all';
    }

    let visibleFiles = 0;
    let totalFiles = 0;

    for (const sec of sections) {
      const secCat = sec.dataset.cat || classifySection(sec);
      const catMatch = activeCat === 'all' || secCat === activeCat;
      let secHasVisible = false;

      const cards = [...sec.querySelectorAll('.study-pack')];
      for (const card of cards) {
        const cardText = (card.querySelector('h3')?.textContent + ' ' + (card.querySelector(':scope > p')?.textContent || '')).toLowerCase();
        const cardMatchesQuery = q.length > 0 && cardText.includes(q);
        const items = [...card.querySelectorAll('.study-files li')];
        let cardVisibleItems = 0;

        for (const li of items) {
          totalFiles += 1;
          const liText = li.textContent.toLowerCase();
          const show = catMatch && (q === '' || cardMatchesQuery || liText.includes(q));
          li.hidden = !show;
          if (show) {
            cardVisibleItems += 1;
            visibleFiles += 1;
          }
        }

        card.hidden = cardVisibleItems === 0;
        if (cardVisibleItems > 0) secHasVisible = true;
      }

      sec.hidden = !secHasVisible;
    }

    if (countEl) {
      countEl.textContent = q || activeCat !== 'all'
        ? `Showing ${visibleFiles} of ${totalFiles} PDFs`
        : `${totalFiles} free PDFs ready to read`;
    }
    if (emptyEl) {
      emptyEl.hidden = visibleFiles > 0;
    }
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      activeCat = tab.dataset.cat || 'all';
      for (const t of tabs) {
        const isCurrent = t === tab;
        t.classList.toggle('is-active', isCurrent);
        t.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
      }
      applyFilter();
    });
  }

  searchInput.addEventListener('input', applyFilter);
  clearBtn?.addEventListener('click', () => {
    searchInput.value = '';
    searchInput.focus();
    applyFilter();
  });

  applyFilter();
}

initStudyPacksPage();
