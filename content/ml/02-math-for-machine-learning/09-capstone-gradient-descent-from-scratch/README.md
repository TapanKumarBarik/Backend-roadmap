# Module 09: Capstone: Gradient Descent Optimizer from Scratch

**Optional warm-up:** [Download the 02-gradient starter and checker](/downloads/ml/02-gradient.zip). Extract it, complete `starter.py`, and run `python check.py`. This small check prepares one skill for the full assignment below.

> **Prerequisites:** [Track 02, Module 05: Gradient Descent: Batch, SGD, Momentum, and Adam](../05-gradient-descent-sgd-momentum-and-adam/README.md) and [Module 04: Gradients, Jacobians, Hessians, and Convexity](../04-gradients-jacobians-and-hessians/README.md). Module 08 (cross-entropy) gives the loss used here.  
> **Estimated Time:** 120-150 minutes with the lab and the programs  
> **Target Audience:** Engineers who have read how Adam works and now have to write one, test it, and trust it: backend engineers moving into ML, and ML engineers who reimplement an optimizer for a framework or a service.
>
> [!TIP]
> **The Golden Rule of Writing an Optimizer:** **Test the pieces, not the final number.** A gradient that is wrong by a constant, an Adam step that is 3.16 times too long, or batches that hold one class each can leave the held-out accuracy where it was. Check the gradient against finite differences, check the first step against a number you can compute by hand, and check what the batches look like. Only then read the loss curve.

---

## Why This Matters

**BERT's original fine-tuning optimizer left out a line of Adam, and small datasets paid for it (Zhang et al. and Mosbach et al., 2020, ICLR 2021).** The optimizer in the reference code of BERT (Devlin et al., 2019) is "BERTAdam", an Adam variant in which, in the words of Zhang, Wu, Katiyar, Weinberger and Artzi (*Revisiting Few-sample BERT Fine-tuning*), the bias correction is omitted: the running averages are used as they are, although they start at zero. On small datasets the authors report that the missing correction makes the early steps too large, and that without it "we observe many degenerate runs": on RTE they report that 48% of the fine-tuning runs over 50 random seeds ended below 55% accuracy, near guessing, and that the correction brings the runs together. They call the omission the main cause of degenerate models on small datasets. On the large MNLI dataset they find no significant difference. Mosbach, Andriushchenko and Klakow (*On the Stability of Fine-tuning BERT*) note the same detail ("it does not include the bias correction in ADAM") and find that putting it back gives more stable results and allows larger learning rates for BERT and ALBERT. The line is two divisions. Nothing crashed, no loss turned to infinity, and for years people tuned around it.

That is the lesson of a capstone. The module has you write the optimizer, and the interesting part is what you do after: a harness that checks the pieces, and a measurement of what each mistake does. On the 569 breast cancer tumours of the Wisconsin data (Wolberg, Street and Mangasarian, UCI) the module's reference optimizer, mini-batch Adam on a logistic regression, ends at a training loss of 0.0377 and a held-out accuracy of 0.9720 (139 of 143 tumours). Put back, one at a time, six mistakes of the kind found in real code, and three of the six leave the accuracy at exactly 0.9720 and the training loss at or below the reference's, yet each fails a check. The accuracy alone passes 13 of the 63 broken combinations. The module is about the checks.

---

## Build It Up: From One Gradient to a Tested Optimizer

### By Hand: A Gradient on Three Tumours, and How to Know It Is Right

Real data: three tumours of scikit-learn's `load_breast_cancer` (Wolberg, Street and Mangasarian, UCI), rows 0, 19 and 68. The one feature is the mean radius, standardised over all 569 tumours and rounded to one decimal, and the label is 1 for malignant.

| Tumour | 0 | 19 | 68 |
| :--- | ---: | ---: | ---: |
| $x$ (mean radius) | 1.1 | -0.2 | -1.4 |
| $y$ (1 = malignant) | 1 | 0 | 0 |

The model is $p = \sigma(wx + b)$ and the loss is the mean log loss $L = \frac{1}{3}\sum_i \bigl[\ln(1 + e^{z_i}) - y_i z_i\bigr]$ with $z_i = w x_i + b$. At $w = b = 0$ every probability is $\tfrac12$. Find the loss, then the gradient $\partial L/\partial w = \frac13\sum_i (p_i - y_i)\,x_i$ and $\partial L/\partial b = \frac13\sum_i (p_i - y_i)$.

**Pause here.** Then test your gradient the way a library would: nudge $w$ by $\pm h$ with $h = 0.001$, compute the loss each time, and divide the difference by $2h$. What should you get, and what would you see if the gradient had the wrong sign, or if the loss had been summed and not averaged?

<details><summary>Check your answer</summary>

The loss is $\ln 2 = 0.6931$. The residuals $p - y$ are $-0.5, +0.5, +0.5$, so $\partial L/\partial w = (-0.5 \cdot 1.1 + 0.5 \cdot (-0.2) + 0.5 \cdot (-1.4))/3 = -0.45$ and $\partial L/\partial b = 0.5/3 = 0.1667$. The central difference gives the same two numbers to six decimals. A flipped sign would read $+0.45$, a relative error of 200% against the numeric value; a summed loss would read $-1.35$, also 200% away. A gradient check separates a right gradient from a wrong one by many orders of magnitude (7.56e-11 against 0.95 and 2.00 in the harness), so the exact tolerance hardly matters.

One step of gradient descent with $\eta = 0.5$ moves to $w = 0.2250$, $b = -0.0833$ and lowers the loss to 0.5864. One step of Adam with a learning rate of 0.1 moves each parameter by exactly 0.1 (Module 05); without the bias correction it moves each by 0.3162. That ratio, 3.162, is $(1 - \beta_1)/\sqrt{1 - \beta_2}$, and it is the check the module uses to catch the BERTAdam omission.

</details>

### The Slow Way: Check Every Weight Against the Loss

The finite-difference check costs two loss evaluations per parameter. On the model of the Workflow below (30 weights and a bias) that is 62 loss evaluations for one gradient, against one backward pass: far too slow to train with, and exactly right for a test run once, on a handful of rows, before training. Run on 20 rows at a random point the check of the reference gradient gives a largest relative error of 7.56e-11 (Workflow 1).

### One Change at a Time: From a Gradient to a Library With Tests

1. **Write the loss and the gradient for a batch**, and a function that checks one against the other (`gradient_error` in the program below).
2. **Write the optimizer steps** (SGD and Adam) as functions that take the parameters, the gradient and a state, so they can be tested alone.
3. **Add three tests of the first step**: the loss on that batch goes down, Adam's first step is $\text{lr}$ in every weight that has a gradient, and the first batch holds both classes.
4. **Put four mistakes back, one at a time**, and see which test catches which. Then read the table of the program's output, not the loss.

The program uses the standard library only, on 16 real tumours (every 36th row), so you can run it here. The data are two features (mean radius and mean concavity, standardised and rounded to one decimal).

