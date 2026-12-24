// The numbers of lesson 05 of the landmark-models track (sentence transformers and bi-encoders), stored. Nothing here is computed by a model in the page: a language model cannot
// run there. The cosines come from sentence-transformers/all-MiniLM-L6-v2 on the lesson's corpus (the first 1,000 distinct sentence1 values of the STS-B training set) and
// the cross-encoder scores from cross-encoder/ms-marco-MiniLM-L6-v2 on the same candidates, from the two programs of the lesson's lab (Step 3 and Step 4), re-run with the
// same models and data. The top three of each query and their cosines are what the lesson prints (Section 3 and lab Step 3); ranks four to ten and every cross-encoder
// score are from the same run and are not printed in the lesson, which says only that the cross-encoder left the top three of the guitar query unchanged.

export const MODELS = {
  bi: 'sentence-transformers/all-MiniLM-L6-v2',
  cross: 'cross-encoder/ms-marco-MiniLM-L6-v2',
  crossStsb: 'cross-encoder/stsb-TinyBERT-L4',
  raw: 'bert-base-uncased'
};

/** The ladder of lab Step 2: Spearman correlation x 100 with 1,500 human ratings of the STS-B development set. */
export const LADDER = [
  { key: 'pooler', label: 'raw BERT, pooler output', score: 15.57, model: MODELS.raw },
  { key: 'cls', label: 'raw BERT, [CLS] vector', score: 31.74, model: MODELS.raw },
  { key: 'padded', label: 'raw BERT, mean with padding', score: 57.22, model: MODELS.raw },
  { key: 'mean', label: 'raw BERT, mean over real tokens', score: 59.32, model: MODELS.raw },
  { key: 'max', label: 'raw BERT, max over tokens', score: 62.1, model: MODELS.raw },
  { key: 'bi', label: 'bi-encoder, trained for similarity', score: 86.72, model: MODELS.bi },
  { key: 'cross', label: 'cross-encoder, trained on STS-B', score: 88.87, model: MODELS.crossStsb }
];

/** What the lab measured (Step 4), on a CPU that other jobs were also using. */
export const COSTS = {
  corpus: 1000,
  encodeQueryMs: 63.6,
  searchMs: 0.269,
  perPairMs: { 10: 12.4, 50: 10.5, 200: 7.9 },
  totalS: { 10: 0.12, 50: 0.52, 200: 1.59 }
};

