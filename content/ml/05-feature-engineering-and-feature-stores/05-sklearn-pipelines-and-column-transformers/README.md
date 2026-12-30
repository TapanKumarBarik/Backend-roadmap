# Module 05: Composable Feature Pipelines with ColumnTransformer & Scikit-Learn

<!-- hero: hld -->

## What You Will Learn

- Measure a preprocessing leak: score one model with a scaler or a feature selector fitted before the split and again fitted inside a `Pipeline`, and read the difference (in this lesson's runs, at most 0.2 points for one step and 37 points for the other).
- Build a `Pipeline` with a `ColumnTransformer` that fills gaps, scales numbers and one-hot encodes text on a table of mixed columns, choosing the columns by name, and read the result by feature name.
- Fit once, save one file with `joblib`, and show that a one-row request goes through the same object and gets the same answer as in training.

## Before You Start

- [Module 02 of Track 01: Train/Validation/Test Splits, Group Splits, and Data Leakage](../../01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md) and [Module 03: Cross-Validation](../../01-ml-foundations-and-evaluation/03-cross-validation-k-fold-stratified-and-time-based/README.md) for what a split and a fold are.
- The three kinds of step this lesson chains together: [filling missing values](../00-missing-values-imputation-and-missingness-signals/README.md), [scaling](../01-scaling-normalization-and-power-transforms/README.md) and [encoding categories](../02-categorical-encoding-onehot-ordinal-and-target-encoding/README.md). Each of those lessons teaches one step; this one is how to run them together without a leak.
- [Pandas DataFrames](../../00-python-data-stack-and-eda/04-pandas-series-dataframes-and-indexing/README.md) for column names and column types.
- Who this is for: data scientists and machine learning engineers who have a notebook that works, and backend engineers who will be asked to serve it.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---:|---|
| Core | Why This Matters, 1 to 4 | about 12 minutes | Say what a leak is, measure one, and build a `Pipeline` with a `ColumnTransformer` on a small table you can check by hand |
| Hands-on | 5 to 8 and 13 | about 11 minutes of reading, plus the programs and exercises | Rebuild the hand-written script as one pipeline, save and serve it, tune through it and avoid the common mistakes |
| Advanced | 9 to 12 and the interview questions | about 11 minutes | Write your own transformer, explain the composition and the `n` against `n - 1` choice, size sparse output, and save a pipeline safely |

Reading time counts the prose at 200 words a minute; running the programs and doing the exercises takes longer.

## In 60 Seconds

Imputing, scaling and encoding all learn numbers from data: a median, a mean and spread, a list of categories. Those numbers must come from the training rows alone and be reused, unchanged, on every later row. A scikit-learn `Pipeline` holds the steps and the model as one object, so `fit` learns everything from the rows it is given, cross-validation refits all of it inside every fold, and `predict` only applies what was learned. A `ColumnTransformer` inside it sends each column, chosen by name, down its own steps. The cost of getting it wrong is not always visible: scaling before the split moved a cross-validated accuracy by +0.04 points on average, while choosing features before the split turned 2,000 columns of pure noise into 0.86 accuracy (0.49 inside the pipeline). The number that tells you it worked is the same answer from every route: one customer gets a probability of 0.5056 alone, inside a batch of 500, and after the object is saved and loaded.

![Top: a notebook script and a service rewrite each fill, scale and encode, so any difference between them is silent. Bottom: one pipeline fitted once, saved as one file and loaded where the requests arrive.](images/two-copies-or-one-object.svg)

*Two copies of the preprocessing can disagree; one fitted object cannot.*

> [!TIP]
> **The Golden Rule of Feature Pipelines:** **Every step that learns from data is fitted on the training rows only, inside one `Pipeline`, with the columns chosen by name; the fitted object is what you save and what you serve.** A model is not just its weights: it is everything between the raw row and the prediction. If any of that lives in a separate script, a SQL query or a rewrite in another language, it is a second copy that can drift, and nothing will tell you.

---

## Why This Matters (Core)

You have a notebook that works. It loads a table of customers, fills the gaps, scales the numbers, turns the text columns into 0/1 columns, fits a model and prints a score. A few weeks later someone asks for it as a service, and the preprocessing is copied by hand into a request handler. This lesson is about what can go wrong between those two moments, and about the one object that prevents it. The customers in this lesson are a **constructed table**: generated from a seed, with invented numbers, so that every figure can be reproduced and none of it describes a real service.

Three published sources describe the same trouble from different sides.

**Leakage is common in published work.** Kapoor and Narayanan (*Patterns*, 2023) surveyed the machine-learning literature of the sciences and report "17 fields where leakage has been found, collectively affecting 294 papers and, in some cases, leading to wildly overoptimistic conclusions". They sort leakage into eight types, "ranging from textbook errors to open research problems". Fitting preprocessing on rows that should have been held back is the kind this lesson is about.

**Serving must give the training answer.** Google's *Rules of Machine Learning* (Rule #37, "Measure Training/Serving Skew") says: "If you apply a model to an example in the training data and the same example at serving, it should give you exactly the same result (see Rule #5). Thus, a discrepancy here probably indicates an engineering error." Section 6 makes that check on a pipeline.

**Hand-built preparation grows into a jungle.** Sculley and colleagues (NeurIPS 2015) call these "pipeline jungles": a data-preparation system that "may become a jungle of scrapes, joins, and sampling steps, often with intermediate files output", and which they list as a source of technical debt.

The scikit-learn user guide states the remedy in one sentence: "Pipelines help avoid leaking statistics from your test data into the trained model in cross-validation, by ensuring that the same samples are used to train the transformers and predictors."

Here is the script this lesson replaces. It is a handful of lines, it runs, and it is wrong in three ways:

```python
import pandas as pd
from sklearn.model_selection import train_test_split

df = pd.get_dummies(df, columns=["plan", "device"])        # the columns depend on which values this table holds
df["age"] = df["age"].fillna(df["age"].median())           # the median of ALL rows
df[numbers] = (df[numbers] - df[numbers].mean()) / df[numbers].std()   # the mean and spread of ALL rows
X_train, X_test, y_train, y_test = train_test_split(df, y)  # the split comes last
model.fit(X_train, y_train)
```

1. **The numbers were learned from rows they should not have seen.** The median and the mean were computed before the split, so the test rows helped choose them.
2. **Serving needs a second copy.** A request is one row. The same lines run on one row give nothing sensible (Section 1 shows why), so someone rewrites them in the service.
3. **The columns depend on the data.** `get_dummies` makes one column per value it happens to find, so a table with a different set of values produces a different set of columns, in the same order or not.

---

## 1. By Hand: What a Scaler Learns (Core)

**The problem.** A streaming service wants to predict who will cancel. One input is the minutes a customer watched last month. Models do better when inputs sit on one scale, so we **standardise**: subtract the average, divide by the spread. Eight constructed customers; the first six are the customers we train on, the last two are customers we have not seen yet:

| Customer | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Minutes watched | 100 | 120 | 140 | 160 | 180 | 200 | 400 | 90 |
| Role | train | train | train | train | train | train | test | test |

The formula, and what each symbol means:

$$z = \frac{x - \mu}{\sigma}$$

| Symbol | Meaning | Here |
|---|---|---|
| $x$ | a value to standardise | 400 minutes (customer 7) |
| $\mu$ | the mean of the **training** values | $(100 + 120 + 140 + 160 + 180 + 200) / 6 = 150$ |
| $\sigma$ | the spread of the training values: the square root of the mean squared distance from $\mu$ (dividing by $n$, as scikit-learn does) | $\sqrt{7000 / 6} = 34.16$ |
| $z$ | the answer: how many spreads $x$ is above the mean | $(400 - 150) / 34.16 = 7.32$ |

The distances from the mean are $-50, -30, -10, 10, 30, 50$; their squares add to 7,000. Customer 8, with 90 minutes, gets $z = (90 - 150) / 34.16 = -1.76$.

Questions to work through before reading on:

- **Why only the training rows?** The scaler is part of the model. The test rows stand for customers who have not arrived yet, so nothing the model uses may be computed from them.
- **What changes if all eight rows are used?** $\mu$ becomes 173.75 and $\sigma$ becomes 92.59, and customer 7 gets $z = 2.44$ instead of 7.32. The leaky scaler has seen the 400 and widened its own spread, so the outlier hides itself.
- **What does 7.32 mean in the units of the problem?** This customer watched 7.3 spreads more than the average training customer. That is an unusual customer, and the model should be told so.
- **What happens to one customer arriving alone?** A scaler that learns from "the data it is given" has one value, so its spread is 0 and the division fails.

The program does all four, with the standard library only:

```python
"""Standardising by hand: which rows may the mean see?

Standard library only, so it runs in the page. The numbers are a constructed table of eight customers.
"""
from statistics import mean, pstdev

# Minutes watched last month. Six customers we train on, two we have not seen.
train = [100, 120, 140, 160, 180, 200]
test = [400, 90]


def fit_scaler(values):
    """Learn the two numbers a standard scaler keeps: the mean and the spread (population standard deviation)."""
    return mean(values), pstdev(values)


def transform(values, mu, sigma):
    """Apply what was learned. Nothing is learned here."""
    return [round((v - mu) / sigma, 2) for v in values]


# Correct: learn from the training rows only, then apply to the test rows.
mu, sigma = fit_scaler(train)
print(f"learned from the 6 training rows: mean {mu:.1f}, spread {sigma:.2f}")
print("test rows, correct :", transform(test, mu, sigma))

# Leaky: learn from all eight rows, then split.
mu_all, sigma_all = fit_scaler(train + test)
print(f"learned from all 8 rows:          mean {mu_all:.1f}, spread {sigma_all:.2f}")
print("test rows, leaky   :", transform(test, mu_all, sigma_all))

# Serving: one customer arrives. A script that standardises "the data it is given" has nothing to learn from.
request = [400]
try:
    mu_req, sigma_req = fit_scaler(request)
    print("one-row request, own statistics:", transform(request, mu_req, sigma_req))
except ZeroDivisionError:
    print("one-row request, own statistics: spread is 0, division by zero")

# The fix for serving: keep the numbers learned in training and reuse them.
print("one-row request, stored statistics:", transform(request, mu, sigma))
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
learned from the 6 training rows: mean 150.0, spread 34.16
test rows, correct : [7.32, -1.76]
learned from all 8 rows:          mean 173.8, spread 92.59
test rows, leaky   : [2.44, -0.9]
one-row request, own statistics: spread is 0, division by zero
one-row request, stored statistics: [7.32]
```

What to notice:

- **The training numbers match the hand work.** Mean 150.0 and spread 34.16 from the six training rows; the 400 becomes 7.32 and the 90 becomes -1.76.
- **The leak changed the answer for the unusual customer from 7.32 to 2.44.** A model trained on a scaler like that has never been shown how unusual a 400 is.
- **A one-row request has no spread to learn.** The only way a single customer can be scaled is with numbers that were kept from training. That is the whole job of a fitted scaler, and it is why serving needs the object and not the recipe.

---

## 2. How Much Does a Leak Cost? (Core)

A **leak** is information from rows that must stay unseen flowing into a number the model uses. Whether it shows up in your score depends on how much the step looks at. Two measured cases, with the same model, the same rows and the same five folds each time. Only the place where the preprocessing is fitted changes.

![Two panels of five strips, one per cross-validation fold. In the first, a red line under all five parts means the fit saw every row, including the amber test rows. In the second, a blue line under the four grey parts only means the fit never saw the amber rows.](images/preprocessing-fit-rows.svg)

*Left to right, the five parts of the data; amber is what the fold is scored on. A leaky fit looks at the amber rows too.*

```python
"""Two leaks, measured: scaling before the split, and choosing features before the split.

Same model, same rows, same 5 folds. Only the place where the preprocessing is fitted changes.
"""
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.feature_selection import SelectKBest, f_classif
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("scikit-learn", sklearn.__version__)
model = LogisticRegression(max_iter=1000)

# 1. Scaling. Real data: the 569 breast tumours that ship with scikit-learn (30 numeric columns).
X, y = load_breast_cancer(return_X_y=True)
leaky, honest = [], []
for seed in range(30):
    cv = StratifiedKFold(5, shuffle=True, random_state=seed)
    leaky.append(cross_val_score(model, StandardScaler().fit_transform(X), y, cv=cv).mean())      # scaler saw every row
    honest.append(cross_val_score(make_pipeline(StandardScaler(), model), X, y, cv=cv).mean())    # scaler sees training folds only
leaky, honest = np.array(leaky), np.array(honest)
print(f"\nscaling, 569 rows, 30 different fold splits")
print(f"  scaled first   : accuracy {leaky.mean():.4f}")
print(f"  inside pipeline: accuracy {honest.mean():.4f}")
print(f"  difference     : {leaky.mean() - honest.mean():+.4f} on average, {np.max(leaky - honest):+.4f} at most")

# 2. Choosing features. Constructed data: 100 rows, 2,000 columns of pure noise, labels decided by a coin. The true accuracy is 0.50.
leaky, honest = [], []
for seed in range(30):
    rng = np.random.default_rng(seed)
    Xn = rng.normal(size=(100, 2000))
    yn = rng.permutation([0, 1] * 50)
    cv = StratifiedKFold(5, shuffle=True, random_state=seed)
    chosen = SelectKBest(f_classif, k=20).fit_transform(Xn, yn)                                    # the 20 columns that look best on ALL rows
    leaky.append(cross_val_score(model, chosen, yn, cv=cv).mean())
    honest.append(cross_val_score(make_pipeline(SelectKBest(f_classif, k=20), model), Xn, yn, cv=cv).mean())
leaky, honest = np.array(leaky), np.array(honest)
print(f"\nchoosing 20 of 2,000 noise columns, 100 rows, 30 different tables")
print(f"  chosen first   : accuracy {leaky.mean():.3f} (lowest {leaky.min():.2f}, highest {leaky.max():.2f})")
print(f"  inside pipeline: accuracy {honest.mean():.3f} (lowest {honest.min():.2f}, highest {honest.max():.2f})")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0; the page cannot run scikit-learn, so this is the captured output):**

```text
scikit-learn 1.10.0

scaling, 569 rows, 30 different fold splits
  scaled first   : accuracy 0.9789
  inside pipeline: accuracy 0.9785
  difference     : +0.0004 on average, +0.0018 at most

choosing 20 of 2,000 noise columns, 100 rows, 30 different tables
  chosen first   : accuracy 0.857 (lowest 0.79, highest 0.94)
  inside pipeline: accuracy 0.491 (lowest 0.37, highest 0.65)
```

![Top: 30 dots for the accuracy gap from scaling a whole table first, all within a fifth of a percentage point of zero. Bottom: 30 dots each for choosing 20 of 2,000 noise columns before cross-validation, around 0.86, and inside a pipeline, around 0.49.](images/two-leaks-measured.svg)

*Each dot is one run. The gap from scaling is too small to see; the gap from choosing features is the whole picture.*

What to notice:

- **Scaling first is a real leak with a tiny price here.** On the 569 breast tumours that ship with scikit-learn the accuracy was 0.9789 scaled first and 0.9785 inside the pipeline, a mean gap of +0.04 points and never more than 0.18. A scaler learns two numbers per column and those numbers barely depend on any one row. That is why this leak is easy to ship: nothing looks wrong.
- **Choosing features first invents skill from nothing.** The 100 rows and 2,000 columns are random numbers and the labels are coin flips, so the true accuracy is 0.5. Picking the 20 columns that look best on all the rows scored 0.857 on average (between 0.79 and 0.94); the same step inside the pipeline scored 0.491, which is what chance gives.
- **The size of the leak depends on how much the step looks at.** A selector compares every column with the labels and keeps the winners, so it uses the labels of the rows it is later scored on.

The practical rule: **any step that looks at the data to decide something belongs inside the pipeline.** You cannot tell by looking at the score which steps are the dangerous ones.

The lab below repeats the second experiment with a nearest-centroid rule, so you can move the numbers yourself. Every feature is random and every label is a coin flip.

<!-- play: leak-lab -->

**Predict, run, explain.**

1. **Predict.** Set 100 samples, 2,000 features and 20 kept. What will the bar for "chosen before the folds" show, and what will the bar for "chosen inside the folds" show?
2. **Run it**, then press "New random data" a few times.
3. **Explain** why the first bar rose when no feature carries any information.

<details>
<summary>Check your prediction</summary>

Before the folds the lab shows about 0.88 and inside the folds about 0.47 (6 random data sets each time; the exact digits move when you press "New random data"). The scikit-learn run above gave 0.86 and 0.49 with a logistic regression, so the gap, not the digits, is the finding. The explanation: choosing the 20 best of 2,000 columns *by looking at all the labels* picks the columns that lined up with the labels on these rows by luck, including the rows each fold is scored on. Inside a fold, the choice is made from that fold's training rows, and the luck does not carry over to the test rows. With 10 features and 10 kept there is nothing to choose, and both bars sit together.

</details>

---

## 3. The Fix: A Pipeline (Core)

Build it one change at a time. **Step 1:** two objects, and you carry the scaler from training to test yourself. **Step 2:** the same two objects behind one name.

```python
"""The fix in two steps: first two objects you must keep in step by hand, then one object that keeps them in step for you."""
import numpy as np
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = load_breast_cancer(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)

# Step 1: two objects, and you carry the scaler from training to test yourself.
scaler = StandardScaler().fit(X_train)                       # learns the mean and spread of the TRAINING rows
model = LogisticRegression(max_iter=1000).fit(scaler.transform(X_train), y_train)
by_hand = model.predict(scaler.transform(X_test))
print("by hand      : test accuracy", round(float((by_hand == y_test).mean()), 4))

# Step 2: the same two objects behind one name. fit() fits the scaler, transforms, then fits the model. predict() only transforms.
pipe = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
pipe.fit(X_train, y_train)
print("one pipeline : test accuracy", round(float(pipe.score(X_test, y_test)), 4))
print("same answers :", bool(np.array_equal(by_hand, pipe.predict(X_test))))

# What the scaler kept: the mean of the first three columns, learned from the training rows only.
print("\nmean of the first 3 columns")
print("  stored in the pipeline :", pipe[0].mean_[:3].round(3))
print("  training rows          :", X_train.mean(axis=0)[:3].round(3))
print("  all 569 rows           :", X.mean(axis=0)[:3].round(3))
print("  step names             :", [name for name, _ in pipe.steps])
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
by hand      : test accuracy 0.958
one pipeline : test accuracy 0.958
same answers : True

mean of the first 3 columns
  stored in the pipeline : [14.117 19.272 91.906]
  training rows          : [14.117 19.272 91.906]
  all 569 rows           : [14.127 19.29  91.969]
  step names             : ['standardscaler', 'logisticregression']
```

What to notice:

- **Both routes give the same answers**, to the last prediction. A pipeline does not change the maths; it changes who is responsible for doing the steps in the right order.
- **`fit` on a pipeline does three things in order:** fit the scaler on the rows it is given, transform those rows, fit the model on the result. **`predict` does two:** transform with what the scaler already knows, then predict. Nothing is learned when you predict.
- **The numbers the scaler kept** (14.117, 19.272, 91.906) are the means of the training rows, not of all 569 rows (14.127, 19.290, 91.969). That small difference is the leak, made visible.
- **Cross-validation refits the whole pipeline in every fold.** `cross_val_score(pipe, X, y)` passes the raw rows in and each fold fits the scaler on its own training folds only, which is the second panel of the picture above. That is how the leak-free score of Section 2 was produced.

The step names (`standardscaler`, `logisticregression`) were made up by `make_pipeline` from the class names. When you write the steps yourself with `Pipeline([("prep", ...), ("model", ...)])` you choose them, and Section 7 uses them to reach settings inside.

---

## 4. Many Kinds of Column: ColumnTransformer (Core)

A real table does not hold one kind of column. Here are eight constructed customers: two numeric columns, one with gaps, and two text columns, one with a gap.

![A top-down diagram. Two numeric columns go to a block that fills gaps with the training median and standardises, giving 2 columns. Two word columns go to a block that fills gaps with the word missing and one-hot encodes, giving 7 columns. The blocks are joined side by side into 9 columns.](images/column-transformer-routes.svg)

*A `ColumnTransformer` gives each group of columns its own steps and joins the results side by side.*

Each kind of column needs its own treatment. A median cannot fill a word, and a one-hot encoder cannot take the mean of a number. A `ColumnTransformer` takes a list of `(name, steps, columns)` and does the routing. Columns are chosen **by name**, so reordering the table cannot change which step a column meets (Section 8 shows what happens when you choose by position).

```python
"""A ColumnTransformer on a table small enough to check by hand. The table is constructed (eight invented customers)."""
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

nan = np.nan
table = pd.DataFrame({
    "age":              [34, nan, 51, 28, 45, 39, nan, 62],
    "days_since_login": [2, 9, 14, 1, 5, 21, 3, 7],
    "plan":             ["basic", "premium", "standard", "basic", "standard", "basic", "premium", "standard"],
    "device":           ["ios", "android", "web", np.nan, "ios", "web", "ios", "android"],
})
print(table.to_string())

numbers = make_pipeline(SimpleImputer(strategy="median"), StandardScaler())
words = make_pipeline(SimpleImputer(strategy="constant", fill_value="missing"), OneHotEncoder(sparse_output=False))
prep = ColumnTransformer([
    ("num", numbers, ["age", "days_since_login"]),     # columns chosen by NAME
    ("cat", words, ["plan", "device"]),
]).set_output(transform="pandas")

out = prep.fit_transform(table)
print("\nmedian age learned:", prep.named_transformers_["num"][0].statistics_[0])
print("mean and spread of age after filling:", prep.named_transformers_["num"][1].mean_[0], prep.named_transformers_["num"][1].scale_[0].round(3))
print("\ninput shape", table.shape, "-> output shape", out.shape)
print(out.round(2).to_string())
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, pandas 3.1.2):**

