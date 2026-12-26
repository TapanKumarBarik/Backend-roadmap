# Generating Embeddings at Scale: Tokens, Padding, Truncation and Resumable Jobs

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Embedding at Scale:**
> **A bulk embedding job costs what its tokens cost, not what its documents cost, so count tokens before you start, stop paying for padding, choose the truncation length on purpose, and write every batch of results so that a crash loses at most one batch.** In the runs below, padding was 70.6 percent of the work for a constructed corpus in arrival order and 0.6 percent when sorted; 74.5 percent of real scientific abstracts were silently cut at the model's 256-token limit; and a killed job that wrote one file per shard re-did 4 of 22 calls on restart instead of all of them.

---

Everything so far assumed you already had the vectors. This lesson is about producing them for a large corpus: how long it takes, what it costs, where the time is wasted, and how to build a job that survives being killed. After it you can compute the token count, time and money of an embedding job from a sample; show how padding wastes work and how sorting by length removes it, on a constructed corpus and on a real model; measure what a smaller `max_seq_length` saves in time and costs in retrieval quality; compare float32, float16, int8 and 1-bit storage on size and nDCG; build a resumable job from shard files, atomic renames and a content-addressed key; and isolate one bad input in a batch with about $2 \log_2 n + 1$ calls. Every number is from a run on this machine on 2026-12-26, a shared laptop on CPU only. The fine points of a production ingestion pipeline (a ledger, version swaps, dead-letter handling, rate limits) are in the RAG track's [ingestion pipeline lesson](../../09-retrieval-augmented-generation/02-the-ingestion-pipeline/README.md); this lesson is about the cost and the speed of the embedding step itself.

## 1. The question this lesson answers

Embedding ten million passages is not one call with a big list. The model has a limited input length, it processes text in padded rectangles, the job runs for hours, some inputs will be bad, and the output is a large array that must land on disk without corruption. Where does the time go, what can be cut without hurting retrieval, and what is the minimum design that survives a crash?

---

## 2. Visual Mental Models

### The job as a pipeline

```mermaid
flowchart TD
    A["Read texts and count tokens"] --> B["Skip texts whose key is already stored"]
    B --> C["Sort by length and cut into batches"]
    C --> D["Embed: pad, run the model, pool, normalise"]
    D --> E["Write a shard to a temporary file, then rename it"]
```

The first box is where the cost estimate comes from, the second makes a rerun cheap, the third removes padding, and the last makes a crash cheap.

### Padding: a batch is a rectangle

```mermaid
flowchart TD
    P["Batch of 4 texts: 10, 200, 12 and 180 tokens"] --> Q["Every row padded to 200: 800 token slots"]
    Q --> R["Real tokens: 402, wasted slots: 398"]
    S["Sorted batch: 200, 190, 180 and 15"] --> T["Padded to 200: 800 slots, real 585"]
```

The model computes on padded positions even though the attention mask hides them from the result. Mixing one long text into a batch of short ones makes every short text pay for the long one.

### What to cut and what to keep

```mermaid
flowchart TD
    X["Cost of the job"] --> Y["Tokens processed"]
    X --> Z["Bytes stored"]
    Y --> Y1["Sorting removes padding, free"]
    Y --> Y2["Truncation removes real text, costs quality"]
    Z --> Z1["float16 and int8 shrink vectors, small loss"]
    Z --> Z2["1 bit shrinks 32 times, needs a re-score"]
```

---

## 3. Worked Example: Padding and the Size of a Job, by Hand

> [!NOTE]
> **A constructed scenario, not a real incident.** The numbers are chosen so that each can be checked with a pencil.

**Padding.** Eight texts of 10, 200, 12, 180, 15, 190, 11 and 14 tokens go through the model in batches of 4. The real work is $10 + 200 + 12 + 180 + 15 + 190 + 11 + 14 = 632$ tokens.

- *Arrival order.* The first batch is $\{10, 200, 12, 180\}$ and is padded to 200, so it costs $4 \times 200 = 800$ slots; the second is $\{15, 190, 11, 14\}$, padded to 190, costing 760. Total 1,560 slots, of which $(1560 - 632)/1560 = 59.5$ percent are padding.
- *Sorted longest first.* The batches are $\{200, 190, 180, 15\}$ and $\{14, 12, 11, 10\}$, costing $4 \times 200 = 800$ and $4 \times 14 = 56$. Total 856 slots and $(856 - 632)/856 = 26.2$ percent padding, for exactly the same vectors.

Notice that the sorted case still wastes a quarter. The waste is the gap inside each batch, so it falls with finer batches and a smoother length distribution.

**The size of a job.** Take $10^7$ passages of 200 tokens each: $2 \times 10^9$ tokens. Three numbers follow.

