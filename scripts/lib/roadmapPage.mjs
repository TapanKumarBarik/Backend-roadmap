// /roadmap/: what the site has and what it does not yet (content/roadmap.json), in four releases. Each item says Live or Not started and, when it is live, links to the page to open. The page
// is plain HTML written at build time. The one rule that matters is checked by scripts/check/check-roadmap.mjs: an item that says Live must link to a page that exists, so the roadmap cannot
// claim something the site does not have.
import fs from 'node:fs';
import path from 'node:path';
import { CONTENT_ROOT, config } from './config.mjs';

export const ROADMAP_FILE = path.join(CONTENT_ROOT, 'roadmap.json');
export const loadRoadmap = () => JSON.parse(fs.readFileSync(ROADMAP_FILE, 'utf8'));

const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/%/g, '&#37;');

// The addresses a roadmap item may link to: the front door, a screen of the app (an address with a # in it), the pages built from site.config.json, the tools, and the sections the app serves
// under a prefix (the practice screens, the paths, the articles).
const PREFIXES = ['/practice/', '/paths/', '/topics/', '/videos/', '/blog/', '/tools/'];
export function knownAddress(url) {
  if (url === '/' || url === '/privacy' || url.startsWith('/#')) return true;
  const pages = [...(config.pages || []), ...(config.tools || [])].map((p) => p.url);
  return pages.includes(url) || PREFIXES.some((p) => url.startsWith(p));
}

/** Problems with the file, one sentence each. */
export function roadmapProblems(doc, isKnown = knownAddress) {
  const problems = [];
  const titles = new Set();
  for (const release of doc.releases) {
    if (!release.items.length) problems.push(`${release.id}: no items`);
    for (const item of release.items) {
      if (titles.has(item.title)) problems.push(`"${item.title}" is listed twice`);
      titles.add(item.title);
      if (!(item.status in doc.statuses)) problems.push(`"${item.title}": the status "${item.status}" is not one of ${Object.keys(doc.statuses).join(', ')}`);
      if (!item.note || item.note.length > 320) problems.push(`"${item.title}": the note must be 1 to 320 characters`);
      if (item.status === 'live' && !item.link) problems.push(`"${item.title}" says it is live but links to nothing`);
      if (item.link && !isKnown(item.link)) problems.push(`"${item.title}" links to ${item.link}, which is not a page of the site`);
      if (item.link && !item.linkLabel) problems.push(`"${item.title}": a link needs its words`);
    }
  }
  return problems;
}

export function roadmapHtml(doc) {
  const all = doc.releases.flatMap((r) => r.items);
  const live = all.filter((i) => i.status === 'live').length;
  const releases = doc.releases.map((release, index) => {
    const done = release.items.filter((i) => i.status === 'live').length;
    const items = release.items.map((item) => {
      const link = item.link ? ` <a class="rm-link" href="${esc(item.link)}">${esc(item.linkLabel)}</a>` : '';
      return `<li class="rm-item" data-status="${esc(item.status)}"><span class="rm-status">${esc(doc.statuses[item.status])}</span><div><h3>${esc(item.title)}</h3><p>${esc(item.note)}${link}</p></div></li>`;
    }).join('');
    return `<section class="rm-release" id="${esc(release.id)}" aria-labelledby="${esc(release.id)}-h"><header><p class="rm-kicker">Release ${index + 1} <span class="rm-count">${done} of ${release.items.length} live</span></p><h2 id="${esc(release.id)}-h">${esc(release.title)}</h2><p class="rm-blurb">${esc(release.blurb)}</p></header><ul class="rm-items">${items}</ul></section>`;
  }).join('');
  return `<p class="rm-total"><strong>${live} of ${all.length}</strong> items are live. The rest are not started.</p>`
    + `<div class="rm-bar" role="img" aria-label="${live} of ${all.length} live"><span style="width:${Math.round((live / all.length) * 100)}%"></span></div>`
    + `<div class="rm-releases">${releases}</div>`
    + `<p class="rm-ask">Want one of the unfinished items sooner? <a href="/contact/">Tell me which</a>.</p>`;
}
