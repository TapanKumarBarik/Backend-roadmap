# Module 06: Backpropagation Derived Step by Step Through an MLP

> **Prerequisites:** [Track 00, Module 05: Computation Graphs and Reverse-Mode Differentiation by Hand](../05-computation-graphs-and-chain-rule-by-hand/README.md)  
> **Estimated Reading Time:** 60 minutes  
> **Target Audience:** Learners who call `loss.backward()` and want to know exactly what it computes: deep learning engineers, ML engineers writing custom layers or losses, and backend engineers who will debug a training job

> [!TIP]
> **The Golden Rule of Backpropagation:** **The backward pass is the forward pass read in reverse, and the only test of it that shapes cannot fool is a gradient check.** An error signal moves back through the *transposed* weights, $\delta^{[l]} = (\delta^{[l+1]} W^{[l+1]T}) \odot f'(Z^{[l]})$, and a weight's gradient is what went into it times the delta of what it fed, $\frac{1}{B} A^{[l-1]T} \delta^{[l]}$. When a weight matrix is square, a missing transpose has the right shape, trains, and is wrong. Compare every gradient you write by hand with finite differences, on a tiny network, before you trust it.

---

## Workshop · Two clocks, one shared estimate

The café predicts four minutes for coffee and three for food. The actual times are three and five. Which way should the shared estimate move?

A café manager collects feedback from two counters. Multiply each correction by how much that counter relies on the shared estimate, add them, then send the total upstream.

| Exercise | Related chapter | What to test |
| --- | --- | --- |
| Receipt | 00:02:18 | Could the total cost alone recover both errors? |
| Shared paths | 00:29:05 | What bug would give a result of −8? |
| All seven | 00:36:36 | Why are u and b equal in this receipt? |

**Try it.** Drop the coffee path in Gradient check. Identify which three derivatives fail. Then try the final receipt where both paths cancel.

The [illustrated guide](/notes/genai/backprop.pdf) includes the calculations, a paper walkthrough and interview questions. Extract the [offline workshop](/downloads/genai/backprop-workshop.zip), open `index.html` for the exercises and run `python workshop.py` for the reference example. Run python tape.py for an independent reverse pass. Print worksheet.md or fill in a copy before checking the answer key.

## Why This Matters

In October 1986 David Rumelhart, Geoffrey Hinton and Ronald Williams published a four-page paper in *Nature*, "Learning representations by back-propagating errors". Its abstract describes the method in two sentences: "The procedure repeatedly adjusts the weights of the connections in the network so as to minimize a measure of the difference between the actual output vector of the net and the desired output vector. As a result of the weight adjustments, internal 'hidden' units which are not part of the input or output come to represent important features of the task domain". The second sentence is the point: nobody tells the hidden units what to compute; the error that reaches them from the output is enough to shape them. Backpropagation is that error, carried back through the network by the chain rule, and every deep learning framework runs it on every training step. Baydin and colleagues, surveying the field, call automatic differentiation "a family of techniques similar to but more general than backpropagation", and note that machine learning and the automatic-differentiation community "have independently discovered each other's results".

The arithmetic is short: a few matrix products. That is exactly why the failures are quiet. When you write a custom layer, a loss, or a fused kernel, the backward pass is yours to get right, and a wrong one does not crash. This module builds the method on one example you can do by hand, derives the four equations for any number of layers, and spends a whole section on the test that catches the bug that shapes cannot: a weight matrix that is square lets $\delta W$ and $\delta W^T$ both fit, and in section 3 that mistake leaves the network *training*, to a loss about 2.6 times higher than it should reach, while a gradient check reports a relative error of 0.89 on the first layer.

What you will be able to do after this module:

- Compute every delta and every gradient of a small network by hand, and check them against the slow way.
- Derive the four equations of backpropagation for a batch and any number of layers, and check every shape.
- Write a gradient check, choose its step size, and use it to localise a bug to a layer.
- Say what backpropagation has to keep in memory, and why gradients shrink in a deep sigmoid network.

---

## 1. Build It Up: From One Example to the Four Equations

### 1.1 By Hand: A 2-2-1 Network

Take the smallest network that has a hidden layer: two inputs, two hidden units, one output. Every unit adds up its weighted inputs and a bias (the **pre-activation** $z$), then applies a function (the **activation** $a$). The hidden units use the sigmoid $\sigma(z) = 1/(1 + e^{-z})$ and so does the output, which we read as the probability that $y = 1$. The loss of one example is the cross-entropy $L = -[\,y \ln a_2 + (1 - y)\ln(1 - a_2)\,]$.

One example, and nine numbers that are the parameters: the input is $x = (1.0,\ 0.5)$, the target $y = 1$, and

$$W_1 = \begin{bmatrix} 0.4 & -0.3 \\ 0.2 & 0.7 \end{bmatrix},\quad b_1 = \begin{bmatrix} 0.1 & -0.1 \end{bmatrix},\quad W_2 = \begin{bmatrix} 0.6 \\ -0.5 \end{bmatrix},\quad b_2 = 0.05$$

**Forward**, left to right, keeping every number:

| Quantity | Calculation | Value |
| :--- | :--- | :---: |
| $z_{1,1}$ | $1.0 \times 0.4 + 0.5 \times 0.2 + 0.1$ | 0.6000 |
| $z_{1,2}$ | $1.0 \times (-0.3) + 0.5 \times 0.7 - 0.1$ | −0.0500 |
| $a_{1,1},\ a_{1,2}$ | $\sigma(0.6),\ \sigma(-0.05)$ | 0.6457, 0.4875 |
| $z_2$ | $0.6457 \times 0.6 + 0.4875 \times (-0.5) + 0.05$ | 0.1936 |
| $a_2$ | $\sigma(0.1936)$ | 0.5483 |
| $L$ | $-\ln 0.5483$, because $y = 1$ | 0.6010 |

The network says 0.55 where the answer is 1. **Backward**: how does $L$ change if each parameter moves? Start at the end and write $\delta = \partial L / \partial z$ for the **error signal** of each unit, the derivative of the loss with respect to its pre-activation.

- At the output, $\frac{\partial L}{\partial a_2} = -\frac{y}{a_2} + \frac{1-y}{1-a_2}$ and $\frac{\partial a_2}{\partial z_2} = a_2(1 - a_2)$. Multiply them: $\delta_2 = a_2 - y = 0.5483 - 1 = -0.4517$. The ugly parts cancel, which is why a sigmoid is paired with cross-entropy.
- Each hidden unit reaches the loss only through the output. The output delta travels back along the weight that connects them and is scaled by the slope of the hidden unit's own activation, $\sigma'(z) = a(1-a)$: $\delta_{1,j} = \delta_2 \times W_{2,j} \times a_{1,j}(1 - a_{1,j})$. That gives $-0.4517 \times 0.6 \times 0.2288 = -0.0620$ and $-0.4517 \times (-0.5) \times 0.2498 = +0.0564$.
- A weight's gradient is the value that went in, times the delta of the unit it feeds: $\frac{\partial L}{\partial W_{2,j}} = a_{1,j}\,\delta_2$ gives $-0.2917$ and $-0.2202$; $\frac{\partial L}{\partial W_{1,ij}} = x_i\,\delta_{1,j}$ gives $-0.0620$ for the weight from $x_1$ to the first hidden unit; a bias gradient is just its delta, $\frac{\partial L}{\partial b_2} = -0.4517$.

The four weights of $W_1$ and the two biases of $b_1$ follow from the two hidden deltas. The picture puts the forward values and the deltas on the network:

![The 2-2-1 network with its numbers. Inputs 1.0 and 0.5 feed two hidden units with activations 0.646 and 0.488, which feed one output of 0.548. Above the units are the error signals: minus 0.452 at the output, minus 0.062 and plus 0.056 at the hidden units.](images/network-221-values-and-deltas.svg)

*The same numbers as the table. Forward values sit in the circles, the error signals above them, and the line widths are the sizes of the nine gradients.*

### 1.2 The Slow Way: Nudge Every Parameter

Is $-0.0620$ right? There is a way to find out that needs no calculus. Nudge one weight up by a tiny $\epsilon$, run the whole forward pass, and see what the loss does; nudge it down; the difference of the two losses divided by $2\epsilon$ is the slope. This is a **finite difference**, and it works for any program that computes a loss. Its cost is the problem: two forward passes per parameter. This network has nine, so the slow way needs 18 forward passes, and a network with a million parameters would need two million for a single gradient, for one step of training. Finite differences are a *test*, not a method.

### 1.3 One Change: Reuse the Deltas

Look at the backward calculation above for what it shares. The output delta $\delta_2$ appears in three gradients ($W_{2,1}$, $W_{2,2}$, $b_2$) and in both hidden deltas; each hidden delta appears in the three gradients that feed that unit. Nothing is computed twice. That is the change: instead of asking "how does the loss respond to this one weight?" nine times, ask once per *unit* "how does the loss respond to this unit's input?" and derive every weight's gradient from that. For $L$ layers the deltas are computed from the last layer to the first, each from the one after it, and the whole gradient costs one backward pass, of the same order as the forward one (Exercise 5 counts it).

