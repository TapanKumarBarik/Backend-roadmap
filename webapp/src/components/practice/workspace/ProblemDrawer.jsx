import { useEffect, useRef } from 'react';
import { WS } from '../../../config/codeWorkspace.js';
import { CODE } from '../../../config/code.js';
import { familyOf } from '../../../config/codePage.js';
import { DIFFICULTY } from '../../../config/practice.js';
import { cx } from '../../../lib/cx.js';
import { IconButton } from '../../ui/Button.jsx';
import { CrossIcon } from '../../common/icons.jsx';
import { CheckCircleIcon, CircleIcon, HalfCircleIcon } from './icons.jsx';

const STATE = { done: { icon: CheckCircleIcon, text: CODE.solved }, wip: { icon: HalfCircleIcon, text: CODE.tried }, todo: { icon: CircleIcon, text: '' } };

/**
 * A list of problems that slides in over the problem: the others of this topic (or the steps of this ladder, first), each with a tick when solved. `place` is
 * lib/practice/workspace/ladder.js placeOf's answer and `items` the cards with their status. Esc or the close button shuts it, and the focus goes back to the button that opened it.
 */
export default function ProblemDrawer({ place, items, slug, onOpen, onClose, solved, total }) {
  const close = useRef(null);
  const current = useRef(null);
  useEffect(() => {
    close.current?.focus();
    current.current?.scrollIntoView({ block: 'center' });
  }, []);
  const ladder = place.kind === 'ladder' ? items.ladder : null;
  const list = items.topic;
  return (
    <aside className="cw-drawer" role="dialog" aria-label={WS.nav.listOf(place.group ? place.group.label : place.name)} onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } }}>
      <div className="cw-drawer__head">
        <div>
          <h3 className="cw-drawer__title">{place.group ? place.group.label : place.name}</h3>
          <p className="cp-note">{WS.nav.solvedOf(solved, total)}</p>
        </div>
        <IconButton label={WS.nav.close} size="sm" ref={close} onClick={onClose}><CrossIcon aria-hidden="true" /></IconButton>
      </div>
      <div className="cw-drawer__scroll">
        {ladder && (
          <>
            <h4 className="cw-drawer__sub">{place.name}</h4>
            <ol className="cw-drawer__list">
              {ladder.map((p, i) => <Row key={p.slug} p={p} index={i + 1} slug={slug} current={current} onOpen={onOpen} />)}
            </ol>
            <h4 className="cw-drawer__sub">{WS.nav.wholeTopic}</h4>
          </>
        )}
        <ul className="cw-drawer__list">
          {list.map((p) => <Row key={p.slug} p={p} slug={slug} current={current} onOpen={onOpen} />)}
          {list.length === 0 && <li className="cp-note">{WS.nav.none}</li>}
        </ul>
      </div>
    </aside>
  );
}

function Row({ p, index, slug, current, onOpen }) {
  const here = p.slug === slug;
  const s = STATE[p.status] || STATE.todo;
  const Icon = s.icon;
  return (
    <li>
      <a
        className={cx('cw-drawer__item', here && 'is-here', p.status === 'done' && 'is-done')}
        href={`/practice/code/${p.slug}/`}
        data-family={familyOf(p.topic)}
        aria-current={here ? 'true' : undefined}
        ref={here ? current : undefined}
        onClick={(event) => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          onOpen(p.slug);
        }}
      >
        <span className={cx('cw-drawer__state', `is-${p.status}`)}><Icon aria-hidden="true" /></span>
        <span className="cw-drawer__name">
          {index ? <span className="cw-drawer__n">{index}.</span> : null}
          {p.title}
          <span className="sr-only">{s.text ? `, ${s.text}` : ''}{here ? `, ${WS.nav.current}` : ''}</span>
        </span>
        <span className="cw-drawer__level">{DIFFICULTY[p.difficulty] || p.difficulty}</span>
      </a>
    </li>
  );
}
