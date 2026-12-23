// The arithmetic of the autograd tape lab (lib/play/widgets/autogradTapeLab.js), kept apart from the page so a test can check it in plain Node.
//
// A formula such as `tanh(x1*w1 + x2*w2 + b)` is parsed into a graph of scalar nodes, one node for every number the computation makes, the way the engine of
// lesson 08 (neural-networks/00-perceptrons-mlps-and-backpropagation/08-micrograd-building-autograd-from-scratch) builds it while it runs. A variable that is
// used twice is ONE node with two outgoing uses, which is what makes a gradient add up; `h = w*v;` gives a result a name so that it can be used twice too. Then the lab walks a timeline: the forward pass in topological order, the
// seed (d out / d out = 1), and one step for every use of every node, in reverse topological order, each adding `local derivative * gradient of the output`.

export const MAX_NODES = 40;
export const FUNCTIONS = ['tanh', 'exp', 'relu', 'sigmoid', 'log'];

/** Local derivatives of every primitive: d(out)/d(input k), given the input values `v` and the output value `out`. */
const LOCAL = {
  '+': () => [1, 1],
  '-': () => [1, -1],
  '*': (v) => [v[1], v[0]],
  '/': (v) => [1 / v[1], -v[0] / (v[1] * v[1])],
  neg: () => [-1],
  tanh: (v, out) => [1 - out * out],
  exp: (v, out) => [out],
  relu: (v) => [v[0] > 0 ? 1 : 0],
  sigmoid: (v, out) => [out * (1 - out)],
  log: (v) => [1 / v[0]]
};

const FORWARD = {
  '+': (v) => v[0] + v[1],
  '-': (v) => v[0] - v[1],
  '*': (v) => v[0] * v[1],
  '/': (v) => v[0] / v[1],
  neg: (v) => -v[0],
  tanh: (v) => Math.tanh(v[0]),
  exp: (v) => Math.exp(v[0]),
  relu: (v) => Math.max(0, v[0]),
  sigmoid: (v) => 1 / (1 + Math.exp(-v[0])),
  log: (v) => Math.log(v[0])
};

/** Local derivatives of a power node `x^k`. */
const powLocal = (k) => (v) => [k * v[0] ** (k - 1)];

/** Splits the text into numbers, names and symbols. Returns { tokens } or { error }. */
function tokenize(text) {
  const tokens = [];
  const re = /\s*(?:(\d+\.?\d*|\.\d+)|([A-Za-z_][A-Za-z0-9_]*)|(.))/gy;
  let m;
  re.lastIndex = 0;
  while (re.lastIndex < text.length && (m = re.exec(text))) {
    if (m[1] !== undefined) tokens.push({ type: 'num', value: Number(m[1]) });
    else if (m[2] !== undefined) tokens.push({ type: 'name', value: m[2] });
    else if (m[3] !== undefined && m[3].trim() !== '') tokens.push({ type: 'sym', value: m[3] });
    if (m[0].length === 0) break;
  }
  return { tokens };
}

/**
 * Parses a formula into a graph. Grammar: optional `name = expression;` lines, then sums and differences of products and quotients of powers, `-x`, numbers, names, parentheses, and the functions
 * tanh, exp, relu, sigmoid and log. A power is `x^2`, `x^-1` or `x^0.5`: the exponent is a number, as in the engine. A name is a variable, and every
 * mention of the same name is the same node. Returns { ok: true, nodes, root, variables } or { ok: false, error }.
 * `nodes` are in topological order (every node after the nodes it was computed from); each has { id, op, inputs: [index], name, value: undefined, label }.
 */
