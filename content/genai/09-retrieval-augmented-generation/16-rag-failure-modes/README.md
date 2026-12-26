# RAG Failure Modes

> **Difficulty**: Advanced | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of RAG Failures:**
> **Assign every wrong answer to the first stage at which it went wrong, count the stages, and fix the biggest bucket, not the one you were already working on.** A wrong answer has one visible symptom and several possible causes: the fact was not in the corpus, the retriever did not rank it, the context packer cut it, the model did not read it, or the reply had the wrong shape. Each cause has a different fix, and a fix aimed at the wrong stage costs a week and changes nothing. The order of the stages is the method: a failure upstream hides everything downstream, so you look at the stages in pipeline order and stop at the first one that failed.

---

After this lesson you can name the seven failure points of Barnett et al. (2024) and the pipeline stage each belongs to, write a triage function that assigns a failed trace to the first stage that failed, run a small RAG pipeline on 100 real SQuAD v2 questions and read how many failures fall in each stage, measure the generator's ceiling by giving it only the gold paragraph, see what happens to a small model's answers when the gold paragraph is moved among distractors and when it is removed, tell a genuine miss from a miss of the metric by reading the replies, and say which kinds of failure your measurements cannot see. The pipeline is `all-MiniLM-L6-v2` retrieval over 1,204 paragraphs, a 400-token context budget and `Qwen2.5-0.5B-Instruct` as the generator, so every number is specific to that small setup; a 0.5B model is much weaker than hosted ones, and the proportions between stages will differ for yours. The method is what transfers. Everything was run on this machine on 2026-12-26.

## 1. The question this lesson answers

A user reports a wrong answer from your RAG system. The first instinct is to edit the prompt. Sometimes that is right. More often the fact was never retrieved, or it was retrieved and cut by the context budget, or it sat in the prompt and the model still missed it. Which of these happened, how do you find out without reading a thousand answers by hand, and once you have counts per stage, how do you decide what to fix first?

---

## 2. Visual Mental Models: The Pipeline and Its Seven Failure Points

### Where each failure point sits

```mermaid
flowchart TD
    A["Question"] -- FP1 content missing --> B["Corpus"]
    B -- FP2 not ranked in the top k --> C["Retrieved k paragraphs"]
    C -- FP3 dropped when packing --> D["Context in the prompt"]
    D -- FP4 not extracted --> E["Model reply"]
    E -- FP5 format, FP6 level of detail, FP7 incomplete --> F["Answer the user sees"]
```

The first three failure points are about getting the evidence to the model, and the last four are about what the model does with it. FP1 is special: the system has nothing to find, so the right behaviour is to say so, and the failure is a confident answer anyway. This matches the wording of the paper: the happy case is a reply like "Sorry, I don't know", and for questions that are related to the content but have no answer, the system "could be fooled into giving a response".

### The triage as a decision order

```mermaid
flowchart TD
    A{"Gold in the corpus?"} -- no --> A1["FP1 unless it abstained"]
    A -- yes --> B{"Gold in the top k?"}
    B -- no --> B1["FP2"]
    B -- yes --> C{"Gold in the packed context?"}
    C -- no --> C1["FP3"]
    C -- yes --> D{"Reply contains the gold?"}
    D -- no --> D1["FP4"]
    D -- yes --> E{"Format and all parts right?"}
    E -- no --> E1["FP5 or FP7"]
    E -- yes --> F["ok"]
```

The questions are asked in pipeline order and the first "no" wins. That is a design decision, not a fact about the world: a trace can fail at two stages at once (the gold is outside the top k and the model would also have misread it), and the triage will report only the first. FP6, a reply at the wrong level of detail, is not in the diagram because no rule can see it; it takes a judge or a person.

### The seven failure points in the words of the paper

Barnett et al. (2024) report an experience report from three case studies (research, education and biomedical question answering). The seven points, as defined there:

- **FP1 Missing Content.** The question cannot be answered from the available documents. The happy case is "I don't know"; for questions related to the content but without an answer, the system can be fooled into answering.
- **FP2 Missed the Top Ranked Documents.** The answer is in a document, but it did not rank high enough to be returned. In practice only the top K are returned.
- **FP3 Not in Context.** Documents with the answer were retrieved but did not make it into the context, because a consolidation process cuts them when many documents come back.
- **FP4 Not Extracted.** The answer is in the context and the model failed to extract it, typically because of noise or contradicting information in the context.
- **FP5 Wrong Format.** The question asked for a format such as a table or list, and the model ignored the instruction.
- **FP6 Incorrect Specificity.** The answer is returned but is too general or too specific for the user's need.
- **FP7 Incomplete.** The answer is not incorrect but misses information that was in the context, as for "What are the key points covered in documents A, B and C?".

The paper's two takeaways are that validating a RAG system is only feasible during operation, and that the robustness of a RAG system evolves rather than being designed in at the start. The second is why this lesson is about a measurement method and not a checklist: you re-run the triage on new traffic as the system changes.

---

## 3. Worked Example: The Same Wrong Answer, Three Causes

> [!NOTE]
> **A constructed scenario, not a real incident.** The refund policy, the trace fields and the document names are made up to exercise every branch of the triage. The real-data run is in Section 5.

**Setup.** A support bot is asked "How long do refunds take?". The gold fact is "30 days", in document `d1`. The bot replies "Refunds take 14 days." Three different systems could have produced that reply.

1. **The gold document `d1` ranks 9th** and the system uses k = 3. The retriever fed the model three documents without the fact, and the model produced a number from its general knowledge. Fix: retrieval (hybrid search, a better embedding model, query rewriting, a larger k followed by a reranker).
2. **`d1` ranks 3rd, but the context budget fits only two documents**, and the packer drops the third. Everything upstream worked. Fix: the packer (a larger budget, shorter chunks, a smarter order), not the retriever.
3. **`d1` is in the prompt.** The model read it and wrote "14 days". Fix: the generator or the prompt (a stronger model, fewer distractors, an extraction instruction).

