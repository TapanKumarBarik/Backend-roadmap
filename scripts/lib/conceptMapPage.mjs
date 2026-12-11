// /concept-map/: how the ideas of backend engineering connect (content/concept-map.json). This file draws the page's body as plain HTML and SVG at build time, so a reader
// without scripts and a search engine get the whole map: the picture, and below it every concept in words with its connections and its lesson. The page's own script
// (webapp/src/tools/conceptMap.js) only makes the picture answer a click. The data's rules (a lesson that exists, an order to learn in) are in
// webapp/src/lib/conceptMap/graph.js and are checked by scripts/check/check-concept-map.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { CONTENT_ROOT, isPlaceholderText } from './config.mjs';
import { moduleUrl } from '../../webapp/src/lib/curriculum/moduleUrl.js';
import { connectionsOf, degreeOf } from '../../webapp/src/lib/conceptMap/graph.js';
import { renderDiagram } from './archDiagram.mjs';

export const CONCEPT_MAP_FILE = path.join(CONTENT_ROOT, 'concept-map.json');

export const loadConceptMap = () => JSON.parse(fs.readFileSync(CONCEPT_MAP_FILE, 'utf8'));

/** Whether a lesson path ("backend/04-.../03-...") is a written module, not a placeholder. */
export function lessonIsWritten(lesson) {
  const file = path.join(CONTENT_ROOT, lesson, 'README.md');
  return fs.existsSync(file) && !isPlaceholderText(fs.readFileSync(file, 'utf8'));
}

const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/%/g, '&#37;');
const num = (n) => Math.round(n * 10) / 10;

// The picture: eight boxes, one for each group, four across; each concept is a pill in its group's box, laid out in rows from the left.
const BOX_W = 268;
const BOX_GAP = 16;
const COLUMNS = 4;
const HEAD = 36;
const PILL_H = 28;
const PILL_GAP = 8;
const PAD = 10;
const pillWidth = (label) => Math.max(84, Math.round(label.length * 6.7 + 24));

/** Where everything is drawn: { width, height, boxes: [{ id, x, y, w, h }], pills: { [id]: { x, y, w, h } } }. */
export function layout(map) {
  const boxes = [];
  const pills = {};
  const sized = map.groups.map((group) => {
    const members = map.nodes.filter((n) => n.group === group.id);
    let x = PAD;
    let row = 0;
    const placed = [];
    for (const node of members) {
      const w = pillWidth(node.label);
      if (x + w > BOX_W - PAD && x > PAD) { x = PAD; row += 1; }
      placed.push({ id: node.id, x, row, w });
      x += w + PILL_GAP;
    }
    return { group, placed, h: HEAD + (row + 1) * (PILL_H + PILL_GAP) + PAD - PILL_GAP };
  });
  const rows = Math.ceil(sized.length / COLUMNS);
  let y = 0;
  for (let r = 0; r < rows; r += 1) {
    const line = sized.slice(r * COLUMNS, (r + 1) * COLUMNS);
    const h = Math.max(...line.map((s) => s.h));
    line.forEach((s, c) => {
      const bx = c * (BOX_W + BOX_GAP);
      boxes.push({ id: s.group.id, label: s.group.label, x: bx, y, w: BOX_W, h });
      for (const p of s.placed) pills[p.id] = { x: bx + p.x, y: y + HEAD + p.row * (PILL_H + PILL_GAP), w: p.w, h: PILL_H };
    });
    y += h + BOX_GAP;
  }
  return { width: COLUMNS * BOX_W + (COLUMNS - 1) * BOX_GAP, height: y - BOX_GAP, boxes, pills };
}

function edgePath(a, b) {
  const x1 = a.x + a.w / 2;
  const y1 = a.y + a.h / 2;
  const x2 = b.x + b.w / 2;
  const y2 = b.y + b.h / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy) || 1;
  // a gentle bow to one side, so two lines between neighbouring boxes do not lie on top of each other
  const bow = Math.min(46, length * 0.16);
  const cx = (x1 + x2) / 2 - (dy / length) * bow;
  const cy = (y1 + y2) / 2 + (dx / length) * bow;
  return `M${num(x1)} ${num(y1)}Q${num(cx)} ${num(cy)} ${num(x2)} ${num(y2)}`;
}

const pluralConcepts = (n) => `${n} concept${n === 1 ? '' : 's'}`;

function svgHtml(map, lay) {
  const label = new Map(map.nodes.map((n) => [n.id, n.label]));
  const boxes = lay.boxes.map((b) => `<g class="cm-box" data-g="${esc(b.id)}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="12"/><text x="${b.x + PAD + 2}" y="${b.y + 23}" class="cm-box-title">${esc(b.label)}</text></g>`).join('');
  const edges = map.edges.map((e) => `<path class="cm-edge" data-kind="${esc(e.kind)}" data-from="${esc(e.from)}" data-to="${esc(e.to)}" d="${edgePath(lay.pills[e.from], lay.pills[e.to])}"/>`).join('');
  const pills = map.nodes.map((n) => {
    const p = lay.pills[n.id];
    const count = degreeOf(map, n.id);
    return `<g class="cm-node" data-id="${esc(n.id)}" data-g="${esc(n.group)}" tabindex="0" role="button" aria-label="${esc(`${n.label}: ${n.summary} ${count} connection${count === 1 ? '' : 's'}.`)}"><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="14"/><text x="${num(p.x + p.w / 2)}" y="${p.y + 18.5}" text-anchor="middle">${esc(label.get(n.id))}</text></g>`;
  }).join('');
  return `<svg class="cm-svg" viewBox="0 0 ${lay.width} ${lay.height}" role="group" aria-label="${esc(`A map of ${pluralConcepts(map.nodes.length)} in ${map.groups.length} groups, joined by ${map.edges.length} connections`)}"><g class="cm-boxes">${boxes}</g><g class="cm-edges">${edges}</g><g class="cm-nodes">${pills}</g></svg>`;
}

