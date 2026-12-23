// What a reader chose about the coding screen, kept on this device: full screen, how wide the statement is, how tall the results are, the editor's size,
// tab width, wrapping and colours. Whatever is stored is read back through `readPrefs`, which keeps every value inside its limits, so an old or edited value
// can never put the screen in a state it cannot leave. Pure.

export const LIMITS = {
  leftPct: { min: 22, max: 68, step: 2, fallback: 42 },
  resultsPct: { min: 12, max: 72, step: 4, fallback: 24 },
  fontSize: { min: 11, max: 22, step: 1, fallback: 13 }
};
export const TAB_SIZES = [2, 4, 8];
export const EDITOR_THEMES = ['site', 'light', 'dark'];

export const DEFAULTS = Object.freeze({ fullscreen: false, leftOpen: true, leftPct: LIMITS.leftPct.fallback, resultsPct: LIMITS.resultsPct.fallback, fontSize: LIMITS.fontSize.fallback, tabSize: null, wrap: null, editorTheme: 'site' });

/** `value` as a whole number inside the limits of `name` (its fallback when it is not a number). */
export function clampTo(name, value) {
  const { min, max, fallback } = LIMITS[name];
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, n));
}

/** The preferences from whatever was stored (null, a string, an object with some wrong values), complete and inside their limits. */
export function readPrefs(stored) {
  const s = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  return {
    fullscreen: s.fullscreen === true,
    leftOpen: s.leftOpen !== false,
    leftPct: clampTo('leftPct', s.leftPct),
    resultsPct: clampTo('resultsPct', s.resultsPct),
    fontSize: clampTo('fontSize', s.fontSize),
    tabSize: TAB_SIZES.includes(s.tabSize) ? s.tabSize : null, // null: the language's own
    wrap: typeof s.wrap === 'boolean' ? s.wrap : null, // null: wrap on a narrow screen, scroll sideways on a wide one
    editorTheme: EDITOR_THEMES.includes(s.editorTheme) ? s.editorTheme : DEFAULTS.editorTheme
  };
}

/**
 * The new value of a separator after a key press, or null when the key is not one of its keys. Arrow keys move it one step (`towards` says which arrow grows
 * the value: for a vertical separator the Right arrow grows the left pane, for a horizontal one the Up arrow grows the pane below), Home and End go to the ends.
 * @param {'leftPct' | 'resultsPct'} name
 * @param {number} value
 * @param {string} key
 * @param {'ArrowRight' | 'ArrowUp'} grows
 */
export function nudge(name, value, key, grows) {
  const { min, max, step } = LIMITS[name];
  const shrinks = grows === 'ArrowRight' ? 'ArrowLeft' : 'ArrowDown';
  if (key === grows) return clampTo(name, value + step);
  if (key === shrinks) return clampTo(name, value - step);
  if (key === 'Home') return min;
  if (key === 'End') return max;
  return null;
}

/** The percentage a pointer at `at` stands for, in a pane that starts at `from` and is `size` long (for the pane that grows away from the start side, `fromEnd`). */
export function percentAt(name, at, from, size, fromEnd = false) {
  if (!(size > 0)) return LIMITS[name].fallback;
  const share = ((at - from) / size) * 100;
  return clampTo(name, fromEnd ? 100 - share : share);
}

/** A font size one step up or down, inside its limits. */
export const stepFont = (size, direction) => clampTo('fontSize', size + direction);
