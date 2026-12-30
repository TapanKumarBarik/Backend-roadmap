# Your First Model in 20 Minutes

## What You Will Learn

- Point at the feature, the label, a parameter and a hyperparameter in one small example, and say who sets each of them.
- Score a baseline that learns nothing before you fit any model, and say why that number comes first.
- Fit a first model, compare it with the baseline on rows it never saw, and say honestly whether it helped.

## Before You Start

- You can read a short Python program: lists, `for` loops and functions. Nothing else is assumed: the words are explained here.
- Optional, for more depth afterwards: [What Is Machine Learning?](../00-what-is-machine-learning/README.md).

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---:|---|
| Core | In 60 Seconds, Why This Matters, and sections 1 to 4 | about 13 minutes, plus about 10 minutes running the programs | Do the whole path once: a table, a baseline, a first model and a comparison on held-out rows |
| Hands-on | 5 to 8, and Practice | about 12 minutes, plus running the programs | Choose a setting without cheating, tell a real gain from a lucky split, repeat the path on a yes/no label and avoid the common mistakes |
| Advanced | 9, and the advanced practice | optional, about 2 minutes | Explain why the best baseline depends on the score you report |

Reading time counts the prose at 210 words a minute (the figure the site uses), with code and its output left out.

## In 60 Seconds

A model is a rule with numbers in it that a computer finds from examples. To build one honestly you need four steps, always in this order: put the examples in a table (features on the left, the label you want to predict on the right), hide some rows, score a **baseline** that learns nothing, and only then fit a model and score it on the hidden rows. The baseline is the number that makes the model's number mean something.

| | Average miss on the hidden rows (smaller is better) |
|---|---:|
| Baseline: always answer with the average label | 58.3 |
| First model: a tree with two questions about body mass index | 54.5 |

You reach for this path whenever someone says "let's try machine learning on this": it takes minutes and tells you whether the model is worth any more of your time. The number that tells you it worked is the gap between those two rows, measured on rows the model has not seen. Here the gap is 3.8 points on one split of the rows, and section 6 shows how far that single number can be trusted.

> [!TIP]
> **The Golden Rule of a First Model:** Never look at a model's score alone. Put the score of a baseline that learns nothing beside it, and measure both on rows the model was not fitted on. A model that cannot beat the baseline on those rows has learned nothing worth shipping.

---

## Why This Matters (Core)

Suppose a clinic keeps a table of its diabetes patients and asks you: "can a computer predict how far each patient's disease will have progressed a year from now, from numbers we already measure?" The tempting move is to pick an algorithm from a library and run it. The trouble is that every model produces a number, and a number with nothing to compare it with says nothing. Is a miss of 54 points good? It depends on what you would miss by without any model, and on whether you measured on patients the model had already seen.

This lesson is the short version of the whole discipline, small enough to finish in one sitting. The rest of this track takes each step further: [how to split the rows](../02-train-validation-test-splits-and-data-leakage/README.md), [which score to report](../05-evaluation-metrics-regression-and-classification/README.md), and [why a model can fit its own rows well and new rows badly](../04-bias-variance-tradeoff-underfitting-overfitting/README.md). You need none of them to follow this page.

> **Real data.** The patients are the 442 rows of scikit-learn's diabetes data set, which ships with the library, so every number below can be reproduced offline. It is a teaching data set, not a clinical tool.

## 1. Six Patients and the Four Words (Core)

Start with six real patients, so that you can do the whole job by hand. For each one we have the **body mass index** (bmi, a weight-for-height number) and a score of **how far the disease had progressed one year later** (higher is worse). Sorted by bmi:

| Patient | A | B | C | D | E | F |
|:---|---:|---:|---:|---:|---:|---:|
| bmi | 21.6 | 22.6 | 23.0 | 25.3 | 30.5 | 32.1 |
| Progression one year later | 75 | 97 | 135 | 206 | 141 | 151 |

Four words, each pointing at something in this table:

- A **feature** is a column we know in advance and let the model use. Here: bmi.
- The **label** is the column we want to predict. Here: progression one year later. (You will also see it called the target.)
- A **parameter** is a number the fit finds from the rows. Below, the fit will find three of them.
- A **hyperparameter** is a setting you choose before the fit; the fit never changes it. Below: how many questions the model may ask.

![A table of four real patients with the columns age, bmi, bp and progression. The bmi column is marked as a feature (what we know) and the progression column as the label (what we predict). Below, a decision tree model is marked with its parameters, which the fit finds, and the setting max_depth equals 2, which the person chooses before the fit.](images/four-words.svg)

*The four words on one example. You choose the hyperparameter; the fit finds the parameters.*

**The baseline first.** A baseline is a way of answering that learns nothing from the features. For a number, the simplest is: always answer with the average label. Here the average of the six labels is $805 / 6 = 134.2$. Every patient gets the answer 134.2, and we score the answers by the **average miss**: how many points off we are, on average.

**The problem.** Put a number on how far a set of answers is from the truth.

**The numbers.** The six labels, and the answer 134.2 for every patient:

| Patient | A | B | C | D | E | F |
|:---|---:|---:|---:|---:|---:|---:|
| Truth | 75 | 97 | 135 | 206 | 141 | 151 |
| Answer | 134.2 | 134.2 | 134.2 | 134.2 | 134.2 | 134.2 |

**The formula.** The average miss (its usual name is the mean absolute error) is

$$\text{average miss} = \frac{1}{n}\sum_{i=1}^{n} \left| y_i - \hat{y}_i \right|$$

| Symbol | Meaning |
|:---:|:---|
| $n$ | the number of patients being scored (6 here) |
| $y_i$ | the true label of patient $i$ |
| $\hat{y}_i$ | the answer the model or baseline gave for patient $i$ (read "y hat") |
| $\lvert\cdot\rvert$ | the size of a number with its sign dropped |
| $\sum$ | add up over every patient |

**The substitution.** The misses are $\lvert 75 - 134.2\rvert = 59.2$, then 37.2, 0.8, 71.8, 6.8 and 16.8. They add up to 192.7, and $192.7 / 6 = 32.1$. The baseline misses by 32.1 points on average.

**What the number means.**

- *Why drop the sign?* Without it a patient we over-estimate by 50 and one we under-estimate by 50 would cancel, and a useless model would look perfect.
- *In what unit?* The unit of the label: points of progression. "32.1" reads as "off by about 32 points of progression".
- *What does one odd patient do?* A single patient whose label is 300 points away adds 300 to the sum, once. The average moves, but only in proportion; a squared score would move much more (that is the subject of the [metrics lesson](../05-evaluation-metrics-regression-and-classification/README.md)).

