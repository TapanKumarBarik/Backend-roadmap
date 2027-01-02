import workshops from '../../../../content/ai-video-workshops.json';
import './video-workshop.css';

const byPath = new Map(workshops.map((lesson) => [lesson.path, lesson]));

export default function VideoWorkshop({ path }) {
  const lesson = byPath.get(path);
  if (!lesson) return null;
  return (
    <section className="local-workshop" aria-label={`Video workshop: ${lesson.title}`}>
      <video key={path} controls preload="none" poster={lesson.poster} aria-label={lesson.title}>
        <source src={lesson.video} type="video/mp4" />
        <track kind="captions" src={lesson.captions} srcLang="en" label="English" />
        <a href={lesson.video}>Open the video</a>
      </video>
      <div className="local-workshop__resources">
        <strong>Video study materials</strong>
        <nav aria-label="Video study materials">
          <a href={lesson.pdf} download>Revision PDF</a>
          <a href={lesson.lab} target="_blank" rel="noopener noreferrer">Interactive lab</a>
          <a href={lesson.code} download>Python example</a>
          <a href={lesson.captions} download>Captions</a>
        </nav>
      </div>
    </section>
  );
}
