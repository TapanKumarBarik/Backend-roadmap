// Worked examples from the missing-card lesson. The vocabulary starts with six letters.
const cards = [['bank', 4], ['banks', 2], ['band', 3]];
const fmt = n => Number(n.toFixed(4));
const vec = values => '[' + values.map(fmt).join(', ') + ']';

export function merge(parts, [left, right]) {
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    if (parts[i] === left && parts[i + 1] === right) {
      out.push(left + right);
      i++;
    } else out.push(parts[i]);
  }
  return out;
}

export function train(rounds) {
  const rows = cards.map(([word]) => Array.from(String(word)));
  const rules = [];
  for (let step = 0; ; step++) {
    const votes = new Map();
    rows.forEach((parts, index) => {
      for (let i = 1; i < parts.length; i++) {
        const key = parts[i - 1] + ' ' + parts[i];
        votes.set(key, (votes.get(key) || 0) + Number(cards[index][1]));
      }
    });
    // Stable sort gives the first encountered pair priority on a tie.
    const pairs = [...votes.entries()].sort((a, b) => b[1] - a[1]);
    if (step >= rounds || !pairs.length) return { rows, rules, pairs };
    const rule = pairs[0][0].split(' ');
    rules.push(rule);
    rows.forEach((parts, i) => { rows[i] = merge(parts, rule); });
  }
}

const learned = train(4).rules;
const vocab = [...'bankds', ...learned.map(pair => pair.join(''))];

export function encode(word, rounds = 4) {
  if (!word || /[^bankds]/.test(word)) return null;
  const pieces = learned.slice(0, rounds).reduce(merge, [...word]);
  const ids = pieces.map(piece => vocab.indexOf(piece));
  return { pieces, ids, decoded: ids.map(id => vocab[id]).join('') };
}

export function compare(query, report, cosine) {
  const dot = query[0] * report[0] + query[1] * report[1];
  const norms = Math.hypot(...query) * Math.hypot(...report);
  return cosine ? norms ? dot / norms : null : dot;
}

export function windows(overlap) {
  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= 6) throw new RangeError('Overlap must be 0–5');
  const ranges = [];
  let count = 0;
  for (let start = 1; ; start += 6 - overlap) {
    const end = Math.min(12, start + 5);
    ranges.push(start + '–' + end);
    count += end - start + 1;
    if (end === 12) return { ranges, count };
  }
}