**Your turn.** Now a model. Make it ask one question: "is the bmi above some cut?". Everyone below the cut gets the average label of the patients below it, everyone above gets the average of those above. Try the cut at 22.8 (between B and C). What are the two answers, and what is the average miss?

<details><summary>Answer</summary>

Below the cut are A and B, with labels 75 and 97: the average is 86, and each is 11 points off. Above are C, D, E and F, with labels 135, 206, 141 and 151: the average is 158.25. The misses there are 23.25, 47.75, 17.25 and 7.25. The six misses add up to 117.5 and the average miss is 19.6, against 32.1 for the baseline.

</details>

That is learning, in its smallest form: the fit tried cuts, and for each one it worked out the answers and scored them. The three numbers it ended with (the cut and the two answers) are the parameters. The program does exactly this for every possible cut. It uses only the standard library, so you can run it in the page.

```python
"""A baseline and a one-question model on six patients. Standard library only, so it runs in the page.

The six rows are the first six of scikit-learn's diabetes data (real patients): body mass index (the feature) and a score of how far the disease
had progressed one year later (the label; higher is worse).
"""

# (bmi, progression one year later)
patients = [(32.1, 151), (21.6, 75), (30.5, 141), (25.3, 206), (23.0, 135), (22.6, 97)]
labels = [y for _, y in patients]


def average_miss(truth, guesses):
    """Mean absolute error: how far off the guesses are on average, in the units of the label."""
    return sum(abs(t - g) for t, g in zip(truth, guesses)) / len(truth)


# 1. The baseline: ignore the feature, always answer with the average label.
baseline = sum(labels) / len(labels)
print(f"baseline answer for everyone: {baseline:.1f}")
print(f"baseline average miss on these six: {average_miss(labels, [baseline] * 6):.1f}")

# 2. One question: "is bmi above a cut?"  Each side answers with its own average label.
print()
print("cut at   left answer   right answer   average miss")
best = None
bmis = sorted(b for b, _ in patients)
for low, high in zip(bmis, bmis[1:]):
    cut = (low + high) / 2
    left = [y for b, y in patients if b <= cut]
    right = [y for b, y in patients if b > cut]
    left_answer, right_answer = sum(left) / len(left), sum(right) / len(right)
    guesses = [left_answer if b <= cut else right_answer for b, _ in patients]
    miss = average_miss(labels, guesses)
    print(f"{cut:6.2f}   {left_answer:11.1f}   {right_answer:12.1f}   {miss:12.1f}")
    if best is None or miss < best[0]:
        best = (miss, cut, left_answer, right_answer)

miss, cut, left_answer, right_answer = best
print()
print(f"learned: cut = {cut:.2f}, answers {left_answer:.1f} and {right_answer:.1f}  (three numbers found from the data)")
print(f"average miss with the learned question: {miss:.1f}   (the baseline's: {average_miss(labels, [baseline] * 6):.1f})")
```

**Observed output (Python 3.13.14, standard library only):**

```text
baseline answer for everyone: 134.2
baseline average miss on these six: 32.1

cut at   left answer   right answer   average miss
 22.10          75.0          146.0           21.7
 22.80          86.0          158.2           19.6
 24.15         102.3          166.0           24.2
 27.90         128.2          146.0           29.8
 31.30         130.8          151.0           29.9

learned: cut = 22.80, answers 86.0 and 158.2  (three numbers found from the data)
average miss with the learned question: 19.6   (the baseline's: 32.1)
```

What to notice:

- **The baseline's 32.1 matches the hand calculation.**
- **Five cuts were tried, one between each pair of neighbouring patients,** and the cut at 22.80 has the lowest average miss, 19.6, as you found by hand.
- **The model beat the baseline, but only on the six patients it was fitted on.** Those are the rows the cut was chosen to suit, so the 19.6 flatters it. The next sections measure what matters: patients it has not seen.

**Try it.** *Predict:* if patient D's progression were 126 instead of 206, would the best cut move? *Run:* change `(25.3, 206)` to `(25.3, 126)` and press Run. *Explain:* what did the data decide?

<details><summary>Answer</summary>

The cut stays at 22.80. What changes are the answers: the right-hand group now averages 138.2 instead of 158.2, the baseline's answer drops to 120.8, and the learned question misses by 8.8 against the baseline's 23.2 (the program prints all of it). The data chose the cut by where the labels jump, and the answers by averaging: three numbers, none of them typed by a person.

</details>

## 2. The Whole Table and the Rows We Hide (Core)

Six patients are enough to see the idea and far too few to trust it. The full table has 442 patients and ten features: age, sex, body mass index, blood pressure and six blood measurements. We keep it simple and start with **one** feature, bmi, and the same label.

Before fitting anything we do one more thing: we **hide some rows**. A quarter of the patients (111 of 442) are set aside as the **test rows**, and the model is only allowed to look at the other 331, the **train rows**. This is the whole defence against fooling ourselves: a rule that was chosen to suit the rows it was fitted on will look good on them (you saw that with the six patients), so the honest score is the one on rows that played no part in the choice. The program below loads the table, shows its first rows and makes the split. `random_state=0` fixes the shuffle, so everyone who runs it gets the same 111 test rows.

```python
"""Features, label, and the rows we hold back. Real data: the 442 patients of scikit-learn's diabetes data, with the raw (unscaled) numbers."""
import numpy as np
import pandas as pd
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.model_selection import train_test_split

print("python libraries: numpy", np.__version__, " pandas", pd.__version__, " scikit-learn", sklearn.__version__)
data = load_diabetes(scaled=False)
table = pd.DataFrame(data.data, columns=data.feature_names)
table["progression"] = data.target
print(f"{len(table)} patients, {table.shape[1] - 1} features and 1 label")
print(table[["age", "bmi", "bp", "progression"]].head(6).to_string())

X = table[["bmi"]]                      # the feature we start with: a table with ONE column
y = table["progression"]                # the label: the number we want to predict
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0)
print(f"\ntrain rows {len(y_train)} (the model may look at these), test rows {len(y_test)} (hidden until the final score)")
print(f"label on the train rows: mean {y_train.mean():.1f}, smallest {y_train.min():.0f}, largest {y_train.max():.0f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
python libraries: numpy 2.6.0  pandas 3.1.2  scikit-learn 1.10.0
442 patients, 10 features and 1 label
    age   bmi     bp  progression
0  59.0  32.1  101.0        151.0
1  48.0  21.6   87.0         75.0
2  72.0  30.5   93.0        141.0
3  24.0  25.3   84.0        206.0
4  50.0  23.0  101.0        135.0
5  23.0  22.6   89.0         97.0

train rows 331 (the model may look at these), test rows 111 (hidden until the final score)
label on the train rows: mean 151.9, smallest 25, largest 346
```

