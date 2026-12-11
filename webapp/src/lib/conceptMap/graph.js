// The logic of the concept map (content/concept-map.json): which concepts a concept is joined to and how, and the order to learn it in. Pure, so the build (which
// draws the page, scripts/lib/conceptMapPage.mjs) and the page's own script (src/tools/conceptMap.js) agree, and a test can hold it to the data.
//
// An edge reads "<from> <kind> <to>": "saga needs idempotency", "kafka builds on pub/sub". Four kinds: `builds-on` (the other is learnt first), `needs` (not safe or
// correct without the other), `works-with` (commonly used together, either way round) and `helps` (answers a weakness of the other).

/** The sections a concept's connections are shown in, in this order: the kind, which way round it is, and the words. */
export const SECTIONS = [
  { key: 'builds-on:out', title: 'Builds on' },
  { key: 'needs:out', title: 'Needs' },
  { key: 'works-with', title: 'Works with' },
  { key: 'helps:out', title: 'Helps with' },
  { key: 'builds-on:in', title: 'Learn next' },
  { key: 'needs:in', title: 'Needed by' },
  { key: 'helps:in', title: 'Helped by' }
];

/**
 * Every connection of a concept, grouped into SECTIONS: `{ title, items: [{ id, why }] }` for each section that has any.
 * @param {{ edges: Array<{ from: string, kind: string, to: string, why: string }> }} map
 * @param {string} id
 */
export function connectionsOf(map, id) {
  /** @type {Record<string, Array<{ id: string, why: string }>>} */
  const found = {};
  const add = (key, other, why) => { (found[key] ||= []).push({ id: other, why }); };
  for (const e of map.edges) {
    if (e.kind === 'works-with') {
      if (e.from === id) add('works-with', e.to, e.why);
      else if (e.to === id) add('works-with', e.from, e.why);
    } else if (e.from === id) add(`${e.kind}:out`, e.to, e.why);
    else if (e.to === id) add(`${e.kind}:in`, e.from, e.why);
  }
  return SECTIONS.filter((s) => found[s.key]).map((s) => ({ title: s.title, items: found[s.key] }));
}

/** How many connections a concept has. */
export const degreeOf = (map, id) => map.edges.filter((e) => e.from === id || e.to === id).length;

/**
 * What to learn before a concept, in the order to learn it: everything it builds on, and what that builds on in turn, the most basic first (ties in the order of the
 * file). The concept itself is not in the list.
 * @param {{ nodes: Array<{ id: string }>, edges: Array<{ from: string, kind: string, to: string }> }} map
 * @param {string} id
 * @returns {string[]}
 */
export function learnFirst(map, id) {
  const before = new Map();
  for (const e of map.edges) if (e.kind === 'builds-on') before.set(e.from, [...(before.get(e.from) || []), e.to]);
  // depth-first, a concept listed after everything it builds on; `walking` stops a cycle (the check refuses one, so this is only a guard)
  const order = [];
  const done = new Set();
  const walking = new Set();
  const visit = (node) => {
    if (done.has(node) || walking.has(node)) return;
    walking.add(node);
    for (const prior of before.get(node) || []) visit(prior);
    walking.delete(node);
    done.add(node);
    if (node !== id) order.push(node);
  };
  visit(id);
  return order;
}

/**
 * Problems with the map, one sentence each: a repeated or unknown concept, an edge to nowhere or to itself, a repeated edge, a concept joined to nothing, a cycle of `builds-on` (which
 * would leave no order to learn in), or a lesson that is missing.
 * @param {any} map
 * @param {(lesson: string) => boolean} lessonIsWritten  whether a lesson path ("backend/04-.../03-...") is a written module
 * @returns {string[]}
 */
export function conceptMapProblems(map, lessonIsWritten) {
  const problems = [];
  const groups = new Set(map.groups.map((g) => g.id));
  const kinds = new Set(Object.keys(map.kinds));
  const ids = new Set();
  for (const n of map.nodes) {
    if (ids.has(n.id)) problems.push(`the concept "${n.id}" is listed twice`);
    ids.add(n.id);
    if (!groups.has(n.group)) problems.push(`"${n.id}" is in the group "${n.group}", which does not exist`);
    if (!n.label || n.label.length > 24) problems.push(`"${n.id}": the label must be 1 to 24 characters, to fit its box on the map`);
    if (!n.summary || n.summary.length > 140) problems.push(`"${n.id}": the summary must be 1 to 140 characters`);
    if (!lessonIsWritten(n.lesson)) problems.push(`"${n.id}": the lesson ${n.lesson} is not a written lesson`);
  }
  const seen = new Set();
  for (const e of map.edges) {
    const pair = `${e.from} ${e.kind} ${e.to}`;
    if (!ids.has(e.from) || !ids.has(e.to)) problems.push(`the connection "${pair}" names a concept that is not on the map`);
    else if (e.from === e.to) problems.push(`"${e.from}" is joined to itself`);
    if (!kinds.has(e.kind)) problems.push(`the connection "${pair}" has an unknown kind`);
    if (seen.has(pair) || seen.has(`${e.to} ${e.kind} ${e.from}`)) problems.push(`the connection "${pair}" is written twice`);
    seen.add(pair);
    if (!e.why || !/[.]$/.test(e.why) || e.why.length > 130) problems.push(`"${pair}": the reason must be a sentence of up to 130 characters`);
  }
  for (const n of map.nodes) if (!map.edges.some((e) => e.from === n.id || e.to === n.id)) problems.push(`"${n.id}" is joined to no other concept`);
  for (const n of map.nodes) if (learnFirst(map, n.id).includes(n.id)) problems.push(`"${n.id}" builds on itself through a cycle`);
  // learnFirst never lists the concept itself, so a cycle shows as a concept that is its own prerequisite one step removed
  const cycle = (/** @type {string} */ start) => {
    const next = (/** @type {string} */ node) => map.edges.filter((e) => e.kind === 'builds-on' && e.from === node).map((e) => e.to);
    const stack = [...next(start)];
    const visited = new Set();
    while (stack.length) {
      const node = stack.pop();
      if (node === start) return true;
      if (visited.has(node)) continue;
      visited.add(node);
      stack.push(...next(node));
    }
    return false;
  };
  for (const n of map.nodes) if (cycle(n.id)) problems.push(`"${n.id}" builds on itself through a cycle`);
  return [...new Set(problems)];
}