```python
"""A small optimiser library with a checker, on real data. Data: 16 tumours (every 36th row from row 0) of scikit-learn's breast cancer set
(Wolberg, Street and Mangasarian, UCI): mean radius and mean concavity, standardised over all 569 tumours and rounded to one decimal; 1 = malignant.
Logistic regression, mini-batches of 4, Adam or plain SGD. Four mistakes can be switched on one at a time and the checker reports which tests catch
them. Standard library only."""
import math
import random

ROWS = [(1.1, 2.7, 1), (0.0, 0.5, 1), (0.9, 1.0, 1), (2.3, 4.2, 1), (-1.0, -0.8, 0), (3.7, 2.5, 1), (-0.6, -0.3, 0), (1.6, 1.9, 1),
        (-0.8, 0.0, 0), (-0.5, -0.9, 0), (-0.5, -1.1, 0), (-0.2, 0.0, 0), (1.7, 1.6, 1), (1.0, 1.6, 1), (-1.4, 0.1, 0), (-0.7, -0.3, 0)]


def loss(p, rows):
    total = 0.0
    for a, b, y in rows:
        z = p[0] * a + p[1] * b + p[2]
        total += math.log(1 + math.exp(z)) - y * z
    return total / len(rows)


def make_grad(sign=False, summed=False):
    def grad(p, rows):
        g = [0.0, 0.0, 0.0]
        for a, b, y in rows:
            r = 1 / (1 + math.exp(-(p[0] * a + p[1] * b + p[2]))) - y
            g[0] += r * a
            g[1] += r * b
            g[2] += r
        scale = (1.0 if summed else 1 / len(rows)) * (-1.0 if sign else 1.0)
        return [gi * scale for gi in g]
    return grad


def adam_step(p, g, state, lr=0.05, correct=True, b1=0.9, b2=0.999, eps=1e-8):
    m, v, t = state
    t += 1
    m = [b1 * mi + (1 - b1) * gi for mi, gi in zip(m, g)]
    v = [b2 * vi + (1 - b2) * gi * gi for vi, gi in zip(v, g)]
    mh = [mi / (1 - b1 ** t) for mi in m] if correct else m
    vh = [vi / (1 - b2 ** t) for vi in v] if correct else v
    new = [pi - lr * a / (math.sqrt(c) + eps) for pi, a, c in zip(p, mh, vh)]
    return new, (m, v, t)


def sgd_step(p, g, state, lr=0.05):
    return [pi - lr * gi for pi, gi in zip(p, g)], state


def train(step_fn, grad, rows, epochs=100, shuffle=True, seed=0):
    rng = random.Random(seed)
    p, state = [0.0, 0.0, 0.0], ([0.0] * 3, [0.0] * 3, 0)
    rows = list(rows)
    first = None
    for _ in range(epochs):
        if shuffle:
            rng.shuffle(rows)
        for s in range(0, len(rows), 4):
            batch = rows[s:s + 4]
            new, state = step_fn(p, grad(p, batch), state)
            if first is None:
                first = (p, new, batch)
            p = new
    return p, first


def gradient_error(grad, rows):
    p = [0.3, -0.2, 0.1]
    g = grad(p, rows)
    worst = 0.0
    for j in range(3):
        up, dn = list(p), list(p)
        up[j] += 1e-5
        dn[j] -= 1e-5
        num = (loss(up, rows) - loss(dn, rows)) / 2e-5
        worst = max(worst, abs(g[j] - num) / max(abs(g[j]), abs(num), 1e-12))
    return worst


def checker(name, grad, step_fn, shuffle=True, lr=0.05):
    rows = ROWS if shuffle else sorted(ROWS, key=lambda r: r[2])
    p, (p0, p1, batch) = train(step_fn, grad, rows, shuffle=shuffle)
    moved = [abs(a - b) / lr for a, b in zip(p0, p1) if abs(a - b) > 0]  # a weight whose first gradient is exactly zero does not move
    ys = [r[2] for r in batch]
    results = [
        ("gradient matches finite differences", gradient_error(grad, ROWS) < 1e-6, f"error {gradient_error(grad, ROWS):.1e}"),
        ("first step goes downhill", loss(p1, batch) < loss(p0, batch), f"{loss(p0, batch):.4f} to {loss(p1, batch):.4f}"),
        ("first Adam step is lr per weight", max(abs(f - 1) for f in moved) < 0.01, "steps/lr " + " ".join(f"{f:.3f}" for f in moved)),
        ("first batch holds both classes", 0 < sum(ys) < len(ys), f"{sum(ys)} of {len(ys)} malignant"),
    ]
    print(f"{name:<22} final loss {loss(p, ROWS):8.4f} | " + " ".join("pass" if ok else "FAIL" for _, ok, _ in results))
    return results


print("== the reference, then one mistake at a time ==")
good = make_grad()
ref = checker("reference (Adam)", good, adam_step)
checker("gradient sign flipped", make_grad(sign=True), adam_step)
checker("loss summed, not mean", make_grad(summed=True), adam_step)
checker("no bias correction", good, lambda p, g, s: adam_step(p, g, s, correct=False))
checker("rows sorted by label", good, adam_step, shuffle=False)
print("tests, in order:", " | ".join(name for name, _, _ in ref))

print()
print("== the 'loss summed' mistake with plain SGD: the same as a step 4 times larger (batches of 4) ==")
for label, grad, lr in (("mean loss, step 0.05", good, 0.05), ("summed loss, step 0.05", make_grad(summed=True), 0.05), ("mean loss, step 0.2", good, 0.2)):
    p, _ = train(lambda q, g, s, lr=lr: sgd_step(q, g, s, lr=lr), grad, ROWS)
    print(f"SGD, {label:<24}: final loss {loss(p, ROWS):.6f}")
```

Observed output:

```text
== the reference, then one mistake at a time ==
reference (Adam)       final loss   0.0324 | pass pass pass pass
gradient sign flipped  final loss  44.4938 | FAIL FAIL pass pass
loss summed, not mean  final loss   0.0324 | FAIL pass pass pass
no bias correction     final loss   0.0109 | pass pass FAIL pass
rows sorted by label   final loss   0.0331 | pass pass pass FAIL
tests, in order: gradient matches finite differences | first step goes downhill | first Adam step is lr per weight | first batch holds both classes

== the 'loss summed' mistake with plain SGD: the same as a step 4 times larger (batches of 4) ==
SGD, mean loss, step 0.05    : final loss 0.093507
SGD, summed loss, step 0.05  : final loss 0.051001
SGD, mean loss, step 0.2     : final loss 0.051001
```

