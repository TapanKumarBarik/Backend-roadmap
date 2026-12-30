# When to Use Which: Linear Models, KNN, Naive Bayes and SVM

## What You Will Learn

- Read a measured comparison of six models (accuracy, AUC, fit time, predict time) on four different shapes of data, and say which model won where and whether the margin is bigger than the noise.
- Predict, from the number of rows and columns, which model's cost grows fastest and which model's accuracy stops improving, and check the prediction with a sweep.
- Walk a decision tree to a first model for a new table, and name the measurement behind each branch.

## Before You Start

- [Logistic Regression and Odds Ratios](../04-logistic-regression-and-odds-ratios/README.md), [K-Nearest Neighbours](../06-k-nearest-neighbours-for-classification-and-regression/README.md), [Naive Bayes](../05-naive-bayes-gaussian-and-multinomial/README.md), [Support Vector Machines](../07-support-vector-machines-and-max-margin/README.md) and [the Kernel Trick and RBF SVMs](../08-the-kernel-trick-and-rbf-svms/README.md): this lesson compares the models those five lessons teach, and re-explains each in one sentence.
- [Train, Validation and Test Splits](../../01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md) for why every score here is computed on rows the model did not see.
- Only for section 11: [Probability Calibration](../../01-ml-foundations-and-evaluation/06-probability-calibration-and-error-analysis/README.md).
- This lesson is about classification. For a numeric target see [Residual Diagnostics](../02-residual-diagnostics-multicollinearity-and-prediction-intervals/README.md), and for counts [Generalized Linear Models](../05-generalized-linear-models-and-poisson-regression/README.md).
- You need to read short Python programs: lists, dictionaries, `for` loops and functions.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---|---|
| Core | In 60 Seconds, Why This Matters, and sections 1 to 3 | about 12 minutes | Say what each model stores and costs, read the comparison table, and use the decision table and tree |
| Hands-on | 4 to 10, and Practice | about 17 minutes, plus running the programs | Measure scaling needs, growth with rows and columns, robustness to wrong labels and the effect of tuning |
| Advanced | 11 and 12, and the advanced practice | optional, about 5 minutes | Compare the probabilities the models give, and explain the costs from the algorithms |

Reading time counts the prose at 210 words a minute, with code and its output left out; running the programs and the practice take longer.

## In 60 Seconds

The five lessons before this one each taught a model. This one asks which to try first on a new table, and answers it by running all of them on the same four data sets with the same split: a small table with many columns, a large table with few, a table with wrong labels, and a table whose classes are curved. Nothing is tuned, so the numbers are what you would see in your first hour. The pattern that came out is short.

| Your table | Try first | The measurement behind it |
|---|---|---|
| A roughly straight boundary, or you need readable weights or a fast, small model | Scaled logistic regression | 0.994 on the small, wide table; 9 weights; 0.5 ms to score 15,000 rows |
| A curved boundary, up to about 10,000 rows | RBF SVM | 0.940 against 0.866 for a linear model on the curved table; fit 11 ms |
| A curved boundary, tens of thousands of rows | k-nearest neighbours | 0.900 on 35,000 rows, fit 13 ms; the RBF SVM took 6.4 s to fit |
| Wrong labels or many useless columns | Gaussian naive Bayes | lost 0.004 of accuracy at 20% flipped labels, and 0.072 at 1,280 columns |

The number that tells you a comparison is trustworthy is the spread over the splits: a gap smaller than it is a tie, not a ranking.

> [!TIP]
> **The Golden Rule of Choosing a Model:** Start with the simplest model that could work, put every candidate behind the same split and the same pipeline, and read differences smaller than the spread as ties. Then let the costs you cannot change (rows, columns, prediction time, need to explain) decide among the ties.

---

## Why This Matters (Core)

You have a labelled table and an afternoon. The usual way to pick a model is habit: the one you used last time, or the one in the tutorial. That is cheap and often fine, and sometimes expensive: a model that needs minutes to fit where another needs milliseconds for the same accuracy, or a model that cannot bend where the classes are curved.

> **A constructed scenario, not a documented incident.** Everything below is measured on four data sets: two that ship with scikit-learn and two generated with fixed seeds (and labelled as such). The measurements are this lesson's own, run on one machine; the accuracy numbers will repeat on yours, the timings will not, and the ratios between them should.

This lesson does not give a rule that always works. It gives a method (the same test for everyone), a table of what the measurements showed, and the questions that matter: how curved the boundary is, how many rows and columns you have, how fast you must predict, whether you must explain the model or quote its probabilities.

## 1. Six Models, One Question Each (Core)

Each model answers "which class is this row?" in a different way, and what it has to keep after fitting decides its cost:

| Model | How it decides | What it keeps | Main setting |
|---|---|---|---|
| Logistic regression | A weighted sum of the columns, turned into a probability | One weight per column | `alpha` (1 / C), the penalty |
| k-nearest neighbours (KNN) | A vote of the k stored rows closest to the new one | The whole training table | k |
| Gaussian naive Bayes | A bell curve per class and column, multiplied together | A mean and a variance per class and column | `var_smoothing` |
| Multinomial naive Bayes | Word-count frequencies per class, multiplied together | A probability per class and column | `alpha` |
| Linear SVM | The widest straight boundary between the classes | One weight per column | C |
| RBF SVM | A weighted vote of similarity to the rows that sit near the boundary (the support vectors) | The support vectors and a weight for each | C and gamma |

**The problem.** How much arithmetic does it take to classify one new row? That is the cost a user feels at prediction time, and it differs by orders of magnitude.

**The numbers.** A table of $n$ rows and $d$ columns; for the RBF SVM, a share $s$ of the rows are support vectors (the lesson later measures 27% on its large table).

**The formula.** Multiply-adds to classify one row, counting a distance or a weighted sum as $d$ of them:

| Model | Multiply-adds for one row |
|---|---|
| Logistic regression, linear SVM | $d$ |
| Gaussian naive Bayes (two classes) | $2d$ |
| KNN (brute-force search) | $n \times d$, plus $n$ comparisons |
| RBF SVM | $s\,n \times (d + 1)$ |

**The substitution.** For $n = 1{,}000$ and $d = 20$: linear 20, naive Bayes 40, KNN 21,000 (20,000 for the distances and 1,000 comparisons), RBF SVM with $s = 0.27$: $270 \times 21 = 5{,}670$.

**What the numbers mean.** The linear models and naive Bayes cost the same however many rows you trained on. KNN and the RBF SVM cost more the more rows you have, because they keep rows. The program writes each predictor out and counts its own multiply-adds, rather than trusting the formula:

```python
"""Counting the work of one prediction: multiply-adds needed to classify ONE new row, for five kinds of model.

Standard library only, so it runs in the page. Each predictor below is written out and counts its own multiply-adds (one exp or one comparison is counted as one).
The training rows are random numbers: only their number n and the number of columns d matter here, not their values.
"""
import random

random.seed(0)


def knn_predict(train, labels, row, k=5):
    """Compare the new row with every stored row, then vote among the k nearest. Returns (answer, operations)."""
    ops, dists = 0, []
    for stored, label in zip(train, labels):
        dist = 0.0
        for a, b in zip(stored, row):
            dist += (a - b) * (a - b)
            ops += 1
        dists.append((dist, label))
    dists.sort()
    ops += len(dists)                                    # one comparison per row, counted once as a rough price of picking the k smallest
    return round(sum(label for _, label in dists[:k]) / k), ops


def linear_predict(weights, bias, row):
    """Logistic regression and the linear SVM: one weighted sum."""
    total, ops = bias, 0
    for w, x in zip(weights, row):
        total += w * x
        ops += 1
    return int(total > 0), ops


def naive_bayes_predict(means, variances, row):
    """Gaussian naive Bayes: for each class, one log density per column."""
    scores, ops = [], 0
    for class_means, class_vars in zip(means, variances):
        s = 0.0
        for m, v, x in zip(class_means, class_vars, row):
            s += -((x - m) ** 2) / (2 * v)
            ops += 1
        scores.append(s)
    return scores.index(max(scores)), ops


def kernel_predict(support, coefs, row, gamma=0.1):
    """RBF SVM: one kernel value (a distance and an exp) per support vector."""
    total, ops = 0.0, 0
    for s, c in zip(support, coefs):
        dist = 0.0
        for a, b in zip(s, row):
            dist += (a - b) * (a - b)
            ops += 1
        total += c * 2.718281828 ** (-gamma * dist)
        ops += 1
    return int(total > 0), ops


SV_SHARE = 0.27   # about the share of the training rows that were support vectors on the 'large' data set of section 6; an assumption here
print(f"{'n rows':>8s}{'d columns':>11s}{'logistic / linear SVM':>23s}{'Gaussian NB':>13s}{'k-nearest':>11s}{'RBF SVM':>10s}")
for n in (100, 1000, 10000):
    for d in (2, 20, 200):
        train = [[random.random() for _ in range(d)] for _ in range(n)]
        labels = [random.randrange(2) for _ in range(n)]
        row = [random.random() for _ in range(d)]
        _, ops_knn = knn_predict(train, labels, row)
        _, ops_lin = linear_predict([0.1] * d, 0.0, row)
        _, ops_nb = naive_bayes_predict([[0.5] * d, [0.6] * d], [[1.0] * d, [1.0] * d], row)
        n_sv = int(SV_SHARE * n)
        _, ops_svm = kernel_predict(train[:n_sv], [1.0] * n_sv, row)
        print(f"{n:8d}{d:11d}{ops_lin:23d}{ops_nb:13d}{ops_knn:11d}{ops_svm:10d}")
```

**Observed output (Python 3.13.14, standard library only; the Run button in the page prints the same text):**

```text
  n rows  d columns  logistic / linear SVM  Gaussian NB  k-nearest   RBF SVM
     100          2                      2            4        300        81
     100         20                     20           40       2100       567
     100        200                    200          400      20100      5427
    1000          2                      2            4       3000       810
    1000         20                     20           40      21000      5670
    1000        200                    200          400     201000     54270
   10000          2                      2            4      30000      8100
   10000         20                     20           40     210000     56700
   10000        200                    200          400    2010000    542700
```

What to notice:

- **The counts agree with the formula:** at $n = 1{,}000$, $d = 20$ the program counts 20, 40, 21,000 and 5,670.
- **The spread is enormous.** At $n = 10{,}000$ and $d = 200$ one linear prediction is 200 multiply-adds and one KNN prediction is 2,010,000: about 10,000 times more.
- **This is a count, not a time.** scikit-learn's KNN can search with a tree instead of brute force, which changes the cost; section 12 measures when. The question here was only how the work grows.

## 2. The Same Test for Everyone (Core)

Four data sets, chosen for their shapes, and six models with scikit-learn's default settings, each behind the same stratified 70/30 split of the rows. The columns are scaled (inside the pipeline, so the scaler is fitted on the training rows only) for the models that need it, and a model with no scaler is a model that does not need one (section 4 checks that).

