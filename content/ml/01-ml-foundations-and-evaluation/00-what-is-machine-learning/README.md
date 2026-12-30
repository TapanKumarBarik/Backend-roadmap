# Module 00: What Is Machine Learning? Learning From Examples, Parameters, Loss, and Generalization

## What You Will Learn

- Say what a model, a parameter and a loss are, using a rule with one number in it.
- Count by hand how many of eight samples a rule gets wrong, and explain why the count on the samples you chose the rule from flatters it.
- Compare a learned model with a baseline that learns nothing, on samples neither of them has seen.

## Before You Start

- [Track 01 Overview](../README.md).
- Helpful, not required: [NumPy arrays](../../00-python-data-stack-and-eda/01-numpy-ndarrays-dtypes-and-memory-layout/README.md) for the array vocabulary.
- Who this is for: backend engineers, data engineers and new ML engineers who will build, run or review a system that contains a model.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---:|---|
| Core | Why This Matters, Build It Up, 1, 2 and 3 | about 15 minutes | Explain what learning is, hand-check a rule, and say why only unseen samples give an honest score |
| Hands-on | 4 to 8 | about 25 minutes, plus the exercises | Write the smallest learner yourself, run real scikit-learn comparisons, and avoid the common mistakes |
| Advanced | 9 and the senior answers | optional | Answer interview questions on parameters, loss and generalization |

Reading time counts the prose at 200 words a minute; running the programs and doing the exercises takes longer.

## In 60 Seconds

A model is a function with numbers in it, called parameters. Learning is choosing those numbers so that a loss (here, a count of mistakes) is small on examples. Whether the function is any good is a different question: it has to be answered on examples it did not learn from, and compared with a baseline that learns nothing. On the 569 breast-cancer samples that ship with scikit-learn, a rule with one learned number (`radius > 15.05`) scores 0.892 on the 426 samples it was set on and 0.881 on 143 it never saw, against 0.629 for always answering "benign". The rest of the track is that move with more numbers.

> [!TIP]
> **The Golden Rule of Machine Learning:** Machine learning is **choosing the parameters of a function by measuring it on examples**. Whether the function is any good is a question about **examples it has not seen**, and it can only be answered honestly by holding some examples back and comparing against a simple baseline. Every technique in this track (splits, cross-validation, metrics, calibration, error analysis) exists to answer that one question without fooling yourself.

---

## Why This Matters (Core)

A model is software whose behaviour was **learned from data instead of written by a person**. That changes what can go wrong. A bug in ordinary code is a line you can point at; a flaw in a model is usually a flaw in the **examples** it learned from, in the **question** it was asked, or in how it was **measured**, and none of those is a line of code. The failures are quiet: the service returns a confident answer and nothing crashes.

Two engineering sources say the same thing from experience. Google's *Rules of Machine Learning* opens with "Don't be afraid to launch a product without machine learning" and says "Most of the problems you will face are, in fact, engineering problems." And the NeurIPS 2015 paper *Hidden Technical Debt in Machine Learning Systems* argues "it is dangerous to think of these quick wins as coming for free", listing risk factors that include "boundary erosion, entanglement, hidden feedback loops, undeclared consumers, data dependencies, configuration issues, changes in the external world".

This module gives you the vocabulary and the three ideas that the rest of the track builds on: **a model is a function with learned parameters**, **training is optimization of a loss on examples**, and **quality means generalization to new data**. You will implement the smallest possible learner in four languages, run real scikit-learn experiments, and read one real, well-documented failure: Google Flu Trends.

## Build It Up: Learning One Number (Core)

### By Hand: Eight Samples and One Threshold

Real data first. scikit-learn ships the Wisconsin Diagnostic Breast Cancer data (Wolberg, Street and Mangasarian; 569 samples, each described by 30 measurements of a digitized image of a cell sample; the diagnosis is `0` for malignant and `1` for benign). Take one of the measurements, the **mean radius**, and eight of the samples, sorted by it:

| Sample | 21 | 3 | 37 | 20 | 39 | 19 | 38 | 22 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mean radius | 9.504 | 11.42 | 13.03 | 13.08 | 13.48 | 13.54 | 14.99 | 15.34 |
| Diagnosis | benign | malignant | benign | benign | malignant | benign | malignant | malignant |

A rule with one number in it: **malignant if the radius is above t**. The rule is fixed; only t is not. Choosing t from examples is learning in its smallest form.

**Pause here.** On paper: how many of the eight does the rule get wrong at t = 13, and how many at t = 14?

<details><summary>Check your answer</summary>

At t = 13, **4** are wrong: 13.03, 13.08 and 13.54 are benign but above 13, and 11.42 is malignant but below it. At t = 14, **2** are wrong: 11.42 and 13.48 are malignant but below 14, and every other sample is on the right side. The program below counts 3 for t = 10 and 3 for t = 15, so among these four rules, 14 is the best on these eight samples. Eight samples are far too few to trust a choice, which is why the next step uses all the training samples.

</details>

### The Slow Way: Try Every Threshold

The direct program tries every threshold that sits between two neighbouring radii, and for each one passes over all the training samples to count the mistakes. With the 426 samples that this lesson keeps for learning there are 350 such thresholds, so **149,100 comparisons**. That is cheap here, and it is the right first program, because it is obviously correct. Its cost is samples times thresholds, which grows with the square of the data: for a million samples with a million different radii it would be a million million comparisons.

### One Change at a Time: Sort Once, Then Sweep

Sort the samples by radius once. Walking the threshold up past one sample changes the count of mistakes by exactly one: a malignant sample that moves to the benign side becomes a mistake, a benign one stops being a mistake. One update per sample replaces a pass over all of them. The program checks that the sweep gives the same 350 counts as the slow way, then learns t from the training samples, scores it on the 143 samples it never saw, and shows what happens if t is chosen by looking at those instead.

```python
"""Learning one number from examples. Real data: the 569 breast-cancer samples that ship with scikit-learn (0 = malignant, 1 = benign). The rule is
'malignant if the mean radius is above t', and the only thing to learn is t."""
import time

import numpy as np
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import train_test_split

data = load_breast_cancer()
radius, label = data.data[:, 0], data.target  # mean radius (the data set gives no unit), and the diagnosis

# By hand: eight samples, and the mistakes of four rules written by a person.
rows = [3, 19, 20, 21, 22, 37, 38, 39]
print("eight samples, sorted by mean radius:")
for i in sorted(rows, key=lambda i: radius[i]):
    print(f"  sample {i:2d}  radius {radius[i]:6.3f}  {'malignant' if label[i] == 0 else 'benign'}")
for t in (10, 13, 14, 15):
    wrong = sum((radius[i] > t) != (label[i] == 0) for i in rows)
    print(f"rule radius > {t:2d}: {wrong} of {len(rows)} wrong")


def mistakes_slow(t, r, y):
    """Count the samples the rule gets wrong by looking at every one of them."""
    wrong = 0
    for value, answer in zip(r, y):
        guess = 0 if value > t else 1
        wrong += guess != answer
    return wrong


X_train, X_test, y_train, y_test = train_test_split(data.data, label, test_size=0.25, stratify=label, random_state=0)
r_train, r_test = X_train[:, 0], X_test[:, 0]

# The slow way: try every threshold between two neighbouring radii, and count the mistakes of each by a pass over all the samples.
values = np.unique(r_train)
candidates = (values[:-1] + values[1:]) / 2
start = time.perf_counter()
errors_slow = [mistakes_slow(t, r_train, y_train) for t in candidates]
slow_s = time.perf_counter() - start
print(f"\nslow way: {len(candidates)} candidate thresholds x {len(r_train)} samples = {len(candidates) * len(r_train):,} comparisons, {slow_s:.2f} s on this machine")

# One change: sort the samples once, then walk the threshold up and update the count by one sample at a time.
start = time.perf_counter()
order = np.argsort(r_train, kind="stable")
sorted_r, sorted_y = r_train[order], y_train[order]
wrong = int((sorted_y == 1).sum())  # t below every radius: everything is called malignant, so every benign sample is wrong
errors_fast = []
for k in range(len(sorted_r) - 1):
    wrong += 1 if sorted_y[k] == 0 else -1  # sample k moves from the malignant side to the benign side of the threshold
    if sorted_r[k] != sorted_r[k + 1]:
        errors_fast.append(wrong)
fast_s = time.perf_counter() - start
print(f"sorted sweep: {len(r_train)} samples, one update each, {fast_s * 1000:.2f} ms on this machine; same counts as the slow way: {errors_fast == errors_slow}")

best = int(np.argmin(errors_slow))  # first (lowest) threshold among ties
t_best = float(candidates[best])
accuracy = lambda t, r, y: float(((np.where(r > t, 0, 1)) == y).mean())
print(f"\nlearned threshold: radius > {t_best:.3f} with {min(errors_slow)} mistakes on the {len(r_train)} training samples")
print(f"training accuracy {accuracy(t_best, r_train, y_train):.3f}   test accuracy {accuracy(t_best, r_test, y_test):.3f}   always benign on the test samples {float((y_test == 1).mean()):.3f}")

# Peeking: choose the threshold on the test samples instead.
errors_test = [mistakes_slow(t, r_test, y_test) for t in (np.unique(r_test)[:-1] + np.unique(r_test)[1:]) / 2]
t_test = float(((np.unique(r_test)[:-1] + np.unique(r_test)[1:]) / 2)[int(np.argmin(errors_test))])
print(f"threshold chosen by looking at the test samples: radius > {t_test:.3f}, test accuracy {accuracy(t_test, r_test, y_test):.3f}  <- no longer an honest score")

# How much does the peek flatter, over 20 different splits?
honest, peeked = [], []
for seed in range(20):
    a, b, ya, yb = train_test_split(data.data, label, test_size=0.25, stratify=label, random_state=seed)
    ra, rb = a[:, 0], b[:, 0]
    ta = (np.unique(ra)[:-1] + np.unique(ra)[1:]) / 2
    tb = (np.unique(rb)[:-1] + np.unique(rb)[1:]) / 2
    honest.append(accuracy(float(ta[int(np.argmin([mistakes_slow(t, ra, ya) for t in ta]))]), rb, yb))
    peeked.append(accuracy(float(tb[int(np.argmin([mistakes_slow(t, rb, yb) for t in tb]))]), rb, yb))
print(f"over 20 splits: threshold chosen on the training samples {np.mean(honest):.3f}, chosen on the test samples {np.mean(peeked):.3f}")
```

