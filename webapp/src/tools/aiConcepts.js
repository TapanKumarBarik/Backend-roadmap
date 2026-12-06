// /ai-concepts/: the demos inside the page's concepts, the table of contents with the reader's own progress, and the self-check. The text of the page is plain
// HTML (so it is indexed and readable without this script); this file only brings the diagrams to life. Every number a demo shows comes from
// lib/aiConcepts/math.js or is a stated illustration. Text typed by the reader is only ever put on the page with textContent.
import './shell.js';
import { STEP_COLORS } from '../config/stepColors.js';
import '../styles/ai-concepts.css';
import { computeOptimal, contextFit, cosine, greedyTokens, guessBreakEven, guessValue, integrations, loraSize, nearest, softmax, weightsGb } from '../lib/aiConcepts/math.js';

const NS = 'http://www.w3.org/2000/svg';

/** A small element builder: h('button', { class: 'x', onclick }, 'text', child). */
function h(tag, attrs, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return node;
}

/** An SVG element: s('rect', { x: 1 }). */
function s(tag, attrs, ...kids) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) node.setAttribute(k, v);
  for (const kid of kids.flat()) if (kid != null) node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return node;
}

const fmt = new Intl.NumberFormat('en-US');
const pct = (x, digits = 0) => `${(x * 100).toFixed(digits)}%`;

/** A labelled slider. `onInput` gets the number. Returns { el, set }. */
function slider({ label, min, max, step = 1, value, format = (v) => String(v), onInput }) {
  const out = h('output', { class: 'ac-out' }, format(value));
  const input = h('input', { type: 'range', min, max, step, value, 'aria-label': label });
  input.addEventListener('input', () => { const v = Number(input.value); out.textContent = format(v); onInput(v); });
  const el = h('label', { class: 'ac-slider' }, h('span', { class: 'ac-slider__label' }, label), input, out);
  return { el, input, set(v) { input.value = v; out.textContent = format(v); } };
}

/** A row of buttons of which one is pressed. */
function segmented(options, value, onPick, label) {
  const row = h('div', { class: 'ac-seg', role: 'group', 'aria-label': label });
  const paint = (v) => { for (const b of row.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(v))); };
  for (const [v, text] of options) row.append(h('button', { type: 'button', class: 'ac-btn', 'data-v': v, onclick: () => { paint(v); onPick(v); } }, text));
  paint(value);
  return { el: row, paint };
}

/** A caption under a demo: what it shows and, when the numbers are made up, saying so. */
const note = (text) => h('p', { class: 'ac-demo__note' }, text);

/** Previous / next / reset controls for a step-through. `count` steps, `onChange(i)` paints step i. */
function stepper(count, onChange, labels = {}) {
  let i = 0;
  // A numbered chip for each step, in the step's colour (config/stepColors.js, the same as the lesson diagrams and the labs); a click jumps to that step.
  const chips = Array.from({ length: count }, (_, k) => h('button', { type: 'button', class: 'ac-stepchip', style: `--c:${STEP_COLORS[k % STEP_COLORS.length]}`, 'aria-label': `Step ${k + 1}`, onclick: () => go(k) }, String(k + 1)));
  const rail = h('div', { class: 'ac-steprail', role: 'group', 'aria-label': 'Steps' }, ...chips);
  const status = h('span', { class: 'ac-step', 'aria-live': 'polite' });
  const prev = h('button', { type: 'button', class: 'ac-btn', onclick: () => go(i - 1) }, labels.prev || 'Back');
  const next = h('button', { type: 'button', class: 'ac-btn ac-btn--go', onclick: () => go(i + 1) }, labels.next || 'Next step');
  const reset = h('button', { type: 'button', class: 'ac-btn', onclick: () => go(0) }, 'Start again');
  function go(n) {
    i = Math.max(0, Math.min(count - 1, n));
    prev.disabled = i === 0;
    next.disabled = i === count - 1;
    status.textContent = `Step ${i + 1} of ${count}`;
    chips.forEach((c, k) => { c.classList.toggle('is-active', k === i); c.classList.toggle('is-done', k < i); if (k === i) c.setAttribute('aria-current', 'step'); else c.removeAttribute('aria-current'); });
    onChange(i);
  }
  const el = h('div', { class: 'ac-stepper' }, rail, h('div', { class: 'ac-controls' }, prev, next, reset, status));
  go(0);
  return { el, go, get index() { return i; } };
}

const DEMOS = {};

// ------------------------------------------------------------------------------------------------------------------------------ the map