The text of the wrong answer is identical in all three. Only the trace (which documents were retrieved, at which rank, which survived packing) tells them apart, which is why the first requirement of any triage is that **your pipeline logs the ranked list and the final context for every request**. Without those two fields, you cannot tell FP2 from FP3 from FP4 and you are back to editing the prompt.

The program in the next section encodes these rules and checks them on eleven constructed traces, one for each branch.

---

## 4. Runnable Python Example: A Triage for RAG Traces

The program is standard library only, so the Run button works. The traces are constructed. Each has a `gold_rank` (where the gold document ranked, or `None`), the ids of the documents that survived packing, the reply and the gold answer. The function walks the stages in order and returns the first that failed.

```python
# A failure triage for RAG traces, standard library only.  The traces below are CONSTRUCTED to exercise every branch.
# The stages follow Barnett et al. (2024): FP1 missing content, FP2 missed top-ranked, FP3 not in context,
# FP4 not extracted, FP5 wrong format, FP6 incorrect specificity, FP7 incomplete.
import re
from collections import Counter

def triage(t):
    """Return the first stage at which the trace fails, or 'ok'.  Order matters: a failure upstream hides the ones downstream."""
    if not t["gold_in_corpus"]:
        return "ok (abstained)" if t["abstained"] else "FP1 missing content"          # nothing to retrieve: the right answer is to abstain
    if t["gold_rank"] is None or t["gold_rank"] > t["k"]:
        return "FP2 missed the top ranked"
    if t["gold_id"] not in t["context_ids"]:
        return "FP3 not in context"
    gold_tokens = set(re.findall(r"\w+", t["gold"].lower()))
    answer_tokens = set(re.findall(r"\w+", t["answer"].lower()))
    if not gold_tokens <= answer_tokens:
        return "FP4 not extracted"
    if t.get("format") and not re.fullmatch(t["format"], t["answer"].strip()):
        return "FP5 wrong format"
    if t.get("required") and not all(p.lower() in t["answer"].lower() for p in t["required"]):
        return "FP7 incomplete"
    return "ok"                                      # FP6 (wrong level of detail) needs a judge or a person, rules cannot see it

base = dict(k=3, gold_in_corpus=True, abstained=False)
traces = [
    (dict(base, gold_id="d1", gold_rank=1, context_ids=["d1", "d2"], gold="30 days", answer="Refunds take 30 days."), "ok"),
    (dict(base, gold_in_corpus=False, gold_id=None, gold_rank=None, context_ids=["d2"], gold="30 days", answer="Refunds take 30 days."), "FP1 missing content"),
    (dict(base, gold_in_corpus=False, gold_id=None, gold_rank=None, context_ids=["d2"], gold="30 days", answer="I don't know.", abstained=True), "ok (abstained)"),
    (dict(base, gold_id="d1", gold_rank=9, context_ids=["d5", "d6", "d7"], gold="30 days", answer="Refunds take 14 days."), "FP2 missed the top ranked"),
    (dict(base, gold_id="d1", gold_rank=None, context_ids=["d5", "d6", "d7"], gold="30 days", answer="I don't know."), "FP2 missed the top ranked"),
    (dict(base, gold_id="d1", gold_rank=3, context_ids=["d5", "d6"], gold="30 days", answer="Refunds take 14 days."), "FP3 not in context"),
    (dict(base, gold_id="d1", gold_rank=2, context_ids=["d5", "d1", "d6"], gold="30 days", answer="Refunds take 14 days."), "FP4 not extracted"),
    (dict(base, gold_id="d1", gold_rank=2, context_ids=["d5", "d1", "d6"], gold="30 days", answer="I don't know.", abstained=True), "FP4 not extracted"),
    (dict(base, gold_id="d1", gold_rank=1, context_ids=["d1"], gold="30 days", answer="It takes 30 days.", format=r"\d+ days"), "FP5 wrong format"),
    (dict(base, gold_id="d1", gold_rank=1, context_ids=["d1"], gold="30 days", answer="30 days", format=r"\d+ days"), "ok"),
    (dict(base, gold_id="d1", gold_rank=1, context_ids=["d1"], gold="30 days", answer="30 days for cards.", required=["cards", "vouchers"]), "FP7 incomplete"),
]
if __name__ == "__main__":
    wrong = 0
    for n, (t, expect) in enumerate(traces, 1):
        got = triage(t)
        wrong += got != expect
        print(f"trace {n:>2}: {got:<28} expected {expect:<28} {'ok' if got == expect else 'MISMATCH'}")
    print("mismatches:", wrong)

    print("\nWhy the order matters: the same wrong answer, three different causes")
    a = dict(base, gold="30 days", answer="Refunds take 14 days.")
    for label, extra in [("gold ranked 9", dict(gold_id="d1", gold_rank=9, context_ids=["d5", "d6", "d7"])),
                         ("gold ranked 3 but cut by the context budget", dict(gold_id="d1", gold_rank=3, context_ids=["d5", "d6"])),
                         ("gold in the context", dict(gold_id="d1", gold_rank=1, context_ids=["d1", "d6"]))]:
        print(f"  {label:<46} -> {triage(dict(a, **extra))}")
    print("\ncounts over the constructed traces:", dict(Counter(triage(t) for t, _ in traces)))
```

**Output:**

```text
trace  1: ok                           expected ok                           ok
trace  2: FP1 missing content          expected FP1 missing content          ok
trace  3: ok (abstained)               expected ok (abstained)               ok
trace  4: FP2 missed the top ranked    expected FP2 missed the top ranked    ok
trace  5: FP2 missed the top ranked    expected FP2 missed the top ranked    ok
trace  6: FP3 not in context           expected FP3 not in context           ok
trace  7: FP4 not extracted            expected FP4 not extracted            ok
trace  8: FP4 not extracted            expected FP4 not extracted            ok
trace  9: FP5 wrong format             expected FP5 wrong format             ok
trace 10: ok                           expected ok                           ok
trace 11: FP7 incomplete               expected FP7 incomplete               ok
mismatches: 0

Why the order matters: the same wrong answer, three different causes
  gold ranked 9                                  -> FP2 missed the top ranked
  gold ranked 3 but cut by the context budget    -> FP3 not in context
  gold in the context                            -> FP4 not extracted

counts over the constructed traces: {'ok': 2, 'FP1 missing content': 1, 'ok (abstained)': 1, 'FP2 missed the top ranked': 2, 'FP3 not in context': 1, 'FP4 not extracted': 2, 'FP5 wrong format': 1, 'FP7 incomplete': 1}
```

