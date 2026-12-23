import { WS } from '../../../config/codeWorkspace.js';
import { cx } from '../../../lib/cx.js';
import { ChevronLeftIcon, ChevronRightIcon, ListIcon } from './icons.jsx';

const inApp = (open) => (event) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  open();
};

/** One arrow: a link to the neighbour (so it can be opened in a new tab), or a button that is off when there is none. */
function Arrow({ card, label, children, onOpen }) {
  if (!card) return <span className="cw-btn is-off" aria-disabled="true" role="link" aria-label={label}>{children}</span>;
  return <a className="cw-btn" href={`/practice/code/${card.slug}/`} aria-label={`${label}: ${card.title}`} title={`${label}: ${card.title}`} onClick={inApp(() => onOpen(card.slug))}>{children}</a>;
}

/**
 * Previous and next problem, where this one is among them ("Step 2 of 3" on a ladder, "4 of 18" in its topic), and the button that opens the whole list.
 * `place` is lib/practice/workspace/ladder.js placeOf's answer.
 */
export default function ProblemNav({ place, onOpen, listOpen, onList }) {
  if (place.total === 0 || place.index < 0) return null;
  const text = place.kind === 'ladder' ? WS.nav.step(place.index + 1, place.total) : WS.nav.position(place.index + 1, place.total);
  return (
    <nav className="cw-nav" aria-label={WS.nav.label}>
      <Arrow card={place.prev} label={WS.nav.prev} onOpen={onOpen}><ChevronLeftIcon /></Arrow>
      <span className="cw-nav__pos" title={place.kind === 'ladder' ? WS.nav.ladder(place.name) : place.name}>
        <span className="cw-nav__n">{text}</span>
        {place.kind === 'ladder' && <span className="cw-nav__name">{place.name}</span>}
      </span>
      <Arrow card={place.next} label={WS.nav.next} onOpen={onOpen}><ChevronRightIcon /></Arrow>
      <button type="button" className={cx('cw-btn', listOpen && 'is-on')} aria-expanded={listOpen} aria-label={WS.nav.list} title={WS.nav.list} onClick={onList}>
        <ListIcon />
        <span className="cw-btn__text">{WS.nav.list}</span>
      </button>
    </nav>
  );
}
