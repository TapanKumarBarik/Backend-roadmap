import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { useLoader } from '../../hooks/useLoader.js';
import { useLocalJson } from '../../hooks/useLocalJson.js';
import { dayName, dayNumber } from '../../lib/practice/days.js';
import { pickDailyRounds, scoreRound, shareCardText } from '../../lib/practice/tradeoffGame.js';
import { STORAGE } from '../../config/index.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import Loading from '../common/Loading.jsx';

let bankPromise = null;
function fetchTradeoffBank() {
  if (!bankPromise) {
    bankPromise = fetch('/runner/tradeoff-puzzles.json')
      .then((res) => (res.ok ? res.json() : { scenarios: [] }))
      .catch(() => ({ scenarios: [] }));
  }
  return bankPromise;
}

export default function TradeoffGameView({ onBack, onOpenFile, onMark = () => {} }) {
  usePageTitle('Pick the Right Tool · Daily Trade-off');
  const { data } = useLoader(fetchTradeoffBank, []);
  const today = dayName();
  const todayNum = dayNumber();

  const rounds = useMemo(
    () => pickDailyRounds((data && data.scenarios) || [], todayNum, 3),
    [data, todayNum]
  );

  const [saved, setSaved] = useLocalJson(STORAGE.tradeoffRun, null);
  const run = useMemo(() => (saved && saved.day === today ? saved : { day: today, picks: {}, done: false }), [saved, today]);
  const [step, setStep] = useState(0);
  const initializedStep = useRef(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initializedStep.current || !rounds.length) return;
    initializedStep.current = true;
    const firstUnpicked = rounds.findIndex((r) => !(run.picks && r.id in run.picks));
    setStep(firstUnpicked === -1 ? 0 : firstUnpicked);
  }, [rounds, run]);

  const allPicked = rounds.length > 0 && rounds.every((r) => run.picks && r.id in run.picks);
  const showSummary = run.done || (allPicked && step >= rounds.length);
  const current = rounds[Math.min(step, Math.max(0, rounds.length - 1))];
  const pickedId = run.picks && current ? run.picks[current.id] : null;
  const verdict = current && pickedId ? scoreRound(current, pickedId) : null;
  const totalCorrect = rounds.filter((r) => run.picks && run.picks[r.id] === r.answer).length;

  const choose = useCallback((optionId) => {
    if (!current || pickedId) return;
    const nextPicks = { ...(run.picks || {}), [current.id]: optionId };
    const finishedNow = rounds.every((r) => r.id in nextPicks);
    setSaved({ day: today, picks: nextPicks, done: false });
    if (finishedNow) onMark(`practice/tradeoff/${today}`, 'done');
  }, [current, pickedId, run.picks, rounds, setSaved, today, onMark]);

  const nextRound = useCallback(() => {
    if (step < rounds.length - 1) setStep(step + 1);
    else setSaved({ ...run, done: true });
  }, [step, rounds.length, setSaved, run]);

  useEffect(() => {
    if (!current || showSummary) return undefined;
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (!pickedId) {
        const idx = k === '1' || k === 'a' ? 0 : k === '2' || k === 'b' ? 1 : k === '3' || k === 'c' ? 2 : -1;
        if (idx >= 0 && current.options[idx]) {
          e.preventDefault();
          choose(current.options[idx].id);
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        nextRound();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current, showSummary, pickedId, choose, nextRound]);

  if (!data) return <div id="empty" className="pr-screen"><Loading /></div>;
  if (!rounds.length) return <div id="empty" className="pr-screen"><button type="button" className="back-link" onClick={onBack}>&larr; Practice</button><p>No trade-off rounds available.</p></div>;

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareCardText(today, rounds, run.picks || {}));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked */ }
  };

  return (
    <div id="empty" className="pr-screen dr-screen">
      <button type="button" className="back-link" onClick={onBack}>&larr; Practice</button>
      <h2>Pick the Right Tool</h2>
      <p className="home-sub">3 rapid-fire architecture trade-offs for {today}. Lock in a choice and see why the alternatives fail.</p>

      {!showSummary && current && (
        <>
          <div className="pr-progress">
            <p className="pr-progress__text">Round {step + 1} of {rounds.length} · <span className="pr-badge">{current.topic}</span></p>
            <div className="pr-progress__bar" role="progressbar" aria-valuemin={1} aria-valuemax={rounds.length} aria-valuenow={step + 1}>
              <span style={{ width: `${((step + 1) / rounds.length) * 100}%` }} />
            </div>
          </div>

          <Card style={{ padding: 'var(--space-5)', margin: 'var(--space-4) 0' }}>
            <p className="cd-label">Constraints</p>
            <p style={{ fontSize: 'var(--text-lg)', fontWeight: 600, margin: '6px 0 0' }}>{current.constraints}</p>
          </Card>

          <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
            {current.options.map((opt, idx) => {
              const isPicked = pickedId === opt.id;
              const isAnswer = opt.id === current.answer;
              const revealed = Boolean(verdict);
              let border = 'var(--border)';
              let bg = 'var(--bg-raised)';
              if (revealed && isAnswer) { border = 'var(--accent)'; bg = 'var(--signal-bg)'; }
              else if (revealed && isPicked && !isAnswer) { border = 'var(--danger)'; }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={revealed}
                  onClick={() => choose(opt.id)}
                  style={{
                    textAlign: 'left',
                    padding: 'var(--space-4)',
                    borderRadius: 'var(--r-md)',
                    border: `1.5px solid ${border}`,
                    background: bg,
                    color: 'var(--fg)',
                    cursor: revealed ? 'default' : 'pointer',
                    display: 'grid',
                    gap: '4px'
                  }}
                >
                  <strong>{String.fromCharCode(65 + idx)}. {opt.label}</strong>
                  <span className="pr-note" style={{ margin: 0 }}>{opt.summary}</span>
                </button>
              );
            })}
          </div>

          {verdict && (
            <Card style={{ padding: 'var(--space-4)', marginTop: 'var(--space-4)' }} role="status">
              <p style={{ margin: '0 0 8px' }}>
                <strong>{verdict.correct ? '🟩 Right call.' : '🟥 Not the best fit.'}</strong> {verdict.whyRight}
              </p>
              <ul className="pr-list" style={{ margin: '0 0 8px' }}>
                {current.options.filter((o) => o.id !== current.answer).map((o) => (
                  <li key={o.id}><strong>Why {o.label} fails:</strong> {current.whyOthersFail[o.id]}</li>
                ))}
              </ul>
              <div className="pr-actions">
                <Button variant="primary" onClick={nextRound}>
                  {step < rounds.length - 1 ? 'Next round' : 'See daily scorecard'}
                </Button>
                {current.lesson && (
                  <Button variant="ghost" onClick={() => onOpenFile(current.lesson)}>Read lesson &rarr;</Button>
                )}
              </div>
            </Card>
          )}
        </>
      )}

      {showSummary && (
        <Card style={{ padding: 'var(--space-5)', marginTop: 'var(--space-4)' }}>
          <p className="pr-card__meta"><span className="pr-badge">Daily Scorecard · {today}</span></p>
          <h3 style={{ marginTop: 'var(--space-2)' }}>{totalCorrect} of {rounds.length} right</h3>
          <p style={{ fontSize: 'var(--text-2xl)', letterSpacing: '4px', margin: 'var(--space-2) 0' }}>
            {rounds.map((r) => (run.picks && run.picks[r.id] === r.answer ? '🟩' : '🟥')).join(' ')}
          </p>
          <ul className="me-list" style={{ margin: 'var(--space-3) 0' }}>
            {rounds.map((r) => {
              const ok = run.picks && run.picks[r.id] === r.answer;
              return (
                <li key={r.id}>
                  <span>{ok ? '🟩' : '🟥'} <strong>{r.topic}:</strong> {r.options.find((o) => o.id === r.answer)?.label}</span>
                  {r.lesson && <small><button type="button" className="link" onClick={() => onOpenFile(r.lesson)}>Lesson &rarr;</button></small>}
                </li>
              );
            })}
          </ul>
          <div className="pr-actions">
            <Button variant="primary" onClick={copyShare}>{copied ? 'Copied result' : 'Share result'}</Button>
            <Button variant="ghost" onClick={() => { setStep(0); setSaved({ ...run, done: false }); }}>Review rounds</Button>
            <Button variant="secondary" onClick={onBack}>More practice</Button>
          </div>
        </Card>
      )}
    </div>
  );
}
