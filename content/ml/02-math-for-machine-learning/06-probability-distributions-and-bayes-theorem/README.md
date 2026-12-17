# Module 06: Probability Distributions, Expectation, and Bayes Theorem

> **Prerequisites:** [Track 02, Module 05: Gradient Descent: Batch, SGD, Momentum, and Adam](../05-gradient-descent-sgd-momentum-and-adam/README.md)  
> **Estimated Time:** 110-130 minutes with the lab and the programs  
> **Target Audience:** Backend engineers and machine learning practitioners who need a working command of conditional probability, Bayes' theorem, expectation algebra and the Gaussian, in order to read a model's output as a probability and to know what a "99% accurate" test really tells them.

> [!TIP]
> **The Golden Rule of Bayesian Reasoning:** A test's accuracy ($P(\text{positive} \mid \text{sick})$) is not the chance that you are sick when it says positive ($P(\text{sick} \mid \text{positive})$). To turn one into the other you need the **base rate**: posterior odds are prior odds times the **likelihood ratio**. When the condition is rare, false alarms from the healthy majority outnumber true detections, however good the test.

---

## Why This Matters

In 1978 Casscells, Schoenberger and Graboys asked 60 people at four Harvard Medical School teaching hospitals (20 house officers, 20 fourth-year students, 20 attending physicians) a short question: a test for a disease that strikes 1 person in 1,000 has a false positive rate of 5%; a person tests positive; what is the chance that they have the disease? (The usual reading is that every sick person tests positive.) The correct answer is about 2%. Only 11 of the 60 gave it (18%), and 27 (45%) answered 95%, the test's accuracy. In 2014 Manrai and colleagues asked 61 doctors, residents and students the same question: 14 (23%) were right and 27 (44%) said 95%. Four decades later the answer had not moved.

The same slip is made by engineers. A fraud model, a spam filter, a security scanner or a medical classifier is described by its sensitivity and specificity, and then deployed on a population where the thing it looks for is rare. This module builds Bayes' theorem from counting, shows it on real tumour measurements at four base rates, and then gives you the distributions and expectation algebra the rest of the track uses.

> The earlier version of this lesson opened with "a multinational financial payments processor" that froze customers' cards after a 99% accurate fraud model was deployed, with dollar amounts and churn figures. No source for that incident exists, so it was removed. The arithmetic it illustrated is real and is below, on real data.

---

## Build It Up: From a 2 x 2 Table to Bayes' Rule

### By Hand: One Test on 569 Tumours

Real data: the Wisconsin breast-cancer data that ships with scikit-learn (569 tumours measured from fine-needle-aspirate images, 212 malignant and 357 benign; Street, Wolberg and Mangasarian, 1993). A "test" here is one measurement and a cut-off: **test A** is "mean concave points of at least 0.05". Counting the tumours gives:

| | Malignant | Benign |
| :--- | ---: | ---: |
| A positive | 193 | 30 |
| A negative | 19 | 327 |

**Pause here.** On paper: (1) the test's **sensitivity** (the share of malignant tumours it flags) and **specificity** (the share of benign ones it clears); (2) among the 223 tumours where A was positive, what share are malignant? (3) Suppose the same test were used to screen people of whom only 1 in 1,000 is sick, keeping the sensitivity and specificity you found. Guess first: is a positive result more like 90%, 50% or 10%?

<details><summary>Check your answer</summary>

(1) Sensitivity 193/212 = **0.910**, specificity 327/357 = **0.916**. (2) 193/223 = **0.865**: in this data, where 37.3% of the tumours are malignant, a positive result is right about 87% of the time. (3) The program below counts it out: at 1 in 1,000 a positive result is right only **0.011** of the time, about 1 in 90. The test did not change; the people tested did.

</details>

### The Slow Way: Count 100,000 People at Each Base Rate

The direct way keeps the sensitivity and specificity and builds a population: 100,000 people, a base rate of sick ones, and a count of who is caught and who is a false alarm. It is slow only in that you must do it again for every base rate. The table it prints is the whole lesson in four rows: the false alarms come from the healthy majority, so they barely change (5,269 to 8,395) while the caught cases fall with the number of sick people.

### One Change at a Time: Odds Times a Likelihood Ratio

The one change is to stop counting people and keep only two numbers. The **likelihood ratio** of a positive result is sensitivity divided by (1 - specificity): how many times more likely a positive is in a sick person than in a healthy one. Then Bayes' rule is a multiplication: **posterior odds = prior odds x likelihood ratio**. A second test can then be applied the same way, by multiplying again, but only if the two tests are independent given the diagnosis. The program ends by checking that on real data, using the real counts of tumours for every pair of results. It uses the standard library only, so you can run it here.

```python
"""Bayes' rule three ways. Real data: the Wisconsin breast-cancer data set that ships with scikit-learn (569 tumours, 212 malignant, 357 benign;
Street, Wolberg and Mangasarian, 1993). A "test" here is one measurement and a cut-off: A = mean concave points of at least 0.05,
B = worst radius of at least 16, C = mean texture of at least 20. The counts below were made from the data; the program uses only these counts."""

# (malignant, benign) among tumours where A was positive, then where A was negative
A_POS, A_NEG = (193, 30), (19, 327)
# (malignant, benign) for every pair of results: key = (A result, other test's result), 1 = positive
AB = {(1, 1): (177, 7), (1, 0): (16, 23), (0, 1): (14, 30), (0, 0): (5, 297)}
AC = {(1, 1): (128, 3), (1, 0): (65, 27), (0, 1): (14, 80), (0, 0): (5, 247)}

print("== by hand: the 2 x 2 table of test A ==")
mal = A_POS[0] + A_NEG[0]
ben = A_POS[1] + A_NEG[1]
sens = A_POS[0] / mal
spec = A_NEG[1] / ben
print(f"malignant {mal}, benign {ben}, share malignant {mal / (mal + ben):.3f}")
print(f"sensitivity P(positive | malignant) = {A_POS[0]}/{mal} = {sens:.3f}")
print(f"specificity P(negative | benign)    = {A_NEG[1]}/{ben} = {spec:.3f}")
print(f"P(malignant | positive) in this data = {A_POS[0]}/{sum(A_POS)} = {A_POS[0] / sum(A_POS):.3f}")

print()
print("== the slow way: 100,000 people at each base rate, counted out ==")
print(f"{'base rate':>10} {'malignant':>10} {'caught':>7} {'benign':>8} {'false alarms':>13} {'P(malignant | positive)':>24}")
for rate in (0.373, 0.05, 0.01, 0.001):
    people = 100_000
    sick = people * rate
    caught = sick * sens
    false_alarms = (people - sick) * (1 - spec)
    print(f"{rate:>10.3f} {sick:>10.0f} {caught:>7.0f} {people - sick:>8.0f} {false_alarms:>13.0f} {caught / (caught + false_alarms):>24.3f}")

print()
print("== one change: odds form, posterior odds = prior odds x likelihood ratio ==")
lr_pos = sens / (1 - spec)
lr_neg = (1 - sens) / spec
print(f"likelihood ratio of a positive A = {lr_pos:.2f}; of a negative A = {lr_neg:.3f}")


def odds(p):
    return p / (1 - p)


def prob(o):
    return o / (1 + o)


prior = 0.001
after_one = prob(odds(prior) * lr_pos)
print(f"base rate {prior}: after one positive A, P(malignant) = {after_one:.4f}")


def pair_counts(table):
    """Sensitivity and specificity of the second test (index 1 of each key), and the real counts when both are positive."""
    m = sum(v[0] for v in table.values())
    b = sum(v[1] for v in table.values())
    s2 = (table[(1, 1)][0] + table[(0, 1)][0]) / m
    sp2 = (table[(1, 0)][1] + table[(0, 0)][1]) / b
    return s2, sp2


for name, table in (("B (worst radius)", AB), ("C (mean texture)", AC)):
    s2, sp2 = pair_counts(table)
    lr2 = s2 / (1 - sp2)
    mal_both, ben_both = table[(1, 1)]
    mal_all = sum(v[0] for v in table.values())
    ben_all = sum(v[1] for v in table.values())
    prior_data = mal_all / (mal_all + ben_all)
    naive = prob(odds(prior_data) * lr_pos * lr2)
    real = mal_both / (mal_both + ben_both)
    print(f"A and {name} both positive, base rate {prior_data:.3f} (the data's own):")
    print(f"  second test alone: sensitivity {s2:.3f}, specificity {sp2:.3f}, likelihood ratio {lr2:.2f}")
    print(f"  multiplying the two ratios says {naive:.4f}; counting the {mal_both + ben_both} tumours where both were positive says {real:.4f}")
    print(f"  product of ratios {lr_pos * lr2:.1f}, real ratio {(mal_both / mal_all) / (ben_both / ben_all):.1f}")
```

Observed output:

```text
== by hand: the 2 x 2 table of test A ==
malignant 212, benign 357, share malignant 0.373
sensitivity P(positive | malignant) = 193/212 = 0.910
specificity P(negative | benign)    = 327/357 = 0.916
P(malignant | positive) in this data = 193/223 = 0.865

== the slow way: 100,000 people at each base rate, counted out ==
 base rate  malignant  caught   benign  false alarms  P(malignant | positive)
     0.373      37300   33957    62700          5269                    0.866
     0.050       5000    4552    95000          7983                    0.363
     0.010       1000     910    99000          8319                    0.099
     0.001        100      91    99900          8395                    0.011

== one change: odds form, posterior odds = prior odds x likelihood ratio ==
likelihood ratio of a positive A = 10.83; of a negative A = 0.098
base rate 0.001: after one positive A, P(malignant) = 0.0107
A and B (worst radius) both positive, base rate 0.373 (the data's own):
  second test alone: sensitivity 0.901, specificity 0.896, likelihood ratio 8.69
  multiplying the two ratios says 0.9824; counting the 184 tumours where both were positive says 0.9620
  product of ratios 94.2, real ratio 42.6
A and C (mean texture) both positive, base rate 0.373 (the data's own):
  second test alone: sensitivity 0.670, specificity 0.768, likelihood ratio 2.88
  multiplying the two ratios says 0.9488; counting the 131 tumours where both were positive says 0.9771
  product of ratios 31.2, real ratio 71.8
```

