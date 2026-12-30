// Lesson 05 of the Agent Orchestration and Multi-Agent Systems track: Program 1's count of what a conversation costs under a sticky swarm and under a supervisor with specialists as tools, for a made-up
// conversation written as one letter per user turn. The counting rules are the lesson's own (it says they are its own): a turn on the active agent's topic costs one call; a turn on another topic costs two
// (a handoff call, then the answer); every answering call reads the whole shared history plus the new question; under a supervisor every turn costs three calls and the specialist reads only its task of
// one user message. Each turn adds USER tokens of user text and ANSWER tokens of answer. Pure functions, no DOM.

export const USER = 100;
export const ANSWER = 200;
export const DEFAULT_CONVERSATION = 'AABBAABBAABB';
/** The six conversations the lesson prints, in its order. */
export const LESSON_CONVERSATIONS = ['AAAAAAAAAAAA', 'AAAAAABBBBBB', 'AAAABBBBCCCC', 'AABBAABBAABB', 'ABCABCABCABC', 'ABABABABABAB'];
export const SPECIALISTS = ['A', 'B', 'C'];
export const MAX_TURNS = 24;

/** Keeps the letters A, B and C of what the reader typed, upper case, at most MAX_TURNS of them. */
export const cleanConversation = (text) => String(text).toUpperCase().replace(/[^ABC]/g, '').slice(0, MAX_TURNS);

/** The swarm: the active agent answers; if the turn's topic is another specialist's, the active agent first makes one call to hand off. A is active at the start. */
export function swarm(conv, user = USER, answer = ANSWER, start = 'A') {
  let active = start;
  let calls = 0;
  let ctx = 0;
  let hist = 0;
  let hand = 0;
  const turns = [];
  for (const topic of conv) {
    const from = active;
    const handed = topic !== active;
    if (handed) { calls += 1; active = topic; hand += 1; }
    calls += 1;
    const reads = hist + user; // the answerer reads the whole shared history plus the new question
    ctx += reads;
    hist += user + answer;
    turns.push({ turn: turns.length + 1, topic, from, handed, reads, calls, ctx });
  }
  return { calls, ctx, hand, turns };
}

/** The supervisor with specialists as tools: choose, specialist, final on every turn; the specialist reads only its task. */
export function supervisor(conv, user = USER) {
  let calls = 0;
  let ctx = 0;
  const turns = [];
  for (const topic of conv) {
    calls += 3;
    ctx += user;
    turns.push({ turn: turns.length + 1, topic, calls, ctx });
  }
  return { calls, ctx, hand: 0, turns };
}

/** One row of the lesson's table for a conversation. */
export function compare(conv, user = USER, answer = ANSWER) {
  const s = swarm(conv, user, answer);
  const v = supervisor(conv, user);
  return { conv, turns: conv.length, switches: s.hand, swarm: s, supervisor: v, ratio: v.ctx ? s.ctx / v.ctx : null };
}
