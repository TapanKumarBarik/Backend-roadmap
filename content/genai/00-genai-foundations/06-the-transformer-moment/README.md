# The Transformer Moment: Attention Is All You Need

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

## Video workshop

How would you translate **bank** in *the river bank* and *the central bank*? The last word stays the same. A different clue changes the French answer from *la rive* to *la banque*.

Open [Figure 1](https://arxiv.org/pdf/1706.03762#page=3) and follow the arrow from the encoder into the decoder. Then open [Figure 2](https://arxiv.org/pdf/1706.03762#page=4). The **Attention** lab above lets you work through its left panel one row at a time.

| Pause at | Experiment | Check your result |
| --- | --- | --- |
| 14:03 | Give *bank* a query of [2, 0, 0, 0]. The raw scores for *the*, *river*, *bank* are [0, 4, 2]. Divide by √4. | Softmax of [0, 2, 1] gives *river* 66.52%. With values [0, 10, 0], the output is about 6.652. |
| 31:26 | In **Mask**, increase the hidden future score to 18. Then reveal the future. | The forbidden token goes from zero weight to almost all the weight. |
| 43:06 | In **Beam search**, compare 0.6 × 0.3 with 0.4 × 0.8. | The weaker first choice wins the two-step comparison, 0.32 to 0.18. |
| 55:25 | In **KV cache**, double the length from 1,024 to 2,048. Keep six layers and eight KV heads. | The cache doubles from 12 to 24 MiB. Compare that with the fourfold increase in dense attention scores. |

<details>
<summary>Predict the result before halving the river value. Which percentages move?</summary>

All three weights stay fixed. The query and keys still give the same scores. Only the weighted sum changes, from about 6.652 to 3.326. Reset and halve the **key** instead. Now *river* and *bank* tie at about 42.23% each.

</details>

<details>
<summary>Interview challenge · How would you catch a decoder that can see the answer?</summary>

Keep the prefix fixed and replace a later token. Compare the earlier output with dropout disabled. A causal decoder should give the same result. Run the same input with the mask deliberately removed to check that the test can detect a leak. The downloadable example measures a change of 0 with the mask and about 1.253 without it.

</details>

Run `python attention.py` with Python 3.9 or later. The example uses only the standard library. Pages 18–19 of the **revision PDF** walk through the assertions. Page 26 is a one-page reference. The **offline labs** include the PDF, script, transcript and exercises.

---

> [!TIP]
> **The Golden Rule of the Transformer Architecture:**
> **Drop recurrence; relate every position to every other in one step.** Vaswani et al. (2017) built a model "based solely on attention mechanisms, dispensing with recurrence and convolutions entirely". **Self-attention** connects all positions with a constant number of sequential operations (their Table 1), and **positional encodings** put back the word order that attention alone cannot see. The computation becomes a few large matrix multiplications per layer, which suits GPUs far better than a step-by-step recurrence.

---

## 1. Visual Mental Models: The Transformer Revolution

Before 2017 the best sequence models already used attention, but as a helper bolted onto recurrent networks: the Transformer paper's abstract says the best-performing models "also connect the encoder and decoder through an attention mechanism". The paper ([arXiv:1706.03762](https://arxiv.org/abs/1706.03762), first submitted 12 June 2017, presented at NeurIPS then called NIPS 2017) has eight authors: Ashish Vaswani, Noam Shazeer, Niki Parmar, Jakob Uszkoreit, Llion Jones, Aidan N. Gomez, Lukasz Kaiser and Illia Polosukhin. Their listed affiliations were Google Brain, Google Research and the University of Toronto, not one lab.

What they reported: on WMT 2014 English-to-German, 28.4 BLEU, "improving over the existing best results, including ensembles, by over 2 BLEU"; on English-to-French the abstract says 41.8 BLEU "after training for 3.5 days on eight GPUs, a small fraction of the training costs of the best models from the literature". (Section 6.1 of the same version quotes 41.0 for the same model, so the paper is not consistent with itself on that one number; the 28.4 is the same everywhere.)

**Step 1: Input & Positional Information**

```mermaid
flowchart TD
    Tokens["Input Tokens: ['The', 'robot', 'sat']"] --> Embeddings["Token Embeddings (d_model = 4096 in Llama 3 8B)"]
    Embeddings --> SumNode(("+"))
    PosEncoding["Original: sinusoidal vectors added here<br/>Llama 3: RoPE applied to queries and keys instead"] --> SumNode
```

**Step 2: Stacked Transformer Block (Repeated N Times)**

```mermaid
flowchart TD
    In["Block Input x"] --> Attn["RMSNorm -> Multi-Head Self-Attention -> + Residual"]
    Attn --> FFN["RMSNorm -> Feed-Forward (SwiGLU) -> + Residual"]
```

**Step 3: Language Model Head**

```mermaid
flowchart TD
    Res2["Final Block Output"] --> FinalNorm["Final RMSNorm"]
    FinalNorm --> Unembed["Linear Projection to Vocabulary (128,256 logits in Llama 3 8B)"]
    Unembed --> Softmax["Softmax Next-Token Probabilities"]
```

The block in Step 2 is the one used by Llama 3 (a "standard, dense Transformer" with RMSNorm, SwiGLU and RoPE according to the [Llama 3 paper](https://arxiv.org/abs/2407.21783)). The original 2017 block was a little different: it used sinusoidal positions added to the embeddings, ReLU feed-forward layers and LayerNorm applied after the residual addition. The lab counts the parameters of the Llama 3 block.

---

## 2. Multi-Head Attention: Looking at Multiple Relationships Simultaneously

A single attention head produces one weighted average per position. **Multi-Head Attention (MHA)** projects the input into $h$ lower-dimensional subspaces, runs attention in each and concatenates the results, so different heads can specialize. The paper says that "with a single attention head, averaging inhibits this":

$$\text{MultiHead}(Q, K, V) = \text{Concat}(\text{head}_1, \dots, \text{head}_h) W^O$$
$$\text{where} \quad \text{head}_i = \text{Attention}(Q W_i^Q, K W_i^K, V W_i^V)$$

The original base model used $h = 8$ heads with $d_k = d_v = d_{model}/h = 64$ ($d_{model} = 512$), so the cost is similar to one full-width head. Llama 3 8B uses 32 query heads of width 128 ($d_{model} = 4096$) and shares 8 key/value heads between them (grouped-query attention, which shrinks the key-value cache during decoding).

```
                               Multi-Head Attention Decomposition (Llama 3 8B sizes)
                               
               Input Vector (d_model = 4096)
               ┌────────────────────────────────────────────────────────┐
               │                        Input X                         │
               └────────────────────────────────────────────────────────┘
                                           │
                     ┌─────────────────────┼─────────────────────┐
                     ▼                     ▼                     ▼
                Head 1 (d_k=128)      Head 2 (d_k=128)      Head 32 (d_k=128)
               ┌───────────────┐     ┌───────────────┐     ┌─────────────────┐
               │ own Q, own    │     │ own Q, own    │     │ own Q, own      │
               │ attention row │     │ attention row │     │ attention row   │
               └───────────────┘     └───────────────┘     └─────────────────┘
                     │                     │                     │
                     └─────────────────────┼─────────────────────┘
                                           │
                                           ▼
                            Concat & Linear Output Projection (W^O)
```

**What do the heads actually do?** The Transformer paper looked: "individual attention heads clearly learn to perform different tasks, many appear to exhibit behavior related to the syntactic and semantic structure of the sentences", and its appendix shows two heads in layer 5 of 6 that are "apparently involved in anaphora resolution" (linking a pronoun such as *its* to its noun). That is an observation about particular heads in one trained translation model, not a rule that every head has a clean role. Their ablation (Table 3, rows A) found that one head was 0.9 BLEU worse than the best setting, and that quality also dropped with too many heads.

---

## 3. The Three Architectural Flavors

Depending on how attention masks are applied, Transformers fall into three design categories:

```mermaid
flowchart TD
    E["1. Encoder-Only (BERT)<br/>Bidirectional Self-Attention: Embeddings, Classification, NER"] --> D["2. Decoder-Only (GPT-3, Llama 3)<br/>Causal Masked Self-Attention: Autoregressive Generation"]
    D --> ED["3. Encoder-Decoder (original Transformer, T5, BART, Whisper)<br/>Encoder + Cross-Attention Decoder: Translation, Summarization, Speech"]
```

| Model Family | Examples (checked in the papers) | Attention Mask | Typical Use |
| :--- | :--- | :--- | :--- |
| **Encoder-Only** | BERT | **None (Bidirectional)**: every token attends to all tokens. BERT is pre-trained by predicting masked tokens from both sides. | Classification, tagging, embeddings. |
| **Decoder-Only** | GPT-3 (same architecture as GPT-2), Llama 3 | **Causal (Lower Triangular)**: token $t$ attends only to tokens $\le t$. | Next-token generation, chat, code. |
| **Encoder-Decoder** | Original Transformer, T5, BART, Whisper | **Bidirectional encoder; causal decoder with cross-attention to the encoder.** | Translation, summarization, speech recognition (Whisper's paper chose an "encoder-decoder Transformer"). |

Frontier chat models such as GPT-4 and Claude do not publish their architecture in detail, so they are not placed in the table; they are commonly assumed to be decoder-only, but that is an assumption.

---

## 4. Worked Example: A Decoder Built Without Its Causal Mask

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show the mechanism. It names no real company, team or date, and no cost or loss figure is claimed. The numbers in the table are computed by the program in Section 5.

**Setup (assumptions).** A team writes its own decoder-only attention layer and forgets the causal mask. Training still runs: the loss is computed, the optimizer steps. Nothing crashes.

**What you can compute without any real system.** In next-token training, the output at position $i$ is used to predict token $i+1$. If position $i$ can attend to position $i+1$, the answer is *in the input*. The program in Section 5 edits only the last word and measures how much each earlier output row moves:

| Layer | Change in output row 0 | row 1 | row 2 | row 3 |
| :--- | :--- | :--- | :--- | :--- |
| With the causal mask | 0.0 | 0.0 | 0.0 | 3.1514 |
| Without the mask | 3.3718 | 3.8675 | 3.6199 | 3.1514 |

With the mask, editing the last word changes only the last row. Without it, every earlier row moves. The mechanism is the lower-triangular mask added to the scores before the softmax:

$$\text{Mask}_{i, j} = \begin{cases} 0 & \text{if } j \le i \\ -\infty & \text{if } j > i \end{cases}$$

Because $\exp(-\infty) = 0$, a masked position gets weight exactly 0 after the softmax.

### What Goes Wrong, and the Fix

- **The flaw**: with no mask, a training objective that is supposed to be hard becomes trivially easy (read the next token off the input), so a training loss that looks excellent is a warning sign, not a success; at generation time the future tokens do not exist, so the learned behaviour has nothing to read.
- **A check that does NOT catch it**: a falling training loss. It can fall quickly precisely because the model is able to cheat.
- **A check that does**: the leak test above, as an automated test. Change a future token, run the layer, and require that every earlier output is bit-identical. It costs a few lines and runs in milliseconds.

---

## 5. Runnable Python Example: Causal Self-Attention and the Leak Test

The program below uses only the standard library, so the Run button on it runs it in your browser. It builds the causal weights for a four-word input (the upper triangle is exactly 0), then runs the leak test with and without the mask. The output shown was produced by running it.

### Python (`causal_self_attention.py`)

```python
import math

WORDS = ["The", "robot", "sat", "down"]
X = [[1.0, 0.0, 1.0],
     [0.0, 2.0, 0.0],
     [1.0, 1.0, 1.0],
     [2.0, 0.0, 1.0]]
W_Q = [[1, 0], [0, 1], [1, 1]]
W_K = [[0, 1], [1, 0], [1, 1]]
W_V = [[1, 1], [0, 2], [1, 0]]


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def softmax_row(row):
    top = max(row)
    e = [math.exp(v - top) for v in row]          # exp(-inf) is exactly 0.0
    s = sum(e)
    return [v / s for v in e]


def self_attention(x, causal):
    q, k, v = matmul(x, W_Q), matmul(x, W_K), matmul(x, W_V)
    d_k = len(q[0])
    weights = []
    for i, qi in enumerate(q):
        row = []
        for j, kj in enumerate(k):
            score = sum(a * b for a, b in zip(qi, kj)) / math.sqrt(d_k)
            row.append(-math.inf if causal and j > i else score)    # the causal mask
        weights.append(softmax_row(row))
    return weights, matmul(weights, v)


weights, out = self_attention(X, causal=True)
print("causal attention weights (row = the word asking, column = the word asked):")
print(" " * 8 + "".join(f"{w:>8}" for w in WORDS))
for word, row in zip(WORDS, weights):
    print(f"{word:<8}" + "".join(f"{w:8.4f}" for w in row))

# The leak test: change the LAST word and see whether any EARLIER output moves.
changed = [row[:] for row in X]
changed[3] = [0.0, 3.0, 5.0]
print()
for causal in (True, False):
    _, before = self_attention(X, causal)
    _, after = self_attention(changed, causal)
    moved = [max(abs(a - b) for a, b in zip(before[i], after[i])) for i in range(4)]
    label = "with the mask   " if causal else "without the mask"
    print(f"{label}: change in each output row after editing the last word = {[round(m, 4) for m in moved]}")
```

**Output:**

```text
causal attention weights (row = the word asking, column = the word asked):
             The   robot     sat    down
The       1.0000  0.0000  0.0000  0.0000
robot     0.9442  0.0558  0.0000  0.0000
sat       0.1867  0.0454  0.7679  0.0000
down      0.0746  0.1514  0.6226  0.1514

with the mask   : change in each output row after editing the last word = [0.0, 0.0, 0.0, 3.1514]
without the mask: change in each output row after editing the last word = [3.3718, 3.8675, 3.6199, 3.1514]
```

The first word can only attend to itself, so its row is `1.0000, 0, 0, 0`. The weights, like those in Lesson 05, are made by hand-written matrices, so the numbers illustrate the mask and nothing about a trained model.

---

## 6. Practical CLI Workflows

Self-attention cannot tell positions apart (Lesson 05's lab showed that reordering the words only reorders the output rows), so the Transformer adds a position signal. The paper's choice is sinusoids of different frequencies, $PE_{(pos,2i)} = \sin(pos / 10000^{2i/d_{model}})$ and $PE_{(pos,2i+1)} = \cos(\cdot)$. The program below prints them and checks the paper's stated reason for choosing them: for a fixed offset $k$, $PE_{pos+k}$ is a linear function of $PE_{pos}$ (for each sine-cosine pair, a rotation). It is standard-library Python.

```python
import math


def positional_encoding(seq_len, d_model):
    """PE(pos, 2i) = sin(pos / 10000^(2i/d_model)), PE(pos, 2i+1) = cos(same angle)."""
    pe = []
    for pos in range(seq_len):
        row = []
        for i in range(0, d_model, 2):
            angle = pos / (10000 ** (i / d_model))
            row += [math.sin(angle), math.cos(angle)]
        pe.append(row)
    return pe


pe = positional_encoding(4, 4)
print("Positional encoding, 4 positions, 4 dimensions:")
for pos, row in enumerate(pe):
    print(f"  pos {pos}: " + "  ".join(f"{v:7.3f}" for v in row))

# The paper's reason for sinusoids: PE(pos + k) is a linear function of PE(pos).
# For each (sin, cos) pair that function is a rotation by k / 10000^(i/d_model) radians.
d_model, k, pos = 8, 5, 3
a, b = positional_encoding(pos + k + 1, d_model)[pos], positional_encoding(pos + k + 1, d_model)[pos + k]
worst = 0.0
for i in range(0, d_model, 2):
    omega = 1 / (10000 ** (i / d_model))
    s, c = a[i], a[i + 1]                                  # sin(pos w), cos(pos w)
    rot_s = s * math.cos(k * omega) + c * math.sin(k * omega)      # sin((pos + k) w)
    rot_c = c * math.cos(k * omega) - s * math.sin(k * omega)      # cos((pos + k) w)
    worst = max(worst, abs(rot_s - b[i]), abs(rot_c - b[i + 1]))
print(f"largest gap between PE({pos}+{k}) and the rotation of PE({pos}) by {k} steps: {worst:.1e}")
```

**Output:**

```text
Positional encoding, 4 positions, 4 dimensions:
  pos 0:    0.000    1.000    0.000    1.000
  pos 1:    0.841    0.540    0.010    1.000
  pos 2:    0.909   -0.416    0.020    1.000
  pos 3:    0.141   -0.990    0.030    1.000
largest gap between PE(3+5) and the rotation of PE(3) by 5 steps: 1.1e-16
```

Each position gets its own pattern, with fast-changing pairs first and slow-changing ones later, and the rotation check agrees with the paper's claim to rounding error. The paper also tried learned position embeddings and found "nearly identical results" (its Table 3, row E); it kept the sinusoids because they might extrapolate to longer sequences than seen in training.

---

## Going deeper: one block, shape by shape

The lesson draws the block as two boxes. To count what is inside, follow a batch of $n = 4$ tokens through one Llama 3 8B block, with $d_{model} = 4096$, 32 query heads of width 128, 8 key/value heads and a feed-forward width of 14,336 (the numbers in the model's `config.json`, which agree with Table 3 of the Llama 3 paper):

| Step | Weight matrix | Input shape | Output shape |
| :--- | :--- | :--- | :--- |
| RMSNorm | 4,096 numbers | 4 x 4,096 | 4 x 4,096 |
| queries | $W_Q$: 4,096 x 4,096 | 4 x 4,096 | 4 x 4,096 (32 heads of 128) |
| keys, values | $W_K$, $W_V$: 4,096 x 1,024 each | 4 x 4,096 | 4 x 1,024 (8 heads of 128) |
| scores | none | 32 heads of (4 x 128) by (128 x 4) | 32 matrices of 4 x 4 |
| weighted values | none | 32 x (4 x 4) by values | 4 x 4,096 |
| output projection | $W_O$: 4,096 x 4,096 | 4 x 4,096 | 4 x 4,096, added to the block input |
| RMSNorm, then SwiGLU MLP | gate and up: 4,096 x 14,336 each; down: 14,336 x 4,096 | 4 x 4,096 | 4 x 4,096, added again |

Four query heads share each key/value head. Only the projection weights (and the norm vectors) are parameters: the scores, the softmax, the masking and RoPE have none. The lab counts them.

**A harder case: what sharing key/value heads saves.** In the original multi-head attention every query head has its own keys and values, so $W_K$ and $W_V$ would each be 4,096 x 4,096. Llama 3 8B keeps 8 of them, which makes each 4,096 x 1,024: the parameters drop, and so does the **key-value cache** that a generating model keeps for every token it has already seen (lab step 3 prices it).

**One honest limit.** A parameter count says how much the model *stores*, not what it can do. Two models with the same count can differ a lot in quality, because data, training length and the recipe matter as much; Lesson 07 is about that. The count also depends on choices that are not in the diagram: Llama 3 8B does not tie its input embedding to its output head, so the 525 million numbers of one are counted twice; a tied model of the same size would have 8.03 - 0.53 = 7.5 billion.

---

<!-- play: genai-block-steps -->

## Hands-on lab: count a Transformer's parameters from its config

**Goal.** By the end you will have rebuilt the parameter count of Llama 3 8B from six numbers and matched it to the size of the published weight files, found that more than two thirds of the parameters are in the feed-forward layers, tried to reproduce the parameter counts of the original Transformer, and priced the key-value cache with and without shared key/value heads.

**Setup.** All three steps are standard-library Python (Run button). The "published files" number comes from `model.safetensors.index.json` of a public mirror of `Meta-Llama-3-8B` (`NousResearch/Meta-Llama-3-8B` on the Hugging Face Hub), whose `metadata.total_size` is 16,060,522,496 bytes; the config values come from the `config.json` of the same mirror. The original repository is gated, which is why a mirror was read.

### Step 1: The count

```python
# Llama 3 8B, from its config.json (the Llama 3 paper's Table 3 lists the same numbers)
CFG = dict(hidden=4096, ffn=14336, layers=32, heads=32, kv_heads=8, vocab=128256)

head_dim = CFG["hidden"] // CFG["heads"]                     # 4096 / 32 = 128
kv_width = CFG["kv_heads"] * head_dim                        # 8 * 128 = 1024

q_proj = CFG["hidden"] * CFG["hidden"]                       # no biases in this model
k_proj = CFG["hidden"] * kv_width
v_proj = CFG["hidden"] * kv_width
o_proj = CFG["hidden"] * CFG["hidden"]
attention = q_proj + k_proj + v_proj + o_proj

mlp = 3 * CFG["hidden"] * CFG["ffn"]                         # gate, up and down projections (SwiGLU)
norms = 2 * CFG["hidden"]                                    # two RMSNorm weight vectors per block
block = attention + mlp + norms

embed = CFG["vocab"] * CFG["hidden"]
lm_head = CFG["vocab"] * CFG["hidden"]                       # not tied to the embedding in this model
final_norm = CFG["hidden"]
total = CFG["layers"] * block + embed + lm_head + final_norm

print(f"head width {head_dim}, key/value width {kv_width}")
print(f"attention per block {attention:>13,}  (q {q_proj:,}, k {k_proj:,}, v {v_proj:,}, o {o_proj:,})")
print(f"MLP per block       {mlp:>13,}")
print(f"norms per block     {norms:>13,}")
print(f"one block           {block:>13,}")
print(f"{CFG['layers']} blocks          {CFG['layers'] * block:>13,}")
print(f"embedding + head    {embed + lm_head:>13,}")
print(f"TOTAL               {total:>13,}")

# What the Hugging Face file listing says: model.safetensors.index.json of a mirror of
# Meta-Llama-3-8B gives metadata.total_size = 16,060,522,496 bytes of bfloat16 (2 bytes each).
listed = 16_060_522_496 // 2
print(f"\nweights in the published files: {listed:,}   difference from our count: {total - listed}")

print("\nwhere the parameters are:")
for name, n in [("MLP", CFG["layers"] * mlp), ("attention", CFG["layers"] * attention),
                ("embedding + head", embed + lm_head), ("norms", CFG["layers"] * norms + final_norm)]:
    print(f"  {name:<17}{n:>15,}  {100 * n / total:5.1f}%")
```

**Output:**

```text
head width 128, key/value width 1024
attention per block    41,943,040  (q 16,777,216, k 4,194,304, v 4,194,304, o 16,777,216)
MLP per block         176,160,768
norms per block             8,192
one block             218,112,000
32 blocks          6,979,584,000
embedding + head    1,050,673,152
TOTAL               8,030,261,248

weights in the published files: 8,030,261,248   difference from our count: 0

where the parameters are:
  MLP                5,637,144,576   70.2%
  attention          1,342,177,280   16.7%
  embedding + head   1,050,673,152   13.1%
  norms                    266,240    0.0%
```

The total, 8,030,261,248, equals the published weight files' size divided by two bytes per bfloat16 number, so every matrix is accounted for. The feed-forward layers hold 70% of the parameters, attention 17%, and the two vocabulary matrices 13%. The norms are a rounding error (266,240 numbers in total).

### Change one thing and predict

Change `kv_heads=8` to `kv_heads=32` in the `CFG` line, so that every query head gets its own key and value head. **Before you run it**, predict the new total, and which part of the count changes.

<details>
<summary>Answer</summary>

The only matrices that change are $W_K$ and $W_V$: each grows from 4,096 x 1,024 to 4,096 x 4,096, an extra 12,582,912 numbers each, so 25,165,824 more per block and 32 times that over the model:

```text
key/value width 4096
attention per block    67,108,864  (q 16,777,216, k 16,777,216, v 16,777,216, o 16,777,216)
TOTAL               8,835,567,616
```

That is 805,306,368 more parameters, about 10% more, from a change that touches nothing else. Sharing key/value heads is a cheap way to make the model smaller and, more importantly, the cache smaller (step 3).
</details>

### Step 2: The 2017 model, and where the count stops matching

```python
def original_transformer(d_model, d_ff, layers, vocab):
    """The 2017 model: biases everywhere, LayerNorm after each sub-layer, source/target/output share one matrix."""
    attn = 4 * (d_model * d_model + d_model)                              # W_Q, W_K, W_V, W_O with biases
    ffn = (d_model * d_ff + d_ff) + (d_ff * d_model + d_model)
    ln = 2 * d_model                                                     # one LayerNorm: scale and shift
    encoder_layer = attn + ffn + 2 * ln
    decoder_layer = 2 * attn + ffn + 3 * ln                              # self-attention + cross-attention
    return layers * (encoder_layer + decoder_layer), vocab * d_model


for name, d_model, d_ff, paper in [("base", 512, 2048, 65), ("big", 1024, 4096, 213)]:
    body, emb = original_transformer(d_model, d_ff, 6, 37000)
    total = body + emb
    print(f"{name:>4}: layers {body / 1e6:6.2f}M + shared embedding {emb / 1e6:5.2f}M = {total / 1e6:6.2f}M   (paper's Table 3: {paper}M)")
    needed = (paper * 1e6 - body) / d_model
    print(f"      the paper's total would need a vocabulary of about {needed:,.0f}; the paper says 'about 37000'")

# the key/value cache of Llama 3 8B, per token, in 16-bit numbers
layers, head_dim = 32, 128
for label, kv_heads in [("8 key/value heads (as released)", 8), ("32 key/value heads (no sharing)", 32)]:
    per_token = 2 * layers * kv_heads * head_dim * 2             # keys and values, 2 bytes each
    context = 8192
    print(f"{label}: {per_token:,} bytes per token, {per_token * context / 2**30:.1f} GiB for {context:,} tokens")
```

**Output:**

```text
base: layers  44.14M + shared embedding 18.94M =  63.08M   (paper's Table 3: 65M)
      the paper's total would need a vocabulary of about 40,745; the paper says 'about 37000'
 big: layers 176.36M + shared embedding 37.89M = 214.25M   (paper's Table 3: 213M)
      the paper's total would need a vocabulary of about 35,784; the paper says 'about 37000'
8 key/value heads (as released): 131,072 bytes per token, 1.0 GiB for 8,192 tokens
32 key/value heads (no sharing): 524,288 bytes per token, 4.0 GiB for 8,192 tokens
```

The first four lines count the original encoder-decoder Transformer from the paper's Table 3 settings (6 + 6 layers, $d_{model}$ 512 or 1,024, 2,048 or 4,096 in the feed-forward layer, biases everywhere, one shared vocabulary matrix of about 37,000 entries). The count is close but not equal to the paper's 65M and 213M: 2M under for the base and 1M over for the big model. A single vocabulary size cannot explain both, so something in the paper's counting is not stated (the lab does not know what). Treat such a count as accurate to a few per cent unless the config is complete.

### Step 3: The key-value cache

The last two lines of the same program. Every token already read must keep its keys and values for every layer, in 16-bit numbers: $2 \times 32 \text{ layers} \times 8 \text{ heads} \times 128 \times 2 \text{ bytes} = 131{,}072$ bytes per token, so an 8,192-token context costs 1.0 GiB per sequence. With 32 key/value heads it would be four times that, 4.0 GiB. That factor of four is what the shared heads buy while a model is generating.

### Stretch

Count Llama 3 70B from the values in Table 3 of the paper (80 layers, model dimension 8,192, feed-forward 28,672, 64 heads, 8 key/value heads) and the same vocabulary of 128,256 entries. Compare with the name "70B". No solution is given.

### What you should have noticed

A Transformer's size is arithmetic you can do from its configuration, and the arithmetic matched the real files to the last parameter when the config was complete and fell short by a few per cent when the paper left details unstated. Most of the parameters sit in the feed-forward layers, not in attention, which surprises people who think of attention as "the Transformer". Attention's cost shows up elsewhere: in the number of scores (Lesson 05) and in the cache that has to be kept while generating.

---

## 7. Operational Validation Checkpoints

Confirm your mastery of Transformer mechanics with these scenarios.

<details>
<summary><b>Checkpoint 1: Why does a Transformer need Positional Encoding while an RNN does not?</b></summary>

**Analysis:**
- **RNN:** processes tokens one after another, so order is built into the recurrence ($h_{t-1} \to h_t$).
- **Transformer:** dot-product attention treats its inputs as a set. If you permute the input rows, the output rows are permuted the same way and each word's output vector is unchanged (Lesson 05's lab step 2 shows it). Adding **positional encodings** (or, in newer models, rotating queries and keys by position) is what tells the model which token came first.
</details>

<details>
<summary><b>Checkpoint 2: What are the residual connections and the normalisation layers for in deep Transformers?</b></summary>

**Mechanism:**
- **Residual (skip) connections** ($x + \text{SubLayer}(x)$): give the gradient a direct path through every layer, which is what makes stacks of dozens of layers trainable (Llama 3 70B has 80 layers, Llama 3 405B has 126).
- **Normalisation:** rescales each token's activations to keep their size under control. The original paper applies LayerNorm after the residual addition; Llama 3 uses RMSNorm before each sub-layer. The placement differs between models; the purpose is the same.
</details>

<details>
<summary><b>Checkpoint 3: Why are many current large language models decoder-only rather than encoder-decoder?</b></summary>

**What is established, and what is not:**
- **One architecture, one objective:** a decoder-only model is pre-trained with the single objective "predict the next token", and every task can be phrased as text to be continued; there is no separate encoder to design and train. GPT-3 and Llama 3 are of this kind.
- **A controlled comparison:** Wang et al. ([arXiv:2204.05832](https://arxiv.org/abs/2204.05832)) trained models of over 5 billion parameters on over 170 billion tokens and found that causal decoder-only models with an autoregressive objective had the strongest zero-shot generalization after purely unsupervised pretraining. They also found that non-causal models trained with masked language modelling and then multitask-finetuned did best of all their experiments. So "decoder-only is better" holds for one setting, not all.
- **Encoder-decoder models did not disappear:** T5, BART and Whisper use them.
- **Not established here:** claims that decoder-only models have a particularly efficient key-value cache or that they are cheaper to serve. Check a source before repeating them.
</details>

---

## Key takeaways

- **What did the Transformer paper claim, and by whom?** Eight authors from Google Brain, Google Research and the University of Toronto reported 28.4 BLEU on WMT 2014 English-to-German, more than 2 BLEU above the best earlier results including ensembles.
- **Why does the causal mask matter?** Without it every earlier output moved when the last word was edited (changes of 3.37, 3.87 and 3.62), with it they moved by exactly 0.0, so the mask is what stops a layer from reading the answer.
- **Why does the model need positional encodings?** Attention treats its input as a set, so the paper adds sinusoids, and for a fixed offset the encoding at `pos + k` is a rotation of the one at `pos` (checked to $10^{-16}$).
- **Where are the parameters of Llama 3 8B?** 8,030,261,248 in total: 70.2% in the feed-forward layers, 16.7% in attention and 13.1% in the embedding and the output head, matching the published file size.
- **What do shared key/value heads save?** Going from 32 to 8 key/value heads saves 805,306,368 parameters and cuts the cache from 524,288 to 131,072 bytes per token.
- **Is decoder-only simply better?** Not in general: Wang et al. found it strongest for zero-shot generalization after unsupervised pretraining, but a masked-language-model encoder-decoder with multitask finetuning did best of all their experiments.

## Glossary: terms in one line

- **causal mask**: minus infinity added to the scores of future positions so their softmax weight is exactly zero.
- **positional encoding**: a vector per position (sinusoids in the original paper) that gives attention the word order it cannot see.
- **multi-head attention**: several attention computations in smaller subspaces whose outputs are concatenated and projected.
- **grouped-query attention**: several query heads sharing one key/value head, which shrinks the key-value cache.
- **feed-forward layer**: the two- or three-matrix MLP applied to each position after attention, where most parameters live.
- **key-value cache**: the keys and values of the tokens already processed, stored so that generation does not recompute them.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - the architecture, Table 1 (sequential operations), Table 3 (ablations), Section 3.5 (positional encoding), appendix attention figures.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - Section 3.2 and Table 3: a standard dense Transformer with GQA, SwiGLU and RoPE; layers, widths and head counts for 8B, 70B and 405B.
- [What Language Model Architecture and Pretraining Objective Work Best for Zero-Shot Generalization? (Wang et al., 2022)](https://arxiv.org/abs/2204.05832) - a controlled comparison of architectures and objectives.
- [BERT (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - the encoder-only, masked-language-model design.
- [Exploring the Limits of Transfer Learning with a Unified Text-to-Text Transformer (T5)](https://arxiv.org/abs/1910.10683) - an encoder-decoder Transformer, with architecture comparisons in Section 3.2.
- [Robust Speech Recognition via Large-Scale Weak Supervision (Whisper)](https://arxiv.org/abs/2212.04356) - an encoder-decoder Transformer for speech.

---

## Next

After the translation example, try **[The KV cache](../../14-inference-and-serving-vllm/03-the-kv-cache/README.md)**. Once the decoder has written *la*, which keys and values can it keep for the next word? Use the prefix test in `attention.py` to check your answer.

Continue to **[07-the-scaling-era-gpt-1-to-chatgpt](../07-the-scaling-era-gpt-1-to-chatgpt/README.md)** to see how scaling laws, compute, and RLHF turned laboratory transformers into ChatGPT and global consumer foundation models.