- *Time* is tokens divided by the rate at which you process them. The batch-32 sorted run of Section 5 pushed 100,592 padded tokens through MiniLM-L6 in 12.9 s on 4 CPU threads, about 7,800 tokens per second, so $2 \times 10^9 / 7{,}800 \approx 256{,}000$ s, or about 71 hours. That is *one measurement on a shared laptop*, useful for the arithmetic and not as a benchmark: the slowest rate seen later on the same machine (about 1,800 tokens per second, from the 256-token row of Step 3) would make it about 13 days.
- *Money* for a hosted service is tokens times the price per million tokens. The program of Section 4 prints the product for three placeholder prices (not any vendor's), from \$20 to \$2,000, so the price per million tokens matters far more than the document count.
- *Storage* is vectors times bytes per vector: $10^7 \times 384 \times 4 = 15.36$ GB in float32.

**What a restart costs.** A job of 10 shards that is killed after 6 and restarted from scratch pays for 16 shards. Restarted by skipping finished shards it pays for 10. At 80 percent complete, no checkpoint doubles nearly the whole bill, and the arithmetic does not care how the crash happened.

---

## 4. Runnable Python Example: Padding, Cost and a Resumable Job

Three programs, all standard library, so the Run button works. The first is the padding and money arithmetic on a constructed corpus: 10,000 texts with token counts drawn from a skewed distribution (many short, a long tail, a cap of 512), and batches of 32.

```python
import random

rng = random.Random(7)
N, BATCH, MAXLEN = 10_000, 32, 512
# a constructed corpus: token counts per document, many short, a long tail, clipped to the model limit
lengths = [min(MAXLEN, max(8, int(rng.lognormvariate(4.6, 0.8)))) for _ in range(N)]

def padded_cost(order):
    """Tokens the model processes when each batch is padded to its longest member."""
    total = 0
    for i in range(0, len(order), BATCH):
        chunk = order[i:i + BATCH]
        total += max(chunk) * len(chunk)
    return total

real = sum(lengths)
arrival = padded_cost(lengths)
full_sort = padded_cost(sorted(lengths))
# a streaming job cannot sort 10 million items: sort inside windows of 1,000 instead
windowed = padded_cost([x for i in range(0, N, 1000) for x in sorted(lengths[i:i + 1000])])

print(f"{N} documents, mean {real / N:.0f} tokens, median {sorted(lengths)[N // 2]}, longest {max(lengths)}, batch size {BATCH}")
print(f"real tokens {real:,}")
print(f"{'order':<26}{'tokens processed':>18}{'padding share':>15}{'vs real':>9}")
for name, cost in [("arrival order", arrival), ("sorted in windows of 1000", windowed), ("fully sorted", full_sort)]:
    print(f"{name:<26}{cost:>18,}{100 * (cost - real) / cost:>14.1f}%{cost / real:>8.2f}x")

print()
print("money for the tokens alone: tokens x price per million tokens (the prices are placeholders, not any vendor's)")
tokens = 10_000_000 * 200
print(f"10 million documents x 200 tokens = {tokens:,} tokens")
for price in (0.01, 0.10, 1.00):
    print(f"  at ${price:.2f} per million tokens: ${tokens / 1e6 * price:,.2f}")
```

**Output:**

```text
10000 documents, mean 131 tokens, median 99, longest 512, batch size 32
real tokens 1,312,709
order                       tokens processed  padding share  vs real
arrival order                      4,471,216          70.6%    3.41x
sorted in windows of 1000          1,450,176           9.5%    1.10x
fully sorted                       1,320,768           0.6%    1.01x

money for the tokens alone: tokens x price per million tokens (the prices are placeholders, not any vendor's)
10 million documents x 200 tokens = 2,000,000,000 tokens
  at $0.01 per million tokens: $20.00
  at $0.10 per million tokens: $200.00
  at $1.00 per million tokens: $2,000.00
```

In arrival order, 70.6 percent of the processed tokens were padding: the model did 3.41 times the real work. Fully sorting removed all but 0.6 percent. A streaming job cannot sort ten million items in memory, but sorting inside windows of 1,000 got most of the benefit (9.5 percent padding, 1.10 times the real work), which is the practical recipe: read a window, sort it, batch it. The money lines show the lever: the same $2 \times 10^9$ tokens cost 100 times more at one placeholder price than at another.

The second program is the resumable job. It "embeds" 1,000 texts into 4-number vectors made from a hash (a stand-in for a model or an API), writes each 100-text shard to a temporary file and renames it into place with `os.replace`, skips shards that already exist, and kills itself at shard 6 the first time. One of the texts contains a NUL byte and makes the stand-in raise an error, as a malformed input would make a real service do, so the job also has to isolate it by bisection (split the batch in two and retry each half until the bad text is alone).

```python
import hashlib, json, os, struct, tempfile

SHARD = 100
docs = [f"document number {i} about topic {i % 17}" for i in range(1000)]
docs[437] = "bad \x00 document"                        # one poison input

calls = 0
def embed(texts):
    """Stand-in for a model or API: 4 numbers per text from a hash, and a failure on NUL bytes."""
    global calls; calls += 1
    if any("\x00" in t for t in texts): raise ValueError("400 bad input")
    return [list(struct.unpack("4B", hashlib.sha256(t.encode()).digest()[:4])) for t in texts]

def embed_isolating(texts):
    """Recursive bisection: returns (vectors or None per text)."""
    try: return embed(texts)
    except ValueError:
        if len(texts) == 1: return [None]
        mid = len(texts) // 2
        return embed_isolating(texts[:mid]) + embed_isolating(texts[mid:])

def run(outdir, crash_at=None):
    for s in range(0, len(docs), SHARD):
        path = os.path.join(outdir, f"shard-{s // SHARD:04d}.json")
        if os.path.exists(path): continue                   # finished earlier: skip
        if crash_at is not None and s // SHARD == crash_at: raise RuntimeError("process killed")
        vecs = embed_isolating(docs[s:s + SHARD])
        tmp = path + ".tmp"
        with open(tmp, "w") as f: json.dump(vecs, f)
        os.replace(tmp, path)                               # a shard file is either complete or absent

def load(outdir):
    out = []
    for name in sorted(os.listdir(outdir)):
        if name.endswith(".json"): out += json.load(open(os.path.join(outdir, name)))
    return out

with tempfile.TemporaryDirectory() as clean, tempfile.TemporaryDirectory() as resumed:
    run(clean); clean_calls = calls
    print(f"uninterrupted run: {clean_calls} embed calls, {sum(v is None for v in load(clean))} quarantined")
    calls = 0
    try: run(resumed, crash_at=6)
    except RuntimeError as e: print(f"first attempt: {e} after {len(os.listdir(resumed))} shards were written, {calls} calls")
    calls = 0
    run(resumed)
    print(f"resumed run: {calls} embed calls ({len(os.listdir(resumed))} shards on disk)")
    print("identical to the uninterrupted run:", load(resumed) == load(clean))

# how many calls does isolating one bad item in a batch of 64 take?
for n in (8, 64, 512):
    calls = 0
    texts = [f"t{i}" for i in range(n)]; texts[n // 3] = "x\x00"
    embed_isolating(texts)
    print(f"batch of {n}: {calls} calls to isolate one bad item (2 x log2(n) + 1 = {2 * (n.bit_length() - 1) + 1})")
```

**Output:**

```text
uninterrupted run: 22 embed calls, 1 quarantined
first attempt: process killed after 6 shards were written, 18 calls
resumed run: 4 embed calls (10 shards on disk)
identical to the uninterrupted run: True
batch of 8: 7 calls to isolate one bad item (2 x log2(n) + 1 = 7)
batch of 64: 13 calls to isolate one bad item (2 x log2(n) + 1 = 13)
batch of 512: 19 calls to isolate one bad item (2 x log2(n) + 1 = 19)
```

The uninterrupted run took 22 calls: 9 clean shards, and 13 calls for the shard with the bad text (one call for the whole shard, then halving until the single text was found). The crashed run made 18 calls and left 6 complete shards. The restart skipped those and made only 4 calls, and the final result was identical to the uninterrupted run. The last three lines are the cost of isolating a bad text: 7, 13 and 19 calls for batches of 8, 64 and 512, which is $2 \log_2 n + 1$, so a bad text hidden in a batch of 512 costs 19 calls and not 512.

The third program shows what belongs in the key of a stored vector, because a restart skips only what it can recognise. The key hashes everything that changes the vector (model, dimension, prefix, maximum length, the text itself) and nothing that does not (a document id).

```python
import hashlib

def key(model, text, dim, prefix="", max_len=256):
    """Everything that changes the vector goes in; anything that does not (ids, titles in metadata, timestamps) stays out."""
    payload = "\x1f".join([model, str(dim), prefix, str(max_len), text])
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:12]

text = "Vitamin D supplementation reduces the risk of fractures."
base = key("all-MiniLM-L6-v2", text, 384)
print("same text, same settings, new document id:", key("all-MiniLM-L6-v2", text, 384) == base)
print("same text, trailing space:               ", key("all-MiniLM-L6-v2", text + " ", 384) == base)
print("same text, e5-style prefix added:        ", key("all-MiniLM-L6-v2", text, 384, prefix="passage: ") == base)
print("same text, max_seq_length 128:           ", key("all-MiniLM-L6-v2", text, 384, max_len=128) == base)
print("same text, Matryoshka cut to 256:        ", key("all-MiniLM-L6-v2", text, 256) == base)
print("same text, another model:                ", key("bge-small-en-v1.5", text, 384) == base)
```

**Output:**

```text
same text, same settings, new document id: True
same text, trailing space:                False
same text, e5-style prefix added:         False
same text, max_seq_length 128:            False
same text, Matryoshka cut to 256:         False
same text, another model:                 False
```

Changing the id leaves the key alone, so renaming a document does not trigger re-embedding. Changing a trailing space, a prefix, the maximum length, the dimension or the model changes it, as it should, because each of those changes the vector. If a field that changes the vector is *missing* from the key, the job will reuse stale vectors without an error, which is the expensive kind of bug.

---

## 5. Practical CLI Workflows: Measured on a Real Model

These ran on 2026-12-26 on a 16-thread Windows laptop with no GPU, shared with other jobs, using `all-MiniLM-L6-v2` (Lesson 00) and the SciFact subset of Lesson 02 (800 abstracts, 300 queries). To keep timings comparable, every program fixes PyTorch at 4 threads. **The other jobs on the laptop made the same configuration vary by a factor of about four between runs.** The 256-token setting embedded 31 documents per second in Step 1 (batch 32, 400 documents) and 7.5 per second in Step 3 (best of two, 800 documents), and an earlier run of the Step 3 code took 87.8 s for that row where the table shows 106.4 s. Trust the token counts and the vectors, trust ratios inside one table with caution, and measure your own hardware when it is quiet.

```bash
uv venv venv-emb
uv pip install --python venv-emb sentence-transformers numpy
```

### Step 1: how long are real documents, and does a hand-written loop match the library?

The program tokenises 400 of the abstracts, then embeds them with a loop that does what `SentenceTransformer.encode` does (tokenise a batch with padding, run the model, average the token vectors under the attention mask, normalise) so that batch size and ordering can be controlled, and compares its vectors with the library's. It then times batch sizes 1, 8, 32 and 128, in arrival order and sorted by character length (a cheap stand-in for token length). Last, it demonstrates the classic ordering bug: embedding in sorted order and forgetting to put the rows back.

```python
import time, numpy as np, torch
from sentence_transformers import SentenceTransformer
from l02_lib import load_subset

torch.set_num_threads(4)                     # the laptop is shared with other jobs: use 4 of its 16 threads, the same in every row
ids, docs, qids, queries, rels = load_subset()
docs = docs[:400]                            # the first 400 of the 800 documents keeps the batch-size-1 row affordable
model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
tok, bert = model.tokenizer, model[0].auto_model.eval()
print(f"{torch.get_num_threads()} CPU threads, torch {torch.__version__}, {len(docs)} SciFact documents, model max_seq_length {model.max_seq_length}")

lens = np.array([len(x) for x in tok(docs, truncation=False)["input_ids"]])
print("tokens per document: mean %.0f, median %.0f, 90th percentile %.0f, longest %d; %.1f%% are longer than 256 and get truncated"
      % (lens.mean(), np.median(lens), np.percentile(lens, 90), lens.max(), 100 * (lens > 256).mean()))

def embed(texts, batch, sort, max_len=256):
    """Embed by hand: tokenise, pad each batch to its longest member, mean-pool, normalise."""
    order = np.argsort([-len(t) for t in texts]) if sort else np.arange(len(texts))
    out, padded = np.zeros((len(texts), 384), dtype=np.float32), 0
    with torch.inference_mode():
        for i in range(0, len(texts), batch):
            idx = order[i:i + batch]
            enc = tok([texts[j] for j in idx], padding=True, truncation=True, max_length=max_len, return_tensors="pt")
            padded += enc["input_ids"].numel()
            h = bert(**enc).last_hidden_state
            m = enc["attention_mask"].unsqueeze(-1).float()
            v = (h * m).sum(1) / m.sum(1)
            out[idx] = torch.nn.functional.normalize(v, dim=1).numpy()   # idx puts each vector back in its input row
    return out, padded

ref = model.encode(docs, batch_size=32, normalize_embeddings=True)
mine, _ = embed(docs, 32, True)
print("hand-written loop against SentenceTransformer.encode: largest absolute difference %.2e" % np.abs(ref - mine).max())

real = int(np.minimum(lens, 256).sum())
print(f"\nreal tokens (after truncation to 256): {real:,}")
print(f"{'batch':>6} {'order':<9}{'tokens run':>11}{'padding':>9}{'seconds':>9}{'docs/s':>8}")
for batch in (1, 8, 32, 128):
    for sort in (False, True):
        if batch == 1 and sort: continue
        t = time.perf_counter(); _, padded = embed(docs, batch, sort); dt = time.perf_counter() - t
        print(f"{batch:>6} {'sorted' if sort else 'arrival':<9}{padded:>11,}{100 * (padded - real) / padded:>8.1f}%{dt:>9.1f}{len(docs) / dt:>8.1f}")

# the classic bug: embed in sorted order and forget to put the rows back
order = np.argsort([-len(t) for t in docs])
shuffled = mine[order]
print("\nforgot to restore the order: cosine of document i with its own stored vector, mean %.3f (correct: 1.000)" % np.mean(np.sum(mine * shuffled, axis=1)))
```

**Output:**

```text

4 CPU threads, torch 2.16.0+cpu, 400 SciFact documents, model max_seq_length 256
tokens per document: mean 348, median 315, 90th percentile 528, longest 1364; 74.5% are longer than 256 and get truncated
hand-written loop against SentenceTransformer.encode: largest absolute difference 2.98e-08

real tokens (after truncation to 256): 96,495
 batch order     tokens run  padding  seconds  docs/s
     1 arrival       96,495     0.0%     17.6    22.7
     8 arrival      102,400     5.8%     13.6    29.4
     8 sorted        99,600     3.1%     12.5    31.9
    32 arrival      102,400     5.8%     12.9    31.0
    32 sorted       100,592     4.1%     13.1    30.5
   128 arrival      102,400     5.8%     13.7    29.2
   128 sorted       101,040     4.5%     14.3    28.0

forgot to restore the order: cosine of document i with its own stored vector, mean 0.136 (correct: 1.000)
```

**Length.** The abstracts averaged 348 tokens with a median of 315, and 74.5 percent were longer than the model's limit of 256, so `encode` cut them without a word (`encode` printed no warning; the one warning in the run came from this program's own untruncated tokenisation). **Correctness.** The hand-written loop matched the library to 2.98e-08, so the loop is a faithful stand-in. **Batch size.** Going from batch 1 to batch 8 raised the rate from 22.7 to 29.4 docs/s, and batch 8, 32 and 128 were within noise of each other (28.0 to 31.9). On a CPU, larger batches stop helping early; on a GPU the curve keeps rising until memory runs out, which this lesson did not measure. **Sorting.** The sorted rows ran 3.1 to 4.5 percent padding against 5.8 percent for arrival order, and the speed difference is inside the noise, because 74.5 percent of the documents were clipped to 256 anyway and the batches were already nearly rectangular. The lesson is not "sorting is useless"; it is that sorting pays when lengths vary, which the next step measures. **The ordering bug.** With the rows left in sorted order, the stored vector of document $i$ had a cosine of 0.136 with the right one instead of 1.000: no error, wrong vectors. The line `out[idx] = ...` in the program is the fix.

