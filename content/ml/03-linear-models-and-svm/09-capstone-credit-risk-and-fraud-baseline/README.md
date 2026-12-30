# Module 09: Capstone: Credit Risk and Fraud Baseline Model

**Optional warm-up:** [Download the 03-credit-threshold starter and checker](/downloads/ml/03-credit-threshold.zip). Extract it, complete `starter.py`, and run `python check.py`. This small check prepares one skill for the full assignment below.

> **Prerequisites:** [Track 03, Module 04: Logistic Regression, Log-Loss, and Odds Ratios](../04-logistic-regression-and-odds-ratios/README.md), [Module 06: Handling Class Imbalance](../06-handling-class-imbalance-weights-smote-thresholds/README.md) and [Module 08: The Kernel Trick and RBF SVMs](../08-the-kernel-trick-and-rbf-svms/README.md). The harness uses the ideas of those modules and does not depend on their exact text.  
> **Estimated Time:** 120-150 minutes with the lab and the programs  
> **Target Audience:** Engineers who are about to build the first model for a lending, fraud or other risk decision, where errors cost different amounts and someone will one day ask why an applicant was refused.
>
> [!TIP]
> **The Golden Rule of a Risk Baseline:** **Judge it by what its errors cost, and test the pipeline, not only the score.** On the German credit data a model that is wrong about the applicant more often (accuracy 0.596) is cheaper than one that is right more often (0.714), because a bad applicant who is approved costs five times as much as a good one who is refused. And a run that looks better than the reference (cost 0.519 against 0.540) can be the run that leaked the label. Fix the cut-off from cost on out-of-fold scores, keep preprocessing inside the fold, and run checks that do not look at the score.

---

## Why This Matters

**The data set arrives with its own cost matrix, and with a baseline that beats the obvious model.** The Statlog German Credit data (Hofmann, University of Hamburg, via UCI; CC BY 4.0) has 1,000 applicants, 700 good and 300 bad, and its documentation says "it is worse to class a customer as good when they are bad (5), than it is to class a customer as bad when they are good (1)". With those costs, approving everyone costs 1.5 per applicant and has an accuracy of 0.700; refusing everyone costs 0.700 and has an accuracy of 0.300. A model is only worth something if it beats the cheaper of the two, which most of the broken pipelines of this module do not (16 of 63 logistic regressions and 28 of 63 SVMs cost more than refusing everyone). The reason to start with a linear baseline in lending is also a matter of record: in May 2022 the Consumer Financial Protection Bureau published Circular 2022-03, whose answer to the question of whether a creditor may use a complex algorithm and still give reasons is that the rules "do not permit creditors to use complex algorithms when doing so means they cannot provide the specific and accurate reasons" for an adverse action. A logistic regression gives its reasons as a sum (Section 3).

The module builds that baseline, a logistic regression and an RBF SVM, with scaling fitted on the training rows, one 0/1 column per category level, balanced class weights, and $C$ and the cut-off chosen on cost. Then it puts back six mistakes of the kind found in real code, one at a time and in every combination, 64 runs for each of two models, each averaged over 20 random splits, and runs eight checks. The reference costs 0.540 per applicant (logistic regression) and 0.560 (SVM) and passes all eight. Of the 63 broken combinations of the logistic regression, 48 have a *higher accuracy* than the reference (0.596), 34 cost within 5% of it, and 33 of those 34 fail a check. The module is about the checks.

---

## Build It Up: From Ten Applicants to a Tested Baseline

### By Hand: Ten Real Applicants and a Cut-Off

Real data: ten applicants of the German credit data, picked as every 25th of the 250 test applicants of one split once they are sorted by the reference logistic regression's probability of "bad" ($p$, rounded to two places; the model is trained with balanced class weights, so its $p$ is not a true probability, see Section 2). Costs: approving a bad applicant 5, refusing a good one 1.

| Row | Months | Amount (DM) | $p$ | Bad? |
| :--- | ---: | ---: | ---: | :---: |
| 550 | 12 | 996 | 0.05 | no |
| 732 | 8 | 760 | 0.11 | no |
| 968 | 42 | 7,166 | 0.17 | no |
| 493 | 6 | 368 | 0.25 | no |
| 195 | 9 | 1,501 | 0.32 | **yes** |
| 126 | 12 | 701 | 0.42 | no |
| 339 | 10 | 1,521 | 0.56 | no |
| 485 | 6 | 1,209 | 0.66 | **yes** |
| 157 | 12 | 339 | 0.75 | no |
| 170 | 15 | 950 | 0.90 | **yes** |

Refuse everyone with $p$ at or above the cut-off. Find the total cost at the cut-off 0.5, the default of a model's `predict()`, and compare it with refusing everybody and approving everybody. Then find the cheapest cut-off, and say where the break-even should be if the model's $p$ were the true chance $q$ of default.

**Pause here.** Before you read on: at 0.5, which applicants are refused, and what do the three bad applicants cost you?

<details><summary>Check your answer</summary>

At 0.5 the applicants refused are rows 339, 485, 157 and 170. That catches two of the three bad applicants (rows 485 and 170) and refuses two good ones (339 and 157), costing $2\cdot1$; row 195, a bad one at $p = 0.32$, is approved and costs 5: a total of 7, or 0.70 per applicant, the same as refusing everyone (7 good applicants refused, $7\cdot1 = 7$). Approving everyone costs $3\cdot5 = 15$, or 1.50 per applicant. The break-even is where refusing and approving cost the same: $1\cdot(1 - q) = 5q$, so $q = 1/6 = 0.1667$. A model trained with balanced class weights multiplies the odds of "bad" by good/bad = 525/225 = 2.333 (Section 2), so on its $p$ the cut-off is at odds $0.2\cdot2.333 = 0.467$, which is $p = 0.318$. At that cut-off the refused applicants are rows 195, 126, 339, 485, 157 and 170: three good ones cost 3 and no bad one is approved, a total of 3, or 0.30 per applicant. Every cut-off from 0.05 to 0.90 is printed by the program below; the cheapest is 0.32. Ten applicants prove nothing about a model, but they show the shape: the default cut-off cost 7, the cost-based one 3.

</details>

```python
"""The hand-sized version of the capstone. Data: ten real applicants of the German credit data (Statlog, UCI, CC BY 4.0), picked as every 25th of the
250 test applicants of split 0 once sorted by the reference logistic regression's score. Columns: row of german.data (counting from 0), label (1 = bad),
and p, the reference model's probability of "bad" (rounded to two places; the model is trained with balanced class weights). Standard library only."""
APPLICANTS = [  # (row, duration in months, credit amount in DM, p, bad)
    (550, 12, 996, 0.05, 0), (732, 8, 760, 0.11, 0), (968, 42, 7166, 0.17, 0), (493, 6, 368, 0.25, 0), (195, 9, 1501, 0.32, 1),
    (126, 12, 701, 0.42, 0), (339, 10, 1521, 0.56, 0), (485, 6, 1209, 0.66, 1), (157, 12, 339, 0.75, 0), (170, 15, 950, 0.90, 1),
]
FN_COST, FP_COST = 5, 1  # approving a bad applicant costs 5, refusing a good one costs 1 (the cost matrix that comes with the data)


def cost(cut):
    """Total cost when every applicant with p >= cut is refused."""
    total = 0
    for row, months, amount, p, bad in APPLICANTS:
        refused = p >= cut
        if bad and not refused:
            total += FN_COST
        elif not bad and refused:
            total += FP_COST
    return total


n = len(APPLICANTS)
print("== by hand: the two do-nothing rules ==")
bad_count = sum(a[4] for a in APPLICANTS)
print(f"{bad_count} of {n} applicants are bad.")
print(f"approve everyone: {bad_count} bad approved x {FN_COST} = {bad_count * FN_COST}, per applicant {bad_count * FN_COST / n:.2f}")
print(f"refuse everyone: {n - bad_count} good refused x {FP_COST} = {(n - bad_count) * FP_COST}, per applicant {(n - bad_count) * FP_COST / n:.2f}")

print()
print("== the cut-off at 0.5, the default of a model's predict() ==")
for cut in (0.5,):
    refused = [a[0] for a in APPLICANTS if a[3] >= cut]
    print(f"cut {cut}: refuse rows {refused}; total cost {cost(cut)}, per applicant {cost(cut) / n:.2f}; accuracy {sum((a[3] >= cut) == bool(a[4]) for a in APPLICANTS) / n:.2f}")

print()
print("== the break-even: refuse when 1 * (1 - q) < 5 * q, where q is the true chance of bad ==")
q = FP_COST / (FP_COST + FN_COST)
print(f"refuse when q > {q:.4f} (one in six). The model's p is inflated by balanced weights: the odds are multiplied by good/bad in the training rows.")
good_over_bad = 525 / 225  # the 750 training applicants of split 0: 525 good, 225 bad
odds_cut = q / (1 - q) * good_over_bad
print(f"in p terms: odds {q / (1 - q):.3f} x {good_over_bad:.3f} = {odds_cut:.3f}, so p >= {odds_cut / (1 + odds_cut):.3f}")

print()
print("== every possible cut-off on these ten ==")
best = None
for cut in sorted({a[3] for a in APPLICANTS}):
    c = cost(cut)
    best = c if best is None or c < best else best
    print(f"refuse p >= {cut:.2f}: cost {c:2d}, per applicant {c / n:.2f}")
print(f"the cheapest costs {best}, per applicant {best / n:.2f}; at 0.5 the same model costs {cost(0.5)}")
```

