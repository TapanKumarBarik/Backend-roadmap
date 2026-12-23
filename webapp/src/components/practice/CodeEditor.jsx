import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CODE, EDITORS } from '../../config/code.js';
import { backspaceEdit, commentEdit, enterEdit, tabEdit } from '../../lib/practice/editing.js';
import { escapeHtml } from '../../lib/markdown/escapeHtml.js';
import '../../styles/code.css';

// A code editor made of a plain textarea, so it is as accessible and as light as one, with the colours drawn behind it: the highlighted copy of the
// text sits under a textarea whose own text is transparent. Both are the same size and font, so the caret and the selection line up with the colours.
// What it adds to a textarea: line numbers, Tab to indent, Enter that keeps the indentation (and goes in after a colon), Backspace that removes a whole
// step, Ctrl+/ to comment, and Ctrl+Enter to run. The highlighter is a chunk of its own, so the text is there, uncoloured, before it arrives.
let highlighterLoad = null;
const loadHighlighter = () => {
  if (!highlighterLoad) highlighterLoad = import('../../lib/markdown/highlighter.js').catch(() => null);
  return highlighterLoad;
};

/** Applies an edit to the textarea the way typing would, so the browser's own undo still works; falls back to writing the range directly. */
function applyEdit(textarea, edit) {
  textarea.focus();
  textarea.setSelectionRange(edit.from, edit.to);
  let done = false;
  if (typeof document.execCommand === 'function') {
    try { done = edit.insert ? document.execCommand('insertText', false, edit.insert) : document.execCommand('delete'); } catch { done = false; }
  }
  if (!done) {
    textarea.setRangeText(edit.insert, edit.from, edit.to, 'end');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }
  textarea.setSelectionRange(edit.selection[0], edit.selection[1]);
}

/**
 * `language` is the language of the problem ('python' or 'sql', config/code.js EDITORS): its highlighter, its indent and its comment.
 * The rest is how the reader likes the editor (components/practice/workspace/EditorSettings.jsx): `fontSize` in px (the stylesheet's own when null), `tabSize` the
 * spaces Tab puts in (the language's own when null), `wrap` to break long lines instead of scrolling sideways, `theme` 'light' or 'dark' to draw the editor in
 * those colours whatever the site is in (null follows the site), and `fill` to take the height of its box instead of its own.
 * @param {{ value: string, onChange: (text: string) => void, onRun?: () => void, errorLine?: number | null, readOnly?: boolean, label?: string, language?: 'python' | 'sql' | 'cypher', fontSize?: number | null, tabSize?: number | null, wrap?: boolean, theme?: 'light' | 'dark' | null, fill?: boolean }} props
 */
export default function CodeEditor({ value, onChange, onRun, errorLine = null, readOnly = false, label = CODE.editorLabel, language = 'python', fontSize = null, tabSize = null, wrap = false, theme = null, fill = false }) {
  const base = EDITORS[language] || EDITORS.python;
  const editor = useMemo(() => (tabSize ? { ...base, indent: ' '.repeat(tabSize) } : base), [base, tabSize]);
  const [highlighter, setHighlighter] = useState(null);
  const leaving = useRef(false); // Escape was pressed: the next Tab leaves the editor instead of indenting
  const codeBox = useRef(null);
  const gutter = useRef(null);
  const [codeWidth, setCodeWidth] = useState(0);
  const [band, setBand] = useState(null);
  useEffect(() => {
    let alive = true;
    loadHighlighter().then((module) => { if (alive && module) setHighlighter(module); });
    return () => { alive = false; };
  }, []);

  // A wrapped line is as tall as the lines it breaks into, so the line numbers need to know the width the text wraps at.
  useEffect(() => {
    if (!wrap || !codeBox.current || typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(([entry]) => setCodeWidth(Math.round(entry.contentRect.width)));
    watch.observe(codeBox.current);
    return () => watch.disconnect();
  }, [wrap]);

  const markup = useMemo(() => (highlighter ? highlighter.toHtml(value, editor.language) : escapeHtml(value)), [highlighter, value, editor]);
  const texts = useMemo(() => value.split('\n'), [value]);

  // Where the failing line is: a fixed number of lines down, or (when lines wrap) wherever its number ended up.
  useLayoutEffect(() => {
    if (!wrap || !errorLine || !gutter.current) { setBand(null); return; }
    const row = gutter.current.children[errorLine - 1];
    setBand(row ? { top: row.offsetTop, height: row.offsetHeight } : null);
  }, [wrap, errorLine, texts, codeWidth, fontSize]);

  const sized = fontSize ? (() => {
    const coarse = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const px = coarse ? Math.max(fontSize, 16) : fontSize; // a phone zooms into a field in smaller type
    return { '--ce-font': `${px}px`, '--ce-line': `${Math.round(px * 1.55)}px` };
  })() : null;
  const style = {
    ...sized,
    ...(tabSize ? { '--ce-tab': tabSize } : null),
    ...(wrap ? { '--ce-digits': String(texts.length).length, '--ce-wrapw': `${Math.max(40, codeWidth - 34)}px` } : null)
  };

  function onKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    const wasLeaving = leaving.current;
    leaving.current = false;
    if (readOnly) return;
    const { key, shiftKey, altKey } = event;
    const mod = event.ctrlKey || event.metaKey;
    const textarea = event.currentTarget;
    const { value: text, selectionStart: start, selectionEnd: end } = textarea;
    let edit = null;
    if (key === 'Enter' && mod) { event.preventDefault(); if (onRun) onRun(); return; }
    if (key === 'Escape') { leaving.current = true; return; }
    if (key === 'Enter' && !shiftKey && !altKey && !mod) edit = enterEdit(text, start, end, editor.indent);
    else if (key === 'Tab' && !mod && !altKey) { if (wasLeaving) return; edit = tabEdit(text, start, end, shiftKey, editor.indent); }
    else if (key === 'Backspace' && !mod && !altKey && !shiftKey) edit = backspaceEdit(text, start, end, editor.indent);
    else if (key === '/' && mod) edit = commentEdit(text, start, end, editor.comment);
    if (!edit) return;
    event.preventDefault();
    applyEdit(textarea, edit);
  }

  return (
    <div className={`ce${wrap ? ' ce--wrap' : ''}${fill ? ' ce--fill' : ''}`} data-theme={theme || undefined} style={style}>
      <div className="ce-scroll">
        <div className="ce-grid">
          <div className="ce-gutter" aria-hidden="true" ref={gutter}>
            {texts.map((text, i) => (
              <span key={i} className={i + 1 === errorLine ? 'is-error' : undefined}>
                <b>{i + 1}</b>
                {wrap && <i className="ce-ghost">{text || ' '}</i>}
              </span>
            ))}
          </div>
          <div className="ce-code" ref={codeBox}>
            {errorLine ? <div className="ce-band" style={wrap ? (band ? { top: band.top, height: band.height } : { display: 'none' }) : { top: `calc(var(--ce-pad) + ${errorLine - 1} * var(--ce-line))` }} aria-hidden="true" /> : null}
            <pre className="ce-hl" aria-hidden="true"><code dangerouslySetInnerHTML={{ __html: `${markup}\n` }} /></pre>
            <textarea
              className="ce-input"
              value={value}
              onChange={(event) => onChange(event.target.value)}
              onKeyDown={onKeyDown}
              onBlur={() => { leaving.current = false; }}
              readOnly={readOnly}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              wrap={wrap ? 'soft' : 'off'}
              aria-label={label}
              aria-keyshortcuts={onRun ? 'Control+Enter' : undefined}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