DEMOS.map = (root) => {
  const W = 960; const H = 560;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Concepts around the model; each box links to its section' });
  svg.append(s('rect', { x: 14, y: 14, width: W - 28, height: 490, class: 'm-frame' }));
  svg.append(s('text', { x: 30, y: 40, class: 'm-frame-label' }, 'The agent harness (22): builds the note, runs the tools, checks the reply, sets the limits'));
  const box = (id, x, y, w, hgt, num, title, kind, sub) => {
    const a = s('a', { href: `#${id}`, class: `m-node m-${kind}`, 'aria-label': `${num}. ${title}` });
    a.append(s('rect', { x, y, width: w, height: hgt }));
    a.append(s('text', { x: x + 12, y: y + 22, class: 'm-num' }, String(num).padStart(2, '0')));
    a.append(s('text', { x: x + 34, y: y + 22, class: 'm-title' }, title));
    if (sub) a.append(s('text', { x: x + 12, y: y + 42, class: 'm-sub' }, sub));
    svg.append(a);
  };
  const arrow = (x1, y1, x2, y2) => svg.append(s('path', { d: `M${x1} ${y1} L${x2} ${y2}`, class: 'm-arrow', 'marker-end': 'url(#m-head)' }));
  const defs = s('defs');
  defs.append(s('marker', { id: 'm-head', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, s('path', { d: 'M0 0 L10 5 L0 10 z', class: 'm-head' })));
  svg.prepend(defs);

  // what goes in
  box('system-prompt', 40, 70, 230, 56, 11, 'System prompt', 'in', 'the job and the rules');
  box('rag', 40, 140, 230, 56, 13, 'RAG', 'in', 'look it up, then speak');
  box('vector-database', 40, 210, 230, 56, 18, 'Vector database', 'in', 'finds pages by meaning');
  box('tool-calling', 40, 290, 230, 56, 14, 'Tool calling', 'in', 'ask, and your code acts');
  box('mcp', 40, 360, 230, 56, 15, 'MCP', 'in', 'one plug for every tool');
  for (const y of [98, 168, 238, 318, 388]) arrow(272, y, 372, 232 + (y - 98) * 0.08);
  // the model
  svg.append(s('rect', { x: 374, y: 170, width: 212, height: 150, class: 'm-model' }));
  svg.append(s('text', { x: 480, y: 204, class: 'm-model-title' }, 'Language model'));
  svg.append(s('text', { x: 480, y: 228, class: 'm-model-sub' }, 'text in, text out'));
  svg.append(s('text', { x: 480, y: 262, class: 'm-model-sub' }, 'tokens → embeddings →'));
  svg.append(s('text', { x: 480, y: 282, class: 'm-model-sub' }, 'attention → next token'));
  // what comes out and what watches it
  box('chain-of-thought', 690, 70, 230, 56, 17, 'Chain of thought', 'out', 'work it out on paper');
  box('agents', 690, 140, 230, 56, 16, 'Agents', 'out', 'act, look, repeat');
  box('hallucination', 690, 210, 230, 56, 12, 'Hallucination', 'risk', 'the confident guess');
  box('evals', 690, 290, 230, 56, 20, 'Evals', 'out', 'tests for every change');
  arrow(588, 232, 688, 98); arrow(588, 240, 688, 168); arrow(588, 250, 688, 238); arrow(588, 262, 688, 318);
  // how it is changed
  box('fine-tuning', 360, 340, 240, 56, 19, 'Fine-tuning', 'tune', 'change how it acts');
  box('lora', 360, 410, 240, 56, 21, 'LoRA', 'tune', 'a small add-on to do it cheaply');
  arrow(480, 340, 480, 322);
  // the model's insides
  svg.append(s('text', { x: 30, y: 490, class: 'm-part' }, 'Part 1, inside the model:'));
  const chips = [['neural-networks', 1, 'Nets'], ['training-inference', 2, 'Training'], ['tokenization', 3, 'Tokens'], ['embeddings', 4, 'Embed'], ['attention', 5, 'Attention'], ['transformers', 6, 'Transf.'], ['context-window', 7, 'Context'], ['scaling-laws', 8, 'Scaling'], ['pre-vs-post-training', 9, 'Pre/post'], ['llm', 10, 'LLMs']];
  chips.forEach(([id, n, t], i) => {
    const x = 200 + i * 75;
    const a = s('a', { href: `#${id}`, class: 'm-chip', 'aria-label': `${n}. ${t}` });
    a.append(s('rect', { x, y: 474, width: 69, height: 24 }));
    a.append(s('text', { x: x + 34.5, y: 490, class: 'm-chip-text' }, `${n} ${t}`));
    svg.append(a);
  });
  svg.append(s('text', { x: 30, y: 538, class: 'm-legend' }, 'Part 2, around the model: 11 to 22. The agent harness is the whole frame.'));
  root.append(svg);
};

// ------------------------------------------------------------------------------------------------------------------------------ 1 neural network

DEMOS.neuralnet = (root) => {
  const W1 = [[1.2, -0.8], [0.6, 0.9], [-1.0, 1.1]];
  const B1 = [0, -0.3, 0.2];
  const W2 = [1.4, -0.9, 1.1];
  const B2 = -0.2;
  const state = { x1: 0.8, x2: 0.3, w: 1.4 };
  const svg = s('svg', { viewBox: '0 0 360 230', role: 'img', 'aria-label': 'A network with two inputs, three hidden neurons and one output' });
  const inPos = [[50, 80], [50, 150]]; const hidPos = [[180, 45], [180, 115], [180, 185]]; const outPos = [310, 115];
  const edges = [];
  W1.forEach((row, j) => row.forEach((_, i) => { const e = s('line', { x1: inPos[i][0], y1: inPos[i][1], x2: hidPos[j][0], y2: hidPos[j][1], class: 'nn-edge' }); edges.push({ e, w: W1[j][i] }); svg.append(e); }));
  const outEdges = hidPos.map((p, j) => { const e = s('line', { x1: p[0], y1: p[1], x2: outPos[0], y2: outPos[1], class: 'nn-edge' + (j === 0 ? ' is-nudged' : '') }); svg.append(e); return e; });
  const circle = (p, r, cls) => { const c = s('circle', { cx: p[0], cy: p[1], r, class: cls }); svg.append(c); return c; };
  const inC = inPos.map((p) => circle(p, 15, 'nn-node'));
  const hidC = hidPos.map((p) => circle(p, 17, 'nn-node'));
  const outC = circle(outPos, 20, 'nn-node nn-out');
  const labels = [s('text', { x: 50, y: 56, class: 'nn-label' }, 'input 1'), s('text', { x: 50, y: 188, class: 'nn-label' }, 'input 2'), s('text', { x: 180, y: 12, class: 'nn-label' }, 'hidden layer'), s('text', { x: 310, y: 160, class: 'nn-label' }, 'output')];
  labels.forEach((l) => svg.append(l));
  svg.append(s('text', { x: 262, y: 62, class: 'nn-tag', 'text-anchor': 'middle' }, 'the weight you nudge'));
  const result = h('p', { class: 'ac-result', 'aria-live': 'polite' });
  function paint() {
    const x = [state.x1, state.x2];
    const hid = W1.map((row, j) => Math.max(0, row[0] * x[0] + row[1] * x[1] + B1[j]));
    const w2 = [state.w, W2[1], W2[2]];
    const z = hid.reduce((a, v, j) => a + v * w2[j], 0) + B2;
    const out = 1 / (1 + Math.exp(-z));
    edges.forEach(({ e, w }) => { e.style.strokeWidth = String(0.6 + Math.abs(w) * 1.6); e.classList.toggle('is-neg', w < 0); });
    outEdges.forEach((e, j) => { e.style.strokeWidth = String(0.6 + Math.abs(w2[j]) * 1.6); e.classList.toggle('is-neg', w2[j] < 0); });
    inC.forEach((c, i) => { c.style.fillOpacity = String(0.15 + 0.85 * x[i]); });
    const top = Math.max(1, ...hid);
    hidC.forEach((c, j) => { c.style.fillOpacity = String(0.1 + 0.9 * (hid[j] / top)); });
    outC.style.fillOpacity = String(0.15 + 0.85 * out);
    result.textContent = `Output: ${out.toFixed(2)}. The signal moved through the network as a sum of weight times input at every neuron.`;
  }
  const controls = h('div', { class: 'ac-controls ac-controls--col' },
    slider({ label: 'Input 1', min: 0, max: 1, step: 0.05, value: state.x1, format: (v) => v.toFixed(2), onInput: (v) => { state.x1 = v; paint(); } }).el,
    slider({ label: 'Input 2', min: 0, max: 1, step: 0.05, value: state.x2, format: (v) => v.toFixed(2), onInput: (v) => { state.x2 = v; paint(); } }).el,
    slider({ label: 'Nudge one weight', min: -2, max: 3, step: 0.1, value: state.w, format: (v) => v.toFixed(1), onInput: (v) => { state.w = v; paint(); } }).el);
  root.append(svg, controls, result, note('Brighter circles mean a stronger signal; thick lines are big weights and dashed lines are negative ones. Training is the search for good weights, instead of you moving that slider by hand. The weights here are made up for the demo.'));
  paint();
};

// ------------------------------------------------------------------------------------------------------------------------------ 2 gradient descent

DEMOS.descent = (root) => {
  const W0 = -1; const MIN = 3; const LO = -2; const HI = 8;
  const state = { w: W0, lr: 0.2, steps: 0 };
  const loss = (w) => (w - MIN) ** 2 + 0.3;
  const svg = s('svg', { viewBox: '0 0 360 220', role: 'img', 'aria-label': 'A loss curve with a ball that rolls toward the lowest point' });
  const X = (w) => 20 + ((w - LO) / (HI - LO)) * 320;
  const Y = (l) => 200 - Math.min(l, 26) * 6.4;
  let d = '';
  for (let w = LO; w <= HI + 1e-9; w += 0.1) d += `${d ? 'L' : 'M'}${X(w).toFixed(1)} ${Y(loss(w)).toFixed(1)} `;
  svg.append(s('path', { d, class: 'gd-curve' }));
  svg.append(s('line', { x1: 20, y1: 202, x2: 340, y2: 202, class: 'gd-axis' }));
  svg.append(s('text', { x: 180, y: 218, class: 'nn-label' }, 'one weight'));
  svg.append(s('text', { x: 22, y: 14, class: 'nn-label', 'text-anchor': 'start' }, 'error (loss)'));
  const best = s('circle', { cx: X(MIN), cy: Y(0.3), r: 4, class: 'gd-best' }); svg.append(best);
  const ball = s('circle', { cx: 0, cy: 0, r: 9, class: 'gd-ball' }); svg.append(ball);
  const readout = h('p', { class: 'ac-result', 'aria-live': 'polite' });
  function paint() {
    const w = Math.max(LO, Math.min(HI, state.w));
    ball.setAttribute('cx', X(w)); ball.setAttribute('cy', Y(loss(state.w)));
    const out = state.w < LO || state.w > HI;
    const l = loss(state.w);
    let verdict = 'Rolling downhill.';
    if (out || !Number.isFinite(l) || l > 400) verdict = 'It overshot so far that the error is growing: the learning rate is too high and training has diverged.';
    else if (l < 0.31) verdict = 'It reached the bottom: the error cannot get much lower.';
    else if (state.steps > 3 && state.lr >= 0.95 && state.lr <= 1.05) verdict = 'It jumps from one side to the other and never settles.';
    else if (state.lr < 0.06 && state.steps > 0) verdict = 'Too small a step: it is moving, but it will take very long.';
    readout.textContent = `Step ${state.steps}. Weight ${out ? 'far off the chart' : state.w.toFixed(2)}, error ${l > 1000 ? 'huge' : l.toFixed(2)}. ${verdict}`;
  }
  const step = () => { state.w -= state.lr * 2 * (state.w - MIN); state.steps += 1; paint(); };
  const controls = h('div', { class: 'ac-controls' },
    h('button', { type: 'button', class: 'ac-btn ac-btn--go', onclick: step }, 'One step'),
    h('button', { type: 'button', class: 'ac-btn', onclick: () => { for (let i = 0; i < 10; i += 1) step(); } }, '10 steps'),
    h('button', { type: 'button', class: 'ac-btn', onclick: () => { state.w = W0; state.steps = 0; paint(); } }, 'Reset'));
  const lr = slider({ label: 'Learning rate (size of each nudge)', min: 0.02, max: 1.2, step: 0.02, value: state.lr, format: (v) => v.toFixed(2), onInput: (v) => { state.lr = v; paint(); } });
  root.append(svg, lr.el, controls, readout, h('p', { class: 'ac-inference' }, h('strong', null, 'Inference is the opposite: '), 'the weights stay exactly where training left them, and your prompt is just run through. Nothing you type changes them.'));
  paint();
};

// ------------------------------------------------------------------------------------------------------------------------------ 3 tokenizer

const TOY_VOCAB = [' the', ' a', ' of', ' to', ' and', ' in', ' is', ' it', ' cat', ' sat', ' on', ' mat', ' straw', ' hello', ' world', ' use', ' very', ' un', ' language', ' model',
  'the', 'ing', 'tion', 'ed', 'er', 'es', 'ly', 'un', 're', 'pre', 'token', 'Token', 'iz', 'ize', 'ation', 'able', 'believ', 'believe', 'learn', 'model', 'language', 'trans', 'former', 'embed', 'ding', 'attention',
  'AI', 'GPT', 'Chat', 'Hello', 'hello', 'world', 'cat', 'dog', 'straw', 'berry', 'ful', 'ness', 'is', 'use', 'fu', 'ab', 'bl',
  '.', ',', '!', '?', ' ', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z',
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'];

DEMOS.tokenizer = (root) => {
  const input = h('textarea', { class: 'ac-textarea', rows: 2, 'aria-label': 'Text to split into tokens', spellcheck: 'false' });
  input.value = 'Tokenization is unbelievably useful.';
  const chips = h('div', { class: 'ac-chips', 'aria-live': 'polite' });
  const stats = h('p', { class: 'ac-result' });
  const ids = new Map(TOY_VOCAB.map((p, i) => [p, 1000 + i * 7]));
  function paint() {
    const tokens = greedyTokens(input.value, TOY_VOCAB);
    chips.replaceChildren(...tokens.map((t, i) => h('span', { class: `ac-chip c${i % 6}${t.known ? '' : ' is-unknown'}`, title: t.known ? `token ${ids.get(t.text)}` : 'not in the toy vocabulary' },
      h('span', { class: 'ac-chip__t' }, t.text.replace(/ /g, '␣')), h('small', null, t.known ? String(ids.get(t.text)) : '?'))));
    const n = tokens.length;
    stats.textContent = n ? `${n} token${n === 1 ? '' : 's'} for ${input.value.length} characters: ${(input.value.length / n).toFixed(1)} characters per token.` : 'Type something.';
  }
  input.addEventListener('input', paint);
  const samples = h('div', { class: 'ac-controls' }, ...['strawberry', 'unbelievable', '12345678', 'ChatGPT is great!', 'the cat sat on the mat'].map((t) => h('button', { type: 'button', class: 'ac-btn', onclick: () => { input.value = t; paint(); } }, t)));
  root.append(input, samples, chips, stats, note(`The ␣ mark is a space. This toy tokenizer has only ${TOY_VOCAB.length} pieces and matches the longest piece first, which is what a real one does at the end. A real vocabulary is learned from data and has 100,000 or more pieces, so its splits differ. The numbers are made up.`));
  paint();
};

// ------------------------------------------------------------------------------------------------------------------------------ 4 embeddings

const WORD_POINTS = (() => {
  const groups = { animal: [['cat', 18, 0.9], ['kitten', 24, 0.78], ['dog', 10, 0.95], ['puppy', 15, 0.72], ['horse', 5, 0.62]],
    vehicle: [['car', 105, 0.9], ['truck', 98, 0.95], ['bus', 112, 0.78], ['bicycle', 121, 0.7]],
    fruit: [['apple', 200, 0.9], ['banana', 211, 0.8], ['pear', 193, 0.7], ['grape', 221, 0.74]],
    city: [['paris', 290, 0.9], ['london', 299, 0.84], ['tokyo', 311, 0.95], ['rome', 281, 0.7]] };
  const out = [];
  for (const [kind, list] of Object.entries(groups)) for (const [id, deg, r] of list) { const a = (deg * Math.PI) / 180; out.push({ id, kind, v: [Math.cos(a) * r, Math.sin(a) * r] }); }
  return out;
})();

DEMOS.embeddings = (root) => {
  const svg = s('svg', { viewBox: '-1.15 -1.15 2.3 2.3', role: 'group', 'aria-label': 'Words placed by meaning. Choose one to see its neighbours.', class: 'em-svg' });
  svg.append(s('line', { x1: -1.1, y1: 0, x2: 1.1, y2: 0, class: 'em-axis' }), s('line', { x1: 0, y1: -1.1, x2: 0, y2: 1.1, class: 'em-axis' }));
  const dots = new Map(); const lines = s('g'); svg.append(lines);
  for (const p of WORD_POINTS) {
    const g = s('g', { class: `em-dot k-${p.kind}`, tabindex: 0, role: 'button', 'aria-label': p.id });
    g.append(s('circle', { cx: p.v[0], cy: -p.v[1], r: 0.045 }), s('text', { x: p.v[0], y: -p.v[1] - 0.075 }, p.id));
    const pick = () => choose(p.id);
    g.addEventListener('click', pick); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    dots.set(p.id, g); svg.append(g);
  }
  const list = h('ol', { class: 'ac-rank', 'aria-live': 'polite' });
  function choose(id) {
    const me = WORD_POINTS.find((p) => p.id === id);
    const near = nearest(me.v, WORD_POINTS, 3, id);
    for (const [k, g] of dots) { g.classList.toggle('is-me', k === id); g.classList.toggle('is-near', near.some((n) => n.id === k)); }
    lines.replaceChildren(...near.map((n) => { const q = WORD_POINTS.find((p) => p.id === n.id); return s('line', { x1: me.v[0], y1: -me.v[1], x2: q.v[0], y2: -q.v[1], class: 'em-link' }); }));
    list.replaceChildren(h('li', { class: 'ac-rank__head' }, `Closest to “${id}” (cosine similarity):`), ...near.map((n) => h('li', null, h('span', null, n.id), h('b', null, n.score.toFixed(2)))));
  }
  root.append(svg, list, note('Click a word. These 2-D positions are placed by hand to show the idea: real embeddings have hundreds or thousands of dimensions and are learned. Closeness here is the angle from the centre, which is what cosine similarity measures.'));
  choose('cat');
};

// ------------------------------------------------------------------------------------------------------------------------------ 5 attention

DEMOS.attention = (root) => {
  const words = ['The', 'animal', 'didn’t', 'cross', 'the', 'street', 'because', 'it', 'was', 'too', 'tired'];
  const special = { 7: { 1: 3.2, 10: 1.4, 5: 1.0, 6: 0.6, 3: 0.4 }, 10: { 1: 2.0, 9: 1.5, 8: 1.2, 7: 1.0 }, 2: { 1: 1.8, 3: 1.5 }, 3: { 1: 1.5, 2: 1.3, 5: 1.8 }, 5: { 3: 1.6, 4: 1.2 }, 1: { 0: 1.5, 2: 0.8 } };
  const state = { at: 7, causal: false };
  const row = h('div', { class: 'at-row', role: 'group', 'aria-label': 'Choose a word' });
  const out = h('p', { class: 'ac-result', 'aria-live': 'polite' });
  const buttons = words.map((w, i) => { const b = h('button', { type: 'button', class: 'at-word', onclick: () => { state.at = i; paint(); } }, h('span', null, w), h('small', null)); row.append(b); return b; });
  function weightsFor(i) {
    const scores = words.map((_, j) => (i === j ? 1.2 : 0) + (Math.abs(i - j) === 1 ? 0.6 : 0) + ((special[i] && special[i][j]) || 0) - (state.causal && j > i ? 99 : 0));
    return softmax(scores, 1);
  }
  function paint() {
    const w = weightsFor(state.at);
    buttons.forEach((b, j) => {
      b.setAttribute('aria-pressed', String(j === state.at));
      b.style.setProperty('--a', String(w[j]));
      b.querySelector('small').textContent = w[j] > 0.005 ? pct(w[j]) : '–';
      b.disabled = false;
    });
    const top = w.map((x, j) => [x, j]).sort((a, b) => b[0] - a[0]).filter(([, j]) => j !== state.at).slice(0, 2);
    out.textContent = `“${words[state.at]}” takes ${top.map(([x, j]) => `${pct(x)} of its information from “${words[j]}”`).join(' and ')}.${state.causal && state.at < words.length - 1 ? ' In this mode it cannot look at words after it.' : ''}`;
  }
  const mode = h('label', { class: 'ac-check' }, h('input', { type: 'checkbox', onchange: (e) => { state.causal = e.target.checked; paint(); } }), ' Chatbot mode: a word may only look at the words before it');
  root.append(h('p', { class: 'ac-demo__lead' }, 'Choose a word and see where it looks. Darker means more attention.'), row, mode, out, note('The weights are hand-set to show the idea, not read from a real model. Each row is made to add up to 100%, the way the softmax step in a real model does.'));
  paint();
};

// ------------------------------------------------------------------------------------------------------------------------------ 6 transformer

DEMOS.transformer = (root) => {
  const parts = [
    ['Text becomes tokens', 'The prompt is cut into token IDs.'],
    ['Embeddings, plus position', 'Each ID becomes a list of numbers, and the order of the words is added in.'],
    ['Attention', 'Every token looks at the tokens before it and gathers what matters. This is where context is mixed in.'],
    ['Feed-forward network', 'Each token is processed on its own by a small neural network, which stores much of what the model has learned.'],
    ['× N blocks', 'Attention plus feed-forward is one block. The same recipe is stacked dozens of times, each block refining the picture. Shortcut connections and normalisation keep training stable.'],
    ['Scores for every token', 'The top of the stack turns the last position into one score for each token in the vocabulary: how likely is it to come next?'],
    ['Pick the next token', 'One token is chosen, added to the text, and the whole pass runs again for the next one.']
  ];
  const svg = s('svg', { viewBox: '0 0 300 420', role: 'img', 'aria-label': 'The stages of a transformer, bottom to top' });
  const ys = [370, 318, 246, 196, 142, 88, 38];
  const nodes = parts.map(([t], i) => {
    const big = i === 2 || i === 3;
    const g = s('g', { class: 'tf-box' + (big ? ' tf-box--in-block' : '') });
    g.append(s('rect', { x: big ? 44 : 30, y: ys[i] - 20, width: big ? 190 : 220, height: 40 }), s('text', { x: 140, y: ys[i] + 5 }, t));
    svg.append(g); return g;
  });
  svg.append(s('rect', { x: 26, y: 166, width: 228, height: 106, class: 'tf-block' }));
  svg.append(s('text', { x: 262, y: 222, class: 'tf-xn' }, '×N'));
  svg.append(s('path', { d: 'M140 350 V338 M140 298 V266 M140 226 V216 M140 176 V162 M140 122 V108 M140 68 V58', class: 'tf-flow' }));
  svg.append(s('path', { d: 'M34 246 C8 246 8 196 34 196', class: 'tf-skip' }), s('text', { x: 4, y: 226, class: 'nn-tag' }, ''));
  const body = h('p', { class: 'ac-result', 'aria-live': 'polite' });
  const st = stepper(parts.length, (i) => {
    nodes.forEach((g, j) => g.classList.toggle('is-on', j === i));
    body.replaceChildren(h('strong', null, parts[i][0] + '. '), parts[i][1]);
  });
  root.append(svg, st.el, body, note('Read it bottom to top. A chatbot model is the decoder-only version: each position can look only backwards, which is what lets it write one token after another.'));
};

// ------------------------------------------------------------------------------------------------------------------------------ 7 context window

DEMOS.context = (root) => {
  const state = { win: 8192, system: 400, docs: 3000, chat: 1500, answer: 1000 };
  const question = 80;
  const bar = h('div', { class: 'cx-bar', role: 'img' });
  const legend = h('ul', { class: 'cx-legend' });
  const out = h('p', { class: 'ac-result', 'aria-live': 'polite' });
  const COLORS = [['system', 'System prompt', 'c0'], ['docs', 'Retrieved documents', 'c1'], ['chat', 'Chat so far', 'c2'], ['question', 'New question', 'c3'], ['answer', 'Room for the answer', 'c4']];
  function paint() {
    const parts = [{ id: 'system', tokens: state.system }, { id: 'docs', tokens: state.docs }, { id: 'chat', tokens: state.chat }, { id: 'question', tokens: question }, { id: 'answer', tokens: state.answer }];
    const fit = contextFit(parts, state.win);
    const scale = Math.max(fit.total, state.win);
    bar.replaceChildren(...COLORS.map(([id, , cls]) => h('i', { class: cls, style: `width:${(parts.find((p) => p.id === id).tokens / scale) * 100}%` })));
    bar.append(h('b', { class: 'cx-limit', style: `left:${(state.win / scale) * 100}%`, title: 'end of the window' }));
    bar.setAttribute('aria-label', `${fmt.format(fit.total)} tokens in a window of ${fmt.format(state.win)}`);
    legend.replaceChildren(...COLORS.map(([id, label, cls]) => h('li', null, h('i', { class: cls }), `${label}: ${fmt.format(parts.find((p) => p.id === id).tokens)}`)));
    if (fit.fits) out.textContent = `Fits. ${fmt.format(fit.total)} of ${fmt.format(state.win)} tokens used, ${fmt.format(fit.left)} to spare.`;
    else if (fit.over <= state.chat) out.textContent = `Over by ${fmt.format(fit.over)} tokens. The application has to drop or summarise the oldest ${fmt.format(fit.over)} tokens of chat: the model will no longer see the start of the conversation.`;
    else out.textContent = `Over by ${fmt.format(fit.over)} tokens, even with no chat history. Something bigger has to give: fewer documents, a shorter system prompt, or a larger window.`;
    out.classList.toggle('is-bad', !fit.fits);
  }
  const sel = h('select', { class: 'ac-select', 'aria-label': 'Window size', onchange: (e) => { state.win = Number(e.target.value); paint(); } }, ...[4096, 8192, 32768, 128000].map((n) => h('option', { value: n, selected: n === state.win }, `${fmt.format(n)} tokens`)));
  const f = fmt.format;
  root.append(h('label', { class: 'ac-slider' }, h('span', { class: 'ac-slider__label' }, 'Window size'), sel),
    slider({ label: 'System prompt', min: 0, max: 2000, step: 50, value: state.system, format: f, onInput: (v) => { state.system = v; paint(); } }).el,
    slider({ label: 'Retrieved documents', min: 0, max: 60000, step: 500, value: state.docs, format: f, onInput: (v) => { state.docs = v; paint(); } }).el,
    slider({ label: 'Chat so far', min: 0, max: 60000, step: 500, value: state.chat, format: f, onInput: (v) => { state.chat = v; paint(); } }).el,
    slider({ label: 'Room kept for the answer', min: 200, max: 8000, step: 100, value: state.answer, format: f, onInput: (v) => { state.answer = v; paint(); } }).el,
    bar, legend, out, note('Sizes are in tokens. A 300-page book is very roughly 100,000 tokens. The window counts the prompt and the answer together.'));
  paint();
};

// ------------------------------------------------------------------------------------------------------------------------------ 8 scaling laws

DEMOS.scaling = (root) => {
  const sizes = [1, 3, 7, 13, 34, 70, 175, 405, 1000];
  const examples = [['GPT-3', 175e9, 300e9], ['Gopher', 280e9, 300e9], ['Chinchilla', 70e9, 1.4e12]];
  const out = h('div', { class: 'ac-facts', 'aria-live': 'polite' });
  const svg = s('svg', { viewBox: '0 0 320 170', role: 'img', 'aria-label': 'Error falls in a straight line on a log-log chart as models grow' });
  svg.append(s('line', { x1: 30, y1: 140, x2: 305, y2: 140, class: 'gd-axis' }), s('line', { x1: 30, y1: 140, x2: 30, y2: 10, class: 'gd-axis' }));
  svg.append(s('path', { d: 'M34 30 L300 118', class: 'sl-line' }));
  svg.append(s('text', { x: 168, y: 162, class: 'nn-label' }, 'model size (log scale) →'), s('text', { x: 36, y: 20, class: 'nn-label', 'text-anchor': 'start' }, 'error (log scale)'));
  const mark = s('circle', { r: 7, class: 'gd-ball' }); svg.append(mark);
  const toNum = (x) => (x >= 1e12 ? `${(x / 1e12).toFixed(1)} trillion` : `${(x / 1e9).toFixed(0)} billion`);
  const sci = (x) => { const e = Math.floor(Math.log10(x)); return `${(x / 10 ** e).toFixed(1)} × 10^${e}`; };
  function paint(i) {
    const params = sizes[i] * 1e9; const c = computeOptimal(params);
    const t = (Math.log10(sizes[i]) - 0) / 3;
    mark.setAttribute('cx', 34 + t * 266); mark.setAttribute('cy', 30 + t * 88);
    out.replaceChildren(h('p', null, h('strong', null, `${sizes[i] >= 1000 ? '1 trillion' : sizes[i] + ' billion'} parameters`), ` would want about ${toNum(c.tokens)} training tokens (20 per parameter) and about ${sci(c.flops)} floating-point operations (6 per parameter per token).`),
      h('p', { class: 'ac-demo__note' }, `That much text is very roughly ${fmt.format(Math.round(c.tokens / 1e5))} books of 100,000 tokens each.`));
  }
  const sl = slider({ label: 'Model size', min: 0, max: sizes.length - 1, step: 1, value: 5, format: (i) => (sizes[i] >= 1000 ? '1T' : `${sizes[i]}B`), onInput: paint });
  const table = h('table', { class: 'ac-table' }, h('caption', null, 'Tokens per parameter in three real models'),
    h('thead', null, h('tr', null, h('th', null, 'Model'), h('th', null, 'Parameters'), h('th', null, 'Training tokens'), h('th', null, 'Per parameter'))),
    h('tbody', null, ...examples.map(([n, p, t]) => h('tr', null, h('td', null, n), h('td', null, toNum(p)), h('td', null, toNum(t)), h('td', null, (t / p).toFixed(1))))));
  root.append(svg, sl.el, out, table, note('The line is the shape of a power law, not measured data. GPT-3 and Gopher saw about 300 billion tokens; Chinchilla matched Gopher’s compute with a quarter of the parameters and about 1.4 trillion tokens (Hoffmann et al., 2022).'));
  paint(5);
};

// ------------------------------------------------------------------------------------------------------------------------------ 9 pre- vs post-training

DEMOS.posttraining = (root) => {
  const stages = {
    base: ['Pre-trained base model', 'How do I reset my password? How do I change my username? How do I delete my account? Frequently asked questions, page 1 of 4.', ['Learned from a huge amount of text', 'Continues text; it was never told to answer', 'Knowledge is there, manners are not']],
    sft: ['After supervised fine-tuning', 'To reset your password, open Settings, choose Security, then select “Reset password”. You will be emailed a link.', ['Shown thousands of good example conversations', 'Now answers the question it was asked', 'Format is right, judgement is still rough']],
    pref: ['After preference tuning', 'Happy to help. Open Settings, choose Security, then Reset password, and follow the link we email you. If it does not arrive, check spam, and tell me which service you mean if this is not the one you were after.', ['Shown pairs of answers and rewarded for the better one', 'Helpful, polite, and careful about what it should not do', 'Costs a tiny fraction of pre-training']]
  };
  const bubble = h('blockquote', { class: 'ac-bubble' }); const bullets = h('ul', { class: 'ac-bullets' }); const title = h('h4', { class: 'ac-demo__h' });
  const seg = segmented([['base', '1. Pre-trained'], ['sft', '2. Supervised'], ['pref', '3. Preference-tuned']], 'base', (k) => paint(k), 'Training stage');
  function paint(k) { const [t, a, b] = stages[k]; title.textContent = t; bubble.textContent = a; bullets.replaceChildren(...b.map((x) => h('li', null, x))); }
  root.append(h('p', { class: 'ac-demo__lead' }, h('strong', null, 'Prompt: '), '“How do I reset my password?”'), seg.el, title, bubble, bullets, note('These three answers were written for this page to show the difference; they are not copied from a real model.'));
  paint('base');
};

// ------------------------------------------------------------------------------------------------------------------------------ 10 generating text

DEMOS.generate = (root) => {
  const first = { logits: [[' Paris', 9.0], [' a', 5.5], [' the', 5.0], [' Lyon', 4.0], [' located', 3.5]] };
  const second = {
    ' Paris': [['.', 7.0], [',', 6.2], [' and', 4.5], [' is', 4.3], ['!', 3.0]],
    ' a': [[' city', 7.0], [' major', 5.6], [' large', 5.2], [' country', 3.0], [' place', 2.8]],
    ' the': [[' city', 6.0], [' capital', 5.8], [' largest', 5.0], [' French', 4.4], [' seat', 3.3]],
    ' Lyon': [[',', 6.0], ['.', 5.9], [' –', 4.0], [' and', 3.9], [' is', 3.1]],
    ' located': [[' in', 8.0], [' on', 4.6], [' near', 4.4], [' at', 3.6], [' within', 3.2]]
  };
  const state = { temp: 1, text: [], depth: 0, last: null };
  const prompt = 'The capital of France is';
  const line = h('p', { class: 'gen-line', 'aria-live': 'polite' });
  const bars = h('div', { class: 'gen-bars' });
  const status = h('p', { class: 'ac-demo__note' });
  const table = () => (state.depth === 0 ? first.logits : state.depth === 1 ? second[state.last] : null);
  function paint() {
    line.replaceChildren(prompt, h('b', null, state.text.join('')));
    const t = table();
    if (!t) { bars.replaceChildren(h('p', { class: 'ac-result' }, 'The demo stops here. A real model keeps going: every new token is added to the text and the whole calculation is repeated, until it picks an “end” token.')); status.textContent = ''; return; }
    const p = softmax(t.map((x) => x[1]), state.temp);
    bars.replaceChildren(...t.map(([w, ], i) => h('div', { class: 'gen-row' }, h('code', null, JSON.stringify(w).slice(1, -1) || '␣'), h('span', { class: 'gen-track' }, h('i', { style: `width:${p[i] * 100}%` })), h('b', null, pct(p[i], p[i] < 0.1 ? 1 : 0)))));
    status.textContent = `Raw scores in the table are made up; the odds are the real softmax of them at temperature ${state.temp.toFixed(1)}.`;
  }
  function choose(mode) {
    const t = table(); if (!t) return;
    const p = softmax(t.map((x) => x[1]), state.temp);
    let k = 0;
    if (mode === 'greedy') k = p.indexOf(Math.max(...p));
    else { let r = Math.random(); k = p.findIndex((x) => (r -= x) < 0); if (k < 0) k = 0; }
    state.text.push(t[k][0]); if (state.depth === 0) state.last = t[k][0]; state.depth += 1; paint();
  }
  const controls = h('div', { class: 'ac-controls' },
    h('button', { type: 'button', class: 'ac-btn ac-btn--go', onclick: () => choose('greedy') }, 'Take the most likely'),
    h('button', { type: 'button', class: 'ac-btn', onclick: () => choose('sample') }, 'Roll the dice by the odds'),
    h('button', { type: 'button', class: 'ac-btn', onclick: () => { state.text = []; state.depth = 0; state.last = null; paint(); } }, 'Reset'));
  root.append(line, slider({ label: 'Temperature', min: 0.1, max: 2.5, step: 0.1, value: 1, format: (v) => v.toFixed(1), onInput: (v) => { state.temp = v; paint(); } }).el, bars, controls, status, note('The model scores every token in its vocabulary for what comes next; five are shown. Low temperature piles the odds onto the leader; high temperature spreads them out. A real model recomputes all of this from everything written so far.'));
  paint();
};

// ------------------------------------------------------------------------------------------------------------------------------ 11 system prompt

DEMOS.systemprompt = (root) => {
  const SYSTEM = 'You are Sprout, the assistant for Fernwood Plants. Keep answers short and friendly. Only talk about plants and orders.';
  const script = [['Can I return this?', 'Sure. Could you tell me what you would like to return, and where you bought it?', 'Hi, I’m Sprout from Fernwood Plants. Which plant would you like to return? Send me your order number and I’ll help.'],
    ['It’s the monstera.', 'Thanks. Is it a plant or a monstera-print item? What is the issue?', 'Thanks! What went wrong with the monstera: damaged in transit, or not what you expected?'],
    ['Damaged leaves.', 'I’m sorry to hear that. Could you describe what happened?', 'Sorry about that! Please send a photo of the leaves and your order number, and I’ll sort it out.']];
  const state = { on: true, n: 1 };
  const chat = h('div', { class: 'sp-chat', 'aria-live': 'polite' }); const payload = h('pre', { class: 'sp-payload' }); const counts = h('p', { class: 'ac-result' });
  function paint() {
    chat.replaceChildren(...script.slice(0, state.n).flatMap(([q, a, b]) => [h('p', { class: 'sp-me' }, q), h('p', { class: 'sp-bot' }, state.on ? b : a)]));
    const lines = [];
    for (let i = 0; i < state.n; i += 1) {
      const sent = [];
      if (state.on) sent.push(`[system]    ${SYSTEM}`);
      for (let j = 0; j <= i; j += 1) { sent.push(`[user]      ${script[j][0]}`); if (j < i) sent.push(`[assistant] ${state.on ? script[j][2] : script[j][1]}`); }
      lines.push(`— request ${i + 1} —`, ...sent, '');
    }
    payload.textContent = lines.join('\n');
    counts.textContent = state.on ? `After ${state.n} message${state.n === 1 ? '' : 's'}, the system prompt has been sent ${state.n} time${state.n === 1 ? '' : 's'}: once with every request, plus all the chat so far.` : 'Without a system prompt the model has to guess who it is, and who the customer is talking to.';
  }
  const toggle = h('label', { class: 'ac-check' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { state.on = e.target.checked; paint(); } }), ' Include Sprout’s system prompt');
  const more = h('div', { class: 'ac-controls' }, h('button', { type: 'button', class: 'ac-btn ac-btn--go', onclick: () => { state.n = Math.min(script.length, state.n + 1); paint(); } }, 'Customer sends another message'), h('button', { type: 'button', class: 'ac-btn', onclick: () => { state.n = 1; paint(); } }, 'Reset'));
  root.append(toggle, chat, more, h('h4', { class: 'ac-demo__h' }, 'What is really sent to the model'), payload, counts, note('The replies are written for this page to show the difference.'));
  paint();
};

// ------------------------------------------------------------------------------------------------------------------------------ 12 hallucination: guessing

DEMOS.guess = (root) => {
  const state = { p: 0.25, penalty: 0 };
  const bars = h('div', { class: 'gs-bars' }); const out = h('p', { class: 'ac-result', 'aria-live': 'polite' });
  function paint() {
    const g = guessValue(state.p, state.penalty); const be = guessBreakEven(state.penalty);
    const scale = 1;
    const row = (label, v, cls) => h('div', { class: 'gs-row' }, h('span', null, label), h('span', { class: 'gs-track' }, h('i', { class: cls + (v < 0 ? ' is-neg' : ''), style: `width:${Math.min(100, Math.abs(v) / scale * 100)}%` })), h('b', null, `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`));
    bars.replaceChildren(row('Guess', g, 'gs-guess'), row('Leave blank', 0, 'gs-blank'));
    if (state.penalty === 0) out.textContent = `With no penalty for a wrong answer, a guess is never worse than a blank (here ${g.toFixed(2)} against 0), so a model scored this way learns never to say “I don’t know”.`;
    else out.textContent = g > 0 ? `With a penalty of ${state.penalty}, guessing still pays at ${pct(state.p)} sure, because that is above the break-even point of ${pct(be)}.` : `With a penalty of ${state.penalty}, below ${pct(be)} sure it is better to leave it blank. A model scored this way has a reason to say “I don’t know”.`;
  }
  const pen = segmented([['0', 'No penalty'], ['1', 'Wrong costs 1 point'], ['3', 'Wrong costs 3 points']], '0', (v) => { state.penalty = Number(v); paint(); }, 'Penalty for a wrong answer');
  root.append(h('p', { class: 'ac-demo__lead' }, 'A question is worth 1 point if right. How should a student (or a model) play it?'), slider({ label: 'How sure you are of your answer', min: 0, max: 1, step: 0.01, value: state.p, format: (v) => pct(v), onInput: (v) => { state.p = v; paint(); } }).el, pen.el, bars, out, note('Expected score per question = chance right × 1 − chance wrong × penalty. This is the grading incentive that the 2025 paper “Why Language Models Hallucinate” argues pushes models to guess.'));
  paint();
};

// ------------------------------------------------------------------------------------------------------------------------------ 13 RAG

DEMOS.rag = (root) => {
  const state = { q: 'cactus', rag: false, idk: false };
  const Q = { cactus: 'How often should I water my cactus?', refund: 'What is your refund policy?' };
  const PAGE = { cactus: 'Cactus care guide: water every two to three weeks in the growing season, and hardly at all in winter.', refund: null };
  const pipe = h('ol', { class: 'rg-pipe' }); const answer = h('div', { class: 'rg-answer', 'aria-live': 'polite' });
  function result() {
    if (!state.rag) return state.q === 'cactus' ? ['bad', 'A little water every day keeps it healthy.', 'Made up. A cactus would rot.'] : ['bad', 'You can return any plant within 90 days for a full refund.', 'Made up. The model has never seen this shop’s policy.'];
    if (state.q === 'cactus') return ['good', 'Water it every two to three weeks in the growing season, and hardly at all in winter. (Source: cactus care guide)', 'Read from the page it was given.'];
    return state.idk ? ['good', 'I can’t find our refund policy in the pages I have, so I don’t want to guess. Please ask the shop directly.', 'Allowed to leave the question blank.'] : ['bad', 'Plants can usually be returned within 30 days if they arrive damaged.', 'The search found nothing relevant, and with no permission to say “I don’t know” the model stretched for an answer.'];
  }
  function paint() {
    const found = state.rag && PAGE[state.q];
    pipe.replaceChildren(...[['Question', true], ['Search the shop’s guides', state.rag], [found ? 'Add the cactus page to the note' : 'Add what was found (nothing relevant)', state.rag], ['Model answers', true]].map(([t, on]) => h('li', { class: on ? 'is-on' : 'is-off' }, t)));
    const [kind, text, why] = result();
    answer.className = `rg-answer is-${kind}`;
    answer.replaceChildren(h('p', { class: 'rg-q' }, Q[state.q]), h('p', { class: 'rg-a' }, text), h('p', { class: 'rg-why' }, (kind === 'good' ? '✓ ' : '⚠ ') + why));
  }
  const qs = segmented([['cactus', 'About Gerald the cactus'], ['refund', 'Refund policy (not in the guides)']], 'cactus', (v) => { state.q = v; paint(); }, 'Question');
  root.append(qs.el,
    h('label', { class: 'ac-check' }, h('input', { type: 'checkbox', onchange: (e) => { state.rag = e.target.checked; paint(); } }), ' Look it up first (RAG)'),
    h('label', { class: 'ac-check' }, h('input', { type: 'checkbox', onchange: (e) => { state.idk = e.target.checked; paint(); } }), ' Tell the model: “If the answer is not on the page, say you do not know.”'),
    pipe, answer, note('The shop, its guides and the replies are made up for this demo. Try the refund question with RAG on, first without and then with the “I do not know” line.'));
  paint();
};

// ------------------------------------------------------------------------------------------------------------------------------ 14 tool calling

DEMOS.toolcall = (root) => {
  const steps = [
    ['you', 'Customer', 'Do you have snake plants in stock?', 'The question arrives. The model cannot see the shop’s stock.'],
    ['model', 'Model', '{ "tool": "check_stock", "arguments": { "plant": "snake plant" } }', 'Instead of an answer, the model writes a request in a fixed format. It has not run anything.'],
    ['code', 'Your code', 'SELECT quantity FROM stock WHERE plant = ‘snake plant’', 'Your code reads the request, checks it is allowed, and runs the real lookup.'],
    ['code', 'Your code', '{ "in_stock": 14 }', 'The result is slid back under the door as another note.'],
    ['model', 'Model', 'Yes, we have 14 snake plants in stock.', 'With the real number in front of it, the model writes the answer.']
  ];
  const stage = h('div', { class: 'tc-stage', 'aria-live': 'polite' }); const why = h('p', { class: 'ac-result' });
  const st = stepper(steps.length, (i) => {
    stage.replaceChildren(...steps.slice(0, i + 1).map(([k, who, text], j) => h('div', { class: `tc-msg tc-${k}${j === i ? ' is-now' : ''}` }, h('span', { class: 'tc-who' }, who), h('code', null, text))));
    why.textContent = steps[i][3];
  });
  root.append(stage, st.el, why, note('The model asks, your code acts. The stock number and the query are examples.'));
};

// ------------------------------------------------------------------------------------------------------------------------------ 15 MCP

DEMOS.mcp = (root) => {
  const state = { apps: 10, tools: 20 };
  const bars = h('div', { class: 'mcp-bars' }); const out = h('p', { class: 'ac-result', 'aria-live': 'polite' });
  function paint() {
    const { custom, standard } = integrations(state.apps, state.tools);
    const max = 20 * 30;
    const row = (label, v, cls) => h('div', { class: 'mcp-row' }, h('span', null, label), h('span', { class: 'mcp-track' }, h('i', { class: cls, style: `width:${Math.max(1.5, (v / max) * 100)}%` })), h('b', null, fmt.format(v)));
    bars.replaceChildren(row('Custom glue for every pair', custom, 'is-custom'), row('With one shared standard', standard, 'is-std'));
    out.textContent = `${state.apps} apps and ${state.tools} tools: ${fmt.format(custom)} custom connections, or ${standard} pieces with a standard (${state.apps} clients and ${state.tools} servers). One more tool costs ${state.apps} new connections by hand and 1 with a standard.`;
  }
  root.append(slider({ label: 'AI apps', min: 1, max: 20, value: state.apps, onInput: (v) => { state.apps = v; paint(); } }).el, slider({ label: 'Tools (inventory, shipping, email…)', min: 1, max: 30, value: state.tools, onInput: (v) => { state.tools = v; paint(); } }).el, bars, out, note('By hand, every app needs its own code for every tool: apps × tools. With a standard, each app implements the client side once and each tool the server side once: apps + tools.'));
  paint();
};

// ------------------------------------------------------------------------------------------------------------------------------ 16 agents

DEMOS.agent = (root) => {
  const ask = 'A plant for a dark bathroom. Safe for my cat, under $30, delivered by Friday.';
  const flows = {
    rush: [['Act', 'search_plants(light = "low")', 'Peace lily $24, ZZ plant $29, Cast iron plant $27, Snake plant $22'], ['Act', 'check_stock("Peace lily")', '9 in stock'], ['Answer', 'A peace lily is perfect: loves dark bathrooms, $24, in stock.', '⚠ Peace lilies are toxic to cats. It never checked the cat.']],
    think: [['Think', 'Four conditions: low light, safe for a cat, under $30, here by Friday.', ''], ['Act', 'search_plants(light = "low")', 'Peace lily $24, ZZ plant $29, Cast iron plant $27, Snake plant $22'], ['Think', 'Which of these are safe for cats?', ''], ['Act', 'check_toxicity(each plant)', 'Peace lily: toxic. ZZ plant: toxic. Snake plant: toxic. Cast iron plant: safe.'], ['Act', 'check_stock("Cast iron plant") and delivery date', '6 in stock; arrives Thursday'], ['Answer', 'A cast iron plant: safe for cats, happy in the dark, $27, delivered Thursday.', '✓ All four conditions checked.']]
  };
  const state = { mode: 'rush' }; const list = h('ol', { class: 'ag-list', 'aria-live': 'polite' }); let st = null; const holder = h('div');
  function build() {
    const steps = flows[state.mode];
    st = stepper(steps.length, (i) => list.replaceChildren(...steps.slice(0, i + 1).map(([k, a, b]) => h('li', { class: `ag-${k.toLowerCase()}${b.startsWith('⚠') ? ' is-bad' : ''}${b.startsWith('✓') ? ' is-good' : ''}` }, h('b', null, k), h('span', null, a), b ? h('em', null, b) : null))));
    holder.replaceChildren(st.el);
  }
  const seg = segmented([['rush', 'An agent that rushes'], ['think', 'An agent that thinks first']], 'rush', (v) => { state.mode = v; build(); }, 'Kind of agent');
  root.append(h('p', { class: 'ac-demo__lead' }, h('strong', null, 'Customer: '), ask), seg.el, list, holder, note('The agent loop is: think, act (call a tool), look at the result, repeat, until it can answer. The inventory and prices are made up for the demo; the point is the order of the steps.'));
  build();
};

// ------------------------------------------------------------------------------------------------------------------------------ 17 chain of thought

DEMOS.cot = (root) => {
  const out = h('div', { class: 'cot-out', 'aria-live': 'polite' });
  const show = (k) => {
    out.replaceChildren(k === 'fast'
      ? h('div', { class: 'cot-box is-bad' }, h('b', null, 'Straight to the answer'), h('p', null, 'The ball costs 10 cents.'), h('em', null, '⚠ Then the bat would cost $1.10, and together they would cost $1.20.'))
      : h('div', { class: 'cot-box is-good' }, h('b', null, 'Step by step'), h('ol', null, h('li', null, 'Let the ball cost x. The bat costs x + $1.00.'), h('li', null, 'Together: x + (x + 1.00) = 1.10.'), h('li', null, '2x = 0.10, so x = 0.05.'), h('li', null, 'Check: the ball is $0.05, the bat is $1.05, together $1.10. ✓')), h('p', null, 'The ball costs 5 cents.')));
  };
  const seg = segmented([['fast', 'Answer straight away'], ['steps', 'Write the steps first']], 'fast', show, 'How to answer');
  const chart = h('div', { class: 'cot-chart' }, h('p', { class: 'ac-demo__h' }, 'Grade-school maths word problems (GSM8K), a 540-billion-parameter model'),
    h('div', { class: 'gs-row' }, h('span', null, 'Plain examples'), h('span', { class: 'gs-track' }, h('i', { class: 'gs-blank', style: 'width:18%' })), h('b', null, '≈18%')),
    h('div', { class: 'gs-row' }, h('span', null, 'With the steps written out'), h('span', { class: 'gs-track' }, h('i', { class: 'gs-guess', style: 'width:57%' })), h('b', null, '≈57%')));
  root.append(h('p', { class: 'ac-demo__lead' }, h('strong', null, 'Question: '), 'A bat and a ball cost $1.10 in total. The bat costs $1.00 more than the ball. How much is the ball?'), seg.el, out, chart, note('Chart: Wei et al., 2022, “Chain-of-Thought Prompting Elicits Reasoning in Large Language Models”. Same model, same questions; only the examples shown to it changed.'));
  show('fast');
};

// ------------------------------------------------------------------------------------------------------------------------------ 18 vector search

DEMOS.vectorsearch = (root) => {
  const query = 'My plant looks sad and droopy and the soil smells kind of funky';
  const stop = new Set(['my', 'and', 'the', 'of', 'a', 'is', 'in', 'to', 'it', 'one', 'of', 'for', 'at', 'under', 'on', 'from', 'with', 'or']);
  const docs = [
    ['Root rot: signs of overwatering', 'Yellowing leaves, mushy stems and a sour odour from the pot mean the roots are rotting. Let it dry and repot in fresh mix.', [0.95, 0.25, 0.05]],
    ['Repotting guide', 'Choose a pot one size larger and refresh the mix each spring.', [0.4, 0.8, 0.1]],
    ['Cactus care', 'Water every two to three weeks in summer and rarely in winter.', [0.3, 0.6, 0.7]],
    ['Spider mites', 'Tiny webs under the leaves. Wipe them and spray.', [0.8, 0.2, 0.1]],
    ['Snake plant basics', 'Tolerates low light and irregular watering.', [0.2, 0.5, 0.8]]
  ];
  const qv = [0.9, 0.3, 0.1];
  const words = (t) => t.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w && !stop.has(w));
  const qw = new Set(words(query));
  const list = h('ol', { class: 'vs-list', 'aria-live': 'polite' }); const out = h('p', { class: 'ac-result' });
  function paint(mode) {
    const rows = docs.map(([title, body, v]) => {
      const hit = words(`${title} ${body}`).filter((w) => qw.has(w));
      return { title, body, hit: [...new Set(hit)], sem: cosine(qv, v) };
    });
    rows.sort((a, b) => (mode === 'kw' ? b.hit.length - a.hit.length : b.sem - a.sem));
    list.replaceChildren(...rows.map((r, i) => h('li', { class: i === 0 && (mode === 'sem' || r.hit.length) ? 'is-top' : '' },
      h('b', null, r.title), h('span', { class: 'vs-score' }, mode === 'kw' ? (r.hit.length ? `shares: ${r.hit.join(', ')}` : 'no words in common') : `similarity ${r.sem.toFixed(2)}`), h('small', null, r.body))));
    const best = rows[0];
    out.textContent = mode === 'kw'
      ? (best.hit.length ? `Keyword search only finds “${best.title}”, because it shares the word “${best.hit[0]}”. The page that answers the question shares no words at all.` : 'Keyword search finds nothing.')
      : `Search by meaning puts “${best.title}” first: the question and that page are about the same problem, even though they use different words.`;
  }
  const seg = segmented([['kw', 'Keyword search'], ['sem', 'Search by meaning']], 'kw', paint, 'Kind of search');
  root.append(h('p', { class: 'ac-demo__lead' }, h('strong', null, 'Customer: '), `“${query}”`), seg.el, list, out, note('Keyword search here matches exact words, with no stemming. The “meaning” scores are cosine similarities between three hand-set numbers for each page; a real system gets hundreds of numbers from an embedding model.'));
  paint('kw');
};

