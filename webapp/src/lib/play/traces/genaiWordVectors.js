// Word vectors the way count-based methods make them, small enough to run in the page: a hand-written corpus, a table of which words stand near which, PPMI (positive
// pointwise mutual information), then the SVD of that table. No fitted weights are typed in: change a sentence and every number below changes. The corpus is a TOY: 66
// sentences written to contain the patterns the lesson talks about, so the analogies work better here than they would on a corpus nobody tuned.

export const CORPUS = [
  'the king ruled the kingdom from his throne',
  'the queen ruled the kingdom from her throne',
  'the king wore his crown and he ruled',
  'the queen wore her crown and she ruled',
  'the prince is the son of the king and he will wear the crown',
  'the princess is the daughter of the queen and she will wear the crown',
  'the king and the queen sat on the throne',
  'the prince and the princess lived in the palace',
  'the king gave the prince his crown',
  'the queen gave the princess her crown',
  'the throne stood in the palace of the king',
  'the crown sat on the throne in the palace',
  'the queen lived in the palace and she ruled with the king',
  'the prince waited for the throne and he waited for the crown',
  'the princess waited for the crown and she waited for the throne',
  'the man walked home and he opened his door',
  'the woman walked home and she opened her door',
  'the man worked in the town and he spoke to the boy',
  'the woman worked in the town and she spoke to the girl',
  'the boy is the son of the man and he plays outside',
  'the girl is the daughter of the woman and she plays outside',
  'the father is a man and he loves his son',
  'the mother is a woman and she loves her daughter',
  'the father walked with the boy and the mother walked with the girl',
  'the father worked in the town and the mother worked in the town',
  'the boy and the girl played in the garden',
  'the man and the woman spoke in the garden',
  'the father and the mother lived at home with the boy and the girl',
  'the boy loves his father and the girl loves her mother',
  'the man loves his dog and the woman loves her cat',
  'the boy walked the dog and the girl fed the cat',
  'the dog barked at the cat and the cat ran',
  'the dog chased the cat across the field',
  'the horse ran across the field and the cow ate grass',
  'the cow ate grass in the field and the horse ate grass',
  'the lion roared and the wolf howled',
  'the lion hunted in the grass and the wolf hunted in the forest',
  'the dog and the wolf have fur and a tail',
  'the cat and the lion have fur and a tail',
  'the horse and the cow live on the farm',
  'the dog and the cat live at home but the lion and the wolf live wild',
  'the farm has a horse and a cow and a dog',
  'the lion is a wild cat and the wolf is a wild dog',
  'paris is the capital of france',
  'rome is the capital of italy',
  'london is the capital of england',
  'paris is a city in france and rome is a city in italy',
  'london is a city in england and the river runs through the city',
  'the river runs through paris and the river runs through rome',
  'the king of france lived in paris',
  'the queen of england lived in london',
  'the king of italy lived in rome',
  'the man visited paris and the woman visited rome',
  'the father visited london and the mother visited paris',
  'the boy and the girl visited france and italy',
  'the girl visited england and the boy visited italy',
  'the city of paris has a palace and the city of london has a palace',
  'the palace in paris and the palace in rome are old',
  'france and italy and england are countries in europe',
  'paris and rome and london are cities in europe',
  'the capital of france is paris and the capital of italy is rome',
  'the capital of england is london and the king lived in london',
  'the queen of france lived in paris with the king',
  'the king of england and the queen of england lived in london',
  'the prince of england lived in london and the princess of england lived in london',
  'the prince of france lived in paris and the princess of italy lived in rome'
];

/** Words dropped before counting: they stand next to everything and say nothing about a word's meaning. */
export const STOP = ['the', 'a', 'of', 'in', 'to', 'and', 'is', 'at', 'on', 'with', 'for', 'from', 'has', 'have', 'but', 'will', 'are', 'across', 'through'];
/** How many words to each side of a word count as standing near it. */
export const WINDOW = 2;

/** The 24 words on the map, in four groups of six. */
export const GROUPS = [
  { id: 'royalty', words: ['king', 'queen', 'prince', 'princess', 'throne', 'crown'] },
  { id: 'people', words: ['man', 'woman', 'boy', 'girl', 'father', 'mother'] },
  { id: 'animals', words: ['dog', 'cat', 'horse', 'cow', 'lion', 'wolf'] },
  { id: 'places', words: ['paris', 'france', 'rome', 'italy', 'london', 'england'] }
];
export const MAP_WORDS = GROUPS.flatMap((g) => g.words);
export const groupOf = (word) => GROUPS.find((g) => g.words.includes(word))?.id;

/** The sentences with the stop words removed, as lists of words. */
export const sentences = () => CORPUS.map((line) => line.split(' ').filter((w) => !STOP.includes(w)));

/** The count table: counts[i][j] is how many times word j stands within WINDOW words of word i, over the whole corpus. Words are sorted, so the order is the same every run. */
export function countTable(window = WINDOW) {
  const lists = sentences();
  const vocab = [...new Set(lists.flat())].sort();
  const at = new Map(vocab.map((w, i) => [w, i]));
  const counts = vocab.map(() => new Array(vocab.length).fill(0));
  for (const list of lists) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = Math.max(0, i - window); j <= Math.min(list.length - 1, i + window); j += 1) {
        if (j !== i) counts[at.get(list[i])][at.get(list[j])] += 1;
      }
    }
  }
  return { vocab, at, counts };
}

