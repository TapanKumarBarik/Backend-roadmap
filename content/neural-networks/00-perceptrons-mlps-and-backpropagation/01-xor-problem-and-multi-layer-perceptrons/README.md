# Module 01: Linear Separability, the XOR Problem, and Hidden Layers

> **Prerequisites:** [Module 00: From Biological Neurons to the Artificial Perceptron](../00-biological-neurons-to-artificial-perceptrons/README.md).  
> **Estimated Time:** 70 to 90 minutes with the lab and the programs  
> **Target Audience:** Engineers who want to know exactly what one unit cannot compute, why a hidden layer fixes it, and what that costs

> [!TIP]
> **The Golden Rule of Hidden Layers:** One unit draws one straight line, so it computes only the functions a line can cut: 14 of the 16 two-input Boolean functions, and a share that collapses as inputs are added. XOR is not among them. Hidden units **with a non-linear activation** move the inputs to new coordinates where one line is enough. Without the activation, any number of layers is one matrix, and nothing has been gained.

---

## Why This Matters

The usual story goes: in 1969 Marvin Minsky and Seymour Papert published *Perceptrons*, proved that a neuron cannot compute XOR, and neural-network research stopped. The encyclopedia article on the book, which draws on Olazaran's history of the controversy, says of that story:

> "There are many mistakes in this story."

According to the article, it was widely known that *networks* of such units can compute any Boolean function (McCulloch and Pitts had shown it in 1943), and what the book proves is narrower: results about perceptrons restricted in their "order", with parity and connectedness as the main examples, including a theorem (3.1.1) that some predicates need a first-layer unit connected to every input. The article also reports that the prologue and epilogue added in 1988 call the extension to multilayer networks "sterile". How much the book changed research funding is a question for historians (see Olazaran 1996), and nothing below depends on it. The quotations here are second-hand: the 1969 text itself is not freely available.

What a lesson can settle is the mathematics, and it is small enough to do completely. In this module you will:

- Prove that no single unit computes XOR, and **count** how many Boolean functions one unit can compute (14 of 16 for two inputs, 104 of 256 for three, 1,882 of 65,536 for four).
- Build a network of two hidden units that computes XOR by hand, find it again by blind search, and see the same search fail when the hidden units have no activation.
- Watch a hidden layer move four points to where a line separates them, in the lab and in a trained network.
- See what hidden units do on real data (two interleaved moons, and two Iris species), and what happens when the hidden layer is random and never trained.

---

## 1. Build It Up: From Four Inequalities to a Network

### 1.1 By Hand: Why No Line Cuts XOR

XOR is 1 when exactly one of two bits is 1. One unit answers 1 when $z = w_1 x_1 + w_2 x_2 + b > 0$ and 0 otherwise. For it to compute XOR, all four rows must hold:

| $x_1$ | $x_2$ | XOR | what the unit needs |
| :---: | :---: | :---: | :---: |
| 0 | 0 | 0 | $b \le 0$ |
| 0 | 1 | 1 | $w_2 + b > 0$ |
| 1 | 0 | 1 | $w_1 + b > 0$ |
| 1 | 1 | 0 | $w_1 + w_2 + b \le 0$ |

Add the middle two rows: $w_1 + w_2 + 2b > 0$. The last row says $w_1 + w_2 \le -b$, so $w_1 + w_2 + 2b \le b$, and the first row says $b \le 0$. Together $0 < w_1 + w_2 + 2b \le b \le 0$, which is impossible. No weights exist. $\blacksquare$

The same fact has a picture. The two class-1 corners $(0,1)$ and $(1,0)$ are joined by a segment, the two class-0 corners $(0,0)$ and $(1,1)$ by another, and both segments pass through $(0.5, 0.5)$. A line that puts both ends of one segment on one side puts that segment's midpoint there too, and the midpoint is also on the other segment.

![Four plots of the corners of the unit square. A line separates AND, and a line separates OR. For XOR the segment between the two class-1 corners crosses the segment between the two class-0 corners at (0.5, 0.5), and the line x1 plus x2 equals 0.5 gets three of the four XOR corners right and misses the corner (1, 1).](images/xor-no-line.svg)

*AND and OR each have a line. For XOR the two diagonals cross, and the best any line can do is 3 of the 4 corners.*

**Pause here.** There are 16 ways to fill the output column of a two-input truth table. How many of the 16 can one unit compute?

<details><summary>Check your answer</summary>

14: every table except XOR and XNOR. Section 1.2 finds this by search and section 2.2 confirms it with an exact test.

</details>

### 1.2 The Slow Way: Try Every Setting, for All 16 Functions

Let each of $w_1$, $w_2$, $b$ take the values $-5, -4.5, \dots, 5$ (21 values each), and for every one of the 16 truth tables record the best number of rows any setting gets right. The program uses only the standard library, so it runs in the page.

```python
"""All 16 Boolean functions of two inputs against one unit: which can a single weighted sum and threshold compute? Standard library only."""
from itertools import product

INPUTS = [(0, 0), (0, 1), (1, 0), (1, 1)]
NAMES = {"0001": "AND", "0111": "OR", "1110": "NAND", "1000": "NOR", "0110": "XOR", "1001": "XNOR"}

# The dials are w1, w2 and b in steps of 0.5 from -5 to 5, written as whole numbers of half-units.
HALVES = range(-10, 11)
SETTINGS = list(product(HALVES, HALVES, HALVES))


def outputs(w1, w2, b):
    """What the unit answers on the four inputs: 1 if the weighted sum is above 0, else 0."""
    return tuple(1 if w1 * x1 + w2 * x2 + b > 0 else 0 for x1, x2 in INPUTS)


# One pass over every setting records which truth tables the unit can produce.
best = {}
for s in SETTINGS:
    out = outputs(*s)
    for table in product((0, 1), repeat=4):
        right = sum(1 for a, c in zip(out, table) if a == c)
        if right > best.get(table, (-1,))[0]:
            best[table] = (right, s)

computable = [t for t in best if best[t][0] == 4]
print(f"settings tried: {len(SETTINGS)} (21 values for each of 3 dials)")
print(f"truth tables a single unit computes: {len(computable)} of 16")
for table in sorted(best):
    if best[table][0] < 4:
        key = "".join(map(str, table))
        print(f"  {key} ({NAMES.get(key, 'unnamed')}): best of {len(SETTINGS)} settings gets {best[table][0]} of 4 right")
print("outputs listed in the order of inputs (0,0) (0,1) (1,0) (1,1)")
for key in ("0001", "0111", "1110", "1000"):
    t = tuple(int(c) for c in key)
    w1, w2, b = best[t][1]
    print(f"  {NAMES[key]:<4} {key}: w1={w1 / 2}, w2={w2 / 2}, b={b / 2}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
settings tried: 9261 (21 values for each of 3 dials)
truth tables a single unit computes: 14 of 16
  0110 (XOR): best of 9261 settings gets 3 of 4 right
  1001 (XNOR): best of 9261 settings gets 3 of 4 right
outputs listed in the order of inputs (0,0) (0,1) (1,0) (1,1)
  AND  0001: w1=0.5, w2=0.5, b=-0.5
  OR   0111: w1=0.5, w2=0.5, b=0.0
  NAND 1110: w1=-4.5, w2=-4.5, b=5.0
  NOR  1000: w1=-5.0, w2=-5.0, b=0.5
```