Observed output:

```text
== by hand: the two do-nothing rules ==
3 of 10 applicants are bad.
approve everyone: 3 bad approved x 5 = 15, per applicant 1.50
refuse everyone: 7 good refused x 1 = 7, per applicant 0.70

== the cut-off at 0.5, the default of a model's predict() ==
cut 0.5: refuse rows [339, 485, 157, 170]; total cost 7, per applicant 0.70; accuracy 0.70

== the break-even: refuse when 1 * (1 - q) < 5 * q, where q is the true chance of bad ==
refuse when q > 0.1667 (one in six). The model's p is inflated by balanced weights: the odds are multiplied by good/bad in the training rows.
in p terms: odds 0.200 x 2.333 = 0.467, so p >= 0.318

== every possible cut-off on these ten ==
refuse p >= 0.05: cost  7, per applicant 0.70
refuse p >= 0.11: cost  6, per applicant 0.60
refuse p >= 0.17: cost  5, per applicant 0.50
refuse p >= 0.25: cost  4, per applicant 0.40
refuse p >= 0.32: cost  3, per applicant 0.30
refuse p >= 0.42: cost  8, per applicant 0.80
refuse p >= 0.56: cost  7, per applicant 0.70
refuse p >= 0.66: cost  6, per applicant 0.60
refuse p >= 0.75: cost 11, per applicant 1.10
refuse p >= 0.90: cost 10, per applicant 1.00
the cheapest costs 3, per applicant 0.30; at 0.5 the same model costs 7
```

### The Slow Way: A Pipeline That Cannot Cheat

The cut-off in the table above was chosen by looking at the ten applicants it is scored on. A real pipeline may not do that: it chooses $C$ and the cut-off on **out-of-fold** scores of the training rows (every training row scored by a model that did not see it), and only then looks at the test rows once. The slow part is the number of fits: five values of $C$, five folds each, plus the final fit, for two models, for each of 64 mistake combinations, on 20 splits is 66,560 fits. The harness below does it, and an out-of-fold score is what keeps the cut-off honest.

The two leaks that no score shows can be tested on a hand-sized scale. Ten real applicants again (months, the status of the checking account, and the label), the first seven as "training" rows and the last three as "test" rows:

```python
"""Two leaks on a hand-sized scale. Data: ten real applicants of the German credit data (Statlog, UCI, CC BY 4.0): duration in months, status of the checking
account (A11 to A14) and the label (1 = bad). The first seven are 'training', the last three 'test'. Standard library only."""
ROWS = [(12, "A14", 0), (8, "A12", 0), (42, "A14", 0), (6, "A12", 0), (9, "A12", 1), (12, "A11", 0), (10, "A12", 0), (6, "A12", 1), (12, "A11", 0), (15, "A11", 1)]
TRAIN, TEST = ROWS[:7], ROWS[7:]


def standardise(train_months, fit_months):
    mean = sum(fit_months) / len(fit_months)
    sd = (sum((m - mean) ** 2 for m in fit_months) / len(fit_months)) ** 0.5
    return [round((m - mean) / sd, 3) for m in train_months]


def bad_share(rows, level):
    labels = [bad for _, lv, bad in rows if lv == level]
    return round(sum(labels) / len(labels), 3)


train_m = [r[0] for r in TRAIN]
print("== leak 1: the scaler looks at the test rows ==")
print("training durations standardised, scaler fitted on the training rows:", standardise(train_m, train_m))
print("training durations standardised, scaler fitted on all ten rows      :", standardise(train_m, [r[0] for r in ROWS]))
test_changed = [r[0] for r in TEST[:-1]] + [60]  # the last test applicant now asks for 60 months, not 15
print("... and again after one test duration changes from 15 to 60 months:")
print("  fitted on the training rows:", standardise(train_m, train_m), "(did not move)")
print("  fitted on all ten rows     :", standardise(train_m, train_m + test_changed), "(moved)")

print()
print("== leak 2: a column built from the label, over all rows ==")
for level in ("A11", "A12", "A14"):
    print(f"share of bad applicants with checking status {level}: training rows only {bad_share(TRAIN, level)}, all ten rows {bad_share(ROWS, level)}")
flipped = ROWS[:-1] + [(15, "A11", 0)]  # the last applicant's label is flipped
print(f"flip the label of the last (test) applicant: share for A11 over all rows goes {bad_share(ROWS, 'A11')} -> {bad_share(flipped, 'A11')};")
n_a11 = sum(1 for r in TRAIN if r[1] == "A11")
print(f"the {n_a11} training row(s) with A11 get a feature value that moved by {abs(bad_share(ROWS, 'A11') - bad_share(flipped, 'A11')):.3f} because of a label they never saw.")
print()
print("the check: change the test rows or the test labels, rebuild the training features, and compare. Any difference is a leak.")
```

Observed output:

```text
== leak 1: the scaler looks at the test rows ==
training durations standardised, scaler fitted on the training rows: [-0.186, -0.532, 2.413, -0.705, -0.445, -0.186, -0.359]
training durations standardised, scaler fitted on all ten rows      : [-0.12, -0.521, 2.886, -0.722, -0.421, -0.12, -0.321]
... and again after one test duration changes from 15 to 60 months:
  fitted on the training rows: [-0.186, -0.532, 2.413, -0.705, -0.445, -0.186, -0.359] (did not move)
  fitted on all ten rows     : [-0.33, -0.562, 1.408, -0.678, -0.504, -0.33, -0.446] (moved)

== leak 2: a column built from the label, over all rows ==
share of bad applicants with checking status A11: training rows only 0.0, all ten rows 0.333
share of bad applicants with checking status A12: training rows only 0.25, all ten rows 0.4
share of bad applicants with checking status A14: training rows only 0.0, all ten rows 0.0
flip the label of the last (test) applicant: share for A11 over all rows goes 0.333 -> 0.0;
the 1 training row(s) with A11 get a feature value that moved by 0.333 because of a label they never saw.

the check: change the test rows or the test labels, rebuild the training features, and compare. Any difference is a leak.
```

This is the test the harness runs on the full data. If the training features change when you change the test rows, or when you flip the test labels, the pipeline has seen what it should not.

### One Change at a Time: Six Steps to the Reference

Each step is measured on one split of 750 training and 250 test applicants (the numbers are from Workflow 2, a single split, and are not a ranking).

