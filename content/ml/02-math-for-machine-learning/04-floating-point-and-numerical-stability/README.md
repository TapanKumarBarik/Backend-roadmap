# Floating Point and Numerical Stability

## What You Will Learn

- Say what a float can and cannot do: it keeps a fixed number of significant digits, so the gap to the next float grows with the number, and `1e16 + 1` equals `1e16` in float64 (and `16,777,216 + 1` equals `16,777,216` in float32).
- Recognise the three failures behind most numerical bugs in machine learning (a small number absorbed by a large one, a subtraction of nearly equal numbers, and an `exp` that overflows or a product that underflows) and name the rewrite that fixes each: a stable formula, the shift by the maximum, and log-sum-exp.
- Measure a failure instead of guessing: the shortcut variance `mean(x**2) - mean(x)**2` has a relative error of 9.7e-05 at an offset of one million and returns -128 at one billion, while the two-pass formula stays at 1e-16.

## Before You Start

- [Before You Start: Notation, Sums, Logs and Exponentials](../00-before-you-start-notation-sums-logs-and-exponentials/README.md) for `exp`, `log` and the sum sign; this lesson measures the failures that lesson only mentions.
- [From Maths to NumPy: Matrix Shapes and Translation](../01-from-maths-to-numpy-matrix-shapes-and-translation/README.md) for reading a line of NumPy.
- You need to read short Python programs. The first one uses the standard library only, so it runs in the page.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---|---|
| Core | In 60 Seconds, Why This Matters, 1 to 5 | about 15 minutes | Explain absorption and cancellation with numbers, compute a variance and a softmax that do not break, and use log-sum-exp |
| Hands-on | 6 to 11, 12 (Practice) | about 15 minutes of reading, plus the programs and exercises | Work with log probabilities, choose float32 or float64, compare floats, pick a step for a numerical derivative, and write a stable cross-entropy |
| Advanced | 13 and the advanced interview questions | about 1 minute | Predict the size of a cancellation error before running it |

Reading time counts the prose at 210 words a minute, with code and output left out; running the programs and doing the practice takes longer.

## In 60 Seconds

A float is a number with a fixed number of significant digits: about 16 for float64 and about 7 for float32. Every result is rounded to that many digits. That is harmless until the arithmetic asks for more digits than exist, and it asks in three ways. **Absorption:** a small number added to a large one vanishes. **Cancellation:** subtracting two nearly equal numbers leaves only the digits that were already wrong. **Range:** `exp` of a number above 709.78 (above 88.72 in float32) is infinity, and a product of many probabilities falls below 5e-324 and becomes 0.0. Each has a standard rewrite, and each is measured below.

| Failure | Example (run in this lesson) | Fix |
|---|---|---|
| Absorption | `1e16 + 1 == 1e16` is `True` | Add small numbers together first, use pairwise or compensated sums, or a wider format |
| Cancellation | variance of readings near 1e9: shortcut gives -128, truth 0.9947 | Subtract the mean first; rewrite the formula without the subtraction |
| `exp` overflow | `softmax([1000, 1001, 999])` gives `nan` | Subtract the maximum; use log-sum-exp |
| Product underflow | 1,100 probabilities of 0.5 multiply to `0.0` | Add logs instead of multiplying probabilities |

> [!TIP]
> **The Golden Rule of Numerical Stability:** The maths on paper is exact; the machine is not, so never trust a formula in floats until you have run it on an extreme input and compared it with a different, stable form. Add small numbers before large ones, never subtract two nearly equal numbers if a rewrite avoids it, and keep probabilities in log form.

---

## Why This Matters (Core)

A formula that is correct on paper can return `nan`, `inf`, a negative variance or a loss of exactly 0.0 when it meets real data, and the program does not stop. It prints a number. Sometimes the number is plausible and wrong: the cross-entropy of a logit of 30 with a label of 0 comes out as 30.0010 where the true value is 30.0000, because of a subtraction hidden inside `1 - p` (Section 10). Sometimes it is plainly broken: a softmax over scores near 1,000 is `nan` for every class (Section 5).

The same few mechanisms are behind almost all of it. Each is shown below on a four-digit machine you can do by hand, then on real floats, with the number that went wrong and the line that fixes it. Every fix is a rewriting of the same maths.

---

## 1. By Hand: A Four-Digit Machine (Core)

**The problem.** Imagine a calculator that keeps only four significant digits and rounds every result to four. What do `1234 + 0.4` and `1.23456 - 1.23449` give?

| Step | True value | Machine keeps | What happened |
|---|---|---|---|
| $1234 + 0.4$ | 1234.4 | 1234 | the 0.4 is below the last digit kept |
| $1234 + 0.4 + 0.4$ | 1234.8 | 1234 | each 0.4 is lost on its own |
| $1234 + (0.4 + 0.4)$ | 1234.8 | 1235 | the two 0.4s were added first, so 0.8 survived |
| $a = 1.23456$, $b = 1.23449$ | | stored as 1.235 and 1.234 | each rounded to 4 digits |
| $a - b$ | 0.00007 | 0.001 | the machine's answer is 14 times the true one |

Substituting into the last row: the stored $a$ is off by $0.00044$ and the stored $b$ by $0.00049$, errors far below the size of $a$ and $b$ but far above the size of their difference $0.00007$. The subtraction itself is exact; it exposes errors that were already there.

Questions to work through:

- **Does the order of addition matter on a machine?** Yes: $(1234 + 0.4) + 0.4$ is 1234 and $1234 + (0.4 + 0.4)$ is 1235. The same numbers, added in a different order, gave a different answer, which never happens on paper.
- **Which line shows the error most clearly?** The last one: no digit of the machine's 0.001 is right, although each input was correct to four digits.

The program does this with Python's `decimal` module set to four digits, then repeats the pattern with real 64-bit floats. It uses the standard library only, so it runs in the page:

```python
"""A computer that keeps only 4 significant digits, then the real thing. Standard library only (decimal, sys, math).

The 4-digit machine is Python's decimal module with a precision of 4: every result is rounded to 4 significant digits, as a float rounds to about 16.
"""
import math
import sys
from decimal import Decimal, getcontext

getcontext().prec = 4
big, small = Decimal("1234"), Decimal("0.4")
print("4-digit machine")
print("  1234 + 0.4          =", big + small, "  (the 0.4 is absorbed: it is below the last digit kept)")
print("  1234 + 0.4 + 0.4    =", big + small + small, "  (each 0.4 is lost one at a time)")
print("  1234 + (0.4 + 0.4)  =", big + (small + small), "  (added together first, 0.8 is not lost, and the order changed the answer)")

# Cancellation: two nearly equal numbers, each already rounded to 4 digits, subtracted.
a_true, b_true = Decimal("1.23456"), Decimal("1.23449")
a, b = +a_true, +b_true                      # unary plus rounds to the machine's 4 digits
print("\n  true a, b           =", a_true, b_true, "  stored as", a, b)
print("  true a - b          =", a_true - b_true, "  machine a - b =", a - b, f"  (the machine's answer is {float(a - b) / 0.00007:.0f} times the true one)")

print("\nreal 64-bit floats")
eps = sys.float_info.epsilon
print("  machine epsilon     =", eps, "  (the gap between 1.0 and the next float; mantissa", sys.float_info.mant_dig, "bits)")
print("  1.0 + eps           == 1.0 :", 1.0 + eps == 1.0, "    1.0 + eps / 2 == 1.0 :", 1.0 + eps / 2 == 1.0)
print("  1e16 + 1            == 1e16:", 1e16 + 1 == 1e16, " (the 1 is absorbed, as the 0.4 was)")
print("  0.1 + 0.2           == 0.3 :", 0.1 + 0.2 == 0.3, "  because 0.1 + 0.2 is", repr(0.1 + 0.2))
print("  math.isclose(0.1 + 0.2, 0.3):", math.isclose(0.1 + 0.2, 0.3))
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
4-digit machine
  1234 + 0.4          = 1234   (the 0.4 is absorbed: it is below the last digit kept)
  1234 + 0.4 + 0.4    = 1234   (each 0.4 is lost one at a time)
  1234 + (0.4 + 0.4)  = 1235   (added together first, 0.8 is not lost, and the order changed the answer)

  true a, b           = 1.23456 1.23449   stored as 1.235 1.234
  true a - b          = 0.00007   machine a - b = 0.001   (the machine's answer is 14 times the true one)

real 64-bit floats
  machine epsilon     = 2.220446049250313e-16   (the gap between 1.0 and the next float; mantissa 53 bits)
  1.0 + eps           == 1.0 : False     1.0 + eps / 2 == 1.0 : True
  1e16 + 1            == 1e16: True  (the 1 is absorbed, as the 0.4 was)
  0.1 + 0.2           == 0.3 : False   because 0.1 + 0.2 is 0.30000000000000004
  math.isclose(0.1 + 0.2, 0.3): True
```

