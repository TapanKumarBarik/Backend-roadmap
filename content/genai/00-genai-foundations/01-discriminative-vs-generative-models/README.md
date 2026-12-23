# Discriminative vs. Generative Models

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Model Selection:**
> **Start with the smallest model that does the job, and let a measurement on your own labelled examples decide when to use a larger one.** When the answer is one of a fixed set of labels and you have (or can get) labelled examples, a trained classifier is usually cheaper, faster and easier to test. When you must write new content, handle categories nobody has labelled, or need no training data at all, a generative model earns its cost. The choice is an engineering trade-off, not a rule of thumb about which is "better".

---

## 1. Visual Mental Models: Decision Boundaries vs. Data Density

The divide in machine learning is about which probability the algorithm is trained to approximate:

- **Discriminative models ($P(Y \mid X)$)** model the label given the input. They learn what separates the classes without learning what the inputs look like.
- **Generative models ($P(X, Y)$ or $P(X)$)** model the inputs themselves (together with the labels, or alone). They learn how the data could have been produced, so they can produce new samples.

[Ng and Jordan (2001)](https://papers.nips.cc/paper_files/paper/2001/hash/7b7a53e239400a13bd6be6c91c4f6c4e-Abstract.html) put it this way: generative classifiers "learn a model of the joint probability, $p(x, y)$, of the inputs $x$ and the label $y$, and make their predictions by using Bayes rules to calculate $p(y \mid x)$", while discriminative classifiers "model the posterior $p(y \mid x)$ directly".

**Step 1: The discriminative approach, $P(Y \mid X)$**

```mermaid
flowchart TD
    D_Input["Input: customer review text"] --> D_Boundary["Learns a decision boundary between the classes"]
    D_Boundary --> D_Output["Output: a label with a probability"]
```

**Step 2: The generative approach, $P(X)$**

```mermaid
flowchart TD
    G_Prompt["Input: 'Write a positive product review'"] --> G_Distribution["Learns the distribution of the text itself: vocabulary, grammar, tone"]
    G_Distribution --> G_Output["Output: new text, drawn from that distribution"]
```

### The Feature Space: Slicing vs. Modeling

```
Discriminative model:                         Generative model:
(draws a line between clusters)               (learns the shape and density of clusters)

     Class A        |       Class B                Class A                  Class B
      *   *  *      |        #   #  #             ( *  * * * )             ( #  # # # )
    *   *   *       |      #   #   #             ( *  *   *  * )         ( #   #   #  # )
      *   *         |        #   #                (  * * *  )             (  # # #  )
                    |
              decision boundary              can draw new *               can draw new #
```

---

## 2. Structural Comparison Matrix

| Dimension | Discriminative models (logistic regression, gradient-boosted trees, a fine-tuned encoder such as BERT) | Generative models (n-gram or neural language models, diffusion) |
| :--- | :--- | :--- |
| **What it models** | $P(Y \mid X)$: the label given the input | $P(X, Y)$ or $P(X)$: the data itself |
| **Output** | A label, a probability or a number | New text, code, images or audio (and, through Bayes' rule, a label too) |
| **Size** | From a few kilobytes (a linear model) to hundreds of millions of parameters ([BERT-base has 110M](https://arxiv.org/abs/1810.04805)) | From a handful of counts (a bigram table) to billions of parameters (an 8-billion-parameter model such as Llama 3 8B, whose configuration tokens lesson 08 reads) |
| **Cost and latency** | Usually the smaller of the two; measure it on your hardware | Usually larger, and it grows with the length of the output; measure it for your model and prompt |
| **Typical failure** | A wrong label, often with a confident probability | A fluent wrong answer, or output that breaks the format you asked for |
| **Typical use** | Moderation, spam, fraud, intent routing: fixed labels, labelled data | Drafting, summarising, code, open-ended answers; also quick classification with no labelled data |

The cost row has no numbers on purpose. Prices and speeds change quarterly and depend on the model, the prompt and the hardware, so the lesson asks you to measure them (Section 4 shows the arithmetic with symbols you replace).

---

## 3. Which Is Which? A Common Mix-Up

The names do not follow the mathematics of the *task* (both classify); they follow what the model *learns*:

- **Naive Bayes is generative.** It learns $P(\text{label})$ and $P(\text{word} \mid \text{label})$, then uses Bayes' rule to get $P(\text{label} \mid \text{words})$. Because it stores how each class produces words, it can also write a bag of words for a class (the lab does).
- **Logistic (softmax) regression is discriminative.** It learns weights that map words directly to $P(\text{label} \mid \text{words})$ and has no model of how words are produced.
- **A large language model is generative** ($P(x_t \mid x_{<t})$ for text), and people use it as a classifier by prompting it to write the label.

Ng and Jordan compared exactly the pair above and found two regimes: discriminative learning has the lower asymptotic error, but "a generative classifier may also approach its (higher) asymptotic error much faster". So with very little labelled data the simpler generative model can win, and with plenty the discriminative one tends to. The lab reproduces the first half of that on data built for the purpose, and says what it does not show.
---

## 4. Worked Example: A Ticket Router, Priced With Symbols

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup is invented to show a decision. It names no company or date, and its prices are placeholders: replace them with your provider's current prices. Everything computed from the stated assumptions shows its arithmetic.

**Setup (assumptions, not measurements).** A support system routes 100,000 tickets a day into three queues: billing, technical, account. A team asks whether to send each ticket to a language model with the instruction "reply with one category" instead of keeping a small trained classifier.

**The money, with placeholder prices.** Assume 400 input tokens and 10 output tokens per ticket, and assume prices of 1 currency unit per million input tokens and 4 per million output tokens. Per ticket that is $(400 \times 1 + 10 \times 4) / 1{,}000{,}000 = 0.00044$ units, and per day $100{,}000 \times 0.00044 = 44$ units. At these assumed prices the bill is small, so *cost alone does not settle the question*; with a larger prompt, a pricier model or ten times the volume it might. The point of writing the formula down is that you can put your real numbers in.

**What does decide it.**

1. **Accuracy on your labelled sample.** Take a few hundred real tickets, label them, and score both options. Neither is better in general.
2. **Latency in the request path.** If routing sits in front of a webhook with a timeout, measure the 95th percentile of each option, not the average.
3. **Format reliability.** A classifier returns one of its labels by construction. A model asked for a label can return a sentence, a new label or malformed JSON; Section 6 shows a validator.
4. **Change.** A new category means retraining and relabelling for the classifier, and often one line of prompt for the language model. That is the real argument for the model.

```mermaid
flowchart TD
    T["Incoming ticket"] --> C["Small trained classifier"]
    C -->|"confident"| W["Fixed workflow for that queue"]
    C -->|"unsure or a new kind of ticket"| L["Language model reads the ticket"]
    L --> V["Validate the reply against a schema"]
    V --> W
```

A common middle path is the one drawn: the small classifier handles what it is confident about, and the language model handles the rest, with its answer validated before anything acts on it. Whether that beats either part alone is again something to measure on your tickets.

---

## 5. Runnable Python Example: A Generative and a Discriminative Classifier, Side by Side

Both classifiers below are written from scratch with the standard library, so the program has a Run button. They read the same 24 hand-written tickets (a constructed set, eight per queue) and are tested on 12 more. **Naive Bayes** (generative) counts words per class; **softmax regression** (discriminative) learns weights by gradient descent.

### Python (`ticket_classifiers.py`)

```python
import math
import re
from collections import Counter

TRAIN = [
    ("BILLING", "I was charged twice for my last invoice"),
    ("BILLING", "please refund the duplicate payment on my card"),
    ("BILLING", "the invoice shows the wrong amount"),
    ("BILLING", "how do I update the card used for billing"),
    ("BILLING", "my subscription price went up without notice"),
    ("BILLING", "I need a receipt for last month's payment"),
    ("BILLING", "why was I charged a late fee"),
    ("BILLING", "cancel the charge and send me a refund"),
    ("TECH", "the app crashes when I upload a file"),
    ("TECH", "I get a timeout error on the dashboard"),
    ("TECH", "the page is slow and sometimes shows a 500 error"),
    ("TECH", "the export button does nothing after the update"),
    ("TECH", "sync fails with an error message every night"),
    ("TECH", "the mobile app freezes on the login screen"),
    ("TECH", "api requests return a timeout after a few seconds"),
    ("TECH", "search stopped working after the latest update"),
    ("ACCOUNT", "I forgot my password and cannot sign in"),
    ("ACCOUNT", "please change the email address on my account"),
    ("ACCOUNT", "how do I delete my account and data"),
    ("ACCOUNT", "I need to add a new user to our team"),
    ("ACCOUNT", "my account was locked after several attempts"),
    ("ACCOUNT", "update the name on my profile"),
    ("ACCOUNT", "how can I enable two factor sign in"),
    ("ACCOUNT", "transfer ownership of the account to my colleague"),
]
TEST = [
    ("BILLING", "refund the extra charge on my invoice"),
    ("BILLING", "my card payment was charged twice"),
    ("BILLING", "send a receipt for the subscription payment"),
    ("BILLING", "wrong amount on the last bill"),
    ("TECH", "the dashboard shows an error after the update"),
    ("TECH", "upload crashes with a timeout"),
    ("TECH", "app is slow and freezes"),
    ("TECH", "export fails every night"),
    ("ACCOUNT", "I cannot sign in to my account"),
    ("ACCOUNT", "change the email on my profile"),
    ("ACCOUNT", "add a user to the team account"),
    ("ACCOUNT", "my account is locked, forgot password"),
]
LABELS = ["BILLING", "TECH", "ACCOUNT"]


def words(text):
    return re.findall(r"[a-z0-9']+", text.lower())


VOCAB = sorted({w for _, t in TRAIN for w in words(t)})


# --- Generative classifier: naive Bayes models P(label) and P(word | label) ---
class NaiveBayes:
    def fit(self, data):
        self.prior = {y: math.log(sum(1 for l, _ in data if l == y) / len(data)) for y in LABELS}
        counts = {y: Counter() for y in LABELS}
        for y, t in data:
            counts[y].update(words(t))
        self.logp = {}
        for y in LABELS:
            total = sum(counts[y].values()) + len(VOCAB)           # add-one smoothing
            self.logp[y] = {w: math.log((counts[y][w] + 1) / total) for w in VOCAB}
        return self

    def proba(self, text):
        score = {y: self.prior[y] + sum(self.logp[y][w] for w in words(text) if w in self.logp[y]) for y in LABELS}
        top = max(score.values())
        exps = {y: math.exp(s - top) for y, s in score.items()}
        z = sum(exps.values())
        return {y: e / z for y, e in exps.items()}


# --- Discriminative classifier: softmax regression models P(label | words) directly ---
class SoftmaxRegression:
    def fit(self, data, epochs=300, lr=0.5):
        self.w = {y: {v: 0.0 for v in VOCAB} for y in LABELS}
        self.b = {y: 0.0 for y in LABELS}
        for _ in range(epochs):
            for y, t in data:
                feats = {w for w in words(t) if w in self.w[LABELS[0]]}
                p = self.proba(t)
                for c in LABELS:
                    err = p[c] - (1.0 if c == y else 0.0)
                    self.b[c] -= lr * err
                    for f in feats:
                        self.w[c][f] -= lr * err
        return self

    def proba(self, text):
        feats = {w for w in words(text) if w in self.w[LABELS[0]]}
        score = {c: self.b[c] + sum(self.w[c][f] for f in feats) for c in LABELS}
        top = max(score.values())
        exps = {c: math.exp(s - top) for c, s in score.items()}
        z = sum(exps.values())
        return {c: e / z for c, e in exps.items()}


def predict(model, text):
    p = model.proba(text)
    return max(p, key=p.get)


def accuracy(model, data):
    return sum(predict(model, t) == y for y, t in data) / len(data)


nb = NaiveBayes().fit(TRAIN)
lr = SoftmaxRegression().fit(TRAIN)
print(f"vocabulary: {len(VOCAB)} words; train {len(TRAIN)} tickets, test {len(TEST)} tickets")
for name, m in (("naive Bayes (generative)", nb), ("softmax regression (discriminative)", lr)):
    print(f"{name:36} train {accuracy(m, TRAIN):.2f}  test {accuracy(m, TEST):.2f}")

print()
for text in ("charged twice, please refund", "app crashes with an error", "how do I bake a chocolate cake"):
    print(repr(text))
    for name, m in (("NB", nb), ("LR", lr)):
        p = m.proba(text)
        print(f"   {name}: " + "  ".join(f"{y}={p[y]:.2f}" for y in LABELS))
```

**Output:**

```text
vocabulary: 110 words; train 24 tickets, test 12 tickets
naive Bayes (generative)             train 1.00  test 1.00
softmax regression (discriminative)  train 1.00  test 1.00

'charged twice, please refund'
   NB: BILLING=0.93  TECH=0.02  ACCOUNT=0.05
   LR: BILLING=1.00  TECH=0.00  ACCOUNT=0.00
'app crashes with an error'
   NB: BILLING=0.01  TECH=0.98  ACCOUNT=0.01
   LR: BILLING=0.00  TECH=1.00  ACCOUNT=0.00
'how do I bake a chocolate cake'
   NB: BILLING=0.52  TECH=0.10  ACCOUNT=0.37
   LR: BILLING=0.65  TECH=0.09  ACCOUNT=0.26
```

Both reach 1.00 on this small test set, which says the task is easy, not that the models are equal: 12 tickets cannot separate them (the lab uses 300 and several sizes). Look at the probabilities instead. On the ticket "charged twice, please refund" naive Bayes gives 0.93 to BILLING and softmax regression gives 1.00; for a ticket with no queue-specific words, "how do I bake a chocolate cake", **both still return a label** (BILLING at 0.52 and 0.65), because both can only choose among the labels they were trained on. A classifier has no "none of the above" unless you give it one.

---

## 6. Practical Workflows: Never Trust a Format, Check It

A language model asked for a label can be steered with a JSON schema. OpenAI's [Structured Outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs) says the feature "constrains completed, non-refusal model output to your supplied JSON Schema" and asks you to set `strict` to `true`, and it also says an application must still handle refusals, incomplete responses and errors, and check business rules the schema cannot express. So the receiving code should validate whatever comes back. The schema in such a request looks like this (shown for shape; it needs an API key, so it was not run for this lesson):

```json
{
  "type": "object",
  "properties": {
    "category": { "type": "string", "enum": ["BILLING", "TECH_SUPPORT", "ACCOUNT"] },
    "urgency": { "type": "string", "enum": ["LOW", "MEDIUM", "HIGH"] }
  },
  "required": ["category", "urgency"],
  "additionalProperties": false
}
```

The receiving side, in plain Python with six constructed replies (a good one and five ways a reply can fail):

```python
import json

SCHEMA = {
    "category": {"BILLING", "TECH_SUPPORT", "ACCOUNT"},
    "urgency": {"LOW", "MEDIUM", "HIGH"},
}


def check_reply(text):
    """Return the problems with one model reply; an empty list means it can be used."""
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        return ["not valid JSON"]
    if not isinstance(data, dict):
        return ["not a JSON object"]
    problems = [f"missing field {name!r}" for name in SCHEMA if name not in data]
    problems += [f"unexpected field {name!r}" for name in data if name not in SCHEMA]
    problems += [f"{name}={data[name]!r} is not one of {sorted(allowed)}"
                 for name, allowed in SCHEMA.items() if name in data and data[name] not in allowed]
    return problems


REPLIES = [
    '{"category": "BILLING", "urgency": "HIGH"}',
    '{"category": "REFUND", "urgency": "HIGH"}',
    '{"category": "TECH_SUPPORT"}',
    '{"category": "ACCOUNT", "urgency": "LOW", "note": "customer sounds upset"}',
    'Sure! The category is BILLING.',
    '',
]
for reply in REPLIES:
    problems = check_reply(reply)
    print(f"{reply[:58]!r:62} -> {'OK' if not problems else '; '.join(problems)}")
```

**Output:**

```text
'{"category": "BILLING", "urgency": "HIGH"}'                   -> OK
'{"category": "REFUND", "urgency": "HIGH"}'                    -> category='REFUND' is not one of ['ACCOUNT', 'BILLING', 'TECH_SUPPORT']
'{"category": "TECH_SUPPORT"}'                                 -> missing field 'urgency'
'{"category": "ACCOUNT", "urgency": "LOW", "note": "custome'   -> unexpected field 'note'
'Sure! The category is BILLING.'                               -> not valid JSON
''                                                             -> not valid JSON
```

The validator returns a list of problems rather than raising, so the caller can log them, retry once, or fall back to the small classifier. A strict schema narrows the failures; it does not remove the need for this code.

## Going deeper: Bayes' rule on one ticket, and where the independence assumption leaks

A generative classifier turns what it learned about words into a label with **Bayes' rule**: $P(y \mid \text{words}) \propto P(y) \prod_i P(w_i \mid y)$. The "naive" part is the product: it treats the words as independent once the class is known. Here it is on a two-class toy, with a ticket of two words, worked by hand and then by code:

```python
import math

# Made-up word probabilities for two classes (the rest of each class's probability is spread over other words).
P_WORD = {
    "BILLING": {"charge": 0.20, "error": 0.02, "card": 0.10},
    "TECH": {"charge": 0.02, "error": 0.20, "card": 0.03},
}
PRIOR = {"BILLING": 0.5, "TECH": 0.5}


def posterior(words):
    """Bayes' rule: P(class | words) is proportional to P(class) x the product of P(word | class)."""
    score = {y: math.log(PRIOR[y]) + sum(math.log(P_WORD[y][w]) for w in words) for y in PRIOR}
    top = max(score.values())
    exps = {y: math.exp(s - top) for y, s in score.items()}
    z = sum(exps.values())
    return {y: e / z for y, e in exps.items()}


ticket = ["charge", "card"]
b = PRIOR["BILLING"] * P_WORD["BILLING"]["charge"] * P_WORD["BILLING"]["card"]
t = PRIOR["TECH"] * P_WORD["TECH"]["charge"] * P_WORD["TECH"]["card"]
print("ticket:", ticket)
print("  BILLING score:", PRIOR["BILLING"], "x", P_WORD["BILLING"]["charge"], "x", P_WORD["BILLING"]["card"], "=", round(b, 6))
print("  TECH score   :", PRIOR["TECH"], "x", P_WORD["TECH"]["charge"], "x", P_WORD["TECH"]["card"], "=", round(t, 6))
print("  P(BILLING | ticket) =", round(b / (b + t), 4), " (by hand)  ", round(posterior(ticket)["BILLING"], 4), " (from code)")
```

**Output:**

```text
ticket: ['charge', 'card']
  BILLING score: 0.5 x 0.2 x 0.1 = 0.01
  TECH score   : 0.5 x 0.02 x 0.03 = 0.0003
  P(BILLING | ticket) = 0.9709  (by hand)   0.9709  (from code)
```

Read it as three steps. Multiply the prior by each word's probability for each class (0.5 x 0.2 x 0.1 = 0.01 for BILLING, 0.5 x 0.02 x 0.03 = 0.0003 for TECH), then divide each score by their sum: $0.01 / 0.0103 = 0.9709$. The code does the same in log space, for the reason Lesson 00 gave (products of many small numbers underflow).

**A harder case.** The product treats every copy of a word as fresh evidence. If "charge" is ten times likelier in a billing ticket than in a technical one, five copies of it multiply that ratio five times over. The first step of the lab prints it: five copies give odds of 100,000 to 1, from a single idea said five times. A ticket that mixes signals shows the same thing from the other side, and the lab's prediction question uses it.

**An honest limit.** The two-regime result of Ng and Jordan is about classifiers fit to data: it says nothing about the large language models of the next lessons, which are generative but trained very differently, and a generative density can also fail to flag strange input: [Nalisnick et al. (2019)](https://arxiv.org/abs/1810.09136) found that deep generative models trained on CIFAR-10 images assigned *higher* likelihood to house-number images (SVHN) than to CIFAR-10 images themselves. Discriminative classifiers have their own version: [Hendrycks and Gimpel (2017)](https://arxiv.org/abs/1610.02136) report that random Gaussian noise fed to an MNIST classifier got a predicted class probability of 91%. Neither family reliably says "this input is not like anything I was trained on".

---

## Hands-on lab: learning curves, repeated words, and writing tickets

**Goal.** By the end you will have trained a generative and a discriminative classifier on made-up tickets of growing size and read the learning curve, watched the independence assumption inflate a probability, and used a generative model to write tickets instead of labelling them.

**Setup.** Everything is standard-library Python with a Run button. The tickets in Step 1 are generated, not real: each of ten words comes from the queue's own 12 words with probability 0.3, and from 20 shared words (`my`, `the`, `please`...) otherwise. That is exactly the story naive Bayes tells, so read the result with that in mind.

### Step 1: Accuracy as the training set grows

```python
import math
import random

CLASS_WORDS = {
    "BILLING": ["invoice", "refund", "charged", "card", "payment", "receipt", "price", "fee", "tax", "coupon", "bill", "plan"],
    "TECH": ["error", "crash", "timeout", "bug", "slow", "server", "update", "install", "freeze", "api", "sync", "export"],
    "ACCOUNT": ["password", "email", "profile", "locked", "user", "team", "delete", "name", "sign", "access", "owner", "login"],
}
SHARED = ["my", "the", "please", "help", "with", "and", "i", "have", "not", "is", "for", "to", "this", "can", "you", "it", "we", "now", "on", "a"]
LABELS = list(CLASS_WORDS)
VOCAB = sorted({w for ws in CLASS_WORDS.values() for w in ws} | set(SHARED))


def make_doc(rng, label, length=10, p_class=0.3):
    """A made-up ticket: each word comes from the label's own words (30%) or from the shared words (70%)."""
    return [rng.choice(CLASS_WORDS[label]) if rng.random() < p_class else rng.choice(SHARED) for _ in range(length)]


def make_set(rng, n_per_class):
    return [(label, make_doc(rng, label)) for label in LABELS for _ in range(n_per_class)]


def softmax(scores):
    top = max(scores.values())
    exps = {k: math.exp(v - top) for k, v in scores.items()}
    z = sum(exps.values())
    return {k: e / z for k, e in exps.items()}


def train_nb(data):
    prior = {y: math.log(sum(1 for l, _ in data if l == y) / len(data)) for y in LABELS}
    counts = {y: {w: 1 for w in VOCAB} for y in LABELS}             # add-one smoothing
    for y, doc in data:
        for w in doc:
            counts[y][w] += 1
    logp = {y: {w: math.log(c / sum(counts[y].values())) for w, c in counts[y].items()} for y in LABELS}
    return lambda doc: softmax({y: prior[y] + sum(logp[y][w] for w in doc) for y in LABELS})


def train_lr(data, epochs=30, lr=0.3):
    w = {y: {v: 0.0 for v in VOCAB} for y in LABELS}
    b = {y: 0.0 for y in LABELS}

    def proba(doc):
        feats = set(doc)
        return softmax({y: b[y] + sum(w[y][f] for f in feats) for y in LABELS})

    for _ in range(epochs):
        for label, doc in data:
            p = proba(doc)
            for y in LABELS:
                err = p[y] - (1.0 if y == label else 0.0)
                b[y] -= lr * err
                for f in set(doc):
                    w[y][f] -= lr * err
    return proba


def accuracy(proba, data):
    return sum(max(proba(doc), key=proba(doc).get) == y for y, doc in data) / len(data)


test = make_set(random.Random(999), 100)                            # 300 test tickets, the same for every row
SEEDS = range(4)
print("training tickets per class | naive Bayes | softmax regression   (mean test accuracy over 4 random training sets)")
for n in (2, 8, 32, 96):
    nb_acc, lr_acc = [], []
    for seed in SEEDS:
        train = make_set(random.Random(seed), n)
        nb_acc.append(accuracy(train_nb(train), test))
        lr_acc.append(accuracy(train_lr(train), test))
    print(f"{n:26d} | {sum(nb_acc) / len(SEEDS):11.3f} | {sum(lr_acc) / len(SEEDS):.3f}")
```

**Output:**

```text
training tickets per class | naive Bayes | softmax regression   (mean test accuracy over 4 random training sets)
                         2 |       0.520 | 0.552
                         8 |       0.830 | 0.756
                        32 |       0.976 | 0.916
                        96 |       0.991 | 0.958
```

At 8, 32 and 96 tickets per class naive Bayes is ahead by 0.074, 0.060 and 0.033: it needs fewer examples because it only has to estimate word frequencies, while the regression has to find weights by gradient descent, and the gap narrows as data grows. This is the "approaches its error faster" half of Ng and Jordan. At 2 per class the order is reversed (0.520 against 0.552), but both are near chance for three classes with so few tickets and the difference comes from four random training sets, so do not read it as a pattern. What the table does **not** show is the other half, the discriminative model overtaking: these tickets satisfy naive Bayes's assumptions by construction, so there is nothing for the regression to win back. The stretch below is how to try.

### Step 2: One word, said again and again

```python
import math

P_WORD = {
    "BILLING": {"charge": 0.20, "error": 0.02},
    "TECH": {"charge": 0.02, "error": 0.20},
}
PRIOR = {"BILLING": 0.5, "TECH": 0.5}


def p_billing(words):
    score = {y: math.log(PRIOR[y]) + sum(math.log(P_WORD[y][w]) for w in words) for y in PRIOR}
    return 1 / (1 + math.exp(score["TECH"] - score["BILLING"]))


print("the word 'charge' repeated k times: each copy is treated as new, independent evidence")
for k in (1, 2, 3, 5, 8):
    ratio = (P_WORD["BILLING"]["charge"] / P_WORD["TECH"]["charge"]) ** k
    print(f"  k={k}: P(BILLING) = {p_billing(['charge'] * k):.8f}   evidence ratio 10^{k} = {ratio:,.0f}")
```

**Output:**

```text
the word 'charge' repeated k times: each copy is treated as new, independent evidence
  k=1: P(BILLING) = 0.90909091   evidence ratio 10^1 = 10
  k=2: P(BILLING) = 0.99009901   evidence ratio 10^2 = 100
  k=3: P(BILLING) = 0.99900100   evidence ratio 10^3 = 1,000
  k=5: P(BILLING) = 0.99999000   evidence ratio 10^5 = 100,000
  k=8: P(BILLING) = 0.99999999   evidence ratio 10^8 = 100,000,000
```

One mention of "charge" gives P(BILLING) = 0.909; five mentions give 0.99999, an evidence ratio of $10^5$ from one idea. A real customer who writes "charge" five times is not 100,000 times more sure of anything. This is why naive Bayes probabilities are good for ranking labels and poor as confidence numbers. The regression in Step 1 looks only at whether a word is present (`set(doc)`), so a repeat does not move it.

### Step 3: Use the generative model to write

```python
import random

# The same made-up word probabilities, now used the other way round: to WRITE tickets.
P_WORD = {
    "BILLING": {"charge": 0.20, "card": 0.10, "refund": 0.15, "invoice": 0.15, "the": 0.20, "my": 0.20},
    "TECH": {"error": 0.20, "crash": 0.15, "timeout": 0.15, "update": 0.10, "the": 0.20, "my": 0.20},
}
rng = random.Random(4)
for label, dist in P_WORD.items():
    print(label)
    for _ in range(3):
        words = rng.choices(list(dist), weights=list(dist.values()), k=6)
        print("   ", " ".join(words))
```

**Output:**

```text
BILLING
    card charge refund charge charge refund
    my my the card invoice card
    charge charge card my my my
TECH
    my error crash the the my
    my error the the update error
    timeout error my my update crash
```

A generative model can produce data, which is what "generative" means; this one produces word salad because it only knows word frequencies per class (`my my my` is likely). A softmax regression cannot do this at all: it has weights from words to labels and no model of how words appear. The language models of the next lessons are generative in the same sense, with $P(x_t \mid x_{<t})$ in place of independent words.

### Change one thing and predict

In Step 2, replace `['charge'] * k` by `['charge', 'error'] * k`, so each repetition carries one billing word and one technical word. **Before you run it**, write down P(BILLING) for k = 1, 2 and 5. Then predict what changes for `['charge', 'charge', 'error'] * k`.

<details>
<summary>Answer</summary>

```text
'charge error' repeated 1 time(s): P(BILLING) = 0.5000
'charge error' repeated 2 time(s): P(BILLING) = 0.5000
'charge error' repeated 5 time(s): P(BILLING) = 0.5000
'charge charge error' repeated 1 time(s): P(BILLING) = 0.9091
'charge charge error' repeated 2 time(s): P(BILLING) = 0.9901
'charge charge error' repeated 5 time(s): P(BILLING) = 1.0000
```

"charge" favours BILLING ten to one and "error" favours TECH ten to one, so the two cancel exactly: 0.5000 for every k, however many times the pair is repeated. With two "charge" and one "error" the net ratio is 10 to 1 per repetition, so k = 1 gives 0.9091 (the same as one "charge" alone), and by k = 5 the probability has reached 1.0000 to four places. The model's confidence follows the *count* of leaning words, not the real strength of the evidence.
</details>

### Stretch

Make the Step 1 data violate naive Bayes's assumption: with probability 0.5, repeat one of a ticket's class words three more times, and let each queue's words appear in the other queues with a small probability (try 0.1). Does the order of the two models at 96 tickets per class change? Try more training sizes and more random seeds before you believe a difference. (No solution is given.)

### What you should have noticed

A generative classifier and a discriminative one can have the same accuracy and still behave differently: one can write data, one cannot; one gets its probabilities from an assumption about how words are produced, and that assumption can inflate them. The choice between the two kinds of model is a measurement on your data, not a slogan, and neither kind can say "I have never seen anything like this" by itself.

---

## 7. Operational Validation Checkpoints

Confirm your understanding of discriminative vs. generative decisions.

<details>
<summary><b>Checkpoint 1: Why can a discriminative classifier not write a summary of a document?</b></summary>

**Analysis:**
A classifier models $P(Y \mid X)$ over a *fixed set* of labels; its output is one of them. A summary is an open-ended sequence of tokens, so the model has to represent how text is produced, $P(x_t \mid x_{<t})$ for each next token. That is a generative model of language. (A discriminative model can still *help*, for example by scoring how well a summary matches a source.)
</details>

<details>
<summary><b>Checkpoint 2: When is it reasonable to use a language model for classification?</b></summary>

**Valid reasons, each to be checked by measuring:**
1. **No labelled data yet:** you need something working before you have hundreds of labelled examples.
2. **Categories that change often or are numerous:** adding a category is a prompt edit, not a retraining run.
3. **The decision needs reading comprehension** that a bag-of-words model cannot do.

Once the volume is large and the labels are stable, log the model's inputs and outputs and compare a small trained classifier against it on a held-out labelled sample; keep whichever meets your accuracy and latency needs, and keep validating the format of whatever the model returns (Section 6).
</details>

<details>
<summary><b>Checkpoint 3: What does a classifier do with an input unlike anything it was trained on?</b></summary>

**Behaviour:**
- It still returns one of its labels: in Section 5 both models gave "how do I bake a chocolate cake" a queue (BILLING, at 0.52 and 0.65). Hendrycks and Gimpel report that the maximum softmax probability is a useful but imperfect signal for such inputs, and that noise can still get a high one.
- A language model can write "this does not look like a ticket" if the prompt allows it, but nothing guarantees it will; and a generative *density* is no safe detector either (Nalisnick et al.). Build the "none of the above" path yourself: a confidence threshold, a separate out-of-scope label, and a human fallback.
</details>

---

## Key takeaways

- **Which family is naive Bayes in?** Generative: it learns $P(\text{label})$ and $P(\text{word} \mid \text{label})$ and uses Bayes' rule, while softmax regression is discriminative and learns $P(\text{label} \mid \text{words})$ directly.
- **What did the learning curve show?** On tickets built to fit its assumptions, naive Bayes led at 8, 32 and 96 tickets per class (0.830, 0.976, 0.991 against 0.756, 0.916, 0.958), and the gap narrowed as data grew.
- **Why is the learning curve not proof that generative models win?** The data satisfied naive Bayes's assumptions by construction, and Ng and Jordan's other half, the discriminative model overtaking, needs data that break them.
- **Why are naive Bayes probabilities poor confidence numbers?** The product counts every repeated word as new evidence: five copies of "charge" gave 0.99999 and odds of 100,000 to 1.
- **What did "charge error" repeated k times give?** Exactly 0.5000 for every k, because the two words' evidence ratios of 10 to 1 and 1 to 10 cancel.
- **Does a strict JSON schema remove the need to validate a reply?** No: the guide itself says to handle refusals, incomplete responses and business rules, and the validator in Section 6 caught a bad value, a missing field, an extra field and non-JSON text.

## Glossary: terms in one line

- **discriminative model**: a model of $P(\text{label} \mid \text{input})$ that learns what separates the classes.
- **generative model**: a model of how the data is produced, $P(x)$ or $P(x, y)$, which can also write new samples.
- **Bayes' rule**: the identity that turns $P(\text{words} \mid \text{label})$ and $P(\text{label})$ into $P(\text{label} \mid \text{words})$.
- **naive Bayes**: a generative classifier that assumes the words are independent given the class.
- **softmax regression**: a discriminative classifier that learns a weight per word and class and outputs probabilities with softmax.
- **asymptotic error**: the error a classifier approaches as the training set grows without limit.
- **out-of-distribution input**: an input unlike anything in the training data; a classifier still returns a label for it.

---

## Further Reading & Sources

- [On Discriminative vs. Generative Classifiers: A comparison of logistic regression and naive Bayes (Ng and Jordan, NIPS 2001)](https://papers.nips.cc/paper_files/paper/2001/hash/7b7a53e239400a13bd6be6c91c4f6c4e-Abstract.html) - the two-regime result, and the definitions quoted in Section 1.
- [A Baseline for Detecting Misclassified and Out-of-Distribution Examples in Neural Networks (Hendrycks and Gimpel, ICLR 2017)](https://arxiv.org/abs/1610.02136) - softmax confidence on inputs a classifier should not trust, including the 91% noise example.
- [Do Deep Generative Models Know What They Don't Know? (Nalisnick et al., ICLR 2019)](https://arxiv.org/abs/1810.09136) - why a generative density is not a safe out-of-distribution detector.
- [BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - the 110M-parameter base size used as a size reference.
- [Structured Outputs (OpenAI)](https://developers.openai.com/api/docs/guides/structured-outputs) - what the feature promises and what the application must still handle.

---

## Next

Continue to **[02-a-brief-history-symbolic-ai-to-statistical-nlp](../02-a-brief-history-symbolic-ai-to-statistical-nlp/README.md)** to trace the evolution of natural language processing from brittle rule-based expert systems to statistical language modeling.
