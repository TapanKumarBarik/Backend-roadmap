// /concept-map/: makes the picture answer a click (the page itself, the picture and the list in words, is plain HTML from scripts/lib/conceptMapPage.mjs). Picking a concept (a
// click, Enter or Space on it, a link to it, or an address such as /concept-map/#caching) keeps its connections clear and steps the rest back, and fills the panel under the picture
// with what it is, the order to learn it in, its connections with the reason for each, and its lesson. The address follows the pick, so a pick can be shared.
import './shell.js';
import '../styles/arch-diagram.css';
import '../styles/concept-map.css';
import { connectionsOf, learnFirst } from '../lib/conceptMap/graph.js';

const root = document.querySelector('[data-cm]');
const dataEl = document.getElementById('cm-data');
if (root && dataEl) {
  const map = JSON.parse(dataEl.textContent || '{}');
  const byId = new Map(map.nodes.map((n) => [n.id, n]));
  const groupLabel = new Map(map.groups.map((g) => [g.id, g.label]));
  const pills = new Map([...root.querySelectorAll('.cm-node')].map((el) => [el.dataset.id, el]));
  const edges = [...root.querySelectorAll('.cm-edge[data-from]')];
  const panel = /** @type {HTMLElement} */ (root.querySelector('#cm-panel'));

  /** @param {string} tag @param {Record<string, string>} [attrs] @param {...(Node | string)} kids */
  const el = (tag, attrs = {}, ...kids) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    node.append(...kids);
    return node;
  };
  const chip = (id) => {
    const button = el('button', { type: 'button', class: 'cm-chip', 'data-g': byId.get(id).group }, byId.get(id).label);
    button.addEventListener('click', () => select(id, { scroll: false }));
    return button;
  };

  function fillPanel(id) {
    const node = byId.get(id);
    const before = learnFirst(map, id);
    const sections = connectionsOf(map, id).map((section) => el('li', {}, el('h3', {}, section.title), el('ul', {}, ...section.items.map((item) => el('li', {}, chip(item.id), el('span', { class: 'cm-why' }, item.why))))));
    const clear = el('button', { type: 'button', class: 'tool-btn' }, 'Clear');
    clear.addEventListener('click', () => select(null, { scroll: false }));
    panel.setAttribute('data-g', node.group);
    panel.replaceChildren(
      el('p', { class: 'cm-panel-group' }, groupLabel.get(node.group)),
      el('h2', {}, node.label),
      el('p', {}, node.summary),
      before.length
        ? el('div', {}, el('p', {}, el('strong', {}, 'Learn these first, in order:')), el('ol', { class: 'cm-order' }, ...before.map((b) => el('li', {}, chip(b)))), el('p', {}, 'Then ', el('strong', {}, node.label), '.'))
        : el('p', {}, 'It builds on nothing else on the map: a good place to start.'),
      el('div', { class: 'cm-panel-actions' }, el('a', { class: 'tool-btn tool-btn--primary', href: node.url }, `Read the lesson on ${node.label}`), clear),
      el('ul', { class: 'cm-sections' }, ...sections));
    panel.hidden = false;
  }

  /** @param {string | null} id @param {{ scroll?: boolean, address?: boolean }} [how] */
  function select(id, { scroll = false, address = true } = {}) {
    const picked = id && byId.has(id) ? id : null;
    const before = new Set(picked ? learnFirst(map, picked) : []);
    const linked = new Set();
    for (const edge of edges) {
      const on = picked !== null && (edge.dataset.from === picked || edge.dataset.to === picked);
      edge.classList.toggle('is-on', on);
      if (on) { linked.add(edge.dataset.from); linked.add(edge.dataset.to); }
    }
    for (const [pid, pill] of pills) {
      pill.classList.toggle('is-selected', pid === picked);
      pill.classList.toggle('is-linked', pid !== picked && linked.has(pid));
      pill.classList.toggle('is-before', before.has(pid));
      pill.setAttribute('aria-pressed', String(pid === picked));
    }
    if (picked) { root.dataset.selected = picked; fillPanel(picked); } else { delete root.dataset.selected; panel.hidden = true; }
    if (address) history.replaceState(null, '', picked ? `#${picked}` : location.pathname + location.search);
    if (picked && scroll) panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  for (const [id, pill] of pills) {
    pill.addEventListener('click', () => select(root.dataset.selected === id ? null : id, { scroll: true }));
    pill.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(root.dataset.selected === id ? null : id, { scroll: true }); }
    });
  }
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && root.dataset.selected) select(null); });
  // an address such as #caching (from a link in the list, or a shared one) picks that concept; the browser itself still scrolls to the concept's card in the list
  window.addEventListener('hashchange', () => { const id = location.hash.slice(1); if (byId.has(id)) select(id, { address: false }); });
  const first = location.hash.slice(1);
  if (byId.has(first)) select(first, { address: false });
}
