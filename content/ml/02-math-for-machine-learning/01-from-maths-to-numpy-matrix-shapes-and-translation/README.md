# From Maths to NumPy: Matrix Shapes and Translation

## What You Will Learn

- Predict the shape of any `A @ B` before running it, and read a NumPy shape error well enough to say which array and which axis is wrong.
- Translate a formula into NumPy by writing the shape next to every symbol first, and check the translation by running it beside a slow loop version (ten formulas in this lesson agree with their loops to within 1.8e-15).
- Recognise the three slips that raise no error, a `(n,)` against `(n, 1)` broadcast (a mean squared error of 0.35 became 4.55), a `*` where `@` was meant and a wrong axis on a square table, and catch them with an assert.

## Before You Start

- [Before You Start: Notation, Sums, Logs and Exponentials](../00-before-you-start-notation-sums-logs-and-exponentials/README.md) for subscripts, the sum sign and how a formula becomes a loop.
- [Track 02, Module 00: Vectors, Matrices, and Linear Transformations](../00-vectors-matrices-and-linear-transformations/README.md) for what a matrix is and what a matrix times a vector means.
- You need to read short Python programs. NumPy is used from the second section on; [Track 00, Module 02: NumPy indexing, slicing and broadcasting](../../00-python-data-stack-and-eda/02-numpy-indexing-slicing-and-broadcasting/README.md) teaches the array basics in more depth, and this lesson repeats what it needs.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---:|---|
| Core | In 60 Seconds, Why This Matters, 1 to 5 | about 13 minutes | Check the shapes of a product, read a shape error, and translate a formula with the shape method |
| Hands-on | 6 to 9 (Practice) | about 11 minutes of reading, plus the programs and exercises | Translate ten common formulas, read `einsum`, find the silent shape bugs, and check yourself |
| Advanced | 10 and the advanced interview questions | about 1 minute | Explain why the order of a chain of products changes the cost but not the answer |

