# Recurrences and Induction

A recursive algorithm splits a problem into smaller inputs. A recurrence describes how its cost depends on those smaller cases.

<!-- hero: maths -->

**Track 08: Discrete Maths and Combinatorics · Lecture 54 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Match the recurrence to the algorithm, derive a bound, then prove the claim..
> - **Useful model:** The recurrence is S(n)=S(n−1)+n with S(0)=0; expanding gives n+(n−1)+…+1=n(n+1)/2.
> - **Main risk:** Use induction to prove the formula, and use a recurrence tree or other method to derive the guess.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Match the recurrence to the algorithm, derive a bound, then prove the claim.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/08-discrete-maths-and-combinatorics/04-recurrences-and-induction.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Match the recurrence to the algorithm, derive a bound, then prove the claim..** A recurrence specifies base cases and a rule such as T(n)=2T(n/2)+n.

## A concrete situation

A recursive algorithm splits a problem into smaller inputs. A recurrence describes how its cost depends on those smaller cases. A recurrence specifies base cases and a rule such as T(n)=2T(n/2)+n. Recursion trees reveal work per level; substitution proposes a bound and induction verifies it. Strong induction lets a case rely on several smaller cases. A recurrence is only valid when it matches the algorithm’s actual subproblem sizes and combine work.

```mermaid
flowchart TD
  A[Base case] --> B[Recurrence rule] --> C[Propose bound] --> D[Prove by induction]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
function sumTo(n) { return n <= 0 ? 0 : n + sumTo(n - 1); }
console.log("sumTo(5):", sumTo(5));
```

Verified output:

```text
sumTo(5): 15
```

Recursion trees reveal work per level; substitution proposes a bound and induction verifies it. Strong induction lets a case rely on several smaller cases. A recurrence is only valid when it matches the algorithm’s actual subproblem sizes and combine work.

> [!model]
> The recurrence is S(n)=S(n−1)+n with S(0)=0; expanding gives n+(n−1)+…+1=n(n+1)/2.

> [!pitfall]
> **Common mistake:** Dropping base cases or the combine cost can produce a plausible but wrong complexity. Use induction to prove the formula, and use a recurrence tree or other method to derive the guess.

## Applied design notes

### Derive, then verify a recurrence

For merge sort, two halves of about n/2 are sorted recursively and merging costs proportional to n, so T(n)=2T(n/2)+cn with a constant-time base case. A recursion tree has about log2(n) levels; each level does roughly cn total merge work, giving O(n log n). This tree suggests the bound, while induction can prove a chosen upper bound by substituting the inductive hypothesis into the recurrence.

Do not infer a recurrence from the name of an algorithm. Count actual recursive calls, subproblem sizes, and nonrecursive work. Uneven splits may require a different sum. A recurrence that omits copying, partitioning, or a second recursive call can understate cost. State whether n is a power of two for a clean hand derivation, then explain why floors and ceilings do not change the asymptotic bound.

## Solve a recurrence by expanding it

Consider `T(n) = 2T(n/2) + n`, with `T(1)=1` and n a power of two. Expand one level: `2(2T(n/4)+n/2)+n = 4T(n/4)+2n`. After k levels, the expression is `2^k T(n/2^k)+kn`. When `n/2^k=1`, k is `log₂ n`, so the total is `nT(1)+n log₂ n`, which grows as `n log n`.

The expansion shows the work by level: each level performs total work n, and the recursion has `log₂ n` levels. This recursion models merge sort because splitting creates two half-size subproblems and merging costs linear time. The derivation also states assumptions about input sizes and base cases instead of relying only on a memorized theorem.

### Use induction to verify a proposed bound

To prove an upper bound such as `T(n) ≤ c n log₂ n`, first choose a base case constant c large enough for the smallest input. Then assume the bound holds for smaller subproblems and substitute it into the recurrence. For `2T(n/2)+n`, the substitution yields at most `c n log₂(n/2)+n = c n log₂ n - c n + n`, which is no larger than `c n log₂ n` for c at least 1. This establishes the induction step for the chosen model.

For recurrences with uneven splits, floors, or multiple kinds of work, state how integer rounding affects the argument. An asymptotic result describes growth for large n; it does not give exact runtime for small inputs or account for constants, memory allocation, and cache behavior.

### Match the recurrence to the algorithm

Write a recurrence from the actual subproblem structure. A loop that halves n once and does constant work gives `T(n)=T(n/2)+O(1)`, or logarithmic time. Two recursive calls on halves plus linear combining work gives `2T(n/2)+O(n)`. A recurrence with one half-size call and a linear scan is `T(n/2)+O(n)`, which is linear overall because the geometric costs shrink across levels.

Check that each recursive call makes progress toward the base case and that the recurrence counts all work, including partitioning, copying, or combining. A recurrence can be solved correctly but describe the wrong algorithm if a hidden scan or allocation was omitted.

### Compare recursion trees and substitution

A recursion tree gives a visual estimate of work by level. For `T(n)=3T(n/2)+n`, level k has `3^k` subproblems of size `n/2^k`, so its total non-recursive work is `n(3/2)^k`. The leaves appear after about `log₂ n` levels, and the work grows toward the bottom; the leaf count is `3^(log₂ n)=n^(log₂ 3)`. This suggests `Θ(n^(log₂ 3))` growth, which the Master Theorem can formalize under its conditions.

