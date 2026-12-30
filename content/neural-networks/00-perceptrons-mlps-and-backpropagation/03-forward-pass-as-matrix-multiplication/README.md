# Module 03: The Forward Pass as Batched Matrix Multiplications

> **Prerequisites:** [Track 00, Module 02: Activation Functions: Sigmoid, Tanh, ReLU, GELU, and SwiGLU](../02-activation-functions-sigmoid-tanh-relu-gelu-swiglu/README.md) · Need a quick shapes & chain-rule refresher? Start with [Math Bridge for Neural Networks](../../../ml/02-math-for-machine-learning/10-math-bridge-for-neural-networks/README.md)  
> **Estimated Reading Time:** 80 minutes with the lab and the programs  
> **Target Audience:** Learners who call `model(x)` and want to know what happens inside it: deep learning engineers, ML engineers who size batches and memory, and backend engineers who serve models and have to explain why a bigger batch is faster per request and slower per answer

> [!TIP]
> **The Golden Rule of the Forward Pass:** **A batch is a matrix with one row per sample, and a layer is one matrix product: $Z = AW + b$.** The shapes tell you whether it is right, $(B, d_{in})\,(d_{in}, d_{out}) \to (B, d_{out})$; the multiply-adds are $B\,d_{in}\,d_{out}$; and a sample never affects another sample's row. The batch changes what each sample costs, because the weights are read once and used $B$ times, and it changes what training must remember, because the activations kept for the backward pass grow with $B$ while the parameters do not.

---

## Why This Matters

In 2017 a Google team described the Tensor Processing Unit, a chip built to run neural networks in the company's data centres (Jouppi et al., arXiv:1704.04760). The paper's Table 1 lists six production applications. The multi-layer perceptrons carry the figure 61% in the column "% of Deployed TPUs in July 2016", the LSTMs 29% and the convolutional networks 5%. The first of them, MLP0, has five fully connected layers and 20 million weights.

The paper explains the central design idea in one sentence: each model needs between 5M and 100M weights, which take time and energy to read, so "the same weights are reused across a batch of independent examples during inference or training, which improves performance". Later it shows the price. For MLP0 the application developer set a limit of 7 ms on the 99th-percentile response time, and the paper's Table 4 lists what each chip could do under it. The CPU ran 16 examples per batch in 7.2 ms (5,482 inferences per second), or 64 per batch in 21.3 ms (13,194 per second). The GPU ran 16 in 6.7 ms (13,461 per second), or 64 in 8.3 ms (36,465 per second). The TPU ran 200 in 7.0 ms (225,000 per second). A bigger batch gave more answers per second and a longer wait for each one.

This module rebuilds that arithmetic at a size you can run. A batch of samples is a matrix, and a layer is one product of two matrices. You will count what the product costs in multiply-adds and in bytes, measure what it costs in time on one 4096 by 4096 layer, see the shape errors that NumPy reports and the ones it does not, and measure what PyTorch keeps in memory for the backward pass.

What you will be able to do after this module:

- Write a forward pass for a batch by hand, as three loops and as one matrix product, and check that a batch gives the same answers as the samples one at a time.
- Read the shapes of every tensor in an MLP, and tell which shape bugs raise an error and which run silently with wrong numbers.
- Count the parameters, multiply-adds and bytes of a network for a batch, and say why a larger batch lowers the cost per sample.
- Say what autograd keeps for the backward pass, how it grows with the batch, and what to change when it does not fit.

---

## 1. Build It Up: From One Sample to a Batch

### 1.1 By Hand: A Batch Is a Matrix

Take a network with three inputs, four hidden units and two outputs. A batch of two samples is a matrix with one row per sample, and each layer has a weight matrix of shape (inputs, outputs) and one bias number per output:

$$X = \begin{bmatrix} 1 & 2 & 3 \\ 0 & -1 & 2 \end{bmatrix}, \quad W_1 = \begin{bmatrix} 1 & 0 & -1 & 2 \\ 2 & 1 & 0 & -1 \\ 0 & 1 & 1 & 1 \end{bmatrix}, \quad b_1 = (0, -1, 1, 0), \qquad W_2 = \begin{bmatrix} 1 & -1 \\ 0 & 2 \\ 1 & 0 \\ -1 & 1 \end{bmatrix}, \quad b_2 = (1, 0)$$

Row 1 of $X W_1$ is $(1, 2, 3)$ times each column of $W_1$: $(1 + 4 + 0,\; 0 + 2 + 3,\; -1 + 0 + 3,\; 2 - 2 + 3) = (5, 5, 2, 3)$. Add $b_1$ and the first row of $Z_1$ is $(5, 4, 3, 3)$. The ReLU keeps it, and the second layer gives $A_1 W_2 + b_2 = (5 + 0 + 3 - 3 + 1,\; -5 + 8 + 0 + 3 + 0) = (6, 6)$.

**Pause here.** Compute the second row of $Z_1$ for the sample $(0, -1, 2)$, then the second row of the output.

<details><summary>Check your answer</summary>

$(0, -1, 2) W_1 = (0 - 2 + 0,\; 0 - 1 + 2,\; 0 + 0 + 2,\; 0 + 1 + 2) = (-2, 1, 2, 3)$, and adding $b_1 = (0, -1, 1, 0)$ gives $Z_1 = (-2, 0, 3, 3)$. The ReLU turns the $-2$ into 0, so $A_1 = (0, 0, 3, 3)$, and $A_1 W_2 + b_2 = (0 + 0 + 3 - 3 + 1,\; 0 + 0 + 0 + 3 + 0) = (1, 3)$. The program below prints the same matrices.

</details>

Two conventions are worth fixing now. Rows are samples, so $W$ has shape $(d_{in}, d_{out})$ and the product is $A W$ and not $W A$. And the bias is a vector of $d_{out}$ numbers that is added to every row. (PyTorch stores the weight the other way round, $(d_{out}, d_{in})$, and multiplies by its transpose; section 2 shows it.)

```python
"""One forward pass on paper, written as code: a batch of 2 samples through a 3 -> 4 -> 2 network.

Standard library only, so it runs in the page.
"""


def matmul(A, B):
    """(m x k) @ (k x n) -> (m x n)."""
    return [[sum(a * b for a, b in zip(row, col)) for col in zip(*B)] for row in A]


def shape(M):
    return (len(M), len(M[0]))


def show(name, M):
    print(f"{name} {shape(M)}: {M}")


X = [[1, 2, 3],
     [0, -1, 2]]                      # B = 2 samples, 3 features each

W1 = [[1, 0, -1, 2],
      [2, 1, 0, -1],
      [0, 1, 1, 1]]                   # (3, 4): one column per hidden unit
b1 = [0, -1, 1, 0]                    # one bias per hidden unit

W2 = [[1, -1],
      [0, 2],
      [1, 0],
      [-1, 1]]                        # (4, 2)
b2 = [1, 0]

show("X ", X)
Z1 = [[z + b for z, b in zip(row, b1)] for row in matmul(X, W1)]   # every row gets the same bias
show("Z1", Z1)
A1 = [[max(0, z) for z in row] for row in Z1]
show("A1", A1)
Z2 = [[z + b for z, b in zip(row, b2)] for row in matmul(A1, W2)]
show("Z2", Z2)

# The same answer one sample at a time: each row of the batch is independent of the others.
for i, row in enumerate(X):
    z1 = [sum(row[k] * W1[k][j] for k in range(3)) + b1[j] for j in range(4)]
    a1 = [max(0, v) for v in z1]
    z2 = [sum(a1[k] * W2[k][j] for k in range(4)) + b2[j] for j in range(2)]
    print(f"sample {i} on its own: {z2}   same as row {i} of Z2: {z2 == Z2[i]}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
X  (2, 3): [[1, 2, 3], [0, -1, 2]]
Z1 (2, 4): [[5, 4, 3, 3], [-2, 0, 3, 3]]
A1 (2, 4): [[5, 4, 3, 3], [0, 0, 3, 3]]
Z2 (2, 2): [[6, 6], [1, 3]]
sample 0 on its own: [6, 6]   same as row 0 of Z2: True
sample 1 on its own: [1, 3]   same as row 1 of Z2: True
```

