# Module 04: The Bias-Variance Tradeoff, Learning Curves, and Overfitting

> **Prerequisites:** [Module 03: Cross-Validation](../03-cross-validation-k-fold-stratified-and-time-based/README.md) and [Module 02: Splits and Data Leakage](../02-train-validation-test-splits-and-data-leakage/README.md).  
> **Estimated Time:** 100-120 minutes with the lab and the programs  
> **Target Audience:** ML engineers and data scientists who must decide what to do when a model is not good enough: more data, a bigger model, a simpler model, or stop

> [!TIP]
> **The Golden Rule of Model Diagnosis:** The error of a model on new data has three parts: the **noise** nobody can predict, the **bias** (what the model systematically gets wrong because it is too simple) and the **variance** (how much the model changes with the particular training sample because it is too flexible). Look at the **gap between training and validation scores** and at the **learning curve** before you change anything: a high gap says "variance: more data, a simpler model or regularization"; a high error with no gap says "bias: a richer model or better features"; and if more data stops helping, you have met the noise floor.

---

## Why This Matters

"The model is not good enough" has several different causes, and each has a different cure. Adding data to a model that is too simple does nothing; simplifying a model that already underfits makes it worse; tuning a model whose features lack the signal wastes weeks. The bias-variance decomposition is the tool that tells these cases apart, and it is checkable: you do not have to take it on trust, because you can measure bias and variance directly when you know the true function. This module does that in four languages, and then does the same diagnosis with real data using the two standard instruments, **learning curves** and **validation curves**.

It also ends with a warning that the textbook picture is incomplete: very flexible models that fit the training data exactly can still do well, a result known as **double descent** (section 3). The classical advice is still the right starting point for tabular data and small samples, but you need to know where it stops.

---

## Build It Up: Fits That Fit the Sample and Fits That Fit the Patients

### By Hand: Four Patients to Learn From, Two to Predict

Real data: 442 diabetes patients (the `diabetes` set that ships with scikit-learn, Efron, Hastie, Johnstone and Tibshirani, 2004). For each there is the body-mass index and a measure of disease progression one year later. Take six patients. Learn from the first four and keep the last two hidden:

| Patient | 0 | 1 | 2 | 3 | 4 (hidden) | 5 (hidden) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Body-mass index | 32.1 | 21.6 | 30.5 | 25.3 | 23.0 | 22.6 |
| Progression | 151 | 75 | 141 | 206 | 135 | 97 |

Three models predict progression from the index. **Degree 0** predicts one number for everyone (the mean of the four). **Degree 1** is the straight line that fits the four best. **Degree 3** is the one cubic curve that passes exactly through all four.

**Pause here.** On paper: what does degree 0 predict, and how far off is it for each hidden patient? Which of the three should have the smallest error on the four patients it learned from, and which will have the smallest error on the two it has not seen?

<details><summary>Check your answer</summary>

Degree 0 predicts the mean of 151, 75, 141 and 206, which is **143.25**. That is 8.25 above patient 4 (135) and 46.25 above patient 5 (97): a root-mean-square error of **33.2**. The cubic passes through all four patients, so its error on them is exactly **0.0**: the most flexible model always wins on the data it was fitted to. On the two hidden patients it is off by **36.3**, worse than the flat line's 33.2, and the straight line's 19.8 is the best of the three. The program below prints all of this.

</details>

![Three panels, each with four patients the curve is fitted to and two held out. Degree 0 (a flat line) has training error 46.5 and held-out error 33.2; degree 1 (a straight line) 43.1 and 19.8; degree 3, which passes through all four patients, 0.0 and 36.3.](images/four-patients-three-degrees.svg)

### The Slow Way: Draw Many Samples and Measure

Two patients say little. The direct way to see bias and variance is to draw many different samples of patients, fit every degree to every sample, and look at how the fits behave. The program does it with 60 samples of 20 patients and the degrees 0 to 6: 420 fits. Each of the 442 patients is predicted only by fits that never saw that patient, so the errors are honest. It also measures the **spread of the fits**: how far the predictions for the same patient move from sample to sample. That is the variance, measured, not assumed. The cost is that it needs a large population to draw from, which you almost never have.

### One Change at a Time: One Sample and Cross-Validation

The one change is to stop needing the population: take **one** sample of 20 and cut it into 5 folds of 4 patients (Module 03), fit every degree 5 times, and pick the degree with the lowest cross-validated error. That is 35 fits for the one sample instead of 420 for the sixty, and it is what you can do on real data. The program does both and uses the standard library only, so you can run it here.

```python
"""Bias and variance, measured. Real data: 442 diabetes patients (scikit-learn's diabetes set): body-mass index, and a measure of disease progression
one year after the baseline visit. A polynomial of a chosen degree predicts progression from the body-mass index. Written with the standard library only."""
import random

BMI = [
    32.1, 21.6, 30.5, 25.3, 23, 22.6, 22, 26.2, 32.1, 30, 18.6, 28, 23.7, 26.2, 24, 24.7,
    30.3, 27.5, 25.4, 24.7, 21.1, 24.3, 26, 32, 29.7, 25.2, 19.2, 31.9, 24.4, 25.8, 30.5, 20.3,
    38, 21.7, 20.5, 23.5, 28.5, 27.4, 33, 27.7, 25.6, 20.1, 25.4, 24.2, 32.7, 23.1, 25.3, 19.6,
    22.5, 27.7, 25.7, 27.9, 25.5, 24.9, 28.7, 21.8, 30.2, 20.5, 20.4, 24, 26, 26.8, 25.7, 22.9,
    24, 24.1, 24.7, 25, 23.6, 22.1, 19.9, 29.5, 26, 24.5, 26.6, 23.5, 29, 23, 21, 22.9,
    27.5, 24.3, 23.1, 27.3, 22.7, 33, 19.4, 25.8, 22.6, 21.9, 24, 31.2, 26.8, 20.4, 24.8, 21,
    27.3, 34.6, 25.9, 20.4, 28, 22.2, 29, 30.2, 32.4, 23.4, 19.3, 31, 30.6, 25.5, 23.4, 26.8,
    28.3, 27.7, 36.6, 26.5, 31.8, 24.4, 25.4, 22, 26.8, 28, 33.9, 29.6, 28.6, 25.6, 20.7, 26.2,
    20.6, 27.9, 35.3, 19.9, 24.4, 21.4, 30.4, 31.6, 18.8, 31, 36.7, 32.1, 27.7, 30.8, 27.5, 26.9,
    30.7, 38.3, 31.9, 35, 27.8, 25.9, 32.9, 26, 26.3, 22.3, 28.3, 32, 25.4, 23.3, 20.3, 30.4,
    20.6, 32.3, 29.2, 33.1, 24.6, 20.2, 20.8, 32.8, 31.9, 23.9, 24.5, 22.1, 33, 19, 27.3, 22.8,
    28.2, 28.9, 25.6, 24.9, 26.8, 22.4, 26.9, 23.1, 28.6, 24.7, 30.3, 21.3, 26.1, 20.2, 25.2, 22.5,
    23.5, 25.9, 20.9, 28.7, 22.1, 26.7, 31.4, 22.2, 21, 21.2, 26.5, 29.2, 27, 30.7, 28.8, 30.6,
    30.1, 24.7, 27.7, 29.8, 26.7, 19.8, 23.3, 35.1, 29.7, 29.3, 20.3, 22.5, 22.7, 22.8, 24, 24.2,
    20.2, 29.4, 22.1, 23.6, 25.2, 24.9, 33, 23.5, 26.4, 29.8, 30, 25, 27, 20, 25.5, 28.2,
    33.3, 25.6, 24.2, 22.1, 31.4, 23.1, 23.4, 18.8, 30.8, 32, 31.6, 35.5, 31.9, 29.5, 31.6, 20.3,
    41.3, 21.2, 24.1, 23, 25.6, 22.5, 38.2, 19.2, 29, 24, 20.6, 26.3, 34.6, 23.4, 29.2, 27.2,
    27, 24.5, 24.1, 25.3, 28.8, 20.9, 23, 24.1, 28.1, 18, 25.9, 21.5, 24.3, 24.5, 21.3, 25.8,
    24.8, 31.5, 33.5, 28.1, 24.3, 35, 23.5, 30, 20.7, 25.6, 22.9, 25.1, 33.2, 24.1, 29.5, 29.6,
    22.8, 22.7, 26.2, 23.5, 22.1, 26.5, 32.4, 30.1, 24.2, 31.3, 30.1, 24.5, 27.7, 23.2, 27, 26.8,
    29.2, 31.2, 32.1, 25.7, 26.9, 31.4, 25.6, 37, 32.6, 21.2, 29.2, 24, 36.1, 25.8, 22, 21.9,
    34.3, 25.2, 23.3, 25.7, 25.1, 31.9, 28.4, 28.1, 25.3, 26.1, 28, 23.6, 24.5, 21, 32, 22.6,
    19.7, 21.2, 30.6, 25.5, 23.3, 31, 18.5, 26.9, 28.3, 25.7, 36.1, 24.1, 25.8, 22.8, 39.1, 42.2,
    26.6, 29.9, 21, 25.5, 24.2, 25.4, 23.2, 26.1, 32.7, 27.3, 26.6, 22.8, 28.8, 18.1, 32, 23.7,
    23.6, 24.6, 22.6, 27.8, 24.1, 26.5, 32.8, 19.9, 23.6, 22.1, 28.1, 26.5, 23.5, 26, 27.8, 28.5,
    30.6, 22.2, 23.3, 35.4, 31.4, 37.8, 18.9, 35, 21.7, 25.3, 23.8, 31.8, 34.3, 26.3, 27, 27.2,
    33.8, 33, 24.1, 21.3, 23, 27.9, 33.6, 22.7, 27.4, 22.6, 23.2, 26.9, 34.6, 23.3, 21.1, 23.5,
    31.5, 20.8, 26.5, 24.2, 19.5, 28.2, 24.9, 24.9, 30, 19.6
]
PROGRESS = [
    151, 75, 141, 206, 135, 97, 138, 63, 110, 310, 101, 69, 179, 185, 118, 171,
    166, 144, 97, 168, 68, 49, 68, 245, 184, 202, 137, 85, 131, 283, 129, 59,
    341, 87, 65, 102, 265, 276, 252, 90, 100, 55, 61, 92, 259, 53, 190, 142,
    75, 142, 155, 225, 59, 104, 182, 128, 52, 37, 170, 170, 61, 144, 52, 128,
    71, 163, 150, 97, 160, 178, 48, 270, 202, 111, 85, 42, 170, 200, 252, 113,
    143, 51, 52, 210, 65, 141, 55, 134, 42, 111, 98, 164, 48, 96, 90, 162,
    150, 279, 92, 83, 128, 102, 302, 198, 95, 53, 134, 144, 232, 81, 104, 59,
    246, 297, 258, 229, 275, 281, 179, 200, 200, 173, 180, 84, 121, 161, 99, 109,
    115, 268, 274, 158, 107, 83, 103, 272, 85, 280, 336, 281, 118, 317, 235, 60,
    174, 259, 178, 128, 96, 126, 288, 88, 292, 71, 197, 186, 25, 84, 96, 195,
    53, 217, 172, 131, 214, 59, 70, 220, 268, 152, 47, 74, 295, 101, 151, 127,
    237, 225, 81, 151, 107, 64, 138, 185, 265, 101, 137, 143, 141, 79, 292, 178,
    91, 116, 86, 122, 72, 129, 142, 90, 158, 39, 196, 222, 277, 99, 196, 202,
    155, 77, 191, 70, 73, 49, 65, 263, 248, 296, 214, 185, 78, 93, 252, 150,
    77, 208, 77, 108, 160, 53, 220, 154, 259, 90, 246, 124, 67, 72, 257, 262,
    275, 177, 71, 47, 187, 125, 78, 51, 258, 215, 303, 243, 91, 150, 310, 153,
    346, 63, 89, 50, 39, 103, 308, 116, 145, 74, 45, 115, 264, 87, 202, 127,
    182, 241, 66, 94, 283, 64, 102, 200, 265, 94, 230, 181, 156, 233, 60, 219,
    80, 68, 332, 248, 84, 200, 55, 85, 89, 31, 129, 83, 275, 65, 198, 236,
    253, 124, 44, 172, 114, 142, 109, 180, 144, 163, 147, 97, 220, 190, 109, 191,
    122, 230, 242, 248, 249, 192, 131, 237, 78, 135, 244, 199, 270, 164, 72, 96,
    306, 91, 214, 95, 216, 263, 178, 113, 200, 139, 139, 88, 148, 88, 243, 71,
    77, 109, 272, 60, 54, 221, 90, 311, 281, 182, 321, 58, 262, 206, 233, 242,
    123, 167, 63, 197, 71, 168, 140, 217, 121, 235, 245, 40, 52, 104, 132, 88,
    69, 219, 72, 201, 110, 51, 277, 63, 118, 69, 273, 258, 43, 198, 242, 232,
    175, 93, 168, 275, 293, 281, 72, 140, 189, 181, 209, 136, 261, 113, 131, 174,
    257, 55, 84, 42, 146, 212, 233, 91, 111, 152, 120, 67, 310, 94, 183, 66,
    173, 72, 49, 64, 48, 178, 104, 132, 220, 57
]
N = len(BMI)


def scale(b):
    return (b - 30) / 12  # body-mass index 18 to 42 becomes -1 to 1, which keeps the arithmetic tidy


def fit(xs, ys, degree):
    """Least-squares polynomial coefficients (lowest power first), by the normal equations and Gaussian elimination."""
    m = degree + 1
    a = [[sum(scale(x) ** (i + j) for x in xs) for j in range(m)] + [sum(scale(x) ** i * y for x, y in zip(xs, ys))] for i in range(m)]
    for c in range(m):
        p = max(range(c, m), key=lambda r: abs(a[r][c]))
        a[c], a[p] = a[p], a[c]
        for r in range(m):
            if r != c:
                f = a[r][c] / a[c][c]
                a[r] = [u - f * v for u, v in zip(a[r], a[c])]
    return [a[i][m] / a[i][i] for i in range(m)]


def predict(coef, x):
    z, total = scale(x), 0.0
    for c in reversed(coef):  # Horner's rule: no powers to compute
        total = total * z + c
    return total


def rmse(coef, idx):
    return (sum((predict(coef, BMI[i]) - PROGRESS[i]) ** 2 for i in idx) / len(idx)) ** 0.5


print("== by hand: four patients to learn from, two to predict ==")
learn, held = [0, 1, 2, 3], [4, 5]
for i in learn + held:
    print(f"  patient {i}: body-mass index {BMI[i]:g}, progression {PROGRESS[i]:g}{'  (held out)' if i in held else ''}")
for degree in (0, 1, 3):
    coef = fit([BMI[i] for i in learn], [PROGRESS[i] for i in learn], degree)
    guesses = ", ".join(f"{predict(coef, BMI[i]):.1f}" for i in held)
    print(f"  degree {degree}: training error {rmse(coef, learn):6.1f}, predicts {guesses} for the two held-out patients (true {PROGRESS[4]:g} and {PROGRESS[5]:g}), error {rmse(coef, held):.1f}")

print("\n== the slow way: 60 different samples of 20 patients, every degree on every sample ==")
DEGREES = range(0, 7)
draws = 60
train_err = {d: [] for d in DEGREES}
out_of_sample = {d: [[] for _ in range(N)] for d in DEGREES}  # for every patient: the predictions of the fits that did NOT learn from that patient
for seed in range(draws):
    sample = random.Random(seed).sample(range(N), 20)
    chosen = set(sample)
    for d in DEGREES:
        coef = fit([BMI[i] for i in sample], [PROGRESS[i] for i in sample], d)
        train_err[d].append(rmse(coef, sample))
        for i in range(N):
            if i not in chosen:
                out_of_sample[d][i].append(predict(coef, BMI[i]))
print(f"  {draws * len(DEGREES):,} fits. Errors are root-mean-square, in progression units, over the 442 patients, each predicted only by fits that never saw it.")
print("  'spread' is how much the fitted curve moves from sample to sample; 'bias and noise' is the gap between the average fit and the patient's own value; test error squared = spread squared + that gap squared")
print(f"  {'degree':>6} {'train error':>12} {'test error':>11} {'spread of fits':>15} {'bias and noise':>15}")
for d in DEGREES:
    mse = var = gap = 0.0
    for i in range(N):
        preds = out_of_sample[d][i]
        mu = sum(preds) / len(preds)
        var += sum((p - mu) ** 2 for p in preds) / len(preds)
        gap += (mu - PROGRESS[i]) ** 2
        mse += sum((p - PROGRESS[i]) ** 2 for p in preds) / len(preds)
    print(f"  {d:>6} {sum(train_err[d]) / draws:>12.1f} {(mse / N) ** 0.5:>11.1f} {(var / N) ** 0.5:>15.1f} {(gap / N) ** 0.5:>15.1f}")

print("\n== one change at a time: choose the degree from ONE sample of 20, with 5 folds ==")
print("  each sample of 20 is cut into 5 folds of 4 patients; the degree with the lowest cross-validated error is picked")
picked = {}
for seed in range(draws):
    sample = random.Random(seed).sample(range(N), 20)
    folds = [sample[f::5] for f in range(5)]
    best, best_err = None, None
    for d in DEGREES:
        err = 0.0
        for fold in folds:
            coef = fit([BMI[i] for i in sample if i not in fold], [PROGRESS[i] for i in sample if i not in fold], d)
            err += sum((predict(coef, BMI[i]) - PROGRESS[i]) ** 2 for i in fold)
        if best_err is None or err < best_err:
            best, best_err = d, err
    picked[best] = picked.get(best, 0) + 1
print("  degree picked by cross-validation, over the 60 samples:", ", ".join(f"{d}: {picked.get(d, 0)}" for d in DEGREES))
```

