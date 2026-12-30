# Module 00: Decision Trees: Gini Impurity, Entropy, and Information Gain

## What You Will Learn

- Compute the Gini impurity of a group by hand, and use it to choose between two candidate cuts of a table.
- Grow a small decision tree from scratch, one cut at a time, and read the questions a fitted scikit-learn tree asks.
- Show with a measurement what `max_depth` does to the accuracy on the rows a tree was grown from and on rows it has not seen.

## Before You Start

- [Track 01, Module 00: What Is Machine Learning?](../../01-ml-foundations-and-evaluation/00-what-is-machine-learning/README.md) for the words model, training rows and test rows.
- [Track 01, Module 02: Train, Validation and Test Splits](../../01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/README.md) for why the score on held-out rows is the honest one.
- Only for the Advanced sections: [Track 02, Module 08: Information Theory](../../02-math-for-machine-learning/08-information-theory-entropy-kl-and-cross-entropy/README.md) for entropy and logarithms in bits.
- You need to read short Python programs: lists, `for` loops and functions.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---:|---|
| Core | In 60 Seconds, Why This Matters, and sections 1 to 3 | about 10 minutes | Sort a table by hand, find a rule, and choose between two rules with the Gini score |
| Hands-on | 4 to 7, and Check Your Understanding and Practice | about 19 minutes, plus running the programs | Grow a tree in the lab and in code, fit a scikit-learn tree on real data, and avoid the common mistakes |
| Advanced | 8 to 14, and the advanced interview questions | optional, about 10 minutes | Explain entropy, why counting mistakes fails, how the best cut is found fast, and why one tree is not enough |

Reading time counts the prose at 210 words a minute (the figure the site uses), with code and its output left out; running the programs and doing the practice takes longer.

## In 60 Seconds

A decision tree predicts by asking a short chain of yes/no questions about a row, such as "more than 7.5 days since the last login?". It learns the questions from examples: it tries every possible question, scores each by how mixed the two groups it creates are, and keeps the one that leaves the cleanest groups. "Mixed" is measured by the Gini impurity, one minus the sum of the squared shares of the classes:

| A group with | Gini impurity |
|---|---:|
| everyone in the same class | 0 |
| 9 of one class and 1 of the other | 0.18 |
| 4 of one class and 1 of the other | 0.32 |
| half and half | 0.5 |

You reach for a tree when you want a model whose questions a person can read, on a table that mixes numbers and categories, with no need to scale the columns. The number that tells you it worked is not the accuracy on the training rows (a deep enough tree reaches 1.000 there on any table) but the accuracy on rows the tree was not grown from: 0.926 for a depth-3 tree on the breast-cancer data of section 6, against 0.629 for always answering with the majority class.

> [!TIP]
> **The Golden Rule of Decision Trees:** A tree is a list of questions chosen one at a time, each the best question for the rows that reach it. Score a question by how much cleaner it leaves the two groups, and score the whole tree on rows it has never seen. A deeper tree always fits its own rows better; it does not always do better on new ones.

---

## Why This Matters (Core)

Suppose you run a subscription service and want to know which customers are about to cancel, so that someone can phone them first. You have a table with one row per customer, a few numbers about the account, and whether the customer cancelled the following month. A decision tree turns that table into a short list of questions: "Did they log in during the last 8 days? If not, how many support tickets did they open?" Each answer sends the customer down one branch, and the end of the branch is a prediction.

> **A constructed scenario.** The service, its customers and every number in sections 1 to 3 are invented for this lesson so that the arithmetic fits on a page. Sections 5 to 7 and the Advanced sections use real data sets that ship with scikit-learn.

Three reasons to learn this model well. A tree's questions can be read, so you can check them with the people who know the business. A tree needs no scaling of the columns (section 7 shows it). And the gradient-boosted tree libraries (XGBoost, LightGBM, CatBoost), which are the usual strongest models on tables, add up many small trees: the rule you learn here for choosing a question is the engine of the rest of this track.

This lesson answers one question: how does the machine choose a question? The answer is short. It tries every possible question and keeps the one that leaves the cleanest groups. The rest of the lesson makes "cleanest" exact, runs the idea in code, and measures it on real data.

## 1. A Table You Can Sort by Hand (Core)

Eight customers, with the days since each one last logged in and whether they cancelled in the next month:

| Customer | Days since last login | Cancelled? |
|:---:|---:|:---:|
| A | 14 | yes |
| B | 2 | no |
| C | 25 | yes |
| D | 5 | no |
| E | 9 | yes |
| F | 1 | no |
| G | 20 | yes |
| H | 6 | no |

**Your turn.** Sort the rows by days since last login, smallest first, and look at the last column. Is there a rule of the form "cancelled if the days since last login is more than ___" that is right for every row?

<details><summary>Answer</summary>

Sorted, the rows read 1 no, 2 no, 5 no, 6 no, 9 yes, 14 yes, 20 yes, 25 yes. The answers change once, between 6 and 9 days, so any cut from 6 up to (not including) 9 works. Take the middle, 7.5: "more than 7.5 days since the last login: predict cancelled". It is right for all eight customers.

</details>

That rule is a decision tree with one question. Drawn as a tree, the question is the **root**, the two answers are **branches**, and the ends are **leaves**, each holding a prediction:

```mermaid
flowchart TD
    Q["More than 7.5 days since the last login?"] -->|"no"| S["Leaf: predict stays"]
    Q -->|"yes"| C["Leaf: predict cancels"]
```

Nobody typed the number 7.5. It came from sorting the rows and finding where the answers change, and that is all a decision tree does, one question at a time. The next section shows why that is not enough.

## 2. A Customer Who Does Not Fit (Core)

Two more customers arrive. Customer I last logged in 12 days ago and is still a subscriber. Customer J logged in only 3 days ago and cancelled anyway. Sorted by days since last login, the ten customers are:

| Customer | F | B | J | D | H | E | I | A | G | C |
|:---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Days since last login | 1 | 2 | 3 | 5 | 6 | 9 | 12 | 14 | 20 | 25 |
| Cancelled? | no | no | yes | no | no | yes | no | yes | yes | yes |

No cut is now right for every row. The old rule, "more than 7.5 days", is wrong for J (3 days, cancelled) and for I (12 days, stayed): two mistakes. A different rule, "more than 13 days", is wrong for J and for E (9 days, cancelled): also two mistakes.

![Ten customers placed on a line by days since last login: stayed customers as dark circles, cancelled customers as amber squares. Rule A cuts at 7.5 days and rule B at 13 days. Both misclassify two customers; rule B has the lower weighted Gini, 0.2857 against 0.3200, because everyone to its right cancelled.](images/customers-and-rules.svg)

*The ten customers and the two rules. Counting mistakes gives a tie; the weighted Gini, defined in the next section, does not.*

Counting mistakes cannot choose between the rules, and yet they are not equally good. Rule B leaves one group (over 13 days: A, G and C) in which everyone cancelled, so about those three customers we are certain. Rule A leaves two groups that are both mixed (four stayed and one cancelled on the left, one stayed and four cancelled on the right). We need a number that says how mixed a group is, and rewards a cut that makes groups more certain. That number is the subject of the next section.

## 3. Gini Impurity: How Mixed Is a Group? (Core)

**The problem.** Give each group of customers a score where 0 means "everyone did the same thing" and a bigger score means "harder to call".

**The numbers.** The groups from section 2, as counts:

| Group | Stayed | Cancelled | Size |
|:---|---:|---:|---:|
| all ten customers | 5 | 5 | 10 |
| rule A, 7.5 days or fewer | 4 | 1 | 5 |
| rule A, more than 7.5 days | 1 | 4 | 5 |
| rule B, 13 days or fewer | 5 | 2 | 7 |
| rule B, more than 13 days | 0 | 3 | 3 |

**The formula.** The Gini impurity of a group is one minus the sum, over the classes, of the squared share of each class:

$$G = 1 - \sum_{k} p_k^{2}$$

| Symbol | Meaning |
|:---:|:---|
| $G$ | the Gini impurity of the group, between 0 and 1 |
| $k$ | one of the classes (here: stayed, cancelled) |
| $p_k$ | the share of the group that is in class $k$: the count of class $k$ divided by the size of the group |
| $\sum_k$ | add up over every class |

**The substitution.** Take "rule A, 7.5 days or fewer": 4 stayed and 1 cancelled out of 5, so $p_{\text{stayed}} = 4/5 = 0.8$ and $p_{\text{cancelled}} = 1/5 = 0.2$:

$$G = 1 - (0.8^{2} + 0.2^{2}) = 1 - (0.64 + 0.04) = 0.32$$

In the same way the five groups score 0.5, 0.32, 0.32, $20/49 = 0.4082$ and 0 (a group that is all one class). The program below prints them.

**Scoring a whole cut.** A cut makes two groups, and a big group matters more than a small one, so weight each group's Gini by its share of the rows. The drop in impurity is what the cut bought:

$$G_{\text{cut}} = \frac{n_L}{n}\,G_L + \frac{n_R}{n}\,G_R, \qquad \text{drop} = G_{\text{parent}} - G_{\text{cut}}$$

| Symbol | Meaning |
|:---:|:---|
| $n_L,\ n_R,\ n$ | the number of rows in the left group, in the right group, and in the group before the cut |
| $G_L,\ G_R,\ G_{\text{parent}}$ | the Gini impurity of the left group, of the right group, and of the group before the cut |
| $G_{\text{cut}}$ | the weighted Gini after the cut: the number to make small |

Rule A: $\tfrac{5}{10}(0.32) + \tfrac{5}{10}(0.32) = 0.32$, a drop of $0.5 - 0.32 = 0.18$. Rule B: $\tfrac{7}{10}(0.4082) + \tfrac{3}{10}(0) = 0.2857$, a drop of $0.5 - 0.2857 = 0.2143$. **Rule B wins**: its groups are cleaner on average, although both rules make two mistakes.

**What the number means.**

- *Why this form?* $G$ is the chance that two customers drawn at random from the group (putting the first back before drawing the second) did different things. For the group of five that is $2 \times 0.8 \times 0.2 = 0.32$. It is a probability, so it has no unit: 0 means certain, and for two classes 0.5 is the worst case, a coin flip.
- *Why weight by size?* A pure group of one customer tells you less than a pure group of 700. Averaging the two Ginis without weights would let a tiny pure group fake a big improvement (Practice, exercise 2).
- *What is the largest value?* $1 - 1/K$ for $K$ classes in equal shares: 0.5 for two classes, $2/3$ for three.
- *Why squares and not absolute values?* Squares make the score curve away from a straight line, so a cut that creates a pure group is rewarded more than one that merely shifts the mix (section 9 shows what goes wrong without the curve).

**The program.** It scores every possible cut of the ten customers. It uses only the standard library, so it runs in the page.

