# Module 03: Regularization: Ridge (L2), Lasso (L1), and ElasticNet

> **Prerequisites:** [Track 03, Module 02: Polynomial Features, Basis Expansion, and Complexity](../02-polynomial-features-and-model-complexity/README.md) and [Module 00: Ordinary Least Squares](../00-ordinary-least-squares-and-normal-equation/README.md)  
> **Estimated Time:** 100-120 minutes with the lab and the programs  
> **Target Audience:** ML engineers, data scientists and quantitative analysts who fit linear models to many or correlated columns, and anyone who has set `alpha=` without knowing what it does

> [!TIP]
> **The Golden Rule of Regularization:** **Standardise the columns, then add a penalty on the size of the weights, and choose its strength with held-out data.** An L2 penalty (ridge) shrinks all the weights together and stabilises columns that move together; an L1 penalty (lasso) sets some weights to exactly zero; an elastic net does both. A penalty buys stability by accepting a little bias, so the gain depends on how unstable the unpenalised fit was: large on 50 columns and 60 patients, close to nothing on 10 columns and 442 patients.

---

## Why This Matters

Least squares has no opinion about the size of a weight. Give it two columns that carry almost the same information, and it can set one weight large and positive and the other large and negative, so that on the training rows they cancel. The fit is perfect, the weights are meaningless, and a small change in the data moves them a long way. Regularisation adds a price for large weights, which is how you tell the model that you would rather have small weights that are about right than large ones that are exactly right on the rows you happen to have.

**A real case: the Longley data, and why ridge regression was invented.** The 16 rows of the Longley data (US employment, 1947 to 1962, six predictors that all rise with time) have been used since 1967 to test regression software, and the correct least-squares answer is certified by NIST to 15 digits (Module 00 used them). They are also the standard picture of a fit that is exactly determined and still not believable. Hoerl and Kennard's 1970 paper, "Ridge Regression: Biased Estimation for Nonorthogonal Problems" (*Technometrics* 12(1):55 to 67), proposed the cure: accept a little bias, and in return get a fit that does not swing. Tibshirani's 1996 paper on the lasso (*Journal of the Royal Statistical Society B* 58(1):267 to 288) gave the other penalty, which "tends to produce some coefficients that are exactly 0 and hence gives interpretable models" (its abstract). Zou and Hastie (2005) combined them as the elastic net.

**What the swing looks like (measured for this lesson).** Refit the Longley model 16 times, leaving out one year each time. The least-squares coefficient of GNP ranges from -2.37 to -0.60 standard deviations of employment, and the coefficient of population from -0.38 to +0.33: **the sign depends on which year you drop.** A ridge fit with $\lambda = 0.1$ moves GNP only between 0.29 and 0.31 and population between 0.23 and 0.26. The price is that every ridge coefficient is slightly biased towards zero. Workflow 1 has the code.

**The honest counterpart (measured for this lesson).** On the diabetes table (442 patients, 10 measurements) the regularised fits are no better than least squares: 10-fold cross-validated errors of 54.64 (least squares), 54.63 (ridge) and 54.60 (lasso). With ten well-conditioned columns and 442 rows there is little variance to remove. With 50 columns (the 10 real ones and 40 columns of noise) and 60 patients, least squares is off by 136 on held-out patients where ridge is off by 64 and lasso by 61. Whether to regularise depends on the ratio of columns to rows and on how correlated the columns are, and you can measure it.

What you will be able to do after this module:

- Say what ridge, lasso and elastic net minimise, and what each does to a weight, by hand on one feature.
- Standardise before penalising, leave the intercept out of the penalty, and convert between scikit-learn's `alpha` for `Ridge` and for `Lasso`.
- Choose the strength by cross-validation, with the one-standard-error rule, and report how stable the chosen columns are.
- Read a regularisation path and know why the lasso zeros weights and ridge does not.

---

## 1. Build It Up: From One Feature to a Path

### 1.1 By Hand: One Feature, Three Fits

The five cars of Module 02 again (horsepower rescaled to $x = (\text{hp} - 110)/40$, with $x$ and mpg centred so that the intercept is the mean of mpg and only the slope is left to penalise). After centring, $S_{xx} = 5.8$ and $S_{xy} = -25.5$, and least squares gives the slope $S_{xy}/S_{xx} = -4.397$. Now charge a price $\lambda$ for the slope. Minimise half the squared errors plus $\lambda$ times a penalty:

- **Ridge** (penalty $w^2/2$): setting the derivative to zero gives $-S_{xy} + S_{xx}w + \lambda w = 0$, so $\hat{w} = \dfrac{S_{xy}}{S_{xx} + \lambda}$. The slope is divided by a larger number: it shrinks by the factor $S_{xx}/(S_{xx} + \lambda)$ and is never exactly zero.
- **Lasso** (penalty $|w|$): the derivative of $|w|$ is $\pm 1$ except at zero, where any value in $[-1, 1]$ is allowed. If $|S_{xy}| \le \lambda$ the price of moving off zero is more than the fit gains, and $\hat{w} = 0$. Otherwise $\hat{w} = \dfrac{S_{xy} - \lambda\,\mathrm{sign}(S_{xy})}{S_{xx}}$. This is the **soft-thresholding** rule: subtract $\lambda$ from the size of $S_{xy}$, and stop at zero.

With $S_{xy} = -25.5$ and $\lambda = 5.8$ (equal to $S_{xx}$) ridge gives $-25.5/11.6 = -2.198$, exactly half of the least-squares slope. Lasso gives $(-25.5 + 5.8)/5.8 = -3.397$.

**Pause here.** At what value of $\lambda$ does the lasso slope become exactly zero? Does the ridge slope ever become exactly zero? What does ridge give at $\lambda = 11.6$, and what does the lasso give?

<details><summary>Answer</summary>

The lasso slope is zero for every $\lambda \ge |S_{xy}| = $ **25.5**. The ridge slope $S_{xy}/(S_{xx} + \lambda)$ is zero only in the limit $\lambda \to \infty$: it never reaches zero (at $\lambda = 10^6$ it is $-0.000025$). At $\lambda = 11.6$ ridge gives $-25.5/17.4 = $ **-1.466** and the lasso gives $(-25.5 + 11.6)/5.8 = $ **-2.397**. For a small penalty the lasso shrinks *less* than ridge, and for a large one it removes the weight altogether. The program prints the whole table.

</details>

```python
"""One feature, three penalties: the five cars of the last module, by hand and by program.

Horsepower is rescaled to x = (hp - 110) / 40, and x and the miles per gallon are centred, so the intercept is the mean of y and only the slope is penalised.
After centring, the least-squares slope is Sxy / Sxx. Ridge divides by a bigger number; lasso subtracts from the top. Standard library only, so it runs in the page.
"""
cars = [(70, 30), (90, 24), (110, 18), (150, 18), (190, 15)]
xs = [(hp - 110) / 40 for hp, _ in cars]
ys = [mpg for _, mpg in cars]
n = len(cars)
mx, my = sum(xs) / n, sum(ys) / n
sxx = sum((x - mx) ** 2 for x in xs)
sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
print(f"Sxx = {sxx:.2f}, Sxy = {sxy:.2f}, least-squares slope = {sxy / sxx:.4f} mpg per unit of x")


def ridge(lam):
    """Minimise half the squared errors + lam * slope^2 / 2: the slope is Sxy / (Sxx + lam)."""
    return sxy / (sxx + lam)


def lasso(lam):
    """Minimise half the squared errors + lam * |slope|: soft-threshold Sxy by lam, then divide by Sxx."""
    if sxy > lam:
        return (sxy - lam) / sxx
    if sxy < -lam:
        return (sxy + lam) / sxx
    return 0.0


print("\n  lambda    ridge slope   share kept   lasso slope   share kept")
for lam in (0, 1, 2.9, 5.8, 10, 20, 25.5, 40, 1000):
    r, l = ridge(lam), lasso(lam)
    print(f"{lam:8.1f} {r:13.4f} {r / (sxy / sxx):12.3f} {l:13.4f} {l / (sxy / sxx) + 0.0:12.3f}")

print("\nridge never reaches zero: at lambda = 1,000,000 the slope is", f"{ridge(1e6):.6f}")
print(f"lasso reaches zero exactly once lambda >= |Sxy| = {abs(sxy):.1f}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
Sxx = 5.80, Sxy = -25.50, least-squares slope = -4.3966 mpg per unit of x

  lambda    ridge slope   share kept   lasso slope   share kept
     0.0       -4.3966        1.000       -4.3966        1.000
     1.0       -3.7500        0.853       -4.2241        0.961
     2.9       -2.9310        0.667       -3.8966        0.886
     5.8       -2.1983        0.500       -3.3966        0.773
    10.0       -1.6139        0.367       -2.6724        0.608
    20.0       -0.9884        0.225       -0.9483        0.216
    25.5       -0.8147        0.185        0.0000        0.000
    40.0       -0.5568        0.127        0.0000        0.000
  1000.0       -0.0254        0.006        0.0000        0.000

ridge never reaches zero: at lambda = 1,000,000 the slope is -0.000025
lasso reaches zero exactly once lambda >= |Sxy| = 25.5
```

