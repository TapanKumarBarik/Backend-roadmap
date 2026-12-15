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

## Turn an open-ended prompt into a model

Before calculating, restate the puzzle in precise terms. What objects exist? What actions are allowed? What counts as success? Are choices random, adversarial, or under your control? Are objects distinguishable, and can an action be repeated? Many puzzles become easy once an ambiguous sentence is converted into a small state space with clear rules.

Try the smallest cases by hand and record them in a table. Small cases can reveal a pattern, a missing condition, or a counterexample to a guessed rule. Then ask what would prove the pattern for every size. A pattern is a conjecture; a proof explains why every allowed case follows. If the puzzle asks for a strategy, test it against an opponent choosing the most difficult legal response.

### Choose a representation that exposes structure

Use a state graph when each legal move transitions from one state to another. Use a parity argument when moves preserve or flip an even/odd property. Use a counting argument when every outcome belongs to a finite sample space. Use a recurrence when a solution reduces to smaller instances. The representation should make legal transitions and the goal easy to state.

For a weighing puzzle, represent each coin hypothesis as a candidate state, including whether it may be heavy or light. For a river crossing, encode the side of the river for every person and object. For a game, identify whose turn it is and whether a position is winning or losing. Writing the state prevents intuition from skipping possibilities.

### Check completeness and optimality

A strategy is correct only if it handles every possible observation, not just the branch you expect. Draw a decision tree and label outcomes. For an optimization puzzle, first prove a lower bound on how many actions any solution needs, then give a strategy that meets it. Matching the bound proves optimality. If you only show a working strategy, you have established feasibility, not that it is best.

Before presenting the answer, test edge cases and verify that every branch terminates. State why no cases were omitted. A clear explanation can be concise after the reasoning is complete, but clarity depends on naming assumptions and showing the invariant or count that makes the result unavoidable.

### Use a disciplined search when insight stalls

For a finite puzzle, enumerate states in a consistent order and record which have already been visited. Store a predecessor and the move used to reach each state. This guarantees that you do not repeat the same reasoning from an equivalent position and lets you reconstruct a solution path. If the puzzle asks for the fewest moves and all moves have equal cost, breadth-first search gives a shortest path.

Before coding, estimate the state-space size. If n items each have two locations, there are at most `2^n` configurations before invalid states are removed. Add turn, resource, or history information only when it affects future legal moves. A compact but complete state representation prevents both unnecessary search and incorrect merging of distinct situations.

If search finds no solution, determine whether the graph was exhausted or a depth limit merely stopped exploration. A timeout or resource cap is not proof of impossibility. For a large space, look for symmetry, an invariant, or a lower bound that can prune branches while preserving completeness.

### Explain the search in a human-checkable way

After finding a path, translate encoded states into a sequence of actions and verify each transition under the original rules. A program's output is evidence only after the model and implementation have been checked. For a proof of impossibility, show that the complete state space was explored or supply a structural argument such as an invariant; a search that silently prunes possible states cannot justify “no solution.”

When two states are symmetric, canonicalize them only if the symmetry preserves legal moves and goal status. For example, swapping two identical objects may give equivalent states, while swapping labeled people may not. Incorrect symmetry reduction can discard the only valid route.

### Separate discovery from explanation

Exploration can be messy: test examples, run a solver, or make a table. The final explanation should state the model, the key observation, and why it covers every possibility. A concise proof is easier to trust when it identifies the exact invariant or completeness argument instead of presenting only the answer.

### Make a lower bound match the allowed actions

If a puzzle asks for a minimum number of weighings, moves, or questions, ask what one action can distinguish. A balance scale has three outcomes; a yes/no question has two; a move may change only a local part of the state. The maximum information per action gives a lower bound, while physical constraints may force more actions. Pair that bound with a construction to prove optimality.

For a path puzzle, a lower bound can come from distance: if each move changes a coordinate by at most one and the target differs by d, at least d moves are needed. If a proposed path uses exactly d, it is shortest. For a resource puzzle, count how many units must cross and the capacity per trip. Make the bound use only facts every solution must obey.

### State what would falsify your approach

Before committing to a strategy, identify one case where it might fail: a repeated state, asymmetric move, hidden dependency, or boundary condition. Try that case explicitly. A method that survives targeted counterexamples is easier to prove, and any failure usually points to the missing state or assumption.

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

## Next

Continue with [next lesson](../01-invariants-and-parity/README.md).