Fourteen of the sixteen tables are reached. XOR and XNOR are not: the best of the 9,261 settings gets 3 of 4 rows. A search over a grid is evidence, not proof (a finer grid might do better), which is why section 1.1 proved it.

### 1.3 One Change: Give the Unit Two Helpers

XOR is "OR but not AND", and both OR and NAND (not AND) are things one unit can do. So add a **hidden layer** of two units, $h_1 = \mathrm{NAND}(x_1, x_2)$ and $h_2 = \mathrm{OR}(x_1, x_2)$, and let an output unit compute $\mathrm{AND}(h_1, h_2)$. With a step activation ($1$ if the sum is above 0, else 0) the weights are

$$h_1 = \Theta(-x_1 - x_2 + 1.5), \qquad h_2 = \Theta(x_1 + x_2 - 0.5), \qquad y = \Theta(h_1 + h_2 - 1.5)$$

and the hidden units report these coordinates for the four inputs:

| $(x_1, x_2)$ | $h_1$ (NAND) | $h_2$ (OR) | $(h_1, h_2)$ | $y$ (XOR) |
| :---: | :---: | :---: | :---: | :---: |
| $(0,0)$ | 1 | 0 | $(1,0)$ | 0 |
| $(0,1)$ | 1 | 1 | $(1,1)$ | 1 |
| $(1,0)$ | 1 | 1 | $(1,1)$ | 1 |
| $(1,1)$ | 0 | 1 | $(0,1)$ | 0 |

The two class-1 inputs land on the **same point** $(1,1)$, and the line $h_1 + h_2 = 1.5$ separates it from the other two. The hidden layer did not make XOR linear; it moved the points to where a line is enough.

![Four plots of the four XOR inputs. The input square, where no line separates the classes. Two hidden units with no activation, which only shear the grid, so the best line still gets 3 of 4. Two ReLU hidden units, which fold the square along its diagonal so that a line separates the corners. Two step units set by hand, which put the inputs 01 and 10 on the same point so that a line separates them.](images/hidden-fold.svg)

*Top left: the input square, with the grid of the plane drawn. Top right: two units with no activation shear the grid and nothing more. Bottom left: two ReLU units fold it along its diagonal. Bottom right: the step units of the table above.*

### 1.4 The Slow Way, Again: Search the Networks

Could a search find such a network without being told? Take a network of two hidden step units and one output step unit (9 numbers), let each weight be $-1$, $0$ or $1$ and each bias one of $-1.5, -0.5, 0.5, 1.5$, and keep every network that computes XOR. Then run the **same** networks with the hidden step removed, so each hidden unit just passes on its weighted sum.

```python
"""The slow way for a network: try every small setting of a 2-2-1 network of step units and keep the ones that compute XOR.
Standard library only."""
from itertools import product

INPUTS = [(0, 0), (0, 1), (1, 0), (1, 1)]
XOR = (0, 1, 1, 0)

WEIGHTS = (-1, 0, 1)
BIASES = (-1.5, -0.5, 0.5, 1.5)


def fire(z):
    return 1 if z > 0 else 0


def network(p, x1, x2):
    """p = (w11, w12, b1, w21, w22, b2, v1, v2, c): two hidden units and one output unit, all with a step."""
    w11, w12, b1, w21, w22, b2, v1, v2, c = p
    h1 = fire(w11 * x1 + w12 * x2 + b1)
    h2 = fire(w21 * x1 + w22 * x2 + b2)
    return fire(v1 * h1 + v2 * h2 + c)


unit = list(product(WEIGHTS, WEIGHTS, BIASES))  # one unit's (w, w, b)
networks = [h1 + h2 + out for h1 in unit for h2 in unit for out in unit]
solutions = [p for p in networks if tuple(network(p, *x) for x in INPUTS) == XOR]

print(f"networks tried: {len(networks):,} (weights from {list(WEIGHTS)}, biases from {list(BIASES)})")
print(f"networks that compute XOR: {len(solutions):,}")
print("the first three found, as (w11, w12, b1, w21, w22, b2, v1, v2, c):")
for p in solutions[:3]:
    print(" ", p)

# The same search when the hidden units are not allowed to bend anything: no step, just a weighted sum.
def linear_network(p, x1, x2):
    w11, w12, b1, w21, w22, b2, v1, v2, c = p
    return fire(v1 * (w11 * x1 + w12 * x2 + b1) + v2 * (w21 * x1 + w22 * x2 + b2) + c)

linear_solutions = [p for p in networks if tuple(linear_network(p, *x) for x in INPUTS) == XOR]
print(f"the same {len(networks):,} networks with the hidden step removed: {len(linear_solutions)} compute XOR")

# The hand-built one: h1 = NAND, h2 = OR, y = AND of the two.
hand = (-1, -1, 1.5, 1, 1, -0.5, 1, 1, -1.5)
print("by hand: x -> (h1, h2) -> y")
for x in INPUTS:
    h = (fire(hand[0] * x[0] + hand[1] * x[1] + hand[2]), fire(hand[3] * x[0] + hand[4] * x[1] + hand[5]))
    print(f"  {x} -> {h} -> {network(hand, *x)}")
print("the by-hand network is among the solutions:", hand in solutions)
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
networks tried: 46,656 (weights from [-1, 0, 1], biases from [-1.5, -0.5, 0.5, 1.5])
networks that compute XOR: 16
the first three found, as (w11, w12, b1, w21, w22, b2, v1, v2, c):
  (-1, -1, 0.5, -1, -1, 1.5, -1, 1, -0.5)
  (-1, -1, 0.5, 1, 1, -1.5, -1, -1, 0.5)
  (-1, -1, 1.5, -1, -1, 0.5, 1, -1, -0.5)
the same 46,656 networks with the hidden step removed: 0 compute XOR
by hand: x -> (h1, h2) -> y
  (0, 0) -> (1, 0) -> 0
  (0, 1) -> (1, 1) -> 1
  (1, 0) -> (1, 1) -> 1
  (1, 1) -> (0, 1) -> 0
the by-hand network is among the solutions: True
```

What to notice:

- **The by-hand network is one of 16** among 46,656. Search works at this size and is hopeless at a real one: with 21 values for each of 9 numbers it would be 794,280,046,581 networks (Exercise 4), and real networks have millions of numbers.
- **Without the step, none of the 46,656 networks computes XOR.** The hidden units' weighted sums feed a weighted sum, which is again one weighted sum. The activation is what lets the layer do something a line cannot (section 2.3 proves it).

Play with both facts before reading on.

<!-- play: hidden-fold -->

---

## 2. The Mathematics

### 2.1 Linear Separability

Two finite sets of points $S_+, S_- \subset \mathbb{R}^n$ are **linearly separable** if some $w, b$ give $w^\top x + b > 0$ on $S_+$ and $< 0$ on $S_-$. By the separating hyperplane theorem, for finite sets that happens exactly when their **convex hulls** (all weighted averages of a set's points, with non-negative weights summing to 1) do not touch. For XOR the hulls are the two diagonals of the square, and they share the point $(0.5, 0.5)$, so the theorem gives the same verdict as section 1.1.

### 2.2 How Many Functions Can One Unit Compute?

Section 1.2 found 14 of 16 on a grid. For more inputs a grid is hopeless, but there is an exact test for any one truth table: ask a linear programme whether weights exist with $y_i (w^\top x_i + b) \ge 1$ for every row (scaling $w$ and $b$ turns any positive margin into 1). The program below runs that test on every truth table of 2, 3 and 4 inputs, and then checks what stacked linear layers do.

```python
"""How many Boolean functions can one unit compute, and what stacking linear layers does. NumPy and SciPy (no Run button)."""
from itertools import product

import numpy as np
from scipy.optimize import linprog


def separable(points, labels):
    """True when some w, b give  y * (w.x + b) >= 1  for every point (a linear programme with no objective).
    Scaling w and b makes margin 1 the same as any positive margin, so this is exactly 'a line separates the classes'."""
    y = np.where(labels, 1.0, -1.0)
    A = -y[:, None] * np.hstack([points, np.ones((len(points), 1))])
    result = linprog(np.zeros(points.shape[1] + 1), A_ub=A, b_ub=-np.ones(len(points)), bounds=[(None, None)] * (points.shape[1] + 1), method="highs")
    return result.status == 0


print("inputs  truth tables  one unit computes  share")
for n in (2, 3, 4):
    cube = np.array(list(product((0.0, 1.0), repeat=n)))
    count = 0
    for table in product((False, True), repeat=2 ** n):
        labels = np.array(table)
        if labels.all() or not labels.any() or separable(cube, labels):  # a constant function needs only a bias
            count += 1
    total = 2 ** (2 ** n)
    print(f"{n:>6}  {total:>12,}  {count:>17,}  {100 * count / total:5.2f}%")

# Stacked linear layers collapse into one matrix.
rng = np.random.default_rng(0)
W1, W2, W3 = rng.normal(size=(2, 8)), rng.normal(size=(8, 8)), rng.normal(size=(8, 1))
b1, b2, b3 = rng.normal(size=8), rng.normal(size=8), rng.normal(size=1)
X = np.array([[0.0, 0.0], [0.0, 1.0], [1.0, 0.0], [1.0, 1.0]])
deep = ((X @ W1 + b1) @ W2 + b2) @ W3 + b3
W = W1 @ W2 @ W3
b = (b1 @ W2 + b2) @ W3 + b3
one = X @ W + b
print("\nthree linear layers (2 -> 8 -> 8 -> 1) on the four XOR inputs:")
print("  deep output:  ", np.round(deep.ravel(), 6))
print("  one layer W,b:", np.round(one.ravel(), 6), "with W =", np.round(W.ravel(), 4), "b =", np.round(b, 4))
print("  largest difference:", float(np.abs(deep - one).max()))
```

**Observed output (Python 3.13.14, NumPy 2.5.5, SciPy 1.18; no Run button: NumPy and SciPy do not run in the page yet):**

```text
inputs  truth tables  one unit computes  share
     2            16                 14  87.50%
     3           256                104  40.62%
     4        65,536              1,882   2.87%

three linear layers (2 -> 8 -> 8 -> 1) on the four XOR inputs:
  deep output:   [7.487619 2.201386 9.772687 4.486454]
  one layer W,b: [7.487619 2.201386 9.772687 4.486454] with W = [ 2.2851 -5.2862] b = [7.4876]
  largest difference: 1.7763568394002505e-15
```

![A horizontal bar chart. With 2 inputs, 14 of 16 truth tables (87.5 percent) can be computed by one unit; with 3 inputs, 104 of 256 (40.6 percent); with 4 inputs, 1,882 of 65,536 (2.9 percent).](images/separable-counts.svg)

*The share of Boolean functions one unit can compute falls from 87.5% to 40.6% to 2.9% as inputs go from 2 to 3 to 4.* The counts 2, 4, 14, 104, 1,882 are the sequence A000609 of the On-Line Encyclopedia of Integer Sequences ("number of threshold functions of n or fewer variables"), which continues 94,572 for five inputs (out of 4,294,967,296 tables; that term was not recomputed here). XOR is not a corner case of a nearly-complete family: a unit reaches a vanishing fraction of the functions, and more layers are how the rest become reachable.

### 2.3 Why the Activation Is Not Optional

The second half of the program stacks three linear layers ($2 \to 8 \to 8 \to 1$) with random weights and compares them with one layer. A linear layer is $x \mapsto xW + b$, so two in a row give

$$\bigl(xW_1 + b_1\bigr)W_2 + b_2 = x\,(W_1 W_2) + (b_1 W_2 + b_2)$$

which is one layer with weights $W_1 W_2$ and bias $b_1 W_2 + b_2$. By induction any number of linear layers is one linear layer, and the program shows it: the two outputs agree to 1.8e-15 on all four inputs. A line cannot cut XOR, so neither can a network of any depth with nothing between its layers; section 1.4 saw the same thing as 0 solutions among 46,656. The non-linear activation is what makes depth worth having.

### 2.4 Parity: One Construction

XOR of two bits is the parity of two bits. For $n$ bits the same idea gives a network with $n$ hidden units: hidden unit $k$ ($k = 1, \dots, n$) fires when **at least $k$ inputs are on** (all weights 1, bias $-(k - 0.5)$). With $s$ inputs on, units $1, \dots, s$ fire. The output unit adds the hidden answers with signs $+1, -1, +1, \dots$ and a bias of $-0.5$, and the alternating sum of the first $s$ ones is 1 when $s$ is odd and 0 when $s$ is even. The program checks every input pattern for $n = 2$ to $10$.

```python
"""N-bit parity from N hidden step units: unit k fires when at least k of the inputs are on. Standard library only."""
from itertools import product


def hidden(bits):
    """Hidden unit k (k = 1..N) answers 1 when the number of on-inputs is above k - 0.5."""
    n = len(bits)
    return [1 if sum(bits) - (k - 0.5) > 0 else 0 for k in range(1, n + 1)]


def output(h):
    """Weights +1, -1, +1, ... on the hidden units, bias -0.5: the running alternating sum is 1 when the count is odd and 0 when it is even."""
    z = sum((1 if k % 2 == 1 else -1) * v for k, v in enumerate(h, start=1)) - 0.5
    return 1 if z > 0 else 0


print("inputs  hidden units  input patterns  right")
for n in range(2, 11):
    right = sum(1 for bits in product((0, 1), repeat=n) if output(hidden(bits)) == sum(bits) % 2)
    print(f"{n:>6}  {n:>12}  {2 ** n:>14}  {right:>5}")
bits = (1, 0, 1, 1, 0)
print(f"example, inputs {bits}: hidden units give {hidden(bits)}, the output unit says {output(hidden(bits))}, the parity is {sum(bits) % 2}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
inputs  hidden units  input patterns  right
     2             2               4      4
     3             3               8      8
     4             4              16     16
     5             5              32     32
     6             6              64     64
     7             7             128    128
     8             8             256    256
     9             9             512    512
    10            10            1024   1024
example, inputs (1, 0, 1, 1, 0): hidden units give [1, 1, 1, 0, 0], the output unit says 1, the parity is 1
```

This shows that $n$ hidden units are **enough** for $n$-bit parity. It does not show that fewer cannot do it, and this lesson makes no claim about a minimum. What the parity example does show is how a single hidden layer can turn a function no line can cut into a sum of simple pieces.

### 2.5 What the Hidden Layer Buys, and What It Costs

A famous result, due to Cybenko (1989), says that a network with one hidden layer of sigmoid units can approximate any continuous function on a bounded region to any accuracy, given enough hidden units. It is an existence statement: it does not say how many units, or how to find the weights.

Finding them is the cost. With a step activation the output does not change when a weight changes by a small amount, so the slope is zero almost everywhere (module 00, section 3.3), and the rule of module 00 sees only the output unit's mistakes, not the hidden units'. The way forward is to replace the step with a smooth activation (module 02) and to carry the error back through the layers with the chain rule (modules 05 and 06). Rumelhart, Hinton and Williams (1986) is the paper that made that route widely known. Section 4 uses it through PyTorch.

---

## 3. Hidden Units Without Training, and on Real Data

### 3.1 Random Hidden Units

Rosenblatt's Mark I had random fixed wiring between its photocells and its association units, and only the last layer was trained (module 00). The same idea is easy to test on XOR: draw the hidden units' weights at random and never change them, then ask whether a line in the resulting hidden coordinates separates the classes (if one exists the perceptron rule of module 00 finds it, by the convergence theorem). The encyclopedia article on *Perceptrons* describes a related design, the Gamba perceptron, with randomly generated masks in the first layer and standard perceptron units after it.

The second program of this section does that for 1 to 20 random step units, 1,000 random draws each, and then takes two real comparisons: two interleaved half-circles (`make_moons`, a seeded synthetic data set) and two Iris species. In each comparison it trains a single unit (logistic regression) and a one-hidden-layer network.

```python
"""Fixed random hidden units plus one learned output unit (the Gamba/Mark I design), then two real comparisons: moons and Iris. NumPy, SciPy, scikit-learn (no Run button)."""
import warnings
from itertools import product

import numpy as np
from scipy.optimize import linprog
from sklearn.datasets import load_iris, make_moons
from sklearn.exceptions import ConvergenceWarning
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

warnings.simplefilter("ignore", ConvergenceWarning)

XOR_X = np.array([[0.0, 0.0], [0.0, 1.0], [1.0, 0.0], [1.0, 1.0]])
XOR_Y = np.array([-1.0, 1.0, 1.0, -1.0])


def line_exists(codes, y):
    """True when some w, b give y * (w.code + b) >= 1 on every row: a separating line exists in the hidden coordinates."""
    A = -y[:, None] * np.hstack([codes, np.ones((len(codes), 1))])
    r = linprog(np.zeros(codes.shape[1] + 1), A_ub=A, b_ub=-np.ones(len(codes)), bounds=[(None, None)] * (codes.shape[1] + 1), method="highs")
    return r.status == 0


print("A. random hidden step units, then a line in the hidden coordinates (XOR, 1000 random draws each)")
print("hidden units  draws where a line separates XOR")
rng = np.random.default_rng(0)
for h in (1, 2, 3, 4, 5, 8, 10, 20):
    wins = 0
    for _ in range(1000):
        W, b = rng.normal(size=(2, h)), rng.normal(size=h)
        codes = (XOR_X @ W + b > 0).astype(float)
        wins += line_exists(codes, XOR_Y)
    print(f"{h:>12}  {wins:>4} of 1000")

print("\nB. moons: 400 points, noise 0.1, random_state 0; half for training; accuracy on the other half (mean of 10 initialisations)")
X, y = make_moons(n_samples=400, noise=0.1, random_state=0)
Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.5, random_state=0, stratify=y)
lin = LogisticRegression().fit(Xtr, ytr)
print(f"logistic regression (one unit):            train {lin.score(Xtr, ytr):.3f}  test {lin.score(Xte, yte):.3f}")
for activation, hidden in (("identity", 8), ("tanh", 1), ("tanh", 2), ("tanh", 4), ("tanh", 8)):
    tr, te = [], []
    for seed in range(10):
        m = MLPClassifier(hidden_layer_sizes=(hidden,), activation=activation, solver="lbfgs", max_iter=3000, random_state=seed).fit(Xtr, ytr)
        tr.append(m.score(Xtr, ytr))
        te.append(m.score(Xte, yte))
    print(f"MLP, {hidden} hidden {activation:<8} units:      train {np.mean(tr):.3f}  test {np.mean(te):.3f}   (test range {min(te):.3f} to {max(te):.3f})")

print("\nC. Iris, versicolor against virginica, 5-fold cross-validation, features standardised")
iris = load_iris()
mask = iris.target > 0
Xi, yi = iris.data[mask], iris.target[mask]
cv = StratifiedKFold(5, shuffle=True, random_state=0)
for name, model in (
    ("logistic regression", make_pipeline(StandardScaler(), LogisticRegression())),
    ("MLP, 8 tanh hidden units", make_pipeline(StandardScaler(), MLPClassifier(hidden_layer_sizes=(8,), activation="tanh", solver="lbfgs", max_iter=3000, random_state=0))),
):
    scores = cross_val_score(model, Xi, yi, cv=cv)
    print(f"{name:<26} mean accuracy {scores.mean():.3f}  (folds: {', '.join(f'{s:.2f}' for s in scores)})")
```

**Observed output (Python 3.13.14, NumPy 2.5.5, SciPy 1.18, scikit-learn 1.10; no Run button):**

```text
A. random hidden step units, then a line in the hidden coordinates (XOR, 1000 random draws each)
hidden units  draws where a line separates XOR
           1     0 of 1000
           2    20 of 1000
           3    54 of 1000
           4   154 of 1000
           5   250 of 1000
           8   537 of 1000
          10   677 of 1000
          20   964 of 1000

B. moons: 400 points, noise 0.1, random_state 0; half for training; accuracy on the other half (mean of 10 initialisations)
logistic regression (one unit):            train 0.845  test 0.905
MLP, 8 hidden identity units:      train 0.850  test 0.920   (test range 0.920 to 0.920)
MLP, 1 hidden tanh     units:      train 0.848  test 0.916   (test range 0.910 to 0.920)
MLP, 2 hidden tanh     units:      train 0.888  test 0.928   (test range 0.875 to 0.990)
MLP, 4 hidden tanh     units:      train 0.988  test 0.980   (test range 0.890 to 1.000)
MLP, 8 hidden tanh     units:      train 1.000  test 0.992   (test range 0.985 to 1.000)

C. Iris, versicolor against virginica, 5-fold cross-validation, features standardised
logistic regression        mean accuracy 0.950  (folds: 0.90, 0.95, 1.00, 1.00, 0.90)
MLP, 8 tanh hidden units   mean accuracy 0.950  (folds: 0.90, 0.95, 1.00, 1.00, 0.90)
```

![A line chart. For 1, 2, 3, 4, 5, 8, 10 and 20 random step units, the percentage of 1000 random draws where a line separates XOR in the hidden coordinates is 0, 2, 5.4, 15.4, 25, 53.7, 67.7 and 96.4.](images/random-features.svg)

*Random hidden units do work, but it takes about 20 of them to succeed in nearly every draw; two units chosen by hand always work.*

![Two scatter plots of the same training points of the two moons data set. On the left, logistic regression draws one straight boundary that cuts across both moons. On the right, a network with 8 tanh hidden units draws a curved boundary that follows the gap between the moons.](images/moons-boundaries.svg)

*Left: one unit. Right: 8 hidden tanh units. The numbers in the titles are for the single initialisation drawn here (seed 0).*

What to notice:

- **One random unit never works, and two work rarely.** With 1 hidden unit the output unit sees a single number, so the pair is again one unit and cannot compute XOR: 0 of 1000; with 2 units, 20 of 1000. With 20, 964 of 1000. A random layer is cheap to build and wasteful in units. (This tests XOR, not the claims in the book: the article reports Minsky and Papert's conjecture that such machines would need "an enormous number" of units, which is a statement about different, much larger problems.)
- **On the moons a hidden layer helps only if it has the units and the activation for it.** Logistic regression gets 0.905 on the held-out half. Eight hidden units with **no** activation (`identity`) get 0.920: still a straight boundary, and 0.905 against 0.920 is the difference between two linear models trained differently on the same data. One tanh unit gets 0.916: a single hidden unit followed by an output unit is still one line. Two tanh units are unreliable (0.875 to 0.990 over 10 initialisations), four reach 0.980 on average and eight 0.992.
- **On Iris versicolor against virginica the hidden layer buys nothing.** Both models score 0.950 in cross-validation, fold for fold the same. Extra capacity is for problems that need it, and the data decide.

---

## 4. Let the Weights Be Found: PyTorch 2.16

Sections 1 to 3 chose the hidden weights by hand or at random. Here they are learned: a $2 \to H \to 1$ network with a smooth hidden activation, trained by gradient descent (full batch, Adam with rate 0.05, 500 steps, binary cross-entropy) from 50 different random starts for each size and activation. The gradients come from `loss.backward()`; module 06 derives what that call does.

```python
"""Let the weights be found: a 2 - H - 1 network on XOR, trained from 50 different random starts. PyTorch 2.16 (no Run button)."""
import torch
from torch import nn

torch.set_num_threads(1)

X = torch.tensor([[0.0, 0.0], [0.0, 1.0], [1.0, 0.0], [1.0, 1.0]])
Y = torch.tensor([[0.0], [1.0], [1.0], [0.0]])


def train(hidden, activation, seed, steps=500, constant=None):
    """Full-batch Adam (learning rate 0.05) on the binary cross-entropy of a 2 - hidden - 1 network. Returns (all four right, final loss, the model)."""
    torch.manual_seed(seed)
    model = nn.Sequential(nn.Linear(2, hidden), activation(), nn.Linear(hidden, 1))
    if constant is not None:  # every weight and bias the same number
        for prm in model.parameters():
            nn.init.constant_(prm, constant)
    opt = torch.optim.Adam(model.parameters(), lr=0.05)
    loss_fn = nn.BCEWithLogitsLoss()
    for _ in range(steps):
        opt.zero_grad()
        loss = loss_fn(model(X), Y)
        loss.backward()
        opt.step()
    with torch.no_grad():
        right = bool(((model(X) > 0).float() == Y).all())
    return right, float(loss.detach()), model


print("hidden units, activation   starts that learn XOR (of 50)   median final loss of the others")
for hidden, name, act in ((1, "tanh", nn.Tanh), (2, "tanh", nn.Tanh), (3, "tanh", nn.Tanh), (4, "tanh", nn.Tanh), (2, "ReLU", nn.ReLU), (4, "ReLU", nn.ReLU), (4, "none (identity)", nn.Identity)):
    runs = [train(hidden, act, seed)[:2] for seed in range(50)]
    ok = sum(r for r, _ in runs)
    failed = sorted(loss for r, loss in runs if not r)
    median = f"{failed[len(failed) // 2]:.3f}" if failed else "-"
    print(f"{hidden:>2} {name:<16}       {ok:>3}                              {median}")

# What one successful 2 - 2 - 1 tanh network does to the four corners.
for seed in range(50):
    right, loss, model = train(2, nn.Tanh, seed)
    if right:
        break
with torch.no_grad():
    hidden_coords = torch.tanh(model[0](X))
    p = torch.sigmoid(model(X))
print(f"\nfirst start that works: seed {seed}, final loss {loss:.4f}")
print("input  -> hidden coordinates (tanh)    -> P(class 1)")
for x, h, q in zip(X.tolist(), hidden_coords.tolist(), p.flatten().tolist()):
    print(f"{tuple(int(v) for v in x)} -> ({h[0]:+.2f}, {h[1]:+.2f})   -> {q:.3f}")

# The trap of equal starts: every weight 0.5, two hidden units.
right, loss, model = train(2, nn.Tanh, 0, constant=0.5)
with torch.no_grad():
    h = torch.tanh(model[0](X))
print(f"\nall weights start at 0.5, 2 tanh hidden units, 500 steps: all four right = {right}, final loss {loss:.4f}")
print("  the two hidden units still give identical outputs on every input:", bool(torch.equal(h[:, 0], h[:, 1])))
```

**Observed output (PyTorch 2.16; no Run button):**

```text
hidden units, activation   starts that learn XOR (of 50)   median final loss of the others
 1 tanh                     0                              0.478
 2 tanh                    27                              0.347
 3 tanh                    44                              0.347
 4 tanh                    49                              0.347
 2 ReLU                    10                              0.693
 4 ReLU                    32                              0.478
 4 none (identity)          0                              0.693

first start that works: seed 0, final loss 0.0019
input  -> hidden coordinates (tanh)    -> P(class 1)
(0, 0) -> (-0.98, -0.94)   -> 0.001
(0, 1) -> (+0.98, -1.00)   -> 0.998
(1, 0) -> (-1.00, +0.97)   -> 0.997
(1, 1) -> (-0.98, -0.97)   -> 0.001

all weights start at 0.5, 2 tanh hidden units, 500 steps: all four right = False, final loss 0.4781
  the two hidden units still give identical outputs on every input: True
```

What to notice:

- **One hidden unit never works, and neither do four units with no activation.** Both rows are 0 of 50: a single hidden unit followed by an output unit is again one line, and linear units compose into one layer (section 2.3).
- **More hidden units make training more reliable, not certain.** Two tanh units learn XOR from 27 of 50 starts, three from 44 and four from 49. The runs that fail end after 500 steps at a loss near 0.35 or higher, with at least one input still wrong.
- **ReLU units can fail more often.** Two ReLU units learn XOR from 10 of 50 starts and four from 32. A final loss of 0.693 is the loss of answering 0.5 on every input; whether each failed run had all its hidden outputs at zero was not checked.
- **The learned hidden layer is a fold.** In the first start that works, the class-0 inputs $(0,0)$ and $(1,1)$ land near the same corner, $(-0.98,-0.94)$ and $(-0.98,-0.97)$, and the two class-1 inputs on the other two corners; the output answers 0.001, 0.998, 0.997, 0.001. The tanh units are close to saturated, so they behave much like the step units of section 1.3, now with a slope to learn from.
- **Equal starting weights fail.** With every weight at 0.5 the two hidden units give identical outputs on every input after 500 steps, and the loss is 0.478 with not all four inputs right.

---

## 5. Hands-On Exercises

The programs that produced the numbers in the answers are in one place:

```python
"""Checks for the answers to the exercises. Standard library only."""
from itertools import product

INPUTS = [(0, 0), (0, 1), (1, 0), (1, 1)]


def fire(z):
    return 1 if z > 0 else 0


# Exercise 1: XNOR. The best any setting of the dials gets, over w1, w2, b in steps of 0.5 from -5 to 5.
best = 0
for k1, k2, kb in product(range(-10, 11), repeat=3):
    right = sum(1 for (x1, x2), t in zip(INPUTS, (1, 0, 0, 1)) if fire(k1 * x1 + k2 * x2 + kb) == t)
    best = max(best, right)
print(f"Exercise 1: best of 9,261 settings on XNOR gets {best} of 4 right")

# Exercise 2: hidden units OR and AND, output  h1 - h2 - 0.5.
print("Exercise 2: x -> (OR, AND) -> y")
for x1, x2 in INPUTS:
    h1, h2 = fire(x1 + x2 - 0.5), fire(x1 + x2 - 1.5)
    print(f"  {(x1, x2)} -> {(h1, h2)} -> {fire(h1 - h2 - 0.5)}")

# Exercise 3: 3-bit parity with 3 hidden units "at least k inputs are on".
print("Exercise 3: three inputs, hidden units 'at least k on' for k = 1, 2, 3, output h1 - h2 + h3 - 0.5")
for bits in product((0, 1), repeat=3):
    h = [fire(sum(bits) - (k - 0.5)) for k in (1, 2, 3)]
    y = fire(h[0] - h[1] + h[2] - 0.5)
    print(f"  {bits} -> {tuple(h)} -> {y}   parity {sum(bits) % 2}")
pos = [b for b in product((0, 1), repeat=3) if sum(b) % 2 == 1]
neg = [b for b in product((0, 1), repeat=3) if sum(b) % 2 == 0]
centroid = lambda pts: tuple(sum(p[i] for p in pts) / len(pts) for i in range(3))
print(f"  class 1 has {len(pos)} corners, centroid {centroid(pos)}; class 0 has {len(neg)} corners, centroid {centroid(neg)}")

# Exercise 4: the price of the slow way for a 2-2-1 network (9 numbers), at an assumed rate of 1,000,000 networks checked per second.
for values in (5, 21):
    print(f"Exercise 4: {values} values for each of 9 numbers: {values ** 9:,} networks")
seconds = 21 ** 9 / 1_000_000
print(f"  at an assumed 1,000,000 networks checked per second, 21 values each takes {seconds:,.0f} seconds = {seconds / 86400:.1f} days")
```

```text
Exercise 1: best of 9,261 settings on XNOR gets 3 of 4 right
Exercise 2: x -> (OR, AND) -> y
  (0, 0) -> (0, 0) -> 0
  (0, 1) -> (1, 0) -> 1
  (1, 0) -> (1, 0) -> 1
  (1, 1) -> (1, 1) -> 0
Exercise 3: three inputs, hidden units 'at least k on' for k = 1, 2, 3, output h1 - h2 + h3 - 0.5
  (0, 0, 0) -> (0, 0, 0) -> 0   parity 0
  (0, 0, 1) -> (1, 0, 0) -> 1   parity 1
  (0, 1, 0) -> (1, 0, 0) -> 1   parity 1
  (0, 1, 1) -> (1, 1, 0) -> 0   parity 0
  (1, 0, 0) -> (1, 0, 0) -> 1   parity 1
  (1, 0, 1) -> (1, 1, 0) -> 0   parity 0
  (1, 1, 0) -> (1, 1, 0) -> 0   parity 0
  (1, 1, 1) -> (1, 1, 1) -> 1   parity 1
  class 1 has 4 corners, centroid (0.5, 0.5, 0.5); class 0 has 4 corners, centroid (0.5, 0.5, 0.5)
Exercise 4: 5 values for each of 9 numbers: 1,953,125 networks
Exercise 4: 21 values for each of 9 numbers: 794,280,046,581 networks
  at an assumed 1,000,000 networks checked per second, 21 values each takes 794,280 seconds = 9.2 days
```

1. **XNOR.** XNOR is 1 when the two inputs are equal. Prove algebraically that one unit cannot compute it.
2. **Another network for XOR.** Use hidden units $h_1 = \mathrm{OR}(x_1, x_2)$ and $h_2 = \mathrm{AND}(x_1, x_2)$ with step activations, and choose the output unit's weights and bias so that $y = \mathrm{XOR}(x_1, x_2)$.
3. **Three-bit parity.** List the corners of the cube $\{0,1\}^3$ with an odd number of ones and the centroid of each class, and say what the centroids show. Then give the hidden answers of the construction in section 2.4 for each of the 8 inputs.
4. **The price of the slow way.** A 2-2-1 network has 9 numbers. How many networks are there if every number takes 5 values? 21 values? At an assumed rate of 1,000,000 networks checked per second, how long does the 21-value search take?

<details><summary>Answers</summary>

1. The rows need $b > 0$ for $(0,0)$, $w_2 + b \le 0$, $w_1 + b \le 0$ and $w_1 + w_2 + b > 0$. Adding the middle two gives $w_1 + w_2 + 2b \le 0$, while the last gives $w_1 + w_2 > -b$, so $w_1 + w_2 + 2b > b > 0$. A number cannot be both at most 0 and above 0. The program agrees: no grid setting gets more than 3 of 4 rows of XNOR.
2. Output $y = \Theta(h_1 - h_2 - 0.5)$: weights $(1, -1)$ and bias $-0.5$. The hidden answers $(h_1, h_2)$ for the inputs are $(0,0)$, $(1,0)$, $(1,0)$, $(1,1)$, and the output is $0, 1, 1, 0$, as the program prints. Here two inputs land on one point, as in section 1.3.
3. The odd corners are $(1,0,0)$, $(0,1,0)$, $(0,0,1)$ and $(1,1,1)$; the even ones are $(0,0,0)$, $(1,1,0)$, $(1,0,1)$ and $(0,1,1)$. Both classes have centroid $(0.5, 0.5, 0.5)$, so their convex hulls share a point and no plane separates them: 3-bit parity is not computable by one unit. With the construction the 8 inputs give hidden answers $(0,0,0)$ for no bit on, $(1,0,0)$ for one bit on, $(1,1,0)$ for two and $(1,1,1)$ for three, and the output $h_1 - h_2 + h_3 - 0.5$ turns those into $0, 1, 0, 1$ (the program lists all 8).
4. $5^9 = 1{,}953{,}125$ networks and $21^9 = 794{,}280{,}046{,}581$. At the assumed rate the second is 794,280 seconds, 9.2 days, for a network of 9 numbers.

</details>

---

## 6. Common Mistakes and Troubleshooting

### Anti-Pattern 1: Stacking Linear Layers With Nothing Between Them

Writing a deeper model and leaving out the activation between layers gives, by section 2.3, one linear layer with fewer degrees of freedom than the code suggests: the three-layer example above agreed with its one-layer collapse to 1.8e-15. A model that stops improving when you add layers is worth checking for exactly this, in every place a `Linear` is followed by another `Linear`.

### Anti-Pattern 2: Starting Every Hidden Unit the Same

If all weights start at the same number, the hidden units compute the same thing, receive the same gradient, and so stay identical (the run confirms it for 500 steps), and a layer of $H$ units behaves as one. The last block of the program in section 4 starts every weight at 0.5 with two tanh hidden units and, after 500 steps, the two hidden units still give identical outputs on every input, the loss is 0.478 and not all four inputs are right. Start from different random weights (the default in `nn.Linear`).

### Anti-Pattern 3: Judging a Network by One Seed

The table in section 4 is the point: with the same architecture some starts learn XOR and some do not. One lucky run says the model *can* work, not that training is reliable. Report the rate over several seeds, and look at the loss of the failures.

### Anti-Pattern 4: Quoting a Bound This Lesson Did Not Prove

Section 2.4 shows that $n$ hidden units suffice for $n$-bit parity. It does not show that $n$ are needed, and the statement "a network needs at least $n$ hidden units for parity" should not be repeated from here.

---

## 7. Problems to Solve in the Code Editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Collapse Stacked Linear Layers Into One](/practice/code/nn00-01-collapse-linear-layers/):** merge a list of `(W, b)` layers with no activation into the one layer that computes the same thing.
- **[Count the Boolean Functions One Unit Can Compute](/practice/code/nn00-01-count-threshold-functions/):** enumerate every small setting of a threshold unit and count the distinct truth tables.
- **[Build a Parity Network With Step Units](/practice/code/nn00-01-parity-network/):** write the weights of a one-hidden-layer network of step units that computes the parity of `n` bits.

---

## 8. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: A new model with three fully connected layers does no better than logistic regression. What do you check, in order?</strong></summary>

First that there is an activation between the layers: without one the model is a single linear layer (section 2.3). Then that the activation is not saturated or dead (a ReLU unit whose input is always negative outputs 0 for every example), then that the hidden units do not start identical, then the learning rate. Compare several seeds, not one, and compare against a logistic regression on the same split: on Iris versicolor against virginica the two tied, which means there was nothing for the hidden layer to find.

</details>

### Checkpoint Quiz

1. Why can no single unit compute XOR? Give the algebraic reason and the geometric one.
2. How many of the 16 two-input Boolean functions can one unit compute, and which are the exceptions?
3. What does a hidden layer do geometrically, and why does it need a non-linear activation?
4. What does the 1.8e-15 in section 2.3 show?
5. Why can Rosenblatt's perceptron rule not train the hidden step units of the network in section 1.3?

<details><summary>Answers</summary>

1. The four rows give inequalities that add up to a contradiction ($0 < w_1 + w_2 + 2b \le b \le 0$). Geometrically, the two diagonals of the square cross at $(0.5, 0.5)$, so the hulls of the two classes touch and no line separates them.
2. 14. XOR and XNOR are the exceptions (found by grid search and confirmed by the exact linear-programming test).
3. It moves the input points to new coordinates (the hidden layer's outputs), where a single line can separate the classes, as with NAND and OR in section 1.3. A linear map keeps lines lines, so without an activation the new coordinates are just a linear image of the old and the problem is no easier.
4. Three stacked linear layers computed the same outputs as one layer with weights $W_1 W_2 W_3$ and a carried bias, up to rounding error: depth with no activation adds nothing.
5. The rule needs a label for the unit that made the mistake, and hidden units have none; and with a step activation the output does not change under a small weight change, so there is no slope to follow. Smooth activations and backpropagation (modules 02, 05, 06) address both.

</details>

For more practice, take the quiz set [XOR, hidden layers and what one unit can compute](/practice/quiz/nn00-01-xor-hidden-layers/) (16 questions).

---

## 9. Interview Practice

> [!interview]
> Why can't a single perceptron learn XOR, and how does one hidden layer fix it?

<details><summary>What a strong answer covers</summary>

- One unit draws one line; the XOR classes' convex hulls meet at $(0.5, 0.5)$, and four inequalities contradict each other.
- A hidden layer computes new features: with $h_1 = \mathrm{NAND}$ and $h_2 = \mathrm{OR}$ the two class-1 inputs land on one point and a line separates the classes. Two units are enough, and the weights can be written down by hand.
- The activation matters: without it the layers compose into one linear map. Evidence: 0 of 46,656 small networks compute XOR without the hidden step.

</details>

> [!interview]
> A teammate says "multi-layer networks are no more powerful than single-layer ones" after seeing a deep network fail. What do you check?

<details><summary>What a strong answer covers</summary>

- Whether there is a non-linearity between the layers; with none, any depth is one matrix (shown numerically to 1.8e-15).
- Whether the hidden layer is wide enough and the units are alive (the moons example: one tanh hidden unit is still a line, four or more bend it), and whether training was judged over several seeds.
- That the claim, in its 1969 form, was not what the book proved (the article on the book reports the proofs concern restricted-order perceptrons, parity and connectedness).

</details>

> [!interview]
> What can you say about how many functions one threshold unit can compute?

<details><summary>What a strong answer covers</summary>

- 14 of 16 for two inputs, 104 of 256 for three, 1,882 of 65,536 for four (exact, by linear programming), a share that falls from 87.5% to 2.9%.
- The count grows far more slowly than the number of functions, so most functions need more than one unit.
- Cybenko's theorem says one hidden layer is enough to approximate any continuous function on a bounded region, but not how many units or how to train them.

</details>

### Senior Drill: Random Features Against Trained Features

**Question:** A fixed random hidden layer followed by a trained output unit solved XOR in 964 of 1,000 draws with 20 units. Why would you still train the hidden layer, and when would you not?

<details><summary>View Detailed Solution</summary>

Random features cost no training of the hidden weights and the output problem is easy (a perceptron or logistic regression on the hidden coordinates, which converges when a separating line exists). But in section 3.1 it took about 20 units to reach 96% where two chosen units always work: random features spend units, and so memory and compute, on directions that do not matter. Training the hidden layer lets each unit move to a direction the problem needs, which is the point of the smooth activations and gradients of the next modules.

You would keep a layer fixed when training it is expensive or unnecessary: a very wide random layer with a convex output problem is cheap, and it is a legitimate baseline. The test is the one used here: fix the architecture, vary the seed, and compare accuracy with the number of units and the training cost.

</details>

---

## Further Reading and Sources

- [Perceptrons (book) (Wikipedia)](https://en.wikipedia.org/wiki/Perceptrons_(book)): the contents of the book, the "XOR affair" section quoted in Why This Matters, and Theorem 3.1.1, each with its sources.
- [Olazaran, "A Sociological Study of the Official History of the Perceptrons Controversy", *Social Studies of Science* 26(3):611 to 659 (1996)](https://doi.org/10.1177/030631296026003005): a careful account of what was claimed, by whom, and what followed (Crossref-confirmed record; the publisher refuses automated requests).
- [McCulloch and Pitts, "A Logical Calculus of the Ideas Immanent in Nervous Activity", *Bulletin of Mathematical Biophysics* 5:115 to 133 (1943)](https://doi.org/10.1007/BF02478259): networks of threshold units and Boolean functions.
- [Hyperplane separation theorem (Wikipedia)](https://en.wikipedia.org/wiki/Hyperplane_separation_theorem): the theorem of section 2.1.
- [A000609, number of threshold functions of n or fewer variables (OEIS)](https://oeis.org/A000609): 2, 4, 14, 104, 1882, 94572, ..., the counts of section 2.2.
- [Cybenko, "Approximation by superpositions of a sigmoidal function", *Mathematics of Control, Signals and Systems* 2:303 to 314 (1989)](https://doi.org/10.1007/BF02551274): one hidden layer is enough to approximate continuous functions (Crossref-confirmed record).
- [Rumelhart, Hinton and Williams, "Learning representations by back-propagating errors", *Nature* 323:533 to 536 (1986)](https://doi.org/10.1038/323533a0): the route to training hidden layers, taken up in module 06.
- [`sklearn.datasets.make_moons`](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.make_moons.html) and [`MLPClassifier`](https://scikit-learn.org/stable/modules/generated/sklearn.neural_network.MLPClassifier.html): the data and the model of section 3.

## Cheat Sheet

> [!cheatsheet] XOR and hidden layers
> ### The moves
> - One unit: $z = w^\top x + b$, answer 1 if $z > 0$. One straight line.
> - XOR needs two hidden units: $h_1 = \mathrm{NAND}$, $h_2 = \mathrm{OR}$, output $\mathrm{AND}(h_1, h_2)$.
> - Linear layers compose: $(xW_1 + b_1)W_2 + b_2 = x(W_1W_2) + (b_1W_2 + b_2)$.
> - $n$-bit parity: $n$ hidden units "at least $k$ on", output weights $+1, -1, +1, \dots$, bias $-0.5$ (sufficient, not shown necessary).
>
> ### Decide
> - Classes separable by one line: use one unit (or logistic regression).
> - Not separable in the given features: add a hidden layer **with an activation**, or add the missing feature.
> - Unsure: compare against logistic regression over several seeds before adding depth.
> - Weights must be learned: smooth activation plus backpropagation (modules 02, 05, 06).
>
> ### Numbers worth remembering
> - Functions one unit computes: 14 of 16 (2 inputs), 104 of 256 (3), 1,882 of 65,536 (4).
> - Grid search of section 1.2: 9,261 settings; XOR and XNOR best 3 of 4.
> - Network search of section 1.4: 46,656 networks, 16 compute XOR, 0 without the hidden step.
> - Random hidden step units, XOR: 20 units give 964 of 1,000 draws; 2 units give 20.
> - Moons, held-out accuracy: one unit 0.905, 8 tanh hidden units 0.992.
>
> ### Traps
> - No activation between layers: one matrix, whatever the depth.
> - All hidden weights equal: the units stay identical.
> - One seed: a lucky run is not a reliable method.
> - A parity "bound" from this lesson: only sufficiency was shown.
>
> ### Before you ship
> - [ ] Every `Linear` that is followed by a `Linear` has an activation between them, or the pair is meant to be one layer.
> - [ ] Hidden weights start different (random init).
> - [ ] Accuracy is reported over several seeds and against a linear baseline.
> - [ ] The evaluation data was not used to choose the architecture.

## Next

Continue to **[Module 02: Activation Functions](../02-activation-functions-sigmoid-tanh-relu-gelu-swiglu/README.md)**, which replaces the step with smooth units and shows what each choice does to the slope.

[← Previous Module](../00-biological-neurons-to-artificial-perceptrons/README.md) | [Track Overview](../README.md) | [Next Module →](../02-activation-functions-sigmoid-tanh-relu-gelu-swiglu/README.md)
