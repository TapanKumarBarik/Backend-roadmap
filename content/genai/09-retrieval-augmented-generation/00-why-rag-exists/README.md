# Why RAG Exists

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Retrieval-Augmented Generation:**
> **Keep the knowledge that changes, belongs to someone, or must be traceable outside the model, and look it up at question time.** Weights are good at language, format and general knowledge. They are a poor place for a fact that was edited last week, a document only one customer may read, or a number someone will ask you to prove. Retrieval-augmented generation (RAG) puts those facts in an index you can update, filter and delete from, and puts the retrieved text in the prompt. It does not make the model correct. It changes where the facts come from, so that a wrong answer can be traced to a document you can fix.

---

After this lesson you can say what problem RAG solves and what it does not, tell the two memories of a RAG system apart (the weights and the index), compute what it costs to answer a question by putting a whole knowledge base in the prompt against retrieving four chunks, read the 2020 paper that named the idea and check its two formulas on numbers, and run a 0.5B-parameter model on a made-up company's documents with and without retrieval to see the difference in your own terminal. Every document, product and price in the lesson is **constructed**. The company, "Brindle Cloud", does not exist, which is the point: a model cannot have seen its facts, so any right answer has to come from the text we hand it.

## Video workshop · Can Maya return her headphones?

Maya received her standard headphones 18 days ago and opened the box. She wants to return them because she changed her mind. A support bot points to a real sentence in Northstar’s handbook and says she has 30 days. **Which word did the bot miss?**

In this fictional July case, treat delivery as day zero. The time limit includes the last day. The exercise measures time since delivery, regardless of when Maya opened the box.

| Card | Policy evidence | When it applies |
| --- | --- | --- |
| A | 30 days from delivery | Unopened standard headphones, change of mind |
| B | 14 days from delivery | Opened standard headphones, change of mind |
| C | Issue a refund within five business days of approval | Refund timing after approval |

Try **Run the case** above. The search words control retrieval. The verified condition and elapsed days determine whether a returned passage applies. The writer uses a local template, so you can inspect every step without a model or an API key.

