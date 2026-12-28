import { createElement } from 'react';
import SeriesWorkshop from '../SeriesWorkshop.jsx';
function create(root) {
  const $ = id => root.getElementById(id);
  function bars(names, weights) {
    return names.map((t, i) => `<div class="track"><span>${t}</span><div><i style="width:${100 * weights[i]}%"></i></div><em>${(weights[i] * 100).toFixed(1)}%</em></div>`).join('');
  }
  function range(id, name, min, max, start, step = 1) {
    return `<label for="${id}">${name}<output id="${id}N">${start}</output></label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${start}">`;
  }
  const num = id => Number($(id).value);
  const fit = (steps = 40, lr = .25, init = 'standard', s = 1, base = [[1, 0, 0], [0, 1, 1]]) => {
    const {
        train,
        val
      } = {
        "train": [[1, 0, 0, 0], [0, 1, 0, 1], [1, 0, 2, 0], [0, 0, 1, 0], [0, 2, 0, 1], [1, 2, 0, 1], [0, 1, 2, 0], [2, 0, 1, 0]],
        "val": [[0, 0, 2, 0], [2, 0, 0, 0], [0, 3, 0, 1], [1, 3, 0, 1], [1, 1, 2, 0], [0, 2, 1, 1]]
      },
      dot = (a, b) => a.reduce((z, v, i) => z + v * b[i], 0);
    let a = init === 'dead' ? [0, 0, 0] : [.1, -.1, .5];
    let b = [0, 0];
    const log = [];
    function score(x) {
      const h = dot(a, x);
      const y = base.map((r, i) => dot(r, x) + s * b[i] * h);
      const p = 1 / (1 + Math.exp(y[1] - y[0]));
      return {
        h,
        p,
        y
      };
    }
    for (let t = 0; t <= steps; t++) {
      const ga = [0, 0, 0];
      const gb = [0, 0];
      let loss = 0;
      for (const row of train) {
        const x = row.slice(0, 3),
          {
            h,
            p,
            y
          } = score(x),
          e = p - (1 - row[3]);
        loss += Math.log1p(Math.exp(y[1 - row[3]] - y[row[3]])) / train.length;
        for (let i = 0; i < 3; i++) ga[i] += s * e * (b[0] - b[1]) * x[i] / train.length;
        gb[0] += s * e * h / train.length;
        gb[1] -= s * e * h / train.length;
      }
      const pred = val.map(row => score(row.slice(0, 3)).p >= .5 ? 0 : 1);
      log.push({
        a,
        b,
        loss,
        pred,
        correct: pred.filter((v, i) => v === val[i][3]).length,
        maya: score([1, 0, 2]).p
      });
      a = a.map((v, i) => v - lr * ga[i]);
      b = b.map((v, i) => v - lr * gb[i]);
    }
    return log;
  };
  const nf4 = [-1, -0.6961928009986877, -0.5250730514526367, -0.39491748809814453, -0.28444138169288635, -0.18477343022823334, -0.09105003625154495, 0, 0.07958029955625534, 0.16093020141124725, 0.24611230194568634, 0.33791524171829224, 0.44070982933044434, 0.5626170039176941, 0.7229568362236023, 1];
  const nf = x => x.toLocaleString('en-US', {
    maximumFractionDigits: 4
  });
  const fmtVec = xs => '[' + xs.map(nf).join(', ') + ']';
  const check = (id, label, on = false) => '<label class="switch"><input type="checkbox" id="' + id + '" ' + (on ? 'checked' : '') + '>' + label + '</label>';
  const on = id => $(id).checked;
  const big = (label, x) => '<h3>' + label + ' <strong>' + x + '</strong></h3>';
  const nearest = (x, levels) => levels.reduce((a, b) => Math.abs(a - x) <= Math.abs(b - x) ? a : b);
  function packDemo(raw, levels = nf4) {
    const scale = Math.max(...raw.map(Math.abs)) || 1,
      codes = raw.map(x => levels.indexOf(nearest(x / scale, levels))),
      decoded = codes.map(i => scale * levels[i]);
    return {
      scale,
      codes,
      decoded
    };
  }
  function learningCurve(log, t) {
    const ymax = Math.max(1, ...log.map(p => p.loss)),
      x = i => 38 + 398 * i / (log.length - 1),
      y = p => 145 - 115 * p.loss / ymax;
    return '<svg viewBox="0 0 460 180" role="img" aria-label="Training loss, steps zero to forty" style="width:100%;display:block"><path d="M38 16V145H440" stroke="#839dbd" fill="none"/><path d="M' + log.map((p, i) => x(i) + ' ' + y(p)).join(' L') + '" fill="none" stroke="#7189ad" stroke-width="3"/><path d="M' + log.slice(0, t + 1).map((p, i) => x(i) + ' ' + y(p)).join(' L') + '" fill="none" stroke="#63eccb" stroke-width="4"/><path d="M' + x(t) + ' 22V145" stroke="#ffeeab" stroke-dasharray="4 5"/><circle cx="' + x(t) + '" cy="' + y(log[t]) + '" r="6" fill="#ffcf76"/><g font-size="15" fill="#cee1f5"><text x="6" y="34">' + nf(ymax) + '</text><text x="8" y="150">0</text><text x="35" y="168">0</text><text x="211" y="168">Step</text><text x="419" y="168">40</text><text x="73" y="17">Mean training loss</text></g></svg>';
  }
  const labs = [['Train LoRA', 'Can Maya reach billing?', 'Move through 40 full-batch updates on eight synthetic tickets. Set both factors to zero and watch what happens to the curve.', () => range('step', 'Training step', 0, 40, 0) + '<div class="stepper"><button id="rew">Reset</button><button id="plus">One step →</button><button id="end">Train 40</button></div>' + range('rate', 'Learning rate', 0, .5, .25, .05) + range('mult', 'Adapter scale', 0, 2, 1, .25) + check('dead', 'Initialize both A and B at zero'), () => {
    const log = fit(40, num('rate'), on('dead') ? 'dead' : 'standard', num('mult')),
      t = num('step'),
      p = log[t];
    return big('Maya’s route', p.maya >= .5 ? 'Billing' : 'Returns') + 'Billing probability · ' + nf(100 * p.maya) + '% &nbsp; / &nbsp; Validation · ' + p.correct + ' of 6' + learningCurve(log, t) + 'Loss · <strong>' + p.loss.toFixed(6) + '</strong><br>A · ' + fmtVec(p.a) + '<br>B · ' + fmtVec(p.b) + '<p>' + (on('dead') ? 'Both gradients vanish at zero.' : num('rate') === 0 || num('mult') === 0 ? 'The update is disabled by a zero setting.' : 'The original six weights stay frozen. This is a feature-based classifier.') + '</p>';
  }], ['Ticket', 'Route one request', 'Use the hand-calculated adapter. The model sees only payment, return and repetition signals. Clear all features to trigger the fallback.', () => range('pay', 'Payment', 0, 2, 1) + range('ret', 'Return', 0, 2, 0) + range('rep', 'Repeat debit', 0, 2, 2) + check('enabled', 'Enable adapter', true), () => {
    const x = num('pay'),
      r = num('ret'),
      d = num('rep'),
      u = on('enabled') ? d : 0,
      b = x + u,
      c = r + d - u;
    return big('Route', x + r + d === 0 ? 'Clarify' : b === c ? 'Tie · review' : b > c ? 'Billing' : 'Returns') + 'Base · ' + fmtVec([x, r + d]) + '<p>Correction · ' + fmtVec([u, -u]) + '</p>Scores · ' + fmtVec([b, c]) + '<p>Softmax billing · ' + nf(100 / (1 + Math.exp(c - b))) + '%</p>';
  }], ['Softmax', 'Turn scores into probabilities', 'Choose a billing ticket. Increase its score to reduce the cross-entropy loss.', () => range('bscore', 'Billing score', -3, 5, 1) + range('rscore', 'Returns score', -3, 5, 2), () => {
    const p = 1 / (1 + Math.exp(num('rscore') - num('bscore')));
    return big('Loss', nf(-Math.log(p))) + bars(['Billing', 'Returns'], [p, 1 - p]) + '<p>Score gradients · ' + fmtVec([p - 1, 1 - p]) + '</p>';
  }], ['Rank', 'Can one pattern explain every row?', 'The middle row is always twice the first. Move the bottom right entry and inspect the rank.', () => range('entry', 'Last entry', -5, 3, -3), () => {
    const a = num('entry');
    return big('Rank', a === -3 ? 1 : 2) + '<pre> 1   2   3\n 2   4   6\n−1  −2   ' + a + '</pre>' + (a === -3 ? 'Every row is a multiple of the first.' : 'The last row adds a second independent direction.');
  }], ['Parameters', 'Count trainable values', 'Set the input and output widths of one projection. The standard scale is alpha divided by rank.', () => range('di', 'Inputs', 512, 8192, 4096, 512) + range('out', 'Outputs', 256, 12288, 4096, 256) + range('rank', 'Rank', 1, 64, 8) + range('alpha', 'Alpha', 1, 128, 16), () => {
    const a = num('di'),
      b = num('out'),
      r = num('rank'),
      n = (a + b) * r;
    return big('Trainable', nf(n)) + 'A · ' + r + ' × ' + a + '<br>B · ' + b + ' × ' + r + '<p>Frozen W · ' + nf(a * b) + '</p>Fraction of W · ' + nf(100 * n / (a * b)) + '%<br>Scale · ' + nf(num('alpha') / r);
  }], ['Pencil step', 'Fit one deliberate example', 'Target scores are [3, 0]. Start from [1, 2]. A detects repetition and B starts at zero. This exercise uses half squared error.', () => range('eta', 'Learning rate', 0, .75, .25, .05) + range('hidden', 'Hidden value', 0, 3, 2, .5), () => {
    const h = num('hidden'),
      z = 2 * h * num('eta'),
      u = z * h;
    return big('New loss', nf((2 - u) ** 2)) + 'Gradient B · ' + fmtVec([-2 * h, 2 * h]) + '<p>Updated B · ' + fmtVec([z, -z]) + '</p>Scores · ' + fmtVec([1 + u, 2 - u]) + '<p>A has zero gradient on the first step.</p>';
  }], ['Labels', 'Did the answer survive?', 'A simplified example uses one token per box. Drop the last tokens and inspect the targets after masking.', () => range('length', 'Keep positions', 1, 6, 6) + check('assistant', 'Score only the assistant reply', true), () => {
    const seq = ['User', 'Paid', 'twice', 'Assistant', 'Billing', 'End'].slice(0, num('length')),
      start = on('assistant') ? 4 : 1,
      valid = seq.slice(start);
    return big('Supervised after shift', valid.length) + 'Input · ' + seq.join(' · ') + '<p>Scored · ' + (valid.join(' · ') || 'None') + '</p>' + (valid.length ? 'The prefix supplies context for later scores.' : 'The answer was truncated. Skip or repair this example.');
  }], ['NF4', 'Quantize a real block', 'Compare the NF4 codebook with a five-level teaching table or 16 equally spaced levels. Increase the outlier and watch the scale.', () => range('outlier', 'Last weight', 1.8, 20, 1.8, .2) + '<label for="book">Levels<select id="book"><option value="nf">NF4</option><option value="five">Five</option><option value="uniform">16 uniform</option></select></label>', () => {
    const table = $('book').value === 'nf' ? nf4 : $('book').value === 'five' ? [-1, -.5, 0, .5, 1] : Array.from({
        length: 16
      }, (_, i) => 2 * i / 15 - 1),
      raw = [-2, -.6, .3, num('outlier')],
      p = packDemo(raw, table);
    return big('Scale', nf(p.scale)) + 'Weights · ' + fmtVec(raw) + '<div class="ruler">' + table.map(t => '<b style="left:' + (t + 1) * 50 + '%;border-color:#60ebc9"></b>').join('') + '</div>Codes · ' + fmtVec(p.codes) + '<p>Decoded · ' + fmtVec(p.decoded) + '</p>Middle sum · ' + nf(p.decoded[1] + p.decoded[2]) + '<br>Original middle sum · −0.3';
  }], ['Double quant', 'What do scales cost?', 'Every primary block shares a scale. Estimate the extra cost with and without quantizing scales. Small metadata is omitted.', () => range('block', 'Primary block', 32, 256, 64, 32) + range('group', 'Secondary group', 64, 512, 256, 64) + range('billion', 'Billion weights', 1, 70, 7), () => {
    const a = num('block'),
      b = num('group'),
      m = 32 / a,
      n = 8 / a + 32 / (a * b);
    return big('Saved', nf((m - n) * num('billion') * 125) + ' MB') + 'Primary overhead · ' + nf(m) + ' bits per weight<p>Two-level overhead · ' + nf(n) + ' bits per weight</p>Including codes · ' + nf(4 + n) + ' bits per weight';
  }], ['Memory', 'Where did the memory go?', 'Estimate raw weights and state. This excludes activations, buffers, frozen unquantized modules and master copies.', () => range('model', 'Billion base weights', 1, 70, 7) + range('ada', 'Million adapter weights', 1, 64, 4) + range('working', 'Extra working GB', 0, 30, 0), () => {
    const n = num('model'),
      extra = num('working'),
      factors = .012 * num('ada'),
      sub = 4 + 8 / 64 + 32 / (64 * 256);
    return big('Full training', nf(12 * n + extra) + ' GB') + 'LoRA · ' + nf(2 * n + factors + extra) + ' GB<p>QLoRA · ' + nf(n * sub / 8 + factors + extra) + ' GB</p>Assume 2 bytes per trainable value, 2 for its gradient and 8 for optimizer statistics. Add measured working memory separately.';
  }], ['Batching', 'Count actual updates', 'Use complete groups of microbatches on one device. At the end of each epoch the last partial group also steps.', () => range('micro', 'Examples at once', 1, 8, 2) + range('accum', 'Accumulate', 1, 16, 8) + range('epochs', 'Epochs', 1, 5, 3), () => {
    const m = num('micro'),
      a = num('accum'),
      e = num('epochs');
    return big('Optimizer steps', Math.ceil(320 / (m * a)) * e) + 'Full effective batch · ' + m * a + '<p>Example presentations · ' + 320 * e + '</p>Backward passes · ' + Math.ceil(320 / m) * e;
  }], ['Padding', 'Find the wasted positions', 'Three short examples have lengths 100, 120 and 140. Change the length of a fourth, or process it separately.', () => range('longest', 'Fourth length', 140, 2000, 1000, 20) + check('separate', 'Run the fourth sequence separately'), () => {
    const n = num('longest'),
      used = 360 + n,
      total = on('separate') ? 420 + n : 4 * n;
    return big('Padding', nf((total - used) * 100 / total) + '%') + nf(used) + ' real tokens in ' + nf(total) + ' allocated positions. ' + nf(total - used) + ' positions are padding.';
  }], ['Evaluation', 'When is a mistake costly?', 'Out of 40 billing and 60 return requests, change the two types of error independently. Missed billing requests cost five points and extra referrals cost one.', () => range('fn', 'Missed billing', 0, 40, 4) + range('fp', 'Extra referrals', 0, 60, 6), () => {
    const m = num('fn'),
      f = num('fp'),
      tp = 40 - m;
    return big('Cost', 5 * m + f + ' points') + 'Accuracy · ' + (100 - m - f) + '%<p>Billing precision · ' + (tp + f ? nf(100 * tp / (tp + f)) + '%' : 'Undefined') + '</p>Billing recall · ' + nf(100 * tp / 40) + '%';
  }], ['Merge', 'Does the correction survive?', 'Hold the block maximum at one. A second weight starts at zero. Raise the correction past the midpoint between two NF4 values.', () => range('delta', 'Adapter correction', 0, .2, .03, .005), () => {
    const x = num('delta'),
      z = nearest(x, nf4);
    return big('Requantized', nf(z)) + 'Attached · ' + nf(x) + '<p>Absolute shift · ' + nf(Math.abs(z - x)) + '</p>' + (z === 0 && x ? 'This update rounds away.' : 'Compare the stored sum with the attached result.');
  }], ['Serving', 'Shared or separate weights?', 'Compare complete models with one compatible base and a separate adapter for each store. Raw file sizes only.', () => range('stores', 'Stores', 1, 50, 10) + range('mb', 'MB per adapter', 5, 100, 20, 5), () => {
    const n = num('stores'),
      g = 14 + n * num('mb') / 1000;
    return big('Shared', nf(g) + ' GB') + 'Full copies · ' + nf(14 * n) + ' GB<p>Difference · ' + nf(n * 14 - g) + ' GB</p>Keep the right adapter pinned to each request.';
  }], ['Diagnosis', 'What failed first?', 'Review the evidence in order, starting with the label mask. Turn off a check to locate the first missing condition.', () => check('target', 'Supervised tokens survive', true) + check('grad', 'Useful gradient on B', true) + check('change', 'Adapter actually changes', true) + check('quality', 'Validation improves') + check('prod', 'Serving matches validation'), () => {
    const d = !on('target') ? 'Inspect truncation, the template and label mask.' : !on('grad') ? 'Check frozen factors, the computation path and initialization.' : !on('change') ? 'Check optimizer membership and learning rate.' : !on('quality') ? 'Inspect mislabeled examples, overfitting and data shift.' : !on('prod') ? 'Compare input IDs, base revision, adapter and precision.' : 'Run the final regression suite before release.';
    return big('Next check', '') + d;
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
    if (n === 0) {
      const jump = i => {
        $('step').value = i;
        render();
      };
      $('rew').onclick = () => {
        for (const el of $('activity').querySelectorAll('input')) {
          el.value = el.defaultValue;
          el.checked = el.defaultChecked;
        }
        render();
      };
      $('plus').onclick = () => jump(num('step') + 1);
      $('end').onclick = () => jump(40);
    }
  }
  return {
    names: labs.map(l => l[0]),
    select
  };
}
const course = {
  ...{
    "title": "LoRA and QLoRA",
    "module": "genai/04-training-fine-tuning-and-alignment/12-lora-low-rank-adaptation",
    "video": null,
    "paper": "2106.09685",
    "chapters": [[0, "The ticket that keeps coming back"], [120, "Should we fine-tune at all?"], [245, "From words to a training signal"], [374, "Read a weight matrix like a recipe"], [495, "What full fine-tuning would change"], [617, "Discover rank without a textbook"], [741, "Read the LoRA diagram"], [858, "Shapes you can check by eye"], [974, "Follow one ticket through the adapter"], [1098, "Count what you actually train"], [1229, "Why one matrix starts at zero"], [1360, "One training step by hand"], [1492, "Train a small adapter in Python"], [1621, "How the training loop learns"], [1750, "Read a learning curve honestly"], [1881, "Build a dataset worth learning from"], [2020, "Which tokens should receive loss?"], [2148, "Where should the adapters go?"], [2282, "What QLoRA actually quantizes"], [2406, "Quantize four weights by hand"], [2537, "The intuition behind NormalFloat 4"], [2670, "Double quantization without the jargon"], [2800, "A forward pass with quantized weights"], [2933, "Why memory spikes still happen"], [3072, "Plan a real QLoRA run"], [3206, "Configure the trainable adapter"], [3336, "The first real-model smoke test"], [3469, "Batch size, sequence length and training cost"], [3612, "Evaluate the behavior you care about"], [3749, "Debug a disappointing fine-tune"], [3893, "Save the adapter and prove it reloads"], [4028, "Merge the adapter by hand"], [4150, "When merging changes the answer"], [4286, "Serve several adapters safely"], [4425, "RAG, LoRA or full fine-tuning?"], [4569, "Your final adapter challenge"]],
    "jumps": [12, 2, 3, 5, 9, 11, 16, 20, 21, 23, 27, 27, 28, 31, 33, 29],
    "slug": "lora",
    "next": ["neural-networks/00-perceptrons-mlps-and-backpropagation/09-capstone-mlp-from-scratch-in-numpy", "Neural Networks From Scratch"]
  },
  create
};
export default function Workshop(props) {
  return createElement(SeriesWorkshop, {
    ...props,
    course
  });
}
