import { useEffect, useState } from 'react';
import NotesPanel from '../article/NotesPanel.jsx';
import { CaretIcon } from '../common/icons.jsx';
import ControlText from '../common/ControlText.jsx';
import { dataLessonLabel } from '../../config/dataTrack.js';

// On long data lessons keep every main section in reach, with the current section's subheadings underneath.
function LessonOutline({ headings, activeId }) {
  const [expanded, setExpanded] = useState(false);
  const current = headings.findIndex((h) => h.id === activeId);
  const parent = headings.slice(0, current + 1).findLast((h) => h.level === 'H2');
  let section;
  return (
    <div className="lesson-outline">
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Only current subsections' : 'Show all subsections'}
      </button>
      {headings.map((h) => {
        const sub = h.level === 'H3';
        if (!sub) section = h;
        if (sub && !expanded && section !== parent) return null;
        const active = h.id === activeId;
        return (
          <a key={h.id} href={'#' + h.id} title={h.text}
            aria-current={active ? 'location' : undefined}
            className={(sub ? 'lv3 ' : '') + (active ? 'on' : h === parent ? 'current-section' : '')}
          >
            <ControlText text={sub ? h.text : h.text
              .replace('Architectural Mental Model: ', '')
              .replace(/Systematic Reference (?:and|&) Comparison Grids/, 'Reference tables')
              .replace(/Practical Hands-On Verification Workflows.*/, 'Hands-on workflows')
              .replace(/Hands-On Exercises (?:and|&) Independent Challenge/, 'Exercises and challenge')
              .replace('Operational Validation Checkpoints and Checkpoint Quiz', 'Checkpoints and quiz')
              .replace(' (carousel)', '')} />
          </a>
        );
      })}
    </div>
  );
}

// The right rail carries both ways of working with the page you're on:
// finding your way around it, and writing down what you took from it.
// Notes used to sit at the very bottom of the article, which meant
// travelling past the whole module — and any discussion under it — to
// record a thought about what you'd just read.
export default function RightRail({ headings, activeId, path, user, onLogin, showNotes, onCollapse }) {
  const [tab, setTab] = useState('toc');

  // A new module starts on its contents, not on whatever tab the last one
  // was left on.
  useEffect(() => { setTab('toc'); }, [path]);

  const hasToc = headings.length > 0;
  const outline = dataLessonLabel(path)
    ? <LessonOutline key={path} headings={headings} activeId={activeId} />
    : headings.map((h) => (
      <a
        key={h.id}
        href={'#' + h.id}
        className={(h.level === 'H3' ? 'lv3 ' : '') + (h.id === activeId ? 'on' : '')}
        onClick={(e) => { e.preventDefault(); document.getElementById(h.id)?.scrollIntoView({ block: 'start' }); }}
      >
        <ControlText text={h.text} />
      </a>
    ));
  // Nothing to show on the home screen or a destination page — rendering an
  // empty <nav> here used to paint a dead 232px column with a border.
  if (!path && !hasToc) return null;
  // Below 1180px this rail is display:none and notes render in the article
  // instead; with only one tab left there's nothing to switch between.
  if (!showNotes) {
    if (!hasToc) return null;
    return (
      <nav id="toc" className="scroll">
        <div className="toc-h">
          On this page
          <button
            id="railCollapse"
            className="icon-btn"
            title="Hide this panel"
            aria-label="Hide this panel"
            onClick={onCollapse}
          >
            <CaretIcon />
          </button>
        </div>
        {outline}
      </nav>
    );
  }

  return (
    <nav id="toc" className="scroll">
      <div className="rail-tabs" role="tablist">
        <button
          role="tab" aria-selected={tab === 'toc'}
          className={tab === 'toc' ? 'on' : ''}
          onClick={() => setTab('toc')}
          disabled={!hasToc}
        >
          On this page
        </button>
        <button
          role="tab" aria-selected={tab === 'notes'}
          className={tab === 'notes' ? 'on' : ''}
          onClick={() => setTab('notes')}
        >
          Notes
        </button>
        <button
          id="railCollapse"
          className="icon-btn"
          title="Hide this panel"
          aria-label="Hide this panel"
          onClick={onCollapse}
        >
          <CaretIcon />
        </button>
      </div>

      {tab === 'toc' && (
        hasToc
          ? outline
          : <p className="rail-empty">No headings in this module.</p>
      )}

      {tab === 'notes' && <NotesPanel path={path} user={user} onLogin={onLogin} inRail />}
    </nav>
  );
}
