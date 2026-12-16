# Module 06: Probability Calibration (Platt, Isotonic) and Error Analysis

> **Prerequisites:** [Module 05: Evaluation Metrics](../05-evaluation-metrics-regression-and-classification/README.md) and [Module 03: Cross-Validation](../03-cross-validation-k-fold-stratified-and-time-based/README.md).  
> **Estimated Time:** 100-120 minutes with the lab and the programs  
> **Target Audience:** ML engineers and data scientists whose model's probabilities feed a decision (a price, a threshold, a ranking mixed with costs), and anyone who must explain where a model fails

> [!TIP]
> **The Golden Rule of Calibration and Error Analysis:** A score is not a probability until you have checked it. A model is **calibrated** when, among the cases it gives 0.8, about 80% really are positive. Check that with a **reliability table** on held-out data, fix it with **Platt scaling** (a sigmoid, for small calibration sets) or **isotonic regression** (a monotone staircase, for roughly a thousand examples or more), and fit the calibrator on data the model did not train on. Then read the model's **mistakes**, not just its score: group them by type, by slice of the data and by confidence, because an average can hide a segment where the model is no better than a coin.

---

## Why This Matters

Many systems use a model's output as a number, not only as an order: an expected loss is probability times amount, a bid is probability times value, a threshold is chosen from costs (Module 05), and an alert says "87% likely". All of those break if 0.87 does not mean 87%. Ranking metrics such as ROC AUC cannot tell you this, because a model can rank perfectly and still be badly over-confident.

The second half of the module is about what to do after the metric: **error analysis**. An overall accuracy of 75% can be 79% on two segments and a coin flip on the third. Finding that is the most direct route to the next improvement, and missing it is how a model that "passed evaluation" harms one group of users.

## Build It Up: Is 0.83 Really 83%?

### By Hand: Ten Patients

Real data: the diabetes data set that ships with scikit-learn, 442 patients with ten baseline measurements each and a measure of how their disease had progressed a year later (the data of Efron, Hastie, Johnstone and Tibshirani, "Least Angle Regression", 2004). The question here is "is the progression at least 140?", which is true for 50.5% of the patients. A naive Bayes model was trained on 150 patients and gives every other patient a probability. These are its answers for the first ten of 146 patients it had never seen, next to what happened:

| Patient | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Score | 0.013 | 0.063 | 0.023 | 0.002 | 0.004 | 0.918 | 0.017 | 0.083 | 0.825 | 0.888 |
| Happened | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 0 | 1 |

**Pause here.** On paper: (1) the **Brier score** of these ten, the mean of (score - what happened) squared, and which patients contribute most of it; (2) patient 8 was given 0.083 and did have a progression of at least 140. Was the model wrong about that patient?

<details><summary>Check your answer</summary>

(1) The ten squares add up to 1.5458, so the Brier score is **0.1546**. Two patients, the 0.083 who was positive (0.8409) and the 0.825 who was not (0.6806), make up **98.4%** of the sum: the other eight are nearly free. (2) One patient cannot say. A probability of 0.083 claims that about one in twelve patients scored like this is positive; seeing one such patient be positive is what a correct model does one time in twelve. A probability is a claim about a **group**, and the only way to check it is to gather many patients with similar scores and count.

</details>

### The Slow Way: A Table Over All 146 Patients

The direct way is to do exactly that: sort all 146 test patients into ten bins by score and count the share that were positive in each (the **reliability table** of section 1). It needs nothing but a loop. What it costs is data: bins in the middle hold two patients each, so a share of 1.000 or 0.000 there means nothing, and the number you finally report, the expected calibration error, changes when you cut the bins differently.

### One Change at a Time: Fit a Sigmoid on Other Patients

The one change is a second small model, fitted on **146 different patients** that the first model never trained on: Platt scaling, a sigmoid with two parameters that maps the raw score to a probability. The program uses the standard library only, so you can run it here. It prints all three steps.

```python
"""Calibration by hand, then by loop, then by one change. Real data: the diabetes data set that ships with scikit-learn (442 patients), with the question
'is the disease progression a year later at least 140?' (half say yes). A naive Bayes model was trained on 150 patients; below are its probabilities
for 146 patients it did not train on (to calibrate on) and 146 more (to test on), rounded to 3 decimals, with what really happened (1 or 0)."""
import math

CAL_SCORE = [
    0.057, 0.871, 0.825, 0.470, 0.173, 0.183, 0.007, 0.999, 0.714, 0.001, 0.807, 0.868, 0.089, 0.182, 0.839, 0.979, 0.491, 0.937, 0.989, 0.507, 0.699,
    0.003, 0.230, 0.004, 1.000, 0.850, 0.988, 0.000, 0.319, 0.034, 0.986, 0.003, 0.036, 0.055, 0.005, 0.660, 0.425, 0.619, 0.664, 0.818, 0.029, 0.882,
    0.512, 0.067, 0.993, 1.000, 0.992, 0.067, 0.602, 0.003, 0.286, 0.001, 0.993, 0.887, 1.000, 0.001, 0.982, 0.001, 0.001, 0.651, 0.991, 0.998, 0.502,
    0.144, 0.978, 0.161, 0.215, 0.995, 0.411, 0.998, 0.059, 0.111, 0.003, 0.000, 0.971, 0.995, 0.211, 0.983, 0.155, 0.009, 0.003, 0.924, 0.980, 0.589,
    0.985, 0.097, 0.392, 0.002, 0.941, 0.332, 0.078, 0.951, 0.808, 0.990, 0.984, 0.974, 0.010, 0.025, 0.879, 1.000, 0.011, 0.985, 0.998, 0.898, 0.207,
    0.750, 0.498, 0.169, 0.961, 0.073, 0.520, 0.307, 0.294, 1.000, 0.057, 0.997, 0.993, 0.162, 0.088, 0.991, 0.143, 0.930, 0.888, 0.011, 0.034, 0.004,
    0.006, 0.939, 0.989, 0.242, 0.045, 0.016, 0.010, 0.003, 0.220, 0.873, 0.592, 0.831, 0.002, 0.292, 0.166, 0.982, 0.000, 0.170, 0.000, 0.965,
]
CAL_LABEL = "10110011001001100110001011001110111101011101011010001110100101011010110101111101010010001111111100110110000000001101100101101001000000010100011001"
TEST_SCORE = [
    0.013, 0.063, 0.023, 0.002, 0.004, 0.918, 0.017, 0.083, 0.825, 0.888, 0.263, 0.119, 0.977, 0.006, 0.999, 0.999, 0.017, 0.942, 0.993, 0.970, 0.994,
    0.137, 0.296, 0.427, 0.010, 0.094, 0.002, 0.775, 0.998, 0.052, 0.001, 0.073, 0.002, 0.144, 0.031, 0.997, 0.995, 0.998, 0.001, 1.000, 0.003, 0.779,
    0.948, 1.000, 0.001, 1.000, 0.936, 0.020, 0.042, 0.609, 0.135, 0.989, 0.997, 0.999, 1.000, 0.498, 0.736, 0.042, 0.997, 0.968, 0.003, 1.000, 0.999,
    0.021, 0.000, 0.001, 0.018, 0.965, 0.997, 0.876, 0.008, 0.948, 0.254, 0.972, 0.996, 1.000, 0.911, 0.001, 0.001, 0.989, 0.957, 0.979, 1.000, 0.732,
    0.216, 1.000, 0.001, 0.953, 0.860, 1.000, 0.212, 0.711, 0.754, 0.626, 0.000, 0.990, 0.109, 0.191, 0.082, 0.837, 0.138, 0.904, 0.227, 0.078, 0.839,
    0.865, 0.932, 0.048, 0.005, 0.839, 0.547, 0.983, 0.184, 0.081, 0.243, 0.035, 0.995, 0.005, 0.043, 0.995, 0.001, 1.000, 0.060, 0.758, 0.999, 0.979,
    0.777, 0.044, 0.002, 0.983, 0.940, 0.826, 0.812, 0.006, 0.974, 0.894, 0.000, 0.860, 0.000, 0.931, 0.248, 0.892, 0.592, 0.829, 0.009, 0.998,
]
TEST_LABEL = "00000101010011110111101010011000001111011001011000011111110101110000110111111001101001001101100111111110100000100000100101011110010000100000001101"
cal = [(s, int(c)) for s, c in zip(CAL_SCORE, CAL_LABEL)]
test = [(s, int(c)) for s, c in zip(TEST_SCORE, TEST_LABEL)]

print("== by hand: the first ten test patients ==")
print(f"{'score':>7} {'happened':>9} {'(score - happened) squared':>27}")
total = 0.0
for score, label in test[:10]:
    total += (score - label) ** 2
    print(f"{score:>7.3f} {label:>9} {(score - label) ** 2:>27.4f}")
print(f"mean of the ten squares (their Brier score): {total / 10:.4f}")
squares = sorted(((score - label) ** 2 for score, label in test[:10]), reverse=True)
print(f"the two largest squares, {squares[0]:.4f} and {squares[1]:.4f}, are {(squares[0] + squares[1]) / total:.1%} of the sum {total:.4f}")
sure = [(score, label) for score, label in test[:10] if score >= 0.9 or score <= 0.1]
print(f"{len(sure)} of the ten are 'sure' (score at least 0.9 or at most 0.1); the model was right about {sum((score >= 0.5) == (label == 1) for score, label in sure)} of them")


def reliability(rows, bins=10):
    table = [[0, 0.0, 0] for _ in range(bins)]
    for score, label in rows:
        cell = table[min(bins - 1, int(score * bins))]
        cell[0] += 1
        cell[1] += score
        cell[2] += label
    return table


def ece(rows, bins=10):
    return sum(c / len(rows) * abs(s / c - y / c) for c, s, y in reliability(rows, bins) if c)


def brier(rows):
    return sum((s - y) ** 2 for s, y in rows) / len(rows)


print()
print("== the slow way: a reliability table over all 146 test patients ==")
print(f"{'bin':>9} {'n':>4} {'mean score':>11} {'share positive':>15} {'gap':>7} {'+/-':>6}")
for index, (count, predicted, positive) in enumerate(reliability(test)):
    if count:
        share = positive / count
        print(f"{index / 10:>4.1f}-{(index + 1) / 10:<4.1f} {count:>4} {predicted / count:>11.3f} {share:>15.3f} {predicted / count - share:>+7.3f} {math.sqrt(max(share * (1 - share), 0.01) / count):>6.3f}")
print("(+/- is one standard error of the share positive in that bin: sqrt(share x (1 - share) / n), with at least 0.01 under the root)")
print(f"ECE with 5, 10 and 20 equal-width bins: {ece(test, 5):.4f}, {ece(test, 10):.4f}, {ece(test, 20):.4f}")


def sigmoid(x):
    return 1.0 / (1.0 + math.exp(-x))


def fit_platt(rows):
    """Newton's method on a and b in sigmoid(a x score + b); a tiny ridge keeps the step finite when the scores are nearly separable."""
    a = b = 0.0
    for _ in range(50):
        ga = gb = haa = hab = hbb = 0.0
        for score, label in rows:
            p = sigmoid(a * score + b)
            w = p * (1.0 - p)
            ga += (p - label) * score
            gb += p - label
            haa += w * score * score
            hab += w * score
            hbb += w
        haa += 1e-9
        hbb += 1e-9
        det = haa * hbb - hab * hab
        a, b = a - (hbb * ga - hab * gb) / det, b - (haa * gb - hab * ga) / det
    return a, b


print()
print("== one change: fit a sigmoid on the 146 calibration patients, apply it to the 146 test patients ==")
a, b = fit_platt(cal)
platt = [(sigmoid(a * s + b), y) for s, y in test]
print(f"Platt scaling: a = {a:.3f}, b = {b:.3f}")
print(f"{'':>10} {'Brier':>7} {'ECE 5':>7} {'ECE 10':>7} {'ECE 20':>7} {'highest score':>14}")
for name, rows in (("raw", test), ("calibrated", platt)):
    print(f"{name:>10} {brier(rows):>7.4f} {ece(rows, 5):>7.4f} {ece(rows, 10):>7.4f} {ece(rows, 20):>7.4f} {max(s for s, _ in rows):>14.3f}")
pairs = sorted(zip([s for s, _ in test], [s for s, _ in platt]))
print(f"the order of the patients by score is kept: {all(x[1] <= y[1] for x, y in zip(pairs, pairs[1:]))}")
print(f"errors at a threshold of 0.5: raw {sum((s >= 0.5) != (y == 1) for s, y in test)}, calibrated {sum((s >= 0.5) != (y == 1) for s, y in platt)} of 146")
```

**Observed output (Python 3.13.14):**

