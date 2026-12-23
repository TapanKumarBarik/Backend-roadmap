import { useCallback, useEffect, useState } from 'react';
import { IDLE, isRunning, pause as pauseTimer, reset as resetTimer, setUp, start as startTimer } from '../lib/practice/workspace/timer.js';

/**
 * The optional timer of one coding problem (lib/practice/workspace/timer.js): off until the reader chooses a stopwatch or a countdown, and gone again when
 * another problem opens. `now` ticks twice a second while it runs, so a screen can show the time; nothing else happens when it runs out.
 */
export function useProblemTimer(slug) {
  const [timer, setTimer] = useState(IDLE);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { setTimer(IDLE); }, [slug]);
  useEffect(() => {
    if (!isRunning(timer)) return undefined;
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, [timer]);
  const act = useCallback((change) => { const at = Date.now(); setNow(at); setTimer((old) => change(old, at)); }, []);
  return {
    timer,
    now,
    choose: useCallback((mode, minutes) => act(() => setUp(mode, minutes)), [act]),
    start: useCallback(() => act((t, at) => startTimer(t, at)), [act]),
    pause: useCallback(() => act((t, at) => pauseTimer(t, at)), [act]),
    reset: useCallback(() => act((t) => resetTimer(t)), [act]),
    off: useCallback(() => act(() => IDLE), [act])
  };
}
