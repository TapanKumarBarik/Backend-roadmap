# K-Nearest Neighbours for Classification and Regression

## What You Will Learn

- Predict for a new row by hand from its k nearest rows, and say what changes when the distances are computed on scaled columns instead of raw ones.
- Write k-nearest neighbours from scratch with the standard library, check it against scikit-learn, and choose k with cross-validation instead of with the training score.
- Measure three limits of the method: raw columns on different scales, the curse of dimensionality, and the cost of searching at prediction time.

## Before You Start

- [Ordinary Least Squares and the Normal Equation](../00-ordinary-least-squares-and-normal-equation/README.md) for what a prediction from a fitted model looks like. This lesson fits nothing at all.
- [Logistic Regression and Odds Ratios](../04-logistic-regression-and-odds-ratios/README.md) for a model that learns a boundary from weights, to compare with one that stores the rows.
- You need to read short Python programs: lists, `for` loops, functions and `sorted`.
- Cross-validation is used from section 3 on: split the rows into folds, train on some, score on the one left out. Nothing from later lessons is needed. [Support vector machines](../07-support-vector-machines-and-max-margin/README.md) come next and also use distances.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---|---|
| Core | In 60 Seconds, Why This Matters, and sections 1 to 3 | about 13 minutes | Classify a new point from its neighbours by hand, compute a distance, say why scaling can flip the answer, and read a curve of accuracy against k |
| Hands-on | 4 to 10, and Practice | about 19 minutes, plus running the programs | Write the method from scratch, compare with scikit-learn, weight the votes, do regression, and measure the curse of dimensionality and the cost of a query |
| Advanced | 11 and 12, and the advanced practice | optional, about 4 minutes | Count how many distances a k-d tree really computes and see why the work grows with the dimension |

Reading time counts the prose at 210 words a minute (the figure the site uses), with code and its output left out; running the programs and doing the practice takes longer.

## In 60 Seconds

K-nearest neighbours (KNN) learns nothing in advance. It stores the training rows, and to predict for a new row it finds the k stored rows closest to it and lets them vote (classification) or averages their targets (regression). Everything depends on what "closest" means, which is a distance computed from the columns, and on k.

| Choice | What it does | What the measurements below show |
|---|---|---|
| The distance | decides who the neighbours are | raw columns on different scales let the largest-numbered column decide; standardising took wine from 0.706 to 0.962 accuracy |
| k | small k follows the data closely, large k smooths | accuracy on the training rows is 1.000 at k = 1, but cross-validated accuracy peaked at k = 5 (0.967) |
| The number of columns | distances lose contrast as columns are added | 1,000 noise columns cut accuracy from 0.967 to 0.837, where logistic regression stayed at 0.925 |
| The number of rows | every query must search the stored rows | a search tree was 4.8 times faster in 3 dimensions and 43 times slower in 40 |

You reach for KNN as a baseline you can understand and write in ten lines, on a small table of columns that are all on a meaningful scale. The number to check first is the accuracy with and without scaling.

> [!TIP]
> **The Golden Rule of Nearest Neighbours:** The model is the distance. Decide which columns count and how much (scale them, drop the useless ones), choose k by cross-validation on rows the neighbours did not come from, and remember that every prediction is a search through the stored data.

---

## Why This Matters (Core)

A backend engineer is likely to meet "find the most similar rows" in many places: the closest past tickets to a new ticket, the nearest stored items to a query vector, a quick baseline before anything trained is built. KNN is the simplest model of that kind, and it is simple enough that every failure can be traced to a distance. It also fails in ways that teach you about all models: it silently lets the largest-numbered column decide, it looks perfect on its own training rows, and it gets slow and then meaningless as columns are added.

> **Where the data come from.** Sections 1 and 4 use a small table and a generated plane constructed for this lesson, labelled as such. The real data are four sets bundled with scikit-learn: wine (178 wines, 13 columns), breast cancer (569 patients, 30 columns), digits (1,797 images of 64 pixels) and diabetes (442 patients, 10 columns). The curse of dimensionality uses random points and random noise columns with a fixed seed. Every number below comes from a program run for this lesson.

## 1. Eight Customers and a New One (Core)

A constructed table: age in years, monthly spend in dollars, and whether the customer bought the plan. A new customer, aged 40 with a monthly spend of 500, has just arrived. Will they buy?

| Customer | Age | Spend | Bought |
|:--|--:|--:|:-:|
| 1 | 21 | 230 | no |
| 2 | 47 | 240 | yes |
| 3 | 51 | 340 | yes |
| 4 | 31 | 470 | no |
| 5 | 40 | 570 | yes |
| 6 | 50 | 710 | yes |
| 7 | 23 | 320 | no |
| 8 | 24 | 630 | no |

The recipe is three steps. Measure the distance from the new customer to every customer in the table. Sort. Take the k nearest and let them vote. Start with the distance, which for two numbers is the straight-line length you know from school:

$$d = \sqrt{(\text{age gap})^2 + (\text{spend gap})^2}.$$

**Your turn.** Compute the distance from the new customer (40, 500) to customer 4 (31, 470) and to customer 5 (40, 570), then say which of the two is nearer.

<details><summary>Answer</summary>

Customer 4: the age gap is 9 and the spend gap is 30, so $d = \sqrt{81 + 900} = \sqrt{981} = 31.3$. Customer 5: the age gap is 0 and the spend gap is 70, so $d = \sqrt{0 + 4900} = 70.0$. Customer 4 is nearer, although customer 5 is the same age. Notice where the 31.3 came from: 900 of the 981 under the square root is the spend gap.

</details>

The program does this for all eight customers, first with the numbers as they are, then after rescaling each column (section 2 explains how) and with the truth known: in this constructed table, customers aged 35 or more buy.

```python
"""K-nearest neighbours by hand on eight customers: who are the neighbours of a new customer, and does scaling change them? Standard library only, so it runs in the page.

The table is constructed for this lesson: age in years, monthly spend in dollars, and whether the customer bought the plan.
In this constructed world the truth is simple (customers aged 35 or more buy), so we know which answer is right for the new customer, aged 40.
"""
from math import dist
from statistics import mean, pstdev

customers = [(21, 230, "no"), (47, 240, "yes"), (51, 340, "yes"), (31, 470, "no"),
             (40, 570, "yes"), (50, 710, "yes"), (23, 320, "no"), (24, 630, "no")]
new = (40, 500)


def neighbours(points, query):
    """The labels of all points, nearest first, with the distance to each."""
    return sorted((dist(p[:2], query), p[2]) for p in points)


def vote(ranked, k):
    labels = [label for _, label in ranked[:k]]
    return max(set(labels), key=labels.count), labels


print("raw numbers: distance from the new customer (age 40, spend 500) to each customer, nearest first")
ranked = neighbours(customers, new)
for d, label in ranked:
    print(f"  distance {d:7.1f}   bought: {label}")
for k in (1, 3, 5):
    answer, labels = vote(ranked, k)
    print(f"k = {k}: the {k} nearest say {labels} -> predict {answer}")

# Scaling: replace each number by (value - mean) / standard deviation, computed from the eight customers.
ages, spends = [c[0] for c in customers], [c[1] for c in customers]
mean_a, sd_a, mean_s, sd_s = mean(ages), pstdev(ages), mean(spends), pstdev(spends)
print(f"\nage: mean {mean_a:.2f}, standard deviation {sd_a:.2f}; spend: mean {mean_s:.2f}, standard deviation {sd_s:.2f}")


def scale(age, spend):
    return ((age - mean_a) / sd_a, (spend - mean_s) / sd_s)


scaled = [scale(a, s) + (label,) for a, s, label in customers]
ranked = neighbours(scaled, scale(*new))
print("\nscaled numbers: the same ranking")
for d, label in ranked:
    print(f"  distance {d:7.3f}   bought: {label}")
for k in (1, 3, 5):
    answer, labels = vote(ranked, k)
    print(f"k = {k}: the {k} nearest say {labels} -> predict {answer}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
raw numbers: distance from the new customer (age 40, spend 500) to each customer, nearest first
  distance    31.3   bought: no
  distance    70.0   bought: yes
  distance   131.0   bought: no
  distance   160.4   bought: yes
  distance   180.8   bought: no
  distance   210.2   bought: yes
  distance   260.1   bought: yes
  distance   270.7   bought: no
k = 1: the 1 nearest say ['no'] -> predict no
k = 3: the 3 nearest say ['no', 'yes', 'no'] -> predict no
k = 5: the 5 nearest say ['no', 'yes', 'no', 'yes', 'no'] -> predict no

age: mean 35.88, standard deviation 11.84; spend: mean 438.75, standard deviation 171.50

scaled numbers: the same ranking
  distance   0.408   bought: yes
  distance   0.780   bought: no
  distance   1.317   bought: yes
  distance   1.488   bought: yes
  distance   1.550   bought: no
  distance   1.627   bought: yes
  distance   1.779   bought: no
  distance   2.248   bought: no
k = 1: the 1 nearest say ['yes'] -> predict yes
k = 3: the 3 nearest say ['yes', 'no', 'yes'] -> predict yes
k = 5: the 5 nearest say ['yes', 'no', 'yes', 'yes', 'no'] -> predict yes
```

![Two scatter plots of the same eight customers by age and monthly spend. Lines join the new customer, a star at age 40 and spend 500, to its three nearest neighbours. In raw units the nearest are at distances 31.3, 70.0 and 131.0 and two of the three did not buy. In scaled units the nearest are at 0.41, 0.78 and 1.32 and two of the three bought. Scaling changes which customers are nearest and so changes the prediction from no to yes.](images/by-hand-neighbours.svg)

*The same customers and the same new customer. The star's three nearest neighbours change when the distance changes, and so does the vote.*

What to notice:

- **On the raw numbers every k from 1 to 5 says "no".** The nearest customers are 4, 5 and 8, with distances 31.3, 70.0 and 131.0, and two of those three did not buy.
- **After scaling every k from 1 to 5 says "yes".** The nearest are customer 5 (0.408), customer 4 (0.780) and customer 3 (1.317), and the answer, "yes", is the right one because the new customer is 40.
- **Nothing was trained.** The table is the model. Changing the distance changed the prediction with no fitting step at all.

