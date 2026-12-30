# Module 09: Capstone: Neural Network Classifier from Scratch in NumPy

> **Prerequisites:** [Module 06: Backpropagation Step by Step](../06-backpropagation-step-by-step-derivation/README.md) and [Module 08: Micrograd: Building Autograd from Scratch](../08-micrograd-building-autograd-from-scratch/README.md).  
> **Estimated Time:** 90 minutes with the lab and the programs  
> **Target Audience:** Engineers who have used a deep learning framework and want to build the small version of one: ML engineers, backend developers moving into ML, anyone about to debug a network that "does not learn"

> [!TIP]
> **The Golden Rule of a From-Scratch Network:** Check it before you trust it. The gradient must agree with finite differences, the loss before training must be about $\ln(\text{classes})$, and the network must be able to memorise one small batch. A run that passes these three can still be badly tuned, but a run that fails one of them is broken, and no amount of training will tell you which part.

---

## Workshop · Two lights and a handwritten three

A sorting line should flag a parcel only when its two sensors disagree. Later it must read the parcel code. How much of the first model can you reuse?

Think of one hidden unit as a detector for the left sensor being brighter. A second detector watches the opposite direction. The next layer can use either signal to call for inspection.

| Exercise | Related chapter | What to test |
| --- | --- | --- |
| One neuron | 00:04:50 | What happens if you stack two linear layers? |
| Hidden units | 00:19:32 | Move both readings to 0.8. What changes? |
| Train XOR | 00:44:53 | Does perfect accuracy tell us what to do at (0.5, 0.5)? |

**Try it.** Compare a straight decision boundary with the two hidden detectors. Draw a digit, then inspect the confusion matrix to see whether that class is often confused.

The [illustrated guide](/notes/genai/neural.pdf) includes the calculations, a paper walkthrough and interview questions. Extract the [offline workshop](/downloads/genai/neural-workshop.zip), open `index.html` for the exercises and run `python workshop.py` for the reference example. Run python digits.py with NumPy and both CSV files from the ZIP. This retrains the classifier and replaces the local digits-model.js. Work in a copy to keep the original weights.

