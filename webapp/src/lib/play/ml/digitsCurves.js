// The maths behind the "digits-curves-lab" piece (lesson neural-networks/00/09): picking a precomputed run and describing it in numbers.
// The runs themselves come from scripts/dev/nn00-09-digits-curves.py (digitsCurvesData.js); nothing here trains anything.

/** The key of a run in the data: the learning rate and the number of hidden units. */
export function runKey(lr, hidden) {
  return `${lr}|${hidden}`;
}

/** The run for one pair of settings, or null when the data does not have it. */
export function getRun(data, lr, hidden) {
  return data.runs[runKey(lr, hidden)] ?? null;
}

/** The number of parameters of a 64-hidden-10 network with a bias in each layer. */
export function parameterCount(hidden, inputs = 64, classes = 10) {
  return inputs * hidden + hidden + hidden * classes + classes;
}

/** The values of a run after `epoch` epochs (0 is the start, before any training). */
export function atEpoch(run, epoch) {
  const last = run.trainLoss.length - 1;
  const e = Math.max(0, Math.min(last, Math.round(epoch)));
  return { epoch: e, trainLoss: run.trainLoss[e], testLoss: run.testLoss[e], trainAcc: run.trainAcc[e], testAcc: run.testAcc[e] };
}

/** Numbers that describe a whole run: where it ended, its best moment on the test set, and how fast the training loss was still falling at the end. */
export function summarize(run) {
  const last = run.trainLoss.length - 1;
  const minTestLoss = Math.min(...run.testLoss);
  const bestAcc = Math.max(...run.testAcc);
  const tail = Math.min(5, last);
  const finalTrain = run.trainLoss[last];
  return {
    epochs: last,
    startLoss: run.trainLoss[0],
    finalTrainLoss: finalTrain,
    finalTestLoss: run.testLoss[last],
    finalTrainAcc: run.trainAcc[last],
    finalTestAcc: run.testAcc[last],
    minTestLoss,
    minTestLossEpoch: run.testLoss.indexOf(minTestLoss),
    bestTestAcc: bestAcc,
    bestTestAccEpoch: run.testAcc.indexOf(bestAcc),
    // the fraction of the final training loss that was shaved off over the last few epochs; negative when the loss rose
    recentDrop: (run.trainLoss[last - tail] - finalTrain) / Math.max(finalTrain, 1e-9)
  };
}

/**
 * What the numbers of a run say, as one of: 'chance' (it learned nothing), 'unstable' (it was much better earlier), 'unfinished' (still falling and far from done),
 * 'flat' (stopped improving at a low accuracy), 'overfit' (the training set is learned better than the test set), 'good'.
 */
export function diagnose(run) {
  const s = summarize(run);
  if (s.finalTestAcc < 0.2) return 'chance';
  if (s.finalTestLoss > 1.5 * s.minTestLoss && s.finalTestLoss - s.minTestLoss > 0.3) return 'unstable';
  if (s.finalTrainLoss > 0.5 && s.recentDrop > 0.015) return 'unfinished';
  if (s.finalTrainAcc < 0.9) return 'flat';
  if (s.finalTrainAcc - s.finalTestAcc >= 0.02 && s.finalTestLoss - s.finalTrainLoss >= 0.04) return 'overfit';
  return 'good';
}

/** The points of a line as SVG path text: x spreads the epochs over `width`, y maps [0, top] onto `height` (0 at the bottom). */
export function linePath(values, upTo, width, height, top) {
  const n = values.length - 1;
  const parts = [];
  for (let i = 0; i <= Math.min(upTo, n); i += 1) {
    const x = (i / n) * width;
    const y = height - (Math.min(values[i], top) / top) * height;
    parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return parts.join(' ');
}

/** The grid of final test accuracies, rows by hidden size and columns by learning rate. */
export function finalAccuracyGrid(data) {
  return data.hiddenSizes.map((hidden) => data.learningRates.map((lr) => {
    const run = getRun(data, lr, hidden);
    return { lr, hidden, acc: run.testAcc[run.testAcc.length - 1] };
  }));
}
