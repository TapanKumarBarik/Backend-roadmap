// Interactive search, category tabs, and section-grid enhancement for /study-packs/.

function initStudyPacksPage() {
  const searchInput = document.getElementById('sp-search');
  const clearBtn = document.getElementById('sp-clear');
  const countEl = document.getElementById('sp-count');
  const emptyEl = document.getElementById('sp-empty');
  const tabs = [...document.querySelectorAll('.sp-tab')];
  const sections = [...document.querySelectorAll('.study-section')];
  const featured = document.getElementById('sp-featured');

  if (!searchInput || sections.length === 0) return;

  // Wrap .study-pack cards inside each .study-section in a responsive 2-col grid
  for (const sec of sections) {
    const cards = [...sec.querySelectorAll(':scope > .study-pack')];
    if (cards.length > 0 && !sec.querySelector(':scope > .study-cards-grid')) {
      const grid = document.createElement('div');
      grid.className = 'study-cards-grid';
      cards[0].before(grid);
      for (const card of cards) grid.append(card);
    }
  }

  let activeCat = 'all';

  function classifySection(sec) {
    const id = sec.getAttribute('aria-labelledby') || '';
    if (id.includes('lld-python')) return 'oop-solid';
    if (id.includes('lld-patterns')) return 'patterns';
    if (id.includes('lld-case-studies')) return 'case-studies';
    if (id.includes('lld-concurrency')) return 'interview';
    return 'azure';
  }

  function applyFilter() {
    const q = searchInput.value.trim().toLowerCase();
    clearBtn.hidden = q.length === 0;

    if (featured) {
      featured.hidden = q.length > 0 || activeCat !== 'all';
    }

    let visibleFiles = 0;
    let totalFiles = 0;

    for (const sec of sections) {
      const secCat = classifySection(sec);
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
