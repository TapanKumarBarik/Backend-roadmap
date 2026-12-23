# Module 15: Next-Token Prediction: From Logits to Probabilities

> **Prerequisites:** [Module 08: Vocabulary Size Tradeoffs](../08-vocabulary-size-tradeoffs/README.md), [Module 13: Tokenization Pitfalls and Failure Modes](../13-tokenization-pitfalls-and-failure-modes/README.md)  
> **Estimated Reading Time:** 25 minutes  
> **Target Audience:** AI Backend Engineers, LLM Serving Engineers, Machine Learning Platform Architects

> [!TIP]
> **The Golden Rule of Next-Token Prediction**  
> Logits are unnormalized relative affinities; Softmax transforms them into a valid probability simplex ($\sum P_i = 1$). In production systems, **naive softmax is a numerical landmine that overflows into `NaN`**. Always enforce the log-sum-exp max-subtraction stabilization trick ($z_i - \max(z)$), and monitor per-token **Shannon Entropy** ($H(P)$) to distinguish confident generations from high-risk hallucination states.

---

## 1. Visual Mental Models: The Unembedding & Softmax Pipeline

At the terminal layer of a decoder transformer, the final hidden state vector $h_t \in \mathbb{R}^{d_{\text{model}}}$ is projected across the entire vocabulary $V$ via the **unembedding matrix** (or language model head) $W_u \in \mathbb{R}^{d_{\text{model}} \times |V|}$:

$$\mathbf{z} = h_t W_u \in \mathbb{R}^{|V|}$$

Each scalar $z_i$ is an unconstrained real number called a **logit**. To transform raw logits into discrete probabilities, the engine applies the **Softmax** function:

$$P(w_i) = \frac{\exp(z_i)}{\sum_{j=1}^{|V|} \exp(z_j)}$$

```mermaid
sequenceDiagram
    autonumber
    participant Head as Unembedding (W_u)
    participant Kernel as Stable Softmax
    participant Mon as Entropy Gate

    Head->>Kernel: Logits [-14.2, 8.4, 18.9, ...] (illustrative values, V=128k)
    Note over Kernel: Log-Sum-Exp trick: z' = z - max(z)
    Kernel->>Mon: Probabilities exp(z') / sum(exp(z'))
    Note over Mon: Example thresholds you choose yourself:<br/>low H = confident, high H = flag for review
```

---

## 2. Numerical Stability: The Fatal Naive Softmax Overflow

In standard IEEE-754 floating-point arithmetic, `exp(z)` in single precision (FP32) overflows for $z$ above $\approx 88.7$, and in half precision (FP16) for $z$ above $\approx 11.1$ (the largest FP16 number is $65{,}504$ and $\ln 65{,}504 = 11.09$). Nothing bounds a model's logits to a safe range.

Evaluating naive $\exp(z_i)$ on a large logit yields $+\infty$, and $\frac{\infty}{\infty}$ is IEEE **`NaN` (Not a Number)**, which then poisons everything computed from the probabilities.

**Step 1: Naive Softmax (Crash Vector)**

```mermaid
flowchart TD
    N1["Logits: [1000.0, 1001.0, 999.0]"] --> N2["exp(1000.0) -> +inf (overflow, even in float64)"]
    N2 --> N4["+inf / +inf -> [NaN, NaN, NaN]"]
```

**Step 2: Numerically Stable Softmax (Max-Shift)**

```mermaid
flowchart TD
    S1["Logits: [1000, 1001, 999] -> Shift: z - 1001 = [-1, 0, -2]"] --> S4["exp(z') = [0.3679, 1.0, 0.1353] -> [0.2447, 0.6652, 0.0900]"]
```

### Mathematical Proof of Invariance
Subtracting an arbitrary scalar $c = \max(\mathbf{z})$ from all logits does not change the resulting probabilities:

$$\frac{\exp(z_i - c)}{\sum_j \exp(z_j - c)} = \frac{\exp(z_i) \cdot \exp(-c)}{\sum_j (\exp(z_j) \cdot \exp(-c))} = \frac{\exp(z_i) \cdot \exp(-c)}{\exp(-c) \sum_j \exp(z_j)} = \frac{\exp(z_i)}{\sum_j \exp(z_j)}$$

