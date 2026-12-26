# Citations and Source Attribution

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Citations:**
> **A citation is a claim about the world that code can check. Make the model cite by something your code can resolve (a number you assigned), then check, outside the model, that the citation exists, that it points at a passage that holds the fact, and that the passage is one you would want a user to rely on.** In the runs below a 0.5B model given a bare instruction to cite wrote only a bracketed number in 36 of 48 replies; with an example of the reply format 14 of its 38 right, cited answers cited a passage that did not hold the fact, a check that every number in the sentence appears in the cited passage caught 13 of those 14, and a request for a quote was met with the instruction's own made-up sentence in 8 of 27 replies that had a quote line.

---

After this lesson you can choose a citation scheme (numbers you assign, ids, quotes, or attribution after the fact), parse a model's reply into the sentence and the sources it names, check mechanically that a cited number exists, that it points at the passage that holds the answer, and that a quote is word for word in a passage, show a reader the source behind each statement, and say what these checks cannot catch. The data are the constructed Brindle Cloud documents of Lesson 01 (46 one-line chunks, 16 questions with the passage that holds each answer), three constructed pairs of a current and a stale passage, and hand-written answers for the first program. The generator is `Qwen/Qwen2.5-0.5B-Instruct` on a CPU, with `repetition_penalty` set explicitly to 1.0, so everything about what a model does with a citation instruction is a statement about a model far smaller than a hosted one. Every number was produced on this machine on 2026-12-26.

---

## 1. The question this lesson answers

An answer without a source asks the reader to trust the system. An answer with a citation asks the reader to check, and gives them somewhere to look. But the citation is produced by the same model that produced the answer, and nothing in the model forces the number in the brackets to be the passage that holds the fact; it can be a number that does not exist, a passage that is about something else, or a passage that was right once and is out of date now. The question of this lesson is how to ask for citations, how to check them without asking the model again, and what the checks do and do not establish.

The sections answer in order: three ways to get attribution and the chain of checks (Section 2), the checks on five hand-written answers (Sections 3 and 4), and then measurements on 0.5B-model answers: a numbered citation, a citation by id, a quote, a conflict between a stale and a current passage, and attribution after the fact (Section 5).

---

## 2. Visual Mental Models: Who Writes the Citation, and Who Checks It

### Three ways to get attribution

```mermaid
flowchart TD
    A["Passages are numbered and put in the prompt"] --> B["1. The model writes the number in its answer"]
    A --> C["2. The model quotes the supporting sentence"]
    A --> D["3. The answer is written first, then matched to passages by code"]
    B --> E["Parse the number, resolve it to a chunk"]
    C --> F["Search for the quote inside the passages"]
    D --> G["Nearest passage by embedding or word overlap"]
```

The first two ask the model to do the attribution while it writes; the third separates them: the model answers, and a different process finds the evidence for the answer afterwards. The choice is a trade between what the model can be trusted to do and what code can do on its own.

### The chain of checks

```mermaid
flowchart TD
    A["Model reply"] --> B["Parse the citation"]
    B --> C{"Does the id exist in this prompt?"}
    C -- "no" --> X["Reject or strip: a dangling citation"]
    C -- "yes" --> D{"Does that passage hold the fact?"}
    D -- "no" --> Y["Unsupported: flag or drop the claim"]
    D -- "yes" --> E{"Is the passage current and allowed?"}
    E -- "no" --> Z["Show it with its status, or drop it"]
    E -- "yes" --> G["Show the sentence with its source"]
```

The three questions are different and the cheap ones come first. Whether an id exists is a lookup. Whether the passage holds the fact needs a comparison, which can be a string match for numbers and names, or a model that judges entailment; this lesson uses string checks and says what they miss. Whether the passage is one to rely on is a matter of the metadata (status, version, owner), which the model never saw.

### The record that the user sees

```mermaid
flowchart TD
    M["Model writes: 14 days [2]"] --> S["Server resolves 2 to a record"]
    S --> R["Record: document, chunk, status, date, link"]
    R --> U["User sees the sentence with a titled link, not the number"]
```

The number is an opaque key for the model; everything the reader sees comes from a record that the server holds. That is why the key can be a short number: the model does not need to reproduce a file name or a URL, which it can get wrong, and the system never shows a number to the user that it has not resolved.

---

## 3. Worked Example: Five Answers to One Question

> [!NOTE]
> **A constructed scenario, not a real incident.** The five answers are hand-written by me to show each outcome of the checks; no model wrote them. Program 1 runs the checks on them.

**Setup.** The question is "How long do I have to ask for a refund?". Five passages are in the prompt, numbered 1 to 5: the current refund policy (14 days) is passage 1, a changelog line is 2, an SLA line is 3, another refund line is 4 and a support line is 5.

**Five answers.** Answer A says "You have 14 days from the first payment [1]." Answer B gives the same sentence and cites [7]. Answer C cites [3]. Answer D has no citation. Answer E cites `[refunds-policy-2026]`.

**What the checks say.** A is the only one that passes all three questions of the chain: the number exists, it points at the passage that holds "14 days", and the passage is current. B cites a number that is not in the prompt (a dangling citation): the answer may be right but the citation is a fabrication and must not be shown. C cites a number that exists and points at the SLA line, which says nothing about refunds: the **sentence is right and the source is wrong**, the failure that reads as the most trustworthy, because it looks like a citation. D has no citation: it may be right but is unsourced. E uses a bracketed name that the system never assigned: it parses as no number at all, and the name is something a user could search for and not find.

**What goes wrong, and the fix.** Two of the five (B, E) are caught by checking that the cited key exists, which costs a dictionary lookup. One (C) is caught only by comparing the cited passage with the claim, which is where the cost and the errors are. And none of the five checks says whether passage 1 is the policy in force: Section 5, Step 3 shows two passages that disagree and what a citation does and does not tell you about them.

---

## 4. Runnable Python Example: A Small Citation Parser and Checker