**Observed output (Python 3.13.14):**

```text
== by hand: four patients to learn from, two to predict ==
  patient 0: body-mass index 32.1, progression 151
  patient 1: body-mass index 21.6, progression 75
  patient 2: body-mass index 30.5, progression 141
  patient 3: body-mass index 25.3, progression 206
  patient 4: body-mass index 23, progression 135  (held out)
  patient 5: body-mass index 22.6, progression 97  (held out)
  degree 0: training error   46.5, predicts 143.2, 143.2 for the two held-out patients (true 135 and 97), error 33.2
  degree 1: training error   43.1, predicts 124.8, 123.2 for the two held-out patients (true 135 and 97), error 19.8
  degree 3: training error    0.0, predicts 160.6, 141.5 for the two held-out patients (true 135 and 97), error 36.3

== the slow way: 60 different samples of 20 patients, every degree on every sample ==
  420 fits. Errors are root-mean-square, in progression units, over the 442 patients, each predicted only by fits that never saw it.
  'spread' is how much the fitted curve moves from sample to sample; 'bias and noise' is the gap between the average fit and the patient's own value; test error squared = spread squared + that gap squared
  degree  train error  test error  spread of fits  bias and noise
       0         74.3        78.8            16.2            77.2
       1         58.4        65.1            17.9            62.6
       2         57.3        68.5            26.9            63.0
       3         55.8       110.4            84.3            71.4
       4         53.5       561.9           548.3           123.0
       5         51.8      3439.5          3420.9           357.8
       6         50.0     10866.4         10475.6          2887.9

== one change at a time: choose the degree from ONE sample of 20, with 5 folds ==
  each sample of 20 is cut into 5 folds of 4 patients; the degree with the lowest cross-validated error is picked
  degree picked by cross-validation, over the 60 samples: 0: 4, 1: 40, 2: 4, 3: 8, 4: 1, 5: 2, 6: 1
```

What to read in the output:

- **By hand:** the cubic has training error 0.0 and a held-out error of 36.3; the straight line has training error 43.1 and a held-out error of 19.8.
- **Training error only falls:** from 74.3 at degree 0 to 50.0 at degree 6. Reading it alone, the best model is always the most flexible one.
- **Test error has a minimum:** 78.8 at degree 0, **65.1 at degree 1**, then 68.5, 110.4, 561.9, 3,439.5 and **10,866.4** at degree 6.
- **The spread of the fits explains the rise:** 16.2 at degree 0, 17.9 at degree 1, 84.3 at degree 3 and 10,475.6 at degree 6. From degree 4 on, almost all of the test error is spread: the curve is different in every sample. The test error squared is the spread squared plus the squared gap of the average fit, to rounding (65.1 squared is 4,238; 17.9 squared plus 62.6 squared is 4,239).
- **The part no degree removes:** the gap of the average fit stays between 62.6 and 71.4 for degrees 1 to 3. It contains the scatter of the patients themselves around any curve of body-mass index alone, which is the noise of the textbook decomposition. At degree 6 it reads 2,887.9 because the average of 60 wild fits has not settled.
- **Cross-validation on one sample finds the minimum without the population:** over the 60 samples it picked degree 1 in 40 samples, degree 3 in 8, degree 0 in 4, degree 2 in 4 and degrees 4 to 6 in 4. It is not always right on one sample of 20; it is right most of the time.

![Lines for degrees 0 to 6 on 20-patient samples. Train error falls from 74.3 to 50.0. Test error is 78.8 at degree 0, lowest at degree 1 (65.1), then 110.4 at degree 3 and 10,866 at degree 6. The spread of the fits grows from 16.2 to 10,476. The vertical axis is logarithmic.](images/degree-train-test-spread.svg)

### Try It: Fit a Polynomial and Watch It Move

Choose the degree and the number of patients in the sample. The bold curve is fitted to the coloured patients; the thin curves are fitted to 19 other samples of the same size. The cells give the error on the sample, the error on the patients outside it, the average of that over the 20 samples, and the spread of the 20 fits. "New samples" draws 20 new samples.

<!-- play: bias-variance-lab -->

Things to try:

- **Degree 1, 20 patients.** The error is 66.0 on the sample and 68.5 on the other patients, the average over 20 samples is 66.2, and the thin curves stay close together (spread 20.8).
- **Raise the degree to 3, then 5.** The error on the sample keeps falling (63.9, then 59.2) while the average over samples goes to 108.6 and then 5,763, and the spread to 86.3 and 5,542. The thin curves fan out, and some leave the chart.
- **Now raise the sample to 100 patients at degree 5.** The average falls to 90.3 and the spread to 55.9; at 200 patients they are 64.6 and 13.8. More data cuts variance and does not change the best degree here.
- **Degree 0.** The flat line cannot follow anything: error 67.8 on the sample and 77.8 outside, spread only 12.3. Low variance, high bias, and no amount of data repairs it.

## 1. Architectural Mental Model: Where Error Comes From

### The Decomposition

Suppose the world produces $y = f(x) + \varepsilon$ with noise of variance $\sigma^2$, and a model $\hat{f}$ is trained on a random training sample. For squared error, the expected error at a point $x$ splits exactly into three:

$$\mathbb{E}\big[(y - \hat{f}(x))^2\big] = \underbrace{\big(\mathbb{E}[\hat{f}(x)] - f(x)\big)^2}_{\text{bias}^2} + \underbrace{\mathbb{E}\Big[\big(\hat{f}(x) - \mathbb{E}[\hat{f}(x)]\big)^2\Big]}_{\text{variance}} + \underbrace{\sigma^2}_{\text{noise}}$$

