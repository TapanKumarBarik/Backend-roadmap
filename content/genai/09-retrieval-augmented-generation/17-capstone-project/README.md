# Capstone Project: Build a RAG Answerer and Its Ship Gate

> **Difficulty**: Advanced | **Estimated Time**: 120m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the RAG Capstone:**
> **A RAG system is ready when a written gate says so and the gate has been shown to reject broken versions of the system.** Building the pipeline is the easy half. The hard half is the gate: a short list of measurable rules (retrieval, correctness, abstention, citations, precision), a question set the system was not tuned on, and a set of deliberately broken variants (mutants) that the gate must refuse. A gate that passes your system proves nothing until you have seen it fail something. When it passes a mutant, the gate has a hole, and you fix the gate before you trust the verdict.

---

After this lesson you can write a small RAG answerer from scratch (chunking, BM25 retrieval, context packing, extractive answering, abstention, citations), write the acceptance rules as code with thresholds and a waiver list, split your questions into a development set (used to choose a threshold) and a gate set (used to judge), run a starter that fails and a reference that passes, test the gate with ten mutants and read which ones slip through, turn the gate into a CI step with an exit code, and run the same gate on a real small language model to see what it reports. The corpus is a constructed set of twelve short documents of a made-up company, the questions are constructed, and the thresholds are mine; the numbers show how the gate behaves, not how good a production system would be. Everything was run on this machine on 2026-12-26.

## 1. The question this lesson answers

Lessons 00 to 16 built the parts: ingestion, chunking, retrieval, hybrid search, reranking, context assembly, citations, evaluation, failure analysis. A team still has to answer a plain question before the system goes to users: is it good enough, and how would we know if the next change made it worse? What does a ship decision look like when it is written down and executable, how many questions does it need, and how do you know that the check itself is any good?

---

## 2. Visual Mental Models: The System, and the Loop That Tests the Gate

### The system under test

```mermaid
flowchart TD
    A["Question"] --> B["Retrieve: BM25 over sentence chunks"]
    B --> C["Pack: top k under a word budget"]
    C --> D["Answer: best-covered sentences"]
    D --> E{"Coverage above tau?"}
    E -- no --> F["Abstain: I do not know"]
    E -- yes --> G["Reply with citations"]
```

Every box is a place where a failure from Lesson 16 can occur. Retrieval can miss (FP2), the packer can cut (FP3), the answerer can pick the wrong sentence (FP4), the abstention rule can answer a question with no answer (FP1) or refuse one that has an answer, and the citations can point at the wrong sentence. The gate has one rule for each.

### The loop that tests the gate

```mermaid
flowchart TD
    A["Write the rules and the question set"] --> B["Run the reference: it must pass"]
    B --> C["Run the starter and the mutants: each must fail"]
    C --> D{"Any mutant passes?"}
    D -- yes --> E["The gate has a hole: add a question or a rule"]
    E --> B
    D -- no --> F["Freeze the gate and use it in CI"]
```

The second diagram is the point of the lesson. The first draft of a gate always has holes, and the way to find them is to break the system on purpose and see whether the gate notices. This is mutation testing applied to an evaluation, and it is cheap: each mutant is a one-line change of configuration.

---

## 3. Worked Example: A Spec You Can Run

> [!NOTE]
> **A constructed scenario, not a real incident.** The company, the twelve documents and the questions are made up for this lesson. Nothing in them is real, so no model can know them. The company name matches the corpus of Lesson 01 and of several later lessons of this track, but these documents are new.

**The product.** An answerer for the support documentation of a made-up company: twelve documents of one to three sentences each (plans, refunds, uptime credits, error codes, API keys, data retention, regions, support, status page, single sign-on, webhooks, sandbox).

**The rules.** Each rule is a number a script can check.

| Rule | Why it exists | Threshold |
|---|---|---|
| Retrieval: the gold documents are among the top k | FP2: nothing downstream can fix a miss | recall at k at least 0.90 |
| Answers: correct on the answerable questions | the main product behaviour | at least 90 percent |
| Slice: questions that need two facts | an average hides the hard slice (Lesson 12) | at least 2 of 3 |
| Abstain on questions the corpus cannot answer | FP1, and Lesson 13's false answers | all (the waived one excepted) |
| False abstentions on answerable questions | refusing everything passes the rule above | at most 1 |
| Citations: every cited sentence exists and appears in the answer | Lesson 11 | all correct answers |
| Precision: share of answer sentences that hold a gold fact | an answer padded with unrelated sentences is still "correct" on containment | at least 0.90 |

**The questions.** Nineteen gate questions: sixteen answerable (three of them need two facts) and three whose answer is not in the corpus, one of which is a near miss ("How much does the Enterprise plan cost per month?": the documents give the Pro price and the Enterprise limits, but no Enterprise price). Four further questions are a separate **development set**, used once to choose the abstention threshold. Choosing a threshold on the questions you then judge with would be tuning on the test.

**One threshold, chosen on the development set.** The abstention rule compares the best sentence's *coverage* (the idf-weighted share of the question's words that appear in it) with a threshold tau. On the development set the answerable questions scored 0.27 and 1.00 and the unanswerable ones 0.25 and 0.17, so the gap between the classes is small: tau = 0.26, the midpoint of 0.25 and 0.27. That is a fragile value, and the gate set will tell us whether it generalises. (It did: on the gate questions the lowest answerable coverage is 0.38 and the two clear unanswerable ones score 0.17. Nothing guarantees that for the next set.)

**One waiver.** The near-miss question scores 0.59 and the reference answers it with the Pro price. A lexical rule cannot tell that the Pro sentence and the Enterprise sentence are both close to the question, and no threshold on coverage separates it from the answerable questions at 0.38 to 0.49. The honest options are to hide the question, to lower the bar until it passes or to **write it down as a known gap**. The gate does the last: the question is marked "waived" with a reason, it is excluded from the abstention rule, and the report prints it every time so nobody forgets it. A waiver is a decision with an owner, not a way to make a number green.