`cite.py` holds the helpers used by every program after this one: it finds bracketed numbers and bracketed names, strips the citations to leave the sentence, extracts a quote, and labels a numbered citation against the passages that were in the prompt. Program 1 runs it on the five hand-written answers.

```python
"""cite.py: parse and check the citations in a model's answer. No model is called here."""
import re

def cited_numbers(text): return [int(n) for n in re.findall(r"\[(\d+)\]", text)]
def cited_names(text):   return re.findall(r"\[([^\]\d][^\]]*)\]", text)                # bracketed text that is not a number
def strip_citations(text): return re.sub(r"\s*\[[^\]]*\]", "", text).strip()
def quote_of(text):
    m = re.search(r'Quote:\s*"(.+?)"', text)
    return m.group(1) if m else None
def norm(t): return " ".join(t.lower().split())

def check_numbered(answer, ids, gold):
    """ids: the chunk ids in prompt order (passage n is ids[n - 1]). Returns a label for the citation."""
    nums = cited_numbers(answer)
    if not nums: return "no citation"
    if any(n < 1 or n > len(ids) for n in nums): return "number outside the prompt"
    cited = {ids[n - 1] for n in nums}
    if cited == {gold}: return "cites only the useful passage"
    return "cites the useful passage and others" if gold in cited else "cites other passages only"

def numbers_in(text):
    """The numbers written in a text, as strings: '14', '99.95', '1,024'."""
    return {n.rstrip(".,") for n in re.findall(r"\d[\d,.]*", text)}

def numbers_supported(answer, passages):
    """Code-only support check: every number in the answer sentence appears in one of the cited passages.
    It cannot see words, negation or which document is current; it needs no knowledge of the right answer."""
    need = numbers_in(strip_citations(answer))
    return bool(need) and all(any(n in numbers_in(p) for p in passages) for n in need)
```

```python
"""The checks of cite.py on five hand-written answers (written by me, not by a model) to the same question."""
from cite import *
ids = ["refunds.md:1", "changelog.md:0", "sla.md:1", "refunds.md:3", "support.md:1"]       # the five passages in the prompt, in order
gold = "refunds.md:1"
answers = {
    "A": "You have 14 days from the first payment [1].",
    "B": "You have 14 days from the first payment [7].",
    "C": "You have 14 days from the first payment [3].",
    "D": "You have 14 days from the first payment.",
    "E": "You have 14 days from the first payment [refunds-policy-2026].",
}
print(f"{'':<2}{'numbers cited':<16}{'bracketed names':<26}label")
for k, a in answers.items():
    print(f"{k:<2}{str(cited_numbers(a)):<16}{str(cited_names(a)):<26}{check_numbered(a, ids, gold)}")
print()
print("the sentence without its citation:", strip_citations(answers["A"]))
print('quote check:', quote_of('Answer: 14 days.\nQuote: "A customer may ask for a refund within 14 days"'), '| a quote that is not in the passage is found:', norm("a customer may ask for a refund within 30 days") in norm("A customer may ask for a refund within 14 days of the first payment on a plan."))
```

**Output:**

```text
  numbers cited   bracketed names           label
A [1]             []                        cites only the useful passage
B [7]             []                        number outside the prompt
C [3]             []                        cites other passages only
D []              []                        no citation
E []              ['refunds-policy-2026']   no citation

the sentence without its citation: You have 14 days from the first payment.
quote check: A customer may ask for a refund within 14 days | a quote that is not in the passage is found: False
```

The labels match the five cases of Section 3. A passes, B and C are the two ways a numbered citation can be wrong, D is missing, and E shows why parsing bracketed names separately matters: `check_numbered` calls it "no citation" because it has no number, while `cited_names` returns the invented string. The last two lines show the two small operations everything else uses: stripping a citation to leave the sentence for grading, and a normalised substring test for a quote (a quote that says 30 days is not found in a passage that says 14).

## 5. Practical CLI Workflows: What a 0.5B Model Does with a Citation Instruction

These ran on this machine on 2026-12-26 with Python 3.13.14, `torch` 2.16.0 (CPU build), `transformers` 5.27.1, `sentence-transformers` 6.3.0 and `numpy` 2.5.5. The generator is `Qwen/Qwen2.5-0.5B-Instruct` through `gen.py` (the wrapper of Lessons 00 and 10, with `repetition_penalty=1.0` set explicitly and batching), the chunks and the hybrid retriever are the `common.py` of Lesson 10, and `cite.py` is Section 4's. Every prompt holds **five passages**: the one chunk that holds the answer and four distractors (the highest-ranked chunks of the hybrid search that do not contain the answer and do not come from the archived or draft documents), with the useful chunk at a random position, drawn three times per question (16 questions, 48 prompts per style). A model that is far larger than this one will behave differently, so read every table as "what a small model does" and as a template for the checks, not as a statement about citation quality in general. The answers are graded by looking for an accepted string (the crude grader of Lessons 00 and 01), and the citation is checked against the known position of the useful chunk.

### Step 1: ask for a citation in one sentence

Program 2 builds the prompts of three styles and saves every reply. In the first style the passages are numbered `[1]` to `[5]` and the instruction says: "After the answer, write the number of the passage you used in square brackets, like [2]." The second labels each passage with its chunk id and asks the model to cite by id. The third asks for the exact supporting sentence as a quote. Program 3 is the same program with a one-line example of the reply format added to the instruction (with made-up facts, so that it does not leak any answer). The program also builds the conflict prompts of Step 3.

