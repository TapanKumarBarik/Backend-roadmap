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

## Encode each coin's possible state

For a balance-scale puzzle, a suspect coin may be heavier or lighter, and the scale outcome can be left-heavy, right-heavy, or balanced. A good solution tracks hypotheses, not just coin names. With n coins and one odd coin of unknown direction, there are 2n possible hypotheses. A weighing has at most three outcomes, so k weighings can distinguish at most `3^k` outcome sequences. This gives a lower bound: choose k so `3^k ≥ 2n`, then determine whether a balanced decision tree can actually realize the bound.

Each weighing partitions hypotheses into outcome groups. To guarantee identification, no two hypotheses can follow the same sequence of outcomes and end with different answers. The groups should also remain balanced enough that every branch can be resolved in the remaining weighings. This is why simply weighing half the coins against half may be unhelpful: an unbalanced or ambiguous outcome can leave too many candidates.

### Use known-good coins as controls

A reference coin known to be genuine changes what a balanced outcome tells you. If all coins are suspects, a balance can indicate that both pans contain matching total weight while still leaving multiple heavy/light explanations. Design the first weighing to separate hypotheses in a way that later weighings can distinguish.

Write a table with one row per hypothesis and one column per weighing. Mark whether that hypothesis predicts left-heavy, right-heavy, or balance. After each observation, keep only rows consistent with it. At the end, every possible observation path should identify exactly one hypothesis. This table is both a design aid and a proof of completeness.

### Generalize to diagnostic testing

The same structure appears in fault isolation and binary search. A test partitions possible causes by its outcomes. A sequence of tests is useful when each branch reduces uncertainty enough to reach a unique diagnosis within the test budget. If tests are noisy or have unequal costs, the tree should account for probabilities or cost rather than only the number of outcomes.

Check assumptions such as whether the scale is perfect, whether exactly one coin is odd, whether its direction is unknown, and whether genuine reference coins are available. A solution under the wrong assumption may be internally consistent and still fail the stated puzzle.

### Design a three-outcome decision tree

With k weighings, a strategy is a ternary tree of depth k: each node is a weighing, and its three branches are left-heavy, right-heavy, and balance. A depth-k tree has at most `3^k` leaves. To identify among 24 hypotheses, at least three weighings are needed because two weighings yield only 9 outcome sequences. The counting bound says three might suffice, but the balance constraints still need a valid construction.

At each node, distribute remaining hypotheses among branches so each outcome leaves no more candidates than the remaining tree can distinguish. A branch that contains too many candidates cannot be repaired later. Include both heavy and light versions of each coin in the hypothesis set because the outcome direction provides information about which version remains possible.

### Verify every branch symbolically

For one proposed weighing, assign a signed coefficient to each coin: +1 on the left, −1 on the right, and 0 if not weighed. If coin i is heavy, the imbalance direction follows its coefficient; if it is light, the direction reverses. This gives a systematic way to calculate the predicted result under every hypothesis.

After observing a result, filter the hypothesis table and design the next weighing for that subset. A complete solution verifies all branches, including a balance result. It also ensures that any coin omitted from a weighing is not accidentally left indistinguishable from another candidate at the end.

### Balance the information in each weighing

A balance scale compares total weights, so each pan should contain the same number of known-good coins whenever possible. Equal known weights cancel, leaving the suspect deviations to determine the outcome. If the pans contain unequal numbers of genuine coins, a balance or tilt can be caused by the control weights rather than the odd coin, making interpretation harder.

Before weighing, write the expected sign for every candidate hypothesis. Ensure the left-heavy, right-heavy, and balanced outcomes each leave a manageable subset. A useful weighing may place some candidates on the left, some on the right, and leave others off the scale; those three placements encode different information.

### Establish a lower bound before claiming optimality

If there are H equally possible hypotheses and each weighing has at most three outcomes, at least `ceil(log₃ H)` weighings are necessary. This is an information bound: k results produce at most 3^k transcripts. A construction using that many weighings is optimal only if it distinguishes every hypothesis while respecting the physical balance constraints.

The bound may not be attainable for a specific variant. State whether the odd coin is known to be heavier, whether genuine controls exist, and whether the number of coins is fixed. Different assumptions change H and the decision tree.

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

## Next

Continue with [next lesson](../03-logic-puzzles-and-knights-and-knaves/README.md).
