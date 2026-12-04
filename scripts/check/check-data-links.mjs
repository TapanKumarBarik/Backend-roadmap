// Every lesson a data file points at must exist. The whiteboard rubric (webapp/public/runner/whiteboard-problems.json) and the
// timed mock questions (design-questions.json) shipped with 25 links to lessons that were never written, because nothing
// checked them; the reader got a "not found" page from a "read this to fix it" hint. This fails the build on any such link.
// It looks at every string of the shape "<area>/.../README.md" in the runner data and in content/practice.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');
const CONTENT = path.join(ROOT, 'content');
const DIRS = [path.join(ROOT, 'webapp/public/runner'), path.join(CONTENT, 'practice')];
const LINK = /"([a-z0-9-]+\/[^"\s]*README\.md)"/g;

function* jsonFiles(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* jsonFiles(full);
    else if (entry.name.endsWith('.json')) yield full;
  }
}

const dead = [];
let seen = 0;
for (const dir of DIRS) {
  for (const file of jsonFiles(dir)) {
    const text = fs.readFileSync(file, 'utf8');
    for (const [, link] of text.matchAll(LINK)) {
      seen++;
      if (!fs.existsSync(path.join(CONTENT, link))) dead.push(`${path.relative(ROOT, file)}: ${link}`);
    }
  }
}

if (dead.length) {
  console.error(`check-data-links: ${dead.length} link(s) to lessons that do not exist:\n  ` + dead.join('\n  '));
  process.exit(1);
}
console.log(`check-data-links: ${seen} lesson links in data files, all exist`);
