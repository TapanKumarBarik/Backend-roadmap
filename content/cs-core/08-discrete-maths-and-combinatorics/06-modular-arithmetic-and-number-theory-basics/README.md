# Modular Arithmetic and Number Theory Basics

A rotating counter wraps after a fixed number of values; modular arithmetic models its repeating cycle.

<!-- hero: maths -->

**Track 08: Discrete Maths and Combinatorics · Lecture 56 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Reduce calculations modulo m and check divisibility or coprimality as needed..
> - **Useful model:** This code uses positive values; normalize negative residues explicitly when porting mathematical formulas.
> - **Main risk:** Congruence describes equality up to a multiple of the modulus.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Reduce calculations modulo m and check divisibility or coprimality as needed.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/08-discrete-maths-and-combinatorics/06-modular-arithmetic-and-number-theory-basics.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Reduce calculations modulo m and check divisibility or coprimality as needed..** a mod m is the remainder class after division by positive m.

## A concrete situation

A rotating counter wraps after a fixed number of values; modular arithmetic models its repeating cycle. a mod m is the remainder class after division by positive m. Congruence a≡b (mod m) means m divides a−b. Addition and multiplication respect congruence, which supports checksums, cyclic schedules, and hash arithmetic. Modular inverses exist only when the value and modulus are coprime.

```mermaid
flowchart TD
  A[Integer expression] --> B[Reduce modulo m] --> C[Check gcd or divisibility] --> D[Compute residue]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const hour = (22 + 5) % 24;
console.log("hour after five:", hour);
console.log("17 mod 5:", 17 % 5);
```

Verified output:

```text
hour after five: 3
17 mod 5: 2
```

Congruence a≡b (mod m) means m divides a−b. Addition and multiplication respect congruence, which supports checksums, cyclic schedules, and hash arithmetic. Modular inverses exist only when the value and modulus are coprime.

> [!model]
> This code uses positive values; normalize negative residues explicitly when porting mathematical formulas.

> [!pitfall]
> **Common mistake:** In programming languages, negative remainder behavior can differ from the mathematical least nonnegative residue. Congruence describes equality up to a multiple of the modulus.

## Applied design notes

### Use gcd to decide invertibility

17 is congruent to 2 modulo 5 because 17 - 2 = 15 is divisible by 5. Addition and multiplication preserve congruence, so calculations can be reduced modulo m after each step. This keeps values small in hashes and cyclic counters. In cryptography, modular arithmetic is used with much larger integers, and correctness depends on number-theoretic conditions.

A multiplicative inverse of a modulo m is a value x with a*x congruent to 1 (mod m). It exists exactly when gcd(a,m)=1. For example, 3 has inverse 2 modulo 5 because 3*2=6 congruent to 1. The extended Euclidean algorithm finds such an inverse when it exists. A programming language's remainder operator may return a negative result for a negative input; normalize to the least nonnegative residue when matching mathematical conventions.

## Practice

**Scenario:** A rotating counter wraps after a fixed number of values; modular arithmetic models its repeating cycle.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

This code uses positive values; normalize negative residues explicitly when porting mathematical formulas. 17≡2 (mod 5), since 17−2=15 is divisible by 5.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What is 17 congruent to modulo 5?**
>
> 17≡2 (mod 5), since 17−2=15 is divisible by 5.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. When does a have a multiplicative inverse modulo m?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. Exactly when gcd(a,m)=1.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Remainder:** the central state or rule being studied here.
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

Continue with [next lesson](../07-discrete-probability-from-counting/README.md).

# Supplementary Study Notes

## Normalize residues and check inverses

To find the inverse of 3 modulo 5, seek x such that 3x leaves remainder 1 after division by 5. Testing residues gives x=2 because 3*2=6, which is congruent to 1 modulo 5. For 2 modulo 6, no inverse exists: every product 2x is even, so it cannot leave remainder 1. In general, an inverse exists exactly when the number and modulus have greatest common divisor 1.

The extended Euclidean algorithm computes that greatest common divisor and, when it is 1, the coefficients that yield an inverse. In programming languages where `%` may return a negative result, normalize with `((a % m) + m) % m` for positive m. Modulo can keep counters, hash buckets, and cyclic schedules within a bounded range. It does not make a hash collision-free or make a cryptographic scheme secure; those properties need separate design and analysis.

## Supplementary worked inverse

To find the inverse of 3 modulo 5, solve 3x congruent to 1 (mod 5). Testing residues gives x=2 because 3*2=6 and 6-1=5 is divisible by 5. There is no inverse for 2 modulo 6 because gcd(2,6)=2, so 2x is always even and cannot be congruent to 1 modulo 6. The extended Euclidean algorithm generalizes the search and produces coefficients x,y satisfying ax+my=gcd(a,m).

Modular addition can prevent counters from growing: after each step reduce the value into 0 through m-1. In hashing, this keeps the index within a table size, though a poor hash function can still create collisions. Modular arithmetic itself does not guarantee cryptographic security; secure cryptographic systems require well-chosen groups, key sizes, and implementations.

When using negative integers, normalize the residue. One common formula is ((a % m)+m)%m for positive m in languages whose remainder may be negative.

## Cheat Sheet

> [!cheatsheet]
> Modular Arithmetic and Number Theory Basics — Master Cheat Sheet
>
> ### Core terms
> - Reduce calculations modulo m and check divisibility or coprimality as needed
>
> ### Rule to remember
> Reduce calculations modulo m and check divisibility or coprimality as needed.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