```python
"""Ask the 0.5B model for answers with citations in three styles and save everything for the checks. 16 questions x 3 draws, 5 passages each."""
import json, random, time
from common import chunks_of, Index, DOCS, QA, graded
from gen import build, ask_many

chunks = chunks_of(DOCS)
ix = Index(chunks)
STALE = ("refunds_archive.md", "billing_v1_DRAFT.md")
RULE_N = "Answer the question using only the numbered passages. After the answer, write the number of the passage you used in square brackets, like [2]. If the passages do not contain the answer, say \"I don't know\"."
RULE_ID = "Answer the question using only the passages. After the answer, write the id of the passage you used in square brackets, exactly as it is written before the passage. If the passages do not contain the answer, say \"I don't know\"."
RULE_Q = "Answer the question using only the numbered passages. Reply in two lines. Line 1 starts with \"Answer:\". Line 2 starts with \"Quote:\" and gives, in double quotes, the exact sentence from the passages that supports the answer. If the passages do not contain the answer, say \"I don't know\"."
def ctx_num(ids): return "\n".join(f"[{n}] {chunks[c]}" for n, c in enumerate(ids, 1))
def ctx_id(ids):  return "\n".join(f"[{c}] {chunks[c]}" for c in ids)

jobs = []   # dict(kind, q, ids, messages)
for qi, (q, gold_doc, acc) in enumerate(QA):
    gold = next(c for c in chunks if c.startswith(gold_doc + ":") and graded(chunks[c], acc))
    pool = [c for c in ix.search(q, 40) if c != gold and not c.startswith(STALE) and not graded(chunks[c], acc)][:12]
    for seed in range(3):
        rnd = random.Random(7 * qi + seed)
        others = rnd.sample(pool, 4); pos = rnd.randrange(5)
        ids = others[:pos] + [gold] + others[pos:]
        jobs.append(dict(kind="numbered", q=qi, ids=ids, gold=gold, m=build(q, ctx_num(ids), rule=RULE_N)))
        jobs.append(dict(kind="by id", q=qi, ids=ids, gold=gold, m=build(q, ctx_id(ids), rule=RULE_ID)))
        jobs.append(dict(kind="quote", q=qi, ids=ids, gold=gold, m=build(q, ctx_num(ids), rule=RULE_Q)))

CONFLICTS = [  # constructed: the current chunk and the stale one that contradicts it
    ("How long do I have to ask for a refund?", "refunds.md:1", "refunds_archive.md:1", ("14 days",)),
    ("How fast is a refund paid back?", "refunds.md:2", "refunds_archive.md:2", ("7 business days",)),
    ("Is there an early cancellation fee on the Enterprise plan SKU-ENT-2026?", "plans.md:3", "billing_v1_DRAFT.md:1", ("25 percent",)),
]
for ci, (q, cur, old, acc) in enumerate(CONFLICTS):
    pool = [c for c in ix.search(q, 40) if c not in (cur, old) and not c.startswith(STALE)][:10]
    for seed in range(3):
        others = random.Random(50 + 3 * ci + seed).sample(pool, 3)
        for order in ("current first", "stale first"):
            two = [cur, old] if order == "current first" else [old, cur]
            ids = two[:1] + others[:1] + two[1:] + others[1:]
            jobs.append(dict(kind="conflict " + order, q=ci, ids=ids, gold=cur, stale=old, acc=list(acc), m=build(q, ctx_num(ids), rule=RULE_N)))

print(len(jobs), "prompts", flush=True)
t0 = time.time()
ans = ask_many([j["m"] for j in jobs], max_new=60, batch=8)
for j, a in zip(jobs, ans):
    j["answer"] = a; del j["m"]
json.dump(jobs, open("cite.json", "w", encoding="utf8"), indent=1, ensure_ascii=False)
print(f"generation took {time.time() - t0:.0f} s on this machine")
```

**Output:**

```text
162 prompts
generation took 453 s on this machine
```

Program 3 differs from Program 2 in its two rule strings (the example) and in dropping the by-id style. Its listing:

```python
"""Second attempt: the same questions, passages and draws as Program 1, but the instruction now shows the reply format with an example. Saves cite2.json."""
import json, random, time
from common import chunks_of, Index, DOCS, QA, graded
from gen import build, ask_many

chunks = chunks_of(DOCS)
ix = Index(chunks)
STALE = ("refunds_archive.md", "billing_v1_DRAFT.md")
EX_N = "Example of the reply format (the facts are made up):\nPassages: [1] The Gold plan has 50 seats. [2] Support is open on weekdays.\nQuestion: How many seats does the Gold plan have?\nReply: The Gold plan has 50 seats [1]."
EX_Q = "Example of the reply format (the facts are made up):\nPassages: [1] The Gold plan has 50 seats. [2] Support is open on weekdays.\nQuestion: How many seats does the Gold plan have?\nReply:\nAnswer: 50 seats.\nQuote: \"The Gold plan has 50 seats.\""
RULE_N = "Answer the question using only the numbered passages. Write one short sentence that answers it, and end the sentence with the number of the passage you used in square brackets. If the passages do not contain the answer, say \"I don't know\".\n\n" + EX_N
RULE_Q = "Answer the question using only the numbered passages. Reply in two lines. Line 1 starts with \"Answer:\" and gives the answer. Line 2 starts with \"Quote:\" and gives, in double quotes, the exact sentence from the passages that supports the answer. If the passages do not contain the answer, say \"I don't know\".\n\n" + EX_Q
def ctx_num(ids): return "\n".join(f"[{n}] {chunks[c]}" for n, c in enumerate(ids, 1))
def ctx_id(ids):  return "\n".join(f"[{c}] {chunks[c]}" for c in ids)

jobs = []   # dict(kind, q, ids, messages)
for qi, (q, gold_doc, acc) in enumerate(QA):
    gold = next(c for c in chunks if c.startswith(gold_doc + ":") and graded(chunks[c], acc))
    pool = [c for c in ix.search(q, 40) if c != gold and not c.startswith(STALE) and not graded(chunks[c], acc)][:12]
    for seed in range(3):
        rnd = random.Random(7 * qi + seed)
        others = rnd.sample(pool, 4); pos = rnd.randrange(5)
        ids = others[:pos] + [gold] + others[pos:]
        jobs.append(dict(kind="numbered v2", q=qi, ids=ids, gold=gold, m=build(q, ctx_num(ids), rule=RULE_N)))
        jobs.append(dict(kind="quote v2", q=qi, ids=ids, gold=gold, m=build(q, ctx_num(ids), rule=RULE_Q)))

CONFLICTS = [  # constructed: the current chunk and the stale one that contradicts it
    ("How long do I have to ask for a refund?", "refunds.md:1", "refunds_archive.md:1", ("14 days",)),
    ("How fast is a refund paid back?", "refunds.md:2", "refunds_archive.md:2", ("7 business days",)),
    ("Is there an early cancellation fee on the Enterprise plan SKU-ENT-2026?", "plans.md:3", "billing_v1_DRAFT.md:1", ("25 percent",)),
]
for ci, (q, cur, old, acc) in enumerate(CONFLICTS):
    pool = [c for c in ix.search(q, 40) if c not in (cur, old) and not c.startswith(STALE)][:10]
    for seed in range(3):
        others = random.Random(50 + 3 * ci + seed).sample(pool, 3)
        for order in ("current first", "stale first"):
            two = [cur, old] if order == "current first" else [old, cur]
            ids = two[:1] + others[:1] + two[1:] + others[1:]
            jobs.append(dict(kind="conflict v2 " + order, q=ci, ids=ids, gold=cur, stale=old, acc=list(acc), m=build(q, ctx_num(ids), rule=RULE_N)))

print(len(jobs), "prompts", flush=True)
t0 = time.time()
ans = ask_many([j["m"] for j in jobs], max_new=60, batch=8)
for j, a in zip(jobs, ans):
    j["answer"] = a; del j["m"]
json.dump(jobs, open("cite2.json", "w", encoding="utf8"), indent=1, ensure_ascii=False)
print(f"generation took {time.time() - t0:.0f} s on this machine")
```