function listHtml(map) {
  const byId = new Map(map.nodes.map((n) => [n.id, n]));
  const url = (n) => moduleUrl(`${n.lesson}/README.md`);
  return map.groups.map((group) => {
    const items = map.nodes.filter((n) => n.group === group.id).map((n) => {
      const sections = connectionsOf(map, n.id).map((s) => `<li><strong>${esc(s.title)}</strong><ul>${s.items.map((i) => `<li><a href="#${esc(i.id)}">${esc(byId.get(i.id).label)}</a>: ${esc(i.why)}</li>`).join('')}</ul></li>`).join('');
      return `<article class="cm-item" id="${esc(n.id)}" data-id="${esc(n.id)}"><h3>${esc(n.label)}</h3><p>${esc(n.summary)}</p><p class="cm-lesson"><a href="${esc(url(n))}">Read the lesson</a></p><ul class="cm-conns">${sections}</ul></article>`;
    }).join('');
    return `<section class="cm-group" data-g="${esc(group.id)}" aria-labelledby="cm-g-${esc(group.id)}"><h2 id="cm-g-${esc(group.id)}">${esc(group.label)}</h2><p class="cm-group-blurb">${esc(group.blurb)}</p>${items}</section>`;
  }).join('');
}

/** The page's data for its script and the structured data for search engines. `<` is written \u003c so nothing in it can end the script. */
function dataScripts(map, siteUrl) {
  const data = {
    kinds: map.kinds,
    groups: map.groups,
    nodes: map.nodes.map((n) => ({ id: n.id, group: n.group, label: n.label, summary: n.summary, url: moduleUrl(`${n.lesson}/README.md`) })),
    edges: map.edges
  };
  const terms = {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    name: 'Backend engineering concepts',
    url: `${siteUrl}/concept-map/`,
    hasDefinedTerm: map.nodes.map((n) => ({ '@type': 'DefinedTerm', name: n.label, description: n.summary, url: siteUrl + moduleUrl(`${n.lesson}/README.md`) }))
  };
  const safe = (value) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/%/g, '\\u0025');
  return `<script type="application/json" id="cm-data">${safe(data)}</script><script type="application/ld+json">${safe(terms)}</script>`;
}

/** Four pictures of what to build with these concepts, each drawn from the project's own description and linking to it (the page /projects/), and the way on to the roadmap. */
function buildHtml(projects) {
  if (!projects || !projects.projects.length) return '';
  const cards = projects.projects.map((p) => `<a class="cm-build-card" href="/projects/#${esc(p.id)}">${renderDiagram(p.diagram, { id: `cm-${p.id}`, title: `${p.title}: the architecture`, description: p.summary })}<span class="cm-build-title">${esc(p.title)}</span><span class="cm-build-text">${esc(p.summary)}</span></a>`).join('');
  return `<section class="cm-build" aria-labelledby="cm-build-h"><h2 id="cm-build-h">Now build something with them</h2><p>Each of these puts several of the concepts above in one system. Each has its architecture, the order to build it in and the lesson for every step.</p><div class="cm-build-grid">${cards}</div><p class="cm-build-more"><a href="/projects/">All the projects</a> &middot; <a href="/roadmap/">What is built and what is next</a></p></section>`;
}

/** The body of the page: the picture, the panel the script fills, and every concept in words. `siteUrl` is the site's address, for the structured data; `projects` is content/projects.json. */
export function conceptMapHtml(map, siteUrl, projects = null) {
  const lay = layout(map);
  const legend = Object.entries(map.kinds).map(([kind, words]) => `<li><svg viewBox="0 0 40 8" aria-hidden="true"><path class="cm-edge cm-edge--key" data-kind="${esc(kind)}" d="M2 4H38"/></svg>${esc(words)}</li>`).join('');
  return `<div class="cm" data-cm>`
    + `<p class="cm-hint">Pick a concept to see what it builds on, what it works with and the lesson that teaches it.</p>`
    + `<ul class="cm-legend" aria-label="What the lines mean">${legend}</ul>`
    + `<div class="cm-stage">${svgHtml(map, lay)}</div>`
    + `<section class="cm-panel" id="cm-panel" aria-live="polite" hidden></section>`
    + buildHtml(projects)
    + `<div class="cm-list"><h2 class="cm-list-title">Every concept, in words</h2>${listHtml(map)}</div>`
    + `${dataScripts(map, siteUrl)}</div>`;
}
