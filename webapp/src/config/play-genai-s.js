// The words of four pieces of the LangChain and LangGraph track (lessons 00, 02, 04 and 05: lib/play/widgets/genaiLc{Retry,Trim,Repair,Stream}.js, group "genais"). Loaded with the piece,
// never from the first-page bundle.

const num = (x) => x.toLocaleString('en-US');
const secs = (x) => `${Number(x.toFixed(1)).toLocaleString('en-US', { minimumFractionDigits: 1 })} s`;

export const PLAY_GENAI_S = {
  retry: {
    toy: 'Program 2 of the lesson, with sliders. The 10 s timeout on every attempt and the one shared backoff curve are the lesson\'s made-up round figures, so the wall times are not measurements; the request counts are exact. The recorded table is Program 1\'s run against a local stand-in that always answers 429, on that laptop, and is not recomputed here.',
    sdk: 'SDK: attempts per model call (1 + max_retries)',
    framework: 'Framework: attempts of with_retry (stop_after_attempt)',
    worker: 'Worker: deliveries of the failed job',
    presetsLabel: 'Rows of the lesson',
    presets: {
      default: 'SDK defaults only: 3',
      stacked: 'SDK defaults + with_retry(3): 9',
      redelivery: '... + 3 deliveries: 27',
      owner: 'One owner (max_retries=0, worker 3): 3',
      checkpoint: 'Checkpoint 1: with_retry(4)',
      predict: 'Lab: max_retries=1 + with_retry(2)'
    },
    caption: (a, requests, seconds) => `One call that fails every time: ${a.worker} x ${a.framework} x ${a.sdk} = ${num(requests)} HTTP request${requests === 1 ? '' : 's'} in the worst case, and about ${secs(seconds)} of wall time if every attempt ends in the 10-second timeout.`,
    requests: 'HTTP requests',
    requestsHow: (a, requests) => `${a.worker} deliveries x ${a.framework} attempts x ${a.sdk} attempts = ${num(requests)}`,
    wall: 'Worst wall time (not measured)',
    wallHow: 'attempts x 10 s timeout + the backoff waits of Program 2',
    ladderTitle: 'How the layers multiply, from the outside in',
    ladderHead: ['Layer', 'Attempts', 'Calls that reach the layer below'],
    layers: { worker: 'Worker redelivers the job', framework: 'Framework with_retry', sdk: 'SDK retries inside the model call' },
    recordedTitle: 'Program 1, recorded run (a local stand-in that always answers 429)',
    recordedHead: ['What was run', 'Requests counted', 'Wall time'],
    recordedSeconds: (x) => `${x.toFixed(2)} s`,
    recordedMatch: (rows) => `The lesson ran this setting: ${rows.map((r) => `${r.label} counted ${r.requests} request${r.requests === 1 ? '' : 's'}`).join('; ')}.`,
    recordedNone: 'The lesson did not run this setting, so there is no recorded row for it; the count above is the formula\'s.',
    note: 'Layers multiply, they do not add: attempts = (1 + R_sdk) x (1 + R_framework) x (1 + R_worker). The lesson\'s fix is one owner: set max_retries=0 on the model and let exactly one layer retry. The recorded seconds of with_retry come from its own exponential backoff with jitter; the lesson found that it does not use the server\'s retry-after hint.'
  },

  trim: {
    toy: 'Program 5 of the lesson on its nine-message history, and its own orphans() checker. trim_messages is shown for strategy "last", include_system=True, start_on="human" and token_counter=len, so the budget counts messages. The refusal is Program 3\'s local stand-in, with its own wording, not a provider\'s.',
    modeLabel: 'How the history is cut',
    modes: { naive: 'The system message and the last k', trim: 'trim_messages with a budget of n', own: 'My own pick' },
    sliderNaive: 'k, messages kept after the system message',
    sliderTrim: 'n, the budget in messages',
    sliderLabel: 'Size of the cut',
    ownHint: 'Tick or untick the messages below.',
    ledgerLabel: 'The history, one message per row, with what the cut leaves',
    pick: (i, label) => `Keep message ${i}: ${label}`,
    kept: 'kept',
    cut: 'cut',
    orphan: (id) => `ORPHAN: no call ${id} before it`,
    rowText: { Tool: (id, text) => `result of ${id}: ${text}`, AI: (calls, text) => (calls ? `${text} (id ${calls.join(', ')})` : text), plain: (text) => text },
    result: (labels, bad) => `[${labels.join(', ')}] | orphans: [${bad.join(', ')}]`,
    starts: (first) => (first === null ? 'Only the system message is left: a budget too small for one whole turn gives nothing but the system message.' : first === 'Human' ? 'The kept part starts on a human message, so every turn in it is whole.' : `The kept part starts on ${first === 'AI' ? 'an AI' : 'a ' + first} message, not on a human question.`),
    standIn: (reply) => (reply ? `The lesson's stand-in server would answer: ${reply}.` : 'The stand-in server would accept this list: no tool message is without its call.'),
    standInNote: 'It names only the first orphan.',
    tableTitle: 'Every size, with the lesson\'s function',
    tableHead: ['Size', 'Naive: kept, orphans', 'trim_messages: kept, orphans'],
    cell: (kept, bad) => `${kept}, ${bad.length ? `[${bad.join(', ')}]` : 'none'}`,
    cellNone: 'n/a',
    note: 'A cut by position is valid only when it happens to fall on a call. trim_messages with start_on="human" keeps a turn whole or drops it whole, and keeps the system message; the price is that a budget smaller than the last turn leaves nothing but the system message, which a product has to handle.'
  },

  repair: {
    toy: 'Program 6 of the lesson (cascade.py), with sliders: the closed formula, and the lesson\'s simulation of 200,000 requests with random.seed(0), run here with the same random numbers, so the lesson\'s own twelve rows come out to the digit. p is the chance that one reply parses. It is a model of the arithmetic, not a measurement of any real model.',
    p: 'p, the chance that one reply parses',
    r: 'Repairs allowed, R',
    c: 'What one repair call costs, in first calls',
    presetsLabel: 'The lesson\'s three values of p',
    presetNames: { 0.95: 'p = 0.95, healthy', 0.6: 'p = 0.60', 0.35: 'p = 0.35, a prompt that broke the format' },
    caption: (p, r, calls, fail) => `At p = ${p.toFixed(2)} with up to ${r} repair${r === 1 ? '' : 's'}, a request makes ${calls.toFixed(3)} model calls on average (every call at the same cost) and still fails ${(fail * 100).toFixed(2)}% of the time.`,
    calls: 'Expected calls, formula',
    callsHow: (sim) => `simulated: ${sim.toFixed(3)}`,
    fail: 'Failure rate, formula',
    failHow: (sim) => `simulated: ${(sim * 100).toFixed(2)}%`,
    cost: 'Expected cost in first calls',
    costHow: (c) => (c === 1 ? 'every call costs the same, so this equals the formula' : `1 + ${c.toFixed(1)} x (the expected repair calls)`),
    reach: 'Repair cost that makes the total 4',
    reachHow: (x) => (Number.isFinite(x) ? `${x.toFixed(2)} first calls per repair, at this p and R` : 'no repairs are allowed, so nothing to cost'),
    tableTitle: 'Repairs allowed, at this p',
    tableHead: ['R', 'Calls: formula', 'simulated', 'Fail: formula', 'simulated'],
    barsTitle: 'Failure rate by repairs allowed (formula)',
    barLabel: (r, fail) => `${r} repair${r === 1 ? '' : 's'}: ${(fail * 100).toFixed(2)}% of requests fail`,
    lessonTitle: 'The lesson\'s twelve rows, recomputed',
    lessonHead: ['p', 'R', 'Calls: formula', 'simulated', 'Fail: formula', 'simulated'],
    note: 'calls = 1 + sum of (1 - p)^k for k = 1 to R, and P(fail) = (1 - p)^(R + 1). At a healthy p one repair is worth having and more are pointless; at a low p a repair loop hides a broken prompt as extra cost, so count the repairs as a metric and alarm on a rise.'
  },

  stream: {
    label: 'Where a stream stops: what the caller of .stream() has received after each 50 ms',
    unit: 'Moment',
    toy: 'Program 2 of the lesson. The model is a scripted stand-in that emits ten words, one every 50 ms, and the parser passes them on. The times drawn here are the ideal schedule of the lesson\'s diagram, with no process overhead; the lesson\'s measured times are in the recorded table and are never recomputed.',
    lanesLabel: 'Four chains, one row each: the chunks the caller has received at this moment',
    slots: 'Each square is one 50 ms moment, left to right, 50 ms to 500 ms. The number inside is how many chunks reach the caller then.',
    chains: {
      parser: 'model | parser',
      lambda: 'model | parser | RunnableLambda(func)',
      generator: 'model | parser | RunnableGenerator(generator)',
      genfunc: 'model | parser | RunnableLambda(gen function)'
    },
    got: (n) => `${n} chunk${n === 1 ? '' : 's'} received`,
    textLabel: 'Text the caller can show',
    nothing: '(nothing yet)',
    start: 'The call starts. The model has emitted nothing, and no chain has anything for the caller.',
    step: (t, words, counts) => `At ${t} ms the model has emitted ${words} word${words === 1 ? '' : 's'}. Chunks received: ${counts.map((c) => `${c.name} ${c.n}`).join(', ')}.`,
    end: (t, counts) => `At ${t} ms the model is done and the buffering steps emit at last. Chunks received: ${counts.map((c) => `${c.name} ${c.n}`).join(', ')}.`,
    short: { parser: 'parser alone', lambda: 'lambda(func)', generator: 'generator', genfunc: 'lambda(gen function)' },
    explain: {
      parser: 'The parser passes each chunk on as it arrives; the last chunk is empty and closes the stream.',
      lambda: 'A plain function receives one complete input, so the step collects the whole stream, runs once and emits once.',
      generator: 'A generator step takes an iterator and yields, so the chunks keep flowing.',
      genfunc: 'A generator function inside RunnableLambda yields many chunks, but only after the whole input has arrived: it does not read its input incrementally.'
    },
    recordedTitle: 'Recorded run (this machine, 2026-12-28): chunks and times',
    recordedHead: ['Chain', 'Chunks', 'First chunk', 'Total'],
    recordedMs: (x) => `${x} ms`,
    note: 'A step that is a plain function blocks streaming until its whole input is there. If there are several blocking steps, streaming begins after the last one. To keep a step streaming, write it as a RunnableGenerator that takes an iterator and yields.'
  }
};