| Name | The table | Why it is here |
|---|---|---|
| wide | digits 3 and 8 from scikit-learn: 357 images, 64 pixel columns | Few rows for the number of columns |
| large | generated: 50,000 rows, 8 columns, two clusters per class | Many rows, few columns, a boundary that bends |
| noisy | breast cancer (569 rows, 30 columns) with 20% of the *training* labels flipped at random | Wrong labels; the test labels stay correct |
| curved | generated: two interleaving half-moons, 3,000 rows, 2 columns | A boundary no straight line can follow |

The "generated" tables come from `make_classification` and `make_moons` with a fixed seed: they are constructed, not real data. Here is the one file that defines all of it; the programs after it begin with `from setup_models import ...`, so save it next to them.

```python
"""setup_models.py: the four data sets and the six models of the lesson, so that every program uses exactly the same ones.

Save this file next to the other programs of the lesson; they start with `from setup_models import ...`.
"""
import time

import numpy as np
from sklearn.datasets import load_breast_cancer, load_digits, make_classification, make_moons
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import GaussianNB, MultinomialNB
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import MinMaxScaler, StandardScaler
from sklearn.svm import SVC, LinearSVC

DATASETS = {
    "wide": "digits 3 vs 8 (357 images, 64 pixel columns)",
    "large": "generated: 50,000 rows, 8 columns, two clusters per class",
    "noisy": "breast cancer (569 rows, 30 columns), 20% of the TRAINING labels flipped",
    "curved": "generated: two interleaving half-moons, 3,000 rows, 2 columns",
}


def load(name):
    """Return X and y (0/1) for one of the four data sets."""
    if name == "wide":
        X, y = load_digits(return_X_y=True)
        keep = np.isin(y, [3, 8])
        return X[keep], (y[keep] == 8).astype(int)
    if name == "large":
        return make_classification(n_samples=50_000, n_features=8, n_informative=5, n_redundant=1, n_clusters_per_class=2,
                                   flip_y=0.02, class_sep=1.0, random_state=0)
    if name == "noisy":
        return load_breast_cancer(return_X_y=True)
    if name == "curved":
        return make_moons(n_samples=3000, noise=0.25, random_state=0)
    raise ValueError(name)


def split(name, seed, noise=None):
    """The same stratified 70/30 split for every model. For 'noisy', a share of the training labels is flipped (the test labels stay clean)."""
    X, y = load(name)
    Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.3, stratify=y, random_state=seed)
    share = 0.20 if (name == "noisy" and noise is None) else (noise or 0.0)
    if share:
        flip = np.random.default_rng(seed).random(len(ya)) < share
        ya = np.where(flip, 1 - ya, ya)
    return Xa, Xb, ya, yb


def models():
    """Six models, all with scikit-learn's default settings; the scaled ones get a StandardScaler inside the pipeline."""
    return {
        "logistic regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)),
        "k-nearest (k=5)": make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=5)),
        "Gaussian NB": GaussianNB(),
        "multinomial NB": make_pipeline(MinMaxScaler(), MultinomialNB()),
        "linear SVM": make_pipeline(StandardScaler(), LinearSVC(max_iter=20000)),
        "RBF SVM": make_pipeline(StandardScaler(), SVC(kernel="rbf")),
    }


def score_of(model, X):
    """A score for the AUC: the probability if the model has one, else the signed distance from the boundary."""
    last = model[-1] if hasattr(model, "steps") else model
    return model.predict_proba(X)[:, 1] if hasattr(last, "predict_proba") else model.decision_function(X)


def evaluate(model, Xa, ya, Xb, yb):
    """Fit, predict the test rows, and return accuracy, AUC, fit seconds and predict seconds."""
    t0 = time.perf_counter()
    model.fit(Xa, ya)
    t1 = time.perf_counter()
    predicted = model.predict(Xb)
    t2 = time.perf_counter()
    return accuracy_score(yb, predicted), roc_auc_score(yb, score_of(model, Xb)), t1 - t0, t2 - t1
```

The comparison runs five different splits of each data set and reports the mean accuracy with its spread over the splits, the mean AUC (area under the ROC curve: 1.0 ranks every positive above every negative, 0.5 is chance), and the median fit and predict times:

```python
"""The same six models on four data sets, the same stratified 70/30 split, five different splits each.

Settings are scikit-learn's defaults (nothing is tuned). Accuracy and AUC are on the 30% of rows the model did not see; times are medians over the 5 splits.
Timings depend on the machine and on what else it is doing: read the ratios between models, not the milliseconds.
"""
import numpy as np
import sklearn
from setup_models import DATASETS, evaluate, models, split

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
SEEDS = range(5)
for name, description in DATASETS.items():
    runs = {m: [] for m in models()}
    for seed in SEEDS:
        Xa, Xb, ya, yb = split(name, seed)
        for m, model in models().items():
            runs[m].append(evaluate(model, Xa, ya, Xb, yb))
    print(f"\n{name}: {description}; {len(ya)} rows to fit, {len(yb)} to test, test share of class 1: {yb.mean():.2f}")
    print(f"{'model':20s}{'accuracy':>16s}{'AUC':>8s}{'fit ms':>10s}{'predict ms':>12s}")
    for m, r in runs.items():
        r = np.array(r)
        print(f"{m:20s}{r[:, 0].mean():10.3f} +/-{r[:, 0].std():.3f}{r[:, 1].mean():8.3f}{np.median(r[:, 2]) * 1000:10.1f}{np.median(r[:, 3]) * 1000:12.1f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0; the times are a machine-dependent measure, read the ratios):**

```text
numpy 2.6.0  scikit-learn 1.10.0

wide: digits 3 vs 8 (357 images, 64 pixel columns); 249 rows to fit, 108 to test, test share of class 1: 0.49
model                       accuracy     AUC    fit ms  predict ms
logistic regression      0.994 +/-0.005   1.000       4.1         0.3
k-nearest (k=5)          0.985 +/-0.007   0.997       0.8         5.6
Gaussian NB              0.896 +/-0.046   0.962       0.6         0.2
multinomial NB           0.956 +/-0.007   0.997       1.1         0.2
linear SVM               0.994 +/-0.005   1.000       2.1         0.3
RBF SVM                  0.981 +/-0.019   0.999       1.9         1.0

large: generated: 50,000 rows, 8 columns, two clusters per class; 35000 rows to fit, 15000 to test, test share of class 1: 0.50
model                       accuracy     AUC    fit ms  predict ms
logistic regression      0.806 +/-0.002   0.883      14.3         0.5
k-nearest (k=5)          0.900 +/-0.001   0.948      13.0       183.6
Gaussian NB              0.815 +/-0.003   0.889       3.0         0.9
multinomial NB           0.791 +/-0.003   0.857       3.8         0.6
linear SVM               0.806 +/-0.002   0.883      17.8         0.8
RBF SVM                  0.908 +/-0.002   0.962    6351.7      8845.2

noisy: breast cancer (569 rows, 30 columns), 20% of the TRAINING labels flipped; 398 rows to fit, 171 to test, test share of class 1: 0.63
model                       accuracy     AUC    fit ms  predict ms
logistic regression      0.923 +/-0.033   0.974       8.5         0.3
k-nearest (k=5)          0.908 +/-0.025   0.942       0.9         6.9
Gaussian NB              0.932 +/-0.014   0.983       0.7         0.2
multinomial NB           0.841 +/-0.022   0.921       1.3         0.2
linear SVM               0.903 +/-0.041   0.965       2.8         0.3
RBF SVM                  0.944 +/-0.016   0.984       4.2         3.3

curved: generated: two interleaving half-moons, 3,000 rows, 2 columns; 2100 rows to fit, 900 to test, test share of class 1: 0.50
model                       accuracy     AUC    fit ms  predict ms
logistic regression      0.866 +/-0.007   0.945       2.8         0.3
k-nearest (k=5)          0.937 +/-0.005   0.976       1.1         1.4
Gaussian NB              0.862 +/-0.006   0.944       0.5         0.1
multinomial NB           0.842 +/-0.005   0.934       1.2         0.2
linear SVM               0.865 +/-0.007   0.945       1.3         0.2
RBF SVM                  0.940 +/-0.006   0.987      11.0        21.8
```

![A table drawn as a heat map: six models in rows, four data sets in columns, each cell the mean test accuracy, with the best cell of each column outlined. Logistic regression and the linear SVM tie for best on the wide table (0.994); the RBF SVM is best on the large, noisy and curved tables, with KNN close behind on large and curved and Gaussian naive Bayes close behind on noisy.](images/accuracy-heatmap.svg)

*Who wins depends on the shape of the table. Darker cells are further from the best model of their column.*

What to notice:

- **On the wide table the straight-line models win:** logistic regression and the linear SVM both score 0.994, with the RBF SVM at 0.981 $\pm$ 0.019. The difference, 0.013, is smaller than the spread, so it is a tie. Gaussian naive Bayes is the clear loser, 0.896 $\pm$ 0.046.
- **On the curved table the gap is large:** the RBF SVM (0.940) and KNN (0.937) beat every straight-line model (0.862 to 0.866) by about 0.07, ten times the spread of 0.007.
- **On the large table the same two win, at very different prices:** 0.908 for the RBF SVM and 0.900 for KNN, against 0.806 for the linear models. The RBF SVM took 6,352 ms to fit and 8,845 ms to predict 15,000 rows; KNN took 13 ms and 184 ms.
- **On the noisy table three models tie:** the RBF SVM 0.944 $\pm$ 0.016, Gaussian naive Bayes 0.932 $\pm$ 0.014 and logistic regression 0.923 $\pm$ 0.033, within their spreads. KNN (0.908) and the linear SVM (0.903 $\pm$ 0.041) are behind or tied with the pack, depending on how generous you are with the spread.
- **Multinomial naive Bayes is never the best.** Here it is fed min-max-scaled measurements, not counts; its home is word counts ([Naive Bayes](../05-naive-bayes-gaussian-and-multinomial/README.md)), so a poor showing on these tables is expected.

## 3. The Decision Table and the Decision Tree (Core)

Everything the lesson measures, in one table. Each cell is a number from a program in this lesson; sections 4 to 12 are where they come from.

| | Scale the columns? | What you can read | Probabilities | Fit cost as n grows | Predict cost | Won | Lost |
|---|---|---|---|---|---|---|---|
| Logistic regression | Yes: +0.020 accuracy when scaled (§4) | One weight per column | Native; log loss 0.327 on noisy (§11) | Exponent 0.28 (§5) | 0.3 to 0.5 ms for the test rows (§2) | Wide 0.994 | Curved 0.866; large 0.806 |
| KNN, k = 5 | Yes: +0.030 | Nothing but the neighbours | Multiples of 0.2; log loss 0.503 (§11) | Cheap: exponent 0.74, 13 ms at 35,000 rows | 184 ms for 15,000 rows at d = 8; grows with d (§6, §12) | Curved 0.937; large 0.900 | 0.563 at 1,280 columns (§6); 0.669 at 40% wrong labels (§7) |
| Gaussian NB | Not needed (§4) | A mean and a variance per class and column | Native; 5.4% "sure and wrong" on noisy (§11) | Exponent 0.46; 3 ms at 35,000 rows | Under 1 ms | Noisy 0.932 | Wide 0.896; curved 0.862 |
| Multinomial NB | Min-max to [0, 1] | A log probability per class and column | Native | Exponent 0.22 | Under 1 ms | (Counts, not these tables) | Never best here: 0.791 to 0.956 |
| Linear SVM | Yes: +0.010 | One weight per column | None (needs calibration, §11) | Exponent 0.67 | Under 1 ms | Wide 0.994 | Curved 0.865 |
| RBF SVM | Yes: +0.053 | 9,428 support vectors at 35,000 rows (§8) | None (needs calibration, 6 fits) | Exponent 2.11; 6.4 s at 35,000 rows | 8.8 s for 15,000 rows; exponent 0.89 | Curved 0.940; large 0.908 | Wide 0.981 (tie); 0.786 at 1,280 columns (§6) |

A decision tree built from the same table. Every box that ends a branch quotes a measurement:

```mermaid
flowchart TD
    S["Start: scaled logistic regression as the baseline"] --> Q1{"Readable weights or quotable probabilities needed?"}
    Q1 -->|"yes"| A["Keep logistic regression: 9 weights on the large table, log loss 0.327 on noisy against 0.464 for naive Bayes"]
    Q1 -->|"no"| Q2{"Wrong labels or many useless columns?"}
    Q2 -->|"yes"| B["Gaussian naive Bayes: lost 0.004 at 20% flipped labels, 0.072 at 1,280 columns"]
    Q2 -->|"no"| Q3{"Does a curved model beat the baseline by more than the spread?"}
    Q3 -->|"no"| C["Keep the linear model: wide 0.994 against 0.981 for the RBF SVM"]
    Q3 -->|"yes, up to about 10,000 rows"| D["RBF SVM: curved 0.940 against 0.866, fit 11 ms"]
    Q3 -->|"yes, tens of thousands of rows"| E["KNN: large 0.900 against 0.806, fit 13 ms where the RBF SVM took 6.4 s"]
