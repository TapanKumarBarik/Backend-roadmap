# Module 05: Multiclass Classification: Softmax and One-vs-Rest

> **Prerequisites:** [Track 03, Module 04: Logistic Regression, Log-Loss, and Odds Ratios](../04-logistic-regression-and-odds-ratios/README.md)  
> **Estimated Time:** 75-90 minutes with the lab and the programs  
> **Target Audience:** Machine learning engineers and backend engineers who move from two classes to $K > 2$: intent routing, ticket triage, payment-rail or document classification.
>
> [!TIP]
> **The Golden Rule of Multiclass Classification:** Use softmax when each example belongs to exactly one class and you want one probability distribution; use one-vs-rest when classes can co-occur or when you must wrap a binary-only model; and in every softmax subtract the largest logit before exponentiating. Without that shift a logit above 709.78 makes `exp` overflow, and the result is `NaN` probabilities (Workflow 2 shows where it breaks).

---

## Why This Matters

Production classifiers rarely stop at two classes. There are two ways to get from a binary model to $K$ classes, and they are not equivalent: either train $K$ binary models (**one-vs-rest**) or $\binom{K}{2}$ (**one-vs-one**) and combine their answers, or train one model whose $K$ scores are tied together by the **softmax** and a single loss.

**A published argument, and what happens when you measure it.** Rifkin and Klautau's "In Defense of One-Vs-All Classification" (JMLR, 2004) states its thesis in the abstract: "a simple 'one-vs-all' scheme is as accurate as any other approach, assuming that the underlying binary classifiers are well-tuned regularized classifiers such as support vector machines", and notes that this "disagrees with a large body of recent published work on multiclass classification". The condition matters, and it is easy to forget. This module runs the comparison on three real data sets with logistic regression as the binary model. After tuning the regularisation on the handwritten digits (1,797 images, 10 classes), one-vs-rest reaches 0.9644 cross-validated accuracy, softmax 0.9694 and one-vs-one 0.9822. On iris, one-vs-rest is the weakest of the three (0.9333 against 0.9600 for softmax). Rifkin and Klautau's claim is about well-tuned classifiers on their benchmarks; on these data the three methods are within three points of each other, and which is best depends on the data.

**What differs is the output, not only the accuracy.** One-vs-rest scores come from $K$ separate models, so they need not add up to 1: on 540 test digits their sum runs from 0.056 to 2.059, 27 images have no score above 0.5 and 20 have two or more. Softmax outputs always add up to 1, and its loss has a gradient as simple as $p - y$.

**And softmax has a numerical trap.** The textbook formula $\exp(z_k)/\sum_j \exp(z_j)$ returns `NaN` as soon as one logit passes 709.78, the point where `exp` overflows in 64-bit floats. One logit vector of a real digit image breaks at a shift of 699.4 and gives ten `NaN`s at 1,000; subtracting the maximum first gives the same probabilities at every shift.

In this module you build softmax from three numbers on a real flower, train it and one-vs-rest from scratch on the 150 iris flowers, derive the gradient $p - y$, and measure the three multiclass strategies on iris, wine and digits.

---

## Build It Up: From Three Scores to One Probability Distribution

### By Hand: One Flower, Three Scores

Real data: Fisher's iris flowers (UCI, available as `load_iris`), described by petal length and petal width in cm. A softmax regression fitted on all 150 flowers (Workflow 1 of Section 4 fits and prints it) has, rounded to two decimals, one weight row and one intercept per class:

| class | weight on petal length | weight on petal width | intercept |
| :--- | ---: | ---: | ---: |
| setosa | -5.96 | -4.25 | 25.49 |
| versicolor | 0.25 | -2.70 | 8.51 |
| virginica | 5.71 | 6.94 | -34.01 |

Take flower 106, a virginica with petals 4.5 cm long and 1.7 cm wide. Compute its three logits $z_k = w_k \cdot x + b_k$, subtract the largest, exponentiate, and divide by the total to get three probabilities. Then, since the true class is virginica, compute the loss $-\log p_{\text{virginica}}$ and the gradient $p - y$ with $y = (0, 0, 1)$.

**Pause here.** Which class does the model pick, and what does the gradient tell the weights to do?

<details><summary>Check your answer</summary>

The logits are $(-8.555,\ 5.045,\ 3.483)$. Subtracting the largest, 5.045, gives $(-13.600,\ 0,\ -1.562)$, whose exponentials are $(0.0000,\ 1.0000,\ 0.2097)$; dividing by their sum gives $p = (0.0000,\ 0.8266,\ 0.1734)$. The model picks versicolor although the flower is a virginica, and the loss is $-\log 0.1734 = 1.7524$. The gradient is $p - y = (0.0000,\ +0.8266,\ -0.8266)$: it pushes the versicolor score down by 0.8266 and the virginica score up by the same amount, and its three entries add to zero. Program 1 below computes every step, and checks the gradient by nudging each logit. (Workflow 1 prints the logits from the unrounded weights, $(-8.563,\ 5.061,\ 3.502)$: the same story, to the rounding of the table.)

</details>

### The Slow Way: Three Separate Binary Models

The first idea is to reuse what you have: train one binary logistic regression per class ("this class or not") and let the highest score win. It costs $K$ separate fits, and nothing ties the $K$ answers together. Program 2 trains both versions from scratch on the 150 flowers, 300 full-batch steps each.

### One Change at a Time

1. **Make the scores compete.** Replace the $K$ independent sigmoids by one softmax. The scores now add to one, and the loss gradient with respect to the logits becomes $p - y$ for all classes at once (derived in Section 2.3).
2. **Subtract the largest logit before exponentiating.** The probabilities do not change (Section 2.4), and the largest exponent becomes 0. Program 1, part 3, shows the unshifted version failing on a flower whose measurements were entered in the wrong units.
3. **Compute the loss by log-sum-exp**, never as `log(softmax(z))`: Workflow 2 shows the second form returning $-\infty$ where the first returns $-800$.
4. **Pin down the redundant degree of freedom** with an $L_2$ penalty: adding the same vector to every class's weights changes nothing (Exercise 4), and with the penalty the fitted weights add up to zero over the classes.
5. **Choose the strategy** by the cost of $K$ versus $\binom{K}{2}$ models and by whether you need probabilities (Section 5).

Programs 1 and 2 use the standard library only, so you can run them here.

```python
"""Softmax by hand on one real flower. Data: Fisher's iris flowers (UCI, via scikit-learn): petal length and width in cm. The weights are those of a
three-class softmax regression fitted on all 150 flowers (Workflow 1 shows the fit), rounded to two decimals. Standard library only."""
import math

CLASSES = ["setosa", "versicolor", "virginica"]
W = [(-5.96, -4.25), (0.25, -2.70), (5.71, 6.94)]  # one row of weights per class: petal length, petal width
B = [25.49, 8.51, -34.01]
FLOWER = (4.5, 1.7)  # row 106 of the data set: a virginica with a small petal
TRUE = 2


def logits(x):
    return [w[0] * x[0] + w[1] * x[1] + b for w, b in zip(W, B)]


def naive_softmax(z):
    e = [math.exp(v) for v in z]
    s = sum(e)
    return [v / s for v in e]


def stable_softmax(z):
    c = max(z)
    e = [math.exp(v - c) for v in z]
    s = sum(e)
    return [v / s for v in e]


# 1. One flower: three scores, then three probabilities that sum to one.
z = logits(FLOWER)
print("petal length and width (cm):", FLOWER, "  true class:", CLASSES[TRUE])
print("logits z_k = w_k . x + b_k :", [round(v, 3) for v in z])
c = max(z)
print("subtract the largest, c =", round(c, 3), "->", [round(v - c, 3) for v in z])
print("exponentials               :", [round(math.exp(v - c), 4) for v in z])
p = stable_softmax(z)
print("probabilities              :", [round(v, 4) for v in p], " sum =", round(sum(p), 6))
print("predicted class            :", CLASSES[p.index(max(p))], "(the flower is a", CLASSES[TRUE] + ")")

# 2. The gradient of the log-loss with respect to the logits is p - y (the lesson derives it); check it with a small nudge.
y = [1.0 if k == TRUE else 0.0 for k in range(3)]
print("\nloss = -log p_true =", round(-math.log(p[TRUE]), 4))
print("gradient p - y             :", [round(p[k] - y[k], 4) for k in range(3)], " sum =", round(sum(p[k] - y[k] for k in range(3)), 6) + 0.0)
h = 1e-6
for k in range(3):
    zp = list(z)
    zp[k] += h
    zm = list(z)
    zm[k] -= h
    num = (-math.log(stable_softmax(zp)[TRUE]) + math.log(stable_softmax(zm)[TRUE])) / (2 * h)
    print("  nudge logit", k, "-> slope", round(num, 4))

# 3. The same flower, measured in micrometres instead of centimetres (a unit slip: every feature is 10,000 times larger).
big = logits((FLOWER[0] * 1e4, FLOWER[1] * 1e4))
print("\nthe same flower in micrometres, logits:", [round(v) for v in big])
try:
    print("naive softmax :", naive_softmax(big))
except OverflowError as err:
    print("naive softmax : OverflowError:", err)
print("stable softmax:", [round(v, 4) for v in stable_softmax(big)])
print("largest argument math.exp accepts before it overflows:", round(math.log(1.7976931348623157e308), 3))
```