// ------------------------------------------------------------------------------------------------------------------------------ 19 RAG or fine-tune

DEMOS.ragorft = (root) => {
  const state = { facts: null, style: null };
  const out = h('div', { class: 'rf-out', 'aria-live': 'polite' });
  function paint() {
    if (state.facts == null || state.style == null) { out.replaceChildren(h('p', { class: 'ac-result' }, 'Answer both questions.')); return; }
    const R = { ff: ['Both', 'RAG for the facts, fine-tuning for the voice.', 'Give the model the current pages to read (RAG) and train the habit of how to speak on a few hundred good examples.'],
      fn: ['RAG', 'Look it up, then speak.', 'The facts change or live in your own documents. Put them in the prompt at answer time so an update shows up straight away, with no retraining.'],
      nf: ['Fine-tuning', 'Train the habit.', 'Try clear instructions and a few examples in the prompt first. If the model still will not keep the style, fine-tune on examples of it.'],
      nn: ['A good prompt', 'Start with the system prompt.', 'Neither need is strong. Write clear instructions, add a few examples, and set up evals so you can tell when that stops being enough.'] };
    const [title, line, why] = R[(state.facts ? 'f' : 'n') + (state.style ? 'f' : 'n')];
    out.replaceChildren(h('h4', { class: 'ac-demo__h' }, title), h('p', { class: 'rf-line' }, line), h('p', null, why), h('p', { class: 'ac-demo__note' }, 'Whichever you pick, write evals first, so you can tell whether it helped.'));
  }
  const q = (label, key) => h('fieldset', { class: 'rf-q' }, h('legend', null, label), ...[[true, 'Yes'], [false, 'No']].map(([v, t]) => h('label', null, h('input', { type: 'radio', name: `rf-${key}`, onchange: () => { state[key] = v; paint(); } }), ` ${t}`)));
  root.append(q('Does the answer depend on facts that change often, or that only live in your own documents?', 'facts'), q('Do you need a consistent voice, format or habit that written rules do not hold?', 'style'), out, note('A rule of thumb, not a law: RAG for what the model knows, fine-tuning for how it acts.'));
  paint();
};

