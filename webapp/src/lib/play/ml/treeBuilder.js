// The arithmetic of the tree-builder lab (lib/play/widgets/treeBuilderLab.js), kept apart from the page so a test can check it in plain Node.
// A row is { x: [feature values], y: class index }. Every function here is pure.
import { IRIS_X, IRIS_Y } from './irisData.js';

/** The ten constructed customers of the lesson: days since last login, and whether they cancelled (1) or stayed (0). */
export const CUSTOMERS = {
  features: ['days since last login'],
  classes: ['stayed', 'cancelled'],
  rows: [[1, 0], [2, 0], [3, 1], [5, 0], [6, 0], [9, 1], [12, 0], [14, 1], [20, 1], [25, 1]].map(([d, y]) => ({ x: [d], y }))
};

/** The 150 flowers of scikit-learn's iris data, with the two petal measurements (length, width in cm) as features and the species as the class. */
export function irisDataset() {
  return {
    features: ['petal length', 'petal width'],
    classes: ['setosa', 'versicolor', 'virginica'],
    rows: IRIS_X.map((x, i) => ({ x: [x[2], x[3]], y: IRIS_Y[i] }))
  };
}

/** Gini impurity of a group given as class counts: 1 minus the sum of the squared class shares. 0 for an empty group. */
export function gini(counts) {
  const n = counts.reduce((a, b) => a + b, 0);
  if (n === 0) return 0;
  return 1 - counts.reduce((a, c) => a + (c / n) ** 2, 0);
}

/** How many rows of each class (`classes` of them) a list of rows holds. */
export function classCounts(rows, classes) {
  const counts = new Array(classes).fill(0);
  for (const r of rows) counts[r.y] += 1;
  return counts;
}

/** The cuts worth trying for one feature: the midpoint of every pair of neighbouring distinct values, in increasing order. */
export function candidateCuts(rows, feature) {
  const values = [...new Set(rows.map((r) => r.x[feature]))].sort((a, b) => a - b);
  const cuts = [];
  for (let i = 0; i + 1 < values.length; i++) cuts.push(values[i] / 2 + values[i + 1] / 2);
  return cuts;
}

/**
 * What cutting `rows` at feature <= threshold does: the two groups, their class counts, their Gini, the weighted Gini of the pair and the drop from the parent.
 * The drop is never negative (a weighted average of the children's impurity cannot exceed the parent's, because impurity is concave).
 */
export function evaluateCut(rows, feature, threshold, classes) {
  const left = rows.filter((r) => r.x[feature] <= threshold);
  const right = rows.filter((r) => r.x[feature] > threshold);
  const parentCounts = classCounts(rows, classes);
  const leftCounts = classCounts(left, classes);
  const rightCounts = classCounts(right, classes);
  const n = rows.length;
  const weighted = n === 0 ? 0 : (left.length * gini(leftCounts) + right.length * gini(rightCounts)) / n;
  return {
    left, right, leftCounts, rightCounts, parentCounts,
    giniParent: gini(parentCounts), giniLeft: gini(leftCounts), giniRight: gini(rightCounts),
    weighted, drop: gini(parentCounts) - weighted
  };
}

/**
 * The cut with the lowest weighted Gini over every feature and every candidate threshold; ties go to the first feature, then the lowest threshold.
 * Returns null when no cut can separate the rows (every feature is constant) or none lowers the impurity.
 */
export function bestCut(rows, nFeatures, classes) {
  let best = null;
  for (let f = 0; f < nFeatures; f++) {
    for (const t of candidateCuts(rows, f)) {
      const e = evaluateCut(rows, f, t, classes);
      if (best === null || e.weighted < best.weighted - 1e-12) best = { feature: f, threshold: t, weighted: e.weighted, drop: e.drop };
    }
  }
  return best && best.drop > 1e-12 ? best : null;
}

/** The class a group answers with: the most common one (the lowest index on a tie). */
export function majority(counts) {
  let best = 0;
  counts.forEach((c, i) => { if (c > counts[best]) best = i; });
  return best;
}

/** A tree being grown by hand. Node 0 holds every row; `cut(tree, id, feature, threshold)` turns a leaf into a node with two leaves. */
export function newTree(rows, classes) {
  return { classes, nodes: [{ id: 0, rows, depth: 0, parent: null, cut: null, kids: null }] };
}

export function cut(tree, id, feature, threshold) {
  const node = tree.nodes[id];
  if (node.kids) throw new Error('this node is already split');
  const e = evaluateCut(node.rows, feature, threshold, tree.classes);
  if (e.left.length === 0 || e.right.length === 0) throw new Error('a cut must leave rows on both sides');
  const leftId = tree.nodes.length;
  tree.nodes.push({ id: leftId, rows: e.left, depth: node.depth + 1, parent: id, cut: null, kids: null });
  tree.nodes.push({ id: leftId + 1, rows: e.right, depth: node.depth + 1, parent: id, cut: null, kids: null });
  node.cut = { feature, threshold };
  node.kids = [leftId, leftId + 1];
  return tree;
}

/** Remove the most recent cut (the last two nodes), or do nothing when there are none. */
export function undo(tree) {
  if (tree.nodes.length === 1) return tree;
  const last = tree.nodes.length - 2;
  const parent = tree.nodes[tree.nodes[last].parent];
  tree.nodes.splice(last, 2);
  parent.cut = null;
  parent.kids = null;
  return tree;
}

/** The leaves in the order of the tree, left to right. */
export function leaves(tree, id = 0) {
  const node = tree.nodes[id];
  return node.kids ? [...leaves(tree, node.kids[0]), ...leaves(tree, node.kids[1])] : [node.id];
}

/** The numbers about the whole tree: how many rows the leaves answer wrongly, and the Gini of the leaves weighted by their size. */
export function treeScore(tree) {
  const total = tree.nodes[0].rows.length;
  let wrong = 0;
  let weighted = 0;
  for (const id of leaves(tree)) {
    const counts = classCounts(tree.nodes[id].rows, tree.classes);
    wrong += counts.reduce((a, b) => a + b, 0) - Math.max(...counts);
    weighted += (tree.nodes[id].rows.length / total) * gini(counts);
  }
  return { leaves: leaves(tree).length, wrong, total, weighted };
}

/** The class a row is given by the tree: follow the cuts down to a leaf and answer with its majority. */
export function predict(tree, x) {
  let node = tree.nodes[0];
  while (node.kids) node = tree.nodes[x[node.cut.feature] <= node.cut.threshold ? node.kids[0] : node.kids[1]];
  return majority(classCounts(node.rows, tree.classes));
}

/** Grow the whole tree automatically (the same greedy rule), down to `maxDepth` cuts, to compare with what a reader built. */
export function grow(rows, nFeatures, classes, maxDepth) {
  const tree = newTree(rows, classes);
  const visit = (id) => {
    const node = tree.nodes[id];
    if (node.depth >= maxDepth || gini(classCounts(node.rows, classes)) === 0) return;
    const b = bestCut(node.rows, nFeatures, classes);
    if (!b) return;
    cut(tree, id, b.feature, b.threshold);
    visit(node.kids[0]);
    visit(node.kids[1]);
  };
  visit(0);
  return tree;
}