What to notice:

- **The first three rows are the patients of section 1 again** (bmi 32.1, 21.6 and 30.5, labels 151, 75 and 141), now with age and blood pressure beside them, which we ignore for the moment.
- **`X` has one column and `y` is the label.** Capital `X` for a table of features, lowercase `y` for the label column: a habit of the whole field.
- **The label ranges from 25 to 346 on the train rows, with a mean of 151.9.** That mean is the baseline's answer in the next section.

## 3. The Baseline Comes First (Core)

Before any algorithm, score the answer that needs none: every patient gets the average label of the **train** rows. The baseline never looks at the features, so whatever skill a model has must show up as a gain over it. The average comes from the train rows only: the test labels stay hidden until the scoring.

```python
"""Score a baseline BEFORE fitting any model: always answer with the average label of the training rows."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.dummy import DummyRegressor
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_diabetes(scaled=False)
X, y = data.data[:, [2]], data.target                        # one feature: bmi
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0)

mean_answer = y_train.mean()
print(f"the average label of the {len(y_train)} train rows: {mean_answer:.1f}")
by_hand = mean_absolute_error(y_test, np.full(len(y_test), mean_answer))
print(f"average miss of 'always answer {mean_answer:.1f}' on the {len(y_test)} test rows: {by_hand:.1f}")

dummy = DummyRegressor(strategy="mean").fit(X_train, y_train)
print(f"scikit-learn's DummyRegressor gives the same number: {mean_absolute_error(y_test, dummy.predict(X_test)):.1f}")

median = DummyRegressor(strategy="median").fit(X_train, y_train)
print(f"answering with the median ({np.median(y_train):.1f}) instead misses by {mean_absolute_error(y_test, median.predict(X_test)):.2f}; the mean's miss is {by_hand:.2f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
the average label of the 331 train rows: 151.9
average miss of 'always answer 151.9' on the 111 test rows: 58.3
scikit-learn's DummyRegressor gives the same number: 58.3
answering with the median (139.0) instead misses by 58.25; the mean's miss is 58.31
```

What to notice:

- **Always answering 151.9 misses by 58.3 points on the 111 test rows.** That is the bar. A model that does not get below 58.3 here has learned nothing.
- **The hand-written average and `DummyRegressor` give the same number.** `DummyRegressor` is scikit-learn's ready-made baseline, so you can use the same fit and predict calls for the baseline as for a real model.
- **The median does about as well** (58.25 against 58.31). Which one is the better baseline depends on the score, a point section 9 works out.

## 4. The First Model and an Honest Comparison (Core)

Now the model: a decision tree that may ask at most two questions about bmi, which is a scikit-learn `DecisionTreeRegressor(max_depth=2)`. It is the model of section 1 (a cut, then the average of each side), applied to each side once more. `max_depth=2` is the hyperparameter: we chose it, the fit did not. Everything else the tree contains is a parameter, found from the 331 train rows.

```python
"""The first model: a decision tree with at most two questions about bmi. Compare it with the baseline on rows it never saw."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.dummy import DummyRegressor
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeRegressor, export_text

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_diabetes(scaled=False)
X, y = data.data[:, [2]], data.target
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0)

baseline = DummyRegressor(strategy="mean").fit(X_train, y_train)
model = DecisionTreeRegressor(max_depth=2, random_state=0).fit(X_train, y_train)   # max_depth=2 is a hyperparameter: we chose it

print(export_text(model, feature_names=["bmi"]))
print(f"parameters the fit found: {model.tree_.node_count - model.get_n_leaves()} cut points and {model.get_n_leaves()} leaf answers")
print()
print("                 train rows   test rows")
print(f"baseline (mean)  {mean_absolute_error(y_train, baseline.predict(X_train)):10.1f}   {mean_absolute_error(y_test, baseline.predict(X_test)):9.1f}")
print(f"tree, depth 2    {mean_absolute_error(y_train, model.predict(X_train)):10.1f}   {mean_absolute_error(y_test, model.predict(X_test)):9.1f}")
print("(average miss in label units: smaller is better)")
print()
for bmi in (20, 26, 33):
    print(f"a patient with bmi {bmi}: the tree answers {model.predict([[bmi]])[0]:.1f}, the baseline {baseline.predict([[bmi]])[0]:.1f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
|--- bmi <= 27.75
|   |--- bmi <= 25.65
|   |   |--- value: [109.08]
|   |--- bmi >  25.65
|   |   |--- value: [159.70]
|--- bmi >  27.75
|   |--- bmi <= 33.15
|   |   |--- value: [202.35]
|   |--- bmi >  33.15
|   |   |--- value: [267.38]

parameters the fit found: 3 cut points and 4 leaf answers

                 train rows   test rows
baseline (mean)        68.2        58.3
tree, depth 2          49.9        54.5
(average miss in label units: smaller is better)

a patient with bmi 20: the tree answers 109.1, the baseline 151.9
a patient with bmi 26: the tree answers 159.7, the baseline 151.9
a patient with bmi 33: the tree answers 202.4, the baseline 151.9
```

![A scatter of progression against body mass index for 442 diabetes patients, train rows grey and test rows amber. A flat red line at 151.9 is the baseline that always answers with the average label. A blue staircase with four steps is the depth-2 decision tree: about 109 below a bmi of 25.65, 160 up to 27.75, 202 up to 33.15 and 267 above.](images/baseline-and-tree.svg)

*The baseline is one flat line; the tree is a staircase with four steps. The parameters are where the steps are and how high.*

What to notice:

- **You can read the model.** "bmi at most 27.75 and at most 25.65: answer 109.1" is a rule a clinician can argue with. The tree holds 3 cut points and 4 leaf answers: seven parameters, found by the fit.
- **On the test rows the tree misses by 54.5 and the baseline by 58.3:** the model is 3.8 points better, 6.5% fewer points missed. That is the honest comparison, and it is modest.
- **Compare like with like.** On the train rows the baseline misses by 68.2 and the tree by 49.9; those are scores on rows the tree saw, and they are not the verdict. The baseline's own train number (68.2) is higher than its test number (58.3), which says something else: this particular test set happens to be easier than the train set, and section 6 shows how much that matters.
- **The questions are sensible.** The answer rises with bmi, from 109 to 267, which is what the scatter shows.

**Try it.** *Predict:* what does the tree answer for a patient with a bmi of 28? *Run:* read it off the printed rules (or call `model.predict([[28]])`). *Explain:* what would change the answer?

