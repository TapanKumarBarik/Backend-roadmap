import { useState } from 'react';
import { fetchPracticeCatalog } from '../../lib/practiceApi.js';
import { claimCertificate } from '../../lib/certificatesApi.js';
import { PRACTICE_ROUTE, pageUrl, pathUrl } from '../../lib/appPages.js';
import { pathProgress, pickPathNext } from '../../lib/curriculum/learningPaths.js';
import { routeUrl } from '../../lib/curriculum/moduleUrl.js';
import { useLoader } from '../../hooks/useLoader.js';
import { formatDuration, LISTING_COPY } from '../../config/paths.js';
import { DIFFICULTY } from '../../config/practice.js';
import { Button } from '../ui/Button.jsx';
import ProgressBar from '../common/ProgressBar.jsx';
import { TrophyIcon } from '../common/icons.jsx';
import '../../styles/practice.css';

// One learning path: what it is for and who for, what to know first, the skills it covers, the curriculum step by step with a
// dot for each module you have done, your progress, and the practice that goes with it.
export default function PathView({ id, paths, statusMap, nodeByFile, activeId, user, onLogin, onBack, onOpenFile, onStart, onOpenQuiz, onOpenPath, onOpenCertificate }) {
  const path = paths.find((p) => p.id === id);
  const { data: catalog } = useLoader(fetchPracticeCatalog);
  const [projectUrl, setProjectUrl] = useState('');
  const [certBusy, setCertBusy] = useState(false);
  const [certError, setCertError] = useState('');
  if (!path) {
    return (
      <div id="empty" className="pr-screen">
        <button type="button" className="back-link" onClick={onBack}>← Roadmaps</button>
        <h2>That path is not here</h2>
        <p className="home-sub">It may have been renamed. Browse Roadmaps to find another path.</p>
      </div>
    );
  }
  const progress = pathProgress(path.files, statusMap, nodeByFile);
  const nextFile = pickPathNext(path.files, statusMap);
  const started = progress.done + progress.wip > 0;
  const quizzes = catalog ? catalog.quizzes.filter((q) => q.module && path.fileSet.has(q.module)) : [];
  const nextPath = path.next && paths.find((p) => p.id === path.next);
  const titleOf = (f) => (nodeByFile[f] && (nodeByFile[f].title || nodeByFile[f].name)) || f;

  return (
    <div id="empty" className="pr-screen">
      <button type="button" className="back-link" onClick={onBack}>← Roadmaps</button>
      <p className="pr-card__meta"><span className="pr-badge">{DIFFICULTY[path.difficulty]}</span><span>{path.topic}</span></p>
      <h2>{LISTING_COPY.pathHeading(path)}</h2>
      <p className="pr-lead">{path.goal}</p>
      <p className="path-meta"><span>{path.files.length} modules</span><span>{formatDuration(path.minutes)} of reading</span><span>{path.steps.length} steps</span><span>For: {path.audience}</span></p>

      <div className="pr-actions">
        {nextFile
          ? <Button variant="primary" onClick={() => onStart(path.id, nextFile)}>{started ? (activeId === path.id ? 'Continue this path' : 'Continue here') : 'Start this path'}</Button>
          : <span className="pr-badge">Finished</span>}
        {started && <span className="pr-note">{progress.done} of {progress.total} done</span>}
      </div>
      {started && <ProgressBar done={progress.done} wip={progress.wip} total={progress.total} />}
      {!nextFile && (
        <div className="path-milestone-banner" style={{ marginTop: 'var(--space-4)' }}>
          <h3 className="path-milestone-title">Completion record</h3>
          <p className="path-milestone-desc">
            You completed all {path.files.length} modules ({formatDuration(path.minutes)}). Claim a shareable completion page for your LinkedIn profile. It shows your Google account name to anyone with the link, never your email.
          </p>
          {user ? (
            <div style={{ display: 'grid', gap: 'var(--space-2)', marginTop: 'var(--space-3)', maxWidth: '460px' }}>
              <input
                type="url"
                className="ui-input"
                placeholder="Optional milestone project URL (https://github.com/...)"
                value={projectUrl}
                onChange={(e) => setProjectUrl(e.target.value)}
                aria-label="Optional milestone project URL"
              />
              {certError && <p className="cp-problem" role="status">{certError}</p>}
              <div>
                <Button
                  variant="primary"
                  loading={certBusy}
                  onClick={async () => {
                    setCertBusy(true);
                    setCertError('');
                    try {
                      const res = await claimCertificate({ pathId: path.id, projectUrl });
                      if (onOpenCertificate) onOpenCertificate(res.certificate.id);
                    } catch (err) {
                      setCertError(err && err.message ? err.message : 'Could not issue certificate.');
                    } finally {
                      setCertBusy(false);
                    }
                  }}
                >
                  View completion certificate
                </Button>
              </div>
            </div>
          ) : (
            <p className="pr-note" style={{ marginTop: 'var(--space-2)' }}>
              <button type="button" className="signin-link" onClick={onLogin}>Sign in with Google</button> to claim your shareable completion certificate.
            </p>
          )}
        </div>
      )}

      <h3>Before you start</h3>
      <ul className="pr-list">{path.prerequisites.map((t) => <li key={t}>{t}</li>)}</ul>
      <h3>What you will cover</h3>
      <ul className="pr-list">{path.skills.map((t) => <li key={t}>{t}</li>)}</ul>

      {path.milestone && (
        <section className="path-milestone-banner" aria-label="Capstone milestone project">
          <div className="path-milestone-badge"><TrophyIcon className="milestone-trophy" aria-hidden="true" /> Path capstone</div>
          <h3 className="path-milestone-title">{path.milestone.title}</h3>
          <p className="path-milestone-desc">{path.milestone.description}</p>
          {path.milestone.resources?.length > 0 && (
            <ul className="pr-list">
              {path.milestone.resources.map(({ href, title }) => (
                <li key={href}><a href={href}>{title}</a></li>
              ))}
            </ul>
          )}
          {path.milestone.deliverables?.length > 0 && (
            <div className="path-milestone-deliverables">
              <strong>Milestone Deliverables & Verification:</strong>
              <ul>
                {path.milestone.deliverables.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <h3>The curriculum</h3>
      <ol className="path-steps">
        {path.steps.map((step) => {
          const stepDone = step.files.filter((f) => statusMap[f] === 'done').length;
          return (
          <li key={step.dir}>
            <details className="path-step" open={stepDone < step.files.length || path.steps.length === 1}>
            <summary><h3>{step.title}</h3><span className="pr-note">{stepDone} of {step.files.length} done</span></summary>
            <ul className="path-modules">
              {step.files.map((f) => (
                <li key={f}>
                  <span className="path-dot" data-s={statusMap[f] || 'todo'} role="img" aria-label={{ done: 'Done', wip: 'In progress' }[statusMap[f]] || 'Not started'} />
                  <a href={routeUrl(f)} onClick={(e) => { e.preventDefault(); onOpenFile(f); }}>{titleOf(f)}</a>
                </li>
              ))}
            </ul>
            </details>
          </li>
          );
        })}
      </ol>

      {quizzes.length > 0 && (
        <>
          <h3>Practise it</h3>
          <ul className="pr-list">
            {quizzes.map((q) => <li key={q.slug}><a href={pageUrl(PRACTICE_ROUTE, `quiz/${q.slug}`)} onClick={(e) => { e.preventDefault(); onOpenQuiz(q.slug); }}>Quiz: {q.title}</a></li>)}
          </ul>
        </>
      )}
      {nextPath && <p className="pr-note">After this: <a href={pathUrl(nextPath.id)} onClick={(e) => { e.preventDefault(); onOpenPath(nextPath.id); }}>{nextPath.title}</a></p>}
    </div>
  );
}
