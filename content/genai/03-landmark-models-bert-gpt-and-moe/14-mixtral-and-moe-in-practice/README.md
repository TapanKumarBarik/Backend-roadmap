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

## Going deeper: what the router does, and why batch size changes the picture

**What Mixtral's router picks (paper, Section 5).** The authors measured which experts the router chooses on subsets of The Pile validation set (ArXiv, PubMed, Github, Wikipedia and others). They expected domain specialists ("mathematics, biology, philosophy") and report: "Surprisingly, we do not observe obvious patterns in the assignment of experts based on the topic." The expert distribution is "very similar" for ArXiv, biology and philosophy text at all three layers they plot (0, 15, 31), with only DM Mathematics slightly different, which they attribute to its synthetic nature. What they *do* see is syntax: tokens such as `self` in Python and `Question` in English "often get routed through the same expert", and indentation tokens in code go to the same experts, mainly in the first and last layers.

**Locality.** Their Table 5 counts how often token $i+1$ gets the same first-choice expert as token $i$. Random assignment would give 12.5% (one in eight). The measured values at layer 15 range from 23.6% to 28.4% across the eight subsets, at layer 31 from 19.7% to 26.3%, and at layer 0 from 13.6% to 14.9%, close to chance. So consecutive tokens repeat experts far more than random in the later layers. The authors draw two consequences: such locality "is more likely to cause over-subscription of certain experts when doing Expert Parallelism", and it "can be leveraged for caching". The word "experts" in the name should not be read as "a maths expert and a biology expert": the evidence in the paper points to specialisation by token and syntax, not by subject, at least in what they measured.

**Why batch size matters for memory traffic.** One decoding step for a single sequence reads, at each layer, the weights of 2 experts. With several sequences in the same step, each token picks its own two, so more experts are needed. If every token picks 2 of 8 independently and equally often, a batch of $B$ tokens needs on average $8\,(1 - (6/8)^B)$ distinct experts per layer, which the lab simulates and compares with the formula. By $B = 16$ it is 7.92 of 8. The computation per token has not changed, but the bytes read per step have grown from about a quarter of the expert weights to nearly all of them. That is the quantitative content behind the paper's remark that sparse layers "are more suitable for batched workloads where one can reach a good degree of arithmetic intensity", and behind its note that the memory costs of serving Mixtral "are proportional to its sparse parameter count, 47B, which is still smaller than Llama 2 70B".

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

In the Section 4 program, change `num_local_experts` to 16 and `num_experts_per_tok` to 2 in `MIXTRAL`, and write down the new total, active count and bfloat16 weight size before running it, then run it. This is a hypothetical model, not a released one.

### Stretch

Open `config.json` of another public mixture-of-experts model on the Hugging Face Hub, find its expert count, `top_k`, expert width and layer count, and use the `sizes` function (changing it if the model has shared experts or biases) to predict its file size from `model.safetensors.index.json`. No solution is given; report how far off you were and why.

### What you should have noticed

A model's headline numbers are consequences of a handful of config fields, and the config told us Mixtral's size to the byte. The sparse model's advantage is per-token arithmetic; the memory it needs is the full model, and the memory it must *read* each step grows toward the full model as the batch grows. What the router actually learns, according to the paper, looks more like syntax than subject.

---

## Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A teammate sizes a Mixtral deployment from "12.9B parameters per token". What goes wrong?</b></summary>

**Analysis:** Every expert must be loaded, so the bfloat16 weights are 93.4 GB (87.0 GiB), more than one 80 GiB GPU holds. The 12.9B figure predicts arithmetic per token, and even that does not make speed linear in it: routing, communication between devices and weight reads at small batch sizes all matter.
</details>

<details>
<summary><b>Checkpoint 2: Does the "8x7B" name mean eight 7B models?</b></summary>

**Analysis:** No. It is Mistral 7B with each feed-forward block replaced by 8, so attention, embeddings and norms are shared. The count is Mistral 7B's 7,241,732,096 plus 7 extra experts and a router in each of 32 layers: 46,702,792,704.
</details>

<details>
<summary><b>Checkpoint 3: Can you say "Mixtral's expert 3 handles code"?</b></summary>

**Analysis:** Not from the paper. It found no obvious topic-based pattern in the expert choice across The Pile subsets, and the patterns it did see were syntactic (indentation, `self`) and a tendency for consecutive tokens to reuse experts. Claims about what an individual expert "does" would need their own evidence.
</details>

---

## Key takeaways

- **What is Mixtral 8x7B, structurally?** Mistral 7B with every feed-forward block replaced by 8 experts and a top-2 router: 46,702,792,704 total parameters, 12,879,925,248 active per token.
- **How exact is the count from the config?** Exact: Mistral 7B comes to 7,241,732,096 parameters (its listed file size over 2 bytes), and Mixtral to 93,405,585,408 bytes in bfloat16, equal to the published file size.
- **Why does "13B active" not mean one GPU?** The weights need 87.0 GiB in bfloat16, so two 80 GiB GPUs at least, because any token may need any expert.
- **How large is the key-value cache?** 131,072 bytes per token, 4.00 GiB for one 32,768-token sequence, because Mixtral keeps 8 key/value heads in each of 32 layers.
- **What did the authors find in the router?** No obvious topic specialisation across The Pile subsets, but syntactic regularities and locality: at layer 15, 23.6% to 28.4% of consecutive tokens reuse the first-choice expert, against 12.5% for random assignment.
- **Why does batch size change the memory story?** If tokens choose experts independently, a batch of 16 touches on average 7.92 of 8 experts per layer, so weights read per step approach the whole model (89.3 GB of 90.2 GB), although arithmetic per token stays the same.
- **What can this lesson not tell you?** Real serving speed: nothing here was timed, and the "6x faster" figure belongs to the vendor's announcement.

## Glossary: terms in one line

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
- [GShard (Lepikhin et al., 2020)](https://arxiv.org/abs/2006.16668) and [Switch Transformers (Fedus et al., 2021)](https://arxiv.org/abs/2101.03961) - the designs Mixtral builds on.

---

## Next

Continue to **[15-how-to-read-a-model-card](../15-how-to-read-a-model-card/README.md)** to learn how to find the claims, limits and licence of a model in its card, using the numbers from this track as the checklist.
