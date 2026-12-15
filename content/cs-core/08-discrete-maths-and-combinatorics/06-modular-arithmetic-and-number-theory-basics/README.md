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

## Compute with remainders safely

Congruence modulo m means two integers differ by a multiple of m. If `a ≡ b (mod m)`, then addition and multiplication preserve equivalence: `a+c ≡ b+c` and `ac ≡ bc`. This makes it possible to reduce large intermediate values while computing a result modulo m. For instance, `(123 × 456) mod 10` can be computed from the last digits: `(3 × 6) mod 10 = 8`.

Negative values need care in programming languages because the remainder operator may return a negative result. A normalized residue is often written in `[0, m-1]`; normalize with a language-appropriate expression so array indices and comparisons behave consistently. Also ensure the multiplication does not overflow before applying the modulus. Use a wider integer, modular multiplication routine, or a big integer when bounds require it.

### Exponentiate by repeated squaring

To compute `a^n mod m`, repeated multiplication uses n-1 multiplications. Binary exponentiation uses the binary representation of n: square the base at each step and multiply it into the result when the current bit is one. This takes `O(log n)` modular multiplications. Reducing after each multiplication keeps values smaller, subject to overflow safety for the multiplication itself.

For example, `3^13 mod 7` can be computed by repeated squaring: powers at exponents 1, 2, 4, and 8 are 3, 2, 4, and 2 modulo 7. Since 13 is 8+4+1, multiply `2×4×3`, which is 24 and reduces to 3 modulo 7. The binary method is a practical building block for modular arithmetic and cryptographic algorithms, though real cryptography requires vetted libraries and constant-time implementations.

### Know when division is allowed

There is no ordinary division operation that always preserves congruence. A modular inverse of a exists only when a and m are coprime. If an inverse exists, it is a value x such that `ax ≡ 1 (mod m)`, and division by a can be represented by multiplication by x. For prime modulus p, every nonzero residue has an inverse; for composite modulus, some nonzero values do not.

The Euclidean algorithm computes the greatest common divisor and can be extended to find inverse coefficients. Check the gcd before claiming an inverse. This condition matters in modular equations, combinatorics modulo a prime, and hash arithmetic; silently dividing can produce a wrong result.

### Use the Euclidean algorithm

For positive integers a and b, repeatedly replace `(a,b)` with `(b, a mod b)` until the remainder is zero. The last nonzero value is the greatest common divisor. The method works because the common divisors of a and b are exactly the common divisors of b and `a mod b`. Each remainder is smaller than its predecessor, so the process terminates in logarithmically many steps.

The extended algorithm also tracks coefficients x and y such that `ax+by=gcd(a,b)`. When the gcd is 1, reducing x modulo m gives the inverse of a modulo m. This directly connects gcd computation to modular division rather than treating inverses as a mysterious lookup.

### Avoid overflow in modular multiplication

Even if a and b are reduced to less than m, their product can be as large as nearly `m²`, which may overflow a fixed-width integer before the remainder is taken. Use a wider type if it safely covers the product, a repeated-addition or doubling method, or a big-integer library. Signed overflow may be undefined in some languages, so do not rely on wraparound unless the language and operation specify it.

When implementing binary exponentiation, test exponent zero, modulus one, and bases larger than the modulus. Use normalized residues after every operation and verify small cases against direct arithmetic. For cryptographic uses, prefer audited libraries; arithmetic correctness alone does not protect against timing leaks or weak parameter choices.

### Apply Fermat's theorem only under its conditions

If p is prime and p does not divide a, Fermat's little theorem says `a^(p-1) ≡ 1 (mod p)`. It can reduce exponents modulo p−1 in appropriate expressions and gives `a^(p-2)` as the inverse of a modulo p. The conditions matter: p must be prime and a must not be zero modulo p. Applying the exponent reduction blindly for a composite modulus can fail.

Euler's theorem generalizes to `a^φ(m) ≡ 1 (mod m)` when a and m are coprime, where φ counts residues relatively prime to m. For small values, list residues and verify the statement. In real cryptographic code, parameter generation and side-channel resistance require more than these identities.

### Check congruence solutions

To solve `ax ≡ b (mod m)`, let `g=gcd(a,m)`. A solution exists only if g divides b. If it does, divide the equation by g and solve the reduced congruence, whose coefficient is invertible modulo `m/g`. There may be g distinct solutions modulo m in the original space.

This criterion prevents the common mistake of multiplying by an inverse that does not exist. Test a small example by enumerating residues to verify both existence and the number of solutions.

### Relate divisibility to residues

An integer a is divisible by m exactly when its residue modulo m is zero. This simple observation supports divisibility tests and proof shortcuts. A number's last digit gives its residue modulo 10; its last three digits give its residue modulo 1000. For divisibility by 3 or 9, the digit sum preserves the value modulo 3 or 9 because each power of 10 is congruent to 1 in those moduli.

Congruence also helps check large arithmetic. To test a claimed identity, compare both sides modulo several small values. A mismatch disproves the identity immediately; agreement is a useful check but not always a proof unless the moduli collectively establish the required bound or equality.

### Keep modular formulas tied to the modulus

Residues modulo different moduli describe different equivalence classes. A value reduced modulo 7 cannot be substituted into an expression whose final interpretation is modulo 11 without tracking the original integer or proving a compatible relationship. State the modulus next to each congruence and keep it consistent throughout a derivation.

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
