# Regression or Classification, and Choosing a Model Family

## What You Will Learn

- Turn one business question into both a regression and a classification problem, and say what each answer lets you do that the other does not.
- Say what changes when a row can carry several labels at once (multilabel), and score a multilabel answer by hand.
- Walk a small model-selection tree (how much data, must a person read it, how fast, what kind of features), and name the measurement behind every branch.

## Before You Start

- [Your First Model in 20 Minutes](../00-your-first-model-in-20-minutes/README.md): the words feature, label, baseline and held-out rows, and the average miss. If you have not read it, read its sections 1 to 4 first.
- You can read short Python programs.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---:|---|
| Core | In 60 Seconds, Why This Matters, and sections 1 to 4 | about 14 minutes, plus about 10 minutes running the programs | Frame a question both ways, pick the matching baseline, and use the model-selection tree and table |
| Hands-on | 5 to 11, and Practice | about 17 minutes, plus running the programs | Score a multilabel model, see what data size, readability, feature types, speed and interactions do to the choice, and avoid the common mistakes |
| Advanced | 12, and the advanced practice | optional, about 2 minutes | Compare two families split by split when the gap is small |

Reading time counts the prose at 210 words a minute (the figure the site uses), with code and its output left out.

## In 60 Seconds

The same business question can be put to a model as a number ("how many days until this customer cancels?") or as a yes/no ("will this customer cancel within 30 days?"). The number is **regression**; the yes/no is **classification**; and when each row can carry several yes/no labels at once (an article tagged sports and politics) it is **multilabel** classification. The number can always be cut into a yes/no later; the yes/no can never be turned back into a number, so the choice of framing decides what the answer can be used for.

Once the question is framed, you pick a **model family** (a linear model, a tree, a forest, boosted trees, nearest neighbours). There is no best family: on the four small tables measured in this lesson a plain linear model beat or matched boosted trees on three of them, and trees won only where the answer depends on a combination of features.

| Situation | Try first | Measured on |
|---|---|---|
| A person must read the reasons | a linear model on few features, or a tree of depth 3 | breast cancer: depth-3 tree 0.926, logistic regression 0.977 |
| Very little data (under about 200 rows) | a regularised linear model on scaled features | digits: with 50 images, 0.788 against 0.672 for boosting |
| Answers needed very fast | a linear model or a shallow tree | digits: forests and boosting about 200 times slower to answer |
| The answer depends on a combination of features | boosted trees | constructed table: a line scored 0.496, boosting 0.901 |

The number that tells you it worked is not the family's name but the gap to the baseline on held-out rows, so the first step for every framing is the baseline of section 3.

> [!TIP]
> **The Golden Rule of Choosing a Model:** Frame the question by what the answer will be used for, score the matching baseline, and then let measurements on your own held-out rows pick the family. A rule of thumb about families (including the tree in this lesson) tells you what to try first, not what will win.

---

## Why This Matters (Core)

Two teams are given the same request: "find the customers who are about to leave". One builds a model that outputs a probability of cancelling within 30 days; the other builds a model that outputs the number of days left. Months later the first team cannot answer "who will leave within a week?" because the model only knows about 30 days, and the second team cannot say how many customers to expect to lose this month without turning each number into a yes/no by hand. Neither is wrong. Each framing makes some questions easy and some impossible, and the cost of choosing badly is found late.

After the framing comes a second, equally early choice: which family of model. It is easy to pick one by fashion ("boosted trees win on tables"). The honest way is to try a few on held-out rows, and to know in advance which situations (little data, a duty to explain, a speed limit) should shift your first try. This lesson gives you the tree that does that, with a measurement behind every branch, on data you can load offline.

> **Real data.** Four tables that ship with scikit-learn: the diabetes data (442 patients, a number to predict), breast cancer (569 samples, yes/no), digits (1,797 images of handwritten digits) and, for one section, a table constructed for the lesson and labelled as such. They are small: the findings are findings about small tables, and the lesson says where that limits them.

## 1. One Business Question, Two Framings (Core)

> **A constructed scenario, not a documented incident.** A subscription service wants to act before customers leave. The table below is invented for this lesson: eight customers who have all cancelled, and how many days each lasted.

| Customer | A | B | C | D | E | F | G | H |
|:---|---:|---:|---:|---:|---:|---:|---:|---:|
| Days until cancelling | 5 | 12 | 28 | 31 | 34 | 45 | 90 | 200 |

**Framing 1, regression:** predict the number of days. **Framing 2, classification:** predict a yes/no, "will the customer cancel within 30 days?". Both come from the same column. The baselines also come from the same table, and they differ: for a number, answer with the average (or the median); for a yes/no, answer with the most frequent class.

**Your turn.** What is the average of the eight numbers, and how many customers cancel within 30 days? Is "always answer no" a good baseline for the yes/no framing?

<details><summary>Answer</summary>

The days add up to 445, so the average is 55.6. Customers A, B and C (5, 12 and 28 days) cancel within 30 days: 3 yes and 5 no. "Always no" is right for 5 of 8 customers, which is 62.5%. A model for this framing has to beat 62.5%, not 50%.

</details>

The program prints the baselines of both framings, the counts for other windows, and a quirk of a yes/no label. It uses only the standard library, so you can run it in the page.

```python
"""One business question, two framings, on a table you can read. Standard library only, so it runs in the page.

A constructed table (invented numbers, no real customers): eight customers who have all cancelled, and the number of days each lasted before cancelling.
"""

days = {"A": 5, "B": 12, "C": 28, "D": 31, "E": 34, "F": 45, "G": 90, "H": 200}
numbers = sorted(days.values())
CUT = 30


def average_miss(truth, answer):
    return sum(abs(t - answer) for t in truth) / len(truth)


# Framing 1, regression: predict the number of days. Baselines: the average and the median.
mean = sum(numbers) / len(numbers)
median = (numbers[3] + numbers[4]) / 2
print("framing 1: how many days until the customer cancels?  (a number)")
print(f"  baseline 'always the average ({mean:.1f} days)': average miss {average_miss(numbers, mean):.1f} days")
print(f"  baseline 'always the median ({median:.1f} days)':  average miss {average_miss(numbers, median):.1f} days")

# Framing 2, classification: predict 'cancels within 30 days'. Baseline: the most frequent class.
within = {name: d <= CUT for name, d in days.items()}
yes = sum(within.values())
print(f"\nframing 2: will the customer cancel within {CUT} days?  (yes or no)")
print(f"  {yes} yes and {len(days) - yes} no; baseline 'always {'yes' if yes > len(days) / 2 else 'no'}' is right for {max(yes, len(days) - yes)} of {len(days)} customers")

# What each label lets you do. The number can be cut at any window afterwards; the yes/no cannot be turned back into days.
print("\nthe same column of days, cut at other windows (framing 1 can answer them all; framing 2 only the one it was trained on):")
for window in (7, 14, 30, 60, 120):
    print(f"  cancels within {window:3d} days: {sum(d <= window for d in numbers)} of {len(numbers)}")

# The cliff in a yes/no label: customers 3 days apart can be in different classes, customers 23 days apart in the same one.
print(f"\nC lasted {days['C']} days (yes) and D {days['D']} days (no): 3 days apart, different labels.")
print(f"A lasted {days['A']} days and C {days['C']} days: 23 days apart, the same label.")
```

**Observed output (Python 3.13.14, standard library only):**

```text
framing 1: how many days until the customer cancels?  (a number)
  baseline 'always the average (55.6 days)': average miss 44.7 days
  baseline 'always the median (32.5 days)':  average miss 36.6 days

framing 2: will the customer cancel within 30 days?  (yes or no)
  3 yes and 5 no; baseline 'always no' is right for 5 of 8 customers

the same column of days, cut at other windows (framing 1 can answer them all; framing 2 only the one it was trained on):
  cancels within   7 days: 1 of 8
  cancels within  14 days: 2 of 8
  cancels within  30 days: 3 of 8
  cancels within  60 days: 6 of 8
  cancels within 120 days: 7 of 8

C lasted 28 days (yes) and D 31 days (no): 3 days apart, different labels.
A lasted 5 days and C 28 days: 23 days apart, the same label.
```

What to notice:

- **The two framings have two different baselines:** the average (55.6 days) misses by 44.7 days on this table and the median (32.5 days) by 36.6; "always no" is right for 5 of 8 customers.
- **One column answers many questions.** Cut the same numbers at 7, 14, 30, 60 or 120 days and you get 1, 2, 3, 6 or 7 customers out of 8. A model that predicts the number can serve all of those windows; a model trained on the 30-day label can only serve that one.
- **A yes/no label has a cliff.** Customers C (28 days) and D (31 days) are 3 days apart and get different labels, while A (5 days) and C (28 days) are 23 days apart and get the same one. Whatever the model learns from the label, it cannot learn that C and D are nearly alike.
- **The number has its own price:** the 200-day customer pulls the average up to 55.6 days, far from most customers. Numbers with a long tail are harder to predict well than a yes/no about the middle of them.

**Try it.** *Predict:* if customer H had lasted 60 days instead of 200, which baseline would change more, the average or the median? *Run:* change `"H": 200` to `"H": 60` and press Run. *Explain:* why?

<details><summary>Answer</summary>

The average changes: it falls from 55.6 to 38.1 days and its average miss from 44.7 to 20.2, while the median stays at 32.5 days (its miss changes only from 36.6 to 19.1, because the far customer is no longer far). The average is pulled by every value, so one extreme customer moves it; the median counts only which side each customer is on.

</details>

What each answer lets you do:

| | Regression: a number | Classification: a yes/no (or a probability) |
|---|---|---|
| Rank customers | yes: soonest first | yes, by probability |
| Choose a different window later | yes: cut the number anywhere | no: a new label and a new model |
| Plan capacity ("how many will we lose?") | add up the numbers per window | add up the yes answers or probabilities |
| Act directly ("call this customer") | needs a cut to be chosen | one decision per customer |
| Say how bad a mistake is | by how many days | only right or wrong |

## 2. A Number Against a Yes/No, on Real Data (Core)

