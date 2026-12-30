# Delayed Labels and Feature Freshness

## What You Will Learn

- Say what a training table can honestly contain on a given day when the label arrives weeks after the event, and build it "as of" that day with a function you can test.
- Measure, on a seeded constructed table, how much training on the last N days understates the positive rate (a 30-day window showed 48% of the true rate) and what that does to the model: its probabilities shrink, while its ranking barely moves.
- Check feature freshness before a model ships: a feature that is fresh in training and a day old when served took the AUC from 0.972 to 0.528 here, and two small checks catch a stale value at serving and a value that was not yet readable at training.

## Before You Start

- [Preventing training-serving skew and target leakage](../06-preventing-training-serving-skew-and-target-leakage/README.md) for what target leakage is and why a feature must be computed the same way in training and in serving. This lesson adds the clock to that picture.
- [Feature stores: offline and online stores and point-in-time joins](../08-feature-stores-offline-online-and-point-in-time-joins/README.md) for the join that gives each training row the feature values it could have had. Section 8 only checks the two timestamps such a join depends on.
- [Track 01, Module 03: Cross-validation, including time-based splits](../../01-ml-foundations-and-evaluation/03-cross-validation-k-fold-stratified-and-time-based/README.md), because the evaluation in this lesson is always "train on what was known on day D, score on what came after".
- [Churn prediction with XGBoost and SHAP](../../04-decision-trees-and-gradient-boosting/10-capstone-churn-prediction-with-xgboost-and-shap/README.md), whose label is "cancels in the next 30 days": an account can be labelled only once those 30 days have passed, which is the same shape.
- You need the idea of a positive rate (the share of rows labelled fraud) and of AUC (the chance that a random positive scores above a random negative). The first two programs use the standard library only, and no model is fitted before Section 4.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---|---|
| Core | In 60 Seconds, Why This Matters, and sections 1 to 4 | about 13 minutes | Explain why the newest rows look cleaner than they are, estimate how long to wait for labels, and predict how a naive last-N-days table biases the rate |
| Hands-on | 5 to 10 and the Practice block | about 19 minutes of reading, plus the programs and exercises | Build a training table as of a date, choose the wait by a rolling back-test, measure the damage of a stale feature, run freshness and availability checks, and monitor label delay without being fooled |
| Advanced | 11 and 12 and the advanced practice | optional, about 4 minutes | Compare the ways of handling a delay and reason about labels that are later corrected |

Reading time counts the prose at 210 words a minute (the figure the site uses), with code and its output left out; running the programs and doing the practice takes longer.

## In 60 Seconds

A fraud label is not known when the payment is made. It arrives when a bank files a chargeback, which in this lesson's constructed data takes a median of 14 days and, for one payment in twenty, more than 45. So the table you build today has, for the newest payments, almost no fraud labels: not because they are clean, but because their chargebacks have not come in yet. A payment with no chargeback yet looks exactly like a good payment. Train on the last 30 days and the model learns that fraud is rare. Measured below: the labels showed 48% of the true fraud rate. The fix is a rule about dates: **a row is allowed into the training table only if its label window has closed, and every label and every feature is what you could have read on the build day.** The other half is freshness: a feature that is recomputed daily at serving but was computed at the moment of the event in training is a different feature.

| Age of the payment on day 150 | Share of its fraud labels that exist | Rate the labels show, against the true rate |
|---|---:|---:|
| 38 to 45 days | 0.94 | 96% |
| 24 to 31 days | 0.83 | 86% |
| 10 to 17 days | 0.47 | 47% |
| 3 to 10 days | 0.15 | 16% |

![Bars for six weeks of payments: the true fraud rate and the rate the labels show on day 150, which falls to 16% of the true rate for the newest week.](images/newest-payments-look-clean.svg)

*The same payments, as the table stood on day 150. The red bars are what a model trained today would see.*

> [!TIP]
> **The Golden Rule of Delayed Labels:** **Train only on rows whose label window has closed, build every table as of a date, and check that features are as fresh when served as when they were trained.** A label that has not arrived is not a negative; it is a missing value that happens to look like one.

---

## Why This Matters (Core)

A constructed scenario, not a documented incident: a payments team retrains its fraud model every night on "the last 30 days". Nothing in the code is wrong. The model's score on a held-out week is fine. And yet the model flags fewer payments every month, and the risk team notices that the share of flagged payments that turn out to be fraud keeps rising, while fraud losses rise too. The training table was always missing the fraud of its own last three weeks.

Delayed labels are normal, not exotic. Stripe's page on responding to disputes says a merchant typically has 7 to 21 days to respond, depending on the card network, and that the card issuer's review of a response can take up to 3 months; a chargeback label can therefore settle long after the payment. Ktena and colleagues, writing about click-through prediction in display advertising, describe positive labels that are "only observed after a possibly long and random delay", and say that treating the points that have no label yet as negatives underestimates the click rate (arXiv 1907.06558). A churn label (Section 12) is delayed by construction: you can only say a customer churned after the window you defined has passed.

The data in this lesson is **synthetic**: seeded programs generate payments, a fraud pattern and a delay law, so that the true label is known and the bias can be measured. It is not real payment data. Two real systems matter alongside it: a feature store has the timestamps a point-in-time join needs (the lesson on feature stores), and a training-serving check compares the two paths (the lesson on skew). This lesson is about the dates.

---

## 1. By Hand: A Label That Has Not Arrived Yet (Core)

**The problem.** Twelve payments, constructed. Some are fraud, and the chargeback for a fraud payment arrives some days after the payment. On day 30 you build the training table. What does it say, and how wrong is it?

The program writes down, for each payment, the day it was paid, whether it is truly fraud, and the day the chargeback arrives (day paid plus the delay). The label you can see on day 30 is 1 only if the chargeback has arrived by then. It uses the standard library only.

```python
# Twelve constructed payments. Each row: id, day paid, truly fraud?, days until the chargeback arrives (None if the payment is good).
payments = [
    (1, 2, True, 9), (2, 5, False, None), (3, 8, True, 20), (4, 11, False, None), (5, 13, True, 15), (6, 16, False, None),
    (7, 18, True, 6), (8, 21, False, None), (9, 23, True, 25), (10, 25, False, None), (11, 27, True, 3), (12, 29, False, None),
]
AS_OF = 30   # the day on which we build the training table

print(f"{'id':>3} {'paid on day':>12} {'truly fraud':>12} {'chargeback arrives on day':>26} {'label seen on day 30':>21}")
seen = {}
for pid, day, fraud, delay in payments:
    arrives = day + delay if fraud else None
    label = 1 if (fraud and arrives <= AS_OF) else 0
    seen[pid] = label
    print(f"{pid:>3} {day:>12} {str(fraud):>12} {str(arrives) if arrives else '-':>26} {label:>21}")

print()
for name, lo, hi in [("paid on days 0-14 ", 0, 14), ("paid on days 15-29", 15, 29)]:
    rows = [p for p in payments if lo <= p[1] <= hi]
    truth = sum(1 for p in rows if p[2])
    shown = sum(seen[p[0]] for p in rows)
    print(f"{name}: {len(rows)} payments, truly fraud {truth}, label says fraud {shown}  ->  true rate {truth / len(rows):.3f}, seen rate {shown / len(rows):.3f}")

delays = sorted(p[3] for p in payments if p[2])
print("\ndays until the chargeback, all fraud payments:", delays)
for age in (7, 14, 21, 28):
    done = sum(1 for d in delays if d <= age)
    print(f"  within {age:>2} days: {done} of {len(delays)} chargebacks have arrived ({done / len(delays):.2f})")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
 id  paid on day  truly fraud  chargeback arrives on day  label seen on day 30
  1            2         True                         11                     1
  2            5        False                          -                     0
  3            8         True                         28                     1
  4           11        False                          -                     0
  5           13         True                         28                     1
  6           16        False                          -                     0
  7           18         True                         24                     1
  8           21        False                          -                     0
  9           23         True                         48                     0
 10           25        False                          -                     0
 11           27         True                         30                     1
 12           29        False                          -                     0

paid on days 0-14 : 5 payments, truly fraud 3, label says fraud 3  ->  true rate 0.600, seen rate 0.600
paid on days 15-29: 7 payments, truly fraud 3, label says fraud 2  ->  true rate 0.429, seen rate 0.286

days until the chargeback, all fraud payments: [3, 6, 9, 15, 20, 25]
  within  7 days: 2 of 6 chargebacks have arrived (0.33)
  within 14 days: 3 of 6 chargebacks have arrived (0.50)
  within 21 days: 5 of 6 chargebacks have arrived (0.83)
  within 28 days: 6 of 6 chargebacks have arrived (1.00)
```

What to notice:

- **Payment 9 is fraud and carries label 0.** It was paid on day 23 and its chargeback arrives on day 48, eighteen days after the table was built. On day 30 it is indistinguishable from payment 8, which is good.
- **The older payments are right, the newer ones are not.** Paid on days 0 to 14: 3 of 5 are fraud and the labels say 3 of 5. Paid on days 15 to 29: 3 of 7 are fraud (0.429) and the labels say 2 of 7 (0.286).
- **The shortfall is a fraction of the labels.** 0.286 / 0.429 = 0.667: of the three fraud payments of the recent group, two had arrived. Call that fraction $F$.
- **The chargeback delays of the whole table** are 3, 6, 9, 15, 20 and 25 days. Within 14 days half have arrived and within 28 days all six: a table of "how old is a payment, and what share of its labels exist" is what the next sections estimate.

**The formula.** For a group of payments of the same age $a$:

$$\text{rate seen} = p \times F(a), \qquad \text{so} \qquad \frac{\text{rate seen}}{\text{true rate}} = F(a)$$

| Symbol | Meaning | In the example |
|---|---|---|
| $p$ | the true fraud rate of the group | 3 of 7 = 0.429 |
| $a$ | the age of the payments on the build day | 1 to 15 days (the recent group) |
| $F(a)$ | the share of the eventual chargebacks that have arrived by age $a$ | 2 of 3 = 0.667 |
| rate seen | the share of the group the labels mark as fraud | 2 of 7 = 0.286 |

Substitute: $0.429 \times 0.667 = 0.286$, which is the rate the labels show. Questions to work through before you read on:

- **What would the labels have shown on day 50?** Every chargeback has arrived by day 48, so the recent group shows 3 of 7 and the shortfall is gone. Waiting fixes it.
- **Why can you not repair the number by dividing by $F$ today?** You can, if you know $F$, and Section 11 says when that is and is not wise; but $F$ has to be known from older payments, and it can change (Section 9).

---

## 2. The Newest Weeks Look Cleaner Than They Are (Core)

Now a bigger constructed table: 230 days of 1,000 payments a day, the fraud pattern simulated from four columns, and a chargeback delay drawn from a lognormal law with a median of 14 days (the formula of Section 3 explains why that law). Build day is day 150. The program shows, by week of payment, the true fraud rate, the rate the labels show, and the rate predicted by the formula of Section 1, $F$ averaged over the payments of the week.

First the generator and the labelling rule, which every later program uses:

```python
"""A constructed (synthetic) payment table whose fraud label arrives late. Nothing here is real data."""
import numpy as np
import pandas as pd

TODAY = 150            # the day on which we train: "as of" day 150
SHIFT_DAY = 120        # on this day gift-card payments become risky (a change in the fraud pattern)
MEDIAN_DELAY = 14.0    # days from payment to chargeback (median) ...
SPREAD = 0.7           # ... and the spread of its logarithm
FEATURES = ["log_amount", "new_account", "gift_card", "night"]


def make_payments(n_days=230, per_day=1000, seed=0, slow_from=None):
    """One row per payment. `delay` is the number of days until the chargeback arrives, and is missing (NaN) for a payment that is not fraud,
    as the chargeback date is in a real table. If slow_from is a day, chargebacks of payments made from that day on take twice as long."""
    rng = np.random.default_rng(seed)
    n = n_days * per_day
    t = np.repeat(np.arange(n_days), per_day) + rng.random(n)           # event time, in days
    amount = rng.lognormal(3.5, 1.0, n)
    new_account = rng.random(n) < 0.15
    gift_card = rng.random(n) < 0.10
    night = rng.random(n) < 0.20
    logit = (-4.3 + 0.9 * new_account + 0.5 * (np.log(amount) - 3.5) + 0.6 * night
             + 1.6 * gift_card * (t >= SHIFT_DAY))
    is_fraud = rng.random(n) < 1 / (1 + np.exp(-logit))
    median = np.full(n, MEDIAN_DELAY)
    if slow_from is not None:
        median[t >= slow_from] *= 2
    delay = rng.lognormal(np.log(median), SPREAD)
    delay = np.where(is_fraud, delay, np.nan)
    return pd.DataFrame({"t": t, "log_amount": np.log(amount), "new_account": new_account.astype(int),
                         "gift_card": gift_card.astype(int), "night": night.astype(int),
                         "is_fraud": is_fraud, "delay": delay})


def label_as_of(tx, as_of):
    """1 if a chargeback has arrived by the day as_of, else 0. A payment with no chargeback yet looks like a good one."""
    return (tx["is_fraud"] & (tx["t"] + tx["delay"] <= as_of)).astype(int)
```

```python
import numpy as np
from math import erf, log, sqrt
from payments import MEDIAN_DELAY, SPREAD, TODAY, label_as_of, make_payments

def share_arrived(age):
    """The share of chargebacks that arrive within `age` days, if the delay is lognormal (median 14 days, spread 0.7) as in the simulation."""
    age = np.maximum(age, 1e-9)
    return 0.5 * (1 + np.vectorize(erf)((np.log(age) - log(MEDIAN_DELAY)) / (SPREAD * sqrt(2))))

tx = make_payments()
seen = label_as_of(tx, TODAY)
print(f"payments {len(tx):,}, true fraud rate over all {len(tx):,} payments {tx['is_fraud'].mean():.4f}")
print(f"the table as of day {TODAY}: {int((tx['t'] < TODAY).sum()):,} payments exist, {int(seen[tx['t'] < TODAY].sum()):,} of them carry a fraud label\n")
print(f"{'paid in days':>13} {'age at day 150':>15} {'true rate':>10} {'rate seen':>10} {'seen / true':>12} {'predicted':>10}")
for start in range(105, 147, 7):
    m = (tx["t"] >= start) & (tx["t"] < start + 7)
    true_rate, seen_rate = tx.loc[m, "is_fraud"].mean(), seen[m].mean()
    predicted = share_arrived(TODAY - tx.loc[m, "t"].to_numpy()).mean()
    print(f"{start:>6}-{start + 6:<6} {TODAY - start - 7:>7}-{TODAY - start:<7} {true_rate:>10.4f} {seen_rate:>10.4f} {seen_rate / true_rate:>12.3f} {predicted:>10.3f}")
```

**Observed output (Python 3.13.14, numpy 2.6.0, pandas 3.1.2):**

```text
payments 230,000, true fraud rate over all 230,000 payments 0.0245
the table as of day 150: 150,000 payments exist, 2,916 of them carry a fraud label

 paid in days  age at day 150  true rate  rate seen  seen / true  predicted
   105-111         38-45          0.0190     0.0183        0.962      0.939
   112-118         31-38          0.0191     0.0173        0.903      0.900
   119-125         24-31          0.0284     0.0244        0.859      0.830
   126-132         17-24          0.0293     0.0204        0.698      0.703
   133-139         10-17          0.0296     0.0140        0.473      0.474
   140-146          3-10          0.0299     0.0047        0.158      0.146
```

What to notice:

- **The formula predicts the dip.** The last column is $F$ averaged over the week, computed from the delay law alone, and it matches the measured ratio to within 0.03 everywhere (0.474 predicted and 0.473 measured for the week of days 133 to 139).
- **The newest week shows 16% of the true rate.** Payments 3 to 10 days old have a true fraud rate of 0.0299 and the labels say 0.0047.
- **The true rate also rose.** From the week of days 119 to 125 it is about 0.029 instead of 0.019: on day 120 gift-card payments became risky (a constructed change in the fraud pattern). That makes the picture harder in two ways: the newest data is where the change shows, and it is also where the labels are missing. Section 6 measures the trade-off.
- **Only 2,916 of the 150,000 payments that exist on day 150 carry a fraud label,** and the true rate over all payments is 0.0245. The table is mostly right about the old payments and mostly empty about the new.

---

## 3. How Long to Wait (Core)

If a share of labels arrives by age $a$, the question "how long must a payment be before I trust its label?" is a question about the delay law. The program measures it on a second constructed table (seed 1): the age by which 50%, 80%, 90%, 95% and 99% of the chargebacks have arrived, and compares it with the formula for the lognormal law, in which the age by which a share $q$ has arrived is

$$\text{age}_q = \text{median} \times e^{\,z_q \sigma}$$

| Symbol | Meaning | In the example |
|---|---|---|
| $\text{median}$ | age by which half of the labels have arrived | 14 days |
| $\sigma$ | the spread of the logarithm of the delay | 0.7 |
| $z_q$ | the standard normal quantile of the share $q$ | 1.645 for 95% |
| $\text{age}_q$ | the age at which a share $q$ of the labels exists | the answer |

Substitute for 95%: $14 \times e^{1.645 \times 0.7} = 14 \times e^{1.1514} = 14 \times 3.163 = 44.3$ days.

