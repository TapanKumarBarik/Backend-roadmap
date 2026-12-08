// Checks the written lectures of the SDE Program (content/sde-program):
//   - every code example is a carousel with a slide for each language of site.config.json (sdeProgram.languages), in that order, each with its output;
//   - a study guide (STUDY-GUIDE.md beside a lecture) shows pseudocode only, never code in a language;
//   - a lecture links a PDF only when it has a study guide, and the PDF it links is there.
// It also says which guides' PDFs are missing or older than their guide, without failing: npm run sde:pdfs makes them.
//   npm run check:sde
import fs from 'node:fs';
import { config } from '../lib/config.mjs';
import { LANGUAGES, codeExamples, languageProblems, guidePath, guideProblems, guideFacts, loadPdfManifest, pdfPathOf, pdfStatus, writtenLectures } from '../lib/sdeProgram.mjs';

const GUIDE = config.sdeProgram.pdf.guideFile;
const problems = [];
const late = [];
const manifest = loadPdfManifest();
const lectures = writtenLectures();
let examples = 0;
let guides = 0;
let current = 0;

for (const lecture of lectures) {
  const markdown = fs.readFileSync(lecture.file, 'utf8');
  const where = `content/sde-program/${lecture.key}/README.md`;
  for (const p of languageProblems(markdown)) problems.push(`${where} ${p}`);
  examples += codeExamples(markdown).carousels.length;

  const guideFile = guidePath(lecture.file);
  const hasGuide = fs.existsSync(guideFile);
  const linked = /\]\((\/notes\/[^)\s]+\.pdf)\)/.exec(markdown);
  if (linked && !hasGuide) problems.push(`${where} links a PDF, but the lecture has no ${GUIDE}: npm run sde:pdfs removes the link`);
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
console.log(`ok: ${lectures.length} written SDE lectures, ${examples} examples, each in ${names}; ${guides} study guide${guides === 1 ? '' : 's'}, ${current} with a current PDF`);
