import './shell.js';
import { challengeTrail } from './challengeTrail.js';
import { CHALLENGES } from '../config/labChallenges.js';
import '../styles/lab-library.css';
import { LABS, KEYWORDS } from '../config/labCatalog.js';
import { BOOKMARKS, RECENT, labProgress, matchesLab, readList, resumeLab, saveList } from '../lib/netlab/library.js';
import { simulateCacheTraffic } from '../lib/netlab/cachelab.js';
import { preview } from './labPreviews.js';

const $ = (id) => document.getElementById(id);
const demo = document.querySelector('.cache-demo');
const merge = $('merge');
const description = demo.querySelector('.demo-copy p');
const prompt = description.textContent;
function simulate(merged) {
  const result = simulateCacheTraffic({ reqCount: 100, isHotKeyExpired: true, mitigation: merged ? 'mutexLock' : 'none' });
  demo.classList.toggle('merged', merged);
  merge.setAttribute('aria-checked', String(merged));
  $('db-reads').textContent = result.dbQueries === 1 ? '1 DB read' : result.dbQueries + ' DB reads';
  description.textContent = merged
    ? `One request loads the value. The rest share it, saving ${result.reqCount - result.dbQueries} database reads.`
    : prompt;
}
simulate(false);
demo.hidden = false;
merge.addEventListener('click', () => simulate(merge.getAttribute('aria-checked') !== 'true'));

const bookmark = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-5-7 5V4a1 1 0 0 1 1-1Z"/></svg>';
const search = $('hub-search');
const clear = $('hub-search-clear');
const status = $('lab-status');
const savedOnly = $('lab-saved');
savedOnly.insertAdjacentHTML('afterbegin', bookmark);
const tabs = Array.from(document.querySelectorAll('.tool-hub-tab'));
const groups = Array.from(document.querySelectorAll('.lab-group'));
const progress = document.querySelector('.labs-progress');
const resume = $('hub-resume');
const meter = progress.querySelector('progress');
const empty = $('hub-empty');
const warning = document.createElement('span');
warning.setAttribute('role', 'status');
savedOnly.after(warning);
const library = LABS.map(({ id, cat, try: steps }) => {
  const link = document.querySelector(`.tool-hub a[href="/tools/${id}/"]`);
  const card = link.closest('.tool-card');
  const name = card.querySelector('h2').textContent;
  const text = [name, cat, card.querySelector('p').textContent, id, KEYWORDS[id], CHALLENGES[id].title].join(' ').toLowerCase();
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'lab-bookmark';
  save.innerHTML = bookmark;
  const figure = document.createElement('div');
  figure.className = 'lab-figure';
  figure.innerHTML = preview(id);
  figure.append(save);
  card.prepend(figure);
  const footer = document.createElement('div');
  footer.className = 'lab-card-footer';
  const counter = document.createElement('span');
  const action = document.createElement('span');
  link.className = 'lab-open';
  link.replaceChildren(action);
  const challenge = document.createElement('button');
  challenge.type = 'button';
  challenge.className = 'trail-badge';
  challenge.setAttribute('aria-label', 'Challenge · ' + CHALLENGES[id].title);
  challenge.addEventListener('click', () => location.assign('/tools/' + id + '/?challenge=1'));
  footer.append(counter, challenge, link);
  card.append(footer);
  const item = { card, name, text, save, counter, action, link, id, category: cat, total: steps.length, completed: 0, saved: false };
  save.addEventListener('click', () => {
    item.saved = !item.saved;
    if (!saveList(BOOKMARKS, library.filter((x) => x.saved).map((x) => x.id))) {
      warning.textContent = 'Storage unavailable. Saved labs will reset when you leave.';
    }
    paintItem(item);
    filter();
    if (card.hidden) savedOnly.focus();
  });
  return item;
});

const refreshTrail = challengeTrail(library);
let category = 'all';
function paintItem(item) {
  const { saved, name, total, completed, counter, save, action, link } = item;
  link.href = '/tools/' + item.id + '/' + (completed ? '?experiment=resume' : '');
  save.setAttribute('aria-pressed', String(saved));
  save.title = (saved ? 'Unsave ' : 'Save ') + name;
  save.setAttribute('aria-label', save.title);
  const finished = completed === total;
  counter.textContent = finished ? '✓ Completed' : completed ? `${completed} of ${total} done` : `${total} experiments`;
  counter.classList.toggle('complete', finished);
  action.textContent = finished ? 'Review' : completed ? 'Continue' : 'Open lab';
  link.setAttribute('aria-label', action.textContent + ' · ' + name);
}

