# Sets, Relations and Functions

A service maps user IDs to profiles, while permissions relate users to resources. Both are examples of mathematical structures over sets.

<!-- hero: maths -->

**Track 08: Discrete Maths and Combinatorics · Lecture 51 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Check whether a mapping is single-valued and whether its domain and codomain are explicit..
> - **Useful model:** The relation models pairs; an access-control implementation must also check identity, policy, and current state.
> - **Main risk:** Use relations for general many-to-many links and functions for single-valued mappings.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Check whether a mapping is single-valued and whether its domain and codomain are explicit.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/08-discrete-maths-and-combinatorics/01-sets-relations-and-functions.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Check whether a mapping is single-valued and whether its domain and codomain are explicit..** A set is a collection of distinct elements.

## A concrete situation

A service maps user IDs to profiles, while permissions relate users to resources. Both are examples of mathematical structures over sets. A set is a collection of distinct elements. A relation is a subset of a Cartesian product and can model links such as “user can access resource.” A function assigns each input exactly one output. Injective functions preserve distinctness; surjective functions cover every element of the codomain; bijections do both.

```mermaid
flowchart TD
  A[Domain set] --> B[Relation pairs] --> C{One output per input?}
  C -->|yes| D[Function]
  C -->|no| E[General relation]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const relation = [["u1", "fileA"], ["u1", "fileB"], ["u2", "fileB"]];
const targets = relation.filter(([user]) => user === "u1").map(([, resource]) => resource);
console.log("u1 can access:", targets.join(", "));
```

Verified output:

```text
u1 can access: fileA, fileB
```

A relation is a subset of a Cartesian product and can model links such as “user can access resource.” A function assigns each input exactly one output. Injective functions preserve distinctness; surjective functions cover every element of the codomain; bijections do both.

> [!model]
> The relation models pairs; an access-control implementation must also check identity, policy, and current state.

> [!pitfall]
> **Common mistake:** A relation can map one input to many outputs; a function cannot. Use relations for general many-to-many links and functions for single-valued mappings.

## Applied design notes

### Test whether a relation is a function

Let users U and files F be sets. A permission relation R is a subset of U -> F; one user can be related to many files, and one file to many users. A function f:U -> F assigns each user exactly one file. If a user may have several permissions, model that as a relation or as a function into a set of permissions, not a single-valued user-to-file function.

Function properties depend on the declared domain and codomain. Injective means distinct inputs have distinct outputs; surjective means every codomain element is reached. A bijection supports a one-to-one correspondence and therefore equal finite set sizes. In software, these ideas help distinguish a unique identifier mapping from a many-to-many association table. Always name the domain: a function can be well-defined on one subset and undefined outside it.

## Practice

**Scenario:** A service maps user IDs to profiles, while permissions relate users to resources. Both are examples of mathematical structures over sets.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The relation models pairs; an access-control implementation must also check identity, policy, and current state. Yes, if every input in the domain is related to exactly one output.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Can a relation be a function?**
>
> Yes, if every input in the domain is related to exactly one output.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. What makes a function bijective?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. It is both injective and surjective.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Set:** the central state or rule being studied here.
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

Continue with [next lesson](../02-counting-permutations-and-combinations/README.md).

# Supplementary Study Notes

## Choose the right mathematical object

Let users be a set U and files a set F. If one user can access several files and one file can be shared by several users, permissions form a relation R contained in the Cartesian product U x F. A function from U to F would assign exactly one file to every user and therefore cannot represent this many-to-many relationship directly. A function from U to the power set of F can map each user to the set of files they can access.

Use injectivity to reason about uniqueness, surjectivity to reason about coverage, and bijectivity when both are required. An inverse function exists only for a bijection between the relevant domain and range. This helps compare representations: if two encodings are in one-to-one correspondence, they have the same number of states. Before writing a formula, identify the domain, codomain, and whether elements are ordered; these determine what a relation or function actually says.

## Supplementary case: cardinality and inverses

For finite sets, a bijection from A to B pairs every element of A with exactly one distinct element of B and covers B, so the sets have equal size. An injection from a finite set A into B proves |A|?|B|. A surjection from A onto B proves |A|?|B|. These ideas can establish that two representations contain the same number of states without listing every state.

Relations compose: if A relates to B and B relates to C, their composition relates A to C when some intermediate B satisfies both links. Functions are relations with exactly one output for each domain element. An inverse relation exists for any relation, but an inverse function requires the original function to be bijective. If two user IDs map to the same account, reversing the mapping does not determine one user.

In databases, foreign-key relations commonly represent many-to-one links; unique constraints impose injectivity on a key. The mathematical definition helps explain why uniqueness and total coverage are separate constraints.

## Cheat Sheet

> [!cheatsheet]
> Sets, Relations and Functions — Master Cheat Sheet
>
> ### Core terms
> - Check whether a mapping is single-valued and whether its domain and codomain are explici
>
> ### Rule to remember
> Check whether a mapping is single-valued and whether its domain and codomain are explicit.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
