# Module 16: Sampling Strategies: Greedy, Temperature, Top-k, Top-p

> **Prerequisites:** [Module 15: Next-Token Prediction: From Logits to Probabilities](../15-next-token-prediction-from-logits-to-probabilities/README.md)  
> **Estimated Reading Time:** 25 minutes  
> **Target Audience:** AI Backend Engineers, LLM Decoding Specialists, Prompt System Designers

> [!TIP]
> **The Golden Rule of Decoding & Sampling**  
> Decoding strategies trade determinism against variety. Greedy decoding ($T=0$) always takes the most likely token: reproducible, but it can fall into repetition loops (Section 4). Top-k keeps a fixed number of tokens whatever the model's confidence; top-p keeps the smallest set whose probability adds up to $p$; min-p ($P \ge \text{ratio} \cdot P_{\max}$) keeps tokens relative to the top token. **The order of the steps matters for top-p and min-p, but not for top-k** (Section 5 proves it). Check the order your engine uses.

---

## 1. Visual Mental Models: The Token Selection Pipeline

During each autoregressive forward pass, the model emits raw logits over the entire vocabulary. Transforming these unbounded scores into a single next token requires a multi-stage filtering and sampling pipeline:

```mermaid
sequenceDiagram
    autonumber
    participant Eng as Logits & Penalty
    participant Filter as Temp & Truncation
    participant Out as Softmax & RNG

    Eng->>Filter: Penalized logits (repetition, frequency, presence)
    Note over Filter: Scale z'_i = z_i / T, apply Min-P / Top-P / Top-K
    Filter->>Out: Softmax on surviving candidates (sum=1.0)
    Note over Out: Categorical random draw -> Next Token ID
```

---

## 2. Taxonomy of Decoding Hyperparameters

How much randomness you want depends on the task: exact formats (SQL, JSON) favour low randomness, open-ended writing tolerates more. The values below are **common starting points to test on your own task, not rules**:

```mermaid
flowchart TD
    Task["Decoding strategy by task (starting points)"] --> S1["Exact formats: low or zero temperature<br/>Tool calls: low temperature"]
    S1 --> S3["Open-ended writing: higher temperature with a truncation rule (top-p or min-p)<br/>Always evaluate on your own prompts"]
```

---

### Comparative Decoding Strategy Matrix

| Strategy | Formula / Rule | Adapts to the model's confidence? | Notes |
| :--- | :--- | :--- | :--- |
| **Greedy ($T=0$)** | $\text{argmax}_i(z_i)$ | No (single top token) | Deterministic; can loop (Section 4). vLLM: temperature 0 "means greedy sampling" |
| **Temperature ($T$)** | $z_i' = z_i / T$ | Reshapes the whole curve | Lower $T$ sharpens, higher $T$ flattens; does not remove tail tokens by itself |
| **Top-k** | Keep the $k$ most likely | No: always $k$ tokens | Keeps the same count when the model is sure (junk survives) or unsure (good tokens dropped) |
| **Top-p (nucleus)** | Smallest set with $\sum P_i \ge p$ | Yes | Proposed by Holtzman et al. (2019) |
| **Min-p** | Keep $P_i \ge \text{ratio} \cdot P_{\max}$ | Yes, scaled to the top token | Nguyen et al. report gains at high temperature (see Section 3) |
| **Beam search** | Track $B$ best partial sequences | Searches over sequences | A search method, not sampling; common in translation |

A column of "repetition risk" and "recommended task" ratings is deliberately left out: those depend on the model and the task, and this lesson has no measurement to support a rating.

---

## 3. Deep Dive: Top-p, Min-p, and What Each Keeps

Top-p keeps tokens until their *cumulative* probability reaches $p$. When the distribution is flat, that can mean many tokens, including very unlikely ones near the end of the list. Min-p instead compares each token with the *top* token: it keeps $P_i \ge \text{ratio} \cdot P_{\max}$.