```python
"""Gini impurity of a group of customers, and the best place to cut "days since last login".

Standard library only, so it runs in the page. The ten customers are constructed for this lesson.
"""

# (days since last login, cancelled?) with 1 = cancelled, 0 = stayed. Sorted by days.
customers = [(1, 0), (2, 0), (3, 1), (5, 0), (6, 0), (9, 1), (12, 0), (14, 1), (20, 1), (25, 1)]


def gini(labels):
    """How mixed a group is: 1 minus the sum of squared shares. 0 = everyone alike, 0.5 = an even mix of two kinds."""
    n = len(labels)
    if n == 0:
        return 0.0
    cancelled = sum(labels) / n
    return 1 - cancelled ** 2 - (1 - cancelled) ** 2


def mistakes(labels):
    """If a group answers with its majority, how many customers does it get wrong?"""
    return min(sum(labels), len(labels) - sum(labels))


labels = [y for _, y in customers]
print(f"all {len(labels)} customers: {sum(labels)} cancelled, Gini {gini(labels):.4f}")
print()
print("cut at   left (n, cancelled)   right (n, cancelled)   mistakes   weighted Gini   drop")

days = [d for d, _ in customers]
best = None
for a, b in zip(days, days[1:]):
    cut = (a + b) / 2
    left = [y for d, y in customers if d <= cut]
    right = [y for d, y in customers if d > cut]
    weighted = (len(left) * gini(left) + len(right) * gini(right)) / len(customers)
    wrong = mistakes(left) + mistakes(right)
    drop = gini(labels) - weighted
    print(f"{cut:5.1f}   {len(left):6d} {sum(left):9d}   {len(right):12d} {sum(right):9d}   {wrong:8d}   {weighted:13.4f}   {drop:.4f}")
    if best is None or weighted < best[1]:
        best = (cut, weighted)

print()
print(f"lowest weighted Gini: cut at {best[0]} days, {best[1]:.4f}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
all 10 customers: 5 cancelled, Gini 0.5000

cut at   left (n, cancelled)   right (n, cancelled)   mistakes   weighted Gini   drop
  1.5        1         0              9         5          4          0.4444   0.0556
  2.5        2         0              8         5          3          0.3750   0.1250
  4.0        3         1              7         4          4          0.4762   0.0238
  5.5        4         1              6         4          3          0.4167   0.0833
  7.5        5         1              5         4          2          0.3200   0.1800
 10.5        6         2              4         3          3          0.4167   0.0833
 13.0        7         2              3         3          2          0.2857   0.2143
 17.0        8         3              2         2          3          0.3750   0.1250
 22.5        9         4              1         1          4          0.4444   0.0556

lowest weighted Gini: cut at 13.0 days, 0.2857
```

What to notice:

- **The first line is the number from the table:** all ten customers score 0.5000.
- **The mistakes column ties at 2** for the cuts at 7.5 and at 13 days, exactly as counted by hand; the weighted Gini column separates them, 0.3200 against 0.2857.
- **Cut at 13 days has the lowest weighted Gini**, 0.2857, a drop of 0.2143. The program tried all nine midpoints between neighbouring days, and that is the whole search.

![A line chart of the weighted Gini impurity of the ten customers for each of the nine possible cuts on days since last login. The score goes down and up along the cuts, with two low points: 0.3200 at 7.5 days and the lowest, 0.2857, at 13 days. No cut reaches 0.](images/weighted-gini-by-cut.svg)

*Every possible cut of the ten customers and its weighted Gini: two dips, and the deeper one is at 13 days.*

**Try it.** *Predict:* if customer J (3 days) had stayed instead of cancelling, which cut would win, and with what score? *Run:* change `(3, 1)` to `(3, 0)` in the list and press Run. *Explain:* why did the winner change?

<details><summary>Answer</summary>

The cut at 7.5 days wins, with a weighted Gini of 0.1600 (the cut at 13 days scores 0.1714). With J gone, everyone with 6 days or fewer stayed, so the left group is pure, and the cut that isolates it beats the cut that isolates the three cancellers at the top. One customer moved the best question: a tree is sensitive to a few rows, a point section 14 measures.

</details>

That is the whole idea. Everything else in this lesson repeats it (a tree), runs it (code), measures it (real data) or digs under it (Advanced).

## 4. Grow a Tree One Cut at a Time (Hands-on)

After the first cut, each group is a smaller table of its own. Cut each of them with the same rule, then cut the pieces, and stop when a group is pure or you decide to stop (a depth limit). That is a decision tree. Notice the word **greedy**: each cut is chosen as the best one for its own group, and is never revisited, even if a different first cut would have led to a better tree overall.

Use the lab to do it yourself. Pick a group, slide the cut, and read the two groups and their Gini before you commit. The ten customers are the table of section 2; the iris flowers are real (150 flowers, three species, two petal measurements).

<!-- play: tree-builder-lab -->

**Predict, run, explain.**

1. *Predict:* on the ten customers, where is the best first cut, and what is its weighted Gini?
2. *Run:* press "Show the best cut", make it, then keep cutting the group that is still mixed. Then switch to the iris flowers and try cutting the whole set on each of the two features.
3. *Explain:* on the iris flowers the best first cut can be on either petal measurement, with the same weighted Gini. Why?

<details><summary>Answers</summary>

1. At 13 days, with a weighted Gini of 0.2857: the number from section 3.
2. Nothing to check against here; compare your tree with the one the program below grows.
3. Both "petal length at most 2.45" and "petal width at most 0.8" put all 50 setosa flowers on one side and the 100 others on the other. The two groups are identical, so the weighted Gini is identical (one third), and the lab takes the first feature on a tie. scikit-learn breaks such ties with a random order of the features, so the same data can give a different root question for a different `random_state` (section 7 prints six).

</details>

On two features a tree cuts the page into rectangles, one per leaf. This is the iris tree of depth 2:

![A scatter plot of 150 iris flowers by petal length and petal width, divided into three rectangular regions by a decision tree of depth 2. The first cut, at petal length 2.45 cm, separates all of the setosa flowers from the rest; the second cut, at petal width 1.75 cm on the right-hand side only, separates most versicolor from virginica.](images/iris-partition.svg)

*Two cuts make three rectangles. The second cut applies only to the right-hand group: each group is cut on its own.*

**The same idea in code.** The program below grows the tree on the ten customers: find the best cut, split, repeat on each side. It stops on a group with Gini 0, on a depth limit, or when no cut lowers the impurity. It prints the tree for three depth limits.

```python
"""A decision tree grown from scratch: find the best cut, split, repeat on each side.

Standard library only, so it runs in the page. The ten customers are constructed for this lesson.
"""

# (days since last login, cancelled?) with 1 = cancelled, 0 = stayed.
customers = [(1, 0), (2, 0), (3, 1), (5, 0), (6, 0), (9, 1), (12, 0), (14, 1), (20, 1), (25, 1)]


def gini(labels):
    n = len(labels)
    if n == 0:
        return 0.0
    p = sum(labels) / n
    return 1 - p ** 2 - (1 - p) ** 2


def best_cut(rows):
    """Try the midpoint between every pair of neighbouring days; return (weighted Gini, cut) of the best one, or None."""
    rows = sorted(rows)
    best = None
    for (a, _), (b, _) in zip(rows, rows[1:]):
        if a == b:
            continue  # the same number of days cannot be told apart
        cut = (a + b) / 2
        left = [y for d, y in rows if d <= cut]
        right = [y for d, y in rows if d > cut]
        weighted = (len(left) * gini(left) + len(right) * gini(right)) / len(rows)
        if best is None or weighted < best[0]:
            best = (weighted, cut)
    return best


def grow(rows, depth=0, max_depth=None):
    """Return a leaf (a dict with the counts) or a node (a dict with the cut and two children)."""
    labels = [y for _, y in rows]
    leaf = {"n": len(rows), "cancelled": sum(labels), "gini": gini(labels)}
    if leaf["gini"] == 0 or (max_depth is not None and depth >= max_depth):
        return leaf
    found = best_cut(rows)
    if found is None or found[0] >= leaf["gini"]:
        return leaf  # no cut makes the groups purer
    weighted, cut = found
    leaf.update(cut=cut, left=grow([r for r in rows if r[0] <= cut], depth + 1, max_depth),
                right=grow([r for r in rows if r[0] > cut], depth + 1, max_depth))
    return leaf


def show(node, indent=0):
    pad = "|   " * indent
    for side, sign in (("left", "<="), ("right", ">")):
        if "cut" not in node:
            break
        child = node[side]
        print(f"{pad}|--- days {sign} {node['cut']}")
        if "cut" in child:
            show(child, indent + 1)
        else:
            verdict = "cancels" if child["cancelled"] * 2 > child["n"] else "stays"
            print(f"{pad}|   |--- {verdict}  ({child['cancelled']} of {child['n']} cancelled, Gini {child['gini']:.3f})")


def predict(node, days):
    while "cut" in node:
        node = node["left"] if days <= node["cut"] else node["right"]
    return "cancels" if node["cancelled"] * 2 > node["n"] else "stays"


for limit in (1, 2, None):
    tree = grow(customers, max_depth=limit)
    print(f"max_depth = {limit}")
    show(tree)
    wrong = sum(predict(tree, d) != ("cancels" if y else "stays") for d, y in customers)
    print(f"customers it gets wrong: {wrong} of {len(customers)}\n")

print("A new customer, 10 days since last login:", predict(grow(customers, max_depth=2), 10))
```

**Observed output (Python 3.13.14, standard library only):**

```text
max_depth = 1
|--- days <= 13.0
|   |--- stays  (2 of 7 cancelled, Gini 0.408)
|--- days > 13.0
|   |--- cancels  (3 of 3 cancelled, Gini 0.000)
customers it gets wrong: 2 of 10

max_depth = 2
|--- days <= 13.0
|   |--- days <= 2.5
|   |   |--- stays  (0 of 2 cancelled, Gini 0.000)
|   |--- days > 2.5
|   |   |--- stays  (2 of 5 cancelled, Gini 0.480)
|--- days > 13.0
|   |--- cancels  (3 of 3 cancelled, Gini 0.000)
customers it gets wrong: 2 of 10

max_depth = None
|--- days <= 13.0
|   |--- days <= 2.5
|   |   |--- stays  (0 of 2 cancelled, Gini 0.000)
|   |--- days > 2.5
|   |   |--- days <= 4.0
|   |   |   |--- cancels  (1 of 1 cancelled, Gini 0.000)
|   |   |--- days > 4.0
|   |   |   |--- days <= 7.5
|   |   |   |   |--- stays  (0 of 2 cancelled, Gini 0.000)
|   |   |   |--- days > 7.5
|   |   |   |   |--- days <= 10.5
|   |   |   |   |   |--- cancels  (1 of 1 cancelled, Gini 0.000)
|   |   |   |   |--- days > 10.5
|   |   |   |   |   |--- stays  (0 of 1 cancelled, Gini 0.000)
|--- days > 13.0
|   |--- cancels  (3 of 3 cancelled, Gini 0.000)
customers it gets wrong: 0 of 10

A new customer, 10 days since last login: stays
```

What to notice:

- **Depth 1 is the cut of section 3**: days at most 13 against more than 13, two mistakes, and the right-hand leaf is pure (3 of 3 cancelled).
- **Depth 2 adds a question that changes no answer.** The left group splits at 2.5 days into a pure group of two and a group of five that is still mostly "stays", so the predictions, and the two mistakes, are the same.
- **With no limit the tree gets all ten right**, and the price is visible: "at most 4 days: cancels" and "at most 10.5 days: cancels" are questions that exist only to give customers J and E their own leaves. A tree that reaches training accuracy 1.00 by cutting until every group is pure has memorised the table. Section 6 measures what that costs on real data.
- **A new customer at 10 days** is answered "stays" by the depth-2 tree.

## 5. The Same Tree in scikit-learn (Hands-on)

scikit-learn's `DecisionTreeClassifier` does the same job. Here it is on the same ten customers, so that you can check it against your own work:

