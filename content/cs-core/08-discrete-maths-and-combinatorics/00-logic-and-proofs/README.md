# Logic and Proofs

A program condition combines several facts. To reason about correctness, translate those facts into precise statements and prove the implication.

<!-- hero: maths -->

**Track 08: Discrete Maths and Combinatorics · Lecture 50 of 65** · Prerequisites: the CS Core overview

> [!sixty]
> - **Core idea:** State the claim precisely, then choose a proof form that matches its structure..
> - **Useful model:** Truth table for implication: only the true-to-false row is false.
> - **Main risk:** A proof checks every logical step; examples can find counterexamples but do not prove a universal claim.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** State the claim precisely, then choose a proof form that matches its structure.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/08-discrete-maths-and-combinatorics/00-logic-and-proofs.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **State the claim precisely, then choose a proof form that matches its structure..** Propositional logic uses connectives such as and, or, and not; implication P → Q is false only when P is true and Q is false.

## A concrete situation

A program condition combines several facts. To reason about correctness, translate those facts into precise statements and prove the implication. Propositional logic uses connectives such as and, or, and not; implication P → Q is false only when P is true and Q is false. A proof gives a valid reason that a claim follows from assumptions. Direct proof, contrapositive, contradiction, and induction are reusable forms.

```mermaid
flowchart TD
  A[State proposition] --> B[Choose proof method] --> C[Justify each step] --> D[Conclude claim]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const rows = [[true,true],[true,false],[false,true],[false,false]];
for (const [p,q] of rows) console.log(`${p} -> ${q}:`, !p || q);
```

Verified output:

```text
true -> true: true
true -> false: false
false -> true: true
false -> false: true
```

A proof gives a valid reason that a claim follows from assumptions. Direct proof, contrapositive, contradiction, and induction are reusable forms.

> [!model]
> Truth table for implication: only the true-to-false row is false.

> [!pitfall]
> **Common mistake:** The implication P → Q does not assert that P is true; it states what follows if P holds. A proof checks every logical step; examples can find counterexamples but do not prove a universal claim.

## Applied design notes

### Choose the proof shape from the claim

A direct proof is natural when assumptions can be transformed into the desired conclusion. A contrapositive is useful for an implication when "not Q" gives simpler constraints than P. Contradiction assumes the claim is false and derives an impossibility. Induction fits statements indexed by integers: prove a base case, assume the claim at n, then prove it at n+1. Each proof must state its domain and assumptions.

For example, to prove an integer is even when its square is even, use the contrapositive: if n is odd, write n=2k+1; then n^2=4k^2+4k+1 is odd. This demonstrates the contrapositive without relying on a pattern of examples. In code review, a counterexample can refute "all inputs satisfy this property," while tests can only increase confidence over the cases tried.

## Turn a claim into a proof obligation

Suppose a program claims that a function returns the maximum element of a non-empty array. Translate that sentence into properties: the returned value is an element of the array, and every array element is less than or equal to it. The precondition matters: on an empty array there is no maximum element under the ordinary definition. Stating preconditions prevents a proof from silently assuming the case it must handle.

For an implication `P → Q`, a direct proof assumes P and derives Q. To prove its contrapositive, assume `not Q` and derive `not P`; the two statements are logically equivalent. A contradiction proof assumes the claim is false and reaches an impossibility. Choose the form that makes the definitions useful, then make each inference explicit enough that a reader can check it.

### Use quantifiers with care

“Every input has a valid output” means `for all x, there exists y` satisfying the relation. “There is one output that works for every input” reverses the quantifiers and is much stronger: `there exists y, for all x`. In algorithms, this distinction appears when a strategy may choose a different move for each input versus when one fixed choice must handle every case.

Negating a quantified statement flips both the quantifier and the predicate: the negation of “for every x, P(x)” is “there exists an x for which P(x) is false.” A counterexample disproves a universal claim, while examples alone cannot prove it. For an existential claim, one valid witness is enough, provided its properties are verified.

### Connect induction to loop correctness

Mathematical induction mirrors a loop invariant argument. Establish a base case before the first iteration. Then show that if the property holds before an iteration, the loop body preserves it. Finally, use the loop's termination condition to connect the invariant to the desired result. An invariant can remain true forever while a loop never terminates, so correctness needs both preservation and termination.

