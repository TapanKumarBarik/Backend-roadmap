# River Crossings and State-Space Search

A boat transports people and items under constraints; the puzzle asks whether a safe sequence of crossings reaches the goal.

<!-- hero: method -->

**Track 09: Puzzles and Ways of Thinking · Lecture 64 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Encode states and legal moves precisely.
> - **Useful model:** This toy trace represents a path; a solver also needs to generate and validate all possible transitions.
> - **Main risk:** State-space search is systematic enumeration under a transition rule.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  use visited tracking and reconstruct the path.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/09-puzzles-and-ways-of-thinking/06-river-crossings-and-state-space-search.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Encode states and legal moves precisely.** Represent a state with the boat side and which entities are on each bank.

## A concrete situation

A boat transports people and items under constraints; the puzzle asks whether a safe sequence of crossings reaches the goal. Represent a state with the boat side and which entities are on each bank. Define legal transitions and reject states that violate safety constraints. Breadth-first search finds a shortest solution when each crossing has equal cost. Track visited states so cycles do not cause infinite exploration, and retain predecessor links to reconstruct the path.

```mermaid
flowchart TD
  A[Encode current state] --> B[Generate legal moves] --> C[Reject unsafe or visited states] --> D[BFS and reconstruct path]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const states = ["start", "cross", "return", "cross", "goal"];
const visited = new Set(states);
console.log("path steps:", states.length - 1, "unique states:", visited.size);
```

Verified output:

```text
path steps: 4 unique states: 4
```

Define legal transitions and reject states that violate safety constraints. Breadth-first search finds a shortest solution when each crossing has equal cost. Track visited states so cycles do not cause infinite exploration, and retain predecessor links to reconstruct the path.

> [!model]
> This toy trace represents a path; a solver also needs to generate and validate all possible transitions.

> [!pitfall]
> **Common mistake:** Searching without visited-state tracking can loop forever by undoing moves. State-space search is systematic enumeration under a transition rule.

## Applied design notes

### Search without revisiting states

Breadth-first search uses a queue. Start with the initial state, remove the oldest state, generate its legal successors, and enqueue any state not seen before. Store a predecessor pointer when first discovering a state. When the goal is found, follow predecessor links backward and reverse the result to reconstruct a shortest path. With a finite state space, visited tracking prevents cycling between a state and its reverse.

A robust solver separates three functions: encode state, generate candidate moves, and validate safety. Test the legality function on hand-selected unsafe states before running the search. If crossings have different costs, ordinary BFS no longer guarantees the least-cost solution; use Dijkstra's algorithm for nonnegative costs. A state encoding that omits boat location can merge states with different legal moves and produce an invalid path. Correct state design is therefore as important as the traversal algorithm.

## Encode the river puzzle as a graph

Represent a state by the river side of each person and object plus the boat side. With four entities, there are at most 16 binary configurations, though many are unsafe or unreachable. A legal transition moves the boat and one permitted passenger or object. A state is safe only if no forbidden pair is left together without its supervisor. Search begins at the initial state and explores only transitions that remain safe.

Breadth-first search finds a path with the fewest crossings when every crossing has equal cost. Mark each discovered state as visited, store its predecessor, and stop when the goal is reached. Following predecessor links backward reconstructs the solution. If crossings have different costs, use a shortest-path algorithm such as Dijkstra rather than ordinary BFS.

### Separate state validity from move generation

First define which configurations are valid. Then define candidate moves and reject those that violate safety, move the boat incorrectly, or carry too many passengers. Keeping these checks separate makes the model easier to test. A generated neighbor should differ from the current state only in the entities that actually cross the river.

State encoding can be compact, such as a bit mask, but write a human-readable formatter for debugging. Print each state and move in the reconstructed path; this reveals an invalid transition much faster than inspecting a sequence of integers. Test boundary states where the boat is alone, a forbidden pair is together, or everyone has crossed.

### Search-state design beyond the classic puzzle

The same method models a robot navigating rooms, a scheduler assigning tasks, or a deployment planner moving services through stages. Include enough information in the state to determine legal future moves. If fuel, time, keys, or resources affect which moves are possible, they must be part of the state. Omitting relevant history can merge states that have different futures and produce an invalid solution.

The reverse issue is carrying too much state. If a detail does not affect future legal moves or the goal, it may not belong in the search key. State design is therefore a modeling decision: preserve the information needed for correctness while avoiding duplicate representations of the same situation.

### Prove the search result is shortest

