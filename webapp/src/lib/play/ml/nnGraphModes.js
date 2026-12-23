// The maths of the graph-modes lab: small computation graphs, a reverse sweep (adjoints, added or, as a bug, overwritten) and a forward sweep (tangents) over them, and the passes each needs.
// A node is { op, args, label, value? }. Nodes are listed so that every node comes after the nodes it uses, so list order is a topological order.

export const OPS = ['input', 'const', 'add', 'mul', 'exp', 'sigmoid'];

const sig = (z) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

export const GRAPHS = [
  {
    id: 'paths',
    expr: 'x·y + x',
    nodes: [
      { op: 'input', label: 'x', value: 3 },
      { op: 'input', label: 'y', value: 2 },
      { op: 'mul', args: [0, 1] },
      { op: 'add', args: [2, 0] },
    ],
  },
  {
    id: 'lesson',
    expr: '(x + y)·σ(z) + exp(x·y)',
    nodes: [
      { op: 'input', label: 'x', value: 2 },
      { op: 'input', label: 'y', value: -1 },
      { op: 'add', args: [0, 1] },
      { op: 'input', label: 'z', value: 0 },
      { op: 'sigmoid', args: [3] },
      { op: 'mul', args: [2, 4] },
      { op: 'mul', args: [0, 1] },
      { op: 'exp', args: [6] },
      { op: 'add', args: [5, 7] },
    ],
  },
  {
    id: 'neuron',
    expr: 'σ(w1·x1 + w2·x2 + w3·x3 + b)',
    nodes: [
      { op: 'input', label: 'w1', value: 0.4 },
      { op: 'input', label: 'w2', value: 0.3 },
      { op: 'input', label: 'w3', value: -0.2 },
      { op: 'input', label: 'b', value: 0.1 },
      { op: 'const', label: 'x1', value: 1 },
      { op: 'const', label: 'x2', value: -2 },
      { op: 'const', label: 'x3', value: 0.5 },
      { op: 'mul', args: [0, 4] },
      { op: 'mul', args: [1, 5] },
      { op: 'mul', args: [2, 6] },
      { op: 'add', args: [7, 8] },
      { op: 'add', args: [10, 9] },
      { op: 'add', args: [11, 3] },
      { op: 'sigmoid', args: [12] },
    ],
  },
];

/** Indexes of the nodes we differentiate with respect to. */
export const inputsOf = (graph) => graph.nodes.map((n, k) => (n.op === 'input' ? k : -1)).filter((k) => k >= 0);

/** Forward values; `override` replaces the value of some input nodes (a map from node index to number). */
export function evaluate(graph, override = {}) {
  const v = [];
  graph.nodes.forEach((n, k) => {
    const a = n.args || [];
    if (n.op === 'input') v.push(k in override ? override[k] : n.value);
    else if (n.op === 'const') v.push(n.value);
    else if (n.op === 'add') v.push(v[a[0]] + v[a[1]]);
    else if (n.op === 'mul') v.push(v[a[0]] * v[a[1]]);
    else if (n.op === 'exp') v.push(Math.exp(v[a[0]]));
    else if (n.op === 'sigmoid') v.push(sig(v[a[0]]));
    else throw new Error(`unknown op ${n.op}`);
  });
  return v;
}

/** The slope of node k with respect to each node it uses, in the order of its args. */
export function local(graph, values, k) {
  const n = graph.nodes[k];
  const a = n.args || [];
  if (n.op === 'add') return [1, 1];
  if (n.op === 'mul') return [values[a[1]], values[a[0]]];
  if (n.op === 'exp') return [values[k]];
  if (n.op === 'sigmoid') return [values[k] * (1 - values[k])];
  return [];
}

/**
 * The reverse sweep as a list of steps. Step 0 is the seed. Every later step visits one node from the last to the first and pushes its adjoint to the nodes it used,
 * adding (or, with overwrite, replacing). Each step keeps a copy of all adjoints after it.
 */
export function reverseSteps(graph, { overwrite = false } = {}) {
  const values = evaluate(graph);
  const n = graph.nodes.length;
  const adj = new Array(n).fill(0);
  adj[n - 1] = 1;
  const steps = [{ node: n - 1, seed: true, updates: [], adjoints: adj.slice() }];
  for (let k = n - 1; k >= 0; k--) {
    const args = graph.nodes[k].args || [];
    const slopes = local(graph, values, k);
    const updates = args.map((to, i) => {
      const delta = adj[k] * slopes[i];
      const before = adj[to];
      adj[to] = overwrite ? delta : before + delta;
      return { to, slope: slopes[i], delta, before, after: adj[to] };
    });
    steps.push({ node: k, seed: false, updates, adjoints: adj.slice() });
  }
  return { values, steps };
}

/** The forward sweep for one seeded input: every node, in order, gets its tangent (the slope of the node with respect to that input). */
export function forwardSteps(graph, seedNode) {
  const values = evaluate(graph);
  const tangent = [];
  const steps = [];
  graph.nodes.forEach((node, k) => {
    const args = node.args || [];
    const slopes = local(graph, values, k);
    const parts = args.map((from, i) => ({ from, slope: slopes[i], tangent: tangent[from], term: slopes[i] * tangent[from] }));
    tangent[k] = node.op === 'input' ? (k === seedNode ? 1 : 0) : node.op === 'const' ? 0 : parts.reduce((s, p) => s + p.term, 0);
    steps.push({ node: k, parts, tangents: tangent.slice() });
  });
  return { values, steps };
}

/** Central differences with step h: the slow way, one pair of evaluations per input. */
export function finiteDifference(graph, h = 1e-6) {
  const last = graph.nodes.length - 1;
  return inputsOf(graph).map((k) => {
    const up = evaluate(graph, { [k]: graph.nodes[k].value + h })[last];
    const down = evaluate(graph, { [k]: graph.nodes[k].value - h })[last];
    return (up - down) / (2 * h);
  });
}

/** How many sweeps each mode needs for the gradient of the last node with respect to all inputs. */
export const sweepsNeeded = (graph) => ({ reverse: 1, forward: inputsOf(graph).length });
