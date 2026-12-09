#!/usr/bin/env node
// Every JavaScript example of the written SDE Program lectures must be one the Run button can run, and must print, in the engine that button uses (QuickJS, in
// public/runner/), exactly what the lecture shows under it. (npm run sde:examples runs them with Node itself; this runs them as a reader's browser will.)
import fs from 'node:fs';
import { codeExamples, writtenLectures } from '../lib/sdeProgram.mjs';
import { loadSandbox } from '../lib/jsSandbox.mjs';
import { isRunnable } from '../../webapp/src/lib/practice/runnable.js';

const tidy = (s) => String(s).replace(/\r\n/g, '\n').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').trim();
const { run } = await loadSandbox();
const bad = [];
let ran = 0;

for (const lecture of writtenLectures()) {
  const markdown = fs.readFileSync(lecture.file, 'utf8');
  for (const example of codeExamples(markdown).carousels) {
    for (const slide of example.slides) {
      if (slide.lang !== 'javascript') continue;
      const where = `${lecture.key}/README.md:${slide.line}`;
      if (!isRunnable('javascript', slide.code)) { bad.push(`${where}: has no Run button (it uses something the browser engine has not: see JS_UNSUPPORTED in lib/practice/runnable.js)`); continue; }
      if (slide.output === null) continue;
      ran++;
      const result = await run(slide.code);
      if (result.error) bad.push(`${where}: stopped with ${result.error}${result.line ? ` (line ${result.line})` : ''}`);
      else if (tidy(result.stdout) !== tidy(slide.output)) bad.push(`${where}: prints\n    ${tidy(result.stdout).split('\n').join('\n    ')}\n  but the lecture shows\n    ${tidy(slide.output).split('\n').join('\n    ')}`);
    }
  }
}

if (bad.length) {
  console.error(`${bad.length} JavaScript example(s) do not run in the browser engine as the lecture shows:`);
  for (const b of bad) console.error(`  - ${b}`);
  process.exit(1);
}
console.log(`check-js-examples: ${ran} JavaScript examples run in the browser engine and print what their lectures show`);
