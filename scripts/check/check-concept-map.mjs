#!/usr/bin/env node
// Checks content/concept-map.json: every concept is on the map once, joined to another concept, with a lesson that is written (not a placeholder), no connection is repeated or
// loops back on itself, "builds on" has no cycle (a cycle would leave no order to learn in), and every label, summary and reason is the length the page has room for. The rules are
// in webapp/src/lib/conceptMap/graph.js. Part of `npm run check`.
import { loadConceptMap, lessonIsWritten } from '../lib/conceptMapPage.mjs';
import { conceptMapProblems } from '../../webapp/src/lib/conceptMap/graph.js';

const map = loadConceptMap();
const problems = conceptMapProblems(map, lessonIsWritten);
if (problems.length) {
  console.error(`check-concept-map: ${problems.length} problem(s) in content/concept-map.json:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`check-concept-map: ${map.nodes.length} concepts in ${map.groups.length} groups, ${map.edges.length} connections, every lesson written OK`);
