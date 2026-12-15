// /glossary/: the list is plain HTML written at build time (scripts/lib/glossaryPage.mjs); this only filters it: by the words typed and by a group. Without scripts every term is shown.
import './shell.js';
import '../styles/glossary.css';

const input = document.getElementById('gl-q');
const list = document.getElementById('gl-list');
if (input && list) {
  const terms = [...list.querySelectorAll('.gl-term')];
  const letters = [...list.querySelectorAll('.gl-letter')];
  const buttons = [...document.querySelectorAll('.gl-groups [data-group]')];
  const strip = [...document.querySelectorAll('.gl-az a')];
  const count = document.getElementById('gl-count');
  const empty = document.getElementById('gl-empty');
  let group = 'all';

  const apply = () => {
    const words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const term of terms) {
      const text = term.dataset.search || '';
      const match = (group === 'all' || term.dataset.group === group) && words.every((w) => text.includes(w));
      term.hidden = !match;
      if (match) shown++;
    }
    for (const letter of letters) letter.hidden = !letter.querySelector('.gl-term:not([hidden])');
    for (const link of strip) { const section = document.getElementById(link.getAttribute('href').slice(1)); link.hidden = !section || section.hidden; }
    count.textContent = shown === terms.length ? `${terms.length} terms` : `${shown} of ${terms.length} terms`;
    empty.hidden = shown !== 0;
  };

  input.addEventListener('input', apply);
  for (const button of buttons) {
    button.addEventListener('click', () => {
      group = button.dataset.group;
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      apply();
    });
  }
  // an address such as /glossary/#t-recall must show its term even if a filter was left on
  window.addEventListener('hashchange', () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target && target.hidden) { input.value = ''; group = 'all'; buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.group === 'all'))); apply(); }
  });
}
