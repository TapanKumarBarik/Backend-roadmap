// The words of the pieces of lecture 80 (Graphs 2): rot spreading through a crate, the cycle check with a parent, the two-team search. Nothing in the pieces says anything
// that is not here.

const list = (items) => (items.length ? items.join(', ') : 'none');
const cell = ([r, c]) => `(${r}, ${c})`;

export const GRAPHS_TWO = {
  spread: {
    label: 'Which oranges are rotten at the start',
    variants: ['Both rotten', 'Left only', 'Right only'],
    unit: 'Minute',
    grid: 'The crate. A number is the minute that orange rotted.',
    legend: { hit: 'Rotten at the start', now: 'Rots this minute', done: 'Rotted earlier', fresh: 'F = fresh', empty: '– = empty' },
    fresh: 'Fresh left',
    minute: 'Minutes so far',
    start: (sources, fresh) => `Minute 0. ${sources} rotten ${sources === 1 ? 'orange waits' : 'oranges wait'} in the queue and ${fresh} fresh oranges wait for them.`,
    step: (minute, news, fresh) => `Minute ${minute}. ${news.length} fresh ${news.length === 1 ? 'orange' : 'oranges'} beside a rotten one rot: ${news.map(cell).join(', ')}. ${fresh} fresh left.`,
    done: (answer, minute, left) => (answer === -1
      ? `Nothing new rots after minute ${minute}, but ${left} fresh ${left === 1 ? 'orange is' : 'oranges are'} left behind empty cells. The answer is -1.`
      : `Nothing fresh is left. The last orange rotted in minute ${minute}, so the answer is ${answer}.`)
  },

  cycle: {
    label: 'The roads',
    variants: ['Four roads', 'Add road 2–4'],
    unit: 'Entry',
    map: 'Six stops. A search that marks each stop when it first meets it and remembers who it came from.',
    legend: { now: 'Stop being read', seen: 'Marked', roads: 'Thick road: found a new stop. Dashed: back to the parent. Red: a cycle.' },
    stack: 'Stack',
    reads: 'Entries read',
    begin: (u) => (u === 1 ? 'Start at stop 1 and mark it. It has no parent.' : `Stop ${u} was not reached, so it starts a group of its own. It has no roads.`),
    parent: (u, v) => `Stop ${u} reads ${v}: that is the stop it came from, the road it just used. Skip it.`,
    fresh: (u, v) => `Stop ${u} reads ${v}: not met before. Mark ${v} and remember that it came from ${u}.`,
    clash: (u, v, other) => `Stop ${u} reads ${v}: already marked, and it is not ${u}'s parent (${other}). A second way to ${v}, so a cycle exists.`,
    done: (reads) => `Every entry was read (${reads}) and every marked stop was only reached once. No cycle.`
  },

  teams: {
    label: 'The roads',
    variants: ['Square with a tail', 'Add road 2–4'],
    unit: 'Entry',
    map: 'Five stops. A search that gives each new stop the team opposite to the stop it came from.',
    legend: { one: 'Team A', two: 'Team B', none: 'No team yet', now: 'Stop being read', clash: 'Two stops of one team' },
    queue: 'Queue',
    reads: 'Entries read',
    begin: (u) => `Start at stop ${u} and put it on team A.`,
    fresh: (u, v, t) => `Stop ${u} reads ${v}: no team yet. Put ${v} on team ${t}, the opposite of ${u}.`,
    ok: (u, v) => `Stop ${u} reads ${v}: already on the other team. The road is fine.`,
    clash: (u, v, t) => `Stop ${u} reads ${v}: both are on team ${t}. A road inside one team, so no split exists.`,
    done: (reads, teams) => `Every entry was read (${reads}) with no clash. Teams for stops 1 to 5: ${list(teams)}.`
  }
};
