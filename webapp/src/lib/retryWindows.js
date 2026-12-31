// Retry 1 follows the original attempt. Full jitter samples uniformly from zero to the window limit.
export function retryWindows(base, cap, retries) {
  return Array.from({ length: retries }, (_, i) => Math.min(cap, base * 2 ** i));
}
