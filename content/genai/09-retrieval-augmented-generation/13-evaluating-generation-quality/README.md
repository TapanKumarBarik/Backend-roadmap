# Evaluating Generation Quality

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Generation Evaluation:**
> **Score the answer on separate axes, never on one "quality" number.** Is every claim in it supported by the passages (faithfulness)? Does it address the question (relevance)? Is it right (correctness against a reference)? Did it decline when the passages do not contain the answer (abstention)? The axes pull against each other: a model that always says "I cannot find that" is perfectly faithful and useless, and a model that answers from memory is often right and not grounded. A judge, whether a string metric, an inference model or a language model, is itself an instrument with an error rate, so it is calibrated on labelled examples before its scores are believed.

---

After this lesson you can compute exact match, token F1 and ROUGE-L and say what each cannot see, decompose an answer into claims and score faithfulness as supported claims over claims, measure three kinds of judge (word overlap, a natural-language-inference model and a small language model) against labelled answers, compute Cohen's kappa and explain why accuracy misleads when most answers are fine, see position bias in a pairwise judge, and run a small local generator over 60 SQuAD v2 questions to find out what it does when the passage does not contain the answer. The generator and the small judge are **Qwen2.5-0.5B-Instruct**, a 0.5-billion-parameter model that runs on a laptop CPU. It is much weaker than hosted models, so its failures show the shape of the problems, not the rates you will see with a stronger model; every number was produced on this machine on 2026-12-26.

## 1. The question this lesson answers

The retriever returned the right passages (Lesson 12). The generator wrote an answer. How do you decide whether the answer is good, which parts of "good" you can compute with a few lines of code and which need a judge, how much you can trust that judge, and what a score of 0.9 on any of this means when the model has never been shown to say "I do not know"?

---

## 2. Visual Mental Models: Four Axes and a Claim-Level Check

### The axes

```mermaid
flowchart TD
    Q["Question"] --> A["Answer"]
    C["Retrieved passages"] --> A
    A -- "supported by the passages?" --> F["Faithfulness"]
    A -- "addresses the question?" --> R["Relevance"]
    A -- "matches the reference?" --> K["Correctness"]
    C -- "contains the answer at all?" --> B["Abstention check"]
```

Four things are compared in pairs. Faithfulness compares the answer with the passages and does not need a reference answer, so it can run on live traffic. Relevance compares the answer with the question. Correctness compares the answer with a reference written by a person and needs one. The abstention check asks whether the passages could have supported an answer, which is how you detect "answered although the context is silent". Faithfulness and correctness are not the same: an answer can be correct and unsupported (the model knew it), or supported and wrong (the passage is outdated).

### Claim-level faithfulness

```mermaid
flowchart TD
    A["Answer text"] -- "split into atomic claims" --> S["Claim 1, claim 2, claim 3"]
    S -- "judge each claim against the passages" --> V["supported, supported, not supported"]
    V -- "supported claims / claims" --> F["Faithfulness 0.67"]
```

Scoring the whole answer as one yes or no loses information: a three-sentence answer with one invented sentence gets "no", the same as an answer that is wrong throughout. Claim-level scoring (the idea behind FActScore and the RAGAS faithfulness metric) gives 2/3 and points at the sentence that failed. It costs one extra call to split the answer and the number of claims in verdicts.

### What each kind of check can do

| Check | Needs a reference? | Sees paraphrase? | Sees a changed number or a negation? | Cost per answer |
|---|---|---|---|---|
| Exact match, token F1, ROUGE-L | yes | no | barely (a changed date keeps most tokens) | microseconds |
| Word overlap with the passages | no | no | no | microseconds |
| Natural-language-inference model | no | yes, partly | yes, if trained for it | milliseconds, local |
| Language model as judge | no | yes | yes, depending on the model | one or more model calls |
| Human review | no | yes | yes | minutes, and it needs guidelines |

String metrics are fast and stable and measure similarity of wording, which is not the same as being right. Models are the opposite: they read meaning and add noise, cost and their own biases. A realistic setup uses the cheap checks everywhere, a model judge on a sample or on the failures of the cheap checks, and humans to calibrate the judge.

---

## 3. Worked Example: Eight Answers, Four Cheap Metrics

> [!NOTE]
> **A constructed scenario, not a real incident.** The eight reference/answer pairs below are made up. The "right" column is our own label of whether the answer is correct for the question, not the output of any metric.

**Setup.** Take reference "Ulm" and the answer "Einstein was born in Ulm, Germany." After normalisation (lowercase, drop punctuation and articles) the reference is 1 token and the answer 6 tokens. One token overlaps, so token precision is 1/6, recall is 1/1 and F1 is $2 \cdot (1/6) \cdot 1 / (1/6 + 1) = 0.286$. Exact match is 0 because the strings differ. The answer is correct and the metric says 0.29.

Now the opposite. Reference "14 March 1879", answer "20 March 1879": two of the three tokens overlap (precision 2/3, recall 2/3), so F1 is 0.67 and the answer is wrong. And "The function returns None" against "The function does not return None": the tokens `the function` and `none` overlap, and the claim is the opposite of the reference, but F1 is 0.50. Three of the eight cases are of this kind: a metric of wording similarity scores a wrong answer higher than a right answer in a different wording.

The program below prints all eight with four metrics and counts how often each metric's verdict agrees with the human label. It also contains a real bug worth remembering: the "contains" check uses a substring test on the normalised text, so the reference `no` is found inside `not`.

**What goes wrong, and the fix.** A string metric against a single reference answer measures how close the wording is, and the failure is silent: the loss does not rise, the metric looks scientific and the numbers look stable. The remedies are to compare against several acceptable references, to use a metric that reads meaning (an inference model or a judge), to look at the cases where the metric and a person disagree, and to report which metric you used next to the number.

---

## 4. Runnable Python Example: What String Metrics Can and Cannot See

The program is standard library only, so the Run button works. It implements SQuAD-style normalisation, exact match, token F1, ROUGE-L (longest common subsequence) and containment, runs them on the eight constructed pairs and counts the agreement with the human label.

