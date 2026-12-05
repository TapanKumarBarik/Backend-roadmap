import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickDailyRounds, scoreRound, shareCardText } from './tradeoffGame.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const BANK = JSON.parse(fs.readFileSync(path.join(ROOT, 'webapp/public/runner/tradeoff-puzzles.json'), 'utf8'));

test('tradeoff-puzzles.json has 24+ valid scenarios, failure reasons, and real lesson links', () => {
  assert.ok(BANK.scenarios.length >= 24);
  for (const s of BANK.scenarios) {
    assert.ok(s.id && s.topic && s.constraints && s.whyRight);
    assert.equal(s.options.length, 3, `${s.id} has 3 options`);
    assert.ok(s.options.some((o) => o.id === s.answer), `${s.id} answer is in options`);
    for (const o of s.options) {
      if (o.id !== s.answer) {
        assert.ok(s.whyOthersFail && s.whyOthersFail[o.id], `${s.id} explains why ${o.id} fails`);
      }
    }
    assert.ok(fs.existsSync(path.join(ROOT, 'content', s.lesson)), `${s.id} lesson exists: ${s.lesson}`);
  }
});

test('pickDailyRounds returns 3 distinct-topic rounds and distributes winner positions across A/B/C', () => {
  const d1 = pickDailyRounds(BANK.scenarios, 20000, 3);
  const d1Again = pickDailyRounds(BANK.scenarios, 20000, 3);
  const d2 = pickDailyRounds(BANK.scenarios, 20001, 3);
  assert.equal(d1.length, 3);
  assert.equal(new Set(d1.map((s) => s.topic)).size, 3, 'distinct topics per day');
  assert.deepEqual(d1.map((s) => s.id), d1Again.map((s) => s.id));
  assert.notDeepEqual(d1.map((s) => s.id), d2.map((s) => s.id));

  const positions = new Set();
  for (let day = 20000; day < 20015; day += 1) {
    for (const r of pickDailyRounds(BANK.scenarios, day, 3)) {
      positions.add(r.options.findIndex((o) => o.id === r.answer));
    }
  }
  assert.deepEqual([...positions].sort(), [0, 1, 2], 'winners appear in A, B, and C positions');
});

test('scoreRound and shareCardText compute exact verdict and emoji row', () => {
  const rounds = pickDailyRounds(BANK.scenarios, 20000, 3);
  const wrongOpt = rounds[0].options.find((o) => o.id !== rounds[0].answer).id;
  const r0 = scoreRound(rounds[0], wrongOpt);
  assert.equal(r0.correct, false);
  assert.ok(r0.whyPickedFailed);
  const r1 = scoreRound(rounds[1], rounds[1].answer);
  assert.equal(r1.correct, true);
  assert.equal(r1.whyPickedFailed, null);

  const text = shareCardText('2026-12-06', rounds, {
    [rounds[0].id]: wrongOpt,
    [rounds[1].id]: rounds[1].answer,
    [rounds[2].id]: rounds[2].answer
  });
  assert.match(text, /2\/3/);
  assert.match(text, /🟥 🟩 🟩/);
});