```python
"""The same ten customers in scikit-learn: do its splits match the ones we found by hand and in the from-scratch program?"""
import sklearn
from sklearn.tree import DecisionTreeClassifier, export_text

days = [[1], [2], [3], [5], [6], [9], [12], [14], [20], [25]]
cancelled = [0, 0, 1, 0, 0, 1, 0, 1, 1, 1]

print("scikit-learn", sklearn.__version__)
for depth in (1, 2, None):
    tree = DecisionTreeClassifier(max_depth=depth, random_state=0).fit(days, cancelled)
    print(f"\nmax_depth = {depth}: {tree.get_n_leaves()} leaves, depth {tree.get_depth()}, "
          f"training accuracy {tree.score(days, cancelled):.2f}")
    print(export_text(tree, feature_names=["days"], show_weights=True))

tree = DecisionTreeClassifier(max_depth=1, random_state=0).fit(days, cancelled)
t = tree.tree_
print(f"root: cut at {t.threshold[0]} days, Gini {t.impurity[0]:.4f}")
print(f"children: Gini {t.impurity[1]:.4f} and {t.impurity[2]:.4f}, with {t.n_node_samples[1]} and {t.n_node_samples[2]} customers")
print("10 days since last login ->", ["stays", "cancels"][tree.predict([[10]])[0]], " probabilities", tree.predict_proba([[10]])[0].round(3))
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
scikit-learn 1.10.0

max_depth = 1: 2 leaves, depth 1, training accuracy 0.80
|--- days <= 13.00
|   |--- weights: [5.00, 2.00] class: 0
|--- days >  13.00
|   |--- weights: [0.00, 3.00] class: 1


max_depth = 2: 3 leaves, depth 2, training accuracy 0.80
|--- days <= 13.00
|   |--- days <= 2.50
|   |   |--- weights: [2.00, 0.00] class: 0
|   |--- days >  2.50
|   |   |--- weights: [3.00, 2.00] class: 0
|--- days >  13.00
|   |--- weights: [0.00, 3.00] class: 1


max_depth = None: 6 leaves, depth 5, training accuracy 1.00
|--- days <= 13.00
|   |--- days <= 2.50
|   |   |--- weights: [2.00, 0.00] class: 0
|   |--- days >  2.50
|   |   |--- days <= 4.00
|   |   |   |--- weights: [0.00, 1.00] class: 1
|   |   |--- days >  4.00
|   |   |   |--- days <= 7.50
|   |   |   |   |--- weights: [2.00, 0.00] class: 0
|   |   |   |--- days >  7.50
|   |   |   |   |--- days <= 10.50
|   |   |   |   |   |--- weights: [0.00, 1.00] class: 1
|   |   |   |   |--- days >  10.50
|   |   |   |   |   |--- weights: [1.00, 0.00] class: 0
|--- days >  13.00
|   |--- weights: [0.00, 3.00] class: 1

root: cut at 13.0 days, Gini 0.5000
children: Gini 0.4082 and 0.0000, with 7 and 3 customers
10 days since last login -> stays  probabilities [0.714 0.286]
```

What to notice:

- **The questions are the ones found by hand and by the from-scratch program:** 13, then 2.5, 4, 7.5 and 10.5 days. The depths 1, 2 and no limit give 2, 3 and 6 leaves, as in section 4.
- **`weights: [5.00, 2.00]` is a class count** ([stayed, cancelled]), so the left group of depth 1 holds 5 stayed and 2 cancelled customers, the one whose Gini we computed as 0.4082.
- **The root's impurity is 0.5000**, and its two children score 0.4082 and 0.0000 with 7 and 3 customers: the numbers of section 3.
- **A leaf's probability is a share of rows**: for 10 days the tree says 0.714 stays and 0.286 cancels, which is 5 of 7 and 2 of 7. Treat it as a rough score, not a calibrated probability ([Track 01, Module 06](../../01-ml-foundations-and-evaluation/06-probability-calibration-and-error-analysis/README.md) covers calibration).

## 6. A Real Dataset: Breast-Cancer Measurements (Hands-on)

The ten customers were invented. Here is a real data set that ships with scikit-learn (`load_breast_cancer`): 569 patients, each described by 30 numbers (radius, texture, perimeter, area and so on) computed from a digitised image of a fine-needle aspirate of a breast mass, and labelled malignant (212) or benign (357). It comes from the UCI Machine Learning Repository (Wisconsin Diagnostic Breast Cancer, Street, Wolberg and Mangasarian, 1993). It is a teaching data set, not a clinical tool.

The program below fits a tree of depth 3 on a stratified split (75% of the rows to grow the tree, 25% to test it), prints its questions, and then repeats an experiment on 30 different splits for several depth limits. Doing it 30 times keeps one lucky split from deciding the story.

```python
"""A decision tree on real data: the Wisconsin breast-cancer measurements that ship with scikit-learn. What does max_depth do?"""
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier, export_text

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_breast_cancer()
X, y = data.data, data.target                      # 0 = malignant, 1 = benign
print(f"{X.shape[0]} patients, {X.shape[1]} measurements; malignant {int((y == 0).sum())}, benign {int((y == 1).sum())}")

# One split, to look at a tree.
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
print(f"train {len(y_train)}, test {len(y_test)}; always answering 'benign' scores {np.mean(y_test == 1):.3f} on the test rows\n")
tree = DecisionTreeClassifier(max_depth=3, random_state=0).fit(X_train, y_train)
print(export_text(tree, feature_names=list(data.feature_names), class_names=["malignant", "benign"], show_weights=True))
print(f"depth-3 tree: train accuracy {tree.score(X_train, y_train):.3f}, test accuracy {tree.score(X_test, y_test):.3f}")

# The same experiment on 30 different splits, so one lucky split cannot mislead.
print("\nmax_depth  leaves  train accuracy  test accuracy (mean over 30 splits, and the spread)")
for depth in (1, 2, 3, 4, 6, 8, None):
    train_scores, test_scores, leaves = [], [], []
    for seed in range(30):
        Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, stratify=y, random_state=seed)
        model = DecisionTreeClassifier(max_depth=depth, random_state=0).fit(Xa, ya)
        train_scores.append(model.score(Xa, ya))
        test_scores.append(model.score(Xb, yb))
        leaves.append(model.get_n_leaves())
    name = "none" if depth is None else str(depth)
    print(f"{name:>9}  {np.mean(leaves):6.1f}  {np.mean(train_scores):14.3f}  {np.mean(test_scores):.3f} +/- {np.std(test_scores):.3f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
569 patients, 30 measurements; malignant 212, benign 357
train 426, test 143; always answering 'benign' scores 0.629 on the test rows

|--- worst perimeter <= 106.10
|   |--- worst concave points <= 0.13
|   |   |--- area error <= 48.98
|   |   |   |--- weights: [0.00, 239.00] class: benign
|   |   |--- area error >  48.98
|   |   |   |--- weights: [1.00, 0.00] class: malignant
|   |--- worst concave points >  0.13
|   |   |--- worst texture <= 26.00
|   |   |   |--- weights: [1.00, 8.00] class: benign
|   |   |--- worst texture >  26.00
|   |   |   |--- weights: [9.00, 1.00] class: malignant
|--- worst perimeter >  106.10
|   |--- worst concave points <= 0.14
|   |   |--- worst radius <= 17.61
|   |   |   |--- weights: [5.00, 15.00] class: benign
|   |   |--- worst radius >  17.61
|   |   |   |--- weights: [15.00, 2.00] class: malignant
|   |--- worst concave points >  0.14
|   |   |--- texture error <= 0.43
|   |   |   |--- weights: [0.00, 1.00] class: benign
|   |   |--- texture error >  0.43
|   |   |   |--- weights: [128.00, 1.00] class: malignant

depth-3 tree: train accuracy 0.977, test accuracy 0.916

max_depth  leaves  train accuracy  test accuracy (mean over 30 splits, and the spread)
        1     2.0           0.926  0.898 +/- 0.017
        2     4.0           0.955  0.923 +/- 0.021
        3     7.8           0.973  0.926 +/- 0.020
        4    11.4           0.987  0.926 +/- 0.027
        6    16.7           0.998  0.926 +/- 0.026
        8    17.5           1.000  0.925 +/- 0.024
     none    17.5           1.000  0.924 +/- 0.024
```

![Mean accuracy over 30 random splits of the breast-cancer data for decision trees of increasing maximum depth. Training accuracy climbs from 0.93 at depth 1 to 1.00 once the tree is deep enough to give every row its own leaf; accuracy on new rows rises to about 0.93 at depth 3 and does not improve after that. A model that always answers 'benign' scores 0.629.](images/depth-train-test.svg)

*Training accuracy keeps rising with depth; accuracy on new rows stops improving at depth 3 or so.*

What to notice:

- **A tree with one question already beats the baseline by a wide margin.** Always answering "benign" scores 0.629 on the test rows; the depth-1 tree scores 0.898 (mean over 30 splits).
- **The first question is "worst perimeter at most 106.10".** The tree found it by trying every cut on every one of the 30 features, which is the search of section 3 repeated 30 times.
- **Training accuracy climbs to 1.000, test accuracy does not.** The mean test accuracy is 0.923 at depth 2, 0.926 at depths 3, 4 and 6, and 0.924 with no limit. The spread across splits is about 0.02, so the differences between depths 2 and "none" are smaller than the noise: deeper is not measurably better here, and it is not worth the 17.5 leaves a person would have to read.
- **Leaves per tree:** 4 at depth 2, 7.8 at depth 3, 17.5 with no limit.

- **The single split of the first half scores 0.916 on its 143 test rows**, a little below the 0.926 mean: one split is one draw from a spread of about 0.02, which is why the second half repeats it 30 times.

**Try it.** *Predict:* if you set `min_samples_leaf=10` and keep no depth limit, will the test accuracy go up, go down or stay inside the spread? *Run:* the program below repeats the 30 splits for four values of `min_samples_leaf`. *Explain:* what did the limit do to the number of leaves and to the training accuracy?

```python
"""Exercise for section 6: what does min_samples_leaf do to a tree with no depth limit?"""
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_breast_cancer(return_X_y=True)

print("\nmin_samples_leaf  leaves  train accuracy  test accuracy (mean over 30 splits, and the spread)")
for leaf in (1, 5, 10, 20):
    train_scores, test_scores, leaves = [], [], []
    for seed in range(30):
        Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, stratify=y, random_state=seed)
        model = DecisionTreeClassifier(min_samples_leaf=leaf, random_state=0).fit(Xa, ya)
        train_scores.append(model.score(Xa, ya))
        test_scores.append(model.score(Xb, yb))
        leaves.append(model.get_n_leaves())
    print(f"{leaf:>16}  {np.mean(leaves):6.1f}  {np.mean(train_scores):14.3f}  {np.mean(test_scores):.3f} +/- {np.std(test_scores):.3f}")
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0

min_samples_leaf  leaves  train accuracy  test accuracy (mean over 30 splits, and the spread)
               1    17.5           1.000  0.924 +/- 0.024
               5    12.3           0.976  0.926 +/- 0.025
              10     8.8           0.960  0.921 +/- 0.020
              20     6.7           0.945  0.922 +/- 0.023
```

<details><summary>Answer</summary>

The test accuracy stays inside the spread: 0.924 with no limit, 0.926 at 5, 0.921 at 10 and 0.922 at 20, each with a spread of about 0.02. What changes is the size: 17.5 leaves with no limit, 8.8 at 10 and 6.7 at 20, and the training accuracy falls from 1.000 to 0.960 and 0.945. The limit stops the tree from spending questions on a handful of rows, and it costs nothing measurable on new rows here.

</details>

## 7. Common Mistakes and How to Fix Them (Hands-on)

**1. Judging the tree on the rows it was grown from.** The table in section 6 shows training accuracy 1.000 against test accuracy 0.924 for an unlimited tree. Fix: score on held-out rows, and put the majority-class baseline beside the score. Limit the tree with `max_depth` or `min_samples_leaf`, and choose the limit with validation data ([Track 01, Module 03](../../01-ml-foundations-and-evaluation/03-cross-validation-k-fold-stratified-and-time-based/README.md)), not with the test rows.

**2. Reading the first question as "the most important feature".** The root question of a tree is fragile. On the 178 wines of scikit-learn's wine data (chemical analyses of wines from three cultivars grown in one region of Italy), deleting 3 random rows changed the root question in 47 of 500 trials, and resampling the rows (500 bootstrap resamples) gave six different root questions, from proline 201 times down to hue once. The program is in section 14. Fix: do not rank features by the root question of one tree. Use many trees (the next lessons) or a permutation importance ([Module 03](../03-out-of-bag-error-and-feature-importance/README.md)).

**3. Expecting one answer when two cuts tie.** On the iris flowers the cut "petal length at most 2.45" and the cut "petal width at most 0.8" are equally good, and the root question depends on `random_state`:

```python
"""Real flowers, two features: what a depth-2 tree asks, and what happens when two questions tie."""
import sklearn
from sklearn.datasets import load_iris
from sklearn.tree import DecisionTreeClassifier, export_text

print("scikit-learn", sklearn.__version__)
iris = load_iris()
X = iris.data[:, 2:4]                                   # petal length, petal width (cm)
y = iris.target
names = ["petal length", "petal width"]
print(f"{len(y)} flowers, {len(set(y))} species, 50 of each; the Gini of the whole set is 2/3 = {1 - 3 * (1 / 3) ** 2:.4f}\n")

tree = DecisionTreeClassifier(max_depth=2, random_state=2).fit(X, y)
print(export_text(tree, feature_names=names, show_weights=True))
wrong = int((tree.predict(X) != y).sum())
print(f"flowers answered wrongly: {wrong} of {len(y)} (training accuracy {tree.score(X, y):.2f})")

print("\nthe root question, for six different random_state values:")
for seed in range(6):
    t = DecisionTreeClassifier(max_depth=1, random_state=seed).fit(X, y).tree_
    print(f"  random_state={seed}: {names[t.feature[0]]} <= {t.threshold[0]:.2f}   Gini of the two groups {t.impurity[1]:.3f} and {t.impurity[2]:.3f}")
```

```text
scikit-learn 1.10.0
150 flowers, 3 species, 50 of each; the Gini of the whole set is 2/3 = 0.6667

|--- petal length <= 2.45
|   |--- weights: [50.00, 0.00, 0.00] class: 0
|--- petal length >  2.45
|   |--- petal width <= 1.75
|   |   |--- weights: [0.00, 49.00, 5.00] class: 1
|   |--- petal width >  1.75
|   |   |--- weights: [0.00, 1.00, 45.00] class: 2

flowers answered wrongly: 6 of 150 (training accuracy 0.96)

the root question, for six different random_state values:
  random_state=0: petal width <= 0.80   Gini of the two groups 0.000 and 0.500
  random_state=1: petal width <= 0.80   Gini of the two groups 0.000 and 0.500
  random_state=2: petal length <= 2.45   Gini of the two groups 0.000 and 0.500
  random_state=3: petal length <= 2.45   Gini of the two groups 0.000 and 0.500
  random_state=4: petal length <= 2.45   Gini of the two groups 0.000 and 0.500
  random_state=5: petal width <= 0.80   Gini of the two groups 0.000 and 0.500
```

Nothing is wrong: the two trees are equally good at the root. Fix: set `random_state` so that a result can be reproduced, and do not read meaning into which of two tied features was chosen.

**4. Trusting accuracy when one class is rare.** Keep all 357 benign tumours of the breast-cancer data but only 18 of the 212 malignant ones (4.8%): a model that always says "benign" is right 95.2% of the time and finds none of the malignant ones. The tree does not collapse onto that answer, and the best score to look at is the recall of the rare class:

```python
"""A rare class and a shallow tree: keep all 357 benign tumours but only 18 of the 212 malignant ones (about 5%)."""
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_breast_cancer()
X, y = data.data, data.target                      # 0 = malignant (the rare class here), 1 = benign
rng = np.random.default_rng(0)
keep = np.concatenate([np.flatnonzero(y == 1), rng.choice(np.flatnonzero(y == 0), 18, replace=False)])
X, y = X[keep], y[keep]
print(f"{len(y)} rows, {int((y == 0).sum())} malignant ({(y == 0).mean():.1%})")
print("a model that always says 'benign' is right", f"{(y == 1).mean():.1%}", "of the time and finds 0% of the malignant ones\n")

print("setting                          malignant found (recall)   overall accuracy   (mean over 30 splits)")
for label, kwargs in [("max_depth=1", {"max_depth": 1}), ("max_depth=2", {"max_depth": 2}), ("max_depth=3", {"max_depth": 3}),
                      ("no limit", {}), ("max_depth=2, class_weight='balanced'", {"max_depth": 2, "class_weight": "balanced"}),
                      ("max_depth=3, class_weight='balanced'", {"max_depth": 3, "class_weight": "balanced"})]:
    recalls, accuracies = [], []
    for seed in range(30):
        Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.3, stratify=y, random_state=seed)
        predicted = DecisionTreeClassifier(random_state=0, **kwargs).fit(Xa, ya).predict(Xb)
        recalls.append(np.mean(predicted[yb == 0] == 0))
        accuracies.append(np.mean(predicted == yb))
    print(f"{label:36s} {np.mean(recalls):12.3f} {np.mean(accuracies):18.3f}")
```

```text
numpy 2.6.0  scikit-learn 1.10.0
375 rows, 18 malignant (4.8%)
a model that always says 'benign' is right 95.2% of the time and finds 0% of the malignant ones

setting                          malignant found (recall)   overall accuracy   (mean over 30 splits)
max_depth=1                                 0.720              0.976
max_depth=2                                 0.753              0.978
max_depth=3                                 0.700              0.974
no limit                                    0.740              0.975
max_depth=2, class_weight='balanced'        0.787              0.970
max_depth=3, class_weight='balanced'        0.740              0.972
```

The depth-1 tree finds 72% of the malignant ones and the other settings 70% to 75%. `class_weight='balanced'` (weights of `n_samples / (n_classes * np.bincount(y))`, per the scikit-learn documentation) moved depth 2 from 0.753 to 0.787 at a cost of 0.978 to 0.970 in overall accuracy. With a 30% test set and so about five rare rows in each, treat differences of a few points between these settings as noise rather than a ranking. Fix: report the recall of the rare class beside the accuracy, and see [Track 03, Module 06](../../03-linear-models-and-svm/06-handling-class-imbalance-weights-smote-thresholds/README.md) for weights and thresholds.

**5. Scaling the features "for the tree".** A cut only compares a value with a threshold, so any increasing transformation of a column (multiplying, shifting) gives the same tree:

```python
"""Does a tree need its features scaled? Fit on the raw breast-cancer measurements and on a rescaled copy, and compare."""
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
X, y = load_breast_cancer(return_X_y=True)
Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
scale = np.array([10.0 ** (i % 5) for i in range(X.shape[1])])      # every column multiplied by 1, 10, 100, 1000 or 10000
shift = np.arange(X.shape[1], dtype=float)                           # and shifted by a different amount

raw = DecisionTreeClassifier(max_depth=4, random_state=0).fit(Xa, ya)
changed = DecisionTreeClassifier(max_depth=4, random_state=0).fit(Xa * scale + shift, ya)
same_rows = int((raw.predict(Xb) == changed.predict(Xb * scale + shift)).sum())
print(f"test rows given the same answer by both trees: {same_rows} of {len(yb)}")
print("same feature at every node:", bool((raw.tree_.feature == changed.tree_.feature).all()))
print(f"first threshold: raw {raw.tree_.threshold[0]:.2f}; after rescaling {changed.tree_.threshold[0]:.2f}, which is {(raw.tree_.threshold[0] * scale[raw.tree_.feature[0]] + shift[raw.tree_.feature[0]]):.2f} in the new units")
```

```text
numpy 2.6.0  scikit-learn 1.10.0
test rows given the same answer by both trees: 143 of 143
same feature at every node: True
first threshold: raw 106.10; after rescaling 10632.00, which is 10632.00 in the new units
```

Fix: skip the scaler for a tree. (Scale for the models that need it: linear models, neural networks, k-nearest neighbours.)

**6. Expecting a tree to extrapolate.** A tree answers with the average (or the majority) of the training rows in a leaf, so its predictions are piecewise constant and flat outside the range it saw; the scikit-learn documentation lists "not good at extrapolation" among the disadvantages of trees. Fix: for a target that keeps growing with a feature, use a model with a trend, or give the tree a feature that carries it.

## 8. Entropy and Information Gain (Advanced)

Entropy is the other common way to score a mixed group. It comes from information theory ([Track 02, Module 08](../../02-math-for-machine-learning/08-information-theory-entropy-kl-and-cross-entropy/README.md)): the average number of yes/no questions (bits) needed to name a customer's class if you only know the group's shares.

**The numbers.** The same groups as section 3 (counts as [stayed, cancelled]).

**The formula.**

$$H = -\sum_{k} p_k \log_2 p_k, \qquad \text{information gain} = H_{\text{parent}} - \frac{n_L}{n}H_L - \frac{n_R}{n}H_R$$

| Symbol | Meaning |
|:---:|:---|
| $H$ | the entropy of a group, in bits (with $0 \log_2 0$ taken as 0) |
| $p_k$ | the share of the group in class $k$ |
| information gain | the drop in entropy a cut buys: the same weighted-average construction as the Gini drop |

**The substitution.** For all ten customers $p = (0.5, 0.5)$, so $H = -(0.5 \log_2 0.5 + 0.5 \log_2 0.5) = 1$ bit, the largest value for two classes. For the group of 5 stayed and 2 cancelled, $p = (5/7, 2/7)$ and $H = 0.8631$ bits.

**Questions that build understanding.** *Why this form?* A group that is one class needs no questions (0 bits) and an even mix needs one (1 bit); the curve in between is smooth and bends away from a straight line, like the Gini curve. *In what unit?* Bits, because of the base-2 logarithm (nats with the natural logarithm; a tree chooses the same cut either way, since the two differ by a constant factor). *Does it pick a different cut here?* Run the program.

```python
"""Entropy and information gain on the ten customers of the lesson, next to Gini.

Standard library only, so it runs in the page.
"""
from math import log2


def shares(counts):
    n = sum(counts)
    return [c / n for c in counts if c > 0]


def gini(counts):
    return 1 - sum(p * p for p in shares(counts))


def entropy(counts):
    """In bits: minus the sum of p * log2(p), with 0 * log2(0) taken as 0."""
    return -sum(p * log2(p) for p in shares(counts))


def drop(score, parent, children):
    """The parent's score minus the size-weighted score of the children."""
    n = sum(parent)
    return score(parent) - sum(sum(c) / n * score(c) for c in children)


# Counts are [stayed, cancelled]. Rule A cuts at 7.5 days, rule B at 13 days.
parent = [5, 5]
rule_a = [[4, 1], [1, 4]]
rule_b = [[5, 2], [0, 3]]
print(f"all ten customers: Gini {gini(parent):.4f}, entropy {entropy(parent):.4f} bits")
print(f"group of 5 stayed and 2 cancelled: Gini {gini([5, 2]):.4f}, entropy {entropy([5, 2]):.4f} bits")
print()
print("rule                  Gini drop   information gain (bits)")
for name, children in (("A: cut at 7.5 days", rule_a), ("B: cut at 13 days", rule_b)):
    print(f"{name:20s} {drop(gini, parent, children):10.4f} {drop(entropy, parent, children):20.4f}")

print()
print("share of one class   Gini   entropy (bits)")
for share in (0.0, 0.1, 0.2, 0.3, 0.4, 0.5):
    g = 1 - share ** 2 - (1 - share) ** 2
    h = 0.0 if share == 0 else -(share * log2(share) + (1 - share) * log2(1 - share))
    print(f"{share:18.1f} {g:6.3f} {h:14.3f}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
all ten customers: Gini 0.5000, entropy 1.0000 bits
group of 5 stayed and 2 cancelled: Gini 0.4082, entropy 0.8631 bits

rule                  Gini drop   information gain (bits)
A: cut at 7.5 days       0.1800               0.2781
B: cut at 13 days        0.2143               0.3958

share of one class   Gini   entropy (bits)
               0.0  0.000          0.000
               0.1  0.180          0.469
               0.2  0.320          0.722
               0.3  0.420          0.881
               0.4  0.480          0.971
               0.5  0.500          1.000
```

![Three curves of impurity for a two-class group against p, the share of one class. Entropy in bits rises to 1 at p = 0.5, Gini rises to 0.5, and the misclassification score is a straight-sided tent that also peaks at 0.5. Entropy and Gini are smooth curves that bend away from the straight line, which is why they reward a split that makes a pure group; the tent does not.](images/impurity-curves.svg)

*Entropy and Gini are curves; the count of mistakes is a straight-sided tent.*

What to notice: **both scores choose rule B**, with an information gain of 0.3958 bits against 0.2781, as the Gini drop did (0.2143 against 0.1800). The scales differ (entropy peaks at 1, Gini at 0.5) but the order of the cuts is the same here.