<details><summary>Answer</summary>

28 is above 27.75 and not above 33.15, so the answer is 202.4: the leaf for "bmi above 27.75, at most 33.15". Only a different fit could change it: other train rows would move the cuts and the leaf averages, which is the point of calling them parameters. Changing `max_depth` would change how many leaves there are.

</details>

That is the whole path: a table, hidden rows, a baseline, a model, a comparison on the hidden rows. A reader who stops here can already run a first experiment on their own table. The next sections make each step more reliable.

## 5. Choosing the Hyperparameter Without Cheating (Hands-on)

Why depth 2? So far it was a guess. The depth is a setting and we can try several, but there is a trap: if we try depths 1 to 8 and keep the one with the lowest miss on the **test** rows, the test rows have taken part in the choice, so they are no longer unseen and the winning score is optimistic. The cure is a third set of rows: **validation rows**, cut from the non-test rows, on which we compare settings. The test rows stay locked away until one final score.

One validation split is a small sample (83 rows) and its result is noisy, so the program below repeats the split 20 times for each depth and averages.

```python
"""A hyperparameter is a setting you choose before fitting. Choose max_depth on VALIDATION rows (averaged over 20 splits, so one lucky split cannot decide),
and touch the test rows once, at the end."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeRegressor

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_diabetes(scaled=False)
X, y = data.data[:, [2]], data.target
X_rest, X_test, y_rest, y_test = train_test_split(X, y, test_size=0.25, random_state=0)      # the test rows: locked away
print(f"{len(y_rest)} rows to choose with, {len(y_test)} test rows (not used until the last line)\n")

print("max_depth   fit rows   validation rows (mean of 20 splits, and the spread)")
validation = {}
for depth in range(1, 9):
    fit_miss, val_miss = [], []
    for seed in range(20):
        X_fit, X_val, y_fit, y_val = train_test_split(X_rest, y_rest, test_size=0.25, random_state=seed)
        model = DecisionTreeRegressor(max_depth=depth, random_state=0).fit(X_fit, y_fit)
        fit_miss.append(mean_absolute_error(y_fit, model.predict(X_fit)))
        val_miss.append(mean_absolute_error(y_val, model.predict(X_val)))
    validation[depth] = np.mean(val_miss)
    print(f"{depth:9d}   {np.mean(fit_miss):8.1f}   {validation[depth]:8.1f} +/- {np.std(val_miss):.1f}")

chosen = min(validation, key=validation.get)
print(f"\nlowest validation miss: max_depth = {chosen}")
final = DecisionTreeRegressor(max_depth=chosen, random_state=0).fit(X_rest, y_rest)         # refit on all the non-test rows
print(f"refit on the {len(y_rest)} non-test rows; average miss on the {len(y_test)} test rows, scored once: {mean_absolute_error(y_test, final.predict(X_test)):.1f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
331 rows to choose with, 111 test rows (not used until the last line)

max_depth   fit rows   validation rows (mean of 20 splits, and the spread)
        1       53.1       57.1 +/- 3.4
        2       49.3       54.1 +/- 3.1
        3       47.8       53.1 +/- 3.2
        4       45.2       54.3 +/- 3.0
        5       41.8       53.8 +/- 3.2
        6       38.6       54.8 +/- 3.2
        7       35.5       56.0 +/- 3.6
        8       33.3       56.2 +/- 3.8

lowest validation miss: max_depth = 3
refit on the 331 non-test rows; average miss on the 111 test rows, scored once: 54.7
```

![Two lines against max_depth from 1 to 8. The miss on the rows the tree was fitted on falls steadily from 53.1 to 33.3. The miss on validation rows, averaged over 20 splits, falls from 57.1 to its lowest value of 53.1 at depth 3 and then rises to 56.2 at depth 8. A dashed line marks depth 3 as the chosen value.](images/depth-fit-versus-validation.svg)

*Deeper trees keep fitting their own rows better; on validation rows the miss stops improving at depth 3 and then gets worse.*

What to notice:

- **The fit rows always improve with depth** (53.1 down to 33.3): a deeper tree can always hug its own rows more closely. That number cannot choose a depth.
- **The validation rows improve until depth 3 (53.1) and then get worse** (56.2 at depth 8). More questions started fitting noise: this is overfitting, the subject of [the bias-variance lesson](../04-bias-variance-tradeoff-underfitting-overfitting/README.md).
- **Depths 2 to 5 are within the spread** (about 3 points) of one another. The data cannot tell them apart; take the simplest. Depth 2 is a perfectly good first choice, and the test rows say 54.7 for depth 3 against 54.5 for depth 2: no difference worth a rule.
- **The test rows were touched once, at the end,** after the depth was fixed and the tree refitted on all 331 non-test rows.

## 6. Is the Gain Real? Thirty Splits (Hands-on)

The 3.8-point gain came from one random split. A different shuffle gives different test rows and a different number. To see how much, repeat the baseline-versus-tree comparison on 30 different splits.

```python
"""One split is one draw. Repeat the baseline-versus-tree comparison on 30 different splits and count how often the tree wins."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.dummy import DummyRegressor
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeRegressor

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_diabetes(scaled=False)
X, y = data.data[:, [2]], data.target
base, tree, wins = [], [], 0
for seed in range(30):
    Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, random_state=seed)
    b = mean_absolute_error(yb, DummyRegressor().fit(Xa, ya).predict(Xb))
    t = mean_absolute_error(yb, DecisionTreeRegressor(max_depth=2, random_state=0).fit(Xa, ya).predict(Xb))
    base.append(b)
    tree.append(t)
    wins += t < b
gain = np.array(base) - np.array(tree)
print(f"baseline test miss: mean {np.mean(base):.1f}, spread {np.std(base):.1f}   (30 splits)")
print(f"tree depth 2:       mean {np.mean(tree):.1f}, spread {np.std(tree):.1f}")
print(f"gain per split: mean {gain.mean():.1f}, smallest {gain.min():.1f}, largest {gain.max():.1f}; the tree beat the baseline on {wins} of 30 splits")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
baseline test miss: mean 64.7, spread 3.9   (30 splits)
tree depth 2:       mean 52.2, spread 3.0
gain per split: mean 12.5, smallest 3.8, largest 18.8; the tree beat the baseline on 30 of 30 splits
```

![Thirty pairs of dots joined by lines: the baseline's test miss on the left and the depth-2 tree's on the right, one pair per random split. Every line slopes down, so the tree wins on all 30, but the drop ranges from 3.8 to 18.8 points. The split used in the lesson is drawn in amber and is the one with the smallest gain.](images/thirty-splits.svg)

