import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { useLoader } from '../../hooks/useLoader.js';
import { useCodeDraft } from '../../hooks/useCodeDraft.js';
import { useReview } from '../../hooks/useReview.js';
import { useLocalJson } from '../../hooks/useLocalJson.js';
import { useWorkspacePrefs } from '../../hooks/useWorkspacePrefs.js';
import { useProblemTimer } from '../../hooks/useProblemTimer.js';
import { addDays, problemItem } from '../../lib/practice/review.js';
import { dayName } from '../../lib/practice/days.js';
import { fetchCodeProblem, fetchCodeSolution } from '../../lib/practiceApi.js';
import { engineOf } from '../../lib/practice/engines.js';
import { runSnippet } from '../../lib/practice/pyRunner.js';
import { codeKey } from '../../lib/practice/progressKeys.js';
import { groupByTopic, nextProblem } from '../../lib/practice/codeProgress.js';
import { relatedProblems } from '../../lib/practice/related.js';
import { isCase } from '../../lib/practice/validate.js';
import { placeOf, withStatus } from '../../lib/practice/workspace/ladder.js';
import { DEFAULTS } from '../../lib/practice/workspace/prefs.js';
import { buildCustomProgram, readCustomAnswer, suggestInput } from '../../lib/practice/workspace/customRun.js';
import { clock as clockText, elapsed, recordBest, wasUsed } from '../../lib/practice/workspace/timer.js';
import { DIFFICULTY } from '../../config/practice.js';
import { LISTING_COPY } from '../../config/paths.js';
import { CODE, CODE_TOPICS, DISCUSS, RUNNER, SQL_CODE, SQL_RUNNER } from '../../config/code.js';
import { CODE_PAGE, familyOf } from '../../config/codePage.js';
import { WS } from '../../config/codeWorkspace.js';
import { REVIEW_RULES, STORAGE } from '../../config/index.js';
import { COMMENT_MAX_CHARS, problemCommentPath } from '../../lib/blog/limits.js';
import { sharedCode } from '../../lib/commentText.js';
import { LOAD_WHAT } from '../../config/messages.js';
import { Button } from '../ui/Button.jsx';
import { ArrowRightIcon, BookIcon, FocusIcon, KeysIcon, LightbulbIcon, PlayIcon, TickIcon } from '../common/icons.jsx';
import Loading from '../common/Loading.jsx';
import LoadError from '../common/LoadError.jsx';
import ContentMarkdown from './ContentMarkdown.jsx';
import CodeEditor from './CodeEditor.jsx';
import SqlSchema from './SqlSchema.jsx';
import CypherSchema from './CypherSchema.jsx';
import CodeWorkspace from './workspace/CodeWorkspace.jsx';
import Statement from './workspace/Statement.jsx';
import ResultsPanel from './workspace/ResultsPanel.jsx';
import ProblemNav from './workspace/ProblemNav.jsx';
import { PanelIcon, ShrinkIcon } from './workspace/icons.jsx';
import '../../styles/code-workspace.css';