1. **Do nothing.** Approve everyone: 1.500 per applicant. Refuse everyone: 0.700.
2. **A logistic regression at the default cut-off** (balanced weights, $C = 1$): accuracy 0.716 and cost 0.668, about as expensive as refusing everyone; it flags 98 of 250.
3. **A cost-based cut-off**, chosen on the 750 out-of-fold scores: probability 0.273, test cost 0.476, accuracy 0.636, 152 of 250 applicants flagged and 68 of the 75 bad ones caught.
4. **The cut-off the maths predicts**, 0.318 from the cost ratio and the class weights: test cost 0.516. The two cut-offs differ because 750 out-of-fold scores give a noisy minimum; on one split of 250 applicants neither is "right".
5. **An RBF SVM** with the same pipeline: test cost 0.480, accuracy 0.648, 558 support vectors of 750.
6. **Put the checks around it** (Section 1), and measure every mistake in every combination.

![The cost per applicant of the reference logistic regression against the cut-off](images/cost-vs-cutoff.svg)

### Try It: Put the Mistakes Back

The lab below holds the measured table of the harness (Workflow 1): both models, all 64 combinations of six mistakes, mean of 20 random splits of 750 training and 250 test applicants, and the pass or fail of eight checks. The bars compare the cost per applicant of your run with the reference and with the two do-nothing rules.

<!-- play: m3-credit-baseline-lab -->

Things to try:

- **Switch on only "cut-off at the default" (logistic regression).** The cost is 0.612, 13% above the reference's 0.540, and the accuracy is 0.714, *higher* than the reference's 0.596. 42.3% of applicants are refused against 63.6%, and recall of bad applicants falls to 0.728 from 0.887. Checks 4, 6 and 7 fail.
- **Switch on only "column made from the label".** The cost falls to 0.519, 4% below the reference, and recall is 0.875. Only check 2 fails (the training features move when the test labels flip). For the SVM the same mistake gives 0.511, 9% below its reference, and checks 2 and 8 fail. A baseline that improves for no reason you chose is a leak until shown otherwise.
- **Switch on only "no class weights".** The cost is 0.550 for the logistic regression and 0.553 for the SVM, a wash against 0.540 and 0.560 (the spread of one split is 0.05), and all eight checks pass. With the cut-off chosen on cost the weights hardly matter.
- **Now add "cut-off at the default" to it.** Without weights *and* with the default cut-off the logistic regression costs 0.991, worse than refusing everyone (0.700): it flags 18.3% of applicants and catches 38.5% of the bad ones. The SVM costs 1.284, flags 7.2% and catches 16.0%.
- **Switch on "scaler sees the test rows".** The cost is 0.541, the same as the reference; check 1 fails. A mistake with no visible effect on this data is still a mistake: nothing in the score warns you.
- **Switch on all six.** The logistic regression costs 0.939 and has an accuracy of 0.749, a recall of 0.427, and all of checks 1 to 7 fail. The three-mistake run "scaler sees the test rows, C chosen by accuracy, column made from the label" has the lowest cost of all 64 (0.514), and fails checks 1, 2 and 5.

![Accuracy against mean cost for 128 runs](images/accuracy-vs-cost.svg)

---

## 1. The Design of the Harness

```mermaid
flowchart LR
    Data["German credit data<br/>1,000 applicants, 300 bad<br/>18 inputs, 20 random splits"] --> Ref["Reference baseline<br/>logistic regression or RBF SVM<br/>C and cut-off from cost"]
    Switches["Six switchable mistakes"] --> Ref
    Ref --> Checks["Eight checks<br/>features, choices, recall,<br/>cost, too good"]
    Checks --> Table["Measured table<br/>64 runs x 2 models,<br/>read by the lab"]
```

1. **The data and the inputs.** 7 numeric columns (duration, credit amount, instalment rate, residence, age, number of credits, people liable) and 11 categorical columns (48 category levels: checking account, credit history, purpose, savings, employment, other debtors, property, other instalment plans, housing, job, telephone). Two columns of the file are left out on purpose: the personal status and sex of the applicant, and the foreign-worker flag. They are the kind of column that a lending rule may not use, and a model that keeps them has to be defended on grounds this module does not examine. Dropping a column does not remove what the others reveal about it; this module does not test for that.
2. **The reference.** Numeric columns standardised with the training rows' mean and spread, categories as 0/1 columns, balanced class weights, $C$ from $\{0.01, 0.1, 1, 10, 100\}$ and the cut-off both chosen on 5-fold out-of-fold scores of the training rows by the lowest cost, then one fit on all training rows and one look at the test rows. The SVM is `SVC(kernel="rbf", gamma="scale")`.
3. **The six switches.** A scaler fitted on all 1,000 rows before the split; categories as one integer code each (also the unordered ones); no class weights; the default cut-off (score 0, probability 0.5) instead of the cost-based one; $C$ chosen by cross-validated accuracy; and eleven extra columns holding the share of bad applicants in the applicant's own category, counted over all rows including the test rows.
4. **The eight checks.** (1) the training features do not change when the test rows change; (2) they do not change when the test labels flip; (3) every category level has its own 0/1 column; (4) the cut-off comes from cost on out-of-fold scores; (5) $C$ is chosen on the cost you ship on; (6) the recall of bad applicants is within 5 points of the reference; (7) the mean cost is within 5% of the reference; (8) it is not more than 5% *better* than the reference, a gain nobody designed. The thresholds were fixed from the reference run before any mistake was put back. Checks 1 to 5 look at how the pipeline was built, 6 to 8 at the means of 20 splits.
5. **The measurement.** Every one of the 64 combinations was run, for both models, on 20 stratified splits (750 training, 250 test applicants).

![Which checks catch which mistake, one at a time](images/checks-by-mistake.svg)

## 2. The Maths Under the Cut-Off and the Class Weights

**The break-even.** Refuse an applicant whose true chance of default is $q$ when the expected cost of refusing, $1\cdot(1 - q)$, is smaller than that of approving, $5q$. With a cost ratio $r$ (here 5), refuse when $q > 1/(1 + r)$: one in six. The cut-off is a property of the cost matrix; the model only supplies $q$.

**What class weights do to $p$.** Balanced weights give each bad applicant a weight of $n/(2n_{\text{bad}})$ and each good one $n/(2n_{\text{good}})$, so in the loss the two classes count equally and the model's odds are those of a population with equal classes: the true odds of default multiplied by $n_{\text{good}}/n_{\text{bad}}$ (2.333 in the training rows). The cost-optimal cut-off on the model's odds is $\tfrac{1}{r}\cdot\tfrac{n_{\text{good}}}{n_{\text{bad}}} = 0.467$, which is a $p$ of 0.318, not 1/6 and not 0.5. Exercise 4 does the arithmetic for other class ratios. That is a prediction about a model that is not wrong about its ranking; it is a statement about its scale. If you need a probability (an expected loss in money), calibrate it (Track 01, Module 06): the SVM's score is not a probability at all.

**Why choose the cut-off on out-of-fold scores.** The cost as a function of the cut-off is a step function of 750 scores; its minimum on the training rows is noisy. Workflow 2 shows it: the out-of-fold minimum is at $p = 0.273$ and the maths says 0.318, and the cost curve between them is nearly flat (the figure above). A cut-off chosen on the *test* rows would be tuned to them, and a cut-off chosen on in-sample training scores would be too optimistic, because the model has seen those rows.

**Reading a coefficient.** For a logistic regression the log-odds are $z = b + \sum_j w_jx_j$. A one-unit change in a standardised column multiplies the odds by $e^{w_j}$ (an odds ratio, not a probability ratio: from a base rate of 30%, an odds ratio of 0.42 gives a probability of 0.154, not 0.126; Exercise 3). Each column's term $w_j(x_j - \bar x_j)$ is its contribution to the log-odds of this applicant against the average applicant, so the columns with the largest positive terms are the ones that push the score towards refusal.

**Why a leaking scaler and a label column fail differently.** A scaler fitted on all rows changes the training features by a small amount that depends on the test rows (p2_leaks: the standardised duration of the first applicant went from $-0.186$ to $-0.120$); the label column makes a training feature depend on a test *label*, which is the information the model is being asked to predict. The first is a small bias in the estimate and, here, no visible effect on the cost (0.541 against 0.540); the second changes the cost by 4% to 9% in the flattering direction (0.519 and 0.511). Neither is visible in a score you do not compare with a reference.

