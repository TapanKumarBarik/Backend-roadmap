# Module 04: Neural Network Loss Functions: MSE, BCE, and Cross-Entropy

> **Prerequisites:** [Track 00, Module 03: The Forward Pass as Batched Matrix Multiplications](../03-forward-pass-as-matrix-multiplication/README.md)  
> **Estimated Time:** 70 to 90 minutes with the lab and the programs  
> **Target Audience:** Deep learning engineers who train networks, and backend engineers who run training jobs and need to read a loss that has gone to `inf` or `nan`

> [!TIP]
> **The Golden Rule of Loss Functions:** Score the **logit**, not the probability. Pair each output layer with its matching loss (a linear output with MSE, a sigmoid with binary cross-entropy, a softmax with categorical cross-entropy) and the slope of the loss with respect to the logit is just **prediction minus target**: a confident mistake gets the biggest push, not the smallest. Then compute that loss from the raw logits in one fused function (log-sum-exp), never as a softmax followed by a log.

---

## Why This Matters

A training loop never uses the loss itself; it uses the loss's **slope**. A loss is therefore judged by what it does to the slope, and one bad pairing makes a network learn slowly exactly where it is most wrong.

Michael Nielsen's book *Neural Networks and Deep Learning* (chapter 3) shows this on the smallest network there is: one sigmoid neuron, input 1, target output 0, the squared error as the cost, learning rate 0.15. Started with weight 0.6 and bias 0.9 it learns rapidly. Started with both at 2.0, so that its output is 0.98, "very badly wrong", it does something stranger: "for the first 150 or so learning epochs, the weights and biases don't change much at all." Section 1.2 reruns this neuron: the output takes 232 updates to fall below 0.5 with the squared error, and 17 with the cross-entropy from the same start. (The book's own site no longer serves the chapter, so the link in the sources is the Internet Archive copy.)

The second half of the story is arithmetic. PyTorch's documentation says `BCEWithLogitsLoss` "is more numerically stable than using a plain Sigmoid followed by a BCELoss", because it uses the log-sum-exp trick, and that `BCELoss` clamps its log outputs to be at least -100. Section 3 measures what that protects you from: a logit of -200, whose loss should be 200, is reported as exactly 100.

After this module you will be able to:

- Derive the slope $p - y$ for a sigmoid with binary cross-entropy and a softmax with cross-entropy, and show where sigmoid with MSE loses it.
- Say which output layer goes with which loss, and what assumption about the noise makes each pairing right.
- Write cross-entropy from logits with log-sum-exp and label smoothing, and check its gradient.
- Read an `inf` or `nan` loss and name the line that made it.

---

## 1. Build It Up: From One Wrong Logit to a Stable Loss

### 1.1 By Hand: One Neuron, One Mistake

A neuron produces a **logit** $z$ (a raw score, any real number); a sigmoid turns it into a probability $p = \sigma(z) = 1/(1 + e^{-z})$. The right answer is $y = 1$. We score the mistake with the squared error $L = \tfrac12 (p - y)^2$ and with the cross-entropy $L = -\ln p$.

Take $z = -2$, so $p = 1/(1 + e^{2}) = 0.1192$. The chain rule gives the slope in $z$ in two factors: the slope of the loss in $p$, then the sigmoid's own slope $\sigma'(z) = p(1 - p) = 0.1192 \times 0.8808 = 0.1050$.

| | loss | $\partial L / \partial p$ | times $p(1-p)$ | slope $\partial L / \partial z$ |
| :--- | :---: | :---: | :---: | :---: |
| squared error | $\tfrac12 (0.8808)^2 = 0.3879$ | $p - 1 = -0.8808$ | $\times\, 0.1050$ | $-0.0925$ |
| cross-entropy | $-\ln 0.1192 = 2.127$ | $-1/p = -8.389$ | $\times\, 0.1050$ | $-0.8808$ |

The cross-entropy's slope is exactly $p - 1$: its $1/p$ cancels the $p$ in the sigmoid's slope. The squared error keeps the sigmoid's slope as an extra factor, and that factor is small whenever the sigmoid is saturated.

### 1.2 The Slow Way: Slide the Logit, Then Train and Count

Do the same for more logits, and then train Nielsen's neuron. The program uses only the standard library, so it runs in the page.

```python
"""One logit, two losses: how hard does each one push when the answer is wrong?

Standard library only, so it runs in the page.
"""
import math


def sigmoid(z):
    return 1.0 / (1.0 + math.exp(-z))


def grad_mse(z, y):
    """d/dz of 0.5 * (sigmoid(z) - y)^2: the error times the sigmoid's own slope."""
    p = sigmoid(z)
    return (p - y) * p * (1.0 - p)


def grad_bce(z, y):
    """d/dz of the binary cross-entropy -[y ln p + (1 - y) ln(1 - p)]: just p - y."""
    return sigmoid(z) - y


# 1. The target is 1. Slide the logit z from "confidently wrong" to "confidently right".
print("  z      p    MSE gradient  BCE gradient  BCE / MSE")
for z in (-6, -4, -2, 0, 2, 4):
    p = sigmoid(z)
    mse, bce = grad_mse(z, 1.0), grad_bce(z, 1.0)
    print(f"{z:3d} {p:7.4f} {mse:13.5f} {bce:13.5f} {abs(bce / mse):9.1f}")


# 2. A neuron with one input x = 1 and the target 0 (the toy example of Nielsen's book, chapter 3).
#    It starts with weight 2 and bias 2, so its output is 0.98: badly wrong.
def epochs_until_half(grad, eta=0.15):
    w = b = 2.0
    for epoch in range(100000):
        a = sigmoid(w + b)
        if a < 0.5:
            return epoch, a
        g = grad(w + b, 0.0)  # d loss / d z, and z = w * 1 + b
        w -= eta * g
        b -= eta * g
    return None


print()
print(f"start: output {sigmoid(4.0):.2f}, target 0.0, learning rate 0.15")
for name, grad in (("sigmoid + MSE", grad_mse), ("sigmoid + BCE", grad_bce)):
    epoch, a = epochs_until_half(grad)
    print(f"{name:14s} output first below 0.5 after {epoch} updates (output {a:.3f})")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
  z      p    MSE gradient  BCE gradient  BCE / MSE
 -6  0.0025      -0.00246      -0.99753     405.4
 -4  0.0180      -0.01735      -0.98201      56.6
 -2  0.1192      -0.09248      -0.88080       9.5
  0  0.5000      -0.12500      -0.50000       4.0
  2  0.8808      -0.01252      -0.11920       9.5
  4  0.9820      -0.00032      -0.01799      56.6

start: output 0.98, target 0.0, learning rate 0.15
sigmoid + MSE  output first below 0.5 after 232 updates (output 0.492)
sigmoid + BCE  output first below 0.5 after 17 updates (output 0.472)
```