```text
    age  days_since_login      plan   device
0  34.0                 2     basic      ios
1   NaN                 9   premium  android
2  51.0                14  standard      web
3  28.0                 1     basic      NaN
4  45.0                 5  standard      ios
5  39.0                21     basic      web
6   NaN                 3   premium      ios
7  62.0                 7  standard  android

median age learned: 42.0
mean and spread of age after filling: 42.875 9.701

input shape (8, 4) -> output shape (8, 9)
   num__age  num__days_since_login  cat__plan_basic  cat__plan_premium  cat__plan_standard  cat__device_android  cat__device_ios  cat__device_missing  cat__device_web
0     -0.91                  -0.90              1.0                0.0                 0.0                  0.0              1.0                  0.0              0.0
1     -0.09                   0.20              0.0                1.0                 0.0                  1.0              0.0                  0.0              0.0
2      0.84                   0.98              0.0                0.0                 1.0                  0.0              0.0                  0.0              1.0
3     -1.53                  -1.06              1.0                0.0                 0.0                  0.0              0.0                  1.0              0.0
4      0.22                  -0.43              0.0                0.0                 1.0                  0.0              1.0                  0.0              0.0
5     -0.40                   2.08              1.0                0.0                 0.0                  0.0              0.0                  0.0              1.0
6     -0.09                  -0.74              0.0                1.0                 0.0                  0.0              1.0                  0.0              0.0
7      1.97                  -0.12              0.0                0.0                 1.0                  1.0              0.0                  0.0              0.0
```