Three things to read. The reference passes all four tests. The flipped sign is caught by the gradient and the downhill tests and ends at a loss of 44.49: the loss grows, the one case where the loss itself gives it away. The summed loss is caught only by the gradient check, and with Adam it trains exactly like the reference (0.0324 in both), because Adam divides its step by the gradient's own scale; with plain SGD the same mistake is a step 4 times larger (batches of 4), which the last three lines show: summed at 0.05 equals mean at 0.2 (0.051001 for both). Missing bias correction ends at a lower loss than the reference here (0.0109 against 0.0324), and the "rows sorted by label" case ends at 0.0331: a number that looks as good or better, while a test fails. This 16-row demonstration is a run of one seed, not a ranking of the methods. The first program in the Build It Up is the by-hand version of the same checks:

```python
"""The hand-sized version of the capstone. Data: three tumours (rows 0, 19 and 68) of scikit-learn's breast cancer set (Wolberg, Street and
Mangasarian, UCI): mean radius standardised over all 569 tumours and rounded to one decimal, label 1 = malignant. Model p = sigmoid(w x + b),
loss = mean log loss. Standard library only."""
import math

X = [1.1, -0.2, -1.4]
Y = [1, 0, 0]
N = len(X)


def loss(w, b):
    total = 0.0
    for x, y in zip(X, Y):
        z = w * x + b
        total += math.log(1 + math.exp(z)) - y * z
    return total / N


def grad(w, b):
    r = [1 / (1 + math.exp(-(w * x + b))) - y for x, y in zip(X, Y)]
    return sum(ri * x for ri, x in zip(r, X)) / N, sum(r) / N


print("== by hand: the loss and the gradient at w = 0, b = 0 ==")
print(f"loss {loss(0, 0):.4f} (that is ln 2: every probability is one half)")
gw, gb = grad(0, 0)
print(f"gradient: dL/dw = {gw:.4f}, dL/db = {gb:.4f}")

print()
print("== the gradient check: central differences with h = 0.001 ==")
h = 1e-3
num_w = (loss(h, 0) - loss(-h, 0)) / (2 * h)
num_b = (loss(0, h) - loss(0, -h)) / (2 * h)
print(f"dL/dw: analytic {gw:.6f}, numeric {num_w:.6f}")
print(f"dL/db: analytic {gb:.6f}, numeric {num_b:.6f}")
print(f"if the gradient had the wrong sign: dL/dw would read {-gw:.4f}, {abs(-gw - num_w) / abs(num_w):.1%} away from the numeric value")
print(f"if the loss were summed and not averaged: dL/dw would read {gw * N:.4f}, {abs(gw * N - num_w) / abs(num_w):.1%} away")

print()
print("== one step of gradient descent and one of Adam from (0, 0) ==")
eta = 0.5
print(f"gradient descent, step {eta}: w = {-eta * gw:.4f}, b = {-eta * gb:.4f}, loss {loss(-eta * gw, -eta * gb):.4f}")
lr, b1, b2, eps = 0.1, 0.9, 0.999, 1e-8
for name, correct in (("with bias correction", True), ("without bias correction", False)):
    mw, mb = (1 - b1) * gw, (1 - b1) * gb
    vw, vb = (1 - b2) * gw * gw, (1 - b2) * gb * gb
    if correct:
        mw, mb, vw, vb = mw / (1 - b1), mb / (1 - b1), vw / (1 - b2), vb / (1 - b2)
    sw = lr * mw / (math.sqrt(vw) + eps)
    sb = lr * mb / (math.sqrt(vb) + eps)
    print(f"Adam {name}: step in w = {-sw:.4f}, in b = {-sb:.4f}, so {abs(sw) / lr:.3f} times lr in w")
```

Observed output:

```text
== by hand: the loss and the gradient at w = 0, b = 0 ==
loss 0.6931 (that is ln 2: every probability is one half)
gradient: dL/dw = -0.4500, dL/db = 0.1667

== the gradient check: central differences with h = 0.001 ==
dL/dw: analytic -0.450000, numeric -0.450000
dL/db: analytic 0.166667, numeric 0.166667
if the gradient had the wrong sign: dL/dw would read 0.4500, 200.0% away from the numeric value
if the loss were summed and not averaged: dL/dw would read -1.3500, 200.0% away

== one step of gradient descent and one of Adam from (0, 0) ==
gradient descent, step 0.5: w = 0.2250, b = -0.0833, loss 0.5864
Adam with bias correction: step in w = 0.1000, in b = -0.1000, so 1.000 times lr in w
Adam without bias correction: step in w = 0.3162, in b = -0.3162, so 3.162 times lr in w
```

![Training loss of the reference optimiser and of six variants with one mistake each](images/loss-curves.svg)

### Try It: Put the Mistakes Back

The lab below has the reference optimizer of Workflow 1 (mini-batch Adam, 426 training tumours, 30 standardised features, a step of 0.05, batches of 32, 60 epochs) and six mistakes you can switch on in any combination. All 64 combinations were run, and the checker's seven checks, the final loss and the held-out accuracy are those measured numbers. The black line is the reference's training loss; the red line is the run you built.

<!-- play: m2-optimizer-capstone-lab -->

Things to try:

- **Switch on "loss summed", "no bias correction" and "rows sorted by label" together.** The training loss ends at 0.0319 and the held-out accuracy is 0.9720, both at least as good as the reference's 0.0377 and 0.9720, and checks 1, 3 and 7 fail. This is a model that would ship.
- **Switch on only "gradient sign flipped".** Checks 1, 2, 4, 5 and 6 fail; the loss ends at 597 and the accuracy is 0.1189, worse than guessing, because the model learned the opposite classes.
- **Switch on "features not scaled" and "step 20 times too big".** The loss ends at 6.55 and the accuracy is 0.9441, within three points of the reference, yet checks 2, 4, 5 and 6 fail (check 6 allows 2 points).
- **Switch on "step 20 times too big" and "loss summed".** Checks 1 and 5 fail; the loss ends at 0.0568 and accuracy 0.9650. Adam should make a summed loss invisible, yet the loss of this run (0.0568) differs from that of the big step alone (0.1986): with a step this large the run is sensitive to tiny differences, and ten seeds of the big step alone range from 0.04171 to 0.1986. One run of a bad setting is a weak guide, which is a reason to test the pieces.
- **Switch all six on.** The loss ends at 1,126,944 and the accuracy is 0.3706, and all seven checks fail.

![Checks failed by each single mistake](images/checks-by-mistake.svg)

---

## 1. The Design of the Harness

The capstone is one harness with four parts, and it is the part you reuse on your own optimizer.

```mermaid
flowchart LR
    Data["Real data<br/>569 tumours, 30 features<br/>train 426 / test 143"] --> Opt["Reference optimizer<br/>mini-batch Adam<br/>on logistic regression"]
    Switches["Six switchable mistakes"] --> Opt
    Opt --> Checks["Seven checks<br/>gradient, first step,<br/>blow-up, loss, accuracy, batches"]
    Checks --> Table["Measured table<br/>64 runs, read by the lab"]
```

