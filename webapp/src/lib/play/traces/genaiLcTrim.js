// Lesson 02 of the LangChain and LangGraph track: Program 5 (trim.py). The nine-message history, the lesson's `orphans` checker, the naive "system message and the last k", and trim_messages
// with strategy "last", include_system=True, start_on="human" and token_counter=len (a budget counted in messages), written out in JavaScript so a piece can cut the history and mark what is left orphaned.
// Program 3's stand-in server refuses a request in which a tool message has no tool call before it; its words are kept here.

/** The history of Program 5: a system message and two turns, each with one tool call (c1, c2). `kind` is the lesson's label before the id. */
export function history() {
  return [
    { kind: 'System', text: 'Be brief.' },
    { kind: 'Human', text: 'add 1 and 2' },
    { kind: 'AI', calls: ['c1'], text: 'asks for add(1, 2)' },
    { kind: 'Tool', id: 'c1', text: '3' },
    { kind: 'AI', text: 'It is 3.' },
    { kind: 'Human', text: 'add 3 and 4' },
    { kind: 'AI', calls: ['c2'], text: 'asks for add(3, 4)' },
    { kind: 'Tool', id: 'c2', text: '7' },
    { kind: 'AI', text: 'It is 7.' }
  ];
}

/** The lesson's label(m): System, Human, AI[c1], Tool[c1], AI. */
export const label = (m) => (m.kind === 'AI' && m.calls ? `AI[${m.calls[0]}]` : m.kind === 'Tool' ? `Tool[${m.id}]` : m.kind);

/** The lesson's orphans(msgs): the ids of tool messages whose call is not in the assistant message right before them (each AI message replaces the set of calls waiting). */
export function orphans(messages) {
  let pending = new Set();
  const bad = [];
  for (const m of messages) {
    if (m.kind === 'AI') pending = new Set(m.calls || []);
    if (m.kind === 'Tool') {
      if (!pending.has(m.id)) bad.push(m.id);
      pending.delete(m.id);
    }
  }
  return bad;
}

/** Indexes (into `messages`) of the messages the naive cut keeps: `[history[0]] + history[-k:]`. k stays below the length so the system message is not listed twice. */
export function naiveKept(messages, k) {
  const keep = [0];
  for (let i = Math.max(1, messages.length - k); i < messages.length; i += 1) keep.push(i);
  return keep;
}

/**
 * Indexes of the messages that trim_messages(history, max_tokens=n, token_counter=len, strategy="last", include_system=True, start_on="human") keeps. The system message is always kept and
 * counts against the budget; the rest is cut from the front to fit n - 1, and then everything before the first human message is dropped, so a budget that cannot hold a whole turn leaves the system message alone.
 */
export function trimKept(messages, n) {
  const room = Math.max(0, n - 1);
  const tail = [];
  for (let i = messages.length - 1; i >= 1 && tail.length < room; i -= 1) tail.unshift(i);
  const firstHuman = tail.findIndex((i) => messages[i].kind === 'Human');
  return [0, ...(firstHuman < 0 ? [] : tail.slice(firstHuman))];
}

/** The messages at the given indexes, in order. */
export const pick = (messages, indexes) => indexes.map((i) => messages[i]);

/** Program 3's stand-in: the refusal a request gets when a tool message answers no call before it (the stand-in's own wording; it names only the first), or null when the list is accepted. */
export const standIn = (bad) => (bad.length ? `Error code: 400 - stand-in: tool message ${bad[0]} answers no tool call before it` : null);

/** What the lesson prints for the Program 5 rows: the labels of the kept messages and the orphans. */
export const row = (messages, indexes) => ({ labels: pick(messages, indexes).map(label), orphans: orphans(pick(messages, indexes)) });

/** The kind of the first message after the system message, or null when only the system message is left: the lesson's remark that a window should begin on a human message. */
export const startsWith = (messages, indexes) => {
  const rest = indexes.filter((i) => messages[i].kind !== 'System');
  return rest.length ? messages[rest[0]].kind : null;
};

/** Program 5's printed rows: naive -2 and -3, trim 4, 5 and 6, as [labels, orphans]. */
export const PRINTED = {
  naive: { 2: [['System', 'Tool[c2]', 'AI'], ['c2']], 3: [['System', 'AI[c2]', 'Tool[c2]', 'AI'], []] },
  trim: { 4: [['System'], []], 5: [['System', 'Human', 'AI[c2]', 'Tool[c2]', 'AI'], []], 6: [['System', 'Human', 'AI[c2]', 'Tool[c2]', 'AI'], []] }
};
