import { createElement } from 'react';
import SeriesWorkshop from '../SeriesWorkshop.jsx';
// Derived from the UCI digits data. See DATA-LICENSE.txt.
import digitModel from './digits-model.json';
function create(root) {
  const $ = id => root.getElementById(id);
  const soft = xs => {
    const max = Math.max(...xs),
      e = xs.map(x => Math.exp(x - max)),
      sum = e.reduce((a, b) => a + b, 0);
    return e.map(x => x / sum);
  };
  function bars(names, weights) {
    return names.map((t, i) => `<div class="track"><span>${t}</span><div><i style="width:${100 * weights[i]}%"></i></div><em>${(weights[i] * 100).toFixed(1)}%</em></div>`).join('');
  }
  function range(id, name, min, max, start, step = 1) {
    return `<label for="${id}">${name}<output id="${id}N">${start}</output></label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${start}">`;
  }
  const num = id => Number($(id).value);
  const fit = (steps = 600, rate = .2, seed = 7, dead = false) => {
    let state = seed >>> 0;
    function rand() {
      state = Math.imul(state, 1664525) + 1013904223 >>> 0;
      return state / 2147483648 - 1;
    }
    let w = Array.from({
      length: 4
    }, () => [rand(), rand(), dead ? -3 : .1]);
    let v = w.map(rand);
    let c = 0;
    const log = [];
    for (let t = 0; t <= steps; t++) {
      const dw = w.map(() => [0, 0, 0]);
      const dv = v.map(() => 0);
      let dc = 0;
      let loss = 0;
      const probs = [];
      for (const [x, y, a] of [[0, 0, 0], [0, 1, 1], [1, 0, 1], [1, 1, 0]]) {
        const h = w.map(r => Math.max(0, r[0] * x + r[1] * y + r[2])),
          z = h.reduce((s, u, i) => s + v[i] * u, c),
          p = 1 / (1 + Math.exp(-z)),
          e = (p - a) / 4;
        probs.push(p);
        loss += (Math.max(0, z) - a * z + Math.log1p(Math.exp(-Math.abs(z)))) / 4;
        for (let j = 0; j < 4; j++) {
          dv[j] += e * h[j];
          const g = h[j] > 0 ? e * v[j] : 0;
          dw[j][0] += g * x;
          dw[j][1] += g * y;
          dw[j][2] += g;
        }
        dc += e;
      }
      log.push({
        t,
        w,
        v,
        c,
        loss,
        probs
      });
      w = w.map((r, i) => r.map((u, j) => u - rate * dw[i][j]));
      v = v.map((u, i) => u - rate * dv[i]);
      c -= rate * dc;
    }
    return log;
  };
  const nf = x => Number(x.toFixed(5)).toLocaleString('en-US', {
      maximumFractionDigits: 5
    }),
    pct = x => (100 * x).toFixed(2) + '%',
    sig = z => 1 / (1 + Math.exp(-z)),
    big = (l, x) => '<h3>' + l + ' <strong>' + x + '</strong></h3>',
    note = s => '<p>' + s + '</p>',
    check = (id, label) => '<label class="switch"><input id="' + id + '" type="checkbox">' + label + '</label>',
    xy = (a = .8, b = .2) => range('x', 'Left', 0, 1, a, .01) + range('y', 'Right', 0, 1, b, .01),
    table = arr => '<div class="ribbon" style="grid-template-columns:repeat(' + arr.length + ',1fr)">' + arr.map(v => '<span class="sq">' + v + '</span>').join('') + '</div>';
  function predict(m, x, y) {
    return sig(m.w.reduce((a, [u, v, b], i) => a + m.v[i] * Math.max(0, u * x + v * y + b), m.c));
  }
  function mapView(f) {
    const x = num('x'),
      y = num('y'),
      p = f(x, y),
      tile = document.createElement('canvas');
    tile.width = tile.height = 140;
    const c = tile.getContext('2d');
    for (let a = 0; a < 140; a++) for (let b = 0; b < 140; b++) {
      const t = f(a / 139, 1 - b / 139);
      c.fillStyle = 'rgb(' + [211 + 27 * t, 226 - 100 * t, 249 - 171 * t].map(Math.round).join(',') + ')';
      c.fillRect(a, b, 1, 1);
    }
    return '<div class="maprow"><svg viewBox="-10 -10 160 160" aria-label="Inspection score increases from pale blue to orange. The dot marks your readings." role="img"><image width="140" height="140" href="' + tile.toDataURL() + '"/>' + [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => '<circle cx="' + 140 * a + '" cy="' + 140 * (1 - b) + '" r="5" fill="' + (a === b ? 'white' : '#ffc654') + '" stroke="#12253d" stroke-width="2"/>').join('') + '<circle cx="' + 140 * x + '" cy="' + 140 * (1 - y) + '" r="4" fill="#1afce2" stroke="#10223a" stroke-width="2"/></svg><div>' + big('Check score', pct(p)) + '<b>' + (p > .5 ? 'Inspect' : 'Clear') + '</b><p>Left → · Right ↑</p>Orange means a higher score. Gold corners need inspection.</div></div>';
  }
  let pixels = [];
  let origin = '';
  let pen = false;
  const three = digitModel.examples.find(r => r.label === 3 && r.pred === 3),
    wrong = digitModel.examples.find(r => r.i === 5);
  function loadImage(r) {
    pixels = r ? r.x.slice() : Array(64).fill(0);
    origin = r ? 'Test row ' + r.i + ' · label ' + r.label : 'Drawing pad';
  }
  function classify(xs) {
    const [w, b, v, c] = digitModel.params;
    const layer = (x, W, B) => B.map((u, i) => x.reduce((s, a, j) => s + a * W[j][i], u));
    const h = layer(xs.map(x => x / 16), w, b).map(x => Math.max(0, x));
    return soft(layer(h, v, c));
  }
  function drawPad() {
    const pad = $('pad'),
      ct = pad.getContext('2d');
    pixels.forEach((v, i) => {
      ct.fillStyle = 'rgb(' + [27 + 69 * v / 16, 51 + 196 * v / 16, 78 + 125 * v / 16].map(Math.round).join(',') + ')';
      ct.fillRect(i % 8 * 40, Math.floor(i / 8) * 40, 38, 38);
    });
    const p = classify(pixels),
      y = p.indexOf(Math.max(...p));
    return big('Top class', y + ' · ' + pct(p[y])) + note(origin + (pixels.some(Boolean) ? '' : ' · Blank input. This model always chooses a digit.')) + bars([...Array(10).keys()], p);
  }
  const labs = [['Draw a digit', 'Can it read your handwriting?', 'Draw slowly on the grid. Try a three, then erase a few cells. Scores are computed here using the trained weights. No drawing leaves this page.', () => '<canvas id="pad" width="320" height="320" aria-label="8 by 8 drawing pad. Use the pointer to draw or the sample buttons below."></canvas><div class="stepper"><button id="sample">Sample 3</button><button id="miss">Mistake</button><button id="clear">Clear</button></div>' + check('rubber', 'Erase cells'), drawPad], ['Train XOR', 'Train four hidden units', 'Start at zero, then try 10 and 600 updates. Change the seed while both readings are 0.5. Try closing every hidden gate.', () => range('step', 'Updates', 0, 600, 0) + '<div class="stepper"><button id="rew">Reset</button><button id="plus">+1</button><button id="ten">10</button><button id="end">Train 600</button></div><label>Seed <select id="seed"><option>7</option><option>1</option></select></label>' + check('dead', 'Dead units (bias −3)') + range('rate', 'Step size', .01, .5, .2, .01) + xy(.5, .5), () => {
    const t = num('step'),
      m = fit(t, num('rate'), num('seed'), $('dead').checked)[t];
    return big('Mean loss', nf(m.loss)) + mapView((x, y) => predict(m, x, y)) + note('Training scores · 00, 01, 10, 11') + table(m.probs.map(p => pct(p))) + big('Correct', m.probs.filter((p, i) => p > .5 === (i === 1 || i === 2)).length + ' / 4');
  }], ['One neuron', 'Move the dividing line', 'Change one weight or the bias. A score above zero triggers inspection.', () => xy() + range('a', 'Left weight', -3, 3, 2, .1) + range('b', 'Right weight', -3, 3, -1, .1) + range('bias', 'Bias', -3, 3, -.4, .1), () => {
    const z = (x, y) => x * num('a') + y * num('b') + num('bias');
    return big('Logit', nf(z(num('x'), num('y')))) + mapView((x, y) => sig(z(x, y))) + note('Exactly one sensor on should trigger inspection. Can you get all four corners right?');
  }], ['Hidden units', 'Compare opposite differences', 'Move both sensors. Make them equal, then try the opposite corners.', () => xy(), () => {
    const a = num('x') - num('y'),
      h = Math.max(0, a),
      g = Math.max(0, -a);
    return big('ReLU(L − R)', nf(h)) + big('ReLU(R − L)', nf(g)) + big('6 × sum − 3', nf(6 * (h + g) - 3)) + mapView((x, y) => sig(6 * Math.abs(x - y) - 3));
  }], ['Sigmoid', 'When does a score pass?', 'A threshold changes which scores trigger action.', () => range('z', 'Logit', -8, 8, 1, .1) + range('th', 'Threshold', .01, .99, .5, .01), () => {
    const p = sig(num('z'));
    return big('Probability', pct(p)) + bars(['Check', 'Clear'], [p, 1 - p]) + big('Decision', p > num('th') ? 'Check' : 'Clear');
  }], ['Parameters', 'Count the weights and biases', 'Try 2 → 2 → 1, then 64 → 32 → 10. Biases belong to the receiving layer.', () => range('a', 'Inputs', 1, 128, 64) + range('b', 'Hidden units', 1, 128, 32) + range('c', 'Outputs', 1, 10, 10), () => {
    const a = (num('a') + 1) * num('b');
    const b = (num('b') + 1) * num('c');
    return big('First layer', nf(a)) + big('Second layer', nf(b)) + big('Total', nf(a + b));
  }], ['Loss', 'How expensive is confidence?', 'Push the score close to one. Flip the true label and compare the losses.', () => range('p', 'Check probability', .001, .999, .9, .001) + range('y', 'True label', 0, 1, 1), () => big('Cross entropy', nf(-Math.log(num('y') ? num('p') : 1 - num('p')))) + big('Logit gradient', nf(num('p') - num('y')))], ['Descent', 'Find the bottom of the bowl', 'Minimize (w − 3)². Try rates of 0.25, 1 and 1.1. Watch for oscillation.', () => range('w', 'Starting weight', -2, 8, 1, .1) + range('rate', 'Learning rate', 0, 1.2, .25, .05) + range('t', 'Updates', 1, 10, 4), () => {
    let x = num('w');
    let r = big('Initial slope', nf(2 * (x - 3)));
    for (let i = 1; i <= num('t'); i++) {
      x -= num('rate') * 2 * (x - 3);
      r += note('Step ' + i + ' · w = ' + nf(x) + ' · loss = ' + nf((x - 3) ** 2));
    }
    return r;
  }], ['One update', 'Edit a single neuron', 'Use input (1, 0) and target 1. Both the left weight and the bias receive the same correction.', () => range('rate', 'Learning rate', 0, 1, .2, .01), () => {
    const r = num('rate') * .5;
    return big('Before', '0.2, −0.3, −0.2') + big('After', [.2 + r, -.3, -.2 + r].map(nf).join(', ')) + big('New score', nf(2 * r)) + big('New loss', nf(-Math.log(sig(2 * r))));
  }], ['Gradient', 'Check one hidden weight', 'The input is (0.8, 0.2). Compare the analytic gradient against two nearby evaluations. Try a weight of 0.25 at the hinge.', () => range('w', 'First weight', 0, 2, 1, .01) + range('eps', 'Decimal places in ε', 1, 8, 4), () => {
    const w = num('w'),
      e = 10 ** -num('eps'),
      z = w => 6 * Math.max(0, .8 * w - .2) - 3,
      f = w => Math.log1p(Math.exp(-z(w)));
    return big('Loss', nf(f(w))) + big('Backprop', nf(w > .25 ? (sig(z(w)) - 1) * 4.8 : 0)) + big('Centered difference', nf((f(w + e) - f(w - e)) / (2 * e))) + note('At the hinge we choose zero. The centered estimate samples both sides.');
  }], ['Softmax', 'Make the scores compete', 'Change the scores for 3, 8 and 9. Add a common shift. The true label is 8.', () => range('a', 'Digit 3', -6, 6, 3, .1) + range('b', 'Digit 8', -6, 6, 2, .1) + range('c', 'Digit 9', -6, 6, 1, .1) + range('shift', 'Common shift', 0, 1000, 0, 10), () => {
    const p = soft(['a', 'b', 'c'].map(id => num(id) + num('shift')));
    return bars(['3', '8', '9'], p) + big('Loss', nf(-Math.log(p[1]))) + note('Gradients for 3, 8, 9') + table(p.map((x, i) => nf(x - (i === 1))));
  }], ['Batches', 'How many updates?', 'Set aside validation examples before computing batches. Keep the final partial batch.', () => range('va', 'Validation rows', 0, 800, 400, 10) + range('bs', 'Batch size', 1, 256, 64) + range('ep', 'Epochs', 1, 50, 30), () => {
    const n = 3823 - num('va');
    const b = num('bs');
    const k = Math.ceil(n / b);
    return big('Training rows', nf(n)) + big('Batches per epoch', k) + big('Final batch size', n % b || b) + big('Total updates', nf(k * num('ep')));
  }], ['Training log', 'Inspect real measurements', 'Move through 30 epochs. Compare training and validation loss on the supplied run.', () => range('epoch', 'Epoch', 0, 30, 1), () => {
    const [t, l, h, vl, vh] = digitModel.history[num('epoch')];
    return big('Updates', 54 * t) + bars(['Train', 'Validate'], [h / 3423, vh / 400]) + big('Train loss', nf(l)) + big('Validation loss', nf(vl)) + note(h + ' of 3,423 training hits · ' + vh + ' of 400 validation hits');
  }], ['Errors', 'Read the confusion matrix', 'Choose a true digit. Bars show where its predictions landed. Precision uses the entire prediction column.', () => range('d', 'True digit', 0, 9, 7), () => {
    const d = num('d'),
      r = digitModel.cm[d],
      n = r.reduce((a, b) => a + b),
      c = digitModel.cm.reduce((a, b) => a + b[d], 0);
    return big('Recall', r[d] + ' / ' + n + ' · ' + pct(r[d] / n)) + big('Precision', r[d] + ' / ' + c + ' · ' + pct(r[d] / c)) + bars(r.map((x, i) => i + ' · ' + x), r.map(x => x / n));
  }], ['Whole code', 'Read the entire field', 'Assume independent errors at one fixed accuracy. This is a thought experiment. Real errors can be correlated.', () => range('len', 'Digits in field', 1, 15, 5) + range('p', 'Accuracy per digit (%)', 70, 100, 94.77, .01), () => big('All digits correct', pct((num('p') / 100) ** num('len'))) + note('Measure full fields separately before using this estimate.')], ['Review', 'Choose an acceptance cutoff', 'Explore the 56 curated examples, including 26 mistakes. This deliberately difficult sample cannot estimate real service performance.', () => range('th', 'Minimum top score', 0, 1, .9, .01), () => {
    const rs = digitModel.examples.filter(r => Math.max(...r.p) >= num('th'));
    const errors = rs.filter(r => r.pred !== r.label).length;
    return big('Auto-accepted', rs.length) + big('Sent for review', digitModel.examples.length - rs.length) + big('Wrong among accepted', rs.length ? errors + ' · ' + pct(errors / rs.length) : 'No accepted digits') + note('Avoid tuning on this demonstration. Choose thresholds on representative validation data.');
  }]];
  function select(n) {
    if (n === 0) loadImage(three);
    const [, title, instructions, controls, draw] = labs[n];
    $('activity').innerHTML = '<div class="work"><div><h3>' + title + '</h3><p>' + instructions + '</p>' + controls() + '</div><div class="calc" id="answer" aria-live="polite"></div></div>';
    function render() {
      root.querySelectorAll('#activity input[type=range]').forEach(el => $(el.id + 'N').textContent = el.value);
      $('answer').innerHTML = draw();
    }
    $('activity').oninput = render;
    render();
    if (n === 1) {
      const jump = i => {
        $('step').value = i;
        render();
      };
      $('rew').onclick = () => select(1);
      $('plus').onclick = () => jump(num('step') + 1);
      $('ten').onclick = () => jump(10);
      $('end').onclick = () => jump(600);
    }
    if (n === 0) {
      const pad = $('pad');
      for (const [key, item] of [['sample', three], ['miss', wrong], ['clear', null]]) $(key).onclick = () => {
        loadImage(item);
        $('rubber').checked = false;
        render();
      };
      let last = null;
      function paint(e) {
        const b = pad.getBoundingClientRect(),
          x = (e.clientX - b.left) * 8 / b.width,
          y = (e.clientY - b.top) * 8 / b.height;
        if (x < 0 || x >= 8 || y < 0 || y >= 8) {
          last = null;
          return;
        }
        const [u, v] = last || [x, y],
          n = Math.max(1, Math.ceil(4 * Math.hypot(x - u, y - v)));
        for (let j = 1; j <= n; j++) {
          const a = u + (x - u) * j / n,
            b = v + (y - v) * j / n;
          if ($('rubber').checked) pixels[Math.floor(b) * 8 + Math.floor(a)] = 0;else for (let k = 0; k < 64; k++) pixels[k] = Math.max(pixels[k], Math.round(16 * Math.max(0, 1.24 - Math.hypot(k % 8 + .5 - a, Math.floor(k / 8) + .5 - b)) * 0.8));
        }
        last = [x, y];
        origin = 'Drawing pad';
        render();
      }
      pad.onpointerdown = e => {
        pen = true;
        last = null;
        pad.setPointerCapture(e.pointerId);
        paint(e);
      };
      pad.onpointermove = e => {
        if (pen) paint(e);
      };
      pad.onpointerup = pad.onlostpointercapture = pad.onpointercancel = () => {
        pen = false;
        last = null;
      };
    }
  }
  return {
    names: labs.map(l => l[0]),
    select
  };
}
const course = {
  ...{
    "title": "Neural Networks From Scratch",
    "module": "neural-networks/00-perceptrons-mlps-and-backpropagation/09-capstone-mlp-from-scratch-in-numpy",
    "video": null,
    "paper": "1512.03385",
    "chapters": [[0, "Two lights and a handwritten number"], [144, "What goes into a neuron?"], [290, "Weights, bias and a score"], [433, "Draw the decision boundary"], [577, "From a score to a probability"], [726, "The four points one neuron cannot separate"], [874, "Give a neuron a hinge"], [1027, "Wire the first complete network"], [1172, "Trace a forward pass by hand"], [1326, "Check all four cases"], [1474, "Read an entire layer as a matrix"], [1625, "What makes a network deep?"], [1780, "How wrong was the prediction?"], [1934, "Learn the meaning of a derivative"], [2084, "Take a gradient descent step"], [2226, "Train one actual neuron"], [2383, "How hidden neurons get credit"], [2540, "Check the math before trusting it"], [2693, "Build a network in plain Python"], [2841, "One update across four examples"], [2993, "Watch a boundary learn"], [3143, "How to stop a network learning"], [3296, "The box nobody labeled"], [3449, "Design a fair test"], [3601, "From handwriting to a grid"], [3752, "Who wrote the test digits?"], [3901, "Build a ten-way classifier"], [4053, "Softmax with three numbers"], [4200, "Teach the correct class"], [4352, "Run the digit experiment"], [4498, "Read the training log"], [4652, "The unfamiliar handwriting exam"], [4796, "Investigate a confident mistake"], [4939, "Draw a digit yourself"], [5086, "From a model to a service"], [5246, "Can you teach it back?"]],
    "jumps": [33, 18, 2, 8, 4, 10, 12, 14, 15, 16, 27, 23, 30, 31, 34, 34],
    "slug": "neural",
    "next": ["neural-networks/00-perceptrons-mlps-and-backpropagation/06-backpropagation-step-by-step-derivation", "Backpropagation by Hand"]
  },
  create
};
export default function Workshop(props) {
  return createElement(SeriesWorkshop, {
    ...props,
    course
  });
}
