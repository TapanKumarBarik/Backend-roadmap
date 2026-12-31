import { useLayoutEffect, useRef, useState } from 'react';

/** The width of an element, kept up to date as it changes: `[ref, width]` (0 until it is measured). */
export function useElementWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  // Choose the mobile tabs before the first paint, then follow resizes.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    watch.observe(el);
    setWidth(Math.round(el.getBoundingClientRect().width));
    return () => watch.disconnect();
  }, []);
  return [ref, width];
}
