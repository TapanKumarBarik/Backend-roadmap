// The words of the machine-learning labs (lib/play/widgets, group "ml"). One object per lab; the lab file has the behaviour, this file what it says.
export const PLAY_ML = {
  ols: {
    label: 'Least-squares line through points you can move',
    sets: 'Dataset',
    setLabel: (name) => `Anscombe ${name}`,
    squares: 'Squared errors',
    outlier: 'Add an outlier',
    reset: 'Reset',
    manual: 'Your own line',
    slope: 'Slope',
    intercept: 'Intercept',
    snap: 'Snap to least squares',
    line: 'Least squares',
    point: (i, x, y) => `Point ${i}: x ${x}, y ${y}. Drag it, or use the arrow keys.`,
    rss: 'RSS',
    r2: 'R²',
    sumE: 'Σ e',
    orth: 'Σ x·e',
    noSlope: 'Every x is the same, so there is no slope to find: the line is flat at the mean of y.',
    beaten: (gap) => `Your line is ${gap} above the least-squares RSS. No line can go below it.`,
    tied: 'Your line matches the least-squares line.'
  }
};
