# Module 08: The Embeddings API

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the Embeddings API:**
> **An embeddings request turns each input string into one vector, and almost every bug is in what you do around that call: sending a batch that breaks a documented limit, matching vectors to inputs by position instead of `index`, cutting a vector shorter without renormalising it, or comparing vectors from two different models.** The call itself is one POST with a model name and a list of strings; the discipline is in the batching, the bookkeeping and the comparison.

---

After this lesson you can write the request and read the response of `/v1/embeddings` field by field, plan batches that respect the three documented limits (inputs per request, tokens per input, tokens per request), explain why a vector cut to fewer dimensions must be renormalised and show with numbers what happens when it is not, measure what base64 saves on the wire, count tokens with the tokenizer the guide names, and say what a stand-in server can and cannot prove. No key and no paid call is used: the request and response shapes come from OpenAI's documentation (opened on 2026-12-26), the "provider" in the API demos is a local stand-in, and the similarity experiments run two real open-source embedding models on this machine.

## 1. The question this lesson answers

You have 5,000 support articles and a search box. A model that turns text into a list of numbers makes "find the closest article" possible. How do you call the endpoint so that every article gets its vector, in the right order, without a rejected request? How big are the vectors, what can you shorten, and what must you never mix? And how do you know your own code did these things right when you have no key to test with?

---

## 2. Visual Mental Models

### One request, one list back

```mermaid
flowchart TD
    A["input: a list of strings"] -- "model, dimensions, encoding_format" --> B["POST /v1/embeddings"]
    B --> C["data: one item per input"]
    C -- "item.index says which input" --> D["Your array of vectors"]
    B --> E["usage: prompt_tokens, total_tokens"]
```

The request body has `model` and `input` (required) and optionally `dimensions`, `encoding_format` and `user`. The response is an object with `object: "list"`, a `data` array, the `model` name and a `usage` block. Each `data` item has `object: "embedding"`, an `index` and an `embedding`. The API reference describes `index` as the embedding's position in the list and says to use it to map results back to the original order when you split a batch. These are the fields the stand-in in Section 5 reproduces.

### Shortening a vector: cut, then renormalise

```mermaid
flowchart TD
    A["Full vector, length 1"] -- "keep the first d numbers" --> B["Shorter vector, length below 1"]
    B -- "divide by its own length" --> C["Length 1 again"]
    C --> D["Dot product equals cosine"]
    B -. "skipped" .-> E["Long vectors win the dot product"]
```

The guide says that you can shorten an embedding by removing numbers from the end of the sequence, with the `dimensions` parameter; that the models were trained with a technique that supports this (the January 2024 announcement credits Matryoshka Representation Learning); and that if you shorten a vector yourself you must normalise it afterwards (its example takes the first 256 values and divides by their L2 norm). The dotted path is the bug Section 4 measures.

### The three limits and the models

| | text-embedding-3-small | text-embedding-3-large | text-embedding-ada-002 |
|---|---|---|---|
| Default dimensions | 1536 | 3072 | not stated on the guide page |
| Maximum per input | 8,192 tokens | 8,192 tokens | 8,192 tokens |
| `dimensions` parameter | supported | supported | rejected: "Only supported in text-embedding-3 and later" |

The guide's model table gives the first two rows. The API reference adds the limits that apply to a whole request: a batch holds 1 to 2,048 inputs, each input is limited to 8,192 tokens, and "the sum across all inputs" is limited to 300,000 tokens per request. Inputs must be non-empty. Do not mix strings and token arrays in one batch. All three numbers were read on 2026-12-26 and can change.

---

## 3. Worked Example: Why a Cut Vector Needs a New Length

> [!NOTE]
> **A constructed scenario, not a real incident.** The 4-number "embeddings" are made up so the arithmetic fits on a page; real vectors have hundreds or thousands of numbers. Section 5 repeats the experiment on two real models.

**Setup.** A query and three documents, A, B and C, are vectors of 4 numbers each, scaled to length 1. At full length the dot product and the cosine are the same number, because both vectors have length 1: A scores 0.960, B 0.965 and C 0.912, so the order is B, A, C.

**Cut to 2 numbers, no renormalising.** Keep only the first two numbers of every vector. The lengths are no longer 1: A's cut vector has length 0.755, B's 0.599 and C's 0.346. The *cosine* of the cut vectors still describes direction only: C is now the best match at 1.000, then B at 0.987, then A at 0.933. But the *dot product* multiplies in the lengths: A scores 0.493, B 0.414 and C 0.242. The ranking by dot product is A, B, C, the exact reverse of the ranking by cosine, and the best direction match finishes last because its first two numbers happened to be small. A vector database that indexes by dot product (the usual fast choice for "unit vectors") will return this reversed order.