What to notice:

- **At $z = -6$ the neuron is sure and wrong, and the squared error barely pushes:** $-0.00246$ against $-0.99753$, a ratio of 405. At $z = 2$, right but not sure, the ratio is 9.5.
- **The squared error is weakest where it should be strongest.** Its slope is largest in size at $z = -\ln 2 = -0.69$ (where $p = 1/3$ and the slope is $-4/27 = -0.148$) and falls away on both sides.
- **The cost is paid in updates:** from the book's start the squared error needs 232 updates to push the output below 0.5, the cross-entropy 17.

![Two stacked charts against the logit z for a target of 1. Top: cross-entropy loss rises to 6.0 at z = -6, while the squared-error loss never exceeds 0.5. Bottom: the cross-entropy slope stays near -1 for every wrong logit, while the squared-error slope is -0.0025 at z = -6 and peaks in size near z = -0.7.](images/stalled-gradient.svg)

*A confident mistake. The cross-entropy grows with the mistake and its slope stays near -1; the squared error is bounded by 0.5 and its slope vanishes at both ends.*

<!-- play: loss-gradient-lab -->

### 1.3 One Change: Pair the Sigmoid with Its Loss

Differentiate the binary cross-entropy $L = -[\,y \ln p + (1 - y)\ln(1 - p)\,]$ through the sigmoid:

$$\frac{\partial L}{\partial z} = \left( -\frac{y}{p} + \frac{1 - y}{1 - p} \right) p(1 - p) = -y(1 - p) + (1 - y)p = p - y$$

The sigmoid's slope cancels. The result is **linear in the error**: 0 when the neuron is right, $\pm 1$ when it is confidently wrong. For the squared error the same chain gives $(p - y)\,p(1 - p)$, which goes to zero as $p \to 0$ or $p \to 1$, wrong or right. A neuron saturated on the wrong side has no slope left to leave by. Nielsen calls this the **learning slowdown**.

### 1.4 Another Change: More Than Two Classes

With $K$ classes the network outputs $K$ logits and the **softmax** gives $p_k = e^{z_k} / \sum_j e^{z_j}$. For a one-hot target $\mathbf y$ the cross-entropy is $L = -\sum_k y_k \ln p_k$. The softmax's slope is $\partial p_i / \partial z_k = p_i(\delta_{ik} - p_k)$ ($\delta_{ik}$ is 1 when $i = k$, else 0), and $\partial L / \partial p_i = -y_i / p_i$, so

$$\frac{\partial L}{\partial z_k} = -\sum_i \frac{y_i}{p_i}\, p_i (\delta_{ik} - p_k) = -y_k + p_k \sum_i y_i = p_k - y_k$$

Again **probability minus target**, and the $K$ slopes add up to zero. With two classes the softmax over $(z_1, z_0)$ is the sigmoid of $z_1 - z_0$, so section 1.3 is the $K = 2$ case.

### 1.5 One More Change: Never Form the Probabilities

The formulas are exact; the arithmetic is not. In `float32`, $e^z$ overflows to `inf` at $z$ = 88.8 and underflows to exactly 0 below about $z$ = -104 (Workflow 2 prints both). A probability that is 0 gives $\ln 0 = -\infty$, and $0 \times (-\infty)$ is `nan`.

The cure: $\ln p_k = z_k - \ln \sum_j e^{z_j}$, with the log-sum-exp computed after subtracting the largest logit $c$ so that no exponent is positive:

$$\ln \sum_j e^{z_j} = c + \ln \sum_j e^{z_j - c}, \qquad c = \max_j z_j$$

The loss is $\text{LSE}(z) - z_k$ and the probabilities are never needed. In the binary case the same idea gives $L = \max(z, 0) - yz + \ln(1 + e^{-|z|})$. The program below does both, checks the slope $p - y$ against a finite difference, and shows what Python does with the textbook version (it raises an error where hardware would give `inf` or `nan`).

