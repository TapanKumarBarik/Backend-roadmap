# Vocabulary Size Trade-offs: Memory vs. Compute

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Vocabulary Dimensioning:**
> **Watch the parameter tax on small models.** The vocabulary costs $|\mathcal{V}| \times d_{\text{model}}$ parameters per matrix however big the rest of the model is, so its *share* grows as the model shrinks. Measured from the configs (Section 5): at a 128,256-entry vocabulary it is 13.1% of Llama 3 8B's weights even though the matrices are separate, and 21.3% of Llama 3.2 1B's even though they are tied (35.1% if they were not).

---

## 1. Visual Mental Models: The Vocabulary Optimization Frontier

Designing a foundation model requires balancing two competing hardware bottlenecks:

```mermaid
flowchart TD
    S["1. Small vocabulary (16k)<br/>Small tables, but longer sequences: more attention work and context used"] <--> O["2. Mid-range (64k to 128k)<br/>Shorter sequences; the table is a modest share of a large model"]
    O <--> M["3. Very large (500k)<br/>Shortest sequences, but the tables dominate small models and many tokens are rarely trained"]
```

---

## 2. Quantitative Trade-off Matrix

| Metric | Tiny ($|\mathcal{V}|=16\text{k}$) | Standard ($64\text{k}$) | Modern frontier ($128\text{k}$) | Extreme ($500\text{k}$) |
| :--- | :--- | :--- | :--- | :--- |
| **Embedding matrix, fp16, $d=4096$** ($|\mathcal{V}| \times d \times 2$ bytes) | $131\text{ MB}$ | $524\text{ MB}$ | $1.05\text{ GB}$ | **$4.10\text{ GB}$** |
| **Output (unembedding) matrix, if separate** | $131\text{ MB}$ | $524\text{ MB}$ | $1.05\text{ GB}$ | **$4.10\text{ GB}$** |
| **Both, fp16** | $262\text{ MB}$ | $1.05\text{ GB}$ | $2.10\text{ GB}$ | **$8.19\text{ GB}$** |
| **Share of the weights** | See the program's table in Section 5: it depends on the model's size and on tying | | | |
| **Sequence length for the same text** | Longest | Shorter | Shorter still | Shortest (diminishing returns) |
| **Rarely-seen tokens** | Few | Some | More | Many: entries seen too rarely to be trained well |

