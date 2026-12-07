// Shared by the browser tests: a browser, a page that collects its own errors, and (for signed-in flows) the real
// API answering the page's /api requests inside the test process.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { ROOT, config, isPlaceholderText, CONTENT_ROOT } from '../../scripts/lib/config.mjs';
import { isPublic } from '../../webapp/src/lib/curriculum/videos.js';
import app from '../../api/app.js';
import { OWNER_EMAIL, createEnv, signedInAs } from '../../api/tests/helpers.js';

export const BASE = process.env.BASE || 'http://localhost:4180';
export { OWNER_EMAIL };

// The policy the site is served with (Cloudflare applies webapp/public/_headers); the local server does not, so the
// tests apply it themselves to find out whether anything the page needs is blocked.
const headersFile = fs.readFileSync(path.join(ROOT, 'webapp/public/_headers'), 'utf8');
export const CSP = /Content-Security-Policy:\s*(.+)/.exec(headersFile)[1].trim();

/**
 * The videos a reader can watch today, from the built registry (dist/videos.json), with its playlists. A video scheduled for later is
 * private on YouTube and not listed on the site, so a test must not name one, nor a count or a playlist that depends on one.
 */
export function publicVideos() {
  const { videos, playlists } = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'videos.json'), 'utf8'));
  const live = videos.filter((v) => isPublic(v));
  return { videos: live, playlists: playlists.filter((p) => live.some((v) => v.playlist === p.id)) };
}

/**
 * A public lecture whose module has its text written, which has chapters, and whose PDF notes are in the build: the page a test opens to see a video under the title
 * (with the link to its notes). A full-course video (an hour or more, with no notes PDF) is not one. `url` is the module's address, `id` the video's.
 */
export function aVideoLesson() {
  const hasNotes = (v) => v.lesson && fs.existsSync(path.join(ROOT, 'dist', config.content.notes.folder, `${v.lesson}${config.content.notes.extension}`));
  const video = publicVideos().videos.find((v) => v.file && v.chapters?.length >= 3 && hasNotes(v) && !isPlaceholderText(fs.readFileSync(path.join(CONTENT_ROOT, v.file), 'utf8')));
  if (!video) throw new Error('no public lecture with chapters and notes belongs to a written module: the tests that open a video lesson have nothing to open');
  return { ...video, url: `/${video.file.replace(/README\.md$/, '')}` };
}

/** E2E_EXECUTABLE names a Chromium binary; otherwise the installed browser channel from site.config.json is used. */
export function launchBrowser() {
  return chromium.launch(process.env.E2E_EXECUTABLE ? { executablePath: process.env.E2E_EXECUTABLE } : { channel: config.screenshots.browserChannel });
}

/**
 * A fresh browser context and page. `problems` collects page errors and console errors; `goto()` loads `url` and waits
 * for the network to go quiet. `seenLanding` skips the first-visit landing page, as for a returning reader.
 */
export async function openPage(browser, url, { motion = 'no-preference', seenLanding = true, withCsp = false, width = 1280, height = 900 } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: motion });
  if (seenLanding) await context.addInitScript(([k]) => { try { localStorage.setItem(k, '1'); } catch { /* blocked */ } }, [config.storage.seenLanding]);
  if (withCsp) {
    await context.route('**/*', async (route) => {
      try {
        if (!route.request().url().startsWith(BASE)) return await route.continue(); // the policy is ours; other sites send their own
        const response = await route.fetch();
        await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': CSP } });
      } catch {
        // The test ended while a request (the favicon, a picture) was still on its way and the context was closed under it:
        // there is nobody left to answer, and that is not a failure of the page. If the context is still there the request
        // failed, and the page is told so now rather than left waiting for an answer that will never come.
        await route.abort().catch(() => { /* the context is gone */ });
      }
    });
  }
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push('page error: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  return { context, page, problems, goto: () => page.goto(BASE + url, { waitUntil: 'networkidle' }) };
}

/**
 * Answers every /api request of a context with the real API app and a fresh in-memory database, as a reader who is
 * signed in as `email` (or signed out when `email` is null). Returns the bindings, so a test can look at the rows the
 * page caused (`env.DB.raw.prepare(...).all()`). Another context can be given the same `env`, as another person using the same site.
 */
export async function answerApiInProcess(context, { email = 'reader@example.com', env = createEnv() } = {}) {
  const cookie = email ? await signedInAs(email) : null;
  await context.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const response = await app.request(url.pathname + url.search, {
      method: request.method(),
      headers: { ...request.headers(), ...(cookie ? { cookie } : {}) },
      body: request.postDataBuffer() ?? undefined
    }, env);
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer())
    });
  });
  return env;
}

// Any lesson that exists: openFixtureLesson uses its address (the page then shows the markdown a test gives it, not the lesson's own).
export const FIXTURE_LESSON_URL = '/backend/05-caching-and-performance/02-cache-eviction-and-invalidation/';

/**
 * Opens a lesson page that shows `markdown`: the request for the lesson's README.md is answered with it. A test of how the page draws a diagram (its size, its
 * steps, full screen) then does not depend on what any lesson says today, which changes whenever a lesson's diagram is edited.
 */
export async function openFixtureLesson(browser, markdown, { width = 1280, height = 900, email = null } = {}) {
  const opened = await openPage(browser, FIXTURE_LESSON_URL, { width, height });
  await answerApiInProcess(opened.context, { email });
  await opened.context.route('**/README.md', (route) => route.fulfill({ status: 200, contentType: 'text/markdown; charset=utf-8', body: markdown }));
  return opened;
}

/** A lesson's markdown with these diagrams in it, each in a fence of its own, with a line of text before and after. */
export function lessonWith(...diagrams) {
  return ['# A page for the tests', '', 'Some text before the first diagram.', '', ...diagrams.flatMap((d, i) => ['```mermaid', d, '```', '', `Text after diagram ${i + 1}.`, ''])].join('\n');
}
