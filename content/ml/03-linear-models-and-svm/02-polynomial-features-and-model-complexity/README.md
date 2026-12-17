# Module 02: Polynomial Features, Basis Expansion, and Complexity

> **Prerequisites:** [Track 03, Module 01: Gradient Descent and Conditioning for Linear Regression](../01-gradient-descent-for-linear-regression/README.md)  
> **Estimated Time:** 100-120 minutes with the lab and the programs  
> **Target Audience:** ML engineers, data scientists and backend engineers who fit curves to measurements, and anyone who has typed `PolynomialFeatures(degree=5)` without being sure what it did

> [!TIP]
> **The Golden Rule of Basis Expansion:** A model that is linear in its weights can follow a curve if you give it columns that are curves of the input, but **every column you add must earn its place on held-out data, must be scaled before it is raised to a power, and must never be trusted outside the range of inputs it was fitted on.** Inside that range a degree-2 curve and a degree-10 curve can look the same; one step outside, one of them is off by a few miles per gallon and the other by a hundred.

---

## Why This Matters

Straight lines are a poor description of most things that get measured. A car's fuel use falls steeply with horsepower at first and then flattens; a server's delay climbs slowly and then sharply near capacity. The standard trick is to keep the linear model of Modules 00 and 01 and change the columns: instead of $x$, give it $x$, $x^2$, $x^3$, and so on. The fit is still least squares, still convex, still one formula. This is called **basis expansion**, and `PolynomialFeatures` in scikit-learn does it in one line.

The danger is also one line. A polynomial has one free choice, its degree, and the training error can only fall as the degree grows. Nothing in the fit tells you where to stop, or what the curve does where there is no data.

**A real case: regression discontinuity and the Huai River (Chen et al. 2013; Gelman and Imbens 2019).** A study in the *Proceedings of the National Academy of Sciences* compared life expectancy on the two sides of China's Huai River, north of which free winter heating was provided by burning coal. It reported that life expectancies are about 5.5 years lower in the north (95% confidence interval 0.8 to 10.2 years), using a regression discontinuity design: fit a curve of life expectancy against distance from the river on each side, and read the jump between the two curves at the river. A paper by Gelman and Imbens, "Why High-Order Polynomials Should Not Be Used in Regression Discontinuity Designs" (*Journal of Business & Economic Statistics* 37(3), 2019), argues against fitting such curves with high-degree polynomials. A discontinuity estimate is the value of each fitted curve at the *edge* of its data, and the edge is exactly where a polynomial is least trustworthy. This lesson measures that edge effect on data you can check, and gives you the tools to see it before it reaches a conclusion. (I could not open the full text of either paper from this machine, so the lesson relies only on the title of the first and the abstract of the second, both confirmed through Crossref.)

**The same effect on 392 cars (measured for this lesson).** The data are the cars of the UCI Auto MPG table: horsepower against miles per gallon. A degree-2 curve cuts the error on held-out cars from 4.78 mpg (a line) to 4.10. After that, more degrees buy almost nothing (4.05 at degree 10). And if the cars with more than 120 horsepower are hidden from the fit and the curves are asked about them, the degree-2 curve is off by 2.9 mpg, the degree-3 curve by 146 mpg, and the degree-5 curve by 265 mpg. Raw horsepower raised to the 8th power makes the training error *rise* to 23 mpg, which a least-squares fit can never do: the solver has silently given up.

What you will be able to do after this module:

- Say what a polynomial fit is (a linear fit on new columns) and count the columns it creates.
- Choose a degree with cross-validation, and say why the lowest score is not always the right pick.
- Scale before you raise to a power, and read `rank_` and the condition number to see when a fit has failed.
- Predict where a polynomial will go wrong (the ends of the data) and what to use instead (splines, a guard, a simpler model).

---

## 1. Build It Up: From Five Cars to a Degree Sweep

### 1.1 By Hand: A Line, Then a Curve Through Five Cars

Real data: five cars from the UCI Auto MPG table (Quinlan 1993), horsepower against miles per gallon. To keep the arithmetic small, rescale the horsepower to $x = (\text{hp} - 110)/40$:

| car | hp | $x$ | mpg |
| ---: | ---: | ---: | ---: |
| 1 | 70 | $-1$ | 30 |
| 2 | 90 | $-0.5$ | 24 |
| 3 | 110 | $0$ | 18 |
| 4 | 150 | $1$ | 18 |
| 5 | 190 | $2$ | 15 |

The line of Module 00 needs three sums: $\bar{x} = 0.3$, $\bar{y} = 21$, $S_{xx} = \sum x^2 - n\bar{x}^2 = 6.25 - 0.45 = 5.8$, $S_{xy} = \sum xy - n\bar{x}\bar{y} = 6 - 31.5 = -25.5$. So the slope is $-25.5/5.8 = -4.3966$ per unit of $x$, which is **10.99 mpg lost per 100 horsepower**, and the intercept is $21 + 4.3966 \times 0.3 = 22.319$. The line misses the cars by a total squared error of 31.89.

Now give the model more columns. Degree 2 uses $1, x, x^2$; degree 3 adds $x^3$; degree 4 adds $x^4$. Each is the same least-squares problem as before, with a design matrix whose columns are the powers:

$$\Phi = \begin{bmatrix} 1 & x_1 & x_1^2 & \cdots & x_1^k \\ \vdots & & & & \vdots \\ 1 & x_5 & x_5^2 & \cdots & x_5^k \end{bmatrix}, \qquad \hat{w} = (\Phi^T\Phi)^{-1}\Phi^T y.$$

**Pause here.** There are five cars and the degree-4 model has five columns. Before you run anything: what is its training error, and what will it predict for a car of 230 horsepower, which is only a little beyond the cars it has seen?

<details><summary>Answer</summary>

Its training error is **exactly zero**: five unknowns and five equations have a solution, so the curve passes through every car. That is true of any five points with different $x$, whatever they measure. The prediction at 230 hp ($x = 3$) is **-68.4 mpg**, a car that makes gas. The program below prints all of it; the curve is exact on the cars and absurd one step beyond them. (The fastest car in the full table, at 230 hp, does 16 mpg.)

</details>

### 1.2 The Slow Way: Exact Fractions, and Then the Same Thing in Floats

The program below does the five cars with the normal equations $(\Phi^T\Phi)\hat{w} = \Phi^T y$ solved in exact fractions, so every digit it prints is right. It prints the training error and the prediction at 230 hp for degrees 0 to 4.

```python
"""Five real cars, a line and a curve through them, by hand and by program.

The cars are from the UCI Auto MPG table (Quinlan 1993): horsepower and miles per gallon. The horsepower is rescaled to x = (hp - 110) / 40 so the numbers stay small.
Exact fractions, standard library only, so it runs in the page.
"""
from fractions import Fraction as F

cars = [(70, 30), (90, 24), (110, 18), (150, 18), (190, 15)]
xs = [F(hp - 110, 40) for hp, _ in cars]
ys = [F(mpg) for _, mpg in cars]


def solve(a, b):
    """Gaussian elimination in exact fractions: solve a w = b."""
    n = len(b)
    m = [row[:] + [b[i]] for i, row in enumerate(a)]
    for c in range(n):
        p = next(r for r in range(c, n) if m[r][c] != 0)
        m[c], m[p] = m[p], m[c]
        m[c] = [v / m[c][c] for v in m[c]]
        for r in range(n):
            if r != c:
                m[r] = [v - m[r][c] * u for v, u in zip(m[r], m[c])]
    return [m[i][n] for i in range(n)]


def fit(degree):
    """Least squares by the normal equations (Phi'Phi) w = Phi'y, with Phi = [1, x, x^2, ...]."""
    phi = [[x**j for j in range(degree + 1)] for x in xs]
    gram = [[sum(row[i] * row[j] for row in phi) for j in range(degree + 1)] for i in range(degree + 1)]
    rhs = [sum(row[i] * y for row, y in zip(phi, ys)) for i in range(degree + 1)]
    return solve(gram, rhs)


def predict(w, x):
    return sum(c * x**j for j, c in enumerate(w))


print("x =", [str(x) for x in xs], " mpg =", [int(y) for y in ys])
print("degree  parameters  training error (sum of squares)  prediction at 230 hp (x = 3)")
for degree in range(0, 5):
    w = fit(degree)
    sse = sum((predict(w, x) - y) ** 2 for x, y in zip(xs, ys))
    print(f"{degree:6d}  {degree + 1:10d}  {float(sse):31.4f}  {float(predict(w, F(3))):28.2f}")
w1 = fit(1)
print(f"\nthe line: mpg = {float(w1[0]):.4f} - {-float(w1[1]):.4f} x, which loses {-float(w1[1]) / 40 * 100:.2f} mpg per 100 hp")
w4 = fit(4)
print("degree 4 weights:", [str(c) for c in w4])
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
x = ['-1', '-1/2', '0', '1', '2']  mpg = [30, 24, 18, 18, 15]
degree  parameters  training error (sum of squares)  prediction at 230 hp (x = 3)
     0           1                         144.0000                         21.00
     1           2                          31.8879                          9.13
     2           3                          11.2740                         20.32
     3           4                           2.8590                          0.52
     4           5                           0.0000                        -68.40

the line: mpg = 22.3190 - 4.3966 x, which loses 10.99 mpg per 100 hp
degree 4 weights: ['18', '-87/10', '43/5', '27/10', '-13/5']
```

