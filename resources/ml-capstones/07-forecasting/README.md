# Forecasting: rolling-origin seasonal baseline

Implement `backtest(series, origins, season, horizon)`. An origin is the index of the first unseen observation. At each origin, predict `horizon` values using only data before that origin. A seasonal naive forecast repeats the value from one season earlier, including predictions already made within a multi-step horizon. Return a list of `(origin, actuals, predictions)` tuples in origin order. Reject an origin too early for the requested season or a horizon past the series end.

Run `python check.py`. In the full capstone, compare this baseline and your model at identical origins, then test missing telemetry and interval coverage.
