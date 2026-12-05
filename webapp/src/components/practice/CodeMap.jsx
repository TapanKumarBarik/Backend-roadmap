import { DIFFICULTY } from '../../config/practice.js';
import { CODE_SHELVES, CODE_TOPIC_FALLBACK_GLYPH, CODE_TOPICS, HUB } from '../../config/code.js';
import { pageUrl, PRACTICE_ROUTE } from '../../lib/appPages.js';
import { statusOf } from '../../lib/practice/codeProgress.js';
import { cx } from '../../lib/cx.js';
import Crest from '../game/Crest.jsx';
import { TickIcon } from '../common/icons.jsx';

const LEVELS = Object.keys(DIFFICULTY);

// A problem's place on the map: solved is solid ink with a tick, tried is a violet ring (where you are), not started is an empty ring.
function State({ status }) {
  return (
    <span className={cx('cm-state', `is-${status}`)} role="img" aria-label={HUB.code.state[status]}>
      {status === 'done' && <TickIcon aria-hidden="true" />}
    </span>
  );
}

// How hard a problem is, as dots as well as words, so it can be seen down a list.
function Level({ level }) {
  const at = LEVELS.indexOf(level) + 1;
  return (
    <span className="cm-level" title={DIFFICULTY[level]}>
      <span className="cm-dots" aria-hidden="true">{LEVELS.map((id, i) => <i key={id} className={i < at ? 'is-on' : undefined} />)}</span>
      <span className="sr-only">{HUB.code.levelDots(DIFFICULTY[level])}</span>
    </span>
  );
}

/** One topic: a card with a ring that fills as its problems are solved, and its problems underneath, easiest first. */
function Topic({ group: g, statusMap, onOpen }) {
  const topic = CODE_TOPICS.find((t) => t.id === g.id);
  return (
    <section className="cm-topic" aria-label={g.label}>
      <header className="cm-head">
        <Crest glyph={topic ? topic.glyph : CODE_TOPIC_FALLBACK_GLYPH} ratio={g.total ? g.solved / g.total : 0} label={HUB.code.group(g.solved, g.total)} size={44} tone={g.solved === g.total ? 'reward' : undefined} />
        <div>
          <h3>{g.label}</h3>
          <p>{HUB.code.group(g.solved, g.total)}</p>
        </div>
      </header>
      <ul className="cm-list">
        {g.problems.map((p) => {
          const status = statusOf(p.slug, statusMap);
          return (
            <li key={p.slug}>
              <a className={cx('cm-row', `is-${status}`)} href={pageUrl(PRACTICE_ROUTE, `code/${p.slug}`)} onClick={(e) => { e.preventDefault(); onOpen(p.slug); }}>
                <State status={status} />
                <span className="cm-title">{p.title}</span>
                <Level level={p.difficulty} />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** `groups` split into the shelves of CODE_SHELVES, in shelf order; topics on no shelf go last. Empty shelves are left out. */
export function shelve(groups) {
  const used = new Set();
  const shelves = CODE_SHELVES.map((s) => {
    const mine = s.topics.map((id) => groups.find((g) => g.id === id)).filter(Boolean);
    mine.forEach((g) => used.add(g.id));
    return { id: s.id, label: s.label, blurb: s.blurb, groups: mine };
  }).filter((s) => s.groups.length);
  const rest = groups.filter((g) => !used.has(g.id));
  if (rest.length) shelves.push({ id: 'more', label: shelves.length ? 'More' : null, blurb: null, groups: rest });
  return shelves.map((s) => ({ ...s, solved: s.groups.reduce((n, g) => n + g.solved, 0), total: s.groups.reduce((n, g) => n + g.total, 0) }));
}

/**
 * The coding problems as a map: shelves (areas such as Data structures or SQL), each with its topic cards. `groups` is
 * lib/practice/codeProgress.js groupByTopic's answer, already filtered to what is shown. With no shelf to name (the design problems) the topics are one grid.
 */
export default function CodeMap({ groups, statusMap, onOpen }) {
  return (
    <div className="cm-shelves">
      {shelve(groups).map((s) => (
        <section key={s.id} className="cm-shelf" aria-label={s.label || undefined} id={`shelf-${s.id}`}>
          {s.label && (
            <header className="cm-shelf__head">
              <h3>{s.label}</h3>
              {s.blurb && <p>{s.blurb}</p>}
              <span className="cm-shelf__count">{HUB.code.shelfSummary(s.solved, s.total)}</span>
            </header>
          )}
          <div className="cm-grid">
            {s.groups.map((g) => <Topic key={g.id} group={g} statusMap={statusMap} onOpen={onOpen} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