Output:

```text
petal length and width (cm): (4.5, 1.7)   true class: virginica
logits z_k = w_k . x + b_k : [-8.555, 5.045, 3.483]
subtract the largest, c = 5.045 -> [-13.6, 0.0, -1.562]
exponentials               : [0.0, 1.0, 0.2097]
probabilities              : [0.0, 0.8266, 0.1734]  sum = 1.0
predicted class            : versicolor (the flower is a virginica)

loss = -log p_true = 1.7524
gradient p - y             : [0.0, 0.8266, -0.8266]  sum = 0.0
  nudge logit 0 -> slope 0.0
  nudge logit 1 -> slope 0.8266
  nudge logit 2 -> slope -0.8266

the same flower in micrometres, logits: [-340425, -34641, 374896]
naive softmax : OverflowError: math range error
stable softmax: [0.0, 0.0, 1.0]
largest argument math.exp accepts before it overflows: 709.783
```

```python
"""Softmax regression and one-vs-rest, both trained from scratch on the 150 flowers of Fisher's iris data (UCI, via scikit-learn): petal length and
width in cm, listed below as length/width. Full-batch gradient descent on standardised features. Standard library only."""
import math

DATA = [
    "1.4/0.2 1.4/0.2 1.3/0.2 1.5/0.2 1.4/0.2 1.7/0.4 1.4/0.3 1.5/0.2 1.4/0.2 1.5/0.1 1.5/0.2 1.6/0.2 1.4/0.1 1.1/0.1 1.2/0.2 1.5/0.4 1.3/0.4 1.4/0.3 1.7/0.3 1.5/0.3 1.7/0.2 1.5/0.4 1.0/0.2 1.7/0.5 1.9/0.2 1.6/0.2 1.6/0.4 1.5/0.2 1.4/0.2 1.6/0.2 1.6/0.2 1.5/0.4 1.5/0.1 1.4/0.2 1.5/0.2 1.2/0.2 1.3/0.2 1.4/0.1 1.3/0.2 1.5/0.2 1.3/0.3 1.3/0.3 1.3/0.2 1.6/0.6 1.9/0.4 1.4/0.3 1.6/0.2 1.4/0.2 1.5/0.2 1.4/0.2",
    "4.7/1.4 4.5/1.5 4.9/1.5 4.0/1.3 4.6/1.5 4.5/1.3 4.7/1.6 3.3/1.0 4.6/1.3 3.9/1.4 3.5/1.0 4.2/1.5 4.0/1.0 4.7/1.4 3.6/1.3 4.4/1.4 4.5/1.5 4.1/1.0 4.5/1.5 3.9/1.1 4.8/1.8 4.0/1.3 4.9/1.5 4.7/1.2 4.3/1.3 4.4/1.4 4.8/1.4 5.0/1.7 4.5/1.5 3.5/1.0 3.8/1.1 3.7/1.0 3.9/1.2 5.1/1.6 4.5/1.5 4.5/1.6 4.7/1.5 4.4/1.3 4.1/1.3 4.0/1.3 4.4/1.2 4.6/1.4 4.0/1.2 3.3/1.0 4.2/1.3 4.2/1.2 4.2/1.3 4.3/1.3 3.0/1.1 4.1/1.3",
    "6.0/2.5 5.1/1.9 5.9/2.1 5.6/1.8 5.8/2.2 6.6/2.1 4.5/1.7 6.3/1.8 5.8/1.8 6.1/2.5 5.1/2.0 5.3/1.9 5.5/2.1 5.0/2.0 5.1/2.4 5.3/2.3 5.5/1.8 6.7/2.2 6.9/2.3 5.0/1.5 5.7/2.3 4.9/2.0 6.7/2.0 4.9/1.8 5.7/2.1 6.0/1.8 4.8/1.8 4.9/1.8 5.6/2.1 5.8/1.6 6.1/1.9 6.4/2.0 5.6/2.2 5.1/1.5 5.6/1.4 6.1/2.3 5.6/2.4 5.5/1.8 4.8/1.8 5.4/2.1 5.6/2.4 5.1/2.3 5.1/1.9 5.9/2.3 5.7/2.5 5.2/2.3 5.0/1.9 5.2/2.0 5.4/2.3 5.1/1.8",
]
NAMES = ["setosa", "versicolor", "virginica"]
rows, labels = [], []
for k, text in enumerate(DATA):
    for pair in text.split():
        a, b = pair.split("/")
        rows.append((float(a), float(b)))
        labels.append(k)
N, K = len(rows), 3
mu = [sum(r[j] for r in rows) / N for j in range(2)]
sd = [math.sqrt(sum((r[j] - mu[j]) ** 2 for r in rows) / N) for j in range(2)]
X = [((r[0] - mu[0]) / sd[0], (r[1] - mu[1]) / sd[1]) for r in rows]


def softmax(z):
    c = max(z)
    e = [math.exp(v - c) for v in z]
    s = sum(e)
    return [v / s for v in e]


def sigmoid(t):
    return 1 / (1 + math.exp(-t)) if t >= 0 else math.exp(t) / (1 + math.exp(t))


STEPS, LR = 300, 0.5

# softmax regression: one weight row per class, gradient (p - y) x averaged over the flowers
W = [[0.0, 0.0] for _ in range(K)]
B = [0.0] * K
for _ in range(STEPS):
    gW = [[0.0, 0.0] for _ in range(K)]
    gB = [0.0] * K
    for x, y in zip(X, labels):
        p = softmax([W[k][0] * x[0] + W[k][1] * x[1] + B[k] for k in range(K)])
        for k in range(K):
            r = p[k] - (1.0 if k == y else 0.0)
            gW[k][0] += r * x[0] / N
            gW[k][1] += r * x[1] / N
            gB[k] += r / N
    for k in range(K):
        W[k][0] -= LR * gW[k][0]
        W[k][1] -= LR * gW[k][1]
        B[k] -= LR * gB[k]

# one-vs-rest: three separate logistic regressions, each told "this class or not"
V = [[0.0, 0.0] for _ in range(K)]
C = [0.0] * K
for k in range(K):
    for _ in range(STEPS):
        g0 = g1 = gc = 0.0
        for x, y in zip(X, labels):
            r = sigmoid(V[k][0] * x[0] + V[k][1] * x[1] + C[k]) - (1.0 if y == k else 0.0)
            g0 += r * x[0] / N
            g1 += r * x[1] / N
            gc += r / N
        V[k][0] -= LR * g0
        V[k][1] -= LR * g1
        C[k] -= LR * gc


def soft_probs(x):
    return softmax([W[k][0] * x[0] + W[k][1] * x[1] + B[k] for k in range(K)])


def ovr_scores(x):
    return [sigmoid(V[k][0] * x[0] + V[k][1] * x[1] + C[k]) for k in range(K)]


acc_soft = sum(soft_probs(x).index(max(soft_probs(x))) == y for x, y in zip(X, labels)) / N
acc_ovr = sum(ovr_scores(x).index(max(ovr_scores(x))) == y for x, y in zip(X, labels)) / N
loss_soft = -sum(math.log(soft_probs(x)[y]) for x, y in zip(X, labels)) / N
norm_loss = 0.0
sums = []
none_claim = many_claim = 0
for x, y in zip(X, labels):
    s = ovr_scores(x)
    sums.append(sum(s))
    norm_loss -= math.log(s[y] / sum(s)) / N
    yes = sum(v > 0.5 for v in s)
    none_claim += yes == 0
    many_claim += yes >= 2
print(f"{N} flowers, {STEPS} full-batch steps of size {LR} on standardised petal length and width")
print(f"softmax:        accuracy {acc_soft:.4f}   mean log-loss {loss_soft:.4f}")
print(f"one-vs-rest:    accuracy {acc_ovr:.4f}   log-loss after dividing the three scores by their sum {norm_loss:.4f}")
print(f"one-vs-rest scores add up to between {min(sums):.3f} and {max(sums):.3f} (mean {sum(sums) / N:.3f}); softmax always gives 1")
print(f"flowers where no one-vs-rest score passes 0.5: {none_claim}; where two or more do: {many_claim}")
i = 106
x = X[i]
print(f"\nflower {i} (a {NAMES[labels[i]]}, petals {rows[i][0]} by {rows[i][1]} cm):")
print("  softmax probabilities     ", [round(v, 3) for v in soft_probs(x)])
print("  one-vs-rest sigmoid scores", [round(v, 3) for v in ovr_scores(x)], " sum", round(sum(ovr_scores(x)), 3))
```

