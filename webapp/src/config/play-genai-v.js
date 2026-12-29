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
  }
};