Now the same comparison on real rows: the 442 diabetes patients of the previous lesson. As a number: how far will the disease progress (the label)? As a yes/no: will progression reach 200 (28.7% of the patients do)? Both come from the same column, so we can build both models and compare what each is good for.

For the yes/no we want a score for ranking. The usual one is the **ranking score** (ROC AUC): take every pair of one "yes" patient and one "no" patient, and count in how many pairs the "yes" patient was given the higher number. Six patients by hand:

**The problem.** Score how well a model's numbers put the "yes" patients above the "no" patients.

**The numbers.** The model's numbers for the patients whose progression reached 200 (yes): 210, 150, 260. For the others (no): 120, 160, 180.

**The formula.**

$$\text{AUC} = \frac{\text{pairs in which the yes patient has the higher number}}{\text{all pairs of one yes and one no patient}}$$

| Symbol | Meaning |
|:---:|:---|
| a pair | one yes patient and one no patient: $3 \times 3 = 9$ pairs here |
| the higher number | the model's number for the patient, a regression output or a probability |
| AUC | between 0 and 1: 0.5 is no better than chance, 1 puts every yes patient above every no patient |

**The substitution.** 210 beats all three no numbers, 150 beats only 120, 260 beats all three: $3 + 1 + 3 = 7$ pairs out of 9, so AUC $= 7/9 = 0.778$.

**What the number means.** It is the chance that a randomly chosen yes patient is ranked above a randomly chosen no patient. It has no unit, and it does not depend on where you put the cut: that is why it can score a regression number (cut later) and a classifier's probability alike.

```python
"""The ranking score (ROC AUC) by counting pairs. Standard library only, so it runs in the page.

Six test patients with the number a regression gave each, and whether the progression really reached 200. The numbers are constructed for this lesson.
"""
yes_patients = [210, 150, 260]          # the model's numbers for the patients whose progression reached 200
no_patients = [120, 160, 180]           # the model's numbers for the patients whose progression did not

pairs = [(y, n) for y in yes_patients for n in no_patients]
wins = sum(y > n for y, n in pairs) + 0.5 * sum(y == n for y, n in pairs)
print(f"{len(pairs)} pairs of one 'yes' patient and one 'no' patient")
for y, n in pairs:
    print(f"  yes {y} against no {n}: {'yes ranked higher' if y > n else 'no ranked higher'}")
print(f"\nranking score (AUC) = {wins:g} / {len(pairs)} = {wins / len(pairs):.3f}")
```

```text
9 pairs of one 'yes' patient and one 'no' patient
  yes 210 against no 120: yes ranked higher
  yes 210 against no 160: yes ranked higher
  yes 210 against no 180: yes ranked higher
  yes 150 against no 120: yes ranked higher
  yes 150 against no 160: no ranked higher
  yes 150 against no 180: no ranked higher
  yes 260 against no 120: yes ranked higher
  yes 260 against no 160: yes ranked higher
  yes 260 against no 180: yes ranked higher

ranking score (AUC) = 7 / 9 = 0.778
```

The program below builds both models on all ten features, with 30 random splits for each, and scores the number as a number and as a ranking.

```python
"""The same question asked two ways. Real data: the 442 diabetes patients. As a number: how far will the disease progress? As a yes/no: will progression reach 200?
Linear regression and logistic regression on all ten features (scaled), 30 random splits."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.dummy import DummyRegressor
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import accuracy_score, mean_absolute_error, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_diabetes(scaled=False)
X, y = data.data, data.target
CUT = 200
print(f"{len(y)} patients; progression reaches {CUT} for {(y >= CUT).mean():.1%} of them\n")

rows = {k: [] for k in ("base_mae", "reg_mae", "reg_auc", "clf_auc", "majority", "reg_acc", "clf_acc", "reg_recall", "clf_recall")}
for seed in range(30):
    Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, random_state=seed)
    ca, cb = (ya >= CUT).astype(int), (yb >= CUT).astype(int)

    reg = make_pipeline(StandardScaler(), LinearRegression()).fit(Xa, ya)           # framing 1: predict the number
    number = reg.predict(Xb)
    clf = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)).fit(Xa, ca)   # framing 2: predict the yes/no directly
    chance = clf.predict_proba(Xb)[:, 1]

    rows["base_mae"].append(mean_absolute_error(yb, DummyRegressor().fit(Xa, ya).predict(Xb)))
    rows["reg_mae"].append(mean_absolute_error(yb, number))
    rows["reg_auc"].append(roc_auc_score(cb, number))              # does the NUMBER rank the high-progression patients first?
    rows["clf_auc"].append(roc_auc_score(cb, chance))
    rows["majority"].append(1 - cb.mean())
    rows["reg_acc"].append(accuracy_score(cb, number >= CUT))      # the number turned into a yes/no afterwards
    rows["clf_acc"].append(accuracy_score(cb, chance >= 0.5))
    rows["reg_recall"].append(recall_score(cb, number >= CUT))
    rows["clf_recall"].append(recall_score(cb, chance >= 0.5))

m = {k: np.mean(v) for k, v in rows.items()}
print("as a number (regression)")
print(f"  average miss: baseline {m['base_mae']:.1f}, linear regression {m['reg_mae']:.1f}")
print("as a yes/no (classification: 'will progression reach 200?')")
print(f"  accuracy: always 'no' {m['majority']:.3f}; classifier {m['clf_acc']:.3f}; the regression number cut at 200 {m['reg_acc']:.3f}")
print(f"  recall of the 'yes' patients: classifier {m['clf_recall']:.3f}; the regression number cut at 200 {m['reg_recall']:.3f}")
print(f"  ranking (ROC AUC): classifier {m['clf_auc']:.3f}; the regression number used as a score {m['reg_auc']:.3f}")
print(f"\n(means over 30 splits; the spread of the ROC AUC across splits is {np.std(rows['reg_auc']):.3f} for the regression number)")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
442 patients; progression reaches 200 for 28.7% of them

as a number (regression)
  average miss: baseline 64.7, linear regression 44.5
as a yes/no (classification: 'will progression reach 200?')
  accuracy: always 'no' 0.714; classifier 0.790; the regression number cut at 200 0.802
  recall of the 'yes' patients: classifier 0.544; the regression number cut at 200 0.480
  ranking (ROC AUC): classifier 0.844; the regression number used as a score 0.849

(means over 30 splits; the spread of the ROC AUC across splits is 0.036 for the regression number)
```

