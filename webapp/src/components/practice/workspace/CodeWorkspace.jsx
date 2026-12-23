import { useEffect, useRef, useState } from 'react';
import { WS } from '../../../config/codeWorkspace.js';
import { LIMITS, nudge, percentAt } from '../../../lib/practice/workspace/prefs.js';
import { useElementWidth } from '../../../hooks/useElementWidth.js';
import { cx } from '../../../lib/cx.js';

// The frame of the coding screen: a toolbar, the problem on the left, the editor on the right with the results under it, and what the reader can do with that
// frame. The dividers move with the mouse, a finger or the arrow keys and are remembered; "full screen" makes the frame fill the window (Esc leaves); and where
// the frame is too narrow for two panes (a phone) the three parts become tabs. It knows nothing of problems: the parts are handed in as `toolbar`, `banner`,
// `problem`, `editor` and `results`, and the preferences come from hooks/useWorkspacePrefs.js.
const NARROW = 760; // px of the frame itself, not of the window: the page has a sidebar of its own beside it
const TABS = ['problem', 'code', 'results'];
const GROWN_PCT = 46; // how tall the results open when a run has something to show

const isTyping = (target) => !!target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);

/** The elements around `node` up to `#root` (everything that is not on the way to it), so that none of them can be tabbed to while the frame covers them. */
function othersAround(node) {
  const found = [];
  for (let el = node; el && el.id !== 'root' && el.parentElement; el = el.parentElement) {
    for (const sibling of el.parentElement.children) if (sibling !== el && !['SCRIPT', 'STYLE', 'LINK'].includes(sibling.tagName)) found.push(sibling);
  }
  return found;
}

/** One divider. `name` is the preference it sets, `boxRef` the element whose size it divides, and `grows` the arrow key that makes the value larger. */
function Divider({ name, orientation, value, label, boxRef, grows, fromEnd = false, onLive, onCommit, onDragging }) {
  const vertical = orientation === 'vertical';
  const dragging = useRef(false);
  const read = (event) => {
    const rect = boxRef.current.getBoundingClientRect();
    return vertical ? percentAt(name, event.clientX, rect.left, rect.width, fromEnd) : percentAt(name, event.clientY, rect.top, rect.height, fromEnd);
  };
  return (
    <div
      className={cx('cw-divider', vertical ? 'is-vertical' : 'is-horizontal')}
      role="separator"
      aria-orientation={orientation}
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={LIMITS[name].min}
      aria-valuemax={LIMITS[name].max}
      aria-valuetext={`${value}%`}
      title={WS.split.reset}
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        dragging.current = true;
        onDragging(true);
      }}
      onPointerMove={(event) => { if (dragging.current) onLive(read(event)); }}
      onPointerUp={(event) => {
        if (!dragging.current) return;
        dragging.current = false;
        onDragging(false);
        onCommit(read(event));
      }}
      onPointerCancel={() => { dragging.current = false; onDragging(false); onLive(null); }}
      onDoubleClick={() => onCommit(LIMITS[name].fallback)}
      onKeyDown={(event) => {
        const next = nudge(name, value, event.key, grows);
        if (next === null) return;
        event.preventDefault();
        onCommit(next);
      }}
    />
  );
}

/**
 * @param {{ prefs: import('../../../lib/practice/workspace/prefs.js').DEFAULTS, change: (patch: object) => void, tab: string, onTab: (tab: string) => void,
 *   canFullscreen?: boolean, onShortcuts?: () => void, family?: string, toolbar: any, banner?: any, problem: any, editor: any, results: any, drawer?: any }} props
 * `grow` is a counter the screen raises when there is something to read in the results (a run finished): the results then open to at least GROWN_PCT for as long as the
 * reader has not moved the divider (nothing is saved); 0 puts them back.
 * `editor` may be a function of `narrow` (true when the frame is too narrow for two panes), for what depends on it.
 */
