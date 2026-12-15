// The runs behind the sorting pieces (lecture 17): the three simple sorts with every comparison and move counted, the rules that order the same list in different ways, and
// the one-pass sort of 0s, 1s and 2s. Each is the algorithm itself, run on the list the reader picks, so the pieces show what the lecture's own programs do.

/** @typedef {'selection' | 'bubble' | 'insertion'} SortKind */

/** @type {SortKind[]} */
export const SORTS = ['selection', 'bubble', 'insertion'];

/**
 * One of the three simple sorts, step by step. Every step is a copy of the list after it, the totals so far, and what it was about:
 *   kind 'start'    the list as it came
 *   kind 'compare'  two values were compared (selection: a[j] with the smallest so far; bubble and insertion: two neighbours, `pair`), and `swap` says whether they swapped
 *   kind 'place'    selection sort only: the end of a pass, with the smallest value swapped to position i (`swap`) or already there
 *   kind 'done'     the list is sorted
 * `sorted` is the range [from, to) of positions that is in its place (selection, bubble) or is the sorted part being grown (insertion). Insertion sort is written with swaps
 * of neighbours, which counts exactly what shifting counts: the same comparisons and the same number of moves.
 *
 * @param {SortKind} kind
 * @param {number[]} input
 */
export function sortRun(kind, input) {
  const a = input.slice();
  const n = a.length;
  const steps = [];
  let cmp = 0;
  let moves = 0;
  const push = (step) => steps.push({ values: a.slice(), cmp, moves, ...step });
  push({ kind: 'start', sorted: [0, 0] });

  if (kind === 'selection') {
    for (let i = 0; i < n - 1; i++) {
      let low = i;
      for (let j = i + 1; j < n; j++) {
        cmp++;
        const was = low;
        const smaller = a[j] < a[was];
        if (smaller) low = j;
        push({ kind: 'compare', i, j, low, was, x: a[j], y: a[was], swap: false, smaller, sorted: [0, i] });
      }
      const swap = low !== i;
      if (swap) {
        [a[i], a[low]] = [a[low], a[i]];
        moves++;
      }
      push({ kind: 'place', i, low, swap, sorted: [0, i + 1] });
    }
  } else if (kind === 'bubble') {
    for (let end = n - 1; end > 0; end--) {
      let swapped = false;
      for (let j = 0; j < end; j++) {
        cmp++;
        const [x, y] = [a[j], a[j + 1]];
        const swap = x > y;
        if (swap) {
          [a[j], a[j + 1]] = [y, x];
          moves++;
          swapped = true;
        }
        push({ kind: 'compare', pair: [j, j + 1], x, y, swap, end, sorted: [end + 1, n] });
      }
      if (!swapped) break; // a pass with no swap: the list is sorted
    }
  } else {
    for (let i = 1; i < n; i++) {
      for (let j = i; j > 0; j--) {
        cmp++;
        const [x, y] = [a[j - 1], a[j]];
        const swap = x > y;
        if (swap) {
          [a[j - 1], a[j]] = [y, x];
          moves++;
        }
        push({ kind: 'compare', pair: [j - 1, j], x, y, swap, i, sorted: [0, i + 1] });
        if (!swap) break;
      }
    }
  }
  push({ kind: 'done', sorted: [0, n] });
  return { steps, cmp, moves };
}

/** The pairs `i < j` with a[i] > a[j]: what bubble sort and insertion sort remove one at a time. */
export function inversionCount(a) {
  let count = 0;
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] > a[j]) count++;
  return count;
}

const text = (a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);

/** The rules the comparator piece offers, each a comparator in the form `sort` takes. */
export const COMPARATORS = {
  // what JavaScript's sort() does when it is given no comparator: compare the values as text
  text,
  textDown: (a, b) => text(b, a),
  ascending: (a, b) => a - b,
  descending: (a, b) => b - a,
  // fewer digits first, then by value: two keys, the second used only when the first says equal
  digits: (a, b) => String(a).length - String(b).length || a - b,
  // a before b when the text a+b beats the text b+a (the largest number, lecture 17)
  largest: (a, b) => text(`${b}${a}`, `${a}${b}`)
};

export const RULES = Object.keys(COMPARATORS);

/** The list in the order a rule gives, and the number you get by writing the numbers one after another in that order (all zeros: "0"). */
export function ruleResult(rule, list) {
  const order = list.slice().sort(COMPARATORS[rule]);
  return { order, joined: order.join('').replace(/^0+/, '') || '0' };
}

/** The whole numbers in what the reader typed, at most `max` of them with at most `digits` digits each (the rest of a longer number is dropped); null when there are fewer than two. */
export function parseNumbers(textValue, max = 8, digits = 6) {
  const found = String(textValue).match(/\d+/g) || [];
  const numbers = found.slice(0, max).map((run) => Number(run.slice(0, digits)));
  return numbers.length >= 2 ? numbers : null;
}

/**
 * Sorting a list of 0s, 1s and 2s in one pass (the Dutch national flag): everything before `lo` is a 0, from `lo` to `mid - 1` a 1, from `mid` to `hi` is unseen, and
 * everything after `hi` is a 2. Step 0 is the list as it came; each later step handled the value at the old `mid` (`from`) and may have swapped it with `to`.
 *
 * @param {number[]} input
 */
export function flagRun(input) {
  const a = input.slice();
  let lo = 0;
  let mid = 0;
  let hi = a.length - 1;
  let swaps = 0;
  const steps = [{ values: a.slice(), lo, mid, hi, swaps, action: 'start' }];
  while (mid <= hi) {
    const from = mid;
    const seen = a[mid];
    let to = null;
    if (seen === 0) {
      to = lo;
      [a[lo], a[mid]] = [a[mid], a[lo]];
      lo++;
      mid++;
      swaps++;
    } else if (seen === 1) {
      mid++;
    } else {
      to = hi;
      [a[mid], a[hi]] = [a[hi], a[mid]];
      hi--;
      swaps++;
    }
    steps.push({ values: a.slice(), lo, mid, hi, swaps, action: `value${seen}`, seen, from, to });
  }
  return { steps, swaps, values: a };
}

