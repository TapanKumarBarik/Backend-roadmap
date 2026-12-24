# Mixtral and MoE in Practice

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

**The question this lesson answers:** what does a real mixture-of-experts model, Mixtral 8x7B, look like when you read its configuration, what does it cost to serve, and what does its router actually do with real text? By the end you can derive its parameter counts, memory and key-value cache from `config.json`, explain why "13B active" does not make it a 13B-sized deployment, and describe what the Mixtral authors found when they looked inside the router.

> [!TIP]
> **The Golden Rule of Serving an MoE Model:**
> **Store the total, compute the active, and expect memory traffic to climb toward the total as the batch grows.** Mixtral keeps 46.7 billion parameters in memory, uses about 12.9 billion of them for any one token, and yet once a batch is big enough almost every expert is needed by *someone* at every step, so the weights read per step approach the whole model.

---

## 1. Visual Mental Models: Mistral 7B With Its Feed-Forward Block Multiplied

Mixtral 8x7B ([Jiang et al., arXiv:2401.04088](https://arxiv.org/abs/2401.04088), first submitted 8 January 2024) is, in the authors' words, a model with "the same architecture as Mistral 7B, with the difference that each layer is composed of 8 feedforward blocks (i.e. experts)". For every token, at each layer, a router picks two of the eight and adds their outputs with softmax weights. The base and instruct models were released under Apache 2.0; the context length is 32,768 tokens (the paper trained it with a context size of 32k).

**One Mixtral layer**

```mermaid
flowchart TD
    A["Attention: 32 query heads, 8 key/value heads"] --> R["Router: 4096 numbers in, 8 scores out"]
    R -- top-2 --> E["2 of 8 SwiGLU experts (width 14,336)"]
    E --> S["Weighted sum, added to the residual stream"]
```

**What is shared and what is multiplied**

```mermaid
flowchart TD
    M["Mixtral 8x7B: 46.7B total"] --> Sh["Shared by every token: attention, norms, embeddings, router"]
    M --> Ex["Multiplied by 8: the feed-forward expert in each of 32 layers"]
    Ex -- 2 of 8 per layer --> Ac["About 12.9B used per token"]
```

**What the paper claims, in numbers.** In its Table 2, Mixtral's 13B active parameters score 70.6% on MMLU against 69.9% for Llama 2 70B and 62.5% for Mistral 7B; on HumanEval, 40.2% against 29.3% for Llama 2 70B; on MATH, 28.4% against 13.8%. The authors re-ran all models with their own evaluation pipeline, so those are the paper's comparisons, not independent ones. Mistral's announcement ([mistral.ai/news/mixtral-of-experts](https://mistral.ai/news/mixtral-of-experts/)) adds that the model has 46.7B total parameters, "only uses 12.9B parameters per token", and "outperforms Llama 2 70B on most benchmarks with 6x faster inference". That speed figure is the vendor's claim and was not measured for this lesson.

---

## 2. Reading the Config

The model's `config.json` on the Hugging Face Hub (`mistralai/Mixtral-8x7B-v0.1`, read on 2026-12-23) is all you need to size it:

| Field | Value | Meaning |
| :--- | :--- | :--- |
| `hidden_size` | 4096 | width of the residual stream (`dim` in the paper's Table 1) |
| `intermediate_size` | 14336 | width inside each expert's feed-forward block (`hidden_dim`) |
| `num_hidden_layers` | 32 | every layer is an MoE layer |
| `num_attention_heads` / `num_key_value_heads` | 32 / 8 | grouped-query attention: 4 query heads share a key/value head |
| `num_local_experts` | 8 | experts per layer |
| `num_experts_per_tok` | 2 | the $k$ of top-$k$ |
| `vocab_size` | 32000 | entries in the embedding table |
| `tie_word_embeddings` | false | input embedding and output head are separate matrices |
| `max_position_embeddings` | 32768 | the 32k context |
| `router_aux_loss_coef` | 0.02 | a field of the Transformers config; the paper does not say how balance was trained (Lesson 13) |

The model that Mixtral multiplies, `mistralai/Mistral-7B-v0.1`, has the same widths, 32 layers, 32 heads and 8 key/value heads, and one feed-forward block per layer. Its `model.safetensors.index.json` lists 14,483,464,192 bytes, which is 7,241,732,096 bfloat16 numbers. The program in Section 4 counts that from the config alone, then counts Mixtral by adding "7 more experts and a router in every layer" and lands exactly on the published file size of Mixtral.

---

## 3. Worked Example: Fitting Mixtral on GPUs

> [!NOTE]
> **A constructed scenario, not a real incident.** The deployment question is invented. The model counts come from the config, and every figure is computed by the program in Section 4 or the lab.

**Setup.** You must serve Mixtral 8x7B in bfloat16 on GPUs with 80 GiB of memory each, with 32k-token sequences. A first instinct, "it is a 13B-compute model, so one GPU", can be checked in four lines of arithmetic.

| Quantity | Value | How |
| :--- | :--- | :--- |
| Weights, bfloat16 | 87.0 GiB (93.4 GB) | 46,702,792,704 parameters x 2 bytes |
| Number of 80 GiB GPUs for the weights alone | 2 | 87.0 / 80, rounded up |
| Weights per GPU if split evenly over 2 | 43.5 GiB | an idealised even split |
| Left per GPU for cache and activations | 36.5 GiB | 80 - 43.5 |
| Key-value cache for one 32,768-token sequence | 4.00 GiB | 131,072 bytes per token |
| 4-bit weights (0.5 byte each, scales ignored) | 21.7 GiB | an arithmetic floor, not a measured size |

- One 80 GiB GPU cannot hold the bfloat16 weights, whatever the compute per token is. The compute is the active 12.9B, the memory is the whole 46.7B.
- Two GPUs hold them with 36.5 GiB per GPU spare, enough, across the two GPUs together, for the cache of roughly 18 full-length sequences if the cache were split evenly and nothing else needed space (it does: activations, framework buffers). Treat that as an upper bound, not a plan.
- The 4-bit figure is just $46.7 \times 10^9 \times 0.5$ bytes. Real quantised files carry scales and keep some tensors in higher precision, so the real size is larger, and quality would have to be measured. This lesson did not measure it.

---

## 4. Runnable Python Example: Size a Model From Its Config

The program below uses only the standard library, so the Run button runs it in your browser. It takes the size-relevant fields of the two configs, counts parameters (attention, router, norms, experts, embeddings), derives Mixtral from Mistral 7B, and does the serving arithmetic of Section 3. The output shown was produced by running it.

### Python (`size_from_config.py`)

```python
import json

# The fields of Mixtral-8x7B-v0.1's config.json that matter for size (Mistral-7B-v0.1's has the same widths, no experts).
MIXTRAL = json.loads("""{"hidden_size": 4096, "intermediate_size": 14336, "num_hidden_layers": 32,
 "num_attention_heads": 32, "num_key_value_heads": 8, "num_local_experts": 8, "num_experts_per_tok": 2,
 "vocab_size": 32000, "tie_word_embeddings": false, "max_position_embeddings": 32768}""")
MISTRAL = dict(MIXTRAL, num_local_experts=1, num_experts_per_tok=1)       # the dense model: one FFN, no router


def sizes(cfg):
    d, ff, layers = cfg["hidden_size"], cfg["intermediate_size"], cfg["num_hidden_layers"]
    head_dim = d // cfg["num_attention_heads"]
    kv_width = cfg["num_key_value_heads"] * head_dim
    attention = 2 * d * d + 2 * d * kv_width
    expert = 3 * d * ff
    n, k = cfg["num_local_experts"], cfg["num_experts_per_tok"]
    router = d * n if n > 1 else 0
    shared = attention + router + 2 * d
    embed = (1 if cfg["tie_word_embeddings"] else 2) * cfg["vocab_size"] * d
    total = layers * (shared + n * expert) + embed + d
    active = layers * (shared + k * expert) + embed + d
    kv_per_token = 2 * layers * kv_width * 2                        # keys and values, 2 bytes each (bf16)
    return dict(total=total, active=active, expert=expert, shared=shared, layers=layers, kv_per_token=kv_per_token)


for name, cfg in (("Mistral 7B", MISTRAL), ("Mixtral 8x7B", MIXTRAL)):
    s = sizes(cfg)
    print(f"{name:<13} total {s['total']:>14,}  active {s['active']:>14,}  bf16 weights {s['total'] * 2 / 1e9:6.1f} GB")
s = sizes(MIXTRAL)
print(f"\nMixtral = Mistral 7B + 7 more experts and a router in each of 32 layers:")
print(f"  {sizes(MISTRAL)['total']:,} + {32 * (7 * s['expert'] + 4096 * 8):,} = {sizes(MISTRAL)['total'] + 32 * (7 * s['expert'] + 4096 * 8):,}")

print(f"\nkey-value cache: {s['kv_per_token']:,} bytes per token (32 layers, 8 key/value heads of 128)")
for ctx in (4096, 32768):
    print(f"  one sequence of {ctx:>6,} tokens: {s['kv_per_token'] * ctx / 2**30:5.2f} GiB")

weights_gib = s["total"] * 2 / 2**30
print(f"\nweights {weights_gib:.1f} GiB; 80 GiB GPUs needed for the weights alone: {-(-weights_gib // 80):.0f}")
print(f"  split over 2 GPUs: {weights_gib / 2:.1f} GiB each, leaving {80 - weights_gib / 2:.1f} GiB per GPU for cache and activations (idealised)")
print(f"  4-bit weights (0.5 byte each, ignoring scales): {s['total'] * 0.5 / 2**30:.1f} GiB")
```

**Output:**

```text
Mistral 7B    total  7,241,732,096  active  7,241,732,096  bf16 weights   14.5 GB
Mixtral 8x7B  total 46,702,792,704  active 12,879,925,248  bf16 weights   93.4 GB

Mixtral = Mistral 7B + 7 more experts and a router in each of 32 layers:
  7,241,732,096 + 39,461,060,608 = 46,702,792,704

key-value cache: 131,072 bytes per token (32 layers, 8 key/value heads of 128)
  one sequence of  4,096 tokens:  0.50 GiB
  one sequence of 32,768 tokens:  4.00 GiB

weights 87.0 GiB; 80 GiB GPUs needed for the weights alone: 2
  split over 2 GPUs: 43.5 GiB each, leaving 36.5 GiB per GPU for cache and activations (idealised)
  4-bit weights (0.5 byte each, ignoring scales): 21.7 GiB
```

The Mistral 7B line equals the published file size divided by two (7,241,732,096), and the Mixtral total equals Mistral 7B plus 7 extra experts and a router per layer, which also equals the file size listed for Mixtral (Lesson 12 compared 93,405,585,408 bytes). The program's `sizes` function is the whole recipe: any MoE model whose config you can read can be sized the same way, once you know which matrices its experts and router use.

---

## 5. Practical CLI Workflows: Sizing a Deployment From the Hub

Before anyone books GPUs, three numbers per candidate model decide the shape of the deployment: the bytes of weights, the key-value cache per token, and how the weights are sharded into files. All three can be read from small public files. The script below reads `config.json` and `model.safetensors.index.json` straight from the Hub (nothing else is downloaded) and prints the weights in GiB, the number of 80 GiB GPUs the weights alone need, the cache per token and the cache of one 32,768-token sequence. It was run on 2026-12-23.

```python
import json
import math
import sys
import urllib.request

# usage: python serving_sizing.py REPO [REPO ...]   (reads config.json and the safetensors index from the Hub)
GIB = 2 ** 30


def fetch(repo, name):
    return json.load(urllib.request.urlopen(f"https://huggingface.co/{repo}/raw/main/{name}"))


print(f"{'repo':<32} {'weights':>10} {'80 GiB GPUs':>12} {'cache/token':>12} {'32k-token sequence':>19}")
for repo in sys.argv[1:]:
    c = fetch(repo, "config.json")
    total_bytes = fetch(repo, "model.safetensors.index.json")["metadata"]["total_size"]
    head = c["hidden_size"] // c["num_attention_heads"]
    kv = 2 * c["num_hidden_layers"] * c["num_key_value_heads"] * head * 2          # keys and values, 2 bytes each
    print(f"{repo:<32} {total_bytes / GIB:>7.1f} GiB {math.ceil(total_bytes / (80 * GIB)):>12} {kv:>10,} B {kv * 32768 / GIB:>14.2f} GiB")
```

```bash
python serving_sizing.py mistralai/Mixtral-8x7B-v0.1 mistralai/Mixtral-8x22B-v0.1 allenai/OLMoE-1B-7B-0924
```

```text
repo                                weights  80 GiB GPUs  cache/token  32k-token sequence
mistralai/Mixtral-8x7B-v0.1         87.0 GiB            2    131,072 B           4.00 GiB
mistralai/Mixtral-8x22B-v0.1       261.9 GiB            4    229,376 B           7.00 GiB
allenai/OLMoE-1B-7B-0924            12.9 GiB            1    131,072 B           4.00 GiB
```

Mixtral 8x7B needs 87.0 GiB of weights and so at least two 80 GiB GPUs; Mixtral 8x22B needs 261.9 GiB, at least four; OLMoE-1B-7B needs 12.9 GiB and fits on one. The cache per token follows the same formula as before, 2 x layers x key/value heads x head width x 2 bytes: 131,072 bytes for 8x7B, 229,376 for 8x22B (56 layers of 8 heads of width 128). OLMoE's config lists only 4,096 positions, so its 32k row is a hypothetical, shown for comparison. Notice what is *not* in this table: any active-parameter figure. It is a memory table, and it is the one a deployment starts from.

The same index files say how many files the weights are split into, which matters for loading time and for tensor-parallel placement.

```bash
for f in mixtral-index.json Mixtral-8x22B-v0.1-index.json OLMoE-1B-7B-0924-index.json; do
  python -c "import json,sys,collections; w=json.load(open('$f'))['weight_map']; n=collections.Counter(w.values()); print('$f', len(n), 'shard files,', len(w), 'tensors, largest shard holds', max(n.values()), 'tensors')"
done
```

```text
mixtral-index.json 19 shard files, 995 tensors, largest shard holds 55 tensors
Mixtral-8x22B-v0.1-index.json 59 shard files, 1739 tensors, largest shard holds 30 tensors
OLMoE-1B-7B-0924-index.json 3 shard files, 3219 tensors, largest shard holds 1197 tensors
```

Mixtral 8x7B is stored in 19 shard files (about 4.9 GB each on average), 8x22B in 59 and OLMoE in 3. The sharding is a storage choice: the index maps each tensor to a file, and it does not say which GPU will hold which expert; that is decided by your serving framework (expert parallelism puts different experts on different GPUs, as the Mixtral paper notes).

---

## Going deeper: what the router does, and why batch size changes the picture

**What Mixtral's router picks (paper, Section 5).** The authors measured which experts the router chooses on subsets of The Pile validation set (ArXiv, PubMed, Github, Wikipedia and others). They expected domain specialists ("mathematics, biology, philosophy") and report: "Surprisingly, we do not observe obvious patterns in the assignment of experts based on the topic." The expert distribution is "very similar" for ArXiv, biology and philosophy text at all three layers they plot (0, 15, 31), with only DM Mathematics slightly different, which they attribute to its synthetic nature. What they *do* see is syntax: tokens such as `self` in Python and `Question` in English "often get routed through the same expert", and indentation tokens in code go to the same experts, mainly in the first and last layers.

**Locality.** Their Table 5 counts how often token $i+1$ gets the same first-choice expert as token $i$. Random assignment would give 12.5% (one in eight). The measured values at layer 15 range from 23.6% to 28.4% across the eight subsets, at layer 31 from 19.7% to 26.3%, and at layer 0 from 13.6% to 14.9%, close to chance. So consecutive tokens repeat experts far more than random in the later layers. The authors draw two consequences: such locality "is more likely to cause over-subscription of certain experts when doing Expert Parallelism", and it "can be leveraged for caching". The word "experts" in the name should not be read as "a maths expert and a biology expert": the evidence in the paper points to specialisation by token and syntax, not by subject, at least in what they measured.

**Why batch size matters for memory traffic.** One decoding step for a single sequence reads, at each layer, the weights of 2 experts. With several sequences in the same step, each token picks its own two, so more experts are needed. If every token picks 2 of 8 independently and equally often, a batch of $B$ tokens needs on average $8\,(1 - (6/8)^B)$ distinct experts per layer, which the lab simulates and compares with the formula. By $B = 16$ it is 7.92 of 8. The computation per token has not changed, but the bytes read per step have grown from about a quarter of the expert weights to nearly all of them. That is the quantitative content behind the paper's remark that sparse layers "are more suitable for batched workloads where one can reach a good degree of arithmetic intensity", and behind its note that the memory costs of serving Mixtral "are proportional to its sparse parameter count, 47B, which is still smaller than Llama 2 70B".

<!-- play: genai-experts-touched -->

**A larger sibling, from the same recipe.** The Hub config of `mistralai/Mixtral-8x22B-v0.1` has `hidden_size` 6,144, `intermediate_size` 16,384, 56 layers, 48 attention heads with 8 key/value heads, 8 experts and top-2, and 65,536 positions. The counting function of Section 4 gives 140,620,634,112 parameters in total and 39,152,031,744 active, and twice that total equals `total_size` in its index to the byte. The share of weights that is active is 27.8%, almost the same as the 8x7B's 27.6%, because the architecture ratios (8 experts, top-2, a similar share of weights in the experts) are the same. What scales is the absolute size: 261.9 GiB of weights and 7.00 GiB of cache for a 32,768-token sequence. Active parameters and total parameters grow together here; they do not in the next design.

**Expert caching and what locality buys.** The Mixtral paper notes that high locality "can be leveraged for caching" and points to work on offloading experts. A back-of-envelope model shows the size of the effect. Suppose only some of a layer's 8 experts fit in fast memory (an LRU cache, evicting the least recently used expert), and the first choice repeats the previous token's with the probability measured at layer 15 in the paper's Table 5. Lab Step 3 simulates it: at chance level (12.5% repeats) a 4-expert cache already holds 46.3% of the experts a token needs, and at the layer-15 level of 26% it holds 50.5%. Locality helps, but by a few points, not by a factor; a cache is mostly paying for its size. This is a model of one layer under assumptions I chose (independent second choices, a simple repeat rule), not a measurement of Mixtral, and the cited offloading paper was not read for this lesson.

**Two honest limits.** The independence assumption is wrong for real routers (Table 5 shows consecutive tokens repeating), so real averages differ from the formula; the lab's numbers are a model of the effect, not a measurement of Mixtral. And this lesson did not time any serving system, so it makes no claim about tokens per second.

---

## Hands-on lab: how many experts does a batch touch?

**Goal.** By the end you will have measured, in a simulation, how many of 8 experts a batch of tokens needs per layer, matched it to a formula, converted it to bytes read per step for Mixtral's real expert size, and changed $k$ to see what it does. The program is standard-library Python (Run button).

### Step 1: Simulate it

```python
import random

N_EXPERTS, TOP_K = 8, 2
EXPERT_BYTES = 3 * 4096 * 14336 * 2            # one Mixtral expert in bf16
LAYERS = 32
rng = random.Random(0)

print(f"{'tokens in the step':>18} {'experts read per layer (average of 2000 trials)':>47} {'formula':>8} {'expert weights read per step':>29}")
for batch in (1, 2, 4, 8, 16, 64):
    trials = 2000
    seen = 0
    for _ in range(trials):
        used = set()
        for _ in range(batch):
            used.update(rng.sample(range(N_EXPERTS), TOP_K))   # each token picks 2 of 8 independently, equally likely
        seen += len(used)
    avg = seen / trials
    formula = N_EXPERTS * (1 - ((N_EXPERTS - TOP_K) / N_EXPERTS) ** batch)
    gb = LAYERS * avg * EXPERT_BYTES / 1e9
    print(f"{batch:>18} {avg:>47.2f} {formula:>8.2f} {gb:>26.1f} GB")
print(f"\nall 8 experts in all 32 layers: {LAYERS * N_EXPERTS * EXPERT_BYTES / 1e9:.1f} GB; {TOP_K} per layer: {LAYERS * TOP_K * EXPERT_BYTES / 1e9:.1f} GB")
```

**Output:**

```text
tokens in the step experts read per layer (average of 2000 trials)  formula  expert weights read per step
                 1                                            2.00     2.00                       22.5 GB
                 2                                            3.49     3.50                       39.4 GB
                 4                                            5.46     5.47                       61.6 GB
                 8                                            7.22     7.20                       81.5 GB
                16                                            7.92     7.92                       89.3 GB
                64                                            8.00     8.00                       90.2 GB

all 8 experts in all 32 layers: 90.2 GB; 2 per layer: 22.5 GB
```

With one token a step reads 22.5 GB of expert weights (2 of 8 experts in each of 32 layers); with 8 tokens, 81.5 GB; with 16, 89.3 GB; with 64, essentially all of the 90.2 GB. The simulation and the formula agree to within 0.03 experts. The compute per token has not changed; by 16 tokens the memory traffic per step has grown about fourfold. Decoding is often limited by how fast weights can be read, so for small batches the sparse model's advantage in bytes read is real and for large batches it largely disappears (while its advantage in arithmetic remains).

### Change one thing and predict

Change `N_EXPERTS, TOP_K = 8, 2` to `8, 1`. **Before you run it**, predict how many experts per layer a batch of 8 tokens touches.

<details>
<summary>Answer</summary>

The formula gives $8\,(1 - (7/8)^8) = 5.25$, and the simulation agrees:

```text
tokens in the step experts read per layer (average of 2000 trials)  formula  expert weights read per step
                 1                                            1.00     1.00                       11.3 GB
                 2                                            1.88     1.88                       21.1 GB
                 4                                            3.31     3.31                       37.3 GB
                 8                                            5.24     5.25                       59.1 GB
                16                                            7.05     7.06                       79.5 GB
                64                                            8.00     8.00                       90.2 GB

all 8 experts in all 32 layers: 90.2 GB; 1 per layer: 11.3 GB
```

With one expert per token the sparse model reads less at every batch size (11.3 GB at one token), but it too touches nearly all experts by a batch of 64. $k$ shifts the curve; the number of experts sets where it saturates.
</details>

### Step 2: Size a model of your own

Keep Mixtral 8x7B's widths (4,096 hidden, 14,336 expert width, 32 layers) and change only the number of experts and $k$. **Before you run it**, write down the total and the active count for 16 experts with top-2, then run.

```python
def sizes(hidden, ffn, layers, heads, kv_heads, experts, top_k, vocab):
    head = hidden // heads
    attention = 2 * hidden * hidden + 2 * hidden * kv_heads * head
    expert = 3 * hidden * ffn
    shared = attention + hidden * experts + 2 * hidden
    embed = 2 * vocab * hidden + hidden
    return layers * (shared + experts * expert) + embed, layers * (shared + top_k * expert) + embed


base = dict(hidden=4096, ffn=14336, layers=32, heads=32, kv_heads=8, vocab=32000)      # Mixtral 8x7B's widths
print(f"{'experts':>8} {'top-k':>6} {'total':>16} {'active':>16} {'bf16 weights':>13} {'active/total':>13}")
for experts, k in ((8, 2), (16, 2), (8, 4), (8, 1), (64, 2)):
    total, active = sizes(experts=experts, top_k=k, **base)
    print(f"{experts:>8} {k:>6} {total:>16,} {active:>16,} {total * 2 / 2**30:>9.1f} GiB {active / total:>12.1%}")
```

**Output:**

```text
 experts  top-k            total           active  bf16 weights  active/total
       8      2   46,702,792,704   12,879,925,248      87.0 GiB        27.6%
      16      2   91,800,997,888   12,880,973,824     171.0 GiB        14.0%
       8      4   46,702,792,704   24,154,214,400      87.0 GiB        51.7%
       8      1   46,702,792,704    7,242,780,672      87.0 GiB        15.5%
      64      2  362,390,228,992   12,887,265,280     675.0 GiB         3.6%
```

Doubling the experts doubles nearly everything that is stored (91.8 billion parameters, 171.0 GiB) and changes the active count by only 1,048,576 (the router has 8 more outputs in each of 32 layers: 32 x 4,096 x 8 = 1,048,576). Doubling $k$ instead leaves the memory alone and takes the active count from 12.9 billion to 24.2 billion. With one expert per token, active is 7,242,780,672: Mistral 7B's 7,241,732,096 plus a router. With 64 experts the model would store 675.0 GiB and still use 12.9 billion per token. These are hypothetical models: nothing says they would train well.

### Step 3: What does locality buy a cache of experts?

```python
import random
from collections import OrderedDict

E = 8


def run(repeat_p, cache_size, tokens=30_000, seed=0):
    """One layer. Each token needs 2 experts. Its first choice repeats the previous token's first choice with
    probability repeat_p, otherwise it is uniform over all 8 (so chance level is 1/8 = 12.5%); the second choice is
    uniform over the rest. An LRU cache keeps `cache_size` experts in fast memory; a miss means loading an expert."""
    rng = random.Random(seed)
    cache = OrderedDict()
    hits = needed = 0
    prev = rng.randrange(E)
    for _ in range(tokens):
        first = prev if rng.random() < repeat_p else rng.randrange(E)
        second = rng.choice([e for e in range(E) if e != first])
        prev = first
        for e in (first, second):
            needed += 1
            if e in cache:
                hits += 1
                cache.move_to_end(e)
            else:
                cache[e] = True
                if len(cache) > cache_size:
                    cache.popitem(last=False)
    return hits / needed


print("share of needed experts already in fast memory (LRU cache over one layer's 8 experts)")
print(f"{'first choice repeats':>22} {'cache of 2':>11} {'cache of 4':>11} {'cache of 6':>11}")
for rate in (0.125, 0.26, 0.50, 0.80):            # 12.5% is chance; 0.26 is the layer-15 level of Table 5 in the paper
    p = (rate - 1 / E) / (1 - 1 / E)              # the repeat probability that gives this overall rate
    print(f"{rate:>21.1%} " + " ".join(f"{run(p, c):>11.1%}" for c in (2, 4, 6)))
```

**Output:**

```text
share of needed experts already in fast memory (LRU cache over one layer's 8 experts)
  first choice repeats  cache of 2  cache of 4  cache of 6
                12.5%       19.3%       46.3%       72.9%
                26.0%       25.2%       50.5%       75.1%
                50.0%       35.8%       57.4%       78.7%
                80.0%       48.7%       65.6%       82.9%
```

At chance, a cache of 4 of the 8 experts holds 46.3% of what is needed (a little below the 50% that independent, uniformly random accesses would give a cache holding half of the experts; I did not work out why the gap is 3.7 points). At the layer-15 repeat level of 26% it is 50.5%, and even at an unrealistically high 80% repeat rate only 65.6%. The cache size matters far more than the locality.

### Step 4: How many sequences fit next to the weights?

```python
GIB = 2 ** 30
weights = 93_405_585_408                         # Mixtral 8x7B bf16 files, from the Hub's index
kv_per_token = 2 * 32 * 8 * 128 * 2              # keys and values, 32 layers, 8 heads of 128, 2 bytes
gpu = 80 * GIB

print(f"weights {weights / GIB:.1f} GiB, cache {kv_per_token:,} bytes per token, GPUs of 80 GiB")
print(f"{'GPUs':>5} {'left for cache':>15} " + " ".join(f"{c // 1024:>3}k context" for c in (4096, 8192, 16384, 32768)))
for n in (1, 2, 3, 4):
    left = n * gpu - weights
    if left <= 0:
        print(f"{n:>5} {'weights do not fit':>15}")
        continue
    row = " ".join(f"{int(left // (kv_per_token * c)):>11}" for c in (4096, 8192, 16384, 32768))
    print(f"{n:>5} {left / GIB:>10.1f} GiB {row}")
print("(an upper bound on concurrent full-length sequences: activations, buffers and uneven splits all take memory too)")
```

**Output:**

```text
weights 87.0 GiB, cache 131,072 bytes per token, GPUs of 80 GiB
 GPUs  left for cache   4k context   8k context  16k context  32k context
    1 weights do not fit
    2       73.0 GiB         146          73          36          18
    3      153.0 GiB         306         153          76          38
    4      233.0 GiB         466         233         116          58
(an upper bound on concurrent full-length sequences: activations, buffers and uneven splits all take memory too)
```

On two 80 GiB GPUs there are 73.0 GiB left after the weights, enough for at most 146 sequences of 4,096 tokens or 18 of 32,768, before activations and buffers. Each added GPU adds 80 GiB of cache room, 20 more sequences of 32,768 tokens (18 on two GPUs, 38 on three). These are upper bounds, and they assume the weights are split evenly across GPUs.

### Stretch

Open `config.json` of another public mixture-of-experts model on the Hugging Face Hub, find its expert count, `top_k`, expert width and layer count, and use the `sizes` function (changing it if the model has shared experts or biases) to predict its file size from `model.safetensors.index.json`. No solution is given; report how far off you were and why.

### What you should have noticed

A model's headline numbers are consequences of a handful of config fields, and the config told us Mixtral's size to the byte. The sparse model's advantage is per-token arithmetic; the memory it needs is the full model, and the memory it must *read* each step grows toward the full model as the batch grows. What the router actually learns, according to the paper, looks more like syntax than subject.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Scenario 1: A vendor quotes "Mixtral-class quality at 13B cost". Your capacity plan assumes one GPU per replica. What goes wrong, and how do you find out before buying?</b></summary>

**Analysis:** The cost they mean is arithmetic per token. The weights are 87.0 GiB in bfloat16, so a replica needs at least two 80 GiB GPUs, and the cache for each long sequence comes on top (4.00 GiB at 32,768 tokens). **Check to run:** the CLI script on the exact repository you will deploy, comparing `total_size` with your GPU memory, then Step 4's arithmetic for your target context length and concurrency. If the quote is for a quantised file, ask for its measured size and quality, as the 4-bit figure in Section 3 is only a floor.
</details>

<details>
<summary><b>Scenario 2: Throughput at batch size 1 is great, but at batch 32 the speed-up over a dense model of the same total size shrinks. Is something broken?</b></summary>

**Analysis:** Not necessarily. At batch size 1 a decoding step reads about two experts per layer; at batch 32 nearly all eight are needed (7.92 of 8 at batch 16 in the lab's model), so bytes read per step approach the whole model while arithmetic per token stays the same. The Mixtral paper says sparse layers suit batched workloads where arithmetic intensity is high. **Check to run:** measure tokens per second at several batch sizes on your hardware, and compare the shape with the lab's curve; if routing is correlated rather than independent the saturation point will move, as Table 5 suggests it can.
</details>

<details>
<summary><b>Scenario 3: A blog post says "Mixtral's experts specialise: expert 3 does code, expert 5 does French". Do you repeat it?</b></summary>

**Analysis:** Not on the paper's evidence. Its Section 5 found no obvious topic-based pattern in the expert choice across The Pile subsets (ArXiv, PubMed, Github, Wikipedia and others), and the regularities it did report were syntactic (indentation, `self`) plus locality between consecutive tokens. **Check to run:** if the claim matters to you, reproduce it: record the router's top-2 per token for text of a few domains and compare the distributions per layer, as the paper's Figure 7 does; differences you see at layer 0 or 31 may reflect input and output embeddings rather than topic, as the authors note for DM Mathematics.
</details>

---

## Key takeaways

- **What is Mixtral 8x7B, structurally?** Mistral 7B with every feed-forward block replaced by 8 experts and a top-2 router: 46,702,792,704 total parameters, 12,879,925,248 active per token.
- **How exact is the count from the config?** Exact: Mistral 7B comes to 7,241,732,096 parameters (its listed file size over 2 bytes), and Mixtral to 93,405,585,408 bytes in bfloat16, equal to the published file size.
- **Why does "13B active" not mean one GPU?** The weights need 87.0 GiB in bfloat16, so two 80 GiB GPUs at least, because any token may need any expert.
- **How large is the key-value cache?** 131,072 bytes per token, 4.00 GiB for one 32,768-token sequence, because Mixtral keeps 8 key/value heads in each of 32 layers.
- **What did the authors find in the router?** No obvious topic specialisation across The Pile subsets, but syntactic regularities and locality: at layer 15, 23.6% to 28.4% of consecutive tokens reuse the first-choice expert, against 12.5% for random assignment.
- **Why does batch size change the memory story?** If tokens choose experts independently, a batch of 16 touches on average 7.92 of 8 experts per layer, so weights read per step approach the whole model (89.3 GB of 90.2 GB), although arithmetic per token stays the same.
- **What does a Hub-based sizing check give you?** Weights in GiB, GPUs needed and cache per token for any repository from two small files: Mixtral 8x7B 87.0 GiB and 2 GPUs, 8x22B 261.9 GiB and 4, OLMoE-1B-7B 12.9 GiB and 1.
- **How much does expert locality help an expert cache?** Little in the model of Step 3: a 4-of-8 LRU cache holds 46.3% of needed experts at chance and 50.5% at the paper's layer-15 repeat rate, so cache size matters more than locality.
- **What can this lesson not tell you?** Real serving speed: nothing here was timed, and the "6x faster" figure belongs to the vendor's announcement.

## Glossary: terms in one line

- **LRU cache**: a cache that evicts the least recently used item when full.
- **sharded checkpoint**: weights split over several files, with an index file mapping each tensor to its shard.
- **sparse MoE (SMoE)**: a model where a router sends each token to a few of many experts.
- **expert parallelism**: placing different experts on different GPUs and sending tokens to them.
- **top-2 routing**: each token uses its 2 highest-scoring experts, combined with softmax weights.
- **key-value cache**: stored keys and values of the tokens already processed; 131,072 bytes per token for Mixtral in bfloat16.
- **expert locality**: consecutive tokens being sent to the same expert more often than chance.
- **arithmetic intensity**: how much computation is done per byte read from memory; batching raises it.
- **safetensors index**: the `model.safetensors.index.json` file listing the weight tensors and their total size in bytes.

---

## Further Reading & Sources

- [Mixtral of Experts (Jiang et al., 2024)](https://arxiv.org/abs/2401.04088) - Table 1 (configuration), Section 2.1 (the gate), Table 2 (comparison with Llama 2), Section 5 and Table 5 (routing analysis).
- [Mixtral of Experts: announcement (Mistral AI)](https://mistral.ai/news/mixtral-of-experts/) - 46.7B total, 12.9B per token, Apache 2.0, the speed claim.
- [Mixtral-8x7B-v0.1 on the Hugging Face Hub](https://huggingface.co/mistralai/Mixtral-8x7B-v0.1) - `config.json` and `model.safetensors.index.json` (93,405,585,408 bytes).
- [Mistral-7B-v0.1 on the Hugging Face Hub](https://huggingface.co/mistralai/Mistral-7B-v0.1) - `config.json` and `model.safetensors.index.json` (14,483,464,192 bytes).
- [Mixtral-8x22B-v0.1](https://huggingface.co/mistralai/Mixtral-8x22B-v0.1) and [OLMoE-1B-7B-0924](https://huggingface.co/allenai/OLMoE-1B-7B-0924) on the Hub - `config.json` and index files used in the CLI section and Step 2.
- [GShard (Lepikhin et al., 2020)](https://arxiv.org/abs/2006.16668) and [Switch Transformers (Fedus et al., 2021)](https://arxiv.org/abs/2101.03961) - the designs Mixtral builds on.

---

## Next

Continue to **[15-how-to-read-a-model-card](../15-how-to-read-a-model-card/README.md)** to learn how to find the claims, limits and licence of a model in its card, using the numbers from this track as the checklist.
