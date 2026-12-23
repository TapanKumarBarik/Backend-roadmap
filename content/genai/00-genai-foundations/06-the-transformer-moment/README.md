# The Transformer Moment: Attention Is All You Need

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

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

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - the architecture, Table 1 (sequential operations), Table 3 (ablations), Section 3.5 (positional encoding), appendix attention figures.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - Section 3.2 and Table 3: a standard dense Transformer with GQA, SwiGLU and RoPE; layers, widths and head counts for 8B, 70B and 405B.
- [What Language Model Architecture and Pretraining Objective Work Best for Zero-Shot Generalization? (Wang et al., 2022)](https://arxiv.org/abs/2204.05832) - a controlled comparison of architectures and objectives.
- [BERT (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - the encoder-only, masked-language-model design.
- [Exploring the Limits of Transfer Learning with a Unified Text-to-Text Transformer (T5)](https://arxiv.org/abs/1910.10683) - an encoder-decoder Transformer, with architecture comparisons in Section 3.2.
- [Robust Speech Recognition via Large-Scale Weak Supervision (Whisper)](https://arxiv.org/abs/2212.04356) - an encoder-decoder Transformer for speech.

---

## Next

Continue to **[07-the-scaling-era-gpt-1-to-chatgpt](../07-the-scaling-era-gpt-1-to-chatgpt/README.md)** to see how scaling laws, compute, and RLHF turned laboratory transformers into ChatGPT and global consumer foundation models.
