// /ai-concepts/: every concept's demo starts, answers the reader, and the page keeps its own progress. Runs against the built site (npm run preview).
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerApiInProcess, launchBrowser, openPage } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

test('the page has all 22 concepts, each with a live demo, and no errors under the real Content-Security-Policy', async () => {
  const { context, page, goto, problems } = await openPage(browser, '/ai-concepts/', { withCsp: true });
  await answerApiInProcess(context, { email: null }); // the site's top bar asks who is signed in; the static preview has no API to answer (a 404 is a console error)
  await goto();
  await page.locator('.ac-demo.is-live').nth(21).waitFor();
  assert.equal(await page.locator('.ac-concept').count(), 22);
  assert.equal(await page.locator('.ac-concept .ac-demo.is-live').count(), 22, 'every concept demo started');
  assert.equal(await page.locator('#ac-toc-list a').count(), 22);
  assert.deepEqual(problems, []);
  await context.close();
});

test('the demos answer: tokens, attention, the context packer, MCP, evals, LoRA and the harness', async () => {
  const { context, page, goto, problems } = await openPage(browser, '/ai-concepts/');
  await answerApiInProcess(context, { email: null });
  await goto();

  const tok = page.locator('#tokenization');
  await tok.getByRole('button', { name: 'strawberry', exact: true }).click();
  assert.match(await tok.locator('.ac-result').innerText(), /^2 tokens for 10 characters/);
  await tok.locator('textarea').fill('€€€');
  assert.equal(await tok.locator('.ac-chip.is-unknown').count(), 3, 'letters the toy vocabulary lacks are their own pieces');

  const att = page.locator('#attention');
  assert.match(await att.locator('.ac-result').innerText(), /“it” takes \d+% of its information from “animal”/);
  await att.getByRole('checkbox', { name: /Chatbot mode/ }).check();
  await att.getByRole('button', { name: /^The/ }).first().click();
  assert.match(await att.locator('.ac-result').innerText(), /cannot look at words after it/);

  const cx = page.locator('#context-window');
  assert.match(await cx.locator('.ac-result').innerText(), /^Fits\./);
  await cx.locator('select').selectOption('4096');
  assert.match(await cx.locator('.ac-result').innerText(), /^Over by 1,884 tokens/);

  assert.match(await page.locator('#mcp .ac-result').innerText(), /200 custom connections, or 30 pieces/);

  const ev = page.locator('#evals');
  await ev.getByRole('button', { name: 'After the fine-tune' }).click();
  assert.match(await ev.locator('.ac-result').innerText(), /188 of 200 passed, 94%, up from 91%/);
  assert.equal(await ev.locator('.ev-row.is-drop').count(), 1);

  const lora = page.locator('#lora');
  await lora.getByRole('button', { name: 'Rank 2' }).click();
  assert.match(await lora.locator('.ac-result').first().innerText(), /needs 32/);

  const hn = page.locator('#agent-harness');
  await hn.getByRole('button', { name: 'The model keeps asking for tools' }).click();
  for (let i = 0; i < 8; i += 1) { const next = hn.getByRole('button', { name: 'Next step' }); if (await next.isDisabled()) break; await next.click(); }
  assert.match(await hn.locator('.hn-log li').last().innerText(), /Limit reached/);

  assert.deepEqual(problems, []);
  await context.close();
});

test('ticking a concept counts it, and the count survives a reload', async () => {
  const { context, page, goto } = await openPage(browser, '/ai-concepts/');
  await goto();
  await page.locator('#rag .ac-done input').check();
  assert.equal(await page.locator('#ac-progress-n').innerText(), '1 of 22');
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.locator('#ac-progress-n').innerText(), '1 of 22');
  assert.ok(await page.locator('#rag .ac-done input').isChecked());
  await context.close();
});

test('the self-check explains each answer and scores the set', async () => {
  const { context, page, goto } = await openPage(browser, '/ai-concepts/');
  await goto();
  const quiz = page.locator('#ac-quiz');
  await quiz.locator('fieldset').nth(5).getByLabel('30').check();
  assert.match(await quiz.locator('fieldset').nth(5).locator('.ac-quiz__fb').innerText(), /^✓ Right/);
  await quiz.locator('fieldset').nth(0).getByLabel(/learned from your message/).check();
  assert.match(await quiz.locator('fieldset').nth(0).locator('.ac-quiz__fb').innerText(), /^✗ Not quite/);
  assert.match(await quiz.locator('.ac-quiz__result').innerText(), /2 of 8 answered\. 1 right so far/);
  await context.close();
});
