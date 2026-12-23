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

- **Naive Bayes is generative.** It learns $P(\text{label})$ and $P(\text{word} \mid \text{label})$, then uses Bayes' rule to get $P(\text{label} \mid \text{words})$. Because it stores how each class produces words, it can also write a bag of words for a class .
- **Logistic (softmax) regression is discriminative.** It learns weights that map words directly to $P(\text{label} \mid \text{words})$ and has no model of how words are produced.
- **A large language model is generative** ($P(x_t \mid x_{<t})$ for text), and people use it as a classifier by prompting it to write the label.

Ng and Jordan compared exactly the pair above and found two regimes: discriminative learning has the lower asymptotic error, but "a generative classifier may also approach its (higher) asymptotic error much faster". So with very little labelled data the simpler generative model can win, and with plenty the discriminative one tends to.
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

Both reach 1.00 on this small test set, which says the task is easy, not that the models are equal: 12 tickets cannot separate them . Look at the probabilities instead. On the ticket "charged twice, please refund" naive Bayes gives 0.93 to BILLING and softmax regression gives 1.00; for a ticket with no queue-specific words, "how do I bake a chocolate cake", **both still return a label** (BILLING at 0.52 and 0.65), because both can only choose among the labels they were trained on. A classifier has no "none of the above" unless you give it one.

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


## Further Reading & Sources

- [On Discriminative vs. Generative Classifiers: A comparison of logistic regression and naive Bayes (Ng and Jordan, NIPS 2001)](https://papers.nips.cc/paper_files/paper/2001/hash/7b7a53e239400a13bd6be6c91c4f6c4e-Abstract.html) - the two-regime result, and the definitions quoted in Section 1.
- [A Baseline for Detecting Misclassified and Out-of-Distribution Examples in Neural Networks (Hendrycks and Gimpel, ICLR 2017)](https://arxiv.org/abs/1610.02136) - softmax confidence on inputs a classifier should not trust, including the 91% noise example.
- [Do Deep Generative Models Know What They Don't Know? (Nalisnick et al., ICLR 2019)](https://arxiv.org/abs/1810.09136) - why a generative density is not a safe out-of-distribution detector.
- [BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - the 110M-parameter base size used as a size reference.
- [Structured Outputs (OpenAI)](https://developers.openai.com/api/docs/guides/structured-outputs) - what the feature promises and what the application must still handle.

---

## Next

Continue to **[02-a-brief-history-symbolic-ai-to-statistical-nlp](../02-a-brief-history-symbolic-ai-to-statistical-nlp/README.md)** to trace the evolution of natural language processing from brittle rule-based expert systems to statistical language modeling.
