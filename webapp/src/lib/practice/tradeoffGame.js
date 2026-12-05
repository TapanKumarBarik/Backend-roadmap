// Pure logic for the daily "Pick the Right Tool" / Architecture Trade-off 3-round game.

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministically shuffle a scenario's 3 options per (id, dayNum) so the winner is not always A. */
export function shuffleOptions(options, seedStr) {
  const arr = [...options];
  let seed = hashStr(seedStr);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Deterministically pick `count` distinct scenarios for UTC `dayNum` (preferring distinct topics)
 * and shuffle each round's options so A/B/C positions vary every day.
 */
export function pickDailyRounds(scenarios, dayNum, count = 3) {
  if (!Array.isArray(scenarios) || scenarios.length === 0) return [];
  const n = scenarios.length;
  const take = Math.min(count, n);
  const start = ((dayNum * count) % n + n) % n;
  const picked = [];
  const usedIds = new Set();
  const usedTopics = new Set();

  // First pass: prefer distinct topics
  for (let offset = 0; offset < n && picked.length < take; offset += 1) {
    const s = scenarios[(start + offset) % n];
    if (!usedTopics.has(s.topic)) {
      usedIds.add(s.id);
      usedTopics.add(s.topic);
      picked.push(s);
    }
  }
  // Fallback pass if fewer than `take` topics exist
  for (let offset = 0; offset < n && picked.length < take; offset += 1) {
    const s = scenarios[(start + offset) % n];
    if (!usedIds.has(s.id)) {
      usedIds.add(s.id);
      picked.push(s);
    }
  }

  return picked.map((s) => ({
    ...s,
    options: shuffleOptions(s.options, `${dayNum}:${s.id}`)
  }));
}

/** Score a single round and return the explanation for both the winner and any failed pick. */
export function scoreRound(scenario, pickedId) {
  const correct = pickedId === scenario.answer;
  return {
    correct,
    answer: scenario.answer,
    whyRight: scenario.whyRight,
    whyPickedFailed: correct ? null : (scenario.whyOthersFail && scenario.whyOthersFail[pickedId]) || null
  };
}

/** Build a shareable Wordle-style summary for today's 3-round run. */
export function shareCardText(dayStr, rounds, picks) {
  const squares = rounds.map((r) => (picks[r.id] === r.answer ? '🟩' : '🟥')).join(' ');
  const score = rounds.filter((r) => picks[r.id] === r.answer).length;
  return `Backend Roadmap · Pick the Right Tool (${dayStr}) — ${score}/${rounds.length}\n${squares}\nhttps://backendroadmap.com/#__practice/tradeoff`;
}