**Try it.** *Predict:* change the new customer to age 30 (`new = (30, 500)`) and run it again. Will scaling still change the answer? *Run:* press Run, with the program's first printed line still saying "age 40" (that is only a label). *Explain:* what does your result say about when scaling matters?

<details><summary>Answer</summary>

No: both the raw and the scaled versions say "no" for k = 1, 3 and 5, and "no" is right for a customer aged 30. Scaling matters when the raw distance is dominated by a column that does not carry the signal, as spend did here for the customer aged 40. When the nearest rows are the same either way, the answer does not move.

</details>

## 2. Distance, the Vote, and Why Scaling Decides the Answer (Core)

**The problem.** Say how far apart two rows are, using all their columns, so that "nearest" means "most similar".

**The numbers.** Customer 4 and the new customer, from section 1: ages 31 and 40, spends 470 and 500.

**The formula.** For two rows $a$ and $b$ with $d$ columns each, the Euclidean distance is

$$d(a, b) = \sqrt{\sum_{j=1}^{d} (a_j - b_j)^2}.$$

| Symbol | Meaning |
|:---:|:---|
| $a, b$ | two rows; $a_j$ is the value of column $j$ in row $a$ |
| $d$ | the number of columns (here 2) |
| $\sum_{j=1}^{d}$ | add the term for each column in turn |
| $(a_j - b_j)^2$ | the squared gap in column $j$: large gaps count much more than small ones |

**The substitution.** $d = \sqrt{(31-40)^2 + (470-500)^2} = \sqrt{81 + 900} = 31.3$, which is the number printed above.

**What the numbers mean.** Each column contributes its squared gap, in its own units. A year of age and a dollar of spend are added as if they were the same thing. Spend spans about 480 dollars among these customers and age about 30 years, so spend contributes most of every distance. The fix is to put the columns on a common scale before measuring. **Standardising** replaces each value $x$ by $z = (x - \text{mean})/\text{sd}$, computed from the training rows: after that each column has mean 0 and standard deviation 1. For spend the mean is 438.75 and the standard deviation 171.50, so the spend gap of 70 to customer 5 becomes $70/171.50 = 0.408$, and with an age gap of 0 that is the distance printed above.

Other distances exist and the choice is a modelling decision. Manhattan distance adds the absolute gaps instead of the squares ($|9| + |30| = 39$ for the pair above), Chebyshev distance takes the largest gap, and cosine distance compares directions rather than sizes. Section 6 measures all four.

**Does scaling matter on real data?** Wine has 13 columns, from `proline` with a standard deviation of 314.0 to `nonflavanoid_phenols` with 0.124, a ratio of 2,530. The program scores the same 5-nearest-neighbours model on raw and on standardised columns for three data sets, with 5-fold cross-validation repeated 10 times. The scaler sits inside a pipeline, so it is fitted on the training rows of each fold only.

**Try it.** *Predict:* will standardising help most for wine, breast cancer or digits (images whose 64 columns are all pixel brightnesses from 0 to 16), and could it hurt? *Run:* run the program. *Explain:* what explains the ordering?

```python
"""Does scaling matter for k-nearest neighbours? Cross-validated accuracy of the same model on raw and on standardised columns, three real data sets."""
import sys
import numpy as np
import pandas as pd
import sklearn
from sklearn.datasets import load_breast_cancer, load_digits, load_wine
from sklearn.model_selection import RepeatedStratifiedKFold, cross_val_score
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("python", sys.version.split()[0], " numpy", np.__version__, " pandas", pd.__version__, " scikit-learn", sklearn.__version__)
wine = load_wine()
print("wine: the largest and the smallest column spread (standard deviation):")
spread = pd.Series(wine.data.std(axis=0), index=wine.feature_names).sort_values()
print(f"  {spread.index[-1]} {spread.iloc[-1]:.1f}, {spread.index[-2]} {spread.iloc[-2]:.1f}, ..., {spread.index[1]} {spread.iloc[1]:.3f}, {spread.index[0]} {spread.iloc[0]:.3f}")
print(f"  ratio of the largest to the smallest: {spread.iloc[-1] / spread.iloc[0]:,.0f}")

cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=10, random_state=0)
print("\n5-fold cross-validation repeated 10 times, k = 5; accuracy (mean and standard deviation over the 50 folds)")
print("data set          columns   raw columns         standardised columns   gain")
for name, data in (("wine", load_wine()), ("breast cancer", load_breast_cancer()), ("digits", load_digits())):
    X, y = data.data, data.target
    raw = cross_val_score(KNeighborsClassifier(5), X, y, cv=cv)
    scaled = cross_val_score(make_pipeline(StandardScaler(), KNeighborsClassifier(5)), X, y, cv=cv)
    print(f"{name:16s} {X.shape[1]:7d}   {raw.mean():.3f} +/- {raw.std():.3f}     {scaled.mean():.3f} +/- {scaled.std():.3f}        {scaled.mean() - raw.mean():+.3f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, pandas 3.1.2, scikit-learn 1.10.0):**

```text
python 3.13.14  numpy 2.6.0  pandas 3.1.2  scikit-learn 1.10.0
wine: the largest and the smallest column spread (standard deviation):
  proline 314.0, magnesium 14.2, ..., hue 0.228, nonflavanoid_phenols 0.124
  ratio of the largest to the smallest: 2,530

5-fold cross-validation repeated 10 times, k = 5; accuracy (mean and standard deviation over the 50 folds)
data set          columns   raw columns         standardised columns   gain
wine                  13   0.706 +/- 0.061     0.962 +/- 0.026        +0.256
breast cancer         30   0.931 +/- 0.018     0.967 +/- 0.016        +0.036
digits                64   0.986 +/- 0.006     0.976 +/- 0.006        -0.010
```

![Grouped bars of cross-validated accuracy for three data sets. Wine rises from 0.706 on raw columns to 0.962 when standardised. Breast cancer rises from 0.931 to 0.967. Digits falls slightly from 0.986 to 0.976, because all its columns are pixels on the same scale already.](images/scaling-accuracy.svg)

*Standardising helped a lot where the columns' units differed wildly, and cost a little where they did not.*

What to notice:

- **Wine: 0.706 raw, 0.962 standardised.** A gain of 0.256, from a column (`proline`) that decided almost every distance.
- **Breast cancer: 0.931 to 0.967.** The columns differ in scale here too, but less sharply.
- **Digits went down, from 0.986 to 0.976.** Every column is a pixel on the same 0 to 16 scale, so the raw distance is already fair, and standardising gives every pixel the same weight, including ones that barely vary (a likely reason, not one I measured). The lesson is not "always scale". It is "look at the scales, and measure".

<details><summary>Answer to the prediction</summary>

Wine gained the most, breast cancer a little, and digits lost 0.010: scaling can hurt when the columns already share a meaningful scale. The gap on digits (0.010) is larger than the fold-to-fold standard deviation (0.006), though I did not test the difference formally; it is small enough that this is a reason to measure rather than a reason to avoid scaling.

</details>

## 3. Choosing k (Core)

k is the only knob of the method itself. With k = 1 the prediction is the label of the single nearest row, so the model follows every wiggle and every mislabelled point. With a large k the vote averages over a wide neighbourhood, which smooths the noise and also blurs the real boundary. The scikit-learn guide says the same in one line: the best k is highly data-dependent, a larger k suppresses noise but makes the boundaries less distinct.

The trap is to choose k by the accuracy on the training rows. A training row is its own nearest neighbour at distance 0, so at k = 1 it always gets its own label back (unless two identical rows have different labels). The program below scores the breast-cancer data (standardised) for every odd k from 1 to 51 two ways, on the training rows and on held-out rows (5-fold cross-validation repeated 10 times), and then asks how well the whole "tune k, then predict" procedure does when the tuning is itself held out (nested cross-validation).

```python
"""Choosing k with cross-validation: the breast-cancer data (569 patients) with standardised columns."""
import sys
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import GridSearchCV, RepeatedStratifiedKFold, StratifiedKFold, cross_val_score, cross_validate
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("python", sys.version.split()[0], " numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_breast_cancer(return_X_y=True)
cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=10, random_state=0)
ks = list(range(1, 52, 2))
means, sds, train_means = [], [], []
for k in ks:
    result = cross_validate(make_pipeline(StandardScaler(), KNeighborsClassifier(k)), X, y, cv=cv, return_train_score=True)
    means.append(result["test_score"].mean())
    sds.append(result["test_score"].std())
    train_means.append(result["train_score"].mean())
means, sds, train_means = map(np.array, (means, sds, train_means))

print("\n   k   training accuracy   cross-validated accuracy (mean, std over 50 folds)")
for k, tr, m, s in zip(ks, train_means, means, sds):
    if k in (1, 3, 5, 7, 9, 11, 15, 21, 31, 41, 51):
        print(f"{k:4d} {tr:15.3f} {m:15.3f} ({s:.3f})")

best = int(np.argmax(means))
print(f"\nbest k by cross-validated accuracy: {ks[best]} ({means[best]:.3f})")
standard_error = sds[best] / np.sqrt(50)
within = [k for k, m in zip(ks, means) if m >= means[best] - standard_error]
print(f"one-standard-error rule: the largest k within {standard_error:.4f} of the best is {max(within)} ({means[ks.index(max(within))]:.3f}); the smallest such k is {min(within)}")
print(f"k values above 0.96: {[k for k, m in zip(ks, means) if m > 0.96]}")

