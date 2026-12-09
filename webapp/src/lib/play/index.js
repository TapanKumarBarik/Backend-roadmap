import { mountPlay } from './mount.js';

/**
 * Finds the interactive pieces in a rendered lecture and mounts each one shortly before it scrolls into view. Returns the function that undoes it (stops the timers of
 * every piece that was mounted and anything still waiting to be), for the effect that called this.
 *
 * @param {HTMLElement} root
 * @returns {() => void}
 */
export function enhancePlays(root) {
  const figures = [...root.querySelectorAll('.lec-play[data-play]')];
  if (!figures.length) return () => {};
  let cancelled = false;
  let stops = [];

  async function start(figure) {
    const stop = await mountPlay(figure);
    if (!stop) return;
    if (cancelled) stop();
    else stops.push(stop);
  }

  const watcher = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        watcher.unobserve(entry.target);
        start(/** @type {HTMLElement} */ (entry.target));
      }
    }, { rootMargin: '400px 0px' })
    : null;
  for (const figure of figures) {
    if (watcher) watcher.observe(figure);
    else start(figure);
  }

  return () => {
    cancelled = true;
    if (watcher) watcher.disconnect();
    for (const stop of stops) stop();
    stops = [];
  };
}