- **Bias** is the gap between the model's *average* prediction (over many possible training samples) and the truth. A model that is too simple has high bias: even with infinite data it would be wrong in the same way.
- **Variance** is how much the prediction moves from one training sample to another. A model that is too flexible has high variance: it fits the quirks of the sample it saw.
- **Noise** is the part of $y$ that is not a function of $x$ at all. No model can remove it; it is the floor.

### Complexity Trades One for the Other

```mermaid
flowchart LR
    A["Simple model:<br/>few params"] --> B["High bias,<br/>low variance:<br/>underfits"]
    B --> E["Train err high,<br/>val err high,<br/>small gap"]
    C["Flexible model:<br/>many params"] --> D["Low bias,<br/>high variance:<br/>overfits"]
    D --> F["Train err low,<br/>val err high,<br/>large gap"]
    G["In between"] --> H["Lowest<br/>val error"]
```

### Reading the Two Scores

**Step 1: Check Training Error (Bias vs. Fit)**

```mermaid
flowchart TD
    S["Compare training and<br/>validation scores"] --> Q1{"Training error<br/>already high?"}
    Q1 -->|"yes"| U["Underfitting (bias):<br/>richer model, better features,<br/>less regularization"]
    Q1 -->|"no"| NEXT["Proceed to Step 2:<br/>check validation gap"]
```

**Step 2: Check Validation Gap and Noise Floor**

```mermaid
flowchart TD
    Q2{"Large gap to<br/>validation error?"} -->|"yes"| O["Overfitting (variance):<br/>more data, simpler model,<br/>regularization, ensembles"]
    Q2 -->|"no"| NEXT2["Proceed to Step 3:<br/>check error target"]
```

**Step 3: Check Target Error vs. Noise Floor**

```mermaid
flowchart TD
    Q3{"Validation error<br/>good enough?"} -->|"yes"| D["Done:<br/>keep it, monitor it"]
    Q3 -->|"no"| N["Near the noise floor:<br/>information not in features"]
```

### Learning Curves: Score Against the Amount of Data

A **learning curve** trains the same model on larger and larger parts of the data and plots the training and validation score. Its shape tells you what more data would do:

| Shape | What it means | More data will | What to do |
| :--- | :--- | :--- | :--- |
| Both curves flat, **close together, at a poor score** | High bias | Not help | A richer model or better features |
| **Wide gap**, training near perfect, validation rising | High variance | Help, slowly | More data, regularization, a simpler model |
| Curves have **converged at a good score** | Done, or at the noise floor | Not help | Ship, or look for new information |
| Validation still rising at the largest size | Data-limited | Help | Collect or label more |

---

## 2. Systematic Reference and Comparison Grids

### Symptoms and Their Usual Causes

| Observation | Most likely | First things to try |
| :--- | :--- | :--- |
| Train 0.99, validation 0.70 | Variance | Regularize, prune, more data, fewer features, bagging |
| Train 0.70, validation 0.68 | Bias | More capacity, interaction or non-linear features, less regularization |
| Train 0.85, validation 0.84, and a human gets 0.95 | Bias or missing information | Better features, a different model family, check the labels |
| Validation score changes a lot between folds | High variance, or too little data | More data, repeated cross-validation, a simpler model |
| Validation very different from the test score | Leakage or overfitting to the validation set | Module 02; a fresh test set |

### The Knobs, by Model Family

| Model | Raises capacity (less bias, more variance) | Lowers capacity (more bias, less variance) |
| :--- | :--- | :--- |
| Decision tree | Greater `max_depth`, smaller `min_samples_leaf` | Shallower, larger leaves, pruning |
| Linear or logistic regression | More or interaction features, smaller regularization penalty | Fewer features, a larger penalty (`alpha` in Ridge, smaller `C` in `LogisticRegression`) |
| k-nearest neighbours | Smaller k | Larger k |
| Random forest, gradient boosting | More depth, more boosting rounds | Shallower trees, fewer rounds, a smaller learning rate with early stopping |
| Neural network | More width and depth, more epochs | Weight decay, dropout, early stopping, fewer parameters |

### Regularization in One Line

A penalty on the size of the coefficients is added to the loss, so a flexible model is pulled towards a simple one. For ridge regression:

$$J(w) = \frac{1}{n}\sum_{i}(w^{\top}x_i - y_i)^2 + \lambda \lVert w \rVert_2^{2}$$

A larger $\lambda$ means more bias and less variance; $\lambda = 0$ is ordinary least squares. The right $\lambda$ is chosen on validation data, never on the training error, which always prefers $\lambda = 0$.

### The Two scikit-learn Instruments

| Instrument | What it varies | Shows |
| :--- | :--- | :--- |
| `learning_curve` | The number of training samples | Whether more data helps (variance) or not (bias, noise) |
| `validation_curve` | One setting of the model (depth, alpha, k) | Where on the complexity axis validation is best |

---

## 3. Real Case Study: Where the Textbook Curve Holds, and Where It Stops

Two documented results frame this module: one from the scikit-learn documentation showing the classical picture with numbers, and one research result showing its limits.

| Source | What it shows |
| :--- | :--- |
| scikit-learn example "Underfitting vs. Overfitting" | Polynomial regression on 30 noisy samples of a cosine, scored by 10-fold cross-validation (mean squared error): **degree 1: 0.408** (± 0.425), "a linear function ... is not sufficient to fit the training samples. This is called underfitting"; **degree 4: 0.0432** (± 0.0708), which "approximates the true function almost perfectly"; **degree 15: 1.83e+08** (± 5.48e+08), where "the model will overfit the training data, i.e. it learns the noise of the training data" |
| Mikhail Belkin, Daniel Hsu, Siyuan Ma and Soumik Mandal, "Reconciling modern machine learning practice and the bias-variance trade-off" (PNAS 2019; arXiv 1812.11118) | The paper starts from a tension: the classical trade-off seems to conflict with modern practice, in which very rich models such as neural networks "are trained to exactly fit (i.e., interpolate) the data". The authors describe a "double descent" curve that "subsumes the textbook U-shaped bias-variance trade-off curve": error rises towards the point where the model can just interpolate the data, then falls again as capacity grows beyond it |

```mermaid
flowchart TD
    A["Capacity from small to<br/>the interpolation point"] --> B["Classical U shape: bias falls,<br/>variance rises, error lowest in middle"]
    B --> C["At the interpolation threshold:<br/>error peaks"]
    C --> D["Beyond it: more capacity,<br/>error can fall again (double descent)"]
```

### What to Take From It

1. **The classical picture is real and measurable.** The scikit-learn numbers span nine orders of magnitude between a well-chosen and an over-flexible model on 30 points, and the cross-validation spread (± 5.48e+08) shows how unstable the over-flexible model is.
2. **Capacity is not the same as the number of parameters you wrote down.** Regularization, early stopping and the way a model is fitted change its effective capacity.
3. **The peak is at the interpolation point.** Workflow 3 reproduces double descent with plain linear algebra: the worst error is exactly where the number of features equals the number of samples.
4. **For tabular data with a few thousand rows, use the classical diagnosis.** The interesting second descent needs very flexible models and very careful fitting, and it does not guarantee that the second minimum is better than the first (in Workflow 3 it is not).

---

## 4. Measuring Bias and Variance Directly, in Four Languages (`carousel`)

The program samples the curve $f(x) = 1/(1 + 25x^2)$ at 12 points with noise (level 0.1), fits polynomials of degree 0 to 11 to **100 different noisy samples**, and measures the three quantities from the decomposition: the **bias²** of the average fit, the **variance** across fits, and the error against the true curve. For squared error the last equals bias² plus variance exactly, and the program prints both sides. Noise comes from a small fixed generator, so every language draws the same 200 samples.

````carousel
```python
"""Bias and variance measured, not just described. A known curve f(x) = 1 / (1 + 25 x^2) is sampled at 12 points with noise; polynomials of
degree 0 to 11 are fitted to 100 different noisy samples of it. The average prediction over the 100 fits gives the bias; their spread gives the
variance. For squared error, the error against the true curve is exactly bias^2 + variance, and the program prints both sides."""
import math

POINTS, TEST, REPEATS, NOISE = 12, 51, 100, 0.1


def total(values):
    """Plain left-to-right addition: the same order, and so the same rounding, in every language."""
    result = 0.0
    for value in values:
        result += value
    return result


def square(x):
    return x * x


def truth(x):
    return 1.0 / (1.0 + 25.0 * x * x)


class Lcg:
    """A small, fixed random number generator, so that all four languages draw the same noise."""

    def __init__(self, seed):
        self.state = seed

    def uniform(self):
        self.state = (self.state * 1664525 + 1013904223) % 4294967296
        return self.state / 4294967296.0

    def noise(self):
        """Roughly normal: the sum of twelve uniform numbers, centred, times the noise level."""
        return NOISE * (total(self.uniform() for _ in range(12)) - 6.0)


def basis(x, degree):
    """Chebyshev polynomials T0..T_degree at x: a well-behaved set of polynomial building blocks."""
    values = [1.0, x]
    for k in range(1, degree):
        values.append(2.0 * x * values[k] - values[k - 1])
    return values[: degree + 1]


def solve(matrix, vector):
    """Gaussian elimination with partial pivoting."""
    n = len(vector)
    a = [row[:] + [vector[i]] for i, row in enumerate(matrix)]
    for col in range(n):
        pivot = max(range(col, n), key=lambda r: abs(a[r][col]))
        a[col], a[pivot] = a[pivot], a[col]
        for r in range(col + 1, n):
            factor = a[r][col] / a[col][col]
            for c in range(col, n + 1):
                a[r][c] -= factor * a[col][c]
    result = [0.0] * n
    for i in range(n - 1, -1, -1):
        total = a[i][n]
        for j in range(i + 1, n):
            total -= a[i][j] * result[j]
        result[i] = total / a[i][i]
    return result


def fit(rows, ys, degree):
    """Least squares by the normal equations: the coefficients that make the squared error on the training points smallest.
    `rows` holds the basis values of every training point; a model of this degree uses the first degree + 1 of them."""
    rows = [row[: degree + 1] for row in rows]
    size = degree + 1
    gram = [[total(row[i] * row[j] for row in rows) for j in range(size)] for i in range(size)]
    rhs = [total(row[i] * y for row, y in zip(rows, ys)) for i in range(size)]
    return solve(gram, rhs)


def predict(coefficients, values):
    """The model's value at a point whose basis values are `values`."""
    return total(c * b for c, b in zip(coefficients, values))


if __name__ == "__main__":
    train_x = [-1.0 + 2.0 * i / (POINTS - 1) for i in range(POINTS)]
    test_x = [-1.0 + 2.0 * j / (TEST - 1) for j in range(TEST)]
    truth_test = [truth(x) for x in test_x]
    train_basis = [basis(x, POINTS - 1) for x in train_x]  # computed once: every degree uses a prefix of these values
    test_basis = [basis(x, POINTS - 1) for x in test_x]
    rng = Lcg(2024)
    degrees = range(POINTS)
    sum_pred = [[0.0] * TEST for _ in degrees]
    sum_sq = [[0.0] * TEST for _ in degrees]
    sum_err = [0.0] * POINTS
    sum_train = [0.0] * POINTS
    for _ in range(REPEATS):
        ys = [truth(x) + rng.noise() for x in train_x]
        for d in degrees:
            coefficients = fit(train_basis, ys, d)
            sum_train[d] += total(square(predict(coefficients, values) - y) for values, y in zip(train_basis, ys)) / POINTS
            for j, values in enumerate(test_basis):
                p = predict(coefficients, values)
                sum_pred[d][j] += p
                sum_sq[d][j] += p * p
                sum_err[d] += square(p - truth_test[j]) / TEST
    print(f"{POINTS} training points, noise level {NOISE}, {REPEATS} noisy samples, error measured against the true curve at {TEST} points")
    print(f"{'degree':>6} {'train mse':>10} {'test mse':>10} {'bias^2':>10} {'variance':>10} {'bias^2+var':>11}")
    best = (None, math.inf)
    for d in degrees:
        bias2 = total(square((sum_pred[d][j] / REPEATS) - truth_test[j]) for j in range(TEST)) / TEST
        variance = total(sum_sq[d][j] / REPEATS - square(sum_pred[d][j] / REPEATS) for j in range(TEST)) / TEST
        test_mse = sum_err[d] / REPEATS
        if test_mse < best[1]:
            best = (d, test_mse)
        print(f"{d:>6} {sum_train[d] / REPEATS:>10.4f} {test_mse:>10.4f} {bias2:>10.4f} {variance:>10.4f} {bias2 + variance:>11.4f}")
    print(f"lowest test error at degree {best[0]}; training error at degree {POINTS - 1} is {sum_train[POINTS - 1] / REPEATS:.4f}, because 12 points can be fitted exactly by degree 11")
```

