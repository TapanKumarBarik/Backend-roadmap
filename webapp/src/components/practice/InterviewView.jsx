import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { fetchInterviewSet } from '../../lib/practiceApi.js';
import { useLoader } from '../../hooks/useLoader.js';
import { cardsOf, suitsCards } from '../../lib/practice/cards.js';
import { cardsStartWanted } from '../../lib/practice/cardsStart.js';
import { CARDS, DIFFICULTY, INTERVIEW } from '../../config/practice.js';
import { STORAGE } from '../../config/index.js';
import { LISTING_COPY } from '../../config/paths.js';
import { readStored } from '../../lib/storage.js';
import { LOAD_WHAT } from '../../config/messages.js';
import { Button } from '../ui/Button.jsx';
import { ChoiceChip } from '../ui/Chip.jsx';
import ContentMarkdown from './ContentMarkdown.jsx';
import Loading from '../common/Loading.jsx';
import LoadError from '../common/LoadError.jsx';

// The deck is its own chunk: it is wanted only by a reader who switches to Flash cards, and the Practice screen's first download stays small.
const CardDeck = lazy(() => import('./CardDeck.jsx'));

const [LIST, DECK] = CARDS.modes.map((mode) => mode.id);

// Interview preparation: the questions interviews ask, with a model answer kept out of sight until you have tried to answer in your
// own head or aloud. A set of coding questions has worked solutions, with code. A set whose answers are short can also be studied as
// flash cards (CardDeck). Nothing here is graded or stored; it is rehearsal.
export default function InterviewView({ slug, onBack, onOpenFile, nodeByFile }) {
  const { data: set, error, reload } = useLoader(() => fetchInterviewSet(slug), [slug]);
  usePageTitle(set && (set.section === 'coding' ? LISTING_COPY.codingTitle(set.title) : LISTING_COPY.interviewTitle(set.title)));
  const [shown, setShown] = useState({});
  const [mode, setMode] = useState(LIST);
  // A lesson's "Flash cards" button leaves the name of the set and the time here (components/article/FinishCheck.jsx), so the set opens as cards, for a moment only.
  useEffect(() => {
    setMode(cardsStartWanted(readStored(STORAGE.cardsStart), slug, Date.now(), CARDS.startWindowMs) ? DECK : LIST);
    setShown({});
  }, [slug]);
  const lesson = set && set.module && nodeByFile ? nodeByFile[set.module] : null;
  const words = INTERVIEW[set && set.section === 'coding' ? 'coding' : 'concepts'];
  const cards = useMemo(() => (set && suitsCards(set.questions, CARDS.maxAnswerChars) ? cardsOf(set.questions) : null), [set]);
  const asCards = cards && mode === DECK;
  return (
    <div id="empty" className="pr-screen">
      <button type="button" className="back-link" onClick={onBack}>← All practice</button>
      {error && <LoadError error={error} what={LOAD_WHAT.practice} onRetry={reload} />}
      {!set && !error && <Loading />}
      {set && (
        <>
          <h2>{words.heading(set.title)}</h2>
          <p className="pr-card__meta"><span className="pr-badge">{DIFFICULTY[set.difficulty]}</span><span>{set.topic}</span><span>{INTERVIEW.questions(set.questions.length)}</span></p>
          {lesson && <p><a href={`/${set.module.replace(/README\.md$/, '')}`} onClick={(e) => { e.preventDefault(); onOpenFile(set.module); }}>Study the lesson: {lesson.title || lesson.name}</a></p>}
          <p className="home-sub">{asCards ? CARDS.lead : words.lead}</p>
          {cards && (
            <div className="pr-modes" role="group" aria-label={CARDS.modeLabel}>
              {CARDS.modes.map((m) => <ChoiceChip key={m.id} selected={mode === m.id} onClick={() => setMode(m.id)}>{m.label}</ChoiceChip>)}
            </div>
          )}
          {asCards ? <Suspense fallback={<Loading />}><CardDeck key={slug} cards={cards} /></Suspense> : (
            <ol className="pr-qa">
              {set.questions.map((q, i) => (
                <li key={q.q}>
                  <h3>{q.q}</h3>
                  {shown[i]
                    ? <div className="pr-explain"><ContentMarkdown text={q.a} /></div>
                    : <Button size="sm" onClick={() => setShown((s) => ({ ...s, [i]: true }))}>{words.show}</Button>}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
