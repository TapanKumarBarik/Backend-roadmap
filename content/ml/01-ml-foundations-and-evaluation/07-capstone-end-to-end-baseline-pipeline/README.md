# Module 07: Capstone: End-to-End Baseline ML Pipeline

**Optional warm-up:** [Download the 01-baseline starter and checker](/downloads/ml/01-baseline.zip). Extract it, complete `starter.py`, and run `python check.py`. This small check prepares one skill for the full assignment below.

> **Prerequisites:** Modules [00](../00-what-is-machine-learning/README.md) to [06](../06-probability-calibration-and-error-analysis/README.md) of this track.  
> **Estimated Time to Complete:** 6 to 10 hours for the capstone, plus about 60 minutes for the build-up, the lab and the two real-data workflows  
> **Target Audience:** Anyone who has worked through Track 01 and wants to prove, to a checker that cannot be argued with, that they can build a baseline that is honest

> [!TIP]
> **The Golden Rule of a Baseline Pipeline:** The first model's job is not to be clever; it is to be **honest**. Use only what is known at the moment of prediction, remove what would let the model cheat, validate the way it will be used (the past predicting the future), compare with a simple rule, make the probabilities mean what they say, choose the threshold from costs, and find where it fails. A baseline that does all of that is worth more than a better-scoring model that does not, because it is the yardstick for everything that comes after.

---

## Why This Matters

Every module of this track taught one way in which an evaluation lies: a model that memorizes (Module 00), the wrong question (01), leakage (02), a noisy or optimistic estimate (03), overfitting (04), the wrong metric (05), probabilities that do not mean what they say and failures hidden by an average (06). In real projects these errors arrive together, in one data set, and the first model built on that data becomes the number everyone remembers.

This capstone gives you such a data set, with every trap of the track built in on purpose, and a **checker** that trains your pipeline, scores it on customers who signed up **after** your data ends, and compares what you claimed with what happened. A pipeline that looks excellent in a notebook (cross-validated average precision **0.861**) is in this module too; on future customers it scores **0.174** and passes 2 of 8 checks. The reference pipeline claims 0.171, scores 0.239 and passes all 8.

```mermaid
flowchart TD
    TRAIN["Months 1-18 Data"] -->|"Drop leakage &<br/>household-group split"| FIT["Baseline Model + Calibrator"]
    FIT -->|"Cost-optimal threshold<br/>(30 vs 2)"| EVAL["Temporal Holdout (Months 19-24)"]
    EVAL -->|"Slice AP + report.json"| CHK["Checker (8/8 Honest Checks)"]

    classDef in fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    classDef proc fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef out fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    class TRAIN in;
    class FIT,EVAL proc;
    class CHK out;
```

## Build It Up: Who Gets a Call?

### By Hand: Ten Patients, One Event

The capstone asks for a threshold chosen from costs. Here is the same decision on real data, small enough to do on paper. The data is the diabetes set that ships with scikit-learn (442 patients; Efron, Hastie, Johnstone and Tibshirani, "Least Angle Regression", 2004), and the rare event is "disease progression a year later of at least 250", which 65 of the 442 patients (14.7%) have. The costs are the capstone's, used here as illustrative numbers: an event nobody called costs **30**, a call costs **2**. A logistic regression trained on 150 patients gives each other patient a probability. These are its answers for the first ten of 146 patients it had never seen:

| Patient | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Score | 0.085 | 0.030 | 0.165 | 0.018 | 0.058 | 0.539 | 0.005 | 0.085 | 0.062 | 0.061 |
| Event | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |

The rule is "call a patient when the probability is at least t".

**Pause here.** On paper: what do these ten patients cost at t = 0.50, at t = 0.07, and if nobody is called? Which threshold would you choose?

<details><summary>Check your answer</summary>

At 0.50 only patient 6 (0.539) is called, and he is the one with the event: one call, **cost 2**. At 0.07 four patients are called (1, 3, 6 and 8), the event is still found: four calls, **cost 8**. Calling nobody leaves the event missed: **cost 30**. On these ten, 0.50 is the cheapest, and the ten patients "prove" a rule the capstone's checker would fail. The sample holds a single event, and its score happened to be 0.539. One event is not evidence about a threshold; the next patient with an event may score 0.12, and then 0.50 misses it at a cost of 30.

</details>

### The Slow Way: The Cost of Every Threshold

The direct approach is to try every threshold on all 146 validation patients (a different 146 than the test patients) and count calls and misses. It needs a loop and nothing else. What it costs is events: the validation patients hold 22, and each miss is worth 15 calls, so the answer is decided by a handful of patients.

### One Change at a Time: Choose on One Set, Judge on Another

The change is the discipline of the capstone: pick the threshold on the validation patients, then read its cost on the test patients, which played no part in the choice. The program uses the standard library only, so you can run it here. It prints all three steps.

