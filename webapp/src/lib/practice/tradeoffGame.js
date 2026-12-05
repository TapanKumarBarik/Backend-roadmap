// Pure logic for the daily "Pick the Right Tool" / Architecture Trade-off 3-round game.

/**
 * Deterministically pick `count` distinct scenarios for UTC `dayNum`.
 * Uses a coprime stride so consecutive days rotate cleanly without repeating yesterday's set.
 */
export function pickDailyRounds(scenarios, dayNum, count = 3) {
  if (!Array.isArray(scenarios) || scenarios.length === 0) return [];
  const n = scenarios.length;
  const take = Math.min(count, n);
  const start = ((dayNum * count) % n + n) % n;
  const picked = [];
  for (let i = 0; i < take; i += 1) {
    picked.push(scenarios[(start + i) % n]);
  }
  return picked;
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