Check it by hand:

- **The median age is 42.** The six known ages sorted are 28, 34, 39, 45, 51, 62; the middle pair is 39 and 45. Customers 2 and 7 get 42. After filling, the mean age is $343 / 8 = 42.875$ and the spread is 9.701.
- **The first customer's age becomes** $(34 - 42.875) / 9.701 = -0.91$, the first number of the table. The days since login, mean 7.75 and spread 6.38, give $(2 - 7.75) / 6.38 = -0.90$.
- **The width adds up.** 2 numeric columns, plus 3 plans (basic, premium, standard), plus 4 devices (android, ios, web and the word `missing` that stands in for the gap): $2 + 3 + 4 = 9$ columns.
- **The names say where each column came from.** `num__age` is the age column from the block named `num`. `set_output(transform="pandas")` returns a table with those names instead of a bare array; `get_feature_names_out()` returns the same names when you need them elsewhere.

That is the Core of the lesson: fit every learning step on training rows only, put the steps and the model in one `Pipeline`, and send each column to the right steps by name. The next sections build the same thing on a thousand customers, save it, serve it and break it on purpose.

---

## 5. Building a Working Example (Hands-on)

Save this as `customers.py` next to the other programs. It builds the table every later program uses: 1,000 constructed customers with five input columns and a yes/no outcome (`cancelled`), generated from a hidden rule so that we can check the pipeline finds it. About 8% of ages and 6% of devices are missing.

```python
"""customers.py: a constructed table of 1,000 subscription customers, with the mess a real table has.

Constructed (generated from a seed), not measured: the numbers say nothing about any real service.
Numeric columns with gaps, text categories with gaps, one skewed column, and a yes/no outcome.
"""
import numpy as np
import pandas as pd


def make_customers(n=1000, seed=0):
    rng = np.random.default_rng(seed)
    age = np.clip(rng.normal(38, 11, n).round(), 18, 80)
    days_since_login = np.minimum(rng.exponential(6, n).round(), 60)
    monthly_minutes = rng.lognormal(5.0, 0.7, n).round()
    plan = rng.choice(["basic", "standard", "premium"], n, p=[0.5, 0.35, 0.15])
    device = rng.choice(["ios", "android", "web", "tv"], n, p=[0.35, 0.35, 0.25, 0.05])

    # What the outcome depends on (the rule we hide in the data): long silence, low viewing, the basic plan and the web raise the risk.
    logit = (-1.8 + 0.18 * days_since_login - 0.003 * monthly_minutes - 0.02 * (age - 38)
             + np.select([plan == "basic", plan == "premium"], [0.8, -0.8], 0.0) + 0.5 * (device == "web"))
    cancelled = (rng.random(n) < 1 / (1 + np.exp(-logit))).astype(int)

    df = pd.DataFrame({"age": age, "days_since_login": days_since_login, "monthly_minutes": monthly_minutes,
                       "plan": plan, "device": device})
    df.loc[rng.random(n) < 0.08, "age"] = np.nan          # 8% of ages were never entered
    df.loc[rng.random(n) < 0.06, "device"] = np.nan       # 6% of devices were not recorded
    return df, pd.Series(cancelled, name="cancelled")


if __name__ == "__main__":
    X, y = make_customers()
    print(X.head(5).to_string())
    print()
    print("rows:", len(X), " cancelled:", y.mean().round(3))
    print("missing per column:", X.isna().sum().to_dict())
    print("column types:", dict(X.dtypes.astype(str)))
```

**Observed output of `python customers.py` (pandas 3.1.2, numpy 2.5.5):**

```text
    age  days_since_login  monthly_minutes   plan   device
0  39.0               2.0            289.0  basic      ios
1  37.0               4.0            581.0  basic      NaN
2  45.0               3.0            248.0  basic      ios
3  39.0               2.0            159.0  basic  android
4  32.0               3.0             85.0  basic      ios

rows: 1000  cancelled: 0.335
missing per column: {'age': 84, 'days_since_login': 0, 'monthly_minutes': 0, 'plan': 0, 'device': 51}
column types: {'age': 'float64', 'days_since_login': 'float64', 'monthly_minutes': 'float64', 'plan': 'str', 'device': 'str'}
```

### 5.1 The hand-written script

First the script of the opening, as a program. Everything is a pandas line and every statistic comes from the whole table.

```python
"""The hand-written script, the way it usually starts: every step is a pandas line, and every statistic comes from the whole table."""
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split

from customers import make_customers

X, y = make_customers()

df = pd.get_dummies(X, columns=["plan", "device"], dtype=float)          # the columns now depend on which values this table happens to hold
df["age"] = df["age"].fillna(df["age"].median())                         # the median of ALL rows
numbers = ["age", "days_since_login", "monthly_minutes"]
df[numbers] = (df[numbers] - df[numbers].mean()) / df[numbers].std()     # the mean and spread of ALL rows

X_train, X_test, y_train, y_test = train_test_split(df, y, test_size=0.25, stratify=y, random_state=0)
model = LogisticRegression(max_iter=1000).fit(X_train, y_train)
print("hand script  : test AUC", round(roc_auc_score(y_test, model.predict_proba(X_test)[:, 1]), 4))
scores = cross_val_score(LogisticRegression(max_iter=1000), df, y, cv=StratifiedKFold(5, shuffle=True, random_state=0), scoring="roc_auc")
print("hand script  : 5-fold AUC", scores.round(3), "mean", scores.mean().round(4))
print("columns the model was trained on:", list(df.columns))

# A request arrives: one customer, as a one-row table. The same lines run on it.
request = pd.DataFrame([{"age": 41.0, "days_since_login": 9.0, "monthly_minutes": 120.0, "plan": "basic", "device": "ios"}])
request = pd.get_dummies(request, columns=["plan", "device"], dtype=float)
print("\ncolumns the request produced   :", list(request.columns))
try:
    model.predict_proba(request)
except ValueError as error:
    print("predict_proba fails:", str(error).splitlines()[0])
```

**Observed output (scikit-learn 1.10.0):**

```text
hand script  : test AUC 0.7489
hand script  : 5-fold AUC [0.804 0.838 0.807 0.725 0.701] mean 0.775
columns the model was trained on: ['age', 'days_since_login', 'monthly_minutes', 'plan_basic', 'plan_premium', 'plan_standard', 'device_android', 'device_ios', 'device_tv', 'device_web']

columns the request produced   : ['age', 'days_since_login', 'monthly_minutes', 'plan_basic', 'device_ios']
predict_proba fails: The feature names should match those that were passed during fit.
```

Two things to see. The score is fine: test AUC 0.7489, and a five-fold mean of 0.775. Nothing in a score warns you. And the service cannot use the model: the one-row request produced five columns where training had ten, and scikit-learn refused it. That failure is the lucky kind, a loud one, and it appears because the script depended on which values were present.

### 5.2 The same task as one pipeline

```python
"""The same task as a Pipeline: impute, scale and encode inside one object, then compare it with the hand script."""
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer, make_column_selector
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from customers import make_customers

print("scikit-learn", sklearn.__version__, " pandas", pd.__version__, " numpy", np.__version__)
X, y = make_customers()
numbers = ["age", "days_since_login", "monthly_minutes"]
words = ["plan", "device"]

prep = ColumnTransformer([
    ("num", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), numbers),
    ("cat", make_pipeline(SimpleImputer(strategy="constant", fill_value="missing"),
                          OneHotEncoder(handle_unknown="ignore")), words),
])
pipe = Pipeline([("prep", prep), ("model", LogisticRegression(max_iter=1000))])

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
pipe.fit(X_train, y_train)
print("pipeline     : test AUC", round(roc_auc_score(y_test, pipe.predict_proba(X_test)[:, 1]), 4))

# Five-fold cross-validation: the whole pipeline is fitted again on each set of training folds.
cv = StratifiedKFold(5, shuffle=True, random_state=0)
scores = cross_val_score(pipe, X, y, cv=cv, scoring="roc_auc")
print("5-fold AUC   :", scores.round(3), "mean", scores.mean().round(4))

# What the pipeline learned, by name.
names = pipe[:-1].get_feature_names_out()
weights = pipe[-1].coef_[0]
print("\nfeatures going into the model:", len(names))
for name, weight in sorted(zip(names, weights), key=lambda pair: -abs(pair[1])):
    print(f"  {name:<24}{weight:+.2f}")
print("\nbuilding blocks:", list(pipe.named_steps), "->", list(pipe.named_steps["prep"].named_transformers_))

# Columns can also be picked by type instead of by a typed list.
print("numeric columns picked by type:", make_column_selector(dtype_include="number")(X))
print("other columns picked by type  :", make_column_selector(dtype_exclude="number")(X))
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
scikit-learn 1.10.0  pandas 3.1.2  numpy 2.5.5
pipeline     : test AUC 0.7482
5-fold AUC   : [0.804 0.838 0.806 0.725 0.701] mean 0.7749

features going into the model: 11
  num__days_since_login   +1.14
  cat__plan_basic         +0.62
  cat__plan_premium       -0.51
  cat__device_web         +0.38
  num__monthly_minutes    -0.36
  num__age                -0.34
  cat__device_ios         -0.24
  cat__device_tv          +0.19
  cat__device_missing     -0.19
  cat__device_android     -0.14
  cat__plan_standard      -0.11

building blocks: ['prep', 'model'] -> ['num', 'cat']
numeric columns picked by type: ['age', 'days_since_login', 'monthly_minutes']
other columns picked by type  : ['plan', 'device']
```

