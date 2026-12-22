export const TRIE = {
  unit: 'Step',
  root: 'root',
  words: {
    title: 'Check a dictionary word',
    choose: 'Look up',
    queries: ['ca', 'car', 'cart', 'cap', 'cat'],
    legend: ({ count, terminal }) => `Completions ${count} · ${terminal ? 'Complete word' : count ? 'Prefix only' : 'No match'}`,
    caption({ prefix, terminal, count }, query) {
      if (!prefix) return `Look for “${query}”. A double outline marks a complete word.`;
      if (!count) return `No edge for “${prefix.at(-1)}” after “${prefix.slice(0, -1)}”. Stop here.`;
      if (prefix === query) return terminal
        ? `“${query}” ends here. A longer word can still share this path.`
        : `“${query}” has a path but no ending mark. Only longer words match.`;
      return `Read “${prefix.at(-1)}”. The prefix “${prefix}” still has ${count} possible completions.`;
    }
  },
  bits: {
    title: 'Choose the best XOR partner',
    choose: 'Query value',
    queries: [5, 3, 12, 0, 15],
    legend: ({ prefix, score }) => `Partner ${prefix.length === 4 ? parseInt(prefix, 2) : prefix.padEnd(4, '·')} · XOR so far ${score}`,
    caption({ prefix, digit, found }, query) {
      if (!prefix) return `Compare ${query} (${query.toString(2).padStart(4, '0')}) with 3, 10 and 12. Start at the highest bit.`;
      return found
        ? `Query bit ${digit}. Take ${prefix.at(-1)} and add ${1 << (4 - prefix.length)} to the score.`
        : `Query bit ${digit}. No opposite edge here. Match ${digit} and add zero.`;
    }
  }
};

