import { watchPath } from '../../lib/curriculum/watch.js';
import { lazy, Suspense, useRef, useState } from 'react';
import { PlayIcon, YoutubeIcon } from '../common/icons.jsx';
import { PLAYER_ALLOW, embedUrl, sharpThumbnailUrl, thumbnailUrl, fallBackToStandardThumbnail, watchUrl } from '../../lib/markdown/video.js';
import { formatClock, nextVideo, notesAddress } from '../../lib/curriculum/videos.js';
import { videoLessonUrl } from '../../lib/curriculum/moduleUrl.js';
import { followInApp } from '../../lib/linkClick.js';
import { LECTURE } from '../../config/videos.js';
import { NOTES } from '../../config/index.js';
import '../../styles/video.css';

const TransformerWorkshop = lazy(() => import('./TransformerWorkshop.jsx'));

const ChatbotWorkshop = lazy(() => import('./workshops/chatbot.js'));

const workshops = {
  'qLN9Achk-9A': TransformerWorkshop,
  xFPFVTGfEEY: lazy(() => import('./KvWorkshop.jsx')),
  GlsDtGkKraM: lazy(() => import('./GenerationWorkshop.jsx')),
  yygx2QtjJA4: lazy(() => import('./TokenWorkshop.jsx')),
  lE8iNjBL3Tw: lazy(() => import('./FlashWorkshop.jsx')),
  '3IG7HM7k0VA': lazy(() => import('./PagedWorkshop.jsx')),
  uQzAnb1wbBU: lazy(() => import('./RagWorkshop.jsx')),
  uVEzrCp1WYI: lazy(() => import('./workshops/hnsw.js')),
  '1eOEYhky3vo': lazy(() => import('./workshops/lora.js')),
  xZBXrzIMAg0: lazy(() => import('./workshops/neural.js')),
  _GoCY33Svl0: lazy(() => import('./workshops/backprop.js')),
  NyTdP07WxxA: ChatbotWorkshop,
  wxkDffHTgzg: lazy(() => import('./workshops/AgentWorkshop.jsx')),
  OmFjKWBPmX4: lazy(() => import('./workshops/McpWorkshop.jsx')),
  EsNLOrR1Vsc: ChatbotWorkshop,
  '3y4OiIC7cDg': ChatbotWorkshop
};