| Pause at | Change one thing | What should happen? |
| --- | --- | --- |
| 04:08 | In **Paper**, move the weight of A to 100%. | Both formulas on [page 3 of the paper](https://arxiv.org/pdf/2005.11401#page=3) now use only A. The numbers here are illustrative. |
| 18:54 | In **Words**, enable substring matching. | The letters “opened” appear inside “unopened”. Both cards match even though their conditions are opposites. |
| 27:23 | In **Fusion**, remove B from both ranked lists. | The combined list cannot recover a missing candidate. |
| 44:34 | In **Run the case**, compare days 14 and 15. | The decision changes. The citation stays B. |
| 48:49 | Search for `refund` alone. Then enable the timing question. | C can support a statement about issue timing. It cannot establish the return window. |
| 57:22 | In **Trace**, switch from a cutoff to a wrong citation. | Check whether B disappeared before writing or survived until the final citation. |
| 1:03:49 | In **Latency**, halve search from 30 ms to 15 ms. | The first token arrives 15 ms sooner in an 800 ms example. |

<details>
<summary>What should Maya hear on day 18?</summary>

“Your opened headphones are outside the 14-day change-of-mind window [B].” If she also asks about timing, add “Northstar issues an approved refund within five business days after approval [C].” The evidence says nothing about a bank posting date. A different reason, such as a fault, needs a different policy check.

</details>

<details>
<summary>When should the system ask a question instead of declining to answer?</summary>

If the condition is unknown, ask whether Maya opened the headphones. If the condition is verified but card B is missing, say the applicable window could not be verified. Neither situation justifies substituting the unopened policy.

</details>

Download **Python code** above and run the following commands with Python 3.9 or newer. The last command checks eleven cases and prints their traces.

```bash
python rag.py --days 14 --timing
python rag.py --query refund
python rag.py --remove
python rag.py --condition unknown
python rag.py --json
```

The **offline labs** include all 16 activities, the guide, code, captions and transcript. The video streams separately. The rest of this lesson uses a different fictional company, **Brindle Cloud**, to study knowledge updates and try a local language model.

---

## 1. The question this lesson answers

A language model answers from what it absorbed in training. Ask it about your refund policy, your error codes or last month's price change and it will answer anyway, fluently, from patterns in text that was not about your company. The question for this track is: **when the facts a system needs are private, recent, changing, per-user or must be cited, where should they live, and what is the smallest machinery that puts them in front of the model at the moment it answers?**

The answer has three parts, and the lesson takes them in turn. First, why the obvious alternatives (train the facts in, or paste everything into the prompt) fail on cost, on freshness or on access control. Second, what RAG is as an architecture: an index outside the model, a retrieval step that reads it, and a prompt that carries the result. Third, what it still gets wrong, because a model that is handed the right paragraph can still ignore it, and a retriever can hand over the wrong one.

---

## 2. Visual Mental Models: Two Memories

### What RAG separates

```mermaid
flowchart TD
    Q["Question"] --> R["Retrieval step: search the index"]
    Q --> G["Generator: the frozen model"]
    I["Index: documents, vectors, metadata"] -- "top-k passages" --> R
    R -- "passages in the prompt" --> G
    G --> A["Answer, with the passages it was given"]
```

The generator keeps what pretraining gave it: grammar, reasoning habits, general knowledge, the format of an answer. The index holds everything you want to be able to change without training. Lewis et al. (2020), the paper that named the method, call these **parametric memory** (the weights) and **non-parametric memory** (a dense index of Wikipedia in their case). The practical difference is what you can do to each. A document in an index can be inserted, replaced, deleted, tagged with an owner and shown to a user. A fact inside the weights can be changed only by training again, and you cannot point at it.

### Choosing where a fact should live

```mermaid
flowchart TD
    F["A fact the system needs"] --> C{"Does it change, or is it per user?"}
    C -- "yes" --> X["Index, retrieved per question"]
    C -- "no" --> S{"Is it about behaviour or format?"}
    S -- "yes" --> W["Weights: fine-tune or prompt"]
    S -- "no" --> L{"Small enough to paste every time?"}
    L -- "yes" --> P["Prompt: long context"]
    L -- "no" --> X
```

Read the chart as a series of cheap tests. A fact that changes or belongs to one user goes to an index, because the other two places cannot honour an edit or a permission. A fact about how to answer (tone, a JSON shape, a house style) is a behaviour, and behaviour is what fine-tuning is good at, as Track 04 showed. What is left is stable knowledge; if it is small enough to paste every time, paste it, and if it is not, index it. Notice that the chart sends most business knowledge to the index. That is why this track exists.

The three placements are not exclusive. A production assistant often has all three: a fine-tuned or well-prompted model for tone, a retrieved set of passages for facts, and a short system prompt for rules. The chart decides where *each fact* lives, not where the whole system lives.

---

## 3. Worked Example: The Refund Window Changes

> [!NOTE]
> **A constructed scenario, not a real incident.** Brindle Cloud is made up, and so are its policy, its prices and the date. The made-up price used for the arithmetic is 1.00 per million input tokens, 3.00 per million output tokens and 0.10 per million tokens embedded once. They are round numbers chosen to make the ratios visible, not any provider's price list.

**Setup.** On 2026-03-01 Brindle Cloud changes its refund window from 30 days to 14 days. Support wants an assistant that answers "how long do I have to ask for a refund?" correctly the day after. Two documents exist: `refunds_archive.md` (30 days, now archived) and `refunds.md` (14 days, effective 2026-03-01).

**Path A: put the fact in the weights.** The policy would have to be trained in, because a made-up company is in no model's pretraining data. Once it is, the weights hold the 30-day rule, and changing them means building a training set that states the new rule, training, evaluating that the new rule is used and the old one is not, and deploying. Until then the old number keeps being given. And if one customer's private contract is trained in, it cannot be taken out for that customer alone.

**Path B: retrieve.** Replace one document in the index (an upsert of `refunds.md` and a delete of `refunds_archive.md`). The next question that retrieves it sees "14 days". There is no training step. The edit is visible and reversible, and the answer can show the passage it came from.

**Path C: paste the whole knowledge base.** Suppose the knowledge base is 2,000,000 tokens (constructed, about 1,500 pages). Per question, that prompt is 2,000,040 tokens (the knowledge base plus 40 tokens of question and instructions). At the made-up price the input alone costs 2.00 per question. Retrieving four chunks of 300 tokens makes a prompt of 1,240 tokens that costs about 0.0012 for input plus 0.00045 for a 150-token answer, 0.00169 in all. The first is **1,184 times** the second (Program 1 below prints it). Also, as of this writing the prompt would not fit in most context windows. Qwen2.5-0.5B, used below, accepts 32,768 tokens at most, so it fits 1.6% of such a knowledge base.

**Where it goes wrong, and the fix.** The flaw in Path B is subtle. If the index still holds *both* documents, a search for "refund window" can rank the archived one first, and the model, handed the old text, will repeat it: the experiment in Section 5 measures exactly that. Retrieval moves the problem from "the model is stale" to "the index is stale", and the fix is to treat the index as a database: documents carry a status and a version, deletes are real, and the retrieval step filters on status before it ranks. Lesson 02 builds that machinery.

---

## 4. Runnable Python Example: Cost, Updates and the Paper's Two Formulas

All three programs use only the standard library, so the Run button works. The prices are the made-up ones from the worked example.

### Program 1: what one question costs

```python
# What does one question cost when the whole knowledge base goes into the prompt,
# against retrieving a few chunks? The price is a MADE-UP round number (1.00 per million input tokens).
PRICE_IN = 1.00      # made-up currency units per million input tokens
PRICE_OUT = 3.00     # made-up currency units per million output tokens
PRICE_EMBED = 0.10   # made-up, per million tokens embedded once

def per_query(prompt_tokens, answer_tokens=150):
    return (prompt_tokens * PRICE_IN + answer_tokens * PRICE_OUT) / 1e6

corpus = 2_000_000      # tokens in the knowledge base (constructed)
question = 40           # tokens of the question and the instructions
retrieved = 4 * 300     # four chunks of 300 tokens

stuff = per_query(corpus + question)
rag = per_query(retrieved + question)
print(f"stuff everything : {corpus + question:>9,} prompt tokens -> {stuff:.4f} per question")
print(f"retrieve 4 chunks: {retrieved + question:>9,} prompt tokens -> {rag:.6f} per question")
print(f"ratio            : {stuff / rag:,.0f} to 1")

# One-off cost of building the index, and when it pays for itself against stuffing
index_once = corpus * PRICE_EMBED / 1e6
saving = stuff - rag
print(f"\nembedding the corpus once costs {index_once:.2f}; each question then saves {saving:.4f}")
print(f"break-even after {index_once / saving:.2f} questions")

# What if the model's context window is smaller than the corpus?
for window in (8_000, 32_768, 128_000, 1_000_000, 2_048_000):
    print(f"window {window:>9,} tokens: corpus of {corpus:,} fits = {corpus + question <= window}")

# Prompt caching changes the arithmetic but not the shape: assume cached input tokens cost 10% (made-up)
for hit in (0.0, 0.5, 0.9, 0.99):
    cost = (corpus * (hit * 0.1 + (1 - hit)) * PRICE_IN + question * PRICE_IN + 150 * PRICE_OUT) / 1e6
    print(f"cache hit rate {hit:4.0%}: stuffing costs {cost:.4f} per question ({cost / rag:,.1f}x the retrieval cost)")
```

**Output:**

```text
stuff everything : 2,000,040 prompt tokens -> 2.0005 per question
retrieve 4 chunks:     1,240 prompt tokens -> 0.001690 per question
ratio            : 1,184 to 1

embedding the corpus once costs 0.20; each question then saves 1.9988
break-even after 0.10 questions
window     8,000 tokens: corpus of 2,000,000 fits = False
window    32,768 tokens: corpus of 2,000,000 fits = False
window   128,000 tokens: corpus of 2,000,000 fits = False
window 1,000,000 tokens: corpus of 2,000,000 fits = False
window 2,048,000 tokens: corpus of 2,000,000 fits = True
cache hit rate   0%: stuffing costs 2.0005 per question (1,183.7x the retrieval cost)
cache hit rate  50%: stuffing costs 1.1005 per question (651.2x the retrieval cost)
cache hit rate  90%: stuffing costs 0.3805 per question (225.1x the retrieval cost)
cache hit rate  99%: stuffing costs 0.2185 per question (129.3x the retrieval cost)
```

The first block is the ratio: it is large because the two prompts differ by a factor of 1,613 in length (2,000,040 against 1,240) and the price is linear in prompt tokens. The break-even line says that building the index costs less than a tenth of one stuffed question, so the index pays for itself almost at once on this constructed size. The window loop shows the other limit: until the window is at least as large as the corpus the question does not arise, and it can only be answered with retrieval or with some other way to cut the corpus down. The caching loop is a caution against the argument "caching makes stuffing free". At a made-up 10% price for cached tokens and a 99% hit rate, stuffing is still 129 times the retrieval cost, and a hit rate of 99% needs the corpus to stay byte-identical at the front of the prompt between questions, which an edited corpus does not.

### Program 2: the weights stay put, the index can change

```python
# Parametric against non-parametric memory, with a toy reader.
# "Weights" are a dict that was frozen at training time. The index is a list we can edit.
import re, math
from collections import Counter

def words(t): return re.findall(r"[a-z0-9]+", t.lower())

frozen_weights = {"refund window": "30 days"}          # what the model "learned" before 2026-03-01

class Index:
    def __init__(self): self.docs = {}                 # doc_id -> (text, set of tenants)
    def upsert(self, doc_id, text, tenants): self.docs[doc_id] = (text, set(tenants))
    def delete(self, doc_id): self.docs.pop(doc_id, None)
    def search(self, query, tenant, k=1):
        q = Counter(words(query)); scored = []
        for doc_id, (text, tenants) in self.docs.items():
            if tenant not in tenants: continue         # the access check happens BEFORE ranking
            d = Counter(words(text))
            overlap = sum(min(q[w], d[w]) for w in q)
            scored.append((overlap / math.sqrt(len(words(text))), doc_id, text))
        return sorted(scored, reverse=True)[:k]

def answer(index, query, tenant):
    hits = index.search(query, tenant)
    return hits[0][2].split(".")[0] if hits else "I don't know."

idx = Index()
idx.upsert("refunds-old", "A customer may ask for a refund within 30 days of the first payment.", {"acme", "globex"})
q = "refund window in days"
print("weights still say        :", frozen_weights["refund window"])
print("index, before the change :", answer(idx, q, "acme"))

idx.upsert("refunds-new", "A customer may ask for a refund within 14 days of the first payment.", {"acme", "globex"})
idx.delete("refunds-old")
print("index, after the change  :", answer(idx, q, "acme"), "  (one upsert and one delete, no training)")

idx.upsert("acme-contract", "Acme has a private refund window of 45 days.", {"acme"})
print("acme asks                :", answer(idx, "private refund window", "acme"))
print("globex asks              :", answer(idx, "private refund window", "globex"), "  (the Acme document is never ranked for Globex)")
idx.delete("acme-contract")
print("after deleting the doc   :", answer(idx, "private refund window", "acme"))
```

**Output:**

```text
weights still say        : 30 days
index, before the change : A customer may ask for a refund within 30 days of the first payment
index, after the change  : A customer may ask for a refund within 14 days of the first payment   (one upsert and one delete, no training)
acme asks                : Acme has a private refund window of 45 days
globex asks              : A customer may ask for a refund within 14 days of the first payment   (the Acme document is never ranked for Globex)
after deleting the doc   : A customer may ask for a refund within 14 days of the first payment
```

The "weights" line never moves; the index answer changes the moment two calls are made. The detail that matters for security is in `search`: the tenant check runs *before* ranking, so a document a user may not read cannot appear in their results, whatever its score. Filtering after ranking can leak or starve results, which Lesson 05 measures. The "reader" here is a toy that copies the first sentence of the best document; it stands in for the model only to keep the program short.

### Program 3: the two formulas of the paper, on constructed numbers

```python
# The two formulas of Lewis et al. (2020), Section 2.1, on constructed numbers.
# Three retrieved documents with retriever scores; the generator answers "fourteen days" in 2 steps.
import math
scores = {"d1": 3.0, "d2": 2.0, "d3": 0.5}
Z = sum(math.exp(s) for s in scores.values())
p_z = {d: math.exp(s) / Z for d, s in scores.items()}            # p_eta(z | x), softmax over the top-k
print("p(z|x):", {d: round(p, 3) for d, p in p_z.items()}, " sum =", round(sum(p_z.values()), 3))

# p_theta(y_i | x, z, y_<i) for the answer tokens ("14", "days") given each document (CONSTRUCTED)
p_tok = {"d1": [0.90, 0.95], "d2": [0.20, 0.90], "d3": [0.05, 0.50]}

seq = sum(p_z[d] * math.prod(p_tok[d]) for d in scores)           # RAG-Sequence: one document explains the whole answer
tok = math.prod(sum(p_z[d] * p_tok[d][i] for d in scores) for i in range(2))   # RAG-Token: documents mix at every step
print(f"RAG-Sequence p(y|x) = sum_z p(z|x) * prod_i p(y_i|x,z,y_<i) = {seq:.4f}")
print(f"RAG-Token    p(y|x) = prod_i sum_z p(z|x) * p(y_i|x,z,y_<i) = {tok:.4f}")
print("the two differ because Sequence multiplies inside each document first, Token sums across documents first")
```

**Output:**

```text
p(z|x): {'d1': 0.69, 'd2': 0.254, 'd3': 0.057}  sum = 1.0
RAG-Sequence p(y|x) = sum_z p(z|x) * prod_i p(y_i|x,z,y_<i) = 0.6368
RAG-Token    p(y|x) = prod_i sum_z p(z|x) * p(y_i|x,z,y_<i) = 0.6148
the two differ because Sequence multiplies inside each document first, Token sums across documents first
```

The paper treats the retrieved document `z` as a hidden variable and sums it out. **RAG-Sequence** lets one document account for the whole answer: for each document multiply the generator's token probabilities, weight by the retriever's probability of that document, and add. **RAG-Token** lets different documents account for different tokens: at each position, average the token probability over documents, then multiply the positions. The p(z|x) numbers come from a softmax over made-up retriever scores, and the per-token probabilities are made up as well; what the program checks is the arithmetic of the two formulas, which give 0.6368 and 0.6148 on the same inputs. The systems built in this track use neither formula: they do the common practical simplification of putting the top-k passages into one prompt and letting the model attend to all of them. It is a different thing from either marginalisation, and the paper does not describe it.

---

## 5. Practical CLI Workflows: A Small Model With and Without Its Documents

These runs were made on this machine on 2026-12-26 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1. The generator is `Qwen/Qwen2.5-0.5B-Instruct`, greedy decoding, at most 40 new tokens, with the system message "Answer in one short sentence." A 0.5B model is far weaker than a hosted model. Treat the failures below as what a small model does, and the pattern (right text in, right answer out, with exceptions) as the point. The corpus is the 14 constructed Brindle Cloud documents of Lesson 01, where they are listed in full (including an archived refund policy and a never-published draft). They need `torch` and `transformers`, so these are plain blocks.

### Step 1: what the model actually is

A context window and a memory bill are properties you can read from the model's own `config.json`. This program reads the local copy and computes how large the key-value cache is per token for this model, since that is the cost of every token you put in a prompt.

```python
import json, glob, os
cfg = json.load(open(glob.glob(os.path.expanduser("~/.cache/huggingface/hub/models--Qwen--Qwen2.5-0.5B-Instruct/snapshots/*/config.json"))[0]))
layers, hidden, heads, kv = cfg["num_hidden_layers"], cfg["hidden_size"], cfg["num_attention_heads"], cfg["num_key_value_heads"]
head_dim = hidden // heads
print({k: cfg[k] for k in ("num_hidden_layers", "hidden_size", "num_attention_heads", "num_key_value_heads", "max_position_embeddings", "torch_dtype")})
per_token = 2 * layers * kv * head_dim * 2             # K and V, every layer, 2 bytes per bfloat16 number
print(f"head_dim = {hidden}/{heads} = {head_dim}; KV cache per token = 2 * {layers} * {kv} * {head_dim} * 2 bytes = {per_token:,} bytes")
for n in (1_000, cfg["max_position_embeddings"], 2_000_000):
    print(f"{n:>9,} tokens of context -> {n * per_token / 2**20:>10,.0f} MiB of KV cache")
```

**Output:**

```text
{'num_hidden_layers': 24, 'hidden_size': 896, 'num_attention_heads': 14, 'num_key_value_heads': 2, 'max_position_embeddings': 32768, 'torch_dtype': 'bfloat16'}
head_dim = 896/14 = 64; KV cache per token = 2 * 24 * 2 * 64 * 2 bytes = 12,288 bytes
    1,000 tokens of context ->         12 MiB of KV cache
   32,768 tokens of context ->        384 MiB of KV cache
2,000,000 tokens of context ->     23,438 MiB of KV cache
```

The model accepts at most 32,768 positions, which at 12,288 bytes of cache per token is 384 MiB. The cache for a 2,000,000-token prompt would be 23,438 MiB (22.9 GiB), for this tiny model, before counting the weights, and the model could not take such a prompt anyway. The model uses grouped-query attention (2 key-value heads for 14 query heads), which is why the figure is as small as it is; a model that cached all 14 heads would need seven times as much, and a larger model has more layers and wider heads. The point is not these exact bytes but the shape: every token of a prompt is a permanent line item in memory for as long as the request runs, so a prompt that carries the whole knowledge base pays for it on every question.

### Step 2: closed book against open book

Save the wrapper as `gen.py`. It is the one place the model is loaded, so every block below and in the next lessons uses the same prompt and the same decoding.

```python
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_num_threads(8)
_tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
_lm = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct", dtype=torch.float32).eval()
SYSTEM = "Answer in one short sentence."
RULE = "Answer the question using only the context. If the context does not contain the answer, say \"I don't know\"."
def build(question, context=None):
    user = question if not context else RULE + "\n\nContext:\n" + context + "\n\nQuestion: " + question
    return [{"role": "system", "content": SYSTEM}, {"role": "user", "content": user}]
def ask(question, context=None, max_new=40):               # returns the answer text and the number of prompt tokens
    ids = _tok.apply_chat_template(build(question, context), add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.no_grad():
        out = _lm.generate(**ids, max_new_tokens=max_new, do_sample=False)
    n = ids["input_ids"].shape[1]
    return _tok.decode(out[0, n:], skip_special_tokens=True).strip().replace("\n", " "), n
def ntok(text): return len(_tok(text)["input_ids"])
```

For each of 16 questions about the Brindle documents the program asks the model twice: once with the question alone ("closed book") and once with the one document that holds the answer, preceded by the instruction "Answer the question using only the context. If the context does not contain the answer, say I don't know." ("open book", using the gold document, which a perfect retriever would return). An answer counts as right if it contains an accepted string from the table (for example "14 days", "25 percent" or "25%"). That grader is crude, and I read the answers as well.

```python
from brindle import DOCS, QA, graded          # the constructed corpus and 16 questions of Lesson 01
from gen import ask                           # the wrapper above

closed = opened = 0
for question, gold_doc, accepted in QA:
    a0, n0 = ask(question)                    # question alone
    a1, n1 = ask(question, DOCS[gold_doc])    # the gold document in the prompt
    closed += graded(a0, accepted); opened += graded(a1, accepted)
    print(f"{int(graded(a0, accepted))} {int(graded(a1, accepted))} | {question[:44]:<44} | {a0[:48]:<48} | {a1[:60]}")
print(f"closed book {closed} of {len(QA)}, open book {opened} of {len(QA)}")
```

**Output:**

```text
0 1 | How long do I have to ask for a refund?      | The exact timeframe can vary depending on the te | You have 14 days to ask for a refund.
0 0 | What does it cost to cancel an Enterprise SK | The cost to cancel an Enterprise SKU-ENT-2026 co | It costs 10% of the remaining annual fee to cancel an Enterp
0 1 | What does it cost to cancel SKU-ENT-2025 ear | The cost of canceling SKU-ENT-2025 early depends | It costs 10% of the remaining annual fee to cancel SKU-ENT-2
0 1 | What does error ERR_4092 mean?               | The error code 4092 typically indicates an issue | The error code ERR_4092 indicates that the rate limit was ex
0 1 | What does error ERR_4029 mean?               | The error code 4029 typically indicates an issue | The error message ERR_4029 indicates that the request signat
0 0 | What service credit do I get if uptime was 9 | You would receive a free credit card for being o | I don't know.
0 1 | How many requests per minute does the Pro pl | The Pro plan allows 10,000 requests per minute.  | The Pro plan allows 600 requests per minute.
0 1 | How long are request logs kept?              | Request logs are typically kept for 30 days by d | The request logs are kept for 90 days.
0 1 | How fast is the first response for a severit | The first response time for a severity 1 inciden | The first response for a severity 1 incident on Enterprise i
0 1 | Which plans can use SAML single sign-on?     | SAML (Security Assertion Markup Language) suppor | Enterprise plans can use SAML single sign-on.
1 1 | How many times is a failed webhook retried?  | Webhooks are typically retried up to 5 times bef | A failed webhook is retried 5 times.
0 0 | Can I change my data region after creating t | Yes, you can change your data region once you cr | Yes, you can change your data region after creating the acco
0 1 | When is the sandbox reset?                   | The exact date of the sandbox reset can vary, bu | The sandbox is reset every Sunday at 00:00 UTC.
0 1 | How long does Enterprise setup take?         | Enterprise typically takes several weeks to set  | Enterprise setup takes 5 business days.
0 1 | What is the late payment interest?           | Late payment interest is a fee charged by banks  | The late payment interest is 1.5 percent per month.
0 1 | How many days are database backups kept?     | Database backups are typically kept for 30 to 90 | Database backups are kept for 35 days.
closed book 1 of 16, open book 13 of 16
```

Without documents the model answered **1 of 16** by the grader, and that one is luck: asked how many times a webhook is retried it wrote "typically retried up to 5 times", and the invented company's number happens to be 5. Reading the other closed-book answers is more instructive than counting them. They are fluent and specific and wrong: "The Pro plan allows 10,000 requests per minute" (the constructed number is 600), "Request logs are typically kept for 30 days", "SAML ... supports multiple authentication" (no answer), "you would receive a free credit card for being online continuously". Nothing in them signals that the model has no information.

With the one right document in the prompt it answered **13 of 16**. The three misses are all *reading* errors, and the information was in the prompt each time. For the SKU-ENT-2026 question it wrote "10% of the remaining annual fee", taking the number from the SKU-ENT-2025 line two lines below; for the uptime question it said "I don't know" because answering needs a comparison of 99.5 with two ranges; and for the region question it answered "Yes, you can change your data region" when the document says the region "cannot be changed afterwards". A larger model would likely do better on these, and that is a statement about model size, not something measured here. The grader is also crude in one direction I noticed: the SKU-ENT-2025 answer "10%" is right and counted right only because "10%" is on the accepted list.

### Step 3: the index holds a stale document

The refund question again, this time with a refund document in the prompt that is the archived one, the current one, or both in either order.

```python
q = "How long do I have to ask for a refund?"
cases = {"current only": DOCS["refunds.md"], "archived only": DOCS["refunds_archive.md"],
         "archived first, then current": DOCS["refunds_archive.md"] + "\n\n" + DOCS["refunds.md"],
         "current first, then archived": DOCS["refunds.md"] + "\n\n" + DOCS["refunds_archive.md"]}
for name, ctx in cases.items():
    print(f"{name:<30} -> {ask(q, ctx)[0]}")
```

**Output:**

```text
current only                   -> You have 14 days to ask for a refund.
archived only                  -> You have 30 days to ask for a refund.
archived first, then current   -> You have 14 days to ask for a refund.
current first, then archived   -> You have 14 days to ask for a refund.
```

The model repeats whatever it is given. With only the archived document it answers 30 days, in exactly the same confident tone as the right answer. When both are present it answered 14 in both orders, but that is four runs of one question on one small model, and it would be a mistake to read it as "the model resolves conflicts". Nothing in the prompt told it which document was in force; it happened to prefer the one that mentions the effective date. The reliable fix is not to put both in the prompt at all. In Lesson 01 the retriever, a real embedding model, ranks the archived refund document *above* the current one for this very question, which is how a stale document reaches the prompt.

### Step 4: where the right passage sits

The other way to avoid retrieval is to paste every document. Lesson 01's corpus is only about a thousand tokens, small enough to do that, so here is what a small model does with the needle (the gold document) first, in the middle or last among the 11 other current documents (the archived and draft documents are left out). The order of the other documents is a shuffle seeded by the length of the question, the same for every position.

```python
import random
names = [n for n in DOCS if n not in ("refunds_archive.md", "billing_v1_DRAFT.md")]
for pos in ("first", "middle", "last"):
    right = 0
    for q, gold, accepted in QA:
        others = [n for n in names if n != gold]
        random.Random(len(q)).shuffle(others)
        k = {"first": 0, "middle": len(others) // 2, "last": len(others)}[pos]
        order = others[:k] + [gold] + others[k:]
        answer, prompt_tokens = ask(q, "\n\n".join(DOCS[n] for n in order))
        right += graded(answer, accepted)
    print(f"gold document {pos:<6}: {right} of {len(QA)} right, prompt of {prompt_tokens} tokens")
```

**Output:**

```text
gold document first : 13 of 16 right, prompt of 985 tokens
gold document middle: 12 of 16 right, prompt of 985 tokens
gold document last  : 14 of 16 right, prompt of 985 tokens
```

The three numbers, 13, 12 and 14 out of 16, differ by at most two questions, and the questions that fail are not the same ones from position to position (the refund question fails in the first two because the 40-token answer budget ran out while the model was still writing "To determine how long you have to ask for a refund, let's analyze...", which is a grader effect and not a position effect). This is one small model, one shuffle and 16 questions. It does **not** reproduce the lost-in-the-middle curve and it does not refute it either: a prompt of 985 tokens is far shorter than the contexts in the paper, and the model fits all of it with room to spare. What the run does show is that pasting 12 short documents instead of one cost no measurable accuracy here (13 against 13 of 16) at about 7 times the prompt length (985 tokens against a mean of 136 for the one-document prompts of Step 2). Whether the longer prompt would matter at 20,000 tokens is a question you answer by running this same loop at that size on your own model.

### Step 5: what reading a prompt costs on this machine

Token counts are what the cost model of Section 4 multiplies. The program tokenizes the corpus with Qwen's tokenizer and times one forward pass over prompts of increasing length (the model reading the prompt, with no generation), the best of three after a warm-up.

```python
import time, torch
from brindle import DOCS
from gen import ntok, _tok, _lm            # tokenizer and model of the wrapper in Step 2
per_doc = {n: ntok(t) for n, t in DOCS.items()}
print("tokens per document:", per_doc)
print("whole corpus:", sum(per_doc.values()), "tokens in", len(per_doc), "documents; mean", round(sum(per_doc.values()) / len(per_doc), 1))
# time to read a prompt of n tokens on this machine
filler = " ".join(DOCS.values())
ids_all = _tok(filler)["input_ids"]
def prefill_seconds(n, repeats=3):                       # best of three, so that a busy moment does not decide the number
    ids = torch.tensor([ids_all[:n]]); best = 1e9
    for _ in range(repeats):
        t = time.time()
        with torch.no_grad(): _lm(ids)
        best = min(best, time.time() - t)
    return best
prefill_seconds(50)
print("prompt tokens -> seconds to read the prompt (one forward pass, this machine's CPU)")
for n in (100, 250, 500, 1000, len(ids_all)):
    print(f"{n:>6} {prefill_seconds(n):6.2f}")
```

**Output:**

```text
tokens per document: {'plans.md': 137, 'refunds.md': 69, 'refunds_archive.md': 58, 'billing_v1_DRAFT.md': 36, 'sla.md': 103, 'rate_limits.md': 95, 'retention.md': 56, 'support.md': 67, 'security.md': 64, 'onboarding.md': 58, 'regions.md': 46, 'webhooks.md': 65, 'changelog.md': 122, 'invoices.md': 48}
whole corpus: 1024 tokens in 14 documents; mean 73.1
prompt tokens -> seconds to read the prompt (one forward pass, this machine's CPU)
   100   2.06
   250   3.32
   500   5.62
  1000  22.39
  1024  19.87
```

The whole corpus, 14 documents, is 1,024 tokens: a mean of 73 per document, 36 for the draft up to 137 for the plans page. One of these documents is therefore about 70 tokens of prompt, which is why Step 2's one-document prompts were 102 to 203 tokens once the instruction and the question were added.

Read the timings with care. This machine was shared with other jobs while the program ran (the CPU was between 30% and 100% busy), the figures are the best of three runs, and the 1,000-token pass took 22 seconds against 5.6 for 500, far worse than the doubling that the work would suggest. A quiet machine would do the 1,000-token pass in a small fraction of that. What survives is the direction (reading time rises with prompt length, so a prompt that carries everything delays the first word of every answer) and the instruction to measure it on your own hardware with a program like this one before you quote a latency to anyone. Lesson 10 returns to prompt length and the cost of each extra passage.

---

## 6. Going Deeper: What the Paper and Its Successors Report

**The paper.** *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks* (Lewis, Perez, Piktus, Petroni, Karpukhin, Goyal, Küttler, Lewis, Yih, Rocktäschel, Riedel, Kiela; 2020) combines a pre-trained seq2seq model with a dense index of Wikipedia. The details that are worth knowing, all from the paper's Sections 2 and 3:

- The **generator** is BART-large, "a pre-trained seq2seq transformer with 400M parameters", and the retrieved text is simply concatenated with the input.
- The **retriever** is a DPR bi-encoder (two BERT-base encoders, one for the query and one for the document) and finding the top-k documents is a maximum inner product search.
- The **index** is the December 2018 Wikipedia dump, split into disjoint 100-word chunks, 21 million of them, in a FAISS index with an HNSW approximation. They retrieve the top k documents with k of 5 or 10 in training, and set k at test time on dev data.
- The **training** updates the query encoder and the generator and keeps the document encoder, and so the index, fixed, because re-embedding the corpus during training "is costly".
- The two **marginalisations** are the ones in Program 3: RAG-Sequence and RAG-Token.

**Index hot-swapping.** The paper's most relevant experiment for this lesson is one it calls hot-swapping. The authors built a second index from a December 2016 Wikipedia dump and asked the same trained model 82 questions about world leaders who had changed between the two dates. With the matching index, the model answered 70% correctly using the 2016 index for 2016 leaders and 68% using the 2018 index for 2018 leaders. With the mismatched index the accuracy was 12% (2018 index, 2016 leaders) and 4% (2016 index, 2018 leaders). Their conclusion: "we can update RAG's world knowledge by simply replacing its non-parametric memory." The weights did not change between those runs, only the index. It is also a warning about the failure of Step 3: with the wrong index the same model is nearly always wrong.

**Fine-tuning against retrieval.** Ovadia, Brief, Mishaeli and Elisha (2023), *Fine-Tuning or Retrieval? Comparing Knowledge Injection in LLMs*, compared unsupervised fine-tuning with RAG as ways to add knowledge, on facts the model had seen in training and on entirely new ones. Their abstract reports that fine-tuning gave some improvement but that RAG "consistently outperformed it" in both cases, and that LLMs "struggle to learn new facts through unsupervised fine-tuning". That paper compares the two for knowledge; it says nothing about using fine-tuning for style or format, where Track 04 found it works well. The two are complementary.

**Long contexts.** Liu et al. (2023), *Lost in the Middle: How Language Models Use Long Contexts*, tested multi-document question answering and key-value retrieval and found that "performance is often highest when relevant information occurs at the beginning or end of the input context", dropping when it sits in the middle, even for models built for long contexts. That is a statement about the models they tested in 2023; Step 4 above measured one small model on a one-thousand-token prompt and cannot confirm or refute it for any other model. What the finding does support is a design habit: put the best passages where they are most likely to be used, and send fewer of them. Lesson 10 does that.

**Naive, advanced, modular.** Gao et al. (2023), *Retrieval-Augmented Generation for Large Language Models: A Survey*, name three paradigms, Naive RAG, Advanced RAG and Modular RAG, which is a convenient map of this track: Lessons 01 to 05 build the naive pipeline and its parts, Lessons 06 to 11 are the advanced pieces (keyword and hybrid search, query rewriting, reranking, context assembly, citations), Lessons 12 to 14 measure all of it, and Lessons 15 and 16 look at the more elaborate designs and how each fails.

**What RAG does not fix.** Four limits matter in practice, and each one is a later lesson. The retriever can return the wrong passage (Lessons 05 to 09). The generator can ignore a right passage or answer from memory when the passage is silent (Step 2: the region question). Passages can be missing from the index because parsing mangled them (Lessons 03 and 04). And the whole system can be good on average and wrong on the one question that matters, which is why Lessons 12 to 14 are about evaluation.

---

## 7. Hands-On Lab: Feel the Difference

**Goal.** By the end you will have changed the parts of the cost model, run the toy index through an update, and reproduced the closed-book/open-book gap on a document you wrote.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Step 3 needs `torch`, `transformers` and the Qwen model (about 1 GB); use a virtual environment. Step 4 is a small design exercise.

### Step 1: the size where retrieval stops mattering

In Program 1, set `corpus = 3000` and keep everything else. Predict the ratio of the two per-question costs, and whether the break-even is still below one question.

### Change one thing and predict

With a 3,000-token corpus, **predict** the stuffing cost per question, the ratio to the retrieval cost, and whether retrieving is cheaper.

<details>
<summary>Answer</summary>

Stuffing sends 3,040 prompt tokens and costs (3,040 + 450) / 1e6 = 0.00349 per question (the 150-token answer adds the 450). Retrieval sends 1,240 tokens and costs 0.00169. The ratio is 2.07 to 1, not 1,184 to 1, and the saving per question is 0.0018. Embedding the 3,000 tokens once costs 0.0003, so the break-even is 0.17 of a question: the embedding bill is not the cost of RAG, the engineering of an index is. For a corpus this small, pasting everything (and caching the prefix) is a perfectly reasonable design, which is exactly what the last branch of the decision diagram says. RAG earns its place on size, on change and on permissions, not on principle.
</details>

### Step 2: edit the index

In Program 2, add a third tenant `initech` that can read `refunds-new` only. Add a document `initech-contract` readable by `initech` and `acme`. Predict what Acme and Globex get when they ask "private refund window", then run it.

### Step 3: your own closed-book and open-book test

Write three facts that cannot be in any model's training data (your own team's on-call rota, an invented product, a made-up rule) in a small `docs` dictionary. Ask `ask(question)` and `ask(question, docs[key])` for each. Record how many answers contain the invented fact in each condition, and read every answer for the wrong ones; a substring check will accept some wrong answers and reject some right ones.