The program below is the whole thing: the forward pass, the backward pass written exactly as above, the slow way as a check, and a short run of gradient descent. It uses only the standard library, so it runs in the page.

```python
"""Backpropagation on a 2-2-1 network: the numbers of section 1, the slow way and the fast way.

Standard library only, so it runs in the page.
"""
import math

NAMES = ["W1[0][0]", "W1[0][1]", "W1[1][0]", "W1[1][1]", "b1[0]", "b1[1]", "W2[0]", "W2[1]", "b2"]
THETA = [0.4, -0.3, 0.2, 0.7, 0.1, -0.1, 0.6, -0.5, 0.05]
X = [1.0, 0.5]
Y = 1.0


def sigmoid(z):
    return 1.0 / (1.0 + math.exp(-z))


def forward(theta, x):
    """Two sigmoid hidden units, one sigmoid output. Returns every intermediate value, because the backward pass needs them."""
    w11, w12, w21, w22, b1a, b1b, v1, v2, c = theta
    z1 = [x[0] * w11 + x[1] * w21 + b1a, x[0] * w12 + x[1] * w22 + b1b]
    a1 = [sigmoid(z) for z in z1]
    z2 = a1[0] * v1 + a1[1] * v2 + c
    return z1, a1, z2, sigmoid(z2)


def loss(theta, x, y):
    """Binary cross-entropy of one example."""
    a2 = forward(theta, x)[3]
    return -(y * math.log(a2) + (1 - y) * math.log(1 - a2))


def backward(theta, x, y):
    """The error signal delta of each layer, then the gradient of every parameter."""
    z1, a1, z2, a2 = forward(theta, x)
    v = theta[6:8]
    delta2 = a2 - y                                        # output layer: sigmoid + cross-entropy
    delta1 = [delta2 * v[j] * a1[j] * (1 - a1[j]) for j in range(2)]   # pull back through W2, then through the sigmoid
    grads = [x[0] * delta1[0], x[0] * delta1[1], x[1] * delta1[0], x[1] * delta1[1],   # dL/dW1[i][j] = x[i] * delta1[j]
             delta1[0], delta1[1],                                                      # dL/db1[j] = delta1[j]
             a1[0] * delta2, a1[1] * delta2, delta2]                                    # dL/dW2[j] = a1[j] * delta2, dL/db2 = delta2
    return delta2, delta1, grads


def numeric_gradient(theta, x, y, eps=1e-5):
    """The slow way: nudge each parameter up and down and watch the loss. Two forward passes per parameter."""
    grads = []
    for k in range(len(theta)):
        up, down = theta[:], theta[:]
        up[k] += eps
        down[k] -= eps
        grads.append((loss(up, x, y) - loss(down, x, y)) / (2 * eps))
    return grads


z1, a1, z2, a2 = forward(THETA, X)
print(f"hidden pre-activations z1 = {z1[0]:.4f}, {z1[1]:.4f}   activations a1 = {a1[0]:.4f}, {a1[1]:.4f}")
print(f"output pre-activation z2 = {z2:.4f}   prediction a2 = {a2:.4f}   target y = {Y}   loss = {loss(THETA, X, Y):.4f}")

delta2, delta1, grads = backward(THETA, X, Y)
print(f"delta2 = a2 - y = {delta2:.4f}   delta1 = {delta1[0]:.4f}, {delta1[1]:.4f}")

numeric = numeric_gradient(THETA, X, Y)
print()
print("parameter   backprop     numeric     agree to 9 decimals")
for name, g, n in zip(NAMES, grads, numeric):
    print(f"{name:<9} {g:10.6f}  {n:10.6f}  {abs(g - n) < 1e-9}")
print(f"the slow way used {2 * len(THETA)} forward passes; backprop used 1 forward and 1 backward")

# One step downhill, a few times: the loss of this single example falls.
theta = THETA[:]
print()
for step in range(1, 201):
    theta = [p - 0.5 * g for p, g in zip(theta, backward(theta, X, Y)[2])]
    if step in (1, 10, 50, 200):
        print(f"after {step:3d} steps: loss {loss(theta, X, Y):.4f}   prediction {forward(theta, X)[3]:.4f}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
hidden pre-activations z1 = 0.6000, -0.0500   activations a1 = 0.6457, 0.4875
output pre-activation z2 = 0.1936   prediction a2 = 0.5483   target y = 1.0   loss = 0.6010
delta2 = a2 - y = -0.4517   delta1 = -0.0620, 0.0564

parameter   backprop     numeric     agree to 9 decimals
W1[0][0]   -0.062011   -0.062011  True
W1[0][1]    0.056432    0.056432  True
W1[1][0]   -0.031005   -0.031005  True
W1[1][1]    0.028216    0.028216  True
b1[0]      -0.062011   -0.062011  True
b1[1]       0.056432    0.056432  True
W2[0]      -0.291669   -0.291669  True
W2[1]      -0.220224   -0.220224  True
b2         -0.451740   -0.451740  True
the slow way used 18 forward passes; backprop used 1 forward and 1 backward

after   1 steps: loss 0.4427   prediction 0.6423
after  10 steps: loss 0.1052   prediction 0.9002
after  50 steps: loss 0.0202   prediction 0.9800
after 200 steps: loss 0.0046   prediction 0.9954
```

What to notice:

- **The numbers are the table of section 1.1:** $z_1 = (0.6000, -0.0500)$, $a_1 = (0.6457, 0.4875)$, $a_2 = 0.5483$, loss 0.6010, $\delta_2 = -0.4517$, $\delta_1 = (-0.0620, 0.0564)$.
- **Backpropagation and the slow way agree on all nine parameters** to nine decimals. The slow way took 18 forward passes; backpropagation took one forward and one backward.
- **Walking against the gradient works.** With a step of 0.5 the loss of this one example falls from 0.6010 to 0.4427 after one step, and the prediction moves from 0.5483 to 0.9954 after 200.

### 1.4 How Small Should the Nudge Be?

The slow way has a setting, the size of the nudge $\epsilon$, and it is easy to choose badly. Too large and the line through the two points is not the tangent; too small and the two losses are almost equal, and subtracting almost-equal numbers throws away digits. The next program takes one weight of the same network and compares both ways of nudging (one-sided, $(L(w+\epsilon) - L(w))/\epsilon$, and central, $(L(w+\epsilon) - L(w-\epsilon))/2\epsilon$) with the backpropagation value, for $\epsilon$ from 0.1 down to $10^{-14}$.

```python
"""How small should the nudge of a gradient check be? The same 2-2-1 network, one weight, the nudge from 0.1 down to 1e-14.

Standard library only, so it runs in the page.
"""
import math

THETA = [0.4, -0.3, 0.2, 0.7, 0.1, -0.1, 0.6, -0.5, 0.05]   # W1 (row by row), b1, W2, b2 of the 2-2-1 network
X, Y = [1.0, 0.5], 1.0


def sigmoid(z):
    return 1.0 / (1.0 + math.exp(-z))


def loss(theta, x=X, y=Y):
    w11, w12, w21, w22, b1a, b1b, v1, v2, c = theta
    a = [sigmoid(x[0] * w11 + x[1] * w21 + b1a), sigmoid(x[0] * w12 + x[1] * w22 + b1b)]
    p = sigmoid(a[0] * v1 + a[1] * v2 + c)
    return -(y * math.log(p) + (1 - y) * math.log(1 - p))


# The backprop value of dL/dW1[0][0]: x0 * delta1[0], with delta1[0] = (a2 - y) * W2[0] * a1[0] * (1 - a1[0]).
a1 = sigmoid(X[0] * 0.4 + X[1] * 0.2 + 0.1)
a1b = sigmoid(X[0] * -0.3 + X[1] * 0.7 - 0.1)
a2 = sigmoid(a1 * 0.6 + a1b * -0.5 + 0.05)
exact = X[0] * (a2 - Y) * 0.6 * a1 * (1 - a1)

print(f"backprop: dL/dW1[0][0] = {exact:.10f}")
print("   nudge   one-sided error   central error")
for k in range(1, 15):
    eps = 10.0 ** -k
    up, down = THETA[:], THETA[:]
    up[0] += eps
    down[0] -= eps
    one_sided = (loss(up) - loss(THETA)) / eps
    central = (loss(up) - loss(down)) / (2 * eps)
    print(f"   1e-{k:02d}   {abs(one_sided - exact):13.1e}   {abs(central - exact):13.1e}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
backprop: dL/dW1[0][0] = -0.0620106076
   nudge   one-sided error   central error
   1e-01         1.2e-03         3.2e-05
   1e-02         1.1e-04         3.2e-07
   1e-03         1.1e-05         3.2e-09
   1e-04         1.1e-06         3.2e-11
   1e-05         1.1e-07         2.8e-12
   1e-06         1.1e-08         6.9e-11
   1e-07         9.9e-10         4.3e-10
   1e-08         1.1e-08         5.4e-09
   1e-09         1.2e-07         4.4e-08
   1e-10         9.0e-07         2.1e-07
   1e-11         6.5e-06         1.0e-05
   1e-12         1.6e-04         5.1e-05
   1e-13         2.4e-03         7.2e-04
   1e-14         1.6e-02         9.5e-04
```