---

## 3. Real Case Study: Reasons Are Part of the Product

The legal point is in the opening: Regulation B (12 CFR 1002.9) requires a creditor to give an applicant the principal reasons for an adverse action, and the CFPB's Circular 2022-03 says that using a complex algorithm does not excuse a creditor from giving specific and accurate ones. Nothing here is legal advice, and the module does not claim that the model below would satisfy the rule. What the baseline offers is a mechanical way to produce reasons.

The reference logistic regression of Workflow 2 has the eight largest coefficients below. The categories are those of the data's documentation: A41 = purpose "car (used)", A34 = critical account or credits elsewhere, A14 = no checking account, A46 = purpose "education", A31 = all credits at this bank paid back duly, A74 = employed 4 to 7 years, A102 and A103 = co-applicant and guarantor.

| Column | Coefficient | Odds ratio |
| :--- | ---: | ---: |
| purpose = A41 (car, used) | $-1.155$ | 0.31 |
| credit history = A34 (critical account) | $-1.087$ | 0.34 |
| checking account = A14 (none) | $-0.858$ | 0.42 |
| purpose = A46 (education) | $+0.741$ | 2.10 |
| credit history = A31 (paid back at this bank) | $+0.735$ | 2.09 |
| employment = A74 (4 to 7 years) | $-0.696$ | 0.50 |
| other debtors = A102 (co-applicant) | $+0.627$ | 1.87 |
| other debtors = A103 (guarantor) | $-0.614$ | 0.54 |

Two things in that table should make you slow down, not proud. A credit history of "all credits at this bank paid back duly" (A31) *raises* the odds of default (2.09), and "critical account" (A34) *lowers* them (0.34). In this data set that is how the data are, and the odds ratios are conditional on everything else in the model and shrunk by the L2 penalty: they are not statements about causes, and they would not survive being read to an applicant as advice. Read the codes in the data's documentation before you explain a coefficient: a reviewer, not the model, has to approve what goes in a reason. The second: the reasons for refusing applicant 332, the one with the highest score on the split (3.31), are the three columns with the largest positive terms against the average applicant: the duration of the loan (+1.052 to the log-odds), the credit amount (+0.457) and the purpose "car (new)" (+0.413). That is a list a person can read; an SVM with 558 support vectors cannot produce one directly.

---

## 4. Workflows

### Workflow 1: The Harness, 64 Combinations, Two Models, 20 Splits

This is the capstone itself, with NumPy, pandas, scikit-learn 1.10 and joblib, executed locally; the page shows the captured output (the libraries do not run in the page). It needs the file `german.data` from the UCI page (CC BY 4.0), and takes about three and a half minutes on four cores. It writes the runs to a JSON file that the figure generator `scripts/figures/ml/m03_09_capstone.py` and the lab read. `LogisticRegression(alpha=1/C)` is scikit-learn 1.10's spelling of the penalty strength; `C` is deprecated there.

