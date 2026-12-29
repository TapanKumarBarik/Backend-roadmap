import { useEffect, useRef, useState } from 'react';
import { formatClock } from '../../../lib/curriculum/videos.js';
import chapters from './agentChapters.json';
import '../../../styles/transformerWorkshop.css';
import './agentWorkshop.css';

const assets = '/downloads/genai/agent13/';
const clock = seconds => formatClock(Math.floor(seconds));
const sections = ['Chapters', 'Practice', 'Transcript', 'Resources'];
const downloads = [
  ['Agent-Workshop.zip', 'Complete workshop', 'All nine checkpoints, the project, offline lab and study materials'],
  ['Python-project.zip', 'Python project', 'Final source, tests, FastAPI service and Dockerfile'],
  ['Guide.pdf', 'Illustrated guide', '40 pages with worked exercises and an interview question per chapter'],
  ['Cheat-sheet.pdf', 'Cheat sheet', 'One page of commands and setup instructions'],
  ['Assignments.md', 'Assignments', 'Two independent projects, chapter drills and grading criteria'],
  ['Interview-questions.md', 'Interview questions', '18 prompts with sample answers'],
  ['transcript.md', 'Transcript', 'Full chapter-by-chapter text'],
  ['chapters.txt', 'Chapter list', 'All 18 timestamps'],
  ['captions.srt', 'English subtitles', 'SRT for desktop players'],
  ['captions.vtt', 'Web captions', 'English WebVTT track']
];

function AgentLab() {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (customElements.get('trip-agent-lab')) return;
    // The standalone lab registers the same element. Its controls and styles live in a shadow root.
    const script = document.createElement('script');
    script.src = assets + 'lab.js';
    script.onerror = () => setFailed(true);
    document.head.appendChild(script);
    return () => script.remove();
  }, []);
  return failed ? <p>The exercise could not load. Try the offline workshop.</p> : <trip-agent-lab embedded="" />;
}

function Transcript({ seek, available }) {
  const [query, setQuery] = useState('');
  const [lines, setLines] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(assets + 'passages.json', { signal: controller.signal })
      .then(response => response.json())
      .then(setLines)
      .catch(() => { if (!controller.signal.aborted) setLines([]); });
    return () => controller.abort();
  }, []);
  const matches = lines?.filter(([,, text]) => text.toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <label className="agent-search">Search the transcript
      <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Try “timeout” or “policy”" />
    </label>
    <div className="agent-scroll" tabIndex={0} aria-label="Transcript passages">
      {!lines ? <p>Loading transcript…</p> : !lines.length ? <a href={assets + 'transcript.md'} download>Download transcript</a>
        : !matches.length ? <p>No matching passages. Try a different word.</p>
          : matches.map(([time, chapter, text]) => <div className="agent-passage" key={time}>
            {available ? <button type="button" onClick={() => seek(time)}>{clock(time)}</button> : <span>{clock(time)}</span>}
            <strong>{chapters[chapter].title}</strong><p>{text}</p>
          </div>)}
    </div>
  </>;
}