What to notice:

- **The shapes chain.** $(2, 3)$ times $(3, 4)$ is $(2, 4)$, and $(2, 4)$ times $(4, 2)$ is $(2, 2)$: the inner sizes must be equal, and what is left is the outer sizes.
- **The two rows are independent.** Running each sample on its own gives $(6, 6)$ and $(1, 3)$, the rows of the batch result. The batch is a way of writing many separate passes in one expression, and nothing more.

### 1.2 The Slow Way: Three Loops, and What They Cost

The definition of the product is a sum: $Z_{ij} = b_j + \sum_k X_{ik} W_{kj}$. Written literally it is three loops, over the samples $i$, the output units $j$ and the input features $k$. The inner statement is one multiplication and one addition: a *multiply-add*. The program counts them rather than timing them, so that the number is the same on every machine.

```python
"""The slow way: a layer as three nested loops, and what it costs in multiply-adds.

Standard library only, so it runs in the page. The cost is counted, not timed.
"""
import random


def layer_loops(X, W, b):
    """Z[i][j] = sum_k X[i][k] * W[k][j] + b[j], one multiply-add at a time. Returns Z and the number of multiply-adds."""
    B, d_in, d_out = len(X), len(W), len(W[0])
    Z = [[0.0] * d_out for _ in range(B)]
    count = 0
    for i in range(B):                 # every sample
        for j in range(d_out):         # every output unit
            total = b[j]
            for k in range(d_in):      # every input feature
                total += X[i][k] * W[k][j]
                count += 1
            Z[i][j] = total
    return Z, count


def layer_rows(X, W, b):
    """The same layer, one dot product per (sample, unit): the inner loop is now a single expression."""
    return [[sum(x * w for x, w in zip(row, col)) + bj for col, bj in zip(zip(*W), b)] for row in X]


rng = random.Random(0)
B, d_in, d_out = 3, 4, 5
X = [[rng.uniform(-1, 1) for _ in range(d_in)] for _ in range(B)]
W = [[rng.uniform(-1, 1) for _ in range(d_out)] for _ in range(d_in)]
b = [rng.uniform(-1, 1) for _ in range(d_out)]

Z, count = layer_loops(X, W, b)
same = all(abs(p - q) < 1e-12 for r1, r2 in zip(Z, layer_rows(X, W, b)) for p, q in zip(r1, r2))
print(f"B = {B}, inputs = {d_in}, outputs = {d_out}")
print(f"multiply-adds: {count}  (= B * d_in * d_out = {B * d_in * d_out}); the two versions agree: {same}")
print(f"FLOPs, counting a multiply and an add as one each: {2 * count}, plus {B * d_out} for the bias")

print("\nthe same count for bigger layers (one batch, nothing timed):")
for B, d_in, d_out in [(1, 784, 256), (32, 784, 256), (1024, 784, 256), (1024, 4096, 4096)]:
    print(f"B = {B:5d}, {d_in:5d} -> {d_out:5d}: {B * d_in * d_out:>14,} multiply-adds")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
B = 3, inputs = 4, outputs = 5
multiply-adds: 60  (= B * d_in * d_out = 60); the two versions agree: True
FLOPs, counting a multiply and an add as one each: 120, plus 15 for the bias

the same count for bigger layers (one batch, nothing timed):
B =     1,   784 ->   256:        200,704 multiply-adds
B =    32,   784 ->   256:      6,422,528 multiply-adds
B =  1024,   784 ->   256:    205,520,896 multiply-adds
B =  1024,  4096 ->  4096: 17,179,869,184 multiply-adds
```

What to notice:

- **The count is a product of three sizes:** $B \cdot d_{in} \cdot d_{out} = 3 \cdot 4 \cdot 5 = 60$, plus $B\,d_{out}$ additions for the bias. Counting a multiplication and an addition as one FLOP each, that is $2 \cdot 60 = 120$ FLOPs.
- **The batch multiplies the work.** A layer from 784 to 256 units costs 200,704 multiply-adds for one sample and 205,520,896 for 1,024. One layer of 4,096 by 4,096 on 1,024 samples is 17,179,869,184.

How long does that take in a language with loops? The workflow below times the same layer, $(64, 784)$ times $(784, 256)$, as three loops over NumPy elements, as Python lists with `sum(zip(...))`, and as one matrix product. It prints the best of several runs.

```python
"""The same layer three ways: three Python loops over NumPy elements, Python lists, and one matrix product.

The numbers are timings on one machine (4 BLAS threads) in one run of this file: the ratios, not the digits, are what carries over.
"""
import os

os.environ["OPENBLAS_NUM_THREADS"] = "4"        # fixed, so that other programs on the machine do not change how many threads the matrix product uses
import time

import numpy as np

rng = np.random.default_rng(0)


def best_of(fn, repeats=5):
    """The fastest of several runs: it is the one least disturbed by the rest of the machine."""
    times = []
    for _ in range(repeats):
        start = time.perf_counter()
        fn()
        times.append(time.perf_counter() - start)
    return min(times)


# 1. The same layer, (B, 784) @ (784, 256), as three Python loops and as one matrix product.
B, d_in, d_out = 64, 784, 256
X = rng.normal(size=(B, d_in)).astype(np.float32)
W = rng.normal(size=(d_in, d_out)).astype(np.float32)
b = np.zeros(d_out, dtype=np.float32)


def loops():
    Z = np.empty((B, d_out), dtype=np.float32)
    for i in range(B):
        for j in range(d_out):
            total = b[j]
            for k in range(d_in):
                total += X[i, k] * W[k, j]
            Z[i, j] = total
    return Z


def python_lists():
    Xl, Wl = X.tolist(), W.T.tolist()
    return [[sum(x * w for x, w in zip(row, col)) for col in Wl] for row in Xl]


def one_matmul():
    return X @ W + b


t_loops = best_of(loops, repeats=1)
t_lists = best_of(python_lists, repeats=3)
t_numpy = best_of(one_matmul, repeats=200)
print(f"layer {d_in} -> {d_out}, batch {B}: {B * d_in * d_out:,} multiply-adds")
print(f"  three nested loops over NumPy elements : {t_loops * 1e3:10.1f} ms")
print(f"  Python lists and sum(zip(...))         : {t_lists * 1e3:10.1f} ms")
print(f"  X @ W + b                              : {t_numpy * 1e3:10.4f} ms")
print(f"  loops / matmul = {t_loops / t_numpy:,.0f}x,  lists / matmul = {t_lists / t_numpy:,.0f}x")
print("  results agree:", np.allclose(loops(), one_matmul(), atol=1e-3), np.allclose(python_lists(), one_matmul(), atol=1e-3))
```

**Observed output (Python 3.13.14, NumPy 2.5.5; timings on a shared machine, so yours will differ):**

```text
layer 784 -> 256, batch 64: 12,845,056 multiply-adds
  three nested loops over NumPy elements :     4242.9 ms
  Python lists and sum(zip(...))         :     1088.1 ms
  X @ W + b                              :     0.2524 ms
  loops / matmul = 16,810x,  lists / matmul = 4,311x
  results agree: True True
```

The loops took about four seconds and the matrix product a quarter of a millisecond, a factor of 16,810; the list version was 4,311 times slower. I ran the file five times in all (this output is the fifth): the first ratio ranged from 8,603 to 16,810 and the second from 2,235 to 4,311, because the other jobs on the machine changed. So the honest statement is "thousands of times", not a figure to quote. The reason is that a matrix product is not three Python loops running faster: it is one call into a compiled library (BLAS) that works on blocks of the matrices in the processor's cache and uses vector instructions, and all 12.8 million multiply-adds happen inside that call.

### 1.3 One Change at a Time: From One Layer to a Network You Can Debug