# Honest estimate of "tune k, then score": nested cross-validation, the inner loop picks k and the outer loop scores the pick on rows it never saw.
inner = StratifiedKFold(5, shuffle=True, random_state=1)
outer = StratifiedKFold(5, shuffle=True, random_state=2)
search = GridSearchCV(make_pipeline(StandardScaler(), KNeighborsClassifier()), {"kneighborsclassifier__n_neighbors": ks}, cv=inner)
nested = cross_val_score(search, X, y, cv=outer)
print(f"\nnested cross-validation (the inner loop chooses k from {ks[0]} to {ks[-1]}): accuracy {nested.mean():.3f} +/- {nested.std():.3f}")
print(f"the best score in the table above, {means[best]:.3f}, was chosen as the maximum of {len(ks)} scores, so it is the optimistic one")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
python 3.13.14  numpy 2.6.0  scikit-learn 1.10.0

   k   training accuracy   cross-validated accuracy (mean, std over 50 folds)
   1           1.000           0.952 (0.019)
   3           0.982           0.965 (0.016)
   5           0.977           0.967 (0.016)
   7           0.972           0.966 (0.016)
   9           0.973           0.966 (0.016)
  11           0.972           0.966 (0.016)
  15           0.966           0.960 (0.017)
  21           0.959           0.955 (0.018)
  31           0.954           0.953 (0.019)
  41           0.953           0.953 (0.019)
  51           0.951           0.949 (0.021)

best k by cross-validated accuracy: 5 (0.967)
one-standard-error rule: the largest k within 0.0023 of the best is 13 (0.964); the smallest such k is 3
k values above 0.96: [3, 5, 7, 9, 11, 13, 15]

nested cross-validation (the inner loop chooses k from 1 to 51): accuracy 0.968 +/- 0.019
the best score in the table above, 0.967, was chosen as the maximum of 26 scores, so it is the optimistic one
```

![Two curves against k from 1 to 51 on the breast cancer data. Training accuracy is 1.000 at k = 1, because each point is its own nearest neighbour, and falls as k grows. Cross-validated accuracy is 0.952 at k = 1, peaks at 0.967 for k = 5 and drifts down to about 0.95 at k = 51.](images/choose-k.svg)

*The training curve starts at 1.000 and falls to meet the held-out curve; the held-out curve peaks early and is flat across a wide range.*

What to notice:

- **Training accuracy picks k = 1 and is wrong about it.** It reads 1.000 at k = 1, while the held-out accuracy at k = 1 is 0.952, lower than at every k from 3 to 21 (0.955 at k = 21).
- **The best k by cross-validation is 5 (0.967), but the top is flat.** Every odd k from 3 to 15 scores above 0.96, and the standard deviation across the 50 folds is about 0.016, much larger than the gaps between them. The one-standard-error rule (take the largest k within one standard error of the best) picks 13, a smoother model that scores 0.964.
- **0.967 is slightly optimistic.** It is the maximum of 26 scores, so some of it is luck. Nested cross-validation, where the inner loop chooses k and the outer loop scores the choice on rows it never saw, gives 0.968 with a standard deviation of 0.019 over the outer folds. Here the two agree; the nested number is the one to report.
- **Past about k = 30 accuracy settles near 0.95,** the level of a model that has begun to average over a large share of all 569 rows.

## 4. KNN from Scratch (Hands-on)

The method is short enough to write with the standard library. The program below generates two overlapping clouds of points in the plane (constructed for this lesson, fixed seed: 100 points per class for training, 150 per class for testing), and implements `nearest` (sort all training points by distance and keep k), a plain vote, a vote weighted by 1 / distance, and regression as the mean of the k targets. It also fits a noisy sine curve with k = 1, 5 and 20.

**Try it.** *Predict:* for the classification table, which k will have the highest accuracy on the 300 test points, and what will the training accuracy be at k = 1? *Run:* press Run (it took about half a second on my machine). *Explain:* why do the training and test accuracies differ so much at k = 1 and so little at k = 31?

```python
"""K-nearest neighbours from scratch with the standard library only, so it runs in the page.

The data are generated here (constructed for this lesson, fixed seed): two overlapping clouds of points in the plane, 100 per class for training
and 150 per class for testing. Classification by majority vote (plain or weighted by 1 / distance) and regression by the mean of the neighbours.
"""
import random
from math import dist, sin

rng = random.Random(0)


def cloud(n, centre):
    return [(rng.gauss(centre[0], 1.0), rng.gauss(centre[1], 1.0)) for _ in range(n)]


train_x = cloud(100, (0, 0)) + cloud(100, (1.5, 1.5))
train_y = [0] * 100 + [1] * 100
test_x = cloud(150, (0, 0)) + cloud(150, (1.5, 1.5))
test_y = [0] * 150 + [1] * 150


def nearest(train_x, x, k):
    """Indices and distances of the k training points nearest to x (a full sort: the simplest way, cost n log n per query)."""
    return sorted((dist(p, x), i) for i, p in enumerate(train_x))[:k]


def classify(train_x, train_y, x, k, weighted=False):
    scores = {}
    for d, i in nearest(train_x, x, k):
        scores[train_y[i]] = scores.get(train_y[i], 0.0) + (1.0 / (d + 1e-12) if weighted else 1.0)
    return max(scores, key=scores.get)


def regress(train_x, train_y, x, k):
    return sum(train_y[i] for _, i in nearest(train_x, x, k)) / k


print("classification: accuracy on 300 test points (training accuracy in brackets)")
print("   k    plain vote   weighted vote")
for k in (1, 3, 5, 15, 31):
    row = []
    for weighted in (False, True):
        hits = sum(classify(train_x, train_y, x, k, weighted) == y for x, y in zip(test_x, test_y))
        row.append(hits / len(test_y))
    # A training point is its own nearest neighbour (distance 0), so with k = 1 its training accuracy is 1.
    train_hits = sum(classify(train_x, train_y, x, k) == y for x, y in zip(train_x, train_y)) / len(train_y)
    print(f"{k:4d}    {row[0]:.3f} ({train_hits:.3f})    {row[1]:.3f}")

