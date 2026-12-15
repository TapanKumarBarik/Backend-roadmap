# Game Puzzles and Winning Strategies

In a take-away game, players alternate removing a legal number of objects. The winning strategy depends on positions, not luck.

<!-- hero: method -->

**Track 09: Puzzles and Ways of Thinking · Lecture 63 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Classify positions by their future moves, then choose a move to a losing state..
> - **Useful model:** For standard Nim under normal play, a nonzero nim-sum means a winning move exists.
> - **Main risk:** Find a move that changes the position from winning to losing for the next player.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Classify positions by their future moves, then choose a move to a losing state.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/09-puzzles-and-ways-of-thinking/05-game-puzzles-and-winning-strategies.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Classify positions by their future moves, then choose a move to a losing state..** A position is winning if there exists a move to a losing position for the opponent; it is losing if every legal move leaves a winning position.

## A concrete situation

In a take-away game, players alternate removing a legal number of objects. The winning strategy depends on positions, not luck. A position is winning if there exists a move to a losing position for the opponent; it is losing if every legal move leaves a winning position. Work backward from terminal states. In impartial games such as Nim, the xor (nim-sum) of pile sizes identifies the winning positions under normal play.

```mermaid
flowchart TD
  A[Classify terminal states] --> B[Work backward through moves] --> C[Find move to losing state] --> D[Choose strategy]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const piles = [3, 4, 5];
const nimSum = piles.reduce((x, pile) => x ^ pile, 0);
console.log("nim-sum:", nimSum, "first player winning:", nimSum !== 0);
```

Verified output:

```text
nim-sum: 2 first player winning: true
```

Work backward from terminal states. In impartial games such as Nim, the xor (nim-sum) of pile sizes identifies the winning positions under normal play.

> [!model]
> For standard Nim under normal play, a nonzero nim-sum means a winning move exists.

> [!pitfall]
> **Common mistake:** A move that looks locally strong may leave an opponent a winning state; evaluate reachable positions. Find a move that changes the position from winning to losing for the next player.

## Applied design notes

### Why xor identifies Nim positions

For standard Nim, compute the bitwise XOR of all pile sizes. If the nim-sum is zero, every legal move makes it nonzero; if it is nonzero, there is a move that makes it zero. The strategy is to leave the opponent a zero nim-sum. For piles (3,4,5), the nim-sum is 3 XOR 4 XOR 5 = 2, so a winning move exists. Change a pile so its new size equals the XOR of the other piles; here reduce 5 to 3, giving piles (3,4,3) with XOR zero.

This result assumes normal play (the player taking the last object wins) and standard Nim rules. Misere play changes the ending strategy when all remaining heaps are size one. The general approach is to classify positions as winning or losing by their successor states; the XOR shortcut is a compact theorem for this specific game.

## Practice

**Scenario:** In a take-away game, players alternate removing a legal number of objects. The winning strategy depends on positions, not luck.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

For standard Nim under normal play, a nonzero nim-sum means a winning move exists. With optimal play under normal play, it is a losing position for the player to move.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What does a zero nim-sum mean in standard Nim?**
>
> With optimal play under normal play, it is a losing position for the player to move.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why work backward from terminal states?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Terminal outcomes anchor the winning/losing classification for earlier positions.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Position:** the central state or rule being studied here.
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

Continue with [next lesson](../06-river-crossings-and-state-space-search/README.md).

# Supplementary Study Notes

## Work backward from a losing position

In normal-play Nim, a position is losing for the player to move when every legal move gives the opponent a winning position. With heaps of sizes 3, 4, and 5, the nim-sum is `3 XOR 4 XOR 5 = 2`, so the position is winning. Reduce the heap of size 3 to 1: the new nim-sum is `1 XOR 4 XOR 5 = 0`. The opponent receives a zero nim-sum, and any move they make creates a nonzero nim-sum that can be returned to zero.

The strategy depends on the game rules: players alternate, every move reduces a heap, and taking the last object wins. If the last-object rule changes, the endgame analysis changes. For unfamiliar finite games, label terminal positions losing, then work backward: a position is winning if it has a move to a losing state, and losing if every move reaches a winning state. This classification is a proof when every move decreases a well-founded measure and the state graph is fully explored.

## Supplementary case: derive a strategy from small positions

For a take-away game where a player may remove 1, 2, or 3 objects and taking the last wins, zero objects is a losing position. Positions 1, 2, and 3 are winning because a player can take all remaining objects. Position 4 is losing because every move leaves 1, 2, or 3. Position 5 is winning by removing 1 and leaving 4. This pattern repeats: multiples of four are losing positions under these rules.

This can be proved by induction over positions. From a multiple of four, removing 1, 2, or 3 leaves a nonmultiple, which is winning for the next player. From a nonmultiple, choose a removal that leaves a multiple of four. The strategy depends on the legal move set and normal-play condition; if the maximum removal changes or the last move loses, the classification changes.

Game theory turns "what move feels good?" into a classification of reachable states.

## Cheat Sheet

> [!cheatsheet]
> Game Puzzles and Winning Strategies — Master Cheat Sheet
>
> ### Core terms
> - Classify positions by their future moves, then choose a move to a losing state
>
> ### Rule to remember
> Classify positions by their future moves, then choose a move to a losing state.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
