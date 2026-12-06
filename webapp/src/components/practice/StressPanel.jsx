import { useState } from 'react';
import { advise } from '../../lib/practice/designSim.js';
import { Button } from '../ui/Button.jsx';

// The results of the stress test under the whiteboard: the score, one card for each scenario (click one to watch it on the board), and what to fix first.
// `test` is designSim's stressTest answer; the board itself draws the chosen scenario.

export const fmtRate = (n) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));
const VERDICT = { pass: 'Holds', degraded: 'Struggles', down: 'Breaks' };

/** One line on why a scenario went the way it did. */
function why(run) {
  const { sim, verdict } = run;
  if (verdict === 'pass') return sim.ms ? `Everything answers, in about ${Math.round(sim.ms)} ms.` : 'Everything answers.';
  const b = sim.bottleneck;
  if (sim.warnings.length && sim.success === 0) return sim.warnings[0];
  if (!b) return 'Requests are being lost on the way.';
  const name = b.label || b.kind;
  if (b.status === 'down') return `The ${name} is down, and nothing else can take its place.`;
  return `The ${name} is at ${Math.round(b.util * 100)}% of what it can do, so it turns away ${Math.round((1 - 1 / Math.max(1, b.util)) * 100)}% of what reaches it.`;
}

/** The strip above the board: the score and one chip for each scenario, so a scenario can be picked and watched without scrolling. */
export function StressStrip({ test, scenarioId, onPick, playing, onPlay }) {
  const tone = test.score >= 90 ? 'great' : test.score >= 65 ? 'ok' : 'low';
  return (
    <div className="st-strip" role="group" aria-label="Scenarios to watch on the board">
      <span className={`st-mini is-${tone}`}><b>{test.score}</b>/100</span>
      <div className="st-chips">
        {test.runs.filter((r) => !r.skipped).map((r) => (
          <button key={r.scenario.id} type="button" className={`st-chip is-${r.verdict}${scenarioId === r.scenario.id ? ' is-active' : ''}`} aria-pressed={scenarioId === r.scenario.id} title={r.scenario.text} onClick={() => onPick(r.scenario.id)}>
            <i aria-hidden="true" />{r.scenario.name}<b>{Math.round(r.sim.success * 100)}%</b>
          </button>
        ))}
      </div>
      <Button size="sm" variant={playing ? 'primary' : 'secondary'} onClick={onPlay}>{playing ? 'Stop' : 'Play the scenarios'}</Button>
    </div>
  );
}

export default function StressPanel({ model, test, problem, scenarioId, onPick, onOpenFile }) {
  const [copied, setCopied] = useState('');
  const tip = advise(model, test);

  const share = async () => {
    const text = `My ${problem.title.replace(/\s*\(.*\)$/, '')} design scored ${test.score}/100 on the stress test: it holds in ${test.passed} of ${test.total} scenarios. Try yours: https://backendroadmap.com/practice/whiteboard`;
    try { await navigator.clipboard.writeText(text); setCopied('Copied. Paste it anywhere.'); } catch { setCopied(text); }
  };

  const tone = test.score >= 90 ? 'great' : test.score >= 65 ? 'ok' : 'low';
  return (
    <section className="st-panel" aria-label="Stress test results">
      <div className="st-head">
        <div className={`st-score is-${tone}`} role="img" aria-label={`Score ${test.score} out of 100`}>
          <b>{test.score}</b><span>/ 100</span>
        </div>
        <div className="st-head__text">
          <h3>Stress test</h3>
          <p>Holds in <strong>{test.passed} of {test.total}</strong> scenarios. Running cost: <strong>{test.cost}</strong> units. Traffic: <strong>{fmtRate(test.base.offered.r + test.base.offered.w)}</strong> requests a second at peak, {Math.round((test.base.offered.r / (test.base.offered.r + test.base.offered.w || 1)) * 100)}% reads.</p>
          <div className="st-actions">
            <Button size="sm" variant="secondary" onClick={share}>Copy my result</Button>
          </div>
          {copied && <p className="st-note" role="status">{copied}</p>}
        </div>
      </div>

      <ul className="st-cards" role="list">
        {test.runs.map((run) => {
          const s = run.scenario;
          if (run.skipped) return (
            <li key={s.id} className="st-card is-skipped"><h4>{s.name}</h4><p>Skipped: your design has no {s.needs === 'db' ? 'database' : s.needs === 'lb' ? 'load balancer' : s.needs === 'cache' ? 'cache' : s.needs}.</p></li>
          );
          return (
            <li key={s.id}>
              <button type="button" className={`st-card is-${run.verdict}${scenarioId === s.id ? ' is-active' : ''}`} aria-pressed={scenarioId === s.id} onClick={() => onPick(s.id)}>
                <span className="st-card__top"><h4>{s.name}</h4><span className="st-pill">{VERDICT[run.verdict]}</span></span>
                <span className="st-bar" aria-hidden="true"><i style={{ width: `${Math.round(run.sim.success * 100)}%` }} /></span>
                <span className="st-card__num"><b>{Math.round(run.sim.success * 100)}%</b> of requests served{run.sim.ms ? ` · about ${Math.round(run.sim.ms)} ms` : ''}</span>
                <span className="st-card__why">{why(run)}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {test.runs.find((r) => !r.skipped && r.sim.warnings.length) && (
        <ul className="st-warn">
          {[...new Set(test.runs.filter((r) => !r.skipped).flatMap((r) => r.sim.warnings))].map((w) => <li key={w}>{w}</li>)}
        </ul>
      )}

      <div className="st-fix">
        <h4>{test.passed === test.total ? 'All scenarios hold' : 'Fix this first'}</h4>
        <p>{tip.text}</p>
        {tip.lesson && onOpenFile && <button type="button" className="link" onClick={() => onOpenFile(tip.lesson)}>Read the lesson &rarr;</button>}
      </div>
    </section>
  );
}