**Observed output (Python 3.13.14, NumPy 2.5.5, scikit-learn 1.10; the timings are on this machine):**

```text
eight samples, sorted by mean radius:
  sample 21  radius  9.504  benign
  sample  3  radius 11.420  malignant
  sample 37  radius 13.030  benign
  sample 20  radius 13.080  benign
  sample 39  radius 13.480  malignant
  sample 19  radius 13.540  benign
  sample 38  radius 14.990  malignant
  sample 22  radius 15.340  malignant
rule radius > 10: 3 of 8 wrong
rule radius > 13: 4 of 8 wrong
rule radius > 14: 2 of 8 wrong
rule radius > 15: 3 of 8 wrong

slow way: 350 candidate thresholds x 426 samples = 149,100 comparisons, 0.02 s on this machine
sorted sweep: 426 samples, one update each, 0.18 ms on this machine; same counts as the slow way: True

learned threshold: radius > 15.050 with 46 mistakes on the 426 training samples
training accuracy 0.892   test accuracy 0.881   always benign on the test samples 0.629
threshold chosen by looking at the test samples: radius > 14.980, test accuracy 0.888  <- no longer an honest score
over 20 splits: threshold chosen on the training samples 0.891, chosen on the test samples 0.900
```

![A line chart of accuracy against the threshold t on the mean radius, from 8 to 25. The curve on the 426 training samples rises from 0.380 at t = 8 to a peak of 0.892 at t = 15.05, where the curve for the 143 unseen samples is at 0.881, then falls to 0.637 at 25. A dashed line marks 0.629, the accuracy of always answering benign. A red diamond marks 14.98, the threshold chosen by looking at the unseen samples, which scores 0.888 on them.](images/threshold-sweep.svg)

*Both curves peak near the same threshold. The unseen curve is a little lower and rougher, because 143 samples are fewer and each one is 0.7 points.*

What to take from it:

- **Learning is a search for the number that makes the mistakes few.** The learned rule is `radius > 15.05`, with 46 mistakes on 426 samples (0.892).
- **On samples it never saw it scores 0.881**, a little lower than on the samples it was set on, and far above the 0.629 of always answering benign. That gap between the two scores is the subject of this whole module.
- **Choosing t by looking at the unseen samples** gives 14.98 and 0.888 on them: higher, but the score has stopped being an honest statement about new samples, because the samples took part in the choice. Over 20 different splits the honest procedure averages 0.891 and the peeking one 0.900.
- **The rest of the lesson is this move with more numbers.** Workflow 1 learns 31 numbers instead of one, section 4 uses a downhill search instead of a sweep, because 31 numbers cannot be swept, and a loss replaces "number of mistakes" so that the search has a slope to follow.

### Try It: Slide the Threshold

Slide t, or press one of the two buttons. The chart counts the training samples by radius (red bars malignant, blue benign) and scores **every** threshold on the training samples (dark line) and on the unseen ones (amber line); the readouts below it give the numbers for your t. **New split** cuts the 569 samples again at random (the shares stay the same), so you can see how much the learned threshold and its scores move from split to split.

<!-- play: threshold-lab -->

Things to try:

- **Press "Learning from the training samples".** t becomes 15.05: 46 of 426 training samples wrong, 0.892 on them and 0.881 on the unseen samples, as in the program above.
- **Press "Peeking at the unseen samples".** t becomes 14.98 and the unseen accuracy 0.888. The second line under the readouts says how many points the peek gained, and reminds you that the number is no longer honest.
- **Slide t to 12.** Both scores fall (0.671 on the training samples, 0.594 on the unseen ones): too low a threshold calls too many benign samples malignant.
- **Slide t to 22.** 148 of 426 wrong, 0.653 and 0.650: now too many malignant samples are called benign, and the score is close to the 0.629 of always answering benign.
- **Press New split several times.** The learned t and both scores move, and the gain from peeking changes from split to split, so one split is a noisy report.

---

## 1. How It Works: Rules, Examples and Parameters (Core)

### Two Ways to Build Behaviour

**Approach 1: Rules (human writes logic)**

```mermaid
flowchart TD
    R1["Domain knowledge"] --> R2["if / else, thresholds, lookups"]
    R2 --> R3["Program"]
    R3 --> Out["Input in, answer out"]
```

**Approach 2: Learning (examples + score)**

```mermaid
flowchart TD
    L1["Examples: inputs x, answers y"] --> L2["Loss: how wrong is a guess?"]
    L2 --> L3["Optimizer: tune params to lower loss"]
    L3 --> L4["Model: function with learned params"]
    L4 --> Out["Input in, answer out"]
```

In both columns the finished product is a function from an input to an answer. The difference is **where the numbers inside it came from**. A hand-written rule has a threshold a person picked (`radius > 15`). A learned model has parameters (the weights of a linear model, the splits of a tree) that an optimizer picked because they made the loss small on the examples.

### Mitchell's Definition: Task, Experience, Performance

Tom Mitchell's textbook *Machine Learning* (1997) describes the field as "the study of computer algorithms that improve automatically through experience", and its first chapter makes that precise with three parts. A program **learns** from experience **E** with respect to a class of tasks **T** and a performance measure **P** if its performance at the tasks, measured by P, improves with E. Every ML project is a choice of those three things, and a project that cannot name them is not yet a project.

- **T**, the task: what the model is asked to do (classify a message, estimate a time).
- **E**, the experience: the examples it learns from.
- **P**, the performance measure: how you will judge it, *on data it did not learn from*.

Workflow 2 below is this definition measured: the same learner, with more and more experience, and its performance on a fixed set of unseen samples.

### The Life of a Model

**Step 1: Collect, Split, and Train**

```mermaid
flowchart TD
    Data["Data collected from the world"] --> Split["Split: learn, check, hold out"]
    Split --> Train["Training: fit parameters on training samples"]
```

**Step 2: Evaluate and Iterate**

```mermaid
flowchart TD
    Train["Training: fit parameters"] --> Eval["Evaluation: score on unseen samples"]
    Eval -->|"no"| Rethink["Change data, features, model, or question"]
    Rethink --> Train
```

**Step 3: Deployment and Drift Feedback**

```mermaid
flowchart TD
    Eval["Evaluation: good enough?"] -->|"yes"| Ship["Deploy: serve predictions"]
    Ship --> Monitor["Monitor: does world still match data?"]
    Monitor -->|"errors or drift"| Data["Collect new data"]
```

Training is **offline and occasional**, serving is **online and constant**, and monitoring closes the loop, because the world the examples came from keeps changing.

### The Few Equations You Need

A model is a function $\hat{y} = f_\theta(x)$ with parameters $\theta$. A **loss** $L(\hat{y}, y)$ scores one guess; for a number, the squared error $(\hat{y} - y)^2$ is the usual choice. **Training** looks for the parameters that make the average loss over the $n$ training examples small:

$$\theta^{*} = \arg\min_{\theta} \; \frac{1}{n} \sum_{i=1}^{n} L\big(f_\theta(x_i),\, y_i\big)$$

When the loss can be differentiated, the optimizer repeatedly takes a small step **downhill**, where the learning rate $\eta$ sets the step size:

$$\theta \leftarrow \theta - \eta \, \nabla_\theta J(\theta)$$

For a line $\hat{y} = wx + b$ with mean squared error, the two slopes of the error are

$$\frac{\partial J}{\partial w} = \frac{2}{n}\sum_{i}(wx_i + b - y_i)\,x_i, \qquad \frac{\partial J}{\partial b} = \frac{2}{n}\sum_{i}(wx_i + b - y_i)$$

and those two sums are exactly the `gradient` function in section 4. The quantity that matters in practice is not the training error but the **generalization gap**: the error on new data minus the error on the training data. Training lowers the first; evaluation measures the second.

---

## 2. Comparing the Approaches (Core)

### Vocabulary: ML Term, Meaning, and Software Analogy

