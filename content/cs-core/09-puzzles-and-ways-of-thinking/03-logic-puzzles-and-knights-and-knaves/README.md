# Logic Puzzles and Knights and Knaves

People make statements under a rule that some always tell the truth and others always lie. Logical constraints can reduce the possibilities.

<!-- hero: method -->

**Track 09: Puzzles and Ways of Thinking · Lecture 61 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** Formalize statements and test every candidate assignment against the truth rules..
> - **Useful model:** The code enumerates assignments only; evaluate each statement under the puzzle’s truth rules to eliminate cases.
> - **Main risk:** Treat each possible assignment as a candidate and enforce every statement’s truth constraint.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** Formalize statements and test every candidate assignment against the truth rules.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/09-puzzles-and-ways-of-thinking/03-logic-puzzles-and-knights-and-knaves.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **Formalize statements and test every candidate assignment against the truth rules..** Translate each statement into a proposition about the speaker types.

## A concrete situation

People make statements under a rule that some always tell the truth and others always lie. Logical constraints can reduce the possibilities. Translate each statement into a proposition about the speaker types. A truth-teller’s statement must evaluate true; a liar’s statement must evaluate false. Enumerate the small assignment space and eliminate contradictions. For larger puzzles, use implications or a SAT-style constraint model.

```mermaid
flowchart TD
  A[Enumerate assignments] --> B[Evaluate statements] --> C[Reject contradictions] --> D[Keep consistent cases]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const possibilities = ["knight", "knave"];
for (const a of possibilities) for (const b of possibilities) console.log(`A=${a}, B=${b}`);
```

Verified output:

```text
A=knight, B=knigh
A=knight, B=knave
A=knave, B=knigh
A=knave, B=knave
```

A truth-teller’s statement must evaluate true; a liar’s statement must evaluate false. Enumerate the small assignment space and eliminate contradictions. For larger puzzles, use implications or a SAT-style constraint model.

> [!model]
> The code enumerates assignments only; evaluate each statement under the puzzle’s truth rules to eliminate cases.

> [!pitfall]
> **Common mistake:** Do not assume a speaker’s sentence is true just because it sounds plausible; truth depends on their assigned type. Treat each possible assignment as a candidate and enforce every statement’s truth constraint.

## Applied design notes

### Translate statements into constraints

Let K_A mean A is a truth-teller and K_B mean B is a truth-teller. The statement "A says B is a knave" expresses not K_B. A's role imposes the constraint that this statement is true exactly when K_A is true: K_A iff not K_B. Testing the four assignments shows the consistent cases are A knight/B knave and A knave/B knight. If the puzzle adds another statement, add its constraint and eliminate assignments that violate either speaker rule.

Enumerating a small truth table is not inelegant; it is a complete proof when all assignments are considered. For larger puzzles, implications, SAT solvers, or constraint propagation can reduce the search. Watch for self-reference and statements whose truth depends on the speaker's identity; translate the exact sentence before assigning truth values.

## Translate statements into truth conditions

A knight always tells the truth and a knave always lies. Let K mean “this speaker is a knight.” The statement “I am a knight” is true exactly when K is true, so it does not distinguish the two types: a knight's statement is true and a knave's statement is false, consistent with each. By contrast, “I am a knave” creates a contradiction for either type under the usual rules, which makes it a useful test of whether the puzzle is well formed.

For a statement such as “the other person is a knave,” write the truth condition explicitly. If the speaker is a knight, the claim must be true; if a knave, it must be false. Test both possible speaker types and eliminate inconsistent assignments. With several speakers, use variables for each identity and evaluate the statements under each candidate assignment.

### Beware self-reference and missing assumptions

Statements that refer to their own truth can create paradoxes or no consistent assignment. A puzzle must specify whether every person is exactly one type, whether everyone knows the rules, and whether statements can be about hypothetical worlds. If no assignment satisfies the truth rules, the correct result may be that the puzzle has no solution as written.

For larger puzzles, build a truth table or a constraint system. A small number of binary identities has a finite set of assignments, and each statement removes assignments that violate the rules. This exhaustive method is reliable when the state space is small; logical deduction can then explain why the surviving assignment is unique.

### Design questions that reveal identity

Some puzzles ask what one question to pose to an unknown speaker. First decide what answer each type would give under each candidate question. A reliable question makes the observable answer correspond to the same branch regardless of whether the respondent is truthful or lying. This can be done by asking what the other person would say and then interpreting the response carefully, but the exact construction depends on the puzzle's assumptions about language and knowledge.