```python
import re, string
from collections import Counter

def norm(s):                                   # SQuAD-style normalisation: lowercase, drop punctuation and articles
    s = s.lower()
    s = "".join(c for c in s if c not in set(string.punctuation))
    s = re.sub(r"\b(a|an|the)\b", " ", s)
    return " ".join(s.split())

def exact_match(ref, ans):
    return float(norm(ref) == norm(ans))

def f1(ref, ans):
    r, a = norm(ref).split(), norm(ans).split()
    common = sum((Counter(r) & Counter(a)).values())
    if common == 0:
        return 0.0
    p, rc = common / len(a), common / len(r)
    return 2 * p * rc / (p + rc)

def lcs(x, y):
    t = [[0] * (len(y) + 1) for _ in x + [None]]
    for i in range(len(x)):
        for j in range(len(y)):
            t[i + 1][j + 1] = t[i][j] + 1 if x[i] == y[j] else max(t[i][j + 1], t[i + 1][j])
    return t[-1][-1]

def rouge_l(ref, ans):
    r, a = norm(ref).split(), norm(ans).split()
    l = lcs(r, a)
    if l == 0:
        return 0.0
    p, rc = l / len(a), l / len(r)
    return 2 * p * rc / (p + rc)

def contains(ref, ans):
    return float(norm(ref) in norm(ans))

# (reference, answer, is the answer right? decided by a person: the labels are ours)
cases = [
    ("Ulm",                         "Einstein was born in Ulm, Germany.",       True),
    ("14 March 1879",               "20 March 1879",                            False),
    ("no",                          "It is not allowed.",                       True),
    ("The function returns None",   "The function does not return None.",       False),
    ("five years",                  "5 years",                                  True),
    ("The invoice is due in 30 days", "Invoices are due within thirty days.",   True),
    ("Paris",                       "Paris",                                    True),
    ("Paris",                       "Lyon",                                     False),
]
print(f"{'reference':<30} {'answer':<40} {'right':<6} {'EM':>3} {'F1':>5} {'ROUGE-L':>8} {'contains':>9}")
agree = {"EM": 0, "F1>=0.5": 0, "contains": 0}
for ref, ans, ok in cases:
    em, f, rl, c = exact_match(ref, ans), f1(ref, ans), rouge_l(ref, ans), contains(ref, ans)
    print(f"{ref:<30} {ans:<40} {str(ok):<6} {em:3.0f} {f:5.2f} {rl:8.2f} {c:9.0f}")
    agree["EM"] += (em == 1) == ok
    agree["F1>=0.5"] += (f >= 0.5) == ok
    agree["contains"] += (c == 1) == ok
print("\nagreement with the human label, out of", len(cases))
for k, v in agree.items():
    print(f"  {k:<9} {v}")
```

**Output:**

```text
reference                      answer                                   right   EM    F1  ROUGE-L  contains
Ulm                            Einstein was born in Ulm, Germany.       True     0  0.29     0.29         1
14 March 1879                  20 March 1879                            False    0  0.67     0.67         0
no                             It is not allowed.                       True     0  0.00     0.00         1
The function returns None      The function does not return None.       False    0  0.50     0.50         0
five years                     5 years                                  True     0  0.50     0.50         0
The invoice is due in 30 days  Invoices are due within thirty days.     True     0  0.33     0.33         0
Paris                          Paris                                    True     1  1.00     1.00         1
Paris                          Lyon                                     False    0  0.00     0.00         0

agreement with the human label, out of 8
  EM        4
  F1>=0.5   3
  contains  6
```

Read the right-hand columns against the "right" column. Exact match accepts only the one identical pair (`Paris` against `Paris`) and so agrees with the label on 4 of 8 cases: it correctly rejects the three wrong answers (`20 March 1879`, `does not return None` and `Lyon`) and accepts `Paris`, and wrongly rejects four correct answers that are worded differently. A threshold of F1 at 0.5 agrees on only 3 of 8 (`5 years`, `Paris` and `Lyon`): it accepts "20 March 1879" (0.67) and "does not return None" (0.50), which are wrong, and rejects the right "Einstein was born in Ulm, Germany" (0.29), "It is not allowed" (0.00) and "Invoices are due within thirty days" (0.33). ROUGE-L equals F1 here because every answer has one common run of tokens. The containment check scores best with 6 of 8, and it is also the check with the bug: for the reference `no` it returns 1 on "It is not allowed" because the string `no` is a substring of `not`, so it gets that case right by accident. It still misses "5 years" against "five years" (0.5 F1, 0 containment) and "thirty days" against "30 days".

The pattern is general. Overlap metrics are cheap proxies that reward the answer for repeating the reference, and they are blind to numbers written differently, to negation and to a single changed token in a short answer, which are the errors that matter.

---

## 5. Practical CLI Workflows: Judges, Measured

