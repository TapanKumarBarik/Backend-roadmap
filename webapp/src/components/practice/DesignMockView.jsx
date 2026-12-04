import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { useLoader } from '../../hooks/useLoader.js';
import { useLocalJson } from '../../hooks/useLocalJson.js';
import { mockKey } from '../../lib/practice/progressKeys.js';
import { STORAGE } from '../../config/index.js';
import { DIFFICULTY } from '../../config/practice.js';
import { cx } from '../../lib/cx.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import Loading from '../common/Loading.jsx';
import ContentMarkdown from './ContentMarkdown.jsx';

const DiagramEditor = lazy(() => import('../workspace/DiagramEditor.jsx'));

// The parts a system design is drawn with, one click each on the board's palette.
const DESIGN_PARTS = [
  { label: 'Client', shape: 'circle' },
  { label: 'Load balancer', shape: 'rect' },
  { label: 'API gateway', shape: 'rect' },
  { label: 'Service', shape: 'rounded' },
  { label: 'Database', shape: 'database' },
  { label: 'Cache', shape: 'database' },
  { label: 'Queue', shape: 'rect' },
  { label: 'Object storage', shape: 'database' },
  { label: 'CDN', shape: 'rect' }
];
const SECOND = 1000;
const EMPTY_DIAGRAM = { nodes: [], edges: [] };
const clock = (ms) => {
  const s = Math.max(0, Math.round(ms / SECOND));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

let questionsPromise = null;
function fetchDesignQuestions() {
  if (!questionsPromise) {
    questionsPromise = fetch('/runner/design-questions.json')
      .then((res) => (res.ok ? res.json() : { questions: [] }))
      .catch(() => ({ questions: [] }));
  }
  return questionsPromise;
}

export default function DesignMockView({ slug: questionFromUrl, onBack, onOpenFile, onMark = () => {} }) {
  usePageTitle('Design Mock Interview');
  const { data } = useLoader(fetchDesignQuestions, []);
  const questions = useMemo(() => (data && data.questions) || [], [data]);

  const [filter, setFilter] = useState('all');
  const [run, setRun] = useLocalJson(STORAGE.designMockRun, null);
  const [history, setHistory] = useLocalJson(STORAGE.mockHistory, []);
  const [showDiagram, setShowDiagram] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [savedScore, setSavedScore] = useState(null);

  const activeQuestion = useMemo(
    () => (run ? questions.find((q) => q.id === run.questionId) : null),
    [run, questions]
  );

  useEffect(() => {
    if (!run || run.phase !== 'active') return undefined;
    const tick = setInterval(() => setNow(Date.now()), SECOND);
    return () => clearInterval(tick);
  }, [run]);

  useEffect(() => {
    if (run && run.phase === 'active' && run.endsAt <= now) {
      setRun((old) => (old ? { ...old, phase: 'review' } : old));
    }
  }, [run, now, setRun]);

  useEffect(() => {
    if (questionFromUrl && questions.length && !run) {
      const match = questions.find((q) => q.id === questionFromUrl);
      if (match) {
        const at = Date.now();
        setRun({
          questionId: match.id,
          startedAt: at,
          endsAt: at + match.minutes * 60 * SECOND,
          phase: 'active',
          notes: '',
          diagram: EMPTY_DIAGRAM,
          scores: {}
        });
      }
    }
  }, [questionFromUrl, questions, run, setRun]);

  const filtered = useMemo(
    () => (filter === 'all' ? questions : questions.filter((q) => q.kind === filter)),
    [questions, filter]
  );

  const startQuestion = (q) => {
    const at = Date.now();
    setSavedScore(null);
    setShowDiagram(false);
    setRun({
      questionId: q.id,
      startedAt: at,
      endsAt: at + q.minutes * 60 * SECOND,
      phase: 'active',
      notes: '',
      diagram: EMPTY_DIAGRAM,
      scores: {}
    });
  };

  const finishEarly = () => {
    setRun((old) => (old ? { ...old, phase: 'review' } : old));
  };

  const saveSelfScore = () => {
    if (!activeQuestion || !run) return;
    const total = activeQuestion.rubric.reduce((sum, item) => sum + (Number(run.scores[item.id]) || 0), 0);
    const max = activeQuestion.rubric.length * 2;
    const percent = Math.round((total / max) * 100);
    const when = new Date().toISOString();
    onMark(mockKey(`design-${activeQuestion.id}`, when), 'done');
    setHistory((old) => [{ at: when, track: `design-${activeQuestion.id}`, label: activeQuestion.title, percent }, ...(old || [])].slice(0, 10));
    setSavedScore({ total, max, percent });
  };

  if (!data) return <div id="empty" className="pr-screen"><Loading /></div>;

  return (
    <div id="empty" className="pr-screen">
      <button type="button" className="back-link" onClick={onBack}>&larr; Practice</button>
      <h2>Timed Design Interview</h2>
      <p className="home-sub">Pick an LLD or System Design prompt, work against a 45-minute clock with notes and a diagram board, then self-score against the model answer.</p>

      {!run && (
        <>
          <div className="pr-modes">
            {[
              { id: 'all', label: `All (${questions.length})` },
              { id: 'system-design', label: 'System Design' },
              { id: 'lld', label: 'Low-Level Design' }
            ].map((tab) => (
              <Button key={tab.id} size="sm" variant={filter === tab.id ? 'primary' : 'ghost'} onClick={() => setFilter(tab.id)}>
                {tab.label}
              </Button>
            ))}
          </div>

          <div className="me-grid">
            {filtered.map((q) => (
              <Card key={q.id} style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                <p className="pr-card__meta">
                  <span className="pr-badge">{q.kind === 'lld' ? 'LLD' : 'System Design'}</span>
                  <span>{DIFFICULTY[q.difficulty] || q.difficulty}</span>
                  <span>{q.minutes} min</span>
                </p>
                <h3 className="pr-card__title" style={{ margin: 0 }}>{q.title}</h3>
                <p className="pr-note" style={{ margin: 0 }}>{q.prompt}</p>
                <div style={{ marginTop: 'auto', paddingTop: 'var(--space-2)' }}>
                  <Button size="sm" variant="primary" onClick={() => startQuestion(q)}>Start {q.minutes}-min interview</Button>
                </div>
              </Card>
            ))}
          </div>

          {history && history.filter((h) => String(h.track || '').startsWith('design-')).length > 0 && (
            <section className="me-section" aria-label="Recent design interviews">
              <h3>Recent design scores</h3>
              <ul className="me-list">
                {history.filter((h) => String(h.track || '').startsWith('design-')).slice(0, 6).map((h, i) => (
                  <li key={`${h.at}-${i}`}>
                    <span>{h.label}</span>
                    <small>{h.percent}% · {new Date(h.at).toLocaleDateString()}</small>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {run && activeQuestion && run.phase === 'active' && (
        <>
          <div className="pr-bar" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-3)', margin: 'var(--space-4) 0' }}>
            <span className={cx('pr-timer', run.endsAt - now < 5 * 60 * SECOND && 'is-low')} aria-live="off">
              {clock(run.endsAt - now)}
            </span>
            <strong>{activeQuestion.title}</strong>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 'var(--space-2)' }}>
              <Button size="sm" variant="secondary" onClick={() => setShowDiagram((s) => !s)}>
                {showDiagram ? 'Hide diagram board' : 'Open diagram board'}
              </Button>
              <Button size="sm" variant="primary" onClick={finishEarly}>Finish &amp; self-score</Button>
              <Button size="sm" variant="ghost" onClick={() => setRun(null)}>Discard</Button>
            </div>
          </div>

          <Card style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
            <p style={{ margin: 0 }}>{activeQuestion.prompt}</p>
          </Card>

          <label style={{ display: 'block', marginBottom: 'var(--space-2)', fontWeight: 600 }} htmlFor="design-mock-notes">
            Your architecture, API, data model &amp; trade-offs
          </label>
          <textarea
            id="design-mock-notes"
            className="ui-input"
            rows={12}
            style={{ width: '100%', fontFamily: 'var(--mono)', fontSize: 'var(--text-sm)' }}
            placeholder="Outline requirements, capacity estimates, API endpoints, schema/classes, scaling, and failure modes..."
            value={run.notes || ''}
            onChange={(e) => setRun((old) => (old ? { ...old, notes: e.target.value } : old))}
          />

          {showDiagram && (
            <div style={{ marginTop: 'var(--space-4)' }}>
              <Suspense fallback={<Loading />}>
                <DiagramEditor
                  presets={DESIGN_PARTS}
                  title={activeQuestion ? activeQuestion.title : 'design'}
                  model={run.diagram || EMPTY_DIAGRAM}
                  onChange={(model) => setRun((old) => (old ? { ...old, diagram: model } : old))}
                />
              </Suspense>
            </div>
          )}
        </>
      )}

      {run && activeQuestion && run.phase === 'review' && (
        <>
          <div className="pr-bar" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-3)', margin: 'var(--space-4) 0' }}>
            <span className="pr-badge">Self-review</span>
            <strong>{activeQuestion.title}</strong>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 'var(--space-2)' }}>
              {activeQuestion.module && (
                <Button size="sm" variant="ghost" onClick={() => onOpenFile(activeQuestion.module)}>Open lesson</Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => { setRun(null); setSavedScore(null); }}>Back to prompts</Button>
            </div>
          </div>

          <div className="me-grid" style={{ alignItems: 'start' }}>
            <Card style={{ padding: 'var(--space-4)' }}>
              {run.notes && run.notes.trim() && (
                <details style={{ marginBottom: 'var(--space-3)' }} open>
                  <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Your notes</summary>
                  <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'var(--mono)', fontSize: 'var(--text-sm)', marginTop: 'var(--space-2)' }}>{run.notes}</pre>
                </details>
              )}
              <h3>Model answer</h3>
              <ContentMarkdown className="cp-md" text={activeQuestion.modelAnswer} />
            </Card>

            <Card style={{ padding: 'var(--space-4)' }}>
              <h3>Scorecard rubric</h3>
              <p className="pr-note">Rate each area: 0 = missed, 1 = partial, 2 = strong.</p>
              <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
                {activeQuestion.rubric.map((item) => {
                  const val = run.scores[item.id] ?? null;
                  return (
                    <div key={item.id} style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: 'var(--space-2)' }}>
                      <strong>{item.label}</strong>
                      <p className="pr-note" style={{ margin: '4px 0 8px' }}>{item.hint}</p>
                      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                        {[0, 1, 2].map((pts) => (
                          <Button
                            key={pts}
                            size="sm"
                            variant={val === pts ? 'primary' : 'ghost'}
                            onClick={() => setRun((old) => (old ? { ...old, scores: { ...old.scores, [item.id]: pts } } : old))}
                          >
                            {pts === 0 ? '0 · Missed' : pts === 1 ? '1 · Partial' : '2 · Strong'}
                          </Button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pr-actions" style={{ marginTop: 'var(--space-4)' }}>
                <Button variant="primary" onClick={saveSelfScore}>Save score to history</Button>
                {savedScore && (
                  <span className="pr-badge" role="status">Saved: {savedScore.total}/{savedScore.max} ({savedScore.percent}%)</span>
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