What to notice: ridge keeps a fixed *share* of the least-squares slope for each $\lambda$ (0.853, 0.667, 0.500, ...), and the lasso subtracts a fixed *amount* (the share kept falls from 0.961 to 0.216 and then drops to zero at $\lambda = 25.5$). The two curves cross near $\lambda = 20$, where the lasso is about to hit zero. This one-feature picture is the whole story; the rest of the module is what happens when there are many features and they are correlated.

### 1.2 The Slow Way: Six Predictors, From Scratch

With several features the ridge solution is a linear solve and the lasso has no formula: it is found by cycling through the weights, one at a time, applying the soft-threshold to each in turn (**coordinate descent**). The program below does both on the Longley data, standardised so that every coefficient is in standard deviations. It uses the objective $\tfrac{1}{2n}\|y - Xw\|^2 + \lambda(\rho\|w\|_1 + \tfrac{1-\rho}{2}\|w\|_2^2)$ with $\rho = 0$ (ridge) or $1$ (lasso). Standard library only, so it runs in the page.

```python
"""Ridge and lasso on the Longley data, from scratch: sixteen years of US employment figures and six predictors that rise together.

NIST's Longley data (Longley 1967). The six predictors and the target are standardised (mean 0, spread 1), so the intercept is zero and every coefficient is in standard
deviations of employment per standard deviation of the predictor. The objective is (1/2n) * squared error + lam * (rho * sum |w| + (1 - rho) / 2 * sum w^2): ridge is
rho = 0, lasso rho = 1. Ridge is solved exactly; lasso by cycling through the coordinates and soft-thresholding. Standard library only, so it runs in the page.
"""
rows = """60323 83.0 234289 2356 1590 107608 1947
61122 88.5 259426 2325 1456 108632 1948
60171 88.2 258054 3682 1616 109773 1949
61187 89.5 284599 3351 1650 110929 1950
63221 96.2 328975 2099 3099 112075 1951
63639 98.1 346999 1932 3594 113270 1952
64989 99.0 365385 1870 3547 115094 1953
63761 100.0 363112 3578 3350 116219 1954
66019 101.2 397469 2904 3048 117388 1955
67857 104.6 419180 2822 2857 118734 1956
68169 108.4 442769 2936 2798 120445 1957
66513 110.8 444546 4681 2637 121950 1958
68655 112.6 482704 3813 2552 123366 1959
69564 114.2 502601 3931 2514 125368 1960
69331 115.7 518173 4806 2572 127852 1961
70551 116.9 554894 4007 2827 130081 1962"""
table = [[float(v) for v in line.split()] for line in rows.splitlines()]
n = len(table)
names = ["defl", "GNP", "unemp", "armed", "pop", "year"]
cols = [[r[j] for r in table] for j in range(7)]  # column 0 is employment, columns 1 to 6 are the predictors


def standardise(c):
    m = sum(c) / len(c)
    s = (sum((v - m) ** 2 for v in c) / len(c)) ** 0.5
    return [(v - m) / s for v in c]


y = standardise(cols[0])
X = [standardise(c) for c in cols[1:]]
p = len(X)
G = [[sum(a * b for a, b in zip(X[i], X[j])) / n for j in range(p)] for i in range(p)]  # X'X / n, with ones on the diagonal
c = [sum(a * b for a, b in zip(X[i], y)) / n for i in range(p)]                          # X'y / n


def solve(a, b):
    m = [row[:] + [b[i]] for i, row in enumerate(a)]
    for k in range(len(b)):
        piv = max(range(k, len(b)), key=lambda r: abs(m[r][k]))
        m[k], m[piv] = m[piv], m[k]
        m[k] = [v / m[k][k] for v in m[k]]
        for r in range(len(b)):
            if r != k:
                m[r] = [v - m[r][k] * u for v, u in zip(m[r], m[k])]
    return [m[i][len(b)] for i in range(len(b))]


def ridge(lam):
    return solve([[G[i][j] + (lam if i == j else 0.0) for j in range(p)] for i in range(p)], c)


def soft(z, t):
    return z - t if z > t else z + t if z < -t else 0.0


def lasso(lam, sweeps=20000):
    w = [0.0] * p
    for _ in range(sweeps):
        change = 0.0
        for j in range(p):
            z = c[j] - sum(G[j][k] * w[k] for k in range(p) if k != j)   # the correlation of column j with the residual that leaves j out
            new = soft(z, lam) / G[j][j]
            change = max(change, abs(new - w[j]))
            w[j] = new
        if change < 1e-12:
            break
    return w


def show(label, w):
    print(f"{label:16s}" + "".join(f"{v:9.3f}" for v in w) + f"   sum|w| = {sum(abs(v) for v in w):.3f}, nonzero {sum(abs(v) > 1e-12 for v in w)}")


print(f"{'lambda':16s}" + "".join(f"{nm[:8]:>9s}" for nm in names))
show("least squares", ridge(0.0))
for lam in (0.001, 0.01, 0.1, 1.0):
    show(f"ridge {lam:g}", ridge(lam))
for lam in (0.001, 0.01, 0.03, 0.1, 0.3, 1.0):
    show(f"lasso {lam:g}", lasso(lam))
```

**Observed output:**

```text
lambda               defl      GNP    unemp    armed      pop     year
least squares       0.046   -1.014   -0.538   -0.205   -0.101    2.480   sum|w| = 4.383, nonzero 6
ridge 0.001         0.013    0.091   -0.376   -0.165   -0.275    1.460   sum|w| = 2.381, nonzero 6
ridge 0.01          0.224    0.338   -0.301   -0.120    0.090    0.568   sum|w| = 1.643, nonzero 6
ridge 0.1           0.257    0.304   -0.181   -0.032    0.237    0.284   sum|w| = 1.295, nonzero 6
ridge 1             0.186    0.197    0.016    0.071    0.181    0.185   sum|w| = 0.837, nonzero 6
lasso 0.001         0.000    0.000   -0.387   -0.162   -0.214    1.509   sum|w| = 2.272, nonzero 4
lasso 0.01          0.000    0.390   -0.253   -0.074    0.000    0.773   sum|w| = 1.491, nonzero 4
lasso 0.03          0.000    0.995   -0.069    0.000    0.000    0.000   sum|w| = 1.064, nonzero 2
lasso 0.1           0.000    0.884    0.000    0.000    0.000    0.000   sum|w| = 0.884, nonzero 1
lasso 0.3           0.000    0.684    0.000    0.000    0.000    0.000   sum|w| = 0.684, nonzero 1
lasso 1             0.000    0.000    0.000    0.000    0.000    0.000   sum|w| = 0.000, nonzero 0
```

What to notice:

- **Least squares** puts 2.48 on the year and -1.01 on GNP. These two columns rise together, so the fit trades one against the other.
- **Ridge** at $\lambda = 0.01$ moves the weights to 0.568 (year) and +0.338 (GNP): the sign of GNP has changed, and the sum of absolute weights fell from 4.383 to 1.643. At $\lambda = 1$ the six weights are nearly equal (0.186, 0.197, 0.016, 0.071, 0.181, 0.185): ridge shares the weight among columns that carry the same information.
- **Lasso** at the same $\lambda = 0.01$ keeps four weights and zeroes the deflator and the population. At $\lambda = 0.1$ one is left, GNP (0.884), and at $\lambda = 1$ none: the predictions are the mean.
- The lasso's weights are not a shrunken copy of ridge's: at $\lambda = 0.1$ the lasso has GNP at 0.884 and every other weight at zero, where ridge has all six between -0.181 and 0.304. When columns are alike, the lasso picks one of them and gives it the weight.

### 1.3 One Change at a Time

Now the same ideas on a table where the answer is not obvious. Each step changes one thing.

**Step 1: least squares, and how steady it is.** The Longley model has a condition number of 110.5 for the standardised columns (12,220 for $Z^TZ$, the figure of Module 01). Leave one year out and refit: the GNP coefficient ranges over [-2.37, -0.60], population over [-0.38, 0.33] and the year over [1.94, 3.50].

