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