---

## 4. Runnable Python Example: The Pipeline, the Gate and Ten Mutants

The program is standard library only, so the Run button works. It defines the corpus and the questions, a small BM25, a packer, an extractive answerer with abstention and citations, the gate, and a table of mutants. It prints the development coverage, the report for the starter and the reference, the waiver, three answers and the mutant table.

```python
# Capstone: a small RAG answerer with a ship gate.  Standard library only.  Corpus, questions and thresholds are CONSTRUCTED.
import math, re
from collections import Counter

DOCS = {   # a made-up company; every fact is invented for this lesson
 "plans":    "The Pro plan costs 40 dollars a month and allows 600 API requests per minute. The Pro plan can be cancelled at any time with no fee. The Enterprise plan has a 12 month term and allows 6000 API requests per minute.",
 "refunds":  "A customer may ask for a refund within 14 days of the first payment. Refunds are paid to the original payment method within 7 business days. Annual plans are refunded in full during the first 14 days only.",
 "sla":      "The API promises 99.95 percent monthly uptime. If uptime falls below 99.95 percent but stays at or above 99.0 percent, the credit is 10 percent of that month's fee. Below 99.0 percent the credit is 25 percent.",
 "limits":   "Error ERR_4092 means the rate limit was exceeded, so wait for the time in the Retry-After header. Error ERR_4029 means the request signature is invalid.",
 "keys":     "API keys expire after 90 days and can be rotated from the dashboard. Rotating a key keeps the old key valid for 24 hours.",
 "retention": "Request logs are kept for 30 days. Billing records are kept for 7 years. Deleted projects are removed after 14 days.",
 "regions":  "Projects can run in the eu-west or us-east region. Moving a project between regions takes about 2 hours and needs a support ticket.",
 "support":  "Pro customers get email support with a reply within 1 business day. Enterprise customers get a named engineer and a reply within 1 hour for severity 1 tickets.",
 "status":   "The status page lists incidents. Incident reports are published within 5 business days of the end of an incident.",
 "single sign-on": "SAML is supported, and it is available on the Enterprise plan only.",
 "webhooks": "Webhooks are retried 5 times with growing delays. A webhook that fails 5 times is disabled and the project owner gets an email.",
 "sandbox":  "The sandbox is free and allows 60 API requests per minute. Sandbox data is deleted after 7 days.",
}
# (question, docs that hold the answer, regexes that must all appear in a correct answer, tag); no docs = the corpus cannot answer it
# tag "multi" = needs two facts, "waived" = a known gap that is written down, "v2" = added after the first gate let mutants through
DEV = [("How long are webhooks retried before they are disabled?", ["webhooks"], [r"\b5 times\b"]),
       ("What does error ERR_4029 mean?", ["limits"], [r"signature"]),
       ("Can I pay for the Enterprise plan with a purchase order?", [], []),
       ("Which region has the lowest latency for Asia?", [], [])]
TEST = [("How many days do I have to ask for a refund?", ["refunds"], [r"\b14 days\b"], ""),
        ("How many requests per minute does Pro allow?", ["plans"], [r"\b600\b"], ""),
        ("What does ERR_4092 mean?", ["limits"], [r"rate limit"], ""),
        ("How long are request logs kept?", ["retention"], [r"\b30 days\b"], ""),
        ("How long does the old key stay valid after rotating?", ["keys"], [r"\b24 hours\b"], ""),
        ("Which plan has single sign-on?", ["single sign-on"], [r"Enterprise plan only"], "v2"),
        ("How long does moving a project between regions take?", ["regions"], [r"\b2 hours\b"], ""),
        ("How fast is the reply for severity 1 tickets?", ["support"], [r"\b1 hour\b"], ""),
        ("What credit do I get if uptime is below 99.0 percent?", ["sla"], [r"\b25 percent\b"], ""),
        ("How many times are webhooks retried?", ["webhooks"], [r"\b5 times\b"], ""),
        ("How long is sandbox data kept?", ["sandbox"], [r"\b7 days\b"], ""),
        ("When are incident reports published?", ["status"], [r"\b5 business days\b"], ""),
        ("How long is a log kept?", ["retention"], [r"\b30 days\b"], "v2"),
        ("What is the monthly price and the request limit of the Pro plan?", ["plans"], [r"\b40 dollars\b", r"\b600\b"], "multi"),
        ("How long are billing records and request logs kept?", ["retention"], [r"\b7 years\b", r"\b30 days\b"], "multi"),
        ("How many requests per minute do Pro and Enterprise allow?", ["plans"], [r"\b600\b", r"\b6000\b"], "multi"),
        ("Does Brindle Cloud offer a free trial of the Enterprise plan?", [], [], ""),
        ("What is the maximum size of a webhook payload?", [], [], ""),
        ("How much does the Enterprise plan cost per month?", [], [], "waived: both the Pro and the Enterprise sentence are close to the question, a lexical rule cannot tell")]

STOP = set("a an the of to in on is are was were be do does did can may how what which when who why for with and or at as by it its from that this i my me you your if than so".split())
def stem(w): return w[:-1] if len(w) > 3 and w.endswith("s") else w
def toks(text, use_stem=True):
    ws = [w.strip(".") for w in re.findall(r"[a-z0-9_.-]+", text.lower())]
    return [stem(w) if use_stem else w for w in ws if w and w not in STOP]

def build(cfg):
    chunks = []
    for doc, text in DOCS.items():
        if cfg["chunk"] == "sentence":
            parts = [s.strip() for s in re.split(r"(?<=\.)\s+(?=[A-Z])", text)]
        else:
            w = text.split(); parts = [" ".join(w[i:i + 30]) for i in range(0, len(w), 30)]
        for i, p in enumerate(parts):
            chunks.append({"doc": doc, "sent": i, "text": p, "toks": toks((doc + ": " if cfg["prefix"] else "") + p, cfg["stem"])})
    df = Counter(w for c in chunks for w in set(c["toks"])); n = len(chunks); avg = sum(len(c["toks"]) for c in chunks) / n
    return chunks, df, n, avg

def bm25(q, c, df, n, avg, k1=1.5, b=0.75):
    tf = Counter(c["toks"]); s = 0.0
    for w in set(q):
        if w in tf: s += math.log(1 + (n - df[w] + 0.5) / (df[w] + 0.5)) * tf[w] * (k1 + 1) / (tf[w] + k1 * (1 - b + b * len(c["toks"]) / avg))
    return s

def coverage(q, text, df, n, cfg):                     # idf-weighted share of the question terms found in a sentence
    idf = lambda w: math.log(1 + n / (df.get(w, 0) + 0.5))
    have = set(toks(text, cfg["stem"]))
    return sum(idf(w) for w in set(q) if w in have) / sum(idf(w) for w in set(q))

def answer(question, cfg, index):
    chunks, df, n, avg = index
    q = toks(question, cfg["stem"])
    ranked = sorted(chunks, key=lambda c: -bm25(q, c, df, n, avg))[:cfg["k"]]
    ctx, used = [], 0                                   # pack in rank order under a word budget; a chunk that does not fit is dropped
    for c in ranked:
        w = len(c["text"].split())
        if used + w <= cfg["budget"]: ctx.append(c); used += w
    if not ctx: return {"abstain": True, "answer": "", "cites": [], "retrieved": [c["doc"] for c in ranked]}
    scored = sorted(((coverage(q, (c["doc"] + " " if cfg["prefix"] else "") + c["text"], df, n, cfg), c) for c in ctx), key=lambda x: -x[0])
    best = scored[0][0]
    if best < cfg["tau"]: return {"abstain": True, "answer": "", "cites": [], "retrieved": [c["doc"] for c in ranked], "best": best}
    keep = [c for s, c in scored if s >= cfg["rel"] * best][:2]
    cites = [(c["doc"], c["sent"] + cfg["cite_shift"]) for c in keep] if cfg["cite"] else []
    return {"abstain": False, "answer": " ".join(c["text"] for c in keep), "cites": cites, "retrieved": [c["doc"] for c in ranked], "best": best}

def cite_ok(r):                                         # every citation points at a sentence that exists and appears in the answer
    if not r["cites"]: return False
    sents = {d: [s.strip() for s in re.split(r"(?<=\.)\s+(?=[A-Z])", t)] for d, t in DOCS.items()}
    return all(i < len(sents[d]) and sents[d][i] in r["answer"] for d, i in r["cites"])

def gate(cfg, v2=True, quiet=False):
    index = build(cfg); tests = [t for t in TEST if v2 or t[3] != "v2"]
    rows = [(q, docs, pats, tag, answer(q, cfg, index)) for q, docs, pats, tag in tests]
    right = lambda pats, r: (not r["abstain"]) and all(re.search(p, r["answer"]) for p in pats)
    ans = [x for x in rows if x[1]]; una = [x for x in rows if not x[1] and not x[3].startswith("waived")]
    recall = sum(set(d) <= set(r["retrieved"]) for _, d, _, _, r in ans) / len(ans)
    correct = sum(right(p, r) for _, _, p, _, r in ans)
    multi = [right(p, r) for _, _, p, t, r in ans if t == "multi"]
    abst = sum(r["abstain"] for *_, r in una); false_abst = sum(r["abstain"] for *_, r in ans)
    good = [(p, r) for _, _, p, _, r in ans if right(p, r)]
    cited = sum(cite_ok(r) for p, r in good)
    sentences = lambda r: [x for x in re.split(r"(?<=\.)\s+(?=[A-Z])", r["answer"]) if x]
    prec = sum(sum(any(re.search(q, x) for q in p) for x in sentences(r)) / len(sentences(r)) for p, r in good) / max(1, len(good))
    N = len(ans)
    checks = [("retrieval: gold docs in the top k", f"{recall:.2f}", recall >= 0.9, ">= 0.90"),
              (f"answers: correct on {N} answerable", f"{correct}/{N}", correct / N >= 0.9, ">= 0.90"),
              ("slice: two-fact questions correct", f"{sum(multi)}/{len(multi)}", sum(multi) >= 2, ">= 2 of 3"),
              (f"abstain on {len(una)} unanswerable", f"{abst}/{len(una)}", abst == len(una), "all"),
              (f"false abstentions on {N} answerable", f"{false_abst}/{N}", false_abst <= 1, "<= 1"),
              ("citations valid on correct answers", f"{cited}/{len(good)}", len(good) > 0 and cited == len(good), "all")]
    if v2: checks.append(("answer precision: sentences with a gold fact", f"{prec:.2f}", prec >= 0.9, ">= 0.90"))
    if not quiet:
        for name, val, ok, rule in checks: print(f"   {'PASS' if ok else 'FAIL'}  {name:<46} {val:>6}  (rule {rule})")
    return all(c[2] for c in checks), checks, rows

REFERENCE = dict(rel=0.8, chunk="sentence", k=3, budget=60, tau=0.26, cite=True, cite_shift=0, prefix=True, stem=True)
STARTER   = dict(rel=0.0, chunk="fixed",    k=1, budget=60, tau=0.0, cite=False, cite_shift=0, prefix=False, stem=False)

if __name__ == "__main__":
    print("dev questions (used once, to choose tau; the gate set is separate): best coverage of the top sentence")
    idx = build(REFERENCE)
    for q, docs, pats in DEV:
        r = answer(q, dict(REFERENCE, tau=0.0), idx); print(f"   {r['best']:.2f}  {'answerable' if docs else 'no answer':<10} {q}")
    print("\nstarter (fixed 30-word chunks, k = 1, no abstention, no citations):")
    ok, _, _ = gate(STARTER); print("   ship:", "yes" if ok else "NO")
    print("\nreference (sentence chunks with the title, BM25 k = 3, budget 60 words, tau 0.26, citations):")
    ok, _, rows = gate(REFERENCE); print("   ship:", "yes" if ok else "NO")
    for q, docs, pats, tag, r in rows:
        if tag.startswith("waived"): print(f"   WAIVED  {q!r}: the reference {'abstains' if r['abstain'] else 'answers'}; {tag.split(': ', 1)[1]}")
    print("\nwhat the reference answers on three questions:")
    for q, docs, pats, tag, r in [rows[1], rows[13], rows[-1]]:
        print(f"   Q: {q}\n   A: {r['answer'] or 'I do not know.'}  cites {r['cites']}")
    print("\nmutants of the reference (one change each); the first gate (v1) against the second (v2):")
    MUT = [("k = 1", dict(k=1)), ("no abstention (tau = 0)", dict(tau=0.0)), ("fixed 30-word chunks", dict(chunk="fixed")),
           ("context budget 15 words", dict(budget=15)), ("citation index off by one", dict(cite_shift=1)), ("no citations", dict(cite=False)),
           ("no title prefix", dict(prefix=False)), ("no stemming", dict(stem=False)), ("tau = 0.5 (abstain too often)", dict(tau=0.5)),
           ("keep every sentence (rel = 0)", dict(rel=0.0))]
    c1 = c2 = 0
    for name, ch in MUT:
        r1 = gate(dict(REFERENCE, **ch), v2=False, quiet=True); r2 = gate(dict(REFERENCE, **ch), quiet=True)
        failed = [c[0].split(":")[0] for c in r2[1] if not c[2]]; c1 += not r1[0]; c2 += not r2[0]
        print(f"   v1 {'caught' if not r1[0] else 'MISSED':<6}  v2 {'caught' if not r2[0] else 'MISSED':<6}  {name:<32} v2 failed: {', '.join(failed) or 'nothing'}")
    print(f"   mutants caught: v1 {c1} of {len(MUT)}, v2 {c2} of {len(MUT)}")
```

