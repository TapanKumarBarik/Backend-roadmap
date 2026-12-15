# Counting: Permutations and Combinations

A test suite can run several independent jobs in any order, while a committee selection ignores order. These count different outcomes.

<!-- hero: maths -->

**Track 08: Discrete Maths and Combinatorics · Lecture 52 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Decide whether order and repetition matter before selecting a counting formula..
> - **Useful model:** For r=2, every unordered pair appears in 2! orders, so divide 20 by 2.
> - **Main risk:** Count the outcome space in the way the problem distinguishes outcomes.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Decide whether order and repetition matter before selecting a counting formula.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/08-discrete-maths-and-combinatorics/02-counting-permutations-and-combinations.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Decide whether order and repetition matter before selecting a counting formula..** The multiplication rule counts sequences of choices.

## A concrete situation

A test suite can run several independent jobs in any order, while a committee selection ignores order. These count different outcomes. The multiplication rule counts sequences of choices. Permutations count ordered selections: P(n,r)=n!/(n−r)!. Combinations count unordered selections: C(n,r)=n!/(r!(n−r)!). Identify whether order matters, whether repetition is allowed, and whether all positions are distinct before using a formula.

```mermaid
flowchart TD
  A[Define outcomes] --> B{Does order matter?}
  B -->|yes| C[Permutations]
  B -->|no| D[Combinations]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const n = 5, r = 2;
const permutations = n * (n - 1);
const combinations = permutations / 2;
console.log("ordered:", permutations, "unordered:", combinations);
```

Verified output:

```text
ordered: 20 unordered: 10
```

Permutations count ordered selections: P(n,r)=n!/(n−r)!. Combinations count unordered selections: C(n,r)=n!/(r!(n−r)!). Identify whether order matters, whether repetition is allowed, and whether all positions are distinct before using a formula.

> [!model]
> For r=2, every unordered pair appears in 2! orders, so divide 20 by 2.

> [!pitfall]
> **Common mistake:** Using a combination when the order of outcomes changes the result undercounts arrangements. Count the outcome space in the way the problem distinguishes outcomes.

## Applied design notes

### Decide order and repetition before counting

Suppose a service chooses two distinct workers from five to form a primary and a backup. The roles differ, so there are 5 * 4=20 ordered assignments. If a committee of two is chosen instead, the same pair in either order describes one outcome, so divide by 2! and get 10. With r ordered positions and no repetition, multiply n(n-1)...(n-r+1). For unordered selection, divide that permutation count by r! because each group was counted in every order.

Repetition changes the sample space too. A two-character code drawn from ten digits with repetition has 10^2 possibilities, while a two-person assignment without repetition from five workers has 5 * 4. State whether objects are distinct, whether positions are labeled, and whether replacement is allowed. Many incorrect answers use a correct formula for the wrong outcome model.

## Practice

**Scenario:** A test suite can run several independent jobs in any order, while a committee selection ignores order. These count different outcomes.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

For r=2, every unordered pair appears in 2! orders, so divide 20 by 2. 5×4 = 20.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **How many ordered pairs can be selected from five distinct objects without replacement?**
>
> 5×4 = 20.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. When do you divide by r! to count combinations?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. When each group of r distinct objects was counted once for each of its r! orderings.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Factorial:** the central state or rule being studied here.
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

Continue with [next lesson](../03-inclusion-exclusion-and-the-pigeonhole-principle/README.md).

# Supplementary Study Notes

## Build the sample space before using a formula

For a four-digit PIN, leading zero is allowed, and repeated digits are allowed unless the specification forbids them. There are 10 choices at each position, giving 10^4 possibilities. If digits cannot repeat, the choices are 10, then 9, then 8, then 7, for 5,040. If a PIN is selected uniformly from the first space, the probability of guessing it in one try is 1/10,000; changing the rules changes both the count and probability.

For exactly two even digits with repetition allowed, choose the two even positions in C(4,2) ways, fill each with one of five even digits, and fill the remaining positions with one of five odd digits: 6*5^4 = 3,750. This counts PINs with exactly two even positions. A common mistake is to choose two even digits rather than two positions, which can miss repeated digits or count arrangements inconsistently. State whether order matters and whether repetition is allowed before simplifying.

## Supplementary case: count a password space

A four-digit PIN that allows leading zero and repetition has 10 choices for each position, so 10^4=10,000 possibilities. If digits cannot repeat, the count is 10*9*8*7=5,040. If the PIN must contain exactly two even digits, choose the two positions in C(4,2)=6 ways, then choose even digits and odd digits for the positions, adjusting for repetition rules. Each extra condition changes the sample space and must be included before applying a formula.

The multiplication rule applies when choices are made in stages; the number of choices at a stage may depend on earlier choices. The addition rule applies to disjoint alternatives. If alternatives overlap, use inclusion-exclusion rather than adding blindly. For arrangements with repeated identical objects, divide by factorials for indistinguishable permutations.

A useful check is to enumerate small cases in code and compare the result with the formula. If the counts differ, inspect whether order, repetition, or leading zeros were modeled correctly.

## Cheat Sheet

> [!cheatsheet]
> Counting: Permutations and Combinations — Master Cheat Sheet
>
> ### Core terms
> - Decide whether order and repetition matter before selecting a counting formula
>
> ### Rule to remember
> Decide whether order and repetition matter before selecting a counting formula.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