| Term | Meaning | Software analogy | Who sets it |
| :--- | :--- | :--- | :--- |
| **Example** (sample, row) | One input with, usually, its answer | One test case | The data |
| **Feature** $x_j$ | One measurable input property (a column) | One argument of a function | You, by choosing what to measure |
| **Label** (target) $y$ | The answer the model should produce | The expected output | The data (often the expensive part) |
| **Model** $f_\theta$ | A function whose behaviour depends on parameters | A function with configuration baked in | The learning algorithm family |
| **Parameters** $\theta$ | Numbers **learned** from examples (weights, split points) | Values generated by a build step | The optimizer |
| **Hyperparameters** | Settings **chosen** before learning (learning rate $\eta$, tree depth, regularization strength `alpha`) | Build flags | You |
| **Loss** | What training minimizes: a smooth score of one guess | The build's objective | You |
| **Metric** | What you report and decide on (accuracy, error in minutes) | The acceptance criterion | You, from the business |
| **Training set** | Examples used to fit parameters | The build input | You |
| **Test set** | Examples held back to measure generalization | A release test no one tuned against | You, and you do not look at it while tuning |
| **Inference** | Using the trained model on new input | Running the program | The serving system |
| **Baseline** | A trivial or simple approach you must beat | The current behaviour in production | You |

### Rules, Learning, or Both