```python
"""Capstone harness: a credit-risk baseline (logistic regression and an RBF SVM) on the German credit data, six mistakes that can be switched on, and eight checks.
Data: Statlog (German Credit Data), UCI, 1,000 applicants, CC BY 4.0, file german.data (space-separated, no header). 1 = good, 2 = bad.
Run: python w1_harness.py german.data runs.json"""
import json
import sys
import warnings

import numpy as np
import pandas as pd
from joblib import Parallel, delayed
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.svm import SVC

warnings.filterwarnings("ignore")
COLUMNS = ["checking", "duration", "history", "purpose", "amount", "savings", "employment", "rate", "personal", "debtors", "residence",
           "property", "age", "plans", "housing", "credits", "job", "liable", "phone", "foreign", "y"]
NUM = ["duration", "amount", "rate", "residence", "age", "credits", "liable"]
CAT = ["checking", "history", "purpose", "savings", "employment", "debtors", "property", "plans", "housing", "job", "phone"]
# "personal" (status and sex) and "foreign" (foreign worker) are left out on purpose: see the lesson
SWITCHES = ["leakscale", "codes", "noweights", "thr", "accsel", "leakcol"]
CHECKS = ["training features do not depend on the test rows", "training features do not depend on the test labels", "every category level has its own 0/1 column",
          "the cut-off comes from cost on out-of-fold scores", "the model is chosen on the cost you ship on", "recall of bad applicants within 5 points of the reference",
          "mean cost within 5% of the reference", "no gain over the reference of more than 5%"]
CS = [0.01, 0.1, 1.0, 10.0, 100.0]
FN_COST, FP_COST = 5.0, 1.0  # the cost matrix that comes with the data: approving a bad applicant costs 5, refusing a good one costs 1
SEEDS = 20

DATA = pd.read_csv(sys.argv[1], sep=" ", header=None, names=COLUMNS)
Y = (DATA["y"] == 2).to_numpy().astype(int)  # 1 = bad credit risk
LEVELS = {c: sorted(DATA[c].unique()) for c in CAT}
N_LEVELS = sum(len(v) for v in LEVELS.values())


def cost(y, flagged):
    """Mean cost per applicant: a bad applicant who is approved costs 5, a good applicant who is refused costs 1."""
    y, flagged = np.asarray(y), np.asarray(flagged).astype(bool)
    return float((FN_COST * np.sum((y == 1) & ~flagged) + FP_COST * np.sum((y == 0) & flagged)) / len(y))


def encode(tr, te, on, y=Y, rows=DATA):
    """Features of the training rows and the held-out rows. Returns (Xtr, Xte, number of 0/1 columns)."""
    fit_on = np.arange(len(rows)) if "leakscale" in on else tr  # the rows the scaler looks at: the mistake lets it see the test rows
    cols, scaled = [rows[NUM].to_numpy(float)], [True] * len(NUM)
    for c in CAT:
        if "codes" in on:  # one number per category: A11, A12, A13, A14 become 0, 1, 2, 3
            cols.append(rows[c].map({lv: k for k, lv in enumerate(LEVELS[c])}).to_numpy(float)[:, None])
            scaled.append(True)
        else:  # one 0/1 column per category level
            cols.append(np.stack([(rows[c] == lv).to_numpy(float) for lv in LEVELS[c]], axis=1))
            scaled += [False] * len(LEVELS[c])
    if "leakcol" in on:  # a column made from the label: the share of bad applicants in the applicant's category, over ALL rows
        for c in CAT:
            cols.append(rows[c].map(pd.Series(y).groupby(rows[c].to_numpy()).mean()).to_numpy(float)[:, None])
            scaled.append(True)
    X = np.hstack(cols)
    scaled = np.array(scaled)
    mu, sd = X[fit_on][:, scaled].mean(0), X[fit_on][:, scaled].std(0)
    X[:, scaled] = (X[:, scaled] - mu) / sd
    return X[tr], X[te], int((~scaled).sum())


def make(kind, C, weighted):
    cw = "balanced" if weighted else None
    if kind == "lr":
        return LogisticRegression(alpha=1.0 / C, class_weight=cw, max_iter=2000)  # scikit-learn 1.10: alpha = 1 / C
    return SVC(kernel="rbf", C=C, gamma="scale", class_weight=cw)


def best_cut(y, scores):
    """The score cut-off with the smallest cost on these scores (flag an applicant when score >= cut)."""
    cuts = np.unique(np.concatenate([[scores.min() - 1], scores]))
    return float(cuts[int(np.argmin([cost(y, scores >= t) for t in cuts]))])


def fit_one(kind, tr, te, on, seed):
    """The whole baseline for one split: choose C and the cut-off on the training rows only, then score the held-out rows."""
    Xtr, Xte, _ = encode(tr, te, on)
    ytr, yte = Y[tr], Y[te]
    weighted = "noweights" not in on
    folds = list(StratifiedKFold(5, shuffle=True, random_state=seed).split(Xtr, ytr))
    best = None
    for C in CS:
        oof = np.zeros(len(ytr))
        for a, b in folds:
            oof[b] = make(kind, C, weighted).fit(Xtr[a], ytr[a]).decision_function(Xtr[b])
        score = -float(np.mean((oof >= 0) == ytr)) if "accsel" in on else cost(ytr, oof >= best_cut(ytr, oof))
        if best is None or score < best[0]:
            best = (score, C, oof)
    _, C, oof = best
    cut = 0.0 if "thr" in on else best_cut(ytr, oof)
    s = make(kind, C, weighted).fit(Xtr, ytr).decision_function(Xte)
    flagged = s >= cut
    return [cost(yte, flagged), float(np.mean(flagged == yte)), float(np.mean(flagged[yte == 1])), float(np.mean(flagged)), float(roc_auc_score(yte, s)), C]


def split(seed):
    return train_test_split(np.arange(len(Y)), test_size=0.25, stratify=Y, random_state=seed)


def structural(on):
    """Checks 1 to 5, which look at how the features and the choices were made, not at a score."""
    tr, te = split(0)
    base = encode(tr, te, on)
    rows2 = DATA.copy()
    rows2.loc[te, NUM] = rows2.loc[te, NUM] * 3.0  # change the test rows: the training features must not move
    y2 = Y.copy()
    y2[te] = 1 - y2[te]  # flip the test labels: the training features must not move
    c1 = np.allclose(base[0], encode(tr, te, on, rows=rows2)[0])
    c2 = np.allclose(base[0], encode(tr, te, on, y=y2)[0])
    return [c1, c2, base[2] == N_LEVELS, "thr" not in on, "accsel" not in on]


def one_run(mask):
    on = {s for i, s in enumerate(SWITCHES) if mask >> i & 1}
    out = {}
    for kind in ("lr", "svm"):
        r = np.array([fit_one(kind, *split(seed), on, seed) for seed in range(SEEDS)])
        out[kind] = {"mean": r.mean(0).tolist(), "sd": r.std(0).tolist(), "cs": r[:, 5].tolist()}
    return mask, structural(on), out


if __name__ == "__main__":
    results = dict((m, (s, o)) for m, s, o in Parallel(n_jobs=4)(delayed(one_run)(m) for m in range(2 ** len(SWITCHES))))
    ref = {k: results[0][1][k]["mean"] for k in ("lr", "svm")}
    print(f"data: {len(Y)} applicants, {int(Y.sum())} bad ({Y.mean():.0%}); {len(NUM)} numeric columns and {N_LEVELS} category levels in {len(CAT)} categorical columns")
    print(f"do nothing: approve everyone costs {cost(Y, np.zeros(len(Y))):.3f} per applicant (accuracy {1 - Y.mean():.3f}); refuse everyone costs {cost(Y, np.ones(len(Y))):.3f} (accuracy {Y.mean():.3f})")
    runs = {"switches": SWITCHES, "checks": CHECKS, "seeds": SEEDS, "ref": ref, "runs": {}}
    for m, (st, out) in results.items():
        runs["runs"][str(m)] = {}
        for kind in ("lr", "svm"):
            mean = out[kind]["mean"]
            fails = [not ok for ok in st]
            fails.append(abs(mean[2] - ref[kind][2]) > 0.05)  # check 6: recall of bad applicants
            fails.append(mean[0] > 1.05 * ref[kind][0])  # check 7: cost
            fails.append(mean[0] < 0.95 * ref[kind][0])  # check 8: too good to be true
            bits = sum(1 << k for k, f in enumerate(fails) if f)
            runs["runs"][str(m)][kind] = {"fails": bits, "cost": mean[0], "acc": mean[1], "recall": mean[2], "flag": mean[3], "auc": mean[4], "cost_sd": out[kind]["sd"][0], "cs": out[kind]["cs"]}
    print()
    print(f"{'model':<6}{'run':<26}{'cost':>7}{'sd':>7}{'accuracy':>10}{'recall':>8}{'flagged':>9}{'AUC':>7}  checks failed")
    for kind in ("lr", "svm"):
        for m in [0] + [1 << i for i in range(len(SWITCHES))]:
            r = runs["runs"][str(m)][kind]
            name = "reference" if m == 0 else SWITCHES[m.bit_length() - 1]
            failed = [str(k + 1) for k in range(len(CHECKS)) if r["fails"] >> k & 1]
            print(f"{kind:<6}{name:<26}{r['cost']:>7.3f}{r['cost_sd']:>7.3f}{r['acc']:>10.3f}{r['recall']:>8.3f}{r['flag']:>9.3f}{r['auc']:>7.3f}  {','.join(failed) or 'none'}")
    print()
    for kind in ("lr", "svm"):
        broken = [r[kind] for m, r in runs["runs"].items() if m != "0"]
        silent = [r for r in broken if r["fails"] == 0]
        print(f"{kind}: of {len(broken)} broken combinations, {len(silent)} pass every check; "
              f"{sum(r['acc'] > ref[kind][1] for r in broken)} have a higher accuracy than the reference ({ref[kind][1]:.3f}); "
              f"{sum(r['cost'] <= ref[kind][0] * 1.05 for r in broken)} have a cost within 5% of the reference ({ref[kind][0]:.3f}); "
              f"{sum(r['cost'] > cost(Y, np.ones(len(Y))) for r in broken)} cost more than refusing everyone")
    json.dump(runs, open(sys.argv[2], "w"))
```

Observed output:

```text
data: 1000 applicants, 300 bad (30%); 7 numeric columns and 48 category levels in 11 categorical columns
do nothing: approve everyone costs 1.500 per applicant (accuracy 0.700); refuse everyone costs 0.700 (accuracy 0.300)

model run                          cost     sd  accuracy  recall  flagged    AUC  checks failed
lr    reference                   0.540  0.048     0.596   0.887    0.636  0.785  none
lr    leakscale                   0.541  0.049     0.596   0.886    0.635  0.784  1
lr    codes                       0.552  0.038     0.579   0.891    0.655  0.786  3
lr    noweights                   0.550  0.052     0.586   0.887    0.646  0.782  none
lr    thr                         0.612  0.084     0.714   0.728    0.423  0.785  4,6,7
lr    accsel                      0.556  0.033     0.580   0.887    0.652  0.781  5
lr    leakcol                     0.519  0.050     0.632   0.875    0.593  0.800  2
svm   reference                   0.560  0.062     0.578   0.885    0.653  0.785  none
svm   leakscale                   0.560  0.060     0.576   0.886    0.655  0.785  1
svm   codes                       0.532  0.040     0.560   0.923    0.694  0.795  3,8
svm   noweights                   0.553  0.085     0.586   0.885    0.645  0.784  none
svm   thr                         0.677  0.206     0.717   0.671    0.386  0.785  4,6,7
svm   accsel                      0.589  0.074     0.526   0.904    0.716  0.761  5,7
svm   leakcol                     0.511  0.056     0.610   0.899    0.630  0.802  2,8

lr: of 63 broken combinations, 1 pass every check; 48 have a higher accuracy than the reference (0.596); 34 have a cost within 5% of the reference (0.540); 16 cost more than refusing everyone
svm: of 63 broken combinations, 1 pass every check; 53 have a higher accuracy than the reference (0.578); 30 have a cost within 5% of the reference (0.560); 28 cost more than refusing everyone
```

Read the table. The reference passes all eight checks. "No class weights" passes all eight, for both models, and it is the one broken combination (of 63) that passes. The default cut-off fails three checks and has the highest accuracy of the single mistakes, and the column made from the label has the lowest cost, with the check that says so. The standard deviations are of the 20 split-to-split costs (0.048 for the reference logistic regression, 0.062 for the SVM), so the standard error of each mean is about 0.011 to 0.014: differences of 0.01 between means, such as the 0.540 and 0.541 of the scaler leak or the 0.552 and 0.540 of the integer codes, are not distinguishable. Integer codes for the SVM *lowered* the cost (0.532 against 0.560, which check 8 flagged as "too good"): several of the categorical columns (checking account, savings, employment) are ordered, so a code is not nonsense for them; the mistake is to apply it to the unordered ones, and what the check shows is a gain to explain, not a gain to ship.