export const experiments = [
  {
    name: 'Train BPE', start: 311, title: 'Which pair wins the next merge?',
    task: 'Four bank cards, two banks cards and three band cards. Count every adjacent pair inside each word. Ties go to the first pair encountered.',
    controls: [['Merges completed', 0, 0, 4]],
    run(round) {
      const { rows, pairs } = train(round);
      return { lines: rows.map((tokens, i) => cards[i][1] + ' × ' + tokens.join(' · ')),
        answer: round === 4 ? 'Four rules learned' : 'Next pair · ' + pairs[0][0].replace(' ', ' + '),
        note: 'Votes · ' + pairs.map(([key, count]) => key.replace(' ', '+') + ' × ' + count).join(' / ') };
    }
  },
  {
    name: 'Encode', start: 421, title: 'Can it spell a word it never saw?',
    task: 'Try banks, bands, banana and duck. Move the slider to replay the learned merges. The six letters are b, a, n, k, d and s.',
    controls: [['Input word', 'bands', 'text'], ['Rules applied', 4, 0, 4]],
    run(word, n) {
      const result = encode(word, n);
      if (!result) return { answer: 'Outside this vocabulary', note: 'Enter a nonempty word using the six letters. This toy encoder has no byte fallback.' };
      const { pieces, ids, decoded } = result;
      return { rows: [[pieces, pieces.length]], answer: 'IDs ' + vec(ids), note: 'Decoded · ' + decoded };
    }
  },
  {
    name: 'Priority', start: 518, title: 'Who gets the middle letter?',
    task: 'Both rules need b. Reverse their order without changing the input abc.',
    controls: [['Join b and c first', true]],
    run(right) {
      const rules = [['a', 'b'], ['b', 'c']];
      if (right) rules.reverse();
      const out = rules.reduce(merge, ['a', 'b', 'c']);
      return { rows: [[['a', 'b', 'c'], 3]], answer: out.join(' · '), note: 'The first merge consumes b. The second pair can no longer match.' };
    }
  },
  {
    name: 'Three methods', start: 625, title: 'How many ways can bands split?',
    task: 'The BPE and WordPiece examples have fixed rules. Change the Unigram probability of ds. Compare two complete paths.',
    controls: [['P(ds)', .1, .005, .2, .005]],
    run(ds) {
      const b = .2 * ds;
      return { lines: ['BPE · band + s', 'WordPiece · band + ##s', 'Unigram A · 0.10 × 0.05 = 0.005', 'Unigram B · 0.20 × ' + ds + ' = ' + fmt(b)],
        answer: Math.abs(b - .005) < 1e-12 ? 'Unigram tie' : b > .005 ? 'Unigram · ban + ds' : 'Unigram · band + s',
        note: 'Only these two candidate paths are scored. The longest first piece can lose.' };
    }
  },
  {
    name: 'Unicode', start: 100, title: 'Two spellings of café',
    task: 'Separate the acute accent, then turn on NFC normalization. Compare the code points and UTF-8 bytes.',
    controls: [['Separate the accent', true], ['Apply NFC', false]],
    run(split, nfc) {
      const raw = split ? 'cafe\u0301' : 'café';
      const s = nfc ? raw.normalize('NFC') : raw;
      const bytes = [...new TextEncoder().encode(s)];
      return { lines: [[...s].map(c => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join(' · '),
        'UTF-8 · ' + bytes.map(b => b.toString(16).toUpperCase()).join(' ')],
        answer: s + ' · ' + bytes.length + ' bytes', note: [...s].length + ' code points. Both spellings have four grapheme clusters.' };
    }
  },
  {
    name: 'Budget', start: 846, title: 'Will the passage fit?',
    task: 'You have 16 positions. Four control markers and two user tokens are already committed. Set aside room for the answer.',
    controls: [['Passage tokens', 5, 0, 10], ['Reply reserve', 6, 1, 10]],
    run(passage, reply) {
      const n = 6 + passage + reply;
      return { rows: [[Array.from({ length: n }, (_, i) => i + 1), 16]], answer: n > 16 ? 'Over by ' + (n - 16) : (16 - n) + ' left',
        note: '6 + ' + passage + ' + ' + reply + ' = ' + n + ' positions.' };
    }
  },
  {
    name: 'Lookup', start: 960, title: 'What does ID eight retrieve?',
    task: 'Swap the tokenizer IDs for bank and band. Then swap the embedding rows. When is the original vector restored?',
    controls: [['Swap tokenizer IDs', false], ['Swap embedding rows', false]],
    run(ids, table) {
      const aligned = ids === table;
      return { lines: ['Row ' + (table ? 9 : 8) + ' · bank · [2, 1, 0]', 'Row ' + (table ? 8 : 9) + ' · band · [0, 1, 2]'],
        answer: 'bank → ' + (ids ? 9 : 8) + ' → ' + (aligned ? '[2, 1, 0]' : '[0, 1, 2]'),
        note: aligned ? 'The input lookup agrees.' : 'Mismatch. Bank received the starting row for band.' };
    }
  },
  {
    name: 'Learning', start: 1194, title: 'Move one embedding coordinate',
    task: 'Begin at 2.00. Try both signs of the gradient for one plain gradient descent update.',
    controls: [['Learning rate', .1, 0, 1, .01], ['Gradient', .3, -1, 1, .05]],
    run(rate, grad) {
      const change = rate * grad;
      return { lines: ['2 − ' + rate + ' × (' + grad + ')'], answer: 'New coordinate · ' + fmt(2 - change),
        note: change === 0 ? 'No change this time.' : (change > 0 ? 'Fall by ' : 'Rise by ') + fmt(Math.abs(change)) + '. Large steps can overshoot.' };
    }
  },
  {
    name: 'Word order', start: 1423, title: 'Who bit whom?',
    task: 'Dog = [2, 0], bites = [0, 1], man = [1, 2]. Add [1, 0], [0, 1], [0, 2] by position. Then double the first weight.',
    controls: [['Add position vectors', false], ['Double first weight', false]],
    run(pos, twice) {
      const rows = [[2, 0], [0, 1], [1, 2]];
      const offsets = [[1, 0], [0, 1], [0, 2]];
      const mean = order => vec([0, 1].map(d => order.reduce((sum, token, i) => sum +
        (twice && i === 0 ? 2 : 1) * (rows[token][d] + (pos ? offsets[i][d] : 0)), 0) / (twice ? 4 : 3)));
      return { lines: ['dog bites man → ' + mean([0, 1, 2]), 'man bites dog → ' + mean([2, 1, 0])],
        answer: twice ? 'Different vectors' : 'Identical vectors',
        note: twice ? 'The first position now counts twice.' : 'A plain mean loses the ordering even after adding the same set of position vectors.' };
    }
  },
  {
    name: 'Context', start: 1540, title: 'Can bank see the ducks?',
    task: 'Highlighted words are visible to the selected position. Move the clue or let each token read in both directions.',
    controls: [['Read from', 'bank', ['bank', 'question']], ['Move ducks first', false], ['Bidirectional attention', false]],
    run(focus, early, full) {
      const tokens = early ? ['ducks', 'card', 'bank', 'question'] : ['card', 'bank', 'ducks', 'question'];
      const n = full ? tokens.length : tokens.indexOf(focus) + 1;
      return { rows: [[tokens, n]], answer: tokens.indexOf('ducks') < n ? 'Clue available' : 'Clue blocked',
        note: 'Reading from ' + focus + '. Visibility alone cannot guarantee how the clue is used.' };
    }
  },
  {
    name: 'Pooling', start: 1656, title: 'Does extra padding move the report?',
    task: 'Average two real rows and compare with a batch that adds padding. The deliberately large padding values expose a missing mask.',
    controls: [['Padding rows', 1, 0, 5], ['Respect the mask', true]],
    run(pads, masked) {
      const n = masked ? 0 : pads;
      return { rows: [[['[2, 1]', '[4, 3]', ...Array(pads).fill('[9, 9]')], 2 + n]],
        answer: 'Mean · ' + vec([(6 + 9 * n) / (2 + n), (4 + 9 * n) / (2 + n)]), note: 'Divide by ' + (2 + n) + ' included rows.' };
    }
  },
  {
    name: 'Vectors', start: 1779, title: 'Which bank wins?',
    task: 'The query is [3, 4]. The river is [4, 3]. Stretch the cash desk vector, then switch to cosine. The plot shows the original coordinates.',
    controls: [['Cash desk x', 10, 0, 10, .5], ['Use cosine', false]],
    run(x, cosine) {
      const q = [3, 4], river = [4, 3], cash = [x, 0];
      const r = compare(q, river, cosine), c = compare(q, cash, cosine);
      return { vectors: [q, river, cash], lines: ['River ' + fmt(r) + ' · Cash ' + (c == null ? 'undefined' : fmt(c))],
        answer: c == null ? 'Cosine undefined' : c === r ? 'Tie' : c > r ? 'Cash desk wins' : 'River wins',
        note: c == null ? 'A zero vector has no direction.' : cosine ? 'A positive stretch preserves direction.' : 'The cash score grows with length.' };
    }
  },
  {
    name: 'Windows', start: 1898, title: 'How much work does overlap add?',
    task: 'Cover positions 1 through 12 with windows of at most six. Stop as soon as the last position is covered.',
    controls: [['Overlap', 2, 0, 5]],
    run(overlap) {
      const { ranges, count } = windows(overlap);
      return { rows: [[ranges, ranges.length]], answer: count + ' positions processed',
        note: 'Advance ' + (6 - overlap) + ' each time. ' + (count - 12) + ' repeated positions.' };
    }
  },
  {
    name: 'Migration', start: 2014, title: 'Do the two maps agree?',
    task: 'The new model rotates all arrows by 90°. Change the query and stored reports separately. Compare their cosine scores.',
    controls: [['Rotate query', true], ['Rotate reports', false]],
    run(newQuery, newReports) {
      const q = newQuery ? [0, 1] : [1, 0];
      const river = newReports ? [0, 1] : [1, 0];
      const branch = newReports ? [-1, 0] : [0, 1];
      const a = compare(q, river, true), b = compare(q, branch, true);
      return { vectors: [q, river, branch], lines: ['River ' + a + ' · Branch ' + b],
        answer: a > b ? 'River wins' : 'Branch wins',
        note: newQuery === newReports ? 'Both sides use the same space.' : 'Mixed spaces. The ranking is unreliable even if the winner looks right.' };
    }
  }
];
