# Module 07: Support Vector Machines and Maximum-Margin Classifiers

> **Prerequisites:** [Track 03, Module 06: Handling Class Imbalance: Weights, Resampling, and Threshold Tuning](../06-handling-class-imbalance-weights-smote-thresholds/README.md)  
> **Estimated Time:** 90-110 minutes with the lab and the programs  
> **Target Audience:** Machine learning engineers who want to know what a support vector machine does, why only a few training points matter, and how to set $C$ and the feature scale.
>
> [!TIP]
> **The Golden Rule of Maximum-Margin Classification:** Among all lines that separate the classes, take the one with the widest empty street between them, let $C$ price the points that do not fit, and standardise the features first. The street width is $2/\|w\|$, so the scale of every feature enters the answer: unscaled breast-cancer features gave 0.9350 cross-validated accuracy at $C = 1$ against 0.9754 standardised, and the solver stopped early at $C \ge 0.1$.

---

## Why This Matters

When two classes can be separated by a line, infinitely many lines work. A perceptron stops at the first one it finds, which can pass close to a training point; a **support vector machine** picks the one that stays as far as possible from both classes. On six real iris flowers the perceptron's line passes 0.3506 cm from its nearest flower, the maximum-margin line 0.6519 cm: 1.86 times as far (Program 1).

**Where the idea comes from.** Boser, Guyon and Vapnik introduced the maximum-margin training algorithm in 1992 ("A training algorithm for optimal margin classifiers", COLT). Cortes and Vapnik's "Support-vector networks" (Machine Learning, 1995) extended it to data that cannot be separated without errors, which is the soft margin of this module: "The idea behind the support-vector network was previously implemented for the restricted case where the training data can be separated without errors. We here extend this result to non-separable training data." The same abstract reports polynomial input transformations and a comparison "to various classical learning algorithms that all took part in a benchmark study of Optical Character Recognition". This module does the soft margin on real data, and leaves the kernels to Module 08.

**What is special about the solution.** On the 569 breast tumours of the Wisconsin data, a linear SVM at $C = 1$ has 40 support vectors, 7.0% of the rows, and the whole line is a weighted sum of them. Keep only those 40 rows and delete the other 529, and the weight vector changes by $1.5 \times 10^{-9}$; delete one support vector and it changes by 22% to 31% (Workflow 2). The street is $2/\|w\|$ wide, and $C$ decides what happens to the points that do not fit: as $C$ grows from 0.001 to 100 the street narrows from 5.63 to 0.096 and the support vectors fall from 252 to 31, while the cross-validated accuracy peaks at 0.9772 for $C = 0.1$ (Workflow 1). Two traps follow from that: the geometry depends on the scale of the features, and a `decision_function` value is not a distance.

In this module you find the maximum-margin line by hand and by brute force, train a soft-margin SVM from scratch with Pegasos, derive the dual and the role of the support vectors, and measure what $C$, feature scaling and deleted rows do on real data.

---

## Build It Up: From Six Flowers to a Soft Margin

### By Hand: Six Flowers and the Widest Street

Real data: Fisher's iris flowers (UCI, available as `load_iris`), described by petal length and width in cm. Take the three setosa flowers with the largest petals and the three versicolor flowers with the smallest ones, the hardest case for a line:

| class | petal length | petal width |
| :--- | ---: | ---: |
| setosa (-1) | 1.9 | 0.4 |
| setosa (-1) | 1.7 | 0.5 |
| setosa (-1) | 1.6 | 0.6 |
| versicolor (+1) | 3.0 | 1.1 |
| versicolor (+1) | 3.3 | 1.0 |
| versicolor (+1) | 3.5 | 1.0 |

Find the two flowers of opposite classes that are closest together, and their distance. Then find the line $w \cdot x + b = 0$ that sits in the middle of the widest empty street, scaled so that the street's edges are $w \cdot x + b = \pm 1$. What is $\|w\|$, and what is the width of the street?

**Pause here.** Is the line in the middle of the closest pair enough, or do the other four flowers matter?

<details><summary>Check your answer</summary>

The closest pair is the setosa flower (1.9, 0.4) and the versicolor flower (3.0, 1.1), $\sqrt{1.1^2 + 0.7^2} = 1.3038$ cm apart. The line perpendicular to the segment between them, through its midpoint, has $w \propto (1.1, 0.7)$; scaled so that the edges are $\pm 1$, $w = 2(1.1, 0.7)/1.7 = (1.2941, 0.8235)$ and $b \approx -3.788$, and the street is $2/\|w\| = 1.3038$ cm wide, equal to that distance. The other four flowers do not matter here: they lie behind the two flowers on the edges, with $y\,f(x)$ between 1.18 and 1.56, so the closest pair alone decides the line. Those two flowers are the **support vectors**. In general the closest pair is not enough, because other points can end up on an edge; Program 1 therefore searches 36,000 directions instead.

</details>

### The Slow Way: Take the First Line That Separates

A perceptron corrects itself on every mistake and stops when nothing is misclassified. It is simple, and it finds a separating line quickly, but nothing in it asks for a good one: Program 1 runs it on the same six flowers and gets a line 0.3506 cm from the nearest flower, where the widest street has 0.6519 cm on each side.

### One Change at a Time

1. **Ask for the widest street.** Among separating lines, minimise $\frac12\|w\|^2$ subject to $y_i(w \cdot x_i + b) \ge 1$: the street is $2/\|w\|$ wide (Sections 2.2 and 2.3).
2. **Let the Lagrange multipliers show who matters.** The dual has $w = \sum_i \alpha_i y_i x_i$ with $\alpha_i > 0$ only for points on the edge of the street: the support vectors (Section 2.3, Workflow 2).
3. **Allow mistakes, and price them.** Slack variables $\xi_i \ge 0$ let a point sit inside the street or on the wrong side, at a cost $C \sum_i \xi_i$ (Section 2.4). Equivalently, minimise a regularised **hinge loss**.
4. **Solve it fast.** Pegasos does stochastic sub-gradient descent on the hinge-loss objective (Section 2.5, Program 2 on 100 overlapping flowers).
5. **Standardise the features and choose $C$** by cross-validation (Workflow 1).

Programs 1 and 2 use the standard library only, so you can run them here.

```python
"""The maximum-margin line for six real flowers. Data: Fisher's iris flowers (UCI, via scikit-learn), petal length and width in cm: the three setosa and the
three versicolor with the least separation (the largest setosa petals and the smallest versicolor petals). Standard library only."""
import math

SETOSA = [(1.9, 0.4), (1.7, 0.5), (1.6, 0.6)]  # label -1
VERSICOLOR = [(3.0, 1.1), (3.3, 1.0), (3.5, 1.0)]  # label +1


def slab(theta):
    """Project the points on the direction theta: the empty gap between the two classes along it (negative if the classes overlap)."""
    u = (math.cos(theta), math.sin(theta))
    low = max(u[0] * x + u[1] * y for x, y in SETOSA)
    high = min(u[0] * x + u[1] * y for x, y in VERSICOLOR)
    return high - low, u, (low + high) / 2


# 1. Brute force: try 36,000 directions, keep the one with the widest empty gap.
best = max((slab(math.radians(k / 100)) for k in range(36000)), key=lambda r: r[0])
width, u, mid = best
print(f"widest gap {width:.4f} cm along the direction ({u[0]:.4f}, {u[1]:.4f}), which is {math.degrees(math.atan2(u[1], u[0])):.2f} degrees")
w = (2 * u[0] / width, 2 * u[1] / width)  # scale so that the gutters are w . x + b = -1 and +1
b = -(w[0] * u[0] + w[1] * u[1]) * mid / (u[0] ** 2 + u[1] ** 2)
print(f"w = ({w[0]:.4f}, {w[1]:.4f}), b = {b:.4f}; 2 / |w| = {2 / math.hypot(*w):.4f}")
for name, pts, label in [("setosa", SETOSA, -1), ("versicolor", VERSICOLOR, 1)]:
    for p in pts:
        f = w[0] * p[0] + w[1] * p[1] + b
        print(f"  {name:10} {p}  y f(x) = {label * f:.4f}" + ("   <- on the gutter: a support vector" if abs(label * f - 1) < 0.01 else ""))

# 2. The shortcut: the two closest points of opposite classes, here (1.9, 0.4) and (3.0, 1.1).
pairs = sorted((math.dist(a, c), a, c) for a in SETOSA for c in VERSICOLOR)
d, a, c = pairs[0]
print(f"\nthe closest opposite pair: {a} and {c}, {d:.4f} apart; the gap equals it only if the other points lie behind them")

# 3. A perceptron stops at the first line that separates the six points. Its gap, in the same units:
wp, bp = [0.0, 0.0], 0.0
data = [(p, -1) for p in SETOSA] + [(p, 1) for p in VERSICOLOR]
for sweep in range(1000):
    mistakes = 0
    for p, y in data:
        if y * (wp[0] * p[0] + wp[1] * p[1] + bp) <= 0:
            wp[0] += y * p[0]
            wp[1] += y * p[1]
            bp += y
            mistakes += 1
    if mistakes == 0:
        break
norm = math.hypot(*wp)
near = min(y * (wp[0] * p[0] + wp[1] * p[1] + bp) for p, y in data) / norm
print(f"perceptron: stopped after {sweep + 1} sweeps with w = ({wp[0]:.1f}, {wp[1]:.1f}), b = {bp:.1f}; its nearest point is {near:.4f} cm from the line")
print(f"maximum margin: nearest point {width / 2:.4f} cm from the line, {width / 2 / near:.2f} times as far")
```