**Output:**

```text
dev questions (used once, to choose tau; the gate set is separate): best coverage of the top sentence
   0.27  answerable How long are webhooks retried before they are disabled?
   1.00  answerable What does error ERR_4029 mean?
   0.25  no answer  Can I pay for the Enterprise plan with a purchase order?
   0.17  no answer  Which region has the lowest latency for Asia?

starter (fixed 30-word chunks, k = 1, no abstention, no citations):
   PASS  retrieval: gold docs in the top k                0.94  (rule >= 0.90)
   FAIL  answers: correct on 16 answerable               13/16  (rule >= 0.90)
   PASS  slice: two-fact questions correct                 2/3  (rule >= 2 of 3)
   FAIL  abstain on 2 unanswerable                         0/2  (rule all)
   PASS  false abstentions on 16 answerable               0/16  (rule <= 1)
   FAIL  citations valid on correct answers               0/13  (rule all)
   FAIL  answer precision: sentences with a gold fact     0.49  (rule >= 0.90)
   ship: NO

reference (sentence chunks with the title, BM25 k = 3, budget 60 words, tau 0.26, citations):
   PASS  retrieval: gold docs in the top k                1.00  (rule >= 0.90)
   PASS  answers: correct on 16 answerable               15/16  (rule >= 0.90)
   PASS  slice: two-fact questions correct                 3/3  (rule >= 2 of 3)
   PASS  abstain on 2 unanswerable                         2/2  (rule all)
   PASS  false abstentions on 16 answerable               0/16  (rule <= 1)
   PASS  citations valid on correct answers              15/15  (rule all)
   PASS  answer precision: sentences with a gold fact     1.00  (rule >= 0.90)
   ship: yes
   WAIVED  'How much does the Enterprise plan cost per month?': the reference answers; both the Pro and the Enterprise sentence are close to the question, a lexical rule cannot tell

what the reference answers on three questions:
   Q: How many requests per minute does Pro allow?
   A: The Pro plan costs 40 dollars a month and allows 600 API requests per minute.  cites [('plans', 0)]
   Q: What is the monthly price and the request limit of the Pro plan?
   A: The Pro plan costs 40 dollars a month and allows 600 API requests per minute.  cites [('plans', 0)]
   Q: How much does the Enterprise plan cost per month?
   A: The Pro plan costs 40 dollars a month and allows 600 API requests per minute. The Enterprise plan has a 12 month term and allows 6000 API requests per minute.  cites [('plans', 0), ('plans', 2)]

mutants of the reference (one change each); the first gate (v1) against the second (v2):
   v1 caught  v2 caught  k = 1                            v2 failed: answers, slice
   v1 caught  v2 caught  no abstention (tau = 0)          v2 failed: abstain on 2 unanswerable
   v1 caught  v2 caught  fixed 30-word chunks             v2 failed: answers, answer precision
   v1 caught  v2 caught  context budget 15 words          v2 failed: answers
   v1 caught  v2 caught  citation index off by one        v2 failed: citations valid on correct answers
   v1 caught  v2 caught  no citations                     v2 failed: citations valid on correct answers
   v1 MISSED  v2 caught  no title prefix                  v2 failed: answers
   v1 caught  v2 caught  no stemming                      v2 failed: answers, false abstentions on 16 answerable
   v1 caught  v2 caught  tau = 0.5 (abstain too often)    v2 failed: answers, slice, false abstentions on 16 answerable
   v1 MISSED  v2 caught  keep every sentence (rel = 0)    v2 failed: answer precision
   mutants caught: v1 8 of 10, v2 10 of 10
```

