// Lesson 12 of the LangChain and LangGraph track: what a reducer does to the writes of a node. Two small computations the lesson printed:
//  1. a chain of t nodes that each add one line to a list key, returning only the new line or the whole state with the line appended (Program 2 part 2 and Lab step 1);
//  2. two parallel nodes that write 3 and 5 to one integer key, under five reducers (the "change one thing and predict" of the lab).
// The lists are counted, not built (a list of a million entries is only a number here).

/** The lesson's three list reducers for part 1. `cap` is how many entries the reducer keeps (null: all of them, operator.add). */
export const LIST_REDUCERS = [
  { id: 'add', cap: null },
  { id: 'last20', cap: 20 },
  { id: 'last5', cap: 5 }
];

/**
 * The length of the list key after t hops. A node that returns only its line writes a list of one entry. A node that returns the whole state writes the old entries and the new line,
 * and the reducer appends that to the old entries (old + (old + 1)). A reducer with a cap keeps only the last `cap` of the result.
 */
export function listLength(hops, whole, cap = null) {
  let n = 0;
  for (let i = 0; i < hops; i += 1) {
    const written = whole ? n + 1 : 1;
    n += written;
    if (cap != null && n > cap) n = cap;
  }
  return n;
}

/** The rows of Program 2's table (1 to 10 hops) and of Lab step 1 (4 to 20 hops). */
export const PROGRAM2_HOPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export const LAB_HOPS = [4, 8, 12, 16, 20];

/** One row: both lengths for the reducer `cap`. */
export const row = (hops, cap = null) => ({ hops, partial: listLength(hops, false, cap), whole: listLength(hops, true, cap) });

/** 2^t - 1, the length of the whole-state list under operator.add. */
export const doubling = (t) => 2 ** t - 1;

/**
 * Part 2: an integer key written by two parallel nodes, `a` then `b` (the merge order the previous lesson saw in 30 runs). The channel starts at 0 and the reducer is applied to that start as well as to
 * the two writes. The builtin max cannot be used directly: building the graph raises ValueError.
 */
export const WRITE_REDUCERS = [
  { id: 'add', fn: (old, x) => old + x },
  { id: 'builtinMax', fn: null, error: 'ValueError: no signature found for builtin <built-in function max>' },
  { id: 'lambdaMax', fn: (old, x) => Math.max(old, x) },
  { id: 'lambdaMin', fn: (old, x) => Math.min(old, x) },
  { id: 'lambdaNew', fn: (old, x) => x }
];

export function parallelWrites(a, b, id) {
  const r = WRITE_REDUCERS.find((x) => x.id === id);
  if (!r.fn) return { id, error: r.error, steps: [] };
  const afterA = r.fn(0, a);
  const afterB = r.fn(afterA, b);
  return { id, steps: [0, afterA, afterB], result: afterB };
}
