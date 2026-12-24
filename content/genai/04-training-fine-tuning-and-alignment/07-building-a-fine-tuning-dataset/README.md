# Module 07: Building a Fine-Tuning Dataset

> **Difficulty**: Intermediate | **Estimated Time**: 50m | **Hands-On**: Mandatory

**The question this lesson answers:** where does an instruction dataset come from, and what do you have to check before you spend GPU hours on it? By the end you can name the three sources (human-written, converted from existing data, model-generated) and what each costs you, run a cleaning pipeline whose rules and their order you can defend, audit a public dataset in a few minutes with the standard library, read a dataset's licence and size from its metadata, and compute what truncation and padding will do to your training run before you start it.

> [!TIP]
> **The Golden Rule of Fine-Tuning Data:**
> **A model learns the dataset you have, not the one you meant.** Every defect that survives into the training file (a duplicate, a refusal boilerplate, a leaked email address, an evaluation question) is taught at full strength. Audit the file before you train, and audit it by *looking at counts and rows*, not by trusting the dataset's name or its download count.

---

## 1. Visual Mental Models: A Pipeline and a Bootstrapping Loop

**The pipeline from raw material to a training file**

```mermaid
flowchart TD
    A["Sources: humans, converted datasets, model-written"] --> B["Parse and validate each record"]
    B --> C["Filter: empty, boilerplate, PII, too long"]
    C --> D["Deduplicate: exact then near"]
    D --> E["Split: train, validation, held-out evaluation"]
    E --> F["Render with the chat template and measure tokens"]
```

Each box is a place where you can lose or corrupt data silently. The order matters: Section 3 shows that swapping two filters changes what the counts say even when the final file is identical.

**The Self-Instruct loop: how a few human tasks become tens of thousands of examples**

```mermaid
flowchart TD
    S["175 human-written seed tasks"] --> P["Task pool"]
    P --> Q["Sample 8 tasks as in-context examples"]
    Q --> G["Model writes new instructions and answers"]
    G --> F["Reject if ROUGE-L with any pool task is 0.7 or more"]
    F --> P
```

This loop (Wang et al., 2022, Section 2) is the template behind many synthetic instruction datasets. Its filter in the fourth box is the one you reuse in your own pipeline, and its limits are the subject of the Going deeper section.

### The three sources, and what each one costs

| Source | Example | What you get | What it costs you |
| :--- | :--- | :--- | :--- |
| Written by people for the purpose | InstructGPT's labeler demonstrations; LIMA's 250 hand-written examples; OpenAssistant's volunteers | The style and coverage you ask for, with the fewest systematic errors | Money and time; the style is whatever the writers' guidelines produce, and labelers disagree about a quarter of the time on preferences |
| Converted from existing datasets | FLAN's 62 datasets; T0's 177 datasets | Cheap, large, with checkable labels | Narrow task types; the outputs are often one word, so little supervised text per example |
| Written by a model | Self-Instruct (GPT-3 generating its own data); Alpaca-style sets | Volume and a uniform style at low cost | Noise you must measure, a model's blind spots copied in, and licence or terms-of-service limits on the generating model's outputs |

Numbers from the papers: Self-Instruct's authors reviewed 200 generated examples with one expert annotator and found that 92% of the instructions made sense, but the output was correct and acceptable in only 58% of the sampled instances, and all fields valid in 54% (Table 2). OpenAssistant Conversations (Köpf et al., 2023) is a crowd-sourced alternative: 161,443 messages in 35 languages across 66,497 conversation trees, with 461,292 quality ratings, collected from over 13,500 volunteers. These figures tell you the order of magnitude of each route. They say nothing about whether *your* target behaviour is in them.

---

## 2. The Mechanics: What Goes in the File and What Rides Along

**A record is a conversation, plus metadata you will want later.** The minimum is an instruction (or a list of role-tagged messages) and a response. Keep three more things in the raw file even if training ignores them: a source tag (which dataset or generator it came from), a stable ID (so you can say which rows a bad model learned from) and a licence tag. Dropping them early is the most common reason a team cannot answer "where did this behaviour come from?" three months later.

**Two on-disk formats dominate.** The older *instruction* format has separate fields (`instruction`, optional `input`, `output`) and a fixed prompt template that merges them; the Alpaca data stores the merged string next to the fields. The *messages* format stores a list of `{role, content}` turns and defers the rendering to the model's chat template at training time, which is the safer choice because the same file works for any model whose template you apply. Whichever you pick, rendering to text happens exactly once, in the code that trains, using the same function the serving code uses (Module 06).

**Cleaning is a sequence of rules, each with a reason.**

