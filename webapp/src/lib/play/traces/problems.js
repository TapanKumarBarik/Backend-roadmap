// The algorithms behind the pieces about the problems of lectures 14 and 15, as plain functions the pieces draw and problems.test.js checks against the numbers the lectures print.

// ── lecture 14: searching a matrix sorted both ways, rotating in place ring by ring, rain water ──

/** Searching a matrix whose rows and columns are sorted, from the top-right corner: a bigger value rules out its column, a smaller one its row. Every step is one look. */
export function staircaseRun(M, target) {
  const steps = [];
  let i = 0;
  let j = M[0].length - 1;
  while (i < M.length && j >= 0) {
    const value = M[i][j];
    const action = value === target ? 'found' : value > target ? 'left' : 'down';
    steps.push({ i, j, value, action, looks: steps.length + 1 });
    if (action === 'found') return { steps, found: [i, j] };
    if (action === 'left') j -= 1;
    else i += 1;
  }
  return { steps, found: null };
}

/** Rotating a square matrix clockwise in place, ring by ring, four cells at a time: left → top → right → bottom → left. `steps[0]` is the matrix before any move. */
export function ringRotateRun(M) {
  const a = M.map((row) => [...row]);
  const n = a.length;
  const steps = [{ matrix: a.map((row) => [...row]), cycle: null }];
  for (let layer = 0; layer < Math.floor(n / 2); layer++) {
    const first = layer;
    const last = n - 1 - layer;
    for (let k = 0; k < last - first; k++) {
      const cells = { top: [first, first + k], right: [first + k, last], bottom: [last, last - k], left: [last - k, first] };
      const before = Object.fromEntries(Object.entries(cells).map(([name, [i, j]]) => [name, a[i][j]]));
      const top = a[first][first + k];
      a[first][first + k] = a[last - k][first];
      a[last - k][first] = a[last][last - k];
      a[last][last - k] = a[first + k][last];
      a[first + k][last] = top;
      steps.push({ matrix: a.map((row) => [...row]), cycle: { layer, k, cells, before } });
    }
  }
  return { steps, result: a };
}

/** The water above each bar: the shorter of the tallest bar on its left and on its right, less its own height. */
export function rainWater(heights) {
  const n = heights.length;
  const left = new Array(n).fill(0);
  const right = new Array(n).fill(0);
  left[0] = heights[0];
  for (let i = 1; i < n; i++) left[i] = Math.max(left[i - 1], heights[i]);
  right[n - 1] = heights[n - 1];
  for (let i = n - 2; i >= 0; i--) right[i] = Math.max(right[i + 1], heights[i]);
  const water = heights.map((height, i) => Math.min(left[i], right[i]) - height);
  return { left, right, water, total: water.reduce((x, y) => x + y, 0) };
}

// ── lecture 15: Euclid's algorithm, spreadsheet columns, two rectangles ──

/** Euclid's algorithm one division at a time: a = q × b + r, then the pair becomes (b, r), until the remainder is 0. Also the least common multiple, dividing first. */
export function euclidRun(a0, b0) {
  const steps = [];
  let a = a0;
  let b = b0;
  while (b) {
    steps.push({ a, b, q: Math.floor(a / b), r: a % b });
    [a, b] = [b, a % b];
  }
  return { steps, gcd: a, lcm: a ? (a0 / a) * b0 : 0 };
}

/** Reading a spreadsheet column title as a number, one letter at a time: A to Z are the digits 1 to 26, there is no zero. */
export function columnNumberRun(title) {
  let n = 0;
  const steps = [...title].map((ch) => {
    const digit = ch.charCodeAt(0) - 64;
    const before = n;
    n = n * 26 + digit;
    return { ch, digit, before, after: n };
  });
  return { steps, number: n };
}

/** Writing a column number as a title, one letter at a time from the right: shift to 0..25 before dividing, because there is no zero digit. */
export function columnTitleRun(n0) {
  const steps = [];
  let n = n0;
  while (n > 0) {
    const shifted = n - 1;
    const digit = shifted % 26;
    const quotient = Math.floor(shifted / 26);
    steps.push({ n, shifted, quotient, digit, letter: String.fromCharCode(65 + digit) });
    n = quotient;
  }
  return { steps, title: steps.map((s) => s.letter).reverse().join('') };
}

/** Two rectangles with sides along the axes, each [x1, y1, x2, y2] (bottom-left and top-right corner): how far their x ranges and their y ranges overlap, and the shared area. */
export function sharedRectangle(r1, r2) {
  const w = Math.min(r1[2], r2[2]) - Math.max(r1[0], r2[0]);
  const h = Math.min(r1[3], r2[3]) - Math.max(r1[1], r2[1]);
  const area = Math.max(w, 0) * Math.max(h, 0);
  return { w, h, area, overlap: area > 0, box: area > 0 ? [Math.max(r1[0], r2[0]), Math.max(r1[1], r2[1]), Math.min(r1[2], r2[2]), Math.min(r1[3], r2[3])] : null };
}
