// The run behind the window piece (lecture 52): the same loop as the lecture's program for the shortest window that holds every needed letter, run on the text and the needed letters the reader picks, with every move recorded.

/**
 * The shortest window of `text` that holds every letter of `needed` (repeats counted), the leftmost if several are as short. Every step is kind 'take' (letter `c` at place `r` comes in on the right;
 * `useful` says whether it was still needed), 'note' (nothing is missing, so the window `l..r` is noted; `better` says whether it is the shortest so far) or 'give' (the letter `d` at place `l` goes
 * on the left; `lost` says whether it was needed, so that something is missing again). Each step carries `l`, `r` (the window after the step, `r` is the last place taken), `missing`, the `need` table as
 * `[letter, still needed]` pairs (never below 0), `best` (`{ start, size }` or null) and `moves` so far.
 *
 * @param {string} text
 * @param {string} needed
 */
export function windowRun(text, needed) {
  /** @type {Record<string, number>} */
  const need = {};
  for (const c of needed) need[c] = (need[c] || 0) + 1;
  const letters = Object.keys(need);
  let missing = needed.length;
  let left = 0;
  /** @type {{ start: number, size: number } | null} */
  let best = null;
  let moves = 0;
  const table = () => letters.map((c) => [c, Math.max(0, need[c])]);
  /** @type {Array<Record<string, any>>} */
  const steps = [{ kind: 'start', l: 0, r: -1, missing, need: table(), best, moves }];
  if (needed !== '') {
    for (let right = 0; right < text.length; right++) {
      const c = text[right];
      moves++;
      const useful = (need[c] || 0) > 0;
      if (useful) missing--;
      need[c] = (need[c] || 0) - 1;
      steps.push({ kind: 'take', c, useful, l: left, r: right, missing, need: table(), best: best && { ...best }, moves });
      while (missing === 0) {
        const better = best === null || right - left + 1 < best.size;
        if (better) best = { start: left, size: right - left + 1 };
        steps.push({ kind: 'note', better, l: left, r: right, missing, need: table(), best: best && { ...best }, moves });
        const d = text[left];
        need[d] += 1;
        const lost = need[d] > 0;
        if (lost) missing++;
        left++;
        moves++;
        steps.push({ kind: 'give', d, lost, l: left, r: right, missing, need: table(), best: best && { ...best }, moves });
      }
    }
  }
  steps.push({ kind: 'done', l: left, r: text.length - 1, missing, need: table(), best: best && { ...best }, moves });
  const answer = best ? text.slice(best.start, best.start + best.size) : '';
  return { steps, answer, best, moves };
}
