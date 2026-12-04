import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activityCountsFromTimes, buildHeatmapGrid, currentStreak, heatmapLevel, longestStreak } from './activity.js';

test('activityCountsFromTimes counts wip and done entries by local day and ignores todo', () => {
  const statusMap = {
    'a.md': 'done',
    'b.md': 'wip',
    'c.md': 'todo',
    'd.md': 'done'
  };
  const timeMap = {
    'a.md': '2026-12-01T10:00:00.000Z',
    'b.md': '2026-12-01T11:00:00.000Z',
    'c.md': '2026-12-01T12:00:00.000Z',
    'd.md': '2026-12-02T10:00:00.000Z'
  };
  const counts = activityCountsFromTimes(statusMap, timeMap);
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  assert.equal(total, 3);
});

test('heatmapLevel maps counts to 0..4 levels', () => {
  assert.equal(heatmapLevel(0), 0);
  assert.equal(heatmapLevel(1), 1);
  assert.equal(heatmapLevel(2), 2);
  assert.equal(heatmapLevel(3), 2);
  assert.equal(heatmapLevel(4), 3);
  assert.equal(heatmapLevel(5), 3);
  assert.equal(heatmapLevel(6), 4);
  assert.equal(heatmapLevel(20), 4);
});

test('buildHeatmapGrid produces 53 weeks x 7 days ending on today week with future days masked', () => {
  const today = '2026-12-04'; // Friday
  const counts = {
    '2026-12-04': 3,
    '2026-12-03': 1,
    '2026-12-05': 9 // future relative to today
  };
  const grid = buildHeatmapGrid(counts, today, 53, 0);
  assert.equal(grid.weeks.length, 53);
  assert.ok(grid.weeks.every((col) => col.length === 7));
  assert.equal(grid.totalCount, 4);
  assert.equal(grid.activeDayCount, 2);
  assert.deepEqual(grid.activeList, [
    { day: '2026-12-03', count: 1 },
    { day: '2026-12-04', count: 3 }
  ]);
  const lastWeek = grid.weeks[grid.weeks.length - 1];
  const todayCell = lastWeek.find((c) => c.key === today);
  const futureCell = lastWeek.find((c) => c.key === '2026-12-05');
  assert.equal(todayCell.today, true);
  assert.equal(todayCell.level, 2);
  assert.equal(futureCell.future, true);
  assert.equal(futureCell.count, 0);
});

test('currentStreak and longestStreak agree on consecutive day sets', () => {
  const days = new Set(['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-03', '2026-12-04']);
  assert.equal(currentStreak(days, '2026-12-04'), 2);
  assert.equal(longestStreak(days), 3);
});
