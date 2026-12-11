import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPageTitles, shortenTitle, TITLE_MAX_LENGTH } from './pageTitle.js';
import { stripOrdinal } from './curriculumPosition.js';

const page = (dir, title, children = []) => ({ name: dir.split('/').pop(), path: dir, file: `${dir}/README.md`, title, children });

const tree = [
  page('backend', 'Backend Engineering: Fundamentals → Distributed Systems → System Design', [
    page('backend/01-auth', '01 - Authentication and Authorization', [
      page('backend/01-auth/00-fundamentals', 'Module 00: Auth Fundamentals'),
      page('backend/01-auth/08-capstone-project', 'Module 08: Capstone Project')
    ]),
    page('backend/02-testing', '02 - Testing and Code Quality', [
      page('backend/02-testing/00-the-pyramid', 'Module 00: The Testing Pyramid'),
      page('backend/02-testing/08-capstone-project', 'Module 08: Capstone Project')
    ]),
    page('backend/09-security', '09 - Security Deep Dive')
  ]),
  page('learn', 'Learn: Linux → Docker → Kubernetes', [
    page('learn/11-security', 'Track 11: Security Deep Dive', [
      page('learn/11-security/07-capstone-project', '07 - Capstone Project')
    ]),
    page('learn/03-docker', 'Track 3: Docker With `docker compose` and **friends**')
  ])
];
const titles = buildPageTitles(tree, 'Backend Roadmap');
const t = (dir) => titles[`${dir}/README.md`];

test('a page opens with its topic, not its number', () => {
  assert.equal(t('backend/01-auth/00-fundamentals').title, 'Auth Fundamentals');
  assert.equal(t('backend/01-auth').title, 'Authentication and Authorization');
  assert.equal(t('learn/11-security/07-capstone-project').title.startsWith('Capstone Project'), true);
});

test('a lesson of a lecture course is named without its number too', () => {
  const lectures = buildPageTitles([
    page('system-design', 'System Design Interview Prep: From Requirements to Distributed Systems', [
      page('system-design/01-core', 'Track 01: Core Fundamentals', [page('system-design/01-core/08-latency', 'Lesson 08: Latency')])
    ])
  ], 'Backend Roadmap');
  assert.equal(lectures['system-design/01-core/08-latency/README.md'].title, 'Latency');
});

test('no two pages share a title', () => {
  const all = Object.values(titles).map((x) => x.title.toLowerCase());
  assert.equal(new Set(all).size, all.length);
});

test('a topic that is not unique is qualified by where it lives, nearest place first', () => {
  assert.equal(t('backend/01-auth/08-capstone-project').title, 'Capstone Project — Authentication and Authorization');
  assert.equal(t('backend/02-testing/08-capstone-project').title, 'Capstone Project — Testing and Code Quality');
});

test('the same track name in two curricula is told apart by the curriculum', () => {
  assert.equal(t('backend/09-security').title, 'Security Deep Dive — Backend Engineering');
  assert.equal(t('learn/11-security').title, 'Security Deep Dive — Linux to Cloud');
});

test('the site name follows the title only when the whole thing fits', () => {
  assert.equal(t('backend/01-auth/00-fundamentals').full, 'Auth Fundamentals · Backend Roadmap');
  const long = buildPageTitles([page('x', 'A title that is long enough to leave no room for the brand')], 'Backend Roadmap');
  assert.equal(long['x/README.md'].full, 'A title that is long enough to leave no room for the brand');
  for (const { full } of Object.values(titles)) assert.ok(full.length <= TITLE_MAX_LENGTH || !full.endsWith('Backend Roadmap'));
});

test('inline markdown in a heading does not leak into the title', () => {
  assert.equal(t('learn/03-docker').title, 'Docker With docker compose and friends');
});

test('a curriculum keeps its whole title', () => {
  assert.equal(t('backend').title, 'Backend Engineering: Fundamentals → Distributed Systems → System Design');
});

test('a long heading loses its last clause or list item in the title, never a word in the middle', () => {
  assert.equal(shortenTitle('JWT Deep Dive: Cryptographic Signatures, Vulnerabilities & Token Rotation'), 'JWT Deep Dive: Cryptographic Signatures, Vulnerabilities');
  assert.equal(shortenTitle('Business Logic Layer & Separation of Concerns: Clean Architecture & Unit of Work'), 'Business Logic Layer & Separation of Concerns');
  assert.equal(shortenTitle('Relational vs Non-Relational Databases: Storage Engine Architecture'), 'Relational vs Non-Relational Databases');
});

test('a title that fits is left alone, and so is one that no clause end can shorten', () => {
  assert.equal(shortenTitle('Auth Fundamentals'), 'Auth Fundamentals');
  const unbroken = 'An extraordinarily long heading without any clause end to cut it at all whatsoever';
  assert.equal(shortenTitle(unbroken), unbroken);
  assert.equal(shortenTitle('Short: ' + 'x'.repeat(70)), 'Short: ' + 'x'.repeat(70));
});

test('a cut never leaves an opened parenthesis behind', () => {
  const t = 'Designing the Order Service (Orders, Payments, Refunds & Notifications) Deep Dive Notes';
  assert.equal(shortenTitle(t).includes('(') ? shortenTitle(t).includes(')') : true, true);
});

test('two long headings that would be cut to the same name keep their whole names', () => {
  const long = (suffix) => `Distributed Transactions in Practice: Sagas, Outbox & Idempotency ${suffix}`;
  const both = buildPageTitles([
    page('x', 'X: Root', [page('x/01-a', `Module 01: ${long('One')}`), page('x/02-b', `Module 02: ${long('Two')}`)])
  ], 'Brand');
  assert.notEqual(both['x/01-a/README.md'].title, both['x/02-b/README.md'].title);
});

test('a lesson numbered like 0.4 or set off with a middle dot loses its number in the title too', () => {
  assert.equal(stripOrdinal('0.4 · Setting Up a Local SPARQL Triple Store'), 'Setting Up a Local SPARQL Triple Store');
  assert.equal(stripOrdinal('Lesson 7.1: Open World Assumption'), 'Open World Assumption');
  assert.equal(stripOrdinal('Module 05: HTTP Responses'), 'HTTP Responses');
  assert.equal(stripOrdinal('3 - Capstone Project'), 'Capstone Project');
  assert.equal(stripOrdinal('5 million users'), '5 million users');
});

test('a parenthetical that does not fit is dropped whole, not cut in the middle', () => {
  assert.equal(shortenTitle('GraphQL Advanced Patterns (Subscriptions, Relay Pagination, and Field Authorization)'), 'GraphQL Advanced Patterns');
});