What to notice: the training error falls $144 \to 31.9 \to 11.3 \to 2.86 \to 0$ as columns are added, which tells you nothing about the cars you have not seen; and the prediction at 230 hp goes $21.0, 9.1, 20.3, 0.5, -68.4$, which tells you the answer depends on the degree more than on the cars. The degree-4 weights come out as exact fractions ($18, -87/10, 43/5, 27/10, -13/5$): five points leave no freedom, so there is nothing to average out.

The formula has a price that the five cars do not show. The next program takes 31 cars (every 13th row of the 392) and solves the same normal equations twice: with ordinary floating-point numbers, and with exact fractions. The columns are horsepower as measured (powers up to $230^{12}$) or horsepower centred and scaled.

```python
"""Does the formula survive the units? The normal equations of a polynomial fit, in floating point and in exact fractions.

Thirty-one cars from the UCI Auto MPG table (every 13th row of the 392 with a known horsepower): horsepower and miles per gallon. The same fit is solved twice, once
with ordinary floats and once with exact fractions, with horsepower as measured and with horsepower centred and scaled. Standard library only, so it runs in the page.
"""
from fractions import Fraction as F

CARS = [(130, 18), (225, 14), (200, 10), (153, 14), (65, 31), (150, 17), (69, 26), (158, 13), (170, 13), (75, 24), (75, 25), (61, 32), (150, 16), (96, 24), (92, 25),
        (70, 29), (108, 19), (145, 15.5), (89, 25.5), (110, 19.9), (145, 19.2), (125, 17), (135, 18.2), (70, 34.2), (88, 26.4), (67, 36.4), (84, 30), (75, 32.4),
        (88, 34), (67, 38), (79, 28)]


def solve(a, b, exact):
    """Gaussian elimination with partial pivoting; the arithmetic is whatever the numbers are (float or Fraction)."""
    n = len(b)
    m = [row[:] + [b[i]] for i, row in enumerate(a)]
    for c in range(n):
        p = max(range(c, n), key=lambda r: abs(m[r][c]))
        m[c], m[p] = m[p], m[c]
        m[c] = [v / m[c][c] for v in m[c]]
        for r in range(n):
            if r != c:
                m[r] = [v - m[r][c] * u for v, u in zip(m[r], m[c])]
    return [m[i][n] for i in range(n)]


def fit(xs, ys, degree, exact):
    one = F(1) if exact else 1.0
    phi = [[one * x**j for j in range(degree + 1)] for x in xs]
    gram = [[sum(r[i] * r[j] for r in phi) for j in range(degree + 1)] for i in range(degree + 1)]
    rhs = [sum(r[i] * y for r, y in zip(phi, ys)) for i in range(degree + 1)]
    return solve(gram, rhs, exact)


def rms(xs, ys, w):
    return (sum((sum(c * x**j for j, c in enumerate(w)) - y) ** 2 for x, y in zip(xs, ys)) / len(xs)) ** 0.5


print("31 cars; training error (RMS, mpg) of the same least-squares fit, solved two ways")
print("degree | horsepower as measured: floats  exact | centred and scaled: floats  exact")
for degree in (1, 2, 3, 4, 6, 8, 10, 12):
    row = []
    for scaled in (False, True):
        xs_exact = [F(hp - 100, 50) if scaled else F(hp) for hp, _ in CARS]
        ys_exact = [F(str(m)) for _, m in CARS]
        xs_float = [float(x) for x in xs_exact]
        ys_float = [float(y) for y in ys_exact]
        w_float = fit(xs_float, ys_float, degree, False)
        w_exact = fit(xs_exact, ys_exact, degree, True)
        row += [rms(xs_float, ys_float, w_float), float(rms(xs_exact, ys_exact, w_exact))]
    print(f"{degree:6d} | {row[0]:29.4f} {row[1]:7.4f} | {row[2]:28.4f} {row[3]:7.4f}")
```

**Observed output:**

```text
31 cars; training error (RMS, mpg) of the same least-squares fit, solved two ways
degree | horsepower as measured: floats  exact | centred and scaled: floats  exact
     1 |                        3.6356  3.6356 |                       3.6356  3.6356
     2 |                        2.9669  2.9669 |                       2.9669  2.9669
     3 |                        2.9630  2.9630 |                       2.9630  2.9630
     4 |                        2.9492  2.9492 |                       2.9492  2.9492
     6 |                        2.9108  2.9108 |                       2.9108  2.9108
     8 |                        2.8678  2.8678 |                       2.8678  2.8678
    10 |                        2.7034  2.5682 |                       2.5682  2.5682
    12 |                        2.8201  2.5104 |                       2.5104  2.5104
```

What to notice:

- **Scaled columns: floats and fractions agree** at every degree, to four decimals.
- **Raw horsepower: they agree up to degree 8** and then part. At degree 10 the floating-point solution has a training error of 2.7034 where the exact solution has 2.5682, and at degree 12 it is 2.8201 against 2.5104. The float answer is not the least-squares polynomial any more: the normal equations square the condition number of the problem, and that is the first place the digits go.
- The cure is not exact arithmetic (that is slow) but better columns, which is the next step.

### 1.3 One Change at a Time: 392 Cars

Now the whole table: 392 cars with a known horsepower, 274 for fitting and 118 held out (a fixed random split; Workflow 1 has the code). Each step below changes one thing.

**Step 1: add $x^2$.** The line has a held-out error of 4.78 mpg. A degree-2 curve has 4.10, with the training error falling from 4.95 to 4.47. That is a real gain, the size of the whole curve in the scatter plot: fuel use falls fast at low horsepower and flattens.

**Step 2: keep adding.** From degree 3 to 10, with the columns scaled, the training error creeps from 4.47 to 4.33 and the held-out error stays between 4.04 and 4.09. Ten-fold cross-validation says the same with a spread: 4.347 at degree 2 against 4.307 at degree 7, a difference of 0.04 mpg when the fold-to-fold spread is 0.5. The lowest CV error is at degree 7, but the simplest degree within one standard error of it is **degree 2**.

![A scatter of miles per gallon against horsepower for 392 cars with fitted polynomial curves of degree 1, 2, 6 and 10. The line is too stiff for the bend; the degree 2 curve follows it; degrees 6 and 10 follow degree 2 over the crowd and wiggle at the two ends where cars are scarce.](images/poly-degree-fits.svg)

*Same cars, four degrees. In the middle of the data the curves agree; they differ at the two ends, where there are few cars to hold them.*

**Step 3: forget to scale.** Raise raw horsepower (46 to 230) to a power and the columns span $46^{10}$ to $230^{10}$. The error goes the wrong way: from degree 3, the training error is 5.32 mpg, **worse than the degree-2 fit's 4.47**, and at degree 8 it is 23.2. A least-squares fit that contains the simpler model cannot do worse than it, so this is not overfitting, it is a failure: `LinearRegression` in scikit-learn drops the singular values smaller than $10^{-6}$ of the largest (its `tol`), and `model.rank_` says it kept 3 of 4 columns at degree 3 and 2 of 11 at degree 10. Scaling first (one line, `StandardScaler()` ahead of `PolynomialFeatures`) removes the problem: the condition number at degree 10 falls from $10^{27}$ to $4 \times 10^5$.

**Step 4: change the basis.** Even scaled, powers of $t$ are strongly alike: $t^k$ and $t^{k+1}$ are correlated at about -0.5 on $[-1, 1]$ and at 0.98 to 0.996 for raw horsepower. Legendre polynomials, which are built to be uncorrelated on an even spread of points, keep the condition number at most 17 up to degree 15. The table is in section 2.