## 9. Why Not Just Count Mistakes? (Advanced)

The third score is the one we started with: the share of mistakes if each group answers with its majority class, $1 - \max_k p_k$. It is easy to read, and it is a poor guide for choosing cuts, because the tent in the figure is straight-sided: moving from a group to two subgroups with the same majority class changes the weighted score by exactly nothing. Two cases show it:

```python
"""Why a tree does not choose cuts by counting mistakes: two cases where the count cannot tell good cuts from useless ones.

Standard library only, so it runs in the page.
"""
from math import log2


def shares(counts):
    n = sum(counts)
    return [c / n for c in counts if c > 0]


def gini(counts):
    return 1 - sum(p * p for p in shares(counts))


def entropy(counts):
    return -sum(p * log2(p) for p in shares(counts))


def mistakes(counts):
    """The share of the group wrong if it answers with its majority class."""
    return 1 - max(counts) / sum(counts)


def drop(score, parent, children):
    n = sum(parent)
    return score(parent) - sum(sum(c) / n * score(c) for c in children)


def report(title, parent, options):
    print(title)
    print("cut                       Gini drop   entropy drop   mistakes drop")
    for name, children in options:
        print(f"{name:25s} {drop(gini, parent, children):9.4f} {drop(entropy, parent, children):12.4f} {drop(mistakes, parent, children):14.4f}")
    print()


# Case 1: 800 samples, 400 of each class. Both cuts remove 25 points of mistakes; only the second makes a pure group.
report("800 samples, 400 of each class", [400, 400], [("1: (300,100) and (100,300)", [[300, 100], [100, 300]]), ("2: (200,400) and (200,0)", [[200, 400], [200, 0]])])

# Case 2: 400 samples, 300 of one class. The cut isolates a pure group of 100, yet no mistake is saved.
report("400 samples, 300 of one class and 100 of the other", [300, 100], [("(100,0) and (200,100)", [[100, 0], [200, 100]])])
```

**Observed output (Python 3.13.14, standard library only):**

```text
800 samples, 400 of each class
cut                       Gini drop   entropy drop   mistakes drop
1: (300,100) and (100,300)    0.1250       0.1887         0.2500
2: (200,400) and (200,0)     0.1667       0.3113         0.2500

400 samples, 300 of one class and 100 of the other
cut                       Gini drop   entropy drop   mistakes drop
(100,0) and (200,100)        0.0417       0.1226         0.0000
```

What to notice:

- **In the 800-sample case the two cuts tie on mistakes** (0.2500 each) although the second makes a perfectly pure group of 200. Gini (0.1250 against 0.1667) and entropy (0.1887 against 0.3113) both prefer the second.
- **In the 400-sample case the cut isolates 100 pure rows, and the mistakes score does not move.** Both subgroups still answer with the majority class of the parent, so the count of mistakes is the same before and after. Whenever both children have the same majority class as the parent, the mistakes drop is exactly zero; Gini (0.0417) and entropy (0.1226) still see the pure group.

Mistakes are still the right number to report, and for the pruning of a finished tree (the next lesson); they are the wrong number to steer the growing of one.

## 10. Gini and Entropy Compared (Advanced)

**Where the resemblance comes from.** Write the entropy in natural logarithms, $H_e = -\sum_k p_k \ln p_k$, and replace $\ln p_k$ by its first-order Taylor approximation around $p_k = 1$, which is $p_k - 1$. The sum becomes $-\sum_k p_k (p_k - 1) = \sum_k p_k (1 - p_k) = 1 - \sum_k p_k^2$, which is exactly the Gini impurity. That is why the two have the same shape. How close are they as numbers?

```python
"""Gini as entropy with ln(p) replaced by p - 1: how good is the replacement?

Standard library only, so it runs in the page.
"""
from math import log

print("share p   -ln p    1 - p   difference")
for p in (0.5, 0.8, 0.9, 0.95, 0.99):
    print(f"{p:7.2f} {-log(p):8.4f} {1 - p:8.4f} {-log(p) - (1 - p):12.4f}")

print()
print("two-class group, share of one class p:  entropy in nats    Gini")
for p in (0.5, 0.7, 0.9, 0.99):
    nats = -(p * log(p) + (1 - p) * log(1 - p))
    gini = 1 - p ** 2 - (1 - p) ** 2
    print(f"{p:38.2f} {nats:18.4f} {gini:7.4f}   ratio {nats / gini:.2f}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
share p   -ln p    1 - p   difference
   0.50   0.6931   0.5000       0.1931
   0.80   0.2231   0.2000       0.0231
   0.90   0.1054   0.1000       0.0054
   0.95   0.0513   0.0500       0.0013
   0.99   0.0101   0.0100       0.0001

two-class group, share of one class p:  entropy in nats    Gini
                                  0.50             0.6931  0.5000   ratio 1.39
                                  0.70             0.6109  0.4200   ratio 1.45
                                  0.90             0.3251  0.1800   ratio 1.81
                                  0.99             0.0560  0.0198   ratio 2.83
```

What to notice:

- **The replacement is accurate only for a class whose share is near 1.** The first table shows $-\ln p$ against $1 - p$: they agree to four digits at $p = 0.99$ and not at all at $p = 0.5$.
- **A group always has classes with a small share too**, and for those the replacement is far off, so the two scores are not numerically close: the entropy in nats is 1.39 times the Gini at an even mix and 2.83 times at $p = 0.99$. "Gini is a first-order approximation of entropy near purity" is true of the algebra and misleading as a statement about values. What the two share is the shape: zero for a pure group, largest for an even mix, curved.

**Do they choose the same cut?** Not always. The program below fits a depth-1 tree with each criterion on 300 bootstrap resamples (rows drawn with replacement) of three real data sets and compares the first question; it then compares the test accuracy of full trees over 30 splits, and times the two criteria.

```python
"""Do Gini and entropy pick the same split? Measured on three real datasets that ship with scikit-learn."""
import time
import numpy as np
import sklearn
from sklearn.datasets import load_breast_cancer, load_iris, load_wine
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
datasets = {"iris": load_iris(), "wine": load_wine(), "breast cancer": load_breast_cancer()}

print("\nroot split on 300 bootstrap resamples of each dataset")
print(f"{'dataset':14s} {'same feature':>13s} {'same feature and threshold':>27s}")
for name, data in datasets.items():
    X, y = data.data, data.target
    rng = np.random.default_rng(0)
    same_feature = same_both = 0
    for _ in range(300):
        rows = rng.integers(0, len(y), len(y))
        roots = {}
        for criterion in ("gini", "entropy"):
            t = DecisionTreeClassifier(criterion=criterion, max_depth=1, random_state=0).fit(X[rows], y[rows]).tree_
            roots[criterion] = (int(t.feature[0]), round(float(t.threshold[0]), 6))
        same_feature += roots["gini"][0] == roots["entropy"][0]
        same_both += roots["gini"] == roots["entropy"]
    print(f"{name:14s} {same_feature / 300:13.1%} {same_both / 300:27.1%}")

print("\ntest accuracy of a full tree, mean over 30 splits (and the mean difference)")
for name, data in datasets.items():
    X, y = data.data, data.target
    scores = {"gini": [], "entropy": []}
    for seed in range(30):
        Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, stratify=y, random_state=seed)
        for criterion in scores:
            scores[criterion].append(DecisionTreeClassifier(criterion=criterion, random_state=0).fit(Xa, ya).score(Xb, yb))
    diff = np.array(scores["gini"]) - np.array(scores["entropy"])
    print(f"{name:14s} gini {np.mean(scores['gini']):.3f}  entropy {np.mean(scores['entropy']):.3f}  difference {diff.mean():+.3f} (std {diff.std():.3f})")

# Speed: is the log in entropy visible?
rng = np.random.default_rng(0)
X = rng.normal(size=(100_000, 20))
y = (X[:, 0] + X[:, 1] * X[:, 2] + rng.normal(size=100_000) > 0).astype(int)
print("\nfit time on 100,000 rows x 20 features, depth 8, best of 5 (a machine-dependent timing, shown only for the ratio)")
times = {}
for criterion in ("gini", "entropy"):
    best = []
    for _ in range(5):
        start = time.perf_counter()
        DecisionTreeClassifier(criterion=criterion, max_depth=8, random_state=0).fit(X, y)
        best.append(time.perf_counter() - start)
    times[criterion] = min(best)
    print(f"{criterion:8s} {times[criterion]:.2f} s")
print(f"entropy / gini = {times['entropy'] / times['gini']:.2f}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0

root split on 300 bootstrap resamples of each dataset
dataset         same feature  same feature and threshold
iris                   95.7%                       90.0%
wine                   57.7%                       46.3%
breast cancer          84.0%                       72.3%

test accuracy of a full tree, mean over 30 splits (and the mean difference)
iris           gini 0.942  entropy 0.939  difference +0.003 (std 0.014)
wine           gini 0.914  entropy 0.924  difference -0.010 (std 0.040)
breast cancer  gini 0.924  entropy 0.937  difference -0.013 (std 0.026)

fit time on 100,000 rows x 20 features, depth 8, best of 5 (a machine-dependent timing, shown only for the ratio)
gini     1.16 s
entropy  1.61 s
entropy / gini = 1.38
```

What to notice:

- **The root question agrees in 96% of resamples on iris, 84% on breast cancer and 58% on wine.** On wine, several features separate the classes almost equally well, so a small change in the rows moves the winner. The criteria do not always agree.
- **Test accuracy differs by about one point either way:** gini minus entropy is +0.003 on iris, -0.010 on wine and -0.013 on breast cancer, with a spread of 0.014 to 0.040 across splits. Neither criterion is a consistent winner here.
- **Entropy was slower by a factor of 1.4** (two runs on this machine gave 1.38 and 1.49), not by the factors of 4 to 10 that are sometimes quoted: a logarithm costs more than a multiplication, but the sort and the scan around it cost the same for both.
- **What the literature says.** The paper that compares the two formally (Raileanu and Stoffel, 2004) says in its abstract that the many empirical comparisons "found no conclusive results". The default is `criterion='gini'`; change it only if validation data say so.

## 11. Why a Cut Never Makes Things Worse, and When It Cannot Help (Advanced)

**A cut never increases the impurity.** The class shares of the parent are the size-weighted average of the children's: $p = \lambda p^{(L)} + (1-\lambda) p^{(R)}$ with $\lambda = n_L/n$. Gini and entropy are concave functions of the shares (Gini is one minus a sum of squares, which is concave; entropy is concave because $-p\log p$ is), and Jensen's inequality for a concave function $I$ says

$$I\big(\lambda p^{(L)} + (1-\lambda)p^{(R)}\big) \ \ge\ \lambda\, I(p^{(L)}) + (1-\lambda)\, I(p^{(R)}),$$

which is "parent impurity at least weighted child impurity": the drop is never negative. Both functions are *strictly* concave, so the drop is 0 only when the two children have the same class shares as the parent.

**A drop of 0 is not "useless".** XOR is the classic case: four rows, with class 1 when exactly one of two features is 1. Every single cut leaves two groups with the same 50/50 mix as the parent.

```python
"""The blind spot of choosing one cut at a time: XOR. Standard library for the cut scores, scikit-learn for the tree."""
import sklearn
from sklearn.tree import DecisionTreeClassifier, export_text

# Four points. The class is 1 when exactly one of the two features is 1.
X = [[0, 0], [0, 1], [1, 0], [1, 1]]
y = [0, 1, 1, 0]


def gini(labels):
    p = sum(labels) / len(labels)
    return 1 - p ** 2 - (1 - p) ** 2


print("scikit-learn", sklearn.__version__)
for feature in (0, 1):
    left = [label for row, label in zip(X, y) if row[feature] <= 0.5]
    right = [label for row, label in zip(X, y) if row[feature] > 0.5]
    weighted = (len(left) * gini(left) + len(right) * gini(right)) / len(y)
    print(f"cut on feature {feature}: weighted Gini {weighted:.2f} (the whole set: {gini(y):.2f}), drop {gini(y) - weighted:.2f}")

tree = DecisionTreeClassifier(random_state=0).fit(X, y)
print(f"\nscikit-learn grows {tree.get_n_leaves()} leaves, depth {tree.get_depth()}, training accuracy {tree.score(X, y):.2f}")
print(export_text(tree, feature_names=["f0", "f1"]))
```

