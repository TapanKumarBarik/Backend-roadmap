#!/usr/bin/env node
// Build one book from the operating-systems course (CS Core tracks 00–07).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildPdf, withBrowser } from './gen-pdf.mjs';
import { countPages } from '../lib/sdeProgram.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const contentRoot = path.join(root, 'content/cs-core');
const outputRoot = path.join(root, 'webapp/public/notes/cs-core');
const manifestPath = path.join(outputRoot, 'manifest.json');
const outputFile = 'operating-systems-complete-guide.pdf';

function lessonsIn(trackDirectory) {
  const lessons = [];
  function scan(directory) {
    for (const item of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(directory, item.name);
      if (item.isDirectory()) scan(full);
      else if (item.name === 'README.md') {
        const markdown = fs.readFileSync(full, 'utf8').replace(/\r\n?/g, '\n');
        if (/^<!-- hero: /m.test(markdown)) lessons.push({ full, markdown });
      }
    }
  }
  scan(trackDirectory);
  return lessons.sort((a, b) => a.full.localeCompare(b.full));
}

export async function buildCompleteOperatingSystemsPdf({ force = false } = {}) {
  const tracks = fs.readdirSync(contentRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^0[0-7]-/.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  const lessons = tracks.flatMap((track) => lessonsIn(path.join(contentRoot, track)));
  if (lessons.length !== 49) throw new Error(`Expected 49 OS lessons across tracks 00–07; found ${lessons.length}.`);

  const parts = tracks.map((track, index) => {
    const trackMarkdown = fs.readFileSync(path.join(contentRoot, track, 'README.md'), 'utf8').replace(/\r\n?/g, '\n');
    const title = trackMarkdown.match(/^#\s+Track:\s*(.+)$/m)?.[1]?.trim() || track.replace(/^\d+-/, '');
    const description = trackMarkdown.split('\n').map((line) => line.trim()).find((line) => line && !line.startsWith('#') && !line.startsWith('Track ')) || '';
    return {
      id: track.slice(0, 2),
      number: `PART ${String(index + 1).padStart(2, '0')}`,
      title,
      description,
      chapterCount: lessons.filter(({ full }) => path.relative(contentRoot, full).split(path.sep)[0] === track).length,
    };
  });

  const bookChapters = lessons.map(({ full, markdown }) => {
    const metadata = /^\*\*Track\s+(\d+):.*?Lecture\s+(\d+)\s+of\s+(\d+)\*\*/m.exec(markdown);
    const title = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim() || 'Untitled lecture';
    const track = path.relative(contentRoot, full).split(path.sep)[0];
    return {
      title,
      partId: track.slice(0, 2),
      lectureNumber: String(Number(metadata?.[2] || '0')).padStart(2, '0'),
    };
  });
  const documents = lessons.map(({ markdown }) => markdown);
  const source = createHash('sha256').update(JSON.stringify({ layout: 2, documents, parts, bookChapters })).digest('hex');
  const outputPath = path.join(outputRoot, outputFile);
  const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : { chapters: {} };
  manifest.chapters ||= {};
  manifest.books ||= {};
  const previous = manifest.books.operatingSystems;

  if (!force && previous?.source === source && fs.existsSync(outputPath)) {
    console.log(`cs-core:book: ${outputFile} is current (${previous.pages} pages).`);
    return previous;
  }

  await withBrowser((browser) => buildPdf(browser, {
    outPath: `webapp/public/notes/cs-core/${outputFile}`,
    title: 'Operating Systems · Complete Study Guide',
    subtitle: 'A practical journey through processes, scheduling, memory, storage, virtualization and systems design.',
    category: 'CS CORE · OPERATING SYSTEMS',
    edition: 'CS Core',
    documents,
    bookLayout: { parts, chapters: bookChapters },
  }));

  const bytes = fs.readFileSync(outputPath);
  const entry = { file: outputFile, source, chapters: lessons.length, pages: countPages(bytes), bytes: bytes.length };
  manifest.books.operatingSystems = entry;
  fs.mkdirSync(outputRoot, { recursive: true });
  fs.writeFileSync(manifestPath, `${JSON.stringify({
    ...manifest,
    _about: 'Printable CS Core chapter PDFs and the combined operating systems study guide.',
    chapters: Object.fromEntries(Object.entries(manifest.chapters).sort(([a], [b]) => a.localeCompare(b))),
  }, null, 2)}\n`);
  console.log(`cs-core:book: built ${outputFile} (${entry.pages} pages, ${(bytes.length / 1024 / 1024).toFixed(1)} MB).`);
  return entry;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildCompleteOperatingSystemsPdf({ force: process.argv.includes('--force') });
}