The finished program below is the sum of five small changes to the loops of section 1.2.

1. **Rows instead of loops over samples.** Keep the batch as a list of rows and let the layer take the whole batch, so that one call handles every sample.
2. **Add the bias to every row.** One bias vector of $d_{out}$ numbers, shared by all the rows; this is what NumPy's broadcasting does for `Z + b`.
3. **Apply the activation to every entry.** ReLU is element by element, so it works on a matrix as on a number.
4. **Check the shapes and name the layer.** Before multiplying, compare the inner sizes, and when they differ raise an error that says which layer and which shapes. This costs two lines and saves the hour that a bare "mismatch" message costs.
5. **Count.** Parameters ($d_{in}d_{out} + d_{out}$ per layer) and multiply-adds ($B\,d_{in}d_{out}$) are sums over the layers.

```python
"""The finished forward pass: layers, a batch, shape checks that name the layer, and the counts of parameters and multiply-adds.

Standard library only, so it runs in the page.
"""
import random


class ShapeError(ValueError):
    pass


def shape(M):
    return (len(M), len(M[0]))


def matmul(A, B):
    """(m x k) @ (k x n) -> (m x n); refuses when the inner sizes differ, as NumPy does."""
    if len(A[0]) != len(B):
        raise ShapeError(f"cannot multiply {shape(A)} by {shape(B)}: {len(A[0])} != {len(B)}")
    return [[sum(a * b for a, b in zip(row, col)) for col in zip(*B)] for row in A]


class Dense:
    """One layer: Z = A @ W + b, then an optional activation. W has shape (d_in, d_out), b has d_out numbers."""

    def __init__(self, d_in, d_out, rng, relu=True):
        scale = (2.0 / d_in) ** 0.5
        self.W = [[rng.gauss(0, scale) for _ in range(d_out)] for _ in range(d_in)]
        self.b = [0.0] * d_out
        self.relu = relu

    def forward(self, A):
        Z = matmul(A, self.W)
        if len(self.b) != len(Z[0]):
            raise ShapeError(f"bias has {len(self.b)} numbers but the layer has {len(Z[0])} outputs")
        Z = [[z + b for z, b in zip(row, self.b)] for row in Z]
        return [[max(0.0, z) for z in row] for row in Z] if self.relu else Z

    def n_params(self):
        return len(self.W) * len(self.W[0]) + len(self.b)


class MLP:
    def __init__(self, widths, seed=0):
        rng = random.Random(seed)
        n = len(widths) - 1
        self.layers = [Dense(widths[i], widths[i + 1], rng, relu=i < n - 1) for i in range(n)]

    def forward(self, X):
        A = X
        for number, layer in enumerate(self.layers, start=1):
            try:
                A = layer.forward(A)
            except ShapeError as error:
                raise ShapeError(f"layer {number}: {error}") from None
        return A

    def n_params(self):
        return sum(layer.n_params() for layer in self.layers)

    def multiply_adds(self, batch):
        return sum(batch * len(layer.W) * len(layer.W[0]) for layer in self.layers)


widths = [64, 32, 16, 10]            # the 64 pixels of a digits image in, 10 classes out
net = MLP(widths)
rng = random.Random(1)
batch = [[rng.random() for _ in range(64)] for _ in range(5)]
out = net.forward(batch)
print(f"widths {widths}: a batch of {len(batch)} gives {shape(out)}")
print(f"parameters: {net.n_params()}  (64*32+32 + 32*16+16 + 16*10+10 = {64 * 32 + 32 + 32 * 16 + 16 + 16 * 10 + 10})")
print(f"multiply-adds for this batch: {net.multiply_adds(len(batch))}")

print("\nthree classic shape bugs, and what the check says:")
flat_forgotten = [[rng.random() for _ in range(8)] for _ in range(5)]      # 8 columns: one row of the 8 x 8 image, not all 64
try:
    net.forward(flat_forgotten)
except ShapeError as error:
    print("  forgot to flatten  :", error)
try:
    net.forward([list(col) for col in zip(*batch)])                       # the batch transposed: features as rows
except ShapeError as error:
    print("  batch transposed   :", error)
net.layers[1].b = [0.0] * 5                                                 # a bias of the wrong length
try:
    net.forward(batch)
except ShapeError as error:
    print("  wrong bias length  :", error)
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
widths [64, 32, 16, 10]: a batch of 5 gives (5, 10)
parameters: 2778  (64*32+32 + 32*16+16 + 16*10+10 = 2778)
multiply-adds for this batch: 13600

three classic shape bugs, and what the check says:
  forgot to flatten  : layer 1: cannot multiply (5, 8) by (64, 32): 8 != 64
  batch transposed   : layer 1: cannot multiply (64, 5) by (64, 32): 5 != 64
  wrong bias length  : layer 2: bias has 5 numbers but the layer has 16 outputs
```

What to notice:

- **The counts match the formula:** $64 \cdot 32 + 32 + 32 \cdot 16 + 16 + 16 \cdot 10 + 10 = 2{,}778$ parameters, and a batch of 5 costs 13,600 multiply-adds.
- **Each bug is named with its layer.** Features cut to 8 columns instead of 64, a batch passed with features as rows, and a bias of the wrong length are three different messages, each with the layer number and the sizes.

The lab runs the same arithmetic for four common shape bugs and three networks. Switch a bug on, change the batch size, and read down the layers: some bugs stop at layer 1, some at a later layer, and some run to the end with an output of the right shape and wrong numbers.

<!-- play: shape-tracer -->

---

## 2. Shapes, and Where Their Errors Come From

### The Rule and the Chain

A layer is $(B, a)\,(a, b) \to (B, b)$, then a bias of shape $(b,)$ added to every row. Written for the network of the first workflow below, with a batch of 256:

![A vertical chain of four tensors for a batch of 256: X is 256 by 64, A1 is 256 by 256, A2 is 256 by 128 and the logits Z3 are 256 by 10. Between them are three layers, each with a weight matrix and a bias. The layers have 16,640, 32,896 and 1,290 parameters and 4,194,304, 8,388,608 and 327,680 multiply-adds. The totals are 50,826 parameters and 12,910,592 multiply-adds.](images/shapes-through-the-network.svg)

*The shape of every tensor in one pass, and what each layer costs.*

### Shape Bugs That Raise, and Shape Bugs That Do Not

The workflow below runs the facts of this section in NumPy and PyTorch: the error NumPy raises, a bias bug that does not raise, what a transpose is, how `nn.Linear` stores its weight, and the batch-independence of section 1.1 on a real network.

```python
"""Shape facts you can check in NumPy and PyTorch: the error text, the silent bias bug, transposes, and nn.Linear's weight layout."""
import numpy as np
import torch
from torch import nn

rng = np.random.default_rng(0)

# 1. What NumPy says when the inner sizes differ.
X = rng.normal(size=(32, 28))          # a batch of 32 images, only one row of pixels (28) kept: the flatten was forgotten
W = rng.normal(size=(784, 256))
try:
    X @ W
except ValueError as error:
    print("X @ W:", error)

# 2. A bias of the wrong kind that does NOT fail: shape (B,) added to a (B, D) result broadcasts along the last axis, so it works only when B == D.
for B, D in [(4, 6), (4, 4)]:
    Z = np.zeros((B, D))
    per_sample = np.arange(B, dtype=float)          # meant: one number per sample
    try:
        out = Z + per_sample
        print(f"B = {B}, D = {D}: Z + per_sample has shape {out.shape}; row 0 = {out[0].tolist()}, row 3 = {out[3].tolist()}")
    except ValueError as error:
        print(f"B = {B}, D = {D}: {error}")

# 3. Transposes are views: same memory, different strides.
W = rng.normal(size=(4, 3))
print("\nW   shape", W.shape, "strides", W.strides, "C-contiguous", W.flags["C_CONTIGUOUS"])
print("W.T shape", W.T.shape, "strides", W.T.strides, "C-contiguous", W.T.flags["C_CONTIGUOUS"], "shares memory with W", np.shares_memory(W, W.T))

# 4. PyTorch stores a Linear layer's weight as (out_features, in_features) and computes x @ W.T + b.
layer = nn.Linear(3, 2)
print("\nnn.Linear(3, 2): weight", tuple(layer.weight.shape), "bias", tuple(layer.bias.shape))
x = torch.randn(5, 3)
by_hand = x @ layer.weight.T + layer.bias
print("layer(x) equals x @ weight.T + bias:", torch.allclose(layer(x), by_hand), "  shape", tuple(layer(x).shape))
print("weight.T is contiguous:", layer.weight.T.is_contiguous(), "  weight is contiguous:", layer.weight.is_contiguous())

# 5. A batch is just rows: the result for one sample does not depend on the others.
net = nn.Sequential(nn.Linear(3, 4), nn.ReLU(), nn.Linear(4, 2))
batch = torch.randn(6, 3)
whole = net(batch)
one_by_one = torch.cat([net(batch[i : i + 1]) for i in range(6)])
print("\nbatch of 6 equals six batches of 1:", torch.allclose(whole, one_by_one, atol=1e-6), " largest difference", f"{(whole - one_by_one).abs().max():.1e}")
```

