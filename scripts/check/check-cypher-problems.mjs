import fs from 'node:fs';
import path from 'node:path';
import { CONTENT_ROOT, ROOT } from '../lib/config.mjs';
import { loadPractice } from '../lib/practice.mjs';
import { runCypher } from '../../webapp/src/lib/practice/cypherEngine.js';
import { compareResults } from '../../webapp/src/lib/practice/sqlCompare.js';

const writeExpected = process.argv.includes('--write-expected');
const graph = JSON.parse(fs.readFileSync(path.join(ROOT, 'webapp', 'public', 'runner', 'openalex-graph.json'), 'utf8'));
const { content, problems: loadProblems } = loadPractice(CONTENT_ROOT);
const slugs = Object.keys(content.code).filter((s) => content.code[s].language === 'cypher');

const failures = [...loadProblems.filter((p) => !writeExpected || !p.includes(': expected'))];

for (const slug of slugs) {
  const prob = content.code[slug];
  const res = runCypher(graph, prob.solution);
  if (res.error) {
    failures.push(`code ${slug}: solution error: ${res.error}`);
    continue;
  }
  const table = { columns: res.columns, rows: res.rows };
  if (writeExpected) {
    const file = path.join(CONTENT_ROOT, 'practice', 'code', `${slug}.json`);
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    raw.expected = [table];
    fs.writeFileSync(file, `${JSON.stringify(raw, null, 2)}\n`, 'utf8');
    continue;
  }
  const expected = (prob.expected && prob.expected[0]) || { columns: [], rows: [] };
  const verdict = compareResults(res, expected, { orderMatters: !!prob.orderMatters });
  if (!verdict.ok) failures.push(`code ${slug}: ${verdict.message}`);
}

if (failures.length) {
  console.error(`check-cypher-problems: ${failures.length} problem(s):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`ok: ${slugs.length} Cypher practice problem(s) verified`);
