// Lesson 03 of the OpenAI track: Section 3's worked example written out in JavaScript. The prefill delay and the speeds are the lesson's invented round numbers;
// the byte counts are the lengths of the JSON envelopes the lesson's stand-in writes (Python's json.dumps spacing, ASCII words "w0 ", "w1 ", ...).

/** Seconds before the first token exists (invented by the lesson). */
export const PREFILL = 0.3;

/** The six rows the lesson printed: tokens, tokens per second. */
export const TIMING_ROWS = [[50, 20], [50, 80], [200, 20], [200, 80], [800, 20], [800, 80]];
/** The three answer lengths of the lesson's byte table. */
export const BYTE_ROWS = [50, 200, 800];

/** Without streaming: the wait is prefill + tokens / rate. With streaming: the first token comes at prefill + 1 / rate and the whole answer at the same time as without. */
export function timing(tokens, rate, prefill = PREFILL) {
  const total = prefill + tokens / rate;
  return { total, first: prefill + 1 / rate };
}

const chunk = (text) => `{"id": "chatcmpl-demo", "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {"content": ${JSON.stringify(text)}}, "finish_reason": null}]}`;
const whole = (text) => `{"id": "chatcmpl-demo", "object": "chat.completion", "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": ${JSON.stringify(text)}}}]}`;
const words = (n) => Array.from({ length: n }, (_, i) => `w${i} `);

/** Bytes on the wire: one `data: ...` event for every word, against one response with all the words (the lesson's `stream_bytes` and `whole_bytes`). */
export function wire(n) {
  const w = words(n);
  const streamed = w.reduce((sum, x) => sum + `data: ${chunk(x)}\n\n`.length, 0);
  const one = whole(w.join('')).length;
  return { streamed, one, ratio: streamed / one, perToken: streamed / n };
}

/** The lesson's line for one row of the byte table, character for character. */
export function wireLine(n) {
  const { streamed, one, ratio, perToken } = wire(n);
  return `${String(n).padStart(4)} tokens: streamed ${String(streamed).padStart(6)} bytes, one response ${String(one).padStart(5)} bytes, ratio ${ratio.toFixed(1)}x (${perToken.toFixed(0)} bytes per token)`;
}

/** The lesson's line for one row of the timing table, character for character. */
export function timingLine(tokens, rate) {
  const { total, first } = timing(tokens, rate);
  return `${String(tokens).padStart(7)} ${String(rate).padStart(7)}/s ${total.toFixed(2).padStart(14)} s ${first.toFixed(2).padStart(18)} s ${total.toFixed(2).padStart(19)} s`;
}