Output:

```text
150 flowers, 300 full-batch steps of size 0.5 on standardised petal length and width
softmax:        accuracy 0.9533   mean log-loss 0.1174
one-vs-rest:    accuracy 0.9400   log-loss after dividing the three scores by their sum 0.3163
one-vs-rest scores add up to between 0.321 and 1.680 (mean 1.017); softmax always gives 1
flowers where no one-vs-rest score passes 0.5: 47; where two or more do: 11

flower 106 (a virginica, petals 4.5 by 1.7 cm):
  softmax probabilities      [0.001, 0.561, 0.438]
  one-vs-rest sigmoid scores [0.002, 0.279, 0.444]  sum 0.725
```

Read the output. One-vs-rest reaches 0.9400 and softmax 0.9533 on the flowers they were trained on, and the one-vs-rest scores add up to anything between 0.321 and 1.680. For 47 of the 150 flowers no one-vs-rest score passes 0.5, and for 11 two or more do: versicolor sits between the other two classes, so "versicolor against the rest" has no straight line that separates it, which is the classical weakness of one-vs-rest on a middle class. Flower 106 shows the difference on one example: softmax gives virginica 0.438 and versicolor 0.561, while the one-vs-rest scores are 0.444 and 0.279, so the two methods disagree on its class. (This model is fitted without a penalty on the standardised petal features, so its probabilities differ a little from the rounded weights of the table above.)

### Try It: Move the Logits Yourself

Set three scores, pick the true class, and drag the shift. Watch the softmax bars, the one-vs-rest bars read from the same numbers, the loss, the gradient $p - y$, and the textbook formula.

<!-- play: m3-softmax-lab -->

Things to try:

1. Start from "the lesson flower" and move the shift from 0 to 1,000. Which bars never move, which bars all go to 1, and at what shift does the textbook formula first return `NaN`?
2. Choose "all equal": the softmax probabilities are $1/3$ each and the gradient is $(1/3, 1/3, -2/3)$ for the true class. Now raise one logit: how large must the gap to the others be before the probability passes 0.99?
3. Pick a true class that the model scores lowest. The loss grows linearly with the gap between that logit and the largest one, not exponentially: can you see why from the log-sum-exp form?

---

## 1. Architectural Mental Model

When mapping an input vector $x \in \mathbb{R}^D$ to one of $K$ discrete classes $\mathcal{Y} = \{0, 1, \dots, K-1\}$, machine learning architectures choose between three primary strategies.

**Step 1: Choose a multiclass strategy**

```mermaid
flowchart TD
    Input["Input x\nD features"] --> Strategy{"Strategy"}
    Strategy --> OvR["OvR\nK binary f_k(x)\nvs rest"]
    Strategy --> OvO["OvO\nK(K-1)/2 pairwise\nf_jk(x)"]
    Strategy --> Softmax["Softmax\nOne W in R^(D x K)"]
```

**Step 2: Compare the resulting predictions**

```mermaid
flowchart TD
    OvR["OvR"] --> OvROut["Independent sigmoids\nsum(p_k) != 1"]
    OvO["OvO"] --> OvOOut["Vote\nO(K^2) memory"]
```

**Step 2 continued: Softmax normalizes the joint probabilities**

```mermaid
flowchart TD
    Softmax["Softmax"] --> SoftmaxOut["Joint P(Y|x)\nsum(p_k) = 1\nCoupled gradients"]
```

### The Three Multiclass Paradigms

#### 1. One-vs-Rest (OvR / One-vs-All)
In OvR, you train $K$ completely independent binary classifiers:
$$f_1(x), f_2(x), \dots, f_K(x)$$
For classifier $k$, examples from class $k$ are treated as positive labels ($+1$), and all examples from all other $K-1$ classes are aggregated into negative labels ($0$).
- **Prediction**: At inference time, evaluate all $K$ classifiers on $x$ and select the class with the highest raw decision score or uncalibrated sigmoid output:
  $$\hat{y} = \arg\max_{k \in \{0, \dots, K-1\}} f_k(x)$$
- **The Probability Dilemma**: Each binary classifier evaluates its own independent likelihood $\sigma(z_k) = \frac{1}{1 + e^{-z_k}}$. Because the models are trained in isolation on disparate negative distributions, these probabilities **do not sum to 1**:
  $$\sum_{k=1}^K \sigma(z_k) \neq 1$$
  Normalizing them naively by dividing by $\sum_{j=1}^K \sigma(z_j)$ keeps the order of the classes but gives numbers that are not calibrated posteriors (Workflow 2). Furthermore, each binary sub-problem is artificially imbalanced: if classes are balanced across $K=10$ classes (10% each), each OvR binary classifier trains against a 90% negative vs. 10% positive ratio.

#### 2. One-vs-One (OvO)
In OvO, you train a distinct binary classifier for every unique unordered pair of classes:
$$N_{\text{models}} = \binom{K}{2} = \frac{K(K - 1)}{2}$$
Classifier $f_{jk}(x)$ is trained exclusively on data belonging to class $j$ and class $k$; all other samples are discarded.
- **Prediction**: Run all $\frac{K(K-1)}{2}$ classifiers. Each classifier casts a vote for its predicted class. The class with the plurality of votes wins.
- **Trade-off**: Each binary sub-problem is smaller (only $\approx \frac{2N}{K}$ samples), which helps algorithms with non-linear time complexity such as Kernel SVMs ($O(N^2)$ to $O(N^3)$). However, for large $K$ (e.g., $K=1{,}000$ product categories), OvO requires $\frac{1000 \times 999}{2} = 499{,}500$ distinct models, creating impossible memory bottlenecks and high inference latencies.

#### 3. Multinomial Logistic Regression (Softmax Regression)
Instead of decomposing the problem into isolated binary estimators, Softmax Regression treats multiclass classification as a single joint probabilistic optimization problem.
- A single parameter matrix $W \in \mathbb{R}^{D \times K}$ and bias vector $b \in \mathbb{R}^K$ map $x$ to $K$ unconstrained real-valued scores called **logits**:
  $$z = x^T W + b^T \in \mathbb{R}^K$$
- The **Softmax function** $\sigma: \mathbb{R}^K \to (0, 1)^K$ exponentiates and normalizes these logits into a valid probability distribution on the standard $(K-1)$-simplex:
  $$p_k = P(y = k \mid x) = \frac{\exp(z_k)}{\sum_{j=1}^K \exp(z_j)}, \quad \sum_{k=1}^K p_k = 1$$
- **Coupled Learning**: Because the denominator pools all logits, the gradient updates across classes are tightly coupled. Increasing the probability of class $k$ inherently depresses the probabilities of all competing classes $j \neq k$.

### Architectural Trade-off Matrix

| Dimension | One-vs-Rest (OvR) | One-vs-One (OvO) | Multinomial Softmax |
| :--- | :--- | :--- | :--- |
| **Number of Models** | $K$ independent estimators | $\frac{K(K - 1)}{2}$ pairwise estimators | **1 unified model** ($W \in \mathbb{R}^{D \times K}$) |
| **Training Complexity** | $O(K \cdot \text{Cost}(N, D))$ | $O\left(K^2 \cdot \text{Cost}\left(\frac{2N}{K}, D\right)\right)$ | $O(\text{Cost}(N, D \cdot K))$ |
| **Inference Latency** | $K$ forward passes | $\frac{K(K-1)}{2}$ forward passes | **1 matrix multiplication** ($x^T W$) |
| **Output Distribution** | Independent scores that need not add to 1 | Discrete vote counts | **One joint distribution** (check its calibration on held-out data) |
| **Class Imbalance Impact** | Each model sees $1$ against $K-1$, so each is imbalanced | Each pair is as balanced as its two classes | One loss over all classes; a rare class is still rare (Module 06) |
| **Best Used With** | Binary-only base estimators, multi-label problems | Kernel SVMs on small $N$ | Linear and neural classifiers whose classes are mutually exclusive |

---

## 2. Mathematical Foundation & Geometric Intuition

### 2.1 The Geometric Mental Model

In binary logistic regression, a single hyperplane $w^T x + b = 0$ splits $\mathbb{R}^D$ into two half-spaces. In Multinomial Softmax Regression, each class $k$ possesses its own weight vector $w_k \in \mathbb{R}^D$ and scalar bias $b_k \in \mathbb{R}$.

The decision boundary between any two classes $k$ and $j$ occurs where their predicted probabilities are equal:
$$P(y = k \mid x) = P(y = j \mid x)$$

Substituting the Softmax formula:
$$\frac{\exp(w_k^T x + b_k)}{\sum_{m=1}^K \exp(w_m^T x + b_m)} = \frac{\exp(w_j^T x + b_j)}{\sum_{m=1}^K \exp(w_m^T x + b_m)}$$

Because the denominators are identical and strictly positive, they cancel:
$$\exp(w_k^T x + b_k) = \exp(w_j^T x + b_j)$$

