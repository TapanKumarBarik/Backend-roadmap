import { useState } from 'react';
import { CODE } from '../../../config/code.js';
import { WS } from '../../../config/codeWorkspace.js';
import { cx } from '../../../lib/cx.js';
import { Button } from '../../ui/Button.jsx';
import { ArrowRightIcon, CrossIcon, TickIcon } from '../../common/icons.jsx';

/**
 * The band that says a problem is solved and what to do next. `fresh` is true in the moment of the first solve: then it also says what was earned and
 * celebrates once (a short pop, none with reduced motion). The next steps are only the ones that exist: the next step of a ladder, a related problem, the next
 * problem, and putting the problem in the review queue for later. `review` is { due, days, scheduled, onSchedule } or null when there is no queue to put it in.
 */
export default function SolvedBand({ fresh, xp, time, next, ladderNext, related, onOpen, review, user, onLogin, mock }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  const go = (card) => () => onOpen(`code/${card.slug}`);
  return (
    <div className={cx('cp-solved', 'cw-solved', fresh && 'is-fresh')} role="status">
      <span className="cp-solved__icon" aria-hidden="true"><TickIcon /></span>
      <div className="cw-solved__text">
        <strong>{CODE.solvedBanner}</strong>
        <p>
          <span className="cw-solved__lead">{WS.solved.lead}</span>
          {fresh && xp > 0 && <span className="cw-chip cw-chip--reward">{WS.solved.xp(xp)}</span>}
          {fresh && <span className="cw-chip cw-chip--streak">{WS.solved.streak}</span>}
          {time && <span className="cw-chip">{WS.timer.solvedIn(time.solvedIn)}{time.best ? ` · ${time.improved ? WS.timer.newBest : WS.timer.best(time.best)}` : ''}</span>}
        </p>
        {!user && !mock && <p><button type="button" className="signin-link" onClick={onLogin}>{CODE.signIn}</button></p>}
      </div>
      {!mock && (
        <div className="cw-solved__next" role="group" aria-label={WS.solved.steps}>
          {ladderNext && <Button variant="primary" size="sm" icon={<ArrowRightIcon />} onClick={go(ladderNext)}>{WS.solved.nextLadder(ladderNext.title)}</Button>}
          {!ladderNext && next && <Button variant="primary" size="sm" icon={<ArrowRightIcon />} onClick={go(next)}>{CODE.next}: {next.title}</Button>}
          {related && <Button size="sm" onClick={go(related)}>{WS.solved.related(related.title)}</Button>}
          {review && !review.scheduled && review.queuedFor && <span className="cw-chip">{WS.solved.reviewQueued(review.queuedFor)}</span>}
          {review && (review.scheduled
            ? <span className="cw-chip" role="status">{WS.solved.reviewSet(review.scheduled)}</span>
            : <Button size="sm" variant="ghost" onClick={review.onSchedule}>{WS.solved.review(review.days)}</Button>)}
          {!ladderNext && !next && <p className="cp-note">{CODE.allDone}</p>}
        </div>
      )}
      <button type="button" className="cw-x" aria-label={WS.solved.dismiss} title={WS.solved.dismiss} onClick={() => setHidden(true)}><CrossIcon aria-hidden="true" /></button>
    </div>
  );
}