// ------------------------------------------------------------------------------------------------------------------------------ 20 evals

DEMOS.evals = (root) => {
  const rows = [['Watering facts', 40, 37, 38], ['Cat and pet safety', 30, 29, 25], ['Refund rules', 30, 27, 29], ['Order status (uses a tool)', 50, 44, 46], ['Friendly tone (graded by an AI judge)', 50, 45, 50]];
  const state = { when: 'before' };
  const table = h('div', { class: 'ev-table', 'aria-live': 'polite' }); const sum = h('p', { class: 'ac-result' });
  function paint() {
    const idx = state.when === 'before' ? 2 : 3;
    const total = rows.reduce((n, r) => n + r[1], 0); const got = rows.reduce((n, r) => n + r[idx], 0);
    table.replaceChildren(...rows.map((r) => { const v = r[idx] / r[1]; const was = r[2] / r[1]; const drop = state.when === 'after' && v < was;
      return h('div', { class: 'ev-row' + (drop ? ' is-drop' : '') }, h('span', null, r[0]), h('span', { class: 'gs-track' }, h('i', { class: drop ? 'is-bad' : 'gs-guess', style: `width:${v * 100}%` })), h('b', null, `${r[idx]}/${r[1]}`), drop ? h('em', null, `▼ down from ${pct(was)}`) : null); }));
    const allBefore = rows.reduce((n, r) => n + r[2], 0) / total;
    sum.textContent = state.when === 'before' ? `Before: ${got} of ${total} passed, ${pct(got / total)}.` : `After: ${got} of ${total} passed, ${pct(got / total)}, up from ${pct(allBefore)}. But look at the red row: the overall score hid a regression.`;
  }
  const seg = segmented([['before', 'Before the fine-tune'], ['after', 'After the fine-tune']], 'before', (v) => { state.when = v; paint(); }, 'Which run');
  root.append(h('p', { class: 'ac-demo__lead' }, 'The same 200 test questions, run before and after teaching Sprout to talk like Rosa.'), seg.el, table, sum, note('The categories and counts are made up for the demo. Real evals have the same shape: a score per kind of question, rerun after every change.'));
  paint();
};

