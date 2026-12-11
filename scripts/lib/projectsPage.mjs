// /projects/: four guided builds (content/projects.json), each with the architecture drawn from data (scripts/lib/archDiagram.mjs), what it must do, the order to build it in with the lessons that
// teach each step, and the checks that say it works. The page is plain HTML and SVG written at build time (webapp/vite.config.js puts it in webapp/projects/index.html), so a reader without scripts
// and a search engine get all of it, and the structured data describes each project as a HowTo with its steps.
import fs from 'node:fs';
import path from 'node:path';
import { CONTENT_ROOT } from './config.mjs';
import { moduleUrl } from '../../webapp/src/lib/curriculum/moduleUrl.js';
import { stripOrdinal } from '../../webapp/src/lib/curriculum/curriculumPosition.js';
import { describeDiagram, KINDS, renderDiagram } from './archDiagram.mjs';
import { lessonIsWritten } from './conceptMapPage.mjs';

export const PROJECTS_FILE = path.join(CONTENT_ROOT, 'projects.json');
export const loadProjects = () => JSON.parse(fs.readFileSync(PROJECTS_FILE, 'utf8'));

const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/%/g, '&#37;');
const LEVELS = ['Starter', 'Intermediate', 'Advanced'];

/** A lesson's name: the first heading of its file without the "Module 03:" in front. */
export function lessonTitle(lesson) {
  const text = fs.readFileSync(path.join(CONTENT_ROOT, lesson, 'README.md'), 'utf8');
  const heading = /^#\s+(.+)$/m.exec(text);
  return stripOrdinal(heading ? heading[1].replace(/[`*]/g, '').trim() : lesson).trim();
}
const lessonUrl = (lesson) => moduleUrl(`${lesson}/README.md`);

/** Problems with the file, one sentence each (a lesson that is missing, a diagram that cannot be drawn, a project with too little in it). */
export function projectProblems(doc, isWritten = lessonIsWritten) {
  const problems = [];
  const ids = new Set();
  for (const p of doc.projects) {
    if (ids.has(p.id)) problems.push(`the project "${p.id}" is listed twice`);
    ids.add(p.id);
    if (!LEVELS.includes(p.level)) problems.push(`${p.id}: the level must be one of ${LEVELS.join(', ')}`);
    for (const key of ['does', 'numbers', 'steps', 'done', 'stretch']) if (!Array.isArray(p[key]) || !p[key].length) problems.push(`${p.id}: "${key}" is empty`);
    if (p.done.length < 4) problems.push(`${p.id}: it needs at least four checks that say it works`);
    if (p.summary.length > 260 || p.goal.length > 300) problems.push(`${p.id}: the summary or the goal is too long`);
    for (const [i, step] of p.steps.entries()) {
      if (!step.lessons.length) problems.push(`${p.id}, step ${i + 1}: it names no lesson to read`);
      for (const lesson of step.lessons) if (!isWritten(lesson)) problems.push(`${p.id}, step ${i + 1}: ${lesson} is not a written lesson`);
    }
    if (!isWritten(p.interview)) problems.push(`${p.id}: the interview lesson ${p.interview} is not a written lesson`);
    for (const node of Object.values(p.diagram.nodes)) if (!KINDS.includes(node.kind)) problems.push(`${p.id}: a box has the unknown kind "${node.kind}"`);
    try { renderDiagram(p.diagram, { id: `check-${p.id}`, title: p.title, description: p.summary }); } catch (error) { problems.push(`${p.id}: ${error.message}`); }
  }
  return problems;
}

function projectHtml(p, index) {
  const svg = renderDiagram(p.diagram, { id: `pj-${p.id}`, title: `${p.title}: the architecture`, description: describeDiagram(p.diagram).join(' ') });
  const words = describeDiagram(p.diagram).map((line) => `<li>${esc(line)}</li>`).join('');
  const numbers = p.numbers.map(([what, value]) => `<tr><th scope="row">${esc(what)}</th><td>${esc(value)}</td></tr>`).join('');
  const steps = p.steps.map((step) => `<li><strong>${esc(step.title)}.</strong> ${esc(step.text)} <span class="pj-read">Read: ${step.lessons.map((l) => `<a href="${esc(lessonUrl(l))}">${esc(lessonTitle(l))}</a>`).join(', ')}.</span></li>`).join('');
  const list = (items) => items.map((t) => `<li>${esc(t)}</li>`).join('');
  return `<section class="pj" id="${esc(p.id)}" data-level="${esc(p.level)}" aria-labelledby="${esc(p.id)}-h">`
    + `<header class="pj-head"><p class="pj-kicker">Project ${index + 1} <span class="pj-level">${esc(p.level)}</span></p><h2 id="${esc(p.id)}-h">${esc(p.title)}</h2><p class="pj-summary">${esc(p.summary)}</p><p class="pj-goal"><strong>You will have:</strong> ${esc(p.goal)}</p></header>`
    + `<figure class="pj-figure">${svg}<figcaption>The architecture of the ${esc(p.title.toLowerCase())}: boxes are parts of the system, arrows say which part calls which.</figcaption><details class="pj-words"><summary>The diagram in words</summary><ul>${words}</ul></details></figure>`
    + `<div class="pj-cols"><div><h3>What it must do</h3><ul>${list(p.does)}</ul></div><div><h3>Numbers to design for</h3><table class="pj-numbers"><tbody>${numbers}</tbody></table><p class="pj-note">These are assumptions to design against, not measurements.</p></div></div>`
    + `<h3>Build it in this order</h3><ol class="pj-steps">${steps}</ol>`
    + `<h3>How you know it works</h3><ul class="pj-checks">${list(p.done)}</ul>`
    + `<h3>Then, if you want more</h3><ul>${list(p.stretch)}</ul>`
    + `<p class="pj-interview">The interview version of this system: <a href="${esc(lessonUrl(p.interview))}">${esc(lessonTitle(p.interview))}</a>.</p></section>`;
}

/** The body of the page, and the structured data (one HowTo for each project). */
export function projectsHtml(doc, siteUrl) {
  const jump = doc.projects.map((p) => `<li><a href="#${esc(p.id)}">${esc(p.title)}</a> <span class="pj-level">${esc(p.level)}</span></li>`).join('');
  const howTo = doc.projects.map((p) => ({
    '@type': 'HowTo',
    name: `Build a ${p.title.toLowerCase()}`,
    description: p.summary,
    url: `${siteUrl}/projects/#${p.id}`,
    step: p.steps.map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: s.title, text: s.text, url: `${siteUrl}${lessonUrl(s.lessons[0])}` }))
  }));
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@graph': howTo }).replace(/</g, '\\u003c').replace(/%/g, '\\u0025');
  return `<nav class="pj-jump" aria-label="The projects"><ol>${jump}</ol></nav>${doc.projects.map(projectHtml).join('')}<script type="application/ld+json">${ld}</script>`;
}
