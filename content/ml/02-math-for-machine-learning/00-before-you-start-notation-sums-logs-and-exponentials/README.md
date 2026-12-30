# Before You Start: Notation, Sums, Logs and Exponentials

## What You Will Learn

- Read a formula with Greek letters, subscripts, a sum sign and a product sign by turning it into a Python loop and then a NumPy line, and check it with a number you worked out by hand.
- Use the rule "the log of a product is the sum of the logs" to compute a log-likelihood by hand, and show with a run why products of probabilities are replaced by sums of logs (a product of 1,100 fair-coin probabilities is `0.0`, its sum of logs is -762.46).
- Say what `e**x` and `ln x` do, in numbers, and translate formulas with the maths-to-code table of Section 7.

## Before You Start

- You need to read short Python programs: lists, `for` loops, functions and `import math`.
- No maths beyond school arithmetic is assumed. Every symbol is defined where it first appears, and every formula gets a small number worked by hand.
- Optional, for the NumPy lines of Sections 3 and 7: [Track 00, Module 01: NumPy ndarrays, dtypes and memory layout](../../00-python-data-stack-and-eda/01-numpy-ndarrays-dtypes-and-memory-layout/README.md).

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---:|---|
| Core | In 60 Seconds, Why This Matters, 1 to 5 | about 15 minutes | Read a sum, a product, a Greek letter, a log and an exponential as Python |
| Hands-on | 6 to 10 (Practice), and Where Each Idea Is Used Later | about 15 minutes of reading, plus the programs and exercises | Use the maths-to-code table, decode a longer formula, avoid the common slips, and find where each idea returns |
| Advanced | 11 and the advanced interview questions | about 1 minute | Explain why the log never changes the winner and why `log1p` exists |

