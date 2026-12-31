import { useRef, useState } from 'react';
import { DEVELOPER, NOTES } from '../../config/index.js';
import { videoLessonUrl } from '../../lib/curriculum/moduleUrl.js';
import { chapterPath, playerUrl, requestedTime, watchPath } from '../../lib/curriculum/watch.js';
import { formatClock, nextVideo, notesAddress } from '../../lib/curriculum/videos.js';
import { PLAYER_ALLOW, watchUrl } from '../../lib/markdown/videoCard.js';

export default function WatchView({ video, videos }) {
  const frame = useRef(null);
  const [start, setStart] = useState(() => requestedTime(window.location.search, video.seconds));
  const [jump, setJump] = useState(0);
  const current = video.chapters.findLastIndex(([time]) => time <= start);
  const pdf = notesAddress(video, NOTES);
  const next = nextVideo(videos, video);
  const date = new Date(video.published);
  function play(event, time) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.history.replaceState(window.history.state, '', chapterPath(video, time));
    setStart(time);
    setJump(n => n + 1);
    frame.current?.scrollIntoView({ block: 'nearest' });
  }

  return (
    <div id="empty" className="vid-screen watch-screen">
      <nav aria-label="Breadcrumb"><a href="/videos/">← Video library</a></nav>
      <h1>{video.title.split(' | ')[0]}</h1>
      <div className="watch-layout">
        <section aria-label="Video">
          <div className="watch-player" ref={frame}>
            <iframe key={jump} title={video.title} allow={PLAYER_ALLOW} allowFullScreen
              src={playerUrl(video.id, start) + (jump ? (start ? '&autoplay=1' : '?autoplay=1') : '')}
              referrerPolicy="strict-origin-when-cross-origin" />
          </div>
          <div className="watch-meta">
            <strong>{DEVELOPER.name}</strong>
            <time dateTime={video.published}>{date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}</time>
            <span>{formatClock(video.seconds)}</span>
          </div>
          <div className="watch-actions">
            <a className="vid-sub-btn" href={videoLessonUrl(video)}>Open lesson</a>
            {pdf && <a className="vid-sub-btn" href={pdf} target="_blank" rel="noopener noreferrer">PDF notes ↗</a>}
            <a href={watchUrl(video.id)}>YouTube ↗</a>
          </div>
          <p>{video.summary}</p>
        </section>
        <nav className="watch-chapters" aria-label="Video chapters">
          <h2>Chapters <span>{video.chapters.length}</span></h2>
          <ol>
            {video.chapters.map(([time, name], i) => (
              <li key={time}>
                <a href={chapterPath(video, time)} onClick={e => play(e, time)} aria-current={i === current ? 'location' : undefined}>
                  <span>{formatClock(time)}</span>{name}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </div>
      {next?.file && <p className="lecture-next">Up next · <a href={watchPath(next) || videoLessonUrl(next)}>{next.title}</a></p>}
    </div>
  );
}
