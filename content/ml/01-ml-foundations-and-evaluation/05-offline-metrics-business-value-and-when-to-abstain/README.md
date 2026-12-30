# Offline Metrics, Business Value and When to Abstain

## What You Will Learn

- Turn the costs of two kinds of mistake into a decision rule, and show on real rows that the best-accuracy rule is not the cheapest one.
- Let a model abstain (hand a case to a person) when it is unsure, and read the coverage against accuracy curve.
- Say why a better offline score may still not move the number the business watches, and which of those reasons this lesson measured.

## Before You Start

- [Evaluation Metrics for Regression and Classification](../05-evaluation-metrics-regression-and-classification/README.md): accuracy, precision, recall and the ranking score (ROC AUC).
- [Train, Validation and Test Splits and Data Leakage](../02-train-validation-test-splits-and-data-leakage/README.md): a threshold is a choice, so it is made on validation rows, not on the test rows.
- You can read short Python programs.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---|---|
| Core | In 60 Seconds, Why This Matters, and sections 1 to 4 | about 14 minutes, plus about 10 minutes running the programs | Work out the break-even chance from a cost matrix, show that accuracy and cost disagree, and read a coverage curve |
| Hands-on | 5 to 7, and Practice | about 12 minutes, plus running the programs | Put a price on a person reviewing a case, test how sensitive the threshold is to that price, and see why a better offline score may not move the business number |
| Advanced | 8, and the advanced practice | optional, about 3 minutes | Check whether a model's confidence can be read as a chance before using a formula threshold on it |

Reading time counts the prose at 210 words a minute (the figure the site uses), with code and its output left out.

## In 60 Seconds

A model gives a **chance** that a case is positive (a patient needs a follow-up, a message is spam). To act, you cut that chance at a threshold. The default cut, 0.5, treats the two mistakes as equally bad. They rarely are: a missed patient may cost five times a wasted phone call. Write the costs in a **cost matrix** and the best cut is no longer 0.5 but the **break-even chance** $c_{\text{false alarm}} / (c_{\text{false alarm}} + c_{\text{miss}})$.

Costs also tell you when a model should **abstain**: answer alone when it is confident, and hand the case to a person when it is not. The price of the person sets how confident the model has to be.

| What we measured | The usual score | The cost (invented units) |
|---|---|---|
| Diabetes data, cut at 0.5 | accuracy 0.813 | 0.654 per patient |
| Same model, cut at the break-even 1/6 | accuracy 0.708 | 0.434 per patient |
| Digits, model answers everything | accuracy 0.928 | 79 wrong of 1,097 |
| Digits, model answers the 80% it is surest of | accuracy 0.989 on those | 10 wrong, 219 sent to a person |

The cheapest decisions had the lower accuracy. The number to watch is the one that prices the decision, and the lesson shows how to get it from a cost matrix.

> [!TIP]
> **The Golden Rule of Offline Metrics:** Before you pick a score, write down what each kind of mistake costs and what a person's review costs. A score that ignores those prices (accuracy, and even the ranking score) can pick the wrong model and the wrong threshold, and a threshold must come from the costs and be checked on rows the model has not seen.

---

## Why This Matters (Core)

A team ships the model with the highest accuracy on the held-out rows. A month later its users say it misses the cases they care about, or sends them a stream of cases that need nothing. Both can be true of a model with high accuracy, because accuracy counts a missed case and a false alarm as the same single error while the business does not.

Offline metrics are measured on stored rows before anything is deployed, so they are all you have when you choose; the question is whether they are tied to the decision. This lesson ties them in three steps: cost matrix to threshold (sections 1 and 2), threshold to abstention (sections 3 to 5), and a short list of ways that a better offline score still fails to move the business number (section 6).

> **Real data and invented costs.** The rows are real: the 442 diabetes patients and the 1,797 handwritten digits that ship with scikit-learn. The costs are not. Every cost is in **invented units** chosen to make the arithmetic visible, and every scenario is labelled as constructed. Nothing here is a clinical or financial finding.

## 1. A Cost Matrix and Expected Cost, by Hand (Core)

> **A constructed scenario, not a documented incident.** A clinic can phone a patient to book a follow-up visit. The numbers below are invented for this lesson.

Two mistakes are possible. We phone a patient who did not need a follow-up (a **false alarm**: a wasted call), or we leave alone a patient who did (a **miss**: the follow-up never happens). Correct decisions cost nothing. Suppose a wasted call costs 1 unit and a miss costs 5 units.

![A two by two grid. Rows are what really happened (the patient needed the follow-up, or did not); columns are the decision (phone, or leave alone). Phoning a patient who needed it costs 0, leaving alone one who needed it costs 5, phoning one who did not need it costs 1, and leaving alone one who did not costs 0. The break-even chance is 1 over 1 plus 5, which is 0.167.](images/cost-matrix.svg)

*A cost matrix: what each decision costs for each truth. The costs are invented units.*

The model gives each patient a chance $p$ of needing the follow-up. We do not know what happens to this patient, so we compare what each decision costs **on average** over the cases that look like this one: the **expected cost**.

**The problem.** Decide for one patient whether to phone, given the chance $p$ that the patient needs the follow-up.

**The numbers.** A wasted call costs 1, a miss costs 5, and the chance for patient C is $p = 0.20$.

**The formula.**

$$\text{cost if we phone} = (1 - p)\, c_{\text{false alarm}} \qquad \text{cost if we leave alone} = p\, c_{\text{miss}}$$

Phone when the first is smaller than the second. Rearranging gives the **break-even chance**:

$$p > \frac{c_{\text{false alarm}}}{c_{\text{false alarm}} + c_{\text{miss}}}$$

| Symbol | Meaning |
|:---:|:---|
| $p$ | the model's chance that this patient needs the follow-up |
| $c_{\text{false alarm}}$ | the cost of phoning a patient who did not need it (1 unit) |
| $c_{\text{miss}}$ | the cost of leaving alone a patient who did need it (5 units) |
| $(1-p)\,c_{\text{false alarm}}$ | the average cost of phoning: we pay only if the patient did not need it |
| $p\,c_{\text{miss}}$ | the average cost of leaving alone: we pay only if the patient did need it |

**The substitution.** For patient C: phoning costs $(1 - 0.20) \times 1 = 0.80$, leaving alone costs $0.20 \times 5 = 1.00$, so phone. The break-even chance is $1 / (1 + 5) = 0.167$, and $0.20$ is above it.

**What the number means.** The break-even moves with the ratio of the costs. Equal costs give 0.5, the usual default; a miss five times worse gives 1/6, so we phone even when the chance is small. The rule takes the model's number as the real chance (the next lesson measures when that is so).

The program tries six patients with invented chances, prints both costs for each, and compares two rules by what they would really have cost. It runs in the page (standard library only).

```python
"""A cost matrix and the expected cost of each decision, worked on six cases. Standard library only, so it runs in the page.

Constructed scenario with invented cost units (not money from any real business): a clinic can phone a patient for a follow-up visit.
Phoning a patient who did not need it costs 1 unit (a wasted call). Not phoning a patient who did need it costs 5 units (a missed follow-up).
Phoning one who needed it, or leaving alone one who did not, costs 0.
"""
COST_FALSE_ALARM = 1.0      # phone, but the patient did not need it
COST_MISS = 5.0             # do not phone, but the patient needed it

# The model's chance that each of six patients needs the follow-up (constructed numbers) and what really happened.
cases = [("A", 0.05, 0), ("B", 0.12, 0), ("C", 0.20, 1), ("D", 0.35, 0), ("E", 0.60, 1), ("F", 0.90, 1)]

print("patient  chance   cost if we phone   cost if we do not   cheaper choice")
total_by_rule = {"phone when chance >= 0.5": 0.0, "phone when the expected cost is lower": 0.0}
for name, chance, needed in cases:
    cost_phone = (1 - chance) * COST_FALSE_ALARM                 # we pay only if the patient did not need it
    cost_leave = chance * COST_MISS                              # we pay only if the patient did need it
    choice = "phone" if cost_phone < cost_leave else "leave"
    print(f"{name:7s} {chance:6.2f} {cost_phone:18.2f} {cost_leave:19.2f}   {choice}")

    def realised(decision):
        """The cost that is really paid once we know what happened."""
        if decision == "phone":
            return COST_FALSE_ALARM if not needed else 0.0
        return COST_MISS if needed else 0.0

    total_by_rule["phone when chance >= 0.5"] += realised("phone" if chance >= 0.5 else "leave")
    total_by_rule["phone when the expected cost is lower"] += realised(choice)

print()
for rule, total in total_by_rule.items():
    print(f"{rule:40s} total realised cost on these six: {total:.1f} units")
print(f"\nthe break-even chance is COST_FALSE_ALARM / (COST_FALSE_ALARM + COST_MISS) = {COST_FALSE_ALARM / (COST_FALSE_ALARM + COST_MISS):.3f}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
patient  chance   cost if we phone   cost if we do not   cheaper choice
A         0.05               0.95                0.25   leave
B         0.12               0.88                0.60   leave
C         0.20               0.80                1.00   phone
D         0.35               0.65                1.75   phone
E         0.60               0.40                3.00   phone
F         0.90               0.10                4.50   phone

phone when chance >= 0.5                 total realised cost on these six: 5.0 units
phone when the expected cost is lower    total realised cost on these six: 1.0 units

the break-even chance is COST_FALSE_ALARM / (COST_FALSE_ALARM + COST_MISS) = 0.167
```

