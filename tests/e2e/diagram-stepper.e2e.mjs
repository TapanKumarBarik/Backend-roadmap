// A lesson diagram you can step through: wide on a wide screen, coloured step by step, and "Present" gives it the whole screen with the same bar.
// Runs against the built site (npm run preview). The diagrams are the tests' own (fixtures/diagrams.mjs, served as a lesson page), not a lesson's: a lesson's diagram
// changes whenever it is edited.
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerApiInProcess, launchBrowser, openPage, openFixtureLesson, lessonWith } from './support.mjs';
import { FIVE_STEPS, WIDE_SEQUENCE } from './fixtures/diagrams.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

async function open(width, height = 1100, markdown = lessonWith(FIVE_STEPS)) {
  const { context, page, goto, problems } = await openFixtureLesson(browser, markdown, { width, height });
  await goto();
  await page.locator('.mermaid-diagram').first().waitFor({ timeout: 30000 });
  await page.locator('.mermaid-diagram .diagram-tools__play').first().waitFor();
  return { context, page, problems };
}
const frame = (page) => page.locator('.mermaid-diagram').first();
const widths = (page, nth = 0) => page.evaluate((n) => {
  const f = document.querySelectorAll('.mermaid-diagram')[n]; const svg = f.querySelector('svg');
  return { frame: Math.round(f.getBoundingClientRect().width), svg: Math.round(svg.getBoundingClientRect().width), natural: Math.round(svg.viewBox.baseVal.width), column: Math.round(document.querySelector('#content').getBoundingClientRect().width) };
}, nth);

test('on a wide screen a wide diagram leaves the reading column and grows; on a laptop it stays in it', async () => {
  // six participants side by side: about 1,250px wide on its own, and not so tall that the window's height decides its size (see diagram-fit.e2e.mjs)
  const wide = await open(2742, 1500, lessonWith(WIDE_SEQUENCE));
  await wide.page.waitForFunction(() => document.querySelector('.mermaid-diagram').getBoundingClientRect().width > 1200, null, { timeout: 8000 });
  const w = await widths(wide.page);
  assert.ok(w.frame > w.column + 300, `frame ${w.frame} against column ${w.column}`);
  assert.ok(w.frame <= 1500, 'never wider than 1500px');
  assert.ok(w.svg > w.natural * 1.1, `the drawing grew: ${w.svg} from ${w.natural}`);
  assert.equal(await wide.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'the page does not scroll sideways');
  await wide.context.close();

  const laptop = await open(1440, 900, lessonWith(WIDE_SEQUENCE));
  const l = await widths(laptop.page);
  assert.ok(Math.abs(l.frame - l.column) <= 1, `on a laptop the frame is the column: ${l.frame} against ${l.column}`);
  await laptop.context.close();
});

test('stepping lights each step in its own colour, with its two participants, and the numbered chips jump to a step', async () => {
  const { context, page, problems } = await open(1440, 900);
  await frame(page).locator('.diagram-tools__play').click();
  const bar = frame(page).locator('.diagram-stepper');
  await bar.waitFor();
  assert.equal(await bar.locator('.diagram-stepper__chip').count(), 5);
  await bar.getByRole('button', { name: 'Previous step' }).click().catch(() => {});
  await bar.locator('.diagram-stepper__chip').first().click();
  const colour = () => page.evaluate(() => document.querySelector('.mermaid-diagram svg').style.getPropertyValue('--sc'));
  assert.equal(await colour(), '#2563eb');
  assert.match(await bar.locator('.diagram-stepper__caption').innerText(), /^Step 1 of 5/);
  await bar.getByRole('button', { name: 'Next step' }).click();
  assert.equal(await colour(), '#7c3aed');
  assert.match(await bar.locator('.diagram-stepper__caption').innerText(), /^Step 2 of 5/);
  assert.ok((await frame(page).locator('svg .is-step-active').count()) > 0, 'the current message is marked');
  assert.ok((await frame(page).locator('svg .is-step-done').count()) > 0, 'earlier ones are dimmed');
  assert.ok((await frame(page).locator('svg .is-step-hidden').count()) > 0, 'later ones are hidden');
  assert.ok((await frame(page).locator('svg .is-actor-on').count()) >= 2, 'the participants in the step are marked');
  await bar.locator('.diagram-stepper__chip').nth(4).click();
  assert.equal(await bar.locator('.diagram-stepper__chip.is-active').innerText(), '5');
  assert.equal(await bar.getByRole('button', { name: 'Next step' }).isDisabled(), true);
  await bar.getByRole('button', { name: 'Exit step-through and show full diagram' }).click();
  assert.equal(await frame(page).locator('svg .is-step-hidden').count(), 0, 'Show all shows everything');
  assert.deepEqual(problems.filter((p) => !/502|Failed to load resource/.test(p)), []);
  await context.close();
});

