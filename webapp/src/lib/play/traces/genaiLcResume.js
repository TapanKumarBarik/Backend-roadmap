// Lesson 16 of the LangChain and LangGraph track: interrupt() does not wait. It ends the run, and a later call starts the node again from its first line.
// The lesson's Lab step 1 puts a counted "model call" that writes a draft above interrupt(), in one node or in a node of its own before the one that asks:
//   one node : model calls = 2 | the human saw 'Send this? draft number 1' | the state ends with 'draft number 2'
//   two nodes: model calls = 1 | the human saw 'Send this? draft number 1' | the state ends with 'draft number 1'
// This file replays that program as a list of steps. It runs nothing; the stepper shows one step at a time.

export const LAYOUTS = ['one', 'two'];
export const ANSWER = 'yes';

/** The four moments of the run: before anything, the first call (up to the pause), the pause, the second call (the answer). */
export const STEP_COUNT = 4;

/** Replays the run for a layout. Every event says which call made it and which node it belongs to. */
export function replay(layout) {
  const split = layout === 'two';
  const events = [];
  let modelCalls = 0;
  let draft = '';
  const modelCall = (call, node) => {
    modelCalls += 1;
    draft = `draft number ${modelCalls}`;
    events.push({ call, node, kind: 'model', text: `model call ${modelCalls}: ${draft}`, calls: modelCalls });
  };
  let question = '';
  let ok = '';
  // call 1: invoke(input, config)
  if (split) {
    events.push({ call: 1, node: 'write', kind: 'start' });
    modelCall(1, 'write');
    events.push({ call: 1, node: 'write', kind: 'saved', text: `checkpoint saved: draft = '${draft}'` });
    events.push({ call: 1, node: 'ask', kind: 'start' });
  } else {
    events.push({ call: 1, node: 'both', kind: 'start' });
    modelCall(1, 'both');
  }
  question = `Send this? ${draft}`;
  const node1 = split ? 'ask' : 'both';
  events.push({ call: 1, node: node1, kind: 'interrupt', text: `interrupt('${question}') ends the call` });
  const seen = question;
  // call 2: invoke(Command(resume='yes'), config)
  events.push({ call: 2, node: node1, kind: 'start' });
  if (!split) modelCall(2, 'both');
  events.push({ call: 2, node: node1, kind: 'answer', text: `interrupt() returns '${ANSWER}'` });
  ok = ANSWER;
  return { layout, events, modelCalls, seen, finalDraft: draft, ok, nextAtPause: node1 };
}

/** The lab's printed line for a layout. */
export const summaryLine = (r) => `${r.layout === 'two' ? 'two nodes' : 'one node '}: model calls = ${r.modelCalls} | the human saw '${r.seen}' | the state ends with '${r.finalDraft}'`;

/** The events visible at step i: 0 nothing, 1 call 1 up to the pause, 2 the pause (nothing new, a person is thinking), 3 call 2. */
export const visible = (r, i) => (i === 0 ? [] : r.events.filter((e) => (i >= 3 ? true : e.call === 1)));
/** The model calls made by step i. */
export const callsBy = (r, i) => visible(r, i).filter((e) => e.kind === 'model').length;
/** How many times the node that asks was started by step i. */
export const startsOf = (r, i) => visible(r, i).filter((e) => e.kind === 'start' && e.node === r.nextAtPause).length;