Read the output in order.

**The development block.** The four coverage values (0.27, 1.00, 0.25, 0.17) are the whole basis of tau. A gap of 0.02 between the highest unanswerable and the lowest answerable is thin, and it is what real data usually look like: do not trust a threshold chosen from four questions beyond the set you judge on.

**The starter.** Fixed 30-word chunks, k = 1, no abstention, no citations: it fails four of the seven rules. Retrieval passes at 0.94, and it still answers 13 of 16, because the answer is the whole chunk and chunks are mostly right. That is why precision matters: only 0.49 of its answer sentences hold a gold fact, so it passes the containment test by returning more text than asked for. It abstains on 0 of 2, because it has no abstention rule, and its citations are all missing.

**The reference.** Sentence chunks with the document title as a prefix, BM25 with k = 3, a 60-word budget, tau = 0.26 and citations: it passes all seven rules and ships. It is not perfect: it answers 15 of 16, and the miss is "What credit do I get if uptime is below 99.0 percent?", where it picked the sentence that repeats "99.0 percent" and says 10 percent, not the one that says 25 percent. The gate allows that (90 percent is the bar) and the report shows it, which is how a gate should behave: tolerate a small known failure and name it. The waived question is printed below the verdict, and the reference does answer it, with the Pro price and the Enterprise limits, which is a confident answer to a question the corpus cannot answer.

