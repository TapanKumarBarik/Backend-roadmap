# Multi-Head Attention

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

**The question this lesson answers.** Why does a Transformer run several small attention computations side by side instead of one big one, what does that cost in parameters and arithmetic, and what do grouped-query and multi-query attention change? After this lesson you can count the parameters and the key-value cache of an attention layer from its head counts, and spot the layout bug that scrambles heads.

> [!TIP]
> **The Golden Rule of Multi-Head Attention:**
> **Split the width, do not multiply the work.** With $h$ heads each head works in $d_{head} = d_{model} / h$ dimensions, so the four projection matrices still hold $4 d_{model}^2$ numbers and the score computation still costs $n^2 d_{model}$ multiplications, whatever $h$ is. What changes is that there are $h$ separate softmaxes, so a query can read several places at once instead of one blended average.

---

## 1. Visual Mental Models: Split, Attend, Merge

```mermaid
flowchart TD
    X["Input x: n tokens of width d_model"] --> Proj["Project: Q, K and V, each n by d_model"]
    Proj --> Split["Split the columns into h heads of width d_head"]
    Split --> Att["Each head: its own scores, softmax and weighted sum of values"]
    Att --> Merge["Concatenate the h outputs back to width d_model"]
    Merge --> Out["Output projection W_O mixes the heads"]
```

