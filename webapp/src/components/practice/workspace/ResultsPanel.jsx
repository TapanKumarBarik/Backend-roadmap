import { useEffect, useState } from 'react';
import { WS } from '../../../config/codeWorkspace.js';
import { diffParts, firstFailure, parseGotExpected, tally } from '../../../lib/practice/workspace/failure.js';
import { cx } from '../../../lib/cx.js';
import { renderCypherGraphSvg } from '../../../lib/practice/cypherGraphView.js';
import { Button } from '../../ui/Button.jsx';
import { CrossIcon, TickIcon, WarningIcon } from '../../common/icons.jsx';
import ResultTable from '../ResultTable.jsx';

// What a run said, under the editor: the tests one by one with the first failure pinned and opened (what was expected and what came back, with what differs
// marked), what the code printed, and a place to try an input of one's own. Everything it shows is what the runner returned (lib/practice/engines.js:
// { loaded, line, stdout, results: [{ name, ok, message }], ms }, and `table` or `graph` for a query); it judges nothing itself.

/** `before[middle]after` with the middle marked, so what differs is seen without reading both. */
function Marked({ parts }) {
  const [before, middle, after] = parts;
  return (
    <code className="cw-val">
      {before}
      {middle && <mark className="cw-val__diff">{middle}</mark>}
      {after}
    </code>
  );
}

/** One failure's message: "got X, expected Y" as two lines with what differs marked, anything else as the text it is. */
function Failure({ message }) {
  const pair = parseGotExpected(message);
  if (!pair) return message ? <p className="cp-test__msg">{message}</p> : null;
  const d = diffParts(pair.expected, pair.got);
  return (
    <dl className="cw-diff cp-test__detail">
      <div className="cw-diff__row is-expected">
        <dt>{WS.results.expected}</dt>
        <dd><Marked parts={d.left} /></dd>
      </div>
      <div className="cw-diff__row is-got">
        <dt>{WS.results.got}</dt>
        <dd><Marked parts={d.right} /></dd>
      </div>
    </dl>
  );
}

function TestRow({ test, pinned }) {
  const [open, setOpen] = useState(false);
  const detail = !test.ok && test.message && !pinned;
  return (
    <li className={cx('cp-test', test.ok ? 'is-pass' : 'is-fail', pinned && 'is-pinned')}>
      <span className="cp-test__icon" aria-hidden="true">{test.ok ? <TickIcon /> : <CrossIcon />}</span>
      <div className="cp-test__body">
        <div className="cp-test__line">
          <span className="cp-test__state">{test.ok ? WS.results.passed : WS.results.failed}</span>
          <code className="cp-test__name">{test.name}</code>
          {pinned && <span className="cp-test__note">{WS.results.firstFailure}</span>}
          {detail && (
            <button type="button" className="cp-test__more" aria-expanded={open} onClick={() => setOpen(!open)}>{WS.results.showMessage}</button>
          )}
        </div>
        {detail && open && <Failure message={test.message} />}
      </div>
    </li>
  );
}

/** The results of the last run, or what stands in their place (waiting, a runner that would not start, a program that did not load). */
function RunResults({ phase, current, outcome, boot, onRetry, words, timeoutMs, onOpenOutput }) {
  const result = outcome && outcome.result;
  const failed = result && !result.loaded ? firstFailure(result.results) : -1;
  // a new answer is read from its top: the summary, then the first failure
  useEffect(() => { const body = document.getElementById('cw-rt-panel'); if (body) body.scrollTop = 0; }, [result]);

  if (phase === 'running') {
    return (
      <div className="cp-results" role="status" aria-live="polite">
        <p className="cp-wait"><span className="cp-spinner" aria-hidden="true" />{boot === 'booting' ? words.starting : words.running}</p>
        {boot === 'booting' ? <p className="cp-note">{words.startingNote}</p> : current && <p className="cp-note"><code>{current}</code></p>}
      </div>
    );
  }
  if (boot === 'unsupported') return <div className="cp-results"><p className="cp-problem"><WarningIcon aria-hidden="true" /> {words.unsupported}</p></div>;
  if (!outcome && boot === 'broken') {
    return (
      <div className="cp-results">
        <p className="cp-problem"><WarningIcon aria-hidden="true" /> {words.broken}</p>
        <Button size="sm" onClick={onRetry}>{words.retry}</Button>
      </div>
    );
  }
  if (!outcome) return <div className="cp-results" role="status" aria-live="polite"><p className="cp-note">{words.idle}</p></div>;

  if (outcome.error) {
    const { kind, detail } = outcome.error;
    const text = kind === 'timeout' ? words.timeout(timeoutMs / 1000, detail) : kind === 'broken' ? words.broken : kind === 'unsupported' ? words.unsupported : kind === 'stack' ? words.stack : words.crashed(detail || outcome.error.message);
    return (
      <div className="cp-results" role="status" aria-live="polite">
        <p className="cp-problem"><WarningIcon aria-hidden="true" /> {text}</p>
        {kind === 'broken' && <Button size="sm" onClick={onRetry}>{words.retry}</Button>}
      </div>
    );
  }

  if (result.loaded) {
    return (
      <div className="cp-results" role="status" aria-live="polite">
        <p className="cp-problem"><CrossIcon aria-hidden="true" /> {words.loadError(result.loaded, result.line)}</p>
        {result.stdout ? <><h4 className="cp-sub">{words.printed}</h4><pre className="cp-out">{result.stdout}</pre></> : null}
      </div>
    );
  }

  const { passed, total, all } = tally(result.results);
  const bad = failed >= 0 ? result.results[failed] : null;
  const lines = result.stdout ? result.stdout.replace(/\n$/, '').split('\n').length : 0;
  return (
    <div className="cp-results" role="status" aria-live="polite">
      <div className={cx('cp-summary', all ? 'is-pass' : 'is-fail')}>
        <span className="cp-summary__icon" aria-hidden="true">{all ? <TickIcon /> : <CrossIcon />}</span>
        <strong>{all ? words.allPass : words.passing(passed, total)}</strong>
        <span className="cp-meter" aria-hidden="true"><span style={{ width: `${total ? (passed / total) * 100 : 0}%` }} /></span>
        {result.ms != null && <span className="cp-took">{words.took(result.ms)}</span>}
        {lines > 0 && <button type="button" className="cw-link" onClick={onOpenOutput}>{WS.results.openOutput} ({lines})</button>}
      </div>
      {bad && (
        <div className="cw-pin" role="group" aria-label={WS.results.firstFailure}>
          <p className="cw-pin__h"><CrossIcon aria-hidden="true" /> {WS.results.firstFailure}</p>
          <code className="cp-test__name">{bad.name}</code>
          <Failure message={bad.message} />
          <p className="cp-note">{words.failedLead}</p>
        </div>
      )}
      {result.table && <ResultTable table={result.table} />}
      {result.graph && result.graph.nodes && result.graph.nodes.length > 0 && (
        <div dangerouslySetInnerHTML={{ __html: renderCypherGraphSvg(result.graph) }} />
      )}
      <ul className="cp-tests" aria-label={WS.results.allTests}>
        {result.results.map((r, i) => <TestRow key={`${i}-${r.name}`} test={r} pinned={i === failed} />)}
      </ul>
    </div>
  );
}

