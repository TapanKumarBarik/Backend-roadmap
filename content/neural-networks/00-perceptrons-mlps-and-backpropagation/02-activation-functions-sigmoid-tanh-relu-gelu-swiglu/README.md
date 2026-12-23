# Module 02: Activation Functions: Sigmoid, Tanh, ReLU, GELU, and SwiGLU

> **Prerequisites:** [Track 00, Module 01: Linear Separability, the XOR Problem, and Hidden Layers](../01-xor-problem-and-multi-layer-perceptrons/README.md)  
> **Estimated Reading Time:** 70 minutes  
> **Target Audience:** Learners who write `nn.ReLU()` or `nn.GELU()` without asking what else could stand there: deep learning engineers, ML engineers choosing an architecture, and backend engineers who will debug a training job that does not learn

> [!TIP]
> **The Golden Rule of Activation Functions:** **An activation has two jobs: bend the line, and let the gradient through.** Without it, any number of layers is one matrix. With the wrong one, the layers exist but the early ones never hear from the loss: backpropagation multiplies the gradient by the activation's *slope* once per layer, so a slope below 1 that is applied ten times (the sigmoid's is at most 0.25) leaves almost nothing. Choose an activation whose slope stays near 1 where your inputs live, start it from a matching initialisation, and look at the gradient of every layer once before you train.

---

## Why This Matters

In 2010 Xavier Glorot and Yoshua Bengio asked why plain gradient descent from random weights did so badly on deep networks. Their abstract says: "We find that the logistic sigmoid activation is unsuited for deep networks with random initialization because of its mean value, which can drive especially the top hidden layer into saturation." A saturated unit sits on a flat part of its curve, where the slope is nearly zero, so almost no gradient passes back through it.

Two years later Krizhevsky, Sutskever and Hinton, in the AlexNet paper, put the rectified linear unit under the same microscope. Their Figure 1 caption reads: "A four-layer convolutional neural network with ReLUs (solid line) reaches a 25% training error rate on CIFAR-10 six times faster than an equivalent network with tanh neurons (dashed line)." Note what that is: one small four-layer network on one dataset, with the learning rate of each network chosen separately to make it as fast as possible. The text adds that the size of the effect "varies with network architecture". The paper does not say that AlexNet itself trained six times faster on ImageNet: the factor of six belongs to this CIFAR-10 experiment.

This module rebuilds both observations at a size you can run. On the 1,797 handwritten digits of scikit-learn, a network of ten hidden layers started with the standard initialisation for its activation has a gradient of size 5.3e-07 at its first layer and 0.75 at its last when the activation is a sigmoid (a ratio of 7e-07), while for tanh, ReLU and GELU the two ends are within a factor of 3 of each other. After 500 steps of the same training, the sigmoid network is no better than guessing (test accuracy 0.102) and the other three reach 0.95 to 0.97. Then the module follows the choice of activation through ReLU's dead units to GELU, SiLU and the gated SwiGLU block that recent language models use.

What you will be able to do after this module:

- Show by hand that stacked layers without an activation are one layer, and say exactly what a ReLU adds.
- Compute the slope of sigmoid, tanh, ReLU, GELU and SiLU, check it by nudging, and say where each one is flat or exactly zero.
- Measure the gradient of every layer of a network before training, and read a vanishing gradient or a dead unit from the numbers.
- Choose an activation, and size a SwiGLU block so that it costs the same as the block it replaces.

---

## 1. Build It Up: From Two Layers to a Slope

### 1.1 By Hand: Two Layers Are One

Take a network with two inputs, three hidden units and one output, and put no activation after the hidden layer:

$$W_1 = \begin{bmatrix} 1 & -1 & 2 \\ 2 & 1 & -1 \end{bmatrix}, \quad b_1 = (0, 1, -1), \qquad W_2 = \begin{bmatrix} 1 \\ 2 \\ -1 \end{bmatrix}, \quad b_2 = 0.5$$

For the input $x = (1, 2)$ the hidden layer gives $xW_1 + b_1 = (5, 1, 0) + (0, 1, -1) = (5, 2, -1)$, and the output is $5 \cdot 1 + 2 \cdot 2 + (-1)(-1) + 0.5 = 10.5$. Now do the algebra once instead of per input: $(xW_1 + b_1)W_2 + b_2 = x\,(W_1 W_2) + (b_1 W_2 + b_2)$. The product $W_1 W_2$ is the single matrix $(-3, 5)^T$ and the new bias is $3.5$, and indeed $1 \cdot (-3) + 2 \cdot 5 + 3.5 = 10.5$. **Two linear layers are one linear layer**, whatever their widths, and a hundred are no different.

Put a ReLU, $\max(0, z)$, on the hidden units. The same input gives hidden values $(5, 2, 0)$ instead of $(5, 2, -1)$, and the output is $5 + 4 - 0 + 0.5 = 9.5$. No single $(W, b)$ gives 10.5 for this input and 9.5 for it with the ReLU, because the ReLU network is not a straight function of $x$. The program below runs the three variants on three inputs and also tests straightness: for any straight function, $f(a) + f(c) = 2 f(\text{midpoint})$.

```python
"""Two layers with no activation are one layer. Put a ReLU between them and they are not.

Standard library only, so it runs in the page.
"""


def matmul(A, B):
    """Rows of A times columns of B: (m x k) @ (k x n) -> (m x n)."""
    return [[sum(a * b for a, b in zip(row, col)) for col in zip(*B)] for row in A]


def add_bias(Z, b):
    """Add the bias vector b to every row of Z."""
    return [[z + bj for z, bj in zip(row, b)] for row in Z]


def relu(Z):
    return [[max(0.0, z) for z in row] for row in Z]


# Two inputs, three hidden units, one output. Small whole numbers, so every step can be checked on paper.
W1 = [[1.0, -1.0, 2.0],
      [2.0, 1.0, -1.0]]          # shape (2, 3)
b1 = [0.0, 1.0, -1.0]
W2 = [[1.0], [2.0], [-1.0]]      # shape (3, 1)
b2 = [0.5]

X = [[1.0, 2.0], [3.0, -1.0], [-2.0, 0.0]]   # three samples, one per row

# 1. No activation: two layers.
two_layers = add_bias(matmul(add_bias(matmul(X, W1), b1), W2), b2)

# 2. The same thing as ONE layer: W = W1 W2 and b = b1 W2 + b2.
W = matmul(W1, W2)
b = [x + y for x, y in zip(matmul([b1], W2)[0], b2)]
one_layer = add_bias(matmul(X, W), b)

print("W1 W2 =", W, "  b1 W2 + b2 =", b)
print("two layers :", [row[0] for row in two_layers])
print("one layer  :", [row[0] for row in one_layer])

# 3. A ReLU between the layers: now no single (W, b) can reproduce it.
with_relu = add_bias(matmul(relu(add_bias(matmul(X, W1), b1)), W2), b2)
print("with ReLU  :", [row[0] for row in with_relu])
print("same as the one-layer answer for every sample?", with_relu == one_layer)

# 4. A one-layer model is a straight line in the inputs, so f(a) + f(c) = 2 f((a + c) / 2) for it. The ReLU network breaks that.
a, c = [[3.0, -1.0]], [[-2.0, 0.0]]
mid = [[(a[0][0] + c[0][0]) / 2, (a[0][1] + c[0][1]) / 2]]


def net(row, activation):
    return add_bias(matmul(activation(add_bias(matmul(row, W1), b1)), W2), b2)[0][0]


for name, activation in (("no activation", lambda Z: Z), ("ReLU", relu)):
    gap = net(a, activation) + net(c, activation) - 2 * net(mid, activation)
    print(f"{name:13s}: f(a) + f(c) - 2 f(midpoint) = {gap:.2f}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
W1 W2 = [[-3.0], [5.0]]   b1 W2 + b2 = [3.5]
two layers : [10.5, -10.5, 9.5]
one layer  : [10.5, -10.5, 9.5]
with ReLU  : [9.5, -4.5, 6.5]
same as the one-layer answer for every sample? False
no activation: f(a) + f(c) - 2 f(midpoint) = 0.00
ReLU         : f(a) + f(c) - 2 f(midpoint) = 2.00
```