**Step 2: add an L2 penalty.** At $\lambda = 0.1$ the ranges shrink to GNP [0.29, 0.31], population [0.23, 0.26], year [0.26, 0.29]. Ridge does it by acting on directions: with the singular values $s$ of the standardised columns (8.58, 4.34, 1.80, 0.49, 0.20, 0.078), each direction is shrunk by $s^2/(s^2 + \alpha)$, which for $\alpha = 1.6$ is 0.979, 0.922, 0.670, 0.130, 0.025 and 0.004. The two directions with the smallest $s$, the ones along which the columns are almost collinear, are removed almost entirely.

**Step 3: switch to an L1 penalty.** On the diabetes table the lasso with the best cross-validated penalty keeps 7 of 10 measurements and sets age, s2 and s4 to exactly zero; with the one-standard-error penalty it keeps 5 (body-mass index, blood pressure, sex, s3, s5). The cost in error is 54.60 against 54.64 for least squares at the best penalty, and 55.575 at the simpler one.

**Step 4: mix them.** Columns s1 and s2 (blood-serum measurements) are correlated at 0.897. The lasso at the best penalty keeps s1 and zeroes s2; the elastic net keeps both and gives them similar signs to ridge, and a copy of a column makes the difference plain: with bmi entered twice the lasso gives all the weight to one copy (28.4 and 0) and the elastic net splits it (13.7 and 13.7).

**Step 5: choose the strength.** Ten-fold cross-validation over a grid of 51 values of $\lambda$ from 0.001 to 100. The error curve is flat over a wide range of small penalties and turns up only when the penalty is strong, so many penalties are equally good; the one-standard-error rule takes the strongest of them.

**Step 6: scale first.** The penalty is applied to the size of the weights, and the size of a weight depends on the unit of its column. With the body-mass index column multiplied by 100, a ridge fit with the same $\alpha$ puts an effect of 6.47 on one original unit where the unscaled data gave 5.54, a difference of 17% for the same column: the penalty has been spent differently. With `StandardScaler` in front, the two fits are the same (training RMSE 60.77 for both).

![Coefficient paths for the six Longley predictors under ridge and lasso. The least-squares values (dots) include 2.48 for year and -1.01 for GNP. Under ridge all weights shrink together and GNP turns positive; under lasso the deflator and population leave first and GNP is the last to reach zero.](images/reg-longley-paths.svg)

*The Longley coefficients as the penalty grows. Ridge shrinks them together; the lasso drops them one at a time.*

![Top: coefficient paths for the ten diabetes measurements under ridge and lasso, with the best and one-standard-error penalties marked. Bottom: the ten-fold cross-validated RMSE of lasso and ridge against the penalty, flat for small penalties and rising for large.](images/reg-diabetes-paths.svg)

*The diabetes data. The error is flat across a wide range of penalties: many settings are equally good, and the one-standard-error rule picks the strongest.*

### 1.4 Try It: Turn Up the Penalty on 442 Patients

The lab shows the weight of each of the ten diabetes measurements at one penalty strength, the least-squares weight as a tick on each bar, and the cross-validated error along the whole path. Pick ridge, lasso or the half-and-half elastic net, move the penalty, and use the buttons to jump to the best penalty by cross-validation or the simplest one within a standard error. Things to try:

- **Lasso, "Best by cross-validation".** $\lambda = 1$: 7 of 10 weights kept (age, s2 and s4 are exactly zero), the error on held-out folds 54.60 against 54.64 for almost no penalty.
- **Then "Simplest within one standard error".** $\lambda = 5.01$: 5 weights kept (sex -2.1, bmi 24.2, bp 10.3, s3 -7.0, s5 21.2), the error 55.57 (55.575 in Workflow 2), a cost of about one progression point for dropping five of ten columns.
- **Slide $\lambda$ up to 10 and then 45.** At 10 the lasso keeps 4 weights (bmi, bp, s3, s5); the penalty at which every weight is zero is the largest correlation of a column with the target, $\max_j |X_j^T y|/n$, which is 45.16 (body-mass index goes last).
- **Switch to ridge and press "Simplest within one standard error".** $\lambda = 0.50$: all ten weights are non-zero, the degrees-of-freedom readout is 5.25 (of 10), the error 55.80. Ridge has shrunk s1 from -37.7 under least squares to -0.7; the lasso set it to zero. Ridge never reports a zero.
- **The elastic net** at $\lambda = 1$ has all ten weights and degrees of freedom 5.25: it behaves like ridge on the correlated pair.
- **At $\lambda = 100$** the elastic net and the lasso predict the mean for everyone (error 77.1, the spread of the target); ridge still has ten non-zero weights, tiny ones, and an error of 76.0.

<!-- play: reg-path-lab -->

---

## 2. The Mathematics: Penalties, Shrinkage and Selection

### The Objective and the Two Conventions

For standardised columns and a centred target (the intercept is not penalised, so it is just the mean of $y$ after centring), the penalised fit minimises

$$J(w) = \frac{1}{2n}\|y - Xw\|_2^2 + \lambda\Big(\rho\,\|w\|_1 + \frac{1 - \rho}{2}\,\|w\|_2^2\Big).$$

$\rho = 0$ is ridge, $\rho = 1$ the lasso, anything between the elastic net. This is scikit-learn's `ElasticNet(alpha=lam, l1_ratio=rho)`, and `Lasso(alpha=lam)` for $\rho = 1$. **`Ridge` is written differently:** it minimises $\|y - Xw\|^2 + \alpha\|w\|^2$, so its `alpha` is $n\lambda$ (with $n$ the number of rows being fitted). The same `alpha=1.0` is a hundred times stronger for `Lasso` than for `Ridge` on a table of 100 rows. Workflow 2 puts the conversion in code.

### Ridge: A Closed Form, and What It Does to Each Direction

Setting the gradient of $\|y - Xw\|^2 + \alpha\|w\|^2$ to zero gives

$$\hat{w}_{\text{ridge}} = (X^TX + \alpha I)^{-1}X^Ty.$$

The matrix $X^TX + \alpha I$ is invertible for every $\alpha > 0$, even when $X$ has fewer rows than columns. With the SVD $X = U\Sigma V^T$ and singular values $s_j$:

$$\hat{w}_{\text{ridge}} = \sum_j \frac{s_j}{s_j^2 + \alpha}\,(u_j^Ty)\,v_j \qquad \text{against} \qquad \hat{w}_{\text{OLS}} = \sum_j \frac{1}{s_j}\,(u_j^Ty)\,v_j.$$

Each direction is multiplied by $s_j^2/(s_j^2 + \alpha)$: nearly 1 when $s_j^2 \gg \alpha$, nearly 0 when $s_j^2 \ll \alpha$. The directions that least squares trusts most, those with a tiny $s_j$ (columns that nearly cancel), are the ones it shrinks most. The condition number of the system falls from $s_1^2/s_p^2$ to $(s_1^2 + \alpha)/(s_p^2 + \alpha)$: for Longley, from 12,220 to **46.9 at $\alpha = 1.6$** and **5.6 at $\alpha = 16$**. The variance of the estimate along the weakest direction, $\sigma^2/s_p^2$ for least squares, becomes $\sigma^2 s_p^2/(s_p^2 + \alpha)^2$: for the smallest singular value (0.0776) that is a factor of 71,000 smaller at $\alpha = 1.6$. That is the bargain: the estimate is biased towards zero, by an amount that grows with $\alpha$, and its variance falls much faster than the bias grows.

The **effective degrees of freedom** is $\mathrm{df}(\alpha) = \operatorname{tr}\big(X(X^TX + \alpha I)^{-1}X^T\big) = \sum_j s_j^2/(s_j^2 + \alpha)$ (the proof is Senior Drill 2). It runs from $p$ at $\alpha = 0$ to 0, and in Longley it is 6, 3.78, 2.73, 1.55 and 0.44 for $\alpha = 0, 0.16, 1.6, 16, 160$.

### Lasso: Subgradients, Soft-Thresholding and Where the Zeros Come From

The $\ell_1$ norm has a corner at zero, so the lasso objective is not differentiable there, and there is no formula for $\hat{w}$. The optimality conditions use the **subgradient** of $|w_j|$, which is $\operatorname{sign}(w_j)$ away from zero and the interval $[-1, 1]$ at zero. With $c = X^Ty/n$ and $C = X^TX/n$ (columns centred and standardised, so $C_{jj} = 1$), the optimality conditions of $J$ with $\rho = 1$ are