// ------------------------------------------------------------------------------------------------------------------------------ 21 LoRA

DEMOS.lora = (root) => {
  const U = [[1, 2, 3, 4, 3, 2, 1, 1], [0, 1, -1, 2, -2, 1, 0, -1], [2, 0, 1, -1, 1, 0, 2, 1]];
  const V = [[2, 1, 1, 1, 2, 3, 1, 1], [1, -1, 2, 0, 1, -2, 1, 0], [0, 2, 1, 1, -1, 0, 2, 1]];
  const state = { r: 1, d: 4096, rank: 8 };
  const grid = h('div', { class: 'lo-grid', role: 'img' }); const text = h('p', { class: 'ac-result', 'aria-live': 'polite' });
  const calc = h('div', { class: 'ac-facts', 'aria-live': 'polite' });
  const cellVal = (i, j) => { let v = 0; for (let k = 0; k < state.r; k += 1) v += U[k][i] * V[k][j]; return v; };
  function paintGrid() {
    let max = 1; for (let i = 0; i < 8; i += 1) for (let j = 0; j < 8; j += 1) max = Math.max(max, Math.abs(cellVal(i, j)));
    grid.replaceChildren(...Array.from({ length: 64 }, (_, n) => { const v = cellVal(Math.floor(n / 8), n % 8); return h('i', { style: `--v:${Math.abs(v) / max}`, class: v < 0 ? 'is-neg' : '', title: String(v) }); }));
    text.textContent = `An 8 × 8 grid has 64 numbers. Rebuilt from ${state.r} pair${state.r === 1 ? '' : 's'} of strips it needs ${16 * state.r}. A bigger rank can draw more complicated grids, and costs more numbers.`;
  }
  function paintCalc() {
    const { full, lora, share } = loraSize(state.d, state.rank);
    const fullGb = weightsGb(70e9, 2);
    calc.replaceChildren(h('p', null, h('strong', null, `One ${fmt.format(state.d)} × ${fmt.format(state.d)} weight matrix: `), `${fmt.format(full)} weights to change in a full fine-tune, against ${fmt.format(lora)} for a rank-${state.rank} LoRA (${(share * 100).toFixed(2)}%).`),
      h('p', null, h('strong', null, 'Storing the results: '), `a 70-billion-weight model in 16 bits is about ${fullGb} GB. Five full fine-tunes: ${5 * fullGb} GB. Five LoRA adapters sit beside one copy of the base model and are each only a small fraction of it.`));
  }
  const seg = segmented([['1', 'Rank 1'], ['2', 'Rank 2'], ['3', 'Rank 3']], '1', (v) => { state.r = Number(v); paintGrid(); }, 'Rank');
  root.append(h('h4', { class: 'ac-demo__h' }, 'A grid rebuilt from thin strips'), seg.el, grid, text,
    h('h4', { class: 'ac-demo__h' }, 'What it saves in a real model'),
    h('label', { class: 'ac-slider' }, h('span', { class: 'ac-slider__label' }, 'Matrix width'), h('select', { class: 'ac-select', 'aria-label': 'Matrix width', onchange: (e) => { state.d = Number(e.target.value); paintCalc(); } }, ...[512, 1024, 2048, 4096, 8192].map((n) => h('option', { value: n, selected: n === state.d }, fmt.format(n))))),
    slider({ label: 'LoRA rank', min: 1, max: 64, step: 1, value: state.rank, onInput: (v) => { state.rank = v; paintCalc(); } }).el, calc,
    note('The paper reports, for GPT-3 with 175 billion weights, about 10,000 times fewer weights to train, about three times less GPU memory, and a saved file of about 35 MB instead of 350 GB, with quality on par with full fine-tuning (Hu et al., 2021).'));
  paintGrid(); paintCalc();
};