![Log-log chart of the error of a finite-difference gradient against the size of the nudge from 0.1 to 1e-14. The one-sided error falls with the nudge down to about 1e-7 and then rises; the central error falls faster, bottoms out at about 3e-12 near a nudge of 1e-5, and then rises as rounding takes over.](images/nudge-size-gradient-check.svg)

*Both curves are V-shaped: the arithmetic of a slope on the left, the arithmetic of a computer on the right. The central difference reaches a much lower floor.*

What to notice:

- **Central beats one-sided.** The central error falls by a factor of 100 per factor of 10 in the nudge (it is proportional to $\epsilon^2$); the one-sided error falls only by 10 (proportional to $\epsilon$).
- **There is a floor.** The best central error here is 2.8e-12 at $\epsilon = 10^{-5}$. Below it the error climbs again, and at $10^{-14}$ the one-sided slope is off by 1.6e-02 against a true value of 0.062, a quarter of it. A good default for `float64` is $10^{-5}$ to $10^{-6}$ for a central difference, and a `float32` network cannot be checked this way at all.

### 1.5 Try It: Step Through the Backward Pass

<!-- play: nn-backprop-stepper -->

The lab above is this network with the same numbers. Press **Next step** and read the sentence under the picture: the forward values appear in the circles, then the output delta, then the hidden deltas (above the circles), then the gradients (the widths of the lines), then the update. Change the target to $y = 0$ and watch every sign flip. Switch the hidden units to tanh and see that only the slope factor in the hidden deltas changes. **Check with the slow way** runs the 18 forward passes in your browser.

---

## 2. The Four Equations for Any Number of Layers

Now a network of $L$ layers and a **batch** of $B$ examples. The example above becomes matrix products, and the four steps become four equations. Index layers $l = 1, \dots, L$; $d_l$ is the number of units in layer $l$ and $d_0$ the number of inputs. With the batch as rows:

$$Z^{[l]} = A^{[l-1]} W^{[l]} + \mathbf{1}\, b^{[l]}, \qquad A^{[l]} = f^{[l]}(Z^{[l]}), \qquad A^{[0]} = X$$

The shapes: $X$ is $B \times d_0$, $W^{[l]}$ is $d_{l-1} \times d_l$, $b^{[l]}$ is $1 \times d_l$ (the same row added to all $B$ rows), $Z^{[l]}$ and $A^{[l]}$ are $B \times d_l$. The loss is the mean over the batch, $L = \frac{1}{B}\sum_i L_i$. The error signal is the per-example derivative with respect to the pre-activation, $\delta^{[l]}_{ij} = \partial L_i / \partial Z^{[l]}_{ij}$, a $B \times d_l$ matrix. It is **not** divided by $B$: the $\frac{1}{B}$ is applied exactly once, in the weight and bias gradients.

| | Equation | What it says |
| :--- | :--- | :--- |
| **E1** | $\delta^{[L]} = A^{[L]} - Y$ | The output error. True for softmax with cross-entropy, sigmoid with binary cross-entropy, and a linear output with $\tfrac12$ squared error. |
| **E2** | $\delta^{[l]} = \left(\delta^{[l+1]} (W^{[l+1]})^T\right) \odot f'(Z^{[l]})$ | Pull the error back through the transposed weights, then through the slope of this layer's activation. |
| **E3** | $\dfrac{\partial L}{\partial W^{[l]}} = \dfrac{1}{B}\,(A^{[l-1]})^T \delta^{[l]}$ | What went in, times the delta of what it fed, summed over the batch. |
| **E4** | $\dfrac{\partial L}{\partial b^{[l]}} = \dfrac{1}{B}\sum_i \delta^{[l]}_{i,:}$ | The bias sees the delta directly: add up the rows. |

Section 1 was these four equations for $B = 1$, $L = 2$.

### Why E1: Softmax and Cross-Entropy

With softmax outputs $A_{ik} = e^{Z_{ik}} / \sum_j e^{Z_{ij}}$ and $L_i = -\sum_k Y_{ik}\ln A_{ik}$, the chain rule over all outputs, with $\partial A_{ij}/\partial Z_{ik} = A_{ij}(\mathbb{1}[j=k] - A_{ik})$, gives

$$\frac{\partial L_i}{\partial Z_{ik}} = \sum_j \left(-\frac{Y_{ij}}{A_{ij}}\right) A_{ij}\left(\mathbb{1}[j=k] - A_{ik}\right) = -Y_{ik} + A_{ik}\sum_j Y_{ij} = A_{ik} - Y_{ik}$$

because a one-hot row of $Y$ sums to 1. The softmax Jacobian and the logarithm cancel, as the sigmoid and the cross-entropy did in section 1.1. This is also why the loss is computed from the logits in a library (Module 04): the stable form and this gradient come together.

### Why E2: A Delta Is Pulled Back Through the Weights

Unit $j$ of layer $l$ influences the loss through every unit $k$ of layer $l+1$ that it feeds, with $Z^{[l+1]}_{ik} = \sum_m A^{[l]}_{im} W^{[l+1]}_{mk} + b_k$. Sum over those paths:

$$\frac{\partial L_i}{\partial A^{[l]}_{ij}} = \sum_k \frac{\partial L_i}{\partial Z^{[l+1]}_{ik}}\frac{\partial Z^{[l+1]}_{ik}}{\partial A^{[l]}_{ij}} = \sum_k \delta^{[l+1]}_{ik} W^{[l+1]}_{jk} = \left(\delta^{[l+1]} (W^{[l+1]})^T\right)_{ij}$$

The sum runs over the *second* index of $W$, and a matrix product sums over the first index of the right-hand matrix: that is the whole reason for the transpose. Multiply by the local slope $f'(Z^{[l]}_{ij})$ to go from $A$ to $Z$. In section 1.1 this was $\delta_2 \times W_{2,j} \times a(1-a)$ with one output unit, so the sum had a single term.

### Why E3 and E4: Weights Collect Over the Batch

$W^{[l]}_{jk}$ touches example $i$ only through $Z^{[l]}_{ik}$, and $\partial Z^{[l]}_{ik}/\partial W^{[l]}_{jk} = A^{[l-1]}_{ij}$. So $\frac{\partial L}{\partial W_{jk}} = \frac{1}{B}\sum_i A^{[l-1]}_{ij}\,\delta^{[l]}_{ik}$, which is the $(j,k)$ entry of $(A^{[l-1]})^T \delta^{[l]}$: the sum over $i$ is the inner dimension of the product. The bias has $\partial Z_{ik}/\partial b_k = 1$, which leaves the sum of the delta column.

### The Shape Contract

Every product above must produce the shape of the thing it is a gradient of. Audit them in this order:

| Product | Shapes | Result |
| :--- | :--- | :--- |
| $A^{[l-1]} W^{[l]}$ (forward) | $(B, d_{l-1}) \times (d_{l-1}, d_l)$ | $(B, d_l)$ |
| $\delta^{[l+1]} (W^{[l+1]})^T$ (E2) | $(B, d_{l+1}) \times (d_{l+1}, d_l)$ | $(B, d_l)$ |
| $(A^{[l-1]})^T \delta^{[l]}$ (E3) | $(d_{l-1}, B) \times (B, d_l)$ | $(d_{l-1}, d_l)$, the shape of $W^{[l]}$ |
| sum of $\delta^{[l]}$ over rows (E4) | $(B, d_l) \to (1, d_l)$ | the shape of $b^{[l]}$ |

The shapes check the *transposes* only when the dimensions differ. If $d_{l+1} = d_l$, then $\delta W$ and $\delta W^T$ have the same shape and both run. If $B = d_{l-1}$, then $A^T \delta$ and $A \delta$ can too. The next section is about what that costs.

---

## 3. Checking a Backward Pass: The Transpose That Fits

A **gradient check** compares your backward pass with the slow way of section 1.2, parameter by parameter, and reports the relative error $\lVert g_{\text{backprop}} - g_{\text{numeric}} \rVert / (\lVert g_{\text{backprop}} \rVert + \lVert g_{\text{numeric}} \rVert)$. The next program does it for a network with three weight layers, sizes 4-6-6-3, with the batched equations E1 to E4, ReLU on the two hidden layers, softmax and cross-entropy at the end, a batch of 8 random examples. The hidden weight matrix $W_2$ is $6 \times 6$, square on purpose. The program runs the backward pass twice: as written, and with one transpose left out in the step that makes $\delta_1$ (`delta2 @ W2` where it should be `delta2 @ W2.T`).