$$c_j - (Cw)_j = \lambda\,\operatorname{sign}(w_j) \ \text{ if } w_j \ne 0, \qquad |c_j - (Cw)_j| \le \lambda \ \text{ if } w_j = 0.$$

Coordinate descent updates one weight with the others fixed. Let $z_j = c_j - \sum_{k \ne j} C_{jk}w_k$, the correlation of column $j$ with what the other columns leave unexplained; then

$$w_j \leftarrow S(z_j, \lambda), \qquad S(z, \lambda) = \operatorname{sign}(z)\,\max(|z| - \lambda,\, 0).$$

This is the soft-thresholding of section 1.1. A weight is exactly zero when its correlation with the residual is no larger than $\lambda$: **the zeros come from the corner of the $\ell_1$ ball**, not from a numerical accident. All weights are zero when $\lambda \ge \lambda_{\max} = \max_j |X_j^Ty|/n$; for the diabetes data that is 45.16, and the lab shows the last weight (body-mass index) leaving there.

![Two panels in the plane of two weights, with contours of squared error around the least-squares point. In the ridge panel the allowed region is a disc and the solution touches it where both weights are non-zero. In the lasso panel the region is a diamond and the contour first touches it at a corner on the axis, where the age weight is exactly zero.](images/reg-geometry.svg)

*Body-mass index and age, diabetes data. The ellipses are equal squared error around the least-squares point (cross). The disc of ridge is smooth, so the first contact is at a generic point; the diamond of the lasso has corners on the axes, and a corner is where one weight is zero.*

### Elastic Net, Grouping and Correlated Columns

With $\rho \in (0, 1)$ the update becomes $w_j \leftarrow S(z_j, \lambda\rho)/(1 + \lambda(1 - \rho))$: soft-threshold, then shrink. The $\ell_2$ term makes the objective strictly convex, so the minimiser is unique, and the lasso's habit of picking one of two identical columns disappears: if $x_i = x_j$ the elastic-net weights are equal (Senior Drill 3). Workflow 3 shows it on a duplicated column. With the lasso alone, the answer with two nearly equal columns is unstable: in 200 bootstrap samples of the diabetes patients, s1 is kept 89% of the time, s2 17% of the time, age 61% and s4 48%.

### The Bayesian Reading

Ridge is the maximum a posteriori estimate under a Gaussian prior $w_j \sim \mathcal{N}(0, \tau^2)$ with $\alpha = \sigma^2/\tau^2$; the lasso is the same with a Laplace prior (Module 02.07). The Laplace prior is peaked at zero, and the peak is the zeros. The prior is an assumption (that the weights are small, or that most are zero) and it is only as good as that assumption.

---

## 3. Real Case Study: Collinear Years, and Columns That Are Only Noise

### 3.1 Longley, Refit Sixteen Times

Leave out each of the 16 years in turn. The table is Workflow 1's output: for each coefficient, the smallest and largest value over the 16 refits, for least squares and for ridge with $\alpha = 1.6$ ($\lambda = 0.1$).

```text
leave one year out: smallest and largest coefficient over the 16 refits
alpha    0  GNPDEFL: [ -0.16,  0.13]  GNP: [ -2.37, -0.60]  UNEMP: [ -0.72, -0.46]  ARMED: [ -0.25, -0.18]  POP: [ -0.38,  0.33]  YEAR: [  1.94,  3.50]
alpha  1.6  GNPDEFL: [  0.24,  0.27]  GNP: [  0.29,  0.31]  UNEMP: [ -0.19, -0.15]  ARMED: [ -0.04,  0.00]  POP: [  0.23,  0.26]  YEAR: [  0.26,  0.29]
```

Least squares moves the coefficient of GNP by 1.8 standard deviations and flips the sign of population and of the deflator. Ridge moves every coefficient by 0.05 or less. The ridge fit is biased (its GNP coefficient is +0.30, where least squares says -1.01), so what the lesson claims is stability, not truth: with 16 rows and columns that all grow with time, no method can say which of GNP, population or year is the cause. It can only refuse to pretend.

### 3.2 Forty Noise Columns

To see what a penalty does when many columns carry nothing, take the 10 real diabetes columns, add 40 columns of standard normal noise (added on purpose, with a fixed seed), and fit on $n$ patients:

```text
diabetes (10 real columns) plus 40 columns of noise: fit on n patients, score on the other patients; mean of 30 random splits
 n train  columns   least squares    ridge    lasso  elastic net   lasso keeps (real / noise)
      60       50          136.09    64.13    61.15        63.44   4.0 / 5.7
     100       50           77.56    61.03    58.90        60.54   4.6 / 6.8
     200       50           62.63    58.86    57.08        58.57   5.3 / 7.4
     350       50           58.79    57.58    56.21        57.35   6.0 / 8.4
```

![Held-out error of least squares, ridge and lasso as the number of fitting patients grows from 60 to 350, on the diabetes data with 40 noise columns. Least squares starts above 130 and approaches the others slowly; ridge and lasso start near 60.](images/reg-noise-columns.svg)

*With few rows, least squares fits the noise columns and pays for it. The gap closes as rows are added.*

What the numbers say:

- **The penalty matters most when the columns outnumber the rows' information.** At $n = 60$ least squares is off by 136, ridge by 64 and the lasso by 61. At $n = 350$ the three are within 3 (58.8, 57.6, 56.2).
- **The lasso does not find the true set.** At $n = 100$ it keeps 4.6 of the 10 real columns and 6.8 of the 40 noise columns on average. At $n = 350$ it keeps 6.0 real and 8.4 noise. Cross-validation chooses a penalty for *prediction*, and prediction is happy to include a few noise columns whose weights are tiny.
- **With only the 10 real columns and 60 patients** least squares is off by 60.27 and the lasso by 58.56: the gain is much smaller without the noise columns.

What to do about it:

1. **Standardise inside a pipeline**, fitted on the training rows only; leave the intercept unpenalised (scikit-learn does).
2. **Choose the strength with cross-validation** and report the spread, and apply the one-standard-error rule when you want a smaller model.
3. **Check the stability of the selected columns** (bootstrap, or a different seed) before you read anything into them: a lasso's selection is a prediction device, not a finding.
4. **Use the elastic net when columns come in correlated groups**, and ridge when you want no zeros at all.
5. **Check the baseline**: with plenty of rows and few columns, as on the diabetes table, least squares is as good (54.64 against 54.60).

---

## 4. Practical Hands-On Workflows (Python 3.13, NumPy 2.5, scikit-learn 1.10, statsmodels 0.15)

### Workflow 1: Longley, Ridge and the Stability of the Fit

```python
import numpy as np
import statsmodels.api as sm
from sklearn.linear_model import LinearRegression, Ridge, RidgeCV
from sklearn.preprocessing import StandardScaler

longley = sm.datasets.longley.load_pandas()          # statsmodels copy of the NIST data: 16 years, 6 predictors
X, y = longley.exog.to_numpy(float), longley.endog.to_numpy(float)
names = list(longley.exog.columns)
n = len(y)
Z = StandardScaler().fit_transform(X)
yc = (y - y.mean()) / y.std()
print(f"{n} years; condition number of the standardised columns {np.linalg.cond(Z):.1f}; of Z'Z {np.linalg.cond(Z.T @ Z):,.0f}")

def fit(Z, yc, alpha):
    return (LinearRegression() if alpha == 0 else Ridge(alpha=alpha)).fit(Z, yc).coef_

print("\ncoefficients (standard deviations of employment per standard deviation of the predictor); alpha = n * lambda")
print(f"{'alpha':>8s} " + " ".join(f"{k:>9s}" for k in names))
for alpha in (0, 0.016, 0.16, 1.6, 16):
    print(f"{alpha:8g} " + " ".join(f"{v:9.3f}" for v in fit(Z, yc, alpha)))

print("\nleave one year out: smallest and largest coefficient over the 16 refits")
for alpha in (0, 1.6):
    cs = np.array([fit(np.delete(Z, i, 0), np.delete(yc, i), alpha) for i in range(n)])
    print(f"alpha {alpha:4g}  " + "  ".join(f"{nm}: [{lo:6.2f}, {hi:5.2f}]" for nm, lo, hi in zip(names, cs.min(0), cs.max(0))))

print("\neffective degrees of freedom of ridge, sum of s^2 / (s^2 + alpha), s = singular values of Z:")
s = np.linalg.svd(Z, compute_uv=False)
print("singular values of the standardised columns:", np.round(s, 3))
for alpha in (0, 0.16, 1.6, 16, 160):
    print(f"  alpha {alpha:6g}: df = {np.sum(s**2 / (s**2 + alpha)):.3f}")

cv = RidgeCV(alphas=np.logspace(-4, 2, 61), cv=None, store_cv_results=True).fit(Z, yc)      # leave-one-out
print(f"\nRidgeCV (leave one out) picks alpha = {cv.alpha_:.4f}")
print("coefficients there:", np.round(cv.coef_, 3))
```

