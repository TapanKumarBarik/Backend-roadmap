// /practice/problem-map/: the list is plain HTML (scripts/lib/problemMap.mjs writes it: tracks, lectures numbered in the order of the program, each opening to its problems), so a
// reader without this script and a search engine see every problem. This hides the rows a reader's choices rule out (and the lectures and tracks left empty), opens the lectures that
// have a match, says how many problems are left, keeps the choices in the address so a filtered view can be shared, and opens the lecture a link points at (#lecture-12).
import './shell.js';
import '../styles/problem-map.css';
import { noFilters, matchesFilters, filtersFromQuery, queryFromFilters, anyFilter } from '../lib/problemMap/filter.js';

const search = document.getElementById('pm-search');
const selects = [...document.querySelectorAll('select[data-filter]')];
const items = [...document.querySelectorAll('.pm-item')].map((el) => ({
  el, slug: el.dataset.slug, topic: el.dataset.topic, status: el.dataset.status, difficulty: el.dataset.difficulty, kind: el.dataset.kind, text: el.textContent.toLowerCase().replace(/\s+/g, ' ')
}));
const lectures = [...document.querySelectorAll('.pm-mod')];
const tracks = [...document.querySelectorAll('.pm-track')];
const count = document.getElementById('pm-count');
const empty = document.getElementById('pm-empty');
const clear = document.querySelector('.pm-clear');
const total = new Set(items.map((r) => r.slug)).size;

let wasActive = false;
const openBefore = new Map(); // what the reader had open before a filter opened the lectures that match

function read() {
  const filters = noFilters();
  if (search) filters.search = search.value;
  for (const s of selects) filters[s.dataset.filter] = s.value;
  return filters;
}

function apply() {
  const filters = read();
  const active = anyFilter(filters);
  const shown = new Set();
  for (const r of items) {
    const keep = matchesFilters(r, filters);
    r.el.hidden = !keep;
    if (keep) shown.add(r.slug);
  }
  if (active && !wasActive) for (const d of lectures) openBefore.set(d, d.open);
  for (const d of lectures) {
    const has = Boolean(d.querySelector('.pm-item:not([hidden])'));
    d.closest('.pm-lecture').hidden = !has;
    if (active) d.open = has;
    else if (wasActive && openBefore.has(d)) d.open = openBefore.get(d);
  }
  for (const t of tracks) t.hidden = !t.querySelector('.pm-lecture:not([hidden])');
  wasActive = active;
  if (count) count.textContent = active ? `Showing ${shown.size.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} problems` : `Showing all ${total.toLocaleString('en-US')} problems`;
  if (empty) empty.hidden = shown.size > 0;
  if (clear) clear.hidden = !active;
  try { history.replaceState(null, '', location.pathname + queryFromFilters(filters) + location.hash); } catch { /* a sandboxed frame: the address stays as it is */ }
}

function openFromHash() {
  const target = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
  if (target && target.matches('.pm-mod')) { target.open = true; target.scrollIntoView({ block: 'start' }); }
}

// The choices in the address first (a shared link), then the page.
const fromAddress = filtersFromQuery(location.search);
if (search) search.value = fromAddress.search;
for (const s of selects) if ([...s.options].some((o) => o.value === fromAddress[s.dataset.filter])) s.value = fromAddress[s.dataset.filter];
if (search) search.addEventListener('input', apply);
for (const s of selects) s.addEventListener('change', apply);
if (clear) clear.addEventListener('click', () => { if (search) search.value = ''; for (const s of selects) s.value = ''; apply(); if (search) search.focus(); });
const visibleLectures = () => lectures.filter((d) => !d.closest('.pm-lecture').hidden);
document.querySelector('.pm-open-all')?.addEventListener('click', () => { for (const d of visibleLectures()) d.open = true; });
document.querySelector('.pm-close-all')?.addEventListener('click', () => { for (const d of visibleLectures()) d.open = false; });
window.addEventListener('hashchange', openFromHash);
apply();
openFromHash();
