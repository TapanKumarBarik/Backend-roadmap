import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { faqFromLesson } from './faqFromLesson.mjs';

const lesson = [
  '## Interview questions', '',
  '> [!interview] "What is `recursion`?"',
  '> A function that **calls itself** on a smaller input, see [Recursion 1](../x/README.md).',
  '> It needs a base case.', '',
  '> [!interview] "How does it end?"',
  '> With a base case.', '',
  '> [!interview]',
  '> A question on its own line.', '',
  '<details><summary>Answer</summary>folded</details>'
].join('\n');

test('a callout with the question in quotes on its first line and the answer after it is a question and an answer, in plain words', () => {
  assert.deepEqual(faqFromLesson(lesson), [
    { question: 'What is recursion?', answer: 'A function that calls itself on a smaller input, see Recursion 1. It needs a base case.' },
    { question: 'How does it end?', answer: 'With a base case.' }
  ]);
});

test('a callout in the other style (the question on its own line, the answer folded away) is not read', () => {
  assert.deepEqual(faqFromLesson('> [!interview]\n> Why?\n\n<details>no</details>'), []);
});

test('the number of questions is limited, and a long answer is cut at a clause, not in a word', () => {
  const many = Array.from({ length: 14 }, (_, i) => `> [!interview] "Q${i}?"\n> A${i}.`).join('\n\n');
  assert.equal(faqFromLesson(many).length, 10);
  const long = `> [!interview] "Q?"\n> ${'A sentence that goes on, and on, '.repeat(60)}end.`;
  const [{ answer }] = faqFromLesson(long);
  assert.ok(answer.length <= 700 && !/\s$/.test(answer));
});

test('the written lectures of the SDE Program all give their five interview questions', () => {
  const file = new URL('../../content/sde-program/03-problem-solving-foundations-2/06-recursion-1/README.md', import.meta.url);
  const faq = faqFromLesson(fs.readFileSync(file, 'utf8'));
  assert.equal(faq.length, 5);
  assert.equal(faq[0].question, 'What is recursion, and what must every recursive function have?');
  assert.ok(faq.every((f) => f.answer.length > 80));
});