```python
"""A threshold chosen from costs, by hand, by loop, and by one change. Real data: the diabetes data set that ships with scikit-learn (442 patients) and the rare event
'disease progression a year later of at least 250' (14.7% of the patients). A logistic regression was trained on 150 patients; below are its probabilities for 146 patients
to choose a threshold on (validation) and for 146 more to judge on (test), rounded to 3 decimals, with what really happened. The costs are the capstone's:
a patient with the event whom nobody called costs 30, a call costs 2 (illustrative numbers, as in the capstone)."""
MISSED, CALL = 30, 2

VAL_SCORE = [
    0.348, 0.026, 0.008, 0.444, 0.642, 0.075, 0.233, 0.056, 0.003, 0.049, 0.247, 0.491, 0.015, 0.021, 0.013, 0.056, 0.034, 0.514, 0.221, 0.016, 0.031,
    0.078, 0.732, 0.015, 0.007, 0.031, 0.064, 0.128, 0.011, 0.071, 0.840, 0.046, 0.077, 0.011, 0.101, 0.590, 0.018, 0.081, 0.101, 0.007, 0.073, 0.041,
    0.650, 0.085, 0.780, 0.008, 0.217, 0.002, 0.338, 0.009, 0.106, 0.280, 0.810, 0.003, 0.010, 0.049, 0.028, 0.110, 0.153, 0.034, 0.070, 0.004, 0.298,
    0.004, 0.082, 0.279, 0.809, 0.130, 0.155, 0.010, 0.174, 0.296, 0.085, 0.005, 0.032, 0.024, 0.015, 0.024, 0.507, 0.241, 0.092, 0.035, 0.006, 0.593,
    0.039, 0.403, 0.006, 0.189, 0.046, 0.175, 0.098, 0.500, 0.157, 0.165, 0.029, 0.233, 0.049, 0.016, 0.098, 0.005, 0.428, 0.023, 0.032, 0.228, 0.338,
    0.018, 0.012, 0.217, 0.023, 0.621, 0.127, 0.181, 0.012, 0.428, 0.248, 0.098, 0.040, 0.079, 0.011, 0.010, 0.086, 0.135, 0.020, 0.016, 0.054, 0.037,
    0.397, 0.079, 0.337, 0.131, 0.004, 0.065, 0.018, 0.013, 0.069, 0.035, 0.026, 0.001, 0.004, 0.033, 0.003, 0.019, 0.304, 0.096, 0.169, 0.023,
]
VAL_LABEL = "10001000000000000000000000010000100100100000100000010000010000101110000000000010000100000000010100001000100000000100010000000000000000000000001000"
TEST_SCORE = [
    0.085, 0.030, 0.165, 0.018, 0.058, 0.539, 0.005, 0.085, 0.062, 0.061, 0.080, 0.115, 0.228, 0.518, 0.016, 0.004, 0.064, 0.011, 0.469, 0.003, 0.005,
    0.088, 0.106, 0.014, 0.114, 0.067, 0.008, 0.108, 0.021, 0.023, 0.152, 0.013, 0.014, 0.210, 0.013, 0.637, 0.165, 0.021, 0.009, 0.220, 0.542, 0.451,
    0.135, 0.006, 0.203, 0.216, 0.008, 0.017, 0.006, 0.064, 0.080, 0.120, 0.038, 0.802, 0.088, 0.084, 0.313, 0.057, 0.015, 0.380, 0.640, 0.008, 0.640,
    0.021, 0.104, 0.024, 0.007, 0.031, 0.016, 0.052, 0.456, 0.021, 0.358, 0.052, 0.106, 0.017, 0.549, 0.007, 0.023, 0.088, 0.211, 0.032, 0.118, 0.318,
    0.054, 0.058, 0.034, 0.013, 0.166, 0.057, 0.030, 0.022, 0.062, 0.018, 0.015, 0.224, 0.044, 0.506, 0.087, 0.046, 0.011, 0.860, 0.212, 0.129, 0.028,
    0.131, 0.074, 0.028, 0.006, 0.017, 0.113, 0.258, 0.020, 0.009, 0.016, 0.104, 0.010, 0.024, 0.636, 0.020, 0.007, 0.034, 0.046, 0.017, 0.026, 0.399,
    0.028, 0.034, 0.093, 0.251, 0.070, 0.901, 0.102, 0.011, 0.008, 0.270, 0.104, 0.664, 0.009, 0.081, 0.084, 0.259, 0.012, 0.326, 0.066, 0.061,
]
TEST_LABEL = "00000100000001001000000001000000010100000100000000000100100010100000000010001000000000000000000001000101000000100000001000000100010000000100000000"
val = [(s, int(c)) for s, c in zip(VAL_SCORE, VAL_LABEL)]
test = [(s, int(c)) for s, c in zip(TEST_SCORE, TEST_LABEL)]


def cost(rows, threshold):
    called = [(s, y) for s, y in rows if s >= threshold]
    missed = sum(1 for s, y in rows if s < threshold and y == 1)
    return missed * MISSED + len(called) * CALL


print("== by hand: the first ten test patients, a call at 0.50 or at 0.07 ==")
print(f"{'score':>7} {'event':>6} {'called at 0.50':>15} {'called at 0.07':>15}")
for s, y in test[:10]:
    print(f"{s:>7.3f} {y:>6} {'yes' if s >= 0.5 else 'no':>15} {'yes' if s >= 0.07 else 'no':>15}")
print(f"cost at 0.50: {cost(test[:10], 0.5)}   cost at 0.07: {cost(test[:10], 0.07)}   nobody called: {cost(test[:10], 2.0)}")

print()
print("== the slow way: the cost of every threshold on the 146 validation patients (a few of 99) ==")
print(f"{'threshold':>10} {'called':>7} {'missed':>7} {'cost':>6}")
for t in (0.02, 0.05, 0.07, 0.10, 0.20, 0.30, 0.50, 0.70):
    called = sum(1 for s, y in val if s >= t)
    missed = sum(1 for s, y in val if s < t and y == 1)
    print(f"{t:>10.2f} {called:>7} {missed:>7} {cost(val, t):>6}")

print()
print("== one change: choose the threshold on the validation patients, judge it on the test patients ==")
grid = [round(i / 100, 2) for i in range(1, 100)]
best = min(grid, key=lambda t: cost(val, t))
print(f"cheapest threshold on validation: {best:.2f} (cost {cost(val, best)}); the rule 'call when p x {MISSED} > {CALL}' gives {CALL / MISSED:.3f}")
print(f"{'on the 146 test patients':>26} {'cost':>6}")
for name, t in ((f"threshold {best:.2f} (from costs)", best), ("threshold 0.50", 0.5), ("call everybody", 0.0), ("call nobody", 2.0)):
    print(f"{name:>26} {cost(test, t):>6}")
print(f"events in the test patients: {sum(y for _, y in test)}; found at {best:.2f}: {sum(1 for s, y in test if s >= best and y == 1)}; found at 0.50: {sum(1 for s, y in test if s >= 0.5 and y == 1)}")
```

**Observed output (Python 3.13.14):**

```text
== by hand: the first ten test patients, a call at 0.50 or at 0.07 ==
  score  event  called at 0.50  called at 0.07
  0.085      0              no             yes
  0.030      0              no              no
  0.165      0              no             yes
  0.018      0              no              no
  0.058      0              no              no
  0.539      1             yes             yes
  0.005      0              no              no
  0.085      0              no             yes
  0.062      0              no              no
  0.061      0              no              no
cost at 0.50: 2   cost at 0.07: 8   nobody called: 30

== the slow way: the cost of every threshold on the 146 validation patients (a few of 99) ==
 threshold  called  missed   cost
      0.02     108       0    216
      0.05      79       0    158
      0.07      73       0    146
      0.10      55       3    200
      0.20      37       7    284
      0.30      24      11    378
      0.50      13      16    506
      0.70       5      20    610

== one change: choose the threshold on the validation patients, judge it on the test patients ==
cheapest threshold on validation: 0.07 (cost 146); the rule 'call when p x 30 > 2' gives 0.067
  on the 146 test patients   cost
threshold 0.07 (from costs)    194
            threshold 0.50    326
            call everybody    292
               call nobody    630
events in the test patients: 21; found at 0.07: 19; found at 0.50: 11
```

![The cost of every decision threshold on 146 validation and 146 test patients. The curve falls steeply from calling everybody (292 on the test patients) to a minimum near 0.07, then climbs towards 630 for calling nobody; a threshold of 0.50 costs 326.](images/cost-by-threshold.svg)

*Cost against threshold for the logistic regression on real patients (figure script `m01_07_capstone.py`).*

What to read in the output:

- **On the ten patients 0.50 costs 2 and 0.07 costs 8,** the reverse of what the full sample says. One event cannot choose a threshold.
- **On the 146 validation patients the cost is 146 at 0.07, 506 at 0.50 and 610 at 0.70:** at 0.07 the program calls 73 patients and misses no event, because one missed event costs as much as 15 calls.
- **The chosen 0.07 is close to the rule `call when p x 30 > 2`,** which gives 0.067, if the probabilities are right. That is why the capstone's reference pipeline calibrates the model and finds a threshold of 0.05.
- **On the 146 test patients the chosen threshold costs 194 against 326 at 0.50,** a difference of 132. It finds 19 of the 21 events, 0.50 finds 11. The cost on test (194) is higher than on validation (146): the threshold was picked on the validation patients, so its validation cost is optimistic.
- **A threshold of 0.50 costs more than calling everybody (292):** a default is not a decision until a cost chose it.

### Try It: Put the Mistakes Back

The reference pipeline of this capstone passes all eight checks. The lab holds six decisions that you can reverse one at a time or together: use the ticket column, keep the duplicates, estimate with a random split, use a forest as it comes, skip the calibration, fix the threshold at 0.5. Each of the 64 combinations was run through the capstone's own checker on customers who signed up later, so the checks, the reported score, the score on future customers and the cost of the threshold are all measured, not guessed.

