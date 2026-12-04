import fs from 'node:fs';
import path from 'node:path';
import { extractAllLessonCards } from '../lib/lessonCards.mjs';

const { modules, stats, outputPath } = extractAllLessonCards();
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify({ modules }));
console.log(`Wrote ${outputPath} (${stats.totalCards} cards across ${stats.moduleCount} modules)`);