```python
import numpy as np
from math import exp
from payments import MEDIAN_DELAY, SPREAD, make_payments

tx = make_payments(seed=1)
delays = np.sort(tx.loc[tx["is_fraud"], "delay"].to_numpy())
print(f"{len(delays):,} fraud payments; days from payment to chargeback: median {np.median(delays):.1f}, mean {delays.mean():.1f}, longest {delays.max():.0f}\n")

print(f"{'share of chargebacks arrived':>29} {'age needed, measured':>21} {'age needed, from the formula':>29}")
Z = {0.50: 0.0, 0.80: 0.8416, 0.90: 1.2816, 0.95: 1.6449, 0.99: 2.3263}      # standard normal quantiles
for share, z in Z.items():
    measured = np.quantile(delays, share)
    formula = MEDIAN_DELAY * exp(z * SPREAD)                                    # lognormal: age = median * exp(z * spread)
    print(f"{share:>29.0%} {measured:>21.1f} {formula:>29.1f}")

print("\nshare of eventual fraud labels that exist at each age")
for age in (7, 14, 21, 30, 45, 60, 90):
    print(f"  a payment {age:>2} days old: {np.mean(delays <= age):.3f}")
```

**Observed output (Python 3.13.14, numpy 2.6.0, pandas 3.1.2):**

```text
5,696 fraud payments; days from payment to chargeback: median 14.1, mean 18.1, longest 158

 share of chargebacks arrived  age needed, measured  age needed, from the formula
                          50%                  14.1                          14.0
                          80%                  25.5                          25.2
                          90%                  34.3                          34.3
                          95%                  45.4                          44.3
                          99%                  73.4                          71.3

share of eventual fraud labels that exist at each age
  a payment  7 days old: 0.163
  a payment 14 days old: 0.496
  a payment 21 days old: 0.714
  a payment 30 days old: 0.862
  a payment 45 days old: 0.949
  a payment 60 days old: 0.981
  a payment 90 days old: 0.995
```

![A rising curve of the share of eventual fraud labels that exist against the age of the payment, with points at 7, 14, 21, 30, 45, 60 and 90 days and dashed lines at 14 and 45 days.](images/how-long-labels-take.svg)

*Half of the labels exist at 14 days, 95% at about 45, 99% at about 73.*

What to notice:

- **The formula and the measurement agree.** 44.3 days computed against 45.4 measured for 95%, 71.3 against 73.4 for 99%. The tail is where a sample of 5,696 fraud payments is thinnest.
- **The delay has a long tail.** The mean is 18.1 days against a median of 14.1, and the longest was 158 days: a few labels arrive very late and the last 1% takes almost 30 more days than the last 5%.
- **A "maturity window" is the age at which you accept the remaining shortfall.** At 21 days a payment's labels are 71% complete, at 30 days 86%, at 45 days 95%. Section 6 shows that the best wait is not the longest.
- **This is a constructed law.** Real delays are not exactly lognormal. What carries over is the method: estimate, from payments old enough to be finished, the share of labels that exist at each age, and read the wait from that curve (Section 9 warns about how to estimate it).

---

## 4. Training on the Last N Days (Core)

The naive table takes the last N days and labels each payment with what is known. The next program builds it for N of 7, 14, 30, 60 and 90 days on day 150, fits a logistic regression on four columns (amount, new account, gift card, night), and scores it on the next 14 days of payments with their eventual labels (the truth, which a real project would see weeks later and a simulation can see now).

```python
"""Build the training table the way it would have looked on a given day."""
import numpy as np
from payments import FEATURES, label_as_of


def training_table(tx, as_of, window, maturity=0):
    """Payments paid in [as_of - maturity - window, as_of - maturity), each labelled with what was known on day `as_of`:
    1 if a chargeback had arrived by then, else 0. maturity = 0 takes the newest payments too, with their unfinished labels."""
    lo, hi = as_of - maturity - window, as_of - maturity
    rows = tx[(tx["t"] >= lo) & (tx["t"] < hi)]
    y = label_as_of(rows, as_of)
    arrivals = (rows["t"] + rows["delay"])[y == 1]
    assert len(arrivals) == 0 or arrivals.max() <= as_of, "a label that had not arrived yet"      # the as-of rule, checked
    return rows, rows[FEATURES], y


def test_table(tx, start, days=14):
    """Payments paid after the training day, with their eventual labels: the truth, known only weeks later (we can see it because the data is simulated)."""
    rows = tx[(tx["t"] >= start) & (tx["t"] < start + days)]
    return rows[FEATURES], rows["is_fraud"].astype(int)
```

```python
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from as_of import test_table, training_table
from payments import TODAY, make_payments

tx = make_payments()
X_test, y_test = test_table(tx, TODAY)
print(f"on day {TODAY} we train on the last N days of payments; the next 14 days, with their eventual labels, are the test: fraud rate {y_test.mean():.4f}\n")
print(f"{'last N days':>11} {'payments':>9} {'true rate':>10} {'rate seen':>10} {'seen / true':>12} {'mean prediction':>16} {'test AUC':>9}")
for n_days in (7, 14, 30, 60, 90):
    rows, X, y = training_table(tx, TODAY, n_days)
    true_rate = rows["is_fraud"].mean()
    model = LogisticRegression().fit(X, y)
    p = model.predict_proba(X_test)[:, 1]
    print(f"{n_days:>11} {len(rows):>9,} {true_rate:>10.4f} {y.mean():>10.4f} {y.mean() / true_rate:>12.3f} {p.mean():>16.4f} {roc_auc_score(y_test, p):>9.3f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, pandas 3.1.2):**

```text
on day 150 we train on the last N days of payments; the next 14 days, with their eventual labels, are the test: fraud rate 0.0269

last N days  payments  true rate  rate seen  seen / true  mean prediction  test AUC
          7     7,000     0.0294     0.0016        0.053           0.0016     0.681
         14    14,000     0.0299     0.0059        0.196           0.0059     0.724
         30    30,000     0.0300     0.0143        0.477           0.0143     0.727
         60    60,000     0.0245     0.0162        0.662           0.0163     0.715
         90    90,000     0.0234     0.0179        0.762           0.0179     0.699
```

What to notice:

- **The shorter the window, the lower the rate the model sees.** A 7-day window shows 5% of its true rate (0.0016 against 0.0294), 14 days 20%, 30 days 48%, 60 days 66% and 90 days 76%.
- **The mean prediction follows the label rate, not the truth.** The model trained on 30 days predicts a mean fraud probability of 0.0143 on the test days, where the true rate is 0.0269. For the 7-day window the prediction is 0.0016, about one-seventeenth of the truth.
- **The ranking is far less affected than the level.** The test AUC is 0.681 to 0.727 for every window; the AUC does not see a shrunken level, because it only compares the order of scores. A team that watches only the AUC would not notice the damage.
- **It matters where the level matters.** A threshold set at 2%, a decision based on an expected cost, or a risk score shown to an analyst all depend on the probability being the right size. A model that is right in rank and wrong in level flags too few payments.
- **Longer windows help, and bring their own cost:** a 90-day window is nearly complete, but it holds old data from before the gift-card change on day 120. That trade-off is the subject of Section 6.
- **A longer window does not reach the truth either.** Even the 90-day window shows 76% of its true rate, because the newest weeks in it are still incomplete: the bias shrinks and does not vanish.

---

## 5. Building the Table As Of a Date (Hands-on)

The rule is short: on build day $D$, every label is "has a chargeback arrived by day $D$", and every row is a payment that exists on day $D$. The function in `as_of.py` (Section 4) does exactly that and has two arguments that matter: the build day and the **maturity**, the number of days the newest payments are held back so that their labels have mostly arrived. Its assertion is the as-of rule checked: no label in the table comes from a chargeback that arrives after the build day.

The next program uses the same function on three different build days, to show what "as it would have looked" means, and then runs a back-test two ways: with the labels as they were on day 100, and with the labels as they are today (hindsight).

```python
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from as_of import test_table, training_table
from payments import make_payments

tx = make_payments()
print("the same 60-day window, built as it would have looked on three different days (no maturity wait)")
print(f"{'built on day':>13} {'payments':>9} {'fraud labels then':>18} {'final fraud labels':>19} {'not yet known':>14}")
for as_of in (60, 100, 150):
    rows, X, y = training_table(tx, as_of, 60)
    final = int(rows["is_fraud"].sum())
    print(f"{as_of:>13} {len(rows):>9,} {int(y.sum()):>18,} {final:>19,} {final - int(y.sum()):>14,}")

