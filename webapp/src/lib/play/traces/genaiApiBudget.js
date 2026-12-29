// Lesson 05 of the OpenAI track: the stand-in reasoner of Section 4.1 (`plan` in its program) written out in JavaScript.
// The hidden reasoning tokens are spent first and count against the output limit; what is left of the limit is spent on the visible answer.

/** The stand-in's invented hidden tokens for an "easy" task at each effort setting ("none" is a model that does not think first). */
export const HIDDEN = { none: 0, minimal: 150, low: 300, medium: 900, high: 2400 };
/** The stand-in's difficulty multipliers, chosen by the prompt prefix `easy:`, `medium:` or `hard:`. */
export const DIFFICULTY = { easy: 1, medium: 2, hard: 4 };
/** Words in the visible answer. */
export const VISIBLE = 40;
export const EFFORTS = Object.keys(HIDDEN);
export const TASKS = Object.keys(DIFFICULTY);

/** The hidden tokens the task needs before it can write a word. */
export const need = (effort, task) => HIDDEN[effort] * DIFFICULTY[task];

/** Program 4.1's `plan` and `verdict`: how many hidden and visible tokens are spent under an output limit, and how the call ends. */
export function plan(effort, task, limit) {
  const needed = need(effort, task);
  const hidden = Math.min(needed, limit);
  const visible = hidden === needed ? Math.min(VISIBLE, limit - hidden) : 0;
  const finished = visible === VISIBLE;
  const tag = finished ? 'answer' : visible === 0 ? 'EMPTY' : 'cut';
  return { needed, hidden, visible, finished, tag, finish: finished ? 'stop' : 'length', billed: hidden + visible };
}

/** The smallest limit that gives the whole answer: every hidden token the task needs plus the 40 visible words. */
export const smallestLimit = (effort, task) => need(effort, task) + VISIBLE;

/** The line the lesson's program printed for one call, character for character (without the indent and the row label). */
export function printed(effort, task, limit) {
  const p = plan(effort, task, limit);
  const pad = (v, n) => String(v).padStart(n, ' ');
  return `${p.tag.padEnd(6, ' ')} finish=${p.finish.padEnd(6, ' ')} billed output=${pad(p.billed, 5)} (hidden ${pad(p.hidden, 5)}, visible ${pad(p.visible, 2)})`;
}

/** The twelve calls the lesson printed: three efforts at one limit, five limits at one effort, three tasks at one effort and limit. */
export const LESSON_ROWS = [
  ...['low', 'medium', 'high'].map((effort) => ({ effort, task: 'easy', limit: 1000 })),
  ...[500, 900, 920, 940, 2000].map((limit) => ({ effort: 'medium', task: 'easy', limit })),
  ...['easy', 'medium', 'hard'].map((task) => ({ effort: 'medium', task, limit: 2000 })),
  { effort: 'none', task: 'hard', limit: 30 }
];