What to notice:

- **The two-layer and one-layer answers are identical** (10.5, −10.5, 9.5), and $W_1 W_2 = (-3, 5)^T$, $b_1 W_2 + b_2 = 3.5$, as on paper.
- **The ReLU changes the answers** (9.5, −4.5, 6.5) and breaks the straightness test by 2.00, where the linear versions break it by 0.00. That gap is what the extra layers buy: a function that bends.

### 1.2 By Hand: The Slope Is What Training Needs

Backpropagation (Module 06) multiplies the gradient by the slope of the activation at every layer it passes. So the slope, not the value, decides whether the early layers learn. At $z = 0$:

| | value | slope |
| :--- | :---: | :---: |
| sigmoid $\sigma(z) = 1/(1+e^{-z})$ | 0.5 | $\sigma(1 - \sigma) = 0.25$ |
| tanh | 0 | $1 - \tanh^2 = 1$ |
| ReLU | 0 | 0 (the usual convention at exactly 0) |

Ten layers of sigmoid, each at its best point, multiply the gradient by $0.25^{10} \approx 9.5 \times 10^{-7}$. Ten layers of tanh at 0 multiply it by 1. That is the best case for sigmoid; away from 0 the slope is smaller still.

**Pause here.** At $z = 3$ the sigmoid's value is 0.9526. What is its slope, and what does ten layers of that do?

<details><summary>Check your answer</summary>

The slope is $0.9526 \times (1 - 0.9526) = 0.0452$, and $0.0452^{10} \approx 3.5 \times 10^{-14}$: a unit sitting at $z = 3$ passes back about one part in $10^{13}$ of what arrives. Section 2 measures how this plays out in a real network.

</details>

### 1.3 The Slow Way: Nudge and Look

How do you get a slope if you do not trust your algebra? Nudge the input up and down by a small $h$ and divide the change by $2h$ (a *central difference*). It needs two extra evaluations of the function for every slope. For one activation that is cheap; for a network with $P$ parameters the same trick costs $2P$ forward passes for one gradient, which is why nobody trains this way, and why it is the standard *test* of a hand-written derivative (a gradient check).

### 1.4 One Change at a Time: Closed Forms, a Stable Sigmoid, Five Functions

The first change is to write each slope in closed form. For the sigmoid, $\sigma'(z) = \sigma(z)(1 - \sigma(z))$: the forward pass has already computed $\sigma(z)$, so the slope costs one subtraction and one multiplication, with no new exponential. For tanh it is $1 - \tanh^2 z$, again from the forward value. The second change is a stable sigmoid: for large negative $z$, $e^{-z}$ overflows, so the formula is written two ways, one for $z \ge 0$ and one for $z < 0$. The third is to add ReLU, GELU ($z\,\Phi(z)$, section 4) and SiLU ($z\,\sigma(z)$). The finished program checks all of it against the nudging test.

```python
"""The activations, their slopes, and how to get a slope cheaply.

Standard library only, so it runs in the page.
"""
import math


def sigmoid(z):
    """1 / (1 + e^-z), written so that no exponent is ever large and positive."""
    if z >= 0:
        return 1.0 / (1.0 + math.exp(-z))
    e = math.exp(z)
    return e / (1.0 + e)


def naive_sigmoid(z):
    return 1.0 / (1.0 + math.exp(-z))


def gelu(z):
    """z * Phi(z), with Phi the standard normal CDF."""
    return z * 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))


def silu(z):
    return z * sigmoid(z)


# name -> (function, slope written in closed form)
ACTIVATIONS = {
    "sigmoid": (sigmoid, lambda z: sigmoid(z) * (1.0 - sigmoid(z))),
    "tanh": (math.tanh, lambda z: 1.0 - math.tanh(z) ** 2),
    "relu": (lambda z: max(0.0, z), lambda z: 1.0 if z > 0 else 0.0),
    "gelu": (gelu, lambda z: 0.5 * (1.0 + math.erf(z / math.sqrt(2.0))) + z * math.exp(-z * z / 2.0) / math.sqrt(2.0 * math.pi)),
    "silu": (silu, lambda z: sigmoid(z) * (1.0 + z * (1.0 - sigmoid(z)))),
}

# 1. By hand: the value and the slope at a few points.
POINTS = [-6.0, -3.0, 0.0, 3.0, 6.0]
print("            z =", "".join(f"{z:9.1f}" for z in POINTS))
for name, (f, df) in ACTIVATIONS.items():
    print(f"{name:8s} f(z)  ", "".join(f"{f(z):9.4f}" for z in POINTS))
    print(f"{'':8s} f'(z) ", "".join(f"{df(z):9.4f}" for z in POINTS))

# 2. The slow way to get a slope: nudge z up and down and look (central difference). Two extra evaluations for every slope.
h = 1e-5
worst = 0.0
for name, (f, df) in ACTIVATIONS.items():
    for z in POINTS + [-0.5, 0.5, 1.5]:
        if name == "relu" and z == 0.0:
            continue  # the corner: the slope is not defined there
        worst = max(worst, abs((f(z + h) - f(z - h)) / (2 * h) - df(z)))
print(f"\nlargest gap between nudging and the closed form: {worst:.1e}")

# 3. What a slope of at most 0.25 does when it is multiplied once per layer.
print("\nslope at z = 0 and at z = 3, multiplied over 10 layers")
for name in ("sigmoid", "tanh", "relu"):
    df = ACTIVATIONS[name][1]
    print(f"{name:8s} {df(0.0):.4f} -> {df(0.0) ** 10:.2e}     {df(3.0):.4f} -> {df(3.0) ** 10:.2e}")

# 4. The same formula can fail for large negative z.
for z in (-700.0, -1000.0):
    try:
        naive = f"{naive_sigmoid(z):.3e}"
    except OverflowError as error:
        naive = f"OverflowError ({error})"
    print(f"sigmoid({z:g}): naive {naive}, stable {sigmoid(z):.3e}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
            z =      -6.0     -3.0      0.0      3.0      6.0
sigmoid  f(z)      0.0025   0.0474   0.5000   0.9526   0.9975
         f'(z)     0.0025   0.0452   0.2500   0.0452   0.0025
tanh     f(z)     -1.0000  -0.9951   0.0000   0.9951   1.0000
         f'(z)     0.0000   0.0099   1.0000   0.0099   0.0000
relu     f(z)      0.0000   0.0000   0.0000   3.0000   6.0000
         f'(z)     0.0000   0.0000   0.0000   1.0000   1.0000
gelu     f(z)     -0.0000  -0.0040   0.0000   2.9960   6.0000
         f'(z)    -0.0000  -0.0119   0.5000   1.0119   1.0000
silu     f(z)     -0.0148  -0.1423   0.0000   2.8577   5.9852
         f'(z)    -0.0123  -0.0881   0.5000   1.0881   1.0123

largest gap between nudging and the closed form: 4.4e-11

slope at z = 0 and at z = 3, multiplied over 10 layers
sigmoid  0.2500 -> 9.54e-07     0.0452 -> 3.54e-14
tanh     1.0000 -> 1.00e+00     0.0099 -> 8.74e-21
relu     0.0000 -> 0.00e+00     1.0000 -> 1.00e+00
sigmoid(-700): naive 9.860e-305, stable 9.860e-305
sigmoid(-1000): naive OverflowError (math range error), stable 0.000e+00
```