Breadth-first search processes states in nondecreasing distance from the start. When it first discovers the goal, no shorter path can exist because every state at a smaller depth has already been explored. This proof relies on all transitions having equal cost. If one crossing takes longer than another, a path with fewer edges may have greater total cost, so use a weighted shortest-path algorithm.

Store predecessor links when enqueuing a state, not when dequeuing duplicates. Marking visited at enqueue time prevents the same state from entering the queue repeatedly. If transitions are directed, do not assume the reverse move is legal; generate neighbors from the current state's rules.

### Validate the model before trusting the path

Write tests for state encoding and safety independently of the search. Encode a state, decode it, and check that the round trip preserves every entity's side. Enumerate all possible states for a small puzzle and verify that the safety predicate matches the written rule. Then inspect each edge to ensure it represents one legal move.

A solver can return a path that is shortest in an incorrectly modeled graph. Print each state in human terms and validate the transition sequence manually for a small case. This separates search correctness from model correctness.

### Improve search when the state space grows

If every move has unit cost but the graph is large, bidirectional BFS can search forward from the start and backward from the goal until the frontiers meet, often reducing explored depth. This requires generating valid reverse transitions. A* search uses a heuristic lower bound on remaining cost; it finds an optimal path when the heuristic is admissible and the implementation handles inconsistent heuristics correctly.

For a classic small crossing puzzle, ordinary BFS is clearer and more than fast enough. Advanced search is useful when it solves a real state-space problem, not as decoration. Measure the number of visited states and memory use before optimizing.

### Preserve enough information in the visited key

If a traveler carries a resource that changes after each move, that resource level belongs in the state even when everyone is on the same river bank. Two configurations with identical positions but different fuel or keys have different future options. A visited set that ignores the resource can discard a valid path.

Conversely, move history usually does not need to be stored if future legality depends only on the current configuration. This property is called the Markov-style state assumption: the current state contains all information needed to determine successors and goals.

## Practice

**Scenario:** A boat transports people and items under constraints; the puzzle asks whether a safe sequence of crossings reaches the goal.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

This toy trace represents a path; a solver also needs to generate and validate all possible transitions. BFS explores states in nondecreasing number of moves.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Why is BFS suitable for shortest crossing count when all crossings cost the same?**
>
> BFS explores states in nondecreasing number of moves.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What is the role of the visited set?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. It prevents revisiting already explored states and getting stuck in cycles.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **State encoding:** the central state or rule being studied here.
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

## Encode legal states before running BFS

For a river puzzle, encode which side holds each item and the boat. With n binary item positions and one boat bit, there are at most 2^(n+1) raw states. Define a safety predicate that rejects any state where an unattended predator can eat its prey. A transition moves the boat and either no passenger or one passenger; accept it only if the resulting state passes the safety test.

BFS starts from the initial state, marks each state when it is enqueued, and stores a predecessor for reconstruction. Marking at enqueue time prevents duplicate queue entries through different routes. When every crossing has equal cost, the first goal removed from the queue has a shortest crossing sequence. If moves have different costs, use an appropriate weighted shortest-path algorithm instead. Test the state encoder on a few hand-built configurations before trusting the result, especially the boat-side bit and the definition of "unattended."

## Supplementary case: state-space complexity

If a puzzle has n binary entities plus a boat-side bit, there are at most 2^(n+1) encoded states before illegal states are removed. BFS visits each reachable state once and considers its legal transitions, giving O(V+E) time and space for the explored graph. For a small crossing puzzle this is tiny; for planning problems with many objects, the state space grows exponentially.

State pruning can help when constraints rule out many configurations. A heuristic search can prioritize promising states for a large problem, but it no longer guarantees a shortest path unless its heuristic satisfies appropriate conditions. If all moves have equal cost and shortest path is required, BFS remains the reliable baseline. If moves have different costs, use a cost-aware search.

Keep predecessor pointers rather than copying an entire path into every queue entry. This uses less memory and reconstructs the final route once the goal is found. Test whether the goal is reachable before trying to reconstruct a path.

## Cheat Sheet

> [!cheatsheet]
> River Crossings and State-Space Search — Master Cheat Sheet
>
> ### Core terms
> - Encode states and legal moves precisely
> - use visited tracking and reconstruct the path
>
> ### Rule to remember
> Encode states and legal moves precisely; use visited tracking and reconstruct the path.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.

## Next

Continue with [next lesson](../07-estimation-puzzles/README.md).