- *Unparseable or empty*: a line that is not valid JSON, or a response that is empty, teaches nothing and can crash a collator.
- *Length*: very long responses dominate the token-mean loss (Module 06, Section 4) and may be truncated mid-sentence; very short ones carry few supervised tokens.
- *PII*: emails, phone numbers and the like should be removed or dropped. A regular expression catches the easy cases and misses names and addresses, so it is a floor, not a guarantee.
- *Boilerplate refusals*: model-generated sets often contain "As an AI language model, I cannot...". Tuning on them makes a model refuse tasks it can do.
- *Response repeats the prompt*: a degenerate pair that rewards copying.
- *Exact then near duplicates*: duplicates make the model over-weight whatever they say and make validation scores optimistic. Self-Instruct's rule is to reject a new instruction whose ROUGE-L similarity to any existing one is 0.7 or more.

**Splits come before any "improvement" of the data.** Hold out an evaluation set first, then clean the training set, then check that nothing in training resembles the evaluation set. Deduplicate *across* the split as well as within it.

**Token budgeting is a data question, not only a systems question.** A fine-tuning run is defined by `max_length`, the batch layout and the share of tokens that carry loss. All three are measurable from the file with the tokenizer you will use, as Section 6 shows.

---

## 3. Worked Example: Eleven Raw Lines Through Eight Rules

> [!NOTE]
> **A constructed scenario, not a real incident.** The eleven lines below are invented to contain one example of each defect. The counts come from the program in Section 4.

**Setup.** The file has ten JSON records and one broken line. Planted defects: an exact duplicate (line 1), a near duplicate ("hash table" for "hash map", line 2), an empty response (4), an email address and a phone number in a response (5), a refusal boilerplate (6), a response that repeats the instruction (7), a response over 60 words (8), and a line that is not JSON (10). Lines 0, 3 and 9 are clean.

**What the pipeline reports:**

```text
raw lines: 11   kept: 3   dropped: 8
  exact duplicate                              1  (lines [1])
  near-duplicate instruction (ROUGE-L >= 0.7)  1  (lines [2])
  empty response                               1  (lines [4])
  contains email/phone                         1  (lines [5])
  refusal boilerplate                          1  (lines [6])
  response repeats the instruction             1  (lines [7])
  response over 60 words                       1  (lines [8])
  unparseable line                             1  (lines [10])
```

Eight of eleven lines are dropped, and the three that survive are the three clean ones. That ratio is deliberately extreme: it is a test file. On a real file the useful number is each rule's *share* of the raw count, because a rule that fires on 0.1% of rows is probably a rare accident and a rule that fires on 15% is telling you about the source. After the table, the program checks the survivors against a held-out evaluation prompt, "Convert 5 km to miles and show your working step by step.": no training instruction shares an eight-word sequence with it, yet "Convert 5 km to miles." has a ROUGE-L of 0.59 with it. An eight-gram check alone would call that clean. Section 7 makes the point operational.

---

## 4. Runnable Python Example: A Cleaning Pipeline You Can Read in One Screen

The program uses only the standard library, so the Run button runs it in your browser. It implements the eight rules in the order shown, keeps a record of which input line each rule removed, and then runs the contamination check. The output shown was produced by running it.