What to notice:

- **The scores are almost the same, and that is the point.** Test AUC 0.7482 for the pipeline against 0.7489 for the hand script on the same split, and the five-fold mean 0.7749 against 0.775. Scaling and filling were never the dangerous part here, as Section 2 predicted. What the pipeline buys is the rest of the list: one object to save, columns chosen by name, and a one-row request that works.
- **The model found the hidden rule.** The constructed table raises the risk with days since login, with the basic plan and with the web, and lowers it with the premium plan, with viewing time and with age. The signs of the weights say the same: `days_since_login` +1.14, `plan_basic` +0.62, `plan_premium` -0.51, `device_web` +0.38, `monthly_minutes` -0.36, `age` -0.34. Reading the model by name is possible because `get_feature_names_out()` is part of the fitted pipeline.
- **`pipe[:-1]` is the pipeline without its last step.** It is a pipeline in its own right, so `pipe[:-1].get_feature_names_out()` names the 11 columns the model receives.
- **Columns can be picked by type instead of a typed list**, with `make_column_selector`. That is convenient, and it has a cost: a column of the wrong type lands in the wrong block without a sound. Use a list when the set of columns is known and a selector when it is not.

---

## 6. Fit Once, Save, Serve (Hands-on)

The fitted pipeline is one object, so saving it is one call. `joblib` writes it to a file, and the service loads it. There is no fitting code in the service and no training table.

```python
"""Fit once, save one file, load it where the requests arrive."""
import json
import os
import tempfile

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from customers import make_customers

X, y = make_customers()
numbers, words = ["age", "days_since_login", "monthly_minutes"], ["plan", "device"]
pipe = Pipeline([
    ("prep", ColumnTransformer([
        ("num", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), numbers),
        ("cat", make_pipeline(SimpleImputer(strategy="constant", fill_value="missing"), OneHotEncoder(handle_unknown="ignore")), words),
    ])),
    ("model", LogisticRegression(max_iter=1000)),
]).fit(X, y)                                                   # fitted once, on the training table

folder = tempfile.mkdtemp()
path = os.path.join(folder, "churn_pipeline.joblib")
joblib.dump(pipe, path)                                        # one file holds the scaler, the encoder and the model
print("saved one file:", os.path.getsize(path) // 1024, "KB")
served = joblib.load(path)                                     # in the serving process: no fitting code, no training table

# 1. A request: one customer, as the JSON would arrive.
payload = '{"device": "ios", "plan": "basic", "monthly_minutes": 120, "days_since_login": 9, "age": 41}'
request = pd.DataFrame([json.loads(payload)])
print("\nchance of cancelling, one-row request     :", served.predict_proba(request)[0, 1].round(4))

# 2. The same customer inside a batch of 500: the answer does not depend on who else is in the batch.
batch = pd.concat([request, X.sample(499, random_state=1)], ignore_index=True)
print("chance of cancelling, inside a batch of 500:", served.predict_proba(batch)[0, 1].round(4))

# 3. The columns arrive in another order; and a device the model never saw.
shuffled = request[["age", "plan", "device", "monthly_minutes", "days_since_login"]]
print("columns in another order                   :", served.predict_proba(shuffled)[0, 1].round(4))
print("device never seen in training              :", served.predict_proba(request.assign(device="smart fridge"))[0, 1].round(4))

# 4. The same pipeline object fitted here and loaded there gives the same numbers.
print("\nidentical to the object before saving     :", bool(np.array_equal(pipe.predict_proba(X), served.predict_proba(X))))

# 5. What to store beside the file: the versions it was fitted with.
print("\nnote for the file:", json.dumps({"scikit-learn": sklearn.__version__, "pandas": pd.__version__, "numpy": np.__version__,
                                          "columns": numbers + words}))

# The hand script's way of standardising "the data it is given": the answer for one customer depends on the batch.
def hand_z(frame):
    return (frame["days_since_login"] - frame["days_since_login"].mean()) / frame["days_since_login"].std()

print("\nhand script, z of days_since_login for the same customer")
print("  in a batch of 500:", round(hand_z(batch)[0], 3))
print("  in a batch of 5  :", round(hand_z(batch.head(5))[0], 3))
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, joblib 1.6.0):**

```text
saved one file: 4 KB

chance of cancelling, one-row request     : 0.5056
chance of cancelling, inside a batch of 500: 0.5056
columns in another order                   : 0.5056
device never seen in training              : 0.5759

identical to the object before saving     : True

note for the file: {"scikit-learn": "1.10.0", "pandas": "3.1.2", "numpy": "2.5.5", "columns": ["age", "days_since_login", "monthly_minutes", "plan", "device"]}

hand script, z of days_since_login for the same customer
  in a batch of 500: 0.432
  in a batch of 5  : 1.284
```

What to notice:

- **One file holds everything**: the median, the mean and spread, the list of devices and the weights. It was 4 KB here.
- **The same customer gets 0.5056 alone and inside a batch of 500.** This is Rule #37's test: the pipeline's answer does not depend on who else is in the request.
- **The pipeline survives what real requests do.** The same five fields in another order gave the same 0.5056, because columns are looked up by name. A device the model never saw (`smart fridge`) gave 0.5759 instead of an error, because the encoder was built with `handle_unknown="ignore"`, which writes zeros in every device column.
- **The loaded object is identical to the original:** the predictions on all 1,000 rows were exactly equal.
- **The hand script cannot do the second item.** Its z-score for the same customer is 0.432 inside a batch of 500 and 1.284 inside a batch of 5, because each batch is standardised by its own mean. The model would be asked a different question for every batch.
- **Store the versions beside the file.** A pickled pipeline stores the names of its classes and the values in their attributes, not the library, so the library you load it with must be the one you saved it with. Section 12 shows the warning scikit-learn gives when it is not.

**Predict, run, explain.**

1. **Predict.** Delete the `plan` field from the request and call `served.predict_proba`. Will you get an error, a silent answer, or a default?
2. **Run it.**
3. **Explain** what the message tells the service team.

<details>
<summary>Check your prediction</summary>

An error that names the missing column, in the form of the message of Section 8 for a renamed column (`columns are missing: {'days_since_login'}`). The pipeline asks for the five names it was fitted with, so a request that lacks one fails loudly before any number is computed. That is the behaviour you want from a service: a bad request is rejected, not answered with a guess. If you do want a default, add an explicit step that supplies it and test it.

</details>

---

## 7. Tuning Through the Pipeline (Hands-on)

A search over settings must refit the whole pipeline for every candidate, or the tuning itself leaks. `GridSearchCV` does that when you give it the pipeline. Settings inside are reached by joining the step names with two underscores. The pipeline lists every name it has, so you never have to guess.

```python
"""Tuning a setting inside the pipeline: a step__setting name reaches any step, however deep."""
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from customers import make_customers

X, y = make_customers()
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
numbers, words = ["age", "days_since_login", "monthly_minutes"], ["plan", "device"]
pipe = Pipeline([
    ("prep", ColumnTransformer([
        ("num", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), numbers),
        ("cat", make_pipeline(SimpleImputer(strategy="constant", fill_value="missing"), OneHotEncoder(handle_unknown="ignore")), words),
    ])),
    ("model", LogisticRegression(max_iter=1000)),
])

# Every setting has a name made of the step names joined by two underscores. The pipeline lists them.
print([name for name in pipe.get_params() if name.endswith(("strategy", "__alpha", "min_frequency"))])

grid = {
    "prep__num__simpleimputer__strategy": ["median", "mean"],     # step prep -> block num -> imputer -> setting strategy
    "prep__cat__onehotencoder__min_frequency": [None, 30],        # rare categories are merged into one column
    "model__alpha": [0.1, 1.0, 10.0],                             # regularisation strength (1 / C in scikit-learn before 1.10)
}
search = GridSearchCV(pipe, grid, cv=StratifiedKFold(5, shuffle=True, random_state=0), scoring="roc_auc")
search.fit(X_train, y_train)                                      # every candidate refits the WHOLE pipeline on each set of training folds
print("\ncandidates:", len(search.cv_results_["params"]), " fits:", len(search.cv_results_["params"]) * 5)
print("best settings:", search.best_params_)
print("best cross-validated AUC:", round(search.best_score_, 4))
print("AUC on the untouched test rows:", round(search.score(X_test, y_test), 4))
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
['prep__num__simpleimputer__strategy', 'prep__cat__simpleimputer__strategy', 'prep__cat__onehotencoder__min_frequency', 'model__alpha']

candidates: 12  fits: 60
best settings: {'model__alpha': 10.0, 'prep__cat__onehotencoder__min_frequency': None, 'prep__num__simpleimputer__strategy': 'mean'}
best cross-validated AUC: 0.7825
AUC on the untouched test rows: 0.7495
```

What to notice:

- **The names read from the outside in:** `prep__num__simpleimputer__strategy` is the step `prep`, then the block `num`, then the imputer inside it, then its setting. The first line of output lists the names that end in the settings we wanted.
- **12 candidates times 5 folds is 60 fits, and each fit refits the imputers, the scaler, the encoder and the model** on that fold's training rows. The imputer's median and the encoder's rare-category merge are therefore chosen without the validation fold.
- **`alpha` is the strength of the regularisation in scikit-learn 1.10.** It is the old `C` turned upside down ($\alpha = 1/C$); earlier versions call it `C`, and in 1.10 `C` still works but warns that it is deprecated. A search over `model__alpha` of 0.1, 1 and 10 picked 10.
- **The cross-validated AUC of the winner (0.7825) is higher than its AUC on the untouched test rows (0.7495).** The winner was picked because it scored best on those folds, so its fold score is a little optimistic. The test rows were never used to choose, which is why they are the number to report.

---

## 8. Common Mistakes and How to Fix Them (Hands-on)

Five mistakes, each one run. The first and third do not stop the code.

```python
"""Four mistakes that do not crash, or crash with a message worth reading. Same customer table and same split as before."""
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from customers import make_customers

X, y = make_customers()
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
numbers, words = ["age", "days_since_login", "monthly_minutes"], ["plan", "device"]


def build(num_cols, cat_cols):
    prep = ColumnTransformer([
        ("num", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), num_cols),
        ("cat", make_pipeline(SimpleImputer(strategy="constant", fill_value="missing"), OneHotEncoder(handle_unknown="ignore")), cat_cols),
    ])
    return Pipeline([("prep", prep), ("model", LogisticRegression(max_iter=1000))])


def auc(pipe, rows):
    return round(roc_auc_score(y_test, pipe.predict_proba(rows)[:, 1]), 4)


