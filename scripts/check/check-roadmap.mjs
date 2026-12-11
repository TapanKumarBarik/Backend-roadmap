#!/usr/bin/env node
// Checks content/roadmap.json (the page /roadmap/): every status is a known one, every note fits, and an item that says it is live links to a page that exists. Part of `npm run check`.
import { loadRoadmap, roadmapProblems } from '../lib/roadmapPage.mjs';

const doc = loadRoadmap();
const problems = roadmapProblems(doc);
if (problems.length) {
  console.error(`check-roadmap: ${problems.length} problem(s) in content/roadmap.json:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
const items = doc.releases.flatMap((r) => r.items);
console.log(`check-roadmap: ${items.length} items in ${doc.releases.length} releases, ${items.filter((i) => i.status === 'live').length} live, every live one links to a page OK`);
