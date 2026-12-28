const words = ['door', 'box', 'gate', 'book', 'hatch'];
const scores = [8, 4, 2, 1, 1].map(Math.log);
const fmt = n => Number(n.toFixed(4));
const pct = n => fmt(100 * n) + '%';
/** @returns {[string, number]} */
const pair = (word, value) => [word, value];
const total = entries => entries.reduce((s, [, weight]) => s + weight, 0);

// Keep vocabulary order for tied scores. Match the Python demo at decimal boundaries.
export function sample(draw, temperature = 1, k = 5, p = 1, reverse = false, logits = scores) {
  if (!(draw >= 0 && draw < 1 && Number.isFinite(temperature) && temperature >= 0 &&
    Number.isInteger(k) && k >= 1 && k <= words.length && p > 0 && p <= 1 &&
    logits.length === words.length && logits.every(Number.isFinite))) throw new RangeError('Invalid sampler input');
  const ranked = words.map((word, i) => pair(word, logits[i])).sort((a, b) => b[1] - a[1]);
  const best = ranked[0][1];
  const pool = ranked.slice(0, temperature === 0 ? 1 : reverse ? words.length : k)
    .map(([word, score]) => pair(word, temperature === 0 ? 1 : Math.exp((score - best) / temperature)));
  const cutoff = p * total(pool);
  const kept = [];
  let mass = 0;
  for (const entry of pool) {
    kept.push(entry);
    mass += entry[1];
    if (mass >= cutoff * (1 - 1e-14) || kept.length === k) break;
  }
  const bars = kept.map(([word, weight]) => pair(word, weight / mass));
  let lower = 0;
  for (const [token, share] of bars) {
    const upper = lower + share;
    if (draw < upper * (1 - 1e-14) || upper >= 1 - 1e-14) {
      return { token, bars, lower, upper: Math.min(1, upper) };
    }
    lower = upper;
  }
  throw new Error('Empty probability interval');
}

const marker = ['Draw u', .63, 0, .999, .001];
const temp = ['Temperature', 1, 0, 2, .05];
function selection(draw, t, k, p, reverse) {
  const { bars, token, lower, upper } = sample(draw, t, k, p, reverse);
  return { bars, draw, answer: 'The robot opened the ' + token,
    note: t === 0 ? 'At zero this sampler uses greedy decoding. The draw is ignored.' :
      'Draw ' + draw + ' falls in the ' + token + ' interval [' + fmt(lower) + ', ' + fmt(upper) + '). Bounds are rounded.' };
}