### Step 4: which memory?

For each of the following, choose weights, prompt or index and write one sentence why, using the decision diagram: the company's holiday calendar for next year; the JSON shape the support tool expects; a customer's own invoices; the definition of "SLA".

### Stretch

Re-run Step 4 of Section 5 on a different order of the distractor documents (change the shuffle seed) and compare the three counts. Do the differences between positions survive a different order? No solution is given.

### What you should have noticed

The cost gap is a ratio of prompt lengths, so it depends on the corpus size and nothing else. Retrieval is not needed when the corpus is small. A model with no documents answers fluently and wrongly on every question about facts it cannot have seen. A model with the right document usually answers correctly, and the errors that remain come from the small model reading badly (the 10% for the wrong SKU, the region question) and not from missing information.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A stakeholder says "we will just fine-tune on our wiki".</b></summary>

**Situation.** The wiki changes weekly, some pages are only for the finance team, and legal wants to be able to delete a page on request.

**Question.** What do you check before agreeing?

**Answer.** Ask three questions of the plan, each with a test. *Freshness*: pick a page, edit a number, and ask how long until the system answers with the new number (an index: seconds; a training run: a pipeline you have to build and run). *Permissions*: ask what happens when a user outside finance asks about a finance page; with weights there is no enforcement point, with an index the filter runs before ranking (Program 2). *Deletion*: ask how a deleted page is made to vanish from answers, and how you would prove it did; with an index you query for it. Fine-tuning remains right for the *style* of the answers.
</details>