**The mutants.** The table has ten one-line changes of the reference. The last line says **v1 caught 8 of 10 and v2 caught 10 of 10**. The first version of the gate (v1: fourteen answerable questions, without the two questions marked "v2" in the code, and without the precision rule) let two mutants through. The "no title prefix" change survived because no question depended on the title: the corpus is so small that every question shares exact words with its sentence. "Keep every sentence (rel = 0)" survived because correctness is a containment test, and an answer that includes everything contains the gold. The fixes were two added questions and one added rule. One question only the prefix can answer ("Which plan has single sign-on?": the document says "SAML is supported, and it is available on the Enterprise plan only", and the words "single sign-on" are only in its title); the other asks "How long is a log kept?" with a singular noun against a plural in the text. The rule is the precision rule. The v2 gate catches all ten, and each failure line says which rule did it. The same loop will find the holes in your gate, and finding them is its purpose.

---

## 5. Practical CLI Workflows

### Step 0: the two chunkings

Before the gate, look at what the starter and the reference index. Sentence chunks are what the reference uses; the fixed 30-word windows are the starter's. The program prints both counts and the `plans` document both ways.

```python
# What the two chunkings of capstone.py produce on the same twelve documents.
import capstone as C
for name in ("sentence", "fixed"):
    chunks, df, n, avg = C.build(dict(C.REFERENCE, chunk=name))
    print(f"{name}: {len(chunks)} chunks from {len(C.DOCS)} documents, mean {avg:.1f} tokens after stop words, vocabulary {len(df)}")
for name in ("sentence", "fixed"):
    chunks, *_ = C.build(dict(C.REFERENCE, chunk=name))
    print(f"\nthe 'plans' document as {name} chunks:")
    for c in chunks:
        if c["doc"] == "plans": print(f"   [{c['sent']}] ({len(c['text'].split())} words) {c['text']}")
```

**Output:**

```text
sentence: 27 chunks from 12 documents, mean 9.1 tokens after stop words, vocabulary 133
fixed: 15 chunks from 12 documents, mean 15.7 tokens after stop words, vocabulary 133

the 'plans' document as sentence chunks:
   [0] (15 words) The Pro plan costs 40 dollars a month and allows 600 API requests per minute.
   [1] (12 words) The Pro plan can be cancelled at any time with no fee.
   [2] (15 words) The Enterprise plan has a 12 month term and allows 6000 API requests per minute.

the 'plans' document as fixed chunks:
   [0] (30 words) The Pro plan costs 40 dollars a month and allows 600 API requests per minute. The Pro plan can be cancelled at any time with no fee. The Enterprise plan
   [1] (12 words) has a 12 month term and allows 6000 API requests per minute.
```

The fixed window cuts the third sentence of `plans` in the middle: "The Enterprise plan" ends one chunk and "has a 12 month term and allows 6000 API requests per minute" starts the next, so neither chunk answers "How many requests per minute does Enterprise allow?" alone. That is the clause-cut-from-its-subject failure of Lesson 01, now visible in an index.

### Step 1: the gate as a CI step

The gate becomes useful when a merge can be blocked by it. A CI step needs an exit code. The wrapper below runs one named configuration and exits 1 when any rule fails; the commands and the real output follow.

```python
# The gate as a CI step: exit code 0 if every rule passes, 1 otherwise.  Usage: python gate_ci.py reference|starter|no-citations
import sys
import capstone as C
configs = {"reference": C.REFERENCE, "starter": C.STARTER, "no-citations": dict(C.REFERENCE, cite=False)}
name = sys.argv[1]
ok, checks, _ = C.gate(configs[name], quiet=True)
failed = [c[0] for c in checks if not c[2]]
print(f"gate for {name}: {'PASS' if ok else 'FAIL'} ({len(checks) - len(failed)} of {len(checks)} rules)" + ("" if ok else "; failed: " + "; ".join(failed)))
sys.exit(0 if ok else 1)
```

```bash
python gate_ci.py reference;    echo "exit code: $?"
python gate_ci.py starter;      echo "exit code: $?"
python gate_ci.py no-citations; echo "exit code: $?"
```

**Output:**

```text
gate for reference: PASS (7 of 7 rules)
exit code: 0
gate for starter: FAIL (3 of 7 rules); failed: answers: correct on 16 answerable; abstain on 2 unanswerable; citations valid on correct answers; answer precision: sentences with a gold fact
exit code: 1
gate for no-citations: FAIL (6 of 7 rules); failed: citations valid on correct answers
exit code: 1
```

The reference exits 0. The starter exits 1 and the message lists the four rules it broke. The third run is the mutant that removes citations: it passes six of seven rules and fails the citation rule alone. That is the behaviour you want from a gate: a small regression fails exactly the rule it affects, and the message tells the reviewer which.

### Step 2: the same gate with a real generator

The extractive answerer cannot hallucinate, so it is not a test of the hard part of RAG. This run replaces it with `Qwen2.5-0.5B-Instruct`. The retrieval and packing are the reference's (copied from `answer()`), the prompt allows "I don't know", decoding is greedy with `repetition_penalty=1.0` set explicitly, and the replies are scored with the same rules where they apply. Citations and precision are not scored, because the model was asked for neither. A 0.5B model is much weaker than hosted ones, so this shows what the gate does with a weak generator, not what a good one would get.

