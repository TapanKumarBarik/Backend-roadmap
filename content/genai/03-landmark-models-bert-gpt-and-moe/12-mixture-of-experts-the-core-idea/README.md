# Mixture of Experts: The Core Idea

**Episode 15** · [Follow one token through a mixture of experts](../17-mixture-of-experts-explained/README.md). Calculate a weighted update, explore overflow in the [interactive simulator](/downloads/genai/moe15/lab.html) and compare five papers.

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

**The question this lesson answers:** how can a model hold several times more parameters than another and still cost about the same to run for each token, and what is the price you pay for that? By the end you can split any mixture-of-experts (MoE) spec sheet into a *total* parameter count (what you must store) and an *active* parameter count (what one token computes with), and you will have done that split yourself on a real model, Mixtral 8x7B, down to the byte.

> [!TIP]
> **The Golden Rule of Mixture-of-Experts:**
> **Memory follows total parameters; compute per token follows active parameters.** An MoE layer replaces one feed-forward block with $E$ parallel feed-forward blocks (the experts) and a small router that sends each token to only $k$ of them. All $E$ experts must be in memory, because the next token may need any of them, but each token pays for only $k$.

---

## 1. Visual Mental Models: One Feed-Forward Block Becomes Many

A dense Transformer block has two parts: attention (tokens look at each other) and one feed-forward network (FFN) that processes every token on its own. Every parameter is used for every token. An MoE block keeps attention exactly as it is and swaps the single FFN for a router plus several FFNs.

**Dense block versus MoE block**

```mermaid
flowchart TD
    A["Self-attention (unchanged)"] --> F["Dense: one FFN, every token uses it"]
    A --> R["MoE: router scores E experts for each token"]
    R -- top-k --> X["Only k experts run for this token"]
```

