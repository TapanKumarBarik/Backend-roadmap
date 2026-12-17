# Module 08: The Kernel Trick, RBF Kernels, and Soft Margins

> **Prerequisites:** [Track 03, Module 07: Support Vector Machines and Maximum-Margin Classifiers](../07-support-vector-machines-and-max-margin/README.md). Module 04 (logistic regression) and Track 01, Module 02 (splits and leakage) help with the workflows.  
> **Estimated Time:** 120-150 minutes with the lab and the programs  
> **Target Audience:** Engineers who have fitted a linear SVM and now need to know what a kernel does, what it costs, and how to choose $C$ and $\gamma$ without fooling themselves.
>
> [!TIP]
> **The Golden Rule of Kernel Methods:** **A kernel SVM is a sum of similarities to its support vectors, and both words cost money.** Scale the inputs first (the similarity is a distance), choose $C$ and $\gamma$ together by cross-validation, and read the number of support vectors before you promise a latency: every prediction is one kernel evaluation per support vector, and the fit time grew about threefold to fivefold each time the data doubled in the module's measurement. A kernel is also not automatically better: on the breast cancer data a straight line is as good.

---

## Why This Matters

**A guide had to be written because beginners got poor SVM results from easy-to-miss steps (Hsu, Chang and Lin, National Taiwan University).** The authors of LIBSVM wrote *A Practical Guide to Support Vector Classification* because, in their words, "beginners who are not familiar with SVM often get unsatisfactory results since they miss some easy but significant steps". Their Table 1 compares what users got with what a three-step procedure gave: 75.2% against 96.9% on an astroparticle data set (3,089 training and 4,000 test examples), and in their Appendix B the same file scores 66.925% as it comes, 96.15% after the features are scaled, and 96.875% after a grid search over $C$ and $\gamma$ (with the test file scaled by the training file's ranges). The steps are: scale, use the RBF kernel, and pick $C$ and $\gamma$ by cross-validation on an exponential grid. Nothing in those numbers is about a clever algorithm; it is about distances, and about a kernel that is a function of them.

This module has you open the kernel. On the 569 breast cancer tumours of the Wisconsin data (Wolberg, Street and Mangasarian, UCI) the same mechanism shows at a smaller size: the best cell of a $C$-$\gamma$ grid reaches a cross-validated accuracy of 0.9789 when the 30 features are scaled and 0.9437 when they are not (Workflow 1). The same workflow has a second finding that the guide's table does not show: on these tumours a **linear** SVM scores as well as the RBF one (0.9580 and 0.9510 on 143 held-out tumours, scaled; one tumour is 0.7 points). A kernel pays when the classes cannot be separated by a flat surface (on the 1,797 handwritten digits a linear SVM scores 0.9600 and the RBF one 0.9925, Workflow 2) and it costs when there are many rows (a fit on 32,000 rows of the Covertype data took 33.8 s on this machine, and the model kept 19,334 support vectors).

---

## Build It Up: From a Dot Product to a Decision Made of Kernel Terms

### By Hand: Two Tumours and One Identity

Real data: tumours of scikit-learn's `load_breast_cancer` (Wolberg, Street and Mangasarian, UCI). Two features, mean radius and mean concavity, standardised over all 569 tumours and rounded to one decimal; $x$ is row 0 and $z$ is row 72, and both are malignant.

| Tumour | row 0 ($x$) | row 72 ($z$) |
| :--- | ---: | ---: |
| mean radius | 1.1 | 0.9 |
| mean concavity | 2.7 | 1.0 |

Map each tumour to three numbers, $\phi(x) = (x_1^2,\ \sqrt2\,x_1x_2,\ x_2^2)$, and take the dot product of the two mapped tumours. Then take the dot product of the original two-number tumours and square it.

**Pause here.** Do the two results agree? Then do the same for the RBF kernel $K(x, z) = \exp(-\gamma\lVert x - z\rVert^2)$ with $\gamma = 0.5$: what is the kernel between these two tumours, and between a tumour and itself?

<details><summary>Check your answer</summary>

$x\cdot z = 1.1\cdot0.9 + 2.7\cdot1.0 = 3.69$ and $3.69^2 = 13.6161$. In three dimensions $\phi(x)\cdot\phi(z) = 1.21\cdot0.81 + 4.2002\cdot1.2728 + 7.29\cdot1.0 = 13.6161$: the same number, without ever building $\phi$. That is the kernel trick: $K(x, z) = (x\cdot z)^2 = \langle\phi(x), \phi(z)\rangle$. For the RBF kernel the squared distance is $0.2^2 + 1.7^2 = 2.93$, so $K = e^{-1.465} = 0.2311$, and a tumour with itself has distance 0 and $K = 1$. The kernel is a similarity between 0 and 1.

Now the decision. Fitting an RBF SVM ($\gamma = 0.5$, $C = 10$) to four real tumours (rows 36, 72, 216 and 396) leaves two support vectors, row 36 (malignant, at $(0.0, 0.5)$) and row 396 (benign, at $(-0.2, 0.0)$), each with a coefficient of magnitude 7.4086 and an intercept of 0. So for a new tumour $f(x) = 7.4086\,K(x_{36}, x) - 7.4086\,K(x_{396}, x)$. For row 252 at $(1.6, 1.9)$ the two kernels are $e^{-0.5\cdot4.52} = 0.1044$ and $e^{-0.5\cdot6.85} = 0.0325$, so $f \approx +0.53$ (0.5319 with the kernels unrounded): malignant, and row 252 is malignant. For row 540 at $(-0.7, -0.3)$ they are 0.5684 and 0.8437 and $f = -2.0396$: benign, and it is. The program below does all of it, and scikit-learn's decision values (printed in Workflow 0) are the same to four decimals.

</details>

```python
"""The hand-sized version of the module. Data: tumours of scikit-learn's breast cancer set (Wolberg, Street and Mangasarian, UCI), mean radius and mean concavity
standardised over all 569 tumours and rounded to one decimal; rows 0 and 72 for the identity, rows 36 and 396 as the two support vectors of the SVM, rows 252 and
540 as the tumours to classify. The two coefficients 7.4086 and the intercept 0 come from scikit-learn's fit (Workflow 0). Standard library only."""
import math

A, B = (1.1, 2.7), (0.9, 1.0)  # rows 0 and 72
dot = lambda u, v: sum(a * b for a, b in zip(u, v))
phi = lambda p: (p[0] ** 2, math.sqrt(2) * p[0] * p[1], p[1] ** 2)

print("== the trick: the inner product in 3 dimensions from the 2-dimensional dot product ==")
print(f"x . z = {dot(A, B):.2f}, squared = {dot(A, B) ** 2:.4f}")
print(f"phi(x) = {tuple(round(v, 4) for v in phi(A))}, phi(z) = {tuple(round(v, 4) for v in phi(B))}")
print(f"phi(x) . phi(z) = {dot(phi(A), phi(B)):.4f}")

print()
print("== the RBF kernel between the same two tumours, gamma = 0.5 ==")
d2 = sum((a - b) ** 2 for a, b in zip(A, B))
print(f"squared distance {d2:.2f}, K = exp(-0.5 x {d2:.2f}) = {math.exp(-0.5 * d2):.4f}")
print(f"the tumour with itself: K = exp(0) = {math.exp(0):.1f}")

print()
print("== a decision made of two kernel terms: f(x) = 7.4086 K(x36, x) - 7.4086 K(x396, x) + 0 ==")
SV_POS, SV_NEG, ALPHA, B0 = (0.0, 0.5), (-0.2, 0.0), 7.4086, 0.0  # rows 36 (malignant) and 396 (benign)
for row, x, label, want in ((252, (1.6, 1.9), "malignant", 0.5319), (540, (-0.7, -0.3), "benign", -2.0396)):
    kp = math.exp(-0.5 * sum((a - b) ** 2 for a, b in zip(SV_POS, x)))
    kn = math.exp(-0.5 * sum((a - b) ** 2 for a, b in zip(SV_NEG, x)))
    f = ALPHA * kp - ALPHA * kn + B0
    print(f"row {row} {x}: K to the malignant support vector {kp:.4f}, to the benign one {kn:.4f}; f = {f:+.4f} (scikit-learn: {want:+.4f}); predicted {'malignant' if f > 0 else 'benign'}, true label {label}")

print()
print("== is a table of similarities a kernel? the 2 x 2 Gram matrix [[1, k], [k, 1]] has eigenvalues 1 + k and 1 - k ==")
for k in (0.2311, 0.99, 1.2):
    print(f"k = {k}: eigenvalues {1 + k:.4f} and {1 - k:.4f}: {'valid (both at least 0)' if 1 - abs(k) >= 0 else 'not a kernel (a negative eigenvalue)'}")
```

Observed output:

```text
== the trick: the inner product in 3 dimensions from the 2-dimensional dot product ==
x . z = 3.69, squared = 13.6161
phi(x) = (1.21, 4.2002, 7.29), phi(z) = (0.81, 1.2728, 1.0)
phi(x) . phi(z) = 13.6161

== the RBF kernel between the same two tumours, gamma = 0.5 ==
squared distance 2.93, K = exp(-0.5 x 2.93) = 0.2311
the tumour with itself: K = exp(0) = 1.0

== a decision made of two kernel terms: f(x) = 7.4086 K(x36, x) - 7.4086 K(x396, x) + 0 ==
row 252 (1.6, 1.9): K to the malignant support vector 0.1044, to the benign one 0.0325; f = +0.5319 (scikit-learn: +0.5319); predicted malignant, true label malignant
row 540 (-0.7, -0.3): K to the malignant support vector 0.5684, to the benign one 0.8437; f = -2.0396 (scikit-learn: -2.0396); predicted benign, true label benign

== is a table of similarities a kernel? the 2 x 2 Gram matrix [[1, k], [k, 1]] has eigenvalues 1 + k and 1 - k ==
k = 0.2311: eigenvalues 1.2311 and 0.7689: valid (both at least 0)
k = 0.99: eigenvalues 1.9900 and 0.0100: valid (both at least 0)
k = 1.2: eigenvalues 2.2000 and -0.2000: not a kernel (a negative eigenvalue)
```

The last block of the output asks a question the formulas hide: which tables of similarities are kernels? The matrix $\begin{pmatrix}1 & k\\ k & 1\end{pmatrix}$ has eigenvalues $1 \pm k$, so a "similarity" of 1.2 between two different tumours cannot come from any feature map (Section 1).

### The Slow Way: Build the Columns

The kernel trick is a saving, and the saving is large. A polynomial of degree $d$ in $D$ inputs has $\binom{D + d}{d}$ columns. For 30 inputs and degree 5 that is 324,632 columns per tumour, and for 100 inputs and degree 5 it is 96,560,646; the kernel needs one dot product of $D$ numbers and a power. The RBF kernel has no finite list of columns at all (Section 2). What the kernel does **not** save is the table of all pairs: the Gram matrix of $n$ points has $n^2$ entries, 2.6 MB for the 569 tumours, 80 GB for 100,000 rows in float64 and 8,000 GB for a million. Section 4 measures what that does to a real library, which is not what the old version of this module claimed.

```python
"""What the kernel trick saves, counted. The columns are those of scikit-learn's breast cancer data (30 features) and of an image of 10 by 10 pixels (100 features);
the support-vector counts are the ones measured in this module's workflows. Standard library only."""
import math

print("== explicit features of a polynomial of degree d in D inputs: C(D + d, d) columns, constant included ==")
for D, d in ((2, 2), (30, 2), (30, 3), (30, 5), (100, 5)):
    cols = math.comb(D + d, d)
    print(f"D = {D:>3}, d = {d}: {cols:>11,} explicit columns against a dot product of {D} numbers and a power")

print()
print("== the Gram matrix: n x n float64 numbers, 8 bytes each ==")
for n in (569, 10_000, 100_000, 1_000_000):
    b = n * n * 8
    print(f"n = {n:>9,}: {b / 1e6:>12,.1f} MB" if b < 1e9 else f"n = {n:>9,}: {b / 1e9:>12,.1f} GB")

print()
print("== a prediction needs one kernel evaluation per support vector ==")
for name, sv, D in (("breast cancer, RBF, scaled (Workflow 1)", 100, 30), ("digits, exact kernel (Workflow 2)", 558, 64), ("Covertype, n = 32,000 (Workflow 2)", 19334, 54)):
    print(f"{name:<42} {sv:>6,} support vectors x {D} inputs = {sv * D:>9,} multiply-adds per prediction")
```

Observed output:

```text
== explicit features of a polynomial of degree d in D inputs: C(D + d, d) columns, constant included ==
D =   2, d = 2:           6 explicit columns against a dot product of 2 numbers and a power
D =  30, d = 2:         496 explicit columns against a dot product of 30 numbers and a power
D =  30, d = 3:       5,456 explicit columns against a dot product of 30 numbers and a power
D =  30, d = 5:     324,632 explicit columns against a dot product of 30 numbers and a power
D = 100, d = 5:  96,560,646 explicit columns against a dot product of 100 numbers and a power

== the Gram matrix: n x n float64 numbers, 8 bytes each ==
n =       569:          2.6 MB
n =    10,000:        800.0 MB
n =   100,000:         80.0 GB
n = 1,000,000:      8,000.0 GB

== a prediction needs one kernel evaluation per support vector ==
breast cancer, RBF, scaled (Workflow 1)       100 support vectors x 30 inputs =     3,000 multiply-adds per prediction
digits, exact kernel (Workflow 2)             558 support vectors x 64 inputs =    35,712 multiply-adds per prediction
Covertype, n = 32,000 (Workflow 2)         19,334 support vectors x 54 inputs = 1,044,036 multiply-adds per prediction
```

![The RBF kernel against the distance between two tumours, for four values of gamma](images/rbf-similarity.svg)

### One Change at a Time: From a Line to a Kernel

Two real features of the breast cancer data, mean radius and mean concavity, a stratified split of 426 training and 143 test tumours, both columns standardised with the training rows. Each step changes one thing.

1. **A line.** A linear SVM with $C = 1$: the baseline.
2. **Add the squares and the product by hand.** Five columns instead of two, then the same line in five dimensions.
3. **Do the same without building the columns.** A polynomial kernel $(x\cdot z + 1)^2$ on the two original columns. Its decision values must equal those of a line on the explicit six-column map (the one with $\sqrt2$ in front of the linear terms and the product, and a constant column). They do, to $10^{-13}$.
4. **Use the RBF kernel** with the default $\gamma$ ("scale": $1/(\text{features}\times\text{variance})$, which is 0.5 for two standardised columns).
5. **Choose $C$ and $\gamma$** by 5-fold cross-validation on the training rows.
6. **Make $\gamma$ far too large** and watch every training tumour become its own island.

```python
"""Workflow 3: from a line to a kernel, one change at a time, on two features of the breast cancer data (Wolberg, Street and Mangasarian, UCI): mean radius and
mean concavity. 569 tumours, stratified split 426 train / 143 test (random_state 0), both columns
standardised with the training rows. 1 = malignant."""
import warnings

import numpy as np
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.preprocessing import PolynomialFeatures, StandardScaler
from sklearn.svm import SVC

warnings.filterwarnings("ignore")
data = load_breast_cancer()
cols = [list(data.feature_names).index("mean radius"), list(data.feature_names).index("mean concavity")]
X, y = data.data[:, cols], (data.target == 0).astype(int)
Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
sc = StandardScaler().fit(Xtr)
Ztr, Zte = sc.transform(Xtr), sc.transform(Xte)
report = lambda name, m, A, B: print(f"{name:<44} train {m.score(A, ytr):.4f}  test {m.score(B, yte):.4f}  support vectors {int(m.n_support_.sum()):>3}")

print("== 1. a line ==")
report("linear SVM, C = 1", SVC(kernel="linear", C=1.0).fit(Ztr, ytr), Ztr, Zte)

print()
print("== 2. add the squares and the product by hand, then a line in 5 dimensions ==")
poly = PolynomialFeatures(degree=2, include_bias=False)
Ptr, Pte = poly.fit_transform(Ztr), poly.transform(Zte)
m_explicit = SVC(kernel="linear", C=1.0).fit(Ptr, ytr)
report(f"explicit degree-2 features ({Ptr.shape[1]} columns)", m_explicit, Ptr, Pte)
print("columns:", ", ".join(poly.get_feature_names_out(["r", "c"])))

print()
print("== 3. the same thing without building the columns: a polynomial kernel ==")
# (x.z + 1)^2 is the inner product of the degree-2 map with sqrt(2) on the linear terms and the product, plus a constant column
rt = np.sqrt(2.0)
Ftr = np.column_stack([Ztr[:, 0] ** 2, Ztr[:, 1] ** 2, rt * Ztr[:, 0] * Ztr[:, 1], rt * Ztr[:, 0], rt * Ztr[:, 1], np.ones(len(Ztr))])
Fte = np.column_stack([Zte[:, 0] ** 2, Zte[:, 1] ** 2, rt * Zte[:, 0] * Zte[:, 1], rt * Zte[:, 0], rt * Zte[:, 1], np.ones(len(Zte))])
m_map = SVC(kernel="linear", C=1.0).fit(Ftr, ytr)
m_kernel = SVC(kernel="poly", degree=2, gamma=1.0, coef0=1.0, C=1.0).fit(Ztr, ytr)
report("explicit 6-column map (sqrt 2 scaling)", m_map, Ftr, Fte)
report("polynomial kernel (x.z + 1)^2 on 2 columns", m_kernel, Ztr, Zte)
print(f"largest difference between the two decision values on the test rows: {np.abs(m_map.decision_function(Fte) - m_kernel.decision_function(Zte)).max():.2e}")

print()
print("== 4. the RBF kernel: gamma = 'scale' is 1 / (n_features * variance) = 0.5 here ==")
report("RBF, C = 1, gamma = 'scale'", SVC(kernel="rbf", C=1.0, gamma="scale").fit(Ztr, ytr), Ztr, Zte)

print()
print("== 5. choose C and gamma by 5-fold cross-validation on the training rows ==")
grid = GridSearchCV(SVC(kernel="rbf"), {"C": [0.1, 1, 10, 100], "gamma": [0.01, 0.1, 1, 10, 100]}, cv=StratifiedKFold(5, shuffle=True, random_state=0)).fit(Ztr, ytr)
best = grid.best_estimator_
print(f"best C = {grid.best_params_['C']}, gamma = {grid.best_params_['gamma']}, cross-validated accuracy {grid.best_score_:.4f}")
report("RBF with the chosen C and gamma", best, Ztr, Zte)

print()
print("== 6. gamma far too large: every training tumour becomes its own island ==")
report("RBF, C = 100, gamma = 100", SVC(kernel="rbf", C=100.0, gamma=100.0).fit(Ztr, ytr), Ztr, Zte)
report("RBF, C = 100, gamma = 1000", SVC(kernel="rbf", C=100.0, gamma=1000.0).fit(Ztr, ytr), Ztr, Zte)
```

Observed output:

```text
== 1. a line ==
linear SVM, C = 1                            train 0.9085  test 0.9161  support vectors  96

== 2. add the squares and the product by hand, then a line in 5 dimensions ==
explicit degree-2 features (5 columns)       train 0.9108  test 0.9161  support vectors  93
columns: r, c, r^2, r c, c^2

== 3. the same thing without building the columns: a polynomial kernel ==
explicit 6-column map (sqrt 2 scaling)       train 0.9085  test 0.9161  support vectors  90
polynomial kernel (x.z + 1)^2 on 2 columns   train 0.9085  test 0.9161  support vectors  90
largest difference between the two decision values on the test rows: 1.12e-13

== 4. the RBF kernel: gamma = 'scale' is 1 / (n_features * variance) = 0.5 here ==
RBF, C = 1, gamma = 'scale'                  train 0.9155  test 0.9231  support vectors 102

== 5. choose C and gamma by 5-fold cross-validation on the training rows ==
best C = 10, gamma = 0.1, cross-validated accuracy 0.9108
RBF with the chosen C and gamma              train 0.9108  test 0.9091  support vectors  90

== 6. gamma far too large: every training tumour becomes its own island ==
RBF, C = 100, gamma = 100                    train 1.0000  test 0.8881  support vectors 291
RBF, C = 100, gamma = 1000                   train 1.0000  test 0.6573  support vectors 422
```

Read the table with the size of the test set in mind: one of 143 tumours is 0.7 points, so the line, the polynomial, the RBF default and the cross-validated choice (0.9161, 0.9063, 0.9231 and 0.9091) are not different. What is not noise is step 6: with $\gamma = 100$ and $C = 100$ the model fits all 426 training tumours and scores 0.8881 on the others, and at $\gamma = 1000$ it keeps all 426 as support vectors and falls to 0.6573, close to the 0.6294 you get by calling every tumour benign. Two features of this data set are nearly separable by a line; a kernel gets no room to help. The surfaces in the figure below show what the numbers mean.

![Decision regions of an RBF SVM for nine pairs of gamma and C](images/rbf-surfaces.svg)

### Try It: Open the Decision Function

The lab below uses 114 of the tumours (every fifth, from row 0) as its training set and the other 455 as a test set. Sixteen RBF models ($\gamma$ and $C$ each from 0.1, 1, 10 and 100) and four linear ones were fitted by scikit-learn, and the lab stores their support vectors and coefficients. The shading is the **real decision function**, computed in your browser as a sum of kernel terms, $f(x) = \sum_i \alpha_i y_i K(x_i, x) + b$ over the circled support vectors. Click on the plot (or use the arrow keys) and the lab lists the largest terms of the sum at that point.

<!-- play: m3-kernel-surface-lab -->

Things to try:

- **Start at $\gamma = 1$, $C = 1$ and click near the middle.** The default probe at $(1.0, 1.5)$ has $f = +1.005$, made of 40 support-vector terms and an intercept of $+0.361$; the three largest terms are $-0.189$, $+0.164$ and $+0.119$. No single support vector decides: a decision is a vote.
- **Raise $\gamma$ to 100 with $C = 100$.** The training accuracy is 1.000 and the accuracy on the other 455 tumours is 0.670: 104 of the 114 points are support vectors, and each draws its own small island.
- **Set $\gamma = 10$ and $C = 0.1$.** Training accuracy is 0.649 and test accuracy 0.622: with $C$ that small the surface is flat and sits on the benign side. A small $C$ with a narrow kernel cannot fit anything.
- **Switch to the linear kernel.** $C = 0.1$ gives 0.9035 on the training points and 0.9275 on the other 455, better than any RBF model with $\gamma \geq 10$, with no support-vector terms to list.
- **Go from $\gamma = 0.1$ to $\gamma = 1$ at $C = 1$.** The training accuracy rises from 0.9035 to 0.9298 and the test accuracy falls from 0.9209 to 0.9099. This is 114 points, so treat it as a direction, not a ranking.

![Fit time and prediction time against the number of training rows](images/fit-time-growth.svg)

---

## 1. From the Dual Problem to the Kernel

Module 07 gave the soft-margin SVM:

$$\min_{w, b, \xi}\ \tfrac12\lVert w\rVert^2 + C\sum_i \xi_i \quad\text{subject to}\quad y_i\,(w^\top\phi(x_i) + b) \ge 1 - \xi_i,\ \ \xi_i \ge 0.$$

With multipliers $\alpha_i \ge 0$ for the margin constraints and $\beta_i \ge 0$ for $\xi_i \ge 0$, setting the derivatives of the Lagrangian to zero gives three facts: $w = \sum_i \alpha_i y_i\,\phi(x_i)$, $\sum_i \alpha_i y_i = 0$, and $\alpha_i + \beta_i = C$, so that $0 \le \alpha_i \le C$. Putting them back gives the **dual problem**:

$$\max_\alpha\ \sum_i \alpha_i - \tfrac12\sum_{i,j}\alpha_i\alpha_j\,y_iy_j\,\underbrace{\langle\phi(x_i), \phi(x_j)\rangle}_{K(x_i,\,x_j)} \quad\text{subject to}\quad 0 \le \alpha_i \le C,\ \ \sum_i\alpha_iy_i = 0.$$

$\phi$ appears **only inside a dot product**. And so does the decision rule:

$$f(x) = \sum_{i}\alpha_i y_i\,K(x_i, x) + b,\qquad \hat y = \operatorname{sign} f(x).$$

Nothing else needs $\phi$: replace the dot product by any function $K$ that is a dot product in some space, and you have a non-linear classifier that is still a convex problem. The **Karush-Kuhn-Tucker** conditions say which $\alpha_i$ are non-zero: $\alpha_i = 0$ for a point outside the margin, $0 < \alpha_i < C$ for a point exactly on it, and $\alpha_i = C$ for a point inside the margin or misclassified. The points with $\alpha_i > 0$ are the **support vectors**, and $f$ needs only them: in the by-hand example two of four points, in the lab 40 of 114, in the Covertype fit 19,334 of 32,000.

**Which functions are kernels?** (Mercer.) $K$ is a valid kernel exactly when it is symmetric and every **Gram matrix** $G_{ij} = K(x_i, x_j)$ is positive semi-definite: $v^\top G v \ge 0$ for every vector $v$, equivalently every eigenvalue is at least 0. The 2 by 2 example above shows both sides ($k = 0.99$ is valid, $k = 1.2$ is not), and Exercise 5 gives a 3 by 3 table that fails. When $G$ is positive semi-definite the dual objective is **concave**, so the solver has one optimum (strictly concave only when $G$ is positive definite on the training points; duplicate points make it merely concave). The common kernels:

| Kernel | $K(x, z)$ | Note |
| :--- | :--- | :--- |
| linear | $x^\top z$ | the Module 07 SVM |
| polynomial | $(\gamma\,x^\top z + r)^d$ | $\binom{D+d}{d}$ columns, 6 for $D = d = 2$ |
| RBF | $\exp(-\gamma\lVert x - z\rVert^2)$ | the default of `SVC`; infinitely many columns |
| sigmoid | $\tanh(\gamma\,x^\top z + r)$ | not positive semi-definite for every setting |

## 2. The RBF Kernel: Infinitely Many Columns

Write $\gamma = 1/(2\sigma^2)$, so $\sigma$ is the distance at which the similarity has fallen to $e^{-1/2} = 0.61$. For scalars with $\gamma = 1$:

$$e^{-(x-z)^2} = e^{-x^2}\,e^{-z^2}\,e^{2xz} = \sum_{k=0}^{\infty}\Bigl(e^{-x^2}\sqrt{\tfrac{2^k}{k!}}\,x^k\Bigr)\Bigl(e^{-z^2}\sqrt{\tfrac{2^k}{k!}}\,z^k\Bigr),$$

using the series of $e^{u}$. That is a dot product of two infinite vectors of polynomial features, so the RBF kernel is a polynomial of every degree at once, damped by $e^{-x^2}$. Two consequences. **Capacity:** with distinct points the RBF Gram matrix is positive definite, so a model with a large enough $C$ and $\gamma$ can fit any labels on the training set (step 6 above, training accuracy 1.0000). **Locality:** the kernel is 1 at distance 0 and falls to 0, so $f(x)$ is a sum of bumps centred on the support vectors; $\gamma$ sets how narrow they are. In the similarity figure the median distance between two of the 200 sampled tumours is 1.52 and to their nearest neighbour 0.09 (standardised mean radius and mean concavity): at $\gamma = 100$ a tumour is similar only to its nearest neighbours, at $\gamma = 0.1$ it is similar to nearly everyone.

**The two knobs.** Large $\gamma$ means narrow bumps and a boundary that follows individual points; small $\gamma$ means wide bumps and, in the limit, a nearly linear boundary. Small $C$ means a wide margin that tolerates errors; large $C$ means every misclassified point is expensive. They act together: in the surfaces figure the panel with $\gamma = 100$ and $C = 0.1$ is all benign (train 0.627, test 0.629) while $\gamma = 100$ with $C = 100$ memorises (train 1.000, test 0.888). The default `gamma="scale"` is $1/(n_{\text{features}}\cdot\text{Var}(X))$, which depends on the variance of the whole matrix: 0.0333 for the 30 standardised features of the cancer data and $6.47\times10^{-7}$ for the same features unscaled (Workflow 1).

## 3. Scaling and the Grid

The kernel is a function of the distance $\lVert x - z\rVert$, so a column with a big range dominates it. In the cancer data the "worst area" column has a spread of 561.9 and the "fractal dimension error" column of 0.0025: unscaled, the distance between two tumours is almost entirely a difference in area. Workflow 1 measures what that does with the guide's recommendation, a grid of $C = 2^{-5}, 2^{-3}, \dots, 2^{15}$ and $\gamma = 2^{-15}, 2^{-13}, \dots, 2^{3}$ with 5-fold cross-validation, the scaler **inside** each fold so the validation rows never reach it:

- Scaled: the best cell (C = $2^{9}$, $\gamma = 2^{-11}$) has a cross-validated accuracy of 0.9789, and 35 of the 110 cells are within one point of it.
- Unscaled: the best cell (C = $2^{3}$, $\gamma = 2^{-13}$) has 0.9437, and only 7 of 110 cells are within a point.

![Cross-validated accuracy over the grid of C and gamma, unscaled and scaled](images/scaling-heatmaps.svg)

The unscaled grid is a smaller, narrower island of good settings; the scaled one is a wide plateau. That is the practical reason to scale: not that the best cell is always much better, but that a search has to find it. On the 143 held-out tumours the numbers are closer than the cross-validation (0.9510 unscaled against 0.9720 scaled at the best cell, 0.9301 against 0.9510 at the default $C = 1$, $\gamma$ = "scale"), and the **linear** SVM without any scaling reaches 0.9720. The gap between the RBF model and a line is within the size of one test tumour in several rows; trust the larger cross-validated gap, and the shape of the grid, not one test number.

## 4. What a Kernel SVM Costs

**Fit time.** The libsvm solver behind `SVC` solves a quadratic program in $n$ variables. The scikit-learn documentation says it "scales between $O(n_{\text{features}}\times n_{\text{samples}}^2)$ and $O(n_{\text{features}}\times n_{\text{samples}}^3)$ depending on how efficiently the libsvm cache is used in practice". Workflow 2 measures it on the first $n$ rows of the Covertype data (Blackard and Dean, UCI; 54 columns, standardised): the fit time grew by a factor of 3.0, 4.0, 4.9, 5.2 and 4.8 for each doubling of $n$ from 1,000 to 32,000, which is a power of 1.6 at the first doubling and 2.0 to 2.4 at the others, and the fit took 33.84 s at 32,000 rows. Extrapolating from the last doubling is a guess about a data set that I did not measure: Exercise 6 does the arithmetic.

**Memory.** The old version of this module said that the Gram matrix has to be stored, so a million rows need 8 TB. That is the size of the matrix, not of what `SVC` allocates: libsvm computes kernel rows when it needs them and keeps a **kernel cache** whose size is the parameter `cache_size` (200 MB by default, and the scikit-learn documentation recommends raising it if you have the RAM). What grows with $n$ is the time, and the number of support vectors (60% of the rows at 32,000, with about 1.9 times as many support vectors per doubling).

**Prediction.** One kernel evaluation per support vector, per query: 3,000 multiply-adds for the breast cancer model, 35,712 for the digits and 1,044,036 for the Covertype fit; the 2,000 test rows took 3.56 s. A linear model needs one dot product.

**Ways around the Gram matrix.** Replace the kernel by an explicit but small feature map whose dot product approximates it, and fit a linear model: **random Fourier features** (Rahimi and Recht, 2007) draw random cosine features, and the **Nystroem** method builds features from a few hundred landmark rows. The scikit-learn page on kernel approximation recommends them as "much faster and more scalable". Workflow 2 tries both on the digits, where the exact SVM is still small: with 1,397 training digits the exact kernel scored 0.9925 in 0.015 s; RBFSampler with 800 features scored 0.9900 in 0.48 s and Nystroem with 200 landmarks 0.9900 in 0.10 s. At this size they are slower than the exact solver. They pay when $n$ is in the hundreds of thousands, which is a thing I did not measure here.

---

## 5. Real Case Study: The Guide, and Where Its Advice Stops

The three steps of Hsu, Chang and Lin (scale, RBF, grid search by cross-validation) are the whole of the case. Their results are in the opening: 75.2% against 96.9% (astroparticle, by users and by their procedure), and in Appendix B 66.925%, 96.15% and 96.875% for one file. They also report a grid search on the German credit data (the Statlog data set of the next module): a coarse grid finds the best pair at $(C, \gamma) = (2^{3}, 2^{-5})$ with a cross-validated accuracy of 77.5%, and a finer grid, 77.6% at $(2^{3.25}, 2^{-5.25})$. Two lessons. The finer grid bought 0.1 points: the surface around the best cell is flat, as in our heat map, so a coarse grid is enough. And the 77.5% is accuracy on a data set where refusing nobody scores 70.0%; Module 09 measures what that number hides when the errors do not cost the same.

What the guide does not say is when to prefer the line. On the 569 tumours the linear SVM and the tuned RBF SVM end within one or two tumours of each other, and the line has 33 support vectors against 100, no $\gamma$ to tune and one dot product per prediction. On the digits the line is clearly worse (0.9600 against 0.9925). Try the line first, tune the kernel second, and measure both with the same cross-validation.

---

## 6. Workflows

All four are executed with NumPy, scikit-learn 1.10 and the data named in each; the page shows the captured output (the libraries do not run in the page).

### Workflow 0: The Four Tumours of the By-Hand Section

```python
"""Workflow 0: four real tumours, one RBF SVM, and the numbers the by-hand section uses. Data: scikit-learn's breast cancer set (Wolberg, Street and Mangasarian,
UCI); mean radius and mean concavity standardised over all 569 tumours and rounded to one decimal; every 36th row from row 0; 1 = malignant."""
import numpy as np
from sklearn.datasets import load_breast_cancer
from sklearn.svm import SVC

d = load_breast_cancer()
cols = [list(d.feature_names).index("mean radius"), list(d.feature_names).index("mean concavity")]
Z = np.round((d.data[:, cols] - d.data[:, cols].mean(0)) / d.data[:, cols].std(0), 1)
y = (d.target == 0).astype(int)
rows = list(range(0, 569, 36))
print("every 36th tumour:", ", ".join(f"row {i} ({Z[i, 0]}, {Z[i, 1]}, {y[i]})" for i in rows))
train = [36, 72, 216, 396]
test = [252, 540]
m = SVC(kernel="rbf", gamma=0.5, C=10.0).fit(Z[train], y[train])
print(f"support vectors: {[int(i) for i in m.support_]} of {len(train)} (positions in the training list)")
print("dual coefficients (alpha times y):", np.round(m.dual_coef_[0], 4).tolist())
print(f"intercept b = {m.intercept_[0] + 0.0:.4f}")
for i in test:
    ks = [float(np.exp(-0.5 * np.sum((Z[i] - Z[j]) ** 2))) for j in train]
    print(f"row {i} ({Z[i, 0]}, {Z[i, 1]}), true label {y[i]}: kernel values {[round(k, 4) for k in ks]}, decision value {m.decision_function(Z[[i]])[0]:.4f}, predicted {m.predict(Z[[i]])[0]}")
```

Observed output:

```text
every 36th tumour: row 0 (1.1, 2.7, 1), row 36 (0.0, 0.5, 1), row 72 (0.9, 1.0, 1), row 108 (2.3, 4.2, 1), row 144 (-1.0, -0.8, 0), row 180 (3.7, 2.5, 1), row 216 (-0.6, -0.3, 0), row 252 (1.6, 1.9, 1), row 288 (-0.8, 0.0, 0), row 324 (-0.5, -0.9, 0), row 360 (-0.5, -1.1, 0), row 396 (-0.2, -0.0, 0), row 432 (1.7, 1.6, 1), row 468 (1.0, 1.6, 1), row 504 (-1.4, 0.1, 0), row 540 (-0.7, -0.3, 0)
support vectors: [3, 0] of 4 (positions in the training list)
dual coefficients (alpha times y): [-7.4086, 7.4086]
intercept b = 0.0000
row 252 (1.6, 1.9), true label 1: kernel values [0.1044, 0.522, 0.0079, 0.0325], decision value 0.5319, predicted 1
row 540 (-0.7, -0.3), true label 0: kernel values [0.5684, 0.1194, 0.995, 0.8437], decision value -2.0396, predicted 0
```

### Workflow 1: Scaling, the Kernel and the Grid on the 569 Tumours

```python
"""Workflow 1: the kernel SVM on the 569 breast cancer tumours (Wolberg, Street and Mangasarian, UCI): scaling, the kernel, and a (C, gamma) grid.
Stratified split 426 train / 143 test (random_state 0). Writes grid.json for the figure generator."""
import json
import time
import warnings

import numpy as np
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

warnings.filterwarnings("ignore")
X, t = load_breast_cancer(return_X_y=True)
y = (t == 0).astype(int)  # 1 = malignant
Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
print(f"{len(y)} tumours, {X.shape[1]} features; train {len(ytr)}, test {len(yte)}; malignant {y.mean():.3f}")
print(f"feature scales (train): smallest spread {Xtr.std(0).min():.4f} ({load_breast_cancer().feature_names[Xtr.std(0).argmin()]}), largest {Xtr.std(0).max():.1f} ({load_breast_cancer().feature_names[Xtr.std(0).argmax()]})")

print()
print("== kernel and scaling: test accuracy ==")
rows = {}
for name, model in (("linear, unscaled", SVC(kernel="linear", C=1.0)),
                    ("RBF, unscaled", SVC(kernel="rbf", C=1.0, gamma="scale")),
                    ("linear, scaled", make_pipeline(StandardScaler(), SVC(kernel="linear", C=1.0))),
                    ("RBF, scaled", make_pipeline(StandardScaler(), SVC(kernel="rbf", C=1.0, gamma="scale")))):
    t0 = time.perf_counter()
    model.fit(Xtr, ytr)
    svc = model[-1] if hasattr(model, "steps") else model
    rows[name] = float(model.score(Xte, yte))
    print(f"{name:<18} train {model.score(Xtr, ytr):.4f}  test {model.score(Xte, yte):.4f}  support vectors {int(svc.n_support_.sum())} of {len(ytr)}")
print(f"gamma='scale' is 1 / (n_features * X.var()): unscaled {1 / (30 * Xtr.var()):.2e}, scaled {1 / 30:.4f}")

print()
print("== a grid over C and gamma, 5-fold cross-validation on the training rows, scaler inside each fold ==")
LOGC = list(range(-5, 16, 2))
LOGG = list(range(-15, 4, 2))
cv = StratifiedKFold(5, shuffle=True, random_state=0)
grid = {}
for scaled in (True, False):
    key = "scaled" if scaled else "unscaled"
    cells = []
    t0 = time.perf_counter()
    for lg in LOGG:
        row = []
        for lc in LOGC:
            steps = ([StandardScaler()] if scaled else []) + [SVC(kernel="rbf", C=2.0 ** lc, gamma=2.0 ** lg, max_iter=2_000_000)]
            row.append(float(cross_val_score(make_pipeline(*steps), Xtr, ytr, cv=cv).mean()))
        cells.append(row)
    a = np.array(cells)
    i, j = np.unravel_index(a.argmax(), a.shape)
    steps = ([StandardScaler()] if scaled else []) + [SVC(kernel="rbf", C=2.0 ** LOGC[j], gamma=2.0 ** LOGG[i], max_iter=2_000_000)]
    best = make_pipeline(*steps).fit(Xtr, ytr)
    grid[key] = {"cv": cells, "best": [LOGG[i], LOGC[j]], "test": float(best.score(Xte, yte))}
    print(f"{key:<9}: best cross-validated accuracy {a.max():.4f} at C = 2^{LOGC[j]}, gamma = 2^{LOGG[i]}; test accuracy {best.score(Xte, yte):.4f}; "
          f"{int((a >= a.max() - 0.01).sum())} of {a.size} cells within 1 point of the best; worst cell {a.min():.4f}; {time.perf_counter() - t0:.0f} s")
grid["logc"], grid["logg"] = LOGC, LOGG
json.dump(grid, open("grid.json", "w"))
```

Observed output:

```text
569 tumours, 30 features; train 426, test 143; malignant 0.373
feature scales (train): smallest spread 0.0025 (fractal dimension error), largest 561.9 (worst area)

== kernel and scaling: test accuracy ==
linear, unscaled   train 0.9624  test 0.9720  support vectors 46 of 426
RBF, unscaled      train 0.9155  test 0.9301  support vectors 120 of 426
linear, scaled     train 0.9930  test 0.9580  support vectors 33 of 426
RBF, scaled        train 0.9883  test 0.9510  support vectors 100 of 426
gamma='scale' is 1 / (n_features * X.var()): unscaled 6.47e-07, scaled 0.0333

== a grid over C and gamma, 5-fold cross-validation on the training rows, scaler inside each fold ==
scaled   : best cross-validated accuracy 0.9789 at C = 2^9, gamma = 2^-11; test accuracy 0.9720; 35 of 110 cells within 1 point of the best; worst cell 0.6268; 3 s
unscaled : best cross-validated accuracy 0.9437 at C = 2^3, gamma = 2^-13; test accuracy 0.9510; 7 of 110 cells within 1 point of the best; worst cell 0.6244; 4 s
```

The default $C = 1$ with `gamma="scale"` gives 0.9510 scaled and 0.9301 unscaled; the best grid cell gives 0.9720 and 0.9510. The linear SVM does as well as either: 0.9720 unscaled (46 support vectors) and 0.9580 scaled (33), on a test set where 0.7 points is one tumour.

### Workflow 2: What the Kernel Costs, and Two Ways Around It

```python
"""Workflow 2: what a kernel SVM costs as the training set grows, on the Covertype data (Blackard and Dean, UCI, CC BY 4.0) and the 1,797 handwritten digits of scikit-learn (Alpaydin and Kaynak, UCI optical recognition
of handwritten digits), and two ways to get the RBF kernel without the Gram matrix. Pixels are divided by 16. Timings are from this machine, median of 3.
Writes scaling.json."""
import json
import time
import warnings

import numpy as np
from sklearn.datasets import fetch_covtype, load_digits
from sklearn.kernel_approximation import Nystroem, RBFSampler
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC, LinearSVC

warnings.filterwarnings("ignore")
X, y = load_digits(return_X_y=True)
X = X / 16.0
Xtr_all, Xte, ytr_all, yte = train_test_split(X, y, test_size=400, stratify=y, random_state=0)
print(f"{len(y)} digits, {X.shape[1]} pixels, {len(set(y))} classes; test set {len(yte)}, training pool {len(ytr_all)}")


def best_of_3(fn):
    runs = []
    for _ in range(3):
        t0 = time.perf_counter()
        out = fn()
        runs.append(time.perf_counter() - t0)
    return float(np.median(runs)), out


print()
print("== how the fit time grows: the first n rows of the Covertype data (Blackard and Dean, UCI; 7 forest types, 54 columns, standardised), C = 1, gamma = 'scale' ==")
cov = fetch_covtype(data_home="covdata", shuffle=True, random_state=0)
Xc = StandardScaler().fit_transform(cov.data[:60000])
yc = cov.target[:60000]
print(f"{'n':>6} {'fit s':>8} {'predict 2,000 rows s':>21} {'support vectors':>16} {'Gram if stored (MB)':>20}")
rows = []
for n in (1000, 2000, 4000, 8000, 16000, 32000):
    t0 = time.perf_counter()
    m = SVC(kernel="rbf", C=1.0, gamma="scale").fit(Xc[:n], yc[:n])
    fit_t = time.perf_counter() - t0
    t0 = time.perf_counter()
    m.predict(Xc[-2000:])
    pred_t = time.perf_counter() - t0
    rows.append({"n": n, "fit": fit_t, "predict": pred_t, "sv": int(m.n_support_.sum()), "mb": n * n * 8 / 1e6})
    print(f"{n:>6} {fit_t:>8.2f} {pred_t:>21.2f} {int(m.n_support_.sum()):>10} ({m.n_support_.sum() / n:>4.0%}) {n * n * 8 / 1e6:>20.0f}")
for r0, r1 in zip(rows, rows[1:]):
    print(f"n x2 from {r0['n']} to {r1['n']}: fit time x{r1['fit'] / r0['fit']:.1f}, support vectors x{r1['sv'] / r0['sv']:.2f}")
print(f"at n = 1,000,000 the Gram matrix in float64 would be {1e12 * 8 / 1e9:,.0f} GB; libsvm does not store it: it keeps a kernel cache of cache_size MB (default 200) and recomputes the rest")

print()
print("== the same kernel without a Gram matrix: random features and Nystroem landmarks, then a linear SVM (n = 1,397 digits) ==")
gamma = 1 / (X.shape[1] * X[:1397].var())
approx = []
for name, make in (("RBFSampler (random Fourier features)", lambda d: RBFSampler(gamma=gamma, n_components=d, random_state=0)),
                   ("Nystroem (landmark rows)", lambda d: Nystroem(gamma=gamma, n_components=d, random_state=0))):
    for d in (50, 200, 800):
        fit_t, m = best_of_3(lambda: make_pipeline(make(d), LinearSVC(C=10.0, max_iter=20000)).fit(Xtr_all, ytr_all))
        acc = float(m.score(Xte, yte))
        approx.append({"name": name.split(" ")[0], "d": d, "fit": fit_t, "acc": acc})
        print(f"{name:<38} {d:>4} features: fit {fit_t:.4f} s, accuracy {acc:.4f}")
exact_t, exact_m = best_of_3(lambda: SVC(kernel="rbf", C=10.0, gamma="scale").fit(Xtr_all, ytr_all))
exact = {"fit": exact_t, "acc": float(exact_m.score(Xte, yte)), "sv": int(exact_m.n_support_.sum())}
print(f"exact kernel, n = {len(ytr_all)}: fit {exact['fit']:.4f} s, accuracy {exact['acc']:.4f}, {exact['sv']} support vectors")
lin = best_of_3(lambda: LinearSVC(C=10.0, max_iter=20000).fit(Xtr_all, ytr_all))
print(f"linear SVM on the pixels: fit {lin[0]:.4f} s, accuracy {lin[1].score(Xte, yte):.4f}")
json.dump({"cov": rows, "exact": exact, "approx": approx, "linear": float(lin[1].score(Xte, yte))}, open("scaling.json", "w"))
```

Observed output:

```text
1797 digits, 64 pixels, 10 classes; test set 400, training pool 1397

== how the fit time grows: the first n rows of the Covertype data (Blackard and Dean, UCI; 7 forest types, 54 columns, standardised), C = 1, gamma = 'scale' ==
     n    fit s  predict 2,000 rows s  support vectors  Gram if stored (MB)
  1000     0.02                  0.13        839 ( 84%)                    8
  2000     0.07                  0.19       1516 ( 76%)                   32
  4000     0.28                  0.40       2867 ( 72%)                  128
  8000     1.36                  0.92       5364 ( 67%)                  512
 16000     7.06                  2.17      10124 ( 63%)                 2048
 32000    33.84                  3.56      19334 ( 60%)                 8192
n x2 from 1000 to 2000: fit time x3.0, support vectors x1.81
n x2 from 2000 to 4000: fit time x4.0, support vectors x1.89
n x2 from 4000 to 8000: fit time x4.9, support vectors x1.87
n x2 from 8000 to 16000: fit time x5.2, support vectors x1.89
n x2 from 16000 to 32000: fit time x4.8, support vectors x1.91
at n = 1,000,000 the Gram matrix in float64 would be 8,000 GB; libsvm does not store it: it keeps a kernel cache of cache_size MB (default 200) and recomputes the rest

== the same kernel without a Gram matrix: random features and Nystroem landmarks, then a linear SVM (n = 1,397 digits) ==
RBFSampler (random Fourier features)     50 features: fit 0.0329 s, accuracy 0.9425
RBFSampler (random Fourier features)    200 features: fit 0.0928 s, accuracy 0.9825
RBFSampler (random Fourier features)    800 features: fit 0.4775 s, accuracy 0.9900
Nystroem (landmark rows)                 50 features: fit 0.0312 s, accuracy 0.9825
Nystroem (landmark rows)                200 features: fit 0.0955 s, accuracy 0.9900
Nystroem (landmark rows)                800 features: fit 0.8558 s, accuracy 0.9900
exact kernel, n = 1397: fit 0.0147 s, accuracy 0.9925, 558 support vectors
linear SVM on the pixels: fit 0.0310 s, accuracy 0.9600
```

The timings are from this machine (median of three runs for the digits, one run for each Covertype size); another machine gives other seconds and the same shape.

---

## 7. Common Pitfalls

1. **Not scaling.** The kernel is a function of distance. The unscaled grid found its best cell at 0.9437 against 0.9789 and left 103 of its 110 cells more than a point below it. Put the scaler in a `Pipeline` so that cross-validation refits it in every fold.
2. **Tuning $\gamma$ without $C$.** The two act together (the surfaces figure). Search both on an exponential grid, coarse first, then finer around the best cell; the finer grid of the guide gained 0.1 points.
3. **Judging a kernel by one test split.** Among the first five rows of the ladder the largest difference is about 2 tumours of 143. Use cross-validation, and compare with the linear model.
4. **A huge $\gamma$ with a huge $C$.** The training accuracy is 1.0000 and the test accuracy fell to 0.8881 and 0.6573 in the ladder, and the number of support vectors reaches the number of rows. A training accuracy of 1.0 with nearly every row a support vector is the warning.
5. **Planning memory from $n^2$ and time from nothing.** `SVC` does not store the Gram matrix; the time and the support-vector count are what grow. Measure two sizes and extrapolate with the observed power, and say it is an extrapolation.
6. **Promising latency from the training score.** A prediction costs one kernel evaluation per support vector: 1,044,036 multiply-adds for the Covertype fit, against 3,000 for the cancer model.
7. **Treating an approximation as free.** RBFSampler and Nystroem need a number of features; with 50 features RBFSampler scored 0.9425 where the exact kernel scored 0.9925.

---

## 8. Self-Check & Exercises

All six answers were computed by the program below (standard library only); the numbers are from its output, and the timing in Exercise 6 is the one measured in Workflow 2.

```python
"""The computed answers to the exercises. Data: the tumours of the by-hand section (mean radius and mean concavity of scikit-learn's breast cancer set, standardised
and rounded to one decimal) and the timings of Workflow 2. Standard library only."""
import math

x, z = (1.1, 2.7), (0.9, 1.0)  # rows 0 and 72
dot = lambda u, v: sum(a * b for a, b in zip(u, v))

print("== exercise 1: the 6-dimensional map of (x . z + 1)^2 ==")
phi = lambda p: (p[0] ** 2, math.sqrt(2) * p[0] * p[1], p[1] ** 2, math.sqrt(2) * p[0], math.sqrt(2) * p[1], 1.0)
print(f"(x . z + 1)^2 = {(dot(x, z) + 1) ** 2:.4f}; phi(x) . phi(z) = {dot(phi(x), phi(z)):.4f}")

print()
print("== exercise 2: memory of the Gram matrix, and one prediction ==")
for n in (10_000, 100_000, 1_000_000):
    print(f"n = {n:>9,}: {n * n * 8 / 1e9:>8,.1f} GB")
print(f"a model with 19,334 support vectors on 54 inputs: {19334 * 54:,} multiply-adds for one prediction")

print()
print("== exercise 3: a prediction from two support vectors (gamma 0.5, b = 0) at a new tumour (0.3, 0.4) ==")
sv_pos, sv_neg, alpha = (0.0, 0.5), (-0.2, 0.0), 7.4086
k = lambda a, b: math.exp(-0.5 * sum((p - q) ** 2 for p, q in zip(a, b)))
kp, kn = k(sv_pos, (0.3, 0.4)), k(sv_neg, (0.3, 0.4))
print(f"K to the malignant support vector {kp:.4f}, to the benign one {kn:.4f}; f = {alpha * kp - alpha * kn:+.4f}")

print()
print("== exercise 4: gamma and the width sigma, gamma = 1 / (2 sigma^2) ==")
for sigma in (0.1, 1.0, 2.0):
    print(f"sigma = {sigma}: gamma = {1 / (2 * sigma ** 2):g}")
g = 1 / 30
print(f"gamma = 1/30 = {g:.4f} (the 'scale' value for 30 standardised features): sigma = {math.sqrt(1 / (2 * g)):.3f}; the similarity falls to 0.5 at a distance of {math.sqrt(math.log(2) / g):.3f}")

print()
print("== exercise 5: when is a table of similarities a Gram matrix? three tumours with similarities 0.9, 0.9 and 0.1 ==")
# the matrix [[1, .9, .1], [.9, 1, .9], [.1, .9, 1]]: check v^T K v for a vector that pairs the two ends against the middle
K = [[1, 0.9, 0.1], [0.9, 1, 0.9], [0.1, 0.9, 1]]
v = (1, -1.1, 1)
q = sum(v[i] * K[i][j] * v[j] for i in range(3) for j in range(3))
print(f"v = {v}: v^T K v = {q:.4f}; a negative value means K is not positive semi-definite, so no feature map has these inner products")

print()
print("== exercise 6: how long would the fit take on more data? (Workflow 2: 33.84 s at n = 32,000; the time grew x4.8 on the last doubling) ==")
t, n = 33.84, 32_000
for ratio in (4.0, 4.8, 5.2):
    print(f"x{ratio} per doubling: n = 128,000 in {t * ratio ** 2:,.0f} s ({t * ratio ** 2 / 60:.1f} min); n = 1,024,000 in {t * ratio ** 5 / 3600:,.1f} hours")
```

Observed output:

```text
== exercise 1: the 6-dimensional map of (x . z + 1)^2 ==
(x . z + 1)^2 = 21.9961; phi(x) . phi(z) = 21.9961

== exercise 2: memory of the Gram matrix, and one prediction ==
n =    10,000:      0.8 GB
n =   100,000:     80.0 GB
n = 1,000,000:  8,000.0 GB
a model with 19,334 support vectors on 54 inputs: 1,044,036 multiply-adds for one prediction

== exercise 3: a prediction from two support vectors (gamma 0.5, b = 0) at a new tumour (0.3, 0.4) ==
K to the malignant support vector 0.9512, to the benign one 0.8146; f = +1.0119

== exercise 4: gamma and the width sigma, gamma = 1 / (2 sigma^2) ==
sigma = 0.1: gamma = 50
sigma = 1.0: gamma = 0.5
sigma = 2.0: gamma = 0.125
gamma = 1/30 = 0.0333 (the 'scale' value for 30 standardised features): sigma = 3.873; the similarity falls to 0.5 at a distance of 4.560

== exercise 5: when is a table of similarities a Gram matrix? three tumours with similarities 0.9, 0.9 and 0.1 ==
v = (1, -1.1, 1): v^T K v = -0.5500; a negative value means K is not positive semi-definite, so no feature map has these inner products

== exercise 6: how long would the fit take on more data? (Workflow 2: 33.84 s at n = 32,000; the time grew x4.8 on the last doubling) ==
x4.0 per doubling: n = 128,000 in 541 s (9.0 min); n = 1,024,000 in 9.6 hours
x4.8 per doubling: n = 128,000 in 780 s (13.0 min); n = 1,024,000 in 24.0 hours
x5.2 per doubling: n = 128,000 in 915 s (15.3 min); n = 1,024,000 in 35.7 hours
```

### Exercise 1: The Feature Map of a Polynomial Kernel

Find a map $\phi:\mathbb{R}^2\to\mathbb{R}^6$ with $\langle\phi(x), \phi(z)\rangle = (x^\top z + 1)^2$ and check it on tumours 0 and 72.

<details><summary>Answer</summary>

Expand $(x_1z_1 + x_2z_2 + 1)^2$ and split each term into a part of $x$ times the same part of $z$: $\phi(x) = (x_1^2,\ x_2^2,\ \sqrt2\,x_1x_2,\ \sqrt2\,x_1,\ \sqrt2\,x_2,\ 1)$. On the two tumours both sides are 21.9961.

</details>

### Exercise 2: Memory, and One Prediction

Compute the float64 Gram matrix for $n = 10{,}000$, $100{,}000$ and $1{,}000{,}000$, and the multiply-adds for one prediction from 19,334 support vectors on 54 inputs.

<details><summary>Answer</summary>

0.8 GB, 80.0 GB and 8,000.0 GB; 19,334 x 54 = 1,044,036 multiply-adds. Remember that `SVC` does not store the matrix: it needs the time of the solver, a kernel cache of `cache_size` MB, and the support vectors.

</details>

### Exercise 3: A Prediction From Two Support Vectors

With the two support vectors of the by-hand section ($\gamma = 0.5$, $b = 0$, coefficients $\pm7.4086$), classify a new tumour at $(0.3, 0.4)$.

<details><summary>Answer</summary>

The kernels are 0.9512 to the malignant support vector (row 36) and 0.8146 to the benign one (row 396), so $f = 7.4086(0.9512 - 0.8146) = +1.0119$: malignant. The two similarities are close, and the coefficients are large: the decision is a small difference of two large terms, which is why $\gamma$ and $C$ matter.

</details>

### Exercise 4: Gamma and the Width

Convert $\sigma = 0.1, 1, 2$ to $\gamma$, and say at what distance the similarity is one half for the default $\gamma = 1/30$ of 30 standardised features.

<details><summary>Answer</summary>

$\gamma = 1/(2\sigma^2)$: 50, 0.5 and 0.125. For $\gamma = 1/30$ the width is $\sigma = 3.873$ and the similarity is $\tfrac12$ at $\sqrt{\ln 2/\gamma} = 4.560$: wide bumps, so the default surface is smooth.

</details>

### Exercise 5: Is This Table a Kernel?

Three tumours have similarities 0.9 (first and second), 0.9 (second and third) and 0.1 (first and third), and 1 on the diagonal. Find a vector $v$ with $v^\top G v < 0$.

<details><summary>Answer</summary>

$v = (1, -1.1, 1)$ gives $v^\top G v = -0.5500$. A negative value means $G$ is not positive semi-definite, so no feature map has these inner products: the first and third tumour cannot be so unlike each other if both are so like the second.

</details>

### Exercise 6: How Long on More Data?

Workflow 2: 33.84 s at 32,000 rows, and the time grew by 4.8 on the last doubling. What would the fit take at 128,000 rows and at 1,024,000 rows if the factor stayed at 4.0, 4.8 or 5.2?

<details><summary>Answer</summary>

At 128,000 rows (two doublings): 541 s, 780 s or 915 s (9.0, 13.0 or 15.3 minutes). At 1,024,000 rows (five doublings): 9.6, 24.0 or 35.7 hours. These are extrapolations from one data set on one machine; the support-vector count and the cache size change the factor, so measure a second size before you decide.

</details>

---

## 9. Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Your RBF SVM scores 1.000 on the training data and 0.67 on the test data. What do you check first?</strong></summary>

$\gamma$ and the number of support vectors. In the lab at $\gamma = 100$, $C = 100$ the training accuracy is 1.000, the test accuracy 0.670, and 104 of the 114 points are support vectors.

</details>

<details><summary><strong>Checkpoint 2: The kernel SVM is as accurate as a linear one. Which do you ship?</strong></summary>

The line, unless the kernel is clearly better under the same cross-validation: 33 against 100 support vectors, no $\gamma$ to tune and one dot product per prediction (breast cancer, Workflow 1).

</details>

<details><summary><strong>Checkpoint 3: The fit takes 7 s at 16,000 rows. What do you expect at 32,000?</strong></summary>

About four to five times as long: 33.84 s was measured, a factor of 4.8.

</details>

### Checkpoint Quiz

1. State the kernel trick in one sentence and show it on 2-dimensional vectors with the kernel $(x^\top z)^2$.
2. Which points of the training set are the support vectors, and why does the decision function need only them?
3. What makes a function a valid kernel? Give an example of a table of similarities that is not one.
4. What do $\gamma$ and $C$ each control, and what does a training accuracy of 1.0 with nearly every row a support vector tell you?
5. Why does an RBF SVM need scaled features, and where must the scaler be fitted inside cross-validation?
6. Does `SVC` store the $n\times n$ Gram matrix? What grows with $n$?

<details><summary>Answers</summary>

1. A linear method written with dot products can use $K(x, z) = \langle\phi(x), \phi(z)\rangle$ instead, without computing $\phi$: $\phi(x) = (x_1^2, \sqrt2x_1x_2, x_2^2)$ gives $\langle\phi(x), \phi(z)\rangle = (x^\top z)^2$ (13.6161 for tumours 0 and 72).
2. The points with $\alpha_i > 0$: on the margin, inside it or misclassified. The others have $\alpha_i = 0$ and drop out of $f$ (two of four in Workflow 0, 100 of 426 in Workflow 1).
3. Symmetric and positive semi-definite on every finite set of points. The 3 by 3 table of Exercise 5 gives $v^\top Gv = -0.55$.
4. $\gamma$ the width of the bump of each support vector (large: islands); $C$ the price of a margin violation (large: contorted boundary, small: flat and wide). The warning is the memorisation of step 6.
5. The kernel is a function of the distance, so large-range columns dominate it; fit the scaler on the training part of each fold (a pipeline does it).
6. No. libsvm computes rows on demand and keeps a cache of `cache_size` MB (200 by default). The time, the number of support vectors and the prediction cost grow.

</details>

---

## 10. Interview Practice

> [!interview]
> Explain the kernel trick to a colleague who knows linear models.

<details><summary>What a strong answer covers</summary>

- The dual SVM and its decision rule use the data only through dot products, so a function $K$ that equals a dot product in some feature space can replace them.
- The tumour example: $(x^\top z)^2$ equals the dot product of the 3-dimensional map (13.6161 on both sides), and the RBF kernel is the same idea with infinitely many features.
- The price: a decision is a sum over support vectors, so a prediction costs one kernel evaluation per support vector, and the fit time grew three- to fivefold per doubling of the data.

</details>

> [!interview]
> Your SVM is accurate in cross-validation and slow in production. What do you do?

<details><summary>What a strong answer covers</summary>

- Count the support vectors (19,334 of 32,000 rows in the Covertype fit, 1,044,036 multiply-adds per prediction).
- Try the linear model (a dot product), a larger $C$-and-$\gamma$ grid that lowers the support-vector count, or a random-feature or Nystroem model with a linear classifier; measure each against the same cross-validation.
- Say what you would not know without a measurement: at 1,397 digits the exact solver was faster than both approximations.

</details>

> [!interview]
> Why do we tune $C$ and $\gamma$ together, and how?

<details><summary>What a strong answer covers</summary>

- $\gamma$ sets the width of each support vector's bump, $C$ the price of a margin violation; $\gamma = 100$ with $C = 0.1$ gave 0.627 on the training tumours while $C = 100$ gave 1.000.
- An exponential grid, coarse first and then finer around the best cell, with cross-validation and the scaler in the pipeline.
- That the surface near the best cell is flat (0.1 points from the finer grid in the guide), so a very fine search is wasted.

</details>

> [!interview]
> A teammate says an RBF kernel always beats a linear model because it has infinite features. Respond.

<details><summary>What a strong answer covers</summary>

- Capacity is not accuracy: the training accuracy can be 1.0 and the test accuracy 0.6573.
- On the 569 breast cancer tumours the linear SVM scored 0.9720 unscaled and 0.9580 scaled against 0.9510 for the RBF default; on the digits the RBF model won (0.9925 against 0.9600).
- Decide with cross-validation on your data and include the cost.

</details>

---

## Further Reading and Sources

- [Hsu, Chang and Lin, "A Practical Guide to Support Vector Classification" (LIBSVM)](https://www.csie.ntu.edu.tw/~cjlin/papers/guide/guide.pdf) — the three-step procedure, Table 1 and Appendix B quoted in the opening, and the German credit grid search in Section 5.
- [scikit-learn: Support Vector Machines](https://scikit-learn.org/stable/modules/svm.html) — the complexity statement, the advice to scale, and `cache_size`.
- [scikit-learn: Kernel Approximation](https://scikit-learn.org/stable/modules/kernel_approximation.html) — `RBFSampler` and `Nystroem`, used in Workflow 2.
- [Rahimi and Recht, "Random Features for Large-Scale Kernel Machines" (NIPS 2007)](https://papers.nips.cc/paper/2007/hash/013a006f03dbc5392effeb8f18fda755-Abstract.html) — random Fourier features.
- [Chang and Lin, LIBSVM: A Library for Support Vector Machines](https://www.csie.ntu.edu.tw/~cjlin/libsvm/) — the solver behind `SVC`.
- [UCI: Breast Cancer Wisconsin (Diagnostic)](https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic) and [UCI: Covertype](https://archive.ics.uci.edu/dataset/31/covertype) — the data of the workflows (the digits come with scikit-learn).

## Cheat Sheet

> [!cheatsheet] Kernel SVMs
> ### The moves
> - `make_pipeline(StandardScaler(), SVC(kernel="rbf", C=C, gamma=g))`: scaling inside the model.
> - `GridSearchCV` over $C = 2^{-5..15}$ and $\gamma = 2^{-15..3}$, 5-fold; coarse first.
> - `m.n_support_.sum()` and `m.support_vectors_`: what a prediction costs.
> - `SVC(cache_size=1000)`: a bigger kernel cache if RAM allows.
> - Linear first: `SVC(kernel="linear")` as the baseline.
>
> ### Decide
> - Line as good as the kernel under cross-validation: ship the line.
> - Many rows: a linear model on `RBFSampler` or `Nystroem` features, but measure; at 1,397 digits the exact solver was faster.
> - Training accuracy 1.0 and nearly every row a support vector: lower $\gamma$ or $C$.
> - A table of similarities is a kernel only if its Gram matrix is positive semi-definite.
>
> ### Numbers worth remembering
> - Scaled grid best 0.9789 (35 of 110 cells within a point); unscaled 0.9437 (7 of 110).
> - $\gamma$ = "scale" is 0.0333 for 30 standardised features and $6.47\times10^{-7}$ unscaled.
> - Fit time: 33.84 s at 32,000 Covertype rows, 3.0 to 5.2 times per doubling; 19,334 support vectors.
> - Digits: linear 0.9600, RBF 0.9925. Breast cancer: linear 0.9580, RBF 0.9510 (143 tumours).
> - Polynomial degree 5 on 30 inputs: 324,632 columns; Gram matrix of 100,000 rows: 80 GB if stored.
>
> ### Traps
> - Unscaled columns: the largest-range column is the distance.
> - $\gamma = 100$, $C = 100$: train 1.0000, test 0.8881.
> - Judging by one split: one of 143 tumours is 0.7 points.
> - Counting memory as $n^2$: `SVC` caches kernel rows; the time and the support vectors grow.
> - Predicting from many support vectors: one kernel evaluation each, 1,044,036 multiply-adds.
>
> ### Before you ship
> - [ ] Scaler inside the cross-validation pipeline.
> - [ ] $C$ and $\gamma$ chosen on a grid, with the linear model as a baseline.
> - [ ] Support-vector count and prediction time measured at the real $n$.
> - [ ] Fit time measured at two sizes before extrapolating.

## Next

Continue to **[Track 03, Module 09: Capstone: Credit Risk and Fraud Baseline](../09-capstone-credit-risk-and-fraud-baseline/README.md)**, where a logistic regression and an RBF SVM are fitted to the German credit data and a harness measures what each mistake costs.