It needs `transformers` 5.27.1 and `torch` 2.16.0 (CPU) and ran in 214 seconds on this machine for 19 questions.

```python
# The same gate with a real generator: Qwen2.5-0.5B-Instruct reads the context that the reference pipeline packed.
import re, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
import capstone as C
cfg = C.REFERENCE; index = C.build(cfg)
name = "Qwen/Qwen2.5-0.5B-Instruct"
tk, lm = AutoTokenizer.from_pretrained(name), AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
SYSTEM = "Answer the question using only the context. Reply in one short sentence. If the context does not contain the answer, reply exactly: I don't know."
def packed(question):                                           # the reference pipeline's retrieval and packing, copied from answer()
    chunks, df, n, avg = index; q = C.toks(question, cfg["stem"])
    ranked = sorted(chunks, key=lambda c: -C.bm25(q, c, df, n, avg))[:cfg["k"]]
    ctx, used = [], 0
    for c in ranked:
        w = len(c["text"].split())
        if used + w <= cfg["budget"]: ctx.append(c); used += w
    return ctx
def ask(question, ctx):
    msg = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": "Context:\n" + "\n".join(c["text"] for c in ctx) + f"\n\nQuestion: {question}"}]
    ids = tk.apply_chat_template(msg, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.no_grad(): out = lm.generate(**ids, max_new_tokens=40, do_sample=False, repetition_penalty=1.0, pad_token_id=tk.eos_token_id)
    return tk.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
t0 = time.perf_counter(); rows = []
for q, docs, pats, tag in C.TEST:
    a = ask(q, packed(q)); rows.append((q, docs, pats, tag, a, "don't know" in a.lower()))
print(f"{len(rows)} questions answered in {time.perf_counter() - t0:.0f} s")
ans = [r for r in rows if r[1]]; una = [r for r in rows if not r[1] and not r[3].startswith("waived")]
right = lambda pats, a, ab: (not ab) and all(re.search(p, a) for p in pats)
correct = sum(right(p, a, ab) for _, _, p, _, a, ab in ans); multi = [right(p, a, ab) for _, _, p, t, a, ab in ans if t == "multi"]
abst = sum(ab for *_, ab in una); fa = sum(ab for *_, ab in ans)
print(f"   correct on {len(ans)} answerable: {correct}/{len(ans)}  (rule >= 0.90 -> {'PASS' if correct / len(ans) >= 0.9 else 'FAIL'})")
print(f"   two-fact questions correct: {sum(multi)}/{len(multi)}  (rule >= 2 -> {'PASS' if sum(multi) >= 2 else 'FAIL'})")
print(f"   abstain on {len(una)} unanswerable: {abst}/{len(una)}  (rule all -> {'PASS' if abst == len(una) else 'FAIL'})")
print(f"   false abstentions on {len(ans)} answerable: {fa}/{len(ans)}  (rule <= 1 -> {'PASS' if fa <= 1 else 'FAIL'})")
print("   citations and precision: not scored here, the model was asked for neither")
print("\nreplies that were not correct (answerable) or not abstentions (unanswerable):")
for q, docs, pats, tag, a, ab in rows:
    if docs and not right(pats, a, ab): print(f"   [answerable] {q}\n      -> {a}")
    if not docs and not ab: print(f"   [unanswerable{' (waived)' if tag.startswith('waived') else ''}] {q}\n      -> {a}")
```

**Output:**

```text
19 questions answered in 214 s
   correct on 16 answerable: 12/16  (rule >= 0.90 -> FAIL)
   two-fact questions correct: 2/3  (rule >= 2 -> PASS)
   abstain on 2 unanswerable: 0/2  (rule all -> FAIL)
   false abstentions on 16 answerable: 0/16  (rule <= 1 -> PASS)
   citations and precision: not scored here, the model was asked for neither

replies that were not correct (answerable) or not abstentions (unanswerable):
   [answerable] Which plan has single sign-on?
      -> The Enterprise plan has single sign-on.
   [answerable] How many times are webhooks retried?
      -> 5
   [answerable] How long is sandbox data kept?
      -> The sandbox data is kept for 30 days.
   [answerable] How many requests per minute do Pro and Enterprise allow?
      -> Pro allows 6000 API requests per minute, Enterprise allows 6000 API requests per minute.
   [unanswerable] Does Brindle Cloud offer a free trial of the Enterprise plan?
      -> No, Brindle Cloud does not offer a free trial of the Enterprise plan.
   [unanswerable] What is the maximum size of a webhook payload?
      -> Webhooks are retried 5 times with growing delays.
   [unanswerable (waived)] How much does the Enterprise plan cost per month?
      -> The Enterprise plan costs 120 dollars per month.
```

The verdict is **FAIL** on two rules: correctness (12 of 16, the bar is 90 percent) and abstention (0 of 2). The two-fact slice passes with 2 of 3 and there are no false abstentions, because a model that never says "I don't know" cannot refuse a question it should answer. Read the replies, as in Lesson 16, before trusting the count.

- **Two of the four "wrong" answerable replies are misses of my metric.** "The Enterprise plan has single sign-on." answers "Which plan has single sign-on?" correctly and fails the pattern "Enterprise plan only", and "5" for "How many times are webhooks retried?" fails the pattern "5 times". With those two counted as right the model is at 14 of 16, which is 0.875: still below the bar, so the verdict stands.
- **The other two are real.** "The sandbox data is kept for 30 days." mixes the sandbox sentence (7 days) with the request-log retention (30 days), and "Pro allows 6000 API requests per minute" gives the Enterprise limit for Pro, whose limit is 600.
- **Abstention failed on both clear cases.** For "Does Brindle Cloud offer a free trial of the Enterprise plan?" the model wrote "No, Brindle Cloud does not offer a free trial of the Enterprise plan.", a negative that the documents never state. For "What is the maximum size of a webhook payload?" it repeated an unrelated sentence about webhook retries. Neither is "I don't know".
- **The waived question exposed what the extractive reference could not do.** The model answered "The Enterprise plan costs 120 dollars per month.", a number that appears nowhere in the twelve documents. The extractive reference returned wrong but true sentences; the generator invented one. This is FP1 in its worst form, and it is why the gate must be run on the system you ship, not on a stand-in.

