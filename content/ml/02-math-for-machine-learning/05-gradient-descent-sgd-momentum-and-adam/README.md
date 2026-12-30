# Module 05: Gradient Descent: Batch, SGD, Momentum, and Adam

## What You Will Learn

- Apply the update "new weights = weights - learning rate x gradient" by hand for two steps, and say what the learning rate does to each step.
- State why the learning rate must stay below 2 divided by the largest curvature on a quadratic loss, and check it on a loss whose curvature you have computed.
- Pick plain gradient descent, momentum or Adam for a small problem by comparing their losses in a run, not by habit.

## Before You Start

- [Track 02, Module 04: Gradients, Jacobians, Hessians, and Convexity](../04-gradients-jacobians-and-hessians/README.md).
- Who this is for: backend engineers and machine learning practitioners who want to understand, with numbers, how first-order, accelerated and adaptive optimizers behave.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---:|---|
| Core | Why This Matters, Build It Up, 1, and 2.1 | about 11 minutes | Take gradient steps by hand, explain the learning rate bound, and see momentum and Adam as one change at a time |
| Hands-on | 4 to 7 | about 15 minutes, plus the programs and exercises | Implement the optimizers from scratch, reproduce the real-data comparison and avoid the common pitfalls |
| Advanced | 2.2 to 2.6, 3 and 8 | about 15 minutes | Derive the variance and bias-correction facts, and explain why Adam can fail on a convex problem and why weight decay is not an L2 penalty inside Adam |

Reading time counts the prose at 200 words a minute; running the programs and doing the exercises takes longer.

## In 60 Seconds

Gradient descent trains a model by stepping the parameters downhill, over and over: new weights = weights - learning rate x gradient. The learning rate is the setting that matters. Too large and the loss diverges (on a quadratic, above 2 divided by the largest curvature); too small and it crawls. Momentum and Adam remember past gradients so that they move faster on badly scaled problems. On the 569 breast tumours of the Wisconsin data (30 standardised features), 1,000 full-batch steps leave the loss at 0.0519 for gradient descent at the standard step 1/lmax (half the stability limit 2/lmax), 0.0457 for momentum and 0.0348 for Adam at a learning rate of 0.1.

> [!TIP]
> **The Golden Rule of First-Order Optimization:** Bound your learning rate by the maximum curvature ($\eta < \frac{2}{\lambda_{\max}}$) to prevent divergence, and prefer decoupled weight decay (AdamW) to an $L_2$ penalty when you train with an adaptive optimizer. Inside Adam an $L_2$ penalty is divided by the same running gradient scale as the rest of the gradient, so parameters with small gradients are pulled to zero faster than parameters with large ones.

---

## Why This Matters (Core)

Virtually all modern deep learning models are trained with variants of gradient descent. Backpropagation computes the gradient; the **optimizer** decides how that gradient becomes a parameter update, and the choice has consequences that are not obvious from the update rule.

**Adam can fail to converge, on a convex problem (Reddi, Kale and Kumar, ICLR 2018).** In "On the Convergence of Adam and Beyond" the authors give "an explicit example of a simple convex optimization setting where Adam does not converge to the optimal solution", and trace the cause to the exponential moving average of squared gradients: a rare, large gradient is forgotten while the small ones that follow it are remembered. The Build It Up below runs their example with the standard library, so you can see it: with $C = 10$ the best answer is $x = -1$; SGD ends at -0.999, their AMSGrad variant at -1.000 and Adam at +1.000, the worst point of the interval.

**Weight decay inside Adam is not weight decay (Loshchilov and Hutter, ICLR 2019).** In "Decoupled Weight Decay Regularization" the authors show that $L_2$ regularization and weight decay are equivalent for SGD but "not the case for adaptive gradient algorithms, such as Adam", note that common implementations of Adam employ $L_2$ regularization while calling it weight decay, and propose decoupling the decay from the gradient step (AdamW), which, they report, substantially improves Adam's generalization on image classification. The module reproduces the mechanism on a constructed two-weight example, labelled as such.

Between the two stories sits the ordinary work of choosing a step size, a momentum and a batch size. On the 569 breast tumours of the Wisconsin data (30 standardised features), 1,000 full-batch steps leave the loss at 0.0519 for gradient descent at the standard step 1/lmax (half the stability limit 2/lmax), 0.0457 for momentum and 0.0348 for Adam at a learning rate of 0.1. With the raw, unscaled features, gradient descent at the standard step 1/lmax (half the stability limit 2/lmax) is stuck at 0.3043 after 2,000 steps, while Adam with a learning rate of 0.01 reaches 0.0808, because Adam rescales each coordinate.

---

## Build It Up: From One Gradient Step to Adam (Core)

### By Hand: The First Steps From Zero