Taking the natural logarithm of both sides yields:
$$w_k^T x + b_k = w_j^T x + b_j \implies (w_k - w_j)^T x + (b_k - b_j) = 0$$

This is the equation of a **linear hyperplane** in $\mathbb{R}^D$. 

```
               Region C0 (w0^T x + b0 is maximal)
                     \       /
                      \     /   Boundary: (w0 - w1)^T x + (b0 - b1) = 0
                       \   /
  Boundary:             \ /
(w0 - w2)^T x + (b0-b2)=0|
                         |      Region C1 (w1^T x + b1 is maximal)
                         |
               Region C2 |
                         |   Boundary: (w1 - w2)^T x + (b1 - b2) = 0
```

The decision space of Softmax regression is therefore partitioned into $K$ **convex polyhedral decision regions**. Each class region $\mathcal{R}_k = \{x \in \mathbb{R}^D \mid w_k^T x + b_k > w_j^T x + b_j, \forall j \neq k\}$ is formed by the intersection of $K-1$ half-spaces. Because an intersection of convex half-spaces is always convex, **Softmax decision regions are guaranteed to be convex**. A class region can never wrap around another class or form disconnected islands.

---

### 2.2 The Categorical Cross-Entropy Objective

Given a dataset of $N$ independent and identically distributed (i.i.d.) observations $\{(x_i, y_i)\}_{i=1}^N$, where each target $y_i \in \{0, \dots, K-1\}$ is represented as a one-hot ground-truth vector $y_i = [y_{i1}, y_{i2}, \dots, y_{iK}]^T \in \{0, 1\}^K$ such that:
$$y_{ik} = \begin{cases} 1 & \text{if sample } i \text{ belongs to class } k \\ 0 & \text{otherwise} \end{cases}, \quad \sum_{k=1}^K y_{ik} = 1$$

The likelihood of observing sample $i$ under the model parameters $W = [w_1, \dots, w_K] \in \mathbb{R}^{D \times K}$ and $b = [b_1, \dots, b_K]^T \in \mathbb{R}^K$ is given by the multinomial likelihood:
$$P(y_i \mid x_i; W, b) = \prod_{k=1}^K p_{ik}^{y_{ik}}$$
where $p_{ik} = \frac{\exp(w_k^T x_i + b_k)}{\sum_{j=1}^K \exp(w_j^T x_i + b_j)}$.

Taking the natural logarithm across all $N$ independent observations gives the total log-likelihood:
$$\ell(W, b) = \sum_{i=1}^N \sum_{k=1}^K y_{ik} \log(p_{ik})$$

Minimizing the negative log-likelihood per sample, augmented with an $L_2$ weight regularization term (Ridge penalty with parameter $\lambda \ge 0$), yields the **Categorical Cross-Entropy Loss function**:
$$\mathcal{L}(W, b) = -\frac{1}{N} \sum_{i=1}^N \sum_{k=1}^K y_{ik} \log(p_{ik}) + \frac{\lambda}{2} \|W\|_F^2$$
where $\|W\|_F^2 = \sum_{d=1}^D \sum_{k=1}^K W_{dk}^2$ is the squared Frobenius norm of the weight matrix.

---

### 2.3 Step-by-Step Gradient Derivation via the Kronecker Delta

To optimize $W$ and $b$ using gradient descent, we must compute the analytic derivative of $\mathcal{L}$ with respect to the weight vector $w_j$ of class $j$. We apply the multivariable chain rule through the intermediate logits $z_{ij} = w_j^T x_i + b_j$.

Let us analyze a single arbitrary sample $x_i$ and drop index $i$ for clarity:
$$\mathcal{L}_i = -\sum_{k=1}^K y_k \log(p_k)$$

By the chain rule:
$$\frac{\partial \mathcal{L}_i}{\partial z_j} = \sum_{k=1}^K \frac{\partial \mathcal{L}_i}{\partial p_k} \frac{\partial p_k}{\partial z_j}$$

#### Step 1: Derivative of Loss with respect to Probabilities
$$\frac{\partial \mathcal{L}_i}{\partial p_k} = -\frac{y_k}{p_k}$$

#### Step 2: The Softmax Jacobian ($\frac{\partial p_k}{\partial z_j}$)
Recall $p_k = \frac{\exp(z_k)}{\sum_{m=1}^K \exp(z_m)}$. Let $S = \sum_{m=1}^K \exp(z_m)$. We differentiate $p_k = \frac{\exp(z_k)}{S}$ with respect to logit $z_j$ using the quotient rule:
$$\frac{\partial p_k}{\partial z_j} = \frac{\frac{\partial \exp(z_k)}{\partial z_j} \cdot S - \exp(z_k) \cdot \frac{\partial S}{\partial z_j}}{S^2}$$

We evaluate two distinct cases:

**Case A: $k = j$**
$$\frac{\partial \exp(z_k)}{\partial z_k} = \exp(z_k), \quad \frac{\partial S}{\partial z_k} = \exp(z_k)$$
$$\frac{\partial p_k}{\partial z_k} = \frac{\exp(z_k) S - \exp(z_k)^2}{S^2} = \frac{\exp(z_k)}{S} \left(1 - \frac{\exp(z_k)}{S}\right) = p_k(1 - p_k)$$

**Case B: $k \neq j$**
$$\frac{\partial \exp(z_k)}{\partial z_j} = 0, \quad \frac{\partial S}{\partial z_j} = \exp(z_j)$$
$$\frac{\partial p_k}{\partial z_j} = \frac{0 \cdot S - \exp(z_k) \exp(z_j)}{S^2} = -\frac{\exp(z_k)}{S} \frac{\exp(z_j)}{S} = -p_k p_j$$

We unify both cases into a single compact equation using the **Kronecker delta** $\delta_{kj}$, where $\delta_{kj} = 1$ if $k = j$ and $\delta_{kj} = 0$ if $k \neq j$:
$$\frac{\partial p_k}{\partial z_j} = p_k(\delta_{kj} - p_j)$$

#### Step 3: Backpropagating into Logits ($z_j$)
Substitute Step 1 and Step 2 back into the chain rule:
$$\frac{\partial \mathcal{L}_i}{\partial z_j} = \sum_{k=1}^K \left(-\frac{y_k}{p_k}\right) \cdot \left[p_k(\delta_{kj} - p_j)\right]$$

The $p_k$ terms in the numerator and denominator cancel algebraically:
$$\frac{\partial \mathcal{L}_i}{\partial z_j} = -\sum_{k=1}^K y_k (\delta_{kj} - p_j) = -\sum_{k=1}^K y_k \delta_{kj} + \sum_{k=1}^K y_k p_j$$

Because $\delta_{kj}$ is non-zero only when $k = j$, the first summation collapses to $y_j$:
$$-\sum_{k=1}^K y_k \delta_{kj} = -y_j$$

In the second summation, $p_j$ does not depend on summation index $k$, so it factors out:
$$\sum_{k=1}^K y_k p_j = p_j \sum_{k=1}^K y_k$$

Recall that $y$ is a one-hot encoded vector representing mutually exclusive classes, which implies $\sum_{k=1}^K y_k = 1$. Therefore:
$$\frac{\partial \mathcal{L}_i}{\partial z_j} = -y_j + p_j(1) = p_j - y_j$$

This elegant identity reveals that the gradient with respect to logit $j$ is simply the **prediction residual error**: $(p_j - y_j)$.

#### Step 4: Parameter Gradients across the Entire Dataset
Because $z_{ij} = w_j^T x_i + b_j$, we have $\frac{\partial z_{ij}}{\partial w_j} = x_i$ and $\frac{\partial z_{ij}}{\partial b_j} = 1$. Summing across all $N$ samples and including the $L_2$ regularization term:
$$\nabla_{w_j} \mathcal{L} = \frac{1}{N} \sum_{i=1}^N (p_{ij} - y_{ij}) x_i + \lambda w_j = \frac{1}{N} X^T (p_j - y_j) + \lambda w_j$$
$$\nabla_{b_j} \mathcal{L} = \frac{1}{N} \sum_{i=1}^N (p_{ij} - y_{ij})$$

In full vectorized matrix form, defining design matrix $X \in \mathbb{R}^{N \times D}$, predicted probability matrix $P \in \mathbb{R}^{N \times K}$, and one-hot label matrix $Y \in \mathbb{R}^{N \times K}$:
$$\nabla_W \mathcal{L} = \frac{1}{N} X^T (P - Y) + \lambda W$$
$$\nabla_b \mathcal{L} = \frac{1}{N} \mathbf{1}_N^T (P - Y)$$
where $\mathbf{1}_N \in \mathbb{R}^N$ is an all-ones column vector.

---

### 2.4 Numerical Stability & The Log-Sum-Exp Trick

Direct mathematical implementation of Softmax in standard floating-point hardware will inevitably crash production systems due to exponent limits.

