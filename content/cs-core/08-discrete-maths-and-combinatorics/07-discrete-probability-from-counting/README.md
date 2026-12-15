# Discrete Probability from Counting

A random experiment has outcomes, and counting the equally likely outcomes can give exact probabilities.

<!-- hero: maths -->

**Track 08: Discrete Maths and Combinatorics · Lecture 57 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Probability from counting requires a correct sample space and justified outcome weights..
> - **Useful model:** The two-coin model assumes independent fair flips.
> - **Main risk:** Define the sample space and check whether outcomes are equally likely before counting.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Probability from counting requires a correct sample space and justified outcome weights.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/08-discrete-maths-and-combinatorics/07-discrete-probability-from-counting.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Probability from counting requires a correct sample space and justified outcome weights..** For a finite uniform sample space, P(A)=|A|/|Ω|.

## A concrete situation

A random experiment has outcomes, and counting the equally likely outcomes can give exact probabilities. For a finite uniform sample space, P(A)=|A|/|Ω|. Conditional probability restricts the sample space: P(A|B)=P(A∩B)/P(B), when P(B)>0. Independence means P(A∩B)=P(A)P(B); it is stronger than merely having no obvious causal connection.

```mermaid
flowchart TD
  A[Define sample space] --> B[Check outcome weights] --> C[Count event outcomes] --> D[Condition on observation]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const outcomes = ["HH", "HT", "TH", "TT"];
const atLeastOneHead = outcomes.filter(x => x.includes("H")).length;
console.log("probability:", atLeastOneHead, "/", outcomes.length);
```

Verified output:

```text
probability: 3 / 4
```

Conditional probability restricts the sample space: P(A|B)=P(A∩B)/P(B), when P(B)>0. Independence means P(A∩B)=P(A)P(B); it is stronger than merely having no obvious causal connection.

> [!model]
> The two-coin model assumes independent fair flips.

> [!pitfall]
> **Common mistake:** Counting outcomes is valid only when those outcomes are equally likely, or when probabilities are weighted properly. Define the sample space and check whether outcomes are equally likely before counting.

## Applied design notes

### Condition on the information you actually received

For two fair coin flips, the sample space is {HH, HT, TH, TT}, each with probability 1/4. "At least one head" leaves three outcomes, so its probability is 3/4. Conditional probability changes the sample space: if you learn the first flip was heads, only HH and HT remain, so the probability of two heads is 1/2. Independence would instead say learning one event does not change the probability of another; the two flips are independent before conditioning.

Counting is valid only when outcomes are equally likely. If one outcome has a different probability, sum its probability weight rather than counting it as one equal case. Bayes' rule can invert a conditional probability when base rates differ; an observed positive test is not the same as the probability of having a condition given that test. Write the sample space, observation process, and condition explicitly to avoid changing the question accidentally.

## Practice

**Scenario:** A random experiment has outcomes, and counting the equally likely outcomes can give exact probabilities.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The two-coin model assumes independent fair flips. 3/4, from HH, HT, and TH among four equally likely outcomes.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **For two fair coin flips, what is the probability of at least one head?**
>
> 3/4, from HH, HT, and TH among four equally likely outcomes.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What extra information does conditional probability use?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. That event B occurred, restricting the outcome space to B.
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

Continue with [next track: Puzzles and Ways of Thinking](../../09-puzzles-and-ways-of-thinking/README.md).

# Supplementary Study Notes

## Compute the probability after a positive test

Suppose a condition affects 1% of 10,000 people. A test detects 90% of affected people, so about 90 people with the condition test positive. It falsely flags 5% of the other 9,900 people, which is about 495 positive results. There are roughly 585 positive results total, and 90/585, or about 15.4%, are true positives. A 90% sensitivity is not the same as a 90% probability that a positive result is correct.

This is Bayes' rule applied to a base rate. Write a frequency table when percentages feel abstract, and keep the denominators visible. The result changes if prevalence, sensitivity, or false-positive rate changes. Independence also requires care: two tests on the same person may share biological or measurement errors and therefore be correlated. Multiplying probabilities is justified only when the events are independent under the stated model.

## Supplementary case: base rates and Bayes' rule

Suppose a condition affects 1% of a population. A test is positive for 90% of people with the condition and falsely positive for 5% without it. In 10,000 people, about 100 have the condition and 90 test positive. Of the 9,900 without it, about 495 also test positive. Among roughly 585 positive results, only about 90 correspond to the condition: approximately 15.4%. The test's sensitivity is 90%, but the probability of the condition given a positive result is much lower because the base rate is small.

This is Bayes' rule expressed as counts: P(condition|positive)=P(positive|condition)P(condition)/P(positive). A common mistake is reversing the conditional probabilities. Count a hypothetical population or write the sample space to keep the denominators visible.

Independence is also a precise equation: P(A and B)=P(A)P(B). Observing B leaves A's probability unchanged only when the relevant events are independent.

## Cheat Sheet

> [!cheatsheet]
> Discrete Probability from Counting — Master Cheat Sheet
>
> ### Core terms
> - Probability from counting requires a correct sample space and justified outcome weights
>
> ### Rule to remember
> Probability from counting requires a correct sample space and justified outcome weights.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
