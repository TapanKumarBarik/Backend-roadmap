// What only the screen of one coding problem says (components/practice/CodeProblemView.jsx).
// Its own module, not part of config/code.js: that one shares a chunk with the Practice hub, which would then carry these words too.
export const CODE_PAGE = {
  kicker: (topic) => `Coding problem · ${topic}`,
  languages: { python: 'Python', sql: 'SQL', cypher: 'Cypher' },
  files: { python: 'solution.py', sql: 'query.sql', cypher: 'query.cypher' },
  workspace: 'Your solution',
  learnFirst: 'Learn it first',
  readLesson: 'Read the lesson',
  related: 'Related problems',
  relatedLead: (picked, more, topic) => (picked
    ? `Picked because they build on the same idea${more ? `, then more from ${topic}` : ''}.`
    : `More from ${topic}, the ones you have not solved first.`),
  topicProgress: (solved, total) => `${solved} of ${total} solved`
};

// Each topic's family, which gives the page and each related card its colour (styles/code.css, [data-family]). Five, so the colours stay apart
// for every reader; the topic's name is always written beside its colour, so the colour is never the only way to tell. A topic not listed here is
// drawn in ink (codePage.test.js fails on one, so a new topic gets a family when it is added).
const FAMILIES = {
  algorithms: ['arrays-and-hashing', 'two-pointers-and-sliding-window', 'stacks-heaps-and-intervals', 'linked-lists-and-trees', 'binary-search-and-sorting',
    'graphs-and-backtracking', 'dynamic-programming', 'strings-and-parsing', 'math-and-bits'],
  design: ['python-fundamentals', 'oop-and-classes', 'oop-uml-and-relationships', 'lld-oop-warmups', 'lld-patterns-in-use', 'lld-machine-coding',
    'lld-concurrency-design', 'lld-change-requests', 'lld-testable-design'],
  backend: ['backend-coding', 'caching-and-limits', 'apis-and-data', 'distributed-systems', 'data-processing', 'databases-and-indexing',
    'concurrency-and-locking', 'fault-tolerance', 'security', 'debugging'],
  data: ['sql-querying', 'sql-joins-aggregates', 'sql-subqueries-windows', 'sql-genai-ml-data', 'cypher-querying'],
  ml: ['ml', 'ml-from-scratch', 'llm-and-genai']
};
const FAMILY_OF = Object.fromEntries(Object.entries(FAMILIES).flatMap(([family, topics]) => topics.map((topic) => [topic, family])));
/** @param {string} topic @returns {string | undefined} */
export const familyOf = (topic) => FAMILY_OF[topic];