| Question | Hand-written rules | Learned model |
| :--- | :--- | :--- |
| What do you need to start? | Someone who knows the rule | Enough labelled examples |
| Can you explain every decision? | Yes, line by line | Sometimes (a linear model's weights), often only in aggregate |
| What happens when the world changes? | Someone edits the rule | The model must be retrained on new data, and you must notice that it is needed |
| Many weak signals that interact? | Rules multiply and conflict | The strength of learning |
| Cost of a wrong answer to maintain | A bug in a line | A data, labelling or drift problem |
| Typical first move | **Start here** (the Rules of ML's Rule #1) | Add it when a baseline plus data justify it |

Most production systems are **both**: a model proposes, rules enforce (a fraud model scores an order, a rule blocks sanctioned countries regardless of the score).

### Three Tasks Written as T, E and P

| Product | T (task) | E (experience) | P (performance measure) |
| :--- | :--- | :--- | :--- |
| Spam filter | Label each message spam or not spam | Messages with labels (for example from users' "report spam" actions) | Share of spam caught while wrongly blocking very little good mail |
| Delivery-time estimate | Predict the minutes from order to door | Past orders with their actual times | Average absolute error in minutes, on future orders |
| Fraud flagging | Flag orders likely to be fraudulent | Past orders and their eventual outcome (chargebacks arrive weeks later) | Precision and recall at the number of orders a team can review |

Notice that **E is not free**: labels for fraud arrive late and are rare, which is why "can we use ML?" is usually a question about the labels.

### Loss Is Not the Metric

| | Loss | Metric |
| :--- | :--- | :--- |
| Used for | Training: must be smooth enough to optimize | Deciding: matches what the business cares about |
| Example for a classifier | Log loss (cross-entropy) | Precision at a fixed recall, or cost per wrong decision |
| Example for a number | Mean squared error | Mean absolute error in minutes |
| Danger | A model can lower the loss while the metric stands still | A metric you cannot optimize directly still needs a loss that moves it |

The two are often different on purpose, and later modules of this track are about choosing and reading metrics.

---

## 3. Real Case Study: Google Flu Trends (Core)

This case is not an invented incident. It is documented in a peer-reviewed policy forum: David Lazer, Ryan Kennedy, Gary King and Alessandro Vespignani, "The Parable of Google Flu: Traps in Big Data Analysis", *Science* 343 (6176), 14 March 2014, pp. 1203–1205. Every statement in the table is from that paper.

| What the paper reports | Detail |
| :--- | :--- |
| The headline | In February 2013 Nature reported that Google Flu Trends (GFT) was "predicting more than double the proportion of doctor visits for influenza-like illness (ILI)" than the US Centers for Disease Control and Prevention (CDC), "despite the fact that GFT was built to predict CDC reports" |
| How it was built | "The methodology was to find the best matches among 50 million search terms to fit 1152 data points" |
| A warning sign | Developers "weeded out" seasonal search terms unrelated to flu but strongly correlated with the CDC data, "such as those regarding high school basketball"; the authors write that this "should have been a warning that the big data were overfitting the small number of cases" |
| Missed the unusual season | It "completely missed the nonseasonal 2009 influenza A-H1N1 pandemic"; "in short, the initial version of GFT was part flu detector, part winter detector" |
| A persistent bias, not a single mistake | After the 2009 update it "has missed high for 100 out of 108 weeks starting with August 2011"; GFT overestimated the 2012–2013 season and overshot 2011–2012 by more than 50% |
| The errors had structure | "Last week's errors predict this week's errors (temporal autocorrelation)", and error varies with the time of year (seasonality) |
| A simple baseline beat it | "Even 3-week-old CDC data do a better job of projecting current flu prevalence than GFT" |
| What would have helped | Combining GFT with lagged CDC data and dynamically recalibrating "can substantially improve on the performance of GFT or the CDC alone" |

**Step 1: How Google Flu Trends Overfit**

```mermaid
flowchart TD
    A["50M candidate search terms"] --> B["Fit 1,152 weekly data points"]
    B --> C["Matches flu + winter-only terms"]
    C --> D["Model: part flu, part winter detector"]
```

**Step 2: How It Failed in Production**

```mermaid
flowchart TD
    D["Model: part flu, part winter detector"] --> E["2009: misses non-seasonal H1N1"]
    D --> F["2011–2013: too high in 100/108 weeks"]
    F --> G["Worse than 3-week-old CDC baseline"]
```

### What to Take From It

1. **A model learns whatever separates its examples, including coincidences.** With 50 million candidate features and 1,152 examples, some features will match by chance. This is overfitting, and Modules 03 and 04 of this track show how to measure it.
2. **Association is not mechanism.** The model found terms that moved with the flu season; it had no way to know which of them were caused by the flu.
3. **Always compare with a simple baseline.** A lagged copy of the very number it was meant to predict beat it. The baseline in Workflow 1 plays the same role.
4. **Look at the errors over time.** Errors that predict the next errors mean the model is missing structure that a plain statistical method could find.
5. **Evaluation does not end at launch.** The paper says that combining sources is "no substitute for ongoing evaluation and improvement". That is the monitoring arrow in the life-of-a-model diagram.

---

## 4. The Smallest Learner in Four Languages (Hands-on)

The program below learns a **line** `y = w x + b` from ten examples. The world that made the examples is `y = 3x + 2` plus noise that no line can explain, and the learner never sees that rule, only the pairs. It starts from a flat line at zero, takes 2,000 downhill steps, and compares the result with the **exact least-squares answer**. All four versions print the same ten lines.

````carousel
```python
"""Learning a line from examples: start with a wrong guess, and move the two parameters downhill on the mean squared error until the
line fits the examples. Then the exact least-squares answer, for comparison, and a prediction for an input never seen."""

XS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
NOISE = [0.3, -0.5, 0.2, 0.4, -0.1, -0.4, 0.5, 0.1, -0.3, 0.2]
# The "world" is y = 3x + 2 plus some noise that no line can explain. The learner sees only the pairs (x, y).
YS = [2.0 + 3.0 * x + e for x, e in zip(XS, NOISE)]
LEARNING_RATE = 0.01
EPOCHS = 2000


def mean_squared_error(w, b):
    total = 0.0
    for x, y in zip(XS, YS):
        total += (w * x + b - y) ** 2
    return total / len(XS)


def gradient(w, b):
    """The slope of the error with respect to w and to b: how much the error grows if each parameter grows."""
    dw = db = 0.0
    for x, y in zip(XS, YS):
        residual = w * x + b - y
        dw += 2 * residual * x
        db += 2 * residual
    return dw / len(XS), db / len(XS)


def least_squares():
    """The closed-form answer for a line: no search needed, because this model is simple enough to solve exactly."""
    n = len(XS)
    mean_x = mean_y = 0.0
    for x, y in zip(XS, YS):
        mean_x += x
        mean_y += y
    mean_x, mean_y = mean_x / n, mean_y / n
    covariance = variance = 0.0
    for x, y in zip(XS, YS):
        covariance += (x - mean_x) * (y - mean_y)
        variance += (x - mean_x) ** 2
    w = covariance / variance
    return w, mean_y - w * mean_x


if __name__ == "__main__":
    w, b = 0.0, 0.0  # the starting guess: a flat line at zero
    print(f"{len(XS)} examples, learning rate {LEARNING_RATE}")
    for epoch in range(EPOCHS + 1):
        if epoch in (0, 1, 10, 100, 500, 2000):
            print(f"epoch {epoch:4d}  w={w:7.4f}  b={b:7.4f}  mse={mean_squared_error(w, b):8.4f}")
        dw, db = gradient(w, b)
        w, b = w - LEARNING_RATE * dw, b - LEARNING_RATE * db
    best_w, best_b = least_squares()
    print(f"least squares   w={best_w:7.4f}  b={best_b:7.4f}  mse={mean_squared_error(best_w, best_b):8.4f}")
    print(f"the world used  w= 3.0000  b= 2.0000  mse={mean_squared_error(3.0, 2.0):8.4f}")
    print(f"prediction for x=12: {w * 12 + b:.4f} (the world's noise-free value is 38)")
```

<!-- slide -->

```typescript
// Learning a line from examples: start with a wrong guess, and move the two parameters downhill on the mean squared error until the
// line fits the examples. Then the exact least-squares answer, for comparison, and a prediction for an input never seen.

const XS: number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const NOISE: number[] = [0.3, -0.5, 0.2, 0.4, -0.1, -0.4, 0.5, 0.1, -0.3, 0.2];
// The "world" is y = 3x + 2 plus some noise that no line can explain. The learner sees only the pairs (x, y).
const YS: number[] = XS.map((x, i) => 2.0 + 3.0 * x + NOISE[i]);
const LEARNING_RATE = 0.01;
const EPOCHS = 2000;

function meanSquaredError(w: number, b: number): number {
  let total = 0.0;
  for (let i = 0; i < XS.length; i++) total += (w * XS[i] + b - YS[i]) ** 2;
  return total / XS.length;
}

/** The slope of the error with respect to w and to b: how much the error grows if each parameter grows. */
function gradient(w: number, b: number): [number, number] {
  let dw = 0.0;
  let db = 0.0;
  for (let i = 0; i < XS.length; i++) {
    const residual = w * XS[i] + b - YS[i];
    dw += 2 * residual * XS[i];
    db += 2 * residual;
  }
  return [dw / XS.length, db / XS.length];
}

/** The closed-form answer for a line: no search needed, because this model is simple enough to solve exactly. */
function leastSquares(): [number, number] {
  const n = XS.length;
  let meanX = 0.0;
  let meanY = 0.0;
  for (let i = 0; i < n; i++) {
    meanX += XS[i];
    meanY += YS[i];
  }
  meanX /= n;
  meanY /= n;
  let covariance = 0.0;
  let variance = 0.0;
  for (let i = 0; i < n; i++) {
    covariance += (XS[i] - meanX) * (YS[i] - meanY);
    variance += (XS[i] - meanX) ** 2;
  }
  const w = covariance / variance;
  return [w, meanY - w * meanX];
}

const fixed = (value: number, width: number): string => value.toFixed(4).padStart(width);

let w = 0.0; // the starting guess: a flat line at zero
let b = 0.0;
console.log(`${XS.length} examples, learning rate ${LEARNING_RATE}`);
for (let epoch = 0; epoch <= EPOCHS; epoch++) {
  if ([0, 1, 10, 100, 500, 2000].includes(epoch)) {
    console.log(`epoch ${String(epoch).padStart(4)}  w=${fixed(w, 7)}  b=${fixed(b, 7)}  mse=${fixed(meanSquaredError(w, b), 8)}`);
  }
  const [dw, db] = gradient(w, b);
  w -= LEARNING_RATE * dw;
  b -= LEARNING_RATE * db;
}
const [bestW, bestB] = leastSquares();
console.log(`least squares   w=${fixed(bestW, 7)}  b=${fixed(bestB, 7)}  mse=${fixed(meanSquaredError(bestW, bestB), 8)}`);
console.log(`the world used  w= 3.0000  b= 2.0000  mse=${fixed(meanSquaredError(3.0, 2.0), 8)}`);
console.log(`prediction for x=12: ${(w * 12 + b).toFixed(4)} (the world's noise-free value is 38)`);
```

<!-- slide -->

```go
// Learning a line from examples: start with a wrong guess, and move the two parameters downhill on the mean squared error until the
// line fits the examples. Then the exact least-squares answer, for comparison, and a prediction for an input never seen.
package main

import "fmt"

var xs = []float64{0, 1, 2, 3, 4, 5, 6, 7, 8, 9}
var noise = []float64{0.3, -0.5, 0.2, 0.4, -0.1, -0.4, 0.5, 0.1, -0.3, 0.2}

const (
	learningRate = 0.01
	epochs       = 2000
)

// The "world" is y = 3x + 2 plus some noise that no line can explain. The learner sees only the pairs (x, y).
func examples() []float64 {
	ys := make([]float64, len(xs))
	for i, x := range xs {
		ys[i] = 2.0 + 3.0*x + noise[i]
	}
	return ys
}

var ys = examples()

func meanSquaredError(w, b float64) float64 {
	total := 0.0
	for i := range xs {
		residual := w*xs[i] + b - ys[i]
		total += residual * residual
	}
	return total / float64(len(xs))
}

// gradient is the slope of the error with respect to w and to b: how much the error grows if each parameter grows.
func gradient(w, b float64) (float64, float64) {
	dw, db := 0.0, 0.0
	for i := range xs {
		residual := w*xs[i] + b - ys[i]
		dw += 2 * residual * xs[i]
		db += 2 * residual
	}
	n := float64(len(xs))
	return dw / n, db / n
}

// leastSquares is the closed-form answer for a line: no search needed, because this model is simple enough to solve exactly.
func leastSquares() (float64, float64) {
	n := float64(len(xs))
	meanX, meanY := 0.0, 0.0
	for i := range xs {
		meanX += xs[i]
		meanY += ys[i]
	}
	meanX /= n
	meanY /= n
	covariance, variance := 0.0, 0.0
	for i := range xs {
		covariance += (xs[i] - meanX) * (ys[i] - meanY)
		variance += (xs[i] - meanX) * (xs[i] - meanX)
	}
	w := covariance / variance
	return w, meanY - w*meanX
}

func main() {
	w, b := 0.0, 0.0 // the starting guess: a flat line at zero
	fmt.Printf("%d examples, learning rate %v\n", len(xs), learningRate)
	for epoch := 0; epoch <= epochs; epoch++ {
		switch epoch {
		case 0, 1, 10, 100, 500, 2000:
			fmt.Printf("epoch %4d  w=%7.4f  b=%7.4f  mse=%8.4f\n", epoch, w, b, meanSquaredError(w, b))
		}
		dw, db := gradient(w, b)
		w -= learningRate * dw
		b -= learningRate * db
	}
	bestW, bestB := leastSquares()
	fmt.Printf("least squares   w=%7.4f  b=%7.4f  mse=%8.4f\n", bestW, bestB, meanSquaredError(bestW, bestB))
	fmt.Printf("the world used  w= 3.0000  b= 2.0000  mse=%8.4f\n", meanSquaredError(3.0, 2.0))
	fmt.Printf("prediction for x=12: %.4f (the world's noise-free value is 38)\n", w*12+b)
}
```

<!-- slide -->

```csharp
// Learning a line from examples: start with a wrong guess, and move the two parameters downhill on the mean squared error until the
// line fits the examples. Then the exact least-squares answer, for comparison, and a prediction for an input never seen.
using System;
using System.Globalization;

CultureInfo.DefaultThreadCurrentCulture = CultureInfo.InvariantCulture;
CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;

double[] xs = { 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 };
double[] noise = { 0.3, -0.5, 0.2, 0.4, -0.1, -0.4, 0.5, 0.1, -0.3, 0.2 };
// The "world" is y = 3x + 2 plus some noise that no line can explain. The learner sees only the pairs (x, y).
double[] ys = new double[xs.Length];
for (int i = 0; i < xs.Length; i++) ys[i] = 2.0 + 3.0 * xs[i] + noise[i];
const double LearningRate = 0.01;
const int Epochs = 2000;

double MeanSquaredError(double w, double b)
{
    double total = 0.0;
    for (int i = 0; i < xs.Length; i++)
    {
        double residual = w * xs[i] + b - ys[i];
        total += residual * residual;
    }
    return total / xs.Length;
}

// The slope of the error with respect to w and to b: how much the error grows if each parameter grows.
(double, double) Gradient(double w, double b)
{
    double dw = 0.0, db = 0.0;
    for (int i = 0; i < xs.Length; i++)
    {
        double residual = w * xs[i] + b - ys[i];
        dw += 2 * residual * xs[i];
        db += 2 * residual;
    }
    return (dw / xs.Length, db / xs.Length);
}

// The closed-form answer for a line: no search needed, because this model is simple enough to solve exactly.
(double, double) LeastSquares()
{
    int n = xs.Length;
    double meanX = 0.0, meanY = 0.0;
    for (int i = 0; i < n; i++)
    {
        meanX += xs[i];
        meanY += ys[i];
    }
    meanX /= n;
    meanY /= n;
    double covariance = 0.0, variance = 0.0;
    for (int i = 0; i < n; i++)
    {
        covariance += (xs[i] - meanX) * (ys[i] - meanY);
        variance += (xs[i] - meanX) * (xs[i] - meanX);
    }
    double slope = covariance / variance;
    return (slope, meanY - slope * meanX);
}

double w = 0.0, b = 0.0; // the starting guess: a flat line at zero
Console.WriteLine($"{xs.Length} examples, learning rate {LearningRate.ToString("0.0#", CultureInfo.InvariantCulture)}");
for (int epoch = 0; epoch <= Epochs; epoch++)
{
    if (epoch is 0 or 1 or 10 or 100 or 500 or 2000)
    {
        Console.WriteLine($"epoch {epoch,4}  w={w,7:F4}  b={b,7:F4}  mse={MeanSquaredError(w, b),8:F4}");
    }
    var (dw, db) = Gradient(w, b);
    w -= LearningRate * dw;
    b -= LearningRate * db;
}
var (bestW, bestB) = LeastSquares();
Console.WriteLine($"least squares   w={bestW,7:F4}  b={bestB,7:F4}  mse={MeanSquaredError(bestW, bestB),8:F4}");
Console.WriteLine($"the world used  w= 3.0000  b= 2.0000  mse={MeanSquaredError(3.0, 2.0),8:F4}");
Console.WriteLine($"prediction for x=12: {w * 12 + b:F4} (the world's noise-free value is 38)");
```
````

**Observed output (identical in Python 3.13.14, Node 24, Go 1.22 and .NET 10):**

```text
10 examples, learning rate 0.01
epoch    0  w= 0.0000  b= 0.0000  mse=315.8500
epoch    1  w= 1.8936  b= 0.3108  mse= 55.2047
epoch   10  w= 3.2290  b= 0.6009  mse=  0.7080
epoch  100  w= 3.1378  b= 1.1756  mse=  0.3247
epoch  500  w= 3.0143  b= 1.9503  mse=  0.1107
epoch 2000  w= 3.0000  b= 2.0400  mse=  0.1084
least squares   w= 3.0000  b= 2.0400  mse=  0.1084
the world used  w= 3.0000  b= 2.0000  mse=  0.1100
prediction for x=12: 38.0400 (the world's noise-free value is 38)
```

Read it as a student of learning:

- **Loss falls quickly, then slowly.** The error drops from 315.85 to 55.20 in one step and to 0.71 in ten, then creeps from 0.32 at epoch 100 to 0.1084 at epoch 2000. Early steps remove large mistakes; late steps polish.
- **Training found the exact answer.** `w=3.0000, b=2.0400` is what least squares gives in one formula. For this tiny model the answer can be computed directly; for models with millions of parameters it cannot, and the downhill search is all you have.
- **The learned line fits the examples better than the true rule does.** `the world used` (3 and 2) has error 0.1100; the learned line has 0.1084. The learner bent slightly to the noise in these ten examples. That small gap is the seed of **overfitting**: with more flexible models, the learner can fit noise a lot.
- **Inference is one multiplication and one addition.** The prediction for the unseen input 12 is 38.04 against the noise-free 38. Training took 2,000 passes; using the model is trivial, an asymmetry you will see at scale in Workflow 3.

---

## 5. Building a Working Example (Hands-on; Python 3.13, NumPy 2.5.5, scikit-learn 1.10, statsmodels 0.15)

Run the scripts in a virtual environment (verified on **Python 3.13.14, scikit-learn 1.10, NumPy 2.5.5, statsmodels 0.15**):

```bash
python -m venv .venv
source .venv/bin/activate        # on Windows: .venv\Scripts\activate
pip install numpy scikit-learn statsmodels
```

### Workflow 1: Four Ways to Decide, Scored on Samples the Learner Never Saw

The data set ships with scikit-learn: 569 tumour samples with 30 measurements each, from the UCI Wisconsin Diagnostic Breast Cancer data (212 malignant, 357 benign; in the data `0` means malignant and `1` benign). The script holds back 143 samples and compares: always the common answer, a rule a person wrote, a learned threshold on one feature, and a learned weight for every feature.

```python
"""Four ways to decide 'malignant or benign' on a real data set that ships with scikit-learn (569 tumour samples, 30 measurements each):
guess the common answer, apply a rule a person wrote, learn one threshold, and learn 31 parameters. All are scored on samples
that were not used to learn anything."""
import numpy as np
import sklearn
from sklearn.dummy import DummyClassifier
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

data = load_breast_cancer()
X, y = data.data, data.target  # target 0 = malignant, 1 = benign
features = list(data.feature_names)
print(f"scikit-learn {sklearn.__version__}, numpy {np.__version__}")
print(f"{X.shape[0]} samples, {X.shape[1]} features; malignant {int((y == 0).sum())}, benign {int((y == 1).sum())}")

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
print(f"learn from {len(y_train)} samples, test on {len(y_test)} the learner never saw\n")

# 1. No learning at all: always say the more common answer in the training samples.
baseline = DummyClassifier(strategy="most_frequent").fit(X_train, y_train)

# 2. A rule written by a person from one measurement, with no data: 'a large tumour is malignant'.
radius = features.index("mean radius")
rule_predictions = np.where(X_test[:, radius] > 15.0, 0, 1)

# 3. Learn one threshold on one feature: a tree of depth 1 searches for the best split.
stump = DecisionTreeClassifier(max_depth=1, random_state=0).fit(X_train, y_train)

# 4. Learn a weight for every feature (and an intercept) after putting the features on one scale.
model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)).fit(X_train, y_train)

rows = [
    ("always the common answer", baseline.score(X_test, y_test), "nothing learned but the majority label"),
    ("hand-written rule: mean radius > 15", float((rule_predictions == y_test).mean()), "no parameters, a number chosen by a person"),
    ("learned stump", stump.score(X_test, y_test), f"1 threshold: {features[stump.tree_.feature[0]]} <= {stump.tree_.threshold[0]:.3f}"),
    ("logistic regression, all 30", model.score(X_test, y_test), "31 parameters: 30 weights and an intercept"),
]
print(f"{'method':38} {'test accuracy':>13}   what it contains")
for name, accuracy, note in rows:
    print(f"{name:38} {accuracy:>13.3f}   {note}")

weights = model[-1].coef_[0]
order = np.argsort(-np.abs(weights))[:3]
print("\nthe three weights with the largest size (features were standardized, so they are comparable):")
for i in order:
    print(f"  {features[i]:22} {weights[i]:+.2f}   (positive pushes towards 'benign')")
print(f"model has {weights.size + 1} learned parameters; its settings that were chosen by a person (hyperparameters): alpha={model[-1].alpha}, max_iter=1000")
```

**Observed Output:**

```text
scikit-learn 1.10.0, numpy 2.5.5
569 samples, 30 features; malignant 212, benign 357
learn from 426 samples, test on 143 the learner never saw

method                                 test accuracy   what it contains
always the common answer                       0.629   nothing learned but the majority label
hand-written rule: mean radius > 15            0.888   no parameters, a number chosen by a person
learned stump                                  0.888   1 threshold: worst perimeter <= 106.100
logistic regression, all 30                    0.958   31 parameters: 30 weights and an intercept

the three weights with the largest size (features were standardized, so they are comparable):
  radius error           -1.21   (positive pushes towards 'benign')
  worst texture          -1.11   (positive pushes towards 'benign')
  mean concave points    -1.11   (positive pushes towards 'benign')
model has 31 learned parameters; its settings that were chosen by a person (hyperparameters): alpha=1.0, max_iter=1000
```

How to read it:

- **The baseline is not zero.** Saying "benign" every time scores 0.629 because 63% of the samples are benign. Any model that cannot beat that has learned nothing; this is why accuracy alone can mislead, a point Module 05 returns to.
- **A hand-written rule scored as well as a learned threshold** (0.888 each). That is not a surprise: the learned stump also uses a single threshold. It is a reminder that on 143 test samples, one sample is 0.7 points, so small differences between methods mean little. The learning curve below shows the size of that noise.
- **Using every measurement helps a lot:** 31 learned parameters reach 0.958. The three largest weights are on features a person would not have picked as the rule, which is the argument for learning when many weak signals interact.
- **Parameters against hyperparameters:** the 31 numbers were *learned*; `alpha=1.0` and `max_iter=1000` were *chosen*. (In scikit-learn 1.10 the regularization strength of `LogisticRegression` is `alpha`; the older name `C` is its inverse, `C = 1 / alpha`, and passing `C` still works but raises a `FutureWarning`.)

### Workflow 2: Performance Improves With Experience (Mitchell's E and P)

The same learner on 4, 10, 20, ... 426 training samples, each size drawn 30 times, all scored on the same 143 unseen samples:

```python
"""Performance improves with experience: the same learner trained on 10, 20, ... 320 samples, each size repeated 30 times with a
different random draw of training samples, always scored on the same 143 samples it never saw."""
import numpy as np
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = load_breast_cancer(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
majority = float(max((y_test == 0).mean(), (y_test == 1).mean()))
print(f"always the common answer: {majority:.3f} on the {len(y_test)} test samples; every learner below starts from the training pool of {len(y_train)}")
print(f"{'training samples':>16} {'mean accuracy':>14} {'std':>6} {'worst':>6} {'best':>6}")

repeats = 30
for size in (4, 10, 20, 40, 80, 160, 320, len(y_train)):
    scores = []
    for repeat in range(repeats):
        rng = np.random.default_rng(repeat)
        while True:  # a draw must contain both classes, or there is nothing to tell apart
            chosen = rng.choice(len(y_train), size=size, replace=False)
            if len(set(y_train[chosen])) == 2:
                break
        model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)).fit(X_train[chosen], y_train[chosen])
        scores.append(model.score(X_test, y_test))
    scores = np.array(scores)
    note = "  (the whole pool: one draw, so no spread)" if size == len(y_train) else ""
    print(f"{size:>16} {scores.mean():>14.3f} {scores.std():>6.3f} {scores.min():>6.3f} {scores.max():>6.3f}{note}")
```

**Observed Output:**

```text
always the common answer: 0.629 on the 143 test samples; every learner below starts from the training pool of 426
training samples  mean accuracy    std  worst   best
               4          0.824  0.088  0.615  0.951
              10          0.874  0.060  0.664  0.944
              20          0.920  0.029  0.860  0.972
              40          0.939  0.016  0.895  0.972
              80          0.949  0.013  0.923  0.972
             160          0.955  0.008  0.937  0.972
             320          0.957  0.007  0.937  0.972
             426          0.958  0.000  0.958  0.958  (the whole pool: one draw, so no spread)
```

Performance rises quickly and then flattens: 0.824 on 4 samples, 0.920 on 20, 0.949 on 80, 0.957 on 320. Two other numbers matter as much as the mean. The **spread falls** (the standard deviation goes from 0.088 to 0.007), which means a small training set gives you a lucky or unlucky model, and the **worst case with 10 samples is 0.664**, barely above the 0.629 baseline. More data helps most at the start; once the curve is flat, more of the same examples will not fix the model, a signal that the limit is the features or the model family, not the amount of data.

![A line chart of accuracy on 143 unseen samples against the number of training samples on a log scale from 4 to 320. The mean rises from 0.824 at 4 samples to 0.920 at 20, 0.949 at 80 and 0.957 at 320, above a dashed line at 0.629 for always answering the common class. A band of one standard deviation narrows from 0.088 at 4 samples to 0.007 at 320.](images/learning-curve.svg)

*Each point is the mean of 30 random draws of that many training samples; the band is one standard deviation.*

### Workflow 3: Training Is Offline and Rare, Inference Is Online and Constant

Three models on one generated data set (40,000 samples, 30 features; this one is synthetic, from `make_classification`), measuring the accuracy, the training time, the time of one prediction, the time of a batch, and the size of the saved model:

```python
"""Training happens rarely and offline; inference happens constantly and online. Three models on the same generated data set
(40,000 samples, 30 features: scikit-learn's make_classification, so synthetic) with the cost of each phase measured."""
import pickle
import time

import numpy as np
from sklearn.datasets import make_classification
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = make_classification(n_samples=40_000, n_features=30, n_informative=15, n_redundant=5, flip_y=0.02, random_state=0)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0)
print(f"{len(y_train):,} samples to learn from, {len(y_test):,} to test on\n")

models = [
    ("logistic regression", make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))),
    ("random forest, 100 trees", RandomForestClassifier(n_estimators=100, n_jobs=1, random_state=0)),
    ("gradient boosting (histogram)", HistGradientBoostingClassifier(random_state=0)),
]
print(f"{'model':30} {'accuracy':>8} {'train':>8} {'1 row':>10} {'10,000 rows':>12} {'saved size':>11}")
for name, model in models:
    t0 = time.perf_counter()
    model.fit(X_train, y_train)
    train_s = time.perf_counter() - t0

    one = X_test[:1]
    model.predict(one)  # warm up
    t0 = time.perf_counter()
    for i in range(300):
        model.predict(X_test[i:i + 1])
    one_ms = (time.perf_counter() - t0) / 300 * 1000

    t0 = time.perf_counter()
    model.predict(X_test)
    batch_ms = (time.perf_counter() - t0) * 1000

    size_mb = len(pickle.dumps(model)) / 1024**2
    print(f"{name:30} {model.score(X_test, y_test):>8.3f} {train_s:>6.2f} s {one_ms:>7.2f} ms {batch_ms:>9.0f} ms {size_mb:>8.2f} MB")