**Observed output (Python 3.13.14, NumPy 2.5.5, PyTorch 2.16.0):**

```text
X @ W: matmul: Input operand 1 has a mismatch in its core dimension 0, with gufunc signature (n?,k),(k,m?)->(n?,m?) (size 784 is different from 28)
B = 4, D = 6: operands could not be broadcast together with shapes (4,6) (4,) 
B = 4, D = 4: Z + per_sample has shape (4, 4); row 0 = [0.0, 1.0, 2.0, 3.0], row 3 = [0.0, 1.0, 2.0, 3.0]

W   shape (4, 3) strides (24, 8) C-contiguous True
W.T shape (3, 4) strides (8, 24) C-contiguous False shares memory with W True

nn.Linear(3, 2): weight (2, 3) bias (2,)
layer(x) equals x @ weight.T + bias: True   shape (5, 2)
weight.T is contiguous: False   weight is contiguous: True

batch of 6 equals six batches of 1: True  largest difference 3.0e-08
```

![Two 4 by 4 grids. The left grid, what was meant, has the value i in every cell of row i: one number per sample. The right grid, what NumPy computed, has the value j in every cell of column j, so all four rows are 0, 1, 2, 3. Below, the error NumPy raises when the batch is 4 and the layer has 6 units: operands could not be broadcast together with shapes (4,6) (4,).](images/bias-broadcast-trap.svg)

*The same line of code, with a batch of 4 and with 4 units in the layer.*

What to notice:

- **The matrix product refuses a wrong size.** Keeping only one row of 28 pixels from each image and sending it to a layer made for 784 inputs gives "Input operand 1 has a mismatch in its core dimension 0 ... (size 784 is different from 28)". Read it as: the second matrix has 784 rows and the first has 28 columns.
- **Broadcasting does not always refuse.** A bias that has one number per sample, shape $(B,)$, added to a $(B, D)$ result lines up with the last axis, so it works only when $B = D$. With $B = 4$ and $D = 6$ NumPy raises an error. With $B = D = 4$ it runs, and every row gets the same four numbers: the answer has the right shape and the wrong values. NumPy's broadcasting rule lines the shapes up from the trailing axis and repeats an axis of size 1.
- **A bug that runs is worse than one that stops.** The same silent pattern appears with the weight stored as $(d_{out}, d_{in})$ when a layer is square, and with the batch passed transposed when $B$ equals the input width. The lab shows both. A practical rule follows: in a shape test, use a batch size that equals none of the widths, such as 7, so that an accidental broadcast fails.
- **A transpose is a view, not a copy.** `W.T` has strides $(8, 24)$ where `W` has $(24, 8)$, shares its memory with `W`, and is no longer C-contiguous. The strides are the number of bytes to step along each axis: reading `W.T[i, j]` is reading `W[j, i]`.
- **PyTorch stores the weight as (out, in).** `nn.Linear(3, 2)` has a weight of shape $(2, 3)$ and computes `x @ weight.T + bias`; the check printed `True`. This is why a weight from a PyTorch checkpoint cannot be dropped into a NumPy forward pass of this module without a transpose.
- **A batch of 6 equals six batches of 1.** The largest difference was $3.0 \times 10^{-8}$, rounding noise in float32. This is the independence of section 1.1 on a real network. (Layers that look across the batch, such as batch normalisation in training mode, break it; a later module treats them.)

---

## 3. What a Pass Costs

### Counting

For one layer with $d_{in}$ inputs and $d_{out}$ outputs on $B$ samples:

| Quantity | Formula | Example: 784 to 512, $B = 128$ |
| :--- | :--- | :---: |
| Parameters | $d_{in}d_{out} + d_{out}$ | 401,920 |
| Multiply-adds | $B\,d_{in}\,d_{out}$ | 51,380,224 |
| FLOPs (2 per multiply-add) | $2B\,d_{in}\,d_{out}$ | 102,760,448 |
| Weight bytes read (float32) | $4\,d_{in}\,d_{out}$ | 1,605,632 |

Each weight is used once per sample, so a batch of $B$ uses each weight $B$ times for one read. The work per byte of weight read is therefore $2B/4 = B/2$ FLOPs for float32 weights, and $2B$ FLOPs for 8-bit weights. A larger batch buys more work for the same memory traffic, which is the TPU paper's sentence in numbers. (The paper's tenth column lists 200 operations per weight byte for MLP0 with a batch of 200; that equals the batch, which is what you get when an operation is one multiply-add and a weight is one byte. That is my reading of the table, not a statement of the paper.)

### Measuring It

The workflow below times one 4096 by 4096 float32 layer (64 MiB of weights) for batch sizes from 1 to 1,024, and then checks whether the transposed view of section 2 costs anything.

```python
"""How long a forward pass takes as the batch grows (one 4096 x 4096 layer), and whether the transposed view that nn.Linear uses costs anything.

The numbers are timings on one machine (4 BLAS threads) in one run of this file: the ratios, not the digits, are what carries over.
"""
import os

os.environ["OPENBLAS_NUM_THREADS"] = "4"        # fixed, so that other programs on the machine do not change how many threads the matrix product uses
import time

import numpy as np

rng = np.random.default_rng(0)


def best_of(fn, repeats=5):
    """The fastest of several runs: it is the one least disturbed by the rest of the machine."""
    times = []
    for _ in range(repeats):
        start = time.perf_counter()
        fn()
        times.append(time.perf_counter() - start)
    return min(times)


# 1. One 4096 x 4096 layer: work per second as the batch grows.
d = 4096
Wbig = rng.normal(size=(d, d)).astype(np.float32)
print(f"\none {d} x {d} float32 layer ({d * d * 4 / 2**20:.0f} MiB of weights): time and throughput by batch size")
print(f"{'batch':>6} {'ms':>9} {'GFLOP/s':>9} {'ms per sample':>14}")
for batch in (1, 4, 16, 64, 256, 1024):
    Xb = rng.normal(size=(batch, d)).astype(np.float32)
    t = best_of(lambda: Xb @ Wbig, repeats=20 if batch < 256 else 5)
    flops = 2 * batch * d * d
    print(f"{batch:6d} {t * 1e3:9.3f} {flops / t / 1e9:9.1f} {t * 1e3 / batch:14.4f}")

# 2. Does the transposed view that nn.Linear uses cost anything? Same product, W stored (out, in).
Wout_in = rng.normal(size=(1024, 1024)).astype(np.float32)           # stored (out, in), as PyTorch does
Wcontig = np.ascontiguousarray(Wout_in.T)                              # a real copy laid out (in, out)
Xc = rng.normal(size=(256, 1024)).astype(np.float32)
t_view = best_of(lambda: Xc @ Wout_in.T, repeats=50)
t_copy = best_of(lambda: Xc @ Wcontig, repeats=50)
t_make = best_of(lambda: np.ascontiguousarray(Wout_in.T), repeats=50)
print(f"\n(256, 1024) @ a 1024 x 1024 weight: using W.T (a view) {t_view * 1e3:.3f} ms, using a contiguous copy {t_copy * 1e3:.3f} ms, making the copy {t_make * 1e3:.3f} ms")
print("same answer:", np.allclose(Xc @ Wout_in.T, Xc @ Wcontig, atol=1e-3))
```

