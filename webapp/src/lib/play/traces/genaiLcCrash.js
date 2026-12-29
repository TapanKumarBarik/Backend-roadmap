// Lesson 11 of the LangChain and LangGraph track: the arithmetic of "a crash in step k of an n-step job", for a chain that is run again and a graph that is resumed from a checkpoint.
// The lesson's Lab step 1 (five steps, the service fails once at step k) and Program 2 (research, draft, publish: publish fails once) are the two cases it prints.
// Nothing here calls anything: it counts calls, as the lesson's programs did with a list.

/** Lab step 1: five paid steps. */
export const LAB_STEPS = 5;
/** Program 2: three steps, the last one fails once. research and draft stand for paid model calls, publish does not. */
export const PROGRAM2 = ['research', 'draft', 'publish'];

/** The names of an n-step job: Program 2's own names for three steps, s1 ... sn otherwise (the lab's names are s1 to s5). */
export const stepNames = (n, program2 = false) => (program2 && n === PROGRAM2.length ? [...PROGRAM2] : Array.from({ length: n }, (_, i) => `s${i + 1}`));

/**
 * One crash. The service fails once at step k (1-based): the call is made, it raises, and the second try works.
 * - chain: the whole chain is invoked again from step 1, so it makes steps 1..k, then steps 1..n.
 * - graph: the checkpoint holds every step that finished, and `invoke(None, config)` runs from the failing step: it makes steps 1..k, then steps k..n.
 * `again` marks the calls of the second run that the first run had already made.
 */
export function crash(n, k, names = stepNames(n)) {
  const first = names.slice(0, k);
  const chainSecond = names.map((name, i) => ({ name, again: i < k }));
  const graphSecond = names.slice(k - 1).map((name, i) => ({ name, again: i === 0 }));
  const chainCalls = first.length + chainSecond.length;
  const graphCalls = first.length + graphSecond.length;
  return {
    n, k, names,
    first: first.map((name, i) => ({ name, fails: i === k - 1 })),
    chain: { second: chainSecond, calls: chainCalls, finishedAgain: k - 1 },
    graph: { second: graphSecond, calls: graphCalls, finishedAgain: 0 },
    clean: n
  };
}

/** The lab's table: one row per crash position. */
export const table = (n = LAB_STEPS) => Array.from({ length: n }, (_, i) => crash(n, i + 1)).map((c) => ({ k: c.k, chain: c.chain.calls, graph: c.graph.calls }));

/** The call lists of Program 2, in the order the lesson printed them. */
export function program2Calls() {
  const c = crash(PROGRAM2.length, PROGRAM2.length, PROGRAM2);
  return {
    chain: [...c.first.map((x) => x.name), ...c.chain.second.map((x) => x.name)],
    graph: [...c.first.map((x) => x.name), ...c.graph.second.map((x) => x.name)],
    chainRepeatedPaid: c.chain.finishedAgain,
    graphRepeatedPaid: c.graph.finishedAgain
  };
}