**Observed output:**

```text
16 years; condition number of the standardised columns 110.5; of Z'Z 12,220

coefficients (standard deviations of employment per standard deviation of the predictor); alpha = n * lambda
   alpha   GNPDEFL       GNP     UNEMP     ARMED       POP      YEAR
       0     0.046    -1.014    -0.538    -0.205    -0.101     2.480
   0.016     0.013     0.091    -0.376    -0.165    -0.275     1.460
    0.16     0.224     0.338    -0.301    -0.120     0.090     0.568
     1.6     0.257     0.304    -0.181    -0.032     0.237     0.284
      16     0.186     0.197     0.016     0.071     0.181     0.185

leave one year out: smallest and largest coefficient over the 16 refits
alpha    0  GNPDEFL: [ -0.16,  0.13]  GNP: [ -2.37, -0.60]  UNEMP: [ -0.72, -0.46]  ARMED: [ -0.25, -0.18]  POP: [ -0.38,  0.33]  YEAR: [  1.94,  3.50]
alpha  1.6  GNPDEFL: [  0.24,  0.27]  GNP: [  0.29,  0.31]  UNEMP: [ -0.19, -0.15]  ARMED: [ -0.04,  0.00]  POP: [  0.23,  0.26]  YEAR: [  0.26,  0.29]

effective degrees of freedom of ridge, sum of s^2 / (s^2 + alpha), s = singular values of Z:
singular values of the standardised columns: [8.582 4.337 1.804 0.489 0.202 0.078]
  alpha      0: df = 6.000
  alpha   0.16: df = 3.781
  alpha    1.6: df = 2.729
  alpha     16: df = 1.549
  alpha    160: df = 0.442

RidgeCV (leave one out) picks alpha = 0.0025
coefficients there: [ 1.000e-03 -5.520e-01 -4.740e-01 -1.910e-01 -2.270e-01  2.141e+00]
```

What to notice: the condition number of $Z^TZ$ is 12,220, as in Module 01; least squares and ridge disagree about the *sign* of GNP (-1.014 against +0.338 at $\alpha = 0.16$); and ridge with leave-one-out cross-validation (`RidgeCV`) picks $\alpha = 0.0025$, a penalty so small that the fit is almost least squares. Cross-validation on 16 rows judges only how well each year is predicted, and is not a judge of how stable the coefficients are: choosing $\alpha$ for stability (as the leave-one-year-out table does) is a different decision from choosing it for prediction.

### Workflow 2: Diabetes, Choosing the Penalty

```python
import warnings
import numpy as np
from sklearn.datasets import load_diabetes
from sklearn.linear_model import ElasticNet, ElasticNetCV, Lasso, LassoCV, LinearRegression, Ridge, RidgeCV
from sklearn.model_selection import KFold, cross_val_score, train_test_split

warnings.filterwarnings("ignore")
data = load_diabetes()                                   # 442 patients, ten baseline measurements, progression of the disease a year later
n = len(data.target)
X, y = data.data * np.sqrt(n), data.target               # scikit-learn centres each column and scales its norm to 1; times sqrt(n) gives unit variance
names = data.feature_names
cv = KFold(10, shuffle=True, random_state=0)
print(f"{n} patients, {X.shape[1]} columns {names}; correlation of s1 and s2: {np.corrcoef(X[:, 4], X[:, 5])[0, 1]:.3f}")

def cv_rmse(model):
    return np.sqrt(-cross_val_score(model, X, y, cv=cv, scoring="neg_mean_squared_error").mean())    # the square root of the mean squared error over the ten folds

alphas = np.logspace(-3, 2, 51)
ridge_alphas = alphas * n                                 # Ridge minimises |y - Xw|^2 + alpha |w|^2, so its alpha is n times the lambda of Lasso and ElasticNet
ols = cv_rmse(LinearRegression())
ridge = RidgeCV(alphas=ridge_alphas, cv=cv).fit(X, y)
lasso = LassoCV(alphas=alphas, cv=cv, max_iter=100000).fit(X, y)
enet = ElasticNetCV(l1_ratio=0.5, alphas=alphas, cv=cv, max_iter=100000).fit(X, y)
print("\n10-fold cross-validated RMSE (progression units) and the setting each picks")
print(f"  least squares      {ols:7.3f}")
print(f"  ridge              {cv_rmse(Ridge(alpha=ridge.alpha_)):7.3f}   alpha {ridge.alpha_:8.2f}  (lambda {ridge.alpha_ / n:.3f})")
print(f"  lasso              {cv_rmse(Lasso(alpha=lasso.alpha_, max_iter=100000)):7.3f}   alpha {lasso.alpha_:8.3f}  nonzero {np.sum(lasso.coef_ != 0)}")
print(f"  elastic net (0.5)  {cv_rmse(ElasticNet(alpha=enet.alpha_, l1_ratio=0.5, max_iter=100000)):7.3f}   alpha {enet.alpha_:8.3f}  nonzero {np.sum(enet.coef_ != 0)}")

mean = lasso.mse_path_.mean(axis=1)                       # one-standard-error rule: the largest alpha within one standard error of the best
se = lasso.mse_path_.std(axis=1) / np.sqrt(10)
a_sorted = lasso.alphas_                                  # LassoCV stores its alphas from large to small, and mse_path_ follows that order
i_best = int(np.argmin(mean))
i_se = int(min(i for i in range(len(a_sorted)) if mean[i] <= mean[i_best] + se[i_best]))
lasso_se = Lasso(alpha=a_sorted[i_se], max_iter=100000).fit(X, y)
print(f"  lasso, one-SE rule {cv_rmse(Lasso(alpha=a_sorted[i_se], max_iter=100000)):7.3f}   alpha {a_sorted[i_se]:8.3f}  nonzero {np.sum(lasso_se.coef_ != 0)}")

print("\ncoefficients on all 442 patients (progression points per standard deviation of the measurement)")
print(f"{'':20s}" + "".join(f"{nm:>8s}" for nm in names))
rows = [("least squares", LinearRegression().fit(X, y).coef_), ("ridge, CV", Ridge(alpha=ridge.alpha_).fit(X, y).coef_), ("lasso, CV", lasso.coef_), ("lasso, one-SE", lasso_se.coef_), ("elastic net, CV", enet.coef_)]
for label, coef in rows:
    print(f"{label:20s}" + "".join(f"{v:8.1f}" for v in coef))

rng = np.random.default_rng(0)
print("\nhow often does the lasso keep each column? 200 bootstrap samples of the patients, alpha fixed at the CV choice")
kept = np.zeros(X.shape[1])
for _ in range(200):
    idx = rng.integers(0, n, n)
    kept += Lasso(alpha=lasso.alpha_, max_iter=100000).fit(X[idx], y[idx]).coef_ != 0
print("  " + "  ".join(f"{nm} {k / 200:.2f}" for nm, k in zip(names, kept)))

print("\nthe same comparison on a held-out fifth of the patients (settings chosen by CV inside the training four fifths), mean of 20 splits")
errs = {k: [] for k in ("least squares", "ridge", "lasso", "elastic net")}
for seed in range(20):
    Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.2, random_state=seed)
    models = {
        "least squares": LinearRegression(),
        "ridge": RidgeCV(alphas=ridge_alphas, cv=10),
        "lasso": LassoCV(alphas=alphas, cv=10, max_iter=100000),
        "elastic net": ElasticNetCV(l1_ratio=0.5, alphas=alphas, cv=10, max_iter=100000),
    }
    for k, m in models.items():
        errs[k].append(np.sqrt(np.mean((m.fit(Xa, ya).predict(Xb) - yb) ** 2)))
for k, v in errs.items():
    print(f"  {k:14s} {np.mean(v):7.3f}  (spread over splits {np.std(v):.3f})")
```

**Observed output:**