// ------------------------------------------------------------------------------------------------------------------------------ 22 harness

DEMOS.harness = (root) => {
  const state = { scenario: 'normal', limit: 3 };
  const log = h('ol', { class: 'hn-log', 'aria-live': 'polite' }); const out = h('p', { class: 'ac-result' }); const holder = h('div');
  const plan = () => {
    const note1 = ['Build the note', 'System prompt, care-guide pages from the vector database, the list of tools, the chat so far, then the question. It all has to fit the context window.', 'harness'];
    const send = ['Send it to the model', 'The note goes under the door.', 'harness'];
    if (state.scenario === 'loop') {
      const steps = [note1, send];
      for (let i = 1; i <= state.limit; i += 1) steps.push([`Model asks for a tool (call ${i} of ${state.limit} allowed)`, `check_stock(“plant ${i}”). The harness runs it and slides the result back in.`, 'model']);
      steps.push(['Limit reached', `The harness refuses call ${state.limit + 1}, stops the loop, and sends a safe fallback: “I’m having trouble finding that. Let me get a person to help.”`, 'stop']);
      return steps;
    }
    const steps = [note1, send, ['Model asks for a tool', 'check_stock(“cast iron plant”): a request, not an answer.', 'model'], ['Harness runs the tool', 'It checks the request is allowed, runs the real lookup, and gets: 6 in stock, $27.', 'harness'], ['Result goes back in; model answers', state.scenario === 'refund' ? '“We have 6 in stock, and I’ll refund you in full if you don’t like it.”' : '“Yes, 6 in stock at $27.”', 'model']];
    if (state.scenario === 'refund') steps.push(['Harness checks the reply', 'Rule: the bot may never promise a refund. The reply is blocked and never reaches the customer.', 'stop'], ['Fallback', 'A safe message goes out, and anything about money waits for a human to say yes.', 'harness']);
    else steps.push(['Harness checks the reply', 'No promises, and the price matches the database. It passes.', 'harness'], ['Reply sent to the customer', 'Anything risky, like actually sending money back, would wait here for a human to approve.', 'harness']);
    return steps;
  };
  let st = null;
  function build() {
    const steps = plan();
    st = stepper(steps.length, (i) => {
      log.replaceChildren(...steps.slice(0, i + 1).map(([t, d, who], j) => h('li', { class: `hn-${who}${j === i ? ' is-now' : ''}` }, h('b', null, t), h('span', null, d))));
      out.textContent = steps[i][2] === 'stop' ? 'The harness stopped something here: that is the part of the car that is not the engine.' : '';
    });
    holder.replaceChildren(st.el);
  }
  const seg = segmented([['normal', 'An ordinary question'], ['refund', 'The model promises a refund'], ['loop', 'The model keeps asking for tools']], 'normal', (v) => { state.scenario = v; build(); }, 'Scenario');
  const lim = slider({ label: 'Tool-call limit', min: 1, max: 10, value: state.limit, onInput: (v) => { state.limit = v; if (state.scenario === 'loop') build(); } });
  root.append(seg.el, lim.el, log, holder, out, note('Everything in this list except “the model answers” is the harness: ordinary code around the model. The shop and the numbers are made up.'));
  build();
};