```python
import json, re

# A constructed raw file: one JSON object per line, with planted defects (the last line is not valid JSON on purpose).
RAW = [
 {"instruction": "Explain what a hash map is.", "response": "A hash map stores key-value pairs and finds a key's slot from its hash, so lookups take constant time on average."},
 {"instruction": "Explain what a hash map is.", "response": "A hash map stores key-value pairs and finds a key's slot from its hash, so lookups take constant time on average."},
 {"instruction": "Explain what a hash table is.", "response": "A hash table keeps pairs of keys and values and uses a hash of the key to find where the pair lives."},
 {"instruction": "Convert 5 km to miles.", "response": "5 km is about 3.11 miles."},
 {"instruction": "Write a haiku about rain.", "response": ""},
 {"instruction": "Email the report to me.", "response": "Sure, I will send it to jane.doe@example.com and call 555-867-5309 if there is a problem."},
 {"instruction": "Can you browse the web?", "response": "I'm sorry, but as an AI language model I cannot browse the web."},
 {"instruction": "Name a prime number above 10.", "response": "Name a prime number above 10."},
 {"instruction": "Summarize the water cycle.", "response": "Water evaporates, condenses into clouds, falls as rain or snow, and flows back to the sea. " * 12},
 {"instruction": "List three primary colors.", "response": "Red, blue and yellow."},
]
lines = [json.dumps(r) for r in RAW] + ['{"instruction": "Broken line", "response": ']

def tokens(s): return re.findall(r"\w+", s.lower())
def lcs(a, b):
    prev = [0] * (len(b) + 1)
    for x in a:
        cur = [0]
        for j, y in enumerate(b, 1): cur.append(prev[j-1] + 1 if x == y else max(prev[j], cur[-1]))
        prev = cur
    return prev[-1]
def rouge_l(a, b):
    l = lcs(a, b)
    return 0.0 if l == 0 else 2 * (l / len(a)) * (l / len(b)) / ((l / len(a)) + (l / len(b)))

PII = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b")
BOILER = re.compile(r"as an ai|language model|i'm sorry|i cannot", re.I)

dropped = {}
def drop(rule, i): dropped.setdefault(rule, []).append(i)

kept = []
for i, line in enumerate(lines):
    try: r = json.loads(line)
    except json.JSONDecodeError: drop("unparseable line", i); continue
    ins, out = r["instruction"].strip(), r["response"].strip()
    if not out:                                           drop("empty response", i); continue
    if len(tokens(out)) > 60:                             drop("response over 60 words", i); continue
    if PII.search(ins + " " + out):                       drop("contains email/phone", i); continue
    if BOILER.search(out):                                drop("refusal boilerplate", i); continue
    if rouge_l(tokens(ins), tokens(out)) > 0.9:           drop("response repeats the instruction", i); continue
    if any(ins == k["instruction"] and out == k["response"] for k in kept): drop("exact duplicate", i); continue
    if any(rouge_l(tokens(ins), tokens(k["instruction"])) >= 0.7 for k in kept): drop("near-duplicate instruction (ROUGE-L >= 0.7)", i); continue
    kept.append({"instruction": ins, "response": out})

print(f"raw lines: {len(lines)}   kept: {len(kept)}   dropped: {len(lines) - len(kept)}")
for rule, idx in dropped.items(): print(f"  {rule:<44} {len(idx)}  (lines {idx})")

# Contamination: does any training instruction share an 8-gram with the evaluation set?
def ngrams(s, n=8):
    t = tokens(s); return {tuple(t[i:i + n]) for i in range(len(t) - n + 1)}
EVAL = ["Convert 5 km to miles and show your working step by step."]
print("\ncontamination check against a held-out evaluation prompt (8-gram overlap, then ROUGE-L)")
for k in kept:
    shared = ngrams(k["instruction"]) & ngrams(EVAL[0])
    print(f"  {k['instruction']!r:<40} shared 8-grams {len(shared)}  ROUGE-L {rouge_l(tokens(k['instruction']), tokens(EVAL[0])):.2f}")
```

**Output:**

```text
raw lines: 11   kept: 3   dropped: 8
  exact duplicate                              1  (lines [1])
  near-duplicate instruction (ROUGE-L >= 0.7)  1  (lines [2])
  empty response                               1  (lines [4])
  contains email/phone                         1  (lines [5])
  refusal boilerplate                          1  (lines [6])
  response repeats the instruction             1  (lines [7])
  response over 60 words                       1  (lines [8])
  unparseable line                             1  (lines [10])

contamination check against a held-out evaluation prompt (8-gram overlap, then ROUGE-L)
  'Explain what a hash map is.'            shared 8-grams 0  ROUGE-L 0.00
  'Convert 5 km to miles.'                 shared 8-grams 0  ROUGE-L 0.59
  'List three primary colors.'             shared 8-grams 0  ROUGE-L 0.00
```

Notice the structure: each rule is one line, ends in `continue`, and records the *line number* it removed. That log is the difference between a cleaning step you can debug and one you cannot. Notice also that the near-duplicate rule only compares against rows already *kept*, which makes the result depend on file order: shuffle the file and a different member of a duplicate pair survives. If that matters for reproducibility, sort first.

---

## 5. Practical CLI Workflows: Audit a Public Dataset Before You Trust It

Two public instruction datasets make a useful contrast: `tatsu-lab/alpaca` (model-generated, the Alpaca set) and `databricks/databricks-dolly-15k` (written by employees). The first step needs no download of the data at all, only the Hub's metadata and size endpoints. It was run on 2026-12-24.

```bash
for d in tatsu-lab/alpaca databricks/databricks-dolly-15k; do
  curl -s https://huggingface.co/api/datasets/$d | python -c "import json,sys; d=json.load(sys.stdin); print('$d', 'license:', d['cardData'].get('license'), [t for t in d['tags'] if t.startswith('size')])"
  curl -s "https://datasets-server.huggingface.co/size?dataset=$d" | python -c "import json,sys; s=json.load(sys.stdin)['size']['dataset']; print('   rows:', s['num_rows'], ' in-memory bytes:', s['num_bytes_memory'])"
done
```

