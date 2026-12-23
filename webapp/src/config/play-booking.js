export const BOOKING = {
  title: 'Book one studio',
  unit: 'Request',
  order: 'Order by',
  rules: ['Earliest finish', 'Earliest start'],
  result: (ids, fee) => `Accepted ${ids.join(', ') || '—'} · Revenue ${fee}`,
  caption: ({ id, free, kept }) => !id
    ? 'Start with an empty studio. A pays 200. Each shorter job pays 40.'
    : kept.includes(id)
      ? `Accept ${id}. The next session may start at hour ${free} or later.`
      : `Skip ${id}. It starts before the studio is free at hour ${free}.`
};