Output:

```text
widest gap 1.3038 cm along the direction (0.8437, 0.5369), which is 32.47 degrees
w = (1.2941, 0.8235), b = -3.7883; 2 / |w| = 1.3038
  setosa     (1.9, 0.4)  y f(x) = 1.0000   <- on the gutter: a support vector
  setosa     (1.7, 0.5)  y f(x) = 1.1765
  setosa     (1.6, 0.6)  y f(x) = 1.2235
  versicolor (3.0, 1.1)  y f(x) = 1.0000   <- on the gutter: a support vector
  versicolor (3.3, 1.0)  y f(x) = 1.3059
  versicolor (3.5, 1.0)  y f(x) = 1.5647

the closest opposite pair: (1.9, 0.4) and (3.0, 1.1), 1.3038 apart; the gap equals it only if the other points lie behind them
perceptron: stopped after 9 sweeps with w = (0.7, 3.0), b = -4.0; its nearest point is 0.3506 cm from the line
maximum margin: nearest point 0.6519 cm from the line, 1.86 times as far
```

Read the output. The gap found by trying 36,000 directions is 1.3038 cm, the closest pair's distance, and only two flowers sit on the edges ($y\,f(x) = 1$). The perceptron's line separates the six flowers too, but its nearest flower is 0.3506 cm away, against 0.6519 cm for the widest street: 1.86 times as far.