<details>
<summary><b>Checkpoint 2: The assistant gives a confident answer that is no longer true.</b></summary>

**Situation.** A policy was changed three weeks ago, and users still receive the old number.

**Question.** Which memory gave the answer, and how do you find out?

**Answer.** Log, for every answer, the ids and versions of the passages in the prompt. If the old document id is there, the index is stale or the retriever prefers the old text (Step 3, and the ranking in Lesson 01); fix the index and add a status filter. If no passage with that number is there, the number came from the weights or from a chunk that merely mentions it; re-run the question closed-book to see (Step 2: the closed-book answer to the sandbox question is a confident guess). Without logged passages you cannot tell, which is the strongest argument for logging them from the first day.
</details>

<details>
<summary><b>Checkpoint 3: Does a long context window make RAG unnecessary?</b></summary>

**Situation.** A colleague says the corpus fits in the context window, so retrieval is overhead.

**Question.** What do you compute and measure?

**Answer.** Compute the per-question cost both ways with the provider's current price list (Program 1, with real prices that you have read on the day), including how much of the prefix a cache will actually hit when documents change; compute latency by timing the prompt at both sizes on the real model (Step 5); then *measure accuracy* on your own questions with the needle at the start, middle and end (Step 4), because Liu et al. found position effects in the models they tested and you need your model's own numbers. Add permissions: a shared prompt cannot hold documents some users may not see. If all four come out in favour of pasting, paste. The point of the checkpoint is that the answer comes from numbers, not from the size of the window.
</details>