function loadProgress() {
  refreshTrail();
  const saved = readList(BOOKMARKS);
  let count = 0;
  let total = 0;
  for (const item of library) {
    item.saved = saved.includes(item.id);
    item.completed = labProgress(item.id, item.total).size;
    count += item.completed;
    total += item.total;
    paintItem(item);
  }
  meter.max = total;
  meter.value = count;
  $('labs-progress-label').textContent = `${count} / ${total} experiments`;
  $('labs-total').textContent = `${library.length} labs`;
  progress.hidden = false;
  const next = resumeLab(library, readList(RECENT)[0]);
  resume.hidden = !next;
  if (next) {
    const link = document.createElement('a');
    link.href = next.link.href;
    link.textContent = next.name + ' →';
    resume.replaceChildren('Continue learning', link, next.counter.textContent);
  }
}

function filter() {
  const query = search.value.trim();
  const saved = savedOnly.getAttribute('aria-pressed') === 'true';
  clear.hidden = !search.value;
  savedOnly.querySelector('span').textContent = library.filter((l) => l.saved).length;
  const matches = library.filter((item) => matchesLab(item, { query, savedOnly: saved, status: status.value }));
  for (const item of library) {
    item.card.hidden = !matches.includes(item) || (category !== 'all' && item.category !== category);
  }
  const visible = library.filter((l) => !l.card.hidden).length;
  for (const tab of tabs) {
    const cat = tab.dataset.cat;
    tab.setAttribute('aria-pressed', String(category === cat));
    tab.classList.toggle('is-active', category === cat);
    tab.querySelector('span').textContent = matches.filter((item) => cat === 'all' || item.category === cat).length;
  }
  for (const group of groups) {
    const count = group.querySelectorAll('.tool-card:not([hidden])').length;
    group.hidden = count === 0;
    group.querySelector('.lab-group__n').textContent = count === 1 ? '1 lab' : `${count} labs`;
  }
  empty.hidden = visible > 0;
  empty.querySelector('p').textContent = saved && !library.some((item) => item.saved)
    ? 'No saved labs yet. Use the bookmark on a lab to keep it here.' : 'No labs match these filters.';
  $('hub-count').textContent = `Showing ${visible} of ${library.length} labs`;
}

function change() {
  filter();
  const url = new URL(location.href);
  for (const [key, value] of Object.entries({
    topic: category === 'all' ? '' : category,
    q: search.value.trim(),
    progress: status.value === 'all' ? '' : status.value,
    saved: savedOnly.getAttribute('aria-pressed') === 'true' ? '1' : ''
  })) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  history.replaceState(history.state, '', url);
}

function restore() {
  const params = new URLSearchParams(location.search);
  category = tabs.find((t) => t.dataset.cat === params.get('topic'))?.dataset.cat || 'all';
  status.value = params.get('progress') || 'all';
  if (!status.value) status.value = 'all';
  savedOnly.setAttribute('aria-pressed', String(params.get('saved') === '1'));
  search.value = params.get('q') || '';
  loadProgress();
  filter();
}

for (const tab of tabs) {
  tab.append(document.createElement('span'));
  tab.addEventListener('click', () => { category = tab.dataset.cat; change(); });
}
search.addEventListener('input', change);
status.addEventListener('change', change);
savedOnly.addEventListener('click', () => {
  savedOnly.setAttribute('aria-pressed', String(savedOnly.getAttribute('aria-pressed') !== 'true'));
  change();
});
function clearSearch() {
  search.value = '';
  change();
  search.focus();
}
clear.addEventListener('click', clearSearch);
$('hub-reset-empty').addEventListener('click', () => {
  category = 'all';
  status.value = 'all';
  savedOnly.setAttribute('aria-pressed', 'false');
  clearSearch();
});
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.target.closest('input, textarea, select, [contenteditable]') && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    search.focus();
  }
});
window.addEventListener('pageshow', restore);
window.addEventListener('popstate', restore);
window.addEventListener('storage', () => { loadProgress(); filter(); });
restore();
