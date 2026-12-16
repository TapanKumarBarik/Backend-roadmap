/* global document */
// usage: BASE=http://localhost:4173 LESSON=/ml/<track>/<module>/ node scripts/dev/ml-run-blocks.mjs   clicks every Run button of the lesson, prints the start of the code and what it printed (EXPECT=a.out.txt,b.out.txt compares with captured output)
process.env.BASE = process.env.BASE || 'http://localhost:4173';
const { BASE, launchBrowser, openPage, answerApiInProcess } = await import('../../tests/e2e/support.mjs');
const fs = await import('node:fs');
const lesson = process.env.LESSON || '/ml/03-linear-models-and-svm/00-ordinary-least-squares-and-normal-equation/';
const expectedFiles = (process.env.EXPECT || '').split(',').filter(Boolean);
const normalise = (x) => x.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n+/g, '\n').trim();
const browser = await launchBrowser();
const { context, page } = await openPage(browser, '/', { width: 1280, height: 1000, withCsp: BASE.includes('4180') });
await answerApiInProcess(context, {});
await page.goto(`${BASE}${lesson}`, { waitUntil: 'networkidle' });
await page.locator('#content h2').first().waitFor();
// the answers sit in closed <details> folds, whose buttons the role queries cannot see: open them first
await page.evaluate(() => document.querySelectorAll('#content details').forEach((d) => d.setAttribute('open', '')));
const blocks = page.locator('#content .codeblock').filter({ has: page.getByRole('button', { name: 'Run' }) });
const count = await blocks.count();
console.log('runnable blocks:', count);
for (let i = 0; i < count; i++) {
  const block = blocks.nth(i);
  await block.scrollIntoViewIfNeeded();
  const code = (await block.locator('pre').first().innerText()).replace(/\r/g, '');
  const started = Date.now();
  await block.getByRole('button', { name: 'Run' }).click();
  // done when the button reads "Run" again (while it works it reads "Running…"); 60 s is far beyond the 10 s limit the page enforces
  await page.waitForTimeout(300);
  let finished = false;
  for (let k = 0; k < 120; k++) {
    const label = await block.evaluate((el) => [...el.querySelectorAll('button')].map((b) => b.textContent.trim()).join('|'));
    if (!/Running/.test(label)) { finished = true; break; }
    await page.waitForTimeout(500);
  }
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  // the block's own text: the code, then "OUTPUT", then what the program printed; judge only the part after OUTPUT
  const own = await block.evaluate((el) => el.innerText);
  const printed = own.includes('OUTPUT') ? own.slice(own.indexOf('OUTPUT') + 6).replace(/^\s*Clear\s*/, '') : '';
  console.log(`--- block ${i}: starts "${code.slice(0, 70).replace(/\n/g, ' | ')}" (${seconds}s, finished: ${finished}; the first run includes starting Python)`);
  const expected = expectedFiles[i] ? normalise(fs.readFileSync(expectedFiles[i], 'utf8')) : null;
  if (expected) console.log('  whole expected output appears:', normalise(printed).includes(expected));
  else console.log('  printed (tail):', normalise(printed).slice(-300).replace(/\n/g, ' | '));
  console.log('  traceback or stopped message:', /Traceback|Stopped|took too long|\bError:/.test(printed) ? 'YES' : 'no');
}
await context.close();
await browser.close();