Represent the question as a decision procedure: list the world states, the response under each state, and which states remain after each answer. The question is useful only if it partitions the possibilities so the next action is determined. Verify every row rather than relying on a verbal intuition about double negatives.

### Solve a two-speaker example systematically

Suppose A says “B is a knave” and B says “A and I are different types.” Test A as a knight: then B must be a knave. A knave's statement that the types differ is false, but if A is a knight and B a knave they do differ, so B's statement would be true, contradiction. Therefore A is a knave; A's statement is false, so B is a knight. B's claim that they differ is then true, consistent. Writing the assignments exposes the reasoning cleanly.

This method scales by enumerating candidate type assignments. For n speakers there are `2^n` assignments. Evaluate each person's statement under an assignment, then keep only assignments where each knight's claim is true and each knave's claim is false. If exactly one remains, the puzzle has a unique solution under the model.

### Separate wording from the formal model

Natural language can be ambiguous. “A says B is lying” might mean B's current statement is false, while “B always lies” is a rule about every statement B makes. Clarify whether a speaker can make multiple statements and whether truthfulness applies globally. Formal variables and truth conditions cannot repair an underspecified premise; they can reveal where clarification is needed.

### Use nested questions as Boolean operations

Asking “Would you say yes if I asked whether the door is safe?” can combine a liar/truth-teller rule with the underlying proposition, but only if the speaker understands the counterfactual and answers consistently. Formalize the inner proposition and compute the response for each type. Nested wording is not magic; it implements a truth-table transformation whose assumptions must hold.

For each candidate question, make a two-column table for knight and knave and record the answer when the proposition is true and false. A useful question makes one observable response correspond to the same proposition under both types. If the table does not have that property, the wording fails for at least one case.

### Count solutions, not just find one

A puzzle may ask whether the identities are determined uniquely. After finding one assignment, test whether another satisfying assignment exists. In a small puzzle, enumerate all 2^n assignments and check the statements. If multiple remain, the clues are insufficient; if none remain, the rules or clues are inconsistent.

## Practice

**Scenario:** People make statements under a rule that some always tell the truth and others always lie. Logical constraints can reduce the possibilities.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

The code enumerates assignments only; evaluate each statement under the puzzle’s truth rules to eliminate cases. If A is a knight, then B is a knave; if A is a knave, the claim that B is a knave is false, so B is a knight.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **How do you model “A says B is a knave”?**
>
> If A is a knight, then B is a knave; if A is a knave, the claim that B is a knave is false, so B is a knight.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why enumerate all assignments in a small logic puzzle?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. It guarantees no case is silently skipped and makes contradictions explicit.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **Knight:** the central state or rule being studied here.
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

## Make the truth rule explicit

For each speaker A, define a Boolean variable such as `K_A`, true when A is a knight. If A says "B is a knight," the statement's truth value is `K_B`. Under the standard rules, a knight's statement equals true and a knave's statement equals false, so the constraint is `K_A` if and only if `K_B`. For "B is a knave," use the negation of `K_B`. Evaluate all statements under each assignment and reject any assignment inconsistent with a speaker's role.

With four speakers, only 2^4 = 16 assignments need checking, so a truth table is practical and prevents circular verbal reasoning. Self-reference is different: "I am a knave" sets up a contradiction under the standard always-truthful/always-lying rules. Puzzle variants may change the rules or allow ambiguous statements. Write the exact convention first, then translate the literal statement before simplifying it.

## Supplementary strategy: truth assignments

For n speakers, there are 2^n possible assignments of knight or knave roles. A puzzle with four speakers has only 16 candidates, so a truth table is often faster and safer than verbal intuition. For each candidate, evaluate every statement under the rule that a knight's statement is true and a knave's statement is false. Reject a candidate as soon as one statement contradicts its speaker's role.

For statements about another person's type, use a Boolean variable such as K_A. "A says B is a knight" is the proposition K_B, constrained by whether A tells the truth. "A says I am a knave" is self-referential and has a different logical structure; translate the exact sentence rather than applying a memorized rule. Some puzzle variants allow people to lie inconsistently or answer questions strategically, so first confirm the standard always-truth/always-lie rule.

If the puzzle has a unique solution, show why all other assignments fail, not just why the proposed assignment works.

## Cheat Sheet

> [!cheatsheet]
> Logic Puzzles and Knights and Knaves — Master Cheat Sheet
>
> ### Core terms
> - Formalize statements and test every candidate assignment against the truth rules
>
> ### Rule to remember
> Formalize statements and test every candidate assignment against the truth rules.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.

## Next

Continue with [next lesson](../04-probability-puzzles-and-paradoxes/README.md).