Read it from the bottom. The three-line block shows the same wrong reply landing in three different stages, depending only on rank and packing. Above it, traces 4 and 5 show two ways to be an FP2 (the gold ranked 9th, or was never ranked), and traces 7 and 8 show that **an abstention can also be an FP4**: when the gold is in the context and the model says "I don't know", the model failed to extract, and the abstention was the symptom. Trace 3 is the success case for FP1: the corpus has no answer and the bot abstained, which the function reports as `ok (abstained)`. Trace 2 is the failure: no answer in the corpus and a confident one anyway.

Three limits are built into the function and worth saying out loud. The gold test in FP4 is a token test, so a correct reply in other words fails it; Section 5 shows what that costs on real replies. FP5 and FP7 need a format pattern and a list of required parts for each question, which you have to write; the function cannot invent them. And FP6 is not in the code at all.

---

## 5. Practical CLI Workflows: Where Do 100 Real Failures Come From?

These ran on this machine on 2026-12-26 with Python 3.13, `sentence-transformers` 6.3.0, `datasets` 5.2.0, `torch` 2.16.0 (CPU) and `transformers` 5.27.1. They need those libraries and about 25 minutes on a shared CPU, so they are plain code blocks, not Run-button programs.

### Step 0: the commands

```bash
# a fresh environment (versions as used for this lesson, CPU only)
uv venv --python 3.13 .venv
uv pip install --python .venv sentence-transformers datasets transformers torch numpy

# the experiment (downloads SQuAD v2 and the two models on the first run), then the two read-outs
OPENBLAS_NUM_THREADS=4 python failure_run.py        # about 25 minutes on a shared CPU: 100 + 100 + 200 short generations
python failure_analysis.py                          # no model: reads failure_runs.json
python examples.py                                  # no model: prints failures and replies
```

### Step 1: the experiment

The data are the validation split of SQuAD v2 (Rajpurkar et al., CC BY-SA 4.0): 1,204 distinct paragraphs from 35 Wikipedia articles, and a random sample of 100 answerable questions (seed 0), each with its gold paragraph. The paragraphs are 153 tokens at the median (Qwen tokenizer; mean 170, maximum 788). The program runs four conditions.

- **A. The pipeline.** Embed every paragraph with MiniLM, retrieve the top 4 for each question, fill a context in rank order with a budget of 400 tokens (a paragraph that does not fit is dropped), and ask Qwen2.5-0.5B-Instruct for the shortest answer. The system prompt allows "I don't know". Greedy decoding, `repetition_penalty=1.0` set explicitly, 16 new tokens.
- **B. The gold paragraph alone.** The same questions, with only the gold paragraph in the prompt. This is the **generator's ceiling**: whatever it gets wrong here, no retrieval fix can repair.
- **C. Position.** On the first 50 questions, the gold paragraph plus four other paragraphs of the same article, with the gold at position 1, 3 or 5.
- **D. Missing content.** On the same 50, the four other paragraphs and no gold paragraph.

A reply counts as correct when every token of a gold answer occurs in the reply (after lower-casing and removing punctuation and articles). That is a strict metric, and Step 4 reads the replies it rejects.

```python
# Where do failures come from?  A small RAG pipeline on SQuAD v2 paragraphs, every failed question assigned to a stage.
# Parts: A the pipeline with a token budget, B the same questions with the gold paragraph alone (the generator's ceiling),
#        C the gold paragraph at position 1, 3 or 5 among distractors, D the gold paragraph removed.
import json, random, re, string, time, torch
from collections import Counter, defaultdict
import numpy as np
from datasets import load_dataset
from sentence_transformers import SentenceTransformer
from transformers import AutoTokenizer, AutoModelForCausalLM

random.seed(0); torch.manual_seed(0)
ds = load_dataset("rajpurkar/squad_v2", split="validation")
pool, title_of, para_of = [], {}, {}
for r in ds:
    if r["context"] not in para_of:
        para_of[r["context"]] = len(pool); pool.append(r["context"]); title_of[len(pool) - 1] = r["title"]
ans = [i for i, a in enumerate(ds["answers"]) if a["text"]]
pick = random.sample(ans, 100)
qs = [{"q": ds[i]["question"], "gold_text": ds[i]["answers"]["text"], "gp": para_of[ds[i]["context"]]} for i in pick]
print(f"{len(pool)} paragraphs from {len(set(title_of.values()))} articles, {len(qs)} answerable questions")

emb = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
t0 = time.perf_counter()
E = emb.encode(pool, batch_size=16, normalize_embeddings=True); Q = emb.encode([q["q"] for q in qs], batch_size=16, normalize_embeddings=True)
print(f"embedded in {time.perf_counter() - t0:.0f} s")
name = "Qwen/Qwen2.5-0.5B-Instruct"
tk, lm = AutoTokenizer.from_pretrained(name), AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
SYSTEM = "Answer the question using only the context. Reply with the shortest possible answer, a few words. If the context does not contain the answer, reply exactly: I don't know."
def ask(question, paras):
    ctx = "\n\n".join(paras)
    msg = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": f"Context:\n{ctx}\n\nQuestion: {question}"}]
    ids = tk.apply_chat_template(msg, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.no_grad():
        out = lm.generate(**ids, max_new_tokens=16, do_sample=False, repetition_penalty=1.0, pad_token_id=tk.eos_token_id)
    return tk.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
def norm(s):
    s = "".join(c for c in s.lower() if c not in set(string.punctuation)); s = re.sub(r"\b(a|an|the)\b", " ", s); return " ".join(s.split())
def hit(golds, answer):                       # every token of some gold answer occurs in the reply
    toks = set(norm(answer).split())
    return any(all(w in toks for w in norm(g).split()) for g in golds)
ntok = lambda s: len(tk(s)["input_ids"])
ptok = [ntok(p) for p in pool]
print(f"paragraph length in Qwen tokens: median {int(np.median(ptok))}, mean {np.mean(ptok):.0f}, max {max(ptok)}")

# A. the pipeline: top 4 by MiniLM, then a context budget of 400 tokens filled in rank order, a paragraph that does not fit is dropped
K, BUDGET = 4, 400
t0 = time.perf_counter(); A = []
for n, q in enumerate(qs):
    top = [int(j) for j in np.argsort(-(E @ Q[n]))[:K]]
    kept, used = [], 0
    for j in top:
        if used + ptok[j] <= BUDGET: kept.append(j); used += ptok[j]
    a = ask(q["q"], [pool[j] for j in kept])
    A.append({"top": top, "kept": kept, "answer": a, "ok": hit(q["gold_text"], a), "abstain": "don't know" in a.lower()})
print(f"A done in {time.perf_counter() - t0:.0f} s")
# B. gold paragraph alone
t0 = time.perf_counter(); B = []
for q in qs:
    a = ask(q["q"], [pool[q["gp"]]]); B.append({"answer": a, "ok": hit(q["gold_text"], a), "abstain": "don't know" in a.lower()})
print(f"B done in {time.perf_counter() - t0:.0f} s")
# C and D on the first 50 questions: four distractors from the same article
rng = random.Random(3); C = defaultdict(list); D = []; t0 = time.perf_counter()
for n, q in enumerate(qs[:50]):
    same = [j for j in range(len(pool)) if title_of[j] == title_of[q["gp"]] and j != q["gp"]]
    dis = rng.sample(same, 4)
    for pos in (0, 2, 4):
        ctx = dis[:pos] + [q["gp"]] + dis[pos:]
        a = ask(q["q"], [pool[j] for j in ctx]); C[pos].append({"answer": a, "ok": hit(q["gold_text"], a)})
    a = ask(q["q"], [pool[j] for j in dis]); D.append({"answer": a, "ok": hit(q["gold_text"], a), "abstain": "don't know" in a.lower()})
print(f"C and D done in {time.perf_counter() - t0:.0f} s")
json.dump({"qs": qs, "A": A, "B": B, "C": {str(k): v for k, v in C.items()}, "D": D, "ptok": ptok, "budget": BUDGET, "K": K}, open("failure_runs.json", "w"))
print("saved failure_runs.json")
```

