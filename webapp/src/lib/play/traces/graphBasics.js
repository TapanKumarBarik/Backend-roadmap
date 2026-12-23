// The same numbered stops and outgoing edges as the lecture.
export const roads = [[], [2, 3], [4], [6], [5], [2, 6], [], []];
export const land = ['11001', '10110', '01000', '00001'];

export function walk(depthFirst) {
  const seen = new Set([1]);
  const pending = [1];
  const order = [];
  const parent = [];
  const steps = [];
  function record(active, note) {
    steps.push({ active, pending: [...pending], order: [...order], parent: [...parent], note });
  }
  if (depthFirst) {
    // One cursor per vertex reproduces the suspended recursive calls.
    const next = roads.map(() => 0);
    order.push(1);
    record(1, 'Enter stop 1. Each stack entry remembers which road to try next.');
    while (pending.length) {
      const u = pending.at(-1);
      if (next[u] === roads[u].length) {
        pending.pop();
        record(u, 'Leave ' + u + '. ' + (pending.length ? 'Resume at ' + pending.at(-1) + '.' : 'The stack is empty. Stop 7 was unreachable.'));
        continue;
      }
      const v = roads[u][next[u]++];
      if (seen.has(v)) {
        record(u, 'Skip ' + u + ' → ' + v + '. Stop ' + v + ' is already marked.');
        continue;
      }
      parent[v] = u;
      seen.add(v);
      pending.push(v);
      order.push(v);
      record(v, 'Follow ' + u + ' → ' + v + '. Suspend ' + u + ' until this branch finishes.');
    }
  } else {
    const distance = [0, 0];
    record(1, 'Mark stop 1 and put it in the queue at distance zero.');
    let head = 0;
    while (head < pending.length) {
      const u = pending[head++];
      order.push(u);
      const added = [];
      for (const v of roads[u]) {
        if (seen.has(v)) continue;
        seen.add(v);
        distance[v] = distance[u] + 1;
        parent[v] = u;
        pending.push(v);
        added.push(v);
      }
      record(u, 'Serve ' + u + ' at distance ' + distance[u] + '. ' +
        (added.length ? 'Enqueue ' + added.join(', ') + ' at distance ' + (distance[u]+1) + '.' :
          head === pending.length ? 'Queue empty. Stop 7 was unreachable.' : 'No new stops.'));
      steps.at(-1).pending = pending.slice(head);
    }
  }
  return steps;
}

export function flood(diagonals) {
  const labels = land.map(row => Array(row.length).fill(0));
  const steps = [];
  let count = 0;
  function record(r, c, note) {
    steps.push({ r, c, count, labels: labels.map(row => row.slice()), note });
  }
  record(-1, -1, 'Scan from the top left. Dots are water. Each unmarked square is land.');
  for (let r = 0; r < land.length; r++) {
    for (let c = 0; c < land[r].length; c++) {
      if (land[r][c] !== '1' || labels[r][c]) continue;
      count++;
      const stack = [[r,c]];
      labels[r][c] = count;
      while (stack.length) {
        const [i,j] = stack.pop();
        let found = 0;
        for (let a = i-1; a <= i+1; a++) {
          for (let b = j-1; b <= j+1; b++) {
            if (!diagonals && a !== i && b !== j) continue;
            if (land[a]?.[b] !== '1' || labels[a][b]) continue;
            labels[a][b] = count;
            stack.push([a,b]);
            found++;
          }
        }
        record(i, j, (i === r && j === c ? 'Start' : 'Continue') + ' island ' + count +
          ' at (' + i + ', ' + j + '). Newly marked neighbors: ' + found + '.');
      }
    }
  }
  record(-1, -1, 'Scan complete. Found ' + count + ' islands. Equal numbers belong to the same island.');
  return steps;
}