```

**Observed output (Python 3.13.14, NumPy 2.5.5, scikit-learn 1.10; timings are on this machine and move from run to run):**

```text
30,000 samples to learn from, 10,000 to test on

model                          accuracy    train      1 row  10,000 rows  saved size
logistic regression               0.763   0.03 s    0.21 ms         2 ms     0.00 MB
random forest, 100 trees          0.962  21.61 s   10.78 ms       489 ms    45.54 MB
gradient boosting (histogram)     0.962   1.52 s    8.70 ms        62 ms     0.40 MB
```

Five lessons sit in this table:

1. **The model family matters more than tuning:** logistic regression scores 0.763 here, the tree-based models 0.962, because the synthetic data has structure a straight-line boundary cannot express.
2. **The same accuracy can cost very different amounts:** the random forest and gradient boosting both reach 0.962, but in this run training takes 21.61 s against 1.52 s and the saved model is 45.5 MB against 0.4 MB.
3. **Training is a one-off, serving is every request:** the slowest training here took 21.61 s on this machine; a service that answers a million predictions a day pays the per-prediction cost a million times.
4. **Batching is the serving lever:** one gradient-boosting prediction took 8.70 ms, but 10,000 rows took 62 ms, about 6.2 microseconds per row. Calling a model one row at a time pays a fixed overhead each time.
5. **A model is an artifact with a size and a version:** 45.5 MB has to be stored, shipped and loaded by every serving replica, which is why model size appears in engineering decisions.

### Workflow 4: The Generalization Gap on Real Data

The error on the samples a model learned from is not the error it will have on new ones, and how far apart they are depends on how closely the model follows its examples. The data is Engel's 235 Belgian working-class households from the 19th century (`statsmodels.datasets.engel`, the data of Koenker and Bassett's 1982 paper on regression quantiles): yearly income and yearly food spending in Belgian francs. The model predicts a household's food spending as the average of the *k* households with the nearest income, and *k* is the one setting: with `k = 60` every prediction is the average of all 60 training households, with `k = 1` it is the spending of the single nearest one. Each model is fitted to 60 households, drawn 30 different ways, and scored on the 175 households it did not see:

```python
"""The generalization gap on real data: Engel's 235 Belgian working-class households (statsmodels.datasets.engel): yearly income and yearly food
spending, in Belgian francs. A model that predicts food spending from the k households with the nearest income is fitted to 60 households, in 30 different
random draws of the 60, and scored on the 175 households it did not see. A small k follows the 60 households closely, a large k smooths them."""
import numpy as np
from sklearn.neighbors import KNeighborsRegressor
from statsmodels.datasets import engel