```text
tatsu-lab/alpaca license: cc-by-nc-4.0 ['size_categories:10K<n<100K']
   rows: 52002  in-memory bytes: 46410243
databricks/databricks-dolly-15k license: cc-by-sa-3.0 ['size_categories:10K<n<100K']
   rows: 15011  in-memory bytes: 12195589
```

Read the licence field before anything else. Alpaca is marked `cc-by-nc-4.0` (non-commercial) and Dolly `cc-by-sa-3.0` (share-alike, commercial use allowed under that licence's conditions). The metadata is the dataset publisher's own statement; it does not settle whether *model outputs* in a synthetic set are covered by the generating model's terms of service, which I did not verify for any provider here. For anything beyond learning, read the dataset card and the generator's terms yourself.

The next step reads the first 600 rows of each dataset through the Hub's datasets-server (six pages of 100 rows) and saves them as JSONL:

```python
import json, sys, urllib.parse, urllib.request
def fetch(dataset, n=600, config="default", split="train"):
    rows = []
    for off in range(0, n, 100):
        url = ("https://datasets-server.huggingface.co/rows?" +
               urllib.parse.urlencode({"dataset": dataset, "config": config, "split": split, "offset": off, "length": 100}))
        with urllib.request.urlopen(url) as r:
            rows += [x["row"] for x in json.load(r)["rows"]]
    return rows
for ds, out in (("tatsu-lab/alpaca", "alpaca600.jsonl"), ("databricks/databricks-dolly-15k", "dolly600.jsonl")):
    rows = fetch(ds)
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        for r in rows: f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(ds, len(rows), "rows ->", out, "| fields:", sorted(rows[0]))
```

```text
tatsu-lab/alpaca 600 rows -> alpaca600.jsonl | fields: ['input', 'instruction', 'output', 'text']
databricks/databricks-dolly-15k 600 rows -> dolly600.jsonl | fields: ['category', 'context', 'instruction', 'response']
```

Then the audit script (standard library only) computes the same checks as the cleaning pipeline: how often the optional context is empty, length statistics, exact duplicates, near duplicates by ROUGE-L among instructions whose lengths differ by under six words, refusal boilerplate and non-ASCII rows:

```python
import json, re, statistics, collections

def load(path): return [json.loads(l) for l in open(path, encoding="utf-8")]
def lcs(a, b):
    prev = [0] * (len(b) + 1)
    for x in a:
        cur = [0]
        for j, y in enumerate(b, 1):
            cur.append(prev[j - 1] + 1 if x == y else max(prev[j], cur[-1]))
        prev = cur
    return prev[-1]
def rouge_l(a, b):
    if not a or not b: return 0.0
    l = lcs(a, b)
    if l == 0: return 0.0
    p, r = l / len(a), l / len(b)
    return 2 * p * r / (p + r)
def words(s): return re.findall(r"\w+", s.lower())

def audit(name, rows, ins_key, out_key, ctx_key):
    n = len(rows)
    ins = [r[ins_key] for r in rows]; out = [r[out_key] for r in rows]
    print(f"== {name}: {n} rows, fields {sorted(rows[0])}")
    print(f"   empty {ctx_key!r}: {sum(not r[ctx_key].strip() for r in rows)}/{n}")
    wi, wo = [len(words(x)) for x in ins], [len(words(x)) for x in out]
    print(f"   instruction words: median {statistics.median(wi):.0f}, max {max(wi)} | {out_key} words: median {statistics.median(wo):.0f}, p90 {sorted(wo)[int(.9 * n)]}, max {max(wo)}")
    print(f"   {out_key} under 3 words: {sum(w < 3 for w in wo)}   |   {out_key} over 200 words: {sum(w > 200 for w in wo)}")
    c = collections.Counter(i.strip().lower() for i in ins)
    print(f"   exact duplicate instructions: {sum(v - 1 for v in c.values() if v > 1)}")
    tok = [words(x) for x in ins]
    pairs = [(i, j, rouge_l(tok[i], tok[j])) for i in range(n) for j in range(i + 1, n) if abs(len(tok[i]) - len(tok[j])) < 6]
    near = [(i, j, s) for i, j, s in pairs if s >= 0.7]
    print(f"   pairs compared (instruction lengths within 5 words): {len(pairs):,} of {n*(n-1)//2:,}; with ROUGE-L >= 0.7 (Self-Instruct's rejection threshold): {len(near)}")
    for i, j, s in sorted(near, key=lambda t: -t[2])[:3]:
        print(f"      {s:.2f}  {ins[i][:60]!r}  ~  {ins[j][:60]!r}")
    boiler = re.compile(r"\b(as an ai|language model|i'm sorry|i cannot|i am sorry|i apologize)\b", re.I)
    print(f"   {out_key} containing refusal/boilerplate phrases: {sum(bool(boiler.search(x)) for x in out)}")
    print(f"   rows with non-ASCII characters in instruction or {out_key}: {sum(any(ord(ch) > 127 for ch in a + b) for a, b in zip(ins, out))}")
    return rows

audit("alpaca", load("alpaca600.jsonl"), "instruction", "output", "input")
print()
rows = audit("dolly", load("dolly600.jsonl"), "instruction", "response", "context")
print("   categories:", dict(collections.Counter(r["category"] for r in rows).most_common()))
```

```text
== alpaca: 600 rows, fields ['input', 'instruction', 'output', 'text']
   empty 'input': 324/600
   instruction words: median 8, max 24 | output words: median 21, p90 95, max 323
   output under 3 words: 54   |   output over 200 words: 5
   exact duplicate instructions: 0
   pairs compared (instruction lengths within 5 words): 151,115 of 179,700; with ROUGE-L >= 0.7 (Self-Instruct's rejection threshold): 0
   output containing refusal/boilerplate phrases: 2
   rows with non-ASCII characters in instruction or output: 35

== dolly: 600 rows, fields ['category', 'context', 'instruction', 'response']
   empty 'context': 443/600
   instruction words: median 10, max 251 | response words: median 33, p90 161, max 1363
   response under 3 words: 29   |   response over 200 words: 41
   exact duplicate instructions: 1
   pairs compared (instruction lengths within 5 words): 96,651 of 179,700; with ROUGE-L >= 0.7 (Self-Instruct's rejection threshold): 45
      1.00  'What is the English Premier League?'  ~  'What is the English Premier League?'
      0.82  'What is the best tv series in the world'  ~  'What is the best language in the world'
      0.80  'What is the difference between a shrub and a tree?'  ~  'What is the difference between a paint and a pinto?'
   response containing refusal/boilerplate phrases: 0
   rows with non-ASCII characters in instruction or response: 57
   categories: {'open_qa': 155, 'general_qa': 104, 'brainstorming': 79, 'classification': 78, 'closed_qa': 60, 'information_extraction': 50, 'summarization': 47, 'creative_writing': 27}
```

Read this like a data engineer, not like a leaderboard.

- **Alpaca has no near duplicates in its first 600 rows** and Dolly has 45 pairs over the 0.7 threshold, which seems backwards for the model-generated dataset. The dataset cards explain part of it. Alpaca's card says its authors built on the Self-Instruct generation pipeline and that each of its 52K instructions is unique, which matches the 0 exact duplicates found here. Dolly's card says it was written by thousands of Databricks employees, who each wrote their own questions, and the card describes a stage where contributors rephrased questions posed by others, so repeats are plausible. The Dolly hits include a true duplicate (similarity 1.00) and two *different questions* that share a template ("What is the difference between a shrub and a tree?" against "...a paint and a pinto?" at 0.80). So ROUGE-L at 0.7 is a decent first pass and a poor final decision: it has false positives on templated questions, and a human or a second signal should look at what it flags.
- **Alpaca's outputs are short.** The median output is 21 words and 54 of 600 outputs are under three words, so a tuning run on it sees few supervised tokens per example. Dolly's responses are longer (median 33 words, 41 over 200 words, one of 1,363 words) and more variable, which matters for the token-mean loss from Module 06.
- **Alpaca has two rows containing refusal-style phrases in 600; Dolly has none.** A rate of 2 in 600 is 0.33%: small, but the cheapest defect to fix, and if you tune on many such rows the model learns to refuse.
- **Only the first 600 rows of each file were read.** Do not extend these rates to the whole 52,002 or 15,011 rows. The point is the method; for decisions, run it on the full file.
- **The `input` and `context` fields are optional.** Alpaca leaves `input` empty in 324 of 600 rows (54%; the Alpaca card says around 40% of examples have an input, so the first 600 rows are not exactly representative of the file) and Dolly leaves `context` empty in 443 of 600, so the rendering code must handle both shapes. A template that always prints "### Input:" teaches the model to expect an input that is not there.

---

## 6. What Tokens Will Do to Your Run: Truncation, Padding and Packing

The Alpaca authors store the rendered training string next to the fields in a `text` column, so the template is visible. This block (needs `transformers`; transformers 5.27.1 on 2026-12-24) prints one stored row, tokenises all 600 rows with the GPT-2 tokenizer, splits each example at `### Response:` to find how many tokens carry loss, and computes what truncation, random batching, length-sorted batching and packing cost:

```python
import json, random, statistics
from transformers import AutoTokenizer

rows = [json.loads(l) for l in open("alpaca600.jsonl", encoding="utf-8")]
print(repr(rows[1]["text"][:420]))                       # the template the Alpaca authors used, exactly as stored

tok = AutoTokenizer.from_pretrained("gpt2")
split = "### Response:\n"
total, resp = [], []
for r in rows:
    head, tail = r["text"].split(split, 1)
    p = len(tok(head + split)["input_ids"]); t = len(tok(r["text"])["input_ids"]) + 1   # +1 end token
    total.append(t); resp.append(t - p)
n = len(rows)
print(f"\n{n} rows, GPT-2 tokenizer: tokens per example median {statistics.median(total):.0f}, p90 {sorted(total)[int(.9*n)]}, max {max(total)}")
print(f"response share of tokens (these carry loss): {sum(resp)/sum(total):.1%} overall; per example median {statistics.median([a/b for a, b in zip(resp, total)]):.1%}")
for L in (128, 256, 512):
    cut = sum(t > L for t in total)
    print(f"  max_length {L:>3}: {cut:>3} examples longer ({cut/n:.1%}); tokens lost to truncation {sum(max(0, t - L) for t in total)}")

# padding waste for batches of 8 under three batching strategies, cut at 512
batch = 8; L = 512
def waste(order):
    padded = real = 0
    for i in range(0, n, batch):
        b = [min(L, total[j]) for j in order[i:i + batch]]
        padded += max(b) * len(b); real += sum(b)
    return 1 - real / padded
rng = random.Random(0); idx = list(range(n)); rng.shuffle(idx)
print(f"\npadding share of computed positions, batch {batch}: random order {waste(idx):.1%}, sorted by length {waste(sorted(idx, key=lambda j: total[j])):.1%}")
# packing: greedy first-fit into 512-token sequences
bins = []
for t in sorted((min(L, t) for t in total), reverse=True):
    for b in bins:
        if b[0] + t <= L: b[0] += t; break
    else: bins.append([t])
print(f"packing into {L}-token rows: {len(bins)} rows instead of {n}, padding share {1 - sum(min(L,t) for t in total)/(len(bins)*L):.1%}")
```

```text
'Below is an instruction that describes a task. Write a response that appropriately completes the request.\n\n### Instruction:\nWhat are the three primary colors?\n\n### Response:\nThe three primary colors are red, blue, and yellow.'

600 rows, GPT-2 tokenizer: tokens per example median 90, p90 173, max 428
response share of tokens (these carry loss): 49.2% overall; per example median 36.4%
  max_length 128: 158 examples longer (26.3%); tokens lost to truncation 7245
  max_length 256:  12 examples longer (2.0%); tokens lost to truncation 742
  max_length 512:   0 examples longer (0.0%); tokens lost to truncation 0

padding share of computed positions, batch 8: random order 44.4%, sorted by length 2.3%
packing into 512-token rows: 126 rows instead of 600, padding share 1.6%
```

Four things this tells you before you launch a job. First, every example starts with the same fixed preamble sentence and the instruction, so only 49.2% of all tokens carry loss. Second, `max_length=128` would cut 26.3% of the examples and lose 7,245 tokens, whereas 256 cuts 2.0%; this is a choice you make from the length distribution, not from a default in a tutorial. Third, with random batches of 8 and a 512 cap, 44.4% of the positions the GPU computes are padding; sorting by length brings that to 2.3% and packing to 1.6%. Fourth, packing needs attention masks that stop one packed example attending to its neighbour, or the model learns across example boundaries, so it is a trade and not a free win. These figures are for the first 600 rows with the GPT-2 tokenizer; the same file under another tokenizer has other lengths.

---

## Going deeper: What the Pipeline Cannot See

**Filters check form, not truth.** Every rule above works on strings. None of them detects a response that is fluent and wrong. Self-Instruct's own review found that only 58% of sampled outputs were correct and acceptable even though 92% of the instructions were fine, and the authors argue that the remaining errors are mostly "in the correct format or partially correct", which still teaches the format. That is a defensible reason to tune on noisy synthetic data when the goal is format and style, and a poor reason when the goal is factual accuracy. Know which of the two you are buying.

**Label bias in generated inputs.** Self-Instruct reports that asking a model to write an input first and then its output produced inputs biased toward one label on classification tasks (a grammar-checking task mostly got grammatical inputs), so for classification they used an *output-first* approach: generate the class labels, then write an input for each label (Section 2.2). The generalisation: if your pipeline creates both the question and the answer, check the *label balance* of what it produces.

**Quality over volume has data behind it.** LIMA's 1,000 examples (750 from Stack Exchange, wikiHow and Reddit, 250 written by the authors) were chosen for diversity and a uniform response style. In its ablations at a fixed 2,000 examples, quality-filtered Stack Exchange scored about 0.5 points higher than unfiltered Stack Exchange, and the more diverse source beat the homogeneous one. The practical reading: a thousand rows you have read are a better start than fifty thousand you have not, and doubling the file is not a substitute for reading it.

**Contamination is not only exact text.** The check in Section 4 found no shared eight-word sequences with a held-out question that a training row nearly restated ("Convert 5 km to miles." against "Convert 5 km to miles and show your working step by step.", ROUGE-L 0.59). Use at least two signals (an n-gram overlap and a similarity score) and review the pairs they flag; neither is a proof of absence.

**Licences travel with the data.** A model tuned on a dataset marked non-commercial may be restricted in how it can be used. Keep the licence tag from Section 2 with every row and filter on it before training, not after you have shipped.

---

## Hands-on lab: Audit, Clean and Budget a Dataset

**Goal.** By the end you will have audited two public datasets, run a cleaning pipeline and seen how rule order changes what the counts say, and computed the token budget of a real file.

### Step 1: Audit two datasets

Run the fetch script and the audit script from Section 5. Write down, for each dataset, the share of rows with an empty optional field (Alpaca 324/600 empty, Dolly 443/600 empty), the median response length in words (21 and 33), and the number of near-duplicate pairs (0 and 45).

### Step 2: Run the cleaning pipeline

Run the program in Section 4 and confirm the eight counts. Read the three kept rows.

### Change one thing and predict

Swap the order of the "exact duplicate" rule and the "near-duplicate" rule, so the near-duplicate check runs first. Predict the counts for those two rules and the number of rows kept.

<details>
<summary>Answer</summary>

Line 1 is an exact copy of line 0, so its ROUGE-L with line 0 is 1.0, which is at least 0.7, and the near-duplicate rule now catches it first. The run gives "near-duplicate instruction (ROUGE-L >= 0.7)" 2 (lines 1 and 2) and no "exact duplicate" row; the other six rules are unchanged and the kept count is still 3. The final file is identical, but the report would now tell you there were no exact duplicates, which is false. When you report counts per rule, order them from the strictest and cheapest rule to the loosest.
</details>

### Step 3: Budget the tokens

Run the program in Section 6 on the Alpaca file. Write down the percentage of examples longer than 128, 256 and 512 tokens (26.3%, 2.0%, 0.0%), and the padding share for random batches and for sorted batches (44.4% and 2.3%).

### Step 4: Write your own audit

Take a dataset of your own (or 600 rows of any dataset on the Hub) and add one check to the audit script that the two datasets above would fail differently. Examples: the share of responses that start with the same three words, the share of instructions that end in a question mark, or the number of rows whose response contains the instruction's first six words.

### Stretch

Change the audit to compare every pair of instructions regardless of length (remove the length filter). Report how many more pairs you compare and whether the number of pairs over 0.7 changes for either dataset. No solution is given.

### What you should have noticed

The audit found different things in the two datasets, and a threshold from a paper (ROUGE-L 0.7) both caught a real duplicate and mis-flagged templated questions that were different. The token budget is a property of the file and the tokenizer together, and the cheapest saving (sorting by length) was larger than any change to the model. None of the checks needed a GPU.

---

## 7. Operational Validation Checkpoints

<details>
<summary><b>Scenario 1: After fine-tuning, your held-out evaluation score is far higher than a baseline's, and the gain disappears on a new set you wrote last week. What do you check?</b></summary>

**Analysis:** This is the signature of contamination: training rows that restate the evaluation items. **Check to run:** compute an n-gram overlap *and* a ROUGE-L between every training instruction and every evaluation prompt, review the highest pairs by hand, and remove them from training. Section 4's example shows a pair that an eight-gram check scored 0 and ROUGE-L scored 0.59, so run both. Then re-run the evaluation; a score that falls back toward the baseline is the contamination you removed.
</details>

<details>
<summary><b>Scenario 2: Your tuned model starts replying "As an AI language model, I cannot..." to ordinary requests it used to answer. The training file was model-generated. What happened and what is the check?</b></summary>

**Analysis:** Refusal boilerplate in the training outputs taught the model that this is a normal way to respond. Section 5 found 2 of 600 Alpaca outputs with such phrases and 0 of 600 in Dolly; a larger generated file will have more. **Check to run:** grep the training outputs for the phrases (`as an ai`, `language model`, `i'm sorry`, `i cannot`) and count them as a share of rows, then look at the rows. Remove them or rewrite them, retrain, and compare the refusal rate on a fixed set of ordinary prompts before and after.
</details>

<details>
<summary><b>Scenario 3: A teammate wants to ship a model tuned on a public instruction set. What do you verify first?</b></summary>

**Analysis:** The licence and the provenance. **Check to run:** read `license` in the dataset's metadata (Section 5: `cc-by-nc-4.0` for Alpaca, `cc-by-sa-3.0` for Dolly), read the dataset card, and for model-generated data read the generating model's terms. If the licence is non-commercial or the terms are unclear, treat the dataset as research-only until someone with the authority to decide has read them. The metadata is a statement by the publisher, not legal advice.
</details>

---

## Key takeaways

- **Where do instruction datasets come from?** Three sources: written by people (InstructGPT's labelers, LIMA's 250 examples, OpenAssistant's volunteers), converted from existing datasets (FLAN's 62, T0's 177) and written by a model (Self-Instruct), each with a different cost profile.
- **What does a Self-Instruct filter do?** It rejects a new instruction when its ROUGE-L similarity to any instruction already in the pool is 0.7 or more, which keeps the pool diverse.
- **How trustworthy is model-generated data?** In Self-Instruct's review of 200 samples, 92% of instructions made sense but only 58% of outputs were correct and acceptable, so it teaches format reliably and facts unreliably.
- **Does the order of cleaning rules matter?** For the final file often not, but for the report always: swapping the exact-duplicate and near-duplicate rules turned a count of one exact duplicate into two near duplicates and none exact.
- **What did auditing 600 rows of each dataset show?** Alpaca: 0 near-duplicate pairs, median output 21 words, 54 outputs under 3 words; Dolly: 45 pairs over 0.7 (including one exact duplicate and several false positives on templated questions), median response 33 words, 41 over 200 words.
- **How much of an Alpaca example carries loss?** 49.2% of tokens overall under the GPT-2 tokenizer, because the template and instruction are context.
- **What does token budgeting buy?** On the same 600 rows, padding was 44.4% of computed positions with random batches of 8, 2.3% when sorted by length and 1.6% with packing; `max_length` 128 would truncate 26.3% of examples and 256 only 2.0%.
- **Why check licences at all?** The metadata says `cc-by-nc-4.0` for Alpaca and `cc-by-sa-3.0` for Dolly, so two datasets of the same shape have different rules for what you may do with a tuned model.

## Glossary: terms in one line

- **instruction format**: separate `instruction`, optional `input` and `output` fields merged by a fixed prompt template.
- **messages format**: a list of role-tagged turns rendered later by the model's chat template.
- **Self-Instruct**: bootstrapping instruction data by having a model write new tasks from a small human seed set and filtering similar ones.
- **ROUGE-L**: an overlap score based on the longest common subsequence of words; used here as a similarity filter.
- **near duplicate**: two records that differ in wording but carry nearly the same content.
- **contamination**: training data that restates evaluation items, which inflates scores.
- **PII**: personally identifiable information, such as an email address or a phone number.
- **packing**: concatenating several short examples into one fixed-length row to avoid padding, with masks that keep them separate.
- **truncation**: cutting an example at `max_length`, which can remove the end of the response.

---

## Further Reading & Sources

- [Self-Instruct: Aligning Language Models with Self-Generated Instructions (Wang et al., 2022)](https://arxiv.org/abs/2212.10560) - Section 2 (pipeline, ROUGE-L 0.7 filter, input-first and output-first generation), Table 1 and Table 2 (statistics and the 200-sample quality review).
- [LIMA: Less Is More for Alignment (Zhou et al., 2023)](https://arxiv.org/abs/2305.11206) - Section 2 (1,000 examples, sources) and Section 5 (diversity, quality and quantity ablations).
- [OpenAssistant Conversations (Köpf et al., 2023)](https://arxiv.org/abs/2304.07327) - dataset size and collection process.
- [Finetuned Language Models Are Zero-Shot Learners (Wei et al., 2021)](https://arxiv.org/abs/2109.01652) - how existing datasets were converted to instructions (Section 2).
- [Training language models to follow instructions with human feedback (Ouyang et al., 2022)](https://arxiv.org/abs/2203.02155) - Section 3.2 for the sizes and sources of the SFT, reward-model and PPO prompt sets.
- [tatsu-lab/alpaca on the Hugging Face Hub](https://huggingface.co/datasets/tatsu-lab/alpaca) and [databricks/databricks-dolly-15k](https://huggingface.co/datasets/databricks/databricks-dolly-15k) - dataset cards, the `license` field and the rows used in Section 5 (read through the datasets-server API on 2026-12-24).

---

## Next

Continue to **[08-rlhf-reward-models](../08-rlhf-reward-models/README.md)** to see how comparisons between two answers are turned into a scalar reward with the Bradley-Terry loss.