# 1. Columns picked by position. The service sends the same five fields, with two of them in the other order.
by_name = build(numbers, words).fit(X_train, y_train)
by_position = build([0, 1, 2], [3, 4]).fit(X_train.to_numpy(), y_train)
swapped = ["age", "monthly_minutes", "days_since_login", "plan", "device"]
print("1. columns by name vs by position")
print("   same order      : by name", auc(by_name, X_test), " by position", auc(by_position, X_test.to_numpy()))
print("   two fields swapped: by name", auc(by_name, X_test[swapped]), " by position", auc(by_position, X_test[swapped].to_numpy()), "(no error either way)")

# 2. A column is renamed upstream. By name, this is a loud failure, which is what you want.
print("\n2. a renamed column")
try:
    by_name.predict_proba(X_test.rename(columns={"days_since_login": "days_since_last_login"}))
except Exception as error:
    print("  ", type(error).__name__ + ":", str(error)[:90])

# 3. A column nobody listed. The transformer drops it, silently, in training and in serving.
wider = X_train.assign(referrer="search")                  # a column someone added to the table after the lists were written
prep = build(numbers, words).fit(wider, y_train).named_steps["prep"]
print("\n3. a column that is in the table but in no list")
print("   columns the table has   :", list(wider.columns))
print("   what happened to them   :", [(name, columns if name == "remainder" else "used") for name, _, columns in prep.transformers_])
print("   the guard that catches it:", sorted(set(wider.columns) - set(numbers) - set(words)), "is not covered")

# 4. A pandas table out of a one-hot encoder that is sparse.
print("\n4. set_output(transform='pandas') with a sparse encoder")
try:
    ColumnTransformer([("cat", OneHotEncoder(), words)]).set_output(transform="pandas").fit_transform(X_train)
except ValueError as error:
    print("  ", " ".join(str(error).split()))

# 5. An encoder left on its default meets a value it has not seen.
strict = Pipeline([("prep", ColumnTransformer([("cat", OneHotEncoder(), words)])), ("model", LogisticRegression(max_iter=1000))]).fit(X_train, y_train)
print("\n5. a device the encoder never saw, handle_unknown left at its default")
try:
    strict.predict_proba(X_test.head(1).assign(device="smart fridge"))
except ValueError as error:
    print("  ", " ".join(str(error).split()))
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
1. columns by name vs by position
   same order      : by name 0.7482  by position 0.7482
   two fields swapped: by name 0.7482  by position 0.4612 (no error either way)

2. a renamed column
   ValueError: columns are missing: {'days_since_login'}

3. a column that is in the table but in no list
   columns the table has   : ['age', 'days_since_login', 'monthly_minutes', 'plan', 'device', 'referrer']
   what happened to them   : [('num', 'used'), ('cat', 'used'), ('remainder', ['referrer'])]
   the guard that catches it: ['referrer'] is not covered

4. set_output(transform='pandas') with a sparse encoder
   Pandas output does not support sparse data. Set sparse_output=False to output pandas dataframes or disable Pandas output via` ohe.set_output(transform="default").

5. a device the encoder never saw, handle_unknown left at its default
   Found unknown categories ['smart fridge'] in column 1 during transform
```

| Mistake | What you see | Fix |
|---|---|---|
| **Columns chosen by position** (`[0, 1, 2]`) | With two fields swapped, test AUC fell from 0.7482 to 0.4612 and nothing raised an error. The model now treats minutes as days. | Choose columns by name, and pass a DataFrame. A table with names fails when a name is wrong. |
| **A column renamed upstream** | `ValueError: columns are missing: {'days_since_login'}`. | Nothing to fix: this is the loud failure you want. Add the new name to the list. |
| **A new column in no list** | It is dropped, in training and in serving, with no message (`remainder` is `drop` by default). | Check the lists against the table: `set(X.columns) - set(numbers) - set(words)` is empty, or set `remainder="passthrough"` deliberately. |
| **`set_output(transform="pandas")` with a sparse encoder** | `Pandas output does not support sparse data.` | Build the encoder with `sparse_output=False`, as Section 4 does. |
| **`OneHotEncoder()` left on its default** | `Found unknown categories ['smart fridge'] in column 1 during transform`: a service that fails on a new device. | `handle_unknown="ignore"` for zeros, or `"infrequent_if_exist"` with `min_frequency` to send rare and new values to one column. |

A sixth mistake is the one hidden in the middle of a hand-written script: calling `fit_transform` on the test rows. Find the bug in this program, which prints the mean and spread of the test rows after scaling:

```python
"""Find the bug: the test rows look perfectly standardised."""
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

from customers import make_customers

X, y = make_customers()
X_train, X_test, y_train, y_test = train_test_split(X[["days_since_login"]], y, test_size=0.25, stratify=y, random_state=0)

scaler = StandardScaler()
train_z = scaler.fit_transform(X_train)
test_z = scaler.fit_transform(X_test)              # the suspicious line
print("buggy : test mean %+.3f, test spread %.3f" % (test_z.mean(), test_z.std()))

scaler = StandardScaler().fit(X_train)             # learn from the training rows once
test_z = scaler.transform(X_test)                  # only apply afterwards
print("fixed : test mean %+.3f, test spread %.3f" % (test_z.mean(), test_z.std()))
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
buggy : test mean +0.000, test spread 1.000
fixed : test mean +0.027, test spread 0.993
```

The suspicious line is `scaler.fit_transform(X_test)`: it refits the scaler on the test rows, so the test rows come out with a mean of exactly 0.000 and a spread of exactly 1.000, whatever customers they hold. After the fix the mean is +0.027 and the spread 0.993, because the test customers differ a little from the training ones, as they should. **A scaled test set with mean exactly 0 and spread exactly 1 is the symptom.** A pipeline makes this line impossible to write, since `predict` never calls `fit`.

---

## 9. Writing Your Own Transformer (Advanced)

Write your own only when no built-in step does the job. A stateless function is simplest: `FunctionTransformer(np.log1p, feature_names_out="one-to-one")` (the exercise in Section 13 uses it). When the step must **learn** something from the training rows, write a class. The example learns two numbers per column and clips every later row to them, so an extreme value in a request cannot push the model far outside what it has seen.

```python
"""Your own transformer: learn two numbers per column from the training rows, then clip every later row to them."""
import numpy as np
from sklearn.base import BaseEstimator, OneToOneFeatureMixin, TransformerMixin, clone
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.utils.estimator_checks import check_estimator
from sklearn.utils.validation import check_is_fitted, validate_data

from customers import make_customers


class Winsorizer(OneToOneFeatureMixin, TransformerMixin, BaseEstimator):
    """Clip each column to its own low and high percentiles, as learned from the rows given to fit()."""

    def __init__(self, lower=1, upper=99):              # settings only: store them as they came, do nothing else
        self.lower = lower
        self.upper = upper

    def fit(self, X, y=None):
        X = validate_data(self, X, reset=True, ensure_all_finite="allow-nan")   # records n_features_in_ and the column names
        self.low_, self.high_ = np.nanpercentile(X, [self.lower, self.upper], axis=0)   # learned state ends in an underscore
        return self

    def transform(self, X):
        check_is_fitted(self)                           # fail clearly if fit() was never called
        X = validate_data(self, X, reset=False, ensure_all_finite="allow-nan")
        return np.clip(X, self.low_, self.high_)        # read-only: nothing is learned here, and X is not changed

    def __sklearn_tags__(self):                         # tell scikit-learn that missing values may pass through
        tags = super().__sklearn_tags__()
        tags.input_tags.allow_nan = True
        return tags


X, y = make_customers()
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
numbers, words = ["age", "days_since_login", "monthly_minutes"], ["plan", "device"]
pipe = Pipeline([
    ("prep", ColumnTransformer([
        ("num", make_pipeline(SimpleImputer(strategy="median"), Winsorizer(), StandardScaler()), numbers),
        ("cat", make_pipeline(SimpleImputer(strategy="constant", fill_value="missing"), OneHotEncoder(handle_unknown="ignore")), words),
    ])),
    ("model", LogisticRegression(max_iter=1000)),
]).fit(X_train, y_train)

cutter = pipe.named_steps["prep"].named_transformers_["num"]["winsorizer"]
print("learned from the training rows (low, high):")
for name, low, high in zip(numbers, cutter.low_, cutter.high_):
    print(f"  {name:<18}{low:8.1f}{high:8.1f}")
print("test AUC with the clipping step:", round(roc_auc_score(y_test, pipe.predict_proba(X_test)[:, 1]), 4))
print("feature names still work       :", list(pipe.named_steps["prep"].get_feature_names_out())[:4], "...")
print("a clone has forgotten the state:", hasattr(clone(cutter), "low_"), "; its settings:", clone(cutter).get_params())
print("tunable through the pipeline   :", [k for k in pipe.get_params() if k.endswith(("winsorizer__upper"))])

try:
    check_estimator(Winsorizer())
    print("scikit-learn's estimator checks: all passed")
except Exception as error:                              # which check failed, if any
    print("scikit-learn's estimator checks: failed:", " ".join(str(error).split())[:200])
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
learned from the training rows (low, high):
  age                   18.0    62.0
  days_since_login       0.0    30.0
  monthly_minutes       36.0   676.9
test AUC with the clipping step: 0.7473
feature names still work       : ['num__age', 'num__days_since_login', 'num__monthly_minutes', 'cat__plan_basic'] ...
a clone has forgotten the state: False ; its settings: {'lower': 1, 'upper': 99}
tunable through the pipeline   : ['prep__num__winsorizer__upper']
scikit-learn's estimator checks: all passed
```

The rules the class follows, each one the reason something works:

- **`__init__` stores its settings and does nothing else.** `clone` and the grid search rebuild the object from those settings, so anything else done there is lost or repeated. The clone has the settings (`lower`, `upper`) and none of the learned state, which is why `hasattr(clone(cutter), "low_")` is `False`.
- **Learned values end in an underscore** (`low_`, `high_`). That is the convention `check_is_fitted` looks for, and it separates "what I was asked" from "what I learned".
- **`transform` only reads.** It does not change `X` and does not learn. A transformer that updates its state in `transform` leaks the request into the model.
- **`OneToOneFeatureMixin`** supplies `get_feature_names_out` when the output columns are the input columns. A custom step that changes the columns must write its own; without one, the whole pipeline's `get_feature_names_out()` fails with an `AttributeError`, and so does anything built on it.
- **`validate_data`** records the number and names of the columns at fit time and checks them at transform time. The tags method states that missing values may pass through.
- **`check_estimator` is the test.** All of scikit-learn's own checks passed for this class (the one check for array-API input is skipped unless an environment variable is set). Run it on every transformer you write.
- **The step is tunable:** `prep__num__winsorizer__upper` is a name the pipeline lists, so a grid can search the percentile.

Two cautions. A transformer that stores the table it was fitted on (`self.X = X`), or a handle to a framework's computation graph, makes every clone and every saved file carry it. Keep only the summary numbers. And a transformer that needs the labels (a target encoder) must use cross-fitting inside `fit_transform`; use `sklearn.preprocessing.TargetEncoder`, covered in the [categorical encoding lesson](../02-categorical-encoding-onehot-ordinal-and-target-encoding/README.md), before writing one.