*Illustrative scenario: the batch, the weights and the targets are random numbers from a seeded generator, not data from any real project. Every number below is from the run.*

```python
"""Batched backpropagation through a 4-6-6-3 ReLU network, checked against finite differences, and the same code with one transpose left out.

Needs NumPy.
"""
import numpy as np

rng = np.random.default_rng(0)
sizes = [4, 6, 6, 3]
W = [rng.normal(0, np.sqrt(2 / m), (m, n)) for m, n in zip(sizes[:-1], sizes[1:])]   # He initialisation
b = [np.zeros((1, n)) for n in sizes[1:]]

B = 8                                                  # a batch of 8 examples
X = rng.normal(size=(B, 4))
labels = rng.integers(0, 3, size=B)
Y = np.eye(3)[labels]                                  # one-hot targets


def forward(W, b, X):
    """Z = A W + b, then ReLU on the hidden layers and a stable softmax on the last one. Keep every Z and A: the backward pass needs them."""
    A, Z = [X], []
    for l in range(3):
        Z.append(A[-1] @ W[l] + b[l])
        if l < 2:
            A.append(np.maximum(0.0, Z[-1]))
        else:
            e = np.exp(Z[-1] - Z[-1].max(axis=1, keepdims=True))
            A.append(e / e.sum(axis=1, keepdims=True))
    return A, Z


def loss(W, b):
    A, _ = forward(W, b, X)
    return -np.sum(Y * np.log(A[-1])) / B              # mean cross-entropy over the batch


def backward(W, b, forget_transpose=False):
    A, Z = forward(W, b, X)
    delta = [None] * 3
    delta[2] = A[3] - Y                                # softmax + cross-entropy: p - y
    for l in (1, 0):
        up = W[l + 1] if forget_transpose and l == 0 else W[l + 1].T      # the bug: W[1] (this is W2) without its transpose, in the step that makes delta1
        delta[l] = (delta[l + 1] @ up) * (Z[l] > 0)    # pull back through the weights, then through the ReLU
    dW = [A[l].T @ delta[l] / B for l in range(3)]     # (d_in x B) @ (B x d_out): the shape of W, averaged over the batch once
    db = [delta[l].sum(axis=0, keepdims=True) / B for l in range(3)]
    return dW, db


def numeric(param, eps=1e-6):
    """Central differences, one entry at a time: two forward passes for every number in the network."""
    grad = np.zeros_like(param)
    for idx in np.ndindex(*param.shape):
        old = param[idx]
        param[idx] = old + eps
        up = loss(W, b)
        param[idx] = old - eps
        down = loss(W, b)
        param[idx] = old
        grad[idx] = (up - down) / (2 * eps)
    return grad


def relative_error(a, n):
    return np.linalg.norm(a - n) / (np.linalg.norm(a) + np.linalg.norm(n))


print(f"batch loss {loss(W, b):.4f}, parameters {sum(w.size + v.size for w, v in zip(W, b))}, "
      f"forward passes for one numeric gradient {2 * sum(w.size + v.size for w, v in zip(W, b))}")
params = [("W1", W[0]), ("b1", b[0]), ("W2", W[1]), ("b2", b[1]), ("W3", W[2]), ("b3", b[2])]
numbers = {name: numeric(p) for name, p in params}
for title, bug in [("correct backward pass", False), ("delta2 @ W2 instead of delta2 @ W2.T", True)]:
    dW, db = backward(W, b, forget_transpose=bug)
    analytic = {"W1": dW[0], "b1": db[0], "W2": dW[1], "b2": db[1], "W3": dW[2], "b3": db[2]}
    print(f"\n{title}")
    for name, _ in params:
        err = relative_error(analytic[name], numbers[name])
        print(f"  {name}  shape {str(analytic[name].shape):8s}  relative error {err:9.2e}  {'ok' if err < 1e-6 else 'WRONG'}")

# does a training run notice? 300 steps of gradient descent on these 8 examples, with and without the bug
for bug in (False, True):
    Wt, bt = [w.copy() for w in W], [v.copy() for v in b]
    for _ in range(300):
        dW, db = backward(Wt, bt, forget_transpose=bug)
        for p, g in zip(Wt + bt, dW + db):
            p -= 0.1 * g
    print(f"loss after 300 steps, {'transpose left out' if bug else 'correct'}: {loss(Wt, bt):.4f}")
```

**Observed Output (Python 3.13.14, NumPy 2.5.5):**

```text
batch loss 1.8180, parameters 93, forward passes for one numeric gradient 186

correct backward pass
  W1  shape (4, 6)    relative error  1.67e-10  ok
  b1  shape (1, 6)    relative error  8.58e-11  ok
  W2  shape (6, 6)    relative error  1.39e-10  ok
  b2  shape (1, 6)    relative error  1.06e-10  ok
  W3  shape (6, 3)    relative error  2.12e-10  ok
  b3  shape (1, 3)    relative error  1.40e-10  ok

delta2 @ W2 instead of delta2 @ W2.T
  W1  shape (4, 6)    relative error  8.94e-01  WRONG
  b1  shape (1, 6)    relative error  9.32e-01  WRONG
  W2  shape (6, 6)    relative error  1.39e-10  ok
  b2  shape (1, 6)    relative error  1.06e-10  ok
  W3  shape (6, 3)    relative error  2.12e-10  ok
  b3  shape (1, 3)    relative error  1.40e-10  ok
loss after 300 steps, correct: 0.0669
loss after 300 steps, transpose left out: 0.1737
```

What to notice:

- **The correct pass agrees with the slow way to about $10^{-10}$ in every one of the six parameter groups** (93 parameters; the check took 186 forward passes).
- **The bug has the right shapes and raises no error.** The relative error is 0.89 on $W_1$ and 0.93 on $b_1$, which are the layers that depend on $\delta_1$. It is $10^{-10}$ on $W_2$, $b_2$, $W_3$, $b_3$, which are computed before the mistake. **A gradient check does not just say "wrong", it says where**: the first layer, counted from the output, that fails.
- **A training run would not have noticed.** With 300 steps on these 8 examples the correct network reaches a loss of 0.0669 and the buggy one 0.1737. It learns, because three of the six gradients are right; it is just worse, by an amount you would put down to the learning rate or the data.

PyTorch has the same tool, `torch.autograd.gradcheck`, which compares a custom `autograd.Function` with finite differences in `float64`. The program below writes $O = AV$ with a hand-written backward and leaves the transpose out of the gradient of $V$, once with a square $A$ and once with a rectangular one.

```python
"""A silent transpose bug, caught by torch.autograd.gradcheck, and not caught by the shapes.

Needs PyTorch.
"""
import torch
from torch.autograd import gradcheck
from torch.autograd.gradcheck import GradcheckError


class Mix(torch.autograd.Function):
    """O = A @ V, with the backward pass written by hand. 'buggy' leaves the transpose out of the gradient of V."""

    @staticmethod
    def forward(ctx, A, V, buggy):
        ctx.save_for_backward(A, V)
        ctx.buggy = buggy
        return A @ V

    @staticmethod
    def backward(ctx, grad_O):
        A, V = ctx.saved_tensors
        grad_A = grad_O @ V.T
        grad_V = (A if ctx.buggy else A.T) @ grad_O
        return grad_A, grad_V, None


torch.manual_seed(0)
for rows, cols, name in [(5, 5, "square A (5 x 5)"), (4, 5, "rectangular A (4 x 5)")]:
    A = torch.randn(rows, cols, dtype=torch.float64, requires_grad=True)
    V = torch.randn(cols, 3, dtype=torch.float64, requires_grad=True)
    for buggy in (False, True):
        label = f"{name}, {'transpose left out' if buggy else 'correct'}"
        try:
            ok = gradcheck(lambda a, v: Mix.apply(a, v, buggy), (A, V))
            print(f"{label:46s} gradcheck: {ok}")
        except GradcheckError as error:
            print(f"{label:46s} gradcheck fails: {str(error).splitlines()[0]}")
        except RuntimeError as error:
            print(f"{label:46s} crashes at once: {str(error).splitlines()[0][:70]}")
```

**Observed Output (Python 3.13.14, PyTorch 2.16.0):**

```text
square A (5 x 5), correct                      gradcheck: True
square A (5 x 5), transpose left out           gradcheck fails: Jacobian mismatch for output 0 with respect to input 1,
rectangular A (4 x 5), correct                 gradcheck: True
rectangular A (4 x 5), transpose left out      crashes at once: mm: mat1 and mat2 shapes cannot be multiplied (4x5 and 4x3)
```

What to notice:

- **With a rectangular $A$ the bug crashes at once** with a shape error, so it is found in the first minute. With a square $A$ (a self-attention matrix is $T \times T$; a $6 \times 6$ hidden layer is square) it runs. `gradcheck` fails it, and passes the correct version on both shapes.
- **Use `float64`, small sizes, and both a square and a non-square case.** The shapes of a test are part of what the test can catch.

How to use a gradient check:

1. **Tiny network, tiny batch** (here 93 parameters and 8 examples): the slow way costs two forward passes per parameter.
2. **Double precision, a nudge of about $10^{-6}$** (section 1.4).
3. **Check every parameter group and compare per layer**, as the table does, not one overall number.
4. **Avoid the kinks.** A ReLU is not differentiable at $z = 0$; a nudge that crosses it makes the slow way disagree with a correct backward pass at that one point. If one entry disagrees and its pre-activation is within $\epsilon$ of 0, that is the reason.
5. **Run it again when the code changes**, as a unit test.

---

## 4. Reading the Deltas: Gradient Size and Memory

### What the Deltas Show: Gradients Shrink Through a Sigmoid

E2 multiplies the delta by $W^T$ and then by the slope $f'$ at every layer, so the size of a delta after $n$ layers is a product of $n$ such factors. The sigmoid's slope is at most 0.25 (at $z = 0$) and falls to nearly zero in its tails; a ReLU's slope is exactly 1 where it is active. The next program builds a network of ten hidden layers of 32 units, with a standard initialisation for each activation, and prints the norm of the weight gradient of every layer on one batch of random inputs and random labels.

```python
"""How big is the gradient of each layer in a deep network? Ten hidden layers of 32 units, sigmoid against ReLU.

Needs NumPy.
"""
import numpy as np

DEPTH, WIDTH, CLASSES, B = 10, 32, 10, 64


def gradient_norms(activation, seed=0):
    rng = np.random.default_rng(seed)
    X = rng.normal(size=(B, WIDTH))
    Y = np.eye(CLASSES)[rng.integers(0, CLASSES, size=B)]
    sizes = [WIDTH] * (DEPTH + 1) + [CLASSES]
    scale = np.sqrt(2.0 if activation == "relu" else 1.0)                 # He for ReLU, Glorot-style 1/fan_in for sigmoid
    W = [rng.normal(0, scale / np.sqrt(m), (m, n)) for m, n in zip(sizes[:-1], sizes[1:])]
    A, Z = [X], []
    for l, w in enumerate(W):                                            # forward, keeping every Z and A
        Z.append(A[-1] @ w)
        if l < len(W) - 1:
            A.append(np.maximum(0, Z[-1]) if activation == "relu" else 1 / (1 + np.exp(-Z[-1])))
        else:
            e = np.exp(Z[-1] - Z[-1].max(axis=1, keepdims=True))
            A.append(e / e.sum(axis=1, keepdims=True))
    delta = A[-1] - Y                                                    # backward: delta, then the weight gradient of each layer
    norms = []
    for l in range(len(W) - 1, -1, -1):
        norms.append(np.linalg.norm(A[l].T @ delta / B))
        if l > 0:
            slope = (Z[l - 1] > 0) if activation == "relu" else A[l] * (1 - A[l])
            delta = (delta @ W[l].T) * slope
    return norms[::-1]                                                   # layer 1 first


z = np.linspace(-10, 10, 20001)
s = 1 / (1 + np.exp(-z))
print(f"largest slope of the sigmoid: {(s * (1 - s)).max():.2f} (at z = 0), so each sigmoid layer multiplies the signal by at most 0.25 times |W|")
print()
print("layer   sigmoid   ReLU")
sig, rel = gradient_norms("sigmoid"), gradient_norms("relu")
for l in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11):
    print(f"{l:5d}  {sig[l - 1]:.1e}  {rel[l - 1]:.1e}")
print(f"gradient norm of layer 1 over layer 11: sigmoid {sig[0] / sig[10]:.1e}, ReLU {rel[0] / rel[10]:.1e}")
```

**Observed Output (Python 3.13.14, NumPy 2.5.5):**

```text
largest slope of the sigmoid: 0.25 (at z = 0), so each sigmoid layer multiplies the signal by at most 0.25 times |W|

layer   sigmoid   ReLU
    1  3.0e-07  1.7e+00
    2  1.2e-06  2.3e+00
    3  4.8e-06  3.6e+00
    4  2.0e-05  4.5e+00
    5  6.8e-05  6.1e+00
    6  3.1e-04  5.5e+00
    7  1.2e-03  3.6e+00
    8  4.4e-03  2.8e+00
    9  1.8e-02  3.3e+00
   10  1.0e-01  3.1e+00
   11  4.9e-01  3.1e+00
gradient norm of layer 1 over layer 11: sigmoid 6.1e-07, ReLU 5.4e-01
```

![Chart on a logarithmic axis of the gradient norm of each of 11 layers of a 10-hidden-layer network. With sigmoid hidden units it rises from 3e-7 at layer 1 to 0.49 at layer 11, a factor of about a million; with ReLU hidden units it stays between 1.7 and 6.1.](images/layer-gradient-norms-sigmoid-vs-relu.svg)

*The size of the gradient on each layer's weights, layer 1 nearest the input. One batch, one seed: the pattern, not the exact values, is the result.*

- **Sigmoid:** the gradient of the first layer is $6 \times 10^{-7}$ of the last layer's, a factor of more than a million. The first layers get a signal so small that gradient descent barely moves them. This is the **vanishing gradient problem**, and [Track 01, Module 00](../../01-optimization-regularization-and-pytorch/00-vanishing-exploding-gradients-and-gradient-clipping/README.md) returns to it with the remedies.
- **ReLU with He initialisation:** the gradient norms stay between 1.7 and 6.1 in all eleven layers.
- This is one run, with one seed, one batch, no training. It shows the *mechanism* in E2; it is not a claim about every network.

### What Backpropagation Keeps in Memory