### Workflow 2: The Reference on One Split, in Detail

```python
"""Workflow 2: the reference baseline on one split (seed 0), in detail. Needs w1_harness.py in the same folder and german.data as its first argument."""
import json
import sys

import numpy as np

import w1_harness as h

tr, te = h.split(0)
Xtr, Xte, _ = h.encode(tr, te, set())
ytr, yte = h.Y[tr], h.Y[te]
print(f"train {len(tr)} applicants ({ytr.sum()} bad), test {len(te)} applicants ({yte.sum()} bad)")
sig = lambda s: 1 / (1 + np.exp(-s))

for kind in ("lr", "svm"):
    folds = list(h.StratifiedKFold(5, shuffle=True, random_state=0).split(Xtr, ytr))
    best = None
    for C in h.CS:
        oof = np.zeros(len(ytr))
        for a, b in folds:
            oof[b] = h.make(kind, C, True).fit(Xtr[a], ytr[a]).decision_function(Xtr[b])
        cut = h.best_cut(ytr, oof)
        score = h.cost(ytr, oof >= cut)
        print(f"{kind}: C = {C:<6} out-of-fold cost {score:.3f} at the best cut-off")
        if best is None or score < best[0]:
            best = (score, C, oof, cut)
    _, C, oof, cut = best
    m = h.make(kind, C, True).fit(Xtr, ytr)
    s = m.decision_function(Xte)
    flagged = s >= cut
    tp, fp = int(np.sum(flagged & (yte == 1))), int(np.sum(flagged & (yte == 0)))
    fn, tn = int(np.sum(~flagged & (yte == 1))), int(np.sum(~flagged & (yte == 0)))
    print(f"{kind}: chosen C = {C}; cut-off on the score {cut:.3f}" + (f", that is a probability of {sig(cut):.3f}" if kind == "lr" else ""))
    print(f"{kind}: test cost {h.cost(yte, flagged):.3f}; flagged {int(flagged.sum())} of {len(te)}; caught {tp} of {int(yte.sum())} bad, refused {fp} good;"
          f" approved {fn} bad and {tn} good; accuracy {np.mean(flagged == yte):.3f}")
    print(f"{kind}: at the default cut-off 0: cost {h.cost(yte, s >= 0):.3f}, accuracy {np.mean((s >= 0) == yte):.3f}, flagged {int((s >= 0).sum())}")
    if kind == "lr":
        lr_s, lr_model = s, m
        odds_shift = (len(ytr) - ytr.sum()) / ytr.sum()  # balanced weights multiply the odds of "bad" by (good / bad) in the training rows
        theory = (odds_shift / 5) / (1 + odds_shift / 5)  # the true cut-off is p = 1/6, that is odds of 1/5
        print(f"theory: balanced weights multiply the odds by {odds_shift:.3f}, so the cut-off for the cost matrix is at probability {theory:.3f}; test cost there {h.cost(yte, sig(s) >= theory):.3f}")
        names = list(h.NUM) + [f"{c}={lv}" for c in h.CAT for lv in h.LEVELS[c]]
        w = lr_model.coef_[0]
        order = np.argsort(-np.abs(w))[:8]
        print("the eight largest coefficients (numeric columns standardised): odds ratio for one standard deviation, or for the 0/1 column")
        for j in order:
            print(f"  {names[j]:<22} coefficient {w[j]:+.3f}  odds ratio {np.exp(w[j]):.2f}")
        # the reasons for one refused applicant: each column's contribution to the score, against the average applicant of the training rows
        i = int(np.argmax(np.where(flagged, s, -1e9)))
        contrib = w * (Xte[i] - Xtr.mean(0))
        top = np.argsort(-contrib)[:3]
        print(f"applicant {te[i]} (row {te[i]} of the file) has the highest score {s[i]:.2f}; the three columns that push the score up most against the average applicant:")
        for j in top:
            print(f"  {names[j]:<22} contributes {contrib[j]:+.3f} to the log-odds")
    if kind == "svm":
        print(f"svm: {m.n_support_.sum()} support vectors of {len(tr)} training applicants")
    cuts = np.linspace(-3, 3, 61)
    if kind == "lr":
        json.dump({"cuts": cuts.tolist(), "cost_test": [h.cost(yte, s >= t) for t in cuts], "cost_oof": [h.cost(ytr, oof >= t) for t in cuts], "chosen": cut,
                   "p": [float(x) for x in sig(s)], "y": yte.tolist()}, open("w2.json", "w"))
```

Observed output:

```text
train 750 applicants (225 bad), test 250 applicants (75 bad)
lr: C = 0.01   out-of-fold cost 0.532 at the best cut-off
lr: C = 0.1    out-of-fold cost 0.511 at the best cut-off
lr: C = 1.0    out-of-fold cost 0.509 at the best cut-off
lr: C = 10.0   out-of-fold cost 0.532 at the best cut-off
lr: C = 100.0  out-of-fold cost 0.535 at the best cut-off
lr: chosen C = 1.0; cut-off on the score -0.981, that is a probability of 0.273
lr: test cost 0.476; flagged 152 of 250; caught 68 of 75 bad, refused 84 good; approved 7 bad and 91 good; accuracy 0.636
lr: at the default cut-off 0: cost 0.668, accuracy 0.716, flagged 98
theory: balanced weights multiply the odds by 2.333, so the cut-off for the cost matrix is at probability 0.318; test cost there 0.516
the eight largest coefficients (numeric columns standardised): odds ratio for one standard deviation, or for the 0/1 column
  purpose=A41            coefficient -1.155  odds ratio 0.31
  history=A34            coefficient -1.087  odds ratio 0.34
  checking=A14           coefficient -0.858  odds ratio 0.42
  purpose=A46            coefficient +0.741  odds ratio 2.10
  history=A31            coefficient +0.735  odds ratio 2.09
  employment=A74         coefficient -0.696  odds ratio 0.50
  debtors=A102           coefficient +0.627  odds ratio 1.87
  debtors=A103           coefficient -0.614  odds ratio 0.54
applicant 332 (row 332 of the file) has the highest score 3.31; the three columns that push the score up most against the average applicant:
  duration               contributes +1.052 to the log-odds
  amount                 contributes +0.457 to the log-odds
  purpose=A40            contributes +0.413 to the log-odds
svm: C = 0.01   out-of-fold cost 0.539 at the best cut-off
svm: C = 0.1    out-of-fold cost 0.541 at the best cut-off
svm: C = 1.0    out-of-fold cost 0.509 at the best cut-off
svm: C = 10.0   out-of-fold cost 0.593 at the best cut-off
svm: C = 100.0  out-of-fold cost 0.596 at the best cut-off
svm: chosen C = 1.0; cut-off on the score -0.522
svm: test cost 0.480; flagged 147 of 250; caught 67 of 75 bad, refused 80 good; approved 8 bad and 95 good; accuracy 0.648
svm: at the default cut-off 0: cost 0.632, accuracy 0.736, flagged 95
svm: 558 support vectors of 750 training applicants
```

---

## 5. Common Pitfalls

1. **Judging by accuracy.** Approving everyone has an accuracy of 0.700; the reference has 0.596, and 48 of 63 broken logistic regressions have a higher one. With costs of 5 and 1, accuracy ranks the runs almost backwards.
2. **Using the default cut-off.** A cut-off of 0.5 on a balanced-weight model refused 42.3% of applicants against 63.6% for the reference and cost 13% more (0.612); with no weights as well it cost 0.991.
3. **Choosing the cut-off or $C$ on the test rows,** or on in-sample scores. Use out-of-fold scores of the training rows, and look at the test rows once.
4. **Fitting the scaler before the split.** On this data it changed nothing you can see (0.541 against 0.540); check 1 is the only thing that notices. Put the scaler in the pipeline.
5. **Building a feature from the label.** A category's share of bad applicants over all rows looked like an improvement (0.519 and 0.511). Compute it from the training rows, inside the fold, if you use it at all.
6. **Believing a gain you did not design.** The three-mistake run with the lowest cost of the 64 (0.514 for the logistic regression) is the one with the label column.
7. **Reading a weighted model's $p$ as a probability.** Balanced weights multiply the odds by 2.333; the break-even is $p = 0.318$, not 1/6. Calibrate before you multiply by an exposure.
8. **Comparing means inside the noise.** The spread of one split is 0.05 in cost; a difference of 0.01 between two means of 20 splits is not a difference. Run more splits (Exercise 5).

