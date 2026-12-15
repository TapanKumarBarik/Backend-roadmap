# Inclusion-Exclusion and the Pigeonhole Principle

A request may belong to multiple categories, so adding each category count can double-count shared requests.

<!-- hero: maths -->

**Track 08: Discrete Maths and Combinatorics · Lecture 53 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Correct double counting by subtracting overlaps.
> - **Useful model:** The first result is a union count; the second lower-bounds the most loaded box.
> - **Main risk:** Draw overlapping regions or name the boxes before applying the formula.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:**  pigeonhole gives a forced lower bound.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/08-discrete-maths-and-combinatorics/03-inclusion-exclusion-and-the-pigeonhole-principle.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Correct double counting by subtracting overlaps.** For finite sets A and B, |A∪B|=|A|+|B|−|A∩B|.

## A concrete situation

A request may belong to multiple categories, so adding each category count can double-count shared requests. For finite sets A and B, |A∪B|=|A|+|B|−|A∩B|. For three sets, add singles, subtract pairwise overlaps, then add the triple overlap. The pigeonhole principle says n objects in k boxes force some box to contain at least ceil(n/k) objects.

```mermaid
flowchart TD
  A[Add set sizes] --> B[Subtract pair overlaps] --> C[Add triple overlap] --> D[Union count]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const api = 18, worker = 12, both = 5;
console.log("either:", api + worker - both);
console.log("at least one box for 10 items in 3 boxes:", Math.ceil(10 / 3));
```

Verified output:

```text
either: 25
at least one box for 10 items in 3 boxes: 4
```

For three sets, add singles, subtract pairwise overlaps, then add the triple overlap. The pigeonhole principle says n objects in k boxes force some box to contain at least ceil(n/k) objects.

> [!model]
> The first result is a union count; the second lower-bounds the most loaded box.

> [!pitfall]
> **Common mistake:** Subtracting overlaps once is enough only for two sets; three or more sets need alternating correction terms. Draw overlapping regions or name the boxes before applying the formula.

## Applied design notes

### Correct the overlap count

If API A is used by 18 users and worker B by 12, with 5 using both, adding gives 30 but counts the overlap twice. Subtract the intersection once: 18 + 12 - 5=25 users use at least one. For three sets, pairwise overlaps are subtracted, but the triple overlap was then subtracted too many times, so add it back once. The alternating signs are a consequence of how many times each region was counted.

The pigeonhole principle gives a lower bound without identifying which box is largest. If 10 jobs are assigned to 3 workers, one worker gets at least ceil(10/3)=4 jobs. More generally, n objects in k boxes force a box with at least ceil(n/k) objects. The result is useful for duplicate detection, collision arguments, and proving that some value repeats. It does not say how the items are distributed beyond that guarantee.

## Count overlaps with inclusion-exclusion

If set A contains 20 users who use feature A and set B contains 15 users who use feature B, adding gives 35 memberships, not necessarily 35 distinct users. If 6 users use both features, the union has `20 + 15 - 6 = 29` users. The intersection was counted twice in the sum, so subtract it once. For three sets, add each individual size, subtract pairwise intersections, then add the triple intersection back because it was subtracted too many times.

The principle generalizes to many events, but the alternating terms are easy to misapply. Draw a Venn diagram for small examples and track how many times one element is included. If an element belongs to exactly k of the sets, its total coefficient should be one in the union count. This coefficient check is a useful way to verify the alternating formula.

### Use pigeonholes to prove existence

If 13 people are assigned birthdays among 12 months, at least two share a month. The proof does not identify which people; it proves that a collision must exist. In general, placing N objects into k boxes forces some box to contain at least `ceil(N/k)` objects. The guarantee is tight: distribute objects as evenly as possible to see that a stronger lower bound may fail.

This reasoning appears in hashing. If there are more possible keys than hash values, two distinct keys must share a hash value, even if a good hash function spreads typical data evenly. A collision is mathematically unavoidable; the implementation must resolve it with chaining, probing, or another strategy. Random-looking outputs do not remove the pigeonhole constraint.

### Combine both ideas for restricted patterns

Inclusion-exclusion is useful when counting objects that avoid several bad properties, such as strings that contain none of a set of forbidden substrings. Count the total, subtract each bad set, add back pairwise overlaps, and continue as needed. For complex overlaps, build an automaton or dynamic program that records enough state, which can be more practical than expanding every subset.

Use the pigeonhole principle when an exact count is unnecessary but existence or a lower bound is enough. Use inclusion-exclusion when overlap sizes can be determined. Before applying either, define what an object is and ensure the “bad” categories cover the cases intended by the question.

### Derive the probability of a union

For two events, `P(A ∪ B) = P(A)+P(B)-P(A∩B)`. The same overlap correction that counts people in either group gives the probability that at least one event occurs. If A and B are independent, the intersection term is `P(A)P(B)`, but independence must be established rather than assumed.

