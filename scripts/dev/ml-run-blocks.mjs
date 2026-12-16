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
const blocks = page.locator('#content .codeblock').filter({ has: page.getByRole('button', { name: 'Run' }) });
const count = await blocks.count();
console.log('runnable blocks:', count);
for (let i = 0; i < count; i++) {
  const block = blocks.nth(i);
  await block.scrollIntoViewIfNeeded();
  const code = (await block.locator('pre').first().innerText()).replace(/\r/g, '');
  const started = Date.now();
  await block.getByRole('button', { name: 'Run' }).click();
  await page.waitForFunction((idx) => {
    const b = [...document.querySelectorAll('#content .codeblock')].filter((x) => [...x.querySelectorAll('button')].some((y) => /Run|Running|Stopped/.test(y.textContent)))[idx];
    return b && !/Running/.test(b.innerText) && b.parentElement.innerText.length > 0 && /\n/.test(b.parentElement.querySelector('.cb-out, .run-output, output, pre + div')?.innerText || b.innerText + 'x\n');
  }, i, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const all = await block.evaluate((el) => (el.parentElement?.innerText || '') + '\n' + el.innerText);
  console.log(`--- block ${i}: starts "${code.slice(0, 70).replace(/\n/g, ' | ')}" (${seconds}s incl. 2.5s wait)`);
  const expected = expectedFiles[i] ? normalise(fs.readFileSync(expectedFiles[i], 'utf8')) : null;
  if (expected) console.log('  whole expected output appears:', normalise(all).includes(expected));
  else console.log('  page text after run (tail):', normalise(all).slice(-300).replace(/\n/g, ' | '));
  console.log('  error text:', /Traceback|Stopped|Error/.test(all) ? 'YES' : 'no');
}
await context.close();
await browser.close();