Reading time counts the prose at 210 words a minute (the site's figure), with code and output left out; running the programs and doing the practice takes longer.

## In 60 Seconds

A formula in a machine-learning book is a short program written in symbols. A subscript is an index, a sum sign is a `for` loop that adds, a product sign is a `for` loop that multiplies, a Greek letter is a variable with a one-letter name, and `ln` and `exp` are two functions that undo each other. The one rule to learn is that the log of a product is the sum of the logs. A long product of small probabilities vanishes in a computer; the sum of their logs does not.

| In the formula | In Python | Example |
|---|---|---|
| $x_i$ | `x[i - 1]` | $x_1$ is `x[0]` |
| $\sum_{i=1}^{n} x_i$ | `sum(x)` or `x.sum()` | 3 + 5 + 4 + 8 = 20 |
| $\prod_{i=1}^{n} p_i$ | `math.prod(p)` or `p.prod()` | 0.9 x 0.8 x 0.5 = 0.36 |
| $e^{x}$ | `math.exp(x)` | `math.exp(2)` = 7.389 |
| $\ln x$ | `math.log(x)` | `math.log(7.389)` = 2.0 |

The check is always the same: the loop, the NumPy line and the number you worked by hand agree.

> [!TIP]
> **The Golden Rule of Reading Maths:** Read a formula as a program: find what is being added or multiplied, over which index, from where to where. Work one small number through it by hand before you run any code. And whenever many probabilities are multiplied, take the log and add.

---

## Why This Matters (Core)

Open any lesson of the next tracks and a line like this appears:

$$\text{MSE} = \frac{1}{n}\sum_{i=1}^{n}\left(y_i - \hat{y}_i\right)^2$$

Many people who fear mathematics fear this line, and would not fear the same thing written as five lines of Python. The two are the same: the notation writes a loop in one line. This lesson is the dictionary. It teaches no machine learning; it teaches the pieces of notation that Tracks 02 and 03 lean on (subscripts and Greek letters, the sum and product signs, exponentials and logarithms), each as a Python loop, a NumPy line and a number worked by hand. The last section says which later lesson uses each piece.

---

## 1. A Formula Read Aloud, by Hand (Core)

**The problem.** Four exam scores, and a model that tried to guess them. We want one number for the typical score and one number for how wrong the guesses were.

| i | 1 | 2 | 3 | 4 |
|---|---:|---:|---:|---:|
| actual score $x_i$ | 3 | 5 | 4 | 8 |
| the model's guess $\hat{y}_i$ | 2 | 6 | 4 | 10 |

The mean first. Read the formula aloud: "one over n, times the sum, for i from 1 to n, of x sub i".

$$\bar{x} = \frac{1}{n}\sum_{i=1}^{n} x_i$$

| Symbol | Meaning | Here |
|---|---|---|
| $x_i$ | the $i$-th number in the list; $i$ is its position, counted from 1 | $x_1 = 3$, $x_4 = 8$ |
| $n$ | how many numbers there are | 4 |
| $\sum_{i=1}^{n}$ | add up what follows, for $i = 1$, then $i = 2$, and so on up to $i = n$ | $3 + 5 + 4 + 8$ |
| $\bar{x}$ | "x bar": the mean, the answer | $20 / 4 = 5$ |

The squared error, the formula from the top of the lesson. The error of one guess is the actual value minus the guess, $y_i - \hat{y}_i$. Square it so that errors in both directions count, add the squares, divide by $n$. For our four rows the errors are $+1, -1, 0, -2$, the squares are $1, 1, 0, 4$, the sum is 6, and $6 / 4 = 1.5$.

Three questions to ask of any formula: what is added (the square of one row's error), over what (the rows, 1 to $n$), and what does the answer mean in the units of the problem (1.5 is in squared score points; its square root, 1.22, says a typical guess is about 1.2 points off). Squaring also means one error of 10 counts as much as 100 errors of 1.

The program does it with a loop, standard library only, so it runs in the page:

```python
"""Reading a formula as a loop: the mean and the mean squared error of four numbers.

Standard library only, so it runs in the page. The four numbers are constructed.
"""
x = [3, 5, 4, 8]          # x_1, x_2, x_3, x_4 in the formula
n = len(x)                # n = 4

# The sum sign, sum of x_i for i = 1 to n, is a for loop that adds.
total = 0
for i in range(1, n + 1):          # maths counts i = 1, 2, ..., n
    total = total + x[i - 1]       # Python counts from 0, so x_i is x[i - 1]
print("sum of x_i        :", total)
print("mean (sum / n)    :", total / n)

# Mean squared error: (1 / n) * sum of (actual_i - guess_i) squared.
actual = [3, 5, 4, 8]
guess = [2, 6, 4, 10]
squares = []
for i in range(n):
    error = actual[i] - guess[i]
    squares.append(error ** 2)
    print(f"i = {i + 1}: actual {actual[i]}, guess {guess[i]:>2}, error {error:+d}, squared {error ** 2}")
print("sum of squares    :", sum(squares))
print("mean squared error:", sum(squares) / n)
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
sum of x_i        : 20
mean (sum / n)    : 5.0
i = 1: actual 3, guess  2, error +1, squared 1
i = 2: actual 5, guess  6, error -1, squared 1
i = 3: actual 4, guess  4, error +0, squared 0
i = 4: actual 8, guess 10, error -2, squared 4
sum of squares    : 6
mean squared error: 1.5
```

What to notice: the loop gives the 20, 5.0, 6 and 1.5 of the hand work. The one thing that is not obvious is `x[i - 1]`: the formula counts from 1, and Python counts from 0 (Section 2).

---

## 2. Greek Letters, Subscripts and Hats (Core)

Mathematicians run out of letters, so they use Greek ones, and put small marks around a letter to say what kind of thing it is. Each is just the name of a variable.

| Letter | Said as | A common use in machine learning | Python-style name |
|---|---|---|---|
| $\alpha$ | alpha | a strength or a step size (for example the regularisation strength in scikit-learn) | `alpha` |
| $\beta$ | beta | a coefficient, or a decay rate such as Adam's $\beta_1$ | `beta` |
| $\eta$ | eta | the learning rate of gradient descent | `eta` or `lr` |
| $\theta$ | theta | all the parameters of a model, together | `theta` |
| $\lambda$ | lambda | a regularisation strength, or an eigenvalue | `lam` (`lambda` is a Python keyword) |
| $\mu$ | mu | the mean | `mu` |
| $\sigma$ | sigma | the standard deviation ($\sigma^2$ is the variance) | `sigma` |
| $\varepsilon$ | epsilon | a very small number | `eps` |
| $\nabla$ | nabla | the gradient (a list of slopes) | `grad` |
| $\Sigma$ | capital sigma | a sum sign, or a covariance matrix: the context tells you | `np.sum`, `cov` |

The same letter can mean different things in different formulas ($\sigma$ is a standard deviation in one lesson and the sigmoid function in another), so look for where a symbol is defined. Marks around a letter:

| Mark | Reads as | Example |
|---|---|---|
| subscript $x_i$ | the $i$-th element | $x_3$ is the third number in a list |
| two subscripts $X_{ij}$ | row $i$, column $j$ | $X_{23}$ is row 2, column 3 of a table |
| superscript $x^2$, or $x^{(i)}$ in brackets | a power; or (in brackets) the $i$-th example | $3^2 = 9$; $x^{(2)}$ is the second row of the data |
| hat $\hat{y}$, bar $\bar{x}$ | a prediction; a mean | $\hat{y}$ is what the model said, $y$ is what happened; $\bar{x} = 5$ above |

**The one trap.** Maths counts from 1 and Python counts from 0, so $x_1$ is `x[0]` and $X_{23}$ is `X[1][2]`. Every off-by-one error in a translated formula comes from this.

```python
"""Subscripts, superscripts and hats, as Python. Standard library only.

Maths counts from 1 and Python counts from 0: this is the first thing to get right when you turn a formula into code.
"""
x = [10, 20, 30, 40]
print("x_1 in maths is x[0] in Python:", x[0])
print("x_4 in maths is x[3] in Python:", x[3])
print("x[4] would be x_5, which does not exist:", end=" ")
try:
    x[4]
except IndexError as error:
    print("IndexError:", error)

# Two subscripts: X_ij is row i, column j. A table is a list of rows.
X = [[1.0, 2.0, 3.0],      # row 1
     [4.0, 5.0, 6.0]]      # row 2
i, j = 2, 3                # X_23 in maths
print(f"X_{i}{j} in maths is X[{i - 1}][{j - 1}] in Python:", X[i - 1][j - 1])

# A superscript is one of two things. x^2 is a power; x^(i) (in brackets) is the i-th example.
value = 3
examples = [[3.0, 1.0], [2.0, 5.0]]       # x^(1) and x^(2): two examples, each with two numbers
print("value ** 2 (a power)            :", value ** 2)
print("examples[1] is x^(2), the 2nd example:", examples[1])

# A hat marks a prediction, a bar a mean. In code they are just names.
y = 7.0                    # y: what happened
y_hat = 6.5                # y-hat: what the model said
print("error y - y_hat:", y - y_hat)
```

**Observed output (Python 3.13.14; the Run button prints the same text):**

```text
x_1 in maths is x[0] in Python: 10
x_4 in maths is x[3] in Python: 40
x[4] would be x_5, which does not exist: IndexError: list index out of range
X_23 in maths is X[1][2] in Python: 6.0
value ** 2 (a power)            : 9
examples[1] is x^(2), the 2nd example: [2.0, 5.0]
error y - y_hat: 0.5
```

---

## 3. The Sum and Product Signs (Core)

![The symbol for the sum of x_i, i from 1 to n, with arrows to its top (where i stops), bottom (where i starts) and body (what is added each time), above the Python for loop it stands for.](images/sum-sign-is-a-loop.svg)

*The sum sign is a `for` loop that adds. The start and the stop sit under and over the sign, and the body sits to its right.*

**The problem.** A model scores a customer by multiplying each of three inputs by a weight and adding: the weights are 0.5, -1 and 2 and the inputs are 4, 3 and 1. In symbols the score is the dot product

$$s = \sum_{i=1}^{3} w_i\, x_i$$

| Symbol | Meaning | Here |
|---|---|---|
| $w_i$ | the weight of input $i$ | 0.5, -1, 2 |
| $x_i$ | input $i$ | 4, 3, 1 |
| $s$ | the score: the answer | to compute |

Substituting: $s = 0.5 \cdot 4 + (-1)\cdot 3 + 2 \cdot 1 = 2 - 3 + 2 = 1$.

The same sign appears with small variations, and each is a small change to the loop:

| Notation | Meaning | Loop |
|---|---|---|
| $\sum_i x_i^2$ | a sum of squares | `sum(v**2 for v in x)` |
| $\sum_{i}\sum_{j} A_{ij}$ | a double sum: two loops, one inside the other | `for i ...: for j ...:` |
| $\sum_{i:\,y_i = 1} x_i$ | only the $i$ where the condition holds | `sum(x[i] for i ... if y[i] == 1)` |
| $\prod_{i=1}^{n} p_i$ | the same as a sum, but multiply | start at 1, then `product *= p[i]` |

A sum over nothing is 0 and a product over nothing is 1, because those are the values a loop starts with.

```python
"""The sum sign and the product sign, unrolled into loops. Standard library only.

The numbers are constructed: three weights, three inputs, three probabilities, a small table.
"""
w = [0.5, -1.0, 2.0]       # w_1, w_2, w_3
x = [4.0, 3.0, 1.0]        # x_1, x_2, x_3

# 1. A dot product: sum over i of w_i * x_i.   0.5*4 + (-1)*3 + 2*1
total = 0.0
for i in range(len(w)):
    total += w[i] * x[i]
print("sum of w_i x_i            :", total)

# 2. A sum of squares: sum over i of x_i squared.   16 + 9 + 1
print("sum of x_i squared        :", sum(v ** 2 for v in x))

# 3. A double sum: sum over i, then over j, of A_ij. Two sums are two loops, one inside the other.
A = [[1, 2, 3],
     [4, 5, 6]]
total = 0
for i in range(2):         # the outer sum: rows
    for j in range(3):     # the inner sum: columns
        total += A[i][j]
print("double sum of A_ij        :", total)

# 4. A sum with a condition under it: sum over the i where y_i = 1 of x_i.
y = [1, 0, 1]
print("sum of x_i where y_i = 1  :", sum(x[i] for i in range(3) if y[i] == 1))

# 5. The product sign: product over i of p_i.   0.9 * 0.8 * 0.5
p = [0.9, 0.8, 0.5]
product = 1.0
for value in p:
    product *= value
print("product of p_i            :", round(product, 4))

# 6. Empty cases. A sum over nothing is 0 and a product over nothing is 1: the starting values of the loops.
print("sum over nothing          :", sum([]))
product = 1
for value in []:
    product *= value
print("product over nothing      :", product)
```

**Observed output (Python 3.13.14; the Run button prints the same text):**

```text
sum of w_i x_i            : 1.0
sum of x_i squared        : 26.0
double sum of A_ij        : 21
sum of x_i where y_i = 1  : 5.0
product of p_i            : 0.36
sum over nothing          : 0
product over nothing      : 1
```

Check against the hand work: 1.0 for the score, 16 + 9 + 1 = 26 for the sum of squares, 21 for the double sum, 4 + 1 = 5 for the conditional sum and 0.36 for the product. The same quantities as one NumPy line each:

```python
"""The same sums as one NumPy line each, checked against the loops of sums_and_products.py."""
import numpy as np

print("numpy", np.__version__)
w = np.array([0.5, -1.0, 2.0])
x = np.array([4.0, 3.0, 1.0])
A = np.array([[1, 2, 3],
              [4, 5, 6]])
y = np.array([1, 0, 1])
p = np.array([0.9, 0.8, 0.5])

print("dot product      :", np.dot(w, x), "  also  w @ x =", w @ x, "  and (w * x).sum() =", (w * x).sum())
print("sum of squares   :", (x ** 2).sum())
print("double sum of A  :", A.sum(), "  sums down each column:", A.sum(axis=0), "  along each row:", A.sum(axis=1))
print("sum where y = 1  :", x[y == 1].sum())
print("product of p     :", round(float(p.prod()), 4))

# The point of the one-liners: they are the same numbers as the loops.
loop = 0.0
for i in range(3):
    loop += w[i] * x[i]
print("\nloop equals numpy:", loop == w @ x)

# Shape of the answer: a sum removes the axis it runs over.
print("A has shape", A.shape, "; A.sum(axis=0) has shape", A.sum(axis=0).shape, "; A.sum(axis=1) has shape", A.sum(axis=1).shape)
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0
dot product      : 1.0   also  w @ x = 1.0   and (w * x).sum() = 1.0
sum of squares   : 26.0
double sum of A  : 21   sums down each column: [5 7 9]   along each row: [ 6 15]
sum where y = 1  : 5.0
product of p     : 0.36

loop equals numpy: True
A has shape (2, 3) ; A.sum(axis=0) has shape (3,) ; A.sum(axis=1) has shape (2,)
```

What to notice: a sum **removes the axis it runs over**. A table with shape (2, 3) summed down its rows (`axis=0`) has shape (3,), one total per column; summed along its columns (`axis=1`) it has shape (2,), one total per row. Which sign sits over which index tells you which axis.

**Predict, run, explain.**

1. **Predict.** In `sums_and_products.py`, change `w` to `[0.5, -1.0, 2.0, 7.0]` and leave `x` with three numbers. What happens to the dot product loop?
2. **Run it.**
3. **Explain** what the message says about the index.

<details>
<summary>Check your prediction</summary>

The loop `for i in range(len(w))` now asks for `x[3]`, which does not exist, so Python raises `IndexError: list index out of range`. The sum sign has the same condition in words: $w_i$ and $x_i$ must both exist for every $i$ from 1 to $n$, so the two lists must be the same length. In NumPy, `w @ x` with lengths 4 and 3 fails with `ValueError: matmul: Input operand 1 has a mismatch in its core dimension 0` (the lesson [From Maths to NumPy](../01-from-maths-to-numpy-matrix-shapes-and-translation/README.md) reads such messages).

</details>

---

## 4. Exponentials: e to the x (Core)

**The problem.** A balance of 1 grows by 100% interest. If the interest is added once a year, it becomes 2. If it is added half-yearly, in two steps of 50%, it becomes $1.5^2 = 2.25$. If it is added in $n$ equal steps, it becomes $(1 + 1/n)^n$, and as $n$ grows that settles on a number we call $e$, about 2.71828. The function $e^{x}$ ("e to the x", written `exp(x)` in code) is the result of continuous growth.

Why machine learning uses it:

- **It is always positive**, even for a very negative $x$. That is how a score of any sign becomes a weight that can be a probability, which the sigmoid and the softmax of later lessons do.
- **A sum in the exponent is a product outside:** $e^{a+b} = e^{a}\,e^{b}$. Adding 1 to $x$ multiplies the result by $e$.
- **It grows very fast.** $e^{10}$ is 22,026 and $e^{50}$ is about $5 \times 10^{21}$: good for separating scores, and a danger, because it overflows (Section 9 and lesson 04).

```python
"""The exponential function e**x: where e comes from, how fast it grows, and the rule e**(a+b) = e**a * e**b. Standard library only."""
import math

# Where e comes from: compound 100% interest n times a year, each time adding 1/n of the balance. (1 + 1/n) ** n settles down.
print("   n   (1 + 1/n) ** n")
for n in (1, 2, 10, 100, 1000, 1_000_000):
    print(f"{n:>8}   {(1 + 1 / n) ** n:.6f}")
print(f"math.e = {math.e:.6f}")

# Growth: adding 1 to x multiplies e**x by e (about 2.718), so equal steps give equal ratios.
print("\n  x           e**x   ratio to the row above")
previous = None
for x in (0, 1, 2, 3, 4, 5):
    value = math.exp(x)
    ratio = "" if previous is None else f"{value / previous:.3f}"
    print(f"{x:>3}  {value:>14,.2f}   {ratio}")
    previous = value
for x in (10, 20, 50):
    print(f"{x:>3}  {math.exp(x):>14,.0f}")

# The rule that makes exponentials useful: a sum in the exponent is a product outside.
a, b = 2.0, 3.0
print(f"\ne**({a} + {b}) = {math.exp(a + b):.4f}   e**{a} * e**{b} = {math.exp(a) * math.exp(b):.4f}")

# Whatever x is, e**x is positive. That is why exp turns any score into something that can be a probability weight.
print("e**x for x = -10, -1, 0:", [round(math.exp(x), 6) for x in (-10, -1, 0)])
```

**Observed output (Python 3.13.14; the Run button prints the same text):**

```text
   n   (1 + 1/n) ** n
       1   2.000000
       2   2.250000
      10   2.593742
     100   2.704814
    1000   2.716924
 1000000   2.718280
math.e = 2.718282

  x           e**x   ratio to the row above
  0            1.00   
  1            2.72   2.718
  2            7.39   2.718
  3           20.09   2.718
  4           54.60   2.718
  5          148.41   2.718
 10          22,026
 20     485,165,195
 50  5,184,705,528,587,072,045,056

e**(2.0 + 3.0) = 148.4132   e**2.0 * e**3.0 = 148.4132
e**x for x = -10, -1, 0: [4.5e-05, 0.367879, 1.0]
```

What to notice: $(1 + 1/n)^n$ climbs 2.000, 2.250, 2.594, 2.705, 2.717 towards $e = 2.718282$; each row of the growth table is 2.718 times the row above; $e^{5} = 148.41$ whether computed directly or as $e^{2}\cdot e^{3}$; and $e^{-10}$ is a tiny positive number, 0.000045.

![Two curves. The amber curve e to the x passes through (0, 1) and (1, 2.718) and climbs steeply; the blue curve ln x passes through (1, 0) and (2.718, 1) and climbs slowly. They are mirror images across the dashed diagonal y = x.](images/exp-and-log-are-mirror-images.svg)

*The exponential and the logarithm are the same curve seen from two sides. What one does, the other undoes.*

---

## 5. Logarithms, and Why Machine Learning Uses Them (Core)

**The problem.** A **logarithm** answers: to what power must I raise the base to get this number? $\log_2 8 = 3$ because $2^3 = 8$. The **natural logarithm**, $\ln$, has the base $e$, and it is the one called `log` in `math.log` and `np.log`; in machine-learning books "log" almost always means $\ln$. Base 2 (`math.log2`) is used for bits and base 10 (`math.log10`) for orders of magnitude; changing base only multiplies by a constant.

The rule that matters, with a small number: $8 \times 32 = 256$, and in base 2 $\log_2 8 + \log_2 32 = 3 + 5 = 8 = \log_2 256$.

$$\ln(a\,b) = \ln a + \ln b \qquad \ln\frac{a}{b} = \ln a - \ln b \qquad \ln(a^{k}) = k\ln a$$

Here $a$ and $b$ are any two positive numbers (the log of 0 or of a negative number does not exist), $k$ is any number used as a power, and $\ln$ is the base-$e$ logarithm.

![Three bars: ln 2 is 0.693 long, ln 3 is 1.099 long, and ln 6 is the first two end to end, 1.792 long. Because 2 times 3 is 6, multiplying the numbers adds the lengths.](images/log-turns-product-into-sum.svg)

*A log is a length: multiplying the numbers adds the lengths.*

```python
"""Logarithms: what they are, the three bases, and the rule that turns a product into a sum. Standard library only."""
import math

# A logarithm answers: which power of the base gives this number?  log2(8) = 3 because 2 ** 3 = 8.
print("number    log2      log10     ln (base e)")
for value in (1, 2, 8, 10, 100, 0.5, 0.1):
    print(f"{value:>6}  {math.log2(value):>8.4f}  {math.log10(value):>8.4f}  {math.log(value):>8.4f}")

# The product rule: log(a * b) = log(a) + log(b).  Check it with 8 * 32 = 256 in base 2: 3 + 5 = 8.
a, b = 8, 32
print(f"\nlog2({a}) + log2({b}) = {math.log2(a)} + {math.log2(b)} = {math.log2(a) + math.log2(b)};  log2({a * b}) = {math.log2(a * b)}")

# The same rule with awkward numbers and the natural log.
a, b = 0.37, 0.052
print(f"ln({a}) + ln({b}) = {math.log(a) + math.log(b):.6f};  ln({a} * {b}) = {math.log(a * b):.6f}")

# Two more rules: the log of a power, and the log of a quotient.
print(f"ln(5 ** 3) = {math.log(5 ** 3):.6f};  3 * ln(5) = {3 * math.log(5):.6f}")
print(f"ln(10 / 4) = {math.log(10 / 4):.6f};  ln(10) - ln(4) = {math.log(10) - math.log(4):.6f}")

# exp and log undo each other.
print(f"\nexp(ln(7)) = {math.exp(math.log(7)):.6f};  ln(exp(2.5)) = {math.log(math.exp(2.5)):.6f}")

# Changing base only multiplies by a constant: log10(x) = ln(x) / ln(10).
print(f"log10(1000) = {math.log10(1000):.4f};  ln(1000) / ln(10) = {math.log(1000) / math.log(10):.4f}")

# For a probability p between 0 and 1, ln(p) is negative or zero; the less likely, the more negative.
print("\nln(p) for p = 1, 0.5, 0.1, 0.01:", [round(math.log(p), 4) for p in (1, 0.5, 0.1, 0.01)])
```

**Observed output (Python 3.13.14; the Run button prints the same text):**

```text
number    log2      log10     ln (base e)
     1    0.0000    0.0000    0.0000
     2    1.0000    0.3010    0.6931
     8    3.0000    0.9031    2.0794
    10    3.3219    1.0000    2.3026
   100    6.6439    2.0000    4.6052
   0.5   -1.0000   -0.3010   -0.6931
   0.1   -3.3219   -1.0000   -2.3026

log2(8) + log2(32) = 3.0 + 5.0 = 8.0;  log2(256) = 8.0
ln(0.37) + ln(0.052) = -3.950764;  ln(0.37 * 0.052) = -3.950764
ln(5 ** 3) = 4.828314;  3 * ln(5) = 4.828314
ln(10 / 4) = 0.916291;  ln(10) - ln(4) = 0.916291

exp(ln(7)) = 7.000000;  ln(exp(2.5)) = 2.500000
log10(1000) = 3.0000;  ln(1000) / ln(10) = 3.0000

ln(p) for p = 1, 0.5, 0.1, 0.01: [0.0, -0.6931, -2.3026, -4.6052]
```

What to notice: the rules hold to six decimals for awkward numbers ($\ln 0.37 + \ln 0.052 = -3.950764 = \ln 0.01924$), `exp` and `ln` undo each other, and the log of a probability is 0 for a certain event and more negative the less likely it is ($\ln 0.01 = -4.6052$).

### Why take the log of a probability

**The problem.** A coin is flipped 10 times and lands heads 7 times. How likely is that, if the coin has chance $p$ of heads? Each head contributes a factor $p$ and each tail $1 - p$, and independent events multiply:

$$L(p) = p^{7}\,(1-p)^{3} \qquad \ln L(p) = 7\ln p + 3\ln(1-p)$$

$L$ is the **likelihood** of the data given $p$. For $p = 0.7$: $0.7^7 \cdot 0.3^3 = 0.0823543 \cdot 0.027 = 0.002224$, and the log is $7(-0.35667) + 3(-1.20397) = -6.1086$. Turning the product into a sum has two uses, both in the program below.

1. **The log does not change which $p$ is best.** $\ln$ goes up when its input goes up, so the $p$ with the biggest likelihood has the biggest log-likelihood. [Module 07 (maximum likelihood)](../07-maximum-likelihood-and-map-estimation/README.md) uses this to find the best parameters.
2. **A long product runs out of room.** The chance of a long run of events is a product of numbers below 1, and a float cannot store a number smaller than about 5e-324. The sum of the logs has no such limit.

```python
"""Why machine learning works with the log of a probability: a product of many small numbers vanishes, a sum of logs does not.

Standard library only. The coin flips are constructed: 7 heads in 10 flips, and later a coin that is exactly fair.
"""
import math

# 1. Ten flips, 7 heads. A coin that lands heads with chance p gives the whole sequence the probability p^7 (1-p)^3.
heads, tails = 7, 3


def likelihood(p):
    return p ** heads * (1 - p) ** tails


def log_likelihood(p):
    return heads * math.log(p) + tails * math.log(1 - p)      # the log of a product is a sum


print("   p   likelihood   log-likelihood")
for p in (0.3, 0.5, 0.6, 0.7, 0.8, 0.9):
    print(f"{p:>5}   {likelihood(p):.6f}   {log_likelihood(p):>9.4f}")

candidates = [k / 100 for k in range(1, 100)]
print("best p by likelihood    :", max(candidates, key=likelihood))
print("best p by log-likelihood:", max(candidates, key=log_likelihood), "  (the log never changes which p wins, only the scale)")

# 2. Many flips of a fair coin. Each flip has probability 0.5. How small does the product of n of them get?
print("\n    n   product of n probabilities   sum of their logs")
for n in (10, 100, 1000, 1074, 1100, 5000):
    product = 1.0
    for _ in range(n):
        product *= 0.5
    print(f"{n:>5}   {product:<27.6g}  {n * math.log(0.5):>12.2f}")
```

**Observed output (Python 3.13.14; the Run button prints the same text):**

```text
   p   likelihood   log-likelihood
  0.3   0.000075     -9.4978
  0.5   0.000977     -6.9315
  0.6   0.001792     -6.3247
  0.7   0.002224     -6.1086
  0.8   0.001678     -6.3903
  0.9   0.000478     -7.6453
best p by likelihood    : 0.7
best p by log-likelihood: 0.7   (the log never changes which p wins, only the scale)

    n   product of n probabilities   sum of their logs
   10   0.000976562                         -6.93
  100   7.88861e-31                        -69.31
 1000   9.33264e-302                      -693.15
 1074   4.94066e-324                      -744.44
 1100   0                                 -762.46
 5000   0                                -3465.74
```

What to notice: the likelihood peaks at $p = 0.7$ (0.002224) and so does the log-likelihood (-6.1086), as the hand numbers said. In the second table the product of 1,000 halves is 9.33e-302, still just stored; at 1,074 it is 4.94e-324, the smallest positive float; at 1,100 it is exactly 0.0; while the sum of logs is -693.15, -744.44, -762.46, and goes on to -3465.74 at 5,000. Comparing long sequences, such as sentences or series of measurements, cannot use the plain product.

![A line chart of the natural log of 0.5 to the n against n from 0 to 1300, a straight line falling to about -900. A dashed red line near -744 marks the smallest positive float; the plain product reaches it at n = 1074 and is 0.0 from 1075.](images/product-underflows-sum-of-logs-does-not.svg)

*The blue line is the sum of the logs, which never runs out. The red line is the floor of the float, where the plain product stops.*

**Predict, run, explain.**

1. **Predict.** In `loglik.py`, change `heads, tails = 7, 3` to `3, 7`. Which $p$ will win?
2. **Run it.**
3. **Explain** why the winner is the share of heads in the data.

<details>
<summary>Check your prediction</summary>

The winner is $p = 0.3$ (3 heads in 10 flips). The curve is the mirror image of the one for 7 heads. For $L(p) = p^{h}(1-p)^{t}$ the maximum sits at $p = h/(h+t)$, the share of heads that were seen: a coin that comes up heads 3 times in 10 is most likely to be a 0.3 coin. [Module 07](../07-maximum-likelihood-and-map-estimation/README.md) derives it (the maximum-likelihood estimate of a rate is $k/n$).

</details>

---

## 6. Functions, Arg Max and the Indicator (Hands-on)

A **function** takes a number and gives one back, and $f(x) = 2x + 1$ is a rule for that. $f(3) = 7$. Two functions can be chained, **composition**: $g(f(x))$ means "do $f$ first, then $g$ to the result". The order matters, because $g(f(3))$ with $g(x) = x^2$ is $g(7) = 49$ and $f(g(3))$ is $f(9) = 19$. Composition is what a neural network is, and it is the heart of the chain rule in [Track 02, Module 03](../03-derivatives-partial-derivatives-and-chain-rule/README.md).

A function can take many numbers and give one. The loss of a line $\hat{y} = ax + b$ on a table of points is a function of two numbers, $a$ and $b$, and training a model means finding the values of those numbers that make it small.

Four short symbols that appear in nearly every formula:

| Symbol | Meaning | Python |
|---|---|---|
| $\max_i x_i$ | the biggest value | `max(x)` |
| $\arg\max_i x_i$ | **where** the biggest value is (its index), not its size | `max(range(n), key=lambda i: x[i])` or `x.argmax()` |
| $\mathbf{1}[\text{condition}]$ | the indicator: 1 if the condition is true, 0 if it is false | `1 if condition else 0` |
| $\text{ReLU}(z) = \max(0, z)$ | keep positive numbers, turn negatives into 0 | `max(0.0, z)` |

The indicator lets a sum count: $\sum_i \mathbf{1}[\text{label}_i = \text{guess}_i]$ is the number of correct guesses, so dividing it by $n$ gives the accuracy.

```python
"""Functions, composition, max and arg max, the indicator, and ReLU, as Python. Standard library only."""


def f(x):
    """f(x) = 2x + 1"""
    return 2 * x + 1


def g(x):
    """g(x) = x squared"""
    return x ** 2


print("f(3)       :", f(3))
print("g(f(3))    :", g(f(3)), "   (first f, then g: g(7) = 49)")
print("f(g(3))    :", f(g(3)), "   (first g, then f: f(9) = 19, so the order matters)")

# max returns the biggest value; arg max returns WHERE the biggest value is.
scores = [0.2, 0.7, 0.1]
print("\nmax of scores    :", max(scores))
best = max(range(len(scores)), key=lambda k: scores[k])
print("arg max of scores:", best, "  (position 1 in Python; class 2 if you count from 1)")


def indicator(condition):
    """The indicator 1[condition] is 1 when the condition is true and 0 when it is false."""
    return 1 if condition else 0


labels = [1, 0, 1, 1, 0]
guesses = [1, 1, 1, 0, 0]
correct = sum(indicator(labels[i] == guesses[i]) for i in range(5))
print("\nnumber correct = sum of 1[label = guess]:", correct, "of 5")


def relu(z):
    """ReLU(z) = max(0, z): negative numbers become 0, others are kept."""
    return max(0.0, z)


print("\nReLU of -2, 0, 3:", [relu(z) for z in (-2.0, 0.0, 3.0)])

# A function can take many numbers and give one: the loss of a line y = a*x + b on three points.
points = [(1, 2.0), (2, 4.5), (3, 5.5)]


def loss(a, b):
    return sum((a * x + b - y) ** 2 for x, y in points) / len(points)


print("loss(2, 0)  :", round(loss(2, 0), 4), "   loss(1.75, 0.5):", round(loss(1.75, 0.5), 4))
```

**Observed output (Python 3.13.14; the Run button prints the same text):**

```text
f(3)       : 7
g(f(3))    : 49    (first f, then g: g(7) = 49)
f(g(3))    : 19    (first g, then f: f(9) = 19, so the order matters)

max of scores    : 0.7
arg max of scores: 1   (position 1 in Python; class 2 if you count from 1)

number correct = sum of 1[label = guess]: 3 of 5

ReLU of -2, 0, 3: [0.0, 0.0, 3.0]
loss(2, 0)  : 0.1667    loss(1.75, 0.5): 0.125
```

Three things to notice: `g(f(3))` and `f(g(3))` differ (49 against 19); `arg max` of the scores `[0.2, 0.7, 0.1]` is position 1 in Python (the second class), while `max` is 0.7; and the loss of the line $y = 2x$ is 0.1667 against 0.125 for $y = 1.75x + 0.5$, so the second line fits those three points better.

---

## 7. The Maths-to-Code Table (Hands-on)

Every row is a formula from this lesson with a slow loop and a NumPy line. The program below runs each row both ways and checks that they agree, so the table is not a claim but an output. Keep it open while you read the later lessons.

| Maths | Say it as | Loop | NumPy |
|---|---|---|---|
| $\sum_i x_i$ | add all the $x_i$ | `total += v` | `x.sum()` |
| $\bar{x} = \frac1n\sum_i x_i$ | the mean | `total / n` | `x.mean()` |
| $\frac1n\sum_i (x_i-\bar{x})^2$ | the variance (divide by $n$) | `sum((v - m)**2 ...) / n` | `x.var()` |
| $\sqrt{\text{variance}}$ | the standard deviation | `math.sqrt(var)` | `x.std()` |
| $\sum_i w_i v_i$ | the dot product | `sum(w[i]*v[i] ...)` | `w @ v` |
| $\lVert v\rVert = \sqrt{\sum_i v_i^2}$ | the length of a vector | `math.sqrt(sum(t*t ...))` | `np.linalg.norm(v)` |
| $\prod_i p_i$ | multiply them all | `product *= t` | `p.prod()` |
| $\sum_i \ln p_i$ | the log-likelihood | `sum(math.log(t) ...)` | `np.log(p).sum()` |
| $\max_i x_i$ | the biggest | `max(x)` | `x.max()` |
| $\arg\max_i x_i$ | the position of the biggest | `max(range(n), key=...)` | `x.argmax()` |
| $\sum_i \mathbf{1}[x_i > 4]$ | how many exceed 4 | `sum(1 for t in x if t > 4)` | `(x > 4).sum()` |
| $\sum_i \text{ReLU}(z_i)$ | keep the positives, add | `sum(max(0.0, t) ...)` | `np.maximum(0, z).sum()` |
| $e^{x}$ | exponential | `math.exp(x)` | `np.exp(x)` |
| $(y-\hat{y})^2$ | squared error | `(y - y_hat)**2` | `np.square(y - y_hat)` |

```python
"""The maths-to-code table, run: each row is a formula, a slow loop and a NumPy line, and the program checks that they agree.

The three small vectors are constructed. Where an answer is a number it is printed rounded to 4 decimals.
"""
import math

import numpy as np

print("numpy", np.__version__)
x = [3.0, 5.0, 4.0, 8.0]
a = np.array(x)
w = np.array([0.5, -1.0, 2.0])
v = np.array([4.0, 3.0, 1.0])
n = len(x)

rows = []   # (maths, loop answer, numpy answer)


def row(maths, loop, vec):
    rows.append((maths, float(loop), float(vec)))


total = 0.0
for value in x:
    total += value
row("sum of x_i", total, a.sum())
row("mean = (1/n) sum x_i", total / n, a.mean())

squares = 0.0
for value in x:
    squares += (value - total / n) ** 2
row("variance = (1/n) sum (x_i - mean)^2", squares / n, a.var())
row("standard deviation = sqrt(variance)", math.sqrt(squares / n), a.std())

dot = 0.0
for i in range(3):
    dot += w[i] * v[i]
row("dot product = sum w_i v_i", dot, w @ v)
row("length |v| = sqrt(sum v_i^2)", math.sqrt(sum(t * t for t in v)), np.linalg.norm(v))

product = 1.0
for t in (0.9, 0.8, 0.5):
    product *= t
row("product of p_i", product, np.prod([0.9, 0.8, 0.5]))
row("sum of ln p_i", sum(math.log(t) for t in (0.9, 0.8, 0.5)), np.log([0.9, 0.8, 0.5]).sum())
row("largest value, max x_i", max(x), a.max())
row("position of the largest, arg max x_i", max(range(n), key=lambda i: x[i]), a.argmax())
row("how many x_i exceed 4, sum of 1[x_i > 4]", sum(1 for t in x if t > 4), (a > 4).sum())
row("sum of ReLU(z_i) for z = (-2, 1, 3)", sum(max(0.0, t) for t in (-2.0, 1.0, 3.0)), np.maximum(0, [-2.0, 1.0, 3.0]).sum())
row("e to the power 2", math.exp(2), np.exp(2.0))
row("squared error (y - yhat)^2 for y = 7, yhat = 6.5", (7 - 6.5) ** 2, np.square(7 - 6.5))

print(f"\n{'maths':<52}{'loop':>9}{'numpy':>9}  same?")
for maths, loop, vec in rows:
    print(f"{maths:<52}{loop:>9.4f}{vec:>9.4f}  {math.isclose(loop, vec)}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0

maths                                                    loop    numpy  same?
sum of x_i                                            20.0000  20.0000  True
mean = (1/n) sum x_i                                   5.0000   5.0000  True
variance = (1/n) sum (x_i - mean)^2                    3.5000   3.5000  True
standard deviation = sqrt(variance)                    1.8708   1.8708  True
dot product = sum w_i v_i                              1.0000   1.0000  True
length |v| = sqrt(sum v_i^2)                           5.0990   5.0990  True
product of p_i                                         0.3600   0.3600  True
sum of ln p_i                                         -1.0217  -1.0217  True
largest value, max x_i                                 8.0000   8.0000  True
position of the largest, arg max x_i                   3.0000   3.0000  True
how many x_i exceed 4, sum of 1[x_i > 4]               2.0000   2.0000  True
sum of ReLU(z_i) for z = (-2, 1, 3)                    4.0000   4.0000  True
e to the power 2                                       7.3891   7.3891  True
squared error (y - yhat)^2 for y = 7, yhat = 6.5       0.2500   0.2500  True
```

All 14 rows agree. The mean of 3, 5, 4, 8 is 5, the variance is 3.5 and the standard deviation 1.8708; the dot product is 1; the length of (4, 3, 1) is 5.099; and the sum of the logs of 0.9, 0.8 and 0.5 is -1.0217, which is the log of the product 0.36.

One difference to remember: NumPy's `x.var()` and `x.std()` divide by $n$ (as here), while the sample variance of a statistics course divides by $n - 1$ (`x.var(ddof=1)`). A lesson's formula says which one it means.

---

## 8. Reading a Scary Formula: The Normal Density (Hands-on)

Here is a formula that looks heavier than anything above, and is made of nothing new. It is the **normal** (bell-curve) density: how likely a value $x$ is, for a curve centred at $\mu$ with spread $\sigma$.

$$f(x) = \frac{1}{\sigma\sqrt{2\pi}}\; e^{-\frac{(x-\mu)^2}{2\sigma^2}}$$

| Symbol | Meaning | For the first check |
|---|---|---|
| $x$ | the value we ask about | 1 |
| $\mu$ | where the curve is centred (the mean) | 0 |
| $\sigma$ | how wide the curve is (the standard deviation) | 1 |
| $\pi$ | the constant 3.14159... | |
| $\frac{1}{\sigma\sqrt{2\pi}}$ | a constant that makes the area under the curve 1 | $1/2.5066 = 0.3989$ |
| $-\frac{(x-\mu)^2}{2\sigma^2}$ | minus the squared distance from the centre, measured in widths | $-1/2 = -0.5$ |
| $e^{\cdots}$ | exponential: 1 at the centre, falling away on both sides | $e^{-0.5} = 0.6065$ |

By hand: $0.3989 \times 0.6065 = 0.2420$. Reading it in order: the exponent is 0 when $x = \mu$ (so the density is highest at the centre) and gets more negative as $x$ moves away, and the exponential turns that into a positive number that shrinks. Now the code, symbol by symbol, and then the log-likelihood of a column of ten numbers, with the product and the sum of logs side by side.

```python
"""Reading a scary formula one symbol at a time: the normal (bell curve) density, then the log-likelihood of a column of numbers.

The formula, written out:  f(x) = 1 / (sigma * sqrt(2 * pi)) * exp( -(x - mu)^2 / (2 * sigma^2) )
The ten numbers are constructed.
"""
import math

import numpy as np
import scipy
from scipy.stats import norm

print("numpy", np.__version__, " scipy", scipy.__version__)


def density(x, mu, sigma):
    scale = 1 / (sigma * math.sqrt(2 * math.pi))               # the first factor: 1 / (sigma sqrt(2 pi))
    exponent = -((x - mu) ** 2) / (2 * sigma ** 2)             # the exponent:  -(x - mu)^2 / (2 sigma^2)
    return scale * math.exp(exponent)


# By hand first: x = 1, mu = 0, sigma = 1.  scale = 0.3989,  exponent = -0.5,  e^-0.5 = 0.6065,  product = 0.2420.
print("density(1, 0, 1)              :", round(density(1, 0, 1), 4))
print("scipy agrees                  :", round(norm.pdf(1, 0, 1), 4))
print("density(1, 0, 2) (wider curve):", round(density(1, 0, 2), 4))

# A column of ten numbers. The likelihood is the PRODUCT of the densities, the log-likelihood is the SUM of their logs.
data = [4.1, 5.3, 4.8, 6.0, 5.1, 4.4, 5.7, 5.0, 4.6, 5.5]
mu, sigma = 5.0, 0.6
product = 1.0
for value in data:
    product *= density(value, mu, sigma)
log_sum = sum(math.log(density(value, mu, sigma)) for value in data)
print("\nlikelihood (product of 10 densities):", f"{product:.6g}")
print("log-likelihood (sum of 10 logs)     :", round(log_sum, 4), "  and ln(product) =", round(math.log(product), 4))
print("scipy, sum of log pdf               :", round(norm.logpdf(data, mu, sigma).sum(), 4))

# Which mu makes the data most likely? Try a grid of values with sigma fixed.
grid = np.arange(4.0, 6.01, 0.05)
best = grid[np.argmax([norm.logpdf(data, m, sigma).sum() for m in grid])]
print("\nmu with the highest log-likelihood :", round(float(best), 2), "  the mean of the data:", round(float(np.mean(data)), 2))

# With 2,000 numbers the plain product underflows to 0.0 but the sum of logs is fine.
rng = np.random.default_rng(0)
many = rng.normal(5.0, 0.6, 2000)
print("\n2,000 numbers: product of densities =", np.prod(norm.pdf(many, 5.0, 0.6)), "  sum of log densities =", round(float(norm.logpdf(many, 5.0, 0.6).sum()), 2))
```

**Observed output (Python 3.13.14, NumPy 2.6.0, SciPy 1.18.1; the page cannot run NumPy or SciPy, so this is the captured output):**

```text
numpy 2.6.0  scipy 1.18.1
density(1, 0, 1)              : 0.242
scipy agrees                  : 0.242
density(1, 0, 2) (wider curve): 0.176

likelihood (product of 10 densities): 0.000195595
log-likelihood (sum of 10 logs)     : -8.5395   and ln(product) = -8.5395
scipy, sum of log pdf               : -8.5395

mu with the highest log-likelihood : 5.05   the mean of the data: 5.05

2,000 numbers: product of densities = 0.0   sum of log densities = -1817.41
```

What to notice:

- **The code matches the hand work and SciPy:** 0.242. A wider curve ($\sigma = 2$) gives a lower peak, 0.176, because the same area is spread out.
- **The product and the sum of logs say the same thing.** For ten numbers the product of the densities is 0.000195595 and its log is -8.5395, the number the sum of the logs gives directly.
- **The best centre is the mean.** On a grid of values for $\mu$ with $\sigma$ fixed, the highest log-likelihood is at 5.05, the mean of the ten numbers.
- **With 2,000 numbers the plain product is `0.0`**, and the sum of logs is -1817.41. This is the underflow of Section 5 in a real setting.

**Predict, run, explain.**

1. **Predict.** Set `sigma = 0.3` in the ten-number part and rerun. Will the log-likelihood at $\mu = 5$ go up or down?
2. **Run it.**
3. **Explain** which term of the formula changed.

<details>
<summary>Check your prediction</summary>

It goes down, to -14.98 from -8.54 (the ten numbers have a spread of 0.56, so a curve of width 0.3 is too narrow). Two things change: the constant in front grows (a narrower curve is taller), but the exponent, $-(x-\mu)^2/(2\sigma^2)$, becomes four times as negative for every point, and the second effect wins. The best width is near the spread of the data, which is lesson 07's result for $\sigma$.

</details>

---

## 9. Common Mistakes and How to Fix Them (Hands-on)

Six slips that turn correct maths into wrong or crashing code. Each one is run.

```python
"""Six mistakes that turn correct maths into wrong or crashing code. Standard library only."""
import math

# 1. Off by one: the formula says i = 1 to n, and range(1, n) stops one short.
x = [3, 5, 4, 8]
n = len(x)
wrong = sum(x[i] for i in range(1, n))          # skips x_1 and runs i = 1 .. n-1 as 0-based positions
right = sum(x[i] for i in range(n))
print("1. sum with the wrong range:", wrong, "  with range(n):", right)

# 2. Which log? Maths papers write log for the natural log, and so do NumPy and math.log. The other bases have their own names.
print("2. math.log(100) =", round(math.log(100), 4), "  math.log10(100) =", math.log10(100), "  math.log2(100) =", round(math.log2(100), 4))

# 3. The log of zero, and of a negative number, does not exist.
for value in (0, -1):
    try:
        math.log(value)
    except ValueError as error:
        print(f"3. math.log({value}) raises ValueError: {error}")

# 4. exp grows so fast that it leaves the range of a float.
print("4. math.exp(700) =", f"{math.exp(700):.3e}", end="   ")
try:
    math.exp(710)
except OverflowError as error:
    print("math.exp(710) raises OverflowError:", error)

# 5. A product of probabilities underflows to zero, and then the log of it is not defined.
product = 1.0
for _ in range(1200):
    product *= 0.5
print("5. product of 1200 halves =", product, end="   ")
try:
    math.log(product)
except ValueError as error:
    print("math.log of it raises ValueError:", error)

# 6. Integer or float? True division is /, floor division is //. A formula with 1/n means the first.
print("6. 1 / 4 =", 1 / 4, "  1 // 4 =", 1 // 4, "  (1 / n) * 20 with n = 4:", (1 / 4) * 20)
```

**Observed output (Python 3.13.14; the Run button prints the same text):**

```text
1. sum with the wrong range: 17   with range(n): 20
2. math.log(100) = 4.6052   math.log10(100) = 2.0   math.log2(100) = 6.6439
3. math.log(0) raises ValueError: math domain error
3. math.log(-1) raises ValueError: math domain error
4. math.exp(700) = 1.014e+304   math.exp(710) raises OverflowError: math range error
5. product of 1200 halves = 0.0   math.log of it raises ValueError: math domain error
6. 1 / 4 = 0.25   1 // 4 = 0   (1 / n) * 20 with n = 4: 5.0
```

| Mistake | What you see | Fix |
|---|---|---|
| **Off by one** between 1-based maths and 0-based Python | `range(1, n)` gave 17 instead of 20 and nothing raised an error | `range(n)` with `x[i]`, or `range(1, n + 1)` with `x[i - 1]`; check with a small number by hand |
| **Wrong log base** | `math.log(100)` is 4.6052, not 2 | `math.log10` for base 10, `math.log2` for base 2; `math.log` and `np.log` are the natural log |
| **Log of 0 or of a negative number** | `ValueError: math domain error` (with NumPy, a warning and `-inf` or `nan`) | Find out where the 0 came from; if a clip is the right design, say so in the code (`max(p, 1e-12)`) |
| **`exp` of a large number** | `OverflowError: math range error` at `math.exp(710)` (NumPy gives `inf` and a warning) | Subtract the maximum first or work in logs (lesson 04) |
| **A product that underflows** | 1,200 halves multiply to `0.0`, then `math.log` fails | Add logs instead of multiplying (Section 5) |
| **Integer or true division** | `1 // 4` is 0 where `1 / 4` is 0.25 | `/` for the $\frac1n$ in a formula |

---

## 10. Practice (Hands-on, then Advanced)

### Conceptual questions

1. A formula says $\sum_{i=1}^{n} x_i$ and your code reads `x[i - 1]` inside `range(1, n + 1)`. Why `i - 1`?
2. A sum over an empty range is 0 and a product over an empty range is 1. Why those two values?
3. Why can we choose the best parameters by maximising the log-likelihood instead of the likelihood?

<details>
<summary>Answers</summary>

1. The formula counts positions from 1 and a Python list from 0, so the $i$-th number is at index $i - 1$ (Section 2).
2. They are the starting values of the loops. A sum starts at 0 because adding 0 changes nothing, and a product starts at 1 because multiplying by 1 changes nothing. A loop that never runs returns its starting value.
3. The log increases whenever its input increases, so the parameter that makes the likelihood biggest also makes its log biggest (Section 5 printed 0.7 for both). The log turns the product into a sum, which neither underflows nor needs a long chain of multiplications.

</details>

### Numerical questions

4. Compute $\sum_{i=1}^{4} 2i$ and $\prod_{i=1}^{4} i$.
5. A model gave three observed outcomes the probabilities 0.5, 0.25 and 0.8. What are the likelihood, the log-likelihood (natural log) and the log-likelihood in base 2?

<details>
<summary>Answers</summary>

4. $2 + 4 + 6 + 8 = 20$, and $1 \cdot 2 \cdot 3 \cdot 4 = 24$.
5. The likelihood is $0.5 \times 0.25 \times 0.8 = 0.1$. The natural log is $\ln 0.1 = -2.3026$, and in base 2 it is $-3.3219$. All three are printed by `exercises.py` below.

</details>

### Implementation and debugging

6. **Find the bug.** The program computes the average log-probability, $\frac1n\sum_{i=1}^{n}\ln p_i$. It prints -0.3182 where the hand value is -0.3446 and it crashes on a probability of exactly 0. Fix both and say what each fix means.
7. **Implement from the symbols:** the root mean squared error, $\sqrt{\frac1n\sum_i (y_i-\hat{y}_i)^2}$, and the log-loss, $-\frac1n\sum_i\left[y_i\ln p_i + (1-y_i)\ln(1-p_i)\right]$, and check them against hand values.

```python
"""Find the two bugs. The formula is the average log-probability a model gave to the outcomes that happened:
(1 / n) * sum over i = 1 to n of ln(p_i).   Standard library only.
"""
import math


def average_log_probability_buggy(p):
    n = len(p)
    total = 0.0
    for i in range(1, n):                # the formula says i = 1 to n
        total += math.log(p[i])
    return total / n


def average_log_probability_fixed(p):
    n = len(p)
    total = 0.0
    for i in range(n):
        total += math.log(max(p[i], 1e-12))      # never take the log of an exact 0
    return total / n


probabilities = [0.9, 0.5, 0.8, 0.7]
print("buggy :", round(average_log_probability_buggy(probabilities), 4))
print("fixed :", round(average_log_probability_fixed(probabilities), 4))
print("by hand: (ln 0.9 + ln 0.5 + ln 0.8 + ln 0.7) / 4 =", round((math.log(0.9) + math.log(0.5) + math.log(0.8) + math.log(0.7)) / 4, 4))
try:
    average_log_probability_buggy([0.9, 0.0, 0.8])
except ValueError as error:
    print("with an exact 0 the buggy version raises ValueError:", error)
print("the fixed version with an exact 0 gives:", round(average_log_probability_fixed([0.9, 0.0, 0.8]), 4))
```

**Observed output (Python 3.13.14):**

```text
buggy : -0.3182
fixed : -0.3446
by hand: (ln 0.9 + ln 0.5 + ln 0.8 + ln 0.7) / 4 = -0.3446
with an exact 0 the buggy version raises ValueError: math domain error
the fixed version with an exact 0 gives: -9.3198
```

<details>
<summary>Answers</summary>

6. The loop `range(1, n)` skips the first probability (the loop in Python should run over positions 0 to $n-1$), and `n` still divides by 4, so the result is wrong without an error. `range(n)` fixes it: -0.3446, the by-hand value. The crash is `math.log(0.0)`. The fixed version clips to `1e-12`, which gives an average of -9.3198 when one probability is 0: a very bad but finite score. Clipping is a design decision (the model said an outcome was impossible and it happened); say so in the code and do not hide it.
7. The solutions are below, with the numbers for exercises 4, 5 and 8 and 9.

</details>

### A decision scenario

8. *A constructed scenario, not a documented incident.* A model gives every word of a 3,000-word document the probability 0.0001, and you want to compare this document with another one. A colleague multiplies the word probabilities. What do you say?

<details>
<summary>Answer</summary>

The product is $10^{-12000}$, which is far below the smallest positive float, so the program gets `0.0` for this document and for every other long document, and the comparison is meaningless. Add the logs instead: $3000 \times \ln 0.0001 = -27631.02$ (or -12000 in base 10). Two documents can then be compared by their log-probabilities, and the longer one is, as it should be, less probable. The run below prints both numbers.

</details>

### Independent exercise

9. The log-likelihood of $n$ numbers under a normal curve can be written in closed form:

$$\ell(\mu, \sigma) = -\frac{n}{2}\ln\left(2\pi\sigma^2\right) - \frac{1}{2\sigma^2}\sum_{i=1}^{n}(x_i-\mu)^2$$

Implement it from the symbols and check that it equals the sum of the log densities of Section 8 for the ten numbers, $\mu = 5$, $\sigma = 0.6$ (the value to hit is -8.5395).

<details>
<summary>Solution, with the answers to 4, 5, 7 and 8</summary>

```python
"""Solutions to the numerical and implementation exercises, and to the independent exercise. Standard library only (the check at the end of exercise 9 uses math only)."""
import math

# Exercise 4: sum over i = 1 to 4 of 2i, and the product over i = 1 to 4 of i.
print("4. sum of 2i for i = 1..4:", sum(2 * i for i in range(1, 5)))
product = 1
for i in range(1, 5):
    product *= i
print("   product of i for i = 1..4:", product)

# Exercise 5: three outcomes were given the probabilities 0.5, 0.25 and 0.8.
p = [0.5, 0.25, 0.8]
likelihood = 1.0
for value in p:
    likelihood *= value
print("\n5. likelihood:", round(likelihood, 4), " log-likelihood (natural log):", round(sum(math.log(v) for v in p), 4),
      " same in base 2:", round(sum(math.log2(v) for v in p), 4))


# Exercise 7: two formulas, from the symbols.  RMSE = sqrt( (1/n) sum (y_i - yhat_i)^2 )
#              log-loss = -(1/n) sum [ y_i ln p_i + (1 - y_i) ln(1 - p_i) ]
def rmse(y, yhat):
    n = len(y)
    return math.sqrt(sum((y[i] - yhat[i]) ** 2 for i in range(n)) / n)


def log_loss(y, p):
    n = len(y)
    return -sum(y[i] * math.log(p[i]) + (1 - y[i]) * math.log(1 - p[i]) for i in range(n)) / n


print("\n7. rmse([3, 5, 4, 8], [2, 6, 4, 10]) =", round(rmse([3, 5, 4, 8], [2, 6, 4, 10]), 4), "  (the mean squared error was 1.5, and sqrt(1.5) is 1.2247)")
print("   log_loss([1, 0, 1], [0.9, 0.2, 0.6]) =", round(log_loss([1, 0, 1], [0.9, 0.2, 0.6]), 4))

# Exercise 8: a document of 3,000 words, each given probability 0.0001 by a model. (A constructed scenario.)
n_words, p_word = 3000, 1e-4
product = 1.0
for _ in range(n_words):
    product *= p_word
print("\n8. product of 3,000 probabilities of 0.0001:", product, "  sum of their natural logs:", round(n_words * math.log(p_word), 2),
      "  in base 10:", round(n_words * math.log10(p_word), 1))

# Exercise 9: the log-likelihood of n numbers under a normal curve, from the closed formula, against the sum of log densities.
#   l(mu, sigma) = -(n / 2) ln(2 pi sigma^2) - (1 / (2 sigma^2)) sum (x_i - mu)^2
data = [4.1, 5.3, 4.8, 6.0, 5.1, 4.4, 5.7, 5.0, 4.6, 5.5]
mu, sigma = 5.0, 0.6
n = len(data)
closed = -(n / 2) * math.log(2 * math.pi * sigma ** 2) - sum((x - mu) ** 2 for x in data) / (2 * sigma ** 2)


def log_density(x):
    return -math.log(sigma * math.sqrt(2 * math.pi)) - (x - mu) ** 2 / (2 * sigma ** 2)


print("\n9. closed formula        :", round(closed, 4))
print("   sum of log densities  :", round(sum(log_density(x) for x in data), 4))
```

```text
4. sum of 2i for i = 1..4: 20
   product of i for i = 1..4: 24

5. likelihood: 0.1  log-likelihood (natural log): -2.3026  same in base 2: -3.3219

7. rmse([3, 5, 4, 8], [2, 6, 4, 10]) = 1.2247   (the mean squared error was 1.5, and sqrt(1.5) is 1.2247)
   log_loss([1, 0, 1], [0.9, 0.2, 0.6]) = 0.2798

8. product of 3,000 probabilities of 0.0001: 0.0   sum of their natural logs: -27631.02   in base 10: -12000.0

9. closed formula        : -8.5395
   sum of log densities  : -8.5395
```

The closed formula and the sum of log densities agree, -8.5395. The formula is the sum of the logs of the density of Section 8 written out: the log of $\frac{1}{\sigma\sqrt{2\pi}}$ is $-\frac12\ln(2\pi\sigma^2)$, added $n$ times, and the log of the exponential is its exponent.

</details>

### Interview questions

#### Beginner

> [!interview]
> Why do we use the log of a probability instead of the probability itself?

<details><summary>What a strong answer covers</summary>

- The probability of many independent events is a product of numbers below 1, which shrinks fast: 1,100 fair-coin events give `0.0` in a float, while the sum of their logs is -762.46 (Section 5).
- The log turns the product into a sum, which is stable and easy to differentiate.
- The log never changes which parameter value is best, because it is increasing.

</details>

> [!interview]
> What does `np.log` compute, and how do you get log base 2 or base 10?

<details><summary>What a strong answer covers</summary>

- `np.log` and `math.log` are the natural logarithm (base $e$). `np.log2`, `np.log10`, `math.log2` and `math.log10` are the others.
- A base change multiplies by a constant: $\log_{10} x = \ln x / \ln 10$.
- In books, "log" in a machine-learning formula nearly always means the natural log unless it says bits.

</details>

#### Intermediate

> [!interview]
> Translate $\hat{y}_i = \sum_{j=1}^{d} w_j X_{ij}$ into NumPy and give the shapes.

<details><summary>What a strong answer covers</summary>

- For each row $i$ the prediction is the dot product of the row of $X$ with the weights; for all rows, `y_hat = X @ w`.
- `X` has shape `(n, d)`, `w` has shape `(d,)` and `y_hat` has shape `(n,)`: the sum over $j$ removes the axis of length $d$.
- Say the off-by-one point: $j$ runs 1 to $d$ in the formula and 0 to $d-1$ in code. The lesson [From Maths to NumPy](../01-from-maths-to-numpy-matrix-shapes-and-translation/README.md) checks shapes in detail.

</details>

> [!interview]
> Why is negative log-likelihood used as a loss function?

<details><summary>What a strong answer covers</summary>

- Maximising the log-likelihood is minimising its negative, and optimisers minimise.
- For $n$ independent examples the negative log-likelihood is the sum of one term per example, so it can be averaged and differentiated example by example.
- For a coin with $p$ the loss per example is $-\ln p$ for a head and $-\ln(1-p)$ for a tail, which is the log-loss of Exercise 7. [Track 02, Module 08](../08-information-theory-entropy-kl-and-cross-entropy/README.md) calls the same thing cross-entropy.

</details>

#### Advanced

> [!interview]
> Why do libraries provide `log1p` and `expm1`?

<details><summary>What a strong answer covers</summary>

- For tiny $x$, $1 + x$ is rounded to a nearby float and the information in $x$ is lost before the log is taken. Section 11 measured `math.log(1 + 1e-12)` as 1.0000889006e-12 against the correct 1.0000000000e-12 (a relative error of 8.9e-5), and 0.0 at 1e-16.
- `log1p(x)` and `expm1(x)` compute $\ln(1+x)$ and $e^{x}-1$ without forming the sum or the difference, so they keep their digits near zero.
- It is the first example of a subtraction of nearly equal numbers losing precision; lesson 04 of this track studies the whole family.

</details>

> [!interview]
> A product $\prod_i p_i$ of probabilities is needed, not a log. How do you compute it safely?

<details><summary>What a strong answer covers</summary>

- Compute $s = \sum_i \ln p_i$ and keep $s$. Exponentiate only if the result is in the float range (above about -745 in natural log), otherwise report the log.
- If you need a sum of such products, for example the total probability of several events, use the log-sum-exp trick: $\ln\sum_k e^{s_k} = m + \ln\sum_k e^{s_k - m}$ with $m = \max_k s_k$ (lesson 04).
- Never multiply thousands of probabilities directly.

</details>

The 16 quiz questions for this lesson are in the [Notation, sums, logs and exponentials quiz](/practice/quiz/ml-math-notation-sums-logs-exponentials/).

---

## 11. Why the Log Never Changes the Winner, and Why `log1p` Exists (Advanced)

**The log keeps the order.** If $a < b$ then $\ln a < \ln b$, for positive numbers: the log is a strictly increasing function. So whatever $p$ makes the likelihood $L(p)$ biggest also makes $\ln L(p)$ biggest, and the same holds for minimising. Where $L$ goes up, $\ln L$ goes up; where $L$ is at its peak, $\ln L$ is at its peak. Section 5 showed it on a grid ($p = 0.7$ for both) and lesson 07 uses it as a theorem. The log does change the scale and the gradient: $\frac{d}{dp}\ln L = \frac{1}{L}\frac{dL}{dp}$, and for a product of $n$ factors the log turns the derivative of a product (a long chain of terms) into a sum of $n$ short ones.

**The digits that a sum can lose.** A float keeps about 16 significant digits. $1 + x$ for $x = 10^{-12}$ is stored as the nearest float to 1.000000000001, and the digits of $x$ beyond the 16th place of the sum are gone; taking the log of that and comparing with the true $\ln(1+x) \approx x$ shows the loss. `log1p` and `expm1` compute the answer directly from $x$:

```python
"""Two functions that exist because log and exp lose digits near their special points. Standard library only.

ln(1 + x) for tiny x, and e**x - 1 for tiny x, are both a subtraction of two nearly equal numbers if you write them the obvious way.
"""
import math

print("      x      math.log(1 + x)   math.log1p(x)    relative difference")
for x in (1e-3, 1e-8, 1e-12, 1e-16):
    naive = math.log(1 + x)
    stable = math.log1p(x)
    print(f"{x:>8.0e}   {naive:>16.10e}   {stable:.10e}   {abs(naive - stable) / stable:.2e}")

print("\n      x      math.exp(x) - 1   math.expm1(x)    relative difference")
for x in (1e-3, 1e-8, 1e-12, 1e-16):
    naive = math.exp(x) - 1
    stable = math.expm1(x)
    print(f"{x:>8.0e}   {naive:>16.10e}   {stable:.10e}   {abs(naive - stable) / stable:.2e}")
```

**Observed output (Python 3.13.14; the Run button prints the same text):**

```text
      x      math.log(1 + x)   math.log1p(x)    relative difference
   1e-03   9.9950033308e-04   9.9950033308e-04   1.10e-13
   1e-08   9.9999998892e-09   9.9999999500e-09   6.08e-09
   1e-12   1.0000889006e-12   1.0000000000e-12   8.89e-05
   1e-16   0.0000000000e+00   1.0000000000e-16   1.00e+00

      x      math.exp(x) - 1   math.expm1(x)    relative difference
   1e-03   1.0005001667e-03   1.0005001667e-03   4.29e-14
   1e-08   9.9999999392e-09   1.0000000050e-08   1.11e-08
   1e-12   1.0000889006e-12   1.0000000000e-12   8.89e-05
   1e-16   0.0000000000e+00   1.0000000000e-16   1.00e+00
```

What to notice: at $x = 10^{-3}$ both ways agree to 13 digits; at $10^{-8}$ the naive answer is wrong in the ninth digit (relative difference 6.1e-9); at $10^{-12}$ it is wrong by 8.9e-5; at $10^{-16}$ it is exactly 0.0, because $1 + 10^{-16}$ rounds to 1. `expm1` shows the same pattern. This is the first of the failures that [lesson 04](../04-floating-point-and-numerical-stability/README.md) measures: a subtraction of two nearly equal numbers, here $(1+x) - 1$, throws away the digits that matter.

---

## Where Each Idea Is Used Later (Hands-on)

Each row says where an idea of this lesson comes back, and what it does there. Open the lesson when you meet the idea, not before.

| Idea of this lesson | Where it comes back | What it does there |
|---|---|---|
| Subscripts, indices and the 1-based against 0-based trap | [Track 02, Module 00: Vectors and matrices](../00-vectors-matrices-and-linear-transformations/README.md) and [Module 01: Norms and dot products](../01-norms-dot-products-and-cosine-similarity/README.md) | $x_i$ and $X_{ij}$ index every vector and table; the lesson [From Maths to NumPy](../01-from-maths-to-numpy-matrix-shapes-and-translation/README.md) turns them into NumPy |
| The sum sign | [Module 01](../01-norms-dot-products-and-cosine-similarity/README.md) and [Track 03, Module 00: Ordinary least squares](../../03-linear-models-and-svm/00-ordinary-least-squares-and-normal-equation/README.md) | a norm is $\sqrt{\sum_i x_i^2}$, and least squares minimises the residual sum of squares $\sum_i e_i^2$ |
| The sum over outcomes, and expectation | [Module 06: Probability distributions and Bayes' theorem](../06-probability-distributions-and-bayes-theorem/README.md) | an expectation is a sum of each value times its probability |
| The product sign | [Module 07: Maximum likelihood](../07-maximum-likelihood-and-map-estimation/README.md) | the likelihood of independent data is a product over examples |
| Logarithm of a product is a sum, and log-likelihood | [Module 07](../07-maximum-likelihood-and-map-estimation/README.md) and [Track 03, Module 04: Logistic regression](../../03-linear-models-and-svm/04-logistic-regression-and-odds-ratios/README.md) | the loss to minimise is the negative log-likelihood; for logistic regression it is the log-loss |
| $\ln$ and $\sum p\ln p$ | [Module 08: Entropy, KL divergence and cross-entropy](../08-information-theory-entropy-kl-and-cross-entropy/README.md) | entropy and cross-entropy are sums of probabilities times logs; and [Track 01, Module 06: Calibration](../../01-ml-foundations-and-evaluation/06-probability-calibration-and-error-analysis/README.md) scores probabilities with the log-loss |
| $e^{x}$ and its growth | [Track 03, Module 04: Logistic regression](../../03-linear-models-and-svm/04-logistic-regression-and-odds-ratios/README.md) and [Module 05: Softmax](../../03-linear-models-and-svm/05-multiclass-softmax-and-one-vs-rest/README.md) | the sigmoid and the softmax are built from $e^{x}$ to turn scores into probabilities |
| Powers $\beta^{t}$ and decay | [Module 05: Gradient descent, SGD, momentum and Adam](../05-gradient-descent-sgd-momentum-and-adam/README.md) | Adam's bias correction divides by $1 - \beta_1^{t}$, a power that shrinks with $t$ |
| Functions, composition and $\arg\max$ | [Module 03: Derivatives and the chain rule](../03-derivatives-partial-derivatives-and-chain-rule/README.md), [Module 04: Gradients, Jacobians and Hessians](../04-gradients-jacobians-and-hessians/README.md) and [Module 07](../07-maximum-likelihood-and-map-estimation/README.md) | a network is a composition and the chain rule differentiates it; the maximum-likelihood estimate is an $\arg\max$ |
| Greek letters ($\eta$, $\theta$, $\lambda$, $\mu$, $\sigma$, $\nabla$) | [Module 05](../05-gradient-descent-sgd-momentum-and-adam/README.md) ($\eta$, $\nabla$), [Module 06](../06-probability-distributions-and-bayes-theorem/README.md) ($\mu$, $\sigma$), [Module 02: Eigenvalues](../02-eigenvalues-eigenvectors-and-svd/README.md) ($\lambda$) | each lesson defines its symbols where it first uses them |
| Underflow of products, `exp` overflow, `log1p` | [Module 04: Floating point and numerical stability](../04-floating-point-and-numerical-stability/README.md) and [Module 10: Math bridge for neural networks](../10-math-bridge-for-neural-networks/README.md) | the failures of Sections 5 and 11, measured, with the log-sum-exp fix |
| Shapes of the sums | [From Maths to NumPy](../01-from-maths-to-numpy-matrix-shapes-and-translation/README.md) | which axis a sum removes, and how a formula becomes a matrix product |

---

## Further Reading and Sources

- [Python documentation: the `math` module](https://docs.python.org/3/library/math.html): `math.log` ("with one argument, return the natural logarithm of x"), `math.log1p` ("accurate for x near zero"), `math.exp`, `math.log2`, `math.log10` and `math.prod`, as used in Sections 5, 6, 9 and 11.
- [NumPy: `numpy.log`](https://numpy.org/doc/stable/reference/generated/numpy.log.html): "The natural logarithm log is the inverse of the exponential function, so that log(exp(x)) = x", the fact of Section 6 (`np.log` is the natural log).
- [Wikipedia: Logarithm, logarithmic identities](https://en.wikipedia.org/wiki/Logarithm): "The logarithm of a product is the sum of the logarithms of the numbers being multiplied", the rule of Section 6, with worked examples.
- [Wikipedia: Likelihood function, products of likelihoods](https://en.wikipedia.org/wiki/Likelihood_function): the likelihood of independent events is the product of the likelihoods of each, the starting point of the log-likelihood of Section 6.
- [Wikipedia: Summation, capital-sigma notation](https://en.wikipedia.org/wiki/Summation): the notation of Section 3 in more forms (double sums, conditions under the sign).
- [Wikipedia: Greek letters used in mathematics, science, and engineering](https://en.wikipedia.org/wiki/Greek_letters_used_in_mathematics,_science,_and_engineering): where the same letter has several meanings, the point made in Section 2.

## Cheat Sheet

> [!cheatsheet] Notation, sums, logs and exponentials
> ### The moves
> - $x_i$ is `x[i - 1]`; $X_{ij}$ is `X[i - 1][j - 1]`. Maths counts from 1, Python from 0.
> - $\sum_i$ is `sum(...)` or `.sum()`; $\prod_i$ is `math.prod(...)` or `.prod()`.
> - $\ln$ is `math.log` or `np.log`; base 2 is `log2`, base 10 is `log10`; $e^{x}$ is `math.exp` or `np.exp`.
> - $\arg\max$ is `x.argmax()`; the indicator $\mathbf{1}[c]$ is `1 if c else 0`, or `(cond).sum()` over an array.
> - A sum removes the axis it runs over: `A.sum(axis=0)` of a (2, 3) table has shape (3,).
>
> ### Decide
> - Many probabilities multiplied: add their logs instead, because the product underflows.
> - A tiny $x$ inside $\ln(1+x)$ or $e^{x}-1$: use `log1p` and `expm1`.
> - Variance or standard deviation: `x.var()` divides by $n$; use `ddof=1` for the sample version and read which one the formula means.
> - A letter without a definition: find where it first appeared; the same Greek letter means different things in different lessons.
>
> ### Numbers worth remembering
> - Mean of 3, 5, 4, 8 is 5; its mean squared error against the guesses 2, 6, 4, 10 is 1.5 (root 1.2247).
> - Dot product (0.5, -1, 2) with (4, 3, 1) is 1; $e = 2.718282$; $e^{5} = 148.41$.
> - 7 heads in 10 flips: likelihood 0.002224 and log-likelihood -6.1086 at $p = 0.7$, the best $p$ on the grid.
> - A product of 0.5 is stored down to $n = 1074$ (4.94e-324) and is 0.0 at 1,100; the sum of logs is -762.46 there.
> - The normal density at $x = 1$ with $\mu = 0$, $\sigma = 1$ is 0.2420.
>
> ### Traps
> - `range(1, n)` skips an item and raises no error (17 instead of 20 in Section 9).
> - `math.log(100)` is 4.6052: `log` is the natural log, not base 10.
> - `math.log(0)` and `math.exp(710)` raise errors; NumPy returns `-inf` or `inf` with a warning.
> - A product of 1,200 probabilities is `0.0` and its log then fails.
>
> ### Before you ship
> - [ ] Every translated formula was checked against one small number worked by hand.
> - [ ] Loops start at the right index and stop at the right place.
> - [ ] Probabilities are combined by adding logs, not by multiplying.
> - [ ] The base of every log, and the divisor of every variance, is the one the formula meant.

## Next

Continue to **[Module 00: Vectors, Matrices, and Linear Transformations](../00-vectors-matrices-and-linear-transformations/README.md)**, which takes the subscripts and sums of this lesson and turns them into vectors, matrices and the matrix product. When you want the formula-to-NumPy translation with shape checking, read [From Maths to NumPy](../01-from-maths-to-numpy-matrix-shapes-and-translation/README.md).

[Track Overview](../README.md) | [Next Module →](../00-vectors-matrices-and-linear-transformations/README.md)