### Step 2: a corpus with short and long texts

A search system often embeds short and long inputs together, such as queries or titles next to bodies. This run mixes 200 of the real queries (short claims) and 200 abstracts, shuffled, and times batch sizes 32 and 64.

```python
import random, time, numpy as np, torch
from sentence_transformers import SentenceTransformer
from l02_lib import load_subset

torch.set_num_threads(4)                     # shared laptop: the same 4 threads in every row
ids, docs, qids, queries, rels = load_subset()
texts = queries[:200] + docs[:200]           # a constructed mix of short and long inputs: 200 questions and 200 abstracts
random.Random(3).shuffle(texts)
model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
tok, bert = model.tokenizer, model[0].auto_model.eval()
lens = np.array([len(x) for x in tok(texts, truncation=True, max_length=256)["input_ids"]])
print(f"{len(texts)} texts, tokens after truncation to 256: mean {lens.mean():.0f}, median {np.median(lens):.0f}, shortest {lens.min()}, longest {lens.max()}")

def embed(texts, batch, sort):
    order = np.argsort([-len(t) for t in texts]) if sort else np.arange(len(texts))
    out, padded = np.zeros((len(texts), 384), dtype=np.float32), 0
    with torch.inference_mode():
        for i in range(0, len(texts), batch):
            idx = order[i:i + batch]
            enc = tok([texts[j] for j in idx], padding=True, truncation=True, max_length=256, return_tensors="pt")
            padded += enc["input_ids"].numel()
            m = enc["attention_mask"].unsqueeze(-1).float()
            out[idx] = torch.nn.functional.normalize((bert(**enc).last_hidden_state * m).sum(1) / m.sum(1), dim=1).numpy()
    return out, padded

real = int(lens.sum())
print(f"real tokens {real:,}")
print(f"{'batch':>6} {'order':<9}{'tokens run':>11}{'padding':>9}{'seconds':>9}{'texts/s':>9}")
first = None
for batch in (32, 64):
    for sort in (False, True):
        t = time.perf_counter(); v, padded = embed(texts, batch, sort); dt = time.perf_counter() - t
        first = v if first is None else first
        print(f"{batch:>6} {'sorted' if sort else 'arrival':<9}{padded:>11,}{100 * (padded - real) / padded:>8.1f}%{dt:>9.1f}{len(texts) / dt:>9.1f}")
        assert np.abs(v - first).max() < 1e-4
print("the four runs produce the same vectors to within 1e-4 (the assert passed)")
```

