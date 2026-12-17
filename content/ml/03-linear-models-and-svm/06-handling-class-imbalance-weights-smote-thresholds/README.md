# Module 06: Handling Class Imbalance: Weights, Resampling, and Threshold Tuning

> **Prerequisites:** [Track 03, Module 05: Multiclass Classification: Softmax and One-vs-Rest](../05-multiclass-softmax-and-one-vs-rest/README.md)  
> **Estimated Time:** 90-110 minutes with the lab and the programs  
> **Target Audience:** Machine learning engineers and backend engineers building classifiers for rare events: fraud, abuse, failures, intrusions.
>
> [!TIP]
> **The Golden Rule of Class Imbalance:** Imbalance is a problem of measurement and of decisions before it is a problem of training. Judge a rare-event model by precision and recall (or average precision), not accuracy; choose the decision threshold from what each kind of mistake costs; and treat class weights and resampling as options to test, not as fixes: on the data of this module they changed the probabilities a great deal and the ranking not at all.

---

## Why This Matters

In most production problems the event you care about is rare. In the credit-card transactions used throughout this module (Dal Pozzolo et al., 284,807 transactions from two days of September 2013 by European cardholders) 492 are fraud: 0.173%. A model that never says "fraud" is right on 284,315 of them, an accuracy of 0.99827, and catches none.

**What the research says about the usual fixes.** Van den Goorbergh and colleagues (JAMIA, 2022, "The harm of class imbalance corrections for risk prediction models") studied random undersampling, random oversampling and SMOTE with logistic regression, by simulation and on an ovarian-cancer prediction problem. They report that these methods "yielded poorly calibrated models: the probability to belong to the minority class was strongly overestimated" and "did not result in higher areas under the ROC curve" than models developed without correction; that correction "improved the balance between sensitivity and specificity, [but] similar results were obtained by shifting the probability threshold instead"; and they conclude that "outcome imbalance is not a problem in itself, imbalance correction may even worsen model performance."

**What the same experiment gives on fraud data.** The module repeats the comparison on the credit-card data, with logistic regression, over five random splits. Class weights, random oversampling and SMOTE all multiplied the mean predicted fraud probability by about 46 (the true rate is 0.17%); random undersampling by 53. Average precision, which depends only on the ranking, did not improve: 0.775 for the plain model, 0.750, 0.750 and 0.752 for the three, and 0.462 for undersampling, which throws away 99.8% of the legitimate rows. At the default threshold 0.5 the plain model had precision 0.874 and recall 0.640, the weighted, oversampled and SMOTE ones precision near 0.06 and recall 0.92. Choosing the threshold on a separate validation set (the best F1) gave F1 0.785 for the plain model and 0.812 for the three corrected ones: the metrics disagree on whether the corrections helped, so this module reports both and does not claim a winner. What is clear is what a threshold costs: with an assumed review cost of 5 and the amount of every missed fraud as its cost, flagging at 0.5 cost 5,589 on the test rows, the threshold picked from the costs 3,721, and flagging nothing 12,837.

In this module you do the arithmetic of a rare class by hand, fit weighted and unweighted logistic regressions on real fraud scores, compare weights, undersampling, oversampling and SMOTE on five splits, repair the probabilities they distort, choose a threshold from costs, and see what happens when you resample before you split.

---

## Build It Up: From Accuracy to a Threshold You Can Defend

### By Hand: What 99.8% Accurate Means

Real data: the credit-card transactions above. A plain logistic regression, trained on 60% of them and tested on 56,962 held-out transactions (99 frauds), flags transactions whose predicted fraud probability reaches a threshold. At three thresholds it flags 63, 91 and 129 transactions, and of those flagged 57, 75 and 81 are really fraud.

| threshold | flagged | of which fraud |
| ---: | ---: | ---: |
| 0.5 | 63 | 57 |
| 0.1 | 91 | 75 |
| 0.02 | 129 | 81 |

For each row work out the false alarms, the missed frauds, the accuracy, the precision and the recall. Then compare the accuracy with that of a model that never flags anything, which is right on 56,863 of the 56,962.

**Pause here.** Which threshold would you choose, and what would you need to know to decide?

<details><summary>Check your answer</summary>

At 0.5: false alarms $63 - 57 = 6$, missed frauds $99 - 57 = 42$, precision $57/63 = 0.905$, recall $57/99 = 0.576$, accuracy 0.99916. At 0.1: 16 false alarms, 24 missed, precision 0.824, recall 0.758, accuracy 0.99930. At 0.02: 48 false alarms, 18 missed, precision 0.628, recall 0.818, accuracy 0.99884. The never-flag model has accuracy 0.99826, so the best row beats it by 0.00104: accuracy cannot tell these models from doing nothing. Which threshold is best depends on what a false alarm costs against a missed fraud, which the table does not say: that is the question the rest of the module answers. Program 1 does this arithmetic.

</details>

### The Slow Way: Train on the Raw Data and Hope

Fitting a logistic regression to the raw rows, and calling `predict`, is the slow way to find out the model is wrong in a quiet way: it applies the threshold 0.5, which is right only when the two kinds of mistake cost the same and the probabilities are right. On the test rows it flags 63 transactions and misses 42 of the 99 frauds (Program 1).

### One Change at a Time

1. **Measure the right thing.** Report precision, recall and average precision, with the confusion counts, not accuracy.
2. **Move the threshold.** It costs nothing: the model is unchanged. Program 1 shows three thresholds; Workflow 3 picks one from costs.
3. **Weight the rare class.** Every fraud counts $w$ times in the loss. Program 2 fits a logistic regression with and without a weight on 300 real transactions and shows what the weight does to the fitted line.
4. **Resample.** Undersample the majority, oversample the minority, or make synthetic minority rows (SMOTE). Workflow 1 measures all of them against the plain model on five splits.
5. **Repair the probabilities** the changes above distort (Workflow 2) and **choose the threshold from costs** (Workflow 3).
6. **Resample inside the training fold only.** Workflow 4 shows the score you report when you resample first.

Programs 1 and 2 use the standard library only, so you can run them here.

```python
"""The arithmetic of a rare class, from real counts. Data: the 284,807 credit-card transactions of Dal Pozzolo et al. (ULB, via OpenML), 492 of them fraud.
The confusion counts are those of Workflow 3: logistic regression on the 56,962 test transactions of one split (99 frauds), at three thresholds. Standard library only."""
N, FRAUD = 284_807, 492
print(f"base rate: {FRAUD}/{N:,} = {FRAUD / N:.5f}")
print(f"a model that never says 'fraud' is right on {N - FRAUD:,} of {N:,} transactions: accuracy {(N - FRAUD) / N:.5f}, recall 0\n")

TEST, POSITIVES = 56_962, 99
best_gap = 0.0
print(f"{'threshold':>10}{'TP':>5}{'FP':>5}{'FN':>5}{'TN':>8}{'accuracy':>10}{'precision':>10}{'recall':>8}{'F1':>7}")
for thr, flagged, caught in [(0.5, 63, 57), (0.1, 91, 75), (0.02, 129, 81)]:
    tp, fp = caught, flagged - caught
    fn, tn = POSITIVES - tp, TEST - POSITIVES - fp
    precision, recall = tp / (tp + fp), tp / (tp + fn)
    best_gap = max(best_gap, (tp + tn) / TEST - (TEST - POSITIVES) / TEST)
    print(f"{thr:>10}{tp:>5}{fp:>5}{fn:>5}{tn:>8}{(tp + tn) / TEST:>10.5f}{precision:>10.3f}{recall:>8.3f}{2 * precision * recall / (precision + recall):>7.3f}")
print(f"(the never-fraud model scores {(TEST - POSITIVES) / TEST:.5f} on these rows: the best row beats it on accuracy by {best_gap:.5f})\n")

# The 'balanced' class weights of scikit-learn: w_k = n / (2 * n_k). Training rows of that split:
n0, n1 = 170_589, 295
n = n0 + n1
w0, w1 = n / (2 * n0), n / (2 * n1)
print(f"balanced weights on {n0:,} legitimate and {n1} fraud training rows: w0 = {w0:.4f}, w1 = {w1:.2f}; total weight {n0 * w0:,.1f} against {n1 * w1:,.1f}")
print(f"a fraud counts {w1 / w0:.1f} times as much as a legitimate transaction\n")

# Weighting the minority class by w multiplies the odds the model reports by w, so "flag when the weighted probability reaches 0.5" means
# "flag when the real probability reaches 1 / (1 + w)" for a model that was calibrated to begin with.
print(f"{'weight w':>9}{'equivalent threshold 1/(1+w)':>30}{'a real p of 0.01 is reported as':>34}")
for w in [1, 10, 100, w1 / w0]:
    p = 0.01
    reported = w * p / (w * p + 1 - p)
    print(f"{w:>9.1f}{1 / (1 + w):>30.5f}{reported:>34.4f}")
```

Output:

```text
base rate: 492/284,807 = 0.00173
a model that never says 'fraud' is right on 284,315 of 284,807 transactions: accuracy 0.99827, recall 0

 threshold   TP   FP   FN      TN  accuracy precision  recall     F1
       0.5   57    6   42   56857   0.99916     0.905   0.576  0.704
       0.1   75   16   24   56847   0.99930     0.824   0.758  0.789
      0.02   81   48   18   56815   0.99884     0.628   0.818  0.711
(the never-fraud model scores 0.99826 on these rows: the best row beats it on accuracy by 0.00104)

balanced weights on 170,589 legitimate and 295 fraud training rows: w0 = 0.5009, w1 = 289.63; total weight 85,442.0 against 85,442.0
a fraud counts 578.3 times as much as a legitimate transaction

 weight w  equivalent threshold 1/(1+w)   a real p of 0.01 is reported as
      1.0                       0.50000                            0.0100
     10.0                       0.09091                            0.0917
    100.0                       0.00990                            0.5025
    578.3                       0.00173                            0.8538
```