```

How to use it:

1. **Fit the baseline first and write down its accuracy and its spread.** Everything else is judged against it.
2. **Ask the cheap questions before the accuracy question.** Must a person read the model, or must it predict in a millisecond? Those are decided by the table and not by a leaderboard.
3. **Then try the curved models, and compare the gap with the spread.** On the wide table the RBF SVM lost 0.013 and that was a tie; on the curved table it won by 0.074 and that was not.

What the tree does not cover: trees and boosting (Track 04), neural networks, and any model not in the table. On tables of mixed numbers and categories, tree ensembles are usually the next thing to try; this lesson did not measure them, so it makes no claim about them.

## 4. Which Models Need Scaled Columns? (Hands-on)

The breast-cancer columns are in very different units: the largest value of the smallest column is 0.030 and of the largest is 4,254. A model that compares distances, or penalises weights, will be dominated by the big column unless the columns are put on one scale. The program fits each model on the raw columns and on standardised ones (mean 0, spread 1, from the training rows) over 10 splits:

```python
"""Which models need the columns scaled? The breast-cancer measurements are in very different units (an area near 1,000 next to a smoothness near 0.1).

Accuracy on the 30% of rows held out, mean over 10 stratified splits, with the columns scaled (StandardScaler inside the pipeline) and left raw.
The last block multiplies every column by a different positive factor and asks whether the answers change.
"""
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import GaussianNB
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC, LinearSVC

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_breast_cancer(return_X_y=True)
print(f"column ranges: smallest column maximum {X.max(axis=0).min():.3f}, largest {X.max(axis=0).max():.1f}\n")

makers = {
    "logistic regression": lambda: LogisticRegression(max_iter=20000),
    "k-nearest (k=5)": lambda: KNeighborsClassifier(n_neighbors=5),
    "Gaussian NB": lambda: GaussianNB(),
    "linear SVM": lambda: LinearSVC(max_iter=200000),
    "RBF SVM": lambda: SVC(),
}
print(f"{'model':20s}{'raw columns':>13s}{'scaled':>9s}{'change':>9s}")
for name, make in makers.items():
    raw, scaled = [], []
    for seed in range(10):
        Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.3, stratify=y, random_state=seed)
        raw.append(make().fit(Xa, ya).score(Xb, yb))
        scaled.append(make_pipeline(StandardScaler(), make()).fit(Xa, ya).score(Xb, yb))
    print(f"{name:20s}{np.mean(raw):13.3f}{np.mean(scaled):9.3f}{np.mean(scaled) - np.mean(raw):+9.3f}")

# Gaussian NB changed by a little with scaling. Its default var_smoothing adds 1e-9 times the LARGEST variance to every variance, and that depends on the units.
for smoothing in (1e-9, 0.0):
    same = 0
    for seed in range(10):
        Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.3, stratify=y, random_state=seed)
        raw_model = GaussianNB(var_smoothing=smoothing).fit(Xa, ya)
        scaled_model = make_pipeline(StandardScaler(), GaussianNB(var_smoothing=smoothing)).fit(Xa, ya)
        same += bool((raw_model.predict(Xb) == scaled_model.predict(Xb)).all())
    print(f"\nGaussian NB, var_smoothing={smoothing:g}: raw and scaled columns give identical answers on {same} of 10 splits", end="")
print()

factors = np.random.default_rng(0).uniform(0.001, 1000, X.shape[1])       # a different positive factor for every column
Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.3, stratify=y, random_state=0)
print("\nmultiply every column by its own factor between 0.001 and 1000: test rows given the same answer before and after")
for name, make in makers.items():
    steps = (lambda: make()) if name == "Gaussian NB" else (lambda: make_pipeline(StandardScaler(), make()))
    before = steps().fit(Xa, ya).predict(Xb)
    after = steps().fit(Xa * factors, ya).predict(Xb * factors)
    label = "(no scaler needed)" if name == "Gaussian NB" else "(scaler inside)"
    print(f"{name:20s}{int((before == after).sum()):4d} of {len(yb)} {label}")
