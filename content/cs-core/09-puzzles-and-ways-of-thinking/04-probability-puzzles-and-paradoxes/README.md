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

## Make the sample space visible

The Monty Hall puzzle is easier when each prize location and host action is listed. You choose one of three doors. The host knows where the prize is, always opens an unchosen door with a goat, and always offers a switch. Your original door has probability 1/3 of hiding the prize. The two unchosen doors together have probability 2/3; after the host reveals a goat according to the stated rule, that probability transfers to the single remaining unopened door. Switching wins with probability 2/3 under these assumptions.

If the host opens a door randomly without knowing the prize, or only sometimes offers a switch, the conditional probabilities change. The host's policy is evidence. Always include how observations were generated when updating probability; observing an event can change the distribution even when the event itself does not move the prize.

### Distinguish expected value from likely outcome

Expected value is a probability-weighted average over outcomes. A gamble that pays 100 with probability 1/100 and zero otherwise has expected value 1, but most single trials pay zero. Expected value helps compare repeated or risk-neutral choices, while variance and downside risk matter for limited resources and one-time decisions.

The birthday paradox also reflects a sample-space effect. With n people and 365 equally likely birthdays, compare all `n(n-1)/2` pairs, not only each person's chance of matching one fixed date. The number of pairs grows quadratically, so a shared birthday becomes likely much sooner than intuition based on 365 seems to suggest. The calculation assumes independent uniform birthdays; real calendars have nonuniformity and seasonality.

### Update beliefs without confusing the direction

Suppose a test is positive. The chance of disease given a positive result depends on disease prevalence, test sensitivity, and false-positive rate. It is not equal to the false-positive rate. Use a frequency table: among a fixed population, count true positives and false positives, then divide true positives by all positive results. This keeps the denominator aligned with the question.

For any probability puzzle, list the random mechanism, conditioning event, and target probability. Check whether outcomes are equally likely, whether draws are independent, and whether information was selected or revealed by an informed actor. Small simulations can help find intuition errors, but the written sample-space model explains why the answer follows.

### Expand Monty Hall into one hundred doors

With 100 doors, your first choice has probability 1/100 of being correct. The host, who knows the prize location, opens 98 goat doors and leaves one other closed door. The probability that the prize was among the 99 doors you did not choose is 99/100; after the host's informed reveals, that probability sits on the one remaining alternative. Switching is therefore compelling under the same host rules. Scaling the example makes the initial asymmetry easier to see.

If the host chooses randomly among doors without knowing the prize, the probability of the observed reveal differs. A correct solution describes the host's policy as part of the probability model. The same principle applies to medical tests, surveys, and incident reports: how evidence was selected affects what it tells us.

### Simulate carefully, then explain analytically

A simulation can estimate a probability by repeating the experiment and counting outcomes. For Monty Hall, simulate the prize location, initial choice, host's legal reveal, and switch decision separately. If the host's action is coded incorrectly, many trials produce a precise answer to the wrong model.

Random simulation has sampling error; estimates fluctuate around the true probability. Run enough trials, use a recorded seed for reproducibility, and compare with the analytic result when available. Simulation is a debugging and intuition tool, while the proof identifies the assumptions and exact result.

### Use combinations for shared birthdays

With n people, there are `C(n,2)=n(n-1)/2` pairs that could share a birthday. For each pair, the chance of a match under a uniform 365-day model is 1/365, so the expected number of matching pairs is `C(n,2)/365`. This expectation reaches about one near n=27, which helps explain why a collision becomes plausible with far fewer than 365 people. Expected pair count is not identical to the exact probability of at least one match, but it gives a useful scale.

The exact no-match probability is `(365/365)(364/365)…((365-n+1)/365)` for n≤365. Subtract it from one to get at least one shared birthday. Each new person must avoid all prior birthdays, so the conditional factors shrink.

### Avoid the prosecutor's fallacy

The probability of seeing evidence under innocence is not the probability of innocence given the evidence. Reversing the condition requires base rates and likelihoods. A rare event can produce evidence that is unusual under innocence while still leaving many innocent cases if the prior population is large.

Write the relevant conditional probability explicitly and identify the denominator. This habit resolves many apparent paradoxes: the mathematics is usually consistent, while an unstated selection process or reversed conditional creates the surprise.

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