*Every line slopes down: the tree beats the baseline on each split. The split we used happens to be the least flattering one.*

What to notice:

- **The tree wins on all 30 splits.** That is real evidence of a gain, much stronger than one comparison.
- **The size of the gain varies a lot:** from 3.8 to 18.8 points, with a mean of 12.5. The baseline's own miss moves between splits too (spread 3.9), which is why we always compare on the same rows.
- **Our split was the least flattering of the 30.** Its gain of 3.8 is the smallest, and the mean over many splits is 12.5. A first look at one split can mislead in either direction; this one understated the model.
- **The way to read a single number:** a gain smaller than the spread between splits should make you cautious. [Cross-validation](../03-cross-validation-k-fold-stratified-and-time-based/README.md) is the tidy way to do this repetition.

## 7. Another Model, Another Label (Hands-on)

Two quick checks that the path is not special to one model or to numbers. First, other models on the same yardstick, the same train rows and the same test rows: a straight line on bmi, and a straight line that uses all ten features.

```python
"""Three models and a baseline on the same held-out rows: a line on bmi, a line on all ten features, and the shallow tree."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.dummy import DummyRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeRegressor

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_diabetes(scaled=False)
rows_train, rows_test, y_train, y_test = train_test_split(np.arange(len(data.target)), data.target, test_size=0.25, random_state=0)
bmi, everything = data.data[:, [2]], data.data

line = LinearRegression().fit(bmi[rows_train], y_train)
print(f"line on bmi: label = {line.intercept_:.1f} + {line.coef_[0]:.2f} * bmi   (two parameters)")
candidates = [
    ("baseline: the average label", DummyRegressor().fit(bmi[rows_train], y_train), bmi),
    ("tree, depth 2, bmi only", DecisionTreeRegressor(max_depth=2, random_state=0).fit(bmi[rows_train], y_train), bmi),
    ("line on bmi", line, bmi),
    ("line on all 10 features", LinearRegression().fit(everything[rows_train], y_train), everything),
]
print("\nmodel                       test miss   gain over baseline")
base_miss = None
for name, model, X in candidates:
    miss = mean_absolute_error(y_test, model.predict(X[rows_test]))
    base_miss = miss if base_miss is None else base_miss
    print(f"{name:27s} {miss:9.1f}   {base_miss - miss:+18.1f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
line on bmi: label = -135.9 + 10.96 * bmi   (two parameters)

model                       test miss   gain over baseline
baseline: the average label      58.3                 +0.0
tree, depth 2, bmi only          54.5                 +3.8
line on bmi                      53.3                 +5.0
line on all 10 features          45.1                +13.2
```

The line on bmi (two parameters: an intercept and a slope) beats the baseline by 5.0 points and the tree by 1.2; the line with all ten features beats the baseline by 13.2. Using more of the table helped more than choosing a cleverer shape for one column. Nothing here ranks algorithms in general: it says that on this split, with these features, the yardstick works for any model that can predict.

Second, a yes/no label. The path is the same, and only the baseline changes: for a class label the simplest answer is the **most frequent class**. Real data: 569 breast-cancer samples from scikit-learn (label 0 malignant, 1 benign), with 30 features.

```python
"""The same four steps for a yes/no label: the majority-class baseline, then a small tree. Real data: 569 breast-cancer samples (0 = malignant, 1 = benign)."""
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.dummy import DummyClassifier
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_breast_cancer()
X, y = data.data, data.target
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
print(f"{len(y)} samples, {X.shape[1]} features; train {len(y_train)}, test {len(y_test)}")
print(f"label counts on the train rows: malignant {int((y_train == 0).sum())}, benign {int((y_train == 1).sum())}")

baseline = DummyClassifier(strategy="most_frequent").fit(X_train, y_train)
print(f"\nbaseline 'always answer benign': right on {baseline.score(X_test, y_test):.3f} of the test rows")
for depth in (1, 2, 3):
    tree = DecisionTreeClassifier(max_depth=depth, random_state=0).fit(X_train, y_train)
    print(f"tree, max_depth={depth}: train {tree.score(X_train, y_train):.3f}, test {tree.score(X_test, y_test):.3f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
569 samples, 30 features; train 426, test 143
label counts on the train rows: malignant 159, benign 267

baseline 'always answer benign': right on 0.629 of the test rows
tree, max_depth=1: train 0.930, test 0.888
tree, max_depth=2: train 0.932, test 0.888
tree, max_depth=3: train 0.977, test 0.916
```

What to notice:

- **Always answering "benign" is right on 62.9% of the test rows:** that is the bar. (A score of 62.9% sounds poor and 88.8% sounds good; only the comparison tells you what each means.)
- **A tree of depth 1 (one question) reaches 0.888, and a tree of depth 3 reaches 0.916.** All beat the baseline by a wide margin here.
- **The depth-3 train score, 0.977, is higher than its test score, 0.916:** the same gap between fitted rows and new rows as before.
- **Accuracy is the share of right answers, and it is not the only score.** When one kind of mistake costs more than the other, other scores matter: see [the metrics lesson](../05-evaluation-metrics-regression-and-classification/README.md).

## 8. Common Mistakes and How to Fix Them (Hands-on)

**1. No baseline.** "The model misses by 54.5" means nothing alone; the baseline missed by 58.3. Fix: score the baseline first, with the same rows and the same score.

**2. Scoring on the rows the model was fitted on.** A tree with no depth limit builds almost one leaf per patient:

```python
"""The trap: scoring on the rows the model was fitted on. A tree with no depth limit looks better and is worse."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.dummy import DummyRegressor
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeRegressor

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_diabetes(scaled=False)
X, y = data.data[:, [2]], data.target
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0)

baseline = DummyRegressor().fit(X_train, y_train)
print(f"baseline: train miss {mean_absolute_error(y_train, baseline.predict(X_train)):.1f}, test miss {mean_absolute_error(y_test, baseline.predict(X_test)):.1f}")
for label, depth in (("depth 2", 2), ("no limit", None)):
    model = DecisionTreeRegressor(max_depth=depth, random_state=0).fit(X_train, y_train)
    print(f"tree, {label:8s}: train miss {mean_absolute_error(y_train, model.predict(X_train)):.1f}, test miss {mean_absolute_error(y_test, model.predict(X_test)):.1f}, {model.get_n_leaves()} leaves")
print("\nThe unlimited tree has almost one leaf per patient: on the rows it was fitted on it looks excellent; on new rows it is worse than the baseline.")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
baseline: train miss 68.2, test miss 58.3
tree, depth 2 : train miss 49.9, test miss 54.5, 4 leaves
tree, no limit: train miss 32.4, test miss 66.4, 147 leaves

The unlimited tree has almost one leaf per patient: on the rows it was fitted on it looks excellent; on new rows it is worse than the baseline.
```

