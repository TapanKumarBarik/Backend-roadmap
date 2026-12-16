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
  '07-capstone-end-to-end-baseline-pipeline': 'Capstone · Baseline pipeline'
};

export function compactLessonLabel(file) {
  if (!file?.startsWith('ml/01-ml-foundations-and-evaluation/')) return null;
  return compact[file.split('/')[2]] || null;
}