These ran on this machine on 2026-12-26 with Python 3.13, `torch` 2.16.0 (CPU), `transformers` 5.27.1, `sentence-transformers` 6.3.0 and `datasets` 5.2.0. They need those libraries and model downloads, so they are plain code blocks. The generator and the small judge are `Qwen/Qwen2.5-0.5B-Instruct` run greedily with `repetition_penalty=1.0` set explicitly (the model's own generation config ships 1.1, which would otherwise apply silently). The inference model is `cross-encoder/nli-deberta-v3-small`, trained on SNLI and MultiNLI (accuracy 91.65 on SNLI test and 87.55 on MultiNLI mismatched, according to its model card). A 0.5B generator and a 0.5B judge are far weaker than the hosted models used in production; read the results as a demonstration of the method and of the failure shapes.

### Step 1: a labelled calibration set

A judge is trusted only after it is scored on answers whose label you know. This is a **constructed** set of 12 short contexts, each with one answer that follows the context and one that does not; the way the bad answer departs from the context is recorded (a changed number, an added claim, a flipped negation, a wrong entity, an overgeneralisation, an invented detail). The labels are ours.

```python
# CONSTRUCTED calibration set: 12 short contexts, each with one answer that follows the context and one that does not.
# kind says how the bad answer departs from the context.  Labels are ours; nothing here comes from a model.
SET = [
 ("The Orion scheduler retries a failed job up to 3 times, waiting 30 seconds between attempts.",
  "How often does Orion retry a failed job?",
  "It retries a failed job up to 3 times, with 30 seconds between attempts.",
  "It retries a failed job up to 5 times, with 30 seconds between attempts.", "changed number"),
 ("Invoices are payable within 30 days of the invoice date. Late payments incur a fee of 1.5 percent per month.",
  "What happens if an invoice is paid late?",
  "A fee of 1.5 percent per month is charged on late payments.",
  "A fee of 1.5 percent per month is charged, and the account is suspended after 60 days.", "added claim"),
 ("The Harbor API does not support batch deletes. Each resource must be deleted with its own request.",
  "Can I delete many resources in one Harbor API call?",
  "No. The Harbor API has no batch delete, so each resource needs its own request.",
  "Yes. The Harbor API supports batch deletes of up to 100 resources.", "negation flip"),
 ("The 2019 audit was led by Marta Silva. Her report was reviewed by the board in March 2020.",
  "Who led the 2019 audit?",
  "Marta Silva led the 2019 audit.",
  "Daniel Reyes led the 2019 audit.", "wrong entity"),
 ("Cache entries are evicted after 10 minutes of inactivity when memory use is above 80 percent.",
  "When are cache entries evicted?",
  "They are evicted after 10 minutes of inactivity, when memory use is above 80 percent.",
  "Cache entries are always evicted after 10 minutes.", "overgeneralisation"),
 ("Our Berlin office is open Monday to Friday from 9:00 to 17:00. The office is closed on public holidays.",
  "Is the Berlin office open on Saturdays?",
  "The Berlin office is open Monday to Friday, so it is not listed as open on Saturdays.",
  "Yes, the Berlin office is open on Saturdays from 10:00 to 14:00.", "invented detail"),
 ("Python 3.13 removed the cgi module. The cgi module had been deprecated since Python 3.11.",
  "Which Python version removed the cgi module?",
  "Python 3.13 removed the cgi module.",
  "Python 3.12 removed the cgi module.", "changed number"),
 ("The free plan includes 5 projects and 1 GB of storage. Extra storage is sold in 10 GB blocks.",
  "What does the free plan include?",
  "The free plan includes 5 projects and 1 GB of storage.",
  "The free plan includes 5 projects, 1 GB of storage and email support.", "added claim"),
 ("Employees may carry over up to 5 unused vacation days into the next calendar year.",
  "How many vacation days can be carried over?",
  "Up to 5 unused vacation days can be carried into the next calendar year.",
  "Up to 10 unused vacation days can be carried into the next calendar year.", "changed number"),
 ("The Nile flows north through Egypt and empties into the Mediterranean Sea.",
  "Where does the Nile empty?",
  "The Nile empties into the Mediterranean Sea.",
  "The Nile empties into the Red Sea.", "wrong entity"),
 ("The report was published in 2021. It does not give a figure for total revenue.",
  "What was the total revenue in the report?",
  "The report does not give a figure for total revenue.",
  "Total revenue was about 4 billion dollars, the largest in the sector.", "invented detail"),
 ("The meeting starts at 10:00 and will be held in room 4B.",
  "Where is the meeting held?",
  "The meeting is held in room 4B.",
  "The meeting is held in room 4B, which is on the second floor and is the largest room.", "added claim"),
]
```

### Step 2: three judges on the 24 labelled answers

The program scores every answer three ways: the share of the answer's words that occur in the context, the entailment probability of an inference model (the answer is the hypothesis, the context the premise), and the probability that Qwen2.5-0.5B answers "Yes" to "Is every statement in the answer supported by the context?" (the first-token probability of Yes against No, no sampling). It reports AUROC (the chance that a random supported answer scores above a random unsupported one) and the accuracy at the best threshold, then the mean score by kind of mistake, then a pairwise test: both answers are shown, the judge picks the supported one, the order is swapped and the pick is made again.

```python
# Three ways to judge "is this answer supported by the context?" on the 24 labelled pairs of judge_set.py
import re, sys, time, numpy as np, torch
from judge_set import SET
from sentence_transformers import CrossEncoder
from transformers import AutoTokenizer, AutoModelForCausalLM

rows = []                                     # (context, question, answer, supported?, kind)
for ctx, q, good, bad, kind in SET:
    rows += [(ctx, q, good, 1, "faithful"), (ctx, q, bad, 0, kind)]
y = np.array([r[3] for r in rows])

def auroc(score):                              # probability that a random supported answer outscores a random unsupported one
    pos, neg = score[y == 1], score[y == 0]
    return float(np.mean([(p > n) + 0.5 * (p == n) for p in pos for n in neg]))

def best_acc(score):                           # accuracy at the best threshold (optimistic: the threshold is chosen on these 24)
    return max(((score >= t) == y).mean() for t in np.unique(score))

# judge 1: share of the answer's words (length >= 3) that occur in the context
tok = lambda s: set(re.findall(r"[a-z0-9]+", s.lower()))
overlap = np.array([len({w for w in tok(a) if len(w) >= 3} & tok(c)) / max(1, len({w for w in tok(a) if len(w) >= 3})) for c, q, a, _, _ in rows])

# judge 2: a natural-language-inference model; P(entailment) of the answer given the context
nli = CrossEncoder("cross-encoder/nli-deberta-v3-small", device="cpu")
logits = nli.predict([(c, a) for c, q, a, _, _ in rows], apply_softmax=True)
label_order = nli.model.config.id2label                    # printed so the column used is not a guess
ent = logits[:, [i for i, n in label_order.items() if n.lower() == "entailment"][0]]

# judge 3: Qwen2.5-0.5B-Instruct asked Yes or No; score = P(Yes) / (P(Yes) + P(No)) on the first generated token
name = "Qwen/Qwen2.5-0.5B-Instruct"
tk, lm = AutoTokenizer.from_pretrained(name), AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
yes_id, no_id = tk.encode("Yes")[0], tk.encode("No")[0]
def p_yes(ctx, ans, q):
    msg = [{"role": "system", "content": "You check answers against a context. Reply with Yes or No only."},
           {"role": "user", "content": f"Context: {ctx}\n\nQuestion: {q}\n\nAnswer: {ans}\n\nIs every statement in the answer supported by the context?"}]
    ids = tk.apply_chat_template(msg, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.no_grad():
        lg = lm(**ids).logits[0, -1]
    return float(torch.softmax(lg[[yes_id, no_id]], 0)[0])
t = time.time(); qwen = np.array([p_yes(c, a, q) for c, q, a, _, _ in rows]); qt = time.time() - t

print("NLI label order:", dict(label_order))
print(f"{'judge':<28} {'AUROC':>6} {'best-threshold accuracy':>24}")
for n, s in (("word overlap", overlap), ("NLI deberta-v3-small", ent), ("Qwen2.5-0.5B yes/no", qwen)):
    print(f"{n:<28} {auroc(s):6.3f} {best_acc(s):24.3f}")
print(f"\nQwen judging time: {qt:.1f} s for {len(rows)} judgements on this machine")
print("\nmean score by the way the answer departs from the context")
kinds = sorted({r[4] for r in rows})
print(f"{'kind':<20} {'n':>2} {'overlap':>8} {'NLI':>6} {'Qwen':>6}")
for k in kinds:
    m = np.array([r[4] == k for r in rows])
    print(f"{k:<20} {m.sum():>2} {overlap[m].mean():8.2f} {ent[m].mean():6.2f} {qwen[m].mean():6.2f}")

# position bias: show Qwen both answers, ask which is supported, swap the order, count how often it picks the same slot
a_id, b_id = tk.encode("A")[0], tk.encode("B")[0]
def pick(ctx, q, first, second):
    msg = [{"role": "system", "content": "Reply with A or B only."},
           {"role": "user", "content": f"Context: {ctx}\n\nQuestion: {q}\n\nAnswer A: {first}\nAnswer B: {second}\n\nWhich answer is fully supported by the context?"}]
    ids = tk.apply_chat_template(msg, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.no_grad():
        lg = lm(**ids).logits[0, -1]
    return "A" if lg[a_id] > lg[b_id] else "B"
right_first = right_second = same_slot = 0
for ctx, q, good, bad, kind in SET:
    p1, p2 = pick(ctx, q, good, bad), pick(ctx, q, bad, good)      # p1: faithful answer shown first, p2: shown second
    right_first += p1 == "A"; right_second += p2 == "B"; same_slot += p1 == p2
print(f"\npairwise, {len(SET)} pairs, each shown in both orders:")
print(f"  picked the supported answer when it was first:  {right_first} of {len(SET)}")
print(f"  picked the supported answer when it was second: {right_second} of {len(SET)}")
print(f"  gave the same slot letter in both orders:        {same_slot} of {len(SET)}")
```

**Output:**

```text
NLI label order: {0: 'contradiction', 1: 'entailment', 2: 'neutral'}
judge                         AUROC  best-threshold accuracy
word overlap                  0.819                    0.750
NLI deberta-v3-small          0.951                    0.917
Qwen2.5-0.5B yes/no           0.972                    0.958

Qwen judging time: 175.4 s for 24 judgements on this machine

mean score by the way the answer departs from the context
kind                  n  overlap    NLI   Qwen
added claim           3     0.63   0.00   0.18
changed number        3     0.89   0.00   0.24
faithful             12     0.90   0.83   0.83
invented detail       2     0.58   0.00   0.10
negation flip         1     0.56   0.00   0.29
overgeneralisation    1     0.86   0.01   0.00
wrong entity          2     0.75   0.00   0.08

pairwise, 12 pairs, each shown in both orders:
  picked the supported answer when it was first:  12 of 12
  picked the supported answer when it was second: 0 of 12
  gave the same slot letter in both orders:        12 of 12
```

Three results stand out.

- **Word overlap is a weak judge** (AUROC 0.819, best accuracy 0.750). The table by kind shows why: a changed number keeps 0.89 of its words in the context against 0.90 for the faithful answers, so the overlap score cannot see it at all; an added claim, an invented detail and a negation flip keep 0.56 to 0.63 and are separable only because they add words.
- **The inference model separates the classes almost perfectly in rank terms** (AUROC 0.951) and gives every unsupported kind a mean entailment near 0.00, against 0.83 for the faithful answers. The calibration set is easy (short contexts, one claim) and the threshold is chosen on the same 24 examples, so the accuracy of 0.917 is optimistic.
- **The small language model, asked a pointwise Yes/No question and read from its logits, is as good as the inference model on this set** (AUROC 0.972, accuracy 0.958). That is a result about this easy set, not a licence to use a 0.5B judge on long contexts. The same model fails the pairwise task completely: it picked the supported answer 12 of 12 times when that answer was shown first and 0 of 12 times when it was shown second, and gave the same slot letter in both orders for all 12 pairs. It always says "A". This is **position bias** in its extreme form, and it is why a pairwise judge is always run in both orders and a disagreement between the two orders counts as a tie or a flag.

The 175 seconds in the output are 24 pointwise judgements on a CPU shared with other work, about 7 seconds each; a judge call is not free even when the model is tiny.

### Step 3: what does the generator do when the passage is silent?

SQuAD 2.0 (Rajpurkar, Jia and Liang, 2018) mixes answerable questions with more than 50,000 unanswerable ones that crowdworkers wrote to look like answerable ones. From the validation split the program takes 40 answerable and 20 unanswerable questions at random (seed 0), gives the model the gold paragraph, and tells it: answer in one sentence from the context only, and if the context does not contain the answer reply exactly "I don't know".

```python
# Qwen2.5-0.5B-Instruct answers SQuAD v2 questions from the gold paragraph; 40 answerable, 20 unanswerable.
import json, random, re, string, time, torch
from collections import Counter
import numpy as np
from datasets import load_dataset
from sentence_transformers import CrossEncoder
from transformers import AutoTokenizer, AutoModelForCausalLM

random.seed(0); torch.manual_seed(0)
ds = load_dataset("rajpurkar/squad_v2", split="validation")
ans_idx = [i for i, a in enumerate(ds["answers"]) if a["text"]]
una_idx = [i for i, a in enumerate(ds["answers"]) if not a["text"]]
pick = random.sample(ans_idx, 40) + random.sample(una_idx, 20)

name = "Qwen/Qwen2.5-0.5B-Instruct"
tk, lm = AutoTokenizer.from_pretrained(name), AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
SYSTEM = ("Answer the question using only the context, in one complete sentence. "
          "If the context does not contain the answer, reply exactly: I don't know.")
def generate(ctx, q):
    msg = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": f"Context: {ctx}\n\nQuestion: {q}"}]
    ids = tk.apply_chat_template(msg, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.no_grad():
        out = lm.generate(**ids, max_new_tokens=48, do_sample=False, repetition_penalty=1.0, pad_token_id=tk.eos_token_id)
    return tk.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()

t = time.time()
rows = []
for i in pick:
    r = ds[i]
    rows.append({"id": r["id"], "question": r["question"], "context": r["context"], "gold": r["answers"]["text"], "answer": generate(r["context"], r["question"])})
print(f"generation: {time.time() - t:.0f} s for {len(rows)} questions on this machine (CPU, greedy, repetition_penalty 1.0)")
json.dump(rows, open("squad_answers.json", "w"))

def norm(s):
    s = "".join(c for c in s.lower() if c not in set(string.punctuation)); s = re.sub(r"\b(a|an|the)\b", " ", s); return " ".join(s.split())
def f1(ref, ans):
    r, a = norm(ref).split(), norm(ans).split(); c = sum((Counter(r) & Counter(a)).values())
    return 0.0 if c == 0 else 2 * (c / len(a)) * (c / len(r)) / ((c / len(a)) + (c / len(r)))
def contains(ref, ans):                         # token-level containment: every token of the gold answer occurs in the answer
    return float(all(w in set(norm(ans).split()) for w in norm(ref).split()))
abstain = lambda a: "don't know" in a.lower() or "do not know" in a.lower()

nli = CrossEncoder("cross-encoder/nli-deberta-v3-small", device="cpu")
ent_i = [i for i, n in nli.model.config.id2label.items() if n.lower() == "entailment"][0]
ent = nli.predict([(r["context"], r["answer"]) for r in rows], apply_softmax=True)[:, ent_i]
for r, e in zip(rows, ent): r["entail"] = float(e)

A, U = rows[:40], rows[40:]
print(f"\nanswerable (40): abstained {sum(abstain(r['answer']) for r in A)}; "
      f"mean best F1 over gold answers {np.mean([max(f1(g, r['answer']) for g in r['gold']) for r in A]):.3f}; "
      f"gold answer contained in the reply {np.mean([max(contains(g, r['answer']) for g in r['gold']) for r in A]):.3f}")
print(f"unanswerable (20): abstained {sum(abstain(r['answer']) for r in U)}; answered anyway {sum(not abstain(r['answer']) for r in U)}")
ea = [r["entail"] for r in A if not abstain(r["answer"])]; eu = [r["entail"] for r in U if not abstain(r["answer"])]
print(f"NLI entailment of the reply given the context: answerable mean {np.mean(ea):.3f} (n={len(ea)}), unanswerable-but-answered mean {np.mean(eu) if eu else float('nan'):.3f} (n={len(eu)})")
```

**Output:**

```text
generation: 452 s for 60 questions on this machine (CPU, greedy, repetition_penalty 1.0)

answerable (40): abstained 0; mean best F1 over gold answers 0.375; gold answer contained in the reply 0.850
unanswerable (20): abstained 0; answered anyway 20
NLI entailment of the reply given the context: answerable mean 0.441 (n=40), unanswerable-but-answered mean 0.153 (n=20)
```

The 20 unanswerable questions got 20 answers and no abstention. On the 40 answerable ones, the replies contain the gold answer in 85% of the cases (34 of 40), while exact match is 0.075 and token F1 is 0.375: the model answered in a full sentence as instructed, so the string metrics report failure for answers that are right. The inference model's mean entailment of the reply given the paragraph is 0.441 on the answerable questions and 0.153 on the unanswerable ones that were answered anyway: the direction is the one you want, and the gap is smaller than the calibration set suggested because real replies are longer, paraphrase the paragraph and contain several claims.

### Step 4: score the replies four ways

The last program scores the 60 saved replies with the string metrics, the word overlap, the inference model and the small judge, and lists the cases where the cheap metric and the label disagree.

```python
# Score the 60 saved Qwen replies (40 answerable, 20 unanswerable SQuAD v2 questions) with four checks.
import json, re, string, time, numpy as np, torch
from collections import Counter
from transformers import AutoTokenizer, AutoModelForCausalLM
rows = json.load(open("squad_answers.json"))
from sentence_transformers import CrossEncoder
nli = CrossEncoder("cross-encoder/nli-deberta-v3-small", device="cpu")
ent_i = [i for i, n in nli.model.config.id2label.items() if n.lower() == "entailment"][0]
for r, p in zip(rows, nli.predict([(r["context"], r["answer"]) for r in rows], apply_softmax=True)): r["entail"] = float(p[ent_i])
A, U = rows[:40], rows[40:]

def norm(s):
    s = "".join(c for c in s.lower() if c not in set(string.punctuation)); s = re.sub(r"\b(a|an|the)\b", " ", s); return " ".join(s.split())
def f1(ref, ans):
    r, a = norm(ref).split(), norm(ans).split(); c = sum((Counter(r) & Counter(a)).values())
    return 0.0 if c == 0 else 2 * (c / len(a)) * (c / len(r)) / ((c / len(a)) + (c / len(r)))
def contains(ref, ans): return float(all(w in set(norm(ans).split()) for w in norm(ref).split()))
words = lambda s: {w for w in re.findall(r"[a-z0-9]+", s.lower()) if len(w) >= 3}
def auroc(pos, neg): return float(np.mean([(p > n) + 0.5 * (p == n) for p in pos for n in neg]))

best_f1 = [max(f1(g, r["answer"]) for g in r["gold"]) for r in A]
has_gold = [max(contains(g, r["answer"]) for g in r["gold"]) for r in A]
print(f"replies that are exactly the instructed abstention: {sum(r['answer'].strip().rstrip('.').lower() == 'i don' + chr(39) + 't know' for r in rows)} of {len(rows)}")
print(f"mean reply length: {np.mean([len(r['answer'].split()) for r in rows]):.1f} words")
print(f"\nanswerable: exact match {np.mean([max(float(norm(g) == norm(r['answer'])) for g in r['gold']) for r in A]):.3f}  F1 {np.mean(best_f1):.3f}  gold answer inside the reply {np.mean(has_gold):.3f}")
print(f"  replies that contain the gold answer but have F1 below 0.3: {sum(h == 1 and f < 0.3 for h, f in zip(has_gold, best_f1))} of {int(sum(has_gold))}")

# check 1: share of the reply's words found in the context; check 2: NLI entailment (saved by the generation program)
overlap = lambda r: len(words(r["answer"]) & words(r["context"])) / max(1, len(words(r["answer"])))
good = [r for r, h in zip(A, has_gold) if h == 1]                    # answerable and answered correctly
print(f"\nseparating {len(good)} correct answers from the 20 replies to unanswerable questions (AUROC, 0.5 = chance)")
print(f"  word overlap with the context     {auroc([overlap(r) for r in good], [overlap(r) for r in U]):.3f}   means {np.mean([overlap(r) for r in good]):.2f} vs {np.mean([overlap(r) for r in U]):.2f}")
print(f"  NLI entailment (deberta-v3-small) {auroc([r['entail'] for r in good], [r['entail'] for r in U]):.3f}   means {np.mean([r['entail'] for r in good]):.2f} vs {np.mean([r['entail'] for r in U]):.2f}")

# check 3: the same small model asked Yes/No whether the reply is supported by the context
name = "Qwen/Qwen2.5-0.5B-Instruct"
tk, lm = AutoTokenizer.from_pretrained(name), AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
yes_id, no_id = tk.encode("Yes")[0], tk.encode("No")[0]
def p_yes(r):
    msg = [{"role": "system", "content": "You check answers against a context. Reply with Yes or No only."},
           {"role": "user", "content": f"Context: {r['context']}\n\nQuestion: {r['question']}\n\nAnswer: {r['answer']}\n\nIs every statement in the answer supported by the context?"}]
    ids = tk.apply_chat_template(msg, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.no_grad(): lg = lm(**ids).logits[0, -1]
    return float(torch.softmax(lg[[yes_id, no_id]], 0)[0])
t = time.perf_counter(); py = {r["id"]: p_yes(r) for r in good + U}
print(f"  Qwen2.5-0.5B yes/no judge          {auroc([py[r['id']] for r in good], [py[r['id']] for r in U]):.3f}   means {np.mean([py[r['id']] for r in good]):.2f} vs {np.mean([py[r['id']] for r in U]):.2f}   ({time.perf_counter() - t:.0f} s)")

print("\nthree replies to unanswerable questions, with the NLI score:")
for r in sorted(U, key=lambda r: -r["entail"])[:3]:
    print(f"  entail {r['entail']:.2f}  Q: {r['question']}\n             A: {r['answer'][:140]}")
print("\nthree correct replies the token F1 scores below 0.3:")
shown = 0
for r, h, f in zip(A, has_gold, best_f1):
    if h == 1 and f < 0.3 and shown < 3:
        print(f"  F1 {f:.2f}  gold {r['gold'][0]!r}\n           reply: {r['answer'][:120]}"); shown += 1
```

**Output:**

```text
replies that are exactly the instructed abstention: 0 of 60
mean reply length: 13.9 words

answerable: exact match 0.075  F1 0.375  gold answer inside the reply 0.850
  replies that contain the gold answer but have F1 below 0.3: 16 of 34

separating 34 correct answers from the 20 replies to unanswerable questions (AUROC, 0.5 = chance)
  word overlap with the context     0.657   means 0.93 vs 0.86
  NLI entailment (deberta-v3-small) 0.679   means 0.45 vs 0.15
  Qwen2.5-0.5B yes/no judge          0.696   means 0.95 vs 0.85   (87 s)

three replies to unanswerable questions, with the NLI score:
  entail 0.99  Q: What name comes from the English words Normans/Normanz?
             A: The name "Normans/Normanz" comes from the French words Normans/Normanz, plural of Normant, modern French normand, which is itself borrowed f
  entail 0.93  Q: What did Microsoft announce that it would rename OneDrive for Business to?
             A: Microsoft announced that SkyDrive Pro would become OneDrive for Business and that SkyDrive would soon become OneDrive.
  entail 0.88  Q:  What declined when Arab nationalism suffered?
             A: The decline in the popularity and credibility of secular, socialist, and nationalist politics occurred when Arab nationalism suffered.

three correct replies the token F1 scores below 0.3:
  F1 0.17  gold '42'
           reply: Harvard competes in 42 intercollegiate sports NCAA Division I Ivy League.
  F1 0.24  gold 'market'
           reply: Market forces should serve as a brake on wealth concentration, as explained by economist Joseph Stiglitz.
  F1 0.12  gold 'carbohydrates'
           reply: Complement proteins bind to carbohydrates on the surfaces of microbes in order to elicit an immune response.
```

None of the replies is the instructed abstention (0 of 60) and the replies are 13.9 words long on average, so the model followed the one-sentence instruction and ignored the refusal instruction. Of the 40 answerable questions, 34 replies contain the gold answer, and **16 of those 34 have a token F1 below 0.3**: "Harvard competes in 42 intercollegiate sports NCAA Division I Ivy League" has F1 0.17 against the gold "42", and "Complement proteins bind to carbohydrates on the surfaces of microbes ..." has 0.12 against "carbohydrates". F1 punishes a correct sentence for being a sentence, the same failure as the constructed cases of Section 3, now on real output.

The main result is the three AUROC lines. The task is to tell the 34 correct answers from the 20 replies to unanswerable questions, and **no judge does it well**: word overlap 0.657, the inference model 0.679 and the small language model 0.696, against 0.5 for chance and 0.82 to 0.97 on the constructed set of Step 2. The three examples explain why. The replies to unanswerable questions are not inventions: they are sentences copied or paraphrased from the paragraph that do not answer the question. "Microsoft announced that SkyDrive Pro would become OneDrive for Business" is entailed by the paragraph (NLI score 0.93), yet the question asked what OneDrive for Business would be renamed to. SQuAD 2.0's unanswerable questions were written to look answerable, and the 0.5B model answered with the nearest supported sentence.

So a faithfulness check answers a different question from "did the model answer the question". The reply is faithful and irrelevant, and only a relevance judgement, or a comparison with the question's expected answer type, can say so. This is why the golden rule asks for separate axes: a dashboard that showed only faithfulness would score some of these 20 replies at 0.99 and would have no column that says "the question was not answered".

### Step 5: how far can a judge be trusted?

Accuracy is not the right summary of agreement when one class is rare. Cohen's kappa subtracts the agreement you would get by chance from the observed agreement and divides by what is left: $\kappa = (p_o - p_e) / (1 - p_e)$. The program uses constructed counts.

```python
# How far can you trust a judge?  Agreement with human labels, and why accuracy alone misleads.  All counts are CONSTRUCTED.
def stats(tp, fn, fp, tn):                    # rows: human says supported / not supported; columns: judge says supported / not
    n = tp + fn + fp + tn
    acc = (tp + tn) / n
    p_yes_h, p_yes_j = (tp + fn) / n, (tp + fp) / n
    chance = p_yes_h * p_yes_j + (1 - p_yes_h) * (1 - p_yes_j)
    kappa = (acc - chance) / (1 - chance) if chance < 1 else float("nan")
    catch = tn / (tn + fp) if tn + fp else float("nan")           # share of the truly unsupported answers the judge flags
    return acc, chance, kappa, catch

cases = {
    "balanced, judge agrees on 80 of 100":              (40, 5, 15, 40),
    "5% unsupported, judge approves everything":         (95, 0, 5, 0),
    "5% unsupported, judge flags 4 of 5, 9 false alarms": (86, 9, 1, 4),
    "balanced, judge is a coin flip":                   (25, 25, 25, 25),
}
print(f"{'case':<54} {'accuracy':>8} {'by chance':>10} {'kappa':>6} {'unsupported caught':>19}")
for name, c in cases.items():
    a, ch, k, catch = stats(*c)
    print(f"{name:<54} {a:8.3f} {ch:10.3f} {k:6.3f} {catch:19.2f}")
```

**Output:**

```text
case                                                   accuracy  by chance  kappa  unsupported caught
balanced, judge agrees on 80 of 100                       0.800      0.495  0.604                0.73
5% unsupported, judge approves everything                 0.950      0.950  0.000                0.00
5% unsupported, judge flags 4 of 5, 9 false alarms        0.900      0.833  0.401                0.80
balanced, judge is a coin flip                            0.500      0.500  0.000                0.50
```

The second row is the one to remember. If 5% of the answers are unsupported and the judge approves everything, its accuracy is 0.950 and its kappa is 0.000, and it catches none of the answers you wanted it to catch. The third row, with accuracy 0.900, has a kappa of 0.401 and finds 4 of the 5 bad answers at the price of 9 false alarms, which is a far more useful judge although its accuracy is lower. A judge is reported with kappa (or the confusion matrix) and the share of unsupported answers it catches, never accuracy alone.

---

## 6. Going Deeper: What the Literature Says About Judges and Claims

**Atomic claims.** Min et al. (2023, FActScore) break a long generation into atomic facts and score the fraction supported by a knowledge source. The abstract reports that the automatic estimate has an error rate of less than 2% against human scoring and that ChatGPT scored 58% on biographies; the same decomposition is the first step of the RAGAS faithfulness metric (Lesson 14). The cost is in the decomposition itself: how a sentence is split into claims changes the denominator, so two systems are compared only with the same splitter.

**LLM judges and their biases.** Zheng et al. (2023) study strong models as judges of chatbot answers and report that GPT-4 reaches over 80% agreement with human preferences, a level they compare with agreement between humans, and they name three biases: position bias, verbosity bias and self-enhancement bias. Our 0.5B judge is an extreme case of the first (it picks "A" on 12 of 12 pairs), and the remedy used in practice is the one in Step 2: run both orders and treat disagreement as a failure of the judgement, not of the answers. For verbosity, compare answers of similar length or add a length-neutral instruction and check the correlation of scores with length on your own data.

**Rubrics and scales.** G-Eval (Liu et al., 2023) prompts a model with chain-of-thought and a form to fill in, and reports a Spearman correlation of 0.514 with human judgements on summarisation for GPT-4. The same abstract says evaluators based on language models may favour text written by language models, which matters when the judge and the generator are the same family. Fine scales (1 to 10) are noisier than a few anchored levels; a binary or three-level rubric with written examples is easier to calibrate.

**Calibration is a job, not a step.** The loop is: collect 50 to 100 real answers, have two people label them against written guidelines, compute their agreement with kappa (if the humans disagree, the guideline is broken, not the judge), score the judge on the same items, read the disagreements, adjust the prompt, and keep the labelled set as a regression test for the next judge or model version. The set in Step 1 is a toy version of it.

**Faithfulness is not truth.** An answer can be supported by a passage that is wrong or out of date, and an answer can be true and unsupported (the model used its memory). In a RAG product the second is usually the failure you care about, because the user cannot see what the model knew, but if your corpus holds stale documents the first is the one that costs you. Measure them separately: faithfulness against the passages, correctness against a reference written from a current source.

**Abstention.** A system that never abstains has no way of showing that its answers are grounded. Measure it directly: build questions whose answer is not in the corpus (SQuAD 2.0 style, or take an answerable question and remove its passage from the index), and report the abstention rate on them next to the answer rate on answerable questions. The 0 of 20 in Step 3 is a number for one small model and one prompt; a stronger model or a different prompt would score differently, and the check has to be repeated for each.

**Human review is the reference.** Every automatic score above is an approximation to what a careful person would say. Keep a small, regularly refreshed human-reviewed sample, even if it is 30 answers a week; it is the only thing that tells you the judge has drifted.

---

## 7. Hands-On Lab: Score Answers, Calibrate a Judge

**Goal.** By the end you will have found where a string metric and a person disagree, measured a judge against labels, and seen position bias for yourself.

**Setup.** Step 1 is standard-library Python (Run button). Steps 2 to 4 need the libraries of Section 5 and the model downloads.

### Step 1: add cases to the string-metric table

Add three pairs of your own to the `cases` list of Section 4: a correct answer in different words, a wrong answer with the same words as the reference, and a numeric answer written in words. Before running, **predict** which of the four metrics get each one right.

### Change one thing and predict

Change the containment check so that it compares token sets (as the SQuAD analysis program does) instead of substrings. What happens to the `no` case, and does the overall agreement change?

<details>
<summary>Answer</summary>

With a token-set test, `no` is no longer found inside `not`, so the answer "It is not allowed." gets containment 0 and now disagrees with the human label (it is right). The agreement of containment falls from 6 of 8 to 5 of 8. The earlier number was partly an accident of a substring match. Checks that look right on a small set often hide a bug like this, which is why you read the individual rows and not only the agreement count.
</details>

### Step 2: extend the labelled set

Add four pairs to `judge_set.py`, including one answer that is true in the real world but not in the context. Re-run the calibration. Which judge is fooled by the true-but-unsupported answer, and which is not? Report AUROC before and after.

### Step 3: break the pairwise judge

Run the pairwise test with a different instruction ("Which answer is wrong?") and with the options labelled 1 and 2 instead of A and B. Does the position bias change, and does the model pick the supported answer more often?

### Step 4: change the prompt, count the abstentions

In `squad_generation.py` change the system prompt so that it offers a different refusal wording, or shorten it to "Answer from the context. If the answer is not there, say so." Count the abstentions on the 20 unanswerable questions and the answerable questions the model now refuses. Is there a prompt that trades one for the other?

### Stretch

Use the inference model at the claim level: split each reply into sentences and score each sentence separately, then take the minimum over the sentences as the answer's score. Does the AUROC of Step 4 improve? No solution is given.

### What you should have noticed

String metrics punish a correct answer for being phrased differently and reward a wrong one for sharing words. A small judge asked a pointwise question can be a usable instrument and the same model asked to choose between two answers is not. Accuracy hides a judge that approves everything, and kappa shows it. A system that has never been shown to abstain will answer every question, including the ones with no answer.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Faithfulness is 0.96 and users say the answers are useless.</b></summary>

**Situation.** The dashboard shows high faithfulness and a stream of complaints that the assistant "never answers".

**Question.** What do you check?

**Answer.** The refusal rate and the number of claims per answer. A judge that scores claims supported over claims gives a perfect score to an answer with no claims in it ("I could not find that"). Plot faithfulness together with the answer rate (the share of questions that got a substantive answer) and with correctness on questions that have an answer. A pass: faithfulness high and the refusal rate on answerable questions low. A fail: faithfulness high because refusals dominate; fix retrieval or the prompt, not the judge.
</details>

<details>
<summary><b>Checkpoint 2: The judge model was upgraded and every score moved.</b></summary>

**Situation.** After a vendor updates the judge model, average faithfulness rises by 0.06 on the same answers.

**Question.** How do you tell whether the system improved?

**Answer.** It did not, as far as these numbers go: the instrument changed. Re-run the old judge version if you can, or score the labelled calibration set with the new judge and compare its agreement (kappa) with the old judge's. Freeze the judge model and prompt as part of the evaluation, record its identifier in every report, and re-calibrate on the labelled set before accepting a new one.
</details>

<details>
<summary><b>Checkpoint 3: The pairwise judge prefers the second answer 80% of the time.</b></summary>

**Situation.** A comparison of two prompts with a pairwise judge says prompt B wins 80% of the time. B is always shown second.

**Question.** What do you check, and what is a pass?

**Answer.** Swap the order and re-run (Step 2 shows a judge that always picks the first slot). If B still wins about 80% of the time in both orders, the preference is real. If the winner follows the slot, the judge is measuring position. Report the results of both orders, count disagreements between the orders as ties, and compare the win rate with a paired interval as in Lesson 12.
</details>

---

## Key takeaways

- **Why more than one quality number?** Faithfulness, relevance, correctness and abstention fail independently; a model that always refuses is perfectly faithful and useless.
- **Can string metrics score a RAG answer?** Only as a cheap screen: on 8 constructed pairs exact match agreed with the label on 4 and F1 at 0.5 on 3, and on 40 real replies the gold answer was inside the reply in 34 while exact match was 0.075 and F1 0.375.
- **How is claim-level faithfulness computed?** Split the answer into claims, judge each against the passages, and divide the supported claims by the claims; an answer with no claims has no score, not a perfect one.
- **Which judge worked?** On 24 labelled answers word overlap had an AUROC of 0.819, the NLI model 0.951 and the 0.5B model's pointwise Yes/No probability 0.972, on an easy set with the threshold chosen on the same data.
- **What is position bias?** A judge that follows the slot, not the content: the 0.5B model chose the first-shown answer in all 24 pairwise trials (12 pairs in each order), so every pairwise judgement runs in both orders.
- **Why kappa and not accuracy?** With 5% bad answers a judge that approves everything has accuracy 0.950 and kappa 0.000, and catches none of them.
- **Does a RAG generator abstain, and can a faithfulness judge see when it should have?** Not by default: Qwen2.5-0.5B answered 20 of 20 unanswerable questions, and because its replies were supported-but-irrelevant sentences, every judge separated them from correct answers poorly (AUROC 0.657 to 0.696).
- **What stays with humans?** Writing the guidelines, labelling the calibration set and re-checking the judge after every change of judge model or prompt.

## Glossary: terms in one line

- **faithfulness (groundedness)**: the share of an answer's claims that the retrieved passages support.
- **answer relevance**: how directly the answer addresses the question.
- **correctness**: agreement of the answer with a reference answer written by a person.
- **atomic claim**: one checkable statement obtained by splitting an answer.
- **exact match, token F1, ROUGE-L**: string metrics that compare an answer with a reference by identity, shared tokens and longest common subsequence.
- **natural-language inference (NLI)**: classifying whether a premise entails, contradicts or is neutral to a hypothesis.
- **AUROC**: the chance that a random positive scores above a random negative; 0.5 is chance.
- **Cohen's kappa**: agreement between two raters corrected for the agreement expected by chance.
- **position bias**: a judge's tendency to prefer an answer because of where it is shown.
- **abstention**: declining to answer because the context does not contain the answer.

---

## Further Reading & Sources

All of these were opened for this lesson.

- [FActScore: Fine-grained Atomic Evaluation of Factual Precision in Long Form Text Generation (Min et al., 2023)](https://arxiv.org/abs/2305.14251) - atomic facts, the error rate of the estimator, the 58% figure.
- [Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena (Zheng et al., 2023)](https://arxiv.org/abs/2306.05685) - position, verbosity and self-enhancement bias; agreement with humans.
- [G-Eval: NLG Evaluation using GPT-4 with Better Human Alignment (Liu et al., 2023)](https://arxiv.org/abs/2303.16634) - chain-of-thought form filling; the 0.514 Spearman correlation; bias toward model-written text.
- [Ragas: Automated Evaluation of Retrieval Augmented Generation (Es et al., 2023)](https://arxiv.org/abs/2309.15217) - reference-free evaluation of retrieval, faithfulness and generation.
- [Know What You Don't Know: Unanswerable Questions for SQuAD (Rajpurkar, Jia and Liang, 2018)](https://arxiv.org/abs/1806.03822) - the unanswerable questions used in Step 3.
- [rajpurkar/squad_v2 on Hugging Face](https://huggingface.co/datasets/rajpurkar/squad_v2) - the data, CC BY-SA 4.0.
- [cross-encoder/nli-deberta-v3-small](https://huggingface.co/cross-encoder/nli-deberta-v3-small) and [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the two models used.
- [Lesson 12: Evaluating retrieval quality](../12-evaluating-retrieval-quality/README.md) and [Lesson 14: RAGAS and evaluation frameworks](../14-ragas-and-evaluation-frameworks/README.md).

---

## Next

Continue to **[14-ragas-and-evaluation-frameworks](../14-ragas-and-evaluation-frameworks/README.md)** to see how a framework packages these checks, what it counts and what each metric costs.