The unlimited tree has the best score on its own rows (32.4) and the worst on new ones (66.4, against 58.3 for doing nothing). Fix: report only scores on rows that were not used to fit.

**3. Choosing a setting with the test rows.** Trying settings until the test score is lowest, then quoting that score, uses the test rows twice (Practice, exercise 7). Fix: choose on validation rows, score the test rows once.

**4. Trusting one split.** The same model gave gains from 3.8 to 18.8 on different splits (section 6). Fix: repeat the split, or use cross-validation, and report the spread.

**5. Taking a baseline's average from all the rows.** Averaging over the test rows too lets the answer peek at what it is scored on; small here, and the habit grows into the leaks of [the splits lesson](../02-train-validation-test-splits-and-data-leakage/README.md). Fix: compute everything the model or baseline learns from the train rows only.

## 9. Which Baseline for Which Score (Advanced)

"Always answer with the average" was a choice. Is it the best constant answer? That depends on the score. Take the six patients of section 1 and try every constant answer from 0 to 300, scoring each by two different measures: the average miss of section 1, and the average **squared** miss (the more common score in textbooks; each miss is squared before averaging).

```python
"""Which constant answer is the best baseline? It depends on the score. Standard library only, so it runs in the page.

The six patients of section 1: try every whole-number answer from 0 to 300.
"""
labels = [75, 97, 135, 206, 141, 151]

absolute = {a: sum(abs(y - a) for y in labels) / len(labels) for a in range(301)}
squared = {a: sum((y - a) ** 2 for y in labels) / len(labels) for a in range(301)}

best_absolute = min(absolute.values())
ties = [a for a in absolute if absolute[a] == best_absolute]
best_squared = min(squared, key=squared.get)

print(f"mean of the labels {sum(labels) / len(labels):.1f}, median {sorted(labels)[2] / 2 + sorted(labels)[3] / 2:.1f}")
print(f"lowest average absolute miss: {best_absolute:.2f}, reached by every answer from {ties[0]} to {ties[-1]}")
print(f"lowest average squared miss:  {squared[best_squared]:.1f}, reached by the answer {best_squared}")
print()
print("answer   average absolute miss   average squared miss")
for a in (100, 120, 134, 138, 141, 160):
    print(f"{a:6d} {absolute[a]:23.2f} {squared[a]:22.1f}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
mean of the labels 134.2, median 138.0
lowest average absolute miss: 31.83, reached by every answer from 135 to 141
lowest average squared miss:  1728.8, reached by the answer 134

answer   average absolute miss   average squared miss
   100                   43.50                 2896.2
   120                   36.83                 1929.5
   134                   32.17                 1728.8
   138                   31.83                 1743.5
   141                   31.83                 1775.5
   160                   41.17                 2396.2
```

What to notice:

- **For the squared miss the best constant is the mean:** the program finds 134, the whole number nearest the mean 134.2. Squaring punishes the far patients heavily, and the average balances them.
- **For the absolute miss the best constant is the median:** every answer from 135 to 141, the two middle labels, ties at 31.83, and the median 138 is in the middle of them. The median ignores how far the far patients are, and counts only on which side they lie.
- **So the right baseline matches the score you report.** Section 3 reported the absolute miss and used the mean; the median would have been (slightly) better, 58.25 against 58.31 on the test rows. The difference is tiny here and can be large when a few labels are huge.
- **For a class label** the matching idea is the most frequent class for accuracy; a different score gets a different best constant answer.

## Practice (Hands-on, then Advanced)

Nine exercises, then interview questions. Try each before opening its answer.

**Conceptual**

<details><summary><strong>1. A tree with `max_depth=2` is fitted to predict progression from bmi, and its first cut is "bmi at most 27.75". Name the feature, the label, a parameter and the hyperparameter.</strong></summary>

The feature is bmi and the label is progression. The cut 27.75 is a parameter (the fit found it from the rows; so are the leaf answers). `max_depth=2` is the hyperparameter: a person chose it before the fit.

</details>

<details><summary><strong>2. Why is the baseline's average computed from the train rows and not from all 442?</strong></summary>

The test rows are there to measure how a rule that was built without them does on rows it has not seen. If the average includes the test labels, the baseline has seen the answers it is scored on. Here the effect is small, but the habit of letting hidden rows leak into what a model learns is how larger leaks start ([the splits lesson](../02-train-validation-test-splits-and-data-leakage/README.md)).

</details>

<details><summary><strong>3. True or false: the model with the lower miss on its own fitted rows is the better model.</strong></summary>

False. The tree with no depth limit missed by 32.4 on its fitted rows against 49.9 for depth 2, and by 66.4 on the test rows against 54.5 (section 8). A model can always be made to fit its own rows better; only rows it did not see say whether it learned something that carries over.

</details>

**Numerical**

<details><summary><strong>4. Five test patients have true labels 120, 90, 200, 150 and 140. The baseline answers 150 for all of them; a model answers 110, 100, 180, 160 and 150. Compute the average miss of each, and how much of the baseline's miss the model removes.</strong></summary>

Baseline misses: 30, 60, 50, 0 and 10, which add up to 150, so the average is 30.0. Model misses: 10, 10, 20, 10 and 10, which add up to 60, so the average is 12.0. The model removes 18.0 of the baseline's 30.0 points. The last program in the solution of exercise 9 prints these numbers (it runs in the page).

</details>

<details><summary><strong>5. On the test rows the baseline misses by 58.3 and the tree by 54.5. By what share does the tree reduce the miss?</strong></summary>

$(58.3 - 54.5) / 58.3 = 0.065$, so 6.5%. Say the unit when you report it: 3.8 points of progression fewer on average, on this split. Section 6 shows that on other splits the gain was larger.

</details>

**Implementation and debugging**

**6.** The report below says the model beats the baseline by a wide margin. The baseline's number is right (58.3). Find what is wrong with the model's number.

```python
"""Exercise 6: a report that says 'test miss' and is not one."""
from sklearn.datasets import load_diabetes
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeRegressor

data = load_diabetes(scaled=False)
X, y = data.data[:, [2]], data.target
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0)

model = DecisionTreeRegressor(max_depth=2, random_state=0).fit(X_train, y_train)
predictions = model.predict(X_train)
print(f"baseline test miss: 58.3")
print(f"model test miss:    {mean_absolute_error(y_train, predictions):.1f}")
```

```text
baseline test miss: 58.3
model test miss:    49.9
```

<details><summary>Solution</summary>