<!-- slide -->

```typescript
// Bias and variance measured, not just described. A known curve f(x) = 1 / (1 + 25 x^2) is sampled at 12 points with noise; polynomials of
// degree 0 to 11 are fitted to 100 different noisy samples of it. The average prediction over the 100 fits gives the bias; their spread gives the
// variance. For squared error, the error against the true curve is exactly bias^2 + variance, and the program prints both sides.

const POINTS = 12;
const TEST = 51;
const REPEATS = 100;
const NOISE = 0.1;

/** Plain left-to-right addition: the same order, and so the same rounding, in every language. */
function total(values: number[]): number {
  let result = 0.0;
  for (const value of values) result += value;
  return result;
}

const square = (x: number): number => x * x;
const truth = (x: number): number => 1.0 / (1.0 + 25.0 * x * x);

/** A small, fixed random number generator, so that all four languages draw the same noise. */
class Lcg {
  state: number;

  constructor(seed: number) {
    this.state = seed;
  }

  uniform(): number {
    this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0;
    return this.state / 4294967296.0;
  }

  /** Roughly normal: the sum of twelve uniform numbers, centred, times the noise level. */
  noise(): number {
    const draws: number[] = [];
    for (let i = 0; i < 12; i++) draws.push(this.uniform());
    return NOISE * (total(draws) - 6.0);
  }
}

/** Chebyshev polynomials T0..T_degree at x: a well-behaved set of polynomial building blocks. */
function basis(x: number, degree: number): number[] {
  const values = [1.0, x];
  for (let k = 1; k < degree; k++) values.push(2.0 * x * values[k] - values[k - 1]);
  return values.slice(0, degree + 1);
}

/** Gaussian elimination with partial pivoting. */
function solve(matrix: number[][], vector: number[]): number[] {
  const n = vector.length;
  const a = matrix.map((row, i) => [...row, vector[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    for (let r = col + 1; r < n; r++) {
      const factor = a[r][col] / a[col][col];
      for (let c = col; c <= n; c++) a[r][c] -= factor * a[col][c];
    }
  }
  const result = new Array<number>(n).fill(0.0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = a[i][n];
    for (let j = i + 1; j < n; j++) sum -= a[i][j] * result[j];
    result[i] = sum / a[i][i];
  }
  return result;
}

/** Least squares by the normal equations: the coefficients that make the squared error on the training points smallest. */
function fit(allRows: number[][], ys: number[], degree: number): number[] {
  const rows = allRows.map((row) => row.slice(0, degree + 1)); // a model of this degree uses the first degree + 1 basis values
  const size = degree + 1;
  const gram: number[][] = [];
  for (let i = 0; i < size; i++) {
    gram.push([]);
    for (let j = 0; j < size; j++) gram[i].push(total(rows.map((row) => row[i] * row[j])));
  }
  const rhs: number[] = [];
  for (let i = 0; i < size; i++) rhs.push(total(rows.map((row, k) => row[i] * ys[k])));
  return solve(gram, rhs);
}

/** The model's value at a point whose basis values are `b`. */
function predict(coefficients: number[], b: number[]): number {
  return total(coefficients.map((c, i) => c * b[i]));
}

const trainX = Array.from({ length: POINTS }, (_, i) => -1.0 + (2.0 * i) / (POINTS - 1));
const testX = Array.from({ length: TEST }, (_, j) => -1.0 + (2.0 * j) / (TEST - 1));
const truthTest = testX.map(truth);
const trainBasis = trainX.map((x) => basis(x, POINTS - 1)); // computed once: every degree uses a prefix of these values
const testBasis = testX.map((x) => basis(x, POINTS - 1));
const rng = new Lcg(2024);
const grid = (): number[][] => Array.from({ length: POINTS }, () => new Array<number>(TEST).fill(0.0));
const sumPred = grid();
const sumSq = grid();
const sumErr = new Array<number>(POINTS).fill(0.0);
const sumTrain = new Array<number>(POINTS).fill(0.0);
for (let r = 0; r < REPEATS; r++) {
  const ys = trainX.map((x) => truth(x) + rng.noise());
  for (let d = 0; d < POINTS; d++) {
    const coefficients = fit(trainBasis, ys, d);
    sumTrain[d] += total(trainBasis.map((values, k) => square(predict(coefficients, values) - ys[k]))) / POINTS;
    for (let j = 0; j < TEST; j++) {
      const p = predict(coefficients, testBasis[j]);
      sumPred[d][j] += p;
      sumSq[d][j] += p * p;
      sumErr[d] += square(p - truthTest[j]) / TEST;
    }
  }
}
const pad = (value: number, width: number, digits = 4): string => value.toFixed(digits).padStart(width);
console.log(`${POINTS} training points, noise level ${NOISE}, ${REPEATS} noisy samples, error measured against the true curve at ${TEST} points`);
console.log(`${"degree".padStart(6)} ${"train mse".padStart(10)} ${"test mse".padStart(10)} ${"bias^2".padStart(10)} ${"variance".padStart(10)} ${"bias^2+var".padStart(11)}`);
let bestDegree = -1;
let bestError = Infinity;
for (let d = 0; d < POINTS; d++) {
  const bias2 = total(truthTest.map((f, j) => square(sumPred[d][j] / REPEATS - f))) / TEST;
  const variance = total(truthTest.map((_, j) => sumSq[d][j] / REPEATS - square(sumPred[d][j] / REPEATS))) / TEST;
  const testMse = sumErr[d] / REPEATS;
  if (testMse < bestError) {
    bestError = testMse;
    bestDegree = d;
  }
  console.log(`${String(d).padStart(6)} ${pad(sumTrain[d] / REPEATS, 10)} ${pad(testMse, 10)} ${pad(bias2, 10)} ${pad(variance, 10)} ${pad(bias2 + variance, 11)}`);
}
console.log(`lowest test error at degree ${bestDegree}; training error at degree ${POINTS - 1} is ${(sumTrain[POINTS - 1] / REPEATS).toFixed(4)}, because 12 points can be fitted exactly by degree 11`);
```

<!-- slide -->

```go
// Bias and variance measured, not just described. A known curve f(x) = 1 / (1 + 25 x^2) is sampled at 12 points with noise; polynomials of
// degree 0 to 11 are fitted to 100 different noisy samples of it. The average prediction over the 100 fits gives the bias; their spread gives the
// variance. For squared error, the error against the true curve is exactly bias^2 + variance, and the program prints both sides.
package main

import (
	"fmt"
	"math"
)

const (
	points  = 12
	tests   = 51
	repeats = 100
	noise   = 0.1
)

// total is plain left-to-right addition: the same order, and so the same rounding, in every language.
func total(values []float64) float64 {
	result := 0.0
	for _, v := range values {
		result += v
	}
	return result
}

func square(x float64) float64 { return x * x }
func truth(x float64) float64  { return 1.0 / (1.0 + 25.0*x*x) }

// lcg is a small, fixed random number generator, so that all four languages draw the same noise.
type lcg struct{ state uint32 }

func (g *lcg) uniform() float64 {
	g.state = g.state*1664525 + 1013904223
	return float64(g.state) / 4294967296.0
}

// noise is roughly normal: the sum of twelve uniform numbers, centred, times the noise level.
func (g *lcg) noise() float64 {
	draws := make([]float64, 12)
	for i := range draws {
		draws[i] = g.uniform()
	}
	return noise * (total(draws) - 6.0)
}

// basis gives the Chebyshev polynomials T0..T_degree at x: a well-behaved set of polynomial building blocks.
func basis(x float64, degree int) []float64 {
	values := []float64{1.0, x}
	for k := 1; k < degree; k++ {
		values = append(values, 2.0*x*values[k]-values[k-1])
	}
	return values[:degree+1]
}

// solve is Gaussian elimination with partial pivoting.
func solve(matrix [][]float64, vector []float64) []float64 {
	n := len(vector)
	a := make([][]float64, n)
	for i, row := range matrix {
		a[i] = append(append([]float64(nil), row...), vector[i])
	}
	for col := 0; col < n; col++ {
		pivot := col
		for r := col + 1; r < n; r++ {
			if math.Abs(a[r][col]) > math.Abs(a[pivot][col]) {
				pivot = r
			}
		}
		a[col], a[pivot] = a[pivot], a[col]
		for r := col + 1; r < n; r++ {
			factor := a[r][col] / a[col][col]
			for c := col; c <= n; c++ {
				a[r][c] -= factor * a[col][c]
			}
		}
	}
	result := make([]float64, n)
	for i := n - 1; i >= 0; i-- {
		sum := a[i][n]
		for j := i + 1; j < n; j++ {
			sum -= a[i][j] * result[j]
		}
		result[i] = sum / a[i][i]
	}
	return result
}

// fit is least squares by the normal equations: the coefficients that make the squared error on the training points smallest.
func fit(allRows [][]float64, ys []float64, degree int) []float64 {
	rows := make([][]float64, len(allRows))
	for i, row := range allRows {
		rows[i] = row[:degree+1] // a model of this degree uses the first degree + 1 basis values
	}
	size := degree + 1
	gram := make([][]float64, size)
	rhs := make([]float64, size)
	for i := 0; i < size; i++ {
		gram[i] = make([]float64, size)
		for j := 0; j < size; j++ {
			products := make([]float64, len(rows))
			for k, row := range rows {
				products[k] = row[i] * row[j]
			}
			gram[i][j] = total(products)
		}
		products := make([]float64, len(rows))
		for k, row := range rows {
			products[k] = row[i] * ys[k]
		}
		rhs[i] = total(products)
	}
	return solve(gram, rhs)
}

// predict is the model's value at a point whose basis values are b.
func predict(coefficients []float64, b []float64) float64 {
	terms := make([]float64, len(coefficients))
	for i, c := range coefficients {
		terms[i] = c * b[i]
	}
	return total(terms)
}

func grid() [][]float64 {
	out := make([][]float64, points)
	for i := range out {
		out[i] = make([]float64, tests)
	}
	return out
}

func main() {
	trainX := make([]float64, points)
	for i := range trainX {
		trainX[i] = -1.0 + 2.0*float64(i)/float64(points-1)
	}
	testX := make([]float64, tests)
	truthTest := make([]float64, tests)
	for j := range testX {
		testX[j] = -1.0 + 2.0*float64(j)/float64(tests-1)
		truthTest[j] = truth(testX[j])
	}
	trainBasis := make([][]float64, points) // computed once: every degree uses a prefix of these values
	for i, x := range trainX {
		trainBasis[i] = basis(x, points-1)
	}
	testBasis := make([][]float64, tests)
	for j, x := range testX {
		testBasis[j] = basis(x, points-1)
	}
	rng := &lcg{2024}
	sumPred, sumSq := grid(), grid()
	sumErr := make([]float64, points)
	sumTrain := make([]float64, points)
	for r := 0; r < repeats; r++ {
		ys := make([]float64, points)
		for i, x := range trainX {
			ys[i] = truth(x) + rng.noise()
		}
		for d := 0; d < points; d++ {
			coefficients := fit(trainBasis, ys, d)
			errors := make([]float64, points)
			for k := range trainX {
				errors[k] = square(predict(coefficients, trainBasis[k]) - ys[k])
			}
			sumTrain[d] += total(errors) / points
			for j := 0; j < tests; j++ {
				p := predict(coefficients, testBasis[j])
				sumPred[d][j] += p
				sumSq[d][j] += p * p
				sumErr[d] += square(p-truthTest[j]) / tests
			}
		}
	}
	fmt.Printf("%d training points, noise level %v, %d noisy samples, error measured against the true curve at %d points\n", points, noise, repeats, tests)
	fmt.Printf("%6s %10s %10s %10s %10s %11s\n", "degree", "train mse", "test mse", "bias^2", "variance", "bias^2+var")
	bestDegree, bestError := -1, math.Inf(1)
	for d := 0; d < points; d++ {
		biasTerms := make([]float64, tests)
		varTerms := make([]float64, tests)
		for j := 0; j < tests; j++ {
			biasTerms[j] = square(sumPred[d][j]/repeats - truthTest[j])
			varTerms[j] = sumSq[d][j]/repeats - square(sumPred[d][j]/repeats)
		}
		bias2, variance := total(biasTerms)/tests, total(varTerms)/tests
		testMse := sumErr[d] / repeats
		if testMse < bestError {
			bestError, bestDegree = testMse, d
		}
		fmt.Printf("%6d %10.4f %10.4f %10.4f %10.4f %11.4f\n", d, sumTrain[d]/repeats, testMse, bias2, variance, bias2+variance)
	}
	fmt.Printf("lowest test error at degree %d; training error at degree %d is %.4f, because 12 points can be fitted exactly by degree 11\n", bestDegree, points-1, sumTrain[points-1]/repeats)
}
```