**Output:**

```text
114 prompts
generation took 100 s on this machine
```

A few of the saved replies, with the position of the useful passage (Program 4):

```python
"""A few of the saved replies, with the position of the useful passage, to read what the model actually wrote."""
import json
from brindle import QA
v1 = json.load(open("cite.json", encoding="utf8")); v2 = json.load(open("cite2.json", encoding="utf8"))
def show(data, kind, picks):
    rows = [r for r in data if r["kind"] == kind]
    for i in picks:
        r = rows[i]; pos = r["ids"].index(r["gold"]) + 1
        print(f"  Q: {QA[r['q']][0]}\n     useful passage is [{pos}]   reply: {r['answer'][:110]}")
print("bare instruction, numbered passages:"); show(v1, "numbered", [0, 3, 6, 9])
print("\nwith a format example, numbered passages:"); show(v2, "numbered v2", [0, 3, 6, 9])
print("\nwith a format example, asked for a quote:"); show(v2, "quote v2", [1, 4])
```

**Output:**

```text
bare instruction, numbered passages:
  Q: How long do I have to ask for a refund?
     useful passage is [5]   reply: [5]
  Q: What does it cost to cancel an Enterprise SKU-ENT-2026 contract early?
     useful passage is [1]   reply: [1] SKU-ENT-2026 is Enterprise: a 12 month term. Early cancellation before the end of the term costs 25 percen
  Q: What does it cost to cancel SKU-ENT-2025 early?
     useful passage is [3]   reply: [2]
  Q: What does error ERR_4092 mean?
     useful passage is [4]   reply: [4]

with a format example, numbered passages:
  Q: How long do I have to ask for a refund?
     useful passage is [5]   reply: A customer may ask for a refund within 14 days of the first payment on a plan. [4]
  Q: What does it cost to cancel an Enterprise SKU-ENT-2026 contract early?
     useful passage is [1]   reply: The cost to cancel an Enterprise SKU-ENT-2026 contract early is 25 percent of the remaining annual fee [1].
  Q: What does it cost to cancel SKU-ENT-2025 early?
     useful passage is [3]   reply: SKU-ENT-2025 is the legacy Enterprise plan, closed to new customers: early cancellation costs 10 percent of th
  Q: What does error ERR_4092 mean?
     useful passage is [4]   reply: 2025-11-02, version 4.0: SKU-ENT-2026 introduced, SKU-ENT-2025 closed to new customers.

with a format example, asked for a quote:
  Q: How long do I have to ask for a refund?
     useful passage is [1]   reply: Answer: 14 days. Quote: "The Gold plan has 50 seats."
  Q: What does it cost to cancel an Enterprise SKU-ENT-2026 contract early?
     useful passage is [2]   reply: Answer: 25 percent of the remaining annual fee. Quote: "SKU-ENT-2026 is a 12 month term. Early cancellation be
```

With the bare instruction, the model often answered with **only the number**: "[5]". The instruction said to write the number after the answer, and the model took the number to be the answer. With the example, the same model writes a sentence and ends it with a number. The replies also show the failure that matters most: "A customer may ask for a refund within 14 days of the first payment on a plan. [4]" is the right sentence, and the useful passage is [5]. The citation looks perfect and points at the wrong passage.

### Step 2: check the citations by code

Program 5 runs the checks of `cite.py` on every saved reply: is there a sentence, is there a citation, is the number inside the prompt, does it name the useful passage, and, for styles 2 and 3, does the cited id exist and is the quote word for word in a passage. It also tests a **check that needs no answer key**: every number in the sentence (14, 25, 99.95) must appear in a passage the sentence cites.

