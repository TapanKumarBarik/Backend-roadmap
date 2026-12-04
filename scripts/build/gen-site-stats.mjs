// Writes dist/site-stats.json: honest, build-time numbers for the landing page.
//
// "Module" means one folder with a README.md inside a track (backend/, learn/, genai/), or one top-level
// folder of lld/ (a flat course). Curriculum and track overview READMEs are not modules. A module whose
// first 25 lines contain the placeholder sentence is "planned", not "written" - the same rule the
// pre-render step uses to noindex it - so the count a visitor sees matches what they can actually read.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, CONTENT_ROOT, CURRICULA, isPlaceholderText } from '../lib/config.mjs';
import { loadCatalogue, resolvePath } from '../lib/paths.mjs';
import { loadTopics } from '../lib/topics.mjs';
import { readText } from '../lib/content.mjs';

const dirs = (p) => (fs.existsSync(p) ? fs.readdirSync(p, { withFileTypes: true }) : [])
  .filter((d) => d.isDirectory() && /^\d\d-/.test(d.name)).map((d) => d.name).sort();
const isPlaceholder = (p) => isPlaceholderText(readText(p));
const h1 = (p) => (readText(p).match(/^#\s+(.+)$/m)?.[1] ?? '').trim();
const trackTitle = (p) => h1(p).replace(/^Track\s+\d+\s*[:\-–—]\s*/i, '');

const out = { generated: new Date().toISOString(), modules: { total: 0, written: 0, planned: 0 }, curricula: {}, tracks: {} };

for (const cur of CURRICULA) {
  const entry = { tracks: 0, modules: 0, written: 0, start: null, overview: fs.existsSync(path.join(CONTENT_ROOT, cur, 'README.md')) ? `${cur}/README.md` : null };
  const tracks = [];
  for (const t of dirs(path.join(CONTENT_ROOT, cur))) {
    const tdir = path.join(CONTENT_ROOT, cur, t);
    const subs = dirs(tdir);
    const mods = subs.length
      ? subs.map((m) => `${cur}/${t}/${m}/README.md`)
      : (fs.existsSync(path.join(tdir, 'README.md')) ? [`${cur}/${t}/README.md`] : []); // flat course (lld)
    const present = mods.filter((f) => fs.existsSync(path.join(CONTENT_ROOT, f)));
    if (!present.length) continue;
    const written = present.filter((f) => !isPlaceholder(path.join(CONTENT_ROOT, f)));
    entry.tracks += 1;
    entry.modules += present.length;
    entry.written += written.length;
    if (!entry.start && written.length) entry.start = written[0];
    if (subs.length && fs.existsSync(path.join(tdir, 'README.md'))) {
      tracks.push({ id: t, title: trackTitle(path.join(tdir, 'README.md')), modules: present.length, written: written.length, file: `${cur}/${t}/README.md` });
    }
  }
  out.curricula[cur] = entry;
  if (tracks.length) out.tracks[cur] = tracks;
  out.modules.total += entry.modules;
  out.modules.written += entry.written;
}
out.modules.planned = out.modules.total - out.modules.written;

// The topic guides (topics.json): just their names, for the landing page's line of topics.
out.topics = loadTopics().map(({ id, title, short }) => ({ id, title: short || title }));

// The learning paths (paths.json) as the landing page shows them, before the app has loaded its module index.
const pathsCatalog = {};
out.paths = loadCatalogue().map((p) => {
  const r = resolvePath(p);
  if (r.modules > 0) {
    pathsCatalog[p.id] = { id: p.id, title: p.title, topic: p.topic, minutes: r.minutes, files: r.files };
  }
  return {
    id: p.id,
    title: p.title,
    topic: p.topic,
    goal: p.goal,
    audience: p.audience,
    next: p.next || null,
    modules: r.modules,
    minutes: r.minutes,
    tracks: r.steps,
    start: r.start,
    flagship: !!p.flagship,
    milestone: p.milestone || null
  };
}).filter((p) => p.modules > 0);

fs.mkdirSync(path.join(ROOT, 'api', 'generated'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'api', 'generated', 'paths-catalog.json'), `${JSON.stringify(pathsCatalog, null, 1)}\n`);

fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
const dest = path.join(ROOT, 'dist', 'site-stats.json');
fs.writeFileSync(dest, JSON.stringify(out));
console.log(`Wrote ${dest} (${out.modules.written} of ${out.modules.total} modules written, ${out.modules.planned} planned)`);
