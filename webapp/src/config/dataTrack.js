export const DATA_TRACK = 'ml/00-python-data-stack-and-eda';

// Compact navigation names. The heading, search results and sidebar tooltip keep the full title.
const labels = {
  '00-jupyter-uv-and-reproducible-data-environments': 'Jupyter, uv and environments',
  '01-numpy-ndarrays-dtypes-and-memory-layout': 'NumPy arrays and memory',
  '02-numpy-indexing-slicing-and-broadcasting': 'Indexing and broadcasting',
  '03-numpy-linear-algebra-random-and-aggregations': 'Aggregation and linear algebra',
  '04-pandas-series-dataframes-and-indexing': 'Pandas fundamentals',
  '05-pandas-groupby-merge-pivot-and-windows': 'Grouping and joining data',
  '06-data-cleaning-missing-values-and-outliers': 'Data cleaning',
  '07-polars-lazy-frames-and-larger-than-memory-data': 'Polars and DuckDB',
  '08-data-visualization-with-matplotlib-and-seaborn': 'Statistical visualization',
  '09-systematic-eda-univariate-bivariate-and-leakage-checks': 'Systematic EDA',
  '10-capstone-end-to-end-eda-and-data-cleaning-report': 'Capstone · Orders analysis'
};

export function dataLessonLabel(file) {
  if (!file?.startsWith(DATA_TRACK + '/')) return null;
  return labels[file.split('/')[2]] || null;
}

// The same compact names for the lessons of the next ML tracks, used by the sidebar only (they do not get the Python data-lesson page treatment above).
const compact = {
  '00-what-is-machine-learning': 'What is machine learning',
  '01-problem-framing-supervised-unsupervised-rl': 'Problem framing',
  '02-train-validation-test-splits-and-data-leakage': 'Splits and data leakage',
  '03-cross-validation-k-fold-stratified-and-time-based': 'Cross-validation',
  '04-bias-variance-tradeoff-underfitting-overfitting': 'Bias, variance, learning curves',
  '05-evaluation-metrics-regression-and-classification': 'Evaluation metrics',
  '06-probability-calibration-and-error-analysis': 'Calibration and error analysis',
  '07-capstone-end-to-end-baseline-pipeline': 'Capstone · Baseline pipeline',
  '00-vectors-matrices-and-linear-transformations': 'Vectors and matrices',
  '01-norms-dot-products-and-cosine-similarity': 'Norms and cosine similarity',
  '02-eigenvalues-eigenvectors-and-svd': 'Eigenvectors and SVD',
  '03-derivatives-partial-derivatives-and-chain-rule': 'Derivatives and the chain rule',
  '04-gradients-jacobians-and-hessians': 'Gradients and Hessians',
  '05-gradient-descent-sgd-momentum-and-adam': 'Gradient descent and Adam',
  '06-probability-distributions-and-bayes-theorem': 'Probability and Bayes',
  '07-maximum-likelihood-and-map-estimation': 'MLE and MAP',
  '08-information-theory-entropy-kl-and-cross-entropy': 'Entropy and KL divergence',
  '09-capstone-gradient-descent-from-scratch': 'Capstone · Gradient descent',
  '00-ordinary-least-squares-and-normal-equation': 'Least squares',
  '01-gradient-descent-for-linear-regression': 'Gradient descent for regression',
  '02-polynomial-features-and-model-complexity': 'Polynomial features',
  '03-regularization-ridge-lasso-and-elasticnet': 'Ridge, lasso, elastic net',
  '04-logistic-regression-and-odds-ratios': 'Logistic regression',
  '05-multiclass-softmax-and-one-vs-rest': 'Softmax and one-vs-rest',
  '06-handling-class-imbalance-weights-smote-thresholds': 'Class imbalance',
  '07-support-vector-machines-and-max-margin': 'Support vector machines',
  '08-the-kernel-trick-and-rbf-svms': 'Kernels and RBF',
  '09-capstone-credit-risk-and-fraud-baseline': 'Capstone · Credit risk baseline'
};

export function compactLessonLabel(file) {
  if (!file?.startsWith('ml/01-ml-foundations-and-evaluation/') && !file?.startsWith('ml/02-math-for-machine-learning/') && !file?.startsWith('ml/03-linear-models-and-svm/')) return null;
  return compact[file.split('/')[2]] || null;
}