Because the maximum shifted value is $z_{\max} - z_{\max} = 0$, every exponentiated value is strictly bounded: $\exp(z'_i) \in (0, 1]$, so the exponentials cannot overflow (they can underflow to 0, which is harmless here).

---

## 3. Quantifying Model Confidence: Entropy & Perplexity

Examining the top-1 probability alone is misleading; a model choosing between two highly viable synonyms ($P_1 = 0.49, P_2 = 0.48$) is in a very different epistemic state than a model choosing across 50 equally vague options ($P_i \approx 0.02$).

```mermaid
flowchart TD
    D1["Sharp: P = [0.98, 0.01, 0.01] | H = 0.16 bits, PPL = 1.12 (Certain)"] --> D2["Bimodal: P = [0.49, 0.49, 0.02] | H = 1.12 bits, PPL = 2.18 (Binary)"]
    D2 --> D3["Flat: P = [0.01 x 100] | H = 6.64 bits, PPL = 100.0 (Confused)"]
```

### Metric Definitions
1. **Shannon Entropy ($H$):** Measures the uncertainty or "information content" of the probability vector in bits:
   $$H(P) = -\sum_{i=1}^{|V|} P(w_i) \log_2 P(w_i)$$
   - Minimum entropy is $0.0$ bits (total certainty: one token has probability $1.0$).
   - Maximum entropy for vocabulary $|V|$ is $\log_2(|V|)$ bits (complete uniform confusion).
2. **Perplexity ($\text{PPL}$):** The exponentiated entropy, representing the "effective branching factor" (number of equally likely candidate tokens):
   $$\text{PPL}(P) = 2^{H(P)}$$

### Distribution Comparison Grid

Computed by the Section 5 program for a vocabulary of 1,000 tokens in which one token has probability "Top-1" and the other 999 share the rest equally (so the entropy depends on that assumption, and a real distribution with a few runner-up candidates has lower entropy than these):

| Top-1 probability | Shannon entropy ($H$) | Perplexity ($\text{PPL}$) | Reading |
| :--- | ---: | ---: | :--- |
| $0.999$ | $0.02$ bits | $1.0$ | Near-total certainty |
| $0.85$ | $2.10$ bits | $4.3$ | One strong favourite |
| $0.48$ | $6.18$ bits | $72.5$ | Weak favourite, a long tail |
| $0.05$ | $9.75$ bits | $862.6$ | Almost flat: very uncertain |
| uniform, $1/|V|$ | $\log_2(|V|)$ bits | $|V|$ | Complete uncertainty |

---

## 4. Worked Example: A Softmax That Overflows in Half Precision

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** A serving team writes its own kernel for the final step and keeps the logits, the exponentials and the running sum in 16-bit floats to save memory. The kernel is the textbook formula, `exp(z_i) / sum(exp(z_j))`, with no max subtraction. In testing with short, simple prompts the logits stay small and everything passes.

**The arithmetic.**

- The largest finite 16-bit float is 65,504. $\ln(65{,}504) = 11.09$, so `exp(z)` overflows for any logit above about **11.1**.
- Nothing bounds logits to that range. Take a logit of 24.5 on one token: $\exp(24.5) \approx 4.4 \times 10^{10}$, about $6.7 \times 10^5$ times the 16-bit maximum.
- The overflowed value becomes `inf`, so the sum is `inf`, and `inf / inf` is `NaN`. Every probability for that position is `NaN`.
- The Section 5 program reproduces this with logits `[12, 13, 11]`: naive gives `[nan, nan, 0.0]`, stable gives `[0.2447, 0.6652, 0.09]`.

```mermaid
sequenceDiagram
    autonumber
    participant Model as Model (final layer)
    participant K as Softmax kernel (16-bit)
    participant S as Sampler

    Model->>K: logits with one value above 11.1
    Note over K: exp(z) exceeds 65,504 and becomes inf
    K->>K: sum is inf, inf / inf is NaN
    K-->>S: probabilities are all NaN
    Note over S: argmax or sampling over NaN is undefined: garbage output
```

### What Went Wrong, and the Fix

- **The flaw**: the formula was implemented as written, with no thought for the range of the number format. The textbook formula is correct on paper, not in finite precision.
- **The fix**:
  1. Subtract the maximum logit before exponentiating (Section 2), so every exponent is at most 0 and every `exp` is in (0, 1].
  2. Accumulate the sum in 32-bit floats even when the logits are 16-bit, then cast back.
  3. Test the kernel with adversarial logits (values in the hundreds or thousands) against a reference implementation; "works on simple prompts" does not exercise the overflow region.
---

## 5. Runnable Python Example

The program below uses only the standard library, so the Run button on it runs it in your browser. It emulates 16-bit and 32-bit overflow by comparing each exponential with the largest finite number of the format (65,504 for float16, about 3.4e38 for float32). The output shown was produced by running it.

### Python (`softmax_engine.py`)

```python
"""
softmax_engine.py
Naive vs stable softmax, including an emulation of 16-bit overflow, and entropy / perplexity of a few
distributions. Standard library only.
"""
import math

INF = float("inf")
# The largest finite number of each IEEE format: 'e' = float16, 'f' = float32, 'd' = float64 (Python's own float).
LARGEST = {"e": 65504.0, "f": 3.4028234663852886e38, "d": 1.7976931348623157e308}


def fits(fmt: str, x: float) -> bool:
    """True if x is representable in the format (anything larger would overflow to inf)."""
    return x <= LARGEST[fmt]


def exp_in(fmt: str, x: float) -> float:
    """exp(x) as it would come out of float16 ('e'), float32 ('f') or float64 ('d') arithmetic: inf when it does not fit."""
    value = math.exp(x) if x < 709 else INF
    return value if fits(fmt, value) else INF


def naive_softmax(logits, fmt: str):
    exps = [exp_in(fmt, z) for z in logits]
    total = sum(exps)
    return [e / total for e in exps]  # inf / inf is nan, finite / inf is 0.0, as in IEEE arithmetic


def stable_softmax(logits, fmt: str = "d"):
    peak = max(logits)  # subtract the maximum: every exponent is <= 0, so exp(...) is in (0, 1]
    exps = [exp_in(fmt, z - peak) for z in logits]
    total = sum(exps)
    return [e / total for e in exps]


def entropy_bits(p):
    return -sum(x * math.log2(x) for x in p if x > 0)


def one_hot_plus_uniform(top: float, vocab: int):
    """A distribution over `vocab` tokens: one token with probability `top`, the rest equal."""
    return [top] + [(1 - top) / (vocab - 1)] * (vocab - 1)


if __name__ == "__main__":
    print("=== 1. Where exp() stops fitting ===")
    print(f"ln(65504) = {math.log(65504):.2f}  -> exp(x) overflows float16 for x above this")
    print(f"ln(3.4e38) = {math.log(3.4028235e38):.2f} -> exp(x) overflows float32 for x above this")

    print("\n=== 2. Naive vs stable softmax ===")
    for fmt, label, logits in [("e", "float16", [12.0, 13.0, 11.0]),
                               ("f", "float32", [90.0, 91.0, 89.0]),
                               ("d", "float64", [1000.0, 1001.0, 999.0])]:
        print(f"{label}: logits {logits}")
        print(f"   naive : {[round(v, 4) for v in naive_softmax(logits, fmt)]}")
        print(f"   stable: {[round(v, 4) for v in stable_softmax(logits)]}")

    print("\n=== 3. Entropy and perplexity (vocabulary of 1,000 tokens, one favourite, the rest equal) ===")
    print(f"{'Top-1 probability':<18} | {'Entropy (bits)':>14} | {'Perplexity':>10}")
    for top in (0.999, 0.85, 0.48, 0.05):
        h = entropy_bits(one_hot_plus_uniform(top, 1000))
        print(f"{top:<18} | {h:>14.2f} | {2 ** h:>10.1f}")

    print("\n=== 4. The small examples ===")
    for name, p in [("Sharp   [0.98, 0.01, 0.01]", [0.98, 0.01, 0.01]),
                    ("Bimodal [0.49, 0.49, 0.02]", [0.49, 0.49, 0.02]),
                    ("Flat    [0.01] * 100", [0.01] * 100),
                    ("Two choices [0.5, 0.5]", [0.5, 0.5]),
                    ("Ten choices [0.1] * 10", [0.1] * 10)]:
        h = entropy_bits(p)
        print(f"{name:<28} H = {h:5.2f} bits   perplexity = {2 ** h:6.2f}")
```

**Output:**

```text
=== 1. Where exp() stops fitting ===
ln(65504) = 11.09  -> exp(x) overflows float16 for x above this
ln(3.4e38) = 88.72 -> exp(x) overflows float32 for x above this

=== 2. Naive vs stable softmax ===
float16: logits [12.0, 13.0, 11.0]
   naive : [nan, nan, 0.0]
   stable: [0.2447, 0.6652, 0.09]
float32: logits [90.0, 91.0, 89.0]
   naive : [nan, nan, nan]
   stable: [0.2447, 0.6652, 0.09]
float64: logits [1000.0, 1001.0, 999.0]
   naive : [nan, nan, nan]
   stable: [0.2447, 0.6652, 0.09]

=== 3. Entropy and perplexity (vocabulary of 1,000 tokens, one favourite, the rest equal) ===
Top-1 probability  | Entropy (bits) | Perplexity
0.999              |           0.02 |        1.0
0.85               |           2.10 |        4.3
0.48               |           6.18 |       72.5
0.05               |           9.75 |      862.6

=== 4. The small examples ===
Sharp   [0.98, 0.01, 0.01]   H =  0.16 bits   perplexity =   1.12
Bimodal [0.49, 0.49, 0.02]   H =  1.12 bits   perplexity =   2.18
Flat    [0.01] * 100         H =  6.64 bits   perplexity = 100.00
Two choices [0.5, 0.5]       H =  1.00 bits   perplexity =   2.00
Ten choices [0.1] * 10       H =  3.32 bits   perplexity =  10.00
```

## 6. Practical Hands-On Verification Workflows

### Verification 1: Inspecting Top-Logprobs via an API

Some hosted APIs return log-probabilities of the chosen and runner-up tokens. This needs an API key and a model that supports log-probabilities (check your provider's API reference; not every model does). It was **not run** for this lesson. Set `OPENAI_MODEL` to a model you have access to:

```bash
curl -s https://api.openai.com/v1/chat/completions \
  -H "Authorization: Bearer $OPENAI_API_KEY" \
  -H "Content-Type: application/json" \
  -d "{\"model\": \"$OPENAI_MODEL\", \"messages\": [{\"role\": \"user\", \"content\": \"The capital of France is\"}], \"max_tokens\": 1, \"logprobs\": true, \"top_logprobs\": 5}" | jq '.choices[0].logprobs.content[0].top_logprobs'
```

The reply is a list of `{token, logprob, bytes}` objects. A log-probability is the natural logarithm of a probability, so $P = e^{\text{logprob}}$; a logprob near $0$ means near-certainty, and the entropy over the listed candidates is a lower bound on the true entropy (the unlisted tokens carry the rest of the mass).

### Verification 2: Reproducing Naive Softmax Overflow in CLI

```bash
python -c "
import numpy as np
z = np.array([1000.0, 1001.0])
print('Naive:', np.exp(z) / np.sum(np.exp(z)))
z_safe = z - np.max(z)
print('Stable:', np.exp(z_safe) / np.sum(np.exp(z_safe)))
"
```

**Expected Output** (NumPy also prints a `RuntimeWarning` about overflow on the error stream):
```
Naive: [nan nan]
Stable: [0.26894142 0.73105858]
```

---

## Going deeper: logits have no zero, and a loss is a log-softmax

Sections 2 and 3 use the softmax to get probabilities and entropy. Two more things happen to the same numbers, and both are done by hand below before the lab repeats them in code.

**1. A logit has no meaning on its own, only differences do.** Take the logits $[2.0, 1.0, 0.1]$. The stable softmax subtracts the maximum, 2.0, to get $[0, -1, -1.9]$; the exponentials are $[1.0, 0.3679, 0.1496]$, their sum is $1.5174$, and the probabilities are $[0.659, 0.2424, 0.0986]$. Now add 500 to every logit. The maximum becomes 502.0 and the shifted values are the same $[0, -1, -1.9]$, so the answer is identical: the proof in Section 2 says the same thing in symbols. A logit of 24.5 is not "large" or "small" by itself; it is large only next to the model's other logits. The overflow in Section 4 is a fact about the number format, not about how confident the model is.

**2. The training loss is the negative log of the softmax, and it must not be computed as `log(softmax(z))`.** Training a language model means pushing up the probability of the token that really came next. The loss at one position is $-\ln P(\text{true token})$, called the cross-entropy (or negative log-likelihood) loss, and it is a log-softmax:

$$\ln P_i = z_i - \operatorname{LSE}(\mathbf{z}), \qquad \operatorname{LSE}(\mathbf{z}) = z_{\max} + \ln \sum_j \exp(z_j - z_{\max})$$

The maximum is pulled out of the sum for the same reason as in Section 2. Computing `log(exp(z_i) / sum)` instead fails when the true token is far below the favourite: with logits $[0, -800, -1000]$ the exponential of $-800$ underflows to exactly 0.0 in 64-bit floats, and the log of 0 is an error. The stable form returns $-800$ for it, which is the true answer: a model that gave that token odds of $e^{-800}$ should pay a loss of 800 nats.

**The score of a text.** Average the position losses over the tokens of a text and exponentiate: $\text{PPL}_{\text{text}} = \exp\bigl(\tfrac{1}{n}\sum_t -\ln P_t(\text{true token})\bigr)$. It is not the same thing as the PPL of Section 3. That one is $2^{H(P)}$ of the model's *own* distribution at one position: how many options it is torn between. The text perplexity compares the model with what was actually written: a model can be certain (PPL near 1 at a position) and still pay a large loss there, if the token that really came next is not the one it was certain about.

**An honest limit.** Perplexity is per token, so it depends on the tokenizer. The same text cut into fewer tokens has fewer positions to share the same total cost, so each token costs more bits and the perplexity is higher, although nothing about the model got worse. Compare models across different tokenizers in bits per byte of text instead (lab Step 4).

---

## Hands-on lab: shift the logits, take a log without a crash, and score a sentence

**Goal.** By the end you will have shown that shifting all logits changes nothing, computed a log-probability that the textbook formula cannot, turned a sentence's per-token probabilities into a loss and a perplexity, and seen why that perplexity cannot be compared across tokenizers.

**Setup.** Steps 1 to 3 are standard-library Python (Run button). Step 4 needs `pip install tiktoken` (version 0.14.0 produced the output).

### Step 1: Softmax by hand, then shift the logits

```python
```python
import math

logits = [2.0, 1.0, 0.1]


def softmax_trace(z):
    peak = max(z)
    shifted = [x - peak for x in z]
    exps = [math.exp(x) for x in shifted]
    total = sum(exps)
    probs = [e / total for e in exps]
    return shifted, exps, total, probs


for offset in (0, 500, -500):
    z = [x + offset for x in logits]
    shifted, exps, total, probs = softmax_trace(z)
    print(f"logits {[round(x, 1) for x in z]}")
    print(f"  shifted {[round(x, 1) for x in shifted]}")
    print(f"  exp     {[round(e, 4) for e in exps]}   sum {total:.4f}")
    print(f"  probs   {[round(p, 4) for p in probs]}")
```
```

**Output:**

```text
logits [2.0, 1.0, 0.1]
  shifted [0.0, -1.0, -1.9]
  exp     [1.0, 0.3679, 0.1496]   sum 1.5174
  probs   [0.659, 0.2424, 0.0986]
logits [502.0, 501.0, 500.1]
  shifted [0.0, -1.0, -1.9]
  exp     [1.0, 0.3679, 0.1496]   sum 1.5174
  probs   [0.659, 0.2424, 0.0986]
logits [-498.0, -499.0, -499.9]
  shifted [0.0, -1.0, -1.9]
  exp     [1.0, 0.3679, 0.1496]   sum 1.5174
  probs   [0.659, 0.2424, 0.0986]
```

The three blocks have different logits and identical shifted values, exponentials and probabilities. After the shift, nothing remembers where the logits started.

### Step 2: A log-softmax that survives

```python
import math


def log_softmax_naive(z):
    """log(softmax(z)) the way the formula reads: exponentiate, divide, take the log."""
    exps = [math.exp(x) for x in z]
    total = sum(exps)
    return [math.log(e / total) for e in exps]


def log_softmax_stable(z):
    """z_i - logsumexp(z), with the maximum pulled out of the sum."""
    peak = max(z)
    lse = peak + math.log(sum(math.exp(x - peak) for x in z))
    return [x - lse for x in z]


for z in ([2.0, 1.0, 0.1], [0.0, -800.0, -1000.0]):
    print("logits", z)
    try:
        print("  naive :", [round(v, 4) for v in log_softmax_naive(z)])
    except ValueError as error:
        print("  naive : ValueError:", error)
    print("  stable:", [round(v, 4) for v in log_softmax_stable(z)])
    print("  check : sum of exp(stable) =", round(sum(math.exp(v) for v in log_softmax_stable(z)), 6))
```

**Output:**

```text
logits [2.0, 1.0, 0.1]
  naive : [-0.417, -1.417, -2.317]
  stable: [-0.417, -1.417, -2.317]
  check : sum of exp(stable) = 1.0
logits [0.0, -800.0, -1000.0]
  naive : ValueError: math domain error
  stable: [0.0, -800.0, -1000.0]
  check : sum of exp(stable) = 1.0
```

For ordinary logits the two agree. For `[0.0, -800.0, -1000.0]` the naive version raises `ValueError: math domain error` (the exponential of $-800$ is 0.0, and the log of 0 is undefined), while the stable one returns $-800$ and $-1000$ exactly. The last line checks that the stable log-probabilities still exponentiate to a total of 1.

### Step 3: Score a sentence

Four positions of the text `the cat sat .` over a five-token vocabulary. The logits are made up for the exercise; what matters is the arithmetic from logits to a loss.

```python
import math

VOCAB = ["the", "cat", "sat", "mat", "."]
# Made-up logits for four positions; each row is the model's score for every token of VOCAB.
LOGITS = [
    [3.0, 0.5, 0.2, 0.1, -1.0],     # after the start: the model expects "the"
    [0.0, 2.5, 0.3, 1.0, -0.5],     # after "the": "cat" is the favourite, "mat" the runner-up
    [0.1, 0.0, 1.8, 0.2, 1.5],      # after "the cat": "sat" or "."
    [0.2, 0.1, 0.0, 0.3, 2.2],      # after "the cat sat": "."
]
TRUE_NEXT = ["the", "cat", "sat", "."]      # what the text actually says


def log_softmax(z):
    peak = max(z)
    lse = peak + math.log(sum(math.exp(x - peak) for x in z))
    return [x - lse for x in z]


nll = []
for pos, (row, word) in enumerate(zip(LOGITS, TRUE_NEXT)):
    logp = log_softmax(row)[VOCAB.index(word)]
    nll.append(-logp)
    print(f"position {pos}: P({word!r}) = {math.exp(logp):.4f}   loss = -ln P = {-logp:.4f} nats")

mean = sum(nll) / len(nll)
print(f"mean loss per token : {mean:.4f} nats = {mean / math.log(2):.4f} bits")
print(f"perplexity of the text : exp(mean loss) = {math.exp(mean):.3f}")
print(f"a model that guesses uniformly over {len(VOCAB)} tokens has perplexity {len(VOCAB)}")
```

**Output:**

```text
position 0: P('the') = 0.8222   loss = -ln P = 0.1958 nats
position 1: P('cat') = 0.6822   loss = -ln P = 0.3824 nats
position 2: P('sat') = 0.4365   loss = -ln P = 0.8289 nats
position 3: P('.') = 0.6587   loss = -ln P = 0.4175 nats
mean loss per token : 0.4561 nats = 0.6581 bits
perplexity of the text : exp(mean loss) = 1.578
a model that guesses uniformly over 5 tokens has perplexity 5
```

The position that surprised the model most is position 2 (`sat`, probability 0.4365, loss 0.8289 nats): the model thought `.` was almost as likely (logit 1.5 against 1.8). The mean loss is 0.4561 nats, which is 0.6581 bits, and $\exp(0.4561) = 1.578$: on this sentence the model behaves as if it were choosing between about 1.6 options per token. The uniform guess over five tokens would score 5.

### Change one thing and predict

In Step 3, change the second true word from `cat` to `mat` (the runner-up at that position, logit 1.0 against 2.5). **Before you run it**, predict whether the mean loss will roughly double, stay the same, or fall, and what the perplexity will be about.

<details>
<summary>Answer</summary>

```text
position 0: P('the') = 0.8222   loss = -ln P = 0.1958 nats
position 1: P('mat') = 0.1522   loss = -ln P = 1.8824 nats
position 2: P('sat') = 0.4365   loss = -ln P = 0.8289 nats
position 3: P('.') = 0.6587   loss = -ln P = 0.4175 nats
mean loss per token : 0.8311 nats = 1.1991 bits
perplexity of the text : exp(mean loss) = 2.296
a model that guesses uniformly over 5 tokens has perplexity 5
```

The probability at position 1 falls from 0.6822 to 0.1522, so the loss there rises from 0.3824 to 1.8824 nats. One surprised position of four moves the mean from 0.4561 to 0.8311 and the perplexity from 1.578 to 2.296. A text score is an average, so a single wrong guess is visible in it, but it is diluted by the positions that went well.
</details>

### Step 4: The same sentence under three tokenizers

Assume the model pays 120 bits for the whole sentence whichever tokenizer cut it (an assumption made for the arithmetic, not a measurement). The program divides that total by the number of tokens and by the number of bytes.

```python
import tiktoken

text = ("Perplexity is computed per token, so the same text has a different token count under a "
        "different tokenizer. Version 2.0.1 was released on 14 March 2025 with 1,250 changes.")
TOTAL_BITS = 120.0     # ASSUMPTION for the arithmetic: two models pay the same total price for this text

n_bytes = len(text.encode("utf-8"))
print(f"{'tokenizer':<12} {'tokens':>6} {'bits/token':>10} {'perplexity':>10} {'bits/byte':>10}")
for name in ("gpt2", "cl100k_base", "o200k_base"):
    n = len(tiktoken.get_encoding(name).encode(text))
    per_token = TOTAL_BITS / n
    print(f"{name:<12} {n:>6} {per_token:>10.3f} {2 ** per_token:>10.2f} {TOTAL_BITS / n_bytes:>10.3f}")
print("text:", n_bytes, "bytes")
```

**Output:**

```text
tokenizer    tokens bits/token perplexity  bits/byte
gpt2             41      2.927       7.60      0.702
cl100k_base      45      2.667       6.35      0.702
o200k_base       45      2.667       6.35      0.702
text: 171 bytes
```

The 171-byte sentence is 41 tokens under `gpt2` and 45 under `cl100k_base` and `o200k_base`, so with the same 120 bits the per-token perplexity is 7.60 for the first and 6.35 for the other two, while bits per byte is 0.702 for all. The cuts differ in two places that you can print with `enc.decode([i])` for each ID. `gpt2` has single tokens for `' 14'`, `' 2'` and `' 2025'`, where `cl100k_base` writes the space as its own token and cuts digit runs into groups of at most three (`'202'`, `'5'`, Lesson 13). In the other direction `cl100k_base` has `' tokenizer'` as one token where `gpt2` uses `' token'` plus `'izer'`. Neither tokenizer is "better" here: they cut the same bytes differently, and a per-token score inherits the cut. That is the reason to compare models in bits per byte.

### Stretch

Take the 1,000-token distribution from the Section 5 program with a top-1 probability of 0.48 (entropy 6.18 bits). A provider's `top_logprobs` lists only the 5 most likely tokens. Compute the sum of $-p \log_2 p$ over only those five, and compare it with 6.18 bits. How large is the gap, and why can the listed-token sum never be larger than the true entropy? No solution is given.

### What you should have noticed

A logit is a score with an arbitrary zero, a probability is what is left after the shift, and a loss is the log of that probability computed in one stable step. Everything the model is trained on and everything a monitor reads (entropy, perplexity, loss) comes from those same few numbers, and each of them has a way to look better or worse for reasons that have nothing to do with the model: a number format, an unstable formula, a different tokenizer.

---

## 7. Operational Validation Checkpoints

### Scenario 1: The Misleading High-Confidence Hallucination
<details>
<summary><strong>Question:</strong> An observability agent monitors an LLM answering medical questions. It flags responses whenever per-token Shannon entropy exceeds 2.0 bits. The model generates a completely fabricated drug dosage ("Administer 5000mg"), but the entropy at that token is 0.05 bits. Why did the entropy check fail to catch this hallucination?</summary>

**Answer:**
Shannon entropy measures the **concentration of the model's internal probability distribution**, NOT factual truth or grounding in external reality. 

If the model memorized a toxic or incorrect correlation during pre-training, it can assign 99% probability to the wrong token. In this state, entropy is near zero ($0.05$ bits), meaning the model is **confidently wrong**. 

Entropy is an effective filter for epistemic ambiguity and under-trained edge cases, but factual grounding requires external verification (retrieval grounding, RAG citation checks, or evaluator models).
</details>

### Scenario 2: Numerical Instability in FP16 Mixed-Precision Serving
<details>
<summary><strong>Question:</strong> During inference serving on an NVIDIA T4 (FP16), an engineer notices that temperature scaling with <code>T = 0.05</code> causes generated text to immediately become <code>NaN</code>, whereas <code>T = 1.0</code> works fine. What mathematical operation caused this?</summary>

**Answer:**
Temperature scaling divides raw logits by temperature before passing them to Softmax:
$$z_i' = \frac{z_i}{T}$$

When $T = 0.05$, this is equivalent to multiplying all logits by $\frac{1}{0.05} = 20\times$. 

A standard logit of $+50.0$ escalates to $+1,000.0$. If the softmax implementation evaluates $\exp(1000.0)$ in half-precision (FP16), the value immediately exceeds $65,504$ (the FP16 limit) and overflows to $+inf$, producing `NaN` upon normalization. 

The fix is enforcing the max-subtraction stabilization trick ($z' - \max(z')$) and computing the exponent sum in FP32 accumulators before downcasting.
</details>

### Scenario 3: Bimodal vs. Diffuse Token Ambiguity
<details>
<summary><strong>Question:</strong> Compare two token positions during code generation: Position A has top candidates <code>[';', '\n']</code> with probabilities <code>[0.5, 0.5]</code>. Position B has 10 variable name candidates with probability <code>0.10</code> each. Which position has higher entropy, and how should a speculative decoding engine handle each?</summary>

**Answer:**
- **Position A:** $H = -2 \times (0.5 \times \log_2(0.5)) = 1.00\text{ bits}$. This is a **bimodal branch** (binary choice between semicolons and newlines).
- **Position B:** $H = -10 \times (0.10 \times \log_2(0.10)) \approx 3.32\text{ bits}$. This is a **diffuse distribution** (10 equally plausible choices).

Position B has higher entropy ($3.32\text{ bits}$ vs $1.00\text{ bit}$); the Section 5 program prints both. 

For speculative decoding:
- At **Position A**, two candidates cover all of the probability mass, so a draft can afford to consider both branches.
- At **Position B**, ten candidates share it equally, so any single guess is right only 10% of the time and a wide draft tree grows quickly. (This is reasoning about the numbers, not a measurement of any particular engine.)
</details>

---

## Key takeaways

- **Does a single logit mean anything on its own?** No: adding 500 to `[2.0, 1.0, 0.1]` left the probabilities at `[0.659, 0.2424, 0.0986]`, so only the differences between logits matter.
- **Why is the max-subtracted softmax safe?** Every exponent becomes at most 0, so every exponential lies in (0, 1]; in 16-bit floats `exp` overflows above ln 65,504 = 11.09, and the naive softmax of `[12, 13, 11]` gave `[nan, nan, 0.0]`.
- **How do you take the log of a softmax without a crash?** Subtract the log-sum-exp, $z_i - \operatorname{LSE}(\mathbf{z})$: for logits `[0, -800, -1000]` the naive `log(softmax)` raised a math domain error and the stable form returned exactly -800 and -1000.
- **What is the training loss at one position?** The negative log of the probability given to the true next token: in the lab 0.1958, 0.3824, 0.8289 and 0.4175 nats, a mean of 0.4561 and a text perplexity of exp(0.4561) = 1.578.
- **How much does one surprised position cost?** Swapping the true word at position 1 from `cat` (probability 0.6822) to `mat` (0.1522) raised the loss there from 0.3824 to 1.8824 nats and the perplexity of the four-token text from 1.578 to 2.296.
- **Why can perplexity not be compared across tokenizers?** It is per token: with an assumed 120 bits for one 171-byte sentence, 41 tokens gave 7.60 and 45 tokens gave 6.35, while bits per byte stayed 0.702.

## Glossary: terms in one line

- **logit**: the raw, unnormalized score the model gives a token; only differences between logits matter.
- **softmax**: the function that turns logits into probabilities that add up to 1, $P_i = e^{z_i} / \sum_j e^{z_j}$.
- **log-sum-exp (LSE)**: $z_{\max} + \ln \sum_j e^{z_j - z_{\max}}$, the stable way to get the log of the softmax denominator.
- **cross-entropy loss**: the negative log of the probability the model gave the true next token, averaged over positions.
- **perplexity**: the exponential of the mean loss on a text, or $2^H$ for one distribution; roughly how many equally likely options the model is torn between.
- **bits per byte**: the total cost of a text in bits divided by its length in bytes, a score that does not depend on how the text was tokenized.

---

## Further Reading & Sources

- [IEEE 754 half precision on Wikipedia](https://en.wikipedia.org/wiki/Half-precision_floating-point_format) - the 65,504 maximum.
- [NumPy `exp` documentation](https://numpy.org/doc/stable/reference/generated/numpy.exp.html) - overflow behaviour.

---

## 8. Summary & Next Steps

Next-token prediction transforms high-dimensional latent activations into discrete probabilistic choices. Remember:
- Softmax maps unbounded real logits onto a normalized probability distribution.
- Naive softmax overflows on large logits; always apply the $z_i - \max(z)$ stabilization trick.
- Shannon entropy and perplexity measure how concentrated the distribution is, not whether the answer is true.
- Low-temperature scaling amplifies logit magnitudes, increasing numerical overflow risk in FP16/BF16.

Continue to [Module 16: Sampling Strategies: Greedy, Temperature, Top-k, Top-p](../16-sampling-strategies-greedy-temperature-top-k-top-p/README.md) to master decoding hyperparameter tuning, repetition penalties, and min-p sampling algorithms.