![Left: train and test RMSE against degree, falling from degree 1 to 2 and flat after; a dashed line shows the unscaled fit's training error rising. Right: the condition number of the design matrix against degree for three bases, with powers of raw horsepower passing 1e16 at degree 6.](images/poly-error-and-conditioning.svg)

*Left: the error stops improving after degree 2. Right: the cost of each extra degree depends on the columns you chose.*

### 1.4 Try It: Fit the Slower Cars, Ask About the Faster Ones

The lab fits a polynomial to the cars with at most a chosen horsepower and shows the rest as hollow dots, the cars the curve was never shown. Three sliders and buttons: the degree, where the fitting range stops, and the columns (raw horsepower, a scaled horsepower, or Legendre polynomials). Things to try:

- **Degree 2, scaled, fit up to 120 hp.** The held-out error is 2.90 mpg: the curve follows the cars beyond the range it was fitted on. Now drag the range to 100 hp: the error becomes 37.4, and at 90 hp 45.5. The curve did not get worse; the data it saw stopped before the bend.
- **Degree 3, then 5, same range.** The held-out error is 145.8 and then 265.0. The curve is fine over the fitted cars (4.71 and 4.70 mpg on them) and leaves the plot beyond them. Three or four extra columns bought 0.1 mpg on the cars it saw.
- **All cars, raw columns, degree 3.** It is fine here (condition number $5.5 \times 10^7$, error 4.35). Move to degree 8: the readout shows rank 5 of 9 columns, condition number $2.3 \times 10^{21}$, and the error rises to 8.14 mpg. Switch the columns to "Powers of a scaled hp" and the same degree has a condition number of 783 and an error of 4.25.
- **Legendre, degree 10, fit up to 120.** The condition number is $4.3 \times 10^8$ and the held-out error is $1.3 \times 10^8$ mpg. A good basis fixes the arithmetic, and does nothing about the extrapolation.
- **Fit up to 150 hp, degree 2.** The curve now has the bend, and the held-out error is 2.87.

<!-- play: poly-reach-lab -->

### 1.5 The Ladder, in One Line Each

1. A line has two columns, $1$ and $x$. Adding $x^2$ gives the curve one bend; each further power adds one more place the curve may turn.
2. With $n$ distinct points a degree $n - 1$ polynomial passes through all of them (1.1). Training error says nothing.
3. Scale before you raise to a power (1.2, step 3), and look at the condition number.
4. Choose the degree with held-out data, and prefer the simplest one that is within noise of the best (step 2).
5. Keep the inputs of the model inside the range it was fitted on (section 3).

---

## 2. The Mathematics: Columns, Conditioning and Edges

### Linear in the Weights, Not in the Input

A feature map $\phi:\mathbb{R}^d \to \mathbb{R}^M$ turns an input into a longer row, and the model is $f(x) = w^T\phi(x)$. It is linear in $w$, so everything of Modules 00 and 01 applies unchanged with $\Phi$ in place of $X$: the normal equations, convexity, the step-size limit $2/\lambda_{\max}$ of gradient descent, the whole of it. Two facts to keep:

- The fitted values are $\hat{y} = H y$ with $H = \Phi(\Phi^T\Phi)^{-1}\Phi^T$, and $\operatorname{tr}H = M$ when the columns are independent. A polynomial fit therefore *uses* $M$ degrees of freedom out of the $n$ it has: with $M = n$ the training error is zero (section 1.1), and the weights are not unique when $M > n$ (Exercise 3).
- The model is not linear in the input, so a straight line through the transformed data is a curve in the original.

### Counting the Columns

For $d$ inputs and all products up to degree $k$ (including the constant), the number of columns is $\binom{d + k}{k}$. It is the number of ways to put $k$ identical balls in $d + 1$ boxes. `PolynomialFeatures` produces exactly these columns:

```text
how many columns does PolynomialFeatures make? (d inputs, degree k, with the constant column)
   d         k=2         k=3         k=4         k=5
   1           3           4           5           6
   3          10          20          35          56
  10          66         286       1,001       3,003
  50       1,326      23,426     316,251   3,478,761
 100       5,151     176,851   4,598,126  96,560,646
d = 100, degree 4: 4,598,126 columns; 100,000 rows of float64 would take 3.68 TB
horsepower, weight and year, degree 1: 4 columns
horsepower, weight and year, degree 2: 10 columns, for example hp^2, hp wt, hp yr, wt^2, wt yr
horsepower, weight and year, degree 3: 20 columns, for example hp^2, hp wt, hp yr, wt^2, wt yr
```

A few rows to remember: 10 inputs at degree 2 give 66 columns, at degree 3 give 286; 100 inputs at degree 4 give 4,598,126 columns, which for 100,000 rows of float64 is 3.68 terabytes. The cars give a taste: horsepower, weight and year at degree 3 are 20 columns for three inputs. The count is the reason polynomial features are used with a few inputs, or with the interactions you have reason to expect, and not on a wide table.

### Why the Columns Fight: Conditioning

The design matrix of a one-input polynomial is a Vandermonde matrix. Its columns $x^k$ and $x^{k+1}$ look alike: for the 392 horsepower values the correlation between neighbouring columns is 0.9828 for $k = 1$ and 0.9960 for $k = 6$. When columns are that alike, $\Phi^T\Phi$ is close to singular; the condition number $\kappa(\Phi) = \sigma_{\max}/\sigma_{\min}$ says how close, and solving the normal equations squares it (Module 00). Measured on the 392 cars:

```text
condition number of the design matrix of 392 cars, by basis and degree
basis                           degree 2    degree 4    degree 6    degree 8   degree 10   degree 15
powers of hp (as measured)       1.3e+05     2.7e+10     6.8e+15     3.5e+21     1.3e+27     6.6e+40
powers of hp - 100, / 50         3.4e+00     3.6e+01     5.3e+02     9.7e+03     1.7e+05     2.7e+08
powers of t in [-1, 1]           5.6e+00     2.7e+01     1.4e+02     7.8e+02     4.1e+03     3.4e+05
Legendre in t                    4.0e+00     5.5e+00     7.3e+00     8.1e+00     9.4e+00     1.7e+01
Chebyshev in t                   4.0e+00     6.1e+00     7.4e+00     8.2e+00     8.6e+00     9.9e+00

correlation between neighbouring columns, corr(x^k, x^(k+1)), for k = 1 to 6
  hp as measured:  0.9828  0.9858  0.9890  0.9919  0.9943  0.9960
  t in [-1, 1]:    -0.4752  -0.5620  -0.5112  -0.5280  -0.4958  -0.5009
```

Read the table by rows. Powers of horsepower as measured reach $10^{16}$, the limit of double precision, at degree 6. Subtracting 100 and dividing by 50 (a change of units, no change to the curve) cuts degree 10 from $10^{27}$ to $10^5$. Mapping horsepower to $[-1, 1]$ and using **Legendre polynomials**, which are orthogonal on that interval:

$$\int_{-1}^{1} P_j(t)\,P_k(t)\,dt = \frac{2}{2k+1}\,\delta_{jk},$$

gives a design matrix that is nearly orthogonal when the points are spread evenly, and a condition number of at most 17 even at degree 15. (Chebyshev polynomials behave the same way.) A condition number is a **worst-case bound** on how much errors in the data can be amplified, not a forecast of how many digits you will lose: a number near $10^{16}$ says the fit *may* have no correct digits, and `rank_` or a comparison with a better basis tells you whether it did.

**Scaling first or last?** `StandardScaler` before `PolynomialFeatures` and after it give the same curve, because the columns span the same space:

```text
degree 2: scale then expand: cond 2.6e+00; expand then scale: cond 1.1e+01; largest difference between the two sets of predictions 4.3e-14 mpg
degree 5: scale then expand: cond 1.3e+02; expand then scale: cond 5.6e+03; largest difference between the two sets of predictions 3.0e-12 mpg
```

The predictions agree to $10^{-12}$ mpg. What differs is the condition number: 2.6 against 11 at degree 2, and 130 against 5,600 at degree 5. Scale first.

### Runge's Phenomenon and Chebyshev Points

Carl Runge (1901) showed that interpolating $f(x) = 1/(1 + 25x^2)$ at equally spaced points gets *worse* as points are added. For the polynomial $p_n$ through $n + 1$ nodes $x_0, \dots, x_n$:

$$f(x) - p_n(x) = \frac{f^{(n+1)}(\xi)}{(n+1)!}\,\prod_{j=0}^{n}(x - x_j) \quad \text{for some } \xi \in [-1, 1].$$

The product is largest near the ends when the nodes are equally spaced, and for this $f$ the derivative factor grows with $n$ faster than the factorial in the denominator. The nodes that minimise the largest value of the product are the **Chebyshev points** $x_j = \cos\big(\tfrac{(2j+1)\pi}{2n+2}\big)$, which crowd towards the ends; there the product equals $T_{n+1}(x)/2^n$, whose largest value is $2^{-n}$. Measured, with the interpolant solved exactly through $n + 1$ points:

```text
largest error of the polynomial through n + 1 points on [-1, 1], measured on a fine grid
degree n   equally spaced   Chebyshev points   (error at x = 0.95, equally spaced)
       4            0.438              0.402   0.202
       6            0.617              0.264   0.445
       8            1.045              0.171   0.934
      10            1.916              0.109   1.881
      12            3.663              0.069   3.657
      16           14.394              0.033   12.687
      20           59.822              0.015   39.995
```

![The function 1 over 1 plus 25 x squared with two degree-10 polynomials through 11 of its points: one through equally spaced points swings below zero and overshoots near both ends (largest error 1.92), one through Chebyshev points stays close (largest error 0.11).](images/poly-runge.svg)

*The same degree, the same number of points, a different choice of where to measure.*

The lesson for data is not "use Chebyshev points": you rarely choose where your data lie. It is that the error of a polynomial concentrates at the ends of the data, and the more flexible the polynomial the worse it is there. The same thing happens when the polynomial is fitted by least squares to noisy data and then used beyond its range: far from the data, $p(x) \approx w_k x^k$, and the leading weight, which was fitted to wiggles in the middle, decides the prediction.

### Bias, Variance and the Degree

Module 01.04 derived the decomposition: the expected squared error at a point is bias squared plus variance plus noise, $\mathbb{E}[(y - \hat{f})^2] = (f - \bar{f})^2 + \operatorname{Var}(\hat{f}) + \sigma^2$. In these terms a line has bias on the cars (the data bend) and little variance; each added column removes bias and adds variance, and the variance is largest where the data are scarce. Degree 2 captures the bend; from degree 3 on the extra columns mostly add variance, which is why the held-out error stays flat (4.09, 4.09, 4.09, 4.06) while the curve's behaviour at the ends changes wildly. More data shrinks the variance, which is why a degree that is safe with 392 cars may not be with 40.

---

## 3. Real Case Study: Cars Faster Than the Ones You Fitted

The Huai River design reads a curve at the edge of its data. The cars let us do the same thing and check the answer. Fit on the 290 cars with at most 120 horsepower, then ask about the 102 faster ones (up to 230 hp), whose mpg is known. The fits are scaled polynomials, plus two cubic splines (Workflow 3):

```text
trained on the 290 cars with at most 120 hp; held out: the 102 cars above 120 hp (up to 230)
the held-out cars have mean mpg 14.9, range 9.0 to 32.7

model                                    train RMSE  held-out RMSE   prediction at 230 hp  at 300 hp
polynomial, degree 1                           4.85          11.04                  -13.2      -32.3
polynomial, degree 2                           4.83           2.90                   12.6       24.6
polynomial, degree 3                           4.71         145.78                  508.2     1651.7
polynomial, degree 5                           4.70         265.03                 1109.7     7721.3
polynomial, degree 8                           4.61     1743893.22             -9033553.7 -209462456.6
cubic spline, 4 knots                          4.70          23.48                   60.0       84.3
cubic spline, 4 knots, constant beyond         4.70           7.51                   21.8       21.8

the one car with 230 hp in the data gets 16 mpg
```

![A scatter of mpg against horsepower; cars up to 120 hp in grey, faster cars hollow in a shaded region. The degree 1 and 2 curves stay near the held-out cars; the degree 3 and 5 curves leave the plot upwards.](images/poly-extrapolation.svg)

*Curves fitted to the grey cars and judged on the hollow ones. Degree 2 reaches; degree 3 and 5 do not.*

What the numbers say:

- **On the cars it was fitted to, nothing separates the models**: 4.85, 4.83, 4.71, 4.70 and 4.61 mpg for degrees 1, 2, 3, 5 and 8. A reader who looked only at the fit would pick degree 8.
- **Beyond the range they spread by six orders of magnitude**: 11.0, 2.9, 145.8, 265.0 and about 1.7 million mpg. At 230 hp the degree-8 curve says -9.0 million mpg; the one car with 230 hp does 16.
- **The degree-2 curve that did well is not safe either.** The table below moves the cut. With the cut at 100 hp the same degree-2 curve is off by 37.4 mpg on the faster cars, at 110 by 16.8, at 120 by 2.9. Whether it extrapolates well depends on whether the training range has already seen the bend.
- **The spline is no cure by itself.** With linear extrapolation beyond its last knot it predicts 60 mpg at 230 hp (error 23.5); with a constant extension, 21.8 (error 7.5). Neither is "right": a spline stays tame, but it carries on in the direction the last piece was heading.

```text
held-out RMSE for the cars above the cut, by cut and polynomial degree (scaled columns):
  cut  train n  held n       deg 1       deg 2       deg 3       deg 5
  100      242     150       12.41       37.38       80.62    12575.03
  110      276     116       12.65       16.82      126.94     3443.67
  120      290     102       11.04        2.90      145.78      265.03
  130      301      91       10.85        2.99       51.51     1147.72
  150      347      45        9.05        2.87       13.50      110.35
```

What to do about it:

1. **Know the range.** Store the minimum and maximum of every input at training time and check each request against them; outside the range, fall back to a simple model or refuse. This catches the failure before the curve is evaluated.
2. **Use the lowest degree that is within noise of the best** (section 1.3, step 2), and put the training range into the validation: hold out the *edge* of the data, as the cut here does, when the model will be used there.
3. **Prefer local pieces to one global curve** when the shape is irregular: splines (`SplineTransformer`) are piecewise polynomials joined smoothly, so a wiggle at one end cannot move the other end. They do not extrapolate any better; they extrapolate more gently.
4. **Penalise** large weights: Module 03 adds a ridge penalty, which keeps the high powers small and tames the ends without removing columns.
5. **Never read an estimate off the edge of a high-degree fit without a check.** That is the Gelman and Imbens argument in one sentence.

---

## 4. Practical Hands-On Workflows (Python 3.13, NumPy 2.5, scikit-learn 1.10)

The data file is `auto-mpg.data` from the [UCI repository](https://archive.ics.uci.edu/dataset/9/auto+mpg) (the six rows with `?` for horsepower are dropped; 392 cars remain). Run each script from the folder that holds it.

### Workflow 1: A Degree Sweep, Raw and Scaled

```python
import numpy as np
from sklearn.model_selection import KFold, cross_val_score, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures, StandardScaler
from sklearn.linear_model import LinearRegression

# UCI Auto MPG (auto-mpg.data): mpg is column 0, horsepower column 3; six rows have "?" for horsepower and are dropped
rows = [line.split("	")[0].split() for line in open("auto-mpg.data", encoding="latin-1")]
cars = np.array([[float(r[0]), float(r[3])] for r in rows if "?" not in r])
mpg, hp = cars[:, 0], cars[:, 1]
print(f"{len(hp)} cars, horsepower {hp.min():.0f} to {hp.max():.0f}, mpg {mpg.min():.1f} to {mpg.max():.1f}")

X_train, X_test, y_train, y_test = train_test_split(hp.reshape(-1, 1), mpg, test_size=118, random_state=0)
rmse = lambda m, X, y: float(np.sqrt(np.mean((m.predict(X) - y) ** 2)))

print("\nraw horsepower as the column, powers taken in horsepower units (no scaling):")
print("degree  columns  rank_used   cond(design)   train RMSE   test RMSE")
for k in (1, 2, 3, 4, 5, 6, 7, 8, 10):
    poly = PolynomialFeatures(k, include_bias=True)
    A = poly.fit_transform(X_train)
    model = LinearRegression(fit_intercept=False).fit(A, y_train)
    print(f"{k:6d}  {A.shape[1]:7d}  {model.rank_:9d}  {np.linalg.cond(A):12.2e}  {rmse(model, A, y_train):10.3f}  {rmse(model, poly.transform(X_test), y_test):10.3f}")

print("\nthe same, with StandardScaler before the powers, and 10-fold cross-validation on all 392 cars:")
print("degree  cond(design)   train RMSE   test RMSE   10-fold CV RMSE (mean, spread)")
cv = KFold(10, shuffle=True, random_state=0)
scores = {}
for k in range(1, 11):
    pipe = make_pipeline(StandardScaler(), PolynomialFeatures(k), LinearRegression(fit_intercept=False))
    pipe.fit(X_train, y_train)
    A = pipe[:-1].transform(X_train)
    folds = -cross_val_score(make_pipeline(StandardScaler(), PolynomialFeatures(k), LinearRegression(fit_intercept=False)), hp.reshape(-1, 1), mpg, cv=cv, scoring="neg_mean_squared_error")
    scores[k] = np.sqrt(folds)
    print(f"{k:6d}  {np.linalg.cond(A):12.2e}  {rmse(pipe, X_train, y_train):10.3f}  {rmse(pipe, X_test, y_test):10.3f}   {scores[k].mean():.3f} +- {scores[k].std():.3f}")
best = min(scores, key=lambda k: scores[k].mean())
limit = scores[best].mean() + scores[best].std() / np.sqrt(10)
simplest = min(k for k in scores if scores[k].mean() <= limit)
print(f"\nlowest CV error at degree {best}; the simplest degree within one standard error of it: {simplest}")
```

**Observed output:**

```text
392 cars, horsepower 46 to 230, mpg 9.0 to 46.6

raw horsepower as the column, powers taken in horsepower units (no scaling):
degree  columns  rank_used   cond(design)   train RMSE   test RMSE
     1        2          2      3.27e+02       4.949       4.781
     2        3          3      1.29e+05       4.470       4.099
     3        4          3      5.33e+07       5.319       5.106
     4        5          3      2.54e+10       8.057       7.998
     5        6          3      1.22e+13      11.577      11.876
     6        7          2      6.34e+15      21.834      22.787
     7        8          2      3.63e+18      22.734      23.620
     8        9          2      2.00e+21      23.246      24.101
    10       11          2      1.01e+27      23.763      24.612

the same, with StandardScaler before the powers, and 10-fold cross-validation on all 392 cars:
degree  cond(design)   train RMSE   test RMSE   10-fold CV RMSE (mean, spread)
     1      1.00e+00       4.949       4.781   4.900 +- 0.442
     2      3.46e+00       4.470       4.099   4.347 +- 0.535
     3      1.01e+01       4.468       4.090   4.355 +- 0.559
     4      4.75e+01       4.456       4.094   4.380 +- 0.546
     5      1.91e+02       4.383       4.092   4.342 +- 0.533
     6      8.96e+02       4.362       4.062   4.332 +- 0.533
     7      4.42e+03       4.345       4.038   4.307 +- 0.519
     8      2.08e+04       4.338       4.060   4.316 +- 0.522
     9      9.46e+04       4.334       4.057   4.334 +- 0.543
    10      4.28e+05       4.333       4.052   4.421 +- 0.588

lowest CV error at degree 7; the simplest degree within one standard error of it: 2
```

What to notice:

- **`rank_used` falls below the column count** for the raw columns from degree 3 on (3 of 4, then 3 of 5, 2 of 7): scikit-learn 1.10 passes its `tol` (1e-6) to the solver as a cutoff on singular values, so ill-conditioned directions are removed without a warning. The training error then *rises* with degree (4.47, 5.32, 8.06, 11.6): not overfitting, a failed fit.
- **Scaled, the condition number is 1 to $4 \times 10^5$** and the train error never rises; the held-out error stays between 4.04 and 4.10 from degree 2 to 10.
- **Cross-validation is noisy at this size**: the spread over ten folds is 0.5 mpg, ten times the difference between degree 2 and degree 7. The one-standard-error rule picks degree 2.

### Workflow 2: Which Columns? Conditioning, Counts, and Scaling Order

```python
import numpy as np
from numpy.polynomial import chebyshev, legendre
from sklearn.preprocessing import PolynomialFeatures

rows = [line.split("\t")[0].split() for line in open("auto-mpg.data", encoding="latin-1")]
cars = np.array([[float(r[0]), float(r[3]), float(r[4]), float(r[6])] for r in rows if "?" not in r])
mpg, hp, weight, year = cars.T

t = 2 * (hp - hp.min()) / (hp.max() - hp.min()) - 1               # horsepower mapped to [-1, 1]
bases = {
    "powers of hp (as measured)": lambda k: np.vander(hp, k + 1, increasing=True),
    "powers of hp - 100, / 50": lambda k: np.vander((hp - 100) / 50, k + 1, increasing=True),
    "powers of t in [-1, 1]": lambda k: np.vander(t, k + 1, increasing=True),
    "Legendre in t": lambda k: legendre.legvander(t, k),
    "Chebyshev in t": lambda k: chebyshev.chebvander(t, k),
}
print("condition number of the design matrix of 392 cars, by basis and degree")
print(f"{'basis':28s}" + "".join(f"{'degree ' + str(k):>12s}" for k in (2, 4, 6, 8, 10, 15)))
for name, make in bases.items():
    print(f"{name:28s}" + "".join(f"{np.linalg.cond(make(k)):12.1e}" for k in (2, 4, 6, 8, 10, 15)))

print("\ncorrelation between neighbouring columns, corr(x^k, x^(k+1)), for k = 1 to 6")
print("  hp as measured:  " + "  ".join(f"{np.corrcoef(hp**k, hp**(k + 1))[0, 1]:.4f}" for k in range(1, 7)))
print("  t in [-1, 1]:    " + "  ".join(f"{np.corrcoef(t**k, t**(k + 1))[0, 1]:.4f}" for k in range(1, 7)))

print("\nhow many columns does PolynomialFeatures make? (d inputs, degree k, with the constant column)")
print(f"{'d':>4s}" + "".join(f"{'k=' + str(k):>12s}" for k in (2, 3, 4, 5)))
for d in (1, 3, 10, 50, 100):
    counts = [PolynomialFeatures(k).fit(np.zeros((1, d))).n_output_features_ for k in (2, 3, 4)]
    from math import comb
    counts.append(comb(d + 5, 5))
    print(f"{d:4d}" + "".join(f"{c:12,d}" for c in counts))
d, k, n = 100, 4, 100_000
cols = PolynomialFeatures(k).fit(np.zeros((1, d))).n_output_features_
print(f"\nd = {d}, degree {k}: {cols:,} columns; {n:,} rows of float64 would take {n * cols * 8 / 1e12:.2f} TB")

X3 = np.column_stack([hp, weight, year])
for k in (1, 2, 3):
    poly = PolynomialFeatures(k).fit(X3)
    print(f"\nhorsepower, weight and year, degree {k}: {poly.n_output_features_} columns" + (f", for example {', '.join(poly.get_feature_names_out(['hp', 'wt', 'yr'])[4:9])}" if k >= 2 else ""))

# scale first and then take powers, or take powers and then scale each column: the same curve?
from sklearn.linear_model import LinearRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
x = hp.reshape(-1, 1)
for k in (2, 5):
    a = make_pipeline(StandardScaler(), PolynomialFeatures(k, include_bias=False), LinearRegression()).fit(x, mpg)
    b = make_pipeline(PolynomialFeatures(k, include_bias=False), StandardScaler(), LinearRegression()).fit(x, mpg)
    cond = lambda p: np.linalg.cond(p[:-1].transform(x))
    print(f"\ndegree {k}: scale then expand: cond {cond(a):.1e}; expand then scale: cond {cond(b):.1e}; largest difference between the two sets of predictions {np.max(np.abs(a.predict(x) - b.predict(x))):.1e} mpg")
```

**Observed output:**

```text
condition number of the design matrix of 392 cars, by basis and degree
basis                           degree 2    degree 4    degree 6    degree 8   degree 10   degree 15
powers of hp (as measured)       1.3e+05     2.7e+10     6.8e+15     3.5e+21     1.3e+27     6.6e+40
powers of hp - 100, / 50         3.4e+00     3.6e+01     5.3e+02     9.7e+03     1.7e+05     2.7e+08
powers of t in [-1, 1]           5.6e+00     2.7e+01     1.4e+02     7.8e+02     4.1e+03     3.4e+05
Legendre in t                    4.0e+00     5.5e+00     7.3e+00     8.1e+00     9.4e+00     1.7e+01
Chebyshev in t                   4.0e+00     6.1e+00     7.4e+00     8.2e+00     8.6e+00     9.9e+00

correlation between neighbouring columns, corr(x^k, x^(k+1)), for k = 1 to 6
  hp as measured:  0.9828  0.9858  0.9890  0.9919  0.9943  0.9960
  t in [-1, 1]:    -0.4752  -0.5620  -0.5112  -0.5280  -0.4958  -0.5009

how many columns does PolynomialFeatures make? (d inputs, degree k, with the constant column)
   d         k=2         k=3         k=4         k=5
   1           3           4           5           6
   3          10          20          35          56
  10          66         286       1,001       3,003
  50       1,326      23,426     316,251   3,478,761
 100       5,151     176,851   4,598,126  96,560,646

d = 100, degree 4: 4,598,126 columns; 100,000 rows of float64 would take 3.68 TB

horsepower, weight and year, degree 1: 4 columns

horsepower, weight and year, degree 2: 10 columns, for example hp^2, hp wt, hp yr, wt^2, wt yr

horsepower, weight and year, degree 3: 20 columns, for example hp^2, hp wt, hp yr, wt^2, wt yr

degree 2: scale then expand: cond 2.6e+00; expand then scale: cond 1.1e+01; largest difference between the two sets of predictions 4.3e-14 mpg

degree 5: scale then expand: cond 1.3e+02; expand then scale: cond 5.6e+03; largest difference between the two sets of predictions 3.0e-12 mpg
```

### Workflow 3: Extrapolation, Polynomials and Splines

```python
import numpy as np
from sklearn.linear_model import LinearRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures, SplineTransformer, StandardScaler

rows = [line.split("\t")[0].split() for line in open("auto-mpg.data", encoding="latin-1")]
cars = np.array([[float(r[0]), float(r[3])] for r in rows if "?" not in r])
mpg, hp = cars[:, 0], cars[:, 1]

cut = 120
train, held = hp <= cut, hp > cut
X, y = hp.reshape(-1, 1), mpg
print(f"trained on the {train.sum()} cars with at most {cut} hp; held out: the {held.sum()} cars above {cut} hp (up to {hp.max():.0f})")
print(f"the held-out cars have mean mpg {y[held].mean():.1f}, range {y[held].min():.1f} to {y[held].max():.1f}\n")

models = {f"polynomial, degree {k}": make_pipeline(StandardScaler(), PolynomialFeatures(k), LinearRegression()) for k in (1, 2, 3, 5, 8)}
models["cubic spline, 4 knots"] = make_pipeline(SplineTransformer(degree=3, n_knots=4, extrapolation="linear"), LinearRegression())
models["cubic spline, 4 knots, constant beyond"] = make_pipeline(SplineTransformer(degree=3, n_knots=4, extrapolation="constant"), LinearRegression())
print(f"{'model':40s} {'train RMSE':>10s} {'held-out RMSE':>14s} {'prediction at 230 hp':>22s} {'at 300 hp':>10s}")
for name, model in models.items():
    model.fit(X[train], y[train])
    tr = np.sqrt(np.mean((model.predict(X[train]) - y[train]) ** 2))
    te = np.sqrt(np.mean((model.predict(X[held]) - y[held]) ** 2))
    print(f"{name:40s} {tr:10.2f} {te:14.2f} {model.predict([[230.0]])[0]:22.1f} {model.predict([[300.0]])[0]:10.1f}")
print(f"\nthe one car with 230 hp in the data gets {y[hp == 230][0]:.0f} mpg")

# the same experiment with the cut moved: how much does the answer depend on where the training range ends?
print("\nheld-out RMSE for the cars above the cut, by cut and polynomial degree (scaled columns):")
print(f"{'cut':>5s} {'train n':>8s} {'held n':>7s}" + "".join(f"{'deg ' + str(k):>12s}" for k in (1, 2, 3, 5)))
for c in (100, 110, 120, 130, 150):
    tr_m, he_m = hp <= c, hp > c
    out = []
    for k in (1, 2, 3, 5):
        m = make_pipeline(StandardScaler(), PolynomialFeatures(k), LinearRegression()).fit(X[tr_m], y[tr_m])
        out.append(np.sqrt(np.mean((m.predict(X[he_m]) - y[he_m]) ** 2)))
    print(f"{c:5d} {tr_m.sum():8d} {he_m.sum():7d}" + "".join(f"{v:12.2f}" for v in out))
```

**Observed output:**

```text
trained on the 290 cars with at most 120 hp; held out: the 102 cars above 120 hp (up to 230)
the held-out cars have mean mpg 14.9, range 9.0 to 32.7

model                                    train RMSE  held-out RMSE   prediction at 230 hp  at 300 hp
polynomial, degree 1                           4.85          11.04                  -13.2      -32.3
polynomial, degree 2                           4.83           2.90                   12.6       24.6
polynomial, degree 3                           4.71         145.78                  508.2     1651.7
polynomial, degree 5                           4.70         265.03                 1109.7     7721.3
polynomial, degree 8                           4.61     1743893.22             -9033553.7 -209462456.6
cubic spline, 4 knots                          4.70          23.48                   60.0       84.3
cubic spline, 4 knots, constant beyond         4.70           7.51                   21.8       21.8

the one car with 230 hp in the data gets 16 mpg

held-out RMSE for the cars above the cut, by cut and polynomial degree (scaled columns):
  cut  train n  held n       deg 1       deg 2       deg 3       deg 5
  100      242     150       12.41       37.38       80.62    12575.03
  110      276     116       12.65       16.82      126.94     3443.67
  120      290     102       11.04        2.90      145.78      265.03
  130      301      91       10.85        2.99       51.51     1147.72
  150      347      45        9.05        2.87       13.50      110.35
```

### Workflow 4: Runge's Function, Equal Spacing against Chebyshev Points

```python
import numpy as np
from numpy.polynomial import chebyshev

f = lambda x: 1 / (1 + 25 * x**2)                      # Runge's function (1901)
grid = np.linspace(-1, 1, 4001)
print("largest error of the polynomial through n + 1 points on [-1, 1], measured on a fine grid")
print("degree n   equally spaced   Chebyshev points   (error at x = 0.95, equally spaced)")
for n in (4, 6, 8, 10, 12, 16, 20):
    x_eq = np.linspace(-1, 1, n + 1)
    x_ch = np.cos((2 * np.arange(n + 1) + 1) * np.pi / (2 * n + 2))
    out = []
    for nodes in (x_eq, x_ch):
        V = chebyshev.chebvander(nodes, n)             # interpolation: n + 1 points, degree n, solved exactly
        c = np.linalg.solve(V, f(nodes))
        out.append(np.max(np.abs(chebyshev.chebval(grid, c) - f(grid))))
    c_eq = np.linalg.solve(chebyshev.chebvander(x_eq, n), f(x_eq))
    print(f"{n:8d}   {out[0]:14.3f}   {out[1]:16.3f}   {abs(chebyshev.chebval(0.95, c_eq) - f(0.95)):.3f}")
```

**Observed output:**

```text
largest error of the polynomial through n + 1 points on [-1, 1], measured on a fine grid
degree n   equally spaced   Chebyshev points   (error at x = 0.95, equally spaced)
       4            0.438              0.402   0.202
       6            0.617              0.264   0.445
       8            1.045              0.171   0.934
      10            1.916              0.109   1.881
      12            3.663              0.069   3.657
      16           14.394              0.033   12.687
      20           59.822              0.015   39.995
```

---

## 5. Hands-On Exercises

1. **Count the columns.** A feature store has $d = 20$ inputs. A polynomial expansion with all interactions, degree 3, constant included. How many columns, and how many gigabytes for $n = 500{,}000$ rows in float64? How big is the Gram matrix $\Phi^T\Phi$?
2. **By hand.** Using the cars of section 1.1, fit the parabola $y = c_0 + c_1x + c_2x^2$ exactly through cars 1, 3 and 5 (at $x = -1, 0, 2$). What does it predict at 230 hp ($x = 3$)?
3. **More columns than rows.** You fit a degree-11 polynomial (12 columns) to 8 points. What is the rank of the design matrix, how many different curves pass exactly through the points, and which one does `numpy.linalg.lstsq` return?
4. **Choose the degree.** From the cross-validation column of Workflow 1 (mean 4.900, 4.347, 4.355, 4.380, 4.342, 4.332, 4.307, 4.316, 4.334, 4.421 for degrees 1 to 10; spread 0.442, 0.535, 0.559, 0.546, 0.533, 0.533, 0.519, 0.522, 0.543, 0.588), apply the one-standard-error rule.
5. **Digits.** For powers of raw horsepower at degree 6 the condition number is $6.8 \times 10^{15}$. How many decimal digits does that leave you in the worst case, and what did `rank_` say?
6. **Which model do you ship?** A car of 230 hp arrives at your service, which was trained on cars up to 120 hp. Using section 3, which of the models in the table would you let answer, and what would you do instead?

<details><summary>Answers</summary>

1. $\binom{23}{3} = 23 \cdot 22 \cdot 21/6 = $ **1,771 columns**. The matrix has $500{,}000 \times 1{,}771 = 885{,}500{,}000$ numbers of 8 bytes: 7.084 GB, or **6.60 GiB**. The Gram matrix is $1{,}771^2 \times 8 = $ **25 MB**.
2. With $c_0 = 18$ from the car at $x = 0$: the car at $x = -1$ gives $18 - c_1 + c_2 = 30$, so $c_2 - c_1 = 12$; the car at $x = 2$ gives $18 + 2c_1 + 4c_2 = 15$, so $2c_1 + 4c_2 = -3$. Substituting $c_2 = c_1 + 12$: $6c_1 + 48 = -3$, **$c_1 = -8.5$, $c_2 = 3.5$**. At $x = 3$: $18 - 25.5 + 31.5 = $ **24 mpg**. The car with 230 hp does 16: three points determine a parabola, not the car beyond them.
3. The design matrix has 12 columns and 8 rows, so its rank is at most 8: the program reports **rank 8**. The solutions of $\Phi w = y$ form a 4-dimensional family (the null space of $\Phi$ has dimension 4), and each of them fits the points to $10^{-14}$. `lstsq` returns the one with the smallest $\|w\|_2$ (the pseudoinverse solution). Add any null-space vector and the fit does not change; only the behaviour between the points does.
4. The lowest mean is 4.307 at degree 7, whose spread is 0.519; its standard error over 10 folds is $0.519/\sqrt{10} = 0.164$, so the limit is $4.307 + 0.164 = 4.471$. Degree 1 (4.900) is above it; degree 2 (4.347) is below it and is the simplest model under the limit: **degree 2**.
5. $\log_{10}(6.8 \times 10^{15}) = 15.8$ of the 16 digits double precision carries, so in the worst case **none are left**. The condition number is a bound, not a measurement; the evidence that this fit actually failed is the 2 of 7 columns that `rank_` reports and the training error of 21.8 against 4.5 for degree 2.
6. **None of them, without a guard.** On the faster cars the polynomials of degree 1, 2, 3, 5 and 8 are off by 11.0, 2.9, 145.8, 265.0 and 1,743,893 mpg, and degree 2's 2.9 depends on where the cut falls (37.4 at 100 hp). Reasonable answers: refuse or fall back to a conservative rule for an input beyond the training range, retrain with data that covers the bend, or use a model that does not extrapolate polynomially (a spline with a constant tail, 7.5 mpg off here). Log every request that hits the guard: they are the next training data.

</details>

### Independent Challenge

Take the diabetes table of Module 01 (`load_diabetes(scaled=False)`), body-mass index against disease progression. (a) Fit degrees 1 to 8 with scaled columns and 10-fold cross-validation and choose a degree with the one-standard-error rule. (b) Hold out the 20% of patients with the highest body-mass index, fit on the rest, and report the error of each degree on the held-out group. (c) Write two sentences on whether the degree chosen in (a) is the one you would trust in (b). Compare your numbers with the lab, which uses the same cars-versus-range idea on a different dataset.

---

## 6. Common Mistakes and Troubleshooting

### Anti-Pattern 1: Raising an Unscaled Input to a Power

```python
from sklearn.linear_model import LinearRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures, StandardScaler

# WRONG: powers of horsepower in horsepower units; at degree 6 the condition number is 6.8e15, and scikit-learn drops directions without a warning
model = make_pipeline(PolynomialFeatures(8), LinearRegression())

# RIGHT: scale first (the curve is the same, the condition number is not), and print rank_ once
model = make_pipeline(StandardScaler(), PolynomialFeatures(8), LinearRegression())
```

*Symptom:* training error that rises as you add columns (23 mpg at degree 8 in Workflow 1), or `rank_` below the number of columns. Scaling after the expansion gives the same predictions but a worse conditioning (5,600 against 130 at degree 5).

### Anti-Pattern 2: Picking the Degree by Training Error

Training error cannot rise with degree if the solver works, so it always favours the largest degree (and reaches exactly zero when columns equal points, section 1.1). Use held-out data, cross-validation, or the one-standard-error rule, and include the training-range edge in the held-out data when the model will be used there.

### Anti-Pattern 3: Trusting the Curve Beyond the Data

A flexible polynomial has nothing to hold it down outside its range: 146 mpg off at degree 3 and 1.7 million at degree 8 in section 3. Guard the range, or pick a model that fails gently.

### Anti-Pattern 4: Expanding a Wide Table

100 inputs at degree 4 are 4.6 million columns (3.68 TB for 100,000 rows). Expand a few inputs, or the interactions you can name, and use regularisation (Module 03) or a model that finds interactions itself (trees, Module 04) for the rest.

### Anti-Pattern 5: Fitting the Scaler on Test Data

A scaler or an expansion with a data-dependent part (a spline's knots) belongs inside the pipeline, fitted on the training rows only, and saved with the model. A scaler refitted on each batch of requests changes the columns under the weights.

---

## 7. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: A degree-6 fit has a smaller training error than degree 2 and a much larger test error. Is it overfitting?</strong></summary>

Not necessarily. First print `rank_` and the condition number of the design matrix. With unscaled columns the fit may have failed rather than overfitted: the training error of the raw degree-6 fit (21.8 mpg) is *worse* than the line's, and no overfitted least-squares model can be. Scale the columns, refit, and then compare train and test.

</details>

<details><summary><strong>Checkpoint 2: The model is accurate on the validation set and wildly wrong on a new customer segment. What do you check?</strong></summary>

The range. Compare the new segment's inputs with the minimum and maximum of the training inputs (section 3): validation rows drawn from the same range as the training rows cannot show an edge failure. Hold out the edge of the data in validation if the model will be used there.

</details>

### Checkpoint Quiz

1. Why is a polynomial regression still a *linear* model?
2. How many columns does a degree-3 expansion of 10 inputs have, constant included?
3. Why does scaling the input before taking powers matter if it does not change the fitted curve?
4. What does the one-standard-error rule choose, and why?
5. A degree-9 polynomial fits the training data beautifully. Name two checks before it goes into a service.

<details><summary>Answers</summary>

1. It is linear in the weights $w$; the columns are fixed functions of the input, so the loss is still a convex quadratic in $w$ and the normal equations still give the minimum.
2. $\binom{13}{3} = 286$.
3. The curve is the same in exact arithmetic; the arithmetic is not exact. At degree 6 the condition number of the design matrix falls from $7 	imes 10^{15}$ to $5 	imes 10^2$ when horsepower is shifted and scaled (section 2), and a badly conditioned fit can lose its digits or have directions removed by the solver.
4. The simplest model whose cross-validation error is within one standard error of the best: the differences among the leading candidates are smaller than the fold-to-fold noise, so the simpler one is the safer bet.
5. Held-out error (or cross-validation) against a lower degree, and the behaviour at and beyond the ends of the training range (a range guard and a held-out edge). Also: `rank_` and the condition number.

</details>

---

## 8. Interview Practice

> [!interview]
> Polynomial regression is "linear regression". Explain, and say what goes wrong as the degree grows.

<details><summary>What a strong answer covers</summary>

- Linear in the weights, with columns $1, x, \dots, x^k$; so the same normal equations and the same convexity apply.
- Training error falls with degree and reaches zero at $k = n - 1$, which says nothing about new data (section 1.1).
- Two things go wrong: variance (the curve follows noise, mostly at the ends) and conditioning (the columns become alike: for raw horsepower the neighbouring correlation is 0.98 to 0.996, the condition number $10^{16}$ at degree 6).
- Mention how you check: held-out error, the one-standard-error rule, `rank_`, and a held-out edge.

</details>

> [!interview]
> A colleague's regression discontinuity estimate uses a fifth-degree polynomial on each side. What do you ask?

<details><summary>What a strong answer covers</summary>

- The estimate is the value of each fitted curve at the edge of its data, where a high-degree polynomial is the least reliable. In section 3 the models that agreed on the fitted cars (4.6 to 4.9 mpg) disagreed by six orders of magnitude beyond them.
- Ask for the estimate at several degrees (it should not move), a local linear or low-order fit in a window around the cutoff, and confidence intervals that account for the choice. This is the argument of Gelman and Imbens (2019).
- A strong answer says the problem is the method's behaviour at the edge, not the quality of the study's data.

</details>

> [!interview]
> Your model uses `PolynomialFeatures(degree=3)` on 60 numeric columns. What is the cost and what would you try?

<details><summary>What a strong answer covers</summary>

- $\binom{63}{3} = 39{,}711$ columns: for 1 million rows that is 317 GB in float64, and the Gram matrix alone is 12.6 GB.
- Try fewer inputs, only the interactions you can justify, a penalty (Module 03), or a tree ensemble that finds interactions without writing them out.
- Mention scaling inside the pipeline and cross-validation for the degree.

</details>

> [!interview]
> Why do Chebyshev points beat equally spaced ones for polynomial interpolation, and does that help you when you fit data?

<details><summary>What a strong answer covers</summary>

- The interpolation error has the factor $\prod(x - x_j)$; Chebyshev points minimise its largest value ($2^{-n}$), equally spaced points make it large near the ends (Runge: largest error 59.8 at degree 20 against 0.015).
- You rarely choose where your data lie, so the practical lesson is that the error concentrates at the ends of the data, and that a design which samples the ends well (or a penalty or a spline) is what protects you.

</details>

### Senior Drills

1. **Show that a polynomial fit on $n$ points with $M = n$ columns has zero training error and that the weights are unique.** *Hint: the design matrix is a square Vandermonde matrix.*
2. **Show that near-duplicate inputs make a Vandermonde matrix ill-conditioned.** *Hint: compare two nearly equal rows.*
3. **Show that the number of columns of a degree-$k$ expansion of $d$ inputs is $\binom{d+k}{k}$.**

<details><summary>Answers</summary>

1. For distinct $x_1, \dots, x_n$ the square Vandermonde matrix has $\det V = \prod_{i<j}(x_j - x_i) \neq 0$, so $V$ is invertible, $Vw = y$ has exactly one solution, and the residual is zero. If two inputs coincide the determinant is zero (and the matrix is singular): two equal rows with different targets cannot both be fitted.
2. Take $u = (e_1 - e_2)/\sqrt{2}$. Then $\|u^TV\| = \|r_1 - r_2\|/\sqrt{2}$, where $r_i$ are the rows. If $|x_1 - x_2| = \epsilon$ the rows differ by $O(\epsilon)$, so $\sigma_{\min}(V) \le O(\epsilon)$, and $\kappa(V) = \sigma_{\max}/\sigma_{\min} \ge \sigma_{\max}/O(\epsilon)$ grows at least like $1/\epsilon$. Solving the normal equations squares it.
3. A column is a monomial $x_1^{a_1}\cdots x_d^{a_d}$ with $a_1 + \dots + a_d \le k$. Add a slack exponent $a_0 = k - \sum a_i \ge 0$: columns correspond to non-negative integer solutions of $a_0 + a_1 + \dots + a_d = k$, of which there are $\binom{k + d}{d} = \binom{d + k}{k}$ (stars and bars).

</details>

---

## Further Reading and Sources

- [UCI Machine Learning Repository, Auto MPG](https://archive.ics.uci.edu/dataset/9/auto+mpg): the 398-row table (Quinlan 1993) behind every number in this lesson; six rows have no horsepower.
- [scikit-learn, `PolynomialFeatures`](https://scikit-learn.org/stable/modules/generated/sklearn.preprocessing.PolynomialFeatures.html) and [`SplineTransformer`](https://scikit-learn.org/stable/modules/generated/sklearn.preprocessing.SplineTransformer.html): the expansions of Workflows 1 to 3 and the `extrapolation` options.
- [scikit-learn, `LinearRegression`](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LinearRegression.html): `rank_`, `singular_` and the `tol` parameter that Workflow 1 shows removing directions.
- [NumPy, `numpy.polynomial.legendre`](https://numpy.org/doc/stable/reference/routines.polynomials.legendre.html) and [`chebyshev`](https://numpy.org/doc/stable/reference/routines.polynomials.chebyshev.html): the orthogonal bases of Workflow 2.
- [Gelman and Imbens, "Why High-Order Polynomials Should Not Be Used in Regression Discontinuity Designs", *Journal of Business & Economic Statistics* 37(3):447 to 456 (2019)](https://doi.org/10.1080/07350015.2017.1366909) (Crossref-confirmed record; the publisher blocks automatic access, so read it in a browser).
- [Chen, Ebenstein, Greenstone and Li, "Evidence on the impact of sustained exposure to air pollution on life expectancy from China's Huai River policy", *PNAS* 110(32):12936 to 12941 (2013)](https://doi.org/10.1073/pnas.1300018110): the abstract quoted in the introduction (Crossref-confirmed record).
- [Hastie, Tibshirani and Friedman, *The Elements of Statistical Learning*, chapter 5 (basis expansions and splines)](https://web.stanford.edu/~hastie/ElemStatLearn/): the standard treatment of splines and of polynomial bases.
- Runge, "Über empirische Funktionen und die Interpolation zwischen äquidistanten Ordinaten", *Zeitschrift für Mathematik und Physik* 46:224 to 243 (1901): the original of the phenomenon of section 2.

## Cheat Sheet

> [!cheatsheet] Polynomial features and complexity
> ### The moves
> - `make_pipeline(StandardScaler(), PolynomialFeatures(k), LinearRegression())`: scale, expand, fit, in one object.
> - `PolynomialFeatures(k).fit(X).n_output_features_` counts the columns before you build them.
> - `model.rank_` and `np.linalg.cond(A)`: how many directions the solver kept, and how bad the columns are.
> - `KFold(10, shuffle=True)` with `cross_val_score(..., scoring="neg_mean_squared_error")` scores a degree.
> - `SplineTransformer(degree=3, n_knots=4, extrapolation="linear")` for a curve with local pieces.
> - `numpy.polynomial.legendre.legvander(t, k)` for a well-conditioned polynomial basis on $[-1, 1]$.
>
> ### Decide
> - Few inputs and a visible curve: low-degree polynomial or spline; many inputs: penalty or trees.
> - Degree: the simplest one within one standard error of the best cross-validation score.
> - Inputs may leave the training range: guard them, or use a model with a gentle tail.
> - Scale before expanding; the curve is the same and the conditioning is far better.
>
> ### Numbers worth remembering
> - Line 4.781 mpg held-out, degree 2 4.099, degree 10 4.052 (392 cars, 118 held out).
> - Neighbouring raw columns correlate at 0.9828 to 0.9960; raw hp reaches condition number 6.8e15 at degree 6.
> - Trained up to 120 hp, held-out error on faster cars: degree 2 2.90, degree 3 145.78, degree 5 265.03.
> - Same degree-2 curve with the cut at 100 hp: 37.38.
> - 10 inputs, degree 3: 286 columns; 100 inputs, degree 4: 4,598,126 columns (3.68 TB for 100,000 rows).
> - Runge, degree 20: largest error 59.822 equally spaced, 0.015 at Chebyshev points.
>
> ### Traps
> - Training error that rises with degree: the fit failed, check `rank_` (raw degree 8: 23.2 mpg).
> - Choosing the degree on training error: it always picks the largest.
> - Validation rows from the training range hide an edge failure.
> - A condition number is a worst-case bound, not a count of lost digits.
> - Fitting the scaler or knots on test rows, or refitting them per request batch.
>
> ### Before you ship
> - [ ] Scaler and expansion are inside one pipeline, fitted on training rows only.
> - [ ] `rank_` equals the number of columns.
> - [ ] Degree chosen by cross-validation, with the one-standard-error rule.
> - [ ] The training minimum and maximum of every input are stored and checked per request.
> - [ ] A held-out slice at the edge of the data has been scored.

## Next

Continue to **[Module 03: Regularization: Ridge (L2), Lasso (L1), and ElasticNet](../03-regularization-ridge-lasso-and-elasticnet/README.md)**, which keeps all the columns and instead penalises large weights, the cure for both the wiggle at the ends and the near-collinear columns of this module.

[← Previous Module](../01-gradient-descent-for-linear-regression/README.md) | [Track Overview](../README.md) | [Next Module →](../03-regularization-ridge-lasso-and-elasticnet/README.md)
