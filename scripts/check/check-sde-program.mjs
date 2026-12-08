// Checks the written lectures of the SDE Program (content/sde-program):
//   - every code example is a carousel with a slide for each language of site.config.json (sdeProgram.languages), in that order, each with its output;
//   - a lecture's PDF note links a PDF that is there.
// It also says which lecture PDFs are missing or older than their lecture, without failing: npm run sde:pdfs makes them.
//   npm run check:sde
import fs from 'node:fs';
import { LANGUAGES, codeExamples, languageProblems, loadPdfManifest, pdfPathOf, pdfStatus, writtenLectures } from '../lib/sdeProgram.mjs';

const problems = [];
const late = [];
const manifest = loadPdfManifest();
const lectures = writtenLectures();
let examples = 0;
let current = 0;

for (const lecture of lectures) {
  const markdown = fs.readFileSync(lecture.file, 'utf8');
  const where = `content/sde-program/${lecture.key}/README.md`;
  for (const p of languageProblems(markdown)) problems.push(`${where} ${p}`);
  examples += codeExamples(markdown).carousels.length;
  const linked = /\]\((\/notes\/[^)\s]+\.pdf)\)/.exec(markdown);
  if (linked && linked[1] !== pdfPathOf(lecture.key).href) problems.push(`${where} links the PDF ${linked[1]}, but its PDF is ${pdfPathOf(lecture.key).href}`);
  else if (linked && !fs.existsSync(pdfPathOf(lecture.key).abs)) problems.push(`${where} links its PDF, which is not there: npm run sde:pdfs`);
  const status = pdfStatus(lecture, markdown, manifest);
  if (status === 'current') current++;
  else late.push(`${lecture.key}: ${status === 'missing' ? 'no PDF yet' : 'the PDF is older than the lecture'}`);
}

if (problems.length) {
  console.error(`check:sde: ${problems.length} problem(s) in the SDE Program's lectures:`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
for (const l of late) console.warn(`  check:sde: ${l} (npm run sde:pdfs)`);
const names = LANGUAGES.map((l) => l.label).join(' and ');
console.log(`ok: ${lectures.length} written SDE lectures, ${examples} examples, each in ${names}; ${current} of ${lectures.length} PDFs current`);