**Renormalise.** Divide each cut vector by its own length and both measures agree again: C, B, A. With three numbers kept instead of two (the lab's first step) the two rankings still differ, A, B, C by dot against B, A, C by cosine, so the effect is not a quirk of one cut point.

**What goes wrong, and the fix.** The mistake looks harmless because nothing raises an error: the vectors are valid numbers and the database returns results. The fix is one line, `v / norm(v)`, applied to documents and queries alike, or letting the API do it by passing `dimensions` (the guide recommends setting `dimensions` at creation time). The memory side of the same decision is plain arithmetic: 1,000,000 vectors at 4 bytes per number take 12.29 GB at 3072 dimensions, 6.14 GB at 1536, 2.05 GB at 512 and 1.02 GB at 256 (Program 3 prints them).

---

## 4. Runnable Python Example: The Cut, the Batch Plan, the Wire

All three programs use only the standard library, so the Run button works.

### Program 1: the cut and the two rankings

```python
import math

def norm(v): return math.sqrt(sum(x * x for x in v))
def unit(v): n = norm(v); return [x / n for x in v]
def dot(a, b): return sum(x * y for x, y in zip(a, b))
def cosine(a, b): return dot(a, b) / (norm(a) * norm(b))

# CONSTRUCTED 4-number "embeddings" (real ones have hundreds or thousands), already scaled to length 1
docs = {"A": unit([0.75, 0.10, 0.45, 0.48]), "B": unit([0.45, 0.35, 0.30, 0.70]), "C": unit([0.30, 0.17, 0.62, 0.70])}
query = unit([0.55, 0.30, 0.40, 0.50])
print("full vectors (length 1):")
for k, d in docs.items(): print(f"  {k}: norm {norm(d):.3f}  dot {dot(query, d):.3f}  cosine {cosine(query, d):.3f}")

CUT = 2                                                       # keep the first 2 numbers, as the `dimensions` parameter does
cut = {k: d[:CUT] for k, d in docs.items()}; q = query[:CUT]
print(f"\nafter keeping the first {CUT} numbers, NOT renormalised:")
for k, d in cut.items(): print(f"  {k}: norm {norm(d):.3f}  dot {dot(q, d):.3f}  cosine {cosine(q, d):.3f}")
print("  ranking by dot   :", sorted(cut, key=lambda k: -dot(q, cut[k])))
print("  ranking by cosine:", sorted(cut, key=lambda k: -cosine(q, cut[k])))
re = {k: unit(d) for k, d in cut.items()}; qr = unit(q)
print("\nafter renormalising to length 1:")
print("  ranking by dot   :", sorted(re, key=lambda k: -dot(qr, re[k])))
print("  ranking by cosine:", sorted(re, key=lambda k: -cosine(qr, re[k])))
```

**Output:**

```text
full vectors (length 1):
  A: norm 1.000  dot 0.960  cosine 0.960
  B: norm 1.000  dot 0.965  cosine 0.965
  C: norm 1.000  dot 0.912  cosine 0.912

after keeping the first 2 numbers, NOT renormalised:
  A: norm 0.755  dot 0.493  cosine 0.933
  B: norm 0.599  dot 0.414  cosine 0.987
  C: norm 0.346  dot 0.242  cosine 1.000
  ranking by dot   : ['A', 'B', 'C']
  ranking by cosine: ['C', 'B', 'A']

after renormalising to length 1:
  ranking by dot   : ['C', 'B', 'A']
  ranking by cosine: ['C', 'B', 'A']
```

The three blocks are the worked example. Look at the second block as a table of what each measure sees: `norm` is how long the cut vector became, `dot` mixes length and direction, `cosine` is direction alone. The two rankings are exact reverses. After renormalising, the two columns of the third block agree, which is why the guide can say you may compute cosine similarity with a dot product when the vectors have unit length: that is a statement about the vectors, and it stops being true when you change them.

### Program 2: plan batches against the documented limits

The program builds 5,000 documents with constructed token counts (mostly short, a few very long), then plans requests two ways: cutting a batch only when it holds 2,048 inputs, and cutting it when either the input count or the 300,000-token sum would be exceeded. An input longer than 8,192 tokens is cut to the limit here; in real code you would split the document into chunks first.

```python
import random

MAX_ITEMS, MAX_ONE, MAX_SUM = 2048, 8192, 300_000          # the limits in the API reference: items per request, tokens per input, tokens per request
rng = random.Random(1)
docs = [min(int(rng.lognormvariate(5.6, 1.1)) + 1, 12000) for _ in range(5000)]       # CONSTRUCTED token counts: mostly short, a few very long
print(f"{len(docs)} documents, {sum(docs):,} tokens in all, longest {max(docs):,}, {sum(d > MAX_ONE for d in docs)} over {MAX_ONE:,}")

def plan(counts, by_tokens):
    batches, cur, tot = [], [], 0
    for i, c in enumerate(counts):
        c = min(c, MAX_ONE)                                  # an over-long document must be cut or split first; here: cut to the limit
        if cur and (len(cur) == MAX_ITEMS or (by_tokens and tot + c > MAX_SUM)):
            batches.append((cur, tot)); cur, tot = [], 0
        cur.append(i); tot += c
    return batches + [(cur, tot)]

for by_tokens in (False, True):
    b = plan(docs, by_tokens)
    over = sum(t > MAX_SUM for _, t in b)
    print(f"{'count and token limits' if by_tokens else 'item count only':<22}: {len(b)} requests, largest {max(t for _, t in b):>8,} tokens, {over} over the {MAX_SUM:,} limit")
```

**Output:**

```text
5000 documents, 2,417,996 tokens in all, longest 12,000, 9 over 8,192
item count only       : 3 requests, largest 1,014,039 tokens, 3 over the 300,000 limit
count and token limits: 9 requests, largest  299,973 tokens, 0 over the 300,000 limit
```

The corpus holds 2,417,996 tokens, and 9 documents are over the per-input limit. Batching by item count alone makes 3 requests of up to 1,014,039 tokens, and all 3 break the 300,000-token limit: a batch limit of 2,048 *items* says nothing about *tokens*. Batching by both limits makes 9 requests, the largest 299,973 tokens, none over. The token count is the one that bites, because documents are not equally long.

### Program 3: what base64 saves on the wire

The reference lists `encoding_format` as `float` (the default) or `base64`. A base64 string holds the vector as raw little-endian 32-bit floats. The program builds unit vectors of three sizes and measures the text sizes of the three representations. The JSON sizes depend on how many digits the writer prints, which the documentation does not state, so two cases are shown: Python's default (up to 17 significant digits for a 64-bit float) and a writer that prints 8 significant digits.

```python
import base64, json, random, struct

rng = random.Random(0)
print(f"{'dims':>5} {'float32 bytes':>14} {'base64 chars':>13} {'JSON, repr':>11} {'JSON, 8 digits':>15}  round-trip")
for dims in (256, 1536, 3072):
    v = [rng.gauss(0, 1) for _ in range(dims)]
    n = sum(x * x for x in v) ** 0.5
    v = [x / n for x in v]                                           # a unit vector, as the guide says the embeddings are
    raw = struct.pack(f"<{dims}f", *v)                               # what the base64 string holds: little-endian float32
    b64 = base64.b64encode(raw).decode()
    json_repr = json.dumps(v)                                        # Python prints a float64 with up to 17 significant digits
    json_8 = json.dumps([float(f"{x:.8g}") for x in v])              # a JSON that prints about 8 significant digits
    back = struct.unpack(f"<{dims}f", base64.b64decode(b64))
    err = max(abs(a - b) for a, b in zip(v, back))
    cos = sum(a * b for a, b in zip(v, back))
    print(f"{dims:>5} {len(raw):>14,} {len(b64):>13,} {len(json_repr):>11,} {len(json_8):>15,}  max error {err:.1e}, cosine {cos:.9f}")

print("\nfloat32 memory for 1,000,000 vectors (1,000,000 x dims x 4 bytes):")
for dims in (3072, 1536, 1024, 512, 256):
    print(f"  {dims:>5} dims -> {1_000_000 * dims * 4 / 1e9:6.2f} GB")
```

**Output:**

```text
 dims  float32 bytes  base64 chars  JSON, repr  JSON, 8 digits  round-trip
  256          1,024         1,368       5,611           3,431  max error 7.0e-09, cosine 1.000000001
 1536          6,144         8,192      34,217          21,130  max error 3.5e-09, cosine 1.000000001
 3072         12,288        16,384      68,825          42,608  max error 1.8e-09, cosine 1.000000001

float32 memory for 1,000,000 vectors (1,000,000 x dims x 4 bytes):
   3072 dims ->  12.29 GB
   1536 dims ->   6.14 GB
   1024 dims ->   4.10 GB
    512 dims ->   2.05 GB
    256 dims ->   1.02 GB
```

For 1,536 dimensions the base64 string is 8,192 characters, because 6,144 bytes take 4 characters per 3 bytes. As JSON text the same vector takes 21,130 characters at 8 significant digits and 34,217 at Python's default, so base64 is about 2.6 times smaller than the 8-digit case and 4.2 times smaller than the 17-digit case. Those ratios are for random vectors and these two writers; I did not measure the real service's JSON, so treat the first as an order of magnitude, not a guarantee. What is exact: decoding loses only float32 rounding (a largest error of 3.5e-09 per number here, and a cosine of 1.000000001 against the original, the extra 1e-09 being rounding noise), which does not matter for search.

---

## 5. Practical CLI Workflows: A Stand-In, Real Tokens, Real Embeddings

> [!IMPORTANT]
> **Steps 1 and 2 come from a local stand-in that follows the documented shape, not from the provider.** Its vectors are pseudo-random numbers generated from a hash of the text: the same text always gives the same vector, and the vectors carry **no meaning at all**, so never use the stand-in for similarity. It also answers in reverse order on purpose, to test your index handling; I did not observe the real service reorder results. No key is used. Steps 3 and 4 are different: Step 3 counts real tokens with the tokenizer the guide names, and Step 4 runs two real open-source embedding models on this machine. Everything ran on 2026-12-26 with Python 3.13.14 on Windows, `openai` 3.76.1, `tiktoken` 0.14.0, `sentence-transformers` 6.3.0, `torch` 2.16.0 (CPU build), `scipy` 1.18.1.

### Step 1: the stand-in and what the SDK sends

The stand-in enforces the limits the reference gives (1 to 2,048 inputs, no empty strings) and refuses `dimensions` for `text-embedding-ada-002`; the wording of its errors is its own.

```python
import base64, hashlib, json, random, struct, threading
from http.server import BaseHTTPRequestHandler, HTTPServer

LOG = []                                                 # every request the server received
DEFAULT_DIMS = {"text-embedding-3-small": 1536, "text-embedding-3-large": 3072}

def fake_vector(text, dims):
    """A repeatable pseudo-embedding: the same text always gives the same unit vector. It carries NO meaning."""
    rng = random.Random(hashlib.sha256(text.encode()).digest())
    v = [rng.gauss(0, 1) for _ in range(dims)]
    n = sum(x * x for x in v) ** 0.5
    return [x / n for x in v]

def reply(body):
    inputs = body["input"] if isinstance(body["input"], list) else [body["input"]]
    if not 1 <= len(inputs) <= 2048 or any(x == "" for x in inputs):                 # limits from the API reference
        return 400, {"error": {"message": "stand-in: input must hold 1 to 2,048 non-empty items", "type": "invalid_request_error"}}
    if body["model"] == "text-embedding-ada-002" and "dimensions" in body:             # 'dimensions' is for text-embedding-3 and later
        return 400, {"error": {"message": "stand-in: dimensions is not supported by this model", "type": "invalid_request_error"}}
    dims = body.get("dimensions") or DEFAULT_DIMS.get(body["model"], 1536)
    data = []
    for i, text in enumerate(inputs):
        v = fake_vector(text, dims)
        emb = v if body.get("encoding_format", "float") == "float" else base64.b64encode(struct.pack(f"<{dims}f", *v)).decode()
        data.append({"object": "embedding", "index": i, "embedding": emb})
    data.reverse()                                       # the stand-in answers in reverse order on purpose, to test index handling
    n = sum(len(t.split()) for t in inputs)              # a crude token count: the stand-in does not tokenise
    return 200, {"object": "list", "data": data, "model": body["model"], "usage": {"prompt_tokens": n, "total_tokens": n}}

class H(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        LOG.append({"path": self.path, "body": body})
        code, out = reply(body) if self.path == "/v1/embeddings" else (404, {"error": {"message": "unknown path"}})
        data = json.dumps(out).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)
    def log_message(self, *a): pass

def start():
    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_port}/v1"
```

```python
import json, base64, struct, openai
from standin import start, LOG

srv, base = start()
client = openai.OpenAI(base_url=base, api_key="not-used")
print("openai", openai.__version__)
texts = ["refund policy", "reset my password", "shipping to Norway"]

r = client.embeddings.create(model="text-embedding-3-small", input=texts, dimensions=256)
print("body the SDK sent:", {k: v for k, v in LOG[-1]["body"].items()})
print("response type:", type(r).__name__, "| model:", r.model, "| usage:", r.usage.prompt_tokens, r.usage.total_tokens)
print("order of items as returned:", [d.index for d in r.data], "| dims:", len(r.data[0].embedding), "| type of one number:", type(r.data[0].embedding[0]).__name__)

vectors = [None] * len(texts)                       # put each vector back where its input was, by index
for d in r.data: vectors[d.index] = d.embedding
naive = [d.embedding for d in r.data]               # what you get if you trust the order of the list
print("first vector is the one for", repr(texts[0]), "->", vectors[0] == client.embeddings.create(model="text-embedding-3-small", input=[texts[0]], dimensions=256).data[0].embedding)
print("naive position 0 equals the vector for", repr(texts[0]), "->", naive[0] == vectors[0])
print("norm of one vector:", round(sum(x * x for x in vectors[0]) ** 0.5, 6))

r2 = client.embeddings.create(model="text-embedding-3-small", input=["hello"], dimensions=8, encoding_format="base64")
print("\nbase64 request body:", LOG[-1]["body"]["encoding_format"], "| the SDK gave back a", type(r2.data[0].embedding).__name__, "of length", len(r2.data[0].embedding))

for label, kwargs in (("empty string", {"input": [""]}), ("2,049 inputs", {"input": ["x"] * 2049}), ("dimensions on ada-002", {"input": ["x"], "model": "text-embedding-ada-002", "dimensions": 64})):
    try:
        client.embeddings.create(**{"model": "text-embedding-3-small", **kwargs})
    except openai.BadRequestError as e:
        print(f"{label:<22} -> {e.status_code} {e.body['message']}")
srv.shutdown()
```

**Output** (from the stand-in, not from the provider):

```text
openai 3.76.1
body the SDK sent: {'model': 'text-embedding-3-small', 'input': ['refund policy', 'reset my password', 'shipping to Norway'], 'dimensions': 256, 'encoding_format': 'base64'}
response type: CreateEmbeddingResponse | model: text-embedding-3-small | usage: 8 8
order of items as returned: [2, 1, 0] | dims: 256 | type of one number: float
first vector is the one for 'refund policy' -> True
naive position 0 equals the vector for 'refund policy' -> False
norm of one vector: 1.0

base64 request body: base64 | the SDK gave back a str of length 44
empty string           -> 400 stand-in: input must hold 1 to 2,048 non-empty items
2,049 inputs           -> 400 stand-in: input must hold 1 to 2,048 non-empty items
dimensions on ada-002  -> 400 stand-in: dimensions is not supported by this model
```

The body is the first surprise. The program never set `encoding_format`, yet the stand-in received `'encoding_format': 'base64'`: in this SDK version (`openai/lib/_parsing/_embeddings.py`) the request is sent with `base64` whenever the caller did not choose a format, and the response is decoded back into a list of Python floats before you see it (the type of one number is `float`). So with the Python SDK you get the smaller payload without asking, and a call that passes `encoding_format="base64"` yourself gets the raw string back (a `str` of length 44 for 8 dimensions: 32 bytes take 44 base64 characters). Whether other SDKs, or a plain HTTP client, do the same is not something to assume; check the request your client sends.

The second block is the index guard. The stand-in returned the items in the order `[2, 1, 0]`. Putting each vector back by `item.index` gives the right vector for `'refund policy'`; trusting the list order gives the vector of the last input instead (`False` on the naive line). The norm of one returned vector is 1.0, matching the guide's statement that OpenAI embeddings have unit length (the stand-in normalises on purpose). The three errors at the bottom are the documented limits: an empty string, 2,049 inputs, and `dimensions` on an ada model.

### Step 2: the same call on the wire

```bash
python -c "
from standin import start; import time
s, b = start(); print(b, flush=True); time.sleep(5)" > port.txt &
sleep 2
curl -s -X POST "$(cat port.txt)/embeddings" -H "Content-Type: application/json" \
  -d '{"model":"text-embedding-3-small","input":["first","second"],"dimensions":3,"encoding_format":"float"}' | python -m json.tool
```

**Output** (from the stand-in):

```text
{
    "object": "list",
    "data": [
        {
            "object": "embedding",
            "index": 1,
            "embedding": [
                0.629801626321991,
                0.24185929938349715,
                -0.7381422564681548
            ]
        },
        {
            "object": "embedding",
            "index": 0,
            "embedding": [
                -0.9305964562377105,
                -0.06596664769932817,
                -0.3600536585415121
            ]
        }
    ],
    "model": "text-embedding-3-small",
    "usage": {
        "prompt_tokens": 2,
        "total_tokens": 2
    }
}
```

With `encoding_format` set to `float` and `dimensions` set to 3, the shape of the response is visible: `object: "list"`, two `data` items with `object: "embedding"`, an `index` each, a `model` and a `usage` block with `prompt_tokens` and `total_tokens`. The stand-in's `usage` counts whitespace-separated words, not tokens, so its numbers mean nothing; the real service reports tokens.

### Step 3: count tokens with the tokenizer the guide names

The guide says to use `cl100k_base` for the third-generation embedding models. Counting before you send is how Program 2's plan gets its numbers.

```python
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")                 # the guide names cl100k_base for the third-generation embedding models
print("tiktoken", tiktoken.__version__, "| vocabulary size", enc.n_vocab)
samples = {
    "short English": "You can return any item within 30 days for a full refund.",
    "code": "def cosine(a, b):\n    return dot(a, b) / (norm(a) * norm(b))",
    "German": "Rückgabe ist innerhalb von dreißig Tagen möglich, der Betrag wird erstattet.",
    "Hindi": "तीस दिनों के भीतर आप कोई भी सामान वापस कर सकते हैं।",
    "digits": "0123456789 " * 4,
}
print(f"{'text':<14}{'characters':>11}{'words':>7}{'tokens':>8}{'tokens/word':>13}")
for name, t in samples.items():
    n = len(enc.encode(t)); w = len(t.split())
    print(f"{name:<14}{len(t):>11}{w:>7}{n:>8}{n / w:>13.2f}")
long_text = "The quick brown fox jumps over the lazy dog. " * 1000
n = len(enc.encode(long_text))
print(f"\n{len(long_text.split()):,} words of repeated English -> {n:,} tokens: {'over' if n > 8192 else 'under'} the 8,192-token limit for one input")
```

**Output:**

```text
tiktoken 0.14.0 | vocabulary size 100277
text           characters  words  tokens  tokens/word
short English          57     12      14         1.17
code                   60     10      22         2.20
German                 76     11      22         2.00
Hindi                  51     12      48         4.00
digits                 44      4      20         5.00

9,000 words of repeated English -> 10,001 tokens: over the 8,192-token limit for one input
```

The ratio of tokens to words is not a constant: 1.17 for a short English sentence, 2.2 for code, 2.0 for German, 4.0 for Hindi and 5.0 for a run of digits. A rule of thumb such as "a token is three quarters of a word" fits English prose and fails the others, so a chunker that counts words will under-count a Hindi corpus by a factor of three or more and overflow the token limits of Program 2. The last line shows a single input of 9,000 words (repeated English) at 10,001 tokens, over the 8,192 limit: such an input would have to be split before sending.

### Step 4: shorten two real embedding models and measure

Two real models, on a real task. The task is STS-B (GLUE validation, 1,500 sentence pairs, each with a human similarity score from 0 to 5). For each pair the program computes a similarity from the first `d` numbers of the two vectors, and reports the Spearman correlation between that similarity and the human score (higher is better; 1 is a perfect ranking). It does this twice: with the raw dot product of the cut vectors, and with cosine (cut, renormalise, then dot). The models are `all-MiniLM-L6-v2`, a 384-dimension model whose vectors have length 1, and `mxbai-embed-xsmall-v1`, a 384-dimension model whose model card says it supports Matryoshka Representation Learning. Both are small open models, not OpenAI's.

```python
import numpy as np, scipy, sentence_transformers, torch
from datasets import load_dataset
from scipy.stats import spearmanr
from sentence_transformers import SentenceTransformer

ds = load_dataset("nyu-mll/glue", "stsb", split="validation")           # 1,500 sentence pairs with a human similarity score from 0 to 5
gold = np.array(ds["label"])
print("sentence-transformers", sentence_transformers.__version__, "| torch", torch.__version__, "| scipy", scipy.__version__, "|", len(ds), "pairs (GLUE STS-B validation)")

def rho(a, b, dims, how):
    a, b = a[:, :dims], b[:, :dims]                                    # keep the first `dims` numbers, as the dimensions parameter does
    if how == "cosine":                                                # renormalise, then compare
        a = a / np.linalg.norm(a, axis=1, keepdims=True); b = b / np.linalg.norm(b, axis=1, keepdims=True)
    return spearmanr((a * b).sum(axis=1), gold).statistic              # "dot" = the raw dot product of the cut vectors

for name in ("sentence-transformers/all-MiniLM-L6-v2", "mixedbread-ai/mxbai-embed-xsmall-v1"):
    m = SentenceTransformer(name, model_kwargs={"dtype": torch.float32})
    a = m.encode(ds["sentence1"], batch_size=64); b = m.encode(ds["sentence2"], batch_size=64)
    full = a.shape[1]
    print(f"\n{name}: {full} dimensions; mean norm of the raw vectors {np.linalg.norm(a, axis=1).mean():.3f}")
    print(f"{'dims':>6}{'Spearman, dot of cut':>22}{'Spearman, cosine':>18}{'mean norm after cut':>21}")
    for dims in (full, full // 2, full // 4, full // 8, full // 16, full // 32):
        print(f"{dims:>6}{rho(a, b, dims, 'dot'):>22.3f}{rho(a, b, dims, 'cosine'):>18.3f}{np.linalg.norm(a[:, :dims], axis=1).mean():>21.3f}")
```

**Output** (real models, this machine's CPU, one run):

```text
sentence-transformers 6.3.0 | torch 2.16.0+cpu | scipy 1.18.1 | 1500 pairs (GLUE STS-B validation)

sentence-transformers/all-MiniLM-L6-v2: 384 dimensions; mean norm of the raw vectors 1.000
  dims  Spearman, dot of cut  Spearman, cosine  mean norm after cut
   384                 0.867             0.867                1.000
   192                 0.846             0.863                0.701
    96                 0.798             0.849                0.495
    48                 0.743             0.831                0.346
    24                 0.648             0.796                0.247
    12                 0.542             0.735                0.173

mixedbread-ai/mxbai-embed-xsmall-v1: 384 dimensions; mean norm of the raw vectors 4.979
  dims  Spearman, dot of cut  Spearman, cosine  mean norm after cut
   384                 0.679             0.870                4.979
   192                 0.672             0.867                3.496
    96                 0.655             0.852                2.467
    48                 0.623             0.832                1.728
    24                 0.560             0.796                1.230
    12                 0.492             0.734                0.862
```

Four findings, each from the table. **(1) Renormalising matters more than the number of dimensions.** For the first model at 12 dimensions, the raw dot product of the cut vectors gives a correlation of 0.542, and cosine gives 0.735; the cut vectors have a mean norm of 0.173, so every document is scaled by a different amount. **(2) The loss from cutting is gradual.** Both models keep most of their quality at 96 dimensions (0.849 and 0.852 by cosine, against 0.867 and 0.870 at 384) and lose about 0.13 by 12 dimensions (0.735 and 0.734). **(3) The model trained for truncation did not degrade less here.** The two curves are almost identical by cosine, so on this task, with these two small models, I cannot show the benefit that the Matryoshka paper and OpenAI's announcement describe; a different task, a larger model or the real `dimensions` parameter might show it, and that was not tested. **(4) Unit length is a property of a model, not of embeddings in general.** The second model's raw vectors have a mean norm of 4.979, so its dot product and cosine disagree even at 384 dimensions (0.679 against 0.870). The guide states that OpenAI's embeddings have unit length; for any other model, check the norm before you let a database use the dot product.

---

## 6. Going Deeper

**What the reference documents, and what it leaves out.** The request parameters are `input` (a string, an array of strings, or token arrays), `model`, `dimensions` (minimum 1, for `text-embedding-3` and later), `encoding_format` (`float` or `base64`) and `user` (an identifier for abuse monitoring). The reference also says: "If you change models, re-embed both the corpus and the queries." The response carries `usage.prompt_tokens` and `usage.total_tokens`. The guide's FAQ gives `cl100k_base` for token counting, recommends cosine similarity, and states that OpenAI embeddings have unit length so the dot product gives the cosine. Neither page, as read, says how the service orders the `data` array, what the exact error text is for an oversized request, or what the JSON float format looks like, so this lesson does not claim any of them.

**Cost is arithmetic you can do before you spend.** Embedding is priced per input token (the guide says so and points to the pricing page; it gives no rate in the text I read). The January 25, 2024 announcement listed $0.00002 per 1,000 tokens for `text-embedding-3-small`, $0.00013 for `text-embedding-3-large` and $0.0001 for `text-embedding-ada-002`; prices change, so read the current page before you budget. As a method: tokens in the corpus, divided by 1,000, times the rate. For the constructed 2,417,996-token corpus of Program 2 at the 2024 small-model rate that is 2,417.996 times $0.00002, about $0.048. The same corpus embedded again after changing models costs the same again, which is why model changes are planned, not casual.

**The announcement's benchmark claims, with a caveat.** The same post reported MIRACL and MTEB averages of 31.4% and 61.0% for ada-002, 44.0% and 62.3% for `text-embedding-3-small`, and 54.9% and 64.6% for `text-embedding-3-large`, and said a `text-embedding-3-large` embedding shortened to 256 dimensions still outperformed an unshortened ada-002 embedding of 1,536 dimensions on MTEB. Those are the provider's own figures on public benchmarks, from one date; they do not predict your corpus. Step 4 above is the kind of small measurement you should run on your own data instead.

**What Matryoshka training is.** Kusupati et al. (2022) propose training one representation so that its first `d` numbers are themselves a good, smaller representation, for several nested values of `d`. The abstract reports up to 14 times smaller embedding size for ImageNet-1K classification at the same accuracy and up to 14 times real-world speed-ups for large-scale retrieval on ImageNet-1K and 4K. That is vision and large-scale retrieval; the text-embedding results of any particular model are that model's own, which is why Step 4 measures rather than assumes.

**Normalisation conventions.** Models fall into two camps: those that output unit vectors (the dot product is the cosine) and those that do not. Vector databases then offer a dot-product index and a cosine index; the two agree only on unit vectors. If your store uses a dot-product index, you must normalise everything you insert and everything you query.

**Retries, ordering and idempotency.** Embedding the same text twice with the same model should give the same vector up to numerical noise, so re-running a failed batch is safe in principle; store a hash of the text and the model name with each vector, so that a re-run can skip finished items and a model change is detected. This is practice advice, not documented behaviour of the service.

**Other providers.** Gemini, Anthropic's partners and open-source servers expose embeddings with their own parameter names (task types, output dimensionality, prefixes for queries and documents). Read each one's documentation; the reference above covers only OpenAI's.

---

## 7. Hands-On Lab: Plan, Cut, Count, Compare

**Goal.** By the end you will have reproduced the reversed ranking from a cut vector, planned batches against the three limits, counted real tokens, called an embeddings endpoint through the SDK without a key, and measured what shortening does to two models.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Step 3 needs `openai` in a virtual environment and the stand-in of Section 5. Step 4 needs `tiktoken`. The Stretch task needs `sentence-transformers` and a few hundred MB of model files, and Section 5's Step 4 also needs `datasets` and `scipy`.

### Step 1: change the cut point

Run Program 1 with `CUT = 3` instead of 2. Predict the two rankings of the non-renormalised vectors before you run it.

<details>
<summary>Answer</summary>

By dot product the order is A, B, C (A 0.693, B 0.554, C 0.520); by cosine it is B, A, C (B 0.987, A 0.951, C 0.880). After renormalising, both agree on B, A, C. The two rankings still differ at 3 numbers, but less than at 2: C has moved from first by cosine to last by both, because its third number is large and its direction now differs from the query's.
</details>

### Step 2: tighten a limit

Run Program 2 with `MAX_SUM = 100_000`.

### Step 3: break a limit through the SDK

Run the SDK program of Section 5. Add a request with `input=["x"] * 2048` and one with `input=["x"] * 2049`. Which is refused by the stand-in, and which documented rule is that?

### Step 4: count your own text

Add two strings of your own to the `samples` dictionary of the tokenizer program (a line of code from your project and a sentence in another language). What is the tokens-to-words ratio?

### Change one thing and predict

In Program 2, change `MAX_SUM` from 300,000 to 100,000 and predict how many requests the token-aware plan makes (it made 9) and how many the item-count-only plan makes, and how many of those exceed the new limit.

<details>
<summary>Answer</summary>

The token-aware plan makes 25 requests, the largest 99,987 tokens, none over the limit. The item-count-only plan still makes 3 requests (its rule is the 2,048-input cap, which did not change), the largest 1,014,039 tokens, so all 3 are over the 100,000 limit. Lowering the limit raised the number of requests by a factor of about 2.8, close to 3, which is the ratio of the two limits (300,000 to 100,000): when the token limit is the one that binds, requests scale with it.
</details>

### Stretch

Take your own set of 100 short documents and 20 queries with known answers, embed them with an open model, and measure how many answers are in the top 3 at full length, at a quarter of the dimensions with renormalising, and at a quarter without. Which of your two cuts did more damage? No solution is given.

### What you should have noticed

Nothing in the first half needed a key. The limits, the index mapping, the base64 decode and the renormalising are all ordinary code that you can test offline, and the experiments with real models are the part a stand-in cannot give you. The mistakes that hurt (a batch over a token limit, a vector cut without a new length, vectors from two models in one index) fail quietly or late.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Search quality dropped after "just changing the model name".</b></summary>

**Situation.** A team switches the query-side embedding to a newer model but leaves the stored document vectors from the old model; both happen to have 1,536 dimensions.

**Question.** What do you check?

**Answer.** The reference says: "If you change models, re-embed both the corpus and the queries." Two models can output vectors of the same length that mean different things in each position, so matching dimensions proves nothing. Check, for every stored vector, which model and which `dimensions` value produced it (store both as metadata next to the vector) and refuse to compare vectors whose metadata differ. A pass is a store where one value of (model, dimensions) holds for the whole index; a fail is any mixture. I did not measure how bad a cross-model comparison is, so this lesson does not give a number; build a small labelled set and measure it before you decide to skip a re-embed.
</details>

<details>
<summary><b>Checkpoint 2: Shortened vectors rank the wrong documents first.</b></summary>

**Situation.** Storage was cut by slicing every vector to its first 256 numbers; a dot-product index is used, and results look wrong for short documents.

**Question.** What do you check and what do you change?

**Answer.** Check the norms of the stored vectors: they should be 1.0 (Step 4 printed a mean of 0.173 after cutting a 384-dimension unit vector to 12 numbers). Cut vectors with unequal norms make a dot-product index favour the longest vectors, which is the reversed ranking of Program 1. Renormalise documents and queries after cutting, or pass `dimensions` so the service does it. Then re-run a labelled check; in Step 4 the renormalised correlation at 12 dimensions was 0.735 against 0.542 without it. A pass is a norm of 1.0 within rounding for every vector.
</details>

<details>
<summary><b>Checkpoint 3: A batch is rejected, or a vector lands on the wrong document.</b></summary>

**Situation.** An indexing job fails on some batches with a client error, and a later audit shows a few documents with the neighbouring document's vector.

**Question.** What do you check?

**Answer.** For the rejections, compare each batch with the three documented limits: 1 to 2,048 inputs, at most 8,192 tokens per input, at most 300,000 tokens per request, and no empty strings. Count tokens with `cl100k_base` (Step 3), not words. For the misplaced vectors, check that results are assigned by `item.index`, not by list position, and write the test with a stand-in that answers in reverse order, as Step 1 does: the naive code fails it on the first call. A pass is a unit test with a reversed response that still stores every vector under the right id.
</details>

---

## Key takeaways

- **What does one embeddings request return?** A list with one item per input, each with an `index`, an `embedding` and `object: "embedding"`, plus the model name and a `usage` block of prompt and total tokens.
- **What are the three limits on a request?** 1 to 2,048 inputs, at most 8,192 tokens per input and at most 300,000 tokens summed over the request (API reference, read 2026-12-26); in the constructed corpus, batching by item count alone put all 3 requests over the token limit.
- **How do you match vectors to inputs?** By `item.index`, never by list position; the stand-in answered in order `[2, 1, 0]` and the naive code returned the wrong vector.
- **Why renormalise after cutting a vector?** The cut vector is shorter than 1, and a dot-product index then ranks by length as well as direction: in the worked example the dot ranking was the exact reverse of the cosine ranking, and on STS-B at 12 dimensions it cost 0.735 against 0.542 in Spearman correlation.
- **What did the Python SDK send by default?** `encoding_format: "base64"`, decoded back into floats for you, in this version (3.76.1); a base64 vector of 1,536 dimensions is 8,192 characters.
- **How many tokens is a word?** It depends on the text: 1.17 for short English, 2.2 for code, 4.0 for Hindi and 5.0 for digits with `cl100k_base`, so chunkers must count tokens, not words.
- **Is unit length guaranteed?** Only for models that say so: the guide says OpenAI's embeddings have unit length; a real open model in the lesson had a mean norm of 4.979, and its dot product and cosine disagreed.
- **Can you compare vectors from two models?** No: the reference says to re-embed both the corpus and the queries when you change models.

## Glossary: terms in one line

- **embedding**: a list of numbers that represents a piece of text so that similar texts get similar lists.
- **dimensions**: the number of values in the vector; set with the `dimensions` parameter on third-generation models.
- **index (response item)**: the position of an input in the request, carried on each returned item.
- **encoding_format**: `float` for a JSON list of numbers, `base64` for a string holding raw 32-bit floats.
- **L2 norm**: the length of a vector, the square root of the sum of its squares.
- **cosine similarity**: the dot product of two vectors divided by the product of their lengths; direction only.
- **renormalise**: divide a vector by its own length so that it has length 1 again.
- **Matryoshka representation learning**: training so that the first d numbers of a vector are a good smaller embedding.
- **cl100k_base**: the tokenizer the guide names for counting tokens for the third-generation embedding models.
- **stand-in**: a local program that answers in a provider's documented shape, used to run client code without a key.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-26.

- [OpenAI embeddings guide](https://developers.openai.com/api/docs/guides/embeddings) - models, default dimensions, shortening and normalising, `cl100k_base`, unit length, cosine similarity.
- [OpenAI API reference: embeddings, create](https://developers.openai.com/api/reference/resources/embeddings/methods/create) - request parameters and limits (2,048 inputs, 8,192 tokens each, 300,000 per request), response fields.
- [New embedding models and API updates (OpenAI, January 25, 2024)](https://openai.com/index/new-embedding-models-and-api-updates/) - the `dimensions` parameter, the benchmark table and the prices of that date.
- [Matryoshka Representation Learning (Kusupati et al., 2022)](https://arxiv.org/abs/2205.13147) - nested coarse-to-fine representations.
- [mixedbread-ai/mxbai-embed-xsmall-v1](https://huggingface.co/mixedbread-ai/mxbai-embed-xsmall-v1) and [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) - the two open models of Step 4; [GLUE STS-B](https://huggingface.co/datasets/nyu-mll/glue) is the dataset.
- Software: `openai` 3.76.1, `tiktoken` 0.14.0, `sentence-transformers` 6.3.0, `torch` 2.16.0, `scipy` 1.18.1.

---

## Next

Continue to **[Module 09: Vision and Audio Inputs](../09-vision-and-audio-inputs/README.md)**, which sends images and sound to a model instead of text only.