Reading time counts the prose at 210 words a minute (the site's figure), with code and output left out; running the programs and doing the practice takes longer.

## In 60 Seconds

A formula in a machine-learning text is a statement about shapes as much as about numbers. A product of a matrix of shape $(n, d)$ and one of shape $(d, k)$ is allowed because the two inner numbers match, and it gives shape $(n, k)$: the inner number disappears, the outer numbers stay. Before you write any NumPy for a formula, write the shape next to every symbol and check each product by that rule. A shape error is the cheap bug, because the program stops. The costly bugs are the shapes that broadcast without complaint.

| Expression | Shapes | Result |
|---|---|---|
| `A @ B` | `(n, d)`, `(d, k)` | `(n, k)` |
| `A @ v` | `(n, d)`, `(d,)` | `(n,)` |
| `v @ u` | `(d,)`, `(d,)` | a single number, shape `()` |
| `X - mu` | `(n, d)`, `(d,)` | `(n, d)`, `mu` reused for every row |
| `y - y_hat` | `(n, 1)`, `(n,)` | `(n, n)`: no error, and almost never what you meant |

The number that tells you a translation worked: the NumPy line and a slow loop written from the sum sign agree. For the ten formulas of Section 6 the largest difference is 1.8e-15.

> [!TIP]
> **The Golden Rule of Translating Maths:** Write the shape beside every symbol before you write a line of NumPy. A product is legal when the inner numbers match, and its result keeps the outer numbers. Then put an `assert` on every shape you reasoned about, and never let an axis broadcast that you did not mean to.

---

## Why This Matters (Core)

Most of the error messages you will meet in machine-learning code are about shapes, and they are the easy ones: the program stops and names the problem. The harder ones are the programs that run. This lesson shows one: the same five numbers for a target and five for a prediction give a mean squared error of 0.35 when both are arrays of shape `(5,)`, and 4.55 when the target is a column of shape `(5, 1)`, with no error and no warning (Section 8). Both numbers look like plausible losses.

Two habits prevent nearly all of this. Reason about shapes on paper first, where a mistake costs nothing. Then check them in code with an `assert`, where a mistake becomes a message with a name in it. The rest of the lesson is those two habits, with the NumPy that goes with them.

---

## 1. By Hand: Row by Column (Core)

**The problem.** Two customers have three numbers each (the rows of $A$). Two models each have three weights (the columns of $B$). We want each model's score for each customer.

$$A = \begin{pmatrix} 1 & 2 & 3 \\ 4 & 5 & 6 \end{pmatrix} \quad B = \begin{pmatrix} 1 & 0 \\ 0 & 1 \\ 2 & 2 \end{pmatrix} \qquad C = AB, \quad C_{ij} = \sum_{t=1}^{3} A_{it}\, B_{tj}$$

| Symbol | Meaning | Shape |
|---|---|---|
| $A$ | one row per customer, one column per feature | 2 rows, 3 columns: $(2, 3)$ |
| $B$ | one row per feature, one column per model | $(3, 2)$ |
| $C_{ij}$ | the score of model $j$ for customer $i$ | $(2, 2)$ |
| $t$ | the shared index: the feature that is summed over | 1 to 3 |

Substituting for the entry in row 1, column 2: $C_{12} = 1\cdot 0 + 2\cdot 1 + 3\cdot 2 = 8$. The other three are $C_{11} = 1 + 0 + 6 = 7$, $C_{21} = 4 + 0 + 12 = 16$ and $C_{22} = 0 + 5 + 12 = 17$.

Questions to work through:

- **Why must the inner numbers match?** Each entry is a dot product of a row of $A$ (3 numbers) with a column of $B$ (3 numbers). Two lists of different lengths have no dot product.
- **What does the answer mean in the units of the problem?** $C$ has one row per customer and one column per model: its shape $(2, 2)$ is (customers, models).
- **Is $BA$ the same as $AB$?** No. $BA$ would be $(3, 2)\,(2, 3) = (3, 3)$, a different shape, so the order matters.

The program does the loop and the shape rule with the standard library only, so it runs in the page:

```python
"""Matrix times matrix, by hand and as a loop: which shapes may meet, and what comes out. Standard library only.

A is 2 rows by 3 columns, B is 3 rows by 2 columns. The numbers are constructed.
"""
A = [[1, 2, 3],
     [4, 5, 6]]
B = [[1, 0],
     [0, 1],
     [2, 2]]


def shape(M):
    return (len(M), len(M[0]))


def matmul_shape(a, b):
    """The rule: the inner numbers must match; the outer numbers are the shape of the answer."""
    if a[1] != b[0]:
        raise ValueError(f"inner dimensions differ: {a} @ {b} (a has {a[1]} columns, b has {b[0]} rows)")
    return (a[0], b[1])


def matmul(A, B):
    n, d = shape(A)
    d2, k = shape(B)
    assert d == d2, "inner dimensions must match"
    C = [[0] * k for _ in range(n)]
    for i in range(n):                 # each row of A ...
        for j in range(k):             # ... with each column of B ...
            for t in range(d):         # ... a dot product of length d
                C[i][j] += A[i][t] * B[t][j]
    return C


print("shape of A:", shape(A), "  shape of B:", shape(B))
print("A @ B has shape", matmul_shape(shape(A), shape(B)))
C = matmul(A, B)
print("A @ B =", C)
print("entry C[0][1] = row 1 of A with column 2 of B = 1*0 + 2*1 + 3*2 =", 1 * 0 + 2 * 1 + 3 * 2)
print("B @ A has shape", matmul_shape(shape(B), shape(A)), " (a different answer: the order matters)")
try:
    matmul_shape(shape(A), shape(A))
except ValueError as error:
    print("A @ A:", error)
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
shape of A: (2, 3)   shape of B: (3, 2)
A @ B has shape (2, 2)
A @ B = [[7, 8], [16, 17]]
entry C[0][1] = row 1 of A with column 2 of B = 1*0 + 2*1 + 3*2 = 8
B @ A has shape (3, 3)  (a different answer: the order matters)
A @ A: inner dimensions differ: (2, 3) @ (2, 3) (a has 3 columns, b has 2 rows)
```

What to notice: the loop gives 7, 8, 16, 17 as above, `B @ A` has shape `(3, 3)`, and `A @ A` is refused because the inner numbers, 3 and 2, differ.

![Three blocks. A has 4 rows and 3 columns, B has 3 rows and 2 columns, and the amber product has 4 rows and 2 columns. Blue lines mark the 3 columns of A and the 3 rows of B, which match and disappear.](images/matrix-product-shape-rule.svg)

*The inner numbers (blue) must match and vanish. The outer numbers give the shape of the product.*

---

## 2. The Shape Rule, and How to Read a Shape Error (Core)

NumPy's `A @ B` follows the same rule, with extra cases for arrays that are not 2-D. NumPy's documentation states them: 2-D arrays multiply like matrices; if an argument has more than two axes it is "treated as a stack of matrices residing in the last two indexes and broadcast accordingly"; and a 1-D first argument is "promoted to a matrix by prepending a 1 to its dimensions" and the 1 is removed afterwards. The table below is a run, not a summary:

```python
"""The shape rule for @ in NumPy, the vector shapes that confuse people, and the two error messages you will meet most."""
import numpy as np

print("numpy", np.__version__)
z = np.zeros   # only the shapes matter here, so the arrays are zeros

cases = [
    ("(3,) @ (3,)", z(3), z(3)),
    ("(4, 3) @ (3,)", z((4, 3)), z(3)),
    ("(3,) @ (3, 2)", z(3), z((3, 2))),
    ("(4, 3) @ (3, 2)", z((4, 3)), z((3, 2))),
    ("(3, 1) @ (1, 3)", z((3, 1)), z((1, 3))),
    ("(3, 1) @ (3,)", z((3, 1)), z(3)),
    ("(5, 4, 3) @ (3, 2)", z((5, 4, 3)), z((3, 2))),
    ("(5, 4, 3) @ (5, 3, 2)", z((5, 4, 3)), z((5, 3, 2))),
]
print("\nproduct                       result shape")
for label, a, b in cases:
    try:
        print(f"{label:<30}{(a @ b).shape}")
    except ValueError as error:
        print(f"{label:<30}ValueError: {str(error).split(',')[0]}")

# A 1-D array is neither a row nor a column, and transposing it does nothing.
x = np.array([1.0, 2.0, 3.0])
print("\nx.shape", x.shape, " x.T.shape", x.T.shape, " (same: a 1-D array has no second axis to swap)")
print("x[:, None].shape", x[:, None].shape, " (a column)   x[None, :].shape", x[None, :].shape, " (a row)")
print("x @ x =", x @ x, " shape", (x @ x).shape, "  |  x[:, None] @ x[None, :] has shape", (x[:, None] @ x[None, :]).shape, "(an outer product)")

# Error message 1: the inner dimensions do not match.
print("\nthe message when inner dimensions differ:")
try:
    np.zeros((4, 3)) @ np.zeros((4, 3))
except ValueError as error:
    print(" ", error)

# Error message 2: broadcasting could not line the shapes up.
print("the message when broadcasting fails:")
try:
    np.zeros((4, 3)) - np.zeros(4)
except ValueError as error:
    print(" ", error)
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0

product                       result shape
(3,) @ (3,)                   ()
(4, 3) @ (3,)                 (4,)
(3,) @ (3, 2)                 (2,)
(4, 3) @ (3, 2)               (4, 2)
(3, 1) @ (1, 3)               (3, 3)
(3, 1) @ (3,)                 ValueError: matmul: Input operand 1 has a mismatch in its core dimension 0
(5, 4, 3) @ (3, 2)            (5, 4, 2)
(5, 4, 3) @ (5, 3, 2)         (5, 4, 2)

x.shape (3,)  x.T.shape (3,)  (same: a 1-D array has no second axis to swap)
x[:, None].shape (3, 1)  (a column)   x[None, :].shape (1, 3)  (a row)
x @ x = 14.0  shape ()   |  x[:, None] @ x[None, :] has shape (3, 3) (an outer product)

the message when inner dimensions differ:
  matmul: Input operand 1 has a mismatch in its core dimension 0, with gufunc signature (n?,k),(k,m?)->(n?,m?) (size 4 is different from 3)
the message when broadcasting fails:
  operands could not be broadcast together with shapes (4,3) (4,) 
```

What to notice:

- **A 1-D array is neither a row nor a column.** `(3,) @ (3,)` is a single number, `(4, 3) @ (3,)` is a vector of 4, and `x.T` of a 1-D array is the same array. To make a column use `x[:, None]` (shape `(3, 1)`), to make a row use `x[None, :]` (shape `(1, 3)`). A column times a row is an outer product, shape `(3, 3)`.
- **A stack multiplies matrix by matrix.** `(5, 4, 3) @ (3, 2)` applies the same `(3, 2)` matrix to each of 5 tables of 4 rows. This is how a batch of examples goes through a layer.
- **Reading the inner-dimension error.** "`matmul: Input operand 1 has a mismatch in its core dimension 0, with gufunc signature (n?,k),(k,m?)->(n?,m?) (size 4 is different from 3)`". Operand 1 is the right-hand array. Its core dimension 0 is the first of its two matrix axes (its rows). The signature `(n?,k),(k,m?)` says the left array's last axis and the right array's first axis must both be `k`, and the end of the message gives the two sizes that were found: 4 and 3. So `(4, 3) @ (4, 3)` fails because the right array has 4 rows where the left has 3 columns; the usual cure is a transpose, `A @ B.T`, or the realisation that the product was the wrong one.
- **Reading the broadcast error.** "`operands could not be broadcast together with shapes (4,3) (4,)`" lists the two shapes. NumPy compares them from the right: 3 against 4 is neither equal nor 1, so it stops (Section 5).

**Predict, run, explain.**

1. **Predict.** What is the shape of `np.zeros((2, 3)) @ np.zeros((3, 4)) @ np.zeros(4)`?
2. **Run it.**
3. **Explain** each step of the shape rule.

<details>
<summary>Check your prediction</summary>

The product is evaluated left to right. First `(2, 3) @ (3, 4)` gives `(2, 4)`, then `(2, 4) @ (4,)` gives `(2,)`: the 4 matches and vanishes, and the 2 remains. A shape of `(2,)` is a vector with one number per row of the first matrix.

</details>

---

## 3. The Method: A Shape Beside Every Symbol (Core)

The method has five steps and it works on any formula.

1. List the symbols and write each one's shape: $X$ is $(n, d)$, $w$ is $(d,)$, a number is $()$.
2. For each product, check that the inner numbers match, and write the outer numbers down as the result's shape.
3. For each sum or subtraction, check that the shapes are equal, or that one of them can broadcast (Section 5).
4. Write the NumPy, one line for each step, using the names of the symbols.
5. Put an `assert array.shape == (...)` after each line while you develop. Remove them later, or keep them where they protect a boundary.

![Three rows of boxes. X transposed (d, n) times X (n, d) gives X transposed X (d, d). X transposed (d, n) times y (n,) gives (d,). Solving with the (d, d) matrix and the (d,) vector gives w with shape (d,).](images/shapes-beside-every-symbol.svg)

*The normal equation, step by step: every product's inner numbers match, and the last step returns one weight for each of $d$ features.*

Apply it to two formulas. **The prediction** $\hat{y} = Xw + b$: $X$ is $(n, d)$, $w$ is $(d,)$, so $Xw$ is $(n,)$, and adding the number $b$ gives $(n,)$: one prediction per row. **The normal equation** $w = (X^\top X)^{-1} X^\top y$, which gives the weights of a least-squares fit: $X^\top$ is $(d, n)$, so $X^\top X$ is $(d, d)$, $X^\top y$ is $(d,)$ and $w$ is $(d,)$. The program runs both, with asserts, on a constructed table of 100 rows and 3 columns made from known weights $(2, -1, 0.5)$ plus a little noise:

```python
"""The method: write the shape next to every symbol, check the rule on paper, then code it and assert the shapes.

Constructed data: n = 100 rows, d = 3 columns, and a target made from known weights plus a little noise.
"""
import numpy as np

print("numpy", np.__version__)
rng = np.random.default_rng(0)
n, d = 100, 3
X = rng.normal(size=(n, d))                      # X: (n, d)
w_true = np.array([2.0, -1.0, 0.5])              # w: (d,)
b = 0.5                                          # b: a single number, shape ()
y = X @ w_true + b + rng.normal(scale=0.1, size=n)   # y: (n,)


def expect(name, array, shape):
    """The assert that turns a silent shape slip into a message with the name of the symbol."""
    assert array.shape == shape, f"{name}: expected {shape}, got {array.shape}"
    print(f"  {name:<22} {str(array.shape):<9} ok")


print("prediction  y_hat = X w + b")
y_hat = X @ w_true + b
expect("X", X, (n, d))
expect("w", w_true, (d,))
expect("y_hat = X @ w + b", y_hat, (n,))

print("\nnormal equation  w = (X^T X)^-1 X^T y   (solved without forming the inverse)")
XtX = X.T @ X
Xty = X.T @ y
expect("X.T", X.T, (d, n))
expect("X.T @ X", XtX, (d, d))
expect("X.T @ y", Xty, (d,))
w_hat = np.linalg.solve(XtX, Xty)
expect("solve(XtX, Xty)", w_hat, (d,))
print("  recovered w:", w_hat.round(3), " true w:", w_true)

print("\nthe same product the other way round, X @ X.T, is a different object")
expect("X @ X.T", X @ X.T, (n, n))
print("  (n, n) = (100, 100): one entry for every pair of rows")

print("\na wrong guess is caught by name:")
try:
    expect("X @ X.T (as if it were d by d)", X @ X.T, (d, d))
except AssertionError as error:
    print(" ", error)
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0
prediction  y_hat = X w + b
  X                      (100, 3)  ok
  w                      (3,)      ok
  y_hat = X @ w + b      (100,)    ok

normal equation  w = (X^T X)^-1 X^T y   (solved without forming the inverse)
  X.T                    (3, 100)  ok
  X.T @ X                (3, 3)    ok
  X.T @ y                (3,)      ok
  solve(XtX, Xty)        (3,)      ok
  recovered w: [ 1.956 -1.01   0.48 ]  true w: [ 2.  -1.   0.5]

the same product the other way round, X @ X.T, is a different object
  X @ X.T                (100, 100) ok
  (n, n) = (100, 100): one entry for every pair of rows

a wrong guess is caught by name:
  X @ X.T (as if it were d by d): expected (3, 3), got (100, 100)
```

What to notice: every shape matches the one worked out on paper; the recovered weights, 1.956, -1.01 and 0.48, are close to the true ones; and the last lines show the point of an assert, since `X @ X.T` is legal and has shape `(100, 100)`, one number for every pair of rows, and a name in the message turns "the wrong product" into a one-line diagnosis. The code solves the equation with `np.linalg.solve` rather than forming the inverse; the lesson on [ordinary least squares](../../03-linear-models-and-svm/00-ordinary-least-squares-and-normal-equation/README.md) shows the textbook formula losing digits.

---

## 4. Sums, Dot Products and Transposes in NumPy (Core)

The sum sign of the notation lesson becomes either a product or an `axis` argument. The rule: a sum over an index **removes** that axis.

| Maths | Meaning | NumPy |
|---|---|---|
| $\sum_i X_{ij}$ | add down the rows: one number per column | `X.sum(axis=0)`, shape `(d,)` |
| $\sum_j X_{ij}$ | add along the columns: one number per row | `X.sum(axis=1)`, shape `(n,)` |
| $\sum_j X_{ij}\, w_j$ | each row dotted with $w$ | `X @ w`, shape `(n,)` |
| $\sum_i X_{ij}\, v_i$ | each column dotted with $v$ | `X.T @ v`, shape `(d,)` |
| $\sum_i v_i^2$ | sum of squares | `v @ v` |
| $X^\top$ | swap the two axes of a 2-D array | `X.T` |
| $\sum_{i,j} A_{ij} B_{ij}$ | multiply entry by entry, add everything | `(A * B).sum()` |
| $\sum_k A_{ik} B_{kj}$ | row by column | `A @ B` |

The last two rows are the pair that confuse. **`*` is entry by entry** ($A_{ij}B_{ij}$) and **`@` is row by column** ($\sum_k A_{ik}B_{kj}$). For two matrices of the same square shape both are legal and give different answers. Two more facts: transposing reverses a product, $(AB)^\top = B^\top A^\top$, and the sum of the entry-by-entry product equals the trace of $A^\top B$.

```python
"""* and @ are different operations. A, B are 2 x 2 constructed matrices, so both are legal and both give an answer."""
import numpy as np

print("numpy", np.__version__)
A = np.array([[1, 2],
              [3, 4]])
B = np.array([[0, 1],
              [1, 0]])
print("A * B (element by element, A_ij B_ij):\n", A * B)
print("A @ B (row by column, sum_k A_ik B_kj):\n", A @ B)

# The sum of all the entries of A * B is a single number; it equals the trace of A^T B.
print("\nsum of A * B        :", (A * B).sum())
print("trace of A.T @ B    :", np.trace(A.T @ B))
print("sum_ij A_ij B_ij by loop:", sum(A[i, j] * B[i, j] for i in range(2) for j in range(2)))

# Transposes: (A B)^T = B^T A^T.
print("\n(A @ B).T equals B.T @ A.T:", np.array_equal((A @ B).T, B.T @ A.T))
print("(A @ B).T equals A.T @ B.T :", np.array_equal((A @ B).T, A.T @ B.T), " (the order flips)")

# A table of formulas and their shapes: X is (n, d), w is (d,), v is (n,).
X = np.arange(6.0).reshape(3, 2)
w = np.array([1.0, -1.0])
v = np.array([1.0, 2.0, 3.0])
print("\nX shape", X.shape, " w shape", w.shape, " v shape", v.shape)
print("X @ w   (the prediction)        shape", (X @ w).shape)
print("X.T @ v (sum of rows, weighted) shape", (X.T @ v).shape)
print("X.T @ X (feature by feature)    shape", (X.T @ X).shape)
print("v @ v   (sum of squares)        shape", (v @ v).shape, "value", v @ v)
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0
A * B (element by element, A_ij B_ij):
 [[0 2]
 [3 0]]
A @ B (row by column, sum_k A_ik B_kj):
 [[2 1]
 [4 3]]

sum of A * B        : 5
trace of A.T @ B    : 5
sum_ij A_ij B_ij by loop: 5

(A @ B).T equals B.T @ A.T: True
(A @ B).T equals A.T @ B.T : False  (the order flips)

X shape (3, 2)  w shape (2,)  v shape (3,)
X @ w   (the prediction)        shape (3,)
X.T @ v (sum of rows, weighted) shape (2,)
X.T @ X (feature by feature)    shape (2, 2)
v @ v   (sum of squares)        shape () value 14.0
```

What to notice: `A * B` is `[[0, 2], [3, 0]]` and `A @ B` is `[[2, 1], [4, 3]]`, from the same two matrices. The entry-by-entry sum, the trace of `A.T @ B` and the double loop all give 5. `(A @ B).T` equals `B.T @ A.T` and not `A.T @ B.T`: the order flips. The last block lists the shapes of the products you will write most: `X @ w` is `(3,)`, `X.T @ v` is `(2,)`, `X.T @ X` is `(2, 2)` and `v @ v` is a single number.

---

## 5. Broadcasting: Stretching Without Copying (Core)

Subtracting a vector from a table has no matrix formula, and NumPy does it by **broadcasting**. The rule, from NumPy's documentation: the shapes are compared starting from the rightmost axis, and two sizes are compatible when "they are equal, or one of them is 1" (a missing axis counts as 1). The smaller array is then reused along the axis where it had size 1, without making a copy.

![Top: a table of shape (4, 3) minus a row of shape (3,): the row is reused for every row, and the answer has shape (4, 3). Bottom: a row of shape (4,) minus a column of shape (4, 1) gives a table of shape (4, 4), 16 numbers, with no error.](images/broadcasting-two-cases.svg)

*The useful broadcast and the silent one.*

The useful case is centring each column of a table $X$ of shape $(n, d)$: $X_{ij} - \mu_j$ with $\mu_j = \frac1n \sum_i X_{ij}$ of shape $(d,)$. The program uses a table of 4 rows and 3 columns:

```python
"""Broadcasting: how NumPy lines up arrays of different shapes, the centring example, and the shape that quietly makes (n, n)."""
import numpy as np

print("numpy", np.__version__)
X = np.array([[1.0, 2.0, 3.0],
              [4.0, 5.0, 6.0],
              [7.0, 8.0, 12.0],
              [2.0, 4.0, 6.0]])          # (4, 3): four rows, three columns
print("X shape", X.shape)

# Centring each column: subtract the column means, mu_j. The means have shape (3,) and line up with the last axis of X.
mu = X.mean(axis=0)
print("column means", mu, " shape", mu.shape)
print("X - mu has shape", (X - mu).shape, "; its column means are now", (X - mu).mean(axis=0).round(12))

# The rule: compare the shapes from the right. Each pair of sizes must be equal, or one of them must be 1 (or missing).
print("\n(4, 3) with (3,)  -> works:", (X - mu).shape)
print("(4, 3) with (4, 1) -> works:", (X - X.mean(axis=1, keepdims=True)).shape, " (row means, kept as a column)")
try:
    X - X.mean(axis=1)
except ValueError as error:
    print("(4, 3) with (4,)   -> error:", error)

# The silent one: (n,) against (n, 1) is legal and gives (n, n).
a = np.array([1.0, 2.0, 3.0, 4.0])            # (4,)
b = np.array([[10.0], [20.0], [30.0], [40.0]])    # (4, 1)
print("\n(4,) - (4, 1) gives shape", (a - b).shape, "  no error, and 16 numbers where you may have wanted 4")
print(a - b)

# Broadcasting copies nothing: the stretched axis has stride 0.
stretched = np.broadcast_to(mu, (4, 3))
print("\nbroadcast_to(mu, (4, 3)) strides:", stretched.strides, " (0 along the stretched axis: no copy)")
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0
X shape (4, 3)
column means [3.5  4.75 6.75]  shape (3,)
X - mu has shape (4, 3) ; its column means are now [0. 0. 0.]

(4, 3) with (3,)  -> works: (4, 3)
(4, 3) with (4, 1) -> works: (4, 3)  (row means, kept as a column)
(4, 3) with (4,)   -> error: operands could not be broadcast together with shapes (4,3) (4,) 

(4,) - (4, 1) gives shape (4, 4)   no error, and 16 numbers where you may have wanted 4
[[ -9.  -8.  -7.  -6.]
 [-19. -18. -17. -16.]
 [-29. -28. -27. -26.]
 [-39. -38. -37. -36.]]

broadcast_to(mu, (4, 3)) strides: (0, 8)  (0 along the stretched axis: no copy)
```

What to notice:

- **Centring works:** the column means have shape `(3,)`, `X - mu` has shape `(4, 3)`, and its column means are now 0.
- **Row means need `keepdims=True`.** `X.mean(axis=1)` has shape `(4,)`, which is compared with the last axis of `X` (size 3) and fails: 3 against 4. Keeping the axis, `X.mean(axis=1, keepdims=True)` has shape `(4, 1)` and works.
- **The silent case.** `(4,) - (4, 1)` is legal: the row is stretched down and the column across, and the answer is `(4, 4)`, 16 numbers where 4 were meant. The table printed shows `a[j] - b[i]` for every pair.
- **Nothing is copied.** The stretched array has a stride of 0 along the repeated axis (`(0, 8)` in the output), so the "copies" are one array read many times.

That completes the Core of the lesson: shapes first, the inner numbers match and vanish, a sum removes its axis, and a broadcast compares from the right.

---

## 6. Ten Formulas, Executed (Hands-on)

Ten formulas that the later lessons use, each as maths, shapes and a line of NumPy. The program holds each NumPy line as a string, runs it, runs a slow loop version written from the sums with plain Python lists, and prints the largest difference. Data are constructed: `X` has 6 rows and 3 columns, `y` has 6 entries, `w` has 3, `Z` is 4 rows of 5 scores and `P` is 5 points in 3 dimensions.

| # | Formula | Maths | Shapes | NumPy |
|---|---|---|---|---|
| 1 | column mean | $\mu_j = \frac1n\sum_i X_{ij}$ | $(n,d)\to(d,)$ | `X.mean(axis=0)` |
| 2 | column variance | $\frac1n\sum_i (X_{ij}-\mu_j)^2$ | $(n,d)\to(d,)$ | `X.var(axis=0)` |
| 3 | covariance matrix | $S = \frac{1}{n-1}(X-\mu)^\top(X-\mu)$ | $(d,n)(n,d)\to(d,d)$ | `Xc = X - X.mean(axis=0)` then `Xc.T @ Xc / (n - 1)` |
| 4 | linear prediction | $\hat y = Xw + b$ | $(n,d)(d,)\to(n,)$ | `X @ w + b` |
| 5 | mean squared error | $\frac1n\sum_i (y_i-\hat y_i)^2$ | $(n,),(n,)\to()$ | `((y - (X @ w + b)) ** 2).mean()` |
| 6 | gradient of the MSE | $\frac2n X^\top(Xw+b-y)$ | $(d,n)(n,)\to(d,)$ | `2 / n * X.T @ (X @ w + b - y)` |
| 7 | normal equation | $w = (X^\top X)^{-1}X^\top y$ | $(d,d),(d,)\to(d,)$ | `np.linalg.solve(X.T @ X, X.T @ y)` |
| 8 | softmax of each row | $p_{ik} = e^{z_{ik}} / \sum_j e^{z_{ij}}$ | $(m,K)\to(m,K)$ | `E = np.exp(Z - Z.max(axis=1, keepdims=True))` then `E / E.sum(axis=1, keepdims=True)` |
| 9 | cosine similarity, all pairs | $\dfrac{p_i\cdot p_k}{\lVert p_i\rVert\,\lVert p_k\rVert}$ | $(m,d)\to(m,m)$ | `U = P / np.linalg.norm(P, axis=1, keepdims=True)` then `U @ U.T` |
| 10 | squared distance, all pairs | $\lVert p_i\rVert^2 + \lVert p_k\rVert^2 - 2\,p_i\cdot p_k$ | $(m,d)\to(m,m)$ | `s = (P ** 2).sum(axis=1)` then `s[:, None] + s[None, :] - 2 * P @ P.T` |

Rows 8 to 10 use the three shape tools of this lesson: `keepdims=True` keeps the row sums as a column so that they broadcast, `U @ U.T` multiplies the table by its own transpose to give one entry for every pair of rows, and `s[:, None] + s[None, :]` adds a column to a row to give $(m, m)$ on purpose. The softmax subtracts the row maximum first, which does not change the answer and prevents an overflow; [lesson 04](../04-floating-point-and-numerical-stability/README.md) measures why.

```python
"""Ten common formulas, each as maths, shapes and NumPy code, executed and compared with a slow loop version.

Constructed data: X is (6, 3), y is (6,), w is (3,), Z holds 4 rows of 5 scores, P holds 5 points in 3 dimensions.
Each formula is a string of NumPy code; the program runs the string, runs a loop version written with plain lists, and prints the biggest difference.
"""
import math

import numpy as np

print("numpy", np.__version__)
rng = np.random.default_rng(0)
n, d = 6, 3
X = rng.normal(size=(n, d)).round(2)
y = rng.normal(size=n).round(2)
w = np.array([0.5, -1.0, 2.0])
b = 0.25
Z = rng.normal(scale=2.0, size=(4, 5)).round(2)
P = rng.normal(size=(5, 3)).round(2)
rows_X, rows_Z, rows_P = X.tolist(), Z.tolist(), P.tolist()
wl, yl = w.tolist(), y.tolist()


# ---- the slow versions: plain Python lists and loops, written from the sums in the formulas -------------------------------
def mean_loop():
    return [sum(rows_X[i][j] for i in range(n)) / n for j in range(d)]


def var_loop():
    mu = mean_loop()
    return [sum((rows_X[i][j] - mu[j]) ** 2 for i in range(n)) / n for j in range(d)]


def cov_loop():
    mu = mean_loop()
    return [[sum((rows_X[i][j] - mu[j]) * (rows_X[i][k] - mu[k]) for i in range(n)) / (n - 1) for k in range(d)] for j in range(d)]


def predict_loop():
    return [sum(rows_X[i][j] * wl[j] for j in range(d)) + b for i in range(n)]


def mse_loop():
    pred = predict_loop()
    return sum((yl[i] - pred[i]) ** 2 for i in range(n)) / n


def grad_loop():
    pred = predict_loop()
    return [2 / n * sum((pred[i] - yl[i]) * rows_X[i][j] for i in range(n)) for j in range(d)]


def solve_loop():
    """Normal equations (X^T X) w = X^T y, solved by Gaussian elimination with partial pivoting."""
    A = [[sum(rows_X[i][j] * rows_X[i][k] for i in range(n)) for k in range(d)] + [sum(rows_X[i][j] * yl[i] for i in range(n))] for j in range(d)]
    for c in range(d):
        p = max(range(c, d), key=lambda r: abs(A[r][c]))
        A[c], A[p] = A[p], A[c]
        for r in range(c + 1, d):
            f = A[r][c] / A[c][c]
            A[r] = [A[r][t] - f * A[c][t] for t in range(d + 1)]
    out = [0.0] * d
    for r in range(d - 1, -1, -1):
        out[r] = (A[r][d] - sum(A[r][t] * out[t] for t in range(r + 1, d))) / A[r][r]
    return out


def softmax_loop():
    out = []
    for row in rows_Z:
        m = max(row)
        e = [math.exp(v - m) for v in row]
        out.append([t / sum(e) for t in e])
    return out


def cosine_loop():
    norm = [math.sqrt(sum(t * t for t in row)) for row in rows_P]
    return [[sum(rows_P[i][t] * rows_P[k][t] for t in range(3)) / (norm[i] * norm[k]) for k in range(5)] for i in range(5)]


def dist_loop():
    return [[sum((rows_P[i][t] - rows_P[k][t]) ** 2 for t in range(3)) for k in range(5)] for i in range(5)]


# ---- name, maths, shapes, the NumPy code, the loop version --------------------------------------------------------------
formulas = [
    ("column mean", "mu_j = (1/n) sum_i X_ij", "(n,d) -> (d,)", "out = X.mean(axis=0)", mean_loop),
    ("column variance", "(1/n) sum_i (X_ij - mu_j)^2", "(n,d) -> (d,)", "out = X.var(axis=0)", var_loop),
    ("covariance matrix", "S = (X-mu)^T (X-mu) / (n-1)", "(d,n)(n,d) -> (d,d)", "Xc = X - X.mean(axis=0); out = Xc.T @ Xc / (n - 1)", cov_loop),
    ("linear prediction", "y_hat = X w + b", "(n,d)(d,) -> (n,)", "out = X @ w + b", predict_loop),
    ("mean squared error", "(1/n) sum_i (y_i - y_hat_i)^2", "(n,),(n,) -> ()", "out = ((y - (X @ w + b)) ** 2).mean()", mse_loop),
    ("gradient of the MSE", "(2/n) X^T (X w + b - y)", "(d,n)(n,) -> (d,)", "out = 2 / n * X.T @ (X @ w + b - y)", grad_loop),
    ("normal equation", "w = (X^T X)^-1 X^T y", "(d,d),(d,) -> (d,)", "out = np.linalg.solve(X.T @ X, X.T @ y)", solve_loop),
    ("softmax of each row", "e^z_ik / sum_j e^z_ij", "(m,K) -> (m,K)", "E = np.exp(Z - Z.max(axis=1, keepdims=True)); out = E / E.sum(axis=1, keepdims=True)", softmax_loop),
    ("cosine similarity of all pairs", "p_i . p_k / (|p_i| |p_k|)", "(m,d) -> (m,m)", "U = P / np.linalg.norm(P, axis=1, keepdims=True); out = U @ U.T", cosine_loop),
    ("squared distance of all pairs", "|p_i|^2 + |p_k|^2 - 2 p_i . p_k", "(m,d) -> (m,m)", "s = (P ** 2).sum(axis=1); out = s[:, None] + s[None, :] - 2 * P @ P.T", dist_loop),
]

print(f"\n{'formula':<32}{'shapes':<22}{'output shape':<14}{'largest difference from the loop'}")
for name, maths, shapes, code, loop in formulas:
    scope = {"np": np, "X": X, "y": y, "w": w, "b": b, "Z": Z, "P": P, "n": n}
    exec(code, scope)
    out = scope["out"]
    gap = np.max(np.abs(np.asarray(out, dtype=float) - np.asarray(loop(), dtype=float)))
    print(f"{name:<32}{shapes:<22}{str(np.shape(out)):<14}{gap:.2e}")

# Two checks that the numbers are not just equal to each other but right.
mu = X.mean(axis=0)
print("\nnp.cov agrees with the covariance matrix:", np.allclose((X - mu).T @ (X - mu) / (n - 1), np.cov(X, rowvar=False)))
w_ls = np.linalg.lstsq(X, y, rcond=None)[0]
print("the normal-equation solution agrees with lstsq:", np.allclose(np.linalg.solve(X.T @ X, X.T @ y), w_ls))
mse = lambda v: ((y - (X @ v + b)) ** 2).mean()
h = 1e-6
fd = np.array([(mse(w + h * np.eye(d)[j]) - mse(w - h * np.eye(d)[j])) / (2 * h) for j in range(d)])
print("the gradient agrees with central differences:", np.allclose(2 / n * X.T @ (X @ w + b - y), fd, atol=1e-6), " (largest gap %.1e)" % np.max(np.abs(2 / n * X.T @ (X @ w + b - y) - fd)))
s = (P ** 2).sum(axis=1)
D = s[:, None] + s[None, :] - 2 * P @ P.T
print(f"the distance matrix: largest diagonal entry {np.abs(np.diag(D)).max():.1e} (it should be 0), smallest entry {D.min():.1e} (a squared distance cannot be negative)")
E = np.exp(Z - Z.max(axis=1, keepdims=True))
print("rows of the softmax add to 1:", np.allclose((E / E.sum(axis=1, keepdims=True)).sum(axis=1), 1.0))
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0

formula                         shapes                output shape  largest difference from the loop
column mean                     (n,d) -> (d,)         (3,)          1.11e-16
column variance                 (n,d) -> (d,)         (3,)          2.22e-16
covariance matrix               (d,n)(n,d) -> (d,d)   (3, 3)        2.22e-16
linear prediction               (n,d)(d,) -> (n,)     (6,)          4.44e-16
mean squared error              (n,),(n,) -> ()       ()            2.22e-16
gradient of the MSE             (d,n)(n,) -> (d,)     (3,)          2.22e-16
normal equation                 (d,d),(d,) -> (d,)    (3,)          6.66e-16
softmax of each row             (m,K) -> (m,K)        (4, 5)        5.55e-17
cosine similarity of all pairs  (m,d) -> (m,m)        (5, 5)        3.33e-16
squared distance of all pairs   (m,d) -> (m,m)        (5, 5)        1.78e-15

np.cov agrees with the covariance matrix: True
the normal-equation solution agrees with lstsq: True
the gradient agrees with central differences: True  (largest gap 2.9e-10)
the distance matrix: largest diagonal entry 8.9e-16 (it should be 0), smallest entry -8.9e-16 (a squared distance cannot be negative)
rows of the softmax add to 1: True
```

What to notice:

- **All ten agree with their loops** to within 1.8e-15, the size of the last digit of a float.
- **Three of them also agree with an outside reference:** `np.cov` for the covariance matrix, `lstsq` for the normal equation and central differences for the gradient (largest gap 2.9e-10, which is rounding in the difference of two nearly equal losses divided by 2e-6; lesson 04 measures that effect). Agreeing with a loop shows that the translation is right; agreeing with an independent method shows that the formula is.
- **The distance formula is exact in maths and not in floats.** The expanded form gave a smallest entry of -8.9e-16 and a diagonal of 8.9e-16, where a squared distance must be at least 0 and the diagonal exactly 0. Code that takes a square root of such a matrix needs `np.maximum(D, 0)` first.
- **The rows of the softmax add to 1.**

---

## 7. einsum: Reading Sums by Their Indices (Hands-on)

`np.einsum` writes a formula as its indices. Give each axis of each input a letter, put the letters of the output after an arrow, and every letter that is not in the output is summed over. NumPy's documentation describes it as evaluating "the Einstein summation convention on the operands". It is the sum sign, typed.

```python
"""np.einsum: write the indices of the formula, say which ones are kept. Each line is a formula, its einsum string and the usual NumPy form.

Rule: an index that appears in the inputs but not after the arrow is summed over. Constructed small arrays.
"""
import numpy as np

print("numpy", np.__version__)
rng = np.random.default_rng(1)
A = rng.integers(0, 5, size=(2, 3)).astype(float)       # (2, 3)
B = rng.integers(0, 5, size=(3, 2)).astype(float)       # (3, 2)
v = rng.integers(0, 5, size=3).astype(float)            # (3,)
u = rng.integers(0, 5, size=3).astype(float)            # (3,)
M = rng.integers(0, 5, size=(3, 3)).astype(float)       # (3, 3)
batch = rng.integers(0, 5, size=(4, 2, 3)).astype(float)  # (4, 2, 3)

rows = [
    ("sum_i v_i u_i            (dot product)", "i,i->", np.einsum("i,i->", v, u), v @ u),
    ("sum_j A_ij v_j           (matrix times vector)", "ij,j->i", np.einsum("ij,j->i", A, v), A @ v),
    ("sum_j A_ij B_jk          (matrix product)", "ij,jk->ik", np.einsum("ij,jk->ik", A, B), A @ B),
    ("A_ji                     (transpose)", "ij->ji", np.einsum("ij->ji", A), A.T),
    ("sum_i M_ii               (trace)", "ii->", np.einsum("ii->", M), np.trace(M)),
    ("sum_ij A_ij A_ij         (sum of squares of a matrix)", "ij,ij->", np.einsum("ij,ij->", A, A), (A * A).sum()),
    ("sum_j A_ij A_ij          (squared length of each row)", "ij,ij->i", np.einsum("ij,ij->i", A, A), (A * A).sum(axis=1)),
    ("v_i u_j                  (outer product)", "i,j->ij", np.einsum("i,j->ij", v, u), np.outer(v, u)),
    ("sum_ij v_i M_ij v_j      (quadratic form)", "i,ij,j->", np.einsum("i,ij,j->", v, M, v), v @ M @ v),
    ("sum_j batch_bij B_jk     (a batch of matrix products)", "bij,jk->bik", np.einsum("bij,jk->bik", batch, B), batch @ B),
]
print(f"\n{'formula':<54}{'einsum string':<14}{'result shape':<14}same as NumPy form?")
for formula, string, got, expected in rows:
    print(f"{formula:<54}{string:<14}{str(np.shape(got)):<14}{np.allclose(got, expected)}")

# Reading rule on one line: 'ij,jk->ik'. i and k are named after the arrow, so they stay. j is not, so it is summed.
print("\n'ij,jk->ik' keeps i and k, sums j:", np.einsum("ij,jk->ik", A, B).shape, "= (rows of A, columns of B)")
print("'ij,jk->'   keeps nothing, sums everything:", np.einsum("ij,jk->", A, B), "(a single number)")
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0

formula                                               einsum string result shape  same as NumPy form?
sum_i v_i u_i            (dot product)                i,i->         ()            True
sum_j A_ij v_j           (matrix times vector)        ij,j->i       (2,)          True
sum_j A_ij B_jk          (matrix product)             ij,jk->ik     (2, 2)        True
A_ji                     (transpose)                  ij->ji        (3, 2)        True
sum_i M_ii               (trace)                      ii->          ()            True
sum_ij A_ij A_ij         (sum of squares of a matrix) ij,ij->       ()            True
sum_j A_ij A_ij          (squared length of each row) ij,ij->i      (2,)          True
v_i u_j                  (outer product)              i,j->ij       (3, 3)        True
sum_ij v_i M_ij v_j      (quadratic form)             i,ij,j->      ()            True
sum_j batch_bij B_jk     (a batch of matrix products) bij,jk->bik   (4, 2, 2)     True

'ij,jk->ik' keeps i and k, sums j: (2, 2) = (rows of A, columns of B)
'ij,jk->'   keeps nothing, sums everything: 70.0 (a single number)
```

What to notice:

- **Read it as a loop.** `'ij,jk->ik'` says: for every `i` and `k`, add up `A[i, j] * B[j, k]` over `j`. `i` and `k` are after the arrow, so they stay; `j` is not, so it is summed. The result has shape (rows of A, columns of B), which is the shape rule of Section 2 read off the string.
- **Repeating a letter in one input takes the diagonal.** `'ii->'` is the trace.
- **An empty output sums everything**: `'ij,jk->'` gave the single number 70.0.
- **All ten lines match the NumPy forms.** Use `einsum` when the matrix form is awkward (a batch, a quadratic form $v^\top M v$, a contraction over three arrays), and `@` when it is plain: `A @ B` is easier to read than `'ij,jk->ik'`.

---

## 8. Common Mistakes and How to Fix Them (Hands-on)

Four bugs; three run without any error. Each is run on constructed numbers.

```python
"""Four shape and axis bugs. Three of them run without an error and give a wrong number. Constructed data, seeded."""
import numpy as np

print("numpy", np.__version__)
rng = np.random.default_rng(3)
n = 5
y_true = np.array([1.0, 2.0, 3.0, 4.0, 5.0])
y_pred = np.array([1.5, 2.0, 2.0, 4.5, 5.5])

# 1. A target that arrives as a column (n, 1), and predictions as (n,). The difference is (n, n), and the mean runs over n * n pairs.
y_col = y_true.reshape(n, 1)
print("1. mean squared error, same numbers, different shapes")
print("   y (n,) - y_hat (n,)   :", round(float(((y_true - y_pred) ** 2).mean()), 4), "  shape of the difference", (y_true - y_pred).shape)
print("   y (n,1) - y_hat (n,)  :", round(float(((y_col - y_pred) ** 2).mean()), 4), "  shape of the difference", (y_col - y_pred).shape, " <- no error, wrong number")

# 2. The gradient with the transpose in the wrong place.
X = rng.normal(size=(n, 3))
residual = rng.normal(size=n)
print("\n2. gradient X.T @ residual, with and without the transpose")
print("   X.T @ residual has shape", (X.T @ residual).shape, " (one number per feature: right)")
try:
    X @ residual
except ValueError as error:
    print("   X @ residual:", str(error).split(" with gufunc")[0], "...  (loud, so easy)")

# 3. * for @ on square matrices: both legal, different answers.
A = np.array([[1.0, 2.0], [3.0, 4.0]])
W = np.array([[0.5, 0.0], [0.0, 2.0]])
print("\n3. A * W is", (A * W).tolist(), "but A @ W is", (A @ W).tolist(), " (no error either way: both shapes are (2, 2))")

# 4. The wrong axis on a square table: the shape check cannot see it.
T = np.array([[1.0, 2.0, 3.0],
              [4.0, 5.0, 6.0],
              [7.0, 8.0, 9.0]])
print("\n4. mean over axis 0 (per column):", T.mean(axis=0), " mean over axis 1 (per row):", T.mean(axis=1))
print("   both have shape (3,), so an assert on the shape passes either way: say which axis you mean in a comment or a test")
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0
1. mean squared error, same numbers, different shapes
   y (n,) - y_hat (n,)   : 0.35   shape of the difference (5,)
   y (n,1) - y_hat (n,)  : 4.55   shape of the difference (5, 5)  <- no error, wrong number

2. gradient X.T @ residual, with and without the transpose
   X.T @ residual has shape (3,)  (one number per feature: right)
   X @ residual: matmul: Input operand 1 has a mismatch in its core dimension 0, ...  (loud, so easy)

3. A * W is [[0.5, 0.0], [0.0, 8.0]] but A @ W is [[0.5, 4.0], [1.5, 8.0]]  (no error either way: both shapes are (2, 2))

4. mean over axis 0 (per column): [4. 5. 6.]  mean over axis 1 (per row): [2. 5. 8.]
   both have shape (3,), so an assert on the shape passes either way: say which axis you mean in a comment or a test
```

| Mistake | What you see | Fix |
|---|---|---|
| **A column target with a flat prediction**, `(n, 1) - (n,)` | A mean squared error of 4.55 where the right answer is 0.35, difference of shape `(5, 5)`, no error | Make the shapes equal before subtracting: `y.ravel()` or `y.reshape(-1)`, and `assert y.shape == y_hat.shape` |
| **The transpose in the wrong place**, `X @ residual` | `ValueError: matmul: Input operand 1 has a mismatch in its core dimension 0`: loud, easy | `X.T @ residual`, which has shape `(3,)`, one number per feature |
| **`*` for `@`** on matching square shapes | `A * W` is `[[0.5, 0.0], [0.0, 8.0]]`, `A @ W` is `[[0.5, 4.0], [1.5, 8.0]]` | Say which you mean; use `@` for row by column |
| **The wrong axis on a square table** | `mean(axis=0)` is `[4, 5, 6]` and `mean(axis=1)` is `[2, 5, 8]`, both of shape `(3,)` | A shape assert cannot see it: name the axis in a comment, and test on a non-square table |

One more, found by running a standardisation on a table (the Practice section uses it): `(X - X.mean(axis=1)) / X.std(axis=1)` on a table of shape `(4, 3)` fails with the broadcast error, and on a table of shape `(3, 3)` runs and standardises the wrong thing. **A test table that is square hides axis mistakes: use shapes whose numbers are all different, such as `(4, 3)`.**

---

## 9. Practice (Hands-on, then Advanced)

### Conceptual questions

1. Why does a matrix product need the inner numbers to match, and why do those numbers vanish?
2. What is the difference between an array of shape `(d,)` and one of shape `(d, 1)`, and what does `x.T` do to each?
3. `A * B` and `A @ B` both run on two $(2, 2)$ matrices. How do you decide which one a formula means?

<details>
<summary>Answers</summary>

1. Each entry of the product is a dot product of a row of the left matrix with a column of the right one, and a dot product needs two lists of the same length. The summed index is used up by the sum, so it does not appear in the answer (Section 1).
2. `(d,)` is a 1-D array with no row or column orientation, and `x.T` of it is the same array. `(d, 1)` is a column, and its transpose has shape `(1, d)`, a row (Section 2).
3. Look at the indices. $A_{ij}B_{ij}$ with no summed index is entry by entry, `*`. $\sum_k A_{ik}B_{kj}$ with a summed index is row by column, `@` (Section 4).

</details>

### Numerical questions

4. What is the shape of `(5, 4, 3) @ (3, 2)`, and of `X.T @ X` when `X` has shape `(100, 3)`?
5. How many multiply-adds does `(1000, 20) @ (20, 3)` need? (A product of shapes $(n, k)$ and $(k, m)$ needs $n \cdot k \cdot m$.)

<details>
<summary>Answers</summary>

4. `(5, 4, 2)`: the 3 matches and vanishes, and the stack of 5 stays (Section 2). `X.T @ X` is $(3, 100)(100, 3) = (3, 3)$.
5. $1000 \cdot 20 \cdot 3 = 60{,}000$.

</details>

### Implementation and debugging

6. **Find the bug.** The program standardises the columns of a table of shape `(4, 3)`. It raises an error. Fix it, and say what the same line does on a `(3, 3)` table.
7. **Implement.** Write `cosine_matrix(P)` for a table `P` of shape `(m, d)`, with a shape written beside every line and an assert on each, and check it on three points.

```python
"""Find the bug: standardise each column of X (subtract the column mean, divide by the column standard deviation)."""
import numpy as np

X = np.array([[1.0, 10.0, 100.0],
              [2.0, 20.0, 300.0],
              [3.0, 30.0, 200.0],
              [4.0, 60.0, 400.0]])           # (4, 3)

try:
    Z = (X - X.mean(axis=1)) / X.std(axis=1)       # the buggy line
except ValueError as error:
    print("buggy :", error)

Z = (X - X.mean(axis=0)) / X.std(axis=0)           # the fix: axis 0 gives one mean per column
print("fixed : shape", Z.shape, " column means", Z.mean(axis=0).round(12), " column spreads", Z.std(axis=0).round(12))

# On a square table the buggy line runs and is wrong.
S = X[:3]                                          # (3, 3)
wrong = (S - S.mean(axis=1)) / S.std(axis=1)
right = (S - S.mean(axis=0)) / S.std(axis=0)
print("\nsquare table (3, 3): buggy column means", wrong.mean(axis=0).round(3), " fixed column means", right.mean(axis=0).round(12))
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
buggy : operands could not be broadcast together with shapes (4,3) (4,) 
fixed : shape (4, 3)  column means [ 0. -0.  0.]  column spreads [1. 1. 1.]

square table (3, 3): buggy column means [-0.783 -0.64   1.403]  fixed column means [0. 0. 0.]
```

<details>
<summary>Answers</summary>

6. `X.mean(axis=1)` has shape `(4,)`, which cannot broadcast with the `(4, 3)` table (3 against 4). Axis 0 gives one mean per column, shape `(3,)`, which does. After the fix the column means are 0 and the column spreads 1. On a `(3, 3)` table the buggy line runs and gives column means of -0.783, -0.64 and 1.403 instead of 0: wrong, with no error.
7. The solution:

```python
"""Solution to implementation exercise 7: cosine similarity of every pair of rows, with the shape beside every symbol and an assert on each."""
import numpy as np

print("numpy", np.__version__)


def cosine_matrix(P):
    """C_ik = (p_i . p_k) / (|p_i| |p_k|) for the rows p_i of P.  P: (m, d)  ->  C: (m, m)."""
    assert P.ndim == 2, f"P must be (m, d), got {P.shape}"
    m, d = P.shape
    norms = np.linalg.norm(P, axis=1, keepdims=True)          # (m, 1): one length per row, kept as a column
    assert norms.shape == (m, 1)
    U = P / norms                                             # (m, d) / (m, 1) -> (m, d): each row has length 1
    C = U @ U.T                                               # (m, d) @ (d, m) -> (m, m)
    assert C.shape == (m, m)
    return C


P = np.array([[1.0, 0.0],
              [1.0, 1.0],
              [0.0, 2.0]])
C = cosine_matrix(P)
print(C.round(4))

# The same numbers by loop, from the formula.
loop = [[sum(P[i, t] * P[k, t] for t in range(2)) / (np.hypot(*P[i]) * np.hypot(*P[k])) for k in range(3)] for i in range(3)]
print("largest difference from the loop:", f"{np.max(np.abs(C - np.array(loop))):.1e}")
print("a vector of shape (3,) is refused:", end=" ")
try:
    cosine_matrix(np.array([1.0, 2.0, 3.0]))
except AssertionError as error:
    print(error)
```

```text
numpy 2.6.0
[[1.     0.7071 0.    ]
 [0.7071 1.     0.7071]
 [0.     0.7071 1.    ]]
largest difference from the loop: 0.0e+00
a vector of shape (3,) is refused: P must be (m, d), got (3,)
```

The diagonal is 1 (each row is as similar to itself as possible) and the off-diagonal 0.7071 is the cosine of 45 degrees, for the points $(1, 0)$ and $(1, 1)$. The matrix is symmetric, as it must be.

</details>

### A decision scenario

8. *A constructed scenario, not a documented incident.* A teammate's training loss falls to a plausible value but the model's predictions are nearly constant. The loss is computed as `((y - model(X)) ** 2).mean()`, and `y` was read from a table with `df[["target"]]` (double brackets). What do you ask for?

<details>
<summary>Answer</summary>

Ask for `y.shape` and `model(X).shape`. Double brackets give a column of shape `(n, 1)`, the model returns `(n,)`, and the difference is `(n, n)`: the loss averages over every pairing of a target with a prediction, which a model can lower only by predicting the mean of the targets for everyone. The run in Section 8 shows the same effect on a small example (0.35 against 4.55). The fix is one line, `y = df["target"].to_numpy()` or `.ravel()`, and the lasting fix is an assert that the two shapes are equal inside the loss function.

</details>

### Independent exercise

9. Translate the ridge solution $w = (X^\top X + \lambda I)^{-1} X^\top y$ with the shape beside every symbol, assert each shape, and compare with scikit-learn's `Ridge`. In scikit-learn 1.10 the penalty strength is called `alpha`.

<details>
<summary>Solution</summary>

```python
"""Independent exercise: the ridge solution w = (X^T X + lambda I)^-1 X^T y, with the shape beside every symbol, against scikit-learn.

Constructed data. In scikit-learn 1.10 the penalty strength of Ridge is called alpha and it plays the role of lambda here.
"""
import numpy as np
import sklearn
from sklearn.linear_model import Ridge

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
rng = np.random.default_rng(7)
n, d, lam = 50, 4, 2.0
X = rng.normal(size=(n, d))                                   # X: (n, d)
y = X @ np.array([1.0, -2.0, 0.5, 0.0]) + rng.normal(scale=0.3, size=n)   # y: (n,)

XtX = X.T @ X                                                 # (d, n) @ (n, d) -> (d, d)
A = XtX + lam * np.eye(d)                                     # (d, d) + a scalar times (d, d) -> (d, d)
rhs = X.T @ y                                                 # (d, n) @ (n,) -> (d,)
w = np.linalg.solve(A, rhs)                                   # (d, d), (d,) -> (d,)
for name, arr, shape in [("X.T @ X", XtX, (d, d)), ("X.T @ X + lam I", A, (d, d)), ("X.T @ y", rhs, (d,)), ("w", w, (d,))]:
    assert arr.shape == shape, (name, arr.shape)
print("shapes checked: X.T @ X", XtX.shape, ", X.T @ y", rhs.shape, ", w", w.shape)
print("our w        :", w.round(4))

model = Ridge(alpha=lam, fit_intercept=False).fit(X, y)
print("sklearn Ridge:", model.coef_.round(4))
print("largest difference:", f"{np.max(np.abs(w - model.coef_)):.1e}")

# Loop check of one entry of X^T X: sum over the rows of X_i0 * X_i1.
print("\nentry (0, 1) of X.T @ X by loop:", round(sum(X[i, 0] * X[i, 1] for i in range(n)), 6), " by NumPy:", round(float(XtX[0, 1]), 6))
```

```text
numpy 2.6.0  scikit-learn 1.10.0
shapes checked: X.T @ X (4, 4) , X.T @ y (4,) , w (4,)
our w        : [ 0.8721 -1.9633  0.5083 -0.0083]
sklearn Ridge: [ 0.8721 -1.9633  0.5083 -0.0083]
largest difference: 1.1e-16

entry (0, 1) of X.T @ X by loop: 0.451767  by NumPy: 0.451767
```

The new symbol is $\lambda I$: a number times an identity matrix of shape `(d, d)`, built with `np.eye(d)`, which is added to $X^\top X$ of shape $(d, d)$. The two answers agree to 1.1e-16 with `fit_intercept=False`, because the formula has no intercept.

</details>

### Interview questions

#### Beginner

> [!interview]
> What are the shapes in `X @ w + b` for a linear model, and what does each one mean?

<details><summary>What a strong answer covers</summary>

- `X` is `(n, d)`: one row per example, one column per feature. `w` is `(d,)`: one weight per feature. `X @ w` is `(n,)`: one score per example. `b` is a single number, broadcast to every score.
- The rule: the inner `d` matches and vanishes; the outer `n` stays.
- Mention an assert on the shapes.

</details>

> [!interview]
> What is the difference between `*` and `@` in NumPy?

<details><summary>What a strong answer covers</summary>

- `*` multiplies entry by entry and needs equal or broadcastable shapes; `@` is the matrix product, row by column, and needs matching inner numbers.
- They give different answers on the same two square matrices (`[[0, 2], [3, 0]]` against `[[2, 1], [4, 3]]` in Section 4), so the wrong one runs without an error.

</details>

#### Intermediate

> [!interview]
> A loss function returns a value that looks reasonable but training does not converge. You suspect a shape bug. Where do you look?

<details><summary>What a strong answer covers</summary>

- Print the shape of every array that enters the loss. A target of shape `(n, 1)` against predictions of shape `(n,)` broadcasts to `(n, n)` with no error.
- Add `assert y.shape == y_hat.shape` inside the loss. Compare the vectorised loss with a loop on three rows.
- Say how you would test an axis choice: on a non-square table, since a square one hides it.

</details>

> [!interview]
> How would you compute the pairwise squared distances of $m$ points without a double loop, and what can go wrong?

<details><summary>What a strong answer covers</summary>

- Expand the square: $\lVert p_i - p_k\rVert^2 = \lVert p_i\rVert^2 + \lVert p_k\rVert^2 - 2\,p_i\cdot p_k$. In NumPy: `s = (P ** 2).sum(axis=1)`, then `s[:, None] + s[None, :] - 2 * P @ P.T`, shape `(m, m)`.
- It is a few big matrix products instead of $m^2$ small loops.
- The expanded form can return tiny negative values (the run gave -8.9e-16) and a diagonal that is not exactly 0, so clip at 0 before a square root.

</details>

#### Advanced

> [!interview]
> Why can the order of a chain of matrix products matter for speed but not for the answer, and how do you choose?

<details><summary>What a strong answer covers</summary>

- Matrix multiplication is associative, so any order gives the same result up to rounding (the largest difference was 3.0e-13 at size 200 in Section 10).
- The cost is not: $(n,n)(n,n)(n,)$ costs $n^3 + n^2$ multiply-adds from the left and $2n^2$ from the right; with $n = 1000$ that is 1,001,000,000 against 2,000,000.
- Multiply the vector in first, or let `np.linalg.multi_dot` or `np.einsum(..., optimize=True)` choose the order. Do not claim a timing: the count of multiply-adds is the evidence.

</details>

> [!interview]
> When would you use `einsum`, and when would you not?

<details><summary>What a strong answer covers</summary>

- It is clearest for contractions with three or more indices, batches and quadratic forms, where the matrix form needs transposes and reshapes.
- Read the string: letters after the arrow stay, others are summed; a repeated letter in one input takes the diagonal.
- For a plain product use `@`; it is shorter. `np.einsum_path` shows the order NumPy would use and its estimate of the cost.

</details>

The 16 quiz questions for this lesson are in the [From maths to NumPy: shapes and translation quiz](/practice/quiz/ml-math-from-maths-to-numpy-shapes/).

---

## 10. The Order of Multiplication and Its Cost (Advanced)

Matrix multiplication is associative, $(AB)v = A(Bv)$, so the two orders give the same answer up to rounding. They do not cost the same. A product of shapes $(n, k)$ and $(k, m)$ needs $n\,k\,m$ multiply-adds, so for two $(1000, 1000)$ matrices and a vector of 1,000 entries the program counts the cost of both orders (an arithmetic count, not a timing) and then asks NumPy for its own estimate:

```python
"""The order of a chain of matrix products changes the cost, not the answer (apart from rounding).

Cost is counted in multiply-adds: an (n, k) @ (k, m) product needs n * k * m of them. This is an arithmetic count, not a timing.
"""
import numpy as np

print("numpy", np.__version__)
n = 1000
count = lambda a, k, m: a * k * m
left = count(n, n, n) + count(n, n, 1)        # (A @ B) @ v : a matrix product, then a matrix-vector product
right = count(n, n, 1) + count(n, n, 1)       # A @ (B @ v) : two matrix-vector products
print(f"A, B are {n} x {n} and v has {n} entries")
print(f"(A @ B) @ v : {left:,} multiply-adds")
print(f"A @ (B @ v) : {right:,} multiply-adds   ({left / right:,.0f} times fewer)")

# The same answer, checked at a smaller size.
rng = np.random.default_rng(0)
A, B, v = rng.normal(size=(200, 200)), rng.normal(size=(200, 200)), rng.normal(size=200)
a, b = (A @ B) @ v, A @ (B @ v)
print(f"\nat 200 x 200 the two orders agree: {np.allclose(a, b)}; the largest difference is {np.max(np.abs(a - b)):.1e}")

# NumPy can choose the order for you: einsum_path reports its estimate of the cost of the naive order and of the best one.
A, B, v = np.zeros((n, n)), np.zeros((n, n)), np.zeros(n)
path, report = np.einsum_path("ij,jk,k->i", A, B, v, optimize="optimal")
print("\nnp.einsum_path chose:", path)
for line in report.splitlines():
    if line.strip().startswith(("Naive scaling", "Optimized scaling", "Naive FLOP", "Optimized FLOP")):
        print(" ", line.strip())

# Where a chain really matters: X^T X w. Forming X^T X first costs n d^2; applying X to w first costs 2 n d.
n_rows, d = 100_000, 50
print(f"\nX is {n_rows:,} x {d}.  (X.T @ X) @ w: {count(d, n_rows, d) + count(d, d, 1):,} multiply-adds;  X.T @ (X @ w): {count(n_rows, d, 1) + count(d, n_rows, 1):,}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0
A, B are 1000 x 1000 and v has 1000 entries
(A @ B) @ v : 1,001,000,000 multiply-adds
A @ (B @ v) : 2,000,000 multiply-adds   (500 times fewer)

at 200 x 200 the two orders agree: True; the largest difference is 3.0e-13

np.einsum_path chose: ['einsum_path', (1, 2), (0, 1)]
  Naive scaling:  3
  Optimized scaling:  2
  Naive FLOP count:  3.000e+09
  Optimized FLOP count:  4.000e+06

X is 100,000 x 50.  (X.T @ X) @ w: 250,002,500 multiply-adds;  X.T @ (X @ w): 10,000,000
```

![Two horizontal bars on a log scale: (A @ B) @ v takes 1,001,000,000 multiply-adds, A @ (B @ v) takes 2,000,000.](images/multiplication-order-cost.svg)

*The same answer at 500 times the cost, because the first order forms a 1,000 by 1,000 matrix that the second never builds.*

What to notice:

- **The count.** $(AB)v$ needs $1000^3 + 1000^2 = 1{,}001{,}000{,}000$ multiply-adds; $A(Bv)$ needs two matrix-vector products, $2 \cdot 1000^2 = 2{,}000{,}000$, which is 500 times fewer.
- **The answers agree.** At size 200 the two orders differ by at most 3.0e-13: rounding, not a different result.
- **NumPy can choose.** `np.einsum_path` picked the order `(1, 2), (0, 1)`: contract `B` with `v` first, then `A`. Its own estimate, in floating-point operations where a multiply-add counts as two, is 4.0e+06 for the chosen order against 3.0e+09 for the naive single loop over all three indices. These numbers are not comparable with the 1,001,000,000 above, which counts the order $(AB)v$ and not the naive triple loop.
- **Where it shows up.** With $X$ of shape $(100000, 50)$, forming $X^\top X$ first and then multiplying by $w$ costs 250,002,500 multiply-adds, and applying $X$ to $w$ first costs 10,000,000. The second order is what a gradient computation does.

---

## Further Reading and Sources

- [NumPy: `numpy.matmul`](https://numpy.org/doc/stable/reference/generated/numpy.matmul.html): the rules for 2-D, N-D and 1-D arguments quoted in Section 2 ("treated as a stack of matrices residing in the last two indexes", "promoted to a matrix by prepending a 1").
- [NumPy: Broadcasting](https://numpy.org/doc/stable/user/basics.broadcasting.html): the rule of Section 5, comparing shapes from the trailing dimension ("Two dimensions are compatible when they are equal, or one of them is 1").
- [NumPy: `numpy.einsum`](https://numpy.org/doc/stable/reference/generated/numpy.einsum.html): the Einstein summation convention and the implicit and explicit modes of Section 7.
- [NumPy: `numpy.einsum_path`](https://numpy.org/doc/stable/reference/generated/numpy.einsum_path.html): "the lowest cost contraction order for an einsum expression", used in Section 10.
- [PEP 465: A dedicated infix operator for matrix multiplication](https://peps.python.org/pep-0465/): why Python has `@`, and the reason `*` and `@` are kept apart.

## Cheat Sheet

> [!cheatsheet] From maths to NumPy
> ### The moves
> - `A @ B`: `(n, d)` with `(d, k)` gives `(n, k)`; the inner numbers match and vanish.
> - `x[:, None]` is a column `(d, 1)`, `x[None, :]` is a row `(1, d)`; `x.T` of a 1-D array does nothing.
> - A sum over index $i$ removes that axis: `X.sum(axis=0)` for $\sum_i X_{ij}$; `keepdims=True` keeps it as size 1.
> - `A * B` is entry by entry, `A @ B` is row by column; `(A @ B).T` is `B.T @ A.T`.
> - `np.einsum('ij,jk->ik', A, B)`: letters after the arrow stay, the others are summed.
> - `assert y.shape == y_hat.shape` before every loss.
>
> ### Decide
> - A formula with a summed index shared by two factors: `@` or `einsum`. No shared index: `*`.
> - A chain with a vector at the end: multiply the vector in first (`A @ (B @ v)`), or let `np.einsum_path` choose.
> - Solving $Aw = b$: `np.linalg.solve(A, b)`, not the inverse.
> - A test table: use unequal numbers of rows and columns, so that an axis mistake raises an error.
>
> ### Numbers worth remembering
> - `(5, 4, 3) @ (3, 2)` is `(5, 4, 2)`; `(1000, 20) @ (20, 3)` costs 60,000 multiply-adds.
> - Mean squared error of the same data: 0.35 with `(n,) - (n,)` and 4.55 with `(n, 1) - (n,)`.
> - Ten formulas against their loops: largest difference 1.8e-15; gradient against central differences: 2.9e-10.
> - $(AB)v$ costs 1,001,000,000 multiply-adds and $A(Bv)$ costs 2,000,000 for $n = 1000$.
>
> ### Traps
> - `(n,) - (n, 1)` broadcasts to `(n, n)` without an error.
> - `X - X.mean(axis=1)` fails on a `(4, 3)` table and quietly standardises the wrong axis on a `(3, 3)` one.
> - `*` instead of `@` on square matrices runs and gives the wrong matrix.
> - The expanded squared distance can return -8.9e-16: clip at 0 before a square root.
>
> ### Before you ship
> - [ ] A shape is written next to every symbol of the formula before any NumPy.
> - [ ] Each product's inner numbers match, and each result's shape is asserted.
> - [ ] The vectorised code was compared with a three-row loop on a non-square table.
> - [ ] No `(n,)` meets an `(n, 1)` by accident.

## Next

Continue to **[Module 01: Norms, Dot Products, Projections, and Cosine Similarity](../01-norms-dot-products-and-cosine-similarity/README.md)**, which takes the dot product of this lesson and asks what it measures: lengths, angles and similarity.

[← Previous Module](../00-vectors-matrices-and-linear-transformations/README.md) | [Track Overview](../README.md) | [Next Module →](../01-norms-dot-products-and-cosine-similarity/README.md)
