// Which videos in content/videos.json are dated later than the channel says. A video that was scheduled and then made public early is playable on YouTube, but the site shows a video only from its `published`
// time on (isPublic), so the registry hides it until the scheduled time. `npm run videos:dates` (scripts/maintain/fix-video-dates.mjs) asks YouTube; this decides what to change, so the rule can be tested without a network.
import { toUtc } from './youtubeFeed.mjs';

/**
 * @param {object} input
 * @param {Array<{ id: string, playlist: string, number: number, published: string }>} input.videos
 * @param {number} input.now milliseconds since the epoch
 * @param {Map<string, number>} input.statuses oEmbed's answer for each id that was asked about (200 means public and embeddable)
 * @param {Map<string, string>} input.uploaded the upload time YouTube's own page gives for each public id, in any format `Date` reads
 * @returns {{ fixes: Array<{ id: string, label: string, from: string, to: string }>, skipped: string[] }}
 */
export function planDateFixes({ videos, now, statuses, uploaded }) {
  const fixes = [];
  const skipped = [];
  for (const v of videos) {
    if (Date.parse(v.published) <= now) continue; // the site already shows it
    const label = `${v.playlist} #${v.number} (${v.id})`;
    const status = statuses.get(v.id);
    if (status !== 200) continue; // still private or scheduled: its date is the schedule, nothing to fix
    const time = Date.parse(uploaded.get(v.id) ?? '');
    if (Number.isNaN(time)) { skipped.push(`${label} is public, but its upload time could not be read from YouTube; run it again.`); continue; }
    if (time > now) { skipped.push(`${label} is public, but YouTube dates it ${toUtc(time)}, which has not come; left as it is.`); continue; }
    fixes.push({ id: v.id, label, from: v.published, to: toUtc(time) });
  }
  return { fixes, skipped };
}
