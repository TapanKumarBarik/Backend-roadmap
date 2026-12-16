import test from 'node:test';
import assert from 'node:assert/strict';
import { planDateFixes } from './videoDates.mjs';

const NOW = Date.parse('2026-12-16T12:00:00Z');
const v = (id, number, published) => ({ id, playlist: 'phase-4', number, published });
const plan = (videos, statuses, uploaded) => planDateFixes({ videos, now: NOW, statuses: new Map(Object.entries(statuses)), uploaded: new Map(Object.entries(uploaded)) });

test('a video that is public but dated later is moved to the time YouTube gives, in UTC', () => {
  const result = plan([v('aaaaaaaaaaa', 1, '2027-01-05T03:30:00Z')], { aaaaaaaaaaa: 200 }, { aaaaaaaaaaa: '2026-12-16T01:30:00-08:00' });
  assert.deepEqual(result, { fixes: [{ id: 'aaaaaaaaaaa', label: 'phase-4 #1 (aaaaaaaaaaa)', from: '2027-01-05T03:30:00Z', to: '2026-12-16T09:30:00Z' }], skipped: [] });
});

test('a video that is still private keeps its scheduled date, and one the site already shows is left alone', () => {
  const result = plan([v('aaaaaaaaaaa', 1, '2027-01-05T03:30:00Z'), v('bbbbbbbbbbb', 2, '2026-12-01T03:30:00Z')], { aaaaaaaaaaa: 403, bbbbbbbbbbb: 200 }, { bbbbbbbbbbb: '2026-12-02T00:00:00Z' });
  assert.deepEqual(result, { fixes: [], skipped: [] });
});

test('a public video whose upload time cannot be read, or lies in the future, is reported and not changed', () => {
  const result = plan(
    [v('aaaaaaaaaaa', 1, '2027-01-05T03:30:00Z'), v('bbbbbbbbbbb', 2, '2027-01-06T03:30:00Z')],
    { aaaaaaaaaaa: 200, bbbbbbbbbbb: 200 },
    { bbbbbbbbbbb: '2027-01-06T03:30:00Z' }
  );
  assert.equal(result.fixes.length, 0);
  assert.match(result.skipped[0], /phase-4 #1 \(aaaaaaaaaaa\) is public, but its upload time could not be read/);
  assert.match(result.skipped[1], /phase-4 #2 \(bbbbbbbbbbb\) is public, but YouTube dates it 2027-01-06T03:30:00Z, which has not come/);
});