unscaled = KNeighborsClassifier().fit(Xa, ya).predict(Xb)
changed = KNeighborsClassifier().fit(Xa * factors, ya).predict(Xb * factors)
print(f"{'k-nearest, NO scaler':20s}{int((unscaled == changed).sum()):4d} of {len(yb)}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
column ranges: smallest column maximum 0.030, largest 4254.0

model                 raw columns   scaled   change
logistic regression         0.952    0.972   +0.020
k-nearest (k=5)             0.933    0.963   +0.030
Gaussian NB                 0.943    0.936   -0.006
linear SVM                  0.958    0.968   +0.010
RBF SVM                     0.916    0.969   +0.053

Gaussian NB, var_smoothing=1e-09: raw and scaled columns give identical answers on 1 of 10 splits
Gaussian NB, var_smoothing=0: raw and scaled columns give identical answers on 10 of 10 splits

multiply every column by its own factor between 0.001 and 1000: test rows given the same answer before and after
logistic regression  171 of 171 (scaler inside)
k-nearest (k=5)      171 of 171 (scaler inside)
Gaussian NB          171 of 171 (no scaler needed)
linear SVM           171 of 171 (scaler inside)
RBF SVM              171 of 171 (scaler inside)
k-nearest, NO scaler 155 of 171
```

What to notice:

- **Scaling helped every model that compares distances or penalises weights:** the RBF SVM by +0.053 (0.916 to 0.969), KNN by +0.030, logistic regression by +0.020 and the linear SVM by +0.010. The scikit-learn user guide for SVMs says the algorithms "are not scale invariant, so it is highly recommended to scale your data".
- **Gaussian naive Bayes did not need it, with one footnote.** Its raw accuracy (0.943) is a little above its scaled one (0.936). The reason is the default `var_smoothing`, which adds 1e-9 times the *largest* variance to every variance, and that depends on the units: with `var_smoothing=0` the raw and scaled models gave identical answers on all 10 splits, with the default on only 1 of 10.
- **With a scaler in the pipeline, the units of a column do not matter at all:** multiplying every column by a factor between 0.001 and 1000 changed none of the 171 test answers for any of the scaled models. Without a scaler, KNN changed 16 of 171.

## 5. What Happens as the Rows Grow (Hands-on)

Take the large table and train on the first 500, 1,000, ... 16,000 rows, always testing on the same 5,000. Two things can change: the accuracy, and the time. Before running it, make a prediction.

**Predict, run, explain.**

1. *Predict:* which model's accuracy will stop improving as n grows, and which model's fit time will grow fastest?
2. *Run:* the program below.
3. *Explain:* what is it about a model that makes more rows useless to it, or expensive?

```python
"""What happens as the number of training rows n grows? The 'large' data set (8 columns), n from 500 to 16,000, tested on the same 5,000 rows each time.

Times are medians of 3 fits (a machine-dependent measure: read the growth from one row to the next, not the milliseconds).
The last block fits a straight line to log(time) against log(n) for n from 2,000 to 16,000: the slope is the exponent in time ~ n^slope.
"""
import time

import numpy as np
import sklearn
from setup_models import load, models

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load("large")
Xb, yb = X[-5000:], y[-5000:]
sizes = [500, 1000, 2000, 4000, 8000, 16000]
names = list(models())
acc = {m: [] for m in names}
fit = {m: [] for m in names}
pred = {m: [] for m in names}
for n in sizes:
    for m in names:
        f, p, a = [], [], 0.0
        for _ in range(3):
            model = models()[m]
            t0 = time.perf_counter()
            model.fit(X[:n], y[:n])
            t1 = time.perf_counter()
            a = (model.predict(Xb) == yb).mean()
            t2 = time.perf_counter()
            f.append(t1 - t0)
            p.append(t2 - t1)
        acc[m].append(a)
        fit[m].append(np.median(f))
        pred[m].append(np.median(p))

print("\ntest accuracy")
print(f"{'n':>7s}" + "".join(f"{m:>21s}" for m in names))
for i, n in enumerate(sizes):
    print(f"{n:7d}" + "".join(f"{acc[m][i]:21.3f}" for m in names))
for title, table in (("fit time in milliseconds", fit), ("predict time for 5,000 rows, in milliseconds", pred)):
    print("\n" + title)
    print(f"{'n':>7s}" + "".join(f"{m:>21s}" for m in names))
    for i, n in enumerate(sizes):
        print(f"{n:7d}" + "".join(f"{table[m][i] * 1000:21.1f}" for m in names))

print("\nexponent: time grows like n ** slope (n from 2,000 to 16,000)")
print(f"{'model':21s}{'fit slope':>11s}{'predict slope':>15s}")
for m in names:
    s_fit = np.polyfit(np.log(sizes[2:]), np.log(fit[m][2:]), 1)[0]
    s_pred = np.polyfit(np.log(sizes[2:]), np.log(pred[m][2:]), 1)[0]
    print(f"{m:21s}{s_fit:11.2f}{s_pred:15.2f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0; the times are a machine-dependent measure, read the growth from row to row):**

```text
numpy 2.6.0  scikit-learn 1.10.0

test accuracy
      n  logistic regression      k-nearest (k=5)          Gaussian NB       multinomial NB           linear SVM              RBF SVM
    500                0.814                0.854                0.815                0.653                0.812                0.862
   1000                0.806                0.869                0.818                0.800                0.808                0.881
   2000                0.806                0.878                0.818                0.796                0.807                0.887
   4000                0.808                0.887                0.817                0.797                0.808                0.898
   8000                0.807                0.891                0.819                0.794                0.807                0.903
  16000                0.807                0.900                0.818                0.793                0.809                0.905

fit time in milliseconds
      n  logistic regression      k-nearest (k=5)          Gaussian NB       multinomial NB           linear SVM              RBF SVM
    500                  2.2                  1.0                  0.4                  1.0                  1.0                  3.2
   1000                  2.3                  1.0                  0.7                  1.2                  3.6                  7.1
   2000                  3.7                  1.4                  0.5                  1.3                  1.4                 23.5
   4000                  4.0                  2.0                  0.9                  1.5                  2.7                 94.8
   8000                  4.7                  4.3                  1.2                  1.9                  4.0                400.2
  16000                  6.7                  5.8                  1.4                  1.9                  5.8               1912.1

predict time for 5,000 rows, in milliseconds
      n  logistic regression      k-nearest (k=5)          Gaussian NB       multinomial NB           linear SVM              RBF SVM
    500                  0.4                 10.7                  0.3                  0.3                  0.3                 50.6
   1000                  0.4                 15.5                  0.4                  0.3                  1.0                 87.7
   2000                  0.7                 21.5                  0.3                  0.3                  0.3                190.0
   4000                  0.4                 40.8                  0.4                  0.3                  0.4                318.6
   8000                  0.4                 42.9                  0.4                  0.4                  0.4                621.5
  16000                  0.4                 44.0                  0.3                  0.3                  0.3               1189.2

exponent: time grows like n ** slope (n from 2,000 to 16,000)
model                  fit slope  predict slope
logistic regression         0.28          -0.17
k-nearest (k=5)             0.74           0.32
Gaussian NB                 0.46          -0.02
multinomial NB              0.22          -0.00
linear SVM                  0.67           0.01
RBF SVM                     2.11           0.89
```

![Two log-log panels against the number of training rows from 500 to 16,000. Left: fit time in milliseconds, with the RBF SVM rising from 3 ms to 1,912 ms and every other model staying under 7 ms. Right: predict time for 5,000 rows, with the RBF SVM rising from 51 ms to 1,189 ms, KNN from 11 ms to 44 ms and the others flat below 2 ms.](images/time-vs-rows.svg)

*Only the RBF SVM's fit time climbs steeply; the same model's predict time and KNN's grow more gently; the rest are flat.*

<details><summary>Answers</summary>

1. The straight-line models stop improving almost at once: logistic regression is at 0.806 for 1,000 rows and 0.807 for 16,000, and the linear SVM is 0.808 and 0.809. A line has only a few numbers to fit, and 1,000 rows are enough to find them; the missing accuracy is in the shape, not in the rows. The curved models keep improving: the RBF SVM from 0.862 (500 rows) to 0.905 (16,000) and KNN from 0.854 to 0.900. The RBF SVM's fit time grows fastest: from 23.5 ms at 2,000 rows to 1,912 ms at 16,000, a slope of 2.11 on a log-log plot, which agrees with the quadratic-to-cubic cost the scikit-learn documentation gives.
2. More rows cannot help a model that has no way to bend. And a model that keeps the rows pays for them: the RBF SVM keeps the support vectors (27% of the rows at 35,000), and so each prediction compares the new row with thousands of them (predict slope 0.89).

</details>

What to notice:

- **Cheap fits:** logistic regression 6.7 ms and Gaussian naive Bayes 1.4 ms at 16,000 rows, with slopes of 0.28 and 0.46: mostly fixed overhead. Slopes for times of a few milliseconds are dominated by overhead, not by the algorithm.
- **KNN's fit is cheap (5.8 ms at 16,000 rows), its predict is not:** 44 ms for 5,000 rows, against 0.3 to 0.4 ms for the linear models.
- **The RBF SVM wins on accuracy at every size and pays in both columns:** 1,912 ms to fit and 1,189 ms to predict 5,000 rows at 16,000 training rows.

## 6. What Happens as the Columns Grow (Hands-on)

Now fix the rows at 1,000 for training (and 2,000 for testing) and add columns that carry no signal: five columns that matter, then 15, 75, 315 and 1,275 columns of pure noise. A model that needs many rows per column will suffer.

```python
"""What happens as the number of columns d grows? 1,000 rows to fit and 2,000 to test; 5 columns carry the signal and the others are pure noise.

Generated data (make_classification, two classes, 5 informative columns, one cluster per class). Accuracy is the mean of 3 different generated data sets;
times are medians of the 3. The k-nearest model runs with the default algorithm='auto'.
"""
import time

import numpy as np
import sklearn
from setup_models import models
from sklearn.datasets import make_classification

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
dims = [5, 20, 80, 320, 1280]
names = list(models())
acc = {m: [] for m in names}
fit = {m: [] for m in names}
pred = {m: [] for m in names}
for d in dims:
    runs = {m: [] for m in names}
    for seed in range(3):
        X, y = make_classification(n_samples=3000, n_features=d, n_informative=5, n_redundant=0, n_clusters_per_class=1, class_sep=1.0,
                                   flip_y=0.01, random_state=seed)
        Xa, Xb, ya, yb = X[:1000], X[1000:], y[:1000], y[1000:]
        for m in names:
            model = models()[m]
            t0 = time.perf_counter()
            model.fit(Xa, ya)
            t1 = time.perf_counter()
            a = (model.predict(Xb) == yb).mean()
            t2 = time.perf_counter()
            runs[m].append((a, t1 - t0, t2 - t1))
    for m in names:
        r = np.array(runs[m])
        acc[m].append(r[:, 0].mean())
        fit[m].append(np.median(r[:, 1]))
        pred[m].append(np.median(r[:, 2]))

print("\ntest accuracy (5 informative columns, the rest noise)")
print(f"{'d':>6s}" + "".join(f"{m:>21s}" for m in names))
for i, d in enumerate(dims):
    print(f"{d:6d}" + "".join(f"{acc[m][i]:21.3f}" for m in names))
for title, table in (("fit time in milliseconds", fit), ("predict time for 2,000 rows, in milliseconds", pred)):
    print("\n" + title)
    print(f"{'d':>6s}" + "".join(f"{m:>21s}" for m in names))
    for i, d in enumerate(dims):
        print(f"{d:6d}" + "".join(f"{table[m][i] * 1000:21.1f}" for m in names))
print("\nchange in accuracy from d=5 to d=1280")
for m in names:
    print(f"{m:21s}{acc[m][-1] - acc[m][0]:+.3f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0; the times are a machine-dependent measure):**

```text
numpy 2.6.0  scikit-learn 1.10.0

test accuracy (5 informative columns, the rest noise)
     d  logistic regression      k-nearest (k=5)          Gaussian NB       multinomial NB           linear SVM              RBF SVM
     5                0.942                0.969                0.939                0.800                0.942                0.969
    20                0.940                0.916                0.944                0.794                0.940                0.950
    80                0.929                0.777                0.938                0.911                0.923                0.934
   320                0.887                0.634                0.919                0.846                0.871                0.900
  1280                0.799                0.563                0.868                0.753                0.791                0.786

fit time in milliseconds
     d  logistic regression      k-nearest (k=5)          Gaussian NB       multinomial NB           linear SVM              RBF SVM
     5                  3.7                  0.9                  0.7                  1.2                  1.4                  4.3
    20                  3.5                  1.0                  0.9                  1.4                  1.8                 10.1
    80                  4.8                  1.4                  1.2                  1.7                  4.7                 24.9
   320                  9.0                  3.1                  2.8                  2.8                129.0                 61.2
  1280                 28.6                 23.0                 12.5                 14.8                107.6                256.2

predict time for 2,000 rows, in milliseconds
     d  logistic regression      k-nearest (k=5)          Gaussian NB       multinomial NB           linear SVM              RBF SVM
     5                  0.3                  8.8                  0.3                  0.4                  0.4                 14.9
    20                  0.5                  5.3                  0.4                  0.4                  0.4                 48.3
    80                  1.2                  6.7                  1.1                  0.7                  0.8                 90.4
   320                  3.8                 13.9                  5.8                  3.3                  4.0                258.0
  1280                 18.1                 39.8                 43.5                 13.7                 12.5               1047.3

change in accuracy from d=5 to d=1280
logistic regression  -0.143
k-nearest (k=5)      -0.406
Gaussian NB          -0.072
multinomial NB       -0.046
linear SVM           -0.151
RBF SVM              -0.183
```

![Test accuracy against the number of columns, from 5 to 1,280, with 1,000 training rows and five informative columns. KNN falls from 0.969 to 0.563, the RBF SVM from 0.969 to 0.786, logistic regression and the linear SVM to about 0.795, and Gaussian naive Bayes only to 0.868.](images/accuracy-vs-columns.svg)

*With 1,000 rows and a growing pile of noise columns, nearest neighbours fall almost to a coin flip and Gaussian naive Bayes holds up best.*

What to notice:

- **KNN is the most fragile:** 0.969 with 5 columns, 0.777 with 80, 0.563 with 1,280. Distances are summed over every column, so a growing pile of noise columns drowns the five that carry the signal, until the nearest neighbour is nearly random (a coin flip is 0.5).
- **Gaussian naive Bayes is the most robust:** 0.939 down to 0.868, a loss of 0.072 against 0.143 for logistic regression, 0.151 for the linear SVM, 0.183 for the RBF SVM and 0.406 for KNN. Each column gets its own small bell curve, so a noise column adds a near-constant factor to both classes instead of confusing the others.
- **The cost of columns:** fit times grow, and the RBF SVM's predict time reaches 1,047 ms for 2,000 rows at 1,280 columns, against 12 to 44 ms for the others.
- **A fair warning:** these are generated columns of independent noise; real noise columns are often correlated with each other, and the numbers above are for this recipe.

## 7. Wrong Labels (Hands-on)

In real tables some labels are wrong: a person mis-keyed one, a rule mis-assigned one, or the outcome was recorded late. Take the breast-cancer data, flip a share of the *training* labels at random, and score on the clean test labels, over 20 splits:

```python
"""How do the models cope with wrong labels? Breast-cancer data; a share of the TRAINING labels is flipped at random; the test labels stay clean.

Accuracy on the 30% held-out rows, mean over 20 different splits (and different flips). Defaults, scaled where the pipeline of the lesson scales.
"""
import numpy as np
import sklearn
from setup_models import models, split

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
shares = [0.0, 0.1, 0.2, 0.3, 0.4]
names = list(models())
results = {m: [] for m in names}
for share in shares:
    runs = {m: [] for m in names}
    for seed in range(20):
        Xa, Xb, ya, yb = split("noisy", seed, noise=share)
        for m, model in models().items():
            runs[m].append(model.fit(Xa, ya).score(Xb, yb))
    for m in names:
        results[m].append(np.mean(runs[m]))
print(f"{'training labels flipped':>25s}" + "".join(f"{m:>21s}" for m in names))
for i, share in enumerate(shares):
    print(f"{share:25.0%}" + "".join(f"{results[m][i]:21.3f}" for m in names))
print("\nloss of accuracy from 0% to 20% flipped")
for m in names:
    print(f"{m:21s}{results[m][2] - results[m][0]:+.3f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
  training labels flipped  logistic regression      k-nearest (k=5)          Gaussian NB       multinomial NB           linear SVM              RBF SVM
                       0%                0.974                0.965                0.939                0.849                0.969                0.971
                      10%                0.953                0.952                0.934                0.846                0.954                0.962
                      20%                0.933                0.900                0.935                0.846                0.924                0.953
                      30%                0.885                0.802                0.932                0.825                0.873                0.932
                      40%                0.786                0.669                0.904                0.798                0.767                0.866

loss of accuracy from 0% to 20% flipped
logistic regression  -0.041
k-nearest (k=5)      -0.065
Gaussian NB          -0.004
multinomial NB       -0.003
linear SVM           -0.046
RBF SVM              -0.018
```

![Test accuracy against the share of training labels flipped, from 0% to 40%. Gaussian naive Bayes stays between 0.904 and 0.939; the RBF SVM falls from 0.971 to 0.866; logistic regression and the linear SVM fall from 0.97 to about 0.78; KNN falls from 0.965 to 0.669.](images/label-noise.svg)

*Gaussian naive Bayes barely notices the wrong labels; KNN notices them most.*

What to notice:

- **Gaussian naive Bayes is the least affected:** 0.939 with clean labels, 0.935 at 20% flipped (a loss of 0.004) and 0.904 at 40%. It only needs the mean and the variance of each class, and flipped labels blur the two classes' means without moving them far.
- **KNN is the most affected:** 0.965, 0.900 at 20% (-0.065) and 0.669 at 40%. With k = 5 every wrong label inside a neighbourhood outvotes.
- **The RBF SVM held up better than the straight-line models** (-0.018 against -0.041 for logistic regression and -0.046 for the linear SVM at 20%).
- **The best model on clean labels is not the best on noisy ones:** at 0% the leaders are logistic regression (0.974) and the RBF SVM (0.971); at 40% it is Gaussian naive Bayes (0.904).

## 8. What Each Model Keeps (Hands-on)

Interpretability and size are the same question seen from two sides: what does the fitted model hold? The program counts the numbers kept by each fitted model on three of the data sets:

```python
"""What does each fitted model keep, and what can you read from it? Counted from the fitted objects, on the 70% training split (seed 0) of three data sets.

'numbers kept' is the count of numbers the model needs in order to predict a new row (for k-nearest: the whole training table).
"""
import numpy as np
import sklearn
from setup_models import models, split

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
for name in ("wide", "large", "curved"):
    Xa, Xb, ya, yb = split(name, 0)
    n, d = Xa.shape
    print(f"\n{name}: n = {n} rows, d = {d} columns")
    print(f"{'model':21s}{'numbers kept':>14s}   what they are")
    fitted = {m: model.fit(Xa, ya) for m, model in models().items()}
    lr = fitted["logistic regression"][-1]
    print(f"{'logistic regression':21s}{lr.coef_.size + lr.intercept_.size:14d}   one weight per column and an intercept (readable: each is a log-odds ratio per standard deviation)")
    print(f"{'k-nearest (k=5)':21s}{n * d:14d}   the whole training table, and every query is compared with it")
    g = fitted["Gaussian NB"]
    print(f"{'Gaussian NB':21s}{g.theta_.size + g.var_.size + g.class_prior_.size:14d}   a mean and a variance per class and column, plus priors (readable)")
    mn = fitted["multinomial NB"][-1]
    print(f"{'multinomial NB':21s}{mn.feature_log_prob_.size + mn.class_log_prior_.size:14d}   a log probability per class and column, plus priors (readable)")
    ls = fitted["linear SVM"][-1]
    print(f"{'linear SVM':21s}{ls.coef_.size + ls.intercept_.size:14d}   one weight per column and an intercept (readable)")
    sv = fitted["RBF SVM"][-1]
    print(f"{'RBF SVM':21s}{sv.support_vectors_.size + sv.dual_coef_.size:14d}   {sv.support_vectors_.shape[0]} support vectors ({sv.support_vectors_.shape[0] / n:.0%} of the rows), each with {d} coordinates and a weight (not readable)")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0

wide: n = 249 rows, d = 64 columns
model                  numbers kept   what they are
logistic regression              65   one weight per column and an intercept (readable: each is a log-odds ratio per standard deviation)
k-nearest (k=5)               15936   the whole training table, and every query is compared with it
Gaussian NB                     258   a mean and a variance per class and column, plus priors (readable)
multinomial NB                  130   a log probability per class and column, plus priors (readable)
linear SVM                       65   one weight per column and an intercept (readable)
RBF SVM                        6955   107 support vectors (43% of the rows), each with 64 coordinates and a weight (not readable)

large: n = 35000 rows, d = 8 columns
model                  numbers kept   what they are
logistic regression               9   one weight per column and an intercept (readable: each is a log-odds ratio per standard deviation)
k-nearest (k=5)              280000   the whole training table, and every query is compared with it
Gaussian NB                      34   a mean and a variance per class and column, plus priors (readable)
multinomial NB                   18   a log probability per class and column, plus priors (readable)
linear SVM                        9   one weight per column and an intercept (readable)
RBF SVM                       84852   9428 support vectors (27% of the rows), each with 8 coordinates and a weight (not readable)

curved: n = 2100 rows, d = 2 columns
model                  numbers kept   what they are
logistic regression               3   one weight per column and an intercept (readable: each is a log-odds ratio per standard deviation)
k-nearest (k=5)                4200   the whole training table, and every query is compared with it
Gaussian NB                      10   a mean and a variance per class and column, plus priors (readable)
multinomial NB                    6   a log probability per class and column, plus priors (readable)
linear SVM                        3   one weight per column and an intercept (readable)
RBF SVM                        1242   414 support vectors (20% of the rows), each with 2 coordinates and a weight (not readable)
```

What to notice:

- **The linear models and naive Bayes are tiny and readable:** 9 numbers on the large table for logistic regression and the linear SVM (one weight per column and an intercept), 34 for Gaussian naive Bayes. Each weight says how a column moves the score.
- **KNN keeps the whole table:** 280,000 numbers on the large table, so a deployed KNN model is the training data.
- **The RBF SVM keeps 9,428 support vectors at 35,000 rows** (27% of the rows; 43% on the small wide table, 20% on the curved one): 84,852 numbers, and none of them is a readable weight. To see why it decided, look at which support vectors were close.

## 9. Does Tuning Change the Ranking? (Hands-on)

Everything so far used defaults. A fair objection is that the default is wrong for some models. Here each model's main setting is chosen by 5-fold cross-validation on the *training* rows only, then scored on the held-out rows, for three of the four data sets (the large one is left out because a grid over the RBF SVM would take minutes):

```python
"""Does tuning change the ranking? Each model's main setting is chosen by 5-fold cross-validation on the training rows only, then scored on the held-out rows.

Three of the data sets (the 'large' one is left out: the grid would take minutes for the RBF SVM). Accuracy is the mean of 5 splits. 'default' is the setting from the earlier
comparison. The grids: logistic regression alpha (1/C), k for k-nearest, var_smoothing for Gaussian NB, alpha for multinomial NB, C for the linear SVM, C and gamma for the RBF SVM.
"""
import warnings

import numpy as np
import sklearn
from setup_models import models, split
from sklearn.model_selection import GridSearchCV

warnings.filterwarnings("ignore")
print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
grids = {
    "logistic regression": {"logisticregression__alpha": [0.01, 0.1, 1, 10, 100]},
    "k-nearest (k=5)": {"kneighborsclassifier__n_neighbors": [1, 3, 5, 11, 21, 41]},
    "Gaussian NB": {"var_smoothing": [1e-9, 1e-6, 1e-3, 1e-1]},
    "multinomial NB": {"multinomialnb__alpha": [0.01, 0.1, 1, 10]},
    "linear SVM": {"linearsvc__C": [0.001, 0.01, 0.1, 1, 10]},
    "RBF SVM": {"svc__C": [0.1, 1, 10, 100], "svc__gamma": [0.003, 0.03, 0.3, "scale"]},
}
for name in ("wide", "noisy", "curved"):
    print(f"\n{name}")
    print(f"{'model':21s}{'default':>9s}{'tuned':>9s}{'change':>9s}   setting chosen on split 0")
    for m, grid in grids.items():
        default, tuned, first = [], [], None
        for seed in range(5):
            Xa, Xb, ya, yb = split(name, seed)
            default.append(models()[m].fit(Xa, ya).score(Xb, yb))
            search = GridSearchCV(models()[m], grid, cv=5).fit(Xa, ya)
            tuned.append(search.score(Xb, yb))
            if first is None:
                first = {k.split("__")[-1]: v for k, v in search.best_params_.items()}
        print(f"{m:21s}{np.mean(default):9.3f}{np.mean(tuned):9.3f}{np.mean(tuned) - np.mean(default):+9.3f}   {first}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0

wide
model                  default    tuned   change   setting chosen on split 0
logistic regression      0.994    0.994   +0.000   {'alpha': 1}
k-nearest (k=5)          0.985    0.983   -0.002   {'n_neighbors': 5}
Gaussian NB              0.896    0.959   +0.063   {'var_smoothing': 0.1}
multinomial NB           0.956    0.957   +0.002   {'alpha': 10}
linear SVM               0.994    0.994   +0.000   {'C': 0.01}
RBF SVM                  0.981    0.983   +0.002   {'C': 10, 'gamma': 0.003}

noisy
model                  default    tuned   change   setting chosen on split 0
logistic regression      0.923    0.943   +0.020   {'alpha': 10}
k-nearest (k=5)          0.908    0.949   +0.041   {'n_neighbors': 21}
Gaussian NB              0.932    0.932   +0.000   {'var_smoothing': 1e-09}
multinomial NB           0.841    0.842   +0.001   {'alpha': 0.01}
linear SVM               0.903    0.946   +0.043   {'C': 0.001}
RBF SVM                  0.944    0.946   +0.002   {'C': 10, 'gamma': 0.003}

curved
model                  default    tuned   change   setting chosen on split 0
logistic regression      0.866    0.865   -0.000   {'alpha': 1}
k-nearest (k=5)          0.937    0.942   +0.005   {'n_neighbors': 41}
Gaussian NB              0.862    0.862   +0.000   {'var_smoothing': 1e-09}
multinomial NB           0.842    0.842   +0.000   {'alpha': 0.01}
linear SVM               0.865    0.865   +0.000   {'C': 0.1}
RBF SVM                  0.940    0.942   +0.002   {'C': 100, 'gamma': 'scale'}
```

What to notice:

- **Most of the time tuning changes little:** on the curved table no model moved by more than 0.005, and the ranking did not change.
- **Where it did help, it helped the models with a setting that controls noise:** on the noisy table KNN gained +0.041 (it chose k = 21 instead of 5), the linear SVM +0.043 (C = 0.001, a much stronger penalty) and logistic regression +0.020 (alpha = 10). On the wide table Gaussian naive Bayes gained +0.063 by raising `var_smoothing` to 0.1, the many-constant-pixels effect from the naive Bayes lesson.
- **After tuning the noisy table is nearly a tie:** the best models are at 0.949 (KNN), 0.946 (RBF SVM and linear SVM) and 0.943 (logistic regression), within one spread of each other. The gap that looked like a ranking at default settings was partly the default settings.
- **So the rule:** compare at defaults to choose which models to tune, and tune the two or three that survive. A model that loses by 0.07 at default (the straight lines on the curved table) does not become the winner by tuning (-0.000, +0.000).

## 10. Common Mistakes and How to Fix Them (Hands-on)

**1. Comparing models on different splits.** A difference of 0.01 means nothing if one model saw an easier split. Fix: one split function for everyone, as `setup_models.py` does, and several splits, so that you have a spread to compare gaps against.

**2. Reading a ranking inside the spread.** On the wide table the RBF SVM scored 0.981 $\pm$ 0.019 against 0.994 $\pm$ 0.005. Fix: treat a gap smaller than the larger spread as a tie, and choose among ties on cost and readability.

**3. Leaving out the scaler for KNN or an SVM.** The RBF SVM lost 0.053 on raw columns (section 4). Fix: put a `StandardScaler` inside the `Pipeline`, so it is fitted on the training rows only.

**4. Choosing by accuracy alone.** On the large table the RBF SVM was best by 0.008 and took 6.4 s to fit and 8.8 s to predict 15,000 rows, against 13 ms and 184 ms for KNN. Fix: write down the fit and predict times and the model size beside the accuracy.

**5. Timing one run.** Times of a few milliseconds are overhead and noise. Fix: take a median of several runs, compare ratios, and report a time only with its conditions.

**6. Assuming a model's probabilities.** The SVMs give none (section 11), KNN's are coarse, and naive Bayes's are over-confident ([Naive Bayes](../05-naive-bayes-gaussian-and-multinomial/README.md)). Fix: if you quote a probability, measure it, on rows the model did not see.

**7. Tuning every model on the test rows.** The tuning of section 9 used 5-fold cross-validation inside the training rows, and the test rows were scored once. Fix: the same.

## Practice (Hands-on, then Advanced)

Nine exercises, then interview questions. The advanced practice at the end needs sections 11 and 12. Try each exercise before you open its answer.

**Conceptual**

<details><summary><strong>1. Why do KNN and the RBF SVM need scaled columns while Gaussian naive Bayes does not?</strong></summary>

KNN adds up squared differences across columns, and the RBF kernel is a function of a squared distance, so a column with a big range dominates the sum; section 4 measured +0.030 and +0.053 from scaling. Gaussian naive Bayes fits a separate bell curve per column and class, and a rescaled column gives the same probability ratio (with `var_smoothing=0` the answers were identical on 10 of 10 splits; the default adds a variance proportional to the largest one, which is why the raw and scaled accuracies differed by 0.006).

</details>

<details><summary><strong>2. On the large table logistic regression scored 0.806 at 1,000 training rows and 0.807 at 16,000. Why does adding rows not help it, and what does help?</strong></summary>

A weighted sum has only 9 numbers to find and 1,000 rows are enough to find them; its error is a bias error (a straight line cannot follow a boundary that bends), not a shortage of data. What helps is a model that can bend: the RBF SVM and KNN improved from 0.862 and 0.854 at 500 rows to 0.905 and 0.900 at 16,000. A richer set of columns for the straight line (interaction or polynomial columns, [Polynomial Features](../02-polynomial-features-and-model-complexity/README.md)) is the other route.

</details>

<details><summary><strong>3. True or false: the model with the highest accuracy in the comparison is the one to deploy.</strong></summary>

False. Accuracy is one column of a table that also has fit time, predict time, size, readability and the quality of the probabilities. On the large table the RBF SVM scored 0.908 and KNN 0.900 (a difference of 0.008, with a spread of 0.002), but the SVM took 6.4 s to fit and 8.8 s to predict 15,000 rows, against 13 ms and 184 ms. Whether 0.008 is worth that depends on your constraint, which the tree of section 3 asks about before it asks about accuracy.

</details>

**Numerical**

<details><summary><strong>4. How many multiply-adds does brute-force KNN need to classify one row of a table with 5,000 rows and 30 columns, and how many does logistic regression need?</strong></summary>

KNN: $5{,}000 \times 30 = 150{,}000$ for the distances, plus 5,000 comparisons. Logistic regression: 30. The ratio is 5,000 for the distances. The program in the solution of exercise 6 prints it.

</details>

<details><summary><strong>5. The RBF SVM's fit time was 400.2 ms at 8,000 rows and 1,912.1 ms at 16,000. What exponent does that give, and is it consistent with the scikit-learn documentation?</strong></summary>

Doubling $n$ multiplied the time by $1912.1 / 400.2 = 4.78$, so the exponent is $\log_2 4.78 = 2.26$. The documentation says the libsvm solver "scales between $O(n_{features} \times n_{samples}^2)$ and $O(n_{features} \times n_{samples}^3)$ depending on how efficiently the libsvm cache is used in practice", so an exponent between 2 and 3 is what it predicts. (The 2.11 in section 5 is a fit over several points.)

</details>

**Implementation and debugging**

**6.** The program below classifies a newcomer (age 49, income 52,500) by the nearest of six past customers. It answers with the 25-year-old who earned 52,000, although the newcomer is much closer in age to the customers who bought. Find the bug and fix it.

```python
"""Exercise 6: a nearest-neighbour answer that ignores one of the two columns. Standard library only; the six people are constructed."""

# (age in years, yearly income in dollars, bought?) for six past customers
people = [(24, 31000, 0), (25, 52000, 0), (47, 30500, 1), (52, 29500, 1), (31, 71000, 0), (58, 33000, 1)]
newcomer = (49, 52500)                       # a 49-year-old whose income is close to that of the 25-year-old (52,000)


def nearest(rows, new):
    """The row with the smallest squared distance to `new`, comparing every column."""
    best = None
    for age, income, bought in rows:
        d = (age - new[0]) ** 2 + (income - new[1]) ** 2
        if best is None or d < best[0]:
            best = (d, age, income, bought)
    return best


d, age, income, bought = nearest(people, newcomer)
print(f"nearest customer: age {age}, income {income}, bought {bought}  (squared distance {d})")
```

```text
nearest customer: age 25, income 52000, bought 0  (squared distance 250576)
```

<details><summary>Solution</summary>

Income is in dollars and age in years, so the squared distance is made almost entirely of income: a gap of 24 years contributes 576 while a gap of 500 dollars contributes 250,000. The fix is to put the columns on one scale before measuring (subtract the training mean and divide by the training spread). The program below does that: with the spreads of 13.40 years and 15,424 dollars the nearest row is one of the customers who bought. It also holds the answers to exercises 4, 5 and 7.

```python
"""Answers to exercises 4 to 7. Standard library only, so it runs in the page. The people and the table of results are constructed or copied from the lesson's own output."""
from statistics import mean, pstdev

# Exercise 4: multiply-adds to classify one row, brute-force nearest neighbours against a weighted sum.
n, d = 5000, 30
print(f"exercise 4: k-nearest, brute force: {n * d} multiply-adds for the distances (+ {n} comparisons); logistic regression: {d}; ratio {n * d // d}")

# Exercise 5: the exponent of the RBF SVM's fit time from two rows of the lesson's table (400.2 ms at n = 8,000, 1912.1 ms at n = 16,000).
from math import log
slope = log(1912.1 / 400.2) / log(16000 / 8000)
print(f"exercise 5: time x {1912.1 / 400.2:.2f} when n doubles, so the exponent is {slope:.2f}")

# Exercise 6: the fix is to put the columns on one scale before measuring distance (standardise with the training rows' mean and spread).
people = [(24, 31000, 0), (25, 52000, 0), (47, 30500, 1), (52, 29500, 1), (31, 71000, 0), (58, 33000, 1)]
newcomer = (49, 52500)


def nearest(rows, new):
    best = None
    for age, income, bought in rows:
        dist = (age - new[0]) ** 2 + (income - new[1]) ** 2
        if best is None or dist < best[0]:
            best = (dist, age, income, bought)
    return best


raw = nearest(people, newcomer)
ages, incomes = [p[0] for p in people], [p[1] for p in people]
m_a, s_a, m_i, s_i = mean(ages), pstdev(ages), mean(incomes), pstdev(incomes)
scaled_people = [((a - m_a) / s_a, (i - m_i) / s_i, b) for a, i, b in people]
scaled_new = ((newcomer[0] - m_a) / s_a, (newcomer[1] - m_i) / s_i)
fixed = nearest(scaled_people, scaled_new)
print(f"exercise 6: raw distances pick age {raw[1]}, income {raw[2]}, bought {raw[3]}")
print(f"            standardised distances pick the row with bought = {fixed[3]}; spreads used: age {s_a:.2f} years, income {s_i:.0f} dollars")

# Exercise 7: which models are tied with the best one on the 'wide' data set? Tied = the gap is smaller than the larger of the two spreads.
wide = {"logistic regression": (0.994, 0.005), "k-nearest (k=5)": (0.985, 0.007), "Gaussian NB": (0.896, 0.046),
        "multinomial NB": (0.956, 0.007), "linear SVM": (0.994, 0.005), "RBF SVM": (0.981, 0.019)}
best_name = max(wide, key=lambda k: wide[k][0])
print(f"exercise 7: best is {best_name} ({wide[best_name][0]})")
for name, (acc, sd) in sorted(wide.items(), key=lambda kv: -kv[1][0]):
    gap = wide[best_name][0] - acc
    tied = gap < max(sd, wide[best_name][1])
    print(f"            {name:21s} {acc:.3f} +/- {sd:.3f}  gap {gap:.3f}  {'tied with the best' if tied else 'clearly behind'}")
```

```text
exercise 4: k-nearest, brute force: 150000 multiply-adds for the distances (+ 5000 comparisons); logistic regression: 30; ratio 5000
exercise 5: time x 4.78 when n doubles, so the exponent is 2.26
exercise 6: raw distances pick age 25, income 52000, bought 0
            standardised distances pick the row with bought = 1; spreads used: age 13.40 years, income 15424 dollars
exercise 7: best is logistic regression (0.994)
            logistic regression   0.994 +/- 0.005  gap 0.000  tied with the best
            linear SVM            0.994 +/- 0.005  gap 0.000  tied with the best
            k-nearest (k=5)       0.985 +/- 0.007  gap 0.009  clearly behind
            RBF SVM               0.981 +/- 0.019  gap 0.013  tied with the best
            multinomial NB        0.956 +/- 0.007  gap 0.038  clearly behind
            Gaussian NB           0.896 +/- 0.046  gap 0.098  clearly behind
```

</details>

**7.** Write a function that decides whether a model is "tied with the best" in the comparison of section 2: the gap in mean accuracy is smaller than the larger of the two spreads. Apply it to the wide table.

<details><summary>Solution</summary>

The last part of the program in the solution of exercise 6 does it. On the wide table the best is logistic regression (0.994 $\pm$ 0.005): the linear SVM (gap 0.000) and the RBF SVM (gap 0.013 against a spread of 0.019) are tied with it; KNN (gap 0.009 against 0.007), multinomial naive Bayes and Gaussian naive Bayes are clearly behind.

</details>

**A decision**

<details><summary><strong>8. A service must score each of 5 million rows a day in under 1 ms per row, auditors want to read the model, the table has 40 columns, and a straight-line model scored 0.92 against 0.95 for an RBF SVM in a quick test. What do you recommend, and what do you check?</strong></summary>

A constructed scenario, with no figures taken from a real system. Start from the constraints, not the 0.03. A model auditors can read points to logistic regression or Gaussian naive Bayes, and the 1 ms limit rules out a KNN or an RBF SVM that keeps thousands of rows (section 2: 184 ms and 8,845 ms for 15,000 rows). Check whether 0.03 is a real gap (compare it with the spread over several splits; on the wide table 0.013 was a tie), whether tuning the linear model closes some of it (it did on the noisy table: +0.020 to +0.043), and whether a few engineered columns (interactions, a polynomial) let the line bend. If the gap is real and the money is in the 0.03, say so, and ask whether the readability rule applies to the model or only to the explanations it must give.

</details>

**An independent exercise**

**9.** Run the six models on scikit-learn's wine data (178 wines, 13 measurements, 3 cultivars) with the same recipe as section 2, over 10 splits. Which models are tied with the best, and does the tree of section 3 point to the same family?

<details><summary>Solution</summary>

```python
"""Exercise 9: the six models of the lesson on a fifth data set, the wine data (178 wines, 13 chemical measurements, 3 cultivars).

Same 70/30 stratified split recipe, 10 different splits, scikit-learn defaults, accuracy only (the AUC of section 2 is for two classes).
"""
import numpy as np
import sklearn
from setup_models import models
from sklearn.datasets import load_wine
from sklearn.model_selection import train_test_split

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_wine(return_X_y=True)
print(f"{X.shape[0]} rows, {X.shape[1]} columns, classes {np.bincount(y).tolist()}; majority-class answer scores {np.bincount(y).max() / len(y):.3f}\n")
scores = {m: [] for m in models()}
for seed in range(10):
    Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.3, stratify=y, random_state=seed)
    for m, model in models().items():
        scores[m].append(model.fit(Xa, ya).score(Xb, yb))
best = max(np.mean(v) for v in scores.values())
print(f"{'model':21s}{'accuracy':>10s}{'spread':>9s}   gap to best")
for m, v in sorted(scores.items(), key=lambda kv: -np.mean(kv[1])):
    print(f"{m:21s}{np.mean(v):10.3f}{np.std(v):9.3f}   {best - np.mean(v):.3f}")
```

```text
numpy 2.6.0  scikit-learn 1.10.0
178 rows, 13 columns, classes [59, 71, 48]; majority-class answer scores 0.399

model                  accuracy   spread   gap to best
RBF SVM                   0.985    0.018   0.000
logistic regression       0.981    0.014   0.004
Gaussian NB               0.974    0.009   0.011
linear SVM                0.974    0.012   0.011
k-nearest (k=5)           0.950    0.019   0.035
multinomial NB            0.950    0.028   0.035
```

The RBF SVM is first at 0.985 $\pm$ 0.018, with logistic regression (0.981), Gaussian naive Bayes and the linear SVM (both 0.974) within one spread of it; KNN and multinomial naive Bayes (0.950) trail by 0.035. A small table with a nearly straight boundary: the tree's baseline, logistic regression, is in the tie for the best, and the extra step to the RBF SVM bought 0.004, a tie. So the tree's advice (keep the linear model unless a curved one wins by more than the spread) agrees.

</details>

### Interview questions

**Beginner**

> [!interview]
> Why do you put a scaler inside a `Pipeline` instead of scaling the whole table first?

<details><summary>What a strong answer covers</summary>

- The scaler's mean and spread are learned from data, so they must come from the training rows only; scaling before the split lets the test rows influence them, a small leak.
- Inside a pipeline the scaler is refitted on each training fold in cross-validation, and the same fitted scaler is applied to new rows at prediction time. Name the models that need it: KNN, SVMs, logistic regression with a penalty (section 4: +0.030, +0.053, +0.020).

</details>

> [!interview]
> Which model would you try first on a new classification table, and why?

<details><summary>What a strong answer covers</summary>

- A scaled logistic regression: it is quick, readable and gives probabilities, and it is the baseline every other model has to beat by more than the spread (on the wide table the others did not).
- Then say what would make you leave it: a curved boundary (0.866 against 0.940 on the curved table), or a need the baseline cannot meet.

</details>

> [!interview]
> A colleague says "KNN has no training, so it is the cheapest model". Is that right?

<details><summary>What a strong answer covers</summary>

- Cheap to fit (13 ms at 35,000 rows), expensive to use: it keeps the whole table (280,000 numbers on the large data) and compares every query with it (184 ms for 15,000 rows, against under 1 ms for the linear models). Fit cost and predict cost are different bills.

</details>

**Intermediate**

> [!interview]
> Your RBF SVM beats logistic regression by 0.008 in accuracy. What else do you want to know before you ship it?

<details><summary>What a strong answer covers</summary>

- Whether the gap is bigger than the spread over splits (on the large table the spread was 0.002, so there it was real, but on noisy data a gap of 0.02 was a tie).
- The costs: fit time (6.4 s at 35,000 rows, exponent about 2), prediction time (8.8 s for 15,000 rows), the size of the model (9,428 support vectors), whether probabilities are needed (the SVM has none without calibration), and whether tuning the simpler model closes the gap.

</details>

> [!interview]
> How do the models behave when you add many useless columns?

<details><summary>What a strong answer covers</summary>

- With 1,000 rows and 5 informative columns, adding noise columns took KNN from 0.969 to 0.563 at 1,280 columns, the RBF SVM to 0.786, logistic regression to 0.799 and Gaussian naive Bayes to 0.868 (the least loss, 0.072).
- Why: distances (KNN, RBF) add noise from every column; naive Bayes gives each column its own small factor. Remedies: feature selection, regularisation, more rows.

</details>

> [!interview]
> Twenty percent of your training labels may be wrong. Which model do you reach for?

<details><summary>What a strong answer covers</summary>

- Gaussian naive Bayes lost 0.004 at 20% flipped labels, the RBF SVM 0.018, logistic regression 0.041, the linear SVM 0.046 and KNN 0.065; with k raised to 21 KNN recovered (+0.041).
- But say these are one data set and one kind of noise (random flips), and that the first fix is to clean or audit the labels; noise that depends on the row is harder.

</details>

### Advanced practice

> [!interview]
> Why does the RBF SVM's fit time grow so much faster than logistic regression's, and what are the ways around it?

<details><summary>What a strong answer covers</summary>

- The libsvm solver solves a quadratic program in $n$ variables: the documentation gives between $n^2 d$ and $n^3 d$ and the lesson measured an exponent of 2.11 (2.26 from 8,000 to 16,000 rows). Logistic regression only has $d$ weights, and its exponent was 0.28, mostly fixed overhead.
- Ways around it: fit on a subsample, use a linear SVM or logistic regression with engineered columns, approximate the kernel with random features or the Nystroem method and fit a linear model, or move to a tree-based model.

</details>

<details><summary><strong>Drill 1. (Advanced) Why is Gaussian naive Bayes so robust to flipped labels in section 7, and could that robustness be a weakness?</strong></summary>

It fits one mean and one variance per class and column, which are averages over all training rows; flipping a random 20% of labels mixes 20% of each class into the other, which moves the two means towards each other and widens the variances, but not by much when the classes are well separated in the data. A model with that few parameters has little capacity to fit the wrong labels. The same simplicity is the weakness on the curved table (0.862) and on the wide table (0.896): a bell curve per column cannot represent a boundary that bends or two columns that move together.

</details>

<details><summary><strong>Drill 2. (Advanced) The log loss of KNN was 0.655 on the curved table while its Brier score was the best of the four, 0.047. How can both be true?</strong></summary>

With k = 5 the predicted probability is a multiple of 0.2, and for a row whose five neighbours all vote against the true class the probability of the true class is exactly 0; the log of 0 is clipped to a large number (about 36 with scikit-learn's default clipping). Of the 900 test rows, 1.6% had the true class at probability exactly 0 (the "exact 0" column), and those rows make up about 85% of the average log loss. The Brier score squares the error, so a miss costs at most 1 per row, and the many correct rows are counted fairly. It is a reminder that log loss punishes confident mistakes without limit and the Brier score does not.

</details>

## 11. Probabilities You Can Quote (Advanced)

Many uses need a probability, not a label: a threshold chosen by cost, a ranking, a risk score. The models differ in what they have. Logistic regression, KNN and naive Bayes produce a probability (of very different quality); the linear and RBF SVMs produce a distance from the boundary and no probability. In scikit-learn 1.10 `SVC(probability=True)` is deprecated; the replacement is `CalibratedClassifierCV(SVC(), ensemble=False)`, which fits a sigmoid to the SVM's scores by internal 5-fold cross-validation, at the cost of fitting the SVM six times. The program scores the probabilities on held-out rows, mean over 5 splits (log loss and Brier score: lower is better; "sure and wrong" is the share of rows where the true class got a probability below 0.05; "exact 0" is the share where it got exactly 0, and "of log loss" is how much of the model's log loss those rows make up):

```python
"""Which models give probabilities you can quote? Log loss and Brier score (both lower is better) on the held-out rows, mean over 5 splits.

The SVMs have no probabilities of their own. In scikit-learn 1.10 `SVC(probability=True)` is deprecated; the replacement is `CalibratedClassifierCV(SVC(), ensemble=False)`, which fits a
sigmoid to the SVM's scores by an internal 5-fold cross-validation, at the cost of fitting the SVM six times.
'sure and wrong' is the share of rows where the model gave the true class a probability below 0.05; 'exact 0' is the share where it gave the true class probability exactly 0, and 'of log loss' is how much of the model's log loss those rows make up.
"""
import time

import numpy as np
import sklearn
from setup_models import split
from sklearn.calibration import CalibratedClassifierCV
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, log_loss
from sklearn.naive_bayes import GaussianNB
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
makers = {
    "logistic regression": lambda: make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)),
    "k-nearest (k=5)": lambda: make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=5)),
    "Gaussian NB": lambda: GaussianNB(),
    "RBF SVM + calibration": lambda: make_pipeline(StandardScaler(), CalibratedClassifierCV(SVC(), ensemble=False)),
}
for name in ("curved", "noisy"):
    runs = {m: [] for m in makers}
    for seed in range(5):
        Xa, Xb, ya, yb = split(name, seed)
        for m, make in makers.items():
            model = make()
            t0 = time.perf_counter()
            model.fit(Xa, ya)
            fit_time = time.perf_counter() - t0
            p = model.predict_proba(Xb)[:, 1]
            true_class_prob = np.where(yb == 1, p, 1 - p)
            per_row = -np.log(np.clip(true_class_prob, np.finfo(float).eps, 1))      # each row's share of the log loss
            zero = true_class_prob == 0                                              # rows where the model gave the true class probability exactly 0
            runs[m].append((log_loss(yb, p), brier_score_loss(yb, p), (true_class_prob < 0.05).mean(), fit_time, zero.mean(), per_row[zero].sum() / per_row.sum()))
    print(f"\n{name}: {len(ya)} rows to fit, {len(yb)} to test")
    print(f"{'model':28s}{'log loss':>10s}{'Brier':>8s}{'sure and wrong':>16s}{'fit ms':>9s}{'exact 0':>9s}{'of log loss':>13s}")
    for m, r in runs.items():
        r = np.array(r)
        print(f"{m:28s}{r[:, 0].mean():10.3f}{r[:, 1].mean():8.3f}{r[:, 2].mean():16.1%}{np.median(r[:, 3]) * 1000:9.1f}{r[:, 4].mean():9.1%}{r[:, 5].mean():13.0%}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0

curved: 2100 rows to fit, 900 to test
model                         log loss   Brier  sure and wrong   fit ms  exact 0  of log loss
logistic regression              0.303   0.095            0.2%      2.9     0.0%           0%
k-nearest (k=5)                  0.655   0.047            1.6%      1.2     1.6%          85%
Gaussian NB                      0.309   0.098            1.0%      0.5     0.0%           0%
RBF SVM + calibration            0.150   0.045            0.7%     97.2     0.0%           0%

noisy: 398 rows to fit, 171 to test
model                         log loss   Brier  sure and wrong   fit ms  exact 0  of log loss
logistic regression              0.327   0.090            0.0%      9.7     0.0%           0%
k-nearest (k=5)                  0.503   0.093            0.6%      0.8     0.6%          32%
Gaussian NB                      0.464   0.063            5.4%      1.5     0.0%           0%
RBF SVM + calibration            0.305   0.077            0.0%     32.6     0.0%           0%
```

What to notice:

- **The calibrated RBF SVM had the best probabilities on both tables** (log loss 0.150 on curved and 0.305 on noisy), at 97 ms and 33 ms to fit against 3 ms and 10 ms for logistic regression: the bill is six fits.
- **Logistic regression is the best of the models that give probabilities natively on noisy data** (0.327 against 0.464 for Gaussian naive Bayes and 0.503 for KNN) and never "sure and wrong" (0.0%). On the curved table its straight boundary costs it (0.303).
- **Gaussian naive Bayes was "sure and wrong" on 5.4% of the noisy rows,** the over-confidence of the naive Bayes lesson, here made worse by the wrong training labels.
- **KNN's probabilities are coarse** and its log loss is dominated by a few unanimous mistakes (exercise Drill 2).

## 12. Why the Costs Grow as They Do (Advanced)

**Fit.** The scikit-learn SVM guide says the libsvm solver "scales between $O(n_{features} \times n_{samples}^2)$ and $O(n_{features} \times n_{samples}^3)$ depending on how efficiently the libsvm cache is used", and that `LinearSVC` is "much more efficient than its libsvm-based SVC counterpart and can scale almost linearly to millions of samples and/or features". Section 5's exponents, 2.11 for the RBF SVM and 0.67 for the linear one, are consistent with both. The naive Bayes fit is one pass of counting; logistic regression needs an iterative solver but has only $d$ weights.

**Predict.** A kernel model compares the query with each support vector, so the cost per row is proportional to the number of support vectors, which grows with $n$ (predict exponent 0.89). KNN must find the nearest stored rows. The scikit-learn neighbours guide says brute force "grows as $O[DN]$", a ball tree "as approximately $O[D \log(N)]$", and a KD tree is "very fast for low-dimensional ($D < 20$) neighbors searches" but becomes inefficient as $D$ grows. The program measures it on random numbers (where there is no structure for a tree to exploit):

```python
"""Why did k-nearest prediction time stay flat as n grew (section 5)? scikit-learn chooses how to search for neighbours: a tree or brute force.

16,000 training rows and 2,000 query rows of random numbers (only the shape matters here); the median of 3 predictions, in milliseconds.
The documentation says a KD tree is "very fast for low-dimensional (D < 20) neighbors searches" and becomes inefficient as D grows.
"""
import time

import numpy as np
import sklearn
from sklearn.neighbors import KNeighborsClassifier

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
rng = np.random.default_rng(0)
print(f"{'d':>5s}{'brute':>10s}{'kd_tree':>10s}{'ball_tree':>11s}{'auto':>9s}   (query milliseconds)")
for d in (2, 8, 20, 80, 320):
    X = rng.normal(size=(16000, d))
    y = (X[:, 0] > 0).astype(int)
    Q = rng.normal(size=(2000, d))
    row = []
    for algorithm in ("brute", "kd_tree", "ball_tree", "auto"):
        model = KNeighborsClassifier(n_neighbors=5, algorithm=algorithm).fit(X, y)
        times = []
        for _ in range(3):
            t0 = time.perf_counter()
            model.predict(Q)
            times.append(time.perf_counter() - t0)
        row.append(np.median(times) * 1000)
    print(f"{d:5d}" + "".join(f"{v:{w}.1f}" for v, w in zip(row, (10, 10, 11, 9))))
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0; machine-dependent times):**