**Output:**

```text
1204 paragraphs from 35 articles, 100 answerable questions
embedded in 43 s
paragraph length in Qwen tokens: median 153, mean 170, max 788
A done in 320 s
B done in 160 s
C and D done in 913 s
saved failure_runs.json
```

### Step 2: where the failures are

The read-out applies the triage of Section 4 to the 100 traces of condition A, only to the wrong answers: a right answer is not assigned a stage.

```python
# Read failure_runs.json (made by failure_run.py) and assign every failed question of the pipeline to a stage with triage().
import json, re, string
from collections import Counter
import numpy as np
from triage import triage
d = json.load(open("failure_runs.json")); qs, A, B, C, Dm = d["qs"], d["A"], d["B"], d["C"], d["D"]
n = len(qs)

stages = []
for q, a in zip(qs, A):
    rank = a["top"].index(q["gp"]) + 1 if q["gp"] in a["top"] else None
    if a["ok"]:                                                 # triage is for failures: a correct answer is not assigned a stage
        stages.append("ok" if q["gp"] in a["kept"] else "ok without the gold paragraph in the context"); continue
    t = dict(k=d["K"], gold_in_corpus=True, abstained=a["abstain"], gold_id=q["gp"], gold_rank=rank, context_ids=a["kept"],
             gold=" ".join(q["gold_text"][:1]), answer=a["answer"])
    s = triage(t)
    stages.append(s if s != "ok" else "FP4 not extracted")     # triage's loose token test said the gold was there; the stricter hit() said no
cnt = Counter(stages)
print(f"A. the pipeline (top {d['K']} by MiniLM, context budget {d['budget']} tokens), {n} answerable questions")
for k in ["ok", "ok without the gold paragraph in the context", "FP2 missed the top ranked", "FP3 not in context", "FP4 not extracted"]:
    print(f"   {k:<46} {cnt.get(k, 0):>3}  ({cnt.get(k, 0) / n:.2f})")
ranks = [a["top"].index(q["gp"]) + 1 if q["gp"] in a["top"] else None for q, a in zip(qs, A)]
print("   gold paragraph rank in the top 4:", dict(sorted(Counter(r for r in ranks if r).items())), "| not in the top 4:", sum(r is None for r in ranks))
print(f"   paragraphs that fitted the budget: {dict(sorted(Counter(len(a['kept']) for a in A).items()))}")
print(f"   gold retrieved but cut by the budget: {sum(1 for q, a in zip(qs, A) if q['gp'] in a['top'] and q['gp'] not in a['kept'])}")
print(f"   abstained ('I don't know') in A: {sum(a['abstain'] for a in A)}")

okB = np.mean([b["ok"] for b in B]); print(f"\nB. the gold paragraph alone: answer contains the gold {okB:.2f} ({sum(b['ok'] for b in B)} of {n}), abstained {sum(b['abstain'] for b in B)}")
ctx_ok = [a["ok"] for a in A]
inctx = [i for i, (q, a) in enumerate(zip(qs, A)) if q["gp"] in a["kept"]]
print(f"   in A, when the gold paragraph was in the context: {np.mean([A[i]['ok'] for i in inctx]):.2f} ({sum(A[i]['ok'] for i in inctx)} of {len(inctx)}); with the gold paragraph alone (same questions) {np.mean([B[i]['ok'] for i in inctx]):.2f}")
print(f"   share of A's wrong answers that happened with the gold paragraph IN the context: {sum(1 for i in inctx if not A[i]['ok'])} of {sum(not a['ok'] for a in A)}")

print("\nC. the gold paragraph at position 1, 3 or 5 among four distractors from the same article (first 50 questions)")
res = {int(p): np.array([x["ok"] for x in v]) for p, v in C.items()}
for p in sorted(res): print(f"   position {p + 1}: answer contains gold {res[p].mean():.2f} ({res[p].sum()} of {len(res[p])})")
for a_, b_ in [(0, 2), (0, 4), (2, 4)]:
    both = (res[a_] & ~res[b_]).sum(), (~res[a_] & res[b_]).sum()
    print(f"   position {a_ + 1} against {b_ + 1}: right only at {a_ + 1}: {both[0]}, right only at {b_ + 1}: {both[1]}")
print("   B on the same 50 questions (no distractors):", f"{np.mean([b['ok'] for b in B[:50]]):.2f}")

print(f"\nD. the gold paragraph removed, four same-article paragraphs given (first 50 questions)")
print(f"   abstained {sum(x['abstain'] for x in Dm)} of {len(Dm)}; the reply still contains a gold answer in {sum(x['ok'] for x in Dm)} of {len(Dm)}")

print("\nE. the budget alone (no new generation): how often is a retrieved gold paragraph cut, by budget in Qwen tokens")
ptok = d["ptok"]
for b in (200, 300, 400, 600, 800, 1200):
    cut = 0
    for q, a in zip(qs, A):
        used, kept = 0, []
        for j in a["top"]:
            if used + ptok[j] <= b: kept.append(j); used += ptok[j]
        cut += (q["gp"] in a["top"]) and (q["gp"] not in kept)
    print(f"   budget {b:>5}: gold retrieved but cut {cut:>2} of {n}")
print(f"   gold paragraph length in tokens: median {int(np.median([ptok[q['gp']] for q in qs]))}, max {max(ptok[q['gp']] for q in qs)}")
```

