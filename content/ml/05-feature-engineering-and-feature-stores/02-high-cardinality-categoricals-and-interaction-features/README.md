# High-Cardinality Categoricals and Interaction Features

## What You Will Learn

- Target-encode a column with thousands of values by hand, with smoothing, and measure the leak that appears when the encoder sees the label of the row it is encoding (0.82 cross-validated AUC on a column that carries no information, against a true 0.59).
- Choose between one-hot, frequency, hashing, rare-value grouping and target encoding for a long-tail column, with the number of columns and the test AUC of each side by side.
- Build an interaction feature (a product, a ratio, a crossed categorical) and measure the gain on data where the interaction really exists, for a linear model and for trees.

## Before You Start

- [Track 01, Module 02: Train, Validation and Test Splits and Data Leakage](../../01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md) and [Module 03: Cross-Validation](../../01-ml-foundations-and-evaluation/03-cross-validation-k-fold-stratified-and-time-based/README.md) for what a split and a fold are.
- [Categorical encoding: one-hot, ordinal and target encoding](../02-categorical-encoding-onehot-ordinal-and-target-encoding/README.md) for the three basic encodings. This lesson is about the case where a column has too many values for them.
- [Scikit-learn pipelines and ColumnTransformer](../05-sklearn-pipelines-and-column-transformers/README.md) for why every step that learns from data lives inside one pipeline. Section 8 uses it.
- [Evaluation metrics](../../01-ml-foundations-and-evaluation/05-evaluation-metrics-regression-and-classification/README.md) for AUC (the area under the ROC curve: 0.5 is a coin flip, 1.0 is perfect ranking) and R-squared.
- Only for the interaction sections: [logistic regression](../../03-linear-models-and-svm/04-logistic-regression-and-odds-ratios/README.md) and [decision trees](../../04-decision-trees-and-gradient-boosting/00-decision-trees-gini-entropy-and-information-gain/README.md).
- You need to read short Python programs with pandas and scikit-learn. The first and fourth programs use the standard library only.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---:|---|
| Core | In 60 Seconds, Why This Matters, and sections 1 to 4 | about 15 minutes | Smooth a target encoding by hand, see why it must be learned without the row's own label, and see an interaction that no single column shows |
| Hands-on | 5 to 10 and the Practice block | about 17 minutes of reading, plus the programs and exercises | Compare six encodings on one table, tune the smoothing, hash, put the encoder in a pipeline and serve it, add interaction features and avoid the common mistakes |
| Advanced | 11 to 13 and the advanced practice | optional, about 5 minutes | Say honestly what an embedding is, work out how many hash buckets a column needs, and explain why the training column and the served column differ on purpose |

Reading time counts the prose at 210 words a minute (the figure the site uses), with code and its output left out; running the programs and doing the practice takes longer.

## In 60 Seconds

A column such as a ZIP code, a customer id or a product code can have thousands of values, and most of them appear in only a few rows. One-hot encoding gives every value its own 0/1 column, which is wide, slow to store and learns each rare value from a handful of rows. Cheaper options exist: count how often a value appears, group the rare values, hash the values into a fixed number of buckets, or replace each value by a **smoothed average of the label** (target encoding). That last one is strong and dangerous: if a row is encoded with an average that includes its own label, the model learns the answer from the column and the score is fiction. The fix is to encode every training row from the other folds only, inside the cross-validation. The number that tells you it worked is agreement: 0.6992 cross-validated against 0.7027 on test rows for the encoder fitted inside the folds, against 0.7818 for the same encoder fitted on all the rows first.

| Encoding of the ZIP code (constructed table, 1,367 values) | Columns | Test AUC |
|---|---:|---:|
| numbers only (no ZIP code) | 0 | 0.5994 |
| one-hot | 1,367 | 0.7058 |
| frequency (log count) | 1 | 0.6307 |
| rare ZIP codes grouped, then one-hot | 65 | 0.6691 |
| hashed into 256 buckets, then one-hot | 256 | 0.6711 |
| target encoding, smoothed, in folds | 1 | 0.7027 |

![A bar chart on a log scale of orders per ZIP code, sorted. A few ZIP codes have hundreds of orders; 753 of 1,367 have three or fewer and are shaded amber.](images/long-tail-of-zip-codes.svg)

*The shape of a high-cardinality column: a few busy values and a long tail of rare ones.*

> [!TIP]
> **The Golden Rule of High-Cardinality Encoding:** **Any encoding that uses the label is part of the model. Fit it on the training rows of each fold only, encode the training rows from other folds so that no row sees its own label, and give a value that was never seen the overall rate.** Smoothing makes the numbers calmer; it does not remove the leak.

---

## Why This Matters (Core)

A constructed scenario, not a documented incident: a team builds a model of late deliveries. The table has a ZIP code, a customer id and a product code. Someone one-hot encodes all three and the training script slows down and its file grows. A second person replaces each value with the late rate of its rows, computed once on the whole table, and the cross-validated score jumps. Both changes are reasonable-looking. The first wastes memory and gives rare values weights learned from one or two rows; the second reports a score that will not survive the first week in service.

The scikit-learn user guide states the use case in one sentence: target encoding "is useful with categorical features with high cardinality, where one-hot encoding would inflate the feature space making it more expensive for a downstream model to process. A classical example of high cardinality categories are location based such as zip code or region." It states the danger just as plainly: `fit_transform` "internally relies on a cross fitting scheme to prevent target information from leaking into the train-time representation, especially for non-informative high-cardinality categorical variables (features with many unique categories where each category appears only a few times)". Section 3 measures that sentence.

The second half of the lesson is about **interactions**: a feature built from two columns together, such as their product, their ratio or the pair of two categories. A linear model only adds up its columns, so an effect that lives in the pair is invisible to it until you build the column. A tree model can find some of these on its own, at a price in data that Section 9 measures.

Every table in this lesson is **synthetic**: generated from a seed with invented numbers, so that each figure can be reproduced and none of it describes a real delivery service.

---

## 1. By Hand: Three ZIP Codes and a Smoothed Mean (Core)

**The problem.** A delivery service wants to know whether an order will arrive late. The ZIP code might matter. We want one number per ZIP code that says how late its orders tend to be. Eight constructed orders (1 means late):

| Order | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| ZIP code | A | A | A | A | B | B | B | C |
| Late | 1 | 1 | 0 | 1 | 0 | 0 | 1 | 1 |

The obvious number is the average of the label for each ZIP code: A is late 3 times in 4, B once in 3, C once in 1. ZIP code C says 1.0 on the strength of one order. Smoothing fixes that by starting every ZIP code with a few imaginary orders at the overall rate:

$$\text{enc}_c = \frac{s_c + m\,p}{n_c + m}$$

| Symbol | Meaning | Here |
|---|---|---|
| $c$ | one ZIP code | A, B or C |
| $n_c$ | orders from that ZIP code | A has 4, B has 3, C has 1 |
| $s_c$ | late orders from that ZIP code | A has 3, B has 1, C has 1 |
| $p$ | the overall late rate of all orders | $5/8 = 0.625$ |
| $m$ | the smoothing weight: how many imaginary orders at rate $p$ every ZIP code starts with | 2 (chosen) |
| $\text{enc}_c$ | the number the model will see for that ZIP code | the answer |

Substitute for ZIP code A: $(3 + 2 \times 0.625) / (4 + 2) = 4.25 / 6 = 0.708$. For B: $(1 + 1.25) / (3 + 2) = 0.45$. For C: $(1 + 1.25) / (1 + 2) = 0.75$. The raw 1.0 of C has been pulled down to 0.75, and the raw 0.75 of A only to 0.708, because A has four real orders to outvote the two imaginary ones.

Questions to work through before you read on:

- **What does $m$ mean in the units of the problem?** Orders. A ZIP code needs about $m$ real orders before its own mean counts as much as the overall rate. With $n_c = m$ the two weigh the same.
- **What does a ZIP code with no orders get?** $n_c = 0$ gives $\text{enc}_c = p$, the overall rate. That is the right answer for a ZIP code the model has never seen.
- **What happens at $m = 0$?** The raw mean, and a ZIP code with one order gets 0 or 1.
- **Is there still a leak?** Yes, and it is the main point of this lesson. Row 7 is the only order from ZIP code C. Its encoding uses its own label. The program shows that, and the repair, on the same eight rows.

```python
"""Target encoding by hand: eight orders, three ZIP codes, and eight customers who each ordered once.

Standard library only, so it runs in the page. The table is constructed (invented orders, label 1 = arrived late).
"""
M = 2  # the smoothing weight: how many "imaginary orders at the overall rate" every ZIP code starts with

orders = [("A", 1), ("A", 1), ("A", 0), ("A", 1), ("B", 0), ("B", 0), ("B", 1), ("C", 1)]
rate = sum(late for _, late in orders) / len(orders)
print(f"overall late rate: {rate}")


def encode(rows, m=M):
    """For each ZIP code in rows: (orders, late orders, raw mean, smoothed mean). The rate is the one of THESE rows."""
    prior = sum(late for _, late in rows) / len(rows)
    table = {}
    for z in sorted({z for z, _ in rows}):
        labels = [late for zz, late in rows if zz == z]
        n, s = len(labels), sum(labels)
        table[z] = (n, s, s / n, (s + m * prior) / (n + m))
    return prior, table


prior, table = encode(orders)
print("\nZIP  orders  late  raw mean  smoothed mean (m=2)")
for z, (n, s, raw, smooth) in table.items():
    print(f"{z}    {n}       {s}     {raw:.3f}     {smooth:.3f}")

# The leak. Encode every row from ALL rows, including its own label.
print("\nnaive: each row gets the mean of its ZIP, its own label included")
for i, (z, late) in enumerate(orders):
    print(f"  row {i}: ZIP {z}, late {late}, encoded {table[z][2]:.3f}")

# The fix. Cut the rows into two folds; encode each fold from the OTHER fold only.
print("\ninside folds: each row is encoded from the other fold, never from itself")
folds = [[0, 2, 4, 6], [1, 3, 5, 7]]
for k, held in enumerate(folds):
    rest = [orders[i] for i in range(len(orders)) if i not in held]
    p, t = encode(rest)
    for i in held:
        z, late = orders[i]
        value = t[z][3] if z in t else p      # a ZIP the other fold never saw gets the overall rate
        print(f"  fold {k}: row {i}, ZIP {z}, late {late}, encoded {value:.3f}" + ("" if z in t else "  (unseen: overall rate)"))

# Why it matters most for an id: eight customers, one order each.
customers = [(f"c{i}", late) for i, (_, late) in enumerate(orders)]
naive = {c: late for c, late in customers}                       # mean of one row is the row itself
right = sum(1 for c, late in customers if (naive[c] >= 0.5) == bool(late))
print(f"\nnaive customer encoding equals the label: {right} of {len(customers)} rows 'predicted' with no information at all")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
overall late rate: 0.625

ZIP  orders  late  raw mean  smoothed mean (m=2)
A    4       3     0.750     0.708
B    3       1     0.333     0.450
C    1       1     1.000     0.750

naive: each row gets the mean of its ZIP, its own label included
  row 0: ZIP A, late 1, encoded 0.750
  row 1: ZIP A, late 1, encoded 0.750
  row 2: ZIP A, late 0, encoded 0.750
  row 3: ZIP A, late 1, encoded 0.750
  row 4: ZIP B, late 0, encoded 0.333
  row 5: ZIP B, late 0, encoded 0.333
  row 6: ZIP B, late 1, encoded 0.333
  row 7: ZIP C, late 1, encoded 1.000

inside folds: each row is encoded from the other fold, never from itself
  fold 0: row 0, ZIP A, late 1, encoded 0.875
  fold 0: row 2, ZIP A, late 0, encoded 0.875
  fold 0: row 4, ZIP B, late 0, encoded 0.500
  fold 0: row 6, ZIP B, late 1, encoded 0.500
  fold 1: row 1, ZIP A, late 1, encoded 0.500
  fold 1: row 3, ZIP A, late 1, encoded 0.500
  fold 1: row 5, ZIP B, late 0, encoded 0.500
  fold 1: row 7, ZIP C, late 1, encoded 0.500  (unseen: overall rate)

naive customer encoding equals the label: 8 of 8 rows 'predicted' with no information at all
```