What to notice:

- **The two rules disagree on patients C and D** (chances 0.20 and 0.35): the 0.5 rule leaves them alone, the cost rule phones them. C needed the follow-up, so leaving C alone cost 5; phoning D was a wasted call and cost 1. The totals on these six are 5.0 for the 0.5 rule and 1.0 for the cost rule.
- **Six patients prove nothing:** section 2 measures the same comparison on 442 real patients.

**Try it.** *Predict:* what happens to the break-even chance, and to the choices, if a miss costs 1 unit instead of 5? *Run:* change `COST_MISS = 5.0` to `COST_MISS = 1.0` and press Run. *Explain:* why?

<details><summary>Answer</summary>

The break-even chance becomes $1/(1+1) = 0.500$, so only patients E and F (chances 0.60 and 0.90) are phoned, and the two rules make the same decisions and both total 1.0 (patient C, now cheap to miss, costs 1). When both mistakes cost the same, "more likely than not" is the right cut and 0.5 is no longer a default but the answer.

</details>

## 2. Accuracy Is Not Cost, on Real Data (Core)

Now the same comparison on real rows. We use the 442 diabetes patients, with "high" meaning a disease progression of 200 or more (28.7% of the patients), and the cost matrix above (a wasted call 1, a miss 5, invented units; the diabetes data say nothing about phone calls or clinics). The model is a logistic regression on the ten features, scaled. Five policies are compared over 30 random stratified splits: never phone, always phone, cut at 0.5, cut at the break-even $1/6$, and a cut **chosen on validation rows** (a quarter of the training rows held back, scanned over thresholds from 0.02 to 0.98). For each policy the program prints accuracy and the cost per patient.

```python
"""Accuracy against cost. Real data: 442 diabetes patients, 'high' = progression of 200 or more (28.7% of patients). Cost matrix in invented units: a wasted follow-up
call costs 1, a missed high-risk patient costs 5, correct decisions cost 0. Logistic regression on all ten features (scaled); 30 stratified random splits."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_diabetes(scaled=False)
X, y = data.data, (data.target >= 200).astype(int)
COST_FALSE_ALARM, COST_MISS = 1.0, 5.0
formula = COST_FALSE_ALARM / (COST_FALSE_ALARM + COST_MISS)
print(f"{len(y)} patients, {y.mean():.1%} high; break-even chance from the cost matrix: {formula:.3f}\n")


def cost_per_patient(truth, act):
    return (np.sum((truth == 1) & ~act) * COST_MISS + np.sum((truth == 0) & act) * COST_FALSE_ALARM) / len(truth)


def fit(rows_X, rows_y):
    return make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(rows_X, rows_y)


policies = ["never phone", "always phone", "threshold 0.5", f"threshold {formula:.3f} (from the costs)", "threshold chosen on validation rows"]
cost = {p: [] for p in policies}
accuracy = {p: [] for p in policies}
curve = []
for seed in range(30):
    X_rest, X_test, y_rest, y_test = train_test_split(X, y, test_size=0.25, random_state=seed, stratify=y)
    X_fit, X_val, y_fit, y_val = train_test_split(X_rest, y_rest, test_size=0.25, random_state=seed, stratify=y_rest)
    chance_val = fit(X_fit, y_fit).predict_proba(X_val)[:, 1]
    grid = np.linspace(0.02, 0.98, 49)
    chosen = min(grid, key=lambda t: cost_per_patient(y_val, chance_val >= t))
    chance = fit(X_rest, y_rest).predict_proba(X_test)[:, 1]
    decisions = {policies[0]: np.zeros(len(y_test), bool), policies[1]: np.ones(len(y_test), bool), policies[2]: chance >= 0.5,
                 policies[3]: chance >= formula, policies[4]: chance >= chosen}
    for p, act in decisions.items():
        cost[p].append(cost_per_patient(y_test, act))
        accuracy[p].append(np.mean(act == y_test))
    curve.append([cost_per_patient(y_test, chance >= t) for t in np.linspace(0.02, 0.98, 49)])

print("policy                                     accuracy   cost per patient (mean over 30 splits, spread)")
for p in policies:
    print(f"{p:42s} {np.mean(accuracy[p]):8.3f}   {np.mean(cost[p]):.3f} +/- {np.std(cost[p]):.3f}")
mean_curve = np.mean(curve, axis=0)
grid = np.linspace(0.02, 0.98, 49)
print(f"\nlowest cost on the test rows over thresholds 0.02 to 0.98: {mean_curve.min():.3f} at threshold {grid[mean_curve.argmin()]:.2f} (a look-back, not a way to choose)")
```