**A worked example.** Suppose the top token has $P_{\max} = 0.40$ and the second 0.20. With min-p ratio 0.10, the threshold is $0.10 \times 0.40 = 0.04$, so every token below 0.04 is dropped, however many there are. Top-p with $p = 0.95$ must keep adding tokens until the running total reaches 0.95, and if the remaining probability is spread thinly over thousands of tokens, a large part of them can end up inside the set. (The $0.40$ and $0.20$ are assumptions chosen to make the arithmetic easy.)

The min-p paper ([Nguyen et al., *Turning Up the Heat*, ICLR 2025](https://arxiv.org/abs/2407.01082)) reports that min-p "improves both quality and diversity" for models from 1B to 123B parameters with the largest benefit at higher temperatures. Those are the authors' reported results; if you adopt min-p, check it on your own task.

### Measured on two toy distributions

The Section 5 program applies each rule to two distributions built from made-up logits: a **confident** one (peak probability 0.9863) and an **uncertain** one (peak 0.1505), 10 tokens each:

| Rule | Confident: tokens kept | Uncertain: tokens kept | What it shows |
| :--- | :--- | :--- | :--- |
| **Top-k ($k=3$)** | 3 | 3 | Same count in both cases: keeps two unlikely tokens when the model is sure, and drops seven plausible ones when it is not |
| **Top-p ($p=0.90$)** | 1 | 9 | Adapts |
| **Min-p (ratio $0.10$)** | 1 | 10 | Adapts |

With only 10 tokens the top-p / min-p difference is small; it is the long tail of a 100,000-token vocabulary where the two rules can differ a lot.

---

## 4. Worked Example: Greedy Decoding Walks Into a Loop

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** A feature asks a model to produce text and, wanting reproducible output, sets `temperature` to 0, which in vLLM's documentation "means greedy sampling", and `max_tokens` to 4,096 with no repetition penalty and no stop sequence. A real model's behaviour depends on the model, so the example uses a **toy**: a table of next-word probabilities that depends only on the current word. It is deliberately simple, so you can see the mechanism in full.

**What the Section 5 program shows.** In the toy table, `delay.` leads back to `I` with probability 0.8. Greedy decoding always takes the most likely word, so it takes that edge every time:

```text
greedy : I apologize for the delay. I apologize for the delay. I apologize for the
sampled: I apologize for the issue. Thanks.
```

The greedy path is a cycle and nothing in the procedure can leave it. Sampling usually takes the 0.4 branch or the 0.2 exit on some pass, so it ends. Real language models are not bigram tables, but they do condition on their own output, and repeated text in the context can make repeating the most likely continuation; Holtzman et al. ([*The Curious Case of Neural Text Degeneration*](https://arxiv.org/abs/1904.09751)) describe that maximization-based decoding yields text that is "bland and strangely repetitive".

**The cost of a loop.** If a request that should end after 200 tokens runs to `max_tokens` = 4,096, it generates $4096 / 200 = 20.5$ times as many tokens, so it occupies a worker, a slot in the KV cache (Lesson 11) and a share of the bill for about 20 times as long as intended. Many such requests at once exhaust the workers.

```mermaid
sequenceDiagram
    autonumber
    participant Client as Client
    participant Worker as Inference worker
    participant Dec as Greedy decoder

    Client->>Worker: request, temperature 0, max_tokens 4096
    Worker->>Dec: step 1 ... n
    Note over Dec: Highest-probability next token returns to an earlier phrase
    Dec-->>Worker: same phrase again and again until max_tokens
    Worker-->>Client: very long, repetitive reply
```

### What Went Wrong, and the Fix

- **The flaw**: no guard against runaway output. Determinism and quality are different goals; `temperature` 0 gives the first and no guarantee of the second.
- **The fixes**, all of which you can test on your own model:
  1. Set a `max_tokens` close to what the task needs, and add stop sequences for the format's natural end.
  2. Consider a repetition control (vLLM documents `repetition_penalty`, with values above 1 encouraging new tokens, and `frequency_penalty`/`presence_penalty`) or a small non-zero temperature with min-p.
  3. Watch for the pattern: a monitor that aborts a request when the same token or n-gram repeats many times in a row.
---

## 5. Runnable Python Example

The program below uses only the standard library, so the Run button on it runs it in your browser. The output shown was produced by running it.

### Python (`sampling_benchmarks.py`)

```python
"""
sampling_benchmarks.py
Greedy, temperature, top-k, top-p and min-p on small distributions; why the ORDER of temperature
and truncation matters for top-p and min-p but not for top-k; and a toy model that shows a greedy loop.
Standard library only.
"""
import math
import random


def softmax(logits, temperature=1.0):
    scaled = [z / temperature for z in logits]
    peak = max(scaled)
    exps = [math.exp(z - peak) for z in scaled]
    total = sum(exps)
    return [e / total for e in exps]


def renormalize(probs, keep):
    kept = [p if i in keep else 0.0 for i, p in enumerate(probs)]
    total = sum(kept)
    return [p / total for p in kept]


def top_k_set(probs, k):
    return set(sorted(range(len(probs)), key=lambda i: -probs[i])[:k])


def top_p_set(probs, p):
    keep, mass = set(), 0.0
    for i in sorted(range(len(probs)), key=lambda i: -probs[i]):
        keep.add(i)
        mass += probs[i]
        if mass >= p:
            break
    return keep


def min_p_set(probs, ratio):
    threshold = ratio * max(probs)
    return {i for i, p in enumerate(probs) if p >= threshold}


def adaptivity():
    print("=== 1. How many tokens survive? (top-k=3, top-p=0.90, min-p=0.10) ===")
    confident = softmax([8.0, 3.0, 2.5, 1.0, 0.5, 0.2, 0.1, 0.05, 0.0, -1.0])
    uncertain = softmax([2.0, 1.9, 1.8, 1.7, 1.6, 1.5, 1.4, 1.3, 1.2, 1.1])
    print(f"Peak probability: confident {max(confident):.4f}, uncertain {max(uncertain):.4f}")
    for name, rule in [("top-k (k=3)", lambda p: top_k_set(p, 3)),
                       ("top-p (p=0.90)", lambda p: top_p_set(p, 0.90)),
                       ("min-p (ratio=0.10)", lambda p: min_p_set(p, 0.10))]:
        print(f"  {name:<20} confident keeps {len(rule(confident)):>2}   uncertain keeps {len(rule(uncertain)):>2}")


def order_of_operations():
    print("\n=== 2. Does the order of temperature and truncation matter? ===")
    logits = [6.0, 4.0, 2.0, 1.0, 0.5]
    T = 2.0

    def final_probs(order, rule):
        if order == "temperature first":
            probs = softmax(logits, T)
            return renormalize(probs, rule(probs))
        probs = softmax(logits)                      # truncate on the T=1 distribution ...
        keep = rule(probs)
        survivors = [logits[i] if i in keep else -1e9 for i in range(len(logits))]
        return softmax(survivors, T)                 # ... then apply temperature to the survivors

    for name, rule in [("top-k (k=2)", lambda p: top_k_set(p, 2)),
                       ("top-p (p=0.90)", lambda p: top_p_set(p, 0.90)),
                       ("min-p (ratio=0.30)", lambda p: min_p_set(p, 0.30))]:
        a, b = final_probs("temperature first", rule), final_probs("truncate first", rule)
        kept_a = sum(1 for x in a if x > 0)
        kept_b = sum(1 for x in b if x > 1e-9)
        same = all(abs(x - y) < 1e-9 for x, y in zip(a, b))
        print(f"  {name:<20} kept {kept_a} vs {kept_b} tokens   identical result: {same}")
    print(f"  (logits {logits}, temperature {T})")


def greedy_loop():
    print("\n=== 3. A toy model where greedy decoding loops ===")
    # next-token probabilities that depend only on the current token (a bigram table)
    table = {
        "I": {"apologize": 0.7, "understand": 0.3},
        "apologize": {"for": 1.0},
        "for": {"the": 1.0},
        "the": {"delay.": 0.6, "issue.": 0.4},
        "delay.": {"I": 0.8, "Thanks.": 0.2},
        "issue.": {"Thanks.": 1.0},
        "understand": {"the": 1.0},
        "Thanks.": {},
    }

    def generate(pick, steps=14):
        out = ["I"]
        while len(out) < steps and table[out[-1]]:
            out.append(pick(table[out[-1]]))
        return " ".join(out)

    greedy = lambda dist: max(dist, key=dist.get)
    rng = random.Random(3)
    sampled = lambda dist: rng.choices(list(dist), weights=list(dist.values()))[0]
    print("  greedy :", generate(greedy))
    print("  sampled:", generate(sampled))


if __name__ == "__main__":
    adaptivity()
    order_of_operations()
    greedy_loop()
```

**Output:**

```text
=== 1. How many tokens survive? (top-k=3, top-p=0.90, min-p=0.10) ===
Peak probability: confident 0.9863, uncertain 0.1505
  top-k (k=3)          confident keeps  3   uncertain keeps  3
  top-p (p=0.90)       confident keeps  1   uncertain keeps  9
  min-p (ratio=0.10)   confident keeps  1   uncertain keeps 10

=== 2. Does the order of temperature and truncation matter? ===
  top-k (k=2)          kept 2 vs 2 tokens   identical result: True
  top-p (p=0.90)       kept 3 vs 2 tokens   identical result: False
  min-p (ratio=0.30)   kept 2 vs 1 tokens   identical result: False
  (logits [6.0, 4.0, 2.0, 1.0, 0.5], temperature 2.0)

=== 3. A toy model where greedy decoding loops ===
  greedy : I apologize for the delay. I apologize for the delay. I apologize for the
  sampled: I apologize for the issue. Thanks.
```

Part 2 is the important correction to a common claim: top-k gives an identical result in either order (temperature does not change the ranking), but top-p and min-p do not, because the temperature changes the probabilities they compare against their thresholds. The framework order is a convention you should know: in Hugging Face `transformers` 5.27.1 the processors are added in the order temperature, top-k, top-p, min-p; vLLM's documentation does not state an order.

## 6. Practical Hands-On Verification Workflows

### Verification 1: Min-p in vLLM via curl

vLLM's sampling parameters include `min_p` ("the minimum probability for a token to be considered, relative to the probability of the most likely token"). This needs a running vLLM server and a model it serves, and was **not run** for this lesson. Set `MODEL` to the name your server reports:

```bash
curl -s http://localhost:8000/v1/completions \
  -H "Content-Type: application/json" \
  -d "{\"model\": \"$MODEL\", \"prompt\": \"The quick brown fox jumps over the\", \"temperature\": 0.8, \"min_p\": 0.05, \"max_tokens\": 16}" | jq '.choices[0].text'
```

Run it several times: with a non-zero temperature the continuations should vary a little but stay plausible.

### Verification 2: Repetition penalty

vLLM documents `repetition_penalty` ("Values > 1 encourage the model to use new tokens"). Compare the same prompt with and without it (same server and `MODEL`; not run for this lesson):

```bash
for RP in 1.0 1.3; do
  curl -s http://localhost:8000/v1/completions \
    -H "Content-Type: application/json" \
    -d "{\"model\": \"$MODEL\", \"prompt\": \"1, 2, 3, 1, 2, 3, 1, 2, 3,\", \"repetition_penalty\": $RP, \"temperature\": 0.0, \"max_tokens\": 10}" | jq '.choices[0].text'
done
```

---

## 7. Operational Validation Checkpoints

### Scenario 1: The Greedy Decoding Hallucination Trap
<details>
<summary><strong>Question:</strong> A team sets <code>temperature = 0.0</code> to reduce wrong answers. The assistant sometimes repeats an apology in a loop ("I apologize for the delay. I apologize for the delay..."). What caused this, and why didn't greedy decoding prevent it?</summary>

**Answer:**
Greedy decoding is deterministic: it takes the single most probable token at every step. That makes output reproducible, not correct. A model conditions on its own earlier output, so once a phrase is in the context, repeating it can become the most probable continuation, and greedy decoding follows the most probable path every time. Section 5 shows the mechanism on a toy table, where the cheapest path from `delay.` leads back to `I`.

Ways to stop it, each to be tested on your model: a repetition or frequency penalty, a small non-zero temperature with min-p or top-p, a sensible `max_tokens`, and stop sequences. Zero temperature does not reduce hallucination by itself: a confidently wrong token is still the most probable one.
</details>

### Scenario 2: Top-p vs. Min-p on Highly Creative Writing
<details>
<summary><strong>Question:</strong> An authoring tool generates fiction at <code>temperature = 1.0</code> and <code>top_p = 0.95</code>, and sometimes produces an odd word. After switching to <code>min_p = 0.08</code> the odd words are rarer. What could explain the difference?</summary>

**Answer:**
Top-p keeps tokens until the *cumulative* probability reaches 0.95. If the distribution at some position is flat, with a long tail of tiny probabilities, the set can include many tokens that are individually very unlikely, and one of them can be drawn. Min-p keeps only tokens with $P_i \ge 0.08 \times P_{\max}$: with a top probability of 0.10 the threshold is 0.008, and everything below is dropped whatever it adds up to.

That is a plausible explanation, not a proof: the min-p authors report improvements at high temperatures, and you should confirm on your model and your text by sampling many outputs with each setting.
</details>

### Scenario 3: Order of Operations in Custom Inference Gateways
<details>
<summary><strong>Question:</strong> A gateway applies top-k ($k=50$) to the raw logits and then divides the remaining logits by the temperature $T$. A colleague says this is "mathematically incorrect". Is it?</summary>

**Answer:**
For **top-k, no**: dividing every logit by the same positive $T$ does not change their ranking, so the same 50 tokens are chosen either way, and renormalizing afterwards gives the same probabilities. The program in Section 5 prints `identical result: True` for top-k.

For **top-p and min-p, yes, it matters**: they compare *probabilities* with a threshold ($p$ or $\text{ratio} \cdot P_{\max}$), and the temperature changes the probabilities. Section 5 shows the same logits and $T = 2.0$ keeping 3 tokens under top-p when temperature comes first and 2 when truncation comes first, and 2 against 1 for min-p. Pick one order, document it, and test it; Hugging Face `transformers` applies temperature, then top-k, top-p and min-p.
</details>

---

## Further Reading & Sources

- [The Curious Case of Neural Text Degeneration (Holtzman et al., 2019)](https://arxiv.org/abs/1904.09751) - nucleus (top-p) sampling; maximization-based decoding gives "bland and strangely repetitive" text.
- [Turning Up the Heat: Min-p Sampling for Creative and Coherent LLM Outputs (Nguyen et al.)](https://arxiv.org/abs/2407.01082) - min-p, ICLR 2025.
- [vLLM `SamplingParams`](https://docs.vllm.ai/en/latest/api/vllm/sampling_params/) - the definitions of `min_p`, `top_p`, `top_k`, `repetition_penalty`, `frequency_penalty`, `presence_penalty`, and temperature 0 meaning greedy sampling.

---

## 8. Summary & Next Steps

Decoding and sampling govern how transformer predictions are realized into human text. Remember:
- Greedy decoding ($T=0$) is deterministic but vulnerable to cyclic repetition loops.
- Top-k keeps a fixed count; top-p and min-p adapt to the shape of the distribution.
- Min-p ($P_i \ge \text{ratio} \cdot P_{\max}$) is reported to help at high temperature (Nguyen et al.); verify on your task.
- The order of temperature and truncation matters for top-p and min-p but not for top-k; know your engine's order.

Continue to [Module 17: Capstone Project](../17-capstone-project/README.md) to integrate tokenizer engineering, prompt cache alignment, cost estimation, and injection defense into an end-to-end production AI gateway.