Real data: the four tumours of Module 04 (rows 0, 19, 68 and 146 of scikit-learn's `load_breast_cancer`, Wolberg, Street and Mangasarian, UCI), predicting a tumour's mean area from its mean radius and mean perimeter with no intercept, all standardised and rounded to one decimal, loss $f(w) = \frac{1}{2n}\sum_i (x_i \cdot w - y_i)^2$:

| Tumour | 0 | 19 | 68 | 146 |
| :--- | ---: | ---: | ---: | ---: |
| $x_1$ (radius) | 1.1 | -0.2 | -1.4 | -0.7 |
| $x_2$ (perimeter) | 1.3 | -0.2 | -1.4 | -0.5 |
| $y$ (area) | 1.0 | -0.3 | -1.2 | -0.6 |

The Hessian of this loss has eigenvalues 0.0095 and 1.9005 (Module 04). Starting at $w = (0, 0)$: find the gradient $\nabla f = X^\top(Xw - y)/n$; take one step of gradient descent with $\eta = 1.0$; then take one step of Adam with $\text{lr} = 0.1$, $\beta_1 = 0.9$, $\beta_2 = 0.999$ and $\epsilon = 10^{-8}$, which needs $m_1 = (1 - \beta_1) g$, $v_1 = (1 - \beta_2) g^2$, the corrected $\hat m_1 = m_1/(1 - \beta_1)$, $\hat v_1 = v_1/(1 - \beta_2)$ and the step $\text{lr} \cdot \hat m_1/(\sqrt{\hat v_1} + \epsilon)$ in each coordinate.

**Pause here.** What does Adam's first step look like, and why?

<details><summary>Check your answer</summary>

At zero, $\nabla f = (-0.815, -0.835)$, so gradient descent with $\eta = 1.0$ moves to $(0.815, 0.835)$. For Adam, $m_1 = (-0.0815, -0.0835)$ and $v_1 = (0.000664, 0.000697)$; the corrections undo the factors $1 - \beta_1$ and $1 - \beta_2$ and give $\hat m_1 = g$ and $\hat v_1 = g^2$ (0.6642 and 0.6972). The step is $\text{lr} \cdot g/\lvert g \rvert$, which is $\text{lr}$ times the sign of the gradient in each coordinate: $w = (0.1000, 0.1000)$. On the first step Adam ignores how big the gradient is, which is why its learning rate is a distance and not a multiple of a gradient.

</details>

### The Slow Way: Plain Gradient Descent

Gradient descent with a fixed step costs one gradient per step and, as Module 04 showed, needs hundreds of steps on this loss because the condition number is 200: 362 steps at $\eta = 1.0$ and 3,627 at $\eta = 0.1$ to get within $10^{-6}$ of the minimum.

### One Change at a Time: Momentum, Nesterov, Adam

1. **Add momentum.** Keep a running sum $v \leftarrow \beta v + g$ and step along $v$: steady directions add up, zigzags cancel. At $\beta = 0.9$ it takes 338 steps at $\eta = 0.1$ (against 3,627 for plain descent at the same step) and 122 at $\eta = 1.0$. Polyak's tuned values for a quadratic, $\eta = 4/(\sqrt{\lambda_{\max}} + \sqrt{\lambda_{\min}})^2$ and $\beta = \bigl(\tfrac{\sqrt\kappa - 1}{\sqrt\kappa + 1}\bigr)^2$, need 81 steps: on a quadratic the number of steps scales with $\sqrt{\kappa}$ and not $\kappa$.
2. **Evaluate the gradient where momentum is going** (Nesterov): 341 steps at $\eta = 0.1$, about the same here.
3. **Divide each coordinate by its own gradient scale** (Adam): 373 steps at a learning rate of 0.1 and 2,379 at 0.01. On this small problem, whose two features are strongly correlated, Adam is not better than tuned momentum; its strength is scale, shown in Workflow 1.
4. **Run Reddi, Kale and Kumar's counter-example** to see what Adam's short memory can do.
5. **Compare an $L_2$ penalty inside Adam with decoupled decay.**

All three programs below use the standard library only, so you can run them here.

```python
"""Four optimisers on one real loss. Data: four tumours (rows 0, 19, 68 and 146) of scikit-learn's breast cancer set (Wolberg, Street and Mangasarian,
UCI): predict a tumour's mean area from its mean radius and mean perimeter, no intercept, all standardised over the 569 tumours and rounded to one
decimal. Loss f(w) = 1/(2n) * sum((x . w - y)^2). Its Hessian has eigenvalues 0.0095 and 1.9005 (Module 04). Standard library only."""
import math

X = [(1.1, 1.3), (-0.2, -0.2), (-1.4, -1.4), (-0.7, -0.5)]
Y = [1.0, -0.3, -1.2, -0.6]
N = len(X)
LO, HI = 0.0095, 1.9005  # the eigenvalues printed by Module 04


def loss(w):
    return sum((a * w[0] + b * w[1] - y) ** 2 for (a, b), y in zip(X, Y)) / (2 * N)


def grad(w):
    r = [a * w[0] + b * w[1] - y for (a, b), y in zip(X, Y)]
    return [sum(ri * a for ri, (a, b) in zip(r, X)) / N, sum(ri * b for ri, (a, b) in zip(r, X)) / N]


# the exact minimum from the normal equations
sxx = sum(a * a for a, b in X) / N
sxy = sum(a * b for a, b in X) / N
syy = sum(b * b for a, b in X) / N
bx = sum(a * y for (a, b), y in zip(X, Y)) / N
by = sum(b * y for (a, b), y in zip(X, Y)) / N
det = sxx * syy - sxy * sxy
W_STAR = [(syy * bx - sxy * by) / det, (sxx * by - sxy * bx) / det]
F_STAR = loss(W_STAR)

print("== by hand: the first steps from w = (0, 0) ==")
g0 = grad([0.0, 0.0])
print(f"gradient at zero: ({g0[0]:.3f}, {g0[1]:.3f})")
print(f"gradient descent, step 1.0: w = ({-1.0 * g0[0]:.3f}, {-1.0 * g0[1]:.3f})")
lr, b1, b2, eps = 0.1, 0.9, 0.999, 1e-8
m = [(1 - b1) * g for g in g0]
v = [(1 - b2) * g * g for g in g0]
mh = [mi / (1 - b1) for mi in m]
vh = [vi / (1 - b2) for vi in v]
step1 = [lr * a / (math.sqrt(c) + eps) for a, c in zip(mh, vh)]
print(f"Adam step 1: m = ({m[0]:.4f}, {m[1]:.4f}), v = ({v[0]:.6f}, {v[1]:.6f}), corrected m = ({mh[0]:.3f}, {mh[1]:.3f}), corrected v = ({vh[0]:.4f}, {vh[1]:.4f})")
print(f"Adam step 1: w = ({-step1[0]:.4f}, {-step1[1]:.4f}), that is lr * sign(g) in each coordinate")

CAP = 20000
TARGET = 1e-6


def count(step_fn, state):
    """Steps until the loss is within 1e-6 of its minimum, or the loss gap left after CAP steps."""
    w = [0.0, 0.0]
    for k in range(1, CAP + 1):
        w, state = step_fn(w, state)
        gap = loss(w) - F_STAR
        if gap < TARGET:
            return f"{k} steps"
    return f"not there after {CAP}: gap {gap:.1e}"


def gd(eta):
    return lambda w, s: ([w[0] - eta * grad(w)[0], w[1] - eta * grad(w)[1]], s)


def heavy_ball(eta, beta):
    def step(w, s):
        g = grad(w)
        s = [beta * s[0] + g[0], beta * s[1] + g[1]]
        return [w[0] - eta * s[0], w[1] - eta * s[1]], s
    return step


def nesterov(eta, beta):
    def step(w, s):
        ahead = [w[0] - eta * beta * s[0], w[1] - eta * beta * s[1]]  # look where the momentum is taking us
        g = grad(ahead)
        s = [beta * s[0] + g[0], beta * s[1] + g[1]]
        return [w[0] - eta * s[0], w[1] - eta * s[1]], s
    return step


def adam(lr, b1=0.9, b2=0.999, eps=1e-8):
    def step(w, s):
        m, vv, t = s
        t += 1
        g = grad(w)
        m = [b1 * mi + (1 - b1) * gi for mi, gi in zip(m, g)]
        vv = [b2 * vi + (1 - b2) * gi * gi for vi, gi in zip(vv, g)]
        w = [wi - lr * (mi / (1 - b1 ** t)) / (math.sqrt(vi / (1 - b2 ** t)) + eps) for wi, mi, vi in zip(w, m, vv)]
        return w, (m, vv, t)
    return step


print()
print("== the slow way: plain gradient descent ==")
for eta in (1.0, 0.1):
    print(f"gradient descent, step {eta}: {count(gd(eta), None)}")

print()
print("== one change at a time ==")
rho = ((math.sqrt(HI / LO) - 1) / (math.sqrt(HI / LO) + 1)) ** 2
polyak_eta = 4 / (math.sqrt(HI) + math.sqrt(LO)) ** 2
print(f"momentum 0.9, step 0.1: {count(heavy_ball(0.1, 0.9), [0.0, 0.0])}")
print(f"momentum 0.9, step 1.0: {count(heavy_ball(1.0, 0.9), [0.0, 0.0])}")
print(f"Polyak's tuned momentum (beta {rho:.4f}, step {polyak_eta:.4f}): {count(heavy_ball(polyak_eta, rho), [0.0, 0.0])}")
print(f"Nesterov 0.9, step 0.1: {count(nesterov(0.1, 0.9), [0.0, 0.0])}")
for lr in (0.1, 0.01):
    print(f"Adam, lr {lr}: {count(adam(lr), ([0.0, 0.0], [0.0, 0.0], 0))}")
```

Observed output:

```text
== by hand: the first steps from w = (0, 0) ==
gradient at zero: (-0.815, -0.835)
gradient descent, step 1.0: w = (0.815, 0.835)
Adam step 1: m = (-0.0815, -0.0835), v = (0.000664, 0.000697), corrected m = (-0.815, -0.835), corrected v = (0.6642, 0.6972)
Adam step 1: w = (0.1000, 0.1000), that is lr * sign(g) in each coordinate

== the slow way: plain gradient descent ==
gradient descent, step 1.0: 362 steps
gradient descent, step 0.1: 3627 steps

== one change at a time ==
momentum 0.9, step 0.1: 338 steps
momentum 0.9, step 1.0: 122 steps
Polyak's tuned momentum (beta 0.7533, step 1.8359): 81 steps
Nesterov 0.9, step 0.1: 341 steps
Adam, lr 0.1: 373 steps
Adam, lr 0.01: 2379 steps
```

The second program is the counter-example of Reddi, Kale and Kumar, a construction from their paper and not a data set: the loss at step $t$ is $Cx$ when $t \bmod 3 = 1$ and $-x$ otherwise, on $x \in [-1, 1]$, so three steps cost $(C - 2)x$ and the best $x$ is $-1$.

```python
"""The counter-example of Reddi, Kale and Kumar, "On the Convergence of Adam and Beyond" (ICLR 2018), run. It is a construction from the paper,
not a data set. On x in [-1, 1] the loss at step t is f_t(x) = C x when t mod 3 = 1 and -x otherwise, with C > 2. Over every three steps the
gradients add to C - 2 > 0, so the best x is -1. The paper takes beta1 = 0 and beta2 = 1 / (1 + C^2) for Adam, and a step alpha / sqrt(t).
Standard library only."""
import math

C = 10.0
ALPHA = 0.1
B2 = 1 / (1 + C * C)
EPS = 1e-8


def grad(t):
    return C if t % 3 == 1 else -1.0


def run(kind, steps=30000, checkpoints=(3, 30, 300, 3000, 30000)):
    x, v, vmax = 0.0, 0.0, 0.0
    seen = {}
    for t in range(1, steps + 1):
        g = grad(t)
        a = ALPHA / math.sqrt(t)
        if kind == "sgd":
            x -= a * g
        else:
            v = B2 * v + (1 - B2) * g * g
            vhat = v / (1 - B2 ** t)  # bias correction, as in Adam
            if kind == "amsgrad":
                vmax = max(vmax, vhat)  # never let the scale forget a large gradient
                vhat = vmax
            x -= a * g / (math.sqrt(vhat) + EPS)
        x = max(-1.0, min(1.0, x))
        if t in checkpoints:
            seen[t] = x
    return seen


print(f"C = {C:g}, beta2 = 1/(1 + C^2) = {B2:.5f}; the best x is -1 because C - 2 = {C - 2:g} > 0 per three steps")
print(f"{'step':>7} {'SGD':>8} {'Adam':>8} {'AMSGrad':>8}")
runs = {k: run(k) for k in ("sgd", "adam", "amsgrad")}
for t in (3, 30, 300, 3000, 30000):
    print(f"{t:7d} {runs['sgd'][t]:8.3f} {runs['adam'][t]:8.3f} {runs['amsgrad'][t]:8.3f}")
print()
print("regret per step after 30000 steps (average loss of the iterate minus the loss of x = -1):")
for k in ("sgd", "adam", "amsgrad"):
    x = runs[k][30000]
    per_step = ((C * x) + (-x) * 2) / 3 - ((C * -1) + (+1) * 2) / 3  # loss of x on an average step minus loss of x = -1
    print(f"  {k:8s} x = {x:6.3f}: {per_step:.3f}")
```

Observed output:

```text
C = 10, beta2 = 1/(1 + C^2) = 0.00990; the best x is -1 because C - 2 = 8 > 0 per three steps
   step      SGD     Adam  AMSGrad
      3   -0.872    0.008   -0.087
     30   -0.963    0.155   -0.295
    300   -0.988    0.700   -0.930
   3000   -0.996    1.000   -1.000
  30000   -0.999    1.000   -1.000

regret per step after 30000 steps (average loss of the iterate minus the loss of x = -1):
  sgd      x = -0.999: 0.003
  adam     x =  1.000: 5.333
  amsgrad  x = -1.000: 0.000
```

The third compares an $L_2$ penalty inside Adam with decoupled decay. It is a constructed demonstration: two weights start at 1, with loss gradients of size 1 and 0.001 and the same decay strength.

```python
"""Weight decay inside Adam (an L2 penalty added to the gradient) against decoupled weight decay (AdamW, Loshchilov and Hutter, ICLR 2019).
Two weights both start at 1. The loss gradient of weight A is +-1 at random and that of weight B is +-0.001 (a weight that is touched by little
signal, like the embedding of a rare token); both have a decay strength of 1.0. The signs come from a fixed linear congruential generator, so the
run is the same every time. This is a constructed demonstration, not a measurement of a real model. Standard library only."""
import math

LR, DECAY, B1, B2, EPS = 0.001, 1.0, 0.9, 0.999, 1e-8
SCALES = {"weight A, gradient 1": 1.0, "weight B, gradient 0.001": 0.001}


def signs(n, seed=12345):
    s, out = seed, []
    for _ in range(n):
        s = (1103515245 * s + 12345) % 2 ** 31
        out.append(1.0 if (s >> 16) & 1 else -1.0)
    return out


def run(mode, scale, steps=3000, marks=(100, 500, 1000, 3000)):
    u = signs(steps)
    w, m, v = 1.0, 0.0, 0.0
    seen = {}
    for t in range(1, steps + 1):
        g = scale * u[t - 1]
        if mode == "l2":
            g += DECAY * w  # the penalty goes into the gradient, then through Adam's scaling
        m = B1 * m + (1 - B1) * g
        v = B2 * v + (1 - B2) * g * g
        step = LR * (m / (1 - B1 ** t)) / (math.sqrt(v / (1 - B2 ** t)) + EPS)
        w -= step
        if mode == "decoupled":
            w -= LR * DECAY * w  # the decay is applied to the weight itself, outside the adaptive scaling
        if t in marks:
            seen[t] = w
    return seen


print(f"learning rate {LR}, decay strength {DECAY}; weights start at 1")
print(f"{'':<36} {'step 100':>9} {'500':>7} {'1000':>7} {'3000':>7}")
for mode, label in (("l2", "Adam + L2"), ("decoupled", "AdamW")):
    for name, scale in SCALES.items():
        seen = run(mode, scale)
        print(f"{label + ', ' + name:<36} " + " ".join(f"{seen[t]:9.3f}" if i == 0 else f"{seen[t]:7.3f}" for i, t in enumerate((100, 500, 1000, 3000))))
print()
print(f"pure decay would leave exp(-lr * decay * steps) of the weight: {math.exp(-LR * DECAY * 100):.3f} at 100, {math.exp(-LR * DECAY * 500):.3f} at 500, "
      f"{math.exp(-LR * DECAY * 1000):.3f} at 1000, {math.exp(-LR * DECAY * 3000):.3f} at 3000")
```

Observed output:

```text
learning rate 0.001, decay strength 1.0; weights start at 1
                                      step 100     500    1000    3000
Adam + L2, weight A, gradient 1          0.933   0.701   0.453   0.089
Adam + L2, weight B, gradient 0.001      0.902   0.561   0.258   0.000
AdamW, weight A, gradient 1              0.908   0.630   0.366   0.068
AdamW, weight B, gradient 0.001          0.908   0.630   0.366   0.068

pure decay would leave exp(-lr * decay * steps) of the weight: 0.905 at 100, 0.607 at 500, 0.368 at 1000, 0.050 at 3000
```

What to read in these outputs. **Program 1:** the first Adam step is (0.1000, 0.1000), the sign step. Tuned momentum needs 81 steps against 362 for plain descent at its best fixed step; Adam at lr 0.1 needs 373. **Program 2:** after 30,000 steps Adam sits at 1.000, the point with the largest loss; its regret is 5.333 per step against 0.003 for SGD and 0.000 for AMSGrad. **Program 3:** at step 1,000 AdamW has left 0.366 of both weights, and Adam with an $L_2$ penalty has left 0.453 of weight A and 0.258 of weight B; at step 3,000 weight B is at 0.000 while weight A is at 0.089. The weight with the smaller gradient is decayed faster, which is the distortion that AdamW removes.

![Steps for gradient descent, momentum, Nesterov and Adam to reach 1e-6 of the minimum](images/steps-by-optimizer.svg)

![Position of SGD, Adam and AMSGrad on the Reddi, Kale and Kumar counter-example](images/adam-counterexample.svg)

### Try It: Race Three Optimizers on One Bowl

The bowl has curvatures 1 and 1/condition number, and starts at (1, 0.5). Gradient descent uses its best fixed step; momentum uses Polyak's tuned step and momentum; Adam uses the learning rate you choose. The chart shows each loss as a share of the starting loss on a log scale, and the cells give the steps each needs to lose a millionth (at most 600). Turn the bowl and watch which optimizer cares.

<!-- play: m2-optimizer-race-lab -->

Things to try:

- **Stretched along the axes, condition number 100.** Gradient descent needs 346 steps, tuned momentum 58, Adam (lr 0.1) 82.
- **Turn the same bowl 30 degrees.** Gradient descent and momentum still need 346 and 58, because they do not depend on how the axes are laid out; Adam now needs 334. At 60 degrees it needs 297, and at 90 degrees, where the bowl is aligned again, 95. Adam's per-coordinate scaling helps only when the curvature lines up with the coordinates.
- **Condition number 1000, aligned.** Gradient descent is not there in 600 steps, momentum needs 204, Adam 82. Turned 30 degrees, Adam is not there in 600 either.
- **"Round bowl" (condition number 1).** Gradient descent and momentum finish in 1 step; Adam needs 111: with nothing to fix, its sign-like steps are a cost.
- **Adam's learning rate on the 30-degree bowl at condition number 100.** At 0.01 it is not there in 600 steps; at 0.5 it takes 95.

---

## 1. How It Works (Core)

The evolution of modern optimization can be understood as solving three consecutive geometric challenges on ill-conditioned loss surfaces:

**Challenge 1: Curvature Asymmetry & Ravines**

```mermaid
flowchart TD
    BGD["Batch Gradient Descent<br/>Slow along flat floor,<br/>oscillates along canyon walls"] --> MOM["Polyak Momentum / NAG<br/>Accumulates velocity along consistent<br/>directions, dampens oscillations"]
```

**Challenge 2: Coordinate Scale Disparity**

```mermaid
flowchart TD
    MOM["Momentum"] --> ADAGRAD["AdaGrad<br/>Individual learning rate per coordinate<br/>via sum of squared gradients"]
    ADAGRAD --> RMS["RMSProp<br/>Fixes premature stopping via EMA<br/>of squared gradients"]
```

**Challenge 3: High Stochasticity & Regularization**

```mermaid
flowchart TD
    RMS["RMSProp"] --> ADAM["Adam<br/>Combines first moment (momentum) +<br/>second moment (RMSProp) + bias correction"]
    ADAM --> ADAMW["AdamW<br/>Decouples weight decay from<br/>adaptive gradient scaling"]
```

### The Optimization Taxonomy

| Optimizer | Update Equation Core | Key Mechanism | Best Use Case | Critical Failure Mode |
| :--- | :--- | :--- | :--- | :--- |
| **Batch GD** | $\theta_{t+1} = \theta_t - \eta \nabla f(\theta_t)$ | Exact dataset gradient | Small datasets, convex loss | $\mathcal{O}(N)$ memory/compute; cannot escape saddle points |
| **SGD (Mini-batch)** | $\theta_{t+1} = \theta_t - \eta g_t(\mathcal{B})$ | Unbiased noisy gradient estimate | Scalable training on huge datasets | Severe oscillation in ill-conditioned ravines ($\kappa \gg 1$) |
| **SGD + Momentum** | $v_t = \beta v_{t-1} + \eta g_t$<br>$\theta_{t+1} = \theta_t - v_t$ | Heavy-ball physical momentum | Computer Vision (ResNets, ConvNets) | Overshooting narrow minima when $\beta$ is too large |
| **Nesterov (NAG)** | Evaluates gradient at lookahead $\theta_t - \beta v_{t-1}$ | Anticipatory braking | High-momentum convex optimization | More complex state tracking |
| **AdaGrad** | $\theta_{t+1} = \theta_t - \frac{\eta}{\sqrt{G_t} + \epsilon} \odot g_t$ | Cumulative sum of squared gradients | Sparse data (word embeddings, CTR) | Monotonically increasing $G_t$ freezes learning prematurely |
| **RMSProp** | $v_t = \beta v_{t-1} + (1-\beta)g_t^2$<br>$\theta_{t+1} = \theta_t - \frac{\eta}{\sqrt{v_t}+\epsilon} \odot g_t$ | Exponential moving average of second moment | Non-stationary problems, RNNs | Sensitive to global learning rate $\eta$ |
| **Adam** | Combines $m_t$ (first moment) and $v_t$ (second moment) with bias correction | Directional smoothing + coordinate normalization | Default for Transformers, LLMs, NLP | $L_2$ weight decay interaction destroys regularization balance |
| **AdamW** | $\theta_{t+1} = (1 - \eta \lambda)\theta_t - \frac{\eta}{\sqrt{\hat{v}_t}+\epsilon}\hat{m}_t$ | Decoupled true weight decay | Modern Transformers, ViTs, LLMs | Requires careful tuning of $\lambda$ across batch sizes |

---

## 2. The Mathematics Behind It (2.1 Core, 2.2 to 2.6 Advanced)

### 2.1 Batch Gradient Descent and the Learning Rate Upper Bound

Let $f: \mathbb{R}^d \to \mathbb{R}$ be an $L$-smooth, $\mu$-strongly convex quadratic loss function:
$$f(\theta) = \frac{1}{2} \theta^\top H \theta - \mathbf{b}^\top \theta$$
where the Hessian $H$ is symmetric and positive definite ($H \succ 0$), with eigenvalues:
$$0 < \mu = \lambda_{\min} \le \lambda_i \le \lambda_{\max} = L$$

The exact gradient is:
$$\nabla f(\theta) = H \theta - \mathbf{b}$$
and the unique global minimum satisfies $\theta^* = H^{-1}\mathbf{b}$.

The Batch Gradient Descent (BGD) update rule is:
$$\theta_{t+1} = \theta_t - \eta \nabla f(\theta_t) = \theta_t - \eta (H \theta_t - \mathbf{b})$$

Subtracting the optimum $\theta^*$ from both sides:
$$\theta_{t+1} - \theta^* = \theta_t - \theta^* - \eta (H \theta_t - H \theta^*) = (I - \eta H)(\theta_t - \theta^*)$$

Let $\mathbf{e}_t = \theta_t - \theta^*$ be the parameter error vector at iteration $t$. Applying the update recursively:
$$\mathbf{e}_t = (I - \eta H)^t \mathbf{e}_0$$

Decomposing $\mathbf{e}_0$ into the orthonormal eigenvector basis of $H$ ($\mathbf{v}_1, \dots, \mathbf{v}_d$):
$$\mathbf{e}_t = \sum_{i=1}^d c_i (1 - \eta \lambda_i)^t \mathbf{v}_i$$

#### Theorem: Upper Bound on Step Size
To guarantee convergence ($\lim_{t \to \infty} \mathbf{e}_t = \mathbf{0}$), every eigenvalue contraction factor must satisfy $|1 - \eta \lambda_i| < 1$:
$$-1 < 1 - \eta \lambda_i < 1 \iff 0 < \eta < \frac{2}{\lambda_i} \qquad \forall i$$

Because this must hold for all eigenvalues, the step size is strictly bounded by the maximum eigenvalue (the Lipschitz constant $L = \lambda_{\max}$):

$$\eta < \frac{2}{\lambda_{\max}(H)}$$

If $\eta \ge \frac{2}{\lambda_{\max}}$, the error along the principal eigenvector $\mathbf{v}_{\max}$ explodes exponentially:
$$\lim_{t \to \infty} |1 - \eta \lambda_{\max}|^t = \infty$$

#### Optimal Step Size and Convergence Rate
The optimal learning rate $\eta^*$ minimizes the spectral radius $\max_i |1 - \eta \lambda_i|$. This occurs when the shrinkage along the steepest direction equals the negative shrinkage along the flattest direction:
$$1 - \eta^* \lambda_{\min} = -(1 - \eta^* \lambda_{\max}) \implies \eta^* = \frac{2}{\lambda_{\max} + \lambda_{\min}}$$

At $\eta^*$, the contraction rate per iteration is:
$$\rho = \frac{\lambda_{\max} - \lambda_{\min}}{\lambda_{\max} + \lambda_{\min}} = \frac{\kappa - 1}{\kappa + 1}$$
where $\kappa = \frac{\lambda_{\max}}{\lambda_{\min}}$ is the condition number.

---

### 2.2 Stochastic Gradient Descent (SGD) and Mini-Batch Trade-offs

In empirical risk minimization over a dataset of $N$ samples:
$$f(\theta) = \frac{1}{N} \sum_{i=1}^N f_i(\theta)$$

Computing the true gradient $\nabla f(\theta) = \frac{1}{N} \sum_{i=1}^N \nabla f_i(\theta)$ requires $\mathcal{O}(N)$ forward and backward passes. For $N = 10^9$, a single step is computationally impossible.

#### The Stochastic Approximation
Instead of all $N$ samples, SGD samples a random mini-batch $\mathcal{B} \subset \{1, \dots, N\}$ of size $B = |\mathcal{B}|$:
$$g_t(\theta) = \frac{1}{B} \sum_{i \in \mathcal{B}} \nabla f_i(\theta)$$

The mini-batch gradient is an **unbiased estimator** of the true gradient:
$$\mathbb{E}[g_t(\theta)] = \nabla f(\theta)$$

However, it introduces stochastic gradient noise $\boldsymbol{\xi}_t = g_t(\theta) - \nabla f(\theta)$:
$$\mathbb{E}[\boldsymbol{\xi}_t] = \mathbf{0}, \qquad \text{Var}(g_t(\theta)) = \mathbb{E}[\|\boldsymbol{\xi}_t\|_2^2] = \frac{\sigma^2}{B}$$
where $\sigma^2$ is the sample-level variance.

**Small Mini-Batch ($B = 1$, Pure SGD)**

```mermaid
flowchart TD
    B1["Batch Size B = 1<br/>(Pure SGD)"] -->|"High Variance Noise"| ESCAPE["Explores Loss Surface /<br/>Escapes Saddle Points"]
    B1 -->|"Slow Per-Epoch Matrix Ops"| LOWTHROUGHPUT["Under-utilizes GPU<br/>Tensor Cores"]
```

**Large Mini-Batch ($B = 4096$)**

```mermaid
flowchart TD
    B2["Batch Size B = 4096<br/>(Large Mini-Batch)"] -->|"Low Variance Noise"| FAST["High GPU Matrix-Multiplication<br/>Throughput"]
    B2 -->|"Generalization Gap"| SHARP["Risk of getting trapped<br/>in sharp minima"]
```

#### The Noise Ball and the Learning Rate Schedule
Because $\text{Var}(g_t) > 0$, SGD with a constant learning rate $\eta$ does *not* converge to $\theta^*$. Instead, it wanders inside a **stochastic noise ball** around $\theta^*$ whose radius scales with $\eta \frac{\sigma^2}{B}$:
$$\lim_{t \to \infty} \mathbb{E}[\|\theta_t - \theta^*\|_2^2] \approx \frac{\eta \sigma^2}{2 \mu B}$$

To guarantee asymptotic convergence to the exact minimum, the Robbins-Monro conditions require the step size schedule $\eta_t$ to satisfy:
$$\sum_{t=1}^\infty \eta_t = \infty \quad (\text{can travel any distance}) \qquad \text{and} \qquad \sum_{t=1}^\infty \eta_t^2 < \infty \quad (\text{noise variance converges to zero})$$
Common practical schedules include **linear decay**, **step decay**, and **cosine annealing**.

---

### 2.3 Polyak Momentum vs. Nesterov Accelerated Gradient (NAG)

#### Polyak Heavy-Ball Momentum (1964)
In an ill-conditioned ravine, SGD oscillates violently in the high-curvature direction while making agonizingly slow progress along the flat valley floor. Polyak momentum introduces a physical analogy: a heavy particle rolling down the surface, accumulating velocity along directions where the gradient consistently points the same way.

The update equations are:
$$v_t = \beta v_{t-1} + \eta g_t(\theta_t)$$
$$\theta_{t+1} = \theta_t - v_t$$
where $\beta \in [0, 1)$ is the momentum decay factor (typically $0.9$).

Expanding $v_t$ as an exponentially weighted sum of past gradients:
$$v_t = \eta \sum_{k=0}^t \beta^k g_{t-k}$$
- In oscillating directions: successive gradients alternate signs ($+g, -g, +g, -g$), canceling each other out in the sum.
- In persistent directions: successive gradients have the same sign ($+g, +g, +g$), accelerating the effective velocity by a factor of $\frac{1}{1 - \beta}$. For $\beta = 0.9$, the effective step size along the valley floor is magnified **10x**!

On an ill-conditioned quadratic, Polyak momentum accelerates the contraction rate from $\frac{\kappa - 1}{\kappa + 1}$ to:
$$\rho_{\text{momentum}} = \frac{\sqrt{\kappa} - 1}{\sqrt{\kappa} + 1}$$
When $\kappa = 10{,}000$:
- Standard GD contraction: $\frac{9999}{10001} \approx 0.9998$
- Momentum contraction: $\frac{100 - 1}{100 + 1} \approx 0.9802$ (a $100\times$ theoretical acceleration!)

**Polyak Momentum**

```mermaid
flowchart TD
    P1["Compute gradient at current<br/>position theta_t"] --> P2["Blend with past velocity:<br/>v_t = beta v_{t-1} + eta grad f(theta_t)"]
    P2 --> P3["Take step:<br/>theta_{t+1} = theta_t - v_t"]
```

**Nesterov Accelerated Gradient (NAG)**

```mermaid
flowchart TD
    N1["Project forward along velocity:<br/>theta_lookahead = theta_t - beta v_{t-1}"] --> N2["Compute gradient at lookahead:<br/>grad f(theta_lookahead)"]
    N2 --> N3["Apply correction:<br/>v_t = beta v_{t-1} + eta grad f(theta_lookahead)"]
    N3 --> N4["Take step:<br/>theta_{t+1} = theta_t - v_t"]
```

#### Nesterov Accelerated Gradient (NAG, 1983)
Polyak momentum has a notable flaw: a particle moving at high velocity toward a minimum can shoot right past it before the opposing gradients decelerate it.

Nesterov introduced a "smart braking" mechanism: evaluate the gradient not at the current position $\theta_t$, but at the **lookahead position** where the momentum step alone would carry the particle:
$$\theta_{\text{lookahead}} = \theta_t - \beta v_{t-1}$$
$$v_t = \beta v_{t-1} + \eta \nabla f(\theta_{\text{lookahead}})$$
$$\theta_{t+1} = \theta_t - v_t$$

If the momentum vector is about to carry the model up a steep opposite canyon wall, $\nabla f(\theta_{\text{lookahead}})$ detects the opposing slope *in advance* and applies braking force before the step occurs. NAG achieves the mathematically optimal convergence rate of $\mathcal{O}(1/t^2)$ for smooth convex functions (compared to $\mathcal{O}(1/t)$ for standard GD).

---

### 2.4 Adaptive Learning Rates: AdaGrad and RMSProp

Standard SGD and Momentum apply a single scalar learning rate $\eta$ across all $d$ dimensions. In practice, some features are dense and frequently active with massive gradients, while others are sparse with tiny, infrequent gradients.

#### AdaGrad (Duchi et al., 2011)
AdaGrad adapts the learning rate per parameter by dividing by the square root of the sum of all historical squared gradients:
$$G_t = G_{t-1} + g_t \odot g_t$$
$$\theta_{t+1} = \theta_t - \frac{\eta}{\sqrt{G_t} + \epsilon} \odot g_t$$
where $\odot$ denotes elementwise multiplication, and $\epsilon \approx 10^{-8}$ prevents division by zero.

- Frequently updated parameters accumulate a huge $G_{t, i}$, shrinking their effective learning rate.
- Infrequently updated parameters maintain a small $G_{t, i}$, preserving a high learning rate.

**The Fatal Flaw of AdaGrad:** Because $g_t^2 \ge 0$, every entry of $G_t$ is monotonically non-decreasing ($G_{t, i} \ge G_{t-1, i}$). In deep neural networks requiring tens of thousands of iterations, $G_t$ grows so large that the effective step size $\frac{\eta}{\sqrt{G_t}}$ shrinks to zero, causing training to freeze long before finding an optimal solution.

#### RMSProp (Hinton, 2012)
RMSProp resolves AdaGrad's premature stopping by replacing the infinite cumulative sum with an **Exponential Moving Average (EMA)** of squared gradients:
$$v_t = \beta v_{t-1} + (1 - \beta) (g_t \odot g_t)$$
$$\theta_{t+1} = \theta_t - \frac{\eta}{\sqrt{v_t} + \epsilon} \odot g_t$$
where $\beta \approx 0.9$ or $0.99$.

Because past squared gradients are discounted exponentially by $\beta^k$, $v_t$ reflects the *recent* variance of the gradient rather than the entire training history. The effective step size can now adapt dynamically up or down.

---

### 2.5 The Adam Optimizer (Kingma & Ba, 2014)

**Adam** (Adaptive Moment Estimation) unites the strengths of Polyak Momentum (first raw moment $m_t$) and RMSProp (second uncentered moment $v_t$).

The complete Adam formulation is:
1. **Compute Mini-Batch Gradient:**
   $$g_t = \nabla_\theta \mathcal{L}(\theta_t)$$
2. **Update Biased First Moment Estimate:**
   $$m_t = \beta_1 m_{t-1} + (1 - \beta_1) g_t$$
3. **Update Biased Second Moment Estimate:**
   $$v_t = \beta_2 v_{t-1} + (1 - \beta_2) (g_t \odot g_t)$$
4. **Compute Bias-Corrected First Moment:**
   $$\hat{m}_t = \frac{m_t}{1 - \beta_1^t}$$
5. **Compute Bias-Corrected Second Moment:**
   $$\hat{v}_t = \frac{v_t}{1 - \beta_2^t}$$
6. **Update Model Parameters:**
   $$\theta_{t+1} = \theta_t - \frac{\eta}{\sqrt{\hat{v}_t} + \epsilon} \odot \hat{m}_t$$

Standard default hyperparameters: $\eta = 10^{-3}$, $\beta_1 = 0.9$, $\beta_2 = 0.999$, $\epsilon = 10^{-8}$.

#### Derivation of the Bias Correction Factors
At initialization ($t = 0$), moment vectors are initialized to zeros: $m_0 = \mathbf{0}, v_0 = \mathbf{0}$.
Let us unroll the recursion for $m_t$:
$$m_t = (1 - \beta_1) \sum_{i=1}^t \beta_1^{t-i} g_i$$

Taking expectations on both sides, assuming the true underlying gradient expectation $\mathbb{E}[g_i] \approx g$ is locally stationary:
$$\mathbb{E}[m_t] = \mathbb{E}\left[ (1 - \beta_1) \sum_{i=1}^t \beta_1^{t-i} g_i \right] \approx g (1 - \beta_1) \sum_{i=1}^t \beta_1^{t-i}$$

The summation is a finite geometric series with ratio $\beta_1$:
$$\sum_{i=1}^t \beta_1^{t-i} = \sum_{k=0}^{t-1} \beta_1^k = \frac{1 - \beta_1^t}{1 - \beta_1}$$

Substituting this back into the expectation:
$$\mathbb{E}[m_t] = g (1 - \beta_1) \left(\frac{1 - \beta_1^t}{1 - \beta_1}\right) = g (1 - \beta_1^t)$$

Notice that $\mathbb{E}[m_t] \ne g$; it is biased toward zero by the factor $(1 - \beta_1^t)$!
At $t = 1$ with $\beta_1 = 0.9$: $1 - \beta_1^1 = 0.1$. The uncorrected first moment $m_1$ is only $10\%$ of the true gradient!
For $\beta_2 = 0.999$ at $t = 1$: $1 - \beta_2^1 = 0.001$. The uncorrected second moment $v_1$ is only $0.1\%$ of the true squared gradient!

Dividing by the bias correction factors:
$$\hat{m}_t = \frac{m_t}{1 - \beta_1^t} \implies \mathbb{E}[\hat{m}_t] = g$$
$$\hat{v}_t = \frac{v_t}{1 - \beta_2^t} \implies \mathbb{E}[\hat{v}_t] = \mathbb{E}[g^2]$$
Without this correction, the parameter update at early iterations would suffer massive instability because $\sqrt{v_t}$ in the denominator would be artificially tiny, exploding the early step sizes!

---

### 2.6 Decoupled Weight Decay: AdamW (Loshchilov & Hutter, 2019)

In classical SGD, adding an $L_2$ regularization penalty to the loss function is mathematically identical to applying **weight decay**:
$$\mathcal{L}_{\text{reg}}(\theta) = \mathcal{L}(\theta) + \frac{1}{2} \lambda \|\theta\|_2^2$$
$$\nabla_\theta \mathcal{L}_{\text{reg}}(\theta) = \nabla \mathcal{L}(\theta) + \lambda \theta$$

The SGD update with $L_2$ regularization is:
$$\theta_{t+1} = \theta_t - \eta (\nabla \mathcal{L}(\theta_t) + \lambda \theta_t) = (1 - \eta \lambda) \theta_t - \eta \nabla \mathcal{L}(\theta_t)$$
Here, $(1 - \eta \lambda) \theta_t$ is true weight decay: every parameter shrinks by a fixed fraction $\eta \lambda$ at each step.

#### Why $L_2$ Regularization Fails in Adam
In standard implementations of Adam with an $L_2$ penalty (often mislabeled `weight_decay` in legacy frameworks), the combined gradient is passed into the optimizer:
$$g_t = \nabla \mathcal{L}(\theta_t) + \lambda \theta_t$$

Now, trace how this combined gradient enters the Adam update equation:
$$\theta_{t+1} = \theta_t - \frac{\eta}{\sqrt{\hat{v}_t} + \epsilon} \left( \hat{m}_t \right)$$
For simplicity, consider a single parameter $\theta$ in steady state ($\hat{m}_t \approx g_t$):
$$\theta_{t+1} \approx \theta_t - \frac{\eta}{\sqrt{\hat{v}_t} + \epsilon} (\nabla \mathcal{L}(\theta_t) + \lambda \theta_t) = \left( 1 - \frac{\eta \lambda}{\sqrt{\hat{v}_t} + \epsilon} \right) \theta_t - \frac{\eta}{\sqrt{\hat{v}_t} + \epsilon} \nabla \mathcal{L}(\theta_t)$$

Notice the effective regularization rate applied to parameter $\theta$:
$$\lambda_{\text{effective}} = \frac{\eta \lambda}{\sqrt{\hat{v}_t} + \epsilon}$$

This creates an unintended distortion:
1. **Frequently updated parameters with large gradients:** Have large $\hat{v}_t$. Their effective weight decay rate $\frac{\eta \lambda}{\sqrt{\hat{v}_t}}$ becomes **negligible**! Their weights grow uninhibitedly.
2. **Rarely updated parameters with small gradients:** Have tiny $\hat{v}_t$. Their effective weight decay rate is **amplified by orders of magnitude**, crushing their weights toward zero!

**The Adam + L2 Breakdown: Step 1 — Coupled Moment Accumulation**

```mermaid
flowchart TD
    L2["L2 Penalty:<br/>grad = grad_loss + lambda * theta"] --> MOM["v_t accumulates<br/>(grad_loss + lambda * theta)^2"]
    MOM --> DENOM["Step divides by sqrt(v_t)"]
```

**The Adam + L2 Breakdown: Step 2 — Distorted Weight Decay**

```mermaid
flowchart TD
    DISTORT["Effective decay = lambda / sqrt(v_t)"] --> RES1["Large gradients:<br/>Tiny decay (weights blow up)"]
    DISTORT --> RES2["Small gradients:<br/>Massive decay (weights crushed)"]
```

**The AdamW Solution (Decoupled Weight Decay)**

```mermaid
flowchart TD
    SEP["Decouple:<br/>g_t = grad_loss only"] --> WDEC["Weight decay applied directly:<br/>(1 - eta * lambda) * theta"]
    SEP --> ADM["Adaptive step applied independently:<br/>- eta * m_hat / sqrt(v_hat)"]
    WDEC --> UNIFORM["Every parameter decays uniformly<br/>at rate eta * lambda"]
```

#### The AdamW Formulation
Loshchilov & Hutter proposed **AdamW**, which completely decouples the weight decay step from the adaptive gradient update:

$$\theta_{t+1} = (1 - \eta \lambda) \theta_t - \frac{\eta}{\sqrt{\hat{v}_t} + \epsilon} \odot \hat{m}_t$$
where $m_t$ and $v_t$ are computed using the **pure loss gradient** $\nabla \mathcal{L}(\theta_t)$, without adding $\lambda \theta_t$.

Every parameter now experiences true, uniform weight decay proportional to its value, regardless of gradient frequency or magnitude.

---

## 3. Real Case Study: Adam's Short Memory and Decoupled Weight Decay (Advanced)

Two published results change how Adam should be used. This section states what they say and what we measured, and keeps the two apart.

### Case 1: Adam Does Not Always Converge (Reddi, Kale and Kumar, ICLR 2018)

The authors show a convex problem on which Adam, with the settings $\beta_1 = 0$ and $\beta_2 = 1/(1 + C^2)$, ends at the worst point. The mechanism: the one large gradient $C$ in every three steps is divided by a running scale that is almost entirely made of the latest squared gradient, so it is "scaled down by a factor of almost $C$", while the two small gradients of size 1 are not scaled down; the sum of the three steps points the wrong way. Their remedy, AMSGrad, never lets the scale shrink (it keeps the maximum of the running average), which gives Adam a "long-term memory" of large gradients.

| Run (Program 2, $C = 10$, step $0.1/\sqrt{t}$) | $x$ after 300 steps | $x$ after 30,000 steps | Regret per step |
| :--- | ---: | ---: | ---: |
| SGD | -0.988 | -0.999 | 0.003 |
| Adam | 0.700 | 1.000 | 5.333 |
| AMSGrad | -0.930 | -1.000 | 0.000 |

What the case does and does not say. It is a construction on a one-dimensional convex problem, designed to isolate the cause; it is not a measurement of how often Adam fails on a neural network, where it is the default for good reasons (Workflow 1 shows the benefit on badly scaled features). What it shows is that "Adam has converged because the loss stopped moving" is a claim that needs checking, and that the average squared gradient is a design decision with consequences.

### Case 2: L2 Regularization Is Not Weight Decay in Adam (Loshchilov and Hutter, ICLR 2019)

The authors' abstract states that the two are "equivalent for standard stochastic gradient descent (when rescaled by the learning rate), but as we demonstrate this is not the case for adaptive gradient algorithms, such as Adam", and that common implementations "employ L2 regularization (often calling it weight decay in what may be misleading due to the inequivalence we expose)". AdamW applies the decay to the weights directly, outside the adaptive scaling, and in their image classification experiments substantially improves Adam's generalization.

What we measured in Program 3 is the mechanism only, on two weights we made up: with the same decay strength and learning rate, AdamW leaves 0.366 of both weights at step 1,000, while Adam with an $L_2$ penalty leaves 0.453 of the weight with a large gradient and 0.258 of the one with a small gradient (and 0.000 of it by step 3,000). We did not train a transformer, and the size of the effect on real models is in the paper, not here.

![Weights under Adam with an L2 penalty and under AdamW](images/decoupled-decay.svg)

---

## 4. Building It From Scratch (Hands-on)

We implement vectorized versions of **SGD**, **SGD with Polyak Momentum**, **RMSProp**, **Adam**, and **AdamW** in pure NumPy. We evaluate them on a challenging ill-conditioned quadratic bowl:

$$f(x_1, x_2) = \frac{1}{2} (50 x_1^2 + x_2^2)$$
with Hessian eigenvalues $\lambda_{\max} = 50, \lambda_{\min} = 1$, condition number $\kappa = 50$, and global minimum at $(0, 0)$.

### Executable Python Implementation

```python
"""Comparative Benchmark of First-Order, Accelerated, and Adaptive Optimizers.

Implements pure NumPy vectorized versions of:
1. SGD (Standard Gradient Descent)
2. SGD + Polyak Momentum
3. RMSProp
4. Adam (Adaptive Moment Estimation)
5. AdamW (Decoupled Weight Decay)
"""

from typing import Callable, Dict, List, Tuple
import numpy as np


class IllConditionedBowl:
    """Quadratic objective: f(x) = 0.5 * (50 * x[0]^2 + x[1]^2)."""

    def __init__(self, cond: float = 50.0):
        self.cond = cond

    def loss(self, x: np.ndarray) -> float:
        return float(0.5 * (self.cond * (x[0] ** 2) + (x[1] ** 2)))

    def grad(self, x: np.ndarray) -> np.ndarray:
        return np.array([self.cond * x[0], x[1]], dtype=np.float64)


def optimize_sgd(
    objective: IllConditionedBowl,
    x0: np.ndarray,
    lr: float = 0.015,
    max_iters: int = 500,
    tol: float = 1e-4,
) -> Tuple[int, np.ndarray, float, List[float]]:
    """Standard Stochastic / Batch Gradient Descent."""
    x = x0.copy()
    history = [objective.loss(x)]
    for t in range(1, max_iters + 1):
        g = objective.grad(x)
        if np.linalg.norm(g) < tol:
            return t, x, objective.loss(x), history
        x = x - lr * g
        history.append(objective.loss(x))
    return max_iters, x, objective.loss(x), history


def optimize_momentum(
    objective: IllConditionedBowl,
    x0: np.ndarray,
    lr: float = 0.015,
    beta: float = 0.9,
    max_iters: int = 500,
    tol: float = 1e-4,
) -> Tuple[int, np.ndarray, float, List[float]]:
    """Polyak Heavy-Ball Momentum Optimizer."""
    x = x0.copy()
    v = np.zeros_like(x)
    history = [objective.loss(x)]
    for t in range(1, max_iters + 1):
        g = objective.grad(x)
        if np.linalg.norm(g) < tol:
            return t, x, objective.loss(x), history
        v = beta * v + lr * g
        x = x - v
        history.append(objective.loss(x))
    return max_iters, x, objective.loss(x), history


def optimize_rmsprop(
    objective: IllConditionedBowl,
    x0: np.ndarray,
    lr: float = 0.2,
    beta: float = 0.99,
    eps: float = 1e-8,
    max_iters: int = 500,
    tol: float = 1e-4,
) -> Tuple[int, np.ndarray, float, List[float]]:
    """RMSProp Optimizer with Exponential Moving Average of Squared Gradients."""
    x = x0.copy()
    v = np.zeros_like(x)
    history = [objective.loss(x)]
    for t in range(1, max_iters + 1):
        g = objective.grad(x)
        if np.linalg.norm(g) < tol:
            return t, x, objective.loss(x), history
        v = beta * v + (1.0 - beta) * (g**2)
        x = x - lr * g / (np.sqrt(v) + eps)
        history.append(objective.loss(x))
    return max_iters, x, objective.loss(x), history


def optimize_adam(
    objective: IllConditionedBowl,
    x0: np.ndarray,
    lr: float = 0.4,
    beta1: float = 0.9,
    beta2: float = 0.999,
    eps: float = 1e-8,
    max_iters: int = 500,
    tol: float = 1e-4,
) -> Tuple[int, np.ndarray, float, List[float]]:
    """Adam Optimizer with First/Second Moments and Bias Correction."""
    x = x0.copy()
    m = np.zeros_like(x)
    v = np.zeros_like(x)
    history = [objective.loss(x)]
    for t in range(1, max_iters + 1):
        g = objective.grad(x)
        if np.linalg.norm(g) < tol:
            return t, x, objective.loss(x), history
        m = beta1 * m + (1.0 - beta1) * g
        v = beta2 * v + (1.0 - beta2) * (g**2)
        m_hat = m / (1.0 - beta1**t)
        v_hat = v / (1.0 - beta2**t)
        x = x - lr * m_hat / (np.sqrt(v_hat) + eps)
        history.append(objective.loss(x))
    return max_iters, x, objective.loss(x), history


def optimize_adamw(
    objective: IllConditionedBowl,
    x0: np.ndarray,
    lr: float = 0.4,
    beta1: float = 0.9,
    beta2: float = 0.999,
    weight_decay: float = 0.01,
    eps: float = 1e-8,
    max_iters: int = 500,
    tol: float = 1e-4,
) -> Tuple[int, np.ndarray, float, List[float]]:
    """AdamW Optimizer with Decoupled Weight Decay."""
    x = x0.copy()
    m = np.zeros_like(x)
    v = np.zeros_like(x)
    history = [objective.loss(x)]
    for t in range(1, max_iters + 1):
        g = objective.grad(x)
        if np.linalg.norm(g) < tol:
            return t, x, objective.loss(x), history
        m = beta1 * m + (1.0 - beta1) * g
        v = beta2 * v + (1.0 - beta2) * (g**2)
        m_hat = m / (1.0 - beta1**t)
        v_hat = v / (1.0 - beta2**t)
        # Decoupled weight decay step applied directly to x
        x = x * (1.0 - lr * weight_decay) - lr * m_hat / (np.sqrt(v_hat) + eps)
        history.append(objective.loss(x))
    return max_iters, x, objective.loss(x), history


if __name__ == "__main__":
    bowl = IllConditionedBowl(cond=50.0)
    start_point = np.array([2.0, 10.0], dtype=np.float64)

    print("=" * 75)
    print(
        f"OPTIMIZER COMPARISON ON ILL-CONDITIONED BOWL (kappa={bowl.cond}, x0={start_point})"
    )
    print(f"Convergence Criterion: ||grad f(x)|| < 1e-4")
    print("=" * 75)

    experiments = [
        ("SGD (lr=0.015)", lambda: optimize_sgd(bowl, start_point, lr=0.015)),
        (
            "SGD+Momentum (lr=0.015, b=0.9)",
            lambda: optimize_momentum(bowl, start_point, lr=0.015, beta=0.9),
        ),
        (
            "RMSProp (lr=0.2, b=0.99)",
            lambda: optimize_rmsprop(bowl, start_point, lr=0.2, beta=0.99),
        ),
        (
            "Adam (lr=0.4, b1=0.9, b2=0.999)",
            lambda: optimize_adam(bowl, start_point, lr=0.4),
        ),
        (
            "AdamW (lr=0.4, wd=0.01)",
            lambda: optimize_adamw(bowl, start_point, lr=0.4, weight_decay=0.01),
        ),
    ]

    for name, run_fn in experiments:
        steps, final_x, final_loss, hist = run_fn()
        grad_norm = np.linalg.norm(bowl.grad(final_x))
        print(f"\nOptimizer: {name}")
        print(f"  Iterations Taken : {steps:3d} / 500")
        print(
            f"  Final Position   : [{final_x[0]:.6e}, {final_x[1]:.6e}]"
        )
        print(f"  Final Loss       : {final_loss:.6e}")
        print(f"  Final ||grad||   : {grad_norm:.6e}")
        if steps < 500:
            print("  Status           : CONVERGED")
        else:
            print(
                "  Status           : REACHED MAX ITERATIONS (Slow Convergence)"
            )
```

### Observed Output

The captured output of the program above, run with NumPy 2.5. The five optimizers start at the same point and are compared on how many iterations they need to bring the gradient norm below 1e-4.

```text
===========================================================================
OPTIMIZER COMPARISON ON ILL-CONDITIONED BOWL (kappa=50.0, x0=[ 2. 10.])
Convergence Criterion: ||grad f(x)|| < 1e-4
===========================================================================

Optimizer: SGD (lr=0.015)
  Iterations Taken : 500 / 500
  Final Position   : [1.866527e-301, 5.225348e-03]
  Final Loss       : 1.365213e-05
  Final ||grad||   : 5.225348e-03
  Status           : REACHED MAX ITERATIONS (Slow Convergence)

Optimizer: SGD+Momentum (lr=0.015, b=0.9)
  Iterations Taken : 231 / 500
  Final Position   : [-1.575072e-06, 4.230976e-05]
  Final Loss       : 9.570793e-10
  Final ||grad||   : 8.939936e-05
  Status           : CONVERGED

Optimizer: RMSProp (lr=0.2, b=0.99)
  Iterations Taken :  83 / 500
  Final Position   : [-3.661876e-71, 9.239914e-05]
  Final Loss       : 4.268800e-09
  Final ||grad||   : 9.239914e-05
  Status           : CONVERGED

Optimizer: Adam (lr=0.4, b1=0.9, b2=0.999)
  Iterations Taken : 229 / 500
  Final Position   : [9.185229e-07, 3.324806e-05]
  Final Loss       : 5.738088e-10
  Final ||grad||   : 5.669783e-05
  Status           : CONVERGED

Optimizer: AdamW (lr=0.4, wd=0.01)
  Iterations Taken : 220 / 500
  Final Position   : [-2.102633e-07, 4.473718e-08]
  Final Loss       : 1.106267e-12
  Final ||grad||   : 1.051326e-05
  Status           : CONVERGED
```

What to read in it. With a step of 0.015 plain SGD (here a full gradient, so plain gradient descent) has a gradient norm of 5.2e-03 after 500 iterations, while momentum, RMSProp, Adam and AdamW get below 1e-4 in 231, 83, 229 and 220 iterations. The condition number is only 50, so the gap would widen on a worse-conditioned problem: the optimizers that divide by a gradient scale are insensitive to the axis scales, and momentum is insensitive to the step size within its stability range.

### Workflow 1: Optimizers on 569 Real Tumours

```python
"""Optimisers on real data: logistic regression on the 569 breast tumours of scikit-learn's breast cancer set (30 features and a bias), as in
Module 04. Needs numpy and scipy. The loss is the mean log loss. Full-batch runs start from zero weights; the mini-batch runs use a fixed seed."""
import numpy as np
from scipy.special import expit
from sklearn.datasets import load_breast_cancer

X0, t = load_breast_cancer(return_X_y=True)
y = (t == 0).astype(float)
n = len(y)
STD = np.c_[(X0 - X0.mean(0)) / X0.std(0), np.ones(n)]
RAW = np.c_[X0, np.ones(n)]


def loss(A, w, idx=slice(None)):
    z = A[idx] @ w
    return float(np.mean(np.logaddexp(0, z) - y[idx] * z))


def grad(A, w, idx=slice(None)):
    return A[idx].T @ (expit(A[idx] @ w) - y[idx]) / len(y[idx])


def descend(A, kind, steps, lr, beta=0.9, batch=None, seed=0, decay=False):
    """Returns the loss after every step (full loss, even when the gradient is a mini-batch)."""
    rng = np.random.default_rng(seed)
    w = np.zeros(A.shape[1])
    mom = np.zeros_like(w)
    m = np.zeros_like(w)
    v = np.zeros_like(w)
    out = [loss(A, w)]
    for k in range(1, steps + 1):
        idx = slice(None) if batch is None else rng.choice(n, batch, replace=False)
        eta = lr / np.sqrt(k) if decay else lr
        if kind == "nesterov":
            g = grad(A, w - eta * beta * mom, idx)
        else:
            g = grad(A, w, idx)
        if kind == "gd":
            w = w - eta * g
        elif kind == "momentum":
            mom = beta * mom + g
            w = w - eta * mom
        elif kind == "nesterov":
            mom = beta * mom + g
            w = w - eta * mom
        elif kind == "adam":
            m = 0.9 * m + 0.1 * g
            v = 0.999 * v + 0.001 * g * g
            w = w - eta * (m / (1 - 0.9 ** k)) / (np.sqrt(v / (1 - 0.999 ** k)) + 1e-8)
        out.append(loss(A, w))
    return np.array(out)


H0 = 0.25 * STD.T @ STD / n
lmax = np.linalg.eigvalsh(H0)[-1]
print(f"standardised features: largest curvature at zero {lmax:.3f}, so the largest safe fixed step is {2 / lmax:.3f}")
print()
print("== full batch, standardised features: loss after 10, 100 and 1000 steps (a nearly unpenalised fit reaches 0.0049) ==")
runs = {
    "gradient descent, step 1/lmax": descend(STD, "gd", 1000, 1 / lmax),
    "momentum 0.9, step 0.1": descend(STD, "momentum", 1000, 0.1),
    "Nesterov 0.9, step 0.1": descend(STD, "nesterov", 1000, 0.1),
    "Adam, lr 0.01": descend(STD, "adam", 1000, 0.01),
    "Adam, lr 0.1": descend(STD, "adam", 1000, 0.1),
}
for name, ls in runs.items():
    print(f"{name:32s} {ls[10]:.4f} {ls[100]:.4f} {ls[1000]:.4f}")

print()
print("== the same optimisers with the raw features (no standardising), 2000 steps ==")
Hraw = 0.25 * RAW.T @ RAW / n
lraw = np.linalg.eigvalsh(Hraw)[-1]
for name, ls in {
    f"gradient descent, step 1/lmax = {1 / lraw:.1e}": descend(RAW, "gd", 2000, 1 / lraw),
    "Adam, lr 0.01": descend(RAW, "adam", 2000, 0.01),
    "Adam, lr 0.1": descend(RAW, "adam", 2000, 0.1),
}.items():
    print(f"{name:42s} {ls[2000]:.4f}")

print()
print("== mini-batches of 32, standardised, 3000 steps: how noisy is the loss at the end? ==")
for name, kw in (("constant step 0.3", dict(lr=0.3)), ("step 0.3 / sqrt(k)", dict(lr=0.3, decay=True))):
    ls = descend(STD, "gd", 3000, batch=32, **kw)
    tail = ls[-500:]
    print(f"{name:20s} loss at step 3000 {ls[-1]:.4f}; over the last 500 steps mean {tail.mean():.4f}, spread (max - min) {tail.max() - tail.min():.4f}")
full = descend(STD, "gd", 3000, 0.3)
print(f"{'full batch, step 0.3':20s} loss at step 3000 {full[-1]:.4f}; over the last 500 steps spread {full[-500:].max() - full[-500:].min():.6f}")
```

Observed output:

```text
standardised features: largest curvature at zero 3.320, so the largest safe fixed step is 0.602

== full batch, standardised features: loss after 10, 100 and 1000 steps (a nearly unpenalised fit reaches 0.0049) ==
gradient descent, step 1/lmax    0.1513 0.0763 0.0519
momentum 0.9, step 0.1           0.1043 0.0586 0.0457
Nesterov 0.9, step 0.1           0.1045 0.0588 0.0457
Adam, lr 0.01                    0.3107 0.0912 0.0503
Adam, lr 0.1                     0.0769 0.0524 0.0348

== the same optimisers with the raw features (no standardising), 2000 steps ==
gradient descent, step 1/lmax = 2.4e-06    0.3043
Adam, lr 0.01                              0.0808
Adam, lr 0.1                               0.1671

== mini-batches of 32, standardised, 3000 steps: how noisy is the loss at the end? ==
constant step 0.3    loss at step 3000 0.0467; over the last 500 steps mean 0.0472, spread (max - min) 0.0032
step 0.3 / sqrt(k)   loss at step 3000 0.0755; over the last 500 steps mean 0.0763, spread (max - min) 0.0016
full batch, step 0.3 loss at step 3000 0.0463; over the last 500 steps spread 0.000879
```

How to read it:

- **Standardised features, full batch.** At the standard fixed step 1/lmax (half the stability limit 2/lmax) gradient descent is at a loss of 0.0519 after 1,000 steps. Momentum is at 0.0457, Nesterov 0.0457, Adam at lr 0.1 0.0348; Adam at lr 0.01 is slow (0.3107 at step 10 and 0.0503 at step 1,000). The nearly unpenalised fit reaches 0.0049, so every method is still descending: the features are correlated (condition number 1.0e+05 in Module 04).
- **Raw features.** The standard fixed step 1/lmax is 2.4e-06 and 2,000 steps leave gradient descent at 0.3043. Adam with a learning rate of 0.01 reaches 0.0808 and with 0.1 reaches 0.1671: it is insensitive to the units, but its learning rate still matters.
- **Mini-batches of 32.** With a constant step of 0.3 the loss at the end moves by 0.0032 (max minus min over the last 500 steps) around a mean of 0.0472, against 0.000879 for full batch: that is the noise ball. A step of $0.3/\sqrt{k}$ cuts the spread to 0.0016 but leaves the loss higher (0.0755 at step 3,000), because the steps have become small.

![Loss of gradient descent, momentum and Adam on the breast cancer logistic regression](images/optimizers-on-tumours.svg)

### Workflow 2: The Drills and the Pitfalls, Computed

```python
"""The three drills of this module, computed. Needs numpy only."""
import numpy as np

print("== Drill 1: Adam's bias correction ==")
beta2, sigma2 = 0.999, 4.0
rng = np.random.default_rng(0)
g = rng.normal(0, np.sqrt(sigma2), size=(200000, 20))  # 200,000 runs of 20 steps, E[g^2] = 4
v = np.zeros(200000)
for t in range(1, 21):
    v = beta2 * v + (1 - beta2) * g[:, t - 1] ** 2
    if t in (1, 5, 20):
        print(f"t = {t:2d}: mean of v_t {v.mean():.5f} (theory sigma^2 (1 - beta2^t) = {sigma2 * (1 - beta2 ** t):.5f}); mean of corrected v_t {np.mean(v / (1 - beta2 ** t)):.4f} (sigma^2 = {sigma2})")

print()
print("== Drill 2: eigenvalues 250 and 0.5 ==")
lmax, lmin = 250.0, 0.5
print(f"condition number {lmax / lmin:g}, divergence threshold 2 / {lmax:g} = {2 / lmax}")
eta = 0.007
print(f"step {eta}: contraction {abs(1 - eta * lmax):.4f} (steep axis) and {abs(1 - eta * lmin):.4f} (flat axis)")
x = np.array([1.0, 1.0])
for k in range(1, 100001):
    x = x * np.array([1 - eta * lmax, 1 - eta * lmin])
    if abs(x[1]) < 1e-3:
        break
print(f"steps until the flat coordinate has shrunk 1000 times: {k} (formula ln 0.001 / ln 0.9965 = {np.log(1e-3) / np.log(0.9965):.0f})")
for e in (0.0079, 0.008, 0.0081):
    y = np.array([1.0, 1.0])
    for _ in range(3000):
        y = y * np.array([1 - e * lmax, 1 - e * lmin])
    print(f"step {e}: after 3000 steps the steep coordinate is {y[0]:.3e}")

print()
print("== Drill 3: the effective decay of an L2 penalty inside Adam ==")
lr, lam, eps = 1e-3, 1.0, 1e-8
for gabs in (1.0, 1e-4):
    print(f"|g| = {gabs:g}: effective decay per step {lr * lam / (gabs + eps):.3e}; AdamW decays {lr * lam:.1e}; ratio {lr * lam / (gabs + eps) / (lr * lam):.0f}")

print()
print("== Pitfall 1: where epsilon goes ==")
lr, eps = 0.1, 1e-8
m_hat, v_hat = 0.5, 0.0
print(f"v_hat = 0: step with eps outside the root {lr * m_hat / (np.sqrt(v_hat) + eps):.3e}, inside the root {lr * m_hat / np.sqrt(v_hat + eps):.3e}")
print(f"largest amplification of m_hat: outside 1/eps = {1 / eps:.0e}, inside 1/sqrt(eps) = {1 / np.sqrt(eps):.0e}")

print()
print("== Pitfall 2: Adam's first step without bias correction ==")
lr, b1, b2 = 0.1, 0.9, 0.999
g = 0.8
m, v = (1 - b1) * g, (1 - b2) * g * g
with_fix = lr * (m / (1 - b1)) / (np.sqrt(v / (1 - b2)) + eps)
without = lr * m / (np.sqrt(v) + eps)
print(f"gradient {g}: first step with correction {with_fix:.4f}, without {without:.4f}, ratio {without / with_fix:.2f} (0.1 / sqrt(0.001) = {0.1 / np.sqrt(0.001):.2f})")
```

Observed output:

```text
== Drill 1: Adam's bias correction ==
t =  1: mean of v_t 0.00398 (theory sigma^2 (1 - beta2^t) = 0.00400); mean of corrected v_t 3.9842 (sigma^2 = 4.0)
t =  5: mean of v_t 0.01995 (theory sigma^2 (1 - beta2^t) = 0.01996); mean of corrected v_t 3.9976 (sigma^2 = 4.0)
t = 20: mean of v_t 0.07922 (theory sigma^2 (1 - beta2^t) = 0.07924); mean of corrected v_t 3.9989 (sigma^2 = 4.0)

== Drill 2: eigenvalues 250 and 0.5 ==
condition number 500, divergence threshold 2 / 250 = 0.008
step 0.007: contraction 0.7500 (steep axis) and 0.9965 (flat axis)
steps until the flat coordinate has shrunk 1000 times: 1971 (formula ln 0.001 / ln 0.9965 = 1970)
step 0.0079: after 3000 steps the steep coordinate is 1.032e-33
step 0.008: after 3000 steps the steep coordinate is 1.000e+00
step 0.0081: after 3000 steps the steep coordinate is 1.485e+32

== Drill 3: the effective decay of an L2 penalty inside Adam ==
|g| = 1: effective decay per step 1.000e-03; AdamW decays 1.0e-03; ratio 1
|g| = 0.0001: effective decay per step 9.999e+00; AdamW decays 1.0e-03; ratio 9999

== Pitfall 1: where epsilon goes ==
v_hat = 0: step with eps outside the root 5.000e+06, inside the root 5.000e+02
largest amplification of m_hat: outside 1/eps = 1e+08, inside 1/sqrt(eps) = 1e+04

== Pitfall 2: Adam's first step without bias correction ==
gradient 0.8: first step with correction 0.1000, without 0.3162, ratio 3.16 (0.1 / sqrt(0.001) = 3.16)
```

The solutions in Section 6 use these values. Drill 3's formula gives an "effective decay" of 9.999 per step for a weight with a gradient of $10^{-4}$: more than 1, which is not a rate the optimizer can reach, because Adam's step is bounded by about the learning rate. The steady-state formula shows the direction of the distortion, not the size of the effect (Program 3 measured the size on a small example).

---

## 5. Common Mistakes and How to Fix Them (Hands-on)

### Anti-Pattern 1: The Epsilon Placement Trap in Adam

In custom CUDA kernels or scratch optimizer implementations, placement of the numerical stability parameter $\epsilon$ within the denominator produces drastically different numerical behavior:

```python
import numpy as np

lr, eps = 0.1, 1e-8
m_hat, v_hat = np.array([0.5]), np.array([0.0])  # a coordinate whose squared-gradient average is still zero

# Epsilon placed inside the square root (a different algorithm from the paper's):
update = lr * m_hat / np.sqrt(v_hat + eps)

# Epsilon placed outside the square root (the formulation of the Adam paper and of PyTorch):
update = lr * m_hat / (np.sqrt(v_hat) + eps)
```

**Why this matters (both placements are in use, and they are different algorithms):**
If $v_{\text{hat}} \to 0$ (common in early training or dormant parameters), $\frac{1}{\sqrt{v_{\text{hat}} + \epsilon}} \to \frac{1}{\sqrt{10^{-8}}} = 10^4 = 10{,}000$.
In contrast, $\frac{1}{\sqrt{v_{\text{hat}}} + \epsilon} \to \frac{1}{10^{-8}} = 10^8$.
The largest amplification of $\hat m$ is $1/\epsilon$ outside the root and $1/\sqrt{\epsilon}$ inside, so a value of $\epsilon$ tuned for one placement does not transfer to the other (Workflow 2: with $\hat v = 0$ and $\hat m = 0.5$ the step is 5.000e+06 outside and 5.000e+02 inside). When you reproduce a published result, copy the placement of the reference implementation.

---

### Anti-Pattern 2: Omitting Bias Correction in Warmup Schedules

Some developers omit Adam's bias correction steps ($\hat{m}_t = \frac{m_t}{1 - \beta_1^t}$ and $\hat{v}_t = \frac{v_t}{1 - \beta_2^t}$) under the assumption that "learning rate warmup will hide the initialization artifacts."

```python
import numpy as np

lr, beta1, beta2, eps, t = 0.1, 0.9, 0.999, 1e-8, 1
g = np.array([0.8])
m, v = (1 - beta1) * g, (1 - beta2) * g * g  # the moments after the first step

# Omitting bias correction
# At step t=1, with beta2=0.999, v_1 is underestimated by 1000x (and m_1 by 10x)!
step = lr * m / (np.sqrt(v) + eps)

# Apply the exact bias correction
bias_correction1 = 1.0 - beta1**t
bias_correction2 = 1.0 - beta2**t
step = lr * (m / bias_correction1) / (np.sqrt(v / bias_correction2) + eps)
```

**Consequence:** Without bias correction at $t = 1$, $m_1 = 0.1\, g_1$ and $v_1 = 0.001\, g_1^2$, so the step is $\text{lr} \cdot 0.1 g_1/(\sqrt{0.001}\,|g_1|) = 3.16\,\text{lr}\cdot\text{sign}(g_1)$: the first step is 3.16 times larger than the corrected one, $\text{lr}\cdot\text{sign}(g_1)$ (Workflow 2: 0.3162 against 0.1000 for lr 0.1). The error fades as $t$ grows, which is why warm-up hides it, but it is a systematic bias and not a harmless one in the first steps.

---

### Anti-Pattern 3: Passing Weight Decay to Adam Instead of Using AdamW

```python
# An L2 penalty inside Adam: the weight_decay argument of Adam is added to the gradient
import torch

optimizer = torch.optim.Adam(model.parameters(), lr=1e-4, weight_decay=1e-2)

# Decoupled weight decay (AdamW), as Loshchilov and Hutter propose
optimizer = torch.optim.AdamW(model.parameters(), lr=1e-4, weight_decay=1e-2)
```

---

## 6. Self-Check and Exercises (Hands-on)

### Conceptual and Calculation Drills

The computed answers to all three drills, and to the two pitfalls of Section 5, are in Workflow 2 of Section 4.

#### Drill 1: Derivation of the Adam Bias Correction Factor
Let $v_0 = \mathbf{0}$, and consider the recursive update:
$$v_t = \beta_2 v_{t-1} + (1 - \beta_2) g_t^2$$
Assuming the underlying second moment of the gradient $\mathbb{E}[g_i^2] = \sigma_g^2$ is stationary over early iterations:
1. Express $v_t$ as an explicit summation over all past squared gradients $g_i^2$ for $i \in \{1, \dots, t\}$.
2. Compute the mathematical expectation $\mathbb{E}[v_t]$.
3. Show algebraically why dividing by $(1 - \beta_2^t)$ makes $\hat{v}_t$ an strictly unbiased estimator of $\sigma_g^2$.

<details><summary>Detailed Solution</summary>

**Part 1: Unrolling the Recursion**
$$v_1 = (1 - \beta_2) g_1^2$$
$$v_2 = \beta_2 v_1 + (1 - \beta_2) g_2^2 = \beta_2(1 - \beta_2)g_1^2 + (1 - \beta_2)g_2^2$$
$$v_3 = \beta_2^2(1 - \beta_2)g_1^2 + \beta_2(1 - \beta_2)g_2^2 + (1 - \beta_2)g_3^2$$
By mathematical induction, for any step $t$:
$$v_t = (1 - \beta_2) \sum_{i=1}^t \beta_2^{t-i} g_i^2$$

**Part 2: Taking Expectations**
Using linearity of expectation:
$$\mathbb{E}[v_t] = (1 - \beta_2) \sum_{i=1}^t \beta_2^{t-i} \mathbb{E}[g_i^2]$$
Since $\mathbb{E}[g_i^2] = \sigma_g^2$ is assumed constant:
$$\mathbb{E}[v_t] = \sigma_g^2 (1 - \beta_2) \sum_{i=1}^t \beta_2^{t-i}$$
Let $k = t - i$. When $i=1$, $k=t-1$; when $i=t$, $k=0$. The sum is a standard geometric series:
$$\sum_{k=0}^{t-1} \beta_2^k = \frac{1 - \beta_2^t}{1 - \beta_2}$$
Substituting this back:
$$\mathbb{E}[v_t] = \sigma_g^2 (1 - \beta_2) \left( \frac{1 - \beta_2^t}{1 - \beta_2} \right) = \sigma_g^2 (1 - \beta_2^t)$$

**Part 3: Unbiased Estimator**
Because $\mathbb{E}[v_t] = \sigma_g^2 (1 - \beta_2^t)$, we define:
$$\hat{v}_t = \frac{v_t}{1 - \beta_2^t}$$
Taking the expectation:
$$\mathbb{E}[\hat{v}_t] = \frac{\mathbb{E}[v_t]}{1 - \beta_2^t} = \frac{\sigma_g^2 (1 - \beta_2^t)}{1 - \beta_2^t} = \sigma_g^2$$
Thus, $\hat{v}_t$ is mathematically guaranteed to be an unbiased estimator of the true second moment $\sigma_g^2$.

</details>

---

#### Drill 2: Divergence Threshold Calculation for Ill-Conditioned Surfaces
Suppose you are training a linear layer whose input covariance matrix produces a loss Hessian with eigenvalues:
$$\lambda_{\max} = 250.0, \qquad \lambda_{\min} = 0.5$$
1. What is the condition number $\kappa$?
2. What is the exact numerical threshold $\eta_{\text{crit}}$ above which standard Batch Gradient Descent will diverge?
3. If an engineer sets $\eta = 0.007$, will the algorithm converge? If so, what is the asymptotic contraction rate $\rho$ per step?

<details><summary>Detailed Solution</summary>

**Part 1: Condition Number**
$$\kappa = \frac{\lambda_{\max}}{\lambda_{\min}} = \frac{250.0}{0.5} = 500.0$$

**Part 2: Divergence Threshold**
For convergence, we require $|1 - \eta \lambda_i| < 1$ for all $\lambda_i$. The critical upper bound is dictated by the maximum eigenvalue:
$$\eta_{\text{crit}} = \frac{2}{\lambda_{\max}} = \frac{2}{250.0} = 0.008$$
If $\eta > 0.008$, gradient descent will oscillate with increasing amplitude along the principal eigenvector and diverge to $\infty$; at exactly $\eta = 0.008$ the steep coordinate flips sign for ever without shrinking (Workflow 2 shows 1.032e-33 at 0.0079, 1.000e+00 at 0.008 and 1.485e+32 at 0.0081 after 3,000 steps).

**Part 3: Convergence at $\eta = 0.007$**
Since $\eta = 0.007 < 0.008$, the algorithm will strictly converge.
The contraction factors along the two extreme eigenvectors are:
- Steep axis ($\lambda = 250$): $|1 - 0.007 \times 250| = |1 - 1.75| = |-0.75| = 0.75$
- Flat axis ($\lambda = 0.5$): $|1 - 0.007 \times 0.5| = |1 - 0.0035| = 0.9965$

The asymptotic convergence rate is governed by the slowest contracting direction:
$$\rho = \max(0.75, 0.9965) = 0.9965$$
Each iteration reduces the error along the slow axis by only $0.35\%$. To reduce error by a factor of $1000$ ($\approx e^{-6.9}$):
$$(0.9965)^t = 0.001 \implies t \approx \frac{\ln(0.001)}{\ln(0.9965)} \approx \frac{-6.9077}{-0.003506} \approx 1970 \text{ steps}$$

</details>

---

#### Drill 3: Algebraic Proof of Adam $L_2$ Regularization Distortion
Consider a single scalar parameter $\theta$. Suppose we add an $L_2$ penalty to the loss: $\mathcal{L}_{\text{total}}(\theta) = \mathcal{L}(\theta) + \frac{1}{2}\lambda \theta^2$.
1. Write down the combined gradient $g_t$ fed into standard Adam.
2. Assuming steady-state conditions where $\hat{m}_t \approx g_t$ and $\hat{v}_t \approx g_t^2$, show that the effective weight decay term in standard Adam is $\frac{\eta \lambda}{|g_t| + \epsilon}$.
3. Contrast this with AdamW, where weight decay is decoupled as $(1 - \eta \lambda)\theta$. Explain the impact on a sparse word embedding token versus a frequent token.

<details><summary>Detailed Solution</summary>

**Part 1: Combined Gradient**
$$g_t = \frac{\partial \mathcal{L}_{\text{total}}}{\partial \theta} = \nabla \mathcal{L}(\theta) + \lambda \theta$$

**Part 2: Effective Decay in Standard Adam**
The Adam update rule is:
$$\theta_{t+1} = \theta_t - \frac{\eta}{\sqrt{\hat{v}_t} + \epsilon} \hat{m}_t$$
In steady state, $\hat{m}_t \approx g_t = \nabla \mathcal{L}(\theta) + \lambda \theta$ and $\sqrt{\hat{v}_t} \approx \sqrt{g_t^2} = |g_t|$.
Substituting these into the update:
$$\theta_{t+1} \approx \theta_t - \frac{\eta}{|g_t| + \epsilon} (\nabla \mathcal{L}(\theta) + \lambda \theta) = \theta_t - \left( \frac{\eta \lambda}{|g_t| + \epsilon} \right) \theta - \frac{\eta}{|g_t| + \epsilon} \nabla \mathcal{L}(\theta)$$
Grouping terms with $\theta_t$:
$$\theta_{t+1} \approx \left( 1 - \frac{\eta \lambda}{|g_t| + \epsilon} \right) \theta_t - \frac{\eta}{|g_t| + \epsilon} \nabla \mathcal{L}(\theta)$$
The effective weight decay coefficient multiplying $\theta_t$ is:
$$\lambda_{\text{effective}} = \frac{\eta \lambda}{|g_t| + \epsilon}$$
It is inversely proportional to the gradient magnitude $|g_t|$!

**Part 3: Impact on Sparse vs. Frequent Tokens**
- **Frequent Token (e.g., common English words):** Receives gradients in almost every batch. $|g_t| \approx 1.0$. The effective decay rate is $\lambda_{\text{eff}} \approx \eta \lambda$.
- **Sparse Token (e.g., rare technical vocabulary):** For this exercise, take a gradient size of $|g_t| \approx 10^{-4}$ (an illustrative value, not a measurement). Its effective decay rate is:
  $$\lambda_{\text{eff}} \approx \frac{\eta \lambda}{10^{-4}} = 10{,}000 \cdot (\eta \lambda)$$
  With these illustrative sizes the formula gives a decay about $10{,}000\times$ stronger for the sparse token (9,999 in Workflow 2, with $\epsilon = 10^{-8}$). Read it as the direction of the distortion: the steady-state formula overstates the size, because Adam's step is bounded by about the learning rate, and Program 3 measured a faster but not an instant decay of the small-gradient weight.
- **AdamW Fix:** In AdamW, the decay is explicitly $(1 - \eta \lambda)\theta_t$, ensuring that every token decays at the exact same constant rate $\eta \lambda$, preserving semantic representation across the entire embedding matrix.

</details>

---

## 7. Check Your Understanding (Hands-on)

<details><summary><strong>Checkpoint 1: Your loss has stopped moving under Adam. Has it converged?</strong></summary>

Not necessarily. On Reddi, Kale and Kumar's problem Adam stops moving at $x = 1$, the worst point, with a regret of 5.333 per step (Program 2). Check the gradient norm, compare with a run of SGD with momentum or AMSGrad, and look at the validation metric, not only the training loss.

</details>

<details><summary><strong>Checkpoint 2: The features have wildly different units and plain gradient descent barely moves. What are your options?</strong></summary>

Standardise (the step 1/lambda_max grew from 2.4e-06 to 0.30 on the breast cancer data), or use an optimizer that rescales each coordinate. Adam with a learning rate of 0.01 reached a loss of 0.0808 on the raw features where gradient descent was at 0.3043 after 2,000 steps. Standardising is the better first move: it also helps everything that comes after the optimizer.

</details>

<details><summary><strong>Checkpoint 3: Adam is much faster than your tuned SGD at the start, and worse at the end. Is something wrong?</strong></summary>

It can be normal. Adam's step is about the learning rate in every coordinate, so it moves fast early and then hovers; in the lab, Adam at a learning rate of 0.1 needed 82 steps on an aligned bowl and 334 when the same bowl was turned. Decay the learning rate, lower it, or switch to SGD with momentum for the last phase.

</details>

### Checkpoint Quiz

1. Write the update of gradient descent with momentum and of Adam (with bias correction).
2. Why is Adam's first step $\text{lr} \cdot \text{sign}(g)$ in each coordinate?
3. What is the largest fixed step of gradient descent on a quadratic, and what does momentum with Polyak's tuning change about the number of steps?
4. In Program 2, why does Adam end at the worst point while SGD and AMSGrad do not?
5. What is the difference between an $L_2$ penalty and weight decay, and when does it matter?
6. Mini-batches of 32 with a constant step of 0.3 left a spread of 0.0032 in the loss over the last 500 steps, against 0.000879 for full batch. What is that, and what are two ways to reduce it?

<details><summary>Answers</summary>

1. Momentum: $v \leftarrow \beta v + g$, $w \leftarrow w - \eta v$. Adam: $m \leftarrow \beta_1 m + (1 - \beta_1) g$, $v \leftarrow \beta_2 v + (1 - \beta_2) g^2$, $w \leftarrow w - \text{lr} \cdot \hat m/(\sqrt{\hat v} + \epsilon)$ with $\hat m = m/(1 - \beta_1^t)$ and $\hat v = v/(1 - \beta_2^t)$.
2. At $t = 1$ the corrections make $\hat m = g$ and $\hat v = g^2$, so the step is $\text{lr} \cdot g/\lvert g \rvert$ (0.1000 in each coordinate in the Build It Up).
3. $2/\lambda_{\max}$. Tuned momentum turns the dependence on $\kappa$ into one on $\sqrt{\kappa}$: 81 steps against 362 for the best fixed step on the four-tumour loss (condition number 200).
4. Adam's second-moment average has a short memory ($\beta_2 = 1/(1 + C^2)$): the rare large gradient is scaled down by nearly its own size while the small ones are not, so the three steps sum in the wrong direction. AMSGrad keeps the maximum scale; SGD has no per-coordinate scaling.
5. Weight decay shrinks the weights by a fixed fraction of themselves; an $L_2$ penalty adds $\lambda w$ to the gradient. They agree for SGD, but in Adam the penalty is divided by the gradient scale. In Program 3 the weight with the small gradient was at 0.258 at step 1,000 and the weight with the large gradient at 0.453, where AdamW left both at 0.366.
6. The noise ball: with a constant step a mini-batch gradient keeps kicking the weights. Reduce it with a smaller or decaying step (0.3/sqrt(k) gave a spread of 0.0016, at the price of a higher loss, 0.0755) or with a larger batch.

</details>

---

## 8. Interview Practice (Advanced)

> [!interview]
> You train with Adam and `weight_decay=0.01`. A colleague says that is not weight decay. Who is right?

<details><summary>What a strong answer covers</summary>

- Both: the argument is called `weight_decay`, but in Adam it adds $\lambda w$ to the gradient, which Adam then rescales; Loshchilov and Hutter's AdamW applies the decay to the weights directly.
- In SGD the two are equivalent up to a rescaling of the learning rate; in Adam they are not (cite the abstract).
- The measured mechanism: parameters with small gradients are decayed faster inside Adam (Program 3), so use AdamW and tune the decay and the learning rate separately.

</details>

> [!interview]
> When would you prefer SGD with momentum to Adam, and when the reverse?

<details><summary>What a strong answer covers</summary>

- Adam: little tuning time, badly scaled or sparse features (it reached 0.0808 on raw features where gradient descent was at 0.3043), a loss with parameters of very different scales.
- SGD with momentum: when you can afford to tune, and for a final phase; Adam's non-convergence example shows it can stop at a bad point, and Loshchilov and Hutter report that with decoupled decay Adam can compete with SGD with momentum on image classification.
- Say what you would check: the validation metric, not the training loss, and a second optimizer as a control.

</details>

> [!interview]
> Derive the largest learning rate for gradient descent on a quadratic and the effect of momentum.

<details><summary>What a strong answer covers</summary>

- Each eigen-direction contracts by $\lvert 1 - \eta \lambda_i \rvert$, so $\eta < 2/\lambda_{\max}$; the best fixed step is $2/(\lambda_{\max} + \lambda_{\min})$ with contraction $(\kappa - 1)/(\kappa + 1)$.
- Heavy-ball momentum with tuned $\eta$ and $\beta$ contracts by about $(\sqrt\kappa - 1)/(\sqrt\kappa + 1)$ per step: 81 steps against 362 in the Build It Up.

</details>

---

## Further Reading and Sources

- [Reddi, Kale and Kumar, "On the Convergence of Adam and Beyond" (ICLR 2018)](https://arxiv.org/abs/1904.09237) — the counter-example of Program 2, and AMSGrad.
- [Loshchilov and Hutter, "Decoupled Weight Decay Regularization" (ICLR 2019)](https://arxiv.org/abs/1711.05101) — the L2 versus weight decay argument and AdamW.
- [Kingma and Ba, "Adam: A Method for Stochastic Optimization"](https://arxiv.org/abs/1412.6980) — the algorithm, its bias correction and default constants.
- [Ruder, "An overview of gradient descent optimization algorithms"](https://www.ruder.io/optimizing-gradient-descent/) — a readable tour from SGD to AdamW, with the update rules side by side.
- [Stanford CS231n: Neural Networks Part 3, "Parameter updates"](https://cs231n.github.io/neural-networks-3/) — momentum, Nesterov, Adagrad, RMSProp and Adam as they are taught for neural networks.
- [PyTorch: `torch.optim.AdamW`](https://pytorch.org/docs/stable/generated/torch.optim.AdamW.html) — the framework's version, to compare with Program 3 and Section 2.6.
- [scikit-learn: breast cancer dataset](https://scikit-learn.org/stable/datasets/toy_dataset.html#breast-cancer-dataset) and the [UCI page for Breast Cancer Wisconsin (Diagnostic)](https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic) — the data of the Build It Up and Workflow 1.

## Cheat Sheet

> [!cheatsheet] Gradient descent, momentum and Adam
> ### The moves
> - Gradient descent: $w \leftarrow w - \eta g$. Momentum: $v \leftarrow \beta v + g$, $w \leftarrow w - \eta v$.
> - Adam: $m \leftarrow 0.9m + 0.1g$, $v \leftarrow 0.999v + 0.001g^2$, step $\text{lr}\,\hat m/(\sqrt{\hat v} + \epsilon)$, with $\hat m = m/(1 - 0.9^t)$, $\hat v = v/(1 - 0.999^t)$.
> - AdamW: the same, then `w -= lr * decay * w`, outside the adaptive scaling.
> - `torch.optim.AdamW(params, lr=..., weight_decay=...)`; keep `eps` outside the square root.
> - Mini-batch: a smaller or decaying step reduces the noise ball.
>
> ### Decide
> - Largest safe fixed step: $2/\lambda_{\max}$. Standardise the features first.
> - Ill-conditioned and tuned by hand: momentum (steps scale with $\sqrt\kappa$). Little time to tune, or raw units: Adam.
> - Weight decay with Adam: AdamW, with decay and learning rate tuned separately.
> - Adam looks converged: compare with a second optimizer on the validation metric.
>
> ### Numbers worth remembering
> - Four tumours, condition number 200: gradient descent 362 steps, tuned momentum 81, Adam (lr 0.1) 373.
> - Raw breast cancer features, 2,000 steps: gradient descent 0.3043, Adam (lr 0.01) 0.0808.
> - Reddi counter-example, $C = 10$: Adam ends at +1.000, SGD at -0.999, AMSGrad at -1.000.
> - Lab, condition number 100: Adam 82 steps aligned, 334 turned 30 degrees; gradient descent 346 and momentum 58 either way.
> - Without bias correction Adam's first step is 3.16 times too large ($0.1/\sqrt{0.001}$).
>
> ### Traps
> - A loss that stopped moving under Adam is not proof of convergence.
> - `weight_decay` inside Adam is an $L_2$ penalty: the small-gradient weight decayed to 0.258 against 0.453.
> - Adam's per-coordinate scaling depends on the axes: a turned bowl took 334 steps against 82.
> - Constant mini-batch step: the loss keeps a noise ball (spread 0.0032 against 0.000879 for full batch).
> - $\epsilon$ inside or outside the root are different algorithms; copy the reference one when you reproduce a result.
>
> ### Before you ship
> - [ ] Standardise the inputs, then pick the step from $2/\lambda_{\max}$ or a short sweep.
> - [ ] Use AdamW, not Adam with `weight_decay`, unless you want an $L_2$ penalty.
> - [ ] Keep bias correction on and decay the learning rate for the last phase.
> - [ ] Compare the validation metric with a second optimizer or seed.

## Next

Continue to **[Module 06: Probability Distributions and Bayes' Theorem](../06-probability-distributions-and-bayes-theorem/README.md)**, where the loss functions optimised here come from the probability model of the data.