<!-- slide -->

```csharp
// Bias and variance measured, not just described. A known curve f(x) = 1 / (1 + 25 x^2) is sampled at 12 points with noise; polynomials of
// degree 0 to 11 are fitted to 100 different noisy samples of it. The average prediction over the 100 fits gives the bias; their spread gives the
// variance. For squared error, the error against the true curve is exactly bias^2 + variance, and the program prints both sides.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;

const int Points = 12;
const int Tests = 51;
const int Repeats = 100;
const double Noise = 0.1;

// Plain left-to-right addition: the same order, and so the same rounding, in every language.
double Total(IEnumerable<double> values)
{
    double result = 0.0;
    foreach (double value in values) result += value;
    return result;
}

double Square(double x) => x * x;
double Truth(double x) => 1.0 / (1.0 + 25.0 * x * x);

// Chebyshev polynomials T0..T_degree at x: a well-behaved set of polynomial building blocks.
double[] Basis(double x, int degree)
{
    var values = new List<double> { 1.0, x };
    for (int k = 1; k < degree; k++) values.Add(2.0 * x * values[k] - values[k - 1]);
    return values.Take(degree + 1).ToArray();
}

// Gaussian elimination with partial pivoting.
double[] Solve(double[][] matrix, double[] vector)
{
    int n = vector.Length;
    var a = matrix.Select((row, i) => row.Append(vector[i]).ToArray()).ToArray();
    for (int col = 0; col < n; col++)
    {
        int pivot = col;
        for (int r = col + 1; r < n; r++) if (Math.Abs(a[r][col]) > Math.Abs(a[pivot][col])) pivot = r;
        (a[col], a[pivot]) = (a[pivot], a[col]);
        for (int r = col + 1; r < n; r++)
        {
            double factor = a[r][col] / a[col][col];
            for (int c = col; c <= n; c++) a[r][c] -= factor * a[col][c];
        }
    }
    var result = new double[n];
    for (int i = n - 1; i >= 0; i--)
    {
        double sum = a[i][n];
        for (int j = i + 1; j < n; j++) sum -= a[i][j] * result[j];
        result[i] = sum / a[i][i];
    }
    return result;
}

// Least squares by the normal equations: the coefficients that make the squared error on the training points smallest.
double[] Fit(double[][] allRows, double[] ys, int degree)
{
    var rows = allRows.Select(row => row.Take(degree + 1).ToArray()).ToArray(); // a model of this degree uses the first degree + 1 basis values
    int size = degree + 1;
    var gram = new double[size][];
    var rhs = new double[size];
    for (int i = 0; i < size; i++)
    {
        gram[i] = new double[size];
        for (int j = 0; j < size; j++)
        {
            int ci = i, cj = j;
            gram[i][j] = Total(rows.Select(row => row[ci] * row[cj]));
        }
        int ri = i;
        rhs[i] = Total(rows.Select((row, k) => row[ri] * ys[k]));
    }
    return Solve(gram, rhs);
}

// The model's value at a point whose basis values are b.
double Predict(double[] coefficients, double[] b) => Total(coefficients.Select((c, i) => c * b[i]));

var trainX = Enumerable.Range(0, Points).Select(i => -1.0 + 2.0 * i / (Points - 1)).ToArray();
var testX = Enumerable.Range(0, Tests).Select(j => -1.0 + 2.0 * j / (Tests - 1)).ToArray();
var truthTest = testX.Select(Truth).ToArray();
var trainBasis = trainX.Select(x => Basis(x, Points - 1)).ToArray(); // computed once: every degree uses a prefix of these values
var testBasis = testX.Select(x => Basis(x, Points - 1)).ToArray();
var rng = new Lcg(2024);
double[][] Grid() => Enumerable.Range(0, Points).Select(_ => new double[Tests]).ToArray();
var sumPred = Grid();
var sumSq = Grid();
var sumErr = new double[Points];
var sumTrain = new double[Points];
for (int r = 0; r < Repeats; r++)
{
    var ys = trainX.Select(x => Truth(x) + rng.Noise(Noise)).ToArray();
    for (int d = 0; d < Points; d++)
    {
        var coefficients = Fit(trainBasis, ys, d);
        sumTrain[d] += Total(trainBasis.Select((values, k) => Square(Predict(coefficients, values) - ys[k]))) / Points;
        for (int j = 0; j < Tests; j++)
        {
            double p = Predict(coefficients, testBasis[j]);
            sumPred[d][j] += p;
            sumSq[d][j] += p * p;
            sumErr[d] += Square(p - truthTest[j]) / Tests;
        }
    }
}
Console.WriteLine($"{Points} training points, noise level {Noise.ToString("0.0#", CultureInfo.InvariantCulture)}, {Repeats} noisy samples, error measured against the true curve at {Tests} points");
Console.WriteLine($"{"degree",6} {"train mse",10} {"test mse",10} {"bias^2",10} {"variance",10} {"bias^2+var",11}");
int bestDegree = -1;
double bestError = double.PositiveInfinity;
for (int d = 0; d < Points; d++)
{
    int dd = d;
    double bias2 = Total(truthTest.Select((f, j) => Square(sumPred[dd][j] / Repeats - f))) / Tests;
    double variance = Total(truthTest.Select((_, j) => sumSq[dd][j] / Repeats - Square(sumPred[dd][j] / Repeats))) / Tests;
    double testMse = sumErr[d] / Repeats;
    if (testMse < bestError) { bestError = testMse; bestDegree = d; }
    Console.WriteLine($"{d,6} {sumTrain[d] / Repeats,10:F4} {testMse,10:F4} {bias2,10:F4} {variance,10:F4} {bias2 + variance,11:F4}");
}
Console.WriteLine($"lowest test error at degree {bestDegree}; training error at degree {Points - 1} is {sumTrain[Points - 1] / Repeats:F4}, because 12 points can be fitted exactly by degree 11");

// A small, fixed random number generator, so that all four languages draw the same noise.
class Lcg(uint seed)
{
    private uint _state = seed;

    public double Uniform()
    {
        _state = unchecked(_state * 1664525u + 1013904223u);
        return _state / 4294967296.0;
    }

    // Roughly normal: the sum of twelve uniform numbers, centred, times the noise level.
    public double Noise(double level)
    {
        double sum = 0.0;
        for (int i = 0; i < 12; i++) sum += Uniform();
        return level * (sum - 6.0);
    }
}
```
````

**Observed output (identical in Python 3.13.14, Node 24, Go 1.22 and .NET 10):**

```text
12 training points, noise level 0.1, 100 noisy samples, error measured against the true curve at 51 points
degree  train mse   test mse     bias^2   variance  bias^2+var
     0     0.0850     0.0815     0.0808     0.0007      0.0815
     1     0.0842     0.0822     0.0808     0.0014      0.0822
     2     0.0433     0.0405     0.0385     0.0020      0.0405
     3     0.0426     0.0410     0.0385     0.0026      0.0410
     4     0.0216     0.0211     0.0179     0.0032      0.0211
     5     0.0206     0.0220     0.0179     0.0041      0.0220
     6     0.0100     0.0134     0.0083     0.0051      0.0134
     7     0.0090     0.0147     0.0083     0.0064      0.0147
     8     0.0044     0.0126     0.0044     0.0082      0.0126
     9     0.0037     0.0171     0.0045     0.0126      0.0171
    10     0.0008     0.0757     0.0323     0.0434      0.0757
    11     0.0000     0.3538     0.0348     0.3190      0.3538
lowest test error at degree 8; training error at degree 11 is 0.0000, because 12 points can be fitted exactly by degree 11
```

What to notice:

- **The identity holds.** The `test mse` column equals `bias^2 + var` to four decimals on every row: the decomposition is arithmetic, not folklore.
- **Bias falls and variance rises with degree.** Bias² goes from 0.0808 (degree 0, a constant) to 0.0044 (degree 8); the variance goes the other way, 0.0007 to 0.0082 at degree 8 and then explodes to **0.3190 at degree 11**.
- **Training error always falls; test error does not.** The training MSE reaches 0.0000 at degree 11, because 12 points can be fitted exactly by 12 coefficients, while the test error is 0.3538: a model that has "learned" the noise perfectly.
- **The best degree is 8**, with a test error of 0.0126, narrowly ahead of degree 6 (0.0134). The training error would have chosen degree 11.
- **A detail about the data:** the curve is symmetric, so the odd degrees add nothing to the fit (bias² is the same for degrees 2 and 3, and for 4 and 5) but still add variance (0.0020 to 0.0026, 0.0032 to 0.0041). More capacity is not always more useful capacity.

---

## 5. Practical Hands-On Verification Workflows (Python 3.13 + scikit-learn)

Environment as in Module 00 (verified on **Python 3.13.14, scikit-learn 1.10.0, NumPy 2.5.5, SciPy and statsmodels 0.15**).

### Workflow 1: Learning Curves of Three Models on Real Data

The 1,797 digit images. Three models: naive Bayes (strong assumptions), an RBF support-vector machine, and a decision tree with no depth limit:

```python
"""Learning curves on a real data set: 1,797 handwritten digits. The score on the training samples and on held-out samples, as the number of
training samples grows, for three kinds of model: one that assumes too much (naive Bayes), one that fits well (an RBF support-vector
machine), and one that can memorize anything (a decision tree with no depth limit)."""
import numpy as np
import sklearn
from sklearn.datasets import load_digits
from sklearn.model_selection import StratifiedKFold, learning_curve
from sklearn.naive_bayes import GaussianNB
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier

print(f"scikit-learn {sklearn.__version__}")
X, y = load_digits(return_X_y=True)
cv = StratifiedKFold(5, shuffle=True, random_state=0)
sizes = [50, 100, 200, 400, 800, 1437]  # the largest is every training row of a 5-fold split
models = [("naive Bayes", GaussianNB()), ("SVC, RBF kernel (gamma 0.001)", SVC(gamma=0.001)), ("decision tree, no depth limit", DecisionTreeClassifier(random_state=0))]
for name, model in models:
    train_sizes, train_scores, val_scores = learning_curve(model, X, y, cv=cv, train_sizes=sizes, shuffle=True, random_state=0)
    print(f"\n{name}")
    print(f"{'training samples':>17} {'train accuracy':>15} {'validation accuracy':>20} {'gap':>7}")
    for size, tr, va in zip(train_sizes, train_scores.mean(axis=1), val_scores.mean(axis=1)):
        print(f"{size:>17} {tr:>15.3f} {va:>20.3f} {tr - va:>7.3f}")
```

**Observed Output:**

```text
scikit-learn 1.10.0

naive Bayes
 training samples  train accuracy  validation accuracy     gap
               50           0.992                0.523   0.469
              100           0.954                0.706   0.248
              200           0.937                0.790   0.147
              400           0.895                0.835   0.060
              800           0.863                0.836   0.027
             1437           0.860                0.851   0.009

SVC, RBF kernel (gamma 0.001)
 training samples  train accuracy  validation accuracy     gap
               50           0.996                0.717   0.279
              100           1.000                0.904   0.096
              200           1.000                0.947   0.053
              400           1.000                0.974   0.026
              800           0.999                0.988   0.011
             1437           0.999                0.990   0.009

decision tree, no depth limit
 training samples  train accuracy  validation accuracy     gap
               50           1.000                0.511   0.489
              100           1.000                0.655   0.345
              200           1.000                0.710   0.290
              400           1.000                0.766   0.234
              800           1.000                0.827   0.173
             1437           1.000                0.859   0.141
```

- **Naive Bayes: bias.** Its training accuracy falls with more data (0.992, 0.954, 0.937, 0.895, 0.863, 0.860) and its validation accuracy rises until they **meet at about 0.86 and 0.85**. The curves have converged at a modest score: more data will not help; a model with fewer assumptions will.
- **The SVC: a good fit.** Training stays near 1.000 and validation rises from 0.717 to **0.990**, with a gap of 0.009 at the end: the curves are nearly together at a high score.
- **The unlimited tree: variance.** Training accuracy is **1.000** at every size (it memorizes), while validation rises slowly from 0.511 to 0.859 and the gap is still **0.141** at the largest size. More data helps it a lot, and a simpler or averaged model (a pruned tree, or a forest) would help more.

### Workflow 2: Validation Curves on Real Data

A decision tree whose allowed depth runs from 1 to 12 on 442 diabetes patients, and ridge regression on all 286 degree-3 polynomial terms of the 10 measurements with the penalty $\lambda$ from 0.001 to 10,000:

```python
"""A validation curve: one setting that controls how flexible the model is, and the score on the training samples and on held-out samples at each
value. Real data: 442 diabetes patients, predicting a progression score (R2: 1 is perfect, 0 is no better than the average)."""
import numpy as np
import sklearn
from sklearn.datasets import load_diabetes
from sklearn.linear_model import Ridge
from sklearn.model_selection import KFold, validation_curve
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures, StandardScaler
from sklearn.tree import DecisionTreeRegressor

X, y = load_diabetes(return_X_y=True)
cv = KFold(5, shuffle=True, random_state=0)
print(f"scikit-learn {sklearn.__version__}\n")

print("== 1. decision tree: allowed depth from 1 (a stump) to 12 ==")
depths = list(range(1, 13))
train, val = validation_curve(DecisionTreeRegressor(random_state=0), X, y, param_name="max_depth", param_range=depths, cv=cv, scoring="r2")
print(f"{'depth':>6} {'train R2':>9} {'validation R2':>14} {'+/-':>6}")
for depth, tr, va in zip(depths, train.mean(axis=1), val.mean(axis=1)):
    print(f"{depth:>6} {tr:>9.3f} {va:>14.3f} {val[depth - 1].std():>6.3f}")
print(f"best validation R2 at depth {depths[int(np.argmax(val.mean(axis=1)))]}; deeper trees fit the training rows better and the held-out rows worse")

print("\n== 2. the same idea with regularization: all degree-3 polynomial terms of the 10 measurements (286 features), ridge strength alpha ==")
alphas = [1e-3, 1e-1, 1, 10, 100, 1000, 10000]
model = make_pipeline(StandardScaler(), PolynomialFeatures(3), Ridge())
train, val = validation_curve(model, X, y, param_name="ridge__alpha", param_range=alphas, cv=cv, scoring="r2")
print(f"{'alpha':>8} {'train R2':>9} {'validation R2':>14}")
for alpha, tr, va in zip(alphas, train.mean(axis=1), val.mean(axis=1)):
    print(f"{alpha:>8g} {tr:>9.3f} {va:>14.3f}")
print("a weak penalty lets 286 features fit the noise; a very strong one flattens the model back towards the average: the best is in between")
```

**Observed Output:**

```text
scikit-learn 1.10.0

== 1. decision tree: allowed depth from 1 (a stump) to 12 ==
 depth  train R2  validation R2    +/-
     1     0.298          0.215  0.120
     2     0.442          0.339  0.135
     3     0.521          0.296  0.118
     4     0.598          0.287  0.124
     5     0.676          0.266  0.099
     6     0.757          0.150  0.123
     7     0.833          0.021  0.071
     8     0.895         -0.008  0.077
     9     0.941         -0.083  0.125
    10     0.968         -0.111  0.137
    11     0.981         -0.129  0.126
    12     0.990         -0.166  0.131
best validation R2 at depth 2; deeper trees fit the training rows better and the held-out rows worse

== 2. the same idea with regularization: all degree-3 polynomial terms of the 10 measurements (286 features), ridge strength alpha ==
   alpha  train R2  validation R2
   0.001     0.858         -7.625
     0.1     0.827         -2.468
       1     0.791         -0.765
      10     0.740         -0.042
     100     0.666          0.328
    1000     0.546          0.415
   10000     0.397          0.351
a weak penalty lets 286 features fit the noise; a very strong one flattens the model back towards the average: the best is in between
```

- **The tree:** training R² climbs from 0.298 to 0.990 as depth grows, but validation R² peaks at **depth 2 (0.339)** and then falls below zero (-0.166 at depth 12: worse than predicting the average). The spread across folds (0.07 to 0.14) is the same size as some of the differences: do not read depth 2 against depth 3 as a precise ranking.
- **The ridge:** with almost no penalty, 286 features fit the training rows (train R² 0.858) and the validation R² is **-7.625**, a catastrophic overfit; as the penalty grows the training score falls steadily and the validation score rises to **0.415 at alpha = 1000**, then falls again as the model is flattened (0.351 at 10,000). The best setting is in the middle, as the theory says.

### Workflow 3: Beyond the U: Double Descent With Plain Linear Algebra

40 training samples, 300 candidate features that are random numbers, and a signal spread over all of them. A linear model is fitted with the first $p$ features, for $p$ from 1 to 300. When $p$ is above 40 there are more unknowns than samples and the model with the smallest coefficients that fits the training data exactly is used:

```python
"""Beyond the U-shaped curve. 40 training samples, 300 candidate features that are random numbers, and a true signal spread thinly over all of
them. A linear model is fitted with the first p features, with p from 1 to 300; when p exceeds 40 there are more unknowns than samples and the
fit is the one with the smallest coefficients (the minimum-norm solution) that matches the training data exactly. Test error against the true signal."""
import numpy as np

D, N, SIGMA, TRIALS = 300, 40, 0.5, 200
beta = np.array([1.0 / np.sqrt(j + 1) for j in range(D)])
beta /= np.linalg.norm(beta)  # the true coefficients: the signal is strongest in the first features and thin in the rest

print(f"{N} training samples, noise level {SIGMA}, {TRIALS} trials per row; test error is against the true signal, so the noise-free floor is 0")
print(f"{'features used':>13} {'train mse (median)':>19} {'test mse (median)':>18} {'test mse (mean)':>16}")
for p in [1, 2, 5, 10, 20, 30, 36, 38, 40, 42, 44, 50, 60, 80, 120, 200, 300]:
    train, test = [], []
    for trial in range(TRIALS):
        rng = np.random.default_rng(10 * trial + p)
        X = rng.standard_normal((N, D))
        y = X @ beta + SIGMA * rng.standard_normal(N)
        coef = np.linalg.lstsq(X[:, :p], y, rcond=None)[0]  # least squares; the minimum-norm solution when p > N
        train.append(np.mean((X[:, :p] @ coef - y) ** 2))
        X_new = rng.standard_normal((500, D))
        test.append(np.mean((X_new[:, :p] @ coef - X_new @ beta) ** 2))
    marker = "   <- as many unknowns as samples" if p == N else ""
    print(f"{p:>13} {np.median(train):>19.4f} {np.median(test):>18.3f} {np.mean(test):>16.3f}{marker}")
```

**Observed Output:**

```text
40 training samples, noise level 0.5, 200 trials per row; test error is against the true signal, so the noise-free floor is 0
features used  train mse (median)  test mse (median)  test mse (mean)
            1              1.0458              0.861            0.865
            2              0.9326              0.811            0.817
            5              0.7410              0.750            0.767
           10              0.5547              0.767            0.800
           20              0.3274              1.061            1.118
           30              0.1332              2.077            2.499
           36              0.0518              4.878            7.765
           38              0.0197              9.336           22.774
           40              0.0000             45.711        32522.618   <- as many unknowns as samples
           42              0.0000             10.034           18.021
           44              0.0000              5.418            7.854
           50              0.0000              2.271            2.626
           60              0.0000              1.432            1.480
           80              0.0000              1.005            1.041
          120              0.0000              0.900            0.901
          200              0.0000              0.883            0.886
          300              0.0000              0.898            0.902
```

- **The classical U first:** the median test error falls from 0.861 (1 feature) to its minimum of **0.750 at 5 features**, then rises as extra features fit noise (1.061 at 20, 4.878 at 36).
- **The peak is where unknowns equal samples:** at 40 features the median test error is **45.7** and the mean is **32,522**, because a nearly singular system amplifies the noise enormously. Training error is exactly 0 from that point on: the model interpolates.
- **Then it falls again with more capacity:** 10.0 at 42, 2.27 at 50, 1.43 at 60, and about **0.88 to 0.90** from 120 to 300 features, with the training error still 0. This is the second descent.
- **Honest reading:** the second minimum (0.883) is **not better** than the first (0.750), because the signal here is thin and spread out. Double descent says more capacity need not be disastrous past the peak, not that it is a free improvement.

### Workflow 4: What Extra Degrees Cost at Different Sample Sizes

Polynomial degrees 0 to 8 for body-mass index against progression, at three sample sizes (20 patients, 60 patients, all 442). The error on the training rows (mean of 30 random samples) and the 5-fold cross-validated error (median of the 30; one run for 442):