```text
442 patients, 10 columns ['age', 'sex', 'bmi', 'bp', 's1', 's2', 's3', 's4', 's5', 's6']; correlation of s1 and s2: 0.897

10-fold cross-validated RMSE (progression units) and the setting each picks
  least squares       54.637
  ridge               54.626   alpha     0.88  (lambda 0.002)
  lasso               54.603   alpha    1.000  nonzero 7
  elastic net (0.5)   54.626   alpha    0.005  nonzero 10
  lasso, one-SE rule  55.575   alpha    5.012  nonzero 5

coefficients on all 442 patients (progression points per standard deviation of the measurement)
                         age     sex     bmi      bp      s1      s2      s3      s4      s5      s6
least squares           -0.5   -11.4    24.7    15.4   -37.7    22.7     4.8     8.4    35.7     3.2
ridge, CV               -0.4   -11.3    24.8    15.4   -30.8    17.2     1.8     7.6    33.1     3.3
lasso, CV               -0.0    -9.3    24.8    14.1    -4.8    -0.0   -10.6     0.0    24.4     2.6
lasso, one-SE            0.0    -2.1    24.2    10.3    -0.0    -0.0    -7.0     0.0    21.2     0.0
elastic net, CV         -0.4   -11.3    24.8    15.4   -29.1    15.9     1.0     7.4    32.5     3.3

how often does the lasso keep each column? 200 bootstrap samples of the patients, alpha fixed at the CV choice
  age 0.61  sex 1.00  bmi 1.00  bp 1.00  s1 0.89  s2 0.17  s3 0.98  s4 0.48  s5 1.00  s6 0.78

the same comparison on a held-out fifth of the patients (settings chosen by CV inside the training four fifths), mean of 20 splits
  least squares   54.832  (spread over splits 2.051)
  ridge           54.745  (spread over splits 2.219)
  lasso           54.766  (spread over splits 2.198)
  elastic net     54.835  (spread over splits 2.140)
```

What to notice: the cross-validated errors of all four methods are within 0.04 of each other; the lasso keeps 7 columns at the best penalty and 5 at the one-standard-error penalty; ridge at `alpha` 0.88 is the same as $\lambda = 0.002$ in the lasso convention (`alpha / n`); the bootstrap says s2 is kept 17% of the time and s1 89%; and on held-out fifths the four methods differ by 0.2 against a spread of 2.2 between splits.

### Workflow 3: Noise Columns, Units, and a Duplicated Column

```python
import warnings
import numpy as np
from sklearn.datasets import load_diabetes
from sklearn.linear_model import ElasticNetCV, LassoCV, LinearRegression, Ridge, RidgeCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings("ignore")
data = load_diabetes()
N = len(data.target)
X, y = data.data * np.sqrt(N), data.target               # the ten diabetes measurements, unit variance
rng = np.random.default_rng(0)
noise = rng.standard_normal((N, 40))                     # 40 columns of pure noise, added on purpose (they carry no information about y)
X50 = np.hstack([X, noise])
alphas = np.logspace(-3, 2, 51)

print("diabetes (10 real columns) plus 40 columns of noise: fit on n patients, score on the other patients; mean of 30 random splits")
print(f"{'n train':>8s} {'columns':>8s}  {'least squares':>14s} {'ridge':>8s} {'lasso':>8s} {'elastic net':>12s}   lasso keeps (real / noise)")
for n_train in (60, 100, 200, 350):
    out = {k: [] for k in ("ols", "ridge", "lasso", "enet")}
    kept_real, kept_noise = [], []
    for seed in range(30):
        idx = np.random.default_rng(seed).permutation(N)
        a, b = idx[:n_train], idx[n_train:]
        models = {"ols": LinearRegression(), "ridge": RidgeCV(alphas=alphas * n_train, cv=5), "lasso": LassoCV(alphas=alphas, cv=5, max_iter=50000), "enet": ElasticNetCV(l1_ratio=0.5, alphas=alphas, cv=5, max_iter=50000)}
        for k, m in models.items():
            m.fit(X50[a], y[a])
            out[k].append(np.sqrt(np.mean((m.predict(X50[b]) - y[b]) ** 2)))
        nz = models["lasso"].coef_ != 0
        kept_real.append(nz[:10].sum())
        kept_noise.append(nz[10:].sum())
    print(f"{n_train:8d} {50:8d}  {np.mean(out['ols']):14.2f} {np.mean(out['ridge']):8.2f} {np.mean(out['lasso']):8.2f} {np.mean(out['enet']):12.2f}   {np.mean(kept_real):.1f} / {np.mean(kept_noise):.1f}")
print("(with only the 10 real columns, n = 60: least squares and the CV-tuned lasso on the same splits)")
o, l = [], []
for seed in range(30):
    idx = np.random.default_rng(seed).permutation(N)
    a, b = idx[:60], idx[60:]
    o.append(np.sqrt(np.mean((LinearRegression().fit(X[a], y[a]).predict(X[b]) - y[b]) ** 2)))
    l.append(np.sqrt(np.mean((LassoCV(alphas=alphas, cv=5, max_iter=50000).fit(X[a], y[a]).predict(X[b]) - y[b]) ** 2)))
print(f"  least squares {np.mean(o):.2f}, lasso {np.mean(l):.2f}")

# ---- the units trap: the same data, with body-mass index recorded as a different unit
print("\nunits: the same ridge penalty, with the bmi column multiplied by 100 (say, recorded in a unit one hundredth the size)")
raw = load_diabetes(scaled=False)
Xr, yr = raw.data, raw.target
bmi_col = 2
Xu = Xr.copy()
Xu[:, bmi_col] = Xr[:, bmi_col] * 100
for label, A in (("as recorded", Xr), ("bmi x 100", Xu)):
    m = Ridge(alpha=1000.0).fit(A, yr)
    s = make_pipeline(StandardScaler(), Ridge(alpha=1000.0)).fit(A, yr)
    per_unit = m.coef_[bmi_col] * (100 if label == "bmi x 100" else 1)      # the effect of one original unit of bmi, so the two rows can be compared
    print(f"  {label:12s} no scaling: effect of one original bmi unit {per_unit:7.4f}, training RMSE {np.sqrt(np.mean((m.predict(A) - yr) ** 2)):.2f}   "
          f"with StandardScaler: RMSE {np.sqrt(np.mean((s.predict(A) - yr) ** 2)):.2f}")

# ---- a duplicated column: lasso against elastic net
print("\na duplicated column: bmi appears twice (the same numbers)")
from sklearn.linear_model import ElasticNet, Lasso
D = np.hstack([X[:, [2, 3, 8]], X[:, [2]]])              # bmi, bp, s5, and bmi again
print(f"{'':14s} {'bmi':>9s} {'bp':>9s} {'s5':>9s} {'bmi copy':>9s}")
for label, m in (("lasso", Lasso(alpha=0.5)), ("elastic net", ElasticNet(alpha=0.5, l1_ratio=0.5)), ("ridge", Ridge(alpha=0.5 * N))):
    c = m.fit(D, y).coef_
    print(f"{label:14s} " + " ".join(f"{v:9.3f}" for v in c))
```

**Observed output:**

```text
diabetes (10 real columns) plus 40 columns of noise: fit on n patients, score on the other patients; mean of 30 random splits
 n train  columns   least squares    ridge    lasso  elastic net   lasso keeps (real / noise)
      60       50          136.09    64.13    61.15        63.44   4.0 / 5.7
     100       50           77.56    61.03    58.90        60.54   4.6 / 6.8
     200       50           62.63    58.86    57.08        58.57   5.3 / 7.4
     350       50           58.79    57.58    56.21        57.35   6.0 / 8.4
(with only the 10 real columns, n = 60: least squares and the CV-tuned lasso on the same splits)
  least squares 60.27, lasso 58.56

units: the same ridge penalty, with the bmi column multiplied by 100 (say, recorded in a unit one hundredth the size)
  as recorded  no scaling: effect of one original bmi unit  5.5421, training RMSE 55.51   with StandardScaler: RMSE 60.77
  bmi x 100    no scaling: effect of one original bmi unit  6.4705, training RMSE 55.43   with StandardScaler: RMSE 60.77

a duplicated column: bmi appears twice (the same numbers)
                     bmi        bp        s5  bmi copy
lasso             28.419    12.185    25.602     0.000
elastic net       13.710    11.649    21.209    13.704
ridge             13.044    10.956    18.417    13.044
```

---

## 5. Hands-On Exercises