export default function CodeWorkspace({ prefs, change, tab, onTab, canFullscreen = true, onShortcuts, family, toolbar, banner = null, problem, editor, results, drawer = null, grow = 0 }) {
  const [frame, width] = useElementWidth();
  const body = useRef(null);
  const right = useRef(null);
  const resultsBox = useRef(null);
  const [live, setLive] = useState({ leftPct: null, resultsPct: null });
  const [dragging, setDragging] = useState(false);
  const narrow = width > 0 && width < NARROW;
  const full = canFullscreen && prefs.fullscreen;
  const leftPct = live.leftPct ?? prefs.leftPct;
  const resultsPct = live.resultsPct ?? prefs.resultsPct;
  const showLeft = narrow ? tab === 'problem' : prefs.leftOpen;

  // F turns full screen on and off, ? lists the keys, Esc leaves full screen; none of them while a field has the keys, and Esc not while a dialog has it.
  useEffect(() => {
    const onKey = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (event.key === 'Escape') {
        if (full && !document.querySelector('.ui-dialog-host')) change({ fullscreen: false });
        return;
      }
      if (isTyping(event.target)) return;
      if (event.key.toLowerCase() === 'f' && canFullscreen) { event.preventDefault(); change({ fullscreen: !prefs.fullscreen }); }
      else if (event.key === '?' && onShortcuts) { event.preventDefault(); onShortcuts(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full, canFullscreen, prefs.fullscreen, change, onShortcuts]);

  // While the frame covers the window, what is behind it cannot be reached with Tab or a screen reader either.
  useEffect(() => {
    if (!full || !frame.current) return undefined;
    const held = othersAround(frame.current).filter((el) => !el.inert);
    held.forEach((el) => { el.inert = true; });
    return () => held.forEach((el) => { el.inert = false; });
  }, [full, frame]);

  useEffect(() => {
    setLive((old) => ({ ...old, resultsPct: grow > 0 ? Math.max(prefs.resultsPct, GROWN_PCT) : null }));
    // the frame can be taller than the window, so what the run said is brought into view
    if (grow > 0 && !full && resultsBox.current) resultsBox.current.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    // only a new run (or leaving the problem) opens or closes it: a later change of the saved height is the reader's own
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grow]);

  const commit = (name) => (value) => { setLive((old) => ({ ...old, [name]: null })); change({ [name]: value }); };
  const move = (name) => (value) => setLive((old) => ({ ...old, [name]: value }));

  return (
    <section
      ref={frame}
      className={cx('cw', full && 'is-full', narrow && 'is-narrow', dragging && 'is-dragging')}
      aria-label={WS.workspace}
      data-family={family}
      data-tab={narrow ? tab : undefined}
    >
      <div className="cw-toolbar" role="toolbar" aria-label={WS.toolbar}>{toolbar}</div>
      {banner}
      {narrow && (
        <div className="cw-tabs" role="tablist" aria-label={WS.tabsLabel}>
          {TABS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`cw-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`cw-pane-${id}`}
              tabIndex={tab === id ? 0 : -1}
              className="cw-tab"
              onClick={() => onTab(id)}
              onKeyDown={(event) => {
                const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                if (!step) return;
                event.preventDefault();
                const to = TABS[(TABS.indexOf(id) + step + TABS.length) % TABS.length];
                onTab(to);
                requestAnimationFrame(() => document.getElementById(`cw-tab-${to}`)?.focus());
              }}
            >
              {WS.panes[id]}
            </button>
          ))}
        </div>
      )}
      <div
        ref={body}
        className="cw-body"
        style={narrow ? undefined : { gridTemplateColumns: prefs.leftOpen ? `minmax(0, ${leftPct}fr) 10px minmax(0, ${100 - leftPct}fr)` : 'minmax(0, 1fr)' }}
      >
        <div className="cw-left" id="cw-pane-problem" role={narrow ? 'tabpanel' : undefined} aria-labelledby={narrow ? 'cw-tab-problem' : undefined} hidden={!showLeft}>{problem}</div>
        {!narrow && prefs.leftOpen && (
          <Divider
            name="leftPct" orientation="vertical" value={leftPct} label={WS.split.label} boxRef={body} grows="ArrowRight"
            onLive={move('leftPct')} onCommit={commit('leftPct')} onDragging={setDragging}
          />
        )}
        <div
          ref={right}
          className="cw-right"
          style={narrow ? undefined : { gridTemplateRows: `minmax(0, ${100 - resultsPct}fr) 10px minmax(0, ${resultsPct}fr)` }}
        >
          <div className="cw-code" id="cw-pane-code" role={narrow ? 'tabpanel' : undefined} aria-labelledby={narrow ? 'cw-tab-code' : undefined} hidden={narrow && tab !== 'code'}>{typeof editor === 'function' ? editor(narrow) : editor}</div>
          {!narrow && (
            <Divider
              name="resultsPct" orientation="horizontal" value={resultsPct} label={WS.split.resultsLabel} boxRef={right} grows="ArrowUp" fromEnd
              onLive={move('resultsPct')} onCommit={commit('resultsPct')} onDragging={setDragging}
            />
          )}
          <div className="cw-bottom" ref={resultsBox} id="cw-pane-results" role={narrow ? 'tabpanel' : undefined} aria-labelledby={narrow ? 'cw-tab-results' : undefined} hidden={narrow && tab !== 'results'}>{results}</div>
        </div>
      </div>
      {drawer}
    </section>
  );
}