---

## Key takeaways

- **What does RAG separate?** The knowledge that changes, belongs to someone or needs a source, which goes in an index outside the model, from the behaviour (language, format, reasoning) that stays in the weights; the paper calls them non-parametric and parametric memory.
- **Why not train the facts in?** Because a weight cannot be edited, filtered per user or deleted on request, and Ovadia et al. found RAG outperformed unsupervised fine-tuning for adding knowledge, old or new.
- **Why not paste everything?** Cost is linear in prompt tokens: 2,000,040 against 1,240 tokens is a ratio of 1,184 to 1 at the lesson's made-up price, a cache at a 99% hit rate still leaves 129 to 1, and a 32,768-token window holds 1.6% of a 2,000,000-token corpus.
- **Does RAG help a small model?** In this lesson's test, Qwen2.5-0.5B-Instruct answered 1 of 16 constructed-company questions without documents (that one hit was a guess that happened to be 5) and 13 of 16 with the one right document in the prompt.
- **What happens when the index is stale?** The model repeats the stale document: given only the archived refund policy it answered 30 days; the 2020 paper's hot-swap experiment shows the same effect at scale, with accuracy falling to 12% and 4% on a mismatched index.
- **What does the paper's index look like?** 21 million disjoint 100-word Wikipedia chunks, a BERT-base query encoder and document encoder, a FAISS HNSW index, a 400M-parameter BART-large generator, k of 5 or 10 in training.
- **Is where the passage sits important?** Liu et al. found the best performance when relevant text was at the start or end of the context in the models they tested; one small model on a short prompt cannot confirm that, so measure your own.
- **What does RAG not do?** It does not make the generator faithful, the retriever right or the index complete; each is a failure mode with a lesson in this track.