---

## 10. The Mathematics Behind It (Advanced)

**The pipeline is a composition.** Write each transformer as a function $T_m$ and the model as $E$. After `fit`, the pipeline's prediction is

$$\hat{y} = E\big(T_M(\cdots T_2(T_1(X)))\big)$$

and each $T_m$ has its learned numbers $\theta_m$ fixed by `fit`. `fit` finds them in order: $\theta_1$ from $X$, then $\theta_2$ from $T_1(X; \theta_1)$, and so on. That is why one leaky step contaminates everything after it.

**A `ColumnTransformer` is a direct sum.** It cuts the columns into groups $J_1, \dots, J_K$ that do not overlap, applies $T_k$ to the group $J_k$, and joins the outputs side by side. If $T_k$ produces $d_k$ columns, the output has $\sum_k d_k$ of them. For the eight customers:

| Block | Columns in | Columns out |
|---|---:|---:|
| `num` | 2 | $d_1 = 2$ |
| `cat` | 2 | $d_2 = 3 + 4 = 7$ |
| Joined | 4 | $d_1 + d_2 = 9$ |

The program checks both statements on the 1,000 customers:

```python
"""The pipeline is the composition of its steps: check it numerically."""
import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from customers import make_customers

X, y = make_customers()
numbers, words = ["age", "days_since_login", "monthly_minutes"], ["plan", "device"]
num = make_pipeline(SimpleImputer(strategy="median"), StandardScaler())
cat = make_pipeline(SimpleImputer(strategy="constant", fill_value="missing"), OneHotEncoder(handle_unknown="ignore", sparse_output=False))
prep = ColumnTransformer([("num", num, numbers), ("cat", cat, words)])
pipe = Pipeline([("prep", prep), ("model", LogisticRegression(max_iter=1000))]).fit(X, y)

Z_by_blocks = np.hstack([pipe["prep"].named_transformers_["num"].transform(X[numbers]),      # block 1 on its own columns
                         pipe["prep"].named_transformers_["cat"].transform(X[words])])       # block 2 on its own columns
print("ColumnTransformer = the blocks side by side:", np.array_equal(pipe["prep"].transform(X), Z_by_blocks), Z_by_blocks.shape)
print("Pipeline = model after preprocessing       :", np.array_equal(pipe.predict_proba(X), pipe["model"].predict_proba(Z_by_blocks)))
```

```text
ColumnTransformer = the blocks side by side: True (1000, 11)
Pipeline = model after preprocessing       : True
```

The output of the joined transformer equals the blocks stacked side by side (11 columns for 1,000 customers: 3 + 3 + 5), and the pipeline's probabilities equal the model's on the preprocessed matrix, exactly.

**Dividing by $n$ or by $n - 1$.** The spread in Section 1 divides by $n$, which is what `StandardScaler` does; scikit-learn's documentation says it uses "a biased estimator for the standard deviation, equivalent to `numpy.std(x, ddof=0)`" and that "the choice of ddof is unlikely to affect model performance". pandas `.std()` divides by $n - 1$. A hand-written script in pandas and a scaler in the service therefore disagree by a factor $\sqrt{n/(n-1)}$:

```python
"""Two standard deviations: divide by n (what StandardScaler uses) or by n - 1 (what pandas .std() uses). Standard library only."""
from math import sqrt
from statistics import mean, pstdev, stdev

days = [2, 9, 14, 1, 5, 21, 3, 7]        # days_since_login of the eight constructed customers
n = len(days)
mu = mean(days)
print(f"n = {n}, mean = {mu}")
print(f"divide by n     : {pstdev(days):.4f}   (StandardScaler, numpy)")
print(f"divide by n - 1 : {stdev(days):.4f}   (pandas .std(), statistics.stdev)")
print(f"ratio {stdev(days) / pstdev(days):.4f} = sqrt(n / (n - 1)) = {sqrt(n / (n - 1)):.4f}")

value = 21
print(f"\nz-score of {value}: {(value - mu) / pstdev(days):.3f} with n, {(value - mu) / stdev(days):.3f} with n - 1")
print(f"with 1,000 rows the ratio is {sqrt(1000 / 999):.4f}: a gap of {100 * (sqrt(1000 / 999) - 1):.2f}%")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
n = 8, mean = 7.75
divide by n     : 6.3787   (StandardScaler, numpy)
divide by n - 1 : 6.8191   (pandas .std(), statistics.stdev)
ratio 1.0690 = sqrt(n / (n - 1)) = 1.0690

z-score of 21: 2.077 with n, 1.943 with n - 1
with 1,000 rows the ratio is 1.0005: a gap of 0.05%
```

For the eight customers the two spreads are 6.3787 and 6.8191, a ratio of 1.0690, and the same value 21 gets $z$ = 2.077 or 1.943. With 1,000 rows the gap is 0.05%. That is harmless for the model, and a good example of a skew that no score will show and that one shared object removes.

---

## 11. Sparse or Dense, and FeatureUnion (Advanced)

A one-hot encoder on a column with thousands of values makes thousands of columns that are almost all zero. A **sparse** matrix stores only the non-zero cells. `ColumnTransformer` returns a sparse matrix when the share of non-zero cells in the joined output is below `sparse_threshold` (0.3 by default) and a dense array otherwise. Measured on a constructed table of 2,000 rows with one id column that can take 3,000 values:

```python
"""Sparse or dense: what a ColumnTransformer hands to the model, measured. The table is constructed (2,000 rows, one column with 3,000 ids)."""
import numpy as np
import pandas as pd
import scipy.sparse as sp
from sklearn.compose import ColumnTransformer
from sklearn.decomposition import PCA
from sklearn.pipeline import FeatureUnion
from sklearn.preprocessing import OneHotEncoder, StandardScaler

rng = np.random.default_rng(0)
n, levels = 2000, 3000
table = pd.DataFrame({
    "campaign_id": rng.integers(0, levels, n).astype(str),       # an id column: 3,000 possible values
    "spend": rng.lognormal(3, 1, n),
    "clicks": rng.poisson(4, n).astype(float),
})


def size_mb(matrix):
    if sp.issparse(matrix):
        return (matrix.data.nbytes + matrix.indices.nbytes + matrix.indptr.nbytes) / 1e6
    return matrix.nbytes / 1e6


for threshold in (0.3, 0.0):
    prep = ColumnTransformer([("num", StandardScaler(), ["spend", "clicks"]), ("cat", OneHotEncoder(handle_unknown="ignore"), ["campaign_id"])],
                             sparse_threshold=threshold)
    out = prep.fit_transform(table)
    kind = "sparse" if sp.issparse(out) else "dense"
    print(f"sparse_threshold={threshold}: {kind} output, shape {out.shape}, {size_mb(out):.2f} MB")

# The share of cells that are not zero decides which one you get at the default.
prep = ColumnTransformer([("num", StandardScaler(), ["spend", "clicks"]), ("cat", OneHotEncoder(), ["campaign_id"])], sparse_threshold=0.3)
out = prep.fit_transform(table)
density = out.nnz / (out.shape[0] * out.shape[1])
print(f"share of cells that are not zero: {density:.4f} (the default switches to dense above {prep.sparse_threshold})")

# FeatureUnion is the other way to join blocks: every branch sees the SAME columns.
numbers = table[["spend", "clicks"]]
union = FeatureUnion([("scaled", StandardScaler()), ("pca", PCA(n_components=1))])
print(f"\nFeatureUnion on the same 2 columns: {union.fit_transform(numbers).shape[1]} output columns (2 scaled + 1 component)")
print(f"ColumnTransformer on 2 numeric columns and 1 id column: {ColumnTransformer([('a', StandardScaler(), ['spend', 'clicks']), ('b', OneHotEncoder(), ['campaign_id'])], sparse_threshold=0.3).fit_transform(table).shape[1]} output columns")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, scipy 1.18.1):**

```text
sparse_threshold=0.3: sparse output, shape (2000, 1447), 0.08 MB
sparse_threshold=0.0: dense output, shape (2000, 1447), 23.15 MB
share of cells that are not zero: 0.0021 (the default switches to dense above 0.3)

FeatureUnion on the same 2 columns: 3 output columns (2 scaled + 1 component)
ColumnTransformer on 2 numeric columns and 1 id column: 1447 output columns
```

- **The same matrix is 0.08 MB sparse and 23.15 MB dense**, 1,447 columns for 2,000 rows (1,445 of the 3,000 ids were drawn, plus 2 numeric columns). About 0.2% of its cells are non-zero. The default switches to dense only above 30%.
- **Forcing dense** with `sparse_threshold=0` costs 8 bytes per cell. By arithmetic, an id column with 50,000 values is 400,000 bytes (400 KB) per row, so a batch of 1,000 rows is 400 MB. That is an engineering estimate from the cell size, not a measurement.
- **Sparse is not always the best form for the model.** Linear models and several others read it directly. A model that needs a dense matrix converts it, and the conversion is the memory spike. If the column has this many values, the better fix is usually a different encoding (a target encoding, hashing, or an embedding), as the [encoding lesson](../02-categorical-encoding-onehot-ordinal-and-target-encoding/README.md) discusses.

`FeatureUnion` is the other way to join blocks, and it answers a different question. `ColumnTransformer` gives **different columns** to different transformers. `FeatureUnion` gives **the same columns** to several transformers and joins what each produces: the last two lines of the output show two numeric columns through a scaler and a one-component PCA giving 3 columns, against the `ColumnTransformer` giving 1,447 from 2 numeric columns and 1 id column.

---

## 12. Saving Safely: Pickle, skops and Versions (Advanced)

`joblib.dump` is pickle with efficient handling of large arrays. What that means, shown rather than asserted:

```python
"""What a saved pipeline is, what loading it can do, and the safer format. Everything runs on a throwaway folder."""
import io
import pickle
import warnings

import joblib
import sklearn
import skops.io as sio
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.exceptions import InconsistentVersionWarning
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from customers import make_customers

X, y = make_customers()
pipe = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)).fit(X[["days_since_login", "monthly_minutes"]], y)

# 1. A pickle stores the NAMES of the classes and the values in their attributes. No method bodies.
blob = pickle.dumps(pipe)
print("1. the pickle holds class names, not code")
for name in (b"sklearn.pipeline", b"sklearn.preprocessing._data", b"StandardScaler", b"mean_"):
    print(f"   contains {name.decode():<30}{name in blob}")


# 2. Loading a pickle runs whatever the file says to run. This one only prints; a hostile one would not.
class Harmless:
    def __reduce__(self):
        return (print, ("   this line was printed by pickle.loads, not by any code of mine",))


print("\n2. loading runs code")
pickle.loads(pickle.dumps(Harmless()))

