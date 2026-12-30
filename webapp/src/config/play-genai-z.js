// The words of four pieces of the Agent Orchestration and Multi-Agent Systems track (lessons 00, 02, 03 and 05: lib/play/widgets/genaiMa{Chain,Fanout,PingPong,Handoff}.js, group "genaiz"): the arithmetic of a
// chain of agents, a fan-out against a limit with a straggler, a supervisor loop that never ends and the guard that ends it, and what a conversation costs under a swarm and under a supervisor. Loaded with
// the piece, never from the first-page bundle. Every figure a piece shows comes from the lesson's own printed output or from computing in the piece; none is written here.

export const PLAY_GENAI_Z = {
  chain: {
    toy: 'Program 2 of lesson 00, computed here in closed form. The probabilities are the lesson\'s made-up round numbers, not measurements of any model, and the chain assumes the stages and handoffs fail independently of each other. A real chain has correlated failures; the arithmetic is the best case.',
    pLabel: 'p, one stage does its part correctly',
    cLabel: 'c, one handoff keeps the information',
    nLabel: 'Stages in the chain',
    singleLabel: 'One agent that does the whole job correctly',
    presetsLabel: 'The lesson\'s numbers',
    presets: { lesson: 'p 0.92, c 0.95, 5 stages, one agent 0.80', perfect: 'Perfect specialists (p 1.00), c 0.95, 8 stages' },
    caption: (n, p, c, chain, single, beats) => `${n} stage${n === 1 ? '' : 's'} at ${p} with ${n - 1} handoff${n === 2 ? '' : 's'} at ${c}: the whole chain works ${chain} of the time. ${beats ? `That beats one agent at ${single}.` : `One agent at ${single} is the better bet.`}`,
    chainTitle: 'Closed form for each length of chain, p^n x c^(n-1)',
    chainHead: ['Stages', 'Closed form', 'Recorded simulation'],
    simNote: 'The simulation column is the lesson\'s recorded run: 200,000 random draws per row at p 0.92 and c 0.95. It is not re-run here, and it is shown only at those two settings.',
    noSim: '-',
    ceiling: (n, c, ceiling) => `Even with perfect specialists ${n} stages cap the chain at c^${n - 1} = ${ceiling}, because the handoffs alone must all work.`,
    needTitle: (single) => `How good must each specialist be to match one agent that succeeds ${single} of the time?`,
    needHead: ['Stages', 'c = 1.00', 'c = 0.98', 'c = 0.95', 'c = 0.90'],
    impossible: 'impossible',
    needNote: 'impossible means that even perfect specialists (p = 1) cannot reach the single agent\'s rate, because the handoffs alone cost too much. A decomposition into many stages has to buy a very large gain per stage, and handoff quality matters as much as stage quality.',
    checkTitle: (n, c) => `What a check and one retry buy: ${n} stages, c = ${c}`,
    checkHead: ['Check catches a failed stage', 'Stage success', 'Whole chain'],
    checkRow: (v) => (v === 0 ? 'never (v = 0.0)' : `${v.toFixed(1)} of the time`),
    checkNote: 'The check is assumed to be independent of the error it checks. The lesson cites a study that found many real verifiers do shallow checks, so a high v has to be earned by a check that runs the work, not assumed.'
  },
  fanout: {
    toy: 'Program 1 of lesson 02. Each worker is a sleep standing in for a model call: 15 workers of about 50 ms and one straggler of 400 ms (worker 5), run with at most the chosen number in flight. The times in the first tables are computed from the lesson\'s own latencies and a first-free-slot queue, so they carry no timer slack. The lesson\'s measured times, taken on one Windows machine with a timer of about 15 ms, are the recorded run in the last table; they are not re-run.',
    limitLabel: 'Workers in flight at once (the limit)',
    quorumLabel: 'Results to wait for (16 is all)',
    presetsLabel: 'The lesson\'s settings',
    presets: { all: 'Wait for all 16', quorum: 'Quorum: 14 of 16' },
    caption: (limit, waves, q, wall) => `${limit} in flight, ${waves} wave${waves === 1 ? '' : 's'}, waiting for ${q === 16 ? 'all 16' : `${q} of 16`}: the fan-out ends at ${wall} ms.`,
    straggler: (ms, start) => `The slowest worker ends it: worker 5 takes ${ms} ms${start > 0.5 ? ` and waited ${start} ms for a slot` : ''}, so more slots cannot make the wall time shorter than ${ms} ms.`,
    missing: (n) => `${n} result${n === 1 ? ' is' : 's are'} missing from the answer, and the report has to say so.`,
    chartTitle: 'Who ran in which slot, over time',
    chartNote: 'Each bar is one worker, labelled with its number. A hatched bar was cut off when the quorum was reached; a worker that never started has no bar. The wall time is the vertical line.',
    wallLabel: (ms) => `ends ${ms} ms`,
    lane: (s) => `slot ${s}`,
    ruler: (ms) => `${ms} ms`,
    factsTitle: 'The numbers at this setting',
    waves: (limit, waves) => `ceil(16 / ${limit}) = ${waves} wave${waves === 1 ? '' : 's'}`,
    oneAgent: (sum) => `${sum} ms: one agent doing the parts in turn (the sum of all 16 latencies, as the lesson prints it)`,
    speedup: (x) => `, a wait ${x} times shorter than one agent doing the parts in turn`,
    listTitle: 'Every worker',
    listHead: ['Worker', 'Latency', 'Slot', 'Starts', 'Ends', 'Result'],
    status: { done: 'finished', cut: 'cut off', never: 'never started' },
    ms: (v) => `${v} ms`,
    recTitle: 'The lesson\'s five settings: computed here, against the recorded run',
    recHead: ['In flight', 'Waves', 'All: computed', 'All: recorded', 'Quorum 14: computed', 'Quorum 14: recorded'],
    recNote: 'The recorded run is slower than the computed schedule by timer slack and scheduling. Read the shape: the wait for all flattens at the straggler\'s 400 ms plus the time it waited to start, and the quorum column falls once the straggler is cut off. With 4 in flight the quorum column is 373 ms recorded, not 81: the straggler had already taken a slot before the others needed it.'
  },
  pingpong: {
    label: 'A supervisor loop, one node run at a time',
    unit: 'Node run',
    toy: 'Program 3 of lesson 03, step by step, with the lesson\'s scripted workers: billing always answers "needs compliance sign-off" and compliance always answers "needs billing figures first". Nothing here is a model. The lesson ran it on real LangGraph; the steps and the counts below are the ones it printed.',
    modeLabel: 'Which supervisor',
    modes: { naive: 'Naive: route to whoever the last answer mentions', guarded: 'Guarded: escalate the second time the same pair appears' },
    head: ['Run', 'Node', 'What happened'],
    notYet: 'not run yet',
    answered: (name, answer) => `${name} answered "${answer}"`,
    start: (mode, limit) => (mode === 'naive'
      ? `Nothing has run. The recursion limit is ${limit}, the lesson sets it so that the demonstration is short. Step through the node runs.`
      : 'Nothing has run. This supervisor keeps a count of each (who is next, what was just said) pair. Step through the node runs.'),
    step: (s) => `Node run ${s.n}: ${s.line}.`,
    limitEnd: (limit, counts, def, ratio) => ` GraphRecursionError: the recursion limit of ${limit} was reached without hitting a stop condition. ${counts.supervisor} supervisor decisions, ${counts.billing} billing and ${counts.compliance} compliance runs, and nothing made progress. In a real system each is a model call. The default limit of the installed langgraph is ${def}, about ${ratio} times this run, and a limit is all that stops it.`,
    escalateEnd: (n) => ` The run ended in ${n} node runs: each worker was allowed to run once more than needed to see the cycle, and then it escalated with the full trace. The guard is a few lines and deterministic; the recursion limit is the emergency brake and fires only after the whole budget is spent.`,
    countsTitle: 'Counts so far',
    countsHead: ['Supervisor decisions', 'Billing runs', 'Compliance runs'],
    seenTitle: 'The guard\'s memory: how often each pair has appeared',
    seenHead: ['Who is next, and what was just said', 'Times seen'],
    seenEmpty: 'Nothing seen yet.',
    seenNote: 'The program stores a short hash of the pair. Asking billing twice is fine when the input changed; the pair is what makes "changed" precise. The action on a trip is a choice: escalate to a human, return a partial result with the open question stated, or switch to a different worker.',
    tripped: 'second time: escalate',
    naiveNote: 'Nothing in this loop is wrong by itself: each worker is right that it needs the other. What is missing is a progress check.'
  }
};