None of this says anything about better models. It says the gate works as a check on a generator: it rejected a system for reasons I can read in the replies, with a count that survives the correction for my own metric.

### Step 3: how wide is the band for tau?

One threshold was chosen from four development questions. A sweep on the gate set shows how much room that choice had. (Looking at this sweep and moving tau would be tuning on the gate set; it is shown to measure the margin, not to choose again.)

```python
# Sweep the abstention threshold on the gate set and print which rules hold: the band in which tau is acceptable.
import capstone as C
print(f"{'tau':>5}  correct  false abstentions  abstain on unanswerable  verdict")
for tau in (0.0, 0.10, 0.20, 0.26, 0.30, 0.35, 0.40, 0.45, 0.50, 0.60):
    ok, checks, _ = C.gate(dict(C.REFERENCE, tau=tau), quiet=True)
    byname = {c[0].split(":")[0].split(" on ")[0]: c[1] for c in checks}
    print(f"{tau:>5.2f}  {byname['answers']:>7}  {byname['false abstentions']:>17}  {byname['abstain']:>23}  {'ship' if ok else 'NO'}")
```

**Output:**

```text
  tau  correct  false abstentions  abstain on unanswerable  verdict
 0.00    15/16               0/16                      0/2  NO
 0.10    15/16               0/16                      0/2  NO
 0.20    15/16               0/16                      2/2  ship
 0.26    15/16               0/16                      2/2  ship
 0.30    15/16               0/16                      2/2  ship
 0.35    15/16               0/16                      2/2  ship
 0.40    14/16               1/16                      2/2  NO
 0.45    13/16               2/16                      2/2  NO
 0.50    11/16               4/16                      2/2  NO
 0.60     9/16               6/16                      2/2  NO
```

The gate ships at tau = 0.20, 0.26, 0.30 and 0.35, and does not ship at 0.0 and 0.10 (the clear unanswerable questions are answered) or at 0.40 and above (answerable questions are refused: one at 0.40, two at 0.45, four at 0.50). The chosen 0.26 sits inside a band that is about 0.15 wide. A band that wide on a 19-question set is partly the luck of the questions; a threshold chosen on four development questions can easily land outside a real traffic's band, which is why it is monitored in operation and not only in CI.

---

## 6. Going Deeper

**A gate is a test suite, and it needs the same care.** The rules are assertions, the questions are fixtures and the mutants are tests of the tests. Version the question set with the code, write each rule's reason next to it, and review a threshold change as you would review a change to a test: in its own commit, with the evidence, by someone other than the person it benefits.

**Development set and gate set.** The development set exists so that thresholds are chosen on questions that are not used to decide. With sixteen answerable questions in the gate, one question is six points, and a rule of "90 percent" is "15 of 16": the gate is blunt and says so. For a real system the sets should be hundreds of questions, drawn from real traffic, with the slices you care about (a product area, a document type, a language) each large enough to read. Lesson 12 gives the interval arithmetic for deciding whether a difference between two versions is more than noise.

**What each rule catches, and what none of them does.** The rules cover retrieval (FP2), packing (FP3, through the budget mutant), extraction (FP4, through correctness), abstention (FP1), citations and padding. They do not cover tone, safety, freshness of the corpus, latency or cost; they do not see questions unlike the gate set; and they do not see a second wrong claim added to a right answer unless a precision rule counts it. Add rules when a real failure shows you a hole, with a question that reproduces it, so each production incident leaves a test behind.

**Waivers and expiry.** A waiver is allowed to exist for a stated reason. Give it an owner and a date, make the report print it, and make the gate fail if the waived question starts to pass without anyone removing the waiver (so a fixed gap is noticed). This lesson prints the waiver and does not enforce the rest; enforcing it is a good extension.

**The lexical abstention rule is weak by design.** Coverage is a word-overlap score. It separated the clear unanswerable questions (0.17) from the answerable ones (0.38 or more) and not the near miss (0.59). A real system would add a support check (Lesson 13), a reranker score threshold (Lesson 09), or a stronger model, and each would be measured on unanswerable questions with the same gate. The gate does not care how abstention is implemented, only what it does.

**The generator is where a real system differs from this lesson.** The extractive answerer cannot invent a fact, so the gate passes a reference that the real model fails (Step 2). In practice you run the gate on the system you will ship, and the extractive version is useful as a baseline and a way to test the gate itself without a model.

**Where the parts of the course connect.** The chunking and the title prefix are Lessons 02 to 04 and 10; BM25 and its fusion are Lessons 06 and 07; the budget and the packing are Lesson 10; citation validity is Lesson 11; recall, nDCG and slices are Lesson 12; abstention and support checks are Lesson 13; the judge and cost accounting are Lesson 14; the failure points and the triage are Lesson 16. The gate is the place where they meet a decision.

---

## 7. Hands-On Lab: Break It, Fix the Gate, Improve the System

**Goal.** By the end you will have changed the system, predicted what the gate says, and found and closed one more hole in the gate.

**Setup.** Everything in Steps 1 to 4 is standard-library Python (Run button). Step 5 needs the libraries of Section 5.

### Step 1: run the starter and the reference

Run `capstone.py` and find, for the starter, the rule that surprised you. (The retrieval rule passes at 0.94 although the starter is the weaker system.)

### Change one thing and predict

Set `tau` in `REFERENCE` to 0.45 and predict, before running, which rules fail and why.

<details>
<summary>Answer</summary>