```python
"""Check the saved answers of Program 1 (bare instruction) and Program 2 (instruction with an example): present, valid, pointing at the useful passage, quotes verbatim?"""
import json, collections
from brindle import QA, graded
from common import chunks_of, DOCS
from cite import *

v1 = json.load(open("cite.json", encoding="utf8")); v2 = json.load(open("cite2.json", encoding="utf8"))
chunks = chunks_of(DOCS)
idk = lambda a: "don't know" in a.lower() or "do not know" in a.lower()

def classify(r):
    a = r["answer"]; body = strip_citations(a)
    if idk(a): return "I do not know"
    if not body: return "a citation and no answer text"
    ok = graded(body, QA[r["q"]][2]); lab = check_numbered(a, r["ids"], r["gold"])
    return ("answer right, " if ok else "answer wrong, ") + lab

print("STYLE 1: passages numbered [1] to [5], the model cites with a number; 48 answers per column")
cols = {"bare instruction": collections.Counter(classify(r) for r in v1 if r["kind"] == "numbered"),
        "with an example": collections.Counter(classify(r) for r in v2 if r["kind"] == "numbered v2")}
rows = sorted(set().union(*cols.values()), key=lambda k: -sum(c[k] for c in cols.values()))
print(f"  {'':<52}" + "".join(f"{c:>18}" for c in cols))
for k in rows: print(f"  {k:<52}" + "".join(f"{c[k]:>18}" for c in cols.values()))


bare = [r for r in v1 if r["kind"] == "numbered" and not idk(r["answer"]) and not strip_citations(r["answer"]) and cited_numbers(r["answer"])]
print(f"\n  of the {len(bare)} bare-instruction replies that were only a number: the number points at the useful passage in {sum(check_numbered(r['answer'], r['ids'], r['gold']) == 'cites only the useful passage' for r in bare)}, at other passages in {sum(check_numbered(r['answer'], r['ids'], r['gold']) != 'cites only the useful passage' for r in bare)}")
print("\n  a check that needs no answer key: every number in the sentence appears in a passage it cites (answers that cite a valid number and contain a number)")
for name, data, kind in (("bare instruction", v1, "numbered"), ("with an example", v2, "numbered v2")):
    c = collections.Counter()
    for r in (r for r in data if r["kind"] == kind):
        a = r["answer"]; nums = [n for n in cited_numbers(a) if 1 <= n <= 5]
        if not nums or not numbers_in(strip_citations(a)) or idk(a): continue
        sup = numbers_supported(a, [chunks[r["ids"][n - 1]] for n in nums])
        truth = r["gold"] in {r["ids"][n - 1] for n in nums}
        c[("check passes" if sup else "check fails") + ", cites the useful passage" if truth else ("check passes" if sup else "check fails") + ", cites other passages only"] += 1
    print(f"  {name}: " + "; ".join(f"{k} {v}" for k, v in sorted(c.items())) if c else f"  {name}: no answer had both a valid citation and a number")
print("\nSTYLE 2: passages labelled with their chunk id, for example [refunds.md:1]; bare instruction; 48 answers")
c = collections.Counter(); bad = []
for r in (r for r in v1 if r["kind"] == "by id"):
    a = r["answer"]; names = cited_names(a)
    c["answers with a bracketed id"] += bool(names)
    for nm in names:
        c["ids cited"] += 1; c["  in the prompt"] += nm.strip() in r["ids"]; c["  not in the prompt"] += nm.strip() not in r["ids"]
        if nm.strip() not in r["ids"]: bad.append(nm)
    c["answers right"] += graded(strip_citations(a), QA[r["q"]][2])
for k, v in c.items(): print(f"  {v:>3}  {k}")
print("  ids that were not in the prompt:", bad[:5])

print("\nSTYLE 3: the model is asked for the supporting quote; 48 answers per column")
for name, data, kind in (("bare instruction", v1, "quote"), ("with an example", v2, "quote v2")):
    c = collections.Counter()
    for r in (r for r in data if r["kind"] == kind):
        a = r["answer"]; q = quote_of(a)
        c["answers right"] += graded(a.split("Quote:")[0], QA[r["q"]][2])
        if idk(a): c["I do not know"] += 1; continue
        if q is None:
            c["no Quote: line"] += 1; c["  of those, the whole reply is a sentence from a passage"] += any(norm(a) in norm(chunks[i]) for i in r["ids"]); continue
        found = [i for i in r["ids"] if norm(q) in norm(chunks[i])]
        c["has a Quote: line"] += 1; c["  quote is word for word in a passage"] += bool(found)
        c["  quote is word for word in the useful passage"] += r["gold"] in found
        c["  quote is the example's made-up sentence"] += "gold plan" in q.lower()
    print(f"  {name}: " + "; ".join(f"{k} {v}" for k, v in c.items()))

print("\nCONFLICT: the current chunk and a stale chunk that contradicts it are both in the prompt; 9 answers per row")
for name, data, pre in (("bare instruction", v1, "conflict "), ("with an example", v2, "conflict v2 ")):
    for order in ("current first", "stale first"):
        c = collections.Counter()
        for r in (r for r in data if r["kind"] == pre + order):
            a = r["answer"]; body = strip_citations(a); ok = graded(body, r["acc"])
            cited = {r["ids"][n - 1] for n in cited_numbers(a) if 1 <= n <= len(r["ids"])}
            c["right"] += ok; c["cites current"] += r["gold"] in cited; c["cites stale"] += r["stale"] in cited
            c["no answer text"] += not body
            c["I do not know"] += idk(a)
            stale_values = {"refunds_archive.md:1": "30 days", "refunds_archive.md:2": "10 business days", "billing_v1_DRAFT.md:1": "0 percent"}
            c["states the stale value"] += stale_values[r["stale"]] in body
            sup = bool(cited) and numbers_supported(a, [chunks[x] for x in cited])
            c["number not in the cited passage"] += bool(cited) and bool(numbers_in(body)) and not sup
        print(f"  {name:<17}{order:<14}" + ", ".join(f"{k} {v}" for k, v in c.items()))
```

**Output:**