frame = engel.load_pandas().data
income, food = frame[["income"]].to_numpy(), frame["foodexp"].to_numpy()
print(f"{len(food)} households: income {income.min():.0f} to {income.max():.0f}, food spending {food.min():.0f} to {food.max():.0f} francs per year")

TRAIN, DRAWS = 60, 30
print(f"fit on {TRAIN} households, score on the other {len(food) - TRAIN}; mean over {DRAWS} draws; error = mean absolute error in francs\n")
print(f"{'neighbours used (k)':>20} {'train error':>12} {'test error':>11} {'gap':>7}")
rows = {}
for k in (1, 2, 3, 5, 10, 20, 40, 60):
    train_errors, test_errors = [], []
    for seed in range(DRAWS):
        chosen = np.random.default_rng(seed).permutation(len(food))
        fit, rest = chosen[:TRAIN], chosen[TRAIN:]
        model = KNeighborsRegressor(n_neighbors=k).fit(income[fit], food[fit])
        train_errors.append(np.abs(model.predict(income[fit]) - food[fit]).mean())
        test_errors.append(np.abs(model.predict(income[rest]) - food[rest]).mean())
    rows[k] = (np.mean(train_errors), np.mean(test_errors))
    note = "  <- every household answered by itself" if k == 1 else ("  <- the average of all 60" if k == TRAIN else "")
    print(f"{k:>20} {rows[k][0]:>12.1f} {rows[k][1]:>11.1f} {rows[k][1] - rows[k][0]:>+7.1f}{note}")

best = min(rows, key=lambda k: rows[k][1])
print(f"\nlowest test error at k = {best}; the training error is lowest at k = {min(rows, key=lambda k: rows[k][0])}")
```

**Observed output (Python 3.13.14, NumPy 2.5.5, scikit-learn 1.10, statsmodels 0.15):**

```text
235 households: income 377 to 4958, food spending 242 to 2033 francs per year
fit on 60 households, score on the other 175; mean over 30 draws; error = mean absolute error in francs

 neighbours used (k)  train error  test error     gap
                   1          0.2       100.4  +100.3  <- every household answered by itself
                   2         52.7        86.7   +34.0
                   3         62.1        83.4   +21.3
                   5         69.2        82.3   +13.1
                  10         77.2        84.0    +6.8
                  20         92.9        96.0    +3.1
                  40        135.2       137.2    +2.0
                  60        203.5       202.8    -0.7  <- the average of all 60

