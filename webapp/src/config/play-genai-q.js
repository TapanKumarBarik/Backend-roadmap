// The words of four pieces of the AI Agents track (lessons 06, 07, 08 and 11: lib/play/widgets/genaiAgent{Breaker,Guards,Plan,Memory}.js, group "genaiq"). Loaded with the piece,
// never from the first-page bundle.
const secs = (x) => `${Number(x.toFixed(1)).toLocaleString('en-US', { minimumFractionDigits: 1 })} s`;

export const PLAY_GENAI_Q = {
  breaker: {
    label: 'A circuit breaker on a fake clock: closed, open, half-open, and which calls reach the failing service',
    toy: 'The lesson\'s own Breaker class on a fake clock: every call that reaches the dead service costs 2.0 s of timeout, and a caller whose call was refused waits 10 s before trying again. Nothing here talks to a real service.',
    limit: 'Failures in a row that open it',
    cooldown: 'Cooldown, seconds',
    failures: 'Calls the service fails before it recovers',
    presets: 'Examples from the lesson',
    presetNames: { run: 'The lesson\'s run: 3 failures, 30 s', lab: 'Lab step 3: 2 failures, 10 s' },
    timeline: 'The 12 calls',
    head: ['Call', 'Clock, s', 'What happened', 'Breaker after'],
    outcome: { failed: (probe) => (probe ? 'probe let through, it failed (2.0 s)' : 'failed after 2.0 s'), refused: 'refused at once, 0.0 s spent', ok: (probe) => (probe ? 'probe let through, it worked' : 'ok') },
    states: { CLOSED: 'closed', OPEN: 'open', HALF_OPEN: 'half-open' },
    rowLabel: (r, what, state) => `Call ${r.call} at ${r.t.toFixed(1)} seconds: ${what}. Breaker ${state}.`,
    result: (r) => `${r.firstOpen ? `It first opens at call ${r.firstOpen}` : 'It never opens'}; ${r.reached} of the ${r.calls} calls reach the service and ${r.refused} are refused at once; ${secs(r.waited)} were spent waiting for timeouts.`,
    reached: 'Calls that reach the service',
    reachedHow: (n, calls) => `of ${calls} attempted (the lesson's run: 6 of 12)`,
    refused: 'Refused at once',
    refusedHow: 'answered in about a millisecond instead of a timeout',
    waited: 'Time spent on timeouts',
    waitedHow: (n) => `${n} call${n === 1 ? '' : 's'} at 2.0 s`,
    noteTitle: 'Why the cooldown and the single probe',
    note: 'While open, the breaker answers without calling. After the cooldown it lets one call through: if that probe fails the breaker goes straight back to open, whatever the limit, and if it works the breaker closes.',
    outageTitle: 'The lesson\'s outage: 200 agent turns, 3 tries each, 2.0 s per timeout',
    outageHow: 'A constructed scenario of the lesson, not an incident. It uses the first slider.',
    outageWithout: 'Without a breaker',
    outageWithoutHow: '200 turns x 3 tries x 2.0 s, in worker-seconds',
    outageWith: 'With a breaker',
    outageWithHow: (limit) => `only the first ${limit} call${limit === 1 ? '' : 's'} pay 2.0 s each`,
    outageSaved: 'Worker-seconds not spent',
    outageSavedHow: (turns) => `${turns} turns are refused at once and can tell the user the truth`
  }
};