What to notice:

- **Closed form and nudging agree to 4.4e-11** on all five functions, at eight points each (the corner of ReLU at 0 excluded).
- **The sigmoid's slope is 0.25 at 0 and 0.0452 at ±3**; the tanh's is 1 at 0 and 0.0099 at ±3. At ±6 both are 0.0025 or less.
- **Ten layers at $z = 0$:** sigmoid $9.54 \times 10^{-7}$, tanh 1.00, ReLU 0.00 (its slope at exactly 0 is 0 by convention, which is why the second pair of columns, at $z = 3$, is the fair one for ReLU: 1.00).
- **The stable form earns its branch.** At $z = -1000$ the one-line formula raises `OverflowError`, and the two-branch form returns 0 as it should. (At −700 both still work: $e^{700}$ is just under the largest float.)

The lab lets you move along each curve. The shaded stretches are where the slope is smaller than 0.05 in size; for ReLU the darker stretch is where it is exactly 0.

<!-- play: activation-lab -->

---

## 2. Saturation: Why Sigmoid Fails in Depth

### Sigmoid and Tanh

The sigmoid squeezes the real line into $(0, 1)$ and its slope never exceeds 0.25. It is flat to within 0.05 for $|z| > 2.9$. Its output is always positive, so for a unit fed by sigmoid outputs $a_i$, with an error signal $\delta_j$, the weight gradient $a_i \delta_j$ has the same sign for every incoming weight of that unit: on a given example they are all pushed up together or all down together. Tanh is the sigmoid rescaled to $(-1, 1)$, $\tanh z = 2\sigma(2z) - 1$, centred on 0 and with slope 1 at the origin; it is flat to within 0.05 for $|z| > 2.2$. It still saturates, only later.

![Six small plots of sigmoid, tanh, ReLU, leaky ReLU, GELU and SiLU for z between minus 8 and 8. Each shows the function in black and its slope in amber, with the stretches where the slope is smaller than 0.05 in size shaded. Sigmoid is flat beyond 2.9, tanh beyond 2.2, ReLU has slope exactly 0 below 0, and GELU and SiLU dip below zero and are flat far to the left.](images/activations-and-slopes.svg)

*Each function (black) and its slope (amber). The shading is the rule the lab uses: the slope is smaller than 0.05 in size.*

### A Measurement: Ten Hidden Layers on the Digits

The claim "the early layers get no gradient" is checkable, so check it. The workflow below builds a multi-layer perceptron of ten hidden layers of width 64 on scikit-learn's `load_digits` (1,797 images of handwritten digits, 8 by 8 pixels, 10 classes). Each activation gets the initialisation made for it: Glorot (Xavier) for sigmoid and tanh, He for ReLU and GELU (weight scales chosen to keep the size of the signal roughly constant from layer to layer; this module uses them without deriving them). It prints the norm of each layer's weight gradient on one batch at initialisation, trains with full-batch SGD at learning rate 0.1 for 500 steps, and repeats the training for 1 to 10 hidden layers.

```python
"""Gradient size by layer in a 10-hidden-layer MLP at initialisation, and what happens when it is trained.

Data: scikit-learn's load_digits (1,797 handwritten digits, 8 x 8 pixels, 10 classes), pixel values divided by 16, 75% / 25% split, random_state 0.
Each activation gets the initialisation made for it: Glorot (Xavier) normal for sigmoid and tanh, He normal for ReLU and GELU. Biases start at 0.
"""
import numpy as np
import torch
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split
from torch import nn

DEPTH, WIDTH, STEPS, LR = 10, 64, 500, 0.1
ACTS = {"sigmoid": nn.Sigmoid, "tanh": nn.Tanh, "relu": nn.ReLU, "gelu": nn.GELU}
INIT = {"sigmoid": "glorot", "tanh": "glorot", "relu": "he", "gelu": "he"}

X, y = load_digits(return_X_y=True)
X = torch.tensor(X / 16.0, dtype=torch.float32)
y = torch.tensor(y)
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.25, random_state=0, stratify=y)


def make(act, seed, depth=DEPTH):
    torch.manual_seed(seed)
    layers, d = [], 64
    for _ in range(depth):
        layers += [nn.Linear(d, WIDTH), ACTS[act]()]
        d = WIDTH
    layers.append(nn.Linear(d, 10))
    model = nn.Sequential(*layers)
    for m in model:
        if isinstance(m, nn.Linear):
            nn.init.zeros_(m.bias)
            if INIT[act] == "glorot":
                nn.init.xavier_normal_(m.weight)
            else:
                nn.init.normal_(m.weight, 0.0, (2.0 / m.in_features) ** 0.5)
    return model


def linears(model):
    return [m for m in model if isinstance(m, nn.Linear)]


print(f"digits: {len(X)} images, train {len(X_tr)}, test {len(X_te)}; MLP of {DEPTH} hidden layers of width {WIDTH}")
print("\nNorm of the weight gradient of each layer at initialisation, seed 0 (layer 1 is next to the input, layer 11 is the output layer):")
print("layer  " + "  ".join(f"{a:>10s}" for a in ACTS))
norms = {}
for act in ACTS:
    model = make(act, 0)
    nn.functional.cross_entropy(model(X_tr[:256]), y_tr[:256]).backward()
    norms[act] = [float(m.weight.grad.norm()) for m in linears(model)]
for i in range(DEPTH + 1):
    print(f"{i + 1:5d}  " + "  ".join(f"{norms[a][i]:10.2e}" for a in ACTS))
print("layer 1 / layer 11: " + ", ".join(f"{a} {norms[a][0] / norms[a][-1]:.1e}" for a in ACTS))

print(f"\nFull-batch SGD, learning rate {LR}, {STEPS} steps, seeds 0, 1, 2 (mean and range over the three):")
for act in ACTS:
    finals, tests, trains = [], [], []
    for seed in (0, 1, 2):
        model = make(act, seed)
        opt = torch.optim.SGD(model.parameters(), lr=LR)
        for step in range(STEPS):
            opt.zero_grad()
            loss = nn.functional.cross_entropy(model(X_tr), y_tr)
            loss.backward()
            opt.step()
        with torch.no_grad():
            trains.append(float((model(X_tr).argmax(1) == y_tr).float().mean()))
            tests.append(float((model(X_te).argmax(1) == y_te).float().mean()))
        finals.append(float(loss.detach()))
    print(f"{act:8s} final loss {np.mean(finals):.3f}   train accuracy {np.mean(trains):.3f}   test accuracy {np.mean(tests):.3f} (from {min(tests):.3f} to {max(tests):.3f})")
print(f"(a model that predicts every class with probability 0.1 has loss {np.log(10):.3f} and accuracy near 0.1)")

# Does depth alone break sigmoid? The same training with 1 to 10 hidden layers, seed 0.
print("\ntest accuracy after 500 steps (seed 0) by number of hidden layers")
print("hidden layers  " + "  ".join(f"{a:>8s}" for a in ("sigmoid", "tanh", "relu")))
for depth in (1, 2, 3, 4, 6, 8, 10):
    row = []
    for act in ("sigmoid", "tanh", "relu"):
        model = make(act, 0, depth)
        opt = torch.optim.SGD(model.parameters(), lr=LR)
        for _ in range(STEPS):
            opt.zero_grad()
            nn.functional.cross_entropy(model(X_tr), y_tr).backward()
            opt.step()
        with torch.no_grad():
            row.append(float((model(X_te).argmax(1) == y_te).float().mean()))
    print(f"{depth:13d}  " + "  ".join(f"{v:8.3f}" for v in row))
```