---

## 6. Self-Check & Exercises

All five answers were computed by the program below (standard library only); the numbers are those of the harness.

```python
"""The computed answers to the exercises. Data: the German credit data (Statlog, UCI, CC BY 4.0) as summarised by the module's harness; the numbers used
are quoted in each print. Standard library only."""
import math

print("== exercise 1: the break-even cut-off for other cost ratios (a bad approval costs r, a good refusal costs 1) ==")
for r in (1, 5, 10, 20):
    print(f"r = {r:2d}: refuse when the true chance of bad is above {1 / (1 + r):.4f}")

print()
print("== exercise 2: at which bad rate does approving everyone beat refusing everyone (cost ratio 5)? ==")
for rate in (0.10, 1 / 6, 0.30):
    approve, refuse = 5 * rate, 1 * (1 - rate)
    print(f"bad rate {rate:.4f}: approve everyone {approve:.3f}, refuse everyone {refuse:.3f}")

print()
print("== exercise 3: reading an odds ratio (purpose = used car, coefficient -1.155; checking = no account, -0.858) ==")
for name, coef in (("purpose = A41", -1.155), ("checking = A14", -0.858)):
    odds = math.exp(coef)
    base = 0.30
    new_odds = base / (1 - base) * odds
    print(f"{name}: odds ratio {odds:.2f}; from a bad rate of {base:.0%} the odds {base / (1 - base):.3f} become {new_odds:.3f}, a probability of {new_odds / (1 + new_odds):.3f}")

print()
print("== exercise 4: the cut-off for a model trained with balanced class weights ==")
for good, bad in ((525, 225), (700, 300), (990, 10)):
    shift = good / bad
    odds = 1 / 5 * shift
    print(f"{good} good, {bad} bad in training: odds multiplied by {shift:.3f}; cut-off at p = {odds / (1 + odds):.3f}")

print()
print("== exercise 5: how many splits to know a cost to within 0.005? ==")
sd = 0.048  # the spread of the reference logistic regression's test cost over 20 splits of 250 applicants (Workflow 1)
for splits in (1, 20, 92, 400):
    print(f"{splits:3d} splits: standard error of the mean {sd / math.sqrt(splits):.4f}")
print(f"splits needed for 0.005: {(sd / 0.005) ** 2:.1f}")
```

Observed output:

```text
== exercise 1: the break-even cut-off for other cost ratios (a bad approval costs r, a good refusal costs 1) ==
r =  1: refuse when the true chance of bad is above 0.5000
r =  5: refuse when the true chance of bad is above 0.1667
r = 10: refuse when the true chance of bad is above 0.0909
r = 20: refuse when the true chance of bad is above 0.0476

== exercise 2: at which bad rate does approving everyone beat refusing everyone (cost ratio 5)? ==
bad rate 0.1000: approve everyone 0.500, refuse everyone 0.900
bad rate 0.1667: approve everyone 0.833, refuse everyone 0.833
bad rate 0.3000: approve everyone 1.500, refuse everyone 0.700

== exercise 3: reading an odds ratio (purpose = used car, coefficient -1.155; checking = no account, -0.858) ==
purpose = A41: odds ratio 0.32; from a bad rate of 30% the odds 0.429 become 0.135, a probability of 0.119
checking = A14: odds ratio 0.42; from a bad rate of 30% the odds 0.429 become 0.182, a probability of 0.154

== exercise 4: the cut-off for a model trained with balanced class weights ==
525 good, 225 bad in training: odds multiplied by 2.333; cut-off at p = 0.318
700 good, 300 bad in training: odds multiplied by 2.333; cut-off at p = 0.318
990 good, 10 bad in training: odds multiplied by 99.000; cut-off at p = 0.952

== exercise 5: how many splits to know a cost to within 0.005? ==
  1 splits: standard error of the mean 0.0480
 20 splits: standard error of the mean 0.0107
 92 splits: standard error of the mean 0.0050
400 splits: standard error of the mean 0.0024
splits needed for 0.005: 92.2
```

### Exercise 1: Break-Even for Other Cost Ratios

A bad approval costs $r$ and a good refusal costs 1. Where is the break-even chance of default for $r = 1, 5, 10, 20$?

<details><summary>Answer</summary>

$1/(1 + r)$: 0.5000, 0.1667, 0.0909 and 0.0476. With a cost ratio of 1 the break-even is the familiar 0.5, which is why the default cut-off is right only when errors cost the same.

</details>

### Exercise 2: When Would Approving Everyone Win?

At a cost ratio of 5, at what bad rate does approving everyone cost the same as refusing everyone?

<details><summary>Answer</summary>

At $5\cdot\text{rate} = 1 - \text{rate}$: a rate of 1/6 (0.8333 for both). The German data has 30% bad applicants (approve: 1.500, refuse: 0.700); at 10% approving everyone costs 0.500 against 0.900.

</details>

### Exercise 3: Read an Odds Ratio

The coefficient of "purpose = used car" is $-1.155$ and that of "no checking account" is $-0.858$. What does each do to the odds, and to a probability that starts at 30%?

<details><summary>Answer</summary>

Odds ratios 0.32 and 0.42. From a 30% base rate (odds 0.429) the odds become 0.135 and 0.182, which are probabilities of 0.119 and 0.154. A factor 0.42 on the odds is not a factor 0.42 on the probability (that would be 0.126).

</details>

### Exercise 4: The Cut-Off After Class Weights

What is the cut-off on $p$ for a model trained with balanced class weights when the training rows hold 525 good and 225 bad? And for 700 and 300? And for 990 and 10?

<details><summary>Answer</summary>

The odds are multiplied by good/bad: 2.333, 2.333 and 99.0, so the cut-off is at odds $0.2\cdot$ that, a $p$ of 0.318, 0.318 and 0.952. The class ratio, not the class count, sets it. With 99 good applicants for each bad one, a balanced model's $p$ is nearly 1 for anybody who should be refused, and a default cut-off of 0.5 refuses far too many.

</details>

### Exercise 5: How Many Splits?

The spread of the reference logistic regression's test cost over 20 splits is 0.048. How many splits are needed to know its mean to within 0.005?

<details><summary>Answer</summary>

The standard error is $0.048/\sqrt{k}$: 0.0480 for one split, 0.0107 for 20, 0.0050 for 92 and 0.0024 for 400. About 92 splits give 0.005.

</details>

---

## 7. Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Your new model has a higher accuracy than last week's. Is it better?</strong></summary>

Not on its own. In the module 48 of the 63 broken logistic regressions have a higher accuracy than the reference, and the default cut-off has the highest accuracy of the single mistakes (0.714) with a cost 13% above it. Compare cost, at a cut-off chosen on out-of-fold scores.

</details>

<details><summary><strong>Checkpoint 2: Cost fell by 4% after a feature change you did not expect to matter. Do you ship?</strong></summary>

Look for a leak first. The column made from the label lowered the cost by 4% (0.519) for the logistic regression and 9% for the SVM (0.511), and check 2 (flip the test labels, compare the training features) is what shows it.

</details>

<details><summary><strong>Checkpoint 3: A mistake changed nothing in the cost. Is it harmless?</strong></summary>

Not necessarily. The scaler fitted before the split cost 0.541 against 0.540; it fails check 1. "No class weights" changed the cost by 0.010 and passes every check, because with a cost-based cut-off it is close to harmless: but with the default cut-off added it cost 0.991.

