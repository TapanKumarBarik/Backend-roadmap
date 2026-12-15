# How to Attack a Puzzle

A puzzle feels opaque until the goal, legal moves, and useful information are written down clearly.

<!-- hero: method -->

**Track 09: Puzzles and Ways of Thinking · Lecture 58 of 65** · Prerequisites: the CS Core overview

> [!sixty]
> - **Core idea:** Clarify rules, model states, test small cases, then verify the solution..
> - **Useful model:** A trace is a proposed path; each transition still needs a legality check.
> - **Main risk:** Make the state and legal transitions explicit before searching for a clever shortcut.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Clarify rules, model states, test small cases, then verify the solution.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/09-puzzles-and-ways-of-thinking/00-how-to-attack-a-puzzle.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Clarify rules, model states, test small cases, then verify the solution..** Start by restating the goal and constraints.

## A concrete situation

A puzzle feels opaque until the goal, legal moves, and useful information are written down clearly. Start by restating the goal and constraints. Try tiny cases, draw a state representation, and look for what stays unchanged or moves monotonically. Keep a record of attempted states so a search does not repeat work. Verify the proposed answer against every constraint.

```mermaid
flowchart TD
  A[Restate goal and rules] --> B[Encode state and moves] --> C[Test small cases] --> D[Verify solution]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const states = ["start", "move A", "move B", "goal"];
console.log("states traced:", states.length - 1);
```

Verified output:

```text
states traced: 3
```

Try tiny cases, draw a state representation, and look for what stays unchanged or moves monotonically. Keep a record of attempted states so a search does not repeat work. Verify the proposed answer against every constraint.

> [!model]
> A trace is a proposed path; each transition still needs a legality check.

> [!pitfall]
> **Common mistake:** Jumping to a familiar trick before checking the exact rules can solve a different puzzle. Make the state and legal transitions explicit before searching for a clever shortcut.

## Applied design notes

### Model the puzzle before searching

A state representation should contain exactly the information needed to determine legal next moves. In a crossing puzzle, that might be which side each entity occupies and which side the boat is on. In a weighing puzzle, it may be each coin's possible identity and whether it is heavy or light. Two descriptions that lead to the same future choices can often be treated as one state.

Try the smallest cases and keep a trace. If the goal is a shortest sequence and every move has equal cost, breadth-first search is a natural method. If only reachability matters, depth-first search may use less queue space. In either case, reject illegal states and record visited states to avoid loops. A solution is not complete until every transition in its path is legal and the terminal state matches the requested goal.

## Practice

**Scenario:** A puzzle feels opaque until the goal, legal moves, and useful information are written down clearly.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

A trace is a proposed path; each transition still needs a legality check. Restate the goal and rules, then represent a small state and legal moves.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What should you do before guessing a puzzle solution?**
>
> Restate the goal and rules, then represent a small state and legal moves.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why record explored states?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. To avoid repeating work and to make a systematic search auditable.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **State:** the central state or rule being studied here.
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

Continue with [next lesson](../01-invariants-and-parity/README.md).

# Supplementary Study Notes

## Reduce search with symmetry and a ledger

In a puzzle with interchangeable objects, label states canonically so that swapping equivalent objects does not create duplicate work. Record the state, its predecessor, the move, and the depth. A breadth-first search then finds a shortest solution when every move has equal cost. For small puzzles, listing legal states often reveals that some positions are unreachable or that a symmetry maps one half of the search onto the other.

Before searching, write the rules as a legality test and verify them against the start and goal. A program that encodes a wrong rule can produce a tidy but irrelevant answer. Check one or two successors by hand, make each move reversible when the puzzle rules say it should be, and use an invariant to prune impossible states. Separate the proof that a solution is legal from the proof that no shorter solution exists; BFS provides the latter only when its queue and visited-state logic are correct.

## Supplementary strategy: keep a search ledger

Write a state in a compact, unambiguous form and list legal successors in a fixed order. A ledger can record state, predecessor, move used, and depth. This makes it possible to reconstruct a solution and inspect why a tempting move was rejected. For small puzzles, draw the full state graph; it often exposes symmetry or an invariant immediately.

Symmetry can reduce work. If swapping two identical objects leaves every rule unchanged, equivalent states need not be explored separately. But only quotient states by a symmetry after proving that legal moves and goal conditions are preserved. Otherwise a compressed state may merge cases with different futures.

A practical sequence is: clarify rules; model state; solve the smallest version; search or derive an invariant; verify a candidate path; test boundary cases. If the puzzle is probabilistic, also specify the random process and what information is observed.

## Cheat Sheet

> [!cheatsheet]
> How to Attack a Puzzle — Master Cheat Sheet
>
> ### Core terms
> - Clarify rules, model states, test small cases, then verify the solution
>
> ### Rule to remember
> Clarify rules, model states, test small cases, then verify the solution.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