## Glossary: terms in one line

- **RAG (retrieval-augmented generation)**: answering with passages fetched from an external index and placed in the prompt.
- **parametric memory**: knowledge stored in the model's weights.
- **non-parametric memory**: knowledge stored outside the model in an index that can be edited.
- **retriever**: the component that turns a question into a ranked list of passages.
- **generator**: the language model that writes the answer from the question and the passages.
- **closed book / open book**: asking a model without, or with, the relevant document in the prompt.
- **hot-swapping an index**: replacing the document store to change what the system knows, without retraining.
- **KV cache**: the stored attention keys and values of every token in the prompt, which grow linearly with prompt length.
- **hallucination**: a fluent answer that the available evidence does not support.

---

## Further Reading & Sources

All of these were opened for this lesson (arXiv pages read on 2026-12-26; the Lewis et al. text was read in full from the PDF).

- [Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks (Lewis et al., 2020)](https://arxiv.org/abs/2005.11401) - Section 2 (the two formulas, DPR retriever, BART-large generator), Section 3 (21M 100-word chunks, FAISS with HNSW, k of 5 or 10) and Section 4.5 (index hot-swapping).
- [Lost in the Middle: How Language Models Use Long Contexts (Liu et al., 2023)](https://arxiv.org/abs/2307.03172) - the abstract's statement about position effects in multi-document question answering and key-value retrieval.
- [Fine-Tuning or Retrieval? Comparing Knowledge Injection in LLMs (Ovadia et al., 2023)](https://arxiv.org/abs/2312.05934) - fine-tuning against RAG for knowledge.
- [Retrieval-Augmented Generation for Large Language Models: A Survey (Gao et al., 2023)](https://arxiv.org/abs/2312.10997) - the Naive, Advanced and Modular RAG paradigms.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the generator used in Section 5 and the `config.json` read in Step 1.
- Related lesson: [Track 04, Lesson 16: When to Fine-Tune vs. Prompt vs. RAG](../../04-training-fine-tuning-and-alignment/16-when-to-fine-tune-vs-prompt-vs-rag/README.md).

---

## Next

For the video series, continue with [HNSW explained](../../08-embeddings-and-vector-databases/14-hnsw-explained/README.md). How can you find promising passages without comparing a query against every vector?

Continue to **[01-naive-rag-end-to-end](../01-naive-rag-end-to-end/README.md)** to build the whole loop (load, split, embed, retrieve, prompt, answer) and measure where it breaks.
