// The words of four pieces of the OpenAI and model landscape track (lessons 03, 05, 16 and 17: lib/play/widgets/genaiApi{Budget,Stream,Bucket,Route}.js, group "genaiv"): an output limit that has to
// cover the hidden reasoning tokens, what streaming does to the wait and to the bytes, a token bucket that refuses a burst, and a router that filters before it prices. Loaded with the piece,
// never from the first-page bundle.

const num = (x) => x.toLocaleString('en-US');

export const PLAY_GENAI_V = {
  budget: {
    toy: 'The stand-in reasoner of lesson 05, Section 4.1: every number is invented by the lesson. It spends the hidden reasoning tokens first, then the visible answer of 40 words, and stops at the output limit. A real model\'s hidden tokens are not known before the call, which is why the limit is a guess.',
    effortLabel: 'Reasoning effort',
    efforts: { none: 'none (no thinking first)', minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' },
    taskLabel: 'Task difficulty (multiplies the hidden tokens)',
    tasks: { easy: 'easy x1', medium: 'medium x2', hard: 'hard x4' },
    limitLabel: 'Output limit (max_completion_tokens)',
    limitValue: (n) => `${num(n)} tokens`,
    tags: { answer: 'a whole answer', cut: 'a cut answer', EMPTY: 'an empty answer' },
    caption: (effort, task, limit, p) => `Effort ${effort}, ${task} task, limit ${num(limit)}: ${p.tag === 'answer' ? 'the whole answer' : p.tag === 'cut' ? `a cut answer, ${p.visible} of 40 words` : 'an EMPTY answer, no visible word'}. The task needs ${num(p.needed)} hidden tokens; ${num(p.hidden)} were spent. Billed output ${num(p.billed)} tokens, finish_reason ${p.finish}.`,
    billed: 'Billed output tokens',
    billedHow: (p, limit) => `${num(p.hidden)} hidden + ${p.visible} visible; the limit is ${num(limit)}`,
    needed: 'Hidden tokens the task needs',
    neededHow: (effort, task) => `effort ${effort} x ${task}`,
    visible: 'Visible words',
    visibleHow: 'of 40',
    finish: 'finish_reason',
    finishHow: (p) => (p.finished ? 'the answer ended by itself' : 'the limit ended the call'),
    smallest: 'Smallest limit for the whole answer',
    smallestHow: (needed) => `${num(needed)} hidden + 40 visible`,
    barTitle: 'Where the limit went',
    barLabel: (p, limit) => `Bar: ${num(p.hidden)} hidden tokens, ${p.visible} visible words, ${num(Math.max(0, p.needed + 40 - p.hidden - p.visible))} tokens still needed, with the limit at ${num(limit)}.`,
    legend: { hidden: 'hidden tokens spent', visible: 'visible words', short: 'still needed, never generated', limit: 'the limit' },
    rowsTitle: 'The twelve calls of the lesson (press one to set the controls)',
    rowsHead: ['Call', 'Result', 'Billed', 'Hidden', 'Visible'],
    row: (r) => `${r.effort === 'none' ? 'a model that does not think first' : `${r.effort}`}, ${r.task}, limit ${num(r.limit)}`,
    note: 'The limit is a ceiling, not a purchase: you are billed for what is generated, so a bigger limit costs nothing when the answer fits. An empty answer is still billed in full. Whether a real provider counts hidden tokens against the limit this way is on its page; the lesson\'s stand-in does.'
  },

  stream: {
    toy: 'Section 3 of lesson 03: the 0.30 s prefill and the speeds are invented round numbers, so the times are arithmetic and not a measurement of any provider. The byte counts are the lengths of the JSON envelopes the lesson\'s stand-in writes for words such as "w0 ", one event for each word; a real provider\'s chunks differ (the lesson notes an extra obfuscation field).',
    tokensLabel: 'Answer length (tokens, one word each)',
    tokensValue: (n) => `${num(n)} tokens`,
    rateLabel: 'Generation speed (tokens per second)',
    rateValue: (n) => `${n} tokens per second`,
    prefillLabel: 'Prefill delay before the first token',
    prefillValue: (s) => `${s.toFixed(1)} s`,
    caption: (n, rate, t, w) => `${num(n)} tokens at ${rate} per second: without streaming the reader waits ${t.total.toFixed(2)} s for anything; with streaming the first word is there after ${t.first.toFixed(2)} s, and the whole answer still arrives at ${t.total.toFixed(2)} s. The same words are ${num(w.streamed)} bytes streamed against ${num(w.one)} bytes in one response: ${w.ratio.toFixed(1)} times as many, ${w.perToken.toFixed(0)} bytes per token.`,
    laneTitle: 'What the reader has, along the time of the whole answer',
    lanes: { plain: 'Without streaming', stream: 'With streaming' },
    laneLabel: (name, text) => `${name}: ${text}`,
    laneText: {
      plain: (t) => `nothing for ${t.total.toFixed(2)} s, then the whole answer`,
      stream: (t) => `nothing for ${t.first.toFixed(2)} s, then words arrive until ${t.total.toFixed(2)} s`
    },
    legend: 'Hatched: nothing to read yet. Solid: words are on the screen. Both lanes end at the same moment.',
    first: 'First word, with streaming',
    firstHow: (t) => `prefill + 1 / speed = ${t.first.toFixed(2)} s`,
    plain: 'First word, without streaming',
    plainHow: (t) => `prefill + tokens / speed = ${t.total.toFixed(2)} s`,
    streamed: 'Bytes streamed',
    streamedHow: (w) => `${w.perToken.toFixed(0)} bytes per token`,
    one: 'Bytes in one response',
    oneHow: (w) => `${w.ratio.toFixed(1)} times smaller than streamed`,
    timingTitle: 'The six rows of the timing table (press one to set the controls)',
    timingHead: ['Answer and speed', 'No streaming', 'First word, streaming', 'Whole answer, streaming'],
    timingRow: (n, r) => `${num(n)} tokens at ${r} per second`,
    bytesTitle: 'The three rows of the byte table',
    bytesHead: ['Tokens', 'Streamed', 'One response', 'Ratio', 'Bytes per token'],
    note: 'Streaming is a perceived-latency tool: the model generates one token after another either way, so the whole answer arrives at the same time. Its value grows with the length of the answer and shrinks with the speed of the model, and it pays for itself in extra bytes, parsing work and log volume.'
  },

  route: {
    toy: 'Section 3 of lesson 17: the four models, their context sizes, prices and quality tiers are made up by the lesson, and so are the six requests. The point is the order of the rules: a model that fails a hard constraint is removed whatever it costs, and cost only chooses among the models that are left. Real quality is a measurement on your own task, not a label.',
    presetsLabel: 'The six requests of the lesson',
    inLabel: 'Input tokens',
    outLabel: 'Output tokens',
    toolsLabel: 'The request needs tools',
    privateLabel: 'The note is private (only the local model may see it)',
    tierLabel: 'Lowest acceptable quality tier',
    tiers: { 1: 'tier 1', 2: 'tier 2', 3: 'tier 3' },
    gridTitle: 'Each model against each hard constraint',
    head: ['Model', 'Fits', 'Tools', 'Tier', 'Private', 'Cost', 'Result'],
    modelInfo: (m) => `${num(m.context)} tokens, ${m.tools ? 'tools' : 'no tools'}, tier ${m.tier}, ${m.local ? 'local' : 'hosted'}, $${m.priceIn} in / $${m.priceOut} out per million`,
    yes: 'yes',
    no: 'no',
    na: 'not needed',
    cost: (x) => `$${x.toFixed(x < 0.001 ? 6 : 5)}`,
    results: { chosen: 'chosen', eligible: 'eligible', removed: 'removed' },
    whyTitle: 'Why each model stays or goes',
    reasons: {
      context: (r) => `the request needs ${num(r.need)} tokens and the context holds ${num(r.have)}`,
      tools: () => 'the request needs tools and this model has none',
      tier: (r) => `its tier is ${r.have} and the request needs at least ${r.need}`,
      private: () => 'the note is private and this model is hosted'
    },
    stays: (cost) => `passes every constraint; the request would cost $${cost.toFixed(6)}`,
    goes: (list) => `removed, whatever its price: ${list}`,
    verdictChosen: (name, n, total, cost) => `${name} is chosen: ${n} of ${total} models are eligible and it is the cheapest of them, $${cost.toFixed(6)} for this request.`,
    verdictOnly: (name, cost) => `${name} is chosen: it is the only eligible model ($${cost.toFixed(6)} for this request).`,
    verdictRefuse: 'REFUSE: no model satisfies the constraints. The router says so and does not pick the cheapest model that breaks one.',
    caption: (name, why) => `${name || 'This request'}: ${why}.`,
    note: 'Constraints are filters and costs are tie-breakers. A router that added a privacy penalty to the price of hosted models would send the long private note to the cheapest hosted model whenever the penalty was smaller than the saving; this one refuses.'
  }
};
