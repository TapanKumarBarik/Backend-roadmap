// Retry 1 follows the original attempt. Full jitter samples uniformly from zero to the window limit.
export function retryWindows(base, cap, retries) {
  return Array.from({ length: retries }, (_, i) => Math.min(cap, base * 2 ** i));
}

// The deadline starts before the original request. Reserve the full per-call timeout for each attempt.
export function retryBudget(windows, deadline, timeout) {
  const waiting = windows.reduce((sum, value) => sum + value, 0);
  const requests = timeout * (windows.length + 1);
  const worst = waiting + requests;
  return { waiting, expectedWait: waiting / 2, requests, worst, remaining: deadline - worst };
}
