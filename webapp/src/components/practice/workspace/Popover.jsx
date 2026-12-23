import { useEffect, useId, useRef, useState } from 'react';
import { cx } from '../../../lib/cx.js';

// A small panel that opens under a toolbar button and closes on a click outside, on Esc (which then does not also leave full screen) or when the button is pressed again.
export default function Popover({ label, icon, text, title, children, className, panelClassName }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const id = useId();
  useEffect(() => {
    if (!open) return undefined;
    const away = (event) => { if (box.current && !box.current.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  return (
    <div
      className={cx('cw-pop', className)}
      ref={box}
      onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false); box.current?.querySelector('button')?.focus(); } }}
    >
      <button type="button" className={cx('cw-btn', open && 'is-on')} aria-expanded={open} aria-controls={id} aria-label={label} title={title || label} onClick={() => setOpen(!open)}>
        {icon}
        {text && <span className="cw-btn__text">{text}</span>}
      </button>
      {open && <div id={id} role="group" aria-label={label} className={cx('cw-pop__panel', panelClassName)}>{children}</div>}
    </div>
  );
}