The two matrix rows are arithmetic ($16{,}000 \times 4096 \times 2 = 131\text{ MB}$ and so on). The last two rows are qualitative on purpose: sequence length depends on the text and the tokenizer (Lessons 07 and 14 measure it), and under-trained tokens are a documented effect ([Land and Bartolo, "Fishing for Magikarp"](https://arxiv.org/abs/2405.05417), find "tokens present in the tokenizer vocabulary but that are nearly or entirely absent during model training" across many models), not a number this lesson can give.

---

## 3. The Weight Tying Optimization

To cut the memory cost of a large vocabulary, some architectures employ **Weight Tying**, proposed by [Press and Wolf (2016/2017)](https://arxiv.org/abs/1608.05859): "When training language models, we recommend tying the input embedding and this output embedding." GPT-2 does this, and so does Llama 3.2 1B (its `config.json` sets `tie_word_embeddings` to `true`); Llama 3 8B's config sets it to `false`.

Instead of maintaining two separate weight matrices:
1. $W_{\text{embed}} \in \mathbb{R}^{|\mathcal{V}| \times d_{\text{model}}}$ (Tokens $\to$ Hidden Vectors)
2. $W_{\text{unembed}} \in \mathbb{R}^{d_{\text{model}} \times |\mathcal{V}|}$ (Hidden Vectors $\to$ Logits)

The model **shares the exact same transpose matrix**:

$$W_{\text{unembed}} = W_{\text{embed}}^\top$$

```
Without Weight Tying:   2 * (|V| * d_model) parameters
With Weight Tying:      1 * (|V| * d_model) parameters  <-- half the vocabulary parameters
```

---

## 4. Worked Example: A Big Vocabulary on a Small Model

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** A team plans an on-device assistant with a 2 GB budget for model weights. They take the Llama 3.2 1B layout (hidden size 2048, 16 layers; the body is what the Section 5 program counts) and, wanting good coverage of many languages, choose a 256,000-entry vocabulary with **separate** input and output matrices.

**The arithmetic (Section 5 program, fp16 = 2 bytes per weight).**

- Body of the model (all layers, norms): $1.24\text{B} - 0.263\text{B} \approx 0.97\text{B}$ parameters, about 1.95 GB.
- Vocabulary, untied, $2 \times 256{,}000 \times 2048 = 1.049\text{B}$ parameters, about 2.10 GB.
- Total about 2.02B parameters, about 4.04 GB. The vocabulary is **51.9%** of all weights, and the model is twice the 2 GB budget.

The same body with the real Llama 3.2 1B choices (128,256 entries, tied) costs $0.263\text{B}$ parameters for the vocabulary, **21.3%** of the 1.24B total, or about 2.47 GB in all: closer, but still over the assumed budget, which would need quantization (a separate topic).

```mermaid
sequenceDiagram
    autonumber
    participant Plan as Design
    participant Calc as Parameter count
    participant Device as 2 GB device budget

    Plan->>Calc: hidden 2048, 16 layers, vocabulary 256,000 untied
    Calc-->>Plan: 2.02B parameters, 51.9% of them vocabulary
    Plan->>Device: about 4.04 GB in fp16
    Device-->>Plan: Does not fit
```

### What Went Wrong, and the Fix

- **The flaw**: sizing the vocabulary for a large server model and copying it to a small one. The vocabulary cost is $|\mathcal{V}| \times d_{\text{model}}$ per matrix, and a small model has a small $d_{\text{model}}$ but the same $|\mathcal{V}|$, so the *share* grows as the model shrinks.
- **The fix**: compute the share before training (the program takes a few lines), and choose among a smaller vocabulary, tied input and output matrices (Section 3), or both. The table in Section 5 shows each choice: at 64,000 entries and tied, the 1B model spends 11.9% on vocabulary.
---

## 5. Runnable Python Example: Vocabulary Parameter Sizer

The program below uses only the standard library, so the Run button on it runs it in your browser. The output shown was produced by running it.

### Python (`vocab_budget_calculator.py`, counts parameters from a config)

```python
from dataclasses import dataclass


@dataclass
class LlamaConfig:
    """The fields of a Llama-style config.json that decide the parameter count."""
    name: str
    hidden: int
    layers: int
    heads: int
    kv_heads: int
    ffn: int
    vocab: int
    tied: bool  # tie_word_embeddings


# Values read from the models' config.json files (Hugging Face mirrors of the Llama 3 and Llama 3.2 configs).
LLAMA3_8B = LlamaConfig("Llama 3 8B", 4096, 32, 32, 8, 14336, 128_256, False)
LLAMA32_1B = LlamaConfig("Llama 3.2 1B", 2048, 16, 32, 8, 8192, 128_256, True)


def vocab_params(cfg: LlamaConfig, vocab: int) -> int:
    """Parameters spent on the vocabulary: the input embedding, plus a separate output matrix unless tied."""
    return vocab * cfg.hidden * (1 if cfg.tied else 2)


def total_params(cfg: LlamaConfig, vocab: int) -> int:
    head_dim = cfg.hidden // cfg.heads
    attn = cfg.hidden * cfg.heads * head_dim * 2 + cfg.hidden * cfg.kv_heads * head_dim * 2  # q,o and k,v
    mlp = 3 * cfg.hidden * cfg.ffn  # gate, up, down
    per_layer = attn + mlp + 2 * cfg.hidden  # plus two RMSNorm weight vectors
    return cfg.layers * per_layer + cfg.hidden + vocab_params(cfg, vocab)  # plus the final norm


if __name__ == "__main__":
    print("=== PARAMETER COUNT FROM THE CONFIG ===")
    for cfg in (LLAMA3_8B, LLAMA32_1B):
        total = total_params(cfg, cfg.vocab)
        share = vocab_params(cfg, cfg.vocab) / total * 100
        print(f"{cfg.name:<13} tied={str(cfg.tied):<5} total {total / 1e9:5.2f}B   vocabulary {vocab_params(cfg, cfg.vocab) / 1e6:7.1f}M = {share:4.1f}% of all weights")

    print("\n=== SHARE OF THE WEIGHTS SPENT ON THE VOCABULARY, BY VOCABULARY SIZE ===")
    print(f"{'vocab size':>12} | {'8B untied':>10} | {'1B tied':>8} | {'1B if untied':>12}")
    untied_1b = LlamaConfig(**{**LLAMA32_1B.__dict__, "tied": False})
    for vocab in (32_000, 64_000, 128_256, 256_000, 500_000):
        a = vocab_params(LLAMA3_8B, vocab) / total_params(LLAMA3_8B, vocab) * 100
        b = vocab_params(LLAMA32_1B, vocab) / total_params(LLAMA32_1B, vocab) * 100
        c = vocab_params(untied_1b, vocab) / total_params(untied_1b, vocab) * 100
        print(f"{vocab:>12,} | {a:9.1f}% | {b:7.1f}% | {c:11.1f}%")
```

**Output:**

```text
=== PARAMETER COUNT FROM THE CONFIG ===
Llama 3 8B    tied=False total  8.03B   vocabulary  1050.7M = 13.1% of all weights
Llama 3.2 1B  tied=True  total  1.24B   vocabulary   262.7M = 21.3% of all weights

=== SHARE OF THE WEIGHTS SPENT ON THE VOCABULARY, BY VOCABULARY SIZE ===
  vocab size |  8B untied |  1B tied | 1B if untied
      32,000 |       3.6% |     6.3% |        11.9%
      64,000 |       7.0% |    11.9% |        21.2%
     128,256 |      13.1% |    21.3% |        35.1%
     256,000 |      23.1% |    35.0% |        51.9%
     500,000 |      37.0% |    51.3% |        67.8%
```

The totals match the published sizes (8.03B and 1.24B parameters), which is the check that the arithmetic and the configs are right.

---

## 6. Practical CLI Workflows

At each generated token the model multiplies the last hidden state by the output matrix, which means reading all $|\mathcal{V}| \times d \times 2$ bytes from GPU memory (when decoding one sequence at a time, this step is limited by memory bandwidth, not arithmetic). Estimate that read time. The bandwidth is an **assumed** round number; use your GPU's spec sheet:

```bash
python -c "
bandwidth_gb_s = 1000  # assumed memory bandwidth, GB/s
d_model = 4096
for vocab in [32000, 128256, 256000, 500000]:
    matrix_bytes = vocab * d_model * 2  # fp16
    ms = matrix_bytes / (bandwidth_gb_s * 1e9) * 1e3
    print(f'Vocab {vocab:7,d} | output matrix {matrix_bytes / 1e9:5.2f} GB | read time per token {ms:5.2f} ms')
"
```

**Expected Output:**
```
Vocab  32,000 | output matrix  0.26 GB | read time per token  0.26 ms
Vocab 128,256 | output matrix  1.05 GB | read time per token  1.05 ms
Vocab 256,000 | output matrix  2.10 GB | read time per token  2.10 ms
Vocab 500,000 | output matrix  4.10 GB | read time per token  4.10 ms
```

The read time grows linearly with the vocabulary. Batching many requests amortizes it, because one read of the matrix serves every sequence in the batch.

---

## 7. Operational Validation Checkpoints

Confirm your vocabulary engineering judgment with these scenarios.

<details>
<summary><b>Checkpoint 1: Why does a 70B parameter model tolerate a 128k vocabulary better than a 1B model?</b></summary>

**Relative Parameter Proportions (computed from the configs):**
- **Llama 3 8B** (untied, $d=4096$): vocabulary $= 2 \times 128{,}256 \times 4096 = 1.05\text{B}$ parameters, 13.1% of 8.03B.
- **A 70B model** with $d=8192$ and the same vocabulary, untied: $2 \times 128{,}256 \times 8192 \approx 2.10\text{B}$ parameters, about 3.0% of 70B.
- **Llama 3.2 1B** ($d=2048$), even tied: $128{,}256 \times 2048 = 263\text{M}$ parameters, 21.3% of 1.24B.
The vocabulary scales with $d$; the rest of the model scales roughly with $d^2 \times$ layers, so the share falls as models grow. The benefit (shorter sequences) is the same either way.
</details>

<details>
<summary><b>Checkpoint 2: What is the "Tail Token Under-Training" problem in massive vocabularies?</b></summary>

**Rare tokens get few training updates:**
Word and subword frequencies are heavy-tailed (a few tokens are very common and most are rare), so the more entries a vocabulary has, the more of them appear rarely in the training text. An embedding row only learns from the positions where its token occurs, so a rarely seen token's vector can stay close to its random start. The paper "[Fishing for Magikarp](https://arxiv.org/abs/2405.05417)" (Land and Bartolo) defines these as "tokens present in the tokenizer vocabulary but that are nearly or entirely absent during model training", finds them across many models, and links them to unwanted behaviour (the best-known example is the glitch token `SolidGoldMagikarp`; Lesson 13 returns to it). This lesson gives no frequency figures because they depend on the corpus; measure token counts in yours.
</details>

<details>
<summary><b>Checkpoint 3: What is the primary operational tradeoff of Weight Tying?</b></summary>

**Efficiency vs Expressivity:**
- **Advantage:** Saves 50% of the vocabulary parameter budget and VRAM, which is critical for edge and mobile deployments.
- **Drawback:** Forces the **input space** (how a token is represented when read) and the **output space** (how a token is scored when predicted) to share one set of vectors. Keeping them separate gives the output projection freedom to specialize; whether that is worth the extra parameters depends on the model. Press and Wolf report that tying *lowered* perplexity on the language models they tested, so tying is not only a memory trade-off. Llama 3 8B does not tie; Llama 3.2 1B does.
</details>

---

## Further Reading & Sources

- [Using the Output Embedding to Improve Language Models (Press and Wolf)](https://arxiv.org/abs/1608.05859) - weight tying: a drop in perplexity and, for translation models, a model under half the original size.
- [Fishing for Magikarp: Automatically Detecting Under-trained Tokens in Large Language Models (Land and Bartolo)](https://arxiv.org/abs/2405.05417) - tokens in the vocabulary that training barely touched.
- [Llama 3.2 1B `config.json`](https://huggingface.co/unsloth/Llama-3.2-1B/raw/main/config.json) (a public mirror of the model's config: hidden 2048, 16 layers, vocabulary 128,256, `tie_word_embeddings` true) and [Llama 3 8B `config.json`](https://huggingface.co/unsloth/llama-3-8b/raw/main/config.json) (hidden 4096, 32 layers, `tie_word_embeddings` false) - the numbers the program uses.

---

## Next

Continue to **[09-special-tokens](../09-special-tokens/README.md)** to master the control tokens that orchestrate conversational turns, tool execution, and document boundaries.