What to notice:

- **The table matches the hand work.** 0.708, 0.450 and 0.750.
- **The naive encoding contains the answer.** Row 7 is encoded as 1.000 and its label is 1. For a ZIP code with one order the encoding is the label.
- **Inside folds, no row is encoded from itself.** Row 7 is the only order of ZIP code C, so when its fold is encoded from the other fold, C is unseen and gets the overall rate of that other fold, 0.500. The ZIP codes that were seen get smoothed means from other rows only.
- **The customer id is the extreme case.** With eight customers who each ordered once, the naive encoding of the customer is the label itself: 8 of 8 rows "predicted" from a column that carries no information at all.

---

## 2. A Long Tail: What One-Hot Costs (Core)

Here is the table the rest of the lesson uses. It is built by a program you can save as `orders.py`: 12,000 constructed delivery orders with a ZIP code (1,500 possible values, busy ones and rare ones), a customer id that has **no effect** on the outcome by construction, and two numbers. Lateness depends on the weight and distance of the order, and the ZIP code adds its own hidden effect.

```python
"""orders.py: a constructed table of delivery orders with two high-cardinality columns, a ZIP code and a customer id.

SYNTHETIC: generated from a seed with invented numbers. It says nothing about any real delivery service.
The outcome (late = 1) depends on the order (weight, distance) and on the ZIP code through a hidden effect per ZIP.
The customer id has NO effect on the outcome: it is a column of pure labels, so any skill a model finds in it is a leak.
ZIP codes follow a long tail: a few busy ones (the first 30 are also a little later, as busy areas can be) and many quiet ones.
"""
import numpy as np
import pandas as pd

N_ZIPS = 1500
N_CUSTOMERS = 3000


def make_orders(n=12000, seed=0):
    rng = np.random.default_rng(seed)
    zip_ids = np.array([f"Z{i:04d}" for i in range(N_ZIPS)])
    busy = 1.0 / np.arange(1, N_ZIPS + 1) ** 0.8                  # a few busy ZIP codes, a long tail of quiet ones
    zip_code = rng.choice(zip_ids, n, p=busy / busy.sum())
    effect = np.random.default_rng(99).normal(0, 0.9, N_ZIPS)     # the hidden effect of each ZIP code: the same in every call
    effect[:30] += 0.8                                            # the busiest 30 are later than average
    effect_of = dict(zip(zip_ids, effect))
    customer = rng.choice([f"C{i:04d}" for i in range(N_CUSTOMERS)], n)   # no effect on the outcome
    weight = rng.gamma(2.0, 2.0, n).round(1)
    distance = rng.gamma(3.0, 4.0, n).round(1)
    logit = -1.4 + 0.10 * weight + 0.04 * distance + np.array([effect_of[z] for z in zip_code])
    late = (rng.random(n) < 1 / (1 + np.exp(-logit))).astype(int)
    table = pd.DataFrame({"zip": zip_code, "customer": customer, "weight_kg": weight, "distance_km": distance})
    return table, pd.Series(late, name="late")


if __name__ == "__main__":
    X, y = make_orders()
    print(X.head(5).to_string())
    counts = X["zip"].value_counts()
    print("\nrows:", len(X), " late:", round(y.mean(), 3))
    print("distinct ZIP codes:", X["zip"].nunique(), " distinct customers:", X["customer"].nunique())
    print("rows of the busiest ZIP:", counts.iloc[0], " median rows per ZIP:", int(counts.median()))
    print("ZIP codes with 5 rows or fewer:", int((counts <= 5).sum()), "=", round(float((counts <= 5).mean()), 3), "of all ZIP codes")
```

**Observed output of `python orders.py` (pandas 3.1.2, numpy 2.6.0):**

```text
     zip customer  weight_kg  distance_km
0  Z0273    C0092        2.2          9.7
1  Z0019    C1472        3.6         20.2
2  Z0000    C2554        2.9         15.6
3  Z0000    C1648        4.0         13.8
4  Z0671    C0552        2.4          5.4

rows: 12000  late: 0.456
distinct ZIP codes: 1436  distinct customers: 2949
rows of the busiest ZIP: 719  median rows per ZIP: 4
ZIP codes with 5 rows or fewer: 936 = 0.652 of all ZIP codes
```

Of 1,436 ZIP codes that occur, 936 (65%) have five orders or fewer. That is what real location, product and user columns tend to look like. Now the cost of one-hot encoding, on a split of 9,000 training orders and 3,000 test orders:

```python
"""What one-hot encoding a ZIP code costs, measured on the constructed orders table."""
import numpy as np
import scipy.sparse as sp
import sklearn
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder

from scoring import auc, split

print("scikit-learn", sklearn.__version__, " numpy", np.__version__)
X_train, X_test, y_train, y_test = split()
counts = X_train["zip"].value_counts()

onehot = OneHotEncoder(handle_unknown="ignore")
F_train, F_test = onehot.fit_transform(X_train[["zip"]]), onehot.transform(X_test[["zip"]])
print(f"\ntraining rows {len(X_train)}, distinct ZIP codes in them {len(counts)}")
print(f"one-hot width: {F_train.shape[1]} columns for {F_train.shape[0]} rows")
sparse_bytes = F_train.data.nbytes + F_train.indices.nbytes + F_train.indptr.nbytes
print(f"as a dense float64 array: {F_train.shape[0] * F_train.shape[1] * 8 / 1e6:.1f} MB; sparse: {sparse_bytes / 1e6:.2f} MB")
print(f"coefficients the model must store for the ZIP code: {F_train.shape[1]}, for the two numbers: 2")

print("\nhow thin the tail is")
print(f"ZIP codes seen in 3 or fewer training rows: {int((counts <= 3).sum())} of {len(counts)}")
print(f"training rows that belong to those ZIP codes: {int(counts[counts <= 3].sum())} of {len(X_train)}")
unseen = ~X_test["zip"].isin(counts.index)
print(f"test rows whose ZIP code the model never saw: {int(unseen.sum())} of {len(X_test)} ({unseen.mean():.1%})")

print("\nlogistic regression: training AUC, test AUC")
print("  numbers only      :", auc(None, None, X_train, X_test, y_train, y_test))
print("  numbers + one-hot :", auc(F_train, F_test, X_train, X_test, y_train, y_test))

print("\na gradient-boosted tree with its own categorical support")
codes = OrdinalEncoder().fit_transform(X_train[["zip"]])
try:
    HistGradientBoostingClassifier(categorical_features=[0]).fit(codes, y_train)
    print("  fitted")
except ValueError as error:
    print("  ValueError:", " ".join(str(error).split())[:150])
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, numpy 2.6.0):**

```text
scikit-learn 1.10.0  numpy 2.6.0

training rows 9000, distinct ZIP codes in them 1367
one-hot width: 1367 columns for 9000 rows
as a dense float64 array: 98.4 MB; sparse: 0.14 MB
coefficients the model must store for the ZIP code: 1367, for the two numbers: 2

how thin the tail is
ZIP codes seen in 3 or fewer training rows: 753 of 1367
training rows that belong to those ZIP codes: 1471 of 9000
test rows whose ZIP code the model never saw: 103 of 3000 (3.4%)

logistic regression: training AUC, test AUC
  numbers only      : (0.588, 0.5994)
  numbers + one-hot : (0.7946, 0.7058)

a gradient-boosted tree with its own categorical support
  ValueError: Categorical feature at index 0 is expected to have a cardinality <= 255 but actually has a cardinality of 1367.
```

What to notice:

- **One-hot is not wrong.** The test AUC went from 0.5994 (the two numbers alone) to 0.7058 with the ZIP code one-hot encoded. A linear model can learn from that table.
- **It is wide and mostly empty.** 1,367 columns for 9,000 rows. As a dense array that is 98.4 MB; stored sparse it is 0.14 MB, which is why scikit-learn returns a sparse matrix. The model stores 1,367 coefficients for one column of the table.
- **The tail is thin.** 753 of the 1,367 ZIP codes have three orders or fewer in the training rows. Each of them gets a weight learned from one to three labels. The training AUC is 0.7946 and the test AUC 0.7058: part of that gap is the model memorising the rare ZIP codes.
- **New values arrive.** 103 of the 3,000 test orders (3.4%) come from a ZIP code that was not in the training rows. One-hot with `handle_unknown="ignore"` writes zeros for them, which is a defensible answer but not a learned one.
- **Some models cannot take it at all.** scikit-learn's histogram gradient boosting has native categorical support, with a limit of 255 values per column. The 1,367 values stopped it with the error shown.

The problem is therefore not that one-hot fails, but that it is expensive, it learns rare values badly, and it does not scale to ids with millions of values. The next sections look at what to do instead.

---

## 3. The Leak, Measured (Core)

A target encoding replaces a value by the smoothed mean of the label for that value. The program below measures what happens when you compute that mean on all the rows first and then cross-validate, and when you compute it inside each fold. It does this for two columns: the ZIP code, which has a real effect, and the customer id, which has none. Any skill a model finds in the customer id is a leak by construction.

![A dot plot with two rows. For the customer id, encoding from all rows first gives a cross-validated AUC of 0.82 while inside the folds and on the test rows it is about 0.59. For the ZIP code the figures are 0.78 against 0.70.](images/leak-measured.svg)

*Red: the encoder was fitted on every row before cross-validating. Blue: it was fitted inside the folds. The black diamond is the test rows, the truth.*

```python
"""Measure the target-encoding leak: the same encoder fitted on all rows, and fitted inside folds.

Two columns: ZIP (it carries a real effect) and customer (it carries none, so any skill found in it is a leak).
Five-fold cross-validation on the 9,000 training rows, then the truth: fit on all of them and score the 3,000 test rows.
"""
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold
from sklearn.preprocessing import StandardScaler

from encoders import apply_target_encoding, fit_target_encoding, target_encode_in_folds
from scoring import NUMBERS, auc, split

X_train, X_test, y_train, y_test = split()
M = 10


def cv_auc(column, honest):
    """Mean AUC over five validation folds. honest=False encodes the training rows from ALL rows first, then cross-validates."""
    scores = []
    folds = StratifiedKFold(5, shuffle=True, random_state=0)
    if not honest:
        prior, table = fit_target_encoding(X_train[column], y_train, M)           # fitted on every row, validation rows included
        encoded = apply_target_encoding(X_train[column], prior, table)
    for learn, check in folds.split(X_train, y_train):
        a, b = X_train.iloc[learn], X_train.iloc[check]
        if honest:                                                               # fitted inside the fold: validation rows are never looked at
            prior, table = fit_target_encoding(a[column], y_train.iloc[learn], M)
            Fa = target_encode_in_folds(a[column], y_train.iloc[learn], M)
            Fb = apply_target_encoding(b[column], prior, table)
        else:
            Fa, Fb = encoded[learn], encoded[check]
        scaler = StandardScaler().fit(np.c_[a[NUMBERS], Fa])
        model = LogisticRegression(max_iter=1000).fit(scaler.transform(np.c_[a[NUMBERS], Fa]), y_train.iloc[learn])
        scores.append(roc_auc_score(y_train.iloc[check], model.predict_proba(scaler.transform(np.c_[b[NUMBERS], Fb]))[:, 1]))
    return float(np.mean(scores))