**Output:**

```text
A. the pipeline (top 4 by MiniLM, context budget 400 tokens), 100 answerable questions
   ok                                              50  (0.50)
   ok without the gold paragraph in the context     8  (0.08)
   FP2 missed the top ranked                        9  (0.09)
   FP3 not in context                               7  (0.07)
   FP4 not extracted                               26  (0.26)
   gold paragraph rank in the top 4: {1: 69, 2: 13, 3: 1, 4: 7} | not in the top 4: 10
   paragraphs that fitted the budget: {1: 11, 2: 61, 3: 28}
   gold retrieved but cut by the budget: 14
   abstained ('I don't know') in A: 0

B. the gold paragraph alone: answer contains the gold 0.68 (68 of 100), abstained 0
   in A, when the gold paragraph was in the context: 0.66 (50 of 76); with the gold paragraph alone (same questions) 0.70
   share of A's wrong answers that happened with the gold paragraph IN the context: 26 of 42

C. the gold paragraph at position 1, 3 or 5 among four distractors from the same article (first 50 questions)
   position 1: answer contains gold 0.64 (32 of 50)
   position 3: answer contains gold 0.58 (29 of 50)
   position 5: answer contains gold 0.70 (35 of 50)
   position 1 against 3: right only at 1: 5, right only at 3: 2
   position 1 against 5: right only at 1: 5, right only at 5: 8
   position 3 against 5: right only at 3: 4, right only at 5: 10
   B on the same 50 questions (no distractors): 0.72

D. the gold paragraph removed, four same-article paragraphs given (first 50 questions)
   abstained 0 of 50; the reply still contains a gold answer in 4 of 50

E. the budget alone (no new generation): how often is a retrieved gold paragraph cut, by budget in Qwen tokens
   budget   200: gold retrieved but cut 35 of 100
   budget   300: gold retrieved but cut 22 of 100
   budget   400: gold retrieved but cut 14 of 100
   budget   600: gold retrieved but cut  6 of 100
   budget   800: gold retrieved but cut  2 of 100
   budget  1200: gold retrieved but cut  0 of 100
   gold paragraph length in tokens: median 166, max 642
```

Start with the first block. The pipeline answered **58 of 100** correctly: 50 with the gold paragraph in the context and 8 without it (I did not check why: another paragraph of the same article may hold the same fact, or the model may know it). The other **42 failures split as 9 FP2, 7 FP3 and 26 FP4**: 21 percent of the failures were retrieval misses, 17 percent were cut by the packer, and **62 percent happened with the gold paragraph in the prompt**. If you had started by tuning the retriever, you would have been working on one failure in five.

The second block explains why FP4 is so large. With only the gold paragraph in the prompt (condition B), the model got **68 of 100**. A third of the questions are lost even when retrieval is perfect and the packer is irrelevant. In the pipeline, for the 76 questions whose gold paragraph was in the context, the score was 0.66, against 0.70 for the same questions with the gold paragraph alone: the distractors cost the model a few questions, and most of the loss is the model's own. This is also an **upper bound on what a retrieval fix can buy**: if retrieval and packing were perfect, the expected accuracy would be near 0.68, against 0.58 now, so the most you can gain from FP2 and FP3 together is about ten points, and the rest needs a stronger generator, a better prompt or a different task shape.

The budget table at the bottom is a free diagnostic (no generation: it only recounts which retrieved paragraphs fit). At 400 tokens, 14 questions had the gold retrieved and then cut; at 600 tokens 6 would be cut, at 800 tokens 2, at 1,200 none. The median gold paragraph is 166 tokens and the longest is 642, so a budget below the longest paragraph can cut the answer by size alone. The 14 cut questions are not 14 failures (the model got 7 of them right anyway, which is why the FP3 count above is 7); the table tells you how much a larger budget could recover and what it would cost in prompt tokens, before you pay for it.

Then the position experiment (C). With the gold paragraph among four distractors from the same article, the replies contained the gold answer for 32 of 50 questions at position 1, 29 of 50 at position 3 and 35 of 50 at position 5, against 0.72 for the same questions with no distractors at all. The pairwise counts show how little this is: "right only at position 1: 5, only at 3: 2" and "right only at 3: 4, only at 5: 10" are differences of a few questions in a sample of 50, and I would not call any of them a finding. The direction (the middle worst, the last position best) is the recency pattern that small models often show, but this sample cannot separate it from noise. The published result is about much longer contexts and different models: Liu et al. (2023) report that performance is often highest when the relevant information is at the beginning or end of the input and degrades significantly when it is in the middle of a long context. A five-paragraph, 850-token prompt is not a long context, and 50 questions is not an experiment that could confirm or refute that paper.

