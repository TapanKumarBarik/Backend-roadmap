// Lesson 07 of the LangChain and LangGraph track: what a memory strategy sends to the model over twenty turns (Program 3), and what a window forgets (Section 3 and the lab).
// Token counts are the lesson's own, measured there with tiktoken cl100k_base as a ruler: a question of Program 3 is 18 tokens, and each turn adds 35 (18 for the question and 17 for the answer).
// The summarising run is a recorded result of the lesson, never computed here.

export const QUESTION = 18;
export const PER_TURN = 35;
export const ANSWER = PER_TURN - QUESTION;
export const TURNS = 20;
/** Messages in the list at the model call of turn k: k questions and k - 1 answers. */
export const messagesAt = (k) => 2 * k - 1;

/** Tokens in the last `count` messages of a list that ends with a question (the stand-in's questions are 18 tokens and its answers 17). */
const tokensOfLast = (count) => Math.ceil(count / 2) * QUESTION + Math.floor(count / 2) * ANSWER;

/** Tokens sent to the model at turn k when only the last `window` messages are kept (`null`: keep everything). */
export const promptAt = (k, window = null) => tokensOfLast(window == null ? messagesAt(k) : Math.min(messagesAt(k), window));

export const perTurn = (window = null) => Array.from({ length: TURNS }, (_, i) => promptAt(i + 1, window));
export const total = (window = null) => perTurn(window).reduce((a, b) => a + b, 0);

/** Messages in storage after the last call: the list the model saw (cut to the window) and its newest answer. */
export const storedAtEnd = (window = null) => Math.min(2 * TURNS, (window == null ? 2 * TURNS - 1 : Math.min(window, 2 * TURNS - 1)) + 1);

/** The lesson's closed form for keeping everything: n turns of a first prompt a and d new tokens per turn send n*a + d*n(n-1)/2 in all. */
export const closedForm = (n, a = QUESTION, d = PER_TURN) => n * a + (d * n * (n - 1)) / 2;

/** Program 3's third run (SummarizationMiddleware, trigger 12 messages, keep 4), a recorded result: the lesson prints the size at five turns, not at every turn. */
export const SUMMARISE = {
  trigger: 12,
  keep: 4,
  points: { 1: 18, 5: 158, 10: 206, 15: 101, 20: 136 },
  total: 2712,
  stored: 8,
  summariserCalls: [715, 728, 728, 728]
};

/** The window sizes the lesson ran in Program 3 and in its change-one-thing answer. */
export const WINDOWS_RUN = [6, 12];

// Section 3 and the lab: "My name is Priya.", seven filler turns, then "What is my name?" is 17 messages. Their sizes in the same ruler: a question of 6 tokens (the last one 5), an answer ("Noted.") of 3.
export const NAME_SIZES = [...Array.from({ length: 8 }, () => [6, 3]).flat(), 5];

/** The lab's trimmer: keep the last `window` messages (`null`: all), with `pin` keeping the first message and the last window - 1. Returns what the last model call was sent and what it can answer. */
export function nameTest(window, pin = false) {
  const n = NAME_SIZES.length;
  let kept = Array.from({ length: n }, (_, i) => i);
  if (window != null && window < n) kept = pin ? [0, ...kept.slice(n - (window - 1))] : kept.slice(n - window);
  const remembers = kept.includes(0);
  return { kept, tokens: kept.reduce((a, i) => a + NAME_SIZES[i], 0), remembers, answer: remembers ? 'Your name is Priya.' : 'I do not know your name.' };
}

/** The share of a bigger total, as the lesson words it ("28 percent of the first"). */
export const percent = (part, whole) => Math.round((part / whole) * 100);
