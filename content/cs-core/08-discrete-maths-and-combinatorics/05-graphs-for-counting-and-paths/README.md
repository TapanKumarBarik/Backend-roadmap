# Graphs for Counting and Paths

A network can be modeled as vertices and edges so reachability, routes, and dependencies become graph questions.

<!-- hero: maths -->

**Track 08: Discrete Maths and Combinatorics · Lecture 55 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Model relationships as a graph, then select traversal based on weights and direction..
> - **Useful model:** The graph is undirected only if both directions are considered; here the count is simply over listed endpoints and edges.
> - **Main risk:** Choose graph representation and algorithm from edge direction, weights, and the question being asked.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Model relationships as a graph, then select traversal based on weights and direction.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/08-discrete-maths-and-combinatorics/05-graphs-for-counting-and-paths.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Model relationships as a graph, then select traversal based on weights and direction..** A graph G=(V,E) has vertices and edges; edges may be directed or undirected and weighted or unweighted.

## A concrete situation

A network can be modeled as vertices and edges so reachability, routes, and dependencies become graph questions. A graph G=(V,E) has vertices and edges; edges may be directed or undirected and weighted or unweighted. A path follows adjacent edges. Trees are connected acyclic graphs; a graph with n vertices and no cycles can have at most n−1 edges. BFS finds shortest paths by edge count in an unweighted graph; DFS explores structure and connectivity.

```mermaid
flowchart TD
  A[Model vertices and edges] --> B{Unweighted shortest path?}
  B -->|yes| C[BFS]
  B -->|no or explore| D[Choose suitable traversal]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const edges = [["A","B"],["A","C"],["B","D"],["C","D"]];
console.log("vertices:", new Set(edges.flat()).size, "edges:", edges.length);
```

Verified output:

```text
vertices: 4 edges: 4
```

A path follows adjacent edges. Trees are connected acyclic graphs; a graph with n vertices and no cycles can have at most n−1 edges. BFS finds shortest paths by edge count in an unweighted graph; DFS explores structure and connectivity.

> [!model]
> The graph is undirected only if both directions are considered; here the count is simply over listed endpoints and edges.

> [!pitfall]
> **Common mistake:** A shortest path by number of edges is not necessarily the minimum-weight path. Choose graph representation and algorithm from edge direction, weights, and the question being asked.

## Applied design notes

### Choose the graph and traversal for the question

A route network can be a weighted directed graph if travel times differ by direction. A dependency graph can be directed, where an edge A -> B means A must finish before B. A friendship graph may be undirected. The representation should preserve the relationship the question asks about.

BFS explores vertices by distance in number of edges, so it gives a shortest unweighted path in O(V+E) with adjacency lists. DFS can visit all reachable vertices and detect structure, but the first route it finds is not necessarily shortest. For nonnegative edge weights, Dijkstra's algorithm is appropriate; negative weights need other methods and cycle analysis. A tree on n vertices has n-1 edges, but a connected graph with exactly n-1 edges is a tree only when it is also acyclic (equivalently, connected and n-1 edges). Make assumptions visible before applying a familiar algorithm.

## Practice

**Scenario:** A network can be modeled as vertices and edges so reachability, routes, and dependencies become graph questions.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The graph is undirected only if both directions are considered; here the count is simply over listed endpoints and edges. Breadth-first search, because it explores vertices in increasing distance by edge count.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Which algorithm finds an unweighted shortest path?**
>
> Breadth-first search, because it explores vertices in increasing distance by edge count.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What defines a tree?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. A connected acyclic graph.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Vertex:** the central state or rule being studied here.
- **Invariant:** a condition that must remain true across every valid transition.
- **Interleaving:** the order in which concurrent actions take effect.

## Practice problems

1. Construct a minimal trace that demonstrates the failure described above.
2. Change one assumption and explain whether the rule still guarantees correctness.
3. Explain the tradeoff to a teammate in three sentences.

## Further reading & sources

- [OSTEP: Operating Systems—Three Easy Pieces](https://ocw.mit.edu/courses/6-042j-mathematics-for-computer-science-spring-2015/)
- [Track overview](../README.md)

## Next

Continue with [next lesson](../06-modular-arithmetic-and-number-theory-basics/README.md).

# Supplementary Study Notes

## Pick traversal from the question

In an unweighted graph, breadth-first search explores all vertices one edge away, then two edges away, and so on. The first time it reaches a vertex is therefore along a path with the fewest edges. With adjacency lists, visiting all vertices and edges takes O(V+E) time. Record a parent when enqueueing a vertex; following parent links reconstructs the path.

If edges have nonnegative weights, breadth-first search minimizes edge count, not total weight. Dijkstra's algorithm uses accumulated distance and a priority queue to select the smallest tentative distance. Negative weights require a different method and may introduce negative cycles that make a shortest path undefined. For build dependencies, use a directed acyclic graph and topological ordering; if Kahn's algorithm stops before removing every vertex, a cycle prevents a valid order. State whether edges are directed and weighted before selecting an algorithm.

## Supplementary case: topological order and cycles

A directed acyclic graph (DAG) can represent build dependencies. If A -> B means A must build before B, a topological order lists each prerequisite before its dependent. Kahn's algorithm repeatedly removes a zero-indegree vertex; if vertices remain but none has indegree zero, the remaining dependency graph contains a cycle. Depth-first search can detect a back edge that points to an ancestor in the active recursion stack.

Adjacency lists use O(V+E) space and are efficient for sparse graphs. An adjacency matrix uses O(V^2) space but checks whether one edge exists in O(1), which can suit dense small graphs. BFS on an unweighted graph uses a queue and marks visited when enqueuing to avoid duplicate work. If weights are present, choose an algorithm whose assumptions match them; Dijkstra's method requires nonnegative edge weights.

When modeling a problem, decide whether duplicate edges matter and whether direction is meaningful. These details affect both algorithm correctness and the count of paths.

## Cheat Sheet

> [!cheatsheet]
> Graphs for Counting and Paths — Master Cheat Sheet
>
> ### Core terms
> - Model relationships as a graph, then select traversal based on weights and direction
>
> ### Rule to remember
> Model relationships as a graph, then select traversal based on weights and direction.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