# Regression on a curve: y = sin(x) plus noise, 60 training points.
xs = [(rng.uniform(0, 6),) for _ in range(60)]
ys = [sin(x[0]) + rng.gauss(0, 0.3) for x in xs]
grid = [(0.5 * i,) for i in range(1, 12)]
print("\nregression on y = sin(x) + noise: prediction at some x for k = 1, 5, 20 (the truth is in the last column)")
print("   x     k=1     k=5    k=20    sin(x)")
for (x,) in grid:
    print(f"{x:4.1f} {regress(xs, ys, (x,), 1):7.3f} {regress(xs, ys, (x,), 5):7.3f} {regress(xs, ys, (x,), 20):7.3f} {sin(x):9.3f}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
classification: accuracy on 300 test points (training accuracy in brackets)
   k    plain vote   weighted vote
   1    0.823 (1.000)    0.823
   3    0.870 (0.880)    0.853
   5    0.873 (0.890)    0.853
  15    0.867 (0.885)    0.870
  31    0.860 (0.875)    0.860

regression on y = sin(x) + noise: prediction at some x for k = 1, 5, 20 (the truth is in the last column)
   x     k=1     k=5    k=20    sin(x)
 0.5   0.502   0.442   0.718     0.479
 1.0   1.472   1.006   0.718     0.841
 1.5   0.961   0.843   0.718     0.997
 2.0   0.834   0.998   0.671     0.909
 2.5   1.286   0.483   0.375     0.598
 3.0  -0.093   0.127   0.051     0.141
 3.5  -0.041  -0.185  -0.241    -0.351
 4.0  -0.988  -0.665  -0.661    -0.757
 4.5  -1.064  -1.045  -0.826    -0.978
 5.0  -0.886  -0.865  -0.797    -0.959
 5.5  -0.787  -0.625  -0.742    -0.706
```

What to notice:

- **Training accuracy is 1.000 at k = 1, and test accuracy is 0.823.** Each training point finds itself. At k = 31 the two are 0.875 and 0.860, close together, because a large neighbourhood cannot memorise single points.
- **The best test accuracy is 0.873, at k = 5, and k = 3 and k = 15 are within 0.006 of it.** With 300 test points one point is 0.003, so these three are not distinguishable.
- **Regression follows the curve at k = 5 and flattens it at k = 20.** At x = 1.0 the truth is 0.841; k = 1 says 1.472 (one noisy point), k = 5 says 1.006, and k = 20 says 0.718, because the 20 nearest of 60 points reach well past the peak of the sine. At the trough near x = 4.5 (truth -0.978) k = 20 says -0.826, again flatter than the curve.
- **The weighted vote did not beat the plain vote** except at k = 15 (0.870 against 0.867); section 6 measures it on real data.
- **The cost is plain in the code:** `nearest` computes a distance to every training point for every query, then sorts them. Section 9 measures what that costs.

**Try it again.** *Predict:* if you ask for k = 199 of the 200 training points, will the accuracy be near 0.5 (nearly a vote of everyone) or near the best value? *Run:* change the list of k values in the `for` loop to `(199,)`. *Explain:* what decides the vote?

<details><summary>Answer</summary>

Run with k = 199, the plain vote scores 0.807 and the weighted vote 0.853. It is not near 0.5, because with 100 points of each class a vote of 199 is 100 against 99, and which class has 100 is decided by the one point left out, the farthest one, which is usually from the other class. The vote ends up deciding by "which class is far away", which still carries information but is a poor way to use it.

</details>

## 5. Checking Against scikit-learn (Hands-on)

A from-scratch function is only believable when something independent agrees with it. The program below writes a NumPy brute-force version (all distances in one array expression) and compares its predictions with `KNeighborsClassifier` on the breast-cancer data across 20 random splits. The columns are standardised from the training rows only, so no information leaks from the test rows into the scaling. It also prints the five neighbours of one test row.

```python
"""Our own k-nearest-neighbours rule in NumPy against scikit-learn's KNeighborsClassifier, on the breast-cancer data (569 patients, 30 measurements)."""
import sys
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.preprocessing import StandardScaler

print("python", sys.version.split()[0], " numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_breast_cancer(return_X_y=True)


def my_knn(train_X, train_y, queries, k):
    """Distance from every query to every training row, take the k smallest, majority vote (k odd, two classes)."""
    d = np.sqrt(((queries[:, None, :] - train_X[None, :, :]) ** 2).sum(axis=2))
    nearest = np.argsort(d, axis=1)[:, :k]
    return (train_y[nearest].mean(axis=1) > 0.5).astype(int)


print("20 random splits (426 training rows, 143 test rows each, columns standardised from the training rows only)")
print("  k   our mean accuracy   scikit-learn mean accuracy   predictions that differ (of 2,860)")
for k in (1, 3, 5, 11, 21):
    ours_acc, theirs_acc, differ = [], [], 0
    for seed in range(20):
        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=seed)
        scaler = StandardScaler().fit(X_train)
        A, B = scaler.transform(X_train), scaler.transform(X_test)
        ours = my_knn(A, y_train, B, k)
        theirs = KNeighborsClassifier(n_neighbors=k).fit(A, y_train).predict(B)
        ours_acc.append(np.mean(ours == y_test))
        theirs_acc.append(np.mean(theirs == y_test))
        differ += int((ours != theirs).sum())
    print(f"{k:3d} {np.mean(ours_acc):19.3f} {np.mean(theirs_acc):28.3f} {differ:36d}")

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
scaler = StandardScaler().fit(X_train)
A, B = scaler.transform(X_train), scaler.transform(X_test)
model = KNeighborsClassifier(n_neighbors=5).fit(A, y_train)
distances, indices = model.kneighbors(B[:1])
print(f"\nthe 5 nearest training rows of the first test row (split 0): rows {indices[0].tolist()} at distances {np.round(distances[0], 2).tolist()}")
print(f"their labels {y_train[indices[0]].tolist()}; predict_proba says {model.predict_proba(B[:1])[0].tolist()}; the true label is {y_test[0]}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
python 3.13.14  numpy 2.6.0  scikit-learn 1.10.0
20 random splits (426 training rows, 143 test rows each, columns standardised from the training rows only)
  k   our mean accuracy   scikit-learn mean accuracy   predictions that differ (of 2,860)
  1               0.956                        0.956                                    0
  3               0.967                        0.967                                    0
  5               0.968                        0.968                                    0
 11               0.963                        0.963                                    0
 21               0.956                        0.956                                    0

the 5 nearest training rows of the first test row (split 0): rows [416, 26, 20, 412, 57] at distances [1.51, 1.59, 1.6, 1.74, 1.77]
their labels [1, 1, 1, 1, 1]; predict_proba says [0.0, 1.0]; the true label is 1
```

What to notice:

- **The two agree on every prediction.** Of 2,860 predictions (20 splits of 143 test rows) not one differs, for each of k = 1, 3, 5, 11 and 21.
- **The model really is a lookup.** For the first test row the five nearest training rows are 416, 26, 20, 412 and 57, at distances 1.51 to 1.77, all labelled 1; `predict_proba` is the share of neighbours in each class, here `[0.0, 1.0]`.
- **The defaults are worth knowing.** `KNeighborsClassifier()` uses k = 5, Euclidean distance (the Minkowski distance with p = 2) and uniform weights, and it does not scale: scaling is your job, which is what a pipeline is for.
- **With an even k a vote between two classes can tie,** which is one reason to use an odd k for two classes. How scikit-learn breaks a tie was not checked here.

## 6. Weighted Votes and Other Distances (Hands-on)

Two common refinements. A **weighted vote** gives each neighbour a weight of 1 / distance, so closer neighbours count more (`weights="distance"` in scikit-learn). The **distance** itself can be Manhattan, Chebyshev or cosine instead of Euclidean. Both are cheap to try, so try them, but on a fixed budget of honesty: compare on the same folds, and look at the spread, not just the mean.

```python
"""Weighted votes: do neighbours that are closer deserve more say? Cross-validated accuracy, uniform against 1 / distance weights, on standardised columns."""
import sys
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer, load_wine
from sklearn.model_selection import RepeatedStratifiedKFold, cross_val_score
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("python", sys.version.split()[0], " numpy", np.__version__, " scikit-learn", sklearn.__version__)
cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=10, random_state=0)
print("accuracy, 5-fold x 10 repeats, standardised columns: uniform weights / distance weights (difference, and its spread over the 50 folds)")
for name, data in (("wine", load_wine()), ("breast cancer", load_breast_cancer())):
    X, y = data.data, data.target
    print(f"\n{name}")
    print("    k    uniform   distance   difference (std)")
    for k in (1, 3, 5, 11, 25, 51):
        a = cross_val_score(make_pipeline(StandardScaler(), KNeighborsClassifier(k, weights="uniform")), X, y, cv=cv)
        b = cross_val_score(make_pipeline(StandardScaler(), KNeighborsClassifier(k, weights="distance")), X, y, cv=cv)
        print(f"{k:5d} {a.mean():10.3f} {b.mean():10.3f} {b.mean() - a.mean():+10.3f} ({(b - a).std():.3f})")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
python 3.13.14  numpy 2.6.0  scikit-learn 1.10.0
accuracy, 5-fold x 10 repeats, standardised columns: uniform weights / distance weights (difference, and its spread over the 50 folds)

wine
    k    uniform   distance   difference (std)
    1      0.954      0.954     +0.000 (0.000)
    3      0.960      0.960     +0.000 (0.000)
    5      0.962      0.965     +0.002 (0.008)
   11      0.968      0.968     +0.000 (0.010)
   25      0.975      0.975     +0.001 (0.004)
   51      0.956      0.965     +0.009 (0.015)

breast cancer
    k    uniform   distance   difference (std)
    1      0.952      0.952     +0.000 (0.000)
    3      0.965      0.965     +0.000 (0.000)
    5      0.967      0.967     +0.000 (0.000)
   11      0.966      0.966     +0.001 (0.002)
   25      0.953      0.956     +0.002 (0.004)
   51      0.949      0.950     +0.001 (0.005)
```

```python
"""Which distance? Cross-validated accuracy of 5-nearest neighbours with four metrics on standardised wine and breast-cancer columns and on the raw pixels of the digits."""
import sys
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer, load_digits, load_wine
from sklearn.model_selection import RepeatedStratifiedKFold, cross_val_score
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("python", sys.version.split()[0], " numpy", np.__version__, " scikit-learn", sklearn.__version__)
cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=10, random_state=0)
metrics = ("euclidean", "manhattan", "chebyshev", "cosine")
print("5-fold cross-validation x 10 repeats, k = 5; mean accuracy (standard deviation over the 50 folds)")
print(f"{'data set':28s}" + "".join(f"{m:>18s}" for m in metrics))
for name, data, scale in (("wine (standardised)", load_wine(), True), ("breast cancer (standardised)", load_breast_cancer(), True), ("digits (raw pixels)", load_digits(), False)):
    X, y = data.data, data.target
    row = []
    for metric in metrics:
        knn = KNeighborsClassifier(5, metric=metric, algorithm="brute")
        model = make_pipeline(StandardScaler(), knn) if scale else knn
        scores = cross_val_score(model, X, y, cv=cv)
        row.append(f"{scores.mean():.3f} ({scores.std():.3f})")
    print(f"{name:28s}" + "".join(f"{r:>18s}" for r in row))
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
python 3.13.14  numpy 2.6.0  scikit-learn 1.10.0
5-fold cross-validation x 10 repeats, k = 5; mean accuracy (standard deviation over the 50 folds)
data set                             euclidean         manhattan         chebyshev            cosine
wine (standardised)              0.962 (0.026)     0.964 (0.027)     0.925 (0.036)     0.958 (0.027)
breast cancer (standardised)     0.967 (0.016)     0.967 (0.016)     0.942 (0.021)     0.960 (0.018)
digits (raw pixels)              0.986 (0.006)     0.982 (0.006)     0.974 (0.007)     0.985 (0.005)
```

What to notice:

- **Weighting hardly mattered.** The largest gain in either data set is +0.009 (wine at k = 51), with a spread across folds of 0.015 around it; for breast cancer the gain never exceeds +0.002. At k = 1 weighting cannot change a vote, and at k = 3 the differences were 0.000 in both data sets.
- **Weighting is most likely to matter when k is large.** At k = 51 the far neighbours are many and the weights give the near ones a say. That is a hypothesis these rows are consistent with, not something this experiment isolates.
- **Euclidean and Manhattan are tied.** 0.962 and 0.964 on wine, 0.967 and 0.967 on breast cancer, with standard deviations of 0.026 and 0.016, so the 0.002 difference on wine is noise.
- **Chebyshev was worst on all three** (0.925, 0.942, 0.974): it looks only at the single largest gap and ignores the other columns.
- **Cosine is competitive** (0.958, 0.960, 0.985) and on the digits it is the nearest to Euclidean's 0.986. It compares direction, so it forgets how large a row is: right for word counts, risky when size carries the signal.
- **The digits columns here are raw pixels,** because section 2 showed that standardising them costs accuracy.

## 7. KNN for Regression (Hands-on)

For a numeric target the prediction is the mean of the k neighbours' targets (`KNeighborsRegressor`). The scratch program in section 4 did it with a sine curve. Two measurements on other data say what to expect.

```python
"""K-nearest neighbours for a number: diabetes progression (442 patients) against linear regression, and what happens outside the data. Python 3.13, scikit-learn 1.10."""
import sys
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import KFold, cross_val_score
from sklearn.neighbors import KNeighborsRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("python", sys.version.split()[0], " numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_diabetes(return_X_y=True)
cv = KFold(5, shuffle=True, random_state=0)
print("diabetes (442 patients, 10 columns): cross-validated R^2, 5 folds")
print(f"  a model that always answers the training mean scores about 0; linear regression {cross_val_score(LinearRegression(), X, y, cv=cv).mean():.3f}")
for k in (1, 5, 10, 20, 40, 80):
    r2 = cross_val_score(make_pipeline(StandardScaler(), KNeighborsRegressor(k)), X, y, cv=cv).mean()
    print(f"  k = {k:3d}: {r2:.3f}")

# Outside the data: a constructed line y = 2 x + noise, fitted on x between 0 and 10, asked about x = 12 and 20.
rng = np.random.default_rng(0)
x_train = rng.uniform(0, 10, 200).reshape(-1, 1)
y_train = 2 * x_train[:, 0] + rng.normal(0, 1, 200)
knn = KNeighborsRegressor(10).fit(x_train, y_train)
line = LinearRegression().fit(x_train, y_train)
print("\nconstructed data y = 2x + noise, trained on x between 0 and 10; the truth at x is 2x")
print("     x    truth   linear regression   KNN (k = 10)")
for x in (5.0, 9.0, 12.0, 20.0):
    print(f"{x:6.1f} {2 * x:8.1f} {line.predict([[x]])[0]:19.2f} {knn.predict([[x]])[0]:14.2f}")
print(f"the largest KNN prediction possible is the largest training target: {y_train.max():.2f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
python 3.13.14  numpy 2.6.0  scikit-learn 1.10.0
diabetes (442 patients, 10 columns): cross-validated R^2, 5 folds
  a model that always answers the training mean scores about 0; linear regression 0.489
  k =   1: -0.125
  k =   5: 0.382
  k =  10: 0.444
  k =  20: 0.454
  k =  40: 0.428
  k =  80: 0.403

constructed data y = 2x + noise, trained on x between 0 and 10; the truth at x is 2x
     x    truth   linear regression   KNN (k = 10)
   5.0     10.0                9.92          10.29
   9.0     18.0               17.82          17.55
  12.0     24.0               23.74          19.02
  20.0     40.0               39.54          19.02
the largest KNN prediction possible is the largest training target: 21.85
```

What to notice:

- **On the diabetes data KNN reaches a cross-validated R squared of 0.454 at k = 20, below linear regression's 0.489.** At k = 1 it is negative (-0.125): worse than always predicting the training mean. The columns are standardised.
- **The best k is in the middle,** the same shape as the classification curve: 0.382, 0.444, 0.454, 0.428, 0.403 for k = 5, 10, 20, 40, 80.
- **KNN cannot extrapolate.** The constructed data are $y = 2x$ plus noise, trained on $x$ between 0 and 10. Inside the range both models are close (x = 9: truth 18.0, linear 17.82, KNN 17.55). Outside it, at x = 12 and x = 20, the truth is 24 and 40, linear regression says 23.74 and 39.54, and KNN says 19.02 both times: it averages the ten rightmost training targets and cannot go higher than the largest training target, 21.85. A model that stores rows has nothing to say beyond them.

## 8. The Curse of Dimensionality, Measured (Hands-on)

KNN assumes that nearby rows are similar. In many dimensions two things happen. First, distances lose contrast: the nearest point and the farthest point end up almost equally far away. The first program draws 1,000 random points in the unit cube of $d$ dimensions and one more as the query, 200 times, and reports how the nearest distance compares with the average distance. Second, columns that carry no signal add distance to every pair of rows alike and drown the columns that do. The second program adds columns of pure noise to the breast-cancer data and scores 5-nearest neighbours, 25-nearest neighbours and logistic regression.

**Try it.** *Predict:* with 1,000 noise columns added to 30 real ones, will KNN with k = 5 lose a little accuracy or most of its edge? And logistic regression? *Run:* run both programs. *Explain:* why might the two models behave differently?

```python
"""Distance concentration: in high dimensions the nearest and the farthest of many random points are almost equally far away.

1,000 points drawn uniformly in the unit cube of d dimensions and one query point (200 repeats with different points). Constructed (random) data, fixed seed.
"""
import sys
import numpy as np

print("python", sys.version.split()[0], " numpy", np.__version__)
rng = np.random.default_rng(0)
print("   d    nearest   farthest   (farthest - nearest) / nearest   nearest as a share of the mean distance")
for d in (1, 2, 5, 10, 50, 100, 1000):
    nearest, farthest, mean_d = [], [], []
    for _ in range(200):
        points = rng.random((1000, d))
        query = rng.random(d)
        dist = np.sqrt(((points - query) ** 2).sum(axis=1))
        nearest.append(dist.min())
        farthest.append(dist.max())
        mean_d.append(dist.mean())
    n, f, m = np.mean(nearest), np.mean(farthest), np.mean(mean_d)
    print(f"{d:5d} {n:10.3f} {f:10.3f} {(f - n) / n:34.2f} {n / m:38.2f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
python 3.13.14  numpy 2.6.0
   d    nearest   farthest   (farthest - nearest) / nearest   nearest as a share of the mean distance
    1      0.001      0.761                            1473.28                                   0.00
    2      0.015      1.050                              70.46                                   0.03
    5      0.178      1.486                               7.34                                   0.20
   10      0.506      1.920                               2.79                                   0.40
   50      2.115      3.560                               0.68                                   0.74
  100      3.326      4.771                               0.43                                   0.82
 1000     12.180     13.616                               0.12                                   0.94
```

```python
"""What irrelevant columns do to k-nearest neighbours: breast-cancer data (569 patients, 30 measurements) plus extra columns of random noise (constructed, fixed seed)."""
import sys
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import RepeatedStratifiedKFold, cross_val_score
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("python", sys.version.split()[0], " numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_breast_cancer(return_X_y=True)
rng = np.random.default_rng(0)
cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=5, random_state=0)
print("5-fold x 5 repeats, standardised columns, accuracy; the noise columns are standard normal")
print("noise columns   total columns   KNN (k = 5)   KNN (k = 25)   logistic regression")
for extra in (0, 10, 30, 100, 300, 1000):
    Xn = np.hstack([X, rng.standard_normal((len(y), extra))]) if extra else X
    row = []
    for model in (KNeighborsClassifier(5), KNeighborsClassifier(25), LogisticRegression(max_iter=2000)):
        row.append(cross_val_score(make_pipeline(StandardScaler(), model), Xn, y, cv=cv).mean())
    print(f"{extra:13d} {Xn.shape[1]:15d} {row[0]:13.3f} {row[1]:14.3f} {row[2]:21.3f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
python 3.13.14  numpy 2.6.0  scikit-learn 1.10.0
5-fold x 5 repeats, standardised columns, accuracy; the noise columns are standard normal
noise columns   total columns   KNN (k = 5)   KNN (k = 25)   logistic regression
            0              30         0.967          0.954                 0.977
           10              40         0.956          0.948                 0.969
           30              60         0.947          0.933                 0.957
          100             130         0.907          0.918                 0.943
          300             330         0.897          0.879                 0.931
         1000            1030         0.837          0.836                 0.925
```

![Left: for 1,000 random points, the nearest point is at 0.00 of the average distance in 1 dimension and 0.94 of it in 1,000 dimensions, so nearest and typical points become equally far. Right: adding noise columns to the breast cancer data lowers 5-nearest-neighbour accuracy from 0.967 to 0.837 with 1,000 noise columns, while logistic regression goes from 0.977 to 0.925.](images/curse-of-dimensionality.svg)

*Left: the nearest point stops being much nearer than the rest. Right: noise columns hurt KNN more than logistic regression.*

What to notice:

- **Contrast collapses.** The gap between the farthest and the nearest point, divided by the nearest distance, is 1,473 in 1 dimension, 70 in 2, 7.3 in 5, 2.8 in 10, 0.68 in 50 and 0.12 in 1,000. In 1,000 dimensions the farthest point is only 12% farther than the nearest. The nearest point goes from 0.00 of the average distance to 0.94 of it.
- **Noise hurts KNN more than logistic regression.** With 1,000 noise columns KNN (k = 5) falls from 0.967 to 0.837 (a loss of 0.130), logistic regression from 0.977 to 0.925 (a loss of 0.052). Even with 10 noise columns KNN loses 0.011 and logistic regression 0.008.
- **A larger k did not rescue it.** k = 25 was worse than k = 5 at 0, 10, 30 and 300 noise columns, better at 100 (0.918 against 0.907) and level at 1,000 (0.836 against 0.837).
- **This does not say KNN is bad in high dimensions.** The 30 real columns here are informative and correlated, and real high-dimensional data often sit near a lower-dimensional shape. What is measured is narrower: irrelevant columns hurt KNN, so select columns or reduce dimensions first, and do not take a model's win on 30 clean columns as a promise for 1,000 raw ones.

## 9. Cost at Prediction Time (Hands-on)

Training is free and prediction is not. The brute-force search of section 4 measures the distance from the query to every stored row: the scikit-learn guide gives its cost as $O[DN]$ per query for $N$ rows and $D$ columns. Two search trees (a k-d tree and a ball tree) try to avoid most of those distances. The guide says that the k-d tree is efficient for small $D$ (less than 20 or so) and that for larger $D$ the cost approaches $O[DN]$ with the tree's overhead on top; `algorithm="auto"` picks brute force for $D > 15$ among other conditions.

The program times 1,000 queries (k = 5) against 30,000 random stored points in 3, 10 and 40 dimensions with all three methods, checks that the trees return exactly the neighbours brute force does, and then doubles the number of stored rows in 40 dimensions. The timings depend on the machine, the library version and the data; read the ratios, not the seconds.

```python
"""The cost of a query: brute-force search against k-d tree and ball tree in scikit-learn, in 3 and in 40 dimensions, with timings (machine-dependent: read the ratios).

30,000 training points drawn from a standard normal distribution (constructed, fixed seed), 1,000 queries, k = 5.
"""
import sys
import time
import numpy as np
import sklearn
from sklearn.neighbors import NearestNeighbors

print("python", sys.version.split()[0], " numpy", np.__version__, " scikit-learn", sklearn.__version__)
rng = np.random.default_rng(0)
n, queries, k = 30_000, 1_000, 5
print(f"{n:,} training points, {queries:,} queries, k = {k}")
print("\n dims   method      build (s)   1,000 queries (s)   same neighbours as brute force?")
for d in (3, 10, 40):
    X = rng.standard_normal((n, d))
    Q = rng.standard_normal((queries, d))
    reference = None
    timings = {}
    for method in ("brute", "kd_tree", "ball_tree"):
        start = time.perf_counter()
        index = NearestNeighbors(n_neighbors=k, algorithm=method).fit(X)
        build = time.perf_counter() - start
        best = []
        for _ in range(3):
            start = time.perf_counter()
            dist, idx = index.kneighbors(Q)
            best.append(time.perf_counter() - start)
        timings[method] = min(best)
        if reference is None:
            reference = dist
        print(f"{d:5d}   {method:9s} {build:10.3f} {timings[method]:19.3f}   {np.allclose(dist, reference)}")
    print(f"       time of brute force divided by time of kd_tree: {timings['brute'] / timings['kd_tree']:.3g}; of ball_tree: {timings['brute'] / timings['ball_tree']:.3g}  (above 1 means the tree is faster)")

# How the brute-force cost grows with the number of training points (40 dimensions, 1,000 queries).
print("\nbrute force, 40 dimensions: time for 1,000 queries as the training set grows")
previous = None
for n_rows in (10_000, 20_000, 40_000, 80_000):
    X = rng.standard_normal((n_rows, 40))
    index = NearestNeighbors(n_neighbors=k, algorithm="brute").fit(X)
    best = min(
        (lambda s: (index.kneighbors(Q), time.perf_counter() - s)[1])(time.perf_counter()) for _ in range(3))
    print(f"{n_rows:8,d} rows {best:8.3f} s" + (f"   {best / previous:.2f} times the previous row" if previous else ""))
    previous = best
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0; timings are from one run on a laptop and will differ on yours):**

```text
python 3.13.14  numpy 2.6.0  scikit-learn 1.10.0
30,000 training points, 1,000 queries, k = 5

 dims   method      build (s)   1,000 queries (s)   same neighbours as brute force?
    3   brute          0.005               0.012   True
    3   kd_tree        0.009               0.003   True
    3   ball_tree      0.010               0.027   True
       time of brute force divided by time of kd_tree: 4.81; of ball_tree: 0.464  (above 1 means the tree is faster)
   10   brute          0.001               0.015   True
   10   kd_tree        0.015               0.068   True
   10   ball_tree      0.018               0.252   True
       time of brute force divided by time of kd_tree: 0.216; of ball_tree: 0.0584  (above 1 means the tree is faster)
   40   brute          0.002               0.020   True
   40   kd_tree        0.040               0.882   True
   40   ball_tree      0.035               0.863   True
       time of brute force divided by time of kd_tree: 0.023; of ball_tree: 0.0235  (above 1 means the tree is faster)

brute force, 40 dimensions: time for 1,000 queries as the training set grows
  10,000 rows    0.010 s
  20,000 rows    0.015 s   1.46 times the previous row
  40,000 rows    0.023 s   1.55 times the previous row
  80,000 rows    0.041 s   1.75 times the previous row
```

What to notice:

- **The trees return the same neighbours as brute force** in every case (`True`): they are faster or slower, never different.
- **In 3 dimensions the k-d tree was 4.8 times faster than brute force,** 0.003 s against 0.012 s. The ball tree was slower than brute force (0.464 times its speed) there.
- **In 10 dimensions brute force was faster than both trees** (the k-d tree ran at 0.22 times its speed, the ball tree at 0.058 times), and in 40 dimensions it was about 43 times faster than either (0.023 and 0.0235). The tree walk visits most of the points and pays for the walk.
- **Doubling the stored rows in 40 dimensions** multiplied the brute-force time by 1.46, 1.55 and 1.75. It grows with the number of rows, but by less than the factor of 2 the $O[DN]$ formula would give at these sizes. I did not investigate why, so the formula is the guide's and the ratios are mine.
- **Nothing here was measured on millions of rows,** or on approximate-search libraries, which trade a small loss in accuracy for speed. Those are the usual next step for very large stores, and whether they are needed for your data is a measurement to make on your data.

## 10. Common Mistakes and How to Fix Them (Hands-on)

**1. Not scaling.** Raw wine scored 0.706 and standardised 0.962 (section 2). Fix: standardise inside a pipeline, and compare with and without, because digits went the other way by 0.010.

**2. Scaling before splitting.** Fitting the scaler on all rows lets the test rows influence the training distances. Fix: `make_pipeline(StandardScaler(), KNeighborsClassifier())` and cross-validate the pipeline, as every program here does.

**3. Choosing k on the training score.** The training accuracy at k = 1 is 1.000 (section 3). Fix: cross-validate, and report a nested estimate when k has been tuned.

**4. Reading the peak of the k curve as a fact.** The top was flat (every odd k from 3 to 15 above 0.96, differences far below the 0.016 spread). Fix: prefer the simplest or smoothest k within one standard error of the best, and do not report 0.967 as the expected accuracy of a tuned model.

**5. Sorting by the wrong thing.** A function that sorts `(label, distance)` pairs picks neighbours by label, not by distance (Practice, exercise 6). Fix: put the distance first in the pair, or use `key=`.

**6. Adding columns "to give it more information".** 30 noise columns cost 0.020 of accuracy, 1,000 cost 0.130 (section 8). Fix: drop columns that do not help, or reduce dimensions, and re-measure.

**7. Expecting regression outside the data.** KNN predicted 19.02 at x = 12 and at x = 20 where the truth was 24 and 40 (section 7). Fix: use a model that extrapolates, or restrict queries to the range of the training data.

**8. Ignoring prediction cost.** Every query searches the stored rows. A model that scores well offline can be too slow to serve. Fix: measure the query time at your size and dimension, and know which search method scikit-learn will use.

## Practice (Hands-on, then Advanced)

Nine exercises, then interview questions. The advanced practice at the end needs sections 11 and 12. Try each exercise before you open its answer.

**Conceptual**

<details><summary><strong>1. KNN has no training step. Where does the model live, and what does "fitting" `KNeighborsClassifier` do?</strong></summary>

The model is the stored table of training rows and labels, together with the choice of k and of the distance. `fit` stores the rows (and may build a search tree such as a k-d tree to answer queries faster; in section 9 that took 0.009 s for 30,000 points in 3 dimensions). All the work is done at prediction time, when each query is compared with the stored rows.

</details>

<details><summary><strong>2. Why does the training accuracy at k = 1 equal 1.000 almost always, and why is that no evidence the model is good?</strong></summary>

A training row is its own nearest neighbour at distance 0, so it is given its own label back. The only exception is two identical rows with different labels. The score therefore says nothing about rows the model has not seen: on the breast-cancer data the cross-validated accuracy at k = 1 was 0.952, while at k = 5 it was 0.967.

</details>

<details><summary><strong>3. True or false: standardising the columns improves k-nearest neighbours.</strong></summary>

False as a rule. It improved wine from 0.706 to 0.962 and breast cancer from 0.931 to 0.967, and it lowered digits from 0.986 to 0.976, whose pixel columns were already on one scale. Whether scaling helps depends on whether the raw units reflect the importance of the columns, so measure it.

</details>

**Numerical**

<details><summary><strong>4. Find the Euclidean and the Manhattan distance between the customers (40, 500) and (31, 470).</strong></summary>

Euclidean: $\sqrt{9^2 + 30^2} = \sqrt{981} = 31.3$. Manhattan: $9 + 30 = 39$. The program in the solution of exercise 6 prints both.

</details>

<details><summary><strong>5. The three nearest neighbours of a point are at distances 1, 2 and 4 with labels A, B and B. What does the plain vote say, and what does a vote weighted by 1 / distance say?</strong></summary>

The plain vote counts A once and B twice, so B. The weighted vote gives A a weight of $1/1 = 1.0$ and B a total of $1/2 + 1/4 = 0.75$, so A. A close neighbour can outvote two distant ones; this is the whole idea of weighting.

</details>

**Implementation and debugging**

**6.** The function below should return the label that wins among the 3 nearest points to the query x = 9, which are 8, 11 and 6 (labels "b", "b", "a"), so the answer is "b". It returns "a". Find the bug and fix it.

```python
"""Exercise 6: a nearest-neighbour function that does not return the nearest neighbours. Standard library only.

Six constructed points on a line with labels. For the query x = 9 the three nearest points are 8, 11 and 6 (distances 1, 2 and 3), labelled "b", "b" and "a",
so the 3-nearest-neighbour vote should be "b".
"""
from math import dist

points = [(1, "a"), (2, "a"), (6, "a"), (8, "b"), (11, "b"), (20, "b")]


def predict(points, query, k):
    ranked = sorted((label, dist((x,), (query,))) for x, label in points)
    top = [label for label, _ in ranked[:k]]
    return max(set(top), key=top.count), [round(d, 1) for _, d in ranked[:k]]


answer, distances = predict(points, 9, 3)
print(f"query 9, k = 3: predicted {answer!r}, distances of the chosen points {distances}")
```

```text
query 9, k = 3: predicted 'a', distances of the chosen points [3.0, 7.0, 8.0]
```

<details><summary>Solution</summary>

The list is sorted as `(label, distance)` pairs, so Python orders it by label first and by distance only to break ties. The three "nearest" points are the three labelled "a" (distances 3, 7 and 8), not the three nearest. The fix is to sort `(distance, label)` pairs, as in the program below, which also holds the answers to exercises 4, 5 and 7.

```python
"""Answers to the numerical and implementation exercises. Standard library only, so it runs in the page."""
from math import dist

# Exercise 4: distance between two customers (age, monthly spend).
a, b = (40, 500), (31, 470)
print(f"exercise 4: Euclidean distance between {a} and {b} = sqrt({a[0] - b[0]}^2 + {a[1] - b[1]}^2) = {dist(a, b):.1f}; Manhattan distance = {abs(a[0] - b[0]) + abs(a[1] - b[1])}")

# Exercise 5: a weighted vote. Three neighbours at distances 1, 2 and 4 with labels A, B, B.
neighbours = [(1, "A"), (2, "B"), (4, "B")]
plain, weighted = {}, {}
for d, label in neighbours:
    plain[label] = plain.get(label, 0) + 1
    weighted[label] = weighted.get(label, 0) + 1 / d
print(f"exercise 5: plain vote {plain}, weighted vote {weighted} -> plain says {max(plain, key=plain.get)}, weighted says {max(weighted, key=weighted.get)}")

# Exercise 6: the fixed function. The bug was sorting pairs (label, distance), which sorts by label first. Sort by distance.
points = [(1, "a"), (2, "a"), (6, "a"), (8, "b"), (11, "b"), (20, "b")]


def predict(points, query, k):
    ranked = sorted((abs(x - query), label) for x, label in points)         # distance first
    top = [label for _, label in ranked[:k]]
    return max(set(top), key=top.count), [d for d, _ in ranked[:k]]


answer, distances = predict(points, 9, 3)
print(f"exercise 6: query 9, k = 3: predicted {answer!r}, distances of the chosen points {distances}")


# Exercise 7: k-nearest-neighbour regression, the mean of the k nearest targets.
def knn_regress(train, query, k):
    nearest = sorted((abs(x - query), y) for x, y in train)[:k]
    return sum(y for _, y in nearest) / k


train = [(1, 2.0), (2, 3.5), (3, 4.0), (4, 6.5), (5, 8.0), (6, 8.5)]
print("exercise 7: x = 2.5, k = 1, 2, 3:", [round(knn_regress(train, 2.5, k), 3) for k in (1, 2, 3)], "; x = 10 (outside the data), k = 3:", round(knn_regress(train, 10, 3), 3))
```

```text
exercise 4: Euclidean distance between (40, 500) and (31, 470) = sqrt(9^2 + 30^2) = 31.3; Manhattan distance = 39
exercise 5: plain vote {'A': 1, 'B': 2}, weighted vote {'A': 1.0, 'B': 0.75} -> plain says B, weighted says A
exercise 6: query 9, k = 3: predicted 'b', distances of the chosen points [1, 2, 3]
exercise 7: x = 2.5, k = 1, 2, 3: [3.5, 3.75, 3.167] ; x = 10 (outside the data), k = 3: 7.667
```

</details>

**7.** Write `knn_regress(train, query, k)` for one-column data: the mean of the targets of the k nearest points. Test it on the six points of the solution program at x = 2.5 for k = 1, 2, 3, and at x = 10, outside the data, for k = 3. What does the last number tell you?

<details><summary>Solution</summary>

The function is in the program above. At x = 2.5 the answers are 3.5, 3.75 and 3.167 for k = 1, 2, 3 (at x = 2.5 the points at 2 and 3 are equally near, and the sort puts the smaller target first, so k = 1 gives 3.5; k = 3 has a tie for the third place, with the same rule). At x = 10 it returns 7.667, the mean of the three rightmost targets (6.5, 8.0 and 8.5): the model cannot say anything beyond the data.

</details>

**A decision**

<details><summary><strong>8. A constructed scenario, not a documented incident: a service wants to show, for every new support ticket, the most similar past tickets. Each ticket is described by a long list of numbers produced from its text, and the archive is large and growing. A teammate proposes k-nearest neighbours. What do you check before agreeing?</strong></summary>

First, whether the numbers share a scale and are all meant to count (section 2). Second, how the quality of "most similar" is judged: cross-validate on held-out tickets with a metric that matches the use, and compare cosine with Euclidean distance (section 6). Third, the cost: every lookup searches the whole archive, a long list of numbers puts the search beyond the range where a k-d tree helped (3 dimensions yes, 10 and 40 no, section 9), and the cost grows with the archive. Measure the query time at the real size and dimension before deciding between brute force, a reduction of the dimension and an approximate search library, which this lesson did not measure. Fourth, keep a simple baseline (logistic regression did better than KNN when noise columns were added, section 8) in case the neighbours are not what you need.

</details>

**An independent exercise**

**9.** On the wine data (178 wines, 13 columns), build a pipeline of a standard scaler and a nearest-neighbours classifier, and search over k, the weighting and the distance (Euclidean, Manhattan, cosine) with a grid search. Estimate its accuracy honestly with nested cross-validation, and compare it with logistic regression on the same outer folds. What do you conclude?

<details><summary>Solution</summary>

```python
"""Independent exercise: tune k, the weighting and the metric for the wine data (178 wines, 13 columns), and report an honest score with nested cross-validation."""
import sys
import numpy as np
import sklearn
from sklearn.datasets import load_wine
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_val_score
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("python", sys.version.split()[0], " numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_wine(return_X_y=True)
pipeline = make_pipeline(StandardScaler(), KNeighborsClassifier())
grid = {"kneighborsclassifier__n_neighbors": [1, 3, 5, 7, 9, 11, 15, 21, 31],
        "kneighborsclassifier__weights": ["uniform", "distance"],
        "kneighborsclassifier__metric": ["euclidean", "manhattan", "cosine"]}
outer = StratifiedKFold(5, shuffle=True, random_state=2)
choices, scores = [], []
for fold, (train, test) in enumerate(outer.split(X, y)):
    search = GridSearchCV(pipeline, grid, cv=StratifiedKFold(5, shuffle=True, random_state=1)).fit(X[train], y[train])
    choices.append(search.best_params_)
    scores.append(search.score(X[test], y[test]))
    p = search.best_params_
    print(f"outer fold {fold}: the inner search chose k = {p['kneighborsclassifier__n_neighbors']}, {p['kneighborsclassifier__weights']}, {p['kneighborsclassifier__metric']}; "
          f"inner score {search.best_score_:.3f}, score on the held-out fold {scores[-1]:.3f}")
print(f"\nnested cross-validation accuracy: {np.mean(scores):.3f} +/- {np.std(scores):.3f}")
baseline = cross_val_score(make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)), X, y, cv=outer)
print(f"logistic regression on the same outer folds: {baseline.mean():.3f} +/- {baseline.std():.3f}")
```

```text
python 3.13.14  numpy 2.6.0  scikit-learn 1.10.0
outer fold 0: the inner search chose k = 5, uniform, manhattan; inner score 0.979, score on the held-out fold 0.972
outer fold 1: the inner search chose k = 7, uniform, manhattan; inner score 0.979, score on the held-out fold 1.000
outer fold 2: the inner search chose k = 7, uniform, manhattan; inner score 0.986, score on the held-out fold 0.944
outer fold 3: the inner search chose k = 7, uniform, manhattan; inner score 0.986, score on the held-out fold 1.000
outer fold 4: the inner search chose k = 1, uniform, manhattan; inner score 0.979, score on the held-out fold 0.971

nested cross-validation accuracy: 0.978 +/- 0.021
logistic regression on the same outer folds: 0.977 +/- 0.011
```

The nested accuracy is 0.978 with a standard deviation of 0.021 over the five outer folds; logistic regression on the same folds gets 0.977 (0.011). The difference of 0.001 is far smaller than the spread, so the data do not separate the two. The inner search chose Manhattan distance with uniform weights in all five folds and k of 1, 5 or 7, which shows how little a single "best" k can be trusted: three different values won on five folds with scores of 0.979 or 0.986 inside. With 178 rows each outer fold has 35 or 36 wines, so one wine is almost 3 points of accuracy.

</details>

### Interview questions

**Beginner**

> [!interview]
> How does k-nearest neighbours make a prediction?

<details><summary>What a strong answer covers</summary>

- It stores the training rows. For a new row it computes the distance to every stored row, takes the k nearest, and returns their majority class (classification) or the mean of their targets (regression).
- There is no training step: the cost is paid at prediction time. Mention that k and the distance are the choices that matter.

</details>

> [!interview]
> Why must you scale the columns before using KNN?

<details><summary>What a strong answer covers</summary>

- The distance adds squared gaps in each column's own units, so a column with large numbers dominates. On wine the largest column spread was 2,530 times the smallest, and 5-nearest neighbours scored 0.706 raw and 0.962 standardised.
- Fit the scaler on the training rows only (inside a pipeline), and measure rather than assume: on digits, whose columns share a scale, standardising lowered accuracy by 0.010.

</details>

> [!interview]
> What is the effect of k?

<details><summary>What a strong answer covers</summary>

- A small k follows the data closely and is noisy: at k = 1 training accuracy is 1.000 and held-out accuracy was 0.952 on breast cancer. A large k smooths and blurs the boundary: 0.949 at k = 51.
- Choose k by cross-validation, expect a flat top (every odd k from 3 to 15 above 0.96), and prefer the smoother choice within one standard error.

</details>

**Intermediate**

> [!interview]
> What is the curse of dimensionality, and how does it affect KNN?

<details><summary>What a strong answer covers</summary>

- In many dimensions the nearest and farthest points become almost equally far: for 1,000 random points the nearest was 0.00 of the average distance in 1 dimension and 0.94 of it in 1,000. "Nearest" carries less information.
- Irrelevant columns do damage too: 1,000 noise columns cut 5-nearest-neighbour accuracy from 0.967 to 0.837 where logistic regression went from 0.977 to 0.925. The remedies are to drop columns, reduce dimensions and re-measure. Be careful not to say that real data always behave like random points.

</details>

> [!interview]
> A KNN model scores well offline but the service is too slow. What do you look at?

<details><summary>What a strong answer covers</summary>

- Prediction cost: each query searches the stored rows, brute force costs about $O[DN]$ per query, and a k-d tree helps only in low dimensions: 4.8 times faster in 3 dimensions, 4.6 times slower in 10 and 43 times slower in 40 in the lesson's measurement (30,000 points).
- Options to test: fewer columns, fewer stored rows, a different `algorithm`, or an approximate nearest-neighbour search; say which of those you have measured and which you have not.

</details>

> [!interview]
> Can KNN extrapolate? When would you avoid it for regression?

<details><summary>What a strong answer covers</summary>

- No. The prediction is an average of stored targets, so it can never exceed the largest training target: 19.02 at x = 12 and at x = 20 in the lesson's $y = 2x$ example, where the truth was 24 and 40 and linear regression gave 23.74 and 39.54.
- Avoid it when queries can fall outside the training range or the relationship is trend-like; on the diabetes data it also scored below linear regression (0.454 against 0.489 cross-validated R squared).

</details>

### Advanced practice

<details><summary><strong>Drill 1. (Advanced) A cube in d dimensions holds uniform points. What side length must a small cube have to contain 1% of the points, and what does the answer say about "local" neighbourhoods?</strong></summary>

A cube of side $s$ in the unit cube holds a fraction $s^d$ of the points, so $s = 0.01^{1/d}$. That is 0.010 for $d = 1$, 0.100 for $d = 2$, 0.631 for $d = 10$, 0.912 for $d = 50$ and 0.955 for $d = 100$ (section 12 prints them). A neighbourhood that captures even 1% of the data spans most of the range of every column when $d$ is large, so it is no longer local.

</details>

<details><summary><strong>Drill 2. (Advanced) Why does a k-d tree prune well in 2 dimensions and not in 20?</strong></summary>

A k-d tree splits the points by one column at a time. For a query it can skip a branch when the distance to that branch's region, measured along the split, already exceeds the distance to the k-th best point found so far. In 2 dimensions the k-th nearest is close and most regions are far. In 20 dimensions the nearest and the farthest are almost equally far (section 8), so almost no region is farther than the current best and almost nothing can be skipped. Section 12 counts the distances: 17.2 of 2,000 points in 2 dimensions, 1,999.0 in 20.

</details>

<details><summary><strong>Drill 3. (Advanced) Why is $k = n$ (every training row as a neighbour) a bad model, and what does a classification model with $k = n$ always predict?</strong></summary>

Every query gets the same neighbours, the whole training set, so it always predicts the majority class of the training set, whatever the query: a constant model. (With a weighted vote the nearer rows still get larger weights, which is why the weighted vote at k = 199 in section 4 scored 0.853 while the plain vote scored 0.807.) The family of KNN models therefore runs from a model that memorises (k = 1) to one that predicts a constant (k = n), and cross-validation chooses a point between them.

</details>

## 11. How a k-d Tree Saves Work, and Counts It (Advanced)

A k-d tree stores the points in a binary tree, splitting at each level on one column. To find the nearest neighbour of a query it goes down to the leaf that contains the query, then backs up, and at every node asks whether the other side of the split could hold a point nearer than the best found so far. If the distance from the query to the splitting line is already greater than the best distance, the whole other branch is skipped. The program below is a small k-d tree for the nearest neighbour, written with the standard library, that counts how many distances it computes. It runs on 2,000 random points and 50 queries, checks that the answer equals brute force every time, and reports the average count per query.

**Try it.** *Predict:* how many of the 2,000 distances will it compute in 2 dimensions, and in 20? *Run:* press Run. *Explain:* why does the saving vanish?

```python
"""Why a tree stops helping in high dimensions: a k-d tree written with the standard library, counting how many training points it has to measure.

Standard library only, so it runs in the page. The points are random (constructed, fixed seed): 2,000 points in the unit cube, 50 queries, nearest neighbour only.
Counting distance computations instead of timing them makes the output the same on every machine.
"""
import random
from math import dist


def build(points, depth=0):
    """Split on one coordinate at a time (cycling through them) at the median; each node keeps its median point."""
    if not points:
        return None
    axis = depth % len(points[0])
    points = sorted(points, key=lambda p: p[axis])
    mid = len(points) // 2
    return (points[mid], axis, build(points[:mid], depth + 1), build(points[mid + 1:], depth + 1))


def nearest(node, q, best, counter):
    """Walk to the side of the split that holds q first; visit the other side only if it could hold something closer."""
    if node is None:
        return best
    point, axis, left, right = node
    counter[0] += 1
    d = dist(point, q)
    if best is None or d < best[0]:
        best = (d, point)
    near, far = (left, right) if q[axis] < point[axis] else (right, left)
    best = nearest(near, q, best, counter)
    if abs(q[axis] - point[axis]) < best[0]:         # the splitting plane is closer than the best so far: the far side may hold a closer point
        best = nearest(far, q, best, counter)
    return best


rng = random.Random(0)
n, queries = 2000, 50
print(f"{n} random points, {queries} queries; brute force measures all {n} points for each query")
print("  d   points measured per query (average)   share of all points   same answer as brute force?")
for d in (2, 3, 5, 10, 20):
    points = [tuple(rng.random() for _ in range(d)) for _ in range(n)]
    tree = build(points)
    total, agree = 0, True
    for _ in range(queries):
        q = tuple(rng.random() for _ in range(d))
        counter = [0]
        found = nearest(tree, q, None, counter)
        total += counter[0]
        agree = agree and abs(found[0] - min(dist(p, q) for p in points)) < 1e-12
    print(f"{d:3d} {total / queries:30.1f} {total / queries / n:21.1%}   {agree}")

# Why: the cube that holds a fraction p of uniform data has side p ** (1 / d), so a "small neighbourhood" is not small in many dimensions.
print("\nside of the cube that holds 1% of uniform points in the unit cube of d dimensions:")
for d in (1, 2, 10, 50, 100):
    print(f"  d = {d:3d}: side {0.01 ** (1 / d):.3f}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
2000 random points, 50 queries; brute force measures all 2000 points for each query
  d   points measured per query (average)   share of all points   same answer as brute force?
  2                           17.2                  0.9%   True
  3                           25.5                  1.3%   True
  5                           88.7                  4.4%   True
 10                         1399.8                 70.0%   True
 20                         1999.0                 99.9%   True

side of the cube that holds 1% of uniform points in the unit cube of d dimensions:
  d =   1: side 0.010
  d =   2: side 0.100
  d =  10: side 0.631
  d =  50: side 0.912
  d = 100: side 0.955
```

What to notice:

- **In 2 dimensions the tree measured 17.2 of 2,000 points per query (0.9%);** in 3 dimensions 25.5 (1.3%); in 5, 88.7 (4.4%).
- **In 10 dimensions it measured 1,399.8 (70.0%) and in 20 dimensions 1,999.0 (99.9%):** the tree saves nothing and still pays for the walk. This is the mechanism behind section 9's timings, counted rather than timed, and for one random data set and a nearest neighbour search (k = 1), not for every data set: real data of low intrinsic dimension can prune better than random points.
- **The answer is exactly the brute-force answer** in every row (`True`).

## 12. The Volume Argument (Advanced)

Section 8 measured the loss of contrast. A short calculation gives the reason. Suppose the data are uniform in the unit cube of $d$ dimensions and we want a neighbourhood, a small cube, that holds a fraction $p$ of the points. Its side must be $s$ with $s^d = p$, so $s = p^{1/d}$. For $p = 0.01$ the last lines of the program above print $s = 0.010$ in 1 dimension, 0.100 in 2, 0.631 in 10, 0.912 in 50 and 0.955 in 100. To capture 1% of the data in 10 dimensions the neighbourhood must span 63% of the range of every column. So a neighbourhood that is local in 2 dimensions has to be nearly global in 100. This is one way to see why many dimensions need exponentially more rows to keep the neighbours close. The argument assumes uniform data; real data usually live on a thinner set, which is why KNN still works in many high-dimensional problems, and why the measurement on your data is the arbiter.

## Cheat Sheet

> [!cheatsheet] K-nearest neighbours
> ### The moves
> - `make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=5))`: scaling inside the model, defaults k = 5, Euclidean, uniform weights
> - `KNeighborsRegressor(n_neighbors=k)`: the mean of the k nearest targets
> - `weights="distance"`: votes weighted by 1 / distance; `metric="manhattan"` or `"cosine"` for other distances
> - `GridSearchCV(pipeline, {"kneighborsclassifier__n_neighbors": [...]}, cv=5)` inside `cross_val_score`: nested cross-validation
> - `.kneighbors(X)`: the distances and the row numbers of the neighbours; `algorithm="brute"` or `"kd_tree"` to force a search
>
> ### Decide
> - Columns on different scales: standardise, and compare with the raw version (wine 0.706 to 0.962; digits 0.986 to 0.976).
> - Choose k by cross-validation on held-out rows, not by training accuracy; prefer the smoother k within one standard error.
> - Queries may leave the training range (regression): do not use KNN.
> - Many columns or many rows: expect a slower and less meaningful search; measure before serving.
>
> ### Numbers worth remembering
> - Eight customers: raw distance to customer 4 is $\sqrt{9^2 + 30^2} = 31.3$; after scaling the vote changes from "no" to "yes".
> - Breast cancer: k = 1 training 1.000, cross-validated 0.952; best k = 5 at 0.967; nested 0.968.
> - 1,000 noise columns: KNN 0.967 to 0.837, logistic regression 0.977 to 0.925.
> - 1,000 random points: nearest / average distance 0.00 in 1 dimension, 0.94 in 1,000.
> - 30,000 points, 1,000 queries: the k-d tree was 4.8 times faster than brute force in 3 dimensions and 43 times slower in 40.
> - KNN regression ceiling: the largest training target (21.85 in the example).
>
> ### Traps
> - Scaling fitted on all rows before the split.
> - Training accuracy used to pick k.
> - Sorting `(label, distance)` pairs.
> - Noise columns "for more information".
> - KNN regression asked outside the data.
>
> ### Before you ship
> - [ ] Compare raw and standardised columns on the same folds.
> - [ ] Choose k by cross-validation and report a nested score.
> - [ ] Check that irrelevant columns have been removed.
> - [ ] Time a query at the real number of rows and columns.
> - [ ] Compare with a simple linear baseline on the same folds.

## Further Reading and Sources

- [scikit-learn user guide: Nearest Neighbors](https://scikit-learn.org/stable/modules/neighbors.html): states that the best k is highly data-dependent (a larger k suppresses noise but makes the boundaries less distinct), that `weights="distance"` weights by the inverse of the distance, that brute force costs $O[DN]$ per query, and that the k-d tree is efficient for small $D$ (less than 20 or so) and approaches $O[DN]$ for larger $D$ (sections 3, 6, 9 and 11).
- [scikit-learn: `KNeighborsClassifier`](https://scikit-learn.org/stable/modules/generated/sklearn.neighbors.KNeighborsClassifier.html): the defaults of k = 5, uniform weights, the Minkowski metric with p = 2 and `algorithm="auto"` (sections 5 and 9).
- [scikit-learn: `KNeighborsRegressor`](https://scikit-learn.org/stable/modules/generated/sklearn.neighbors.KNeighborsRegressor.html): the regression version, the mean of the neighbours' targets (section 7).
- [scikit-learn: toy datasets](https://scikit-learn.org/stable/datasets/toy_dataset.html): the bundled wine, breast cancer, digits (1,797 instances of 64 attributes) and diabetes data used throughout.

## Next

Continue to **[Support Vector Machines and the Max-Margin Idea](../07-support-vector-machines-and-max-margin/README.md)**, which also classifies by geometry in the column space, but learns a boundary with the widest gap instead of storing every row.

[← Previous Module](../06-handling-class-imbalance-weights-smote-thresholds/README.md) | [Track Overview](../README.md) | [Next Module →](../07-support-vector-machines-and-max-margin/README.md)