Substitution proves a proposed bound by plugging it into the recurrence and checking the inequality. The recursion tree helps guess the bound; substitution verifies it. For a lower bound, show the recurrence contributes at least the claimed amount. Upper and lower bounds together establish a tight asymptotic class.

### State the recurrence's domain

Recurrences usually apply above a base-case threshold and may require n to be a power of two for a clean derivation. Floors and ceilings change details but often not the asymptotic class. A recurrence with a non-shrinking branch may not terminate, and one with a nonconstant number of branches may require a different analysis.

When using a theorem, check its hypotheses: subproblem sizes, number of branches, and the relationship between combine work and `n^(log_b a)`. The theorem is a shortcut after the model is correct, not a replacement for deriving what the algorithm does.

### Solve a linear recurrence by its characteristic equation

For a recurrence such as `F(n)=F(n-1)+F(n-2)`, try a solution of the form `r^n`. Substitution gives `r^n=r^(n-1)+r^(n-2)`, and dividing by `r^(n-2)` yields `r²-r-1=0`. The roots determine the general form; initial values select the constants. The dominant root controls exponential growth. This method complements recursion trees, which are more directly useful for divide-and-conquer cost recurrences.

The recurrence's initial conditions are essential. The same recurrence with different starting values produces a different sequence. Verify the derived closed form against the base cases and the first few recurrence steps. Exact formulas can be mathematically correct yet numerically unstable for large n when implemented with floating point.

### Compare asymptotic bounds correctly

Big-O is an asymptotic upper bound; Big-Ω is a lower bound; Big-Θ is a tight bound up to constant factors. `O(n²)` is a true upper bound for an `O(n log n)` algorithm too, but it is less informative. A good analysis gives the tightest justified class under the stated model and separates worst-case, average-case, and best-case behavior.

### Analyze a geometric sum explicitly

Binary search performs constant work at each step while halving the input, so the recurrence is `T(n)=T(n/2)+c`. Expanding gives `c+c+c+…` for about `log₂ n` levels, hence `Θ(log n)`. A loop that processes n items at the first level, then n/2, n/4, and so on has total work `n+n/2+n/4+… < 2n`, hence `Θ(n)`. Recognizing a geometric series often solves these recurrences directly.

If each level's work grows rather than shrinks, the leaves may dominate. For `aT(n/b)+f(n)`, compare f(n) with the total recursive contribution around `n^(log_b a)`, but verify the theorem's regularity conditions. The tree view explains the case; the theorem packages the repeated comparison.

## Practice

**Scenario:** A recursive algorithm splits a problem into smaller inputs. A recurrence describes how its cost depends on those smaller cases.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The recurrence is S(n)=S(n−1)+n with S(0)=0; expanding gives n+(n−1)+…+1=n(n+1)/2. S(0)=0 and S(n)=S(n−1)+n for n>0.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **What are the base case and recurrence for sumTo(n)?**
>
> S(0)=0 and S(n)=S(n−1)+n for n>0.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why must a recurrence include combine work?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. The algorithm performs that work in addition to its recursive calls.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Recurrence:** the central state or rule being studied here.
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

Continue with [next lesson](../05-graphs-for-counting-and-paths/README.md).

# Supplementary Study Notes

## Solve the recurrence by its work per level

For merge sort, `T(n)=2T(n/2)+cn`. At the first level, merging costs `cn`. At the next level there are two subproblems, each of size n/2, so their total merge work is again about `cn`. This remains true for approximately `log2(n)` levels until the subproblems reach constant size, giving `Theta(n log n)` total work. A recursion tree predicts the answer; substitution or induction can prove a bound with appropriate constants and a checked base case.

Binary search has one half-size subproblem and constant extra work per level, so its recurrence has logarithmically many levels but constant work at each level. Naive recursive Fibonacci makes overlapping subproblems and repeats the same work many times; memoization changes that recurrence by computing each state once. The shape of the recurrence matters more than the presence of recursion. For uneven or irregular splits, expand a few levels and sum the work rather than applying a theorem outside its assumptions.

## Supplementary case: recursive cost beyond merge sort

Binary search makes one recursive call on half the input and does constant work to inspect the midpoint, giving T(n)=T(n/2)+c and O(log n) levels. A naive recursive Fibonacci implementation makes two calls whose subproblems overlap, so its recurrence grows exponentially. The difference is not simply "recursion"; it is the number and sizes of subproblems and whether repeated work is cached.

Induction can verify a proposed solution. If T(n)=2T(n/2)+cn, hypothesize T(n) <= a*n*log2(n)+b*n and substitute the bound for each half. The proof requires choosing constants that absorb the combine term and checking the base case. A recurrence-tree estimate helps guess the form; substitution supplies a proof. The Master Theorem is convenient for common balanced recurrences but does not cover every irregular split or non-polynomial additive term. When conditions do not fit, expand the recurrence or use a recursion tree.

## Cheat Sheet

> [!cheatsheet]
> Recurrences and Induction — Master Cheat Sheet
>
> ### Core terms
> - Match the recurrence to the algorithm, derive a bound, then prove the claim
>
> ### Rule to remember
> Match the recurrence to the algorithm, derive a bound, then prove the claim.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