In IEEE 754 64-bit floating-point arithmetic (`float64`), the largest representable finite number is:
$$\text{Max Float} \approx 1.797693 \times 10^{308}$$
Because $e^{709.7827} \approx 1.79 \times 10^{308}$, any logit $z_k > 709.78$ results in:
$$\exp(z_k) \to +\infty$$

When computing $\sum_j \exp(z_j)$, an $\infty$ produces an infinite denominator. When dividing $\frac{\infty}{\infty}$, floating-point hardware yields `NaN` (Not a Number). Once a single `NaN` enters a probability tensor, it poisons every subsequent gradient update:
$$W_{\text{new}} = W - \alpha \nabla W \implies W_{\text{new}} = W - \text{NaN} = \text{NaN}$$

Conversely, if all logits are large negative numbers (e.g., $z_k = -1000$), $e^{-1000}$ underflows to exactly `0.0`, resulting in division by zero:
$$\frac{0.0}{\sum 0.0} = \frac{0.0}{0.0} = \text{NaN}$$

#### Mathematical Invariance to Constant Shifts
We eliminate this vulnerability by exploiting the shift-invariance property of the Softmax operator. For any arbitrary scalar $c \in \mathbb{R}$:
$$\text{Softmax}(z)_k = \frac{\exp(z_k)}{\sum_{j=1}^K \exp(z_j)} = \frac{\exp(z_k) \cdot e^{-c}}{\sum_{j=1}^K \exp(z_j) \cdot e^{-c}} = \frac{\exp(z_k - c)}{\sum_{j=1}^K \exp(z_j - c)}$$

By choosing $c = \max_{j \in \{1, \dots, K\}} z_j$:
1. The largest exponent in the vector becomes $z_{\max} - c = 0$.
2. $\exp(0) = 1.0$.
3. All other terms $z_k - c \le 0$, ensuring $\exp(z_k - c) \in (0, 1]$.
4. The sum $\sum_{j=1}^K \exp(z_j - c) \ge 1.0$, which mathematically **prevents division by zero**.
5. Floating-point overflow to $+\infty$ is rendered strictly impossible.

#### The Numerically Stable Cross-Entropy Loss
Computing $\log(p_k)$ directly as $\log(\text{Softmax}(z)_k)$ reintroduces numerical instability when $p_k \to 0$, causing $\log(0) = -\infty$. We compute the log-probabilities directly via the **Log-Sum-Exp** expansion:
$$\log(p_k) = \log\left(\frac{\exp(z_k - c)}{\sum_{j=1}^K \exp(z_j - c)}\right) = (z_k - c) - \log\left(\sum_{j=1}^K \exp(z_j - c)\right)$$

This fused formulation guarantees precision without ever evaluating a zero-argument logarithm.

---

## 3. Real Case Study: One-vs-All Defended, and Measured

Rifkin and Klautau (JMLR 5, 2004) reviewed the multiclass literature and ran carefully controlled experiments, and argued that one-vs-all, with well-tuned regularised binary classifiers such as support vector machines, is as accurate as the fancier schemes (error-correcting codes, all-pairs, single-machine formulations) that other papers had reported beating it. Two things in their argument are worth keeping. First, the base classifiers have to be well tuned: a one-vs-all scheme built on badly regularised binary models loses to a joint model more often than one built on tuned ones. Second, the comparison has to be controlled: each method must get its own tuning, not the other's.

The measurement below follows that discipline on a smaller scale (this is not a replication of their experiments): three real data sets, the same five stratified folds for every method, the scaler refitted inside each training fold, and for the digits a sweep of the regularisation strength $\alpha = 1/C$ for each method. Iris is Fisher's 150 flowers with four measurements; wine is the UCI wine data (178 wines from three cultivars, 13 chemical measurements); digits is the UCI optical recognition set bundled with scikit-learn (1,797 images of 8 by 8 pixels, 10 digits).

![Grouped bars of five-fold cross-validated accuracy on iris, wine and digits for softmax, one-vs-rest and one-vs-one logistic regression with default regularisation. Iris: softmax 0.960, one-vs-rest 0.933, one-vs-one 0.953. Wine: 0.983, 0.983 and 0.989. Digits: 0.969, 0.964 and 0.980. The number inside each bar is how many binary models were fitted per training fold: 1, 3 and 3 for the three-class sets, 1, 10 and 45 for digits.](images/multiclass-accuracy.svg)

What the numbers say, and what they do not:

- At the default regularisation the three methods are within 3 points of each other on every set. One-vs-one is the most accurate on wine and digits and one-vs-rest the least on iris and digits; the differences are a few images or flowers each (digits: 1,797 images, so 0.0050 is nine images), and no significance test was run on them.
- On digits, tuning $\alpha$ helps each method a little and leaves the order unchanged (softmax 0.9694 at $\alpha = 1$, one-vs-rest 0.9644 at $\alpha = 1$, one-vs-one 0.9822 at $\alpha = 0.1$). The sweep picks the best $\alpha$ on the same folds that score it, which flatters all three equally; it is not an unbiased estimate of future accuracy.
- Accuracy is not the whole comparison. At default regularisation the cross-validated log-loss is 0.1079 for softmax and 0.1558 for one-vs-rest on digits (0.1548 against 0.3046 on iris); one-vs-one has no probabilities at all in scikit-learn's implementation. If you use the probabilities, softmax is the better-behaved choice for this model family.

![Two maps of petal length against petal width with the 150 iris flowers. Softmax regression splits the plane into three regions. One-vs-rest gives similar regions, but 40 percent of the plotted area is hatched, where either no class or two classes score above one half.](images/multiclass-regions.svg)

The map above shows why one-vs-rest struggles with iris: versicolor is the middle class, so a single line cannot cut it off from setosa and virginica together, and the hatched bands are where the three binary models cannot agree.

---

## 4. Practical Hands-On Verification Workflows (Python 3.13, NumPy 2.5.5, scikit-learn 1.10)

### Workflow 1: Three Strategies, Three Real Data Sets

```python
"""Workflow 1: softmax, one-vs-rest and one-vs-one on three real data sets, five-fold stratified cross-validation (Python 3.13, scikit-learn 1.10).
Iris (Fisher 1936, 150 flowers, 3 classes), wine (UCI, 178 wines, 3 cultivars) and digits (UCI optical recognition of handwritten digits, 1,797 images of
8 by 8 pixels, 10 classes). Every model sits in a pipeline with a StandardScaler, so the scaler is refitted on each training fold."""
import numpy as np
from sklearn.datasets import load_digits, load_iris, load_wine
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss
from sklearn.model_selection import StratifiedKFold
from sklearn.multiclass import OneVsOneClassifier, OneVsRestClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

SETS = {"iris": load_iris(), "wine": load_wine(), "digits": load_digits()}
MODELS = {
    "softmax (multinomial)": lambda: LogisticRegression(max_iter=5000),
    "one-vs-rest": lambda: OneVsRestClassifier(LogisticRegression(max_iter=5000)),
    "one-vs-one": lambda: OneVsOneClassifier(LogisticRegression(max_iter=5000)),
}
folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)

print(f"{'data set':8} {'method':22} {'classes':>7} {'binary fits':>11} {'accuracy':>9} {'log-loss':>9}")
for name, data in SETS.items():
    X, y = data.data, data.target
    k = len(np.unique(y))
    for label, make in MODELS.items():
        correct, losses, fits = 0, [], 0
        for train, test in folds.split(X, y):
            model = make_pipeline(StandardScaler(), make()).fit(X[train], y[train])
            correct += (model.predict(X[test]) == y[test]).sum()
            if hasattr(model, "predict_proba"):
                losses.append(log_loss(y[test], model.predict_proba(X[test]), labels=np.arange(k)))
            final = model[-1]
            fits = len(getattr(final, "estimators_", [None]))
        loss = f"{np.mean(losses):9.4f}" if losses else f"{'n/a':>9}"
        print(f"{name:8} {label:22} {k:7d} {fits:11d} {correct / len(y):9.4f} {loss}")

# Rifkin and Klautau's claim is about well-tuned base classifiers, so give each method its own best regularisation on the digits (alpha = 1 / C).
print("\ndigits, accuracy by regularisation strength alpha (the same five folds):")
print(f"{'alpha':>8} {'softmax':>9} {'one-vs-rest':>12} {'one-vs-one':>11}")
X, y = SETS["digits"].data, SETS["digits"].target
best = {m: (0.0, None) for m in MODELS}
for alpha in [0.01, 0.1, 1.0, 10.0, 100.0]:
    row = []
    for label, wrap in [("softmax (multinomial)", lambda m: m), ("one-vs-rest", OneVsRestClassifier), ("one-vs-one", OneVsOneClassifier)]:
        correct = 0
        for train, test in folds.split(X, y):
            model = make_pipeline(StandardScaler(), wrap(LogisticRegression(alpha=alpha, max_iter=5000))).fit(X[train], y[train])
            correct += (model.predict(X[test]) == y[test]).sum()
        acc = correct / len(y)
        row.append(acc)
        if acc > best[label][0]:
            best[label] = (acc, alpha)
    print(f"{alpha:8g} {row[0]:9.4f} {row[1]:12.4f} {row[2]:11.4f}")
print("best:", {m: f"{a:.4f} at alpha {al:g}" for m, (a, al) in best.items()})

# The weights of the by-hand example: softmax regression on the two petal measurements of all 150 flowers, almost no penalty (alpha = 0.01).
X, y = SETS["iris"].data[:, 2:4], SETS["iris"].target
soft = LogisticRegression(alpha=0.01, max_iter=10000).fit(X, y)
print("\niris, petal length and width, alpha 0.01: one row of weights and one intercept per class")
for name, w, b in zip(SETS["iris"].target_names, soft.coef_, soft.intercept_):
    print(f"  {name:11} weights {w[0]:7.2f} {w[1]:7.2f}   intercept {b:6.2f}")
print("  flower 106, petals", X[106], "-> logits", (X[106] @ soft.coef_.T + soft.intercept_).round(3), " probabilities", soft.predict_proba(X[106:107]).round(4)[0])
print("  training accuracy", round(soft.score(X, y), 4))
```

