// How an ndarray is walked: a 2D array is a buffer of bytes plus a shape and strides, and every operation is either a new header on the same bytes (a view)
// or a new buffer (a copy). Pure functions for the strides lab: which bytes an operation reads, in what order, and how many 64-byte cache-line fetches that takes when the processor holds one line at a time.

export const LINE = 64; // bytes in a cache line
export const SHAPES = { small: [3, 4], medium: [8, 8], large: [16, 16] };
export const ITEMSIZES = [2, 4, 8];
export const OPS = ['whole', 'transpose', 'row', 'column', 'everyOther', 'fancy', 'ravelT'];

/** The base array: `rows` by `cols` numbers of `itemsize` bytes, laid out row by row (C) or column by column (F). */
export function baseLayout(rows, cols, itemsize, order) {
  const strides = order === 'F' ? [itemsize, rows * itemsize] : [cols * itemsize, itemsize];
  return { rows, cols, itemsize, order, shape: [rows, cols], strides };
}

/** NumPy's C-contiguous flag: walking the last axis moves one item, the one before it one whole row, and so on (axes of length 1 do not count). */
export function isCContiguous(shape, strides, itemsize) {
  let expect = itemsize;
  for (let k = shape.length - 1; k >= 0; k--) {
    if (shape[k] !== 1 && strides[k] !== expect) return false;
    expect *= shape[k];
  }
  return true;
}

/** The same test for Fortran order: the first axis is the one that moves one item. */
export function isFContiguous(shape, strides, itemsize) {
  let expect = itemsize;
  for (let k = 0; k < shape.length; k++) {
    if (shape[k] !== 1 && strides[k] !== expect) return false;
    expect *= shape[k];
  }
  return true;
}

const byteOf = (base, i, j) => i * base.strides[0] + j * base.strides[1];

/**
 * What `op` does to `base`. `elements` are the cells of the base array it reads, in the order the result is read (C order of the result), each with its byte
 * offset in the buffer. `copy` says whether the result needs a new buffer; `shape` and `strides` are the result's own header.
 */
export function apply(base, op, pick = { row: 1, col: 1 }) {
  const { rows, cols, itemsize } = base;
  const cell = (i, j) => ({ i, j, byte: byteOf(base, i, j) });
  const elements = [];
  let shape;
  let strides;
  let copy = false;
  switch (op) {
    case 'whole':
      shape = [rows, cols];
      strides = [...base.strides];
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) elements.push(cell(i, j));
      break;
    case 'transpose':
      shape = [cols, rows];
      strides = [base.strides[1], base.strides[0]];
      for (let j = 0; j < cols; j++) for (let i = 0; i < rows; i++) elements.push(cell(i, j));
      break;
    case 'row': {
      const r = Math.min(pick.row, rows - 1);
      shape = [cols];
      strides = [base.strides[1]];
      for (let j = 0; j < cols; j++) elements.push(cell(r, j));
      break;
    }
    case 'column': {
      const c = Math.min(pick.col, cols - 1);
      shape = [rows];
      strides = [base.strides[0]];
      for (let i = 0; i < rows; i++) elements.push(cell(i, c));
      break;
    }
    case 'everyOther': {
      const kept = Math.ceil(cols / 2);
      shape = [rows, kept];
      strides = [base.strides[0], base.strides[1] * 2];
      for (let i = 0; i < rows; i++) for (let j = 0; j < kept; j++) elements.push(cell(i, 2 * j));
      break;
    }
    case 'fancy': {
      // base[[0, 2]]: integer-array indexing always makes a copy
      const chosen = [0, Math.min(2, rows - 1)];
      copy = true;
      shape = [chosen.length, cols];
      strides = [cols * itemsize, itemsize];
      for (const i of chosen) for (let j = 0; j < cols; j++) elements.push(cell(i, j));
      break;
    }
    case 'ravelT':
      // base.T.ravel(): the transpose is not C-contiguous in a C-ordered base, so ravel has to copy; in an F-ordered base it is C-contiguous and is a view
      shape = [rows * cols];
      copy = !isCContiguous([cols, rows], [base.strides[1], base.strides[0]], itemsize);
      strides = [itemsize];
      for (let j = 0; j < cols; j++) for (let i = 0; i < rows; i++) elements.push(cell(i, j));
      break;
    default:
      throw new Error(`unknown operation ${op}`);
  }
  // a processor holds the line it just read: a fetch happens whenever the next number is in a different line from the last one
  let fetches = 0;
  let held = -1;
  for (const e of elements) {
    const line = Math.floor(e.byte / LINE);
    if (line !== held) { fetches += 1; held = line; }
  }
  const bytesRead = elements.length * itemsize;
  const resultStrides = copy ? defaultStrides(shape, itemsize) : strides;
  return {
    op,
    shape,
    strides: resultStrides,
    copy,
    cContiguous: isCContiguous(shape, resultStrides, itemsize),
    fContiguous: isFContiguous(shape, resultStrides, itemsize),
    elements,
    fetches,
    bytesRead,
    useful: fetches ? bytesRead / (fetches * LINE) : 0
  };
}

/** C-order strides of a fresh array of this shape. */
export function defaultStrides(shape, itemsize) {
  const out = new Array(shape.length);
  let acc = itemsize;
  for (let k = shape.length - 1; k >= 0; k--) {
    out[k] = acc;
    acc *= shape[k];
  }
  return out;
}