**Observed output (Python 3.13.14, numpy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
442 patients, 28.7% high; break-even chance from the cost matrix: 0.167

policy                                     accuracy   cost per patient (mean over 30 splits, spread)
never phone                                   0.712   1.441 +/- 0.000
always phone                                  0.288   0.712 +/- 0.000
threshold 0.5                                 0.813   0.654 +/- 0.118
threshold 0.167 (from the costs)              0.708   0.434 +/- 0.070
threshold chosen on validation rows           0.670   0.436 +/- 0.073

lowest cost on the test rows over thresholds 0.02 to 0.98: 0.401 at threshold 0.12 (a look-back, not a way to choose)
```

![A line chart of the mean cost per patient on 30 splits of the diabetes data against the decision threshold. The cost is 0.654 at a threshold of 0.5 and 0.434 at 1/6, the break-even chance worked out from the cost matrix, and it rises on both sides of the low point. Dashed lines mark the policies of never phoning (1.441) and always phoning (0.712).](images/cost-by-threshold.svg)

*Cost per patient against the threshold. The break-even chance, not 0.5, is near the low point.*

What to notice:

- **The best accuracy is not the lowest cost.** Cutting at 0.5 gives accuracy 0.813 and costs 0.654 per patient. Cutting at 1/6 gives accuracy 0.708 and costs 0.434, about a third less. The cheaper rule has the lower accuracy, and even a lower accuracy than "never phone" (0.712).
- **The default cut barely beats phoning everyone.** Always phoning has accuracy 0.288 and costs 0.712, only 0.058 more than the 0.5 cut, about half the spread of that cut's own cost across splits (0.118).
- **The cut from the costs and the cut chosen on validation rows cost the same:** 0.434 and 0.436, with a spread of 0.07 across splits.
- **The lowest point on the test rows is 0.401 at a threshold of 0.12.** That is a look-back at the test rows, not a way to pick a threshold: a threshold picked on the rows you report on gives a flattering number (the splits lesson explains why).

## 3. When a Model Should Abstain (Core)

So far the model always decided. A model can also **abstain**: decline to answer and hand the case to someone who can, a person or a slower, safer process. This is called a **reject option**. Two words describe how it is used:

- **Coverage** is the share of cases the model answers on its own.
- **Accuracy on the answered cases** is the accuracy among only those, ignoring the cases handed on.

Abstaining pays only if the cases the model is unsure of are the ones it gets wrong. Then demanding more confidence lowers coverage and raises accuracy on what it still answers.

> **A constructed scenario, not a documented incident.** A model reads handwritten digits. A wrong automatic answer costs 10 units. Sending a case to a person costs 1 unit, and we **assume** that the person is wrong 1% of the time. That 1% is an assumption of this example, not a measurement, and section 5 tests how much it matters.

**The problem.** Decide whether the model answers a case alone or hands it to a person, given its confidence $c$ in its own answer.

**The numbers.** A wrong answer costs $c_{\text{wrong}} = 10$, a review costs $c_{\text{review}} = 1$, and the reviewer is wrong $e = 0.01$ of the time.

**The formula.** Answering alone costs, on average, $(1 - c)\,c_{\text{wrong}}$, because we pay only when the model is wrong. A review costs $c_{\text{review}} + e\, c_{\text{wrong}}$: the person's price plus the person's own chance of being wrong. Answer alone when the first is the smaller:

$$1 - c < \frac{c_{\text{review}} + e\, c_{\text{wrong}}}{c_{\text{wrong}}} \quad\Longleftrightarrow\quad c > 1 - \frac{c_{\text{review}} + e\, c_{\text{wrong}}}{c_{\text{wrong}}}$$

| Symbol | Meaning |
|:---:|:---|
| $c$ | the model's confidence in its own answer, taken as the chance that the answer is right |
| $c_{\text{wrong}}$ | what a wrong automatic answer costs (10 units) |
| $c_{\text{review}}$ | what one review costs (1 unit) |
| $e$ | the chance that the reviewer is wrong (0.01, an assumption) |

**The substitution.** The break-even chance of being wrong is $(1 + 0.01 \times 10) / 10 = 0.11$, so the model answers alone when its confidence is at least $1 - 0.11 = 0.89$.

**What the number means.** Below 0.89 the chance of a wrong answer exceeds 0.11, which costs more on average than the 1.1 units of a review. As before, the confidence is taken to be a real chance.

The program lays out eight constructed cases and prints the total cost for several thresholds. It runs in the page (standard library only).

```python
"""When should a model hand a case to a person? Eight cases worked by hand. Standard library only, so it runs in the page.

Constructed scenario with invented units (not money from any real business): a wrong automatic answer costs 10 units; a person reviewing a case costs 1 unit
and, as an ASSUMPTION of this example, gets the case wrong 1% of the time (so 0.1 units of expected error cost on top of the 1).
"""
COST_WRONG = 10.0
COST_REVIEW = 1.0
REVIEWER_ERROR = 0.01            # an assumption, not a measurement

# (the model's confidence in its own answer, was that answer right?) sorted by confidence
cases = [(0.99, True), (0.97, True), (0.95, True), (0.90, True), (0.80, False), (0.72, True), (0.60, False), (0.55, False)]


def total_cost(threshold):
    """Answer automatically when confidence >= threshold, otherwise send the case to a person."""
    cost = 0.0
    for confidence, right in cases:
        if confidence >= threshold:
            cost += 0.0 if right else COST_WRONG
        else:
            cost += COST_REVIEW + REVIEWER_ERROR * COST_WRONG
    return cost


print("threshold   answered by the model   of those, right   coverage   total cost")
for threshold in (0.0, 0.50, 0.58, 0.75, 0.85, 0.92, 1.01):
    answered = [right for confidence, right in cases if confidence >= threshold]
    right_count = sum(answered)
    accuracy = f"{right_count / len(answered):.2f}" if answered else "  -"
    print(f"{threshold:9.2f} {len(answered):12d} of {len(cases)} {right_count:14d} ({accuracy}) {len(answered) / len(cases):9.2f} {total_cost(threshold):12.1f}")

break_even = (COST_REVIEW + REVIEWER_ERROR * COST_WRONG) / COST_WRONG
print(f"\nsend a case to a person when its chance of being wrong exceeds {break_even:.2f}, that is when confidence is below {1 - break_even:.2f}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
threshold   answered by the model   of those, right   coverage   total cost
     0.00            8 of 8              5 (0.62)      1.00         30.0
     0.50            8 of 8              5 (0.62)      1.00         30.0
     0.58            7 of 8              5 (0.71)      0.88         21.1
     0.75            5 of 8              4 (0.80)      0.62         13.3
     0.85            4 of 8              4 (1.00)      0.50          4.4
     0.92            3 of 8              3 (1.00)      0.38          5.5
     1.01            0 of 8              0 (  -)      0.00          8.8

send a case to a person when its chance of being wrong exceeds 0.11, that is when confidence is below 0.89
```

![A bar chart of eight cases ordered by the model's confidence from 0.99 down to 0.55. Bars for right answers are blue and wrong answers amber. The four most confident cases are all right and above a dashed line at 0.89, where the model answers on its own. Below the line a person reviews four cases: one the model had right and three it had wrong.](images/eight-cases-by-confidence.svg)

*Eight cases sorted by the model's confidence. The three wrong answers are all below the break-even line.*

What to notice:

- **Answering everything costs 30.0** (three wrong answers at 10 each), and handing everything to a person costs 8.8 (eight reviews at 1.1).
- **The cheapest row is a threshold of 0.85, at 4.4,** with coverage 0.50: four cases answered, all right, four reviewed. Raising the threshold to 0.92 cost more (5.5), because a case the model had right went to a person for nothing.
- **Accuracy on the answered cases rose with the threshold:** 0.62, 0.71, 0.80, then 1.00, and says nothing about the cases handed on.
- **Eight cases only show the arithmetic;** the next section measures the curve on 1,097 real images.

**Try it.** *Predict:* if the reviewer were wrong 20% of the time, would the break-even confidence go up or down? *Run:* change `REVIEWER_ERROR = 0.01` to `0.2` and press Run. *Explain:* why?

<details><summary>Answer</summary>

The break-even chance of being wrong rises to $(1 + 0.2 \times 10)/10 = 0.30$, so the model should answer alone down to a confidence of 0.70: a worse reviewer makes the model's own answers relatively more attractive. The costs rise (30.0, 23.0, 19.0, 12.0, 15.0, 24.0 for the thresholds 0, 0.58, 0.75, 0.85, 0.92, 1.01). The table's cheapest row is still 0.85 at 12.0, and a threshold of exactly 0.70 would cost 16.0, more than 0.85: with the 0.80 case wrong, the formula's threshold is not best on these eight cases. The formula assumes that confidence is the real chance of being right; eight cases cannot confirm that.

</details>

## 4. The Coverage Against Accuracy Curve, Measured (Core)

The real test of abstention is whether the model's confidence ranks its own mistakes. The program uses the handwritten digits with a deliberately small training set (300 images) so that the model makes mistakes worth studying. A scaled logistic regression is trained on 300 images; 400 more are kept as validation rows (section 5 uses them); and **1,097 images** the model never saw are the test rows. The model's **confidence** is its largest class probability. The program sorts the test images from most to least confident, keeps the top 90%, 80% and so on, and measures accuracy on the ones it keeps. As a control, it also drops images at random.

```python
"""Coverage against accuracy. Real data: the 1,797 handwritten digits, a deliberately small training set (300 images) so that the model makes mistakes worth studying.
The model answers only when its confidence (the largest class probability) is high enough; the rest would go to a person. Scored on 1,097 images never used for training."""
import numpy as np
import sklearn
from sklearn.datasets import load_digits
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
digits = load_digits()
X_train, X_rest, y_train, y_rest = train_test_split(digits.data, digits.target, train_size=300, random_state=0, stratify=digits.target)
X_val, X_test, y_val, y_test = train_test_split(X_rest, y_rest, train_size=400, random_state=1, stratify=y_rest)     # validation rows are used in the next program
print(f"train {len(y_train)}, validation {len(y_val)}, test {len(y_test)}")

model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(X_train, y_train)
chance = model.predict_proba(X_test)
confidence = chance.max(axis=1)
right = model.classes_[chance.argmax(axis=1)] == y_test
print(f"answering every image: accuracy {right.mean():.3f}, {int((~right).sum())} wrong of {len(y_test)}")
print(f"mean confidence {confidence.mean():.3f}; mean confidence when right {confidence[right].mean():.3f}, when wrong {confidence[~right].mean():.3f}")

order = np.argsort(-confidence)                         # most confident first
rng = np.random.default_rng(0)
print("\ncoverage   model answers   accuracy on those   wrong ones kept   threshold on confidence   accuracy if cases were dropped at random")
for coverage in (1.0, 0.9, 0.8, 0.7, 0.6, 0.5):
    n = int(round(coverage * len(y_test)))
    kept = order[:n]
    random_accuracy = np.mean([right[rng.permutation(len(right))[:n]].mean() for _ in range(200)])
    print(f"{coverage:8.0%} {n:14d} {right[kept].mean():19.3f} {int((~right[kept]).sum()):17d} {confidence[kept].min():25.3f} {random_accuracy:38.3f}")
```

**Observed output (Python 3.13.14, numpy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
train 300, validation 400, test 1097
answering every image: accuracy 0.928, 79 wrong of 1097
mean confidence 0.911; mean confidence when right 0.933, when wrong 0.627

coverage   model answers   accuracy on those   wrong ones kept   threshold on confidence   accuracy if cases were dropped at random
    100%           1097               0.928                79                     0.269                                  0.928
     90%            987               0.971                29                     0.678                                  0.928
     80%            878               0.989                10                     0.875                                  0.927
     70%            768               0.996                 3                     0.931                                  0.928
     60%            658               1.000                 0                     0.961                                  0.928
     50%            548               1.000                 0                     0.975                                  0.928
```

![A line chart with coverage on the horizontal axis, reversed so that the model answers everything at the left and fewer cases to the right, and accuracy on the answered cases on the vertical axis. Answering all cases gives 0.928; at 90% coverage 0.971, at 80% 0.989, at 70% 0.996 and at 60% 1.000. A dashed line at 0.928 shows that dropping cases at random changes nothing.](images/coverage-against-accuracy.svg)

*Accuracy on the answered cases as coverage falls. The dashed line is what dropping cases at random gives.*

What to notice:

- **The confidence is informative.** Answering all 1,097 images gives 0.928 (79 wrong). Keeping the 80% the model is surest of gives 0.989, with 10 wrong among the 878 answered.
- **Dropping cases at random changes nothing** (0.928 at every coverage): the gain comes from the model's confidence, not from having fewer cases.
- **The mistakes are in the low-confidence tail.** The mean confidence was 0.933 when the model was right and 0.627 when it was wrong. At 60% coverage none of the 658 answered images was wrong, while a person is shown 439 images to catch the 79 mistakes.
- **The "1.000" at 60% coverage is a fact about these 658 images,** not a guarantee: another split may show a few errors there.

## 5. Who Reviews, and What It Costs (Hands-on)

Section 3 gave a formula; section 4 gave a curve. Now put prices on the curve. We use the same model and rows, with the constructed prices of section 3 (a wrong answer 10, a review 1, a reviewer wrong 1% of the time, an assumption). The program compares four policies on the **test** images: never send to a person, send everything, use the formula threshold 0.89, and use the threshold with the lowest cost on the **validation** images.

```python
"""The total cost of sending the doubtful cases to a person. Same digits model as the coverage program. Invented cost units: a wrong automatic answer costs 10, a review
costs 1, and (an assumption) the reviewer is wrong 1% of the time. The confidence threshold is chosen on 400 validation images and the cost is read once on the test images."""
import numpy as np
import sklearn
from sklearn.datasets import load_digits
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
COST_WRONG, COST_REVIEW, REVIEWER_ERROR = 10.0, 1.0, 0.01
digits = load_digits()
X_train, X_rest, y_train, y_rest = train_test_split(digits.data, digits.target, train_size=300, random_state=0, stratify=digits.target)
X_val, X_test, y_val, y_test = train_test_split(X_rest, y_rest, train_size=400, random_state=1, stratify=y_rest)
model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(X_train, y_train)


def confidence_and_right(X, y):
    chance = model.predict_proba(X)
    return chance.max(axis=1), model.classes_[chance.argmax(axis=1)] == y


def cost_per_image(confidence, right, threshold):
    """Answer when confidence >= threshold; otherwise a person reviews (cost of the review plus the reviewer's expected error)."""
    answered = confidence >= threshold
    return (np.sum(~right[answered]) * COST_WRONG + np.sum(~answered) * (COST_REVIEW + REVIEWER_ERROR * COST_WRONG)) / len(right)


conf_val, right_val = confidence_and_right(X_val, y_val)
conf_test, right_test = confidence_and_right(X_test, y_test)
break_even = (COST_REVIEW + REVIEWER_ERROR * COST_WRONG) / COST_WRONG
formula = 1 - break_even
grid = np.linspace(0.30, 1.00, 71)
chosen = min(grid, key=lambda t: cost_per_image(conf_val, right_val, t))

print(f"break-even chance of being wrong {break_even:.2f}: the formula says answer when confidence >= {formula:.2f}")
print(f"threshold with the lowest cost on the validation images: {chosen:.2f}\n")
print("policy                                      threshold   share sent to a person   cost per image on the test images")
for label, t in (("never send to a person", 0.0), ("formula threshold", formula), ("threshold chosen on validation", chosen), ("always send to a person", 2.0)):
    share = float(np.mean(conf_test < t))
    print(f"{label:42s} {t:9.2f} {share:24.1%} {cost_per_image(conf_test, right_test, t):35.3f}")
```

**Observed output (Python 3.13.14, numpy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
break-even chance of being wrong 0.11: the formula says answer when confidence >= 0.89
threshold with the lowest cost on the validation images: 0.74

policy                                      threshold   share sent to a person   cost per image on the test images
never send to a person                          0.00                     0.0%                               0.720
formula threshold                               0.89                    22.2%                               0.335
threshold chosen on validation                  0.74                    12.1%                               0.352
always send to a person                         2.00                   100.0%                               1.100
```

![A line chart of the cost per digit image against the confidence threshold, for validation images in grey and test images in blue. Cost is highest at the left, where the model answers everything, and at the right, where every image is reviewed, and lowest in between. The threshold from the formula (0.89) and the one chosen on validation (0.74) are marked and give about the same cost on the test images.](images/cost-by-confidence-threshold.svg)

*Cost per image against the confidence threshold. The low region is wide and shallow.*

What to notice:

- **Abstaining cut the cost by about half:** from 0.720 per image (never send) to 0.335 (formula) and 0.352 (chosen on validation), against 1.100 for sending everything.
- **The two thresholds, 0.89 and 0.74, send very different shares to a person** (22.2% and 12.1%) **and cost about the same** (0.335 and 0.352). The curve is shallow near its low point, so a threshold that is roughly right costs little. This is one split of this table, and I did not measure the spread.
- **The thresholds were not chosen on the rows they were scored on.** The 0.74 comes from the validation images, the score from the test images.
- **Reviewers cost a tenth of a wrong answer here, by assumption.** How much the answer depends on that assumption is the next measurement.

The reviewer's price is the least certain number in the formula, so test it: how does the break-even confidence move when the review costs 0.25, 1 or 3 units and the reviewer is wrong 0, 1% or 5% of the time? The program uses only the standard library, so you can run it in the page.

```python
"""How the abstention rule moves with the cost of a review and the reviewer's own error rate. Standard library only, so it runs in the page.

The rule: send a case to a person when its chance of being wrong, times the cost of a wrong answer, exceeds the cost of a review plus the expected cost of the reviewer's own errors.
Units are invented; the reviewer error rates are assumptions to vary, not measurements.
"""
COST_WRONG = 10.0

print("review cost   reviewer error   break-even chance of being wrong   model answers alone when confidence is at least")
for review in (0.25, 1.0, 3.0):
    for reviewer_error in (0.0, 0.01, 0.05):
        break_even = (review + reviewer_error * COST_WRONG) / COST_WRONG
        if break_even >= 1:
            note = "never (a review costs more than a wrong answer)"
        else:
            note = f"{1 - break_even:.3f}"
        print(f"{review:11.2f} {reviewer_error:16.2f} {break_even:34.3f}   {note}")
```

```text
review cost   reviewer error   break-even chance of being wrong   model answers alone when confidence is at least
       0.25             0.00                              0.025   0.975
       0.25             0.01                              0.035   0.965
       0.25             0.05                              0.075   0.925
       1.00             0.00                              0.100   0.900
       1.00             0.01                              0.110   0.890
       1.00             0.05                              0.150   0.850
       3.00             0.00                              0.300   0.700
       3.00             0.01                              0.310   0.690
       3.00             0.05                              0.350   0.650
```

- **The review price moves the threshold far more than the reviewer's mistakes do.** At a price of 1, a reviewer wrong 5% of the time moves the break-even confidence from 0.900 to 0.850; going from a price of 1 to 3 moves it from 0.890 to 0.690.
- **A cheap review means a high confidence bar:** at 0.25 the model must be at least 0.965 sure before it answers alone.
- **So state the prices you assumed.** A threshold from a formula is a conclusion from a cost matrix, and the cost matrix is an assumption that someone else must be able to challenge.

## 6. Why a Better Offline Metric May Not Move the Business Number (Hands-on)

Offline scores are measured on stored rows; the business number is measured after deployment. Two gaps between them can be measured on the data in this lesson.

**A better ranking score does not always mean a lower cost.** The next program compares a logistic regression with a random forest on the diabetes data, split by split on 60 splits, both with the cut at 1/6. The linear model has the higher ranking score (ROC AUC), 0.861 against 0.853, and the lower cost, 0.440 against 0.465 per patient. On average the two agree; split by split they do not always.

```python
"""Does the model with the better ranking score (ROC AUC) also cost less? Real data: diabetes, 'high' = progression of 200 or more; cost matrix in invented units
(wasted call 1, missed patient 5), decisions at the break-even threshold 1/6. Two models on 60 stratified splits, compared split by split."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_diabetes(scaled=False)
X, y = data.data, (data.target >= 200).astype(int)
THRESHOLD = 1 / 6


def cost_per_patient(truth, act):
    return (np.sum((truth == 1) & ~act) * 5.0 + np.sum((truth == 0) & act) * 1.0) / len(truth)


auc_gap, cost_gap, agree = [], [], []
auc = {"linear": [], "forest": []}
cost = {"linear": [], "forest": []}
for seed in range(60):
    X_a, X_b, y_a, y_b = train_test_split(X, y, test_size=0.25, random_state=seed, stratify=y)
    linear = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(X_a, y_a).predict_proba(X_b)[:, 1]
    forest = RandomForestClassifier(n_estimators=200, min_samples_leaf=5, random_state=0).fit(X_a, y_a).predict_proba(X_b)[:, 1]
    for name, score in (("linear", linear), ("forest", forest)):
        auc[name].append(roc_auc_score(y_b, score))
        cost[name].append(cost_per_patient(y_b, score >= THRESHOLD))
    auc_gap.append(auc["linear"][-1] - auc["forest"][-1])
    cost_gap.append(cost["forest"][-1] - cost["linear"][-1])               # positive: the linear model costs less
    agree.append(np.mean((linear >= THRESHOLD) == (forest >= THRESHOLD)))

print(f"ROC AUC: linear {np.mean(auc['linear']):.3f}, forest {np.mean(auc['forest']):.3f}; cost per patient: linear {np.mean(cost['linear']):.3f}, forest {np.mean(cost['forest']):.3f}")
same = sum((a > 0) == (c > 0) for a, c in zip(auc_gap, cost_gap))
print(f"the model with the higher AUC also had the lower cost on {same} of 60 splits, the opposite on {60 - same}")
print(f"the two models made the same decision for {np.mean(agree):.1%} of patients on average")
print(f"mean AUC gap (linear minus forest) {np.mean(auc_gap):+.3f}; mean cost gap in favour of linear {np.mean(cost_gap):+.3f} units per patient, spread {np.std(cost_gap):.3f}")
```

**Observed output (Python 3.13.14, numpy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
ROC AUC: linear 0.861, forest 0.853; cost per patient: linear 0.440, forest 0.465
the model with the higher AUC also had the lower cost on 40 of 60 splits, the opposite on 20
the two models made the same decision for 89.1% of patients on average
mean AUC gap (linear minus forest) +0.009; mean cost gap in favour of linear +0.024 units per patient, spread 0.071
```

- **The model with the higher AUC cost less on 40 of 60 splits, and more on 20.** On a third of the splits the ordering of the scores disagreed with the ordering of the costs.
- **The two models made the same decision for 89.1% of the patients.** The score ranks every pair of patients; the cost only cares about the patients near the cut. A gain in ranking among patients far from the cut changes no decision.
- **The gaps are small compared with their spread:** the mean cost gap is 0.024 units per patient with a spread of 0.071 across splits.

**The right threshold moves when the share of positives moves.** The chance a model gives depends on how common the positive class was in the rows it learned from. If the share changes after deployment (a new group of patients, a quieter season), the same chance means something else. The next program re-weights the test rows so that the share of high-risk patients looks like 28.7%, 15% or 5%, with the same model and cost matrix, and compares the break-even 1/6 kept as it is with a threshold moved by the rule that matches the new share. This is a simulation of a change by re-weighting, not an observed change, and the moved threshold assumes the model's chances were right at the original share and that only the share moved.

```python
"""The same model when the share of high-risk patients changes. Real data: diabetes, 'high' = progression of 200 or more (28.7% of patients). The test rows are re-weighted
so that the share of high-risk patients looks like 28.7%, 15% or 5%, with the same model and the same cost matrix (wasted call 1, missed patient 5, invented units)."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_diabetes(scaled=False)
X, y = data.data, (data.target >= 200).astype(int)
FIXED = 1 / 6


def weighted_cost(truth, act, weights):
    return (np.sum(weights * ((truth == 1) & ~act)) * 5.0 + np.sum(weights * ((truth == 0) & act)) * 1.0) / weights.sum()


def prior_shifted_threshold(prior_new, prior_old):
    """The break-even chance 1/6 on the NEW scale, turned into a threshold on this model's chances (which were learned at the OLD share of high-risk patients)."""
    odds = (FIXED / (1 - FIXED)) * (prior_old / (1 - prior_old)) / (prior_new / (1 - prior_new))
    return odds / (1 + odds)


rows = {share: {"never": [], "fixed": [], "moved": []} for share in (0.287, 0.15, 0.05)}
for seed in range(30):
    X_a, X_b, y_a, y_b = train_test_split(X, y, test_size=0.25, random_state=seed, stratify=y)
    chance = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(X_a, y_a).predict_proba(X_b)[:, 1]
    old = y.mean()                                          # the share of high-risk patients the model was learned at (stratified splits keep it)
    for share in rows:
        weights = np.where(y_b == 1, share / old, (1 - share) / (1 - old))
        t = prior_shifted_threshold(share, old)
        rows[share]["never"].append(weighted_cost(y_b, np.zeros(len(y_b), bool), weights))
        rows[share]["fixed"].append(weighted_cost(y_b, chance >= FIXED, weights))
        rows[share]["moved"].append(weighted_cost(y_b, chance >= t, weights))

print("share of high-risk patients   never phone   threshold 1/6 kept   threshold moved to match the new share (cost per patient)")
for share, r in rows.items():
    t = prior_shifted_threshold(share, y.mean())
    print(f"{share:27.1%} {np.mean(r['never']):13.3f} {np.mean(r['fixed']):20.3f} {np.mean(r['moved']):20.3f}   (threshold {t:.3f})")
```

**Observed output (Python 3.13.14, numpy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
share of high-risk patients   never phone   threshold 1/6 kept   threshold moved to match the new share (cost per patient)
                      28.7%         1.440                0.434                0.434   (threshold 0.167)
                      15.0%         0.753                0.399                0.377   (threshold 0.314)
                       5.0%         0.251                0.373                0.181   (threshold 0.605)
```

- **At a 5% share the fixed threshold is worse than doing nothing:** 0.373 per patient against 0.251 for never phoning, while the moved threshold (0.605) costs 0.181.
- **At 28.7%, where the model learned, the two rules are the same** (0.434). Away from that share, a threshold that was right can stop being right without any change to the model.
- **The same model, the same costs and the same code gave three different answers.** The offline number was not wrong; it described the rows it was measured on.

Other reasons the offline number can miss the business number exist (the labels arrive late; people change what they do because of the model; the stored rows are not the rows that arrive). They are well known, but this lesson did not measure them, so treat the list as things to check rather than findings.

## 7. Common Mistakes and How to Fix Them (Hands-on)

**1. Cutting at 0.5 because it is the default.** On the diabetes rows that rule cost 0.654 against 0.434 at the break-even (section 2). Fix: write the cost matrix first, and derive the cut from it.

**2. Scoring a threshold on the rows used to choose it.** The lowest point on the test curve (0.401 at 0.12) is a look-back; reporting it as the result flatters the model. Fix: choose on validation rows, score on test rows (section 5).

**3. Treating accuracy on answered cases as the accuracy of the system.** 0.989 at 80% coverage says nothing about the 219 images handed on. Fix: report coverage, accuracy on the answered cases, and the share sent to a person together.

**4. Leaving the reviewer out of the cost.** A review costs money, and the reviewer is also sometimes wrong (Practice, exercise 6). Fix: put the review price and an explicit assumption about the reviewer in the formula.

**5. Ranking cases by the wrong number.** Using a probability of a class that is not the model's own answer ranks the cases badly (Practice, exercise 7). Fix: the confidence is the largest class probability, the chance of the answer given.

**6. Keeping a threshold after the share of positives moved.** Section 6: at 5% the fixed threshold cost more than doing nothing. Fix: monitor the share, and re-derive the threshold when it moves.

**7. Reporting a cost without its units and assumptions.** A cost per image means nothing without what a wrong answer and a review were priced at. Fix: print the cost matrix next to the number.

## 8. A Confidence Score Is Not Always a Probability (Advanced)

The formula threshold assumes that confidence equals the chance of being right. Ranking only needs the order of the confidences to be informative; the formula also needs their size. The next program tests both on three models on the digits: the logistic regression of section 4, a random forest (200 trees) and k-nearest neighbours (5 neighbours). First it asks whether the confidence ranks the mistakes (accuracy on the top 90% and 80%); then whether the formula threshold of 0.89 works on each model's confidence.

```python
"""Which confidence score is good enough for the cost formula? Digits, 300 training images, three model families. Ranking the mistakes (the coverage curve) and using the
probability itself as a cost threshold are different jobs. Invented units as before: wrong answer 10, review 1, reviewer wrong 1% of the time (assumed)."""
import numpy as np
import sklearn
from sklearn.datasets import load_digits
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
COST_WRONG, COST_REVIEW, REVIEWER_ERROR = 10.0, 1.0, 0.01
formula = 1 - (COST_REVIEW + REVIEWER_ERROR * COST_WRONG) / COST_WRONG
digits = load_digits()
X_train, X_rest, y_train, y_rest = train_test_split(digits.data, digits.target, train_size=300, random_state=0, stratify=digits.target)
X_val, X_test, y_val, y_test = train_test_split(X_rest, y_rest, train_size=400, random_state=1, stratify=y_rest)
models = {"logistic regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)),
          "random forest (200 trees)": RandomForestClassifier(n_estimators=200, random_state=0),
          "k-nearest neighbours (k=5)": KNeighborsClassifier(n_neighbors=5)}


def cost_per_image(confidence, right, threshold):
    answered = confidence >= threshold
    return (np.sum(~right[answered]) * COST_WRONG + np.sum(~answered) * (COST_REVIEW + REVIEWER_ERROR * COST_WRONG)) / len(right)


print(f"formula threshold: answer when confidence >= {formula:.2f}\n")
rows = []
for name, model in models.items():
    model.fit(X_train, y_train)
    out = {}
    for key, (X, y) in (("val", (X_val, y_val)), ("test", (X_test, y_test))):
        chance = model.predict_proba(X)
        out[key] = (chance.max(axis=1), model.classes_[chance.argmax(axis=1)] == y)
    conf, right = out["test"]
    order = np.argsort(-conf)
    at = lambda c: right[order[: int(round(c * len(right)))]].mean()
    chosen = min(np.linspace(0.3, 1.0, 71), key=lambda t: cost_per_image(*out["val"], t))
    rows.append((name, right.mean(), at(0.9), at(0.8), conf.mean(), np.mean(conf < formula), cost_per_image(conf, right, formula), cost_per_image(conf, right, chosen)))

print("1. does the confidence rank the mistakes? (accuracy on the answers kept)")
print("model                        all answered   top 90% by confidence   top 80% by confidence")
for name, acc, a90, a80, *_ in rows:
    print(f"{name:27s} {acc:13.3f} {a90:23.3f} {a80:23.3f}")
print("\n2. is the confidence a probability you can compare with the formula threshold?")
print("model                        mean confidence   sent to a person at 0.89   cost per image at 0.89   cost per image, threshold chosen on validation")
for name, _, _, _, mean_conf, share, formula_cost, chosen_cost in rows:
    print(f"{name:27s} {mean_conf:15.3f} {share:26.1%} {formula_cost:24.3f} {chosen_cost:48.3f}")
```

**Observed output (Python 3.13.14, numpy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
formula threshold: answer when confidence >= 0.89

1. does the confidence rank the mistakes? (accuracy on the answers kept)
model                        all answered   top 90% by confidence   top 80% by confidence
logistic regression                 0.928                   0.971                   0.989
random forest (200 trees)           0.926                   0.963                   0.990
k-nearest neighbours (k=5)          0.943                   0.976                   0.987

2. is the confidence a probability you can compare with the formula threshold?
model                        mean confidence   sent to a person at 0.89   cost per image at 0.89   cost per image, threshold chosen on validation
logistic regression                   0.911                      22.2%                    0.335                                            0.352
random forest (200 trees)             0.634                      90.3%                    0.994                                            0.321
k-nearest neighbours (k=5)            0.923                      24.6%                    0.307                                            0.328
```

What to notice:

- **All three confidences rank the mistakes well.** At 80% coverage the accuracy on the answered images is 0.989 for the logistic regression, 0.990 for the forest and 0.987 for the neighbours.
- **Only two of the three can be compared with the formula.** The forest's mean confidence is 0.634 against 0.911 for the logistic regression, and at 0.89 the forest sends 90.3% of the images to a person, so its cost (0.994) is nearly the cost of reviewing everything (1.100).
- **A threshold chosen on validation rows works for all three:** the cost is 0.352, 0.321 and 0.328, and the forest goes from the worst to the best.
- **So there are two steps.** Check the confidence ranks the mistakes (needs only an order). Then either calibrate the confidence so that it is a chance, or choose the threshold on validation rows. [The calibration lesson](../06-probability-calibration-and-error-analysis/README.md) measures calibration and ways to repair it.

## Practice (Hands-on, then Advanced)

Nine exercises, then interview questions. Try each before opening its answer.

**Conceptual**

<details><summary><strong>1. True or false: the model with the highest accuracy always has the lowest cost.</strong></summary>

False. On the diabetes rows the cut at 0.5 had accuracy 0.813 and cost 0.654 per patient, and the cut at 1/6 had accuracy 0.708 and cost 0.434 (section 2). Accuracy counts both mistakes as one; the cost counts a miss as five times a false alarm. The two agree only when the two mistakes cost the same and the classes are balanced.

</details>

<details><summary><strong>2. What is a reject option, what is coverage, and what do you report beside the accuracy on the answered cases?</strong></summary>

A reject option lets the model decline a case and hand it to a person or a safer process. Coverage is the share of cases the model answers on its own. Report the accuracy on the answered cases together with coverage and with the share sent on, because 0.989 at 80% coverage is a different statement from 0.989 at 20% (sections 3 and 4).

</details>

<details><summary><strong>3. A wasted call and a missed patient both cost 1. What is the break-even chance, and what does that say about the usual cut of 0.5?</strong></summary>

$1/(1+1) = 0.5$. The usual cut is the break-even chance for equal costs. It is not wrong in itself; it is right only when the two mistakes cost the same.

</details>

**Numerical**

<details><summary><strong>4. A wasted call costs 2 and a miss costs 8. A patient has a 0.3 chance of needing the follow-up. What is the break-even chance, and do you phone?</strong></summary>

The break-even is $2/(2+8) = 0.20$. Phoning costs $(1 - 0.3) \times 2 = 1.4$, leaving alone costs $0.3 \times 8 = 2.4$, so phone. The program in the solution of exercise 9 prints these numbers (and runs in the page: it is the first program in that solution).

</details>

<details><summary><strong>5. A wrong automatic answer costs 20 and a review costs 2; the reviewer is never wrong. At what confidence does the model answer alone? What do you do at confidences 0.93 and 0.85?</strong></summary>

The break-even chance of being wrong is $2/20 = 0.10$, so the model answers alone when its confidence is at least 0.90. At 0.93 answering alone costs $0.07 \times 20 = 1.4$ against 2.0 for a review, so answer. At 0.85 it costs $0.15 \times 20 = 3.0$ against 2.0, so review. The same program prints these.

</details>

**Implementation and debugging**

**6.** The program below chooses a confidence threshold on the validation images, and reports a cost per image of 0.058, far lower than anything in section 5. Find the bug.

```python
"""Exercise 6: choosing the confidence threshold for sending cases to a person. The result looks too good."""
import numpy as np
from sklearn.datasets import load_digits
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

COST_WRONG, COST_REVIEW, REVIEWER_ERROR = 10.0, 1.0, 0.01
digits = load_digits()
X_train, X_rest, y_train, y_rest = train_test_split(digits.data, digits.target, train_size=300, random_state=0, stratify=digits.target)
X_val, X_test, y_val, y_test = train_test_split(X_rest, y_rest, train_size=400, random_state=1, stratify=y_rest)
model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(X_train, y_train)
chance = model.predict_proba(X_val)
confidence, right = chance.max(axis=1), model.classes_[chance.argmax(axis=1)] == y_val


def cost_per_image(threshold):
    answered = confidence >= threshold
    return (np.sum(~right[answered]) * COST_WRONG + np.sum(~answered) * REVIEWER_ERROR * COST_WRONG) / len(right)


grid = np.linspace(0.30, 1.01, 72)
best = min(grid, key=cost_per_image)
print(f"best threshold {best:.2f}, cost per image {cost_per_image(best):.3f}, share sent to a person {np.mean(confidence < best):.1%}")
```

```text
best threshold 0.95, cost per image 0.058, share sent to a person 33.2%
```

<details><summary>Solution</summary>

`cost_per_image` charges the reviewer's mistakes (`REVIEWER_ERROR * COST_WRONG`) but forgets the price of the review itself, `COST_REVIEW`. With the review price missing, sending an image costs only 0.1 (the reviewer's own error), so the search sends a third of the images (33.2%) and the cost looks tiny. The fix adds `COST_REVIEW` for each image sent. The fixed run (in the solution program below) gives a best threshold of 0.74, a cost of 0.263 per image on the validation images and 12.5% sent to a person. (It is lower than the 0.352 of section 5 because the threshold is scored on the rows that chose it, mistake 2.)

</details>

**7.** The program below should print the accuracy on the answered images at coverage 100%, 80% and 60%, but accuracy gets worse as coverage falls (0.928, 0.910, 0.880). Find the bug.

```python
"""Exercise 7: a coverage curve for the digits model that looks like noise. Same data and split as the lesson."""
import numpy as np
from sklearn.datasets import load_digits
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

digits = load_digits()
X_train, X_rest, y_train, y_rest = train_test_split(digits.data, digits.target, train_size=300, random_state=0, stratify=digits.target)
X_val, X_test, y_val, y_test = train_test_split(X_rest, y_rest, train_size=400, random_state=1, stratify=y_rest)
model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(X_train, y_train)
chance = model.predict_proba(X_test)
confidence = chance[:, 1]                                   # the model's confidence in its answer
right = model.classes_[chance.argmax(axis=1)] == y_test
order = np.argsort(-confidence)
for coverage in (1.0, 0.8, 0.6):
    kept = order[: int(round(coverage * len(y_test)))]
    print(f"coverage {coverage:.0%}: accuracy on the answers kept {right[kept].mean():.3f}")
```

```text
coverage 100%: accuracy on the answers kept 0.928
coverage 80%: accuracy on the answers kept 0.910
coverage 60%: accuracy on the answers kept 0.880
```

<details><summary>Solution</summary>

`confidence = chance[:, 1]` is the model's chance that the image is a **1**, not its confidence in its own answer, so the "most confident" images are the ones that look most like a 1, which says nothing about whether the answer is right. The confidence is the largest class probability, `chance.max(axis=1)`. The fixed run gives 0.928, 0.989 and 1.000.

</details>

**A decision**

<details><summary><strong>8. A manager says: "I want the model to be 100% accurate on whatever it answers. Set the threshold so that it is." What do you answer, using sections 3 and 4?</strong></summary>

It can be done on the test rows we have: on the 1,097 test images, accuracy on the answered cases reached 1.000 at 60% coverage, so 40% of the images (439) would be handed to a person. But that figure is a measurement on one set of images, not a guarantee: with different images a few errors would remain at that confidence. Ask what the business wants to pay for: the cost of those 439 reviews against the cost of the wrong answers that remain (section 5). A threshold chosen on the costs, with the review price stated, is a better target than a number for accuracy.

</details>

**An independent exercise**

**9.** Repeat the comparison of section 2 when a miss costs 10 instead of 5. What is the break-even chance, and how do the five policies compare?

<details><summary>Solution</summary>

The programs below print the numbers: first exercises 4 and 5 (which need no library), then the solutions of exercises 6, 7 and 9.

```python
"""Answers to the numerical exercises 4 and 5. Standard library only, so it runs in the page."""

# Exercise 4: a wasted call costs 2 units, a missed patient costs 8; correct decisions cost 0. A patient has a 0.3 chance of needing the follow-up.
cost_false_alarm, cost_miss, chance = 2.0, 8.0, 0.3
phone, leave = (1 - chance) * cost_false_alarm, chance * cost_miss
print(f"exercise 4: break-even chance {cost_false_alarm / (cost_false_alarm + cost_miss):.2f}; expected cost if we phone {phone:.1f}, if we do not {leave:.1f} -> {'phone' if phone < leave else 'leave'}")

# Exercise 5: a wrong automatic answer costs 20, a review costs 2, and the reviewer is never wrong.
cost_wrong, cost_review = 20.0, 2.0
break_even = cost_review / cost_wrong
print(f"exercise 5: send to a person when the chance of being wrong exceeds {break_even:.2f}, so answer alone when confidence is at least {1 - break_even:.2f}")
for confidence in (0.93, 0.85):
    answer_alone = (1 - confidence) * cost_wrong
    print(f"  confidence {confidence}: expected cost of answering alone {answer_alone:.1f}, of a review {cost_review:.1f} -> {'answer' if answer_alone < cost_review else 'review'}")
```

```text
exercise 4: break-even chance 0.20; expected cost if we phone 1.4, if we do not 2.4 -> phone
exercise 5: send to a person when the chance of being wrong exceeds 0.10, so answer alone when confidence is at least 0.90
  confidence 0.93: expected cost of answering alone 1.4, of a review 2.0 -> answer
  confidence 0.85: expected cost of answering alone 3.0, of a review 2.0 -> review
```

```python
"""Answers to exercises 6, 7 and 9. Exercise 9 (independent): the cost analysis of section 2 with a missed patient costing 10 instead of 5."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes, load_digits
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)

# Exercises 6 and 7 share the digits model.
COST_WRONG, COST_REVIEW, REVIEWER_ERROR = 10.0, 1.0, 0.01
digits = load_digits()
X_train, X_rest, y_train, y_rest = train_test_split(digits.data, digits.target, train_size=300, random_state=0, stratify=digits.target)
X_val, X_test, y_val, y_test = train_test_split(X_rest, y_rest, train_size=400, random_state=1, stratify=y_rest)
model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(X_train, y_train)
chance = model.predict_proba(X_val)
confidence, right = chance.max(axis=1), model.classes_[chance.argmax(axis=1)] == y_val


def cost_per_image(threshold):
    answered = confidence >= threshold
    return (np.sum(~right[answered]) * COST_WRONG + np.sum(~answered) * (COST_REVIEW + REVIEWER_ERROR * COST_WRONG)) / len(right)   # the review cost is charged


best = min(np.linspace(0.30, 1.01, 72), key=cost_per_image)
print(f"exercise 6, fixed: best threshold {best:.2f}, cost per image {cost_per_image(best):.3f}, share sent to a person {np.mean(confidence < best):.1%}")

chance_test = model.predict_proba(X_test)
conf_test, right_test = chance_test.max(axis=1), model.classes_[chance_test.argmax(axis=1)] == y_test
order = np.argsort(-conf_test)
print("exercise 7, fixed (confidence = the largest class probability):")
for coverage in (1.0, 0.8, 0.6):
    kept = order[: int(round(coverage * len(y_test)))]
    print(f"  coverage {coverage:.0%}: accuracy on the answers kept {right_test[kept].mean():.3f}")

# Exercise 9: diabetes, 'high' = progression of 200 or more, a wasted call costs 1 and a missed patient costs 10.
data = load_diabetes(scaled=False)
X, y = data.data, (data.target >= 200).astype(int)
MISS = 10.0
t = 1 / (1 + MISS)
rows = {"never phone": [], "always phone": [], "threshold 0.5": [], f"threshold {t:.3f} (from the costs)": []}
for seed in range(30):
    Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, random_state=seed, stratify=y)
    p = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(Xa, ya).predict_proba(Xb)[:, 1]
    for name, act in zip(rows, (np.zeros(len(yb), bool), np.ones(len(yb), bool), p >= 0.5, p >= t)):
        rows[name].append((np.sum((yb == 1) & ~act) * MISS + np.sum((yb == 0) & act) * 1.0) / len(yb))
print(f"\nexercise 9: a missed patient costs {MISS:.0f}, a wasted call 1; break-even chance {t:.3f}")
for name, values in rows.items():
    print(f"  {name:36s} cost per patient {np.mean(values):.3f} +/- {np.std(values):.3f}")
```

```text
numpy 2.6.0  scikit-learn 1.10.0
exercise 6, fixed: best threshold 0.74, cost per image 0.263, share sent to a person 12.5%
exercise 7, fixed (confidence = the largest class probability):
  coverage 100%: accuracy on the answers kept 0.928
  coverage 80%: accuracy on the answers kept 0.989
  coverage 60%: accuracy on the answers kept 1.000

exercise 9: a missed patient costs 10, a wasted call 1; break-even chance 0.091
  never phone                          cost per patient 2.883 +/- 0.000
  always phone                         cost per patient 0.712 +/- 0.000
  threshold 0.5                        cost per patient 1.238 +/- 0.235
  threshold 0.091 (from the costs)     cost per patient 0.495 +/- 0.094
```

The break-even chance is 0.091. The costs per patient are 2.883 for never phoning, 0.712 for always phoning, 1.238 for a cut at 0.5 and 0.495 for the cut at 0.091. A costlier miss makes the default cut much worse (1.238, two and a half times the cost of the cut from the matrix) and pushes the best policy toward phoning more patients: always phoning (0.712) is now cheaper than the 0.5 cut. The lesson is the same as section 2, with a bigger gap.

</details>

### Interview questions

**Beginner**

> [!interview]
> Why is accuracy not enough to choose a model for a decision?

<details><summary>What a strong answer covers</summary>

- It counts every mistake as one error, while the decision may price a miss and a false alarm differently.
- Example: the diabetes cut at 0.5 had the higher accuracy (0.813) and the higher cost (0.654 against 0.434).

</details>

> [!interview]
> What is a cost matrix, and how do you get a threshold from it?

<details><summary>What a strong answer covers</summary>

- The cost of each (truth, decision) pair, with correct decisions at 0. The break-even chance is $c_{FA}/(c_{FA}+c_{miss})$.
- The costs are assumptions that someone has to own; state them.

</details>

> [!interview]
> What does it mean for a model to abstain?

<details><summary>What a strong answer covers</summary>

- It declines to answer when it is unsure and hands the case to a person. Report coverage and accuracy on the answered cases together, and what the review costs.

</details>

**Intermediate**

> [!interview]
> A classifier is 93% accurate. How do you decide how many cases should go to a person?

<details><summary>What a strong answer covers</summary>

- Price a wrong answer, a review and the reviewer's own error; get the break-even confidence $1 - (c_{review} + e\,c_{wrong})/c_{wrong}$.
- Check that the confidence ranks the mistakes (coverage against accuracy on held-out rows), choose the threshold on validation rows, and score on test rows.
- Say how sensitive the answer is to the review price (section 5).

</details>

> [!interview]
> Model A has a higher ROC AUC than model B. Does B lose on cost?

<details><summary>What a strong answer covers</summary>

- Not necessarily. On the diabetes rows the higher-AUC model cost less on 40 of 60 splits and more on 20, and the two made the same decision for 89.1% of the patients. AUC ranks every pair; cost looks at the patients near the cut.
- Compare on the decision itself, split by split, with the costs.

</details>

> [!interview]
> Your model's offline cost looked good. Name two reasons the business number might not follow.

<details><summary>What a strong answer covers</summary>

- The share of positives moved (section 6: a fixed threshold at a 5% share cost more than doing nothing), or the rows that arrive differ from the stored rows.
- Also: late labels, people changing their behaviour because of the model, and costs that were assumed rather than measured. Say which you have measured and which are only to check.

</details>

**Advanced**

<details><summary><strong>Drill 1. (Advanced) At the original share of positives the break-even threshold on a model's chances is 1/6. The share of positives then falls (section 6 used 15% and 5%, from 28.7%). Does the threshold go up or down, and why?</strong></summary>

It goes up (in section 6 the threshold moved from 0.167 to 0.314 at a share of 15% and to 0.605 at 5%). A chance learned when positives were common overstates how likely a positive is now, so the same chance is weaker evidence, and a case needs a higher chance before it is worth acting on. This assumes the model's chances were right at the original share and only the share moved; if the relationship between the features and the label also changed, the threshold alone does not repair it.

</details>

<details><summary><strong>Drill 2. (Advanced) A random forest and a logistic regression both reach 0.99 accuracy on the 80% of images they are surest of, yet at the formula threshold of 0.89 the forest costs three times as much. Explain, and say what you would do.</strong></summary>

Ranking only needs the order of the confidences, and both rank the mistakes well. The formula needs the size: the forest's confidences sit lower (mean 0.634 against 0.911), so at 0.89 it sends 90.3% of the images to a person. Choose the threshold on validation rows for each model (the forest's cost then falls from 0.994 to 0.321), or calibrate its confidence and then use the formula. Which of the two is better depends on how many validation rows you have; the next lesson measures calibration directly.

</details>

## Cheat Sheet

> [!cheatsheet] Offline metrics, business value and abstention
> ### The moves
> - Cost matrix: write $c_{false\ alarm}$ and $c_{miss}$ first; the break-even chance is $c_{FA}/(c_{FA}+c_{miss})$.
> - Expected cost of phoning is $(1-p)\,c_{FA}$, of leaving alone $p\,c_{miss}$; act on the smaller.
> - Abstain: answer alone when confidence is at least $1 - (c_{review} + e\,c_{wrong})/c_{wrong}$.
> - Confidence: `chance.max(axis=1)`; sort by it, keep the top share, score what is kept.
> - Choose a threshold on validation rows; score it on test rows.
>
> ### Decide
> - Both mistakes cost the same: cut at 0.5. A miss costs more: cut lower.
> - A review is cheap: ask for high confidence before answering alone. A review is dear: answer alone more often.
> - The share of positives moved: move the threshold, do not keep it.
> - The confidence is not on a probability scale (a forest, a boosted model): choose the threshold on validation rows or calibrate first.
>
> ### Numbers worth remembering
> - Diabetes, miss 5 and false alarm 1 (invented units): cut at 0.5 costs 0.654 (accuracy 0.813); cut at 1/6 costs 0.434 (accuracy 0.708).
> - Digits, 1,097 test images: accuracy 0.928 answering all, 0.989 on the 80% most confident (10 wrong), 1.000 on the 60%.
> - Review cost 1, wrong answer 10, reviewer 1% wrong: answer alone at confidence 0.89 or more; cost per image 0.335 against 0.720 for never sending.
> - Higher ROC AUC cost less on 40 of 60 splits, more on 20.
> - At a 5% share of positives the fixed threshold (0.373) cost more than never phoning (0.251).
>
> ### Traps
> - Accuracy picks the wrong threshold when the costs differ.
> - A threshold scored on the rows that chose it.
> - Accuracy on answered cases reported without coverage.
> - Confidence taken from the wrong column (chance of class 1, not of the answer).
> - A review price left out, or a reviewer assumed perfect.
>
> ### Before you ship
> - [ ] The cost matrix and its assumptions are written down next to every cost number.
> - [ ] The threshold was chosen on validation rows and scored on test rows.
> - [ ] Coverage, accuracy on answered cases and the share sent to a person are reported together.
> - [ ] The confidence was checked: does it rank the mistakes, and is it on a probability scale?
> - [ ] A plan exists to watch the share of positives and re-derive the threshold when it moves.

## Further Reading and Sources

- [scikit-learn: Tuning the decision threshold for class prediction](https://scikit-learn.org/stable/modules/classification_threshold.html): the point that when a missed case costs far more than a false alarm you should classify as positive at a probability well below 0.5, and `TunedThresholdClassifierCV` for choosing it (sections 1, 2 and 5).
- [scikit-learn: Probability calibration](https://scikit-learn.org/stable/modules/calibration.html): the statement that for a well calibrated classifier the `predict_proba` output "can be directly interpreted as a confidence level", which the break-even formulas rely on (sections 3 and 8).
- [El-Yaniv and Wiener, "On the Foundations of Noise-free Selective Classification" (JMLR, 2010)](https://jmlr.org/papers/v11/el-yaniv10a.html): selective classification, a classifier with a reject option, and the trade-off between risk and coverage (sections 3 and 4).
- [Geifman and El-Yaniv, "Selective Classification for Deep Neural Networks" (2017)](https://arxiv.org/abs/1705.08500): the same idea for deep networks: reject cases to reach a chosen risk (sections 3 and 4).
- [Elkan, "The Foundations of Cost-Sensitive Learning" (IJCAI, 2001)](https://cseweb.ucsd.edu/~elkan/rescale.pdf): the optimal decision threshold derived from a cost matrix generally differs from 0.5 (sections 1 and 2).

## Next

Continue to **[Probability Calibration and Error Analysis](../06-probability-calibration-and-error-analysis/README.md)**, which measures whether a model's chances can be read as chances, the assumption behind every threshold in this lesson, and how to look at the mistakes the model makes. The lesson on [choosing a model family](../01-regression-or-classification-and-choosing-a-model-family/README.md) and the [metrics lesson](../05-evaluation-metrics-regression-and-classification/README.md) are the background for the choices here.

[← Previous Module](../05-evaluation-metrics-regression-and-classification/README.md) | [Track Overview](../README.md) | [Next Module →](../06-probability-calibration-and-error-analysis/README.md)