![A scatter of true progression against the regression model's predicted number for 111 test patients. Patients with truth of 200 or more are amber, others grey. A diagonal marks a perfect prediction, and a dashed vertical line at a predicted 200 turns the number into a yes/no answer; the line could be placed anywhere.](images/number-or-yes-no.svg)

*One regression number, cut at 200, becomes a yes/no. The cut could be at 150 or 250 without fitting another model.*

What to notice:

- **As a number, the model beats the baseline clearly:** the average miss falls from 64.7 to 44.5 points of progression.
- **As a yes/no, both framings beat "always no" (0.714)**: 0.790 for the classifier trained on the yes/no label and 0.802 for the regression number cut at 200.
- **The ranking quality is the same:** ROC AUC 0.844 for the classifier and 0.849 for the regression number, with a spread across splits of 0.036, so the 0.005 gap is noise. Training for the yes/no directly bought no ranking advantage here, and the number kept all the other uses.
- **The recall of the "yes" patients is poor either way** (0.544 and 0.480): about half are missed at these cuts. Where to put the cut is a decision about costs, and [the metrics lesson](../05-evaluation-metrics-regression-and-classification/README.md) and the [lesson on business value](../05-offline-metrics-business-value-and-when-to-abstain/README.md) take it up.
- **This is one data set.** It does not say that a regression always ranks as well as a classifier: it says to measure, and not to assume that a yes/no model is better because it was trained for the yes/no.

## 3. A Baseline for Each Kind of Problem (Core)

The baseline depends on the kind of answer. Each learns nothing from the features, so a model must beat it to be worth anything.

| Kind of problem | Baseline | What it tells you |
|---|---|---|
| Regression (a number) | the average of the train labels (or the median) | the average miss with no model |
| Binary classification | always the most frequent class | the accuracy a model must beat; balanced accuracy of this baseline is always 0.5 |
| Several classes | always the most frequent class | 1 over the number of classes if they are equal |
| Multilabel (several yes/no labels) | each label at its more common value | per-label accuracy and exact match of doing nothing |
| A series over time | the last value, or the value one season ago | the error of "nothing changes"; see [the splits lesson](../02-train-validation-test-splits-and-data-leakage/README.md) for one |

```python
"""A baseline for each kind of problem, on bundled data. Each answer ignores the features and learns nothing from them."""
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer, load_diabetes, load_digits
from sklearn.dummy import DummyClassifier, DummyRegressor
from sklearn.metrics import accuracy_score, balanced_accuracy_score, mean_absolute_error
from sklearn.model_selection import train_test_split

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)

# Regression: the average (or the median) label.
d = load_diabetes()
Xa, Xb, ya, yb = train_test_split(d.data, d.target, test_size=0.25, random_state=0)
for strategy in ("mean", "median"):
    guess = DummyRegressor(strategy=strategy).fit(Xa, ya).predict(Xb)
    print(f"regression (diabetes)      {strategy:6s} baseline: average miss {mean_absolute_error(yb, guess):.1f}")

# Binary classification: the most frequent class. Accuracy flatters it; balanced accuracy does not.
b = load_breast_cancer()
Xa, Xb, ya, yb = train_test_split(b.data, b.target, test_size=0.25, stratify=b.target, random_state=0)
guess = DummyClassifier(strategy="most_frequent").fit(Xa, ya).predict(Xb)
print(f"binary (breast cancer)     most frequent class: accuracy {accuracy_score(yb, guess):.3f}, balanced accuracy {balanced_accuracy_score(yb, guess):.3f}")

# Several classes: the most frequent class again.
g = load_digits()
Xa, Xb, ya, yb = train_test_split(g.data, g.target, test_size=0.25, stratify=g.target, random_state=0)
guess = DummyClassifier(strategy="most_frequent").fit(Xa, ya).predict(Xb)
print(f"ten classes (digits)       most frequent class: accuracy {accuracy_score(yb, guess):.3f}, balanced accuracy {balanced_accuracy_score(yb, guess):.3f}")

# Several labels per row: for each label its more common value (see the multilabel program in section 5).
Y = np.c_[g.target % 2 == 0, g.target >= 5, np.isin(g.target, [2, 3, 5, 7]), g.target == 9].astype(int)
Ya, Yb = train_test_split(Y, test_size=0.25, stratify=g.target, random_state=0)
guess = np.tile((Ya.mean(axis=0) >= 0.5).astype(int), (len(Yb), 1))
print(f"multilabel (digits, 4 labels) every label at its more common value: per-label accuracy {np.mean(guess == Yb):.3f}, exact match {np.mean((guess == Yb).all(axis=1)):.3f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
regression (diabetes)      mean   baseline: average miss 58.3
regression (diabetes)      median baseline: average miss 58.3
binary (breast cancer)     most frequent class: accuracy 0.629, balanced accuracy 0.500
ten classes (digits)       most frequent class: accuracy 0.102, balanced accuracy 0.100
multilabel (digits, 4 labels) every label at its more common value: per-label accuracy 0.627, exact match 0.102
```

What to notice:

- **Regression:** the mean and the median baselines both miss by 58.3 on this split.
- **Binary:** always "benign" has an accuracy of 0.629 but a balanced accuracy of 0.500: it is right on the common class and never on the other. Report both when classes are unequal.
- **Ten classes:** the most frequent class gives 0.102, about one in ten, as expected.
- **Multilabel:** doing nothing is right for 0.627 of the label slots, but for the exact match (all four labels of an image right) only 0.102, because that baseline is right only for the images that have no label at all.

## 4. Choosing a Model Family: the Tree and the Table (Core)

A **model family** is a kind of model: a linear model (a weighted sum of the features), a decision tree, a forest of trees, boosted trees, nearest neighbours. Each is shaped to fit some kinds of problem. The tree below says which to try first; the table beside it says what was measured for each branch, and where in this lesson.

```mermaid
flowchart TD
    A["First: score the baseline"] --> B{"Must a person read the reasons?"}
    B -->|"yes"| R["Linear model on few features, or a depth-3 tree"]
    B -->|"no"| C{"Fewer than about 200 rows?"}
    C -->|"yes"| S["Regularised linear model, scaled features"]
    C -->|"no"| D{"Must answers be very fast?"}
    D -->|"yes"| F["Linear model or shallow tree"]
    D -->|"no"| E{"Do effects depend on combinations of features?"}
    E -->|"yes"| G["Boosted trees"]
    E -->|"no"| H["Linear first; boosting and a forest to compare"]
```

| Branch | Try first | What was measured | Section |
|---|---|---|---|
| A person must read the reasons | a linear model on few features, or a tree of depth 3 | breast cancer: depth-3 tree 0.926 (8 leaves), logistic regression 0.977 (30 coefficients), forest 0.960; diabetes: tree 50.3, linear 44.5 | 7 |
| Under about 200 rows | a regularised linear model, scaled | digits at 50 images: logistic regression 0.788, neighbours 0.748, forest 0.730, boosting 0.672; the gap closes by 100 images | 6 |
| Answers must be very fast | a linear model or a shallow tree | time to answer, as multiples of the fastest: tree 1, logistic regression 2, neighbours about 100, forest and boosting about 200 | 9 |
| Effects depend on combinations | boosted trees (or a tree) | constructed table: logistic regression 0.496, with the product feature 0.903, tree 0.910, boosting 0.901 | 10 |
| Features on different scales | scale them for linear models and neighbours; trees need nothing | neighbours 0.934 raw, 0.967 scaled; tree 0.926 either way | 8 |
| Missing values | an imputer with a linear model, or boosting that accepts blanks | 10% blanked: imputer and logistic regression 0.972, boosting 0.960 | 8 |
| Nothing above applies | a scaled linear model, then boosting and a forest to compare | breast cancer: 0.977, 0.962, 0.960; digits at 1,347 images: 0.969, 0.973, 0.973 | 6, 7 |

The rules are checked in the order of the tree. The program below is the same tree as a function; each rule's reason quotes the measurement from the table. Change the facts and see what it suggests.

```python
"""The model-selection tree of the lesson as a function. Every rule is tied to a measurement in the section named in its reason. Standard library only,
so it runs in the page. It is a starting point to be checked against a baseline and validation rows, not a verdict."""


def suggest(rows, person_must_read, answer_must_be_very_fast, effects_depend_on_combinations):
    """Return (first model to try, reason). Rules are checked in order."""
    if person_must_read:
        return "a linear model on few features, or a tree of depth 3", "readable beats accurate here; the price was 0.926 against 0.977 on breast cancer (section 7)"
    if rows < 200:
        return "a regularised linear model on scaled features", "with 50 images it scored 0.788 against 0.672 for gradient boosting (section 6)"
    if answer_must_be_very_fast:
        return "a linear model or a shallow tree", "forests, boosting and neighbours took 100 to 200 times as long to answer (section 9)"
    if effects_depend_on_combinations:
        return "gradient-boosted trees", "a line on the raw features scored 0.5 on a combination-only table; trees and boosting did not (section 10)"
    return "a scaled linear model first, then gradient boosting and a forest to compare", "no rule applies; on the digits (1,347 images) and breast-cancer tables the three were within 0.02 accuracy of each other (sections 6 and 7)"


cases = [
    ("a credit officer must explain each refusal", dict(rows=50_000, person_must_read=True, answer_must_be_very_fast=False, effects_depend_on_combinations=False)),
    ("a pilot study with 80 patients", dict(rows=80, person_must_read=False, answer_must_be_very_fast=False, effects_depend_on_combinations=False)),
    ("an answer needed in a tiny fraction of a millisecond", dict(rows=1_000_000, person_must_read=False, answer_must_be_very_fast=True, effects_depend_on_combinations=True)),
    ("prices that depend on a product of two features", dict(rows=5_000, person_must_read=False, answer_must_be_very_fast=False, effects_depend_on_combinations=True)),
    ("an ordinary table of 5,000 rows", dict(rows=5_000, person_must_read=False, answer_must_be_very_fast=False, effects_depend_on_combinations=False)),
]
for situation, facts in cases:
    model, reason = suggest(**facts)
    print(f"{situation}:\n  try {model}\n  because {reason}\n")
```

**Observed output (Python 3.13.14, standard library only):**

```text
a credit officer must explain each refusal:
  try a linear model on few features, or a tree of depth 3
  because readable beats accurate here; the price was 0.926 against 0.977 on breast cancer (section 7)

a pilot study with 80 patients:
  try a regularised linear model on scaled features
  because with 50 images it scored 0.788 against 0.672 for gradient boosting (section 6)

an answer needed in a tiny fraction of a millisecond:
  try a linear model or a shallow tree
  because forests, boosting and neighbours took 100 to 200 times as long to answer (section 9)

prices that depend on a product of two features:
  try gradient-boosted trees
  because a line on the raw features scored 0.5 on a combination-only table; trees and boosting did not (section 10)

an ordinary table of 5,000 rows:
  try a scaled linear model first, then gradient boosting and a forest to compare
  because no rule applies; on the digits (1,347 images) and breast-cancer tables the three were within 0.02 accuracy of each other (sections 6 and 7)
```

What to notice:

- **Every branch is a starting point, and a measured one.** The tables are small (up to 1,797 rows), so the branches say where to look first on small tables. On a table with millions of rows the ordering can differ, and this lesson has not measured it.
- **On three of the four tables a plain linear model was at least as good as boosting.** That is the opposite of the fashion, and a reason to always include a scaled linear model among the candidates.
- **"Try first" is not "use".** Whatever the tree suggests is a candidate; the held-out rows decide, and the baseline of section 3 is the floor.

That is the whole Core path: frame the question, score the matching baseline, try the family the tree suggests, and compare on held-out rows. The sections that follow show each measurement behind the tree and the extra case of several labels per row.

## 5. Several Labels per Row: Multilabel Classification (Hands-on)

In a **multiclass** problem each row has exactly one class (a digit is a 3). In a **multilabel** problem each row has any number of labels from a fixed list, including none (a news article tagged sports and politics; a photo tagged beach, dog and sunset). Each label is its own yes/no. The scikit-learn documentation describes it as labelling each sample with m labels from n possible classes, where m can be 0 to n inclusive.

To run a small version offline, we use real images with constructed labels: the 1,797 handwritten digits that ship with scikit-learn, with four yes/no labels worked out from the digit: *even*, *five or more*, *prime* and *is a nine*.

![A grid of the ten digits against four yes/no labels: even, five or more, prime and is a nine. Filled cells mark the labels a digit carries. Digit 1 has none, digits 0, 3 and 4 have one, and digits 2, 5, 6, 7, 8 and 9 have two. The right-hand column shows the number of labels on each row.](images/labels-per-row.svg)

*The labels of each digit. Digit 1 has none, so no single class could describe the row.*

**What differs from a single yes/no or a single class**

- **Labels per row.** A row has none, one or several labels. A multiclass model must pick exactly one; a multilabel model answers each label separately.
- **Metrics.** Score each label on its own (precision and recall per label) and the whole answer in two ways. The **hamming loss** is the share of label slots that are wrong. The **exact match** is the share of rows with every label right. They answer different questions, and they differ a lot: a model can be right in 94% of the slots and exact on only 78% of the rows.
- **Thresholds.** Each label has its own score and so its own threshold. One threshold of 0.5 for all of them is a default, not a decision.
- **Baselines.** For each label its more common value (section 3).

By hand, three images, four labels: the truth and the model's answers are constructed so that the arithmetic fits on a page.

```python
"""Scoring a multilabel answer by hand. Standard library only, so it runs in the page. Three images, four yes/no labels (even, five or more, prime, is a nine).
The truth and the model's answers are constructed for this lesson."""
labels = ["even", "five or more", "prime", "is a nine"]
truth = [[1, 0, 1, 0],      # a 2: even and prime
         [0, 1, 1, 0],      # a 7: five or more and prime
         [0, 1, 0, 1]]      # a 9: five or more and is a nine
answers = [[1, 0, 1, 0],    # all four right
           [0, 1, 0, 0],    # missed 'prime'
           [1, 1, 0, 0]]    # wrongly said 'even', missed 'is a nine'

wrong = sum(t != a for row_t, row_a in zip(truth, answers) for t, a in zip(row_t, row_a))
slots = len(truth) * len(labels)
exact = sum(row_t == row_a for row_t, row_a in zip(truth, answers))
print(f"label slots wrong: {wrong} of {slots}  -> hamming loss {wrong / slots:.3f}")
print(f"images with every label right: {exact} of {len(truth)}  -> exact match {exact / len(truth):.3f}")
print("\nper label: true positives, positives in the truth, 'yes' answers given")
for j, name in enumerate(labels):
    t, a = [r[j] for r in truth], [r[j] for r in answers]
    tp = sum(x == 1 and y == 1 for x, y in zip(t, a))
    print(f"  {name:13s} {tp} right 'yes' answers; {sum(t)} positives in the truth; {sum(a)} 'yes' answers given")
```

**Observed output (Python 3.13.14, standard library only):**

```text
label slots wrong: 3 of 12  -> hamming loss 0.250
images with every label right: 1 of 3  -> exact match 0.333

per label: true positives, positives in the truth, 'yes' answers given
  even          1 right 'yes' answers; 1 positives in the truth; 2 'yes' answers given
  five or more  2 right 'yes' answers; 2 positives in the truth; 2 'yes' answers given
  prime         1 right 'yes' answers; 2 positives in the truth; 1 'yes' answers given
  is a nine     0 right 'yes' answers; 1 positives in the truth; 0 'yes' answers given
```

3 of the 12 label slots are wrong, so the hamming loss is $3/12 = 0.25$, and only the first image is entirely right, so the exact match is $1/3$. Now the real run: one logistic regression per label (`OneVsRestClassifier`, which scikit-learn's documentation says also supports multilabel classification when it is given an indicator matrix, one column per label).

```python
"""Multilabel classification: each row can have several labels at once. Real images, constructed labels: the 1,797 handwritten digits that ship with
scikit-learn, with four yes/no labels worked out from the digit: even, five or more, prime, and 'is a nine'."""
import numpy as np
import sklearn
from sklearn.datasets import load_digits
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, hamming_loss, precision_score, recall_score
from sklearn.model_selection import train_test_split
from sklearn.multiclass import OneVsRestClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
digits = load_digits()
digit = digits.target
names = ["even", "five or more", "prime", "is a nine"]
Y = np.c_[digit % 2 == 0, digit >= 5, np.isin(digit, [2, 3, 5, 7]), digit == 9].astype(int)     # one row of 0/1 per image
print(f"{len(digit)} images, {digits.data.shape[1]} pixel features, {Y.shape[1]} labels per image")
print("labels set per image (how many of the 4 are 1):", {k: int(v) for k, v in enumerate(np.bincount(Y.sum(axis=1)))})
print("share of images with each label:", {n: round(float(Y[:, i].mean()), 3) for i, n in enumerate(names)})

X_train, X_test, Y_train, Y_test = train_test_split(digits.data, Y, test_size=0.25, random_state=0, stratify=digit)

# Baseline: for each label, answer with its more common value (for every label here that is 0, "absent"). Nothing is learned.
baseline = np.tile((Y_train.mean(axis=0) >= 0.5).astype(int), (len(Y_test), 1))
model = OneVsRestClassifier(make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000))).fit(X_train, Y_train)   # one binary model per label
chance = model.predict_proba(X_test)
predicted = (chance >= 0.5).astype(int)

print("\nlabel          share   baseline recall   model precision   model recall   model F1")
for i, n in enumerate(names):
    print(f"{n:13s} {Y_test[:, i].mean():6.3f} {recall_score(Y_test[:, i], baseline[:, i]):17.3f} {precision_score(Y_test[:, i], predicted[:, i]):17.3f} "
          f"{recall_score(Y_test[:, i], predicted[:, i]):14.3f} {f1_score(Y_test[:, i], predicted[:, i]):10.3f}")

exact = lambda guess: float(np.mean((guess == Y_test).all(axis=1)))
print(f"\nhamming loss (share of the {Y_test.size} label slots that are wrong): baseline {hamming_loss(Y_test, baseline):.3f}, model {hamming_loss(Y_test, predicted):.3f}")
print(f"exact match (every label of the image right): baseline {exact(baseline):.3f}, model {exact(predicted):.3f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
1797 images, 64 pixel features, 4 labels per image
labels set per image (how many of the 4 are 1): {0: 182, 1: 542, 2: 1073}
share of images with each label: {'even': 0.496, 'five or more': 0.499, 'prime': 0.401, 'is a nine': 0.1}

label          share   baseline recall   model precision   model recall   model F1
even           0.493             0.000             0.905          0.905      0.905
five or more   0.498             0.000             0.883          0.911      0.897
prime          0.402             0.000             0.944          0.939      0.942
is a nine      0.100             0.000             0.953          0.911      0.932

hamming loss (share of the 1800 label slots that are wrong): baseline 0.373, model 0.064
exact match (every label of the image right): baseline 0.102, model 0.780
```

What to notice:

- **The labels are not mutually exclusive.** 182 images have no label (the digit 1), 542 have one and 1,073 have two. Nobody has three.
- **The baseline answers "no" for every label,** so its recall is 0 for all four; its per-slot error is 0.373 and its exact match 0.102.
- **The model is right on 0.936 of the label slots** (hamming loss 0.064) **and on 0.780 of the whole rows** (exact match). The two differ because one wrong label spoils an exact match: reporting only the second would sound harsh, and only the first, generous. Say which you mean.
- **The labels differ in difficulty:** F1 is 0.942 for prime and 0.897 for five or more.

Does one threshold fit all labels? The program below sets, for each label separately, the highest threshold that still finds at least 95% of that label's positive images on the validation rows, and compares the test rows with the default 0.5.

```python
"""One threshold per label. Multilabel digits again (even, five or more, prime, is a nine). Rule for every label: the highest threshold that still finds at least
95% of the label's positive images on the validation rows. Compare with the same 0.5 for every label."""
import numpy as np
import sklearn
from sklearn.datasets import load_digits
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import precision_score, recall_score
from sklearn.model_selection import train_test_split
from sklearn.multiclass import OneVsRestClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
digits = load_digits()
digit = digits.target
names = ["even", "five or more", "prime", "is a nine"]
Y = np.c_[digit % 2 == 0, digit >= 5, np.isin(digit, [2, 3, 5, 7]), digit == 9].astype(int)
X_rest, X_test, Y_rest, Y_test, d_rest, _ = train_test_split(digits.data, Y, digit, test_size=0.25, random_state=0, stratify=digit)
X_fit, X_val, Y_fit, Y_val = train_test_split(X_rest, Y_rest, test_size=0.25, random_state=1, stratify=d_rest)
print(f"fit {len(Y_fit)} images, validation {len(Y_val)}, test {len(Y_test)}")

model = OneVsRestClassifier(make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000))).fit(X_fit, Y_fit)
chance_val, chance_test = model.predict_proba(X_val), model.predict_proba(X_test)

print("\nlabel          threshold   test recall   test precision    (the same 0.5 for every label: recall, precision)")
grid = np.linspace(0.02, 0.98, 97)
for j, name in enumerate(names):
    ok = [t for t in grid if recall_score(Y_val[:, j], chance_val[:, j] >= t) >= 0.95]
    t = max(ok)                                                  # the highest threshold that keeps recall at 95% on the validation rows
    r, p = recall_score(Y_test[:, j], chance_test[:, j] >= t), precision_score(Y_test[:, j], chance_test[:, j] >= t)
    r5, p5 = recall_score(Y_test[:, j], chance_test[:, j] >= 0.5), precision_score(Y_test[:, j], chance_test[:, j] >= 0.5)
    print(f"{name:13s} {t:9.2f} {r:13.3f} {p:16.3f}        {r5:.3f}, {p5:.3f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
fit 1010 images, validation 337, test 450

label          threshold   test recall   test precision    (the same 0.5 for every label: recall, precision)
even               0.24         0.946            0.871        0.896, 0.905
five or more       0.24         0.955            0.799        0.888, 0.865
prime              0.38         0.950            0.915        0.934, 0.934
is a nine          0.14         0.933            0.737        0.889, 1.000
```

What to notice:

- **The thresholds differ by label:** 0.24 for *even* and *five or more*, 0.38 for *prime* and 0.14 for *is a nine*. A single shared number could not have met the same target for all four.
- **Each label reaches its recall target on the test rows** (0.946, 0.955, 0.950 and 0.933, close to the 95% asked for), and each pays for it in precision: *is a nine* falls from precision 1.000 to 0.737.
- **That is a trade, not a free gain.** Whether it is worth it depends on what a missed positive and a false alarm cost for each label, which is the subject of the [lesson on business value](../05-offline-metrics-business-value-and-when-to-abstain/README.md).

## 6. How Much Data Do You Have? (Hands-on)

The first branch of the tree after "must a person read it" is the number of rows. Measure it: learning curves on the digits (10 classes, 64 pixel features), four families, trained on 50 to 1,347 images and scored on the same 450 held-out images.

```python
"""How much data? Learning curves on real data: the 1,797 handwritten digits (10 classes, 64 pixel features). Four model families, trained on
50 to 1,347 images and always scored on the same 450 images. Mean accuracy over 5 random draws of the training images."""
import numpy as np
import sklearn
from sklearn.datasets import load_digits
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
digits = load_digits()
X_pool, X_test, y_pool, y_test = train_test_split(digits.data, digits.target, test_size=0.25, stratify=digits.target, random_state=0)
print(f"pool of {len(y_pool)} training images, {len(y_test)} test images")

models = {
    "logistic regression": lambda: make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)),
    "k-nearest neighbours": lambda: KNeighborsClassifier(n_neighbors=3),
    "random forest": lambda: RandomForestClassifier(n_estimators=100, random_state=0),
    "gradient boosting": lambda: HistGradientBoostingClassifier(max_iter=100, random_state=0),
}
sizes = (50, 100, 200, 400, 800, len(y_pool))
print("\ntraining images   " + "   ".join(f"{name:>20s}" for name in models))
for n in sizes:
    scores = {name: [] for name in models}
    for seed in range(5):
        rows = np.random.default_rng(seed).choice(len(y_pool), size=n, replace=False)
        for name, make in models.items():
            scores[name].append(make().fit(X_pool[rows], y_pool[rows]).score(X_test, y_test))
    print(f"{n:15d}   " + "   ".join(f"{np.mean(scores[name]):20.3f}" for name in models))
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
pool of 1347 training images, 450 test images

training images    logistic regression   k-nearest neighbours          random forest      gradient boosting
             50                  0.788                  0.748                  0.730                  0.672
            100                  0.868                  0.874                  0.853                  0.820
            200                  0.920                  0.935                  0.907                  0.876
            400                  0.945                  0.961                  0.951                  0.940
            800                  0.963                  0.976                  0.967                  0.964
           1347                  0.969                  0.987                  0.973                  0.973
```

![Four lines of test accuracy against the number of training images on a log scale from 50 to 1,347. At 50 images logistic regression scores 0.788 and gradient boosting 0.672. The lines come together as data grows; at 1,347 images k-nearest neighbours scores 0.987, random forest and gradient boosting 0.973 and logistic regression 0.969.](images/learning-curves-by-family.svg)

*Accuracy against the number of training images. The spread between families is widest where data is scarcest.*

What to notice:

- **With 50 images the families differ by 12 points:** logistic regression 0.788, neighbours 0.748, forest 0.730, boosting 0.672. The family with the most freedom (boosting) needs the most data to find the pattern.
- **By 100 images the gap has mostly closed:** logistic regression 0.868 and neighbours 0.874, forest 0.853, boosting 0.820.
- **At 1,347 images the four are within 0.02 of each other** (0.969 to 0.987), and the neighbours model leads. On image pixels, which all share one scale, that is not a surprise; do not read it as "neighbours win".
- **What the branch says:** with very few rows, start with the regularised linear model. By 200 images the linear model's lead is gone (neighbours leads, 0.935 against 0.920) but boosting is still behind (0.876); at 400 images the four are within 0.021 (0.940 to 0.961). The 200 in the tree is a rough boundary for small tables, not a law.

## 7. What Does Readability Cost? (Hands-on)

Some situations require a person to read why: a refusal that must be explained, a rule that a domain expert must sign off. A depth-3 tree prints on one page; a forest of 200 trees does not. What does that readability cost in score? Breast cancer (a yes/no) and diabetes (a number), 30 random splits each.

```python
"""What does readability cost? Real data, 30 random splits: breast cancer (569 samples, a yes/no label) and diabetes (442 patients, a number).
A tree small enough to print on one page against models that nobody reads question by question."""
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.dummy import DummyClassifier, DummyRegressor
from sklearn.datasets import load_diabetes
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor, RandomForestClassifier, RandomForestRegressor
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_breast_cancer(return_X_y=True)
models = {
    "baseline: most frequent class": lambda: DummyClassifier(strategy="most_frequent"),
    "decision tree, depth 3": lambda: DecisionTreeClassifier(max_depth=3, random_state=0),
    "logistic regression": lambda: make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)),
    "random forest (200 trees)": lambda: RandomForestClassifier(n_estimators=200, random_state=0),
    "gradient boosting": lambda: HistGradientBoostingClassifier(max_iter=100, random_state=0),
}
scores = {name: [] for name in models}
for seed in range(30):
    Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, stratify=y, random_state=seed)
    for name, make in models.items():
        scores[name].append(make().fit(Xa, ya).score(Xb, yb))
print("\nbreast cancer (yes/no label)    test accuracy, mean over 30 splits and the spread")
for name in models:
    print(f"{name:30s}  {np.mean(scores[name]):.3f} +/- {np.std(scores[name]):.3f}")

Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
tree = DecisionTreeClassifier(max_depth=3, random_state=0).fit(Xa, ya)
print(f"\nwhat a person would have to read: the depth-3 tree has {tree.get_n_leaves()} leaves; the logistic regression has {X.shape[1]} coefficients;")
print(f"the random forest has {sum(t.get_n_leaves() for t in RandomForestClassifier(n_estimators=200, random_state=0).fit(Xa, ya).estimators_)} leaves in total")

# The same question for a number to predict: diabetes progression, scored by the average miss (smaller is better).
Xd, yd = load_diabetes(return_X_y=True)
regressors = {
    "baseline: the average label": lambda: DummyRegressor(),
    "decision tree, depth 3": lambda: DecisionTreeRegressor(max_depth=3, random_state=0),
    "linear regression": lambda: make_pipeline(StandardScaler(), LinearRegression()),
    "random forest (200 trees)": lambda: RandomForestRegressor(n_estimators=200, random_state=0),
    "gradient boosting": lambda: HistGradientBoostingRegressor(max_iter=100, random_state=0),
}
misses = {name: [] for name in regressors}
for seed in range(30):
    Xa, Xb, ya, yb = train_test_split(Xd, yd, test_size=0.25, random_state=seed)
    for name, make in regressors.items():
        misses[name].append(mean_absolute_error(yb, make().fit(Xa, ya).predict(Xb)))
print("\ndiabetes (a number)             test average miss, mean over 30 splits and the spread")
for name in regressors:
    print(f"{name:30s}  {np.mean(misses[name]):.1f} +/- {np.std(misses[name]):.1f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0

breast cancer (yes/no label)    test accuracy, mean over 30 splits and the spread
baseline: most frequent class   0.629 +/- 0.000
decision tree, depth 3          0.926 +/- 0.020
logistic regression             0.977 +/- 0.012
random forest (200 trees)       0.960 +/- 0.015
gradient boosting               0.962 +/- 0.015

what a person would have to read: the depth-3 tree has 8 leaves; the logistic regression has 30 coefficients;
the random forest has 3061 leaves in total

diabetes (a number)             test average miss, mean over 30 splits and the spread
baseline: the average label     64.7 +/- 3.9
decision tree, depth 3          50.3 +/- 2.9
linear regression               44.5 +/- 1.9
random forest (200 trees)       47.1 +/- 2.6
gradient boosting               47.9 +/- 3.0
```

What to notice:

- **On breast cancer, the readable tree is the worst of the four** (0.926 against 0.977 for logistic regression), but it is about 5 points below the best and far above the baseline (0.629), and it has 8 leaves to read.
- **The logistic regression is both the best and fairly readable:** 30 coefficients, one per measurement, each saying how a measurement moves the score. Readable does not have to mean a tree.
- **The forest has 3,061 leaves in all:** nobody can read that, and it did not beat the linear model here (0.960).
- **On diabetes the linear model is best again** (44.5), ahead of boosting (47.9) and the forest (47.1); the depth-3 tree misses by 50.3, still far better than the baseline's 64.7.

## 8. Feature Types: Scale and Missing Values (Hands-on)

Two properties of the columns change which families work without extra steps. **Scale:** breast cancer has columns whose largest value is 0.0298 and others up to 4254. Models that use distances or weighted sums (neighbours, linear models) are affected; a tree only compares a column with a cut, so it is not. **Missing values:** real tables have blanks, and a model must either be given values or accept the blanks. (Categorical columns need encoding for linear models and neighbours; [the encoding lessons](../../05-feature-engineering-and-feature-stores/02-categorical-encoding-onehot-ordinal-and-target-encoding/README.md) cover it, and it is not measured here.)

```python
"""Feature types. Real data: breast cancer, 30 numeric columns on very different scales, 30 random splits. (1) Scale: which models care? (2) Missing values:
blank out 10% of the numbers at random and see which pipelines cope without extra work. Categorical columns are the subject of the encoding lessons."""
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_breast_cancer(return_X_y=True)
print(f"column ranges differ: the smallest column has a largest value of {X.max(axis=0).min():.4f}, the biggest {X.max(axis=0).max():.0f}\n")


def mean_score(make, X, y):
    scores = []
    for seed in range(30):
        Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, stratify=y, random_state=seed)
        scores.append(make().fit(Xa, ya).score(Xb, yb))
    return np.mean(scores)


print("1. scale: raw columns against standardised columns (test accuracy)")
print("model                  raw     standardised")
families = {
    "k-nearest neighbours": lambda: KNeighborsClassifier(n_neighbors=5),
    "logistic regression": lambda: LogisticRegression(max_iter=10000),
    "decision tree, depth 4": lambda: DecisionTreeClassifier(max_depth=4, random_state=0),
}
for name, make in families.items():
    print(f"{name:22s} {mean_score(make, X, y):.3f}   {mean_score(lambda: make_pipeline(StandardScaler(), make()), X, y):.3f}")

print("\n2. missing values: 10% of the numbers blanked at random, in train and test rows")
rng = np.random.default_rng(0)
X_missing = X.copy()
X_missing[rng.random(X.shape) < 0.10] = np.nan
print(f"cells missing: {np.isnan(X_missing).mean():.1%}")
try:
    LogisticRegression(max_iter=10000).fit(X_missing, y)
except ValueError as error:
    print("logistic regression fitted directly on the blanks: ValueError,", str(error).splitlines()[0][:60])
print(f"logistic regression + median imputer + scaler:  {mean_score(lambda: make_pipeline(SimpleImputer(strategy='median'), StandardScaler(), LogisticRegression(max_iter=10000)), X_missing, y):.3f}")
print(f"gradient boosting, blanks left as they are:      {mean_score(lambda: HistGradientBoostingClassifier(max_iter=100, random_state=0), X_missing, y):.3f}")
print(f"(for reference, on the complete table: logistic regression {mean_score(lambda: make_pipeline(StandardScaler(), LogisticRegression(max_iter=10000)), X, y):.3f}, "
      f"gradient boosting {mean_score(lambda: HistGradientBoostingClassifier(max_iter=100, random_state=0), X, y):.3f})")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
column ranges differ: the smallest column has a largest value of 0.0298, the biggest 4254

1. scale: raw columns against standardised columns (test accuracy)
model                  raw     standardised
k-nearest neighbours   0.934   0.967
logistic regression    0.952   0.977
decision tree, depth 4 0.926   0.926

2. missing values: 10% of the numbers blanked at random, in train and test rows
cells missing: 10.2%
logistic regression fitted directly on the blanks: ValueError, Input X contains NaN.
logistic regression + median imputer + scaler:  0.972
gradient boosting, blanks left as they are:      0.960
(for reference, on the complete table: logistic regression 0.977, gradient boosting 0.962)
```

What to notice:

- **Scaling lifts the models that need it:** neighbours from 0.934 to 0.967, logistic regression from 0.952 to 0.977; the depth-4 tree stays at 0.926. The scikit-learn documentation says that a feature with a variance orders of magnitude larger than the others "might dominate the objective function".
- **The scaler belongs inside a pipeline,** fitted on the train rows only ([the pipelines lesson](../../05-feature-engineering-and-feature-stores/05-sklearn-pipelines-and-column-transformers/README.md)).
- **A logistic regression fitted directly on blanks stops with an error** ("Input X contains NaN"). The pipeline with a median imputer and a scaler scored 0.972, close to its 0.977 on the complete table.
- **Gradient boosting took the blanks as they were** and scored 0.960 against 0.962 on the complete table: histogram-based gradient boosting has built-in support for missing values, which, in the documentation's words, avoids the need for an imputer. But the imputer and the linear model did better here (0.972): missing values do not by themselves favour trees.

## 9. How Fast Must the Answer Be? (Hands-on)

A model that has to answer inside a request, or score millions of rows nightly, has a time budget. The program times the prediction of 450 images for five models trained on 1,347 images, as multiples of the fastest. Timings depend on the machine, the library version and the batch size, so only the rounded multiples are shown.

```python
"""Latency and size. Real data: the digits (1,347 training images, 64 features). Time to answer 450 images one batch at a time, best of 20 runs, as a multiple of the
fastest model's time. Times depend on the machine and the library versions, so only the multiples are printed, rounded to one significant figure."""
import time
import numpy as np
import sklearn
from sklearn.datasets import load_digits
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
digits = load_digits()
X_train, X_test, y_train, y_test = train_test_split(digits.data, digits.target, test_size=0.25, stratify=digits.target, random_state=0)
models = {
    "decision tree, depth 8": DecisionTreeClassifier(max_depth=8, random_state=0),
    "logistic regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)),
    "k-nearest neighbours": KNeighborsClassifier(n_neighbors=3),
    "gradient boosting": HistGradientBoostingClassifier(max_iter=100, random_state=0),
    "random forest (200 trees)": RandomForestClassifier(n_estimators=200, random_state=0),
}
best = {}
for name, model in models.items():
    model.fit(X_train, y_train)
    runs = []
    for _ in range(20):
        start = time.perf_counter()
        model.predict(X_test)
        runs.append(time.perf_counter() - start)
    best[name] = min(runs)
fastest = min(best.values())
print("\nmodel                       accuracy   answering 450 images takes about ... times as long as the fastest model")
for name, model in models.items():
    ratio = best[name] / fastest
    print(f"{name:27s} {model.score(X_test, y_test):7.3f}   {float(f'{ratio:.1g}'):6.0f}x")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0

model                       accuracy   answering 450 images takes about ... times as long as the fastest model
decision tree, depth 8        0.831        1x
logistic regression           0.969        2x
k-nearest neighbours          0.987      100x
gradient boosting             0.973      200x
random forest (200 trees)     0.987      200x
```

![A scatter of test accuracy against the time to answer 450 digit images, as a multiple of the fastest model on a log axis. A depth-8 tree is fastest at 0.831; logistic regression is 2 times slower at 0.969; k-nearest neighbours is about 100 times at 0.987; a random forest and gradient boosting are about 200 times at 0.987 and 0.973.](images/accuracy-against-latency.svg)

*Accuracy against the time to answer, on a log axis. The right-hand models are about 100 to 200 times slower than the left-hand ones.*

What to notice:

- **Logistic regression was only about 2 times slower than a depth-8 tree and far more accurate** (0.969 against 0.831): the cheapest models are not all equally cheap in accuracy.
- **Neighbours, boosting and the 200-tree forest took about 100 to 200 times as long** to answer the same 450 images, for the best accuracies (0.987, 0.973, 0.987).
- **This is a batch of 450 images.** Answering one request at a time has a different cost profile (fixed overhead per call). Measure on the batch size you will serve, with your own hardware, before giving a model a speed verdict.

## 10. When the Effects Combine (Hands-on)

A linear model adds up effects one feature at a time. If the answer depends on a *combination* (an interaction: x1 and x2 together, but neither alone), a line on the raw features has nothing to add up. This one is a constructed table, labelled as such: two numbers between -1 and 1, the label 1 when they have the same sign, with 5% of the labels flipped.

```python
"""When the answer depends on a COMBINATION of features. A constructed table (not real data): two numbers x1 and x2 between -1 and 1, label 1 when x1 and x2 have the
same sign, with 5% of the labels flipped at random. 400 rows, 30 random splits."""
import numpy as np
import sklearn
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures, StandardScaler
from sklearn.tree import DecisionTreeClassifier

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
rng = np.random.default_rng(0)
X = rng.uniform(-1, 1, size=(400, 2))
y = (X[:, 0] * X[:, 1] > 0).astype(int)
flip = rng.random(400) < 0.05
y = np.where(flip, 1 - y, y)
print(f"400 rows, {y.mean():.1%} of the labels are 1; {int(flip.sum())} labels flipped as noise\n")

models = {
    "baseline: most frequent class": lambda: DummyClassifier(strategy="most_frequent"),
    "logistic regression": lambda: make_pipeline(StandardScaler(), LogisticRegression()),
    "logistic regression + x1*x2 feature": lambda: make_pipeline(PolynomialFeatures(2, interaction_only=True, include_bias=False), StandardScaler(), LogisticRegression()),
    "decision tree, depth 4": lambda: DecisionTreeClassifier(max_depth=4, random_state=0),
    "k-nearest neighbours": lambda: KNeighborsClassifier(n_neighbors=5),
    "gradient boosting": lambda: HistGradientBoostingClassifier(max_iter=100, random_state=0),
}
print("model                                 test accuracy (mean over 30 splits, spread)")
for name, make in models.items():
    scores = []
    for seed in range(30):
        Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, random_state=seed)
        scores.append(make().fit(Xa, ya).score(Xb, yb))
    print(f"{name:37s} {np.mean(scores):.3f} +/- {np.std(scores):.3f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
400 rows, 47.5% of the labels are 1; 23 labels flipped as noise

model                                 test accuracy (mean over 30 splits, spread)
baseline: most frequent class         0.524 +/- 0.034
logistic regression                   0.496 +/- 0.065
logistic regression + x1*x2 feature   0.903 +/- 0.026
decision tree, depth 4                0.910 +/- 0.025
k-nearest neighbours                  0.899 +/- 0.025
gradient boosting                     0.901 +/- 0.026
```

What to notice:

- **Logistic regression on the raw features scores 0.496,** no better than the baseline (0.524): with this layout, neither feature alone says anything about the label.
- **Trees, neighbours and boosting found it** (0.910, 0.899 and 0.901). Because 23 of the 400 labels were flipped (5.75%), a model that knew the rule exactly would still be wrong on those, so the ceiling is about 0.94 and these are close to it.
- **A linear model can be rescued by a feature of your own:** adding the product x1 times x2 brought logistic regression to 0.903. The tree found the combination itself; with the linear model you have to know to ask for it.
- **Real tables are not this extreme.** It shows what the branch protects against, and it does not say that your table has interactions: that is a question for the data.

**Try it.** *Predict:* with no flipped labels at all, will the depth-4 tree be the best model? *Run:* change `0.05` to `0.0` in the line that sets `flip`. *Explain:* what happened to the tree?

<details><summary>Answer</summary>

No. Boosting is best (0.989 against 0.982 for logistic regression with the product feature and 0.963 for neighbours), and the depth-4 tree falls to 0.888 with a spread of 0.161 across splits, far wider than before (0.025): on some splits it finds the layout and on others it does not. On a table where no single cut helps, as in the trees lesson's XOR case, the first cut is a gamble, which is one reason to prefer boosting or a linear model with the right product feature over one tree.

</details>

## 11. Common Mistakes and How to Fix Them (Hands-on)

**1. Choosing the framing by what the algorithm accepts, not by what the answer is for.** A classifier trained on one cut cannot answer other windows (section 1). Fix: ask first which decisions the answer feeds; keep the number when several cuts may be needed.

**2. A different yardstick for each family.** Comparing neighbours on raw columns with logistic regression on scaled ones made the first look worse by 4 points (0.934 against 0.977); scaled, the gap was 1 point (0.967). Fix: give every candidate the same rows, the same score and the same preprocessing (Practice, exercise 6).

**3. Treating a hamming loss and an exact match as the same number.** 0.064 and 0.220 are both true of the same model, one per label slot and one per row (Practice, exercise 7). Fix: name the metric, and report the per-label scores beside them.

**4. One threshold for every label.** The thresholds that met a 95% recall target were 0.14 to 0.38 (section 5). Fix: choose a threshold per label by its own costs.

**5. A speed verdict from the wrong batch.** Timing 450 rows in a batch says little about one request at a time (section 9). Fix: time what will be served.

**6. Reading the tree as law.** The tree was measured on tables of at most 1,797 rows. Fix: use it to order your first tries, then let held-out rows decide.

## 12. Comparing Two Families When the Gap Is Small (Advanced)

The 1.3-point gap between logistic regression and gradient boosting on breast cancer is small against the spread of either across splits (0.012 and 0.016). Is it real? Comparing the two *means* ignores that both were scored on the same splits. Compare them **split by split**: fit both on the same train rows, score both on the same test rows, and look at the difference per split.

```python
"""Comparing two families when the gap is small: paired differences on the SAME splits. Real data: breast cancer, 100 random splits.
Each model is fitted on exactly the same train rows and scored on exactly the same test rows, so the difference is measured split by split."""
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_breast_cancer(return_X_y=True)
linear, boosted = [], []
for seed in range(100):
    Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, stratify=y, random_state=seed)
    linear.append(make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(Xa, ya).score(Xb, yb))
    boosted.append(HistGradientBoostingClassifier(max_iter=100, random_state=0).fit(Xa, ya).score(Xb, yb))
linear, boosted = np.array(linear), np.array(boosted)
gap = linear - boosted
print(f"logistic regression: mean {linear.mean():.3f}, spread across splits {linear.std():.3f}")
print(f"gradient boosting:   mean {boosted.mean():.3f}, spread across splits {boosted.std():.3f}")
print(f"the two spreads overlap, but compared split by split the gap is: mean {gap.mean():+.3f}, spread {gap.std():.3f}")
print(f"logistic regression ahead on {int((gap > 0).sum())} splits, tied on {int((gap == 0).sum())}, behind on {int((gap < 0).sum())} (of 100)")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
logistic regression: mean 0.977, spread across splits 0.012
gradient boosting:   mean 0.964, spread across splits 0.016
the two spreads overlap, but compared split by split the gap is: mean +0.013, spread 0.014
logistic regression ahead on 80 splits, tied on 11, behind on 9 (of 100)
```

What to notice:

- **The spreads of the two overlap** (0.977 plus or minus 0.012 and 0.964 plus or minus 0.016), but split by split logistic regression is ahead on 80 of 100 splits, tied on 11 and behind on 9.
- **The gap per split is +0.013 with a spread of 0.014:** the signs are mostly positive, which is stronger evidence than two overlapping ranges suggest.
- **The 100 splits share rows,** so the 80 of 100 is not 100 independent trials: treat it as strong evidence about these two models on this table, not a precise probability. The [cross-validation lesson](../03-cross-validation-k-fold-stratified-and-time-based/README.md) and [the bias-variance lesson](../04-bias-variance-tradeoff-underfitting-overfitting/README.md) take the statistics further.
- **A paired comparison is a habit worth having:** whenever two models are scored on the same test rows, compare them row by row or split by split.

## Practice (Hands-on, then Advanced)

Nine exercises, then interview questions. Try each before opening its answer.

**Conceptual**

<details><summary><strong>1. A retailer wants to know which customers will buy again within 30 days. Give a regression framing and a classification framing, and one thing each lets you do that the other does not.</strong></summary>

Regression: predict the number of days until the next purchase. It lets you ask about any window later (7, 14 or 60 days) without a new model. Classification: predict "buys again within 30 days" (yes/no, or a probability). It gives one direct decision per customer and is trained on exactly the question the campaign asks, but it cannot answer another window, and customers 29 and 31 days from buying get different labels (section 1).

</details>

<details><summary><strong>2. How does a multilabel problem differ from a multiclass one? Give an example of each.</strong></summary>

In multiclass each row has exactly one class from a list (a digit is a 3). In multilabel each row has any number of labels, including none, and each is its own yes/no (an image of a digit 7 is "five or more" and "prime"; digit 1 has none of the four labels in section 5). So the metrics (per label, hamming loss, exact match), the baselines (each label's more common value) and the thresholds (one per label) all differ.

</details>

<details><summary><strong>3. True or false: boosted trees are the best family for any table.</strong></summary>

False. On breast cancer logistic regression scored 0.977 against 0.962 for boosting (and was ahead on 80 of 100 paired splits), and on diabetes linear regression missed by 44.5 against 47.9. Boosting did well where the effects combine (0.901 on the constructed table), but a plain linear model is always worth including.

</details>

**Numerical**

<details><summary><strong>4. Three articles have three yes/no labels (sports, politics, finance). The truth is [1,1,0], [0,1,0], [0,0,1] and the model answers [1,0,0], [0,1,0], [1,0,1]. Compute the hamming loss and the exact match.</strong></summary>

Slots wrong: the first article misses politics (1), the second is entirely right (0), the third wrongly says sports (1): 2 of 9 slots, a hamming loss of 0.222. Only the second article is exactly right: an exact match of 1/3 = 0.333. The program in the solution of exercise 9 prints both (and runs in the page: it is the first program in that solution).

</details>

<details><summary><strong>5. The model gives two "yes" patients the numbers 210 and 150, and three "no" patients 120, 160 and 180. What is the ranking score (AUC)?</strong></summary>

There are $2 \times 3 = 6$ pairs. 210 beats all three; 150 beats only 120. That is 4 of 6, so AUC $= 0.667$.

</details>

**Implementation and debugging**

**6.** The program below concludes that logistic regression is the better family for the breast-cancer table. Is the comparison fair? Fix it, and say how the conclusion changes.

```python
"""Exercise 6: which family is better on the breast-cancer data? A comparison with a bug in it."""
import numpy as np
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = load_breast_cancer(return_X_y=True)
scores = {"logistic regression": [], "k-nearest neighbours": []}
for seed in range(30):
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=seed)
    scores["logistic regression"].append(make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(X_train, y_train).score(X_test, y_test))
    scores["k-nearest neighbours"].append(KNeighborsClassifier(n_neighbors=5).fit(X_train, y_train).score(X_test, y_test))
for name, values in scores.items():
    print(f"{name:22s} {np.mean(values):.3f}")
print("conclusion: logistic regression is the better family for this table")
```

```text
logistic regression    0.977
k-nearest neighbours   0.934
conclusion: logistic regression is the better family for this table
```

<details><summary>Solution</summary>

The logistic regression is in a pipeline with a scaler, and the neighbours model is not: neighbours is distance-based, so it is hurt by the unscaled columns (section 8). The fair comparison puts a scaler before both. The fixed run (in the solution program below) gives logistic regression 0.977 and scaled neighbours 0.967. The conclusion survives but shrinks from a 4.3-point gap to 1.0 point, which is small enough to deserve the paired comparison of section 12.

</details>

**7.** The report below prints "hamming loss: 0.220", which looks too bad for a model that scored 0.936 on label slots in section 5. Find the bug.

```python
"""Exercise 7: a multilabel report whose 'hamming loss' looks far too bad. Real images (digits), constructed labels as in section 5."""
import numpy as np
from sklearn.datasets import load_digits
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.multiclass import OneVsRestClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

digits = load_digits()
d = digits.target
Y = np.c_[d % 2 == 0, d >= 5, np.isin(d, [2, 3, 5, 7]), d == 9].astype(int)
X_train, X_test, Y_train, Y_test = train_test_split(digits.data, Y, test_size=0.25, random_state=0, stratify=d)
predicted = OneVsRestClassifier(make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000))).fit(X_train, Y_train).predict(X_test)


def hamming_loss(y_true, y_pred):
    """The share of label slots that are wrong."""
    return 1 - np.mean((y_true == y_pred).all(axis=1))


print(f"hamming loss: {hamming_loss(Y_test, predicted):.3f}")
```

```text
hamming loss: 0.220
```

<details><summary>Solution</summary>

`(y_true == y_pred).all(axis=1)` is true only for rows with every label right, so `1 - mean(...)` is the share of rows with at least one wrong label, 1 minus the exact match. The hamming loss averages over every label slot: `1 - np.mean(y_true == y_pred)`, which gives 0.064. The program below prints the fixed number.

</details>

**A decision**

<details><summary><strong>8. A lender must explain every refusal to the applicant. A boosted model scores 0.01 higher in ranking quality than a logistic regression on the lender's table. Which do you build first, and what would change your mind?</strong></summary>

The logistic regression. The obligation to explain is a requirement, and the measurements of this lesson do not show that boosting is better: on breast cancer and diabetes the linear model was ahead. A gap of 0.01 is also about the size of the split-to-split spread (section 12), so first check it with a paired comparison. I would change my mind if the gap were large and stable, if the lender had a way to explain a boosted model that the regulator accepts, or if interactions between features were found to matter (section 10), in which case I would first try adding those features to the linear model.

</details>

**An independent exercise**

**9.** Repeat the learning curve of section 6 on the breast-cancer data for logistic regression, a depth-3 tree and a random forest, at 30, 60, 120, 240 and 426 training rows. At what size does the forest catch up with the linear model, if at all?

<details><summary>Solution</summary>

The programs below print the numbers: first the numerical exercises (which need no library), then the solutions of exercises 6, 7 and 9.

```python
"""Answers to the numerical exercises 4 and 5. Standard library only, so it runs in the page."""

# Exercise 4: three articles, three yes/no labels (sports, politics, finance).
truth = [[1, 1, 0], [0, 1, 0], [0, 0, 1]]
answers = [[1, 0, 0], [0, 1, 0], [1, 0, 1]]
wrong = sum(t != a for rt, ra in zip(truth, answers) for t, a in zip(rt, ra))
exact = sum(rt == ra for rt, ra in zip(truth, answers))
print(f"exercise 4: {wrong} of {len(truth) * 3} label slots wrong, hamming loss {wrong / 9:.3f}; {exact} of 3 articles exactly right, exact match {exact / 3:.3f}")

# Exercise 5: the ranking score for two 'yes' patients (numbers 210 and 150) and three 'no' patients (120, 160, 180).
yes_numbers, no_numbers = [210, 150], [120, 160, 180]
wins = sum(y > n for y in yes_numbers for n in no_numbers)
print(f"exercise 5: the 'yes' patient is ranked higher in {wins} of {len(yes_numbers) * len(no_numbers)} pairs, AUC {wins / (len(yes_numbers) * len(no_numbers)):.3f}")
```

```text
exercise 4: 2 of 9 label slots wrong, hamming loss 0.222; 1 of 3 articles exactly right, exact match 0.333
exercise 5: the 'yes' patient is ranked higher in 4 of 6 pairs, AUC 0.667
```

```python
"""Answers to exercises 6, 7 and 9. Exercise 9 (independent): the learning curve of section 6 on the breast-cancer data, for three families."""
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer, load_digits
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.multiclass import OneVsRestClassifier
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)

# Exercise 6: the fix is to give the neighbours model the same scaler.
X, y = load_breast_cancer(return_X_y=True)
scores = {"logistic regression": [], "k-nearest neighbours, scaled": []}
for seed in range(30):
    Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, stratify=y, random_state=seed)
    scores["logistic regression"].append(make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(Xa, ya).score(Xb, yb))
    scores["k-nearest neighbours, scaled"].append(make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=5)).fit(Xa, ya).score(Xb, yb))
print("exercise 6, fixed:", {name: round(float(np.mean(v)), 3) for name, v in scores.items()})

# Exercise 7: the loss counts wrong slots, so average over slots; the buggy version averaged over whole rows.
digits = load_digits()
d = digits.target
Y = np.c_[d % 2 == 0, d >= 5, np.isin(d, [2, 3, 5, 7]), d == 9].astype(int)
X_train, X_test, Y_train, Y_test = train_test_split(digits.data, Y, test_size=0.25, random_state=0, stratify=d)
predicted = OneVsRestClassifier(make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000))).fit(X_train, Y_train).predict(X_test)
print(f"exercise 7, fixed: hamming loss {1 - np.mean(Y_test == predicted):.3f}   (the buggy function printed the share of images with at least one wrong label)")

# Exercise 9: breast cancer, 426 training rows available (75% of 569), learning curve for three families, mean of 10 draws.
Xp, Xt, yp, yt = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
models = {"logistic regression": lambda: make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)),
          "decision tree, depth 3": lambda: DecisionTreeClassifier(max_depth=3, random_state=0),
          "random forest": lambda: RandomForestClassifier(n_estimators=100, random_state=0)}
print("\nexercise 9: training rows   " + "   ".join(f"{name:>22s}" for name in models))
for n in (30, 60, 120, 240, len(yp)):
    result = {name: [] for name in models}
    for seed in range(10):
        rows = np.random.default_rng(seed).choice(len(yp), size=n, replace=False)
        for name, make in models.items():
            result[name].append(make().fit(Xp[rows], yp[rows]).score(Xt, yt))
    print(f"{n:27d}   " + "   ".join(f"{np.mean(result[name]):22.3f}" for name in models))
```

```text
numpy 2.6.0  scikit-learn 1.10.0
exercise 6, fixed: {'logistic regression': 0.977, 'k-nearest neighbours, scaled': 0.967}
exercise 7, fixed: hamming loss 0.064   (the buggy function printed the share of images with at least one wrong label)

exercise 9: training rows      logistic regression   decision tree, depth 3            random forest
                         30                    0.922                    0.876                    0.908
                         60                    0.950                    0.892                    0.922
                        120                    0.953                    0.894                    0.929
                        240                    0.962                    0.916                    0.941
                        426                    0.958                    0.916                    0.948
```

Logistic regression leads at every size (0.922 at 30 rows, 0.958 at 426), the forest follows (0.908 to 0.948) and the depth-3 tree trails (0.876 to 0.916). The forest narrows the gap from 1.4 points at 30 rows to 1.0 at 426 but does not catch up here: on this table the linear model needs fewer rows to be good and is still as good with all of them. (Averages over 10 random draws of the training rows from the one split, so the small differences are within noise.)

</details>

### Interview questions

**Beginner**

> [!interview]
> What is the difference between regression and classification, and how can one problem be both?

<details><summary>What a strong answer covers</summary>

- Regression predicts a number, classification a class. A number can be cut into classes (progression of 200 or more), so the same column supports both framings.
- The number keeps more information and can answer many cuts; the yes/no is trained on one cut and answers one decision.

</details>

> [!interview]
> What is a baseline for each of a number, a yes/no and several labels per row?

<details><summary>What a strong answer covers</summary>

- A number: the average or median label. A yes/no: the most frequent class (and say balanced accuracy 0.5). Multilabel: each label at its more common value.

</details>

> [!interview]
> What is multilabel classification? Give an example.

<details><summary>What a strong answer covers</summary>

- Each row has zero or more labels from a fixed list and each is its own yes/no, for example an article tagged sports and politics; score per label plus hamming loss and exact match.

</details>

**Intermediate**

> [!interview]
> You have 120 rows and 20 features. Which family do you try first, and why?

<details><summary>What a strong answer covers</summary>

- A regularised linear model on scaled features: on the digits at 50 and 100 images it led or tied (0.788 and 0.868) while boosting lagged (0.672 and 0.820). Then compare with a shallow tree or a forest on held-out rows, repeated over splits. Say that the finding is from small tables.

</details>

> [!interview]
> A multilabel model has 0.94 accuracy per label slot and 0.78 exact match. Which do you report?

<details><summary>What a strong answer covers</summary>

- Both, named: hamming loss (0.064) is a per-slot error and exact match is per-row. Which matters depends on the use: tags shown to a person tolerate some slot errors; a pipeline that needs the whole set right does not. Also report per-label precision and recall.

</details>

> [!interview]
> Why might you choose a logistic regression over boosted trees when boosted trees score slightly higher?

<details><summary>What a strong answer covers</summary>

- A duty to explain, speed (about 100 to 200 times faster to answer in the lesson's measurement), small data, and the size of the gap relative to its spread; check with a paired comparison.

</details>

**Advanced**

<details><summary><strong>Drill 1. (Advanced) Two models are scored on 100 splits: model A is ahead on 80, tied on 11 and behind on 9, and the mean difference is 0.013 with a spread of 0.014 (section 12). A colleague says the models are tied because their means plus or minus a spread overlap. Answer.</strong></summary>

Overlapping ranges of the two means say that the spread across splits is larger than the gap, not that the models are tied: the splits are shared, so the right quantity is the difference per split. Here that difference is positive on 80 of 100 splits and has mean 0.013 against a spread of 0.014, so model A is ahead more often than not. The 100 splits share rows, so this is strong evidence about this table rather than a probability, and it says nothing about other tables.

</details>

<details><summary><strong>Drill 2. (Advanced) The ranking score of a regression number (0.849) and of a classifier trained on the yes/no (0.844) were the same within noise (section 2). Why might you still choose the classifier?</strong></summary>

When the decision is exactly the yes/no, a well-calibrated probability is the direct input to a cost-based decision ([the calibration lesson](../06-probability-calibration-and-error-analysis/README.md)), and a classifier's loss function is tuned to it. A regression output is not a probability and needs its own mapping to one. The regression is the better choice when several cuts are needed or when the size of the miss matters. The measurement says that ranking quality alone does not separate them, so the choice rests on what the answer is used for.

</details>

## Cheat Sheet

> [!cheatsheet] Framing the question and choosing a family
> ### The moves
> - A number: `DummyRegressor().fit(X_train, y_train)` for the baseline; a yes/no: `DummyClassifier(strategy="most_frequent")`
> - Several labels per row: `OneVsRestClassifier(make_pipeline(StandardScaler(), LogisticRegression()))` with a 0/1 matrix `Y`
> - Several labels: `1 - np.mean(Y_test == predicted)` is the hamming loss; `np.mean((Y_test == predicted).all(axis=1))` is the exact match
> - Compare two families split by split on the same rows, not only by their means
>
> ### Decide
> - Several cuts of one quantity may be needed: predict the number; one fixed decision: a classifier is fine.
> - A person must read the reasons: a linear model on few features, or a depth-3 tree.
> - Under about 200 rows: a regularised linear model on scaled features.
> - Answers must be very fast: a linear model or a shallow tree.
> - The answer depends on combinations of features: boosted trees, or a linear model with a product feature.
> - Nothing applies: a scaled linear model first, then boosting and a forest to compare.
>
> ### Numbers worth remembering
> - Diabetes, progression of 200 or more: 28.7% of patients; ranking score 0.849 for the regression number and 0.844 for the classifier.
> - Digits, 50 training images: logistic regression 0.788, boosting 0.672; at 1,347 images all four within 0.02.
> - Breast cancer: logistic regression 0.977, boosting 0.962, forest 0.960, depth-3 tree 0.926.
> - Multilabel digits: hamming loss 0.064 and exact match 0.780 for the same model.
> - Time to answer: tree 1, logistic regression 2, neighbours about 100, forest and boosting about 200.
>
> ### Traps
> - A different yardstick for each family: neighbours unscaled looked 4 points worse than it is.
> - Hamming loss and exact match are different numbers for one model.
> - One threshold for all labels: the thresholds that met a 95% recall target were 0.14 to 0.38.
> - A speed verdict from the wrong batch size.
>
> ### Before you ship
> - [ ] The framing is chosen by what the answer is used for, and the matching baseline is scored.
> - [ ] Every family got the same rows, the same score and its own preprocessing inside a pipeline.
> - [ ] The comparison was repeated over splits (paired, if the gap is small).
> - [ ] For multilabel: per-label scores, the hamming loss and the exact match are all named.

## Further Reading and Sources

- [scikit-learn: Multiclass and multioutput algorithms](https://scikit-learn.org/stable/modules/multiclass.html): the definition of multilabel classification (m labels from n possible, m from 0 to n inclusive) and the statement that `OneVsRestClassifier` supports it with an indicator matrix (section 5).
- [scikit-learn: Metrics and scoring](https://scikit-learn.org/stable/modules/model_evaluation.html): the list of multilabel-aware metrics, including `hamming_loss` and `multilabel_confusion_matrix` (section 5).
- [scikit-learn: Ensembles](https://scikit-learn.org/stable/modules/ensemble.html): the histogram-based gradient boosting estimators "have built-in support for missing values, which avoids the need for an imputer" (section 8).
- [scikit-learn: Preprocessing data](https://scikit-learn.org/stable/modules/preprocessing.html): why features of very different variance should be standardised for linear models and similar objectives (section 8).
- [scikit-learn: Choosing the right estimator](https://scikit-learn.org/stable/machine_learning_map.html): the library's own flowchart, "a rough guide" to which estimators to try (section 4).
- [scikit-learn toy datasets](https://scikit-learn.org/stable/datasets/toy_dataset.html): the digits (1,797 images of 8 by 8 pixels, values 0 to 16), diabetes and breast-cancer data used here.

## Next

Continue to **[Train, Validation and Test Splits and Data Leakage](../02-train-validation-test-splits-and-data-leakage/README.md)**, which shows how to hide rows so that the comparisons of this lesson stay honest. The [metrics lesson](../05-evaluation-metrics-regression-and-classification/README.md) goes deeper on the scores used here (ROC AUC, precision, recall, the hamming loss), and the lesson on [offline metrics and business value](../05-offline-metrics-business-value-and-when-to-abstain/README.md) turns a score into a decision.

[← Previous Module](../01-problem-framing-supervised-unsupervised-rl/README.md) | [Track Overview](../README.md) | [Next Module →](../02-train-validation-test-splits-and-data-leakage/README.md)
