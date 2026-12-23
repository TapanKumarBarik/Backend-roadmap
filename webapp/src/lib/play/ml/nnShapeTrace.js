// The shape arithmetic of a forward pass through a stack of dense layers, with the four shape bugs of the lesson injectable.
// Pure functions, no DOM: the shape-tracer lab draws what they return, and nnShapeTrace.test.js checks them against numbers printed by NumPy and PyTorch.

export const PRESETS = {
  digits: [64, 32, 16, 10],
  wide: [784, 512, 256, 10],
  equal: [64, 64, 64, 10]
};
export const BUGS = ['none', 'weights-out-in', 'bias-per-sample', 'no-flatten', 'batch-transposed'];
export const BATCHES = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512];

/** The width of one row of pixels when the image is not flattened: 8 for 8 x 8 = 64, 28 for 28 x 28 = 784. A width that is not a square gets the nearest integer root. */
export function rowWidth(d0) {
  const r = Math.round(Math.sqrt(d0));
  return r === d0 ? d0 + 1 : r;
}

const matmulError = (k, n) => `matmul: Input operand 1 has a mismatch in its core dimension 0, with gufunc signature (n?,k),(k,m?)->(n?,m?) (size ${k} is different from ${n})`;
const broadcastError = (z, b) => `operands could not be broadcast together with shapes (${z[0]},${z[1]}) (${b},)`;

/**
 * Walk a batch through the layers, as NumPy would: X @ W + b, layer after layer, stopping at the first error.
 * `bug` is one of BUGS. Each row says what ran, what it produced and whether it was right: 'ok', 'silent' (it ran, but the numbers are wrong), 'error' (NumPy refuses).
 */
export function trace({ batch, widths, bug = 'none' }) {
  const rows = [];
  let cur = bug === 'no-flatten' ? [batch, rowWidth(widths[0])] : bug === 'batch-transposed' ? [widths[0], batch] : [batch, widths[0]];
  let failedAt = 0;
  let silentAt = 0;
  for (let k = 1; k < widths.length; k++) {
    const din = widths[k - 1];
    const dout = widths[k];
    const w = bug === 'weights-out-in' ? [dout, din] : [din, dout];
    const biasLen = bug === 'bias-per-sample' ? batch : dout;
    const row = { layer: k, x: cur, w, bias: biasLen, z: null, status: 'ok', error: null, why: null, params: din * dout + dout, macs: 0 };
    if (cur[1] !== w[0]) {
      row.status = 'error';
      row.error = matmulError(w[0], cur[1]);
      rows.push(row);
      failedAt = k;
      break;
    }
    const z = [cur[0], w[1]];
    row.z = z;
    if (biasLen !== z[1] && biasLen !== 1) {
      row.status = 'error';
      row.error = broadcastError(z, biasLen);
      rows.push(row);
      failedAt = k;
      break;
    }
    row.macs = cur[0] * w[0] * w[1];
    // it ran: say why it is still wrong, when it is
    if (bug === 'weights-out-in' && din === dout) { row.status = 'silent'; row.why = 'weights-out-in'; }
    else if (bug === 'bias-per-sample') { row.status = 'silent'; row.why = biasLen === 1 ? 'bias-one' : 'bias-per-sample'; }
    else if (bug === 'batch-transposed' && k === 1) { row.status = 'silent'; row.why = 'batch-transposed'; }
    if (row.status === 'silent' && !silentAt) silentAt = k;
    rows.push(row);
    cur = z;
  }
  const verdict = failedAt ? 'error' : silentAt ? 'silent' : 'ok';
  return { rows, verdict, failedAt, silentAt, output: failedAt ? null : cur };
}

/** What the correct network costs for this batch, whatever bug is switched on. Memory is what autograd keeps for the backward pass of a ReLU network in float32: the input and every layer's output. */
export function totals(batch, widths) {
  let params = 0;
  let macs = 0;
  for (let k = 1; k < widths.length; k++) {
    params += widths[k - 1] * widths[k] + widths[k];
    macs += batch * widths[k - 1] * widths[k];
  }
  const kept = 4 * batch * widths.reduce((a, b) => a + b, 0);
  return { params, macs, flops: 2 * macs, kept, weightBytes: 4 * params };
}
