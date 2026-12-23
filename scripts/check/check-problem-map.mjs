#!/usr/bin/env node
// Checks the practice problem map and the program it is shown in (docs/practice-import/: problem-map.json, problems-by-day.json, sde-program-blueprint.json) against each other and the
// site: every problem has a unique slug, a kind, a status, a difficulty and a topic that has a name; a problem "on the site" is an exercise or quiz the site really has (the page links to it);
// every problem a day sets is in the map; every lecture of the blueprint has its page in content/sde-program. The rules are in scripts/lib/problemMap.mjs. Part of `npm run check`: a link
// that would 404 on /practice/problem-map/ fails the pull request.
import { loadProblemMap, loadProgram, buildProgram, loadCodeSlugs, loadQuizSlugs, validateProblemMap, problemMapStats } from '../lib/problemMap.mjs';

const map = loadProblemMap();
const program = buildProgram(map, loadProgram());
const problems = validateProblemMap(map, { codeSlugs: loadCodeSlugs(), quizSlugs: loadQuizSlugs(), program });
if (problems.length) {
  console.error(`check-problem-map: ${problems.length} problem(s) in docs/practice-import/:\n  ${problems.slice(0, 40).join('\n  ')}${problems.length > 40 ? `\n  ... and ${problems.length - 40} more` : ''}`);
  process.exit(1);
}
const s = problemMapStats(map, program);
console.log(`check-problem-map: ${s.total} problems, ${s.entries} places in ${s.lectures} lectures, ${s.onSite} on the site OK`);
