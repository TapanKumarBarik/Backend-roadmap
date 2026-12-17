# Module 02: Eigenvalues, Eigenvectors, and Singular Value Decomposition (SVD)

> **Prerequisites:** [Track 02, Module 01: Norms, Dot Products, Projections, and Cosine Similarity](../01-norms-dot-products-and-cosine-similarity/README.md) and [Module 00: Vectors, Matrices, and Linear Transformations](../00-vectors-matrices-and-linear-transformations/README.md). Matrix products, norms, projections.  
> **Estimated Time:** 110-130 minutes with the lab and the programs  
> **Target Audience:** Engineers and practitioners who use PCA, low-rank models, recommenders or least squares, and want to know which decomposition to call and why

> [!TIP]
> **The Golden Rule of SVD:** Every matrix is a rotation, then a stretch along its **singular values**, then another rotation: $A = U \Sigma V^\top$. The few largest singular values carry most of the matrix, and the **Eckart-Young theorem** says that keeping the top $k$ gives the closest possible rank-$k$ copy. So compute PCA and least squares from the SVD of the data matrix, not from $X^\top X$: forming $X^\top X$ **squares the condition number** (on Longley's data, 4.86e9 became 2.38e19), and the answers lose digits for it.

---

## Why This Matters

In 1998 Sergey Brin and Lawrence Page described Google's ranking in "The Anatomy of a Large-Scale Hypertextual Web Search Engine". Their PageRank, they wrote, "can be calculated using a simple iterative algorithm, and corresponds to the principal eigenvector of the normalized link matrix of the Web", and "a PageRank for 26 million Web pages can be computed in a few hours on a medium size workstation". One of the best-known products ever built was, at its core, one eigenvector and the loop you will run in the build-up below.

The same two decompositions sit under much of the rest of this course. PCA is an eigendecomposition of a covariance matrix. A recommender that fills in a user-by-item table with a few hidden factors is a truncated SVD. Low-Rank Adaptation (LoRA) fine-tunes a large model by training two thin matrices instead of a huge one: Hu et al. (2021) report that, compared with fine-tuning GPT-3 175B with Adam, it can reduce the number of trainable parameters by 10,000 times and the GPU memory requirement by 3 times. And least squares, the engine of linear models, is best solved with an SVD.

This module builds the idea from two numbers and two directions of the iris petals, runs it by hand and by power iteration, then lets the library do it, and measures the one numerical lesson that matters in practice.

---

## Build It Up: From Two Petal Measurements to the Whole Decomposition

### By Hand: Two Numbers and Two Directions

Real data: Fisher's iris measurements (1936), the 150 flowers of the UCI repository's iris data set as bundled with scikit-learn. Take the petal length and the petal width in cm. Their **covariance matrix** (variances on the diagonal, how the two vary together off it), to three decimals, is

$$C = \begin{bmatrix} 3.116 & 1.296 \\ 1.296 & 0.581 \end{bmatrix}$$

An **eigenvector** of $C$ is a direction that $C$ only stretches, $C\mathbf{v} = \lambda\mathbf{v}$, and $\lambda$ is the **eigenvalue**, the stretch factor. For a covariance matrix the eigenvectors are the directions of the data's spread and the eigenvalues are the variances along them.

1. Find the eigenvalues from the characteristic equation $\lambda^2 - (\text{trace})\,\lambda + \det = 0$.
2. Find the unit eigenvector of the larger eigenvalue.
3. What share of the total variance (the trace) does the larger eigenvalue carry?

**Pause here.** On paper, before you open the answer.

<details><summary>Check your answer</summary>

1. The trace is $3.116 + 0.581 = 3.697$ and the determinant is $3.116 \cdot 0.581 - 1.296^2 = 0.1308$. The equation $\lambda^2 - 3.697\lambda + 0.1308 = 0$ gives $\lambda = 1.8485 \pm \sqrt{3.4170 - 0.1308} = 1.8485 \pm 1.8128$, so $\lambda_1 \approx 3.661$ and $\lambda_2 \approx 0.036$. (The small one is sensitive to the rounding of $C$: with more decimals the program below gets 0.0360.)
2. $(C - \lambda_1 I)\mathbf{v} = \mathbf{0}$ gives $(3.116 - 3.661)x + 1.296y = 0$, so $y = 0.42x$ and the unit vector is about $(0.92, 0.39)$: mostly along the petal length, tilted up toward the width.
3. $3.661 / 3.697 = 0.990$. Two petal measurements, but 99% of their variation is along **one** direction: they are nearly one number.

</details>

### The Slow Way: Keep Multiplying

For a 4 by 4 matrix the characteristic equation is a quartic, and for larger ones no formula exists, so there is a different way to find the biggest eigenvector: start with any vector, multiply by the matrix, rescale to length 1, and repeat. The stretch along the biggest eigenvector is the largest, so repeated multiplication turns any starting vector towards it. This is **power iteration**. For the next eigenvector, subtract the part already found ($C - \lambda_1\mathbf{v}_1\mathbf{v}_1^\top$, called deflation) and iterate again. Each step costs one matrix-vector product.

### One Change at a Time: Let the Library Do All of It

The one change: one call returns every eigenpair, and, better, the SVD of the centred data matrix gives the same directions without ever forming the covariance matrix. Both are shown after the loop. The loop itself uses the standard library only, so you can run it here: the 2 by 2 petal matrix by the quadratic formula, then the 4 by 4 covariance matrix of all four measurements by power iteration and deflation.

```python
"""Eigenvalues by hand and by power iteration, on real data. The 150 irises of Fisher (1936), as in the UCI repository and scikit-learn: (sepal length, sepal width,
petal length, petal width) in cm. First the 2 by 2 covariance matrix of the two petal measurements, solved with the quadratic formula; then the 4 by 4 covariance matrix of
all four, with power iteration and deflation. Standard library only."""
import math

FLOWERS = [
    (5.1, 3.5, 1.4, 0.2), (4.9, 3.0, 1.4, 0.2), (4.7, 3.2, 1.3, 0.2), (4.6, 3.1, 1.5, 0.2), (5.0, 3.6, 1.4, 0.2), (5.4, 3.9, 1.7, 0.4), (4.6, 3.4, 1.4,
    0.3), (5.0, 3.4, 1.5, 0.2), (4.4, 2.9, 1.4, 0.2), (4.9, 3.1, 1.5, 0.1), (5.4, 3.7, 1.5, 0.2), (4.8, 3.4, 1.6, 0.2), (4.8, 3.0, 1.4, 0.1), (4.3, 3.0,
    1.1, 0.1), (5.8, 4.0, 1.2, 0.2), (5.7, 4.4, 1.5, 0.4), (5.4, 3.9, 1.3, 0.4), (5.1, 3.5, 1.4, 0.3), (5.7, 3.8, 1.7, 0.3), (5.1, 3.8, 1.5, 0.3), (5.4,
    3.4, 1.7, 0.2), (5.1, 3.7, 1.5, 0.4), (4.6, 3.6, 1.0, 0.2), (5.1, 3.3, 1.7, 0.5), (4.8, 3.4, 1.9, 0.2), (5.0, 3.0, 1.6, 0.2), (5.0, 3.4, 1.6, 0.4),
    (5.2, 3.5, 1.5, 0.2), (5.2, 3.4, 1.4, 0.2), (4.7, 3.2, 1.6, 0.2), (4.8, 3.1, 1.6, 0.2), (5.4, 3.4, 1.5, 0.4), (5.2, 4.1, 1.5, 0.1), (5.5, 4.2, 1.4,
    0.2), (4.9, 3.1, 1.5, 0.2), (5.0, 3.2, 1.2, 0.2), (5.5, 3.5, 1.3, 0.2), (4.9, 3.6, 1.4, 0.1), (4.4, 3.0, 1.3, 0.2), (5.1, 3.4, 1.5, 0.2), (5.0, 3.5,
    1.3, 0.3), (4.5, 2.3, 1.3, 0.3), (4.4, 3.2, 1.3, 0.2), (5.0, 3.5, 1.6, 0.6), (5.1, 3.8, 1.9, 0.4), (4.8, 3.0, 1.4, 0.3), (5.1, 3.8, 1.6, 0.2), (4.6,
    3.2, 1.4, 0.2), (5.3, 3.7, 1.5, 0.2), (5.0, 3.3, 1.4, 0.2), (7.0, 3.2, 4.7, 1.4), (6.4, 3.2, 4.5, 1.5), (6.9, 3.1, 4.9, 1.5), (5.5, 2.3, 4.0, 1.3),
    (6.5, 2.8, 4.6, 1.5), (5.7, 2.8, 4.5, 1.3), (6.3, 3.3, 4.7, 1.6), (4.9, 2.4, 3.3, 1.0), (6.6, 2.9, 4.6, 1.3), (5.2, 2.7, 3.9, 1.4), (5.0, 2.0, 3.5,
    1.0), (5.9, 3.0, 4.2, 1.5), (6.0, 2.2, 4.0, 1.0), (6.1, 2.9, 4.7, 1.4), (5.6, 2.9, 3.6, 1.3), (6.7, 3.1, 4.4, 1.4), (5.6, 3.0, 4.5, 1.5), (5.8, 2.7,
    4.1, 1.0), (6.2, 2.2, 4.5, 1.5), (5.6, 2.5, 3.9, 1.1), (5.9, 3.2, 4.8, 1.8), (6.1, 2.8, 4.0, 1.3), (6.3, 2.5, 4.9, 1.5), (6.1, 2.8, 4.7, 1.2), (6.4,
    2.9, 4.3, 1.3), (6.6, 3.0, 4.4, 1.4), (6.8, 2.8, 4.8, 1.4), (6.7, 3.0, 5.0, 1.7), (6.0, 2.9, 4.5, 1.5), (5.7, 2.6, 3.5, 1.0), (5.5, 2.4, 3.8, 1.1),
    (5.5, 2.4, 3.7, 1.0), (5.8, 2.7, 3.9, 1.2), (6.0, 2.7, 5.1, 1.6), (5.4, 3.0, 4.5, 1.5), (6.0, 3.4, 4.5, 1.6), (6.7, 3.1, 4.7, 1.5), (6.3, 2.3, 4.4,
    1.3), (5.6, 3.0, 4.1, 1.3), (5.5, 2.5, 4.0, 1.3), (5.5, 2.6, 4.4, 1.2), (6.1, 3.0, 4.6, 1.4), (5.8, 2.6, 4.0, 1.2), (5.0, 2.3, 3.3, 1.0), (5.6, 2.7,
    4.2, 1.3), (5.7, 3.0, 4.2, 1.2), (5.7, 2.9, 4.2, 1.3), (6.2, 2.9, 4.3, 1.3), (5.1, 2.5, 3.0, 1.1), (5.7, 2.8, 4.1, 1.3), (6.3, 3.3, 6.0, 2.5), (5.8,
    2.7, 5.1, 1.9), (7.1, 3.0, 5.9, 2.1), (6.3, 2.9, 5.6, 1.8), (6.5, 3.0, 5.8, 2.2), (7.6, 3.0, 6.6, 2.1), (4.9, 2.5, 4.5, 1.7), (7.3, 2.9, 6.3, 1.8),
    (6.7, 2.5, 5.8, 1.8), (7.2, 3.6, 6.1, 2.5), (6.5, 3.2, 5.1, 2.0), (6.4, 2.7, 5.3, 1.9), (6.8, 3.0, 5.5, 2.1), (5.7, 2.5, 5.0, 2.0), (5.8, 2.8, 5.1,
    2.4), (6.4, 3.2, 5.3, 2.3), (6.5, 3.0, 5.5, 1.8), (7.7, 3.8, 6.7, 2.2), (7.7, 2.6, 6.9, 2.3), (6.0, 2.2, 5.0, 1.5), (6.9, 3.2, 5.7, 2.3), (5.6, 2.8,
    4.9, 2.0), (7.7, 2.8, 6.7, 2.0), (6.3, 2.7, 4.9, 1.8), (6.7, 3.3, 5.7, 2.1), (7.2, 3.2, 6.0, 1.8), (6.2, 2.8, 4.8, 1.8), (6.1, 3.0, 4.9, 1.8), (6.4,
    2.8, 5.6, 2.1), (7.2, 3.0, 5.8, 1.6), (7.4, 2.8, 6.1, 1.9), (7.9, 3.8, 6.4, 2.0), (6.4, 2.8, 5.6, 2.2), (6.3, 2.8, 5.1, 1.5), (6.1, 2.6, 5.6, 1.4),
    (7.7, 3.0, 6.1, 2.3), (6.3, 3.4, 5.6, 2.4), (6.4, 3.1, 5.5, 1.8), (6.0, 3.0, 4.8, 1.8), (6.9, 3.1, 5.4, 2.1), (6.7, 3.1, 5.6, 2.4), (6.9, 3.1, 5.1,
    2.3), (5.8, 2.7, 5.1, 1.9), (6.8, 3.2, 5.9, 2.3), (6.7, 3.3, 5.7, 2.5), (6.7, 3.0, 5.2, 2.3), (6.3, 2.5, 5.0, 1.9), (6.5, 3.0, 5.2, 2.0), (6.2, 3.4,
    5.4, 2.3), (5.9, 3.0, 5.1, 1.8)
]
N = len(FLOWERS)


def covariance(cols):
    means = [sum(f[c] for f in FLOWERS) / N for c in cols]
    return [[sum((f[a] - means[i]) * (f[b] - means[j]) for f in FLOWERS) / (N - 1) for j, b in enumerate(cols)] for i, a in enumerate(cols)]


print("== the petals: a 2 by 2 covariance matrix, by the quadratic formula ==")
C2 = covariance([2, 3])
print(f"  covariance of (petal length, petal width) = [[{C2[0][0]:.4f}, {C2[0][1]:.4f}], [{C2[1][0]:.4f}, {C2[1][1]:.4f}]]")
trace = C2[0][0] + C2[1][1]
det = C2[0][0] * C2[1][1] - C2[0][1] ** 2
root = math.sqrt(trace * trace / 4 - det)
lam1, lam2 = trace / 2 + root, trace / 2 - root
print(f"  trace {trace:.4f}, determinant {det:.4f}; eigenvalues {lam1:.4f} and {lam2:.4f}")
print(f"  the larger one carries {lam1 / (lam1 + lam2):.4f} of the total variance")
vec = [C2[0][1], lam1 - C2[0][0]]
norm = math.hypot(*vec)
print(f"  its eigenvector (unit length): ({vec[0] / norm:.4f}, {vec[1] / norm:.4f})")

print("== all four measurements: power iteration ==")
C = covariance([0, 1, 2, 3])
for row in C:
    print("  [" + ", ".join(f"{v:7.4f}" for v in row) + "]")


def matvec(M, v):
    return [sum(M[i][j] * v[j] for j in range(len(v))) for i in range(len(M))]


def power_iteration(M, tol=1e-12, show=0):
    v = [0.5, 0.5, 0.5, 0.5]
    lam, products = 0.0, 0
    for step in range(1, 10000):
        w = matvec(M, v)
        products += 1
        new = sum(a * b for a, b in zip(v, w))
        n = math.hypot(*w)
        v = [t / n for t in w]
        if step <= show:
            print(f"    step {step}: eigenvalue estimate {new:.6f}")
        if abs(new - lam) < tol:
            return new, v, step, products
        lam = new
    raise RuntimeError("no convergence")


lam1, v1, steps1, _ = power_iteration(C, show=5)
print(f"  largest eigenvalue {lam1:.4f} after {steps1} steps (change below 1e-12); share of the variance {lam1 / sum(C[i][i] for i in range(4)):.4f}")
print(f"  its direction: ({', '.join(f'{t:.4f}' for t in v1)})")
D = [[C[i][j] - lam1 * v1[i] * v1[j] for j in range(4)] for i in range(4)]
lam2, v2, steps2, _ = power_iteration(D)
print(f"  deflate (subtract lambda * v v^T) and iterate again: second eigenvalue {lam2:.4f} after {steps2} steps, share {lam2 / sum(C[i][i] for i in range(4)):.4f}")
print(f"  the two directions are perpendicular: dot product {sum(a * b for a, b in zip(v1, v2)):.1e}")
```

Observed output:

```text
== the petals: a 2 by 2 covariance matrix, by the quadratic formula ==
  covariance of (petal length, petal width) = [[3.1163, 1.2956], [1.2956, 0.5810]]
  trace 3.6973, determinant 0.1320; eigenvalues 3.6612 and 0.0360
  the larger one carries 0.9903 of the total variance
  its eigenvector (unit length): (0.9218, 0.3877)
== all four measurements: power iteration ==
  [ 0.6857, -0.0424,  1.2743,  0.5163]
  [-0.0424,  0.1900, -0.3297, -0.1216]
  [ 1.2743, -0.3297,  3.1163,  1.2956]
  [ 0.5163, -0.1216,  1.2956,  0.5810]
    step 1: eigenvalue estimate 2.439472
    step 2: eigenvalue estimate 4.220355
    step 3: eigenvalue estimate 4.228216
    step 4: eigenvalue estimate 4.228242
    step 5: eigenvalue estimate 4.228242
  largest eigenvalue 4.2282 after 7 steps (change below 1e-12); share of the variance 0.9246
  its direction: (0.3614, -0.0845, 0.8567, 0.3583)
  deflate (subtract lambda * v v^T) and iterate again: second eigenvalue 0.2427 after 13 steps, share 0.0531
  the two directions are perpendicular: dot product -2.6e-08
```

What to notice: the program's eigenvalues for the petals (3.6612 and 0.0360) are the hand answer. Power iteration settled on 4.2282 in 7 steps and, after deflation, found the second eigenvalue 0.2427 in 13: the largest direction carries 0.9246 of the variance of all four measurements, the second 0.0531, and the two directions are perpendicular (dot product -2.6e-08, zero up to the 1e-12 stopping rule).

![Scatter of the centred iris petal length and width with the covariance ellipse and its two eigenvectors: a long amber arrow along the data, and a short red arrow perpendicular to it.](images/petal-eigenvectors.svg)

*The eigenvectors of the petal covariance matrix, drawn from the origin of the centred data at one standard deviation. The long arrow is the direction of the biggest spread (eigenvalue 3.6612), the short one the leftover (0.0360).*

Now the finished code. With NumPy, `eigh` gives all eigenpairs of a symmetric matrix, `svd` factors the centred data, and the two agree. The program also checks the Eckart-Young theorem on the iris data and then decomposes the 1,797 handwritten digits of scikit-learn (the UCI optical recognition set) as a 1,797 by 64 matrix. It was run locally with NumPy 2.5 and scikit-learn 1.10, so the lesson shows what it printed.

```python
"""Eigendecomposition, SVD and low-rank approximation with NumPy, on real data. Part 1: iris, the eigenvalues of the covariance matrix and the singular values of the
centred data, which are the same numbers. Part 2: the Eckart-Young theorem, checked on iris. Part 3: the 1,797 handwritten digits (8 by 8 pixels, UCI optical recognition
set via scikit-learn) as a 1,797 by 64 matrix: how many singular values hold how much of it, and what a rank-k copy costs in numbers stored."""
import numpy as np
from sklearn.datasets import load_digits, load_iris

X = load_iris().data
Xc = X - X.mean(axis=0)
n = len(Xc)
C = Xc.T @ Xc / (n - 1)

print("== iris: eigh of the covariance matrix against svd of the centred data ==")
vals, vecs = np.linalg.eigh(C)
vals, vecs = vals[::-1], vecs[:, ::-1]
U, s, Vt = np.linalg.svd(Xc, full_matrices=False)
print(f"eigenvalues of C:         {vals.round(4)}")
print(f"singular values squared / (n - 1): {(s ** 2 / (n - 1)).round(4)}")
print(f"largest difference {np.abs(vals - s ** 2 / (n - 1)).max():.1e}")
print(f"right singular vectors = eigenvectors (up to sign): {all(np.allclose(np.abs(vecs[:, i]), np.abs(Vt[i])) for i in range(4))}")
print(f"first principal direction: {Vt[0].round(4)}")
print(f"share of variance in each direction: {(vals / vals.sum()).round(4)}; cumulative {np.cumsum(vals / vals.sum()).round(4)}")

print("== Eckart-Young on iris: the squared error of the best rank-k copy is the sum of the discarded sigma^2 ==")
print(f"{'k':>2}{'squared error':>16}{'sum of discarded sigma^2':>28}")
for k in (1, 2, 3):
    Xk = (U[:, :k] * s[:k]) @ Vt[:k]
    print(f"{k:>2}{((Xc - Xk) ** 2).sum():>16.4f}{(s[k:] ** 2).sum():>28.4f}")
rng = np.random.default_rng(0)
Q, _ = np.linalg.qr(rng.normal(size=(4, 1)))
other = (Xc @ Q) @ Q.T
print(f"a random rank-1 projection instead: squared error {((Xc - other) ** 2).sum():.4f} (the best rank-1 had {(s[1:] ** 2).sum():.4f})")

print("== digits as a 1,797 by 64 matrix ==")
D = load_digits().data
Dc = D - D.mean(axis=0)
Ud, sd, Vtd = np.linalg.svd(Dc, full_matrices=False)
energy = np.cumsum(sd ** 2) / (sd ** 2).sum()
print("singular values, first 10: " + " ".join(f"{v:.1f}" for v in sd[:10]))
print(f"{'k':>4}{'cumulative energy':>20}")
for k in (1, 2, 5, 10, 20, 30, 40, 64):
    print(f"{k:>4}{energy[k - 1]:>20.4f}")
for target in (0.90, 0.95, 0.99):
    print(f"smallest k with at least {target:.0%} of the energy: {int(np.searchsorted(energy, target) + 1)}")
for k in (10, 20, 30):
    full = D.size
    stored = k * (D.shape[0] + D.shape[1] + 1)
    print(f"rank {k}: stores {stored:,} numbers instead of {full:,} ({stored / full:.1%}); relative error {np.sqrt(1 - energy[k - 1]):.4f}")
print(f"the smallest singular values: {sd[-3:].round(3)}; pixels that never change (always 0): {int((D.max(axis=0) == 0).sum())}")
print(f"rank of the centred matrix: {np.linalg.matrix_rank(Dc)}")
```

Observed output:

```text
== iris: eigh of the covariance matrix against svd of the centred data ==
eigenvalues of C:         [4.2282 0.2427 0.0782 0.0238]
singular values squared / (n - 1): [4.2282 0.2427 0.0782 0.0238]
largest difference 3.3e-16
right singular vectors = eigenvectors (up to sign): True
first principal direction: [ 0.3614 -0.0845  0.8567  0.3583]
share of variance in each direction: [0.9246 0.0531 0.0171 0.0052]; cumulative [0.9246 0.9777 0.9948 1.    ]
== Eckart-Young on iris: the squared error of the best rank-k copy is the sum of the discarded sigma^2 ==
 k   squared error    sum of discarded sigma^2
 1         51.3626                     51.3626
 2         15.2046                     15.2046
 3          3.5514                      3.5514
a random rank-1 projection instead: squared error 106.8424 (the best rank-1 had 51.3626)
== digits as a 1,797 by 64 matrix ==
singular values, first 10: 567.0 542.3 504.6 426.1 353.3 325.8 305.3 281.2 269.1 257.8
   k   cumulative energy
   1              0.1489
   2              0.2851
   5              0.5450
  10              0.7382
  20              0.8943
  30              0.9591
  40              0.9882
  64              1.0000
smallest k with at least 90% of the energy: 21
smallest k with at least 95% of the energy: 29
smallest k with at least 99% of the energy: 41
rank 10: stores 18,620 numbers instead of 115,008 (16.2%); relative error 0.5116
rank 20: stores 37,240 numbers instead of 115,008 (32.4%); relative error 0.3251
rank 30: stores 55,860 numbers instead of 115,008 (48.6%); relative error 0.2023
the smallest singular values: [0. 0. 0.]; pixels that never change (always 0): 3
rank of the centred matrix: 61
```

![Bars of the 64 singular values of the centred digits matrix and a line of cumulative energy reaching 90 percent at 21 directions, 95 percent at 29 and 99 percent at 41.](images/digits-scree.svg)

*How much of the digit images each direction holds. The singular values fall slowly: 21 of 64 directions are needed for 90% of the energy, so these images are far from low-rank.*

### Try It: Rebuild a Digit From a Few Terms

A real digit image is an 8 by 8 matrix, so it has 8 singular values. Pick a digit and the number of terms $k$ to keep, and watch the copy, the share of the image kept, the error and the storage.

<!-- play: m2-svd-rank-lab -->

Things to try:

- Choose the 8 and move $k$ from 1 to 6. At which $k$ does the copy look like the original, and what does the error read? Compare with the table in Workflow 2.
- Pick the 1. How many terms does it need? An image of a single stroke is close to a rank-1 matrix, so the first term should keep most of it.
- Look at the "numbers stored" cell. For which $k$ is the copy smaller than the 64 numbers of the image itself, and what does that say about using low rank on small matrices?

---

## 1. Architectural Mental Model: Eigenvectors, Singular Vectors and What Each Is For

| | Eigendecomposition | Singular value decomposition |
| :--- | :--- | :--- |
| Applies to | square matrices (symmetric ones behave best) | every matrix, any shape |
| Form | $A = Q\Lambda Q^{-1}$; for symmetric $A$, $Q\Lambda Q^\top$ | $A = U\Sigma V^\top$ with $U$, $V$ having orthonormal columns |
| The numbers | eigenvalues $\lambda$ (can be negative or complex) | singular values $\sigma \ge 0$, in falling order |
| The directions | one set, $A\mathbf{v} = \lambda\mathbf{v}$ | two sets: $A\mathbf{v}_i = \sigma_i \mathbf{u}_i$ |
| Typical use | covariance matrices, graphs, stability of iterations | PCA, low-rank copies, least squares, pseudo-inverse |

### Eigenvectors and the Spectral Theorem

An eigenpair satisfies $A\mathbf{v} = \lambda\mathbf{v}$, so $\lambda$ solves $\det(A - \lambda I) = 0$. For a **symmetric** real matrix (a covariance matrix is one) two facts make life simple:

- **The eigenvalues are real.** If $A\mathbf{v} = \lambda\mathbf{v}$ then $\bar{\mathbf{v}}^\top A\mathbf{v} = \lambda\,\bar{\mathbf{v}}^\top\mathbf{v}$; the left side equals its own complex conjugate when $A$ is real and symmetric, so $\lambda$ is real.
- **Eigenvectors of different eigenvalues are perpendicular.** If $A\mathbf{v} = \lambda\mathbf{v}$ and $A\mathbf{w} = \mu\mathbf{w}$ with $\lambda \ne \mu$, then $\lambda\,\mathbf{w}^\top\mathbf{v} = \mathbf{w}^\top A\mathbf{v} = (A\mathbf{w})^\top\mathbf{v} = \mu\,\mathbf{w}^\top\mathbf{v}$, so $\mathbf{w}^\top\mathbf{v} = 0$.

Together (the **spectral theorem**): $A = Q\Lambda Q^\top$ with $Q$ orthogonal. A covariance matrix is also **positive semi-definite**: $\mathbf{x}^\top C\mathbf{x}$ is the variance of the data projected on $\mathbf{x}$ (for unit $\mathbf{x}$), which cannot be negative, so every eigenvalue is at least 0.

### Singular Values and the SVD

For any $m \times n$ matrix $A$, the matrix $A^\top A$ is symmetric and positive semi-definite, so $A^\top A = V\Lambda V^\top$ with eigenvalues $\lambda_i = \sigma_i^2 \ge 0$. The singular values are their square roots, and the left vectors are $\mathbf{u}_i = A\mathbf{v}_i/\sigma_i$:

$$A = U\Sigma V^\top = \sum_i \sigma_i\,\mathbf{u}_i\mathbf{v}_i^\top$$

Read it as a sum of rank-1 pieces ordered by size. The program of the build-up showed the link: the eigenvalues of the iris covariance matrix, 4.2282, 0.2427, 0.0782 and 0.0238, equal the squared singular values of the centred data divided by $n - 1$ (largest difference 3.3e-16), and the right singular vectors are the eigenvectors up to sign. Signs are not fixed: $(\mathbf{u}_i, \mathbf{v}_i)$ and $(-\mathbf{u}_i, -\mathbf{v}_i)$ give the same matrix, so two libraries can return opposite signs for the same component, and a test should compare absolute values or the products.

### Eckart-Young: The Best Low-Rank Copy

**Theorem (Eckart and Young, 1936; Mirsky).** Of all matrices of rank at most $k$, the closest to $A$ in the Frobenius norm (and in the spectral norm) is $A_k = \sum_{i \le k}\sigma_i\mathbf{u}_i\mathbf{v}_i^\top$, and the squared Frobenius error is $\sum_{i > k}\sigma_i^2$.

The program checked the error formula on the iris data: the squared error of the best rank-1, 2 and 3 copies was 51.3626, 15.2046 and 3.5514, exactly the sums of the discarded $\sigma_i^2$; a random rank-1 projection scored 106.8424. Storage is the other half: a rank-$k$ copy of an $m \times n$ matrix keeps $k(m + n + 1)$ numbers instead of $mn$, which is a saving only when $k < mn/(m + n + 1)$. For the 1,797 by 64 digits matrix rank 10 stores 18,620 numbers instead of 115,008 (16.2%) at a relative error of 0.5116, and rank 30 stores 48.6% at an error of 0.2023.

### PCA Is the SVD of Centred Data

Centre each column of the data matrix $X$ ($n$ rows) and take $X_c = U\Sigma V^\top$. The rows of $V^\top$ are the **principal directions**, the squared singular values over $n - 1$ are the variances along them, and the coordinates of the data in the new axes are $X_c V = U\Sigma$. Keeping the first $k$ is the best $k$-dimensional copy of the centred data (Eckart-Young), so PCA is not a separate trick: it is a low-rank approximation of the centred table.

### Conditioning: Why Not to Form $X^\top X$

The **condition number** of a matrix is the ratio of its largest to its smallest singular value, $\kappa(X) = \sigma_{\max}/\sigma_{\min}$. It bounds how much a relative error in the input can be amplified in the answer of a linear system or least-squares problem. Forming $X^\top X$ has singular values $\sigma_i^2$, so $\kappa(X^\top X) = \kappa(X)^2$. Workflow 1 measures what that costs.

A condition number is a **worst-case bound**, not a forecast of how many digits are lost: the product $\kappa\,\varepsilon$ (with $\varepsilon \approx 1.1 \times 10^{-16}$ in double precision) can be far larger than 1 while the computed answer is still good to several digits. Use it as a warning, then measure.

---

## 2. Systematic Reference and Comparison Grids

### Which Call

| Need | Call | Note |
| :--- | :--- | :--- |
| Eigenpairs of a symmetric matrix (covariance) | `np.linalg.eigh(C)` | ascending order; real results guaranteed |
| Eigenpairs of a general square matrix | `np.linalg.eig(A)` | may return complex numbers |
| SVD of any matrix | `np.linalg.svd(A, full_matrices=False)` | the thin form: `U` is `(m, k)`, `s` has `k = min(m, n)` entries |
| Only the singular values | `np.linalg.svd(A, compute_uv=False)` | cheaper; also gives the condition number |
| PCA | `sklearn.decomposition.PCA(n_components=k)` | centres the data and uses an SVD |
| Least squares | `np.linalg.lstsq(X, y, rcond=None)` | SVD-based; never `inv(X.T @ X)` |
| A rank-$k$ copy | `(U[:, :k] * s[:k]) @ Vt[:k]` | the sum of the first $k$ rank-1 terms |
| Rank | `np.linalg.matrix_rank(A)` | counts singular values above a tolerance |

### The Cost of a Rank-$k$ Copy

| Matrix | Full | Rank $k$ | Saves when |
| :--- | ---: | ---: | :--- |
| $m \times n$ | $mn$ numbers | $k(m + n + 1)$ | $k < mn/(m + n + 1)$ |
| 8 by 8 image | 64 | $17k$ | $k \le 3$ |
| 1,797 by 64 digits | 115,008 | $1{,}862k$ | $k \le 61$ |

---

## 3. Real Case Studies

### PageRank: A Web Search Engine as One Eigenvector

This case is documented in Brin and Page's 1998 paper (*Computer Networks and ISDN Systems* 30). The facts below are quoted or paraphrased from it.

| What the paper says | Detail |
| :--- | :--- |
| The definition | PageRank "extends this idea by not counting links from all pages equally, and by normalizing by the number of links on a page" |
| The link to this module | PageRank "corresponds to the principal eigenvector of the normalized link matrix of the Web" |
| The probability view | "the PageRanks form a probability distribution over Web pages, so the sum of all Web pages' PageRanks will be one" |
| The damping parameter | A damping factor $d$ between 0 and 1; the authors write that they usually set $d$ to 0.85 |
| The scale | "a PageRank for 26 million Web pages can be computed in a few hours on a medium size workstation" |

**What the build-up shows.** Power iteration is exactly the "simple iterative algorithm" for a matrix too large to factor: each step is one matrix-vector product, and nothing else is stored. On the iris covariance matrix it converged in 7 steps because the second eigenvalue (0.2427) is small next to the first (4.2282); how fast it converges depends on that gap.

### LoRA: Fine-Tuning With Two Thin Matrices

Hu et al. (2021, arXiv 2106.09685) freeze a pretrained weight matrix $W$ and train an update $\Delta W = BA$, where $B$ is $d \times r$ and $A$ is $r \times d$ with a small rank $r$. They report that compared to fine-tuning GPT-3 175B with Adam, LoRA "can reduce the number of trainable parameters by 10,000 times and the GPU memory requirement by 3 times". The storage idea is the one of the table above: for a $4096 \times 4096$ matrix a rank-16 update has 131,072 parameters against 16,777,216 (0.78%, Exercise 3).

### What to Take From It

1. **A famous algorithm can be an eigenvector.** Recognize the pattern: "importance that flows along links" or "the direction of greatest variance" is a top eigenvector.
2. **Use power iteration when the matrix is huge and sparse.** It needs only matrix-vector products.
3. **Low rank is a modelling assumption, not a free lunch.** The digit images needed 21 of 64 directions for 90% of the energy, while the petal measurements were almost one-dimensional: measure the spectrum first.
4. **Keep the structure the theorem gives you.** Eckart-Young says the truncated SVD is the best rank-$k$ copy of a matrix; it says nothing about whether rank $k$ is the right model for your problem.

---

## 4. Practical Hands-On Verification Workflows (Python 3.13 + NumPy 2.5 + statsmodels 0.15)

The workflows were run locally; the lesson shows what they printed.

### Workflow 1: Longley's Data: The Normal Equations Against the SVD

Longley's (1967) data set, 16 yearly observations of US employment against six economic columns, is the classic test of near-collinearity (it is one of the NIST Statistical Reference Datasets for linear least squares). The program fits it three ways: the normal equations, the SVD (what `lstsq` does), and an **exact** calculation with rational numbers, which is the reference for counting correct digits.

```python
"""Squaring the condition number, on real data. Longley's (1967) macroeconomic data set, 16 yearly observations of US employment (as in the NIST Statistical Reference
Datasets and statsmodels), a famous example of near-collinear columns. Fit total employment on the six other columns plus an intercept three ways: the normal equations,
the SVD (what np.linalg.lstsq does), and an exact calculation with rational numbers, which is the reference."""
from fractions import Fraction

import numpy as np
import statsmodels.api as sm

data = sm.datasets.longley.load_pandas()
y = data.endog.to_numpy()
X = sm.add_constant(data.exog, prepend=True).to_numpy()
names = ["const"] + list(data.exog.columns)
print(f"observations {X.shape[0]}, columns {X.shape[1]} (an intercept and {list(data.exog.columns)})")

s = np.linalg.svd(X, compute_uv=False)
print(f"singular values of X: largest {s[0]:.4e}, smallest {s[-1]:.4e}")
print(f"condition number of X: {s[0] / s[-1]:.4e}; of X^T X: {np.linalg.cond(X.T @ X):.4e}; the square of the first: {(s[0] / s[-1]) ** 2:.4e}")


def exact_solution(A, b):
    """Solve the normal equations with rational arithmetic: no rounding at all."""
    A = [[Fraction(repr(float(v))) for v in row] for row in A]
    b = [Fraction(repr(float(v))) for v in b]
    n = len(A[0])
    G = [[sum(A[k][i] * A[k][j] for k in range(len(A))) for j in range(n)] + [sum(A[k][i] * b[k] for k in range(len(A)))] for i in range(n)]
    for i in range(n):
        p = next(r for r in range(i, n) if G[r][i] != 0)
        G[i], G[p] = G[p], G[i]
        G[i] = [v / G[i][i] for v in G[i]]
        for r in range(n):
            if r != i and G[r][i] != 0:
                f = G[r][i]
                G[r] = [a - f * c for a, c in zip(G[r], G[i])]
    return [G[i][n] for i in range(n)]


exact = np.array([float(v) for v in exact_solution(X, y)])
normal = np.linalg.solve(X.T @ X, X.T @ y)
svd = np.linalg.lstsq(X, y, rcond=None)[0]


def digits(est):
    """Correct significant digits of each coefficient, about -log10 of the relative error."""
    rel = np.abs(est - exact) / np.abs(exact)
    return np.where(rel > 0, -np.log10(np.maximum(rel, 1e-17)), 17.0)


print("== coefficients ==")
print(f"{'':<8}{'exact':>16}{'normal eqs':>16}{'SVD':>16}")
for i, name in enumerate(names):
    print(f"{name:<8}{exact[i]:>16.6e}{normal[i]:>16.6e}{svd[i]:>16.6e}")
dn, ds = digits(normal), digits(svd)
print("== correct significant digits (relative error against the exact solution) ==")
print(f"{'':<8}{'normal eqs':>12}{'SVD':>12}")
for i, name in enumerate(names):
    print(f"{name:<8}{dn[i]:>12.1f}{ds[i]:>12.1f}")
print(f"fewest digits: normal equations {dn.min():.1f}, SVD {ds.min():.1f}")
```

Observed output:

```text
observations 16, columns 7 (an intercept and ['GNPDEFL', 'GNP', 'UNEMP', 'ARMED', 'POP', 'YEAR'])
singular values of X: largest 1.6637e+06, smallest 3.4237e-04
condition number of X: 4.8593e+09; of X^T X: 2.3833e+19; the square of the first: 2.3612e+19
== coefficients ==
                   exact      normal eqs             SVD
const      -3.482259e+06   -3.482259e+06   -3.482259e+06
GNPDEFL     1.506187e+01    1.506187e+01    1.506187e+01
GNP        -3.581918e-02   -3.581918e-02   -3.581918e-02
UNEMP      -2.020230e+00   -2.020230e+00   -2.020230e+00
ARMED      -1.033227e+00   -1.033227e+00   -1.033227e+00
POP        -5.110411e-02   -5.110410e-02   -5.110411e-02
YEAR        1.829151e+03    1.829151e+03    1.829151e+03
== correct significant digits (relative error against the exact solution) ==
          normal eqs         SVD
const            8.2        12.2
GNPDEFL          7.5        11.0
GNP              7.7        11.8
UNEMP            8.3        12.5
ARMED            8.6        12.9
POP              7.4        11.9
YEAR             8.2        12.2
fewest digits: normal equations 7.4, SVD 11.0
```

![Grouped bars of the correct significant digits of the seven Longley coefficients: the normal equations give between 7.4 and 8.6, the SVD between 11.0 and 12.9.](images/longley-digits.svg)

*Correct digits of each coefficient. The SVD method has between 3.5 and 4.5 more correct digits than the normal equations on every coefficient.*

What to notice: the condition number of $X$ is 4.8593e9 and that of $X^\top X$ is 2.3833e19, the square of the first (2.3612e19 up to rounding in the computation). The normal equations still got between 7.4 and 8.6 correct digits, far more than the product $\kappa\,\varepsilon \approx 2600$ would suggest (a bound, not a forecast), and the SVD got between 11.0 and 12.9: the squared condition number cost between 3.5 and 4.5 digits per coefficient. Both are good enough for most uses; on a worse-conditioned problem the normal equations would fall off the cliff first.

### Workflow 2: One Digit as a Sum of Rank-1 Pieces

```python
"""One handwritten digit as a matrix. The first image of each digit in scikit-learn's digits data (8 by 8 pixels, 16 grey levels, UCI optical recognition set) is an 8 by 8
matrix, so it has at most 8 singular values. Its rank-k copy is the sum of the first k terms sigma_i * u_i * v_i^T, each a rank-1 matrix."""
import numpy as np
from sklearn.datasets import load_digits

digits = load_digits()
first = [int(np.flatnonzero(digits.target == d)[0]) for d in range(10)]
img = digits.images[first[8]]
print(f"the first 8 in the data is image number {first[8]}; pixel values:")
print(img.astype(int))
U, s, Vt = np.linalg.svd(img)
print(f"singular values: {s.round(2)}")
print(f"{'k':>2}{'energy kept':>14}{'relative error':>16}{'numbers stored':>16}")
for k in range(1, 9):
    approx = (U[:, :k] * s[:k]) @ Vt[:k]
    rel = np.linalg.norm(img - approx) / np.linalg.norm(img)
    print(f"{k:>2}{(s[:k] ** 2).sum() / (s ** 2).sum():>14.4f}{rel:>16.4f}{k * (8 + 8 + 1):>16}")
print(f"the image itself stores 64 numbers; a rank-k copy stores k * (8 + 8 + 1) = 17k, which is fewer only for k up to {64 // 17}")
print("== the smallest k that keeps 90% of the energy, for the first image of each digit ==")
ks = []
for d in range(10):
    s_d = np.linalg.svd(digits.images[first[d]], compute_uv=False)
    ks.append(int(np.searchsorted(np.cumsum(s_d ** 2) / (s_d ** 2).sum(), 0.90) + 1))
print("digit: " + " ".join(f"{d:>2}" for d in range(10)))
print("k:     " + " ".join(f"{k:>2}" for k in ks))
```

Observed output:

```text
the first 8 in the data is image number 8; pixel values:
[[ 0  0  9 14  8  1  0  0]
 [ 0  0 12 14 14 12  0  0]
 [ 0  0  9 10  0 15  4  0]
 [ 0  0  3 16 12 14  2  0]
 [ 0  0  4 16 16  2  0  0]
 [ 0  3 16  8 10 13  2  0]
 [ 0  1 15  1  3 16  8  0]
 [ 0  0 11 16 15 11  1  0]]
singular values: [60.85 23.75 11.21  7.49  3.96  1.85  0.    0.  ]
 k   energy kept  relative error  numbers stored
 1        0.8288          0.4138              17
 2        0.9550          0.2121              34
 3        0.9832          0.1298              51
 4        0.9957          0.0653              68
 5        0.9992          0.0276              85
 6        1.0000          0.0000             102
 7        1.0000          0.0000             119
 8        1.0000          0.0000             136
the image itself stores 64 numbers; a rank-k copy stores k * (8 + 8 + 1) = 17k, which is fewer only for k up to 3
== the smallest k that keeps 90% of the energy, for the first image of each digit ==
digit:  0  1  2  3  4  5  6  7  8  9
k:      2  1  2  2  2  2  2  3  2  2
```

![The original 8 by 8 image of an 8 and its rebuilt copies of rank 1, 2, 3 and 5 with relative errors 0.4138, 0.2121, 0.1298 and 0.0276.](images/digit-rank-k.svg)

*Terms added one at a time. Rank 1 is a blurred blob (it keeps 0.8288 of the energy but has an error of 0.4138); by rank 5 the copy is nearly the original (0.0276).*

What to notice: the energy kept (0.8288 at $k = 1$) is a share of the *squared* size, and the error (0.4138) is the square root of what was dropped, $\sqrt{1 - 0.8288}$: an energy of 83% is not an error of 17%. The singular values of this 8 by 8 image are 60.85, 23.75, 11.21, 7.49, 3.96, 1.85, 0 and 0, so its rank is 6. At 17 numbers a term, a rank-4 copy (68 numbers) is larger than the 64-number image, so low rank only saves space here for $k \le 3$; the saving is real for big matrices (the digits matrix of the build-up: rank 10 stores 16.2% of the numbers), not for tiny ones.

---

## 5. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **A 2 by 2 SVD.** For $A = \begin{bmatrix} 3 & 2 \\ 2 & 3 \end{bmatrix}$, form $A^\top A$, find its eigenvalues and the singular values of $A$, and write the factorization.
2. **Condition number.** A layer's weight matrix has $\sigma_{\max} = 250$ and $\sigma_{\min} = 5 \times 10^{-6}$. What is its condition number, and what does the bound say about an input with relative error $10^{-3}$?
3. **LoRA storage.** A $4096 \times 4096$ float32 matrix: how many parameters and how much memory? A rank-16 update $BA$: how many, and what share?
4. **Orthogonal Procrustes.** Given two data matrices $X$ and $Y$, show that the rotation $R$ (with $R^\top R = I$) minimizing $\lVert XR - Y\rVert_F^2$ is $R = UV^\top$, where $X^\top Y = U\Sigma V^\top$.
5. **How many directions?** From the digits program: how many directions keep 95% of the energy, and what does a rank-30 copy store?
6. **A sign question.** `np.linalg.eigh` and the SVD returned the same principal direction but the test comparing them failed. What is the likely cause?

<details><summary>Answers</summary>

1. $A^\top A = \begin{bmatrix} 13 & 12 \\ 12 & 13 \end{bmatrix}$ with eigenvalues 25 and 1, so $\sigma_1 = 5$ and $\sigma_2 = 1$. The eigenvectors are $(1, 1)/\sqrt{2}$ and $(1, -1)/\sqrt{2}$; here $A$ is symmetric and positive definite, so $U = V$ up to signs and $A = 5\,\mathbf{u}_1\mathbf{v}_1^\top + 1\,\mathbf{u}_2\mathbf{v}_2^\top$. The program printed $U$ and $V^\top$ with all entries $\pm 0.7071$ (NumPy chose the signs) and confirmed $U\Sigma V^\top = A$.
2. $\kappa = 250/(5 \times 10^{-6}) = 5.0 \times 10^7$. The worst-case bound on the relative error of the solution is $\kappa \cdot 10^{-3} = 5.0 \times 10^4$: the bound allows an error 50,000 times the size of the answer, so it guarantees nothing. It is a worst case; but a matrix this ill-conditioned should be inverted with care, or regularized.
3. $4096^2 = 16{,}777{,}216$ parameters, 64 MiB in float32. Rank 16: $2 \cdot 4096 \cdot 16 = 131{,}072$ parameters (0.50 MiB), which is 0.78% of the full matrix, a ratio of 128 to 1.
4. $\lVert XR - Y\rVert_F^2 = \lVert X\rVert_F^2 + \lVert Y\rVert_F^2 - 2\,\mathrm{tr}(R^\top X^\top Y)$ because $R$ is orthogonal, so minimizing it means maximizing $\mathrm{tr}(R^\top U\Sigma V^\top) = \mathrm{tr}(\Sigma\,V^\top R^\top U)$. The matrix $Z = V^\top R^\top U$ is orthogonal, so its diagonal entries are at most 1, and the trace $\sum_i \sigma_i Z_{ii}$ is largest when $Z = I$, that is $R = UV^\top$. The program checked it on random data: $R$ is orthogonal, its squared error 0.1038 against 476.2 for the best of 1,000 random rotations, and it recovered the rotation that generated the data to within 0.0013.
5. 29 directions keep at least 95% of the energy (21 for 90%, 41 for 99%). A rank-30 copy stores 55,860 numbers, 48.6% of 115,008, at a relative error of 0.2023: for these images low rank saves memory only at a noticeable cost.
6. Singular and eigenvectors are defined up to sign: $\mathbf{v}$ and $-\mathbf{v}$ are both valid. Compare absolute values (the program's check used `np.abs`) or compare the products $\mathbf{v}\mathbf{v}^\top$.

```python
"""The numbers behind the exercise answers of the lesson: the 2 by 2 SVD, LoRA storage, and an orthogonal Procrustes check."""
import numpy as np

print("== exercise 1: A = [[3, 2], [2, 3]] ==")
A = np.array([[3.0, 2.0], [2.0, 3.0]])
print(f"A^T A =\n{A.T @ A}")
print(f"eigenvalues of A^T A: {np.linalg.eigvalsh(A.T @ A)[::-1]}; singular values: {np.linalg.svd(A, compute_uv=False)}")
U, s, Vt = np.linalg.svd(A)
print(f"U =\n{U.round(4)}\nV^T =\n{Vt.round(4)}\nU S V^T == A: {np.allclose(U @ np.diag(s) @ Vt, A)}")

print("== exercise 2: sigma_max 250, sigma_min 5e-6 ==")
kappa = 250.0 / 5e-6
print(f"condition number {kappa:.1e}; relative error bound for a 1e-3 relative perturbation of the input: {kappa * 1e-3:.1e}")

print("== exercise 3: a 4096 by 4096 float32 matrix and a rank-16 update ==")
full = 4096 * 4096
lora = 2 * 4096 * 16
print(f"full: {full:,} parameters, {full * 4 / 2 ** 20:.0f} MiB; rank 16: {lora:,} parameters, {lora * 4 / 2 ** 20:.2f} MiB; ratio {full / lora:.0f} to 1, {lora / full:.2%} of the parameters")

print("== exercise 4: orthogonal Procrustes, checked on random data ==")
rng = np.random.default_rng(0)
Xp = rng.normal(size=(200, 5))
R_true, _ = np.linalg.qr(rng.normal(size=(5, 5)))
Yp = Xp @ R_true + 0.01 * rng.normal(size=(200, 5))
Um, _, Vtm = np.linalg.svd(Xp.T @ Yp)
R = Um @ Vtm
err = np.linalg.norm(Xp @ R - Yp) ** 2
others = [np.linalg.norm(Xp @ np.linalg.qr(rng.normal(size=(5, 5)))[0] - Yp) ** 2 for _ in range(1000)]
print(f"R = U V^T is orthogonal: {np.allclose(R.T @ R, np.eye(5))}; squared error {err:.4f}; smallest of 1,000 random rotations {min(others):.1f}")
print(f"R recovers the rotation that made the data: largest entry difference {np.abs(R - R_true).max():.4f}")
```

```text
== exercise 1: A = [[3, 2], [2, 3]] ==
A^T A =
[[13. 12.]
 [12. 13.]]
eigenvalues of A^T A: [25.  1.]; singular values: [5. 1.]
U =
[[-0.7071 -0.7071]
 [-0.7071  0.7071]]
V^T =
[[-0.7071 -0.7071]
 [-0.7071  0.7071]]
U S V^T == A: True
== exercise 2: sigma_max 250, sigma_min 5e-6 ==
condition number 5.0e+07; relative error bound for a 1e-3 relative perturbation of the input: 5.0e+04
== exercise 3: a 4096 by 4096 float32 matrix and a rank-16 update ==
full: 16,777,216 parameters, 64 MiB; rank 16: 131,072 parameters, 0.50 MiB; ratio 128 to 1, 0.78% of the parameters
== exercise 4: orthogonal Procrustes, checked on random data ==
R = U V^T is orthogonal: True; squared error 0.1038; smallest of 1,000 random rotations 476.2
R recovers the rotation that made the data: largest entry difference 0.0013
```

</details>

### Independent Challenge

A team computes PCA on 200,000 samples of 4,000 features by forming the covariance matrix and calling `eigh`. On a new data set whose features include several near-duplicates, the top components jump between runs and some eigenvalues come out slightly negative. A colleague says the library is buggy. What is going on, and what do you change?

<details><summary>Architectural Discussion</summary>

**What is going on.** Near-duplicate features make the data matrix nearly rank-deficient, so some singular values are tiny. Forming $X^\top X$ (or the covariance) squares them, so they fall below the rounding noise of the other eigenvalues, and a computed eigenvalue of a matrix that is mathematically positive semi-definite can come out as a small negative number. Directions belonging to eigenvalues that are equal up to rounding are not well defined, so the components belonging to them are arbitrary and change from run to run. That is not a bug in the library.

**What to change.** Compute the SVD of the centred data directly (or use a library PCA that does, such as scikit-learn's), which does not square the condition number; drop or merge the duplicated features, or regularize; keep only components whose singular values are well above the noise (the scree plot shows where); and compare components by absolute value, since their signs are arbitrary. Workflow 1 measured the gain on a real near-collinear data set: 7.4 correct digits for the normal equations and 11.0 for the SVD at worst.

**What to monitor.** The condition number or the smallest singular value of each training matrix, and the stability of the top components across resamples.

</details>

---

## 6. Common Mistakes and Troubleshooting

- **Inverting $X^\top X$ or building a covariance matrix when the SVD of $X$ is available.** It squares the condition number (4.86e9 to 2.38e19 on Longley) and costs digits.
- **Reading the condition number as the number of digits lost.** It is a worst-case bound (the normal equations lost about 8 of 16 digits against a bound that said all of them).
- **Comparing eigenvectors without allowing for sign.** $\mathbf{v}$ and $-\mathbf{v}$ are the same direction.
- **Using `eig` on a covariance matrix.** Use `eigh`: it exploits symmetry and returns real, sorted values.
- **Forgetting to centre before PCA.** Without centring the first direction mostly points at the mean.
- **Mixing up eigenvalues and singular values.** The singular values of $X_c$ are the square roots of $(n - 1)$ times the eigenvalues of its covariance matrix.
- **Treating energy as error.** An energy of 0.8288 is a relative error of 0.4138, not 0.1712.
- **Assuming low rank saves memory.** A rank-$k$ copy of an $m \times n$ matrix needs $k(m + n + 1)$ numbers; for the 8 by 8 digit that is more than the image from $k = 4$.
- **Keeping components without looking at the spectrum.** The digits needed 21 of 64 directions for 90%, the petals needed 1 of 2.

---

## 7. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Your PCA reports three components explaining 99.9% of the variance. How do you check it is not an artefact?</strong></summary>

Look at the singular values of the centred data and whether the features are on comparable scales (an unscaled feature in big units dominates the first component). Check the condition number and for duplicated or derived columns, and verify that the explained variance is stable across resamples.

</details>

<details><summary><strong>Checkpoint 2: A linear regression gives huge, unstable coefficients that swing with small changes in the data. What do you check?</strong></summary>

The singular values of the design matrix: a tiny smallest one means near-collinear columns. Fit with an SVD-based solver, then remove or combine columns, or regularize (ridge). Do not invert $X^\top X$.

</details>

<details><summary><strong>Checkpoint 3: You must compress a 100,000 by 5,000 matrix. How do you decide the rank?</strong></summary>

Compute the singular values (a randomized or truncated SVD for a matrix this size), look at the cumulative energy, pick $k$ for the error you can afford, and check that $k(m + n + 1)$ is really smaller than $mn$. Validate on the task the matrix serves, not only on the reconstruction error.

</details>

### Checkpoint Quiz

1. What does an eigenvector of a matrix do under that matrix?
2. What two properties does a real symmetric matrix have that make it easy?
3. How are the singular values of $A$ related to the eigenvalues of $A^\top A$?
4. What does the Eckart-Young theorem say?
5. Why does forming $X^\top X$ lose accuracy?
6. How do you get the principal directions and the explained variances from the SVD of the centred data?

<details><summary>Answers</summary>

1. It only stretches it: $A\mathbf{v} = \lambda\mathbf{v}$, without turning it.
2. Real eigenvalues and perpendicular eigenvectors (the spectral theorem: $A = Q\Lambda Q^\top$).
3. The singular values are the square roots of the eigenvalues of $A^\top A$ (which are non-negative).
4. The truncated SVD, the first $k$ terms, is the closest rank-$k$ matrix to $A$ in the Frobenius and the spectral norm, with squared error the sum of the discarded $\sigma_i^2$.
5. It squares the singular values, so the condition number is squared ($\kappa^2$): small singular values sink below rounding noise.
6. The rows of $V^\top$ are the directions and $\sigma_i^2/(n - 1)$ are the variances (iris: 4.2282, 0.2427, 0.0782, 0.0238).

</details>

---

## 8. Interview Practice

> [!interview]
> How are PCA, eigendecomposition and SVD related, and which would you call?

<details><summary>What a strong answer covers</summary>

- PCA is the eigendecomposition of the covariance matrix, which is the same as the SVD of the centred data: eigenvalues are $\sigma_i^2/(n - 1)$ and the eigenvectors are the rows of $V^\top$ (the iris run matched to 3.3e-16).
- Call the SVD of the centred data (or a library PCA): it does not square the condition number, and it also gives the scores.
- Mention centring, scaling when features have different units, and the sign ambiguity.

</details>

> [!interview]
> Why is `inv(X.T @ X)` a bad way to fit a linear regression?

<details><summary>What a strong answer covers</summary>

- It squares the condition number: on Longley's data 4.86e9 became 2.38e19. The normal equations had 7.4 correct digits at worst against 11.0 for the SVD.
- Explain that the condition number is a worst-case bound, so the loss in a given problem has to be measured.
- Use `lstsq`, QR or the SVD, and regularize when the columns are near-collinear.

</details>

> [!interview]
> What is a low-rank approximation, when does it help, and what are its limits?

<details><summary>What a strong answer covers</summary>

- The best rank-$k$ copy is the truncated SVD (Eckart-Young); it needs $k(m + n + 1)$ numbers instead of $mn$.
- It helps when the spectrum falls quickly (the iris petals, a recommender's user-item table, LoRA's weight updates) and not when it does not (the digits needed 21 of 64 directions for 90% of the energy).
- Limits: energy is not error (0.8288 of the energy is an error of 0.4138), small matrices do not save space, and low rank is an assumption about the data to be validated on the task.

</details>

---

## Further Reading and Sources

- [Brin and Page, "The Anatomy of a Large-Scale Hypertextual Web Search Engine" (1998)](https://snap.stanford.edu/class/cs224w-readings/Brin98Anatomy.pdf) — the source of section 3's PageRank case and every quotation in it.
- [Hu et al., "LoRA: Low-Rank Adaptation of Large Language Models" (2021)](https://arxiv.org/abs/2106.09685) — the source of the LoRA figures.
- [NIST Statistical Reference Datasets: Longley](https://www.itl.nist.gov/div898/strd/lls/data/Longley.shtml) — the certified values of the data set of Workflow 1.
- [statsmodels: Longley data set](https://www.statsmodels.org/stable/datasets/generated/longley.html) — how the data is bundled and where it comes from.
- [UCI Machine Learning Repository: Iris](https://archive.ics.uci.edu/dataset/53/iris) and [Optical Recognition of Handwritten Digits](https://archive.ics.uci.edu/dataset/80/optical+recognition+of+handwritten+digits) — the two data sets used.
- [NumPy: `numpy.linalg.svd`](https://numpy.org/doc/stable/reference/generated/numpy.linalg.svd.html) and [`numpy.linalg.eigh`](https://numpy.org/doc/stable/reference/generated/numpy.linalg.eigh.html) — the calls of this module, with the order and shape conventions.
- [scikit-learn: `PCA`](https://scikit-learn.org/stable/modules/generated/sklearn.decomposition.PCA.html) — PCA as a centred SVD, and the solver options.
- [MIT 18.065: Matrix Methods in Data Analysis, Signal Processing, and Machine Learning](https://ocw.mit.edu/courses/18-065-matrix-methods-in-data-analysis-signal-processing-and-machine-learning-spring-2018/) — Gilbert Strang's lectures on the SVD, low-rank approximation and PCA.

## Cheat Sheet

> [!cheatsheet] Eigenvalues, eigenvectors and the SVD
> ### The moves
> - `np.linalg.eigh(C)`: eigenpairs of a symmetric matrix, ascending.
> - `U, s, Vt = np.linalg.svd(A, full_matrices=False)`: the thin SVD; `s` falls.
> - `np.linalg.svd(A, compute_uv=False)`: only the singular values; `s[0] / s[-1]` is the condition number.
> - `(U[:, :k] * s[:k]) @ Vt[:k]`: the best rank-`k` copy.
> - `PCA(n_components=k)`: centre, SVD, keep `k` directions.
> - `np.linalg.lstsq(X, y, rcond=None)`: least squares through the SVD.
>
> ### Decide
> - Covariance or graph matrix, symmetric: `eigh`. Any other matrix, or the data itself: `svd`.
> - PCA or least squares: SVD of the data, not of `X.T @ X`.
> - Pick `k` from the cumulative energy, then check the task, not only the reconstruction.
> - Matrix too big to factor and sparse: power iteration (one matrix-vector product a step).
> - Compare components by absolute value: signs are arbitrary.
>
> ### Numbers worth remembering
> - Iris petals: eigenvalues 3.6612 and 0.0360; 0.9903 of the variance in one direction.
> - Iris, four measurements: eigenvalues 4.2282, 0.2427, 0.0782, 0.0238 (0.9246 in the first).
> - Eigenvalues of the covariance = $\sigma^2/(n - 1)$ of the centred data (gap 3.3e-16).
> - Digits (1,797 by 64): 21, 29 and 41 directions for 90%, 95% and 99% of the energy.
> - Longley: condition 4.8593e9 for $X$, 2.3833e19 for $X^\top X$; correct digits 7.4 against 11.0 at worst.
> - A 4096 by 4096 matrix: 16,777,216 parameters; rank 16 update: 131,072 (0.78%).
>
> ### Traps
> - `inv(X.T @ X)`: squares the condition number.
> - Energy is not error: 0.8288 of the energy is an error of 0.4138.
> - A rank-$k$ copy of a small matrix can store more numbers than the matrix (8 by 8: from $k = 4$).
> - Sign flips between libraries break equality tests.
> - A tiny negative eigenvalue of a covariance matrix is rounding, not a bug.
>
> ### Before you ship
> - [ ] Centre (and scale, if units differ) before PCA.
> - [ ] Look at the singular values before choosing `k`.
> - [ ] Report the condition number of the design matrix.
> - [ ] Test components with absolute values, not signs.
> - [ ] Check storage: $k(m + n + 1) < mn$.

## Next

Continue to **[Module 03: Derivatives, Partial Derivatives, and the Chain Rule](../03-derivatives-partial-derivatives-and-chain-rule/README.md)**, where the matrices of this track meet calculus: how a function changes when its inputs change, the language of gradient descent.