```python
"""How much data a polynomial can afford. Real data: 442 diabetes patients, body-mass index against disease progression. For three sample sizes
(20, 60 and all 442 patients) and polynomial degrees 0 to 8: the error on the training rows and the 5-fold cross-validated error, averaged over 30 random
samples of that size. Errors are root-mean-square, in progression units."""
import numpy as np
from sklearn.datasets import load_diabetes
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import KFold, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures, StandardScaler

X, y = load_diabetes(return_X_y=True, scaled=False)
bmi = X[:, [2]]
degrees = list(range(9))
print(f"{'degree':>6}", *[f"{'n=' + str(n) + ' train':>14}{'n=' + str(n) + ' cv':>12}" for n in (20, 60, 442)])
rows = {n: [] for n in (20, 60, 442)}
for n in (20, 60, 442):
    for d in degrees:
        model = make_pipeline(StandardScaler(), PolynomialFeatures(d, include_bias=False), LinearRegression()) if d else make_pipeline(PolynomialFeatures(0), LinearRegression(fit_intercept=False))
        tr, cv = [], []
        for seed in range(30 if n < 442 else 1):
            idx = np.random.default_rng(seed).choice(len(y), n, replace=False) if n < 442 else np.arange(len(y))
            Xs, ys = bmi[idx], y[idx]
            tr.append(np.sqrt(np.mean((model.fit(Xs, ys).predict(Xs) - ys) ** 2)))
            pred = cross_val_predict(model, Xs, ys, cv=KFold(5, shuffle=True, random_state=seed))
            cv.append(np.sqrt(np.mean((pred - ys) ** 2)))
        rows[n].append((np.mean(tr), np.median(cv)))
for d in degrees:
    print(f"{d:>6}", *[f"{rows[n][d][0]:>14.1f}{rows[n][d][1]:>12.1f}" for n in (20, 60, 442)])
for n in (20, 60, 442):
    print(f"n = {n:>3}: lowest median cross-validated error at degree {int(np.argmin([r[1] for r in rows[n]]))} ({min(r[1] for r in rows[n]):.1f})")
```

**Observed Output:**

```text
degree     n=20 train     n=20 cv     n=60 train     n=60 cv    n=442 train    n=442 cv
     0           74.3        78.5           75.4        77.5           77.0        77.0
     1           58.7        64.5           59.6        62.5           62.4        62.7
     2           57.3        69.9           59.2        63.2           62.4        62.7
     3           55.7        83.2           59.0        64.0           62.3        62.8
     4           53.3        99.1           58.6        65.6           62.3        62.9
     5           51.9       143.1           58.1        68.9           62.1        62.9
     6           50.9       648.8           57.6        83.8           62.0        63.4
     7           48.8      1901.1           57.1       146.5           62.0        64.5
     8           46.2      8409.9           56.8       285.7           61.9        68.4
n =  20: lowest median cross-validated error at degree 1 (64.5)
n =  60: lowest median cross-validated error at degree 1 (62.5)
n = 442: lowest median cross-validated error at degree 1 (62.7)
```

![Three lines over degrees 0 to 8. With 20 patients the error is 64.5 at degree 1 and 649 at degree 6; with 60 patients 62.5 and 83.8; with all 442, 62.7 and 63.4. The vertical axis is logarithmic.](images/degree-cost-by-sample-size.svg)

- **The best degree is 1 at every size** (64.5, 62.5 and 62.7), against 78.5, 77.5 and 77.0 for the mean alone. The relationship is close to a straight line, so more data does not make a bendier model better.
- **What more data changes is the price of too much flexibility.** Degree 6 costs 648.8 with 20 patients, 83.8 with 60 and 63.4 with all 442. Degree 8 costs 8,409.9, 285.7 and 68.4.
- **The training error hides all of it.** With 20 patients it falls to 46.2 at degree 8 while the cross-validated error is 8,409.9; with 442 the two are 61.9 and 68.4.

### Workflow 5: The Same Split With a Different Knob

Nearest-neighbour regression on the same two columns, where the knob is k, the number of nearest patients averaged: a small k follows every wiggle, a large k is rigid. 200 samples of 100 patients, each patient predicted only by fits that never saw it:

```python
"""The same split of the error with a different knob. 442 diabetes patients, body-mass index against progression, k-nearest-neighbour regression: small k follows
every wiggle (flexible), large k averages many patients (rigid). 200 random samples of 100 patients; each patient is predicted only by fits that never saw it. Errors are
root-mean-square, in progression units; test error squared = spread squared + bias-and-noise squared."""
import numpy as np
from sklearn.datasets import load_diabetes
from sklearn.neighbors import KNeighborsRegressor

X, y = load_diabetes(return_X_y=True, scaled=False)
bmi = X[:, [2]]
N, DRAWS, SIZE = len(y), 200, 100
ks = [1, 3, 5, 10, 20, 40, 70, 100]
sums = {k: [np.zeros(N), np.zeros(N), np.zeros(N), np.zeros(N)] for k in ks}  # count, sum of predictions, sum of squares, sum of squared error
train = {k: [] for k in ks}
for seed in range(DRAWS):
    idx = np.random.default_rng(seed).choice(N, SIZE, replace=False)
    out = np.setdiff1d(np.arange(N), idx)
    for k in ks:
        model = KNeighborsRegressor(k).fit(bmi[idx], y[idx])
        train[k].append(np.sqrt(np.mean((model.predict(bmi[idx]) - y[idx]) ** 2)))
        p = model.predict(bmi[out])
        c, s1, s2, se = sums[k]
        c[out] += 1
        s1[out] += p
        s2[out] += p ** 2
        se[out] += (p - y[out]) ** 2
print(f"{'k':>4} {'train error':>12} {'test error':>11} {'spread of fits':>15} {'bias and noise':>15}")
for k in ks:
    c, s1, s2, se = sums[k]
    mu = s1 / c
    var = s2 / c - mu ** 2
    print(f"{k:>4} {np.mean(train[k]):>12.1f} {np.sqrt(np.mean(se / c)):>11.1f} {np.sqrt(np.mean(var)):>15.1f} {np.sqrt(np.mean((mu - y) ** 2)):>15.1f}")
```

**Observed Output:**

```text
   k  train error  test error  spread of fits  bias and noise
   1         44.6        87.4            58.3            65.1
   3         50.8        72.1            33.6            63.8
   5         55.8        68.8            26.1            63.7
  10         59.8        66.4            18.6            63.8
  20         61.7        65.2            13.2            63.8
  40         63.7        65.6             9.9            64.8
  70         68.4        69.8             8.1            69.3
 100         76.5        77.6             7.3            77.2
```

![Lines for k = 1, 3, 5, 10, 20, 40, 70, 100 on 100-patient samples. The spread of the fits falls from 58.3 to 7.3; the bias-and-noise part is 65.1 at k = 1 and 77.2 at k = 100; the test error is lowest at k = 20 (65.2).](images/knn-spread-and-bias.svg)

- **Spread falls with k:** 58.3 at k = 1, 13.2 at k = 20 and 7.3 at k = 100.
- **The gap of the average fit is flat at first and then rises:** 65.1, 63.8, 63.7, 63.8 and 63.8 up to k = 20, then 64.8, 69.3 and 77.2. Averaging more patients costs nothing until the neighbourhood is wide enough to flatten the real trend.
- **The test error is lowest in between**, 65.2 at k = 20, against 87.4 at k = 1 and 77.6 at k = 100. At k = 100 the training error (76.5) and the test error (77.6) are almost equal, the sign of a model with nothing left to fit. At k = 1 the training error is 44.6, not 0, because patients with the same index have different progressions.

### Workflow 6: When More Predictors Still Help (Longley)

Longley's data in statsmodels: 16 yearly US economic records, 1947 to 1962, with six strongly related predictors of total employment. Each year is predicted by a model that never saw it (leave-one-out cross-validation); least squares on the first 1 to 6 predictors, and ridge on all six:

```python
"""Too many features for too few rows. Longley's data (statsmodels): 16 yearly US economic records, 1947 to 1962, six strongly related predictors of total employment.
Ordinary least squares on the first m predictors and ridge on all six, scored by leave-one-out cross-validation (every year predicted by a model that never saw it).
Errors are root-mean-square, in thousands of people."""
import numpy as np
from sklearn.linear_model import LinearRegression, Ridge
from sklearn.model_selection import LeaveOneOut, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from statsmodels.datasets import longley

data = longley.load_pandas().data
y = data["TOTEMP"].to_numpy()
X = data.drop(columns="TOTEMP")
print(f"{len(y)} years, predictors in this order: {', '.join(X.columns)}; TOTEMP runs from {y.min():.0f} to {y.max():.0f} thousand")


def errors(model, cols):
    Xs = X.iloc[:, cols].to_numpy()
    fitted = model.fit(Xs, y).predict(Xs)
    loo = cross_val_predict(model, Xs, y, cv=LeaveOneOut())
    return np.sqrt(np.mean((fitted - y) ** 2)), np.sqrt(np.mean((loo - y) ** 2))


print(f"\n{'model':32} {'train error':>12} {'leave-one-out error':>20}")
print(f"{'mean only':32} {np.sqrt(np.mean((y - y.mean()) ** 2)):>12.1f} {np.sqrt(np.mean([(y[i] - np.delete(y, i).mean()) ** 2 for i in range(len(y))])):>20.1f}")
for m in range(1, 7):
    tr, lo = errors(make_pipeline(StandardScaler(), LinearRegression()), list(range(m)))
    print(f"{'least squares, first ' + str(m) + ' predictors':32} {tr:>12.1f} {lo:>20.1f}")
for alpha in (0.001, 0.01, 0.1, 1, 10):
    tr, lo = errors(make_pipeline(StandardScaler(), Ridge(alpha)), list(range(6)))
    print(f"{'ridge, all 6, alpha ' + format(alpha, 'g'):32} {tr:>12.1f} {lo:>20.1f}")
```

**Observed Output:**

```text
16 years, predictors in this order: GNPDEFL, GNP, UNEMP, ARMED, POP, YEAR; TOTEMP runs from 60171 to 70551 thousand

model                             train error  leave-one-out error
mean only                              3400.4               3627.1
least squares, first 1 predictors        814.4                918.6
least squares, first 2 predictors        603.3                782.8
least squares, first 3 predictors        471.7                649.6
least squares, first 4 predictors        409.6                597.8
least squares, first 5 predictors        382.0                604.8
least squares, first 6 predictors        228.6                424.8
ridge, all 6, alpha 0.001               229.5                407.6
ridge, all 6, alpha 0.01                250.0                417.2
ridge, all 6, alpha 0.1                 337.9                493.8
ridge, all 6, alpha 1                   439.6                556.1
ridge, all 6, alpha 10                  841.8                990.0
```

- **The gap between training and leave-one-out error grows with the number of predictors:** 814.4 against 918.6 with one predictor, 228.6 against 424.8 with six. That is what a model gaining flexibility looks like.
- **Yet six predictors have the lowest leave-one-out error** (424.8; 597.8 with four, 604.8 with five). More flexibility is not always overfitting: the sixth predictor, the year, carries a trend the others lack. Check the validation score, not the gap alone.
- **Ridge helps a little here:** 407.6 at alpha 0.001 against 424.8 for plain least squares, then worse as the penalty grows (556.1 at alpha 1, 990.0 at alpha 10).

---

## 6. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **Change the noise.** In the carousel program set the noise level to 0.3 (three times larger) and rerun. Predict, before running, what happens to the bias², the variance, and the best degree. Then check.
2. **Diagnose from numbers.** For each pair (training, validation accuracy) say what is wrong and one fix: (a) 0.98 and 0.71; (b) 0.72 and 0.70; (c) 0.91 and 0.90 while a human expert gets 0.99; (d) 0.88 and 0.87 and the validation score rose steadily with each larger sample in the learning curve.
3. **Pick the lever.** A random forest has training accuracy 1.00 and validation 0.82. List three changes in order of how much you would expect each to help and why.
4. **Regularization by hand.** Using Workflow 2, explain why choosing the ridge penalty on the training score would always choose the smallest value, and which score you must use instead.

<details><summary>Answers</summary>