**Output:**

```text
400 texts, tokens after truncation to 256: mean 131, median 72, shortest 8, longest 256
real tokens 52,397
 batch order     tokens run  padding  seconds  texts/s
    32 arrival      102,400    48.8%     29.4     13.6
    32 sorted        59,072    11.3%     20.8     19.3
    64 arrival      102,400    48.8%     34.1     11.7
    64 sorted        62,688    16.4%     19.7     20.3
the four runs produce the same vectors to within 1e-4 (the assert passed)
```

The mix had a median of 72 tokens and a maximum of 256. In arrival order *every* batch contained a 256-token text, so the model ran 102,400 token slots (400 times 256) and 48.8 percent of them were padding; sorted, it ran 59,072 (11.3 percent padding) at batch 32 and 62,688 (16.4 percent) at batch 64. That is 1.73 and 1.63 times fewer tokens, and the time fell by 1.41 and 1.73 times (29.4 to 20.8 s and 34.1 to 19.7 s), in the direction the token counts predict, with the noise of a shared machine on top. The vectors were the same in all four runs to within 1e-4. Batch 64 padded more than batch 32 when sorted, because a larger batch must span more length range, which is why the best batch size depends on the length distribution as well as on memory.

### Step 3: what a shorter maximum length buys and costs

The model's limit is 256 tokens, but you can embed documents at less. This program embeds the 800 documents at four settings of `max_seq_length` (queries always at 256) and reports the share of the document tokens that survive, the time (best of two runs), and the retrieval quality on the 300 labelled queries.