For many independent trials with success probability p, the chance of at least one success in n trials is the complement of no successes: `1-(1-p)^n`. This is often simpler than counting every way one or more successes can occur. For small p and moderate n, it can still become substantial as trials accumulate.

### Strengthen pigeonhole bounds

If N objects occupy k boxes, some box has at least `ceil(N/k)` objects. A stronger threshold follows from `N > k(r-1)`: then some box contains at least r objects, because otherwise every box would contain at most r−1 and the total would be at most k(r−1). This algebraic form is useful when the question asks how many items guarantee a repeated property.

Choose boxes that capture the property of interest: residue classes, birthdays, hash values, or regions of a number line. The conclusion depends on a valid partition. If categories overlap or omit cases, the box count argument needs adjustment.

### Count exactly one event with a complement

If several events can occur, the probability of none is often easier to compute than the probability of at least one. For independent events with probabilities p₁ through pₙ, the chance none occurs is `∏(1-pᵢ)`, so at least one occurs with probability `1-∏(1-pᵢ)`. If events are dependent, use conditional probabilities along the sequence rather than multiplying unconditional terms.

The complement method applies to counting as well: count the total configurations and subtract those with no desired feature or at least one forbidden feature, depending on which side is simpler. Verify that the complement is exact and that every outcome falls into one of the two cases.

### Use inclusion-exclusion to measure duplicates

When merging search results from several sources, an item may appear in multiple result sets. Inclusion-exclusion explains why summing source counts overstates unique items and why pairwise deduplication alone can still miscount items appearing in three sources. For many sets, a direct formula can be expensive, so systems often use approximate cardinality sketches; the approximation trades exactness for bounded memory.

### Build the formula from membership counts

For three sets, an element in exactly one set contributes once to the sum of individual sizes. An element in exactly two sets contributes twice there and is subtracted once by pairwise intersections, leaving one. An element in all three contributes three times, is subtracted three times, and then is added back once, again leaving one. This membership-count check derives the signs instead of asking you to memorize them.

For four or more sets, the same alternating pattern continues. Intersections of odd size are added and intersections of even size are subtracted. In practice, the number of intersections grows exponentially, so use the principle when overlap structure is manageable or exploit symmetry among sets. The derivation tells you what exact counting requires even when computation needs a more efficient representation.

## Practice

**Scenario:** A request may belong to multiple categories, so adding each category count can double-count shared requests.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The first result is a union count; the second lower-bounds the most loaded box. 18+12−5=25.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **If 18 users use API A, 12 use worker B, and 5 use both, how many use at least one?**
>
> 18+12−5=25.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What does the pigeonhole principle guarantee for 10 objects in 3 boxes?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. At least one box contains 4 or more objects.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Union:** the central state or rule being studied here.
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

Continue with [next lesson](../04-recurrences-and-induction/README.md).

# Supplementary Study Notes

## Prove a bucket must overflow

If n objects are placed into k boxes, the average occupancy is n/k. Since occupancies are integers, at least one box contains at least the ceiling of n/k objects. For 25 API keys hashed into 24 buckets, at least one bucket contains two keys. This is an existence guarantee; it does not identify the colliding keys or imply that only one collision occurs.

To guarantee at least r objects in some box, assume every box has at most r-1. Then at most k(r-1) objects fit. Any larger total forces the desired box to exist. Use this argument in hashing, load distribution, and duplicate detection, but keep the conclusion narrow. A pigeonhole bound proves a collision is unavoidable at a given scale; expected collision counts require a probability model, and a cryptographic collision attack requires much stronger analysis.

## Supplementary case: three overlapping services

Let sets A, B, and C describe users of three services. Adding |A|+|B|+|C| counts anyone using two services twice and anyone using all three three times. Subtract the three pairwise intersections; the triple intersection was then removed three times after being counted three times initially, so add it back once. Thus |A union B union C| equals singles minus pair overlaps plus the triple overlap.

For pigeonholes, if 25 API keys are hashed into 24 buckets, at least one bucket has two keys. This guarantees a collision but says nothing about which keys collide or how many extra collisions occur. More generally, to force at least r objects in one of k boxes, more than k(r-1) objects are sufficient. The bound follows because if every box had at most r-1, the total could not exceed k(r-1).

These arguments are often used to prove existence without constructing the object. Do not claim a specific distribution from a lower-bound argument.

## Cheat Sheet

> [!cheatsheet]
> Inclusion-Exclusion and the Pigeonhole Principle — Master Cheat Sheet
>
> ### Core terms
> - Correct double counting by subtracting overlaps
> - pigeonhole gives a forced lower bound
>
> ### Rule to remember
> Correct double counting by subtracting overlaps; pigeonhole gives a forced lower bound.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