**Observed output (Python 3.13.14, NumPy 2.5.5; timings on a shared machine, so yours will differ):**

```text

one 4096 x 4096 float32 layer (64 MiB of weights): time and throughput by batch size
 batch        ms   GFLOP/s  ms per sample
     1     1.817      18.5         1.8167
     4     6.974      19.2         1.7435
    16     7.494      71.6         0.4683
    64    15.689     136.9         0.2451
   256    49.816     172.4         0.1946
  1024   196.779     174.6         0.1922

(256, 1024) @ a 1024 x 1024 weight: using W.T (a view) 2.968 ms, using a contiguous copy 2.931 ms, making the copy 3.749 ms
same answer: True
```

![Left: time per sample for one 4096 by 4096 float32 layer in NumPy falls from 1.82 ms at batch 1 to 0.19 ms at batch 1024, on a log scale. Right: for the MLP0 application in the TPU paper, a CPU at batch 16 and 64 answers in 7.2 and 21.3 ms at 5,482 and 13,194 inferences per second; a GPU at batch 16 and 64 in 6.7 and 8.3 ms at 13,461 and 36,465; a TPU at batch 200 and 250 in 7.0 and 10.0 ms at 225,000 and 280,000. A dashed line marks the 7 ms response limit.](images/batch-size-and-throughput.svg)

*Left: the table above. Right: Table 4 of the TPU paper.*

What to notice:

- **Time per sample falls as the batch grows.** At batch 1 each sample took 1.82 ms and the layer ran at 18.5 GFLOP/s. At batch 1,024 each sample took 0.19 ms at 174.6 GFLOP/s: about ten times less per sample for the same arithmetic. In five runs of this file the factor between the two ranged from 5.9 to 10.2 and the throughput at batch 1,024 from 85 to 181 GFLOP/s, because the machine was shared with other jobs. The direction held in every run, and the size of the effect depends on the machine.
- **The explanation is consistent with reuse, and this measurement does not prove it.** At batch 1 the layer does 33.5 MFLOP while reading 64 MiB of weights, half a FLOP per byte. If the layer were limited only by reading weights, the 1.82 ms would mean reading them at about 37 GB/s; I did not measure this machine's memory bandwidth, so this is what the number would have to be, not a finding. Thread start-up and call overhead also weigh more on a small product.
- **Latency goes the other way.** The whole batch of 1,024 took 197 ms, against 1.8 ms for one sample. A request that arrives while a batch is being filled or run waits for all of it. That is the shape of the paper's Table 4 (right panel): the batch that gives the throughput is the batch that breaks the response limit, and the CPU and GPU had to choose smaller batches to stay near 7 ms.
- **A transposed view costs nothing, and making it contiguous costs more than it saves.** The product with `W.T` took 2.97 ms and with a contiguous copy 2.93 ms; making the copy took 3.75 ms. In five runs the view and the copy were within 4% of each other either way, and making the copy cost between 0.5 and 1.3 times the product itself. NumPy hands the transposition to the matrix library as a flag. A common piece of advice is to copy a transposed weight into contiguous memory before a hot loop, and a common claim is that a non-contiguous array makes the product several times slower; for this operation, on this machine, neither held.

---

## 4. Memory During Training: What Autograd Keeps

### Parameters Are Fixed, Activations Grow

At inference a layer's input can be thrown away as soon as the next layer has used it. In training, the backward pass needs some of what the forward pass computed, so autograd keeps it until `backward()` has run. The parameters do not depend on the batch; what is kept does, and it grows in direct proportion.

The workflow below uses PyTorch's `saved_tensors_hooks` to list every tensor that autograd stores for the backward pass, counting each storage once and leaving out the parameters. It does this for a $64 \to 256 \to 128 \to 10$ network at batch sizes 64, 256 and 1,024, compares the count with two formulas, and repeats it for a GELU network.

```python
"""What a forward pass costs in parameters, multiply-adds and, when training, in memory kept for the backward pass.

The memory is measured: PyTorch's saved_tensors_hooks reports every tensor that autograd keeps for backward, and each storage is counted once.
"""
import torch
from torch import nn

WIDTHS = [64, 256, 128, 10]        # digits pixels -> two hidden layers -> 10 classes
B = 256

params = sum(a * b + b for a, b in zip(WIDTHS, WIDTHS[1:]))
macs = sum(B * a * b for a, b in zip(WIDTHS, WIDTHS[1:]))
print(f"widths {WIDTHS}, batch {B}")
print(f"parameters: {params:,} = {params * 4 / 1024:.1f} KiB in float32")
print(f"multiply-adds per batch: {macs:,}  (FLOPs, 2 per multiply-add: {2 * macs:,})")


def build(act):
    layers = []
    for i, (a, b) in enumerate(zip(WIDTHS, WIDTHS[1:])):
        layers.append(nn.Linear(a, b))
        if i < len(WIDTHS) - 2:
            layers.append(act())
    return nn.Sequential(*layers)


def kept_for_backward(model, x, y):
    """Bytes of non-parameter storage that autograd keeps alive until backward, each storage counted once."""
    param_ptrs = {p.untyped_storage().data_ptr() for p in model.parameters()}
    seen = {}

    def pack(t):
        storage = t.untyped_storage()
        if storage.data_ptr() not in param_ptrs:
            seen[storage.data_ptr()] = storage.nbytes()
        return t

    with torch.autograd.graph.saved_tensors_hooks(pack, lambda t: t):
        loss = nn.functional.cross_entropy(model(x), y)
    loss.backward()
    return sum(seen.values())


torch.manual_seed(0)
x = torch.randn(B, WIDTHS[0])
y = torch.randint(0, WIDTHS[-1], (B,))

A_and_Z = 4 * B * (WIDTHS[0] + 2 * sum(WIDTHS[1:]))
only_A = 4 * B * sum(WIDTHS)
print(f"\nformula 'keep the input and both Z and A of every layer': {A_and_Z:,} bytes")
print(f"formula 'keep the input and A of every layer':            {only_A:,} bytes")
for name, act in (("ReLU", nn.ReLU), ("GELU", nn.GELU)):
    print(f"measured, hidden activation {name:5s}: {kept_for_backward(build(act), x, y):,} bytes")

print("\nthe measured number grows with the batch (ReLU):")
for b in (64, 256, 1024):
    xb, yb = torch.randn(b, WIDTHS[0]), torch.randint(0, WIDTHS[-1], (b,))
    print(f"batch {b:5d}: {kept_for_backward(build(nn.ReLU), xb, yb):>9,} bytes   (parameters: {params * 4:,} bytes)")
```

**Observed output (Python 3.13.14, PyTorch 2.16.0):**

```text
widths [64, 256, 128, 10], batch 256
parameters: 50,826 = 198.5 KiB in float32
multiply-adds per batch: 12,910,592  (FLOPs, 2 per multiply-add: 25,821,184)

formula 'keep the input and both Z and A of every layer': 872,448 bytes
formula 'keep the input and A of every layer':            468,992 bytes
measured, hidden activation ReLU : 471,044 bytes
measured, hidden activation GELU : 864,260 bytes

the measured number grows with the batch (ReLU):
batch    64:   117,764 bytes   (parameters: 203,304 bytes)
batch   256:   471,044 bytes   (parameters: 203,304 bytes)
batch  1024: 1,884,164 bytes   (parameters: 203,304 bytes)
```

What to notice:

