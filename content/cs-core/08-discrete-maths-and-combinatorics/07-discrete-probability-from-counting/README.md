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

## Define the sample space before computing probability

Probability is a ratio only when outcomes are assigned the relevant probabilities: favorable probability mass divided by total probability mass. If outcomes are equally likely, this reduces to favorable outcomes over total outcomes. A fair six-sided die has six equally likely faces, so an even result has probability 3/6. For a biased die, counting faces is not enough; use the probabilities assigned to each face.

For a sequence of independent trials, probabilities multiply for a specified sequence. If a fair coin is tossed three times, one exact sequence such as HHT has probability `(1/2)^3`. There are eight equally likely sequences, so the probability of exactly two heads is `C(3,2)/8 = 3/8`. The combination count chooses positions; the probability of each sequence supplies its weight.

### Conditional probability and base-rate intuition

Conditional probability asks for the chance of A among outcomes where B is known: `P(A|B)=P(A∩B)/P(B)`, provided P(B)>0. The denominator changes because the sample space is restricted. Confusing `P(A|B)` with `P(B|A)` is a common error. A medical-test example makes the distinction clear: even a test with good sensitivity can produce many false positives when the condition is rare, because the healthy population may be much larger.

Bayes' rule reverses the condition by combining the likelihood of evidence under each hypothesis with the prior probability of that hypothesis. Keep counts concrete when possible: imagine 10,000 people, estimate how many have the condition, then apply sensitivity and false-positive rates. This often makes the base-rate effect easier to see than manipulating symbols alone.

### Independence is an assumption to verify

Events A and B are independent when `P(A∩B)=P(A)P(B)`. Independence is not the same as mutual exclusivity: mutually exclusive nonzero events cannot be independent because one happening rules out the other. Sampling without replacement creates dependence; drawing one card changes the composition of the deck for the next draw.

When using a counting argument, ensure every outcome is equally likely and the event definitions match the experiment. If a process has stages with different conditional probabilities, use the multiplication rule with the appropriate conditional terms. Write a small outcome tree for a few stages to expose hidden dependence.

### Use indicator variables for expected counts

Suppose X counts how many of n independent events occur. Define an indicator Iᵢ that is 1 when event i occurs and 0 otherwise; then `X=ΣIᵢ`. By linearity of expectation, `E[X]=ΣE[Iᵢ]=ΣP(event i)`. Independence is not required for this expected-value sum, though it may matter for variance. This can make a large counting problem simple: expected matches among random pairs equal the sum of each pair's match probability.

Expected value describes an average over repeated trials, not a promise about one run. A system that has an expected 1 failure per day can still have several failures on one day. To understand spread, examine variance or tail probabilities as well, especially when capacity or risk is involved.

### Check the denominator in conditional questions

Write the conditioning event as the new sample space. If a card is known to be a face card, there are 12 possible cards, not 52. The probability it is a king is 4/12. If the information was produced by a process that selects or reveals cards in a particular way, account for that policy too; the observed condition may not be a uniform sample of all matching outcomes.

Tree diagrams are useful for sequential experiments: label each branch with a conditional probability and multiply along paths, then add disjoint paths that satisfy the event. Verify that probabilities leaving each node sum to one. This catches missing branches and incorrect conditioning.

### Use the binomial model only when trials match

The binomial distribution counts successes in n independent trials with the same success probability p. The probability of exactly k successes is `C(n,k)p^k(1-p)^(n-k)`: choose which trials succeed, then multiply the probability of each resulting pattern. Sampling without replacement changes trial probabilities and introduces dependence, so a hypergeometric model may be appropriate instead.

The expected number of binomial successes is np and the variance is `np(1-p)`. The expectation follows by summing n indicator variables; the variance uses independence. These values help estimate typical behavior but do not tell the whole tail. For a rare but costly event, calculate the relevant tail probability rather than relying on the average.

### Recognize the law of total probability

If conditions B₁ through Bₖ partition the sample space, then `P(A)=ΣP(A|Bᵢ)P(Bᵢ)`. This averages the probability of A across all cases. Bayes' rule then reverses conditioning by selecting the term associated with the observed evidence and dividing by its total probability.

Use a table or tree so the partition is mutually exclusive and exhaustive. Missing one category or double-counting an overlap makes the total wrong even if every conditional probability is calculated correctly.

### Use a concrete diagnostic-test calculation

Suppose 1 percent of a population has a condition. A test detects 90 percent of cases and has a 5 percent false-positive rate. Among 10,000 people, about 100 have the condition and 90 test positive. Of the 9,900 without it, 495 test positive. So about 90 of 585 positive results are true positives, roughly 15 percent. The test is fairly sensitive, yet a positive result is not a 90 percent chance of disease because the condition is uncommon.

The arithmetic assumes the stated rates apply to this population and that testing is not selectively offered. If the tested population has a different prevalence, the posterior probability changes. Always separate sensitivity, specificity, prevalence, and the probability the question asks for.

### Check independence before multiplying

Two requests from the same user may be correlated; two cards drawn without replacement are dependent; repeated coin flips are often modeled as independent. Independence is a property of the experiment, not a convenience. If events are dependent, use `P(A∩B)=P(A)P(B|A)` and determine the conditional probability from the updated state.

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

## Next

Continue with [next track: Puzzles and Ways of Thinking](../../09-puzzles-and-ways-of-thinking/README.md).