```text
== by hand: the first ten test patients ==
  score  happened  (score - happened) squared
  0.013         0                      0.0002
  0.063         0                      0.0040
  0.023         0                      0.0005
  0.002         0                      0.0000
  0.004         0                      0.0000
  0.918         1                      0.0067
  0.017         0                      0.0003
  0.083         1                      0.8409
  0.825         0                      0.6806
  0.888         1                      0.0125
mean of the ten squares (their Brier score): 0.1546
the two largest squares, 0.8409 and 0.6806, are 98.4% of the sum 1.5458
8 of the ten are 'sure' (score at least 0.9 or at most 0.1); the model was right about 7 of them

== the slow way: a reliability table over all 146 test patients ==
      bin    n  mean score  share positive     gap    +/-
 0.0-0.1    49       0.024           0.163  -0.140  0.053
 0.1-0.2     8       0.145           0.375  -0.230  0.171
 0.2-0.3     8       0.245           0.375  -0.130  0.171
 0.4-0.5     2       0.463           0.500  -0.037  0.354
 0.5-0.6     2       0.570           1.000  -0.430  0.071
 0.6-0.7     2       0.617           0.000  +0.617  0.071
 0.7-0.8     8       0.753           0.750  +0.003  0.153
 0.8-0.9    14       0.853           0.429  +0.424  0.132
 0.9-1.0    53       0.979           0.830  +0.149  0.052
(+/- is one standard error of the share positive in that bin: sqrt(share x (1 - share) / n), with at least 0.01 under the root)
ECE with 5, 10 and 20 equal-width bins: 0.1763, 0.1763, 0.1863

== one change: fit a sigmoid on the 146 calibration patients, apply it to the 146 test patients ==
Platt scaling: a = 2.385, b = -1.129
             Brier   ECE 5  ECE 10  ECE 20  highest score
       raw  0.1992  0.1763  0.1763  0.1863          1.000
calibrated  0.1776  0.0291  0.0503  0.1016          0.778
the order of the patients by score is kept: True
errors at a threshold of 0.5: raw 36, calibrated 35 of 146
```

![Left: the mapping from raw naive Bayes score to calibrated probability for Platt scaling and isotonic regression, with the 146 calibration patients in 10 bins. Right: reliability of the 146 test patients in 5 bins; the expected calibration error is 0.176 for the raw scores, 0.029 after Platt scaling and 0.061 after isotonic regression.](images/two-calibrators.svg)

*What the two calibrators do to naive Bayes (figure script `m01_06_calibration.py`).*

What to read in the output:

- **Ten patients cannot check a probability.** Their Brier score is 0.1546, and 98.4% of it comes from two patients.
- **The raw scores are over-confident at both ends.** In the 0.9 to 1.0 bin the mean score is 0.979 but the share positive is 0.830; in the 0.0 to 0.1 bin the mean is 0.024 and the share positive 0.163. Three middle bins hold 2 patients each, and their shares positive (0.500, 1.000, 0.000) swing from one extreme to the other: two patients decide each of them.
- **The fitted sigmoid is a = 2.385, b = -1.129,** so the highest raw score, 1.000, becomes **0.778**. The Brier score falls from 0.1992 to 0.1776, the ECE from 0.1763 to 0.0503 with 10 bins, and the order of the patients is kept.
- **The ECE depends on the bins, not only on the model.** The calibrated predictions measure 0.0291, 0.0503 and 0.1016 with 5, 10 and 20 bins, and the raw ones 0.1763, 0.1763 and 0.1863. Workflow 5 shows how much of that is noise.
- **Calibration does not turn the model into a better classifier:** at a threshold of 0.5 it makes 36 errors raw and 35 calibrated, out of 146.

### Try It: Repair a Real Model

Four models were trained on the same 150 patients; the lab holds their probabilities for the 146 calibration patients and the 146 test patients. Choose the model, the repair (none, Platt scaling or isotonic regression), how many of the 146 calibration patients the repair may use, how the bins are cut and how many there are, and a decision threshold. The hollow dots are the raw scores and the filled dots the repaired ones. The **noise floor** is the ECE a model with exactly right probabilities would measure on 146 patients, found by drawing the labels again from the probabilities 200 times.

<!-- play: calibration-lab -->

Things to try:

- **Naive Bayes, no repair, 10 equal-width bins:** ECE 0.176 against a noise floor of 0.048. Switch to Platt with all 146 patients: ECE 0.050 against a floor of 0.064, which is inside the noise. Isotonic gives 0.061.
- **Naive Bayes, Platt, fewer patients to calibrate on:** the ECE is 0.176, 0.131, 0.088 and 0.050 for 30, 60, 100 and 146 patients. With 30 the fitted slope is a = 0.90 against 2.385 with all 146, and the repair does almost nothing.
- **Isotonic on 30 patients** is a staircase of 9 steps with probabilities of exactly 0 and 1; its log loss is 0.727 against 0.605 for Platt. At a threshold of 0.5 it calls 123 of the 146 patients, so the accuracy is 63.0% against 75.3% for the raw scores.
- **The random forest needs no repair:** its raw ECE is 0.043 (floor 0.085) and Platt makes it 0.059, isotonic 0.053: changes inside the noise. Its isotonic log loss, 0.750, is much worse than its raw 0.499.
- **The same predictions, different bins** (naive Bayes, Platt, all 146): 3, 5, 10 and 20 equal-width bins give ECE 0.041, 0.029, 0.050 and 0.102, and 10 equal-count bins give 0.112. Read each next to its own noise floor.
- **The threshold is a separate decision.** The ECE does not move when you drag it. For naive Bayes with Platt, 0.2 calls all 146 patients (recall 100.0%, accuracy 50.0%), 0.5 gives accuracy 76.0%, precision 73.8% and recall 80.8%, and 0.7 gives precision 78.1% and recall 68.5%.

---

---

## 1. Architectural Mental Model: Scores, Probabilities and Mistakes

### What Calibrated Means

scikit-learn's definition: "a well calibrated (binary) classifier should classify the samples such that among the samples to which it gave a predict_proba value close to, say, 0.8, approximately 80% actually belong to the positive class." Formally, for a predicted probability $\hat{p}$,

$$P(Y = 1 \mid \hat{p} = q) = q \quad \text{for every } q.$$

A **reliability diagram** (or calibration curve) bins the predictions and plots the average prediction in each bin against the share of positives in it: "Calibration curves, also referred to as reliability diagrams (Wilks 1995), compare how well the probabilistic predictions of a binary classifier are calibrated." A calibrated model lies on the diagonal. The **expected calibration error** summarises the gaps, weighting each bin by its size $n_b$:

$$\mathrm{ECE} = \sum_{b} \frac{n_b}{n}\,\bigl|\,\overline{\hat{p}}_b - \overline{y}_b\,\bigr|$$

Two proper scoring rules measure probabilistic predictions as a whole: the **Brier score** $\frac{1}{n}\sum(\hat{p}_i - y_i)^2$ and the **log loss** $-\frac{1}{n}\sum[y_i\log\hat{p}_i + (1-y_i)\log(1-\hat{p}_i)]$. They mix calibration with discrimination; scikit-learn warns that "a lower Brier loss, for instance, does not necessarily mean a better calibrated model, it could also mean a worse calibrated model with much more discriminatory power". Report them together with the ECE.

### Calibration as a Second, Small Model

**Step 1: Fitting a Calibrator on Held-Out Data**

```mermaid
flowchart TD
    A["Training data"] --> M["Model:<br/>produces scores"]
    C["Calibration data<br/>(unseen by model)"] --> S["Scores on<br/>calibration data"]
    M --> S
    S --> F["Fit calibrator:<br/>score to probability"]
    F --> P["Platt:<br/>sigmoid(a x score + b)"]
    F --> I["Isotonic:<br/>rising staircase"]
```

**Step 2: Evaluating Calibration on Test Data**

```mermaid
flowchart TD
    P["Platt calibrator"] --> E["Test evaluation:<br/>Reliability table, ECE,<br/>Brier, log loss"]
    I["Isotonic calibrator"] --> E
    T["Test data"] --> E
```

| Method | Shape it can fix | Parameters | Needs | scikit-learn's guidance |
| :--- | :--- | :--- | :--- | :--- |
| **Platt scaling** (`method="sigmoid"`) | An S-shaped distortion, symmetric around the middle | 2 | Little data | "Most effective for small sample sizes or when the un-calibrated model is under-confident and has similar calibration errors for both high and low outputs" |
| **Isotonic regression** (`method="isotonic"`) | Any monotone distortion | One step per block | More data | "More prone to overfitting, especially on small datasets"; it "will perform as well as or better than 'sigmoid' when there is enough data (greater than ~ 1000 samples)" |
| **Temperature scaling** | A uniformly over- or under-confident multi-class model | 1 | Little data | Introduced for neural networks (section 3) |

Calibration preserves the order of the scores (both methods are monotone), so ranking metrics barely move; what changes is what the numbers mean.

### Error Analysis as a Loop

**Step 1: Organizing and Inspecting Held-Out Mistakes**

```mermaid
flowchart LR
    E["All held-out<br/>mistakes"] --> T["Group by type:<br/>true vs predicted class"]
    E --> S["Slice by data:<br/>segment, source, time,<br/>length, ink, device"]
    E --> C["Sort by confidence:<br/>surest mistakes first"]
    C --> L["Inspect:<br/>wrong labels or<br/>real blind spot?"]
```

**Step 2: Acting and Verifying on Slices**

```mermaid
flowchart TD
    I["Grouped, sliced, and<br/>inspected mistakes"] --> D["Decide: more data,<br/>new feature, relabel, or rule"]
    D --> R["Retrain and compare<br/>on the same slices"]
```

---

## 2. Systematic Reference and Comparison Grids

### How Common Models Behave Before Calibration

| Model | Typical distortion | Why |
| :--- | :--- | :--- |
| Logistic regression | Usually close to calibrated | It is fitted by minimising log loss |
| Gaussian naive Bayes | Extremely over-confident (probabilities near 0 and 1) | It multiplies evidence from features it wrongly treats as independent |
| Random forest | Pulled towards the middle near 0 and 1 | Averaging many trees rarely makes all of them agree |
| Linear SVM | No probabilities at all, only decision values | It optimises a margin, not a likelihood |
| Modern deep networks | Often over-confident | Section 3 |

Workflow 1 measures the first four on real data.

### Doing It Without Leakage

| Do | Do not |
| :--- | :--- |
| Fit the calibrator on predictions for data the model did not train on: a separate set, or out-of-fold predictions (`CalibratedClassifierCV` with `cv=5`) | Fit it on the training predictions, which are over-confident by construction |
| Evaluate calibration on a test set used for nothing else | Report the ECE of the data the calibrator was fitted on |
| Re-check calibration after the input distribution changes | Assume a calibrated model stays calibrated when the base rate moves |
| Calibrate per segment only with enough data per segment | Fit isotonic regression on fifty examples |

### Error Analysis Checklist

| Look at | Question | Typical action |
| :--- | :--- | :--- |
| The confusion pairs | Which classes does it mix, and are a few pairs most of the mistakes? | Targeted data or features for those pairs |
| Recall per class | Is one class neglected? | Class weights, more examples, a threshold per class |
| Slices of the data | Is one segment much worse than the average? | A segment feature, more data from it, a separate model, or a rule |
| The most confident mistakes | Wrong labels, or a real blind spot? | Relabel; or collect cases like these |
| Mistakes over time | Did a change in the world start them? | Retrain; monitor that slice |

---

## 3. Real Case Studies: Over-Confident Networks, and Failures Hidden by an Average

Two documented results, one for each half of the module.

| Source | What it reports |
| :--- | :--- |
| Chuan Guo, Geoff Pleiss, Yu Sun and Kilian Q. Weinberger, "On Calibration of Modern Neural Networks" (ICML 2017; arXiv 1706.04599) | "We discover that modern neural networks, unlike those from a decade ago, are poorly calibrated." The authors find that "depth, width, weight decay, and Batch Normalization are important factors influencing calibration", and that "temperature scaling -- a single-parameter variant of Platt Scaling -- is surprisingly effective at calibrating predictions." |
| Luke Oakden-Rayner, Jared Dunnmon, Gustavo Carneiro and Christopher Ré, "Hidden Stratification Causes Clinically Meaningful Failures in Machine Learning for Medical Imaging" (ML4H at NeurIPS 2019; arXiv 1909.12475) | Models can perform poorly on "important subsets of a population that are not identified during training or testing", for example a cancer detector that "consistently misses a rare but aggressive cancer subtype" despite high overall performance; on medical imaging data sets they found "relative performance differences of over 20% on clinically important subsets". |

**Case 1: Hidden Stratification Behind High Overall Scores**

```mermaid
flowchart TD
    A["A high overall score"] --> B["Reported as the<br/>model's quality"]
    A --> C["Average over subsets"]
    C --> D["One subset much worse:<br/>rare but important case"]
    D --> E["Found only by<br/>slicing the errors"]
```

**Case 2: Over-Confident Probabilities Fixed by Calibration**

```mermaid
flowchart TD
    F["A probability of 0.95"] --> G["Read as 95% sure"]
    G --> H["Over-confident network:<br/>right less often than that"]
    H --> I["Fixed cheaply by calibration<br/>on held-out data"]
```

### What to Take From Them

1. **Better models are not automatically better calibrated.** Guo and colleagues found the more accurate modern networks *less* calibrated than older ones; check every model.
2. **The fix can be tiny.** One parameter (a temperature) or two (Platt) fitted on held-out data often repairs calibration without touching accuracy.
3. **An average is a summary, not a guarantee.** The hidden-stratification paper shows a 20% relative gap on clinically important subsets behind a high overall score; the program in section 4 shows a coin-flip segment behind 65% accuracy.
4. **Slice by what matters, including what nobody labelled.** The subsets that fail are often defined by a property that is not a column in the data set (a subtype, a device, a writing style).

