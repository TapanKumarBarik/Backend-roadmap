#!/usr/bin/env node
// Runs every code example of the written SDE Program lectures in each of its languages, on this machine, and compares what it prints with the output the
// lecture shows under it. How each language is run is in site.config.json (sdeProgram.languages[].run; {file} is a temporary file holding the code). A
// language whose command is not installed here is skipped, and said so.
//   npm run sde:examples                       every written lecture
//   npm run sde:examples -- 02-high-level      only the lectures whose folder contains this
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { LANGUAGES, codeExamples, writtenLectures } from '../lib/sdeProgram.mjs';

const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
// The same program under another name on some systems (python is python3 on many Linux machines).
const OTHER_NAMES = { python: ['python3'] };
const tidy = (s) => String(s).replace(/\r\n/g, '\n').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').trim();

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sde-examples-'));
const missing = new Set();
const bad = [];
let ran = 0;

function run(language, code) {
  const file = path.join(dir, `example${language.ext}`);
  fs.writeFileSync(file, code);
  const [command, ...rest] = language.run.map((part) => part.replace('{file}', file));
  for (const name of [command, ...(OTHER_NAMES[command] || [])]) {
    const result = spawnSync(name, rest, { cwd: dir, encoding: 'utf8', timeout: 60000 });
    if (result.error && /** @type {any} */ (result.error).code === 'ENOENT') continue;
    return result;
  }
  return null;
}

for (const lecture of writtenLectures().filter((l) => !only.length || only.some((o) => l.key.includes(o)))) {
  const markdown = fs.readFileSync(lecture.file, 'utf8');
  for (const example of codeExamples(markdown).carousels) {
    for (const slide of example.slides) {
      const language = LANGUAGES.find((l) => l.fence === slide.lang);
      if (!language || slide.output === null) continue;
      const result = run(language, slide.code);
      if (!result) { missing.add(language.run[0]); continue; }
      ran++;
      const where = `${lecture.key}/README.md:${slide.line} (${language.label})`;
      if (result.status !== 0) bad.push(`${where}: exited with ${result.status}\n    ${tidy(result.stderr).split('\n').slice(-3).join('\n    ')}`);
      else if (tidy(result.stdout) !== tidy(slide.output)) bad.push(`${where}: prints\n    ${tidy(result.stdout).split('\n').join('\n    ')}\n  but the lecture shows\n    ${tidy(slide.output).split('\n').join('\n    ')}`);
    }
  }
}
fs.rmSync(dir, { recursive: true, force: true });

for (const command of missing) console.warn(`  skipped: "${command}" is not installed here, so its examples were not run`);
if (bad.length) {
  console.error(`${bad.length} example(s) do not print what their lecture shows:`);
  for (const b of bad) console.error(`  - ${b}`);
  process.exit(1);
}
console.log(`sde:examples: ran ${ran} examples; each printed exactly what its lecture shows`);