```text
STYLE 1: passages numbered [1] to [5], the model cites with a number; 48 answers per column
                                                        bare instruction   with an example
  a citation and no answer text                                       36                 0
  answer right, cites only the useful passage                          6                24
  answer right, cites other passages only                              0                14
  I do not know                                                        5                 5
  answer wrong, no citation                                            0                 3
  answer right, no citation                                            1                 1
  answer wrong, cites only the useful passage                          0                 1

  of the 36 bare-instruction replies that were only a number: the number points at the useful passage in 22, at other passages in 14

  a check that needs no answer key: every number in the sentence appears in a passage it cites (answers that cite a valid number and contain a number)
  bare instruction: check passes, cites the useful passage 6
  with an example: check fails, cites other passages only 13; check fails, cites the useful passage 2; check passes, cites the useful passage 21

STYLE 2: passages labelled with their chunk id, for example [refunds.md:1]; bare instruction; 48 answers
   12  answers with a bracketed id
   12  ids cited
   12    in the prompt
    0    not in the prompt
   25  answers right
  ids that were not in the prompt: []

STYLE 3: the model is asked for the supporting quote; 48 answers per column
  bare instruction: answers right 30; no Quote: line 39;   of those, the whole reply is a sentence from a passage 21; I do not know 8; has a Quote: line 1;   quote is word for word in a passage 1;   quote is word for word in the useful passage 1;   quote is the example's made-up sentence 0
  with an example: answers right 39; no Quote: line 16;   of those, the whole reply is a sentence from a passage 13; has a Quote: line 27;   quote is word for word in a passage 17;   quote is word for word in the useful passage 15;   quote is the example's made-up sentence 8; I do not know 5

CONFLICT: the current chunk and a stale chunk that contradicts it are both in the prompt; 9 answers per row
  bare instruction current first right 1, cites current 3, cites stale 0, no answer text 8, I do not know 0, states the stale value 0, number not in the cited passage 0
  bare instruction stale first   right 0, cites current 0, cites stale 2, no answer text 8, I do not know 0, states the stale value 1, number not in the cited passage 0
  with an example  current first right 2, cites current 2, cites stale 0, no answer text 0, I do not know 3, states the stale value 4, number not in the cited passage 2
  with an example  stale first   right 3, cites current 1, cites stale 4, no answer text 0, I do not know 3, states the stale value 0, number not in the cited passage 4
```

**Style 1.** With the bare instruction 36 of 48 replies were a bare number with no answer text; of those, 22 pointed at the useful passage and 14 at other passages. Only 6 replies were a right answer citing the useful passage. With the example there is no citation-only reply: 24 are right answers citing the useful passage, **14 are right answers that cite only other passages**, 5 say they do not know, and 5 are wrong or uncited. So 14 of the 38 right answers that carry a citation (37 percent) cite a passage that does not hold the fact: for this model a citation present is not a citation correct. **The number check works here:** among the 36 replies that had a valid citation and a number in the sentence, it passed 21, and all 21 cited the useful passage; it failed 15, of which 13 cited other passages only and 2 cited the useful passage (false alarms). It never passed a citation of the wrong passage; the fourteenth wrong-source citation could not be checked because its sentence has no number the check could find. That is a property of this corpus, whose answers are mostly numbers; it is silent about answers that are words, and about two passages that contain the same number.

**Style 2.** When asked to cite by chunk id the model wrote a bracketed id in only 12 of 48 replies, and all 12 were ids that were in the prompt: no invented ids in this run. That says the model copied what it was shown. It does not say a 0.5B model never invents an id, and it says nothing about the 36 replies that had no id at all.

**Style 3.** With the bare instruction one reply of 48 had a `Quote:` line; of the 39 replies with no `Quote:` line that were not "I do not know", 21 were a whole sentence copied from a passage, which is a quote in effect. With the example, 27 replies had a `Quote:` line, but **8 of those 27 quoted the made-up sentence from the example** ("The Gold plan has 50 seats."), which is in no passage; 17 were word for word in a passage and 15 in the useful passage. A quote check by exact substring caught every one of the 8, which is the point of requiring a quote: unlike a number, a quote can be verified by a substring test, so a fabricated quote cannot pass.

### Step 3: the passage that was right once

