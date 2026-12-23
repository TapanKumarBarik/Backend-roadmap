// The silent context cut of lesson 13 (setting up your environment). The lesson measured it on ONE server (Ollama 0.40.25 in its official Docker image, a CPU, the model llama3.2:1b,
// the OpenAI-compatible endpoint): a prompt that fits the 4,096-token window passes whole, one that does not is cut to 2,050 tokens, the request still succeeds, and the only
// signs are usage.prompt_tokens and a line in the server's log. This file is a deterministic toy that mimics those measurements; it is not Ollama's code.

// The lesson's counting rule: the prompt is the sentence "The sky is blue. " repeated n times (5 tokens each) plus about 29 tokens of chat-template wrapper and the final "Say OK.".
export const PER_REPEAT = 5;
export const WRAPPER = 29;
export const promptTokens = (repeats) => PER_REPEAT * repeats + WRAPPER;

// The windows of the lesson: 4,096 is the default of the OpenAI-compatible endpoint; 8,192 was set per request with "num_ctx" through Ollama's own /api/chat.
export const WINDOWS = [4096, 8192];

// What the server reported for a prompt over a 4,096 window, in every measurement of the lesson (814, 1,000 and 3,000 repeats). It is two more than half the window; the lesson
// did not find out why. The same rule is applied to the 8,192 window here, which the lesson did NOT measure.
export const CUT_AT = (window) => window / 2 + 2;

// The server's log line for the 1,000-repeat prompt: limit=2050 prompt=5029 keep=4 new=2050. "keep=4" is read here as: the first 4 tokens stay, the rest is taken from the end.
export const KEEP_HEAD = 4;

// Every row the lesson prints for the 4,096 window, as [repeats, prompt_tokens the server reported], plus the 8,192 run of the 1,000-repeat prompt.
export const MEASURED = { 4096: [[100, 529], [800, 4029], [813, 4094], [814, 2050], [1000, 2050], [3000, 2050]], 8192: [[1000, 5029]] };

/** What the server does with `repeats` repeats and a window of `window` tokens, and what the program sees. */
export function send(repeats, window = 4096) {
  const sent = promptTokens(repeats);
  const cut = sent > window;
  const reported = cut ? CUT_AT(window) : sent;
  const lost = sent - reported;
  const row = (MEASURED[window] || []).find(([n]) => n === repeats);
  return {
    repeats, window, sent, cut, reported, lost,
    lostShare: sent ? lost / sent : 0,
    status: 200, // the request succeeds: nothing in the response says "cut"
    error: null,
    // 'measured' when the lesson printed this exact row; 'rule' when the toy applies its rule; 'guess' when it extrapolates a cut to a window the lesson never cut
    basis: row ? 'measured' : cut && window !== 4096 ? 'guess' : 'rule',
    head: cut ? KEEP_HEAD : sent,
    tail: cut ? reported - KEEP_HEAD : 0,
    over: Math.max(0, sent - window),
    log: cut && window === 4096 ? `truncating input prompt limit=${CUT_AT(window)} prompt=${sent} keep=${KEEP_HEAD} new=${reported}` : null
  };
}

/** The first number of repeats the window cannot hold: 813 passes and 814 is cut for the 4,096 window. */
export const firstCutRepeats = (window) => Math.floor((window - WRAPPER) / PER_REPEAT) + 1;

// What `ollama ps` showed for the loaded model at each window (GB), from the lesson.
export const MEMORY_GB = { 4096: 1.5, 8192: 1.7 };
