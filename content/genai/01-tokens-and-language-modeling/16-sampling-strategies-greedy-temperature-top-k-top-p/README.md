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

## Going deeper: temperature, the top-p walk, and what a repetition penalty really does

Section 2 names temperature, top-p and the penalties, and Section 5 counts how many tokens survive. Three mechanisms are worked out step by step here, each with its limit; the lab reproduces every number.

**Temperature changes ratios, by a power.** Divide the logits by $T$ and the probability ratio of two tokens becomes $P_i / P_j = \exp\bigl((z_i - z_j)/T\bigr)$. For the logits $[4, 3, 1, 0]$ the top two tokens are one logit apart, so their ratio is $e^{1} = 2.718$ at $T = 1$, $e^{2} = 7.39$ at $T = 0.5$ and $e^{0.5} = 1.65$ at $T = 2$ (the lab prints $0.6964/0.2562$, $0.8786/0.1189$ and $0.5089/0.3087$). The entropy follows: 1.115 bits at $T = 1$, 0.552 at $T = 0.5$, 1.642 at $T = 2$, and a ceiling of 2 bits (uniform over four tokens) that $T \to \infty$ approaches. As $T \to 0$ the top token takes everything. That is why $T = 0$ cannot be implemented as a division by zero: engines treat it as greedy decoding (vLLM's documentation says temperature 0 "means greedy sampling"). *The limit:* temperature never removes a token. At $T = 0.5$ the last token still has probability 0.0003, and over a vocabulary of 100,000 tokens a tail of such values adds up; that is the job of top-k, top-p and min-p. And a small $T$ multiplies every logit by $1/T$, which is the overflow risk of Lesson 15 (Scenario 2 there).

**The top-p walk, in four steps.** (1) Sort the tokens from most to least likely. (2) Add the probabilities down the list until the running total reaches $p$. (3) The token that makes it cross is kept, so the set is the smallest one whose total is at least $p$. (4) Divide each kept probability by the kept mass, so they add up to 1 again and a draw can be made. On the table of the lab (8 tokens), with $p = 0.90$, the running totals are 0.3933, 0.6569, 0.8336 and 0.9130, so four tokens are kept and each is divided by 0.9130 (the top one goes from 0.3933 to 0.4307). *The harder case:* if the top token alone is at least $p$ (0.9963 in the lab), the set has one token and top-p has become greedy decoding for that step. *The limit:* the cut falls where the running sum happens to cross $p$, not where tokens stop being plausible. At $p = 0.90$ the token `sat` with probability 0.0532 is thrown away, at $p = 0.95$ it is kept, while min-p with ratio 0.10 keeps it at either value. The four discarded tokens held 8.7% of the probability.

**What a repetition penalty does depends on which penalty.** Three are in common use, and they are not the same kind of operation. From vLLM's source (`vllm/model_executor/layers/utils.py` and `_custom_ops.py`):

- `repetition_penalty` is **multiplicative**. For every token that occurs in the prompt or in the output so far, a positive logit is divided by the penalty and a non-positive one is multiplied by it. Hugging Face's `RepetitionPenaltyLogitsProcessor` uses the same rule and cites the CTRL paper ([Keskar et al., 2019](https://huggingface.co/papers/1909.05858)) for it.
- `frequency_penalty` is **additive** and grows with repetition: `logits -= frequency_penalty * count`, where `count` is how often the token has been generated.
- `presence_penalty` is **additive** and flat: `logits -= presence_penalty * (count > 0)`.

*The limit that matters:* the multiplicative rule acts on raw logits, and the "Going deeper" section of Lesson 15 showed that a logit has no zero of its own. The same two probabilities can sit at different offsets, and the same penalty then does different things (lab Step 4: after "delay." the probabilities are $I = 0.8$ and $\text{Thanks.} = 0.2$, the penalty is 1.3, and $P(I)$ drops to 0.789, 0.571 or 0.295 depending on the offset, flipping the greedy choice at the third). The additive penalties are unchanged by an offset, and a frequency penalty grows with every repeat, so in the toy loop it eventually wins. Neither can tell a harmful repetition from a required one (a closing brace, a JSON key, a name that must appear twice); that part is reasoning, not a measurement, so test any penalty on your own outputs.

---

## Hands-on lab: bend a distribution, walk the top-p list, draw a hundred thousand tokens, break a loop

**Goal.** By the end you will have watched temperature change entropy and ratios, run the top-p walk by hand and with a sampler, checked that sampled frequencies match the renormalized probabilities, and compared a multiplicative with an additive repetition penalty on the lesson's looping toy model.

**Setup.** All four steps are standard-library Python (Run button).

### Step 1: Temperature on four logits

```python
import math

LOGITS = [4.0, 3.0, 1.0, 0.0]


def softmax(z, temperature):
    scaled = [x / temperature for x in z]
    peak = max(scaled)
    exps = [math.exp(x - peak) for x in scaled]
    total = sum(exps)
    return [e / total for e in exps]


def entropy_bits(p):
    return -sum(x * math.log2(x) for x in p if x > 0)


print("logits", LOGITS)
print(f"{'T':>6}  {'probabilities':<34} {'entropy':>8}")
for t in (0.05, 0.25, 0.5, 1.0, 2.0, 4.0, 100.0):
    p = softmax(LOGITS, t)
    print(f"{t:>6}  {str([round(x, 4) for x in p]):<34} {entropy_bits(p):>6.3f} b")
print("uniform over 4 tokens has entropy", entropy_bits([0.25] * 4), "bits")
```

**Output:**

```text
logits [4.0, 3.0, 1.0, 0.0]
     T  probabilities                       entropy
  0.05  [1.0, 0.0, 0.0, 0.0]                0.000 b
  0.25  [0.982, 0.018, 0.0, 0.0]            0.130 b
   0.5  [0.8786, 0.1189, 0.0022, 0.0003]    0.552 b
   1.0  [0.6964, 0.2562, 0.0347, 0.0128]    1.115 b
   2.0  [0.5089, 0.3087, 0.1136, 0.0689]    1.642 b
   4.0  [0.3818, 0.2974, 0.1804, 0.1405]    1.894 b
 100.0  [0.255, 0.2525, 0.2475, 0.245]      2.000 b
uniform over 4 tokens has entropy 2.0 bits
```

At $T = 0.05$ the output is `[1.0, 0.0, 0.0, 0.0]`: effectively greedy. At $T = 100$ the probabilities are almost equal (0.255, 0.2525, 0.2475, 0.245) and the entropy is almost the 2 bits of a uniform choice. Check the ratio rule on the middle rows: $0.6964 / 0.2562 = 2.718$ at $T = 1$, $0.8786 / 0.1189 = 7.39$ at $T = 0.5$.

### Step 2: The top-p walk, next to min-p and top-k

```python
import math

TOKENS = ["the", "a", "cat", "dog", "sat", "ran", "zebra", "quokka"]
LOGITS = [3.0, 2.6, 2.2, 1.4, 1.0, 0.2, -1.0, -2.0]


def softmax(z):
    peak = max(z)
    exps = [math.exp(x - peak) for x in z]
    total = sum(exps)
    return [e / total for e in exps]


probs = softmax(LOGITS)              # already sorted from most to least likely
P, RATIO, K = 0.90, 0.10, 3

running, top_p_keep = 0.0, set()
for i, p in enumerate(probs):        # walk down the sorted list until the running total reaches P
    top_p_keep.add(i)
    running += p
    if running >= P:
        break
threshold = RATIO * probs[0]

print(f"{'token':<8} {'prob':>6} {'running':>8}   top-p {P}  min-p {RATIO} (>= {threshold:.4f})  top-k {K}")
running = 0.0
for i, (token, p) in enumerate(zip(TOKENS, probs)):
    running += p
    print(f"{token:<8} {p:>6.4f} {running:>8.4f}   {'keep' if i in top_p_keep else '-':<12}{'keep' if p >= threshold else '-':<24}{'keep' if i < K else '-'}")

mass = sum(probs[i] for i in top_p_keep)
print(f"\ntop-p keeps {len(top_p_keep)} tokens with total mass {mass:.4f}; renormalized:")
print({TOKENS[i]: round(probs[i] / mass, 4) for i in sorted(top_p_keep)})

peaked = softmax([9.0, 3.0, 2.0, 1.0])
print(f"\nwhen one token already has {peaked[0]:.4f} >= {P}, top-p keeps only that one: renormalized {peaked[0] / peaked[0]:.1f}")
```

**Output:**

```text
token      prob  running   top-p 0.9  min-p 0.1 (>= 0.0393)  top-k 3
the      0.3933   0.3933   keep        keep                    keep
a        0.2636   0.6569   keep        keep                    keep
cat      0.1767   0.8336   keep        keep                    keep
dog      0.0794   0.9130   keep        keep                    -
sat      0.0532   0.9662   -           keep                    -
ran      0.0239   0.9901   -           -                       -
zebra    0.0072   0.9974   -           -                       -
quokka   0.0026   1.0000   -           -                       -

top-p keeps 4 tokens with total mass 0.9130; renormalized:
{'the': 0.4307, 'a': 0.2887, 'cat': 0.1935, 'dog': 0.087}

when one token already has 0.9963 >= 0.9, top-p keeps only that one: renormalized 1.0
```

Top-k with $k = 3$ keeps 3 tokens, top-p with $p = 0.90$ keeps 4 (stopping at `dog`, where the total first passes 0.90) and min-p with ratio 0.10 keeps 5 (everything at or above $0.10 \times 0.3933 = 0.0393$). The renormalized top-p probabilities add up to 1 again. The last line is the harder case: a token with 0.9963 makes the walk stop at once.

### Step 3: Draw 100,000 tokens

The same table, sampled with and without the top-p cut.

```python
import math
import random
from collections import Counter

TOKENS = ["the", "a", "cat", "dog", "sat", "ran", "zebra", "quokka"]
LOGITS = [3.0, 2.6, 2.2, 1.4, 1.0, 0.2, -1.0, -2.0]


def softmax(z):
    peak = max(z)
    exps = [math.exp(x - peak) for x in z]
    total = sum(exps)
    return [e / total for e in exps]


probs = softmax(LOGITS)
P = 0.90
keep, running = [], 0.0
for i, p in enumerate(probs):           # the same walk as Step 2: stop when the running total reaches P
    keep.append(i)
    running += p
    if running >= P:
        break
mass = sum(probs[i] for i in keep)
weights = [probs[i] if i in keep else 0.0 for i in range(len(probs))]

rng = random.Random(11)
N = 100_000
full = Counter(rng.choices(range(len(TOKENS)), weights=probs, k=N))
cut = Counter(rng.choices(range(len(TOKENS)), weights=weights, k=N))

print(f"{'token':<8} {'exact':>7} {'drawn (full)':>13} {'exact (top-p)':>14} {'drawn (top-p)':>14}")
for i, token in enumerate(TOKENS):
    exact_cut = probs[i] / mass if i in keep else 0.0
    print(f"{token:<8} {probs[i]:>7.4f} {full[i] / N:>13.4f} {exact_cut:>14.4f} {cut[i] / N:>14.4f}")
outside = [i for i in range(len(TOKENS)) if i not in keep]
print(f"\nshare of draws that land outside the kept {len(keep)} tokens: "
      f"{sum(full[i] for i in outside) / N:.4f} without top-p, {sum(cut[i] for i in outside) / N:.4f} with it")
```

**Output:**

```text
token      exact  drawn (full)  exact (top-p)  drawn (top-p)
the       0.3933        0.3949         0.4307         0.4289
a         0.2636        0.2644         0.2887         0.2886
cat       0.1767        0.1746         0.1935         0.1950
dog       0.0794        0.0790         0.0870         0.0875
sat       0.0532        0.0533         0.0000         0.0000
ran       0.0239        0.0241         0.0000         0.0000
zebra     0.0072        0.0071         0.0000         0.0000
quokka    0.0026        0.0027         0.0000         0.0000

share of draws that land outside the kept 4 tokens: 0.0872 without top-p, 0.0000 with it
```

The drawn frequencies match the exact ones within about 0.2 percentage points. With top-p the four tokens below the cut are never drawn, and the four kept ones are each larger by the same factor (0.3933 becomes 0.4307, which is 1 / 0.9130). 8.7% of the draws that used to go to `sat`, `ran`, `zebra` and `quokka` are gone, and the remaining draws were redistributed in proportion.

### Change one thing and predict

In Step 2, change `P` from 0.90 to 0.95. **Before you run it**, predict how many tokens top-p keeps, and whether its set is then the same as min-p's.

<details>
<summary>Answer</summary>

```text
token      prob  running   top-p 0.95  min-p 0.1 (>= 0.0393)  top-k 3
the      0.3933   0.3933   keep        keep                    keep
a        0.2636   0.6569   keep        keep                    keep
cat      0.1767   0.8336   keep        keep                    keep
dog      0.0794   0.9130   keep        keep                    -
sat      0.0532   0.9662   keep        keep                    -
ran      0.0239   0.9901   -           -                       -
zebra    0.0072   0.9974   -           -                       -
quokka   0.0026   1.0000   -           -                       -

top-p keeps 5 tokens with total mass 0.9662; renormalized:
{'the': 0.407, 'a': 0.2728, 'cat': 0.1829, 'dog': 0.0822, 'sat': 0.0551}

when one token already has 0.9963 >= 0.95, top-p keeps only that one: renormalized 1.0
```

The running total reaches 0.95 only at `sat` (0.9662), so top-p keeps 5 tokens: the same set as min-p with ratio 0.10 on this table, with a total mass of 0.9662. A slightly higher $p$ moved the cut past a token that is 5% likely. The two rules agree here by coincidence of this table, not by a general law: min-p's threshold moves with the top probability, top-p's with the running sum.
</details>

### Step 4: Break the loop with a penalty

Two parts. Part A applies the multiplicative repetition penalty to the same two probabilities at three offsets. Part B runs the lesson's looping toy model with additive penalties (the count includes the first `I`, which the generation starts with).

```python
import math

# Part A: the same two probabilities, three different zero points for the logits.
# After "delay." the toy model says: "I" 0.8, "Thanks." 0.2. "I" has already been generated once.
probs = {"I": 0.8, "Thanks.": 0.2}
seen = {"I"}
PENALTY = 1.3


def softmax(d):
    peak = max(d.values())
    exps = {k: math.exp(v - peak) for k, v in d.items()}
    total = sum(exps.values())
    return {k: e / total for k, e in exps.items()}


def repetition_penalty(logits, seen, penalty):
    """The rule in vLLM and Hugging Face: a seen token's positive logit is divided by the penalty, a non-positive one multiplied."""
    return {k: ((v / penalty if v > 0 else v * penalty) if k in seen else v) for k, v in logits.items()}


print(f"repetition penalty {PENALTY}, same probabilities {probs}")
for offset in (0, 5, 10):
    logits = {k: math.log(p) + offset for k, p in probs.items()}      # a constant added to every logit changes no probability
    after = softmax(repetition_penalty(logits, seen, PENALTY))
    print(f"  offset {offset:>2}: logits {[round(v, 3) for v in logits.values()]}  P(I) before 0.800, after {after['I']:.3f}  -> greedy picks {max(after, key=after.get)!r}")

# Part B: additive penalties on a whole greedy generation (the toy table of Section 5).
TABLE = {
    "I": {"apologize": 0.7, "understand": 0.3},
    "apologize": {"for": 1.0},
    "for": {"the": 1.0},
    "the": {"delay.": 0.6, "issue.": 0.4},
    "delay.": {"I": 0.8, "Thanks.": 0.2},
    "issue.": {"Thanks.": 1.0},
    "understand": {"the": 1.0},
    "Thanks.": {},
}


def generate(frequency=0.0, presence=0.0, steps=16):
    out = ["I"]
    while len(out) < steps and TABLE[out[-1]]:
        logits = {w: math.log(p) - frequency * out.count(w) - presence * (w in out) for w, p in TABLE[out[-1]].items()}
        out.append(max(logits, key=logits.get))
    return " ".join(out)


print("\nadditive penalties: logit -= frequency * count + presence * (count > 0)")
for freq, pres in ((0.0, 0.0), (0.5, 0.0), (1.0, 0.0), (0.0, 1.0)):
    print(f"  frequency {freq}, presence {pres}: {generate(freq, pres)}")
```

**Output:**

```text
repetition penalty 1.3, same probabilities {'I': 0.8, 'Thanks.': 0.2}
  offset  0: logits [-0.223, -1.609]  P(I) before 0.800, after 0.789  -> greedy picks 'I'
  offset  5: logits [4.777, 3.391]  P(I) before 0.800, after 0.571  -> greedy picks 'I'
  offset 10: logits [9.777, 8.391]  P(I) before 0.800, after 0.295  -> greedy picks 'Thanks.'

additive penalties: logit -= frequency * count + presence * (count > 0)
  frequency 0.0, presence 0.0: I apologize for the delay. I apologize for the delay. I apologize for the delay. I
  frequency 0.5, presence 0.0: I apologize for the delay. I apologize for the issue. Thanks.
  frequency 1.0, presence 0.0: I apologize for the delay. I understand the issue. Thanks.
  frequency 0.0, presence 1.0: I apologize for the delay. I understand the issue. Thanks.
```

Part A: the probabilities were 0.8 and 0.2 every time, yet a penalty of 1.3 left greedy decoding on `I` at offsets 0 and 5 and switched it to `Thanks.` at offset 10. Part B: with no penalty the loop of Section 5 appears. A frequency penalty of 0.5 lets the first pass through (`I apologize for the delay.`) and breaks the loop on the second (`I apologize for the issue. Thanks.`); a frequency penalty of 1.0 or a presence penalty of 1.0 changes the choice earlier, at the second `I`, and the text ends in a different way (`I understand the issue. Thanks.`).

### Stretch

Add beam search with a width of 2 to the toy table of Step 4: keep the two best partial sentences by total log-probability, extend each by every possible next word, keep the best two again, and stop when a sentence ends in `Thanks.`. Does it produce the same text as greedy decoding? Which sentence has the higher total probability? No solution is given.

### What you should have noticed

Sampling is arithmetic on a list of numbers: scale, sort, cut, renormalize, draw. Temperature reshapes the whole list, truncation shortens it, and a penalty edits the logits first. The three knobs interact through the numbers, not through the words: a cut at 0.90 and a cut at 0.95 can keep different sets, and a multiplicative penalty depends on an offset that the probabilities do not show. That is why a decoding setting is something to measure on your own prompts, not a fact to look up.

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

## Key takeaways

- **What does temperature do to two probabilities?** It raises their ratio to the power 1/T: the top two tokens of `[4, 3, 1, 0]` had a ratio of 2.718 at T = 1, 7.39 at T = 0.5 and 1.65 at T = 2, and the entropy went from 1.115 bits to 0.552 and 1.642.
- **Why is temperature 0 not a division?** The limit as T goes to 0 is "the top token takes everything", so engines treat it as greedy decoding; at T = 0.05 the lab gave `[1.0, 0.0, 0.0, 0.0]`.
- **How does top-p choose its set?** Sort, add probabilities down the list until the total reaches p, keep the token that crosses, and divide by the kept mass: with p = 0.90 the lab kept 4 of 8 tokens (mass 0.9130), with p = 0.95 it kept 5 (mass 0.9662).
- **What does a cut do to the probabilities that stay?** It scales them all by 1 over the kept mass: `the` went from 0.3933 to 0.4307, and over 100,000 draws the four tokens below the top-p cut were never drawn although they held 8.7% of the mass.
- **Do top-k, top-p and min-p keep the same tokens?** No: on one 8-token table they kept 3, 4 and 5, and a small change of p (0.90 to 0.95) moved a 5.3% token into the top-p set.
- **Which penalty depends on the offset of the logits?** The multiplicative repetition penalty: with the same probabilities 0.8 and 0.2, a penalty of 1.3 left P(I) at 0.789, 0.571 or 0.295 for offsets 0, 5 and 10, while the additive frequency and presence penalties are unaffected and a frequency penalty of 0.5 broke the toy loop on its second pass.

## Glossary: terms in one line

- **temperature**: the number $T$ the logits are divided by before the softmax; low sharpens the distribution and high flattens it.
- **greedy decoding**: always taking the most probable token, which is what temperature 0 means.
- **top-p (nucleus) sampling**: keeping the smallest set of top tokens whose probabilities add up to at least p, then renormalizing.
- **min-p**: keeping the tokens whose probability is at least a ratio times the top token's probability.
- **repetition penalty**: a multiplicative change to the logits of tokens already seen: positive logits are divided by the penalty, the others multiplied.
- **frequency and presence penalties**: additive changes to the logits of tokens already generated, proportional to the count (frequency) or a flat amount once the token has appeared (presence).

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
