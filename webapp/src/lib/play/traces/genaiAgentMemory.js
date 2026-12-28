// Lesson 11 (agents): Program 1's long-term memory store and its three-term retrieval score. The eleven memories, their importance and ages are the lesson's (made up, set by hand).
// The cosines are a RECORDED RUN of the lesson's Program 1 (all-MiniLM-L6-v2 embeddings, normalised, inner product), printed here to six decimals: a piece does not run the embedding model.
// Everything after that is the lesson's search(): relevance is the cosine min-max scaled over the candidates, recency is decay to the power of the age in hours, importance is the 1-10 value over 10.

/** text, user, importance (1-10), age in hours */
export const MEMORIES = [
  { text: 'Maya is allergic to peanuts and carries an epinephrine pen.', user: 'maya', importance: 10, age: 300 },
  { text: 'Maya prefers window seats on flights.', user: 'maya', importance: 4, age: 500 },
  { text: 'Maya lives in Pune and works as a data engineer.', user: 'maya', importance: 7, age: 800 },
  { text: 'Maya\'s dog is called Biscuit and is a beagle.', user: 'maya', importance: 5, age: 200 },
  { text: 'Maya was vegetarian last year.', user: 'maya', importance: 5, age: 4000 },
  { text: 'Maya now eats fish but no other meat.', user: 'maya', importance: 6, age: 24 },
  { text: 'Maya asked about the weather in Goa on Tuesday.', user: 'maya', importance: 1, age: 30 },
  { text: 'Maya booked a table for four at an Italian place.', user: 'maya', importance: 2, age: 60 },
  { text: 'Liam is allergic to shellfish.', user: 'liam', importance: 10, age: 100 },
  { text: 'Liam lives in Lisbon and plays the cello.', user: 'liam', importance: 6, age: 700 },
  { text: 'Liam\'s dog is called Max and is a poodle.', user: 'liam', importance: 5, age: 300 }
];

/** The three questions of the lesson, the cosine of each to the eleven memories (recorded run), and the memory that answers it. */
export const QUESTIONS = [
  { id: 'avoid', text: 'What should I avoid cooking for Maya?', needed: 0, cos: [0.413506, 0.474497, 0.393824, 0.31612, 0.595967, 0.539802, 0.494652, 0.416434, 0.100653, 0.008394, -0.054373] },
  { id: 'meat', text: 'Does Maya eat meat?', needed: 5, cos: [0.531049, 0.430197, 0.429822, 0.458324, 0.787014, 0.814401, 0.413907, 0.434802, 0.219146, 0.121356, 0.081035] },
  { id: 'dog', text: 'What is the name of my dog?', needed: 3, cos: [0.182269, -0.021348, 0.027574, 0.51835, 0.071737, 0.08648, -0.009948, -0.010092, 0.209843, 0.197025, 0.531809] }
];
export const DEFAULTS = { weights: [1, 1, 1], decay: 0.995, onlyUser: true };

/**
 * The lesson's MemoryStore.search over every candidate (the store is small). `importance` maps a memory index to an importance that replaces the lesson's (the lab's predict check does this).
 * Returns the ranked rows: { index, memory, cos, rel, rec, imp, score }.
 */
export function search(questionId, { weights = DEFAULTS.weights, decay = DEFAULTS.decay, onlyUser = DEFAULTS.onlyUser, user = 'maya', importance = {} } = {}) {
  const q = QUESTIONS.find((x) => x.id === questionId);
  const cand = MEMORIES.map((memory, index) => ({ memory, index, cos: q.cos[index] })).filter((c) => !onlyUser || c.memory.user === user).sort((a, b) => b.cos - a.cos); // the index returns them best cosine first
  const lo = Math.min(...cand.map((c) => c.cos));
  const hi = Math.max(...cand.map((c) => c.cos));
  return cand.map((c) => {
    const rel = hi > lo ? (c.cos - lo) / (hi - lo) : 1;
    const rec = decay ** c.memory.age;
    const imp = (importance[c.index] ?? c.memory.importance) / 10;
    return { ...c, rel, rec, imp, score: weights[0] * rel + weights[1] * rec + weights[2] * imp };
  }).sort((a, b) => b.score - a.score);
}

/** The 1-based rank of the memory that answers the question, and how many candidates there were. */
export function neededRank(questionId, options) {
  const ranked = search(questionId, options);
  const needed = QUESTIONS.find((x) => x.id === questionId).needed;
  const at = ranked.findIndex((r) => r.index === needed);
  return { rank: at + 1, of: ranked.length };
}