1. **By hand.** With the five cars of section 1.1 ($S_{xx} = 5.8$, $S_{xy} = -25.5$), give the ridge and lasso slopes at $\lambda = 11.6$ and the share of the least-squares slope each keeps. At what $\lambda$ does ridge keep exactly 25%?
2. **The largest useful penalty.** On a table of standardised columns with centred target, the column most correlated with the target has $X_j^Ty/n = 45.16$. What happens to a lasso at $\lambda = 40$ and at $\lambda = 50$, and what does the model predict at 50?
3. **Soft-thresholding.** In a coordinate-descent sweep, column $j$ has $C_{jj} = 1$ and correlation with the other columns' residual $z_j = 0.45$. Update $w_j$ at $\lambda = 0.25$. What if $z_j = -0.18$?
4. **Convert the strength.** You fitted `Lasso(alpha=1.0)` on $n = 442$ rows and want the `Ridge` that has the same $\lambda$. What `alpha` does it take?
5. **Read the paths.** In Workflow 2 the lasso at the best penalty keeps `bmi, bp, s5, sex, s1, s3, s6`; at the one-standard-error penalty `bmi, bp, s5, sex, s3`. Which columns does the second drop, and why is "s2 is unimportant" the wrong reading of s2's zero?
6. **Degrees of freedom.** For the Longley singular values 8.582, 4.337, 1.804, 0.489, 0.202, 0.078 compute $\mathrm{df}(\alpha)$ at $\alpha = 1.6$, and the condition number of $Z^TZ + \alpha I$.

<details><summary>Answers</summary>

1. Ridge: $-25.5/(5.8 + 11.6) = $ **-1.466**, which is 1/3 of the least-squares slope ($5.8/17.4$). Lasso: $(-25.5 + 11.6)/5.8 = $ **-2.397**, which is 0.545 of it. Ridge keeps 25% when $5.8/(5.8 + \lambda) = 0.25$, so $\lambda = $ **17.4**.
2. At $\lambda = 40$ the weight of that column is $S(45.16, 40)/C_{jj}$ if it were alone, so it is non-zero (the others may be zero or not, depending on their own correlations); at $\lambda = 50 > \lambda_{\max} = 45.16$ **every weight is exactly zero** and the model predicts the mean of $y$ for everyone.
3. $S(0.45, 0.25) = 0.45 - 0.25 = $ **0.20**, divided by $C_{jj} = 1$: $w_j = 0.20$. For $z_j = -0.18$: $|z_j| = 0.18 \le 0.25$, so $w_j = $ **0** exactly.
4. $\alpha_{\text{Ridge}} = n\lambda = 442 \times 1.0 = $ **442**. (Workflow 2 uses `alphas * n` for the ridge grid for this reason.)
5. The second set drops **s1 and s6**. A zero for s2 says that, *given s1 is in the model*, s2 added nothing: s1 and s2 are correlated at 0.897. In 200 bootstrap samples the lasso keeps s2 17% of the time and s1 89%; had the sample been different, s2 could have taken the place of s1. Neither zero is a statement about the measurement alone.
6. $\mathrm{df}(1.6) = \sum s_j^2/(s_j^2 + 1.6) = 0.979 + 0.922 + 0.670 + 0.130 + 0.025 + 0.004 = $ **2.729**. The condition number of $Z^TZ + 1.6I$ is $(8.582^2 + 1.6)/(0.0776^2 + 1.6) = 75.25/1.606 = $ **46.9**, against 12,220 for $\alpha = 0$.

</details>

### Independent Challenge

Take the diabetes table and sample 80 patients. (a) Fit least squares, `RidgeCV`, `LassoCV` and `ElasticNetCV(l1_ratio=0.5)`, each with a `StandardScaler` inside a `Pipeline`, and score them on the other patients, for 20 different samples of 80. (b) Count how many different sets of columns the lasso selects across the 20 samples. (c) Write two sentences on what this means for telling a stakeholder "the model uses these columns".

---

## 6. Common Mistakes and Troubleshooting

### Anti-Pattern 1: Penalising Columns in Different Units

```python
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

# WRONG: the penalty is applied to the size of each weight, and the size depends on the unit of the column
model = Ridge(alpha=1000.0)

# RIGHT: scale inside the pipeline, fitted on the training rows only
model = make_pipeline(StandardScaler(), Ridge(alpha=1000.0))
```

*Symptom:* the same data in different units give different fits (Workflow 3: 5.54 against 6.47 for the same column).

### Anti-Pattern 2: Penalising the Intercept

The intercept says where the average prediction sits; shrinking it towards zero shifts every prediction by the same amount and helps nothing. scikit-learn leaves it out of the penalty (`fit_intercept=True`); code written from scratch should centre $y$ and the columns first, as the programs above do.

### Anti-Pattern 3: Choosing the Strength on the Test Set

The test set is for one final score. Choose $\lambda$ with cross-validation on the training rows (`RidgeCV`, `LassoCV`, `ElasticNetCV`), or hold out a separate validation set; Workflow 2 does the choice inside each training split.

### Anti-Pattern 4: Reading the Lasso's Zeros as Findings

A zero means "not needed *given the other columns that were kept*, at this penalty, in this sample". Correlated columns trade places across samples (s1 89%, s2 17% in the bootstrap). Report the stability of the selection or use the elastic net.

### Anti-Pattern 5: Mixing Up `alpha` Between `Ridge` and `Lasso`

`Ridge(alpha=a)` and `Lasso(alpha=a)` are not the same strength: `Ridge`'s is $n$ times larger for the same effect. When you compare them on one grid, divide the ridge grid by $n$ (or multiply the lasso grid by it), as Workflow 2 does.

---

## 7. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: The lasso keeps different columns every time you retrain on fresh data. Is something wrong?</strong></summary>

Not necessarily. If two or more columns are correlated, the lasso picks among them by small differences in the sample (s1 and s2, correlated at 0.897, are kept 89% and 17% of the time in the diabetes bootstrap). Check the stability, switch to the elastic net, and make sure the selection is not being read as a statement about which measurement matters.

</details>

<details><summary><strong>Checkpoint 2: Cross-validation says the regularised model is no better than least squares. Is regularisation useless?</strong></summary>

On this table, yes: with 442 rows and 10 well-conditioned columns the variance is small (54.64 against 54.60). It would not be on 60 rows and 50 columns (136 against 61 to 64), and it would not on correlated columns whose coefficients you intend to read (Longley). The measurement is the answer, so run it for the data you have.

</details>

### Checkpoint Quiz

1. What do ridge and lasso each do to a weight, in one sentence each?
2. Why does the lasso produce exact zeros and ridge does not?
3. Why must the columns be standardised before the penalty is applied?
4. What is the one-standard-error rule?
5. How does `Ridge(alpha=a)` relate to `Lasso(alpha=a)` on a table of $n$ rows?

<details><summary>Answers</summary>

1. Ridge multiplies each direction of the fit by $s^2/(s^2 + \alpha)$, shrinking it smoothly towards zero; the lasso subtracts $\lambda$ from each weight's size and stops at zero.
2. The lasso penalty $|w|$ has a corner at zero: the price of moving off zero is $\lambda$ per unit, and if the fit gains less than that the weight stays at zero. The ridge penalty $w^2$ has zero slope at zero, so any gain, however small, moves the weight.
3. The penalty acts on the size of a weight, which depends on the unit of its column; without scaling, the penalty falls hardest on columns measured in small units.
4. Choose the strongest penalty (the simplest model) whose cross-validated error is within one standard error of the best, because differences smaller than that are noise.
5. `Ridge`'s `alpha` is $n\lambda$: the same value is $n$ times weaker in `Ridge` than in `Lasso`.

</details>

---

## 8. Interview Practice

> [!interview]
> Explain ridge and lasso to a colleague who knows least squares, and say when you would use each.

<details><summary>What a strong answer covers</summary>

- Both add a price on the weights to the squared error: $\lambda\|w\|_2^2$ for ridge, $\lambda\|w\|_1$ for lasso. Ridge shrinks every direction of the fit, the weak ones most ($s^2/(s^2 + \alpha)$), and keeps all columns; the lasso shrinks and sets weights to exactly zero.
- Ridge when columns are correlated and you want stable weights (Longley: the GNP coefficient ranged from -2.37 to -0.60 under least squares and from 0.29 to 0.31 under ridge when one year was left out). Lasso when you want a smaller model; elastic net when columns come in correlated groups.
- Say it is a bias-variance trade, and that the gain depends on the data: on the diabetes table the CV errors were 54.64, 54.63, 54.60.

</details>

> [!interview]
> Why does L1 give sparse solutions? Draw it.

<details><summary>What a strong answer covers</summary>

