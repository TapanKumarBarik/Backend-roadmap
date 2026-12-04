import { SQL } from '../../config/code.js';
import { compareResults } from './sqlCompare.js';
import { runCypherQuery } from './cypherRunner.js';

/**
 * Judge a learner's Cypher query against the OpenAlex sample graph and expected table(s).
 * Returns the same shape as `judgeSql` so CodeProblemView renders results uniformly.
 */
export async function judgeCypher({ problem, query, run = runCypherQuery }) {
  const result = await run({ query });
  if (result.error) {
    return { loaded: result.error, line: null, stdout: '', results: [], ms: result.ms || 0, table: null, graph: null };
  }
  const expected = (problem.expected && problem.expected[0]) || { columns: [], rows: [] };
  const verdict = compareResults(result, expected, { orderMatters: !!problem.orderMatters });
  const results = [{ name: SQL.onExample, ok: verdict.ok, message: verdict.message }];
  return { loaded: null, line: null, stdout: '', results, ms: result.ms || 0, table: result, graph: result.graph || null };
}
