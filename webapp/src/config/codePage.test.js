import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { familyOf } from './codePage.js';

const practice = JSON.parse(readFileSync(new URL('../../../api/generated/practice-content.json', import.meta.url), 'utf8'));

test('every coding problem\'s topic has a colour family, so no problem page is left in plain ink', () => {
  const topics = [...new Set(Object.values(practice.code).map((problem) => problem.topic))];
  const missing = topics.filter((topic) => !familyOf(topic));
  assert.deepEqual(missing, [], 'add these topics to FAMILIES in config/codePage.js');
});

test('a topic it does not know has no family (drawn in ink), and a known one has exactly one', () => {
  assert.equal(familyOf('no-such-topic'), undefined);
  assert.equal(familyOf('cypher-querying'), 'data');
  assert.equal(familyOf('llm-and-genai'), 'ml');
});