![Left: three setosa and three versicolor flowers on petal length against petal width. The maximum-margin line with its two dashed gutters touches one flower of each class (circled); a perceptron's line separates them too but passes 1.86 times closer to its nearest flower. Right: 100 versicolor and virginica flowers that overlap, with the soft-margin line at C = 1, its gutters and 24 circled support vectors.](images/svm-margin.svg)

```python
"""A soft-margin SVM trained from scratch with Pegasos (Shalev-Shwartz et al., 2007: stochastic sub-gradient descent on the regularised hinge loss).
Data: the 100 versicolor and virginica flowers of Fisher's iris data (UCI, via scikit-learn), petal length and width in cm, as length/width. The two
classes overlap, so no line is perfect. The petal measurements are centred on their means, and the bias is a constant extra feature that is regularised like the weights (the published algorithm has no bias). Standard library only."""
import math
import random

VERSICOLOR = """4.7/1.4 4.5/1.5 4.9/1.5 4.0/1.3 4.6/1.5 4.5/1.3 4.7/1.6 3.3/1.0 4.6/1.3 3.9/1.4 3.5/1.0 4.2/1.5 4.0/1.0 4.7/1.4 3.6/1.3 4.4/1.4 4.5/1.5 4.1/1.0
4.5/1.5 3.9/1.1 4.8/1.8 4.0/1.3 4.9/1.5 4.7/1.2 4.3/1.3 4.4/1.4 4.8/1.4 5.0/1.7 4.5/1.5 3.5/1.0 3.8/1.1 3.7/1.0 3.9/1.2 5.1/1.6 4.5/1.5 4.5/1.6
4.7/1.5 4.4/1.3 4.1/1.3 4.0/1.3 4.4/1.2 4.6/1.4 4.0/1.2 3.3/1.0 4.2/1.3 4.2/1.2 4.2/1.3 4.3/1.3 3.0/1.1 4.1/1.3"""
VIRGINICA = """6.0/2.5 5.1/1.9 5.9/2.1 5.6/1.8 5.8/2.2 6.6/2.1 4.5/1.7 6.3/1.8 5.8/1.8 6.1/2.5 5.1/2.0 5.3/1.9 5.5/2.1 5.0/2.0 5.1/2.4 5.3/2.3 5.5/1.8 6.7/2.2
6.9/2.3 5.0/1.5 5.7/2.3 4.9/2.0 6.7/2.0 4.9/1.8 5.7/2.1 6.0/1.8 4.8/1.8 4.9/1.8 5.6/2.1 5.8/1.6 6.1/1.9 6.4/2.0 5.6/2.2 5.1/1.5 5.6/1.4 6.1/2.3
5.6/2.4 5.5/1.8 4.8/1.8 5.4/2.1 5.6/2.4 5.1/2.3 5.1/1.9 5.9/2.3 5.7/2.5 5.2/2.3 5.0/1.9 5.2/2.0 5.4/2.3 5.1/1.8"""


def parse(text):
    return [tuple(float(v) for v in pair.split("/")) for pair in text.split()]


RAW = [(p[0], p[1], -1) for p in parse(VERSICOLOR)] + [(p[0], p[1], 1) for p in parse(VIRGINICA)]
N = len(RAW)
MEAN = (sum(r[0] for r in RAW) / N, sum(r[1] for r in RAW) / N)
DATA = [(a - MEAN[0], b - MEAN[1], y) for a, b, y in RAW]


def objective(w, lam):
    hinge = sum(max(0.0, 1 - y * (w[0] * a + w[1] * b + w[2])) for a, b, y in DATA) / N
    return 0.5 * lam * sum(v * v for v in w) + hinge, hinge


def pegasos(lam, steps, seed=0):
    rng = random.Random(seed)
    w = [0.0, 0.0, 0.0]  # weight on length, weight on width, bias
    for t in range(1, steps + 1):
        a, b, y = DATA[rng.randrange(N)]
        eta = 1 / (lam * t)
        violated = y * (w[0] * a + w[1] * b + w[2]) < 1
        w = [(1 - eta * lam) * v for v in w]
        if violated:
            w[0] += eta * y * a
            w[1] += eta * y * b
            w[2] += eta * y
    return w


print(f"{N} flowers, petals centred on ({MEAN[0]:.3f}, {MEAN[1]:.3f}); C = 1 / (lambda N)")
print(f"{'C':>6}{'lambda':>9}{'w (length, width)':>22}{'bias':>9}{'gap 2/|w|':>11}{'inside or on the gutters':>26}{'wrong side':>12}{'accuracy':>10}{'objective':>11}")
for C in [0.1, 1.0, 10.0]:
    lam = 1 / (C * N)
    w = pegasos(lam, 40000)
    margins = [y * (w[0] * a + w[1] * b + w[2]) for a, b, y in DATA]
    print(f"{C:>6}{lam:>9.4f}{w[0]:>12.3f},{w[1]:>8.3f}{w[2]:>9.3f}{2 / math.hypot(w[0], w[1]):>11.3f}{sum(m <= 1 for m in margins):>26d}{sum(m < 0 for m in margins):>12d}{1 - sum(m < 0 for m in margins) / N:>10.2f}{objective(w, lam)[0]:>11.4f}")
```

Output:

```text
100 flowers, petals centred on (4.906, 1.676); C = 1 / (lambda N)
     C   lambda     w (length, width)     bias  gap 2/|w|  inside or on the gutters  wrong side  accuracy  objective
   0.1   0.1000       1.191,   0.969    0.006      1.303                        48           6      0.94     0.3674
   1.0   0.0100       2.120,   2.285    0.100      0.642                        23           5      0.95     0.1853
  10.0   0.0010       2.685,   4.588    0.450      0.376                        13           5      0.95     0.1250
```

Read the output. On 100 overlapping flowers (versicolor against virginica) no line is perfect: five or six flowers end up on the wrong side whatever $C$ is. Raising $C$ narrows the street from 1.303 to 0.376 cm and leaves fewer flowers inside it or on its edges (48, 23, 13). Pegasos is a stochastic algorithm: its weights, (1.191, 0.969), (2.120, 2.285) and (2.685, 4.588), are close to the exact solution that scikit-learn computes for the same objective (Workflow 4 below: (1.190, 0.952), (2.183, 2.254) and (2.759, 4.827)), but not equal to it.

### Try It: Slide C and Delete Flowers

The lab below solves the same soft-margin problem live on the same 100 flowers, in the page. Slide $C$ to widen or narrow the street, click a flower to delete it, or delete everything that is not a support vector.

<!-- play: m3-margin-lab -->

Things to try:

1. At $C = 1$ press "all but the support vectors": how many flowers are left, and how much did $w$ move? Restore, delete a single support vector instead: how much does $w$ move now?
2. Slide $C$ down to 0.01: how many support vectors are there, and how wide is the street? Slide it up to 100: which flowers are now inside the street, and how many are on the wrong side?
3. Delete the flowers on the wrong side one at a time. Does the line move toward the remaining misclassified flowers or away from them?
4. Find a flower whose deletion changes the line at $C = 1$ and not at $C = 0.1$, or the reverse. Why can a point be a support vector for one $C$ and not for another?

---

## 1. Architectural Mental Model

**Step 1: Select the margin formulation**

```mermaid
flowchart TD
    Data["(x_i, y_i), y_i in {-1, +1}"] --> Separable{"Linearly separable?"}
    Separable -->|"Yes"| Hard["Hard margin\nmin 1/2 ||w||^2\ns.t. y_i(w^T x_i + b) >= 1"]
    Separable -->|"No"| Soft["Soft margin\nmin 1/2 ||w||^2 + C * sum(xi_i)"]
```

**Step 2: Derive the dual using KKT conditions**

```mermaid
flowchart TD
    Primal["Hard- or soft-margin primal"] --> Dual["KKT dual\nmax sum(alpha_i)\n- 1/2 sum(alpha_i alpha_j y_i y_j x_i^T x_j)"]
```

**Step 3: Solve and identify the boundary**

```mermaid
flowchart TD
    Dual["Dual or primal objective"] --> Solver{"Optimization"}
    Solver --> SMO["Dual QP: SMO"]
    Solver --> Pegasos["Primal subgradient: Pegasos\nO(d) per step"]
    SMO --> SV["Support vectors: alpha_i > 0"]
    Pegasos --> Boundary["Maximum-margin boundary\nw^T x + b = 0"]
```

### The Geometry of the Margin Corridor

A hyperplane in $\mathbb{R}^D$ is defined by:
$$\mathcal{H} = \{x \in \mathbb{R}^D \mid w^T x + b = 0\}$$
where $w \in \mathbb{R}^D$ is the weight vector (normal to the hyperplane) and $b \in \mathbb{R}$ is the bias offset.

The hyperplane defines two parallel boundary planes called the **margin gutters**:
- **Positive Margin Plane**: $w^T x + b = +1$
- **Negative Margin Plane**: $w^T x + b = -1$

The region between these two bounding hyperplanes is the **margin corridor**:
$$\text{Corridor} = \{x \in \mathbb{R}^D \mid -1 < w^T x + b < +1\}$$

```
                   w^T x + b = +1 (Positive Margin Gutter)
  +  +  +  +  +  +---------------------------------------+
     +   [+] <--- Positive Support Vector (alpha_i > 0)
                 \
                  \  Corridor Width: gamma = 2 / ||w||
                   \
  ------------------*-------------------------------------+ w^T x + b = 0 (Decision Boundary)
                   /
                  /
                 /
     -   [-] <--- Negative Support Vector (alpha_j > 0)
  -  -  -  -  -  ----------------------------------------+ w^T x + b = -1 (Negative Margin Gutter)
```

The data points that lie directly on the margin gutters ($w^T x + b = \pm 1$) are called **Support Vectors**. With a soft margin (Section 2.4) the points inside the street or on its wrong side are support vectors too.
- These points alone dictate the orientation and position of the hyperplane.
- Delete all the other training points and refit, and the hyperplane does not change: on the breast-cancer data of Section 3 the weight vector moved by $1.5 \times 10^{-9}$ when 529 of 569 rows were deleted.

---

## 2. Mathematical Foundation & Geometric Intuition

### 2.1 Euclidean Distance to a Hyperplane

Let $x_0 \in \mathbb{R}^D$ be an arbitrary point, and let $x_p$ be its orthogonal projection onto the hyperplane $\mathcal{H} = \{x \mid w^T x + b = 0\}$.

Because $w$ is orthogonal to the hyperplane, the vector from $x_p$ to $x_0$ is parallel to $w$:
$$x_0 = x_p + r \frac{w}{\|w\|_2}$$
where $r \in \mathbb{R}$ represents the signed Euclidean distance from $x_0$ to $\mathcal{H}$.

Since $x_p$ lies on the hyperplane, it satisfies $w^T x_p + b = 0$. Multiplying both sides of the projection equation by $w^T$ and adding $b$:
$$w^T x_0 + b = w^T \left(x_p + r \frac{w}{\|w\|_2}\right) + b = \underbrace{(w^T x_p + b)}_{0} + r \frac{w^T w}{\|w\|_2} = r \frac{\|w\|_2^2}{\|w\|_2} = r \|w\|_2$$

Solving for $r$:
$$r = \frac{w^T x_0 + b}{\|w\|_2}$$

The absolute **Euclidean distance** is:
$$d(x_0, \mathcal{H}) = |r| = \frac{|w^T x_0 + b|}{\|w\|_2}$$

---

### 2.2 Functional Margin vs. Geometric Margin

For binary classification targets $y_i \in \{-1, +1\}$:
1. **Functional Margin** ($\hat{\gamma}_i$):
   $$\hat{\gamma}_i = y_i (w^T x_i + b)$$
   A prediction is correct if $\hat{\gamma}_i > 0$. However, the functional margin suffers from arbitrary scale ambiguity: multiplying $w$ and $b$ by $10$ scales $\hat{\gamma}_i$ by $10$ without changing the physical hyperplane.
2. **Geometric Margin** ($\gamma_i$):
   $$\gamma_i = \frac{y_i (w^T x_i + b)}{\|w\|_2}$$
   The geometric margin is scale-invariant. Multiplying $w$ and $b$ by any positive constant $k$ leaves $\gamma_i$ unchanged.

#### The Width of the Margin Corridor
To eliminate scale ambiguity, we define the **canonical hyperplane** such that the functional margin of the closest point to the hyperplane is normalized to exactly $1$:
$$\min_{i=1, \dots, N} y_i (w^T x_i + b) = 1$$

Under this canonical normalization:
- The distance from the decision boundary to the closest positive sample is: $d_+ = \frac{+1}{\|w\|_2}$.
- The distance from the decision boundary to the closest negative sample is: $d_- = \frac{1}{\|w\|_2}$.

The total width of the margin corridor is:
$$\gamma_{\text{corridor}} = d_+ + d_- = \frac{1}{\|w\|_2} + \frac{1}{\|w\|_2} = \frac{2}{\|w\|_2}$$

To maximize the safety corridor $\frac{2}{\|w\|_2}$, we must minimize $\|w\|_2$.

---

### 2.3 The Hard-Margin SVM Optimization Problem

For linearly separable data, the maximum-margin classifier solves the constrained convex quadratic programming problem:
$$\min_{w, b} \frac{1}{2} \|w\|_2^2 \quad \text{subject to} \quad y_i(w^T x_i + b) \ge 1, \quad \forall i = 1, \dots, N$$

We introduce non-negative Lagrange multipliers $\alpha_i \ge 0$ for each of the $N$ inequality constraints. The **Primal Lagrangian function** is:
$$\mathcal{L}(w, b, \alpha) = \frac{1}{2} \|w\|_2^2 - \sum_{i=1}^N \alpha_i \left[ y_i(w^T x_i + b) - 1 \right]$$

#### Karush-Kuhn-Tucker (KKT) Optimality Conditions
At the global optimum $(w^*, b^*, \alpha^*)$, the following conditions must hold:
1. **Stationarity**:
   $$\nabla_w \mathcal{L} = w - \sum_{i=1}^N \alpha_i y_i x_i = 0 \implies w^* = \sum_{i=1}^N \alpha_i y_i x_i$$
   $$\frac{\partial \mathcal{L}}{\partial b} = -\sum_{i=1}^N \alpha_i y_i = 0 \implies \sum_{i=1}^N \alpha_i y_i = 0$$
2. **Primal Feasibility**:
   $$y_i(w^{*T} x_i + b^*) - 1 \ge 0, \quad \forall i = 1, \dots, N$$
3. **Dual Feasibility**:
   $$\alpha_i \ge 0, \quad \forall i = 1, \dots, N$$
4. **Complementary Slackness**:
   $$\alpha_i \left[ y_i(w^{*T} x_i + b^*) - 1 \right] = 0, \quad \forall i = 1, \dots, N$$

#### The Geometric Consequence of Complementary Slackness
Complementary slackness dictates that for every training sample $i$, one of two conditions must be true:
- **Case 1: $\alpha_i = 0$**  
  The constraint $y_i(w^T x_i + b) \ge 1$ is strictly satisfied ($y_i(w^T x_i + b) > 1$). The sample lies outside the margin corridor and plays **zero role** in defining $w^*$.
- **Case 2: $\alpha_i > 0$**  
  To satisfy $\alpha_i [y_i(w^T x_i + b) - 1] = 0$, we must have:
  $$y_i(w^T x_i + b) = 1$$
  The sample lies **exactly on the margin gutter**. These samples are the **Support Vectors**.

The weight vector $w^*$ is expressed purely as a linear combination of the support vectors:
$$w^* = \sum_{i \in \text{Support Vectors}} \alpha_i y_i x_i$$

---

### 2.4 Soft-Margin SVM & Slack Variables ($\xi_i$)

In production, data is almost never strictly linearly separable due to noise, measurement error, and overlapping class distributions. A hard-margin SVM either has no feasible solution or overfits severely to noise.

To allow margin violations, Cortes and Vapnik (1995) introduced non-negative **slack variables** $\xi_i \ge 0$:
$$y_i(w^T x_i + b) \ge 1 - \xi_i$$

```
   y_i = +1                                 y_i = -1
      +       +                                -       -
        +   [+]                                  [-]   -
   ----------+------------------------------------+------- w^T x + b = +1
              \   xi_i = 0.4 (Margin Violation)  /
               *                                /
   -------------+------------------------------+---------- w^T x + b = 0
                 \                            /
                  *                          /
   ----------------+------------------------+------------- w^T x + b = -1
                    \  xi_i = 1.3 (Misclassified!)
```

The interpretation of slack variable $\xi_i$:
- $\xi_i = 0$: Sample is correctly classified and outside or on the margin gutter.
- $0 < \xi_i \le 1$: Sample is correctly classified, but violates the margin corridor ($0 \le y_i f(x_i) < 1$).
- $\xi_i > 1$: Sample is misclassified ($y_i f(x_i) < 0$).

#### The Soft-Margin Primal Objective
$$\min_{w, b, \xi} \frac{1}{2} \|w\|_2^2 + C \sum_{i=1}^N \xi_i \quad \text{subject to} \quad y_i(w^T x_i + b) \ge 1 - \xi_i, \quad \xi_i \ge 0$$

The hyperparameter $C > 0$ governs the trade-off between margin width and margin violations:
- **Large $C$**: Extreme penalty for violations $\to$ narrow margin, risks overfitting to noise.
- **Small $C$**: High tolerance for violations $\to$ wide margin, risks underfitting.

#### Equivalence to Regularized Hinge Loss
Notice that when $y_i(w^T x_i + b) \ge 1$, the optimal slack is $\xi_i = 0$. When $y_i(w^T x_i + b) < 1$, the minimum slack required is $\xi_i = 1 - y_i(w^T x_i + b)$. Thus:
$$\xi_i = \max\left(0, 1 - y_i(w^T x_i + b)\right)$$

This expression is the **Hinge Loss** function:
$$\ell_{\text{hinge}}(z) = \max(0, 1 - z), \quad \text{where } z = y(w^T x + b)$$

Substituting $\xi_i$ back into the objective yields the unconstrained optimization problem:
$$\min_{w, b} \frac{1}{2} \|w\|_2^2 + C \sum_{i=1}^N \max\left(0, 1 - y_i(w^T x_i + b)\right)$$

Dividing through by $N \cdot C$ and defining regularization parameter $\lambda = \frac{1}{N \cdot C}$:
$$\min_{w, b} \frac{\lambda}{2} \|w\|_2^2 + \frac{1}{N} \sum_{i=1}^N \max\left(0, 1 - y_i(w^T x_i + b)\right)$$

This demonstrates that **Soft-Margin SVM is structurally an $L_2$-regularized empirical risk minimizer using Hinge Loss**.

---

### 2.5 The Pegasos Subgradient Algorithm

Traditional SVM solvers use quadratic programming (for example Platt's Sequential Minimal Optimization, SMO), whose cost grows faster than quadratically in the number of rows in scikit-learn's implementation of the kernel SVM.

Shalev-Shwartz et al. (2007) introduced **Pegasos** (Primal Estimated sub-GrAdient SOlver for SVM), a stochastic subgradient descent algorithm operating directly on the primal objective.

At iteration $t$ with learning rate $\eta_t = \frac{1}{\lambda t}$:
1. Select a random sample $(x_i, y_i)$.
2. Evaluate the functional margin: $z_i = y_i (w_t^T x_i + b_t)$.
3. Compute the subgradient of the hinge loss:
   $$\partial_w \max(0, 1 - z_i) = \begin{cases} -y_i x_i & \text{if } z_i < 1 \\ 0 & \text{if } z_i \ge 1 \end{cases}$$
4. Update parameter vector $w$:
   - If $y_i (w_t^T x_i + b_t) < 1$ (margin violation):
     $$w_{t+1} = (1 - \eta_t \lambda) w_t + \eta_t y_i x_i$$
     $$b_{t+1} = b_t + \eta_t y_i$$
   - If $y_i (w_t^T x_i + b_t) \ge 1$ (margin satisfied):
     $$w_{t+1} = (1 - \eta_t \lambda) w_t$$
     $$b_{t+1} = b_t$$

Pegasos costs $O(D)$ per iteration (for $D$ non-zero features), and the paper shows that the number of iterations needed for a given accuracy does not depend on the number of training rows, so it suits very large data sets. The published algorithm has no bias term; the bias update above is a common variant, and it needs care: Program 2 centres the features so that the bias stays small.

---

## 3. Real Case Study: What C, Scale and Deleted Rows Do on Real Tumours

The data are the Wisconsin diagnostic breast-cancer data (Wolberg, Street and Mangasarian; UCI, bundled with scikit-learn as `load_breast_cancer`): 569 tumours, 30 measurements of the cell nuclei in a digitised image of a fine-needle aspirate, 357 benign and 212 malignant. A linear SVM separates them with a cross-validated accuracy near 0.975, which is the baseline for what follows. Three questions, each answered by a program below.

**1. What does $C$ do?** Workflow 1 fits the SVM on all 569 tumours for $C$ from 0.001 to 100, with standardised features. The street narrows from 5.63 to 0.096 and the support vectors fall from 252 (44.3% of the rows) to 31 (5.4%) as $C$ grows; the training accuracy rises from 0.9438 to 0.9965, while the five-fold accuracy peaks at 0.9772 for $C = 0.1$ and falls to 0.9613 at $C = 100$. The line is fitted more and more tightly to the training rows, and from $C = 0.1$ it generalises slightly worse.

![Three small charts against C on a log axis. The margin shrinks from 5.6 to 0.096; the support vectors fall from 252 to 31; the five-fold accuracy peaks at 0.977 near C = 0.1 and falls to 0.961 at C = 100. Without scaling the accuracy is 0.949 at best and 0.877 at C = 10.](images/svm-c-sweep.svg)

**2. Does scaling matter?** The raw features span from 0.0289 (the error of the fractal dimension) to 4,068.8 (the worst area). Without a scaler the accuracy was 0.9403, 0.9491, 0.9473, 0.9350 and 0.8771 for $C$ from 0.001 to 10, against 0.9385 to 0.9772 with it; for $C \ge 0.1$ the solver reached its limit of 200,000 iterations without converging. Both facts have the same cause: $\|w\|^2$ penalises the weights equally, while a feature measured in thousands needs a tiny weight and one measured in hundredths a huge one, so the penalty and the solver's step sizes are ruled by the units.

**3. Who matters?** The support vectors alone determine the line; Workflow 2 shows it on these tumours.

![Bars of the relative change in the weight vector after deleting rows from the breast-cancer data and refitting a linear SVM at C = 1. Keeping only the 40 support vectors changes nothing; deleting a row that is not a support vector changes nothing; deleting one support vector with alpha = C changes w by 21.9 percent and one on a gutter by 31.0 percent.](images/svm-delete-rows.svg)

---

## 4. Practical Hands-On Verification Workflows (Python 3.13, NumPy 2.5.5, scikit-learn 1.10)

### Workflow 1: C and Feature Scale on 569 Tumours

```python
"""Workflow 1: the margin, the number of support vectors and the accuracy of a linear SVM on the 569 breast tumours of the Wisconsin diagnostic data
(Wolberg, Street and Mangasarian; UCI via scikit-learn), 30 features, 357 benign and 212 malignant. Five-fold stratified cross-validation (shuffle,
random_state 0); the scaler, when there is one, is refitted inside every training fold. Python 3.13, scikit-learn 1.10."""
import warnings

import numpy as np
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

warnings.filterwarnings("ignore")
X, y = load_breast_cancer(return_X_y=True)
folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)
print(f"{X.shape[0]} tumours, {X.shape[1]} features; feature ranges (max - min): smallest {np.ptp(X, axis=0).min():.4f} ({load_breast_cancer().feature_names[np.ptp(X, axis=0).argmin()]}), "
      f"largest {np.ptp(X, axis=0).max():.1f} ({load_breast_cancer().feature_names[np.ptp(X, axis=0).argmax()]})\n")

print("with a StandardScaler: margin 2/|w| (in standardised units), support vectors and accuracy, fitted on all 569 tumours; cross-validated accuracy from 5 folds")
print(f"{'C':>8}{'margin 2/|w|':>14}{'support vectors':>17}{'of 569':>8}{'train acc':>11}{'5-fold acc':>12}")
for C in [0.001, 0.01, 0.1, 1, 10, 100]:
    model = make_pipeline(StandardScaler(), SVC(kernel="linear", C=C)).fit(X, y)
    svm = model[-1]
    cv = []
    for tr, te in folds.split(X, y):
        cv.append(make_pipeline(StandardScaler(), SVC(kernel="linear", C=C)).fit(X[tr], y[tr]).score(X[te], y[te]))
    print(f"{C:>8g}{2 / np.linalg.norm(svm.coef_):>14.4f}{len(svm.support_):>17d}{len(svm.support_) / len(y):>8.1%}{model.score(X, y):>11.4f}{np.mean(cv):>12.4f}")

print("\nwithout scaling (the raw measurements); the solver is stopped after 200,000 iterations if it has not converged")
print(f"{'C':>8}{'margin 2/|w|':>14}{'support vectors':>17}{'train acc':>11}{'5-fold acc':>12}{'stopped early':>15}")
for C in [0.001, 0.01, 0.1, 1, 10]:
    raw = SVC(kernel="linear", C=C, max_iter=200_000).fit(X, y)
    cv = [SVC(kernel="linear", C=C, max_iter=200_000).fit(X[tr], y[tr]).score(X[te], y[te]) for tr, te in folds.split(X, y)]
    print(f"{C:>8g}{2 / np.linalg.norm(raw.coef_):>14.4f}{len(raw.support_):>17d}{raw.score(X, y):>11.4f}{np.mean(cv):>12.4f}{'yes' if raw.n_iter_[0] >= 200_000 else 'no':>15}")
```

Output:

```text
569 tumours, 30 features; feature ranges (max - min): smallest 0.0289 (fractal dimension error), largest 4068.8 (worst area)

with a StandardScaler: margin 2/|w| (in standardised units), support vectors and accuracy, fitted on all 569 tumours; cross-validated accuracy from 5 folds
       C  margin 2/|w|  support vectors  of 569  train acc  5-fold acc
   0.001        5.6260              252   44.3%     0.9438      0.9385
    0.01        2.7528              118   20.7%     0.9754      0.9701
     0.1        1.3513               60   10.5%     0.9859      0.9772
       1        0.6521               40    7.0%     0.9877      0.9754
      10        0.2508               37    6.5%     0.9912      0.9631
     100        0.0957               31    5.4%     0.9965      0.9613

without scaling (the raw measurements); the solver is stopped after 200,000 iterations if it has not converged
       C  margin 2/|w|  support vectors  train acc  5-fold acc  stopped early
   0.001       16.7536               84     0.9508      0.9403             no
    0.01        9.1993               68     0.9525      0.9491             no
     0.1        2.8401               65     0.9596      0.9473            yes
       1        0.7036               70     0.9525      0.9350            yes
      10        0.2463               60     0.9578      0.8771            yes
```

### Workflow 2: Support Vectors, the Dual, and What Deleting Rows Does

```python
"""Workflow 2: only the support vectors matter, and w is a sum over them. The breast-cancer data, standardised on all 569 tumours (the scaler plays no part in
this check), a linear SVM with C = 1 (scikit-learn 1.10, libsvm tolerance 1e-8 so the solutions agree to many digits)."""
import numpy as np
from sklearn.datasets import load_breast_cancer
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

X, y = load_breast_cancer(return_X_y=True)
X = StandardScaler().fit_transform(X)
s = np.where(y == 1, 1, -1)  # labels in {-1, +1} for the formulas
svm = SVC(kernel="linear", C=1, tol=1e-8).fit(X, y)
w, b = svm.coef_[0], svm.intercept_[0]
alpha = svm.dual_coef_[0] * s[svm.support_]  # dual_coef_ stores alpha_i * y_i
print(f"{len(y)} tumours; {len(svm.support_)} support vectors; of these {int((alpha >= 1 - 1e-6).sum())} have alpha = C = 1 (inside the margin or misclassified) and {int((alpha < 1 - 1e-6).sum())} are on a gutter (0 < alpha < C)")
print(f"|w| = {np.linalg.norm(w):.4f}, margin 2/|w| = {2 / np.linalg.norm(w):.4f}, bias b = {b:.4f}")

print("\n1. w is the sum of alpha_i y_i x_i over the support vectors")
w_dual = (alpha * s[svm.support_]) @ X[svm.support_]
print(f"   largest difference between that sum and coef_: {np.abs(w_dual - w).max():.2e}; sum of alpha_i y_i = {np.sum(alpha * s[svm.support_]):.2e} (the KKT condition says 0)")

print("\n2. primal and dual objective agree at the optimum (strong duality)")
f = X @ w + b
hinge = np.maximum(0, 1 - s * f)
primal = 0.5 * w @ w + 1.0 * hinge.sum()
dual = alpha.sum() - 0.5 * w @ w
print(f"   primal 1/2 |w|^2 + C sum(hinge) = {primal:.6f}; dual sum(alpha) - 1/2 |w|^2 = {dual:.6f}")

print("\n3. delete rows and refit")
sv = svm.support_
keep = np.zeros(len(y), bool)
keep[sv] = True
only_sv = SVC(kernel="linear", C=1, tol=1e-8).fit(X[keep], y[keep])
print(f"   keep only the {keep.sum()} support vectors, delete the other {(~keep).sum()}: change in w {np.linalg.norm(only_sv.coef_[0] - w):.2e}, change in b {abs(only_sv.intercept_[0] - b):.2e}")
non_sv = np.where(~keep)[0][0]
drop = np.ones(len(y), bool)
drop[non_sv] = False
without_non = SVC(kernel="linear", C=1, tol=1e-8).fit(X[drop], y[drop])
print(f"   delete one row that is not a support vector (row {non_sv}): change in w {np.linalg.norm(without_non.coef_[0] - w):.2e}")
inside = sv[alpha >= 1 - 1e-6][0]
on_gutter = sv[alpha < 1 - 1e-6][0]
for label, row in [("an alpha = C support vector", inside), ("a gutter support vector", on_gutter)]:
    drop = np.ones(len(y), bool)
    drop[row] = False
    m = SVC(kernel="linear", C=1, tol=1e-8).fit(X[drop], y[drop])
    print(f"   delete {label} (row {row}): change in w {np.linalg.norm(m.coef_[0] - w):.4f} ({np.linalg.norm(m.coef_[0] - w) / np.linalg.norm(w):.2%} of |w|), margin {2 / np.linalg.norm(m.coef_[0]):.4f}")

print("\n4. decision_function is w.x + b, not a distance: the distance is that divided by |w|")
for i in range(3):
    print(f"   tumour {i}: decision_function {svm.decision_function(X[i:i + 1])[0]:8.4f}, distance to the line {svm.decision_function(X[i:i + 1])[0] / np.linalg.norm(w):8.4f}")
print(f"   |w| = {np.linalg.norm(w):.4f}, so the two differ by that factor; they agree only when |w| = 1")
```

Output:

```text
569 tumours; 40 support vectors; of these 23 have alpha = C = 1 (inside the margin or misclassified) and 17 are on a gutter (0 < alpha < C)
|w| = 3.0660, margin 2/|w| = 0.6523, bias b = 0.0443

1. w is the sum of alpha_i y_i x_i over the support vectors
   largest difference between that sum and coef_: 0.00e+00; sum of alpha_i y_i = -2.22e-15 (the KKT condition says 0)

2. primal and dual objective agree at the optimum (strong duality)
   primal 1/2 |w|^2 + C sum(hinge) = 26.525461; dual sum(alpha) - 1/2 |w|^2 = 26.525455

3. delete rows and refit
   keep only the 40 support vectors, delete the other 529: change in w 1.45e-09, change in b 5.43e-10
   delete one row that is not a support vector (row 0): change in w 0.00e+00
   delete an alpha = C support vector (row 13): change in w 0.6708 (21.88% of |w|), margin 0.6357
   delete a gutter support vector (row 38): change in w 0.9516 (31.04% of |w|), margin 0.6656

4. decision_function is w.x + b, not a distance: the distance is that divided by |w|
   tumour 0: decision_function -13.4499, distance to the line  -4.3867
   tumour 1: decision_function  -7.1044, distance to the line  -2.3171
   tumour 2: decision_function -10.3688, distance to the line  -3.3818
   |w| = 3.0660, so the two differ by that factor; they agree only when |w| = 1
```

Four things to read in the output. (1) $w$ equals $\sum_i \alpha_i y_i x_i$ over the 40 support vectors, exactly as the KKT conditions of Section 2.3 say, and $\sum_i \alpha_i y_i = 0$. (2) The primal objective $\frac12\|w\|^2 + C \sum_i \xi_i$ and the dual objective $\sum_i \alpha_i - \frac12\|w\|^2$ agree at the optimum (26.525461 and 26.525455: the difference is the solver's tolerance). (3) 23 of the 40 support vectors have $\alpha_i = C = 1$: they are inside the street or on its wrong side; the other 17 are on an edge. Deleting the 529 other rows, or one of them, changes nothing; deleting a support vector changes $w$ by 22% or 31%. (4) `decision_function` returns $w \cdot x + b$, which is the distance to the line only when $\|w\| = 1$: here $\|w\| = 3.066$ and tumour 0 is at $-13.45$ in score and $-4.39$ in distance.

![Three curves against the margin z = y f(x) from -2 to 3. The zero-one loss steps from 1 to 0 at z = 0. The hinge loss falls in a straight line from 3 at z = -2 to 0 at z = 1 and stays at 0. The logistic loss falls smoothly and stays positive: 0.693 at z = 0, 0.313 at z = 1.](images/svm-losses.svg)

### Workflow 3: A Linear SVM Against Logistic Regression, and Probabilities

```python
"""Workflow 3: a linear SVM against logistic regression, and what to do when you need probabilities. Breast-cancer data (569 tumours), five-fold stratified
cross-validation (shuffle, random_state 0), the scaler refitted inside each training fold. SVM: SVC(kernel="linear", C=1); logistic regression: the
default alpha = 1 (the old C = 1). Python 3.13, scikit-learn 1.10."""
import warnings

import numpy as np
from sklearn.calibration import CalibratedClassifierCV
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, log_loss
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

warnings.filterwarnings("ignore")
X, y = load_breast_cancer(return_X_y=True)
folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)
models = {
    "logistic regression": lambda: make_pipeline(StandardScaler(), LogisticRegression(max_iter=5000)),
    "linear SVM (scores only)": lambda: make_pipeline(StandardScaler(), SVC(kernel="linear", C=1)),
    "linear SVM + sigmoid calibration": lambda: make_pipeline(StandardScaler(), CalibratedClassifierCV(SVC(kernel="linear", C=1), method="sigmoid", cv=3)),
    "linear SVM + isotonic calibration": lambda: make_pipeline(StandardScaler(), CalibratedClassifierCV(SVC(kernel="linear", C=1), method="isotonic", cv=3)),
}
print(f"{'model':36}{'accuracy':>10}{'log-loss':>10}{'Brier':>9}")
for name, make in models.items():
    acc, ll, br = [], [], []
    for tr, te in folds.split(X, y):
        m = make().fit(X[tr], y[tr])
        acc.append(m.score(X[te], y[te]))
        if hasattr(m, "predict_proba"):
            p = m.predict_proba(X[te])[:, 1]
            ll.append(log_loss(y[te], p))
            br.append(brier_score_loss(y[te], p))
    print(f"{name:36}{np.mean(acc):>10.4f}" + (f"{np.mean(ll):>10.4f}{np.mean(br):>9.4f}" if ll else f"{'none':>10}{'none':>9}"))

print("\nthe two losses at a few values of the margin z = y f(x)")
print(f"{'z':>6}{'0-1':>6}{'hinge max(0, 1 - z)':>22}{'logistic log(1 + e^-z)':>25}")
for z in [-2, -1, 0, 0.5, 1, 2, 3]:
    print(f"{z:>6}{int(z <= 0):>6}{max(0, 1 - z):>22.4f}{np.log1p(np.exp(-z)):>25.4f}")
```

Output:

```text
model                                 accuracy  log-loss    Brier
logistic regression                     0.9789    0.0738   0.0195
linear SVM (scores only)                0.9754      none     none
linear SVM + sigmoid calibration        0.9754    0.1071   0.0262
linear SVM + isotonic calibration       0.9754    0.1372   0.0215

the two losses at a few values of the margin z = y f(x)
     z   0-1   hinge max(0, 1 - z)   logistic log(1 + e^-z)
    -2     1                3.0000                   2.1269
    -1     1                2.0000                   1.3133
     0     1                1.0000                   0.6931
   0.5     0                0.5000                   0.4741
     1     0                0.0000                   0.3133
     2     0                0.0000                   0.1269
     3     0                0.0000                   0.0486
```

On these tumours logistic regression and the linear SVM are within 0.004 of each other in accuracy (0.9789 and 0.9754: about two tumours in 569); the SVM's loss is exactly zero for a point beyond its edge, while the logistic loss is positive everywhere, which is why only the support vectors enter the SVM's solution and every row enters logistic regression's. The SVM returns scores, not probabilities. Calibrating them with Platt's sigmoid gave a log-loss of 0.1071 and isotonic regression 0.1372, against 0.0738 for logistic regression, which models the probability directly. If you need probabilities from an SVM, calibrate with `CalibratedClassifierCV` on held-out data (scikit-learn 1.10 marks `SVC(probability=True)` as deprecated).

### Workflow 4: The Same Flowers in scikit-learn

```python
"""Workflow 4: the 100 versicolor and virginica flowers of Program 2 in scikit-learn, and the six flowers of Program 1. Petal length and width in cm,
SVC(kernel="linear") with a tight tolerance. Python 3.13, scikit-learn 1.10."""
import numpy as np
from sklearn.datasets import load_iris
from sklearn.svm import SVC

X, y = load_iris(return_X_y=True)
P = X[:, 2:4]
mask = y >= 1
flowers, label = P[mask], np.where(y[mask] == 2, 1, -1)
mean = flowers.mean(axis=0)
print(f"{len(label)} flowers (50 versicolor, 50 virginica); mean petal ({mean[0]:.3f}, {mean[1]:.3f})")
print(f"{'C':>6}{'w (length, width)':>22}{'bias':>9}{'bias, centred':>15}{'gap 2/|w|':>11}{'support vectors':>17}{'inside or on':>14}{'wrong side':>12}{'accuracy':>10}")
for C in [0.1, 1, 10]:
    svm = SVC(kernel="linear", C=C, tol=1e-9).fit(flowers, label)
    w, b = svm.coef_[0], svm.intercept_[0]
    z = label * (flowers @ w + b)
    print(f"{C:>6}{w[0]:>12.3f},{w[1]:>8.3f}{b:>9.3f}{b + w @ mean:>15.3f}{2 / np.linalg.norm(w):>11.3f}{len(svm.support_):>17d}{int((z <= 1 + 1e-6).sum()):>14d}{int((z < 0).sum()):>12d}{svm.score(flowers, label):>10.2f}")

six = np.array([[1.9, 0.4], [1.7, 0.5], [1.6, 0.6], [3.0, 1.1], [3.3, 1.0], [3.5, 1.0]])
six_label = np.array([-1, -1, -1, 1, 1, 1])
svm = SVC(kernel="linear", C=1e6, tol=1e-9).fit(six, six_label)
print(f"\nsix flowers, hard margin (C = 1e6): w = ({svm.coef_[0][0]:.4f}, {svm.coef_[0][1]:.4f}), b = {svm.intercept_[0]:.4f}, gap {2 / np.linalg.norm(svm.coef_):.4f}, "
      f"support vectors {svm.support_.tolist()} with alpha {np.abs(svm.dual_coef_[0]).round(4).tolist()}")
```

Output:

```text
100 flowers (50 versicolor, 50 virginica); mean petal (4.906, 1.676)
     C     w (length, width)     bias  bias, centred  gap 2/|w|  support vectors  inside or on  wrong side  accuracy
   0.1       1.190,   0.952   -7.429          0.008      1.312               50            50           6      0.94
     1       2.183,   2.254  -14.415          0.072      0.637               24            23           5      0.95
    10       2.759,   4.827  -21.207          0.418      0.360               15            14           5      0.95

six flowers, hard margin (C = 1e6): w = (1.2941, 0.8235), b = -3.7882, gap 1.3038, support vectors [0, 3] with alpha [1.1765, 1.1765]
```

For the six flowers scikit-learn finds the closed form of the by-hand section (the two support vectors with equal $\alpha = 1.1765$), and for the 100 overlapping flowers the exact solution against which Program 2's Pegasos weights were compared.

---

## 5. Choosing C and the Features

| If | Do | Because |
| :--- | :--- | :--- |
| Features have different units | `StandardScaler` inside the pipeline, fitted on training rows | the margin and the solver depend on the scale (0.9754 against 0.9350 at $C = 1$) |
| You need a value for $C$ | Cross-validate a log-spaced grid (0.001 to 100) | accuracy peaked at $C = 0.1$ and fell on both sides |
| The data are separable and you want a hard margin | Use a very large $C$ and scale the features first | a hard margin has no solution on overlapping data |
| You need probabilities | `CalibratedClassifierCV` on held-out data, or logistic regression | the SVM returns scores; calibrated scores had log-loss 0.1071 against 0.0738 |
| The classes are not linearly separable even softly | A kernel (Module 08) or another model | a line cannot bend |
| The data are large | `LinearSVC` or an SGD-based solver | the kernel `SVC` fit time grows more than quadratically with the number of rows (scikit-learn's documentation) |

---

## 6. Exercises

### Exercise 1: Distance to the Line

A linear SVM has $w = (3, -4)$ and $b = 5$. How far from the line is the point $(2, 1)$, and on which side?

<details>
<summary>Show Model Answer</summary>

$w \cdot x + b = 6 - 4 + 5 = 7$, $\|w\| = 5$, so the distance is $7/5 = 1.40$, on the positive side (Drills program, exercise 1). The score 7 is not the distance: the distance is the score divided by $\|w\|$.

</details>

### Exercise 2: The Width of the Street

An SVM converges to $w = (0.6, 0.8)$. What is the distance from the line to an edge, and the width of the street? What would you do to $C$ if the training accuracy were 0.99 and the cross-validated accuracy 0.93?

<details>
<summary>Show Model Answer</summary>

$\|w\| = 1.0$, so the edge is $1/\|w\| = 1.0$ from the line and the street is $2/\|w\| = 2.0$ wide (Drills program, exercise 2). A large gap between training and validation accuracy suggests a $C$ that is too large (a narrow street fitted to the training rows: training accuracy 0.9965 and five-fold accuracy 0.9613 at $C = 100$ in Workflow 1), so try smaller values of $C$ in a cross-validated grid rather than assuming.

</details>

### Exercise 3: Hinge Loss in Three States

For $y = +1$ compute the hinge loss $\max(0, 1 - y f(x))$ and the slack $\xi$ at $f(x) = 2.5$, $1.0$ and $-0.8$.

<details>
<summary>Show Model Answer</summary>

0.0, 0.0 and 1.8 (Drills program, exercise 3). At 2.5 the point is beyond its edge; at 1.0 it is exactly on the edge (a support vector with no penalty); at $-0.8$ it is on the wrong side and costs $1.8 = 1 - (-0.8)$.

</details>

### Exercise 4: The Dual of the Six Flowers

For the six flowers only the two flowers (1.9, 0.4) in class $-1$ and (3.0, 1.1) in class $+1$ have $\alpha_i > 0$. Using $w = \sum \alpha_i y_i x_i$ and $\sum \alpha_i y_i = 0$, find the common $\alpha$ and check $w$ and $b$.

<details>
<summary>Show Model Answer</summary>

$\sum \alpha_i y_i = 0$ forces equal $\alpha$ for the two. Then $w = \alpha\,(p_+ - p_-)$, and $y\,f = 1$ at $p_+$ gives $\alpha\,\|p_+ - p_-\|^2 = 2$, so $\alpha = 2/1.7 = 1.1765$, $w = (1.2941, 0.8235)$ and $b = -3.788$, as in Program 1 and Workflow 4 (Drills program, exercise 4).

</details>

```python
"""The computed answers to the exercises. Standard library only."""
import math

# Exercise 1: distance from a point to the line w . x + b = 0.
w, b, x0 = (3.0, -4.0), 5.0, (2.0, 1.0)
f = w[0] * x0[0] + w[1] * x0[1] + b
print(f"exercise 1  w . x + b = {f:.1f}, |w| = {math.hypot(*w):.1f}, distance = {abs(f) / math.hypot(*w):.2f}, side: {'positive' if f > 0 else 'negative'}")

# Exercise 2: the street for a given w.
w = (0.6, 0.8)
print(f"exercise 2  |w| = {math.hypot(*w):.1f}, half-width 1/|w| = {1 / math.hypot(*w):.1f}, width 2/|w| = {2 / math.hypot(*w):.1f}")

# Exercise 3: hinge loss for y = +1.
for fx in (2.5, 1.0, -0.8):
    print(f"exercise 3  f(x) = {fx:+.1f}: y f(x) = {fx:+.1f}, hinge = slack = {max(0.0, 1 - fx):.1f}")

# Exercise 4: the two support vectors of the six-flower example, (1.9, 0.4) in class -1 and (3.0, 1.1) in class +1. The dual solution has w = alpha (p_plus - p_minus)
# with the same alpha for both and alpha = 2 / |p_plus - p_minus|^2.
pm, pp = (1.9, 0.4), (3.0, 1.1)
d2 = (pp[0] - pm[0]) ** 2 + (pp[1] - pm[1]) ** 2
alpha = 2 / d2
w = (alpha * (pp[0] - pm[0]), alpha * (pp[1] - pm[1]))
bias = 1 - (w[0] * pp[0] + w[1] * pp[1])
print(f"exercise 4  alpha = {alpha:.4f} for both; w = ({w[0]:.4f}, {w[1]:.4f}); b = {bias:.4f}; check y f at the two points: {-(w[0] * pm[0] + w[1] * pm[1] + bias):.4f}, {w[0] * pp[0] + w[1] * pp[1] + bias:.4f}; sum alpha_i y_i = 0")
```

Output:

```text
exercise 1  w . x + b = 7.0, |w| = 5.0, distance = 1.40, side: positive
exercise 2  |w| = 1.0, half-width 1/|w| = 1.0, width 2/|w| = 2.0
exercise 3  f(x) = +2.5: y f(x) = +2.5, hinge = slack = 0.0
exercise 3  f(x) = +1.0: y f(x) = +1.0, hinge = slack = 0.0
exercise 3  f(x) = -0.8: y f(x) = -0.8, hinge = slack = 1.8
exercise 4  alpha = 1.1765 for both; w = (1.2941, 0.8235); b = -3.7882; check y f at the two points: 1.0000, 1.0000; sum alpha_i y_i = 0
```

### Independent Challenge

Fit a linear SVM to the breast-cancer data with `class_weight="balanced"` and compare, over the same five folds as Workflow 1, its recall of the malignant class with the unweighted SVM at the same $C$. Report both numbers, the number of support vectors in each, and say whether the difference is larger than the spread across folds.

---

## 7. Common Mistakes and Troubleshooting

### Anti-Pattern 1: Fitting an SVM on Unscaled Features

```python
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

# WRONG: the margin and the solver follow the units of the features
SVC(kernel="linear", C=1).fit(X_train, y_train)

# RIGHT: a pipeline, so the scaler is fitted on the training rows only
make_pipeline(StandardScaler(), SVC(kernel="linear", C=1)).fit(X_train, y_train)
```

Symptom: lower accuracy (0.9350 against 0.9754), slow or unconverged fits.

### Anti-Pattern 2: Confusing $C$ With a Penalty Strength

In `SVC`, $C$ multiplies the violations: a small $C$ means more regularisation (wide street, many support vectors: 252 at $C = 0.001$) and a large $C$ means less (narrow street, few support vectors: 31 at $C = 100$). The old `C` of `LogisticRegression` pointed the same way, and scikit-learn 1.10 now spells the logistic strength `alpha = 1/C`, so `alpha` runs the other way: check which of the two you are turning.

### Anti-Pattern 3: Treating `decision_function` as a Probability or a Distance

It returns $w \cdot x + b$. Divide by $\|w\|$ for a distance (-13.45 became -4.39 for tumour 0); calibrate for a probability (Workflow 3).

### Anti-Pattern 4: Choosing $C$ on the Test Set

$C$ is a hyperparameter: pick it by cross-validation on the training rows, as in Workflow 1, where the five-fold accuracy peaked at 0.9772 for $C = 0.1$ and not at the $C$ with the best training accuracy.

### Anti-Pattern 5: Believing the Street Guarantees Generalisation

A wide street is a reason to expect a stable line, not a guarantee: the cross-validated accuracy in Workflow 1 fell from 0.9772 to 0.9385 as $C$ went down and the street widened from 1.35 to 5.63. Measure on rows you did not train on.

---

## 8. Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Your SVM has 4% of the rows as support vectors. What does that tell you?</strong></summary>

That the line is determined by a few rows (31 of 569, 5.4%, at $C = 100$) and that the street is narrow; it also means the model is sensitive to those rows. Check how much $w$ moves when one is deleted (22% to 31% in Workflow 2) and whether the cross-validated accuracy is as good as the training accuracy.

</details>

<details><summary><strong>Checkpoint 2: An SVM trained on raw measurements takes very long to fit and is worse than logistic regression. What do you try first?</strong></summary>

Standardise the features. On the breast-cancer data the solver stopped at its iteration limit for $C \ge 0.1$ and the accuracy was 0.9350 against 0.9754 at $C = 1$.

</details>

### Checkpoint Quiz

1. What is the width of the street, and what does the SVM minimise to make it widest?
2. Which training points are support vectors, and what happens to $w$ if you delete the others?
3. What does $C$ price, and what happens to the street and the support vectors as $C$ grows?
4. Write the hinge loss and its value for $y\,f(x) = 2$, $1$ and $-1$.
5. Why must the features be standardised?
6. How do you get probabilities from an SVM?

<details><summary>Answers</summary>

1. $2/\|w\|$; it minimises $\frac12\|w\|^2$ subject to $y_i(w \cdot x_i + b) \ge 1$ (with slack, plus $C \sum_i \xi_i$).
2. The points on an edge, inside the street or on the wrong side ($\alpha_i > 0$); deleting the others changes $w$ by $10^{-9}$ (Workflow 2).
3. The slack of points that violate the street; as $C$ grows the street narrows (5.63 to 0.096) and the support vectors become fewer (252 to 31).
4. $\max(0, 1 - z)$: 0, 0 and 2.
5. $\|w\|^2$ penalises all weights equally and the solver's progress depends on the scale, so units decide the answer: 0.9350 unscaled against 0.9754 scaled.
6. Calibrate the scores on held-out data (`CalibratedClassifierCV`) or use logistic regression: sigmoid calibration gave a log-loss of 0.1071 against 0.0738.

</details>

---

## 9. Interview Practice

> [!interview]
> Why do only some training points matter in an SVM, and how would you show it?

<details><summary>What a strong answer covers</summary>

- The dual solution $w = \sum_i \alpha_i y_i x_i$ has $\alpha_i > 0$ only for points on an edge, inside the street or on its wrong side (complementary slackness).
- Show it by refitting: keeping only the 40 support vectors of 569 changed $w$ by $1.5 \times 10^{-9}$; deleting one support vector changed it by 22% to 31%.
- Say what it means in practice: sensitivity to the few rows that are support vectors, and a prediction cost that grows with their number.

</details>

> [!interview]
> How do you choose $C$, and what happens at the extremes?

<details><summary>What a strong answer covers</summary>

- Cross-validate a log-spaced grid on standardised features; report the training and the validation scores.
- Small $C$: wide street, many support vectors, underfitting (252 support vectors and 0.9438 training accuracy at $C = 0.001$). Large $C$: narrow street, few support vectors, a fit to the noise (0.9965 training accuracy and 0.9613 validation at $C = 100$).
- Mention the hard margin as the limit of large $C$, which exists only for separable data.

</details>

> [!interview]
> Compare a linear SVM with logistic regression.

<details><summary>What a strong answer covers</summary>

- Same linear form, different loss: hinge (exactly zero beyond the edge) against logistic (positive everywhere); so only some rows enter the SVM's solution.
- Measured on the breast-cancer data: 0.9754 against 0.9789 accuracy, and log-loss 0.1071 (calibrated SVM) against 0.0738.
- Choose logistic regression when you need probabilities, an SVM when you want a margin or a kernel.

</details>

---

## Further Reading and Sources

- [Cortes and Vapnik, "Support-vector networks" (Machine Learning 20, 1995)](https://link.springer.com/article/10.1007/BF00994018) — the soft-margin SVM; the abstract is quoted above.
- [Shalev-Shwartz, Singer and Srebro, "Pegasos: Primal Estimated sub-GrAdient SOlver for SVM" (ICML 2007)](https://www.cs.huji.ac.il/~shais/papers/ShalevSiSr07.pdf) — the algorithm of Program 2.
- [scikit-learn: support vector machines](https://scikit-learn.org/stable/modules/svm.html) — `SVC`, `LinearSVC`, the dual coefficients and the mathematical formulation.
- [scikit-learn: probability calibration](https://scikit-learn.org/stable/modules/calibration.html) — `CalibratedClassifierCV` for SVM scores.
- [UCI: Breast Cancer Wisconsin (Diagnostic)](https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic) — the data of Section 3 and its description.

## Cheat Sheet

> [!cheatsheet] Support vector machines
> ### The moves
> - `make_pipeline(StandardScaler(), SVC(kernel="linear", C=1))`: scaler fitted on the training rows only.
> - `svm.support_`, `svm.dual_coef_` ($\alpha_i y_i$), `svm.coef_` ($w$), `svm.intercept_` ($b$): street width `2 / np.linalg.norm(svm.coef_)`.
> - `svm.decision_function(X)` is $w \cdot x + b$; divide by $\|w\|$ for a distance.
> - Probabilities: `CalibratedClassifierCV(SVC(...), method="sigmoid", cv=3)`.
> - Pegasos step: $w \leftarrow (1 - \eta\lambda) w + \eta\, y x$ if $y f(x) < 1$ else only the shrink; $\eta = 1/(\lambda t)$.
>
> ### Decide
> - Features in different units: standardise first.
> - $C$ from a cross-validated log grid (0.001 to 100); small $C$ is a wide street, large $C$ a narrow one.
> - Need probabilities: calibrate, or use logistic regression.
> - Not separable by a line: kernel (Module 08).
>
> ### Numbers worth remembering
> - Breast cancer, $C = 1$, standardised: 40 support vectors of 569 (7.0%), street 0.6521.
> - $C$ from 0.001 to 100: street 5.63 to 0.096, support vectors 252 to 31, five-fold accuracy peak 0.9772 at $C = 0.1$.
> - Unscaled at $C = 1$: 0.9350 against 0.9754 scaled; the solver stops at 200,000 iterations for $C \ge 0.1$.
> - Delete the 529 other rows: $w$ changes by $1.5 \times 10^{-9}$; delete one support vector: 22% or 31%.
> - Six flowers: street 1.3038, two support vectors, $\alpha = 1.1765$; perceptron's nearest flower 0.3506 against 0.6519.
>
> ### Traps
> - Unscaled features: low accuracy and unconverged fits.
> - `decision_function` is not a distance (-13.45 against -4.39) and not a probability.
> - `SVC`'s $C$ prices violations (small $C$ = more regularisation); `LogisticRegression` now takes `alpha = 1/C`: they run in opposite directions.
> - A wide street does not guarantee generalisation: measure on held-out rows.
>
> ### Before you ship
> - [ ] The scaler is inside the pipeline.
> - [ ] $C$ was chosen by cross-validation, not on the test rows.
> - [ ] Probabilities, if used, were calibrated on held-out data.
> - [ ] The number of support vectors is known (prediction cost and sensitivity).

## Next

Continue to **[Module 08: The Kernel Trick and RBF SVMs](../08-the-kernel-trick-and-rbf-svms/README.md)**, where the dot products of the dual are replaced by a kernel so the street can bend.