export function parseFormula(text) {
  const src = String(text ?? '');
  if (src.trim() === '') return { ok: false, error: 'Type a formula, for example a*b + a*a.' };
  const { tokens } = tokenize(src);
  let pos = 0;
  const nodes = [];
  const byVariable = new Map();
  const bound = new Map(); // names given to a result by `h = w*v;`: every use of the name is that one node
  const fail = (msg) => { const e = Object.assign(new Error(msg), { parse: true }); throw e; };
  const peek = () => tokens[pos];
  const eat = (value) => { const t = tokens[pos]; if (t && t.type === 'sym' && t.value === value) { pos += 1; return true; } return false; };
  const add = (node) => { if (nodes.length >= MAX_NODES) fail(`The formula makes more than ${MAX_NODES} nodes. Use a smaller one.`); nodes.push(node); return nodes.length - 1; };
  const make = (op, inputs, extra = {}) => add({ op, inputs, ...extra });

  const atom = () => {
    const t = peek();
    if (!t) fail('The formula ends too early.');
    if (t.type === 'num') { pos += 1; return make('const', [], { constant: t.value }); }
    if (t.type === 'name') {
      pos += 1;
      if (FUNCTIONS.includes(t.value)) {
        if (!eat('(')) fail(`${t.value} needs brackets: ${t.value}(x).`);
        const arg = expr();
        if (!eat(')')) fail('A bracket is not closed.');
        return make(t.value, [arg]);
      }
      if (bound.has(t.value)) return bound.get(t.value);
      if (!byVariable.has(t.value)) byVariable.set(t.value, make('var', [], { variable: t.value }));
      return byVariable.get(t.value);
    }
    if (t.type === 'sym' && t.value === '(') {
      pos += 1;
      const inner = expr();
      if (!eat(')')) fail('A bracket is not closed.');
      return inner;
    }
    return fail(`Unexpected "${t.value}".`);
  };
  const power = () => {
    const base = atom();
    if (!eat('^')) return base;
    const sign = eat('-') ? -1 : 1;
    const t = peek();
    if (!t || t.type !== 'num') return fail('A power needs a plain number: x^2, x^-1 or x^0.5.');
    pos += 1;
    return make('pow', [base], { exponent: sign * t.value });
  };
  const unary = () => (eat('-') ? make('neg', [unary()]) : power());
  const term = () => {
    let left = unary();
    for (;;) {
      if (eat('*')) left = make('*', [left, unary()]);
      else if (eat('/')) left = make('/', [left, unary()]);
      else return left;
    }
  };
  function expr() {
    let left = term();
    for (;;) {
      if (eat('+')) left = make('+', [left, term()]);
      else if (eat('-')) left = make('-', [left, term()]);
      else return left;
    }
  }

  try {
    // Any number of `name = expression;` first, then the formula itself.
    for (;;) {
      const t = tokens[pos];
      const next = tokens[pos + 1];
      if (!(t && t.type === 'name' && next && next.type === 'sym' && next.value === '=')) break;
      if (FUNCTIONS.includes(t.value)) fail(`${t.value} is a function, not a name for a result.`);
      pos += 2;
      const index = expr();
      if (!eat(';')) fail('End a name = expression with a semicolon, then write the formula.');
      if (nodes[index].assigned === undefined && nodes[index].op !== 'var' && nodes[index].op !== 'const') nodes[index].assigned = t.value;
      bound.set(t.value, index);
    }
    const root = expr();
    if (pos < tokens.length) fail(`Unexpected "${tokens[pos].value}".`);
    if (nodes[root].op === 'var' || nodes[root].op === 'const') return { ok: false, error: 'A formula needs at least one operation, for example a*b.' };
    // The parser creates a node after the nodes it uses, so the creation order is already topological. Name the nodes.
    let k = 0;
    nodes.forEach((n, i) => {
      n.id = i;
      if (n.op === 'var') n.name = n.variable;
      else if (n.op === 'const') n.name = String(n.constant);
      else if (i === root) n.name = 'out';
      else n.name = n.assigned || `t${++k}`;
    });
    const variables = [...byVariable.keys()];
    return { ok: true, nodes, root, variables };
  } catch (error) {
    if (error.parse) return { ok: false, error: error.message };
    throw error;
  }
}

/** The operation of a node as text, using the names of its inputs: `t1 = a * b`. */
export function describe(graph, node) {
  const nm = (i) => graph.nodes[i].name;
  const [p, q] = node.inputs;
  switch (node.op) {
    case 'var': return `${node.name} (input)`;
    case 'const': return `${node.name} (constant)`;
    case '+': case '-': case '*': case '/': return `${node.name} = ${nm(p)} ${node.op} ${nm(q)}`;
    case 'neg': return `${node.name} = −${nm(p)}`;
    case 'pow': return `${node.name} = ${nm(p)}^${node.exponent}`;
    default: return `${node.name} = ${node.op}(${nm(p)})`;
  }
}

/** The forward values of every node, in node order, for the given variable values (a variable that is missing counts as 1). Returns { values, finite }. */
export function forward(graph, variableValues) {
  const values = [];
  let finite = true;
  for (const node of graph.nodes) {
    let v;
    if (node.op === 'var') v = Number.isFinite(variableValues[node.variable]) ? variableValues[node.variable] : 1;
    else if (node.op === 'const') v = node.constant;
    else if (node.op === 'pow') v = values[node.inputs[0]] ** node.exponent;
    else v = FORWARD[node.op](node.inputs.map((i) => values[i]));
    if (!Number.isFinite(v)) finite = false;
    values.push(v);
  }
  return { values, finite };
}

