import test from 'node:test';
import assert from 'node:assert/strict';
import { llmsTxt } from './llmsTxt.mjs';

const tree = [
  { path: 'backend', file: 'backend/README.md', title: 'Backend Engineering: Fundamentals → Distributed Systems' },
  { path: 'ml', file: 'ml/README.md', title: 'Machine Learning: A practical course' },
  { path: 'ghost', title: 'No page' }
];
const input = {
  site: 'https://example.org', name: 'Example', description: 'A free  course\nin   engineering.', tree, curricula: ['backend', 'ml', 'ghost', 'missing'],
  urlOf: (file) => `/${file.split('/')[0]}/`, descriptionOf: (file) => (file.startsWith('backend') ? 'The backend course.' : undefined),
  exists: (url) => url === '/practice/' || url === '/privacy'
};

test('llms.txt names the site, then links each curriculum that has a page, with its description', () => {
  const text = llmsTxt(input);
  assert.match(text, /^# Example\n\n> A free course in engineering\.\n/);
  assert.match(text, /## Curricula\n\n- \[Backend Engineering\]\(https:\/\/example\.org\/backend\/\): The backend course\.\n- \[Machine Learning\]\(https:\/\/example\.org\/ml\/\)\n/);
  assert.doesNotMatch(text, /ghost|missing/);
});

test('llms.txt lists only the pages that were built, and every link is absolute', () => {
  const text = llmsTxt(input);
  assert.match(text, /\(https:\/\/example\.org\/practice\/\)/);
  assert.match(text, /\(https:\/\/example\.org\/privacy\)/);
  assert.doesNotMatch(text, /\/terms|\/paths\//);
  for (const [, url] of text.matchAll(/\]\(([^)]+)\)/g)) assert.match(url, /^https:\/\/example\.org\//);
});
