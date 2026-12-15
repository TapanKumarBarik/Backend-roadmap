# Invariants and Parity

A board puzzle allows moves that change several tiles. An invariant can prove that a target arrangement is unreachable.

<!-- hero: method -->

**Track 09: Puzzles and Ways of Thinking · Lecture 59 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Prove the invariant holds for all moves before using it to rule out a state..
> - **Useful model:** If every move changes a quantity by an even number, its parity is invariant.
> - **Main risk:** The proof depends on the move set; add a move that changes the value by an odd number and the invariant may fail.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Prove the invariant holds for all moves before using it to rule out a state.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/09-puzzles-and-ways-of-thinking/01-invariants-and-parity.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Prove the invariant holds for all moves before using it to rule out a state..** An invariant is a property unchanged by every legal move.

## A concrete situation

A board puzzle allows moves that change several tiles. An invariant can prove that a target arrangement is unreachable. An invariant is a property unchanged by every legal move. Parity tracks even or odd counts and often survives transformations that alter raw values. To use one, define the property, prove each legal move preserves it, and compare the initial and target states. If they differ, no legal path exists.

```mermaid
flowchart TD
  A[Initial state] --> B[Every move preserves invariant] --> C[Reachable states keep value] --> D[Compare target value]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const moveChanges = [2, 4, 6];
console.log("all changes even:", moveChanges.every(n => n % 2 === 0));
```

Verified output:

```text
all changes even: true
```

Parity tracks even or odd counts and often survives transformations that alter raw values. To use one, define the property, prove each legal move preserves it, and compare the initial and target states. If they differ, no legal path exists.

> [!model]
> If every move changes a quantity by an even number, its parity is invariant.

> [!pitfall]
> **Common mistake:** Observing the same parity in a few examples is not proof; verify every allowed move. The proof depends on the move set; add a move that changes the value by an odd number and the invariant may fail.

## Applied design notes

### Prove preservation one move at a time

Suppose a move flips exactly two tiles. The number of dark tiles may change by 0 or 2, but its parity remains the same. If a target board has the opposite parity from the start, no sequence of such moves can reach it. The proof has two parts: establish the initial parity, and verify every legal move preserves it. A single legal move that flips one tile invalidates the argument.

Parity is one invariant; sums modulo m, color classes, connected components, and counts of a particular piece can also remain unchanged. An invariant rules out states but may not prove that every state with the same invariant is reachable. To prove sufficiency, a separate construction or search argument may be needed. This distinction is important: necessary conditions filter possibilities; they are not automatically a complete characterization.

## Practice

**Scenario:** A board puzzle allows moves that change several tiles. An invariant can prove that a target arrangement is unreachable.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

If every move changes a quantity by an even number, its parity is invariant. Show that every legal move preserves parity, then show the target has different parity from the start.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **How can parity prove a target state impossible?**
>
> Show that every legal move preserves parity, then show the target has different parity from the start.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What are the two steps needed to use an invariant?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Prove preservation by each move and compare the invariant at start and target.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Invariant:** the central state or rule being studied here.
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

Continue with [next lesson](../02-weighing-and-coin-puzzles/README.md).

# Supplementary Study Notes

## Find a quantity that moves predictably

For a checkerboard tiling puzzle, color squares black and white. Every domino covering two adjacent squares covers one of each color. If removing two squares leaves unequal color counts, no arrangement of dominoes can cover the remainder. The argument does not try every placement; it shows that each legal move preserves a counting property that the goal would need.

In a parity puzzle, track a value modulo 2 rather than its full magnitude. If every allowed move changes a count by an even amount, its parity is invariant. Compare the start and target: different parity proves the target is unreachable. The invariant must be preserved by every legal move, not merely by a few examples. When a candidate fails, try a different representation such as color counts, sum modulo m, permutation parity, or a graph connectivity property.

## Supplementary example: chessboard coloring

Color a checkerboard black and white. A legal move of a rook can change square color, while a legal move of a knight always changes color. If a puzzle uses a set of moves that preserve a parity property, compare the start and goal before trying a long sequence. For a domino covering puzzle, each domino covers one black and one white square; if a removed pair of squares are both black, the remaining board has unequal color counts and cannot be tiled by dominoes.

The proof works because every legal tile covers one of each color, so a complete tiling requires equal counts. It does not depend on searching every arrangement. The invariant is the difference between black and white squares, which each domino changes by zero. To use a different coloring or move set, prove the preservation property from the rules rather than relying on visual intuition.

An invariant can rule out a solution efficiently, but finding a matching invariant may take experimentation with small cases.

## Cheat Sheet

> [!cheatsheet]
> Invariants and Parity — Master Cheat Sheet
>
> ### Core terms
> - Prove the invariant holds for all moves before using it to rule out a state
>
> ### Rule to remember
> Prove the invariant holds for all moves before using it to rule out a state.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