`predictions` come from `model.predict(X_train)` and are compared with `y_train`: this is the miss on the rows the model was fitted on, labelled as a test miss. The fix is `model.predict(X_test)` compared with `y_test`, which gives 54.5, a gain of 3.8 points rather than the 8.4 the buggy report claims. The program in the solution of exercise 9 prints both.

</details>

**7.** A teammate writes: "I tried `max_depth` from 1 to 8, scored each tree on the test rows, kept the depth with the lowest test miss, and report that test miss as the model's result." What is wrong, and what do you change?

<details><summary>Solution</summary>

The test rows chose the depth, so the number reported is the best of eight draws on rows that are no longer unseen: it is biased low. Here the bias is small (the choice lands on depth 2 with 54.5, and the honest procedure of section 5 gives 54.7), but it is a bias in the model's favour every time. Fix: pick the depth on validation rows (as in section 5), then score the test rows once. The program below reruns the buggy procedure.

</details>

**A decision**

<details><summary><strong>8. A colleague has one split, a model that beats the baseline by 3.8 points out of 58.3, and wants to ship it. What do you check first, and what would change your mind?</strong></summary>

First, whether 3.8 is bigger than the noise: repeat the comparison on many splits (section 6: gains from 3.8 to 18.8, always positive). Second, whether the gain matters for the decision the model feeds: a few points of progression may or may not change what a clinic does; ask what an error costs. Third, compare against a cheaper alternative (the baseline, a line, a rule) rather than against nothing. A gain that is positive on every split and large against the cost of errors supports shipping; a gain that flips sign across splits, or that nobody can use, does not.

</details>

**An independent exercise**

**9.** Repeat the whole path with blood pressure (`bp`, column 3 of the data) as the only feature, with the same split, the baseline and a tree of depth 2. Which of bmi and bp gives the larger gain on this split? Say what else you would want to know before saying that bp is the better feature.

<details><summary>Solution</summary>

The program below (which also holds the answers to exercises 6 and 7) prints the baseline and tree misses for both features: bmi gives 58.3 and 54.5 (a gain of 3.8), bp gives 58.3 and 53.8 (a gain of 4.5). On this one split bp looks slightly better, but the difference of 0.7 points is much smaller than the split-to-split spread of section 6 (the gain on bmi alone ranged from 3.8 to 18.8), so it says nothing about which feature is better. To decide you would repeat over many splits for both and look at the gap in each.

```python
"""Answers to exercise 6 (a score that is not a test score), exercise 7 (a hyperparameter chosen on the test rows) and exercise 9 (another feature)."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.dummy import DummyRegressor
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeRegressor

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_diabetes(scaled=False)
y = data.target


def split(column):
    X = data.data[:, [column]]
    return train_test_split(X, y, test_size=0.25, random_state=0)


# Exercise 6. The buggy report scored the model on the rows it was fitted on and called it the test miss.
X_train, X_test, y_train, y_test = split(2)
model = DecisionTreeRegressor(max_depth=2, random_state=0).fit(X_train, y_train)
print(f"exercise 6, buggy report: 'test miss' {mean_absolute_error(y_train, model.predict(X_train)):.1f}")
print(f"exercise 6, fixed:        test miss   {mean_absolute_error(y_test, model.predict(X_test)):.1f}   (the baseline's is 58.3)\n")

# Exercise 7. The buggy loop picks max_depth by the TEST miss and then reports that same number as the result.
X_train, X_test, y_train, y_test = split(2)
by_test = {depth: mean_absolute_error(y_test, DecisionTreeRegressor(max_depth=depth, random_state=0).fit(X_train, y_train).predict(X_test)) for depth in range(1, 9)}
best = min(by_test, key=by_test.get)
print(f"exercise 7, buggy: depth {best} has the lowest TEST miss, {by_test[best]:.1f}, and that is reported as the result")
print("  the test rows chose the depth, so they are no longer unseen. The fix is the procedure of section 5: choose on validation rows, score the test rows once.")

# Exercise 9. The same four steps with blood pressure (bp, column 3) as the only feature.
print("\nexercise 9: one feature at a time, same split, tree of depth 2")
print("feature   baseline miss   tree miss   gain")
for name, column in (("bmi", 2), ("bp", 3)):
    X_train, X_test, y_train, y_test = split(column)
    base = mean_absolute_error(y_test, DummyRegressor().fit(X_train, y_train).predict(X_test))
    tree = mean_absolute_error(y_test, DecisionTreeRegressor(max_depth=2, random_state=0).fit(X_train, y_train).predict(X_test))
    print(f"{name:7s} {base:14.1f} {tree:11.1f} {base - tree:+7.1f}")
```

```text
numpy 2.6.0  scikit-learn 1.10.0
exercise 6, buggy report: 'test miss' 49.9
exercise 6, fixed:        test miss   54.5   (the baseline's is 58.3)

exercise 7, buggy: depth 2 has the lowest TEST miss, 54.5, and that is reported as the result
  the test rows chose the depth, so they are no longer unseen. The fix is the procedure of section 5: choose on validation rows, score the test rows once.

exercise 9: one feature at a time, same split, tree of depth 2
feature   baseline miss   tree miss   gain
bmi               58.3        54.5    +3.8
bp                58.3        53.8    +4.5
```

And the numbers of exercises 4 and 5, which need no library, so this one runs in the page:

```python
"""Answers to the numerical exercises. Standard library only, so it runs in the page."""


def average_miss(truth, guesses):
    return sum(abs(t - g) for t, g in zip(truth, guesses)) / len(truth)


# Exercise 4: five test patients, the baseline always says 150, the model says 110, 100, 180, 160, 150.
truth = [120, 90, 200, 150, 140]
baseline_miss = average_miss(truth, [150] * 5)
model_miss = average_miss(truth, [110, 100, 180, 160, 150])
print(f"exercise 4: baseline miss {baseline_miss:.1f}, model miss {model_miss:.1f}, the model removes {baseline_miss - model_miss:.1f} of the {baseline_miss:.1f}")

# Exercise 5: the lesson's test numbers, as a share of the baseline's miss.
print(f"exercise 5: (58.3 - 54.5) / 58.3 = {(58.3 - 54.5) / 58.3:.1%} fewer points missed than the baseline")
```

```text
exercise 4: baseline miss 30.0, model miss 12.0, the model removes 18.0 of the 30.0
exercise 5: (58.3 - 54.5) / 58.3 = 6.5% fewer points missed than the baseline
```

</details>

### Interview questions

**Beginner**

> [!interview]
> What are a feature, a label, a parameter and a hyperparameter? Give an example of each.