print("\na back-test of the model we would have trained on day 100, scored on days 100-114 (eventual labels)")
X_test, y_test = test_table(tx, 100)
rows, X, y_asof = training_table(tx, 100, 60)
y_hind = rows["is_fraud"].astype(int)
print(f"{'labels used for training':>34} {'train rate':>11} {'mean prediction':>16} {'test rate':>10} {'test AUC':>9}")
for name, y in (("as they were on day 100", y_asof), ("as they are today (hindsight)", y_hind)):
    p = LogisticRegression().fit(X, y).predict_proba(X_test)[:, 1]
    print(f"{name:>34} {y.mean():>11.4f} {p.mean():>16.4f} {y_test.mean():>10.4f} {roc_auc_score(y_test, p):>9.3f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, pandas 3.1.2):**

```text
the same 60-day window, built as it would have looked on three different days (no maturity wait)
 built on day  payments  fraud labels then  final fraud labels  not yet known
           60    60,000                943               1,312            369
          100    60,000                904               1,257            353
          150    60,000                973               1,470            497

a back-test of the model we would have trained on day 100, scored on days 100-114 (eventual labels)
          labels used for training  train rate  mean prediction  test rate  test AUC
           as they were on day 100      0.0151           0.0151     0.0187     0.686
     as they are today (hindsight)      0.0209           0.0210     0.0187     0.685
```

What to notice:

- **The table you can build is smaller than the table you will have.** Built on day 150, the 60-day window holds 973 fraud labels, where 1,470 payments are eventually fraud: 497 labels, a third, had not arrived. On days 60 and 100 the shortfalls were 369 and 353.
- **A back-test with today's labels looks different.** Trained on the day-100 table with hindsight labels, the model predicts a mean of 0.0210 on days 100 to 114 and the true rate is 0.0187; trained on the labels as they were on day 100, it predicts 0.0151. The real model of day 100 was 19% too low, and the hindsight back-test hides that by quietly using labels nobody had yet.
- **The AUC hides it too.** 0.686 against 0.685: the two training sets rank equally well.
- **"As of" is a property of the whole pipeline,** not one filter: the rows, the labels, and (Section 7) the feature values.

---

## 6. The Price of Waiting (Hands-on)

Holding the newest payments back removes the label bias and removes the newest data. The program trains on day 150 with a 60-day window that ends M days before today, for M from 0 to 90, and scores on the next 14 days with eventual labels. The fraud pattern changed on day 120, so a long wait takes the new pattern out of the window.

```python
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss, roc_auc_score
from as_of import test_table, training_table
from payments import SHIFT_DAY, TODAY, make_payments

tx = make_payments()
X_test, y_test = test_table(tx, TODAY)
print(f"train on day {TODAY} with a 60-day window that ends M days before today; the pattern changes on day {SHIFT_DAY}")
print(f"test: payments of days {TODAY}-{TODAY + 13} with eventual labels, fraud rate {y_test.mean():.4f}\n")
print(f"{'maturity M':>10} {'window (days)':>14} {'seen / true':>12} {'mean prediction':>16} {'log loss':>9} {'test AUC':>9}  new pattern in the window?")
for m in (0, 7, 14, 21, 30, 45, 60, 90):
    rows, X, y = training_table(tx, TODAY, 60, maturity=m)
    model = LogisticRegression().fit(X, y)
    p = model.predict_proba(X_test)[:, 1]
    lo, hi = TODAY - m - 60, TODAY - m
    gift_after = (rows["t"] >= SHIFT_DAY).mean()
    print(f"{m:>10} {lo:>6}-{hi:<7} {y.mean() / rows['is_fraud'].mean():>12.3f} {p.mean():>16.4f} {log_loss(y_test, p):>9.4f} {roc_auc_score(y_test, p):>9.3f}  {gift_after:>5.0%} of rows are after day {SHIFT_DAY}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, pandas 3.1.2):**

```text
train on day 150 with a 60-day window that ends M days before today; the pattern changes on day 120
test: payments of days 150-163 with eventual labels, fraud rate 0.0269

maturity M  window (days)  seen / true  mean prediction  log loss  test AUC  new pattern in the window?
         0     90-150            0.662           0.0163    0.1176     0.715    50% of rows are after day 120
         7     83-143            0.786           0.0186    0.1167     0.711    38% of rows are after day 120
        14     76-136            0.880           0.0199    0.1167     0.705    27% of rows are after day 120
        21     69-129            0.941           0.0202    0.1177     0.692    15% of rows are after day 120
        30     60-120            0.974           0.0197    0.1204     0.657     0% of rows are after day 120
        45     45-105            0.989           0.0202    0.1208     0.649     0% of rows are after day 120
        60     30-90             0.995           0.0215    0.1202     0.653     0% of rows are after day 120
        90      0-60             0.998           0.0219    0.1200     0.655     0% of rows are after day 120
```

![Top: the rate the labels show divided by the true rate for maturity of 0 to 90 days, rising from 0.66 to 1.0. Bottom: log loss on the next 14 days, lowest at 7 and 14 days and higher after 30 days.](images/cost-of-waiting.svg)

*The bias goes away as M grows. The log loss is lowest at 7 to 14 days and worse when the window stops before the change.*

What to notice:

- **The bias falls quickly.** The rate the labels show is 66% of the true rate with no wait, 88% with 14 days and 97% with 30.
- **The best log loss is at 7 and 14 days (0.1167), and no wait gives 0.1176.** From M of 30 days the window ends on day 120, the new pattern is absent, and the log loss is 0.1200 to 0.1208: the test days follow the new pattern and the training table has not seen it.
- **The AUC prefers no wait:** 0.715 for M of 0 against 0.649 to 0.657 from 30 days. The newest data carries the new pattern, and the ranking depends on it.
- **There is no single right wait.** Here a week or two balances the two costs; with a different delay law, or a fraud pattern that never changed, the answer moves. The lesson of the numbers is that the objective is not "wait until the labels are complete".
- **The probabilities are still too low at every M.** At M of 90, the mean prediction is 0.0219 and the test rate is 0.0269, since the fraud rate rose on day 120 and the training table predates it. A rolling re-estimate of the base rate or a recalibration on recent matured data is the next tool, and this lesson did not measure one.

How do you pick M without peeking at the future? Back-test it on the past. For each of several build days, build the table as of that day, train, and score on the 14 days that followed, whose labels are by now mostly known. The program does it for seven build days and seven values of M:

```python
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss
from as_of import test_table, training_table
from payments import make_payments

tx = make_payments()
as_of_days = [90, 100, 110, 120, 130, 140, 150]
maturities = [0, 7, 14, 21, 30, 45, 60]
scores = np.zeros((len(as_of_days), len(maturities)))
for i, as_of in enumerate(as_of_days):
    X_test, y_test = test_table(tx, as_of)                      # the next 14 days, scored with the labels they eventually got
    for j, m in enumerate(maturities):
        rows, X, y = training_table(tx, as_of, 60, maturity=m)    # built as it looked on day as_of
        p = LogisticRegression().fit(X, y).predict_proba(X_test)[:, 1]
        scores[i, j] = log_loss(y_test, p)

print("log loss on the 14 days after each build day (lower is better); rows: build day, columns: maturity M in days")
print(f"{'build day':>10}" + "".join(f"{m:>8}" for m in maturities))
for as_of, row in zip(as_of_days, scores):
    print(f"{as_of:>10}" + "".join(f"{v:>8.4f}" for v in row) + f"   best M = {maturities[int(np.argmin(row))]}")
print(f"{'mean':>10}" + "".join(f"{v:>8.4f}" for v in scores.mean(axis=0)) + f"   best M = {maturities[int(np.argmin(scores.mean(axis=0)))]}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, pandas 3.1.2):**

```text
log loss on the 14 days after each build day (lower is better); rows: build day, columns: maturity M in days
 build day       0       7      14      21      30      45      60
        90  0.0894  0.0890  0.0890  0.0891  0.0891  0.0893  0.0893   best M = 14
       100  0.0892  0.0888  0.0888  0.0889  0.0889  0.0890  0.0890   best M = 14
       110  0.1024  0.1013  0.1007  0.1005  0.1005  0.1006  0.1004   best M = 60
       120  0.1334  0.1315  0.1306  0.1298  0.1289  0.1287  0.1286   best M = 60
       130  0.1412  0.1390  0.1386  0.1379  0.1371  0.1364  0.1363   best M = 60
       140  0.1283  0.1267  0.1269  0.1292  0.1296  0.1289  0.1282   best M = 7
       150  0.1176  0.1167  0.1167  0.1177  0.1204  0.1208  0.1202   best M = 7
      mean  0.1145  0.1133  0.1131  0.1133  0.1135  0.1134  0.1131   best M = 14
```

What to notice:

- **The averages are nearly flat.** From M of 7 to 60 days, the mean log loss is 0.1131 to 0.1135, and 0.1145 for no wait: the choice of M mattered little on average in this table.
- **The best M differs by build day** (14, 14, 60, 60, 60, 7, 7): it is largest around the change of pattern at day 120 and smallest after it. A single back-test day would have misled you in either direction.
- **The cost of the no-wait choice is largest in the weeks of change.** At build days 120 and 130 the log loss with no wait is 0.1334 and 0.1412, against 0.1286 and 0.1363 with 60 days.
- **Use the back-test to pick a region, not a decimal.** Choose a wait in the flat part, and check again when the delay law changes (Section 9).

---

## 7. Feature Freshness (Hands-on)

The label is not the only thing with a clock. A feature has a value as of some time, and the value used in training must be the value that would have been available when the model is used. The classic break: the training table computes "payments by this card in the last 24 hours" at the moment of each payment, and the serving path reads it from a store that is refreshed once a night.

The next program builds a second constructed table of card payments. Cards are used about 0.3 times a day. One card in twenty is stolen once and used in a burst of six payments about 20 minutes apart (the first looks normal, the later five are fraud). The feature is the count of the card's payments in the last 24 hours, counted either at the moment of the payment (fresh) or as of the last refresh of a store (stale).

```python
"""A constructed (synthetic) table of card payments in which a stolen card is used in a burst. The feature is 'payments by this card in the last 24 hours'."""
import numpy as np
import pandas as pd


def make_card_payments(n_cards=20000, n_days=30, seed=0):
    rng = np.random.default_rng(seed)
    rows = []
    for card in range(n_cards):
        for _ in range(rng.poisson(0.3 * n_days)):                       # everyday use: about 0.3 payments a day
            rows.append((card, rng.random() * n_days, 0))
        if rng.random() < 0.05:                                           # 5% of cards are stolen once, and used in a burst of 6 payments
            start = rng.random() * (n_days - 1)
            gaps = rng.exponential(20 / 1440, 5)                          # about 20 minutes between payments of the burst
            times = start + np.concatenate([[0.0], np.cumsum(gaps)])
            for k, t in enumerate(times):
                rows.append((card, t, 1 if k >= 1 else 0))                # the first payment of a burst is not yet known to be fraud: it looks normal
    df = pd.DataFrame(rows, columns=["card", "t", "is_fraud"]).sort_values(["card", "t"]).reset_index(drop=True)
    return df


def payments_in_last_day(df, as_of_time):
    """For each payment: how many payments the same card made in the 24 hours before `as_of_time` (an array, one value per row).
    With as_of_time equal to the payment's own time this is the fresh feature; with an older time it is a stale one."""
    key = df["card"].to_numpy() * 1000.0 + df["t"].to_numpy()
    asof = df["card"].to_numpy() * 1000.0 + np.asarray(as_of_time)
    hi = np.searchsorted(key, asof, side="left")
    lo = np.searchsorted(key, asof - 1.0, side="left")
    return hi - lo
```

```python
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from cards import make_card_payments, payments_in_last_day

df = make_card_payments()
print(f"{len(df):,} payments, {int(df['is_fraud'].sum()):,} fraud ({df['is_fraud'].mean():.4f}); a stolen card is used in a burst that lasts about 100 minutes\n")
train = (df["t"] < 20).to_numpy()
test = ~train
y = df["is_fraud"].to_numpy()
fresh = payments_in_last_day(df, df["t"].to_numpy())            # counted at the moment of the payment

def stale_at_serving(hours):
    """The value a store refreshed every `hours` hours would hold: the count as of the last refresh before the payment."""
    step = hours / 24
    return payments_in_last_day(df, np.floor(df["t"].to_numpy() / step) * step)

def auc(x_train, x_test):
    model = LogisticRegression().fit(x_train[train].reshape(-1, 1), y[train])
    return roc_auc_score(y[test], model.predict_proba(x_test[test].reshape(-1, 1))[:, 1])

print("model trained on the FRESH feature (the training table is built at event time), scored with the feature as served")
print(f"{'store refreshed every':>22} {'AUC on days 20-30':>18}")
print(f"{'on every payment':>22} {auc(fresh, fresh):>18.3f}")
for hours in (1, 6, 12, 24):
    print(f"{str(hours) + ' hours':>22} {auc(fresh, stale_at_serving(hours)):>18.3f}")

print("\nthe same store refreshed every 24 hours, but the model was trained on the same stale values")
s24 = stale_at_serving(24)
print(f"{'trained and served stale':>26} {auc(s24, s24):>10.3f}")
print(f"{'mean feature, fraud payments':>30}: fresh {fresh[y == 1].mean():.2f}, 24 h stale {s24[y == 1].mean():.2f}; good payments: fresh {fresh[y == 0].mean():.2f}, 24 h stale {s24[y == 0].mean():.2f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, pandas 3.1.2):**

```text
185,611 payments, 4,845 fraud (0.0261); a stolen card is used in a burst that lasts about 100 minutes

model trained on the FRESH feature (the training table is built at event time), scored with the feature as served
 store refreshed every  AUC on days 20-30
      on every payment              0.972
               1 hours              0.835
               6 hours              0.580
              12 hours              0.540
              24 hours              0.528

the same store refreshed every 24 hours, but the model was trained on the same stale values
  trained and served stale      0.528
  mean feature, fraud payments: fresh 3.29, 24 h stale 0.40; good payments: fresh 0.30, 24 h stale 0.30
```

![Bars of AUC for a model trained on the feature counted at the moment of each payment: 0.972 when served fresh, 0.835 with a 1 hour refresh, 0.580 with 6 hours, 0.540 with 12 hours and 0.528 with 24 hours.](images/stale-feature-auc.svg)

*Same model, same payments; only the age of the feature at serving changes.*

What to notice:

- **A day-old feature loses almost everything here.** The AUC is 0.972 with the fresh feature and 0.528 when the store is refreshed every 24 hours: the model has the right weights and gets the wrong inputs.
- **Even a one-hour refresh costs a lot** (0.835) because the whole burst lasts about 100 minutes. The size of the loss depends on how fast the signal moves; for a feature that changes over weeks, a daily refresh would not hurt.
- **Training on the stale feature does not rescue it.** Trained and served stale, the AUC is also 0.528: the information is not in a count that excludes the burst. For fraud payments the fresh count averages 3.29 and the 24-hour-stale count 0.40; for good payments both are 0.30.
- **The two failures are different and both are about time.** A feature that is fresher in training than in serving is skew; the other direction (a training table that uses a value which was not yet readable at the event) is leakage, and Section 8 checks it.

---

## 8. Freshness and Availability Checks You Can Run (Hands-on)

Two timestamps decide whether a feature value is usable, and a feature table should carry both: when the value **describes** (`valid_at`) and when it **became readable** (`available_at`). The Feast documentation says a point-in-time join looks backward from each entity timestamp "up to a maximum of the TTL time specified", that by default it constrains only the feature's event timestamp, and that a value "backfilled or corrected after an entity dataframe timestamp can still be returned for it" unless you filter by the created timestamp. Two checks follow from that.

- **A serving check:** the value must not be older than the age the model was trained with.
- **A training check:** the value must have been readable when the event it is joined to happened.

The program implements both with the standard library and asserts on what they must find.

```python
from datetime import datetime, timedelta

# One row per feature value in a store (constructed): the entity, the feature, when it describes (event time), and when it was computed and became readable.
rows = [
    {"card": "c1", "feature": "payments_24h", "valid_at": datetime(2026, 3, 10, 9, 0),  "available_at": datetime(2026, 3, 10, 9, 5)},
    {"card": "c2", "feature": "payments_24h", "valid_at": datetime(2026, 3, 10, 0, 0),  "available_at": datetime(2026, 3, 10, 0, 40)},
    {"card": "c3", "feature": "payments_24h", "valid_at": datetime(2026, 3, 9, 0, 0),   "available_at": datetime(2026, 3, 9, 0, 40)},
    {"card": "c4", "feature": "payments_24h", "valid_at": datetime(2026, 3, 10, 9, 50), "available_at": datetime(2026, 3, 10, 9, 58)},
]
MAX_AGE = timedelta(hours=1)          # the freshness the model was trained with: at most one hour old when it is used


def check_freshness(rows, now, max_age):
    """Serving check: the rows whose value is older than max_age at time `now`, with how old they are."""
    return [(r["card"], now - r["valid_at"]) for r in rows if now - r["valid_at"] > max_age]


def check_available(rows, event_times):
    """Training check: the rows that were not yet readable at the time of the event they would be joined to (they must not be used)."""
    return [(r["card"], r["available_at"] - event_times[r["card"]]) for r in rows if r["available_at"] > event_times[r["card"]]]


now = datetime(2026, 3, 10, 10, 0)
print(f"serving check at {now:%Y-%m-%d %H:%M}, allowed age {MAX_AGE}")
for card, age in check_freshness(rows, now, MAX_AGE):
    print(f"  STALE  card {card}: value is {age} old")
print(f"  fresh enough: {len(rows) - len(check_freshness(rows, now, MAX_AGE))} of {len(rows)}")

event_times = {"c1": datetime(2026, 3, 10, 9, 30), "c2": datetime(2026, 3, 10, 0, 20), "c3": datetime(2026, 3, 9, 12, 0), "c4": datetime(2026, 3, 10, 9, 55)}
print("\ntraining check: was the value readable when the payment happened?")
for card, lead in check_available(rows, event_times):
    print(f"  LEAK   card {card}: value became readable {lead} AFTER the payment")
print(f"  usable: {len(rows) - len(check_available(rows, event_times))} of {len(rows)}")

assert [c for c, _ in check_freshness(rows, now, MAX_AGE)] == ["c2", "c3"]
assert [c for c, _ in check_available(rows, event_times)] == ["c2", "c4"]
print("\nthe checks found exactly the rows they should")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
serving check at 2026-03-10 10:00, allowed age 1:00:00
  STALE  card c2: value is 10:00:00 old
  STALE  card c3: value is 1 day, 10:00:00 old
  fresh enough: 2 of 4

training check: was the value readable when the payment happened?
  LEAK   card c2: value became readable 0:20:00 AFTER the payment
  LEAK   card c4: value became readable 0:03:00 AFTER the payment
  usable: 2 of 4

the checks found exactly the rows they should
```

What to notice:

- **The serving check found two stale values,** c2 (10 hours old) and c3 (1 day and 10 hours). Card c1, exactly one hour old, passes: the rule is "older than", and the boundary is yours to decide.
- **The training check found two values that came too late:** c2's became readable 20 minutes after the payment and c4's 3 minutes after, though both "describe" a time before it. A join on `valid_at` alone would have used them.
- **Run these as tests,** at the end of the pipeline and as an alert in production, not once: they fail when a job is late, when a backfill lands, or when a refresh interval is changed. The assertions at the bottom are the lesson's own check that the checks work.
- **pandas has a join for this shape.** `pandas.merge_asof` matches each left row to the last right row whose key is less than or equal to the left key (its default direction is backward), both sides sorted by the key, and has a `tolerance` argument that leaves rows with no sufficiently recent match empty. Joining on `available_at` instead of `valid_at` gives the training rule above. The lesson on feature stores uses it in full.

---

## 9. Watching Label Delay (Hands-on)

The delay law is not a constant. A bank changes a process, a merchant changes how it answers disputes, and the labels slow down. The table you built last month is then more incomplete than you assumed, and nothing in the model's score says so. So you monitor the delay itself, and there is a trap: the delays you can see are those of the labels that have arrived.

The program changes the law for payments made from day 100 on (chargebacks take twice as long; constructed). On day 150 it computes, by week of payment, two measures: the **median delay of the labels that have arrived** (naive), and the **share of chargebacks that arrive within 21 days**, for weeks that are at least 21 days old.

```python
import numpy as np
from payments import make_payments

SLOW_FROM = 100          # from day 100 on, chargebacks take twice as long (the bank changed its process: constructed)
TODAY = 150
HORIZON = 21
ALERT_BELOW = 0.55       # the weeks before the change were between 0.70 and 0.84
first_alert = None
tx = make_payments(slow_from=SLOW_FROM, seed=3)
fraud = tx[tx["is_fraud"] & (tx["t"] < TODAY)].copy()
fraud["arrives"] = fraud["t"] + fraud["delay"]
arrived = fraud[fraud["arrives"] <= TODAY]                                     # all that anyone can see on day 150

print(f"chargebacks slow down for payments made from day {SLOW_FROM}; today is day {TODAY}\n")
print(f"{'paid in days':>12} {'age (days)':>11} {'naive median delay':>19} {'within 21 days':>15} {'visible from day':>18} {'needs the future: true':>23}")
for start in range(70, 147, 7):
    w = (fraud["t"] >= start) & (fraud["t"] < start + 7)
    a = (arrived["t"] >= start) & (arrived["t"] < start + 7)
    naive = np.median(arrived.loc[a, "delay"]) if a.any() else float("nan")
    true_share = (fraud.loc[w, "delay"] <= HORIZON).mean()
    old_enough = TODAY - (start + 7) >= HORIZON                                  # every payment of the week is at least 21 days old
    measured = (arrived.loc[a, "delay"] <= HORIZON).sum() / w.sum() if old_enough else float("nan")
    cell = f"{measured:>15.3f}" if old_enough else f"{'(too young)':>15}"
    print(f"{start:>6}-{start + 6:<5} {TODAY - start - 7:>5}-{TODAY - start:<5} {naive:>19.1f} {cell} {start + 7 + HORIZON:>18} {true_share:>23.3f}")
    if old_enough and measured < ALERT_BELOW and first_alert is None:
        first_alert = (start, start + 7 + HORIZON)
print(f"\nrule: alert when the within-{HORIZON}-day share of a finished week falls below {ALERT_BELOW}")
print(f"first alert: the week paid on days {first_alert[0]}-{first_alert[0] + 6}, seen on day {first_alert[1]}; the slowdown began on day {SLOW_FROM}")
```

**Observed output (Python 3.13.14, numpy 2.6.0, pandas 3.1.2):**

```text
chargebacks slow down for payments made from day 100; today is day 150

paid in days  age (days)  naive median delay  within 21 days   visible from day  needs the future: true
    70-76       73-80                   14.0           0.704                 98                   0.704
    77-83       66-73                   13.2           0.773                105                   0.773
    84-90       59-66                   13.4           0.740                112                   0.740
    91-97       52-59                   12.2           0.836                119                   0.836
    98-104      45-52                   17.8           0.441                126                   0.441
   105-111      38-45                   21.0           0.346                133                   0.346
   112-118      31-38                   20.2           0.341                140                   0.341
   119-125      24-31                   16.0           0.332                147                   0.332
   126-132      17-24                   14.3     (too young)                154                   0.305
   133-139      10-17                    9.5     (too young)                161                   0.380
   140-146       3-10                    6.8     (too young)                168                   0.338

rule: alert when the within-21-day share of a finished week falls below 0.55
first alert: the week paid on days 98-104, seen on day 126; the slowdown began on day 100
```

![Top: the median delay of the labels that arrived by week of payment, 14 days before the slowdown, about 21 just after and falling to 7 for the newest weeks. Bottom: the share arriving within 21 days, about 0.7 to 0.84 before day 100, 0.33 to 0.44 after, with the last three weeks not yet measurable.](images/watching-label-delay.svg)

*The naive median falls for the newest weeks even though the delays grew. The fixed-horizon share is right but late.*

What to notice:

- **The naive median misleads.** It shows 12.2 to 14.0 before the change, 21.0 just after, and then falls to 6.8 for the newest week, because a payment 3 to 10 days old can only have a label that arrived within 3 to 10 days. The slow labels have not arrived and cannot be counted. This is right-censoring: the missing values are the slow ones.
- **The fixed-horizon share is not fooled.** "What share of chargebacks arrive within 21 days" is a number every finished week can be given on equal terms. It falls from 0.84 (days 91 to 97) to 0.44 (days 98 to 104) and 0.33 to 0.35 after.
- **It is slow to speak.** The first week that shows the change is the week of days 98 to 104, visible on day 126, 26 days after the slowdown started at day 100. A monitor that waits for a finished week always lags by the horizon.
- **The alert level is a choice.** The weeks before the change were between 0.70 and 0.84, and the rule fires below 0.55. Set it from your own history and re-check it when it fires; a window of 21 days is also a choice, matched here to the median of 14 days.
- **When the delay moves, the maturity of Section 3 moves.** Re-run the Section 3 estimate on the finished weeks, and rebuild the table with the new wait.

---

## 10. Common Mistakes and How to Fix Them (Hands-on)

Find the bug. The function `training_table_a` is meant to keep only payments whose label is known on the build day, and label them. The program prints what each version builds and then tries to fit the first.

```python
from sklearn.linear_model import LogisticRegression
from payments import FEATURES, TODAY, label_as_of, make_payments

tx = make_payments()


def training_table_a(tx, as_of):
    """Meant to keep only the payments whose label is known, and label them."""
    known = tx[tx["t"] + tx["delay"] <= as_of]
    return known[FEATURES], label_as_of(known, as_of)


def training_table_b(tx, as_of, maturity=30):
    """Payments old enough to have their label (paid at least `maturity` days ago), labelled with what is known."""
    old = tx[tx["t"] < as_of - maturity]
    return old[FEATURES], label_as_of(old, as_of)


for name, build in (("a", training_table_a), ("b", training_table_b)):
    X, y = build(tx, TODAY)
    print(f"version {name}: {len(X):>7,} rows, fraud labels {int(y.sum()):>6,}, positive rate {y.mean():.4f}")

X, y = training_table_a(tx, TODAY)
try:
    LogisticRegression().fit(X, y)
except ValueError as error:
    print("\nfitting version a:", str(error).splitlines()[0])
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, pandas 3.1.2):**

```text
version a:   2,916 rows, fraud labels  2,916, positive rate 1.0000
version b: 120,000 rows, fraud labels  2,487, positive rate 0.0207

fitting version a: This solver needs samples of at least 2 classes in the data, but the data contains only one class: 1
```

Version a has 2,916 rows and 2,916 fraud labels, a positive rate of 1.0000: it keeps the rows with `t + delay <= as_of`, and the delay is empty for payments that are not fraud, so a comparison with an empty value is false and every good payment is dropped. Only fraud remains, and the model refuses to fit. This one fails loudly; a mix with a few good rows would not. The right filter is on **event time** (the payment must be old enough that its window could have closed), as in version b, which keeps 120,000 rows with a positive rate of 0.0207. Whether a label has arrived is the label's business, not a reason to drop the row.

| Mistake | What you see | Fix |
|---|---|---|
| **Training on the last N days with no wait** | Label rate 5% to 76% of the true rate for N of 7 to 90 days; the mean prediction about as low. | Hold the newest payments back by a maturity, and say how long it is. |
| **Dropping rows whose label has not arrived** | A table with only positives (rate 1.0000) or the wrong mix. | Filter by event time; treat "no chargeback yet" as unknown, not as a reason to drop. |
| **A back-test with today's labels** | Calibration that looks fine: 0.0210 predicted against 0.0187, where the real model of that day gave 0.0151. | Build every back-test table as of its date, with an as-of assertion. |
| **Watching only the AUC** | An AUC of 0.68 to 0.73 for every window while the mean prediction is up to 17 times too low. | Track the mean prediction against the matured rate. |
| **Median delay of the labels that arrived** | The delay seems to fall for new weeks when it has grown. | A fixed-horizon share on weeks that are old enough. |
| **A daily-refreshed feature, a fresh-computed training feature** | The AUC falls from 0.972 to 0.528 with no error. | The same age in training and serving; a serving freshness check. |
| **Joining a feature on `valid_at` alone** | A training value that became readable after the event. | Join on `available_at` and check it as in Section 8. |

---

## Practice (Hands-on, then Advanced)

Try each question before you open its answer. The advanced practice at the end needs sections 11 and 12.

### Practice questions

**Conceptual**

<details><summary><strong>1. Why is "no chargeback yet" not the same as "not fraud"? Say what the table looks like and what the model learns.</strong></summary>

A fraud payment whose chargeback has not arrived carries the same label, 0, as a good payment; the table only says that no chargeback has come in. In the constructed table, the labels for payments 3 to 10 days old showed 16% of the true rate (Section 2). A model trained on that learns a rate that is too low, and its probabilities shrink (a mean prediction of 0.0016 for a 7-day window where the truth was 0.0269).

</details>

<details><summary><strong>2. A colleague trains on a "last 30 days" window and reports a good AUC. What does the AUC not tell you?</strong></summary>

It compares only the order of the scores, so it does not see a level that is too low. The 30-day table gave a test AUC of 0.727 and a mean prediction of 0.0143 against a true 0.0269 (Section 4). Ask for the mean prediction against the matured rate, or the calibration, and for the threshold behaviour.

</details>

<details><summary><strong>3. A fraud model's features are computed in an hourly batch job. A new rule uses "payments by this card in the last 24 hours". What do you check before shipping?</strong></summary>

That the training table computes the feature the way the serving path will (the same refresh age), that a freshness check is in place, and how fast the signal moves: a burst of about 100 minutes lost most of its signal with a 6-hour refresh (0.580 against 0.972). Also that the join in training uses when the value became readable.

</details>

**Numerical**

<details><summary><strong>4. A week of 3-to-10-day-old payments has a true fraud rate of 3%, and the share of eventual labels that exist at that age is 0.15. What rate do the labels show?</strong></summary>

$0.03 \times 0.15 = 0.0045$, by the formula of Section 1. The measured week of Section 2 shows 0.0047 for a true rate of 0.0299, because the age of the payments in the week varies.

</details>

<details><summary><strong>5. In the twelve-payment table of Section 1, what do the labels show for the payments paid on days 15 to 29 if you build the table on day 50 instead of day 30?</strong></summary>

All six chargebacks have arrived by day 48 (the latest is payment 9), so the three fraud payments of the group are all labelled: 3 of 7 = 0.429, which equals the true rate, and the ratio is 1.

</details>

**Implementation and debugging**

<details><summary><strong>6. In the program of Section 10, why does `training_table_a` return only fraud rows, and how do you fix it?</strong></summary>

`tx["t"] + tx["delay"] <= as_of` is false for every good payment because its `delay` is empty, so only fraud with an arrived chargeback remains (2,916 rows, rate 1.0000). Filter on the event time, `tx["t"] < as_of - maturity`, and let `label_as_of` produce the label.

</details>

<details><summary><strong>7. Predict, run, explain. For a window of the last N days, the rate the labels show is the average of $F(\text{age})$ over the ages in the window. Predict, for N of 7, 14 and 30 days, whether it is above or below $F(N)$, the share at the oldest age, and then compute it.</strong></summary>

The window holds payments of every age from 0 to N, and the share of labels that exist grows with age, so the average is below $F(N)$.

```python
from math import erf, log, sqrt

MEDIAN, SPREAD = 14.0, 0.7                     # the simulation's delay law: lognormal, median 14 days, spread 0.7


def share_arrived(age):
    """Share of the eventual labels that exist for a payment of this age (days)."""
    return 0.5 * (1 + erf((log(age) - log(MEDIAN)) / (SPREAD * sqrt(2)))) if age > 0 else 0.0


def window_average(n_days, steps=10000):
    """Mean share over a window whose payments are 0 to n_days old, one every small step."""
    return sum(share_arrived((k + 0.5) * n_days / steps) for k in range(steps)) / steps


print(f"{'last N days':>11} {'share at age N':>15} {'mean over ages 0..N':>20}")
for n in (7, 14, 30, 60, 90):
    print(f"{n:>11} {share_arrived(n):>15.3f} {window_average(n):>20.3f}")
```

```text
last N days  share at age N  mean over ages 0..N
          7           0.161                0.045
         14           0.500                0.191
         30           0.862                0.474
         60           0.981                0.708
         90           0.996                0.802
```

For N of 7 the average is 0.045 against 0.161 at the oldest age; for 14, 0.191 against 0.500; for 30, 0.474 against 0.862. These are close to the measured ratios of Section 4 (0.053, 0.196 and 0.477). For 60 and 90 days the formula gives 0.708 and 0.802 and the measured ratios are 0.662 and 0.762: the formula averages over ages evenly, and the true rate was higher in the newest weeks, which are the least complete, so they weigh more in the measurement.

</details>

**A decision scenario**

<details><summary><strong>8. Fraud labels arrive with a median of 14 days and 95% by 45 days. Your model is retrained weekly and the pattern changes every few weeks. Do you wait 45 days before using a payment?</strong></summary>

Not by default. Waiting for 95% of the labels removes most of the bias and the newest data with it: in the constructed table a wait of 30 days or more ended the window before the change and the log loss was worse (0.1200 to 0.1208 against 0.1167 at 7 to 14 days). Back-test several waits on several build days (Section 6), choose one in the flat region, and track the mean prediction against the matured rate. Re-estimate when the delay moves (Section 9).

</details>

**Independent exercise**

<details><summary><strong>9. A churn label is "no login in the 30 days after the snapshot date", and snapshots are taken every 7 days. On build day 15 June, which snapshots can be labelled, and how does the answer change a week later? Write the function.</strong></summary>

A snapshot can be labelled only when its 30 days have passed: snapshot date plus 30 days must be on or before the build day.

```python
from datetime import date, timedelta

HORIZON = 30                                  # churn label: the customer made no login in the 30 days after the snapshot date
snapshots = [date(2026, 1, 1) + timedelta(days=7 * k) for k in range(24)]      # a customer snapshot every 7 days (constructed dates)


def labelable(snapshots, as_of, horizon=HORIZON):
    """The snapshots whose 30-day window is finished on day as_of: the only ones that can be labelled."""
    return [s for s in snapshots if s + timedelta(days=horizon) <= as_of]


as_of = date(2026, 6, 15)
ok = labelable(snapshots, as_of)
print(f"build day {as_of}, horizon {HORIZON} days")
print(f"snapshots: {len(snapshots)} from {snapshots[0]} to {snapshots[-1]}")
print(f"can be labelled: {len(ok)}, the newest is {ok[-1]} (its window ends {ok[-1] + timedelta(days=HORIZON)})")
print(f"cannot yet: {len(snapshots) - len(ok)}, the oldest is {snapshots[len(ok)]} (its window ends {snapshots[len(ok)] + timedelta(days=HORIZON)})")
for later in (date(2026, 6, 22), date(2026, 6, 30)):
    print(f"on {later} the newest labelable snapshot is {labelable(snapshots, later)[-1]}")
```

```text
build day 2026-06-15, horizon 30 days
snapshots: 24 from 2026-01-01 to 2026-06-11
can be labelled: 20, the newest is 2026-05-14 (its window ends 2026-06-13)
cannot yet: 4, the oldest is 2026-05-21 (its window ends 2026-06-20)
on 2026-06-22 the newest labelable snapshot is 2026-05-21
on 2026-06-30 the newest labelable snapshot is 2026-05-28
```

On 15 June the newest labelable snapshot is 14 May (its window ended 13 June), and four snapshots, from 21 May on, cannot be labelled yet. A week later the newest is 21 May. The delay here is not random; it is the definition, but the consequence is the same: the newest month of customers is not in the table.

</details>

### Interview questions

#### Beginner

> [!interview]
> Why can the newest rows of a training table mislead a fraud model, and what do you do about it?

<details><summary>What a strong answer covers</summary>

- A chargeback arrives after a delay, so recent fraud has no label yet and looks like a good payment; the labels showed 16% of the true rate for payments 3 to 10 days old.
- Hold the newest payments back (a maturity), build the table as of a date, and say how long the wait is and why.
- Name the trade-off: the wait removes the newest data, which may carry a change.

</details>

> [!interview]
> What is feature freshness, and how can it break a model without an error?

<details><summary>What a strong answer covers</summary>

- The age of a feature value when the model uses it. Training computed it at the moment of the event; serving reads it from a store refreshed hourly or daily.
- The model gets plausible inputs with the wrong meaning: the AUC fell from 0.972 to 0.528 with a 24-hour refresh.
- A serving freshness check and the same age in training.

</details>

#### Intermediate

> [!interview]
> How would you decide how long to wait for labels before using a row?

<details><summary>What a strong answer covers</summary>

- Estimate the delay law from rows old enough to be finished, and read off the age by which 80%, 90% and 95% of the labels have arrived.
- Do not take the longest wait: back-test several waits on several build days with as-of tables; the log loss was lowest at 7 to 14 days in the constructed data, and the best wait changed from day to day.
- Re-estimate when the delay moves, and monitor with a fixed-horizon share that is not censored.

</details>

> [!interview]
> How would you monitor label delay, and what is wrong with the median delay of the labels you have?

<details><summary>What a strong answer covers</summary>

- The median of arrived labels is censored: recent cohorts can only show short delays, so it fell from 21 to 6.8 days while the delays grew.
- Use the share of labels that arrive within a fixed horizon, for cohorts at least that old; alert on a level set from history.
- Accept that this lags by the horizon (26 days here) and say how you would shorten it (a shorter horizon, or a proxy signal).

</details>

#### Advanced practice

<details><summary><strong>Drill 1. (Advanced) A back-test uses today's labels for every historical build day. Which direction does the error usually go, and what did the lesson measure?</strong></summary>

The back-test makes the training table complete, so the model's level looks right when the real model, built with unfinished labels, was too low: 0.0210 predicted against a true rate of 0.0187 in the back-test, where the model of that day predicted 0.0151 (Section 5). The AUC hides it (0.685 against 0.686), which is why the as-of table must be built for every back-test date.

</details>

<details><summary><strong>Drill 2. (Advanced) The delay law is lognormal with median 14 days and spread 0.7. For which age is exactly 80% of the labels present, by the formula, and what does the program of Section 3 measure?</strong></summary>

The standard normal quantile of 80% is 0.8416, so the age is $14 \times e^{0.8416 \times 0.7} = 14 \times e^{0.5891} = 14 \times 1.802 = 25.2$ days; the program measured 25.5 days on 5,696 constructed fraud payments.

</details>

<details><summary><strong>Drill 3. (Advanced) A feature value is recomputed and corrected two days after the event it describes. Which timestamp does a training join need, and what does the Feast page say about it?</strong></summary>

It needs the time the corrected value became available, not the time it describes. Feast's page says that by default a point-in-time join constrains only the feature's event timestamp, so a value that was backfilled or corrected after an entity timestamp can still be returned for it, and that filtering by the created timestamp (`filter_by_created_timestamp=True`) is what keeps such values out of training data.

</details>

The 16 quiz questions for this lesson are in the [Delayed labels and freshness quiz](/practice/quiz/ml-fe-delayed-labels-and-freshness/).

---

## 11. Waiting, Correcting, or Learning With the Delay (Advanced)

This lesson chose to wait: hold the newest payments back until most labels have arrived. There are other ways, and it helps to know them by name.

| Approach | Idea | What this lesson measured |
|---|---|---|
| **Wait (maturity)** | Use only payments old enough; build the table as of a date. | Section 6: removes the bias, costs the newest data. |
| **Correct the rate** | If you know $F(a)$, a payment of age $a$ with no label has a chance of being fraud even so. Reweight or recalibrate with it. | Not measured here. It needs $F$ to be right, and $F$ moves (Section 9). |
| **Learn with the delay in the loss** | Train on the fresh, unfinished data with a loss designed for labels that may still arrive. | Not measured here. Ktena et al. compare five loss functions for this, three of them applied to the problem for the first time, and report an offline gain on 668 million in-house data points. Their data and their model are theirs; this lesson did not reproduce them. |
| **Recalibrate on matured data** | Train on whatever is freshest, then fit the probability scale on payments old enough to be finished. | Not measured here; Section 6 shows the level is off even at long waits when the base rate moves. |

None of these is free. Waiting is the simplest and the easiest to test: a table built as of a date has no model of the delay inside it, and the as-of assertion shows what each row could know. The others bring a model of the delay, and that model needs the same monitoring as Section 9.

---

## 12. Two Clocks: Event Time and Label Time (Advanced)

A real label has at least two dates: the day of the event, and the day the label was recorded. For a chargeback there are more: a dispute opened, evidence sent, a decision. A decision can be **reversed**: the merchant wins and the chargeback disappears. A table that stores only the latest state cannot tell you what the label was on a past build day. To build "as of" you need the history: each label with the date it was recorded and the date it was replaced.

The same holds for a feature: a value corrected after the fact is a new version with its own `available_at`, which is what the Feast page's created timestamp is for. And for **churn**, the label's delay is its definition: a customer is "churned" if there is no activity in the 30 days that follow a snapshot, and a snapshot cannot be labelled before those 30 days have passed (the exercise of the Practice block). The churn capstone uses a similar forward window ("cancel in the next 30 days"); in production the build day decides which accounts are labelable.

Two questions to ask of any label table: "what did the label say on this date?" and "what will it say in three months?" If the first cannot be answered, back-tests are done with hindsight, and Section 5 showed what that hides.

---

## Cheat Sheet

> [!cheatsheet] Delayed labels and feature freshness
> ### The moves
> - `training_table(tx, as_of, window, maturity)`: rows paid in `[as_of - maturity - window, as_of - maturity)`, labelled with what had arrived by `as_of`, with an assertion that no label arrives later.
> - `label_as_of(tx, as_of)`: 1 only if the chargeback has arrived by `as_of`; "none yet" is 0 and means unknown.
> - Estimate the maturity from finished rows: the age by which 80%, 90% and 95% of the labels have arrived.
> - Pick the wait by a rolling back-test over several build days.
> - `check_freshness(rows, now, max_age)` at serving and `check_available(rows, event_times)` at training.
> - Monitor `share of chargebacks arriving within a fixed horizon` for cohorts at least that old.
>
> ### Decide
> - A long wait is not free: it removes the newest data; use the flat region of a back-test, not the longest wait.
> - Judge the model on the level of its probabilities as well as the AUC when the label is late.
> - Refresh a feature as fast as its signal moves: a 100-minute burst needs minutes, a weekly pattern does not.
> - Back-test with as-of tables, never with today's labels.
>
> ### Numbers worth remembering
> - Constructed delay law: median 14 days, 95% by 44 to 45 days, 99% by 71 to 73 days.
> - Rate the labels show on day 150: 96% of the true rate at 38 to 45 days old, 47% at 10 to 17 days, 16% at 3 to 10 days.
> - A last-30-days table: 48% of the true rate, mean prediction 0.0143 against a true 0.0269, AUC 0.727.
> - Log loss best at a wait of 7 to 14 days (0.1167), worse from 30 days (0.1200 and up) once the window ends before the pattern change.
> - AUC with a stale feature: 0.972 fresh, 0.835 hourly, 0.580 every 6 hours, 0.528 daily.
>
> ### Traps
> - Reading "no chargeback yet" as "not fraud".
> - Dropping rows because the label has not arrived.
> - A back-test with hindsight labels: it hides a model that predicts 19% too low.
> - The median delay of arrived labels as a monitor: censored, it falls while delays grow.
> - Joining a feature on the time it describes instead of the time it became readable.
>
> ### Before you ship
> - [ ] The training table is built as of a date, and an assertion checks no later label is in it.
> - [ ] The wait is chosen by a rolling back-test and written down with the delay law it assumes.
> - [ ] The mean prediction is compared with the matured rate, not only the AUC.
> - [ ] A freshness check runs at serving, an availability check at training.
> - [ ] A fixed-horizon label-delay monitor runs, with an alert level set from history.

## Further Reading and Sources

- [Stripe: Respond to disputes](https://docs.stripe.com/disputes/responding): the 7 to 21 days a merchant typically has to respond and the up to 3 months an issuer's review can take, used in "Why This Matters".
- [Ktena et al.: Addressing Delayed Feedback for Continuous Training with Neural Networks in CTR prediction (arXiv 1907.06558)](https://arxiv.org/abs/1907.06558): labels that arrive after a possibly long and random delay, and a comparison of loss functions for it (Section 11).
- [Feast: Point-in-time joins](https://docs.feast.dev/getting-started/concepts/point-in-time-joins): the backward scan up to a TTL, the default of constraining only the event timestamp, and `filter_by_created_timestamp` (Sections 8 and 12).
- [pandas: `merge_asof`](https://pandas.pydata.org/docs/reference/api/pandas.merge_asof.html): matching on the nearest key, backward by default, with sorted keys and a `tolerance` (Section 8).

## Next

Continue to **[Module 06: Preventing Training-Serving Skew and Target Leakage](../06-preventing-training-serving-skew-and-target-leakage/README.md)**, which compares the training and serving paths of a pipeline and audits it for leakage.

[← Previous Module](../05-sklearn-pipelines-and-column-transformers/README.md) | [Track Overview](../README.md) | [Next Module →](../06-preventing-training-serving-skew-and-target-leakage/README.md)
