import { useEffect, useRef, useState } from 'react';
import { formatClock } from '../../lib/curriculum/videos.js';
import '../../styles/transformerWorkshop.css';
import styles from './workshops/controls.css?raw';

// A local recording is optional. Production builds never request these files.
function Recording({ course, player, setAvailable, setMissing, labs, openLab, switchPlayer }) {
  const { slug, chapters, chapterLabs } = course;
  const [chapter, setChapter] = useState(0);
  const related = chapterLabs?.[chapter];
  const [ready, setReady] = useState(false);
  const url = '/recordings/' + slug;
  useEffect(() => {
    const controller = new AbortController();
    fetch(url + '.mp4', { method: 'HEAD', signal: controller.signal })
      .then(r => {
        if (controller.signal.aborted) return;
        if (r.ok && r.headers.get('content-type')?.startsWith('video/')) setReady(true);
        else setMissing?.(true);
      }).catch(() => {
        if (!controller.signal.aborted) setMissing?.(true);
      });
    return () => controller.abort();
  }, [url, setMissing]);
  if (!ready) return null;
  return <>
    {switchPlayer && <div className="tw-tools">
      <strong>Episode 12 · {course.title}</strong>{switchPlayer}
    </div>}
    <video controls playsInline preload="metadata" ref={player} src={url + '.mp4'}
      onLoadedMetadata={() => setAvailable(true)}
      onTimeUpdate={e => {
        const time = e.currentTarget.currentTime;
        setChapter(Math.max(0, chapters.findLastIndex(([start]) => start <= time + 0.001)));
      }}
      onError={() => { setAvailable(false); setReady(false); setMissing?.(true); }}
      style={{ display: 'block', width: '100%', aspectRatio: '16/9', background: '#10223a' }}>
      <track kind="captions" label="English" srcLang="en" src={url + '.vtt'} />
    </video>
    <div className="tw-tools">
      <label style={{ minWidth: 0, flex: '1 1 300px' }}>Local recording · {chapters.length} chapters
        <select aria-label="Jump to chapter" value={chapters[chapter][0]} style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}
          onChange={e => {
            setChapter(e.target.selectedIndex);
            player.current.currentTime = Number(e.target.value);
            player.current.play().catch(() => {});
          }}>
          {chapters.map(([t, name]) => <option key={t} value={t}>{formatClock(Math.floor(t))} · {name}</option>)}
        </select>
      </label>
      {labs && related != null &&
        <button type="button" onClick={() => openLab(related, chapter)}>Try {labs.names[related]} lab</button>}
    </div>
  </>;
}

// Each teaching demo runs the same code in this lesson and in the downloadable ZIP.
// Scope its controls and SVG ids to the exercise so they cannot match article markup.
export default function SeriesWorkshop({ course, replay, videoId, setMissing, switchPlayer }) {
  const { slug, title, chapters, jumps, next, create } = course;
  const host = useRef(null);
  const player = useRef(null);
  const [available, setAvailable] = useState(false);
  const tabs = useRef(null);
  const [index, setIndex] = useState(0);
  const [fromChapter, setFromChapter] = useState(null);
  function openLab(lab, chapter) {
    player.current.pause();
    setFromChapter(chapter);
    setIndex(lab);
    const tab = tabs.current.children[lab];
    tab.focus({ preventScroll: true });
    tab.scrollIntoView({ block: 'center' });
  }
  const [labs, setLabs] = useState(null);
  useEffect(() => {
    const root = host.current.shadowRoot || host.current.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = styles;
    const activity = document.createElement('div');
    activity.id = 'activity';
    root.replaceChildren(style, activity);
    setLabs(create(root));
    return () => root.replaceChildren();
  }, [create]);
  useEffect(() => { labs?.select(index); }, [labs, index]);
  const t = course.alternate?.[videoId]?.[index] ?? chapters[fromChapter ?? jumps[index]][0];
  function watch() {
    if (replay) return replay(t);
    player.current.currentTime = t;
    player.current.scrollIntoView({ block: 'center' });
    player.current.play().catch(() => {});
  }
  return <section className="tw" aria-label={title + ' workshop'}>
    {import.meta.env.DEV && !replay &&
      <Recording course={course} player={player} setAvailable={setAvailable} setMissing={setMissing}
        labs={labs} openLab={openLab} switchPlayer={switchPlayer} />}
    <div className="tw-tools">
      <a href={'/notes/genai/' + slug + '.pdf'} target="_blank" rel="noopener noreferrer">Illustrated guide (PDF)</a>
      <a href={'/downloads/genai/' + slug + '-workshop.zip'} download>Offline labs (ZIP)</a>
      <a href={'/downloads/genai/' + slug + '.py'} download>Python example</a>
      <a href={'https://arxiv.org/pdf/' + course.paper} target="_blank" rel="noopener noreferrer">Read the paper ↗</a>
    </div>
    <div className="tw-body">
      <div className="lecture-h">{title} · Interactive labs · {index + 1} / {jumps.length}</div>
      <div ref={tabs} className="tw-tabs" role="group" aria-label="Choose an exercise">
        {labs?.names.map((name, i) => <button type="button" key={name} aria-pressed={i === index}
          onClick={() => { setFromChapter(null); setIndex(i); }}>{name}</button>)}
      </div>
      <div ref={host} style={{ margin: '16px 0' }} />
      <footer>
        {(replay || available) && <button type="button" onClick={watch}>
          {replay && course.alternate?.[videoId] ? 'Related chapter' : '▶ Watch'} at {formatClock(Math.floor(t))}
        </button>}
        <button type="button" onClick={() => labs?.select(index)}>Reset exercise</button>
      </footer>
    </div>
    <nav aria-label="Related lessons">
      <a href={'/notes/genai/' + slug + '.pdf'}>Revision and interview questions</a>
      <a href={'/' + next[0] + '/'}>{next[1]} →</a>
    </nav>
  </section>;
}