What to notice: the four-digit machine gives 1234, 1234, 1235 and 0.001 as above. For real floats, `1.0 + eps` differs from 1.0 but `1.0 + eps / 2` does not, and `1e16 + 1 == 1e16` is `True`: the 1 is absorbed exactly as the 0.4 was. The `0.1 + 0.2 == 0.3` line is `False` because `0.1` has no exact binary form (Python's tutorial explains it; see Further Reading).

---

## 2. What a Float Can and Cannot Do (Core)

A float stores a sign, a significand of fixed length and an exponent. The number of digits is fixed, so the *spacing* between neighbouring floats is not: it is tiny near 1 and large near 10 to the 16. The rule:

$$\text{gap}(x) \approx \varepsilon\,|x|, \qquad \varepsilon = 2^{-52} \approx 2.2\times10^{-16}\ \text{for float64}$$

| Symbol | Meaning | Value |
|---|---|---|
| $x$ | a number | any |
| $\text{gap}(x)$ | the distance from $x$ to the next float of the same format | $\approx \varepsilon\,|x|$ (between half and one times) |
| $\varepsilon$ | machine epsilon: the gap between 1.0 and the next float | float64 2.22e-16, float32 1.19e-07, float16 9.77e-04 |

Every result is rounded to the nearest float, so a single operation is off by at most half a gap: a relative error of at most $\varepsilon/2$, about 1.1e-16 in float64. **Absorption** follows at once: $x + y$ returns $x$ whenever $|y|$ is less than half of $\text{gap}(x)$. Substituting: near $10^{16}$ the gap is $2.22\times10^{-16}\cdot10^{16} \approx 2$, so adding 1, which is half a gap, ties and rounds back; `1e16 + 1 == 1e16`. Near 1000 the gap is $1.1\times10^{-13}$, so `1000.0 + 5e-14` is still `1000.0`.

Questions to work through:

- **How many digits does a float64 carry?** About 16 decimal digits ($\log_{10} 2^{53}$ is about 15.95). A float32 carries about 7.
- **Where do the floats end?** Above about 1.8e308 for float64 (overflow to `inf`), and below 2.2e-308 the spacing stops shrinking proportionally: the numbers become *subnormal*, losing digits, down to 4.9e-324, then 0.0 (underflow).

```python
"""What each float format can hold: epsilon, range, spacing between neighbours, and bytes. NumPy's finfo reports them."""
import numpy as np

print("numpy", np.__version__)
print(f"\n{'dtype':<9}{'bytes':>6}{'epsilon':>13}{'largest':>13}{'smallest normal':>17}{'smallest subnormal':>20}")
for dt in (np.float16, np.float32, np.float64):
    f = np.finfo(dt)
    print(f"{f.dtype.name:<9}{f.bits // 8:>6}{float(f.eps):>13.3e}{float(f.max):>13.3e}{float(f.smallest_normal):>17.3e}{float(f.smallest_subnormal):>20.3e}")

# The gap between a float and the next one grows with the size of the number: relative precision is constant, absolute precision is not.
print("\ngap to the next float64 (np.spacing):")
for x in (1.0, 1000.0, 1e8, 1e16):
    print(f"  at {x:>8.0e}  gap = {np.spacing(x):.3e}   gap / x = {np.spacing(x) / x:.2e}")
print("gap to the next float32 at 1.0:", np.spacing(np.float32(1.0)), " at 1e8:", np.spacing(np.float32(1e8)))

# Storage: the same million numbers in each format.
for dt in (np.float16, np.float32, np.float64):
    print(f"1,000,000 values in {np.dtype(dt).name}: {np.zeros(1_000_000, dtype=dt).nbytes / 1e6:.0f} MB")
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0

dtype     bytes      epsilon      largest  smallest normal  smallest subnormal
float16       2    9.766e-04    6.550e+04        6.104e-05           5.960e-08
float32       4    1.192e-07    3.403e+38        1.175e-38           1.401e-45
float64       8    2.220e-16   1.798e+308       2.225e-308          4.941e-324

gap to the next float64 (np.spacing):
  at    1e+00  gap = 2.220e-16   gap / x = 2.22e-16
  at    1e+03  gap = 1.137e-13   gap / x = 1.14e-16
  at    1e+08  gap = 1.490e-08   gap / x = 1.49e-16
  at    1e+16  gap = 2.000e+00   gap / x = 2.00e-16
gap to the next float32 at 1.0: 1.1920929e-07  at 1e8: 8.0
1,000,000 values in float16: 2 MB
1,000,000 values in float32: 4 MB
1,000,000 values in float64: 8 MB
```

![A log-log chart of the gap between a number and the next float against the number, for float16, float32 and float64. Each line rises in steps. A dashed line at gap 1 is reached by float32 at 2 to the 24, 16,777,216, and by float64 at 2 to the 53, about 9e15.](images/gap-between-floats.svg)

*The gap grows in step with the number. Where a line crosses the dashed line (gap 1), adding 1 stops changing the number.*

What to notice: the largest values are 6.55e4, 3.40e38 and 1.80e308. The gap divided by $x$ stays between 1.1e-16 and 2.2e-16 from 1 to 1e16: it is a relative gap. In float32 the gap at 1e8 is 8.0. A million values take 2, 4 or 8 MB in the three formats.

**Predict, run, explain.**

1. **Predict.** In float64, is `1e15 + 1 == 1e15`? What about `1e16 + 1 == 1e16`?
2. **Run it** (Practice question 4 has the run).
3. **Explain** with the gap near each number.

<details>
<summary>Check your prediction</summary>

The gap near $10^{15}$ is about $0.1$ (the run gives 0.125), so adding 1 is many gaps and changes the number: `False`. Near $10^{16}$ the gap is 2, so adding 1 is half a gap and is absorbed: `True`. The number where float64 stops counting by ones is $2^{53}$, about 9.0e15.

</details>

---

## 3. Catastrophic Cancellation (Core)

Section 1 ended with a subtraction. The general statement: if $a$ and $b$ are close, each carries a rounding error of about $\varepsilon|a|$, and the subtraction cancels the leading digits and leaves those errors as the *main part* of what remains. (Goldberg's paper proves that the subtraction itself is exact when the numbers are within a factor of two; the damage is in what the operands already carried.)

$$\text{relative error of } (a - b) \;\approx\; \varepsilon\,\frac{|a|}{|a - b|}$$

| Symbol | Meaning |
|---|---|
| $a, b$ | two nearly equal numbers, each already rounded |
| $\varepsilon$ | machine epsilon, 2.2e-16 for float64 |
| $\lvert a\rvert / \lvert a-b\rvert$ | the amplification: how many times smaller the answer is than the inputs |

Substituting $a = 1 + x$, $b = 1$ with $x = 10^{-12}$: the amplification is $1/10^{-12} = 10^{12}$, and $2.2\times10^{-16}\cdot10^{12} \approx 2\times10^{-4}$. The run below measures $8.9\times10^{-5}$: the same order. Questions to work through:

- **Is the problem in the computer or in the formula?** In the formula: the same maths written without the subtraction is accurate, as the three rewrites below show.
- **What does the amplification tell you?** How many digits you lose: $10^{12}$ means about 12 of your 16 digits are gone.

The program takes three formulas that are exact on paper and computes each twice, once as written and once rewritten without the subtraction, against a 50-digit reference from the `decimal` module. It uses only the standard library:

```python
"""Catastrophic cancellation: subtracting two nearly equal numbers throws away the digits that agree. Standard library only.

The reference answers come from the decimal module with 50 digits, so they are right far past the 16 digits of a float.
"""
import math
from decimal import Decimal, getcontext

getcontext().prec = 50

print("1. ((1 + x) - 1) / x should be exactly 1")
for x in (1e-4, 1e-8, 1e-12, 1e-15):
    value = ((1 + x) - 1) / x
    print(f"   x = {x:.0e}   computed {value:.12f}   relative error {abs(value - 1):.1e}")

print("\n2. sqrt(x + 1) - sqrt(x) for large x, against the same number written without a subtraction: 1 / (sqrt(x + 1) + sqrt(x))")
print(f"   {'x':>8}  {'naive':>22}  {'rewritten':>22}  {'reference (50 digits)':>24}  naive relative error")
for x in (1e4, 1e8, 1e12, 1e16):
    naive = math.sqrt(x + 1) - math.sqrt(x)
    stable = 1 / (math.sqrt(x + 1) + math.sqrt(x))
    exact = (Decimal(int(x)) + 1).sqrt() - Decimal(int(x)).sqrt()      # x + 1 is formed exactly, in decimal
    print(f"   {x:>8.0e}  {naive:>22.15e}  {stable:>22.15e}  {float(exact):>24.15e}  {abs(naive - float(exact)) / float(exact):.1e}")

print("\n3. 1 - cos(x) for small x, against 2 sin(x / 2) squared (the same number)")
for x in (1e-2, 1e-4, 1e-6, 1e-8):
    naive = 1 - math.cos(x)
    stable = 2 * math.sin(x / 2) ** 2
    print(f"   x = {x:.0e}   naive {naive:.6e}   rewritten {stable:.6e}   naive relative error {abs(naive - stable) / stable:.1e}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
1. ((1 + x) - 1) / x should be exactly 1
   x = 1e-04   computed 1.000000000000   relative error 1.1e-13
   x = 1e-08   computed 0.999999993923   relative error 6.1e-09
   x = 1e-12   computed 1.000088900582   relative error 8.9e-05
   x = 1e-15   computed 1.110223024625   relative error 1.1e-01

2. sqrt(x + 1) - sqrt(x) for large x, against the same number written without a subtraction: 1 / (sqrt(x + 1) + sqrt(x))
          x                   naive               rewritten     reference (50 digits)  naive relative error
      1e+04   4.999875006248544e-03   4.999875006249609e-03     4.999875006249609e-03  2.1e-13
      1e+08   5.000000055588316e-05   4.999999987500000e-05     4.999999987500000e-05  1.4e-08
      1e+12   5.000038072466850e-07   4.999999999998749e-07     4.999999999998750e-07  7.6e-06
      1e+16   0.000000000000000e+00   5.000000000000000e-09     5.000000000000000e-09  1.0e+00

3. 1 - cos(x) for small x, against 2 sin(x / 2) squared (the same number)
   x = 1e-02   naive 4.999958e-05   rewritten 4.999958e-05   naive relative error 2.9e-13
   x = 1e-04   naive 5.000000e-09   rewritten 5.000000e-09   naive relative error 5.2e-09
   x = 1e-06   naive 5.000445e-13   rewritten 5.000000e-13   naive relative error 8.9e-05
   x = 1e-08   naive 0.000000e+00   rewritten 5.000000e-17   naive relative error 1.0e+00
```

![A log-log chart with x decreasing to the right from 1 to 1e-16. Red dots show the relative error of ((1 + x) - 1) / x, which should be 1: about 1e-13 at x = 1e-4, 9e-5 at 1e-12 and 1 at 1e-16. A dashed line shows epsilon divided by x, which the dots follow.](images/cancellation-error-grows.svg)

*The error of $((1 + x) - 1)/x$ grows like $\varepsilon/x$: at $x = 10^{-16}$ nothing is left.*

What to notice:

- **The ratio $((1+x)-1)/x$** should be exactly 1. The error is 1.1e-13 at $x = 10^{-4}$, 8.9e-5 at $10^{-12}$ and 1.1e-1 at $10^{-15}$; at $10^{-16}$, where the chart ends, it reaches 1 because $1 + 10^{-16}$ is exactly 1. NumPy's `expm1` and `log1p` exist for exactly this: they compute $e^x - 1$ and $\ln(1+x)$ accurately for small $x$ (the notation lesson measured `log1p`).
- **$\sqrt{x+1}-\sqrt{x}$** for large $x$ is wrong in the 8th digit at $x = 10^{8}$ (1.4e-8) and returns 0.0 at $10^{16}$. The rewrite $1/(\sqrt{x+1}+\sqrt{x})$ is the same number with no subtraction, and it matches the reference to every digit shown.
- **$1-\cos x$** for small $x$ is 0.0 at $x = 10^{-8}$ where the truth is $5\times10^{-17}$; $2\sin^2(x/2)$ is the same number and is right.
- **The fix is a rewrite**: remove the subtraction by algebra.

---

## 4. Variance: Two Formulas, One of Them Wrong (Core)

The same cancellation hides in a formula every data scientist uses. The variance of $x_1,\dots,x_n$ with mean $\mu$ has two algebraically equal forms:

$$\sigma^2 = \frac1n\sum_i x_i^2 - \mu^2 \qquad\text{(shortcut)}\qquad\qquad \sigma^2 = \frac1n\sum_i (x_i-\mu)^2 \qquad\text{(two-pass)}$$

By hand with $x = (2, 4, 6)$: $\mu = 4$. Shortcut: $(4 + 16 + 36)/3 - 16 = 18.667 - 16 = 2.667$. Two-pass: $(4 + 0 + 4)/3 = 2.667$. Equal. The shortcut subtracts $\mu^2$ from $\overline{x^2}$, and if the data sit far from zero both are about $c^2$ (where $c$ is the typical size of the data) while the difference is only the spread $\sigma^2$: an amplification of $c^2/\sigma^2$. The two-pass form subtracts the mean *first*, so it squares small numbers.

The program builds 10,000 numbers with spread 1 (a constructed data set from `random.Random(0)`), shifts them all by an offset, and compares both formulas with `statistics.pvariance`, which does its sums with exact fractions. Standard library only:

```python
"""Variance two ways: the textbook shortcut mean(x^2) - mean(x)^2 against the two-pass formula, as the data move away from zero.

Standard library only. The data are constructed: 10,000 numbers with a true spread of 1, shifted by an offset. statistics.pvariance does its sums with exact fractions
and is the reference.
"""
import random
import statistics

rng = random.Random(0)
base = [rng.gauss(0.0, 1.0) for _ in range(10_000)]
n = len(base)


def naive(xs):
    m = sum(xs) / len(xs)
    return sum(v * v for v in xs) / len(xs) - m * m


def two_pass(xs):
    m = sum(xs) / len(xs)
    return sum((v - m) ** 2 for v in xs) / len(xs)


print(f"{'offset':>9}  {'reference':>12}  {'naive':>14}  {'naive rel. error':>17}  {'two-pass':>12}  {'two-pass rel. error':>20}")
for offset in (0.0, 1e3, 1e6, 1e8, 1e9):
    xs = [v + offset for v in base]
    ref = float(statistics.pvariance(xs))
    a, b = naive(xs), two_pass(xs)
    print(f"{offset:>9.0e}  {ref:>12.6f}  {a:>14.6f}  {abs(a - ref) / ref:>17.1e}  {b:>12.6f}  {abs(b - ref) / ref:>20.1e}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
   offset     reference           naive   naive rel. error      two-pass   two-pass rel. error
    0e+00      0.994725        0.994725            0.0e+00      0.994725               0.0e+00
    1e+03      0.994725        0.994725            6.3e-11      0.994725               0.0e+00
    1e+06      0.994725        0.994629            9.7e-05      0.994725               1.1e-16
    1e+08      0.994725        2.000000            1.0e+00      0.994725               1.1e-16
    1e+09      0.994725      128.000000            1.3e+02      0.994725               2.5e-15
```

![A log-log chart of the relative error of two variance formulas against the offset added to 10,000 numbers with variance 1, from 100 to 1e9. The shortcut rises from about 1e-12 to 1e-4 at an offset of a million and to an error of 1 at 1e8; the two-pass formula stays near 1e-16.](images/variance-naive-against-two-pass.svg)

*The shortcut's error grows with the square of the offset; the two-pass error does not move.*

What to notice:

- **Offset 0:** both formulas are right, which is why the bug survives testing on small, centred data.
- **Offset $10^6$:** the shortcut is wrong in the fifth digit (relative error 9.7e-5). By the amplification, $\varepsilon\,c^2/\sigma^2 \approx 2.2\times10^{-16}\cdot10^{12}/0.99 \approx 2\times10^{-4}$.
- **Offset $10^8$:** the shortcut returns 2.0 for a variance of 0.9947: no correct digit. **Offset $10^9$:** it returns 128.0, and for other data at the same offset it can return a negative number, whose square root is `nan` (Practice question 6 shows -128.0 and the `nan`).
- **The two-pass formula** is within 2.5e-15 at every offset. It costs a second pass over the data, which a stream cannot give; the streaming alternative (Welford's update) is the independent exercise, and the [gradient descent lesson](../../03-linear-models-and-svm/01-gradient-descent-for-linear-regression/README.md) uses it to standardise a stream.

The shortcut is what you write when you transcribe $E[X^2] - E[X]^2$. Subtract the mean before squaring.

---

## 5. Softmax Overflow and Log-Sum-Exp (Core)

The softmax turns scores $z_1,\dots,z_K$ into probabilities:

$$p_k = \frac{e^{z_k}}{\sum_{j=1}^{K} e^{z_j}}$$

By hand with $z = (3, 1, 0)$: $e^3 = 20.09$, $e^1 = 2.718$, $e^0 = 1$, sum $23.80$, so $p = (0.8438, 0.1142, 0.0420)$. The problem is the size of $e^z$. A float64 can hold $e^z$ only up to $z = 709.78$, which is $\ln$ of its largest value, and a float32 only up to 88.72; beyond that `exp` returns `inf`, and $\infty/\infty$ is `nan`.

The fix is an identity. Multiplying the top and bottom of the fraction by $e^{-m}$ for any constant $m$ gives

$$p_k = \frac{e^{z_k - m}}{\sum_j e^{z_j - m}}, \qquad m = \max_j z_j$$

| Symbol | Meaning |
|---|---|
| $z_k$ | the score (logit) of class $k$ |
| $m$ | the largest score: after the shift the largest exponent is exactly 0, so every term is at most 1 and cannot overflow |
| $K$ | the number of classes |

Substituting $m = 3$ in the example: the exponents become $(0, -2, -3)$, the terms $(1, 0.1353, 0.0498)$, the sum $1.1851$, and the probabilities $(0.8438, 0.1142, 0.0420)$: the same answer. The shift costs nothing and removes the overflow. The logarithm of the denominator has its own name, **log-sum-exp**, $\operatorname{LSE}(z) = m + \ln\sum_j e^{z_j - m}$, and it is what you need whenever you want a log probability: $\ln p_k = z_k - \operatorname{LSE}(z)$ without ever forming a tiny $p_k$.

Questions to work through:

- **Why does subtracting $m$ not change the probabilities?** It multiplies every $e^{z_k}$ by the same constant $e^{-m}$, which cancels in the ratio.
- **Can the shifted version still go wrong?** The largest term is exactly 1, so the sum is at least 1: no division by zero. Tiny terms underflow to 0.0, which is harmless.

```python
"""Softmax overflow and the log-sum-exp fix, measured. Constructed scores."""
import warnings

import numpy as np
import scipy
from scipy.special import logsumexp

print("numpy", np.__version__, " scipy", scipy.__version__)
print("largest x with exp(x) finite: float64", np.log(np.finfo(np.float64).max).round(2), "  float32", np.log(np.finfo(np.float32).max).round(2), "  float16", np.log(np.finfo(np.float16).max).round(2))


def softmax_naive(z):
    e = np.exp(z)
    return e / e.sum()


def softmax_stable(z):
    e = np.exp(z - z.max())          # shifted: the largest exponent is 0, so every term is at most 1
    return e / e.sum()


# By hand first: shifting does not change the answer. [3, 1, 0] -> subtract 3 -> [0, -2, -3].
z = np.array([3.0, 1.0, 0.0])
print("\nsoftmax([3, 1, 0])      :", softmax_naive(z).round(4), " shifted:", softmax_stable(z).round(4))

big = np.array([1000.0, 1001.0, 999.0])
with warnings.catch_warnings(record=True) as caught:
    warnings.simplefilter("always")
    naive = softmax_naive(big)
print("\nsoftmax([1000,1001,999]) naive  :", naive, " warnings:", sorted({str(w.category.__name__) for w in caught}))
print("softmax([1000,1001,999]) stable :", softmax_stable(big).round(6))

z32 = np.array([100.0, 101.0, 99.0], dtype=np.float32)
with warnings.catch_warnings(record=True):
    warnings.simplefilter("always")
    print("\nfloat32 scores of only about 100: naive", softmax_naive(z32), " stable", softmax_stable(z32).round(6))

# Log-sum-exp: log(sum(exp(z))) without leaving the range.
low = np.array([-1000.0, -1001.0])
with warnings.catch_warnings(record=True):
    warnings.simplefilter("always")
    print("\nlog(sum(exp([-1000, -1001]))) naive :", np.log(np.exp(low).sum()))
m = low.max()
print("m + log(sum(exp(z - m)))  stable   :", round(float(m + np.log(np.exp(low - m).sum())), 6), " scipy logsumexp:", round(float(logsumexp(low)), 6))
print("check by hand: -1000 + ln(1 + e^-1) =", round(-1000 + float(np.log1p(np.exp(-1))), 6))

# Log-softmax: the log of the probabilities, computed without ever forming a tiny probability.
logp = big - logsumexp(big)
print("\nlog-softmax([1000,1001,999]):", logp.round(4), " exp of it:", np.exp(logp).round(6))
```

**Observed output (Python 3.13.14, NumPy 2.6.0, SciPy 1.18.1):**

```text
numpy 2.6.0  scipy 1.18.1
largest x with exp(x) finite: float64 709.78   float32 88.72   float16 11.09

softmax([3, 1, 0])      : [0.8438 0.1142 0.042 ]  shifted: [0.8438 0.1142 0.042 ]

softmax([1000,1001,999]) naive  : [nan nan nan]  warnings: ['RuntimeWarning']
softmax([1000,1001,999]) stable : [0.244728 0.665241 0.090031]

float32 scores of only about 100: naive [nan nan nan]  stable [0.244728 0.665241 0.090031]

log(sum(exp([-1000, -1001]))) naive : -inf
m + log(sum(exp(z - m)))  stable   : -999.686738  scipy logsumexp: -999.686738
check by hand: -1000 + ln(1 + e^-1) = -999.686738

log-softmax([1000,1001,999]): [-1.4076 -0.4076 -2.4076]  exp of it: [0.244728 0.665241 0.090031]
```

What to notice:

- **The limits:** $e^z$ is finite up to 709.78 in float64, 88.72 in float32 and 11.09 in float16. Scores of 100 are enough to break a float32 softmax.
- **`softmax([1000, 1001, 999])`** is `nan` for every class with a `RuntimeWarning`, and the shifted version gives 0.244728, 0.665241, 0.090031. The scores 1000, 1001, 999 differ from the scores 0, 1, -1 only by a constant, so the answer is the same as for those.
- **Log-sum-exp:** `log(sum(exp([-1000, -1001])))` is `-inf` and the stable form gives -999.686738, which agrees with `scipy.special.logsumexp` and with the hand check $-1000 + \ln(1 + e^{-1})$.
- **Use the library's version** when you have one: `scipy.special.logsumexp` is documented as computing `np.log(np.sum(np.exp(a)))` "in a numerically more stable way". The [multiclass softmax lesson](../../03-linear-models-and-svm/05-multiclass-softmax-and-one-vs-rest/README.md) computes the loss from the log-sum-exp form and shows `log(softmax(z))` returning $-\infty$ where the stable form returns $-800$.

**Predict, run, explain.**

1. **Predict.** In float64, what does `np.exp(710.0)` give, and what does `math.exp(710.0)` do?
2. **Run it** (Practice question 5).
3. **Explain** the difference.

<details>
<summary>Check your prediction</summary>

`np.exp(710.0)` returns `inf` with a `RuntimeWarning`, because 710 is above 709.78, the logarithm of the largest float64. Python's `math.exp(710.0)` raises `OverflowError: math range error`. NumPy follows the floating-point rule (a result too large is infinity), while the `math` module raises an exception.

</details>

That completes the Core of the lesson: floats have a fixed number of digits, so small numbers are absorbed, subtraction of nearly equal numbers loses the digits that matter, and `exp` leaves the range; each has a rewrite.

---

## 6. The Log of a Sum of Tiny Probabilities (Hands-on)

Long products of probabilities, such as the likelihood of a document under a model, underflow: 1,100 factors of 0.5 multiply to $2^{-1100}$, and the smallest positive float64 is about $5\times10^{-324}$ ($e^{-744.4}$), so the product is `0.0`. The notation lesson showed the fix, to add logs. The new problem is when you must *add* such quantities: the total probability of a document under three classes, or a posterior.

*A constructed example, not a documented case.* Three classes have log joint probabilities $\ell = (-1010, -1012, -1015)$: each class's probability is about $e^{-1010}$, far below the smallest float. The posterior of class $k$ is $p_k = e^{\ell_k} / \sum_j e^{\ell_j}$, which is a softmax of the $\ell$'s. By hand, shift by $m = -1010$: the exponents are $(0, -2, -5)$, the terms $(1, 0.1353, 0.0067)$, their sum $1.1421$, so $p = (0.8756, 0.1185, 0.0059)$ and the log of the total is $-1010 + \ln 1.1421 = -1009.867155$.

```python
"""The log of a sum of tiny probabilities. A constructed example: three explanations of the same data, each with a log joint probability stored as a log.

(Nothing here describes a real model; the three numbers are invented so that every probability is far below the smallest float.)
"""
import numpy as np
from scipy.special import logsumexp

log_joint = np.array([-1010.0, -1012.0, -1015.0])
print("log joint probabilities:", log_joint)
print("exp of each:", np.exp(log_joint), " (all 0.0: the smallest positive float64 is about 4.9e-324, i.e. ln = -744.4)")

with np.errstate(all="ignore"):
    naive_posterior = np.exp(log_joint) / np.exp(log_joint).sum()
print("\nnaive posterior = exp(l) / sum(exp(l)):", naive_posterior, " (0 / 0)")

log_total = logsumexp(log_joint)                      # ln of the sum of the three tiny numbers
posterior = np.exp(log_joint - log_total)             # each log probability minus the log of the total
print("log of the total probability:", round(float(log_total), 6))
print("posterior via log-sum-exp   :", posterior.round(6), " sum =", round(float(posterior.sum()), 6))

# By hand: shift by the largest, -1010. The three terms are e^0, e^-2, e^-5.
terms = np.exp(log_joint - log_joint.max())
print("\nby hand: terms e^0, e^-2, e^-5 =", terms.round(6), " sum", round(float(terms.sum()), 6), " so total = -1010 + ln(sum) =", round(float(-1010 + np.log(terms.sum())), 6))
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
log joint probabilities: [-1010. -1012. -1015.]
exp of each: [0. 0. 0.]  (all 0.0: the smallest positive float64 is about 4.9e-324, i.e. ln = -744.4)

naive posterior = exp(l) / sum(exp(l)): [nan nan nan]  (0 / 0)
log of the total probability: -1009.867155
posterior via log-sum-exp   : [0.875601 0.1185   0.0059  ]  sum = 1.0

by hand: terms e^0, e^-2, e^-5 = [1.       0.135335 0.006738]  sum 1.142073  so total = -1010 + ln(sum) = -1009.867155
```

What to notice: `exp` of each log probability is exactly 0.0, so the textbook posterior is $0/0 = $ `nan`. Log-sum-exp gives the posterior 0.875601, 0.1185, 0.0059, adding to 1, and the log of the total, -1009.867155, which agrees with the hand calculation. The rule is the one from Section 5, used in a different place: **keep probabilities as logs, and when you must add them, factor out the largest.** The [information theory lesson](../08-information-theory-entropy-kl-and-cross-entropy/README.md) works with these log probabilities throughout.

---

## 7. float32 Against float64 (Hands-on)

A float32 takes half the memory of a float64 and a float16 a quarter (the 2, 4 and 8 MB of Section 2), so the shorter formats are used where memory or speed matter, and the gap of Section 2 is not academic. The program runs four things on constructed data.

```python
"""float32 against float64: where the shorter format stalls, absorbs, or overflows. NumPy, constructed data."""
import warnings

import numpy as np

warnings.simplefilter("ignore")      # the overflow warnings are expected below; the output shows the values
print("numpy", np.__version__)
# 1. Counting. Above 2^24 = 16,777,216 a float32 cannot represent every integer, so adding 1 changes nothing.
big = np.float32(16_777_216)
print("float32: 16,777,216 + 1 =", big + np.float32(1), " equals 16,777,216:", big + np.float32(1) == big)
ones32 = np.ones(20_000_000, dtype=np.float32)
print("running total of 20,000,000 ones, float32 cumsum:", np.cumsum(ones32)[-1], " float64:", np.cumsum(ones32.astype(np.float64))[-1])
print("np.sum of the same float32 ones (pairwise addition):", ones32.sum())

# 2. An update that is too small: a weight of 1000 and a step of 0.00001, as in gradient descent.
for dt in (np.float32, np.float64):
    w = dt(1000.0)
    step = dt(1e-5)
    print(f"{np.dtype(dt).name}: 1000 - 0.00001 == 1000 ? {w - step == w}    new value {w - step!r}")

# 3. float16 overflows early.
print("\nfloat16: 60000 + 6000 =", np.float16(60000) + np.float16(6000), " largest float16:", np.finfo(np.float16).max)

# 4. The same sum of 1,000,000 numbers of about 0.1, in three formats, against the exact value computed with math.fsum.
import math
rng = np.random.default_rng(0)
x = rng.uniform(0.0, 0.2, 1_000_000)
exact = math.fsum(x.tolist())
print(f"\nexact sum (math.fsum)      : {exact:.6f}")
for dt in (np.float16, np.float32, np.float64):
    xs = x.astype(dt)
    total = xs.sum(dtype=dt)
    print(f"{np.dtype(dt).name} sum                : {float(total):.6f}   relative error {abs(float(total) - exact) / exact:.1e}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0
float32: 16,777,216 + 1 = 1.6777216e+07  equals 16,777,216: True
running total of 20,000,000 ones, float32 cumsum: 1.6777216e+07  float64: 20000000.0
np.sum of the same float32 ones (pairwise addition): 2e+07
float32: 1000 - 0.00001 == 1000 ? True    new value np.float32(1000.0)
float64: 1000 - 0.00001 == 1000 ? False    new value np.float64(999.99999)

float16: 60000 + 6000 = inf  largest float16: 6.55e+04

exact sum (math.fsum)      : 100031.851293
float16 sum                : inf   relative error inf
float32 sum                : 100031.843750   relative error 7.5e-08
float64 sum                : 100031.851293   relative error 1.5e-16
```

What to notice:

- **Counting stalls.** In float32, $16{,}777{,}216 + 1$ equals $16{,}777{,}216$ ($2^{24}$, where the gap becomes 2). A running total of 20,000,000 ones, accumulated one at a time with `cumsum`, stops at 1.6777216e+07 where float64 reaches 20,000,000.0. NumPy's `sum` of the same float32 ones gives 2e+07, because it adds pairwise (the [NumPy aggregation lesson](../../00-python-data-stack-and-eda/03-numpy-linear-algebra-random-and-aggregations/README.md) explains pairwise and Kahan summation and the documented Patriot clock case).
- **Updates are absorbed.** In float32, $1000 - 0.00001$ equals 1000, so a weight of 1000 with a step of $10^{-5}$ never changes; in float64 it does. This is the reason the [gradient descent lesson](../05-gradient-descent-sgd-momentum-and-adam/README.md) matters here: a small learning rate times a small gradient can be below half a gap of the weight, and training silently stalls. Keeping the weights in a wider format than the arithmetic avoids it, as the float64 line shows.
- **float16 overflows early.** $60{,}000 + 6{,}000$ is `inf` (largest float16: 65,504), and the sum of a million numbers of size 0.1 is `inf`.
- **The relative error of a sum** of the same million numbers, against the exact value 100031.851293 from `math.fsum`: float32 7.5e-08, float64 1.5e-16. (The float32 figure includes the rounding of the inputs to float32 as well as the summation.)

The practical rule: accumulate sums, means, variances and losses in float64 where it is cheap, and check the range of float16 (largest value 65,504) before you rely on it.

---

## 8. Comparing Floats Safely (Hands-on)

`0.1 + 0.2 == 0.3` is `False`; the difference is 5.55e-17, one gap. Comparing floats with `==` asks for bit-for-bit equality, which only exact operations deliver. Use a tolerance: $|a - b| \le \text{atol} + \text{rtol}\cdot|b|$ is what NumPy tests, and Python's `math.isclose` uses a relative tolerance only by default.

```python
"""Comparing floats safely: == fails, a tolerance works, and the defaults of the three common tools differ."""
import inspect
import math

import numpy as np

print("numpy", np.__version__)
a = 0.1 + 0.2
print("0.1 + 0.2 == 0.3                :", a == 0.3, "   difference:", a - 0.3)
print("math.isclose(0.1 + 0.2, 0.3)    :", math.isclose(a, 0.3))

# The defaults, read from the library.
print("\nmath.isclose defaults  :", inspect.signature(math.isclose))
print("np.isclose defaults    : rtol =", inspect.signature(np.isclose).parameters["rtol"].default, " atol =", inspect.signature(np.isclose).parameters["atol"].default)
print("math.isclose(1e-20, 0.0)     :", math.isclose(1e-20, 0.0), "  <- near zero a relative test never passes; abs_tol is needed")
print("math.isclose(1e-20, 0.0, abs_tol=1e-12):", math.isclose(1e-20, 0.0, abs_tol=1e-12))
print("np.isclose(1e-20, 0.0)       :", np.isclose(1e-20, 0.0), "  <- atol = 1e-08 is already there")

# np.isclose(a, b) is not symmetric: the tolerance is scaled by b.
print("\nnp.isclose(100, 110, rtol=0.095, atol=0):", np.isclose(100, 110, rtol=0.095, atol=0), "   np.isclose(110, 100, ...):", np.isclose(110, 100, rtol=0.095, atol=0), "  (the test is |a - b| <= atol + rtol * |b|)")
print("math.isclose(100, 110, rel_tol=0.095)   :", math.isclose(100, 110, rel_tol=0.095), "   math.isclose(110, 100, ...)   :", math.isclose(110, 100, rel_tol=0.095), "  (it scales by the larger of the two)")

# What a tolerance should be depends on the dtype.
for dt in (np.float32, np.float64):
    eps = float(np.finfo(dt).eps)
    s = dt(0.0)
    for _ in range(1000):
        s = s + dt(0.1)
    if dt is np.float32:
        s32 = s
    print(f"\n{np.dtype(dt).name}: epsilon {eps:.1e}; 1000 additions of 0.1 give {float(s)!r}; relative gap from 100: {abs(float(s) - 100) / 100:.1e}; np.isclose with default rtol: {np.isclose(s, 100.0)}")

# In a test, use the assert that says how far off you were.
try:
    np.testing.assert_allclose(s32, 100.0, rtol=1e-6)
except AssertionError as error:
    print("\nassert_allclose(float32 total, 100, rtol=1e-6):", " ".join(str(error).split())[:200])
np.testing.assert_allclose(s32, 100.0, rtol=1e-4)
print("assert_allclose(float32 total, 100, rtol=1e-4): passes")
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0
0.1 + 0.2 == 0.3                : False    difference: 5.551115123125783e-17
math.isclose(0.1 + 0.2, 0.3)    : True

math.isclose defaults  : (a, b, *, rel_tol=1e-09, abs_tol=0.0)
np.isclose defaults    : rtol = 1e-05  atol = 1e-08
math.isclose(1e-20, 0.0)     : False   <- near zero a relative test never passes; abs_tol is needed
math.isclose(1e-20, 0.0, abs_tol=1e-12): True
np.isclose(1e-20, 0.0)       : True   <- atol = 1e-08 is already there

np.isclose(100, 110, rtol=0.095, atol=0): True    np.isclose(110, 100, ...): False   (the test is |a - b| <= atol + rtol * |b|)
math.isclose(100, 110, rel_tol=0.095)   : True    math.isclose(110, 100, ...)   : True   (it scales by the larger of the two)

float32: epsilon 1.2e-07; 1000 additions of 0.1 give 99.9990463256836; relative gap from 100: 9.5e-06; np.isclose with default rtol: True

float64: epsilon 2.2e-16; 1000 additions of 0.1 give 99.9999999999986; relative gap from 100: 1.4e-14; np.isclose with default rtol: True

assert_allclose(float32 total, 100, rtol=1e-6): Not equal to tolerance rtol=1e-06, atol=0 Mismatched elements: 1 / 1 (100%) Max absolute difference among violations: 0.00095367 Max relative difference among violations: 9.53674316e-06 ACTUAL: array(
assert_allclose(float32 total, 100, rtol=1e-4): passes
```

What to notice:

- **The defaults differ.** `math.isclose` has `rel_tol=1e-09` and `abs_tol=0.0`; `np.isclose` has `rtol=1e-05` and `atol=1e-08`. A test that passes in one can fail in the other.
- **Near zero a purely relative test never passes.** `math.isclose(1e-20, 0.0)` is `False` because the allowed error is a fraction of 0; set `abs_tol` (it is `True` with `abs_tol=1e-12`). `np.isclose` passes it because `atol` is already 1e-08, which is itself a decision about what "zero" means for your numbers.
- **`np.isclose` is not symmetric.** With `rtol=0.095, atol=0`, `isclose(100, 110)` is `True` and `isclose(110, 100)` is `False`, because it scales by the second argument ($|a-b| \le \text{rtol}\,|b|$). `math.isclose` scales by the larger of the two and gives `True` both ways.
- **Choose the tolerance from the arithmetic, not from habit.** A float32 total of 1000 additions of 0.1 is 99.9990463256836, a relative gap of 9.5e-06 from 100: `assert_allclose(..., rtol=1e-6)` fails with that number in its message, and `rtol=1e-4` passes. The tolerance of a test is a statement about the expected error.

---

## 9. How Small a Step for a Numerical Derivative (Hands-on)

The [derivatives lesson](../03-derivatives-partial-derivatives-and-chain-rule/README.md) defines the slope as a limit as $h \to 0$, and a central difference $\dfrac{f(x+h)-f(x-h)}{2h}$ approximates it, which is how people check a hand-written gradient. Two errors compete. A large $h$ makes the formula inexact (the *truncation* error, which shrinks like $h^2$ for this formula). A small $h$ makes $f(x+h)$ and $f(x-h)$ nearly equal, so their difference is a cancellation (Section 3), divided by the tiny $2h$ (the *rounding* error, which grows like $\varepsilon/h$). Smaller is not better.

The program takes $f(x) = e^x$ at $x = 1$, where the true slope is $e$:

```python
"""The step size of a finite difference: too big and the formula is wrong, too small and the subtraction loses the digits.

f(x) = e^x at x = 1, where the true slope is e. Central difference: (f(x + h) - f(x - h)) / (2 h).
"""
import numpy as np

print("numpy", np.__version__)
x, truth = 1.0, np.exp(1.0)
print(f"{'h':>8}  {'central difference':>20}  {'absolute error':>15}")
best = (None, np.inf)
for k in range(0, 17):
    h = 10.0 ** (-k)
    approx = (np.exp(x + h) - np.exp(x - h)) / (2 * h)
    err = abs(approx - truth)
    if err < best[1]:
        best = (h, err)
    print(f"{h:>8.0e}  {approx:>20.15f}  {err:>15.2e}")
print(f"\nsmallest error {best[1]:.1e} at h = {best[0]:.0e}; true slope {truth:.15f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0
       h    central difference   absolute error
   1e+00     3.194528049465325         4.76e-01
   1e-01     2.722814563947418         4.53e-03
   1e-02     2.718327133382714         4.53e-05
   1e-03     2.718282281505724         4.53e-07
   1e-04     2.718281832989611         4.53e-09
   1e-05     2.718281828517632         5.86e-11
   1e-06     2.718281828295588         1.63e-10
   1e-07     2.718281828517632         5.86e-11
   1e-08     2.718281821856294         6.60e-09
   1e-09     2.718281821856294         6.60e-09
   1e-10     2.718281155722480         6.73e-07
   1e-11     2.718292257952726         1.04e-05
   1e-12     2.718492098097158         2.10e-04
   1e-13     2.717825964282383         4.56e-04
   1e-14     2.708944180085382         9.34e-03
   1e-15     2.886579864025407         1.68e-01
   1e-16     0.000000000000000         2.72e+00

smallest error 5.9e-11 at h = 1e-05; true slope 2.718281828459045
```

![A log-log chart with the step h decreasing to the right from 1 to 1e-16. The error of the central-difference slope falls from about 0.5 at h = 1 to a minimum near 6e-11 at h = 1e-5, then rises again to about 3 at h = 1e-16, where the computed slope is 0.](images/step-size-u-curve.svg)

*A U shape: the left arm is the formula's own error, the right arm is cancellation.*

What to notice: the error falls by a factor of 100 for each factor of 10 in $h$ (4.53e-03, 4.53e-05, 4.53e-07, 4.53e-09: the $h^2$ law) down to $h = 10^{-4}$, is smallest near $h = 10^{-5}$ (5.9e-11), and then grows: 6.6e-09 at $10^{-8}$, 2.1e-04 at $10^{-12}$, and at $10^{-16}$ the computed slope is exactly 0 because $1 + 10^{-16}$ equals 1. The best step for this function is about $10^{-5}$, so the textbook value of about $\varepsilon^{1/3}$ (6e-6) is the right scale. The [derivatives lesson](../03-derivatives-partial-derivatives-and-chain-rule/README.md) has the same table for a different function (a logistic loss), and its central difference is also best at $h = 10^{-5}$ (error 7.96e-12). In gradient checks use $h$ near $10^{-5}$ and a relative tolerance of 1e-6 or looser, never $10^{-10}$.

---

## 10. A Stable Cross-Entropy (Hands-on)

The loss of a binary classifier from a logit $z$ and a label $y \in \{0, 1\}$ is usually written with the probability $p = \sigma(z) = 1/(1+e^{-z})$:

$$L = -\big(y \ln p + (1-y)\ln(1-p)\big)$$

By hand, $z = 2$, $y = 1$: $p = 1/(1+e^{-2}) = 0.8808$ and $L = -\ln 0.8808 = 0.1269$. The textbook form fails in two places. $e^{-z}$ overflows for a large negative $z$, and $1 - p$ is a subtraction of nearly equal numbers when $p$ is close to 1. Writing the loss in terms of $z$ removes both: using $-\ln\sigma(z) = \ln(1+e^{-z})$ and $-\ln(1-\sigma(z)) = \ln(1+e^{z})$,

$$L = \max(z, 0) - z\,y + \ln\!\big(1 + e^{-|z|}\big)$$

| Symbol | Meaning |
|---|---|
| $z$ | the logit, the raw score before the sigmoid |
| $y$ | the label, 0 or 1 |
| $e^{-\lvert z\rvert}$ | at most 1, so it never overflows |
| $\ln(1+u)$ | computed as `log1p(u)`, accurate for small $u$ (Section 3) |

Substituting $z = 2$, $y = 1$: $\max(2, 0) - 2 + \ln(1 + e^{-2}) = 0 + \ln 1.1353 = 0.1269$: the same. Libraries offer losses that take the logit rather than the probability for this reason; read the documentation of the one you use. The program compares both on extreme logits:

```python
"""Binary cross-entropy from a logit z with label y: the textbook formula against the stable one, on extreme logits. Constructed values."""
import warnings

import numpy as np
from scipy.special import expit

print("numpy", np.__version__)


def bce_naive(z, y):
    p = 1.0 / (1.0 + np.exp(-z))                 # the sigmoid, then the log
    return -(y * np.log(p) + (1 - y) * np.log(1 - p))


def bce_stable(z, y):
    return np.maximum(z, 0) - z * y + np.log1p(np.exp(-np.abs(z)))    # the same quantity, with no exp of a large positive number


print(f"{'z':>8}{'y':>3}  {'naive':>12}  {'stable':>12}")
for z, y in [(2.0, 1.0), (-2.0, 1.0), (30.0, 0.0), (40.0, 0.0), (-800.0, 1.0), (800.0, 0.0), (-800.0, 0.0)]:
    with warnings.catch_warnings(record=True):
        warnings.simplefilter("always")
        n = bce_naive(np.float64(z), y)
    print(f"{z:>8.0f}{y:>3.0f}  {float(n):>12.4f}  {float(bce_stable(np.float64(z), y)):>12.4f}")

# By hand for z = 2, y = 1: p = 1 / (1 + e^-2) = 0.8808, loss = -ln(0.8808) = 0.1269.
print("\nby hand z = 2, y = 1:", round(-np.log(1 / (1 + np.exp(-2))), 4))

with warnings.catch_warnings(record=True) as caught:
    warnings.simplefilter("always")
    bce_naive(np.float64(-800.0), 1.0)
print("the warnings of the naive version at z = -800:", sorted({w.category.__name__ + ": " + str(w.message) for w in caught}))
print("scipy.special.expit(-800) (a stable sigmoid):", expit(-800.0), " expit(800):", expit(800.0))

# Probabilities that are exactly 0 or 1 in a table of predictions: the log of 0 is -inf.
p = np.array([0.0, 0.3, 1.0])
y = np.array([1.0, 0.0, 1.0])
with np.errstate(all="ignore"):
    print("\nloss with p = [0, 0.3, 1] and y = [1, 0, 1]:", -(y * np.log(p) + (1 - y) * np.log(1 - p)))
eps = 1e-12
pc = np.clip(p, eps, 1 - eps)
print("after clipping p to [1e-12, 1 - 1e-12]       :", (-(y * np.log(pc) + (1 - y) * np.log(1 - pc))).round(4), " (finite, and a choice)")
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0
       z  y         naive        stable
       2  1        0.1269        0.1269
      -2  1        2.1269        2.1269
      30  0       30.0010       30.0000
      40  0           inf       40.0000
    -800  1           inf      800.0000
     800  0           inf      800.0000
    -800  0           nan        0.0000

by hand z = 2, y = 1: 0.1269
the warnings of the naive version at z = -800: ['RuntimeWarning: divide by zero encountered in log', 'RuntimeWarning: overflow encountered in exp']
scipy.special.expit(-800) (a stable sigmoid): 0.0  expit(800): 1.0

loss with p = [0, 0.3, 1] and y = [1, 0, 1]: [       inf 0.35667494        nan]
after clipping p to [1e-12, 1 - 1e-12]       : [27.631   0.3567  0.    ]  (finite, and a choice)
```

What to notice:

- **Ordinary logits agree** (0.1269 and 2.1269 to four digits).
- **A subtle error at $z = 30$, $y = 0$:** the textbook form gives 30.0010 and the stable form 30.0000. No `inf`, no warning, a wrong digit: $1 - p$ cancelled (Section 3).
- **At $z = 40$ and beyond,** the textbook loss is `inf` where the true loss is 40; at $z = -800$ with $y = 1$ it is `inf` (with the warnings `overflow encountered in exp` and `divide by zero encountered in log`) where the stable form gives 800; and at $z = -800$, $y = 0$ it is `nan` where the true loss is 0.
- **`scipy.special.expit`** is a stable sigmoid: `expit(-800)` is 0.0 and `expit(800)` is 1.0 with no warning.
- **Clipping probabilities** (`np.clip(p, 1e-12, 1 - 1e-12)`) turns the infinities into finite numbers (27.631 for a confident wrong prediction), but it is a choice that changes the loss; prefer the stable form from the logit. The [information theory lesson](../08-information-theory-entropy-kl-and-cross-entropy/README.md) defines cross-entropy, and the [logistic regression lesson](../../03-linear-models-and-svm/04-logistic-regression-and-odds-ratios/README.md) uses the log-odds form.

---

## 11. Common Mistakes and How to Fix Them (Hands-on)

Every number below is from a run in this lesson.

| Mistake | What you see | Fix |
|---|---|---|
| **`mean(x**2) - mean(x)**2` for a variance** | Error 9.7e-05 at an offset of $10^6$, 128.0 for a true 0.9947 at $10^9$; a negative variance and `nan` from the square root | `((x - x.mean())**2).mean()`, or Welford's update for a stream |
| **`np.exp(z)` before normalising** | `softmax([1000, 1001, 999])` is `[nan nan nan]` | Subtract `z.max()` first, or use the library's `softmax` / `logsumexp` |
| **A product of many probabilities** | `0.0` for 1,100 factors of 0.5 | Sum the logs; use log-sum-exp to add them |
| **`np.log(sigmoid(z))` or `np.log(1 - p)`** | 30.0010 for 30.0000; `inf` and `nan` at $\lvert z\rvert$ of hundreds | Loss from the logit: `max(z, 0) - z*y + log1p(exp(-abs(z)))` |
| **`==` on floats** | `0.1 + 0.2 == 0.3` is `False` | `math.isclose` or `np.isclose`, with an `abs_tol` near zero |
| **Accumulating in float32 or float16** | A count that stalls at 16,777,216; a sum of `inf` | Accumulate in float64; `np.sum` rather than `cumsum` for float32 totals |
| **A tiny step for a numerical gradient** | Error rises from 5.9e-11 at $10^{-5}$ to 2.1e-04 at $10^{-12}$ and the slope is 0 at $10^{-16}$ | $h \approx 10^{-5}$ for a central difference in float64 |
| **Fixing `nan` by hiding it** (`np.nan_to_num`, clipping) | The loss looks finite and the model is wrong | Find the first operation that produced `inf` or `nan` (`np.errstate(all="raise")`) and rewrite that one |

When a number is suspicious, three questions find the cause: **Is anything subtracted from something almost equal to it? Does anything exponentiate a number above 88 (float32) or 709 (float64)? Is a large number being added to a small one?**

---

## 12. Practice (Hands-on, then Advanced)

### Conceptual questions

1. Why can `1e16 + 1` equal `1e16` while `1e15 + 1` does not?
2. If the subtraction of two nearby floats is exact, why does cancellation still destroy accuracy?
3. Why does subtracting the maximum score not change a softmax, and what does it prevent?

<details>
<summary>Answers</summary>

1. The gap between floats grows with the number: it is about 0.125 near $10^{15}$ and 2 near $10^{16}$. Adding 1 is eight gaps in the first case and half a gap in the second, which rounds back (Section 2).
2. The subtraction adds no error, but its operands already carry rounding errors of about $\varepsilon|a|$, and after the leading digits cancel those errors are most of what is left: the relative error is multiplied by $|a|/|a-b|$ (Section 3).
3. It multiplies the numerator and denominator by the same $e^{-m}$, which cancels. It makes the largest exponent 0, so no term can exceed 1 and `exp` cannot overflow (Section 5).

</details>

### Numerical questions

4. What is the gap between float64 numbers near 1000, and is `1000.0 + 5e-14 == 1000.0`?
5. What is the largest whole number $n$ for which `np.exp(np.float32(n))` is finite?

```python
"""Checks for the two numerical practice questions: the spacing of floats near 1000, and the largest exponent a float32 can take."""
import math
import warnings

import numpy as np

warnings.simplefilter("ignore")

print("numpy", np.__version__)
print("float64 spacing at 1000.0 :", np.spacing(1000.0), " = 2**-43 =", 2.0 ** -43, " relative to 1000:", f"{np.spacing(1000.0) / 1000.0:.3e}")
print("1000.0 + 5e-14 == 1000.0  :", 1000.0 + 5e-14 == 1000.0, "   1000.0 + 6e-14 == 1000.0 :", 1000.0 + 6e-14 == 1000.0, " (half a gap is 5.7e-14)")
print("float64 spacing at 1e15:", np.spacing(1e15), "  1e15 + 1 == 1e15:", 1e15 + 1 == 1e15, "   at 1e16:", np.spacing(1e16), "  1e16 + 1 == 1e16:", 1e16 + 1 == 1e16)
print("float32 exp(88.0), exp(89.0):", np.exp(np.float32(88.0)), np.exp(np.float32(89.0)))
print("float64 exp(709.0), exp(710.0):", np.exp(709.0), end="  ")
print(np.exp(710.0))
print("math.exp(710.0) raises     :", end=" ")
try:
    math.exp(710.0)
except OverflowError as error:
    print("OverflowError:", error)
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0
float64 spacing at 1000.0 : 1.1368683772161603e-13  = 2**-43 = 1.1368683772161603e-13  relative to 1000: 1.137e-16
1000.0 + 5e-14 == 1000.0  : True    1000.0 + 6e-14 == 1000.0 : False  (half a gap is 5.7e-14)
float64 spacing at 1e15: 0.125   1e15 + 1 == 1e15: False    at 1e16: 2.0   1e16 + 1 == 1e16: True
float32 exp(88.0), exp(89.0): 1.6516363e+38 inf
float64 exp(709.0), exp(710.0): 8.218407461554972e+307  inf
math.exp(710.0) raises     : OverflowError: math range error
```

<details>
<summary>Answers</summary>

4. 1000 lies between $2^9 = 512$ and $2^{10}$, so the gap is $2^{9-52} = 2^{-43} = 1.137\times10^{-13}$, a relative gap of 1.14e-16. Half a gap is 5.7e-14, so `1000.0 + 5e-14 == 1000.0` is `True` and `1000.0 + 6e-14` is not. The run shows both, and also the spacing at $10^{15}$ (0.125) and $10^{16}$ (2.0) for question 1.
5. $\ln(3.40\times10^{38}) = 88.72$, so the largest whole $n$ is 88: `np.exp(np.float32(88.0))` is 1.65e+38 and `np.exp(np.float32(89.0))` is `inf`. In float64 the limits are 709 and 710, and `math.exp(710.0)` raises `OverflowError` where `np.exp(710.0)` returns `inf`.

</details>

### Implementation and debugging

6. **Find the bug.** The function `std_shortcut` should return the standard deviation of ten readings near $10^9$ with spread about 0.29. It returns `nan`. Say why, and fix it.
7. **Implement.** Write `log_sum_exp(z)` and `log_softmax(z)` that are correct for `z = [1000, 1001, 999]`, and check them against SciPy.

```python
"""Find the bug: the standard deviation of ten readings taken near 1e9, by the shortcut formula sqrt(mean(x^2) - mean(x)^2)."""
import warnings

import numpy as np

print("numpy", np.__version__)
warnings.simplefilter("ignore")


def std_shortcut(x):
    return np.sqrt((x ** 2).mean() - x.mean() ** 2)     # the buggy function


def std_fixed(x):
    return np.sqrt(((x - x.mean()) ** 2).mean())       # subtract the mean first


# Constructed readings: the true spread is about 0.29, the level is about one billion.
small = np.arange(10) * 0.1                            # 0.0, 0.1, ..., 0.9
for level in (0.0, 1e6, 1e9):
    x = small + level
    print(f"level {level:>8.0e}   shortcut {std_shortcut(x):>9.6f}   fixed {std_fixed(x):.6f}")

x = small + 1e9
print("\nvariance by the shortcut at level 1e9:", (x ** 2).mean() - x.mean() ** 2, " (a variance cannot be negative)")
print("x ** 2 at 1e9 is about", f"{(x ** 2)[0]:.3e}", "and float64 spacing there is", np.spacing((x ** 2)[0]))
```

**Observed output (Python 3.13.14, NumPy 2.6.0):**

```text
numpy 2.6.0
level    0e+00   shortcut  0.287228   fixed 0.287228
level    1e+06   shortcut  0.287262   fixed 0.287228
level    1e+09   shortcut       nan   fixed 0.287228

variance by the shortcut at level 1e9: -128.0  (a variance cannot be negative)
x ** 2 at 1e9 is about 1.000e+18 and float64 spacing there is 128.0
```

<details>
<summary>Answers</summary>

6. The shortcut subtracts two numbers of size $10^{18}$ ($x^2$ at $10^9$), whose gap is 128.0 (printed in the run), to recover a variance of 0.08: the cancellation of Section 4. The computed variance is -128.0, and the square root of a negative number is `nan`. The fix subtracts the mean first, `np.sqrt(((x - x.mean())**2).mean())`, which gives 0.287228 at every level. Note that at level $10^6$ the shortcut ran and returned 0.287262, wrong in the fifth digit, with no error.
7. The solution:

```python
"""Solution to implementation exercise: a stable log_sum_exp and log_softmax, checked on scores where the naive forms fail."""
import warnings

import numpy as np
from scipy.special import log_softmax as scipy_log_softmax
from scipy.special import logsumexp as scipy_logsumexp

warnings.simplefilter("ignore")
print("numpy", np.__version__)


def log_sum_exp(z):
    """log(sum_j exp(z_j)) for a 1-D array, without leaving the range of floats."""
    m = np.max(z)
    if not np.isfinite(m):                 # all -inf (or an inf): nothing to shift by
        return m
    return m + np.log(np.sum(np.exp(z - m)))


def log_softmax(z):
    """log p_k = z_k - log(sum_j exp(z_j)). The probabilities themselves are never formed."""
    return z - log_sum_exp(z)


z = np.array([1000.0, 1001.0, 999.0])
print("naive log(sum(exp(z)))     :", np.log(np.sum(np.exp(z))))
print("log_sum_exp(z)             :", round(float(log_sum_exp(z)), 6), "  scipy:", round(float(scipy_logsumexp(z)), 6))
print("log_softmax(z)             :", log_softmax(z).round(6), "  scipy:", scipy_log_softmax(z).round(6))
print("probabilities from it      :", np.exp(log_softmax(z)).round(6), " sum =", round(float(np.exp(log_softmax(z)).sum()), 12))

w = np.array([-1000.0, -1001.0, -1005.0])
print("\nlow scores: log_sum_exp(w) :", round(float(log_sum_exp(w)), 6), "  scipy:", round(float(scipy_logsumexp(w)), 6))
print("all -inf   : log_sum_exp   :", log_sum_exp(np.array([-np.inf, -np.inf])), "  (a sum of zero probability, log = -inf)")

rng = np.random.default_rng(0)
Z = rng.normal(0, 300, size=(1000, 5))
err = np.max(np.abs(np.array([log_softmax(row) for row in Z]) - scipy_log_softmax(Z, axis=1)))
print("\n1000 random rows with scores of spread 300: largest difference from scipy", f"{err:.1e}")
```

```text
numpy 2.6.0
naive log(sum(exp(z)))     : inf
log_sum_exp(z)             : 1001.407606   scipy: 1001.407606
log_softmax(z)             : [-1.407606 -0.407606 -2.407606]   scipy: [-1.407606 -0.407606 -2.407606]
probabilities from it      : [0.244728 0.665241 0.090031]  sum = 1.0

low scores: log_sum_exp(w) : -999.681825   scipy: -999.681825
all -inf   : log_sum_exp   : -inf   (a sum of zero probability, log = -inf)

1000 random rows with scores of spread 300: largest difference from scipy 2.3e-13
```

The naive `log(sum(exp(z)))` is `inf`; the stable value is 1001.407606 and agrees with SciPy. Log-softmax is `[-1.407606, -0.407606, -2.407606]`, and its exponentials add to 1. The guard for a maximum that is not finite returns it unchanged, so a row of all $-\infty$ gives $-\infty$ (zero probability) rather than `nan`. On 1,000 random rows with scores of spread 300 the largest difference from SciPy is 2.3e-13.

</details>

### A decision scenario

8. *A constructed scenario, not a documented incident.* A teammate's feature-scaling code divides each column by its standard deviation, computed as `np.sqrt((x**2).mean() - x.mean()**2)`. Most columns scale fine, but one column of readings that sit near one billion and vary by a fraction produces `nan` for some batches and wrong scales for others. What do you ask for, and what do you change?

<details>
<summary>Answer</summary>

Ask to see the variance before the square root, on one failing batch: a negative value, or one far from a two-pass computation, confirms the cancellation of Section 4 (the run in question 6 shows -128.0 for a true 0.08). Replace the formula with the mean-subtracted form, or with a library routine such as `np.var`, which subtracts the mean first, and add a test on a column with a large offset and a small spread, the case the original tests did not contain. Do not clip the `nan` away: that hides the cause and leaves wrong scales in the columns that did not fail loudly.

</details>

### Independent exercise

9. Write a one-pass (streaming) variance with Welford's update. Check it by hand on $[2, 4, 6]$ and compare it with the shortcut and the two-pass formula at offsets $0$, $10^6$, $10^8$ and $10^9$.

<details>
<summary>Solution</summary>

```python
"""Solution to the independent exercise: a one-pass (streaming) mean and variance, Welford's update, against the shortcut formula. Standard library only."""
import random
import statistics

rng = random.Random(0)
base = [rng.gauss(0.0, 1.0) for _ in range(10_000)]


def shortcut(xs):
    m = sum(xs) / len(xs)
    return sum(v * v for v in xs) / len(xs) - m * m


def welford(stream):
    """One pass, constant memory. After each value: n, mean and m2 (the sum of squared distances from the current mean)."""
    n, mean, m2 = 0, 0.0, 0.0
    for x in stream:
        n += 1
        delta = x - mean               # distance from the OLD mean
        mean += delta / n
        m2 += delta * (x - mean)       # times the distance from the NEW mean
    return m2 / n                      # population variance


print("by hand: [2, 4, 6] -> variance", welford([2, 4, 6]), "(mean 4, squared distances 4, 0, 4, divided by 3 gives 2.667)")
print(f"\n{'offset':>9}  {'reference':>10}  {'shortcut rel. error':>20}  {'welford rel. error':>19}  {'two-pass rel. error':>20}")
for offset in (0.0, 1e6, 1e8, 1e9):
    xs = [v + offset for v in base]
    ref = float(statistics.pvariance(xs))
    a, b = shortcut(xs), welford(xs)
    m = sum(xs) / len(xs)
    c = sum((v - m) ** 2 for v in xs) / len(xs)
    print(f"{offset:>9.0e}  {ref:>10.6f}  {abs(a - ref) / ref:>20.1e}  {abs(b - ref) / ref:>19.1e}  {abs(c - ref) / ref:>20.1e}")
```

```text
by hand: [2, 4, 6] -> variance 2.6666666666666665 (mean 4, squared distances 4, 0, 4, divided by 3 gives 2.667)

   offset   reference   shortcut rel. error   welford rel. error   two-pass rel. error
    0e+00    0.994725               0.0e+00              1.0e-15               0.0e+00
    1e+06    0.994725               9.7e-05              1.5e-12               1.1e-16
    1e+08    0.994725               1.0e+00              1.3e-09               1.1e-16
    1e+09    0.994725               1.3e+02              1.4e-08               2.5e-15
```

The update keeps a running mean and the running sum of squared distances $M_2$: with $\delta = x - \text{mean}$, $\text{mean} \mathrel{+}= \delta/n$ and $M_2 \mathrel{+}= \delta\,(x - \text{mean}_{\text{new}})$. It never squares a large number, so it survives the offsets where the shortcut fails (relative error 1.4e-08 at $10^9$ against 1.3e+02 for the shortcut). It is not as accurate as the two-pass formula (2.5e-15 at $10^9$): one pass over a stream has a price, a small error that grows with the offset. The [gradient descent lesson](../../03-linear-models-and-svm/01-gradient-descent-for-linear-regression/README.md) uses this update to standardise features as they stream past.

</details>

### Interview questions

#### Beginner

> [!interview]
> Why does `0.1 + 0.2 == 0.3` return `False` in Python, and how should you compare floats?

<details><summary>What a strong answer covers</summary>

- `0.1`, `0.2` and `0.3` have no exact binary form, so each is stored as the nearest float, and the sum is `0.30000000000000004`, about 5.6e-17 away from the stored `0.3` (Section 8).
- It is not a Python bug; it is how binary floating point works in every language.
- Compare with a tolerance: `math.isclose(a, b)` or `np.isclose`, and set an absolute tolerance when comparing with zero.

</details>

> [!interview]
> What is machine epsilon, and what is its value for float32 and float64?

<details><summary>What a strong answer covers</summary>

- The gap between 1.0 and the next larger float; also the size of the relative rounding error. float32 1.19e-07, float64 2.22e-16 (Section 2).
- The gap near a number $x$ is about $\varepsilon|x|$, so a float64 carries about 16 digits and a float32 about 7.

</details>

#### Intermediate

> [!interview]
> Your softmax returns `nan` for large logits. What is wrong and how do you fix it?

<details><summary>What a strong answer covers</summary>

- `exp` of a number above 709.78 (float64) or 88.72 (float32) is `inf`, and `inf / inf` is `nan`.
- Subtract the maximum logit first: the probabilities are unchanged because the same factor cancels, and every exponent is at most 0.
- For a log probability use log-sum-exp (`scipy.special.logsumexp`, `log_softmax`) and never `log(softmax(z))`, which the multiclass softmax lesson shows returning $-\infty$.

</details>

> [!interview]
> Why is `np.var` more reliable than `np.mean(x**2) - np.mean(x)**2`?

<details><summary>What a strong answer covers</summary>

- The shortcut subtracts two large, nearly equal numbers (cancellation); the error is about $\varepsilon\,\mu^2/\sigma^2$. The run gave 9.7e-05 at an offset of $10^6$ and a negative variance at $10^9$.
- The two-pass form subtracts the mean first and squares small numbers; its error stayed at 2.5e-15.
- For a stream, Welford's update, which is less accurate than two-pass but not catastrophic.

</details>

#### Advanced

> [!interview]
> A training run's loss becomes `nan` after several hours. How do you find the first bad operation?

<details><summary>What a strong answer covers</summary>

- Turn the silent failure into a loud one near its source: `np.errstate(all="raise")`, or the framework's anomaly detection, then print the first step where a tensor is not finite.
- Think of the three mechanisms: an `exp` of a large number, a `log` or division by 0 (a probability that underflowed or was clipped to 0), and a cancellation that produced a negative variance.
- Fix the formula, not the symptom: loss from logits, log-sum-exp, a small epsilon where a variance is divided by, a lower learning rate or gradient clipping if the weights themselves blow up. Do not hide `nan` with `nan_to_num`.

</details>

> [!interview]
> How would you choose the step for a numerical gradient check, and what precision should you expect?

<details><summary>What a strong answer covers</summary>

- Two errors compete: truncation falls with $h$ (as $h^2$ for a central difference), rounding rises as $\varepsilon/h$. The sum has a minimum near $h \approx \varepsilon^{1/3}$, about $10^{-5}$ in float64.
- The run for $e^x$ gave a best error of 5.9e-11 at $h = 10^{-5}$ and 2.1e-04 at $10^{-12}$, with a slope of exactly 0 at $10^{-16}$.
- Compare with a relative tolerance (1e-6 or looser) and expect to lose half the digits; use a relative error, not an absolute one, when gradients are large or small.

</details>

The 17 quiz questions for this lesson are in the [Floating point and stability quiz](/practice/quiz/ml-math-floating-point-stability/).

---

## 13. An Error Model: Predicting a Cancellation Before You Run It (Advanced)

Section 3 gave the rule of thumb: relative error of a difference is about $\varepsilon|a|/|a-b|$. For the variance shortcut the operands are $\overline{x^2}$ and $\mu^2$, both near $\mu^2$, and the difference is $\sigma^2$, so

$$\text{relative error of the shortcut} \;\approx\; \varepsilon\,\frac{\mu^2}{\sigma^2}$$

The program measures the ratio $\mu^2/\sigma^2$ on the data of Section 4 for offsets $\mu$ from $10^2$ to $10^7$, predicts the error as $\varepsilon\,\mu^2/\sigma^2$, and compares it with the measured error. It uses the standard library only.

```python
"""Why the naive variance fails the way it does: the error should be about epsilon * (mean squared / variance). Predicted against measured.

Standard library only. 10,000 constructed numbers with variance 1, shifted by an offset (the same data as variance_stability.py).
"""
import random
import statistics
import sys

eps = sys.float_info.epsilon
rng = random.Random(0)
base = [rng.gauss(0.0, 1.0) for _ in range(10_000)]
print(f"{'offset':>8}  {'mean^2 / variance':>18}  {'predicted size eps*ratio':>25}  {'measured relative error':>24}")
for offset in (1e2, 1e3, 1e4, 1e5, 1e6, 1e7):
    xs = [v + offset for v in base]
    m = sum(xs) / len(xs)
    naive = sum(v * v for v in xs) / len(xs) - m * m
    ref = float(statistics.pvariance(xs))
    ratio = m * m / ref
    print(f"{offset:>8.0e}  {ratio:>18.3e}  {eps * ratio:>25.2e}  {abs(naive - ref) / ref:>24.2e}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
  offset   mean^2 / variance   predicted size eps*ratio   measured relative error
   1e+02           1.005e+04                   2.23e-12                  4.43e-13
   1e+03           1.005e+06                   2.23e-10                  6.26e-11
   1e+04           1.005e+08                   2.23e-08                  1.11e-08
   1e+05           1.005e+10                   2.23e-06                  3.04e-06
   1e+06           1.005e+12                   2.23e-04                  9.67e-05
   1e+07           1.005e+14                   2.23e-02                  5.30e-03
```

What to notice:

- **The prediction is the right size.** The ratio grows by a factor of 100 for each factor of 10 in the offset, and so do both columns. The measured error is 0.2 to 1.4 times the predicted one (4.43e-13 against 2.23e-12 at the smallest offset, 3.04e-06 against 2.23e-06 at $10^5$, 5.30e-03 against 2.23e-02 at the largest): within a factor of 5 of an estimate that took one multiplication.
- **What it buys you.** Before running anything on data with $\mu/\sigma = 10^4$ you can say the shortcut keeps about $16 - 8 = 8$ digits, and with $\mu/\sigma = 10^8$ none.
- **The same reasoning, other places.** The amplification $|a|/|a-b|$ is a *condition number* of the subtraction. The condition number of a matrix plays the same role in solving $Xw = y$, and the [ordinary least squares lesson](../../03-linear-models-and-svm/00-ordinary-least-squares-and-normal-equation/README.md) shows the normal equations squaring it.
- **The limit of the model.** It is an order-of-magnitude estimate for one subtraction; a long chain of operations can accumulate more.

---

## Further Reading and Sources

- [Python tutorial: Floating-Point Arithmetic: Issues and Limitations](https://docs.python.org/3/tutorial/floatingpoint.html): why "most decimal fractions cannot be represented exactly as binary fractions", and why `0.1 + 0.1 + 0.1` need not equal `0.3` (Sections 1 and 8).
- [NumPy: `numpy.finfo`](https://numpy.org/doc/stable/reference/generated/numpy.finfo.html): machine limits per format; its `eps` is "the difference between 1.0 and the next smallest representable float larger than 1.0", which is 2**-52, about 2.22e-16, for float64 (Section 2).
- [NumPy: `numpy.spacing`](https://numpy.org/doc/stable/reference/generated/numpy.spacing.html): "the distance between x and the nearest adjacent number", the gap of Section 2.
- [Python: `math.isclose`](https://docs.python.org/3/library/math.html): `rel_tol` and `abs_tol`, and a default relative tolerance of 1e-09 (Section 8).
- [NumPy: `numpy.isclose`](https://numpy.org/doc/stable/reference/generated/numpy.isclose.html): its test is "not symmetric in a and b" and "assumes b is the reference value", unlike `math.isclose` (Section 8).
- [SciPy: `scipy.special.logsumexp`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.special.logsumexp.html): `np.log(np.sum(np.exp(a)))` "calculated in a numerically more stable way" (Sections 5 and 6).
- [Goldberg, What Every Computer Scientist Should Know About Floating-Point Arithmetic](https://docs.oracle.com/cd/E19957-01/806-3568/ncg_goldberg.html): the definition of catastrophic and benign cancellation, and Theorem 11, "if subtraction is performed with a guard digit, and y/2 <= x <= 2y, then x - y is computed exactly" (Section 3).
- [Wikipedia: Algorithms for calculating variance](https://en.wikipedia.org/wiki/Algorithms_for_calculating_variance): the textbook shortcut and why "cancellation can lead to the precision of the result to be much less than the inherent precision", and the shifted, two-pass and online (Welford) alternatives (Section 4 and the independent exercise).

## Cheat Sheet

> [!cheatsheet] Floating point and stability
> ### The moves
> - Gap near $x$ is about $\varepsilon|x|$: $\varepsilon$ = 2.2e-16 (float64), 1.2e-07 (float32), 9.8e-04 (float16).
> - Variance: subtract the mean first, `((x - x.mean())**2).mean()`; for a stream use Welford's update.
> - Softmax: `np.exp(z - z.max())` then divide by the sum; log probability: `z - logsumexp(z)`.
> - Add log probabilities instead of multiplying; add probabilities as `logsumexp`.
> - Loss from a logit: `max(z, 0) - z*y + log1p(exp(-abs(z)))`.
> - Compare with `math.isclose(a, b, abs_tol=...)` or `np.isclose`; never `==`.
>
> ### Decide
> - A subtraction of nearly equal numbers: rewrite it (`log1p`, `expm1`, $1/(\sqrt{x+1}+\sqrt{x})$, $2\sin^2(x/2)$), do not just add precision.
> - float32 for parameters and activations; float64 for sums, variances and losses where cheap; float16 only with care.
> - Numerical gradient: central difference with $h \approx 10^{-5}$ in float64.
> - A test tolerance: choose it from the expected error (a float32 total of 1000 additions needed `rtol=1e-4`), not from habit.
>
> ### Numbers worth remembering
> - `exp` overflows above 709.78 (float64), 88.72 (float32), 11.09 (float16); smallest float64 is 4.9e-324 ($e^{-744.4}$).
> - `1e16 + 1 == 1e16`; float32 stops counting at 16,777,216 ($2^{24}$); float64 at about 9.0e15 ($2^{53}$).
> - Shortcut variance: 9.7e-05 error at offset $10^6$, 128.0 for a true 0.9947 at $10^9$; two-pass at most 2.5e-15.
> - Central difference of $e^x$: best error 5.9e-11 at $h = 10^{-5}$.
>
> ### Traps
> - `softmax([1000, 1001, 999])` without the shift is `nan`; `log(softmax(z))` can be `-inf`.
> - `np.log(1 - p)` with $p$ near 1 loses digits even when it does not overflow (30.0010 for 30.0000).
> - `math.isclose(x, 0.0)` is `False` unless `abs_tol` is set; `np.isclose(a, b)` is not symmetric.
> - `cumsum` in float32 stalls where `sum` (pairwise) does not.
>
> ### Before you ship
> - [ ] Every variance, softmax and cross-entropy was run on an extreme input (offset $10^9$, scores of 1,000, logits of $\pm800$).
> - [ ] Probabilities of long sequences are kept as logs.
> - [ ] Float comparisons use a tolerance chosen on purpose.
> - [ ] Nothing hides a `nan` (`nan_to_num`, clipping) without a note on its cause.

## Next

Continue to **[Module 05: Gradient Descent: Batch, SGD, Momentum, and Adam](../05-gradient-descent-sgd-momentum-and-adam/README.md)**, which takes the derivative of Section 9 and uses it to walk downhill, and where the absorbed updates of Section 7 show up as stalled training.

[← Previous Module](../03-derivatives-partial-derivatives-and-chain-rule/README.md) | [Track Overview](../README.md) | [Next Module →](../05-gradient-descent-sgd-momentum-and-adam/README.md)
