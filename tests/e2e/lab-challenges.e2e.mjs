import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE, launchBrowser } from './support.mjs';
import { LABS } from '../../webapp/src/config/labCatalog.js';
import { CHALLENGES, SOLVED } from '../../webapp/src/config/labChallenges.js';

// Drive the simulator controls and verify the two checkpoints independently.
const routes = {
  'page-load-latency': [['#ll-stack=quic'], ['#ll-conn=open']],
  subnet: [['#cidr=10.0.5.40/29', '#calc button'], ['#cidr=10.0.5.48/29', '#calc button']],
  'tcp-congestion': [['#tc-loss=5'], ['#tc-algo=tahoe']],
  'rate-limiting': [['#rl-burst=3'], ['#rl-rate=20', '#rl-burst=30']],
  'websocket-scaling': [['#ws-input-fd=262144'], ['#ws-input-fd=1048576']],
  'consistent-hashing': [['#hr-vnodes=15'], ['#hr-nodes-group input >> nth=1']],
  'vector-clocks': [['#vc-scenarios button >> nth=1', '#vc-btn-event-b'], ['#vc-btn-send-ab']],
  'raft-consensus': [['#raft-btn-crash'], ['#raft-btn-election']],
  'event-streaming': [['#stream-btn-stop-lag'], ['#stream-btn-restart-drain']],
  'distributed-transactions': [['#distxt-mode-pills button >> nth=0'], ['#distxt-mode-pills button >> nth=1']],
  'bloom-filter': [['#bf-key-input=alpha', '#bf-insert-form button', '#bf-key-input=beta', '#bf-insert-form button'], ['#bf-query-input=absent', '#bf-query-form button']],
  'sql-optimizer': [['#sql-btn-disable-all'], ['#sql-query-pills button >> nth=2', '#sql-btn-enable-all']],
  'db-isolation': [['#dbi-scenarios button >> nth=0', '#dbi-levels button >> nth=0'], ['#dbi-levels button >> nth=1']],
  'caching-strategies': [['#cache-btn-herd'], ['#cache-btn-coalesce']],
  'system-design-estimator': [['#est-input-replication=5'], ['#est-input-peak-multiplier=5']],
  'lld-studio': [['#lld-preset-pills button >> nth=3'], ['.lld-lang-tab >> nth=3']],
  'auth-playground': [['.lx-seg-btn >> nth=2', '#rbac-rtenant=globex'], ['#rbac-rtenant=acme', '#rbac-action=read']],
  'linux-shell': [['#lx-missions .lx-mini-btn >> nth=0'], ['#lx-missions .lx-mini-btn >> nth=1']],
  'k8s-debugger': [['#k8s-missions .lx-mini-btn >> nth=0'], ['#k8s-missions .lx-mini-btn >> nth=1']],
  'incident-debugger': [['#inc-diagnostics-list button >> nth=0', '#inc-diagnostics-list button >> nth=1'], ['#inc-mitigations-list button >> nth=0']]
};

async function operate(page, action) {
  const match = action.match(/^(#[\w-]+)=(.+)$/);
  if (!match) return page.locator(action).click();
  const [, selector, value] = match;
  const control = page.locator(selector);
  if (await control.evaluate(el => el.tagName === 'SELECT')) return control.selectOption(value);
  await control.fill(value);
}

test('each lab challenge can be solved from the simulator', async (t) => {
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: process.env.PHONE_LABS ? 390 : 1280, height: 900 }, colorScheme: process.env.PHONE_LABS ? 'dark' : 'light', reducedMotion: 'reduce' });
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const { id } of LABS) {
    await t.test(id, async () => {
      await page.goto(BASE + '/tools/' + id + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
      const mission = page.locator('.mission');
      await mission.waitFor();
      assert.equal(await mission.getAttribute('data-step'), '1');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'layout fits');
      await mission.getByText('Hint', { exact: true }).click();
      assert.ok(await mission.locator('.mission-help').isVisible());
      await mission.getByText('Hide hint').click();
      await page.locator('[aria-controls="lab-comparison"]').click();
      assert.equal(await mission.locator('.mission-compare strong').count(), 3);
      assert.ok(!(await mission.locator('.mission-compare strong').allInnerTexts()).includes('—'), 'metrics are present');
      await mission.locator('.mission-jump').click();
      assert.equal(await mission.getAttribute('data-step'), '1');
      assert.equal(await page.locator(CHALLENGES[id].steps[0].target).count(), 1);
      let changed = false;
      for (const [i, actions] of routes[id].entries()) {
        for (const action of actions) await operate(page, action);
        const expected = i === 0 ? '2' : 'complete';
        await page.locator('.mission[data-step="' + expected + '"]').waitFor();
        assert.doesNotMatch(await page.innerText('main'), /\b(?:NaN|undefined)\b/);
        changed ||= await mission.locator('.mission-compare .changed').count() > 0;
      }
      assert.ok(changed, 'a metric changed during the challenge');
      await mission.locator('.mission-capture').click();
      assert.equal(await mission.locator('.mission-compare .changed').count(), 0);
      assert.ok(await page.evaluate(({ key, id }) => JSON.parse(localStorage.getItem(key)).includes(id), { key: SOLVED, id }));
    });
  }
  await page.goto(BASE + '/tools/?progress=solved', { waitUntil: 'domcontentloaded' });
  await page.locator('#lab-trail').waitFor();
  assert.equal(await page.locator('.challenge-solved:visible').count(), LABS.length);
  assert.equal(await page.locator('.trail-track .solved').count(), LABS.length);
  if (process.env.PHONE_LABS) {
    for (let i = 0; i < LABS.length && !(await page.innerText('.trail-name')).includes('Kafka'); i++) {
      await page.locator('.trail-next').click();
    }
  } else {
    await page.locator('.trail-track button[aria-label*="Kafka"]').click();
  }
  await page.locator('#lab-trail a').click();
  await page.locator('.mission-win').waitFor();
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  assert.equal(await page.locator('.mission').getAttribute('data-step'), '1');
  await page.locator('.mission-expand').click();
  assert.ok(await page.locator('.mission-intro').isHidden());
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('.mission-intro').isVisible());
  await page.locator('.mission-mode').click();
  assert.ok(await page.locator('.lab-guide').isVisible());
  for (const [policy, expected] of [['atLeastOnce', '2'], ['atMostOnce', '0'], ['idempotent', '1']]) {
    await page.selectOption('#stream-semantics-select', policy);
    await page.click('#invoice-step');
    await page.click('#invoice-step');
    assert.equal(await page.innerText('#invoice-count'), expected);
  }
  assert.deepEqual(errors, []);
});
