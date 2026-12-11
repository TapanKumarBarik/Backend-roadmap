#!/usr/bin/env node
// Checks content/projects.json (the page /projects/): every lesson a step names is a written lesson, every diagram can be drawn, every project has its requirements, its build order,
// at least four checks and a stretch list. The rules are in scripts/lib/projectsPage.mjs. Part of `npm run check`.
import { loadProjects, projectProblems } from '../lib/projectsPage.mjs';

const doc = loadProjects();
const problems = projectProblems(doc);
if (problems.length) {
  console.error(`check-projects: ${problems.length} problem(s) in content/projects.json:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`check-projects: ${doc.projects.length} projects, ${doc.projects.reduce((n, p) => n + p.steps.length, 0)} steps, every lesson written and every diagram drawn OK`);