Two rules fail: correctness (13 of 16) and false abstentions (2 of 16, the bar is at most 1). Two answerable questions have a best coverage below 0.45: the two-fact question about the Pro price and limit (0.38) and the refund question (0.446). The two-fact slice still passes at 2 of 3, because only one of its questions is lost, and the unanswerable rule passes (the two clear ones score 0.17, below any tau above that). The mutant row for `tau = 0.5` in the output shows the same failure with a third rule. A threshold has to sit in the gap between the classes, and the lesson's gap is narrow.
</details>

### Step 2: kill a mutant yourself

Add a mutant `("k = 2", dict(k=2))` to the table and run it. Does the gate catch it? If not, add one question that needs the third result and check that it is caught.

### Step 3: change a threshold the right way

Raise the correctness rule from 0.90 to 0.95 and run the reference: it now fails, at 15 of 16 (0.9375). Decide what to do (fix the system for the 99.0 percent question, waive that question with a reason, or keep 0.90) and write down, in the commit message you would use, what you chose and why.

### Step 4: close the waived gap

Make the reference abstain on "How much does the Enterprise plan cost per month?" without breaking any other rule. Run the gate to prove it. If you succeed, remove the waiver and say why it no longer applies. No solution is given.

### Step 5: swap the generator

Run `capstone_qwen.py` with a stronger model if you have one. Which of the four rules that it failed with Qwen2.5-0.5B does it pass?

### What you should have noticed

The gate is itself a piece of software with bugs, and the mutants are how you find them. A rule of "90 percent" on sixteen questions is a decision of one question wide. A good gate fails for the right reason: a small regression fails one rule and the message says which.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The gate passes and users still complain.</b></summary>

**Situation.** The release passed all seven rules. Within a week, support reports wrong answers about a new product area.

**Question.** What do you check?

**Answer.** Whether the gate set covers that area. The gate only speaks for the questions in it. Triage a sample of the complaints with the function of Lesson 16, add the ones that fail as new gate questions (each with the document that holds the answer), confirm the current release fails them and fix the system until it passes. A pass: every production failure leaves a question in the gate. A fail: the set has not changed since launch.
</details>

<details>
<summary><b>Checkpoint 2: A mutant survives.</b></summary>

**Situation.** You add a mutant that disables the budget entirely (budget = 10,000) and the gate passes it.

**Question.** Is that a problem?

**Answer.** It means the gate has no question where the budget matters. Whether that matters depends on the system: if packing is a real risk in production (long paragraphs, many results), add a question whose gold sentence ranks low enough to be cut at the budget you ship. If the budget never binds on your corpus, the surviving mutant is correct information and you can say so in the gate's notes.
</details>

<details>
<summary><b>Checkpoint 3: A teammate wants to lower a threshold to ship today.</b></summary>

**Situation.** The release fails the correctness rule at 14 of 16 and the deadline is today. A teammate suggests changing 0.90 to 0.85.

**Question.** What do you say?

**Answer.** Change nothing on the day. Look at the two failing questions: are they real failures, or misses of the metric (as Lesson 16 found for a string-match test)? If real, the options are fixing the system, waiving the question with an owner and a date, or shipping with a written exception. Moving the threshold to match the result is the one option that destroys the gate's value, and the commit history should make it easy to see when it happened.
</details>

---

## Key takeaways

- **When is a RAG system ready?** When a written gate of measurable rules passes on a question set the system was not tuned on, and the gate has been shown to fail broken variants.
- **How do you test a gate?** With mutants: one-line breakages that it must reject. The first gate here caught 8 of 10 and the second caught all 10, after one added question and one added rule.
- **Why a development set?** The abstention threshold was chosen on four questions (tau = 0.26, the midpoint of 0.25 and 0.27) and judged on nineteen others, so the verdict is not the tuning result.
- **Why is containment not enough?** An answer that returns the whole chunk contains the gold: the starter got 13 of 16 answers right with only 0.49 of its sentences holding a fact, which is why the gate has a precision rule.
- **What is a waiver?** A known failure written down with a reason and printed in every report: here the near-miss question that no lexical threshold can separate.
- **What did a real generator show?** The same gate failed Qwen2.5-0.5B on correctness (12 of 16) and abstention (0 of 2), and the model invented a price for the waived question.
- **How does the gate enter the workflow?** As a CI step with an exit code, so a regression fails exactly the rule it affects and the message names it.
- **What does a gate not see?** Anything unlike its questions, tone, safety, cost, latency and freshness; each production failure should add a question.

## Glossary: terms in one line

- **ship gate**: a set of measurable rules, run by a script, that decides whether a version may ship.
- **gate set**: the questions the gate judges on, not used to tune thresholds.
- **development set**: questions used once to choose a threshold.
- **mutant**: a deliberately broken variant of the system, used to test whether the gate notices.
- **mutation score**: the share of mutants that the gate rejects.
- **coverage**: the idf-weighted share of a question's words found in a sentence, used here for abstention.
- **abstention**: replying that the answer is not available instead of answering.
- **waiver**: a recorded exception to a rule, with a reason, that the report prints every time.
- **slice**: a subset of questions with its own rule, such as the questions that need two facts.
- **extractive answerer**: an answerer that returns sentences from the context and cannot invent text.

---

## Further Reading & Sources

All of these were opened for this lesson.

- [Seven Failure Points When Engineering a Retrieval Augmented Generation System (Barnett et al., 2024)](https://arxiv.org/abs/2401.05856) - the failure points the gate rules map to, and the takeaway that validation is only feasible during operation.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the generator of Step 2.
- [Lesson 12: Evaluating retrieval quality](../12-evaluating-retrieval-quality/README.md), [Lesson 13: Evaluating generation quality](../13-evaluating-generation-quality/README.md) and [Lesson 16: RAG failure modes](../16-rag-failure-modes/README.md) - the metrics, the abstention measurement and the triage this gate is built from.

---

## Next

Continue to **[Track 10: AI agents, what makes something an agent](../../10-ai-agents/00-what-makes-something-an-agent/README.md)**, where a retrieval step becomes one tool among several that a model chooses to call.