# 3. The format with no code path: skops. Loading names what it does not trust and refuses until you say yes.
data = sio.dumps(pipe)
untrusted = sio.get_untrusted_types(data=data)
print("\n3. skops")
print("   file size:", len(data) // 1024, "KB; types it asks you to trust:", untrusted)
loaded = sio.loads(data, trusted=untrusted)
print("   same answers after loading:", bool((loaded.predict(X[["days_since_login", "monthly_minutes"]]) == pipe.predict(X[["days_since_login", "monthly_minutes"]])).all()))


# 3b. A class you wrote is not trusted by default, so a file cannot make you import code you did not name.
class Doubler(TransformerMixin, BaseEstimator):
    def fit(self, X, y=None):
        return self

    def transform(self, X):
        return 2 * X


custom = sio.dumps(make_pipeline(Doubler(), StandardScaler()).fit(X[["days_since_login"]]))
print("   with a class of your own:", sio.get_untrusted_types(data=custom))
try:
    sio.loads(custom)
except sio.exceptions.UntrustedTypesFoundException:
    print("   loading without naming it as trusted: refused")

# 4. A file written by another version. Here the version stamp inside the object is changed by hand to simulate it.
state = pipe[0].__getstate__()
state["_sklearn_version"] = "1.4.0"
with warnings.catch_warnings(record=True) as caught:
    warnings.simplefilter("always")
    pipe[0].__setstate__(state)
print("\n4. a different scikit-learn version")
print("   running", sklearn.__version__, "; warning class:", caught[0].category.__name__ if caught else "none")
print("  ", " ".join(str(caught[0].message).split())if caught else "")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, skops 0.16.0):**

```text
1. the pickle holds class names, not code
   contains sklearn.pipeline              True
   contains sklearn.preprocessing._data   True
   contains StandardScaler                True
   contains mean_                         True

2. loading runs code
   this line was printed by pickle.loads, not by any code of mine

3. skops
   file size: 25 KB; types it asks you to trust: []
   same answers after loading: True
   with a class of your own: ['__main__.Doubler']
   loading without naming it as trusted: refused

4. a different scikit-learn version
   running 1.10.0 ; warning class: InconsistentVersionWarning
   Trying to unpickle estimator StandardScaler from version 1.4.0 when using version 1.10.0. This might lead to breaking code or invalid results. Use at your own risk. For more info please refer to: https://scikit-learn.org/stable/model_persistence.html#security-maintainability-limitations
```

- **A pickle holds class names and attribute values, not code.** The saved pipeline contains the text `sklearn.pipeline` and `StandardScaler` and the attribute `mean_`. To load it you must have the same library, at a version that still has those classes.
- **Loading a pickle runs what the file says.** The class in the demonstration only prints, but a hostile file would run anything. Python's documentation says it plainly: "The pickle module is not secure. Only unpickle data you trust." Never load a model file that came from a place you do not control.
- **skops is the format with no code path.** `get_untrusted_types` lists what a file would make you import, and `loads` refuses until you name those types. A plain scikit-learn pipeline asks for nothing; a class you wrote is listed (`__main__.Doubler`) and refused until you trust it. scikit-learn's persistence page recommends `skops.io` when the file's source is a concern.
- **A version mismatch warns.** The demonstration changes the version stamp by hand to simulate a file from scikit-learn 1.4.0, and 1.10.0 raises `InconsistentVersionWarning`, "This might lead to breaking code or invalid results". A warning is the best case. Pin the versions in the serving image, and keep the sidecar note of Section 6 (versions and column names) next to the file.
- **Test the load, not only the save.** The check of Section 6, same probabilities from the loaded object as from the original, is the test to run in the build that produces the file, with the serving image's library.

---

## 13. Practice (Hands-on; the interview questions are Advanced)

### Conceptual questions

1. Why is `scaler.fit_transform(X_test)` wrong, and why does it also make serving impossible for a single customer?
2. Scaling before the split changed accuracy by +0.04 points on average in the tumour experiment. Why is that not a reason to leave it where it is?
3. Selecting columns by name prevents one failure and not another. Which is which?

<details>
<summary>Answers</summary>

1. It learns a new mean and spread from the test rows, so the test rows come out standardised by themselves (mean exactly 0, spread exactly 1, as in Section 8) and the model is scored on numbers it would never see in use. At serving there is one row, whose spread is 0, so the division fails (Section 1).
2. The price of a leak depends on how much the step looks at, and you cannot tell in advance which steps are expensive. The same rule applied to a feature selector turned noise into 0.86 accuracy. Put every fitted step inside, and the question never comes up.
3. Names prevent the silent mix-up of columns by position (0.7482 against 0.4612 in Section 8). They do not catch a new column that is in no list: it is dropped silently, so check the lists against the table.

</details>

### Numerical questions

4. Use the eight customers of Section 4. What is the standardised age of customer 3 (age 51), given the mean 42.875 and spread 9.701?
5. The pipeline of Section 4 is fitted on a ninth customer with `device = "tv"` and `plan = "basic"`. How many columns does it output?

<details>
<summary>Answers</summary>

4. $(51 - 42.875) / 9.701 = 0.84$, the number in row 2 of the table in Section 4.
5. 10. The device column now has five values (android, ios, missing, tv, web), so the output has $2 + 3 + 5 = 10$ columns. This assumes that `missing` is still present among the devices, as it is in the eight-customer table; a table with no gap in `device` would have no `missing` column.

</details>

### Implementation and debugging

6. Find the bug in the program of Section 8 (`debug_refit.py`) and say what you would see after you fix it.
7. **Predict, run, explain.** Add a log transform on `monthly_minutes` only, as its own block of the `ColumnTransformer`, and compare the test AUC with the plain version. Predict first: will it be higher, lower or the same?

<details>
<summary>Answers</summary>

6. `scaler.fit_transform(X_test)` refits the scaler on the test rows. Fit once on the training rows and call `transform` afterwards. After the fix the test mean is +0.027 and the spread 0.993: close to, and not equal to, 0 and 1.
7. The solution routes the minutes column to a block of its own:

```python
"""Solution to implementation exercise 2: a log transform on monthly_minutes only, as its own block."""
import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler

from customers import make_customers

X, y = make_customers()
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)

prep = ColumnTransformer([
    ("num", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), ["age", "days_since_login"]),
    ("minutes", make_pipeline(FunctionTransformer(np.log1p, feature_names_out="one-to-one"), StandardScaler()), ["monthly_minutes"]),
    ("cat", make_pipeline(SimpleImputer(strategy="constant", fill_value="missing"), OneHotEncoder(handle_unknown="ignore")), ["plan", "device"]),
])
pipe = Pipeline([("prep", prep), ("model", LogisticRegression(max_iter=1000))]).fit(X_train, y_train)
print("features:", list(prep.get_feature_names_out())[:4], "...", len(prep.get_feature_names_out()), "in all")
plain = Pipeline([("prep", ColumnTransformer([
    ("num", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), ["age", "days_since_login", "monthly_minutes"]),
    ("cat", make_pipeline(SimpleImputer(strategy="constant", fill_value="missing"), OneHotEncoder(handle_unknown="ignore")), ["plan", "device"]),
])), ("model", LogisticRegression(max_iter=1000))]).fit(X_train, y_train)
print("test AUC with the log   :", round(roc_auc_score(y_test, pipe.predict_proba(X_test)[:, 1]), 4))
print("test AUC without the log:", round(roc_auc_score(y_test, plain.predict_proba(X_test)[:, 1]), 4))
```

```text
features: ['num__age', 'num__days_since_login', 'minutes__monthly_minutes', 'cat__plan_basic'] ... 11 in all
test AUC with the log   : 0.7434
test AUC without the log: 0.7482
```

The log made the test AUC slightly lower (0.7434 against 0.7482), not higher. The constructed outcome depends on the minutes linearly, so a log removes information the model could use. The skew of a column is not a reason by itself to transform it: check on held-out data. This is a prediction you could have got wrong; that is what the run is for.

</details>

### A decision scenario

8. A teammate proposes to standardise the numeric columns in the nightly SQL job and have the service read the finished columns, so that "the pipeline only has to do the model". The training notebook uses the same SQL. What do you ask before you agree?

<details>
<summary>Answer</summary>