<details><summary>What a strong answer covers</summary>

- A feature is an input column the model may use (bmi); the label is the column to predict (progression).
- A parameter is a number the fit finds from the data (a cut point, a leaf answer, a slope); a hyperparameter is a setting chosen before the fit and not changed by it (`max_depth`).

</details>

> [!interview]
> Why do you score a baseline before fitting a model?

<details><summary>What a strong answer covers</summary>

- A model's score has no meaning alone: it is the gap to the baseline that says whether the model learned anything (54.5 against 58.3 here).
- The baseline is cheap (the average label, the most frequent class), and if a model cannot beat it, nothing more is worth doing with that model.

</details>

> [!interview]
> Why do you hold some rows out of training?

<details><summary>What a strong answer covers</summary>

- A model chosen to suit its training rows looks good on them (training miss 32.4, test miss 66.4 for the unlimited tree); only rows it did not see estimate how it will do on new ones.

</details>

**Intermediate**

> [!interview]
> You tried ten hyperparameter settings and report the best test score. What is wrong?

<details><summary>What a strong answer covers</summary>

- The test rows chose the setting, so the best score is optimistic. Choose on validation rows (or by cross-validation) and use the test rows once.

</details>

> [!interview]
> Your model beats the baseline by 3 points on one test split. How do you decide whether it is better?

<details><summary>What a strong answer covers</summary>

- Repeat on many splits and compare the gain with its spread (3.8 to 18.8 in section 6); ask whether the gain matters for the decision the model feeds.

</details>

> [!interview]
> What baseline would you use for a yes/no label with 63% of the rows in one class, and what does it tell you?

<details><summary>What a strong answer covers</summary>

- The most frequent class: always answering it is right on 62.9% of the breast-cancer test rows, so a model needs well above 63% accuracy to be doing something; and when the classes are unequal, accuracy alone is not enough (the metrics lesson).

</details>

**Advanced**

<details><summary><strong>Drill 1. (Advanced) Which constant answer minimises the average absolute miss, and which the average squared miss? What does that say about choosing a baseline?</strong></summary>

The median minimises the average absolute miss and the mean minimises the average squared miss (section 9 checks it on six patients: the best absolute-miss answer lies between 135 and 141, the best squared-miss answer is the mean 134.2). So a baseline should be chosen to match the score you will report; comparing a model scored by absolute miss with a mean baseline is slightly unfair to the baseline, and a large gap between mean and median is itself information about the labels.

</details>

<details><summary><strong>Drill 2. (Advanced) The baseline missed by 68.2 on the train rows and 58.3 on the test rows. What does that tell you, and what would you do about it?</strong></summary>

The two sets of rows are not equally easy: the labels of the test rows are closer to the train mean than the train rows' are. With 111 rows that is ordinary sampling variation, and it is one reason to compare only on the same rows and to repeat over many splits. Cross-validation does the repeating tidily, and a stratified or grouped split helps when the variation is structural rather than chance.

</details>

## Cheat Sheet

> [!cheatsheet] A first model, step by step
> ### The moves
> - `X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0)`: hide a quarter of the rows
> - `DummyRegressor().fit(X_train, y_train)` or `DummyClassifier(strategy="most_frequent")`: the baseline
> - `DecisionTreeRegressor(max_depth=2, random_state=0).fit(X_train, y_train)`: a first model
> - `mean_absolute_error(y_test, model.predict(X_test))`: the average miss on the hidden rows
>
> ### Decide
> - Number to predict: baseline is the average (or the median for absolute misses); yes/no: the most frequent class.
> - Choosing a setting: use validation rows, never the test rows.
> - Gain smaller than the spread across splits: repeat the split before believing it.
> - Several features helped more than a cleverer model on one (13.2 against 5.0 points here).
>
> ### Numbers worth remembering
> - Diabetes data: 442 patients, 331 train and 111 test rows; baseline miss 58.3; tree of depth 2 54.5.
> - Gain over 30 splits: mean 12.5, from 3.8 to 18.8 points.
> - Validation miss is lowest at depth 3 (53.1) and rises to 56.2 at depth 8.
> - Breast cancer: always "benign" 0.629; depth-3 tree 0.916.
>
> ### Traps
> - A great score on the fitted rows: the unlimited tree misses by 32.4 there and 66.4 on new rows.
> - A setting chosen on the test rows makes the final score optimistic.
> - A model score with no baseline beside it.
> - One split: the gain moved between 3.8 and 18.8.
>
> ### Before you ship
> - [ ] The baseline and the model are scored on the same hidden rows with the same score.
> - [ ] Nothing the model or baseline learns used the test rows.
> - [ ] The comparison was repeated on several splits and the spread reported.
> - [ ] The gain is in the unit of the label and matters for the decision.

## Further Reading and Sources

- [scikit-learn: `DummyRegressor`](https://scikit-learn.org/stable/modules/generated/sklearn.dummy.DummyRegressor.html): "a simple baseline to compare with other (real) regressors", with its `mean` and `median` strategies (sections 3 and 9).
- [scikit-learn: `DummyClassifier`](https://scikit-learn.org/stable/modules/generated/sklearn.dummy.DummyClassifier.html): the `most_frequent` strategy used in section 7.
- [scikit-learn: Cross-validation](https://scikit-learn.org/stable/modules/cross_validation.html): why part of the data is held out as a test set, and how a validation set is used before the final evaluation on the test set (sections 2 and 5).
- [scikit-learn toy datasets](https://scikit-learn.org/stable/datasets/toy_dataset.html): the diabetes data (442 patients, ten baseline variables, progression one year after baseline, from Efron, Hastie, Johnstone and Tibshirani, "Least Angle Regression", 2004, as the page cites it) and the breast-cancer data.
- [scikit-learn: Decision trees](https://scikit-learn.org/stable/modules/tree.html): `max_depth`, and the advice to start with a shallow tree and then increase the depth (section 5).

## Next

Continue to **[Problem Framing: Supervised, Unsupervised, Ranking and RL](../01-problem-framing-supervised-unsupervised-rl/README.md)**, which asks the question before this lesson's first step: what exactly are we predicting, and is a model even the right tool? The lessons on [splits and leakage](../02-train-validation-test-splits-and-data-leakage/README.md), [metrics](../05-evaluation-metrics-regression-and-classification/README.md) and [the bias-variance tradeoff](../04-bias-variance-tradeoff-underfitting-overfitting/README.md) take sections 2, 4 and 5 of this one much further.

[← Previous Module](../00-what-is-machine-learning/README.md) | [Track Overview](../README.md) | [Next Module →](../01-problem-framing-supervised-unsupervised-rl/README.md)