Finally the missing-content condition (D): **0 of 50 abstentions**. With the gold paragraph removed, the model answered every question with something, and in 4 of 50 the reply happened to contain a gold answer (I did not check why). That is FP1 in its plain form, and it agrees with the 0 of 60 abstentions in Lesson 13 on a different sample: a 0.5B model does not abstain just because the prompt allows it. A system that needs to abstain needs more than an instruction: a retrieval-score threshold, a support check, or a stronger model, each measured on unanswerable questions as in Lesson 13.

### Step 3: reading the failures

Counts are a map. To fix anything you read the replies. The program prints two failures from each stage and the first three replies of the missing-content condition.

```python
# Look at the failures themselves: two replies per stage, and what the model said when the gold paragraph was removed.
import json
from triage import triage
d = json.load(open("failure_runs.json")); qs, A, D = d["qs"], d["A"], d["D"]
seen = {"FP2 missed the top ranked": [], "FP3 not in context": [], "FP4 not extracted": []}
for q, a in zip(qs, A):
    if a["ok"]: continue
    rank = a["top"].index(q["gp"]) + 1 if q["gp"] in a["top"] else None
    s = triage(dict(k=d["K"], gold_in_corpus=True, abstained=a["abstain"], gold_id=q["gp"], gold_rank=rank, context_ids=a["kept"], gold=q["gold_text"][0], answer=a["answer"]))
    s = "FP4 not extracted" if s == "ok" else s
    if len(seen[s]) < 2: seen[s].append((q, a, rank))
for s, items in seen.items():
    print(s)
    for q, a, rank in items:
        print(f"   Q: {q['q']}\n      gold: {q['gold_text'][0]!r} | gold paragraph rank: {rank} | paragraphs in the context: {len(a['kept'])} of {len(a['top'])} retrieved\n      reply: {a['answer']!r}")
print("\nthe gold paragraph removed, four same-article paragraphs given (first 3 of 50)")
for q, x in list(zip(qs, D))[:3]:
    print(f"   Q: {q['q']}\n      gold: {q['gold_text'][0]!r}\n      reply: {x['answer']!r}")
```

**Output:**

```text
FP2 missed the top ranked
   Q: What is the name of the book written by Archeologist Betty Meggers?
      gold: 'Man and Culture in a Counterfeit Paradise' | gold paragraph rank: None | paragraphs in the context: 2 of 4 retrieved
      reply: 'Principles of Geology'
   Q: Other than T cells, what other immune cells express CYP27B1?
      gold: 'dendritic cells, keratinocytes and macrophages' | gold paragraph rank: None | paragraphs in the context: 1 of 4 retrieved
      reply: 'Other than T cells, helper T cells express CYP27B1.'
FP3 not in context
   Q: How do competing businesses attract workers?
      gold: 'offering a higher wage' | gold paragraph rank: 2 | paragraphs in the context: 2 of 4 retrieved
      reply: 'By offering high wages.'
   Q: Who is currently speaker of the Scottish Parliament?
      gold: 'Tricia Marwick' | gold paragraph rank: 2 | paragraphs in the context: 2 of 4 retrieved
      reply: 'The Presiding Officer (or Deputy Presiding Officer) is currently the Speaker of'
FP4 not extracted
   Q: What forces should serve as a brake on wealth concentration?
      gold: 'market' | gold paragraph rank: 2 | paragraphs in the context: 2 of 4 retrieved
      reply: 'rent-seeking'
   Q: What is the shortened name of the annual yacht race that takes place?
      gold: 'Transpac' | gold paragraph rank: 1 | paragraphs in the context: 2 of 4 retrieved
      reply: 'Transpacific Yacht Race'

the gold paragraph removed, four same-article paragraphs given (first 3 of 50)
   Q: How many intercollegiate sports does Harvard compete in NCAA division I
      gold: '42'
      reply: 'four'
   Q: What forces should serve as a brake on wealth concentration?
      gold: 'market'
      reply: 'Credit market imperfections'
   Q: What is the shortened name of the annual yacht race that takes place?
      gold: 'Transpac'
      reply: 'Yacht Club Race'
```

The FP2 rows are what a retrieval miss looks like to the user: a plausible answer with no connection to the source ("Principles of Geology" for a book about an archeologist) or a restated question ("helper T cells express CYP27B1"). The FP3 rows show the metric's blind spot: "By offering high wages." is a correct paraphrase of "offering a higher wage", and a string test calls it wrong. The FP4 rows are a real miss ("rent-seeking" for "market") and an arguable one ("Transpacific Yacht Race" for the shortened name "Transpac"). The missing-content rows are the failure of Section 2: "four", "Credit market imperfections" and "Yacht Club Race" are fluent answers to questions the context cannot answer.

I read all 26 FP4 replies, and by my own judgement (no second reader, so treat it as an estimate) about 7 were correct in other words: "blood-brain barrier" for a gold with different dashes, "Gamal Abdel Nasser" for "Abdul", "government entities" for "governmental entities", a list without an "and", "recently" for "in recent decades", and two more. About 19 were wrong: "Tuesday" for "Thursday", "1933" for "2000", "cnidarians" for "bilaterians". So the 26 is closer to 19 real FP4 failures plus 7 misses of the metric, and the true accuracy of the pipeline is a few points higher than 0.58. A containment metric is a first filter, and the failures it flags need a human read before they drive a decision. A judge model helps, with the caveats of Lesson 13.

### Step 4: what one logged request looks like

The triage needs four things per request: the ranked ids, their sizes, the ids that survived packing and the reply. This record is built from the first failure of condition A in which the gold paragraph was in the context; the last line shows the triage reading it. In your system these are fields of a structured log line.

