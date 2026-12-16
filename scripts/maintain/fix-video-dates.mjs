#!/usr/bin/env node
// Sets the `published` time in content/videos.json to the time YouTube gives, for videos that are public already but dated later in the registry (docs/VIDEOS.md).
//
//   npm run videos:dates            show what would change, change nothing
//   npm run videos:dates -- --write write the new times
//
// This is for the day scheduled videos are made public early: the site shows a video only from its `published` time on, so until the registry says
// the real time, a reader of the lesson sees no video although the channel has it. A video that is still private keeps its scheduled time, and a video
// the site already shows is not touched. It reads only YouTube's public pages (oEmbed, then the video's own page).
import { loadRegistry, saveRegistry } from '../lib/videos.mjs';
import { parseWatchPage } from '../lib/youtubePage.mjs';
import { planDateFixes } from '../lib/videoDates.mjs';

const write = process.argv.includes('--write');
const TIMEOUT_MS = 15000;
const PARALLEL = 6;
const browser = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36', cookie: 'CONSENT=YES+1', 'accept-language': 'en' };
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function status(id) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if ([200, 401, 403, 404].includes(res.status)) return res.status;
    } catch { /* try again */ }
    await pause(1000);
  }
  return 0;
}

async function uploadTime(id) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`https://www.youtube.com/watch?v=${id}`, { headers: browser, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.ok) return parseWatchPage(await res.text())?.published;
    } catch { /* try again */ }
    await pause(1500);
  }
  return undefined;
}

const registry = loadRegistry();
const now = Date.now();
const later = registry.videos.filter((v) => Date.parse(v.published) > now);
const statuses = new Map();
const uploaded = new Map();
const queue = [...later];
await Promise.all(Array.from({ length: PARALLEL }, async () => {
  for (let v = queue.pop(); v !== undefined; v = queue.pop()) {
    statuses.set(v.id, await status(v.id));
    if (statuses.get(v.id) === 200) {
      const time = await uploadTime(v.id);
      if (time) uploaded.set(v.id, time);
    }
    await pause(80);
  }
}));

const { fixes, skipped } = planDateFixes({ videos: registry.videos, now, statuses, uploaded });
const waiting = [...statuses.values()].filter((s) => s !== 200).length;
console.log(`videos:dates: ${later.length} videos are dated in the future; ${statuses.size - waiting} of them are public on YouTube, ${waiting} are still private or scheduled.`);
for (const line of skipped) console.log(`  skipped: ${line}`);
for (const f of fixes) console.log(`  ${f.label}: ${f.from} -> ${f.to}`);
if (!fixes.length) {
  console.log('videos:dates: nothing to change.');
} else if (!write) {
  console.log(`videos:dates: ${fixes.length} date(s) would change; run it again with --write to save them.`);
} else {
  const byId = new Map(fixes.map((f) => [f.id, f.to]));
  for (const v of registry.videos) if (byId.has(v.id)) v.published = byId.get(v.id);
  saveRegistry(registry);
  console.log(`videos:dates: ${fixes.length} date(s) written to content/videos.json. Run npm run check, then build.`);
}