**What happens to one token in an MoE layer** (Mixtral's setting, 8 experts and k = 2)

```mermaid
flowchart TD
    T["Token vector x"] --> S["Router: 8 scores"]
    S -- keep best 2 --> G["Softmax over those 2 scores"]
    G --> E["Run the 2 chosen experts, add their outputs weighted by the gates"]
```

The idea is old. The 2017 paper by Shazeer and colleagues ([arXiv:1701.06538](https://arxiv.org/abs/1701.06538), first submitted 23 January 2017) put a "sparsely-gated mixture-of-experts layer", up to thousands of feed-forward sub-networks, between stacked LSTM layers, reached up to 137 billion parameters, and reported "greater than 1000x improvements in model capacity" with only minor losses in computational efficiency. GShard ([arXiv:2006.16668](https://arxiv.org/abs/2006.16668), June 2020) moved the idea into the Transformer, replacing every other feed-forward layer with a top-2 MoE layer, and trained a translation model of more than 600 billion parameters. Switch Transformers ([arXiv:2101.03961](https://arxiv.org/abs/2101.03961), January 2021) simplified routing to a single expert per token. Mixtral 8x7B ([arXiv:2401.04088](https://arxiv.org/abs/2401.04088), January 2024) brought a top-2 design into an open-weight decoder-only language model. Lessons 13 and 14 cover routing details and Mixtral.

---

## 2. The Mechanics

**The formula.** For one token vector $x$, an MoE layer with experts $E_0, \dots, E_{n-1}$ and a gating function $G$ outputs

$$y = \sum_{i=0}^{n-1} G(x)_i \cdot E_i(x)$$

The gate $G(x)$ has $n$ entries but only $k$ are non-zero, so the experts whose gate is zero are never run. Mixtral's paper uses the simplest gate: a linear layer produces one logit per expert, everything outside the top $k$ is set to minus infinity, and a softmax turns the survivors into weights that sum to 1: $G(x) = \text{Softmax}(\text{TopK}(x \cdot W_g))$.

**Why the feed-forward block and not attention.** The FFN treats every token separately (no mixing across positions), so one token can go to expert 3 and its neighbour to expert 5 without breaking anything. Attention mixes positions, which makes a per-token split much harder to define. The Mixtral paper says it directly: the MoE layer "is applied independently per token and replaces the feed-forward (FFN) sub-block of the transformer block".

**Two counts, not one.**

| Count | Formula | What it decides |
| :--- | :--- | :--- |
| **Total parameters** | shared parts + $n$ experts + router | How much memory the weights need |
| **Active parameters** | shared parts + $k$ experts + router | How much arithmetic one token costs |

Mixtral's paper puts it this way: if you raise $n$ while keeping $K$ fixed you "can increase the model's parameter count while keeping its computational cost effectively constant". It also warns that its "13B active parameters" figure "does not consider the memory costs and hardware utilization", which follow the 47B total.

| Variant | Experts run per token | Total parameters | Source |
| :--- | :--- | :--- | :--- |
| Dense FFN | the one FFN | 1 FFN | any Transformer |
| Top-1 (Switch) | 1 of $n$ | $n$ FFNs + router | Fedus et al. 2021 |
| Top-2 (GShard, Mixtral) | 2 of $n$ | $n$ FFNs + router | Lepikhin et al. 2020, Jiang et al. 2024 |
| Dense ensemble (not MoE) | all $n$ | $n$ FFNs | every expert runs on every token |

---

## 3. Worked Example: Sizing a Server From a Spec Sheet

> [!NOTE]
> **A constructed scenario, not a real incident.** The planning question below is invented to show the arithmetic. The model figures are Mixtral 8x7B's published ones, and every number is computed by the code in the lab (Step 3).

**Setup.** Someone proposes serving an MoE model whose paper says "47B parameters, 13B active". Two colleagues disagree. One says "it is a 13B model, so it needs about 26 GB for weights". The other says "it is a 47B model, so it is 3.6 times slower than a 13B one". Both are half right.

**What the arithmetic says** (Mixtral 8x7B, computed exactly from its config in the lab):

| Quantity | Value | Follows |
| :--- | :--- | :--- |
| Total parameters | 46,702,792,704 | memory |
| Active parameters per token (top-2) | 12,879,925,248 | compute |
| Weights in bfloat16 | 93.4 GB (87.0 GiB) | total |
| Rough multiply-adds per token (2 per active weight) | about 25.8 billion | active |
| Same model if it were dense with the same total | about 93.4 billion per token | for comparison |

- The first colleague is wrong about memory. Every expert must be loaded, so the weights alone are 93.4 GB: more than one 80 GB GPU holds, before any key-value cache. The 26 GB figure is what the *active* weights would take, and no token knows in advance which weights it will need.
- The second colleague is wrong about speed. Per token, the model does about the arithmetic of a 12.9B dense model, 27.6% of the work a dense 46.7B model would do.
- Both fixes come from the Golden Rule. Memory is sized from the total, per-token arithmetic from the active count. (Real serving speed also depends on routing overhead and on how many tokens share a batch, which Lesson 14 returns to; Mixtral's authors note MoE layers suit batched workloads.)

---

## 4. Runnable Python Example: A Tiny MoE Layer You Can Count

The program below uses only the standard library, so the Run button runs it in your browser. It counts the parameters of a dense FFN ($d_{model} = 8$, $d_{ff} = 16$, with biases) and of a 4-expert MoE layer built from the same FFN shape, then pushes six random tokens through an untrained top-1 and top-2 layer and counts how many expert runs actually happen. The output was produced by running it.

### Python (`tiny_moe.py`)

```python
import math
import random
from collections import Counter

D_MODEL, D_FF, N_EXPERTS = 8, 16, 4


def ffn_params(d_model, d_ff):
    """One feed-forward block with biases: d_model->d_ff, then d_ff->d_model."""
    return (d_model * d_ff + d_ff) + (d_ff * d_model + d_model)


def router_params(d_model, n_experts):
    return d_model * n_experts + n_experts


dense = ffn_params(D_MODEL, D_FF)
router = router_params(D_MODEL, N_EXPERTS)
total = N_EXPERTS * dense + router
print(f"dense FFN                : {dense} parameters")
print(f"router (8 -> 4 + bias)   : {router} parameters")
print(f"MoE total (4 experts)    : {total} parameters = {total / dense:.2f} x the dense FFN")
for k in (1, 2):
    active = k * dense + router
    print(f"active per token, top-{k}  : {active} parameters = {active / dense:.2f} x the dense FFN")

# A tiny working MoE layer: random weights, no training.
rng = random.Random(0)


def make_ffn():
    return {
        "w1": [[rng.gauss(0, 0.5) for _ in range(D_FF)] for _ in range(D_MODEL)],
        "b1": [0.0] * D_FF,
        "w2": [[rng.gauss(0, 0.5) for _ in range(D_MODEL)] for _ in range(D_FF)],
        "b2": [0.0] * D_MODEL,
    }


def run_ffn(p, x):
    h = [max(0.0, sum(x[i] * p["w1"][i][j] for i in range(D_MODEL)) + p["b1"][j]) for j in range(D_FF)]
    return [sum(h[j] * p["w2"][j][o] for j in range(D_FF)) + p["b2"][o] for o in range(D_MODEL)]


experts = [make_ffn() for _ in range(N_EXPERTS)]
w_router = [[rng.gauss(0, 1) for _ in range(N_EXPERTS)] for _ in range(D_MODEL)]
tokens = [[rng.gauss(0, 1) for _ in range(D_MODEL)] for _ in range(6)]


def moe_layer(x, k):
    logits = [sum(x[i] * w_router[i][e] for i in range(D_MODEL)) for e in range(N_EXPERTS)]
    chosen = sorted(range(N_EXPERTS), key=lambda e: -logits[e])[:k]
    top = max(logits[e] for e in chosen)
    exps = {e: math.exp(logits[e] - top) for e in chosen}      # softmax over the chosen logits only
    z = sum(exps.values())
    gates = {e: exps[e] / z for e in chosen}
    out = [0.0] * D_MODEL
    for e in chosen:                                           # only these experts are run
        y = run_ffn(experts[e], x)
        out = [o + gates[e] * v for o, v in zip(out, y)]
    return out, chosen, gates


for k in (1, 2):
    calls, tally = 0, Counter()
    for x in tokens:
        _, chosen, gates = moe_layer(x, k)
        calls += len(chosen)
        tally.update(chosen)
        assert abs(sum(gates.values()) - 1.0) < 1e-12
    print(f"\ntop-{k}: 6 tokens -> {calls} expert runs (an ensemble would run {6 * N_EXPERTS}); "
          f"tokens per expert {[tally[e] for e in range(N_EXPERTS)]}")
_, chosen, gates = moe_layer(tokens[0], 2)
print("token 0, top-2 gates:", {e: round(g, 3) for e, g in gates.items()})
```

**Output:**

```text
dense FFN                : 280 parameters
router (8 -> 4 + bias)   : 36 parameters
MoE total (4 experts)    : 1156 parameters = 4.13 x the dense FFN
active per token, top-1  : 316 parameters = 1.13 x the dense FFN
active per token, top-2  : 596 parameters = 2.13 x the dense FFN

top-1: 6 tokens -> 6 expert runs (an ensemble would run 24); tokens per expert [2, 0, 2, 2]

top-2: 6 tokens -> 12 expert runs (an ensemble would run 24); tokens per expert [2, 1, 5, 4]
token 0, top-2 gates: {0: 0.736, 1: 0.264}
```

Four experts give 4.13 times the parameters of one FFN (4 times from the experts, a little extra from the 36-parameter router), but six tokens cause only 6 expert runs with top-1 and 12 with top-2, not the 24 a dense ensemble would run. The weights are random and untrained, so the router's choices and the gate values mean nothing; the program shows the *counting*, not what a trained router learns. Even this untrained router left one of the four experts with no tokens under top-1 (the top-1 tally has a `0` in it); the lab measures how much of that is just six being a small sample.

<!-- play: genai-moe-router -->

---

## 5. Practical CLI Workflows: Reading an MoE Model Without Downloading It

A practitioner rarely loads a 90 GB checkpoint to find out what is in it. Three small files answer most questions: `config.json`, the safetensors **index** (`model.safetensors.index.json`, a list of tensor names and the model's total size in bytes), and the first few kilobytes of a weight shard, which hold a header with every tensor's shape. All three can be read with `curl` and a few lines of Python. Everything below was run on 2026-12-23 against the public `mistralai/Mixtral-8x7B-v0.1` and `mistralai/Mistral-7B-v0.1` repositories (no weights were downloaded).

**Read the size-relevant fields of the config.**

```bash
curl -sL https://huggingface.co/mistralai/Mixtral-8x7B-v0.1/raw/main/config.json | python -c "import json,sys; c=json.load(sys.stdin); [print(f'{k:<26}{c[k]}') for k in ('hidden_size','intermediate_size','num_hidden_layers','num_attention_heads','num_key_value_heads','num_local_experts','num_experts_per_tok','vocab_size','tie_word_embeddings')]"
```

```text
hidden_size               4096
intermediate_size         14336
num_hidden_layers         32
num_attention_heads       32
num_key_value_heads       8
num_local_experts         8
num_experts_per_tok       2
vocab_size                32000
tie_word_embeddings       False
```

These nine fields are the whole input of the count in the previous section. Note `num_local_experts` and `num_experts_per_tok`, the two names that mark a model as MoE in the Transformers library: a dense model's config has neither.

**Count the tensors in the index.** The census script strips layer and expert numbers from every tensor name and counts what is left.

```python
import json
import re
import sys
from collections import Counter

# usage: python index_census.py model.safetensors.index.json
index = json.load(open(sys.argv[1]))
names = index["weight_map"]
kinds = Counter(re.sub(r"\.\d+\.", ".N.", n) for n in names)        # model.layers.7.x -> model.layers.N.x
layers = {int(m.group(1)) for n in names if (m := re.match(r"model\.layers\.(\d+)\.", n))}
print(f"{sys.argv[1]}: {len(names)} tensors, {len(layers)} layers, total_size {index['metadata']['total_size']:,} bytes")
for kind, count in sorted(kinds.items()):
    print(f"  {count:>5}  {kind}")
```

```bash
curl -sL https://huggingface.co/mistralai/Mixtral-8x7B-v0.1/raw/main/model.safetensors.index.json -o mixtral-index.json
python index_census.py mixtral-index.json
curl -sL https://huggingface.co/mistralai/Mistral-7B-v0.1/raw/main/model.safetensors.index.json -o mistral7b-index.json
python index_census.py mistral7b-index.json | head -1
```

```text
mixtral-index.json: 995 tensors, 32 layers, total_size 93,405,585,408 bytes
      1  lm_head.weight
      1  model.embed_tokens.weight
    256  model.layers.N.block_sparse_moe.experts.N.w1.weight
    256  model.layers.N.block_sparse_moe.experts.N.w2.weight
    256  model.layers.N.block_sparse_moe.experts.N.w3.weight
     32  model.layers.N.block_sparse_moe.gate.weight
     32  model.layers.N.input_layernorm.weight
     32  model.layers.N.post_attention_layernorm.weight
     32  model.layers.N.self_attn.k_proj.weight
     32  model.layers.N.self_attn.o_proj.weight
     32  model.layers.N.self_attn.q_proj.weight
     32  model.layers.N.self_attn.v_proj.weight
      1  model.norm.weight
mistral7b-index.json: 291 tensors, 32 layers, total_size 14,483,464,192 bytes
```

Read it like a bill of materials. Each of the 32 layers has 4 attention matrices, 2 norm vectors, one router (`gate.weight`) and 8 experts x 3 matrices: 31 tensors, and 32 x 31 + 3 (embedding, final norm, output head) = 995. The dense Mistral 7B has 9 tensors per layer (4 attention, 3 in its single feed-forward block, 2 norms) and 291 in total. Two more things the census shows: there is no `.bias` tensor anywhere (a `grep -c bias` on the index returns 0), so the router and the experts have no biases, which is why the Section 4 toy count of 36 router parameters becomes $4096 \times 8 = 32{,}768$ here; and the 8-expert structure is visible as 256 = 32 layers x 8 experts per matrix name.

**Read a tensor's shape from the shard header.** A `.safetensors` file begins with 8 bytes giving the length of a JSON header, then the header itself (dtype, shape and byte offsets of every tensor in the shard). Two HTTP range requests read it.

```python
import json
import struct
import sys
import urllib.request

# usage: python st_header.py URL PREFIX [PREFIX ...]
# A .safetensors file starts with 8 bytes (little-endian header length) and then a JSON header with every
# tensor's dtype and shape, so two small range requests are enough to read shapes without downloading weights.
url, prefixes = sys.argv[1], tuple(sys.argv[2:])
def get(a, b):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes={a}-{b}"})).read()
n = struct.unpack("<Q", get(0, 7))[0]
header = json.loads(get(8, 8 + n - 1))
for name, t in header.items():
    if name.startswith(prefixes):
        print(f"  {name:<58} {t['dtype']:<5} {t['shape']}")
print(f"header is {n:,} bytes long, lists {len(header) - 1} tensors")
```

```bash
python st_header.py https://huggingface.co/mistralai/Mixtral-8x7B-v0.1/resolve/main/model-00001-of-00019.safetensors model.layers.0.block_sparse_moe.experts.0. model.layers.0.block_sparse_moe.gate model.layers.0.self_attn.
```

```text
  model.layers.0.block_sparse_moe.experts.0.w1.weight        BF16  [14336, 4096]
  model.layers.0.block_sparse_moe.experts.0.w2.weight        BF16  [4096, 14336]
  model.layers.0.block_sparse_moe.experts.0.w3.weight        BF16  [14336, 4096]
  model.layers.0.block_sparse_moe.gate.weight                BF16  [8, 4096]
  model.layers.0.self_attn.k_proj.weight                     BF16  [1024, 4096]
  model.layers.0.self_attn.o_proj.weight                     BF16  [4096, 4096]
  model.layers.0.self_attn.q_proj.weight                     BF16  [4096, 4096]
  model.layers.0.self_attn.v_proj.weight                     BF16  [1024, 4096]
header is 6,504 bytes long, lists 51 tensors
```

The shapes confirm the arithmetic by eye. `w1` and `w3` are 14,336 x 4,096 and `w2` is 4,096 x 14,336: three matrices of 58,720,256 numbers, 176,160,768 per expert. The router `gate.weight` is 8 x 4,096. `k_proj` and `v_proj` are 1,024 x 4,096 because there are 8 key/value heads of width 128, while `q_proj` and `o_proj` are 4,096 x 4,096. The dtype is BF16, two bytes per number. A model card tells you none of this; the index and the header do, and they cannot disagree with the files.

---

## Going deeper: the same count on a real model

The toy has four experts and biases. A real MoE model has more, larger experts, no biases, and many other parts that are *not* duplicated. Mixtral 8x7B's Table 1 gives: `dim` 4096, 32 layers, 32 heads of width 128, 8 key/value heads, `hidden_dim` 14,336, 32,000 vocabulary entries, 8 experts, top 2. Its config on the Hugging Face Hub adds that the input embedding and output head are not tied, and the weight listing shows per layer one `gate.weight` (the router), eight experts each with three matrices (`w1`, `w2`, `w3`, the SwiGLU of Lesson 11) and two norm weights.

```python
dim, hidden, layers, n_heads, n_kv, head_dim = 4096, 14336, 32, 32, 8, 128
experts, top_k, vocab = 8, 2, 32000

expert = 3 * dim * hidden                                  # SwiGLU: gate, up, down (no biases)
attention = 2 * dim * dim + 2 * dim * (n_kv * head_dim)    # q, o and k, v
router = dim * experts
norms = 2 * dim
embed = 2 * vocab * dim                                    # input embedding and output head, not tied

shared_per_layer = attention + router + norms
total = layers * (shared_per_layer + experts * expert) + embed + dim
active = layers * (shared_per_layer + top_k * expert) + embed + dim

print(f"one expert (SwiGLU)      {expert:>15,}")
print(f"all 8 experts, one layer {experts * expert:>15,}")
print(f"total parameters         {total:>15,}")
print(f"active per token (top-2) {active:>15,}")
print(f"bf16 weights, total      {total * 2:>15,} bytes")
print(f"files listed on the Hub  {93_405_585_408:>15,} bytes   difference: {total * 2 - 93_405_585_408}")
print(f"experts' share of total  {100 * layers * experts * expert / total:.1f}%")
print(f"active / total           {100 * active / total:.1f}%")
```

**Output:**

```text
one expert (SwiGLU)          176,160,768
all 8 experts, one layer   1,409,286,144
total parameters          46,702,792,704
active per token (top-2)  12,879,925,248
bf16 weights, total       93,405,585,408 bytes
files listed on the Hub   93,405,585,408 bytes   difference: 0
experts' share of total  96.6%
active / total           27.6%
```

The `93,405,585,408` is `metadata.total_size` from the `model.safetensors.index.json` of `mistralai/Mixtral-8x7B-v0.1` on the Hugging Face Hub (read on 2026-12-23), so the count matches the published files to the byte, and it also matches the paper's rounded "47B" and "13B". Things to read off it:

- **The experts are almost the whole model.** 96.6% of the weights are expert weights. "8x7B" does not mean 8 times a 7B model: attention, embeddings and norms are shared, which is why the total is 46.7B and not 56B. (The Mixtral abstract says it has the same architecture as Mistral 7B, except that each layer is composed of 8 feed-forward blocks.)
- **The router is almost free.** One router is $4096 \times 8 = 32{,}768$ numbers, about 0.002% of one layer's expert weights.
- **Active means 2 experts in every layer, not 2 experts in total.** It is the shared parts plus 2 of the 8 experts in each of the 32 layers, and each layer picks its own two, so a token can use a different pair in each of 32 layers. That is why the paper says each token "has access to 47B parameters" yet uses only 13B.
- **GShard did it differently.** It replaced *every other* feed-forward layer by an MoE layer (Section 2.1 of its paper); Mixtral replaces all of them.

**What changes in a different MoE design.** Mixtral is one point in a design space. Reading the public config of `allenai/OLMoE-1B-7B-0924` shows another: 16 layers, `hidden_size` 2,048, but 64 experts per layer of width `intermediate_size` 1,024 and 8 of them used per token (`num_experts` 64, `num_experts_per_tok` 8). Its experts are much smaller and more numerous, and its attention has 16 key/value heads (no grouping). Its index also lists `q_norm` and `k_norm` tensors in every attention block, a detail the Mixtral count does not have. With those included, the same counting recipe lands on the byte for this model too (lab Step 4), and it shows that a "top-8 of 64" model uses a smaller fraction of its weights per token (18.5%) than a "top-2 of 8" one (27.6%). The fraction depends on the experts' share of the weights and on $k/E$, not on $k$ alone.

**Why "active" is an approximation even on paper.** The active count above adds the shared parts and $k$ experts, but a token also touches the whole embedding row only for itself (one row of the embedding table, not the whole table) and the output head in full to produce logits. Counting the full embedding matrix as active, as the lesson does, overstates the weights *read* by a token and is exact for the weights that *exist*. The standard sizing practice is to use the same convention as the paper you compare with; the Mixtral paper's 13B is consistent with counting everything but the unused experts.

**One honest limit.** Active parameters predict *arithmetic*, not wall-clock time. Routing adds work, experts spread over several GPUs must exchange tokens, and at a batch of one token the weights of two experts per layer still have to be read from memory. The Mixtral authors say sparse layers "are more suitable for batched workloads". Treat active-parameter ratios as a first estimate, never as a speed promise.

---

## Hands-on lab: count what an MoE layer stores and what a token uses

**Goal.** By the end you will have swept the expert count and top-k on the toy layer and seen that total grows with experts while active grows with k; measured how unbalanced an untrained random router really is on 6 tokens and on 600; and turned Mixtral's counts into memory and per-token arithmetic for a sizing question. All three steps are standard-library Python (Run button).

### Step 1: Sweep experts and top-k

```python
d_model, d_ff = 8, 16
dense = (d_model * d_ff + d_ff) + (d_ff * d_model + d_model)
print(f"dense FFN = {dense} parameters\n")
print(f"{'experts':>7} {'top-k':>5} {'total':>6} {'x dense':>8} {'active':>7} {'x dense':>8} {'runs for 6 tokens':>18} {'ensemble runs':>14}")
for e in (1, 4, 8, 64):
    router = d_model * e + e if e > 1 else 0
    for k in ([1] if e == 1 else [1, 2]):
        total, active = e * dense + router, k * dense + router
        print(f"{e:>7} {k:>5} {total:>6} {total / dense:>8.2f} {active:>7} {active / dense:>8.2f} {6 * k:>18} {6 * e:>14}")
```

**Output:**

```text
dense FFN = 280 parameters

experts top-k  total  x dense  active  x dense  runs for 6 tokens  ensemble runs
      1     1    280     1.00     280     1.00                  6              6
      4     1   1156     4.13     316     1.13                  6             24
      4     2   1156     4.13     596     2.13                 12             24
      8     1   2312     8.26     352     1.26                  6             48
      8     2   2312     8.26     632     2.26                 12             48
     64     1  18496    66.06     856     3.06                  6            384
     64     2  18496    66.06    1136     4.06                 12            384
```

With 64 experts the layer stores 66 times the parameters of one FFN, yet a token with top-1 uses only 3.06 times (the router's 576 numbers are what grow) and the six tokens still cost 6 expert runs. Total grows with the number of experts, active grows with $k$, and the ensemble column, which is what you would pay without sparse routing, grows with both tokens and experts.

### Change one thing and predict

Change the loop to `for e in (8,)` and `for k in [1, 2, 4]`. **Before you run it**, predict the active parameters for $k = 4$ and the ratio to the dense FFN.

<details>
<summary>Answer</summary>

The router for 8 experts is $8 \times 8 + 8 = 72$ numbers and each expert is 280, so active = $4 \times 280 + 72 = 1{,}192$, which is $1{,}192 / 280 = 4.26$ times the dense FFN, while the total stays at 2,312 (8.26 times). Going from $k = 2$ to $k = 4$ doubled the per-token expert work and left the memory unchanged: $k$ is a compute dial, the number of experts is a memory dial.
</details>

### Step 2: How unbalanced is a random router?

An untrained router is a random linear layer. Count which expert each token picks (top-1), for six seeds with 6 tokens each, then for three seeds with 600 tokens.

```python
import random
from collections import Counter

D_MODEL, N_EXPERTS = 8, 4


def tally_for_seed(seed, n_tokens=6):
    """Untrained random router: which expert does each token pick (top-1)?"""
    rng = random.Random(seed)
    w = [[rng.gauss(0, 1) for _ in range(N_EXPERTS)] for _ in range(D_MODEL)]
    picks = []
    for _ in range(n_tokens):
        x = [rng.gauss(0, 1) for _ in range(D_MODEL)]
        logits = [sum(x[i] * w[i][e] for i in range(D_MODEL)) for e in range(N_EXPERTS)]
        picks.append(logits.index(max(logits)))
    return Counter(picks)


for seed in range(6):
    c = tally_for_seed(seed)
    counts = [c[e] for e in range(N_EXPERTS)]
    idle = counts.count(0)
    print(f"seed {seed}: tokens per expert {counts}, idle experts {idle}, busiest expert has {max(counts)} of 6")

# with 600 tokens the imbalance looks different
for seed in range(3):
    c = tally_for_seed(seed, 600)
    print(f"seed {seed}, 600 tokens: tokens per expert {[c[e] for e in range(N_EXPERTS)]}")
```

**Output:**

```text
seed 0: tokens per expert [1, 0, 2, 3], idle experts 1, busiest expert has 3 of 6
seed 1: tokens per expert [2, 3, 0, 1], idle experts 1, busiest expert has 3 of 6
seed 2: tokens per expert [0, 3, 1, 2], idle experts 1, busiest expert has 3 of 6
seed 3: tokens per expert [1, 1, 3, 1], idle experts 0, busiest expert has 3 of 6
seed 4: tokens per expert [2, 2, 1, 1], idle experts 0, busiest expert has 2 of 6
seed 5: tokens per expert [0, 1, 4, 1], idle experts 1, busiest expert has 4 of 6
seed 0, 600 tokens: tokens per expert [182, 141, 125, 152]
seed 1, 600 tokens: tokens per expert [115, 186, 132, 167]
seed 2, 600 tokens: tokens per expert [175, 183, 87, 155]
```

With 6 tokens an idle expert is common (4 seeds of 6), but that is mostly a small-sample effect: with 600 tokens no expert is idle, and the shares run from 87 to 186 against a perfectly even 150. So a random router is only *moderately* uneven. The serious problem is different and happens during training: Shazeer et al. observed that the gating network "tends to converge to a state where it always produces large weights for the same few experts" and that this is "self-reinforcing, as the favored experts are trained more rapidly and thus are selected even more". Lesson 13 is about stopping that.

### Step 3: Size the server from the spec sheet

```python
total, active = 46_702_792_704, 12_879_925_248     # Mixtral 8x7B, from the Going deeper block
for name, n in (("total (what you store)", total), ("active (what a token uses)", active)):
    print(f"{name:<27} weights in bf16 {n * 2 / 1e9:6.1f} GB ({n * 2 / 2**30:5.1f} GiB), about {2 * n / 1e9:5.1f} GFLOPs per token")
print(f"active / total = {active / total:.3f}")
print(f"an 80 GiB GPU = {80 * 2**30 / 1e9:.1f} GB; Mixtral's files = {93_405_585_408 / 2**30:.1f} GiB")
```

**Output:**

```text
total (what you store)      weights in bf16   93.4 GB ( 87.0 GiB), about  93.4 GFLOPs per token
active (what a token uses)  weights in bf16   25.8 GB ( 24.0 GiB), about  25.8 GFLOPs per token
active / total = 0.276
an 80 GiB GPU = 85.9 GB; Mixtral's files = 87.0 GiB
```

"GFLOPs per token" uses the usual rule of thumb of 2 operations (one multiply, one add) per weight used, and ignores the attention scores, so it is an estimate of the matrix-multiply work only. The weights alone, 87.0 GiB, are larger than an 80 GiB GPU, before any key-value cache, while the active weights alone would be 24.0 GiB.

### Step 4: Three real MoE models, one counting function

The same function, applied to the size fields of three models whose configs and index files were read from the Hub (Mixtral 8x7B, Mixtral 8x22B, and OLMoE-1B-7B, which has query and key norms, so the function adds them when asked).

```python
# The size-relevant fields of three real MoE configs (read from each model's config.json on the Hub, 2026-12-23),
# and the total_size of each model's model.safetensors.index.json (bytes of bfloat16 weights).
MODELS = {
    "Mixtral-8x7B-v0.1": dict(hidden=4096, ffn=14336, layers=32, heads=32, kv_heads=8, experts=8, top_k=2,
                              vocab=32000, qk_norm=False, files=93_405_585_408),
    "Mixtral-8x22B-v0.1": dict(hidden=6144, ffn=16384, layers=56, heads=48, kv_heads=8, experts=8, top_k=2,
                               vocab=32000, qk_norm=False, files=281_241_268_224),
    "OLMoE-1B-7B-0924": dict(hidden=2048, ffn=1024, layers=16, heads=16, kv_heads=16, experts=64, top_k=8,
                             vocab=50304, qk_norm=True, files=13_838_323_712),
}


def count(m):
    d, head = m["hidden"], m["hidden"] // m["heads"]
    kv = m["kv_heads"] * head
    attention = 2 * d * d + 2 * d * kv + (2 * d if m["qk_norm"] else 0)   # q, o, k, v (+ query and key norms)
    expert = 3 * d * m["ffn"]
    shared = attention + d * m["experts"] + 2 * d                          # + router + two norms
    embed = 2 * m["vocab"] * d + d                                         # untied embeddings and head, final norm
    total = m["layers"] * (shared + m["experts"] * expert) + embed
    active = m["layers"] * (shared + m["top_k"] * expert) + embed
    return total, active, expert


print(f"{'model':<20} {'total':>16} {'active':>16} {'bf16 bytes - files':>19} {'active/total':>13} {'experts used':>13}")
for name, m in MODELS.items():
    total, active, expert = count(m)
    print(f"{name:<20} {total:>16,} {active:>16,} {total * 2 - m['files']:>19,} {active / total:>12.1%} {m['top_k']:>6} of {m['experts']:<3}")
```

**Output:**

```text
model                           total           active  bf16 bytes - files  active/total  experts used
Mixtral-8x7B-v0.1      46,702,792,704   12,879,925,248                   0        27.6%      2 of 8  
Mixtral-8x22B-v0.1    140,620,634,112   39,152,031,744                   0        27.8%      2 of 8  
OLMoE-1B-7B-0924        6,919,161,856    1,282,017,280                   0        18.5%      8 of 64
```

All three counts equal the bytes listed in the index files to the byte (the "bf16 bytes - files" column is 0). The ratios differ: 27.6% and 27.8% of the weights are active for the two Mixtral models, 18.5% for OLMoE. Mixtral 8x22B, with 140.6 billion parameters and 39.2 billion active, has about the same *fraction* active as the 8x7B because it has the same $k$ and $E$ and a similar expert share. OLMoE uses 8 of 64 experts, so a smaller fraction of its feed-forward weights is active; the shared parts (attention and embeddings, 2 x 50,304 x 2,048 = 206 million for the vocabulary alone) are a larger share of its active count. If the "files" difference had not been 0, the first suspects would be a tensor your function does not know about (as with OLMoE's norms before they were added) or tied embeddings.

### Stretch

A layer has $d_{model} = 1024$, a SwiGLU expert of width 4096 with no biases (three matrices), 64 experts, top-2, and a bias-free router. Compute the total and the active parameter count of this one layer and the ratio between them. No solution is given.

### What you should have noticed

Parameters and per-token work come apart in an MoE layer, and they come apart along two different dials: the number of experts sets memory, $k$ sets compute. On a real model the arithmetic landed exactly on the published file size, which means the two-count habit (total for memory, active for compute) is not an approximation you can wave away, it is a bookkeeping rule you can check. And a random router's imbalance is mild; the dangerous imbalance appears when training reinforces it.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Scenario 1: A spec sheet says "MoE, 8 experts, 47B parameters". You must decide how many 80 GiB GPUs to ask for. What do you check, and what do you not trust?</b></summary>

**Analysis:** Memory follows the total, so start from 47B x 2 bytes in bfloat16, about 87 GiB, which already needs two GPUs before any cache. Do not size from "active" and do not trust the rounded headline: read the config, count with the function from this lesson, and compare with `total_size` in the safetensors index of the checkpoint you will actually load. **Check to run:** `curl` the index and compare `total_size` with `2 x` your count. A difference of exactly 0, as for Mixtral, means you understand every tensor; a small non-zero difference (OLMoE's 131,072 bytes before its norms were added) points at one tensor type you left out.
</details>

<details>
<summary><b>Scenario 2: You are handed an index file with 1,739 tensors and 56 layers and told it is a Mixtral. How many experts does it have, and how do you verify it?</b></summary>

**Analysis:** Run the census. The `experts.N.w1.weight` kind appears 448 times, and $448 / 56 = 8$ experts per layer; `w2` and `w3` give the same count, and `gate.weight` appears once per layer (56). The file you were given has the layout of Mixtral 8x22B (56 layers, 8 experts, no biases). **Check to run:** read the header of the first shard with the range-request script and confirm the router shape is `[8, 6144]` and the expert matrices are `[16384, 6144]`; shapes are the one thing a tensor-name census cannot show.
</details>

<details>
<summary><b>Scenario 3: A teammate says "the router has a bias term, so your 32,768 router parameters per layer is wrong". Who is right?</b></summary>

**Analysis:** Look at the files, not at memory of other models. The index of Mixtral 8x7B contains no tensor with `bias` in its name (`grep -c bias` gives 0), and the shard header lists `gate.weight` with shape `[8, 4096]` and nothing else for the router. So the router is 4,096 x 8 = 32,768 numbers per layer, and the lesson's total, which matches the file size to the byte, would not match if 8 more numbers per layer were stored. (The toy layer in Section 4 does have biases; that is a property of that toy, not of Mixtral.) **Check to run:** `grep -c bias model.safetensors.index.json`, then recompute the total with a bias and see that it no longer equals the file size.
</details>

---

## Key takeaways

- **What is an MoE layer?** A router plus $E$ parallel feed-forward blocks (experts) that replaces the single FFN of a Transformer block; each token is sent to only the top $k$ experts and their outputs are added with softmax weights.
- **Which count decides memory and which decides speed?** Total parameters decide memory (Mixtral 8x7B: 46,702,792,704, which is 93.4 GB in bfloat16), and active parameters decide per-token arithmetic (12,879,925,248, about 27.6% of the total).
- **How can the toy layer have 4.13 times the parameters at 1.13 times the cost?** Four experts of 280 parameters plus a 36-parameter router give 1,156 stored, but with top-1 a token runs one expert and the router, 316.
- **Why does MoE replace the feed-forward block and not attention?** The FFN treats each token separately, so tokens can be routed independently, while attention mixes positions.
- **Is "8x7B" eight times a 7B model?** No: only the feed-forward blocks are multiplied by 8 while attention, embeddings and norms are shared, so the experts hold 96.6% of the weights and the total is 46.7B, not 56B.
- **How do you inspect an MoE checkpoint without loading it?** Read `config.json` for the sizes, count the index's tensor names for the layout (Mixtral 8x7B: 995 tensors, 256 of each of `w1`, `w2`, `w3`), and read the header of one shard with two range requests for shapes (router `[8, 4096]`, expert `[14336, 4096]`).
- **Is a random router badly unbalanced?** Only a little: with 600 tokens the shares ranged from 87 to 186 against an even 150; the dangerous imbalance is the self-reinforcing one that Shazeer et al. saw during training.

## Glossary: terms in one line

- **expert**: one feed-forward block among several in an MoE layer, all of the same shape.
- **router (gate)**: a small linear layer that gives each token a score for every expert.
- **top-k routing**: only the $k$ highest-scoring experts run for a token, and a softmax over their scores gives the weights.
- **total (sparse) parameters**: every weight in the model, all experts included; this sets memory.
- **active parameters**: the weights a single token actually passes through; this sets arithmetic per token.
- **conditional computation**: using only part of a network for each input.
- **safetensors index**: the `model.safetensors.index.json` file that maps every tensor name to its shard and lists the total size in bytes.
- **fine-grained experts**: many small experts with a larger top-k, as in a 64-expert, top-8 model with 1,024-wide experts.
- **dense ensemble**: running every model on every input and combining them, which MoE avoids.

---

## Further Reading & Sources

- [Outrageously Large Neural Networks: The Sparsely-Gated Mixture-of-Experts Layer (Shazeer et al., 2017)](https://arxiv.org/abs/1701.06538) - the layer, up to 137B parameters, and Section 4 on balancing expert utilization.
- [GShard: Scaling Giant Models with Conditional Computation and Automatic Sharding (Lepikhin et al., 2020)](https://arxiv.org/abs/2006.16668) - MoE in a Transformer: every other FFN layer, top-2 gating, expert capacity.
- [Switch Transformers (Fedus, Zoph, Shazeer, 2021)](https://arxiv.org/abs/2101.03961) - top-1 routing and the expert capacity formula.
- [Mixtral of Experts (Jiang et al., 2024)](https://arxiv.org/abs/2401.04088) - Table 1 (the configuration), Section 2.1 (the gate and active versus total parameters).
- [Mixtral-8x7B-v0.1 on the Hugging Face Hub](https://huggingface.co/mistralai/Mixtral-8x7B-v0.1) - `config.json`, `model.safetensors.index.json` and the first shard's header used for the count.
- [Mixtral-8x22B-v0.1](https://huggingface.co/mistralai/Mixtral-8x22B-v0.1) and [OLMoE-1B-7B-0924](https://huggingface.co/allenai/OLMoE-1B-7B-0924) on the Hub - `config.json` and index files used in Step 4.
- [Mistral-7B-v0.1 on the Hugging Face Hub](https://huggingface.co/mistralai/Mistral-7B-v0.1) - the dense index used for comparison.

---

## Next

Continue to **[13-moe-routing-and-load-balancing](../13-moe-routing-and-load-balancing/README.md)** to see how routers are trained to spread tokens across experts, and what happens to tokens that arrive at a full expert.
