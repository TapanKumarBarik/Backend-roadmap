import { useCallback, useMemo } from 'react';
import { useLocalJson } from './useLocalJson.js';
import { STORAGE } from '../config/index.js';
import { DEFAULTS, readPrefs } from '../lib/practice/workspace/prefs.js';

/**
 * What the reader chose about the coding screen (lib/practice/workspace/prefs.js), kept on this device and the same in every tab: `[prefs, change, reset]`.
 * `change({ wrap: true })` changes only what it names; `reset()` puts the layout and the editor back as they were (full screen stays as it is).
 */
export function useWorkspacePrefs() {
  const [stored, setStored] = useLocalJson(STORAGE.codeWorkspace, null);
  const prefs = useMemo(() => readPrefs(stored), [stored]);
  const change = useCallback((patch) => setStored((old) => ({ ...readPrefs(old), ...patch })), [setStored]);
  const reset = useCallback(() => setStored((old) => ({ ...DEFAULTS, fullscreen: readPrefs(old).fullscreen })), [setStored]);
  return [prefs, change, reset];
}