1. The bias² does not depend on the noise (it is a property of the model family and the true curve), so it is essentially unchanged: 0.0808 against 0.0807 at degree 0, 0.0044 against 0.0039 at degree 8. The variance scales with the **square** of the noise level, so it grows about 9 times: at degree 11 it goes from 0.3190 to 2.8708. The best degree moves down, from **8 to 4**, because a noisier sample supports less flexibility. The lesson: the right model complexity depends on how much data and noise you have, not only on the problem.
2. (a) Overfitting, a gap of 0.27: regularize or simplify, or add data. (b) Underfitting, both low and close: a richer model or better features. (c) Both are high and close but far below human performance: bias or missing information, so better features or a different model family, and check the labels. (d) The validation curve is still rising: the model is data-limited, so more data would help.
3. First, restrict the trees (a larger `min_samples_leaf`, a `max_depth`, fewer features per split) to reduce variance; second, more training data if the learning curve is still rising; third, tune the number of trees and use bagging or a simpler model. A forest with unlimited trees memorizes the training set, so the training score of 1.00 says little: the gap is the signal.
4. The training error never rises with flexibility, so it always picks the smallest penalty (ridge with alpha = 0.001 has a training R² of 0.858, the highest in the table, and a validation R² of -7.6). Choose on a **validation** score (cross-validation), as in the table: the best alpha is 1000.

</details>

### Independent Challenge

A team's classifier has a training AUC of 0.99 and a validation AUC of 0.71. A manager proposes buying ten times more labelled data. Decide whether to do it, say how you would find out, and list what else you would try first and why.

<details><summary>Architectural Discussion</summary>

**Diagnosis.** A gap of 0.28 with near-perfect training is a variance problem, so more data can help in principle, but ten times more labels is expensive, and the question is how much it would help.

**Find out cheaply.** Draw a learning curve: train on 10%, 20%, 40%, 80% and 100% of the current data and plot training and validation AUC. If validation is still rising steeply at 100%, extrapolate it to 10 times (using a fit on the log of the sample size) to estimate the gain. If it is flattening, more data of the same kind will not close the gap.

**Cheaper levers first.** Regularize or simplify the model; reduce the number of features; use bagging or an ensemble; stronger early stopping or weight decay; data augmentation if it applies; check for duplicates and leakage that make training look perfect (Module 02). These reduce variance without new labels.

**Also check the validation set.** A validation AUC of 0.71 from a small validation set has a wide error bar (Module 03), and a distribution shift between training and validation (a different time period or source) can produce a similar gap that more data of the old kind would not fix.

**Decision.** Buy data only if the curve says it will help by enough to matter for the product, and only after the cheaper levers have narrowed the gap. State the expected gain and its uncertainty in the request.

</details>

---

## 7. Common Mistakes and Troubleshooting

- **Judging a model by its training score.** It always improves with flexibility.
- **Adding data to an underfitting model.** Both curves are flat and close together; more rows change nothing.
- **Simplifying a model that already underfits.** Check the training error first.
- **Choosing hyperparameters on the training set.** Use validation or cross-validation.
- **Reading small differences between points on a curve as real.** The spread across folds can be as large as the difference (Workflow 2).
- **Ignoring the noise floor.** If a human expert or a much bigger model cannot do better, the information may not be in the features.
- **Forgetting that complexity depends on the data size.** A model that is right for 100,000 rows can overfit 1,000.
- **Assuming "more parameters" always means overfitting.** The double-descent results show it depends on how the model is fitted; do not assume either way, measure.

---

## 8. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: The validation score stopped improving as you made the model bigger, but the training score keeps climbing. What now?</strong></summary>

You are past the optimum on the complexity axis: the extra capacity is fitting noise. Go back to the setting where validation peaked, or regularize (a penalty, early stopping, dropout) so that the extra capacity is constrained, and confirm on a second validation split, because the peak of a noisy curve can be a few points wide.

</details>

<details><summary><strong>Checkpoint 2: Two curves converge at 0.74 and nothing you add to the model changes that. What have you found?</strong></summary>

Either a **bias** that your whole model family shares (a different family or new features might lift it) or the **noise floor** of this feature set (the information is not there). Test it by giving the model a much more flexible family on a subsample: if even that cannot beat 0.74 on validation, look at the data and the labels, not the algorithm.

</details>

<details><summary><strong>Checkpoint 3: A colleague says "bigger models always overfit, so we use small ones". What is your response?</strong></summary>

Size is not the same as capacity in use, and the picture changes with how the model is fitted. For small, noisy, tabular data the classical advice (control complexity, regularize, validate) is right, as Workflow 2 shows. But very flexible models fitted to interpolation can do well (double descent). Decide by measuring validation error as capacity grows, not by a rule.

</details>

### Checkpoint Quiz

1. Write the three parts of the expected squared error, and say which can be reduced by more data.
2. What does it mean when the training and validation curves are close together at a poor score?
3. In the carousel program, why did the training error reach 0.0000 at degree 11 while the test error was 0.3538?
4. How does a ridge penalty trade bias for variance?
5. In Workflow 3, where is the peak in error, and why there?
6. On 20-patient samples the test error rose from 65.1 at degree 1 to 110.4 at degree 3 while the training error fell. Which part of the error grew?

<details><summary>Answers</summary>

1. Bias squared, variance and noise. More data reduces the **variance** (the fit depends less on one sample) and, for a flexible enough model, can reduce bias too; it cannot reduce the noise.
2. High bias: the model is too simple (or lacks the right features) to fit even the training data. More data will not help; a richer model or better features might.
3. Twelve points can be fitted exactly by a polynomial with twelve coefficients, so the training error is zero, but the curve between the points oscillates wildly, so the variance (0.3190) and the error on new points are large.
4. A larger penalty shrinks the coefficients, so the model is less able to follow the training sample: bias goes up, variance goes down. A penalty of zero is ordinary least squares, with the lowest bias and the highest variance.
5. At 40 features, equal to the number of training samples: the system has just enough unknowns to fit the data exactly, but is nearly singular, so the noise in the data is amplified into the coefficients and the test error explodes (median 45.7, mean 32,522); with more features the minimum-norm solution is better behaved.
6. The variance. The spread of the fits went from 17.9 to 84.3 (Build It Up), while the gap of the average fit changed little (62.6 to 71.4). A more flexible curve follows each sample's quirks, so it moves from sample to sample.

</details>

---

## 9. Interview Practice

> [!interview]
> Your model has 99% training accuracy and 70% validation accuracy. Walk me through what you do.

<details><summary>What a strong answer covers</summary>

- Diagnose overfitting (variance): a large gap with near-perfect training; first check for leakage and duplicates, since an unrealistically perfect training score can also mean the model memorizes identifiers.
- Draw a learning curve to see whether more data would help, and a validation curve over a complexity knob.
- Levers: regularization, simpler model, fewer features, early stopping, bagging, augmentation, more data.
- Validate the fix on data that was not used to choose it; mention the noise floor and the spread across folds.

</details>

> [!interview]
> Explain the bias-variance tradeoff, and what double descent says about it.

<details><summary>What a strong answer covers</summary>

- Expected squared error = bias² + variance + noise; simple models have high bias and low variance, flexible models the reverse; the best complexity minimizes the sum on validation data.
- It is measurable when the truth is known: average the fits for bias, measure the spread for variance.
- Double descent: with very flexible models that interpolate the training data, the error peaks at the interpolation threshold and can fall again beyond it; the classical curve is the first part of a longer story, and the practical advice (validate, regularize) still stands.

</details>

---

## Further Reading and Sources

- [scikit-learn: Underfitting vs. Overfitting](https://scikit-learn.org/stable/auto_examples/model_selection/plot_underfitting_overfitting.html) — polynomial regression of degrees 1, 4 and 15 on noisy cosine samples, with the cross-validated errors quoted above.
- [Belkin, Hsu, Ma and Mandal, "Reconciling modern machine learning practice and the bias-variance trade-off" (arXiv 1812.11118; PNAS 2019)](https://arxiv.org/abs/1812.11118) — the double descent curve and its relation to the textbook U-shaped curve.
- [scikit-learn: Learning curves and validation curves](https://scikit-learn.org/stable/modules/learning_curve.html) — `learning_curve`, `validation_curve` and how to read them.
- [scikit-learn: Ridge regression and classification](https://scikit-learn.org/stable/modules/linear_model.html#ridge-regression-and-classification) — the penalty $\lambda\lVert w\rVert_2^2$ (`alpha`) used in Workflow 2.
- [scikit-learn: toy datasets](https://scikit-learn.org/stable/datasets/toy_dataset.html) and [Efron, Hastie, Johnstone and Tibshirani, "Least Angle Regression", Annals of Statistics 32(2), 2004](https://projecteuclid.org/journals/annals-of-statistics/volume-32/issue-2/Least-angle-regression/10.1214/009053604000000067.full) — the diabetes data of the build-up and Workflows 4 and 5.
- [statsmodels: Longley dataset](https://www.statsmodels.org/stable/datasets/generated/longley.html) — the 16 years of Workflow 6 (Longley, 1967).
- [scikit-learn: `KNeighborsRegressor`](https://scikit-learn.org/stable/modules/generated/sklearn.neighbors.KNeighborsRegressor.html) — the model of Workflow 5.

## Cheat Sheet

> [!cheatsheet] Bias, variance and overfitting
> ### The moves
> - `learning_curve(model, X, y, cv=cv, train_sizes=sizes)` gives train and validation score against data size.
> - `validation_curve(model, X, y, param_name=..., param_range=...)` sweeps one flexibility knob.
> - `PolynomialFeatures(d)` inside `make_pipeline` makes degree a setting.
> - `Ridge(alpha)` shrinks coefficients; `max_depth` limits a tree.
> - `KNeighborsRegressor(k)`: small k is flexible, large k is rigid.
> - Cut a sample into folds and pick the degree with the lowest cross-validated error.
>
> ### Decide
> - Small gap and a poor score: bias, so a richer model or better features; more data will not help.
> - Large gap: variance, so more data, a simpler model or a penalty.
> - Training error only falls with flexibility, so choose by validation error.
> - Curves nearly together at a high score (SVC: 0.999 and 0.990): a good fit.
> - Differences smaller than the fold spread are not a ranking.
>
> ### Numbers worth remembering
> - Polynomial on 20 patients: train 58.4 to 55.8, test 65.1 to 110.4, from degree 1 to 3.
> - Spread of the fits: 17.9 at degree 1, 84.3 at degree 3, 10,475.6 at degree 6.
> - Degree 6 cross-validated error: 648.8 at 20 patients, 83.8 at 60, 63.4 at 442.
> - Neighbours: test error 87.4 at k = 1, 65.2 at k = 20, 77.6 at k = 100.
> - Tree depth 2 had the best validation R2 (0.339); depth 12 gave -0.166.
>
> ### Traps
> - A cubic through 4 patients has training error 0.0 and a held-out error of 36.3, worse than the mean (33.2).
> - Ridge with almost no penalty on 286 features: validation R2 -7.625.
> - Error peaks where features equal samples (40): median test error 45.7.
> - The second descent (0.883) was not better than the first minimum (0.750).
> - Training error alone always picks the most flexible model.
>
> ### Before you ship
> - [ ] Plot train and validation score against data size.
> - [ ] Sweep the flexibility knob and pick the validation minimum.
> - [ ] Check the spread over folds before ranking settings.
> - [ ] Compare with the mean-only baseline (77.0 to 78.5 here).

## Next

Continue to **[Module 05: Evaluation Metrics: Regression, Classification, and PR vs. ROC Curves](../05-evaluation-metrics-regression-and-classification/README.md)**, which turns the question "is it good enough?" into a choice of metric.
