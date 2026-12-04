import { cypherSchemaSummary, runCypher } from './cypherEngine.js';

let graphPromise = null;

/** Load and cache the OpenAlex sample graph once per session. */
export function loadOpenAlexGraph() {
  if (!graphPromise) {
    graphPromise = fetch('/runner/openalex-graph.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      });
  }
  return graphPromise;
}

/** Run a read-only Cypher query against the OpenAlex sample graph (or a custom graph). */
export async function runCypherQuery({ query, graph = null, maxRows = 200 }) {
  const target = graph || await loadOpenAlexGraph();
  return runCypher(target, query, { maxRows });
}

export async function loadCypherSchema(graph = null) {
  const target = graph || await loadOpenAlexGraph();
  return cypherSchemaSummary(target);
}
