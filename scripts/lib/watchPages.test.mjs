import test from 'node:test';
import assert from 'node:assert/strict';
import { videoSitemap, watchPage } from './watchPages.mjs';
import { watchPath, requestedTime } from '../../webapp/src/lib/curriculum/watch.js';
import { resolveVideos, isPublic } from '../../webapp/src/lib/curriculum/videos.js';
import { loadRegistry } from './videos.mjs';

const site = 'https://example.com';
const video = {
  id: 'abcDEf-gh_1', file: 'backend/http/README.md', seconds: 120, title: 'HTTP & servers',
  summary: 'See how HTTP works with a real request. Compare headers, body and status code.',
  published: '2021-01-01T00:00:00Z', playlist: 'lessons', number: 1,
  pdf: '/notes/guide.pdf#page=3', chapters: [[0, 'Request'], [52, 'Headers'], [91, 'Response']]
};
const config = { site, siteName: 'Example', author: { name: 'A' }, publisher: {}, videos: [video], notes: {} };

test('a watch page and the video sitemap point to the same player and URL', () => {
  const page = watchPage(video, config);
  const schema = page.ld['@graph'][1];
  const xml = videoSitemap([video], site);
  assert.equal(schema.url, site + page.url);
  assert.ok(xml.includes('<loc>' + schema.url + '</loc>'));
  assert.ok(xml.includes('<video:player_loc>' + schema.embedUrl + '</video:player_loc>'));
  assert.ok(xml.includes('HTTP &amp; servers'));
  assert.ok(page.body.includes('src="' + schema.embedUrl + '"'));
  assert.ok(page.body.includes(video.pdf));
  assert.ok(page.body.includes('/backend/http/'));
  assert.deepEqual(schema.hasPart.map(c => [c.startOffset, c.endOffset]), [[0, 52], [52, 91], [91, 120]]);
  for (const c of schema.hasPart) assert.ok(page.body.includes(c.url.slice(site.length)));
});

test('watch links are stable, skip archived and short videos and ignore invalid times', () => {
  assert.equal(watchPath(video), '/videos/abcDEf-gh_1/');
  for (const playlist of ['shorts', 'earlier-editions']) assert.equal(watchPath({ ...video, playlist }), null);
  for (const t of ['-1', '120', '12abc', '1e2', '1.1']) assert.equal(requestedTime('?t=' + t, 120), 0);
  assert.equal(requestedTime('?t=119', 120), 119);
});

test('the published collection has distinct watch titles, descriptions and chapter links', () => {
  const videos = resolveVideos(loadRegistry()).filter(v => isPublic(v) && watchPath(v));
  const pages = videos.map(v => watchPage(v, { ...config, videos }));
  for (const field of ['fullTitle', 'description', 'url']) {
    assert.equal(new Set(pages.map(p => p[field].toLowerCase())).size, videos.length);
  }
  for (const page of pages) {
    for (const c of page.ld['@graph'][1].hasPart) {
      assert.ok(c.endOffset > c.startOffset);
      assert.equal(c.url, site + page.url + '?t=' + c.startOffset);
    }
  }
});
