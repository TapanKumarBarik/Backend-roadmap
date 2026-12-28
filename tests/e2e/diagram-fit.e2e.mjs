// A diagram fits the window: a flowchart is drawn no taller than the window leaves room for, so all of it is on screen; a diagram too tall for that (thirteen
// messages of a sequence diagram) keeps its step bar on the screen and the page follows the step; full screen shows the whole drawing. Runs against the built site
// (npm run preview). The diagrams are the tests' own (fixtures/diagrams.mjs, served as a lesson page), not a lesson's: a lesson's diagram changes whenever it is edited
// (these tests used the Redis and WebSocket lessons, and broke when their diagrams were compacted to fit).
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson, lessonWith } from './support.mjs';
import { TALL_FLOWCHART, LONG_SEQUENCE } from './fixtures/diagrams.mjs';
import { DIAGRAMS } from '../../webapp/src/config/diagrams.js';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

async function open(markdown, width, height) {
  const { context, page, goto, problems } = await openFixtureLesson(browser, markdown, { width, height });
  await goto();
  await page.locator('.mermaid-diagram svg').first().waitFor({ timeout: 30000 });
  await page.waitForFunction(() => !document.querySelector('#content code.language-mermaid'), null, { timeout: 30000 });
  await page.locator('.mermaid-diagram .diagram-tools__play').first().waitFor();
  return { context, page, problems };
}
const sizeOf = (page) => page.evaluate(() => {
  const svg = document.querySelector('.mermaid-diagram svg');
  const box = svg.viewBox.baseVal;
  const r = svg.getBoundingClientRect();
  const fonts = [...svg.querySelectorAll('text, .nodeLabel')].map((t) => parseFloat(getComputedStyle(t).fontSize)).filter(Boolean);
  return { width: Math.round(r.width), height: Math.round(r.height), naturalWidth: Math.round(box.width), naturalHeight: Math.round(box.height), smallest: Math.min(...fonts) };
});
// What config/diagrams.js gives a drawing: the window's height less `reserve`, never less than `minHeight`.
const room = (windowHeight) => Math.max(DIAGRAMS.room.minHeight, windowHeight - DIAGRAMS.room.reserve);

test('a flowchart is drawn no taller than the window leaves room for, and a bigger window gives it more', async () => {
  const laptop = await open(lessonWith(TALL_FLOWCHART), 1920, 1000);
  const a = await sizeOf(laptop.page);
  assert.ok(a.naturalHeight > room(1000), `the diagram is taller on its own (${a.naturalHeight}px) than the room (${room(1000)}px), or this test shows nothing`);
  // the room's height, unless its text would then be smaller than the minimum (a drawing may not shrink below that: it runs down the page instead)
  const floor = a.naturalHeight * Math.min(1, DIAGRAMS.minTextPx / a.smallest);
  assert.ok(a.height <= Math.max(room(1000), floor) + 6, `drawn ${a.width} x ${a.height} in a window 1000px high (room ${room(1000)}px, text floor ${Math.round(floor)}px)`);
  assert.ok(a.height < a.naturalHeight, 'and it is not larger than its own size, as it was (1.5 times)');
  assert.equal(await laptop.page.evaluate(() => document.querySelector('.mermaid-diagram').getBoundingClientRect().width <= document.querySelector('#content').getBoundingClientRect().width + 1), true, 'a narrow drawing stays in the reading column');
  await laptop.context.close();

  const big = await open(lessonWith(TALL_FLOWCHART), 3840, 2100);
  const b = await sizeOf(big.page);
  assert.ok(b.height <= room(2100) + 4, `still all on screen: ${b.height}`);
  assert.ok(b.width > a.width * 1.5, `a bigger window gives it more room: ${a.width} then ${b.width}`);
  await big.context.close();
});

test('stepping through a diagram taller than the window: the bar stays on the screen and the page follows the message', async () => {
  const { context, page } = await open(lessonWith(LONG_SEQUENCE), 1920, 1000);
  const frame = page.locator('.mermaid-diagram').first();
  await page.evaluate(() => { const f = document.querySelector('.mermaid-diagram'); document.getElementById('main').scrollBy(0, f.getBoundingClientRect().top - 90); });
  await frame.locator('.diagram-tools__play').click();
  // it plays by itself; take over
  await page.locator('.diagram-stepper__controls button', { hasText: 'Pause' }).click();
  for (let i = 0; i < 8; i += 1) await frame.locator('.diagram-stepper__next').click();
  await page.waitForFunction(() => document.querySelector('.mermaid-diagram .diagram-stepper__caption').textContent.startsWith('Step 9 of'));
  // the page scrolls smoothly; on a slow machine that takes longer than any fixed wait, so wait for the bar to reach the bottom of the window
  await page.waitForFunction(() => { const b = document.querySelector('.mermaid-diagram .diagram-stepper').getBoundingClientRect(); return b.bottom <= innerHeight + 1 && b.top > innerHeight / 2; }, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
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
  const { context, page } = await open(lessonWith(TALL_FLOWCHART), 1920, 1000);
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
  const { context, page } = await open(lessonWith(LONG_SEQUENCE), 1920, 1000);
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
  assert.equal(view.tall, true, 'thirteen messages do not fit one screen at that size, so it scrolls');
  await context.close();
});
