// The words of the pieces about matrices (lectures 13 and 14). Kept apart from the other groups so that the first piece a reader opens loads only the words of its own group.

/** "3 rows by 1 column": the size of a block of the grid, in words. */
const size = (rows, cols) => `${rows} ${rows === 1 ? 'row' : 'rows'} by ${cols} ${cols === 1 ? 'column' : 'columns'}`;

export const PLAY_MATRIX = {
  // lecture 13: spiral order with four shrinking walls
  spiral: {
    presets: [
      { label: '3 × 4', matrix: [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]] },
      { label: 'Taller than wide', matrix: [[1, 2], [3, 4], [5, 6]] },
      { label: 'A single row', matrix: [[1, 2, 3]] }
    ],
    choose: 'The matrix',
    unit: 'Cell',
    grid: 'The matrix M',
    read: 'Read so far',
    none: 'nothing yet',
    start: 'Four walls (top, bottom, left, right) mark the ring that is still to read. Walk the ring clockwise, and every time a side is finished its wall moves in.',
    sides: { top: 'along the top row, to the right', right: 'down the right column', bottom: 'back along the bottom row, to the left', left: 'up the left column' },
    step: (st) => `M[${st.i}][${st.j}] = ${st.value}, read ${st.side === 'top' ? 'along the top row, to the right' : st.side === 'right' ? 'down the right column' : st.side === 'bottom' ? 'back along the bottom row, to the left' : 'up the left column'}. The walls: top ${st.walls.top}, bottom ${st.walls.bottom}, left ${st.walls.left}, right ${st.walls.right}.`,
    done: (n, m, order) => ` Every one of the ${n * m} cells was read once: [${order.join(', ')}].${n === 1 ? ' The guard top <= bottom is what stops the walk from reading the single row again, backwards, along the bottom.' : ''}`
  },

  // lecture 13: rotating by 90 degrees, a transpose and a reversal
  rotate: {
    matrix: [[1, 2, 3], [4, 5, 6], [7, 8, 9]],
    turns: [{ label: 'Clockwise', clockwise: true }, { label: 'Anticlockwise', clockwise: false }],
    choose: 'Turn',
    unit: 'Move',
    pick: 'Click a cell to follow it through the turn.',
    titles: (clockwise) => ['The matrix M', 'Transpose: (i, j) goes to (j, i)', clockwise ? 'Reverse each row: (j, i) goes to (j, n − 1 − i)' : 'Reverse the order of the rows: (j, i) goes to (n − 1 − j, i)'],
    start: (value, at) => `The matrix M, with ${value} at (${at[0]}, ${at[1]}). Two simple moves make a quarter turn.`,
    transpose: (value, at, to) => `Transpose: ${value} goes from (${at[0]}, ${at[1]}) to (${to[0]}, ${to[1]}). Rows become columns.`,
    turn: (clockwise, value, at, to) => `${clockwise ? 'Reverse each row' : 'Reverse the order of the rows'}: ${value} ends at (${to[0]}, ${to[1]}). So a quarter turn ${clockwise ? 'clockwise sends (i, j) to (j, n − 1 − i)' : 'anticlockwise sends (i, j) to (n − 1 − j, i)'}: (${at[0]}, ${at[1]}) → (${to[0]}, ${to[1]}) here, with n = 3.`
  },

  // lecture 13: the lines through a grid, and the number each one keeps
  lines: {
    matrix: [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]],
    grid: 'The matrix M, 3 × 4',
    choose: 'A line through the picked cell',
    kinds: [
      { kind: 'row', label: 'Row', keeps: 'i', plural: 'rows' },
      { kind: 'column', label: 'Column', keeps: 'j', plural: 'columns' },
      { kind: 'diagonal', label: 'Diagonal ↘', keeps: 'i − j', plural: 'diagonals' },
      { kind: 'anti-diagonal', label: 'Anti-diagonal ↙', keeps: 'i + j', plural: 'anti-diagonals' }
    ],
    pick: 'Click a cell, then choose which line through it to show.',
    line: (i, j, value, spec, key, values, count, n, m) => `M[${i}][${j}] = ${value}. Every cell on its ${spec.kind} has the same ${spec.keeps}, which is ${key}: ${values.length} cell${values.length === 1 ? '' : 's'}, ${values.join(', ')}. A ${n} × ${m} matrix has ${count} ${spec.plural}${spec.kind === 'diagonal' || spec.kind === 'anti-diagonal' ? ` (n + m − 1)` : ''}.`
  },
  // lecture 14: searching a matrix sorted along its rows and its columns
  staircase: {
    matrix: [[120, 180, 260, 340], [150, 230, 310, 420], [210, 300, 390, 480], [260, 360, 470, 590]],
    targets: [390, 360, 250],
    choose: 'The price to find',
    unit: 'Look',
    grid: 'Shipping prices: a row for each weight band, a column for each distance band',
    start: (target) => `Find ${target}. Every row is sorted left to right and every column top to bottom. Start at the top-right corner: each look rules out a whole column or a whole row.`,
    left: (st, target) => `(${st.i}, ${st.j}) = ${st.value} is bigger than ${target}, so everything below it in column ${st.j} is bigger too: step left.`,
    down: (st, target) => `(${st.i}, ${st.j}) = ${st.value} is smaller than ${target}, so everything to its left in row ${st.i} is smaller too: step down.`,
    found: (st, cells) => `(${st.i}, ${st.j}) = ${st.value}: found, after ${st.looks} looks of the ${cells} cells.`,
    missing: (looks, cells) => ` The walk has left the grid after ${looks} looks of the ${cells} cells, so the price is not there.`
  },

  // lecture 14: rotating in place, ring by ring
  ring: {
    matrix: [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]],
    unit: 'Cycle',
    grid: 'The matrix M, turned in place',
    start: 'Turn the matrix clockwise without a second matrix, one ring at a time. Each move is a cycle of four cells: left to top, top to right, right to bottom, bottom to left. The outer ring has three cycles, the inner ring one.',
    step: (c) => `Ring ${c.layer}, k = ${c.k}: ${c.before.top} (top) goes to the right side, ${c.before.right} (right) to the bottom, ${c.before.bottom} (bottom) to the left and ${c.before.left} (left) to the top. Four cells in one move.`,
    done: ' Every cell has moved exactly once, and the matrix is the one that transpose and reverse each row gives.'
  },

  // lecture 14: rain water from a maximum carried in from each end
  rain: {
    heights: [3, 0, 2, 0, 4, 1, 0, 2, 3, 1],
    unit: 'Bar',
    grid: 'Bars (solid) and the water above them (shaded)',
    left: 'tallest on the left',
    right: 'tallest on the right',
    water: 'water above this bar',
    total: 'water in all so far',
    start: 'Bars of width 1 stand side by side. The water above a bar is held in by the tallest bar on its left and the tallest on its right, so it rises to the shorter of the two.',
    step: (i, height, left, right, water, total) => `Bar ${i}, height ${height}: the tallest on its left is ${left}, on its right ${right}. Water above it: min(${left}, ${right}) − ${height} = ${water}. ${total} in all so far.`,
    done: (total) => ` ${total} units in all, from one pass that carries a maximum from the left and one that carries it from the right.`
  },
  rectSums: {
    matrix: [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]],
    choose: 'The rectangle',
    presets: [
      { label: 'Middle 2 × 2', rect: [1, 1, 2, 2] },
      { label: 'Bottom-left corner', rect: [2, 0, 3, 1] },
      { label: 'Two columns', rect: [0, 1, 3, 2] }
    ],
    grid: 'The grid: the rectangle is solid, the block being added or taken away is shaded',
    unit: 'Block',
    block: 'sum of this block',
    running: 'running total',
    start: (rect) => `The rectangle is rows ${rect[0]} to ${rect[2]} and columns ${rect[1]} to ${rect[3]} (counted from 0). Its sum is built from four blocks that all start at the top-left corner, and each block is one lookup in the 2D prefix sums.`,
    whole: (s) => `Add the whole block from the top-left corner down to the rectangle's bottom-right corner: ${size(s.rows, s.cols)}. It sums to ${s.value}. This holds the rectangle, and too much besides.`,
    above: (s) => (s.rows === 0 ? 'Take away the block above the rectangle: there is none, because the rectangle starts at the top row. Nothing to take away.' : `Take away the block above the rectangle: ${size(s.rows, s.cols)}, summing to ${s.value}.`),
    left: (s) => (s.cols === 0 ? 'Take away the block to the left of the rectangle: there is none, because the rectangle starts at the first column. Nothing to take away.' : `Take away the block to the left of the rectangle: ${size(s.rows, s.cols)}, summing to ${s.value}.`),
    corner: (s, sum) => (s.rows === 0 || s.cols === 0 ? `The two blocks taken away share no corner here, so there is nothing to put back. The sum of the rectangle is ${sum}.` : `The corner above and to the left of the rectangle was taken away twice, once with each block: put it back, ${size(s.rows, s.cols)}, summing to ${s.value}. The sum of the rectangle is ${sum}.`)
  }
};
