// The stress test on the System Design Whiteboard: a drawn design is run through scenarios, the board shows the flow, and changing an instance re-scores it.
// Runs against the built site (npm run preview).
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerApiInProcess, launchBrowser, openPage } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const KEY = 'docs.whiteboard.wb-url-shortener';
const n = (id, kind, label, x, y, replicas) => ({ id, kind, label, x, y, replicas });
const e = (id, from, to, kind) => ({ id, from, to, kind });
// Two load balancers, four services, a cache beside the database, a replica for reads: it survives a normal peak but not a 3x launch.
const LEAN = {
  nodes: [n('c', 'client', 'Client', 10, 150), n('lb', 'lb', 'LB', 150, 150, 2), n('s', 'service', 'Service', 290, 150, 4), n('k', 'cache', 'Cache', 450, 40), n('d', 'db', 'Database', 450, 150), n('r', 'replica', 'Replica', 450, 260)],
  edges: [e('1', 'c', 'lb', 'sync'), e('2', 'lb', 's', 'sync'), e('3', 's', 'k', 'read'), e('4', 's', 'd', 'write'), e('5', 's', 'r', 'read')]
};

async function open(model) {
  const { context, page, goto, problems } = await openPage(browser, '/practice/whiteboard/', { width: 1300, height: 1200 });
  await answerApiInProcess(context, { email: null });
  if (model) await context.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch { /* blocked */ } }, [KEY, JSON.stringify(model)]);
  await goto();
  return { context, page, problems };
}
const score = async (page) => Number((await page.locator('.st-score').getAttribute('aria-label')).match(/Score (\d+)/)[1]);
const node = (page, label) => page.locator('g:has(> rect.wb-node)', { hasText: label }).first();

test('the first design (a client, a service and a database) fails its normal peak, and the panel says what to fix first', async () => {
  const { context, page, problems } = await open();
  await page.getByRole('button', { name: 'Stress test', exact: true }).click();
  await page.locator('.st-score').waitFor();
  assert.ok((await score(page)) < 40, 'a single service cannot carry the peak');
  assert.equal(await page.locator('.st-chip').count(), 4, 'scenarios about a cache or a load balancer are skipped when the design has none');
  assert.match(await node(page, 'Service').textContent(), /240%/);
  assert.match(await page.locator('.st-fix').innerText(), /normal peak/);
  assert.match(await page.locator('.st-fix').innerText(), /instances/);
  assert.equal(await page.locator('.st-card.is-skipped').count(), 3);
  assert.deepEqual(problems.filter((p) => !/502|Failed to load resource/.test(p)), []);
  await context.close();
});

test('flowing dots are drawn along the busy arrows, and a scenario changes what the board shows', async () => {
  const { context, page } = await open(LEAN);
  await page.getByRole('button', { name: 'Stress test', exact: true }).click();
  await page.locator('.st-score').waitFor();
  assert.ok((await page.locator('circle.wb-dot').count()) > 0, 'the traffic moves');
  await page.getByRole('button', { name: /The database fails/ }).first().click();
  assert.match(await node(page, 'Database').textContent(), /DOWN/);
  assert.equal(await page.locator('.wb-cross').count(), 1, 'the failed box is crossed out');
  await page.getByRole('button', { name: /The cache server dies/ }).first().click();
  assert.match(await node(page, 'Replica').textContent(), /1[0-9]{2}%|[2-9][0-9]{2}%/, 'without the cache, the replica is over its capacity');
  await context.close();
});

test('adding instances re-scores the design at once: four services fail a 3x launch, eight hold it', async () => {
  const { context, page } = await open(LEAN);
  await page.getByRole('button', { name: 'Stress test', exact: true }).click();
  await page.locator('.st-score').waitFor();
  const before = await score(page);
  const launch = page.getByRole('button', { name: /Launch day/ }).first();
  assert.match(await launch.getAttribute('class'), /is-down/);
  await node(page, 'Service').click();
  for (let i = 0; i < 4; i += 1) await page.getByRole('button', { name: 'One more instance' }).click();
  assert.match(await page.locator('.wb-stepper output').innerText(), /^8 instances/);
  assert.match(await launch.getAttribute('class'), /is-pass/);
  assert.ok((await score(page)) > before);
  await context.close();
});

test('an arrow can be changed to carry something else, and the instance count is kept when the design is saved', async () => {
  const { context, page } = await open(LEAN);
  await node(page, 'Service').click();
  await page.getByRole('button', { name: 'One more instance' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  assert.equal(saved.nodes.find((x) => x.id === 's').replicas, 5);
  await page.locator('g:has(> path[id="wb-path-5"])').locator('text').click();
  await page.locator('.wb-inspector select').selectOption('async');
  assert.match((await page.locator('path#wb-path-5').getAttribute('stroke-dasharray')) || '', /5/);
  await context.close();
});

test('the scenarios can be played, and the result can be copied', async () => {
  const { context, page } = await open(LEAN);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.getByRole('button', { name: 'Stress test', exact: true }).click();
  await page.locator('.st-score').waitFor();
  await page.getByRole('button', { name: 'Play the scenarios' }).click();
  await page.waitForFunction(() => document.querySelector('.st-chip.is-active') && !/normal peak/i.test(document.querySelector('.st-chip.is-active').textContent), null, { timeout: 8000 });
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.getByRole('button', { name: 'Copy my result' }).click();
  assert.match(await page.locator('.st-note').innerText(), /Copied|scored/);
  await context.close();
});