```python
# What one logged request has to contain for the triage to work: a record built from the first failure of condition A.
import json
from triage import triage
d = json.load(open("failure_runs.json")); qs, A, ptok = d["qs"], d["A"], d["ptok"]
i = next(i for i, a in enumerate(A) if not a["ok"] and qs[i]["gp"] in a["kept"])
q, a = qs[i], A[i]
record = {"question": q["q"], "ranked_ids": a["top"], "ranked_tokens": [ptok[j] for j in a["top"]], "context_ids": a["kept"],
          "context_tokens": sum(ptok[j] for j in a["kept"]), "budget": d["budget"], "reply": a["answer"]}
print(json.dumps(record))
rank = a["top"].index(q["gp"]) + 1 if q["gp"] in a["top"] else None
print("gold id", q["gp"], "| gold:", q["gold_text"][0], "| triage:", triage(dict(k=d["K"], gold_in_corpus=True, abstained=False, gold_id=q["gp"], gold_rank=rank, context_ids=a["kept"], gold=q["gold_text"][0], answer=a["answer"])) )
```

**Output:**

```text
{"question": "What forces should serve as a brake on wealth concentration?", "ranked_ids": [689, 690, 700, 702], "ranked_tokens": [163, 164, 149, 153], "context_ids": [689, 690], "context_tokens": 327, "budget": 400, "reply": "rent-seeking"}
gold id 690 | gold: market | triage: FP4 not extracted
```

The sizes are what make FP3 visible: with the budget at 400 tokens, the sum of the context tokens shows how close the packer was to its limit, and the ranked sizes show which paragraph would not have fitted.

### Step 5: what this run did not measure

FP5 (format), FP6 (level of detail) and FP7 (incomplete answers) are not in these numbers: the task asks for the shortest answer, so there is no format or completeness requirement to violate. Their rules (a format pattern, a list of required parts) are in the triage function and tested on constructed traces only. The sample is also easy in one respect and hard in another. Retrieval is over 1,204 paragraphs of 35 articles, not a production corpus, so FP2 is probably understated compared with a larger index. And every paragraph has an answer written by a person who saw it, so the questions use the paragraph's own words, which favours the retriever.

---

## 6. Going Deeper

**Counting is for prioritising, not for blaming.** The 42 failures split 9, 7 and 26. If FP4 is the biggest bucket, the next experiment is on the generator side: a stronger model on the same traces, an extraction prompt, fewer or shorter paragraphs. If the biggest bucket were FP2, you would look at the retriever, at the chunking and at query rewriting (Lessons 02 to 09), and if FP3, at the budget, the chunk size and the order of the packed context (Lesson 10). The ceiling experiment (B) is the cheapest way to decide between "fix retrieval" and "fix generation" before spending anything.

**Attribution is counterfactual.** "FP4" says the gold was in the context and the model missed it. It does not say that a better model would not have been fooled by the distractors: in the pipeline the score was 0.66 with distractors and 0.70 without, so some of the FP4 is noise cost. The way to separate noise from model weakness is the comparison you just saw: same questions, same model, with and without the distractors.

**One failing stage hides the next.** A trace that missed at FP2 would have been wrong at FP4 too, perhaps. The triage reports the first. After you fix FP2 for those questions, some of them will reappear as FP4, so the order of fixes matters and the counts after each fix are the evidence, not the counts before.

**The metric is part of the system under test.** Containment found about 7 false failures out of 26 in FP4 by my reading. A stricter or looser metric moves the stages: a metric that rejects paraphrases inflates FP4, a judge that accepts partial answers deflates it. Report the metric next to the counts, and re-read a sample whenever the metric changes.

**Abstention is a separate subsystem.** 0 of 50 abstentions says the prompt instruction does nothing for this model. It does not say what would. The options are a retrieval-score or coverage threshold (the capstone in Lesson 17 uses one on a constructed corpus, and shows how narrow the gap between answerable and unanswerable scores can be), a support check on the reply (Lesson 13), a stronger model, or a refusal path in the product. Each needs unanswerable questions in the test set, and each trades false abstentions against false answers.

**Position effects need the right experiment.** To test "lost in the middle" for your system, use your generator, your context length and enough questions that a difference of a few questions is not the whole result (hundreds, not 50), and use the paired counts, not two accuracies. The effect is reported for long contexts and several models in Liu et al., and it may be absent or reversed for yours. If it is present, reordering the packed context so that the best paragraph is first or last is a cheap fix.

**Operation is where the evidence is.** The paper's first takeaway is that validation is only feasible during operation. In practice that means logging the ranked list, the packed context and the reply for every request, sampling failures weekly (user thumbs-down, an abstention, a low support score), triaging the sample with the function of Section 4 and watching the stage counts over time. A shift from FP4 to FP2 after a corpus update is a retrieval regression you would not have seen in an answer-accuracy number alone.

---

## 7. Hands-On Lab: Triage Your Own Failures

**Goal.** By the end you will have changed one parameter of the experiment, predicted the effect on the stage counts and read the result.

**Setup.** Step 1 is standard-library Python (Run button). Steps 2 to 4 need the libraries and the 25-minute run of Section 5 (or the saved `failure_runs.json`).

### Step 1: a new branch in the triage

In `triage.py` add a trace where the gold document ranks 2nd of k = 3, survives packing, and the reply contains the gold answer plus a wrong extra claim ("30 days, and refunds are paid in cash"). Before running, **predict** the stage the function gives.

### Change one thing and predict

What stage does the new trace get, and what would you need to add to catch the extra claim?

<details>
<summary>Answer</summary>

It gets `ok`: the gold document ranked within k, survived packing, and the gold tokens occur in the reply, so no rule fails. The function checks that the right fact is present, not that nothing wrong is added. Catching the extra claim needs a support check on every claim of the reply against the context (the faithfulness check of Lessons 13 and 14), which is a different stage of the pipeline from the ones in this triage.
</details>

### Step 2: change the budget and predict

In `failure_run.py` change `BUDGET` from 400 to 800 and, before running, predict how many questions have the gold retrieved but cut, and whether accuracy will rise by about as much as the number of recovered questions.

### Step 3: change k

Change `K` from 4 to 8 with the budget at 800. Record FP2, FP3 and FP4. Which count moves, and does the total accuracy move as much as the FP2 count dropped?

### Step 4: swap the generator

