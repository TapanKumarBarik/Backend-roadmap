// A diagram fits the window: a flowchart is drawn no taller than the window leaves room for, so all of it is on screen; a diagram too tall for that (twelve messages
// of a sequence diagram) keeps its step bar on the screen and the page follows the step; full screen shows the whole drawing. Runs against the built site (npm run preview).
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerApiInProcess, launchBrowser, openPage } from './support.mjs';

const REDIS = '/backend/05-caching-and-performance/02-cache-eviction-and-invalidation/'; // a 679 x 940 flowchart; it was drawn 1,409px tall
const SOCKETS = '/backend/06-background-processing-and-realtime/07-websockets-and-server-sent-events/'; // a sequence diagram of twelve messages, 1,506px tall
let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

async function open(url, width, height) {
  const { context, page, goto, problems } = await openPage(browser, url, { width, height });
  await answerApiInProcess(context, { email: null });
  await goto();
  await page.locator('.mermaid-diagram svg').first().waitFor({ timeout: 30000 });
  await page.waitForFunction(() => !document.querySelector('#content code.language-mermaid'), null, { timeout: 30000 });
  await page.locator('.mermaid-diagram .diagram-tools__play').first().waitFor();
  return { context, page, problems };
}
const firstSize = (page) => page.evaluate(() => {
  const svg = document.querySelector('.mermaid-diagram svg');
  const box = svg.viewBox.baseVal;
  const r = svg.getBoundingClientRect();
  return { width: Math.round(r.width), height: Math.round(r.height), naturalWidth: Math.round(box.width), naturalHeight: Math.round(box.height) };
});

test('a flowchart is drawn no taller than the window leaves room for, and a bigger window gives it more', async () => {
  const laptop = await open(REDIS, 1920, 1000);
  const a = await firstSize(laptop.page);
  // 1000 less the 300px reserved is 700; the text may not shrink below 12px (0.75 of its 16px), which is 705
  assert.ok(a.height <= 710, `drawn ${a.width} x ${a.height} in a window 1000px high (it is ${a.naturalHeight} tall on its own)`);
  assert.ok(a.height < a.naturalHeight, 'and it is not larger than its own size, as it was (1.5 times)');
  assert.equal(await laptop.page.evaluate(() => document.querySelector('.mermaid-diagram').getBoundingClientRect().width <= document.querySelector('#content').getBoundingClientRect().width + 1), true, 'a narrow drawing stays in the reading column');
  await laptop.context.close();

  const big = await open(REDIS, 3840, 2100);
  const b = await firstSize(big.page);
  assert.ok(b.height <= 2100 - 300 + 4, `still all on screen: ${b.height}`);
  assert.ok(b.width > a.width * 1.8, `a bigger window gives it more room: ${a.width} then ${b.width}`);
  await big.context.close();
});