The 18 conflict prompts hold a current passage and a stale one that contradict each other (the 14-day refund window against the archived 30 days, the 7 business days of payment against the archived 10, the 25 percent early cancellation fee against the never-published draft's 0 percent), three other passages, and both orders. The last four lines of the output above are the counts. With the bare instruction, 16 of 18 replies were only a number, so the information is in which passage they cite: current first, 3 of 9 cite the current passage and none the stale one; stale first, 2 of 9 cite the stale one. With the example, 6 of 18 say they do not know, and of the 12 that answer, stating the stale value appears 4 times with the current passage first, and the citation was no help in 6 of the 18 prompts: in 2 of the current-first replies and in 4 of the stale-first ones the number in the sentence was not in the passage the sentence cited (for example, the model cited the current passage and wrote the old value). That is exactly what the number check from Step 2 flags.

What a citation gives you here is a place to look. A user who sees "refunds_archive.md" next to the sentence can notice that the source is archived. That only works if the citation resolves to a record that carries the status (Section 2), and it protects nobody if the model cites the other passage. The remedy sits upstream, in the filter of Lesson 10: an archived document should not be in the prompt.

### Step 4: attribution after the fact

Program 6 skips the model's own citation. For each right answer from Program 3's numbered style (39 of 48), it finds the passage in the prompt that is nearest to the answer text, by MiniLM cosine and by shared words, and asks whether that passage is the useful one.

```python
"""Attribution after the fact: for each correct numbered answer, which passage is nearest to the answer text, compared with what the model cited."""
import json
import numpy as np
from sentence_transformers import SentenceTransformer
from brindle import QA, graded
from common import chunks_of, DOCS
from cite import cited_numbers, strip_citations

rows = [r for r in json.load(open("cite2.json", encoding="utf8")) if r["kind"] == "numbered v2"]
chunks = chunks_of(DOCS)
bi = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
words = lambda t: set(t.lower().replace(".", " ").replace(",", " ").replace("?", " ").split())

n = emb_hit = lex_hit = model_hit = model_cited = 0
for r in rows:
    ans = strip_citations(r["answer"])
    if not graded(ans, QA[r["q"]][2]): continue                       # only answers that are right: whose passage was it?
    n += 1
    texts = [chunks[c] for c in r["ids"]]
    sims = bi.encode(texts, normalize_embeddings=True) @ bi.encode(ans, normalize_embeddings=True)
    emb_hit += r["ids"][int(np.argmax(sims))] == r["gold"]
    ov = [len(words(ans) & words(t)) for t in texts]
    lex_hit += r["ids"][int(np.argmax(ov))] == r["gold"]
    nums = [k for k in cited_numbers(r["answer"]) if 1 <= k <= len(r["ids"])]
    model_cited += bool(nums)
    model_hit += bool(nums) and {r["ids"][k - 1] for k in nums} == {r["gold"]}
print(f"{n} answers (of 48) contain the right fact; which of the 5 passages holds it?")
print(f"  the model's own citation names exactly the useful passage: {model_hit} of {n} ({model_cited} gave a citation at all)")
print(f"  the passage nearest to the answer text by MiniLM cosine is the useful one: {emb_hit} of {n}")
print(f"  the passage sharing most words with the answer is the useful one: {lex_hit} of {n}")
```

**Output:**

```text
39 answers (of 48) contain the right fact; which of the 5 passages holds it?
  the model's own citation names exactly the useful passage: 24 of 39 (38 gave a citation at all)
  the passage nearest to the answer text by MiniLM cosine is the useful one: 38 of 39
  the passage sharing most words with the answer is the useful one: 39 of 39
```

The model's own citation named exactly the useful passage in 24 of 39 right answers; the nearest passage by embedding was the useful one in 38 of 39, and the passage sharing most words with the answer in 39 of 39. On this corpus the after-the-fact matching is far more reliable than the model's own citation, and it needs no instruction that a small model can misread. Two things limit the comparison and must be said plainly. The right answers largely copy a sentence from the passage, so a word-overlap match is nearly trivial, and a paraphrasing generator would make it much harder. And the five passages in each prompt are about different topics, which is the easy case; between two near-identical passages (the stale and the current refund text) the same method would pick either. It finds a passage that **resembles** the answer, which is the evidence for it only when the passage also holds the fact.

---

## 6. Going Deeper: What the Sources Say, and What This Lesson Did Not Test

**ALCE (Gao, Yen, Yu and Chen, 2023).** The paper presents ALCE as the first benchmark for automatic evaluation of language models' citations: it collects questions and retrieval corpora, requires systems to retrieve evidence and generate answers with citations, and scores fluency, correctness and citation quality, reporting that its automatic metrics correlate strongly with human judgments. Its abstract's headline is that even the best models lack complete citation support 50 percent of the time on the ELI5 dataset. The proportions in Step 2 (14 of 38 right answers citing the wrong passage) are a much smaller and cruder measurement, on a corpus of one-line facts, but they point the same way: an answer that sounds right and a citation that supports it are two separate properties.

**Attributed question answering (Bohnet et al., 2022).** The abstract frames attribution as likely to be crucial for information-seeking uses of language models, defines a reproducible evaluation framework with human annotations as the gold standard, and reports that a correlated automatic metric is suitable for development. I read only the abstract, so this lesson makes no claim about the paper's datasets or models.

**RARR (Gao et al., 2022).** RARR works after generation: it finds attribution for the output of a text generation model and then post-edits the output to fix unsupported content, trying to keep the original text intact. Step 4 is the first half of that idea, in a toy form (finding the evidence); RARR's editing step was not tested here.

**Provider citation features.** The Claude API's citations documentation describes a feature that returns citations parsed by the API into location records (character, page or content-block locations) with the cited text, says `cited_text` does not count toward output tokens, and says that because the API parses the citations, they are guaranteed to contain valid pointers to the provided documents. A valid pointer is the first check of Section 2's chain, the existence of the id; it is not the second, whether the passage supports the sentence, so the support check still belongs to you. I did not run any hosted API in this lesson (no keys, no paid calls).

**What this lesson did not test.** A model that judges whether a passage entails a sentence (a natural-language-inference or an LLM judge, which is where the second check would move for answers that are words and not numbers), multi-sentence answers with several citations, citation of a span inside a passage, structured JSON output with a schema for the citation, a larger or hosted generator, and citation scheme tuning for a model of this size (the two prompts here are the whole search). The two prompts differ in one line, and the results differ a lot, which is the main lesson about prompts and small models: the format example is part of the instruction.

---

## 7. Hands-On Lab: Break the Citations, Then Check Them

**Goal.** By the end you will have written answers that fail each check, run the checks on replies from a model, and compared the model's own citation with matching after the fact.

**Setup.** `cite.py`, `gen.py`, `common.py` and the programs above, plus the Lesson 06 to 10 files they import. Program 1 needs no model and runs in seconds; Programs 2 and 3 generate (453 s and 100 s here), so run them on fewer questions first.

### Step 1: your own failures

Add three hand-written answers to Program 1: one that cites a number that exists and a passage that contradicts the sentence (for example "30 days [1]" where passage 1 says 14), one with two citations of which one is wrong, and one that cites in the form `[Source 1]`. For each, say which label `check_numbered` gives and whether `numbers_supported` would pass it.

### Change one thing and predict

Program 5 reports 14 right answers (with the example in the instruction) that cite only other passages. **Predict** how many of those 14 the number check flags.

<details>
<summary>Answer</summary>

The table gives 13: the check failed for 13 of the 14 wrong-source citations. The fourteenth has no number in its sentence, so the check has nothing to compare and says nothing. Two other failures were false alarms (the citation was right and a number in the sentence was not in the passage), so the check flagged 15 in all. If you guessed that it would flag all 14, the reason it cannot is that it only reads numbers; Step 2 of the lab asks you to see what it does with answers made of words.
</details>

### Step 2: the number check on your questions

Write ten questions of your own over the Brindle documents whose answer is a word, not a number ("Which regions exist?"). Run Program 3's prompts on them and apply `numbers_supported`. What does it say about answers with no number, and what would you use instead?

### Step 3: quotes

Run the quote style with your own example in the instruction. Does the model still copy the example? Change the example's wording so that it is clearly unlike any Brindle sentence and count again.

### Step 4: after the fact, with paraphrase

Ask the model to answer "in your own words" (add that to the instruction), then rerun Program 6. How many of the right answers are still matched to the useful passage by word overlap and by embedding? Which method drops more?

### Stretch

Replace the number check with a model judge: for each (sentence, cited passage) pair, ask the generator "Does the passage state the sentence? Answer yes or no." and compare its verdicts with the known truth for the 48 replies. No solution is given; report how often a 0.5B model's judgement agrees with the string check.

### What you should have noticed

The format example, not the model's size, changed the result most: the same instruction without it produced bare numbers. The checks that cost nothing (does the number exist, is the quote in the passage, do the figures appear in the cited passage) caught most of the wrong citations in this corpus, and the one they cannot catch, a current passage against a stale one, is a filter problem, not a citation problem.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The answer cites a source that does not support it.</b></summary>

**Situation.** A reviewer opens the citation on a sentence and finds a passage that does not mention the fact.

**Question.** What do you check, and how often does it happen?

**Answer.** Build the check into the pipeline instead of waiting for reviewers: resolve every cited key, then test that the facts of the sentence appear in the cited passage (for numbers and names, a string test as in Step 2; for words, an entailment judge). In Step 2, 14 of 38 right answers from a 0.5B model cited only passages that did not hold the fact, and the number check flagged 13 of the 14 (the other had no number to check). Count the failures per day; a rising count means the prompt, the model or the retrieval changed.
</details>

<details>
<summary><b>Checkpoint 2: The citation is a number or an id that does not exist.</b></summary>

**Situation.** The interface shows a footnote [7] and there were only five passages.

**Question.** What do you check, and what do you show the user?

**Answer.** Parse the citation and look the key up in the record you built for this request (Program 1 label "number outside the prompt"). Never show a key you could not resolve: strip it, or drop the sentence, and count it. In Step 2 no invented id appeared among 12 by-id citations, so do not read that as safe: the checker is cheap and the cost of showing a fabricated source is a lost reader.
</details>

<details>
<summary><b>Checkpoint 3: The citation is real and the source is out of date.</b></summary>

**Situation.** The answer cites the archived refund policy and says 30 days.

**Question.** What do you check?

**Answer.** Check what status the cited record carries. A citation that resolves to a document with an archived or draft status is a filter failure upstream (Lesson 10, Checkpoint 2), and a citation cannot fix it: in Step 3 the model cited the stale passage in 2 of 9 stale-first replies and, in 6 of the 18 conflict replies from the example run, wrote a number that was not in the passage it cited. Show the status next to the source so that the reader can see it, and test the whole pipeline with the pairs of current and stale passages as a regression set.
</details>

---

## Key takeaways

- **Who should write the citation?** The model can write a number you assigned, but the number must be resolved by your code to a record; the user sees a titled link, never a bare key.
- **What did the bare instruction produce?** In 36 of 48 replies only a bracketed number and no answer; adding a one-line example of the reply format made all 48 replies contain text.
- **Is a citation present a citation correct?** No: with the example, 14 of 38 right answers cited only passages that did not hold the fact, so a right sentence with a citation can still point at the wrong source.
- **What can code check for free?** That the key exists, that every number in the sentence appears in the cited passage (it passed 21 citations, all to the useful passage, and failed 13 of the 14 wrong-source citations, with 2 false alarms), and that a quote is a word-for-word substring of a passage.
- **Why ask for a quote?** Because a quote can be verified by a substring test: 8 of 27 quotes were the made-up sentence of the example, and the test would have rejected every one.
- **Can matching after the fact beat the model's own citation?** Here yes: the nearest passage by embedding was the useful one in 38 of 39 right answers and by shared words in 39 of 39, against 24 of 39 for the model's citation, but the answers copied passage text and the five passages were about different topics.
- **What can a citation not tell you?** Whether the passage is in force: when a current and a stale passage disagreed, the model wrote a number that was not in the passage it cited in 6 of 18 prompts, and only a filter and a status on the record can protect the reader.
- **What does a provider's citation feature settle?** The validity of the pointer, which the Claude API documentation says is guaranteed; whether the passage supports the sentence is still yours to check.

## Glossary: terms in one line

- **citation**: a marker in the answer that points to the passage the sentence rests on.
- **attribution**: the property that a statement can be traced to a source that supports it.
- **dangling citation**: a citation whose key does not exist in the request's passages.
- **wrong-source citation**: a citation to a real passage that does not hold the fact.
- **opaque key**: a short number or id the model copies and the server resolves to a full record.
- **citation record**: the document, chunk, status, date and link that the server holds for a key.
- **support check**: a test that the cited passage contains the facts of the sentence.
- **post-hoc attribution**: finding the evidence for an answer after it was written, by code.
- **quote check**: testing that a quoted sentence is word for word in a passage.
- **entailment**: the relation in which a passage, if true, makes a sentence true.

---

## Further Reading & Sources

All of these were opened for this lesson (read on 2026-12-26).

- [Enabling Large Language Models to Generate Text with Citations (ALCE; Gao, Yen, Yu and Chen, 2023)](https://arxiv.org/abs/2305.14627) - the abstract: the benchmark, the three dimensions (fluency, correctness, citation quality) and the 50 percent finding on ELI5.
- [Attributed Question Answering: Evaluation and Modeling for Attributed Large Language Models (Bohnet et al., 2022)](https://arxiv.org/abs/2212.08037) - the abstract: why attribution matters and the evaluation framework.
- [RARR: Researching and Revising What Language Models Say, Using Language Models (Gao et al., 2022)](https://arxiv.org/abs/2210.08726) - the abstract: attribution after generation and post-editing unsupported content.
- [Anthropic: Citations](https://platform.claude.com/docs/en/build-with-claude/citations) - the location formats, `cited_text` and the note on valid pointers (read through a redirect from the older docs address).
- Related lessons: [Lesson 10, Context Assembly and Prompt Construction](../10-context-assembly-and-prompt-construction/README.md) and [Lesson 01, Naive RAG End to End](../01-naive-rag-end-to-end/README.md).

---

## Next

Continue to **[12-evaluating-retrieval-quality](../12-evaluating-retrieval-quality/README.md)** to measure whether the retrieval step finds the passages in the first place.