- **The parameters are 203,304 bytes (198.5 KiB) at every batch size, and what is kept is 117,764, then 471,044, then 1,884,164 bytes.** Four times the batch, four times the memory. At batch 1,024 the kept tensors are about nine times the size of the parameters.
- **For ReLU the count matches the formula "the input plus the output of every layer".** That is $4 \cdot 256 \cdot (64 + 256 + 128 + 10) = 468{,}992$ bytes. The measurement is 471,044, which is 2,052 more. The next program lists the tensors to show where they come from.
- **The older rule "keep both $Z$ and $A$ of every layer" is wrong for ReLU.** It predicts 872,448 bytes; the measurement is 471,044. It is close to the measurement for GELU, 864,260, because GELU does keep its input.

The listing of the six tensors that make up the 471,044 bytes:

```python
"""List what autograd keeps for the backward pass of a 64-256-128-10 ReLU network on a batch of 256, tensor by tensor.

PyTorch's saved_tensors_hooks calls `pack` for every tensor that a forward operation stores for the backward pass. Each storage is listed once, and the parameters are left out.
"""
import torch
from torch import nn

torch.manual_seed(0)
model = nn.Sequential(nn.Linear(64, 256), nn.ReLU(), nn.Linear(256, 128), nn.ReLU(), nn.Linear(128, 10))
x = torch.randn(256, 64)
y = torch.randint(0, 10, (256,))

param_storages = {p.untyped_storage().data_ptr() for p in model.parameters()}
kept = {}


def pack(t):
    storage = t.untyped_storage()
    if storage.data_ptr() not in param_storages:
        kept[storage.data_ptr()] = (tuple(t.shape), str(t.dtype).replace("torch.", ""), storage.nbytes())
    return t


with torch.autograd.graph.saved_tensors_hooks(pack, lambda t: t):
    loss = nn.functional.cross_entropy(model(x), y)

print(f"{'shape':>12}  {'dtype':8} {'bytes':>8}")
for shape, dtype, nbytes in kept.values():
    print(f"{str(shape):>12}  {dtype:8} {nbytes:>8,}")
print(f"{'total':>12}  {'':8} {sum(v[2] for v in kept.values()):>8,}")
```

**Observed output (Python 3.13.14, PyTorch 2.16.0):**

```text
       shape  dtype       bytes
   (256, 64)  float32    65,536
  (256, 256)  float32   262,144
  (256, 128)  float32   131,072
   (256, 10)  float32    10,240
      (256,)  int64       2,048
          ()  float32         4
       total            471,044
```

The first four are the input and the outputs of the layers, 468,992 bytes: the $(256, 64)$ input, which the first layer needs to compute the gradient of its weight; the two hidden outputs, which the ReLU and the next layer share (one storage, counted once); and a $(256, 10)$ tensor that the loss function stores. The last two are the 256 integer labels (2,048 bytes) and the loss as a single number (4 bytes), which are the 2,052 extra bytes.

Which activations keep their input as well? The next workflow measures six of them on the same network and batch.

```python
"""Which hidden activations make autograd keep their input Z as well as their output A?

Measured with PyTorch's saved_tensors_hooks; each storage is counted once. The reference is 'the input plus the output A of every layer, plus the 256 labels and one scalar'.
"""
import torch
from torch import nn

WIDTHS = [64, 256, 128, 10]
B = 256
HIDDEN = sum(WIDTHS[1:-1])                  # 384 hidden units in all


def build(act):
    layers = []
    for i, (a, b) in enumerate(zip(WIDTHS, WIDTHS[1:])):
        layers.append(nn.Linear(a, b))
        if i < len(WIDTHS) - 2:
            layers.append(act())
    return nn.Sequential(*layers)


def kept_for_backward(model, x, y):
    param_ptrs = {p.untyped_storage().data_ptr() for p in model.parameters()}
    seen = {}

    def pack(t):
        storage = t.untyped_storage()
        if storage.data_ptr() not in param_ptrs:
            seen[storage.data_ptr()] = storage.nbytes()
        return t

    with torch.autograd.graph.saved_tensors_hooks(pack, lambda t: t):
        loss = nn.functional.cross_entropy(model(x), y)
    loss.backward()
    return sum(seen.values())


torch.manual_seed(0)
x = torch.randn(B, WIDTHS[0])
y = torch.randint(0, WIDTHS[-1], (B,))
base = 4 * B * sum(WIDTHS) + 8 * B + 4              # input and every layer's output, the labels (int64), the loss scalar
one_z = 4 * B * HIDDEN                              # the bytes of every hidden Z, kept once
print(f"input + every A + labels + scalar: {base:,} bytes;  every hidden Z once: {one_z:,} bytes")
for name, act in (("ReLU", nn.ReLU), ("LeakyReLU", nn.LeakyReLU), ("Tanh", nn.Tanh), ("Sigmoid", nn.Sigmoid), ("GELU", nn.GELU), ("SiLU", nn.SiLU)):
    got = kept_for_backward(build(act), x, y)
    print(f"{name:10s} {got:>9,} bytes   extra over the reference: {got - base:>8,}  = {(got - base) / one_z:.1f} x every hidden Z")
```

**Observed output (Python 3.13.14, PyTorch 2.16.0):**

```text
input + every A + labels + scalar: 471,044 bytes;  every hidden Z once: 393,216 bytes
ReLU         471,044 bytes   extra over the reference:        0  = 0.0 x every hidden Z
LeakyReLU    864,260 bytes   extra over the reference:  393,216  = 1.0 x every hidden Z
Tanh         471,044 bytes   extra over the reference:        0  = 0.0 x every hidden Z
Sigmoid      471,044 bytes   extra over the reference:        0  = 0.0 x every hidden Z
GELU         864,260 bytes   extra over the reference:  393,216  = 1.0 x every hidden Z
SiLU         864,260 bytes   extra over the reference:  393,216  = 1.0 x every hidden Z
```

![Left: bytes kept for backward by a 64-256-128-10 ReLU network at batch 64, 256 and 1024: 115, 460 and 1,840 KiB, a constant factor of four per step, against a constant 199 KiB of parameters shown as a dashed line. Right, at batch 256: ReLU, tanh and sigmoid keep 460 KiB; leaky ReLU, GELU and SiLU keep 844 KiB because they also keep every hidden pre-activation.](images/memory-kept-for-backward.svg)

*Left: how what is kept grows with the batch. Right: how it depends on the activation.*

ReLU, tanh and sigmoid keep exactly the reference amount. Leaky ReLU, GELU and SiLU keep 393,216 bytes more: one more copy of every hidden $Z$. For these activations the slope is computed from the input, so the input is stored; for the other three it can be computed from the output, which is stored anyway as the next layer's input. These are the measured facts for these PyTorch operations in this version; another framework or a fused kernel may keep less.

### When It Does Not Fit

The kept memory is $4B \cdot (\text{sum of the widths})$ bytes for a ReLU network in float32, so there are four things to change: the batch, the width and depth, the activation (the measurement above: 460 against 844 KiB), and the number of bytes per number (half precision halves it). There is also a fifth that changes the algorithm. Chen, Xu, Zhang and Guestrin (2016) describe how to keep only some of the layers' outputs and recompute the others during the backward pass. Their abstract says they "design an algorithm that costs O(sqrt(n)) memory to train a n layer network, with only the computational cost of an extra forward pass per mini-batch". That is a trade of time for memory, and the module does not measure it.

---

## 5. Choosing a Batch Size