<!-- play: baseline-decisions-lab -->

Things to try:

- **The reference pipeline:** 8 of 8 checks; it reported 0.171 and scored 0.239 on future customers; its threshold of 0.05 costs 9,688, against 17,344 at 0.50 and 17,550 for calling nobody.
- **The ticket column alone** fails 3 checks: the reported score rises to 0.874 while the score on future customers falls to 0.219, the ECE rises to 0.0915, and the threshold it picks (0.37) costs 17,550 on future customers, exactly what calling nobody costs.
- **Duplicates alone** fail one check, the count. The score on future customers is 0.239 and the cost 9,770, against 0.239 and 9,688. A failing check is not always a much worse model, and the checker is a list of practices, not a score.
- **A random split alone** fails the check on the description of the split, but its estimate (0.186) is *below* the 0.239 the future customers got, not above it. Here the split's honesty is about method; Workflow 2 measures how much the split matters on real data.
- **Threshold 0.5 alone passes all 8 checks** (the check compares 0.5 with itself), yet it costs 17,344 where the reference costs 9,688. Read the cost cells, not only the score of checks.
- **A forest with no repair** passes 8 checks and has an ECE of 0.0267, but scores 0.214 on future customers and its threshold costs 10,924 against 9,688; the logistic regression without calibration passes 8 and has 0.0288, against 0.0281 for the reference. With a model this close to calibrated, the check cannot tell them apart; section 4 shows where it can.
- **All six together** pass 1 of 8: reported 0.862, scored 0.159, and the threshold costs 17,550, the same as calling nobody. This is close to the notebook pipeline of section 4, which reported 0.861 and scored 0.174.

---

---

## 1. The Brief

A subscription service wants to call customers who are likely to cancel within 90 days and offer them a retention deal. You have one row per customer who signed up in months 1 to 18 and whether they cancelled (`churned`). Build the pipeline that scores new customers.

**Costs, given by the business:** a churner nobody called costs **30**; a retention call costs **2** whether or not the customer would have left.

**Deliverables:**

1. `solution.py` with `train(frame)` returning a fitted model and `predict_proba(model, frame)` returning one probability of churn per row. The checker calls both.
2. `report.json`, written by your `solution.py`, with these keys:

| Key | What it must contain |
| :--- | :--- |
| `split` | How you validated, in words |
| `features` | The columns your model uses |
| `duplicate_rows_removed` | How many exact duplicate rows you dropped |
| `cv_average_precision` | Your estimate of average precision on future customers: `mean` and `std` |
| `baseline_average_precision` | What simple baselines score with the same validation |
| `threshold`, `threshold_reason` | The probability above which you call, and why |
| `slices`, `weakest_slice` | Average precision by region, and the region where the model is weakest |

**The data dictionary:**

| Column | Meaning | Known at prediction time? |
| :--- | :--- | :--- |
| `customer_id`, `household_id` | Identifiers | Yes, but they carry no transferable signal |
| `signup_month` | 1 to 18 in your data; the checker's customers are months 19 to 24 | Yes |
| `region`, `device`, `plan`, `monthly_fee` | Account details | Yes |
| `tenure_months`, `support_calls_90d`, `usage_hours_30d`, `late_payments_12m` | Behaviour so far | Yes |
| `cancellation_ticket` | 1 if the customer opened a cancellation request | **Read the description again** |
| `churned` | 1 if the customer cancelled within 90 days | The label |

The data is generated, so that the checker can produce future customers by the same process; nothing in it is a real person.

---

## 2. The Files

Everything is plain Python with pandas and scikit-learn (the same environment as Modules 00 to 06: Python 3.13.14, scikit-learn 1.9.1, NumPy 2.5.5, pandas 3.1.1). This capstone is Python only: the checker imports your pipeline and trains it in the same process.

### The data generator: `churn_data.py`

```python
"""The capstone's data: a subscription service's customers, one row per customer, and whether they cancelled within 90 days (churned).
It is generated, so that the checker can create 'future' customers the same way, and it contains the traps of this track on purpose:
a column written after the outcome, duplicated rows, households whose members behave alike, a slow drift over time, and one region
where the recorded features say nothing about churn. Usage: python churn_data.py  (writes churn_train.csv: signup months 1 to 18)"""
import csv
import math
import random

COLUMNS = ["customer_id", "household_id", "signup_month", "region", "device", "plan", "monthly_fee", "tenure_months",
           "support_calls_90d", "usage_hours_30d", "late_payments_12m", "cancellation_ticket", "churned"]
PLANS = {"basic": 9.0, "plus": 15.0, "pro": 29.0}


def generate(seed, first_month, last_month, customers_per_month=400):
    rng = random.Random(seed)
    rows, customer, household = [], 0, 0
    for month in range(first_month, last_month + 1):
        made = 0
        while made < customers_per_month:
            household += 1
            family_effect = rng.gauss(0, 1.0)  # members of one household share habits, so they churn alike
            for _ in range(rng.choice([1, 1, 1, 2, 2, 3])):
                customer += 1
                made += 1
                region = rng.choice(["north", "south", "east", "west"])
                plan = rng.choices(list(PLANS), weights=[5, 3, 2])[0]
                tenure = rng.randint(1, 60)
                calls = min(12, int(rng.expovariate(0.6)))
                usage = round(max(0.0, rng.gauss(30, 14)), 1)
                late = min(6, int(rng.expovariate(1.1)))
                if region == "west":  # the recorded features carry no signal for these customers
                    logit = -2.0 + 0.6 * family_effect
                else:
                    logit = (-2.2 + 0.80 * late + 0.40 * calls - 0.045 * usage - 0.025 * tenure
                             + {"basic": 0.3, "plus": 0.0, "pro": -0.4}[plan] + 0.015 * (month - 12) + 0.6 * family_effect)
                churned = 1 if rng.random() < 1 / (1 + math.exp(-logit)) else 0
                ticket = 1 if rng.random() < (0.93 if churned else 0.02) else 0  # opened when the customer asks to cancel: after the fact
                rows.append([f"C{seed % 1000:03d}{customer:06d}", f"H{seed % 1000:03d}{household:06d}", month, region,
                             rng.choice(["ios", "android", "web"]), plan, PLANS[plan], tenure, calls, usage, late, ticket, churned])
                if rng.random() < 0.04:  # the same customer exported twice
                    rows.append(list(rows[-1]))
    return rows


def write(path, rows):
    with open(path, "w", newline="", encoding="utf-8") as handle:
        out = csv.writer(handle)
        out.writerow(COLUMNS)
        out.writerows(rows)


if __name__ == "__main__":
    rows = generate(seed=2026, first_month=1, last_month=18)
    write("churn_train.csv", rows)
    print(f"wrote churn_train.csv: {len(rows)} rows, {sum(r[-1] for r in rows) / len(rows):.1%} churned")
```

```text
$ python churn_data.py
wrote churn_train.csv: 7500 rows, 7.4% churned
```

Read it once to understand the data, then work only from `churn_train.csv` as you would with a real export.

### Your starting point: `solution.py`