export default function AgentWorkshop() {
  const player = useRef(null);
  const [active, setActive] = useState(0);
  const [section, setSection] = useState('Chapters');
  const [available, setAvailable] = useState(false);
  const [missing, setMissing] = useState(!import.meta.env.DEV);
  const [visited, setVisited] = useState({});
  const current = chapters[active];

  function show(name) {
    player.current?.pause();
    setSection(name);
    setVisited(prior => ({ ...prior, [name]: true }));
  }
  function seek(time) {
    const video = player.current;
    if (!video || !available) return;
    video.currentTime = time;
    video.scrollIntoView({ block: 'center' });
    video.play().catch(() => {});
  }
  function jump(time) {
    if (available) seek(time);
    else setActive(chapters.findIndex(ch => ch.start === time));
  }
  function resume() {
    player.current?.scrollIntoView({ block: 'center' });
    player.current?.play().catch(() => {});
  }

  return <section className="tw agent-workshop" aria-label="Episode 13 workshop">
    <div className="tw-tools agent-title"><strong>Episode 13 · Python workshop</strong><span>1:45:05 · 18 chapters</span></div>
    {import.meta.env.DEV && !missing && <video ref={player} controls playsInline preload="metadata"
      aria-label="Build an AI Agent From Scratch in Python" poster={assets + 'Thumbnail.png'}
      src="/recordings/agent13.mp4" onLoadedMetadata={() => setAvailable(true)}
      onError={() => { setMissing(true); setAvailable(false); }}
      onTimeUpdate={e => {
        const time = e.currentTarget.currentTime;
        setActive(Math.max(0, chapters.findLastIndex(ch => ch.start <= time + 0.001)));
      }}>
      <track kind="captions" label="English" srcLang="en" src={assets + 'captions.vtt'} />
    </video>}
    {missing && <div className="tw-body">The recording is unavailable here. Follow the chapters with the transcript, source code and offline workshop.</div>}
    <div className="tw-tools agent-links">
      <a href={assets + 'Agent-Workshop.zip'} download>Workshop ZIP</a>
      <a href={assets + 'Guide.pdf'} target="_blank" rel="noreferrer">40-page guide</a>
      <a href={assets + 'Python-project.zip'} download>Source code</a>
      <a href={assets + 'Cheat-sheet.pdf'} target="_blank" rel="noreferrer">Cheat sheet</a>
    </div>
    <div className="tw-body">
      <div className="tw-tabs" role="group" aria-label="Workshop sections">
        {sections.map(name => <button key={name} type="button" aria-pressed={section === name} onClick={() => show(name)}>{name}</button>)}
      </div>
      <div className="agent-current">
        <div className="lecture-h">Chapter {active + 1} of 18 · {clock(current.start)}</div>
        <strong>{current.title}</strong>
        <div className="agent-actions">
          {section !== 'Practice' && <button type="button" onClick={() => show('Practice')}>Try the lab</button>}
          {section !== 'Chapters' && available && <button type="button" onClick={resume}>Resume video</button>}
          <a href={assets + 'Guide.pdf#page=' + (2 + 2 * active)} target="_blank" rel="noreferrer">Guide p. {2 + 2 * active}</a>
          {current.checkpoint && <a href={assets + current.checkpoint + '.zip'} download>Checkpoint {current.checkpoint.slice(0, 2)}</a>}
        </div>
      </div>
      {section === 'Chapters' && <ol className="agent-chapters">
        {chapters.map(({ start, title, checkpoint }, i) =>
          <li key={start}>
            <button type="button" aria-current={active === i ? 'true' : undefined} onClick={() => jump(start)}>
              <span>{clock(start)}</span>{title}
            </button>
            {checkpoint && <a href={assets + checkpoint + '.zip'} download aria-label={'Download checkpoint ' + checkpoint}>Code ↓</a>}
          </li>)}
      </ol>}
      {visited.Practice && <div hidden={section !== 'Practice'}>
        <p>{current.exercise}</p>
        <AgentLab />
        <footer><a href={assets + 'lab.html'} target="_blank" rel="noreferrer">Open lab separately ↗</a>
          {available && <button type="button" onClick={resume}>Resume video</button>}</footer>
      </div>}
      {visited.Transcript && <div hidden={section !== 'Transcript'}><Transcript available={available} seek={seek} /></div>}
      {section === 'Resources' && <div className="agent-resources">
        {downloads.map(([file, title, detail]) => <a key={file} href={assets + file} download>{title} ↓<small>{detail}</small></a>)}
        <a href="https://arxiv.org/pdf/2210.03629#page=2" target="_blank" rel="noreferrer">ReAct paper ↗<small>Figure 1, discussed in chapter 8</small></a>
      </div>}
    </div>
  </section>;
}