```python
"""Cross-entropy from logits, the textbook way and the stable way.

Standard library only, so it runs in the page.
"""
import math


def naive_cross_entropy(logits, k):
    """Softmax first, then the log: the two lines of the textbook."""
    exps = [math.exp(z) for z in logits]
    return -math.log(exps[k] / sum(exps))


def log_sum_exp(logits):
    """ln(sum(exp(z))) without ever exponentiating a positive number."""
    c = max(logits)
    return c + math.log(sum(math.exp(z - c) for z in logits))


def cross_entropy(logits, k):
    """-ln p_k = log_sum_exp(z) - z_k: the probabilities are never formed."""
    return log_sum_exp(logits) - logits[k]


def softmax(logits):
    c = max(logits)
    exps = [math.exp(z - c) for z in logits]
    total = sum(exps)
    return [e / total for e in exps]


def cross_entropy_grad(logits, k, smoothing=0.0):
    """d loss / d logits = p - y, where y is the (smoothed) target."""
    n = len(logits)
    target = [smoothing / n + (1 - smoothing if j == k else 0.0) for j in range(n)]
    return [p - t for p, t in zip(softmax(logits), target)]


def bce_with_logits(z, y):
    """max(z, 0) - y z + ln(1 + exp(-|z|)): the exponent is never positive."""
    return max(z, 0.0) - y * z + math.log1p(math.exp(-abs(z)))


# 1. Where the textbook version breaks. Python raises where float32 hardware would return inf or nan.
for logits, k in (([1000.0, 1002.0, 995.0], 1), ([-1000.0, 0.0], 0)):
    try:
        naive_cross_entropy(logits, k)
    except (OverflowError, ValueError) as error:
        print(f"naive  {logits}: {type(error).__name__}")
    print(f"stable {logits}: loss {cross_entropy(logits, k):.6f}")

# 2. The gradient is p - y: check it against a finite difference, one logit at a time.
logits, k, h = [2.0, 1.0, 0.1], 0, 1e-6
analytic = cross_entropy_grad(logits, k)
for j in range(3):
    up = logits[:j] + [logits[j] + h] + logits[j + 1:]
    down = logits[:j] + [logits[j] - h] + logits[j + 1:]
    numeric = (cross_entropy(up, k) - cross_entropy(down, k)) / (2 * h)
    print(f"logit {j}: p - y = {analytic[j]:+.6f}, finite difference = {numeric:+.6f}")
print(f"loss {cross_entropy(logits, k):.6f}; the three gradients add up to zero: {abs(sum(analytic)) < 1e-12}")

# 3. Binary: the stable formula against the textbook one, on a logit where the textbook one still works.
z = 2.0
p = 1 / (1 + math.exp(-z))
print(f"bce(z=2, y=1) = {bce_with_logits(2.0, 1.0):.6f}, textbook {-math.log(p):.6f}; bce(z=-200, y=1) = {bce_with_logits(-200.0, 1.0):.1f}")

# 4. Label smoothing: the logit gap where the gradient is exactly zero, for K = 10 and alpha = 0.2.
K, alpha = 10, 0.2
gap = math.log((K * (1 - alpha) + alpha) / alpha)
logits = [gap] + [0.0] * (K - 1)
print(f"K = {K}, alpha = {alpha}: gap = {gap:.5f}; the gradient there is zero: {max(abs(g) for g in cross_entropy_grad(logits, 0, alpha)) < 1e-12}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
naive  [1000.0, 1002.0, 995.0]: OverflowError
stable [1000.0, 1002.0, 995.0]: loss 0.127731
naive  [-1000.0, 0.0]: ValueError
stable [-1000.0, 0.0]: loss 1000.000000
logit 0: p - y = -0.340999, finite difference = -0.340999
logit 1: p - y = +0.242433, finite difference = +0.242433
logit 2: p - y = +0.098566, finite difference = +0.098566
loss 0.417030; the three gradients add up to zero: True
bce(z=2, y=1) = 0.126928, textbook 0.126928; bce(z=-200, y=1) = 200.0
K = 10, alpha = 0.2: gap = 3.71357; the gradient there is zero: True
```

What to notice:

- **The textbook version fails at both ends:** `OverflowError` at a logit of 1002 and `ValueError` ($\ln 0$) at -1000. The stable version returns 0.127731 and 1000.0.
- **The slope is $p - y$:** $[-0.340999, +0.242433, +0.098566]$ for logits $[2.0, 1.0, 0.1]$, matching a finite difference to six places, and the entries add up to zero.
- **Label smoothing has a finish line:** with $K = 10$ and $\alpha = 0.2$ the gradient is zero at a logit gap of 3.71357 (section 2.2).

### 1.6 The Finished Code

The batch version in NumPy: three loss classes whose `forward` returns the mean over the batch and whose `backward` returns the slope with respect to the input, each checked against PyTorch 2.16 in `float64`. NumPy does not run in the page yet, so the output was captured from a local run.

```python
import numpy as np
import torch
import torch.nn.functional as F


class MSELoss:
    """Mean over the batch of 0.5 * squared error. Gradient: (prediction - target) / batch."""

    def forward(self, pred, target):
        self.pred, self.target = pred, target
        return 0.5 * np.sum((pred - target) ** 2) / pred.shape[0]

    def backward(self):
        return (self.pred - self.target) / self.pred.shape[0]


class BCEWithLogits:
    """max(z, 0) - y z + ln(1 + exp(-|z|)), averaged over the batch. Gradient: (sigmoid(z) - y) / batch."""

    def forward(self, z, y):
        self.z, self.y = z, y
        return np.mean(np.maximum(z, 0) - y * z + np.log1p(np.exp(-np.abs(z))))

    def backward(self):
        p = 0.5 * (1.0 + np.tanh(0.5 * self.z))  # a sigmoid that does not overflow
        return (p - self.y) / self.z.shape[0]


class SoftmaxCrossEntropy:
    """Log-sum-exp cross-entropy with label smoothing, averaged over the batch. Gradient: (p - smoothed target) / batch."""

    def __init__(self, smoothing=0.0):
        self.smoothing = smoothing

    def forward(self, logits, labels):
        n, k = logits.shape
        target = np.full((n, k), self.smoothing / k)
        target[np.arange(n), labels] += 1.0 - self.smoothing
        shifted = logits - logits.max(axis=1, keepdims=True)
        log_p = shifted - np.log(np.exp(shifted).sum(axis=1, keepdims=True))
        self.p, self.target = np.exp(log_p), target
        return -np.sum(target * log_p) / n

    def backward(self):
        return (self.p - self.target) / self.p.shape[0]


rng = np.random.default_rng(0)
n, k = 5, 4
reg_pred, reg_target = rng.normal(size=(n, 2)), rng.normal(size=(n, 2))
z, y = rng.normal(scale=3.0, size=n), rng.integers(0, 2, size=n).astype(float)
logits, labels = rng.normal(scale=3.0, size=(n, k)), rng.integers(0, k, size=n)


def torch_value_and_grad(fn, *tensors):
    leaves = [t.clone().requires_grad_(True) for t in tensors[:1]]
    loss = fn(leaves[0], *tensors[1:])
    loss.backward()
    return loss.item(), leaves[0].grad.numpy()


tensor = lambda a: torch.tensor(a, dtype=torch.float64)
cases = [
    ("MSE", MSELoss, (reg_pred, reg_target), lambda a, b: 0.5 * F.mse_loss(a, b, reduction="sum") / a.shape[0], (tensor(reg_pred), tensor(reg_target))),
    ("BCE with logits", BCEWithLogits, (z, y), lambda a, b: F.binary_cross_entropy_with_logits(a, b), (tensor(z), tensor(y))),
    ("cross-entropy", SoftmaxCrossEntropy, (logits, labels), lambda a, b: F.cross_entropy(a, b), (tensor(logits), torch.tensor(labels))),
    ("cross-entropy, smoothing 0.1", lambda: SoftmaxCrossEntropy(0.1), (logits, labels), lambda a, b: F.cross_entropy(a, b, label_smoothing=0.1), (tensor(logits), torch.tensor(labels))),
]
print(f"{'loss':30s} {'ours':>10s} {'torch':>10s} {'largest gradient difference':>28s}")
for name, make, (first, second), torch_fn, torch_args in cases:
    ours = make()
    value = ours.forward(first, second)
    grad = ours.backward()
    t_value, t_grad = torch_value_and_grad(torch_fn, *torch_args)
    print(f"{name:30s} {value:10.6f} {t_value:10.6f} {np.abs(grad - t_grad).max():28.1e}")
```