Read the output. The three rows have accuracies within 0.0005 of each other and the best of them beats the never-flag model by 0.00104, yet their precision runs from 0.905 to 0.628 and their recall from 0.576 to 0.818: accuracy hides exactly the numbers that differ. The "balanced" weights of scikit-learn make a fraud count 578.3 times as much as a legitimate transaction, and the last table is the equivalence this module keeps using: weighting the rare class by $w$ multiplies the odds the model reports by about $w$, so "flag when the weighted probability reaches 0.5" is "flag when the real probability reaches $1/(1 + w)$" for a model that was calibrated to begin with.

```python
"""What a class weight does, on real numbers. Data: feature V4 of the credit-card transactions (Dal Pozzolo et al., ULB, via OpenML; V4 is one of the
anonymised principal components), for a random sample of 30 of the 492 frauds and 270 of the 284,315 legitimate transactions. The sample is 10% fraud,
not 0.17%, so the program stays small. Logistic regression of fraud on V4 by gradient descent, with and without a weight on the frauds. Standard library only."""
import math

FRAUD = [float(v) for v in """7.47 3.13 1.92 1.73 2.68 4.51 3.86 6.84 5.52 2.63 2.20 7.96 5.66 2.82 2.99 7.74 5.46 2.89 8.93 -0.59 6.23 2.42 6.80 -0.15 5.45 0.22 -1.26 3.58 2.18
6.50""".split()]
LEGIT = [float(v) for v in """-0.39 1.02 1.07 4.26 -0.61 -0.55 0.56 -1.63 -1.56 0.05 0.52 -0.29 0.31 -0.91 -0.23 -0.41 -2.44 1.19 -0.46 1.36 0.88 -0.75 0.35 0.44 -0.36 -0.61 0.33
0.27 -0.90 -1.91 -1.72 4.58 2.12 -1.30 2.65 -0.28 1.42 -2.14 -1.52 -1.30 1.84 -0.10 -0.97 1.14 -0.70 -0.67 -0.82 -2.13 -0.41 0.44 1.65 -1.13 0.90
-1.20 -1.64 1.44 0.79 0.35 -1.81 -0.44 -1.19 0.42 1.22 0.68 0.71 -2.25 0.37 -0.72 1.12 -1.10 0.47 0.92 1.24 2.42 0.15 -1.32 -1.63 1.13 0.64 -0.95
-0.54 0.40 -0.26 -0.49 -1.86 0.20 -2.16 0.46 3.60 1.63 0.77 0.17 -0.73 -0.72 -1.60 0.64 -0.31 0.79 -0.04 0.51 -0.59 0.42 -0.52 -0.01 0.12 0.97 1.06
-0.02 0.18 0.16 0.51 0.03 0.03 3.48 0.21 1.26 1.32 0.46 0.73 1.39 0.94 -0.63 -0.63 0.87 0.04 0.28 -0.34 -0.23 -0.38 0.15 0.71 0.71 0.12 1.12 0.64 0.35
0.62 0.61 -1.43 -0.73 0.82 -2.64 -0.72 0.99 -0.35 -0.72 -0.34 -0.68 1.45 -0.71 -2.63 -1.47 0.49 1.24 0.17 -0.01 -0.92 -1.40 -0.58 -0.61 0.85 -0.67
-3.24 1.29 -1.10 0.70 -0.73 -0.09 0.49 0.40 0.38 1.64 -0.80 1.18 -0.25 1.08 -0.10 0.57 -0.74 -0.33 -1.68 -1.49 -0.40 0.67 1.40 -0.08 -0.65 -3.10 -1.67
1.21 -0.04 0.45 1.45 -1.02 0.08 0.38 0.63 0.64 -0.06 -0.91 -1.43 1.61 0.12 -0.15 -0.08 -1.95 0.52 -0.77 3.06 0.40 -0.55 0.99 0.69 2.81 0.22 -0.91
-0.61 1.26 -0.22 -0.32 0.93 0.95 0.58 -0.68 0.67 -0.40 1.07 1.82 -0.17 -0.81 2.08 -0.48 3.98 -1.16 -0.34 0.25 -1.44 -0.19 -1.77 0.23 -1.52 -1.67 -0.40
1.49 -0.14 -1.37 0.14 -0.05 0.03 1.41 0.47 0.34 -1.45 0.29 0.81 -0.10 1.86 -0.62 -1.03 1.44 0.56 0.56 -0.72 0.32 0.56 0.10 2.28 -0.01 0.16 -0.26""".split()]
XS = FRAUD + LEGIT
YS = [1] * len(FRAUD) + [0] * len(LEGIT)
N1, N0 = len(FRAUD), len(LEGIT)
print(f"{N1} frauds and {N0} legitimate transactions; ratio {N0 / N1:.0f} to 1")


def sigmoid(t):
    return 1 / (1 + math.exp(-t)) if t >= 0 else math.exp(t) / (1 + math.exp(t))


def fit(w1, steps=3000, lr=0.5):
    """Minimise the weighted log-loss: every fraud counts w1 times, every legitimate transaction once, divided by the total weight."""
    a, b = 0.0, 0.0  # p = sigmoid(a * v4 + b)
    total = N0 + w1 * N1
    for _ in range(steps):
        ga = gb = 0.0
        for x, y in zip(XS, YS):
            wt = w1 if y else 1.0
            r = (sigmoid(a * x + b) - y) * wt / total
            ga += r * x
            gb += r
        a -= lr * ga
        b -= lr * gb
    return a, b


print(f"\n{'weight on a fraud':>18}{'slope':>8}{'intercept':>11}{'mean p':>9}{'flagged at 0.5':>16}{'frauds caught':>15}{'false alarms':>14}")
runs = {}
for w1 in [1.0, 3.0, 9.0]:
    a, b = fit(w1)
    runs[w1] = (a, b)
    p = [sigmoid(a * x + b) for x in XS]
    flagged = [pi >= 0.5 for pi in p]
    caught = sum(f and y for f, y in zip(flagged, YS))
    print(f"{w1:>18.0f}{a:>8.3f}{b:>11.3f}{sum(p) / len(p):>9.4f}{sum(flagged):>16d}{caught:>15d}{sum(flagged) - caught:>14d}")
print(f"\nthe share of frauds in the sample is {N1 / len(XS):.3f}")
for w1 in [3.0, 9.0]:
    print(f"weight {w1:.0f}: intercept moved by {runs[w1][1] - runs[1.0][1]:.3f} (ln {w1:.0f} = {math.log(w1):.3f}); slope moved by {runs[w1][0] - runs[1.0][0]:.3f}")
a, b = runs[1.0]
for w1 in [3.0, 9.0]:
    t = 1 / (1 + w1)
    flagged = sum(sigmoid(a * x + b) >= t for x in XS)
    print(f"unweighted model with the threshold 1/(1+{w1:.0f}) = {t:.3f}: flagged {flagged}")
```

Output:

```text
30 frauds and 270 legitimate transactions; ratio 9 to 1

 weight on a fraud   slope  intercept   mean p  flagged at 0.5  frauds caught  false alarms
                 1   1.135     -3.831   0.1000              20             15             5
                 3   1.135     -2.757   0.1648              29             21             8
                 9   1.052     -1.596   0.2806              45             26            19

the share of frauds in the sample is 0.100
weight 3: intercept moved by 1.074 (ln 3 = 1.099); slope moved by -0.000
weight 9: intercept moved by 2.235 (ln 9 = 2.197); slope moved by -0.083
unweighted model with the threshold 1/(1+3) = 0.250: flagged 31
unweighted model with the threshold 1/(1+9) = 0.100: flagged 50
```

Read the output. With the weight on the frauds raised from 1 to 3 to 9, the fitted slope on V4 stays near 1.1 while the intercept rises by 1.074 and 2.235, which is $\ln 3 = 1.099$ and $\ln 9 = 2.197$ to within the noise of 300 rows: the weight shifts the line, as the odds argument says, and the mean predicted probability climbs from 0.100 (the true share of frauds in the sample) to 0.281, which is wrong. At 0.5 the weighted model flags 20, 29 and 45 transactions, and the unweighted model flags 31 and 50 at the thresholds $1/(1 + w)$ of 0.250 and 0.100: close, not identical, because the slope also moved a little for $w = 9$.

### Try It: Who Gets Flagged, at Your Fraud Rate and Your Costs

The lab below uses the real scores of the plain model on the 56,962 test transactions. Set the fraud rate of the traffic, how many false alarms one missed fraud is worth, and the threshold, and read how many transactions per 100,000 are flagged, caught, wrongly flagged and missed, and what the cheapest threshold is.

<!-- play: m3-fraud-threshold-lab -->

Things to try:

1. Leave the fraud rate at the test rate and press "threshold 0.5": how many frauds per 100,000 are missed? Now press "the cheapest threshold" for a cost ratio of 25 to 1 (the lab's default): how much lower is the threshold, and what does it do to precision?
2. Raise the fraud rate to 5% without touching the threshold: what happens to precision, and to recall? Why does one move and not the other?
3. Press "the cheapest threshold" again at 5%. Does the best threshold go up or down when the rare class gets less rare? Compare with the same fraud rate and a cost ratio of 1.
4. Read the last cell: the class weight whose threshold-0.5 behaviour matches your threshold. Does it agree with the weight "balanced" would choose (578.3)?

---

## 1. Architectural Mental Model

Addressing class imbalance requires intervention across three distinct stages of the machine learning pipeline:

**Step 1: Under-sample or duplicate minority examples**

```mermaid
flowchart TD
    Raw["99.9% legitimate\n0.1% fraud"] --> Method{"Resampling"}
    Method --> RUS["RUS: discard majority\nFast, information loss"]
    Method --> ROS["ROS: duplicate minority\nOverfitting risk"]
```

**Step 1 continued: Generate or preserve minority examples**

```mermaid
flowchart TD
    Raw["99.9% legitimate\n0.1% fraud"] --> Method{"Resampling"}
    Method --> SMOTE["SMOTE: interpolate neighbors\nNoise hallucination risk"]
    Method --> Pass["Pass through raw distribution\nNatural posteriors retained"]
```

**Step 2: Choose the loss weighting**

```mermaid
flowchart TD
    Data["Resampled or raw data"] --> Loss{"Training loss"}
    Loss --> Unweighted["Standard log-loss\nMajority gradients dominate"]
    Loss --> Weighted["class_weight='balanced'\nScale by inverse frequency"]
```

**Step 3: Set the decision threshold**

```mermaid
flowchart TD
    Model["Trained classifier"] --> Default["tau = 0.5\nRight only if probabilities\nand costs are equal"]
    Model --> Optimize["Minimize C_FP * FP + C_FN * FN"]
    Optimize --> Threshold["Cost-optimal tau*"]
```

### The Three Intervention Tiers

#### Tier 1: Data-Level Resampling
Data-level methods change the training distribution before the model is fitted:
- **Random under-sampling (RUS)** removes majority rows until the classes match. It shrinks the data and the training time; it also discards most of what the model could learn about the majority class. In Workflow 1 it kept 295 of 170,589 legitimate rows per training split and had the lowest average precision by a wide margin (0.462 against 0.775).
- **Random over-sampling (ROS)** copies minority rows until the classes match. Nothing is discarded; the copies add no information. For logistic regression it gave the same ranking as class weights (0.750); for a model that can memorise rows, such as a random forest, copies that leak into a test set are dangerous (Workflow 4).
- **SMOTE** (Chawla et al., 2002) makes new minority rows by interpolating between a minority row and one of its nearest minority neighbours. It spreads the minority class out instead of copying it, and can put synthetic points inside majority territory if the minority rows are noisy (Section 2.2). In Workflow 1 it behaved like the other two (0.752).

#### Tier 2: Algorithm-Level Cost-Sensitive Learning
Cost-sensitive learning leaves the rows alone and changes the loss: every example of a class gets a weight $\alpha_i$,
$$\mathcal{L}_{\text{weighted}} = -\frac{1}{\sum_i \alpha_i} \sum_{i=1}^N \alpha_i \left[ y_i \log(\hat{p}_i) + (1 - y_i) \log(1 - \hat{p}_i) \right].$$
Setting the weight of a class to the inverse of its frequency (`class_weight="balanced"`) makes the two classes weigh the same in total. A weight $w$ on the rare class multiplies the odds the model reports by about $w$ (Program 2), so the probabilities it reports are no longer the true ones.

#### Tier 3: Decision-Threshold Tuning
A classifier that gives probabilities leaves the decision to you: flag when $\hat{p} \ge \tau$. The value $\tau = 0.5$ is right only if the probabilities are right and the two kinds of mistake cost the same; otherwise choose $\tau$ from the costs (Section 2.4) on data the model was not fitted on. This leaves the model, and its ranking, untouched.

---

## 2. Mathematical Foundation & Geometric Intuition

### 2.1 The Mathematics of Cost-Sensitive Loss Weighting

Consider binary classification with labels $y_i \in \{0, 1\}$. Let $N$ be total training samples, $N_1 = \sum_i y_i$ be the number of minority samples, and $N_0 = N - N_1$ be majority samples. Let $N_1 \ll N_0$.

Under standard Log-Loss, the objective is:
$$\mathcal{L}(w, b) = -\frac{1}{N} \left[ \sum_{i \in \mathcal{C}_1} \log(\sigma(w^T x_i + b)) + \sum_{i \in \mathcal{C}_0} \log(1 - \sigma(w^T x_i + b)) \right]$$

The gradient with respect to weight vector $w$ is:
$$\nabla_w \mathcal{L} = \frac{1}{N} \left[ \sum_{i \in \mathcal{C}_1} (\hat{p}_i - 1) x_i + \sum_{i \in \mathcal{C}_0} (\hat{p}_i - 0) x_i \right]$$

Notice the scale disparity:
- The minority gradient sum has $N_1$ terms.
- The majority gradient sum has $N_0$ terms.

If $N_0 = 999 \times N_1$, the majority term exerts $\approx 1000\times$ more force on the gradient trajectory than the minority term. Gradient descent will happily set $\hat{p}_i \approx 0$ for all samples to minimize the dominant $N_0$ terms, accepting a small constant penalty on the negligible $N_1$ terms.

#### The Balanced Weighting Formulation
To restore gradient equilibrium, we apply inverse class frequency weighting (standard in scikit-learn's `class_weight='balanced'`):
$$w_0 = \frac{N}{2 \cdot N_0}, \quad w_1 = \frac{N}{2 \cdot N_1}$$

The weighted loss function becomes:
$$\mathcal{L}_w(w, b) = -\frac{1}{N} \sum_{i=1}^N \left[ w_1 y_i \log(\hat{p}_i) + w_0 (1 - y_i) \log(1 - \hat{p}_i) \right]$$

The corresponding gradient evaluates to:
$$\nabla_w \mathcal{L}_w = \frac{1}{N} \left[ w_1 \sum_{i \in \mathcal{C}_1} (\hat{p}_i - 1) x_i + w_0 \sum_{i \in \mathcal{C}_0} \hat{p}_i x_i \right]$$

Substituting $w_1$ and $w_0$:
$$w_1 \cdot N_1 = \frac{N}{2 \cdot N_1} \cdot N_1 = \frac{N}{2}, \quad w_0 \cdot N_0 = \frac{N}{2 \cdot N_0} \cdot N_0 = \frac{N}{2}$$

The total gradient mass contributed by the minority class now exactly equals the total gradient mass contributed by the majority class. The optimization landscape is balanced.

---

### 2.2 SMOTE Mechanics and the Geometry of Synthesis

SMOTE operates directly in the continuous feature space $\mathbb{R}^D$:

```
        Majority Class (O)                Minority Class (X)
        
            O     O                         X (Neighbor x_zi)
               O                               \
            O    O                              \   Synthetic point:
                   O                             *  x_new = x_i + lambda*(x_zi - x_i)
              O                                   \
                                                   X (Base point x_i)
```

For each minority sample $x_i \in \mathcal{C}_1$:
1. Calculate the Euclidean distance to all other minority samples in $\mathcal{C}_1$:
   $$d(x_i, x_j) = \|x_i - x_j\|_2 = \sqrt{\sum_{d=1}^D (x_{id} - x_{jd})^2}$$
2. Identify the $k$-nearest minority neighbors $\mathcal{N}_k(x_i)$.
3. Randomly select one neighbor $x_{zi} \in \mathcal{N}_k(x_i)$.
4. Sample a random scaling coefficient from a continuous uniform distribution:
   $$\lambda \sim \text{Uniform}(0, 1)$$
5. Synthesize a new artificial feature vector via linear interpolation along the connecting line segment:
   $$x_{\text{new}} = x_i + \lambda (x_{zi} - x_i)$$
6. Assign the synthetic sample the positive minority label $y_{\text{new}} = 1$.

#### Theoretical Failure Modes of SMOTE

```
    Majority (O)        Borderline Anomaly (X)         Majority (O)
        O                    X                              O
          O                   \  Synthetic Noise Bridge!   O
        O                      * <----------------------- O
          O                     \                        O
                                 X (Minority Cluster)
```

1. **Borderline Hallucination**: If a minority sample $x_i$ is a noisy measurement or label error located deep inside the majority class cluster, its $k$-nearest minority neighbors may lie across the decision boundary. SMOTE will draw a line segment directly through the majority cluster, populating it with synthetic positive points and severely degrading precision.
2. **The Curse of Dimensionality**: In high-dimensional spaces, Euclidean distance concentrates: the ratio between the distance to the nearest neighbor and the distance to the farthest neighbor approaches 1:
   $$\lim_{D \to \infty} \frac{d_{\max} - d_{\min}}{d_{\min}} \to 0$$
   Nearest neighbors become arbitrary, causing SMOTE to interpolate across unrelated areas of feature space.
3. **Categorical Corruption**: If $x$ contains one-hot encoded categorical variables (e.g., `[0, 1, 0]` for Currency = EUR), linear interpolation yields non-binary fractional values (e.g., `[0.35, 0.65, 0.0]`), creating physically impossible feature states.

---

### 2.3 Evaluation Geometry: Why ROC Curves Flatter a Rare Class

The **receiver operating characteristic (ROC)** curve plots the true positive rate against the false positive rate:
$$TPR = \text{Recall} = \frac{TP}{TP + FN}, \quad FPR = \frac{FP}{FP + TN}$$

A rare positive class makes $TN$ huge, so $FPR$ stays tiny however many false alarms there are. Take a made-up round-number example (arithmetic, not a measurement): 100,000 transactions of which 1,000 are fraud; a model that catches 800 of them and flags 1,000 legitimate ones.
$$TPR = \frac{800}{1{,}000} = 0.8000, \qquad FPR = \frac{1{,}000}{99{,}000} \approx 0.0101, \qquad \text{Precision} = \frac{800}{800 + 1{,}000} \approx 0.4444$$

On a ROC plot that is the point (0.0101, 0.80), close to the top-left corner; yet more than half of the flagged transactions are false alarms. **Precision** and the **precision-recall curve** leave $TN$ out, so they register the false alarms that the ROC curve hides in its denominator. A real run shows the same gap: for the plain model of Workflow 1 the ROC AUC is 0.9806 and the average precision 0.7751; for random undersampling 0.9713 and 0.4624. The ROC AUC of the worst method is within 0.01 of the best; its average precision is 0.31 lower. For a rare class report precision-recall quantities, and compare them with the base rate (0.0017 here), which is what a model that guesses scores. Saito and Rehmsmeier (PLOS ONE, 2015) give the general argument.

---

### 2.4 Cost-Utility Matrices & Optimal Threshold Derivation

In production, decisions are governed by dollars, not abstract probability cutoffs. Let each classification outcome carry a specific business cost:
- $C_{TP}$: cost of a true positive (an automated fraud hold: 0)
- $C_{TN}$: cost of a true negative (a normal authorisation: 0)
- $C_{FP}$: cost of a false positive (a manual review or an extra verification step)
- $C_{FN}$: cost of a false negative (for fraud, at least the amount of the transaction that is lost)

For any decision threshold $\tau \in [0, 1]$, the total expected cost is:
$$\text{Cost}(\tau) = C_{FP} \cdot FP(\tau) + C_{FN} \cdot FN(\tau) + C_{TP} \cdot TP(\tau) + C_{TN} \cdot TN(\tau)$$

Assuming $C_{TP} = C_{TN} = 0$:
$$\text{Cost}(\tau) = C_{FP} \cdot FP(\tau) + C_{FN} \cdot FN(\tau)$$

From Bayes decision theory, to minimize expected risk, we should classify sample $x$ as positive ($y=1$) whenever the expected loss of predicting positive is less than the expected loss of predicting negative:
$$P(y=0 \mid x) \cdot C_{FP} + P(y=1 \mid x) \cdot C_{TP} < P(y=1 \mid x) \cdot C_{FN} + P(y=0 \mid x) \cdot C_{TN}$$

Substituting $P(y=0 \mid x) = 1 - P(y=1 \mid x)$ and setting $C_{TP} = C_{TN} = 0$:
$$(1 - p) \cdot C_{FP} < p \cdot C_{FN} \implies C_{FP} - p \cdot C_{FP} < p \cdot C_{FN}$$
$$C_{FP} < p(C_{FN} + C_{FP}) \implies p > \frac{C_{FP}}{C_{FN} + C_{FP}}$$

Therefore, the **theoretical Bayes-optimal decision threshold $\tau^*$** is:
$$\tau^* = \frac{C_{FP}}{C_{FN} + C_{FP}}$$

With the credit-card data of this module (Workflow 3), take the mean amount of a fraud in the training rows, 119.50, as $C_{FN}$ and an assumed review cost of 5 as $C_{FP}$:
$$\tau^* = \frac{5}{119.50 + 5} \approx \mathbf{0.0402}$$

A transaction whose fraud probability exceeds about 4% is worth reviewing; the default 0.50 would flag only transactions that are almost certainly fraud. Two cautions: the formula is right only if the probabilities are right (a model trained with class weights or resampling needs its probabilities repaired first, Workflow 2), and a missed fraud costs its own amount, not the mean, so a better rule would use each transaction's amount.

---

## 3. Real Case Study: Do the Usual Fixes Help on Fraud Data?

The data are the credit-card transactions of Dal Pozzolo, Caelen, Johnson and Bontempi (Worldline and the Machine Learning Group of ULB), as published on OpenML (`fetch_openml(data_id=1597)`): 284,807 transactions, 492 frauds, 28 anonymised principal components V1 to V28 and the amount. The copy used here has no `Time` column. The data are public and are not included in this repository; the lesson's programs download them. Check the terms on the OpenML page before you reuse them.

The experiment follows the one in the van den Goorbergh et al. paper on a different problem: five treatments of the rare class, one model (logistic regression), five random stratified splits into 60% train, 20% validation (which picks a threshold) and 20% test, every treatment applied to the training rows only. Workflow 1 prints every number below.

![Precision against recall for logistic regression on the credit-card fraud data, held-out split 0. Plain, class-weighted, oversampled and SMOTE models lie almost on top of each other, with average precision 0.745, 0.725, 0.724 and 0.730; random undersampling is clearly lower at 0.459. A dashed line marks the base rate of 0.17 percent.](images/imbalance-pr-curves.svg)

What the experiment shows, and what it does not:

- **Ranking.** Average precision (mean over five splits, standard deviation in brackets): plain 0.775 (0.050), class weights 0.750 (0.051), oversampling 0.750 (0.050), SMOTE 0.752 (0.049), undersampling 0.462 (0.138). Against the plain model the three corrections were lower by 0.023 to 0.025 and better in 1, 1 and 0 of the 5 splits: no improvement, and a small loss that five splits cannot separate from noise. Undersampling was lower in every split.
- **Probabilities.** The mean predicted probability divided by the true rate: 1.01 for the plain model, about 46.8, 46.7 and 45.8 for weights, oversampling and SMOTE, 53.1 for undersampling. A model that says "5% fraud" for a population that is 0.17% fraud is not giving probabilities (Workflow 2 repairs them).
- **The decision at 0.5.** Plain: precision 0.874, recall 0.640. The weighted and resampled models: recall 0.92, precision near 0.06. Which is better depends on the costs; neither is "fixed".
- **The decision at a validation-chosen threshold.** The F1 of the plain model rose from 0.738 (at 0.5) to 0.785; the three corrected models, whose best threshold is far above 0.5 (a log-odds of about 12), reached 0.812 to 0.813, and were better than plain in 5 of 5 splits, by 0.027 on average, with standard deviations of about 0.03 across splits. Each test set holds about 100 frauds, so 0.027 is a few frauds' worth: take it as a hint, not a result. It contradicts the simple story that thresholding and resampling give the same decisions, so I did not look for an explanation and will not offer one.

![Two dot plots, one dot per split. Average precision: plain 0.775 on average, class weights 0.750, undersampling 0.462, oversampling 0.750, SMOTE 0.752. F1 at the validation-chosen threshold: plain 0.785, class weights 0.812, undersampling 0.530, oversampling 0.813, SMOTE 0.812. The two metrics disagree about whether weights and resampling help.](images/imbalance-metrics-by-split.svg)

---

## 4. Practical Hands-On Verification Workflows (Python 3.13, scikit-learn 1.10, imbalanced-learn)

### Workflow 1: Five Treatments of the Rare Class, Five Splits

```python
"""Workflow 1: five ways to treat a rare class, on the 284,807 credit-card transactions of Dal Pozzolo et al. (492 frauds, 0.173%), five random splits.
Python 3.13, scikit-learn 1.10, imbalanced-learn 0.14. Every split: 60% train, 20% validation (picks a threshold), 20% test, all stratified.
Features: V1 to V28 and log(1 + Amount), standardised on the training rows; (The OpenML copy has no Time column.) Logistic regression with alpha = 1 (the old C = 1)."""
import warnings

import numpy as np
from imblearn.over_sampling import SMOTE, RandomOverSampler
from imblearn.under_sampling import RandomUnderSampler
from sklearn.datasets import fetch_openml
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, precision_recall_curve, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings("ignore")
frame = fetch_openml(data_id=1597, as_frame=True, parser="auto").frame
y_all = frame["Class"].astype(int).to_numpy()
X_all = frame.drop(columns=["Class"]).astype(float)
X_all["Amount"] = np.log1p(X_all["Amount"])
X_all = X_all.to_numpy()
print(f"{len(y_all):,} transactions, {y_all.sum()} frauds ({y_all.mean():.4%})")

METHODS = ["plain", "class_weight balanced", "random undersampling", "random oversampling", "SMOTE"]


def fit(method, X, y, seed):
    model = LogisticRegression(max_iter=2000, class_weight="balanced" if method == "class_weight balanced" else None)
    if method == "random undersampling":
        X, y = RandomUnderSampler(random_state=seed).fit_resample(X, y)
    elif method == "random oversampling":
        X, y = RandomOverSampler(random_state=seed).fit_resample(X, y)
    elif method == "SMOTE":
        X, y = SMOTE(random_state=seed).fit_resample(X, y)
    return model.fit(X, y)


def best_f1_threshold(score, y):
    p, r, t = precision_recall_curve(y, score)
    f1 = 2 * p[:-1] * r[:-1] / np.maximum(p[:-1] + r[:-1], 1e-12)
    return t[np.argmax(f1)]


def prf(y, pred):
    tp = int(((pred == 1) & (y == 1)).sum())
    fp = int(((pred == 1) & (y == 0)).sum())
    fn = int(((pred == 0) & (y == 1)).sum())
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn)
    return precision, recall, (2 * precision * recall / (precision + recall) if tp else 0.0)


rows = {m: [] for m in METHODS}
for seed in range(5):
    X_tr, X_rest, y_tr, y_rest = train_test_split(X_all, y_all, test_size=0.4, stratify=y_all, random_state=seed)
    X_va, X_te, y_va, y_te = train_test_split(X_rest, y_rest, test_size=0.5, stratify=y_rest, random_state=seed)
    scaler = StandardScaler().fit(X_tr)
    X_tr, X_va, X_te = scaler.transform(X_tr), scaler.transform(X_va), scaler.transform(X_te)
    for m in METHODS:
        model = fit(m, X_tr, y_tr, seed)
        p_va, p_te = model.predict_proba(X_va)[:, 1], model.predict_proba(X_te)[:, 1]
        t = best_f1_threshold(p_va, y_va)
        pr05, rc05, f05 = prf(y_te, (p_te >= 0.5).astype(int))
        prt, rct, ft = prf(y_te, (p_te >= t).astype(int))
        rows[m].append([average_precision_score(y_te, p_te), roc_auc_score(y_te, p_te), p_te.mean() / y_te.mean(), brier_score_loss(y_te, p_te), pr05, rc05, f05, t, prt, rct, ft])

def table(title, names, idx, digits=4):
    print(title)
    print(f"{'method':24}" + "".join(f"{n:>21}" for n in names))
    for m in METHODS:
        a = np.array(rows[m])
        print(f"{m:24}" + "".join(f"{a[:, i].mean():>10.{digits}f} ± {a[:, i].std():<{digits + 2}.{digits}f}".rjust(21) for i in idx))
    print()


print("mean ± standard deviation over the 5 splits, on the test 20%")
table("ranking and probabilities", ["average precision", "ROC AUC", "mean p / base rate", "Brier score"], [0, 1, 2, 3])
table("at the default threshold 0.5", ["precision", "recall", "F1"], [4, 5, 6])
logit = lambda p: np.log(np.clip(p, 1e-12, 1 - 1e-12) / (1 - np.clip(p, 1e-12, 1 - 1e-12)))
for m in METHODS:
    for r in rows[m]:
        r[7] = logit(r[7])
table("at the threshold with the best F1 on the validation 20% (threshold shown as a logit, log(p / (1 - p)))", ["threshold (logit)", "precision", "recall", "F1"], [7, 8, 9, 10], 3)
base = np.array(rows["plain"])
print("paired differences against 'plain', split by split (positive = better than plain)")
print(f"{'method':24}{'AP: mean diff':>16}{'splits better':>15}{'tuned F1: diff':>16}{'splits better':>15}")
for m in METHODS[1:]:
    a = np.array(rows[m])
    d_ap, d_f1 = a[:, 0] - base[:, 0], a[:, 10] - base[:, 10]
    print(f"{m:24}{d_ap.mean():>16.4f}{int((d_ap > 0).sum()):>13d}/5{d_f1.mean():>16.4f}{int((d_f1 > 0).sum()):>13d}/5")
np.save("compare_rows.npy", np.array([rows[m] for m in METHODS]))
```

Output:

```text
284,807 transactions, 492 frauds (0.1727%)
mean ± standard deviation over the 5 splits, on the test 20%
ranking and probabilities
method                      average precision              ROC AUC   mean p / base rate          Brier score
plain                         0.7751 ± 0.0497      0.9806 ± 0.0066      1.0140 ± 0.0395      0.0007 ± 0.0001
class_weight balanced         0.7498 ± 0.0505      0.9781 ± 0.0092     46.7889 ± 2.7132      0.0242 ± 0.0015
random undersampling          0.4624 ± 0.1376      0.9713 ± 0.0099     53.1482 ± 3.1854      0.0352 ± 0.0037
random oversampling           0.7502 ± 0.0501      0.9781 ± 0.0092     46.7372 ± 2.8635      0.0243 ± 0.0016
SMOTE                         0.7521 ± 0.0489      0.9776 ± 0.0072     45.7870 ± 2.0668      0.0251 ± 0.0015

at the default threshold 0.5
method                              precision               recall                   F1
plain                         0.8742 ± 0.0448      0.6404 ± 0.0513      0.7382 ± 0.0436
class_weight balanced         0.0607 ± 0.0053      0.9192 ± 0.0278      0.1139 ± 0.0093
random undersampling          0.0387 ± 0.0054      0.9091 ± 0.0286      0.0741 ± 0.0098
random oversampling           0.0606 ± 0.0057      0.9192 ± 0.0278      0.1136 ± 0.0099
SMOTE                         0.0574 ± 0.0035      0.9172 ± 0.0251      0.1080 ± 0.0061

at the threshold with the best F1 on the validation 20% (threshold shown as a logit, log(p / (1 - p)))
method                      threshold (logit)            precision               recall                   F1
plain                          -2.456 ± 0.436        0.776 ± 0.038        0.794 ± 0.026        0.785 ± 0.028
class_weight balanced          11.648 ± 1.333        0.848 ± 0.036        0.780 ± 0.039        0.812 ± 0.030
random undersampling           13.245 ± 2.836        0.496 ± 0.122        0.574 ± 0.171        0.530 ± 0.140
random oversampling            11.763 ± 1.444        0.850 ± 0.039        0.780 ± 0.039        0.813 ± 0.031
SMOTE                          12.374 ± 1.162        0.853 ± 0.032        0.776 ± 0.041        0.812 ± 0.026

paired differences against 'plain', split by split (positive = better than plain)
method                     AP: mean diff  splits better  tuned F1: diff  splits better
class_weight balanced            -0.0253            1/5          0.0269            5/5
random undersampling             -0.3128            0/5         -0.2549            0/5
random oversampling              -0.0249            1/5          0.0279            5/5
SMOTE                            -0.0230            0/5          0.0268            5/5
```

### Workflow 2: Weights and Resampling Change the Probabilities, Not the Ranking

```python
"""Workflow 2: weights and resampling change the probabilities, not the ranking. One split (random_state 0) of the credit-card data, 60/20/20 as in
Workflow 1. The repair follows Dal Pozzolo, Caelen, Johnson and Bontempi (CIDM 2015): a model trained with the majority class kept at rate beta (or with
the minority class weighted w = 1/beta) has odds inflated by 1/beta, so divide the odds by it. Python 3.13, scikit-learn 1.10, imbalanced-learn."""
import warnings

import numpy as np
from imblearn.under_sampling import RandomUnderSampler
from sklearn.datasets import fetch_openml
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, log_loss, precision_recall_curve
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings("ignore")
frame = fetch_openml(data_id=1597, as_frame=True, parser="auto").frame
y = frame["Class"].astype(int).to_numpy()
X = frame.drop(columns=["Class"]).astype(float)
X["Amount"] = np.log1p(X["Amount"])
X = X.to_numpy()
X_tr, X_rest, y_tr, y_rest = train_test_split(X, y, test_size=0.4, stratify=y, random_state=0)
X_va, X_te, y_va, y_te = train_test_split(X_rest, y_rest, test_size=0.5, stratify=y_rest, random_state=0)
sc = StandardScaler().fit(X_tr)
X_tr, X_va, X_te = sc.transform(X_tr), sc.transform(X_va), sc.transform(X_te)
n1, n0 = int(y_tr.sum()), int((y_tr == 0).sum())
w = n0 / n1  # the weight that makes the classes weigh the same
print(f"train: {n0:,} legitimate and {n1} fraud; 'balanced' weights: w0 = {len(y_tr) / (2 * n0):.4f}, w1 = {len(y_tr) / (2 * n1):.2f}, ratio w1/w0 = {w:.1f}")
print(f"test: {len(y_te):,} transactions, {int(y_te.sum())} frauds, base rate {y_te.mean():.5f}\n")

models = {
    "plain": LogisticRegression(max_iter=2000).fit(X_tr, y_tr),
    "class_weight balanced": LogisticRegression(max_iter=2000, class_weight="balanced").fit(X_tr, y_tr),
}
Xu, yu = RandomUnderSampler(random_state=0).fit_resample(X_tr, y_tr)
models["random undersampling"] = LogisticRegression(max_iter=2000).fit(Xu, yu)


def repair(p, beta):
    """p_s is a probability from a model trained on data where the majority class was kept at rate beta."""
    return np.clip(beta * p / (beta * p - p + 1), 0.0, 1.0)


def best_f1(score, labels):
    pr, rc, th = precision_recall_curve(labels, score)
    f1 = 2 * pr[:-1] * rc[:-1] / np.maximum(pr[:-1] + rc[:-1], 1e-12)
    return th[np.argmax(f1)]


def confusion(score, thr):
    pred = score >= thr
    return int((pred & (y_te == 1)).sum()), int((pred & (y_te == 0)).sum()), int((~pred & (y_te == 1)).sum())


print(f"{'model':24}{'probabilities':>15}{'mean p / base':>15}{'Brier':>9}{'log-loss':>10}{'avg precision':>15}")
scores = {}
for name, m in models.items():
    p = m.predict_proba(X_te)[:, 1]
    pv = m.predict_proba(X_va)[:, 1]
    beta = {"plain": 1.0, "class_weight balanced": 1 / w, "random undersampling": n1 / n0}[name]
    for tag, f in [("as trained", lambda q: q), ("repaired", lambda q: repair(q, beta))]:
        if name == "plain" and tag == "repaired":
            continue
        q = f(p)
        scores[(name, tag)] = (f(pv), q)
        print(f"{name:24}{tag:>15}{q.mean() / y_te.mean():>15.3f}{brier_score_loss(y_te, q):>9.5f}{log_loss(y_te, np.clip(q, 1e-15, 1 - 1e-15)):>10.5f}{average_precision_score(y_te, q):>15.4f}")

print("\nthe same decisions whichever scale you tune the threshold on (threshold = best F1 on the validation 20%)")
print(f"{'model':24}{'probabilities':>15}{'threshold':>13}{'flagged':>9}{'TP':>5}{'FP':>6}{'FN':>5}")
for (name, tag), (pv, pt) in scores.items():
    thr = best_f1(pv, y_va)
    tp, fp, fn = confusion(pt, thr)
    print(f"{name:24}{tag:>15}{thr:>13.5f}{tp + fp:>9d}{tp:>5d}{fp:>6d}{fn:>5d}")
print("\nclass weight 1/beta, threshold 0.5 on the weighted model versus the threshold 1/(1 + w) on the repaired probabilities:")
pw = models["class_weight balanced"].predict_proba(X_te)[:, 1]
rep = repair(pw, 1 / w)
print(f"  weighted model at 0.5: {int((pw >= 0.5).sum())} flagged; repaired probabilities at {1 / (1 + w):.5f}: {int((rep >= 1 / (1 + w)).sum())} flagged")
```

Output:

```text
train: 170,589 legitimate and 295 fraud; 'balanced' weights: w0 = 0.5009, w1 = 289.63, ratio w1/w0 = 578.3
test: 56,962 transactions, 99 frauds, base rate 0.00174

model                     probabilities  mean p / base    Brier  log-loss  avg precision
plain                        as trained          0.942  0.00070   0.00412         0.7449
class_weight balanced        as trained         44.582  0.02186   0.10655         0.7250
class_weight balanced          repaired          1.340  0.00091   0.00858         0.7250
random undersampling         as trained         49.076  0.02804   0.14624         0.4586
random undersampling           repaired          2.412  0.00235   0.02112         0.4586

the same decisions whichever scale you tune the threshold on (threshold = best F1 on the validation 20%)
model                     probabilities    threshold  flagged   TP    FP   FN
plain                        as trained      0.04435      104   79    25   20
class_weight balanced        as trained      0.99994       98   77    21   22
class_weight balanced          repaired      0.96896       98   77    21   22
random undersampling         as trained      0.99993      134   67    67   32
random undersampling           repaired      0.96069      134   67    67   32

class weight 1/beta, threshold 0.5 on the weighted model versus the threshold 1/(1 + w) on the repaired probabilities:
  weighted model at 0.5: 1271 flagged; repaired probabilities at 0.00173: 1271 flagged
```

![Bars of the mean predicted fraud probability divided by the true fraud rate on log axes. Plain logistic regression is at about 0.94. Class weights give about 44.6 and undersampling about 49.1; dividing the odds back by the weight (or the undersampling rate) brings them to about 1.3 and 2.4.](images/imbalance-probabilities.svg)

Read it: average precision is the same before and after the repair because the repair is an increasing function of the score, and the flagged counts are identical whether you pick the threshold on the raw or the repaired scale (77 frauds caught among 98 flagged for the weighted model both ways). The repair moves the mean probability from 44.6 times the true rate to 1.34 times for class weights and from 49.1 to 2.41 times for undersampling, and the log-loss from 0.1066 to 0.0086 and from 0.1462 to 0.0211; the plain model's is 0.0041. The repair is not perfect, because weighting is not exactly an intercept shift. If you need probabilities, repair them, or better calibrate on held-out data with the tools of Module 01.06.

### Workflow 3: A Threshold From Costs

```python
"""Workflow 3: choose the threshold from what a mistake costs. Same split and plain logistic regression as Workflow 2 (random_state 0). The data give the
cost of a missed fraud (the transaction Amount, which the data's authors suggest for cost-sensitive work); the cost of a false alarm is an ASSUMPTION of
this lesson, 5 per flagged transaction (a review), so the totals below are a worked example in the data's own unit, not a statement about any company.
Python 3.13, scikit-learn 1.10."""
import warnings

import numpy as np
from sklearn.datasets import fetch_openml
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings("ignore")
frame = fetch_openml(data_id=1597, as_frame=True, parser="auto").frame
y = frame["Class"].astype(int).to_numpy()
amount = frame["Amount"].astype(float).to_numpy()
X = frame.drop(columns=["Class"]).astype(float)
X["Amount"] = np.log1p(X["Amount"])
X = X.to_numpy()
idx = np.arange(len(y))
tr, rest = train_test_split(idx, test_size=0.4, stratify=y, random_state=0)
va, te = train_test_split(rest, test_size=0.5, stratify=y[rest], random_state=0)
sc = StandardScaler().fit(X[tr])
model = LogisticRegression(max_iter=2000).fit(sc.transform(X[tr]), y[tr])
p_va, p_te = model.predict_proba(sc.transform(X[va]))[:, 1], model.predict_proba(sc.transform(X[te]))[:, 1]
REVIEW = 5.0


def cost(p, rows, thr):
    flagged = p >= thr
    missed = (~flagged) & (y[rows] == 1)
    return REVIEW * flagged.sum() + amount[rows][missed].sum(), int(flagged.sum()), int((flagged & (y[rows] == 1)).sum()), int(missed.sum())


mean_fraud = amount[tr][y[tr] == 1].mean()
print(f"mean amount of a fraud in the training rows: {mean_fraud:.2f}; assumed cost of one review: {REVIEW:.2f}")
bayes = REVIEW / (REVIEW + mean_fraud)
print(f"the threshold c_fp / (c_fp + c_fn) with c_fn = that mean: {bayes:.4f}")
grid = np.unique(np.concatenate([np.linspace(0.001, 0.999, 999), [bayes]]))
curve_va = np.array([cost(p_va, va, t)[0] for t in grid])
best = grid[curve_va.argmin()]
print(f"the threshold that minimises the cost on the validation rows: {best:.3f}\n")
print(f"test rows: {len(te):,}, {int(y[te].sum())} frauds worth {amount[te][y[te] == 1].sum():,.2f} in all")
print(f"{'rule':34}{'threshold':>10}{'flagged':>9}{'caught':>8}{'missed':>8}{'total cost':>13}")
nothing = amount[te][y[te] == 1].sum()
print(f"{'flag nothing':34}{'':>10}{0:>9d}{0:>8d}{int(y[te].sum()):>8d}{nothing:>13,.2f}")
for label, t in [("default 0.5", 0.5), ("c_fp / (c_fp + c_fn)", bayes), ("best on validation", best)]:
    c, f, tp, fn = cost(p_te, te, t)
    print(f"{label:34}{t:>10.4f}{f:>9d}{tp:>8d}{fn:>8d}{c:>13,.2f}")
print("\ncost on the test rows at a few thresholds:")
for t in [0.01, 0.02, 0.05, 0.1, 0.3, 0.5, 0.8]:
    c, f, tp, fn = cost(p_te, te, t)
    print(f"  threshold {t:4.2f}: flagged {f:5d}, caught {tp:3d}, missed {fn:3d}, cost {c:10,.2f}")
```

Output:

```text
mean amount of a fraud in the training rows: 119.50; assumed cost of one review: 5.00
the threshold c_fp / (c_fp + c_fn) with c_fn = that mean: 0.0402
the threshold that minimises the cost on the validation rows: 0.020

test rows: 56,962, 99 frauds worth 12,837.14 in all
rule                               threshold  flagged  caught  missed   total cost
flag nothing                                        0       0      99    12,837.14
default 0.5                           0.5000       63      57      42     5,589.14
c_fp / (c_fp + c_fn)                  0.0402      106      79      20     3,854.81
best on validation                    0.0200      129      81      18     3,720.95

cost on the test rows at a few thresholds:
  threshold 0.01: flagged   203, caught  81, missed  18, cost   4,090.95
  threshold 0.02: flagged   129, caught  81, missed  18, cost   3,720.95
  threshold 0.05: flagged   102, caught  79, missed  20, cost   3,834.81
  threshold 0.10: flagged    91, caught  75, missed  24, cost   3,845.68
  threshold 0.30: flagged    75, caught  66, missed  33, cost   5,466.85
  threshold 0.50: flagged    63, caught  57, missed  42, cost   5,589.14
  threshold 0.80: flagged    56, caught  51, missed  48, cost   7,500.82
```

![Total cost on 56,962 test transactions against the decision threshold for plain logistic regression. The default 0.5 costs 5,589, the threshold c_fp/(c_fp+c_fn) = 0.040 costs 3,855, the threshold picked on validation rows (0.020) costs 3,721, and flagging nothing costs 12,837.](images/imbalance-cost-curve.svg)

The default threshold cost 5,589 on the test rows, the threshold $c_{FP}/(c_{FP} + c_{FN})$ of Section 2.4 (with the mean fraud amount as $c_{FN}$) cost 3,855, and the one that minimised the validation cost cost 3,721, a saving of one third against 0.5. The cost curve is flat from about 0.02 to 0.14 and then climbs: a threshold chosen anywhere in that range would have done almost as well. The review cost of 5 is an assumption of this lesson; the amounts are the data's own.

### Workflow 4: Resample First, Split Second

```python
"""Workflow 4: resample first, split second, and the score you report is fiction. The same credit-card data, random_state 0. 'Leaky': oversample the
whole data set to 1:1, then split 60/40 and score on the 40%, as a cross-validation loop that resamples before it splits would. 'Honest': split first,
oversample only the training rows, score on untouched transactions. Two models: logistic regression, and a random forest whose trees can memorise rows
(100 trees, minimum 1 row per leaf). Python 3.13, scikit-learn 1.10, imbalanced-learn."""
import warnings

import numpy as np
from imblearn.over_sampling import RandomOverSampler, SMOTE
from sklearn.datasets import fetch_openml
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import recall_score
from sklearn.model_selection import train_test_split

warnings.filterwarnings("ignore")
frame = fetch_openml(data_id=1597, as_frame=True, parser="auto").frame
y = frame["Class"].astype(int).to_numpy()
X = frame.drop(columns=["Class"]).astype(float)
X["Amount"] = np.log1p(X["Amount"])
X = X.to_numpy()
X = (X - X.mean(axis=0)) / X.std(axis=0)  # for this comparison the whole data set is standardised once, which is harmless here


def models():
    return {"logistic regression": LogisticRegression(max_iter=2000), "random forest": RandomForestClassifier(n_estimators=100, n_jobs=4, random_state=0)}


print("recall at the threshold 0.5. Precision and average precision are left out on purpose: the leaky test set is 50% fraud, the honest one is 0.17%, so they cannot be compared.")
print(f"{'resampler':20}{'model':22}{'how scored':32}{'frauds in test':>15}{'recall':>8}")
for rname, sampler in [("random oversampling", RandomOverSampler(random_state=0)), ("SMOTE", SMOTE(random_state=0))]:
    # honest: split, then resample the training rows only; the test rows are real transactions at the real base rate
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.4, stratify=y, random_state=0)
    X_rs, y_rs = sampler.fit_resample(X_tr, y_tr)
    # leaky: resample everything, then split
    X_all, y_all = sampler.fit_resample(X, y)
    Xl_tr, Xl_te, yl_tr, yl_te = train_test_split(X_all, y_all, test_size=0.4, stratify=y_all, random_state=0)
    for mname in models():
        honest = models()[mname].fit(X_rs, y_rs)
        leaky = models()[mname].fit(Xl_tr, yl_tr)
        for how, m, Xe, ye in [("honest: untouched test rows", honest, X_te, y_te), ("leaky: resampled test rows", leaky, Xl_te, yl_te)]:
            pred = (m.predict_proba(Xe)[:, 1] >= 0.5).astype(int)
            print(f"{rname:20}{mname:22}{how:32}{int(ye.sum()):>15,d}{recall_score(ye, pred):>8.4f}")
```

Output:

```text
recall at the threshold 0.5. Precision and average precision are left out on purpose: the leaky test set is 50% fraud, the honest one is 0.17%, so they cannot be compared.
resampler           model                 how scored                       frauds in test  recall
random oversampling logistic regression   honest: untouched test rows                 197  0.9036
random oversampling logistic regression   leaky: resampled test rows              113,726  0.9187
random oversampling random forest         honest: untouched test rows                 197  0.7817
random oversampling random forest         leaky: resampled test rows              113,726  1.0000
SMOTE               logistic regression   honest: untouched test rows                 197  0.9036
SMOTE               logistic regression   leaky: resampled test rows              113,726  0.9146
SMOTE               random forest         honest: untouched test rows                 197  0.8020
SMOTE               random forest         leaky: resampled test rows              113,726  1.0000
```

Oversampling (random or SMOTE) the whole data set before splitting puts copies of, or points between, training frauds into the test set. The random forest, which can memorise rows, "catches" 100% of the test frauds that way and 0.78 to 0.80 of the untouched ones; the logistic regression barely moves (0.9187 against 0.9036 for random oversampling), because it cannot memorise: a leak that does little to a linear model can do a lot to a flexible one. This was run on one split only.

---

## 5. Choosing a Treatment

| If | Do | Because |
| :--- | :--- | :--- |
| You want to rank cases (review queue, top-$k$) | Train plainly, evaluate by average precision | weights and resampling did not improve the ranking (Workflow 1) |
| You need to flag cases and know what a miss and a false alarm cost | Train plainly, pick the threshold from the costs on a validation set | cost fell by a third against 0.5 (Workflow 3) |
| You need probabilities | Train plainly, or repair after weighting or resampling, then calibrate | corrections inflate probabilities by 45 to 53 times here (Workflow 2) |
| A treatment is required by a downstream tool (a model that has no threshold, a library that only takes weights) | Weights first; resample inside the training fold only | weights keep every row and cost no extra data; Workflow 4 for the leak |
| The training set is huge and the rare class is not tiny | Undersample the majority only if you repair the probabilities, and test it | at 1:1 it cost 0.31 of average precision here |

---

## 6. Exercises

### Exercise 1: A Threshold From Costs

An account-takeover model gives a probability of fraud. Triggering a verification step costs 2, a missed takeover costs 1,200. What threshold minimises the expected cost for a calibrated model?

<details>
<summary>Show Model Answer</summary>

Flag when $(1 - p)\, c_{FP} < p\, c_{FN}$, that is $p > c_{FP}/(c_{FP} + c_{FN}) = 2/1202 = 0.00166$, about 1 in 601 (Drills program, exercise 1). The threshold 0.5 would ignore almost all of the risk.

</details>

### Exercise 2: Precision in a Rare Stream

A million events contain 500 attacks. A model catches 400 and raises 2,000 false alerts. Compute the false positive rate, recall and precision, and say what an analyst sees.

<details>
<summary>Show Model Answer</summary>

$FPR = 2{,}000/999{,}500 = 0.00200$, recall $0.800$, precision $400/2{,}400 = 0.1667$ (Drills program, exercise 2). An ROC point at (0.002, 0.80) looks nearly perfect; the analyst sees that 83.3% of the alerts are false.

</details>

### Exercise 3: Balanced Weights

For 49,500 benign and 500 fraud rows compute the `balanced` weights and check that the two classes weigh the same.

<details>
<summary>Show Model Answer</summary>

$w_0 = 50{,}000/(2 \cdot 49{,}500) = 0.50505$ and $w_1 = 50{,}000/(2 \cdot 500) = 50.0$; the totals are 25,000.0 for each class (Drills program, exercise 3).

</details>

### Exercise 4: Repair an Undersampled Probability

A model trained after keeping 5% of the majority rows ($\beta = 0.05$) says 0.60 for a case. What is the repaired probability?

<details>
<summary>Show Model Answer</summary>

The undersampling multiplied the odds by $1/\beta = 20$, so divide them back: the odds 1.5 become 0.075, a probability of $\beta p_s/(\beta p_s - p_s + 1) = 0.0698$ (Drills program, exercise 4).

</details>

```python
"""The computed answers to the exercises. Standard library only."""
# Exercise 1: the threshold from costs. A false alarm (an extra verification step) is assumed to cost 2; a missed account takeover is assumed to cost 1,200.
c_fp, c_fn = 2.0, 1200.0
tau = c_fp / (c_fp + c_fn)
print(f"exercise 1  threshold c_fp / (c_fp + c_fn) = {tau:.5f}  (odds {tau / (1 - tau):.5f}, about 1 in {1 / tau:.0f})")

# Exercise 2: a rare class in a big stream. 1,000,000 events, 500 attacks; the model catches 400 and raises 2,000 false alerts.
n, pos, tp, fp = 1_000_000, 500, 400, 2000
fn, tn = pos - tp, n - pos - fp
print(f"exercise 2  FPR = {fp / (fp + tn):.5f}, recall = {tp / pos:.3f}, precision = {tp / (tp + fp):.4f}, alerts that are false: {fp / (tp + fp):.3f}")

# Exercise 3: the balanced weights w_k = n / (2 n_k) for 49,500 benign and 500 fraud rows.
n0, n1 = 49_500, 500
n = n0 + n1
w0, w1 = n / (2 * n0), n / (2 * n1)
print(f"exercise 3  w0 = {w0:.5f}, w1 = {w1:.1f}; total weight of benign {n0 * w0:,.1f}, of fraud {n1 * w1:,.1f}")

# Exercise 4: undersampling. Keep 5% of the majority class (beta = 0.05). A model trained on that data says 0.60. What is the repaired probability?
beta, p_s = 0.05, 0.60
print(f"exercise 4  repaired p = beta p_s / (beta p_s - p_s + 1) = {beta * p_s / (beta * p_s - p_s + 1):.4f}; odds {p_s / (1 - p_s):.3f} divided by {1 / beta:.0f} is {p_s / (1 - p_s) * beta:.4f}")
```

Output:

```text
exercise 1  threshold c_fp / (c_fp + c_fn) = 0.00166  (odds 0.00167, about 1 in 601)
exercise 2  FPR = 0.00200, recall = 0.800, precision = 0.1667, alerts that are false: 0.833
exercise 3  w0 = 0.50505, w1 = 50.0; total weight of benign 25,000.0, of fraud 25,000.0
exercise 4  repaired p = beta p_s / (beta p_s - p_s + 1) = 0.0698; odds 1.500 divided by 20 is 0.0750
```

### Independent Challenge

Rerun Workflow 1 with `RandomUnderSampler(sampling_strategy=0.1)`, which keeps ten legitimate rows for every fraud, and report average precision, the mean predicted probability and the F1 at a validation-chosen threshold over the same five splits. Does a milder undersampling remove the loss of ranking quality that 1:1 caused? Say how many splits support your answer.

---

## 7. Common Mistakes and Troubleshooting

### Anti-Pattern 1: Reporting Accuracy

A model that never flags anything scored 0.99826 on the test rows; the best of three thresholds scored 0.99930. Report precision, recall and average precision with the base rate next to them.

### Anti-Pattern 2: Resampling Before the Split

```python
from imblearn.over_sampling import SMOTE
from sklearn.model_selection import train_test_split

# WRONG: copies and neighbours of training frauds end up in the test set
X_res, y_res = SMOTE().fit_resample(X, y)
X_tr, X_te, y_tr, y_te = train_test_split(X_res, y_res, stratify=y_res)

# RIGHT: split first, resample the training rows only, test on untouched rows
X_tr, X_te, y_tr, y_te = train_test_split(X, y, stratify=y)
X_tr, y_tr = SMOTE().fit_resample(X_tr, y_tr)
# inside cross-validation: imblearn.pipeline.Pipeline([("smote", SMOTE()), ("model", ...)])
```

Symptom: a random forest that "catches" 100% of the frauds (Workflow 4).

### Anti-Pattern 3: Reading Corrected Probabilities as Risks

After weighting or resampling the predicted probabilities are inflated (45 to 53 times here). Do not show them to a user or feed them to a cost calculation; repair or calibrate them first.

### Anti-Pattern 4: Using `predict()` and Its 0.5

`predict` applies the threshold 0.5. Take `predict_proba`, choose the threshold on a validation set, and keep it in configuration. Recent versions of scikit-learn provide `TunedThresholdClassifierCV` for this.

### Anti-Pattern 5: Tuning the Threshold on the Test Set

The threshold is a parameter: choose it on validation rows. With about 100 frauds per set the best-F1 threshold is noisy (its spread across the five splits was 0.4 log-odds for the plain model), so prefer a flat region of the cost curve to its single minimum.

---

## 8. Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Your fraud model has 99.9% accuracy and has not blocked a single fraud. Why?</strong></summary>

With 0.17% fraud a model that never flags anything scores 0.99827. Accuracy cannot tell the models apart: three real operating points differed by 0.0005 in accuracy and by 0.28 in precision (Program 1). Look at the confusion counts.

</details>

<details><summary><strong>Checkpoint 2: Weighting the fraud class improved recall. Did the model get better?</strong></summary>

It moved to a different operating point: at 0.5 recall went from 0.64 to 0.92 and precision from 0.874 to 0.061, while average precision stayed about the same (0.750 against 0.775). The same point can be reached by moving the threshold of the plain model.

</details>

### Checkpoint Quiz

1. Why is accuracy useless at a 0.17% fraud rate, and what do you report instead?
2. What does a class weight $w$ do to the odds a logistic regression reports?
3. In Workflow 1, which treatment lowered average precision, and by how much?
4. How do you choose a threshold from costs, and what does the formula assume?
5. Why must SMOTE be applied inside the training fold only?
6. What does the repair $\beta p_s / (\beta p_s - p_s + 1)$ undo?

<details><summary>Answers</summary>

1. A model that flags nothing is right 99.83% of the time. Report precision, recall, average precision and the confusion counts, with the base rate.
2. It multiplies them by about $w$ (intercept shifted by $\ln w$: 1.074 and 2.235 for $w = 3$ and $9$ in Program 2), so the probabilities are too high.
3. Random undersampling, from 0.775 to 0.462 (0.31). The other three treatments were 0.023 to 0.025 lower.
4. Flag when $p > c_{FP}/(c_{FP} + c_{FN})$, which assumes the probabilities are right (calibrated); with inflated probabilities repair them first.
5. Otherwise synthetic points between training frauds leak into the test rows: a forest scored recall 1.0000 against 0.78 on untouched rows.
6. The inflation of the odds by $1/\beta$ caused by keeping the majority class at rate $\beta$ (or by weighting the minority class by $1/\beta$).

</details>

---

## 9. Interview Practice

> [!interview]
> Your fraud model has 99.8% accuracy in validation and the business says it catches nothing. What went wrong and how do you fix it?

<details><summary>What a strong answer covers</summary>

- The base rate: predicting "legitimate" always is 99.83% accurate on this data; accuracy hides the rare class.
- Report precision, recall, average precision, confusion counts and the base rate; use the precision-recall curve rather than ROC.
- Choose the threshold from costs on a validation set; then say what you would measure after launch (precision at the chosen threshold, drift of the fraud rate).

</details>

> [!interview]
> Would you use SMOTE here?

<details><summary>What a strong answer covers</summary>

- Say what was measured: on the credit-card data SMOTE behaved like class weights and random oversampling (average precision 0.752 against 0.775 plain), and multiplied the predicted probabilities by about 46.
- Cite the evidence from the literature that imbalance corrections inflate probabilities and do not improve discrimination (van den Goorbergh et al.), and say it might help for other models or data and must be tested.
- Mention the leak: resample inside the training fold only; and the alternatives: threshold, weights, a model that handles imbalance.

</details>

> [!interview]
> How do class weights relate to moving the threshold?

<details><summary>What a strong answer covers</summary>

- For a calibrated model, a weight $w$ on the positive class multiplies the odds by $w$, so a threshold of 0.5 on the weighted model flags what a threshold of $1/(1 + w)$ flags on the unweighted one (Program 1); in practice the equivalence is approximate (Program 2: the slope moved too).
- The consequence: weights change the probabilities; if you need them, repair or calibrate.

</details>

---

## Further Reading and Sources

- [van den Goorbergh, van Smeden, Timmerman and Van Calster, "The harm of class imbalance corrections for risk prediction models" (JAMIA 2022)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9382395/) — the open-access paper; its abstract is quoted in this module.
- [Dal Pozzolo's publications page](https://dalpozz.github.io/) — lists "Calibrating Probability with Undersampling for Unbalanced Classification" (Dal Pozzolo, Caelen, Johnson and Bontempi, 2015), the paper the data set asks to be cited with, on correcting the probabilities of an undersampled model (Workflow 2).
- [OpenML: credit-card fraud data (id 1597)](https://www.openml.org/search?type=data&id=1597) — the data, its description and its terms.
- [Chawla, Bowyer, Hall and Kegelmeyer, "SMOTE: Synthetic Minority Over-sampling Technique" (JAIR 2002)](https://www.jair.org/index.php/jair/article/view/10302) — the method.
- [Saito and Rehmsmeier, "The Precision-Recall Plot Is More Informative than the ROC Plot When Evaluating Binary Classifiers on Imbalanced Datasets" (PLOS ONE 2015)](https://doi.org/10.1371/journal.pone.0118432) — why ROC flatters a rare class.
- [scikit-learn: tuning the decision threshold for class prediction](https://scikit-learn.org/stable/modules/classification_threshold.html) — `TunedThresholdClassifierCV` and `FixedThresholdClassifier`.
- [imbalanced-learn documentation](https://imbalanced-learn.org/stable/) — the samplers of Workflows 1 and 4 and the pipeline that resamples inside each fold.

## Cheat Sheet

> [!cheatsheet] Class imbalance
> ### The moves
> - `LogisticRegression(class_weight="balanced")`: weights $n/(2 n_k)$; a fraud counts 578.3 times a legitimate row at 0.17%.
> - `RandomUnderSampler`, `RandomOverSampler`, `SMOTE` from imbalanced-learn, with `.fit_resample(X_train, y_train)`.
> - `imblearn.pipeline.Pipeline`: resamples inside each cross-validation fold only.
> - `average_precision_score`, `precision_recall_curve`: judge the rare class; `model.predict_proba(X)[:, 1]`, then your own threshold.
> - Repair after a weight $1/\beta$: $p = \beta p_s / (\beta p_s - p_s + 1)$.
>
> ### Decide
> - Ranking only: plain model, average precision.
> - Flagging: threshold from $c_{FP}/(c_{FP} + c_{FN})$ on validation rows; prefer a flat region of the cost curve.
> - Probabilities needed: repair after weights or resampling, then calibrate.
> - Weights or resampling required: test them against the plain model on several splits.
>
> ### Numbers worth remembering
> - 492 frauds in 284,807 transactions: 0.173%; never flagging scores 0.99827.
> - Average precision: plain 0.775, weights 0.750, oversampling 0.750, SMOTE 0.752, undersampling 0.462 (5 splits).
> - Mean predicted probability over the true rate: plain 1.01, corrected 45.8 to 53.1.
> - Cost at 0.5: 5,589; at the cost-based 0.040: 3,855; at 0.020: 3,721; flag nothing: 12,837.
> - Random forest recall: 1.00 when oversampling before the split, 0.78 to 0.80 after.
>
> ### Traps
> - Accuracy of 99.8%: the model may flag nothing.
> - `predict()` uses 0.5; weights and resampling make 0.5 meaningless as a risk.
> - Resampling before the split: recall 1.0000 on a forest that really catches 0.78.
> - Inflated probabilities (45 to 53 times) read as risks.
> - A threshold tuned on about 100 frauds is noisy: do not trust the single minimum.
>
> ### Before you ship
> - [ ] Precision, recall and average precision are reported with the base rate.
> - [ ] The threshold comes from costs on validation rows, and is in configuration.
> - [ ] Any resampling is inside the training fold.
> - [ ] Probabilities shown to users or used in cost sums are repaired or calibrated.

## Next

Continue to **[Module 07: Support Vector Machines and Maximum-Margin Classifiers](../07-support-vector-machines-and-max-margin/README.md)**, which draws a decision boundary by maximising a margin instead of fitting probabilities.