**Observed output (Python 3.13.14, NumPy 2.5.5, PyTorch 2.16.0, scikit-learn 1.10.0):**

```text
digits: 1797 images, train 1347, test 450; MLP of 10 hidden layers of width 64

Norm of the weight gradient of each layer at initialisation, seed 0 (layer 1 is next to the input, layer 11 is the output layer):
layer     sigmoid        tanh        relu        gelu
    1    5.28e-07    3.08e-01    5.84e-01    1.14e-01
    2    2.42e-06    2.87e-01    5.50e-01    9.41e-02
    3    1.20e-05    3.68e-01    8.13e-01    1.35e-01
    4    4.72e-05    3.50e-01    8.26e-01    1.44e-01
    5    2.02e-04    3.42e-01    8.73e-01    1.12e-01
    6    9.26e-04    3.48e-01    9.08e-01    9.29e-02
    7    4.02e-03    3.73e-01    7.67e-01    9.24e-02
    8    1.89e-02    3.59e-01    7.53e-01    8.28e-02
    9    6.98e-02    3.34e-01    5.72e-01    5.99e-02
   10    3.12e-01    3.49e-01    4.50e-01    5.44e-02
   11    7.50e-01    2.32e-01    4.18e-01    4.54e-02
layer 1 / layer 11: sigmoid 7.0e-07, tanh 1.3e+00, relu 1.4e+00, gelu 2.5e+00

Full-batch SGD, learning rate 0.1, 500 steps, seeds 0, 1, 2 (mean and range over the three):
sigmoid  final loss 2.302   train accuracy 0.102   test accuracy 0.102 (from 0.102 to 0.102)
tanh     final loss 0.016   train accuracy 0.999   test accuracy 0.973 (from 0.964 to 0.980)
relu     final loss 0.003   train accuracy 1.000   test accuracy 0.953 (from 0.949 to 0.960)
gelu     final loss 0.006   train accuracy 0.999   test accuracy 0.960 (from 0.956 to 0.967)
(a model that predicts every class with probability 0.1 has loss 2.303 and accuracy near 0.1)

test accuracy after 500 steps (seed 0) by number of hidden layers
hidden layers   sigmoid      tanh      relu
            1     0.909     0.956     0.960
            2     0.731     0.969     0.976
            3     0.309     0.971     0.969
            4     0.102     0.971     0.978
            6     0.102     0.973     0.967
            8     0.102     0.969     0.958
           10     0.102     0.980     0.949
```

![Left: the norm of the weight gradient in each of 11 layers of a ten-hidden-layer network at initialisation, on a log scale. For sigmoid it falls from 0.75 at the output layer to 5.3e-07 at the input layer; tanh, ReLU and GELU stay within a factor of 3 of each other from layer to layer. Right: test accuracy on the digits after 500 steps against the number of hidden layers: sigmoid falls from 0.91 with one layer to 0.10 from four layers on, while tanh and ReLU stay between 0.95 and 0.98.](images/gradient-by-layer-and-depth.svg)

*The same numbers as the first and last tables of the output.*

What to notice:

- **The sigmoid's gradient shrinks by about a constant factor per layer.** From layer 11 (0.75) to layer 1 (5.3e-07) the ratio is 7e-07, about 0.24 per layer. The other three activations have a ratio between 1.3 and 2.5: their gradients do not vanish going back (GELU's even grows slightly).
- **A vanished gradient is a stuck loss, not a slow one.** Every sigmoid run ends at loss 2.302, which is $\ln 10$, the loss of predicting the ten digits with equal probability, and at test accuracy 0.102. The others reach a loss of 0.003 to 0.016 and test accuracy 0.953 to 0.973 (the three seeds' range is in the output).
- **Depth is what does it.** With one hidden layer sigmoid reaches 0.909, with two 0.731, with three 0.309, and from four on 0.102. Tanh and ReLU stay between 0.949 and 0.980 at every depth. This matches the claim of Glorot and Bengio for the sigmoid; it is one dataset, one seed per depth and 500 steps, so read it as an illustration of the mechanism, not as a general table.
- **This is not "sigmoid cannot learn".** It is "sigmoid networks of this depth do not learn in 500 steps of this training". A different learning rate, normalisation or a much longer run could change the number, and the gradient table says why they would have to.

---

## 3. ReLU and Its Family

### ReLU

$$\text{ReLU}(z) = \max(0, z), \qquad \text{ReLU}'(z) = \begin{cases} 1 & z > 0 \\ 0 & z < 0 \end{cases}$$

For positive inputs the slope is exactly 1, so the gradient passes through unchanged however many layers it crosses; there is no exponential to compute; and negative inputs give exact zeros. The corner at 0 has no derivative, and the frameworks pick 0 for it. Nair and Hinton (2010) introduced rectified linear units into Boltzmann machines; AlexNet (section "Why This Matters") brought them to deep convolutional networks.

### The Dying ReLU

The price is the flat half. A unit whose input $w \cdot x + b$ is negative for every training example outputs 0 and has slope 0 for every example, so the gradient with respect to its weights and bias is exactly $0$ on every example, and no update ever moves it. It is not "slow": it is permanently off, until something else (an earlier layer changing) moves its inputs. The first part of the program below makes one such unit by hand (bias $-50$) and shows the gradient is exactly 0 for ReLU and not for leaky ReLU, $\max(0.01z, z)$, whose slope is 0.01 on the negative side. The second part counts, in real training runs of a three-layer network at three learning rates, how many first-layer units never fire on the 1,347 training images.

```python
"""Dead ReLU units: the mechanism on one unit, then counted in real training runs at three learning rates.

Data: scikit-learn's load_digits as in w1_gradflow.py. Network 64 -> 64 -> 64 -> 10, He normal weights, zero biases, full-batch SGD, 300 steps, seeds 0, 1, 2.
A hidden unit counts as 'never active' when its pre-activation is not above 0 for any of the 1,347 training images.
"""
import json
import sys

import torch
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split
from torch import nn

# 1. One unit whose bias is very negative: the gradient of the loss with respect to its weights and bias is exactly zero.
torch.manual_seed(0)
unit = nn.Linear(64, 1)
with torch.no_grad():
    unit.bias.fill_(-50.0)
x = torch.rand(8, 64)
out = torch.relu(unit(x)).sum()          # pretend the loss is the sum of the unit's outputs
out.backward()
print(f"a ReLU unit with bias -50 on 8 images: pre-activation largest {unit(x).max().item():.1f}, output sum {out.item():.1f}")
print(f"gradient norm of its weights {unit.weight.grad.norm().item():.1f}, of its bias {unit.bias.grad.abs().item():.1f}")
leaky = nn.Linear(64, 1)
with torch.no_grad():
    leaky.bias.fill_(-50.0)
    leaky.weight.copy_(unit.weight)
nn.functional.leaky_relu(leaky(x), 0.01).sum().backward()
print(f"the same unit with a leaky ReLU (slope 0.01): gradient norm of its weights {leaky.weight.grad.norm().item():.2f}")

# 2. Real runs.
X, y = load_digits(return_X_y=True)
X = torch.tensor(X / 16.0, dtype=torch.float32)
y = torch.tensor(y)
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.25, random_state=0, stratify=y)


def run(slope, lr, seed):
    torch.manual_seed(seed)
    act = nn.LeakyReLU(slope) if slope else nn.ReLU()
    m = nn.Sequential(nn.Linear(64, 64), act, nn.Linear(64, 64), act, nn.Linear(64, 10))
    for layer in m:
        if isinstance(layer, nn.Linear):
            nn.init.normal_(layer.weight, 0.0, (2.0 / layer.in_features) ** 0.5)
            nn.init.zeros_(layer.bias)
    opt = torch.optim.SGD(m.parameters(), lr=lr)
    for _ in range(300):
        opt.zero_grad()
        loss = nn.functional.cross_entropy(m(X_tr), y_tr)
        loss.backward()
        opt.step()
    with torch.no_grad():
        pre1 = m[0](X_tr)
        pre2 = m[2](m[1](pre1))
        dead1 = int(((pre1 > 0).sum(0) == 0).sum())
        dead2 = int(((pre2 > 0).sum(0) == 0).sum())
        acc = float((m(X_te).argmax(1) == y_te).float().mean())
    return float(loss.detach()), dead1, dead2, acc


print("\nlearning rate  activation   seed  final loss  never active (layer 1 / layer 2, of 64)  test accuracy")
rows = []
for lr in (0.1, 1.0, 2.0):
    for name, slope in (("ReLU", 0.0), ("leaky 0.01", 0.01)):
        for seed in (0, 1, 2):
            loss, d1, d2, acc = run(slope, lr, seed)
            rows.append([lr, name, seed, loss, d1, d2, acc])
            loss_text = "nan" if loss != loss else f"{loss:.3f}"
            print(f"{lr:13.1f}  {name:11s} {seed:5d}  {loss_text:>10s}  {d1:19d} / {d2:<2d}               {acc:.3f}")
json.dump(rows, open(sys.argv[1] if len(sys.argv) > 1 else "w3.json", "w"))
```

**Observed output (Python 3.13.14, PyTorch 2.16.0, scikit-learn 1.10.0):**

```text
a ReLU unit with bias -50 on 8 images: pre-activation largest -50.2, output sum 0.0
gradient norm of its weights 0.0, of its bias 0.0
the same unit with a leaky ReLU (slope 0.01): gradient norm of its weights 0.32

learning rate  activation   seed  final loss  never active (layer 1 / layer 2, of 64)  test accuracy
          0.1  ReLU            0       0.112                    1 / 7                0.969
          0.1  ReLU            1       0.111                    4 / 10               0.964
          0.1  ReLU            2       0.117                    4 / 7                0.964
          0.1  leaky 0.01      0       0.112                    1 / 7                0.969
          0.1  leaky 0.01      1       0.111                    4 / 10               0.964
          0.1  leaky 0.01      2       0.117                    4 / 8                0.964
          1.0  ReLU            0       0.014                   37 / 5                0.969
          1.0  ReLU            1       2.301                   43 / 55               0.111
          1.0  ReLU            2       0.016                   28 / 2                0.962
          1.0  leaky 0.01      0       0.085                   47 / 11               0.949
          1.0  leaky 0.01      1       0.019                   30 / 3                0.971
          1.0  leaky 0.01      2       0.011                   22 / 5                0.969
          2.0  ReLU            0       2.302                   54 / 63               0.102
          2.0  ReLU            1       2.302                   55 / 63               0.102
          2.0  ReLU            2       2.302                   32 / 63               0.102
          2.0  leaky 0.01      0         nan                   64 / 64               0.100
          2.0  leaky 0.01      1         nan                   64 / 64               0.100
          2.0  leaky 0.01      2       1.303                   59 / 52               0.604
```

![A dot chart of how many of 64 first-layer units never fire on the training images after 300 steps, for ReLU and leaky ReLU with three seeds each at learning rates 0.1, 1.0 and 2.0. At 0.1 one to four units are inactive and all six runs train. At 1.0 between 22 and 47 are inactive and one ReLU run fails with the loss stuck at 2.30. At 2.0 every ReLU run fails, two leaky runs diverge to NaN and the third ends at a loss of 1.3.](images/units-never-active.svg)

*The first-layer counts of the output table. Crosses are runs that did not train.*

What to notice:

- **The mechanism is exact.** A ReLU unit at bias −50 has all eight outputs 0 and a gradient of exactly 0.0 for weights and bias; the leaky version of the same unit has a gradient norm of 0.32.
- **A high learning rate kills units.** At 0.1, one to four of 64 first-layer units never fire. At 1.0 it is 28 to 43 with ReLU, and in one of the three runs both hidden layers are mostly dead (43 and 55 of 64) and the loss stays at 2.301. At 2.0 all three ReLU runs end at loss 2.302.
- **Leaky ReLU is not a cure-all.** At 1.0 all three leaky runs train (22 to 47 first-layer units are inactive, which for a leaky unit means its input is below 0 on every image, not that its gradient is 0), but at 2.0 two of three diverge to NaN. Maas and colleagues (2013), who proposed it for speech, report that leaky and standard ReLU networks "perform similarly" in their task. PReLU (He et al., 2015) makes the negative slope a parameter that is learned.
- **Three seeds are a sample, not a rate.** The point is the mechanism and the order of magnitude, not that 1.0 kills exactly 33 units.

---

## 4. GELU, SiLU and SwiGLU

### Smooth Gates

GELU (Hendrycks and Gimpel, 2016) multiplies the input by the probability that a standard normal variable is below it, $\text{GELU}(z) = z\,\Phi(z)$; the paper's cheap approximation is $0.5z\,(1 + \tanh[\sqrt{2/\pi}\,(z + 0.044715 z^3)])$. SiLU, also called Swish, is $z\,\sigma(z)$: proposed as the sigmoid-weighted linear unit by Elfwing, Uchibe and Doya (arXiv, February 2017) and as Swish, found by an automated search, by Ramachandran, Zoph and Le (arXiv, October 2017). Both look like a ReLU with the corner rounded and a shallow dip below zero. Unlike ReLU their slope is not 0 for negative inputs, and it is negative on the way down to the dip, so the functions are not monotonic. The program below checks them against PyTorch and against each other.

```python
"""GELU, SiLU and SwiGLU, checked against PyTorch: exact against the tanh approximation, where each dips below zero, and the parameter count of a SwiGLU block."""
import math

import numpy as np
import torch
from scipy.special import erf
from torch import nn


def gelu_exact(z):
    return 0.5 * z * (1.0 + erf(z / math.sqrt(2.0)))


def gelu_tanh(z):
    return 0.5 * z * (1.0 + np.tanh(math.sqrt(2.0 / math.pi) * (z + 0.044715 * z ** 3)))


def silu(z):
    return z / (1.0 + np.exp(-z))


z = np.linspace(-8.0, 8.0, 160001)
diff = np.abs(gelu_exact(z) - gelu_tanh(z))
print(f"largest |exact GELU - tanh approximation| on [-8, 8]: {diff.max():.1e} at z = {z[diff.argmax()]:.2f}")
zt = torch.tensor(z, dtype=torch.float64)
print(f"matches torch.nn.functional.gelu: exact {np.abs(nn.functional.gelu(zt).numpy() - gelu_exact(z)).max():.1e}, "
      f"tanh {np.abs(nn.functional.gelu(zt, approximate='tanh').numpy() - gelu_tanh(z)).max():.1e}; "
      f"silu {np.abs(nn.functional.silu(zt).numpy() - silu(z)).max():.1e}")

print("\nwhere each function is lowest (z in [-8, 0]):")
for name, f in (("GELU", gelu_exact), ("SiLU", silu)):
    zz = np.linspace(-8.0, 0.0, 800001)
    v = f(zz)
    print(f"{name}: minimum {v.min():.4f} at z = {zz[v.argmin()]:.3f}")

print("\nslopes at z = 0 (central difference): " + ", ".join(
    f"{n} {(f(1e-6) - f(-1e-6)) / 2e-6:.3f}" for n, f in (("GELU", gelu_exact), ("SiLU", silu), ("sigmoid", lambda t: 1 / (1 + math.exp(-t))))))


class SwiGLU(nn.Module):
    """out = (silu(x W) * (x V)) W2, with no biases, as in the feed-forward blocks of recent language models."""

    def __init__(self, d_model, d_ff):
        super().__init__()
        self.W = nn.Linear(d_model, d_ff, bias=False)
        self.V = nn.Linear(d_model, d_ff, bias=False)
        self.W2 = nn.Linear(d_ff, d_model, bias=False)

    def forward(self, x):
        return self.W2(nn.functional.silu(self.W(x)) * self.V(x))


class PlainFFN(nn.Module):
    def __init__(self, d_model, d_ff):
        super().__init__()
        self.up = nn.Linear(d_model, d_ff, bias=False)
        self.down = nn.Linear(d_ff, d_model, bias=False)

    def forward(self, x):
        return self.down(torch.relu(self.up(x)))


def n_params(m):
    return sum(p.numel() for p in m.parameters())


d = 512
x = torch.randn(4, 16, d)
for d_ff, label in ((4 * d, "d_ff = 4 d"), (int(8 * d / 3), "d_ff = floor(8 d / 3)")):
    print(f"\nd_model = {d}, {label} = {d_ff}: input {tuple(x.shape)} -> SwiGLU output {tuple(SwiGLU(d, d_ff)(x).shape)}")
    print(f"  SwiGLU parameters {n_params(SwiGLU(d, d_ff)):,}   plain ReLU FFN with d_ff = 4 d: {n_params(PlainFFN(d, 4 * d)):,}")

print("\nthe width that keeps the parameter count (no biases): three d x d_ff matrices against two d x 4d")
for d in (512, 4096):
    exact = 8 * d / 3
    rounded = int(math.ceil(int(exact) / 256) * 256)
    print(f"d_model {d}: 8d/3 = {exact:.2f} -> floor {int(exact)} -> rounded up to a multiple of 256: {rounded}")
    print(f"  plain FFN {2 * d * 4 * d:,} parameters; SwiGLU at {int(exact)}: {3 * d * int(exact):,}; at {rounded}: {3 * d * rounded:,}")
```

**Observed output (Python 3.13.14, NumPy 2.5.5, SciPy, PyTorch 2.16.0):**

```text
largest |exact GELU - tanh approximation| on [-8, 8]: 4.7e-04 at z = -2.70
matches torch.nn.functional.gelu: exact 8.9e-16, tanh 8.9e-16; silu 1.8e-15

where each function is lowest (z in [-8, 0]):
GELU: minimum -0.1700 at z = -0.752
SiLU: minimum -0.2785 at z = -1.278

slopes at z = 0 (central difference): GELU 0.500, SiLU 0.500, sigmoid 0.250

d_model = 512, d_ff = 4 d = 2048: input (4, 16, 512) -> SwiGLU output (4, 16, 512)
  SwiGLU parameters 3,145,728   plain ReLU FFN with d_ff = 4 d: 2,097,152

d_model = 512, d_ff = floor(8 d / 3) = 1365: input (4, 16, 512) -> SwiGLU output (4, 16, 512)
  SwiGLU parameters 2,096,640   plain ReLU FFN with d_ff = 4 d: 2,097,152

the width that keeps the parameter count (no biases): three d x d_ff matrices against two d x 4d
d_model 512: 8d/3 = 1365.33 -> floor 1365 -> rounded up to a multiple of 256: 1536
  plain FFN 2,097,152 parameters; SwiGLU at 1365: 2,096,640; at 1536: 2,359,296
d_model 4096: 8d/3 = 10922.67 -> floor 10922 -> rounded up to a multiple of 256: 11008
  plain FFN 134,217,728 parameters; SwiGLU at 10922: 134,209,536; at 11008: 135,266,304
```

What to notice:

- **The tanh approximation is close, not equal:** the largest gap to the exact GELU on $[-8, 8]$ is 4.7e-04, at $z = -2.70$. PyTorch's `gelu` and `gelu(approximate='tanh')` match the two formulas to 9e-16.
- **Both dip below 0.** GELU bottoms out at −0.1700 at $z = -0.752$; SiLU at −0.2785 at $z = -1.278$. Between these points and 0 the slope is negative, and at the minimum it is zero (the thin shaded stripe in the plots).
- **Both have slope 0.5 at 0**, twice the sigmoid's 0.25.

### SwiGLU: the Gate Gets Its Own Weights

A transformer's feed-forward block, in its original form, is two matrices with an activation between them: $\text{FFN}(x) = \text{ReLU}(xW_1)\,W_2$, with a hidden width $d_{ff}$ of $4d$. Shazeer (2020) tried replacing it with *gated linear units*, in which the hidden layer is the element-wise product of two projections of $x$, one of which goes through a nonlinearity. With SiLU as that nonlinearity:

$$\text{FFN}_{\text{SwiGLU}}(x) = \big(\text{SiLU}(xW) \odot (xV)\big)\,W_2$$

![A flow diagram. The input x of shape B by d is multiplied by two matrices W and V of shape d by d_ff. The first product goes through SiLU, then the two results are multiplied element by element, and a third matrix W2 of shape d_ff by d maps the result back to B by d. With d = 4096 and d_ff = 10922 the three matrices hold 134,209,536 weights, against 134,217,728 for a plain block with d_ff = 4d.](images/swiglu-block.svg)

*The three matrices and the shapes between them.*

That is three weight matrices where there were two. Shazeer's paper says: "To keep the number of parameters and the amount of computation constant, we reduce the number of hidden units $d_{ff}$ ... by a factor of 2/3": his base model has $d_{ff} = 3072$ and the gated variants 2048. LLaMA (Touvron et al., 2023) lists the same choice, "SwiGLU activation function... We use a dimension of $\tfrac{2}{3}4d$ instead of $4d$ as in PaLM". The last part of the program above counts it. With no biases, a plain block holds $2 \cdot d \cdot 4d = 8d^2$ weights and a SwiGLU block with $d_{ff} = \lfloor 8d/3 \rfloor$ holds $3 \cdot d \cdot \lfloor 8d/3 \rfloor$, which is $8d^2$ minus a rounding: at $d = 4096$, 134,209,536 against 134,217,728 (8,192 fewer). In practice the width is rounded up to a multiple of a hardware-friendly number such as 256, and then the block is a little bigger, not equal: at $d = 4096$, rounding 10,922 up gives 11,008 and 135,266,304 weights.

---

## 5. Which Activation, When

| Situation | Use | Why, from this module |
| :--- | :--- | :--- |
| A hidden layer of an MLP or CNN you train yourself | ReLU, with He initialisation | slope 1 for positive inputs; cheap; 0.949 to 0.960 test accuracy at depth 10 in section 2 |
| A transformer feed-forward block | the one the architecture uses: GELU, or SwiGLU with $d_{ff} \approx 8d/3$ | smooth, no exactly-flat half; sized for equal parameters (section 4) |
| Units go dead (section 3: many never fire, loss stuck) | lower the learning rate first; then leaky ReLU or GELU | a dead unit has gradient exactly 0 |
| An output that must be a probability in (0, 1), or a gate | sigmoid, in the *output* or *gate*, not stacked in the hidden layers | saturation only hurts when it is repeated layer after layer |
| A bounded, zero-centred signal (some recurrent cells) | tanh | slope 1 at 0; still flat beyond 2.2 |

A table like this is a starting point. The check that does not go out of date is the one from section 2: print the gradient norm of every layer before the first training step.

---

## 6. Exercises

1. **Best case, worst case.** A six-layer sigmoid network has every pre-activation at $z = 0$. By what factor is the gradient multiplied between the output and layer 1 by the activations alone? And if every pre-activation is at $z = 3$?
2. **The slope of GELU.** Differentiate $z\,\Phi(z)$ with the product rule and give $f'(0)$. Where is the slope exactly zero, to three decimals?
3. **Parameter parity.** A model has $d_{\text{model}} = 4096$. How many weights does a plain feed-forward block with $d_{ff} = 4d$ have, how many a SwiGLU block with $d_{ff} = \lfloor 8d/3 \rfloor$, and by how much does rounding the width up to 11,008 change that?
4. **Reading a table.** In the section 2 output, sigmoid's gradient is 0.750 at layer 11 and 5.28e-07 at layer 1. By what factor does it shrink per layer, on average, going back?

<details><summary>Answers</summary>

1. At $z = 0$ the slope is 0.25 at each of six layers: $0.25^6 = 2.44 \times 10^{-4}$, a factor of 4,096. At $z = 3$ the slope is $0.0452$ and $0.0452^6 = 8.5 \times 10^{-9}$, about $1.2 \times 10^8$ times smaller.
2. $f'(z) = \Phi(z) + z\,\phi(z)$, with $\phi$ the normal density. At 0: $\Phi(0) = 0.5$ and $0 \cdot \phi(0) = 0$, so **0.5**: half the ReLU's slope above 0 and twice the sigmoid's peak. It is zero at the dip of section 4, $z \approx -0.752$ (at that rounded point the slope is $-9 \times 10^{-5}$).
3. Plain: $2 \times 4096 \times 16384 = 134{,}217{,}728$. SwiGLU at 10,922: $3 \times 4096 \times 10922 = 134{,}209{,}536$, which is 8,192 fewer. At 11,008: $3 \times 4096 \times 11008 = 135{,}266{,}304$, which is 1,048,576 more than the plain block (0.8% more).
4. Eleven layers, ten steps back: $(5.28 \times 10^{-7} / 0.75)^{1/10} = (7.0 \times 10^{-7})^{0.1} = 0.24$: about a factor of 4 per layer, which is close to the sigmoid's peak slope of 0.25 (the weights, with Glorot scale, change the number a little).

</details>

---

## 7. Common Mistakes and Troubleshooting

- **Judging an activation without its initialisation.** The same sigmoid network trained from weights that are too small or too large behaves differently; the activation and the initialisation are chosen together (Glorot for sigmoid and tanh, He for ReLU and GELU).
- **A sigmoid in the middle of a deep stack because the loss is a probability.** The probability belongs in the *last* layer and in the loss (Module 04), not in every layer.
- **A naive sigmoid.** `1 / (1 + math.exp(-z))` raises an overflow for $z = -1000$; write the two-branch form of section 1.4 or call the library's.
- **Reading dead units off the loss.** A flat loss has other causes. Count the units that never fire (section 3's code does it) and look at the gradient per layer.
- **Changing the width when you change to SwiGLU.** Three matrices at $d_{ff} = 4d$ is a block 50% larger ($12d^2$ weights against $8d^2$) than the one replaced.

---

## 8. Checkpoints and Quiz

<details><summary><strong>Checkpoint 1: Your 12-layer sigmoid network's loss sits at ln 10 and does not move. What do you check first?</strong></summary>

The gradient norm of each layer on one batch. A ratio of 1e-6 or less between the first and last layer (7e-07 in section 2) says the signal is vanishing. Then change the thing it points to: a non-saturating activation (ReLU, GELU) with He initialisation, or a shallower network.

</details>

<details><summary><strong>Checkpoint 2: Half of the units of a ReLU layer output 0 on every example in the validation set. Is that a bug?</strong></summary>

Not necessarily: a unit can be off for every example in a set and on for others, and sparsity is part of the design. It is a problem when the units are off for the *training* set, because then their gradient is exactly 0 and they cannot recover. Count on the training set, as section 3 does, and compare with a run at a lower learning rate.

</details>

Test yourself with the 16-question set [Activation functions and gradient flow](/practice/quiz/nn00-02-activation-gradient-flow/).

---

## 9. Interview Practice

> [!interview]
> Why can't a deep network use only linear layers, and what does the activation add?

<details><summary>What a strong answer covers</summary>

- A composition of affine maps is an affine map: $(xW_1 + b_1)W_2 + b_2 = x(W_1W_2) + (b_1W_2 + b_2)$, so any depth is one layer (section 1.1 does it with numbers).
- The activation makes the function bend; the test for straightness is $f(a) + f(c) = 2f(\text{midpoint})$, which the ReLU network breaks by 2.00 in the example.
- It also decides how the gradient flows back: the slope of the activation multiplies it once per layer.

</details>

> [!interview]
> Your 10-layer network's early layers barely move. How do you tell vanishing gradients from a bug in the data or the loss?

<details><summary>What a strong answer covers</summary>

- Print the weight-gradient norm for every layer on one batch. A smooth exponential rise toward the output (here a factor of about 0.24 per layer for the sigmoid) is the signature; a bug elsewhere does not usually produce a constant ratio.
- Check the activation (saturating? sigmoid or tanh in many layers), the initialisation (a scale that keeps variance), the input scaling (an input far from 0 drives units into flat parts), and for ReLU whether units are dead.
- Fixes in order of cost: input scaling, matching initialisation, a non-saturating activation, residual connections or normalisation (later modules).

</details>

> [!interview]
> What is a dead ReLU, how would you find out you have them, and what do you do?

<details><summary>What a strong answer covers</summary>

- A unit whose input is negative on every training example has output and gradient 0, so its weights never change.
- Count the units that never fire on the training set (section 3 did: 28 to 43 of 64 first-layer units at learning rate 1.0, against 1 to 4 at 0.1).
- Lower the learning rate or warm it up, check the bias initialisation, and consider leaky ReLU or GELU. Say honestly that leaky ReLU is not a cure: at learning rate 2.0 two of three leaky runs diverged.

</details>

> [!interview]
> A colleague moves a transformer from a ReLU feed-forward block to SwiGLU and keeps $d_{ff} = 4d$. What changes?

<details><summary>What a strong answer covers</summary>

- SwiGLU has three matrices where the plain block has two, so at $d_{ff} = 4d$ the block has $12d^2$ weights instead of $8d^2$, 50% more, and about 50% more multiply-adds per token.
- To keep the budget, $d_{ff} = \lfloor 8d/3 \rfloor$, usually rounded up to a multiple of a hardware-friendly number: at $d = 4096$, 10,922 gives 134,209,536 weights against 134,217,728, and 11,008 gives 135,266,304.
- Any quality difference should be compared at equal parameters, which is what Shazeer's paper does.

</details>

### Senior Drill: The Cost of the Slope Product

**Question.** A network has $L$ layers; every pre-activation sits where the activation's slope is $s$. The activations alone scale the gradient by $s^L$. For which $s$ does a gradient of size 1 at the output stay above $10^{-3}$ at layer 1 of a 20-layer network, and what does that say about the sigmoid?

<details><summary>View solution</summary>

We need $s^{20} > 10^{-3}$, so $s > 10^{-3/20} = 10^{-0.15} = 0.708$. The sigmoid's slope never exceeds 0.25, so $0.25^{20} = 9.1 \times 10^{-13}$ at best: no placement of the pre-activations saves it, and only the weights (which also multiply the gradient) could, by being large, which then pushes the units into saturation. For tanh, slope 1 at 0 and below 0.708 beyond $|z| \approx 0.6$; for ReLU, 1 on the active side. This is the arithmetic behind the choice of activation *and* of initialisation: both exist to keep the per-layer factor near 1.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. Each one is a small piece of this module, in plain Python.

- **[Activations That Do Not Overflow](/practice/code/nn00-02-stable-activations/):** sigmoid, softplus, SiLU and GELU that stay finite for every float.
- **[Find Where the Gradient Vanishes](/practice/code/nn00-02-gradient-flow-checker/):** from the pre-activations of each layer, list the layers whose gradient has fallen below a floor.
- **[Dead Unit Monitor](/practice/code/nn00-02-dead-unit-monitor/):** a class that watches batches go by and reports the units that never fire.

---

## Further Reading and Sources

- [Glorot and Bengio, "Understanding the difficulty of training deep feedforward neural networks", AISTATS 2010](https://proceedings.mlr.press/v9/glorot10a.html): the sigmoid, saturation and the initialisation of section 2 (the abstract is quoted above).
- [Krizhevsky, Sutskever and Hinton, "ImageNet Classification with Deep Convolutional Neural Networks", NeurIPS 2012](https://papers.nips.cc/paper_files/paper/2012/hash/c399862d3b9d6b76c8436e924a68c45b-Abstract.html): section 3.1 and Figure 1, the ReLU comparison quoted in "Why This Matters" (read in the paper's PDF).
- [Nair and Hinton, "Rectified Linear Units Improve Restricted Boltzmann Machines", ICML 2010](https://www.cs.toronto.edu/~hinton/absps/reluICML.pdf); [Maas, Hannun and Ng, "Rectifier Nonlinearities Improve Neural Network Acoustic Models", ICML 2013](https://ai.stanford.edu/~amaas/papers/relu_hybrid_icml2013_final.pdf) (leaky ReLU); [He et al., "Delving Deep into Rectifiers", 2015](https://arxiv.org/abs/1502.01852) (PReLU and He initialisation).
- [Hendrycks and Gimpel, "Gaussian Error Linear Units (GELUs)", 2016](https://arxiv.org/abs/1606.08415): the definition and the tanh approximation of section 4.
- [Elfwing, Uchibe and Doya, "Sigmoid-Weighted Linear Units for Neural Network Function Approximation in Reinforcement Learning", 2017](https://arxiv.org/abs/1702.03118) and [Ramachandran, Zoph and Le, "Searching for Activation Functions", 2017](https://arxiv.org/abs/1710.05941): SiLU and Swish.
- [Shazeer, "GLU Variants Improve Transformer", 2020](https://arxiv.org/abs/2002.05202) and [Touvron et al., "LLaMA: Open and Efficient Foundation Language Models", 2023](https://arxiv.org/abs/2302.13971): SwiGLU and the 2/3 rule of section 4.
- [`torch.nn.GELU`](https://pytorch.org/docs/stable/generated/torch.nn.GELU.html), [`torch.nn.SiLU`](https://pytorch.org/docs/stable/generated/torch.nn.SiLU.html) and [`sklearn.datasets.load_digits`](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_digits.html): the library pieces used in the workflows.

## Cheat Sheet

> [!cheatsheet] Activation functions
> ### The moves
> - No activation: $(xW_1 + b_1)W_2 + b_2 = x(W_1W_2) + b'$. Layers collapse to one.
> - Backprop multiplies by the slope per layer: sigmoid $\sigma(1-\sigma)$, tanh $1-\tanh^2$, ReLU 1 or 0, GELU $\Phi(z) + z\phi(z)$, SiLU $\sigma(1 + z(1-\sigma))$.
> - Test a slope by nudging: $(f(z+h) - f(z-h))/2h$.
> - Stable sigmoid: `1/(1+exp(-z))` for $z \ge 0$, `exp(z)/(1+exp(z))` for $z < 0$.
> - SwiGLU: $(\text{SiLU}(xW) \odot xV)\,W_2$, $d_{ff} = \lfloor 8d/3 \rfloor$.
>
> ### Decide
> - Hidden layers you train: ReLU with He init; transformers: GELU or SwiGLU.
> - Sigmoid belongs in an output or a gate, not stacked in hidden layers.
> - Units dead and loss stuck: lower the learning rate first, then leaky ReLU or GELU.
> - Swapping to SwiGLU: shrink $d_{ff}$ to 2/3 of $4d$, or the block grows by 50%.
>
> ### Numbers worth remembering
> - Peak slope: sigmoid 0.25, tanh 1, GELU and SiLU 0.5 at 0.
> - Slope below 0.05 beyond $|z|$ = 2.9 (sigmoid) and 2.2 (tanh).
> - Ten sigmoid layers at their best: $0.25^{10} = 9.5 \times 10^{-7}$.
> - Depth-10 digits network, layer 1 over layer 11: sigmoid 7e-07, tanh 1.3, ReLU 1.4, GELU 2.5.
> - Minimum: GELU −0.1700 at −0.752, SiLU −0.2785 at −1.278.
> - $d = 4096$: plain block 134,217,728 weights, SwiGLU at 10,922 134,209,536.
>
> ### Traps
> - A sigmoid network that sits at loss $\ln 10$ = 2.303 for ten classes: the gradient has vanished.
> - A ReLU unit with input below 0 on all training data has gradient exactly 0 and never recovers.
> - Leaky ReLU does not rescue a learning rate that is too high (NaN at 2.0 in section 3).
> - SwiGLU at $d_{ff} = 4d$ is 50% more weights than the block it replaced.
>
> ### Before you ship
> - [ ] Print the gradient norm of every layer on one batch before training.
> - [ ] Match the initialisation to the activation.
> - [ ] Count the units that never fire on the training set.
> - [ ] When you change the activation, change the width so the parameter count matches.

## Next

Continue to **[Module 03: The Forward Pass as Batched Matrix Multiplications](../03-forward-pass-as-matrix-multiplication/README.md)**, which writes the layer of this module, $f(AW + b)$, for a whole batch at once and counts what it costs in multiply-adds and memory.

[← Previous Module](../01-xor-problem-and-multi-layer-perceptrons/README.md) | [Track Overview](../README.md) | [Next Module →](../03-forward-pass-as-matrix-multiplication/README.md)
