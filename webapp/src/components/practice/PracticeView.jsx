import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { PRACTICE_ROUTE, pageUrl } from '../../lib/appPages.js';
import { fetchPracticeCatalog, fetchQuizAttempts, fetchWeakAreas } from '../../lib/practiceApi.js';
import { recommend } from '../../lib/practice/recommend.js';
import { codeKey, drillKey } from '../../lib/practice/progressKeys.js';
import { continueProblem, dailyProblem, drillsDone, filterGroups, groupByTopic, isLldTopic, tally, withoutLldProblems } from '../../lib/practice/codeProgress.js';
import { dayName, dayNumber } from '../../lib/practice/days.js';
import { useLoader } from '../../hooks/useLoader.js';
import { CARDS, DIFFICULTY, PRACTICE, RECOMMEND } from '../../config/practice.js';
import { CODE_TOPICS, HUB } from '../../config/code.js';
import { GAME } from '../../config/game.js';
import { LOAD_WHAT } from '../../config/messages.js';
import { Glyph } from '../game/glyphs.jsx';
import { Tabs, TabPanel } from '../ui/Tabs.jsx';
import { ChoiceChip } from '../ui/Chip.jsx';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import { EmptyState } from '../ui/EmptyState.jsx';
import Loading from '../common/Loading.jsx';
import LoadError from '../common/LoadError.jsx';
import QuizView from './QuizView.jsx';
import ExerciseView from './ExerciseView.jsx';
import TodayStrip from './TodayStrip.jsx';
import CodeMap, { shelve } from './CodeMap.jsx';
import PracticeTools from './PracticeTools.jsx';
import PracticeMore from './PracticeMore.jsx';
import { TOOLS } from '../../config/toolsHub.js';
import '../../styles/practice.css';
import '../../styles/recommend.css';
import '../../styles/hub.css';
import '../../styles/tools.css';

// The Practice Center. At the top, today's drill and the problem of the day; below, the coding problems as a map of topics, and the quizzes, coding
// questions, interview preparation and exercises, filtered by topic and level. An item opens in place (/practice/quiz/<slug>/); the list is the screen
// with no item. The editor and the Python runner are loaded only when a coding problem opens, and the drill's screen only when it does.
// An interview set (and its flash cards) is read after the list, so it is not part of the list's download.
const InterviewView = lazy(() => import('./InterviewView.jsx'));
const CodeProblemView = lazy(() => import('./CodeProblemView.jsx'));
const DrillView = lazy(() => import('./DrillView.jsx'));
const PlanView = lazy(() => import('./PlanView.jsx'));
const LevelCheckView = lazy(() => import('./LevelCheckView.jsx'));
const ReviewView = lazy(() => import('./ReviewView.jsx'));
const MockView = lazy(() => import('./MockView.jsx'));
const DesignMockView = lazy(() => import('./DesignMockView.jsx'));
const WhiteboardView = lazy(() => import('./WhiteboardView.jsx'));
const TradeoffGameView = lazy(() => import('./TradeoffGameView.jsx'));
const KINDS = { quiz: QuizView, exercise: ExerciseView, interview: InterviewView, code: CodeProblemView, plan: PlanView };
// Screens that are not one item of a kind: today's drill, the level check, the review and a mock interview (/practice/mock/ or, for one track, /practice/mock/backend/).
const SCREENS = { drill: DrillView, level: LevelCheckView, review: ReviewView, mock: MockView, 'design-mock': DesignMockView, whiteboard: WhiteboardView, tradeoff: TradeoffGameView };
const LEVELS = Object.keys(DIFFICULTY);