---

## 4. Calibration and Error Analysis Written Out, in Four Languages (`carousel`)

The program generates an **over-confident scorer** (its scores are stretched away from 0.5) whose scores carry no information at all for **one of three customer segments**. It prints the reliability table of the raw scores, fits **Platt scaling** (Newton's method on two parameters) and **isotonic regression** (pool-adjacent-violators) on a separate calibration set of 600, compares Brier, log loss and ECE on 600 test examples, and then slices the errors by segment. A fixed generator makes the four languages draw the same data. Workflow 1 checks the Platt fit against scikit-learn.

````carousel
```python
"""Calibration and error analysis written out in full. A scorer is over-confident (its scores are stretched away from 0.5) and, for one of three
customer segments, tells nothing at all. The scores are calibrated by two methods fitted on a separate set, Platt scaling (a sigmoid with two parameters) and isotonic
regression (a monotone step function), then judged by three numbers, and finally the errors are sliced by segment. Everything is deterministic."""
import math

N = 600


class Lcg:
    """A small, fixed random number generator, so that all four languages draw the same data."""

    def __init__(self, seed):
        self.state = seed

    def uniform(self):
        self.state = (self.state * 1664525 + 1013904223) % 4294967296
        return self.state / 4294967296.0


def make_set(rng, count):
    """Rows of (score, label, segment). The true chance of a positive is p; the scorer stretches it away from 0.5 and adds a little noise,
    so its scores are over-confident. For customers of segment 2 the score tells nothing: their label is a coin flip, whatever the score."""
    rows = []
    for _ in range(count):
        p, coin, wobble, pick = rng.uniform(), rng.uniform(), rng.uniform(), rng.uniform()
        segment = int(pick * 3)
        score = min(0.99, max(0.01, 0.5 + 1.8 * (p - 0.5) + 0.15 * (wobble - 0.5)))
        chance = 0.5 if segment == 2 else p
        rows.append((score, 1 if coin < chance else 0, segment))
    return rows


def sigmoid(x):
    return 1.0 / (1.0 + math.exp(-x))


def fit_platt(rows):
    """Platt scaling: choose a and b so that sigmoid(a * score + b) has the smallest log loss on the calibration rows (Newton's method)."""
    a = b = 0.0
    for _ in range(30):
        ga = gb = haa = hab = hbb = 0.0
        for score, label, _ in rows:
            p = sigmoid(a * score + b)
            w = p * (1.0 - p)
            ga += (p - label) * score
            gb += p - label
            haa += w * score * score
            hab += w * score
            hbb += w
        det = haa * hbb - hab * hab
        a, b = a - (hbb * ga - hab * gb) / det, b - (haa * gb - hab * ga) / det
    return a, b


def fit_isotonic(rows):
    """Isotonic regression by pooling adjacent violators: walk up the scores; whenever a block's positive rate is lower than the block
    before it, merge the two. The result is a rising staircase of positive rates."""
    blocks = []  # [sum of labels, count, lowest score in the block]
    for score, label, _ in sorted(rows, key=lambda row: row[0]):
        blocks.append([label, 1, score])
        while len(blocks) > 1 and blocks[-1][0] / blocks[-1][1] < blocks[-2][0] / blocks[-2][1]:
            top = blocks.pop()
            blocks[-1][0] += top[0]
            blocks[-1][1] += top[1]
    return [(start, total / count) for total, count, start in blocks]


def isotonic_predict(steps, score):
    value = steps[0][1]
    for start, rate in steps:
        if start <= score:
            value = rate
    return value


def brier(probabilities, labels):
    """The mean squared gap between the predicted probability and what happened (1 or 0): lower is better."""
    total = 0.0
    for p, y in zip(probabilities, labels):
        total += (p - y) * (p - y)
    return total / len(labels)


def log_loss(probabilities, labels):
    total = 0.0
    for p, y in zip(probabilities, labels):
        p = min(1 - 1e-6, max(1e-6, p))
        total -= y * math.log(p) + (1 - y) * math.log(1 - p)
    return total / len(labels)


def reliability(probabilities, labels, bins=10):
    """Per bin of predicted probability: how many, the average prediction, and the share that really were positive."""
    table = [[0, 0.0, 0] for _ in range(bins)]
    for p, y in zip(probabilities, labels):
        cell = table[min(bins - 1, int(p * bins))]
        cell[0] += 1
        cell[1] += p
        cell[2] += y
    return table


def ece(probabilities, labels, bins=10):
    """Expected calibration error: the average gap between what was predicted and what happened, weighted by how many examples are in each bin."""
    total = 0.0
    for count, predicted, positive in reliability(probabilities, labels, bins):
        if count:
            total += count / len(labels) * abs(predicted / count - positive / count)
    return total


if __name__ == "__main__":
    rng = Lcg(99)
    calibration, test = make_set(rng, N), make_set(rng, N)
    raw = [score for score, _, _ in test]
    labels = [label for _, label, _ in test]
    a, b = fit_platt(calibration)
    steps = fit_isotonic(calibration)
    platt = [sigmoid(a * s + b) for s in raw]
    isotonic = [isotonic_predict(steps, s) for s in raw]

    print(f"== reliability of the raw scores on {N} test examples: what a score of 0.8 really means ==")
    print(f"{'bin':>9} {'n':>4} {'mean score':>11} {'share positive':>15} {'gap':>7}")
    for index, (count, predicted, positive) in enumerate(reliability(raw, labels)):
        if count:
            print(f"{index / 10:>4.1f}-{(index + 1) / 10:<4.1f} {count:>4} {predicted / count:>11.3f} {positive / count:>15.3f} {predicted / count - positive / count:>+7.3f}")
    print(f"== calibrated on a separate set of {N}: Platt scaling a={a:.3f}, b={b:.3f}; isotonic has {len(steps)} steps ==")
    print(f"{'scores':>16} {'Brier':>7} {'log loss':>9} {'ECE':>7}")
    for name, values in (("raw", raw), ("Platt (sigmoid)", platt), ("isotonic", isotonic)):
        print(f"{name:>16} {brier(values, labels):>7.4f} {log_loss(values, labels):>9.4f} {ece(values, labels):>7.4f}")

    print("== error analysis: the calibrated (isotonic) classifier at 0.5, by customer segment ==")
    errors = [(1 if p >= 0.5 else 0) != y for p, y in zip(isotonic, labels)]
    segments = [segment for _, _, segment in test]
    total_errors = sum(errors)
    print(f"{'segment':>8} {'n':>4} {'errors':>7} {'error rate':>11} {'share of data':>14} {'share of errors':>16}")
    for segment in range(3):
        members = [e for e, s in zip(errors, segments) if s == segment]
        print(f"{segment:>8} {len(members):>4} {sum(members):>7} {sum(members) / len(members):>11.3f} {len(members) / N:>14.3f} {sum(members) / total_errors:>16.3f}")
    print(f"{'all':>8} {N:>4} {total_errors:>7} {total_errors / N:>11.3f}")
```

<!-- slide -->

```typescript
// Calibration and error analysis written out in full. A scorer is over-confident (its scores are stretched away from 0.5) and, for one of three
// customer segments, tells nothing at all. The scores are calibrated by two methods fitted on a separate set, Platt scaling (a sigmoid with two parameters) and isotonic
// regression (a monotone step function), then judged by three numbers, and finally the errors are sliced by segment. Everything is deterministic.

const N = 600;

type Row = { score: number; label: number; segment: number };

/** A small, fixed random number generator, so that all four languages draw the same data. */
class Lcg {
  state: number;

  constructor(seed: number) {
    this.state = seed;
  }

  uniform(): number {
    this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0;
    return this.state / 4294967296.0;
  }
}

/**
 * Rows of (score, label, segment). The true chance of a positive is p; the scorer stretches it away from 0.5 and adds a little noise,
 * so its scores are over-confident. For customers of segment 2 the score tells nothing: their label is a coin flip, whatever the score.
 */
function makeSet(rng: Lcg, count: number): Row[] {
  const rows: Row[] = [];
  for (let i = 0; i < count; i++) {
    const p = rng.uniform();
    const coin = rng.uniform();
    const wobble = rng.uniform();
    const pick = rng.uniform();
    const segment = Math.trunc(pick * 3);
    const score = Math.min(0.99, Math.max(0.01, 0.5 + 1.8 * (p - 0.5) + 0.15 * (wobble - 0.5)));
    const chance = segment === 2 ? 0.5 : p;
    rows.push({ score, label: coin < chance ? 1 : 0, segment });
  }
  return rows;
}

const sigmoid = (x: number): number => 1.0 / (1.0 + Math.exp(-x));

/** Platt scaling: choose a and b so that sigmoid(a * score + b) has the smallest log loss on the calibration rows (Newton's method). */
function fitPlatt(rows: Row[]): [number, number] {
  let a = 0.0;
  let b = 0.0;
  for (let iteration = 0; iteration < 30; iteration++) {
    let ga = 0.0;
    let gb = 0.0;
    let haa = 0.0;
    let hab = 0.0;
    let hbb = 0.0;
    for (const { score, label } of rows) {
      const p = sigmoid(a * score + b);
      const w = p * (1.0 - p);
      ga += (p - label) * score;
      gb += p - label;
      haa += w * score * score;
      hab += w * score;
      hbb += w;
    }
    const det = haa * hbb - hab * hab;
    const nextA = a - (hbb * ga - hab * gb) / det;
    const nextB = b - (haa * gb - hab * ga) / det;
    a = nextA;
    b = nextB;
  }
  return [a, b];
}

/**
 * Isotonic regression by pooling adjacent violators: walk up the scores; whenever a block's positive rate is lower than the block
 * before it, merge the two. The result is a rising staircase of positive rates.
 */
function fitIsotonic(rows: Row[]): [number, number][] {
  const blocks: [number, number, number][] = []; // [sum of labels, count, lowest score in the block]
  for (const { score, label } of [...rows].sort((a, b) => a.score - b.score)) {
    blocks.push([label, 1, score]);
    while (blocks.length > 1 && blocks[blocks.length - 1][0] / blocks[blocks.length - 1][1] < blocks[blocks.length - 2][0] / blocks[blocks.length - 2][1]) {
      const top = blocks.pop()!;
      blocks[blocks.length - 1][0] += top[0];
      blocks[blocks.length - 1][1] += top[1];
    }
  }
  return blocks.map(([total, count, start]) => [start, total / count]);
}

function isotonicPredict(steps: [number, number][], score: number): number {
  let value = steps[0][1];
  for (const [start, rate] of steps) if (start <= score) value = rate;
  return value;
}

/** The mean squared gap between the predicted probability and what happened (1 or 0): lower is better. */
function brier(probabilities: number[], labels: number[]): number {
  let total = 0.0;
  probabilities.forEach((p, i) => {
    total += (p - labels[i]) * (p - labels[i]);
  });
  return total / labels.length;
}

function logLoss(probabilities: number[], labels: number[]): number {
  let total = 0.0;
  probabilities.forEach((raw, i) => {
    const p = Math.min(1 - 1e-6, Math.max(1e-6, raw));
    total -= labels[i] * Math.log(p) + (1 - labels[i]) * Math.log(1 - p);
  });
  return total / labels.length;
}

/** Per bin of predicted probability: how many, the average prediction, and the share that really were positive. */
function reliability(probabilities: number[], labels: number[], bins = 10): [number, number, number][] {
  const table: [number, number, number][] = Array.from({ length: bins }, () => [0, 0.0, 0]);
  probabilities.forEach((p, i) => {
    const cell = table[Math.min(bins - 1, Math.trunc(p * bins))];
    cell[0] += 1;
    cell[1] += p;
    cell[2] += labels[i];
  });
  return table;
}

/** Expected calibration error: the average gap between what was predicted and what happened, weighted by how many examples are in each bin. */
function ece(probabilities: number[], labels: number[], bins = 10): number {
  let total = 0.0;
  for (const [count, predicted, positive] of reliability(probabilities, labels, bins)) {
    if (count > 0) total += (count / labels.length) * Math.abs(predicted / count - positive / count);
  }
  return total;
}

const rng = new Lcg(99);
const calibration = makeSet(rng, N);
const test = makeSet(rng, N);
const raw = test.map((r) => r.score);
const labels = test.map((r) => r.label);
const [a, b] = fitPlatt(calibration);
const steps = fitIsotonic(calibration);
const platt = raw.map((s) => sigmoid(a * s + b));
const isotonic = raw.map((s) => isotonicPredict(steps, s));

const f = (value: number, width: number, digits: number): string => value.toFixed(digits).padStart(width);
const signed = (value: number, width: number): string => ((value >= 0 ? "+" : "") + value.toFixed(3)).padStart(width);

console.log(`== reliability of the raw scores on ${N} test examples: what a score of 0.8 really means ==`);
console.log(`${"bin".padStart(9)} ${"n".padStart(4)} ${"mean score".padStart(11)} ${"share positive".padStart(15)} ${"gap".padStart(7)}`);
reliability(raw, labels).forEach(([count, predicted, positive], index) => {
  if (count > 0) {
    console.log(`${f(index / 10, 4, 1)}-${f((index + 1) / 10, 3, 1)}  ${String(count).padStart(4)} ${f(predicted / count, 11, 3)} ${f(positive / count, 15, 3)} ${signed(predicted / count - positive / count, 7)}`);
  }
});
console.log(`== calibrated on a separate set of ${N}: Platt scaling a=${a.toFixed(3)}, b=${b.toFixed(3)}; isotonic has ${steps.length} steps ==`);
console.log(`${"scores".padStart(16)} ${"Brier".padStart(7)} ${"log loss".padStart(9)} ${"ECE".padStart(7)}`);
for (const [name, values] of [["raw", raw], ["Platt (sigmoid)", platt], ["isotonic", isotonic]] as [string, number[]][]) {
  console.log(`${name.padStart(16)} ${f(brier(values, labels), 7, 4)} ${f(logLoss(values, labels), 9, 4)} ${f(ece(values, labels), 7, 4)}`);
}

console.log("== error analysis: the calibrated (isotonic) classifier at 0.5, by customer segment ==");
const errors = isotonic.map((p, i) => (p >= 0.5 ? 1 : 0) !== labels[i]);
const totalErrors = errors.filter(Boolean).length;
console.log(`${"segment".padStart(8)} ${"n".padStart(4)} ${"errors".padStart(7)} ${"error rate".padStart(11)} ${"share of data".padStart(14)} ${"share of errors".padStart(16)}`);
for (let segment = 0; segment < 3; segment++) {
  const members = errors.filter((_, i) => test[i].segment === segment);
  const wrong = members.filter(Boolean).length;
  console.log(`${String(segment).padStart(8)} ${String(members.length).padStart(4)} ${String(wrong).padStart(7)} ${f(wrong / members.length, 11, 3)} ${f(members.length / N, 14, 3)} ${f(wrong / totalErrors, 16, 3)}`);
}
console.log(`${"all".padStart(8)} ${String(N).padStart(4)} ${String(totalErrors).padStart(7)} ${f(totalErrors / N, 11, 3)}`);
```

<!-- slide -->

```go
// Calibration and error analysis written out in full. A scorer is over-confident (its scores are stretched away from 0.5) and, for one of three
// customer segments, tells nothing at all. The scores are calibrated by two methods fitted on a separate set, Platt scaling (a sigmoid with two parameters) and isotonic
// regression (a monotone step function), then judged by three numbers, and finally the errors are sliced by segment. Everything is deterministic.
package main

import (
	"fmt"
	"math"
	"sort"
)

const n = 600

type row struct {
	score   float64
	label   int
	segment int
}

// lcg is a small, fixed random number generator, so that all four languages draw the same data.
type lcg struct{ state uint32 }

func (g *lcg) uniform() float64 {
	g.state = g.state*1664525 + 1013904223
	return float64(g.state) / 4294967296.0
}

// makeSet gives rows of (score, label, segment). The true chance of a positive is p; the scorer stretches it away from 0.5 and adds a little noise,
// so its scores are over-confident. For customers of segment 2 the score tells nothing: their label is a coin flip, whatever the score.
func makeSet(g *lcg, count int) []row {
	rows := make([]row, 0, count)
	for i := 0; i < count; i++ {
		p, coin, wobble, pick := g.uniform(), g.uniform(), g.uniform(), g.uniform()
		segment := int(pick * 3)
		score := math.Min(0.99, math.Max(0.01, 0.5+1.8*(p-0.5)+0.15*(wobble-0.5)))
		chance := p
		if segment == 2 {
			chance = 0.5
		}
		label := 0
		if coin < chance {
			label = 1
		}
		rows = append(rows, row{score, label, segment})
	}
	return rows
}

func sigmoid(x float64) float64 { return 1.0 / (1.0 + math.Exp(-x)) }

// fitPlatt chooses a and b so that sigmoid(a * score + b) has the smallest log loss on the calibration rows (Newton's method).
func fitPlatt(rows []row) (float64, float64) {
	a, b := 0.0, 0.0
	for iteration := 0; iteration < 30; iteration++ {
		var ga, gb, haa, hab, hbb float64
		for _, r := range rows {
			p := sigmoid(a*r.score + b)
			w := p * (1.0 - p)
			label := float64(r.label)
			ga += (p - label) * r.score
			gb += p - label
			haa += w * r.score * r.score
			hab += w * r.score
			hbb += w
		}
		det := haa*hbb - hab*hab
		nextA := a - (hbb*ga-hab*gb)/det
		nextB := b - (haa*gb-hab*ga)/det
		a, b = nextA, nextB
	}
	return a, b
}

type step struct{ start, rate float64 }

// fitIsotonic is isotonic regression by pooling adjacent violators: walk up the scores; whenever a block's positive rate is lower than the block
// before it, merge the two. The result is a rising staircase of positive rates.
func fitIsotonic(rows []row) []step {
	sorted := append([]row(nil), rows...)
	sort.SliceStable(sorted, func(i, j int) bool { return sorted[i].score < sorted[j].score })
	type block struct {
		sum, count float64
		start      float64
	}
	var blocks []block
	for _, r := range sorted {
		blocks = append(blocks, block{float64(r.label), 1, r.score})
		for len(blocks) > 1 && blocks[len(blocks)-1].sum/blocks[len(blocks)-1].count < blocks[len(blocks)-2].sum/blocks[len(blocks)-2].count {
			top := blocks[len(blocks)-1]
			blocks = blocks[:len(blocks)-1]
			blocks[len(blocks)-1].sum += top.sum
			blocks[len(blocks)-1].count += top.count
		}
	}
	steps := make([]step, len(blocks))
	for i, bl := range blocks {
		steps[i] = step{bl.start, bl.sum / bl.count}
	}
	return steps
}

func isotonicPredict(steps []step, score float64) float64 {
	value := steps[0].rate
	for _, s := range steps {
		if s.start <= score {
			value = s.rate
		}
	}
	return value
}

// brier is the mean squared gap between the predicted probability and what happened (1 or 0): lower is better.
func brier(probabilities []float64, labels []int) float64 {
	total := 0.0
	for i, p := range probabilities {
		y := float64(labels[i])
		total += (p - y) * (p - y)
	}
	return total / float64(len(labels))
}

func logLoss(probabilities []float64, labels []int) float64 {
	total := 0.0
	for i, raw := range probabilities {
		p := math.Min(1-1e-6, math.Max(1e-6, raw))
		y := float64(labels[i])
		total -= y*math.Log(p) + (1-y)*math.Log(1-p)
	}
	return total / float64(len(labels))
}

type cell struct {
	count     int
	predicted float64
	positive  int
}

// reliability gives, per bin of predicted probability: how many, the average prediction, and the share that really were positive.
func reliability(probabilities []float64, labels []int, bins int) []cell {
	table := make([]cell, bins)
	for i, p := range probabilities {
		index := int(p * float64(bins))
		if index > bins-1 {
			index = bins - 1
		}
		table[index].count++
		table[index].predicted += p
		table[index].positive += labels[i]
	}
	return table
}

// ece is the expected calibration error: the average gap between what was predicted and what happened, weighted by how many examples are in each bin.
func ece(probabilities []float64, labels []int, bins int) float64 {
	total := 0.0
	for _, c := range reliability(probabilities, labels, bins) {
		if c.count > 0 {
			count := float64(c.count)
			total += count / float64(len(labels)) * math.Abs(c.predicted/count-float64(c.positive)/count)
		}
	}
	return total
}

func main() {
	g := &lcg{99}
	calibration, test := makeSet(g, n), makeSet(g, n)
	raw := make([]float64, n)
	labels := make([]int, n)
	for i, r := range test {
		raw[i], labels[i] = r.score, r.label
	}
	a, b := fitPlatt(calibration)
	steps := fitIsotonic(calibration)
	platt := make([]float64, n)
	isotonic := make([]float64, n)
	for i, s := range raw {
		platt[i] = sigmoid(a*s + b)
		isotonic[i] = isotonicPredict(steps, s)
	}

	fmt.Printf("== reliability of the raw scores on %d test examples: what a score of 0.8 really means ==\n", n)
	fmt.Printf("%9s %4s %11s %15s %7s\n", "bin", "n", "mean score", "share positive", "gap")
	for index, c := range reliability(raw, labels, 10) {
		if c.count > 0 {
			count := float64(c.count)
			gap := c.predicted/count - float64(c.positive)/count
			fmt.Printf("%4.1f-%-4.1f %4d %11.3f %15.3f %+7.3f\n", float64(index)/10, float64(index+1)/10, c.count, c.predicted/count, float64(c.positive)/count, gap)
		}
	}
	fmt.Printf("== calibrated on a separate set of %d: Platt scaling a=%.3f, b=%.3f; isotonic has %d steps ==\n", n, a, b, len(steps))
	fmt.Printf("%16s %7s %9s %7s\n", "scores", "Brier", "log loss", "ECE")
	for _, s := range []struct {
		name   string
		values []float64
	}{{"raw", raw}, {"Platt (sigmoid)", platt}, {"isotonic", isotonic}} {
		fmt.Printf("%16s %7.4f %9.4f %7.4f\n", s.name, brier(s.values, labels), logLoss(s.values, labels), ece(s.values, labels, 10))
	}

	fmt.Println("== error analysis: the calibrated (isotonic) classifier at 0.5, by customer segment ==")
	wrong := make([]bool, n)
	totalErrors := 0
	for i, p := range isotonic {
		predicted := 0
		if p >= 0.5 {
			predicted = 1
		}
		wrong[i] = predicted != labels[i]
		if wrong[i] {
			totalErrors++
		}
	}
	fmt.Printf("%8s %4s %7s %11s %14s %16s\n", "segment", "n", "errors", "error rate", "share of data", "share of errors")
	for segment := 0; segment < 3; segment++ {
		members, bad := 0, 0
		for i, r := range test {
			if r.segment == segment {
				members++
				if wrong[i] {
					bad++
				}
			}
		}
		fmt.Printf("%8d %4d %7d %11.3f %14.3f %16.3f\n", segment, members, bad, float64(bad)/float64(members), float64(members)/n, float64(bad)/float64(totalErrors))
	}
	fmt.Printf("%8s %4d %7d %11.3f\n", "all", n, totalErrors, float64(totalErrors)/n)
}
```

<!-- slide -->

```csharp
// Calibration and error analysis written out in full. A scorer is over-confident (its scores are stretched away from 0.5) and, for one of three
// customer segments, tells nothing at all. The scores are calibrated by two methods fitted on a separate set, Platt scaling (a sigmoid with two parameters) and isotonic
// regression (a monotone step function), then judged by three numbers, and finally the errors are sliced by segment. Everything is deterministic.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;

const int N = 600;

// Rows of (score, label, segment). The true chance of a positive is p; the scorer stretches it away from 0.5 and adds a little noise,
// so its scores are over-confident. For customers of segment 2 the score tells nothing: their label is a coin flip, whatever the score.
List<Row> MakeSet(Lcg rng, int count)
{
    var rows = new List<Row>();
    for (int i = 0; i < count; i++)
    {
        double p = rng.Uniform(), coin = rng.Uniform(), wobble = rng.Uniform(), pick = rng.Uniform();
        int segment = (int)(pick * 3);
        double score = Math.Min(0.99, Math.Max(0.01, 0.5 + 1.8 * (p - 0.5) + 0.15 * (wobble - 0.5)));
        double chance = segment == 2 ? 0.5 : p;
        rows.Add(new Row(score, coin < chance ? 1 : 0, segment));
    }
    return rows;
}

double Sigmoid(double x) => 1.0 / (1.0 + Math.Exp(-x));

// Platt scaling: choose a and b so that sigmoid(a * score + b) has the smallest log loss on the calibration rows (Newton's method).
(double, double) FitPlatt(List<Row> rows)
{
    double a = 0.0, b = 0.0;
    for (int iteration = 0; iteration < 30; iteration++)
    {
        double ga = 0.0, gb = 0.0, haa = 0.0, hab = 0.0, hbb = 0.0;
        foreach (var r in rows)
        {
            double p = Sigmoid(a * r.Score + b);
            double w = p * (1.0 - p);
            ga += (p - r.Label) * r.Score;
            gb += p - r.Label;
            haa += w * r.Score * r.Score;
            hab += w * r.Score;
            hbb += w;
        }
        double det = haa * hbb - hab * hab;
        double nextA = a - (hbb * ga - hab * gb) / det;
        double nextB = b - (haa * gb - hab * ga) / det;
        a = nextA;
        b = nextB;
    }
    return (a, b);
}

// Isotonic regression by pooling adjacent violators: walk up the scores; whenever a block's positive rate is lower than the block
// before it, merge the two. The result is a rising staircase of positive rates.
List<(double Start, double Rate)> FitIsotonic(List<Row> rows)
{
    var blocks = new List<(double Sum, double Count, double Start)>();
    foreach (var r in rows.OrderBy(r => r.Score))
    {
        blocks.Add((r.Label, 1, r.Score));
        while (blocks.Count > 1 && blocks[^1].Sum / blocks[^1].Count < blocks[^2].Sum / blocks[^2].Count)
        {
            var top = blocks[^1];
            blocks.RemoveAt(blocks.Count - 1);
            var below = blocks[^1];
            blocks[^1] = (below.Sum + top.Sum, below.Count + top.Count, below.Start);
        }
    }
    return blocks.Select(bl => (bl.Start, bl.Sum / bl.Count)).ToList();
}

double IsotonicPredict(List<(double Start, double Rate)> steps, double score)
{
    double value = steps[0].Rate;
    foreach (var s in steps) if (s.Start <= score) value = s.Rate;
    return value;
}

// The mean squared gap between the predicted probability and what happened (1 or 0): lower is better.
double Brier(double[] probabilities, int[] labels)
{
    double total = 0.0;
    for (int i = 0; i < probabilities.Length; i++) total += (probabilities[i] - labels[i]) * (probabilities[i] - labels[i]);
    return total / labels.Length;
}

double LogLoss(double[] probabilities, int[] labels)
{
    double total = 0.0;
    for (int i = 0; i < probabilities.Length; i++)
    {
        double p = Math.Min(1 - 1e-6, Math.Max(1e-6, probabilities[i]));
        total -= labels[i] * Math.Log(p) + (1 - labels[i]) * Math.Log(1 - p);
    }
    return total / labels.Length;
}

// Per bin of predicted probability: how many, the average prediction, and the share that really were positive.
(int Count, double Predicted, int Positive)[] Reliability(double[] probabilities, int[] labels, int bins)
{
    var table = new (int Count, double Predicted, int Positive)[bins];
    for (int i = 0; i < probabilities.Length; i++)
    {
        int index = Math.Min(bins - 1, (int)(probabilities[i] * bins));
        table[index] = (table[index].Count + 1, table[index].Predicted + probabilities[i], table[index].Positive + labels[i]);
    }
    return table;
}

// Expected calibration error: the average gap between what was predicted and what happened, weighted by how many examples are in each bin.
double Ece(double[] probabilities, int[] labels, int bins)
{
    double total = 0.0;
    foreach (var (count, predicted, positive) in Reliability(probabilities, labels, bins))
    {
        if (count > 0) total += (double)count / labels.Length * Math.Abs(predicted / count - (double)positive / count);
    }
    return total;
}

var rng = new Lcg(99);
var calibration = MakeSet(rng, N);
var test = MakeSet(rng, N);
double[] raw = test.Select(r => r.Score).ToArray();
int[] labels = test.Select(r => r.Label).ToArray();
var (a, b) = FitPlatt(calibration);
var steps = FitIsotonic(calibration);
double[] platt = raw.Select(s => Sigmoid(a * s + b)).ToArray();
double[] isotonic = raw.Select(s => IsotonicPredict(steps, s)).ToArray();

Console.WriteLine($"== reliability of the raw scores on {N} test examples: what a score of 0.8 really means ==");
Console.WriteLine($"{"bin",9} {"n",4} {"mean score",11} {"share positive",15} {"gap",7}");
var table = Reliability(raw, labels, 10);
for (int index = 0; index < table.Length; index++)
{
    var (count, predicted, positive) = table[index];
    if (count == 0) continue;
    double gap = predicted / count - (double)positive / count;
    Console.WriteLine($"{index / 10.0,4:F1}-{(index + 1) / 10.0,-4:F1} {count,4} {predicted / count,11:F3} {(double)positive / count,15:F3} {gap.ToString("+0.000;-0.000"),7}");
}
Console.WriteLine($"== calibrated on a separate set of {N}: Platt scaling a={a:F3}, b={b:F3}; isotonic has {steps.Count} steps ==");
Console.WriteLine($"{"scores",16} {"Brier",7} {"log loss",9} {"ECE",7}");
foreach (var (name, values) in new (string, double[])[] { ("raw", raw), ("Platt (sigmoid)", platt), ("isotonic", isotonic) })
{
    Console.WriteLine($"{name,16} {Brier(values, labels),7:F4} {LogLoss(values, labels),9:F4} {Ece(values, labels, 10),7:F4}");
}

Console.WriteLine("== error analysis: the calibrated (isotonic) classifier at 0.5, by customer segment ==");
bool[] wrong = isotonic.Select((p, i) => (p >= 0.5 ? 1 : 0) != labels[i]).ToArray();
int totalErrors = wrong.Count(w => w);
Console.WriteLine($"{"segment",8} {"n",4} {"errors",7} {"error rate",11} {"share of data",14} {"share of errors",16}");
for (int segment = 0; segment < 3; segment++)
{
    int members = 0, bad = 0;
    for (int i = 0; i < test.Count; i++)
    {
        if (test[i].Segment != segment) continue;
        members++;
        if (wrong[i]) bad++;
    }
    Console.WriteLine($"{segment,8} {members,4} {bad,7} {(double)bad / members,11:F3} {(double)members / N,14:F3} {(double)bad / totalErrors,16:F3}");
}
Console.WriteLine($"{"all",8} {N,4} {totalErrors,7} {(double)totalErrors / N,11:F3}");

record Row(double Score, int Label, int Segment);

// A small, fixed random number generator, so that all four languages draw the same data.
class Lcg(uint seed)
{
    private uint _state = seed;

    public double Uniform()
    {
        _state = unchecked(_state * 1664525u + 1013904223u);
        return _state / 4294967296.0;
    }
}
```
````

**Observed output (identical in Python 3.13.14, Node 24, Go 1.22 and .NET 10):**

```text
== reliability of the raw scores on 600 test examples: what a score of 0.8 really means ==
      bin    n  mean score  share positive     gap
 0.0-0.1   165       0.017           0.279  -0.262
 0.1-0.2    30       0.150           0.267  -0.117
 0.2-0.3    35       0.250           0.514  -0.265
 0.3-0.4    43       0.349           0.442  -0.092
 0.4-0.5    25       0.452           0.520  -0.068
 0.5-0.6    33       0.551           0.545  +0.006
 0.6-0.7    39       0.644           0.487  +0.157
 0.7-0.8    40       0.745           0.550  +0.195
 0.8-0.9    33       0.840           0.667  +0.173
 0.9-1.0   157       0.977           0.745  +0.232
== calibrated on a separate set of 600: Platt scaling a=2.313, b=-1.025; isotonic has 10 steps ==
          scores   Brier  log loss     ECE
             raw  0.2600    0.9522  0.1966
 Platt (sigmoid)  0.2193    0.6293  0.0379
        isotonic  0.2183    0.6273  0.0306
== error analysis: the calibrated (isotonic) classifier at 0.5, by customer segment ==
 segment    n  errors  error rate  share of data  share of errors
       0  210      45       0.214          0.350            0.215
       1  182      51       0.280          0.303            0.244
       2  208     113       0.543          0.347            0.541
     all  600     209       0.348
```

What to notice:

- **Over-confidence in both directions.** In the top bin the scores average **0.977** but only **74.5%** of those cases are positive (a gap of +0.232); in the bottom bin they average 0.017 while 27.9% are positive. A reader who took the scores as probabilities would be wrong by more than twenty points at both ends.
- **Calibration fixes the meaning, not the order.** Platt scaling (a = 2.313, b = -1.025) cuts the ECE from **0.1966 to 0.0379** and the log loss from 0.9522 to 0.6293; isotonic regression (10 steps) reaches **0.0306** and 0.6273. The Brier score improves less (0.2600 to 0.2183), because most of it is the irreducible uncertainty of labels drawn as coin flips.
- **The error analysis finds the dead segment.** Overall error is 0.348. By segment it is 0.214, 0.280 and **0.543**: segment 2 is **34.7% of the data and 54.1% of the errors**, and its error rate is that of a coin. No amount of calibration helps there; the model has no information about those customers.

---

## 5. Practical Hands-On Verification Workflows (Python 3.13, NumPy 2.5.5, SciPy, scikit-learn 1.10)

Environment as in Module 00 (verified on **Python 3.13.14, scikit-learn 1.10.0, NumPy 2.5.5, SciPy 1.18.1**). Workflow 1 imports the program above: save it as `calibrate.py` next to the script and run it with `python`. Workflows 1 to 3 use data generated or drawn by the lesson; Workflows 4 to 6 use the diabetes data set that ships with scikit-learn, so nothing is downloaded. Their figures come from `scripts/figures/ml/m01_06_calibration.py`, which also writes the data the lab reads.

### Workflow 1: How Calibrated Are Real Models, and What Calibration Does

The question "is this digit an 8?" on the 1,797 handwritten digits (9.7% positive). Four models give a probability, three are calibrated with `CalibratedClassifierCV`, and the lesson's own Platt fit is compared with scikit-learn's:

```python
"""Are the probabilities of real models trustworthy? Handwritten digits, with the question 'is this an 8?' (1,797 images, 10% positive). Four models give
a probability; three of them are then calibrated by scikit-learn. Judged by Brier score, log loss and expected calibration error. The lesson's own
program is checked against scikit-learn as well."""
import numpy as np
import sklearn
from sklearn.calibration import CalibratedClassifierCV
from sklearn.datasets import load_digits
from sklearn.ensemble import RandomForestClassifier
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, log_loss
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import GaussianNB
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import LinearSVC

from calibrate import Lcg, ece, fit_isotonic, fit_platt, isotonic_predict, make_set, sigmoid

print(f"scikit-learn {sklearn.__version__}\n")
X, digit = load_digits(return_X_y=True)
y = (digit == 8).astype(int)
X_train, X_rest, y_train, y_rest = train_test_split(X, y, test_size=0.5, stratify=y, random_state=0)
X_cal, X_test, y_cal, y_test = train_test_split(X_rest, y_rest, test_size=0.5, stratify=y_rest, random_state=0)
print(f"{len(y_train)} images to train on, {len(y_cal)} to calibrate on, {len(y_test)} to test on; {y.mean():.1%} are 8s\n")


def report(name, probability):
    print(f"{name:42} Brier {brier_score_loss(y_test, probability):.4f}   log loss {log_loss(y_test, np.clip(probability, 1e-6, 1 - 1e-6)):.4f}   ECE {ece(list(probability), list(y_test)):.4f}")


models = {
    "logistic regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)),
    "Gaussian naive Bayes": GaussianNB(),
    "random forest (200 trees)": RandomForestClassifier(n_estimators=200, random_state=0),
    "linear SVM (decision values, not probabilities)": LinearSVC(C=1.0, max_iter=20000),
}
print("== 1. the probability each model gives, as it comes ==")
for name, model in models.items():
    model.fit(X_train, y_train)
    if hasattr(model, "predict_proba"):
        report(name, model.predict_proba(X_test)[:, 1])
    else:
        report("linear SVM, decision value through a sigmoid", 1 / (1 + np.exp(-model.decision_function(X_test))))

print("\n== 2. the same models calibrated by 5-fold cross-validation on the training and calibration images together ==")
X_fit, y_fit = np.vstack([X_train, X_cal]), np.concatenate([y_train, y_cal])
for name in ("Gaussian naive Bayes", "random forest (200 trees)", "linear SVM (decision values, not probabilities)"):
    for method in ("sigmoid", "isotonic"):
        calibrated = CalibratedClassifierCV(models[name], method=method, cv=5).fit(X_fit, y_fit)
        report(f"{name.split(' (')[0]}, {method}", calibrated.predict_proba(X_test)[:, 1])

print("\n== 3. the lesson's own Platt scaling and isotonic regression against scikit-learn's, on the generated scores ==")
rng = Lcg(99)
calibration, _ = make_set(rng, 600), make_set(rng, 600)
a, b = fit_platt(calibration)
scores = np.array([s for s, _, _ in calibration]).reshape(-1, 1)
labels = np.array([l for _, l, _ in calibration])
ours = LogisticRegression(alpha=1e-10, max_iter=10000).fit(scores, labels)
print(f"Platt: ours a={a:.3f} b={b:.3f}; scikit-learn's unpenalised logistic fit a={ours.coef_[0][0]:.3f} b={ours.intercept_[0]:.3f}")
steps = fit_isotonic(calibration)
sk = IsotonicRegression(y_min=0, y_max=1, out_of_bounds="clip").fit(scores.ravel(), labels)
grid = np.linspace(0.05, 0.95, 19)
gap = max(abs(isotonic_predict(steps, g) - sk.predict([g])[0]) for g in grid)
print(f"isotonic: {len(steps)} steps; the largest difference from scikit-learn's staircase over 19 scores is {gap:.3f} (scikit-learn interpolates between steps, ours holds them flat)")
```

**Observed Output (about 8 seconds on this machine):**

```text
scikit-learn 1.10.0

898 images to train on, 449 to calibrate on, 450 to test on; 9.7% are 8s

== 1. the probability each model gives, as it comes ==
logistic regression                        Brier 0.0412   log loss 0.1470   ECE 0.0244
Gaussian naive Bayes                       Brier 0.4990   log loss 6.5978   ECE 0.5028
random forest (200 trees)                  Brier 0.0277   log loss 0.1096   ECE 0.0687
linear SVM, decision value through a sigmoid Brier 0.0510   log loss 0.1754   ECE 0.0586

== 2. the same models calibrated by 5-fold cross-validation on the training and calibration images together ==
Gaussian naive Bayes, sigmoid              Brier 0.0785   log loss 0.2578   ECE 0.0183
Gaussian naive Bayes, isotonic             Brier 0.0777   log loss 0.2514   ECE 0.0109
random forest, sigmoid                     Brier 0.0152   log loss 0.0600   ECE 0.0300
random forest, isotonic                    Brier 0.0127   log loss 0.0418   ECE 0.0123
linear SVM, sigmoid                        Brier 0.0412   log loss 0.1403   ECE 0.0158
linear SVM, isotonic                       Brier 0.0429   log loss 0.1524   ECE 0.0203

== 3. the lesson's own Platt scaling and isotonic regression against scikit-learn's, on the generated scores ==
Platt: ours a=2.313 b=-1.025; scikit-learn's unpenalised logistic fit a=2.313 b=-1.025
isotonic: 10 steps; the largest difference from scikit-learn's staircase over 19 scores is 0.031 (scikit-learn interpolates between steps, ours holds them flat)
```

- **Naive Bayes is catastrophically over-confident:** ECE **0.5028** and log loss **6.5978**; its probabilities are near 0 or 1 and often on the wrong side. After sigmoid calibration its ECE is **0.0183** and its log loss 0.2578; isotonic calibration does slightly better (0.0109 and 0.2514).
- **The forest is under-confident** (ECE 0.0687 although its Brier score is the best of the four); isotonic calibration brings it to ECE 0.0123 and log loss **0.0418**, the best probabilities in the table.
- **Logistic regression is close to calibrated as it comes** (ECE 0.0244), as expected for a model fitted on log loss.
- **The linear SVM gives no probabilities.** Pushing its decision value through a sigmoid is not calibration (ECE 0.0586); fitting the sigmoid on held-out data (Platt) gives 0.0158.
- **Sigmoid or isotonic?** On these 1,347 fitting images isotonic was better for naive Bayes and the forest and sigmoid for the SVM; Workflow 2 shows how the data size decides.
- **The lesson's Platt fit equals scikit-learn's unpenalised logistic fit** (a = 2.313, b = -1.025 in both). Its isotonic staircase differs by at most 0.031 because scikit-learn interpolates between steps.

### Workflow 2: How Many Examples Does Each Calibrator Need?

The same over-confident scorer, calibrated on 50 to 5,000 examples and tested on 20,000, averaged over 40 repeats:

```python
"""Sigmoid or isotonic: it depends on how many examples you can calibrate on. The over-confident scorer of the lesson's program (generated with
NumPy here), calibrated on 50 to 5,000 examples and tested on 20,000, 40 repeats per size."""
import numpy as np
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss


def draw(rng, n):
    p, coin, wobble = rng.random(n), rng.random(n), rng.random(n)
    score = np.clip(0.5 + 1.8 * (p - 0.5) + 0.15 * (wobble - 0.5), 0.01, 0.99)
    return score, (coin < p).astype(int)


test_score, test_label = draw(np.random.default_rng(12345), 20_000)
print(f"raw scores on the test set: log loss {log_loss(test_label, test_score):.4f}")
print(f"{'calibration examples':>21} {'sigmoid (Platt)':>16} {'isotonic':>9} {'better':>9}")
for size in (50, 100, 200, 500, 1000, 2000, 5000):
    platt, iso = [], []
    for repeat in range(40):
        score, label = draw(np.random.default_rng(1000 * size + repeat), size)
        if label.min() == label.max():
            continue
        sigmoid = LogisticRegression(alpha=1e-10, max_iter=10000).fit(score.reshape(-1, 1), label)
        platt.append(log_loss(test_label, sigmoid.predict_proba(test_score.reshape(-1, 1))[:, 1]))
        isotonic = IsotonicRegression(y_min=0, y_max=1, out_of_bounds="clip").fit(score, label)
        iso.append(log_loss(test_label, np.clip(isotonic.predict(test_score), 1e-6, 1 - 1e-6)))
    winner = "sigmoid" if np.mean(platt) < np.mean(iso) else "isotonic"
    print(f"{size:>21,} {np.mean(platt):>16.4f} {np.mean(iso):>9.4f} {winner:>9}")
print("(log loss on the 20,000 test examples, averaged over the repeats; lower is better)")
```

**Observed Output:**

```text
raw scores on the test set: log loss 0.6235
 calibration examples  sigmoid (Platt)  isotonic    better
                   50           0.5340    0.8096   sigmoid
                  100           0.5263    0.5890   sigmoid
                  200           0.5180    0.5245   sigmoid
                  500           0.5163    0.5167   sigmoid
                1,000           0.5156    0.5129  isotonic
                2,000           0.5148    0.5107  isotonic
                5,000           0.5146    0.5092  isotonic
(log loss on the 20,000 test examples, averaged over the repeats; lower is better)
```

With 50 calibration examples isotonic regression is **far worse** (log loss 0.8096 against 0.5340): its staircase overfits. The two are level by about 500, and from **1,000 examples isotonic wins** (0.5129 against 0.5156) and keeps improving while the sigmoid stops, because the true distortion here is not a sigmoid. This is scikit-learn's "greater than ~ 1000 samples" guidance, measured.

### Workflow 3: Error Analysis on Real Data

A logistic regression on the digits, then its 33 mistakes on 899 test images: by confusion pair, by class, by a slice nobody labelled (how much ink an image has), and by confidence:

```python
"""Error analysis on real data: which mistakes, how many of each, where they concentrate, and which ones the model was sure about. Handwritten digits
(1,797 images, 10 classes), a logistic regression trained on half and examined on the other half."""
from collections import Counter

import numpy as np
from sklearn.datasets import load_digits
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = load_digits(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.5, stratify=y, random_state=0)
model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=5000)).fit(X_train, y_train)
probability = model.predict_proba(X_test)
predicted = probability.argmax(axis=1)
wrong = predicted != y_test
print(f"{len(y_test)} test images, {int(wrong.sum())} mistakes, accuracy {1 - wrong.mean():.3f}\n")

print("== 1. which confusions: the most frequent (true -> predicted) pairs ==")
pairs = Counter(zip(y_test[wrong].tolist(), predicted[wrong].tolist()))
running = 0
for (true, guess), count in pairs.most_common(5):
    running += count
    print(f"  a {true} read as a {guess}: {count} times   (these pairs so far: {running / wrong.sum():.0%} of all mistakes)")

print("\n== 2. per class: recall (share of each digit found) ==")
for digit in range(10):
    mask = y_test == digit
    print(f"  {digit}: {np.mean(predicted[mask] == digit):.3f} of {int(mask.sum())}", end="\n" if digit % 5 == 4 else "   ")

print("\n== 3. a slice nobody labelled: how much ink is in the image (sum of pixel values), in quarters ==")
ink = X_test.sum(axis=1)
edges = np.quantile(ink, [0.25, 0.5, 0.75])
quarter = np.searchsorted(edges, ink, side="right")
for q in range(4):
    mask = quarter == q
    print(f"  quarter {q + 1} (ink {ink[mask].min():.0f} to {ink[mask].max():.0f}): {int(mask.sum())} images, error rate {wrong[mask].mean():.3f}, {wrong[mask].sum() / wrong.sum():.0%} of the mistakes")

print("\n== 4. the mistakes the model was most sure of: look at these images first (a wrong label, or a real blind spot) ==")
confidence = probability.max(axis=1)
for index in np.flatnonzero(wrong)[np.argsort(-confidence[wrong])][:5]:
    print(f"  test image {index}: labelled {y_test[index]}, predicted {predicted[index]} with probability {confidence[index]:.3f}")
```

**Observed Output:**

```text
899 test images, 33 mistakes, accuracy 0.963

== 1. which confusions: the most frequent (true -> predicted) pairs ==
  a 8 read as a 1: 5 times   (these pairs so far: 15% of all mistakes)
  a 3 read as a 8: 3 times   (these pairs so far: 24% of all mistakes)
  a 1 read as a 9: 2 times   (these pairs so far: 30% of all mistakes)
  a 4 read as a 1: 2 times   (these pairs so far: 36% of all mistakes)
  a 6 read as a 1: 2 times   (these pairs so far: 42% of all mistakes)

== 2. per class: recall (share of each digit found) ==
  0: 1.000 of 89     1: 0.967 of 91     2: 0.989 of 88     3: 0.935 of 92     4: 0.945 of 91
  5: 0.934 of 91     6: 0.945 of 91     7: 1.000 of 89     8: 0.931 of 87     9: 0.989 of 90

== 3. a slice nobody labelled: how much ink is in the image (sum of pixel values), in quarters ==
  quarter 1 (ink 185 to 286): 225 images, error rate 0.053, 36% of the mistakes
  quarter 2 (ink 287 to 313): 224 images, error rate 0.022, 15% of the mistakes
  quarter 3 (ink 314 to 340): 220 images, error rate 0.050, 33% of the mistakes
  quarter 4 (ink 341 to 433): 230 images, error rate 0.022, 15% of the mistakes

== 4. the mistakes the model was most sure of: look at these images first (a wrong label, or a real blind spot) ==
  test image 367: labelled 4, predicted 7 with probability 0.944
  test image 727: labelled 6, predicted 1 with probability 0.938
  test image 567: labelled 9, predicted 5 with probability 0.929
  test image 365: labelled 2, predicted 1 with probability 0.922
  test image 428: labelled 4, predicted 9 with probability 0.898
```

- **A few pairs are a large share of the mistakes:** an 8 read as a 1 (5 times) and a 3 read as an 8 (3 times) are already **24%** of all mistakes, and five pairs are 42%. That is a short, concrete list of what to fix.
- **Per-class recall** ranges from 0.931 (eights) to 1.000 (zeros and sevens), so the overall 0.963 hides which digits suffer.
- **The unlabelled slice:** images in the lightest quarter (ink 185 to 286) and in the third quarter have error rates of **0.053 and 0.050**, more than twice the **0.022** of the other two. With 33 mistakes in all this is a lead to investigate, not a conclusion, but it is exactly the kind of property that hidden-stratification failures turn out to depend on.
- **The surest mistakes come first:** image 367 is labelled 4 and predicted 7 with probability 0.944. Looking at such images is how you find wrong labels and genuine blind spots, and it takes minutes.

### Workflow 4: Four Models, Three Repairs, 146 Test Patients

The diabetes data again (442 patients, "progression at least 140"): 150 patients to train on, 146 to calibrate on, 146 to test on, four models, and for each the raw probabilities, Platt scaling and isotonic regression fitted on the 146 calibration patients (here with scikit-learn's `LogisticRegression` and `IsotonicRegression`, which the lab reproduces by hand). The repairs are judged by ROC AUC, Brier score, log loss and the ECE with 10 bins.

```python
"""Four models, three calibration choices, on real data. The diabetes data set that ships with scikit-learn (442 patients), the question 'is the disease progression
a year later at least 140?' (50.5% say yes). 150 patients to train on, 146 to calibrate on, 146 to test on. Judged by Brier score, log loss and the expected
calibration error with 10 equal-width bins."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, log_loss, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import GaussianNB
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print(f"scikit-learn {sklearn.__version__}")
X, progression = load_diabetes(return_X_y=True, scaled=False)
y = (progression >= 140).astype(int)
X_train, X_rest, y_train, y_rest = train_test_split(X, y, test_size=0.66, random_state=3, stratify=y)
X_cal, X_test, y_cal, y_test = train_test_split(X_rest, y_rest, test_size=0.5, random_state=3, stratify=y_rest)
print(f"{len(y_train)} to train on, {len(y_cal)} to calibrate on, {len(y_test)} to test on; {y.mean():.1%} positive\n")


def ece(p, label, bins=10):
    index = np.minimum((p * bins).astype(int), bins - 1)
    return sum((index == b).mean() * abs(p[index == b].mean() - label[index == b].mean()) for b in range(bins) if (index == b).any())


models = {
    "logistic regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)),
    "Gaussian naive Bayes": GaussianNB(),
    "random forest": RandomForestClassifier(n_estimators=200, random_state=0),
    "boosted trees": GradientBoostingClassifier(n_estimators=300, max_depth=4, random_state=0),
}
print(f"{'model':>21} {'calibrated by':>14} {'ROC AUC':>8} {'Brier':>7} {'log loss':>9} {'ECE':>7}")
for name, model in models.items():
    model.fit(X_train, y_train)
    score_cal = model.predict_proba(X_cal)[:, 1]
    score_test = model.predict_proba(X_test)[:, 1]
    platt = LogisticRegression(alpha=1e-10, max_iter=10000).fit(score_cal.reshape(-1, 1), y_cal)
    isotonic = IsotonicRegression(y_min=0, y_max=1, out_of_bounds="clip").fit(score_cal, y_cal)
    versions = {
        "nothing": score_test,
        "Platt": platt.predict_proba(score_test.reshape(-1, 1))[:, 1],
        "isotonic": isotonic.predict(score_test),
    }
    for how, p in versions.items():
        p = np.clip(p, 1e-6, 1 - 1e-6)
        print(f"{name:>21} {how:>14} {roc_auc_score(y_test, p):>8.3f} {brier_score_loss(y_test, p):>7.4f} {log_loss(y_test, p):>9.4f} {ece(p, y_test):>7.4f}")
    print()
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, NumPy 2.5.5):**

```text
scikit-learn 1.10.0
150 to train on, 146 to calibrate on, 146 to test on; 50.5% positive

                model  calibrated by  ROC AUC   Brier  log loss     ECE
  logistic regression        nothing    0.855  0.1553    0.4674  0.0875
  logistic regression          Platt    0.855  0.1575    0.4811  0.0601
  logistic regression       isotonic    0.847  0.1673    0.4930  0.0985

 Gaussian naive Bayes        nothing    0.841  0.1992    0.6941  0.1763
 Gaussian naive Bayes          Platt    0.841  0.1777    0.5381  0.0503
 Gaussian naive Bayes       isotonic    0.817  0.1786    0.5351  0.0665

        random forest        nothing    0.834  0.1661    0.4990  0.0425
        random forest          Platt    0.834  0.1691    0.5128  0.0585
        random forest       isotonic    0.822  0.1788    0.7511  0.0534

        boosted trees        nothing    0.777  0.2620    1.3756  0.2578
        boosted trees          Platt    0.777  0.2070    0.6045  0.0733
        boosted trees       isotonic    0.769  0.1964    0.5643  0.0598
```

![Four small reliability diagrams for the diabetes progression question. Expected calibration error with 10 equal-width bins: logistic regression 0.0875; naive Bayes 0.1763; random forest 0.0425; boosted trees 0.2578. Naive Bayes and boosted trees are pushed towards 0 and 1 and lie well off the diagonal; the forest stays close.](images/reliability-four-models.svg)

*Reliability of the raw probabilities of four models on the same 146 test patients (Workflow 4).*

- **Boosted trees and naive Bayes are the over-confident ones:** raw ECE 0.2578 and 0.1763, log loss 1.3756 and 0.6941. Platt scaling takes boosted trees to ECE 0.0733 and log loss 0.6045, isotonic regression to 0.0598 and 0.5643; the Brier score goes from 0.2620 to 0.2070 and 0.1964.
- **Platt scaling does not change the ranking at all:** the ROC AUC is 0.777 before and after for boosted trees, and 0.841 for naive Bayes. Isotonic regression lowers it (0.769 and 0.817) because it gives equal probabilities to groups of patients.
- **Repairing a model that was already close can make it worse.** Logistic regression has ECE 0.0875 raw and 0.0601 after Platt scaling, but its Brier score goes from 0.1553 to 0.1575 and its log loss from 0.4674 to 0.4811. The random forest is best raw (ECE 0.0425, log loss 0.4990); isotonic regression takes its log loss to 0.7511, because with 146 patients the staircase has steps of exactly 0 or 1.
- **The best probabilities in the table are the raw ones of logistic regression** (log loss 0.4674), a model fitted by minimising log loss, as section 2 says.
- **Small differences mean little here.** With 146 test patients, ECEs of 0.04 to 0.06 cannot be told apart; Workflow 5 measures why.

### Workflow 5: How Much of an ECE Is Noise?

If a model's probabilities were exactly right, the ECE measured on 146 patients would still not be zero: some bins would hold more positives than their mean prediction and some fewer, by chance. The program draws the labels again from the Platt-calibrated probabilities of naive Bayes 2,000 times and measures the ECE each time, for several numbers of bins.

```python
"""How much of an expected calibration error is just noise? The same 146 test patients as before. If the calibrated probabilities were exactly right, the labels
would be drawn from them; so draw the labels again from the Platt-calibrated naive Bayes probabilities 2,000 times and measure the ECE each time. That is the ECE of
a model that is calibrated by construction, on a test set of this size."""
import numpy as np
from sklearn.datasets import load_diabetes
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import GaussianNB

X, progression = load_diabetes(return_X_y=True, scaled=False)
y = (progression >= 140).astype(int)
X_train, X_rest, y_train, y_rest = train_test_split(X, y, test_size=0.66, random_state=3, stratify=y)
X_cal, X_test, y_cal, y_test = train_test_split(X_rest, y_rest, test_size=0.5, random_state=3, stratify=y_rest)
bayes = GaussianNB().fit(X_train, y_train)
score_cal, score_test = bayes.predict_proba(X_cal)[:, 1], bayes.predict_proba(X_test)[:, 1]
platt = LogisticRegression(alpha=1e-10, max_iter=10000).fit(score_cal.reshape(-1, 1), y_cal)
p = platt.predict_proba(score_test.reshape(-1, 1))[:, 1]


def ece(prob, label, bins):
    index = np.minimum((prob * bins).astype(int), bins - 1)
    return sum((index == b).mean() * abs(prob[index == b].mean() - label[index == b].mean()) for b in range(bins) if (index == b).any())


rng = np.random.default_rng(0)
print(f"{len(y_test)} test patients; Platt-calibrated naive Bayes; 2,000 redraws of the labels from its own probabilities")
print(f"{'bins':>5} {'measured ECE':>13} {'calibrated by construction: mean':>33} {'5th to 95th percentile':>24}")
for bins in (3, 5, 10, 15, 20):
    simulated = np.array([ece(p, (rng.random(len(p)) < p).astype(int), bins) for _ in range(2000)])
    low, high = np.percentile(simulated, [5, 95])
    print(f"{bins:>5} {ece(p, y_test, bins):>13.4f} {simulated.mean():>33.4f} {low:>11.4f} to {high:<9.4f}")
print()
print("same, with 1,000 test patients (the 146 scores repeated about 7 times, labels redrawn each time):")
big = np.tile(p, 7)[:1000]
for bins in (5, 10, 20):
    simulated = np.array([ece(big, (rng.random(len(big)) < big).astype(int), bins) for _ in range(500)])
    print(f"{bins:>5} bins: mean ECE of a calibrated model {simulated.mean():.4f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0, NumPy 2.5.5):**

```text
146 test patients; Platt-calibrated naive Bayes; 2,000 redraws of the labels from its own probabilities
 bins  measured ECE  calibrated by construction: mean   5th to 95th percentile
    3        0.0409                            0.0494      0.0187 to 0.0871   
    5        0.0292                            0.0470      0.0156 to 0.0877   
   10        0.0503                            0.0639      0.0315 to 0.1034   
   15        0.0889                            0.0749      0.0408 to 0.1151   
   20        0.1017                            0.0877      0.0548 to 0.1240   

same, with 1,000 test patients (the 146 scores repeated about 7 times, labels redrawn each time):
    5 bins: mean ECE of a calibrated model 0.0182
   10 bins: mean ECE of a calibrated model 0.0239
   20 bins: mean ECE of a calibrated model 0.0332
```

![ECE against the number of bins on 146 test patients. Raw naive Bayes: 0.164, 0.176, 0.176, 0.188, 0.186 for 3, 5, 10, 15 and 20 bins. Platt-calibrated: 0.041, 0.029, 0.050, 0.089, 0.102. A model calibrated by construction has a mean ECE of 0.049, 0.047, 0.064, 0.075, 0.088, so the calibrated model sits inside that noise at every number of bins while the raw model is far above it.](images/ece-noise-floor.svg)

*The measured ECE and the noise floor of a model that is calibrated by construction (Workflow 5).*

- **A perfectly calibrated model measures an ECE of 0.0639 on average with 10 bins** (5th to 95th percentile 0.0315 to 0.1034), and 0.0877 with 20 bins. The measured 0.0503 of the Platt-calibrated model is below that average: no evidence of any miscalibration left.
- **The raw naive Bayes is outside the noise:** 0.1763 with 10 bins is above the 95th percentile (0.1034). The repair was needed, and the lab's noise floor shows the same.
- **The floor grows with the number of bins and falls with the number of patients.** With 1,000 test patients (the 146 predictions repeated about seven times, the labels drawn again) the mean ECE of a calibrated model is 0.0182 with 5 bins, 0.0239 with 10 and 0.0332 with 20.
- **So report the ECE with its bins and its sample size,** and compare two ECEs only when their difference is larger than this noise. A pair of 0.050 and 0.060 on 146 patients is not a difference.

### Workflow 6: Error Analysis With Intervals

Section 4 found a slice at a coin flip because it held about 200 patients and the error rate was 0.543. The same analysis on a real model with smaller slices needs the uncertainty of each rate. The program predicts every one of the 442 diabetes patients with 5-fold cross-validation (so each is predicted by a model that did not see them), cuts the patients by sex, age and body-mass index, and gives each slice's error rate with a 95% Wilson interval. It then deals the same mistakes out at random 2,000 times to see how large a gap between the best and the worst of eight slices chance alone produces.

```python
"""Slices with their uncertainty. The diabetes data (442 patients), 'progression at least 140', a logistic regression whose predictions for every patient come from
5-fold cross-validation (so every patient is predicted by a model that did not see them). Error rate by sex, by age band and by body-mass index band, each with a
95% Wilson interval, and the bootstrap chance that the 'worst' slice is only the worst by luck."""
import numpy as np
from scipy.stats import binomtest
from sklearn.datasets import load_diabetes
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, progression = load_diabetes(return_X_y=True, scaled=False)
y = (progression >= 140).astype(int)
model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000))
p = cross_val_predict(model, X, y, cv=StratifiedKFold(5, shuffle=True, random_state=0), method="predict_proba")[:, 1]
wrong = ((p >= 0.5).astype(int) != y)
print(f"{len(y)} patients, {int(wrong.sum())} mistakes, error rate {wrong.mean():.3f} (columns: age, sex, bmi, bp, s1 to s6; sex is coded 1 and 2)\n")

age, sex, bmi = X[:, 0], X[:, 1], X[:, 2]
slices = {
    "sex 1": sex == 1,
    "sex 2": sex == 2,
    "age under 40": age < 40,
    "age 40 to 55": (age >= 40) & (age < 55),
    "age 55 and over": age >= 55,
    "bmi under 23": bmi < 23,
    "bmi 23 to 28": (bmi >= 23) & (bmi < 28),
    "bmi 28 and over": bmi >= 28,
}
print(f"{'slice':>16} {'n':>4} {'mistakes':>9} {'error rate':>11} {'95% interval':>16}")
rates = {}
for name, mask in slices.items():
    k, n = int(wrong[mask].sum()), int(mask.sum())
    ci = binomtest(k, n).proportion_ci(confidence_level=0.95, method="wilson")
    rates[name] = k / n
    print(f"{name:>16} {n:>4} {k:>9} {k / n:>11.3f} {ci.low:>8.3f} to {ci.high:.3f}")
worst = max(rates, key=rates.get)
best = min(rates, key=rates.get)
print(f"\nhighest error rate: {worst} ({rates[worst]:.3f}); lowest: {best} ({rates[best]:.3f})")

rng = np.random.default_rng(1)
masks = list(slices.values())
count = 0
for _ in range(2000):
    shuffled = rng.permutation(wrong)  # the same mistakes dealt out at random: no slice is really worse
    count += max(shuffled[m].mean() for m in masks) - min(shuffled[m].mean() for m in masks) >= rates[worst] - rates[best]
print(f"if the {int(wrong.sum())} mistakes were dealt out at random, a gap between the best and worst of these 8 slices at least that large happens in {count / 2000:.1%} of 2,000 shuffles")

ci = binomtest(8, 20).proportion_ci(confidence_level=0.95, method="wilson")
print()
print(f"for scale: a slice of 20 patients with 8 mistakes (error rate 0.400) has a 95% interval of {ci.low:.3f} to {ci.high:.3f}")
```

**Observed output (Python 3.13.14, SciPy 1.18.1, scikit-learn 1.10.0):**

```text
442 patients, 111 mistakes, error rate 0.251 (columns: age, sex, bmi, bp, s1 to s6; sex is coded 1 and 2)

           slice    n  mistakes  error rate     95% interval
           sex 1  235        66       0.281    0.227 to 0.341
           sex 2  207        45       0.217    0.167 to 0.278
    age under 40  117        35       0.299    0.224 to 0.387
    age 40 to 55  170        36       0.212    0.157 to 0.279
 age 55 and over  155        40       0.258    0.196 to 0.332
    bmi under 23  101        20       0.198    0.132 to 0.286
    bmi 23 to 28  197        57       0.289    0.231 to 0.356
 bmi 28 and over  144        34       0.236    0.174 to 0.312

highest error rate: age under 40 (0.299); lowest: bmi under 23 (0.198)
if the 111 mistakes were dealt out at random, a gap between the best and worst of these 8 slices at least that large happens in 27.8% of 2,000 shuffles

for scale: a slice of 20 patients with 8 mistakes (error rate 0.400) has a 95% interval of 0.219 to 0.613
```

![Error rate of a logistic regression in eight slices of the diabetes data with 95 percent intervals. Overall 0.251. The highest slice is age under 40 at 0.299 and the lowest is bmi under 23 at 0.198, but every interval is wide and overlaps the overall rate.](images/slices-with-intervals.svg)

*Error rate by slice with 95% Wilson intervals (Workflow 6).*

- **The overall error rate is 0.251** (111 mistakes in 442 patients). The highest slice is age under 40 (0.299) and the lowest is body-mass index under 23 (0.198).
- **Every one of the eight intervals contains the overall rate.** The widest, for the 117 patients under 40, runs from 0.224 to 0.387.
- **Chance alone produces a gap this large between the best and worst of eight slices in 27.8% of the shuffles.** The best-versus-worst gap here is a lead to collect more data on, not a finding. The segment of section 4 differed by 0.543 against 0.214 and 0.280 on about 200 patients each, a gap no shuffle would give.
- **Small slices need wide intervals:** 8 mistakes among 20 patients (0.400) has an interval of 0.219 to 0.613.

---

## 6. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **Read a reliability table.** In the program's output, in which bins are the raw scores over-confident and in which under-confident? What does the sign of the gap tell you?
2. **Platt by hand.** With a = 2.313 and b = -1.025, what calibrated probability does a raw score of 0.99 get, and a raw score of 0.01? Compare with the shares of positives in the top and bottom bins.
3. **Break isotonic.** Change the program's calibration set to 50 examples (the first 50 rows) and rerun. What happens to the number of steps and to the test log loss of isotonic regression compared with Platt?
4. **Slice your own model.** For any classifier you have, list three slices you would check that are not columns in the training data, and say how you would compute each.
5. **Is it calibrated, or is it noise?** On 146 test patients a Platt-calibrated model measures an ECE of 0.050 with 10 bins. A colleague says calibration "worked" because the raw model measured 0.176. What do you check before agreeing, and what do Workflow 5's numbers say?
6. **A small slice.** A slice of 20 patients has 8 mistakes (0.400) while the overall error rate is 0.251. Can you say the slice is worse?

<details><summary>Answers</summary>

1. Where the gap is negative (the bottom bins, 0.0 to 0.5 apart from small noise) the scores are lower than the real share of positives: those predictions of "very unlikely" are too sure. Where it is positive (from 0.6 up) the scores are higher than reality: the "very likely" predictions are too sure. Negative at the bottom and positive at the top is the signature of an over-confident model.
2. Platt maps 0.99 to sigmoid(2.313 x 0.99 - 1.025) = sigmoid(1.265), about **0.78**, and 0.01 to sigmoid(-1.002), about **0.27**. The raw top and bottom bins had 74.5% and 27.9% positives, so the calibrated values are close to what actually happens.
3. Expect a staircase with only a few steps, each fitted to the noise of a handful of examples, and a test log loss worse than Platt's. Workflow 2 measured the effect over 40 repeats: 0.81 for isotonic against 0.53 for the sigmoid at 50 examples. Use the sigmoid when the calibration set is small.
4. Examples: the source or device of the input; the time period (before and after a product change); a property you can compute, such as length of a text or brightness of an image; a user group defined by behaviour (new or returning). Compute each as a column on the held-out predictions and report the error rate and the share of errors per slice, as Workflow 3 does.
5. Compare 0.050 with the noise floor: a model calibrated by construction measures 0.0639 on average with 10 bins (5th to 95th percentile 0.0315 to 0.1034), so 0.050 is inside the noise and the model cannot be told from a perfect one. The raw 0.1763 is above the 95th percentile, so the repair was needed. Also check the number of bins and the number of patients: with 20 bins the same predictions measure 0.1017.
6. No. The 95% interval of 8 in 20 is 0.219 to 0.613, which contains 0.251. A slice that small would need an error rate far above that, or many more patients, before the gap is more than chance.

</details>

### Independent Challenge

An illustrative scenario (invented for this exercise, not a reported case): a loan model outputs "probability of default", and the business sets interest rates from it. The model was trained two years ago, it ranks well (ROC AUC 0.82 on last month's data), but the finance team says defaults are running at half the predicted rate. Diagnose, fix and design the monitoring.

<details><summary>Architectural Discussion</summary>

**Diagnosis.** Ranking is fine (AUC), the probabilities are not: the model is over-predicting defaults, a calibration problem. The likely cause is a change in the base rate (the economy, a new customer mix, tighter approval rules), which shifts every probability without changing the order. Confirm with a reliability table on the most recent months whose outcomes are known.

**Fix.** Recalibrate on recent, held-out, matured loans: Platt scaling if there are a few hundred defaults, isotonic if there are thousands; leave the ranking model alone if its AUC is stable. Account for label delay: a loan's default is known only months later, so the calibration set must use loans old enough to have an outcome.

**Error analysis.** Slice the calibration gap by segment (product, region, income band, channel). If one segment drives the gap, a per-segment calibration or a segment feature may be needed; check that pricing is not systematically unfair to a group.

**Monitoring.** Track predicted against observed default rates per month and per segment as outcomes mature, the ECE on matured loans, and the base rate; alert when the gap exceeds a tolerance agreed with finance; recalibrate on a schedule.

</details>

---

## 7. Common Mistakes and Troubleshooting

- **Treating a score as a probability without checking.** Draw the reliability table on held-out data.
- **Calibrating on the training data.** The training predictions are over-confident; use a separate set or out-of-fold predictions.
- **Isotonic regression on a small set.** It overfits below roughly a thousand examples (Workflow 2).
- **Judging calibration by the Brier score alone.** It mixes calibration and discrimination; add the ECE and a reliability table.
- **Assuming calibration survives a change in the base rate.** It does not; recalibrate.
- **Expecting calibration to improve ranking.** It is monotone: the order, and so ROC AUC, stays nearly the same.
- **Stopping at the overall metric.** Slice the errors; a segment can be at chance behind a good average.
- **Ignoring the most confident mistakes.** They are where wrong labels and blind spots are found fastest.

---

## 8. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Your model's predictions of 0.9 are right only 70% of the time. What do you do, and what do you not do?</strong></summary>

Fit a calibrator (Platt for a small set, isotonic for a large one) on held-out predictions and re-check the reliability table and ECE on a separate test set. Do not retrain or retune the model just for this: calibration is a cheap, separate step and leaves the ranking unchanged. If the gap appeared recently, look for a change in the base rate.

</details>

<details><summary><strong>Checkpoint 2: Accuracy is 0.92 overall, but a customer complains that the model is always wrong for people like them. How do you check?</strong></summary>

Slice the held-out errors by the attributes that describe that group (and nearby proxies), compute the error rate and the share of errors per slice, and compare with the overall rate. A slice with a much higher error rate is a hidden-stratification failure; report it, and decide between more data from that group, a feature that captures it, or a separate treatment.

</details>

<details><summary><strong>Checkpoint 3: After isotonic calibration on 200 examples, the test log loss got worse. Why?</strong></summary>

Isotonic regression is flexible and overfits small calibration sets: its staircase follows the noise of 200 examples. Use Platt scaling, collect more calibration data, or calibrate with cross-validation over a larger pool (Workflow 2: sigmoid wins below about 500 examples here).

</details>

### Checkpoint Quiz

1. What does it mean for a classifier to be calibrated?
2. Why can a model have an excellent ROC AUC and poor calibration?
3. When would you choose Platt scaling over isotonic regression?
4. Why must the calibrator be fitted on data the model did not train on?
5. What did slicing the errors by segment reveal in the program, and why could the overall accuracy not show it?

<details><summary>Answers</summary>

1. Among the cases given a predicted probability q, the share that are really positive is about q, for every q: 0.8 means about 80%.
2. ROC AUC depends only on the order of the scores; calibration depends on their values. Any monotone distortion (stretching scores towards 0 and 1, for instance) keeps the order and the AUC while ruining the probabilities.
3. With a small calibration set (up to a few hundred examples) or an S-shaped distortion, because it has only two parameters; isotonic needs roughly a thousand examples or more, then it can fix any monotone distortion.
4. On its own training data a model is more confident (and more often right) than on new data, so a calibrator fitted there would learn the wrong mapping; held-out or out-of-fold predictions show the model as it will behave.
5. That segment 2, 34.7% of the customers, had an error rate of 0.543 (a coin flip) and caused 54.1% of the errors. The overall error of 0.348 averages it with two segments at 0.214 and 0.280, so it looks like a mediocre model everywhere rather than a useless one for a third of the customers.

</details>

---

## 9. Interview Practice

> [!interview]
> Your model's probabilities are used to price insurance. How do you make sure they mean what they say?

<details><summary>What a strong answer covers</summary>

- Check calibration on held-out data with a reliability table and ECE, not only AUC.
- Calibrate with Platt or isotonic (by data size) on data the model did not train on; validate on a separate set.
- Recheck when the base rate or the population changes; account for delayed outcomes.
- Slice the calibration by segment and check for systematic over- or under-pricing of a group.

</details>

> [!interview]
> A model's accuracy has plateaued. How do you decide what to work on next?

<details><summary>What a strong answer covers</summary>

- Error analysis: confusion pairs and their share, per-class recall, slices including properties that are not columns, and the most confident mistakes.
- Inspect examples to separate wrong labels from blind spots.
- Turn the largest bucket into an action (data, a feature, a relabel, a rule) and measure the change on the same slices.
- Mention that a good average can hide a failing subset (hidden stratification).

</details>

---

## Further Reading and Sources

- [scikit-learn: Probability calibration](https://scikit-learn.org/stable/modules/calibration.html) — the definition of calibration, reliability diagrams, Platt and isotonic methods and the guidance quoted above.
- [Guo, Pleiss, Sun and Weinberger, "On Calibration of Modern Neural Networks" (ICML 2017; arXiv 1706.04599)](https://arxiv.org/abs/1706.04599) — modern networks are poorly calibrated; temperature scaling.
- [Oakden-Rayner, Dunnmon, Carneiro and Ré, "Hidden Stratification Causes Clinically Meaningful Failures in Machine Learning for Medical Imaging" (arXiv 1909.12475)](https://arxiv.org/abs/1909.12475) — failures on unidentified subsets behind high overall performance.
- [scikit-learn: `CalibratedClassifierCV`](https://scikit-learn.org/stable/modules/generated/sklearn.calibration.CalibratedClassifierCV.html) — calibration with cross-validation, as used in Workflow 1.
- [Niculescu-Mizil and Caruana, "Predicting Good Probabilities With Supervised Learning" (ICML 2005)](https://www.cs.cornell.edu/~alexn/papers/calibration.icml05.crc.rev3.pdf) — compares Platt scaling and isotonic regression on boosted trees, SVMs, naive Bayes and other learners.
- [Naeini, Cooper and Hauskrecht, "Obtaining Well Calibrated Probabilities Using Bayesian Binning" (AAAI 2015)](https://ojs.aaai.org/index.php/AAAI/article/view/9602) — the expected calibration error as used here.
- [scikit-learn: `IsotonicRegression`](https://scikit-learn.org/stable/modules/generated/sklearn.isotonic.IsotonicRegression.html) and [`brier_score_loss`](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.brier_score_loss.html) — the calibrator and the score used in Workflow 4.
- [SciPy: `BinomTestResult.proportion_ci`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats._result_classes.BinomTestResult.proportion_ci.html) — the Wilson interval of Workflow 6.
- Data: the [diabetes data set of scikit-learn](https://scikit-learn.org/stable/datasets/toy_dataset.html) (442 patients; Efron, Hastie, Johnstone and Tibshirani, ["Least Angle Regression"](https://hastie.su.domains/Papers/LARS/LeastAngle_2002.pdf), Annals of Statistics, 2004; the [original table](https://www4.stat.ncsu.edu/~boos/var.select/diabetes.html)) and the [handwritten digits](https://archive.ics.uci.edu/dataset/80/optical+recognition+of+handwritten+digits) (UCI, as shipped by scikit-learn) of Workflows 1 and 3.

## Cheat Sheet

> [!cheatsheet] Calibration and error analysis
> ### The moves
> - `CalibratedClassifierCV(model, method="sigmoid", cv=5)` fits Platt scaling on out-of-fold scores.
> - `method="isotonic"` fits a monotone staircase instead.
> - `brier_score_loss(y, p)` and `log_loss(y, p)` score the probabilities.
> - A reliability table: bin the predictions, compare mean score with share positive.
> - `binomtest(k, n).proportion_ci(method="wilson")` gives an error rate with its interval.
>
> ### Decide
> - Under about 500 calibration examples, Platt; from about 1,000, isotonic.
> - Fit the calibrator on data the model did not train on, then test on a third set.
> - Compare two ECEs only if they differ by more than the noise floor.
> - Calibration and the decision threshold are separate choices.
>
> ### Numbers worth remembering
> - Naive Bayes ECE 0.1763 raw, 0.0503 after Platt (146 test patients, 10 bins).
> - A perfectly calibrated model measures ECE 0.0639 on 146 patients, 0.0239 on 1,000 (10 bins).
> - Isotonic log loss at 50 calibration examples: 0.8096; Platt: 0.5340.
> - 8 mistakes in 20 patients: 95% interval 0.219 to 0.613.
> - Chance gives a best-to-worst gap this large across 8 slices in 27.8% of shuffles.
>
> ### Traps
> - The same predictions gave ECE 0.029 with 5 bins and 0.102 with 20.
> - Repairing logistic regression raised its log loss from 0.4674 to 0.4811.
> - Isotonic on 30 patients hands out exactly 0 and 1.
> - Slice error rates of 0.198 to 0.299 were all inside the overall interval.
>
> ### Before you ship
> - [ ] Reliability table on held-out data, with the bins and n stated.
> - [ ] Calibrator fitted on a separate set, not the training predictions.
> - [ ] ECE compared with its noise floor.
> - [ ] Error rate per slice with an interval.
> - [ ] Most confident mistakes inspected.

## Next

Continue to **[Module 07: Capstone: End-to-End Baseline ML Pipeline](../07-capstone-end-to-end-baseline-pipeline/README.md)**, where every step of this track comes together in one pipeline you build and defend.