/** PPMI = max(0, ln(P(i,j) / (P(i) P(j)))): how much more often two words stand together than their frequencies alone would give; zero when it is less often (or never). */
export function ppmi(counts) {
  const n = counts.length;
  const row = counts.map((r) => r.reduce((a, b) => a + b, 0));
  const total = row.reduce((a, b) => a + b, 0);
  return counts.map((r, i) => r.map((c, j) => (c > 0 ? Math.max(0, Math.log((c * total) / (row[i] * row[j]))) : 0)).slice(0, n));
}

/**
 * Eigen-decomposition of a symmetric matrix by Jacobi rotations (deterministic, no random start). The PPMI table is symmetric, so its singular values are the absolute
 * values of its eigenvalues and its singular vectors are the eigenvectors: that is the SVD, and the same numbers a library SVD gives (up to the sign of each direction,
 * which is fixed here so that the largest entry of each direction is positive).
 */
export function symmetricSvd(matrix) {
  const n = matrix.length;
  const a = matrix.map((r) => r.slice());
  /** @type {number[][]} */
  const v = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep += 1) {
    let off = 0;
    for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) off += a[i][j] * a[i][j];
    if (off < 1e-22) break;
    for (let p = 0; p < n - 1; p += 1) {
      for (let q = p + 1; q < n; q += 1) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const sn = t * c;
        for (let k = 0; k < n; k += 1) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - sn * akq;
          a[k][q] = sn * akp + c * akq;
        }
        for (let k = 0; k < n; k += 1) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - sn * aqk;
          a[q][k] = sn * apk + c * aqk;
        }
        for (let k = 0; k < n; k += 1) {
          const vkp = v[k][p];
          const vkq = v[k][q];
          v[k][p] = c * vkp - sn * vkq;
          v[k][q] = sn * vkp + c * vkq;
        }
      }
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => Math.abs(a[j][j]) - Math.abs(a[i][i]) || i - j);
  const values = order.map((i) => Math.abs(a[i][i]));
  const vectors = order.map((i) => {
    const col = v.map((r) => r[i]);
    let big = 0;
    for (let k = 1; k < n; k += 1) if (Math.abs(col[k]) > Math.abs(col[big])) big = k;
    return col[big] < 0 ? col.map((x) => -x) : col;
  }); // vectors[d][word]
  return { values, vectors };
}

let cache = null;
/** Everything the piece needs, built once: the vocabulary, the counts, the singular values and the word vectors with d directions (vector[word][0..d)). */
export function model() {
  if (cache) return cache;
  const { vocab, at, counts } = countTable();
  const table = ppmi(counts);
  const { values, vectors } = symmetricSvd(table);
  const pairs = counts.reduce((sum, r) => sum + r.reduce((a, b) => a + b, 0), 0);
  cache = { vocab, at, counts, table, values, vectors, pairs };
  return cache;
}

/** The vector of `word` using the first `dims` directions, each scaled by the square root of its singular value (the usual choice). */
export function vectorOf(word, dims) {
  const m = model();
  const i = m.at.get(word);
  return Array.from({ length: dims }, (_, d) => m.vectors[d][i] * Math.sqrt(m.values[d]));
}

export const cosine = (a, b) => {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
};

/** The nearest of the 24 map words to `a - b + c` (the three words themselves are left out), with their cosines, best first. */
export function analogy(a, b, c, dims, top = 3) {
  const target = vectorOf(a, dims).map((x, i) => x - vectorOf(b, dims)[i] + vectorOf(c, dims)[i]);
  const ranked = MAP_WORDS.filter((w) => w !== a && w !== b && w !== c)
    .map((w) => ({ word: w, cosine: cosine(target, vectorOf(w, dims)) }))
    .sort((x, y) => y.cosine - x.cosine);
  return { target, ranked: ranked.slice(0, top) };
}

/** The analogies the piece offers as buttons: a - b + c should be `answer`. */
export const ANALOGIES = [
  { a: 'king', b: 'man', c: 'woman', answer: 'queen' },
  { a: 'prince', b: 'boy', c: 'girl', answer: 'princess' },
  { a: 'father', b: 'man', c: 'woman', answer: 'mother' },
  { a: 'paris', b: 'france', c: 'italy', answer: 'rome' },
  { a: 'london', b: 'england', c: 'france', answer: 'paris' },
  { a: 'lion', b: 'cat', c: 'dog', answer: 'wolf' }
];

/** Which pair of directions the map draws (1 is the strongest direction). */
export const MAP_DIRECTIONS = [[1, 2], [2, 3], [3, 4]];

/** The map position of a vector: its coordinates along two directions (1-based) of the full set. */
export const mapPoint = (word, directions) => directions.map((d) => vectorOf(word, d)[d - 1]);

/** How many of the 24 words have a nearest neighbour (of the other 23) in their own group when drawn with the given directions. */
export function neighbourShare(directions) {
  const pts = MAP_WORDS.map((w) => mapPoint(w, directions));
  let same = 0;
  MAP_WORDS.forEach((w, i) => {
    let best = -1;
    let bestD = Infinity;
    pts.forEach((p, j) => {
      if (j === i) return;
      const d = Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]);
      if (d < bestD) { bestD = d; best = j; }
    });
    if (groupOf(MAP_WORDS[best]) === groupOf(w)) same += 1;
  });
  return same;
}