```python
import time, numpy as np
from sentence_transformers import SentenceTransformer
from l02_lib import load_subset, metrics
import torch; torch.set_num_threads(4)       # shared laptop: 4 of 16 threads, the same in every row

ids, docs, qids, queries, rels = load_subset()
model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
tok = model.tokenizer
lens = np.array([len(x) for x in tok(docs, truncation=False)["input_ids"]])
model.max_seq_length = 256
Q = model.encode(queries, batch_size=32, normalize_embeddings=True)       # queries are short: always embedded at 256

print(f"documents embedded at max_seq_length L; queries at 256; {len(docs)} documents, {len(queries)} queries")
print(f"{'L':>5}{'tokens kept':>13}{'best of 2 (s)':>15}{'docs/s':>8}{'nDCG@10':>9}{'recall@10':>11}")
for L in (32, 64, 128, 256):
    model.max_seq_length = L
    dts = []
    for _ in range(2):                       # two runs: keep the faster one, because other jobs share this laptop
        t = time.perf_counter(); D = model.encode(docs, batch_size=32, normalize_embeddings=True); dts.append(time.perf_counter() - t)
    dt = min(dts)
    nd, rc, _ = metrics(Q, D, ids, rels)
    kept = 100 * np.minimum(lens, L).sum() / lens.sum()
    print(f"{L:>5}{kept:>12.1f}%{dt:>15.1f}{len(docs) / dt:>8.1f}{nd:>9.1f}{rc:>11.1f}")
```

**Output:**