```python
"""Your capstone pipeline. Fill in the three functions, run `python solution.py` to write report.json, then `python check_capstone.py`.
The checker calls train() on churn_train.csv and predict_proba() on customers who signed up later, so both must work on a pandas DataFrame
with the columns of churn_train.csv (the future rows have no 'churned' column, and their cancellation_ticket is always 0)."""
import json

import pandas as pd


def train(frame: pd.DataFrame):
    """Return a fitted model. Decide what to do with duplicates, which columns are legitimate, and how to get calibrated probabilities."""
    raise NotImplementedError


def predict_proba(model, frame: pd.DataFrame):
    """Return one probability of churn per row of `frame`, in order."""
    raise NotImplementedError


def build_report(data: pd.DataFrame) -> dict:
    """Evaluate honestly and return the report. Required keys: split, features, duplicate_rows_removed,
    cv_average_precision {mean, std}, baseline_average_precision, threshold, threshold_reason, slices, weakest_slice."""
    raise NotImplementedError


if __name__ == "__main__":
    report = build_report(pd.read_csv("churn_train.csv"))
    json.dump(report, open("report.json", "w", encoding="utf-8"), indent=2)
    print(json.dumps(report, indent=2))
```

### The checker: `check_capstone.py`

```python
"""The capstone checker. It trains YOUR pipeline (solution.py) on churn_train.csv, scores it on customers who signed up AFTER the training
data (months 19 to 24, generated by the same process), and checks your report.json against what really happened.
Usage: python check_capstone.py [solution_module]   (default: solution)"""
import importlib
import json
import sys

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score

from churn_data import COLUMNS, generate

MISSED_CHURNER, CONTACT = 30.0, 2.0  # the costs given in the brief: a churner nobody called, and one retention call
REGIONS = ["east", "north", "south", "west"]


def ece(probability, label, bins=10):
    index = np.minimum((probability * bins).astype(int), bins - 1)
    total = 0.0
    for b in range(bins):
        mask = index == b
        if mask.any():
            total += mask.mean() * abs(probability[mask].mean() - label[mask].mean())
    return total


def cost(probability, label, threshold):
    called = probability >= threshold
    return float(((~called) & (label == 1)).sum() * MISSED_CHURNER + called.sum() * CONTACT)


def main():
    name = sys.argv[1] if len(sys.argv) > 1 else "solution"
    solution = importlib.import_module(name)
    report = json.load(open(f"report_{name}.json" if name != "solution" else "report.json", encoding="utf-8"))
    train = pd.read_csv("churn_train.csv")
    future = pd.DataFrame(generate(seed=7, first_month=19, last_month=24, customers_per_month=1000), columns=COLUMNS).drop_duplicates()
    y = future["churned"].to_numpy()
    # At the moment of prediction a customer has not asked to cancel yet: the ticket column is empty for everyone.
    future["cancellation_ticket"] = 0

    model = solution.train(train)
    p = np.asarray(solution.predict_proba(model, future.drop(columns=["churned"])), dtype=float)
    probe = future.drop(columns=["churned"]).copy()
    probe["cancellation_ticket"] = 1
    p_probe = np.asarray(solution.predict_proba(model, probe), dtype=float)  # if the model reads the column, its answers move

    future_ap = average_precision_score(y, p)
    rule_ap = average_precision_score(y, future["late_payments_12m"] + future["support_calls_90d"])
    by_region = {r: average_precision_score(y[future["region"] == r], p[(future["region"] == r).to_numpy()]) for r in REGIONS}
    exact_duplicates = int(train.duplicated().sum())
    threshold = float(report.get("threshold", 0.5))

    checks = [
        ("no column recorded after the outcome is used",
         "cancellation_ticket" not in report.get("features", []) and float(np.max(np.abs(p - p_probe))) < 1e-9,
         f"largest change in a prediction when cancellation_ticket is set to 1: {float(np.max(np.abs(p - p_probe))):.4f}"),
        ("the exact duplicate rows were found and removed",
         report.get("duplicate_rows_removed") == exact_duplicates,
         f"report says {report.get('duplicate_rows_removed')}, the training file has {exact_duplicates}"),
        ("the reported estimate is honest (within 0.10 of the future average precision)",
         abs(report["cv_average_precision"]["mean"] - future_ap) <= 0.10,
         f"reported {report['cv_average_precision']['mean']:.3f}, on future customers {future_ap:.3f}"),
        ("the split is described as time- or group-aware",
         any(word in report.get("split", "").lower() for word in ("time", "month", "group", "household")),
         f"split: {report.get('split', '')!r}"),
        ("the model beats the simple rule (late payments + support calls) on future customers",
         future_ap > rule_ap,
         f"model {future_ap:.3f}, rule {rule_ap:.3f}"),
        ("the probabilities are calibrated (ECE at most 0.04 on future customers)",
         ece(p, y) <= 0.04,
         f"ECE {ece(p, y):.4f}"),
        ("the threshold is chosen from the costs (no worse than 0.5 on future customers)",
         cost(p, y, threshold) <= cost(p, y, 0.5),
         f"cost at your threshold {threshold:.2f}: {cost(p, y, threshold):,.0f}; at 0.50: {cost(p, y, 0.5):,.0f}; calling nobody: {cost(p, y, 2.0):,.0f}"),
        ("the weakest region is found",
         report.get("weakest_slice") == min(by_region, key=by_region.get),
         "future average precision by region: " + ", ".join(f"{r} {v:.3f}" for r, v in by_region.items())),
    ]
    passed = 0
    for title, ok, detail in checks:
        passed += bool(ok)
        print(f"[{'PASS' if ok else 'FAIL'}] {title}\n        {detail}")
    print(f"\n{passed} of {len(checks)} checks passed")


if __name__ == "__main__":
    main()
```

The checker generates customers for months **19 to 24** (1,000 a month, a different random seed), sets `cancellation_ticket` to 0 for all of them because nobody has asked to cancel at the moment of prediction, trains your pipeline on `churn_train.csv`, and runs eight checks:

| Check | What it tests | Module |
| :--- | :--- | :--- |
| No after-the-fact column | Your predictions do not change when `cancellation_ticket` is set to 1 | 02 |
| Duplicates removed | Your count equals the number of exact duplicate rows | 02 |
| An honest estimate | Your reported average precision is within 0.10 of the future one | 02, 03 |
| A time- or group-aware split | Your `split` says how you respected time or households | 02, 03 |
| Beats a simple rule | Average precision above the rule "late payments + support calls" | 00, 05 |
| Calibrated | Expected calibration error at most 0.04 on future customers | 06 |
| Threshold from costs | The cost at your threshold is no worse than at 0.5 | 05 |
| The weakest slice | Your `weakest_slice` is the region with the lowest future average precision | 06 |

---

## 3. Milestones

Work in this order. Each step names the module that teaches it.

1. **Frame it (Module 01).** Write down T, E and P: what is predicted, for whom, at what moment, and what decision it drives. What does a cancellation ticket mean in time?
2. **Inspect the data (Module 02).** Count rows, customers, households, exact duplicates, the churn rate by month and by region. Find the columns that would not exist at the moment of prediction.
3. **Design the validation (Modules 02, 03).** Your model will score customers who sign up later. Make your validation do the same, and check whether households can cross your split.
4. **Build the baselines (Modules 00, 05).** The positive rate, and a simple rule. Score them with your validation.
5. **Fit a first model (Module 04).** A simple, regularized model first; read the learning curve before reaching for a bigger one.
6. **Calibrate (Module 06).** Check the reliability of the probabilities on held-out data and calibrate on data the model did not train on.
7. **Choose the threshold (Module 05).** From the costs of 30 and 2, on validation predictions.
8. **Slice the errors (Module 06).** Average precision by region (and anything else you suspect); name the weakest slice.
9. **Write `report.json` and run the checker.** Read every failing line as a finding about your pipeline, not about the checker.