// The video (or videos) of a module, from the channel's registry (content/videos.json, docs/VIDEOS.md), shown at the top of
// the module. It is the same card as a video written into a module's text: the thumbnail and a play button, and nothing
// is fetched from YouTube until the reader presses play. Beneath it are the video's chapters, each of which starts the
// player at that point. A module with several videos shows one at a time and lists the others.
export default function LectureVideos({ videos, playlists, allVideos = [], onOpenFile }) {
  const player = useRef(null);
  const [replayCount, setReplayCount] = useState(0);
  const [picked, setPicked] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get('video');
    const index = videos.findIndex((v) => v.id === requested);
    return index >= 0 ? index : Math.max(0, videos.findIndex((v) => v.playlist === 'full-courses'));
  });
  // null: the thumbnail is showing; a number: the player is open and started at that second.
  const [start, setStart] = useState(null);
  const video = videos[picked] || videos[0];
  const Workshop = workshops[video.id];
  const project = video.id === 'wxkDffHTgzg' || video.id === 'OmFjKWBPmX4';
  const playlist = playlists.find((p) => p.id === video.playlist);
  const playing = start !== null;
  const notes = notesAddress(video, NOTES);
  // The video after this one in its playlist: its lesson when it has one (so the text comes with it), else the video itself.
  const next = nextVideo(allVideos, video);
  const current = playing ? video.chapters.reduce((at, [t], i) => (t <= start ? i : at), -1) : -1;

  function choose(i) {
    const url = new URL(window.location.href);
    url.searchParams.set('video', videos[i].id);
    window.history.replaceState(window.history.state, '', url);
    setPicked(i);
    setStart(null);
  }

  // A click meant for a new tab is left to the browser; an ordinary one opens the player in place.
  function onPoster(e) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    setStart(0);
  }

  return (
    <section className="lecture" aria-label={videos.length > 1 ? LECTURE.many : LECTURE.one}>
      <figure ref={player} className={'video' + (playing ? ' playing' : '')} data-video={video.id}>
        {playing
          ? (
            <iframe
              key={start + '-' + replayCount}
              src={embedUrl(video.id, start)}
              title={video.title}
              allow={PLAYER_ALLOW}
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )
          : (
            <a className="video-link" href={watchUrl(video.id)} target="_blank" rel="noopener noreferrer" onClick={onPoster} aria-label={LECTURE.play(video.title)}>
              <img src={sharpThumbnailUrl(video.id)} onError={(e) => fallBackToStandardThumbnail(e, video.id)} alt="" width="480" height="360" decoding="async" />
              <span className="video-play" aria-hidden="true" />
              <span className="video-label">{video.title}</span>
              {video.seconds && <span className="video-time">{formatClock(video.seconds)}</span>}
            </a>
          )}
      </figure>

      <div className="lecture-meta">
        <span className="lecture-kind"><PlayIcon aria-hidden="true" />{LECTURE.kind}</span>
        {video.seconds && <span>{formatClock(video.seconds)}</span>}
        {playlist && <a href={playlist.url} target="_blank" rel="noopener noreferrer">{playlist.title}</a>}
        {watchPath(video) && <a href={watchPath(video)}>Watch with chapters</a>}
        {notes && <a className="lecture-notes" href={notes} target="_blank" rel="noopener noreferrer">{LECTURE.notes}</a>}
        <a className="lecture-yt" href={watchUrl(video.id)} target="_blank" rel="noopener noreferrer">
          <YoutubeIcon aria-hidden="true" />{LECTURE.watchOnYouTube}
        </a>
      </div>

      {Workshop && (
        <Suspense fallback={<p role="status">Loading exercises…</p>}>
          <Workshop key={video.id} videoId={video.id} replay={(second) => {
            setReplayCount((count) => count + 1);
            setStart(second);
            player.current?.scrollIntoView({ block: 'center' });
          }} />
        </Suspense>
      )}

      {next && (
        <p className="lecture-next">
          <span className="lecture-h">{LECTURE.next}</span>{' '}
          {next.file
            ? <a href={videoLessonUrl(next)} onClick={next.shared ? undefined : followInApp(() => onOpenFile(next.file))}>{next.title}</a>
            : <a href={watchUrl(next.id)} target="_blank" rel="noopener noreferrer">{next.title}</a>}
        </p>
      )}

      {!project && video.chapters.length > 0 && (
        <div className="lecture-chapters">
          <div className="lecture-h" id={`chapters-${video.id}`}>{LECTURE.chapters}</div>
          <ol aria-labelledby={`chapters-${video.id}`}>
            {video.chapters.map(([t, name], i) => (
              <li key={t}>
                <button
                  type="button"
                  className="lecture-chapter"
                  aria-current={i === current ? 'true' : undefined}
                  aria-label={LECTURE.playAt(formatClock(t), name)}
                  onClick={() => setStart(t)}
                >
                  <span className="ts">{formatClock(t)}</span>
                  <span>{name}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {videos.length > 1 && (
        <div className="lecture-more">
          <div className="lecture-h">{LECTURE.moreHeading(videos.length)}</div>
          <ul>
            {videos.map((v, i) => (
              <li key={v.id}>
                <button type="button" className="lecture-pick" aria-current={i === picked ? 'true' : undefined} onClick={() => choose(i)}>
                  <img src={thumbnailUrl(v.id)} alt="" width="96" height="54" loading="lazy" decoding="async" />
                  <span className="lecture-pick-t">{v.title}</span>
                  {v.seconds && <span className="lecture-pick-d">{formatClock(v.seconds)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
