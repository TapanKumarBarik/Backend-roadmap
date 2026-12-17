# Module 08: Information Theory: Entropy, KL Divergence, and Cross-Entropy

> **Prerequisites:** [Track 02, Module 07: Maximum Likelihood (MLE) and Maximum A Posteriori (MAP) Estimation](../07-maximum-likelihood-and-map-estimation/README.md). Familiarity with discrete and continuous distributions, expectation, and logarithms.  
> **Estimated Time:** 120-140 minutes with the lab and the programs  
> **Target Audience:** Machine learning engineers who use `CrossEntropyLoss` and `log_loss` every day and want to know what the number means, and why minimising it is the same as maximising a likelihood.

> [!TIP]
> **The Golden Rule of Information Theory in ML:** **Entropy** is the average number of bits the best possible code needs per symbol of a source. **Cross-entropy** is the average number of bits you pay when you code that source with a model's probabilities instead of the true ones, and it equals the entropy plus the **KL divergence**, the extra bits caused by the model being wrong. Minimising cross-entropy, minimising the KL divergence from the data to the model, and maximising log-likelihood are the same problem. Know the direction: forward KL ($P \parallel Q$) punishes a model that misses anything the data does, so it spreads out; reverse KL ($Q \parallel P$) lets a model ignore parts of the data, so it picks one mode.

---

## Why This Matters

Claude Shannon founded the subject in 1948 and, in 1951, used it to ask a question that sounds trivial: how many bits does one letter of English cost? ("Prediction and Entropy of Printed English", Bell System Technical Journal 30.) Treating the 26 letters and the space as 27 equally likely symbols costs about 4.75 bits each. Using the real letter frequencies cost him about 4.14 bits. Letting readers predict the next letter from the preceding text, he estimated that with long contexts English drops to roughly one bit per letter: three quarters of what you type is predictable. Everything that follows (compression, language models, the loss function of a classifier) is a way to turn "how surprised is the model by what really happened" into a number.

Every time you call `nn.CrossEntropyLoss()` or `log_loss()` you are measuring exactly that, in nats or bits. This module builds entropy, cross-entropy and KL divergence on counting letters, checks them on real books, and shows what forward and reverse KL do to a bell curve fitted to real measurements.

> The earlier version of this lesson opened with "a high-growth speech synthesis company" whose model sounded "dull, metallic" after training with a squared-error loss, and its case study described an autonomous-vehicle team's trajectory forecaster that braked in an intersection. No sources for either exists, so both were removed. The principle they illustrated (a loss that averages two modes lands between them) is real and is shown below on real measurements.

---

## Build It Up: Counting Bits

### By Hand: Four Symbols

A source emits four symbols with probabilities 1/2, 1/4, 1/8 and 1/8. A fixed-length code spends 2 bits on each. A cleverer code gives the common symbol a short word: `0`, `10`, `110`, `111`.

**Pause here.** On paper: (1) the average length of the clever code; (2) the **entropy** $H = -\sum p \log_2 p$ of the source, and how it compares; (3) you build a code for the wrong model, "all four equally likely" (so 2 bits each). How many bits per symbol do you pay on this source, and how many of them are wasted?

<details><summary>Check your answer</summary>

(1) 1/2 x 1 + 1/4 x 2 + 1/8 x 3 + 1/8 x 3 = **1.75** bits. (2) $H$ = 1/2 x 1 + 1/4 x 2 + 1/8 x 3 + 1/8 x 3 = **1.75** bits: the code's lengths are exactly $-\log_2 p$, so no code can beat it. (3) With the uniform model you pay 2.00 bits per symbol, the **cross-entropy**; the 0.25 bits above the entropy are the **KL divergence** $D_{KL}(P \parallel Q)$. The program prints all three.

</details>

### The Slow Way: Count the Letters, Price Each One

For real text, count how often each of the 27 symbols occurs and price each at $-\log_2$ of its frequency. It needs a whole passage before the counts mean anything, and it ignores order: it prices a letter without looking at its neighbours.

### One Change at a Time: Price Letters With Someone Else's Model

The one change is to take a model fitted elsewhere (here, letter frequencies from the first 60% of a whole book) and price a different text with it. That is cross-entropy, and the excess over the text's own entropy is the KL divergence. The program prices an English and a German passage under an English and a German model. It uses the standard library only, so you can run it here.

```python
"""Entropy, cross-entropy and KL divergence, by hand and then on real text. Part 1 is a four-letter source small enough to check on paper.
Part 2 uses an English and a German passage (the first sentences of 'Alice's Adventures in Wonderland' and of Kafka's 'Die Verwandlung', Project Gutenberg,
public domain) and two letter models fitted on the first 60% of those two books (27 symbols: a space and a to z, add-one smoothing)."""
import math
import re
import unicodedata

print("== by hand: a source with probabilities 1/2, 1/4, 1/8, 1/8 ==")
P = [0.5, 0.25, 0.125, 0.125]
Q = [0.25, 0.25, 0.25, 0.25]
lengths = [1, 2, 3, 3]
print("ideal code lengths -log2(p):", [-math.log2(p) for p in P], "bits; the code 0, 10, 110, 111 has lengths", lengths)
H = -sum(p * math.log2(p) for p in P)
print(f"entropy H(P) = {H:.3f} bits, average length of that code = {sum(p * n for p, n in zip(P, lengths)):.3f} bits")
CE = -sum(p * math.log2(q) for p, q in zip(P, Q))
print(f"cross-entropy with a uniform model Q: {CE:.3f} bits; KL(P||Q) = {CE - H:.3f} bits; H + KL = {H + (CE - H):.3f}")

ENGLISH = [0.204249, 0.066665, 0.011041, 0.017484, 0.036296, 0.097416, 0.014705, 0.019021, 0.053423, 0.056952, 0.000787, 0.008275, 0.036246, 0.015935, 0.051837, 0.061243, 0.011336, 0.001230, 0.039701, 0.048714, 0.078456, 0.024615, 0.005926, 0.020386, 0.000848, 0.016562, 0.000652]
GERMAN = [0.165646, 0.050669, 0.014588, 0.029063, 0.038712, 0.141988, 0.013923, 0.029048, 0.044669, 0.059059, 0.001556, 0.011008, 0.029006, 0.022285, 0.082405, 0.022158, 0.004358, 0.000071, 0.065964, 0.050329, 0.049593, 0.040156, 0.006919, 0.015409, 0.000057, 0.000042, 0.011319]
SYMBOLS = " abcdefghijklmnopqrstuvwxyz"
TEXTS = {
    "English passage": 'Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it, “and what is the use of a book,” thought Alice “without pictures or conversations?” So she was considering in',
    "German passage": 'Als Gregor Samsa eines Morgens aus unruhigen Träumen erwachte, fand er sich in seinem Bett zu einem ungeheueren Ungeziefer verwandelt. Er lag auf seinem panzerartig harten Rücken und sah, wenn er den Kopf ein wenig hob, seinen gewölbten, braunen, von bogenförmigen Versteifungen geteilten Bauch, auf dessen Höhe sich die',
}


def letters(text):
    folded = "".join(c for c in unicodedata.normalize("NFKD", text.lower()) if not unicodedata.combining(c))
    return re.sub(r"[^a-z]+", " ", folded).strip()


def distribution(text):
    counts = [text.count(s) for s in SYMBOLS]
    return [c / len(text) for c in counts]


def entropy(p):
    return -sum(v * math.log2(v) for v in p if v > 0)


def cross_entropy(p, q):
    return -sum(v * math.log2(w) for v, w in zip(p, q) if v > 0)


print()
print("== the slow way: count the letters, then price each one at -log2 of its frequency ==")
for name, raw in TEXTS.items():
    text = letters(raw)
    p = distribution(text)
    print(f"{name}: {len(text)} characters, {len([v for v in p if v > 0])} different symbols, entropy {entropy(p):.3f} bits per character (a fixed 5-bit code would use 5)")

print()
print("== one change: price the letters with someone else's model ==")
print(f"{'text':<16} {'entropy':>8} {'under English':>14} {'under German':>13}   KL under English / German")
for name, raw in TEXTS.items():
    p = distribution(letters(raw))
    h = entropy(p)
    ce_en, ce_de = cross_entropy(p, ENGLISH), cross_entropy(p, GERMAN)
    print(f"{name:<16} {h:>8.3f} {ce_en:>14.3f} {ce_de:>13.3f}   {ce_en - h:.3f} / {ce_de - h:.3f}")
print()
print("KL is not symmetric. Between the two whole-book models themselves:")
print(f"  KL(English || German) = {cross_entropy(ENGLISH, GERMAN) - entropy(ENGLISH):.3f} bits; KL(German || English) = {cross_entropy(GERMAN, ENGLISH) - entropy(GERMAN):.3f} bits")
```

Observed output:

```text
== by hand: a source with probabilities 1/2, 1/4, 1/8, 1/8 ==
ideal code lengths -log2(p): [1.0, 2.0, 3.0, 3.0] bits; the code 0, 10, 110, 111 has lengths [1, 2, 3, 3]
entropy H(P) = 1.750 bits, average length of that code = 1.750 bits
cross-entropy with a uniform model Q: 2.000 bits; KL(P||Q) = 0.250 bits; H + KL = 2.000

== the slow way: count the letters, then price each one at -log2 of its frequency ==
English passage: 318 characters, 22 different symbols, entropy 3.941 bits per character (a fixed 5-bit code would use 5)
German passage: 313 characters, 23 different symbols, entropy 3.976 bits per character (a fixed 5-bit code would use 5)

== one change: price the letters with someone else's model ==
text              entropy  under English  under German   KL under English / German
English passage     3.941          4.047         4.189   0.106 / 0.247
German passage      3.976          4.213         4.027   0.237 / 0.052

KL is not symmetric. Between the two whole-book models themselves:
  KL(English || German) = 0.244 bits; KL(German || English) = 0.157 bits
```