export const experiments = [
  {
    name: 'Sampling', start: 1293, title: 'Can the same draw change the word?',
    task: 'Keep the white marker at 0.63 and reverse the filters. Then try 0.82 with k = 5 and p = 1. The strip follows the candidates below in order.',
    controls: [marker, temp, ['Top-k', 3, 1, 5], ['Top-p', .8, .01, 1, .01], ['Apply top-p before top-k', false]],
    run: selection
  },
  {
    name: 'Token IDs', start: 98, title: 'Which row represents “robot”?',
    task: 'A dot marks a leading space. Move along the prompt. Each ID selects a learned row in this illustrative vocabulary.',
    controls: [['Position', 2, 1, 4]],
    run(position) {
      const tokens = ['The', '·robot', '·opened', '·the'];
      const ids = [17, 42, 91, 8];
      return { rows: [[tokens, position], [ids, position]], answer: tokens[position - 1] + ' → row ' + ids[position - 1],
        note: 'The highlighted prefix is visible to this position. Token IDs are addresses, with no ranking implied.' };
    }
  },
  {
    name: 'Softmax', start: 426, title: 'What if every score moves?',
    task: 'Start with the natural logs of 8, 4, 2, 1 and 1. Shift every score together, then give only box a boost.',
    controls: [['Shift every score', 0, -20, 20], ['Boost box', 0, -2, 2, .1]],
    run(shift, boost) {
      const logits = scores.map((s, i) => s + shift + (i === 1 ? boost : 0));
      const { bars } = sample(0, 1, 5, 1, false, logits);
      return { bars, lines: ['Scores in vocabulary order · ' + logits.map(fmt).join(' / ')],
        answer: 'Box gets ' + pct(bars.find(([word]) => word === 'box')[1]),
        note: 'A common shift cancels when the weights are divided by their sum.' };
    }
  },
  {
    name: 'Two paths', start: 536, title: 'When does greedy lose?',
    task: 'Door starts at 0.50 and box at 0.25. Vary the chance of “and” after “box”. Compare only these two equal-length paths.',
    controls: [['P(and | box)', .8, 0, 1, .05]],
    run(next) {
      const b = .25 * next;
      return { lines: ['door slowly · 0.50 × 0.10 = 0.05', 'box and · 0.25 × ' + next + ' = ' + fmt(b)],
        answer: b === .05 ? 'Tie' : b > .05 ? 'Box and wins' : 'Door slowly wins',
        note: 'At 0.20 the two paths tie. Greedy already discarded box at the first step.' };
    }
  },
  {
    name: 'Story loop', start: 746, title: 'What comes after the new word?',
    task: 'Draw twice. The first choice changes the next distribution. These follow-up probabilities are invented for this exercise.',
    controls: [['First draw', .63, 0, .999, .001], ['Second draw', .31, 0, .999, .001]],
    run(first, second) {
      const { token } = sample(first);
      const next = { door: ['slowly', .1], box: ['and', .8], gate: ['carefully', .6], book: ['about', .7], hatch: ['and', .9] };
      const [word, chance] = next[token];
      const other = word === 'and' ? 'to' : 'and';
      return { bars: [[word, chance], [other, 1 - chance]], lines: ['First draw ' + first + ' → ' + token, 'Next choices after “' + token + '”'],
        answer: 'The robot opened the ' + token + ' ' + (second < chance ? word : other),
        note: 'Draw ' + second + ' uses the new scores. The KV cache lets the decoder reuse earlier work.' };
    }
  },
  {
    name: 'Temperature', start: 851, title: 'When does box turn into gate?',
    task: 'Try 0.5, 1 and 2 with the same draw. Watch the interval widths change. All five candidates are available at positive temperatures.',
    controls: [temp, marker],
    run: (t, draw) => selection(draw, t, 5, 1, false)
  },
  {
    name: 'Top-p', start: 1183, title: 'How many tokens reach the target?',
    task: 'Keep a small prefix of the ranked list that covers the requested mass. Compare the robot with a flatter five-choice example.',
    controls: [['Target mass', .8, .01, 1, .01], ['Use a flatter distribution', false]],
    run(p, flat) {
      const shares = flat ? [.30, .25, .20, .15, .10] : [8, 4, 2, 1, 1].map(n => n / 16);
      const labels = flat ? ['A', 'B', 'C', 'D', 'E'] : words;
      let n = 0, sum = 0;
      while (n < shares.length && sum < p - 1e-14) sum += shares[n++];
      return { rows: [[labels, n]], bars: shares.map((share, i) => [labels[i], share]),
        answer: n + ' kept · ' + pct(sum) + ' covered',
        note: 'Bars show the original shares. Divide each highlighted share by ' + fmt(sum) + ' to sample from the survivors.' };
    }
  },
  {
    name: 'Stop rules', start: 1643, title: 'What ended this reply?',
    task: 'Change the output limit or stop at “photo”. This example keeps the matched text visible and hides the end token.',
    controls: [['New token budget', 5, 1, 8], ['Stop on “photo”', false]],
    run(budget, stop) {
      const pieces = ['and', 'found', 'a', 'photo', 'of', 'itself', '.', 'EOS'];
      const n = Math.min(budget, stop ? 4 : 8);
      return { rows: [[pieces.slice(0, n), n]], answer: n === 8 ? 'End token' : stop && n === 4 ? 'Stop string matched' : 'Length limit',
        note: 'The robot opened the box ' + pieces.slice(0, Math.min(n, 7)).join(' ').replace(' .', '.') };
    }
  },
  {
    name: 'Streaming', start: 1755, title: 'How long did you wait?',
    task: 'Simulate evenly spaced arrivals. Increase the delay before the first token while holding the gap fixed.',
    controls: [['First token (ms)', 400, 50, 1500, 50], ['Gap (ms)', 50, 10, 200, 10], ['Tokens', 4, 2, 12]],
    run(first, gap, n) {
      const times = Array.from({ length: n }, (_, i) => first + gap * i);
      return { lines: ['Arrival times in ms'], rows: [[times, 1]], answer: times[n - 1] + ' ms to finish',
        note: n + ' arrivals, ' + (n - 1) + ' gaps. After the first arrival the rate is ' + fmt(1000 / gap) + ' tokens/s.' };
    }
  },
  {
    name: 'Evidence', start: 1872, title: 'Can you trust this year?',
    task: 'Choose a model output, then remove the date. The catalog requires a year from the record or null when the year is missing.',
    controls: [['Model output', '1987', ['1987', '1994', 'null']], ['Remove date', false]],
    run(year, missing) {
      return { lines: [missing ? 'Record · Robot photograph' : 'Record · Photo taken in 1994', 'Output · {"year": ' + year + '}'],
        answer: year === (missing ? 'null' : '1994') ? 'Supported' : 'Check the evidence',
        note: 'All three choices pass the format check. ' + (missing ? 'With no date, choose null.' : 'Only 1994 agrees with the record.') };
    }
  }
];