1. **The reference.** Mini-batch Adam on a logistic regression, standardised features (statistics from the training rows only), batches of 32 shuffled every epoch, a learning rate of 0.05, 60 epochs: 840 steps.
2. **The switches.** Each mistake is one line of code in a different place: the features, the learning rate, the sign of the gradient, a division by the batch size, the bias correction, the order of the rows.
3. **The checks.** Seven small tests, each with a threshold set from the reference run before any mistake was put back (the final-loss limit is 1.5 times the reference's, the accuracy limit 2 points below it, and the training loss may never exceed 1.5, about twice its starting value of $\ln 2$).
4. **The measurement.** Every one of the 64 combinations is run, and the outcomes are written to a table: no check is predicted, all are measured.

---

## 2. The Maths the Checks Rest On

**The gradient check.** The central difference $\dfrac{L(\theta + h e_j) - L(\theta - h e_j)}{2h}$ differs from $\partial L/\partial \theta_j$ by a term of order $h^2$ (Taylor's theorem), so with $h = 10^{-5}$ and a smooth loss the two agree to many digits in double precision, until rounding error of order $\epsilon_{\text{machine}}/h$ takes over. Compare with a relative error, $\lvert a - n\rvert/\max(\lvert a\rvert, \lvert n\rvert)$, and test at a random point, not at zero, where many gradients vanish by symmetry. A correct gradient in the harness gives 7.56e-11; a flipped sign gives 2.00 (it is exactly 2 because $\lvert a - n \rvert = 2\lvert n \rvert$) and a loss summed over 32 rows gives 0.95 (it would be $31/32 \approx 0.97$ if every parameter showed the full factor; the harness reports the worst of 31 parameters on 20 rows).

**Adam's first step.** With zero-initialised averages, $m_1 = (1 - \beta_1) g$ and $v_1 = (1 - \beta_2) g^2$. With the correction $\hat m_1 = g$ and $\hat v_1 = g^2$ and the step is $\text{lr}\cdot g/(\lvert g \rvert + \epsilon) \approx \text{lr}\cdot\text{sign}(g)$. Without it the step is $\text{lr}\cdot\dfrac{(1 - \beta_1)\,g}{\sqrt{1 - \beta_2}\,\lvert g \rvert} = \dfrac{1 - \beta_1}{\sqrt{1 - \beta_2}}\ \text{lr}\cdot\text{sign}(g)$: 3.162 times too long for $\beta_1 = 0.9$, $\beta_2 = 0.999$, and 10 times too long for $\beta_2 = 0.9999$. The factor fades as $1 - \beta^t \to 1$, which takes 44 steps for $\beta_1 = 0.9$ and 4,603 for $\beta_2 = 0.999$ (Exercise 4): on a small dataset with few steps, the biased phase is most of the run, and on a large one it is a small part. That is the pattern the BERT authors report.

**Scale invariance of Adam.** Multiply the gradient by $c$ and both $m$ and $\sqrt{v}$ scale by $c$, so the step $\text{lr}\,\hat m/(\sqrt{\hat v} + \epsilon)$ does not change, except through $\epsilon$. That is why a gradient that is $c$ times too big is invisible in Adam's loss curve, and visible in SGD's, where the step is $\eta g$ (a step $c$ times larger: stable only if $\eta c < 2/\lambda_{\max}$, Module 05). It also means a loss that is summed and not averaged changes the effect of any term added to the loss, such as a weight penalty, and it will not be seen in the loss curve.

**Unscaled features.** The Hessian of the logistic loss is $\frac1n X^\top D X$ with $D$ diagonal, so a feature $1{,}000$ times larger gives a curvature a million times larger in its direction (Module 04). Adam divides each coordinate by its own gradient scale, but a step of the learning rate in a weight that multiplies a feature of size 1,000 moves the logit by 1,000 times as much. Workflow 1 measures what that does.

---

## 3. Real Case Study: BERTAdam and the Missing Division

The case of the opening, seen as a test. Zhang et al. compare the same fine-tuning of BERT with and without the bias correction, on four small datasets (RTE, MRPC, STS-B and CoLA) with 50 random seeds each, and report that the biased version "consistently leads to worse averaged training loss" and gives many degenerate runs (on RTE, 48% below 55% accuracy), while on MNLI, with a large training set, there is no significant difference (dev accuracy 85.9 with and 86.0 without, each plus or minus 0.3). Mosbach et al. reach the same detail from the other side and add that the correction "allows to train using larger learning rates".

What the harness of this module adds is the test that would have found it on the first day: Adam's first step must equal the learning rate in every weight that has a gradient. The test does not depend on the dataset, on the seed or on how many epochs you run. Our own measurement agrees with the shape of the case but not with its size: on the 569-tumour logistic regression omitting the correction does not hurt (final loss 0.0331 against 0.0378 for ten seeds each, accuracy 0.9699 against 0.9706); a convex problem with 840 steps is not a pretrained transformer fine-tuned on a small dataset, and the case should be read as a warning about the checks, not as proof of a specific effect size on your problem.

![Held-out accuracy of all 64 mistake combinations against the number of checks failed](images/accuracy-vs-checks.svg)

---

## 4. Workflows

### Workflow 1: The Harness, All 64 Combinations

This is the capstone itself, with NumPy, SciPy and scikit-learn, executed locally; the page shows the captured output (the libraries do not run in the page). It trains the reference and every subset of the six mistakes, applies the seven checks, and writes the runs to a JSON file that the figure generator `scripts/figures/ml/m02_09_capstone.py` and the lab read. The thresholds are set from the reference run: a loss limit of 1.5 times its final loss and an accuracy limit of 2 points below its accuracy.

```python
"""The capstone harness: one reference mini-batch Adam for logistic regression on the breast cancer data, six mistakes that can be put back, and a checker with seven checks."""
import json
import sys

import numpy as np
from scipy.special import expit
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import train_test_split

SWITCHES = ["scale", "lr", "sign", "sum", "bias", "sorted"]
CHECKS = [
    "the gradient matches finite differences",
    "the first step goes downhill",
    "Adam's first step is lr in every weight",
    "the training loss never blows up",
    "the final training loss is close to the reference",
    "held-out accuracy is within 2 points of the reference",
    "every batch holds both classes",
]
LR, BATCH, EPOCHS, EPS = 0.05, 32, 60, 1e-8

X0, t = load_breast_cancer(return_X_y=True)
y_all = (t == 0).astype(float)  # 1 = malignant
Xtr0, Xte0, ytr0, yte0 = train_test_split(X0, y_all, test_size=0.25, stratify=y_all, random_state=0)
MU, SD = Xtr0.mean(0), Xtr0.std(0)


def loss_fn(w, b, X, y):
    z = X @ w + b
    return float(np.mean(np.logaddexp(0, z) - y * z))


def make_grad(sign, summed):
    def grad(w, b, X, y):
        r = expit(X @ w + b) - y
        gw, gb = X.T @ r, r.sum()
        if not summed:
            gw, gb = gw / len(y), gb / len(y)
        s = -1.0 if sign else 1.0
        return s * gw, s * gb
    return grad


def grad_check(grad, X, y, rng):
    w, b = rng.normal(0, 0.3, X.shape[1]), 0.1
    ga, gb = grad(w, b, X, y)
    worst = 0.0
    for j in list(range(X.shape[1])) + [-1]:
        h = 1e-5
        if j == -1:
            num = (loss_fn(w, b + h, X, y) - loss_fn(w, b - h, X, y)) / (2 * h)
            ana = gb
        else:
            e = np.zeros_like(w); e[j] = h
            num = (loss_fn(w + e, b, X, y) - loss_fn(w - e, b, X, y)) / (2 * h)
            ana = ga[j]
        worst = max(worst, abs(ana - num) / max(abs(ana), abs(num), 1e-12))
    return worst


def train(on, seed=0):
    on = set(on)
    if "scale" in on:
        Xtr, Xte = Xtr0.copy(), Xte0.copy()
    else:
        Xtr, Xte = (Xtr0 - MU) / SD, (Xte0 - MU) / SD
    ytr = ytr0.copy()
    if "sorted" in on:
        order = np.argsort(ytr, kind="stable"); Xtr, ytr = Xtr[order], ytr[order]
    lr = LR * 20 if "lr" in on else LR
    grad = make_grad("sign" in on, "sum" in on)
    rng = np.random.default_rng(seed)
    gcheck = grad_check(grad, Xtr[:20], ytr[:20], np.random.default_rng(1))
    d = Xtr.shape[1]
    w, b = np.zeros(d), 0.0
    m, v = np.zeros(d + 1), np.zeros(d + 1)
    n = len(ytr)
    curve = [loss_fn(w, b, Xtr, ytr)]
    step, first_move, first_down, mixed_ok = 0, None, None, True
    with np.errstate(all="ignore"):
        for ep in range(EPOCHS):
            idx = np.arange(n) if "sorted" in on else rng.permutation(n)
            for s in range(0, n, BATCH):
                bi = idx[s:s + BATCH]
                pos = ytr[bi].mean()
                if ep == 0 and not (0.1 <= pos <= 0.9):
                    mixed_ok = False
                gw, gb = grad(w, b, Xtr[bi], ytr[bi])
                g = np.r_[gw, gb]
                step += 1
                m = 0.9 * m + 0.1 * g
                v = 0.999 * v + 0.001 * g * g
                mh = m if "bias" in on else m / (1 - 0.9 ** step)
                vh = v if "bias" in on else v / (1 - 0.999 ** step)
                delta = lr * mh / (np.sqrt(vh) + EPS)
                if step == 1:
                    before = loss_fn(w, b, Xtr[bi], ytr[bi])
                    w2, b2 = w - delta[:d], b - delta[d]
                    first_down = loss_fn(w2, b2, Xtr[bi], ytr[bi]) < before
                    nz = np.abs(g) > 0
                    first_move = float(np.max(np.abs(np.abs(delta[nz]) / lr - 1)))
                w, b = w - delta[:d], b - delta[d]
            curve.append(loss_fn(w, b, Xtr, ytr))
    acc = float(np.mean(((Xte @ w + b) > 0) == (yte0 == 1))) if np.all(np.isfinite(w)) else 0.5
    return {"gcheck": gcheck, "first_down": bool(first_down), "first_move": first_move, "mixed": mixed_ok,
            "curve": [float(c) for c in curve], "acc": acc, "w": w, "b": b}


def main():
    names = ["reference"]
    out = {}
    ref = train([])
    runs = {}
    for mask in range(2 ** len(SWITCHES)):
        on = [s for i, s in enumerate(SWITCHES) if mask >> i & 1]
        runs[mask] = (on, train(on))
    ref_loss, ref_acc = ref["curve"][-1], ref["acc"]

    def checks(r):
        c = r["curve"]
        fin = all(np.isfinite(c))
        return [
            r["gcheck"] < 1e-6,
            r["first_down"],
            bool(r["first_move"] < 0.01),
            bool(fin and max(c) < 1.5),
            bool(fin and c[-1] <= 1.5 * ref_loss),
            r["acc"] >= ref_acc - 0.02,
            r["mixed"],
        ]
    print(f"reference: final train loss {ref_loss:.4f}, held-out accuracy {ref_acc:.4f} ({int(round(ref_acc*len(yte0)))} of {len(yte0)}), train rows {len(ytr0)}, steps {EPOCHS*int(np.ceil(len(ytr0)/BATCH))}")
    print(f"gradient check, relative error: {ref['gcheck']:.2e}; first step: largest | |step|/lr - 1 | = {ref['first_move']:.2e}")
    print()
    print("one mistake at a time (loss = mean log loss on the training rows after the last epoch)")
    print(f"{'mistake':<10} {'final loss':>11} {'max loss':>9} {'held-out acc':>13}  failed checks")
    meta = {}
    for i, s in enumerate(SWITCHES):
        on, r = runs[1 << i]
        ck = checks(r)
        cm = max(r["curve"])
        fl = r["curve"][-1]
        print(f"{s:<10} {fl:11.4g} {cm:9.4g} {r['acc']:13.4f}  " + (", ".join(str(k + 1) for k, ok in enumerate(ck) if not ok) or "none"))
        meta[s] = {"gcheck": r["gcheck"], "first_move": r["first_move"]}
    print()
    print("details the checker reads: gradient-check error / first-step deviation / first step downhill / batches mixed")
    for i, s in enumerate(SWITCHES):
        r = runs[1 << i][1]
        print(f"{s:<10} {r['gcheck']:.2e} {r['first_move']:.2e} {r['first_down']} {r['mixed']}")
    fails_all = {}
    for mask, (on, r) in runs.items():
        fails_all[mask] = sum((0 if ok else 1) << k for k, ok in enumerate(checks(r)))
    print()
    print("subsets of mistakes that pass all seven checks:", [("+".join(runs[m][0]) or "none") for m, f in fails_all.items() if f == 0])
    print("number of the 64 combinations that fail at least one check:", sum(1 for f in fails_all.values() if f))
    print()
    print("ten shuffle seeds per row (final training loss: mean, lowest, highest; held-out accuracy: mean)")
    print(f"{'run':<10} {'mean':>9} {'lowest':>9} {'highest':>9} {'accuracy':>9}")
    for label, on in [("reference", [])] + [(s, [s]) for s in SWITCHES]:
        rs = [train(on, seed=k) for k in range(10)]
        fl = [r["curve"][-1] for r in rs]
        print(f"{label:<10} {np.mean(fl):9.4g} {min(fl):9.4g} {max(fl):9.4g} {np.mean([r['acc'] for r in rs]):9.4f}")
    # save for figures and lab
    export = {"switches": SWITCHES, "checks": CHECKS, "ref_loss": ref_loss, "ref_acc": ref_acc,
              "runs": {str(m): {"on": on, "fails": fails_all[m], "curve": r["curve"], "acc": r["acc"], "gcheck": r["gcheck"], "first_move": r["first_move"]} for m, (on, r) in runs.items()}}
    json.dump(export, open(sys.argv[1], "w"), default=float)


main()
```

Captured output (`python harness.py runs.json`):

```text
reference: final train loss 0.0377, held-out accuracy 0.9720 (139 of 143), train rows 426, steps 840
gradient check, relative error: 7.56e-11; first step: largest | |step|/lr - 1 | = 1.26e-06

one mistake at a time (loss = mean log loss on the training rows after the last epoch)
mistake     final loss  max loss  held-out acc  failed checks
scale            1.274     3.496        0.8601  2, 4, 5, 6
lr              0.1986    0.6931        0.9091  5, 6
sign               597       597        0.1189  1, 2, 4, 5, 6
sum            0.03794    0.6931        0.9720  1
bias           0.03276    0.6931        0.9720  3
sorted          0.0368    0.6931        0.9720  7

details the checker reads: gradient-check error / first-step deviation / first step downhill / batches mixed
scale      5.11e-08 1.05e-04 False True
lr         7.56e-11 1.26e-06 True True
sign       2.00e+00 1.26e-06 False True
sum        9.50e-01 3.95e-08 True True
bias       7.56e-11 2.16e+00 True True
sorted     1.43e-10 1.04e-06 True False

subsets of mistakes that pass all seven checks: ['none']
number of the 64 combinations that fail at least one check: 63

ten shuffle seeds per row (final training loss: mean, lowest, highest; held-out accuracy: mean)
run             mean    lowest   highest  accuracy
reference    0.03784   0.03715   0.03893    0.9706
scale          1.194    0.2276     3.812    0.8958
lr           0.08487   0.04171    0.1986    0.9469
sign           597.6     596.8     598.3    0.1189
sum          0.03767   0.03706   0.03834    0.9720
bias         0.03309   0.03206   0.03438    0.9699
sorted        0.0368    0.0368    0.0368    0.9720
```

What to read in this output.

- **The reference** ends at a training loss of 0.0377 and a held-out accuracy of 0.9720; its gradient check is 7.56e-11 and its first step is within 1.26e-06 of the learning rate in every coordinate.
- **Unscaled features** fail four checks (2, 4, 5, 6). Over ten shuffle seeds the final loss ranges from 0.2276 to 3.812 and the accuracy averages 0.8958. Standardising is the first thing to do, before touching the optimizer.
- **A step 20 times too big** fails the loss and accuracy checks (5 and 6): final loss 0.1986 for the first seed and 0.08487 on average, with a range of 0.04171 to 0.1986 over ten seeds.
- **A flipped sign** fails five checks and ends at a loss of about 597; it is the only mistake where the loss curve alone would have told you.
- **A summed loss** passes everything but the gradient check (check 1): its final loss over ten seeds is 0.03767 against 0.03784 for the reference. Adam hides it.
- **No bias correction** fails only check 3, and ends lower than the reference (0.03309 against 0.03784 over ten seeds). A better number, from a bug.
- **Rows sorted by label** fails only check 7 and lands on a loss of 0.0368 and the reference's accuracy: with this data and 60 epochs the optimizer survives batches of one class, which is not a reason to allow them. It is a single deterministic run, which is why its ten seeds are the same number.
- **Every combination but one fails at least one check**: 63 of 64. The one that passes everything is the reference.

---

## 5. Common Pitfalls

1. **Judging an optimizer by the loss curve alone.** Three of the six mistakes end within 0.001 of the reference's loss or below it (0.0379, 0.0328 and 0.0368 against 0.0377). A curve cannot see a gradient that is off by a constant, a first step of the wrong size, or batches of one class. Run the three small tests first.
2. **Testing the gradient at zero, or on one row.** At $w = 0$ many gradients cancel by symmetry; the check passes a wrong formula. Test at a random point, on a few rows, with a relative error.
3. **Averaging by hand and forgetting.** The 32-times-too-big gradient is harmless to Adam's loss and a step 32 times larger for SGD. Read your loss function's `reduction` (mean or sum) the first time you meet it.
4. **Fitting the scaler on all the data.** The harness standardises with training-row statistics only; with the held-out rows included the test set is no longer unseen (Track 01, Module 02).
5. **Setting thresholds after seeing the mistakes.** The harness fixes them from the reference run first. A threshold chosen to make a known bug fail proves nothing about the next one.
6. **One seed.** The unscaled run ranges from 0.2276 to 3.812 over ten seeds. When a difference is smaller than the seed-to-seed spread, run more seeds before you decide.

---

## 6. Self-Check & Exercises

All four answers were computed by the program below (standard library only), and the numbers in the answers are from its output. The data are the three tumours of the by-hand section.

```python
"""The computed answers to the exercises. Data: the three tumours of the by-hand section (rows 0, 19 and 68 of scikit-learn's breast cancer set, mean
radius standardised and rounded to one decimal, 1 = malignant). Standard library only."""
import math

X = [1.1, -0.2, -1.4]
Y = [1, 0, 0]
N = len(X)


def loss(w, b):
    return sum(math.log(1 + math.exp(w * x + b)) - y * (w * x + b) for x, y in zip(X, Y)) / N


def grad(w, b):
    r = [1 / (1 + math.exp(-(w * x + b))) - y for x, y in zip(X, Y)]
    return sum(ri * x for ri, x in zip(r, X)) / N, sum(r) / N


print("== exercise 1: gradient and gradient check at w = 0.5, b = -0.2 ==")
gw, gb = grad(0.5, -0.2)
h = 1e-3
nw = (loss(0.5 + h, -0.2) - loss(0.5 - h, -0.2)) / (2 * h)
nb = (loss(0.5, -0.2 + h) - loss(0.5, -0.2 - h)) / (2 * h)
print(f"loss {loss(0.5, -0.2):.4f}; analytic ({gw:.5f}, {gb:.5f}); numeric ({nw:.5f}, {nb:.5f})")
print(f"relative errors {abs(gw - nw) / abs(nw):.1e}, {abs(gb - nb) / abs(nb):.1e}")

print()
print("== exercise 2: scale the gradient by 32, as a summed loss does for a batch of 32 ==")
g, c = 0.45, 32.0
lr, eps = 0.05, 1e-8
adam_step = lambda g: lr * g / (math.sqrt(g * g) + eps)  # the first corrected Adam step is lr * g / (|g| + eps)
print(f"SGD step: {lr * g:.5f} with the mean, {lr * g * c:.5f} with the sum")
print(f"Adam first step: {adam_step(g):.8f} with the mean, {adam_step(g * c):.8f} with the sum")
tiny = 1e-9
print(f"Adam first step on a gradient of {tiny:g}: {adam_step(tiny):.4f} (epsilon matters once the gradient is near {eps:g})")

print()
print("== exercise 3: how far off is the first step without bias correction? ==")
for b1, b2 in ((0.9, 0.999), (0.9, 0.99), (0.9, 0.9999), (0.0, 0.999)):
    print(f"beta1 {b1}, beta2 {b2}: first step is {(1 - b1) / math.sqrt(1 - b2):.3f} times lr")

print()
print("== exercise 4: how many steps until the bias factors are within 1% of 1? ==")
for name, beta in (("beta1 = 0.9", 0.9), ("beta2 = 0.999", 0.999)):
    t = 1
    while 1 - beta ** t < 0.99:
        t += 1
    print(f"{name}: 1 - beta^t reaches 0.99 at t = {t}")
```

Observed output:

```text
== exercise 1: gradient and gradient check at w = 0.5, b = -0.2 ==
loss 0.4763; analytic (-0.31483, 0.10041); numeric (-0.31483, 0.10041)
relative errors 5.2e-08, 4.5e-08

== exercise 2: scale the gradient by 32, as a summed loss does for a batch of 32 ==
SGD step: 0.02250 with the mean, 0.72000 with the sum
Adam first step: 0.05000000 with the mean, 0.05000000 with the sum
Adam first step on a gradient of 1e-09: 0.0045 (epsilon matters once the gradient is near 1e-08)

== exercise 3: how far off is the first step without bias correction? ==
beta1 0.9, beta2 0.999: first step is 3.162 times lr
beta1 0.9, beta2 0.99: first step is 1.000 times lr
beta1 0.9, beta2 0.9999: first step is 10.000 times lr
beta1 0.0, beta2 0.999: first step is 31.623 times lr

== exercise 4: how many steps until the bias factors are within 1% of 1? ==
beta1 = 0.9: 1 - beta^t reaches 0.99 at t = 44
beta2 = 0.999: 1 - beta^t reaches 0.99 at t = 4603
```

### Exercise 1: Gradient and Gradient Check at a New Point

At $w = 0.5$, $b = -0.2$ on the three tumours, compute the gradient by hand (or in code) and check it by central differences with $h = 0.001$.

<details><summary>Answer</summary>

The loss is 0.4763 and the gradient is $(-0.31483, 0.10041)$. The central differences give the same to five decimals, with relative errors of 5.2e-08 and 4.5e-08: below the $10^{-6}$ limit of the harness.

</details>

### Exercise 2: Why Does Adam Not Care That the Loss Is Summed?

A batch of 32 with a summed loss has a gradient 32 times the mean. Take a gradient of 0.45: what are the SGD step and the first Adam step with a learning rate of 0.05, for the mean and the sum? When does the equality stop?

<details><summary>Answer</summary>

SGD: 0.02250 with the mean and 0.72000 with the sum, 32 times larger. Adam's first step: 0.05000000 in both cases, because $m$ and $\sqrt v$ scale together. It stops when $\epsilon$ matters: on a gradient of $10^{-9}$ Adam's first step is 0.0045, not 0.05, since $\sqrt{\hat v} = 10^{-9}$ is smaller than $\epsilon = 10^{-8}$.

</details>

### Exercise 3: How Far Off Is the First Step Without Correction?

Compute $(1 - \beta_1)/\sqrt{1 - \beta_2}$ for $(0.9, 0.999)$, $(0.9, 0.99)$, $(0.9, 0.9999)$ and $(0, 0.999)$.

<details><summary>Answer</summary>

3.162, 1.000, 10.000 and 31.623 times the learning rate. With $\beta_2 = 0.99$ the two errors happen to cancel at the first step, which is a reminder that the test for the first step is not a test of the whole bias correction: the later steps are still off. The harness uses the common default $\beta_2 = 0.999$.

</details>

### Exercise 4: How Long Does the Bias Last?

How many steps does it take for $1 - \beta^t$ to reach 0.99, for $\beta = 0.9$ and for $\beta = 0.999$? What does that say about a run of 840 steps and a run of 100,000?

<details><summary>Answer</summary>

44 steps for $\beta_1 = 0.9$ and 4,603 for $\beta_2 = 0.999$. In 840 steps the second average is never within 1% of unbiased: 0.999^840 is about 0.43, so $1 - \beta_2^t$ is about 0.57 at the end. In 100,000 steps the biased phase is under 5% of the run. That is consistent with the BERT finding that the effect is large on small datasets and absent on MNLI.

</details>

### Exercise 5: Add a Check

Write one more check for the harness that would catch "the loss is summed" without the gradient check, for SGD. What is its threshold?

<details><summary>Answer</summary>

Compare the first SGD step with $\eta$ times the gradient of the mean loss; the summed loss gives a step equal to the batch size times larger (32 times with batches of 32, 4 times in the 16-row program, where summed at 0.05 reached the same loss, 0.051001, as the mean at 0.2). Any threshold between 1.1 and the batch size would do. The gradient check is still better: it needs no optimizer.

</details>

---

## 7. Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Training loss and held-out accuracy are as good as last week's. Do you still need the checks?</strong></summary>

Yes. In the lab, the combination of a summed loss, no bias correction and sorted rows ends at 0.0319 and 0.9720, equal to or better than the reference, and fails three checks. The checks protect the next change, not only this run.

</details>

<details><summary><strong>Checkpoint 2: Your gradient check gives a relative error of 0.95. What is the most likely cause?</strong></summary>

A missing division by the batch size or the number of rows: with 32 rows the analytic gradient is 32 times the numeric one, and the relative error is $1 - 1/32 \approx 0.97$ (0.95 in the harness, which checked 20 rows and so mixes in other terms). An error of exactly 2.00 is a flipped sign.

</details>

<details><summary><strong>Checkpoint 3: Your unscaled features give a loss that jumps between 0.2 and 3.5. Is the learning rate too high?</strong></summary>

Probably the scale and not the rate: in the lab the unscaled run alone does that at a learning rate of 0.05, and standardising fixes it. Check the feature ranges first; then the learning rate.

</details>

### Checkpoint Quiz

1. Write the central-difference gradient check and say how large a relative error means a bug.
2. What does Adam's first step equal with and without bias correction?
3. Why does a summed loss not show up in Adam's loss curve, and where does it show up?
4. Why are the checker's thresholds fixed from the reference run before the mistakes are put back?
5. In the module's measurement, how many of the 63 broken combinations would a test of held-out accuracy alone (within 2 points of the reference) have let through?
6. Why was sorting the rows by label caught by a check on the batches and not by the loss?

<details><summary>Answers</summary>

1. $\bigl(L(\theta + he_j) - L(\theta - he_j)\bigr)/2h$, compared with the analytic derivative as a relative error. The correct gradient gave 7.56e-11 and the wrong ones 0.95 and 2.00, so the harness's limit of $10^{-6}$ separates them by many orders of magnitude on each side.
2. With it, $\text{lr}\cdot\text{sign}(g)$ in each coordinate (0.1000 in the by-hand program). Without it, $(1 - \beta_1)/\sqrt{1 - \beta_2}$ times that: 3.162 times (0.3162).
3. Adam's step is invariant to the scale of the gradient except through $\epsilon$ (0.05000000 for both in Exercise 2). It shows in the gradient check, in SGD, and in anything added to the loss.
4. A threshold chosen after seeing the mistakes is tuned to them. Fixing it from the reference run (1.5 times its loss, 2 points below its accuracy) tests what the checks catch that you did not plan for.
5. 13 of 63: the other 50 fall below the accuracy limit, but 13 would have passed an accuracy-only test.
6. With this data and 60 epochs the optimizer lands on 0.0368 and the same accuracy, so the loss cannot see it; the first-epoch batches hold one class each, which check 7 sees directly.

</details>

---

## 8. Interview practice

> [!interview]
> You have reimplemented Adam for an internal training library. How do you convince a reviewer it is correct?

<details><summary>What a strong answer covers</summary>

- A gradient check against finite differences at a random point, on a few rows, with a relative error (7.56e-11 for the correct gradient in this module).
- A first-step test: with bias correction the step is the learning rate times the sign of the gradient in each weight that has one; without it 3.162 times that.
- A comparison against the reference implementation of a framework on a small problem, and a loss-and-accuracy comparison across several seeds, because a curve can look fine with a bug in it (a model with three bugs ended at 0.0319 against 0.0377).
- Say what you would still not know: epsilon placement and weight-decay conventions differ between implementations, so say which one you copied.

</details>

> [!interview]
> A fine-tuning job gives wildly different accuracy across random seeds on a small dataset. What do you check in the optimizer?

<details><summary>What a strong answer covers</summary>

- Whether the optimizer applies Adam's bias correction (Zhang et al. report 48% of RTE runs below 55% accuracy for BERTAdam over 50 seeds), and whether there is a warm-up.
- That the learning rate is not too large (a 20-times-too-large step ended at 0.1986 against 0.0377 here), and that the data order is shuffled.
- Then run more seeds before concluding: the spread of one setting (0.2276 to 3.812 for unscaled features here) can be as large as the difference between settings.

</details>

> [!interview]
> Why would a loss that is summed over the batch not change Adam's training curve, and why should you still fix it?

<details><summary>What a strong answer covers</summary>

- Adam's step is invariant to a constant scale of the gradient (up to epsilon): 0.05000000 for the mean and the sum in the exercise.
- But the gradient is then wrong by a constant (gradient check 0.95), which changes anything added to the loss, makes SGD's step 32 times larger and makes the logged loss and gradient norms incomparable between batch sizes.
- You would catch it with a gradient check, not with a curve.

</details>

> [!interview]
> Walk through what you would test before trusting a custom training loop with mini-batches.

<details><summary>What a strong answer covers</summary>

- The gradient, the first step, the first batches (both classes present, shuffled each epoch), a held-out metric from a split fitted without the test rows, and the loss never exceeding a few times its starting value.
- Thresholds set from a known-good run, then measured against deliberately broken runs, as in this module's 64 combinations.

</details>

## Further Reading and Sources

- [Zhang, Wu, Katiyar, Weinberger and Artzi, "Revisiting Few-sample BERT Fine-tuning" (arXiv 2006.05987)](https://arxiv.org/abs/2006.05987) — the BERTAdam bias-correction finding, with the 50-seed experiments quoted in the opening and Section 3.
- [Mosbach, Andriushchenko and Klakow, "On the Stability of Fine-tuning BERT" (ICLR 2021, arXiv 2006.04884)](https://arxiv.org/abs/2006.04884) — the same detail from the optimisation side, with warm-up and larger learning rates.
- [Kingma and Ba, "Adam: A Method for Stochastic Optimization"](https://arxiv.org/abs/1412.6980) — the algorithm and its bias correction (Section 2).
- [Stanford CS231n: Neural Networks Part 3, "Gradient checks"](https://cs231n.github.io/neural-networks-3/#gradient-checks) — the practice of checking an analytic gradient numerically, with relative error and thresholds.
- [PyTorch: `torch.optim.Adam`](https://docs.pytorch.org/docs/stable/generated/torch.optim.Adam.html) — a framework's reference implementation to test yours against, with its epsilon placement.
- [scikit-learn: breast cancer dataset](https://scikit-learn.org/stable/datasets/toy_dataset.html#breast-cancer-dataset) and the [UCI page for Breast Cancer Wisconsin (Diagnostic)](https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic) — the data of the Build It Up and Workflow 1.

## Cheat Sheet

> [!cheatsheet] Testing a from-scratch optimizer
> ### The moves
> - Gradient check: `(L(w+h*e) - L(w-h*e)) / (2*h)`, $h = 10^{-5}$, at a random point on a few rows.
> - Compare with a relative error: `abs(a-n) / max(abs(a), abs(n))`.
> - First-step test: Adam moves every weight that has a gradient by `lr`.
> - Batch test: the first epoch's batches hold both classes.
> - Run all combinations of the switches and read the table, not one curve.
>
> ### Decide
> - A right gradient gave 7.56e-11, wrong ones 0.95 and 2.00; the harness limit is $10^{-6}$. An error of exactly 2 is a flipped sign.
> - Fix thresholds from a known-good run before putting any mistake back.
> - Standardise with training rows only; then pick the step.
> - A difference smaller than the spread over seeds is not a difference: run more seeds.
>
> ### Numbers worth remembering
> - Reference: training loss 0.0377, held-out accuracy 0.9720 (139 of 143), 840 steps.
> - Correct gradient check 7.56e-11; flipped sign 2.00; loss summed over 32 rows 0.95.
> - Adam's first step without bias correction: $(1 - \beta_1)/\sqrt{1 - \beta_2}$ = 3.162 times lr.
> - Bias factors reach 0.99 after 44 steps ($\beta = 0.9$) and 4,603 steps ($\beta = 0.999$).
> - 63 of 64 combinations fail a check; 13 of those 63 stay within 2 points of the reference accuracy.
>
> ### Traps
> - Summed loss under Adam: same curve (0.0324 in both), wrong gradient.
> - No bias correction: a first step 3.162 times too long, and a lower final loss (0.0331 against 0.0378).
> - Unscaled features: loss between 0.2276 and 3.812 over ten seeds.
> - Flipped sign: loss 597 and accuracy 0.1189, worse than guessing.
> - Sorted rows: loss 0.0368, accuracy 0.9720, and every first-epoch batch one class.
>
> ### Before you ship
> - [ ] Gradient check passes at a random point (below $10^{-6}$).
> - [ ] First step equals the learning rate per weight (Adam).
> - [ ] The training loss stays below its limit and the batches are shuffled.
> - [ ] Held-out accuracy and loss are compared over several seeds.

## Next

Continue to **[Track 03, Module 00: Ordinary Least Squares and the Normal Equation](../../03-linear-models-and-svm/00-ordinary-least-squares-and-normal-equation/README.md)**, where the first model of the course is fitted in one step and then by the gradient descent you have just tested.
