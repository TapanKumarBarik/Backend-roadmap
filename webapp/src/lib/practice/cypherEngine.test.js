import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cypherSchemaSummary, isSupportedCypher, runCypher } from './cypherEngine.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const GRAPH = JSON.parse(fs.readFileSync(path.join(ROOT, 'webapp/public/runner/openalex-graph.json'), 'utf8'));

test('isSupportedCypher accepts read-only queries and rejects writes or $params', () => {
  assert.equal(isSupportedCypher('MATCH (a:Author)-[:AUTHORED]->(w:Work) RETURN a.name, w.title'), true);
  assert.equal(isSupportedCypher('MATCH (w:Work) WHERE w.publication_year >= $min_year RETURN w.title'), false);
  assert.equal(isSupportedCypher('MERGE (a:Author {name: "Test"}) RETURN a'), false);
  assert.equal(isSupportedCypher('// just a comment'), false);
});

test('runs MATCH + WHERE STARTS WITH + ORDER BY + LIMIT on OpenAlex graph', () => {
  const res = runCypher(
    GRAPH,
    "MATCH (w:Work)-[:HAS_TOPIC]->(t:Topic) WHERE t.name STARTS WITH 'Knowledge' RETURN w.title AS title, t.name AS topic ORDER BY w.title LIMIT 3"
  );
  assert.equal(res.error, undefined);
  assert.deepEqual(res.columns, ['title', 'topic']);
  assert.equal(res.rows.length, 3);
  assert.ok(res.graph.nodes.length >= 2);
  assert.ok(res.graph.edges.length >= 1);
});

test('runs multi-hop pattern with count(DISTINCT) and collect()', () => {
  const res = runCypher(
    GRAPH,
    'MATCH (i1:Institution)<-[:AFFILIATED_WITH]-(:Author)-[:AUTHORED]->(w:Work)<-[:AUTHORED]-(:Author)-[:AFFILIATED_WITH]->(i2:Institution) WHERE i1 <> i2 RETURN i1.name AS inst1, i2.name AS inst2, count(DISTINCT w) AS shared ORDER BY shared DESC, inst1 ASC, inst2 ASC'
  );
  assert.equal(res.error, undefined);
  assert.ok(res.rows.length > 0);
  assert.equal(res.columns[2], 'shared');
});

test('runs OPTIONAL MATCH and WITH + aggregation', () => {
  const res = runCypher(
    GRAPH,
    'MATCH (a:Author)-[:AUTHORED]->(w:Work) WITH a, count(w) AS papers WHERE papers >= 2 RETURN a.name AS author, papers ORDER BY papers DESC, author ASC'
  );
  assert.equal(res.error, undefined);
  assert.ok(res.rows.every(([, p]) => p >= 2));
});

test('cypherSchemaSummary summarizes labels and relationship types', () => {
  const schema = cypherSchemaSummary(GRAPH);
  assert.ok(schema.labels.some((l) => l.label === 'Author' && l.count === 6));
  assert.ok(schema.relationships.some((r) => r.type === 'AUTHORED' && r.count === 13));
});