| Situation | Choice | Why, from this module |
| :--- | :--- | :--- |
| An interactive service with a response limit | The largest batch that still meets the limit | Throughput grows with the batch and so does the wait (the paper's 7 ms limit, section 3) |
| Offline scoring, nobody waits for one answer | As large as memory allows | Time per sample fell about ten times from batch 1 to 1,024 in section 3 |
| Training | The largest that fits, then judge its effect on learning | The kept memory grows with $B$ (section 4); how $B$ changes the learning is a separate question |
| A shape test or a debugging session | A batch equal to no layer width, such as 7 | An equal batch can hide a broadcast bug (section 2) |

The table is a starting point. The two numbers that make it quantitative are the ones the problems below compute: the minimum batch at which the weights are reused enough, and the largest batch whose kept memory fits a budget.

---

## 6. Exercises

1. **Counting.** A network has widths $784 \to 512 \to 256 \to 10$ and runs a batch of 128 in float32. How many parameters does each layer have, how many multiply-adds, how many FLOPs in all, and what share of the multiply-adds is in the first layer?
2. **Memory.** For the same network and batch, how many bytes does autograd keep for the backward pass with ReLU, not counting labels and the loss? How many more with GELU?
3. **Strides.** A float64 array `W` has shape $(4, 3)$ and is stored in C order. What are its strides, at what byte offset from the start is `W[2, 1]`, and which element of `W.T` is the same memory?
4. **Reuse.** With 8-bit weights, how large a batch gives 200 multiply-adds per weight byte? With float32 weights, how large a batch gives 200 FLOPs per weight byte, counting 2 FLOPs per multiply-add?

<details><summary>Answers</summary>

The numbers below were computed by this program, whose output follows.

```python
"""The numbers behind the four exercises of the lesson, computed."""
import numpy as np

# Exercise 1 and 2: widths 784 -> 512 -> 256 -> 10, batch 128, float32, ReLU.
W = [784, 512, 256, 10]
B = 128
params_layers = [a * b + b for a, b in zip(W, W[1:])]
macs_layers = [B * a * b for a, b in zip(W, W[1:])]
print("parameters per layer:", params_layers, "total", sum(params_layers), "=", sum(params_layers) * 4, "bytes")
print("multiply-adds per layer:", macs_layers, "total", sum(macs_layers), " FLOPs", 2 * sum(macs_layers))
print("largest layer share of multiply-adds: %.1f%%" % (100 * max(macs_layers) / sum(macs_layers)))
print("kept for backward, ReLU: input + every A =", 4 * B * sum(W), "bytes; plus labels 8*B =", 8 * B, "and a 4-byte loss")
print("kept for backward, GELU: add every hidden Z:", 4 * B * sum(W[1:-1]), "more ->", 4 * B * (sum(W) + sum(W[1:-1])))

# Exercise 3: strides and an address.
Wm = np.zeros((4, 3))
print("\nW shape", Wm.shape, "strides", Wm.strides, " W.T strides", Wm.T.strides)
print("byte offset of W[2, 1]:", 2 * 24 + 1 * 8, " of W.T[1, 2]:", 1 * 8 + 2 * 24)
Wm[2, 1] = 7.0
print("W.T[1, 2] =", Wm.T[1, 2], "  same memory:", np.shares_memory(Wm, Wm.T))

# Exercise 4: operations per weight byte.
for batch in (1, 64, 200, 400):
    print(f"batch {batch:4d}: multiply-adds per weight byte, 8-bit weights: {batch};  FLOPs per weight byte, float32 weights: {2 * batch / 4:g}")
```

```text
parameters per layer: [401920, 131328, 2570] total 535818 = 2143272 bytes
multiply-adds per layer: [51380224, 16777216, 327680] total 68485120  FLOPs 136970240
largest layer share of multiply-adds: 75.0%
kept for backward, ReLU: input + every A = 799744 bytes; plus labels 8*B = 1024 and a 4-byte loss
kept for backward, GELU: add every hidden Z: 393216 more -> 1192960

W shape (4, 3) strides (24, 8)  W.T strides (8, 24)
byte offset of W[2, 1]: 56  of W.T[1, 2]: 56
W.T[1, 2] = 7.0   same memory: True
batch    1: multiply-adds per weight byte, 8-bit weights: 1;  FLOPs per weight byte, float32 weights: 0.5
batch   64: multiply-adds per weight byte, 8-bit weights: 64;  FLOPs per weight byte, float32 weights: 32
batch  200: multiply-adds per weight byte, 8-bit weights: 200;  FLOPs per weight byte, float32 weights: 100
batch  400: multiply-adds per weight byte, 8-bit weights: 400;  FLOPs per weight byte, float32 weights: 200
```

1. Parameters per layer: $784 \cdot 512 + 512 = 401{,}920$, $512 \cdot 256 + 256 = 131{,}328$ and $256 \cdot 10 + 10 = 2{,}570$, in all 535,818 (2,143,272 bytes). Multiply-adds per layer: $128 \cdot 784 \cdot 512 = 51{,}380{,}224$, then 16,777,216 and 327,680, in all 68,485,120, so 136,970,240 FLOPs. The first layer holds 75.0% of the multiply-adds.
2. With ReLU: $4 \cdot 128 \cdot (784 + 512 + 256 + 10) = 799{,}744$ bytes. GELU also keeps every hidden $Z$: $4 \cdot 128 \cdot (512 + 256) = 393{,}216$ bytes more, 1,192,960 in all. (The labels and the loss add 1,024 and 4 bytes.)
3. Strides $(24, 8)$: a step along a row is 3 numbers of 8 bytes and a step along a column is 8 bytes. `W[2, 1]` is at $2 \cdot 24 + 1 \cdot 8 = 56$ bytes. `W.T` has strides $(8, 24)$, and `W.T[1, 2]` is at $1 \cdot 8 + 2 \cdot 24 = 56$ bytes: the same element. Writing 7.0 into `W[2, 1]` made `W.T[1, 2]` read 7.0.
4. Multiply-adds per weight byte equal the batch when a weight is one byte, so 200. For float32 the FLOPs per weight byte are $2B/4 = B/2$, so $B = 400$.

</details>

---

## 7. Common Mistakes and Troubleshooting

- **Trusting a result because the shapes are right.** The silent bugs of section 2 give the right shape and wrong numbers. Test a layer against a hand-computed row, and test with a batch size that equals no width.
- **A bias of shape $(B,)$ where $(D,)$ was meant.** It broadcasts when $B = D$ and fails otherwise, which makes it a bug that appears only at some batch sizes.
- **Putting a PyTorch weight into a NumPy forward pass without a transpose.** PyTorch stores $(d_{out}, d_{in})$.
- **Copying every transposed weight "for speed".** Section 3 measured a view costing the same as a copy, and making the copy costing about as much as the product.
- **Judging a batch size from one timing.** The section 3 timings varied by a factor of two between runs on a shared machine. Repeat, take the best, and report the conditions.
- **Forgetting that the kept memory scales with the batch.** A model that fits at batch 64 may not fit at batch 1,024, because of the activations and not the parameters (section 4: 115 KiB kept at batch 64 and 1,840 KiB at 1,024, with 199 KiB of parameters in both).
- **Measuring training memory on the parameters.** Count what autograd keeps, and know that the activation function changes it.

---

## 8. Checkpoints and Quiz

<details><summary><strong>Checkpoint 1: The code runs with a batch of 32 and raises a broadcast error with a batch of 16. What is the likeliest cause?</strong></summary>

A bias or another vector of shape $(B,)$ that was meant to be per unit. It lines up with the last axis, so it works only when $B$ equals the width of the layer, which was 32 at some layer. Check the shape of every vector that is added to a $(B, D)$ matrix, and use a batch that equals no width in a test.

</details>

<details><summary><strong>Checkpoint 2: Inference throughput doubled when you doubled the batch, and the 99th-percentile latency rose past the limit. Is this a bug?</strong></summary>

No. It is the trade of section 3. The weights are read once per batch, so a bigger batch gives more samples per second, and every sample in the batch waits for the whole batch. The decision is the largest batch that still meets the limit, as in the TPU paper's Table 4.

</details>

Test yourself with the 16-question set [Forward pass shapes and cost](/practice/quiz/nn00-03-forward-pass-shapes/).

---

## 9. Interview Practice

> [!interview]
> Why do we pass a batch through a network as a matrix instead of looping over the samples?

<details><summary>What a strong answer covers</summary>

- A layer for a batch is $Z = AW + b$ with $A$ of shape $(B, d_{in})$: one matrix product handles every sample, and each row is independent of the others, so the result equals the loop.
- The loop is thousands of times slower in Python (section 1.2: a factor between 8,000 and 17,000 in the runs), because the product is one call into a compiled library, not because the arithmetic is different. The count of multiply-adds is the same, $B\,d_{in}\,d_{out}$.
- A batch also reuses each weight $B$ times for one read, so time per sample falls (about ten times from batch 1 to 1,024 on a 4096 by 4096 layer).

</details>

> [!interview]
> Your forward pass returns an output of the right shape but the numbers are wrong. What shape bugs could do that, and how do you find them?

<details><summary>What a strong answer covers</summary>

- Broadcasting runs when sizes happen to agree: a $(B,)$ bias when $B$ equals the number of units, a weight stored $(d_{out}, d_{in})$ in a square layer, a transposed batch when $B$ equals the input width.
- Test one layer against a hand-computed row; compare a batch with the samples one at a time (they must agree to rounding); use a batch size equal to no width so an accidental broadcast fails.
- Print the shape of every tensor with a named layer, as the section 1.3 program does.

</details>

> [!interview]
> You run an inference service with a 10 ms limit. How do you choose the batch size?

<details><summary>What a strong answer covers</summary>

- Throughput rises with the batch and so does latency, because each request waits for its batch. Measure both at several batch sizes on the target hardware and take the largest batch whose 99th-percentile response is inside the limit.
- Cite the pattern: in the TPU paper's Table 4 the CPU's batch 16 answered in 7.2 ms and its batch 64 in 21.3 ms, with 2.4 times the throughput.
- Also count the time to fill the batch from arriving requests, which is part of the response time; do not rely on one measurement, since timings vary between runs.

</details>

> [!interview]
> Training runs out of memory at batch 1,024 and not at batch 64. What do you try?

<details><summary>What a strong answer covers</summary>

- The parameters do not depend on the batch; what autograd keeps does, in direct proportion (section 4: 460 KiB at batch 256 and 1,840 KiB at 1,024 for a small network).
- Options in order of cost: a smaller batch; an activation that keeps less (ReLU kept 460 KiB against 844 KiB for GELU in the measurement); fewer bytes per number; recomputing activations in the backward pass (Chen et al. 2016: $O(\sqrt n)$ memory for an extra forward pass per mini-batch).
- Say which of these were measured here and which are cited.

</details>

### Senior Drill: The Batch at Which Reuse Pays

**Question.** A device does $P$ FLOP/s and reads its weights from memory at $M$ bytes/s. For a dense layer with float32 weights, from which batch size is the layer limited by arithmetic rather than by reading the weights? Compute it for an example device with 100 TFLOP/s and 1 TB/s, and say what changes with 16-bit weights.

<details><summary>View solution</summary>

A pass does $2B\,d_{in}d_{out}$ FLOPs and reads $4\,d_{in}d_{out}$ bytes, so the arithmetic takes $2B\,d_{in}d_{out}/P$ seconds and the reading takes $4\,d_{in}d_{out}/M$ seconds. Arithmetic dominates when $2B/P \ge 4/M$, that is $B \ge 2P/M$. For $P = 10^{14}$ and $M = 10^{12}$ (an example device, not a real one), $B \ge 200$. With 2-byte weights the reading takes half as long, so the threshold halves: $B \ge 100$. It is the argument of the TPU paper's roofline, and the `min_batch` problem below computes it. A real device also has overheads, and the activations must be read and written too, so measure before using it.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. Each one is a small piece of this module, in plain Python.

- **[Batched Forward Pass with Shape Checks](/practice/code/nn00-03-batch-forward/):** push a batch through dense layers and raise an error that names the first layer whose shapes do not fit.
- **[Parameters and Multiply-Adds of an MLP](/practice/code/nn00-03-layer-cost/):** count the parameters and multiply-adds of a network, find the heaviest layer, and find the batch at which the weights are reused enough.
- **[Memory Kept for the Backward Pass](/practice/code/nn00-03-kept-for-backward/):** the bytes autograd keeps for a batch, which depend on the activation, and the largest batch that fits a budget.

---

## Further Reading and Sources

- [Jouppi et al., "In-Datacenter Performance Analysis of a Tensor Processing Unit", ISCA 2017 (arXiv 1704.04760)](https://arxiv.org/abs/1704.04760): Table 1 (the applications and the batch sizes), Table 4 (latency against throughput for MLP0) and the sentence about reusing weights across a batch, all quoted above (read in the paper's PDF).
- [Chen, Xu, Zhang and Guestrin, "Training Deep Nets with Sublinear Memory Cost", 2016](https://arxiv.org/abs/1604.06174): recomputing activations in the backward pass.
- [`numpy.matmul`](https://numpy.org/doc/stable/reference/generated/numpy.matmul.html) and [NumPy broadcasting](https://numpy.org/doc/stable/user/basics.broadcasting.html): the product and the rule that lines shapes up from the trailing axis.
- [`numpy.ndarray.strides`](https://numpy.org/doc/stable/reference/generated/numpy.ndarray.strides.html): the bytes to step along each axis.
- [`torch.nn.Linear`](https://pytorch.org/docs/stable/generated/torch.nn.Linear.html) (the weight layout of section 2 was checked by running it) and [`sklearn.datasets.load_digits`](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_digits.html), the 8 by 8 images behind the 64 inputs.

## Cheat Sheet

> [!cheatsheet] The forward pass
> ### The moves
> - A batch is a matrix with one row per sample; a layer is $Z = AW + b$, $W$ of shape $(d_{in}, d_{out})$, then the activation.
> - Shapes: $(B, a)\,(a, b) \to (B, b)$; the bias $(b,)$ is added to every row.
> - Multiply-adds: $B\,d_{in}d_{out}$; FLOPs: twice that; parameters: $d_{in}d_{out} + d_{out}$.
> - Kept for backward, ReLU network, float32: $4B \cdot \sum \text{widths}$ bytes (the input and every layer's output).
> - Batch check: a batch must equal the samples one by one, to rounding.
>
> ### Decide
> - Interactive service: the largest batch inside the latency limit. Offline: the largest that fits.
> - Test shapes with a batch that equals no width, such as 7.
> - Out of memory in training: smaller batch, a lighter activation, fewer bytes per number, or recompute activations.
> - Do not copy `W.T` to be contiguous before a matrix product: section 3 measured no gain.
>
> ### Numbers worth remembering
> - 64-256-128-10, batch 256: 50,826 parameters, 12,910,592 multiply-adds, 468,992 bytes kept with ReLU.
> - Work per weight byte: $B/2$ FLOPs for float32, $2B$ for 8-bit weights.
> - TPU paper, MLP0, 7 ms limit: GPU batch 16 in 6.7 ms (13,461 per second), batch 64 in 8.3 ms (36,465).
> - ReLU, tanh and sigmoid keep 460 KiB, leaky ReLU, GELU and SiLU 844 KiB, at batch 256.
>
> ### Traps
> - A $(B,)$ bias works when $B$ equals the width and gives the same bias to every sample.
> - A square layer hides a weight stored $(d_{out}, d_{in})$; PyTorch stores that layout.
> - Timings vary between runs: repeat them and state the machine.
> - Kept memory grows with the batch; the parameters do not.
>
> ### Before you ship
> - [ ] Print the shape of every tensor once, with the layer name.
> - [ ] Compare a batch with the samples one at a time.
> - [ ] Test with a batch that equals no layer width.
> - [ ] Find the largest batch that fits memory and the largest inside the latency limit.

## Next

Continue to **[Module 04: Neural Network Loss Functions](../04-loss-functions-mse-bce-softmax-cross-entropy/README.md)**, which takes the logits $Z_3$ that this module produced and scores them against the labels.

[← Previous Module](../02-activation-functions-sigmoid-tanh-relu-gelu-swiglu/README.md) | [Track Overview](../README.md) | [Next Module →](../04-loss-functions-mse-bce-softmax-cross-entropy/README.md)