![Posterior probability of disease after a positive test, against the base rate, with a band for the uncertainty of the test's own numbers](images/posterior-by-base-rate.svg)

![Alerts out of 100,000 people tested at four base rates, split into caught cases and false alarms](images/alerts-by-base-rate.svg)

What the output shows. The likelihood ratio of a positive A is 10.83 and of a negative A is 0.098, so a positive result multiplies the odds by about 11 whatever the base rate. At 1 in 1,000 the odds start at about 1 to 999, and 11 times that is still about 1 to 90. When A and B (worst radius) are both positive, multiplying the two ratios gives a posterior of 0.9824 but counting the 184 tumours where both were positive gives 0.9620: B largely repeats what A already said (large tumours have both high concave points and a large radius), so its ratio is partly double-counted. With A and C (mean texture) the product, 0.9488, is lower than the count, 0.9771. Dependence can push the answer either way; the product rule is a model of the tests, not a law.

![Posterior from multiplying likelihood ratios against the posterior counted in the data](images/naive-vs-counted.svg)

### Try It: Run the Tests Yourself

Three real tests on the 569 tumours: run any of them and choose a result (positive, negative, or not run), then choose the base rate. The bar shows, among 10,000 people tested, how many with exactly this pattern of results are sick and how many are healthy. The posterior is shown two ways: counting the tumours that had this pattern, and multiplying each test's likelihood ratio.

<!-- play: bayes-tests-lab -->

Things to try:

- **A positive, base rate "as in the data":** the posterior is 0.8655. Move the base rate to 0.1% and it drops to 0.0107, with the same test and the same two counts.
- **A positive and B positive** at the data's own rate: the product says 0.9824, the count 0.9620. Then run C instead of B and watch the gap change sign.
- **All three positive:** 117 malignant tumours and no benign one had this pattern, so counting gives certainty. That is the sample being small, not the world being certain: a pattern with zero benign cases still has a nonzero chance of being benign.
- **A negative:** a negative result lowers the posterior, but at a base rate of 37.3% it is still 0.0550. Not all the risk goes away.

---

## 1. Architectural Mental Model

Probability theory provides the formal mathematical language for reasoning about uncertainty. In backend and machine learning systems, we model data generation and inference as a hierarchy of probabilistic operations:

**Step 1: Foundational Probability Space ($\Omega, \mathcal{F}, P$)**

```mermaid
flowchart TD
    SAMPLE["Sample Space Omega<br/>All possible outcomes"] --> EVENT["Event Space F<br/>Valid subsets of Omega"]
    EVENT --> MEASURE["Probability Measure P<br/>Maps events to [0, 1]"]
```

**Step 2: Multivariate Reasoning**

```mermaid
flowchart TD
    MEASURE["Probability Measure P"] --> JOINT["Joint Probability P(X, Y)"]
    JOINT -->|"Sum / Integrate over Y"| MARGINAL["Marginal Probability P(X)"]
    JOINT -->|"Divide by Marginal P(Y)"| COND["Conditional Probability P(X | Y)"]
```

**Step 3: Bayesian Inference Engine**

```mermaid
flowchart LR
    COND["Conditional<br/>P(X | Y)"] --> BAYES["Bayes' Theorem<br/>Inverts Cause<br/>& Effect"]
    BAYES --> PRIOR["Prior P(theta)<br/>Belief before data"]
    BAYES --> LIKE["Likelihood<br/>P(D | theta)<br/>Data evidence"]
    BAYES --> POST["Posterior<br/>P(theta | D)<br/>Updated belief"]
```

### The Three Fundamental Perspectives: Joint, Marginal, Conditional

Consider two random variables: $X$ (the true state: e.g., Fraud vs. Legitimate) and $Y$ (the observable signal: e.g., Model Alert vs. Normal).

```mermaid
flowchart LR
    subgraph Perspectives["The Probability Triumvirate"]
        J["Joint P(X=x, Y=y): What is the chance BOTH happen?"]
        M["Marginal P(X=x): What is the chance X happens, REGARDLESS of Y?"]
        C["Conditional P(X=x | Y=y): Given that Y happened, what is the chance of X?"]
    end
    J -->|"Marginalization: sum_y P(x, y)"| M
    J -->|"Conditioning: P(x, y) / P(y)"| C
```

1. **Joint Probability $P(X, Y)$:** The complete probabilistic description of the universe. It specifies the probability of observing specific values for both variables simultaneously.
2. **Marginal Probability $P(X)$:** The probability of $X$ alone, obtained by "summing out" or "integrating out" (marginalizing) all other variables:
   $$P(X = x) = \sum_{y} P(X = x, Y = y) \qquad \text{or} \qquad p(x) = \int p(x, y) \, \mathrm{d}y$$
3. **Conditional Probability $P(X \mid Y)$:** The updated probability of $X$ given that variable $Y$ has been observed:
   $$P(X = x \mid Y = y) = \frac{P(X = x, Y = y)}{P(Y = y)}$$

### Bayes' Theorem as an Information Inverter

In production systems, forward data generation (the **Likelihood**) is often straightforward to simulate or measure: if a user is fraudulent, what is the chance their transaction generates an alert?
$$P(\text{Alert} \mid \text{Fraud})$$

However, operational engineering requires the inverse query (the **Posterior**): given that an alert just fired in production, what is the probability that the user is actually fraudulent?
$$P(\text{Fraud} \mid \text{Alert})$$

Bayes' theorem is the exact mathematical engine that inverts conditional dependencies by combining the observed likelihood with the prior base rate:

$$\text{Posterior} = \frac{\text{Likelihood} \times \text{Prior}}{\text{Evidence}}$$

---

## 2. Mathematical Foundation & Geometric Intuition

### 2.1 Sample Spaces, Event Algebras, and Kolmogorov Axioms

Modern probability is built upon the **Kolmogorov Axiom System** over a probability space $(\Omega, \mathcal{F}, P)$:
1. **Sample Space $\Omega$:** The set of all possible outcomes $\omega \in \Omega$.
2. **Event Space $\mathcal{F}$:** A $\sigma$-algebra of subsets of $\Omega$ satisfying:
   - $\Omega \in \mathcal{F}$
   - Closed under complementation: $A \in \mathcal{F} \implies A^c \in \mathcal{F}$
   - Closed under countable unions: $A_1, A_2, \dots \in \mathcal{F} \implies \bigcup_{i=1}^\infty A_i \in \mathcal{F}$
3. **Probability Measure $P$:** A function $P: \mathcal{F} \to [0, 1]$ satisfying:
   - **Axiom 1 (Non-negativity):** $P(A) \ge 0$ for all $A \in \mathcal{F}$.
   - **Axiom 2 (Unitarity):** $P(\Omega) = 1$.
   - **Axiom 3 ($\sigma$-Additivity):** For any countable collection of mutually disjoint events $A_1, A_2, \dots$ ($A_i \cap A_j = \emptyset$ for $i \ne j$):
     $$P\left( \bigcup_{i=1}^\infty A_i \right) = \sum_{i=1}^\infty P(A_i)$$

From these three axioms, all foundational properties follow:
- $P(\emptyset) = 0$
- $P(A^c) = 1 - P(A)$
- **Inclusion-Exclusion Principle:** $P(A \cup B) = P(A) + P(B) - P(A \cap B)$
- If $A \subseteq B$, then $P(A) \le P(B)$.

---

### 2.2 Conditional Probability and the Chain Rule

The conditional probability of event $A$ given event $B$ (with $P(B) > 0$) is defined as:
$$P(A \mid B) = \frac{P(A \cap B)}{P(B)}$$

Rearranging yields the **Product Rule**:
$$P(A \cap B) = P(A \mid B) P(B) = P(B \mid A) P(A)$$

#### The General Chain Rule of Probability
For any collection of $n$ events or random variables $X_1, X_2, \dots, X_n$:
$$P(X_1, X_2, \dots, X_n) = P(X_1) \prod_{i=2}^n P(X_i \mid X_1, X_2, \dots, X_{i-1})$$

*Machine Learning Consequence:* This chain rule is the mathematical foundation of **autoregressive generative models** (such as GPT-4, Llama, and Claude), where the probability of a text sequence is factored token by token:
$$P(w_1, w_2, \dots, w_T) = \prod_{t=1}^T P(w_t \mid w_1, \dots, w_{t-1})$$

---

### 2.3 Bayes' Theorem: Derivation and Components

Equating the two forms of the product rule:
$$P(A \cap B) = P(B \mid A) P(A) = P(A \mid B) P(B)$$

Dividing both sides by $P(B)$:

$$P(A \mid B) = \frac{P(B \mid A) P(A)}{P(B)}$$

Using the **Law of Total Probability**, if $\{A_1, A_2, \dots, A_K\}$ forms a partition of $\Omega$ ($\bigcup_{k=1}^K A_k = \Omega$ and $A_i \cap A_j = \emptyset$):
$$P(B) = \sum_{k=1}^K P(B \cap A_k) = \sum_{k=1}^K P(B \mid A_k) P(A_k)$$

Substituting the law of total probability into the denominator:

$$P(A_i \mid B) = \frac{P(B \mid A_i) P(A_i)}{\sum_{k=1}^K P(B \mid A_k) P(A_k)}$$

```mermaid
flowchart LR
    LIKE["Likelihood: P(D | theta)<br/>Compatibility of data<br/>with hypothesis"] --> POST["Posterior: P(theta | D)<br/>Updated belief given data"]
    PRIOR["Prior: P(theta)<br/>Domain knowledge<br/>before seeing data"] --> POST
    EVID["Evidence: P(D)<br/>int P(D | theta') P(theta') dtheta'<br/>(Normalizing constant)"] --> POST
```

- **Prior $P(\theta)$:** Our prior belief about parameter or class $\theta$ before observing current data.
- **Likelihood $P(\mathcal{D} \mid \theta)$:** The probability that the observed dataset $\mathcal{D}$ would be produced under parameter $\theta$.
- **Evidence / Marginal Likelihood $P(\mathcal{D})$:** The total probability of observing the data across all hypotheses. It acts as a normalizing constant ensuring that $\int P(\theta \mid \mathcal{D}) \, \mathrm{d}\theta = 1$.
- **Posterior $P(\theta \mid \mathcal{D})$:** The updated, calibrated probability distribution over $\theta$ after absorbing the evidence.

---

### 2.4 Discrete Probability Distributions in ML

#### 1. The Bernoulli Distribution
Models a single binary outcome $X \in \{0, 1\}$ with success parameter $p \in [0, 1]$:
$$P(X = x) = p^x (1 - p)^{1 - x}, \qquad x \in \{0, 1\}$$
- Expectation: $\mathbb{E}[X] = p$
- Variance: $\text{Var}(X) = p(1 - p)$
- *ML Use Case:* Binary classification targets, logistic regression outputs, dropout masks.

#### 2. The Categorical (Multinoulli) Distribution
Generalizes the Bernoulli to $K$ mutually exclusive categories. Represented as a one-hot vector $\mathbf{x} \in \{0, 1\}^K$ with $\sum_{k=1}^K x_k = 1$ and probability vector $\mathbf{p} = [p_1, \dots, p_K]^\top$ ($\sum_{k=1}^K p_k = 1$):
$$P(\mathbf{X} = \mathbf{x}) = \prod_{k=1}^K p_k^{x_k}$$
- Expectation: $\mathbb{E}[\mathbf{X}] = \mathbf{p}$
- Covariance Matrix: $\text{Cov}(\mathbf{X}) = \text{diag}(\mathbf{p}) - \mathbf{p}\mathbf{p}^\top$
- *ML Use Case:* Multiclass classification outputs (Softmax layer), language model next-token prediction.

#### 3. The Poisson Distribution
Models the number of discrete events $k \in \{0, 1, 2, \dots\}$ occurring in a fixed interval of time or space, given an average rate $\lambda > 0$:
$$P(X = k) = \frac{\lambda^k e^{-\lambda}}{k!}$$
- Expectation: $\mathbb{E}[X] = \lambda$
- Variance: $\text{Var}(X) = \lambda$ (Equidispersion property)
- *ML Use Case:* Server request arrivals, API rate-limiting thresholds, customer call volume forecasting, ride-share booking demand.

---

### 2.5 Continuous Probability Distributions in ML

For a continuous random variable $X$, probabilities over single points are zero ($P(X = x) = 0$). Probabilities are defined over intervals via a **Probability Density Function (PDF)** $p(x) \ge 0$:
$$P(a \le X \le b) = \int_a^b p(x) \, \mathrm{d}x, \qquad \int_{-\infty}^\infty p(x) \, \mathrm{d}x = 1$$

> [!WARNING]
> A probability density $p(x)$ is **not** a probability! Density can exceed $1.0$ (for example, a uniform distribution on $[0, 0.1]$ has density $p(x) = 10$). Only the integral of density over an interval represents a probability.

#### 1. The Continuous Uniform Distribution $\mathcal{U}(a, b)$
$$p(x) = \begin{cases} \frac{1}{b - a} & \text{if } a \le x \le b \\ 0 & \text{otherwise} \end{cases}$$
- Expectation: $\mathbb{E}[X] = \frac{a + b}{2}$
- Variance: $\text{Var}(X) = \frac{(b - a)^2}{12}$
- *ML Use Case:* Hyperparameter random search, Glorot/Xavier uniform weight initialization.

#### 2. The Univariate Gaussian (Normal) Distribution $\mathcal{N}(\mu, \sigma^2)$
$$p(x) = \frac{1}{\sqrt{2\pi \sigma^2}} \exp\left( -\frac{(x - \mu)^2}{2\sigma^2} \right)$$
- Expectation: $\mathbb{E}[X] = \mu$
- Variance: $\text{Var}(X) = \sigma^2$
- **The Empirical Rule (68-95-99.7):**
  - $\mu \pm 1\sigma$ covers $68.27\%$ of probability mass.
  - $\mu \pm 2\sigma$ covers $95.45\%$ of probability mass.
  - $\mu \pm 3\sigma$ covers $99.73\%$ of probability mass.

---

### 2.6 The Multivariate Normal Distribution and Covariance Geometry

Let $\mathbf{X} \in \mathbb{R}^d$ be a random vector. The **Multivariate Gaussian Distribution** $\mathcal{N}(\boldsymbol{\mu}, \Sigma)$ has PDF:

$$p(\mathbf{x}) = \frac{1}{(2\pi)^{d/2} |\Sigma|^{1/2}} \exp\left( -\frac{1}{2} (\mathbf{x} - \boldsymbol{\mu})^\top \Sigma^{-1} (\mathbf{x} - \boldsymbol{\mu}) \right)$$
where $\boldsymbol{\mu} \in \mathbb{R}^d$ is the mean vector and $\Sigma \in \mathbb{R}^{d \times d}$ is the symmetric positive-definite **Covariance Matrix**:

$$\Sigma = \mathbb{E}[(\mathbf{X} - \boldsymbol{\mu})(\mathbf{X} - \boldsymbol{\mu})^\top] = \begin{bmatrix}
\text{Var}(X_1) & \text{Cov}(X_1, X_2) & \dots & \text{Cov}(X_1, X_d) \\
\text{Cov}(X_2, X_1) & \text{Var}(X_2) & \dots & \text{Cov}(X_2, X_d) \\
\vdots & \vdots & \ddots & \vdots \\
\text{Cov}(X_d, X_1) & \text{Cov}(X_d, X_2) & \dots & \text{Var}(X_d)
\end{bmatrix}$$

#### Geometric Meaning of Mahalanobis Distance
The quadratic form in the exponent is the squared **Mahalanobis Distance**:
$$D_M^2(\mathbf{x}, \boldsymbol{\mu}) = (\mathbf{x} - \boldsymbol{\mu})^\top \Sigma^{-1} (\mathbf{x} - \boldsymbol{\mu})$$

Contour surfaces of constant probability density satisfy:
$$\{\mathbf{x} \in \mathbb{R}^d \mid (\mathbf{x} - \boldsymbol{\mu})^\top \Sigma^{-1} (\mathbf{x} - \boldsymbol{\mu}) = c^2\}$$

These level sets are **hyper-ellipsoids** centered at $\boldsymbol{\mu}$.
Decomposing $\Sigma = Q \Lambda Q^\top$, where $Q = [\mathbf{v}_1, \dots, \mathbf{v}_d]$ are orthonormal eigenvectors and $\Lambda = \text{diag}(\lambda_1, \dots, \lambda_d)$:
- The **principal axes** of the ellipsoid point in the directions of the eigenvectors $\mathbf{v}_i$.
- The **semi-axis lengths** of the $c$-sigma confidence ellipsoid are equal to $c \sqrt{\lambda_i}$.
- For a $d$-dimensional Gaussian, the squared Mahalanobis distance follows a **Chi-Square distribution** with $d$ degrees of freedom:
  $$D_M^2(\mathbf{X}, \boldsymbol{\mu}) \sim \chi^2(d)$$

```
                     Multivariate Gaussian Geometry (d = 2)
                     
              x2 ^                   /-----------\  (c = 2 contour)
                 |                 /      ^       \
                 |               /        | v2     \
                 |              |         |         |
                 |              |    <----+---->    |  <-- Principal axis v1
                 |              |         mu        |      Semi-axis = c * sqrt(lambda1)
                 |               \                 /
                 |                 \-------------/
                 +---------------------------------------------> x1
```

---

### 2.7 Expectation, Variance, and Covariance Algebra

#### Linearity of Expectation (Always True)
For any two random variables $X$ and $Y$ (regardless of whether they are independent, correlated, or non-linearly dependent) and constants $a, b, c \in \mathbb{R}$:
$$\mathbb{E}[aX + bY + c] = a\mathbb{E}[X] + b\mathbb{E}[Y] + c$$

#### Variance Algebra
$$\text{Var}(X) = \mathbb{E}[(X - \mathbb{E}[X])^2] = \mathbb{E}[X^2] - (\mathbb{E}[X])^2$$
$$\text{Var}(aX + c) = a^2 \text{Var}(X)$$

For a sum of two variables:
$$\text{Var}(X + Y) = \text{Var}(X) + \text{Var}(Y) + 2\text{Cov}(X, Y)$$

#### Covariance and Pearson Correlation
$$\text{Cov}(X, Y) = \mathbb{E}[(X - \mathbb{E}[X])(Y - \mathbb{E}[Y])] = \mathbb{E}[XY] - \mathbb{E}[X]\mathbb{E}[Y]$$

The normalized **Pearson Correlation Coefficient** $\rho_{XY} \in [-1, 1]$:
$$\rho_{XY} = \frac{\text{Cov}(X, Y)}{\sigma_X \sigma_Y} = \frac{\text{Cov}(X, Y)}{\sqrt{\text{Var}(X)\text{Var}(Y)}}$$

---

### 2.8 Independence vs. Zero Correlation

Two random variables are **statistically independent** ($X \perp Y$) if and only if their joint distribution factors into the product of marginals:
$$P(X \in A, Y \in B) = P(X \in A) P(Y \in B) \qquad \forall A, B$$
or equivalently, $p(x, y) = p(x) p(y)$.

#### Theorem: Independence Implies Uncorrelatedness
If $X$ and $Y$ are independent:
$$\mathbb{E}[XY] = \iint xy \, p(x, y) \, \mathrm{d}x \mathrm{d}y = \int x p(x) \, \mathrm{d}x \int y p(y) \, \mathrm{d}y = \mathbb{E}[X] \mathbb{E}[Y]$$
Therefore:
$$\text{Cov}(X, Y) = \mathbb{E}[XY] - \mathbb{E}[X]\mathbb{E}[Y] = \mathbb{E}[X]\mathbb{E}[Y] - \mathbb{E}[X]\mathbb{E}[Y] = 0$$

#### The Counterexample: Zero Correlation Does NOT Imply Independence!
Correlation measures only **linear** dependency. Two variables can have a zero correlation coefficient while having a deterministic non-linear relationship.

**Rigorous Counterexample:**
Let $X \sim \mathcal{U}(-1, 1)$, and let $Y = X^2$.
- Because the PDF of $X$ is symmetric around zero:
  $$\mathbb{E}[X] = 0$$
  $$\mathbb{E}[XY] = \mathbb{E}[X \cdot X^2] = \mathbb{E}[X^3] = \int_{-1}^1 x^3 \left(\frac{1}{2}\right) \mathrm{d}x = \left[ \frac{x^4}{8} \right]_{-1}^1 = \frac{1}{8} - \frac{1}{8} = 0$$
- Thus, the covariance is:
  $$\text{Cov}(X, Y) = \mathbb{E}[XY] - \mathbb{E}[X]\mathbb{E}[Y] = 0 - (0 \cdot \mathbb{E}[Y]) = 0$$
  The correlation coefficient is **identically zero** ($\rho_{XY} = 0$).

However, $X$ and $Y$ are completely dependent: if you know $X = 0.5$, $Y$ is guaranteed to be $0.25$ with probability $1.0$!

> [!IMPORTANT]
> The single exception to this rule is the **Joint Multivariate Normal Distribution**: if two random variables are *jointly* Gaussian and $\text{Cov}(X, Y) = 0$, then and only then are they strictly independent ($X \perp Y$).

---

## 3. Real Case Study: Doctors, a 1-in-1,000 Disease and a 5% False Positive Rate

The study that opened this lesson is the clearest real case of the base rate fallacy, because the arithmetic is small enough to do in your head and the errors were still common.

**What was asked and what happened.** Casscells, Schoenberger and Graboys (New England Journal of Medicine, 1978) gave 60 people at four Harvard teaching hospitals the question quoted at the top. 11 (18%) answered 2%; 27 (45%) answered 95%. Manrai, Bhatia, Strymish, Kohane and Jain (JAMA Internal Medicine, 2014) repeated it with 61 people: 14 (23%) correct, 27 (44%) said 95%. They counted "2%", "1.96%" and "under 2%" as correct. The figures above are from the 2014 paper, which reports both studies.

**The arithmetic.** Out of 1,000 people, 1 is sick and tests positive; of the 999 healthy people, 5% (about 50) also test positive. A positive result is therefore one of about 51 positives, of which 1 is sick: 1/51, 1.96%. The program in Workflow 1 prints exactly this (0.0196, with 1 sick and 50.0 healthy among the positives).

**What to take from it.**

- Counting people ("1 sick and 50 healthy") is easier to get right than multiplying percentages. When you must explain a result to someone, say it in counts.
- Knowing sensitivity and specificity is not enough: the base rate belongs in the same sentence. A model card that reports recall and false positive rate and not the population it will see is incomplete.
- The result is a property of the population, not of the test. The same test, used where the condition is common (the tumour data, 37.3%), is right 87% of the time; where it is rare, 1%.

---

## 4. Practical Hands-On Verification Workflows (Python 3.13, NumPy 2.5, SciPy, scikit-learn 1.10)

These run locally with the real libraries; the lesson shows the captured output.

### Workflow 1: The 1978 Question, Then the Same Arithmetic With Uncertainty

The first lines recompute the Harvard question. The rest takes test A, builds exact 95% intervals (Clopper-Pearson) for its sensitivity and specificity from the counts 193/212 and 327/357, and carries them through Bayes' rule to see how far the posterior can move. Then it does the same by simulation: draw the two rates from their Beta posteriors and look at the spread of the answer at a base rate of 0.001.

```python
"""Workflow 1: the question doctors were asked in 1978, then the same arithmetic on real tumour measurements, with the uncertainty of the
test's own sensitivity and specificity carried through to the answer."""
import numpy as np
from scipy.stats import beta
from sklearn.datasets import load_breast_cancer

# Casscells, Schoenberger and Graboys (1978): prevalence 1 in 1,000, false positive rate 5%, and (the usual reading) every sick person tests positive
prev, fpr, sens = 0.001, 0.05, 1.0
print("== the 1978 question ==")
print(f"P(sick | positive) = {sens * prev / (sens * prev + fpr * (1 - prev)):.4f}")
print(f"per 1,000 people: {1000 * prev * sens:.0f} sick and positive, {1000 * (1 - prev) * fpr:.1f} healthy and positive")

data = load_breast_cancer()
X, y = data.data, (data.target == 0).astype(int)
names = list(data.feature_names)
test = X[:, names.index("mean concave points")] >= 0.05
tp, fn = int((test & (y == 1)).sum()), int((~test & (y == 1)).sum())
tn, fp = int((~test & (y == 0)).sum()), int((test & (y == 0)).sum())
print()
print("== test A on the 569 tumours ==")
print(f"tp {tp}, fn {fn}, tn {tn}, fp {fp}")


def clopper_pearson(k, n, level=0.95):
    a = (1 - level) / 2
    lo = 0.0 if k == 0 else beta.ppf(a, k, n - k + 1)
    hi = 1.0 if k == n else beta.ppf(1 - a, k + 1, n - k)
    return lo, hi


s_lo, s_hi = clopper_pearson(tp, tp + fn)
c_lo, c_hi = clopper_pearson(tn, tn + fp)
s, c = tp / (tp + fn), tn / (tn + fp)
print(f"sensitivity {s:.3f} (95% interval {s_lo:.3f} to {s_hi:.3f}); specificity {c:.3f} (95% interval {c_lo:.3f} to {c_hi:.3f})")


def ppv(base, se, sp):
    return se * base / (se * base + (1 - sp) * (1 - base))


print()
print(f"{'base rate':>10} {'posterior':>10} {'worst case':>11} {'best case':>10}")
for base in (0.373, 0.05, 0.01, 0.001):
    print(f"{base:>10.3f} {ppv(base, s, c):>10.4f} {ppv(base, s_lo, c_lo):>11.4f} {ppv(base, s_hi, c_hi):>10.4f}")

# the same answer by simulation: draw sensitivity and specificity from their Beta posteriors (uniform prior)
rng = np.random.default_rng(0)
se_draw = rng.beta(tp + 1, fn + 1, 20_000)
sp_draw = rng.beta(tn + 1, fp + 1, 20_000)
post = ppv(0.001, se_draw, sp_draw)
print()
print(f"base rate 0.001, 20,000 draws: median {np.median(post):.4f}, 2.5% to 97.5% = {np.percentile(post, 2.5):.4f} to {np.percentile(post, 97.5):.4f}")
```

Observed output:

```text
== the 1978 question ==
P(sick | positive) = 0.0196
per 1,000 people: 1 sick and positive, 50.0 healthy and positive

== test A on the 569 tumours ==
tp 193, fn 19, tn 327, fp 30
sensitivity 0.910 (95% interval 0.864 to 0.945); specificity 0.916 (95% interval 0.882 to 0.943)

 base rate  posterior  worst case  best case
     0.373     0.8657      0.8135     0.9074
     0.050     0.3631      0.2784     0.4642
     0.010     0.0986      0.0689     0.1426
     0.001     0.0107      0.0073     0.0162

base rate 0.001, 20,000 draws: median 0.0105, 2.5% to 97.5% = 0.0076 to 0.0151
```

The sensitivity is 0.910 (interval 0.864 to 0.945) and the specificity 0.916 (0.882 to 0.943). At a base rate of 0.001, the posterior is 0.0107, and within the intervals it can be anywhere from 0.0073 to 0.0162; the simulation gives a 95% range of 0.0076 to 0.0151. The conclusion (a positive result is still about 1 in 100) does not depend on which end is true. At the data's own rate the posterior, 0.8657, is better known (0.8135 to 0.9074), because the sick are common and sensitivity and specificity matter less there.

### Workflow 2: Sequential Beta-Binomial Updating and the Multivariate Gaussian

This is the pure NumPy program of the earlier version of this lesson, run again. Part 1 updates a Beta prior as batches of Bernoulli trials arrive and compares it with the maximum-likelihood rate. Part 2 samples a correlated Gaussian through a Cholesky factor and checks the share inside 1, 2 and 3 "sigma" Mahalanobis ellipses against the chi-square value. The earlier version printed a different "verified" output that this code does not reproduce (its random draws, and the sign of an eigenvector, differ); the output below is the real one. An eigenvector's sign is arbitrary, so the angle is now taken modulo 180 degrees.

```python
"""Sequential Bayesian Conjugate Updating and Multivariate Gaussian Geometry.

Pure NumPy implementation covering:
1. Beta-Binomial sequential updating with prior-vs-likelihood evolution.
2. Multivariate Gaussian generation via Cholesky decomposition.
3. Mahalanobis distance ellipsoid probability coverage verification.
"""

from typing import List, Tuple
import numpy as np


class BetaBinomialBayesianUpdater:
    """Sequential Bayesian learning of binary event probability theta."""

    def __init__(self, prior_alpha: float = 2.0, prior_beta: float = 5.0):
        self.alpha = float(prior_alpha)
        self.beta = float(prior_beta)
        self.total_trials = 0
        self.total_successes = 0

    @property
    def posterior_mean(self) -> float:
        """E[theta | D] = alpha / (alpha + beta)."""
        return self.alpha / (self.alpha + self.beta)

    @property
    def posterior_std(self) -> float:
        """Standard deviation of Beta(alpha, beta)."""
        var = (self.alpha * self.beta) / (
            ((self.alpha + self.beta) ** 2) * (self.alpha + self.beta + 1.0)
        )
        return float(np.sqrt(var))

    def update(self, successes: int, trials: int) -> None:
        """Conjugate update: alpha_new = alpha + k, beta_new = beta + (n - k)."""
        self.alpha += successes
        self.beta += trials - successes
        self.total_trials += trials
        self.total_successes += successes


class MultivariateGaussianEngine:
    """Multivariate Normal sampling and Mahalanobis contour analysis."""

    def __init__(self, mean: np.ndarray, cov: np.ndarray):
        self.mean = np.asarray(mean, dtype=np.float64)
        self.cov = np.asarray(cov, dtype=np.float64)

        # Spectral decomposition of Covariance Matrix
        self.eigvals, self.eigvecs = np.linalg.eigh(self.cov)
        if np.any(self.eigvals <= 0):
            raise ValueError(
                "Covariance matrix must be strictly positive definite!"
            )

        # Cholesky factor L such that L @ L.T = Sigma
        self.L = np.linalg.cholesky(self.cov)
        self.cov_inv = np.linalg.inv(self.cov)

    def sample(self, num_samples: int, seed: int = 42) -> np.ndarray:
        """Generate samples: X = mu + Z @ L.T, where Z ~ N(0, I)."""
        rng = np.random.default_rng(seed)
        d = len(self.mean)
        Z = rng.standard_normal((num_samples, d))
        return self.mean + Z @ self.L.T

    def mahalanobis_squared(self, X: np.ndarray) -> np.ndarray:
        """Vectorized squared Mahalanobis distance: (x - mu)^T Sigma^-1 (x - mu)."""
        diff = X - self.mean
        return np.sum((diff @ self.cov_inv) * diff, axis=1)


if __name__ == "__main__":
    print("=" * 80)
    print("PART 1: SEQUENTIAL BAYESIAN BETA-BINOMIAL UPDATING")
    print("=" * 80)

    # True underlying parameter we seek to estimate
    TRUE_THETA = 0.65
    print(f"True Underlying Success Rate (theta): {TRUE_THETA:.2f}")

    updater = BetaBinomialBayesianUpdater(prior_alpha=2.0, prior_beta=5.0)
    print(f"Initial Prior: Beta(alpha={updater.alpha:.1f}, beta={updater.beta:.1f})")
    print(
        f"Prior Expectation: {updater.posterior_mean:.4f} +/- {updater.posterior_std:.4f}"
    )

    rng = np.random.default_rng(42)
    stream_checkpoints = [5, 20, 50, 200, 1000]
    total_generated = 0

    print("\nStreaming Observation Milestones:")
    print("-" * 75)
    print(
        f"{'Milestone':<12} | {'New Hits':<10} | {'Cumul Hits':<12} | {'MLE Rate':<10} | {'Bayes Post':<12} | {'Post Std':<10}"
    )
    print("-" * 75)

    for n in stream_checkpoints:
        batch_size = n - total_generated
        new_successes = int(rng.binomial(batch_size, TRUE_THETA))
        updater.update(new_successes, batch_size)
        total_generated = n

        mle = updater.total_successes / updater.total_trials
        print(
            f"After {n:4d} trials | {new_successes:<10d} | {updater.total_successes:<12d} | "
            f"{mle:<10.4f} | {updater.posterior_mean:<12.4f} | {updater.posterior_std:<10.4f}"
        )

    print("\n" + "=" * 80)
    print("PART 2: MULTIVARIATE GAUSSIAN SAMPLING & GEOMETRY")
    print("=" * 80)

    # 2D Gaussian parameters
    mu = np.array([2.0, 5.0])
    Sigma = np.array([[4.0, 2.5], [2.5, 3.0]])

    engine = MultivariateGaussianEngine(mean=mu, cov=Sigma)
    theoretical_corr = Sigma[0, 1] / np.sqrt(Sigma[0, 0] * Sigma[1, 1])

    # Compute orientation of principal axis
    # An eigenvector's sign is arbitrary, so the angle is taken modulo 180 degrees
    angle_deg = np.degrees(
        np.arctan2(engine.eigvecs[1, 1], engine.eigvecs[0, 1])
    ) % 180

    print(f"Theoretical Mean Vector   : {mu}")
    print(f"Theoretical Covariance    :\n{Sigma}")
    print(f"Eigenvalues (Curvature)   : {engine.eigvals}")
    print(f"Principal Axis Direction  : {engine.eigvecs[:, 1]}")
    print(f"Ellipse Orientation Angle : {angle_deg:.2f} degrees")
    print(f"Theoretical Pearson Corr  : {theoretical_corr:.4f}")

    # Draw 100,000 Monte Carlo samples
    NUM_SAMPLES = 100000
    samples = engine.sample(NUM_SAMPLES, seed=42)

    sample_mean = np.mean(samples, axis=0)
    sample_cov = np.cov(samples, rowvar=False)
    sample_corr = sample_cov[0, 1] / np.sqrt(sample_cov[0, 0] * sample_cov[1, 1])

    print(f"\nMonte Carlo Verification (N = {NUM_SAMPLES:,} samples):")
    print(
        f"  Sample Mean Vector      : [{sample_mean[0]:.4f}, {sample_mean[1]:.4f}]"
    )
    print(f"  Sample Covariance Matrix:\n{sample_cov}")
    print(f"  Sample Pearson Corr     : {sample_corr:.4f}")

    # Evaluate Mahalanobis Distance Coverage against 2D Chi-Square CDF:
    # P(Chi^2(2) <= c^2) = 1 - exp(-c^2 / 2)
    d2 = engine.mahalanobis_squared(samples)

    cov_1sigma = float(np.mean(d2 <= 1.0))
    cov_2sigma = float(np.mean(d2 <= 4.0))
    cov_3sigma = float(np.mean(d2 <= 9.0))

    theo_1sigma = 1.0 - np.exp(-1.0 / 2.0)  # ~39.35%
    theo_2sigma = 1.0 - np.exp(-4.0 / 2.0)  # ~86.47%
    theo_3sigma = 1.0 - np.exp(-9.0 / 2.0)  # ~98.89%

    print("\nConfidence Ellipsoid Probability Coverage:")
    print(
        f"  1-Sigma (d^2 <= 1): Observed = {cov_1sigma*100:.2f}% | Theoretical = {theo_1sigma*100:.2f}%"
    )
    print(
        f"  2-Sigma (d^2 <= 4): Observed = {cov_2sigma*100:.2f}% | Theoretical = {theo_2sigma*100:.2f}%"
    )
    print(
        f"  3-Sigma (d^2 <= 9): Observed = {cov_3sigma*100:.2f}% | Theoretical = {theo_3sigma*100:.2f}%"
    )
```

Observed output:

```text
================================================================================
PART 1: SEQUENTIAL BAYESIAN BETA-BINOMIAL UPDATING
================================================================================
True Underlying Success Rate (theta): 0.65
Initial Prior: Beta(alpha=2.0, beta=5.0)
Prior Expectation: 0.2857 +/- 0.1597

Streaming Observation Milestones:
---------------------------------------------------------------------------
Milestone    | New Hits   | Cumul Hits   | MLE Rate   | Bayes Post   | Post Std  
---------------------------------------------------------------------------
After    5 trials | 2          | 2            | 0.4000     | 0.3333       | 0.1307    
After   20 trials | 10         | 12           | 0.6000     | 0.5185       | 0.0944    
After   50 trials | 17         | 29           | 0.5800     | 0.5439       | 0.0654    
After  200 trials | 96         | 125          | 0.6250     | 0.6135       | 0.0338    
After 1000 trials | 492        | 617          | 0.6170     | 0.6147       | 0.0153    

================================================================================
PART 2: MULTIVARIATE GAUSSIAN SAMPLING & GEOMETRY
================================================================================
Theoretical Mean Vector   : [2. 5.]
Theoretical Covariance    :
[[4.  2.5]
 [2.5 3. ]]
Eigenvalues (Curvature)   : [0.95049024 6.04950976]
Principal Axis Direction  : [-0.77334214 -0.63398891]
Ellipse Orientation Angle : 39.35 degrees
Theoretical Pearson Corr  : 0.7217

Monte Carlo Verification (N = 100,000 samples):
  Sample Mean Vector      : [1.9956, 4.9981]
  Sample Covariance Matrix:
[[3.98991151 2.48891712]
 [2.48891712 3.00958436]]
  Sample Pearson Corr     : 0.7182

Confidence Ellipsoid Probability Coverage:
  1-Sigma (d^2 <= 1): Observed = 39.27% | Theoretical = 39.35%
  2-Sigma (d^2 <= 4): Observed = 86.27% | Theoretical = 86.47%
  3-Sigma (d^2 <= 9): Observed = 98.89% | Theoretical = 98.89%
```

Part 1: the prior Beta(2, 5) has mean 0.2857. After 5 trials with 2 hits the posterior mean is 0.3333 against a maximum-likelihood rate of 0.4000, and after 1,000 trials (617 hits) the two are 0.6147 and 0.6170: the prior's pull fades as data arrives. Part 2: the share of 100,000 samples inside the 2-sigma ellipse is 86.27% against the theoretical 86.47%.

### Workflow 3: Zero Correlation Is Not Independence

A deterministic relation, y = x squared, has a correlation of about zero with x; mutual information, which sees any dependence, does not.

```python
"""Zero correlation is not independence: y = x squared is fully determined by x, yet its Pearson correlation with x is about zero."""
import numpy as np
from sklearn.feature_selection import mutual_info_regression

rng = np.random.default_rng(0)
x = rng.uniform(-1, 1, size=10_000)
y = x ** 2
print(f"Pearson correlation of x and x^2: {np.corrcoef(x, y)[0, 1]:.4f}")
print(f"mutual information (nats): {mutual_info_regression(x.reshape(-1, 1), y, random_state=0)[0]:.4f}")
z = rng.uniform(-1, 1, size=10_000)
print(f"mutual information with an unrelated column: {mutual_info_regression(x.reshape(-1, 1), z, random_state=0)[0]:.4f}")
```

Observed output:

```text
Pearson correlation of x and x^2: -0.0098
mutual information (nats): 6.5746
mutual information with an unrelated column: 0.0030
```

The Pearson correlation of x and x squared is -0.0098, while the mutual information estimate is 6.5746 nats against 0.0030 for an unrelated column. The size of the first number is a property of the nearest-neighbour estimator on a perfectly deterministic relation, not a meaningful quantity; what matters is that it is far above the value for the unrelated column.

---

## 5. Exercises and Independent Challenge

### Practical Exercises

All use the tumour counts of the first program (tests A, B, C; 212 malignant, 357 benign). The program below the answers computes them.

1. A negative result on test A: what is the chance the tumour is malignant at base rates of 37.3%, 5% and 0.1%?
2. At what base rate does one positive A give a posterior of exactly 50%?
3. A positive and B negative, at a base rate of 5%: what is the posterior, and how many tumours is it based on?
4. All three tests positive: why is the counted posterior 1, and what would you do about it?
5. A spam filter catches 98% of spam and wrongly flags 1% of good mail. Spam is 2% of the mail. What share of flagged mail is spam?

<details><summary>Answers</summary>

1. 0.05501 at 37.3%, 0.00512 at 5% and 0.00010 at 0.1%. A negative result removes most of the risk but at 37.3% not all of it.
2. The likelihood ratio is 10.83, so the base rate where the posterior odds are 1 to 1 is 1/(1 + 10.83) = **0.0845**: below about 8.5%, a positive A is more likely wrong than right.
3. 16 malignant and 23 benign tumours had this pattern; the posterior is **0.0581**. Only 39 tumours stand behind the number.
4. 117 malignant and 0 benign tumours had this pattern, so the ratio is infinite. A sample of 357 benign tumours does not prove none can look like this. Adding half a tumour to each count gives a ratio of 395.0 and, at a base rate of 0.001, a posterior of 0.2833: far from certain.
5. Per 1,000 messages: 20 spam, 19.6 caught; 980 good, 9.8 wrongly flagged. Flagged mail is spam with probability 19.6/(19.6 + 9.8) = **0.667**, from 0.98 x 0.02 / (0.98 x 0.02 + 0.01 x 0.98).

</details>

```python
"""Answers to the exercises, computed from the counts of the lesson (Wisconsin breast-cancer data, tests A, B, C as in the first program)."""
MAL, BEN = 212, 357
CELLS = {"111": (117, 0), "110": (60, 7), "101": (11, 3), "100": (5, 20), "011": (10, 6), "010": (4, 24), "001": (4, 74), "000": (1, 223)}


def match(pattern):
    """pattern like '1?0': a 1 or 0 must match, ? means that test was not run. Returns (malignant, benign)."""
    m = b = 0
    for key, (cm, cb) in CELLS.items():
        if all(p == "?" or p == k for p, k in zip(pattern, key)):
            m += cm
            b += cb
    return m, b


def posterior(pattern, rate):
    m, b = match(pattern)
    odds = rate / (1 - rate) * (m / MAL) / (b / BEN)
    return odds / (1 + odds)


print("Exercise 1: P(malignant | A negative)")
for rate in (0.373, 0.05, 0.001):
    print(f"  base rate {rate}: {posterior('0??', rate):.5f}")

print("Exercise 2: base rate at which one positive A gives a 50% posterior")
m, b = match("1??")
lr = (m / MAL) / (b / BEN)
print(f"  likelihood ratio {lr:.2f}, so prior odds 1/{lr:.2f}, base rate {1 / (1 + lr):.4f}")

print("Exercise 3: A positive and B negative, at base rate 0.05")
m, b = match("10?")
print(f"  {m} malignant and {b} benign tumours had this pattern; posterior {posterior('10?', 0.05):.4f}")

print("Exercise 4: all three positive")
m, b = match("111")
print(f"  {m} malignant, {b} benign; counted ratio is infinite, so the counted posterior is 1.0000 at any base rate")
smoothed = ((m + 0.5) / (MAL + 1)) / ((b + 0.5) / (BEN + 1))
odds = 0.001 / 0.999 * smoothed
print(f"  adding half a tumour to each count gives a ratio of {smoothed:.1f}, and at base rate 0.001 a posterior of {odds / (1 + odds):.4f}")

print("Exercise 5: spam filter, 98% caught, 1% of good mail flagged, 2% of mail is spam")
spam, good = 1000 * 0.02, 1000 * 0.98
caught, wrong = spam * 0.98, good * 0.01
print(f"  per 1,000 messages: {caught:.1f} spam caught, {wrong:.1f} good mail flagged, share of flagged that is spam {caught / (caught + wrong):.3f}")

print("Checkpoint 1: recall 0.95, false positive rate 0.02, base rate 1 in 1,000")
share = 0.95 * 0.001 / (0.95 * 0.001 + 0.02 * 0.999)
print(f"  share of alerts that are real {share:.4f}, about 1 in {1 / share:.0f}")
print(f"Checkpoint 2: act above 1/(1+10) = {1 / 11:.4f}")
```

Observed output:

```text
Exercise 1: P(malignant | A negative)
  base rate 0.373: 0.05501
  base rate 0.05: 0.00512
  base rate 0.001: 0.00010
Exercise 2: base rate at which one positive A gives a 50% posterior
  likelihood ratio 10.83, so prior odds 1/10.83, base rate 0.0845
Exercise 3: A positive and B negative, at base rate 0.05
  16 malignant and 23 benign tumours had this pattern; posterior 0.0581
Exercise 4: all three positive
  117 malignant, 0 benign; counted ratio is infinite, so the counted posterior is 1.0000 at any base rate
  adding half a tumour to each count gives a ratio of 395.0, and at base rate 0.001 a posterior of 0.2833
Exercise 5: spam filter, 98% caught, 1% of good mail flagged, 2% of mail is spam
  per 1,000 messages: 19.6 spam caught, 9.8 good mail flagged, share of flagged that is spam 0.667
Checkpoint 1: recall 0.95, false positive rate 0.02, base rate 1 in 1,000
  share of alerts that are real 0.0454, about 1 in 22
Checkpoint 2: act above 1/(1+10) = 0.0909
```

### Independent Challenge

An illustrative scenario (invented for this exercise, not a reported case): a scanner flags a rare condition in 1 of every 50,000 services, with sensitivity 99.5% and a 0.1% false positive rate. Work out the posterior, the false alarms per real detection and the false positive rate needed for 50% precision.

The three drills below do exactly that, then derive the Beta-Binomial update and the conditional Gaussian.

### Conceptual and Calculation Drills

#### Drill 1: The Low-Prevalence Diagnostic Test
A rare cybersecurity vulnerability affects 1 in 50,000 production microservices ($P(V) = 0.00002$). An automated security scanner flags compromised services with:
- **True Positive Rate (Sensitivity):** $99.5\%$ ($P(\text{Flag} \mid V) = 0.995$)
- **False Positive Rate:** $0.1\%$ ($P(\text{Flag} \mid \text{Clean}) = 0.001$)

1. If the scanner flags a randomly selected microservice, what is the exact posterior probability that it is actually compromised?
2. How many false alarms are generated for every real compromised microservice detected?
3. To achieve a posterior precision of at least $50\%$, what must the scanner's False Positive Rate be reduced to?

<details><summary>Detailed Solution</summary>

**Part 1: Posterior Probability**
Let $V$ be the event that the service is compromised, and $F$ be the event that the scanner flags it.
- Prior: $P(V) = 0.00002 \implies P(V^c) = 1 - 0.00002 = 0.99998$
- Likelihood: $P(F \mid V) = 0.995$
- False Positive Rate: $P(F \mid V^c) = 0.001$

Using the Law of Total Probability:
$$P(F) = P(F \mid V)P(V) + P(F \mid V^c)P(V^c)$$
$$P(F) = (0.995 \times 0.00002) + (0.001 \times 0.99998) = 0.0000199 + 0.00099998 = 0.00101988$$

Now, apply Bayes' Theorem:
$$P(V \mid F) = \frac{P(F \mid V)P(V)}{P(F)} = \frac{0.0000199}{0.00101988} \approx \mathbf{0.01951} \implies \mathbf{1.95\%}$$
Even with a 99.5% accurate scanner and a 99.9% clean specificity, **only 1.95% of flagged services are actually compromised!**

**Part 2: Ratio of False Alarms**
Out of 1,000,000 services:
- Compromised services flagged: $1{,}000{,}000 \times 0.0000199 \approx 20$
- Clean services falsely flagged: $1{,}000{,}000 \times 0.00099998 \approx 1{,}000$
Ratio of false alarms:
$$\frac{1{,}000}{20} = \mathbf{50 \text{ false alarms per true detection}}$$

**Part 3: Required False Positive Rate for 50% Precision**
We require $P(V \mid F) \ge 0.50$:
$$\frac{P(F \mid V)P(V)}{P(F \mid V)P(V) + \text{FPR} \cdot P(V^c)} \ge 0.50$$
$$P(F \mid V)P(V) \ge \text{FPR} \cdot P(V^c)$$
$$\text{FPR} \le \frac{P(F \mid V)P(V)}{P(V^c)} = \frac{0.995 \times 0.00002}{0.99998} \approx \mathbf{1.99 \times 10^{-5}} \implies \mathbf{0.00199\%}$$
To achieve 50% precision, the scanner's false positive rate must be less than **1 in 50,000**!

</details>

---

#### Drill 2: Derivation of the Beta-Binomial Conjugate Posterior
Let $\theta \in [0, 1]$ represent an unknown conversion probability.
1. Specify the prior distribution $\theta \sim \text{Beta}(\alpha, \beta)$ with PDF:
   $$p(\theta) = \frac{1}{\mathrm{B}(\alpha, \beta)} \theta^{\alpha - 1} (1 - \theta)^{\beta - 1}$$
2. Given observed data of $k$ conversions out of $n$ trials, write the Binomial likelihood $P(\mathcal{D} \mid \theta)$.
3. Prove that the posterior distribution $p(\theta \mid \mathcal{D})$ is also a Beta distribution, and state its updated parameters.

<details><summary>Detailed Solution</summary>

**Part 1: The Prior**
$$p(\theta) \propto \theta^{\alpha - 1} (1 - \theta)^{\beta - 1}$$

**Part 2: The Likelihood**
For $k$ successes out of $n$ independent trials:
$$P(\mathcal{D} \mid \theta) = \binom{n}{k} \theta^k (1 - \theta)^{n - k} \propto \theta^k (1 - \theta)^{n - k}$$

**Part 3: The Posterior Derivation**
By Bayes' Theorem:
$$p(\theta \mid \mathcal{D}) \propto P(\mathcal{D} \mid \theta) \cdot p(\theta)$$
Substituting the proportional forms:
$$p(\theta \mid \mathcal{D}) \propto \left[ \theta^k (1 - \theta)^{n - k} \right] \cdot \left[ \theta^{\alpha - 1} (1 - \theta)^{\beta - 1} \right]$$
Combining exponents of like bases:
$$p(\theta \mid \mathcal{D}) \propto \theta^{(\alpha + k) - 1} (1 - \theta)^{(\beta + n - k) - 1}$$

Notice that this functional form is precisely that of a Beta distribution with updated parameters:
$$\alpha' = \alpha + k$$
$$\beta' = \beta + (n - k)$$

Therefore:
$$\theta \mid \mathcal{D} \sim \text{Beta}(\alpha + k, \; \beta + n - k)$$
This proves that the Beta distribution is the **conjugate prior** to the Binomial likelihood.

</details>

---

#### Drill 3: Bivariate Gaussian Conditional Distribution
Let the random vector $\begin{bmatrix} X_1 \\ X_2 \end{bmatrix} \sim \mathcal{N}\left( \begin{bmatrix} \mu_1 \\ \mu_2 \end{bmatrix}, \begin{bmatrix} \sigma_1^2 & \rho \sigma_1 \sigma_2 \\ \rho \sigma_1 \sigma_2 & \sigma_2^2 \end{bmatrix} \right)$.
1. State the closed-form conditional distribution $X_1 \mid (X_2 = x_2)$.
2. What happens to the conditional variance $\text{Var}(X_1 \mid X_2 = x_2)$ when $\rho = 0$? What happens when $\rho = \pm 1$?
3. Explain geometrically why conditioning on an observation reduces or maintains variance ($\text{Var}(X_1 \mid X_2) \le \text{Var}(X_1)$).

<details><summary>Detailed Solution</summary>

**Part 1: Conditional Distribution**
For a bivariate normal distribution, the conditional distribution of $X_1$ given $X_2 = x_2$ is strictly univariate Gaussian:
$$X_1 \mid (X_2 = x_2) \sim \mathcal{N}(\mu_{1|2}, \sigma_{1|2}^2)$$
where:
$$\mu_{1|2} = \mu_1 + \rho \frac{\sigma_1}{\sigma_2} (x_2 - \mu_2)$$
$$\sigma_{1|2}^2 = \sigma_1^2 (1 - \rho^2)$$

**Part 2: Extreme Correlation Cases**
- **When $\rho = 0$ (Uncorrelated / Independent Gaussian):**
  $$\mu_{1|2} = \mu_1, \qquad \sigma_{1|2}^2 = \sigma_1^2 (1 - 0) = \sigma_1^2$$
  Observing $X_2$ provides zero information about $X_1$.
- **When $\rho = \pm 1$ (Perfect Linear Correlation):**
  $$\sigma_{1|2}^2 = \sigma_1^2 (1 - 1) = 0$$
  The variance collapses to zero! $X_1$ becomes a completely deterministic linear function of $X_2$.

**Part 3: Geometric Interpretation**
Geometrically, the joint PDF is a 2D bell-shaped surface whose level curves are ellipses.
Conditioning on $X_2 = x_2$ corresponds to taking a 1D cross-sectional slice of the 2D surface along the line $X_2 = x_2$.
Because the cross-section slices through the ellipse at a fixed coordinate, the spread of this slice ($\sigma_{1|2} = \sigma_1 \sqrt{1 - \rho^2}$) cannot exceed the full projection width of the entire ellipse ($\sigma_1$).
Information never increases uncertainty: observing evidence can only reduce or maintain variance.

</details>

---

## 6. Common Mistakes and Troubleshooting

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| "The test is 91% accurate, so a positive means 91% likely" | Confusing P(positive given sick) with P(sick given positive) | Use counts: out of 1,000 people, how many positives, and how many of those are sick |
| A fine model produces a flood of false alarms in production | The deployed base rate is far below the one the model was tested on | Recompute precision at the deployment base rate; in this lesson 0.866 at 37.3% became 0.011 at 0.1% |
| A second test seems to make the model far more certain | Likelihood ratios were multiplied for tests that share information | Count the joint cases, or model the dependence; the product gave 0.9824 against 0.9620 counted |
| "Correlation is zero, so the features are unrelated" | Pearson sees only linear dependence | Check mutual information or plot the pair (correlation -0.0098 for x and x squared) |
| A pattern with zero cases gives probability exactly 0 or 1 | Estimating from counts with no smoothing | Add a pseudo-count (half a case per cell moved 1.0000 to 0.2833) |
| An unstable covariance inverse | Collinear features or fewer samples than dimensions | Add a small diagonal jitter and solve with a Cholesky factor instead of inverting |

---

## 7. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Your classifier has 95% recall and a 2% false positive rate. A manager says "so 98% of alerts are real". What do you answer?</strong></summary>

That would hold only if half the cases were positive. Ask for the base rate and compute: with a base rate of 1 in 1,000, about 1 in 22 alerts is real (0.95 x 0.001 against 0.02 x 0.999). Give the number as counts of people.

</details>

<details><summary><strong>Checkpoint 2: You must choose a threshold for a fraud score; the cost of a false alarm is 1 and of a miss is 10. Does the base rate matter?</strong></summary>

Yes. For a calibrated probability p the cost-minimising rule is to act when p is above 1/(1 + 10), about 0.09, but only if the probability reflects the deployment base rate. If the model was trained on balanced data, correct its odds for the real base rate first.

</details>

### Checkpoint Quiz

1. State Bayes' theorem in odds form.
2. Why does the same test give a posterior of 0.866 in one population and 0.011 in another?
3. When is it valid to multiply the likelihood ratios of two tests?
4. Does zero correlation between two variables mean they are independent? When is it true?
5. A Beta(2, 5) prior is updated with 2 hits in 5 trials. What is the posterior?

<details><summary>Answers</summary>

1. Posterior odds = prior odds x likelihood ratio, where the ratio is P(result given sick) / P(result given healthy).
2. The base rate differs (37.3% against 0.1%). Sensitivity and specificity are the same, so the likelihood ratio (10.83) is the same, but it multiplies very different prior odds.
3. When the tests are independent given the diagnosis (conditionally independent). Here it was not exactly true for A with B (0.9824 against 0.9620) or A with C (0.9488 against 0.9771).
4. No: y = x squared has a correlation near zero (-0.0098). Zero correlation implies independence only for jointly Gaussian variables.
5. Beta(2 + 2, 5 + 3) = Beta(4, 8), with mean 4/12 = 0.3333, as in Workflow 2.

</details>

---

## 8. Interview Practice

> [!interview]
> A fraud model has 99% recall and a 1% false positive rate. Fraud is 0.1% of transactions. What fraction of its alerts are fraud, and what do you do about it?

<details><summary>What a strong answer covers</summary>

- Per 100,000 transactions: 100 fraud, 99 caught; 99,900 legitimate, 999 false alarms; precision 99/1,098, about 9%.
- The base rate decides precision; recall and false positive rate do not.
- Do not block on every alert: tier the response by score (step-up check, review queue, block), and choose the threshold from the costs of a miss and a false alarm.
- Measure precision at the production base rate, and monitor the base rate itself.

</details>

> [!interview]
> Two features each "predict" the label. You multiply their likelihood ratios in a naive Bayes model. When does that go wrong?

<details><summary>What a strong answer covers</summary>

- It assumes the features are independent given the class; correlated features are counted twice, so probabilities are over-confident.
- The ranking can still be good while the probabilities are wrong: calibrate afterwards (Module 01.06).
- Show it with a count of the joint cases, as in the tumour example (0.9824 against 0.9620 for two correlated tests, and a gap in the other direction for another pair).

</details>

> [!interview]
> Derive the posterior of a conversion rate after k conversions in n trials with a Beta(a, b) prior, and say what the prior does.

<details><summary>What a strong answer covers</summary>

- Posterior Beta(a + k, b + n - k), because the Beta prior is conjugate to the binomial likelihood.
- The prior acts as a + b pseudo-observations: its pull fades as n grows (Workflow 2: posterior mean 0.3333 against maximum likelihood 0.4000 after 5 trials, 0.6147 against 0.6170 after 1,000).
- This is MAP estimation with a Beta prior: the next module.

</details>

---

## Further Reading and Sources

- [Manrai, Bhatia, Strymish, Kohane and Jain, "Medicine's Uncomfortable Relationship With Math: Calculating Positive Predictive Value", JAMA Internal Medicine 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC4955674) — the 61-person replication and the figures for the 1978 study quoted above.
- [Casscells, Schoenberger and Graboys, "Interpretation by Physicians of Clinical Laboratory Results", New England Journal of Medicine 299:999-1001 (1978)](https://pubmed.ncbi.nlm.nih.gov/692627/) — the original question (the full text is behind a paywall; the abstract page lists the citation).
- [Wikipedia: Bayes' theorem](https://en.wikipedia.org/wiki/Bayes%27_theorem) and [Base rate fallacy](https://en.wikipedia.org/wiki/Base_rate_fallacy) — the odds form and the standard examples.
- [UCI: Breast Cancer Wisconsin (Diagnostic)](https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic) — the data and its creators; it ships in scikit-learn as `load_breast_cancer` ([toy datasets](https://scikit-learn.org/stable/datasets/toy_dataset.html)).
- [SciPy: `scipy.stats.beta`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.beta.html) — the Beta distribution used for the intervals of Workflow 1.
- [scikit-learn: `mutual_info_regression`](https://scikit-learn.org/stable/modules/generated/sklearn.feature_selection.mutual_info_regression.html) — the estimator of Workflow 3.

---

## Cheat Sheet

> [!cheatsheet] Probability and Bayes' theorem
> ### The moves
> - Posterior odds = prior odds x likelihood ratio.
> - Likelihood ratio of a positive = sensitivity / (1 - specificity).
> - Say it in counts: out of 1,000 people, how many positives, how many sick.
> - `scipy.stats.beta.ppf` gives exact intervals for a rate from k out of n.
> - `rng.beta(k + 1, n - k + 1, size)` draws a rate from its posterior (uniform prior).
> - Beta(a, b) prior plus k hits in n trials gives Beta(a + k, b + n - k).
>
> ### Decide
> - Ask for the base rate before judging any test result.
> - Multiply likelihood ratios only if the tests are independent given the diagnosis.
> - Zero cases in a cell: add a pseudo-count before computing a ratio.
> - Zero correlation: check mutual information before dropping a feature.
>
> ### Numbers worth remembering
> - Test A: sensitivity 0.910, specificity 0.916, likelihood ratio 10.83.
> - Posterior after one positive A: 0.866 at 37.3%, 0.363 at 5%, 0.099 at 1%, 0.011 at 0.1%.
> - A positive A is right at least half the time only above a base rate of 0.0845.
> - 1978 question: correct answer 0.0196; 11 of 60 got it, 14 of 61 in 2014.
>
> ### Traps
> - Product of ratios 0.9824 against counted 0.9620 for A and B.
> - A pattern with 0 benign cases gave a posterior of exactly 1.0000.
> - Correlation of x and x squared: -0.0098.
>
> ### Before you ship
> - [ ] Precision recomputed at the deployment base rate.
> - [ ] Sensitivity and specificity reported with intervals.
> - [ ] Dependence between combined tests checked by counting.
> - [ ] Responses tiered by score, not one hard block.

## Next

Continue to **[Module 07: Maximum Likelihood (MLE) and Maximum A Posteriori (MAP) Estimation](../07-maximum-likelihood-and-map-estimation/README.md)**, where the Beta prior of Workflow 2 becomes the regulariser of a model.
