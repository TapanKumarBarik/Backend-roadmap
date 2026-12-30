# Labels, Annotation, Active Learning, and Weak Supervision

## What you will learn

- Measure annotator agreement and explain why agreement alone can hide a problem.
- Choose what to label next with a fixed review budget and compare that choice against random sampling.
- Keep human labels, rule votes and model-generated labels distinguishable in the training data.

## Before you start

Know how to hold out an evaluation set and how a classifier assigns scores. Review [splits and leakage](../../01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md) and [probability calibration](../../01-ml-foundations-and-evaluation/06-probability-calibration-and-error-analysis/README.md) as needed.

| Route | Read | Finish when you can |
| --- | --- | --- |
| Core | The label guide and the agreement example | Explain what the labels mean and where reviewers disagree |
| Hands-on | Picking the next records and combining rules | Compare two review queues and check which rule votes conflict |
| Advanced | Self-training and the evaluation plan | Design an experiment that can detect a bad labeling strategy |

> [!sixty]
> A label records somebody's answer to a specific question. Keep the question, the evidence the reviewer used and the date the answer became available. When human review is expensive, you can choose which records to send to reviewers, or generate tentative labels from rules or a model. Use a separate set of reliably reviewed examples to measure whether either choice helps.

## Write the label guide before training (Core)

A support team wants to route tickets that report a duplicate charge. “The customer said they were charged twice” and “two charges settled for the same order” are different targets. Decide which target your model predicts, then give reviewers the same definition.

| Field | Rule for this example |
| --- | --- |
| Record | One ticket with an order ID and a snapshot of the available receipt |
| Yes | Two settled charges can be tied to the same order |
| No | The evidence shows one settlement, or the charges concern different orders |
| Needs review | A charge is pending or the evidence is incomplete |
| Label time | The first time the record has enough evidence to apply the rule |

Ask two people to label the same sample independently. Give a third reviewer disagreements and the original evidence. Record the original decisions and the final decision. When a rule changes, increment its version and check whether old labels need another review. At model training time, include only labels that had arrived by the cutoff. [Delayed labels and feature freshness](../06-delayed-labels-and-feature-freshness/README.md).

## Measure agreement on ten tickets (Core)

These counts are constructed. Both reviewers see ten tickets. Reviewer A says “yes” twice. Reviewer B says “yes” once. Which records would you inspect first?

| | Reviewer B says yes | Reviewer B says no |
| --- | ---: | ---: |
| Reviewer A says yes | 1 | 1 |
| Reviewer A says no | 0 | 8 |

They agree on nine tickets. If you paired their answers independently while preserving each reviewer's overall yes and no rates, the expected agreement would be $0.2(0.1)+0.8(0.9)=0.74$. Cohen's kappa is $(0.90-0.74)/(1-0.74)\approx 0.615$. Report the full table alongside kappa. When duplicate charges are rare, both reviewers can agree on many negatives while still disagreeing about the few positives that matter. Kappa measures agreement between reviewers. An independently adjudicated sample is needed to estimate accuracy.

## Pick what to label next (Hands-on)

**Active learning** chooses which unlabeled records to send to people. For a binary classifier, uncertainty sampling is one starting point. Pick scores near 0.5 and ask a reviewer to resolve them. Add some random and diverse cases so the queue still sees unfamiliar records and regions where the model is confidently wrong. Remove near-duplicates from a batch so ten reviews do more than settle one template.

Predict which three records uncertainty sampling picks in the constructed pool below. Run the program and compare its choices with a seeded random draw of the same size. Review the choices aloud and explain what the two queues would miss.

```python
import random

pool = {"A": 0.10, "B": 0.48, "C": 0.92, "D": 0.51, "E": 0.55, "F": 0.77}
budget = 3
uncertain = sorted(pool, key=lambda key: (abs(pool[key] - 0.5), key))[:budget]
random_sample = random.Random(42).sample(list(pool), budget)
assert set(uncertain) == {"B", "D", "E"}
print("Uncertainty queue:", ", ".join(uncertain))
print("Random queue:", ", ".join(random_sample))
```

```text
Uncertainty queue: D, B, E
Random queue: F, A, E
```

Repeat this process at several labeling budgets. Keep the seed labels, budget, model and evaluation set the same for both methods. Compare the score against labels reviewed, and report subgroup coverage and time spent as well as accuracy.

## Combine rule votes (Hands-on)

**Weak supervision** produces tentative labels from rules or other imperfect sources. For a ticket, one rule might look for two settled payments and another might recognize a known duplicate-charge template. A rule can vote yes, vote no or abstain when the evidence it needs is missing. Preserve the individual votes so you can inspect disagreements.

Predict which rows below get a label. Run it, then copy the first rule as a fourth vote. Explain how two copies of one rule could make the output look more certain without adding evidence.

```python
votes = {
    "A": (1, 1, None),
    "B": (1, 0, None),
    "C": (None, None, None),
    "D": (0, None, 0),
}

def majority(votes_on_row):
    yes = votes_on_row.count(1)
    no = votes_on_row.count(0)
    return None if yes == no else int(yes > no)

labels = {row: majority(rule_votes) for row, rule_votes in votes.items()}
assert labels == {"A": 1, "B": None, "C": None, "D": 0}
print("Labels:", labels)
print("Coverage:", sum(label is not None for label in labels.values()), "of", len(labels))
```

```text
Labels: {'A': 1, 'B': None, 'C': None, 'D': 0}
Coverage: 2 of 4
```

Coverage tells you how many rows received a tentative label. To estimate quality, compare those labels with independently reviewed examples, including rows that triggered conflicting rules. Never use weak votes to create the test labels for the same rules.

## Add model-generated labels carefully (Advanced)

In **self-training**, fit a model on human labels, use it to predict some of the unlabeled examples, then fit again with the high-confidence predictions added as tentative labels. This is one form of semi-supervised learning. Keep the original score, the model version and the source of each label. A high score can still be wrong, especially on groups that had few examples in the first training set.

Try three experiments on the same frozen, independently reviewed test set. Fit on reviewed labels alone, on reviewed labels plus weak votes, and on reviewed labels plus pseudo-labels. Set any confidence cutoff using validation data. Compare false-negative rates, label coverage and performance on rare ticket categories. Stop adding tentative labels if the validated model degrades or a subgroup stops meeting the acceptance criteria.

## Practice

**Core.** On a new batch, two reviewers agree on every negative but disagree on most positives. What would you change before paying for more labels?

<details><summary>Compare your answer</summary>

Adjudicate a sample of positive and disputed cases, clarify which evidence satisfies the rule, and measure agreement and accuracy on that sample. Keep a representative audit sample as well so targeted review does not distort the estimate of prevalence.

</details>

**Hands-on.** Set a review budget of three. Reserve one review for a random draw and take the other two from the uncertainty queue. Prevent duplicate selections. Explain how you would compare the two queues when the labeling budget increases.

## Cheat sheet

> [!cheatsheet] Label quality and review
> ### Measure
> - Report raw agreement, agreement by class and the disagreements an adjudicator resolved.
> - Measure labeling methods on the same independently reviewed examples.
> ### Keep
> - Store label time, definition version, provenance and whether the label is final.
> - Preserve rule votes and record abstention separately from a negative vote.

## Next

Use the label timestamps when you build [point-in-time features](../08-feature-stores-offline-online-and-point-in-time-joins/README.md).