Output:

```text
data set method                 classes binary fits  accuracy  log-loss
iris     softmax (multinomial)        3           1    0.9600    0.1548
iris     one-vs-rest                  3           3    0.9333    0.3046
iris     one-vs-one                   3           3    0.9533       n/a
wine     softmax (multinomial)        3           1    0.9831    0.0627
wine     one-vs-rest                  3           3    0.9831    0.0806
wine     one-vs-one                   3           3    0.9888       n/a
digits   softmax (multinomial)       10           1    0.9694    0.1079
digits   one-vs-rest                 10          10    0.9644    0.1558
digits   one-vs-one                  10          45    0.9800       n/a

digits, accuracy by regularisation strength alpha (the same five folds):
   alpha   softmax  one-vs-rest  one-vs-one
    0.01    0.9605       0.9505      0.9805
     0.1    0.9638       0.9577      0.9822
       1    0.9694       0.9644      0.9800
      10    0.9666       0.9583      0.9727
     100    0.9471       0.9393      0.9494
best: {'softmax (multinomial)': '0.9694 at alpha 1', 'one-vs-rest': '0.9644 at alpha 1', 'one-vs-one': '0.9822 at alpha 0.1'}

iris, petal length and width, alpha 0.01: one row of weights and one intercept per class
  setosa      weights   -5.96   -4.25   intercept  25.49
  versicolor  weights    0.25   -2.70   intercept   8.51
  virginica   weights    5.71    6.94   intercept -34.01
  flower 106, petals [4.5 1.7] -> logits [-8.563  5.061  3.502]  probabilities [0.     0.8261 0.1739]
  training accuracy 0.96
```

`OneVsOneClassifier` fits 45 models for 10 classes; with $K = 500$ it would fit 124,750 (Exercise 3). Both wrappers take any binary estimator, which is their purpose; `LogisticRegression` itself handles $K > 2$ jointly with the softmax. (scikit-learn 1.10 spells the regularisation strength `alpha`, equal to the older `1/C`.)

### Workflow 2: Overflow, Score Sums and the Redundant Weights

```python
"""Workflow 2: the numerical and probability facts about softmax and one-vs-rest, measured on the handwritten digits (UCI, 1,797 images, 10 classes), with a
70/30 stratified split (random_state 0). Python 3.13, NumPy 2.5, SciPy, scikit-learn 1.10."""
import warnings

import numpy as np
from scipy.special import expit, log_softmax, softmax
from sklearn.datasets import load_digits
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.multiclass import OneVsRestClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = load_digits(return_X_y=True)
Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.3, stratify=y, random_state=0)
model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=5000)).fit(Xtr, ytr)
scaler, lr = model[0], model[-1]
Z = scaler.transform(Xte) @ lr.coef_.T + lr.intercept_  # the logits of the 540 test images

print("A. one image, every logit shifted by the same amount c (the probabilities should not change)")
z = Z[0]
print(f"   logits of image 0: min {z.min():.2f}, max {z.max():.2f}; true digit {yte[0]}, predicted {z.argmax()}")
print(f"   {'c':>6} {'naive exp(z)/sum':>20} {'subtract the max':>18} {'scipy softmax':>15}")
with warnings.catch_warnings():
    warnings.simplefilter("ignore")
    for c in [0, 100, 700, 710, 1000]:
        e = np.exp(z + c)
        naive = e / e.sum()
        stable = np.exp(z + c - (z + c).max())
        stable = stable / stable.sum()
        n = "NaN x%d" % np.isnan(naive).sum() if np.isnan(naive).any() else "max %.6f" % naive.max()
        print(f"   {c:6d} {n:>20} {'max %.6f' % stable.max():>18} {'max %.6f' % softmax(z + c).max():>15}")
print(f"   exp overflows float64 above {np.log(np.finfo(np.float64).max):.3f}")

print("\nB. the log of a tiny probability")
z = np.array([0.0, -800.0, -900.0])
with warnings.catch_warnings():
    warnings.simplefilter("ignore")
    naive_log = np.log(softmax(z))
print("   logits (0, -800, -900): log(softmax(z)) =", naive_log, "  log_softmax(z) =", log_softmax(z))

print("\nC. one-vs-rest on the same split: do the 10 scores add up to 1?")
ovr = make_pipeline(StandardScaler(), OneVsRestClassifier(LogisticRegression(max_iter=5000))).fit(Xtr, ytr)
raw = np.column_stack([expit(est.decision_function(ovr[0].transform(Xte))) for est in ovr[-1].estimators_])
sums = raw.sum(axis=1)
print(f"   sum of the 10 sigmoid scores per image: min {sums.min():.3f}, mean {sums.mean():.3f}, max {sums.max():.3f}")
print(f"   images where no score reaches 0.5: {(raw.max(axis=1) < 0.5).sum()} of {len(yte)}; where two or more do: {((raw > 0.5).sum(axis=1) >= 2).sum()}")
print(f"   sklearn's predict_proba divides by the sum: its rows add to {ovr.predict_proba(Xte).sum(axis=1).min():.3f} to {ovr.predict_proba(Xte).sum(axis=1).max():.3f}")
print(f"   argmax of the raw scores equals argmax of the divided ones on {(raw.argmax(1) == ovr.predict_proba(Xte).argmax(1)).mean():.1%} of images")
print(f"   accuracy: softmax {model.score(Xte, yte):.4f}, one-vs-rest {ovr.score(Xte, yte):.4f}")

print("\nD. the extra degree of freedom: with an L2 penalty the fitted class weights add up to zero")
print(f"   largest |sum over the 10 classes| of any weight: {np.abs(lr.coef_.sum(axis=0)).max():.2e}; of the 10 intercepts: {abs(lr.intercept_.sum()):.2e}")
print(f"   largest single weight: {np.abs(lr.coef_).max():.3f}")
```

Output:

```text
A. one image, every logit shifted by the same amount c (the probabilities should not change)
   logits of image 0: min -8.75, max 10.36; true digit 1, predicted 1
        c     naive exp(z)/sum   subtract the max   scipy softmax
        0         max 0.952521       max 0.952521    max 0.952521
      100         max 0.952521       max 0.952521    max 0.952521
      700               NaN x1       max 0.952521    max 0.952521
      710               NaN x5       max 0.952521    max 0.952521
     1000              NaN x10       max 0.952521    max 0.952521
   exp overflows float64 above 709.783

B. the log of a tiny probability
   logits (0, -800, -900): log(softmax(z)) = [  0. -inf -inf]   log_softmax(z) = [   0. -800. -900.]

C. one-vs-rest on the same split: do the 10 scores add up to 1?
   sum of the 10 sigmoid scores per image: min 0.056, mean 1.018, max 2.059
   images where no score reaches 0.5: 27 of 540; where two or more do: 20
   sklearn's predict_proba divides by the sum: its rows add to 1.000 to 1.000
   argmax of the raw scores equals argmax of the divided ones on 100.0% of images
   accuracy: softmax 0.9722, one-vs-rest 0.9685

D. the extra degree of freedom: with an L2 penalty the fitted class weights add up to zero
   largest |sum over the 10 classes| of any weight: 5.33e-15; of the 10 intercepts: 5.55e-17
   largest single weight: 1.665
```

![Number of NaN probabilities out of ten against the shift c added to every logit of one digit image. The naive softmax starts returning NaN at c = 699.4, where the largest logit plus c passes 709.78, and all ten are NaN by c = 1000. The stable version has none at any shift.](images/softmax-overflow.svg)

Four things to read in the output:

- Part A: the naive formula and the shifted one agree until $c + z_{\max}$ passes 709.78. The first `NaN` is the entry that overflowed ($\infty / \infty$); once the shift is large enough, the rest underflow to 0 or overflow as well. SciPy's `softmax` is the shifted version, and gave the same answer at every shift.
- Part B: `log(softmax(z))` is $-\infty$ for logits $-800$ and $-900$, though the true log-probabilities are $-800$ and $-900$; `log_softmax` keeps them. A loss computed from the first form is infinite on the examples the model is most wrong about.
- Part C: on 540 held-out digits the ten one-vs-rest scores add up to 0.056 at the lowest and 2.059 at the highest (mean 1.018); 27 images have no score at or above 0.5 and 20 have two or more. scikit-learn's `predict_proba` divides by the sum, so its rows add to 1.000, and the argmax is unchanged (100.0% agreement), because dividing every score by the same positive number cannot reorder them. What the division changes is the probabilities themselves, so do not read them as calibrated posteriors. Accuracy was 0.9722 for softmax and 0.9685 for one-vs-rest, a difference of 2 images out of 540.
- Part D: the fitted weights of the 10 classes add up to zero to within $5 \times 10^{-15}$ for every feature (and the intercepts to $5.6 \times 10^{-17}$). Softmax probabilities do not change if the same vector is added to every class's weights, and the $L_2$ penalty picks the representative with the smallest norm, which has this zero-sum property.

![Histogram of the sum of the ten one-vs-rest sigmoid scores for 540 test digit images. The sums run from 0.06 to 2.06 with mean 1.018, scattered around 1. A vertical line at 1 marks what softmax always gives.](images/ovr-score-sums.svg)

---

## 5. Choosing a Strategy

| If | Use | Because |
| :--- | :--- | :--- |
| Each example has exactly one class and you want probabilities | Softmax (`LogisticRegression`, or a softmax output layer) | one model, scores add to 1, one coupled gradient $p - y$; best log-loss in Workflow 1 |
| An example can have several labels at once (tags, topics) | One sigmoid per label (one-vs-rest style, trained and thresholded separately) | the scores are meant to be independent; softmax would force them to compete |
| You must reuse a binary-only model (many SVM libraries) | One-vs-rest, or one-vs-one when $K$ is small | the wrapper costs $K$ or $K(K-1)/2$ fits |
| $K$ is in the hundreds or more | Softmax or one-vs-rest | one-vs-one needs 124,750 models at $K = 500$ |
| Classes overlap in the middle (an ordered middle class such as iris versicolor) | Softmax, or a model that can bend (Module 08) | one-vs-rest's "middle against the rest" has no straight separator |

---

## 6. Exercises

### Exercise 1: A Softmax Gradient by Hand

For logits $z = (2, 3, 1)$ and true class 1 (the second), compute the probabilities with the subtract-max trick, the gradient $p - y$ and the loss.

<details>
<summary>Show Model Answer</summary>

Subtracting 3 gives $(-1, 0, -2)$ with exponentials $(0.3679,\ 1,\ 0.1353)$ and sum 1.5032, so $p = (0.2447,\ 0.6652,\ 0.0900)$. The gradient is $p - y = (0.2447,\ -0.3348,\ 0.0900)$, which adds to zero, and the loss is $-\log 0.6652 = 0.4076$ (Drills program, exercise 1).

</details>

### Exercise 2: Softmax With Two Classes Is Logistic Regression

Show that for $K = 2$ the probability of class 1 is $\sigma(z_1 - z_0)$, and check it for $z = (0.4, 1.3)$.

<details>
<summary>Show Model Answer</summary>

Divide numerator and denominator of $e^{z_1}/(e^{z_0} + e^{z_1})$ by $e^{z_1}$ to get $1/(1 + e^{-(z_1 - z_0)}) = \sigma(z_1 - z_0)$, a logistic regression with weight $w_1 - w_0$ and intercept $b_1 - b_0$. For $(0.4, 1.3)$ both forms give 0.710950 (Drills program, exercise 2).

</details>

### Exercise 3: How Many Models, How Many Multiply-Adds

An item has $D = 300$ features and there are $K = 500$ classes. How many models do one-vs-rest and one-vs-one train, and how many multiply-adds does scoring one item take with softmax and with one-vs-one?

<details>
<summary>Show Model Answer</summary>

One-vs-rest trains 500 models and one-vs-one $500 \times 499 / 2 = 124{,}750$. Softmax scores one item with $300 \times 500 = 150{,}000$ multiply-adds and one-vs-one with $124{,}750 \times 300 = 37{,}425{,}000$, a ratio of 249.5 (Drills program, exercise 3). One-vs-rest scoring costs the same 150,000 as softmax.

</details>

### Exercise 4: The Redundant Direction

For $x = (1.5, -0.7)$ and class weights $(0.3, -1.1)$, $(-0.4, 0.8)$, $(1.2, 0.1)$, add $(2.5, -1.5)$ to every class's weights. What happens to the probabilities?

<details>
<summary>Show Model Answer</summary>

Nothing: both give $(0.362602,\ 0.033559,\ 0.603839)$ (Drills program, exercise 4). The added term $\psi \cdot x$ is the same for every class, so it cancels in the softmax, exactly like the shift of Section 2.4. That is why an $L_2$ penalty is needed to make the fitted weights unique.

</details>

```python
"""The computed answers to the exercises. Standard library only."""
import math


def softmax(z):
    c = max(z)
    e = [math.exp(v - c) for v in z]
    s = sum(e)
    return [v / s for v in e]


# Exercise 1: three logits, the true class is the second one.
z = [2.0, 3.0, 1.0]
p = softmax(z)
y = [0, 1, 0]
print("exercise 1  p =", [round(v, 4) for v in p], " p - y =", [round(a - b, 4) for a, b in zip(p, y)], " loss =", round(-math.log(p[1]), 4))

# Exercise 2: with two classes, softmax is a sigmoid of the difference of the logits.
z0, z1 = 0.4, 1.3
two = softmax([z0, z1])[1]
sig = 1 / (1 + math.exp(-(z1 - z0)))
print("exercise 2  softmax of (0.4, 1.3) for class 1 =", round(two, 6), " sigmoid(1.3 - 0.4) =", round(sig, 6))

# Exercise 3: how many models, and how many multiply-adds to score one item, for K = 500 classes and D = 300 features.
K, D = 500, 300
ovo = K * (K - 1) // 2
print("exercise 3  one-vs-rest:", K, "models; one-vs-one:", f"{ovo:,}", "models")
print("            multiply-adds per item: softmax", f"{K * D:,}", " one-vs-one", f"{ovo * D:,}", " ratio", round(ovo * D / (K * D), 1))

# Exercise 4: add the same vector to every class's weights (gauge freedom): the probabilities do not move.
x = (1.5, -0.7)
W = [(0.3, -1.1), (-0.4, 0.8), (1.2, 0.1)]
shift = (2.5, -1.5)
a = softmax([w[0] * x[0] + w[1] * x[1] for w in W])
b = softmax([(w[0] + shift[0]) * x[0] + (w[1] + shift[1]) * x[1] for w in W])
print("exercise 4  before", [round(v, 6) for v in a], " after adding", shift, "to every class", [round(v, 6) for v in b])
```

Output:

```text
exercise 1  p = [0.2447, 0.6652, 0.09]  p - y = [0.2447, -0.3348, 0.09]  loss = 0.4076
exercise 2  softmax of (0.4, 1.3) for class 1 = 0.71095  sigmoid(1.3 - 0.4) = 0.71095
exercise 3  one-vs-rest: 500 models; one-vs-one: 124,750 models
            multiply-adds per item: softmax 150,000  one-vs-one 37,425,000  ratio 249.5
exercise 4  before [0.362602, 0.033559, 0.603839]  after adding (2.5, -1.5) to every class [0.362602, 0.033559, 0.603839]
```

### Independent Challenge

Using Workflow 1's `digits` split, find the pair of digits that a one-vs-one model confuses most often, and say whether the confusion shows up in the softmax model as well. Report both confusion counts, and do not claim a difference you did not test on more than one split.

---

## 7. Common Mistakes and Troubleshooting

### Anti-Pattern 1: Exponentiating the Raw Logits

```python
import numpy as np
import scipy.special

# WRONG: exp overflows above 709.78, and inf / inf is NaN
probs = np.exp(z) / np.exp(z).sum(axis=-1, keepdims=True)

# RIGHT: subtract the row maximum first, or call scipy.special.softmax / log_softmax
probs = scipy.special.softmax(z, axis=-1)
```

Symptom: `NaN` probabilities on rows with large inputs, usually after a unit change or a missing scaler.

### Anti-Pattern 2: Dividing One-vs-Rest Scores by Their Sum and Calling Them Probabilities

The division keeps the order of the classes (100.0% argmax agreement in Workflow 2) but the numbers are not calibrated posteriors: they come from $K$ models trained on different 1-versus-rest problems. If you need probabilities, use softmax, or calibrate the scores on held-out data (Module 01.06).