**Observed output (Python 3.13.14, NumPy 2.5.5, PyTorch 2.16.0 CPU):**

```text
loss                                 ours      torch  largest gradient difference
MSE                              2.277355   2.277355                      2.8e-17
BCE with logits                  1.102198   1.102198                      2.8e-17
cross-entropy                    2.356726   2.356726                      2.8e-17
cross-entropy, smoothing 0.1     2.402741   2.402741                      2.8e-17
```

Values and slopes agree with PyTorch to rounding, including with label smoothing 0.1, whose definition $(1 - \alpha)\,y + \alpha / K$ is the one PyTorch documents. Dividing by the batch size in `backward` keeps the slope independent of how large a batch you choose.

---

## 2. Choosing a Loss

### 2.1 Why These Pairs: Maximum Likelihood

Each pairing answers "what noise do I assume?". Minimising the negative log-likelihood of the targets gives:

| Task | Assumed distribution of the target | Output | Loss | Slope in the logit |
| :--- | :--- | :--- | :--- | :--- |
| Real-valued target | Gaussian noise | linear | squared error | $\hat y - y$ |
| Real-valued, with outliers | heavy tails | linear | Huber | $\text{clip}(\hat y - y, -\delta, \delta)$ |
| One yes/no label | Bernoulli | sigmoid | binary cross-entropy | $\sigma(z) - y$ |
| One of $K$ classes | categorical | softmax | cross-entropy | $\mathbf p - \mathbf y$ |
| Several yes/no tags | independent Bernoullis | $K$ sigmoids | summed binary cross-entropy | $\sigma(\mathbf z) - \mathbf y$ |

For the Gaussian row, $-\ln p(y \mid x) = \frac{1}{2\sigma^2}(y - f(x))^2 + \text{const}$, so with $\sigma$ fixed, maximum likelihood and least squares are the same problem. For the Bernoulli row, $p^y(1-p)^{1-y}$ is the probability of the observed label. The slopes in the last column are all "prediction minus target", which is why sigmoid with MSE is the odd one out and not a sixth row.

### 2.2 Label Smoothing

A one-hot target can only be matched by a logit gap of infinity, so cross-entropy keeps pushing the weights to grow. **Label smoothing** (Szegedy et al., 2016) trains against a mixture of the one-hot vector and a uniform distribution:

$$\mathbf y_{\text{smooth}} = (1 - \alpha)\,\mathbf y + \frac{\alpha}{K}\mathbf 1$$

The slope is $\mathbf p - \mathbf y_{\text{smooth}}$, zero when $p$ equals the smoothed target: $1 - \alpha + \alpha/K$ for the true class and $\alpha/K$ for each other class. That happens at the logit gap

$$z_k - z_j = \ln\frac{K(1 - \alpha) + \alpha}{\alpha}$$

For $K = 10$ and $\alpha = 0.2$ it is $\ln 41 = 3.71357$ (the number the second program printed); for the 1,000 classes of ImageNet and $\alpha = 0.1$ it is $\ln 9001 = 9.105$. The pull stops at a finite distance.

![Bar chart for ten classes: the one-hot target is 1 for class 0 and 0 elsewhere; the smoothed target with alpha 0.2 is 0.82 for class 0 and 0.02 for each other class. The gradient is zero when the true logit is ln 41, 3.71357, above the others.](images/label-smoothing-targets.svg)

*The one-hot target and the smoothed target for ten classes. The smoothed one can be matched by a finite logit gap.*

---

## 3. Real Case Study: A Confident Mistake, on Real Data and in float32

**Real data.** Section 1.2 used one neuron and one number. The same pairing on a real set: the 569 breast tumours of scikit-learn's `load_breast_cancer` (30 measurements each, the UCI Wisconsin diagnostic data), one sigmoid neuron with 30 weights, full-batch gradient descent, squared error against cross-entropy (Workflow 1). From a zero start both learn at once (95% accuracy after 6 and 3 updates), so on a gentle start the pairing hardly matters. The difference appears when the start is **wrong**: take the fitted weights with the sign flipped, so the neuron is confidently wrong on 98.8% of the tumours. The cross-entropy reaches 95% accuracy after 31 updates and the squared error after 439; flip and double the weights and it is 67 against 2,265.

![Accuracy against the number of updates, on a log scale, for one sigmoid neuron on the 569 breast cancer tumours started wrong on 98.8 percent of them. With cross-entropy the accuracy passes 95 percent after 31 updates; with squared error it takes 439.](images/bad-start-training.svg)

*Same data, same start, same learning rate. The squared error sits near 1% accuracy for dozens of updates before it moves.*