/** The local derivatives of one node, one for each use of an input (d node / d input k), from the forward values. */
export function locals(node, values) {
  const v = node.inputs.map((i) => values[i]);
  const out = values[node.id];
  return node.op === 'pow' ? powLocal(node.exponent)(v) : LOCAL[node.op](v, out);
}

/**
 * The timeline of the lab. Phase 'forward': one step per node. Then one 'seed' step (d out / d out = 1). Then 'backward': the nodes from the output back to
 * the inputs, in reverse topological order, and one step per input use of each. A node is visited only after every node that uses it, so its gradient is complete.
 */
export function timeline(graph, values) {
  const steps = graph.nodes.map((n) => ({ phase: 'forward', node: n.id }));
  steps.push({ phase: 'seed', node: graph.root });
  for (let i = graph.nodes.length - 1; i >= 0; i -= 1) {
    const node = graph.nodes[i];
    if (node.inputs.length === 0) continue;
    const loc = locals(node, values);
    node.inputs.forEach((input, k) => steps.push({ phase: 'backward', node: i, input, local: loc[k], use: k }));
  }
  return steps;
}

/** The values and gradients after the first `t` steps of the timeline. `shown` marks the nodes whose value has been computed. */
export function stateAt(graph, values, steps, t) {
  const shown = graph.nodes.map(() => false);
  const grads = graph.nodes.map(() => 0);
  const contributions = graph.nodes.map(() => []);
  for (let i = 0; i < Math.min(t, steps.length); i += 1) {
    const step = steps[i];
    if (step.phase === 'forward') shown[step.node] = true;
    else if (step.phase === 'seed') grads[step.node] = 1;
    else {
      const add = step.local * grads[step.node];
      grads[step.input] += add;
      contributions[step.input].push({ from: step.node, local: step.local, upstream: grads[step.node], add });
    }
  }
  return { shown, grads, contributions, current: t > 0 ? steps[Math.min(t, steps.length) - 1] : null };
}

/** The finished gradients, with no stepping. */
export function gradients(graph, values) {
  const steps = timeline(graph, values);
  return stateAt(graph, values, steps, steps.length).grads;
}

/** Central finite differences of the output with respect to every variable, for checking the gradients. */
export function numericGradients(graph, variableValues, eps = 1e-6) {
  const out = {};
  for (const name of graph.variables) {
    const base = Number.isFinite(variableValues[name]) ? variableValues[name] : 1;
    const up = forward(graph, { ...variableValues, [name]: base + eps }).values[graph.root];
    const down = forward(graph, { ...variableValues, [name]: base - eps }).values[graph.root];
    out[name] = (up - down) / (2 * eps);
  }
  return out;
}

/** Rows for drawing: the level of a node is the longest path from an input to it, and the position inside a level spreads evenly. */
export function layout(graph) {
  const level = graph.nodes.map(() => 0);
  graph.nodes.forEach((n, i) => { for (const j of n.inputs) level[i] = Math.max(level[i], level[j] + 1); });
  const rows = [];
  graph.nodes.forEach((n, i) => { (rows[level[i]] ||= []).push(i); });
  const pos = graph.nodes.map(() => ({ x: 0.5, level: 0 }));
  rows.forEach((row, l) => row.forEach((i, k) => { pos[i] = { x: (k + 0.5) / row.length, level: l }; }));
  return { pos, levels: rows.length, widest: Math.max(...rows.map((r) => r.length)) };
}

/** The presets: a formula and the values of its variables. */
export const PRESETS = [
  { id: 'fanout', label: 'a*b + a*a', formula: 'a*b + a*a', values: { a: 3, b: 4 } },
  { id: 'neuron', label: 'one neuron', formula: 'tanh(x1*w1 + x2*w2 + b)', values: { x1: 2, w1: -3, x2: 0, w2: 1, b: 6.88137 } },
  { id: 'twice', label: 'a + a', formula: 'a + a', values: { a: 2 } },
  { id: 'order', label: 'a shared result', formula: 'h = w*v; h + h*h', values: { w: 3, v: 2 } },
  { id: 'sigmoid', label: 'sigmoid', formula: '1 / (1 + exp(-x))', values: { x: 0.5 } }
];