test('stepping through a diagram taller than the window: the bar stays on the screen and the page follows the message', async () => {
  const { context, page } = await open(SOCKETS, 1920, 1000);
  const frame = page.locator('.mermaid-diagram').first();
  await page.evaluate(() => { const f = document.querySelector('.mermaid-diagram'); document.getElementById('main').scrollBy(0, f.getBoundingClientRect().top - 90); });
  await frame.locator('.diagram-tools__play').click();
  // it plays by itself; take over
  await page.locator('.diagram-stepper__controls button', { hasText: 'Pause' }).click();
  for (let i = 0; i < 8; i += 1) await frame.locator('.diagram-stepper__next').click();
  await page.waitForFunction(() => document.querySelector('.mermaid-diagram .diagram-stepper__caption').textContent.startsWith('Step 9 of'));
  await page.waitForTimeout(1200); // the page scrolls smoothly
  const seen = await page.evaluate(() => {
    const message = document.querySelector('.mermaid-diagram svg .is-step-active').getBoundingClientRect();
    const bar = document.querySelector('.mermaid-diagram .diagram-stepper').getBoundingClientRect();
    const top = document.getElementById('main').getBoundingClientRect().top;
    return { messageTop: Math.round(message.top), messageBottom: Math.round(message.bottom), barTop: Math.round(bar.top), barBottom: Math.round(bar.bottom), top: Math.round(top), height: innerHeight, frame: document.querySelector('.mermaid-diagram svg').getBoundingClientRect().height };
  });
  assert.ok(seen.frame > seen.height - 300, `the drawing is taller than the room (${seen.frame}px), so the page has to scroll`);
  assert.ok(seen.barBottom <= seen.height + 1 && seen.barTop > seen.height / 2, `the bar is stuck to the bottom of the window: ${seen.barTop} to ${seen.barBottom} of ${seen.height}`);
  assert.ok(seen.messageTop >= seen.top && seen.messageBottom <= seen.barTop, `the message of step 9 is on screen above the bar: ${seen.messageTop} to ${seen.messageBottom}, bar at ${seen.barTop}`);
  // stepping back to the first message brings the page back to it
  await frame.locator('.diagram-stepper__chip').first().click();
  await page.waitForTimeout(1200);
  const first = await page.evaluate(() => { const m = document.querySelector('.mermaid-diagram svg .is-step-active').getBoundingClientRect(); const b = document.querySelector('.mermaid-diagram .diagram-stepper').getBoundingClientRect(); return m.top >= 0 && m.bottom <= b.top; });
  assert.equal(first, true, 'step 1 is on screen too');
  await context.close();
});

test('full screen shows all of a flowchart, as large as the screen allows, with a step bar that leaves it room', async () => {
  const { context, page } = await open(REDIS, 1920, 1000);
  const frame = page.locator('.mermaid-diagram').first();
  await frame.locator('.diagram-tools__play').click();
  await frame.locator('.diagram-stepper__present').click();
  await page.locator('dialog.diagram-viewer[open]').waitFor();
  await page.waitForTimeout(600);
  const view = await page.evaluate(() => {
    const canvas = document.querySelector('dialog.diagram-viewer .diagram-viewer__canvas');
    const bar = document.querySelector('dialog.diagram-viewer .diagram-stepper').getBoundingClientRect();
    return { scrollH: canvas.scrollHeight, clientH: canvas.clientHeight, scrollW: canvas.scrollWidth, clientW: canvas.clientWidth, bar: Math.round(bar.height), zoom: parseInt(document.querySelector('dialog.diagram-viewer .diagram-viewer__zoom').textContent, 10) };
  });
  assert.ok(view.scrollH <= view.clientH + 1 && view.scrollW <= view.clientW + 1, `nothing to scroll to: ${JSON.stringify(view)}`);
  assert.ok(view.zoom >= 70, `and not shrunk to nothing: ${view.zoom}%`);
  assert.ok(view.bar <= 140, `the step bar is ${view.bar}px tall (it was 215px)`);
  await context.close();
});

test('full screen on a diagram too tall for that keeps its text at 10px and scrolls to the step', async () => {
  const { context, page } = await open(SOCKETS, 1920, 1000);
  const frame = page.locator('.mermaid-diagram').first();
  await frame.locator('.diagram-tools__play').click();
  await frame.locator('.diagram-stepper__present').click();
  await page.locator('dialog.diagram-viewer[open]').waitFor();
  await page.waitForTimeout(600);
  const view = await page.evaluate(() => {
    const canvas = document.querySelector('dialog.diagram-viewer .diagram-viewer__canvas');
    const svg = canvas.querySelector('svg');
    const fonts = [...svg.querySelectorAll('text')].map((t) => parseFloat(getComputedStyle(t).fontSize)).filter(Boolean);
    const zoom = parseInt(document.querySelector('dialog.diagram-viewer .diagram-viewer__zoom').textContent, 10) / 100;
    return { smallest: Math.min(...fonts) * zoom, tall: canvas.scrollHeight > canvas.clientHeight + 1 };
  });
  assert.ok(view.smallest >= 9.9, `its smallest text is ${view.smallest.toFixed(1)}px`);
  assert.equal(view.tall, true, 'twelve messages do not fit one screen at that size, so it scrolls');
  await context.close();
});
