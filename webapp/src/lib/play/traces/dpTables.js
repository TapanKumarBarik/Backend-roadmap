// Every frame owns a copy so that rewinding never reads a future update.
function board(rows, columns) {
  const cells = rows.map(() => columns.map(() => ''));
  const steps = [];
  function write(r, c, value, note, sources = []) {
    cells[r][c] = value;
    steps.push({ r, c, note, sources, cells: cells.map((row) => [...row]) });
  }
  return { rows, columns, cells, steps, write };
}

function stairs(closed) {
  const t = board(['S'], [0, 1, 2, 3, 4, 5]);
  const a = t.cells[0];
  t.write(0, 0, 1, 'One empty path reaches the ground.');
  t.write(0, 1, 1, 'Only a single jump can reach step one.', [[0, 0]]);
  for (let j = 2; j <= 5; j++) {
    if (closed && j === 3) t.write(0, j, 0, 'Step three is closed. No route can end here.');
    else {
      const next = a[j - 2] + a[j - 1];
      t.write(0, j, next, `Step ${j} receives ${a[j - 2]} + ${a[j - 1]} = ${next} routes.`, [[0, j - 2], [0, j - 1]]);
    }
  }
  return t;
}

function paths(open) {
  const t = board([0, 1, 2], [0, 1, 2]);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (r === 0 && c === 0) t.write(r, c, 1, 'Start here with one route.');
      else if (r === 1 && c === 1 && !open) t.write(r, c, 0, 'A wall blocks this cell. Clear both incoming contributions.');
      else {
        const from = [];
        if (r) from.push([r - 1, c]);
        if (c) from.push([r, c - 1]);
        const sum = from.reduce((v, [i, j]) => v + t.cells[i][j], 0);
        t.write(r, c, sum, `At (${r}, ${c}) add the incoming counts. ${from.map(([i, j]) => t.cells[i][j]).join(' + ')} = ${sum}.`, from);
      }
    }
  }
  return t;
}

function pack(reuse) {
  const t = board(['Base', '2 kg', '3 kg'], [0, 1, 2, 3, 4, 5, 6]);
  t.cells[0].fill(0);
  t.write(0, 0, 0, 'An empty bag earns zero at every capacity. Kits weigh 2 and 3 and earn 4 and 5.');
  for (let i = 1; i <= 2; i++) {
    const w = i + 1;
    for (let c = 0; c <= 6; c++) {
      const skip = t.cells[i - 1][c];
      const row = reuse ? i : i - 1;
      if (c < w) t.write(i, c, skip, 'This kit is too heavy. Copy the cell above.', [[i - 1, c]]);
      else {
        const take = t.cells[row][c - w] + w + 2;
        t.write(i, c, Math.max(skip, take), `Capacity ${c}. Skip for ${skip} or take for ${take}. The take branch reads the ${reuse ? 'same' : 'previous'} row.`, [[i - 1, c], [row, c - w]]);
      }
    }
  }
  return t;
}

function strings(edit) {
  const a = 'cat', b = 'cut';
  const t = board(['∅', ...a], ['∅', ...b]);
  const d = t.cells;
  for (let k = 0; k <= 3; k++) d[0][k] = d[k][0] = edit ? k : 0;
  t.write(0, 0, 0, edit ? 'An empty prefix requires one edit for every unmatched letter.' : 'An empty prefix shares zero letters with any word.');
  for (let i = 1; i <= 3; i++) {
    for (let j = 1; j <= 3; j++) {
      const same = a[i - 1] === b[j - 1];
      const diag = d[i - 1][j - 1], up = d[i - 1][j], left = d[i][j - 1];
      const value = edit ? Math.min(up + 1, left + 1, diag + Number(!same)) : same ? diag + 1 : Math.max(up, left);
      const rule = same ? edit ? 'Copy the diagonal' : 'Add one to the diagonal'
        : edit ? 'Add one to the cheapest neighbor' : 'Take the larger of above and left';
      const sources = same ? [[i - 1, j - 1]] : [[i - 1, j], [i, j - 1]];
      if (edit && !same) sources.push([i - 1, j - 1]);
      t.write(i, j, value, `Compare ${a[i - 1]} and ${b[j - 1]}. ${rule} to get ${value}.`, sources);
    }
  }
  return t;
}

function trends(duplicates) {
  const values = duplicates ? [2, 2, 3, 1, 3] : [3, 1, 5, 2, 6];
  const t = board(['Input', 'Tails'], [1, 2, 3, 4, 5]);
  t.cells[0] = values;
  const tails = [];
  values.forEach((x, i) => {
    let pos = 0;
    while (pos < tails.length && tails[pos] < x) pos++;
    const replace = pos < tails.length;
    tails[pos] = x;
    t.write(1, pos, x, `Read ${x}. ${replace ? 'Replace the first tail at least this large' : 'Extend the longest chain'}. Length so far is ${tails.length}.`, [[0, i]]);
  });
  return t;
}

function chain(alternate) {
  const dims = alternate ? [10, 2, 3, 4] : [10, 30, 5, 60];
  const t = board(['A', 'B', 'C'], ['A', 'B', 'C']);
  const d = t.cells;
  for (let k = 0; k < 3; k++) d[k][k] = 0;
  t.write(0, 0, 0, `Dimensions ${dims.join(' × ')}. One matrix needs no multiplication.`);
  for (let span = 1; span < 3; span++) {
    for (let i = 0; i + span < 3; i++) {
      const j = i + span;
      let best = Infinity;
      for (let k = i; k < j; k++) {
        const cost = d[i][k] + d[k + 1][j] + dims[i] * dims[k + 1] * dims[j + 1];
        best = Math.min(best, cost);
        t.write(i, j, best, `Split after ${t.rows[k]}. Candidate ${cost}. Keep ${best} for ${t.rows[i]} through ${t.rows[j]}.`, [[i, k], [k + 1, j]]);
      }
    }
  }
  return t;
}

export const traces = [stairs, paths, pack, strings, trends, chain];