**Illustrative scenario: logits of -115 and +42.** This is a constructed case, not a report of an incident; every number is from Workflow 2. A three-class model gives the true class a logit of -115 and another class +42. In `float32`, `torch.softmax` returns exactly 0 for the true class, `-torch.log` of it is `inf`, and the gradient through the log is `nan` in all three logits. `F.cross_entropy` on the same logits returns 157.0 (the gap, as the formula says) and the clean gradient $[-1, 1, 5.7 \times 10^{-19}]$. Turn it around, with the true class winning and a distractor at -115, and the two-line version returns `nan` (the sum contains $0 \times \ln 0$) while the fused loss returns 0.0. A `nan` is shared with everything it is added to, so training loops that care check the loss is finite *before* the update.

![The loss of one sample whose true class is g below the other logit, in float32. The log-sum-exp version is the straight line loss = g up to g = 120. The softmax-then-log version agrees with it until g = 88.7 and returns infinity from g = 88.8.](images/float32-cliff.svg)

*The same loss two ways. They agree until $e^g$ overflows at $g = 88.8$.*

The binary case is quieter and worse. `F.binary_cross_entropy` on a logit of -200 with target 1 reports 100.0, not 200: it clamps $\ln p$ at -100, as its documentation says, so a very wrong prediction is under-reported and the slope behind the clamp is zero. `binary_cross_entropy_with_logits` reports 200.0.

---

## 4. Practical Hands-On Verification Workflows (Python 3.13, NumPy 2.5.5, scikit-learn 1.10, PyTorch 2.16 CPU)

### Workflow 1: One Neuron From a Wrong Start (breast cancer, 569 tumours)

```python
import numpy as np
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

data = load_breast_cancer()  # 569 tumours, 30 measurements, 1 = benign (357), 0 = malignant (212); UCI WDBC via scikit-learn
X = StandardScaler().fit_transform(data.data)
y = data.target.astype(float)
n = len(y)

reference = LogisticRegression(max_iter=2000).fit(X, y)  # only used to find a direction that is wrong on purpose
w_ref, b_ref = reference.coef_[0], reference.intercept_[0]


def sigmoid(z):
    return 0.5 * (1.0 + np.tanh(0.5 * z))


def train(loss, w, b, lr=0.5, epochs=3000):
    """Full-batch gradient descent on one sigmoid neuron. Returns the history of (loss, accuracy, mean |dL/dz|)."""
    w = w.copy()
    history = []
    for _ in range(epochs + 1):
        z = X @ w + b
        p = sigmoid(z)
        if loss == "mse":
            value, gz = 0.5 * np.mean((p - y) ** 2), (p - y) * p * (1 - p)
        else:
            value, gz = np.mean(np.maximum(z, 0) - y * z + np.log1p(np.exp(-np.abs(z)))), p - y
        history.append((value, np.mean((p > 0.5) == (y == 1)), np.mean(np.abs(gz))))
        w = w - lr * X.T @ (gz / n)
        b = b - lr * np.sum(gz / n)
    return history


starts = {
    "zero start": (np.zeros(30), 0.0),
    "wrong start (-1 x fitted)": (-w_ref, -b_ref),
    "wrong start (-2 x fitted)": (-2 * w_ref, -2 * b_ref),
}
print(f"{n} tumours, {X.shape[1]} features; learning rate 0.5, full batch, 3000 updates")
print(f"{'start':27s} {'loss':5s} {'start acc':>9s} {'mean |dL/dz|':>12s} {'updates to 95% acc':>19s} {'acc at 3000':>11s}")
curves = {}
for name, (w0, b0) in starts.items():
    for loss in ("mse", "bce"):
        h = train(loss, w0, b0)
        first = next((e for e, (_, acc, _) in enumerate(h) if acc >= 0.95), None)
        curves[(name, loss)] = h
        print(f"{name:27s} {loss:5s} {h[0][1]:9.3f} {h[0][2]:12.4f} {str(first):>19s} {h[-1][1]:11.3f}")
```

**Observed output:**

```text
569 tumours, 30 features; learning rate 0.5, full batch, 3000 updates
start                       loss  start acc mean |dL/dz|  updates to 95% acc acc at 3000
zero start                  mse       0.373       0.1250                   6       0.989
zero start                  bce       0.373       0.5000                   3       0.989
wrong start (-1 x fitted)   mse       0.012       0.0174                 439       0.984
wrong start (-1 x fitted)   bce       0.012       0.9647                  31       0.989
wrong start (-2 x fitted)   mse       0.012       0.0064                2265       0.974
wrong start (-2 x fitted)   bce       0.012       0.9808                  67       0.988
```

What to notice:

- **The first update tells the story:** the mean size of $\partial L/\partial z$ over the tumours is 0.0174 for the squared error and 0.9647 for the cross-entropy at the same wrong start, a factor of 55.
- **Doubling the mistake makes the squared error worse and the cross-entropy hardly worse:** 2,265 updates against 67.
- **From a zero start the loss hardly matters** (6 and 3 updates), which is why "it worked on my toy run" is not evidence.

### Workflow 2: Where float32 Runs Out, and What Fused Losses Do