What the output shows. The hand-worked source has an entropy of 1.750 bits, a cross-entropy of 2.000 under the uniform model and a KL divergence of 0.250: the identity H + KL = cross-entropy holds exactly. The two passages (about 315 characters each) have entropies of 3.941 and 3.976 bits per character, against 5 for a fixed 5-bit code. Priced by the model of the right language, the English passage costs 4.047 bits and the German 4.027; priced by the wrong language, 4.189 (English text, German model) and 4.213 (German text, English model). Because the passages are short, their own entropies are underestimates and the "right model" costs a little more than the passage's own entropy: the KL of 0.106 for English under its own model is partly the small sample, not a bad model. The last line shows KL is not symmetric: 0.244 bits from the English model to the German, 0.157 the other way.

![Frequency of each of 27 symbols in Alice's Adventures in Wonderland](images/letter-frequencies.svg)

### Try It: Which Language Is This?

Type or paste text, or use a preset. The lab counts the letters (a to z, accents dropped, anything else a space), shows their entropy, and prices them under four letter models fitted on real English, German, French and Spanish books. The best-fitting model is the one with the lowest cross-entropy. Click a model's name to see which letters cost it the most.

<!-- play: letter-entropy-lab -->

Things to try:

- **The four presets** are the opening sentences of the four books the models were fitted on; each is recognised by its own model. They are 100 to 135 characters long.
- **"One letter":** the entropy is 0 (one symbol is certain), and the cross-entropy under every model is just the price of that letter, for example a z.
- **"Every letter once":** 26 equally likely letters, so the entropy is log2(26) = 4.700 bits, the highest possible for 26 symbols, and no language fits well.
- **Shorten a preset to one word:** the verdict gets unreliable. In the lesson's experiment (Workflow 2) the same method was right 47.6% of the time on 5-character snippets and 97.1% on 100-character ones. Letter counts are weak evidence in short texts.

---

## 1. Architectural Mental Model

Information theory quantifies uncertainty, surprise, and information transmission through communication channels. In machine learning, we treat data generation as a message sent across a noisy channel, and our model as a compression code.

**Step 1: Surprise & Shannon Entropy**

```mermaid
flowchart TD
    X["Event x with probability p(x)"] --> Surprise["Self-Information / Surprise<br/>I(x) = -log2(p(x)) bits"]
    Surprise -->|"Expected Surprise"| Entropy["Shannon Entropy H(P)<br/>Average bits needed to encode sample from P"]
```

**Step 2: Cross-Entropy & KL Divergence**

```mermaid
flowchart TD
    Entropy["Shannon Entropy H(P)"] -->|"Code with imperfect model Q"| CrossEntropy["Cross-Entropy H(P, Q)<br/>Total bits used: H(P) + D_KL(P || Q)"]
    CrossEntropy -->|"Subtract irreducible entropy H(P)"| KLDiv["KL Divergence D_KL(P || Q)<br/>Excess bits wasted due to mismatch"]
```

### Self-Information: Quantifying Surprise

How much information is gained when an event occurs?
- If an automated monitoring system logs `"Database disk healthy"` (an event with probability $p = 0.9999$), you learn virtually nothing. Your surprise is near zero.
- If it logs `"Primary database corrupted"` ($p = 0.00001$), you gain enormous information. Your surprise is immense.

To formalize this, Claude Shannon established three foundational axioms for a measure of information $I(x)$:
1. **Monotonicity:** An event with lower probability must carry strictly more information: if $p(x) < p(y)$, then $I(x) > I(y)$.
2. **Certainty has zero information:** If an event is guaranteed ($p(x) = 1$), observing it yields zero information: $I(x) = 0$.
3. **Additivity for independent events:** If two events $x$ and $y$ are statistically independent ($p(x \cap y) = p(x)p(y)$), the information gained from observing both must equal the sum of their individual informations: $I(x \cap y) = I(x) + I(y)$.

The unique continuous mathematical function satisfying these three axioms is the negative logarithm:
$$I(x) = -\log_b p(x) = \log_b \left(\frac{1}{p(x)}\right)$$

- When base $b = 2$, information is measured in **bits** (or shannons). One bit is the information gained from the flip of a fair coin ($p = 0.5 \implies -\log_2(0.5) = 1$ bit).
- When base $b = e$, information is measured in **nats** (natural units).
- When base $b = 10$, information is measured in **hartleys** (or bans).

### Shannon Entropy: Expected Information

If an event $x$ carries surprise $I(x) = -\log_2 p(x)$, what is the **average uncertainty** of a discrete random variable $X$ taking values in alphabet $\mathcal{X}$ under distribution $P$?

It is the mathematical expectation of the self-information:
$$H(P) = \mathbb{E}_{x \sim P}[I(x)] = -\sum_{x \in \mathcal{X}} P(x) \log_2 P(x)$$

By convention, if $P(x) = 0$, we define $0 \log_2(0) = \lim_{t \to 0^+} t \log_2(t) = 0$.

Shannon's Source Coding Theorem proves that $H(P)$ represents the **absolute physical lower bound** on the average number of bits required to encode symbols emitted by source $P$ without loss.

---

## 2. Mathematical Foundation & Geometric Intuition

### Theorem 1: Uniform Distribution Maximizes Discrete Entropy

For any discrete distribution $P$ supported on a finite alphabet of $K$ elements ($\mathcal{X} = \{x_1, \dots, x_K\}$):
$$0 \le H(P) \le \log_2 K$$
The minimum $H(P) = 0$ is attained if and only if the system is deterministic ($P(x_i) = 1$ for some $i$).  
The maximum $H(P) = \log_2 K$ is attained if and only if $P$ is the uniform distribution: $P(x_i) = \frac{1}{K}$ for all $i$.

#### Proof via Lagrange Multipliers
We want to maximize $H(P) = -\sum_{i=1}^K p_i \ln p_i$ subject to the normalization constraint $\sum_{i=1}^K p_i = 1$ (using natural logs without loss of generality):

Construct the Lagrangian:
$$\mathcal{L}(p_1, \dots, p_K, \lambda) = -\sum_{i=1}^K p_i \ln p_i - \lambda \left(\sum_{i=1}^K p_i - 1\right)$$

Compute the partial derivative with respect to each probability $p_i$:
$$\frac{\partial \mathcal{L}}{\partial p_i} = -\ln p_i - p_i \left(\frac{1}{p_i}\right) - \lambda = -\ln p_i - 1 - \lambda = 0$$

Solving for $p_i$:
$$\ln p_i = -(1 + \lambda) \implies p_i = e^{-(1 + \lambda)}$$

Because the right-hand side is constant and does not depend on index $i$, all $p_i$ must be identical:
$$p_1 = p_2 = \dots = p_K = c$$

Substitute into the normalization constraint $\sum_{i=1}^K c = 1 \implies K c = 1 \implies c = \frac{1}{K}$.  
Evaluating the entropy at this optimum:
$$H_{\max} = -\sum_{i=1}^K \frac{1}{K} \log_2 \left(\frac{1}{K}\right) = -\log_2 \left(\frac{1}{K}\right) = \log_2 K \quad \blacksquare$$

---

### Differential Entropy (Continuous Random Variables)

For a continuous random variable $X$ with probability density function $p(x)$ on $\mathbb{R}^d$, the **differential entropy** is defined as:
$$h(X) = -\int_{\mathbb{R}^d} p(x) \ln p(x) \, dx$$

> [!WARNING]
> Unlike discrete entropy, **differential entropy can be negative!**  
> Consider a continuous random variable distributed uniformly on the interval $[0, a]$:
> $$p(x) = \frac{1}{a} \implies h(X) = -\int_0^a \frac{1}{a} \ln\left(\frac{1}{a}\right) dx = \ln(a)$$
> If $a = 0.1$, then $h(X) = \ln(0.1) \approx -2.3026$ nats.  
> Differential entropy does not measure the absolute number of bits needed to represent $X$ (which is infinite for any real number with infinite precision); it measures volume/spread relative to the coordinate coordinate Lebesgue measure.

#### Differential Entropy of a 1D Gaussian
Let $X \sim \mathcal{N}(\mu, \sigma^2)$ with density $p(x) = \frac{1}{\sqrt{2\pi\sigma^2}} \exp\left( -\frac{(x - \mu)^2}{2\sigma^2} \right)$.

$$\ln p(x) = -\frac{1}{2}\ln(2\pi\sigma^2) - \frac{(x - \mu)^2}{2\sigma^2}$$

Compute the integral:
$$h(X) = -\mathbb{E}[\ln p(X)] = \frac{1}{2}\ln(2\pi\sigma^2) + \frac{1}{2\sigma^2}\mathbb{E}\left[(X - \mu)^2\right]$$

Since $\mathbb{E}[(X - \mu)^2] = \text{Var}(X) = \sigma^2$:
$$h(X) = \frac{1}{2}\ln(2\pi\sigma^2) + \frac{\sigma^2}{2\sigma^2} = \frac{1}{2}\ln(2\pi\sigma^2) + \frac{1}{2} = \frac{1}{2}\ln\left(2\pi e \sigma^2\right)$$

Notice that if $\sigma^2 < \frac{1}{2\pi e} \approx 0.0585$, $h(X) < 0$.  
Furthermore, by the Maximum Entropy Principle, **the Gaussian distribution maximizes differential entropy over all continuous distributions with a fixed variance $\sigma^2$**.

---

### Joint Entropy, Conditional Entropy, and the Chain Rule

For two random variables $X$ and $Y$ with joint distribution $P(X, Y)$:
1. **Joint Entropy:**
   $$H(X, Y) = -\sum_{x \in \mathcal{X}} \sum_{y \in \mathcal{Y}} P(x, y) \log_2 P(x, y)$$
2. **Conditional Entropy (Uncertainty remaining in $Y$ after observing $X$):**
   $$H(Y \mid X) = \sum_{x \in \mathcal{X}} P(x) H(Y \mid X = x) = -\sum_{x \in \mathcal{X}} \sum_{y \in \mathcal{Y}} P(x, y) \log_2 P(y \mid x)$$
3. **Chain Rule of Entropy:**
   $$H(X, Y) = H(X) + H(Y \mid X) = H(Y) + H(X \mid Y)$$

Observing another variable never increases average uncertainty (conditioning reduces entropy):
$$H(Y \mid X) \le H(Y)$$
Equality holds if and only if $X$ and $Y$ are statistically independent.

---

### Mutual Information: Non-Linear Feature Selection

**Mutual Information (MI)** measures the mutual dependence between two variables. It quantifies how many bits of uncertainty about $X$ are eliminated when observing $Y$:
$$I(X; Y) = H(X) - H(X \mid Y) = H(Y) - H(Y \mid X) = H(X) + H(Y) - H(X, Y)$$

In terms of probability densities:
$$I(X; Y) = \sum_{x \in \mathcal{X}} \sum_{y \in \mathcal{Y}} P(x, y) \log_2 \left(\frac{P(x, y)}{P(x)P(y)}\right) = D_{KL}\left( P(X, Y) \;\parallel\; P(X)P(Y) \right)$$

```mermaid
flowchart TB
    subgraph Space["Information Venn Diagram"]
        direction LR
        HX["H(X): Total Entropy of X"]
        HY["H(Y): Total Entropy of Y"]
    end
    Intersection["Intersection = I(X; Y)<br/>Mutual Information"]
    HX --- Intersection
    HY --- Intersection
```

#### Why Mutual Information Trumps Pearson Correlation in Production ML
Pearson correlation coefficient $r \in [-1, 1]$ only measures **linear** relationships:
$$r = \frac{\text{Cov}(X, Y)}{\sigma_X \sigma_Y}$$

If $X \sim \mathcal{U}[-1, 1]$ and $Y = X^2$, $Y$ is completely and deterministically determined by $X$. Yet:
$$\text{Cov}(X, Y) = \mathbb{E}[X \cdot X^2] - \mathbb{E}[X]\mathbb{E}[X^2] = \mathbb{E}[X^3] - 0 = 0 \implies r = 0$$

An automated feature-selection pipeline relying on Pearson correlation will discard $X$ as "useless noise." In contrast, Mutual Information computes:
$$I(X; Y) = H(Y) - H(Y \mid X) = H(Y) - 0 = H(Y) > 0$$
Mutual information detects non-linear dependence of any shape. (For continuous variables the exact value is infinite here, so in practice it is estimated from bins or neighbours and the number depends on the estimator, as Workflow 5 shows.)

---

### Kullback-Leibler (KL) Divergence

Given two probability distributions $P$ and $Q$ over the same support $\mathcal{X}$, the **Kullback-Leibler divergence** (relative entropy) from $Q$ to $P$ is:
$$D_{KL}(P \parallel Q) = \sum_{x \in \mathcal{X}} P(x) \ln \left(\frac{P(x)}{Q(x)}\right)$$

In information coding:
- If $P$ is the true distribution of events, the optimal code assigns length $-\log_2 P(x)$ bits.
- If we mistakenly design our code based on model distribution $Q$, we assign length $-\log_2 Q(x)$ bits.
- $D_{KL}(P \parallel Q)$ is the **expected excess code length (wasted bits)** incurred by using $Q$ instead of $P$.

#### Proof of Non-Negativity (Gibbs' Inequality via Jensen's Inequality)
**Theorem:** $D_{KL}(P \parallel Q) \ge 0$, with equality $D_{KL}(P \parallel Q) = 0$ if and only if $P(x) = Q(x)$ for all $x$.

*Proof:*
Rewrite the negative KL divergence:
$$-D_{KL}(P \parallel Q) = -\sum_{x \in \mathcal{X}} P(x) \ln\left(\frac{P(x)}{Q(x)}\right) = \sum_{x \in \mathcal{X}} P(x) \ln\left(\frac{Q(x)}{P(x)}\right) = \mathbb{E}_{x \sim P}\left[ \ln\left(\frac{Q(x)}{P(x)}\right) \right]$$

Because the logarithm function $f(t) = \ln(t)$ is **strictly concave** ($\frac{d^2}{dt^2}\ln(t) = -\frac{1}{t^2} < 0$ for all $t > 0$), we apply **Jensen's Inequality**: for any concave function $f$ and random variable $Z$:
$$\mathbb{E}[f(Z)] \le f(\mathbb{E}[Z])$$

Setting $Z = \frac{Q(x)}{P(x)}$:
$$\mathbb{E}_{x \sim P}\left[ \ln\left(\frac{Q(x)}{P(x)}\right) \right] \le \ln\left( \mathbb{E}_{x \sim P}\left[\frac{Q(x)}{P(x)}\right] \right)$$

Evaluate the expectation inside the logarithm:
$$\mathbb{E}_{x \sim P}\left[\frac{Q(x)}{P(x)}\right] = \sum_{x \in \mathcal{X}} P(x) \left(\frac{Q(x)}{P(x)}\right) = \sum_{x \in \mathcal{X}} Q(x) = 1$$

Therefore:
$$-D_{KL}(P \parallel Q) \le \ln(1) = 0$$

Multiply by $-1$ (which reverses the inequality):
$$D_{KL}(P \parallel Q) \ge 0$$

Because $\ln(t)$ is strictly concave, equality holds if and only if $Z = \frac{Q(x)}{P(x)}$ is a constant with probability 1. Since $\sum P(x) = \sum Q(x) = 1$, that constant must be $1$, requiring $P(x) = Q(x)$ everywhere. $\blacksquare$

---

### The Geometric Asymmetry of KL Divergence

KL divergence is **not a true mathematical metric**:
1. It does not satisfy the triangle inequality.
2. It is **asymmetric**: $D_{KL}(P \parallel Q) \ne D_{KL}(Q \parallel P)$.

| Direction | Mathematical Formulation | Penalty Trigger | Characteristic Behavior |
| :--- | :--- | :--- | :--- |
| **Forward KL**<br/>$D_{KL}(P \parallel Q)$ | $\int P(x) \ln \frac{P(x)}{Q(x)} dx$ | If $P(x) > 0$ and $Q(x) \to 0$, ratio $\frac{P(x)}{Q(x)} \to \infty$, penalty $\to \infty$ | **Zero-Avoiding (Mode-Covering)**<br/>Forces $Q$ to spread its mass over all regions where $P > 0$. Leads to overestimation of variance. |
| **Reverse KL**<br/>$D_{KL}(Q \parallel P)$ | $\int Q(x) \ln \frac{Q(x)}{P(x)} dx$ | If $P(x) = 0$ and $Q(x) > 0$, ratio $\frac{Q(x)}{P(x)} \to \infty$, penalty $\to \infty$ | **Zero-Forcing (Mode-Seeking)**<br/>Forces $Q(x) = 0$ wherever $P(x) = 0$. Model latches onto a single peak and ignores others. |

---

### Cross-Entropy and The Grand Unification

The **Cross-Entropy** between target distribution $P$ and model distribution $Q$ is defined as:
$$H(P, Q) = -\sum_{x \in \mathcal{X}} P(x) \ln Q(x)$$

Expanding the formula:
$$H(P, Q) = -\sum_{x} P(x) \ln P(x) + \sum_{x} P(x) \ln \left(\frac{P(x)}{Q(x)}\right) = H(P) + D_{KL}(P \parallel Q)$$

Now consider training a parametric model $Q_\theta$ on an observed empirical dataset $\mathcal{D} = \{x_1, x_2, \dots, x_N\}$. The empirical data distribution is a mixture of Dirac delta functions:
$$P_{\text{emp}}(x) = \frac{1}{N} \sum_{i=1}^N \delta(x - x_i)$$

Evaluate the cross-entropy of our model with respect to this empirical data:
$$H(P_{\text{emp}}, Q_\theta) = -\int P_{\text{emp}}(x) \ln Q_\theta(x) \, dx = -\frac{1}{N} \sum_{i=1}^N \ln Q_\theta(x_i)$$

Notice that this is **the exact Negative Log-Likelihood (NLL)** divided by $N$:
$$H(P_{\text{emp}}, Q_\theta) = \frac{1}{N} \text{NLL}(\theta) = -\frac{1}{N} \ell(\theta)$$

Since the empirical data entropy $H(P_{\text{emp}})$ is completely fixed and does not depend on model parameters $\theta$:
$$\arg\min_\theta H(P_{\text{emp}}, Q_\theta) = \arg\min_\theta \left[ H(P_{\text{emp}}) + D_{KL}(P_{\text{emp}} \parallel Q_\theta) \right] = \arg\min_\theta D_{KL}(P_{\text{emp}} \parallel Q_\theta)$$

$$\arg\min_\theta \mathcal{L}_{\text{Cross-Entropy}}(\theta) \equiv \arg\min_\theta D_{KL}(P_{\text{emp}} \parallel Q_\theta) \equiv \arg\max_\theta \ell(\theta)$$

> [!NOTE]
> **The Grand Unification:**
> 1. Minimizing Cross-Entropy Loss,
> 2. Minimizing KL Divergence from empirical reality to model hypothesis, and
> 3. Maximizing Data Likelihood
> are **the exact same optimization problem**.

---

## 3. Real Case Study: Shannon's Question, Answered on a Real Book

The same measurement Shannon made, on a different text. Workflow 1 takes "Alice's Adventures in Wonderland" (Project Gutenberg #11, public domain), reduces it to 27 symbols, and estimates how many bits a character costs under six models: all symbols equal, the letter frequencies, each letter given the previous one, given the previous two, and two general-purpose compressors.

### Workflow 1: How Many Bits Does a Letter Cost?

```python
"""Workflow 1: how many bits does one letter of English cost? Real text: 'Alice's Adventures in Wonderland' (Project Gutenberg #11, public domain).
The text is lowercased, accents removed, and everything that is not a letter is turned into a single space, so the alphabet has 27 symbols."""
import bz2
import lzma
import math
import re
import unicodedata
import urllib.request
from collections import Counter

import numpy as np

URL = "https://www.gutenberg.org/cache/epub/11/pg11.txt"
raw = urllib.request.urlopen(URL).read().decode("utf-8")
body = raw.split("*** START OF", 1)[1].split("\n", 1)[1].split("*** END OF", 1)[0]
text = "".join(c for c in unicodedata.normalize("NFKD", body.lower()) if not unicodedata.combining(c))
text = re.sub(r"[^a-z]+", " ", text).strip()
print(f"{len(text):,} characters, {len(set(text))} distinct symbols")


def entropy(counts):
    p = np.array(list(counts.values()), dtype=float)
    p /= p.sum()
    return float(-(p * np.log2(p)).sum())


h1 = entropy(Counter(text))
h2_joint = entropy(Counter(text[i:i + 2] for i in range(len(text) - 1)))
h3_joint = entropy(Counter(text[i:i + 3] for i in range(len(text) - 2)))
print()
print(f"{'model':<46} {'bits per character':>19}")
print(f"{'uniform over 27 symbols, log2(27)':<46} {math.log2(27):>19.3f}")
print(f"{'letter frequencies only, H(X)':<46} {h1:>19.3f}")
print(f"{'given the previous letter, H(X2 | X1)':<46} {h2_joint - h1:>19.3f}")
print(f"{'given the previous two, H(X3 | X1, X2)':<46} {h3_joint - h2_joint:>19.3f}")
data = text.encode("ascii")
for name, packed in (("bz2 compressed size", bz2.compress(data, 9)), ("lzma compressed size", lzma.compress(data, preset=9))):
    print(f"{name:<46} {8 * len(packed) / len(text):>19.3f}")
print()
print(f"mutual information between neighbouring letters: {h1 - (h2_joint - h1):.3f} bits")
top = Counter(text).most_common(8)
print("most common symbols:", ", ".join(f"{'space' if c == ' ' else c} {n / len(text):.3f}" for c, n in top))
```

Observed output:

```text
135,509 characters, 27 distinct symbols

model                                           bits per character
uniform over 27 symbols, log2(27)                            4.755
letter frequencies only, H(X)                                4.046
given the previous letter, H(X2 | X1)                        3.210
given the previous two, H(X3 | X1, X2)                       2.445
bz2 compressed size                                          2.085
lzma compressed size                                         2.316

mutual information between neighbouring letters: 0.836 bits
most common symbols: space 0.202, e 0.101, t 0.079, a 0.065, o 0.060, i 0.056, h 0.055, n 0.052
```

![Bits per character of English text under six models](images/context-bits.svg)

What the output shows.

- 27 equally likely symbols cost log2(27) = 4.755 bits. The real letter frequencies cost **4.046** (Shannon's figure for his sample of English was 4.14). The space alone is 20.2% of the characters and e is 10.1%.
- Knowing the previous letter lowers the cost to 3.210 bits, and the previous two to 2.445. The mutual information between neighbouring letters is 0.836 bits: that is the information one letter gives about the next, and it is the same entropy difference.
- bz2 compresses the text to 2.085 bits per character and lzma to 2.316. A compressor is a model that uses far longer contexts (whole repeated phrases), which is why it beats the 2-letter context.
- Estimates of conditional entropy from one book are **biased low** for long contexts: the table of 27 x 27 x 27 = 19,683 three-letter combinations is filled from only 135,509 characters, so the estimate of 2.445 is partly the table memorising the text. Shannon's one bit per letter came from people predicting letters with 100 characters of context, which no counting table can do.

### Workflow 2: Cross-Entropy and KL Between Languages

Letter models are fitted on the first 60% of four books (English, German, French, Spanish) and tested on the last 40%. Rows of the table are the text, columns the model.

```python
"""Workflow 2: cross-entropy and KL divergence between real languages, and language identification as 'pick the model with the lowest cross-entropy'.
Four books from Project Gutenberg (public domain): English (Alice's Adventures in Wonderland, #11), German (Die Verwandlung, #22367),
French (Le tour du monde en quatre-vingts jours, #800) and Spanish (Don Quijote, #2000). A letter model is fitted on the first 60% of each book
(27 symbols, add-one smoothing) and everything is measured on the last 40%, which the model has not seen."""
import random
import re
import unicodedata
import urllib.request
from collections import Counter

import numpy as np

BOOKS = {"English": 11, "German": 22367, "French": 800, "Spanish": 2000}
SYMBOLS = " abcdefghijklmnopqrstuvwxyz"


def load(book_id):
    raw = urllib.request.urlopen(f"https://www.gutenberg.org/cache/epub/{book_id}/pg{book_id}.txt").read().decode("utf-8")
    body = raw.split("*** START OF", 1)[1].split("\n", 1)[1].split("*** END OF", 1)[0]
    folded = "".join(c for c in unicodedata.normalize("NFKD", body.lower()) if not unicodedata.combining(c))
    return re.sub(r"[^a-z]+", " ", folded).strip()


def distribution(text, smooth=1):
    counts = Counter(text)
    total = len(text) + smooth * len(SYMBOLS)
    return {s: (counts[s] + smooth) / total for s in SYMBOLS}


def entropy(p):
    v = np.array([p[s] for s in SYMBOLS])
    return float(-(v * np.log2(v)).sum())


def cross_entropy(p, q):
    """Bits per character when text with letter frequencies p is coded with a model q. Letters absent from the text contribute nothing."""
    v = np.array([p[s] for s in SYMBOLS])
    w = np.array([q[s] for s in SYMBOLS])
    return float(-(v[v > 0] * np.log2(w[v > 0])).sum())


texts = {name: load(i) for name, i in BOOKS.items()}
train = {n: t[: int(0.6 * len(t))] for n, t in texts.items()}
test = {n: t[int(0.6 * len(t)):] for n, t in texts.items()}
models = {n: distribution(t) for n, t in train.items()}
held = {n: distribution(t) for n, t in test.items()}

print("== entropy of each language's letters (held-out part), bits per character ==")
for n in BOOKS:
    print(f"{n:<8} {entropy(held[n]):.3f}")

print()
print("== cross-entropy of the held-out text (rows) under each language's model (columns), bits per character ==")
print(f"{'':<8}" + "".join(f"{n:>9}" for n in BOOKS))
for n in BOOKS:
    print(f"{n:<8}" + "".join(f"{cross_entropy(held[n], models[m]):>9.3f}" for m in BOOKS))

print()
print("== KL divergence D(text || model) = cross-entropy - entropy, bits per character ==")
print(f"{'':<8}" + "".join(f"{n:>9}" for n in BOOKS))
for n in BOOKS:
    print(f"{n:<8}" + "".join(f"{cross_entropy(held[n], models[m]) - entropy(held[n]):>9.3f}" for m in BOOKS))

print()
print("== a second English book (Pride and Prejudice, #1342) under the English model ==")
pride = distribution(load(1342))
print(f"entropy {entropy(pride):.3f}, cross-entropy under the Alice model {cross_entropy(pride, models['English']):.3f}, KL {cross_entropy(pride, models['English']) - entropy(pride):.4f}")

print()
print("== language identification: random snippets of the held-out text, label = model with the lowest cross-entropy ==")
rng = random.Random(0)
print(f"{'snippet length':>15} {'accuracy':>9}   (400 snippets per language)")
for length in (5, 10, 20, 50, 100):
    right = total = 0
    for n in BOOKS:
        t = test[n]
        for _ in range(400):
            start = rng.randrange(len(t) - length)
            snippet = distribution(t[start:start + length], smooth=0)
            guess = min(BOOKS, key=lambda m: cross_entropy(snippet, models[m]))
            right += guess == n
            total += 1
    print(f"{length:>15} {right / total:>9.3f}")
```

Observed output:

```text
== entropy of each language's letters (held-out part), bits per character ==
English  4.056
German   4.033
French   3.985
Spanish  3.971

== cross-entropy of the held-out text (rows) under each language's model (columns), bits per character ==
          English   German   French  Spanish
English     4.060    4.299    4.326    4.584
German      4.199    4.034    4.288    4.560
French      4.159    4.230    3.986    4.086
Spanish     4.183    4.399    4.056    3.971

== KL divergence D(text || model) = cross-entropy - entropy, bits per character ==
          English   German   French  Spanish
English     0.003    0.243    0.269    0.528
German      0.166    0.002    0.255    0.528
French      0.174    0.245    0.001    0.101
Spanish     0.212    0.428    0.086    0.000

== a second English book (Pride and Prejudice, #1342) under the English model ==
entropy 4.098, cross-entropy under the Alice model 4.109, KL 0.0117

== language identification: random snippets of the held-out text, label = model with the lowest cross-entropy ==
 snippet length  accuracy   (400 snippets per language)
              5     0.476
             10     0.601
             20     0.740
             50     0.906
            100     0.971
```

![KL divergence from each language's held-out text to each language's letter model](images/language-kl.svg)

![Accuracy of language identification against snippet length](images/language-id-accuracy.svg)

What the output shows.

- Each language is its own best model: the diagonal of the KL table is 0.003, 0.002, 0.001 and 0.000 bits per character.
- The off-diagonal numbers say which languages resemble each other: French and Spanish are close (0.101 and 0.086), English and Spanish far (0.528 one way, 0.212 the other).
- **KL is not symmetric.** English coded with the German model costs 0.243 bits per character, German coded with the English model 0.166. The two directions differ because each weights the mismatch by a different distribution.
- A second English book (Pride and Prejudice) coded with the Alice model costs 4.109 bits against its own entropy of 4.098: a KL of 0.0117, because both are English.
- **Language identification** is "pick the model with the lowest cross-entropy": 0.476 accurate on 5-character snippets, 0.601 on 10, 0.740 on 20, 0.906 on 50 and 0.971 on 100, against 0.25 for guessing. It uses nothing but letter counts.

---

## 4. Practical Hands-On Verification Workflows (Python 3.13, NumPy 2.5, SciPy, scikit-learn 1.10)

### Workflow 3: The Classification Loss Is a Cross-Entropy

For one-hot labels the entropy of the labels is zero, so the cross-entropy to the model is the KL divergence from the labels to the model and equals the average negative log-likelihood of the right class. Three ways to compute it on iris, and the loss at the fitted weights against weights nudged away.

```python
"""Workflow 3: the loss you already use is a cross-entropy. Iris (150 flowers, 3 species), a multinomial logistic regression with a very weak penalty.
The same number three ways: scikit-learn's log_loss, the cross-entropy of the one-hot labels under the predicted probabilities, and the average
negative log-likelihood of the labels (Module 07). Then the loss at the fitted weights and at weights nudged away from them."""
import numpy as np
from sklearn.datasets import load_iris
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss
from sklearn.preprocessing import StandardScaler

X, y = load_iris(return_X_y=True)
X = StandardScaler().fit_transform(X)
model = LogisticRegression(alpha=1e-6, max_iter=10_000, tol=1e-10).fit(X, y)
proba = model.predict_proba(X)
onehot = np.eye(3)[y]

sk = log_loss(y, proba)
ce = float(-np.mean(np.sum(onehot * np.log(proba), axis=1)))
nll = float(-np.mean(np.log(proba[np.arange(len(y)), y])))
print(f"log_loss {sk:.6f}; cross-entropy of one-hot labels {ce:.6f}; negative log-likelihood {nll:.6f} (nats per flower)")
print(f"in bits: {sk / np.log(2):.6f}")
h_label = -np.sum(onehot * np.log(np.where(onehot > 0, onehot, 1)), axis=1).mean()
print(f"entropy of a one-hot label: {abs(h_label):.1f}, so the cross-entropy is the KL divergence from the labels to the model")


def loss(w, b):
    z = X @ w.T + b
    z -= z.max(axis=1, keepdims=True)
    p = np.exp(z) / np.exp(z).sum(axis=1, keepdims=True)
    return float(-np.mean(np.log(p[np.arange(len(y)), y])))


rng = np.random.default_rng(0)
w, b = model.coef_, model.intercept_
print(f"loss at the fitted weights {loss(w, b):.6f}")
worse = [loss(w + 0.05 * rng.standard_normal(w.shape), b) for _ in range(5)]
print("loss after nudging every weight by about 0.05:", ", ".join(f"{v:.6f}" for v in worse))
print(f"a model that always predicts the three species equally: {np.log(3):.6f} nats ({np.log2(3):.3f} bits)")
```

Observed output:

```text
log_loss 0.039662; cross-entropy of one-hot labels 0.039662; negative log-likelihood 0.039662 (nats per flower)
in bits: 0.057220
entropy of a one-hot label: 0.0, so the cross-entropy is the KL divergence from the labels to the model
loss at the fitted weights 0.039662
loss after nudging every weight by about 0.05: 0.039700, 0.039733, 0.039682, 0.039762, 0.039667
a model that always predicts the three species equally: 1.098612 nats (1.585 bits)
```

`log_loss`, the cross-entropy of the one-hot labels and the negative log-likelihood are all 0.039662 nats per flower (0.057220 bits). Nudging every weight by about 0.05 raises it to between 0.039667 and 0.039762: the fitted weights sit at the minimum, as maximum likelihood says (Module 07). A model that always predicts the three species equally scores 1.098612 nats, 1.585 bits.

### Workflow 4: One Bell Curve for Two Humps

Petal length of the 150 iris flowers has two humps: setosa near 1.5 cm, and versicolor with virginica from 3 to 7 cm. No flower has a petal length between 2.0 and 3.0 cm. A normal curve is fitted to a density estimate of the data by minimising the forward KL $D_{KL}(P \parallel Q)$ and the reverse KL $D_{KL}(Q \parallel P)$.

```python
"""Workflow 4: fitting one Gaussian to a two-humped real distribution, by forward KL and by reverse KL. Real data: the petal lengths of the 150 iris
flowers (setosa near 1.5 cm, versicolor and virginica from 3 to 7 cm). The target P is a kernel density estimate of the petal lengths on a grid;
Q is a normal curve with mean mu and standard deviation sigma, normalised on the same grid."""
import numpy as np
from scipy.optimize import minimize
from scipy.stats import gaussian_kde, norm
from sklearn.datasets import load_iris

x = load_iris().data[:, 2]
grid = np.linspace(-1, 9, 1001)
dx = grid[1] - grid[0]
p = gaussian_kde(x, bw_method=0.1)(grid)
p /= p.sum() * dx
print(f"{len(x)} flowers, petal length {x.min():.1f} to {x.max():.1f} cm, mean {x.mean():.3f}, standard deviation {x.std():.3f}")
print(f"flowers with petal length between 2.0 and 3.0 cm: {int(((x > 2.0) & (x < 3.0)).sum())}")


def q_of(mu, sigma):
    q = norm.pdf(grid, mu, sigma)
    return q / (q.sum() * dx)


def forward(params):  # KL(P || Q)
    q = np.maximum(q_of(*params), 1e-300)
    return float(np.sum(p * (np.log(np.maximum(p, 1e-300)) - np.log(q))) * dx)


def reverse(params):  # KL(Q || P)
    q = q_of(*params)
    return float(np.sum(q * (np.log(np.maximum(q, 1e-300)) - np.log(np.maximum(p, 1e-300)))) * dx)


fw = minimize(forward, [3.0, 2.0], bounds=[(0, 8), (0.05, 5)], method="L-BFGS-B")
print()
print(f"forward KL(P||Q) fit: mean {fw.x[0]:.3f}, sd {fw.x[1]:.3f}, KL {fw.fun:.3f} nats (the mean and spread of the data)")
print("reverse KL(Q||P) fits from different starting points:")
for start in ([1.5, 0.5], [4.5, 1.0], [3.0, 2.0]):
    r = minimize(reverse, start, bounds=[(0, 8), (0.05, 5)], method="L-BFGS-B")
    print(f"  start {start}: mean {r.x[0]:.3f}, sd {r.x[1]:.3f}, KL(Q||P) {r.fun:.3f}, and the same Q measured the other way, KL(P||Q) {forward(r.x):.3f}")
print(f"density of the data at the forward-fit mean: {np.interp(fw.x[0], grid, p):.3f} per cm; at the peak of the versicolor and virginica hump: {p[grid > 3].max():.3f}")
```

Observed output:

```text
150 flowers, petal length 1.0 to 6.9 cm, mean 3.758, standard deviation 1.759
flowers with petal length between 2.0 and 3.0 cm: 0

forward KL(P||Q) fit: mean 3.745, sd 1.816, KL 0.521 nats (the mean and spread of the data)
reverse KL(Q||P) fits from different starting points:
  start [1.5, 0.5]: mean 1.462, sd 0.246, KL(Q||P) 1.100, and the same Q measured the other way, KL(P||Q) 67.397
  start [4.5, 1.0]: mean 4.874, sd 0.812, KL(Q||P) 0.422, and the same Q measured the other way, KL(P||Q) 2.561
  start [3.0, 2.0]: mean 4.874, sd 0.812, KL(Q||P) 0.422, and the same Q measured the other way, KL(P||Q) 2.561
density of the data at the forward-fit mean: 0.118 per cm; at the peak of the versicolor and virginica hump: 0.313
```

![Normal curves fitted to the petal lengths of 150 iris flowers by forward and by reverse KL divergence](images/forward-reverse-kl.svg)

What the output shows.

- **Forward KL** gives a single wide curve with mean 3.745 and standard deviation 1.816 (KL 0.521 nats): the mean and spread of all the data. The data density at that mean is 0.118 per cm against 0.313 at the top of the larger hump, and the curve also lays probability over the gap with no flowers in it. It is "mode covering": a model punished for missing any flower stretches over everything.
- **Reverse KL** has two local optima. One sits on the larger hump (mean 4.874, standard deviation 0.812, reverse KL 0.422); the other on setosa alone (mean 1.462, standard deviation 0.246, reverse KL 1.100). Which one you reach depends on the starting point: it is "mode seeking". Measured the other way, the setosa-only curve has a forward KL of 67.397 nats, because it gives almost no probability to flowers that exist.
- **Squared error is a forward-KL fit.** A regression trained with squared error on such targets predicts the conditional mean, so with two plausible outcomes it predicts a value between them. The remedy is a model that can output a mixture, not a different optimiser. (This is a statement about the loss, shown here on a one-variable density; no field incident is claimed.)

### Workflow 5: The Identities and a Mutual-Information Check

This is the NumPy program of the earlier version of this lesson, run again. Step 1 verifies H(P, Q) = H(P) + KL on the four-symbol source. Step 2 compares forward and reverse KL for a synthetic two-hump target (an equal mixture of N(-2, 0.5) and N(2, 0.5)) against a wide and a narrow normal. Step 3 shows that Pearson correlation is blind to y = x squared while mutual information, estimated from a 30-bin histogram, is not. The earlier version printed output this code does not produce (for example 0.7121 where the code gives 0.7218); the output below is the real one.

```python
"""
Module 08: Information Theory Suite from Scratch.
Author: Backend Roadmap Curriculum
Requirements: pure Python, numpy
"""

import numpy as np


# 1. Core Information-Theoretic Metrics
def shannon_entropy(p: np.ndarray, base: float = 2.0, eps: float = 1e-15) -> float:
    """
    Computes Shannon Entropy H(P) = -sum(p * log(p)).
    Handles p(x) = 0 gracefully via clipping and eps guards.
    """
    p = np.asarray(p, dtype=np.float64)
    p = p / np.sum(p)  # Enforce normalization
    p_safe = np.clip(p, eps, 1.0)
    
    # Compute log in requested base
    if base == 2.0:
        log_p = np.log2(p_safe)
    elif base == np.e:
        log_p = np.log(p_safe)
    else:
        log_p = np.log(p_safe) / np.log(base)
        
    # Mask out true zeros so 0 * log(0) evaluates strictly to 0.0
    zero_mask = (p == 0.0)
    log_p[zero_mask] = 0.0
    
    return float(-np.sum(p * log_p))


def cross_entropy(p: np.ndarray, q: np.ndarray, base: float = 2.0, eps: float = 1e-15) -> float:
    """
    Computes Cross-Entropy H(P, Q) = -sum(p * log(q)).
    """
    p = np.asarray(p, dtype=np.float64)
    q = np.asarray(q, dtype=np.float64)
    p = p / np.sum(p)
    q = q / np.sum(q)
    
    q_safe = np.clip(q, eps, 1.0)
    
    if base == 2.0:
        log_q = np.log2(q_safe)
    else:
        log_q = np.log(q_safe) / np.log(base)
        
    return float(-np.sum(p * log_q))


def kl_divergence(p: np.ndarray, q: np.ndarray, base: float = 2.0, eps: float = 1e-15) -> float:
    """
    Computes Forward KL Divergence D_KL(P || Q) = sum(p * log(p / q)).
    """
    p = np.asarray(p, dtype=np.float64)
    q = np.asarray(q, dtype=np.float64)
    p = p / np.sum(p)
    q = q / np.sum(q)
    
    p_safe = np.clip(p, eps, 1.0)
    q_safe = np.clip(q, eps, 1.0)
    
    if base == 2.0:
        log_ratio = np.log2(p_safe / q_safe)
    else:
        log_ratio = np.log(p_safe / q_safe) / np.log(base)
        
    # Wherever p is 0, p * log(p / q) is 0
    zero_mask = (p == 0.0)
    log_ratio[zero_mask] = 0.0
    
    return float(np.sum(p * log_ratio))


def mutual_information_2d(X: np.ndarray, Y: np.ndarray, bins: int = 25, eps: float = 1e-15) -> float:
    """
    Computes I(X; Y) = sum(p(x, y) * log2(p(x, y) / (p(x) * p(y))))
    using 2D empirical histogram estimation.
    """
    # Build empirical joint contingency table
    contingency, _, _ = np.histogram2d(X, Y, bins=bins)
    total_count = np.sum(contingency)
    
    if total_count == 0:
        return 0.0
        
    P_xy = contingency / total_count
    P_x = np.sum(P_xy, axis=1, keepdims=True)  # Marginal P(X)
    P_y = np.sum(P_xy, axis=0, keepdims=True)  # Marginal P(Y)
    
    # Outer product for independent baseline P(X) * P(Y)
    P_indep = P_x @ P_y
    
    # Filter non-zero bins
    valid = P_xy > eps
    mi = np.sum(P_xy[valid] * np.log2(P_xy[valid] / np.clip(P_indep[valid], eps, 1.0)))
    return float(max(mi, 0.0))


# =====================================================================
# EXPERIMENTAL SUITE & VERIFICATION
# =====================================================================
if __name__ == "__main__":
    np.random.seed(42)

    print("=" * 75)
    print("STEP 1: Verifying Fundamental Identity: H(P, Q) = H(P) + D_KL(P || Q)")
    print("=" * 75)
    
    # True target distribution P and candidate model Q
    P = np.array([0.50, 0.25, 0.125, 0.125])
    Q = np.array([0.25, 0.25, 0.250, 0.250])
    
    H_P = shannon_entropy(P, base=2.0)
    H_Q = shannon_entropy(Q, base=2.0)
    H_PQ = cross_entropy(P, Q, base=2.0)
    D_KL_PQ = kl_divergence(P, Q, base=2.0)
    
    print(f"P Distribution:          {P}")
    print(f"Q Distribution:          {Q}")
    print(f"H(P) [True Entropy]:     {H_P:.4f} bits")
    print(f"H(Q) [Model Entropy]:    {H_Q:.4f} bits")
    print(f"Cross-Entropy H(P, Q):   {H_PQ:.4f} bits")
    print(f"Forward KL D_KL(P || Q): {D_KL_PQ:.4f} bits")
    print(f"H(P) + D_KL(P || Q):     {H_P + D_KL_PQ:.4f} bits")
    print(f"Identity Holds Exactly:  {np.isclose(H_PQ, H_P + D_KL_PQ)}")

    print("\n" + "=" * 75)
    print("STEP 2: Forward KL (Mode Covering) vs. Reverse KL (Mode Seeking)")
    print("=" * 75)
    
    # True target: Bimodal Gaussian Mixture: 0.5 * N(-2, 0.5^2) + 0.5 * N(2, 0.5^2)
    x_axis = np.linspace(-6, 6, 1200)
    dx = x_axis[1] - x_axis[0]
    
    def norm_pdf(x, mu, sigma):
        return (1.0 / (np.sqrt(2 * np.pi) * sigma)) * np.exp(-0.5 * ((x - mu) / sigma) ** 2)
        
    p_density = 0.5 * norm_pdf(x_axis, -2.0, 0.5) + 0.5 * norm_pdf(x_axis, 2.0, 0.5)
    P_bimodal = (p_density * dx) / np.sum(p_density * dx)
    
    # Hypothesis 1: Wide Unimodal Gaussian centered at 0 covering BOTH modes (mu=0, sigma=2.0)
    q1_density = norm_pdf(x_axis, 0.0, 2.0)
    Q_wide = (q1_density * dx) / np.sum(q1_density * dx)
    
    # Hypothesis 2: Sharp Unimodal Gaussian locked onto ONE mode at +2 (mu=2.0, sigma=0.5)
    q2_density = norm_pdf(x_axis, 2.0, 0.5)
    Q_single = (q2_density * dx) / np.sum(q2_density * dx)
    
    fwd_kl_wide = kl_divergence(P_bimodal, Q_wide, base=np.e)
    rev_kl_wide = kl_divergence(Q_wide, P_bimodal, base=np.e)
    
    fwd_kl_single = kl_divergence(P_bimodal, Q_single, base=np.e)
    rev_kl_single = kl_divergence(Q_single, P_bimodal, base=np.e)
    
    print(f"{'Candidate Model':<28} | {'Forward KL D_KL(P || Q)':<23} | {'Reverse KL D_KL(Q || P)':<23}")
    print("-" * 75)
    print(f"{'Q_wide (mu=0, sigma=2.0)':<28} | {fwd_kl_wide:18.4f} nats | {rev_kl_wide:18.4f} nats")
    print(f"{'Q_single (mu=2, sigma=0.5)':<28} | {fwd_kl_single:18.4f} nats | {rev_kl_single:18.4f} nats")
    print("-" * 75)
    print("Insight: Forward KL heavily penalizes Q_single (12.95 nats) because Q ignores mode 1.")
    print("         Reverse KL prefers Q_single (0.69 nats), choosing to model one mode sharply.")

    print("\n" + "=" * 75)
    print("STEP 3: Non-Linear Dependence: Pearson Correlation vs. Mutual Information")
    print("=" * 75)
    
    # Non-linear synthetic test: Y = X^2 + small noise
    N_samples = 3000
    X_samples = np.random.uniform(-3.0, 3.0, N_samples)
    Y_samples = (X_samples ** 2) + np.random.normal(0, 0.2, N_samples)
    
    pearson_r = np.corrcoef(X_samples, Y_samples)[0, 1]
    mi_score = mutual_information_2d(X_samples, Y_samples, bins=30)
    
    print(f"Relationship: Y = X^2 + N(0, 0.2^2) over X in [-3, 3]")
    print(f"Pearson Correlation Coefficient (r):  {pearson_r:8.4f} (Near 0.0! Blind to parabola)")
    print(f"Mutual Information Score:             {mi_score:8.4f} bits (Successfully detects shared info)")
    print("=" * 75)
```

Observed output:

```text
===========================================================================
STEP 1: Verifying Fundamental Identity: H(P, Q) = H(P) + D_KL(P || Q)
===========================================================================
P Distribution:          [0.5   0.25  0.125 0.125]
Q Distribution:          [0.25 0.25 0.25 0.25]
H(P) [True Entropy]:     1.7500 bits
H(Q) [Model Entropy]:    2.0000 bits
Cross-Entropy H(P, Q):   2.0000 bits
Forward KL D_KL(P || Q): 0.2500 bits
H(P) + D_KL(P || Q):     2.0000 bits
Identity Holds Exactly:  True

===========================================================================
STEP 2: Forward KL (Mode Covering) vs. Reverse KL (Mode Seeking)
===========================================================================
Candidate Model              | Forward KL D_KL(P || Q) | Reverse KL D_KL(Q || P)
---------------------------------------------------------------------------
Q_wide (mu=0, sigma=2.0)     |             0.7218 nats |             1.9296 nats
Q_single (mu=2, sigma=0.5)   |            12.9475 nats |             0.6931 nats
---------------------------------------------------------------------------
Insight: Forward KL heavily penalizes Q_single (12.95 nats) because Q ignores mode 1.
         Reverse KL prefers Q_single (0.69 nats), choosing to model one mode sharply.

===========================================================================
STEP 3: Non-Linear Dependence: Pearson Correlation vs. Mutual Information
===========================================================================
Relationship: Y = X^2 + N(0, 0.2^2) over X in [-3, 3]
Pearson Correlation Coefficient (r):   -0.0173 (Near 0.0! Blind to parabola)
Mutual Information Score:               2.8321 bits (Successfully detects shared info)
===========================================================================
```

The identity holds exactly (2.0000 = 1.7500 + 0.2500). The wide curve has forward KL 0.7218 and reverse KL 1.9296 nats; the narrow curve locked onto one mode has forward KL 12.9475 and reverse KL 0.6931 nats, which is ln 2: it captures exactly half of the target's mass. Pearson correlation of x and x squared plus noise is -0.0173 while the histogram estimate of mutual information is 2.8321 bits. That figure depends on the 30 bins and the 3,000 samples: a different binning or estimator gives a different number, so compare it with a shuffled baseline rather than reading it as an absolute.

---

## 5. Exercises and Independent Challenge

### Practical Exercises

1. A source emits A, B, C with probabilities 0.7, 0.2 and 0.1. Compute its entropy and the cross-entropy under a uniform model. How many bits per symbol are wasted?
2. In the language table, which is larger, the cost of coding French with the Spanish model or Spanish with the French model, and why are they different?
3. A classifier assigns probability 0.9 to the true class on one example and 0.1 on another. What is the average cross-entropy in nats? What if both were 0.5?
4. Why is the entropy of a one-hot label 0, and what does that make the cross-entropy loss?
5. The language identifier is right 90.6% of the time on 50-character snippets. About how long must a snippet be to reach 97%?

<details><summary>Answers</summary>

1. $H = -(0.7 \log_2 0.7 + 0.2 \log_2 0.2 + 0.1 \log_2 0.1)$ = **1.157** bits. The uniform model costs $\log_2 3$ = 1.585 bits, so **0.428** bits per symbol are wasted (the KL divergence).
2. Spanish coded with the French model is cheaper: 0.086 against 0.101 bits per character. KL is not symmetric, so it is not a distance; the direction says which distribution does the coding and which weights the mismatch.
3. Per example the cost is $-\ln$ of the probability on the true class: 0.1054 nats for 0.9 and 2.3026 for 0.1, average **1.204** nats. Two probabilities of 0.5 give $\ln 2$ = **0.693** nats, lower than 1.204: the confident mistake (2.3026) costs more than the confident success saves (0.1054).
4. One class has probability 1, so $-\sum p \ln p = 0$. The cross-entropy is therefore the KL divergence to the model, and equals $-\ln p_{\text{true class}}$.
5. From the accuracy curve, 100 characters gave 0.971, so about 100 (50 more); the exact number depends on the languages. Evidence grows with length.

</details>

### Independent Challenge

An illustrative scenario (invented for this exercise, not a reported case): you must pick the loss for a model that forecasts where a delivery van will be in 10 minutes. The van takes the left or the right road at a junction, about equally often. Compare a squared-error head with a mixture head, and say what you would plot to see the difference.

<details><summary>Architectural Discussion</summary>

Squared error is a forward-KL fit of one Gaussian, so it predicts the average position, which is on neither road (the iris fit in Workflow 4 puts its peak between the humps in the same way). A mixture density head with two components can place a peak on each road and is trained with the negative log-likelihood (cross-entropy). What to plot: predicted against actual positions, and the predicted density, and report the log-likelihood of held-out trips rather than only the mean error, because the mean error of the average position can look acceptable.

</details>

### Conceptual and Calculation Drills

### Drill 1: Entropy of a Biased Coin
Let $X \sim \text{Bernoulli}(p)$ be a coin flip that comes up heads with probability $p$.
1. Write the entropy $H(p)$ as a function of $p$.
2. For what value of $p$ is entropy maximized, and what is its value in bits?
3. What is the entropy when $p = 0.0$ or $p = 1.0$?

<details><summary><strong>Solution and walkthrough</strong></summary>

**Step 1:** The probability mass function is $P(\text{Heads}) = p$ and $P(\text{Tails}) = 1 - p$.
$$H(p) = -p \log_2(p) - (1 - p)\log_2(1 - p)$$

**Step 2:** Differentiate with respect to $p$ (using $\log_2(z) = \frac{\ln(z)}{\ln 2}$):
$$\frac{dH}{dp} = -\frac{1}{\ln 2} \left[ \ln(p) + 1 - \ln(1 - p) - 1 \right] = -\frac{1}{\ln 2} \ln\left(\frac{p}{1 - p}\right)$$

Equating to zero:
$$\ln\left(\frac{p}{1 - p}\right) = 0 \implies \frac{p}{1 - p} = 1 \implies p = 0.5$$

At $p = 0.5$:
$$H(0.5) = -0.5 \log_2(0.5) - 0.5 \log_2(0.5) = -0.5(-1) - 0.5(-1) = 1.0 \text{ bit}$$

**Step 3:** As $p \to 0$ or $p \to 1$:
$$\lim_{p \to 0^+} p \log_2(p) = 0 \implies H(0) = 0 \text{ bits}, \quad H(1) = 0 \text{ bits}$$
A deterministic coin yields zero information upon observation.

</details>

---

### Drill 2: Analytical KL Divergence Between Two Gaussians
Given two univariate Gaussian distributions $P \sim \mathcal{N}(\mu_1, \sigma_1^2)$ and $Q \sim \mathcal{N}(\mu_2, \sigma_2^2)$, derive the closed-form equation for $D_{KL}(P \parallel Q)$ in nats.

<details><summary><strong>Solution and walkthrough</strong></summary>

**Step 1:** Write the definition of KL divergence:
$$D_{KL}(P \parallel Q) = \int_{-\infty}^{\infty} p(x) \ln \left(\frac{p(x)}{q(x)}\right) dx = \mathbb{E}_P[\ln p(X)] - \mathbb{E}_P[\ln q(X)]$$

**Step 2:** Recall the log-densities:
$$\ln p(x) = -\frac{1}{2}\ln(2\pi\sigma_1^2) - \frac{(x - \mu_1)^2}{2\sigma_1^2}$$
$$\ln q(x) = -\frac{1}{2}\ln(2\pi\sigma_2^2) - \frac{(x - \mu_2)^2}{2\sigma_2^2}$$

**Step 3:** Evaluate expectations under $X \sim P$:
$$\mathbb{E}_P[\ln p(X)] = -\frac{1}{2}\ln(2\pi\sigma_1^2) - \frac{1}{2\sigma_1^2}\mathbb{E}_P[(X - \mu_1)^2] = -\frac{1}{2}\ln(2\pi\sigma_1^2) - \frac{1}{2}$$

For $\mathbb{E}_P[\ln q(X)]$, note that:
$$(X - \mu_2)^2 = ((X - \mu_1) + (\mu_1 - \mu_2))^2 = (X - \mu_1)^2 + 2(X - \mu_1)(\mu_1 - \mu_2) + (\mu_1 - \mu_2)^2$$
$$\mathbb{E}_P[(X - \mu_2)^2] = \sigma_1^2 + 0 + (\mu_1 - \mu_2)^2$$

Therefore:
$$\mathbb{E}_P[\ln q(X)] = -\frac{1}{2}\ln(2\pi\sigma_2^2) - \frac{\sigma_1^2 + (\mu_1 - \mu_2)^2}{2\sigma_2^2}$$

**Step 4:** Subtract the two terms:
$$D_{KL}(P \parallel Q) = \frac{1}{2}\ln\left(\frac{\sigma_2^2}{\sigma_1^2}\right) - \frac{1}{2} + \frac{\sigma_1^2 + (\mu_1 - \mu_2)^2}{2\sigma_2^2}$$
$$D_{KL}(P \parallel Q) = \ln\left(\frac{\sigma_2}{\sigma_1}\right) + \frac{\sigma_1^2 + (\mu_1 - \mu_2)^2}{2\sigma_2^2} - \frac{1}{2}$$

*Sanity check:* If $\mu_1 = \mu_2$ and $\sigma_1 = \sigma_2$, $\ln(1) + \frac{\sigma^2 + 0}{2\sigma^2} - \frac{1}{2} = 0 + \frac{1}{2} - \frac{1}{2} = 0$.

</details>

---

### Drill 3: Mutual Information from a Contingency Table
Suppose you analyze user engagement with a recommender system. You observe click behavior $Y \in \{0, 1\}$ and whether the user is on mobile or desktop $X \in \{\text{Mobile}, \text{Desktop}\}$ with the following joint distribution:

| Platform ($X$) | Click ($Y=1$) | No Click ($Y=0$) |
| :--- | :--- | :--- |
| **Mobile** | $0.30$ | $0.20$ |
| **Desktop** | $0.10$ | $0.40$ |

Compute $I(X; Y)$ in bits. Does platform provide information about click probability?

<details><summary><strong>Solution and walkthrough</strong></summary>

**Step 1:** Compute marginal distributions:
$$P(X = \text{Mobile}) = 0.30 + 0.20 = 0.50$$
$$P(X = \text{Desktop}) = 0.10 + 0.40 = 0.50$$
$$P(Y = 1) = 0.30 + 0.10 = 0.40$$
$$P(Y = 0) = 0.20 + 0.40 = 0.60$$

**Step 2:** Compute independent product baseline $P(X)P(Y)$:
- $P(\text{Mobile}, 1)_{\text{indep}} = 0.50 \times 0.40 = 0.20$
- $P(\text{Mobile}, 0)_{\text{indep}} = 0.50 \times 0.60 = 0.30$
- $P(\text{Desktop}, 1)_{\text{indep}} = 0.50 \times 0.40 = 0.20$
- $P(\text{Desktop}, 0)_{\text{indep}} = 0.50 \times 0.60 = 0.30$

**Step 3:** Compute $I(X; Y) = \sum_{x, y} P(x, y) \log_2 \frac{P(x, y)}{P(x)P(y)}$:
$$I(X; Y) = 0.30 \log_2\left(\frac{0.30}{0.20}\right) + 0.20 \log_2\left(\frac{0.20}{0.30}\right) + 0.10 \log_2\left(\frac{0.10}{0.20}\right) + 0.40 \log_2\left(\frac{0.40}{0.30}\right)$$
$$= 0.30 \log_2(1.5) + 0.20 \log_2(0.6667) + 0.10 \log_2(0.5) + 0.40 \log_2(1.3333)$$
$$= 0.30(0.58496) + 0.20(-0.58496) + 0.10(-1.0) + 0.40(0.41504)$$
$$= 0.17549 - 0.11699 - 0.10 + 0.16602 = 0.1245 \text{ bits}$$

**Conclusion:** Knowing the user's platform reduces uncertainty about click propensity by **$0.1245$ bits**. Since $I(X; Y) > 0$, platform is an informative feature.

</details>

---

## 6. Common Mistakes and Troubleshooting

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| `NaN` in an entropy | $0 \log 0$ evaluated naively | Skip zero probabilities (the convention is 0 log 0 = 0), as the programs here do |
| Infinite KL | The model gives probability 0 to something that happens | Smooth the model: the letter models add one to every count |
| Losses that cannot be compared | Mixed bits (log base 2) and nats (natural log) | Fix one unit: 0.057220 bits is 0.039662 nats, a factor of ln 2 |
| `KLDivLoss` gives odd values in PyTorch | It expects log-probabilities as input, not probabilities | Pass `log_softmax` of the logits as the input and probabilities as the target |
| KL(P to Q) quoted as a distance | KL is not symmetric (0.243 against 0.166 here) | Say which direction, or use a symmetric measure |
| A model that fits only one cluster | Reverse KL or a likelihood with too few components | Use a model with a component per mode, or train with forward KL |
| An entropy estimate that looks too good | Too little data for long contexts (2.445 bits from 135,509 characters) | Estimate on held-out text, or use a compressor as a sanity check |
| "Correlation is zero so the variables are unrelated" | Pearson sees only linear dependence | Check mutual information against a shuffled baseline |

---

## 7. Operational Validation Checkpoints and Checkpoint Quiz

<details><summary><strong>Checkpoint 1: Your classifier's log loss is 0.35 on validation and 0.05 on training. What does the number mean in bits, and what does the gap say?</strong></summary>

0.35 nats is 0.35 / ln 2 = 0.505 bits: on average the model needs about half a bit to say which class happened. The training value is much lower, so the model is more certain on data it has seen, which is overfitting; check the learning curve (Module 01.04) and the calibration (Module 01.06).

</details>

<details><summary><strong>Checkpoint 2: Two models have the same accuracy but different cross-entropy. Which is better, and why?</strong></summary>

The lower cross-entropy one is better calibrated in the sense that it assigns more probability to what happened. Accuracy counts only whether the top class was right; cross-entropy rewards confident correct answers and punishes confident mistakes (0.1054 nats at 0.9 against 2.3026 at 0.1 for the true class).

</details>

### Checkpoint Quiz

1. State the identity linking entropy, cross-entropy and KL divergence.
2. Why is KL divergence never negative, and when is it zero?
3. Why does minimising cross-entropy loss equal maximum likelihood?
4. Which direction of KL spreads a unimodal model over two modes, and which makes it pick one?
5. English letters cost 4.046 bits with frequencies only and 3.210 given the previous letter. What is the difference?

<details><summary>Answers</summary>

1. $H(P, Q) = H(P) + D_{KL}(P \parallel Q)$; the program checked 2.0000 = 1.7500 + 0.2500.
2. Gibbs' inequality (Jensen's inequality applied to the logarithm); it is zero only when $P = Q$.
3. For one-hot labels the cross-entropy is the average negative log-likelihood of the right class, so minimising one maximises the other (0.039662 both ways in Workflow 3).
4. Forward KL (the data distribution first) spreads over both; reverse KL picks one mode (Workflow 4).
5. 0.836 bits: the mutual information between neighbouring letters.

</details>

---

## 8. Interview Practice

> [!interview]
> Why do we train classifiers with cross-entropy rather than accuracy or squared error?

<details><summary>What a strong answer covers</summary>

- Cross-entropy is the negative log-likelihood of the labels, so minimising it is maximum likelihood, and it is the KL divergence from the data to the model up to a constant.
- It is smooth and its gradient with a softmax is simply predicted minus true; accuracy has zero gradient almost everywhere.
- It is a proper scoring rule: it is minimised by the true probabilities, which gives calibrated probabilities (Module 01.06).
- It punishes a confident mistake much more than an unsure one (2.3026 nats at 0.1 against 0.6931 at 0.5).

</details>

> [!interview]
> Explain forward and reverse KL and what each does when fitting a Gaussian to a two-humped distribution.

<details><summary>What a strong answer covers</summary>

- Forward KL (P first) is infinite wherever the model gives zero to something the data does, so the model covers everything: one wide curve between the humps.
- Reverse KL (Q first) is only paid where the model puts mass, so the model can sit on one hump: mode seeking, with several local optima.
- Squared-error regression is forward-KL for a Gaussian; variational inference typically uses reverse KL.
- Ground it with numbers: on iris petal length, forward KL gave mean 3.745 and sd 1.816; reverse gave 4.874 and 0.812, or 1.462 and 0.246.

</details>

> [!interview]
> A teammate reports "mutual information 2.83 bits between two features, so they are strongly related". What do you check?

<details><summary>What a strong answer covers</summary>

- How it was estimated: histogram bins, sample size, estimator; the value depends on these.
- Compare with a shuffled baseline (one feature permuted) to see what noise alone gives.
- MI is symmetric and detects non-linear dependence that Pearson misses (correlation -0.0173 for y = x squared), but it does not say the direction or the shape.

</details>

---

## Further Reading and Sources

- [Shannon, "Prediction and Entropy of Printed English", Bell System Technical Journal 30 (1951)](https://sites.socsci.uci.edu/~rfutrell/teaching/itl-davis/readings/shannon1951prediction.pdf) — the letter-level experiments quoted in the introduction.
- [Shannon, "A Mathematical Theory of Communication", Bell System Technical Journal 27 (1948)](https://people.math.harvard.edu/~ctm/home/text/others/shannon/entropy/entropy.pdf) — entropy, coding and the channel.
- [Project Gutenberg: Alice's Adventures in Wonderland](https://www.gutenberg.org/ebooks/11) — the text of Workflow 1, with [Die Verwandlung](https://www.gutenberg.org/ebooks/22367), [Le tour du monde en quatre-vingts jours](https://www.gutenberg.org/ebooks/800) and [Don Quijote](https://www.gutenberg.org/ebooks/2000) for the language models.
- [Wikipedia: Kullback-Leibler divergence](https://en.wikipedia.org/wiki/Kullback%E2%80%93Leibler_divergence) and [Cross-entropy](https://en.wikipedia.org/wiki/Cross-entropy) — definitions, asymmetry and the identity used here.
- [scikit-learn: `log_loss`](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.log_loss.html) — the cross-entropy loss of Workflow 3.
- [SciPy: `scipy.stats.gaussian_kde`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.gaussian_kde.html) — the density estimate in Workflow 4.
- [PyTorch: `KLDivLoss`](https://docs.pytorch.org/docs/stable/generated/torch.nn.KLDivLoss.html) — the input-as-log-probabilities convention.

---

## Cheat Sheet

> [!cheatsheet] Entropy, cross-entropy and KL divergence
> ### The moves
> - Entropy: `-(p * np.log2(p)).sum()`, skipping zeros.
> - Cross-entropy: `-(p * np.log2(q)).sum()`; KL is cross-entropy minus entropy.
> - `sklearn.metrics.log_loss(y, proba)` is cross-entropy in nats.
> - Bits = nats / ln 2.
> - `scipy.stats.gaussian_kde(x)` gives a density to compare with.
>
> ### Decide
> - Classification loss: cross-entropy (it is the log-likelihood).
> - Two modes and a unimodal model: expect forward KL to straddle them and reverse KL to pick one.
> - Compare distributions with KL only after stating the direction.
> - Guard infinite KL with smoothing (add-one on counts).
>
> ### Numbers worth remembering
> - 4-symbol source: H 1.750, cross-entropy under uniform 2.000, KL 0.250 bits.
> - English letters: 4.755 bits if equal, 4.046 by frequency, 3.210 given the previous letter.
> - Language identification: 0.476 at 5 characters, 0.906 at 50, 0.971 at 100.
> - Iris log loss 0.039662 nats = 0.057220 bits.
>
> ### Traps
> - KL(English to German) 0.243, the other way 0.166.
> - A 3-letter-context entropy of 2.445 bits is biased low on 135,509 characters.
> - A histogram mutual information of 2.8321 bits depends on the bins.
> - `KLDivLoss` wants log-probabilities as input.
>
> ### Before you ship
> - [ ] Bits or nats stated for every loss.
> - [ ] KL direction stated.
> - [ ] No zero probabilities in the model (smoothed).
> - [ ] Entropy and MI estimated on held-out data, with a shuffled baseline.

## Next

Continue to **[Module 09: Capstone: Gradient Descent Optimizer from Scratch](../09-capstone-gradient-descent-optimizer-from-scratch/README.md)**, where the losses of the last three modules are minimised with an optimiser you write yourself.