```text
documents embedded at max_seq_length L; queries at 256; 800 documents, 300 queries
    L  tokens kept  best of 2 (s)  docs/s  nDCG@10  recall@10
   32         9.1%           19.3    41.4     72.9       85.1
   64        18.3%           27.6    29.0     74.8       87.2
  128        36.3%           63.2    12.7     77.9       88.5
  256        68.9%          106.4     7.5     80.5       89.1
```

The quality fell steadily as the cut moved earlier: nDCG@10 was 80.5 at 256 tokens, 77.9 at 128, 74.8 at 64 and 72.9 at 32, and recall@10 fell from 89.1 to 85.1. The time fell too, but not in proportion to the tokens kept. At 32 tokens only 9.1 percent of the document tokens were embedded and the job took 19.3 s, which is 18 percent of the 106.4 s at 256 (a fixed cost per text, from the tokenizer and the calls, does not shrink). Cutting 256 to 128 made the run 1.7 times faster (106.4 to 63.2 s) for a loss of 2.6 nDCG points, and cutting to 64 made it 3.9 times faster for a loss of 5.7. Whether that trade is right depends on the job: if embedding takes hours and a 2.6-point loss is acceptable, 128 is a real option; if retrieval quality is the product, it is not, and chunking (Lessons 06 to 08) is the way to keep the whole text without a longer model. Two cautions. This is one model and one corpus of long abstracts whose first 128 tokens carry the topic, so a corpus with its key facts later in the text would lose more. And the ranking loss is larger than the recall loss, which says the right documents were still found but placed lower within the top ten.

### Step 4: what a smaller vector costs

The vectors can be stored smaller than float32. Starting from the saved MiniLM vectors (unit length, 384 numbers), the program rounds to float16, to int8 with one fixed scale (0.3, just above the largest value seen, 0.280), and to one bit per number (the sign), and measures nDCG@10. For the 1-bit vectors it also tries a two-stage search: take the 50 best by the 1-bit score, then re-score only those 50 with the full float32 vectors.

```python
import numpy as np
from l02_lib import load_subset, metrics

ids, docs, qids, queries, rels = load_subset()
D, Q = np.load("emb/MiniLM-L6_D.npy"), np.load("emb/MiniLM-L6_Q.npy")           # float32, unit length, 384 numbers
n = D.shape[1]

def int8(X):  return np.round(X / 0.3 * 127).clip(-127, 127).astype(np.int8)    # one fixed scale (0.3) for every number
def sign(X):  return np.where(X > 0, 1, -1).astype(np.int8)                      # 1 bit per number, kept as +1/-1 to score

print(f"largest absolute value in the stored vectors: {np.abs(D).max():.3f} (the int8 scale above is 0.3)")
rows = []
base, _, _ = metrics(Q, D, ids, rels)
rows.append(("float32", 4 * n, base, 100.0))
D16 = D.astype(np.float16)
rows.append(("float16", 2 * n, metrics(Q, D16.astype(np.float32), ids, rels)[0], None))
Di, Qi = int8(D).astype(np.float32), int8(Q).astype(np.float32)
rows.append(("int8, one fixed scale", n, metrics(Qi, Di, ids, rels)[0], None))
Db, Qb = sign(D).astype(np.float32), sign(Q).astype(np.float32)
rows.append(("1 bit per number (sign)", n // 8, metrics(Qb, Db, ids, rels)[0], None))

# binary first stage, then re-score the best 50 with the full float32 vectors
S = Qb @ Db.T
hit = []
for s, q, rel in zip(S, Q, rels):
    cand = np.argsort(-s)[:50]
    top = cand[np.argsort(-(D[cand] @ q))][:10]
    hit.append((top, rel))
def ndcg(top_rel):
    out = []
    for top, rel in top_rel:
        got = [ids[i] for i in top]
        dcg = sum(1 / np.log2(r + 2) for r, d in enumerate(got) if d in rel)
        out.append(dcg / sum(1 / np.log2(r + 2) for r in range(min(10, len(rel)))))
    return 100 * np.mean(out)
rows.append(("1 bit, then float32 re-score of 50", n // 8, ndcg(hit), None))

print(f"{'storage':<38}{'bytes/vector':>13}{'10M vectors':>13}{'nDCG@10':>9}")
for name, b, nd, _ in rows:
    print(f"{name:<38}{b:>13}{b * 10_000_000 / 1e9:>10.2f} GB{nd:>9.1f}")
f32 = D.astype(np.float32); print("float16 round trip, largest change to any number: %.1e" % np.abs(D16.astype(np.float32) - f32).max())
```

**Output:**

```text
largest absolute value in the stored vectors: 0.280 (the int8 scale above is 0.3)
storage                                bytes/vector  10M vectors  nDCG@10
float32                                        1536     15.36 GB     80.5
float16                                         768      7.68 GB     80.5
int8, one fixed scale                           384      3.84 GB     80.7
1 bit per number (sign)                          48      0.48 GB     73.6
1 bit, then float32 re-score of 50               48      0.48 GB     80.4
float16 round trip, largest change to any number: 8.7e-05
```

