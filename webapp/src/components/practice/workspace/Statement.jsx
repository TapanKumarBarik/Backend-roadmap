import { useMemo, useState } from 'react';
import { WS } from '../../../config/codeWorkspace.js';
import { splitStatement, wantsContents } from '../../../lib/practice/workspace/sections.js';
import { handleCopyClick } from '../../../lib/markdown/contentClicks.js';
import { cx } from '../../../lib/cx.js';
import { CaretIcon } from '../../common/icons.jsx';
import ContentMarkdown from '../ContentMarkdown.jsx';

// A problem's statement, drawn so a long one is easy to move around in: each part the markdown names (a heading, or a line of bold on its own such as
// "Examples") can be folded away, a long one gets a small table of contents that stays in view, and every code block has the Copy button of a lesson's. The
// markdown itself is the problem's file, drawn as it always was (ContentMarkdown); this only cuts it into parts and draws a title above each.
export default function Statement({ text }) {
  const { intro, sections } = useMemo(() => splitStatement(text), [text]);
  const [closed, setClosed] = useState(() => new Set());
  const toc = wantsContents(text, sections);
  const allClosed = sections.length > 0 && sections.every((s) => closed.has(s.id));

  const toggle = (id) => setClosed((old) => { const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const jump = (id) => {
    setClosed((old) => { if (!old.has(id)) return old; const next = new Set(old); next.delete(id); return next; });
    requestAnimationFrame(() => document.getElementById(`cw-part-${id}`)?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  };

  return (
    <div className="cw-statement">
      {toc && (
        <nav className="cw-toc" aria-label={WS.contents.label}>
          <span className="cw-toc__label">{WS.contents.label}</span>
          <ul>
            {sections.map((s) => <li key={s.id}><button type="button" onClick={() => jump(s.id)}>{s.title}</button></li>)}
          </ul>
          <button type="button" className="cw-toc__all" onClick={() => setClosed(allClosed ? new Set() : new Set(sections.map((s) => s.id)))}>
            {allClosed ? WS.contents.expand : WS.contents.collapse}
          </button>
        </nav>
      )}
      <div id="content" className="post-body cp-md cw-md" onClick={(event) => handleCopyClick(event, () => {})}>
        {intro && <ContentMarkdown className="cp-md" text={intro} />}
        {sections.map((s) => {
          const open = !closed.has(s.id);
          return (
            <section key={s.id} id={`cw-part-${s.id}`} className={cx('cw-part', open && 'is-open')}>
              <h3 className="cw-part__h">
                <button type="button" className="cw-part__toggle" aria-expanded={open} aria-controls={`cw-body-${s.id}`} onClick={() => toggle(s.id)}>
                  <CaretIcon className="cw-part__caret" aria-hidden="true" />
                  <span>{s.title}</span>
                </button>
              </h3>
              <div id={`cw-body-${s.id}`} className="cw-part__body" hidden={!open}>
                {s.body && <ContentMarkdown className="cp-md" text={s.body} />}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
