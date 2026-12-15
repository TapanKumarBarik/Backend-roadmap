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

## Select a graph representation by workload

An adjacency list stores each vertex's neighbors and uses space proportional to vertices plus edges. It suits sparse graphs and supports iterating a vertex's outgoing edges efficiently. An adjacency matrix uses one cell per possible pair and takes quadratic space, but answers whether a particular edge exists in constant time. Choose based on graph density and operations rather than calling one representation universally faster.

Directed edges represent one-way relationships such as “depends on.” Undirected edges represent symmetric relationships such as “is connected to.” A weighted graph associates a cost or distance with edges. Parallel edges and self-loops may or may not be allowed by the problem, so make those assumptions explicit before counting paths or cycles.

### Count paths without confusing walks and simple paths

A walk may revisit vertices and edges; a trail avoids repeated edges; a simple path avoids repeated vertices. In a graph with cycles, the number of walks between two vertices can be infinite if arbitrary length is allowed. Many interview problems ask for simple paths, but counting them can be much harder than finding one shortest path. Clarify length limits and repetition rules first.

For a directed acyclic graph, topological order allows dynamic programming: process vertices so every predecessor's count is known before updating a successor. Initialize the source count to one and propagate counts along outgoing edges. In cyclic graphs, this method does not apply directly because paths can depend on previously revisited state; detect cycles or expand the state with a bounded path length.

### Connect traversal to reachability

Breadth-first search explores by distance in an unweighted graph, so the first discovered distance is shortest in number of edges. Depth-first search explores a branch deeply and is useful for cycle detection and connected components. Both run in `O(V+E)` with adjacency lists when each vertex and edge is processed a bounded number of times.

For weighted nonnegative edges, Dijkstra's algorithm finds shortest distances using a priority queue. Negative weights require different reasoning, and a reachable negative cycle can make a shortest walk undefined. The graph's weight assumptions determine which algorithm is valid. In all cases, track visited or finalized state carefully so repeated edges do not create duplicate work or corrupt counts.

### Use a topological order to count paths

In a directed acyclic graph, initialize `ways[source]=1` and all other counts to zero. Process vertices in topological order; for each edge u→v, add `ways[u]` to `ways[v]`. Every path to u is then counted before its contribution is sent to v. The method runs in `O(V+E)` and can count paths without enumerating them individually, which may be exponentially many.

If the graph contains a cycle, the number of walks may be infinite and a topological order does not exist. If the question restricts path length, add the remaining length to the dynamic-programming state. If it asks for simple paths, tracking visited vertices can make the state space much larger. State which object is being counted: paths, walks, or bounded walks.

### Model real dependencies carefully

Build-system dependencies, course prerequisites, and task schedules are directed graphs. A topological sort is possible exactly when the directed graph is acyclic. If no ordering exists, a cycle identifies a circular dependency. Enumerating all valid orders is a different and generally harder counting problem than finding one topological order.

For an undirected graph, connected components partition vertices by reachability. A spanning tree connects all vertices without cycles and has V−1 edges when the graph is connected. These properties provide consistency checks when implementing traversals and counting structures.

### Count spanning trees with a structural argument

A tree is connected and acyclic. Removing any edge disconnects it, and adding an edge between two vertices already connected by a path creates a cycle. These properties characterize a tree and support common proofs. A connected undirected graph on V vertices needs at least V−1 edges; a tree has exactly V−1 because each added vertex must connect once without introducing a cycle.

To build a spanning tree, run DFS or BFS and record the edge that first discovers each vertex. The recorded edges connect every reachable vertex and contain no cycle because each new edge reaches an undiscovered vertex. If the graph is disconnected, the same process yields a spanning forest, one tree per component.

### Distinguish shortest path from path count

BFS finds one shortest path in an unweighted graph, but counting all shortest paths requires tracking how many ways reach each vertex at its minimum distance. When another edge reaches a vertex at the same shortest distance, add the predecessor's path count; a longer route does not contribute. This combines graph traversal with dynamic programming.

In a graph with cycles, path counts can be large, so use arbitrary precision or a stated modulus if the problem requires it. The algorithm and arithmetic model should match whether the question asks for one route, distance, or number of optimal routes.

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

## Next

Continue with [next lesson](../06-modular-arithmetic-and-number-theory-basics/README.md).