```text
numpy 2.6.0  scikit-learn 1.10.0
    d     brute   kd_tree  ball_tree     auto   (query milliseconds)
    2      10.5       2.7       16.4      2.3
    8      10.9      41.1      193.5     38.6
   20      13.4     402.6      371.0     13.6
   80      23.7    1884.3     1580.9     27.4
  320      66.9   15124.4    14658.0     63.6
```

What to notice:

- **The tree wins only at very low dimensions:** at 2 columns the KD tree took 2.7 ms against 10.5 ms for brute force; at 8 columns it was already slower (41.1 against 10.9 ms) and at 20 columns 402.6 against 13.4 ms.
- **`algorithm='auto'` followed the best choice** at each of these sizes (2.3 ms at 2 columns, 13.6 at 20) except 8 columns, where it picked the tree (38.6 ms against 10.9 for brute force) on this unstructured data. Real tables usually have structure that lets a tree prune, and the documentation's D < 20 is a rule of thumb, not a guarantee.
- **So the "flat" KNN predict time of section 5 is not a law:** it is a result for 8 columns of structured data. Measure on yours.

## Cheat Sheet

> [!cheatsheet] Choosing among linear models, KNN, naive Bayes and SVM
> ### The moves
> - `make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000))`: the baseline; `KNeighborsClassifier(n_neighbors=5)`, `SVC()`, `LinearSVC()` go behind the same scaler
> - `GaussianNB()` for measured numbers, `MultinomialNB()` for counts (no scaler for the first)
> - One `train_test_split(..., stratify=y, random_state=seed)` for every model; repeat over several seeds and report the mean and the spread
> - `time.perf_counter()` around `fit` and `predict`, the median of several runs
> - `CalibratedClassifierCV(SVC(), ensemble=False)` for SVM probabilities (1.10 deprecates `probability=True`)
>
> ### Decide
> - Straight boundary, or readable weights, or a tiny fast model: logistic regression.
> - Curved boundary and up to about 10,000 rows: RBF SVM. Tens of thousands of rows: KNN (or approximate the kernel).
> - Wrong labels or many useless columns: Gaussian naive Bayes, or tune k and C upwards.
> - A gap smaller than the spread over splits is a tie: choose by cost, readability and probabilities.
>
> ### Numbers worth remembering
> - Curved table: RBF SVM 0.940, KNN 0.937, linear models 0.862 to 0.866 (spread 0.007).
> - Large table (35,000 training rows): RBF SVM 0.908 (fit 6.4 s, predict 8.8 s for 15,000 rows), KNN 0.900 (13 ms, 184 ms), linear 0.806.
> - Scaling gain on raw breast-cancer columns: RBF SVM +0.053, KNN +0.030, logistic +0.020.
> - Noise columns (1,000 rows, 1,280 columns): KNN 0.563, RBF SVM 0.786, Gaussian NB 0.868.
> - 20% wrong labels: Gaussian NB -0.004, RBF SVM -0.018, logistic -0.041, KNN -0.065.
> - RBF SVM fit exponent 2.11; logistic 0.28.
>
> ### Traps
> - Models compared on different splits, or one split only.
> - A ranking read inside the spread.
> - No scaler before KNN or an SVM (RBF SVM: 0.916 raw against 0.969 scaled).
> - Accuracy reported without fit time, predict time and model size.
> - An SVM's distance read as a probability.
>
> ### Before you ship
> - [ ] The same split and pipeline for every model, several seeds.
> - [ ] Accuracy or AUC with its spread, next to fit time, predict time and size.
> - [ ] The two or three survivors tuned by cross-validation on the training rows only.
> - [ ] Probabilities measured (log loss, reliability) if they are quoted.