E3 needs $A^{[l-1]}$ and E2 needs $Z^{[l]}$ (for $f'$). So the forward pass cannot throw its intermediate values away: it keeps every $A^{[l]}$ and $Z^{[l]}$ until the backward pass has visited that layer. That is why training needs more memory than inference. The cache holds about $2B\sum_l d_l$ numbers, so it grows in proportion to the **batch size** and to the **width and depth**, while the parameters ($\sum_l d_{l-1}d_l + d_l$) do not depend on $B$ at all. Exercise 3 works one case through; the Senior Drills do another.

---

## 5. Workflow: Train on Real Data With Your Own Backward Pass

The 64-32-10 network below is trained on `sklearn.datasets.load_digits`: 1,797 images of handwritten digits, each 8 by 8 pixels with values 0 to 16, ten classes (scikit-learn ships a copy of the test set of the UCI Optical Recognition of Handwritten Digits data of Alpaydin and Kaynak). The pixels are divided by 16, and 25% of the images are held out. The backward pass is E1 to E4, written in NumPy in about eight lines; the program first checks the gradient of the untrained network against PyTorch's `autograd` on one batch, then trains with mini-batches of 64 and a learning rate of 0.1.

```python
"""Train a 64-32-10 network on the handwritten digits with the hand-written backward pass, then ask PyTorch's autograd for the same gradients.

Needs NumPy, scikit-learn and PyTorch.
"""
import numpy as np
import torch
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split

digits = load_digits()                                   # 1,797 images of 8 x 8 pixels, ten classes (UCI optical recognition of handwritten digits)
X_train, X_test, y_train, y_test = train_test_split(digits.data / 16.0, digits.target, test_size=0.25, random_state=0)
print(f"train {X_train.shape}, test {X_test.shape}")

rng = np.random.default_rng(0)
W1, b1 = rng.normal(0, np.sqrt(2 / 64), (64, 32)), np.zeros((1, 32))
W2, b2 = rng.normal(0, np.sqrt(2 / 32), (32, 10)), np.zeros((1, 10))


def forward(X):
    Z1 = X @ W1 + b1
    A1 = np.maximum(0, Z1)
    Z2 = A1 @ W2 + b2
    e = np.exp(Z2 - Z2.max(axis=1, keepdims=True))
    return Z1, A1, e / e.sum(axis=1, keepdims=True)


def gradients(X, y):
    Z1, A1, P = forward(X)
    n = len(X)
    delta2 = P.copy()
    delta2[np.arange(n), y] -= 1                         # p - y for one-hot y
    delta1 = (delta2 @ W2.T) * (Z1 > 0)
    return X.T @ delta1 / n, delta1.mean(axis=0, keepdims=True), A1.T @ delta2 / n, delta2.mean(axis=0, keepdims=True)


history = []                                             # (epoch, train loss, train accuracy, test accuracy)


def report(epoch, show):
    P = forward(X_train)[2]
    loss = -np.log(P[np.arange(len(y_train)), y_train]).mean()
    train = (P.argmax(axis=1) == y_train).mean()
    test = (forward(X_test)[2].argmax(axis=1) == y_test).mean()
    history.append((epoch, loss, train, test))
    if show:
        print(f"epoch {epoch:2d}  train loss {loss:.4f}  train accuracy {train:.3f}  test accuracy {test:.3f}")


# autograd on the very first batch of the untrained network: do the two backward passes agree?
xb, yb = X_train[:64], y_train[:64]
mine = gradients(xb, yb)
params = [torch.tensor(p, requires_grad=True) for p in (W1, b1, W2, b2)]
t1, tb1, t2, tb2 = params
out = torch.relu(torch.tensor(xb) @ t1 + tb1) @ t2 + tb2
torch.nn.functional.cross_entropy(out, torch.tensor(yb)).backward()
print("largest difference between my gradient and autograd:", f"{max(np.abs(m - p.grad.numpy()).max() for m, p in zip(mine, params)):.1e}")
print()

report(0, True)
for epoch in range(1, 31):
    order = rng.permutation(len(X_train))
    for start in range(0, len(order), 64):
        batch = order[start:start + 64]
        for p, g in zip((W1, b1, W2, b2), gradients(X_train[batch], y_train[batch])):
            p -= 0.1 * g                                 # plain gradient descent, learning rate 0.1
    report(epoch, epoch in (1, 2, 5, 10, 20, 30))
```

**Observed Output (Python 3.13.14, NumPy 2.5.5, scikit-learn 1.10, PyTorch 2.16.0):**

```text
train (1347, 64), test (450, 64)
largest difference between my gradient and autograd: 2.8e-17

epoch  0  train loss 2.3118  train accuracy 0.123  test accuracy 0.111
epoch  1  train loss 1.8375  train accuracy 0.442  test accuracy 0.396
epoch  2  train loss 1.4135  train accuracy 0.624  test accuracy 0.591
epoch  5  train loss 0.6465  train accuracy 0.872  test accuracy 0.847
epoch 10  train loss 0.3828  train accuracy 0.899  test accuracy 0.871
epoch 20  train loss 0.1723  train accuracy 0.961  test accuracy 0.938
epoch 30  train loss 0.1258  train accuracy 0.973  test accuracy 0.953
```

![Two panels over 30 epochs. Left: the training loss falls from 2.31 to 0.13. Right: accuracy on the training images and on the 450 held-out images rises from about 0.12 to 0.97 and 0.95.](images/digits-training-curves.svg)

*Training a 64-32-10 network with hand-written backpropagation on the 8 by 8 digits. One run, one split (`random_state=0`), one seed.*

What to notice:

- **The hand-written gradient and autograd agree** to rounding error: the largest difference on the first batch is 2.8e-17. The exact value is noise from the order of the floating-point sums and changes by machine; "about $10^{-16}$ or smaller" is what to expect.
- **The loss falls, the held-out accuracy rises to 0.953**, and training accuracy ends higher, at 0.973. A model scores better on the images it learned from than on ones it did not, and the gap (0.973 against 0.953) is the thing to watch as the network grows.
- **The same four equations**, E1 to E4, with two layers instead of three. Adding a layer adds one more line of E2 and one more of E3 and E4.

---

## 6. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **Flip the target.** In the 2-2-1 network of section 1.1 set $y = 0$ instead of 1 (same inputs and weights). What are $L$, $\delta_2$, the two hidden deltas and the two gradients of $W_2$? Which signs changed, and which numbers did not?
2. **Read the nudge table.** From the table in section 1.4, which nudge would you pick for a central difference, and what is the smallest error you can hope for? What would go wrong with a nudge of $10^{-12}$?
3. **Memory.** A 50-layer MLP has 2,048 units in every layer. (a) How many parameters does it have (weights and biases, 2,048 inputs to the first layer)? (b) How many numbers does the forward pass have to keep for a batch of 128, counting $Z^{[l]}$ and $A^{[l]}$ of all 50 layers? (c) In `float32`, how many megabytes are (a) and (b), and what happens at batch 512?
4. **Which axis?** A layer has $B = 4$, $d_{l-1} = 3$, $d_l = 5$. Write the shapes of $A^{[l-1]}$, $W^{[l]}$, $\delta^{[l]}$, the weight gradient and the bias gradient. A colleague sums $\delta^{[l]}$ over `axis=1` for the bias gradient: what shape comes out, and why might the code still run?
5. **Cost.** Count the multiply-adds of the forward pass and of the backward pass (E2 and E3; ignore the cheap elementwise parts) for a $784 \to 128 \to 10$ network and a batch of 64. Is the backward pass twice the forward pass? Explain the ratio.

<details><summary>Answers</summary>

1. With $y = 0$: $L = -\ln(1 - 0.5483) = $ **0.7946**, $\delta_2 = a_2 - 0 = $ **0.5483**, the hidden deltas are **+0.0753** and **−0.0685** (both signs flipped, and the sizes changed slightly because $\delta_2$ changed from −0.4517 to +0.5483), and the gradients of $W_2$ are **+0.3540** and **+0.2673** (the activations 0.6457 and 0.4875 times the new $\delta_2$). The activations $a_1$ and the prediction $a_2$ did not change: the forward pass does not know the target.
2. Use about **$10^{-5}$**: the central error is smallest there (2.8e-12), and $10^{-4}$ to $10^{-6}$ are all below $10^{-10}$. At $10^{-12}$ the two losses differ in about the 13th digit, which is the edge of what a `float64` holds, so the subtraction returns mostly rounding: the central error in the table is 5.1e-05, about seven orders of magnitude worse than at $10^{-5}$.
3. (a) $50 \times (2048^2 + 2048) = $ **209,817,600** parameters. (b) $50 \times 2 \times 128 \times 2048 = $ **26,214,400** numbers. (c) At 4 bytes: **839.3 MB** of parameters and **104.9 MB** of cache, so the cache is 12.5% of the parameters at batch 128. At batch 512 the cache is **419.4 MB**, 50% of the parameters; it is proportional to $B$ and the parameters are not.
4. $A^{[l-1]}$: $(4, 3)$; $W^{[l]}$: $(3, 5)$; $\delta^{[l]}$: $(4, 5)$; weight gradient $A^T\delta$: $(3, 4)\times(4, 5) = (3, 5)$; bias gradient: $(1, 5)$ (sum over the 4 rows, `axis=0`). Summing over `axis=1` gives shape $(4, 1)$ (or $(4,)$), one number per example instead of one per unit. It can still run: `b = b - lr * grad` broadcasts a $(1, 5)$ bias against a $(4, 1)$ gradient into a $(4, 5)$ matrix without an error, and the next forward pass accepts it (an in-place `b -= lr * grad` does raise an error, which is the lucky case). Assert `grad.shape == param.shape` for every parameter.
5. Forward: $64 \times 784 \times 128 + 64 \times 128 \times 10 = $ **6,504,448** multiply-adds. Backward: E3 costs the same as the forward pass (one product per layer, 6,504,448) and E2 is only needed for layers after the first, adding $64 \times 10 \times 128 = 81{,}920$, so **6,586,368** in total: a ratio of **1.01**, not 2. In general each layer has two backward products (E2 and E3) against one forward product, so the backward pass costs up to twice the forward pass, and less when the first layer is the largest, because the first layer needs no E2.

</details>

### Independent Challenge

Add an L2 penalty $\frac{\lambda}{2}\sum \lVert W^{[l]} \rVert^2$ to the loss of the program in section 3, with $\lambda = 0.1$ (weights only, not biases). (1) What changes in E3, and does anything change in E1, E2 or E4? (2) Make the change in both the loss and the backward pass, then run the gradient check: report the relative errors. (3) What does the check report if you add the penalty to the loss but forget it in the backward pass, and which parameters does it flag?

<details><summary>Answer</summary>

1. **Only E3 changes.** The derivative of $\frac{\lambda}{2}\lVert W \rVert^2$ is $\lambda W$, so each weight gradient becomes $\frac{1}{B}(A^{[l-1]})^T\delta^{[l]} + \lambda W^{[l]}$. E1, E2 and E4 are unchanged: the penalty is a function of the weights only, not of any pre-activation, so no delta feels it, and the biases are not in it.
2. With $\lambda = 0.1$ the loss of the batch is 3.1552 (1.8180 plus the penalty), and the relative errors are **2.2e-10** ($W_1$), **1.9e-10** ($b_1$), **1.8e-10** ($W_2$), **1.7e-10** ($b_2$), **3.0e-10** ($W_3$) and **3.1e-10** ($b_3$): all six pass.
3. The check flags the three weight matrices: relative errors **0.094** ($W_1$), **0.080** ($W_2$) and **0.134** ($W_3$), while the biases still pass at about $10^{-10}$. Unlike the missing transpose of section 3, which poisoned only the layers before the mistake, a missing penalty term is local to each weight matrix, so *every* weight group fails and no bias does: that pattern tells you the missing piece involves the weights alone.

</details>

---

## 7. Common Mistakes and Troubleshooting

| Mistake | What you see | Cause and fix |
| :--- | :--- | :--- |
| **A missing transpose on a square matrix** (`delta @ W`, `A @ delta`) | Training runs, the loss falls more slowly than it should, nothing fails | The shapes fit. Run a gradient check on a square case (section 3), and assert `grad.shape == param.shape` |
| **Bias gradient summed over the wrong axis** (`axis=1`) | A shape of $(B, 1)$, a crash in the optimiser, or silent broadcasting | Reduce over the batch: `axis=0, keepdims=True` |
| **Dividing by $B$ twice** | The effective learning rate is $\eta / B$; training crawls as the batch grows | Divide by $B$ exactly once, in E3 and E4, not in $\delta$ and again in the update |
| **Gradients accumulating across steps** | The loss gets worse and the update grows each step | In PyTorch, `optimizer.zero_grad()` every step: `backward()` adds to `.grad`, and the same node reached by two paths is meant to add (Module 05) |
| **Forgetting the activation's slope** (E2 without $\odot f'(Z)$) | The first layers learn at the wrong rate; a gradient check fails on every layer before the mistake | Keep $Z^{[l]}$ (or $A^{[l]}$) from the forward pass and multiply |
| **Checking a gradient in `float32`** | Relative errors around $10^{-3}$ for a correct backward pass | `float32` carries about seven digits. Check in `float64` |
| **Trusting a gradient check that never ran the bug's shape** | The check passes on a rectangular case and the bug is in the square one | Test square and non-square shapes (section 3) |
| **Using $\epsilon = 10^{-10}$** to be "more exact" | Errors of $10^{-7}$ on a correct backward pass (section 1.4) | Use $10^{-5}$ to $10^{-6}$ with a central difference |