// The discussion is shut until it is asked for (or the problem is solved), so it is fetched only then.
const CommentsSection = lazy(() => import('../article/CommentsSection.jsx'));
// The list of problems and the keyboard sheet are only fetched when asked for.
const ProblemDrawer = lazy(() => import('./workspace/ProblemDrawer.jsx'));
const ShortcutsSheet = lazy(() => import('./workspace/ShortcutsSheet.jsx'));
// The timer, the editor's settings and the card after a solve are used by some readers some of the time, so they are chunks of their own.
const TimerControl = lazy(() => import('./workspace/TimerControl.jsx'));
const EditorSettings = lazy(() => import('./workspace/EditorSettings.jsx'));
const SolvedBand = lazy(() => import('./workspace/SolvedBand.jsx'));
// what stands in a toolbar button's place while its chunk arrives, so the buttons beside it do not jump
const Slot = () => <span className="cw-btn cw-slot" aria-hidden="true" />;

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
  const { answered, schedule, state: reviewState } = useReview();
  const [prefs, change, resetPrefs] = useWorkspacePrefs();
  const [times, setTimes] = useLocalJson(STORAGE.codeTimes, {});
  const clock = useProblemTimer(slug);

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
  const [tab, setTab] = useState('problem'); // on a narrow screen: problem | code | results
  const [leftTab, setLeftTab] = useState('description'); // description | hints | solution
  const [bottomTab, setBottomTab] = useState('results'); // results | output | custom
  const [custom, setCustom] = useState({ input: '', running: false, answer: null });
  const [fresh, setFresh] = useState(false); // solved just now, in this visit: the band celebrates and says what was earned
  const [timeInfo, setTimeInfo] = useState(null); // { solvedIn, best, improved } when the timer was used for the solve
  const [scheduled, setScheduled] = useState(null);
  const [listOpen, setListOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [xp, setXp] = useState(0); // what a first solve pays (game.config.json), read when there is one: the game's words are not part of this screen
  const [grow, setGrow] = useState(0); // counts the runs whose results the reader should see: opens the results pane (CodeWorkspace)

  const key = codeKey(slug);
  const solved = statusMap[key] === 'done';
  const latest = useRef({ statusMap, onMark, times });
  latest.current = { statusMap, onMark, times };
  const timerNow = useRef(clock);
  timerNow.current = clock;

  // What runs the problem (Python or SQL) is known once it has loaded, and starts loading then, so it is ready by the time the statement has been read.
  const engine = problem ? engineOf(problem) : null;
  const isSql = !!problem && problem.language === 'sql';
  const isCypher = !!problem && problem.language === 'cypher';
  const isQuery = isSql || isCypher;
  const words = isQuery ? { ...CODE, ...SQL_CODE } : CODE;
  const canCustom = !!problem && !isQuery && !mock; // a query is judged on its data: there is no input of one's own to try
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
    setTab('problem');
    setLeftTab('description');
    setBottomTab('results');
    setCustom({ input: '', running: false, answer: null });
    setFresh(false);
    setXp(0);
    setTimeInfo(null);
    setScheduled(null);
    setListOpen(false);
    setGrow(0);
  }, [slug]);

  const run = useCallback(async () => {
    if (phase === 'running' || code == null || !problem || !engine) return;
    setPhase('running');
    setCurrent('');
    setRan(true);
    setBottomTab('results');
    setTab('results');
    if (!latest.current.statusMap[key]) latest.current.onMark(key, 'wip');
    try {
      const result = await engine.run({ problem, code, onProgress: ({ name }) => setCurrent(name) });
      setOutcome({ result });
      setGrow((n) => n + 1);
      setBoot('ready');
      const passedAll = !result.loaded && result.results.length > 0 && result.results.every((r) => r.ok);
      if (passedAll && latest.current.statusMap[key] !== 'done') { latest.current.onMark(key, 'done'); setFresh(true); import('../../config/game.js').then((m) => setXp(m.GAME.xp.problem)).catch(() => {}); }
      // solved (again): it comes back for review after a while, and a problem that is already in the queue moves one box on
      if (passedAll) answered(problemItem(slug), true, { addIfNew: true });
      if (passedAll && !mock) {
        const t = timerNow.current;
        const at = Date.now();
        if (wasUsed(t.timer, at)) {
          const spent = elapsed(t.timer, at);
          const kept = recordBest(latest.current.times, slug, spent);
          if (kept.improved) setTimes(kept.times);
          t.pause();
          setTimeInfo({ solvedIn: clockText(spent), best: kept.best ? clockText(kept.best) : '', improved: kept.improved });
        }
      }
      if (mock) mock.onRun({ passed: result.results.filter((r) => r.ok).length, total: result.loaded ? problem.language === 'sql' ? problem.expected.length : problem.tests.filter(isCase).length : result.results.length });
    } catch (err) {
      setOutcome({ error: err });
      setGrow((n) => n + 1);
      if (err && err.kind === 'timeout') start();
    } finally {
      setPhase('idle');
    }
  }, [phase, code, problem, engine, key, start, answered, slug, mock, setTimes]);

  // The learner's code run on an input of their own (Python only): the harness's snippet runner, so the judge is not involved.
  const runCustom = useCallback(async () => {
    if (!canCustom || custom.running || !custom.input.trim() || code == null) return;
    const { program, codeLines } = buildCustomProgram(code, custom.input);
    setCustom((old) => ({ ...old, running: true, answer: null }));
    try {
      const answer = await runSnippet({ code: program, timeoutMs: RUNNER.timeoutMs });
      setCustom((old) => ({ ...old, running: false, answer: readCustomAnswer(answer, codeLines) }));
    } catch (err) {
      const kind = err && err.kind;
      const message = kind === 'timeout' ? WS.custom.timeout(RUNNER.timeoutMs / 1000) : kind === 'broken' ? WS.custom.broken : kind === 'stack' ? WS.custom.stack : String((err && err.message) || err);
      setCustom((old) => ({ ...old, running: false, answer: { output: '', error: message } }));
      if (kind === 'timeout' || kind === 'stack') start();
    }
  }, [canCustom, custom.running, custom.input, code, start]);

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
  const place = useMemo(() => (catalog && !mock ? placeOf(slug, catalog.code, groups) : null), [catalog, mock, slug, groups]);
  const drawerItems = useMemo(() => (place ? { topic: withStatus(place.group ? place.group.problems : [], statusMap), ladder: place.kind === 'ladder' ? withStatus(place.list, statusMap) : null } : null), [place, statusMap]);
  const topicGroup = problem ? groups.find((g) => g.id === problem.topic) : null;
  const topic = problem && topicLabel(problem.topic);
  const lang = isCypher ? 'cypher' : isSql ? 'sql' : 'python';
  const lesson = problem && problem.module && nodeByFile ? nodeByFile[problem.module] : null;
  const errorLine = outcome && outcome.result && outcome.result.loaded ? outcome.result.line : null;
  const hints = (problem && problem.hints) || [];
  const status = solved ? 'done' : statusMap[key] === 'wip' ? 'wip' : 'todo';
  const hasOutput = !!(outcome && outcome.result && !outcome.result.loaded && outcome.result.stdout);
  const open = useCallback((to) => onOpenItem(`code/${to}`), [onOpenItem]);
  const openKeys = useCallback(() => setKeysOpen(true), []);
  const tests = problem ? (isQuery ? WS.strip.checks(problem.expected.length) : WS.strip.tests(problem.tests.filter(isCase).length)) : '';
  const dueDate = reviewState && reviewState[problemItem(slug)] ? reviewState[problemItem(slug)].due : null;
  const reviewBox = 1;

  const toolbar = problem && (
    <>
      {place && <ProblemNav place={place} onOpen={open} listOpen={listOpen} onList={() => setListOpen((v) => !v)} />}
      {!mock && (
        <button type="button" className={`cw-btn cw-hide-narrow${prefs.leftOpen ? ' is-on' : ''}`} aria-pressed={prefs.leftOpen} aria-label={prefs.leftOpen ? WS.statement.hide : WS.statement.show} title={prefs.leftOpen ? WS.statement.hide : WS.statement.show} onClick={() => change({ leftOpen: !prefs.leftOpen })}>
          <PanelIcon /><span className="cw-btn__text">{WS.statement.label.replace('Problem statement', 'Problem')}</span>
        </button>
      )}
      <span className="cw-toolbar__space" />
      {!mock && <Suspense fallback={<Slot />}><TimerControl state={clock} /></Suspense>}
      <Suspense fallback={<Slot />}><EditorSettings prefs={prefs} change={change} reset={resetPrefs} /></Suspense>
      <button type="button" className="cw-btn cw-keys-btn" aria-label={WS.shortcuts.open} title={`${WS.shortcuts.open} (?)`} aria-keyshortcuts="?" onClick={openKeys}><KeysIcon aria-hidden="true" /></button>
      {!mock && (
        <button type="button" className={`cw-btn${prefs.fullscreen ? ' is-on' : ''}`} aria-pressed={prefs.fullscreen} aria-label={prefs.fullscreen ? WS.fullscreen.off : WS.fullscreen.on} title={prefs.fullscreen ? WS.fullscreen.offHint : WS.fullscreen.onHint} aria-keyshortcuts="F" onClick={() => change({ fullscreen: !prefs.fullscreen })}>
          {prefs.fullscreen ? <ShrinkIcon /> : <FocusIcon aria-hidden="true" />}
          <span className="cw-btn__text">{prefs.fullscreen ? WS.fullscreen.off : WS.fullscreen.on}</span>
        </button>
      )}
    </>
  );

  const banner = solved && (
    <Suspense fallback={null}><SolvedBand
      key={slug}
      fresh={fresh}
      xp={xp}
      time={timeInfo}
      next={next}
      ladderNext={place && place.kind === 'ladder' ? place.next : null}
      related={related.find((p) => p.status !== 'done') || null}
      onOpen={onOpenItem}
      review={mock ? null : { days: REVIEW_RULES.intervalsDays[reviewBox], scheduled, queuedFor: dueDate, onSchedule: () => { schedule(problemItem(slug), reviewBox); setScheduled(addDays(dayName(), REVIEW_RULES.intervalsDays[reviewBox])); } }}
      user={user}
      onLogin={onLogin}
      mock={mock}
    /></Suspense>
  );

  const problemPane = problem && (
    <div className="cw-pane cw-pane--problem">
      <div className="cw-strip">
        <Level difficulty={problem.difficulty} />
        <span className="cp-meta__tag">{CODE_PAGE.languages[lang]}</span>
        <span>{tests}</span>
        {lesson && <span className="cw-strip__topic">{topic}</span>}
      </div>
      {!mock && (
        <div className="cw-ptabs" role="tablist" aria-label={WS.tabs.description}>
          <button type="button" role="tab" id="cw-pt-description" aria-selected={leftTab === 'description'} aria-controls="cw-pp" className="cw-subtab" onClick={() => setLeftTab('description')}>{WS.tabs.description}</button>
          <button type="button" role="tab" id="cw-pt-hints" aria-selected={leftTab === 'hints'} aria-controls="cw-pp" className="cw-subtab" onClick={() => setLeftTab('hints')}>
            {WS.tabs.hints}{hints.length > 0 && <span className="cw-count">{hintsShown}/{hints.length}</span>}
          </button>
          {(solved || ran) && <button type="button" role="tab" id="cw-pt-solution" aria-selected={leftTab === 'solution'} aria-controls="cw-pp" className="cw-subtab" onClick={() => setLeftTab('solution')}>{WS.tabs.solution}</button>}
        </div>
      )}
      <div className="cw-pscroll" id="cw-pp" role={mock ? undefined : 'tabpanel'} aria-labelledby={mock ? undefined : `cw-pt-${leftTab}`}>
        {(mock || leftTab === 'description') && (
          <>
            <section className="cp-statement" aria-label={CODE.problem}>
              <Statement text={problem.statement} />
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
          </>
        )}

        {!mock && leftTab === 'hints' && (
          <section className="cp-panel" aria-label={CODE.hints}>
            <h3><LightbulbIcon aria-hidden="true" /> {CODE.hints}</h3>
            {hints.length === 0 && <p className="cp-note">{CODE.noHints}</p>}
            {hints.slice(0, hintsShown).map((hint, i) => <div key={hint} className="cp-hint"><span className="cp-hint__n">{i + 1}</span><ContentMarkdown className="cp-md" text={hint} /></div>)}
            {hintsShown < hints.length && <Button size="sm" onClick={() => setHintsShown(hintsShown + 1)}>{CODE.showHint(hintsShown + 1, hints.length)}</Button>}
          </section>
        )}

        {!mock && leftTab === 'solution' && (solved || ran) && (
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
    </div>
  );

  const editorPane = problem && ((narrow) => (
    <section className="cw-pane cw-pane--editor" aria-label={CODE_PAGE.workspace}>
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
        <Button variant="primary" icon={<PlayIcon />} loading={phase === 'running'} onClick={run} disabled={code == null} aria-keyshortcuts="Control+Enter" className="cw-run">
          {phase === 'running' ? words.running : boot === 'booting' ? words.starting : words.run}
        </Button>
      </div>
      <div className="cw-editor">
        {code == null
          ? <Loading />
          : <CodeEditor value={code} onChange={setCode} onRun={run} errorLine={errorLine} language={lang} label={words.editorLabel} fontSize={prefs.fontSize === DEFAULTS.fontSize ? null : prefs.fontSize} tabSize={prefs.tabSize} wrap={prefs.wrap ?? narrow} theme={prefs.editorTheme === 'site' ? null : prefs.editorTheme} fill />}
      </div>
      <p className="ce-help">{CODE.escapeHint}</p>
    </section>
  ));

  const resultsPane = problem && (
    <ResultsPanel
      tab={bottomTab}
      onTab={setBottomTab}
      hasOutput={hasOutput}
      run={{ phase, current, outcome, boot, onRetry: start, words, timeoutMs: isSql ? SQL_RUNNER.timeoutMs : RUNNER.timeoutMs }}
      custom={canCustom ? { ...custom, suggestion: suggestInput(problem.starter), onInput: (input) => setCustom((old) => ({ ...old, input })), onRun: runCustom, onClear: () => setCustom((old) => ({ ...old, answer: null })) } : null}
    />
  );

  return (
    <div id="empty" className="pr-screen cp-screen" data-family={problem ? familyOf(problem.topic) : undefined}>
      <button type="button" className="back-link" onClick={onBack}>{mock ? CODE.backToInterview : CODE.back}</button>
      {error && <LoadError error={error} what={LOAD_WHAT.practice} onRetry={reload} />}
      {!problem && !error && <Loading />}
      {problem && (
        <>
          <header className="cp-head">
            <div className="cp-head__main">
              <p className="cp-kicker">{CODE_PAGE.kicker(topic)}</p>
              <h2>{problem.title}</h2>
            </div>
            <p className="cp-meta">
              {status === 'done' && <span className="cp-state is-done"><TickIcon aria-hidden="true" /> {CODE.solved}</span>}
              {status === 'wip' && <span className="cp-state">{CODE.tried}</span>}
            </p>
          </header>

          <CodeWorkspace
            prefs={prefs}
            change={change}
            tab={tab}
            onTab={setTab}
            grow={grow}
            canFullscreen={!mock}
            onShortcuts={openKeys}
            family={familyOf(problem.topic)}
            toolbar={toolbar}
            banner={banner}
            problem={problemPane}
            editor={editorPane}
            results={resultsPane}
            drawer={listOpen && place && (
              <Suspense fallback={null}>
                <ProblemDrawer place={place} items={drawerItems} slug={slug} onOpen={(to) => { setListOpen(false); open(to); }} onClose={() => setListOpen(false)} solved={place.group ? place.group.solved : 0} total={place.group ? place.group.total : place.total} />
              </Suspense>
            )}
          />
          {keysOpen && <Suspense fallback={null}><ShortcutsSheet open={keysOpen} onClose={() => setKeysOpen(false)} /></Suspense>}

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
