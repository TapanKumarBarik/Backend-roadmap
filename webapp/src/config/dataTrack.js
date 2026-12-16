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