---

## 8. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: You wrote a custom layer. Its output is right and training runs, but the loss falls more slowly than with the library layer. What do you do first?</strong></summary>

Run a gradient check on a tiny version of the layer in `float64`, and compare each parameter group, not a total. A wrong backward pass is the commonest cause of "trains, but worse". Section 3's table is the pattern: the failing groups tell you where the first wrong delta is. Also test with square and non-square shapes.

</details>

<details><summary><strong>Checkpoint 2: Why can a missing transpose not be seen from the shapes alone?</strong></summary>

Because a shape check only detects dimensions that differ. When a weight matrix is square ($d_l = d_{l+1}$), $W$ and $W^T$ have the same shape, so `delta @ W` and `delta @ W.T` both run and return a matrix of the right shape. The same happens for $A^T\delta$ against $A\delta$ when the batch size equals the input width. Only a numerical comparison (finite differences) or an exact hand example distinguishes them.

</details>

<details><summary><strong>Checkpoint 3: Training the same network at batch 512 instead of 128 runs out of GPU memory, although the parameters did not change. Why?</strong></summary>

Backpropagation keeps every $Z^{[l]}$ and $A^{[l]}$ of the forward pass until the backward pass has used them, and that cache is proportional to the batch size (Exercise 3: 104.9 MB at batch 128 and 419.4 MB at batch 512 for the 50-layer network). The parameters do not depend on $B$. Reduce the batch, accumulate gradients over several smaller batches, or trade compute for memory by recomputing activations in the backward pass.

</details>

### Checkpoint Quiz

1. For a sigmoid output with cross-entropy, what is the output error signal, and why is it so simple?
2. Write E2 and say where the transpose comes from.
3. Why is the weight gradient $\frac{1}{B}(A^{[l-1]})^T\delta^{[l]}$ and not $A^{[l-1]}\delta^{[l]}$?
4. A gradient check on your backward pass gives relative errors of $10^{-10}$ for the last two layers and 0.9 for the first. Where do you look?
5. Why does backpropagation need the forward activations, and what does that cost?

<details><summary>Answers</summary>

1. $\delta_2 = a_2 - y$. The derivative of the cross-entropy, $-y/a_2 + (1-y)/(1-a_2)$, times the slope of the sigmoid, $a_2(1 - a_2)$, cancels to $a_2 - y$.
2. $\delta^{[l]} = (\delta^{[l+1]} (W^{[l+1]})^T) \odot f'(Z^{[l]})$. A unit's delta is a sum over the units it feeds, $\sum_k \delta_k W_{jk}$, which runs over the *second* index of $W$; a matrix product sums over the first index of the right matrix, so $W$ must be transposed.
3. The weight $W_{jk}$ collects, over the $B$ examples, the input $A_{ij}$ times the delta $\delta_{ik}$. The sum over $i$ is the inner dimension, so the batch must be the columns of the left matrix: $(d_{l-1}, B) \times (B, d_l)$. The result has the shape of $W$.
4. At the delta that feeds the first layer: the layers nearer the output are right, so the first wrong step is the E2 that produced $\delta$ of layer 1 (its transpose, its slope factor, or the weights it used).
5. E3 needs $A^{[l-1]}$ and E2 needs $Z^{[l]}$ for the slope. The forward pass keeps them all until the backward pass is done: memory proportional to batch size, width and depth.

</details>

For more practice, take the full quiz set [Backpropagation, computation graphs and autograd](/practice/quiz/backpropagation-and-autograd/) (16 questions).

---

## 9. Interview Practice

> [!interview]
> Explain backpropagation to an engineer who knows calculus but has never trained a network.

<details><summary>What a strong answer covers</summary>

- A network is a composition of simple functions, so the gradient of the loss with respect to any weight is a product of local derivatives along the path from that weight to the loss (the chain rule); where paths split and rejoin, contributions add.
- Doing that separately for every weight repeats almost all the work. Backpropagation does it once: compute the forward pass and keep the values, then sweep backward, computing for every unit the derivative of the loss with respect to its input (the delta), each from the deltas of the units it feeds.
- Each weight's gradient is then one multiplication: the value that went in times the delta of the unit it feeds. For a batch these are matrix products, and the whole gradient costs about as much as one or two forward passes, not one per parameter.
- It is a special case of reverse-mode automatic differentiation: one scalar output (the loss) and many inputs (the parameters) is exactly where reverse mode is cheap.

</details>

> [!interview]
> Your hand-written backward pass trains, but worse than PyTorch's. How do you find the bug?

<details><summary>What a strong answer covers</summary>