## Further Reading and Sources

- [scikit-learn user guide: Support Vector Machines](https://scikit-learn.org/stable/modules/svm.html): the complexity paragraph quoted in sections 5 and 12 (between $n^2$ and $n^3$ times the number of columns, `LinearSVC` "almost linearly") and the statement that SVMs are not scale invariant (section 4).
- [scikit-learn user guide: Nearest Neighbors](https://scikit-learn.org/stable/modules/neighbors.html): the choice of neighbours algorithm, with the costs of brute force, ball tree and KD tree, and the D < 20 remark (section 12).
- [scikit-learn user guide: Naive Bayes](https://scikit-learn.org/stable/modules/naive_bayes.html): "a decent classifier ... a bad estimator", the statement behind the probability results of section 11.
- [scikit-learn: choosing the right estimator](https://scikit-learn.org/stable/machine_learning_map.html): the library's own flowchart for the same question, to compare with the tree of section 3.
- [scikit-learn toy datasets](https://scikit-learn.org/stable/datasets/toy_dataset.html): the digits, breast-cancer and wine data used here (357 images are the 3s and 8s of its 1,797).
- [scikit-learn generated datasets](https://scikit-learn.org/stable/datasets/sample_generators.html): `make_classification` and `make_moons`, the two generators behind the large and curved tables.

## Next

Continue to **[Capstone: Credit Risk and a Fraud Baseline](../09-capstone-credit-risk-and-fraud-baseline/README.md)**, which puts a baseline through the same discipline (one split, a spread, a threshold chosen by cost) on a realistic problem.

[← Previous Module](../08-the-kernel-trick-and-rbf-svms/README.md) | [Track Overview](../README.md) | [Next Module →](../09-capstone-credit-risk-and-fraud-baseline/README.md)
