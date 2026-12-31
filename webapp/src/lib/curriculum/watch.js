import { pageUrl, VIDEOS_ROUTE } from '../appPages.js';
import { cutText } from '../seo/fit.js';

// Shorts and archived re-recordings share the written lesson. Give current,
// chaptered lectures a permanent URL that survives a title or playlist edit.
export function watchPath(video) {
  return video.file && video.seconds && video.chapters?.length && !['shorts', 'earlier-editions'].includes(video.playlist)
    ? pageUrl(VIDEOS_ROUTE, video.id)
    : null;
}

export const chapterPath = (video, seconds) => watchPath(video) + '?t=' + seconds;
export const playerUrl = (id, seconds = 0) =>
  `https://www.youtube-nocookie.com/embed/${id}` + (seconds ? '?start=' + seconds : '');

export function watchTitle(video) {
  const topic = video.title.split(' | ')[0].replace(/ \(Networking for Beginners\)$/, '');
  const short = topic.split(': ')[0].replace(/ \((?!Part ).*\)$/, '');
  const name = topic.length <= 58 ? topic : short.length >= 8 ? short : topic;
  return cutText(name, 58, 30).replace(/\.$/, '') + ' | Video';
}

export function watchDescription(video) {
  const lead = (video.summary || video.title).replace(/\s+/g, ' ').trim();
  if (lead.length >= 70 && lead.length <= 158) return lead;
  const sentences = lead.match(/^.{70,151}?[.!?](?=\s|$)/);
  if (sentences) return sentences[0];
  if (lead.length < 70) return cutText(lead + ' Follow the video chapters and review the lesson with free PDF notes.');
  return cutText(lead);
}

export function requestedTime(search, duration) {
  const raw = new URLSearchParams(search).get('t') || '';
  const time = Number(raw);
  return /^\d+$/.test(raw) && time < duration ? time : 0;
}