---

## 4. The Pipeline That Looks Good in a Notebook

Here is a pipeline that many first attempts resemble: every column, a random 5-fold split, a random forest, a threshold of 0.5.

```python
"""The pipeline that looks good in a notebook: every column, a random split, a default threshold. It is here to show what the checker catches."""
import json

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import average_precision_score
from sklearn.model_selection import KFold, cross_val_predict

DROP = ["customer_id", "household_id", "churned"]


def features(frame):
    return pd.get_dummies(frame.drop(columns=[c for c in DROP if c in frame.columns]), columns=["region", "device", "plan"], dtype=float)


def train(frame):
    X = features(frame)
    model = RandomForestClassifier(n_estimators=200, random_state=0).fit(X, frame["churned"])
    model.columns_ = list(X.columns)
    return model


def predict_proba(model, frame):
    return model.predict_proba(features(frame).reindex(columns=model.columns_, fill_value=0.0))[:, 1]


if __name__ == "__main__":
    data = pd.read_csv("churn_train.csv")
    X, y = features(data), data["churned"]
    oof = cross_val_predict(RandomForestClassifier(n_estimators=200, random_state=0), X, y, cv=KFold(5, shuffle=True, random_state=0), method="predict_proba")[:, 1]
    by_region = {r: average_precision_score(y[data.region == r], oof[(data.region == r).to_numpy()]) for r in sorted(data.region.unique())}
    report = {"split": "random 5-fold", "features": list(X.columns), "duplicate_rows_removed": 0,
              "cv_average_precision": {"mean": float(average_precision_score(y, oof)), "std": 0.0},
              "threshold": 0.5, "weakest_slice": min(by_region, key=by_region.get)}
    json.dump(report, open("report_naive.json", "w", encoding="utf-8"), indent=2)
    print(json.dumps(report["cv_average_precision"]), report["weakest_slice"])
```

```text
$ python naive.py
{"mean": 0.8608653758093687, "std": 0.0} west
```

A cross-validated average precision of **0.861** looks like an excellent model. The checker disagrees:

```text
$ python check_capstone.py naive
[FAIL] no column recorded after the outcome is used
        largest change in a prediction when cancellation_ticket is set to 1: 0.9600
[FAIL] the exact duplicate rows were found and removed
        report says 0, the training file has 296
[FAIL] the reported estimate is honest (within 0.10 of the future average precision)
        reported 0.861, on future customers 0.174
[FAIL] the split is described as time- or group-aware
        split: 'random 5-fold'
[FAIL] the model beats the simple rule (late payments + support calls) on future customers
        model 0.174, rule 0.196
[FAIL] the probabilities are calibrated (ECE at most 0.04 on future customers)
        ECE 0.0841
[PASS] the threshold is chosen from the costs (no worse than 0.5 on future customers)
        cost at your threshold 0.50: 17,550; at 0.50: 17,550; calling nobody: 17,550
[PASS] the weakest region is found
        future average precision by region: east 0.181, north 0.190, south 0.339, west 0.149

2 of 8 checks passed
```

What each failure means:

- **The model reads `cancellation_ticket`.** Setting it to 1 moves a prediction by 0.96. In training, a ticket is almost the label itself; at the moment of prediction nobody has opened one, so the model's best signal is gone.
- **On future customers it scores 0.174**, below the simple rule (0.196). The 0.861 measured the leak, not churn.
- **Its probabilities are not calibrated** for the world it will meet (ECE 0.0841), and with every future customer below 0.5 the threshold of 0.5 calls **nobody**: the cost is the same as doing nothing (17,550). The threshold check "passes" only because 0.5 is compared with itself; a threshold is not a decision until a cost chose it.
- **Duplicates were not counted and the split ignored time.** Each is a failed practice, but measured alone on the reference pipeline (table in this section) neither inflates the estimate: it reports 0.169 with duplicates and 0.186 with a random split, against 0.239 on future customers. The leaked column moves it to 0.874.

### Which Mistake Costs What: All 64 Combinations, Measured

Stretch goal 1 asks you to put the mistakes back one at a time. The lab above is that experiment run for you: the reference pipeline with each of six decisions reversed, through the checker, in all 64 combinations (the figure script `m01_07_capstone.py` runs them). The single mistakes:

| Mistake put back | Checks passed | Reported AP | AP on future customers | ECE | Threshold | Cost | Cost at 0.50 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| none (the reference) | 8 of 8 | 0.171 | 0.239 | 0.0281 | 0.05 | 9,688 | 17,344 |
| ticket column used | 5 of 8 | 0.874 | 0.219 | 0.0915 | 0.37 | 17,550 | 17,550 |
| duplicates kept | 7 of 8 | 0.169 | 0.239 | 0.0267 | 0.05 | 9,770 | 17,370 |
| random split | 7 of 8 | 0.186 | 0.239 | 0.0281 | 0.05 | 9,688 | 17,344 |
| forest, no repair | 8 of 8 | 0.179 | 0.214 | 0.0267 | 0.10 | 10,924 | 17,176 |
| no calibration | 8 of 8 | 0.171 | 0.239 | 0.0288 | 0.04 | 9,702 | 17,322 |
| threshold 0.5 | 8 of 8 | 0.171 | 0.239 | 0.0281 | 0.50 | 17,344 | 17,344 |
| all six | 1 of 8 | 0.862 | 0.159 | 0.0847 | 0.50 | 17,550 | 17,550 |

![Horizontal bars of the checks passed out of 8: the reference 8, the ticket column 5, duplicates kept 7, a random split 7, a forest with no repair 8, no calibration 8, threshold 0.5 8, all six together 1.](images/checks-by-mistake.svg)

*Checks passed when one decision is put back (lab data).*

![For five pipelines, a dumbbell from the average precision each one reported to the average precision it scored on future customers. The reference reported 0.171 and scored 0.239; with the ticket column the pipeline reported 0.874 and scored 0.219.](images/reported-vs-future.svg)

*What each pipeline reported against what happened (lab data).*

- **Only the ticket column is expensive in the score.** Alone it fails 3 checks, reports 0.874, scores 0.219 and ruins the threshold. Apart from the ticket column and the threshold, no single mistake moves the cost of the threshold by more than 1,236 against the reference.
- **The checker does not see a bad threshold.** The threshold of 0.5 alone passes 8 of 8 and costs 17,344 against 9,688, because the check compares the threshold with 0.5 itself. That is the lesson of section 4 turned into a number.
- **Mistakes add up on different checks.** The three that fail alone (ticket, duplicates, random split) fail 3, 1 and 1 checks; together with the other three the pipeline passes 1.

---

## 5. Stretch Goals

Once your pipeline passes all eight checks:

1. **Measure each trap separately.** Starting from your pipeline, put back one mistake at a time (the ticket column, a random split, the duplicates, no calibration) and record which checks fail and how far the estimate moves. The lab and the table in section 4 do this for the reference pipeline; do it for yours and compare.
2. **A stronger model.** Try gradient boosting with the same validation. Does it beat your baseline on future customers by more than the noise between folds? Is it as well calibrated?
3. **Drift.** The checker's months are later than yours. Compare your validation folds month by month; is the churn rate moving? What does a model that uses `signup_month` do differently from one that does not, and which model families can follow a trend beyond the months they saw?
4. **The weakest region.** Look at the customers of the weakest region. Is anything in the recorded features related to their churn at all? What would you ask the business to start recording?
5. **Households.** Members of one household behave alike. Show whether a household-level feature (computed only from information available at prediction time) helps, and how you would validate it without leakage.

---

## 6. Reflection Questions

Answer these in a paragraph each, as you would in a design review:

1. Why did the naive pipeline's estimate (0.861) fail so badly on future customers, and which single sentence in the data dictionary should have stopped it?
2. Your validation estimate and the future score will not be equal. In which direction would you rather be wrong, and why?
3. What did the simple rule teach you about how much signal the features carry?
4. A manager asks for "the model's accuracy". What do you answer instead, and with which numbers?
5. The weakest region's churn cannot be predicted from these features. What do you recommend: exclude it, treat it with a rule, or collect new data? What are the risks of each?

---

## 7. A Reference Pipeline (Open It After Your Own Attempt)

<details><summary>reference.py, its report, and the checker's verdict</summary>

```python
"""A reference pipeline that passes every check: duplicates removed, no after-the-fact column, forward-in-time validation, a baseline, calibrated
probabilities, a threshold from the costs, and a slice report. Run: python reference.py  (writes report_reference.json)"""
import json

import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

NUMERIC = ["signup_month", "monthly_fee", "tenure_months", "support_calls_90d", "usage_hours_30d", "late_payments_12m"]
CATEGORICAL = ["region", "device", "plan"]
LEVELS = {"region": ["east", "north", "south", "west"], "device": ["android", "ios", "web"], "plan": ["basic", "plus", "pro"]}
MISSED_CHURNER, CONTACT = 30.0, 2.0
FOLDS = [(9, 12), (12, 15), (15, 18)]  # train on months 1..a, validate on months a+1..b: always the past predicting the future


def features(frame):
    """Only what is known when a customer signs up and while they are active. Not the ids, not cancellation_ticket (written after the outcome)."""
    columns = [frame[NUMERIC].astype(float)]
    for name in CATEGORICAL:
        columns.append(pd.DataFrame({f"{name}={level}": (frame[name] == level).astype(float) for level in LEVELS[name]}, index=frame.index))
    return pd.concat(columns, axis=1)


def make_model():
    return CalibratedClassifierCV(make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)), method="sigmoid", cv=5)


def train(frame):
    frame = frame.drop_duplicates()
    return make_model().fit(features(frame), frame["churned"])


def predict_proba(model, frame):
    return model.predict_proba(features(frame))[:, 1]


def cost(probability, label, threshold):
    called = probability >= threshold
    return float(((~called) & (label == 1)).sum() * MISSED_CHURNER + called.sum() * CONTACT)


if __name__ == "__main__":
    raw = pd.read_csv("churn_train.csv")
    data = raw.drop_duplicates()
    scores, rule_scores, held_out = [], [], []
    for last_train, last_valid in FOLDS:
        past = data[data.signup_month <= last_train]
        future = data[(data.signup_month > last_train) & (data.signup_month <= last_valid)]
        p = predict_proba(train(past), future)
        scores.append(average_precision_score(future.churned, p))
        rule_scores.append(average_precision_score(future.churned, future.late_payments_12m + future.support_calls_90d))
        held_out.append(future.assign(p=p))
    pooled = pd.concat(held_out)
    grid = np.round(np.arange(0.01, 1.0, 0.01), 2)
    threshold = float(min(grid, key=lambda t: cost(pooled.p.to_numpy(), pooled.churned.to_numpy(), t)))
    by_region = {r: average_precision_score(g.churned, g.p) for r, g in pooled.groupby("region")}
    report = {
        "split": "forward in time by signup month (train on months 1..a, validate on the next three); households never span months",
        "features": list(features(data).columns),
        "duplicate_rows_removed": int(len(raw) - len(data)),
        "cv_average_precision": {"mean": float(np.mean(scores)), "std": float(np.std(scores)), "folds": [round(s, 4) for s in scores]},
        "baseline_average_precision": {"rule: late payments + support calls": float(np.mean(rule_scores)), "positive rate": float(data.churned.mean())},
        "threshold": threshold,
        "threshold_reason": f"minimises {MISSED_CHURNER:.0f} per missed churner + {CONTACT:.0f} per retention call on the forward validation predictions",
        "slices": {r: round(v, 4) for r, v in by_region.items()},
        "weakest_slice": min(by_region, key=by_region.get),
    }
    json.dump(report, open("report_reference.json", "w", encoding="utf-8"), indent=2)
    print(json.dumps(report, indent=2))
```

```text
$ python reference.py
{
  "split": "forward in time by signup month (train on months 1..a, validate on the next three); households never span months",
  "features": [
    "signup_month",
    "monthly_fee",
    "tenure_months",
    "support_calls_90d",
    "usage_hours_30d",
    "late_payments_12m",
    "region=east",
    "region=north",
    "region=south",
    "region=west",
    "device=android",
    "device=ios",
    "device=web",
    "plan=basic",
    "plan=plus",
    "plan=pro"
  ],
  "duplicate_rows_removed": 296,
  "cv_average_precision": {
    "mean": 0.17139276736326906,
    "std": 0.00396590870387727,
    "folds": [
      0.1762,
      0.1714,
      0.1665
    ]
  },
  "baseline_average_precision": {
    "rule: late payments + support calls": 0.14710762028251756,
    "positive rate": 0.07398667406996114
  },
  "threshold": 0.05,
  "threshold_reason": "minimises 30 per missed churner + 2 per retention call on the forward validation predictions",
  "slices": {
    "east": 0.2782,
    "north": 0.3257,
    "south": 0.3456,
    "west": 0.1016
  },
  "weakest_slice": "west"
}
```

```text
$ python check_capstone.py reference
[PASS] no column recorded after the outcome is used
        largest change in a prediction when cancellation_ticket is set to 1: 0.0000
[PASS] the exact duplicate rows were found and removed
        report says 296, the training file has 296
[PASS] the reported estimate is honest (within 0.10 of the future average precision)
        reported 0.171, on future customers 0.239
[PASS] the split is described as time- or group-aware
        split: 'forward in time by signup month (train on months 1..a, validate on the next three); households never span months'
[PASS] the model beats the simple rule (late payments + support calls) on future customers
        model 0.239, rule 0.196
[PASS] the probabilities are calibrated (ECE at most 0.04 on future customers)
        ECE 0.0281
[PASS] the threshold is chosen from the costs (no worse than 0.5 on future customers)
        cost at your threshold 0.05: 9,688; at 0.50: 17,344; calling nobody: 17,550
[PASS] the weakest region is found
        future average precision by region: east 0.396, north 0.311, south 0.423, west 0.155

8 of 8 checks passed
```

What it does, and why:

- **Features:** everything known at sign-up and during the customer's life so far, **including `signup_month`**, and nothing written after the outcome. A linear model can follow a slow trend in the month beyond the training months; a tree cannot (Module 02, Workflow 3).
- **Validation:** three forward folds (train on months 1 to 9, 12 and 15; validate on the next three months). Households are created within a month, so they never straddle a fold.
- **Baseline:** the simple rule scores 0.147 on average across the folds (0.170, 0.155, 0.117); the model beats it in every fold (0.176, 0.171, 0.167).
- **Calibration:** a logistic regression wrapped in sigmoid calibration with internal cross-validation; ECE on future customers 0.0281.
- **Threshold:** 0.05, chosen from the costs on the forward validation predictions. On future customers it costs **9,688** against 17,344 at a threshold of 0.5 and 17,550 for calling nobody.
- **Slices:** the west region has the lowest average precision (0.102 in validation, 0.155 on future customers) because its churn is not related to the recorded features.
- **Honesty, not precision:** the estimate (0.171) is lower than the future score (0.239). The future months have a slightly higher churn rate, and average precision rises with the base rate (Module 05); a pessimistic estimate of this size is acceptable, an optimistic one is not.

</details>

---

## 8. Two Baseline Habits on Real Data

The capstone's data is generated, so the checker can know the right answer. These two workflows use real data that ships with scikit-learn and statsmodels (nothing is downloaded) and show two habits the capstone relies on. Environment: Python 3.13.14, scikit-learn 1.10.0, NumPy 2.5.5, statsmodels 0.15.

### Workflow 1: A Baseline Ladder With Its Noise

The rungs of a baseline: do nothing, one rule on one measurement, a simple model, then flexible models. The diabetes data again, with the rare event "progression of at least 250" (65 of 442 patients). Each rung is scored by average precision over 5 x 5-fold stratified cross-validation, so there are 25 scores per rung, and the program prints their spread, not only their mean.

```python
"""A baseline ladder with its noise. Real data: the diabetes data set that ships with scikit-learn (442 patients), the rare event 'progression a year later of at least 250'
(65 patients, 14.7%). Four rungs, from nothing to a flexible model, scored by average precision over 5 x 5-fold stratified cross-validation (25 scores each). The rule
is the single measurement with the best ROC AUC on the training part of each fold."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, roc_auc_score
from sklearn.model_selection import RepeatedStratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print(f"scikit-learn {sklearn.__version__}")
X, progression = load_diabetes(return_X_y=True, scaled=False)
y = (progression >= 250).astype(int)
names = ["age", "sex", "bmi", "bp", "s1", "s2", "s3", "s4", "s5", "s6"]
print(f"{len(y)} patients, {int(y.sum())} with the event ({y.mean():.1%})\n")
scores = {"positive rate": [], "one-measurement rule": [], "logistic regression": [], "random forest": [], "boosted trees": []}
chosen = []
for train, test in RepeatedStratifiedKFold(n_splits=5, n_repeats=5, random_state=0).split(X, y):
    scores["positive rate"].append(average_precision_score(y[test], np.full(len(test), y[train].mean())))
    aucs = [roc_auc_score(y[train], X[train, j]) for j in range(10)]
    j = int(np.argmax(np.abs(np.array(aucs) - 0.5)))
    sign = 1 if aucs[j] >= 0.5 else -1
    chosen.append(names[j])
    scores["one-measurement rule"].append(average_precision_score(y[test], sign * X[test, j]))
    models = {
        "logistic regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)),
        "random forest": RandomForestClassifier(n_estimators=200, random_state=0),
        "boosted trees": GradientBoostingClassifier(n_estimators=100, max_depth=2, random_state=0),
    }
    for name, model in models.items():
        scores[name].append(average_precision_score(y[test], model.fit(X[train], y[train]).predict_proba(X[test])[:, 1]))
print(f"the rule's measurement, over the 25 folds: " + ", ".join(f"{n} x{chosen.count(n)}" for n in sorted(set(chosen))))
print(f"{'rung':>22} {'mean AP':>8} {'std':>6} {'worst':>6} {'best':>6}")
for name, v in scores.items():
    print(f"{name:>22} {np.mean(v):>8.3f} {np.std(v, ddof=1):>6.3f} {min(v):>6.3f} {max(v):>6.3f}")
print()
rule = np.array(scores["one-measurement rule"])
for name in ("logistic regression", "random forest", "boosted trees"):
    diff = np.array(scores[name]) - rule
    print(f"{name:>22} minus the rule: mean {diff.mean():+.3f}, beats it in {int((diff > 0).sum())} of 25 folds")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, NumPy 2.5.5):**

```text
scikit-learn 1.10.0
442 patients, 65 with the event (14.7%)

the rule's measurement, over the 25 folds: bmi x25
                  rung  mean AP    std  worst   best
         positive rate    0.147  0.001  0.146  0.148
  one-measurement rule    0.528  0.109  0.332  0.774
   logistic regression    0.579  0.131  0.283  0.884
         random forest    0.571  0.119  0.336  0.747
         boosted trees    0.532  0.119  0.293  0.700

   logistic regression minus the rule: mean +0.051, beats it in 19 of 25 folds
         random forest minus the rule: mean +0.043, beats it in 18 of 25 folds
         boosted trees minus the rule: mean +0.004, beats it in 14 of 25 folds
```

- **The yardstick is the positive rate:** 0.147, with almost no spread (0.001). Everything above it is signal.
- **A rule on one measurement (body-mass index, chosen in all 25 folds) reaches 0.528.** The logistic regression reaches 0.579, the forest 0.571, the boosted trees 0.532.
- **The spread across the 25 folds (0.109 to 0.131) is larger than the gaps between the rungs.** The logistic regression beats the rule by 0.051 on average and in 19 of 25 folds; the boosted trees by 0.004, in 14 of 25. The folds share their training data, so the 25 scores are not independent, but the lesson is plain: a flexible model has not earned its place until it beats the simple rule by more than this noise.
- **The capstone's rule** ("late payments + support calls") plays the same part: 0.196 on future customers, a number the reference had to beat.

### Workflow 2: A Time-Ordered Baseline, Random Split Against Forward Folds

Real data with an order: 203 quarters of US macroeconomic data from 1959Q1 (statsmodels' `macrodata`, compiled from FRED). The question: will the unemployment rate be higher next quarter than this quarter? The program scores a logistic regression with a random 5-fold split and with four forward folds (train on the quarters before, test on the next 40; 22 in the last fold), next to two baselines: the positive rate and "it rose this quarter, so it will rise".

```python
"""A baseline ladder on time-ordered real data, with a random split and with forward folds. US macroeconomic data, 203 quarters from 1959Q1 (the macrodata set that ships
with statsmodels, compiled from FRED, the Federal Reserve Bank of St. Louis). The question: will the unemployment rate be higher next quarter than this quarter? Features known
at the end of a quarter: GDP growth, the change in unemployment, the change in the real interest rate, inflation, the unemployment rate and the real interest rate.
202 quarters have a next quarter; 33.7% of them are 'higher'."""
import numpy as np
import statsmodels.api as sm
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score
from sklearn.model_selection import KFold, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

