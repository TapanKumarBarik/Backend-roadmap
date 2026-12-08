// /practice/problem-map/: the page is plain HTML (scripts/lib/problemMap.mjs writes it: a block for every lecture of the program, in order, and below them each lecture's own view with
// its questions), so a reader without this script and a search engine see every problem. Which view shows is the address and CSS alone (#lecture-12 is lecture 12's view); this script
// hides the blocks and rows a reader's filters rule out and says how many problems are left, keeps the filters in the address so a filtered view can be shared, and looks after where
// the reader is: back on the blocks the page is where it was and the block just opened has focus, on a lecture's view its heading has focus and the tab says which lecture it is.
import './shell.js';
import '../styles/problem-map.css';
import { noFilters, matchesFilters, filtersFromQuery, queryFromFilters, anyFilter } from '../lib/problemMap/filter.js';

const search = document.getElementById('pm-search');
const selects = [...document.querySelectorAll('select[data-filter]')];
const items = [...document.querySelectorAll('.pm-item')].map((el) => ({
  el, slug: el.dataset.slug, topic: el.dataset.topic, status: el.dataset.status, difficulty: el.dataset.difficulty, kind: el.dataset.kind, text: el.textContent.toLowerCase().replace(/\s+/g, ' ')
}));
const cards = new Map([...document.querySelectorAll('.pm-card')].map((a) => [a.dataset.lecture, { link: a, cell: a.closest('.pm-cell'), meta: a.querySelector('.pm-cmeta'), was: a.querySelector('.pm-cmeta').textContent }]));
const details = new Map([...document.querySelectorAll('.pm-detail')].map((d) => [d.dataset.lecture, d]));
const tracks = [...document.querySelectorAll('.pm-track')];
const count = document.getElementById('pm-count');
const empty = document.getElementById('pm-empty');
const clear = document.querySelector('.pm-clear');
const total = new Set(items.map((r) => r.slug)).size;
const pageTitle = document.title;
const n = (value) => value.toLocaleString('en-US');

function read() {
  const filters = noFilters();
  if (search) filters.search = search.value;
  for (const s of selects) filters[s.dataset.filter] = s.value;
  return filters;
}

function clearFilters() {
  if (search) search.value = '';
  for (const s of selects) s.value = '';
  apply();
}

// each lecture's view says when the filters are hiding some of its questions, and lets the reader show them all
const notes = new Map();
for (const [id, d] of details) {
  const note = d.querySelector('.pm-filter-note');
  if (!note) continue;
  const text = document.createElement('span');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tool-btn';
  button.textContent = 'Show all of them';
  button.addEventListener('click', clearFilters);
  note.append(text, ' ', button);
  notes.set(id, { note, text });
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
  for (const [id, d] of details) {
    const rows = d.querySelectorAll('.pm-item').length;
    const left = d.querySelectorAll('.pm-item:not([hidden])').length;
    const card = cards.get(id);
    if (card) {
      card.cell.hidden = active && left === 0;
      card.meta.textContent = active && rows ? `${left} of ${rows} match` : card.was;
    }
    const said = notes.get(id);
    if (said) {
      said.note.hidden = !(active && rows);
      said.text.textContent = `The filters are on: ${n(left)} of this lecture's ${n(rows)} questions match.`;
    }
  }
  for (const t of tracks) t.hidden = !t.querySelector('.pm-cell:not([hidden])');
  if (count) count.textContent = active ? `Showing ${n(shown.size)} of ${n(total)} problems` : `Showing all ${n(total)} problems`;
  if (empty) empty.hidden = shown.size > 0;
  if (clear) clear.hidden = !active;
  try { history.replaceState(null, '', location.pathname + queryFromFilters(filters) + location.hash); } catch { /* a sandboxed frame: the address stays as it is */ }
}

// where the reader is: the lecture the address names, or the blocks
let blocksScroll = null; // how far down the blocks the reader was when they opened one
let opened = null; // the block they opened
const lectureOf = () => {
  const id = location.hash.length > 1 ? decodeURIComponent(location.hash.slice(1)) : '';
  const el = id ? document.getElementById(id) : null;
  return el && el.matches('.pm-detail') ? el : null;
};

function showView() {
  const d = lectureOf();
  if (d) {
    const heading = d.querySelector('h2');
    document.title = `${heading.textContent} · ${pageTitle}`;
    heading.focus({ preventScroll: true });
    return;
  }
  document.title = pageTitle;
  if (blocksScroll !== null) {
    window.scrollTo(0, blocksScroll);
    if (opened) opened.focus({ preventScroll: true });
    blocksScroll = null;
    opened = null;
  }
}

// The choices in the address first (a shared link), then the page.
const fromAddress = filtersFromQuery(location.search);
if (search) search.value = fromAddress.search;
for (const s of selects) if ([...s.options].some((o) => o.value === fromAddress[s.dataset.filter])) s.value = fromAddress[s.dataset.filter];
if (search) search.addEventListener('input', apply);
for (const s of selects) s.addEventListener('change', apply);
if (clear) clear.addEventListener('click', () => { clearFilters(); if (search) search.focus(); });
for (const { link } of cards.values()) link.addEventListener('click', () => { blocksScroll = window.scrollY; opened = link; });
window.addEventListener('hashchange', showView);
apply();
showView();