Where the mean and spread come from, and whether they are frozen. The service is safe only if the SQL uses numbers learned from the training rows and stored with a version, not a rolling average of "today's data". Then ask how a single new row is handled (it needs the stored numbers, not a batch), what happens to a missing value, and how you will compare the service's output with the notebook's on the same rows (Rule #37). If those answers hold, a feature store does this on purpose ([Module 08](../08-feature-stores-offline-online-and-point-in-time-joins/README.md)). If not, keep the steps in the pipeline.

</details>

### Independent exercise

9. The product team adds a text column, `referrer` (`search`, `email`, `ads`, some missing). Add it to the pipeline of Section 6 and show three things: the pipeline makes columns for it by name, a request with a referrer never seen in training still gets an answer, and the saved and loaded pipeline gives identical probabilities. Constructing the column with a seeded generator is part of the exercise.

<details>
<summary>Solution</summary>

```python
"""Solution to the independent exercise: a new text column with gaps, through the same pipeline, saved and reloaded."""
import io
import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from customers import make_customers

X, y = make_customers()
rng = np.random.default_rng(5)
X["referrer"] = rng.choice(["search", "email", "ads"], len(X), p=[0.5, 0.3, 0.2])    # the new column, constructed
X.loc[rng.random(len(X)) < 0.1, "referrer"] = np.nan                                 # 10% not recorded

numbers, words = ["age", "days_since_login", "monthly_minutes"], ["plan", "device", "referrer"]
pipe = Pipeline([
    ("prep", ColumnTransformer([
        ("num", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), numbers),
        ("cat", make_pipeline(SimpleImputer(strategy="constant", fill_value="missing"), OneHotEncoder(handle_unknown="ignore")), words),
    ])),
    ("model", LogisticRegression(max_iter=1000)),
]).fit(X, y)
print("columns in the table :", list(X.columns))
print("referrer columns it made:", [name for name in pipe["prep"].get_feature_names_out() if "referrer" in name])

request = pd.DataFrame([{"age": 41, "days_since_login": 9, "monthly_minutes": 120, "plan": "basic", "device": "ios", "referrer": "search"}])
new_value = request.assign(referrer="podcast")                                        # a referrer never seen in training
no_value = request.assign(referrer=np.nan)
print("\nknown referrer :", pipe.predict_proba(request)[0, 1].round(4))
print("new referrer   :", pipe.predict_proba(new_value)[0, 1].round(4))
print("no referrer    :", pipe.predict_proba(no_value)[0, 1].round(4))

buffer = io.BytesIO()
joblib.dump(pipe, buffer)
buffer.seek(0)
print("\nsame after save and load:", bool(np.array_equal(joblib.load(buffer).predict_proba(X), pipe.predict_proba(X))))
```

```text
columns in the table : ['age', 'days_since_login', 'monthly_minutes', 'plan', 'device', 'referrer']
referrer columns it made: ['cat__referrer_ads', 'cat__referrer_email', 'cat__referrer_missing', 'cat__referrer_search']

known referrer : 0.5187
new referrer   : 0.5067
no referrer    : 0.5277

same after save and load: True
```

The new column needed one change, adding its name to the list of text columns. The unseen `podcast` and the missing value both got an answer (0.5067 and 0.5277), the known `search` got 0.5187, and the reloaded pipeline matched exactly.

</details>

### Interview questions

#### Beginner

> [!interview]
> What does a scikit-learn `Pipeline` protect you from?

<details><summary>What a strong answer covers</summary>

- Leakage: `fit` learns every step's numbers from the rows given, and cross-validation refits the whole pipeline inside each fold, so validation rows never help choose a median, a mean or a selected column.
- Skew: the same fitted object runs at training and at serving.
- Honest tuning: a grid search over the pipeline refits the preprocessing for every candidate.
- Quote the measurement if you have one: scaling first moved accuracy by +0.04 points on average; selecting 20 of 2,000 noise columns first gave 0.86 against 0.49.

</details>

> [!interview]
> What is the difference between `fit`, `transform` and `fit_transform`?

<details><summary>What a strong answer covers</summary>

- `fit` learns numbers from data (mean, median, categories) and stores them on the object.
- `transform` applies the stored numbers and learns nothing.
- `fit_transform` is `fit` then `transform` on the same rows; use it on training rows only.
- On test or live rows, only `transform` is correct. Calling `fit_transform` on them standardises each batch by itself (Section 8).

</details>

#### Intermediate

> [!interview]
> When would you use `ColumnTransformer`, and when `FeatureUnion`?

<details><summary>What a strong answer covers</summary>

- `ColumnTransformer` sends different columns to different transformers and joins the results; use it for a table of mixed types.
- `FeatureUnion` sends the same columns to several transformers and joins the results; use it for several views of one input (for example a scaled copy and a PCA of the same numbers).
- Output width: $\sum d_k$ for the first; the sum over transformers for the second, as in the 3-column example of Section 11.

</details>

> [!interview]
> A service receives a category it never saw in training, and a field is missing from a request. What happens with your pipeline?

<details><summary>What a strong answer covers</summary>

- Unseen category: with `OneHotEncoder(handle_unknown="ignore")` the row gets zeros in those columns; with the default the service raises `Found unknown categories`. `"infrequent_if_exist"` with `min_frequency` groups rare and unseen values into one column.
- A missing value inside a column: an imputer step fills it (a constant such as `missing` for text, a median for numbers).
- A missing column: the `ColumnTransformer` raises an error naming the column. That is correct behaviour for a bad request; if a default is wanted, add an explicit step and test it.

</details>

#### Advanced

> [!interview]
> An id column has 50,000 values and the inference pod runs out of memory after a one-hot encoder. What is happening and what do you change?

<details><summary>What a strong answer covers</summary>

- A dense one-hot row is $50{,}000 \times 8$ bytes = 400 KB, so a batch of 1,000 rows is 400 MB. `ColumnTransformer` returns a sparse matrix when the non-zero share is below `sparse_threshold`, but any step or model that needs a dense array converts it.
- Measured on a smaller table (Section 11): 0.08 MB sparse against 23.15 MB dense for 2,000 rows by 1,447 columns.
- Changes: keep the data sparse end to end with a model that reads sparse input; merge rare values (`min_frequency`, `max_categories`); or replace the encoding with out-of-fold target encoding, hashing or an embedding.
- Do not say it is an out-of-memory error of the pipeline itself; it is the size of the matrix.

</details>

> [!interview]
> How do you put a target encoder inside a pipeline without leaking the labels?

<details><summary>What a strong answer covers</summary>

- A naive target encoder replaces a category by the mean label of its rows, so a category seen once with label 1 becomes 1.0 and the model learns a shortcut from the row's own label.
- The fix is cross-fitting: in `fit_transform`, encode each internal fold from the other folds, so no row's encoding uses its own label; in `transform`, use encodings from the whole training set. scikit-learn's `TargetEncoder(cv=5, smooth="auto")` (version 1.3 and later) does this.
- Because `fit_transform` and `fit(...).transform(...)` give different training matrices, do not build the training matrix by calling `fit` and then `transform` yourself; let the pipeline call `fit_transform`.

</details>

> [!interview]
> A colleague's custom transformer holds a reference to a large object (a training table, or a deep-learning model with its computation graph). What goes wrong, and what is the rule?

<details><summary>What a strong answer covers</summary>

- Every fitted copy keeps the reference: each fold of a cross-validation, each fit of a grid search that you keep, and every saved file carries it. Memory grows with the number of fits and the file grows with the object.
- The rule: a transformer's learned state is a small set of numbers (`low_`, `high_`), nothing else is stored, and `transform` returns new data and does not change its input.
- For a model that makes embeddings, run it in inference mode, return plain arrays, and keep only what is needed to call it again.
- Correction to a common claim: `GridSearchCV` does not keep every fitted estimator in `cv_results_`; `cross_validate(..., return_estimator=True)` does when asked. Memory trouble comes from what each estimator holds, not from a hidden list.

</details>

The 19 quiz questions for this lesson are in the [Scikit-learn pipelines and ColumnTransformer quiz](/practice/quiz/ml-fe-sklearn-pipelines/).

---

## Further Reading and Sources

- [Kapoor and Narayanan, "Leakage and the reproducibility crisis in machine-learning-based science", *Patterns* 4(9), 2023](https://doi.org/10.1016/j.patter.2023.100804): the survey behind the first source of Why This Matters (17 fields, 294 papers, eight types of leakage). The numbers are quoted from the abstract, read on the [open-access copy](https://pmc.ncbi.nlm.nih.gov/articles/PMC10499856/).
- [Zinkevich, "Rules of Machine Learning: Best Practices for ML Engineering"](https://developers.google.com/machine-learning/guides/rules-of-ml): Rule #37, "Measure Training/Serving Skew", quoted in Why This Matters.
- [Sculley et al., "Hidden Technical Debt in Machine Learning Systems", NeurIPS 2015](https://papers.nips.cc/paper_files/paper/2015/hash/86df7dcfd896fcaf2674f757a2463eba-Abstract.html): the "pipeline jungles" passage (read in the paper's PDF).
- [scikit-learn user guide: Pipelines and composite estimators](https://scikit-learn.org/stable/modules/compose.html): the safety sentence quoted in Why This Matters, and the `ColumnTransformer` guide.
- [scikit-learn: Common pitfalls and recommended practices, data leakage](https://scikit-learn.org/stable/common_pitfalls.html): the recommendation to use a `Pipeline`, with the same scaler example as Section 3.
- [`StandardScaler`](https://scikit-learn.org/stable/modules/generated/sklearn.preprocessing.StandardScaler.html) and [`ColumnTransformer`](https://scikit-learn.org/stable/modules/generated/sklearn.compose.ColumnTransformer.html): the `ddof=0` statement quoted in Section 10, and the defaults `remainder="drop"` and `sparse_threshold=0.3` used in Sections 8 and 11.
- [scikit-learn: Model persistence](https://scikit-learn.org/stable/model_persistence.html), [Python `pickle`](https://docs.python.org/3/library/pickle.html) and [skops persistence](https://skops.readthedocs.io/en/stable/persistence.html): the security statements of Section 12.
- [scikit-learn: toy datasets, Breast cancer Wisconsin (diagnostic)](https://scikit-learn.org/stable/datasets/toy_dataset.html): the 569 tumours and 30 columns of Sections 2 and 3.

## Cheat Sheet

> [!cheatsheet] Pipelines and ColumnTransformer
> ### The moves
> - `Pipeline([("prep", prep), ("model", model)])` or `make_pipeline(...)`: one object; `fit` learns, `predict` only applies.
> - `ColumnTransformer([("num", steps, ["a", "b"]), ("cat", steps, ["c"])])`: columns by name, blocks joined side by side.
> - `.set_output(transform="pandas")` and `.get_feature_names_out()`: names for the columns (a sparse encoder needs `sparse_output=False` first).
> - `cross_val_score(pipe, X, y)`: refits every step in every fold.
> - `GridSearchCV(pipe, {"prep__num__simpleimputer__strategy": [...]})`: step names joined with `__`; `pipe.get_params()` lists them.
> - `joblib.dump(pipe, path)` then `joblib.load(path)`: one file, the same object at serving.
>
> ### Decide
> - A step looks at the data or the labels to decide something: inside the pipeline, no exception.
> - Known set of columns: a typed list. Unknown set: `make_column_selector`, and check the result.
> - New categories may arrive: `OneHotEncoder(handle_unknown="ignore")`.
> - File from a source you do not control: `skops.io`, never pickle or joblib.
> - Your own step needs the labels: use `TargetEncoder`, not a hand-made class.
>
> ### Numbers worth remembering
> - Scaling before the split: +0.04 points mean accuracy gap, at most 0.18 (569 tumours, 30 splits).
> - Choosing 20 of 2,000 noise columns first: 0.857 accuracy; inside the pipeline: 0.491 (truth 0.5).
> - Eight-customer table: 4 columns in, 9 out ($2 + 3 + 4$); median age 42; mean 42.875, spread 9.701.
> - Same customer: 0.5056 alone, in a batch of 500 and after save and load; hand script z 0.432 against 1.284.
> - Columns by position, two swapped: AUC 0.4612 against 0.7482 by name.
> - 2,000 rows by 1,447 columns: 0.08 MB sparse, 23.15 MB dense. $\sqrt{n/(n-1)}$ is 1.069 for $n = 8$ and 1.0005 for $n = 1000$.
>
> ### Traps
> - `fit_transform` on test rows: the test set comes out with mean exactly 0 and spread exactly 1.
> - A column in no list is dropped without a message (`remainder="drop"`).
> - Columns by position: a reordered request is answered with nonsense, no error.
> - `OneHotEncoder()` on its default: a new category at serving raises an error.
> - A one-row request scaled by "its own" statistics: spread 0, or a different answer in every batch.
>
> ### Before you ship
> - [ ] Every learning step is inside the pipeline; nothing is fitted before the split.
> - [ ] Columns are chosen by name, and the lists cover every column of the table.
> - [ ] A one-row request, a batch of 500 and the reloaded file give the same probability.
> - [ ] Unseen category, missing value and missing column each give the behaviour you chose.
> - [ ] Versions of scikit-learn, pandas, numpy and the column names are stored beside the file.

## Next

Continue to **[Module 06: Preventing Training-Serving Skew and Target Leakage](../06-preventing-training-serving-skew-and-target-leakage/README.md)**, which takes the pipeline of this lesson as given and looks for the leaks and skews that a pipeline cannot see: features that contain the outcome, and features computed differently at training and at serving.

[← Previous Module](../04-feature-selection-filter-wrapper-and-embedded/README.md) | [Track Overview](../README.md) | [Next Module →](../06-preventing-training-serving-skew-and-target-leakage/README.md)
