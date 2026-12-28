import { createElement } from 'react';
import SeriesWorkshop from '../SeriesWorkshop.jsx';
function create(root) {
  const $ = id => root.getElementById(id);
  function range(id, name, min, max, start, step = 1) {
    return `<label for="${id}">${name}<output id="${id}N">${start}</output></label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${start}">`;
  }
  const num = id => Number($(id).value);
  const pass = (par = [1, 1, -1, 1, 2, 2, -1], row = [2, 1, 3, 5], rate = .01) => {
    const [w, u, b, a, c, d, f] = par;
    const [x, s, t, v] = row;
    const z = x * w + s * u + b;
    const h = Math.max(0, z);
    const p = a * h + c;
    const q = d * h + f;
    const r = p - t;
    const k = q - v;
    const l = (r * r + k * k) / 2;
    const m = a * r + d * k;
    const g = z > 0 ? m : 0;
    const gr = [g * x, g * s, g, r * h, r, k * h, k];
    return {
      z,
      h,
      p,
      q,
      r,
      k,
      l,
      m,
      g,
      gr,
      next: par.map((w, i) => w - rate * gr[i])
    };
  };
  const params = [1, 1, -1, 1, 2, 2, -1],
    A = [2, 1, 3, 5],
    B = [3, 1, 6, 4],
    C = [1, 2, 5, 2],
    names = ['w', 'u', 'b', 'a', 'c', 'd', 'f'];
  const nf = x => String(+x.toFixed(6)),
    big = (a, b) => '<h3>' + a + ' <strong>' + b + '</strong></h3>',
    note = x => '<p>' + x + '</p>',
    toggle = (id, label) => '<label class="switch"><input type="checkbox" id="' + id + '">' + label + '</label>',
    table = (...rows) => '<div class="bt">' + rows.map(r => '<div>' + r.map(a => '<span>' + a + '</span>').join('') + '</div>').join('') + '</div>',
    pair = (a = 3, b = 5) => range('t', 'Actual coffee time', 1, 8, a, .5) + range('v', 'Actual food time', 1, 8, b, .5),
    probe = (p, i, e) => (pass(p.map((v, j) => v + (i === j ? e : 0))).l - pass(p.map((v, j) => v - (i === j ? e : 0))).l) / (2 * e);
  function train(n = 200, rate = .01) {
    let p = params.slice();
    const history = [];
    for (let i = 0; i <= n; i++) {
      const a = pass(p, A);
      const b = pass(p, B);
      history.push([i, (a.l + b.l) / 2, pass(p, C).l]);
      p = p.map((v, j) => v - rate * (a.gr[j] + b.gr[j]) / 2);
    }
    return history;
  }
  function curve(data, n) {
    const top = Math.max(...data.flatMap(a => a.slice(1))),
      x = i => 10 + 380 * i / (data.length - 1),
      y = v => 137 - 117 * v / top;
    return '<svg viewBox="0 0 400 160" role="img" aria-label="Mean training cost in mint, held-aside cost in gold. The vertical line marks the selected step.">' + ['#58e3c2', '#ffca68'].map((c, j) => '<polyline points="' + data.map((a, i) => x(i) + ',' + y(a[j + 1])).join(' ') + '" fill="none" stroke="' + c + '" stroke-width="3"/>').join('') + '<path d="M' + x(n) + ' 10 v130" stroke="white" stroke-dasharray="3 2"/><text x="10" y="157" font-size="12" fill="#fff">0</text><text x="367" y="157" font-size="12" fill="#fff">200</text></svg>';
  }
  function circuit(r, t) {
    const points = [[59, 99], [214, 99], [364, 45], [364, 153]],
      labels = [['z', r.z], ['h', r.h], ['Coffee', r.p], ['Food', r.q]],
      back = [r.g, r.m, r.r, r.k],
      active = [5, 4, 2, 2];
    return '<svg role="img" aria-label="Forward values and return signals" viewBox="0 0 426 221"><path stroke="#6e89ac" stroke-width="3" fill="none" d="M60 99H214L360 45 M214 99L360 153"/>' + points.map(([x, y], i) => '<g transform="translate(' + x + ' ' + y + ')"><rect x="-52" y="-31" width="104" height="62" rx="10" fill="' + (i > 1 ? '#c9f5ea' : '#e0eaff') + '"/><g text-anchor="middle" fill="#12253d"><text y="-9" font-size="14">' + labels[i][0] + '</text><text y="19" font-size="22" font-weight="bold">' + nf(labels[i][1]) + '</text></g>' + (t >= active[i] ? '<text y="52" fill="#ffca68" text-anchor="middle" font-weight="bold" font-size="16">grad ' + nf(back[i]) + '</text>' : '') + '</g>').join('') + '</svg>';
  }
  const labs = [['Walk the graph', 'Trace one order by hand', 'Move one step at a time. Gold numbers show the return signals. Change the targets to find a cancellation.', () => range('stage', 'Step', 0, 6, 0) + '<div class="stepper"><button id="reset">Reset</button><button id="minus">Previous</button><button id="plus">Next step</button></div>' + pair(), () => {
    const t = num('stage');
    const r = pass(params, [2, 1, num('t'), num('v')]);
    return circuit(r, t) + big(['Forward values', 'Add the two costs', 'Prediction gradients', 'Multiply on each path', 'Add both contributions', 'Cross the open gate', 'Reach the first weight'][t], ['h = 2', 'L = ' + nf(r.l), nf(r.r) + ' and ' + nf(r.k), nf(r.r) + ' and ' + nf(2 * r.k), 'dh = ' + nf(r.m), 'dz = ' + nf(r.g), 'dw = ' + nf(r.gr[0])][t]) + note(['2 coffees and 1 sandwich. Both heads use the same hidden value.', 'Half the square of each signed error, then add.', 'Subtract each actual time from its prediction.', 'The coffee route multiplies by 1, the food route by 2.', 'At the fork add both messages, including their signs.', 'Since z is positive, its local slope is 1.', 'Multiply by the coffee count of 2.'][t]);
  }], ['Receipt', 'Change the order', 'The model has fixed weights. Change one input or recorded time and follow the errors.', () => range('x', 'Coffees', 1, 4, 2) + range('s', 'Sandwiches', 1, 4, 1) + pair(), () => {
    const r = pass(params, ['x', 's', 't', 'v'].map(num));
    return circuit(r, 0) + table(['Head', 'Error', 'Cost'], ['Coffee', nf(r.r), nf(r.r ** 2 / 2)], ['Food', nf(r.k), nf(r.k ** 2 / 2)]) + big('Total loss', nf(r.l));
  }], ['Slope', 'Shrink the bias change', 'Approach the original coffee bias of 2 from either side. Keep the kitchen settings fixed.', () => range('n', 'Decimal places in step', 1, 6, 1) + toggle('left', 'Approach from the left'), () => {
    const e = 10 ** -num('n') * ($('left').checked ? -1 : 1),
      l = pass([1, 1, -1, 1, 2 + e, 2, -1]).l;
    return big('Bias', nf(2 + e)) + big('New loss', l.toFixed(10)) + big('Average slope', ((l - 2.5) / e).toFixed(7)) + note('The local derivative at the original bias is 1.');
  }], ['Local rules', 'What comes back?', 'Vary the downstream gradient and both inputs. For a product each input uses the opposite factor.', () => range('g', 'Incoming gradient', -8, 8, 5) + range('a', 'Left input', -6, 6, 4) + range('b', 'Right input', -6, 6, 3), () => {
    const a = num('a');
    const b = num('b');
    const g = num('g');
    return table(['Operation', 'Left grad', 'Right grad'], ['Add', g, g], ['Subtract', g, -g], ['Multiply', g * b, g * a]) + big('Derivative of ½ × left²', a) + note('The last line uses a unit incoming gradient.');
  }], ['Shared paths', 'Who wins at the fork?', 'Raise the cost multiplier on the coffee branch. Find where the gradients cancel. Then try 5.', () => range('m', 'Coffee multiplier', 0, 6, 1, .25) + pair(), () => {
    const r = pass(params, [2, 1, num('t'), num('v')]),
      a = num('m') * r.r,
      b = 2 * r.k;
    return big('Coffee contribution', nf(a)) + big('Food contribution', nf(b)) + big('Total at h', nf(a + b)) + big('First weight gradient', nf(2 * (a + b))) + note(a + b === 0 ? 'The branches cancel.' : a + b < 0 ? 'A small increase in w helps.' : 'A small decrease in w helps.');
  }], ['Gate', 'Open or close the gate', 'Set the shared bias to −4, −3 and −1. At exactly zero our code uses slope 0.', () => range('b', 'Bias b', -5, 1, -1, .1), () => {
    const r = pass([1, 1, num('b'), 1, 2, 2, -1]);
    return circuit(r, 5) + big('Gate slope', r.z > 0 ? 1 : 0) + big('Gradient of w', nf(r.gr[0])) + note('Food may have a negative prediction. This teaching model does not constrain times.');
  }], ['All seven', 'Inspect one full backward pass', 'Adjust the two output weights to see which gradients change. Follow the original parameter order.', () => range('a', 'Coffee weight', -2, 3, 1, .1) + range('d', 'Food weight', -2, 4, 2, .1), () => {
    const p = [1, 1, -1, num('a'), 2, num('d'), -1];
    const r = pass(p);
    return table(['Setting', 'Value', 'Gradient'], ...names.map((v, i) => [v, p[i], nf(r.gr[i])])) + big('Loss', nf(r.l));
  }], ['Take a step', 'Update all seven settings', 'Each comparison starts from the original network. Try rates 0.01, 0.05 and 0.1.', () => range('rate', 'Learning rate', 0, .12, .01, .001), () => {
    const t = num('rate');
    const r = pass(pass(params, A, t).next);
    return table(['Measure', 'Before', 'After'], ['Coffee', 4, nf(r.p)], ['Food', 3, nf(r.q)], ['Loss', 2.5, nf(r.l)]) + big('Loss change', nf(r.l - 2.5)) + big('Linear estimate of change', nf(-79 * t)) + note('The estimate is only local. A large step can miss the minimum.');
  }], ['Gradient check', 'Find the broken path', 'Compare each derivative to two forward probes. Drop a contribution, then try the gate corner.', () => range('e', 'Decimal places in ε', 1, 8, 2) + toggle('bug', 'Drop the coffee contribution') + toggle('corner', 'Set z to the corner at zero'), () => {
    const p = params.slice();
    if ($('corner').checked) p[2] = -3;
    const r = pass(p);
    const g = r.gr.slice();
    if ($('bug').checked && r.z > 0) g.splice(0, 3, 4 * r.k, 2 * r.k, 2 * r.k);
    return table(['Name', 'Backward', 'Probe'], ...names.map((v, i) => [v, nf(g[i]), nf(probe(p, i, 10 ** -num('e')))])) + note($('corner').checked ? 'At z = 0 there is no ordinary derivative. Centered probes mix the two slopes.' : 'Tiny numerical differences can come from rounding.');
  }], ['Two orders', 'One batch, one update', 'Change the coffee count in order B. Its recorded times remain 6 and 4. Compare averaging and summing.', () => range('x', 'Coffees in B', 1, 5, 3) + toggle('sum', 'Use the sum instead of the mean'), () => {
    const a = pass(),
      b = pass(params, [num('x'), 1, 6, 4]),
      n = $('sum').checked ? 1 : 2,
      g = (a.gr[0] + b.gr[0]) / n;
    return table(['Order', 'Loss', 'dw'], ['A', a.l, a.gr[0]], ['B', b.l, b.gr[0]], ['Batch', (a.l + b.l) / n, g]) + big('Updated w at 0.01', nf(1 - .01 * g));
  }], ['Late or on time', 'Binary cross entropy', 'The input h is 2 and the weight is 1. Vary the bias to shift the raw score. Compare both labels.', () => range('b', 'Bias', -8, 4, -2, .1) + range('y', 'Late label', 0, 1, 1), () => {
    const z = 2 + num('b');
    const p = 1 / (1 + Math.exp(-z));
    const y = num('y');
    return big('Score', nf(z)) + big('Late probability', nf(p)) + big('Loss', nf(-Math.log(y ? p : 1 - p))) + big('Score gradient', nf(p - y)) + big('Weight gradient', nf(2 * (p - y)));
  }], ['Depth', 'Follow a long chain', 'Multiply by the same local slope at every operation. Compare 0.5, 1 and 2. A negative slope can flip the sign.', () => range('s', 'Local slope', -2, 2, .5, .05) + range('n', 'Depth', 1, 30, 10), () => {
    const s = num('s');
    const n = num('n');
    const g = s ** n;
    return big('Return signal', g.toPrecision(6)) + note('Starting gradient = 1') + table(['Depth', 'Signal'], ...[...new Set([1, Math.ceil(n / 2), n])].map(i => [i, (s ** i).toPrecision(5)]));
  }], ['Shortcut', 'Add a residual route', 'For y = x + F(x), the direct path contributes the incoming gradient. Try a branch derivative of −1.', () => range('d', 'Derivative of F', -2, 2, .2, .1) + range('g', 'Incoming gradient', -6, 6, 3), () => {
    const a = num('g');
    const b = num('d') * a;
    return big('Direct', a) + big('Learned route', nf(b)) + big('Combined', nf(a + b));
  }], ['Tied weight', 'One weight used twice', 'The input is 2. The same weight acts twice. Compare one shared update with two independent settings.', () => range('w', 'Weight', 0, 5, 3, .1) + range('t', 'Target', 1, 25, 16), () => {
    const w = num('w');
    const y = 2 * w * w;
    const t = num('t');
    const g = (y - t) * 2 * w;
    return big('Prediction', nf(y)) + big('Each contribution', nf(g)) + big('Tied gradient', nf(2 * g)) + table(['At rate 0.01', 'New value'], ['Shared', nf(w - .02 * g)], ['Separate', nf(w - .01 * g) + ' each']);
  }], ['Train and test', 'Does order C improve?', 'Run the two-order batch for up to 200 updates. Only A and B affect the parameters. C has two sandwiches.', () => range('step', 'Updates', 0, 200, 10) + '<div class="stepper"><button id="zero">Start</button><button id="end">Run 200</button></div>', () => {
    const h = train();
    const t = num('step');
    return curve(h, t) + big('Mean of A and B', nf(h[t][1])) + '<h3 style="color:#ffca68">Order C · ' + nf(h[t][2]) + '</h3>' + note('One receipt is a diagnostic example, too small to measure deployment performance.');
  }], ['Final challenge', 'Solve a new order', 'One coffee, two sandwiches. Predict the gradient of the sandwich weight before revealing the answer.', () => pair(2, 4) + range('guess', 'Your estimate of du', -20, 20, 0, 1) + toggle('reveal', 'Reveal the answer'), () => {
    const r = pass(params, [1, 2, num('t'), num('v')]);
    return $('reveal').checked ? circuit(r, 6) + big('du = 2 × dh', nf(r.gr[1])) + note(num('guess') === r.gr[1] ? 'Correct. Try changing the food target.' : 'Add the coffee residual to twice the food residual. Then multiply by 2.') : circuit(r, 0) + big('Your answer', num('guess')) + note('Start from the residual at each clock.');
  }]];
  function select(n) {
    const [, title, instructions, controls, draw] = labs[n];
    $('activity').innerHTML = '<div class="work"><div><h3>' + title + '</h3><p>' + instructions + '</p>' + controls() + '</div><div class="calc" id="answer" aria-live="polite"></div></div>';
    function render() {
      root.querySelectorAll('#activity input[type=range]').forEach(el => $(el.id + 'N').textContent = el.value);
      $('answer').innerHTML = draw();
    }
    $('activity').oninput = render;
    render();
    function move(id, x) {
      $(id).value = x;
      render();
    }
    if (n === 0) {
      $('reset').onclick = () => select(0);
      $('minus').onclick = () => move('stage', num('stage') - 1);
      $('plus').onclick = () => move('stage', num('stage') + 1);
    }
    if (n === 14) {
      $('zero').onclick = () => move('step', 0);
      $('end').onclick = () => move('step', 200);
    }
  }
  return {
    names: labs.map(l => l[0]),
    select
  };
}
const course = {
  ...{
    "title": "Backpropagation by Hand",
    "module": "neural-networks/00-perceptrons-mlps-and-backpropagation/06-backpropagation-step-by-step-derivation",
    "video": null,
    "paper": "1502.05767",
    "chapters": [[0, "One order, two wrong predictions"], [138, "Write down the job"], [278, "Meet the seven adjustable numbers"], [421, "Run the forward pass"], [565, "One number to minimize"], [711, "What a derivative measures"], [859, "The addition rule"], [1002, "Multiplication and the other input"], [1148, "Why the square loses its two"], [1297, "The chain rule in ordinary units"], [1449, "Follow the coffee branch"], [1595, "Follow the kitchen branch"], [1745, "Where the two paths meet"], [1890, "Can the gradient pass the gate?"], [2041, "Find the first weight gradient"], [2196, "Read the gradient as a whole"], [2356, "Make one simultaneous update"], [2510, "Did the whole network improve?"], [2664, "Verify the answer with two predictions"], [2813, "Break the backward pass"], [2965, "Build the backward pass in Python"], [3111, "How automatic differentiation works"], [3270, "Two orders in one batch"], [3419, "See the matrix behind the arithmetic"], [3568, "Change the question to yes or no"], [3720, "When gradients fade or explode"], [3880, "A shortcut through a residual block"], [4034, "Use the same weight twice"], [4182, "Train on two orders, test on a third"], [4339, "Your final receipt"]],
    "jumps": [3, 1, 5, 7, 12, 13, 15, 16, 18, 22, 24, 25, 26, 27, 28, 29],
    "slug": "backprop",
    "next": ["system-design/20-ai-and-genai-system-design/01-llm-application-architecture", "Design an AI Chatbot at Scale"]
  },
  create
};
export default function Workshop(props) {
  return createElement(SeriesWorkshop, {
    ...props,
    course
  });
}