**Observed output (Python 3.13.14, scikit-learn 1.10.0):**

```text
scikit-learn 1.10.0
cut on feature 0: weighted Gini 0.50 (the whole set: 0.50), drop 0.00
cut on feature 1: weighted Gini 0.50 (the whole set: 0.50), drop 0.00

scikit-learn grows 4 leaves, depth 2, training accuracy 1.00
|--- f1 <= 0.50
|   |--- f0 <= 0.50
|   |   |--- class: 0
|   |--- f0 >  0.50
|   |   |--- class: 1
|--- f1 >  0.50
|   |--- f0 <= 0.50
|   |   |--- class: 1
|   |--- f0 >  0.50
|   |   |--- class: 0
```

What to notice: **both first cuts have a drop of 0.00, yet the tree of depth 2 gets all four rows right.** A stopping rule such as "stop when no cut lowers the Gini" (the rule of the from-scratch program in section 4) would stop at the root and learn nothing here. scikit-learn's default `min_impurity_decrease=0.0` splits when the decrease is greater than or equal to zero, so it goes on. This is the blind spot of choosing one cut at a time: a question can be worth nothing by itself and a great deal with the question that follows it.

## 12. Finding the Best Cut Fast (Advanced)

**The slow way.** For every candidate cut, go through all $n$ rows to build the two groups: $n - 1$ cuts times $n$ rows is about $n^2$ reads for one feature at one node.

**The fast way.** Sort the feature once. Then slide the cut along the sorted rows, one row at a time. Moving a row from the right group to the left changes two class counts by one, so the impurity of both groups is updated in $O(K)$ time for $K$ classes. A feature costs $O(n \log n)$ for the sort plus $O(nK)$ for the scan; with $d$ features, $O(d \cdot n \log n)$ per node.

**Candidate pruning (Fayyad and Irani, 1992).** A cut between two neighbouring values whose rows are all of one and the same class can never be the best cut: the weighted impurity along a run of same-class rows is a concave function of the cut position (the impurity of each group is $n \cdot I(\text{counts}/n)$, concave in the counts, and the counts move linearly along the run), and a concave function on an interval is smallest at an end, which is next to a class change. Fayyad and Irani proved it for entropy; the program checks it for Gini, with tied values, on 2,000 random tables. It counts operations instead of timing them, so the output is the same on every machine.

```python
"""Finding the best cut quickly: sort once, then slide the cut along while keeping running counts.

Standard library only, so it runs in the page. It counts operations instead of timing them, so the output is the same on every machine.
"""
import random


def gini2(ones, n):
    """Gini of a group of n rows of which `ones` are class 1."""
    return 0.0 if n == 0 else 1 - (ones / n) ** 2 - ((n - ones) / n) ** 2


def naive(values, labels):
    """For each cut, go through every row again to build the two groups. Returns (best weighted Gini, rows read)."""
    n, reads, best = len(values), 0, None
    for cut in sorted(set(values))[:-1]:
        left = [y for x, y in zip(values, labels) if x <= cut]
        reads += n
        weighted = (len(left) * gini2(sum(left), len(left)) + (n - len(left)) * gini2(sum(labels) - sum(left), n - len(left))) / n
        best = weighted if best is None else min(best, weighted)
    return best, reads


def prefix(values, labels, only_boundaries=False):
    """Sort once, then move one group of equal values at a time into the left side, keeping running counts.
    Returns (best weighted Gini, number of cuts scored)."""
    groups = {}                                    # value -> [rows, rows of class 1]
    for x, y in zip(values, labels):
        entry = groups.setdefault(x, [0, 0])
        entry[0] += 1
        entry[1] += y
    ordered = [groups[x] for x in sorted(groups)]
    n, total_ones = len(values), sum(labels)
    left_n = left_ones = scored = 0
    best = None
    for k in range(len(ordered) - 1):
        rows, ones = ordered[k]
        left_n += rows
        left_ones += ones
        next_rows, next_ones = ordered[k + 1]
        both_pure_same_class = ones in (0, rows) and next_ones in (0, next_rows) and (ones == 0) == (next_ones == 0)
        if only_boundaries and both_pure_same_class:
            continue                               # a cut between two groups of one and the same class never wins
        weighted = (left_n * gini2(left_ones, left_n) + (n - left_n) * gini2(total_ones - left_ones, n - left_n)) / n
        best = weighted if best is None else min(best, weighted)
        scored += 1
    return best, scored


rng = random.Random(0)
print("rows   naive: rows read   prefix: cuts scored   boundaries only   same best score?")
for n in (100, 200, 400, 800):
    values = [round(rng.random() * 1000, 3) for _ in range(n)]
    labels = [1 if rng.random() < 0.5 + 0.4 * (x / 1000 - 0.5) else 0 for x in values]
    a, reads = naive(values, labels)
    b, scored = prefix(values, labels)
    c, boundary = prefix(values, labels, only_boundaries=True)
    print(f"{n:4d} {reads:17d} {scored:20d} {boundary:17d}   {abs(a - b) < 1e-12 and abs(a - c) < 1e-12}")

# Many small tables with plenty of tied values (and some where every row has the same class): pruning never changes the best score.
checked = identical = 0
for _ in range(2000):
    n = rng.randrange(4, 25)
    values = [rng.randrange(0, 6) for _ in range(n)]
    labels = [rng.randrange(0, 2) for _ in range(n)]
    if len(set(values)) < 2:
        continue
    full, pruned = prefix(values, labels)[0], prefix(values, labels, only_boundaries=True)[0]
    checked += 1
    if pruned is None:                             # every cut was pruned: all rows share one class, so the best score is 0
        identical += full == 0
    else:
        identical += abs(full - pruned) < 1e-12 and abs(full - naive(values, labels)[0]) < 1e-12
print(f"\n{checked} random tables with tied values: the pruned search matched the full search on {identical}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
rows   naive: rows read   prefix: cuts scored   boundaries only   same best score?
 100              9900                   99                41   True
 200             39800                  199               103   True
 400            159600                  399               186   True
 800            639200                  799               352   True

2000 random tables with tied values: the pruned search matched the full search on 2000
```

What to notice:

- **The slow way reads 639,200 rows for 800 rows; the fast way scores 799 cuts.** The first column grows with $n^2$ (it quadruples when $n$ doubles), the second with $n$.
- **Boundary pruning scored 352 of the 799 cuts** on these random labels, and the best score was the same. Real labels are less random, so more cuts are skipped. All 2,000 small tables with tied values gave the same best score with and without pruning.
- **What scikit-learn does.** In version 1.10 the best-splitter code sorts the rows of a node by each feature it considers (`sort_samples_and_feature_values` in `node_split_best`, `sklearn/tree/_splitter.pyx`) and then scans. For a balanced tree that costs about $d \cdot n \log n$ per level, so about $d \cdot n \log^2 n$ in total; the documentation's worst case, a tree grown until every row has its own leaf, is $O(d \cdot n^2 \log n)$. The documentation also notes that implementations that keep the rows in sorted order between nodes avoid the repeated sort.

## 13. Floating-Point Cut Values (Advanced)

A cut sits between two neighbouring values $a < b$, at the midpoint $\theta$, and the rule "$x \le \theta$ goes left" must send $a$ left and $b$ right, which needs $a \le \theta < b$. When $a$ and $b$ are adjacent floating-point numbers there is no number between them, and the midpoint rounds to one of the two.

```python
"""When two neighbouring feature values are as close as floats can be, their midpoint can round up to the larger one.

Standard library only, so it runs in the page.
"""
import math


def count_wrong_midpoints(a, tries=1000):
    """For `tries` consecutive floats starting at a, count how often each way of writing the midpoint lands on b, the larger value."""
    plain = shifted = halves = 0
    for _ in range(tries):
        b = math.nextafter(a, math.inf)
        plain += (a + b) / 2 == b
        shifted += a + (b - a) / 2 == b
        halves += a / 2 + b / 2 == b
        a = b
    return plain, shifted, halves


print("start       (a + b) / 2   a + (b - a) / 2   a/2 + b/2    (of 1000 pairs of neighbouring floats)")
for start in (1.0, 12.5, 1e6 + 0.1):
    plain, shifted, halves = count_wrong_midpoints(start)
    print(f"{start:<11} {plain:11d} {shifted:17d} {halves:12d}")

a = 1.0 + 2 ** -52          # the float just above 1.0, so its last bit is odd
b = math.nextafter(a, math.inf)
theta = (a + b) / 2
print()
print(f"a = {a!r}, b = {b!r}")
print(f"(a + b) / 2 = {theta!r}  equals b: {theta == b}")
print(f"a value x = b goes left under the rule x <= theta: {b <= theta}")
safe = theta if theta < b else a
print(f"clamped threshold {safe!r}: b goes left: {b <= safe}, a goes left: {a <= safe}")
```

**Observed output (Python 3.13.14, standard library only):**

```text
start       (a + b) / 2   a + (b - a) / 2   a/2 + b/2    (of 1000 pairs of neighbouring floats)
1.0                 500               500          500
12.5                500               500          500
1000000.1           500               500          500

a = 1.0000000000000002, b = 1.0000000000000004
(a + b) / 2 = 1.0000000000000004  equals b: True
a value x = b goes left under the rule x <= theta: True
clamped threshold 1.0000000000000002: b goes left: False, a goes left: True
```

What to notice:

- **Half of all neighbouring pairs fail, however the midpoint is written.** `(a + b) / 2`, `a + (b - a) / 2` and `a/2 + b/2` all gave `b` 500 times in 1000 pairs: when the exact midpoint falls half-way between two floats, the arithmetic rounds to the one with an even last digit. Writing the midpoint as `a + (b - a) / 2` does not fix it; the guard does: if the midpoint is not below `b`, use `a`.
- **The clamped threshold sends `a` left and `b` right**, as required.
- **scikit-learn avoids the problem another way.** It stores features as 32-bit floats and computes the midpoint as `a / 2.0 + b / 2.0` in 64-bit floats (`position_to_split_threshold` in `sklearn/tree/_partitioner.pxd`), and the midpoint of two 32-bit floats is exact in 64 bits. The price is that two values that differ by less than a 32-bit float can resolve are treated as equal, and no cut separates them:

```python
"""scikit-learn stores features as float32. Two values that differ by less than that cannot be told apart by a cut."""
import numpy as np
import sklearn
from sklearn.tree import DecisionTreeClassifier

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
for gap in (1e-3, 1e-9):
    X = np.array([[1.0], [1.0 + gap]])
    y = [0, 1]
    tree = DecisionTreeClassifier(random_state=0).fit(X, y)
    print(f"two rows 1.0 and 1.0 + {gap:g}: float32 values equal: {np.float32(X[0, 0]) == np.float32(X[1, 0])}; leaves {tree.get_n_leaves()}; training accuracy {tree.score(X, y):.1f}")
```

```text
numpy 2.6.0  scikit-learn 1.10.0
two rows 1.0 and 1.0 + 0.001: float32 values equal: False; leaves 2; training accuracy 1.0
two rows 1.0 and 1.0 + 1e-09: float32 values equal: True; leaves 1; training accuracy 0.5
```

## 14. Why One Tree Is Not Enough (Advanced)

**Greedy is not optimal.** The scikit-learn documentation says that learning an optimal decision tree is known to be NP-complete under several definitions of optimality, so practical algorithms are greedy and cannot promise the best tree. Section 11's XOR is the small version of the cost.

**One tree is unstable.** Small changes in the rows can change the whole tree. The program below deletes 3 random wines from the 178 and records whether the root question changes, then resamples the rows with replacement and counts the root questions that appear:

```python
"""How stable is the first question a tree asks? Real data (wine, 178 wines): resample the rows and watch the root."""
from collections import Counter
import numpy as np
import sklearn
from sklearn.datasets import load_wine
from sklearn.tree import DecisionTreeClassifier

print("numpy", np.__version__, " scikit-learn", sklearn.__version__)
data = load_wine()
X, y = data.data, data.target
names = data.feature_names


def root_feature(rows):
    tree = DecisionTreeClassifier(max_depth=1, random_state=0).fit(X[rows], y[rows]).tree_
    return names[tree.feature[0]]


everything = np.arange(len(y))
print(f"all {len(y)} wines: the root asks about {root_feature(everything)}\n")

rng = np.random.default_rng(0)
changed = sum(root_feature(np.delete(everything, rng.choice(len(y), 3, replace=False))) != root_feature(everything) for _ in range(500))
print(f"delete 3 random wines, 500 times: the root question changed {changed} times")

counts = Counter(root_feature(rng.integers(0, len(y), len(y))) for _ in range(500))
print("bootstrap resamples (draw 178 wines with replacement), 500 times, first question asked:")
for name, count in counts.most_common():
    print(f"  {name:22s} {count:4d}")
```

**Observed output (Python 3.13.14, NumPy 2.6.0, scikit-learn 1.10.0):**

```text
numpy 2.6.0  scikit-learn 1.10.0
all 178 wines: the root asks about proline

delete 3 random wines, 500 times: the root question changed 47 times
bootstrap resamples (draw 178 wines with replacement), 500 times, first question asked:
  proline                 201
  color_intensity         183
  flavanoids               57
  od280/od315_of_diluted_wines   29
  alcohol                  29
  hue                       1
```

What to notice: **deleting 3 of 178 wines changed the root question in 47 of 500 trials (9.4%)**, and the 500 bootstrap resamples produced six different root questions, with proline at 40% and colour intensity at 37%. That variance is what bagging and random forests average away ([Module 02](../02-bagging-and-random-forests/README.md)), and what boosting avoids by using many small trees ([Module 04](../04-boosting-intuition-adaboost-to-residual-fitting/README.md)).

## Check Your Understanding and Practice (Hands-on)

Nine exercises, then interview questions. The exercises follow the order of the lesson; the one marked (Advanced) needs section 9, and the Advanced interview questions need sections 8 to 14. Try each one before you open its answer.

**Conceptual**

<details><summary><strong>1. A group holds 3 customers who cancelled and 3 who stayed. What is its Gini impurity, and what does a tree do with a group whose Gini is 0?</strong></summary>

$G = 1 - (0.5^2 + 0.5^2) = 0.5$, the largest value for two classes. A group with Gini 0 is pure (everyone in one class), so there is nothing left to separate: the tree makes it a leaf.

</details>

<details><summary><strong>2. Why is the Gini of each child weighted by the child's size, rather than the two Ginis simply averaged?</strong></summary>

Without weights a tiny group counts as much as a huge one. Take 100 customers split 50/50 (Gini 0.5000) and a cut that peels one pure customer off and leaves 99. The plain average of the two Ginis is 0.2500, which looks like a huge improvement; the size-weighted value is 0.4949, which is what the cut really did (the program in the solution of exercise 6 prints both).

</details>

<details><summary><strong>3. True or false: a deeper tree always predicts new rows better. Use the lesson's measurements.</strong></summary>

False. On the breast-cancer data the mean training accuracy rises from 0.926 at depth 1 to 1.000 at depth 8, while the mean test accuracy is 0.923 at depth 2 and 0.925 at depth 8, within a spread of about 0.02. A deeper tree fits the rows it was grown from better by construction; whether it does better on new rows has to be measured on new rows.

</details>

**Numerical**

<details><summary><strong>4. Eight customers, 5 stayed and 3 cancelled. A cut makes a left group of 4 stayed and 0 cancelled, and a right group of 1 stayed and 3 cancelled. Compute the Gini of the parent, of each child, the weighted Gini and the drop.</strong></summary>

Parent: $1 - (5/8)^2 - (3/8)^2 = 1 - 34/64 = 0.46875$. Left: 0 (pure). Right: $1 - (1/4)^2 - (3/4)^2 = 0.375$. Weighted: $\tfrac{4}{8}(0) + \tfrac{4}{8}(0.375) = 0.1875$. Drop: $0.46875 - 0.1875 = 0.28125$. The program in the solution of exercise 6 prints the same five numbers.

</details>

<details><summary><strong>5. (Advanced) A node has 300 rows of one class and 100 of the other. A cut makes groups (100, 0) and (200, 100). What is the drop in mistakes, in Gini and in entropy? What does that tell you?</strong></summary>

From the program of section 9: the mistakes drop is 0.0000, the Gini drop 0.0417 and the entropy drop 0.1226. Mistakes cannot see that a pure group of 100 rows was isolated, because both children still answer with the parent's majority class; Gini and entropy can.

</details>

**Implementation and debugging**

**6.** The program below is meant to print the weighted Gini of the cut at 2.5 days for the ten customers. It prints 0.2344, but the hand calculation of $\tfrac{2}{10}(0) + \tfrac{8}{10}(0.46875)$ gives 0.3750. Find the bug and fix it.

```python
"""Exercise 6: a weighted Gini that gives the wrong number. Standard library only."""

# (days since last login, cancelled?) with 1 = cancelled, 0 = stayed. Constructed for this lesson.
customers = [(1, 0), (2, 0), (3, 1), (5, 0), (6, 0), (9, 1), (12, 0), (14, 1), (20, 1), (25, 1)]


def gini(labels):
    n = len(labels)
    if n == 0:
        return 0.0
    p = sum(labels) / n
    return 1 - p ** 2 - (1 - p) ** 2


def weighted_gini(rows, cut):
    left = [y for d, y in rows if d <= cut]
    right = [y for d, y in rows if d > cut]
    return (gini(left) + gini(right)) / 2


print(f"weighted Gini of the cut at 2.5 days: {weighted_gini(customers, 2.5):.4f}")
```

```text
weighted Gini of the cut at 2.5 days: 0.2344
```

<details><summary>Solution</summary>

The function divides the sum of the two Ginis by 2, so a group of 2 customers counts as much as a group of 8. The fix is to multiply each Gini by its group's size and divide by the number of rows: `(len(left) * gini(left) + len(right) * gini(right)) / len(rows)`. The program below does that, prints the numbers of exercises 2 and 4, and contains the answer to exercise 7.

```python
"""Answers to the numerical and debugging exercises. Standard library only, so it runs in the page."""


def gini(labels):
    n = len(labels)
    if n == 0:
        return 0.0
    p = sum(labels) / n
    return 1 - p ** 2 - (1 - p) ** 2


# Exercise 4: eight customers, 3 cancelled, cut into [4 stayed, 0 cancelled] and [1 stayed, 3 cancelled].
parent = [0] * 5 + [1] * 3
left, right = [0] * 4, [0] * 1 + [1] * 3
weighted = (len(left) * gini(left) + len(right) * gini(right)) / len(parent)
print(f"exercise 4: parent {gini(parent):.5f}, left {gini(left):.5f}, right {gini(right):.5f}, weighted {weighted:.5f}, drop {gini(parent) - weighted:.5f}")

# Exercise 2: why weight by size? 100 customers split 50/50; a cut peels off one pure customer and leaves 99.
big = [0] * 50 + [1] * 50
one, rest = [1], [0] * 50 + [1] * 49
plain_average = (gini(one) + gini(rest)) / 2
weighted = (len(one) * gini(one) + len(rest) * gini(rest)) / len(big)
print(f"exercise 2: parent {gini(big):.4f}; plain average of the two Ginis {plain_average:.4f}; size-weighted {weighted:.4f}")

# Exercise 6: the buggy function and the fixed one, on the ten customers, cut at 2.5 days.
customers = [(1, 0), (2, 0), (3, 1), (5, 0), (6, 0), (9, 1), (12, 0), (14, 1), (20, 1), (25, 1)]


def weighted_gini_buggy(rows, cut):
    left = [y for d, y in rows if d <= cut]
    right = [y for d, y in rows if d > cut]
    return (gini(left) + gini(right)) / 2


def weighted_gini(rows, cut):
    left = [y for d, y in rows if d <= cut]
    right = [y for d, y in rows if d > cut]
    return (len(left) * gini(left) + len(right) * gini(right)) / len(rows)


print(f"exercise 6: buggy {weighted_gini_buggy(customers, 2.5):.4f}, fixed {weighted_gini(customers, 2.5):.4f}")


# Exercise 7: min_samples_leaf for the from-scratch tree.
def best_cut(rows, min_leaf):
    rows = sorted(rows)
    best = None
    for (a, _), (b, _) in zip(rows, rows[1:]):
        if a == b:
            continue
        cut = (a + b) / 2
        left = [y for d, y in rows if d <= cut]
        right = [y for d, y in rows if d > cut]
        if len(left) < min_leaf or len(right) < min_leaf:
            continue                                   # the new rule: both groups must be big enough
        weighted = (len(left) * gini(left) + len(right) * gini(right)) / len(rows)
        if best is None or weighted < best[0]:
            best = (weighted, cut)
    return best


def grow(rows, min_leaf):
    labels = [y for _, y in rows]
    node = {"n": len(rows), "cancelled": sum(labels), "gini": gini(labels)}
    found = best_cut(rows, min_leaf) if node["gini"] > 0 else None
    if found is None or found[0] >= node["gini"]:
        return node
    node.update(cut=found[1], left=grow([r for r in rows if r[0] <= found[1]], min_leaf), right=grow([r for r in rows if r[0] > found[1]], min_leaf))
    return node


def show(node, pad="", label=""):
    if "cut" not in node:
        print(f"{pad}{label}leaf: {node['cancelled']} of {node['n']} cancelled")
        return
    print(f"{pad}{label}days <= {node['cut']}?")
    show(node["left"], pad + "    ", "yes: ")
    show(node["right"], pad + "    ", "no:  ")


for min_leaf in (1, 3):
    print(f"\nexercise 7: min_samples_leaf = {min_leaf}")
    show(grow(customers, min_leaf))
```

```text
exercise 4: parent 0.46875, left 0.00000, right 0.37500, weighted 0.18750, drop 0.28125
exercise 2: parent 0.5000; plain average of the two Ginis 0.2500; size-weighted 0.4949
exercise 6: buggy 0.2344, fixed 0.3750

exercise 7: min_samples_leaf = 1
days <= 13.0?
    yes: days <= 2.5?
        yes: leaf: 0 of 2 cancelled
        no:  days <= 4.0?
            yes: leaf: 1 of 1 cancelled
            no:  days <= 7.5?
                yes: leaf: 0 of 2 cancelled
                no:  days <= 10.5?
                    yes: leaf: 1 of 1 cancelled
                    no:  leaf: 0 of 1 cancelled
    no:  leaf: 3 of 3 cancelled

exercise 7: min_samples_leaf = 3
days <= 13.0?
    yes: days <= 4.0?
        yes: leaf: 1 of 3 cancelled
        no:  leaf: 1 of 4 cancelled
    no:  leaf: 3 of 3 cancelled
```

</details>

**7.** Add a `min_samples_leaf` argument to the from-scratch tree of section 4: a cut is allowed only if both groups have at least that many customers. What does the tree for the ten customers look like with `min_samples_leaf = 3`?

<details><summary>Solution</summary>