</details>

### Checkpoint Quiz

1. Why is the cost-optimal cut-off $1/(1 + r)$, and what does it become for a model trained with balanced class weights?
2. On which scores are $C$ and the cut-off chosen, and why not on the test rows?
3. What does check 2 test, and which of the six mistakes fails it?
4. In the measurement, how many broken logistic regressions had a higher accuracy than the reference, and what does that say about accuracy as the metric?
5. Why does "no class weights" pass every check, and when does it stop being harmless?
6. Why are the checker's thresholds fixed from the reference run before the mistakes are put back?

<details><summary>Answers</summary>

1. Refuse when $1\cdot(1 - q) < r\cdot q$, so $q > 1/(1 + r)$. A balanced model's odds are the true odds times $n_{\text{good}}/n_{\text{bad}}$, so the cut-off on its $p$ is at odds $(1/r)\,n_{\text{good}}/n_{\text{bad}}$: 0.318 for $r = 5$ and a 7-to-3 class ratio.
2. On out-of-fold scores of the training rows. A cut-off chosen on the test rows is tuned to them; one chosen on in-sample scores is too optimistic.
3. That the training features do not depend on the test labels (flip them, rebuild, compare). The column made from the label fails it, for both models.
4. 48 of 63 (53 of 63 for the SVM). With costs 5 and 1, accuracy rewards refusing few applicants, which is the wrong direction.
5. The cut-off is chosen on cost, so the weights change the scale of the scores more than their order (0.550 against 0.540). With the default cut-off the missing weights leave the model approving almost everyone: cost 0.991 for the logistic regression, 1.284 for the SVM.
6. Thresholds chosen after seeing the mistakes are tuned to them. Fixed from the reference, they test what the checks catch that you did not plan for.

</details>

---

## 8. Interview practice

> [!interview]
> You have a first credit-risk model. How do you decide whether it is good enough to ship?

<details><summary>What a strong answer covers</summary>

- Name the cost matrix before the metric (5 and 1 in the German data) and compare with the do-nothing rules (approve everyone 1.500, refuse everyone 0.700 per applicant).
- Choose the cut-off on out-of-fold scores and look at the test rows once; report the spread over splits (0.048 here), not one number.
- Check the pipeline: training features unchanged when test rows or labels change, and a gain you cannot explain treated as a leak.

</details>

> [!interview]
> Your model improved the cost by 4% overnight after a small feature change. What do you do?

<details><summary>What a strong answer covers</summary>

- Suspect a leak first: a feature computed from the label over all rows lowered the cost by 4% to 9% here and failed only the check that flips the test labels.
- Rebuild the features after flipping the held-out labels and compare; compute any label-derived feature on the training fold only.
- Say what you would still not know: a leak that survives a flipped-label test must be found by reading the feature code.

</details>

> [!interview]
> Why is accuracy a bad metric for this problem, and what would you report instead?

<details><summary>What a strong answer covers</summary>

- Approving everyone scores 0.700, the reference 0.596 and the default cut-off 0.714; the cost goes the other way (1.500, 0.540, 0.612).
- Report the cost per applicant with the cost matrix, recall of bad applicants, the share refused, and the spread over splits.
- Say that the cost matrix is a business input: change the ratio and the cut-off moves.

</details>

> [!interview]
> A regulator asks why an applicant was refused. What can a logistic regression give you that a kernel SVM cannot?

<details><summary>What a strong answer covers</summary>

- A sum: each column's coefficient times its deviation from the average applicant, so the largest positive terms are the reasons (applicant 332: loan duration +1.052, amount +0.457, purpose new car +0.413).
- Caveats: odds ratios are conditional and shrunk, a reviewer has to approve the wording, and a dropped column can still leave proxies. Do not claim the model complies: that is a legal question.
- An SVM with 558 support vectors has no such sum over columns; you would need a separate explanation method, which is another thing to validate.

</details>

## Further Reading and Sources

- [Statlog (German Credit Data), UCI Machine Learning Repository (Hofmann; CC BY 4.0)](https://archive.ics.uci.edu/dataset/144/statlog+german+credit+data) — the data, the attribute coding and the cost matrix used throughout.
- [CFPB Circular 2022-03: Adverse action notification requirements in connection with credit decisions based on complex algorithms](https://www.consumerfinance.gov/compliance/circulars/circular-2022-03-adverse-action-notification-requirements-in-connection-with-credit-decisions-based-on-complex-algorithms/) — the statement about specific and accurate reasons quoted in the opening.
- [12 CFR 1002.9: Notifications (Regulation B)](https://www.law.cornell.edu/cfr/text/12/1002.9) — the text of the notification rule.
- [scikit-learn: Post-tuning the decision threshold for cost-sensitive learning](https://scikit-learn.org/stable/auto_examples/model_selection/plot_cost_sensitive_learning.html) — a worked example of choosing a cut-off from a cost matrix with `TunedThresholdClassifierCV`.
- [scikit-learn: `LogisticRegression`](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LogisticRegression.html) — `class_weight`, and `alpha` in place of `C` in 1.10.
- [Hsu, Chang and Lin, "A Practical Guide to Support Vector Classification"](https://www.csie.ntu.edu.tw/~cjlin/papers/guide/guide.pdf) — the grid search on this same data set, quoted in Module 08.

## Cheat Sheet

> [!cheatsheet] A risk baseline you can defend
> ### The moves
> - `StratifiedKFold(5)` and `decision_function` on each held-out fold: out-of-fold scores.
> - Cut-off: the score with the lowest cost on those scores (`best_cut` in the harness).
> - `LogisticRegression(alpha=1/C, class_weight="balanced")` and `SVC(kernel="rbf", gamma="scale", class_weight="balanced")`.
> - Rebuild the training features after changing test rows, then after flipping test labels: they must not move.
> - Run all 64 mistake combinations and read the table, not one score.
>
> ### Decide
> - Refuse when the true chance of default is above $1/(1 + r)$: 1/6 for a ratio of 5.
> - With balanced weights the cut-off on $p$ is at odds $(1/r)\cdot n_{\text{good}}/n_{\text{bad}}$: 0.318 for 525 good and 225 bad.
> - Compare with the do-nothing rules first: approve everyone 1.500, refuse everyone 0.700 per applicant.
> - A gain you did not design is a leak until explained.
>
> ### Numbers worth remembering
> - Reference cost 0.540 (logistic regression), 0.560 (SVM); accuracy 0.596 and 0.578.
> - Spread of one split 0.048 and 0.062: the mean of 20 splits has a standard error of about 0.011 to 0.014.
> - 48 of 63 broken logistic regressions have a higher accuracy than the reference; 33 of the 34 within 5% of its cost fail a check.
> - Default cut-off: cost 0.612, accuracy 0.714, 42.3% refused (reference 63.6%).
> - Column made from the label: cost 0.519 (logistic regression), 0.511 (SVM).
>
> ### Traps
> - Accuracy ranks the runs backwards at a cost ratio of 5.
> - Default cut-off with no class weights: cost 0.991, worse than refusing everyone (0.700).
> - Scaler fitted before the split: cost 0.541, no visible effect, check 1 fails.
> - A weighted model's $p$ is not a probability: odds are multiplied by 2.333.
> - Odds ratios are not probability ratios, and are conditional on the other columns.
>
> ### Before you ship
> - [ ] $C$ and the cut-off chosen on out-of-fold scores, from the cost matrix.
> - [ ] Training features unchanged when the test rows and the test labels change.
> - [ ] Cost beats refusing everyone, with the spread over splits.
> - [ ] Any gain over the last model explained, not assumed.
> - [ ] Reasons reviewed by a person; no claim of legal compliance from the model alone.

## Next

Continue to **[Track 04, Module 00: Decision Trees: Gini, Entropy, and Information Gain](../../04-decision-trees-and-gradient-boosting/00-decision-trees-gini-entropy-and-information-gain/README.md)**, where a model that is not a sum of columns gets its reasons from the splits it made.
