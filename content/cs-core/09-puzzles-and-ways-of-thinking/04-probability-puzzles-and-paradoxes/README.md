# Probability Puzzles and Paradoxes

A host reveals information after a contestant chooses a door. The new information changes the probability calculation.

<!-- hero: method -->

**Track 09: Puzzles and Ways of Thinking · Lecture 62 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Specify the information process, then compute conditional probabilities on the right sample space..
> - **Useful model:** This code models the standard three-door puzzle only under the rule that the host always reveals a non-prize unchosen door and always offers a switch; it should be rerun to obtain a particular sample output.
> - **Main risk:** Random simulations vary by run; derive the exact probability by counting or conditioning as well.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Specify the information process, then compute conditional probabilities on the right sample space.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/09-puzzles-and-ways-of-thinking/04-probability-puzzles-and-paradoxes.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Specify the information process, then compute conditional probabilities on the right sample space..** Probability puzzles often turn on the sample space and the information mechanism.

## A concrete situation

A host reveals information after a contestant chooses a door. The new information changes the probability calculation. Probability puzzles often turn on the sample space and the information mechanism. Condition on what was observed, not just what is visible afterward. Distinguish equally likely underlying outcomes from choices made by an informed host. A simulation can expose intuition errors, but the model must encode the rules correctly.

```mermaid
flowchart TD
  A[Define outcomes] --> B[Model information policy] --> C[Condition on observation] --> D[Compute probability]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const cases = Array.from({ length: 3 }, (_, prize) =>
  Array.from({ length: 3 }, (_, choice) => ({ prize, choice }))
).flat();
const wins = cases.filter(({ prize, choice }) => prize !== choice).length;
console.log("switch wins:", wins, "/", cases.length);
```

Verified output:

```text
switch wins: 6 / 9
```

Condition on what was observed, not just what is visible afterward. Distinguish equally likely underlying outcomes from choices made by an informed host. A simulation can expose intuition errors, but the model must encode the rules correctly.

> [!model]
> The nine equally likely prize and initial-choice pairs yield six cases where switching wins. This count assumes the host always reveals a non-prize unchosen door and always offers a switch.

> [!pitfall]
> **Common mistake:** A simulation of the wrong host policy can confidently produce the wrong answer. Random simulations vary by run; derive the exact probability by counting or conditioning as well.

## Applied design notes

### Derive the switching probability

Before any reveal, the contestant's first choice has probability 1/3 of hiding the prize, and the two unchosen doors together have probability 2/3. Under the standard host rule, the host knows the prize location and always opens a non-prize unchosen door. If the initial choice is correct, switching loses. If it is wrong, the host has only one unchosen non-prize door to reveal, so switching wins. Thus switching wins exactly when the initial choice was wrong: probability 2/3.

The host policy is essential. If the host opens a random unchosen door and sometimes reveals the prize, or if the host selectively offers a switch, the conditional probability changes. The nine prize/initial-choice pairs have six mismatches, but the reveal rule determines which cases remain after observing the host. A simulation must encode that rule, not merely choose a random door to open. Conditioning on information means modeling how that information was generated.

## Practice

**Scenario:** A host reveals information after a contestant chooses a door. The new information changes the probability calculation.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

This code models the standard three-door puzzle only under the rule that the host always reveals a non-prize unchosen door and always offers a switch; it should be rerun to obtain a particular sample output. The host’s informed choice rules out a non-prize door, concentrating the initially unchosen probability on the remaining alternative.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Why does the host’s reveal matter in the three-door puzzle?**
>
> The host’s informed choice rules out a non-prize door, concentrating the initially unchosen probability on the remaining alternative.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why must the host policy be part of the model?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Different reveal rules induce different conditional probabilities.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Sample space:** the central state or rule being studied here.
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

Continue with [next lesson](../05-game-puzzles-and-winning-strategies/README.md).

# Supplementary Study Notes

## Derive the switching probability from the host rule

In the standard three-door game, the contestant's first choice has a 1/3 chance of holding the prize, and the two unchosen doors together have a 2/3 chance. The host knows the prize location, always opens an unchosen door with a goat, and always offers a switch. If the first choice was correct, switching loses; if it was wrong, the host is forced to leave the prize behind the one remaining closed door, so switching wins. The switch strategy therefore wins with probability 2/3.

The host's policy is part of the probability model. If the host does not know the prize location, or offers a switch selectively, the observation changes the conditional sample space. To analyze a variant, list the hidden prize location, initial choice, host action, and their probabilities. Do not transfer 2/3 to a different policy without recomputing the conditional probabilities.

## Supplementary case: change the host rule

The standard result assumes the host knows where the prize is, always opens a non-prize unchosen door, and always offers a switch. If the host instead selects one of the two unchosen doors uniformly without knowing the prize location, a reveal of a goat changes the conditional sample space differently; the probability after that observation is not automatically 2/3. If the host offers a switch only when the contestant initially chose the prize, observing an offer also carries information.

To solve any variant, list the prize location, initial choice, host action, and probability of that action. Then condition on the observed reveal or offer. This is a small Bayesian model: the host's policy weights the remaining cases. A simulation should sample according to those exact probabilities and record only runs matching the observed information.

The apparent paradox comes from treating the two remaining closed doors as automatically symmetric. They are not symmetric when one was selected first and the host used knowledge to choose which other door to open.

## Cheat Sheet

> [!cheatsheet]
> Probability Puzzles and Paradoxes — Master Cheat Sheet
>
> ### Core terms
> - Specify the information process, then compute conditional probabilities on the right sample space
>
> ### Rule to remember
> Specify the information process, then compute conditional probabilities on the right sample space.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
