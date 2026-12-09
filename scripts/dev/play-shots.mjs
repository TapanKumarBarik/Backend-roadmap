// Opens an SDE lecture the way a reader would, waits for each interactive piece (lib/play) to mount, clicks it a few times, and saves a screenshot of the piece at rest
// and after the clicks, in light or dark and at any width. Prints what mounted and anything the browser objected to. The quick check for a lecture's pieces: it needs
// only the dev server (`npm run dev --workspace webapp -- --port 5190`), not a build.
//
//   node scripts/dev/play-shots.mjs 03-bit-manipulation-2
//   node scripts/dev/play-shots.mjs 01-introduction-to-sorting --theme dark --width 390 --only lowest-bit,bit-counter --base http://localhost:5190
//
// Pictures go to _work_files_ignore/play-shots/ (not committed).
/* global document, innerWidth -- these run inside the page, in page.evaluate */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const lecture = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!lecture) { console.error('usage: node scripts/dev/play-shots.mjs <lecture-folder> [--theme light|dark] [--width 1440] [--only a,b] [--base http://localhost:5190]'); process.exit(1); }
const theme = flag('theme', 'light');
const width = Number(flag('width', '1440'));
const only = flag('only', '').split(',').filter(Boolean);
process.env.BASE = flag('base', process.env.BASE || 'http://localhost:5190');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { BASE, launchBrowser, openPage, answerApiInProcess } = await import(pathToFileURL(path.join(root, 'tests', 'e2e', 'support.mjs')).href);

// the lecture's folder is unique across the program's tracks, so the track it is in is looked up
const programRoot = path.join(root, 'content', 'sde-program');
const trackFolder = fs.readdirSync(programRoot).find((track) => fs.existsSync(path.join(programRoot, track, lecture, 'README.md')));
if (!trackFolder) { console.error(`no lecture folder called ${lecture} in any track of content/sde-program`); process.exit(1); }
const out = path.join(root, '_work_files_ignore', 'play-shots');
fs.mkdirSync(out, { recursive: true });

// what to do to each piece before the second picture: the clicks a reader would make first
const next = async (figure, times) => { for (let i = 0; i < times; i += 1) { const button = figure.getByRole('button', { name: /Next/ }); if (await button.isDisabled()) return; await button.click(); } }; // a piece with fewer steps than clicks just stops at its last one
const ACTIONS = {
  'bit-toggler': async (f) => { await f.locator('.bt__op', { hasText: 'A ^ B' }).click(); await f.locator('button.bt__bit').first().click(); },
  'mod-clock': async (f) => { await f.locator('input[type=range]').nth(1).fill('50'); },
  'work-budget': async (f) => { await f.locator('input[type=range]').fill('12'); },
  'lowest-bit': async (f) => { await f.locator('button.bt__bit').nth(3).click(); },
  doors: async (f) => { await next(f, 6); await f.locator('.dr__door').nth(35).hover(); },
  'prime-test': async (f) => { await next(f, 3); },
  'sort-lab': async (f) => { await f.getByRole('button', { name: 'Insertion' }).click(); await next(f, 9); },
  'comparator-lab': async (f) => { await f.getByRole('button', { name: 'a + b beats b + a' }).click(); },
  'dutch-flag': async (f) => { await next(f, 3); }
};

const browser = await launchBrowser();
const { context, page } = await openPage(browser, '/', { width, height: 900, withCsp: false });
await answerApiInProcess(context, {});
await page.addInitScript((t) => { try { localStorage.setItem('theme', t); } catch { /* the page still opens */ } }, theme);
const problems = [];
page.on('pageerror', (e) => problems.push(`pageerror: ${e}`));
page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
await page.goto(`${BASE}/sde-program/${trackFolder}/${lecture}/`, { waitUntil: 'networkidle' });
await page.locator('#content h2').first().waitFor();
if (theme === 'dark') await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
const names = await page.evaluate(() => [.../** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.lec-play'))].map((f) => f.dataset.play));
console.log(`${lecture}: ${names.length} piece(s): ${names.join(', ') || 'none'}`);
for (const name of names.filter((n) => !only.length || only.includes(n))) {
  const figure = page.locator(`.lec-play[data-play="${name}"]`);
  await figure.scrollIntoViewIfNeeded();
  const mounted = await page.waitForFunction((n) => /** @type {HTMLElement | null} */ (document.querySelector(`.lec-play[data-play="${n}"]`))?.dataset.mounted === 'yes', name, { timeout: 8000 }).then(() => true, () => false);
  await page.waitForTimeout(400);
  const base = `${trackFolder.slice(0, 2)}-${lecture.slice(0, 2)}-${theme}-${width}-${name}`;
  await figure.screenshot({ path: path.join(out, `${base}-1.png`) });
  if (ACTIONS[name]) await ACTIONS[name](figure); else if (await figure.getByRole('button', { name: /Next/ }).count()) await next(figure, 3);
  await page.waitForTimeout(500);
  await figure.screenshot({ path: path.join(out, `${base}-2.png`) });
  const box = await figure.boundingBox();
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  console.log(`  ${name}: ${mounted ? 'mounted' : 'NOT MOUNTED'}, ${Math.round(box.width)}x${Math.round(box.height)}${sideways ? ', THE PAGE SCROLLS SIDEWAYS' : ''}`);
}
console.log(problems.length ? `problems:\n  ${problems.join('\n  ')}` : 'problems: none');
console.log(`pictures: ${out}`);
await browser.close();
process.exit(problems.length ? 1 : 0);