// ------------------------------------------------------------------------------------------------------------------------------ the page: mount, table of contents, progress, quiz

for (const fig of document.querySelectorAll('[data-demo]')) {
  const make = DEMOS[fig.dataset.demo];
  if (!make) continue;
  try { make(fig); fig.classList.add('is-live'); } catch (e) { fig.append(h('p', { class: 'ac-demo__note' }, 'This demo could not start.')); console.error(e); }
}

const KEY = 'ai-concepts:done';
function loadDone() { try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { return new Set(); } }
function saveDone(set) { try { localStorage.setItem(KEY, JSON.stringify([...set])); } catch { /* blocked: the ticks last until the page closes */ } }
const done = loadDone();
const concepts = [...document.querySelectorAll('.ac-concept')];
const tocList = document.getElementById('ac-toc-list');
const progressN = document.getElementById('ac-progress-n');
const progressBar = document.getElementById('ac-progress-bar');
const tocLinks = new Map();

function paintProgress() {
  progressN.textContent = `${done.size} of ${concepts.length}`;
  progressBar.style.width = `${(done.size / concepts.length) * 100}%`;
  for (const c of concepts) {
    c.classList.toggle('is-done', done.has(c.id));
    const li = tocLinks.get(c.id); if (li) li.classList.toggle('is-done', done.has(c.id));
    const box = c.querySelector('.ac-done input'); if (box) box.checked = done.has(c.id);
  }
}