In `best_cut`, skip any cut for which `len(left) < min_leaf or len(right) < min_leaf` (the line marked "the new rule" in the program of exercise 6's solution), and pass `min_leaf` down through `grow`. With a limit of 3 the tree is three leaves: at most 13 days splits at 4.0 days into a leaf of 3 customers (1 cancelled) and a leaf of 4 (1 cancelled), and over 13 days is a leaf of 3 (3 cancelled). No leaf has fewer than 3 customers, so the questions that existed only to isolate one customer are gone.

</details>

**A decision**

<details><summary><strong>8. A clinic wants to put the questions of the breast-cancer model on one page. A tree with no depth limit has a mean test accuracy of 0.924 and 17.5 leaves; a tree of depth 3 has 0.926 and 7.8 leaves. Which do you give them, and what else do you check before you do?</strong></summary>

Depth 3: its accuracy is no worse within the noise of the experiment (a spread of about 0.02 across splits) and it has less than half the leaves, so it can be read and checked. Before handing it over, check the recall of the malignant class (a missed malignant case is the costly error, and accuracy hides it, see section 7), look at the questions with someone who knows the measurements, and check the result on data from a different time or site if it exists.

</details>

**An independent exercise**

**9.** On the iris flowers, grow the tree of depth 2 on petal length and petal width in the lab, then find with the lab or with scikit-learn how many of the 150 flowers it answers wrongly. Describe each leaf by its counts.

<details><summary>Solution</summary>

The root cut is petal length at most 2.45 (or, tied, petal width at most 0.8) and isolates the 50 setosa flowers (a leaf with Gini 0). The right-hand group (100 flowers, 50 versicolor and 50 virginica, Gini 0.5) is cut at petal width 1.75: the left leaf holds 49 versicolor and 5 virginica, the right leaf 1 versicolor and 45 virginica. The tree answers 5 + 1 = 6 of 150 flowers wrongly, a training accuracy of 0.96, as the output of section 7, mistake 3, shows. (The lab's own counter and the unit test of the lab's arithmetic give the same six.)

</details>

### Interview questions

**Beginner**

> [!interview]
> What is the Gini impurity of a node, and what does a decision tree do with it?

<details><summary>What a strong answer covers</summary>

- It is one minus the sum of the squared class shares: 0 for a pure node, 0.5 for a 50/50 node of two classes. Equivalently, the chance that two rows drawn at random from the node have different classes.
- The tree tries every candidate cut of every feature, scores each by the size-weighted Gini of the two groups it creates, and keeps the lowest. It repeats this on each group until a group is pure or a limit (depth, minimum leaf size) stops it.

</details>

> [!interview]
> Why does a deep tree overfit, and how do you control it?

<details><summary>What a strong answer covers</summary>

- Cutting until every leaf is pure memorises the training rows: on the breast-cancer data the training accuracy reached 1.000 while the test accuracy stayed at about 0.924 (section 6).
- Controls: `max_depth`, `min_samples_leaf`, `min_impurity_decrease`, or pruning. Choose them with validation data, not with the test rows.

</details>

> [!interview]
> Do you need to scale the features before fitting a decision tree?

<details><summary>What a strong answer covers</summary>

- No. A cut compares a value with a threshold, so any increasing transformation of a column gives the same questions; section 7 shows 143 of 143 test rows answered identically after rescaling every column.

</details>

**Intermediate**

> [!interview]
> A colleague says the root question of your tree shows which feature matters most. How do you reply?

<details><summary>What a strong answer covers</summary>

- The root is the best single cut for this sample, and it is fragile: deleting 3 of 178 wines changed it in about 9% of trials and resampling gave six different roots (section 14); on iris two features tie exactly (section 7).
- Use an importance computed over many trees or by permutation, and say that correlated features share credit arbitrarily.

</details>

> [!interview]
> Your tree scores 1.00 on training data and 0.92 on test data, and the product team wants a better model. What do you do?

<details><summary>What a strong answer covers</summary>

- Say that 0.92 is the number to improve, and that a gap of 0.08 does not by itself mean more depth is the answer: the measurements here show no gain beyond depth 3.
- Try limits and a validation search first; then ensembles (random forests, gradient boosting), which reduce the variance of single trees.

</details>

> [!interview]
> Gini or entropy: which do you use, and does it matter?

<details><summary>What a strong answer covers</summary>

- Both are concave, 0 for a pure node and largest for an even mix, and they usually choose similar cuts; they are not identical, so the first question differs in some resamples (agreement 58% to 96% on three data sets here).
- Entropy cost 1.4 times the fit time of Gini in the lesson's measurement. Default to Gini and let validation decide; do not quote a fixed speed-up or agreement rate without measuring it.

</details>

**Advanced**

<details><summary><strong>Drill 1. (Advanced) Prove that the drop in impurity of a cut is never negative, and say exactly when it is zero.</strong></summary>

Let $I$ be a concave function of the class-share vector (Gini and entropy are). The parent's shares are $p = \lambda p^{(L)} + (1-\lambda)p^{(R)}$ with $\lambda = n_L/n \in (0,1)$. Jensen's inequality for a concave function gives $I(p) \ge \lambda I(p^{(L)}) + (1-\lambda) I(p^{(R)})$, so the drop $I(p) - [\lambda I(p^{(L)}) + (1-\lambda) I(p^{(R)})]$ is at least 0. If $I$ is strictly concave (Gini and entropy are), equality holds only when $p^{(L)} = p^{(R)}$, hence both equal $p$: the children have the parent's class shares. XOR (section 11) is the example where every cut is of this kind at the root.

</details>

<details><summary><strong>Drill 2. (Advanced) Why can a best cut always be found at a class change in the sorted rows?</strong></summary>

Put the rows in order of the feature and look at a run of consecutive rows of one class (with distinct values, so that a cut between them is possible). Moving the cut one row to the right across the run moves one row of that class from the right group to the left, so both groups' class counts change linearly in the cut position. The quantity $n\,I(\text{counts}/n)$ is a concave function of the counts, so the weighted impurity of the cut (the sum of this quantity for the two groups, divided by $n$) is concave along the run, and a concave function on an interval is smallest at an end. The ends of a run are next to a class change, so the best cut is at a class change (taking tied values as one group). The program of section 12 checks it on 2,000 random tables with ties.

</details>

<details><summary><strong>Drill 3. (Advanced) What does it cost to fit a tree with $n$ rows and $d$ features if every node sorts its rows by every feature: for a balanced tree, and for a degenerate one that peels off one row at a time?</strong></summary>

At depth $k$ of a balanced tree there are $2^k$ nodes of $n/2^k$ rows each, so sorting costs $d \cdot 2^k \cdot (n/2^k)\log(n/2^k) = d\,n\,(\log n - k)$ per level. Summed over $\log_2 n$ levels that is about $\tfrac12\, d\,n \log^2 n$: $O(d \cdot n \log^2 n)$. For a degenerate tree the node sizes are $n, n-1, n-2, \dots$, so the cost is $\sum_i d\,(n-i)\log(n-i) = O(d \cdot n^2 \log n)$, the worst case in the scikit-learn documentation. Keeping the rows sorted between nodes, as some implementations do, brings both to $O(d \cdot n \log n)$ per level or less, but the call stack depth of a degenerate tree is still $O(n)$.

</details>

## Cheat Sheet

> [!cheatsheet] Decision trees: choosing the question
> ### The moves
> - `DecisionTreeClassifier(max_depth=3, min_samples_leaf=5, random_state=0).fit(X_train, y_train)`
> - `export_text(tree, feature_names=names, show_weights=True)`: the questions and the class counts per leaf
> - `tree.score(X_test, y_test)`: accuracy on rows the tree was not grown from; `tree.get_depth()`, `tree.get_n_leaves()`
> - Gini of a group: `1 - sum(p**2)`; weighted Gini of a cut: `(n_L*G_L + n_R*G_R)/n`; drop = parent minus weighted
>
> ### Decide
> - A model people must read: depth 2 to 4 (depth 3 on the breast-cancer data: 7.8 leaves, test accuracy 0.926).
> - Training accuracy near 1.000 and test accuracy lower: cap `max_depth` or raise `min_samples_leaf`.
> - A rare class: report its recall; try `class_weight='balanced'`.
> - Gini or entropy: start with Gini (the default) and let validation decide.
> - No scaling needed for a tree.
>
> ### Numbers worth remembering
> - Gini: 0 for a pure group, 0.5 for an even mix of two classes, 2/3 for three.
> - Ten customers: parent 0.5000; cut at 7.5 days 0.3200; cut at 13 days 0.2857.
> - Breast cancer, test rows: always "benign" 0.629; depth 1 0.898; depth 3 0.926; no limit 0.924 (training 1.000).
> - Wine, delete 3 of 178 rows: the root question changed in 47 of 500 trials.
> - Entropy fit time was 1.4 times Gini's on 100,000 rows.
>
> ### Traps
> - Counting mistakes gives ties between cuts that are not equally good.
> - Training accuracy of a deep tree is always high: it is not evidence.
> - The root question is not a stable ranking of features.
> - Tied cuts: a different `random_state` can give a different tree.
> - A midpoint of two adjacent floats can round to the larger one: clamp it.
>
> ### Before you ship
> - [ ] Score on held-out rows and put the majority-class baseline beside it.
> - [ ] Print the depth and leaf count, and read the top questions with someone who knows the domain.
> - [ ] Check the recall of each class, not only the accuracy.
> - [ ] Fix `random_state` and record the scikit-learn version.

## Further Reading and Sources

- [scikit-learn user guide: Decision Trees](https://scikit-learn.org/stable/modules/tree.html): the formulas for Gini and entropy, the complexity table of section 12, the NP-completeness statement of section 14 and the list of advantages and disadvantages used in section 7.
- [`DecisionTreeClassifier` reference](https://scikit-learn.org/stable/modules/generated/sklearn.tree.DecisionTreeClassifier.html): `min_impurity_decrease` (section 11) and `class_weight='balanced'` (section 7).
- [scikit-learn toy datasets](https://scikit-learn.org/stable/datasets/toy_dataset.html): the iris, wine and breast-cancer data of sections 4, 6, 7 and 14, with their descriptions.
- [UCI Machine Learning Repository: Breast Cancer Wisconsin (Diagnostic)](https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic): 569 instances, 30 features computed from images of a fine-needle aspirate; introductory paper Street, Wolberg and Mangasarian (1993).
- [Quinlan, "Induction of decision trees", *Machine Learning* 1:81 to 106 (1986)](https://doi.org/10.1007/BF00116251): the ID3 algorithm, which chooses questions by information gain.
- [Breiman, Friedman, Olshen and Stone, *Classification and Regression Trees* (Wadsworth, 1984; CRC Press edition 2017)](https://doi.org/10.1201/9781315139470): CART, the binary-tree algorithm that scikit-learn follows and that introduced the Gini criterion and cost-complexity pruning.
- [Fayyad and Irani, "On the handling of continuous-valued attributes in decision tree generation", *Machine Learning* 8:87 to 102 (1992)](https://doi.org/10.1007/BF00994007): the proof, for entropy, that the best cut is at a boundary between classes (section 12).
- [Raileanu and Stoffel, "Theoretical comparison between the Gini index and information gain criteria", *Annals of Mathematics and Artificial Intelligence* 41:77 to 93 (2004)](https://doi.org/10.1023/B:AMAI.0000018580.96245.c6): the abstract, which says that empirical comparisons of split criteria "found no conclusive results" (section 10).
- [scikit-learn 1.10 source: `_partitioner.pxd`](https://github.com/scikit-learn/scikit-learn/blob/1.10.0/sklearn/tree/_partitioner.pxd) and [`_splitter.pyx`](https://github.com/scikit-learn/scikit-learn/blob/1.10.0/sklearn/tree/_splitter.pyx): the midpoint computation (`position_to_split_threshold`) and the per-node sort of sections 12 and 13.
- [Python `math.nextafter`](https://docs.python.org/3/library/math.html#math.nextafter): the function that produced the neighbouring floats of section 13.

## Next

Continue to **[Module 01: CART Regression Trees, Depth Limits, and Cost-Complexity Pruning](../01-pruning-depth-limits-and-regression-trees/README.md)**, which uses the same recursive cutting to predict a number instead of a class, and shows how to prune a tree after growing it instead of stopping it early.

[← Previous Module](../../03-linear-models-and-svm/09-capstone-credit-risk-and-fraud-baseline/README.md) | [Track Overview](../README.md) | [Next Module →](../01-pruning-depth-limits-and-regression-trees/README.md)