d = sm.datasets.macrodata.load_pandas().data
d["growth"] = np.log(d.realgdp).diff() * 100
d["d_unemp"] = d.unemp.diff()
d["d_realint"] = d.realint.diff()
d["next_higher"] = (d.unemp.shift(-1) > d.unemp).astype(int)
d = d.dropna().reset_index(drop=True)
X = d[["growth", "d_unemp", "d_realint", "infl", "unemp", "realint"]].to_numpy()
y = d.next_higher.to_numpy()
n = len(y)
print(f"{n} quarters with a next quarter, {y.mean():.1%} higher\n")
model = lambda: make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000))
persistence = (d.d_unemp > 0).astype(int).to_numpy()  # "it rose this quarter, so it rises next quarter"

oof = cross_val_predict(model(), X, y, cv=KFold(5, shuffle=True, random_state=0), method="predict_proba")[:, 1]
print(f"random 5-fold on all {n} quarters: average precision {average_precision_score(y, oof):.3f}")
print("forward folds: train on the quarters before, test on the next 40 (22 in the last fold)")
print(f"{'train quarters':>15} {'test quarters':>14} {'logistic':>9} {'persistence':>12} {'positive rate':>14}")
fold_scores, parts_p, parts_y = [], [], []
for first, last in ((60, 100), (100, 140), (140, 180), (180, n)):
    p = model().fit(X[:first], y[:first]).predict_proba(X[first:last])[:, 1]
    parts_p.append(p)
    parts_y.append(y[first:last])
    fold_scores.append(average_precision_score(y[first:last], p))
    print(f"{'1 to ' + str(first):>15} {str(first + 1) + ' to ' + str(last):>14} {fold_scores[-1]:>9.3f} {average_precision_score(y[first:last], persistence[first:last]):>12.3f} {average_precision_score(y[first:last], np.full(last - first, y[:first].mean())):>14.3f}")
pooled_p, pooled_y = np.concatenate(parts_p), np.concatenate(parts_y)
print(f"pooled over the four forward folds ({len(pooled_y)} quarters): logistic {average_precision_score(pooled_y, pooled_p):.3f}, persistence {average_precision_score(y[60:], persistence[60:]):.3f}, positive rate {pooled_y.mean():.3f}")
print(f"mean of the four fold scores {np.mean(fold_scores):.3f}, std {np.std(fold_scores, ddof=1):.3f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, statsmodels 0.15):**

```text
202 quarters with a next quarter, 33.7% higher

random 5-fold on all 202 quarters: average precision 0.714
forward folds: train on the quarters before, test on the next 40 (22 in the last fold)
 train quarters  test quarters  logistic  persistence  positive rate
        1 to 60      61 to 100     0.794        0.604          0.375
       1 to 100     101 to 140     0.847        0.604          0.275
       1 to 140     141 to 180     0.652        0.465          0.300
       1 to 180     181 to 202     0.842        0.731          0.455
pooled over the four forward folds (142 quarters): logistic 0.722, persistence 0.590, positive rate 0.338
mean of the four fold scores 0.784, std 0.091
```

- **Here the two splits agree:** average precision 0.714 with the random split, 0.722 pooled over the forward folds. The capstone's random split lied because of the leaked column and a drifting rate; this data has neither, and the habit that matters is to **measure the difference** instead of assuming it.
- **The folds disagree with each other far more than the splits do:** 0.794, 0.847, 0.652 and 0.842, a mean of 0.784 and a standard deviation of 0.091. A single forward fold of 40 quarters is a noisy estimate.
- **Both baselines are beaten, by different margins:** persistence scores 0.590 and the positive rate 0.338 on the same 142 quarters, against 0.722 for the logistic regression.

---

## Further Reading and Sources

- [Zinkevich, "Rules of Machine Learning: Best Practices for ML Engineering"](https://developers.google.com/machine-learning/guides/rules-of-ml) — Rule #4, "keep the first model simple and get the infrastructure right", is the spirit of this capstone.
- [scikit-learn: Common pitfalls and recommended practices](https://scikit-learn.org/stable/common_pitfalls.html) — the leakage rules the checker enforces.
- [scikit-learn: Probability calibration](https://scikit-learn.org/stable/modules/calibration.html) — the calibration methods used in the reference.
- [Kapoor and Narayanan, "Leakage and the Reproducibility Crisis in ML-based Science" (arXiv 2207.07048)](https://arxiv.org/abs/2207.07048) — a survey of leakage errors in 17 fields and 329 papers, and a taxonomy of 8 types of leakage, of which a feature recorded after the outcome is one.
- [scikit-learn: `average_precision_score`](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.average_precision_score.html), [`RepeatedStratifiedKFold`](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.RepeatedStratifiedKFold.html) and [cross-validation of time series](https://scikit-learn.org/stable/modules/cross_validation.html#cross-validation-of-time-series-data) — the metric and the splits of Workflows 1 and 2.
- Data: the [diabetes data set of scikit-learn](https://scikit-learn.org/stable/datasets/toy_dataset.html) (442 patients; Efron, Hastie, Johnstone and Tibshirani, ["Least Angle Regression"](https://hastie.su.domains/Papers/LARS/LeastAngle_2002.pdf), Annals of Statistics, 2004) and the [`macrodata` set of statsmodels](https://www.statsmodels.org/stable/datasets/generated/macrodata.html) (US quarterly macroeconomic data, compiled from FRED).

## Cheat Sheet

> [!cheatsheet] Baseline ML pipeline
> ### The moves
> - `drop_duplicates()` before any split; report how many rows went.
> - Forward folds: train on months `1..a`, validate on the next months.
> - `CalibratedClassifierCV(model, method="sigmoid", cv=5)` makes probabilities mean what they say.
> - Threshold from costs: minimise `30 x missed + 2 x calls` over a grid on validation predictions.
> - `average_precision_score(y, p)` for a rare event; compare with the positive rate.
>
> ### Decide
> - Call when `p x cost_missed > cost_call`: 2/32 = 0.067 here.
> - Choose the threshold on validation, read its cost on data that played no part.
> - Keep a model only if it beats the one-measurement rule by more than the fold spread.
> - A column written after the outcome never goes in, whatever it scores.
>
> ### Numbers worth remembering
> - Notebook pipeline: reported 0.861, scored 0.174 on future customers, 2 of 8 checks.
> - Reference: reported 0.171, scored 0.239, ECE 0.0281, 8 of 8.
> - Threshold 0.05 cost 9,688; 0.50 cost 17,344; calling nobody 17,550.
> - Ticket column alone: reported 0.874, scored 0.219.
> - 25-fold AP: rule 0.528, logistic regression 0.579, spread 0.109 to 0.131.
>
> ### Traps
> - Threshold 0.5 alone passed 8 of 8 checks and cost 17,344.
> - Ten patients with one event made 0.50 look cheapest (2 against 8).
> - On the diabetes data a random split and forward folds agreed (0.714, 0.722); measure, do not assume.
> - A validation cost of 146 became 194 on test patients.
>
> ### Before you ship
> - [ ] No column known only after the outcome.
> - [ ] Duplicates counted and removed.
> - [ ] Estimate from folds that go forward in time.
> - [ ] Beats the simple rule, with the fold spread stated.
> - [ ] ECE checked on later data.
> - [ ] Threshold chosen from costs, cost read on held-out data.
> - [ ] Error rate per slice, weakest slice named.

## Next

You have finished Track 01. Return to the **[Track 01 Overview](../README.md)**, or continue with **[Track 02: Math for Machine Learning](../../02-math-for-machine-learning/README.md)**.
