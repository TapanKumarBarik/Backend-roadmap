import { extractAllLessonCards } from '../lib/lessonCards.mjs';

const { problems, stats } = extractAllLessonCards();
if (problems.length > 0) {
  console.error(`check-lesson-cards: ${problems.length} problem(s):`);
  for (const p of problems.slice(0, 20)) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`ok: ${stats.totalCards} lesson flash cards across ${stats.moduleCount} modules`);