### Anti-Pattern 3: Calling Softmax Before `argmax` on a Latency Path

`exp` is increasing, so `argmax(z)` equals `argmax(softmax(z))`. Skip the softmax when you only need the label, and keep it when you need the probability.

### Anti-Pattern 4: Reading a One-vs-One Model's Votes as Probabilities

`OneVsOneClassifier` has no `predict_proba` (Workflow 1 prints `n/a`). Its `decision_function` is a vote count plus a small confidence term; calibrate it before use.

### Anti-Pattern 5: Comparing Methods With One Method's Tuning

If you tune $\alpha$ for softmax and leave one-vs-rest at the default, you have run the experiment Rifkin and Klautau warn about. Give each method its own tuning on folds that are not the final test.

---

## 8. Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Your service returns NaN probabilities for some requests only. Where do you look first?</strong></summary>

At the logits of those requests. A logit above 709.78 makes a naive softmax overflow; the cause is usually an input in the wrong units or a scaler that was skipped (Program 1, part 3). Fix the pipeline, and also use a shifted softmax so the formula cannot fail by itself.

</details>

<details><summary><strong>Checkpoint 2: One-vs-rest gives scores that add up to 1.4 for one input and 0.3 for another. Is the model broken?</strong></summary>

No: the scores come from separate binary models and nothing forces them to add up to 1 (sums from 0.056 to 2.059 on 540 digits). Treat them as scores. Use softmax if you want a distribution.

</details>

### Checkpoint Quiz

1. Write the softmax and the gradient of the cross-entropy loss with respect to the logits.
2. Why does subtracting the largest logit not change the probabilities, and what does it prevent?
3. For $K = 10$ how many binary models do one-vs-rest and one-vs-one train?
4. In Program 2, why do 47 of the 150 flowers get no one-vs-rest score above 0.5?
5. What does scikit-learn's `OneVsRestClassifier.predict_proba` do to the scores, and does it change which class wins?
6. Why does an $L_2$ penalty make a softmax regression's weights unique?

<details><summary>Answers</summary>

1. $p_k = e^{z_k} / \sum_j e^{z_j}$; $\partial \mathcal{L} / \partial z_j = p_j - y_j$.
2. Multiplying numerator and denominator by $e^{-c}$ leaves each ratio unchanged; with $c = \max z$ no exponent is positive, so nothing overflows and the denominator is at least 1.
3. 10 and 45 (Workflow 1, digits).
4. Versicolor is the middle class; no straight line separates it from setosa and virginica together, and the other two models each claim only their own side, so for many flowers none of the three says yes (Program 2 and the hatched map).
5. It divides the sigmoid scores by their sum so the rows add to 1; the order is unchanged (100.0% agreement), the values are not calibrated.
6. Adding the same vector to every class's weights changes no probability, so without a penalty there is a whole line of equal solutions; the penalty selects the one of smallest norm, whose class weights add to zero (to $5 \times 10^{-15}$ in Workflow 2).

</details>

---

## 9. Interview Practice

> [!interview]
> Your multiclass service occasionally returns `NaN` confidences. What are the likely causes and how do you fix it for good?

<details><summary>What a strong answer covers</summary>

- A logit above about 709.78 overflows `exp` in float64, giving $\infty/\infty$; common triggers are unscaled inputs or a skipped scaler, a unit change, or a corrupted feature.
- Fix both layers: use a shifted softmax (subtract the row maximum) or `log_softmax` and a log-sum-exp loss, and reject non-finite inputs and outputs at the boundary rather than serialising them.
- Measured here: one digit's logits broke at a shift of 699.4 and gave ten `NaN`s at 1,000, while the shifted formula and SciPy's `softmax` gave the same probabilities at every shift.

</details>

> [!interview]
> One-vs-rest, one-vs-one or softmax: how do you choose, and what would you check before believing a benchmark that says one wins?

<details><summary>What a strong answer covers</summary>

- Softmax for mutually exclusive classes with probabilities; one-vs-rest for multi-label or binary-only libraries; one-vs-one only when $K$ is small and each binary fit is expensive (45 fits at $K = 10$, 124,750 at $K = 500$).
- Measured here: accuracies within 3 points of each other on iris, wine and digits, one-vs-one the best on digits (0.9822), softmax the best log-loss (0.1079 against 0.1558).
- Whether each method was tuned separately on folds that were not the final test, and whether the differences are larger than the noise: Rifkin and Klautau's claim is about well-tuned base classifiers.

</details>

> [!interview]
> Derive $\partial \mathcal{L}/\partial z_j = p_j - y_j$ for softmax cross-entropy.

<details><summary>What a strong answer covers</summary>

- $\partial p_k / \partial z_j = p_k(\delta_{kj} - p_j)$ from the quotient rule; multiply by $-y_k/p_k$ and sum over $k$: the $p_k$ cancel, leaving $-y_j + p_j \sum_k y_k = p_j - y_j$ because $y$ is one-hot.
- State the consequences: the gradient adds to zero over the classes, and the loss is linear in the gap for a badly wrong example, which is why softmax cross-entropy trains stably.

</details>

---

## Further Reading and Sources

- [Rifkin and Klautau, "In Defense of One-Vs-All Classification" (JMLR 5, 2004)](https://www.jmlr.org/papers/v5/rifkin04a.html) — the argument that one-vs-all with well-tuned classifiers matches the other schemes.
- [scikit-learn: multiclass and multioutput algorithms](https://scikit-learn.org/stable/modules/multiclass.html) — `OneVsRestClassifier`, `OneVsOneClassifier` and which estimators are natively multiclass.
- [scikit-learn: logistic regression, multinomial case](https://scikit-learn.org/stable/modules/linear_model.html#logistic-regression) — the softmax model of Workflow 1.
- [SciPy: `scipy.special.softmax`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.special.softmax.html) and [`log_softmax`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.special.log_softmax.html) — the stable versions used in Workflow 2.
- [UCI: Optical Recognition of Handwritten Digits](https://archive.ics.uci.edu/dataset/80/optical+recognition+of+handwritten+digits) — the 8 by 8 digits behind scikit-learn's `load_digits`.
- [UCI: Iris](https://archive.ics.uci.edu/dataset/53/iris) — Fisher's flowers, the data of the Build It Up.

## Cheat Sheet

> [!cheatsheet] Multiclass: softmax and one-vs-rest
> ### The moves
> - Softmax: $p_k = e^{z_k - c} / \sum_j e^{z_j - c}$ with $c = \max z$; loss gradient on the logits is $p - y$.
> - `scipy.special.softmax(z, axis=-1)` and `log_softmax(z, axis=-1)`: shifted already.
> - `LogisticRegression(max_iter=...)`: multinomial for $K > 2$; wrap in `OneVsRestClassifier(...)` or `OneVsOneClassifier(...)` for the other two.
> - Label only: `np.argmax(z, axis=-1)` on the logits, no softmax needed.
> - Pipeline: `make_pipeline(StandardScaler(), LogisticRegression(...))`, scaler fitted inside each fold.
>
> ### Decide
> - One class per example, probabilities wanted: softmax.
> - Several labels per example: one sigmoid per label, thresholded separately.
> - Binary-only model: one-vs-rest; one-vs-one only for small $K$.
> - Compare methods only after tuning each one's $\alpha$ on folds that are not the final test.
>
> ### Numbers worth remembering
> - `exp` overflows above 709.783 in float64.
> - A real digit's logits broke at a shift of 699.4: 1 NaN at 700, 5 at 710, 10 at 1,000.
> - One-vs-one models: 3 for $K = 3$, 45 for $K = 10$, 124,750 for $K = 500$.
> - Digits, 5-fold: softmax 0.9694, one-vs-rest 0.9644, one-vs-one 0.9800 (default alpha); log-loss 0.1079 against 0.1558.
> - One-vs-rest scores on 540 digits add up to 0.056 to 2.059; 27 images have no score above 0.5.
>
> ### Traps
> - Naive `exp(z)/sum`: NaN rows after a unit change or a missing scaler.
> - `log(softmax(z))`: -inf for tiny probabilities; use `log_softmax`.
> - One-vs-rest scores are not a distribution; dividing by the sum keeps the order, not the calibration.
> - One-vs-one has no `predict_proba`.
> - Softmax weights are only defined up to a shift; fit with an $L_2$ penalty.
>
> ### Before you ship
> - [ ] Softmax is shifted, and the loss uses log-sum-exp.
> - [ ] Non-finite inputs and outputs are rejected at the service boundary.
> - [ ] Each strategy was tuned separately and compared on the same folds.
> - [ ] Probabilities that matter were checked for calibration on held-out data.

## Next

Continue to **[Module 06: Handling Class Imbalance: Weights, Resampling, and Threshold Tuning](../06-handling-class-imbalance-weights-smote-thresholds/README.md)**, where a class so rare that accuracy stops meaning anything breaks the habits of this module.
