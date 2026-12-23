export const bookings = [
  { id: 'A', start: 0, end: 9, fee: 200 },
  { id: 'B', start: 1, end: 3, fee: 40 },
  { id: 'C', start: 3, end: 5, fee: 40 },
  { id: 'D', start: 5, end: 7, fee: 40 },
  { id: 'E', start: 2, end: 4, fee: 40 }
];

export function scheduleTrace(byFinish) {
  const order = [...bookings].sort((a, b) => byFinish ? a.end - b.end : a.start - b.start);
  let free = 0;
  let fee = 0;
  const kept = [];
  const seen = [];
  function snapshot(id = '') {
    return { id, free, fee, kept: [...kept], seen: [...seen] };
  }
  const steps = [snapshot()];
  for (const job of order) {
    seen.push(job.id);
    if (job.start >= free) {
      free = job.end;
      fee += job.fee;
      kept.push(job.id);
    }
    steps.push(snapshot(job.id));
  }
  return steps;
}
