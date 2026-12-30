def backtest(series, origins, season, horizon):
    if season < 1 or horizon < 1:
        raise ValueError("Season and horizon must be positive")
    output = []
    for origin in origins:
        if origin < season or origin + horizon > len(series):
            raise ValueError("Origin has insufficient history or future values")
        predictions = [series[origin - season + step % season] for step in range(horizon)]
        output.append((origin, list(series[origin:origin + horizon]), predictions))
    return output