/**
 * Merging two sorted runs into one (lecture 42): look at the front of each run, take the smaller, and when one run is used up copy what is left of the other without
 * comparing. Step 0 is the start; every later step puts one value into `out`:
 *   kind 'take'  both runs had a value: `x` (front of A) and `y` (front of B) were compared, `side` is the run the smaller came from. A tie goes to A, so equal values keep their order
 *   kind 'copy'  one run was used up and this value came across with no comparison
 * `i` and `j` are how many values of A and B are already in `out`, and `cmp` is the comparisons so far.
 *
 * @param {number[]} a  sorted
 * @param {number[]} b  sorted
 */
export function mergeRun(a, b) {
  let i = 0;
  let j = 0;
  let cmp = 0;
  const out = [];
  const steps = [{ kind: 'start', i, j, cmp, out: [] }];
  while (i < a.length && j < b.length) {
    cmp++;
    const [x, y] = [a[i], b[j]];
    const side = y < x ? 'b' : 'a';
    if (side === 'a') out.push(a[i++]);
    else out.push(b[j++]);
    steps.push({ kind: 'take', side, x, y, i, j, cmp, out: out.slice() });
  }
  while (i < a.length) {
    out.push(a[i++]);
    steps.push({ kind: 'copy', side: 'a', i, j, cmp, out: out.slice() });
  }
  while (j < b.length) {
    out.push(b[j++]);
    steps.push({ kind: 'copy', side: 'b', i, j, cmp, out: out.slice() });
  }
  return { steps, cmp, values: out };
}

/**
 * Counting the pairs between two sorted runs while merging them (lecture 43): the merge of `mergeRun`, with one more number. When the front of B goes first, it is smaller
 * than the front of A and than every value after it in A, so it makes a pair with each of them: `jump` = the values of A not placed yet, counted at once. When A goes first
 * (a tie too) nothing is counted. `pairs` is the total so far, and at the end it is the number of (x in A, y in B) with x > y.
 *
 * @param {number[]} a  sorted
 * @param {number[]} b  sorted
 */
export function mergeCountRun(a, b) {
  let i = 0;
  let j = 0;
  let cmp = 0;
  let pairs = 0;
  const out = [];
  const steps = [{ kind: 'start', i, j, cmp, pairs, jump: 0, out: [] }];
  while (i < a.length && j < b.length) {
    cmp++;
    const [x, y] = [a[i], b[j]];
    const side = y < x ? 'b' : 'a';
    let jump = 0;
    if (side === 'a') {
      out.push(a[i++]);
    } else {
      jump = a.length - i;
      pairs += jump;
      out.push(b[j++]);
    }
    steps.push({ kind: 'take', side, x, y, i, j, cmp, pairs, jump, out: out.slice() });
  }
  while (i < a.length) {
    out.push(a[i++]);
    steps.push({ kind: 'copy', side: 'a', i, j, cmp, pairs, jump: 0, out: out.slice() });
  }
  while (j < b.length) {
    out.push(b[j++]);
    steps.push({ kind: 'copy', side: 'b', i, j, cmp, pairs, jump: 0, out: out.slice() });
  }
  return { steps, cmp, pairs, values: out };
}

/** The pivot rules the partition piece offers (lecture 44): which item is taken as the pivot. */
/** @type {Array<'first' | 'middle' | 'last'>} */
export const PIVOT_RULES = ['first', 'middle', 'last'];

/**
 * One partition of a list around a pivot, the way quicksort does it (lecture 44): the pivot is moved to the end, every item before it is looked at in turn, an item smaller than the
 * pivot is swapped to the front (`i` is where the next one goes), and in the end the pivot is swapped into place `i`. Every step is a copy of the list after it:
 *   kind 'start'  the list as it came, `pivot` is the chosen value and `at` its place
 *   kind 'move'   the pivot was swapped with the last item (not made when it already is the last item)
 *   kind 'look'   the item at place `j` (`x`) was compared with the pivot; `smaller` says whether it went to the front
 *   kind 'place'  the pivot was swapped into place `place`: `left` items before it, `right` after it
 * `i` is where the next smaller item goes, `cmp` the comparisons so far.
 *
 * @param {number[]} input
 * @param {'first' | 'middle' | 'last'} rule
 */
export function partitionRun(input, rule) {
  const a = input.slice();
  const n = a.length;
  const at = rule === 'first' ? 0 : rule === 'middle' ? Math.floor((n - 1) / 2) : n - 1;
  const pivot = a[at];
  let cmp = 0;
  let i = 0;
  const steps = [];
  const push = (step) => steps.push({ values: a.slice(), cmp, i, ...step });
  push({ kind: 'start', pivot, at, j: 0 });
  if (at !== n - 1) {
    [a[at], a[n - 1]] = [a[n - 1], a[at]];
    push({ kind: 'move', pivot, at, j: 0 });
  }
  for (let j = 0; j < n - 1; j++) {
    cmp++;
    const x = a[j];
    const smaller = x < pivot;
    if (smaller) {
      [a[i], a[j]] = [a[j], a[i]];
      i++;
    }
    push({ kind: 'look', pivot, j, x, smaller });
  }
  [a[i], a[n - 1]] = [a[n - 1], a[i]];
  push({ kind: 'place', pivot, place: i, left: i, right: n - 1 - i });
  return { steps, cmp, pivot, place: i, left: i, right: n - 1 - i, values: a };
}
