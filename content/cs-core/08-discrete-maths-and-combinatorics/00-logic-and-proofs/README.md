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

## Next

Continue with [next lesson](../01-sets-relations-and-functions/README.md).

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
