// The practice content (content/practice): quizzes, exercises, interview preparation (concepts and coding questions) and coding
// problems to solve in the browser, each a JSON file named by its slug. They are content, reviewed in git like a lesson; what people do with them (attempts,
// submissions) is data in the database. This reads and validates them, and produces the file the API serves them from
// (api/generated/practice-content.json), because a Pages Function cannot read the repository when it runs.
import fs from 'node:fs';
import path from 'node:path';

import {
  DIFFICULTIES, QUESTION_TYPES, INTERVIEW_SECTIONS, FOLDERS, SQL_DATA_FOLDER,
  quizProblems, exerciseProblems, interviewProblems, codeProblems, planProblems, relatedSlugs
} from '../../webapp/src/lib/practice/validate.js';
import game from '../../game.config.json' with { type: 'json' };

export { DIFFICULTIES, QUESTION_TYPES, INTERVIEW_SECTIONS, quizProblems, codeProblems, planProblems };

/**
 * Reads every practice file under `contentDir`. Returns { content, problems }: content is { quizzes, exercises, interview, code, sqlData },
 * each { slug: definition } with keys in a fixed order (so the generated file is stable; sqlData is { dataset: the SQL that creates and fills its tables }),
 * and problems lists everything wrong, including a `module` that names a lesson that is not there and a SQL problem whose dataset is not there.
 */
export function loadPractice(contentDir) {
  const content = { quizzes: {}, exercises: {}, interview: {}, code: {}, plans: {}, sqlData: {} };
  const problems = [];
  const files = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []);
  const read = (file) => {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (err) { problems.push(`${path.relative(contentDir, file)}: ${err.message}`); return null; }
  };
  const lessonExists = (module) => !module || fs.existsSync(path.join(contentDir, module));

  for (const [kind, folder] of Object.entries(FOLDERS)) {
    const dir = path.join(contentDir, folder);
    for (const file of files(dir)) {
      const slug = file.slice(0, -'.json'.length);
      const item = read(path.join(dir, file));
      if (!item) continue;
      const found = { quizzes: quizProblems, exercises: exerciseProblems, interview: interviewProblems, code: codeProblems, plans: planProblems }[kind];
      problems.push(...found(slug, item));
      if (!lessonExists(item.module)) problems.push(`${kind} ${slug}: module "${item.module}" is not a lesson`);
      content[kind][slug] = item;
    }
  }
  const dataDir = path.join(contentDir, SQL_DATA_FOLDER);
  for (const file of (fs.existsSync(dataDir) ? fs.readdirSync(dataDir).filter((f) => f.endsWith('.sql')).sort() : [])) {
    content.sqlData[file.slice(0, -'.sql'.length)] = fs.readFileSync(path.join(dataDir, file), 'utf8').replace(/\r\n/g, '\n');
  }
  for (const [slug, problem] of Object.entries(content.code)) {
    if (problem.language === 'sql' && !(problem.dataset in content.sqlData)) problems.push(`code ${slug}: dataset "${problem.dataset}" is not in ${SQL_DATA_FOLDER}/`);
    for (const other of relatedSlugs(problem.related)) if (!(other in content.code)) problems.push(`code ${slug}: related "${other}" is not a coding problem`);
  }
  // what a study plan asks for must be there: a lesson (a file), a coding problem, a quiz, the track of a mock interview
  const tracks = new Set(game.mock.tracks.map((t) => t.id));
  const exists = { lesson: (ref) => fs.existsSync(path.join(contentDir, ref)), code: (ref) => ref in content.code, quiz: (ref) => ref in content.quizzes, mock: (ref) => tracks.has(ref) };
  for (const [slug, plan] of Object.entries(content.plans)) {
    (plan.days || []).forEach((day, i) => (day.items || []).forEach((item) => {
      if (exists[item.kind] && !exists[item.kind](item.ref)) problems.push(`plan ${slug}, day ${i + 1}: ${item.kind} "${item.ref}" is not there`);
    }));
  }
  for (const kind of Object.keys(content)) content[kind] = Object.fromEntries(Object.entries(content[kind]).sort(([a], [b]) => a.localeCompare(b)));
  return { content, problems };
}

/** The text of api/generated/practice-content.json for this content. */
export const generatedText = (content) => `${JSON.stringify(content, null, 1)}\n`;

/**
 * The text of api/generated/practice-content.mjs: the same data as ONE string that the module parses when it starts. The Pages Functions import
 * this file, not the JSON. Why: wrangler bundles an imported JSON file as an indented JavaScript object literal, a third larger than the file, and
 * Cloudflare refuses a Function over 25 MiB uncompressed (the deploy of d9320411 failed on it); a string literal is copied as it is.
 * Only the backslash, the single quote and the two line separators need escaping in a single-quoted literal; JSON has no other raw control characters.
 */
export const generatedModuleText = (content) => {
  const literal = JSON.stringify(content).replace(/[\\']/g, '\\$&').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `// Generated by \`npm run practice:build\`, with the data of practice-content.json. Do not edit.\n// The Pages Functions import this file; see generatedModuleText in scripts/lib/practice.mjs for why it is not the JSON.\nexport default JSON.parse('${literal}');\n`;
};
