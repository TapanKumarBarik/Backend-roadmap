// Checks the written lectures of the SDE Program (content/sde-program):
//   - every code example is a carousel with a slide for each language of site.config.json (sdeProgram.languages), in that order, each with its output;
//   - a study guide (STUDY-GUIDE.md beside a lecture) shows pseudocode only, never code in a language;
//   - an owned or shared study guide must have a matching local PDF and source;
//   - an interactive piece (`<!-- play: name -->`) names a piece that exists, and a lecture shows each piece once;
//   - a hero strip (`<!-- hero: topic -->`) names a topic that exists (webapp/src/lib/markdown/lectureMotifs.js), and a lecture has one at most.
// It also says which guides' PDFs are missing or older than their guide, without failing: npm run sde:pdfs makes them.
//   npm run check:sde
import fs from 'node:fs';
import { config } from '../lib/config.mjs';
import { isPlay } from '../../webapp/src/lib/play/registry.js';
import { HERO_TOPICS } from '../../webapp/src/lib/markdown/lectureMotifs.js';
import { sharedGuideOf, LANGUAGES, codeExamples, languageProblems, guidePath, guideProblems, guideFacts, loadPdfManifest, pdfPathOf, pdfStatus, writtenLectures } from '../lib/sdeProgram.mjs';

const GUIDE = config.sdeProgram.pdf.guideFile;
/** The `<!-- kind: name -->` lines of a lecture that the page would draw (not the ones inside a code sample): the name a typo would silently leave undrawn. */
function markerNames(markdown, kind) {
  const names = [];
  let fence = null;
  for (const line of markdown.split(/\r?\n/)) {
    const f = /^(`{3,}|~{3,})/.exec(line);
    if (f) fence = !fence ? f[1][0] : fence === f[1][0] ? null : fence;
    const marker = !fence && new RegExp(`^<!--\\s*${kind}:\\s*([a-z0-9-]+)\\s*-->\\s*$`).exec(line);
    if (marker) names.push(marker[1]);
  }
  return names;
}

const problems = [];
const late = [];
const manifest = loadPdfManifest();
const lectures = writtenLectures();
const owners = new Map(lectures.map(l => [l.key, l]));
let examples = 0;
let pieces = 0;
let guides = 0;
let current = 0;

for (const lecture of lectures) {
  const markdown = fs.readFileSync(lecture.file, 'utf8');
  const where = `content/sde-program/${lecture.key}/README.md`;
  for (const p of languageProblems(markdown)) problems.push(`${where} ${p}`);
  examples += codeExamples(markdown).carousels.length;
  const shown = new Set();
  for (const name of markerNames(markdown, 'play')) {
    if (!isPlay(name)) problems.push(`${where} has <!-- play: ${name} -->, but there is no such piece (webapp/src/lib/play/registry.js)`);
    else if (shown.has(name)) problems.push(`${where} shows the piece ${name} twice`);
    shown.add(name);
    pieces++;
  }

  const heroes = markerNames(markdown, 'hero');
  for (const name of heroes) if (!Object.hasOwn(HERO_TOPICS, name)) problems.push(`${where} has <!-- hero: ${name} -->, but there is no such topic (webapp/src/lib/markdown/lectureMotifs.js)`);
  if (heroes.length > 1) problems.push(`${where} has ${heroes.length} hero strips; a lecture has one`);

  const guideFile = guidePath(lecture.file);
  const hasGuide = fs.existsSync(guideFile);
  const linked = /\]\((\/notes\/[^)\s]+\.pdf)\)/.exec(markdown);
  const shared = sharedGuideOf(markdown, lecture.track);
  if (shared) {
    const owner = owners.get(shared);
    const target = pdfPathOf(shared);
    if (shared === lecture.key || hasGuide || !owner || !fs.existsSync(guidePath(owner.file)) ||
        manifest.lectures[shared]?.file !== target.file || linked?.[1] !== target.href || !fs.existsSync(target.abs)) {
      problems.push(where + ' has an invalid shared workbook: ' + shared);
    }
  } else if (linked && !hasGuide) problems.push(`${where} links a PDF, but the lecture has no ${GUIDE}: npm run sde:pdfs removes the link`);
  else if (linked && linked[1] !== pdfPathOf(lecture.key).href) problems.push(`${where} links the PDF ${linked[1]}, but its PDF is ${pdfPathOf(lecture.key).href}`);
  else if (linked && !fs.existsSync(pdfPathOf(lecture.key).abs)) problems.push(`${where} links its PDF, which is not there: npm run sde:pdfs`);
  if (!hasGuide) continue;

  guides++;
  const guide = fs.readFileSync(guideFile, 'utf8');
  for (const p of guideProblems(guide)) problems.push(`content/sde-program/${lecture.key}/${GUIDE} ${p}`);
  const status = pdfStatus(lecture, guide, guideFacts(lecture), manifest);
  if (status === 'current') current++;
  else late.push(`${lecture.key}: ${status === 'missing' ? 'the study guide has no PDF yet' : 'the PDF is older than the study guide'}`);
}

if (problems.length) {
  console.error(`check:sde: ${problems.length} problem(s) in the SDE Program's lectures:`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
for (const l of late) console.warn(`  check:sde: ${l} (npm run sde:pdfs)`);
const names = LANGUAGES.map((l) => l.label).join(' and ');
console.log(`ok: ${lectures.length} written SDE lectures, ${examples} examples, each in ${names}; ${pieces} interactive piece${pieces === 1 ? '' : 's'}, ${guides} study guide${guides === 1 ? '' : 's'}, ${current} with a current PDF`);
