# Weighing and Coin Puzzles

A balance scale gives three outcomes: left side heavier, right side heavier, or balance. Efficient strategies use all three outcomes.

<!-- hero: method -->

**Track 09: Puzzles and Ways of Thinking · Lecture 60 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Count possible measurement outcomes, then construct and verify a branching strategy..
> - **Useful model:** This is an upper bound on distinguishable patterns; feasible weighing designs also require consistent assignments.
> - **Main risk:** Each measurement has three outcomes, so plan a decision tree with no ambiguous leaves.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Count possible measurement outcomes, then construct and verify a branching strategy.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/09-puzzles-and-ways-of-thinking/02-weighing-and-coin-puzzles.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Count possible measurement outcomes, then construct and verify a branching strategy..** With n weighings, a balance scale has at most 3^n outcome sequences.

## A concrete situation

A balance scale gives three outcomes: left side heavier, right side heavier, or balance. Efficient strategies use all three outcomes. With n weighings, a balance scale has at most 3^n outcome sequences. That is an information bound, not a complete strategy: the possible coin states and whether the odd coin is heavier or lighter must fit the outcome codes. Design each weighing to divide candidates into balanced groups and interpret every branch.

```mermaid
flowchart TD
  A[Candidate coin states] --> B[Choose balanced weighing] --> C{Left, right, or balance?}
  C --> D[Follow branch] --> E[Identify coin and direction]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const weighings = 3;
console.log("maximum outcome patterns:", 3 ** weighings);
```

Verified output:

```text
maximum outcome patterns: 27
```

That is an information bound, not a complete strategy: the possible coin states and whether the odd coin is heavier or lighter must fit the outcome codes. Design each weighing to divide candidates into balanced groups and interpret every branch.

> [!model]
> This is an upper bound on distinguishable patterns; feasible weighing designs also require consistent assignments.

> [!pitfall]
> **Common mistake:** A weighing plan that identifies the coin but not whether it is heavy or light has not solved the full problem. Each measurement has three outcomes, so plan a decision tree with no ambiguous leaves.

## Applied design notes

### Turn weighings into outcome codes

A balance scale has three outcomes: left-heavy, right-heavy, or balance. With n weighings there are at most 3^n outcome sequences, so three weighings distinguish at most 27 cases in an ideal information model. A coin puzzle may have twice as many candidate states as coins if the odd coin could be heavier or lighter. The strategy must identify both the coin and the direction.

Assign each candidate coin a pattern of left, right, or off-scale across weighings. A heavier candidate should produce the corresponding signed outcome; a lighter candidate produces the opposite. A valid strategy makes every candidate state map to a unique consistent outcome code and keeps each weighing balanced when required by the puzzle. The information bound says what might be possible; it does not construct the weighing plan. Check every branch, including the all-balance branch, instead of only tracing the intended case.

## Practice

**Scenario:** A balance scale gives three outcomes: left side heavier, right side heavier, or balance. Efficient strategies use all three outcomes.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

This is an upper bound on distinguishable patterns; feasible weighing designs also require consistent assignments. 3^3 = 27 distinct outcome sequences.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What is the information upper bound for three balance weighings?**
>
> 3^3 = 27 distinct outcome sequences.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why is the bound not itself a solution?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. It does not show that a valid weighing plan assigns all candidate states uniquely and consistently.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Balance scale:** the central state or rule being studied here.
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

Continue with [next lesson](../03-logic-puzzles-and-knights-and-knaves/README.md).

# Supplementary Study Notes

## Encode each outcome as information

For a balance scale, each weighing has three outcomes: left heavy, right heavy, or balance. Three weighings can produce at most 3^3 = 27 distinct outcome sequences. With 12 coins and one odd coin that may be either heavier or lighter, there are 24 candidate states, so the raw information bound does not rule out a solution. A valid plan must still assign a unique outcome sequence to every candidate while respecting which coins are placed on each pan.

Model a candidate as a pair `(coin, heavy-or-light)`. In each weighing, a coin can be on the left pan, right pan, or off the scale. These choices predict the outcome under each candidate. After observing an outcome, eliminate every candidate that predicted a different result. A good weighing splits the remaining candidates into groups as evenly as constraints allow. The counting bound is necessary but not sufficient: physical balance constraints can make some code assignments impossible.

## Supplementary strategy: balance candidate groups

For a 12-coin puzzle with one odd coin that may be heavier or lighter, there are 24 candidate states. Three weighings provide 27 possible outcome sequences, so information capacity alone does not rule out a solution. But candidate codes must obey balance constraints: each weighing should put equal numbers of suspected heavy and light cases on opposite pans, and coins left off the scale correspond to a balance outcome.

Represent each coin with a three-symbol pattern describing left pan, right pan, or off-scale. A heavy coin produces the sign of its position; a light coin produces the opposite sign. A valid plan assigns distinct signed outcome sequences to all 24 candidate states and ensures every weighing balances when all coins are known genuine. This coding view turns an intuition puzzle into a constrained design problem.

Always check the "balanced every time" branch. It can identify a coin excluded from all weighings, and may be the branch most likely to expose an ambiguous plan.

## Cheat Sheet

> [!cheatsheet]
> Weighing and Coin Puzzles — Master Cheat Sheet
>
> ### Core terms
> - Count possible measurement outcomes, then construct and verify a branching strategy
>
> ### Rule to remember
> Count possible measurement outcomes, then construct and verify a branching strategy.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
