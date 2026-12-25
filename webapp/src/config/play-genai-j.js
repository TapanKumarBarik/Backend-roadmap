// The words of the three GenAI pieces of set J (lib/play/widgets/genai{PowerLawFit,BudgetSplit,SftMask}.js, group "genaij"): the power-law fit of lesson 03 of track 04 (scaling
// laws), the compute-budget split of lesson 04 (Chinchilla) and the label mask and loss denominators of lesson 05 (supervised fine-tuning). Loaded with the piece, never from the
// first-page bundle.
const sign = (x) => (x < 0 ? '−' : '+');
const fx = (x, k) => x.toFixed(k);
const signed = (x, k) => `${sign(x)}${fx(Math.abs(x), k)}`;
const big = (n) => Math.round(n).toLocaleString('en-US');
const billions = (n) => `${n / 1e9 >= 100 ? Math.round(n / 1e9).toLocaleString('en-US') : fx(n / 1e9, 1)}B`;
const tokens = (d) => (d >= 1e12 ? `${fx(d / 1e12, 2)}T` : `${fx(d / 1e9, d / 1e9 >= 100 ? 0 : 1)}B`);

export const PLAY_GENAI_J = {
  powerlaw: {
    label: 'Fit a power law to the smallest runs, then predict the rest',
    toy: 'Two data sets from the lesson. The six real runs are the table of Section 5: 2-layer character models of six widths, 600 steps each, held-out loss on Python documentation text. The constructed set is Program 2: a law with a loss floor of 1.7 and an exponent of 0.34, plus noise, so what happens beyond the data is known. Real scaling studies use far larger runs; this shows how fragile a fit is, not what a scaling law is.',
    data: 'Data',
    datasets: { real: 'Six real runs', constructed: 'Constructed, with a floor' },
    which: 'Which seed',
    seeds: { seed0: 'Seed 0', seed1: 'Seed 1', mean: 'Mean of both' },
    noise: 'Noise on each loss (standard deviation)',
    runs: 'Runs the fit may use, smallest first',
    chartLabel: 'Loss against model size on log axes',
    xAxis: 'parameters (log scale)',
    yAxis: 'loss',
    legend: { fitted: 'run used by the fit', held: 'run the fit did not see', truth: 'the law that made the data', plain: 'plain power law', floor: 'power law with a floor' },
    factsTitle: 'The two fits',
    factsHead: ['Fit', 'Floor', 'Multiplier a', 'Exponent'],
    fitNames: { plain: 'Plain: a × N^−b', floor: 'With a floor: e + a × N^−b' },
    predTitle: 'What each fit predicts',
    predHead: { real: ['Parameters', 'Measured', 'Plain', 'Error', 'With floor', 'Error', 'Used'], constructed: ['Parameters', 'Truth', 'Plain', 'Error', 'With floor', 'Error'] },
    used: { yes: 'fitted', no: 'held out' },
    line: (k, n, plainB, floorE, floorB) => `${k >= n ? `Fitted on all ${n} runs.` : `Fitted on the ${k} smallest of ${n} runs.`} The plain fit has exponent ${fx(plainB, 3)}; with a floor it has exponent ${fx(floorB, 3)} and a floor of ${fx(floorE, 2)}.`,
    heldLine: (n, actual, plain, plainErr, floor, floorErr) => ` The largest run, ${big(n)} parameters, measured ${fx(actual, 3)}: plain predicts ${fx(plain, 3)} (${signed(plainErr, 3)}), with a floor ${fx(floor, 3)} (${signed(floorErr, 3)}).`,
    farLine: (n, actual, plain, plainErr, floor, floorErr) => ` At ${n.toExponential(0).replace('e+', 'e')} parameters the truth is ${fx(actual, 3)}: plain predicts ${fx(plain, 3)} (${signed(plainErr, 3)}), with a floor ${fx(floor, 3)} (${signed(floorErr, 3)}).`,
    allLine: ' All the runs are fitted, so nothing is held out: the printed exponent is the lesson\'s.',
    localTitle: 'Local exponent between neighbouring sizes (mean of both seeds)',
    localLine: (rows) => rows.map((r) => `${big(r.from)} to ${big(r.to)}: ${fx(r.exponent, 3)}`).join('; '),
    localNote: 'A straight line in log-log would have the same exponent everywhere. These do not, so the exponent of a fit is an average of a changing slope.',
    limit: 'Not a law of nature: the exponent depends on which runs you give the fit, and a prediction multiplies the error in it. Kaplan et al. fitted 0.076 on models of 768 to 1.5 billion parameters; these models are about 3,000 times smaller, with other data and another tokenizer.'
  },
  budget: {
    label: 'Split a training budget between parameters and tokens',
    toy: 'The lesson\'s arithmetic, not a training run. Training costs about 6 N D FLOPs, so a budget C and a model size N fix the tokens D = C / (6 N). The loss is the fitted formula of Hoffmann et al. (L = 1.69 + 406.4 / N^0.34 + 410.7 / D^0.28), which they fitted on models up to 16 billion parameters and 500 billion tokens; far outside that range it is an extrapolation. Real teams fit their own curve on their own data.',
    budget: 'Training budget, FLOPs (log scale)',
    size: 'Model size N, parameters (log scale)',
    sizeBox: 'Or type N in billions',
    presets: 'Budget presets',
    presetNames: { lesson: 'The worked example, 1e22', head: 'The paper\'s head-to-head, 1e21', gpt3: 'GPT-3, 3.14e23', gopher: 'Gopher, 5.76e23', llama3: 'Llama 3 405B, 3.8e25' },
    rulesTitle: 'What each rule picks for this budget',
    rulesHead: ['Rule', 'N', 'Tokens D', 'D / N', 'Predicted loss', ''],
    ruleNames: { kaplan: 'Kaplan, Table 6', table3: 'Chinchilla, Table 3', parametric: 'Fitted-loss minimum', twenty: 'D = 20 N' },
    useRule: (name) => `Use the size from ${name}`,
    useWord: 'Use this size',
    ruleMarks: { kaplan: 'K', table3: 'T', parametric: 'P', twenty: '20' },
    chartLabel: 'Predicted loss against model size at this budget',
    xAxis: 'model size N (log scale)',
    yAxis: 'predicted loss',
    legend: { curve: 'predicted loss at this budget', chosen: 'your model size', best: 'lowest point of the fitted formula', marks: 'letters on the axis: where each rule puts N (K, T, P, 20 as in the table)' },
    factsTitle: 'Your split',
    facts: { tokens: 'Tokens D', ratio: 'Tokens per parameter', loss: 'Predicted loss', serve: 'FLOPs to serve 1e12 tokens', over: 'Above the lowest point' },
    factTokens: (d) => tokens(d),
    factSize: (n) => billions(n),
    factOver: (diff) => `${fx(diff, 3)} in loss`,
    lead: (c, n, d, ratio, loss, over) => `With ${c.toExponential(2).replace('e+', 'e')} FLOPs, a ${billions(n)}-parameter model gets ${tokens(d)} tokens (${ratio >= 100 ? big(ratio) : fx(ratio, 1)} per parameter) and a predicted loss of ${fx(loss, 3)}, ${over < 0.0005 ? 'the lowest point of this formula' : `${fx(over, 3)} above the lowest point`}.`,
    flat: 'Near the bottom the curve is flat: a few thousandths of loss separate sizes that differ by a factor of two, while the cost of serving the model differs by the same factor of two.',
    outside: 'Beyond about 16 billion parameters or 500 billion tokens this formula is outside the data it was fitted on.',
    limit: 'The four rules disagree most for large budgets: Kaplan\'s Table 6 asks for a model several times larger and far fewer tokens, which is why the Chinchilla paper changed the advice.'
  },
  mask: {
    label: 'Which tokens of an SFT example carry the loss',
    toy: 'The lesson\'s toy: a word-level "tokenizer" that gives each new word the next id, so the labels fit on a page. A real tokenizer cuts words into pieces and a real chat template adds a system prompt and role markers, so the answer is a smaller share of the tokens (19% in the lesson\'s Qwen chat, 64% in its 200 dolly pairs). The mechanism is the same.',
    exampleLabel: (i) => `Example ${i + 1}`,
    instruction: 'Instruction',
    response: 'Response',
    eos: 'End the answer with the end token',
    maskPrompt: 'Set the prompt\'s labels to -100',
    maskNote: 'Switch this off to see the mistake: the model is then also trained to predict the question.',
    gridTitle: 'The padded batch',
    gridLabel: 'Input ids and labels of each example',
    idsRow: 'input_ids',
    labelsRow: 'labels',
    cellLabel: (token, id, label) => `${token}: id ${id}, ${label === -100 ? 'label -100, no loss' : `label ${label}, scored`}`,
    legend: { scored: 'a label: this position is scored', ignored: '-100: no loss (prompt or padding)' },
    count: (scored, real, pct) => `${scored} of ${real} real tokens carry a label (${pct}%).`,
    perExample: (i, prompt, answer, pad) => `Example ${i + 1}: prompt ${prompt} tokens, answer ${answer} tokens${pad ? `, ${pad} padding positions` : ''}.`,
    noEos: 'Without the end token the answer has no label that says "stop here": the model learns the words and never learns to stop.',
    padNote: 'The padding id is 0, which is also the id of "Instruction:". The mask, not the id, says what counts.',
    empty: 'Type an instruction and a response in each example.',
    microTitle: 'Averaging the loss over micro-batches',
    microToy: 'The per-token losses are constructed, as in the lesson: a short answer the model finds hard and a long one it finds easy.',
    microTokens: (i) => `Micro-batch ${'AB'[i]}: tokens`,
    microLoss: (i) => `Micro-batch ${'AB'[i]}: loss per token`,
    rows: { mean: 'Mean over all tokens (one big batch)', naive: 'Mean of the micro-batch means (naive accumulation)', sum: 'Sum over all tokens (no denominator)' },
    weightLine: (a, b, ratio) => `Weight each token gets under naive accumulation: micro-batch A ${fx(a, 3)}, micro-batch B ${fx(b, 3)} (ratio ${Number(ratio.toFixed(1))} to 1).`,
    weightSame: 'The micro-batches have the same size, so every token weighs the same and the naive average equals the mean.',
    fix: 'Tulu 3 describes the effect of gradient accumulation on sample weighting and uses a sum loss, which weights every token equally, with an adjusted learning rate.'
  }
};