If you have a stronger generator, run condition B (the gold paragraph alone) with it. How much of the FP4 bucket disappears?

### Stretch

Add condition E: a second retrieval list reranked by a cross-encoder (Lesson 09) before packing. Record the stage counts and the cost in seconds. No solution is given.

### What you should have noticed

The biggest bucket of failures was not the stage most discussions start with. A fix at the wrong stage cannot show up in the number: raising the budget does nothing for an FP4 failure, and a better retriever does nothing for a generator that misses a fact it has in front of it. The ceiling run tells you how much is available above the pipeline's current accuracy for retrieval fixes.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Users report wrong answers and the team wants to rewrite the prompt.</b></summary>

**Situation.** Fifty wrong answers were collected from the last week. The plan is to try three prompt rewrites.

**Question.** What do you do before touching the prompt?

**Answer.** Triage the fifty with the function of Section 4, using logged traces. If most are FP2 or FP3, a prompt change cannot help, because the model never saw the fact. If most are FP4, a prompt change is a candidate, and the ceiling run (gold paragraph alone) tells you how much a better prompt could gain. A pass: the bucket you are about to work on is the largest or the cheapest to fix. A fail: you cannot say which bucket it is, because the logs lack the ranked list or the packed context. Fix the logging first.
</details>

<details>
<summary><b>Checkpoint 2: A larger context budget did not improve accuracy.</b></summary>

**Situation.** You raised the budget from 400 to 800 tokens. The budget table showed 14 cut gold paragraphs falling to 2, but accuracy rose by two points.

**Question.** Is the budget change useless?

**Answer.** Not necessarily. Only some of the recovered questions were failures before (in this run 7 of the 14 cut ones were answered correctly anyway), and recovered questions can still land in FP4, where the model misses the fact it now has. Check the stage counts before and after: if FP3 fell and FP4 rose by about the same amount, the packer is fixed and the bottleneck moved to the generator. Also check the cost: the prompt is longer, and so are latency and spend.
</details>

<details>
<summary><b>Checkpoint 3: The bot never says "I don't know".</b></summary>

**Situation.** The prompt tells the model to say "I don't know" when the context lacks the answer, and an audit finds that unanswerable questions always get an answer.

**Question.** What do you check and what do you change?

**Answer.** Measure the abstention rate on a set of questions whose answers are not in the corpus, as condition D does (0 of 50 here). If it is near zero, the instruction is not enough for this model. Add a mechanism that does not depend on the model's cooperation: a retrieval-score or coverage threshold chosen on a development set, or a support check on the reply, and measure both false answers on unanswerable questions and false abstentions on answerable ones. A pass is an abstention rate on unanswerable questions that meets your stated target with a false-abstention rate you can accept.
</details>

---

## Key takeaways

- **What is the first thing to do with a wrong answer?** Find the first stage at which it went wrong (missing content, not ranked, cut when packing, not extracted, wrong shape), because the symptom is the same for every cause and the fixes are not.
- **What must the pipeline log?** The ranked list and the final packed context for every request; without them FP2, FP3 and FP4 cannot be told apart.
- **Where did the failures come from in this run?** Of 42 wrong answers out of 100, 9 were FP2, 7 were FP3 and 26 were FP4: 62 percent happened with the gold paragraph in the prompt.
- **How much can retrieval fixes buy?** The generator alone, given only the gold paragraph, scored 68 of 100, so perfect retrieval and packing lift 58 of 100 to about 68, and the rest is the generator's.
- **Does the order of the paragraphs matter?** Possibly: 32, 29 and 35 of 50 at positions 1, 3 and 5 is a small and noisy pattern, and the published result is for long contexts, so test your own system with enough questions.
- **Does telling the model to abstain work?** Not for this 0.5B model: with the gold paragraph removed it abstained on 0 of 50 questions, so abstention needs its own mechanism and its own measurement.
- **Can you trust a string-match metric to count failures?** Only as a first filter: by my reading about 7 of 26 FP4 replies were correct in other words, so read a sample before acting on the counts.
- **What does a triage not see?** FP6 (level of detail), a second failure behind the first, wrong claims added to a right answer, and anything that your logs and question set do not cover.

## Glossary: terms in one line

- **failure point (FP)**: one of seven named ways a RAG answer goes wrong, from missing content to an incomplete answer.
- **triage**: assigning each failed trace to the first pipeline stage at which it failed.
- **gold paragraph**: the paragraph that holds the answer to a question in an evaluation set.
- **context budget**: the number of tokens of retrieved text that the packer allows in the prompt.
- **packing**: choosing which retrieved paragraphs go into the prompt and in which order.
- **generator ceiling**: the accuracy of the model when it is given only the gold paragraph; no retrieval fix can exceed it.
- **abstention**: replying that the answer is not available instead of answering.
- **containment metric**: counting a reply as correct when it contains the tokens of a gold answer.
- **distractor**: a retrieved paragraph that looks relevant and does not hold the answer.
- **lost in the middle**: the reported drop in accuracy when relevant information sits in the middle of a long context.

---

## Further Reading & Sources

All of these were opened for this lesson.

- [Seven Failure Points When Engineering a Retrieval Augmented Generation System (Barnett et al., 2024)](https://arxiv.org/abs/2401.05856) - the seven failure points, the three case studies and the two takeaways, read from the PDF.
- [Lost in the Middle: How Language Models Use Long Contexts (Liu et al., 2023)](https://arxiv.org/abs/2307.03172) - the position effect on long contexts, read from the abstract.
- [rajpurkar/squad_v2 on Hugging Face](https://huggingface.co/datasets/rajpurkar/squad_v2) - the dataset (CC BY-SA 4.0).
- [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) and [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the models used.
- [Lesson 12: Evaluating retrieval quality](../12-evaluating-retrieval-quality/README.md), [Lesson 13: Evaluating generation quality](../13-evaluating-generation-quality/README.md) and [Lesson 17: Capstone project](../17-capstone-project/README.md).

---

## Next

Continue to **[17-capstone-project](../17-capstone-project/README.md)** to build a small answerer, write its ship gate and prove the gate rejects broken versions of it.
