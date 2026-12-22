// Checks every image a module uses, so a broken or oversized one is caught here and not by a reader:
//   - the file exists (paths are relative to the module's own folder, as on GitHub)
//   - it is a local file in an allowed format and under the size limit (site.config.json -> content.images);
//     the site's security policy blocks images hosted elsewhere, and they disappear when the other site does
//   - it has alt text; an SVG has a width, height and viewBox so it renders at a sensible size
// Run it after adding or changing images:  npm run check:images   (how to make them: docs/IMAGES.md)
import fs from 'node:fs';
import path from 'node:path';
import { CONTENT_ROOT, config, CURRICULA } from '../lib/config.mjs';
import { SKIP_DIRS, markdownFiles, readText } from '../lib/content.mjs';

const { maxBytes, extensions } = config.content.images;

const problems = [];
const warnings = [];
const fail = (file, message) => problems.push(`${file}: ${message}`);
const warn = (file, message) => warnings.push(`${file}: ${message}`);

// Match the full opening fence so a three-backtick example inside a
// four-backtick carousel cannot hide images in the following section.
const withoutCode = (md) => md.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, '').replace(/`[^`\n]*`/g, '');

function imagesIn(md) {
  const found = [];
  for (const m of md.matchAll(/!\[([^\]]*)\]\(\s*(<[^>]+>|[^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g)) {
    found.push({ alt: m[1].trim(), src: m[2].replace(/^<|>$/g, '') });
  }
  for (const m of md.matchAll(/<img\b[^>]*>/gi)) {
    const attr = (name) => (m[0].match(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, 'i')) || [])[1];
    found.push({ alt: (attr('alt') || '').trim(), src: attr('src') || '' });
  }
  return found;
}

const referenced = new Set();
let modules = 0;
let references = 0;

for (const curriculum of CURRICULA) {
  const dir = path.join(CONTENT_ROOT, curriculum);
  if (!fs.existsSync(dir)) continue;
  for (const file of markdownFiles(dir)) {
    const rel = path.relative(CONTENT_ROOT, file).split(path.sep).join('/');
    const images = imagesIn(withoutCode(readText(file)));
    if (!images.length) continue;
    modules++;
    for (const { alt, src } of images) {
      references++;
      if (!src) { fail(rel, 'an image has no src'); continue; }
      if (/^(https?:)?\/\//i.test(src)) { fail(rel, `external image ${src}: save it in the module's images/ folder (the site's security policy blocks images from other hosts)`); continue; }
      if (/^data:/i.test(src)) { fail(rel, 'an inline data: image: save it as a file in the module\'s images/ folder'); continue; }
      const clean = src.split('#')[0].split('?')[0];
      const abs = clean.startsWith('/') ? path.join(CONTENT_ROOT, clean) : path.resolve(path.dirname(file), decodeURI(clean));
      referenced.add(abs);
      if (!alt) fail(rel, `${src}: alt text is missing (say what the image shows, for readers who cannot see it)`);
      const ext = path.extname(abs).toLowerCase();
      if (!extensions.includes(ext)) fail(rel, `${src}: ${ext || 'no extension'} is not an allowed format (${extensions.join(', ')})`);
      if (!fs.existsSync(abs)) { fail(rel, `${src}: file not found`); continue; }
      const bytes = fs.statSync(abs).size;
      if (bytes > maxBytes) fail(rel, `${src}: ${(bytes / 1024).toFixed(0)} KB is over the ${(maxBytes / 1024).toFixed(0)} KB limit; compress it, or use SVG for diagrams and illustrations`);
      if (ext === '.svg') {
        const svg = fs.readFileSync(abs, 'utf8');
        const root = (svg.match(/<svg\b[^>]*>/i) || [''])[0];
        if (!/\sviewBox=/.test(root) || !/\swidth=/.test(root) || !/\sheight=/.test(root)) fail(rel, `${src}: the <svg> needs width, height and viewBox so it renders at a sensible size`);
        if (/<script\b/i.test(svg)) fail(rel, `${src}: SVGs must not contain scripts`);
        if (/\b(?:xlink:)?href\s*=\s*["']https?:/i.test(svg)) warn(rel, `${src}: refers to something hosted elsewhere; it will not load`);
      }
    }
  }
}

// Files in an images/ folder that no module uses.
function warnOrphans(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) warnOrphans(full); }
    else if (path.basename(dir) === 'images' && extensions.includes(path.extname(entry.name).toLowerCase()) && !referenced.has(full)) {
      warn(path.relative(CONTENT_ROOT, full).split(path.sep).join('/'), 'not used by any module');
    }
  }
}
for (const curriculum of CURRICULA) {
  if (fs.existsSync(path.join(CONTENT_ROOT, curriculum))) warnOrphans(path.join(CONTENT_ROOT, curriculum));
}

warnings.forEach((m) => console.warn('warning: ' + m));
if (problems.length) {
  console.error(`\n${problems.length} problem(s) with images:`);
  problems.forEach((m) => console.error('  - ' + m));
  process.exit(1);
}
console.log(`ok: ${references} image(s) in ${modules} module(s)`);