```python
import numpy as np
import torch
import torch.nn.functional as F

# 1. Where exp() stops working in float32.
with np.errstate(all="ignore"):
    for z in (88.0, 88.8, -87.0, -90.0, -103.0, -104.0):
        print(f"float32 exp({z:7.1f}) = {np.exp(np.float32(z))}")
print(f"smallest normal float32 {np.finfo(np.float32).tiny:.3e}, smallest subnormal {np.finfo(np.float32).smallest_subnormal:.3e}, largest {np.finfo(np.float32).max:.3e}")

# 2. One sample, three classes. The true class has logit -115 and a distractor has +42.
logits = torch.tensor([[-115.0, 42.0, 0.0]], requires_grad=True)
target = torch.tensor([0])

probs = torch.softmax(logits, dim=-1)
naive = -torch.log(probs[0, 0])
print()
print("probabilities from softmax:", probs.detach().numpy()[0])
print("naive  -log(softmax)[true class]:", naive.item())
one_hot = torch.tensor([[1.0, 0.0, 0.0]])
naive_sum = -torch.sum(one_hot * torch.log(probs))
print("naive  -sum(y * log(p)):         ", naive_sum.item())
naive.backward()
print("naive gradient wrt logits:       ", logits.grad.numpy()[0])

logits.grad = None
fused = F.cross_entropy(logits, target)
fused.backward()
print("fused  cross_entropy:            ", fused.item())
print("fused gradient wrt logits:       ", logits.grad.numpy()[0])

# 3. The other way round: the true class wins, a distractor has logit -115. Now log(p) is -inf where the target is 0.
wins = torch.tensor([[42.0, -115.0, 0.0]])
p_wins = torch.softmax(wins, dim=-1)
print()
print("true class wins, naive -sum(y * log(p)):", -torch.sum(one_hot * torch.log(p_wins)).item(), "(the term 0 * -inf is nan)")
print("true class wins, fused cross_entropy:   ", F.cross_entropy(wins, target).item())

# 4. The same story for one binary logit.
z = torch.tensor([-200.0, 200.0])
y = torch.tensor([1.0, 0.0])
p = torch.sigmoid(z)
print()
print("sigmoid(z):", p.numpy(), " naive BCE:", F.binary_cross_entropy(p, y, reduction="none").numpy())
print("BCE with logits:", F.binary_cross_entropy_with_logits(z, y, reduction="none").numpy())

# 5. A softmax inside the model followed by a loss that applies its own softmax: even a perfect model cannot reach 0.
sure = torch.tensor([[20.0, 0.0, 0.0]])
print()
print("logits [20, 0, 0], true class 0: cross_entropy(logits) =", F.cross_entropy(sure, target).item())
print("same, but the model returned softmax(logits):       ", F.cross_entropy(torch.softmax(sure, dim=-1), target).item(), "= ln(1 + 2/e) =", float(np.log(1 + 2 / np.e)))
```

**Observed output:**

```text
float32 exp(   88.0) = 1.6516362661361307e+38
float32 exp(   88.8) = inf
float32 exp(  -87.0) = 1.6458114537543937e-38
float32 exp(  -90.0) = 8.194008692231508e-40
float32 exp( -103.0) = 1.401298464324817e-45
float32 exp( -104.0) = 0.0
smallest normal float32 1.175e-38, smallest subnormal 1.401e-45, largest 3.403e+38

probabilities from softmax: [0.0000000e+00 1.0000000e+00 5.7495225e-19]
naive  -log(softmax)[true class]: inf
naive  -sum(y * log(p)):          inf
naive gradient wrt logits:        [nan nan nan]
fused  cross_entropy:             157.0
fused gradient wrt logits:        [-1.0000000e+00  1.0000000e+00  5.7495225e-19]

true class wins, naive -sum(y * log(p)): nan (the term 0 * -inf is nan)
true class wins, fused cross_entropy:    0.0

sigmoid(z): [0. 1.]  naive BCE: [100. 100.]
BCE with logits: [200. 200.]

logits [20, 0, 0], true class 0: cross_entropy(logits) = 0.0
same, but the model returned softmax(logits):        0.5514446496963501 = ln(1 + 2/e) = 0.5514447139320511
```

What to notice:

- **The limits are not the ones usually quoted.** $e^z$ overflows at 88.8, but it does not underflow to 0 at -87: at -90 it is a subnormal number (8.2e-40) and it reaches exactly 0 only below about -104.
- **Softmax can return an exact 0 and an exact 1** (0, 1.0 and 5.7e-19 above), which is all `log` needs to produce `-inf`.
- **The fused versions are not approximations:** 157.0 is the gap and 200.0 is the logit.
- **A softmax applied twice is silent.** A model that is certain and right ($[20, 0, 0]$, class 0) has loss 0.0 from the logits, but 0.5514 when the model returns `softmax(logits)` and the loss applies its own softmax: $\ln(1 + 2/e)$ is the best a three-class model can do after that mistake.

---

## 5. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **Slope by hand.** Target $y = 1$, logit $z = -5$. Give $p$, the squared-error slope, the cross-entropy slope and their ratio.
2. **Softmax by hand.** Logits $[2.0, 1.0, 0.1]$, true class 0. Give the shifted logits, $\ln\sum_j e^{z_j - c}$, the loss, the probabilities, the gradient, and what the gradient adds up to.
3. **The smoothing gap.** Ten classes, $\alpha = 0.2$: the smoothed targets and the logit gap at which the gradient is zero. Then $K = 1000$, $\alpha = 0.1$.
4. **Pick the loss and the output layer** for: (a) a house price; (b) spam or not; (c) one of 50 product categories; (d) any of 20 independent tags on a photo.
5. **A sum, not a mean.** A loss is summed over a batch of 64 instead of averaged. What happens to the slope, and what restores the old training?

<details><summary>Answers</summary>

1. $p = 1/(1 + e^{5}) = 0.006693$. Squared-error slope $(p - 1)\,p(1-p) = -0.993307 \times 0.006693 \times 0.993307 = -0.006604$. Cross-entropy slope $p - 1 = -0.993307$. Ratio **150.4**.
2. $c = 2.0$; shifted $[0, -1, -1.9]$; the exponentials are $1.0, 0.367879, 0.149569$, their sum is $1.517448$, its log $0.417030$. The loss is $\text{LSE} - z_0 = 2.417030 - 2.0 =$ **0.417030**. Probabilities $0.659001, 0.242433, 0.098566$; gradient $\mathbf p - \mathbf y =$ **$[-0.340999, 0.242433, 0.098566]$**; the entries add up to **0**.
3. Targets 0.82 for the true class and 0.02 for each of the nine others (sum 1); gap $\ln(0.82/0.02) = \ln 41 =$ **3.71357**. For $K = 1000$, $\alpha = 0.1$: 0.9001 and 0.0001, gap $\ln 9001 =$ **9.105**.
4. (a) A linear output with squared error (Huber if there are outliers). (b) One logit, `BCEWithLogitsLoss`. (c) 50 logits, `CrossEntropyLoss` with the class index. (d) 20 logits, one sigmoid each, summed binary cross-entropy: the tags can co-occur, which a softmax would forbid.
5. The slope is 64 times larger, so every update is 64 times larger at the same learning rate, and the best learning rate now depends on the batch size. Take the mean (or divide the learning rate by 64).