float16 and int8 cost nothing measurable here (80.5 and 80.7 against 80.5, the second difference being noise) while halving and quartering the bytes; the largest change float16 made to any single number was 8.7e-05. One bit per number was 32 times smaller (48 bytes against 1,536) and cost 6.9 nDCG points (73.6 against 80.5), but re-scoring just 50 candidates with the float32 vectors brought it back to 80.4. The catch: the re-score needs the float32 vectors somewhere, so the index is small and the archive is not. Ten million vectors would be 0.48 GB for the first stage and 15.36 GB on disk for the second. This is a measurement for one model and one corpus of 800 documents; Lesson 15 returns to compression inside an index.

---

## 6. Going Deeper: Where the Numbers Come From

**Why padding costs.** A transformer processes a rectangular tensor, `batch x longest_length x width`. The attention mask makes padded positions invisible to the result, so the vectors are the same (Step 2 checked this to 1e-4), but the arithmetic is still done on them. The cost of a batch is therefore set by its longest member, and the cure is to put similar lengths together: sort, then batch. `SentenceTransformer.encode` already sorts by length internally (the installed version, 6.3.0, has `np.argsort([-self._input_length(sen) ...])` in its `encode`), which is why the hand-written loop was needed to show the effect. If your serving or batch code calls the model directly, check whether it does.

**Why truncation is a quality decision.** Step 1 found 74.5 percent of the abstracts over the limit, and Step 3 shows that the token share kept at 256 is still only 68.9 percent of all the text. Everything after the cut is invisible to the vector. Lesson 00 introduced the limit; the consequence for an index is that long documents are *represented by their beginning* unless you chunk them (Lessons 06 to 08), which is how the rest of the module makes sure every part of a long document gets a vector. A model with a longer context removes the cut but not the cost: the work per text grows at least in proportion to its length. For a hosted service the input limit is a published number to look up and not assume; at the time of writing the OpenAI embeddings guide lists 8192 tokens for `text-embedding-3-small` and `text-embedding-3-large`.

**Batch size and hardware.** Throughput against batch size depends on the hardware. On this CPU it was flat from batch 8; a GPU is the usual way to be fast and its throughput keeps rising with batch size until memory runs out, but this lesson ran no GPU job and gives no GPU numbers. Every program here sets PyTorch to 4 of the machine's 16 threads so that rows are comparable; other thread counts were not measured, and on a shared machine it is worth setting the number explicitly.

**Hosted services.** If the embedding step is an API call, the work moves to someone else's hardware but the same quantities remain: tokens (you pay for them), requests (they are rate limited), and failures (a transient error, a rate-limit response, a bad input). The rules for the job are unchanged: batch the inputs, back off with jitter on a rate limit, bisect on a rejected batch, write results as you go, and key them by content. The RAG lesson linked at the top builds that pipeline in detail. Prices, rate limits and batch endpoints change, and none are stated here; read the current documentation of the service you use.

**Idempotence.** A job that can be killed and rerun any number of times and always ends in the same state is *idempotent*. Section 4 got there with two ingredients: a unit of work whose output is a file that is either complete or absent (write to a temporary name, rename), and a key by which a finished unit can be recognised. The temporary file matters: without it, a crash during a write leaves a half-written shard that the restart would trust.

**What this lesson did not establish.** Speed numbers are from one shared CPU, with four threads, for one small model; ratios from a quiet GPU machine will differ, and the best batch size and the benefit of sorting depend on your length distribution. The nDCG results are on 800 documents and 300 queries, from one corpus whose licence is listed as unknown, used for local measurement only.

---

## 7. Hands-On Lab: Estimate, Measure and Resume

**Goal.** By the end you will have estimated an embedding job from a sample, found the padding in your own text lengths, and killed and resumed a job without losing or repeating work.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Steps 3 and 4 need `sentence-transformers`, `numpy` and the helper file of Lesson 02 in a virtual environment (see the setup block of Section 5).

### Step 1: padding on a different distribution

In the first program change `rng.lognormvariate(4.6, 0.8)` to `rng.lognormvariate(4.6, 0.2)` (a narrower spread of lengths with the same centre). Run it and compare the padding share in arrival order with 70.6 percent.

### Change one thing and predict

Keep that change and also set `BATCH = 8`. **Predict** whether the arrival-order padding share goes up or down compared with batch 32, and whether sorting still matters.

<details>
<summary>Answer</summary>

With the narrower spread the lengths run from short to 202 tokens (mean 101), and the arrival-order padding share falls from 70.6 to 32.5 percent, which is still large: the longest text in each batch of 32 sits well above the mean. Sorting in windows of 1,000 brings it to 3.3 percent and a full sort to 0.2. With `BATCH = 8` the arrival-order share falls further, to 23.7 percent (a batch of 8 is less likely to hold an outlier than a batch of 32), and windowed sorting gives 0.5 percent. The rule: padding waste grows with the spread of lengths and with the batch size, so the absolute gain from sorting shrinks with a narrower spread, but even here it removed nearly all of the waste.
</details>

### Step 2: kill and resume

In the second program, change `crash_at=6` to `crash_at=9`, and then to `crash_at=0`. Predict the number of calls made by the restart each time, then run it. Which setting makes the restart cost the least?

### Step 3: count tokens in your own corpus

With any 100 of your own texts and the tokenizer of the model you plan to use, report the mean and median token count, the share above the model's maximum length, and the padding share of batches of 32 in arrival order against sorted order, as the program of Section 5, Step 1 does.

### Step 4: choose a length

For your own labelled queries, run the sweep of Step 3 at three values of `max_seq_length` and find the smallest one whose nDCG@10 is within one point of the full length. Is the saving in time worth the loss on your data?

### Stretch

