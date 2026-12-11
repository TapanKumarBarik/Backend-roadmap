import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { useLoader } from '../../hooks/useLoader.js';
import { useCodeDraft } from '../../hooks/useCodeDraft.js';
import { useReview } from '../../hooks/useReview.js';
import { problemItem } from '../../lib/practice/review.js';
import { fetchCodeProblem, fetchCodeSolution } from '../../lib/practiceApi.js';
import { engineOf } from '../../lib/practice/engines.js';
import { codeKey } from '../../lib/practice/progressKeys.js';
import { groupByTopic, nextProblem } from '../../lib/practice/codeProgress.js';
import { relatedProblems } from '../../lib/practice/related.js';
import { isCase } from '../../lib/practice/validate.js';
import { DIFFICULTY } from '../../config/practice.js';
import { LISTING_COPY } from '../../config/paths.js';
import { CODE, CODE_TOPICS, DISCUSS, RUNNER, SQL, SQL_CODE, SQL_RUNNER } from '../../config/code.js';
import { CODE_PAGE, familyOf } from '../../config/codePage.js';
import { COMMENT_MAX_CHARS, problemCommentPath } from '../../lib/blog/limits.js';
import { sharedCode } from '../../lib/commentText.js';
import { LOAD_WHAT } from '../../config/messages.js';
import { Button } from '../ui/Button.jsx';
import { ArrowRightIcon, BookIcon, CrossIcon, LightbulbIcon, PlayIcon, TickIcon, WarningIcon } from '../common/icons.jsx';
import Loading from '../common/Loading.jsx';
import LoadError from '../common/LoadError.jsx';
import ContentMarkdown from './ContentMarkdown.jsx';
import CodeEditor from './CodeEditor.jsx';
import ResultTable from './ResultTable.jsx';
import SqlSchema from './SqlSchema.jsx';
import CypherSchema from './CypherSchema.jsx';
import { renderCypherGraphSvg } from '../../lib/practice/cypherGraphView.js';

// The discussion is shut until it is asked for (or the problem is solved), so it is fetched only then.
const CommentsSection = lazy(() => import('../article/CommentsSection.jsx'));

// One coding problem, solved in the page: the statement and its hints on one side, an editor on the other, and below it the results of running the
// learner's Python against the problem's tests (lib/practice/pyRunner.js, in a worker), or of running their SQL query on the problem's tables
// (lib/practice/sqlJudge.js; lib/practice/engines.js says which). A problem solved is saved as a progress mark like a module is
// (lib/practice/progressKeys.js), which is what gives XP, keeps the streak and follows the account.
const levels = Object.keys(DIFFICULTY);
const fence = (code, language) => `\`\`\`${language}\n${code.replace(/\n$/, '')}\n\`\`\``;
const topicLabel = (id) => (CODE_TOPICS.find((t) => t.id === id) || { label: String(id || '').replace(/-/g, ' ') }).label;
// A link inside the app: a plain click opens it here, a click with a modifier (or the middle button) is left to the browser, to open a new tab.
const inApp = (open) => (e) => {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  open();
};

/** How hard a problem is: its name, after one to three bars filled (the palette is ink only, so the bars carry the level, not a colour). */
function Level({ difficulty }) {
  const n = levels.indexOf(difficulty) + 1;
  return (
    <span className="cp-level">
      <span className="cp-level__bars" aria-hidden="true">{levels.map((l, i) => <i key={l} className={i < n ? 'is-on' : undefined} />)}</span>
      {DIFFICULTY[difficulty] || difficulty}
    </span>
  );
}