lowest test error at k = 5; the training error is lowest at k = 1
```

![A line chart of mean absolute error in francs against the number of neighbours k, from 60 on the left to 1 on the right. The error on the 60 households learned from falls from 203.5 to 0.2. The error on the 175 unseen households falls from 202.8 to a lowest value of 82.3 at k = 5 and then rises to 100.4 at k = 1. The band between the lines widens to the right.](images/generalization-gap.svg)

*The shaded band is the generalization gap. It is zero for the model that predicts the average and large for the model that answers each household by itself.*

- **The training error only goes one way.** It falls at every step from 203.5 to 0.2, and it is lowest at `k = 1`, where each household is answered by itself. It is 0.2 and not 0 because four of the 235 households share an income with another, so the nearest income is not always the household itself.
- **The error on new households does not.** It falls to 82.3 at `k = 5` and rises again to 100.4 at `k = 1`. The model that is best on the households it has seen is not the one that is best on new ones.
- **The generalization gap is the difference**, +100.3 at `k = 1` and -0.7 at `k = 60` (a model that predicts the average has nothing to overfit, and nothing useful to say). At the best `k` it is +13.1.
- **This lesson chose `k` by looking at the unseen households, which is the mistake of the build-up.** The honest way to choose it is on a validation set held back from the learning samples; Module 02 builds it.

### Workflow 5: Loss Is Not the Metric

Training lowers a loss; the decision uses a metric. The two can part. The breast-cancer samples again, with the logistic regression of Workflow 1 trained with weaker and weaker regularization, which lets the model fit the training samples more and more closely. For each setting the program prints the log loss and the accuracy, on the samples it learned from and on the 143 it did not:

```python
"""Loss is not the metric. The breast-cancer samples again: logistic regression trained with weaker and weaker regularization (alpha is its
strength; in older scikit-learn versions the same setting was called C, and C = 1 / alpha). Training lowers the log loss on the training samples; the
metric that matters here, accuracy on samples never seen, moves much less, and the loss on unseen samples turns around."""
import numpy as np
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, log_loss
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler


X, y = load_breast_cancer(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
print(f"{len(y_train)} samples to learn from, {len(y_test)} unseen; log loss of always predicting the training share of benign: {log_loss(y_test, np.full(len(y_test), y_train.mean())):.3f}\n")
print(f"{'alpha':>9} {'train loss':>11} {'test loss':>10} {'train accuracy':>15} {'test accuracy':>14}")
rows = []
for alpha in (10000, 1000, 100, 10, 1, 0.1, 0.01, 0.001, 0.00001):
    model = make_pipeline(StandardScaler(), LogisticRegression(alpha=alpha, max_iter=100000)).fit(X_train, y_train)
    p_train, p_test = model.predict_proba(X_train)[:, 1], model.predict_proba(X_test)[:, 1]
    rows.append((alpha, log_loss(y_train, p_train), log_loss(y_test, p_test), accuracy_score(y_train, p_train > 0.5), accuracy_score(y_test, p_test > 0.5)))
    print(f"{alpha:>9g} {rows[-1][1]:>11.4f} {rows[-1][2]:>10.4f} {rows[-1][3]:>15.3f} {rows[-1][4]:>14.3f}")
best_loss = min(rows, key=lambda r: r[2])
best_acc = max(rows, key=lambda r: r[4])
print(f"\nlowest test loss at alpha = {best_loss[0]:g} (accuracy {best_loss[4]:.3f}); highest test accuracy {best_acc[4]:.3f}, first reached at alpha = {max(r[0] for r in rows if r[4] == best_acc[4]):g}")
print(f"one test sample is {1 / len(y_test):.3f} of accuracy; the training loss falls from alpha = 1 to alpha = 0.00001 by {rows[4][1] - rows[-1][1]:.4f}, the test loss changes by {rows[-1][2] - rows[4][2]:+.4f}")
```

**Observed output (Python 3.13.14, NumPy 2.5.5, scikit-learn 1.10):**

```text
426 samples to learn from, 143 unseen; log loss of always predicting the training share of benign: 0.659

    alpha  train loss  test loss  train accuracy  test accuracy
    10000      0.5880     0.5928           0.643          0.643
     1000      0.3679     0.3901           0.899          0.881
      100      0.1729     0.2025           0.953          0.951
       10      0.0830     0.1139           0.988          0.958
        1      0.0484     0.0858           0.991          0.958
      0.1      0.0296     0.1030           0.993          0.951
     0.01      0.0140     0.2086           0.998          0.951
    0.001      0.0039     0.5607           1.000          0.937
    1e-05      0.0005     1.8053           1.000          0.944

lowest test loss at alpha = 1 (accuracy 0.958); highest test accuracy 0.958, first reached at alpha = 10
one test sample is 0.007 of accuracy; the training loss falls from alpha = 1 to alpha = 0.00001 by 0.0479, the test loss changes by +1.7195
```

![Two charts over the regularization strength alpha, from 10000 down to 0.00001. Left, the log loss: on the samples learned from it falls from 0.588 to 0.0005; on the unseen samples it falls to a lowest 0.086 at alpha = 1 and then rises to 1.805. Right, accuracy: on the samples learned from it rises to 1.000; on the unseen samples it stays between 0.937 and 0.958 from alpha = 100 on.](images/loss-vs-accuracy.svg)

*Left: the quantity training lowers. Right: the quantity the decision uses. The right-hand axis starts at 0.85.*

- **The training loss falls at every step**, from 0.0484 at `alpha = 1` to 0.0005 at `alpha = 0.00001`, because that is what the optimizer is told to do.
- **The loss on unseen samples turns around** at `alpha = 1` (0.0858) and then rises to 1.8053: the model becomes confidently wrong on some samples it has not seen, and the log loss punishes confidence heavily.
- **The accuracy hardly notices.** On the unseen samples it moves between 0.937 and 0.958 from `alpha = 100` on, and one sample is 0.007 of it, so most of these differences are a few samples. A team that looked only at the accuracy would not see the model getting worse; a team that looked only at the training loss would see it improving all the way.
- **Both numbers are needed, on unseen data.** Which one to act on is a business decision: if the probabilities are used (a risk score, a price), the log loss matters; if only the label is, accuracy or a better metric does.

---

## 6. Exercises and an Independent Challenge (Hands-on)

### Practical Exercises

1. **Break the optimizer.** In the carousel program set `LEARNING_RATE` to `0.1`, then to `0.001`, and run each. Explain both results, and find the largest learning rate that still converges.
2. **One bad example.** Add an eleventh example, `x = 10` with `y = 100`, to the data and fit a line with `numpy.polyfit`. How far do `w` and `b` move, and which property of the squared error explains it?
3. **Write a better rule, honestly.** In Workflow 1, write your own rule from at most two measurements and score it on the test samples. You will be tempted to adjust the thresholds after seeing the score. What have you done to the test set if you do?
4. **Name T, E and P.** For "predict the delivery time of a food order", write T, E and P, a baseline you could ship tomorrow with no learning, and one reason the labels might be biased.

<details><summary>Answers</summary>

1. With `0.1` the weights blow up (`w` is about -3e11 after 16 steps): the step overshoots the valley and each overshoot is bigger than the last. With `0.001` the line is still wrong after 2,000 steps (`w=3.078, b=1.548`, error 0.178): too small a step is just slow. For a line with squared error the step must stay below $2/\lambda_{\max}$, where $\lambda_{\max}$ is the largest curvature of the error; here that is about 58.4, so the limit is about **0.034**. `0.03` converges to the same answer as the program.
2. With the outlier, the least-squares line becomes `w=6.09, b=-7.23` instead of `w=3.00, b=2.04`: one point out of eleven doubled the slope. Squaring the residual makes a large miss count far more than a small one, so the fit bends towards it. An ordinary new point `(10, 32)` instead leaves the line at `w=2.998, b=2.046`. This is why outliers, and robust losses, matter.
3. If you adjust the rule after seeing the test score, the test set has become part of your learning: you have fitted a parameter (your threshold) to it, and its score is now optimistic. This is exactly the mistake the next modules teach you to prevent with a validation set and a final untouched test set.
4. T: predict minutes from order to door. E: past orders with their actual delivery times. P: average absolute error in minutes on future orders. A baseline with no learning: the restaurant's quoted time, or the median time for that restaurant. Biased labels: you only observe orders that were accepted and delivered, so cancelled and very late orders, or areas you did not serve, are missing.

</details>

### Independent Challenge

A product manager asks: "Can we use machine learning to catch fraudulent orders? We have two weeks of orders and 12 confirmed frauds." Write the questions you would ask, say what you would build first, and say how you would decide whether a model is worth shipping.

<details><summary>Architectural Discussion</summary>

Start with the three things: T (flag an order for review before it ships), E (two weeks of orders and only **12 positive examples**, which is far too few to learn from and to hold some back), and P (not accuracy: with fraud this rare, always saying "not fraud" scores above 99%; the measure is how many frauds are caught for the number of reviews the team can do).

Questions: How are frauds confirmed, and how late (chargebacks arrive weeks after the order, so recent orders look clean)? What does a missed fraud cost against a wrongly blocked customer? What do you do today? Which orders are never reviewed, so their frauds are never labelled?

Build first, following the Rules of Machine Learning: **a rules-and-heuristics baseline** (block known bad addresses, flag unusual order size, a velocity limit) and **a pipeline that records every decision and its eventual outcome**, because that is how you get labels. Evaluate it on the later weeks only, never on a random mix of days, so you measure what it will face in production.

Ship a model when it beats the baseline on future data at the review capacity you have, with enough labelled examples that the estimate is stable (a handful of frauds in the test set will give a very noisy number, as Workflow 2 showed for small samples), and with a monitor that tells you when it has stopped working. A model that is not needed yet is a correct answer.

</details>

---

## 7. Common Mistakes and How to Fix Them (Hands-on)

- **Reporting performance on the training data.** A model can fit its own examples perfectly and be useless on new ones. The only meaningful score is on data it did not learn from.
- **Skipping the baseline.** "92% accuracy" means nothing until you know that always guessing the common class gives 63%, or that a lagged copy of last week's value gives 90%.
- **Confusing loss and metric.** A falling loss does not prove the business metric improved; always report the metric you will be judged by.
- **Treating a hyperparameter as learned.** The learning rate, regularization strength and tree depth are choices; if you tune them against the test set, you have used it to learn.
- **Reading a small difference in one split as a real difference.** On 143 samples one prediction is 0.7 points; repeat with different splits (Module 03) before concluding.
- **Believing that more data fixes everything.** The curve flattens: when it does, change the features, the model or the question.
- **Forgetting that the world changes.** The data came from a moment in time; a model with no monitor degrades silently, as Google Flu Trends did.
- **Using ML where a rule would do.** If a threshold works and the cost of an error is low, the maintenance cost of a model is not worth it.

---

## 8. Check Your Understanding (Hands-on)

<details><summary><strong>Checkpoint 1: A teammate reports 97% accuracy on a fraud model. What do you ask?</strong></summary>

Ask what fraction of the data is fraud: if it is 2%, always predicting "no fraud" gets 98%, so 97% is worse than doing nothing. Ask which data the 97% was measured on (training or held-out), whether the split respected time, and what precision and recall it has at the number of cases the team can review. Accuracy on its own cannot answer any of these.

</details>

<details><summary><strong>Checkpoint 2: Training loss keeps falling but your held-out score stopped improving. What is happening?</strong></summary>

The generalization gap is growing: the model is fitting details (including noise) of the training examples that do not carry over to new data. Stop training earlier, simplify the model or constrain it (regularization), add data, or change features. Track both curves; Module 04 develops learning curves and the bias-variance picture.

</details>

<details><summary><strong>Checkpoint 3: The model was accurate for a year and is now getting worse. Where do you look?</strong></summary>

At the world, not the code. Compare today's inputs with the training data (a changed feature, a new customer segment, a new competitor), check whether the labels or their meaning changed, and look at the errors over time: structured errors, like Google Flu Trends' high-for-100-of-108-weeks, point to a missing or changed relationship. Retrain on recent data and, more importantly, add monitoring so you hear about it earlier.

</details>

### Checkpoint Quiz

1. State Mitchell's three parts of a learning problem, and name them for a spam filter.
2. What is the difference between a parameter and a hyperparameter? Give an example of each from Workflow 1.
3. Why is the training error a poor estimate of how a model will do in production?
4. In Workflow 2, what did the shrinking standard deviation tell you, and what did the flattening mean tell you?
5. Name two things that went wrong in Google Flu Trends, in terms of what this module teaches.

<details><summary>Answers</summary>

1. T, the task; E, the experience (the examples); P, the performance measure. For a spam filter: T is labelling a message spam or not, E is messages with labels, P is the share of spam caught while wrongly blocking very little good mail, measured on messages the model did not learn from.
2. A parameter is learned from the examples (one of the 30 weights or the intercept of the logistic regression); a hyperparameter is chosen by a person (`alpha=1.0`, `max_iter=1000`, the learning rate in the carousel program).
3. The model was fitted to those very examples, so their error is optimistic. Production inputs are new, and the relevant error is the generalization error, which is estimated on held-out data.
4. The shrinking spread (0.088 to 0.007) means a small training set gives results that depend heavily on which examples happened to be drawn. The flattening mean (0.949 on 80 to 0.957 on 320) means more examples of the same kind add little, so the limit is elsewhere (features, model family).
5. For example: **overfitting** (50 million candidate terms fitted to 1,152 points, so it matched winter as well as flu), and **no baseline or ongoing evaluation** (a 3-week-old CDC figure beat it, and its errors, high in 100 of 108 weeks and autocorrelated, were a visible signal that it was missing structure).

</details>

---

## 9. Interview Practice (Advanced)

> [!interview]
> Explain to a backend engineer what "training a model" means, and how it differs from writing code.

<details><summary>What a strong answer covers</summary>

- A model is a function with parameters; training searches for the parameter values that make a loss small on examples, instead of a person writing the logic.
- The behaviour is determined by data, loss and the model family, so bugs look like bad data, wrong labels or the wrong question.
- Training is offline and occasional; inference is online and constant; they have different costs.
- Quality is generalization, measured on held-out data against a baseline; mention drift.

</details>

> [!interview]
> When would you not use machine learning?

<details><summary>What a strong answer covers</summary>

- When a simple rule or heuristic already meets the need and the cost of an error is low (Rules of ML, Rule #1).
- When there are no labels or too few, or the labels arrive too late, or the question is not stable.
- When the system must be fully explainable line by line, or where the maintenance cost of retraining and monitoring is not justified.
- Even then, build the baseline and the data pipeline first; they are needed either way.

</details>

---

## Further Reading and Sources

- [Tom Mitchell, *Machine Learning* (McGraw-Hill, 1997), book page](http://www.cs.cmu.edu/~tom/mlbook.html) — the definition "the study of computer algorithms that improve automatically through experience" and the task, experience and performance framing of chapter 1.
- [Lazer, Kennedy, King and Vespignani, "The Parable of Google Flu: Traps in Big Data Analysis" (Science 343(6176), 2014)](https://gking.harvard.edu/publication/the-parable-of-google-flu-traps-in-big-data-analysis/) — the source of every statement in the case study of section 3.
- [Martin Zinkevich, "Rules of Machine Learning: Best Practices for ML Engineering"](https://developers.google.com/machine-learning/guides/rules-of-ml) — Rule #1 (launch without ML), Rule #4 (keep the first model simple) and Rule #5 (test the infrastructure independently).
- [Sculley et al., "Hidden Technical Debt in Machine Learning Systems" (NeurIPS 2015)](https://papers.nips.cc/paper_files/paper/2015/hash/86df7dcfd896fcaf2674f757a2463eba-Abstract.html) — why ML systems cost more to maintain than their code suggests.
- [scikit-learn: `load_breast_cancer`](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_breast_cancer.html) — the data set of Workflows 1 and 2: 569 samples, 30 features, 212 malignant and 357 benign.
- [UCI Machine Learning Repository: Breast Cancer Wisconsin (Diagnostic)](https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic) — the origin of the 569 samples used in the build-up and Workflows 1, 2 and 5 (Wolberg, Street and Mangasarian).
- [statsmodels: the Engel data set](https://www.statsmodels.org/stable/datasets/generated/engel.html) — the 235 household food-spending observations of Workflow 4 (Koenker and Bassett, "Robust Tests for Heteroscedasticity Based on Regression Quantiles", Econometrica 1982).
- [scikit-learn: `LogisticRegression`](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.LogisticRegression.html) — the `alpha` parameter that replaces `C` in version 1.10.

## Cheat Sheet

> [!cheatsheet] What machine learning is, as numbers and moves
> ### The moves
> - `train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)` holds out 143 of 569 samples.
> - `DummyClassifier(strategy="most_frequent")` is the baseline.
> - `model.score(X_test, y_test)` scores on samples never learned from.
> - `make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))` learns 31 numbers.
> - `log_loss(y_test, p)` and `accuracy_score(y_test, p > 0.5)` give loss and metric.
> - `len(pickle.dumps(model))` is the saved size.
>
> ### Decide
> - Start with a rule and a baseline; add a model when they justify it.
> - Curve flat (0.949 at 80, 0.957 at 320 samples): change features or model, not data volume.
> - Choose `k`, `alpha` or a threshold on validation samples, never on the test samples.
> - Report the metric the decision uses; the loss only trains.
> - Serving one row at a time pays a fixed cost: batch.
>
> ### Numbers worth remembering
> - Always benign scores 0.629 on the 143 unseen samples.
> - Threshold `radius > 15.05`: 0.892 learned from, 0.881 unseen.
> - 4 samples: 0.824 +/- 0.088; 320 samples: 0.957 +/- 0.007.
> - `k = 1`: error 0.2 francs learned from, 100.4 unseen; best unseen at `k = 5` (82.3).
> - One test sample is 0.007 of accuracy on 143 samples.
> - `alpha` 1 to 0.00001: unseen log loss 0.0858 to 1.8053, accuracy 0.958 to 0.944.
>
> ### Traps
> - Scoring on the training samples: `k = 1` looks perfect (0.2) and is not.
> - Choosing the threshold by peeking: 0.900 against 0.891 over 20 splits.
> - Accuracy alone: always benign already gets 0.629.
> - A falling training loss says nothing about unseen loss.
> - scikit-learn 1.10: `alpha` replaces `C` (`C = 1 / alpha`); passing `C` raises `FutureWarning`.
>
> ### Before you ship
> - [ ] The score is on samples the model never learned from.
> - [ ] A baseline score sits next to it.
> - [ ] The metric is the one the decision uses.
> - [ ] Settings were chosen on validation samples.
> - [ ] The score was repeated over several splits.
> - [ ] The saved size and the time per row are known.

## Next

Continue to **[Module 01: Problem Framing: Supervised, Unsupervised, Ranking, and RL](../01-problem-framing-supervised-unsupervised-rl/README.md)**, where you decide which of these tasks you actually have before choosing a model.