For a sum loop, an invariant might say that after processing the first k elements, the accumulator equals their sum. The base case k=0 gives the empty sum; each iteration adds the next element; at termination k equals the array length. This proof style is useful for algorithms because it explains why the implementation works, not only what output a few examples produce.

### Prove a set equality in both directions

To prove sets A and B are equal, show `A ⊆ B` and `B ⊆ A`. For the first direction, take an arbitrary element x in A and derive that x belongs to B. Then reverse the roles for the second direction. This method avoids relying on a diagram that may only suggest equality for the examples drawn.

For a statement involving “if and only if,” prove both implications. One direction establishes that P is sufficient for Q; the reverse establishes that P is necessary. Keeping the directions separate makes it easier to catch a proof that accidentally shows only one implication. In program specifications, this distinction separates a condition that guarantees success from one that characterizes every successful input.

### Use proof by contradiction responsibly

Assume the negation of the desired conclusion and derive a contradiction with a definition, an established theorem, or the assumptions. Name the contradiction explicitly. A proof is incomplete if it only says “this is impossible” without showing which rule it violates.

Contradiction is useful for proving irrationality or impossibility, but direct reasoning may give more insight. In algorithm analysis, a lower-bound contradiction can show that no algorithm in a stated model uses fewer operations. State the model; a lower bound for comparison sorting does not automatically apply to algorithms that exploit a restricted integer range.

### Find and use a counterexample

To disprove “all prime numbers are odd,” the single counterexample 2 is enough. To disprove an algorithm claim, choose the smallest input that violates an assumption: empty input, duplicate values, a one-element array, or a boundary integer. Counterexamples are especially useful before proving a property because they reveal missing preconditions.

A counterexample does not prove the opposite universal claim. If one implementation fails on one input, it is incorrect, but that does not show every implementation fails. Keep the logical scope of the conclusion aligned with the evidence.

### Make assumptions visible in a proof

If a proof divides by x, state that x is nonzero. If it uses a maximum, establish that the set is finite or otherwise that a maximum exists. If induction refers to n−1, give the base case and domain. Explicit assumptions make proofs robust when reused in a different context.

## Practice

**Scenario:** A program condition combines several facts. To reason about correctness, translate those facts into precise statements and prove the implication.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

Truth table for implication: only the true-to-false row is false. “If not Q, then not P”; it is logically equivalent to the original implication.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What is the contrapositive of “if P then Q”?**
>
> “If not Q, then not P”; it is logically equivalent to the original implication.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What is a counterexample useful for?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. It disproves a universal claim by providing one case where the claim fails.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Proposition:** the central state or rule being studied here.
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

## Audit a quantified claim

Suppose someone claims that every positive integer has a larger prime. To prove it, assume a finite list contains all primes, multiply them together, and add one. The resulting integer has a prime divisor not on the list because division by any listed prime leaves remainder one. This proof depends on the claim's domain and on the fact that every integer greater than one has a prime factor; stating these facts keeps the argument checkable.

When negating a claim, switch the quantifier and negate the predicate: "for every input x, P(x)" becomes "there exists an x for which P(x) is false." This is useful in testing an algorithm guarantee. A universal correctness claim is refuted by one counterexample; a set of passing examples cannot establish it for all inputs. Use direct proof, contrapositive, contradiction, or induction according to which form makes the assumptions easiest to apply.

## Supplementary proof clinic

Claim: the sum of two even integers is even. Let the integers be 2a and 2b. Their sum is 2(a+b), which is divisible by 2, so it is even. The proof works for arbitrary integers a and b; checking 2+4 or 6+8 would only test examples.

For a universal statement, one counterexample is enough to refute it. For an implication, remember that only the case where the premise is true and conclusion false violates it. Its contrapositive has the same truth value and can be easier to prove. Negating a quantified claim also reverses the quantifier: "for every input, property P" becomes "there exists an input where P fails." This is useful when designing test cases for a claimed algorithmic guarantee.

A proof should expose definitions and domains. "For all n" is incomplete if n might mean integer, positive integer, or real. Precise hypotheses make the claim checkable.

## Cheat Sheet

> [!cheatsheet]
> Logic and Proofs — Master Cheat Sheet
>
> ### Core terms
> - State the claim precisely, then choose a proof form that matches its structure
>
> ### Rule to remember
> State the claim precisely, then choose a proof form that matches its structure.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.

## Next

Continue with [next lesson](../01-sets-relations-and-functions/README.md).