</details>

### Independent Challenge

Rerun Workflow 1 from the "wrong start (-1 x fitted)" with learning rates 0.05, 0.5 and 5, for both losses and 20,000 updates. Report the updates to 95% accuracy for each of the six runs. Does a bigger learning rate close the gap for the squared error? Does anything go wrong at 5?

<details><summary>Answer</summary>

| learning rate | squared error | cross-entropy | ratio |
| :---: | :---: | :---: | :---: |
| 0.05 | 4,383 updates | 299 | 14.7 |
| 0.5 | 439 | 31 | 14.2 |
| 5 | 49 | 4 | 12.3 |

A larger step shortens both counts and leaves the ratio at 12 to 15: the squared error is slow because its slope is small, and a bigger step multiplies that small slope without changing the shape of the problem. Nothing went wrong at 5 on this standardised data: no `nan`, and the accuracy after 20,000 updates is 0.995 and 0.993. Whether a rate of 5 is safe depends on the data and the scale of the features.

</details>

---

## 6. Common Mistakes and Troubleshooting

| Mistake | What you see | Cause | Fix |
| :--- | :--- | :--- | :--- |
| **Sigmoid, then MSE, for classification** | A plateau on the examples the model is most sure about | The slope carries $p(1-p)$, near 0 when saturated, right or wrong | Binary cross-entropy from logits |
| **`log(softmax(z))` or `log(sigmoid(z))` written out** | `inf` or `nan` on one batch, then everywhere | $e^z$ overflows or a probability underflows to 0 | `F.cross_entropy` or `F.binary_cross_entropy_with_logits` on raw logits |
| **Softmax in the model, then `CrossEntropyLoss`** | Trains, but the loss cannot go below 0.5514 for three classes | The loss applies its own log-softmax, so softmax is applied twice | Return logits; apply softmax only at inference |
| **`log(p + 1e-7)` as a fix** | A loss that cannot reach 0 and a slightly wrong slope | The epsilon changes the function being differentiated | Fused loss on logits |
| **`BCELoss` on a sigmoid output** | A very wrong prediction scored 100, not its real size | `BCELoss` clamps $\ln p$ at -100 (documented) | `BCEWithLogitsLoss` |
| **Sum instead of mean over the batch** | The best learning rate changes with the batch size | The slope scales with the number of examples | Mean over the batch |

---

## 7. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: A classifier's loss turns `nan` at step 14,000 of a run that was fine until then. What do you check?</strong></summary>

Print the logits of the batch that produced it: huge (hundreds), or already `nan` (a bad input, or an update that blew up)? Look at the loss code: `log(softmax(...))` written out, or a softmax before a loss that applies its own? Switch to the fused loss on raw logits. Add a check that stops the run when the loss is not finite *before* the update, so the optimiser state and the checkpoint stay clean.

</details>

<details><summary><strong>Checkpoint 2: A sigmoid-and-MSE classifier learns slowly on hard examples. A teammate suggests a larger learning rate. What do you say?</strong></summary>

A larger step multiplies a slope that is almost zero where it matters. The Independent Challenge measured it: at learning rates 0.05, 0.5 and 5 the squared error needs 12 to 15 times as many updates as the cross-entropy. Change the loss, not the step size.

</details>

### Checkpoint Quiz

1. What is $\partial L / \partial z$ for a sigmoid with binary cross-entropy, and why is it so simple?
2. Why does sigmoid with MSE learn slowly from a confidently wrong start?
3. How does log-sum-exp avoid overflow, and why does the loss never need the probabilities?
4. What does label smoothing change in the target, and what does it do to the logit gap the loss asks for?

<details><summary>Answers</summary>

1. $\sigma(z) - y$: the $1/p$ and $1/(1-p)$ from the logarithm cancel the $p(1-p)$ from the sigmoid.
2. Its slope is $(p - y)\,p(1-p)$; near $p = 0$ or $1$ the factor $p(1-p)$ is near 0, so a confident mistake gets almost no push (405 times less than cross-entropy at $z = -6$).
3. Subtracting the largest logit makes every exponent at most 0, so $e^{z_j - c} \in (0, 1]$. The loss is $\text{LSE}(z) - z_k$, a function of the logits only.
4. It replaces the one-hot vector with $(1 - \alpha)\mathbf y + \alpha/K$, so the loss is minimised at a finite gap, $\ln\frac{K(1-\alpha)+\alpha}{\alpha}$, instead of an infinite one.

</details>

For more practice, take the full quiz set [Choosing and computing a loss](/practice/quiz/nn00-04-choosing-a-loss/) (16 questions).

---

## 8. Interview Practice

> [!interview]
> Why do we train a classifier with cross-entropy and not the squared error between the probability and the label?

<details><summary>What a strong answer covers</summary>

- Slope: with a sigmoid or softmax output the cross-entropy slope in the logit is $p - y$; the squared error's carries an extra $p(1-p)$, which vanishes for a saturated unit. At $z = -6$ it pushes 405 times less.
- Likelihood: cross-entropy is the negative log-likelihood of a Bernoulli or categorical target; the squared error is the likelihood under Gaussian noise.
- Evidence, with its condition: one neuron on 569 tumours from a start wrong on 98.8% needs 439 updates with the squared error and 31 with the cross-entropy; from a zero start both are fine.

</details>

> [!interview]
> Your training loss turns into `nan`. How do you find out why, and how do you stop it happening again?

<details><summary>What a strong answer covers</summary>

- Find the first step with a non-finite loss; print that batch's logits, targets and gradient norms. Separate a bad input, an exploding update and an arithmetic problem in the loss.
- In the loss: `log(softmax(z))` written out overflows or underflows in `float32` ($e^z$ is `inf` above 88.8 and 0 below about -104), and $0 \times \ln 0$ is `nan`. Use the fused loss on logits.
- Guards: assert the loss is finite before `backward`, clip the gradient norm, write checkpoints atomically and verify them before replacing the last good one. Do not "fix" it with `log(p + 1e-7)`.

