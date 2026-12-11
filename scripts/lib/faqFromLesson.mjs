// The interview questions of a lecture as FAQ data for search and answer engines. A lecture of the SDE Program writes each one as a callout whose first line is the
// question in quotes and whose other lines are the answer:
//
//   > [!interview] "What is recursion?"
//   > A function that calls itself on a smaller input ...
//
// Both are on the page for a reader, so the structured data says nothing the page does not (a search engine may ignore data about text that is not visible). A callout
// in the other style (the question on its own line, the answer folded in a <details>) is not read here: its answer is not plain text.
import { cutText } from '../../webapp/src/lib/seo/fit.js';

const ANSWER_MAX = 700;

// What survives of a line of markdown in a plain answer: no emphasis marks, no code ticks, a link as its words.
const plain = (text) => text
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/[`*_]+/g, '')
  .replace(/\s+/g, ' ')
  .trim();

/**
 * @param {string} markdown  a lesson's text
 * @param {number} [limit]   the most questions to return
 * @returns {Array<{ question: string, answer: string }>}
 */
export function faqFromLesson(markdown, limit = 10) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const found = [];
  for (let i = 0; i < lines.length && found.length < limit; i += 1) {
    const start = /^> \[!interview\]\s+(.+)$/.exec(lines[i]);
    if (!start) continue;
    const question = plain(start[1]).replace(/^["“]|["”]$/g, '').trim();
    const body = [];
    for (let j = i + 1; j < lines.length && lines[j].startsWith('>'); j += 1) body.push(lines[j].replace(/^>\s?/, ''));
    const answer = plain(body.join(' '));
    if (question && answer) found.push({ question, answer: cutText(answer, ANSWER_MAX, 300) });
  }
  return found;
}