test('Present opens the diagram full screen, already stepping, fitted to the screen, with the arrow keys; Escape gives everything back', async () => {
  const { context, page } = await open(1440, 900);
  await frame(page).locator('.diagram-tools__play').click();
  await frame(page).locator('.diagram-stepper').waitFor();
  await frame(page).getByRole('button', { name: 'Step through it full screen' }).click();
  const dialog = page.locator('dialog.diagram-viewer');
  await dialog.waitFor();
  assert.ok(await dialog.locator('.diagram-stepper--present').isVisible(), 'the step bar came along');
  assert.equal(await dialog.locator('.diagram-viewer__stage svg').count(), 1, 'the drawing is in the dialog');
  const view = () => page.evaluate(() => {
    const canvas = document.querySelector('.diagram-viewer__canvas').getBoundingClientRect();
    const svg = document.querySelector('dialog.diagram-viewer .diagram-viewer__stage svg');
    const box = svg.getBoundingClientRect();
    const active = svg.querySelector('.is-step-active');
    const a = active && active.getBoundingClientRect();
    const text = [...svg.querySelectorAll('text')].map((t) => parseFloat(getComputedStyle(t).fontSize) * (box.width / svg.viewBox.baseVal.width)).filter((n) => n > 0);
    return { fitsWidth: box.width <= canvas.width + 1, smallestPx: Math.min(...text), activeOnScreen: Boolean(a) && a.top >= canvas.top - 2 && a.bottom <= canvas.bottom + 2 };
  });
  const first = await view();
  assert.ok(first.fitsWidth, 'the drawing fits the width of the screen');
  assert.ok(first.smallestPx >= 9.9, `its text is readable (10px at least), not shrunk to fit the height: ${first.smallestPx.toFixed(1)}px`);
  assert.ok(first.activeOnScreen, 'the step being shown is on screen');
  const before = await dialog.locator('.diagram-stepper__caption').innerText();
  await page.keyboard.press('ArrowRight');
  const after = await dialog.locator('.diagram-stepper__caption').innerText();
  assert.notEqual(after, before, 'the arrow key stepped');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(900);
  assert.ok((await view()).activeOnScreen, 'the view follows the step as it advances');
  const stepAfter = Number((await dialog.locator('.diagram-stepper__caption').innerText()).match(/Step (\d+)/)[1]);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  // The drawing and its bar go back to the lesson on the dialog's close event, a task after the dialog stops being visible: wait for them
  // instead of counting at once (on a busy CI runner the count came back 0, "0 !== 1").
  await frame(page).locator('svg').first().waitFor();
  await frame(page).locator('.diagram-stepper').first().waitFor();
  assert.equal(await frame(page).locator('svg').count(), 1, 'the drawing is back in the lesson');
  assert.equal(await frame(page).locator('.diagram-stepper').count(), 1, 'and so is the bar');
  assert.match(await frame(page).locator('.diagram-stepper__caption').innerText(), new RegExp(`^Step ${stepAfter} of 5`));
  const colours = ['#2563eb', '#7c3aed', '#db2777', '#c2410c', '#047857'];
  assert.equal(await page.evaluate(() => document.querySelector('.mermaid-diagram svg').style.getPropertyValue('--sc')), colours[stepAfter - 1], 'the colour matches the step it was left on');
  await context.close();
});

test('full screen on a diagram that can be stepped offers to step through it, and the language tabs of a lesson have a colour each', async () => {
  const { context, page } = await open(1440, 900);
  await frame(page).getByRole('button', { name: /Open this diagram full screen/ }).click();
  const dialog = page.locator('dialog.diagram-viewer');
  await dialog.waitFor();
  const step = dialog.getByRole('button', { name: /Reveal this diagram one step at a time/ });
  assert.ok(await step.isVisible());
  await step.click();
  assert.ok(await dialog.locator('.diagram-stepper--present').isVisible());
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await context.close();

  const tabs = await openPage(browser, '/backend/17-kafka-and-streaming/00-producer-internals-acks-idempotence-and-partitioning/', { width: 1440, height: 900 });
  await answerApiInProcess(tabs.context, { email: null });
  await tabs.goto();
  await tabs.page.locator('.tab-btn').first().waitFor({ timeout: 30000 });
  const colours = await tabs.page.evaluate(() => [...document.querySelectorAll('.tab-btn')].slice(0, 4).map((b) => getComputedStyle(b).getPropertyValue('--lang').trim()));
  assert.ok(new Set(colours).size >= 2, `different languages, different colours: ${colours}`);
  await tabs.context.close();
});