</details>

> [!interview]
> A multiclass model says 99.9% on predictions that are right 80% of the time. Name a change at the loss that addresses it, and say what you would measure.

<details><summary>What a strong answer covers</summary>

- Label smoothing: the loss is minimised at a finite gap ($\ln 41$ for $K = 10$ and $\alpha = 0.2$), so growing logits stop being rewarded.
- Do not promise a result: measure calibration on held-out data before and after (and note that loss values from smoothed and unsmoothed runs are not comparable). Calibrating afterwards, for example with temperature scaling, is the other route.

</details>

**Senior drill: a direction the softmax loss cannot see.** The slope $\mathbf p - \mathbf y$ of a softmax cross-entropy sums to 0. What does that say about the loss?

<details><summary>Answer</summary>

A gradient step leaves $\sum_k z_k$ unchanged. The softmax does not change when the same constant is added to every logit, so the loss is flat along "all logits up together": the logits are fixed only up to that constant, and nothing in the loss pins it down. That is harmless for prediction, and it is the same fact that lets the stable formula subtract the largest logit.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Softmax Cross-Entropy With Label Smoothing](/practice/code/nn00-04-softmax-cross-entropy/):** the loss and the gradient from logits, stable for huge logits.
- **[A Binary Loss Head That Remembers Its Batch](/practice/code/nn00-04-bce-logits-head/):** a class with `forward` and `backward`, using the stable formula.
- **[Gradient Check for a Loss](/practice/code/nn00-04-gradient-check/):** a checker that compares an analytic gradient with central differences and names the entries that disagree.

---

## Further Reading and Sources

- [Nielsen, *Neural Networks and Deep Learning*, chapter 3 (Internet Archive copy)](https://web.archive.org/web/20231226194302/http://neuralnetworksanddeeplearning.com/chap3.html): the one-neuron example and the learning slowdown. The book's own site no longer serves the chapter; the 232 and 17 updates in this lesson are from our program, not from the book.
- [PyTorch `BCEWithLogitsLoss`](https://docs.pytorch.org/docs/stable/generated/torch.nn.BCEWithLogitsLoss.html), [`CrossEntropyLoss`](https://docs.pytorch.org/docs/stable/generated/torch.nn.CrossEntropyLoss.html) and [`BCELoss`](https://docs.pytorch.org/docs/stable/generated/torch.nn.BCELoss.html): the fused losses, the log-sum-exp statement, `label_smoothing`, and the clamp at -100.
- [Szegedy, Vanhoucke, Ioffe, Shlens and Wojna, "Rethinking the Inception Architecture for Computer Vision" (2015, CVPR 2016)](https://arxiv.org/abs/1512.00567): label smoothing.
- [Glorot and Bengio, "Understanding the difficulty of training deep feedforward neural networks", AISTATS 2010](http://proceedings.mlr.press/v9/glorot10a.html): an experimental comparison of cost functions in deep networks.
- [Goodfellow, Bengio and Courville, *Deep Learning*, section 6.2](https://www.deeplearningbook.org/contents/mlp.html): cost functions and output units from the maximum-likelihood view of section 2.1.
- [scikit-learn `load_breast_cancer`](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_breast_cancer.html): the dataset of Workflow 1.

## Cheat Sheet

> [!cheatsheet] Loss functions and their slopes
> ### The moves
> - Regression: linear output, `F.mse_loss`; slope $\hat y - y$.
> - One yes/no label: one logit, `F.binary_cross_entropy_with_logits(z, y)`; slope $\sigma(z) - y$.
> - One of $K$ classes: $K$ logits, `F.cross_entropy(logits, class_index)`; slope $\mathbf p - \mathbf y$.
> - Several tags: $K$ logits, `binary_cross_entropy_with_logits` on each.
> - Stable loss from logits: $\text{LSE}(z) - z_k$ with $c = \max_j z_j$.
> - Label smoothing: target $(1-\alpha)\mathbf y + \alpha/K$, `label_smoothing=α`.
>
> ### Decide
> - Classification: cross-entropy from logits, never squared error on probabilities.
> - Outliers in a regression target: Huber.
> - Tags that can co-occur: sigmoids, not a softmax.
> - Average over the batch so the best learning rate does not depend on batch size.
>
> ### Numbers worth remembering
> - Target 1, $z = -6$: slope $-0.00246$ (sigmoid with MSE) against $-0.99753$ (cross-entropy), 405 times.
> - Nielsen's neuron (weight and bias 2.0, rate 0.15): 232 updates against 17.
> - Breast cancer, wrong start: 439 updates against 31 to reach 95%.
> - float32: $e^z$ is `inf` from $z$ = 88.8 and exactly 0 below about -104.
> - Smoothing, $K = 10$, $\alpha = 0.2$: zero gradient at a gap of $\ln 41 = 3.71357$.
>
> ### Traps
> - `log(softmax(z))` written out: `inf`, `nan`.
> - A softmax in the model and again in `CrossEntropyLoss`: the loss cannot get below 0.5514 (3 classes).
> - `BCELoss` on a sigmoid output: a wrong prediction is capped at 100.
> - `log(p + 1e-7)`: changes the function.
>
> ### Before you ship
> - [ ] The model returns logits; the loss applies the activation.
> - [ ] The loss is averaged over the batch.
> - [ ] The loss is checked finite before the update.
> - [ ] A custom loss's gradient is checked against finite differences.

## Next

Continue to **[Module 05: Computation Graphs and Reverse-Mode Differentiation by Hand](../05-computation-graphs-and-chain-rule-by-hand/README.md)**, which takes the one-step slopes of this module ($p - y$ at the logit) and shows how the chain rule carries them back through every node of a network.

[← Previous Module](../03-forward-pass-as-matrix-multiplication/README.md) | [Track Overview](../README.md) | [Next Module →](../05-computation-graphs-and-chain-rule-by-hand/README.md)