print("numbers only, test AUC:", auc(None, None, X_train, X_test, y_train, y_test)[1])
print(f"\n{'column':<10}{'encoded from all rows first':>30}{'encoded inside the folds':>27}{'test rows (the truth)':>24}")
for column in ("zip", "customer"):
    prior, table = fit_target_encoding(X_train[column], y_train, M)
    truth = auc(target_encode_in_folds(X_train[column], y_train, M)[:, None], apply_target_encoding(X_test[column], prior, table)[:, None],
                X_train, X_test, y_train, y_test)[1]
    print(f"{column:<10}{cv_auc(column, False):>30.4f}{cv_auc(column, True):>27.4f}{truth:>24.4f}")

# A second, quieter damage: encode the TRAINING rows from themselves, then score honestly on the test rows.
print("\ntest AUC when the training rows are encoded from their own labels (the test rows are encoded honestly)")
for column in ("zip", "customer"):
    prior, table = fit_target_encoding(X_train[column], y_train, M)
    in_sample = apply_target_encoding(X_train[column], prior, table)[:, None]
    in_folds = target_encode_in_folds(X_train[column], y_train, M)[:, None]
    test_side = apply_target_encoding(X_test[column], prior, table)[:, None]
    print(f"  {column:<9} own labels included: {auc(in_sample, test_side, X_train, X_test, y_train, y_test)[1]:.4f}   "
          f"other folds only: {auc(in_folds, test_side, X_train, X_test, y_train, y_test)[1]:.4f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numbers only, test AUC: 0.5994

column       encoded from all rows first   encoded inside the folds   test rows (the truth)
zip                               0.7818                     0.6992                  0.7027
customer                          0.8201                     0.5878                  0.5970

test AUC when the training rows are encoded from their own labels (the test rows are encoded honestly)
  zip       own labels included: 0.6999   other folds only: 0.7027
  customer  own labels included: 0.5056   other folds only: 0.5970
```

What to notice:

- **The customer id carries no information, and the leaky score says 0.8201.** Encoded from all rows first, the cross-validated AUC is 0.8201. Inside the folds it is 0.5878, and the test rows give 0.5970, which is the 0.5994 of the two numbers alone. The truth is "this column adds nothing".
- **The ZIP code leaks too, less visibly.** The real effect is worth about 0.70 (0.6992 inside the folds, 0.7027 on test rows), and encoding first reports 0.7818. A leak on top of a real signal is harder to spot, because the leaky score is plausible.
- **Agreement is the check.** The honest cross-validation and the test rows agree to within 0.004 for both columns. The leaky number is the one that disagrees with the test rows.
- **There is a second, quieter damage.** In the last block the test rows are encoded honestly, but the training rows are encoded from their own labels. For the customer id the model then learns to trust a column that is a copy of the label on the training rows, and the test AUC falls to 0.5056, below the 0.5970 it reached when the training rows were encoded from other folds. For the ZIP code the loss is small (0.6999 against 0.7027) because the signal is real.
- **Smoothing is not the cure.** Section 6 shows that a larger $m$ does not remove the 0.82.

(The program fixes the smoothing weight at `M = 10`, a value Section 6 justifies.)

**Predict, run, explain.**

1. **Predict.** Change `M = 10` to `M = 1000` in the program. Will the leaky cross-validated AUC for the customer id stay near 0.82, drop to 0.6 or drop to 0.5?
2. **Run it.** (Section 6 prints the same experiment for $m$ = 1, 10, 100 and 1000.)
3. **Explain** what stays in the encoding when $m$ is large.

<details>
<summary>Check your prediction</summary>

It stays above 0.81. The run in Section 6 prints 0.8132 for $m = 100$ and 0.8122 for $m = 1000$. A big $m$ makes every encoding close to the overall rate, but the ranking is still decided by each row's own label, and the model standardises the column before it fits, which stretches those small differences back to full size. Smoothing changes how large the numbers are, not whose labels they were computed from.

</details>

---

## 4. An Interaction by Hand (Core)

Now the second half of the lesson. An **interaction** is an effect that lives in two columns together. A linear model sums one weight per column, so it cannot see one. Four constructed groups of 100 orders each, with region and season:

| | summer | winter |
|---|---:|---:|
| north | 20 late of 100 | 80 late of 100 |
| south | 80 late of 100 | 20 late of 100 |

The question is what a model that sees one column at a time can learn. Add up the table: of the 200 north orders, $20 + 80 = 100$ are late, a rate of 0.50. Of the 200 south orders, $80 + 20 = 100$, also 0.50. By season it is 0.50 and 0.50. Neither column alone has the slightest preference for late or on time. But the four cells have rates of 0.20, 0.80, 0.80 and 0.20.

The fix is to build the pair as one column, a **crossed** column with four values (north_summer and so on), and the model can learn one weight per value. The program does the sums:

```python
"""An interaction by hand: two columns that say nothing alone and everything together.

Standard library only. The counts are constructed (invented orders), not measured on anything.
"""
# (region, season): (orders, late orders)
cells = {
    ("north", "summer"): (100, 20),
    ("north", "winter"): (100, 80),
    ("south", "summer"): (100, 80),
    ("south", "winter"): (100, 20),
}


def rate(match):
    orders = sum(n for key, (n, late) in cells.items() if match(key))
    late = sum(late for key, (n, late) in cells.items() if match(key))
    return orders, late, late / orders


print("one column at a time")
for column, index in (("region", 0), ("season", 1)):
    for value in sorted({key[index] for key in cells}):
        n, late, r = rate(lambda key: key[index] == value)
        print(f"  {column} = {value:<7} {n} orders, {late} late, rate {r:.2f}")

print("\nthe two columns together (the crossed column)")
for (region, season), (n, late) in cells.items():
    print(f"  {region}_{season:<7} {n} orders, {late} late, rate {late / n:.2f}")

best_single = max(abs(rate(lambda key: key[i] == v)[2] - 0.5) for i in (0, 1) for v in {key[i] for key in cells})
print(f"\nlargest distance of any single-column rate from 0.50: {best_single:.2f}")
best_cross = max(abs(late / n - 0.5) for n, late in cells.values())
print(f"largest distance of any crossed rate from 0.50:      {best_cross:.2f}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
one column at a time
  region = north   200 orders, 100 late, rate 0.50
  region = south   200 orders, 100 late, rate 0.50
  season = summer  200 orders, 100 late, rate 0.50
  season = winter  200 orders, 100 late, rate 0.50

the two columns together (the crossed column)
  north_summer  100 orders, 20 late, rate 0.20
  north_winter  100 orders, 80 late, rate 0.80
  south_summer  100 orders, 80 late, rate 0.80
  south_winter  100 orders, 20 late, rate 0.20

largest distance of any single-column rate from 0.50: 0.00
largest distance of any crossed rate from 0.50:      0.30
```

What to notice:

- **The marginal rates are all 0.50.** The largest distance of any single-column rate from 0.50 is 0.00, so a model that looks at region and season separately learns nothing.
- **The crossed column separates the groups.** The largest distance is 0.30: rates of 0.20 and 0.80.
- **A product is the same idea for numbers.** For two numeric columns the equivalent of a crossed category is their product or ratio. Section 9 measures a product and a ratio.
- **This is the Core of the lesson.** A smoothed target encoding fitted inside the folds replaces a long-tail column by one safe number, and an interaction feature gives a linear model an effect it cannot build itself. The next sections build the full comparison, tune it, serve it and break it on purpose.

---

## 5. Six Encodings, Side by Side (Hands-on)

Every encoder below is a short function of the training rows. Save them as `encoders.py`, and the one model they are all tried with as `scoring.py`: a logistic regression on the two numeric columns plus whatever the encoder produces, with the same split every time, so only the encoding changes.

```python
"""encoders.py: four ways to turn a ZIP code into numbers, written out so every step can be read.

Each function learns from the TRAINING rows (the first argument) and is applied to any rows (the second). Nothing here looks at test rows.
"""
import hashlib

import numpy as np
import pandas as pd
from sklearn.model_selection import KFold


def frequency_encode(train_col, other_col):
    """How many training rows carried this value, on a log scale. A value never seen in training counts 0."""
    counts = train_col.value_counts()
    return np.log1p(other_col.map(counts).fillna(0).to_numpy())


def group_rare(train_col, other_col, min_count=20, name="other"):
    """Keep a value only if the training rows have at least min_count of it; send all the others to one shared value."""
    counts = train_col.value_counts()
    keep = set(counts[counts >= min_count].index)
    return other_col.where(other_col.isin(keep), name)


def hash_bucket(value, buckets):
    """A stable bucket number. (Python's own hash() of a string changes from one run to the next, so it cannot be saved.)"""
    return int(hashlib.md5(value.encode()).hexdigest(), 16) % buckets


def fit_target_encoding(col, y, m):
    """Learn the overall rate and one smoothed mean per value: (sum of labels + m * overall rate) / (rows + m)."""
    prior = float(y.mean())
    stats = pd.DataFrame({"c": col.to_numpy(), "y": y.to_numpy()}).groupby("c")["y"].agg(["sum", "count"])
    return prior, (stats["sum"] + m * prior) / (stats["count"] + m)


def apply_target_encoding(col, prior, table):
    """Look each value up; a value that was never seen gets the overall rate."""
    return col.map(table).fillna(prior).to_numpy()


def target_encode_in_folds(col, y, m, folds=5, seed=0):
    """Encode the training rows without letting a row see its own label: each fold is encoded from the other folds."""
    out = np.zeros(len(col))
    for learn, encode in KFold(folds, shuffle=True, random_state=seed).split(col):
        prior, table = fit_target_encoding(col.iloc[learn], y.iloc[learn], m)
        out[encode] = apply_target_encoding(col.iloc[encode], prior, table)
    return out
```

```python
"""scoring.py: the one model every encoder is tried with, so only the encoding changes.

A logistic regression on the two numeric columns plus whatever columns the encoder made. The split is fixed: 9,000 rows to learn from, 3,000 to score on.
"""

import numpy as np
import scipy.sparse as sp
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

from orders import make_orders

NUMBERS = ["weight_kg", "distance_km"]


def split(seed=0):
    X, y = make_orders(seed=seed)
    return train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)


def auc(F_train, F_test, X_train, X_test, y_train, y_test):
    """Fit on the training rows and return (training AUC, test AUC). F_* are the encoder's columns (2-D, dense or sparse), or None."""
    scaler = StandardScaler().fit(X_train[NUMBERS])
    A, B = scaler.transform(X_train[NUMBERS]), scaler.transform(X_test[NUMBERS])
    if F_train is not None and sp.issparse(F_train):
        A, B = sp.hstack([A, F_train]).tocsr(), sp.hstack([B, F_test]).tocsr()
    elif F_train is not None:
        extra = StandardScaler().fit(F_train)                  # a dense encoder column is put on the same scale as the numbers
        A, B = np.hstack([A, extra.transform(F_train)]), np.hstack([B, extra.transform(F_test)])
    model = LogisticRegression(max_iter=2000).fit(A, y_train)
    return (round(roc_auc_score(y_train, model.predict_proba(A)[:, 1]), 4),
            round(roc_auc_score(y_test, model.predict_proba(B)[:, 1]), 4))
```

Now the comparison. Frequency encoding replaces a value by the log of its count in the training rows. Rare-value grouping sends every ZIP code with fewer than 20 training orders to a shared value `other` and then one-hot encodes. Hashing sends each ZIP code to one of 64 or 256 buckets. Target encoding uses $m = 10$ with the training rows encoded in folds.

```python
"""The same model with six ways to encode the ZIP code. Only the encoding changes; the split and the model do not."""
import numpy as np
from sklearn.preprocessing import OneHotEncoder

from encoders import (apply_target_encoding, fit_target_encoding, frequency_encode, group_rare, hash_bucket,
                      target_encode_in_folds)
from scoring import auc, split

X_train, X_test, y_train, y_test = split()
rest = (X_train, X_test, y_train, y_test)
rows = []


def report(name, width, F_train, F_test):
    train_auc, test_auc = auc(F_train, F_test, *rest)
    rows.append((name, width, train_auc, test_auc))


report("numbers only", 0, None, None)

onehot = OneHotEncoder(handle_unknown="ignore")
report("one-hot", onehot.fit(X_train[["zip"]]).transform(X_train[["zip"]]).shape[1],
       onehot.transform(X_train[["zip"]]), onehot.transform(X_test[["zip"]]))

report("frequency (log count)", 1, frequency_encode(X_train["zip"], X_train["zip"])[:, None],
       frequency_encode(X_train["zip"], X_test["zip"])[:, None])

grouped_train, grouped_test = group_rare(X_train["zip"], X_train["zip"]), group_rare(X_train["zip"], X_test["zip"])
onehot_g = OneHotEncoder(handle_unknown="ignore").fit(grouped_train.to_frame())
report("rare ZIPs grouped (under 20 rows), one-hot", len(onehot_g.categories_[0]),
       onehot_g.transform(grouped_train.to_frame()), onehot_g.transform(grouped_test.to_frame()))

for buckets in (64, 256):
    hashed = OneHotEncoder(handle_unknown="ignore").fit(
        np.array([[hash_bucket(z, buckets)] for z in X_train["zip"]]))
    report(f"hashed into {buckets} buckets, one-hot", buckets,
           hashed.transform(np.array([[hash_bucket(z, buckets)] for z in X_train["zip"]])),
           hashed.transform(np.array([[hash_bucket(z, buckets)] for z in X_test["zip"]])))

prior, table = fit_target_encoding(X_train["zip"], y_train, m=10)
inside = target_encode_in_folds(X_train["zip"], y_train, m=10)          # the training rows, encoded from the other folds
report("target encoding, smoothed (m=10), in folds", 1, inside[:, None], apply_target_encoding(X_test["zip"], prior, table)[:, None])

print(f"{'encoding':<46}{'columns':>8}{'train AUC':>11}{'test AUC':>10}")
for name, width, train_auc, test_auc in rows:
    print(f"{name:<46}{width:>8}{train_auc:>11.4f}{test_auc:>10.4f}")

# Differences of a few thousandths are noise on 3,000 test rows. Repeat on five freshly generated tables (data seeds 0 to 4).
print("\nfive fresh tables: test AUC of two encodings that look level")
results = {"one-hot": [], "target encoding": []}
for seed in range(5):
    a, b, c, d = split(seed)
    oh = OneHotEncoder(handle_unknown="ignore").fit(a[["zip"]])
    results["one-hot"].append(auc(oh.transform(a[["zip"]]), oh.transform(b[["zip"]]), a, b, c, d)[1])
    prior, table = fit_target_encoding(a["zip"], c, m=10)
    results["target encoding"].append(auc(target_encode_in_folds(a["zip"], c, 10)[:, None], apply_target_encoding(b["zip"], prior, table)[:, None], a, b, c, d)[1])
for name, values in results.items():
    print(f"  {name:<16} mean {np.mean(values):.4f}   lowest {min(values):.4f}   highest {max(values):.4f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
encoding                                       columns  train AUC  test AUC
numbers only                                         0     0.5880    0.5994
one-hot                                           1367     0.7946    0.7058
frequency (log count)                                1     0.6184    0.6307
rare ZIPs grouped (under 20 rows), one-hot          65     0.6737    0.6691
hashed into 64 buckets, one-hot                     64     0.6429    0.6465
hashed into 256 buckets, one-hot                   256     0.6937    0.6711
target encoding, smoothed (m=10), in folds           1     0.6982    0.7027

five fresh tables: test AUC of two encodings that look level
  one-hot          mean 0.7005   lowest 0.6865   highest 0.7079
  target encoding  mean 0.6987   lowest 0.6848   highest 0.7085
```

What to notice:

- **One column of target encoding keeps almost all of what 1,367 one-hot columns give.** 0.7027 against 0.7058 on the test rows. The five-table check at the bottom shows why you should not read the third decimal: across five freshly generated tables one-hot averaged 0.7005 (from 0.6865 to 0.7079) and target encoding 0.6987 (from 0.6848 to 0.7085). They are level.
- **The cheap encodings give less here, and for a reason.** Frequency encoding reached 0.6307. It only helps when how common a value is tells you something about the outcome; in this constructed table the 30 busiest ZIP codes are a little later than the others, so there is a small signal. Grouping the rare ZIP codes (65 columns) reached 0.6691, because the signal in the rare ZIP codes is thrown away.
- **Hashing costs accuracy in proportion to its collisions.** 64 buckets gave 0.6465 and 256 buckets gave 0.6711. Section 7 looks at the collisions.
- **The model here is linear.** Every number above is for a logistic regression. This lesson does not run the same comparison for tree-based models, so treat "which encoding suits a tree" as a question to test on your own data.

---

## 6. Choosing the Smoothing Weight (Hands-on)

The weight $m$ is a setting like any other, and it is chosen by cross-validation, not by taste. The program prints the encoded value of three ZIP codes for three values of $m$, checks the from-scratch table against scikit-learn's `TargetEncoder`, and then scores the test rows for a range of $m$.

![Top: encoded value against the number of orders of a ZIP code whose every order was late, for three values of m. Bottom: test AUC against m, highest between m = 3 and m = 10.](images/smoothing-shrinks.svg)

*A larger $m$ keeps a ZIP code with few orders near the overall rate for longer. Too small and the rare ZIP codes are noise; too large and the signal is gone.*

```python
"""Smoothing: how many imaginary orders at the overall rate should a ZIP code start with? Checked against scikit-learn's TargetEncoder."""
import numpy as np
import pandas as pd
from sklearn.model_selection import KFold
from sklearn.preprocessing import TargetEncoder

from encoders import apply_target_encoding, fit_target_encoding, target_encode_in_folds
from scoring import auc, split

X_train, X_test, y_train, y_test = split()
prior = float(y_train.mean())
print(f"overall late rate in the training rows: {prior:.4f}")

# 1. The formula on three ZIP codes of the table (the busiest, a middle one, one seen twice).
counts = X_train["zip"].value_counts()
busy, middle, rare = counts.index[0], counts.index[100], counts[counts == 2].index[0]
print(f"\n{'ZIP':<8}{'orders':>7}{'raw mean':>10}" + "".join(f"{'m=' + str(m):>9}" for m in (1, 10, 100)))
for z in (busy, middle, rare):
    labels = y_train[X_train["zip"] == z]
    line = f"{z:<8}{len(labels):>7}{labels.mean():>10.3f}"
    for m in (1, 10, 100):
        line += f"{(labels.sum() + m * prior) / (len(labels) + m):>9.3f}"
    print(line)

# 2. Does the from-scratch table agree with scikit-learn? (TargetEncoder.transform on new rows uses the encodings learned from all training rows.)
_, mine = fit_target_encoding(X_train["zip"], y_train, 10)
sk = TargetEncoder(smooth=10, cv=KFold(5, shuffle=True, random_state=0)).fit(X_train[["zip"]], y_train)
theirs = pd.Series(sk.encodings_[0], index=sk.categories_[0])
print(f"\nlargest difference between my table and scikit-learn's encodings_ (m=10): {np.abs(mine.reindex(theirs.index) - theirs).max():.2e}")
print("an unseen ZIP code gets scikit-learn's target_mean_:", round(float(sk.target_mean_), 4), "= the overall rate:", round(prior, 4))

# 3. The test AUC as m grows. m=0 trusts every ZIP code's own mean; a huge m ignores the ZIP code.
print(f"\n{'m':>6}{'test AUC':>10}")
sweep = {}
for m in (0, 1, 3, 10, 30, 100, 300, 1000, 10000):
    p, t = fit_target_encoding(X_train["zip"], y_train, m)
    sweep[m] = auc(target_encode_in_folds(X_train["zip"], y_train, m)[:, None], apply_target_encoding(X_test["zip"], p, t)[:, None],
                   X_train, X_test, y_train, y_test)[1]
    print(f"{m:>6}{sweep[m]:>10.4f}")
auto = TargetEncoder(smooth="auto", cv=KFold(5, shuffle=True, random_state=0)).fit(X_train[["zip"]], y_train)
a_train = auto.fit_transform(X_train[["zip"]], y_train)
print(f"\nscikit-learn smooth='auto': test AUC {auc(a_train, auto.transform(X_test[['zip']]), X_train, X_test, y_train, y_test)[1]:.4f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
overall late rate in the training rows: 0.4558

ZIP      orders  raw mean      m=1     m=10    m=100
Z0000       548     0.578    0.578    0.576    0.560
Z0172        13     0.923    0.890    0.720    0.510
Z0436         2     0.500    0.485    0.463    0.457

largest difference between my table and scikit-learn's encodings_ (m=10): 0.00e+00
an unseen ZIP code gets scikit-learn's target_mean_: 0.4558 = the overall rate: 0.4558

     m  test AUC
     0    0.6901
     1    0.6978
     3    0.7026
    10    0.7027
    30    0.6968
   100    0.6861
   300    0.6757
  1000    0.6672
 10000    0.6393

scikit-learn smooth='auto': test AUC 0.6907
```

What to notice:

- **Smoothing matters most for rare values.** The ZIP code with 548 orders hardly moves (0.578 to 0.576 at $m = 10$); the one with 13 orders, 12 of them late, goes from 0.923 to 0.720; the one with 2 orders barely differs from the overall rate. At $m = 100$ the ZIP code with 13 orders is 0.510, nearly the overall rate 0.456.
- **The hand-written table equals scikit-learn's.** The largest difference between the two sets of encodings is 0.00e+00. The scikit-learn documentation gives the same formula, $S_i = \lambda_i \, n_{iY}/n_i + (1 - \lambda_i)\, n_Y/n$ with $\lambda_i = n_i/(m + n_i)$, which is the formula of Section 1 rewritten. A value never seen gets `target_mean_`, the overall rate.
- **The best $m$ here is between 3 and 10, and the curve is flat near the top.** The test AUC is 0.6901 at $m = 0$, 0.7026 at $m = 3$, 0.7027 at $m = 10$ and falls to 0.6393 at $m = 10{,}000$. Choose it by cross-validation inside the pipeline (the independent exercise does).
- **`smooth="auto"` is another way to choose.** It computes an empirical-Bayes estimate per value from the variance of the label within the value and the global variance. On this table it scored 0.6907, below the best fixed $m$. That is one table and one score; the lesson does not claim it is worse in general.

Does a larger $m$ also shrink the leak of Section 3? The customer id (no effect), encoded from all rows first and inside the folds, for four values of $m$:

```python
"""Does a bigger smoothing weight remove the leak? The customer column (no effect on the outcome), encoded from all rows first, for several m."""
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold
from sklearn.preprocessing import StandardScaler

from encoders import apply_target_encoding, fit_target_encoding, target_encode_in_folds
from scoring import NUMBERS, split

X_train, X_test, y_train, y_test = split()
print(f"{'m':>6}{'encoded from all rows first':>30}{'encoded inside the folds':>27}")
for m in (1, 10, 100, 1000):
    prior, table = fit_target_encoding(X_train["customer"], y_train, m)
    everyone = apply_target_encoding(X_train["customer"], prior, table)
    naive, honest = [], []
    for learn, check in StratifiedKFold(5, shuffle=True, random_state=0).split(X_train, y_train):
        a, b = X_train.iloc[learn], X_train.iloc[check]
        pa, ta = fit_target_encoding(a["customer"], y_train.iloc[learn], m)
        for results, Fa, Fb in ((naive, everyone[learn], everyone[check]),
                                (honest, target_encode_in_folds(a["customer"], y_train.iloc[learn], m), apply_target_encoding(b["customer"], pa, ta))):
            scaler = StandardScaler().fit(np.c_[a[NUMBERS], Fa])
            model = LogisticRegression(max_iter=1000).fit(scaler.transform(np.c_[a[NUMBERS], Fa]), y_train.iloc[learn])
            results.append(roc_auc_score(y_train.iloc[check], model.predict_proba(scaler.transform(np.c_[b[NUMBERS], Fb]))[:, 1]))
    print(f"{m:>6}{np.mean(naive):>30.4f}{np.mean(honest):>27.4f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
     m   encoded from all rows first   encoded inside the folds
     1                        0.8322                     0.5878
    10                        0.8201                     0.5878
   100                        0.8132                     0.5866
  1000                        0.8122                     0.5870
```

The honest column stays at 0.5866 to 0.5878 for every $m$, which is about what the two numbers alone give (0.5994 on the test rows). The leaky column falls only from 0.8322 to 0.8122. **Smoothing does not change whose labels the encoding was computed from.**

**Predict, run, explain.**

1. **Predict.** With $m = 10{,}000$ every ZIP code is within a hair of the overall rate. Will the test AUC fall to the 0.5994 of the numbers alone?
2. **Run it.**
3. **Explain** what you see.

<details>
<summary>Check your prediction</summary>

No: it fell to 0.6393, still above 0.5994. The encoded values differ from one ZIP code to another by tiny amounts, but their order is mostly the order of the raw means, and the program standardises the encoded column before the model, which stretches the tiny differences back to a usable size. A huge $m$ removes most of the information in practice (the AUC fell from 0.7027), and not all of it in principle.

</details>

---

## 7. Hashing: No Table, Some Collisions (Hands-on)

Target encoding stores one number per value. **Feature hashing** stores nothing: it turns each value into a number with a hash function and takes the remainder after dividing by the number of buckets. A new value always has a bucket, and the file has no vocabulary in it. The price is that two values can land in the same bucket (a **collision**), and then the model cannot tell them apart. scikit-learn's `FeatureHasher` "implements feature hashing, aka the hashing trick", using "the signed 32-bit version of Murmurhash3", and its documentation says that "small numbers of features are likely to cause hash collisions, but large numbers will cause larger coefficient dimensions in linear learners". The program below hashes with `hashlib` so that every step is visible.

```python
"""The hashing trick: no table to store, no unseen values, and a price in collisions. Measured on the 1,367 ZIP codes of the training rows."""
import subprocess
import sys

import numpy as np
from sklearn.preprocessing import OneHotEncoder

from encoders import hash_bucket
from scoring import auc, split

X_train, X_test, y_train, y_test = split()
zips = sorted(X_train["zip"].unique())
print("ZIP codes to place:", len(zips))

# Python's built-in hash() of a string is salted per process, so it cannot be used for a feature that must be the same tomorrow.
values = [subprocess.run([sys.executable, "-c", "print(hash('Z0001'))"], capture_output=True, text=True).stdout for _ in range(2)]
print("built-in hash('Z0001') identical in two runs:", values[0] == values[1])
print("md5 bucket of 'Z0001' in 256 buckets, twice:", hash_bucket("Z0001", 256), hash_bucket("Z0001", 256))

print(f"\n{'buckets':>8}{'occupied':>10}{'expected':>10}{'ZIPs sharing a bucket':>23}{'test AUC':>10}")
for buckets in (64, 256, 1024, 4096, 16384):
    owners = {}
    for z in zips:
        owners.setdefault(hash_bucket(z, buckets), []).append(z)
    shared = sum(len(v) for v in owners.values() if len(v) > 1)
    expected = buckets * (1 - (1 - 1 / buckets) ** len(zips))             # the average number of occupied buckets for this many keys
    encoder = OneHotEncoder(handle_unknown="ignore").fit(np.array([[hash_bucket(z, buckets)] for z in X_train["zip"]]))
    F = [encoder.transform(np.array([[hash_bucket(z, buckets)] for z in frame["zip"]])) for frame in (X_train, X_test)]
    print(f"{buckets:>8}{len(owners):>10}{expected:>10.1f}{shared:>23}{auc(F[0], F[1], X_train, X_test, y_train, y_test)[1]:>10.4f}")

# A ZIP code never seen in training still has a bucket. Nothing is stored except the number of buckets and the hash.
print("\na new ZIP code 'Z9999' goes to bucket", hash_bucket("Z9999", 1024), "of 1024")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
ZIP codes to place: 1367
built-in hash('Z0001') identical in two runs: False
md5 bucket of 'Z0001' in 256 buckets, twice: 169 169

 buckets  occupied  expected  ZIPs sharing a bucket  test AUC
      64        64      64.0                   1367    0.6465
     256       255     254.8                   1362    0.6711
    1024       750     754.7                   1012    0.6919
    4096      1156    1162.4                    394    0.7009
   16384      1303    1311.6                    121    0.7049

a new ZIP code 'Z9999' goes to bucket 961 of 1024
```

What to notice:

- **Python's own `hash()` cannot be used.** For a string it was different in two runs of the same program (`False`), so a feature built with it would change meaning between training and serving. `hashlib.md5` gave bucket 169 both times.
- **64 buckets put every one of the 1,367 ZIP codes in a shared bucket.** With 1,367 values and 64 buckets that is certain. With 1,024 buckets 750 are occupied and 1,012 ZIP codes share a bucket with another; with 16,384 buckets 121 do.
- **Accuracy follows the collisions.** The test AUC rises from 0.6465 at 64 buckets to 0.7049 at 16,384, which is close to the 0.7058 of one-hot. But 16,384 columns is more than the 1,367 of the one-hot table: hashing does not save columns here. What it saves is the vocabulary (nothing is stored) and the bookkeeping for new values.
- **The expected number of occupied buckets is a formula.** Section 12 derives it and checks it by simulation.

Use hashing when the column has millions of values, new values appear all the time and you cannot afford a lookup table; do not use it to save columns on a column with a thousand.

---

## 8. Inside a Pipeline, and in Service (Hands-on)

Target encoding is a step that learns from labels, so it goes inside the pipeline, with its columns chosen by name (see the [pipelines lesson](../05-sklearn-pipelines-and-column-transformers/README.md)). scikit-learn's `TargetEncoder` does the cross-fitting itself: "In `fit_transform`, the training data is split into k folds (determined by the `cv` parameter) and each fold is encoded using the encodings learnt using the other k-1 folds." One version note from running this lesson: the `random_state` and `shuffle` arguments of `TargetEncoder` are deprecated (scikit-learn 1.10 warns that they were deprecated in version 1.9), with the message to "pass a cross-validation generator as `cv` argument", so the program passes `cv=KFold(5, shuffle=True, random_state=0)`.

```python
"""Target encoding inside a Pipeline, saved, and asked about a ZIP code it has never seen."""
import io

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import KFold, StratifiedKFold, cross_val_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler, TargetEncoder

from encoders import apply_target_encoding, fit_target_encoding
from scoring import split

print("scikit-learn", sklearn.__version__, " pandas", pd.__version__)
X_train, X_test, y_train, y_test = split()


def build(smooth=10):
    prep = ColumnTransformer([("num", StandardScaler(), ["weight_kg", "distance_km"]),
                              ("zip", TargetEncoder(smooth=smooth, cv=KFold(5, shuffle=True, random_state=0)), ["zip"])])
    return Pipeline([("prep", prep), ("model", LogisticRegression(max_iter=1000))])


pipe = build().fit(X_train, y_train)
print("test AUC of the pipeline:", round(roc_auc_score(y_test, pipe.predict_proba(X_test)[:, 1]), 4))
scores = cross_val_score(build(), X_train, y_train, cv=StratifiedKFold(5, shuffle=True, random_state=0), scoring="roc_auc")
print("5-fold AUC, the encoder refitted inside every fold:", scores.round(3), "mean", scores.mean().round(4))

# fit_transform and fit(...).transform(...) are different on purpose.
encoder = TargetEncoder(smooth=10, cv=KFold(5, shuffle=True, random_state=0))
during_fit = encoder.fit_transform(X_train[["zip"]], y_train)[:, 0]
after_fit = encoder.transform(X_train[["zip"]])[:, 0]
print("\ntraining rows, encoded during fit_transform (other folds) vs transform (all rows)")
print("  correlation with the label:", round(float(np.corrcoef(during_fit, y_train)[0, 1]), 4), "vs", round(float(np.corrcoef(after_fit, y_train)[0, 1]), 4))
print("  identical:", bool(np.allclose(during_fit, after_fit)))

# The hand-written encoder gives the same numbers as scikit-learn's transform.
prior, table = fit_target_encoding(X_train["zip"], y_train, 10)
print("  my encoder equals scikit-learn's transform:", bool(np.allclose(apply_target_encoding(X_train["zip"], prior, table), after_fit)))

# Serving: save one file, load it, ask about a known ZIP code, a rare one and one that never existed in training.
buffer = io.BytesIO()
joblib.dump(pipe, buffer)
buffer.seek(0)
served = joblib.load(buffer)
counts = X_train["zip"].value_counts()
request = pd.DataFrame({"zip": [counts.index[0], counts.index[-1], "Z9999"], "weight_kg": [4.0, 4.0, 4.0], "distance_km": [12.0, 12.0, 12.0]})
request["training rows of this ZIP"] = [int(counts.iloc[0]), int(counts.iloc[-1]), 0]
request["chance late"] = served.predict_proba(request[["zip", "weight_kg", "distance_km"]])[:, 1].round(4)
print("\nthe same order from three ZIP codes")
print(request.to_string(index=False))
print("same answers after save and load:", bool(np.array_equal(pipe.predict_proba(X_test), served.predict_proba(X_test))))
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, pandas 3.1.2):**

```text
scikit-learn 1.10.0  pandas 3.1.2
test AUC of the pipeline: 0.7028
5-fold AUC, the encoder refitted inside every fold: [0.706 0.701 0.72  0.684 0.684] mean 0.6991

training rows, encoded during fit_transform (other folds) vs transform (all rows)
  correlation with the label: 0.3061 vs 0.4502
  identical: False
  my encoder equals scikit-learn's transform: True

the same order from three ZIP codes
  zip  weight_kg  distance_km  training rows of this ZIP  chance late
Z0000        4.0         12.0                        548       0.5850
Z1266        4.0         12.0                          1       0.4902
Z9999        4.0         12.0                          0       0.4242
same answers after save and load: True
```

What to notice:

- **Five-fold cross-validation refits the encoder inside every fold,** and its mean (0.6991) agrees with the test AUC of the pipeline (0.7028).
- **`fit_transform` and `fit(...).transform(...)` give different training columns, on purpose.** The correlation of the encoded column with the label is 0.3061 when the training rows are encoded from the other folds and 0.4502 when they are encoded from all training rows. The second is the leak, and it is what you get if you call `fit` and then `transform` on the training rows. Let the pipeline call `fit_transform`.
- **The hand-written encoder equals scikit-learn's `transform`.** `my encoder equals scikit-learn's transform: True`.
- **A ZIP code the model never saw gets an answer.** The same order, 4 kg over 12 km, gets 0.5850 from the busiest ZIP code (548 training orders), 0.4902 from a ZIP code seen once and 0.4242 from `Z9999`, which never occurred in training and is encoded as the overall rate.
- **The saved file gives the same probabilities** on all 3,000 test rows.

---

## 9. Interactions That Pay (Hands-on)

Three constructed tables, each repeated for 20 seeds. In each, the outcome depends on two columns together.

![Top: held-out R-squared for three constructed numeric tables: a linear model on the raw columns, with the interaction column, and boosted trees on the raw columns. Bottom: AUC for two crossed categorical columns.](images/interaction-gain.svg)

*Grey: a linear model on the raw columns. Blue: the same model with the interaction column added. Amber: trees on the raw columns.*

```python
"""Interactions, measured. Three constructed tables where the answer depends on two columns together.

Each is generated from a seed and repeated for 20 seeds. R-squared (1 is perfect, 0 is no better than the mean) for the two numeric tables, AUC for the categorical one.
Compared: a linear model on the raw columns, the same linear model with the interaction column added, and a tree-based model on the raw columns.
"""
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import r2_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import OneHotEncoder
from sklearn.tree import DecisionTreeClassifier

print("scikit-learn", sklearn.__version__)


def summarise(name, scores):
    print(f"  {name:<46} mean {np.mean(scores):6.3f}   lowest {np.min(scores):6.3f}   highest {np.max(scores):6.3f}")


def numeric_table(make, label):
    """make(rng) -> (raw columns, interaction column, target). Score on a quarter of the rows held out."""
    scores = {"linear, raw columns": [], "linear + interaction column": [], "gradient-boosted trees, raw columns": []}
    for seed in range(20):
        raw, extra, target = make(np.random.default_rng(seed))
        both = np.c_[raw, extra]
        for name, columns, model in (("linear, raw columns", raw, LinearRegression()), ("linear + interaction column", both, LinearRegression()),
                                     ("gradient-boosted trees, raw columns", raw, HistGradientBoostingRegressor(random_state=0))):
            a, b, c, d = train_test_split(columns, target, test_size=0.25, random_state=seed)
            scores[name].append(r2_score(d, model.fit(a, c).predict(b)))
    print(label)
    for name, values in scores.items():
        summarise(name, values)


def product(rng, n=2000):
    x1, x2 = rng.uniform(-1, 1, n), rng.uniform(-1, 1, n)
    return np.c_[x1, x2], x1 * x2, 2 * x1 * x2 + rng.normal(0, 0.1, n)


def ratio(rng, n=2000):
    debt, income = rng.uniform(1, 50, n), rng.uniform(20, 100, n)
    return np.c_[debt, income], debt / income, 10 * debt / income + rng.normal(0, 0.3, n)


numeric_table(product, "1. outcome = 2 * x1 * x2 + noise   (R-squared on held-out rows)")
numeric_table(ratio, "\n2. outcome = 10 * debt / income + noise   (R-squared on held-out rows)")
numeric_table(lambda rng: product(rng, n=100), "\n1b. the table of 1 again, but with only 100 rows   (R-squared on held-out rows)")

# 3. Two categorical columns whose effect only shows in the pair (the table of the by-hand example, at 4,000 orders).
scores = {"logistic, region + season": [], "logistic, region + season + crossed column": [], "tree of depth 1, region + season": [],
          "tree of depth 2, region + season": []}
for seed in range(20):
    rng = np.random.default_rng(seed)
    n = 4000
    region, season = rng.integers(0, 2, n), rng.integers(0, 2, n)
    late = (rng.random(n) < np.where(region != season, 0.8, 0.2)).astype(int)
    frame = pd.DataFrame({"region": np.where(region == 0, "north", "south"), "season": np.where(season == 0, "summer", "winter")})
    frame["pair"] = frame["region"] + "_" + frame["season"]
    separate = OneHotEncoder().fit_transform(frame[["region", "season"]])
    crossed = OneHotEncoder().fit_transform(frame[["region", "season", "pair"]])
    for name, F, model in (("logistic, region + season", separate, LogisticRegression()),
                           ("logistic, region + season + crossed column", crossed, LogisticRegression()),
                           ("tree of depth 1, region + season", separate.toarray(), DecisionTreeClassifier(max_depth=1, random_state=0)),
                           ("tree of depth 2, region + season", separate.toarray(), DecisionTreeClassifier(max_depth=2, random_state=0))):
        a, b, c, d = train_test_split(F, late, test_size=0.25, random_state=seed, stratify=late)
        scores[name].append(roc_auc_score(d, model.fit(a, c).predict_proba(b)[:, 1]))
print("\n3. late if region and season differ   (AUC on held-out rows; 0.5 is a coin flip)")
for name, values in scores.items():
    summarise(name, values)
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
scikit-learn 1.10.0
1. outcome = 2 * x1 * x2 + noise   (R-squared on held-out rows)
  linear, raw columns                            mean -0.005   lowest -0.030   highest  0.005
  linear + interaction column                    mean  0.977   lowest  0.973   highest  0.979
  gradient-boosted trees, raw columns            mean  0.962   lowest  0.930   highest  0.973

2. outcome = 10 * debt / income + noise   (R-squared on held-out rows)
  linear, raw columns                            mean  0.820   lowest  0.807   highest  0.836
  linear + interaction column                    mean  0.994   lowest  0.993   highest  0.995
  gradient-boosted trees, raw columns            mean  0.991   lowest  0.989   highest  0.992

1b. the table of 1 again, but with only 100 rows   (R-squared on held-out rows)
  linear, raw columns                            mean -0.115   lowest -0.364   highest  0.106
  linear + interaction column                    mean  0.977   lowest  0.951   highest  0.993
  gradient-boosted trees, raw columns            mean  0.691   lowest  0.399   highest  0.824

3. late if region and season differ   (AUC on held-out rows; 0.5 is a coin flip)
  logistic, region + season                      mean  0.498   lowest  0.472   highest  0.529
  logistic, region + season + crossed column     mean  0.802   lowest  0.780   highest  0.830
  tree of depth 1, region + season               mean  0.502   lowest  0.483   highest  0.530
  tree of depth 2, region + season               mean  0.802   lowest  0.780   highest  0.830
```

What to notice:

- **A product: a linear model needs it.** With outcome $2 x_1 x_2$ plus noise, a linear model on $x_1$ and $x_2$ scored an R-squared of -0.005 on average (it predicts about the mean). Adding the column $x_1 x_2$ took it to 0.977.
- **Trees can find it, with enough rows.** Gradient-boosted trees on the raw columns scored 0.962 with 2,000 rows, but 0.691 with 100 rows (from 0.399 to 0.824 across seeds), against 0.977 for the linear model with the product column. A tree learns a product by chopping the plane into rectangles and needs data for every rectangle; a column that states the product needs two numbers.
- **A ratio: domain knowledge pays.** With outcome $10 \times \text{debt}/\text{income}$, the linear model on the raw columns reached 0.820, because debt and income each carry part of the ratio's effect. With the ratio column 0.994; boosted trees on raw columns 0.991.
- **Crossed categories: the same pattern.** For "late if region and season differ" a logistic regression on separate one-hot columns scored an AUC of 0.498, a coin flip; with the crossed column 0.802. A tree of depth 1 (one question) scored 0.502, and depth 2 (a question about each column) 0.802. A tree can only find an interaction if it is allowed to ask two questions in a row.
- **Where interactions come from.** The ratio here is a **domain-driven** feature: someone who knows lending wrote debt over income, and nobody had to search for it. The usual ones are a ratio of two counts (orders per active day), a price per unit (price per square metre) and a difference of two dates. Ask what a person who knows the field would divide by.
- **Do not generate all pairs blindly.** The pairs grow as $d(d-1)/2$:

```python
"""PolynomialFeatures(interaction_only=True): every product of two columns, named, and how fast the number of pairs grows."""
import numpy as np
import pandas as pd
from sklearn.preprocessing import PolynomialFeatures

table = pd.DataFrame({"weight_kg": [4.0, 10.0], "distance_km": [12.0, 3.0], "hour": [9.0, 18.0]})
pairs = PolynomialFeatures(degree=2, interaction_only=True, include_bias=False).set_output(transform="pandas")
print(pairs.fit_transform(table).round(1).to_string())

for d in (3, 10, 100, 1000):
    out = PolynomialFeatures(degree=2, interaction_only=True, include_bias=False).fit(np.zeros((1, d))).n_output_features_
    print(f"{d:>5} columns -> {out:>7} columns with all pairs ({d} + {d * (d - 1) // 2})")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, pandas 3.1.2, numpy 2.6.0):**

```text
   weight_kg  distance_km  hour  weight_kg distance_km  weight_kg hour  distance_km hour
0        4.0         12.0   9.0                   48.0            36.0             108.0
1       10.0          3.0  18.0                   30.0           180.0              54.0
    3 columns ->       6 columns with all pairs (3 + 3)
   10 columns ->      55 columns with all pairs (10 + 45)
  100 columns ->    5050 columns with all pairs (100 + 4950)
 1000 columns ->  500500 columns with all pairs (1000 + 499500)
```

scikit-learn's `PolynomialFeatures(interaction_only=True)` produces "features that are products of at most `degree` distinct input features". With 3 columns that is 3 new ones, with 100 columns 4,950 new ones, with 1,000 columns 499,500. Most are noise, and each one is another chance to fit noise: choose the few that a reason supports and validate them inside the pipeline like any other feature.

**Predict, run, explain.**

1. **Predict.** In `numeric_table(product, ...)` change the number of rows from 2,000 to 500. Will boosted trees on the raw columns get closer to the 0.977 of the linear model with the product, or further?
2. **Run it.**
3. **Explain** using the 100-row result.

<details>
<summary>Check your prediction</summary>

Further. The 100-row table gave 0.691 against 0.962 at 2,000 rows, so 500 should land between them (this lesson does not print that run: try it). The cause is the same: the trees need rows in every region of the plane to learn a product, and the linear model with the product column only needs enough rows to estimate one slope.

</details>

---

## 10. Common Mistakes and How to Fix Them (Hands-on)

Find the bug in the program below. It encodes both columns "before the split" in one line of pandas, and prints the test AUC of each. One of the two columns has no effect at all on the outcome.

```python
"""Find the bug: one line of pandas encodes the ZIP code and the customer column "before the split".

Look at the test AUC of the two columns. One of them has no effect on the outcome at all.
"""
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.model_selection import KFold
from sklearn.preprocessing import TargetEncoder

from orders import make_orders

X, y = make_orders()
frame = X.assign(late=y)


def test_auc(train_features, test_features, train, test):
    model = LogisticRegression().fit(train_features, train["late"])
    return roc_auc_score(test["late"], model.predict_proba(test_features)[:, 1])


for column in ("zip", "customer"):
    frame[column + "_rate"] = frame.groupby(column)["late"].transform("mean")           # the suspicious line
train, test = train_test_split(frame, test_size=0.25, stratify=y, random_state=0)
for column in ("zip", "customer"):
    print(f"buggy : {column:<9} test AUC {test_auc(train[[column + '_rate']], test[[column + '_rate']], train, test):.4f}")

# The fix: split first, then let an encoder learn from the training rows only (it encodes them from the other folds).
train, test = train_test_split(X.assign(late=y), test_size=0.25, stratify=y, random_state=0)
for column in ("zip", "customer"):
    encoder = TargetEncoder(smooth=10, cv=KFold(5, shuffle=True, random_state=0))
    train_features = encoder.fit_transform(train[[column]], train["late"])
    print(f"fixed : {column:<9} test AUC {test_auc(train_features, encoder.transform(test[[column]]), train, test):.4f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
buggy : zip       test AUC 0.7845
buggy : customer  test AUC 0.7682
fixed : zip       test AUC 0.6776
fixed : customer  test AUC 0.4795
```

The line `frame.groupby(column)["late"].transform("mean")` gives every row the mean label of its group, **including the test rows' own labels**, because it runs before the split. The customer id column, which has no effect, scores a test AUC of 0.7682. After the fix (split first, then let `TargetEncoder` encode the training rows from other folds and the test rows from the training rows) it scores 0.4795, which is chance, and the ZIP code drops from 0.7845 to 0.6776, the honest score of that one column. **A test score that is high for a column you do not believe in is the symptom.**

| Mistake | What you see | Fix |
|---|---|---|
| **Encoding with the whole table before the split** | A column with no effect scores 0.77 on the test rows (above). | Split first; fit every encoder on the training rows only, inside a pipeline. |
| **Encoding the training rows with `fit` then `transform`** | The encoded column correlates 0.4502 with the label, against 0.3061 from `fit_transform` (Section 8); the model over-trusts it. | Use `fit_transform` on the training rows; the cross-fitting is the point. |
| **Believing smoothing removes the leak** | A leaky cross-validated AUC of 0.8122 for the customer id at $m = 1000$ (Section 6). | Smoothing calms rare values; only encoding from other folds removes the leak. |
| **Hashing with Python's `hash()`** | Different buckets in two runs (`False`). | A stable hash such as `hashlib.md5` or scikit-learn's `FeatureHasher`. |
| **Too few hash buckets** | 64 buckets: every one of 1,367 ZIP codes shares a bucket; test AUC 0.6465. | Count the collisions as in Section 7; use at least a few times as many buckets as values you care about. |
| **An unseen value at serving** | An error, or a silent zero. | Give the encoder an explicit answer: the overall rate for target encoding, zeros with `handle_unknown="ignore"` for one-hot. |
| **Every pair of columns as an interaction** | 100 columns become 5,050 (Section 9). | Choose pairs with a reason and test them inside the pipeline. |

---

## Practice (Hands-on, then Advanced)

Try each question before you open its answer. The advanced practice at the end needs sections 11 to 13.

### Practice questions

**Conceptual**

<details><summary><strong>1. A customer id appears about four times in the training table. Why is target encoding it without folds so much more dangerous than target encoding a ZIP code with 500 orders?</strong></summary>

With four orders per customer, the mean label of a customer is a quarter made of the row's own label, so the encoding carries a large share of the answer. With 500 orders one row's label moves the mean by 1/500. The measurement of Section 3: the customer id, which has no effect, scored 0.8201 encoded first and 0.5878 inside the folds.

</details>

<details><summary><strong>2. Why does a ZIP code that has never been seen get the overall rate, and not 0?</strong></summary>

0 would claim that its orders are never late. The overall rate is the best guess with no information, and it is what the formula gives for $n_c = 0$ (Section 1). scikit-learn calls it `target_mean_`.

</details>

<details><summary><strong>3. A linear model cannot learn "late if region and season differ" from two one-hot columns. Why can a tree of depth 2 learn it and a tree of depth 1 cannot?</strong></summary>

One question about region, or one about season, splits the orders into two groups that are each half late, so nothing is gained (the AUC of the depth-1 tree was 0.502). Two questions in a row, first region and then season, isolate the four cells (0.802). The interaction needs two questions.

</details>

**Numerical**

<details><summary><strong>4. A ZIP code has 6 orders, 4 of them late. The overall late rate is 0.5 and $m = 4$. What is its smoothed encoding, and what is its raw mean?</strong></summary>

$(4 + 4 \times 0.5) / (6 + 4) = 6 / 10 = 0.6$. The raw mean is $4/6 = 0.667$.

</details>

<details><summary><strong>5. With 4,096 buckets and 1,367 keys the formula of Section 12 gives 1,162.4 occupied buckets on average. How many buckets are empty on average, and what share of the buckets is that?</strong></summary>

$4096 - 1162.4 = 2933.6$ buckets, which is $2933.6 / 4096 = 0.716$, or 71.6%. Check it against the table of Section 12.

</details>

**Implementation and debugging**

<details><summary><strong>6. Find the bug in the program of Section 10 and say what you would see after fixing it.</strong></summary>

`transform("mean")` runs on the whole table before the split, so every row's encoding includes the labels of the test rows. After the fix the customer id scores 0.4795 (chance) and the ZIP code 0.6776.

</details>

<details><summary><strong>7. Predict, run, explain. The rare-value grouping of Section 5 used a threshold of 20 rows. Predict how the number of columns and the test AUC change as the threshold goes from 2 to 300, then run it.</strong></summary>

```python
"""Rare-value grouping: how the threshold changes the width of the one-hot table and the test AUC."""
from sklearn.preprocessing import OneHotEncoder

from encoders import group_rare
from scoring import auc, split

X_train, X_test, y_train, y_test = split()
print(f"{'rows needed to keep a ZIP':>26}{'columns':>9}{'rows sent to other':>20}{'test AUC':>10}")
for min_count in (2, 5, 20, 50, 100, 300):
    train, test = group_rare(X_train["zip"], X_train["zip"], min_count), group_rare(X_train["zip"], X_test["zip"], min_count)
    encoder = OneHotEncoder(handle_unknown="ignore").fit(train.to_frame())
    other = int((train == "other").sum())
    print(f"{min_count:>26}{len(encoder.categories_[0]):>9}{other:>20}{auc(encoder.transform(train.to_frame()), encoder.transform(test.to_frame()), X_train, X_test, y_train, y_test)[1]:>10.4f}")
```

```text
 rows needed to keep a ZIP  columns  rows sent to other  test AUC
                         2     1110                 258    0.7054
                         5      454                2115    0.6971
                        20       65                5249    0.6691
                        50       20                6541    0.6501
                       100        9                7257    0.6289
                       300        3                8125    0.6082
```

A threshold of 2 keeps 1,110 columns and gives 0.7054, almost the 0.7058 of full one-hot; 20 keeps 65 columns and gives 0.6691; 300 keeps 3 columns and gives 0.6082, near the 0.5994 of the numbers alone. Every row sent to `other` loses its ZIP code: at a threshold of 300, 8,125 of the 9,000 training rows are in `other`. Grouping trades width for information, and the threshold is a setting to choose by cross-validation like any other.

</details>

**A decision scenario**

<details><summary><strong>8. A colleague proposes adding the customer id to the model, target-encoded, because "returning customers behave alike". What do you ask before you agree?</strong></summary>

Whether the customers in next month's requests are the customers in the training table: if most are new, the encoding is the overall rate for them and adds nothing; if many are returning, an encoding of past behaviour can carry real information. Then ask how the validation split was cut: a random split puts the same customer on both sides and rewards a column that memorises customers, while a split by time or by customer group looks like the future. Ask for the leaky and honest scores side by side, as in Section 3, and for the number of orders per customer. In this lesson's constructed table the customer id has no effect, so none of this helps; on real data you do not know that until you measure.

</details>

**Independent exercise**

<details><summary><strong>9. Choose the smoothing weight by cross-validation inside the pipeline, with the grid of Section 6 as a starting point, and report the best value and the test AUC of the untouched test rows.</strong></summary>

```python
"""Solution to the independent exercise: choose the smoothing weight by cross-validation INSIDE the pipeline, then score the untouched test rows."""

import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GridSearchCV, KFold, StratifiedKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler, TargetEncoder

from scoring import split

X_train, X_test, y_train, y_test = split()
pipe = Pipeline([
    ("prep", ColumnTransformer([("num", StandardScaler(), ["weight_kg", "distance_km"]),
                                ("zip", TargetEncoder(cv=KFold(5, shuffle=True, random_state=0)), ["zip"])])),
    ("model", LogisticRegression(max_iter=1000)),
])
print("the name of the setting:", [name for name in pipe.get_params() if name.endswith("smooth")])
grid = {"prep__zip__smooth": [0.0, 1.0, 3.0, 10.0, 30.0, 100.0, 1000.0]}
search = GridSearchCV(pipe, grid, cv=StratifiedKFold(5, shuffle=True, random_state=0), scoring="roc_auc").fit(X_train, y_train)

table = pd.DataFrame({"smooth": grid["prep__zip__smooth"], "mean cross-validated AUC": search.cv_results_["mean_test_score"].round(4)})
print(table.to_string(index=False))
print("best smooth:", search.best_params_["prep__zip__smooth"])
print("AUC on the untouched test rows:", round(roc_auc_score(y_test, search.predict_proba(X_test)[:, 1]), 4))
```

```text
the name of the setting: ['prep__zip__smooth']
 smooth  mean cross-validated AUC
    0.0                    0.6818
    1.0                    0.6925
    3.0                    0.6986
   10.0                    0.6991
   30.0                    0.6924
  100.0                    0.6775
 1000.0                    0.6146
best smooth: 10.0
AUC on the untouched test rows: 0.7028
```

The step name is `prep__zip__smooth`: the pipeline step, then the block of the `ColumnTransformer`, then the setting. The search picked `smooth = 10.0` (cross-validated AUC 0.6991) and the test rows gave 0.7028. The curve is flat from 3 to 10, as in Section 6.

</details>

### Interview questions

#### Beginner

> [!interview]
> Why is one-hot encoding a poor fit for a column with 50,000 values?

<details><summary>What a strong answer covers</summary>

- Width: one column per value, mostly zeros. In this lesson 1,367 ZIP codes gave 1,367 columns, 98.4 MB dense for 9,000 rows.
- Rare values: 753 of 1,367 ZIP codes had three orders or fewer, so each weight is learned from one to three rows.
- Some tools limit it: histogram gradient boosting's native categorical support stopped at 255 values.
- Say what you would do instead: target encoding in folds, hashing, grouping rare values or an embedding.

</details>

> [!interview]
> What is target encoding, and what goes wrong if you compute it on the whole table before the split?

<details><summary>What a strong answer covers</summary>

- Each value is replaced by the smoothed mean of the label for that value, learned from the training rows.
- Computed on all rows first, each row's own label is inside its encoding: a column with no information scored 0.8201 cross-validated and 0.5970 on test rows.
- The fix is to fit inside the folds and encode training rows from the other folds, which `TargetEncoder.fit_transform` does.

</details>

#### Intermediate

> [!interview]
> How do you choose the smoothing weight, and does a large weight stop the leak?

<details><summary>What a strong answer covers</summary>

- By cross-validation inside the pipeline (`prep__zip__smooth`); the best was 10 here and the curve flat from 3 to 10.
- A large weight shrinks values toward the overall rate, but does not remove the leak: 0.8122 leaky at $m = 1000$.
- `smooth="auto"` is an empirical-Bayes choice; on this table it was below the best fixed value, which is one table's evidence.

</details>

> [!interview]
> When would you hash a categorical column instead of target-encoding it?

<details><summary>What a strong answer covers</summary>

- Millions of values, new values all the time, no room for a lookup table, or no labels at encoding time.
- The cost is collisions: 64 buckets for 1,367 values meant every value shared a bucket and test AUC 0.6465; 16,384 buckets reached 0.7049.
- Use a stable hash, never Python's built-in `hash()` of a string.

</details>

#### Advanced practice

<details><summary><strong>Drill 1. (Advanced) With $k$ keys placed at random in $b$ buckets, derive the expected number of occupied buckets and check it against the simulation of Section 12.</strong></summary>

A given bucket stays empty only if none of the $k$ keys lands in it, which has probability $(1 - 1/b)^k$. By linearity of expectation the expected number of empty buckets is $b(1 - 1/b)^k$, so the expected number occupied is $b\,(1 - (1 - 1/b)^k)$. For $k = 1367$ and $b = 1024$ that is 754.7, and 200 simulated runs gave 754.0.

</details>

<details><summary><strong>Drill 2. (Advanced) The training column from `fit_transform` correlates 0.3061 with the label and the one from `fit(...).transform(...)` correlates 0.4502. Which one should the model train on, and what does the difference tell you?</strong></summary>

The first. At serving time a row is encoded from other rows, never from itself, and the cross-fitted column is the one that looks like that: it has the same relationship to the label that a served column will have. The second contains each row's own label, so it looks more predictive than any served column can be. The 0.45 against 0.31 is the size of the self-information the model would learn to trust.

</details>

<details><summary><strong>Drill 3. (Advanced) The delivery table is a month of data and you need to predict next week. A random five-fold encoding puts next week's orders in the folds that encode last week's. What do you change, and what do you expect to see?</strong></summary>

Cut the folds by time (see the [cross-validation lesson](../../01-ml-foundations-and-evaluation/03-cross-validation-k-fold-stratified-and-time-based/README.md)), so a row is encoded only from earlier rows, and evaluate on the later weeks. What you would see is not computed in this lesson: expect the honest score to fall if a ZIP code's effect drifts, and say that you have not measured it on this table.

</details>

The 17 quiz questions for this lesson are in the [High-cardinality and interaction features quiz](/practice/quiz/ml-fe-high-cardinality-and-interactions/).

---

## 11. Embeddings in One Honest Paragraph (Advanced)

An embedding replaces a category by a short vector of numbers (say 8) that the model **learns together with the rest of the network**: a lookup table with one row per value, trained by gradient descent on the same loss as everything else. Values that behave alike can end up with similar vectors, so a rare value can borrow strength from its neighbours instead of being learned alone. Guo and Berkhahn's paper "Entity Embeddings of Categorical Variables" proposes mapping categorical variables into Euclidean space with a neural network trained in supervised learning, and says that doing so reveals the intrinsic properties of the categories by placing similar values near each other. This lesson did not run an embedding, so it makes no claim about how much accuracy one adds on the constructed table. Three facts follow from the definition and do not need a measurement: an embedding needs a neural network (or a model that learns a lookup table), it needs labels and enough rows per value to learn a vector, and the same leak rules apply whenever it is trained on rows that are later scored.

---

## 12. How Many Buckets? The Mathematics of Collisions (Advanced)

Place $k$ keys at random into $b$ buckets. A given bucket is empty when none of the keys picks it, and each key avoids it with probability $1 - 1/b$, so the bucket is empty with probability $(1 - 1/b)^k$. The expected number of occupied buckets is

$$E[\text{occupied}] = b\left(1 - \left(1 - \frac{1}{b}\right)^{k}\right)$$

| Symbol | Meaning | Here |
|---|---|---|
| $k$ | keys (distinct ZIP codes) | 1,367 |
| $b$ | buckets | 64 to 65,536 |
| $E[\text{occupied}]$ | the average number of buckets with at least one key | the answer |

For $k = 1367$ and $b = 1024$: $1024 \times (1 - (1 - 1/1024)^{1367}) = 754.7$. The program checks the formula by simulating 200 random placements and also counts the keys that have a bucket to themselves.

```python
"""How many buckets does a hash need? The expected number of occupied buckets, checked by simulation. Standard library only."""
import random

keys = 1367                      # the number of distinct ZIP codes in the training rows of the lesson


def expected_occupied(keys, buckets):
    """Each bucket is empty with probability (1 - 1/b)^k, so b * (1 - that) buckets are occupied on average."""
    return buckets * (1 - (1 - 1 / buckets) ** keys)


random.seed(0)
print(f"{keys} keys placed at random")
print(f"{'buckets':>8}{'expected occupied':>19}{'simulated (200 runs)':>22}{'keys alone in a bucket':>24}")
for buckets in (64, 256, 1024, 4096, 16384, 65536):
    runs = []
    alone = []
    for _ in range(200):
        count = {}
        for _ in range(keys):
            b = random.randrange(buckets)
            count[b] = count.get(b, 0) + 1
        runs.append(len(count))
        alone.append(sum(1 for v in count.values() if v == 1))
    print(f"{buckets:>8}{expected_occupied(keys, buckets):>19.1f}{sum(runs) / len(runs):>22.1f}{sum(alone) / len(alone):>24.1f}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
1367 keys placed at random
 buckets  expected occupied  simulated (200 runs)  keys alone in a bucket
      64               64.0                  64.0                     0.0
     256              254.8                 254.7                     6.7
    1024              754.7                 754.0                   358.1
    4096             1162.4                1163.0                   980.3
   16384             1311.6                1312.9                  1260.1
   65536             1352.9                1352.9                  1339.0
```

The simulation agrees with the formula to within a fraction of a bucket (754.0 against 754.7 at 1,024 buckets). Two things to take from the last column. At 1,024 buckets only 358.1 of the 1,367 keys are alone in their bucket: most of the keys collide even though the buckets are almost as many as the keys. It takes 65,536 buckets, 48 times as many buckets as keys, for 1,339.0 of the 1,367 to be alone. The `alternate_sign` option of scikit-learn's `FeatureHasher` ("an alternating sign is added to the features as to approximately conserve the inner product in the hashed space even for small `n_features`") exists because collisions cannot be avoided cheaply; the program above does not use it, so the AUC figures of Section 7 are for the plain version.

---

## 13. Why In-Fold Encoding Changes the Training Column (Advanced)

Section 8 measured it: a correlation of 0.3061 with the label for `fit_transform` and 0.4502 for `fit(...).transform(...)`. Two effects add up. A row encoded from the other $k-1$ folds uses a fraction $(k-1)/k$ of the training rows, so its value is based on fewer orders and shrinks more toward the overall rate. And the row's own label is not in it, so the part of the correlation that came from copying the label is gone. The second is the one that matters, and it is the reason that `fit_transform` and `fit(...).transform(...)` must differ.

At serving time one more thing differs on purpose. The encoder that scikit-learn applies to test rows and to live requests (`transform`) was fitted on all of the training rows, so it is based on slightly more data than any fold's encoder was. The model was trained on columns made from four fifths of the data and is served columns made from all of it, a small mismatch that scikit-learn accepts and that the five-fold and test agreement of Section 8 (0.6991 against 0.7028) shows to be small here. The empirical-Bayes option `smooth="auto"` sets $m = \sigma_i^2 / \tau^2$ per value, "where $\sigma_i^2$ is the variance of `y` with category $i$ and $\tau^2$ is the global variance of `y`", so a value whose labels vary a lot within it is smoothed harder.

---

## Cheat Sheet

> [!cheatsheet] High-cardinality columns and interaction features
> ### The moves
> - `TargetEncoder(smooth=10, cv=KFold(5, shuffle=True, random_state=0))` inside a `ColumnTransformer`: `fit_transform` cross-fits the training rows.
> - `OneHotEncoder(handle_unknown="ignore")`: zeros for new values; group rare values first (`group_rare`).
> - `hashlib.md5(value.encode())` modulo the buckets, or `FeatureHasher`: a stable hash; never `hash()`.
> - `GridSearchCV(pipe, {"prep__zip__smooth": [...]})`: choose $m$ inside the pipeline.
> - `PolynomialFeatures(degree=2, interaction_only=True)`: all pairwise products (5,050 columns from 100).
> - Cross two categories: `frame["a"] + "_" + frame["b"]`, then encode the pair.
>
> ### Decide
> - Few values, enough rows each: one-hot. Thousands of values, a model that likes numbers: target encoding in folds.
> - Millions of values, new ones every day, no lookup table: hashing, with many buckets.
> - The label may not be seen at encoding time: frequency or hashing, which do not use it.
> - The effect lives in a pair: build the product, ratio or crossed column; a tree needs depth 2 and enough rows.
>
> ### Numbers worth remembering
> - Customer id with no effect, encoded from all rows first: 0.8201 cross-validated; inside folds 0.5878; test rows 0.5970.
> - ZIP code: 0.7818 encoded first; 0.6992 in folds; 0.7027 on test rows. One-hot (1,367 columns): 0.7058.
> - Best smoothing weight $m$ here: 3 to 10 (0.7026 and 0.7027); $m = 10{,}000$: 0.6393.
> - Hashing 1,367 keys: 64 buckets 0.6465, 16,384 buckets 0.7049; 1,024 buckets leave 358.1 keys alone in a bucket.
> - Product: linear 0.977 with the product column and -0.005 without; boosted trees 0.962 (2,000 rows), 0.691 (100 rows).
>
> ### Traps
> - Encoding before the split: a column with no effect scores 0.77 on the test rows.
> - `fit` then `transform` on the training rows: correlation with the label 0.4502 instead of 0.3061.
> - Smoothing as a cure for the leak: 0.8122 at $m = 1000$.
> - Python's `hash()` of a string: a different bucket in every run.
>
> ### Before you ship
> - [ ] Every encoder is inside the pipeline and fitted on training rows only.
> - [ ] The cross-validated and the test scores agree for the encoded columns.
> - [ ] A value that was never seen, and a missing value, get the answer you chose.
> - [ ] The hash is stable, and the bucket count is checked for collisions.
> - [ ] Each interaction has a reason and is tested inside the pipeline.

## Further Reading and Sources

- [scikit-learn user guide: Preprocessing, Target Encoder](https://scikit-learn.org/stable/modules/preprocessing.html): the high-cardinality sentence and the cross-fitting passage quoted in Why This Matters, the formula of Section 6, and the empirical-Bayes definition of `smooth="auto"` in Section 13.
- [`TargetEncoder` reference (scikit-learn 1.10.0)](https://scikit-learn.org/stable/modules/generated/sklearn.preprocessing.TargetEncoder.html): `smooth`, the statement that `fit(X, y).transform(X)` does not equal `fit_transform(X, y)`, and that unseen categories are encoded with `target_mean_`.
- [`FeatureHasher` reference](https://scikit-learn.org/stable/modules/generated/sklearn.feature_extraction.FeatureHasher.html): the hashing trick, Murmurhash3, collisions and `alternate_sign`, quoted in Sections 7 and 12.
- [Weinberger, Dasgupta, Attenberg, Langford and Smola, "Feature Hashing for Large Scale Multitask Learning" (arXiv:0902.2206)](https://arxiv.org/abs/0902.2206): the abstract describes hashing as an effective strategy for dimensionality reduction and gives exponential tail bounds for it.
- [Guo and Berkhahn, "Entity Embeddings of Categorical Variables" (arXiv:1604.06737)](https://arxiv.org/abs/1604.06737): the embedding method of Section 11, mapping categorical variables into Euclidean space with a neural network trained in supervised learning.
- [`PolynomialFeatures` reference](https://scikit-learn.org/stable/modules/generated/sklearn.preprocessing.PolynomialFeatures.html): `interaction_only` and the degree-2 example behind Section 9.

## Next

Continue to **[Geospatial Features: Distances, Grids and Geohashes](../03-geospatial-features-distances-grids-and-geohashes/README.md)**, where latitude and longitude, the one pair of columns that is not an ordinary number, become distances and grid cells, and the neighbourhood average of the label needs the same in-fold care as the ZIP code of this lesson.

[← Previous Module](../02-categorical-encoding-onehot-ordinal-and-target-encoding/README.md) | [Track Overview](../README.md) | [Next Module →](../03-geospatial-features-distances-grids-and-geohashes/README.md)