Extend the second program so that the key of Section 4 decides which texts are skipped, and test that editing one text re-embeds exactly one text. No solution is given.

### What you should have noticed

Cost is set by tokens, so everything that cuts tokens matters; sorting removes padding at no cost in quality, truncation removes text at a cost; and a job built from complete-or-absent shard files recovers from a crash by doing only the work that was lost.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: "The job died at 80 percent and the scheduler restarted it from the start."</b></summary>

**Situation.** A nightly embedding job fails near the end and its retry policy reruns the whole script.

**Question.** What should have been in place, and what does it save?

**Answer.** Shard files written to a temporary name and renamed, a skip for shards that exist, and a content key for anything that is regenerated. In the run of Section 4 a kill after 6 of 10 shards cost 4 calls on restart instead of 22, and the final output matched the uninterrupted run exactly. With a hosted service, a restart from zero pays the token bill again for work already done, so the saving is money as well as time. Also set a sensible retry limit, so that a poison input cannot cause an endless loop.
</details>

<details>
<summary><b>Checkpoint 2: "Search quality collapsed after we switched to a faster batching code."</b></summary>

**Situation.** A rewrite sorts the texts by length for speed, and afterwards retrieval returns unrelated documents, with no error anywhere.

**Question.** What do you check first?

**Answer.** That the vectors were written back to the rows of their own texts. In Step 1, leaving the rows in sorted order gave a mean cosine of 0.136 between each stored vector and the correct one. Add an assertion at the end of a job that re-embeds a random sample of 50 texts by the plain path and compares them with the stored vectors (they should agree to about 1e-4, as in Step 2). The same test catches a wrong prefix or a wrong maximum length.
</details>

<details>
<summary><b>Checkpoint 3: "Estimate the cost before we launch."</b></summary>

**Situation.** Before a corpus of several million texts is embedded, a manager asks for a time and cost estimate.

**Question.** How do you produce one that is honest?

**Answer.** Tokenise a random sample (a thousand texts is enough to see the distribution) and report the mean, the share above the model limit and, if you sort, the padded token count. Multiply the mean by the corpus size to get tokens, apply the price per million tokens (or divide by a *measured* tokens-per-second on the actual hardware, repeated on a quiet machine), add the storage ($N \times$ bytes per vector) and give a range, not a point, because the rate measured here varied by a factor of about four in this lesson's own runs. State what is truncated, because that is a quality decision and not only a cost.
</details>

---

## Key takeaways

- **What sets the cost of an embedding job?** Tokens, not documents: $10^7$ passages of 200 tokens are $2 \times 10^9$ tokens, about 71 hours at the 7,800 tokens per second measured here on one shared CPU.
- **Where does the waste hide?** In padding: 70.6 percent of the processed tokens in arrival order on a constructed corpus, 0.6 percent fully sorted and 9.5 percent when sorted in windows of 1,000.
- **Does sorting always help?** No, it helps in proportion to the spread of lengths: 48.8 percent padding fell to 11.3 percent on a mix of queries and abstracts, but on abstracts already clipped to 256 tokens the difference was a few points and inside the timing noise.
- **What does a shorter maximum length cost?** Retrieval quality: nDCG@10 was 72.9 at 32 tokens, 74.8 at 64, 77.9 at 128 and 80.5 at 256, while 74.5 percent of the abstracts exceeded 256 tokens and were cut silently.
- **What must a restartable job look like?** Shard files written to a temporary name and renamed, existing shards skipped, and a key that hashes everything that changes the vector and nothing else: the killed job redid 4 of 22 calls.
- **How do I isolate a bad input?** Bisect: one bad text in a batch of 512 cost 19 calls ($2 \log_2 n + 1$), not 512.
- **How small can the vectors be?** float16 and int8 cost nothing measurable on this data (80.5 and 80.7 against 80.5), 1 bit lost 6.9 points (73.6) and a float32 re-score of 50 candidates recovered it (80.4).
- **What is the silent failure?** Writing sorted results to the wrong rows: the stored vector had a mean cosine of 0.136 with the correct one, and nothing raised an error.

## Glossary: terms in one line

- **padding**: filler tokens added to short texts so a batch forms a rectangle.
- **token slot**: one position of the padded batch that the model computes on, real or padded.
- **length sorting**: ordering texts by length before batching so that similar lengths share a batch.
- **truncation**: cutting a text at the model's maximum length, which discards the rest.
- **shard**: a fixed-size piece of the output, written as one file.
- **atomic rename**: writing to a temporary name and renaming, so the final file is complete or absent.
- **idempotent job**: one that can be rerun any number of times and ends in the same state.
- **content-addressed key**: an identifier made by hashing exactly the inputs that determine a vector.
- **bisection**: splitting a failing batch in halves to isolate the one bad input.
- **re-scoring**: ranking a small candidate list again with more precise vectors.

---

## Further Reading & Sources

These were opened for this lesson (on 2026-12-26).

- [OpenAI: Embeddings guide](https://developers.openai.com/api/docs/guides/embeddings) - the input limit of 8192 tokens for the two third-generation embedding models.
- [mteb/scifact](https://huggingface.co/datasets/mteb/scifact) - the documents and queries for the measurements (licence listed as unknown, used for local measurement only).

---

## Next

Continue to **[06-chunking-fixed-size-strategies](../06-chunking-fixed-size-strategies/README.md)** to see how long documents are cut into pieces that fit the model, so that every part of them gets a vector.
