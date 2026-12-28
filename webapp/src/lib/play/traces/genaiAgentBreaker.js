// The circuit breaker of lesson 06 (agents, Program 2, Part 3) on a fake clock, and the worked example's arithmetic. Pure functions, no DOM.
// The Python is: Breaker(clock, limit, cooldown) with allow / ok / fail, a scripted upstream that fails `failures` times and then answers, a call that
// fails costs `timeout` seconds of the clock, and a refused call costs nothing but the caller then waits `gap` seconds before the next attempt.

export const DEFAULTS = { limit: 3, cooldown: 30, failures: 4, calls: 12, timeout: 2, gap: 10 };

/** Runs `calls` attempts through the breaker. Each row is what the lesson prints: t (after a failed call's 2.0 s, before a refused call's wait), the outcome and the breaker state it prints. */
export function simulate(opts = {}) {
  const { limit, cooldown, failures, calls, timeout, gap } = { ...DEFAULTS, ...opts };
  let now = 0;
  let state = 'CLOSED';
  let fails = 0;
  let opened = null;
  let upstream = 0;
  const rows = [];
  for (let i = 1; i <= calls; i += 1) {
    let allowed = true;
    let probe = false;
    if (state === 'OPEN') {
      if (now - opened >= cooldown) { state = 'HALF_OPEN'; probe = true; } else allowed = false;
    }
    if (!allowed) {
      rows.push({ call: i, t: now, outcome: 'refused', state, probe: false, spent: 0 });
      now += gap;
      continue;
    }
    upstream += 1;
    if (upstream <= failures) {
      fails += 1;
      if (state === 'HALF_OPEN' || fails >= limit) { state = 'OPEN'; opened = now; }
      now += timeout;
      rows.push({ call: i, t: now, outcome: 'failed', state, probe, spent: timeout });
    } else {
      fails = 0; state = 'CLOSED';
      rows.push({ call: i, t: now, outcome: 'ok', state, probe, spent: 0 });
    }
  }
  const reached = rows.filter((r) => r.outcome !== 'refused').length;
  const firstOpen = rows.find((r) => r.state === 'OPEN' && r.outcome === 'failed');
  return { rows, reached, refused: calls - reached, firstOpen: firstOpen ? firstOpen.call : null, waited: rows.reduce((a, r) => a + r.spent, 0), calls, limit, cooldown };
}

/** The worked example: `turns` agent turns hit a dead dependency, each trying `attempts` times with a `timeout` seconds wait. A breaker that opens after `limit` failures lets only those through. */
export function outage({ turns = 200, attempts = 3, timeout = 2, limit = 3 } = {}) {
  const without = turns * attempts * timeout;
  const paid = limit * timeout;
  return { without, paid, saved: without - paid, refusedTurns: turns - limit };
}