- Constrained form: minimise the squared error inside $\|w\|_1 \le t$ (a diamond) or $\|w\|_2 \le r$ (a disc). The error contours first touch the diamond at a corner, which lies on an axis; the disc has no corners (the figure of section 2).
- Penalised form: the subgradient of $|w|$ at zero is the interval $[-1, 1]$, so $w_j = 0$ is optimal whenever the correlation of column $j$ with the residual is at most $\lambda$.
- The largest useful $\lambda$ is $\max_j|X_j^Ty|/n$ (45.16 on the diabetes data).

</details>

> [!interview]
> Your lasso model selects different features on every retrain. What do you do?

<details><summary>What a strong answer covers</summary>

- Diagnose: correlated columns (s1 and s2 at 0.897; kept 89% and 17% of 200 bootstrap samples). Check the stability with a bootstrap.
- Fixes: elastic net (grouping effect), group the columns, pick the one-standard-error penalty, or accept that the predictions are stable and the selection is not.
- Do not tell the business "these are the important features" from one lasso run.

</details>

> [!interview]
> You regularise a model and the training error goes up. Was that a mistake?

<details><summary>What a strong answer covers</summary>

- No: a penalty trades training error for stability, so the training error must rise (53.48 at almost no penalty to 55.04 at the one-standard-error lasso on the diabetes table).
- What matters is the held-out error (54.64 to 55.57 in cross-validation) and the stability of the coefficients, and whether the simpler model is worth the small cost.
- A penalty that raises the training error by a lot and the validation error by nothing is probably too strong.

</details>

### Senior Drills

1. **Show that the ridge effective degrees of freedom is $\sum_j s_j^2/(s_j^2 + \alpha)$, and give its limits.** *Hint: the cyclic property of the trace.*
2. **Show that for two identical columns the elastic net's weights are equal for every $\lambda_2 > 0$, and say what the lasso does.**
3. **Show that the lasso solution is $\hat{w} = 0$ if and only if $\lambda \ge \max_j|X_j^Ty|/n$.** *Hint: the optimality condition at $w = 0$.*

<details><summary>Answers</summary>

1. $\mathrm{df} = \operatorname{tr}\big(X(X^TX + \alpha I)^{-1}X^T\big) = \operatorname{tr}\big((X^TX + \alpha I)^{-1}X^TX\big)$ by $\operatorname{tr}(AB) = \operatorname{tr}(BA)$. With $X^TX = V\Sigma^2V^T$ this is $\operatorname{tr}\big(V(\Sigma^2 + \alpha I)^{-1}\Sigma^2V^T\big) = \sum_j s_j^2/(s_j^2 + \alpha)$ because the trace is invariant under the orthogonal change of basis. At $\alpha = 0$ it is $p$ (the rank), as $\alpha \to \infty$ it is 0.
2. The objective is $\tfrac{1}{2n}\|y - Xw\|^2 + \lambda_1\|w\|_1 + \tfrac{\lambda_2}{2}\|w\|_2^2$; with $\lambda_2 > 0$ it is strictly convex, so the minimiser is unique. If $x_1 = x_2$, swapping $w_1$ and $w_2$ changes neither the fit, nor the $\ell_1$ nor the $\ell_2$ norm, so the swapped vector is also a minimiser; by uniqueness $\hat{w}_1 = \hat{w}_2$. For the lasso ($\lambda_2 = 0$) the objective is not strictly convex: any split $w_1 + w_2 = s$ with the same sign has the same value, so there are infinitely many solutions, and the solver returns one of them (Workflow 3: 28.419 and 0, where the elastic net gives 13.710 and 13.704).
3. At $w = 0$ the condition is $|c_j - (C\cdot 0)_j| = |c_j| \le \lambda$ for every $j$, with $c_j = X_j^Ty/n$. Since the objective is convex, the optimality condition is also sufficient, so $w = 0$ is a minimiser iff $\lambda \ge \max_j|c_j|$.

</details>

---

## Further Reading and Sources

- [Hoerl and Kennard, "Ridge Regression: Biased Estimation for Nonorthogonal Problems", *Technometrics* 12(1):55 to 67 (1970)](https://doi.org/10.1080/00401706.1970.10488634) (Crossref-confirmed record; the publisher blocks automatic access, so read it in a browser).
- [Tibshirani, "Regression Shrinkage and Selection via the Lasso", *Journal of the Royal Statistical Society B* 58(1):267 to 288 (1996)](https://doi.org/10.1111/j.2517-6161.1996.tb02080.x): the abstract quoted in the introduction (Crossref-confirmed record).
- [Zou and Hastie, "Regularization and Variable Selection via the Elastic Net", *Journal of the Royal Statistical Society B* 67(2):301 to 320 (2005)](https://doi.org/10.1111/j.1467-9868.2005.00503.x): the grouping effect (Crossref-confirmed record).
- [scikit-learn user guide, Linear Models: Ridge, Lasso and Elastic-Net](https://scikit-learn.org/stable/modules/linear_model.html) and [`Ridge`](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.Ridge.html), [`Lasso`](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.Lasso.html), [`ElasticNet`](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.ElasticNet.html): the objective functions of section 2 and the difference in the meaning of `alpha`.
- [NIST Statistical Reference Datasets: Longley](https://www.itl.nist.gov/div898/strd/lls/data/Longley.shtml) and the [statsmodels documentation of the Longley data](https://www.statsmodels.org/stable/datasets/generated/longley.html): the data of Workflow 1.
- [Hastie, Tibshirani and Friedman, *The Elements of Statistical Learning*, chapter 3](https://web.stanford.edu/~hastie/ElemStatLearn/): ridge, lasso, the SVD view of shrinkage and the paths.
- [scikit-learn toy datasets: diabetes](https://scikit-learn.org/stable/datasets/toy_dataset.html): the 442 patients (Efron, Hastie, Johnstone and Tibshirani 2004).

## Cheat Sheet

> [!cheatsheet] Ridge, lasso and elastic net
> ### The moves
> - `make_pipeline(StandardScaler(), RidgeCV(alphas))`, `LassoCV(cv=10)`, `ElasticNetCV(l1_ratio=0.5)`: scale, then choose the strength by cross-validation.
> - `Ridge(alpha=a)` shrinks all weights; `Lasso(alpha=a)` zeroes some; `ElasticNet(alpha=a, l1_ratio=r)` does both.
> - `model.coef_` and `np.sum(model.coef_ != 0)`: the weights and how many survived.
> - `lasso.alphas_` with `lasso.mse_path_` is the CV curve; take the largest alpha within one standard error.
> - `lasso_path(X, y)` gives every weight along the path.
>
> ### Decide
> - Correlated columns, stable weights wanted: ridge or elastic net.
> - Fewer columns wanted: lasso, then check how stable the selection is.
> - Plenty of rows, few well-conditioned columns: try least squares first and compare.
> - A smaller model within noise of the best: the one-standard-error penalty.
>
> ### Numbers worth remembering
> - Longley, one year left out: GNP -2.37 to -0.60 under least squares, 0.29 to 0.31 under ridge (alpha 1.6).
> - Condition number of $Z^TZ + \alpha I$: 12,220 at alpha 0, 46.9 at 1.6, 5.6 at 16.
> - Diabetes CV RMSE: 54.64 least squares, 54.63 ridge, 54.60 lasso; lasso keeps 7 columns, or 5 at the one-SE penalty.
> - 40 noise columns, 60 patients: 136 least squares against 64 ridge and 61 lasso.
> - All lasso weights are zero from $\lambda = \max_j|X_j^Ty|/n$ = 45.16.
>
> ### Traps
> - Unscaled columns: the penalty falls on units, not information (5.54 against 6.47).
> - `Ridge` alpha is $n$ times the `Lasso` alpha for the same strength.
> - Lasso picks one of two identical columns (28.419 and 0); the elastic net splits (13.710, 13.704).
> - A lasso zero is not a finding: s2 kept 17% of bootstrap samples, s1 89%.
> - Choosing alpha on the test set.
>
> ### Before you ship
> - [ ] Scaler and model in one pipeline, fitted on training rows.
> - [ ] Strength chosen by cross-validation; spread reported.
> - [ ] Compared against the unpenalised fit.
> - [ ] Selection stability checked (bootstrap) before naming "important" columns.
> - [ ] Same alpha convention used when comparing ridge and lasso.

## Next

Continue to **[Module 04: Logistic Regression, Log-Loss, and Odds Ratios](../04-logistic-regression-and-odds-ratios/README.md)**, which turns the same linear score into a probability for a yes-or-no target, and uses the same L2 penalty to keep the weights finite when the classes can be separated by a line.

[← Previous Module](../02-polynomial-features-and-model-complexity/README.md) | [Track Overview](../README.md) | [Next Module →](../04-logistic-regression-and-odds-ratios/README.md)
