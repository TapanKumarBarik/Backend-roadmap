# Naive Bayes: Gaussian and Multinomial

## What You Will Learn

- Compute the probability that a message is spam from a table of word counts, by hand, with Bayes' theorem, and say exactly what the "naive" assumption is.
- Fix the zero-count failure with Laplace smoothing, and fit Gaussian and multinomial naive Bayes from scratch with the standard library and with scikit-learn, checking that they agree.
- Measure how over-confident naive Bayes probabilities are, and what copying a column does to them, instead of assuming it.

## Before You Start

- [Probability Distributions and Bayes' Theorem](../../02-math-for-machine-learning/06-probability-distributions-and-bayes-theorem/README.md) for conditional probability and Bayes' theorem. This lesson re-derives the one line it needs from a table of counts.
- [Logistic Regression and Odds Ratios](../04-logistic-regression-and-odds-ratios/README.md) for the idea of a model that outputs a probability, and for log-odds (section 13).
- [Train, Validation and Test Splits](../../01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md) for why a score is computed on rows the model was not fitted on.
- Only for section 9: [Probability Calibration](../../01-ml-foundations-and-evaluation/06-probability-calibration-and-error-analysis/README.md) for what "calibrated" means; this lesson explains it again in one paragraph.
- You need to read short Python programs: lists, dictionaries, `for` loops and functions.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---|---|
| Core | In 60 Seconds, Why This Matters, and sections 1 to 4 | about 11 minutes | Classify a message by hand from word counts and from a numeric column, and explain independence, smoothing and logarithms |
| Hands-on | 5 to 12, and Practice | about 19 minutes, plus running the programs | Write it from scratch, use scikit-learn's, and measure its accuracy, over-confidence and alpha |
| Advanced | 13 and 14, and the advanced practice | optional, about 5 minutes | Show that naive Bayes is a linear model in log space, and explain why it classifies well while estimating probabilities badly |

Reading time counts the prose at 210 words a minute, with code and its output left out; running the programs and the practice take longer.

## In 60 Seconds

Naive Bayes classifies by counting. For each class it records how often each word occurs (or the mean and spread of each number), multiplies those frequencies for the message in front of it, weights the result by how common the class is, and picks the biggest score. The multiplication is only right if the words are independent given the class, which is almost never true: that is the "naive" part, and it is why the model is fast and works with few examples and thousands of columns, and also why its probabilities cannot be taken at face value.

| Step | What happens | In the spam example of section 1 |
|---|---|---|
| Count | How many messages of each class contain each word | "free" is in 3 of 3 spam and 1 of 5 other messages |
| Multiply | Combine the words as if independent | "free now": spam score 0.2500, other 0.0250 |
| Compare | Normalise the two scores | P(spam) = 0.9091 |

You reach for it as a fast baseline for text and count data. The number that tells you it worked is the accuracy on held-out rows; the one that warns you is the log loss: on the breast-cancer data naive Bayes scored 0.938 with a log loss of 0.604, logistic regression 0.979 and 0.074.

> [!TIP]
> **The Golden Rule of Naive Bayes:** Use it for its answers, not for its probabilities. Count per class, multiply as if the columns were independent, add logarithms instead of multiplying, add a small constant to every count so that nothing is ever impossible, and if you need a probability, check it on held-out rows or calibrate it.

---

## Why This Matters (Core)

You run a mail service and want to flag spam. You have a few labelled messages and want a model today that is easy to explain and that you fit by counting. Naive Bayes is that model: one pass over the data, and the result is a table of word frequencies per class that a person can read. It is the clearest model built directly from Bayes' theorem, a cheap baseline (0.972 on the wine data and 0.899 on digits, section 8), and its weakness, over-confident probabilities, is one that many models share and this one lets you see.

> **A constructed scenario, not a documented incident.** The mail service and the eight messages of sections 1 to 4 are invented so that the arithmetic fits on a page. Sections 8 to 10 use data sets that ship with scikit-learn, and section 11 a simulated corpus that says so.

## 1. Count First (Core)

Eight messages, each reduced to a few words, labelled spam or not spam ("ham"):

| # | Words | Label |
|:---:|:---|:---:|
| 1 | free win now | spam |
| 2 | win free free | spam |
| 3 | free now | spam |
| 4 | meeting report | ham |
| 5 | lunch meeting | ham |
| 6 | report now lunch | ham |
| 7 | free lunch meeting | ham |
| 8 | meeting report lunch | ham |

**Your turn.** A new message contains the word "free". Looking only at the table, how likely is it to be spam?

<details><summary>Answer</summary>

Four messages contain "free" (1, 2, 3 and 7) and three are spam: 3 / 4 = 0.75, written P(spam | free), "the probability of spam given the word free".

</details>

Bayes' theorem gives the same number by a route that keeps working when counting stops being possible. The program takes both:

```python
"""Naive Bayes starts with counting: eight constructed messages, one word, then two words.

Standard library only, so it runs in the page. The messages are constructed for this lesson, not real mail.
"""

# (words in the message, is it spam?)
messages = [
    ("free win now", True),
    ("win free free", True),
    ("free now", True),
    ("meeting report", False),
    ("lunch meeting", False),
    ("report now lunch", False),
    ("free lunch meeting", False),
    ("meeting report lunch", False),
]
n = len(messages)
n_spam = sum(spam for _, spam in messages)
print(f"{n} messages, {n_spam} spam, {n - n_spam} not spam (ham)")

# One word. Count how many messages contain "free", split by label.
with_free = [spam for text, spam in messages if "free" in text.split()]
print(f"\nmessages containing 'free': {len(with_free)}, of which spam: {sum(with_free)}")
print(f"counting directly:  P(spam | free) = {sum(with_free)} / {len(with_free)} = {sum(with_free) / len(with_free):.4f}")

# The same number through Bayes' theorem: P(spam | free) = P(free | spam) * P(spam) / P(free)
p_spam = n_spam / n
p_free_given_spam = sum(1 for text, spam in messages if spam and "free" in text.split()) / n_spam
p_free_given_ham = sum(1 for text, spam in messages if not spam and "free" in text.split()) / (n - n_spam)
p_free = p_free_given_spam * p_spam + p_free_given_ham * (1 - p_spam)
print(f"Bayes' theorem:     P(free | spam) = {p_free_given_spam:.4f}, P(spam) = {p_spam:.4f}, P(free) = {p_free:.4f}")
print(f"                    P(spam | free) = {p_free_given_spam * p_spam / p_free:.4f}")

# Two words, "free" and "now". Counted directly, then with the naive shortcut.
both = [spam for text, spam in messages if {"free", "now"} <= set(text.split())]
print(f"\nmessages containing both 'free' and 'now': {len(both)}, of which spam: {sum(both)}")
print(f"counting directly:  P(spam | free, now) = {sum(both)} / {len(both)} = {sum(both) / len(both):.4f}")


def share(word, label):
    rows = [text for text, spam in messages if spam == label]
    return sum(word in text.split() for text in rows) / len(rows)


# Naive: treat the two words as independent given the label, so multiply the one-word shares.
score_spam = p_spam * share("free", True) * share("now", True)
score_ham = (1 - p_spam) * share("free", False) * share("now", False)
print(f"naive shortcut:     spam score {p_spam:.3f} * {share('free', True):.3f} * {share('now', True):.3f} = {score_spam:.4f}")
print(f"                    ham score  {1 - p_spam:.3f} * {share('free', False):.3f} * {share('now', False):.3f} = {score_ham:.4f}")
print(f"                    P(spam | free, now) = {score_spam / (score_spam + score_ham):.4f}")
```

**Observed output (Python 3.13.14, standard library only; the Run button in the page prints the same text):**

```text
8 messages, 3 spam, 5 not spam (ham)

messages containing 'free': 4, of which spam: 3
counting directly:  P(spam | free) = 3 / 4 = 0.7500
Bayes' theorem:     P(free | spam) = 1.0000, P(spam) = 0.3750, P(free) = 0.5000
                    P(spam | free) = 0.7500

messages containing both 'free' and 'now': 2, of which spam: 2
counting directly:  P(spam | free, now) = 2 / 2 = 1.0000
naive shortcut:     spam score 0.375 * 1.000 * 0.667 = 0.2500
                    ham score  0.625 * 0.200 * 0.200 = 0.0250
                    P(spam | free, now) = 0.9091
```

What to notice:

- **Both routes give 0.7500.** Bayes' theorem needs three easy counts: P(free | spam) = 3 / 3, the prior P(spam) = 3 / 8 and P(free) = 4 / 8.
- **For two words they differ:** counting gives 1.0000 (from two messages), the naive shortcut 0.9091, explained next.

**Try it.** *Predict* P(spam | lunch), then change `"free"` to `"lunch"` in the program and run it.

<details><summary>Answer</summary>

"lunch" is in four messages, all ham, so the count says 0.0000: certainty from four messages, which section 3 fixes.

</details>

## 2. Bayes' Theorem and the "Naive" Step (Core)

**The problem.** A vocabulary of $V$ words has $2^V$ combinations, and almost none will ever appear in a training set, so we cannot count messages that match a new one exactly.

**The numbers.** The counts of section 1, for the message "free now":

| | Spam (3 messages) | Ham (5 messages) |
|---|---:|---:|
| contain "free" | 3 | 1 |
| contain "now" | 2 | 1 |

**The formula.** The chance of a class given the words is proportional to the chance of the class times the chance of the words given the class. The naive step is to write the chance of several words as a product of the chance of each word alone:

$$P(c \mid w_1, \dots, w_k) \;\propto\; P(c)\,\prod_{i=1}^{k} P(w_i \mid c)$$

| Symbol | Meaning |
|:---:|:---|
| $c$ | a class: spam or ham |
| $w_1, \dots, w_k$ | the words of the message |
| $P(c)$ | the prior: the share of training messages in class $c$ |
| $P(w_i \mid c)$ | the likelihood of one word: the share of class-$c$ messages that contain it |
| $\propto$ | "is proportional to": the scores are divided by their sum at the end |

**The substitution.** For "free now": spam $= \tfrac{3}{8} \times \tfrac{3}{3} \times \tfrac{2}{3} = 0.2500$ and ham $= \tfrac{5}{8} \times \tfrac{1}{5} \times \tfrac{1}{5} = 0.0250$. Divide by the sum, 0.2750: P(spam) $= 0.2500 / 0.2750 = 0.9091$, the number the program printed.

**What the number means.**

- *What is naive about it?* The product is exactly right only if, inside the spam messages, seeing "free" tells you nothing about whether "now" is there. Real words are not like that, so the shortcut is wrong, and section 10 measures by how much.
- *What does it buy?* $V$ numbers per class instead of $2^V$ combinations.
- *Why a prior?* With no words at all the best guess is the commoner class.

## 3. Counting Words, and Why Zero Is a Problem (Core)

For text it is better to count how often each word appears: the **multinomial** model treats every word of a message as one draw from its class's word frequencies.

**The numbers.** The word counts of the 3 spam and 5 ham messages:

| Class | free | win | now | meeting | report | lunch | Total words |
|:---|---:|---:|---:|---:|---:|---:|---:|
| spam | 4 | 2 | 2 | 0 | 0 | 0 | 8 |
| ham | 1 | 0 | 1 | 4 | 3 | 4 | 13 |

**The formula.** The probability of a word in a class is its share of the class's words, with a constant $\alpha$ added to every count so that no word is ever impossible:

$$P(w \mid c) = \frac{N_{c,w} + \alpha}{N_c + \alpha V}$$

| Symbol | Meaning |
|:---:|:---|
| $N_{c,w}$ | how many times word $w$ appears in the messages of class $c$ |
| $N_c$ | the total number of words in class $c$ |
| $V$ | the number of different words in the vocabulary (here 6) |
| $\alpha$ | the smoothing constant: 0 is plain counting, 1 is Laplace smoothing |

**The substitution.** "meeting" never occurs in spam. With $\alpha = 0$ its probability is $0 / 8 = 0$; with $\alpha = 1$ it is $(0 + 1) / (8 + 1 \times 6) = 1/14 = 0.0714$. The denominator grows by $\alpha V$ so that the probabilities still add up to 1.

**Why zero is a failure.** One factor of 0 makes the whole product 0, however strongly the other words point to spam: a word never seen in a class vetoes that class. The program scores three messages with and without smoothing:

```python
"""Multinomial naive Bayes by hand: word counts per class, with and without Laplace smoothing.

Standard library only, so it runs in the page. The messages are constructed for this lesson.
"""
from math import prod

messages = [
    ("free win now", "spam"), ("win free free", "spam"), ("free now", "spam"),
    ("meeting report", "ham"), ("lunch meeting", "ham"), ("report now lunch", "ham"),
    ("free lunch meeting", "ham"), ("meeting report lunch", "ham"),
]
vocabulary = ["free", "win", "now", "meeting", "report", "lunch"]
classes = ["spam", "ham"]

count = {c: {w: 0 for w in vocabulary} for c in classes}
n_messages = {c: 0 for c in classes}
for text, label in messages:
    n_messages[label] += 1
    for word in text.split():
        count[label][word] += 1
total = {c: sum(count[c].values()) for c in classes}

print("word counts per class")
print(f"{'':6s}" + "".join(f"{w:>9s}" for w in vocabulary) + "   total words")
for c in classes:
    print(f"{c:6s}" + "".join(f"{count[c][w]:9d}" for w in vocabulary) + f"{total[c]:12d}")
print(f"messages per class: {n_messages}")


def word_prob(word, label, alpha):
    """Share of the class's words that are `word`, with alpha added to every count."""
    return (count[label][word] + alpha) / (total[label] + alpha * len(vocabulary))


def scores(text, alpha):
    """Unnormalised score of each class: prior times the product of word probabilities (a word counts once per time it appears)."""
    return {c: n_messages[c] / len(messages) * prod(word_prob(w, c, alpha) for w in text.split()) for c in classes}


def report(text, alpha):
    s = scores(text, alpha)
    z = sum(s.values())
    posterior = f"P(spam) = {s['spam'] / z:.4f}" if z > 0 else "both scores are 0: no answer"
    print(f"  alpha={alpha:g}: spam score {s['spam']:.3e}, ham score {s['ham']:.3e}  ->  {posterior}")


print("\nword probabilities for the class spam: without smoothing, then with alpha = 1")
print(f"{'word':8s}{'count':>6s}{'alpha=0':>10s}{'alpha=1':>10s}")
for w in vocabulary:
    print(f"{w:8s}{count['spam'][w]:6d}{word_prob(w, 'spam', 0):10.4f}{word_prob(w, 'spam', 1):10.4f}")

for text in ("free now", "meeting report", "win meeting"):
    print(f"\nmessage: '{text}'")
    report(text, 0)
    report(text, 1)
```

**Observed output (Python 3.13.14, standard library only; the Run button in the page prints the same text):**

```text
word counts per class
           free      win      now  meeting   report    lunch   total words
spam          4        2        2        0        0        0           8
ham           1        0        1        4        3        4          13
messages per class: {'spam': 3, 'ham': 5}

word probabilities for the class spam: without smoothing, then with alpha = 1
word     count   alpha=0   alpha=1
free         4    0.5000    0.3571
win          2    0.2500    0.2143
now          2    0.2500    0.2143
meeting      0    0.0000    0.0714
report       0    0.0000    0.0714
lunch        0    0.0000    0.0714

message: 'free now'
  alpha=0: spam score 4.688e-02, ham score 3.698e-03  ->  P(spam) = 0.9269
  alpha=1: spam score 2.870e-02, ham score 6.925e-03  ->  P(spam) = 0.8056

message: 'meeting report'
  alpha=0: spam score 0.000e+00, ham score 4.438e-02  ->  P(spam) = 0.0000
  alpha=1: spam score 1.913e-03, ham score 3.463e-02  ->  P(spam) = 0.0524

message: 'win meeting'
  alpha=0: spam score 0.000e+00, ham score 0.000e+00  ->  both scores are 0: no answer
  alpha=1: spam score 5.740e-03, ham score 8.657e-03  ->  P(spam) = 0.3987
```

What to notice:

- **"free now" changes a little:** 0.9269 unsmoothed, 0.8056 smoothed.
- **"meeting report" is 0.0000 spam without smoothing;** with alpha 1 it is 0.0524.
- **"win meeting" is the failure:** "win" was never seen in ham and "meeting" never in spam, so both scores are 0 and there is no answer (0 / 0). With alpha 1 it gives 0.3987.

![Bars of P(word | spam) for six words. Without smoothing, meeting, report and lunch are exactly 0; with one added count each is 0.0714 and free falls from 0.5 to 0.3571.](images/smoothing-zero-counts.svg)

*One added count per word gives every unseen word a small share.*

## 4. Numbers Instead of Words: Gaussian Naive Bayes (Core)

For a measured number (exclamation marks, a width, a pixel brightness) "the share of rows with this exact value" is useless. Gaussian naive Bayes assumes that, within a class, the column follows a bell curve, and fits its centre and width.

**The numbers.** Exclamation marks in the same eight messages (constructed): spam 2, 3, 4 and ham 0, 0, 1, 0, 1.

**The formula.** The height of the bell curve with mean $\mu$ and variance $\sigma^2$ at $x$ is

$$f(x) = \frac{1}{\sqrt{2\pi\sigma^2}}\,\exp\!\left(-\frac{(x-\mu)^2}{2\sigma^2}\right)$$

| Symbol | Meaning |
|:---:|:---|
| $\mu$ | the mean of the column inside the class |
| $\sigma^2$ | its variance: the average squared distance from the mean, dividing by the number of rows |
| $f(x)$ | the density at $x$, used in place of $P(x \mid c)$ |

**The substitution.** Spam: $\mu = 3$ and $\sigma^2 = (1+0+1)/3 = 0.6667$. Ham: $\mu = 0.4$ and $\sigma^2 = 0.24$. For 2 marks the spam density is $\exp(-1/1.3333)/\sqrt{2\pi \times 0.6667} = 0.2308$ and the ham density is 0.0039. Multiply by the priors 3/8 and 5/8: 0.08655 against 0.00246, so P(spam) $= 0.08655 / 0.08901 = 0.9724$.

**What the number means.** A density is a height, not a probability: it can exceed 1 when the bell is narrow (3.9894 at the centre of a bell with variance 0.01). Only the ratio of the classes' scores matters, so this does no harm.

```python
"""Gaussian naive Bayes by hand, with one numeric column: the number of exclamation marks in a message.

Standard library only, so it runs in the page. The eight numbers are constructed for this lesson.
"""
from math import exp, pi, sqrt

# Exclamation marks per message, for the three spam and five ham messages of the lesson (constructed).
marks = {"spam": [2, 3, 4], "ham": [0, 0, 1, 0, 1]}
n = sum(len(v) for v in marks.values())


def mean(values):
    return sum(values) / len(values)


def variance(values):
    """The average squared distance from the mean, dividing by n (the maximum likelihood estimate scikit-learn uses)."""
    m = mean(values)
    return sum((x - m) ** 2 for x in values) / len(values)


def density(x, m, v):
    """The height of the bell curve with mean m and variance v at x."""
    return exp(-((x - m) ** 2) / (2 * v)) / sqrt(2 * pi * v)


for label, values in marks.items():
    print(f"{label:5s} values {values}  mean {mean(values):.4f}  variance {variance(values):.4f}  prior {len(values)}/{n}")

x = 2
print(f"\na new message with {x} exclamation marks")
score = {}
for label, values in marks.items():
    m, v = mean(values), variance(values)
    d = density(x, m, v)
    score[label] = len(values) / n * d
    print(f"  {label:5s} density at {x} = {d:.4f}   prior * density = {score[label]:.5f}")
print(f"P(spam | {x} marks) = {score['spam'] / sum(score.values()):.4f}")

# A density is a height, not a probability: it can be larger than 1 when the bell is narrow.
print(f"\ndensity at the mean of a bell with variance 0.01: {density(0, 0, 0.01):.4f}")

print("\nmarks   P(spam)")
for x in range(0, 6):
    s = {label: len(v) / n * density(x, mean(v), variance(v)) for label, v in marks.items()}
    print(f"{x:5d}   {s['spam'] / sum(s.values()):.4f}")
```

**Observed output (Python 3.13.14, standard library only; the Run button in the page prints the same text):**

```text
spam  values [2, 3, 4]  mean 3.0000  variance 0.6667  prior 3/8
ham   values [0, 0, 1, 0, 1]  mean 0.4000  variance 0.2400  prior 5/8

a new message with 2 exclamation marks
  spam  density at 2 = 0.2308   prior * density = 0.08655
  ham   density at 2 = 0.0039   prior * density = 0.00246
P(spam | 2 marks) = 0.9724

density at the mean of a bell with variance 0.01: 3.9894

marks   P(spam)
    0   0.0006
    1   0.0366
    2   0.9724
    3   1.0000
    4   1.0000
    5   1.0000
```

![Top: a tall narrow ham bell centred at 0.4 marks and a lower wider spam bell centred at 3. Bottom: P(spam), 0.0366 at 1 mark, 0.9724 at 2 marks, 1 from 3 upward.](images/gaussian-bells.svg)

*Where the curves cross, the answer flips.*

What to notice:

- **The probability jumps from 0.0366 at 1 mark to 0.9724 at 2:** with so few rows the bells cross sharply.
- **At 3 marks and more it says 1.0000** (exactly 0.999998 at 3): the ham bell is so narrow that 3 marks is 5.3 of its standard deviations away. Eight messages do not justify that certainty; section 9 measures the same over-confidence on real data.

## 5. Logarithms, Because Products Vanish (Hands-on)

A real message has hundreds of words, and a product of hundreds of probabilities is smaller than the smallest positive number a computer holds: exactly 0.0, for both classes. The fix is to add logarithms, because the logarithm of a product is the sum of the logarithms:

$$\log P(c) + \sum_{i=1}^{k} \log P(w_i \mid c)$$

The larger log score belongs to the larger score. The program gives every word probability 0.02:

```python
"""Why naive Bayes adds logarithms: a product of many small probabilities underflows to 0.0.

Standard library only, so it runs in the page.
"""
from math import log

p = 0.02          # the probability of each word, the same for every word, to keep the arithmetic visible
print("words   product of probabilities   sum of logs")
for n_words in (50, 150, 190, 200, 400):
    product = 1.0
    for _ in range(n_words):
        product *= p
    print(f"{n_words:5d}   {product:24.6e}   {n_words * log(p):11.2f}")

print()
smallest = 5e-324
print(f"the smallest positive float Python holds is {smallest:.0e}; half of it rounds to {smallest / 2}")
print(f"0.02 ** 200 = {0.02 ** 200:.3e}  but  0.02 ** 190 = {0.02 ** 190:.3e}")

# Two classes, 400 words each: the products are both 0.0, so comparing them says nothing; the logs still compare.
p_spam, p_ham = 0.02, 0.019
prod_spam = prod_ham = 1.0
for _ in range(400):
    prod_spam *= p_spam
    prod_ham *= p_ham
print(f"\n400 words, spam {p_spam} per word, ham {p_ham} per word")
print(f"products:  spam {prod_spam}, ham {prod_ham}, spam > ham is {prod_spam > prod_ham}")
print(f"logs:      spam {400 * log(p_spam):.2f}, ham {400 * log(p_ham):.2f}, spam > ham is {400 * log(p_spam) > 400 * log(p_ham)}")
```

**Observed output (Python 3.13.14, standard library only; the Run button in the page prints the same text):**

```text
words   product of probabilities   sum of logs
   50               1.125900e-85       -195.60
  150              1.427248e-255       -586.80
  190              1.482197e-323       -743.28
  200               0.000000e+00       -782.40
  400               0.000000e+00      -1564.81

the smallest positive float Python holds is 5e-324; half of it rounds to 0.0
0.02 ** 200 = 0.000e+00  but  0.02 ** 190 = 1.482e-323

400 words, spam 0.02 per word, ham 0.019 per word
products:  spam 0.0, ham 0.0, spam > ham is False
logs:      spam -1564.81, ham -1585.33, spam > ham is True
```

What to notice:

- **The product dies at about 190 words:** 1.48e-323 at 190, exactly 0.0 at 200.
- **The sum of logs stays ordinary** (-782.40 for 200 words). With 400 words both products are 0.0 and `spam > ham` is False; the logs say -1564.81 against -1585.33 and it is True.
- **To get a probability back,** subtract the larger log score from both before exponentiating (section 6).

## 6. The Whole Thing from Scratch (Hands-on)

Everything so far fits in one short class: `fit` counts, `predict_proba` adds logarithms and normalises. It uses only the standard library, so it runs in the page, and its numbers are the by-hand ones of sections 1 to 4.

```python
"""Multinomial naive Bayes from scratch: fit, predict_proba with logarithms, and a check against the by-hand numbers.

Standard library only, so it runs in the page. The messages are constructed for this lesson.
"""
from math import exp, log


class MultinomialNB:
    def __init__(self, alpha=1.0):
        self.alpha = alpha

    def fit(self, texts, labels):
        self.classes = sorted(set(labels))
        self.vocabulary = sorted({w for t in texts for w in t.split()})
        self.log_prior, self.log_word = {}, {}
        for c in self.classes:
            rows = [t for t, y in zip(texts, labels) if y == c]
            counts = {w: 0 for w in self.vocabulary}
            for t in rows:
                for w in t.split():
                    counts[w] += 1
            total = sum(counts.values()) + self.alpha * len(self.vocabulary)
            self.log_prior[c] = log(len(rows) / len(texts))
            self.log_word[c] = {w: log((counts[w] + self.alpha) / total) for w in self.vocabulary}
        return self

    def log_scores(self, text):
        """Log prior plus the sum of log word probabilities; words not in the vocabulary are ignored."""
        return {c: self.log_prior[c] + sum(self.log_word[c][w] for w in text.split() if w in self.log_word[c]) for c in self.classes}

    def predict_proba(self, text):
        s = self.log_scores(text)
        biggest = max(s.values())                    # subtract the biggest log score so exp() cannot underflow
        e = {c: exp(v - biggest) for c, v in s.items()}
        z = sum(e.values())
        return {c: e[c] / z for c in self.classes}

    def predict(self, text):
        p = self.predict_proba(text)
        return max(p, key=p.get)


texts = ["free win now", "win free free", "free now", "meeting report", "lunch meeting", "report now lunch", "free lunch meeting", "meeting report lunch"]
labels = ["spam", "spam", "spam", "ham", "ham", "ham", "ham", "ham"]
model = MultinomialNB(alpha=1.0).fit(texts, labels)

for text in ("free now", "meeting report", "win meeting", "win win win win", "free free lunch lunch meeting", "hello there"):
    p = model.predict_proba(text)
    print(f"{text!r:36s} P(spam) = {p['spam']:.4f}  ->  {model.predict(text)}")

# The same fitted model on a 400-word message: the logarithms keep it finite.
long_text = "free win now " * 130 + "meeting"
print(f"\na message of {len(long_text.split())} words: log scores {model.log_scores(long_text)}")
print("P(spam) =", round(model.predict_proba(long_text)["spam"], 6))
```

**Observed output (Python 3.13.14, standard library only; the Run button in the page prints the same text):**

```text
'free now'                           P(spam) = 0.8056  ->  spam
'meeting report'                     P(spam) = 0.0524  ->  ham
'win meeting'                        P(spam) = 0.3987  ->  ham
'win win win win'                    P(spam) = 0.9940  ->  spam
'free free lunch lunch meeting'      P(spam) = 0.1214  ->  ham
'hello there'                        P(spam) = 0.3750  ->  ham

a message of 391 words: log scores {'ham': -969.9179396253041, 'spam': -537.9861214624364}
P(spam) = 1.0
```

What to notice:

- **The first three probabilities are the by-hand ones:** 0.8056 for "free now", 0.0524 for "meeting report", 0.3987 for "win meeting".
- **A message of unknown words ("hello there") gets the prior, 0.3750.** The words are skipped, so only the class prior is left. That is the right answer when there is no evidence, and a sign that a vocabulary built from a small training set will ignore most of a real message.
- **A 391-word message works.** Its log scores are -969.92 and -537.99, and subtracting the larger from both before exponentiating gives P(spam) = 1.0 without any underflow.

**Predict, run, explain.**

1. *Predict:* if alpha were 10 instead of 1, would "free now" be more or less sure of spam than the 0.8056 above?
2. *Run:* change `alpha=1.0` in the program to `alpha=10.0`. (And try "free free lunch lunch meeting", which has two spam-flavoured words: the program printed 0.1214.)
3. *Explain:* what has a large alpha done to the evidence?

<details><summary>Answer</summary>

Less sure: with alpha 10 the probability for "free now" falls to 0.4898 (alpha 0.1 gives 0.9144 and alpha 0.01 gives 0.9256). A large alpha adds so many imaginary counts that the real counts barely matter, so every word looks nearly equally likely in every class and the evidence is washed out. The message with two spam-flavoured words is called ham because each of its three ham words ("lunch" twice, "meeting") is much commoner in ham than "free" is in spam, and the prior of 5/8 helps ham as well. Section 11 measures the best alpha.

</details>

## 7. The Same in scikit-learn (Hands-on)

scikit-learn has the two models of this lesson: `MultinomialNB` for counts and `GaussianNB` for numbers. `CountVectorizer` turns the messages into the count matrix. The program checks that they reproduce the by-hand numbers, and then asks for `alpha=0`:

```python
"""scikit-learn's MultinomialNB and GaussianNB on the constructed tables of the lesson: do they give the by-hand numbers?"""
import numpy as np
import sklearn
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.naive_bayes import GaussianNB, MultinomialNB

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
texts = ["free win now", "win free free", "free now", "meeting report", "lunch meeting", "report now lunch", "free lunch meeting", "meeting report lunch"]
labels = np.array([1, 1, 1, 0, 0, 0, 0, 0])                    # 1 = spam
vec = CountVectorizer()
X = vec.fit_transform(texts)
print("columns:", list(vec.get_feature_names_out()))
print("count matrix of the first two messages:\n", X.toarray()[:2])

model = MultinomialNB(alpha=1.0).fit(X, labels)
print("\nclass prior (ham, spam):", np.exp(model.class_log_prior_).round(4))
print("word probabilities, spam row:", {w: round(float(p), 4) for w, p in zip(vec.get_feature_names_out(), np.exp(model.feature_log_prob_[1]))})
for text in ("free now", "meeting report", "win meeting"):
    print(f"{text!r:18s} P(spam) = {model.predict_proba(vec.transform([text]))[0, 1]:.4f}")

# Gaussian: one column, the exclamation marks of section 5.
marks = np.array([[2], [3], [4], [0], [0], [1], [0], [1]])
g = GaussianNB().fit(marks, labels)
print("\nGaussianNB: mean per class (ham, spam):", g.theta_.ravel().round(4), " variance:", g.var_.ravel().round(4))
print("epsilon added to every variance:", f"{g.epsilon_:.2e}")
print("P(spam | 2 marks) =", g.predict_proba([[2]])[0, 1].round(4), "   P(spam | 1 mark) =", g.predict_proba([[1]])[0, 1].round(4))

# alpha = 0 on the zero-count words: what does scikit-learn do?
import warnings
words = list(vec.get_feature_names_out())
with warnings.catch_warnings(record=True) as caught:
    warnings.simplefilter("always")
    m0 = MultinomialNB(alpha=0.0).fit(X, labels)
print("\nalpha=0 asked for; alpha used:", m0.alpha, "| force_alpha default:", MultinomialNB().force_alpha)
print("warning raised:", caught[0].message if caught else "none")
print("log P('meeting' | spam) with alpha=0:", m0.feature_log_prob_[1][words.index("meeting")])
print("P(spam | 'win meeting') with alpha=0:", m0.predict_proba(vec.transform(["win meeting"]))[0])
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
C:\Users\tapan\AppData\Local\Temp\claude\0aa5a8be97ca9566\6106caf3-c1b3-4674-b090-3f5de4dd176e\scratchpad\venv-N4\Lib\site-packages\sklearn\naive_bayes.py:140: RuntimeWarning: invalid value encountered in subtract
  return jll - xpx.atleast_nd(log_prob_x, ndim=2).T
numpy 2.6.0  scikit-learn 1.10.0
columns: ['free', 'lunch', 'meeting', 'now', 'report', 'win']
count matrix of the first two messages:
 [[1 0 0 1 0 1]
 [2 0 0 0 0 1]]

class prior (ham, spam): [0.625 0.375]
word probabilities, spam row: {'free': 0.3571, 'lunch': 0.0714, 'meeting': 0.0714, 'now': 0.2143, 'report': 0.0714, 'win': 0.2143}
'free now'         P(spam) = 0.8056
'meeting report'   P(spam) = 0.0524
'win meeting'      P(spam) = 0.3987

GaussianNB: mean per class (ham, spam): [0.4 3. ]  variance: [0.24   0.6667]
epsilon added to every variance: 1.98e-09
P(spam | 2 marks) = 0.9724    P(spam | 1 mark) = 0.0366

alpha=0 asked for; alpha used: 0.0 | force_alpha default: True
warning raised: divide by zero encountered in log
log P('meeting' | spam) with alpha=0: -inf
P(spam | 'win meeting') with alpha=0: [nan nan]
```

What to notice:

- **The probabilities match the by-hand and from-scratch ones to four decimals:** 0.8056, 0.0524, 0.3987 for the three messages, and 0.9724 for the Gaussian model at 2 marks.
- **`GaussianNB` stores a mean and a variance per class and column** (`theta_` and `var_`): the 0.4 and 0.24 of ham and the 3.0 and 0.6667 of spam. It adds a tiny `epsilon_` (1.98e-09 here: `var_smoothing` times the largest variance of the columns of the training data) to every variance so that a column that is constant in a class does not divide by zero.
- **`alpha=0` is allowed and it is a trap.** In version 1.10 `force_alpha` is `True` by default, so scikit-learn used 0.0, took the logarithm of a zero count (a warning, and `-inf`), and answered `[nan nan]` for "win meeting": the 0 / 0 of section 3.

**Predict, run, explain.**

1. *Predict:* in the Gaussian part, if the two ham messages with 1 mark had 2 marks instead, would P(spam | 2 marks) go up or down?
2. *Run:* in the program change the two `[1]` rows of `marks` to `[2]`, so that the ham marks are 0, 0, 2, 0, 2, and run it again.
3. *Explain:* which two numbers of the ham class changed?

<details><summary>Answer</summary>

Down, from 0.9724 to about 0.42. The ham mean rises to 0.8 and its variance to 0.96, so the ham bell is wider and sits closer to 2 marks and takes more of the probability. All a Gaussian naive Bayes model stores per class and column is a centre and a width, so a change in the answer is always a change in one of those.

</details>

## 8. Real Data: Wine and Digits (Hands-on)

Two data sets that ship with scikit-learn. Wine is 178 wines described by 13 chemical measurements, from three cultivars. Digits is 1,797 images of handwritten digits, each 8 by 8 pixels with brightness 0 to 16, 10 classes. The scores are cross-validated accuracies: 5 folds repeated 4 times, so each is a mean over 20 fits, with its spread. Logistic regression on scaled columns and a model that always answers with the biggest class are alongside, so that a number has something to be compared with.

```python
"""Naive Bayes on data that ships with scikit-learn: wine (178 wines, 13 chemical measurements, 3 cultivars) and digits (1,797 images of 8 x 8 pixels).

Accuracy is the mean over 5-fold stratified cross-validation repeated 4 times (20 fits per model); the second number is the spread over those 20 folds.
"""
import numpy as np
import sklearn
from sklearn.datasets import load_digits, load_wine
from sklearn.dummy import DummyClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import RepeatedStratifiedKFold, cross_val_score
from sklearn.naive_bayes import GaussianNB, MultinomialNB
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=4, random_state=0)


def score(model, X, y):
    s = cross_val_score(model, X, y, cv=cv)
    return f"{s.mean():.3f} +/- {s.std():.3f}"


wine = load_wine()
X, y = wine.data, wine.target
print(f"\nwine: {X.shape[0]} rows, {X.shape[1]} columns, classes {np.bincount(y).tolist()}")
print("  always the biggest class   ", score(DummyClassifier(strategy="most_frequent"), X, y))
print("  GaussianNB                 ", score(GaussianNB(), X, y))
print("  logistic regression, scaled", score(make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)), X, y))

digits = load_digits()
X, y = digits.data, digits.target
print(f"\ndigits: {X.shape[0]} rows, {X.shape[1]} pixel columns with values 0 to {int(X.max())}, classes {np.bincount(y).tolist()}")
print("  always the biggest class   ", score(DummyClassifier(strategy="most_frequent"), X, y))
print("  GaussianNB                 ", score(GaussianNB(), X, y))
print("  MultinomialNB (alpha=1)    ", score(MultinomialNB(alpha=1.0), X, y))
print("  logistic regression, scaled", score(make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)), X, y))

# Are neighbouring pixels independent, as the model assumes? Correlation of each pixel with the one to its right (same row), over the pairs where neither is constant.
pairs = [(i, i + 1) for i in range(64) if i % 8 != 7 and X[:, i].std() > 0 and X[:, i + 1].std() > 0]
corr = [abs(np.corrcoef(X[:, i], X[:, j])[0, 1]) for i, j in pairs]
print(f"\ndigits: {len(pairs)} pairs of side-by-side pixels, mean absolute correlation {np.mean(corr):.2f}, largest {np.max(corr):.2f}")

# What does the Gaussian model believe about a pixel that is always 0 in a class?
g = GaussianNB().fit(X, y)
constant = int(((X[y == 0].std(axis=0)) == 0).sum())
print(f"\ndigits: pixels that are 0 in every image of the digit 0: {constant} of 64")
print(f"smallest fitted variance {g.var_.min():.2e} (epsilon added: {g.epsilon_:.2e}), largest {g.var_.max():.2f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0

wine: 178 rows, 13 columns, classes [59, 71, 48]
  always the biggest class    0.399 +/- 0.015
  GaussianNB                  0.972 +/- 0.022
  logistic regression, scaled 0.982 +/- 0.016

digits: 1797 rows, 64 pixel columns with values 0 to 16, classes [178, 182, 177, 183, 181, 182, 181, 179, 174, 180]
  always the biggest class    0.101 +/- 0.001
  GaussianNB                  0.843 +/- 0.026
  MultinomialNB (alpha=1)     0.899 +/- 0.016
  logistic regression, scaled 0.970 +/- 0.007

digits: 53 pairs of side-by-side pixels, mean absolute correlation 0.33, largest 0.65

digits: pixels that are 0 in every image of the digit 0: 16 of 64
smallest fitted variance 4.27e-08 (epsilon added: 4.27e-08), largest 42.70
```

What to notice:

- **Gaussian naive Bayes is a strong baseline on wine:** 0.972 against 0.399 for the biggest-class answer, and only 0.010 below logistic regression's 0.982, which is inside the spread of about 0.02.
- **On digits naive Bayes is clearly behind.** Gaussian gets 0.843, multinomial 0.899 and logistic regression 0.970, against 0.101 for the baseline. Side-by-side pixels have a mean absolute correlation of 0.33 and up to 0.65 (53 pairs, over all images), so the columns are far from independent. (Pixel brightness is an intensity, not a word count; the multinomial model treats it as one, and it happens to work better than the bell curve.)
- **16 of the 64 pixels are 0 in every image of the digit 0.** For those, the fitted variance is exactly 0 before smoothing, and the model's answer depends on `var_smoothing`, which is the next program.

Pixels that never vary within a class are an extreme case of a problem that every Gaussian model has: a width that is fitted to too little spread. `var_smoothing` is the Gaussian relative of alpha, and the default is not always the best:

```python
"""GaussianNB's var_smoothing on the digits: many pixels are constant inside a class, so their fitted variance is zero before smoothing."""
import numpy as np
import sklearn
from sklearn.datasets import load_digits
from sklearn.model_selection import RepeatedStratifiedKFold, cross_val_score
from sklearn.naive_bayes import GaussianNB

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_digits(return_X_y=True)
cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=4, random_state=0)
zero_var = [(int((X[y == c].var(axis=0) == 0).sum())) for c in range(10)]
print("pixels with variance exactly 0 inside each digit class:", zero_var)

print("\nvar_smoothing   epsilon added   accuracy (mean over 20 folds)")
for smoothing in (1e-12, 1e-9, 1e-6, 1e-3, 1e-2, 1e-1, 1.0):
    model = GaussianNB(var_smoothing=smoothing)
    eps = model.fit(X, y).epsilon_
    s = cross_val_score(GaussianNB(var_smoothing=smoothing), X, y, cv=cv)
    mark = "   <- default" if smoothing == 1e-9 else ""
    print(f"{smoothing:13.0e}   {eps:13.2e}   {s.mean():.3f} +/- {s.std():.3f}{mark}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
pixels with variance exactly 0 inside each digit class: [16, 12, 9, 10, 11, 13, 15, 15, 12, 10]

var_smoothing   epsilon added   accuracy (mean over 20 folds)
        1e-12        4.27e-11   0.778 +/- 0.032
        1e-09        4.27e-08   0.843 +/- 0.026   <- default
        1e-06        4.27e-05   0.882 +/- 0.018
        1e-03        4.27e-02   0.907 +/- 0.011
        1e-02        4.27e-01   0.920 +/- 0.011
        1e-01        4.27e+00   0.921 +/- 0.014
        1e+00        4.27e+01   0.906 +/- 0.016
```

What to notice:

- **Every class has 9 to 16 pixels with variance exactly 0,** so the default epsilon of 4.27e-08 matters.
- **Accuracy rises from 0.778 (at 1e-12) to 0.843 at the default and 0.921 at 0.1,** then falls to 0.906 at 1.0. The default is 1e-9; for this data a value near 0.01 to 0.1 is better. The difference between 0.920 and 0.921 is inside the spread, but the climb from 0.843 to 0.92 is not: it is about three times the largest spread of the folds (0.026).
- **Choose it by cross-validation, not by the data you will report on** ([Track 01, Module 03](../../01-ml-foundations-and-evaluation/03-cross-validation-k-fold-stratified-and-time-based/README.md)).

## 9. Can You Trust the Probabilities? (Hands-on)

A model is **calibrated** if, among all the rows where it says "0.9", about 90% really are in the class. The scikit-learn user guide says that naive Bayes "is known to be a bad estimator, so the probability outputs from predict_proba are not to be taken too seriously". Here is the measurement, on the breast-cancer data (569 patients, 30 correlated measurements, class 1 = benign), using 5-fold cross-validated predictions so that every probability is for a row the model did not see. Two ways of calibrating it are alongside, and logistic regression for comparison.

```python
"""Are naive Bayes probabilities believable? Measured on the breast-cancer data (569 rows, 30 correlated columns) with 5-fold cross-validated predictions.

Class 1 is "benign" (357 rows), class 0 is "malignant" (212 rows). Every number below is computed on rows the model was not fitted on.
"""
import numpy as np
import sklearn
from sklearn.calibration import CalibratedClassifierCV
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, brier_score_loss, log_loss
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.naive_bayes import GaussianNB
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_breast_cancer(return_X_y=True)
cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)
models = {
    "GaussianNB": GaussianNB(),
    "GaussianNB + sigmoid calibration": CalibratedClassifierCV(GaussianNB(), method="sigmoid", cv=5),
    "GaussianNB + isotonic calibration": CalibratedClassifierCV(GaussianNB(), method="isotonic", cv=5),
    "logistic regression (scaled)": make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)),
}
proba = {name: cross_val_predict(m, X, y, cv=cv, method="predict_proba")[:, 1] for name, m in models.items()}

print(f"\n{'model':36s}{'accuracy':>9s}{'log loss':>10s}{'Brier':>8s}{'sure (p<0.01 or >0.99)':>24s}{'accuracy when sure':>20s}")
for name, p in proba.items():
    sure = (p < 0.01) | (p > 0.99)
    acc_sure = f"{accuracy_score(y[sure], (p[sure] > 0.5).astype(int)):.3f}" if sure.any() else "no such rows"
    print(f"{name:36s}{accuracy_score(y, p > 0.5):9.3f}{log_loss(y, p):10.3f}{brier_score_loss(y, p):8.3f}{sure.mean():24.1%}{acc_sure:>20s}")

print("\nreliability table for GaussianNB: P(benign) in each bin, against the share of rows that really are benign")
p = proba["GaussianNB"]
edges = [0, 0.01, 0.1, 0.5, 0.9, 0.99, 1.0001]
print(f"{'bin of P(benign)':>20s}{'rows':>6s}{'mean predicted':>16s}{'observed benign':>17s}")
for lo, hi in zip(edges, edges[1:]):
    inside = (p >= lo) & (p < hi)
    if inside.any():
        print(f"{f'[{lo:g}, {min(hi, 1):g})':>20s}{inside.sum():6d}{p[inside].mean():16.3f}{y[inside].mean():17.3f}")

print("\nthe same rows, logistic regression:")
p = proba["logistic regression (scaled)"]
for lo, hi in zip(edges, edges[1:]):
    inside = (p >= lo) & (p < hi)
    if inside.any():
        print(f"{f'[{lo:g}, {min(hi, 1):g})':>20s}{inside.sum():6d}{p[inside].mean():16.3f}{y[inside].mean():17.3f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0

model                                accuracy  log loss   Brier  sure (p<0.01 or >0.99)  accuracy when sure
GaussianNB                              0.938     0.604   0.057                   95.6%               0.958
GaussianNB + sigmoid calibration        0.940     0.157   0.044                    0.0%        no such rows
GaussianNB + isotonic calibration       0.940     0.206   0.044                   49.0%               0.996
logistic regression (scaled)            0.979     0.074   0.020                   70.7%               0.998

reliability table for GaussianNB: P(benign) in each bin, against the share of rows that really are benign
    bin of P(benign)  rows  mean predicted  observed benign
           [0, 0.01)   189           0.000            0.037
         [0.01, 0.1)     4           0.035            0.000
          [0.1, 0.5)     6           0.273            0.667
          [0.5, 0.9)     8           0.692            0.625
         [0.9, 0.99)     7           0.956            0.286
           [0.99, 1)   355           1.000            0.955

the same rows, logistic regression:
           [0, 0.01)   157           0.001            0.000
         [0.01, 0.1)    28           0.040            0.000
          [0.1, 0.5)    21           0.310            0.143
          [0.5, 0.9)    33           0.731            0.818
         [0.9, 0.99)    85           0.962            0.976
           [0.99, 1)   245           0.999            0.996
```

![Reliability diagram on the breast-cancer data: logistic regression stays near the diagonal; naive Bayes puts 355 rows near 1.0 (95.5% benign) and 189 near 0 (3.7% benign).](images/reliability.svg)

*Naive Bayes puts nearly every row at one end or the other, and the rows at the top end are right 95.5% of the time, not 99% or more.*

What to notice:

- **Accuracy is fine (0.938), the probabilities are not.** The log loss is 0.604 against 0.074 for logistic regression, whose accuracy is 0.979.
- **Naive Bayes is "sure" about 95.6% of the rows (probability below 0.01 or above 0.99), and it is right on 0.958 of those.** For a calibrated model "sure" at 0.99 would mean at least about 0.99. Logistic regression is sure on 70.7% and right on 0.998.
- **The bins show the direction of the error.** The 355 rows that naive Bayes put at "about 1.0" are benign 95.5% of the time; the 189 at "about 0" are benign 3.7% of the time (7 of them). The 7 rows at 0.956 on average were benign 0.286 of the time (2 rows): small bins, but the direction agrees with the guide's warning.
- **Calibration helps the probabilities, not the ranking.** Sigmoid calibration cut the log loss from 0.604 to 0.157 and isotonic to 0.206 with the same accuracy (0.940), but both are still worse than logistic regression's 0.074. A model that was calibrated afterwards is a different model: put the calibration inside the cross-validation, as here, never fitted on the rows you report on.

The scikit-learn calibration example names the reason: naive Bayes "only provides correct estimate of probabilities when the assumption that features are conditionally independent holds", and in a data set with correlated columns it pushes probabilities towards 0 and 1. The next section turns that sentence into an experiment.

## 10. What "Naive" Costs: Copied Columns (Hands-on)

The cleanest test of the independence assumption is to break it on purpose. Copy every column k times: no column carries any new information, so a sensible model should not change its mind. Naive Bayes treats each copy as a new, independent witness, and multiplies the evidence k times.

```python
"""What the independence assumption costs: give naive Bayes the same column several times and watch its confidence, not its answers.

Breast-cancer data (569 rows, 30 columns). Each column is copied k times, so the model sees 30k columns that carry no new information.
Probabilities come from 5-fold cross-validated predictions.
"""
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, log_loss
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.naive_bayes import GaussianNB
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_breast_cancer(return_X_y=True)
cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)

print(f"{'copies k':>9s}{'columns':>9s} | {'NB accuracy':>11s}{'NB log loss':>12s}{'NB mean confidence':>20s} | {'LR accuracy':>11s}{'LR log loss':>12s}")
for k in (1, 2, 4, 8, 16):
    Xk = np.tile(X, (1, k))
    nb = cross_val_predict(GaussianNB(), Xk, y, cv=cv, method="predict_proba")
    lr = cross_val_predict(make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)), Xk, y, cv=cv, method="predict_proba")
    print(f"{k:9d}{Xk.shape[1]:9d} | {accuracy_score(y, nb.argmax(1)):11.3f}{log_loss(y, nb):12.3f}{nb.max(1).mean():20.3f} | {accuracy_score(y, lr.argmax(1)):11.3f}{log_loss(y, lr):12.3f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
 copies k  columns | NB accuracy NB log loss  NB mean confidence | LR accuracy LR log loss
        1       30 |       0.938       0.604               0.992 |       0.979       0.074
        2       60 |       0.935       1.005               0.996 |       0.974       0.077
        4      120 |       0.935       1.385               0.998 |       0.972       0.085
        8      240 |       0.935       1.774               0.999 |       0.968       0.099
       16      480 |       0.935       2.023               1.000 |       0.970       0.118
```

![Log loss against copies of each column: naive Bayes rises from 0.604 to 2.023 at 16 copies; logistic regression stays between 0.074 and 0.118.](images/duplicated-columns.svg)

*The accuracy of naive Bayes stays at 0.935 to 0.938 while its log loss triples.*

What to notice:

- **The answers hardly change:** accuracy is 0.938 with one copy and 0.935 with 2 to 16 copies.
- **The confidence does:** mean confidence climbs from 0.992 to 1.000, and the log loss from 0.604 to 2.023. Every row is more certain, and the wrong rows are wrong with more certainty, which is what log loss punishes most.
- **Logistic regression is barely affected** (0.074 to 0.118), because it learns one weight for the copies together instead of counting each as separate evidence.
- **So what does the assumption cost?** For the class that wins: usually little (accuracy). For the probability: a lot, and it grows with the amount of redundancy in your columns. If you need a probability, you must measure it, as section 9 did.

## 11. Choosing alpha (Hands-on)

The smoothing constant matters most when the training set is small, because that is when a word you will meet later has not yet been seen. To measure it cleanly, this section uses a **simulated corpus**: 40 words, two topics that each favour five words, documents of 20 words, drawn with a fixed seed so that every run gives the same documents. It is not real text; it lets us vary the training size and know the truth.

```python
"""Laplace smoothing measured on a constructed corpus: 40 vocabulary words, two topics, short documents, and a rare word that only one topic uses.

The corpus is simulated (seeded, so it is the same every run); it is not real text. The question is what alpha does when
the training set is small and a word that matters has not been seen in some class.
"""
import numpy as np
import sklearn
from sklearn.naive_bayes import MultinomialNB

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
V = 40                                   # vocabulary size
rng = np.random.default_rng(0)
base = rng.dirichlet(np.ones(V) * 0.5)   # how common each word is overall
topic = np.stack([base.copy(), base.copy()])
topic[0, :5] *= 6                        # topic 0 favours the first five words
topic[1, 5:10] *= 6                      # topic 1 favours the next five
topic /= topic.sum(axis=1, keepdims=True)


def corpus(n_per_class, length, seed):
    r = np.random.default_rng(seed)
    X = np.vstack([r.multinomial(length, topic[c], size=n_per_class) for c in (0, 1)])
    return X, np.repeat([0, 1], n_per_class)


X_test, y_test = corpus(500, 20, seed=999)
print(f"{len(y_test)} test documents of 20 words; {int((X_test.sum(0) > 0).sum())} of {V} words occur in the test set\n")
print(f"{'alpha':>8s}" + "".join(f"{f'{n} per class':>16s}" for n in (3, 10, 50)) + "     (test accuracy; mean over 20 training sets)")
for alpha in (1e-10, 1e-3, 0.1, 0.5, 1.0, 5.0, 20.0):
    row = []
    for n in (3, 10, 50):
        accs = []
        for seed in range(20):
            X, y = corpus(n, 20, seed)
            with np.errstate(divide="ignore", invalid="ignore"):
                accs.append(MultinomialNB(alpha=alpha).fit(X, y).score(X_test, y_test))
        row.append(np.mean(accs))
    print(f"{alpha:8.0e}" + "".join(f"{a:16.3f}" for a in row))

# How many words had zero count in a class, in the smallest training sets?
zero = [int((corpus(3, 20, s)[0][:3].sum(0) == 0).sum()) for s in range(20)]
print(f"\nwith 3 documents of one class, the number of the {V} words never seen in that class: mean {np.mean(zero):.1f}, from {min(zero)} to {max(zero)}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
1000 test documents of 20 words; 40 of 40 words occur in the test set

   alpha     3 per class    10 per class    50 per class     (test accuracy; mean over 20 training sets)
   1e-10           0.762           0.784           0.977
   1e-03           0.905           0.954           0.996
   1e-01           0.984           0.993           0.997
   5e-01           0.992           0.996           0.997
   1e+00           0.993           0.996           0.997
   5e+00           0.990           0.994           0.997
   2e+01           0.984           0.991           0.995

with 3 documents of one class, the number of the 40 words never seen in that class: mean 19.7, from 15 to 24
```

![Test accuracy against alpha for 3, 10 and 50 training documents per class: 0.762, 0.784 and 0.977 at alpha near 0, flat from 0.1 to 5.](images/alpha-sweep.svg)

*A tiny alpha is expensive for a small training set; the range from 0.1 to 5 is flat.*

What to notice:

- **With almost no smoothing, small training sets fail:** 0.762 with 3 documents per class and 0.784 with 10, against 0.977 with 50. With 3 documents of one class, a mean of 19.7 of the 40 words had never been seen in that class, so about half the vocabulary vetoes it.
- **From alpha 0.1 to 5 the curve is flat:** 0.984 to 0.993 with 3 documents per class and 0.993 to 0.997 with 10 or 50. The classic value, 1, is a fine default, and tuning it brings little here.
- **Too much smoothing costs a little:** alpha 20 gives 0.984, 0.991 and 0.995.
- **On the digits it hardly matters** (Practice, exercise 9): from alpha 0.001 to 30 the mean accuracy moves by 0.002, far inside the spread.

## 12. Common Mistakes and How to Fix Them (Hands-on)

**1. Reading the probability as a probability.** On the breast-cancer data, "sure" rows were right 95.8% of the time, not 99% or more (section 9). Fix: use the ranking or the class, or calibrate inside a cross-validation, and report the log loss beside the accuracy.

**2. No smoothing.** A word that is new in a class vetoes that class, and a message with a veto from each class gets no answer (section 3, and `[nan nan]` in section 7). Fix: keep `alpha` above 0; the default 1.0 is a fine start.

**3. Feeding copies or near-copies of a column.** Redundant columns (a word and its plural, a length in cm and in inches, a TF-IDF and a count of the same word) are counted as separate evidence. Section 10: 16 copies took the log loss from 0.604 to 2.023. Fix: drop duplicates; and if you add a column, check that the log loss did not rise.

**4. Using `MultinomialNB` on negative numbers.** It needs counts or other non-negative numbers (frequencies are fine, and the documentation says tf-idf also works in practice). A column with negative values (a standardised one, for example) raises `ValueError: Negative values in data passed to MultinomialNB`. Fix: use `GaussianNB` for real-valued columns, or scale to 0 to 1 with a min-max scaler, knowing that it is then a rough fit.

**5. Using the default `var_smoothing` without looking.** On the digits it was 0.843 against 0.921 for a larger value (section 8). Fix: tune it by cross-validation when many columns are constant within a class.

**6. Using a Gaussian model on a count or a skewed column.** A bell curve describes a column with many zeros or a long tail poorly, and the model only knows the mean and the width. Fix: take a logarithm of a skewed column first, use the multinomial model for counts, or bin the column.

**7. Judging it on the training rows.** Every model in this lesson is scored on held-out folds. Fix: always; it is as cheap as the model.

## Practice (Hands-on, then Advanced)

Nine exercises, then interview questions. The advanced practice at the end needs sections 13 and 14. Try each exercise before you open its answer.

**Conceptual**

<details><summary><strong>1. What is the "naive" assumption in naive Bayes, and what does it let the model avoid?</strong></summary>

That the columns are independent of each other given the class: the chance of seeing several words together is the product of the chances of each word. It lets the model store $V$ numbers per class instead of one for each of the $2^V$ combinations of words, which could never be estimated from a training set.

</details>

<details><summary><strong>2. Why do we add a constant to the counts, and why does the denominator also grow?</strong></summary>

A word that never appears in a class would get probability 0, and a product with a 0 in it is 0 for any message containing that word, so the class is vetoed. Adding $\alpha$ to every count gives each word a small probability. The denominator grows by $\alpha V$ because there are $V$ words, each given $\alpha$ extra, so that the word probabilities still add up to 1. Exercise 6 shows the bug when it does not.

</details>

<details><summary><strong>3. True or false: naive Bayes gets a different class from logistic regression whenever its probabilities are over-confident.</strong></summary>

False. Over-confidence is about how sure the probabilities are, not about which class has the larger one. In section 10 the accuracy of naive Bayes stayed at 0.935 to 0.938 while the log loss rose from 0.604 to 2.023. The class can be right when the probability is exaggerated; it is the probability that you cannot rely on.

</details>

**Numerical**

<details><summary><strong>4. With alpha = 1 and the counts of section 3, what is the probability of spam for the message "free free win"?</strong></summary>

Spam: $\tfrac{3}{8} \times \tfrac{5}{14} \times \tfrac{5}{14} \times \tfrac{3}{14} = 0.01025$. Ham: $\tfrac{5}{8} \times \tfrac{2}{19} \times \tfrac{2}{19} \times \tfrac{1}{19} = 0.00036$. P(spam) $= 0.01025 / 0.01061 = 0.9657$. The program in the solution of exercise 6 prints it.

</details>

<details><summary><strong>5. If every word has probability 0.02, how many words does a message need before the product of the probabilities is exactly 0.0 in Python?</strong></summary>

191. The product of 190 words is 1.482e-323, the smallest number Python can hold apart from 0, and the product of 191 words is 0.0 (the program of section 5 shows the same cliff at 190 and 200). The sum of logs for 191 words is $191 \ln 0.02 = -747.2$, an ordinary number.

</details>

**Implementation and debugging**

**6.** The function below is meant to give $P(w \mid \text{spam})$ with Laplace smoothing. The probabilities of the six words come out larger than they should. Find the bug.

```python
"""Exercise 6: a smoothed word probability that does not add up. Standard library only; the counts are the spam class of the lesson (constructed)."""

vocabulary = ["free", "win", "now", "meeting", "report", "lunch"]
spam_counts = {"free": 4, "win": 2, "now": 2, "meeting": 0, "report": 0, "lunch": 0}
alpha = 1.0


def word_prob(word):
    total = sum(spam_counts.values())
    return (spam_counts[word] + alpha) / total


print("P(word | spam):", {w: round(word_prob(w), 4) for w in vocabulary})
print("they add up to", round(sum(word_prob(w) for w in vocabulary), 4))
```

```text
P(word | spam): {'free': 0.625, 'win': 0.375, 'now': 0.375, 'meeting': 0.125, 'report': 0.125, 'lunch': 0.125}
they add up to 1.75
```

<details><summary>Solution</summary>

The numerator got the `+ alpha` and the denominator did not get the `+ alpha * V`, so the probabilities add up to 1.75 instead of 1 (the 14 added counts' worth of probability had nowhere to come from). The fix is `(count + alpha) / (total + alpha * len(vocabulary))`. The program below does that, and also holds the answers to exercises 4, 5 and 7.

```python
"""Answers to the numerical and implementation exercises. Standard library only, so it runs in the page. All data are constructed for the lesson."""
from math import exp, log, pi, sqrt

# Exercise 4: the message "free free win" with alpha = 1, using the counts of the lesson.
vocabulary = ["free", "win", "now", "meeting", "report", "lunch"]
count = {"spam": {"free": 4, "win": 2, "now": 2, "meeting": 0, "report": 0, "lunch": 0},
         "ham": {"free": 1, "win": 0, "now": 1, "meeting": 4, "report": 3, "lunch": 4}}
prior = {"spam": 3 / 8, "ham": 5 / 8}


def word_prob(word, label, alpha=1.0):
    return (count[label][word] + alpha) / (sum(count[label].values()) + alpha * len(vocabulary))


score = {}
for label in ("spam", "ham"):
    score[label] = prior[label]
    for word in "free free win".split():
        score[label] *= word_prob(word, label)
print(f"exercise 4: spam score {score['spam']:.5f}, ham score {score['ham']:.5f}, P(spam) = {score['spam'] / sum(score.values()):.4f}")

# Exercise 5: how many words with probability 0.02 each can a product hold before it becomes 0.0?
product, n = 1.0, 0
while product > 0.0:
    product *= 0.02
    n += 1
print(f"exercise 5: the product of {n} words of probability 0.02 is {product}; with {n - 1} words it is {0.02 ** (n - 1):.3e}")

# Exercise 6: the fixed word probability (the denominator gets alpha added once for every word in the vocabulary).
total = sum(count["spam"].values())
fixed = {w: (count["spam"][w] + 1.0) / (total + 1.0 * len(vocabulary)) for w in vocabulary}
buggy = {w: (count["spam"][w] + 1.0) / total for w in vocabulary}
print(f"exercise 6: buggy probabilities add up to {sum(buggy.values()):.4f}, fixed ones to {sum(fixed.values()):.4f}")

# Exercise 7: Gaussian naive Bayes with two numeric columns (exclamation marks, links), written with logarithms.
rows = {"spam": [(2, 1), (3, 2), (4, 2)], "ham": [(0, 0), (0, 1), (1, 0), (0, 0), (1, 1)]}


def fit(rows):
    model = {}
    n = sum(len(v) for v in rows.values())
    for label, data in rows.items():
        stats = []
        for column in zip(*data):
            m = sum(column) / len(column)
            v = sum((x - m) ** 2 for x in column) / len(column) + 1e-9          # a tiny amount added so a variance of 0 cannot divide
            stats.append((m, v))
        model[label] = (log(len(data) / n), stats)
    return model


def log_density(x, m, v):
    return -((x - m) ** 2) / (2 * v) - 0.5 * log(2 * pi * v)


def predict_proba(model, row):
    s = {label: lp + sum(log_density(x, m, v) for x, (m, v) in zip(row, stats)) for label, (lp, stats) in model.items()}
    top = max(s.values())
    e = {k: exp(v - top) for k, v in s.items()}
    z = sum(e.values())
    return {k: v / z for k, v in e.items()}


model = fit(rows)
for row in ((2, 1), (1, 1), (2, 0), (0, 2)):
    print(f"exercise 7: {row[0]} marks, {row[1]} links -> P(spam) = {predict_proba(model, row)['spam']:.4f}")
```

```text
exercise 4: spam score 0.01025, ham score 0.00036, P(spam) = 0.9657
exercise 5: the product of 191 words of probability 0.02 is 0.0; with 190 words it is 1.482e-323
exercise 6: buggy probabilities add up to 1.7500, fixed ones to 1.0000
exercise 7: 2 marks, 1 links -> P(spam) = 0.9661
exercise 7: 1 marks, 1 links -> P(spam) = 0.0298
exercise 7: 2 marks, 0 links -> P(spam) = 0.0898
exercise 7: 0 marks, 2 links -> P(spam) = 0.0898
```

</details>

**7.** Extend the Gaussian idea to two numeric columns: for each message the number of exclamation marks and the number of links. The class's log score is the log prior plus the sum, over the columns, of the log density. Write `fit` and `predict_proba`, and give P(spam) for 2 marks and 1 link.

<details><summary>Solution</summary>

Fit a mean and a variance per class and per column (add a tiny constant to each variance), then add log priors and log densities and normalise with the largest-first trick of section 6. The program in the solution of exercise 6 does it on a constructed table of five ham and three spam messages and gives P(spam) = 0.9661 for 2 marks and 1 link, 0.0298 for 1 mark and 1 link.

</details>

**A decision**

<details><summary><strong>8. A team plans to show reviewers "spam probability 99.8%" next to each message from a naive Bayes model, and to auto-delete everything above 99%. What do you tell them, and what do you check first?</strong></summary>

That the number is a score, not a probability: in the breast-cancer measurement, naive Bayes was "sure" on 95.6% of the rows and right on 95.8% of those, not on 99% or more, and adding redundant columns made it worse while the accuracy stayed put. Before auto-deleting, measure the model's precision at the threshold on held-out mail (what share of the deleted mail was really spam), calibrate on rows it was not fitted on and check again, and keep a path for a user to recover a deleted message. Rank by the score if you must, but set the threshold by the measured precision.

</details>

**An independent exercise**

**9.** On scikit-learn's digits data, which `alpha` gives the best cross-validated accuracy for `MultinomialNB`, among 0.001, 0.01, 0.1, 0.3, 1, 3, 10 and 30? Is the winner clearly better than the default, 1? Use 5-fold cross-validation repeated 4 times and report the spread.

<details><summary>Solution</summary>

```python
"""Exercise 9: which alpha is best for MultinomialNB on the digits, and is the difference more than noise?

Accuracy is the mean over 5-fold stratified cross-validation repeated 4 times (20 folds), with the spread over the folds.
"""
import numpy as np
import sklearn
from sklearn.datasets import load_digits
from sklearn.model_selection import RepeatedStratifiedKFold, cross_val_score
from sklearn.naive_bayes import MultinomialNB

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_digits(return_X_y=True)
cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=4, random_state=0)
best = None
for alpha in (0.001, 0.01, 0.1, 0.3, 1.0, 3.0, 10.0, 30.0):
    s = cross_val_score(MultinomialNB(alpha=alpha), X, y, cv=cv)
    print(f"alpha {alpha:7g}: {s.mean():.4f} +/- {s.std():.4f}")
    if best is None or s.mean() > best[1]:
        best = (alpha, s.mean())
print(f"\nhighest mean: alpha {best[0]:g} at {best[1]:.4f}")
```

```text
numpy 2.6.0  scikit-learn 1.10.0
alpha   0.001: 0.8987 +/- 0.0161
alpha    0.01: 0.8989 +/- 0.0160
alpha     0.1: 0.8994 +/- 0.0161
alpha     0.3: 0.8994 +/- 0.0161
alpha       1: 0.8990 +/- 0.0158
alpha       3: 0.8993 +/- 0.0159
alpha      10: 0.9004 +/- 0.0160
alpha      30: 0.9011 +/- 0.0165

highest mean: alpha 30 at 0.9011
```

The highest mean is at alpha 30 (0.9011), and alpha 1 gives 0.8990. The whole range moves by 0.0024, while the spread over the folds is about 0.016: the winner is not clearly better than the default. Pick the default and move on; a difference smaller than the spread is not a finding.

</details>

### Interview questions

**Beginner**

> [!interview]
> What is naive Bayes, and what is naive about it?

<details><summary>What a strong answer covers</summary>

- It scores each class by the prior times the product of the likelihoods of each column, and picks the class with the largest score: Bayes' theorem with the columns assumed independent given the class.
- That independence is the naive part: it is almost never true, and it is what makes the model fit by counting and work with many columns and few rows.

</details>

> [!interview]
> Why do we use logarithms when classifying with naive Bayes?

<details><summary>What a strong answer covers</summary>

- A product of hundreds of probabilities underflows to exactly 0.0 (0.02 to the power 191 does), and two classes then tie; a sum of logs stays an ordinary number and keeps their order (-1564.81 against -1585.33 for 400 words).
- To recover a probability, subtract the larger log score from both before taking the exponential.

</details>

> [!interview]
> What is Laplace smoothing and what problem does it solve?

<details><summary>What a strong answer covers</summary>

- Adding a constant (1 for Laplace) to every word count and $\alpha V$ to the class total, so that a word unseen in a class has a small probability instead of 0 and cannot veto the class.
- Show it with a number: "win meeting" gets no answer without smoothing (0 / 0) and 0.3987 with alpha 1.

</details>

**Intermediate**

> [!interview]
> Naive Bayes has good accuracy on your data but poor log loss. Why, and what do you do?

<details><summary>What a strong answer covers</summary>

- Correlated columns are counted as independent evidence, so the probabilities are pushed to 0 and 1 (section 9: accuracy 0.938, log loss 0.604, against 0.979 and 0.074 for logistic regression; section 10: 16 copies of each column took the log loss to 2.023 with accuracy unchanged).
- Use the ranking or the class, remove redundant columns, or calibrate (sigmoid or isotonic) inside a cross-validation; and say that calibrating did not close the gap to logistic regression here (0.157 and 0.206 against 0.074).

</details>

> [!interview]
> When would you choose Gaussian, and when multinomial?

<details><summary>What a strong answer covers</summary>

- Multinomial for counts or non-negative frequencies (word counts, TF-IDF); Gaussian for real-valued measurements that are roughly bell-shaped within a class.
- Be honest about the limits: on the digits the multinomial model scored 0.899 against 0.843 for the Gaussian although the pixels are intensities, not counts, so check on held-out rows; and tune `var_smoothing` for the Gaussian one (0.843 to 0.921).

</details>

> [!interview]
> You have 30 labelled messages. Naive Bayes or logistic regression?

<details><summary>What a strong answer covers</summary>

- Naive Bayes is a reasonable first choice at a very small size: it estimates each word's frequency separately, and in the simulation with 3 documents per class it reached 0.993 with alpha 1. Ng and Jordan (2001) say, in their abstract, that a generative classifier like naive Bayes "may also approach its (higher) asymptotic error much faster" than logistic regression.
- But measure, do not assume: with more data logistic regression is usually better, and the answer depends on how redundant the columns are.

</details>

### Advanced practice

> [!interview]
> Show that two-class naive Bayes is a linear classifier.

<details><summary>What a strong answer covers</summary>

- The log-odds are $\log\frac{P(1)}{P(0)} + \sum_j x_j \log\frac{P(w_j \mid 1)}{P(w_j \mid 0)}$ for the multinomial model: a constant plus a weighted sum of the counts, with weights that are log ratios of word probabilities.
- In section 13 the formula agreed with scikit-learn's log-odds to 1.2e-12 on the digits 3 and 8, and the naive Bayes and logistic regression weights had a correlation of only 0.573, so they are two ways to fit a linear score, not the same fit.

</details>

<details><summary><strong>Drill 1. (Advanced) Under what conditions is the naive Bayes classifier optimal for accuracy even when the independence assumption fails?</strong></summary>

Domingos and Pazzani (1997) show that the classifier can be optimal under zero-one loss (the misclassification rate) even when the independence assumption is violated by a wide margin, because the class with the largest score can be the right one while the probabilities are wrong. The abstract says that the region where the probability estimates are optimal for squared error is "a second-order infinitesimal fraction of the region of zero-one optimality". That is the theory behind section 10's result: the class is robust, the probability is not.

</details>

<details><summary><strong>Drill 2. (Advanced) Show that the smoothed word probability is the posterior mean under a symmetric Dirichlet prior with parameter $\alpha$.</strong></summary>

With counts $N_w$ and a prior $\text{Dirichlet}(\alpha, \dots, \alpha)$ over the $V$ word probabilities, the posterior is $\text{Dirichlet}(N_1 + \alpha, \dots, N_V + \alpha)$, and the mean of its $w$-th component is $(N_w + \alpha) / (\sum_j N_j + V\alpha) = (N_w + \alpha) / (N_c + \alpha V)$, the formula of section 3. So Laplace smoothing is "I believe every word has been seen $\alpha$ times before I start": for the word "meeting" and the spam class, $(0 + 1)/(8 + 6) = 0.0714$.

</details>

## 13. A Linear Model in Disguise (Advanced)

**The formula.** For two classes, take the log of the ratio of the two classes' multinomial scores. The $\log P(\text{words})$ cancels, and what is left is

$$\log\frac{P(1 \mid x)}{P(0 \mid x)} \;=\; \underbrace{\log\frac{P(1)}{P(0)}}_{b} \;+\; \sum_{j=1}^{V} x_j\,\underbrace{\log\frac{P(w_j \mid 1)}{P(w_j \mid 0)}}_{w_j}$$

| Symbol | Meaning |
|:---:|:---|
| $x_j$ | how many times word (or pixel) $j$ occurs in the row |
| $w_j$ | the weight of word $j$: how much one more occurrence shifts the log-odds towards class 1 |
| $b$ | the log prior odds |

This is the same form as logistic regression, a weighted sum then a sigmoid ([Module 04](../04-logistic-regression-and-odds-ratios/README.md)). The difference is how the weights are found: naive Bayes sets each one from counts, on its own, without looking at the other words; logistic regression finds all of them together to minimise the log loss. The program checks the formula on the digits 3 and 8 and compares the two sets of weights:

```python
"""Naive Bayes is a linear model in disguise: for two classes its log-odds are a weighted sum of the columns plus a constant.

Checked on the digits 3 and 8 (a two-class slice of scikit-learn's digits data), then compared with logistic regression on the same rows.
"""
import numpy as np
import sklearn
from sklearn.datasets import load_digits
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import MultinomialNB

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_digits(return_X_y=True)
keep = np.isin(y, [3, 8])
X, y = X[keep], (y[keep] == 8).astype(int)
Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.3, stratify=y, random_state=0)
print(f"{len(y)} images ({int((y == 0).sum())} threes, {int((y == 1).sum())} eights), 64 pixel columns; {len(ya)} to fit, {len(yb)} to test")

nb = MultinomialNB(alpha=1.0).fit(Xa, ya)
w = nb.feature_log_prob_[1] - nb.feature_log_prob_[0]           # one weight per pixel: log of the ratio of the two classes' word probabilities
b = nb.class_log_prior_[1] - nb.class_log_prior_[0]             # one constant: log prior odds
by_formula = Xb @ w + b
by_sklearn = nb.predict_log_proba(Xb)[:, 1] - nb.predict_log_proba(Xb)[:, 0]
print(f"\nlargest difference between w.x + b and scikit-learn's log-odds: {np.abs(by_formula - by_sklearn).max():.2e}")
print(f"the prior log-odds b = {b:.4f}; weights range from {w.min():.3f} to {w.max():.3f}")

lr = LogisticRegression(max_iter=5000).fit(Xa, ya)
print(f"\ntest accuracy: naive Bayes {nb.score(Xb, yb):.3f}, logistic regression {lr.score(Xb, yb):.3f}")
print(f"correlation between the 64 naive Bayes weights and the 64 logistic regression weights: {np.corrcoef(w, lr.coef_[0])[0, 1]:.3f}")
print(f"sizes of the weights (mean absolute value): naive Bayes {np.abs(w).mean():.3f}, logistic regression {np.abs(lr.coef_[0]).mean():.3f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
357 images (183 threes, 174 eights), 64 pixel columns; 249 to fit, 108 to test

largest difference between w.x + b and scikit-learn's log-odds: 1.22e-12
the prior log-odds b = -0.0562; weights range from -2.913 to 2.043

test accuracy: naive Bayes 0.954, logistic regression 1.000
correlation between the 64 naive Bayes weights and the 64 logistic regression weights: 0.573
sizes of the weights (mean absolute value): naive Bayes 0.639, logistic regression 0.108
```

What to notice:

- **The formula is exact:** the largest difference between $w \cdot x + b$ and scikit-learn's log-odds is 1.22e-12.
- **The two models are not the same linear model.** Test accuracy is 0.954 for naive Bayes and 1.000 for logistic regression on these 108 test images, and the weights have a correlation of 0.573. The naive Bayes weights are larger (mean absolute value 0.639 against 0.108), because each pixel is treated as separate evidence: the over-confidence of section 10, seen in the weights.
- **A practical consequence:** a naive Bayes model can be served as a dot product, and its weights are readable: the pixels with the largest positive weights are the ones that most favour an eight over a three.

## 14. Why It Classifies Well and Estimates Badly (Advanced)

Two papers explain the two halves of the lesson's measurements; the text cited here is from their abstracts on the pages listed under Further Reading.

**Why the class can be right while the probability is wrong.** Domingos and Pazzani (1997) show that the simple Bayesian classifier "can be optimal under zero-one loss (misclassification rate) even when this assumption is violated by a wide margin". Naive Bayes needs only that the right class gets the largest score, not that the scores are probabilities. Redundant columns inflate both scores, and often do so in the same direction. Section 10 is the measurement: accuracy flat, log loss up.

**Why it can win with few rows and lose with many.** Ng and Jordan (2001) compare logistic regression (a discriminative model, which fits the class boundary directly) with naive Bayes (a generative model, which fits how each class produces its columns). Their abstract reports two regimes: "while discriminative learning has lower asymptotic error, a generative classifier may also approach its (higher) asymptotic error much faster". With few rows naive Bayes may do better; with many, logistic regression wins. This lesson's measurements are consistent with it and do not prove it: wine (178 rows) had 0.972 against 0.982, and digits (1,797 rows) had 0.899 against 0.970. Which model for which data is measured on four data sets in the lesson [When to Use Which: Linear Models, KNN, Naive Bayes and SVM](../08-when-to-use-which-linear-models-knn-naive-bayes-and-svm/README.md) later in this track.

**What the model estimates.** Fitting is closed-form: each word probability is a count over a total, so the maximum-likelihood estimate (the one that makes the training data most likely, [Track 02, Module 07](../../02-math-for-machine-learning/07-maximum-likelihood-and-map-estimation/README.md)) for the multinomial model is the count ratio with $\alpha = 0$, and smoothing is the Dirichlet-prior estimate of exercise Drill 2. Fitting needs one pass over the data and no iteration, which is why the model can also be updated with `partial_fit` as new batches arrive.

## Cheat Sheet

> [!cheatsheet] Naive Bayes: Gaussian and multinomial
> ### The moves
> - `MultinomialNB(alpha=1.0).fit(counts, y)`: word counts or other non-negative numbers; `CountVectorizer().fit_transform(texts)` makes the counts
> - `GaussianNB(var_smoothing=1e-9).fit(X, y)`: real-valued columns, one bell curve per class and column (`theta_`, `var_`)
> - `model.predict_proba(X)`, `model.predict_log_proba(X)`: use the log version for long messages
> - By hand: score = prior x product of likelihoods; add logs; subtract the largest log score before `exp`
> - Smoothed word probability: `(count + alpha) / (class_total + alpha * V)`
>
> ### Decide
> - Counts or frequencies: multinomial. Measured numbers: Gaussian (tune `var_smoothing`).
> - Very small training set or thousands of columns: a good first model; fit by one pass.
> - You need a probability you can quote: calibrate inside the cross-validation, or use logistic regression.
> - Columns that repeat each other: drop the copies first.
>
> ### Numbers worth remembering
> - Spam example: P(spam | free) = 0.7500; "free now" 0.9091 by the shortcut, 0.8056 with alpha 1.
> - A product of 0.02 per word hits 0.0 at 191 words; the sum of logs is -747.2.
> - Wine: 0.972 (GaussianNB) against 0.982 (logistic regression). Digits: 0.843, 0.899 and 0.970.
> - Breast cancer: log loss 0.604 for naive Bayes against 0.074 for logistic regression, with accuracy 0.938 against 0.979.
> - 16 copies of each column: log loss 2.023, accuracy 0.935.
>
> ### Traps
> - `alpha=0`: a zero count gives `-inf` and `[nan nan]`.
> - A probability above 0.99 from naive Bayes was right 95.8% of the time in section 9.
> - `MultinomialNB` on negative numbers raises an error.
> - Default `var_smoothing` on pixels or columns that are constant within a class.
> - Repeated columns count as repeated evidence.
>
> ### Before you ship
> - [ ] Score on held-out rows and compare with the biggest-class answer.
> - [ ] Report log loss or a reliability table, not only accuracy.
> - [ ] Tune `alpha` or `var_smoothing` by cross-validation.
> - [ ] Drop duplicate or near-duplicate columns.

## Further Reading and Sources

- [scikit-learn user guide: Naive Bayes](https://scikit-learn.org/stable/modules/naive_bayes.html): the smoothed formula of section 3, the sentence that setting α = 1 is called Laplace smoothing, and the sentence that naive Bayes "is known to be a bad estimator, so the probability outputs from predict_proba are not to be taken too seriously" (section 9).
- [`GaussianNB` reference](https://scikit-learn.org/stable/modules/generated/sklearn.naive_bayes.GaussianNB.html): `var_smoothing`, "portion of the largest variance of all features that is added to variances for calculation stability", and `epsilon_` (sections 7 and 8).
- [`MultinomialNB` reference](https://scikit-learn.org/stable/modules/generated/sklearn.naive_bayes.MultinomialNB.html): `alpha=1.0` and `force_alpha=True` as defaults (section 7), "suitable for classification with discrete features (e.g., word counts for text classification)".
- [scikit-learn example: comparison of calibration of classifiers](https://scikit-learn.org/stable/auto_examples/calibration/plot_compare_calibration.html): "GaussianNB tends to push probabilities to 0 or 1", explained by correlated columns (sections 9 and 10).
- [Domingos and Pazzani, "On the optimality of the simple Bayesian classifier under zero-one loss", *Machine Learning* 29:103 to 130 (1997)](https://link.springer.com/article/10.1023/A:1007413511361): the abstract, quoted in section 14.
- [Ng and Jordan, "On discriminative vs. generative classifiers: a comparison of logistic regression and naive Bayes", NeurIPS 14 (2001)](https://papers.nips.cc/paper_files/paper/2001/hash/7b7a53e239400a13bd6be6c91c4f6c4e-Abstract.html): the abstract, quoted in section 14 and in the interview answers.
- [scikit-learn toy datasets](https://scikit-learn.org/stable/datasets/toy_dataset.html): the wine, digits and breast-cancer data of sections 8 to 10 and 13.

## Next

Continue to **[Handling Class Imbalance: Weights, SMOTE and Thresholds](../06-handling-class-imbalance-weights-smote-thresholds/README.md)**, which deals with the case where one class is rare, and with moving the threshold on a probability like the ones in this lesson.

[← Previous Module](../05-multiclass-softmax-and-one-vs-rest/README.md) | [Track Overview](../README.md) | [Next Module →](../06-handling-class-imbalance-weights-smote-thresholds/README.md)
