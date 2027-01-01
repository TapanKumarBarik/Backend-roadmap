import test from 'node:test';
import assert from 'node:assert/strict';
import { retryBudget, retryWindows } from './retryWindows.js';
import { publicProblem, publicQuiz } from './publicPractice.js';
import { videoCampaign } from './youtubeTraffic.js';

test('backoff starts at the base and caps even the first retry', () => {
  assert.deepEqual(retryWindows(100, 250, 3), [100, 200, 250]);
  assert.deepEqual(retryWindows(500, 50, 2), [50, 50]);
});

test('initial practice data excludes answers, solutions and unrelated SQL fixtures', () => {
  const problem = publicProblem('demo', { language: 'sql', dataset: 'people', solution: 'secret', explanation: 'secret' }, { people: 'start', cars: 'secret' });
  assert.deepEqual(problem, { slug: 'demo', language: 'sql', dataset: 'people', data: 'start' });
  const quiz = publicQuiz('demo', { questions: [{ text: 'Pick', type: 'multiple', answer: 'secret', explanation: 'secret' }] });
  assert.equal(quiz.questions[0].choose, 'any');
  assert.ok(!JSON.stringify(quiz).includes('secret'));
});

test('only tagged YouTube links with a video ID get attribution', () => {
  assert.equal(videoCampaign('?video=x&utm_source=youtube&utm_content=_GoCY33Svl0'), '_GoCY33Svl0');
  assert.equal(videoCampaign('?utm_source=youtube&utm_content=email@example.com'), null);
  assert.equal(videoCampaign('?utm_content=_GoCY33Svl0'), null);
});

test('a deadline includes the first call and every retry at the maximum delay', () => {
  const windows = retryWindows(100, 250, 3);
  assert.deepEqual(retryBudget(windows, 1000, 100), {
    waiting: 550, expectedWait: 275, requests: 400, worst: 950, remaining: 50
  });
  assert.equal(retryBudget(windows, 950, 100).remaining, 0);
  assert.equal(retryBudget(windows, 900, 100).remaining, -50);
  assert.equal(retryBudget([], 200, 100).remaining, 100);
});