/** What the last run's code printed, apart from the tests. */
function Output({ outcome }) {
  const text = outcome && outcome.result && outcome.result.stdout;
  return (
    <div className="cp-results">
      {text ? <pre className="cp-out cw-printed" tabIndex={0} aria-label={WS.results.printed}>{text}</pre> : <p className="cp-note">{WS.results.printedNone}</p>}
      <p className="cp-note">{WS.results.printedNote}</p>
    </div>
  );
}

/** A box to type a call or a few lines in, and what they printed: the learner's code run on an input of their own, with no tests. */
function CustomTest({ custom }) {
  const { input, onInput, running, answer, onRun, onClear, suggestion } = custom;
  return (
    <div className="cw-custom">
      <p className="cp-note">{WS.custom.lead}</p>
      <label className="cw-custom__label" htmlFor="cw-custom-input">{WS.custom.input}</label>
      <textarea
        id="cw-custom-input"
        className="cw-custom__input"
        rows={4}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        value={input}
        placeholder={WS.custom.placeholder(suggestion)}
        onChange={(event) => onInput(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); onRun(); } }}
        aria-keyshortcuts="Control+Enter"
      />
      <div className="cw-custom__actions">
        <Button size="sm" variant="primary" loading={running} disabled={!input.trim()} onClick={onRun}>{running ? WS.custom.running : WS.custom.run}</Button>
        <kbd className="cp-bar__keys">Ctrl+Enter</kbd>
        {answer && <Button size="sm" variant="ghost" onClick={onClear}>{WS.custom.clear}</Button>}
      </div>
      <div className="cw-custom__out" role="status" aria-live="polite">
        {answer && answer.error && <p className="cp-problem"><WarningIcon aria-hidden="true" /> <span><strong>{WS.custom.error}:</strong> {answer.error}</span></p>}
        {answer && (answer.output || !answer.error) && (
          <>
            <h4 className="cp-sub">{WS.custom.output}</h4>
            {answer.output ? <pre className="cp-out cw-printed" tabIndex={0}>{answer.output}</pre> : <p className="cp-note">{WS.custom.nothing}</p>}
          </>
        )}
      </div>
    </div>
  );
}

/**
 * The tabs and what is under them. `run` is what RunResults needs; `custom` is null when the problem cannot take an input of its own (a query is judged on its
 * data), in which case that tab is not there at all.
 */
export default function ResultsPanel({ tab, onTab, run, custom, hasOutput }) {
  const tabs = [{ id: 'results', label: WS.results.tabs.results }];
  if (hasOutput) tabs.push({ id: 'output', label: WS.results.tabs.output });
  if (custom) tabs.push({ id: 'custom', label: WS.results.tabs.custom });
  const current = tabs.some((t) => t.id === tab) ? tab : 'results';
  return (
    <div className="cw-results">
      <div className="cw-results__bar">
        <h3 className="cp-results-h sr-only">{WS.results.label}</h3>
        <div role="tablist" aria-label={WS.results.label} className="cw-subtabs">
          {tabs.map((t, i) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`cw-rt-${t.id}`}
              aria-selected={current === t.id}
              aria-controls="cw-rt-panel"
              tabIndex={current === t.id ? 0 : -1}
              className="cw-subtab"
              onClick={() => onTab(t.id)}
              onKeyDown={(event) => {
                const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                if (!step) return;
                event.preventDefault();
                const to = tabs[(i + step + tabs.length) % tabs.length].id;
                onTab(to);
                requestAnimationFrame(() => document.getElementById(`cw-rt-${to}`)?.focus());
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="cw-results__body" id="cw-rt-panel" role="tabpanel" aria-labelledby={`cw-rt-${current}`}>
        {current === 'results' && <RunResults {...run} onOpenOutput={() => onTab('output')} />}
        {current === 'output' && <Output outcome={run.outcome} />}
        {current === 'custom' && custom && <CustomTest custom={custom} />}
      </div>
    </div>
  );
}
