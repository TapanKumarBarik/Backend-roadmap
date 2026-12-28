// Lesson 05 of the AI Agents track: ledger.py's pairing rule (every tool call of an assistant message is answered by a tool message right after it, and a tool message answers one of them),
// Program 3's two-turn history, the naive "keep the last n messages" window, and trim_by_turns, written out in JavaScript so a piece can cut the history and mark what is left orphaned.

const call = (id, order) => ({ id, type: 'function', function: { name: 'get_order_status', arguments: `{"order_id": "${order}"}` } });

/** Program 3's two_calls(i): a user message, one assistant message with two parallel calls, their two tool messages, and the answer in words. */
export function twoCalls(i) {
  const a = `call_${i}a`;
  const b = `call_${i}b`;
  return [
    { role: 'user', content: `Compare orders B77 and C9001 (turn ${i}).` },
    { role: 'assistant', content: null, tool_calls: [call(a, 'B77'), call(b, 'C9001')] },
    { role: 'tool', tool_call_id: a, content: 'being packed' },
    { role: 'tool', tool_call_id: b, content: 'delivered on 28 February' },
    { role: 'assistant', content: 'B77 is being packed and C9001 was delivered.' }
  ];
}

/** The 11-message history of Program 3 and of the lab: a system message and two turns. */
export const history = () => [{ role: 'system', content: 'You are a shop assistant.' }, ...twoCalls(1), ...twoCalls(2)];

/**
 * ledger_problems: the messages of the lesson (same words, same order), plus `marks`: for each message index, what is wrong with it. A tool message that does not follow an assistant message
 * with its call is an `orphan` result; a call with no tool message after it is `unanswered` (with the ids); a tool message that follows an assistant message that did not make its call is `stray`.
 */
export function ledger(messages) {
  const problems = [];
  const marks = new Map();
  const mark = (index, kind, ids = []) => marks.set(index, { kind, ids: [...(marks.get(index)?.ids || []), ...ids] });
  let i = 0;
  while (i < messages.length) {
    const m = messages[i];
    if (m.role === 'tool') {
      problems.push(`messages[${i}]: tool message '${m.tool_call_id}' does not follow an assistant message with that tool call`);
      mark(i, 'orphan', [m.tool_call_id]);
      i += 1;
      continue;
    }
    if (m.role === 'assistant' && m.tool_calls?.length) {
      const wanted = m.tool_calls.map((c) => c.id);
      let j = i + 1;
      const got = [];
      while (j < messages.length && messages[j].role === 'tool') { got.push(messages[j].tool_call_id); j += 1; }
      for (const c of wanted) if (!got.includes(c)) { problems.push(`messages[${i}]: tool call '${c}' has no tool message after it`); mark(i, 'unanswered', [c]); }
      for (const c of got) if (!wanted.includes(c)) { problems.push(`messages[${i}]: tool message '${c}' answers a call that this assistant message did not make`); mark(i + 1 + got.indexOf(c), 'stray', [c]); }
      i = j;
      continue;
    }
    i += 1;
  }
  return { problems, marks };
}

/** ledger_problems alone, as the lesson's own function returns it. */
export const ledgerProblems = (messages) => ledger(messages).problems;

/** The last n messages, as the naive window does (history[-n:]). */
export const lastN = (messages, n) => messages.slice(Math.max(0, messages.length - n));

/** Program 3's turns(): split the non-system messages into whole turns, each starting at a user message. */
export function turns(messages) {
  const out = [];
  for (const m of messages) {
    if (m.role === 'user' || !out.length) out.push([]);
    out[out.length - 1].push(m);
  }
  return out;
}

/** Program 3's trim_by_turns: the system messages, then the most recent whole turns that fit in keepMessages (at least one turn is always kept). */
export function trimByTurns(messages, keepMessages) {
  const system = messages.filter((m) => m.role === 'system');
  const rest = messages.filter((m) => m.role !== 'system');
  const kept = [];
  let size = 0;
  for (const turn of turns(rest).reverse()) {
    if (size + turn.length > keepMessages && kept.length) break;
    kept.unshift(turn);
    size += turn.length;
  }
  return [...system, ...kept.flat()];
}

/** The same history with the tool message of one call left out (Program 3, case 2: the host answered only one of two calls). */
export const withoutResult = (messages, id) => messages.filter((m) => m.tool_call_id !== id);

/** What the lesson's stand-in server answered to a list that breaks the rule: HTTP 400 naming the first problem. Its wording, not a real service's. */
export const standInReply = (problems) => (problems.length ? `HTTP 400: Invalid parameter 'messages': ${problems[0]}` : 'accepted');