export default function PracticeView({ item, onOpenItem, onOpenFile, onOpenPath, user, onLogin, onToast, nodeByFile, statusMap = {}, onMark }) {
  const [pick, setPick] = useState(null); // null: the screen asks what to practise; else the tab that was chosen
  const tab = pick || 'code';
  const setTab = setPick;
  const [topic, setTopic] = useState('');
  const [level, setLevel] = useState('');
  const [interviewType, setInterviewType] = useState('');
  const [query, setQuery] = useState('');
  const [unsolved, setUnsolved] = useState(false);
  const [area, setArea] = useState(''); // a shelf of the coding problems ('' is all of them)
  const listTop = useRef(null); // where the tabs begin: choosing a tab brings this to the top of the screen, so the list is in view and not below the fold
  const { data: catalog, error, reload } = useLoader(fetchPracticeCatalog);
  // `item` is a dependency: opening a quiz and coming back reloads the tries, so the best scores and the suggestions are not from before the try.
  const { data: attempts } = useLoader(fetchQuizAttempts, [user?.userId, item], { enabled: !!user });
  const { data: weak } = useLoader(fetchWeakAreas, [user?.userId, item], { enabled: !!user });
  usePageTitle(item ? null : PRACTICE.title);

  // Choosing something (from the landing, or another tab) when the reader is below the start of the tabs: scroll back up to it, without the glide for a reader who asked for less motion.
  useEffect(() => {
    const el = listTop.current;
    if (!el || !pick) return;
    const main = document.getElementById('main');
    const gap = el.getBoundingClientRect().top - main.getBoundingClientRect().top;
    if (gap >= 0) return;
    // scroll #main itself (scrollIntoView would also move the page behind the top bar)
    main.scrollTo({ top: main.scrollTop + gap, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }, [pick]);

  const parts = item ? item.split('/') : [];
  const kind = parts[0];
  const slug = parts.slice(1).join('/');
  const Item = KINDS[kind];
  const best = useMemo(() => {
    const byQuiz = {};
    for (const a of attempts || []) if (!byQuiz[a.quiz] || a.score / a.max > byQuiz[a.quiz].score / byQuiz[a.quiz].max) byQuiz[a.quiz] = a;
    return byQuiz;
  }, [attempts]);

  // What to suggest: from the reader's tries and weak topics when signed in; the easiest quizzes not yet taken when not.
  const picks = useMemo(() => (catalog ? recommend({
    quizzes: catalog.quizzes, attempts: attempts || [], weak: (weak && weak.topics) || [], levels: Object.keys(DIFFICULTY),
    limit: RECOMMEND.limit, weakBelow: RECOMMEND.weakBelow, revisitAfterDays: RECOMMEND.revisitAfterDays
  }) : []), [catalog, attempts, weak]);
  const bySlug = useMemo(() => Object.fromEntries((catalog ? catalog.quizzes : []).map((q) => [q.slug, q])), [catalog]);

  const code = useMemo(() => withoutLldProblems((catalog && catalog.code) || []), [catalog]);
  const lld = useMemo(() => ((catalog && catalog.code) || []).filter((p) => isLldTopic(p.topic)), [catalog]);
  const isCodeTab = tab === 'code' || tab === 'lld';
  const shelf = tab === 'lld' ? lld : code;
  const groups = useMemo(() => groupByTopic(shelf, statusMap, CODE_TOPICS, LEVELS), [shelf, statusMap]);
  const filteredGroups = useMemo(() => filterGroups(groups, statusMap, { query, level, unsolved }), [groups, statusMap, query, level, unsolved]);
  const areas = useMemo(() => shelve(groups).filter((s) => s.label), [groups]);
  const areaGroups = area && areas.some((s) => s.id === area) ? areas.find((s) => s.id === area).groups.map((g) => g.id) : null;
  const shownGroups = useMemo(() => (areaGroups ? filteredGroups.filter((g) => areaGroups.includes(g.id)) : filteredGroups), [filteredGroups, areaGroups]);
  const today = dayNumber();
  const daily = useMemo(() => dailyProblem(code, today, GAME.dailyProblem.levels), [code, today]);
  const pickUp = continueProblem(groups, statusMap);

  const openCode = (problemSlug) => onOpenItem(`code/${problemSlug}`);

  const Screen = SCREENS[kind];
  if (Screen && (!slug || kind === 'mock' || kind === 'design-mock' || kind === 'whiteboard' || kind === 'tradeoff')) {
    return (
      <Suspense fallback={<Loading />}>
        <Screen
          slug={slug} onBack={() => onOpenItem(null)} onOpenItem={onOpenItem} onOpenFile={onOpenFile} onOpenPath={onOpenPath} user={user} onLogin={onLogin} nodeByFile={nodeByFile}
          catalog={catalog} statusMap={statusMap} onMark={onMark} problemOfTheDay={daily}
        />
      </Suspense>
    );
  }
  if (Item && slug) {
    return (
      <Suspense fallback={<Loading />}>
        <Item slug={slug} onBack={() => onOpenItem(null)} onOpenItem={onOpenItem} onOpenFile={onOpenFile} user={user} onLogin={onLogin} onToast={onToast} nodeByFile={nodeByFile} catalog={catalog} statusMap={statusMap} onMark={onMark} />
      </Suspense>
    );
  }

  const list = catalog && !isCodeTab ? catalog[tab] : [];
  const topics = [...new Set(list.map((c) => c.topic).filter(Boolean))].sort();
  const shown = list.filter((c) => (!topic || c.topic === topic) && (!level || c.difficulty === level)
    && (tab !== 'interview' || !interviewType || (interviewType === 'coding' ? c.section === 'coding' : c.section !== 'coding')));
  const current = PRACTICE.tabs.find((t) => t.id === tab);
  const { solved, total } = tally(shelf, statusMap);
  const drills = drillsDone(statusMap);
  const changeTab = (id) => { setTab(id); setTopic(''); setInterviewType(''); };

  const levelChips = (
    <div className="pr-filters" role="group" aria-label="Filter by level">
      <ChoiceChip selected={!level} onClick={() => setLevel('')}>{PRACTICE.allLevels}</ChoiceChip>
      {Object.entries(DIFFICULTY).map(([id, label]) => <ChoiceChip key={id} selected={level === id} onClick={() => setLevel(level === id ? '' : id)}>{label}</ChoiceChip>)}
    </div>
  );

  const tools = catalog && (
    <>
      <TodayStrip
        drillDone={statusMap[drillKey(dayName())] === 'done'}
        problem={daily}
        problemDone={!!daily && statusMap[codeKey(daily.slug)] === 'done'}
        onOpenDrill={() => onOpenItem('drill')}
        onOpenProblem={() => daily && openCode(daily.slug)}
      />
      <PracticeTools statusMap={statusMap} onOpen={onOpenItem} onMark={onMark} />
      {total > 0 && (
        <p className="hub-progress">
          <span><strong>{HUB.progress.problems(solved, total)}</strong></span>
          <span>{HUB.progress.drills(drills)}</span>
        </p>
      )}
    </>
  );

  const counts = catalog ? { code: code.length, lld: lld.length, quizzes: catalog.quizzes.length, interview: catalog.interview.length, exercises: catalog.exercises.length, plans: (catalog.plans || []).length } : {};

  return (
    <div id="empty" className="pr-screen" data-hue={pick ? current.hue : undefined}>
      {pick ? (
        <div className="pr-head">
          <h2>{PRACTICE.title}</h2>
          <button type="button" className="signin-link" onClick={() => setPick(null)}>{PRACTICE.back}</button>
        </div>
      ) : (
        <>
          <h2>{PRACTICE.title}</h2>
          <p className="home-sub">{PRACTICE.intro}</p>
        </>
      )}

      {!pick && (
        <section aria-labelledby="pr-ask-h">
          <h3 id="pr-ask-h" className="pr-ask__h">{PRACTICE.ask}</h3>
          <ul className="pr-ask">
            {PRACTICE.choices.map((c) => {
              const inner = (
                <>
                  <span className="pr-ask__icon" aria-hidden="true"><Glyph name={c.glyph} /></span>
                  <span className="pr-ask__name">{c.label}</span>
                  <span className="pr-ask__text">{c.text}</span>
                  {c.id !== 'design' && counts[c.id] != null && <span className="pr-ask__count">{counts[c.id]}</span>}
                </>
              );
              return (
                <li key={c.id}>
                  {c.href
                    ? <a className="pr-ask__card" data-hue={c.hue} href={c.href}>{inner}</a>
                    : <button type="button" className="pr-ask__card" data-hue={c.hue} onClick={() => changeTab(c.id)}>{inner}</button>}
                </li>
              );
            })}
          </ul>
          <p className="pr-ask__roadmap"><a href="/practice/problem-map/?status=exists">Browse DSA problems ready to solve <span aria-hidden="true">→</span></a><span> · </span><a href="/practice/problem-map/">View the full DSA curriculum</a></p>
        </section>
      )}

      {/* On the landing the cards are the page; once something is chosen the list comes first and the cards fold into one line above it. */}
      {catalog && (pick ? <PracticeMore>{tools}</PracticeMore> : tools)}

      {pick && <div ref={listTop} className="pr-list-top" />}
      {pick && <Tabs
        label={PRACTICE.title}
        value={tab}
        onChange={changeTab}
        tabs={PRACTICE.tabs.map(({ id, label, hue }) => ({
          id,
          label,
          hue,
          badge: catalog ? (id === 'code' ? code.length : id === 'lld' ? lld.length : (catalog[id] || []).length) : undefined
        }))}
        idPrefix="practice"
      />}
      {pick && <TabPanel id={tab} value={tab} idPrefix="practice">
        {error && <LoadError error={error} what={LOAD_WHAT.practice} onRetry={reload} />}
        {!catalog && !error && <Loading />}

        {catalog && tab === 'interview' && (
          <section className="pr-interview-guide" aria-labelledby="pr-interview-guide-h">
            <div>
              <h3 id="pr-interview-guide-h">Practice the answer before you reveal it</h3>
              <p>Pick a topic, answer out loud, then compare your reasoning with the model answer. Short sets can be studied as flash cards; coding sets include worked solutions.</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => onOpenItem('mock')}>Start a timed mock interview</Button>
          </section>
        )}

        {catalog && tab === 'interview' && (
          <div className="pr-filters" role="group" aria-label="Filter by interview question type">
            <ChoiceChip selected={!interviewType} onClick={() => setInterviewType('')}>All sets ({list.length})</ChoiceChip>
            <ChoiceChip selected={interviewType === 'concepts'} onClick={() => setInterviewType(interviewType === 'concepts' ? '' : 'concepts')}>
              Concept questions ({list.filter((c) => c.section !== 'coding').length})
            </ChoiceChip>
            <ChoiceChip selected={interviewType === 'coding'} onClick={() => setInterviewType(interviewType === 'coding' ? '' : 'coding')}>
              Coding questions ({list.filter((c) => c.section === 'coding').length})
            </ChoiceChip>
          </div>
        )}

        {catalog && isCodeTab && (
          <>
            <div className="hub-tools">
              <input className="hub-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={HUB.code.search} aria-label={HUB.code.searchLabel} />
              {levelChips}
              <ChoiceChip selected={unsolved} onClick={() => setUnsolved(!unsolved)}>{HUB.code.unsolved}</ChoiceChip>
              <span className="hub-count" aria-live="polite">{HUB.code.shown(shownGroups.reduce((n, g) => n + g.problems.length, 0), total)}</span>
            </div>
            {areas.length > 1 && (
              <div className="pr-filters pr-areas" role="group" aria-label="Filter by area">
                <ChoiceChip selected={!area} onClick={() => setArea('')}>{HUB.code.allShelves}</ChoiceChip>
                {areas.map((s) => <ChoiceChip key={s.id} selected={area === s.id} onClick={() => setArea(area === s.id ? '' : s.id)}>{s.label} <span className="pr-areas__n">{s.total}</span></ChoiceChip>)}
              </div>
            )}
            {pickUp ? (
              <div className="hub-continue">
                <span>{statusMap[codeKey(pickUp.slug)] === 'wip' ? HUB.code.continueTried : HUB.code.continueNew}</span>
                <a href={pageUrl(PRACTICE_ROUTE, `code/${pickUp.slug}`)} onClick={(e) => { e.preventDefault(); openCode(pickUp.slug); }}>{pickUp.title}</a>
                <Button size="sm" variant="primary" onClick={() => openCode(pickUp.slug)}>{HUB.code.open}</Button>
              </div>
            ) : total > 0 && <p className="hub-progress">{HUB.code.allSolved}</p>}
            {shownGroups.length === 0 ? <EmptyState title="Nothing here">{current.empty}</EmptyState> : <CodeMap groups={shownGroups} statusMap={statusMap} onOpen={openCode} />}
          </>
        )}

        {tab === 'quizzes' && picks.length > 0 && (
          <section className="pr-recs" aria-labelledby="pr-recs-h">
            <h3 id="pr-recs-h">{RECOMMEND.heading}</h3>
            <ul className="pr-cards pr-recs__list">
              {picks.map((r) => {
                const c = bySlug[r.slug];
                const reason = r.kind === 'weak' ? RECOMMEND.weak(r.topic, r.percent) : r.kind === 'revisit' ? RECOMMEND.revisit(r.days) : user ? RECOMMEND.new : RECOMMEND.start;
                return (
                  <li key={r.slug}>
                    <Card as="article" className="pr-card pr-rec">
                      <p className={'pr-rec__why is-' + r.kind}>{reason}</p>
                      <h4 className="pr-card__title">
                        <a href={pageUrl(PRACTICE_ROUTE, `quiz/${c.slug}`)} onClick={(e) => { e.preventDefault(); onOpenItem(`quiz/${c.slug}`); }}>{c.title}</a>
                      </h4>
                      <div className="pr-card__meta"><span className="pr-badge">{DIFFICULTY[c.difficulty]}</span><span>{c.topic}</span><span>{c.questions} questions</span></div>
                    </Card>
                  </li>
                );
              })}
            </ul>
            {!user && <p className="pr-recs__note"><button type="button" className="signin-link" onClick={onLogin}>{RECOMMEND.signIn}</button></p>}
          </section>
        )}

        {catalog && !isCodeTab && (
          <>
            <div className="pr-filters" role="group" aria-label="Filter by topic">
              <ChoiceChip selected={!topic} onClick={() => setTopic('')}>{PRACTICE.allTopics}</ChoiceChip>
              {topics.map((t) => <ChoiceChip key={t} selected={topic === t} onClick={() => setTopic(topic === t ? '' : t)}>{t}</ChoiceChip>)}
            </div>
            {levelChips}
            {shown.length === 0 && <EmptyState title="Nothing here">{current.empty}</EmptyState>}
            <ul className="pr-cards">
              {shown.map((c) => (
                <li key={c.slug}>
                  <Card as="article" className="pr-card">
                    <div className="pr-card__meta">
                      <span className="pr-badge">{DIFFICULTY[c.difficulty]}</span>
                      <span>{c.topic}</span>
                      {c.questions != null && <span>{c.questions} questions</span>}
                      {c.cards && <span className="pr-tag">{CARDS.tag}</span>}
                      {c.days != null && <span>{TOOLS.planDays(c.days)}</span>}
                      {tab === 'quizzes' && best[c.slug] && <span className="pr-best">{PRACTICE.ratingLabel(best[c.slug].score, best[c.slug].max)}</span>}
                      {tab === 'quizzes' && best[c.slug] && best[c.slug].score === best[c.slug].max && <span className="pr-done">{RECOMMEND.perfect}</span>}
                    </div>
                    <h3 className="pr-card__title">
                      <a href={pageUrl(PRACTICE_ROUTE, `${PRACTICE.tabKind[tab]}/${c.slug}`)} onClick={(e) => { e.preventDefault(); onOpenItem(`${PRACTICE.tabKind[tab]}/${c.slug}`); }}>{c.title}</a>
                    </h3>
                    {c.description && <p className="pr-card__text">{c.description}</p>}
                  </Card>
                </li>
              ))}
            </ul>
          </>
        )}
      </TabPanel>}
    </div>
  );
}