/** The five queries of the lab, each with the ten nearest sentences by cosine, best first. cosine: the bi-encoder; cross: the cross-encoder's score for the pair. */
export const QUERIES = [
  {
    query: 'a man plays a guitar',
    results: [
      { text: 'A man plays a guitar.', cosine: 0.997, cross: 9.2082 },
      { text: 'A man plays the guitar.', cosine: 0.992, cross: 9.1307 },
      { text: 'A man is playing a guitar.', cosine: 0.981, cross: 9.0753 },
      { text: 'A man playing the guitar.', cosine: 0.977, cross: 8.6713 },
      { text: 'A man is playing guitar.', cosine: 0.975, cross: 8.9542 },
      { text: 'A man is playing the guitar.', cosine: 0.972, cross: 9.0648 },
      { text: 'The man is playing a guitar.', cosine: 0.965, cross: 8.6354 },
      { text: 'The man is playing the guitar.', cosine: 0.949, cross: 8.3410 },
      { text: 'The man played his guitar.', cosine: 0.928, cross: 7.7975 },
      { text: 'A man seated is playing the guitar.', cosine: 0.869, cross: 8.0574 },
    ]
  },
  {
    query: 'someone is cutting vegetables',
    results: [
      { text: 'someone is slicing a vegetable.', cosine: 0.849, cross: 8.3766 },
      { text: 'A man is slicing vegetables.', cosine: 0.808, cross: 7.6176 },
      { text: 'A woman cuts up a vegetable.', cosine: 0.775, cross: 6.0437 },
      { text: 'A woman is slicing some vegetables.', cosine: 0.758, cross: 6.9415 },
      { text: 'A person is cutting a potato.', cosine: 0.752, cross: 5.5887 },
      { text: 'A person is slicing a carrot into pieces.', cosine: 0.727, cross: 4.7392 },
      { text: 'A person is slicing some onions.', cosine: 0.710, cross: 4.7351 },
      { text: 'A person is slicing onions.', cosine: 0.707, cross: 4.5920 },
      { text: 'A man is slicing a carrot by a machine.', cosine: 0.703, cross: 3.1176 },
      { text: 'A person cuts an onion.', cosine: 0.691, cross: 1.3743 },
    ]
  },
  {
    query: 'a plane is landing',
    results: [
      { text: 'A plane is taking off.', cosine: 0.754, cross: 1.3623 },
      { text: 'An airplane is flying in the air.', cosine: 0.730, cross: 0.3116 },
      { text: 'A plane flying at a distance.', cosine: 0.691, cross: -2.0609 },
      { text: 'A large jet on the ground at the airport.', cosine: 0.625, cross: -5.9146 },
      { text: 'An airplane moves along a runway.', cosine: 0.624, cross: -1.5010 },
      { text: 'A yellow and blue airplane is flying in the sky.', cosine: 0.586, cross: -2.3917 },
      { text: 'A helicopter is landing on a helipad.', cosine: 0.516, cross: 3.8674 },
      { text: 'Camouflage airplane sitting on grassy field.', cosine: 0.450, cross: -6.8355 },
      { text: 'A man lays on the ground and aims a rifle.', cosine: 0.302, cross: -10.9104 },
      { text: 'The missile exploded.', cosine: 0.297, cross: -10.8688 },
    ]
  },
  {
    query: 'stocks fell today',
    results: [
      { text: 'Someone fell off a horse.', cosine: 0.258, cross: -10.5785 },
      { text: 'Meat is dropped into a pan.', cosine: 0.242, cross: -11.2967 },
      { text: 'Train going down the tracks.', cosine: 0.229, cross: -11.2620 },
      { text: 'A panda bear is laying down.', cosine: 0.219, cross: -11.2600 },
      { text: 'Five birds stand on the snow.', cosine: 0.216, cross: -11.2936 },
      { text: 'The boy fell off his bike.', cosine: 0.203, cross: -11.0204 },
      { text: 'Camouflage airplane sitting on grassy field.', cosine: 0.194, cross: -11.3215 },
      { text: 'The women are sitiing down.', cosine: 0.184, cross: -11.2128 },
      { text: 'Trees are bending in storm.', cosine: 0.176, cross: -11.3389 },
      { text: 'A man lays on the ground and aims a rifle.', cosine: 0.176, cross: -11.3057 },
    ]
  },
  {
    query: 'a child is playing outside',
    results: [
      { text: 'A kid is playing an instrument.', cosine: 0.604, cross: 1.0105 },
      { text: 'A kid plays with a toy phone.', cosine: 0.581, cross: -3.4667 },
      { text: 'A boy is playing with a toy.', cosine: 0.562, cross: -1.0445 },
      { text: 'A kid is playing guitar.', cosine: 0.560, cross: -0.9652 },
      { text: 'The little girl played on the grass with a dog and a ball.', cosine: 0.548, cross: -5.4040 },
      { text: 'A kid jumping a ledge with a bike.', cosine: 0.511, cross: -7.6174 },
      { text: 'A child is walking down the street as a jeep pulls up.', cosine: 0.502, cross: -3.3285 },
      { text: 'A young child rides a horse.', cosine: 0.497, cross: -8.3285 },
      { text: 'A little girl plays the violin on a beach.', cosine: 0.496, cross: -6.0517 },
      { text: 'A boy is playing a key-board.', cosine: 0.473, cross: -2.2165 },
    ]
  },
];

const byCosineThenCross = (a, b) => b.cross - a.cross || a.biRank - b.biRank;

/**
 * Two-stage search over one query's ten stored candidates. Stage 1: candidates whose cosine is below `threshold` are dropped (if none is left the answer is "no result").
 * Stage 2: the best `k` of the rest, in cosine order, are scored by the cross-encoder and put in its order; the others keep their cosine order after them.
 */
export function pipeline(queryIndex, threshold, k) {
  const query = QUERIES[queryIndex];
  /** @type {Array<{ text: string, cosine: number, cross: number, biRank: number, passes: boolean, crossRank?: number, finalRank?: number }>} */
  const rows = query.results.map((r, i) => ({ ...r, biRank: i + 1, passes: r.cosine >= threshold }));
  const passing = rows.filter((r) => r.passes);
  const shortlist = passing.slice(0, Math.max(0, k));
  const crossOrder = shortlist.slice().sort(byCosineThenCross);
  crossOrder.forEach((r, i) => { r.crossRank = i + 1; });
  const final = [...crossOrder, ...passing.slice(shortlist.length)];
  final.forEach((r, i) => { r.finalRank = i + 1; });
  const before = passing[0] ?? null;
  const after = final[0] ?? null;
  return {
    query: query.query,
    rows,
    passing: passing.length,
    shortlist: shortlist.length,
    final,
    noResult: passing.length === 0,
    topBefore: before,
    topAfter: after,
    topChanged: before !== null && after !== null && before !== after,
    best: rows[0].cosine
  };
}

/** The cost of this run from the lab's own measurements: one query encode, one search of 1,000 vectors, and `pairs` pairs at the per-pair cost measured for 10 pairs. */
export function costOf(pairs) {
  const pairMs = Math.round(pairs * COSTS.perPairMs[10] * 10) / 10;
  return { encodeMs: COSTS.encodeQueryMs, searchMs: COSTS.searchMs, pairMs, totalMs: Math.round((COSTS.encodeQueryMs + COSTS.searchMs + pairMs) * 10) / 10, allPairsS: [COSTS.corpus * COSTS.perPairMs[200] / 1000, COSTS.corpus * COSTS.perPairMs[10] / 1000] };
}