The formulas from Section 3.2.2 of [Attention Is All You Need](https://arxiv.org/abs/1706.03762):

$$\text{MultiHead}(Q,K,V) = \text{Concat}(\text{head}_1, \dots, \text{head}_h)\,W^O \qquad \text{head}_i = \text{Attention}(Q W^Q_i,\; K W^K_i,\; V W^V_i)$$

Grouped-query attention (Section "Going deeper") changes only which key/value head a query head reads. With 8 query heads and 2 key/value heads, each group of 4 query heads shares one:

```mermaid
flowchart TD
    G1["Query heads 0 to 3"] --> K1["Key and value head 0"]
    G2["Query heads 4 to 7"] --> K2["Key and value head 1"]
    K1 --> Cache["The cache stores 2 key/value heads per token, not 8"]
    K2 --> Cache
```

The original base model used $h = 8$ with $d_k = d_v = d_{model}/h = 64$ and $d_{model} = 512$. The paper says that multi-head attention "allows the model to jointly attend to information from different representation subspaces at different positions" and that "with a single attention head, averaging inhibits this". Because each head is narrower, "the total computational cost is similar to that of single-head attention with full dimensionality".

---

## 2. The Evidence From the Paper, and Its Limits

The paper's ablation (Table 3, rows A, English-to-German development set, computation held constant) varied the head count:

| Heads $h$ | $d_k = d_v$ | Dev BLEU | Dev perplexity |
| :--- | :--- | :--- | :--- |
| 1 | 512 | 24.9 | 5.29 |
| 4 | 128 | 25.5 | 5.00 |
| 8 (base) | 64 | 25.8 | 4.92 |
| 16 | 32 | 25.8 | 4.91 |
| 32 | 16 | 25.4 | 5.01 |

The authors summarise it: "single-head attention is 0.9 BLEU worse than the best setting, quality also drops off with too many heads". That is one translation model on one development set, so the right reading is that a middle count worked best there, not that 8 is a law. The paper's figures of attention heads (layer 5 of 6) show two heads that are "apparently involved in anaphora resolution", the word "apparently" being theirs.

A later study, [Are Sixteen Heads Really Better than One?](https://arxiv.org/abs/1905.10650) (Michel, Levy and Neubig, 2019), found that in trained models "a large percentage of attention heads can be removed at test time without significantly impacting performance", and that some layers can be reduced to a single head. So heads are cheap to have during training and many turn out to be redundant afterwards.

---

## 3. Worked Example: One Query That Needs Two Tokens

> [!NOTE]
> **A constructed example, not a real incident.** The older version of this lesson told a story of a production outage with a quoted garbled output; none of it could be checked and it has been removed. The scores below are set by hand to show what one softmax can and cannot express. Nothing is trained.

Token 3 needs to read token 0 and token 2. Token 0 carries the value $[1, 0]$ and token 2 carries $[0, 1]$. With **one head**, one softmax has to spread its weight over both keys, so it gives 0.5 to each and the result is the blend $[0.5, 0.5]$. With **two heads**, head A puts its weight on key 0 and head B on key 2, and the concatenation keeps both:

| Values | One head | Two heads, concatenated |
| :--- | :--- | :--- |
| token 0 = $[1,0]$, token 2 = $[0,1]$ | $[0.5, 0.5]$ | $[0.999, 0.0, 0.0, 0.999]$ |
| the two values exchanged | $[0.5, 0.5]$ | $[0.0, 0.999, 0.999, 0.0]$ |

The one-head result is the same whether or not the two tokens are exchanged, so a later layer cannot tell which token said what. The two-head result still shows which value came from which head. That is the sense of the paper's "averaging inhibits this". The scores here were chosen, so this shows what multi-head attention allows, not what any trained head learns.

---

## 4. Runnable Python Example: The Cost of Heads and the Split

The program uses only the standard library, so the Run button on it runs it in your browser. Part 1 is the example above, part 2 counts parameters and score multiplications for 1 to 12 heads with the code's own matrices, and part 3 checks that "one head at a time" and "one big projection, sliced" are the same numbers. The output shown was pasted from a run.

### Python (`multi_head_attention.py`)

```python
import math
import random

random.seed(0)


def softmax(row):
    top = max(row)
    e = [math.exp(v - top) for v in row]
    return [v / sum(e) for v in e]


# 1. What one softmax cannot express. The query at position 3 needs BOTH token 0 and token 2.
#    The scores are set by hand here (nothing is trained): +8 on the keys the head should read.
def read(scores, values):
    w = softmax(scores)
    return [sum(w[j] * values[j][c] for j in range(len(values))) for c in range(2)]


values = [[1.0, 0.0], [0.0, 0.0], [0.0, 1.0], [0.0, 0.0]]            # token 0 says [1, 0], token 2 says [0, 1]
swapped = [[0.0, 1.0], [0.0, 0.0], [1.0, 0.0], [0.0, 0.0]]           # the same two tokens, exchanged
print("1. one query that needs token 0 and token 2")
for label, vals in (("original order", values), ("tokens 0 and 2 swapped", swapped)):
    one = read([8, 0, 8, 0], vals)                                    # one head: one softmax over all keys
    two = read([8, 0, 0, 0], vals) + read([0, 0, 8, 0], vals)         # two heads, each reads one key, then concatenate
    print(f"  {label:<24} one head: {[round(v, 3) for v in one]}   two heads: {[round(v, 3) for v in two]}")

# 2. The cost of heads: parameters and score multiplications, counted from the matrices the code really uses.
mults = 0


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def attention_head(q, k, v):
    """softmax(q k^T / sqrt(d_head)) v for one head; counts the multiplications of q k^T."""
    global mults
    out = []
    for qi in q:
        scores = []
        for kj in k:
            mults += len(qi)
            scores.append(sum(a * b for a, b in zip(qi, kj)) / math.sqrt(len(qi)))
        w = softmax(scores)
        out.append([sum(w[j] * v[j][c] for j in range(len(v))) for c in range(len(v[0]))])
    return out


def rand_matrix(r, c):
    return [[random.gauss(0, 1) / math.sqrt(r) for _ in range(c)] for _ in range(r)]


def multi_head(x, Wq, Wk, Wv, Wo, h):
    d = len(x[0])
    dh = d // h
    q, k, v = matmul(x, Wq), matmul(x, Wk), matmul(x, Wv)
    heads = [attention_head([row[i * dh:(i + 1) * dh] for row in q],
                            [row[i * dh:(i + 1) * dh] for row in k],
                            [row[i * dh:(i + 1) * dh] for row in v]) for i in range(h)]
    concat = [sum((heads[i][t] for i in range(h)), []) for t in range(len(x))]
    return matmul(concat, Wo), heads


n, d = 6, 12
X = rand_matrix(n, d)
Wq, Wk, Wv, Wo = (rand_matrix(d, d) for _ in range(4))
print(f"\n2. n = {n} tokens, d_model = {d}: split into h heads")
print(f"{'heads':>6} {'d_head':>7} {'parameters':>11} {'score mults':>12}")
for h in (1, 2, 3, 4, 6, 12):
    mults = 0
    multi_head(X, Wq, Wk, Wv, Wo, h)
    dh = d // h
    # per-head matrices: h query, h key, h value matrices of d x d_head, and one output matrix of (h * d_head) x d
    params = 3 * h * (d * dh) + (h * dh) * d
    print(f"{h:>6} {dh:>7} {params:>11,} {mults:>12}")
print(f"4 * d^2 = {4 * d * d}, and n^2 * d = {n * n * d}")

# 3. Splitting is slicing: the big projection and h small ones are the same numbers.
h, dh = 3, d // 3
full_q = matmul(X, Wq)
worst = 0.0
for i in range(h):
    Wq_i = [row[i * dh:(i + 1) * dh] for row in Wq]                  # the d x d_head matrix of head i
    per_head = matmul(X, Wq_i)
    for t in range(n):
        for c in range(dh):
            worst = max(worst, abs(per_head[t][c] - full_q[t][i * dh + c]))
print(f"\n3. head-by-head query projection vs one big projection sliced: largest difference {worst}")
_, heads = multi_head(X, Wq, Wk, Wv, Wo, h)
print("   head 0 and head 1 output for token 5 (random weights, so they differ without being trained to):")
print("   ", [round(v, 3) for v in heads[0][5]])
print("   ", [round(v, 3) for v in heads[1][5]])
```

**Output:**

```text
1. one query that needs token 0 and token 2
  original order           one head: [0.5, 0.5]   two heads: [0.999, 0.0, 0.0, 0.999]
  tokens 0 and 2 swapped   one head: [0.5, 0.5]   two heads: [0.0, 0.999, 0.999, 0.0]

2. n = 6 tokens, d_model = 12: split into h heads
 heads  d_head  parameters  score mults
     1      12         576          432
     2       6         576          432
     3       4         576          432
     4       3         576          432
     6       2         576          432
    12       1         576          432
4 * d^2 = 576, and n^2 * d = 432

3. head-by-head query projection vs one big projection sliced: largest difference 0.0
   head 0 and head 1 output for token 5 (random weights, so they differ without being trained to):
    [-0.135, 0.151, -0.019, 0.223]
    [0.175, 0.051, 0.213, -0.028]
```

Reading it:

- **Part 2.** For $d_{model} = 12$ the four projections hold 576 numbers, which is $4 d^2$, for every head count from 1 to 12, and the scores need 432 multiplications, which is $n^2 d = 36 \times 12$, for every head count. Heads cost nothing extra here.
- **Part 3.** Slicing the big query projection into $h$ column blocks gives exactly the per-head matrices of the paper's formula (difference 0.0). The two heads' outputs differ, but that is only because their weights are random; training is what could make them useful.

## 5. Practical CLI Workflows: Heads, Cache and Weight Shapes from Real Files

Head counts and shapes are the first thing to read when you meet a model. All of it is in public files, and none of it needs the weights to be downloaded in full.

**Step A: key/value heads and cache size from `config.json`.** The key `num_key_value_heads` says how many key/value heads a model has; a config without it has as many as query heads. The cache needed per token is $2 \times \text{layers} \times \text{kv heads} \times d_{head} \times$ bytes per number (the 2 is for keys and values). The program reads three public configs and prints it for 16-bit numbers:

```python
import json
import urllib.request


def config(repo):
    url = f"https://huggingface.co/{repo}/resolve/main/config.json"
    return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "lesson-check"}), timeout=60))


print(f"{'model':<28} {'layers':>6} {'q heads':>8} {'kv heads':>9} {'head':>5} {'cache bytes / token (16-bit)':>29} {'at 8,192 tokens':>16}")
for repo in ("NousResearch/Meta-Llama-3-8B", "mistralai/Mistral-7B-v0.1", "openai-community/gpt2"):
    c = config(repo)
    layers = c.get("num_hidden_layers") or c["n_layer"]
    heads = c.get("num_attention_heads") or c["n_head"]
    kv = c.get("num_key_value_heads", heads)                 # a config without the key means one key/value head per query head
    head = (c.get("hidden_size") or c["n_embd"]) // heads
    per_token = 2 * layers * kv * head * 2                   # keys and values, 2 bytes per number, every layer
    print(f"{repo:<28} {layers:>6} {heads:>8} {kv:>9} {head:>5} {per_token:>29,} {per_token * 8192 / 2**30:>13.3f} GiB")
```

**Output:**

```text
model                        layers  q heads  kv heads  head  cache bytes / token (16-bit)  at 8,192 tokens
NousResearch/Meta-Llama-3-8B     32       32         8   128                       131,072         1.000 GiB
mistralai/Mistral-7B-v0.1        32       32         8   128                       131,072         1.000 GiB
openai-community/gpt2            12       12        12    64                        36,864         0.281 GiB
```

Llama 3 8B and Mistral 7B both have 32 layers, 32 query heads and 8 key/value heads of width 128, so each token costs 131,072 bytes and 8,192 tokens fill exactly 1.000 GiB. GPT-2 small has no `num_key_value_heads` key, so every one of its 12 heads has its own keys and values: 12 layers $\times$ 12 heads $\times$ 64 $\times$ 2 $\times$ 2 bytes = 36,864 bytes per token. It is a smaller model with a smaller cache, but per head it is the full multi-head layout: with the Llama 3 layout of 4 query heads to 1 key/value head it would be a quarter of that. The cache size is exact arithmetic from the configuration. The 16-bit assumption is mine (GPT-2's published weights are 32-bit), and a serving system may store the cache in another format.

**Step B: the weight shapes behind the numbers.** A safetensors repository lists which file holds each tensor in `model.safetensors.index.json`, and each file starts with a header listing the shapes. The program asks the index for layer 0's attention matrices, then reads only the header of that shard (a few kilobytes) with a range request:

```python
import json
import struct
import urllib.request

REPO = "https://huggingface.co/NousResearch/Meta-Llama-3-8B/resolve/main/"


def get(name, start=None, end=None):
    headers = {"User-Agent": "lesson-check"}
    if start is not None:
        headers["Range"] = f"bytes={start}-{end}"
    return urllib.request.urlopen(urllib.request.Request(REPO + name, headers=headers), timeout=120).read()


weight_map = json.loads(get("model.safetensors.index.json"))["weight_map"]
shard = weight_map["model.layers.0.self_attn.q_proj.weight"]
print("layer 0 attention weights live in:", shard)
(n,) = struct.unpack("<Q", get(shard, 0, 7))
header = json.loads(get(shard, 8, 8 + n - 1))
for name in ("q_proj", "k_proj", "v_proj", "o_proj"):
    info = header[f"model.layers.0.self_attn.{name}.weight"]
    print(f"model.layers.0.self_attn.{name}.weight  {info['dtype']} {info['shape']}")
print("tensor names mentioning rotary or position in the whole index:", [k for k in weight_map if "rot" in k or "position" in k])
```

**Output:**

```text
layer 0 attention weights live in: model-00001-of-00004.safetensors
model.layers.0.self_attn.q_proj.weight  BF16 [4096, 4096]
model.layers.0.self_attn.k_proj.weight  BF16 [1024, 4096]
model.layers.0.self_attn.v_proj.weight  BF16 [1024, 4096]
model.layers.0.self_attn.o_proj.weight  BF16 [4096, 4096]
tensor names mentioning rotary or position in the whole index: []
```

The shapes confirm the counting of the lesson. The query and output matrices are $4096 \times 4096$, which is $d_{model}^2$ each. The key and value matrices are $1024 \times 4096$: the rows are the output width $8 \times 128 = 1024$ (this library stores a weight as output by input). Together they are $2 \times 16{,}777{,}216 + 2 \times 4{,}194{,}304 = 41{,}943{,}040$ numbers, the figure of the lab. The last line shows something that matters in Lesson 11: no tensor in the whole index has "rot" or "position" in its name, because Llama 3 has no position parameters at all.

GPT-2 does it differently. The same kind of header read shows that its three projections are fused into one `c_attn.weight` of shape `[768, 2304]`, where $2304 = 3 \times 768$ holds the query, key and value columns side by side, and that it stores a separate table `wpe.weight` of shape `[1024, 768]` for positions (Lesson 09 reads it). A different packing, the same $4 d_{model}^2$ parameters per layer.

**Step C: what real heads do.** The question of this lesson is whether heads differ. The program below takes the first layer of GPT-2 small (the helper of Lesson 06) and, for the query "it" in "The cat sat on the mat because it was tired", prints which token each of the 12 heads reads most, with the entropy of its weights (a uniform row over the 8 readable tokens has entropy 2.08):

```python
import math
from gpt2_layer0 import IDS, WORDS, H, qkv, attend

q, k, v = qkv(IDS)
weights, _ = attend(q, k, v)                         # weights[head][query][key], causal mask
i = WORDS.index("it")                                # the query "it" may read the tokens up to and including itself
print(f"layer 0 of GPT-2 small: what the query {WORDS[i]!r} (position {i}) reads, head by head")
favourites = []
for h in range(H):
    w = weights[h][i][: i + 1]
    j = max(range(i + 1), key=lambda t: w[t])
    entropy = -sum(p * math.log(p) for p in w if p > 0)
    favourites.append(WORDS[j])
    print(f"head {h:>2}: most weight on {WORDS[j]!r:<10} {w[j]:.3f}   entropy {entropy:.2f} (uniform: {math.log(i + 1):.2f})")
print("distinct favourite tokens over the 12 heads:", sorted(set(favourites)))
```

**Output:**

```text
layer 0 of GPT-2 small: what the query 'it' (position 7) reads, head by head
head  0: most weight on 'mat'      0.283   entropy 1.79 (uniform: 2.08)
head  1: most weight on 'it'       0.961   entropy 0.22 (uniform: 2.08)
head  2: most weight on 'The'      0.315   entropy 1.84 (uniform: 2.08)
head  3: most weight on 'it'       0.928   entropy 0.37 (uniform: 2.08)
head  4: most weight on 'because'  0.335   entropy 1.75 (uniform: 2.08)
head  5: most weight on 'it'       0.844   entropy 0.62 (uniform: 2.08)
head  6: most weight on 'cat'      0.236   entropy 1.77 (uniform: 2.08)
head  7: most weight on 'because'  0.378   entropy 1.67 (uniform: 2.08)
head  8: most weight on 'the'      0.354   entropy 1.65 (uniform: 2.08)
head  9: most weight on 'The'      0.288   entropy 1.94 (uniform: 2.08)
head 10: most weight on 'The'      0.268   entropy 1.86 (uniform: 2.08)
head 11: most weight on 'The'      0.281   entropy 1.96 (uniform: 2.08)
distinct favourite tokens over the 12 heads: ['The', 'because', 'cat', 'it', 'mat', 'the']
```

The heads clearly differ. Heads 1, 3 and 5 put 0.844 to 0.961 of their weight on the query's own position (entropy 0.22 to 0.62), the others spread it out with entropies of 1.65 to 1.96, and the favourite token is "The", "because", "cat", "it", "mat" or "the" depending on the head. This is layer 0 on one sentence, before any layer has had a chance to build features, so the table says that the heads are not copies of one another; it does not say that any head resolves the pronoun "it" to "cat". In this layer the one that favours "cat" (head 6) gives it only 0.236. Whether heads in deeper layers do something interpretable is the kind of claim the paper's figures and the pruning study speak to, and this lesson has not measured it.

---

## Going deeper: shared keys and values, and what they save

During generation the model keeps the keys and values of every token already read, the key-value cache, and re-reads all of it for each new token. [Multi-query attention](https://arxiv.org/abs/1911.02150) (Shazeer, 2019) shares one key and value head across all query heads, which, in the author's words, greatly reduces the memory bandwidth of incremental decoding, with "only minor quality degradation" in his experiments. [Grouped-query attention](https://arxiv.org/abs/2305.13245) (Ainslie et al., 2023) uses a number of key/value heads between 1 and $h$; the paper reports that an MHA checkpoint can be uptrained to MQA with 5% of the original pre-training compute, and that GQA reaches "quality close to multi-head attention with comparable speed to MQA". The Llama 3 paper states that it uses grouped-query attention with 8 key-value heads.

The sizes are plain arithmetic. For the Llama 3 8B shape (hidden 4,096, 32 query heads of width 128, 32 layers):

```python
# Attention parameters and key-value cache for Llama 3 8B sizes (hidden 4096, 32 query heads of width 128, 32 layers).
HIDDEN, HEADS, HEAD_DIM, LAYERS = 4096, 32, 128, 32
print(f"{'key/value heads':>16} {'attention params / block':>26} {'cache bytes / token':>20} {'cache at 8,192 tokens':>22} {'share of MHA':>13}")
for kv in (32, 8, 4, 1):
    params = HIDDEN * HIDDEN + 2 * HIDDEN * (kv * HEAD_DIM) + HIDDEN * HIDDEN       # W_Q, W_K, W_V, W_O (no biases)
    per_token = 2 * LAYERS * kv * HEAD_DIM * 2                                       # keys and values, 2 bytes each, every layer
    name = {32: " (multi-head)", 8: " (Llama 3 8B)", 1: " (multi-query)"}.get(kv, "")
    print(f"{str(kv) + name:>16} {params:>26,} {per_token:>20,} {per_token * 8192 / 2**30:>18.3f} GiB {per_token / (2 * LAYERS * 32 * HEAD_DIM * 2):>12.1%}")
```

**Output:**

```text
 key/value heads   attention params / block  cache bytes / token  cache at 8,192 tokens  share of MHA
 32 (multi-head)                 67,108,864              524,288              4.000 GiB       100.0%
  8 (Llama 3 8B)                 41,943,040              131,072              1.000 GiB        25.0%
               4                 37,748,736               65,536              0.500 GiB        12.5%
 1 (multi-query)                 34,603,008               16,384              0.125 GiB         3.1%
```

Going from 32 key/value heads to 8 removes 25,165,824 of the 67,108,864 attention parameters in a block (37.5%) and cuts the cache from 524,288 to 131,072 bytes per token, so an 8,192-token sequence needs 1.0 GiB instead of 4.0 GiB. Multi-query attention would be 0.125 GiB.

<!-- play: genai-kv-heads -->

**What these numbers do not say.** They give the size of the cache. How much faster decoding gets also depends on the weights that must be read at every step, on batch size and on the hardware, so a "4x smaller cache" is not "4x faster decoding"; the papers measure the speed on their own setups.

**One honest limit.** The head count is a design choice with a trade-off between expressiveness and cost, and the paper's own table shows that more is not better after a point. Whether the heads of a given trained model each do something distinct is an empirical question; the pruning study suggests that many do not.

---

## Hands-on lab: Count, Split and Break the Merge

**Goal.** By the end you will have counted the parameters and the cache of four head layouts, seen what the merge step does when it forgets to permute, and shown that two heads reading the same keys add nothing over one.

**Setup.** All programs are standard-library Python (Run button). Outputs were pasted from runs.

### Step 1: Parameters and cache for MHA, GQA and MQA

Run the program of the previous section and read the table. Check one row by hand: with 8 key/value heads, $W_K$ is $4096 \times (8 \times 128) = 4096 \times 1024 = 4{,}194{,}304$ numbers, and $W_V$ is the same, so the block holds $2 \times 16{,}777{,}216 + 2 \times 4{,}194{,}304 = 41{,}943{,}040$.

### Step 2: The merge that forgets to permute

The heads are computed as a block of shape (heads, tokens, channels) and must be put back as (tokens, heads $\times$ channels). A merge that just re-cuts the buffer is a classic layout bug. Tokens $t0$ to $t2$ with four channels each, split into 2 heads:

```python
N, H, DH = 3, 2, 2                                    # 3 tokens, 2 heads of width 2, so d_model = 4
x = [[f"t{t}c{c}" for c in range(H * DH)] for t in range(N)]          # token t, channel c
heads = [[row[i * DH:(i + 1) * DH] for row in x] for i in range(H)]   # split: heads[i][t] = the slice of token t for head i

right = [sum((heads[i][t] for i in range(H)), []) for t in range(N)]  # merge: for every token, join its slice from every head
flat = [cell for head in heads for token in head for cell in token]   # the buffer in (head, token, channel) order
wrong = [flat[t * H * DH:(t + 1) * H * DH] for t in range(N)]         # cut it into rows as if it were (token, channel) order

for label, rows in (("input rows", x), ("right merge", right), ("merge, no permute", wrong)):
    print(f"{label:<18} {rows}")
print("right merge restores the input:", right == x)
```

**Output:**

```text
input rows         [['t0c0', 't0c1', 't0c2', 't0c3'], ['t1c0', 't1c1', 't1c2', 't1c3'], ['t2c0', 't2c1', 't2c2', 't2c3']]
right merge        [['t0c0', 't0c1', 't0c2', 't0c3'], ['t1c0', 't1c1', 't1c2', 't1c3'], ['t2c0', 't2c1', 't2c2', 't2c3']]
merge, no permute  [['t0c0', 't0c1', 't1c0', 't1c1'], ['t2c0', 't2c1', 't0c2', 't0c3'], ['t1c2', 't1c3', 't2c2', 't2c3']]
right merge restores the input: True
```

The correct merge restores the input. The wrong one still produces rows of the right shape, so nothing crashes, but row 0 now holds channels of tokens 0 and 1, and row 1 holds channels of tokens 2 and 0: heads and tokens are mixed. A shape check cannot catch this; a test that merges the split of a labelled input and compares with the input can.

### Change one thing and predict

In part 1 of the program in Section 4, point both heads at the same keys: use `[8, 0, 8, 0]` for both. **Before you run it**, predict the two-head output.

<details>
<summary>Answer</summary>

```python
import math


def softmax(row):
    top = max(row)
    e = [math.exp(v - top) for v in row]
    return [v / sum(e) for v in e]


def read(scores, values):
    w = softmax(scores)
    return [sum(w[j] * values[j][c] for j in range(len(values))) for c in range(2)]


values = [[1.0, 0.0], [0.0, 0.0], [0.0, 1.0], [0.0, 0.0]]
two = read([8, 0, 8, 0], values) + read([8, 0, 8, 0], values)     # both heads look at tokens 0 and 2
print([round(v, 3) for v in two])
```

```text
[0.5, 0.5, 0.5, 0.5]
```

Both heads give the blend $[0.5, 0.5]$, so the concatenation is just the one-head answer written twice. A second head helps only if its softmax looks somewhere different.
</details>

### Step 3: Grouped-query attention is tied key/value heads

One function handles multi-head ($kv = h$), grouped-query ($1 < kv < h$) and multi-query ($kv = 1$) attention: query head $h$ reads key/value head $h \div (\text{heads} / kv)$. The program prints the key/value parameters and the cache size per token for 8 query heads of width 4, then checks that a layer with 2 key/value heads gives the same output as a full 8-head layer whose key and value matrices repeat each group four times:

```python
import math
import random

random.seed(11)
N, HEADS, DH = 5, 8, 4                         # 5 tokens, 8 query heads of width 4, so d_model = 32
D = HEADS * DH


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def rand(r, c):
    return [[random.gauss(0, 1) / math.sqrt(r) for _ in range(c)] for _ in range(r)]


def attention(x, Wq, Wk, Wv, kv_heads):
    """Query head h reads key/value head h // (HEADS // kv_heads). Returns the concatenated head outputs."""
    group = HEADS // kv_heads
    q, k, v = matmul(x, Wq), matmul(x, Wk), matmul(x, Wv)
    out = [[] for _ in range(N)]
    for h in range(HEADS):
        g = h // group
        for i in range(N):
            s = [sum(q[i][h * DH + c] * k[j][g * DH + c] for c in range(DH)) / math.sqrt(DH) for j in range(i + 1)]
            top = max(s)
            e = [math.exp(t - top) for t in s]
            w = [t / sum(e) for t in e]
            out[i] += [sum(w[j] * v[j][g * DH + c] for j in range(i + 1)) for c in range(DH)]
    return out


x = rand(N, D)
Wq = rand(D, HEADS * DH)
print(f"{'key/value heads':>16} {'W_K + W_V numbers':>18} {'cache numbers per token':>24}")
for kv in (8, 4, 2, 1):
    print(f"{kv:>16} {2 * D * kv * DH:>18,} {2 * kv * DH:>24}")

# GQA with 2 key/value heads is the same function as a full 8-head layer whose key/value matrices repeat each group.
Wk, Wv = rand(D, 2 * DH), rand(D, 2 * DH)
repeat = lambda W: [sum((row[(h // 4) * DH:(h // 4 + 1) * DH] for h in range(HEADS)), []) for row in W]
grouped = attention(x, Wq, Wk, Wv, kv_heads=2)
full = attention(x, Wq, repeat(Wk), repeat(Wv), kv_heads=8)
print("GQA (2 kv heads) versus the 8-head layer with repeated key/value matrices: largest difference",
      max(abs(a - b) for r1, r2 in zip(grouped, full) for a, b in zip(r1, r2)))
```

**Output:**

```text
 key/value heads  W_K + W_V numbers  cache numbers per token
               8              2,048                       64
               4              1,024                       32
               2                512                       16
               1                256                        8
GQA (2 kv heads) versus the 8-head layer with repeated key/value matrices: largest difference 0.0
```

Both the key/value parameters and the cache per token fall in proportion to the number of key/value heads (2,048 to 256 numbers, 64 to 8 per token), and the grouped layer is exactly the full layer with tied key/value heads (difference 0.0). This is also why only the cache and the key/value matrices shrink while the query side stays at full width. The GQA paper's abstract describes a recipe for uptraining an existing multi-head checkpoint into the shared form; how the shared heads are initialised is in that paper and was not reproduced here.

### Stretch

A model has $d_{model} = 768$. List every head count $h \le 16$ for which $d_{head}$ is a whole number, and give the head width for each. Then compute the key-value cache per token, over 12 layers, of a 12-head model and of the same model with 4 key/value heads, in 16-bit numbers. No solution is given.

### What you should have noticed

The heads are slices of one matrix, so the cost does not grow with $h$; what grows is the number of independent softmaxes. The point of having several is that each can read somewhere different, and two heads reading the same keys are worth no more than one. The sharing of keys and values saves cache, at the price of some quality that the papers measured for their own models. And the whole scheme depends on a split and a merge that must agree: a shape-correct merge can still be wrong.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: Do more heads mean more parameters?</b></summary>

**Analysis:** Not in the standard layout. $W_Q$ holds $h$ matrices of $d_{model} \times d_{head}$, which is $h \cdot d_{model} \cdot d_{model}/h = d_{model}^2$ numbers, and the same holds for $W_K$, $W_V$ and $W_O$, so the total is $4 d_{model}^2$ for every $h$ (576 for $d_{model} = 12$ in part 2). Biases and any change to the model width are separate matters.

**Check to run:** sum the sizes of the four projection tensors of one layer from the safetensors header (Step B) and compare with $4 d_{model}^2$, or with the key/value-reduced figure when `num_key_value_heads` is below the head count.
</details>

<details>
<summary><b>Checkpoint 2: A model has $d_{model} = 768$ and a configuration of 10 heads. What is wrong?</b></summary>

**Analysis:** $768 / 10 = 76.8$, which is not a whole number, so the columns cannot be divided into equal head blocks. A head count must divide the model width: 12 heads give $d_{head} = 64$ and 8 heads give 96. (Libraries commonly reject a width that is not divisible by the number of heads; the arithmetic is the reason.)

**Check to run:** `hidden_size % num_attention_heads == 0` on the config before building anything; for 768 and 12 heads the head width is 64.
</details>

<details>
<summary><b>Checkpoint 3: What does grouped-query attention save, and what does it leave alone?</b></summary>

**Analysis:** It shrinks $W_K$, $W_V$ and the key-value cache, since fewer key/value heads are stored: 8 instead of 32 gave 131,072 bytes per token instead of 524,288 for the Llama 3 8B shape. It leaves the number of query heads and the arithmetic of the scores unchanged: every query head still computes its own softmax. It does not by itself make decoding a given factor faster.

**Check to run:** Step A on the model you plan to serve, then multiply by the longest context and the number of sequences in a batch to see whether the cache fits in memory next to the weights.
</details>

---

## Key takeaways

- **What does a head count cost in parameters?** Nothing extra: the four projections hold $4 d_{model}^2$ numbers for any $h$ (576 at $d_{model} = 12$ for every $h$ from 1 to 12).
- **And in arithmetic?** The scores took 432 multiplications, which is $n^2 d_{model}$, for every head count.
- **What does one head fail to do?** One softmax blends: a query needing tokens 0 and 2 got $[0.5, 0.5]$ from one head, the same as with the tokens exchanged, while two heads kept both values apart.
- **How many heads were best in the paper?** In Table 3 rows A, 1 head scored 24.9 BLEU, 8 and 16 heads 25.8 and 32 heads 25.4: a middle count worked best on that development set.
- **Are all the heads of a trained model needed?** Often not: Michel et al. found that a large percentage can be removed at test time without significantly impacting performance.
- **What does sharing key/value heads save?** Going from 32 to 8 key/value heads cut the Llama 3 8B cache from 524,288 to 131,072 bytes per token (1.0 GiB instead of 4.0 GiB at 8,192 tokens), without changing the number of query heads.
- **What do real files show?** Llama 3 8B and Mistral 7B both have 8 key/value heads of width 128 (131,072 cache bytes per token in 16-bit numbers), and in GPT-2's first layer the heads of one query disagree: three put 0.844 to 0.961 on the query's own position while the other nine spread their weight out.
- **What is the classic merge bug?** Re-cutting the (head, token, channel) buffer without permuting gives rows of the right shape that mix heads and tokens, so a shape check passes and only a round-trip test fails.

## Glossary: terms in one line

- **head**: one attention computation in a $d_{head}$-wide slice, with its own softmax.
- **head width ($d_{head}$)**: $d_{model} / h$, the length of a query or key vector inside one head.
- **output projection ($W_O$)**: the matrix that mixes the concatenated head outputs back into $d_{model}$ columns.
- **multi-query attention (MQA)**: all query heads share one key head and one value head.
- **grouped-query attention (GQA)**: query heads are divided into groups, and each group shares one key head and one value head.
- **key-value cache**: the stored keys and values of tokens already read, kept so that generation does not recompute them.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Section 3.2.2 (multi-head attention), Table 3 rows A (head ablation) and the attention-head figures.
- [Are Sixteen Heads Really Better than One? (Michel, Levy and Neubig, 2019)](https://arxiv.org/abs/1905.10650) - removing heads from trained models.
- [Fast Transformer Decoding: One Write-Head is All You Need (Shazeer, 2019)](https://arxiv.org/abs/1911.02150) - multi-query attention.
- [GQA: Training Generalized Multi-Query Transformer Models from Multi-Head Checkpoints (Ainslie et al., 2023)](https://arxiv.org/abs/2305.13245) - grouped-query attention and uptraining.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - grouped-query attention with 8 key-value heads.

---

## Next

Continue to **[09-why-positional-information-is-needed](../09-why-positional-information-is-needed/README.md)** to see why attention, with all its heads, cannot tell the order of the tokens by itself.
