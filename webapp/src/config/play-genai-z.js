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
  }
};