let lastPart = 0;
for (const c of concepts) {
  const part = c.compareDocumentPosition(document.getElementById('part-2')) & Node.DOCUMENT_POSITION_PRECEDING ? 2 : 1;
  c.dataset.part = String(part);
  if (part !== lastPart) { tocList.append(h('li', { class: 'ac-toc__part' }, part === 1 ? 'Part 1: inside the model' : 'Part 2: around the model')); lastPart = part; }
  const li = h('li', null, h('a', { href: `#${c.id}` }, h('span', { class: 'ac-toc__n' }, String(c.dataset.n).padStart(2, '0')), c.querySelector('h2').textContent));
  tocList.append(li); tocLinks.set(c.id, li);
  const label = h('label', { class: 'ac-done' }, h('input', { type: 'checkbox', onchange: (e) => { if (e.target.checked) done.add(c.id); else done.delete(c.id); saveDone(done); paintProgress(); } }), ' Got it');
  c.append(label);
}
paintProgress();

if ('IntersectionObserver' in window) {
  const seen = new Set();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) { if (e.isIntersecting) seen.add(e.target.id); else seen.delete(e.target.id); }
    const first = concepts.find((c) => seen.has(c.id));
    for (const [id, li] of tocLinks) li.classList.toggle('is-here', !!first && id === first.id);
  }, { rootMargin: '-15% 0px -70% 0px' });
  concepts.forEach((c) => io.observe(c));
}

// ---- the self-check
const QUIZ = [
  ['A chatbot seems to remember what you said three messages ago. What is really happening?', ['The model learned from your message while you chatted', 'The application sends the earlier messages again with every new one', 'The model stores each user’s chat in its weights'], 1, 'Inference does not change the weights. The application resends the conversation each time, inside the context window.'],
  ['What does a system prompt give the model?', ['A job, a tone and rules, but not new knowledge', 'New facts it can keep for later', 'A way to run code'], 0, 'It is a briefing, sent again with every request. For facts, use retrieval; for actions, tools.'],
  ['Why do language models hallucinate?', ['They are trained to produce plausible text, and common scoring rewards a guess over “I don’t know”', 'They are lying on purpose', 'Their weights get corrupted over time'], 0, 'Fluent text is easy to produce whether or not it is true, and when a wrong answer costs nothing, guessing is the best strategy.'],
  ['Your product prices change every week and the bot must quote them. What fits best?', ['Fine-tune the model on the price list each week', 'RAG: look up the current price at answer time', 'A longer system prompt with every price ever'], 1, 'Facts that change belong in retrieval. Weights are for behaviour, and retraining weekly is slow and costly.'],
  ['You want every answer to sound like your head gardener, and ten style rules in the prompt are not holding. What now?', ['Fine-tune on a few hundred examples of her answers', 'Add the rules to the vector database', 'Raise the temperature'], 0, 'Fine-tuning is the right tool for voice and habit: show it, rather than describe it.'],
  ['With 10 AI apps and 20 tools, how many pieces do you build if everyone speaks MCP?', ['200', '30', '10'], 1, 'Each app implements the client once and each tool the server once: 10 + 20 = 30, instead of 10 × 20 = 200.'],
  ['After a change, your overall eval score goes up from 91% to 94%. What should you check before shipping?', ['Nothing, the score went up', 'The score for each category, in case one got worse', 'Only the first ten questions'], 1, 'An overall score can hide a regression, such as safety questions that fell while tone improved.'],
  ['What is the main idea of LoRA?', ['Freeze the base model and train a small low-rank add-on', 'Delete half the weights to make the model smaller', 'Train on much more data'], 0, 'The change a fine-tune needs can be rebuilt from two thin strips of numbers, so only those are trained and stored.']
];
const quiz = document.getElementById('ac-quiz');
if (quiz) {
  const result = h('p', { class: 'ac-result ac-quiz__result', 'aria-live': 'polite' });
  const answers = new Array(QUIZ.length).fill(null);
  QUIZ.forEach(([q, opts, right, why], qi) => {
    const fb = h('p', { class: 'ac-quiz__fb', 'aria-live': 'polite' });
    const set = h('fieldset', { class: 'ac-q' }, h('legend', null, `${qi + 1}. ${q}`), ...opts.map((o, oi) => h('label', null, h('input', { type: 'radio', name: `q${qi}`, onchange: () => {
      answers[qi] = oi; const ok = oi === right;
      fb.textContent = (ok ? '✓ Right. ' : '✗ Not quite. ') + why; fb.className = `ac-quiz__fb ${ok ? 'is-good' : 'is-bad'}`;
      const n = answers.filter((a) => a != null).length; const score = answers.filter((a, i) => a === QUIZ[i][2]).length;
      result.textContent = n === QUIZ.length ? `You got ${score} of ${QUIZ.length}.${score === QUIZ.length ? ' All of it.' : ' Revisit the concepts you missed, then try again.'}` : `${n} of ${QUIZ.length} answered. ${score} right so far.`;
    } }), ` ${o}`)), fb);
    quiz.append(set);
  });
  quiz.append(result);
}
