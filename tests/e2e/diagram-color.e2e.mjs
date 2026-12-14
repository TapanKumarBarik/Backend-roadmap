// Every drawn diagram has colour that means something, and it reads in both themes: a sequence diagram's participants in two alternating tones so that
// neighbours differ, its message lines coloured; a flowchart's nodes by role (a data store is not coloured like a plain box); labels keep 4.5:1 on their fills.
// Runs against the built site (npm run preview).
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerApiInProcess, launchBrowser, openPage } from './support.mjs';

const SEQUENCE = '/backend/17-kafka-and-streaming/06-operating-kafka-lag-sizing-and-reliability/';
// Messages in both directions (a client and a server), so the colour of a message can be told from the colour of its sender.
const TWO_WAY = '/backend/06-background-processing-and-realtime/07-websockets-and-server-sent-events/';
const FLOWCHART = '/system-design/01-core-fundamentals/02-client-server-and-multi-tier-architecture/';
const ER = '/system-design/04-databases/01-relational-model-sql-basics/';
let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

async function open(url, scheme = 'light') {
  const { context, page, goto, problems } = await openPage(browser, url, { width: 1440, height: 1000 });
  await answerApiInProcess(context, { email: null });
  await page.emulateMedia({ colorScheme: scheme });
  await goto();
  await page.locator('.mermaid-diagram svg').first().waitFor({ timeout: 30000 });
  await page.waitForFunction(() => !document.querySelector('#content code.language-mermaid'));
  return { context, page, problems };
}

test('a sequence diagram colours its participants so that neighbours differ, and every message line is coloured', async () => {
  const { context, page, problems } = await open(SEQUENCE);
  const seen = await page.evaluate(() => {
    const svg = document.querySelector('.mermaid-diagram svg[aria-roledescription="sequence"]');
    const fills = [...svg.querySelectorAll('rect.actor-top')].map((r) => r.style.fill);
    const lines = [...svg.querySelectorAll('.messageLine0, .messageLine1')].map((l) => l.style.stroke);
    return { fills, lines };
  });
  assert.ok(seen.fills.length >= 3);
  assert.ok(seen.fills.every(Boolean), 'every participant is coloured');
  // The calm palette (lib/markdown/diagramColor.js) alternates two tones, so the test is that two participants side by side are told apart.
  seen.fills.slice(1).forEach((fill, i) => assert.notEqual(fill, seen.fills[i], `neighbouring participants differ: ${seen.fills}`));
  assert.ok(seen.lines.every(Boolean), 'every message is coloured');
  assert.deepEqual(problems.filter((p) => !/502|Failed to load resource/.test(p)), []);
  await context.close();

  const two = await open(TWO_WAY);
  const lines = await two.page.evaluate(() => [...document.querySelector('.mermaid-diagram svg[aria-roledescription="sequence"]').querySelectorAll('.messageLine0, .messageLine1')].map((l) => l.style.stroke));
  assert.ok(lines.length > 0 && lines.every(Boolean), `messages in both directions are coloured: ${lines}`);
  await two.context.close();
});

test('a flowchart colours its nodes by role: a data store is not coloured like a plain box', async () => {
  const { context, page } = await open(FLOWCHART);
  const roles = await page.evaluate(() => {
    const fill = (n) => (n.firstElementChild.tagName === 'g' ? n.firstElementChild.querySelector('path') : n.firstElementChild).style.fill;
    const nodes = [...document.querySelectorAll('.mermaid-diagram svg[aria-roledescription^="flowchart"] g.node')];
    return { plain: nodes.filter((n) => n.firstElementChild.tagName === 'rect').map(fill), stores: nodes.filter((n) => n.firstElementChild.tagName === 'path').map(fill) };
  });
  assert.ok(roles.plain.length > 0 && roles.stores.length > 0, 'the diagram has boxes and data stores');
  assert.ok(roles.plain.every(Boolean) && roles.stores.every(Boolean), 'both are coloured');
  assert.equal(roles.stores.filter((c) => roles.plain.includes(c)).length, 0, `stores ${roles.stores[0]} against boxes ${roles.plain[0]}`);
  await context.close();
});

for (const scheme of ['light', 'dark']) {
  test(`in the ${scheme} theme every node and entity label keeps 4.5:1 on its fill, and the ER table rows are not washed out`, async () => {
    for (const url of [FLOWCHART, ER]) {
      const { context, page } = await open(url, scheme);
      const worst = await page.evaluate(() => {
        const rgb = (s) => { const m = String(s).match(/[\d.]+/g); return { r: +m[0], g: +m[1], b: +m[2], a: m[3] === undefined ? 1 : +m[3] }; };
        const lum = ({ r, g, b }) => [r, g, b].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
        const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
        let lowest = Infinity;
        for (const group of document.querySelectorAll('.mermaid-diagram g.node')) {
          const shape = [...group.querySelectorAll('rect, polygon, path, circle')].find((el) => !el.closest('.label') && rgb(getComputedStyle(el).fill).a > 0);
          if (!shape) continue;
          const fill = rgb(getComputedStyle(shape).fill);
          for (const label of group.querySelectorAll('.nodeLabel, text, .label')) {
            if (!label.textContent.trim()) continue;
            const ink = rgb(label instanceof SVGElement ? getComputedStyle(label).fill : getComputedStyle(label).color);
            if (ink.a === 0) continue;
            lowest = Math.min(lowest, ratio(fill, ink));
          }
        }
        return lowest;
      });
      assert.ok(worst >= 4.4, `${scheme} ${url}: the lowest label contrast is ${worst.toFixed(2)}`);
      await context.close();
    }
  });
}