Digit images and model examples use [UCI Optical Recognition of Handwritten Digits](https://doi.org/10.24432/C50P49) by E. Alpaydin and C. Kaynak (1998), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The workshop normalizes pixels, trains a classifier and selects example predictions.

## Why This Matters

Andrej Karpathy's [A Recipe for Training Neural Networks](https://karpathy.github.io/2019/04/25/recipe/) begins with a warning: "a 'fast and furious' approach to training neural networks does not work and only leads to suffering". Its remedy is a list of cheap checks made before and during training. Two of them are the subject of this module. The first is "verify loss @ init": "if you initialize your final layer correctly you should measure -log(1/n_classes) on a softmax at initialization". The second is to "overfit a single batch of only a few examples" and "verify that we can reach the lowest achievable loss (e.g. zero)". If the network cannot do that, "there is a bug somewhere and we cannot continue to the next stage".

This module builds a network from NumPy arrays and runs those checks on it. The data are the 1,797 handwritten digits of scikit-learn, which its documentation describes as "an 8x8 image of a digit", with pixel values that are "integers 0-16", "a copy of the test set of the UCI ML hand-written digits datasets". Dividing the pixels by 16 gives 64 numbers between 0 and 1 for each image, and the task is to name the digit. It is small enough to train in seconds and hard enough to go wrong in every way the recipe warns about. The first of those ways shows up in the first number you measure: a 64-32-10 network with a standard initialisation starts at an average loss of 2.52, not at the $\ln 10 = 2.30$ of the recipe. Section 3 finds out why, and what removes the gap.

The module ends Track 00 and uses its pieces: the chain rule of [module 06](../06-backpropagation-step-by-step-derivation/README.md), the loss of [module 04](../04-loss-functions-mse-bce-softmax-cross-entropy/README.md), the activations of [module 02](../02-activation-functions-sigmoid-tanh-relu-gelu-swiglu/README.md), and the habit of module 08: add the gradients, check them against finite differences. What changes is the unit: module 08 differentiated single numbers, here a layer differentiates whole matrices.

What you will be able to do after this module:

- Derive and write the forward and backward pass of a dense layer for a whole batch, and say what shape every gradient has.
- Write a softmax cross-entropy that cannot overflow, and a gradient for it that needs no logarithm.
- Choose the scale of the initial weights, and show on data what the wrong choice costs.
- Write SGD with momentum and AdamW, say exactly how AdamW differs from Adam with L2, and check both against PyTorch.
- Run the three checks above on any network you write, and read a training curve for the faults it can show.

---

## 1. Build It Up: From One Layer to a Trained Network

### 1.1 By Hand: One Layer, Two Images

Start with the smallest thing that has every part: two "images" of two pixels each, three classes, and one dense layer with no hidden layer.

$$X = \begin{pmatrix} 1 & 2 \\ 3 & -1 \end{pmatrix}, \quad W = \begin{pmatrix} 1 & 0 & -1 \\ 0 & 1 & 1 \end{pmatrix}, \quad b = (0, 0, 0), \quad y = (1, 0)$$

The first image is of class 1 and the second of class 0. The forward pass is $Z = XW + b$: each row of $X$ times $W$ gives the three **logits** of that image.

$$Z = \begin{pmatrix} 1 & 2 & 1 \\ 3 & -1 & -4 \end{pmatrix}$$

Softmax turns the logits of each row into probabilities, $p_k = e^{z_k} / \sum_j e^{z_j}$. For the first row $e^1 = 2.718$, $e^2 = 7.389$, $e^1 = 2.718$, which add up to 12.826, so $p = (0.2119, 0.5761, 0.2119)$; the second row gives $(0.9811, 0.0180, 0.0009)$. The loss of one image is minus the logarithm of the probability of its right class, and the loss of the batch is the mean: $\bigl(-\ln 0.5761 - \ln 0.9811\bigr) / 2 = (0.5513 + 0.0191) / 2 = 0.2852$.

The backward pass starts at the logits. For softmax followed by cross-entropy the gradient is "probabilities minus the one-hot label", divided by the batch size $B = 2$ because the loss is a mean (section 2.4 derives it):

$$dZ = \frac{P - Y}{B} = \begin{pmatrix} 0.1060 & -0.2119 & 0.1060 \\ -0.0094 & 0.0090 & 0.0004 \end{pmatrix}$$

Then three products, each with the shape of the thing it belongs to (section 2.1 derives them): $dW = X^\top dZ$, which has the shape of $W$, $2 \times 3$; $db$ = the column sums of $dZ$, because the same bias is added to every row; and $dX = dZ\, W^\top$, which would be handed to the layer before this one. The program does the arithmetic and then checks the nine numbers of $W$ and $b$ by nudging each one up and down by $10^{-6}$ and watching the loss. It uses only the standard library, so it runs in the page.

```python
"""One dense layer and a softmax cross-entropy loss on two images, by hand and then checked: the building block of the whole capstone.

Standard library only, so it runs in the page.
"""
import math

X = [[1.0, 2.0], [3.0, -1.0]]                      # B = 2 images with 2 pixels each
W = [[1.0, 0.0, -1.0], [0.0, 1.0, 1.0]]            # 2 inputs -> 3 classes
b = [0.0, 0.0, 0.0]
y = [1, 0]                                         # the right class of each image
B = len(X)


def show(name, rows):
    print(f"{name} =")
    for row in rows:
        print("   " + "  ".join(f"{v:8.4f}" for v in row))


def forward(W, b):
    Z = [[sum(x[j] * W[j][k] for j in range(2)) + b[k] for k in range(3)] for x in X]
    P = []
    for z in Z:
        m = max(z)                                  # subtract the largest logit: exp() then never overflows
        e = [math.exp(v - m) for v in z]
        P.append([v / sum(e) for v in e])
    loss = -sum(math.log(P[i][y[i]]) for i in range(B)) / B
    return Z, P, loss


Z, P, loss = forward(W, b)
show("Z = X W + b", Z)
show("P = softmax(Z), row by row", P)
print(f"loss = mean of -log(p of the right class) = {loss:.4f}")

dZ = [[(P[i][k] - (1.0 if k == y[i] else 0.0)) / B for k in range(3)] for i in range(B)]
dW = [[sum(X[i][j] * dZ[i][k] for i in range(B)) for k in range(3)] for j in range(2)]      # X^T dZ
db = [sum(dZ[i][k] for i in range(B)) for k in range(3)]                                    # the column sums of dZ
dX = [[sum(dZ[i][k] * W[j][k] for k in range(3)) for j in range(2)] for i in range(B)]      # dZ W^T
print()
show("dZ = (P - Y) / B", dZ)
show("dW = X^T dZ", dW)
print("db = column sums of dZ = " + "  ".join(f"{v:.4f}" for v in db))
show("dX = dZ W^T", dX)

# The check: nudge every weight, bias and pixel by 1e-6 each way and see how the loss moves.
eps = 1e-6
worst = 0.0
for j in range(2):
    for k in range(3):
        W[j][k] += eps
        up = forward(W, b)[2]
        W[j][k] -= 2 * eps
        down = forward(W, b)[2]
        W[j][k] += eps
        worst = max(worst, abs((up - down) / (2 * eps) - dW[j][k]))
for k in range(3):
    b[k] += eps
    up = forward(W, b)[2]
    b[k] -= 2 * eps
    down = forward(W, b)[2]
    b[k] += eps
    worst = max(worst, abs((up - down) / (2 * eps) - db[k]))
print(f"\nlargest gap between the formulas and nudging each of the 9 numbers: {worst:.1e}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
Z = X W + b =
     1.0000    2.0000    1.0000
     3.0000   -1.0000   -4.0000
P = softmax(Z), row by row =
     0.2119    0.5761    0.2119
     0.9811    0.0180    0.0009
loss = mean of -log(p of the right class) = 0.2852

dZ = (P - Y) / B =
     0.1060   -0.2119    0.1060
    -0.0094    0.0090    0.0004
dW = X^T dZ =
     0.0777   -0.1850    0.1073
     0.2214   -0.4329    0.2115
db = column sums of dZ = 0.0965  -0.2030  0.1064
dX = dZ W^T =
     0.0000   -0.1060
    -0.0099    0.0094

largest gap between the formulas and nudging each of the 9 numbers: 6.1e-11
```

What to notice:

- **The hand numbers are the program's numbers.** Loss 0.2852, and the rows of $dZ$ above.
- **Each row of $dZ$ adds up to zero** (0.1060 − 0.2119 + 0.1060). Probabilities add up to 1, so does a one-hot label, and so their difference adds up to 0.
- **The formulas agree with nudging to $6 \times 10^{-11}$.** That is the kind of agreement a correct backward pass gives, and the check that the rest of the module relies on.

### 1.2 The Slow Way: Loops, and a Count of What They Do

The same layer for a real batch, written as three nested loops: for each image, for each output unit, add up one product per input. The program counts every multiply-add for a 64-32-10 network, the network of the rest of this module, on a batch of 4 images.

```python
"""The slow way: a dense layer written with plain loops, and a count of every multiply-add it does.

Standard library only, so it runs in the page. The count is what matters here, not the time it takes.
"""
import random

macs = 0                                            # multiply-adds done so far


def matmul(A, Bm):
    global macs
    n, m, p = len(A), len(Bm), len(Bm[0])
    out = [[0.0] * p for _ in range(n)]
    for i in range(n):
        for k in range(p):
            total = 0.0
            for j in range(m):
                total += A[i][j] * Bm[j][k]
                macs += 1
            out[i][k] = total
    return out


def transpose(A):
    return [list(col) for col in zip(*A)]


def dense_forward(X, W, b):
    return [[v + b[k] for k, v in enumerate(row)] for row in matmul(X, W)]


def dense_backward(X, W, dZ):
    dW = matmul(transpose(X), dZ)                   # X^T dZ
    db = [sum(col) for col in zip(*dZ)]
    dX = matmul(dZ, transpose(W))                   # dZ W^T
    return dW, db, dX


rng = random.Random(0)
B, n_in, hidden, n_out = 4, 64, 32, 10
X = [[rng.random() for _ in range(n_in)] for _ in range(B)]
W1 = [[rng.gauss(0, 0.1) for _ in range(hidden)] for _ in range(n_in)]
W2 = [[rng.gauss(0, 0.1) for _ in range(n_out)] for _ in range(hidden)]
b1, b2 = [0.0] * hidden, [0.0] * n_out

Z1 = dense_forward(X, W1, b1)
A1 = [[max(0.0, v) for v in row] for row in Z1]
Z2 = dense_forward(A1, W2, b2)
forward_macs = macs
dZ2 = [[0.1] * n_out for _ in range(B)]             # any upstream gradient will do for counting
dW2, db2, dA1 = dense_backward(A1, W2, dZ2)
dZ1 = [[g * (z > 0) for g, z in zip(grow, zrow)] for grow, zrow in zip(dA1, Z1)]
dW1, db1, dX = dense_backward(X, W1, dZ1)

print(f"one batch of {B} images through a 64-{hidden}-10 network")
print(f"  forward  : {forward_macs:>9,} multiply-adds   (formula: B * (64*{hidden} + {hidden}*10) = {B * (n_in * hidden + hidden * n_out):,})")
print(f"  backward : {macs - forward_macs:>9,} multiply-adds   (twice the forward pass)")
per_image = macs // B
print(f"  per image: {per_image:,}")
print()
for images, label in ((1347, "one epoch of the 1,347 training images"), (1347 * 40, "40 epochs")):
    print(f"{label:42s} {per_image * images:>13,} multiply-adds")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
one batch of 4 images through a 64-32-10 network
  forward  :     9,472 multiply-adds   (formula: B * (64*32 + 32*10) = 9,472)
  backward :    18,944 multiply-adds   (twice the forward pass)
  per image: 7,104

one epoch of the 1,347 training images         9,569,088 multiply-adds
40 epochs                                    382,763,520 multiply-adds
```

What to notice:

- **The forward pass costs $B \times (64 \cdot 32 + 32 \cdot 10)$ multiply-adds**, 2,368 per image. A layer costs one multiply-add per weight per image, which is why the count is the number of weights without the biases.
- **The backward pass costs twice as much.** Each layer needs two products, $X^\top dZ$ for the weights and $dZ\, W^\top$ for the input of the layer, so one training step is about three forward passes. (The first layer's $dX$ is not needed and a framework skips it; the loops here do not.)
- **An epoch of the 1,347 training images is 9.6 million multiply-adds, and 40 epochs are 383 million.**

Is that too slow for loops? Workflow 0 measures one batch product, $64 \times 64$ times $64 \times 32$, with three Python loops and with NumPy:

```python
"""The same batch product X @ W (64 x 64 times 64 x 32) with three loops and with NumPy: how long does each take?"""
import random
import statistics
import time

import numpy as np

B, n_in, n_out = 64, 64, 32
rng = random.Random(0)
X = [[rng.random() for _ in range(n_in)] for _ in range(B)]
W = [[rng.gauss(0, 0.1) for _ in range(n_out)] for _ in range(n_in)]
Xn, Wn = np.array(X), np.array(W)


def loops():
    return [[sum(X[i][j] * W[j][k] for j in range(n_in)) for k in range(n_out)] for i in range(B)]


def median_seconds(fn, repeats):
    times = []
    for _ in range(repeats):
        start = time.perf_counter()
        fn()
        times.append(time.perf_counter() - start)
    return statistics.median(times)


assert np.allclose(loops(), Xn @ Wn)
t_loops = median_seconds(loops, 30)
t_numpy = median_seconds(lambda: Xn @ Wn, 3000)
print(f"{B * n_in * n_out:,} multiply-adds per product")
print(f"three Python loops: {t_loops * 1e3:8.3f} ms   ({B * n_in * n_out / t_loops / 1e6:6.1f} million multiply-adds per second)")
print(f"NumPy X @ W       : {t_numpy * 1e3:8.3f} ms   ({B * n_in * n_out / t_numpy / 1e6:6.1f} million multiply-adds per second)")
print(f"NumPy is about {t_loops / t_numpy:,.0f} times faster on this machine")
```

**Observed output (this machine; yours will differ, the ratio should be of the same order):**

```text
131,072 multiply-adds per product
three Python loops:    7.540 ms   (  17.4 million multiply-adds per second)
NumPy X @ W       :    0.009 ms   (14093.7 million multiply-adds per second)
NumPy is about 811 times faster on this machine
```

On this machine the loops did 17 million multiply-adds a second and NumPy 14 billion, a ratio of about 800. At that rate the 383 million multiply-adds of 40 epochs take 22 seconds in loops: tolerable for this toy and useless for anything larger. The last program of the exercises (Exercise 5) sizes a network of 784-512-512-10 on 60,000 images: 1.9 hours for one epoch in loops and 8.5 seconds with NumPy. NumPy does not change the arithmetic; it hands whole matrices to optimised code, and that is why every layer below is written as one matrix product.

### 1.3 One Change: A Loss That Cannot Overflow

The first thing to replace is the loss, because the textbook version fails on logits that a network will produce. Softmax is $e^{z_k} / \sum_j e^{z_j}$ and a logit of 1000 makes $e^{z}$ too large for a float. The fix has two parts: subtract the largest logit before exponentiating, which does not change the softmax (the same factor cancels from the top and the bottom), and compute the loss as $\log \sum_j e^{z_j} - z_y$ without ever forming a probability. The program shows the textbook version failing and the stable one on the same logits.

```python
"""Softmax cross-entropy, first the textbook way and then with the largest logit subtracted.

Standard library only, so it runs in the page. (Python's math.exp raises OverflowError where NumPy would return inf and carry on.)
"""
import math


def naive_loss(z, y):
    e = [math.exp(v) for v in z]
    return -math.log(e[y] / sum(e))


def stable_loss(z, y):
    m = max(z)
    log_sum = m + math.log(sum(math.exp(v - m) for v in z))      # log(sum(exp(z))) without ever forming a huge number
    return log_sum - z[y]                                        # -log p_y = log_sum - z_y


def stable_grad(z, y):
    m = max(z)
    e = [math.exp(v - m) for v in z]
    total = sum(e)
    return [v / total - (1.0 if k == y else 0.0) for k, v in enumerate(e)]


for z in ([1.0, 2.0, 3.0], [1000.0, 1001.0, 1002.0], [-1000.0, -1001.0, -1002.0]):
    try:
        naive = f"{naive_loss(z, 2):.4f}"
    except (OverflowError, ZeroDivisionError) as err:
        naive = type(err).__name__                       # the name only: the wording of the message differs between Python versions
    print(f"logits {z}")
    print(f"   textbook loss for class 2: {naive}")
    print(f"   stable loss for class 2  : {stable_loss(z, 2):.4f}")

z = [1000.0, 1001.0, 1002.0]
print()
print("gradient p - one_hot(2) for the logits 1000, 1001, 1002:", [round(v, 4) for v in stable_grad(z, 2)])
print("the same gradient for 0, 1, 2 (the logits shifted by 1000):", [round(v, 4) for v in stable_grad([0.0, 1.0, 2.0], 2)])
print(f"the entries add up to {sum(stable_grad(z, 2)):.1e}: a step never changes the sum of the logits")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
logits [1.0, 2.0, 3.0]
   textbook loss for class 2: 0.4076
   stable loss for class 2  : 0.4076
logits [1000.0, 1001.0, 1002.0]
   textbook loss for class 2: OverflowError
   stable loss for class 2  : 0.4076
logits [-1000.0, -1001.0, -1002.0]
   textbook loss for class 2: ZeroDivisionError
   stable loss for class 2  : 2.4076

gradient p - one_hot(2) for the logits 1000, 1001, 1002: [0.09, 0.2447, -0.3348]
the same gradient for 0, 1, 2 (the logits shifted by 1000): [0.09, 0.2447, -0.3348]
the entries add up to -1.1e-16: a step never changes the sum of the logits
```

What to notice:

- **The textbook loss fails in both directions.** Logits near +1000 overflow (`OverflowError` here; NumPy returns `inf` and then `nan`). Logits near −1000 underflow to 0.0 and the division fails.
- **The stable loss gives the same 0.4076** for the logits 1000, 1001, 1002 as for 1, 2, 3, because the loss only depends on the differences between logits.
- **The gradient is the same shifted or not**, and its entries add up to zero up to rounding, as in section 1.1. It is $p - y$ with $p$ computed from the shifted logits.

### 1.4 One Change: Where the Weights Start

The next change is the starting weights. All zeros would be the obvious neutral choice and it is the worst one (section 3 measures it). Random weights break the symmetry between the units of a layer, and their *scale* decides whether a signal survives a stack of layers. The program sends numbers through ten ReLU layers of width 64, with four scales for the weights, and prints the size (root mean square) of the activations after layers 1, 2, 5 and 10.

```python
"""How far a signal gets through ten ReLU layers of width 64, for four ways of choosing the size of the initial weights.

Standard library only, so it runs in the page.
"""
import math
import random

WIDTH, DEPTH, BATCH = 64, 10, 16


def spread_by_layer(scale, seed=0):
    """The standard deviation of the activations after each of the ten layers, when every weight is drawn from a normal distribution with this scale."""
    rng = random.Random(seed)
    x = [[rng.gauss(0, 1) for _ in range(WIDTH)] for _ in range(BATCH)]
    spreads = []
    for _ in range(DEPTH):
        W = [[rng.gauss(0, scale) for _ in range(WIDTH)] for _ in range(WIDTH)]
        x = [[max(0.0, sum(row[j] * W[j][k] for j in range(WIDTH))) for k in range(WIDTH)] for row in x]      # x @ W, then ReLU
        values = [v for row in x for v in row]
        spreads.append(math.sqrt(sum(v * v for v in values) / len(values)))       # root mean square of the activations
    return spreads


print(f"root mean square of the activations after layer 1, 2, 5 and 10 (the input has 1.0)\n")
print(f"{'weight scale':<28}{'layer 1':>10}{'layer 2':>10}{'layer 5':>10}{'layer 10':>12}")
for name, scale in (("0.01", 0.01), ("1/sqrt(n) = %.4f" % (1 / math.sqrt(WIDTH)), 1 / math.sqrt(WIDTH)), ("He: sqrt(2/n) = %.4f" % math.sqrt(2 / WIDTH), math.sqrt(2 / WIDTH)), ("0.4", 0.4)):
    s = spread_by_layer(scale)
    print(f"{name:<28}{s[0]:>10.4f}{s[1]:>10.4f}{s[4]:>10.4f}{s[9]:>12.6f}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
root mean square of the activations after layer 1, 2, 5 and 10 (the input has 1.0)

weight scale                   layer 1   layer 2   layer 5    layer 10
0.01                            0.0576    0.0033    0.0000    0.000000
1/sqrt(n) = 0.1250              0.7199    0.5225    0.2068    0.027991
He: sqrt(2/n) = 0.1768          1.0181    1.0449    1.1698    0.895720
0.4                             2.3037    5.3499   69.3893 3151.535071
```

![Log-scale chart of the size of the activations after each of ten ReLU layers of width 64, for weight scales 0.01, 1/sqrt(n), sqrt(2/n) and 0.4. With 0.01 the signal is below 0.0001 by layer 5; with 1/sqrt(n) it falls to 0.03 at layer 10; with sqrt(2/n) it stays near 1; with 0.4 it grows to about 3,000.](images/signal-through-ten-layers.svg)

*The same four runs as the table, layer by layer. The dashed line is the size of the input.*

What to notice:

- **A scale of 0.01 loses the signal within a few layers** (0.058 after layer 1, 0.0033 after layer 2), and a scale of 0.4 multiplies it by about 2.3 at every layer (3,151 after layer 10). In a network that deep, the gradient going backwards is scaled the same way.
- **$1/\sqrt{n} = 0.125$ shrinks the signal at every layer** by a factor of about $\sqrt 2$: 0.72, 0.52, 0.21, 0.028.
- **$\sqrt{2/n} = 0.177$ keeps it between 0.89 and 1.17** at the four printed layers. This is He initialisation; the factor 2 is there because a ReLU discards about half of what reaches it (section 2.2).

### 1.5 Try It: Learning Rate and Width

The next two choices, the learning rate and the number of hidden units, cannot be derived; they are found by looking. **Crucial rule of experimental hygiene:** never tune hyperparameters by inspecting **test set** results across 20 configurations—selecting the winner on the test set leaks test information and overstates generalization. Instead, carve a **validation split** out of the training data for model selection, and reserve the test set strictly for a single final assessment of the chosen model.

The lab below replays 20 trainings of a 64-H-10 network on the digits (the framework of section 1.6, mini-batches of 64, 40 epochs), one for each pair of five learning rates and four widths. Pick a pair, press **Play**, and watch the loss and the accuracy on the training images (solid) and the held-out validation curve (dashed; plotted from the lab's original held-out split—treat it as a validation curve when comparing configs). At the last epoch the lab says in words what the run did, and the table at the bottom shows all 20 at once.

<!-- play: digits-curves-lab -->

Things to try: set the learning rate to **1** and compare 8 hidden units (the run never leaves chance) with 128 (97%). Set the width to **2** and try every rate: no rate ends a network with two hidden units above 50%, so two numbers per image are too narrow a bottleneck for ten digits (8 units reach 89%). Look at **0.01** for any width: the loss is still falling at epoch 40, so the run has not failed, it has not finished. And compare the train and test lines at **128 units and rate 0.3**: the training loss is the lower line, and that gap is the start of overfitting.

The table of final held-out accuracies across the 20 configurations (used as a validation grid for selecting learning rate and width—reserve a separate untouched test split for final reporting):

| hidden units | lr 0.01 | lr 0.03 | lr 0.1 | lr 0.3 | lr 1.0 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 29.8% | 42.4% | 50.0% | 33.3% | 10.2% |
| 8 | 47.3% | 64.7% | 88.7% | 79.8% | 9.8% |
| 32 | 86.9% | 93.8% | 96.2% | 96.9% | 59.6% |
| 128 | 91.1% | 94.4% | 95.8% | 97.3% | 97.1% |

![Top: the test loss of a 64-32-10 network over 40 epochs for learning rates 0.01 to 1.0. Bottom: the test accuracy after 40 epochs for four widths and five learning rates, from 10% to 97%.](images/learning-rate-and-width.svg)

*The same data on paper. The top panel is the row of 32 hidden units; rate 1.0 bounces between about 0.2 and above 3 (values above 3 are cut off).*

Three things are in the table. The best rate depends on the width (1.0 is fatal for 8 units and fine for 128). A bad cell has a reason that its curve names: a rate too small (unfinished), too large (bouncing, or stuck at 10%), or a network too small (flat). And the best cells, 96.9% to 97.3%, are so close that the last point of accuracy is not worth the search.

### 1.6 The Finished Framework

Now put the pieces together. The program is the whole framework: `Dense`, `ReLU`, `GELU`, the fused `SoftmaxCrossEntropy`, `Sequential`, `SGD` with momentum, `AdamW`, a gradient check, the data split and a training loop. Save it as `mlp.py`; the sections below import from it. Two habits matter more than the rest. Every layer **keeps what the backward pass needs** (`self.x`) and **fills its gradient buffers in place** (`self.dW[:] = ...`), so that an optimiser built once from the list of (parameter, gradient) pairs always sees the current gradients. And every gradient has the shape of its parameter, which the picture shows for a batch of $B$ images.

![The forward pass of a batch down the left: X (B, 64), Z1 (B, 32), A1 (B, 32), logits Z2 (B, 10), the loss. The backward pass up the right: dZ2 = (P - Y)/B, then dA1 = dZ2 W2^T and dW2 = A1^T dZ2, then dZ1 = dA1 times (Z1 > 0), then dW1 = X^T dZ1 and the bias gradients as column sums.](images/shapes-through-the-layers.svg)

*Left: values go down. Right: gradients come up, in the opposite order, each with the shape of what it belongs to.*

```python
"""A small neural-network framework in NumPy: layers with a forward and a backward pass, a stable loss, two optimisers, a gradient check.

It trains a 64-H-10 network on the 8x8 digit images of scikit-learn (1,797 images, ten classes).
"""
import numpy as np
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split


class Dense:
    """z = x @ W + b. The gradient buffers are allocated once and filled in place, so an optimiser can hold on to them."""

    def __init__(self, n_in, n_out, rng, init="he"):
        scale = {"he": np.sqrt(2.0 / n_in), "xavier": np.sqrt(2.0 / (n_in + n_out)), "small": 0.01, "zero": 0.0}[init]
        self.W = rng.standard_normal((n_in, n_out)) * scale
        self.b = np.zeros(n_out)
        self.dW = np.zeros_like(self.W)
        self.db = np.zeros_like(self.b)

    def forward(self, x):
        self.x = x                                   # kept for the backward pass
        return x @ self.W + self.b

    def backward(self, dz):                          # dz = dL/dz, shape (B, n_out)
        self.dW[:] = self.x.T @ dz                   # (n_in, B) @ (B, n_out)
        self.db[:] = dz.sum(axis=0)                  # a bias is added to every row, so its gradient adds up every row
        return dz @ self.W.T                         # dL/dx, shape (B, n_in)

    def params(self):
        return [(self.W, self.dW), (self.b, self.db)]


class ReLU:
    def forward(self, x):
        self.x = x
        return np.maximum(0.0, x)

    def backward(self, da):
        return da * (self.x > 0.0)

    def params(self):
        return []


class GELU:
    """x * Phi(x), with the tanh approximation of Hendrycks and Gimpel."""

    def forward(self, x):
        self.x = x
        self.t = np.tanh(np.sqrt(2.0 / np.pi) * (x + 0.044715 * x ** 3))
        return 0.5 * x * (1.0 + self.t)

    def backward(self, da):
        x, t = self.x, self.t
        du = np.sqrt(2.0 / np.pi) * (1.0 + 3.0 * 0.044715 * x ** 2)
        return da * (0.5 * (1.0 + t) + 0.5 * x * (1.0 - t ** 2) * du)

    def params(self):
        return []


class SoftmaxCrossEntropy:
    """Mean cross-entropy of softmax(logits) against integer labels, computed with log-sum-exp so that large logits cannot overflow."""

    def forward(self, logits, y):
        self.y = y
        shifted = logits - logits.max(axis=1, keepdims=True)           # the largest entry becomes 0, so exp() cannot overflow
        log_sum = np.log(np.exp(shifted).sum(axis=1, keepdims=True))
        self.log_p = shifted - log_sum                                  # log-probabilities, never log(0)
        return float(-self.log_p[np.arange(len(y)), y].mean())

    def backward(self):
        grad = np.exp(self.log_p)                                       # the probabilities
        grad[np.arange(len(self.y)), self.y] -= 1.0                     # p - one_hot(y)
        return grad / len(self.y)                                       # the loss is a mean over the batch


class Sequential:
    def __init__(self, layers):
        self.layers = layers

    def forward(self, x):
        for layer in self.layers:
            x = layer.forward(x)
        return x

    def backward(self, grad):
        for layer in reversed(self.layers):
            grad = layer.backward(grad)
        return grad

    def params(self):
        return [pair for layer in self.layers for pair in layer.params()]


class SGD:
    def __init__(self, params, lr=0.1, momentum=0.0):
        self.params, self.lr, self.momentum = params, lr, momentum
        self.velocity = [np.zeros_like(p) for p, _ in params]

    def step(self):
        for v, (p, g) in zip(self.velocity, self.params):
            v *= self.momentum
            v += g
            p -= self.lr * v                          # in place: the layers keep seeing the same arrays


class AdamW:
    def __init__(self, params, lr=1e-3, betas=(0.9, 0.999), eps=1e-8, weight_decay=0.01):
        self.params, self.lr, self.betas, self.eps, self.wd = params, lr, betas, eps, weight_decay
        self.m = [np.zeros_like(p) for p, _ in params]
        self.v = [np.zeros_like(p) for p, _ in params]
        self.t = 0

    def step(self):
        self.t += 1
        b1, b2 = self.betas
        for m, v, (p, g) in zip(self.m, self.v, self.params):
            p *= 1.0 - self.lr * self.wd              # the decay acts on the weight itself, not through the gradient
            m *= b1
            m += (1.0 - b1) * g
            v *= b2
            v += (1.0 - b2) * g * g
            m_hat = m / (1.0 - b1 ** self.t)
            v_hat = v / (1.0 - b2 ** self.t)
            p -= self.lr * m_hat / (np.sqrt(v_hat) + self.eps)


def gradient_check(model, loss_fn, x, y, eps=1e-6):
    """Largest relative error between the backward pass and central differences, over every parameter."""
    loss_fn.forward(model.forward(x), y)
    model.backward(loss_fn.backward())
    worst = 0.0
    for p, g in model.params():
        analytic = g.copy()
        numeric = np.zeros_like(p)
        for i in np.ndindex(p.shape):
            old = p[i]
            p[i] = old + eps
            up = loss_fn.forward(model.forward(x), y)
            p[i] = old - eps
            down = loss_fn.forward(model.forward(x), y)
            p[i] = old
            numeric[i] = (up - down) / (2.0 * eps)
        worst = max(worst, np.linalg.norm(analytic - numeric) / (np.linalg.norm(analytic) + np.linalg.norm(numeric) + 1e-12))
    return worst


def load_data(seed=0, val_fraction=0.0):
    """The digits as 64 numbers in [0, 1], split 75/25 (or train/val/test when val_fraction > 0), stratified by digit.

    Reserve x_test/y_test strictly for final assessment; pass val_fraction=0.2 when tuning hyperparameters.
    """
    digits = load_digits()
    x_dev, x_test, y_dev, y_test = train_test_split(
        digits.data / 16.0, digits.target, test_size=0.25, stratify=digits.target, random_state=seed
    )
    if val_fraction <= 0.0:
        return x_dev, x_test, y_dev, y_test
    x_train, x_val, y_train, y_val = train_test_split(
        x_dev, y_dev, test_size=val_fraction, stratify=y_dev, random_state=seed
    )
    return x_train, x_val, x_test, y_train, y_val, y_test


def evaluate(model, loss_fn, x, y):
    logits = model.forward(x)
    return loss_fn.forward(logits, y), float((logits.argmax(axis=1) == y).mean())


def train(hidden=32, lr=0.1, epochs=40, batch=64, optimizer="sgd", momentum=0.0, init="he", seed=0, data=None, verbose=False):
    """Mini-batch training. Returns the model and one row per epoch: (epoch, train loss, val loss, train accuracy, val accuracy)."""
    if data is None:
        x_train, x_val, _, y_train, y_val, _ = load_data(val_fraction=0.2)
    else:
        x_train, x_val, y_train, y_val = data
    rng = np.random.default_rng(seed)
    model = Sequential([Dense(64, hidden, rng, init), ReLU(), Dense(hidden, 10, rng, init)])
    loss_fn = SoftmaxCrossEntropy()
    opt = SGD(model.params(), lr=lr, momentum=momentum) if optimizer == "sgd" else AdamW(model.params(), lr=lr)
    history = []

    def log(epoch):
        tr_loss, tr_acc = evaluate(model, loss_fn, x_train, y_train)
        va_loss, va_acc = evaluate(model, loss_fn, x_val, y_val)
        history.append((epoch, tr_loss, va_loss, tr_acc, va_acc))
        if verbose:
            print(f"epoch {epoch:3d}  loss {tr_loss:.4f} / {va_loss:.4f}  accuracy {tr_acc:.3f} / {va_acc:.3f}")

    log(0)
    for epoch in range(1, epochs + 1):
        order = rng.permutation(len(x_train))                          # a new shuffle every epoch
        for start in range(0, len(order), batch):
            idx = order[start:start + batch]
            loss_fn.forward(model.forward(x_train[idx]), y_train[idx])
            model.backward(loss_fn.backward())
            opt.step()
        log(epoch)
    return model, history
```

The second program uses it: the gradient check of section 1.1 at full size, the loss before any training, and 40 epochs of mini-batch training with SGD and with AdamW.

```python
"""Use the framework of section 1.5 (saved as mlp.py): check the gradients, look at the loss before any training, then train on the digits."""
import numpy as np
from mlp import AdamW, Dense, GELU, ReLU, Sequential, SoftmaxCrossEntropy, gradient_check, load_data, train

# For hyperparameter tuning, carve a validation split (val_fraction=0.2) and keep x_test untouched until final assessment:
# x_tr, x_val, x_test, y_tr, y_val, y_test = load_data(val_fraction=0.2)
x_train, x_test, y_train, y_test = load_data()
print(f"{len(x_train)} training images, {len(x_test)} test images, {x_train.shape[1]} pixels each, classes {np.unique(y_train).tolist()}")

# 1. The backward pass against central differences, for a ReLU network and a GELU network, on 8 real images.
for name, activation in (("ReLU", ReLU), ("GELU", GELU)):
    rng = np.random.default_rng(0)
    net = Sequential([Dense(64, 12, rng), activation(), Dense(12, 10, rng)])
    error = gradient_check(net, SoftmaxCrossEntropy(), x_train[:8], y_train[:8])
    print(f"gradient check, 64-12-10 with {name}: largest relative error {error:.1e}")

# 2. Before any training the loss should be about ln(10) = 2.303 for a network that has no idea.
_, history = train(hidden=32, epochs=0, data=(x_train, x_test, y_train, y_test))
print(f"loss before training (64-32-10): train {history[0][1]:.4f}, test {history[0][2]:.4f}, accuracy {history[0][4]:.3f}; ln(10) = {np.log(10):.4f}")

# 3. Mini-batch gradient descent: 64-32-10, learning rate 0.3, batches of 64.
print("\nSGD, learning rate 0.3")
print("epoch  train loss  test loss  train acc  test acc")
_, history = train(hidden=32, lr=0.3, epochs=40, data=(x_train, x_test, y_train, y_test))
for epoch, tr_loss, te_loss, tr_acc, te_acc in history:
    if epoch in (0, 1, 2, 5, 10, 20, 30, 40):
        print(f"{epoch:5d}  {tr_loss:10.4f}  {te_loss:9.4f}  {tr_acc:9.4f}  {te_acc:8.4f}")

# 4. The same network with AdamW.
print("\nAdamW, learning rate 0.003")
print("epoch  train loss  test loss  train acc  test acc")
_, history = train(hidden=32, lr=0.003, epochs=40, optimizer="adamw", data=(x_train, x_test, y_train, y_test))
for epoch, tr_loss, te_loss, tr_acc, te_acc in history:
    if epoch in (0, 1, 2, 5, 10, 20, 30, 40):
        print(f"{epoch:5d}  {tr_loss:10.4f}  {te_loss:9.4f}  {tr_acc:9.4f}  {te_acc:8.4f}")
```

**Observed Output (Python 3.13.14, NumPy 2.5.5, scikit-learn 1.10.0):**

```text
1347 training images, 450 test images, 64 pixels each, classes [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
gradient check, 64-12-10 with ReLU: largest relative error 1.0e-09
gradient check, 64-12-10 with GELU: largest relative error 1.4e-09
loss before training (64-32-10): train 2.3178, test 2.3158, accuracy 0.124; ln(10) = 2.3026

SGD, learning rate 0.3
epoch  train loss  test loss  train acc  test acc
    0      2.3178     2.3158     0.1188    0.1244
    1      1.6578     1.6776     0.3185    0.3067
    2      1.1452     1.1738     0.6006    0.5978
    5      0.2334     0.2734     0.9458    0.9244
   10      0.1381     0.1926     0.9688    0.9489
   20      0.0808     0.1343     0.9814    0.9644
   30      0.0548     0.1174     0.9903    0.9667
   40      0.0617     0.1177     0.9844    0.9689

AdamW, learning rate 0.003
epoch  train loss  test loss  train acc  test acc
    0      2.3178     2.3158     0.1188    0.1244
    1      1.6723     1.6747     0.5761    0.5733
    2      1.1601     1.1695     0.7728    0.7667
    5      0.4256     0.4538     0.9310    0.9156
   10      0.1961     0.2341     0.9614    0.9467
   20      0.1004     0.1505     0.9814    0.9622
   30      0.0652     0.1268     0.9896    0.9667
   40      0.0429     0.1047     0.9955    0.9711
```

What to notice:

- **The gradient check agrees to $10^{-9}$** for a ReLU network and a GELU network, on 8 real images. A wrong backward pass is off in the first or second digit.
- **The loss before training is 2.3178 on the training images**, close to $\ln 10 = 2.3026$ for this seed; section 3 shows it is not always so close.
- **Both optimisers reach about 97% test accuracy** (96.9% and 97.1%). The training loss ends well below the test loss (0.062 against 0.118 for SGD): the network has seen the training images and has not seen the test images.
- **SGD's own curve is not smooth.** Its training loss is 0.0548 at epoch 30 and 0.0617 at epoch 40: at a learning rate of 0.3 the last steps landed on a small bounce. The same run at 0.1 would be quieter and slower; the lab of section 1.5 shows the trade.

---

## 2. The Mathematics: What Each Layer Computes

### 2.1 The Dense Layer

For a batch $X \in \mathbb{R}^{B \times n_\text{in}}$ the layer computes $Z = XW + b$, with $W \in \mathbb{R}^{n_\text{in} \times n_\text{out}}$ and the row $b$ added to every row of the product. Let $\delta = \partial \mathcal{L} / \partial Z$ be the gradient that arrives from above, one row per image. Entry $(i, k)$ of $Z$ is $Z_{ik} = \sum_m X_{im} W_{mk} + b_k$, so

$$\frac{\partial Z_{ik}}{\partial W_{jk}} = X_{ij}, \qquad \frac{\partial Z_{ik}}{\partial b_k} = 1, \qquad \frac{\partial Z_{ik}}{\partial X_{ij}} = W_{jk}.$$

A weight $W_{jk}$ is used by every image in the batch, so, as in module 08, its gradient is the sum over the images of what each image sends it, and the sums are matrix products:

$$\frac{\partial \mathcal{L}}{\partial W_{jk}} = \sum_{i=1}^{B} X_{ij}\, \delta_{ik} \;\Rightarrow\; dW = X^\top \delta, \qquad db = \sum_{i=1}^{B} \delta_{i,:}, \qquad dX = \delta\, W^\top.$$

Check the shapes: $X^\top$ is $n_\text{in} \times B$ and $\delta$ is $B \times n_\text{out}$, so $dW$ is $n_\text{in} \times n_\text{out}$, the shape of $W$. A product whose shape does not match the parameter is the quickest way to see that a formula is wrong. Nothing in these formulas depends on how many layers surround this one: each layer needs only $\delta$ from above and what it stored in the forward pass.

### 2.2 Why the Initial Scale Matters: He Initialisation

Follow the *second moment* $E[a^2]$ of the activations through one ReLU layer, since that is the quantity the table of section 1.4 measured. A unit computes $z = \sum_{j=1}^{n_\text{in}} w_j x_j$. If the weights have mean zero and are independent of the inputs, then $\mathrm{Var}(z) = n_\text{in}\, \mathrm{Var}(w)\, E[x^2]$. The pre-activation $z$ is symmetric around 0, so the ReLU $a = \max(0, z)$ keeps half of its squared size on average, $E[a^2] = \tfrac12 \mathrm{Var}(z)$. Together:

$$E[a^2] = \frac{n_\text{in}}{2}\, \mathrm{Var}(w)\; E[x^2].$$

For the second moment to stay the same from layer to layer, the factor must be 1, and $\mathrm{Var}(w) = 2 / n_\text{in}$. That is **He (Kaiming) initialisation**, $w \sim \mathcal{N}(0, 2/n_\text{in})$, from He et al., "Delving Deep into Rectifiers". With $\mathrm{Var}(w) = 1/n_\text{in}$ the factor is $\tfrac12$ per layer, which is the measured $1/\sqrt 2$ in the size of the activations. **Xavier (Glorot) initialisation**, $\mathrm{Var}(w) = 2/(n_\text{in} + n_\text{out})$, averages the fan-in and the fan-out so that the gradient going backwards is also kept steady, for roughly linear units such as tanh; and the "small" initialisation of older code is a fixed 0.01. The biases start at zero. Zero is the one thing the *weights* must not start at, for a reason that has nothing to do with scale: units that start identical receive identical gradients and stay identical (section 3).

### 2.3 Activations: ReLU and GELU

The ReLU is $\max(0, x)$ with derivative $\mathbf{1}(x > 0)$ (taken as 0 at $x = 0$). The GELU of Hendrycks and Gimpel weights an input by the probability that a standard normal variable is below it, $\mathrm{GELU}(x) = x\,\Phi(x)$, and the usual tanh approximation is

$$\mathrm{GELU}(x) \approx \tfrac12 x \Bigl(1 + \tanh u\Bigr), \qquad u = \sqrt{2/\pi}\,\bigl(x + 0.044715\,x^3\bigr).$$

Its derivative, from the product rule and the chain rule, is $\tfrac12 (1 + \tanh u) + \tfrac12 x (1 - \tanh^2 u)\sqrt{2/\pi}\,(1 + 3 \cdot 0.044715\,x^2)$, which is what `GELU.backward` computes, reusing the stored $\tanh u$. The gradient check of section 1.6 passes for both activations. A check on a ReLU can fail without a bug when a pre-activation lies within the nudge of 0, because the two nudged evaluations are on different sides of the kink: at $x = 10^{-7}$ with a nudge of $10^{-6}$ the central difference of $\max(0, x)$ is 0.55, the slope used by the backward pass is 1.

### 2.4 Softmax Cross-Entropy and Its Gradient

For one image with logits $z$ and label $y$, the loss is $-\ln p_y = \ln \sum_j e^{z_j} - z_y$. Differentiate with respect to the logit $z_k$: the first term gives $e^{z_k} / \sum_j e^{z_j} = p_k$, and the second gives $-1$ if $k = y$ and 0 otherwise. So

$$\frac{\partial (-\ln p_y)}{\partial z_k} = p_k - \mathbf{1}(k = y),$$

with no logarithm and no division left to go wrong, and with every entry between −1 and 1. The loss of a batch is the mean over its $B$ images, so every row is divided by $B$: $dZ = (P - Y)/B$. Section 5 shows what forgetting that division costs. The stable computation of section 1.3 applies to both numbers: the loss is $m + \ln \sum_j e^{z_j - m} - z_y$ with $m = \max_j z_j$, and the probabilities in the gradient come from the shifted logits.

### 2.5 Optimisers: SGD, Momentum and AdamW

**SGD** moves each parameter against its gradient, $p \leftarrow p - \eta g$. **Momentum** keeps a running velocity, $v \leftarrow \beta v + g$ and $p \leftarrow p - \eta v$. If the gradient has the same value $g$ at every step, $v$ converges to $g / (1 - \beta)$, so with $\beta = 0.9$ the effective step along a consistent direction is ten times larger; where the gradient changes sign the terms cancel.

**Adam** keeps two running averages per parameter, one of the gradient and one of its square:

$$m \leftarrow \beta_1 m + (1 - \beta_1) g, \qquad v \leftarrow \beta_2 v + (1 - \beta_2) g^2.$$

Both start at 0, so early on they are too small, and $\hat m = m / (1 - \beta_1^t)$ and $\hat v = v / (1 - \beta_2^t)$ correct that. The step is $\eta\, \hat m / (\sqrt{\hat v} + \epsilon)$. On the first step $\hat m = g$ and $\hat v = g^2$, so every parameter moves by about $\eta$ whatever the size of its gradient. **AdamW** differs from Adam with L2 regularisation in one place. The paper by Loshchilov and Hutter says it in its abstract: "L2 regularization and weight decay regularization are equivalent for standard stochastic gradient descent ... but this is not the case for adaptive gradient algorithms, such as Adam". Adding $\lambda p$ to the gradient sends it through the division by $\sqrt{\hat v}$, so weights with large gradients are decayed less. AdamW shrinks the weight directly, $p \leftarrow p (1 - \eta \lambda)$, before the Adam step; the PyTorch documentation puts it as an algorithm "where weight decay does not accumulate in the momentum nor variance". Exercise 4 measures the difference.

The three optimisers on the network of section 1.6, with the first-epoch behaviour on the left of the chart and the end on the right:

![Top: training loss on a log scale over 40 epochs for SGD with learning rate 0.3, SGD with momentum 0.9 and learning rate 0.1, and AdamW with learning rate 0.003. Momentum falls to 0.007, AdamW to 0.043 and SGD to 0.06. Bottom: test accuracy, which ends between 96.9% and 97.3% for all three.](images/three-optimisers.svg)

*Same network, same start, same order of the data. The program that draws it prints (training loss, test accuracy) at epoch 40: SGD (0.0617, 0.9689), momentum (0.0072, 0.9733), AdamW (0.0429, 0.9711).*

The curves differ a lot and the final test accuracies hardly at all, with 450 test images a difference of 0.4 points is 2 images. What the optimiser changes here is how quickly and how smoothly the run gets there, and how sensitive it is to the learning rate.

---

## 3. A Real Case Study: The Checks of a Careful Practitioner

Section 1.6 trained a network and everything looked fine. This section does what the recipe asks before trusting a run, and then breaks the network in the most common ways. Workflow 1 runs the two checks of the introduction. Workflow 2 asks whether the framework agrees with PyTorch. Workflow 3 trains the same network from five different starting points.

### Workflow 1: The Loss at Initialisation, and One Batch to Memorise (Python 3.13, NumPy 2.5.5)

```python
"""Two checks to make before trusting a training run: the loss before training, and whether the network can memorise 16 images."""
import numpy as np
from mlp import Dense, ReLU, Sequential, SGD, SoftmaxCrossEntropy, evaluate, load_data, train

x_train, x_test, y_train, y_test = load_data()
loss_fn = SoftmaxCrossEntropy()

# 1. The loss at initialisation, over 20 different random starts. ln(10) = 2.3026 is what a network gets by giving every digit probability 1/10.
print("loss before training, 20 random starts of each network (He initialisation everywhere)")
print("hidden   mean   smallest  largest   mean with the last layer's weights 100 times smaller")
for hidden in (2, 8, 32, 128):
    plain, scaled = [], []
    for seed in range(20):
        rng = np.random.default_rng(seed)
        net = Sequential([Dense(64, hidden, rng), ReLU(), Dense(hidden, 10, rng)])
        plain.append(evaluate(net, loss_fn, x_train, y_train)[0])
        net.layers[-1].W *= 0.01
        scaled.append(evaluate(net, loss_fn, x_train, y_train)[0])
    print(f"{hidden:6d}  {np.mean(plain):.4f}  {min(plain):.4f}  {max(plain):.4f}   {np.mean(scaled):.4f}")

# Why it is above ln(10): random logits with variance v make the loss about ln(10) + 0.45 v (second-order expansion of log-sum-exp, 0.45 = (1 - 1/10) / 2).
excess, predicted = [], []
for seed in range(20):
    rng = np.random.default_rng(seed)
    net = Sequential([Dense(64, 32, rng), ReLU(), Dense(32, 10, rng)])
    logits = net.forward(x_train)
    excess.append(evaluate(net, loss_fn, x_train, y_train)[0] - np.log(10))
    predicted.append(0.45 * logits.var(axis=1).mean())
print(f"\n64-32-10, 20 starts: mean loss above ln(10) is {np.mean(excess):.3f}; 0.45 times the variance of the ten logits of an image predicts {np.mean(predicted):.3f}")

# 2. Memorise one small batch: 16 training images, no other data. If the loss cannot reach zero here, something is broken.
rng = np.random.default_rng(0)
net = Sequential([Dense(64, 32, rng), ReLU(), Dense(32, 10, rng)])
opt = SGD(net.params(), lr=0.3)
x16, y16 = x_train[:16], y_train[:16]
print("\nsixteen images only: steps of full-batch gradient descent")
for step in range(0, 201):
    loss = loss_fn.forward(net.forward(x16), y16)
    if step in (0, 10, 25, 50, 100, 200):
        accuracy = float((net.forward(x16).argmax(axis=1) == y16).mean())
        print(f"  step {step:3d}: loss {loss:.5f}, accuracy on these 16 images {accuracy:.3f}")
    net.backward(loss_fn.backward())
    opt.step()
```

**Observed Output:**

```text
loss before training, 20 random starts of each network (He initialisation everywhere)
hidden   mean   smallest  largest   mean with the last layer's weights 100 times smaller
     2  2.4891  2.3026  3.4754   2.3025
     8  2.4911  2.2707  2.6992   2.3028
    32  2.5152  2.3178  2.7422   2.3024
   128  2.4964  2.3557  2.7473   2.3025

64-32-10, 20 starts: mean loss above ln(10) is 0.213; 0.45 times the variance of the ten logits of an image predicts 0.213

sixteen images only: steps of full-batch gradient descent
  step   0: loss 2.29772, accuracy on these 16 images 0.125
  step  10: loss 0.91496, accuracy on these 16 images 0.812
  step  25: loss 0.26088, accuracy on these 16 images 1.000
  step  50: loss 0.07295, accuracy on these 16 images 1.000
  step 100: loss 0.02306, accuracy on these 16 images 1.000
  step 200: loss 0.00842, accuracy on these 16 images 1.000
```

What to notice:

- **The loss before training is not $\ln 10$.** Averaged over 20 starts, a 64-32-10 network scores 2.5152, with single starts from 2.32 to 2.74; the other widths are alike, with means from 2.49 to 2.50. The recipe says a correctly initialised final layer should give $-\log(1/n_\text{classes})$, 2.3026 here; this network has not been initialised that way.
- **The excess is the spread of the logits.** Random logits with variance $v$ raise the loss by about $0.45\,v$ ($0.45 = (1 - 1/10)/2$, the second-order expansion of the log-sum-exp). The measured excess, 0.213, equals the prediction, 0.213.
- **Scaling the last layer's weights down by 100 gives 2.3025** at every width. The He scale is right for the hidden layers, where the next layer is a ReLU, and too big for the output, where a softmax follows and no signal needs to be kept alive.
- **Sixteen images are memorised:** 100% accuracy by step 25 and a loss of 0.008 at step 200. Had it stayed near 2.3 here, the network or the loss would have a bug that no amount of data would fix.

### Workflow 2: Does the Framework Agree with PyTorch? (PyTorch 2.16)

```python
"""The same network in our framework and in PyTorch, from the same weights: do the loss, the gradients and five optimiser steps agree?"""
import numpy as np
import torch
from mlp import AdamW, Dense, ReLU, SGD, Sequential, SoftmaxCrossEntropy, load_data

x_train, x_test, y_train, y_test = load_data()
x, y = x_train[:64], y_train[:64]


def pair(seed=0, hidden=32):
    rng = np.random.default_rng(seed)
    ours = Sequential([Dense(64, hidden, rng), ReLU(), Dense(hidden, 10, rng)])
    theirs = torch.nn.Sequential(torch.nn.Linear(64, hidden), torch.nn.ReLU(), torch.nn.Linear(hidden, 10)).double()
    with torch.no_grad():
        for mine, layer in ((ours.layers[0], theirs[0]), (ours.layers[2], theirs[2])):
            layer.weight.copy_(torch.from_numpy(mine.W.T.copy()))             # PyTorch stores the weights as (out, in)
            layer.bias.copy_(torch.from_numpy(mine.b.copy()))
    return ours, theirs


def torch_loss(net):
    return torch.nn.functional.cross_entropy(net(torch.from_numpy(x)), torch.from_numpy(y))


# 1. One forward and backward pass.
ours, theirs = pair()
loss_fn = SoftmaxCrossEntropy()
loss = loss_fn.forward(ours.forward(x), y)
ours.backward(loss_fn.backward())
t_loss = torch_loss(theirs)
t_loss.backward()
print(f"loss: ours {loss:.15f}, torch {t_loss.item():.15f}, difference {abs(loss - t_loss.item()):.1e}")
worst = max(np.abs(mine.dW - layer.weight.grad.numpy().T).max() for mine, layer in ((ours.layers[0], theirs[0]), (ours.layers[2], theirs[2])))
print(f"largest difference between the weight gradients: {worst:.1e}")

# 2. Five optimiser steps, each on the same batch, for SGD with momentum and for AdamW.
for name, make_ours, make_theirs in (
    ("SGD, lr 0.1, momentum 0.9", lambda p: SGD(p, lr=0.1, momentum=0.9), lambda p: torch.optim.SGD(p, lr=0.1, momentum=0.9)),
    ("AdamW, lr 0.003, weight decay 0.01", lambda p: AdamW(p, lr=0.003, weight_decay=0.01), lambda p: torch.optim.AdamW(p, lr=0.003, weight_decay=0.01)),
):
    ours, theirs = pair()
    opt_ours, opt_theirs = make_ours(ours.params()), make_theirs(theirs.parameters())
    for _ in range(5):
        loss_fn.forward(ours.forward(x), y)
        ours.backward(loss_fn.backward())
        opt_ours.step()
        opt_theirs.zero_grad()
        torch_loss(theirs).backward()
        opt_theirs.step()
    gap = max(np.abs(mine.W - layer.weight.detach().numpy().T).max() for mine, layer in ((ours.layers[0], theirs[0]), (ours.layers[2], theirs[2])))
    print(f"{name}: largest weight difference after 5 steps {gap:.1e}")
```

**Observed Output:**

```text
loss: ours 2.250165471765221, torch 2.250165471765220, difference 4.4e-16
largest difference between the weight gradients: 2.8e-17
SGD, lr 0.1, momentum 0.9: largest weight difference after 5 steps 5.6e-17
AdamW, lr 0.003, weight decay 0.01: largest weight difference after 5 steps 5.6e-17
```

What to notice:

- **The loss agrees to $4 \times 10^{-16}$ and the gradients to $3 \times 10^{-17}$.** Same weights, same batch, in float64. The only difference between the programs is who wrote the backward pass.
- **Five steps of SGD with momentum and of AdamW leave the weights equal to $6 \times 10^{-17}$.** The momentum and AdamW formulas of section 2.5, including the bias correction and the decay applied to the weight, are the ones PyTorch implements.

### Workflow 3: Five Starting Points for the Same Network

```python
"""What a bad start costs: the same 64-32-10 network, trained the same way, from five different initial weights."""
import numpy as np
from mlp import Dense, ReLU, SGD, Sequential, SoftmaxCrossEntropy, evaluate, load_data

x_train, x_test, y_train, y_test = load_data()
loss_fn = SoftmaxCrossEntropy()


def make(init, seed=0):
    rng = np.random.default_rng(seed)
    if init == "constant 0.5":
        net = Sequential([Dense(64, 32, rng, "zero"), ReLU(), Dense(32, 10, rng, "zero")])
        for layer in (net.layers[0], net.layers[2]):
            layer.W[:] = 0.5
        return net
    return Sequential([Dense(64, 32, rng, init), ReLU(), Dense(32, 10, rng, init)])


print(f"{'start':<14}{'gradient of layer 1':>20}{'test acc, 30 epochs':>22}{'distinct hidden units':>24}")
for init in ("zero", "constant 0.5", "small", "xavier", "he"):
    net = make(init)
    first = None
    rng = np.random.default_rng(1)
    opt = SGD(net.params(), lr=0.1)
    for epoch in range(30):
        order = rng.permutation(len(x_train))
        for start in range(0, len(order), 64):
            idx = order[start:start + 64]
            loss_fn.forward(net.forward(x_train[idx]), y_train[idx])
            net.backward(loss_fn.backward())
            if first is None:
                first = float(np.linalg.norm(net.layers[0].dW))        # the gradient of the first layer at the very first step
            opt.step()
    W1 = net.layers[0].W
    distinct = len({tuple(np.round(W1[:, k], 8)) for k in range(32)})      # columns of W1 are the incoming weights of each hidden unit
    acc = evaluate(net, loss_fn, x_test, y_test)[1]
    print(f"{init:<14}{first:>20.2e}{acc:>22.3f}{distinct:>24d}")
```

**Observed Output:**

```text
start          gradient of layer 1   test acc, 30 epochs   distinct hidden units
zero                      0.00e+00                 0.102                       1
constant 0.5              2.07e-15                 0.227                       1
small                     2.80e-02                 0.947                      32
xavier                    6.54e-01                 0.962                      32
he                        7.88e-01                 0.960                      32
```

![Training loss over 30 epochs from five starting points. From all-zero weights the loss stays at ln 10 = 2.30. From all-0.5 weights it first jumps above 5 (peak 14.5) and ends near 2.0. From small random weights, Xavier and He it falls towards 0.2 or less.](images/five-starts.svg)

*The dashed line is $\ln 10$, the loss of a network that gives all ten digits the same probability.*

What to notice:

- **All zeros: the first layer's gradient is exactly 0, and the test accuracy is 10.2%.** The hidden units output ReLU(0) = 0 and the output weights are 0, so no gradient reaches the hidden layer, and none reaches the output weights either. After 30 epochs only the output biases had moved, and the network gave one answer for every image. The 32 hidden units are 1 distinct unit.
- **All 0.5: the gradient of the first layer is about $10^{-15}$**, rounding error around an exact zero (every row of $dZ$ adds to 0 and every output unit has the same weight from each hidden unit). The loss jumps to 14.5 and the test accuracy ends at 22.7%. Again 1 distinct hidden unit: every hidden unit received the same gradient at every step, so they stayed copies of each other. What is learned is learned by the output layer and one shared hidden unit.
- **Small random weights (0.01) work here, only slower:** 94.7% against 96.2% (Xavier) and 96.0% (He). This is a two-layer network. In ten layers the signal of section 1.4 would be gone before it reached the output, and 0.01 would be as bad as zero.

---

## 4. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **LayerNorm backward.** For $y_j = \gamma_j \hat x_j + \beta_j$ with $\hat x_j = (x_j - \mu)/\sqrt{\sigma^2 + \epsilon}$ over a row of $D$ features, derive $\partial \mathcal{L} / \partial x$ from $\delta = \gamma \odot \partial \mathcal{L}/\partial y$ and check it numerically.
2. **Constant initialisation.** All weights of the first layer start at the same constant $c \neq 0$. Prove that the hidden units stay identical, and say what the measured accuracy of section 3 tells you.
3. **The step of a finite difference.** Why is $\epsilon = 10^{-15}$ a bad nudge for a central difference in float64, and what is a good one? Measure it.
4. **L2 against decoupled decay.** A weight starts at 1.0 with a loss gradient that flips sign every step (no net push, only noise) of size 0.1, 1 or 10, with learning rate 0.001, decay 0.1 and 2,000 steps. Where does it end under Adam with L2 and under AdamW?
5. **Sizing.** Count the parameters and the multiply-adds per image of a 784-128-10 and a 784-512-512-10 network, and size one epoch of the second on 60,000 images and its memory with AdamW.

<details><summary>Answers</summary>

1. With $\hat x_j = (x_j - \mu)/s$, $s = \sqrt{\sigma^2 + \epsilon}$, the output depends on $x_j$ directly, through $\mu$ and through $\sigma^2$. The chain rule gives $\partial \mathcal{L}/\partial x_j = \tfrac1s \bigl[\delta_j - \tfrac1D \sum_k \delta_k - \tfrac1D \hat x_j \sum_k \delta_k \hat x_k\bigr]$. The mean path subtracts the average of $\delta$, and the variance path subtracts the part of $\delta$ along $\hat x$. In vector form, $dx = \dfrac{D\,\delta - \sum \delta - \hat x \sum(\delta\,\hat x)}{D\, s}$, and also $d\gamma = \sum_{\text{rows}} dy \odot \hat x$ and $d\beta = \sum_{\text{rows}} dy$. No $D \times D$ Jacobian is built. The program checks it on 4 rows of 6 features:

   ```python
   """Exercise 1: the LayerNorm backward formula against central differences."""
   import numpy as np

   rng = np.random.default_rng(0)
   B, D, eps = 4, 6, 1e-5
   x = rng.standard_normal((B, D))
   gamma, beta = rng.standard_normal(D), rng.standard_normal(D)
   w = rng.standard_normal((B, D))                      # a fixed weighting of the outputs, so the loss is a scalar: L = sum(w * y)


   def forward(x):
       mu = x.mean(axis=1, keepdims=True)
       var = x.var(axis=1, keepdims=True)
       xhat = (x - mu) / np.sqrt(var + eps)
       return gamma * xhat + beta, xhat, var


   y, xhat, var = forward(x)
   delta = w * gamma                                    # dL/dy times gamma
   dx = (D * delta - delta.sum(axis=1, keepdims=True) - xhat * (delta * xhat).sum(axis=1, keepdims=True)) / (D * np.sqrt(var + eps))

   numeric = np.zeros_like(x)
   h = 1e-6
   for i in np.ndindex(x.shape):
       old = x[i]
       x[i] = old + h
       up = (w * forward(x)[0]).sum()
       x[i] = old - h
       down = (w * forward(x)[0]).sum()
       x[i] = old
       numeric[i] = (up - down) / (2 * h)
   print(f"largest difference between the formula and central differences, {B * D} inputs: {np.abs(dx - numeric).max():.1e}")
   print(f"each row of dx adds up to {np.abs(dx.sum(axis=1)).max():.1e}: shifting a whole row by a constant changes nothing, so the gradient has no component along the ones vector")
   ```

   **Observed output:**

   ```text
   largest difference between the formula and central differences, 24 inputs: 1.2e-09
   each row of dx adds up to 6.5e-16: shifting a whole row by a constant changes nothing, so the gradient has no component along the ones vector
   ```

   The gradient adds up to zero over the row, as it must: shifting the whole row changes $\mu$ and nothing else. The independent challenge below turns this into a layer.
2. Hidden unit $k$ has $z_k = c \sum_j x_j$, the same for every $k$, so $a_1 = \dots = a_{32}$. In the output layer every hidden unit then has the same row of weights (all constants at the start, and updated by $a^\top dZ_2$, the same for each row), so $dA_1 = dZ_2 W_2^\top$ has equal columns, and so does $dW_1 = X^\top dZ_1$. By induction the 32 columns of $W_1$ are equal after every step. Section 3 measured it: 1 distinct unit of 32 after 30 epochs, and 22.7% test accuracy, far below the 96% of the random starts. The same argument holds for any equal start, which is why initial weights must differ.
3. The central difference has a truncation error of order $\epsilon^2$ and a rounding error of order $\epsilon_\text{mach} |f| / \epsilon$, because the two function values are nearly equal. The sum is smallest where the two balance, near $\epsilon \approx \epsilon_\text{mach}^{1/3}$, about $6 \times 10^{-6}$ in float64. Measured on $f(x) = e^{\sin 3x}$ at $x = 0.7$:

   ```python
   """Exercise 3: the error of a central difference as the step eps shrinks, for f(x) = exp(sin(3x)) at x = 0.7, whose derivative 3 cos(3x) exp(sin(3x)) is known exactly."""
   import math

   x = 0.7
   exact = 3 * math.cos(3 * x) * math.exp(math.sin(3 * x))
   f = lambda t: math.exp(math.sin(3 * t))
   print("   eps        central difference error")
   best = None
   for k in range(1, 16):
       eps = 10.0 ** -k
       error = abs((f(x + eps) - f(x - eps)) / (2 * eps) - exact)
       best = min(best or (error, eps), (error, eps))
       print(f"  1e-{k:<2d}      {error:.2e}")
   print(f"smallest error {best[0]:.1e} at eps = {best[1]:.0e}; the machine epsilon of a float64 is {2.0 ** -52:.2e} and its cube root is {(2.0 ** -52) ** (1 / 3):.1e}")
   ```

   **Observed output:**

   ```text
      eps        central difference error
     1e-1       1.75e-01
     1e-2       1.80e-03
     1e-3       1.80e-05
     1e-4       1.80e-07
     1e-5       1.79e-09
     1e-6       1.38e-10
     1e-7       2.75e-09
     1e-8       3.91e-09
     1e-9       1.83e-08
     1e-10      1.35e-06
     1e-11      8.01e-06
     1e-12      1.41e-04
     1e-13      2.36e-03
     1e-14      6.52e-03
     1e-15      3.79e-02
   smallest error 1.4e-10 at eps = 1e-06; the machine epsilon of a float64 is 2.22e-16 and its cube root is 6.1e-06
   ```

   The error falls like $\epsilon^2$ to a minimum of 1.4e-10 at $10^{-6}$, then rises like $1/\epsilon$ to 4e-2 at $10^{-15}$, where nearly every digit has cancelled.
4. Adam divides the gradient, decay term included, by $\sqrt{\hat v}$. With loss gradients of size $G$ the decay term $\lambda p$ is divided by about $G$, so the weight decays at a rate proportional to $1/G$. AdamW decays by the factor $1 - \eta\lambda$ per step whatever $G$ is.

   ```python
   """Exercise 4: weight decay put into the gradient of Adam (L2) against AdamW's decay of the weight itself."""
   import numpy as np

   lr, decay, steps = 0.001, 0.1, 2000


   def run(loss_gradient_size, decoupled):
       p, m, v = 1.0, 0.0, 0.0
       for t in range(1, steps + 1):
           g = loss_gradient_size * (1.0 if t % 2 else -1.0)           # a loss gradient that flips sign: no net push on the weight, only noise
           if decoupled:
               p *= 1.0 - lr * decay                                    # AdamW: shrink the weight directly
           else:
               g += decay * p                                           # Adam with L2: add decay * p to the gradient, then let Adam rescale it
           m = 0.9 * m + 0.1 * g
           v = 0.999 * v + 0.001 * g * g
           p -= lr * (m / (1 - 0.9 ** t)) / (np.sqrt(v / (1 - 0.999 ** t)) + 1e-8)
       return p


   print(f"a weight that starts at 1.0, after {steps} steps with lr {lr} and decay {decay}; no pull from the loss except noise of size g")
   print(f"  {'size of the loss gradient':<28}{'Adam with L2':>14}{'AdamW':>10}")
   for size in (0.1, 1.0, 10.0):
       print(f"  {size:<28}{run(size, False):>14.3f}{run(size, True):>10.3f}")
   print(f"decaying alone for {steps} steps would leave {(1 - lr * decay) ** steps:.3f}")
   ```

   **Observed output:**

   ```text
   a weight that starts at 1.0, after 2000 steps with lr 0.001 and decay 0.1; no pull from the loss except noise of size g
     size of the loss gradient     Adam with L2     AdamW
     0.1                                  0.190     0.817
     1.0                                  0.818     0.817
     10.0                                 0.978     0.817
   decaying alone for 2000 steps would leave 0.819
   ```

   Under AdamW all three weights end at 0.817, which is the decay alone, $(1 - 0.0001)^{2000} = 0.819$ (plus the noise). With L2 inside Adam the weight with gradients of size 10 has hardly decayed (0.978) and the one with 0.1 has decayed far too much (0.190). That unequal decay is the point of the paper.
5. Parameters and multiply-adds per image, then the size of an epoch of the larger network with the rates measured in section 1.2:

   ```python
   """Parameters, multiply-adds and memory of fully connected networks (standard library only)."""


   def count(sizes):
       params = sum(a * b + b for a, b in zip(sizes, sizes[1:]))
       macs = sum(a * b for a, b in zip(sizes, sizes[1:]))
       return params, macs


   for sizes in ([64, 32, 10], [784, 128, 10], [784, 512, 512, 10]):
       params, macs = count(sizes)
       print(f"{'-'.join(map(str, sizes)):<16} parameters {params:>9,}   multiply-adds per image, forward {macs:>9,}   difference {params - macs:>5,} (the biases)")

   params, macs = count([784, 512, 512, 10])
   images = 60000
   print()
   print(f"784-512-512-10, one epoch over {images:,} images: about 3 forward passes of multiply-adds = {3 * macs * images:,}")
   print(f"   at 17.4 million per second (three Python loops, the rate measured in section 1.2): {3 * macs * images / 17.4e6 / 3600:.1f} hours")
   print(f"   at 14,094 million per second (NumPy, the same measurement): {3 * macs * images / 14094e6:.1f} seconds")
   print(f"one training step on a batch of 64: {3 * macs * 64:,} multiply-adds, {3 * macs * 64 / 14094e6 * 1000:.1f} ms at the NumPy rate")
   print(f"float32 memory: weights {params * 4 / 1e6:.2f} MB; weights + gradients + AdamW's m and v {4 * params * 4 / 1e6:.2f} MB")
   ```

   **Observed output:**

   ```text
   64-32-10         parameters     2,410   multiply-adds per image, forward     2,368   difference    42 (the biases)
   784-128-10       parameters   101,770   multiply-adds per image, forward   101,632   difference   138 (the biases)
   784-512-512-10   parameters   669,706   multiply-adds per image, forward   668,672   difference 1,034 (the biases)

   784-512-512-10, one epoch over 60,000 images: about 3 forward passes of multiply-adds = 120,360,960,000
      at 17.4 million per second (three Python loops, the rate measured in section 1.2): 1.9 hours
      at 14,094 million per second (NumPy, the same measurement): 8.5 seconds
   one training step on a batch of 64: 128,385,024 multiply-adds, 9.1 ms at the NumPy rate
   float32 memory: weights 2.68 MB; weights + gradients + AdamW's m and v 10.72 MB
   ```

   The multiply-adds are the parameters minus the biases. One epoch is about three forward passes per image: 1.9 hours in loops, 8.5 seconds in NumPy. AdamW keeps four copies of every parameter (weight, gradient, `m`, `v`): 10.72 MB in float32.

</details>

### Independent Challenge

Add a `LayerNorm` layer to the framework: normalise each image's features (the rows), then scale and shift with a learned $\gamma$ and $\beta$, using the formula of Exercise 1. Gradient-check it, put it between the first dense layer and the ReLU, and compare with the network without it on five seeds (the start and the shuffling change with the seed).

<details><summary>Solution</summary>

```python
"""Independent challenge: a LayerNorm layer for the framework (saved as mlp.py), checked against central differences and then used."""
import numpy as np
from mlp import Dense, ReLU, SGD, Sequential, SoftmaxCrossEntropy, evaluate, gradient_check, load_data


class LayerNorm:
    def __init__(self, features, eps=1e-5):
        self.eps = eps
        self.gamma, self.beta = np.ones(features), np.zeros(features)
        self.dgamma, self.dbeta = np.zeros(features), np.zeros(features)

    def forward(self, x):
        mean = x.mean(axis=1, keepdims=True)
        self.s = np.sqrt(x.var(axis=1, keepdims=True) + self.eps)      # one spread per row: each image is normalised on its own
        self.xhat = (x - mean) / self.s
        return self.gamma * self.xhat + self.beta

    def backward(self, dy):
        self.dgamma[:] = (dy * self.xhat).sum(axis=0)                   # the scale and shift are shared by the rows, so their gradients add up
        self.dbeta[:] = dy.sum(axis=0)
        delta = dy * self.gamma
        d = delta.shape[1]
        return (d * delta - delta.sum(axis=1, keepdims=True) - self.xhat * (delta * self.xhat).sum(axis=1, keepdims=True)) / (d * self.s)

    def params(self):
        return [(self.gamma, self.dgamma), (self.beta, self.dbeta)]


x_train, x_test, y_train, y_test = load_data()
loss_fn = SoftmaxCrossEntropy()
rng = np.random.default_rng(0)
checked = Sequential([Dense(64, 12, rng), LayerNorm(12), ReLU(), Dense(12, 10, rng)])
checked.layers[1].gamma[:] = rng.uniform(0.5, 1.5, 12)                  # a scale and shift that are not 1 and 0, so the check means something
checked.layers[1].beta[:] = rng.uniform(-0.5, 0.5, 12)
print(f"gradient check, 64-12-LayerNorm-ReLU-10: largest relative error {gradient_check(checked, loss_fn, x_train[:8], y_train[:8]):.1e}")

print("\n64-32-10, SGD with learning rate 0.3, 40 epochs, mini-batches of 64; test accuracy after epoch 40 for five seeds (each seed changes the start and the shuffling)")
for name, normalise in (("without LayerNorm", False), ("with LayerNorm", True)):
    finals = []
    for seed in range(5):
        rng = np.random.default_rng(seed)
        layers = [Dense(64, 32, rng)] + ([LayerNorm(32)] if normalise else []) + [ReLU(), Dense(32, 10, rng)]
        net = Sequential(layers)
        opt = SGD(net.params(), lr=0.3)
        for epoch in range(40):
            order = rng.permutation(len(x_train))
            for start in range(0, len(order), 64):
                idx = order[start:start + 64]
                loss_fn.forward(net.forward(x_train[idx]), y_train[idx])
                net.backward(loss_fn.backward())
                opt.step()
        finals.append(evaluate(net, loss_fn, x_test, y_test)[1])
    print(f"  {name:<18} mean {np.mean(finals):.3f}, smallest {min(finals):.3f}, largest {max(finals):.3f}")
```

**Observed Output:**

```text
gradient check, 64-12-LayerNorm-ReLU-10: largest relative error 5.6e-10

64-32-10, SGD with learning rate 0.3, 40 epochs, mini-batches of 64; test accuracy after epoch 40 for five seeds (each seed changes the start and the shuffling)
  without LayerNorm  mean 0.904, smallest 0.627, largest 0.978
  with LayerNorm     mean 0.952, smallest 0.860, largest 0.978
```

The gradient check agrees to $6 \times 10^{-10}$ with a scale and shift that are not 1 and 0 (with $\gamma = 1$ and $\beta = 0$ a mistake in $d\gamma$ would not show). At learning rate 0.3 plain SGD is on the edge of stability: over the five seeds its final test accuracy ranged from 62.7% to 97.8%, because the last epoch can land on a bounce. With the layer it ranged from 86.0% to 97.8%, and the mean was 95.2% against 90.4%. Five seeds are not enough to claim that LayerNorm is better in general; they do say it made this configuration steadier, and that a single run of this setting could land anywhere in a range of 35 points.

</details>

---

## 5. Common Mistakes and Troubleshooting

### Mistake 1: Replacing a Gradient Buffer Instead of Filling It

Writing `self.dW = self.x.T @ dz` in `backward` creates a new array and rebinds the name. The optimiser was built from the list of (parameter, gradient) pairs and still holds the old array, which nobody writes to. The loop runs, the loss is computed, and nothing is learned. Measured by the program under Mistake 2: after one epoch no weight had changed at all (largest change 0.0000) and the test accuracy was that of the random start. Fill the buffers in place, `self.dW[:] = ...`.

### Mistake 2: Not Dividing the Loss Gradient by the Batch Size

The loss is a mean, so its gradient carries the factor $1/B$. Without it the gradient is that of a sum and the learning rate that suited the mean is $B$ times too large. Measured below with $B = 64$ at learning rate 0.3: one weight moved by 2,156, and the test accuracy was 10%.

```python
"""Two mistakes from section 5, measured on the digits: a gradient buffer that is replaced instead of filled, and a loss gradient that is not divided by the batch size."""
import numpy as np
from mlp import Dense, ReLU, SGD, Sequential, SoftmaxCrossEntropy, evaluate, load_data

x_train, x_test, y_train, y_test = load_data()
loss_fn = SoftmaxCrossEntropy()


class BrokenDense(Dense):
    def backward(self, dz):
        self.dW = self.x.T @ dz                      # a NEW array: the optimiser still holds the old one
        self.db = dz.sum(axis=0)
        return dz @ self.W.T


def one_epoch(layer_class, lr, batch_scale=1.0):
    """Train one epoch; batch_scale multiplies the gradient of the loss (64 imitates a loss that is a sum over the batch of 64)."""
    rng = np.random.default_rng(0)
    net = Sequential([layer_class(64, 32, rng), ReLU(), layer_class(32, 10, rng)])
    before = [p.copy() for p, _ in net.params()]
    opt = SGD(net.params(), lr=lr)
    for start in range(0, len(x_train), 64):
        idx = slice(start, start + 64)
        loss_fn.forward(net.forward(x_train[idx]), y_train[idx])
        net.backward(loss_fn.backward() * batch_scale)
        opt.step()
    moved = max(float(np.abs(p - b).max()) for (p, _), b in zip(net.params(), before))
    loss, acc = evaluate(net, loss_fn, x_test, y_test)
    return moved, loss, acc


print("one epoch, learning rate 0.3, mini-batches of 64")
print(f"{'':<34}{'largest change of a weight':>28}{'test loss':>11}{'test acc':>10}")
for name, cls, scale in (("correct (dW[:] = ..., mean loss)", Dense, 1.0), ("dW = ... replaces the buffer", BrokenDense, 1.0), ("gradient not divided by B (x 64)", Dense, 64.0)):
    moved, loss, acc = one_epoch(cls, 0.3, scale)
    print(f"{name:<34}{moved:>28.4f}{loss:>11.4f}{acc:>10.3f}")
```

**Observed Output:**

```text
one epoch, learning rate 0.3, mini-batches of 64
                                    largest change of a weight  test loss  test acc
correct (dW[:] = ..., mean loss)                        0.3665     1.4434     0.427
dW = ... replaces the buffer                            0.0000     2.3158     0.124
gradient not divided by B (x 64)                     2156.1889     5.6979     0.100
```

### Mistake 3: An Unstable Softmax

`np.exp(z) / np.exp(z).sum()` overflows at logits near 710 in float64 and near 88 in float32; the logarithm of a probability that underflows to 0 is $-\infty$. Subtract the row maximum and use the log-sum-exp form of section 1.3.

### Mistake 4: L2 Inside Adam Called "Weight Decay"

Adding `weight_decay * p` to the gradient and handing it to Adam is L2 regularisation, and Adam rescales it. Several libraries use the word "weight decay" for it. AdamW applies the decay to the weight (section 2.5, Exercise 4). The measured difference: 0.190 against 0.817 for the same decay setting.

### Mistake 5: Judging a Run by Its Last Number

The lab shows why: rate 1.0 with 32 hidden units reached 95.3% test accuracy at epoch 25 and ended at 59.6%, because the last epoch landed on a bounce. A final accuracy says nothing about the curve behind it. Look at the loss as a function of the epoch, for the training and the validation set, before deciding what a number means—and keep the test set untouched until hyperparameter selection is finished.

---

## Deliverables, Baseline & Evaluation Rubric

> [!NOTE]
> **Digit Recognition Flagship Project (Stages 1–3 of 8):** This NumPy MLP capstone completes **Stages 1–3** (from-scratch forward/backward pass, gradient checking, and AdamW/SGD optimization on `load_digits`). You will continue this same flagship project in [Track 01, Module 08](../../01-optimization-regularization-and-pytorch/08-writing-a-clean-pytorch-training-and-eval-loop/README.md) (Stages 4–6: clean PyTorch training loop, deterministic seeding, and checkpointing) and [Track 02, Module 02](../../02-convolutional-neural-networks-and-vision/02-classic-cnns-lenet-alexnet-vgg/README.md) (Stages 7–8: spatial CNN upgrade and confusion-matrix error analysis).

### Starter Tasks

**Starter Code:** [Download starter script](/downloads/neural-networks/capstone-00-numpy-mlp-starter.py)
1. **Stage 1 — Pre-Training Verification (`mlp.py`):** Implement `Dense`, `ReLU`, and `SoftmaxCrossEntropy` with in-place gradient buffers (`[:] =`), verify initial loss is within $0.05$ of $\ln 10 \approx 2.3026$ (by scaling the final layer), and pass a central finite-difference gradient check ($< 10^{-6}$ relative error).
2. **Stage 2 — Single-Batch Overfit & Optimizer Parity:** Overfit a single 8-sample batch to near-zero loss, then implement `SGD` (with momentum) and `AdamW` (decoupled weight decay) and verify numerical parity against PyTorch.
3. **Stage 3 — Full Run & Diagnostic Curve Analysis:** Train a `64-32-10` MLP on the `1,347 / 450` `load_digits` split for 40 epochs across multiple learning rates, log train/validation curves, and add `LayerNorm` from the independent challenge.

### Required Deliverables & Baseline
- **Working NumPy Framework (`mlp.py`):** Modular `Dense`, `ReLU`/`GELU`, `LayerNorm`, `SoftmaxCrossEntropy`, `SGD`, and `AdamW` classes with zero framework autograd dependencies.
- **Verification Report:** Recorded output showing init loss $\approx 2.3025$, finite-difference gradient error $< 10^{-6}$, and single-batch memorisation.
- **Baseline Benchmark:** `64-32-10` MLP reaching **96.9%–97.3% test accuracy** at epoch 40 with SGD, Momentum, or AdamW (CPU runtime under 10 seconds).

### Evaluation Rubric

| Criterion | Weight | What Strong Work Demonstrates |
| :--- | :---: | :--- |
| **Mathematical understanding** | 15% | Exact matrix-calculus shapes ($X^\top dZ$, $dZ W^\top$), log-sum-exp stability, and He/Xavier variance derivation |
| **Correct implementation** | 25% | In-place gradient buffer updates (`self.dW[:]`), $1/B$ batch-mean scaling, and decoupled AdamW decay |
| **Data prep & evaluation** | 20% | Proper `0–16` to `[0, 1]` pixel scaling, strict train/val/test separation, and per-epoch curve evaluation |
| **Debugging & experimentation** | 15% | Passing init-loss, finite-difference, and single-batch overfit checks; diagnosing stale buffers or bad learning rates |
| **Reproducibility** | 10% | Fixed `np.random.default_rng(seed)` across weight init and mini-batch shuffling; multi-seed stability checks |
| **Performance & engineering** | 10% | Vectorized NumPy BLAS matmuls instead of Python loops (measuring step latency and memory footprint) |
| **Explanation of results** | 5% | Clear interpretation of learning-rate sensitivity, bounce vs. underfitting curves, and LayerNorm variance |

---

## Problems to Solve in the Code Editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[AdamW Update Rule with Decoupled Weight Decay](/practice/code/nn00-09-adamw-step/):** the optimiser of section 2.5 for a list of parameters, checked against the numbers of `torch.optim.AdamW`.
- **[Layer Normalisation Backward Pass for One Row](/practice/code/nn00-09-layernorm-backward/):** the forward pass and the three gradients of Exercise 1, checked against PyTorch and against finite differences.
- **[Weight Initialisation: He, Xavier and Friends](/practice/code/nn00-09-init-scale/):** the standard deviation each rule gives and a weight matrix drawn from it, checked statistically.

---

## Checkpoints and Quiz

<details><summary><strong>Checkpoint 1: Your network's loss before any training is 4.1 on a ten-class problem with a softmax output. What do you check?</strong></summary>

The loss of a network that gives every class the same probability is $\ln 10 = 2.30$, so 4.1 means the logits are large or wrong. Print their standard deviation: random logits with a variance $v$ raise the loss by about $0.45\,v$ when $v$ is small, and 4.1 is far beyond small. Scale the last layer's weights down (100 times in section 3 gave 2.3025), and check that the loss function is given logits and not probabilities, and integer labels and not one-hot rows of the wrong shape.

</details>

<details><summary><strong>Checkpoint 2: The loss falls on one batch but a run on the full data does not move. Where do you look first?</strong></summary>

At what is different: the optimiser built from stale references (Mistake 1: check that a weight changes after one step), a learning rate far off in one direction or the other (the lab: too small is unfinished, too large bounces or sticks at chance), and the data pipeline (labels shuffled apart from the images, the pixels not scaled). Memorising one batch proves the model, the loss and the optimiser can work; it says nothing about the data.

</details>

### Checkpoint Quiz

Take the full quiz set [Building an MLP: shapes, init and AdamW](/practice/quiz/nn00-09-mlp-from-scratch/) (16 questions).

---

## Interview Practice

> [!interview]
> You wrote a network from scratch and its loss does not fall. What do you check, in what order?

<details><summary>What a strong answer covers</summary>

- The loss at initialisation against $\ln(\text{classes})$: it checks the loss, the labels and the scale of the last layer in one number.
- A gradient check against central differences on a few examples in float64: it checks every backward formula.
- Whether the model can memorise one small batch: it checks the optimiser and the plumbing (a weight must change after a step, Mistake 1).
- Only then the learning rate, which the lab shows can turn the same network from 97% to chance, and the data.

</details>

> [!interview]
> What is the difference between Adam with weight decay and AdamW?

<details><summary>What a strong answer covers</summary>

- Adam with L2 adds $\lambda p$ to the gradient, and Adam then divides it by $\sqrt{\hat v}$: a weight with large gradients is decayed less. AdamW shrinks the weight directly, $p \leftarrow p(1 - \eta\lambda)$, outside the moments.
- A number: with the same decay setting a weight that starts at 1.0 and has loss gradients of size 10 ended at 0.978 under L2 and 0.817 under AdamW (size 0.1: 0.190 and 0.817).
- Loshchilov and Hutter's paper; and that PyTorch's `AdamW` implements the decoupled form (the framework above matched it to $6 \times 10^{-17}$).

</details>

> [!interview]
> Why is the standard deviation of the initial weights of a ReLU layer $\sqrt{2/n_\text{in}}$?

<details><summary>What a strong answer covers</summary>

- A unit's pre-activation has variance $n_\text{in}\,\mathrm{Var}(w)\,E[x^2]$, and a ReLU keeps half of its square, so $E[a^2] = \tfrac{n_\text{in}}{2}\mathrm{Var}(w) E[x^2]$; for the signal to keep its size, $\mathrm{Var}(w) = 2/n_\text{in}$.
- The evidence: ten layers of width 64, size 0.9 at layer 10 with $\sqrt{2/n}$, 0.028 with $1/\sqrt n$, 3,151 with 0.4.
- The exceptions: the last layer before a softmax (section 3), and symmetric activations such as tanh, which use Xavier.

</details>

### Senior Drills: Proof and Sizing

### Drill 1: Why the Gradient of a Dense Layer Is a Matrix Product

**Question:** Prove that $\partial \mathcal{L}/\partial W = X^\top \delta$ for $Z = XW + b$, and explain why this is the sum of the per-image gradients.

<details>
<summary>View Detailed Solution</summary>

Entry $Z_{ik} = \sum_m X_{im} W_{mk} + b_k$ depends on $W_{jk}$ only through $m = j$, with derivative $X_{ij}$, and image $i$ affects the loss only through its own row of $Z$. So $\partial \mathcal{L}/\partial W_{jk} = \sum_i \delta_{ik} X_{ij} = (X^\top \delta)_{jk}$. For one image the gradient is the outer product of its input and its $\delta$; the batch gradient is the sum of $B$ such outer products, which the matrix product computes in one call. The $1/B$ of the mean is already inside $\delta$.

</details>

### Drill 2: Sizing the Capstone

**Question:** For the 784-512-512-10 network of Exercise 5, how much memory do the weights, the gradients and AdamW's state take in float32, and how many multiply-adds does one training step on a batch of 64 need?

<details>
<summary>View Detailed Solution</summary>

There are 669,706 parameters, 2.68 MB in float32; with a gradient and AdamW's `m` and `v` that is four copies, 10.72 MB, before any activation. A training step is about three forward passes, 2,006,016 multiply-adds per image and 128,385,024 for a batch of 64: 9.1 ms at the NumPy rate of section 1.2 (the last lines of the program of Exercise 5).

</details>

---

## Further Reading and Sources

- [Karpathy, "A Recipe for Training Neural Networks"](https://karpathy.github.io/2019/04/25/recipe/): the loss at initialisation, overfitting one batch and the rest of the checklist quoted in the introduction.
- [scikit-learn documentation: `load_digits`](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_digits.html): the data set, 1,797 images of 8 by 8 pixels with integer values 0 to 16.
- [He, Zhang, Ren and Sun, "Delving Deep into Rectifiers: Surpassing Human-Level Performance on ImageNet Classification" (2015)](https://arxiv.org/abs/1502.01852): the initialisation of section 2.2.
- [Glorot and Bengio, "Understanding the difficulty of training deep feedforward neural networks", AISTATS 2010](https://proceedings.mlr.press/v9/glorot10a.html): Xavier initialisation.
- [Hendrycks and Gimpel, "Gaussian Error Linear Units (GELUs)" (2016)](https://arxiv.org/abs/1606.08415): the activation of section 2.3.
- [Loshchilov and Hutter, "Decoupled Weight Decay Regularization" (2017, ICLR 2019)](https://arxiv.org/abs/1711.05101): AdamW, and the inequivalence of L2 and weight decay for Adam.
- [PyTorch documentation: `torch.optim.AdamW`](https://docs.pytorch.org/docs/stable/generated/torch.optim.AdamW.html): the algorithm the framework of section 1.6 was checked against.

## Cheat Sheet

> [!cheatsheet] An MLP from scratch
> ### The moves
> - Dense layer: `Z = X @ W + b`; backward `dW = X.T @ dZ`, `db = dZ.sum(axis=0)`, `dX = dZ @ W.T`. Every gradient has the shape of its parameter.
> - Loss: log-sum-exp with the row maximum subtracted; gradient `(softmax - one_hot) / B`.
> - Initial weights: He `sqrt(2/n_in)` before a ReLU, Xavier `sqrt(2/(n_in+n_out))` before tanh, a smaller scale for the last layer; never all equal.
> - Optimiser: fill gradient buffers in place; AdamW decays the weight, not the gradient.
>
> ### Decide
> - Before training: the loss at init, a gradient check, one batch to memorise.
> - A run that does not move: a weight must change after one step; check the learning rate on a short grid.
> - A curve that bounces: lower the learning rate; one that is still falling at the end: it is unfinished, not failed.
>
> ### Numbers worth remembering
> - 1,797 images, 64 pixels (0 to 16, divided by 16), split 1,347 / 450; $\ln 10 = 2.3026$.
> - Loss at init of a He-initialised 64-32-10: 2.52 on average; 2.3025 with the last layer's weights 100 times smaller.
> - Ten ReLU layers of width 64: size 0.90 at layer 10 with $\sqrt{2/n}$, 0.028 with $1/\sqrt n$, 3,151 with 0.4.
> - 64-32-10: 2,410 parameters, 2,368 multiply-adds per image, a training step is about 3 forward passes.
> - 96.9% to 97.3% test accuracy at epoch 40 for SGD, momentum and AdamW.
> - Agreement with PyTorch: $4 \times 10^{-16}$ in the loss, $6 \times 10^{-17}$ in the weights after 5 steps.
>
> ### Traps
> - `self.dW = ...` instead of `self.dW[:] = ...`: no weight changes (0.0000).
> - No division by $B$: one weight moved by 2,156 in an epoch; accuracy 10%.
> - Zero or constant weights: the hidden layer is one unit (1 distinct of 32; 10.2% and 22.7%).
> - L2 in the gradient of Adam is not AdamW: 0.190 against 0.817.
>
> ### Before you ship
> - [ ] The loss at init is within about 0.05 of $\ln(\text{classes})$.
> - [ ] The gradient check agrees to about $10^{-6}$ or better.
> - [ ] One tiny batch can be memorised.
> - [ ] You tuned on the training and validation curves, not on the test set or a single number.

## Next

Continue to **[Track 01, Module 00: Vanishing & Exploding Gradients and Gradient Clipping](../../01-optimization-regularization-and-pytorch/00-vanishing-exploding-gradients-and-gradient-clipping/README.md)**, the first module of the next track: the signal of section 1.4 seen from the gradient's side, in networks much deeper than this one.

[← Previous Module](../08-micrograd-building-autograd-from-scratch/README.md) | [Track Overview](../README.md) | [Next Module →](../../01-optimization-regularization-and-pytorch/00-vanishing-exploding-gradients-and-gradient-clipping/README.md)