- Do not eyeball the loss curve: write a **gradient check**. Shrink the network and the batch, switch to `float64`, nudge each parameter by about $10^{-6}$ and compare central differences with your gradients, one parameter group at a time.
- Read the result per layer. Layers computed before the mistake agree and layers after it do not: the first failing group says which delta is wrong (section 3's table: 0.89 and 0.93 on the first layer, $10^{-10}$ on the rest).
- Likely causes, in this order: a missing transpose that the shapes allow (square matrices), a reduction over the wrong axis, a missing or double $\frac{1}{B}$, a missing activation slope, a stale cached value.
- Use square and non-square shapes in the check. Keep it as a unit test.

</details>

> [!interview]
> Why is the gradient of *all* the parameters about as cheap as one forward pass, instead of a forward pass per parameter?

<details><summary>What a strong answer covers</summary>

- The loss is one scalar and the parameters are many. Reverse-mode differentiation propagates the derivative of that scalar backward and reuses each delta in every gradient that needs it, so the work does not grow with the number of parameters; the slow way of nudging each parameter costs two forward passes per parameter.
- Per layer, the forward pass has one matrix product and the backward pass has two (E2 and E3), so the backward pass costs up to about twice the forward pass, less when the first layer dominates (Exercise 5: a ratio of 1.01 for a $784 \to 128 \to 10$ network).
- The price is memory: the forward activations must be kept for the backward pass.

</details>

### Senior Drills: Matrices, Masks and Memory

### Drill 1: Manual Matrix Backpropagation

**Question:** A mini-batch of $B = 2$ enters one linear layer ($f(z) = z$, so $f' = 1$): $A^{[0]} = \begin{bmatrix} 1 & 2 \\ 0 & 1 \end{bmatrix}$, $W^{[1]} = \begin{bmatrix} 0.5 & -0.5 \\ 1 & 0 \end{bmatrix}$, $b^{[1]} = [0,\ 0]$, and the error arriving at the layer is $\delta^{[1]} = \begin{bmatrix} 2 & -1 \\ 4 & 0 \end{bmatrix}$. Compute $Z^{[1]}$, $\partial L/\partial W^{[1]}$ and $\partial L/\partial b^{[1]}$.

<details>
<summary>View Detailed Solution</summary>

1. $Z^{[1]} = A^{[0]} W^{[1]} + b^{[1]} = \begin{bmatrix} 1 \cdot 0.5 + 2 \cdot 1 & 1 \cdot (-0.5) + 2 \cdot 0 \\ 0 \cdot 0.5 + 1 \cdot 1 & 0 \cdot (-0.5) + 1 \cdot 0 \end{bmatrix} = \begin{bmatrix} 2.5 & -0.5 \\ 1 & 0 \end{bmatrix}$.
2. $(A^{[0]})^T \delta^{[1]} = \begin{bmatrix} 1 & 0 \\ 2 & 1 \end{bmatrix}\begin{bmatrix} 2 & -1 \\ 4 & 0 \end{bmatrix} = \begin{bmatrix} 2 & -1 \\ 8 & -2 \end{bmatrix}$, and dividing by $B = 2$: $\partial L/\partial W^{[1]} = \begin{bmatrix} 1 & -0.5 \\ 4 & -1 \end{bmatrix}$.
3. Summing the rows of $\delta^{[1]}$ gives $[6,\ -1]$, and dividing by $B$: $\partial L/\partial b^{[1]} = [3,\ -0.5]$.

(All three were checked with NumPy.)

</details>

---

### Drill 2: A ReLU Gate

**Question:** A ReLU layer has $Z^{[l]} = \begin{bmatrix} 1.5 & -2 \\ -0.5 & 3 \end{bmatrix}$ and the error pulled back through the next layer's weights is $\Delta = \delta^{[l+1]} (W^{[l+1]})^T = \begin{bmatrix} 4 & 2 \\ 1 & -3 \end{bmatrix}$. Compute $f'(Z^{[l]})$ and $\delta^{[l]}$, and say what the negative pre-activations do.

<details>
<summary>View Detailed Solution</summary>

$f'(z) = 1$ for $z > 0$ and 0 otherwise, so $f'(Z^{[l]}) = \begin{bmatrix} 1 & 0 \\ 0 & 1 \end{bmatrix}$ and $\delta^{[l]} = \Delta \odot f'(Z^{[l]}) = \begin{bmatrix} 4 & 0 \\ 0 & -3 \end{bmatrix}$. The two entries with negative pre-activations ($-2$ and $-0.5$) are multiplied by zero: the error that reached them (2 and 1) is erased, and the weights feeding those units get no gradient from those examples. A unit whose $Z$ is negative for every example in every batch gets no gradient at all and stays that way (a "dead" ReLU). (Checked with NumPy.)

</details>

---

### Drill 3: Where Does the Memory Go?

**Question:** For the 50-layer MLP of Exercise 3 (2,048 units per layer, `float32`), there are 800 MB available for cached activations. What is the largest batch that fits, and how would you train with an effective batch of 2,048?

<details>
<summary>View Detailed Solution</summary>

The cache is $50 \times 2 \times B \times 2048 \times 4$ bytes $= 819{,}200\,B$ bytes, which is 0.8192 MB per example. 800 MB therefore holds $800 / 0.8192 = 976.6$ examples: **976** at most ($976 \times 0.8192 = 799.5$ MB). A batch of 2,048 needs 1,677.7 MB of cache, which does not fit. Two micro-batches of 1,024 would need 838.9 MB each, still too much, so **accumulate gradients over four micro-batches of 512** (419.4 MB each, the cache freed between them) and apply one update. The alternative is to recompute the activations of some layers during the backward pass instead of storing them (**gradient checkpointing**), which spends extra computation to cut the cache. Gradients and the optimiser's state are separate costs on top. (The arithmetic was checked with Python.)

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. Each one uses what this module taught.

- **[Backward Pass of a Dense Layer](/practice/code/nn00-06-dense-layer-backward/):** a `Dense` class whose `forward` caches its input and whose `backward` returns the error for the layer below and keeps the averaged weight and bias gradients (E2 to E4).
- **[Gradient Check With Central Differences](/practice/code/nn00-06-gradient-checker/):** write the checker of section 3: nudge every parameter both ways, compare, and name the entries that disagree.
- **[Backprop for a Two-Layer Network](/practice/code/nn00-06-two-layer-backprop/):** all the gradients of a tanh network with a squared-error loss, in pure Python, with the deltas of section 1.

## Further Reading and Sources

- [Rumelhart, Hinton and Williams, "Learning representations by back-propagating errors", *Nature* 323:533 to 536 (1986)](https://doi.org/10.1038/323533a0): the paper of the opening, quoted from its abstract (the record was confirmed through Crossref; the full text is behind a paywall, so the abstract is what the lesson relies on).
- [Baydin, Pearlmutter, Radul and Siskind, "Automatic Differentiation in Machine Learning: a Survey", *JMLR* 18(153) (2018)](https://arxiv.org/abs/1502.05767): the relation between backpropagation and reverse-mode automatic differentiation, quoted from the abstract on arXiv.
- [Nielsen, *Neural Networks and Deep Learning*, chapter 2: How the backpropagation algorithm works](http://neuralnetworksanddeeplearning.com/chap2.html): the four equations with a different indexing (rows rather than batches), and a proof of each.
- [CS231n, Backprop, Intuitions](https://cs231n.github.io/optimization-2/) and [Neural Networks Part 3: Gradient Checks](https://cs231n.github.io/neural-networks-3/): the circuit view of the backward pass, and the practical advice on the nudge size and the relative error used in section 3.
- [`torch.autograd.gradcheck`](https://docs.pytorch.org/docs/stable/generated/torch.autograd.gradcheck.gradcheck.html) and the [PyTorch autograd notes](https://pytorch.org/docs/stable/notes/autograd.html): the tool used in section 3 and what `backward()` does.
- [`sklearn.datasets.load_digits`](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_digits.html) and the [UCI Optical Recognition of Handwritten Digits dataset](https://archive.ics.uci.edu/dataset/80/optical+recognition+of+handwritten+digits) (Alpaydin and Kaynak): the data of section 5.

## Cheat Sheet

> [!cheatsheet] Backpropagation in matrix form
> ### The moves
> - Forward: $Z = AW + b$, $A = f(Z)$; keep every $Z$ and $A$.
> - Output error: $\delta^{[L]} = A^{[L]} - Y$ (softmax with cross-entropy, sigmoid with BCE).
> - Pull back: $\delta^{[l]} = (\delta^{[l+1]} W^{[l+1]T}) \odot f'(Z^{[l]})$.
> - Gradients: $\partial L/\partial W = \frac{1}{B}A^{[l-1]T}\delta^{[l]}$, $\partial L/\partial b = \frac{1}{B}\sum_i \delta_i$.
> - Divide by $B$ once, in the gradients; `grad.shape == param.shape`, always.
>
> ### Decide
> - Writing a custom layer or loss: gradient-check it on a tiny network in `float64` before training.
> - A check fails on layer $k$ and passes after it: the wrong delta is the one that feeds layer $k$.
> - Central differences with a nudge of $10^{-5}$ to $10^{-6}$; one-sided differences need a smaller, worse one.
> - Deep sigmoid or tanh network learning slowly in the first layers: use ReLU-family units with He initialisation, then see Track 01.
> - Out of memory at a large batch with the same parameters: the activation cache grows with $B$; use smaller batches, accumulation or checkpointing.
>
> ### Numbers worth remembering
> - The 2-2-1 example: $a_2 = 0.5483$, loss 0.6010, $\delta_2 = -0.4517$, $\delta_1 = (-0.0620, 0.0564)$.
> - Best central-difference nudge here: $10^{-5}$ (error 2.8e-12).
> - The 4-6-6-3 check: 93 parameters, 186 forward passes; correct pass $\approx 10^{-10}$, missing transpose 0.89 and 0.93 on the first layer.
> - Ten sigmoid layers: first-layer gradient $6 \times 10^{-7}$ of the last; ReLU: 0.54.
> - Digits, 64-32-10: held-out accuracy 0.953 after 30 epochs.
>
> ### Traps
> - A missing transpose on a square matrix: right shape, trains, wrong.
> - Bias gradient over `axis=1`, or $\frac{1}{B}$ twice.
> - Checking in `float32`, or with a nudge of $10^{-10}$.
> - A ReLU kink within the nudge: one entry disagrees, the rest agree.
> - Not zeroing `.grad` between steps in PyTorch.
>
> ### Before you ship
> - [ ] Gradient check passes on every parameter group, in `float64`, on square and non-square shapes.
> - [ ] Every gradient has the shape of its parameter.
> - [ ] $\frac{1}{B}$ appears exactly once.
> - [ ] The loss of a tiny batch can be driven to near zero by training on that batch.

## Next

Continue to **[Module 07: Universal Approximation and Deep versus Wide Networks](../07-universal-approximation-and-deep-vs-wide-nets/README.md)**, which asks what a network built from these layers can represent at all, and whether depth or width buys more.

[← Previous Module](../05-computation-graphs-and-chain-rule-by-hand/README.md) | [Track Overview](../README.md) | [Next Module →](../07-universal-approximation-and-deep-vs-wide-nets/README.md)