/** The problems to try next, as cards: the ones this problem's file picks (with why), then more of its topic; and how far the reader is in that topic. */
function RelatedProblems({ items, topic, progress, onOpenItem }) {
  const picked = items.filter((p) => p.picked).length;
  return (
    <section className="cp-related" aria-labelledby="cp-related-h">
      <div className="cp-related__head">
        <div>
          <h3 id="cp-related-h" className="cp-related__h">{CODE_PAGE.related}</h3>
          <p className="cp-note">{CODE_PAGE.relatedLead(picked, items.length > picked, topic)}</p>
        </div>
        {progress && progress.total > 0 && (
          <div className="cp-topic">
            <span className="cp-topic__label">{topic}</span>
            <span className="cp-meter" aria-hidden="true"><span style={{ width: `${(progress.solved / progress.total) * 100}%` }} /></span>
            <span className="cp-topic__count">{CODE_PAGE.topicProgress(progress.solved, progress.total)}</span>
          </div>
        )}
      </div>
      <ul className="cp-related__grid">
        {items.map((p) => (
          <li key={p.slug}>
            <a className={`cp-rel${p.status === 'done' ? ' is-done' : ''}`} data-family={familyOf(p.topic)} href={`/practice/code/${p.slug}/`} onClick={inApp(() => onOpenItem(`code/${p.slug}`))}>
              <span className="cp-rel__top">
                <Level difficulty={p.difficulty} />
                {p.status === 'done' && <span className="cp-state is-done"><TickIcon aria-hidden="true" /> {CODE.solved}</span>}
                {p.status === 'wip' && <span className="cp-state">{CODE.tried}</span>}
              </span>
              <strong className="cp-rel__title">{p.title}</strong>
              <span className={p.why ? 'cp-rel__why' : 'cp-rel__why is-plain'}>{p.why || p.description}</span>
              <span className="cp-rel__foot">
                <span className="cp-rel__topic"><span className="cp-rel__dot" aria-hidden="true" />{topicLabel(p.topic)} · {CODE_PAGE.languages[p.language] || 'Python'}</span>
                <ArrowRightIcon aria-hidden="true" />
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TestList({ results }) {
  return (
    <ul className="cp-tests">
      {results.map((r, i) => (
        <li key={`${i}-${r.name}`} className={r.ok ? 'cp-test is-pass' : 'cp-test is-fail'}>
          <span className="cp-test__icon" aria-hidden="true">{r.ok ? <TickIcon /> : <CrossIcon />}</span>
          <span className="sr-only">{r.ok ? 'Passed: ' : 'Failed: '}</span>
          <div>
            <code className="cp-test__name">{r.name}</code>
            {!r.ok && r.message && <p className="cp-test__msg">{r.message}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** `words` is what the screen says (CODE, or CODE with SQL_CODE over it for a SQL problem); `timeoutMs` is how long the engine of the problem is given. */
function Results({ phase, current, outcome, boot, onRetry, words, timeoutMs }) {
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

  const { result } = outcome;
  const out = result.stdout ? <><h4 className="cp-sub">{words.printed}</h4><pre className="cp-out">{result.stdout}</pre></> : null;
  if (result.loaded) {
    return (
      <div className="cp-results" role="status" aria-live="polite">
        <p className="cp-problem"><CrossIcon aria-hidden="true" /> {words.loadError(result.loaded, result.line)}</p>
        {out}
      </div>
    );
  }
  const passed = result.results.filter((r) => r.ok).length;
  const total = result.results.length;
  const all = total > 0 && passed === total;
  return (
    <div className="cp-results" role="status" aria-live="polite">
      <div className="cp-summary">
        <strong>{all ? words.allPass : words.passing(passed, total)}</strong>
        <span className="cp-meter" aria-hidden="true"><span style={{ width: `${total ? (passed / total) * 100 : 0}%` }} /></span>
        {result.ms != null && <span className="cp-took">{words.took(result.ms)}</span>}
      </div>
      {!all && <p className="cp-note">{words.failedLead}</p>}
      {result.table && <ResultTable table={result.table} />}
      {result.graph && result.graph.nodes && result.graph.nodes.length > 0 && (
        <div dangerouslySetInnerHTML={{ __html: renderCypherGraphSvg(result.graph) }} />
      )}
      <TestList results={result.results} />
      {out}
    </div>
  );
}

/**
 * `mock` is set when the problem is one of a mock interview (components/practice/MockView.jsx): there are no hints, no solution and no discussion, "back" returns
 * to the interview, and each run says how many checks passed (`mock.onRun({ passed, total })`). The code is kept apart from the practice draft of the same problem.
 */
export default function CodeProblemView({ slug, onBack, onOpenFile, onOpenItem, user, onLogin, nodeByFile, catalog, statusMap = {}, onMark = () => {}, mock = null }) {
  const { data: loaded, error, reload } = useLoader(() => fetchCodeProblem(slug), [slug]);
  // opening another problem in this screen keeps the last one's data until the new one arrives: never run the tests of a problem that is not the open one
  const problem = loaded && loaded.slug === slug ? loaded : null;
  usePageTitle(problem && LISTING_COPY.codeTitle(problem.title, problem.language));
  const { code, setCode, reset, changed } = useCodeDraft(mock ? `mock/${slug}` : slug, problem ? problem.starter : null);
  const { answered } = useReview();

  const [boot, setBoot] = useState('booting'); // booting | ready | broken | unsupported
  const [phase, setPhase] = useState('idle'); // idle | running
  const [current, setCurrent] = useState('');
  const [outcome, setOutcome] = useState(null); // { result } or { error }
  const [ran, setRan] = useState(false);
  const [hintsShown, setHintsShown] = useState(0);
  const [asking, setAsking] = useState(''); // '' | 'reset' | 'solution'
  const [solution, setSolution] = useState(null);
  const [discussing, setDiscussing] = useState(false); // the discussion is open without being asked for once the problem is solved
  const [draft, setDraft] = useState(null);
  const [sharePart, setSharePart] = useState(''); // '' | 'long': why the code was not put in the box

  const key = codeKey(slug);
  const solved = statusMap[key] === 'done';
  const latest = useRef({ statusMap, onMark });
  latest.current = { statusMap, onMark };

  // What runs the problem (Python or SQL) is known once it has loaded, and starts loading then, so it is ready by the time the statement has been read.
  const engine = problem ? engineOf(problem) : null;
  const isSql = !!problem && problem.language === 'sql';
  const isCypher = !!problem && problem.language === 'cypher';
  const isQuery = isSql || isCypher;
  const words = isQuery ? { ...CODE, ...SQL_CODE } : CODE;
  const start = useCallback(() => {
    if (!engine) return;
    setBoot('booting');
    engine.warm().then(() => setBoot('ready'), (err) => setBoot(err && err.kind === 'unsupported' ? 'unsupported' : 'broken'));
  }, [engine]);
  useEffect(() => {
    if (!engine) return undefined;
    const release = engine.acquire();
    start();
    return release;
  }, [engine, start]);

  // Another problem opens in this same screen: nothing of the last one carries over.
  useEffect(() => {
    setOutcome(null);
    setRan(false);
    setHintsShown(0);
    setAsking('');
    setSolution(null);
    setDiscussing(false);
    setDraft(null);
    setPhase('idle');
  }, [slug]);

  const run = useCallback(async () => {
    if (phase === 'running' || code == null || !problem || !engine) return;
    setPhase('running');
    setCurrent('');
    setRan(true);
    if (!latest.current.statusMap[key]) latest.current.onMark(key, 'wip');
    try {
      const result = await engine.run({ problem, code, onProgress: ({ name }) => setCurrent(name) });
      setOutcome({ result });
      setBoot('ready');
      const passedAll = !result.loaded && result.results.length > 0 && result.results.every((r) => r.ok);
      if (passedAll && latest.current.statusMap[key] !== 'done') latest.current.onMark(key, 'done');
      // solved (again): it comes back for review after a while, and a problem that is already in the queue moves one box on
      if (passedAll) answered(problemItem(slug), true, { addIfNew: true });
      if (mock) mock.onRun({ passed: result.results.filter((r) => r.ok).length, total: result.loaded ? problem.language === 'sql' ? problem.expected.length : problem.tests.filter(isCase).length : result.results.length });
    } catch (err) {
      setOutcome({ error: err });
      if (err && err.kind === 'timeout') start();
    } finally {
      setPhase('idle');
    }
  }, [phase, code, problem, engine, key, start, answered, slug, mock]);

  const showSolution = useCallback(async () => {
    setAsking('');
    try { setSolution(await fetchCodeSolution(slug)); } catch (err) { setSolution({ error: true }); }
  }, [slug]);

  const share = useCallback(() => {
    if (!user) { onLogin(); return; }
    const text = sharedCode(DISCUSS.shareIntro, code, isSql ? 'sql' : 'python');
    if (text.length > COMMENT_MAX_CHARS) { setSharePart('long'); return; }
    setSharePart('');
    setDraft({ text });
  }, [user, onLogin, code, isSql]);

  const groups = useMemo(() => groupByTopic(catalog ? catalog.code : [], statusMap, CODE_TOPICS, levels), [catalog, statusMap]);
  const next = useMemo(() => (catalog ? nextProblem(groups, statusMap, slug) : null), [catalog, groups, statusMap, slug]);
  const related = useMemo(() => (catalog && problem && !mock ? relatedProblems(problem, catalog.code, statusMap, levels) : []), [catalog, problem, statusMap, mock]);
  const topicGroup = problem ? groups.find((g) => g.id === problem.topic) : null;
  const topic = problem && topicLabel(problem.topic);
  const lang = isCypher ? 'cypher' : isSql ? 'sql' : 'python';
  const lesson = problem && problem.module && nodeByFile ? nodeByFile[problem.module] : null;
  const errorLine = outcome && outcome.result && outcome.result.loaded ? outcome.result.line : null;
  const hints = (problem && problem.hints) || [];
  const status = solved ? 'done' : statusMap[key] === 'wip' ? 'wip' : 'todo';

  return (
    <div id="empty" className="pr-screen cp-screen" data-family={problem ? familyOf(problem.topic) : undefined}>
      <button type="button" className="back-link" onClick={onBack}>{mock ? CODE.backToInterview : CODE.back}</button>
      {error && <LoadError error={error} what={LOAD_WHAT.practice} onRetry={reload} />}
      {!problem && !error && <Loading />}
      {problem && (
        <>
          <header className="cp-head">
            <p className="cp-kicker">{CODE_PAGE.kicker(topic)}</p>
            <h2>{problem.title}</h2>
            <p className="cp-meta">
              <Level difficulty={problem.difficulty} />
              <span className="cp-meta__tag">{CODE_PAGE.languages[lang]}</span>
              <span>{isQuery ? SQL.checks(problem.expected.length) : CODE.tests(problem.tests.filter(isCase).length)}</span>
              {status === 'done' && <span className="cp-state is-done"><TickIcon aria-hidden="true" /> {CODE.solved}</span>}
              {status === 'wip' && <span className="cp-state">{CODE.tried}</span>}
            </p>
          </header>

          <div className="cp">
            <div className="cp-side">
              <section className="cp-statement" aria-label={CODE.problem}>
                <ContentMarkdown id="content" className="cp-md" text={problem.statement} />
              </section>

              {lesson && (
                <a className="cp-learn" href={`/${problem.module.replace(/README\.md$/, '')}`} onClick={inApp(() => onOpenFile(problem.module))}>
                  <span className="cp-learn__icon" aria-hidden="true"><BookIcon /></span>
                  <span className="cp-learn__text">
                    <span className="cp-learn__k">{CODE_PAGE.learnFirst}</span>
                    <strong>{lesson.title || lesson.name}</strong>
                  </span>
                  <span className="cp-learn__go">{CODE_PAGE.readLesson}<ArrowRightIcon aria-hidden="true" /></span>
                </a>
              )}

              {isSql && <SqlSchema data={problem.data} />}
              {isCypher && <CypherSchema />}

              {!mock && <section className="cp-panel" aria-label={CODE.hints}>
                <h3><LightbulbIcon aria-hidden="true" /> {CODE.hints}</h3>
                {hints.length === 0 && <p className="cp-note">{CODE.noHints}</p>}
                {hints.slice(0, hintsShown).map((hint, i) => <div key={hint} className="cp-hint"><span className="cp-hint__n">{i + 1}</span><ContentMarkdown className="cp-md" text={hint} /></div>)}
                {hintsShown < hints.length && <Button size="sm" onClick={() => setHintsShown(hintsShown + 1)}>{CODE.showHint(hintsShown + 1, hints.length)}</Button>}
              </section>}

              {!mock && (solved || ran) && (
                <section className="cp-panel" aria-label={CODE.solution}>
                  <h3>{CODE.solution}</h3>
                  {!solution && asking !== 'solution' && <Button size="sm" onClick={() => (solved ? showSolution() : setAsking('solution'))}>{solved ? CODE.solutionAfter : CODE.showSolution}</Button>}
                  {!solution && asking === 'solution' && (
                    <div className="cp-ask" role="group" aria-label={CODE.showSolution}>
                      <p>{CODE.solutionAsk}</p>
                      <Button size="sm" variant="primary" onClick={showSolution}>{CODE.solutionYes}</Button>
                      <Button size="sm" variant="ghost" onClick={() => setAsking('')}>{CODE.resetNo}</Button>
                    </div>
                  )}
                  {solution && solution.error && <LoadError error={new Error('solution')} what={LOAD_WHAT.practice} onRetry={showSolution} />}
                  {solution && !solution.error && (
                    <>
                      <ContentMarkdown className="cp-md" text={fence(solution.solution, isCypher ? 'cypher' : isSql ? 'sql' : 'python')} />
                      <h4 className="cp-sub">{CODE.explanation}</h4>
                      <ContentMarkdown className="cp-md" text={solution.explanation} />
                    </>
                  )}
                </section>
              )}
            </div>

            <div className="cp-work">
              {solved && (
                <div className="cp-solved" role="status">
                  <span className="cp-solved__icon" aria-hidden="true"><TickIcon /></span>
                  <div>
                    <strong>{CODE.solvedBanner}</strong>
                    <p>{CODE.solvedLead}</p>
                    {!user && <p><button type="button" className="signin-link" onClick={onLogin}>{CODE.signIn}</button></p>}
                  </div>
                  {!mock && (next
                    ? <Button variant="primary" icon={<ArrowRightIcon />} onClick={() => onOpenItem(`code/${next.slug}`)}>{CODE.next}: {next.title}</Button>
                    : catalog && <p className="cp-note">{CODE.allDone}</p>)}
                </div>
              )}

              <section className="cp-ws" aria-label={CODE_PAGE.workspace}>
                <div className="cp-bar">
                  <span className="cp-file"><span className="cp-file__mark" aria-hidden="true" />{CODE_PAGE.files[lang]}</span>
                  <span className="cp-bar__space" />
                  {asking === 'reset' ? (
                    <span className="cp-ask cp-ask--inline" role="group" aria-label={CODE.reset}>
                      <span>{CODE.resetAsk}</span>
                      <Button size="sm" variant="danger" onClick={() => { reset(); setAsking(''); setOutcome(null); }}>{CODE.resetYes}</Button>
                      <Button size="sm" variant="ghost" onClick={() => setAsking('')}>{CODE.resetNo}</Button>
                    </span>
                  ) : (
                    <Button size="sm" variant="ghost" disabled={!changed} onClick={() => setAsking('reset')}>{CODE.reset}</Button>
                  )}
                  <kbd className="cp-bar__keys">{CODE.shortcut}</kbd>
                  <Button variant="primary" icon={<PlayIcon />} loading={phase === 'running'} onClick={run} disabled={code == null} aria-keyshortcuts="Control+Enter">
                    {phase === 'running' ? words.running : boot === 'booting' ? words.starting : words.run}
                  </Button>
                </div>

                {code == null ? <Loading /> : <CodeEditor value={code} onChange={setCode} onRun={run} errorLine={errorLine} language={lang} label={words.editorLabel} />}

                <div className="cp-ws__out">
                  <h3 className="cp-results-h">{CODE.results}</h3>
                  <Results phase={phase} current={current} outcome={outcome} boot={boot} onRetry={start} words={words} timeoutMs={isSql ? SQL_RUNNER.timeoutMs : RUNNER.timeoutMs} />
                </div>
              </section>
              <p className="ce-help">{CODE.escapeHint}</p>
            </div>
          </div>

          {related.length > 0 && <RelatedProblems items={related} topic={topic} progress={topicGroup} onOpenItem={onOpenItem} />}

          {!mock && <section className="cp-discuss" aria-label={DISCUSS.heading}>
            {solved || discussing ? (
              <>
                {solved && (
                  <div className="cp-share">
                    <Button size="sm" onClick={share} disabled={!changed}>{DISCUSS.share}</Button>
                    <p>{sharePart === 'long' ? DISCUSS.tooLong(COMMENT_MAX_CHARS) : changed ? DISCUSS.shareNote : DISCUSS.shareEmpty}</p>
                  </div>
                )}
                <Suspense fallback={<Loading />}>
                  <CommentsSection
                    path={problemCommentPath(slug)} user={user} onLogin={onLogin} draft={draft}
                    heading={DISCUSS.heading} emptyText={DISCUSS.empty} composerPlaceholder={DISCUSS.placeholder}
                    submitLabel={DISCUSS.submit} signInLabel={DISCUSS.signIn}
                  />
                </Suspense>
              </>
            ) : (
              <div className="cp-discuss__closed">
                <h3 className="home-h">{DISCUSS.heading}</h3>
                <p>{DISCUSS.spoiler}</p>
                <Button size="sm" onClick={() => setDiscussing(true)}>{DISCUSS.open}</Button>
              </div>
            )}
          </section>}
        </>
      )}
    </div>
  );
}
