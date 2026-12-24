# MoE Routing and Load Balancing

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

**The question this lesson answers:** what stops a router from sending most tokens to a few favourite experts, and what happens to the tokens that arrive at an expert that is already full? By the end you can write the Switch Transformer load-balancing loss, compute it for a given routing, explain why the fraction term is a constant in the gradient, and read an expert-capacity setting as a trade between dropped tokens and wasted slots, with numbers you ran yourself.

> [!TIP]
> **The Golden Rule of MoE Load Balancing:**
> **Balance is trained for, not given.** A router left alone drifts toward a few experts, because the experts it favours get more gradient and get better. Two tools hold it back: a small **auxiliary loss** added to the training loss that is lowest when tokens and router probability are spread evenly, and a hard **expert capacity** that caps how many tokens one expert accepts per batch.

---

## 1. Visual Mental Models: A Feedback Loop and Two Brakes

**The loop that unbalances a router** (described by Shazeer et al., 2017, Section 4)

```mermaid
flowchart TD
    A["Router favours expert 3 a little"] --> B["Expert 3 gets more tokens"]
    B --> C["Expert 3 trains faster and improves"]
    C --> D["Gate scores expert 3 even higher"]
    D --> B
```

**The two brakes**

```mermaid
flowchart TD
    R["Router probabilities p for each token"] --> L["Auxiliary loss: N x sum of f times P"]
    R --> K["Capacity cap: tokens per expert limited"]
    L -- training time --> W["Pushes router weights toward even load"]
    K -- every batch --> O["Overflow tokens skip the expert via the residual"]
```

The loop is a measured observation, not a metaphor. Shazeer et al. ([arXiv:1701.06538](https://arxiv.org/abs/1701.06538), Section 4) wrote that the gating network "tends to converge to a state where it always produces large weights for the same few experts" and that "this imbalance is self-reinforcing". Their fix was two extra loss terms (an importance loss and a load loss). GShard ([arXiv:2006.16668](https://arxiv.org/abs/2006.16668)) and Switch Transformers ([arXiv:2101.03961](https://arxiv.org/abs/2101.03961)) simplified this to one term, and the Switch form is the one used below.

---

## 2. The Mechanics

**The Switch auxiliary loss.** For a batch of $T$ tokens and $N$ experts, Fedus et al. define (their Equations 4 to 6):

$$f_i = \frac{1}{T}\sum_{x \in B} \mathbb{1}\{\arg\max p(x) = i\} \qquad P_i = \frac{1}{T}\sum_{x \in B} p_i(x) \qquad \text{loss} = \alpha \cdot N \cdot \sum_{i=1}^{N} f_i \cdot P_i$$

- $f_i$ is the **fraction of tokens** whose top choice is expert $i$. It comes from an argmax, so it has no gradient: in training it is a constant.
- $P_i$ is the **mean router probability** given to expert $i$. It is smooth, so the gradient flows through it into the router weights.
- Under perfectly even routing $f_i = P_i = 1/N$, so $\sum_i f_i P_i = 1/N$ and the factor $N$ makes the bracket exactly 1, whatever the number of experts. That is why the paper multiplies by $N$: "to keep the loss constant as the number of experts varies".
- $\alpha$ is a small coefficient. The paper used $\alpha = 10^{-2}$ after sweeping $10^{-1}$ to $10^{-5}$ in powers of 10, and says it was "sufficiently large to ensure load balancing while small enough to not to overwhelm the primary cross-entropy objective".

What the gradient does: since $f_i$ is fixed, the loss is large when the experts with a big $f_i$ also have a big $P_i$, and descending it lowers the router probability of the *busy* experts.

**Expert capacity.** Because tensor shapes are fixed in advance on TPUs and GPUs, each expert gets a fixed number of slots per batch (Switch Equation 3):

$$\text{expert capacity} = \left\lceil \frac{\text{tokens per batch}}{\text{number of experts}} \times \text{capacity factor} \right\rceil$$

(The paper writes the formula without the ceiling; the ceiling is the whole-token reading of it, used in the code below.) A token sent to an expert that is full is a *dropped token*: the paper says its computation "is skipped and the token representation is passed directly to the next layer through the residual connection". A capacity factor above 1.0 buys slack for imbalance, but "high values will result in wasted computation and memory". In their experiments the share of dropped tokens was "typically < 1%", and they report that a high enough auxiliary coefficient ensured good load balancing.

| Tool | When it acts | Differentiable | What it costs |
| :--- | :--- | :--- | :--- |
| Auxiliary loss ($\alpha$) | training | yes, through $P_i$ | pulls the router away from what the task loss wants if $\alpha$ is large |
| Capacity factor | each batch | no (a hard cut) | dropped tokens if small, empty padded slots if large |
| Random second expert (GShard) | each batch | no | drops the 2nd choice with probability that grows as its weight shrinks |

GShard's version of the second row of that table is worth knowing: it keeps a per-expert counter, drops a token to the residual stream when both its experts are over capacity, and dispatches to the second-best expert only "with the probability proportional to its weight $g_2$" (its Section 2.2).

---

## 3. Worked Example: What a Capacity Factor Costs

> [!NOTE]
> **A constructed scenario, not a real incident.** The requested counts below are a skewed pattern chosen for the example (64 tokens, 4 experts, top-1), not a measurement from any real model or run. The numbers in the table are computed by the program that follows.

**Setup.** A batch of 64 tokens arrives at a Switch layer with 4 experts. The router asks for 3, 17, 18 and 26 tokens for experts 0 to 3. A perfectly even layer would give every expert 16.

**What each capacity factor does to that request:**

```python
import math

counts = [3, 17, 18, 26]                 # tokens each of 4 experts is asked to take (64 tokens, top-1)
T, N = sum(counts), len(counts)
print(f"{T} tokens, {N} experts, requested {counts}")
print(f"{'capacity factor':>15} {'capacity per expert':>20} {'tokens dropped':>15} {'slots left empty':>17}")
for factor in (1.0, 1.25, 1.5, 2.0):
    cap = math.ceil(factor * T / N)
    dropped = sum(max(0, c - cap) for c in counts)
    empty = sum(max(0, cap - c) for c in counts)
    print(f"{factor:>15} {cap:>20} {dropped:>9} ({dropped / T:5.1%}) {empty:>17}")
```

**Output:**

```text
64 tokens, 4 experts, requested [3, 17, 18, 26]
capacity factor  capacity per expert  tokens dropped  slots left empty
            1.0                   16        13 (20.3%)                13
           1.25                   20         6 ( 9.4%)                22
            1.5                   24         2 ( 3.1%)                34
            2.0                   32         0 ( 0.0%)                64
```

At capacity factor 1.0 each expert takes at most 16 tokens, so the three busy experts overflow by 1, 2 and 10 tokens and 13 of 64 tokens (20.3%) skip the layer; at 2.0 nothing is dropped, but of the $4 \times 32 = 128$ slots, 64 hold no token, so half of the expert computation is padding. The choice is a straight trade: lower factors save compute and memory and drop tokens, higher factors drop fewer and waste more. The Switch paper's Table 1 shows the same direction on real runs (all models there use 128 experts at every other FFN layer): Switch-Base with factor 2.0 reached -1.554 negative log perplexity after 100k steps at 860 examples per second, and with factor 1.0 reached -1.561 at 1,000 examples per second. Which side of the trade to pick depends on how much quality loss you accept for 16% more speed, and those two columns come from one training setup, not a law.

**The fix is upstream.** If the router asked for 16 tokens everywhere there would be nothing to drop at factor 1.0. That is the job of the auxiliary loss, which the next section trains.

---

## 4. Runnable Python Example: The Auxiliary Loss, and a Router Trained on It Alone

The program below uses only the standard library, so the Run button runs it in your browser. It builds a random top-1 router for 64 tokens and 4 experts, computes $f$, $P$ and $N\sum f_i P_i$, then trains the router weights for 200 steps on the auxiliary loss alone, using the hand-written gradient $\partial L / \partial \text{logit}_{t,j} = (N/T)\, p_{t,j}\,(f_j - \sum_i f_i p_{t,i})$ with $f$ held constant. The output shown was produced by running it.

### Python (`switch_aux_loss.py`)

```python
import math
import random

N, D, T = 4, 8, 64                       # experts, token width, tokens in the batch


def softmax(row):
    top = max(row)
    e = [math.exp(v - top) for v in row]
    s = sum(e)
    return [v / s for v in e]


def route(w, tokens):
    probs = [softmax([sum(x[i] * w[i][e] for i in range(D)) for e in range(N)]) for x in tokens]
    counts = [0] * N
    for p in probs:
        counts[p.index(max(p))] += 1        # top-1 choice
    return probs, counts


def aux_loss(probs, counts):
    """Switch Transformer: N * sum_i f_i * P_i  (the paper multiplies this by a small alpha)."""
    f = [c / len(probs) for c in counts]                                # fraction of tokens sent to expert i
    p_mean = [sum(p[i] for p in probs) / len(probs) for i in range(N)]  # mean router probability of expert i
    return N * sum(fi * pi for fi, pi in zip(f, p_mean)), f, p_mean


rng = random.Random(3)
tokens = [[rng.gauss(0, 1) for _ in range(D)] for _ in range(T)]
w = [[rng.gauss(0, 1) for _ in range(N)] for _ in range(D)]
probs, counts = route(w, tokens)
loss, f, p_mean = aux_loss(probs, counts)
print("before training: tokens per expert", counts, f"aux loss {loss:.4f}")
print("  f =", [round(v, 3) for v in f], " P =", [round(v, 3) for v in p_mean])
print("  perfectly even, f = P = 1/4  : loss", N * sum(0.25 * 0.25 for _ in range(N)))
print("  everything to one expert     : loss", N * (1.0 * 1.0))

# Train the router on the auxiliary loss alone. f is a constant (argmax has no gradient);
# only P carries gradient:  dL/dlogit[t][j] = (N / T) * p[t][j] * (f[j] - sum_i f[i] * p[t][i])
lr = 2.0
for step in range(200):
    probs, counts = route(w, tokens)
    f = [c / T for c in counts]
    grad = [[0.0] * N for _ in range(D)]
    for x, p in zip(tokens, probs):
        mix = sum(f[i] * p[i] for i in range(N))
        for j in range(N):
            g = (N / T) * p[j] * (f[j] - mix)
            for i in range(D):
                grad[i][j] += x[i] * g
    for i in range(D):
        for j in range(N):
            w[i][j] -= lr * grad[i][j]
probs, counts = route(w, tokens)
loss, f, p_mean = aux_loss(probs, counts)
print("after 200 steps :", "tokens per expert", counts, f"aux loss {loss:.4f}")
```

**Output:**

```text
before training: tokens per expert [9, 21, 24, 10] aux loss 1.1361
  f = [0.141, 0.328, 0.375, 0.156]  P = [0.146, 0.308, 0.353, 0.194]
  perfectly even, f = P = 1/4  : loss 1.0
  everything to one expert     : loss 4.0
after 200 steps : tokens per expert [16, 16, 16, 16] aux loss 1.0000
```

The untrained router sends 9, 21, 24 and 10 tokens to the four experts and scores 1.1361; after 200 steps on the auxiliary loss alone it sends exactly 16 to each and scores 1.0000, the value for perfectly even routing. The loss for everything going to one expert is 4.0, which is $N$: the worst case grows with the number of experts. I also checked the hand-written gradient against a finite difference on one weight (analytic -0.009028, numerical -0.009028). One caveat for what follows: this experiment trains only the balance and ignores what the experts are good at, which is exactly why a real $\alpha$ has to be small.

<!-- play: genai-capacity -->

---

## 5. Practical CLI Workflows: What a Config Says About Balancing

When you adopt a model you also adopt its routing behaviour, and the first place to look is its `config.json`. The command below reads, for three public MoE models, every field whose name contains `aux` or `router`, and every field whose name contains `capac`. It was run on 2026-12-23 against the Hub copies of `mistralai/Mixtral-8x7B-v0.1`, `mistralai/Mixtral-8x22B-v0.1` and `allenai/OLMoE-1B-7B-0924`; nothing was downloaded except the three small JSON files.

```bash
for m in mistralai/Mixtral-8x7B-v0.1 mistralai/Mixtral-8x22B-v0.1 allenai/OLMoE-1B-7B-0924; do
  curl -sL https://huggingface.co/$m/raw/main/config.json | python -c "import json,sys; c=json.load(sys.stdin); print('$m'); print('   balance fields :', {k: v for k, v in c.items() if 'aux' in k or 'router' in k}); print('   capacity fields:', [k for k in c if 'capac' in k] or 'none')"
done
```

```text
mistralai/Mixtral-8x7B-v0.1
   balance fields : {'output_router_logits': False, 'router_aux_loss_coef': 0.02}
   capacity fields: none
mistralai/Mixtral-8x22B-v0.1
   balance fields : {'output_router_logits': False, 'router_aux_loss_coef': 0.001}
   capacity fields: none
allenai/OLMoE-1B-7B-0924
   balance fields : {'output_router_logits': False, 'router_aux_loss_coef': 0.01}
   capacity fields: none
```

Four things to read off it.

- **The coefficient differs by model:** 0.02 for Mixtral 8x7B, 0.001 for Mixtral 8x22B and 0.01 for OLMoE-1B-7B. The Switch paper's $\alpha = 10^{-2}$ is a starting point from one setup, not a constant of nature, and the right value depends on the scale of the main loss, as the toy in the lab showed.
- **These are configuration fields, not a training log.** The model files do not record how a run was trained. `router_aux_loss_coef` tells you the value the library will use if you *train or fine-tune* with its auxiliary loss switched on; it does not tell you what the publisher used. The Mixtral paper does not say (Section 2.1 describes only the gate and the expert-parallelism problem).
- **`output_router_logits` is false in all three.** By its name the flag controls whether the router's logits are returned from a forward pass, which the auxiliary loss needs. I did not read the library's modelling code for this lesson, so check it before you rely on that reading when fine-tuning. The practical point stands either way: an auxiliary loss you believe is on may not be.
- **There is no capacity field.** None of the three configs has a name containing `capac`. Capacity factors belong to the training systems of GShard and Switch (TPU programs with fixed shapes); the Mixtral paper describes kernels that handle a variable number of tokens per expert (it cites MegaBlocks for exactly this, Section 2.1), so a dropless design is possible. Whether *your* serving stack drops tokens or pads is something to check, not something the config tells you. If you read a Switch-style "capacity factor" in a paper, do not expect to find it in a Hub config.

---

## Going deeper: why $f$ is a constant, and what the loss does not promise

**Why a constant $f$.** An argmax is piecewise constant, so its gradient is zero almost everywhere and undefined at the jumps. $f_i$ therefore enters as a number measured on the current batch. All the learning signal runs through $P_i$: the loss tells the router to shrink the probability of experts that are currently busy. The next batch then has a different $f$.

**A constant $f$ also means the loss is not minimized *only* by balance.** With $f$ frozen, the loss can be pushed *below* 1 by moving probability to an expert that is currently idle. Three cases, computed:

```python
N = 4
def loss(f, P):
    return N * sum(a * b for a, b in zip(f, P))

f = [0.5, 0.5, 0.0, 0.0]                      # tokens go to experts 0 and 1 only
print("P follows f          :", loss(f, [0.5, 0.5, 0.0, 0.0]))
print("P even               :", loss(f, [0.25, 0.25, 0.25, 0.25]))
print("P moved to idle ones :", loss(f, [0.0, 0.0, 0.5, 0.5]))
print("balanced, f = P      :", loss([0.25] * 4, [0.25] * 4))
```

**Output:**

```text
P follows f          : 2.0
P even               : 1.0
P moved to idle ones : 0.0
balanced, f = P      : 1.0
```

So 1.0 is the value when $f$ and $P$ are both uniform, which is the *consistent* optimum the paper means ("both vectors ... 1/N"), but a single step against a frozen $f$ aims at moving probability toward idle experts. That is why it works as a feedback: the idle experts then receive tokens, $f$ changes, and the next step pushes against whoever is busy now.

**How GShard and Mixtral differ.** GShard's loss is the mean over experts of $(c_e / S) \cdot m_e$, with $c_e$ the count and $m_e$ the mean gate, the same structure up to a constant; it also caps each expert with a capacity and, for top-2, sends the second expert a token only with a probability tied to its gate weight. Mixtral's paper describes the gate and the expert-parallel load-balancing problem ("it is essential to distribute the workload evenly across the GPUs") but does not say how load balancing was done in training. The `config.json` on the Hub lists `router_aux_loss_coef` as 0.02; that is a field in the Transformers library's config, so read it as a setting the library exposes, not as a disclosed training recipe.

**Locality makes balance harder in practice.** Mixtral's authors measured that consecutive tokens often take the same expert, well above chance in later layers (Lesson 14), and note that cases with high locality "are more likely to cause over-subscription of certain experts when doing Expert Parallelism". A balanced average over a big batch can still hide short bursts, which is why a per-batch capacity exists next to the loss.

---

## Hands-on lab: balance against specialisation

**Goal.** By the end you will have sent a router with a task of its own through a range of auxiliary-loss weights and measured how balance and "tokens at the right expert" move together, seen that the response is not smooth, and computed the capacity trade-off for a request of your own. All steps are standard-library Python (Run button).

### Step 1: A router with a task and an auxiliary loss

Tokens come in four kinds (kind 0 is 70% of them); the router's task loss is cross-entropy against "send a token of kind $k$ to expert $k$", a stand-in for "each expert specialises". On top of it we add $\alpha$ times the auxiliary loss, for three random datasets. (Real MoE routers learn from the language-modelling loss through the experts, not from labels: this is a toy for the *tension*, and its $\alpha$ values do not transfer to Switch's $10^{-2}$, which is relative to a very different loss scale.)

```python
import math
import random

N, D = 4, 8
SHARES = [0.7, 0.1, 0.1, 0.1]           # 70% of the tokens belong to kind 0


def softmax(row):
    top = max(row)
    e = [math.exp(v - top) for v in row]
    s = sum(e)
    return [v / s for v in e]


def make_data(seed, n=80):
    rng = random.Random(seed)
    centers = [[rng.gauss(0, 1.5) for _ in range(D)] for _ in range(N)]
    kinds = [k for k in range(N) for _ in range(int(n * SHARES[k]))]
    return [[c + rng.gauss(0, 0.7) for c in centers[k]] for k in kinds], kinds


def train(alpha, tokens, kinds, steps=100, lr=0.6, seed=0):
    rng = random.Random(seed)
    w = [[rng.gauss(0, 0.1) for _ in range(N)] for _ in range(D)]
    T = len(tokens)
    for _ in range(steps):
        probs = [softmax([sum(x[i] * w[i][e] for i in range(D)) for e in range(N)]) for x in tokens]
        counts = [0] * N
        for p in probs:
            counts[p.index(max(p))] += 1
        f = [c / T for c in counts]
        grad = [[0.0] * N for _ in range(D)]
        for x, p, k in zip(tokens, probs, kinds):
            mix = sum(f[i] * p[i] for i in range(N))
            for j in range(N):
                g = (p[j] - (1.0 if j == k else 0.0)) / T          # cross-entropy: "send me to my own expert"
                g += alpha * (N / T) * p[j] * (f[j] - mix)         # + alpha * auxiliary loss
                for i in range(D):
                    grad[i][j] += x[i] * g
        for i in range(D):
            for j in range(N):
                w[i][j] -= lr / (1 + alpha) * grad[i][j]
    probs = [softmax([sum(x[i] * w[i][e] for i in range(D)) for e in range(N)]) for x in tokens]
    picks = [p.index(max(p)) for p in probs]
    counts = [picks.count(e) for e in range(N)]
    right = sum(1 for a, b in zip(picks, kinds) if a == b) / T
    return counts, right


print(f"80 tokens, kinds in the proportions {SHARES}; each cell is 'busiest expert's share / tokens at their own expert'")
print(f"{'alpha':>6}" + "".join(f"{'data seed ' + str(s):>20}" for s in (1, 2, 3)))
datasets = {s: make_data(s) for s in (1, 2, 3)}
for alpha in (0, 1, 3, 10):
    cells = []
    for s in (1, 2, 3):
        tokens, kinds = datasets[s]
        counts, right = train(alpha, tokens, kinds)
        cells.append(f"{max(counts) / len(tokens):.0%} / {right:.0%}")
    print(f"{alpha:>6}" + "".join(f"{c:>20}" for c in cells))
```

**Output:**

```text
80 tokens, kinds in the proportions [0.7, 0.1, 0.1, 0.1]; each cell is 'busiest expert's share / tokens at their own expert'
 alpha         data seed 1         data seed 2         data seed 3
     0          70% / 100%          70% / 100%          70% / 100%
     1           50% / 80%           51% / 81%           55% / 85%
     3           61% / 91%           60% / 90%           59% / 89%
    10           34% / 39%           54% / 84%           49% / 78%
```

With $\alpha = 0$ the router does what the task asks: 100% of tokens reach their own expert, and the busiest expert takes 70% of the load, the share of kind 0. Any positive $\alpha$ lowers the busiest share (to 34% to 61% here) and, in the same runs, lowers the share of tokens at their own expert (to 39% to 91%): balance is bought with specialisation. The response is also *not smooth* in $\alpha$: the same dataset can land on a higher busiest share at $\alpha = 3$ than at $\alpha = 1$. The reason is the frozen $f$: when a token's argmax flips, $f$ jumps, and the loss changes in steps. Read the table as "small $\alpha$ barely changes the picture, larger $\alpha$ trades task fit for balance, and where you land at a given step is noisy". A real run averages over huge batches, which smooths this out.

### Change one thing and predict

Change the first line of the shares to `SHARES = [0.25, 0.25, 0.25, 0.25]`, so that all four kinds are equally common, and run again. **Before you run it**, predict the $\alpha = 10$ row.

<details>
<summary>Answer</summary>

With even data the task already gives an even load, so the auxiliary loss has nothing to fight. The run gives the same picture for every $\alpha$:

```text
80 tokens, kinds in the proportions [0.25, 0.25, 0.25, 0.25]; each cell is 'busiest expert's share / tokens at their own expert'
 alpha         data seed 1         data seed 2         data seed 3
     0          25% / 100%           26% / 99%          25% / 100%
     1          25% / 100%           26% / 99%          25% / 100%
     3          25% / 100%           25% / 98%          25% / 100%
    10          25% / 100%           25% / 98%          25% / 100%
```

The balancing term is costly only where the data are uneven. Real text is uneven (some kinds of token are far more common than others), which is why the coefficient has to be small.
</details>

### Step 2: Choose a capacity factor

Reuse the Section 3 formula and search a grid of factors for the smallest one that drops under 5% of the tokens, for three different requests of 64 tokens over 4 experts.

```python
import math

REQUESTS = {
    "even": [16, 16, 16, 16],
    "the Section 3 request": [3, 17, 18, 26],
    "one hot expert": [10, 10, 10, 34],
}
T = 64
print(f"{'request':<24} {'smallest factor with under 5% dropped':>38} {'dropped':>9} {'empty slots':>12} {'share of slots empty':>21}")
for name, counts in REQUESTS.items():
    for step in range(20, 61):
        factor = step * 0.05
        cap = math.ceil(factor * T / len(counts))
        dropped = sum(max(0, c - cap) for c in counts)
        if dropped / T < 0.05:
            empty = sum(max(0, cap - c) for c in counts)
            print(f"{name:<24} {factor:>38.2f} {dropped:>9} {empty:>12} {empty / (cap * len(counts)):>20.0%}")
            break
```

**Output:**

```text
request                   smallest factor with under 5% dropped   dropped  empty slots  share of slots empty
even                                                       1.00         0            0                   0%
the Section 3 request                                      1.40         3           31                  34%
one hot expert                                             1.90         3           63                  51%
```

A perfectly even request needs only factor 1.00 and wastes nothing. The Section 3 request (3, 17, 18, 26) needs 1.40 to get under 5% dropped, and by then 34% of the slots are empty. A single hot expert (34 of 64 tokens) needs 1.90 and leaves 51% of the slots empty. The price of tolerating imbalance is paid in padding, which is why the balancing loss is worth having: it lets the factor stay near 1.

### Step 3: Top-2 dispatch with GShard's random routing

GShard's Algorithm 1 gives each token its best two experts, lets all first choices claim slots first, and then dispatches to the second expert only with a probability tied to its gate weight. The program follows Algorithm 1 for one group of 64 tokens and 8 experts, with a deliberately skewed random router, and averages 300 groups. "Random 2nd" is the random routing rule on or off.

```python
import math
import random

E, S = 8, 64                                  # experts, tokens in one group


def softmax(row):
    top = max(row)
    ex = [math.exp(v - top) for v in row]
    z = sum(ex)
    return [v / z for v in ex]


def dispatch(logits, capacity, random_second, rng):
    """Group dispatch after GShard's Algorithm 1: first choices claim slots first, then second choices
    (only with probability 2*g2 when random routing is on). Returns how many experts each token got."""
    count = [0] * E
    got = [0] * len(logits)
    tops = []
    for row in logits:
        p = softmax(row)
        order = sorted(range(E), key=lambda e: -p[e])[:2]
        g1, g2 = p[order[0]], p[order[1]]
        tops.append((order[0], order[1], g2 / (g1 + g2)))
    for s, (e1, _, _) in enumerate(tops):                 # pass 1: first choices
        if count[e1] < capacity:
            got[s] += 1
        count[e1] += 1
    for s, (_, e2, w2) in enumerate(tops):                # pass 2: second choices
        if count[e2] < capacity and (not random_second or 2 * w2 > rng.random()):
            got[s] += 1
        count[e2] += 1                                    # as in Algorithm 1: the counter advances either way
    return got


rng = random.Random(0)
trials = 300
print(f"{S} tokens, {E} experts, top-2, a skewed router; averages over {trials} groups")
print(f"{'capacity factor':>15} {'capacity':>9} {'random 2nd':>11} {'both experts':>13} {'one expert':>11} {'no expert':>10} {'slots used':>11}")
for factor in (1.0, 1.25, 2.0):
    capacity = math.ceil(factor * 2 * S / E)
    for random_second in (False, True):
        sums = [0, 0, 0]
        used = 0
        for _ in range(trials):
            bias = [rng.gauss(0, 0.7) for _ in range(E)]          # a router that favours some experts
            logits = [[rng.gauss(0, 1.5) + bias[e] for e in range(E)] for _ in range(S)]
            got = dispatch(logits, capacity, random_second, rng)
            for g in got:
                sums[g] += 1
            used += sum(got)
        both, one, none = (v / trials for v in (sums[2], sums[1], sums[0]))
        print(f"{factor:>15} {capacity:>9} {'yes' if random_second else 'no':>11} {both:>13.1f} {one:>11.1f} {none:>10.1f} {used / trials:>11.1f}")
```

**Output:**

```text
64 tokens, 8 experts, top-2, a skewed router; averages over 300 groups
capacity factor  capacity  random 2nd  both experts  one expert  no expert  slots used
            1.0        16          no          36.5        25.9        1.6        98.9
            1.0        16         yes          22.7        38.5        2.8        83.9
           1.25        20          no          47.5        16.2        0.3       111.1
           1.25        20         yes          28.2        34.6        1.2        91.0
            2.0        32          no          61.5         2.5        0.0       125.5
            2.0        32         yes          37.9        26.0        0.0       101.9
```

Read the rows in pairs. At capacity factor 1.0 (16 slots per expert), without random routing, 36.5 of 64 tokens get both experts, 25.9 get one and 1.6 get none, using 98.9 of the 128 slots. With random routing, only 22.7 tokens get both experts and 38.5 get one, because many second choices are skipped, and the slots used drop to 83.9. That frees room, but at this factor the number of tokens that get *no* expert rose from 1.6 to 2.8: a token whose first choice is full and whose second choice is skipped by the coin flip has nothing left. At factor 2.0 nothing is ever fully dropped in either setting, and without the random rule nearly every token gets both experts (61.5). Random routing is therefore a capacity-saving tool for tight settings, with a cost in second-expert coverage, and the numbers depend on how skewed the router is: this one has expert biases of standard deviation 0.7 and logit noise of 1.5, both chosen for the example.

### Stretch

For the auxiliary loss with $N = 8$ experts, compute the value when 64 tokens split as `[8, 8, 8, 8, 8, 8, 8, 8]` with $P$ equal to $f$, and when they split as `[24, 8, 8, 8, 4, 4, 4, 4]` with $P$ equal to $f$. State what each says. No solution is given.

### What you should have noticed

The auxiliary loss is an even-load pressure, not an even-load guarantee: on its own it balanced a random router perfectly, but combined with a task that prefers uneven load it pulled the router away from the task. The capacity factor is a different kind of control, a budget in slots, and it trades dropped tokens for padding in a way you can compute before you train anything.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Scenario 1: You fine-tune an MoE model and the usual loss falls, but one expert receives 70% of the tokens. What do you check first?</b></summary>

**Analysis:** First confirm the balancing term is actually in the loss: read the config for the coefficient and make sure the forward pass returns router information (`output_router_logits` in the Transformers config is false in all three public models read above), and log $f_i$ and $P_i$ per layer. If it is on and the load is still skewed, the data may simply be uneven, as in Lab Step 1, where the task-only router put 70% of tokens on one expert because 70% of the data was of one kind. **Check to run:** log the auxiliary-loss value per layer; a value near 1.0 means balance, and for 4 experts a value near 4.0 means collapse onto one expert. Then compare the busiest expert's share with the share of the dominant kind in your data before changing the coefficient.
</details>

<details>
<summary><b>Scenario 2: A paper reports "capacity factor 1.25" and you cannot find that setting in the model's `config.json`. Is the config incomplete?</b></summary>

**Analysis:** No. The capacity factor is a property of the training and serving *system* (fixed-shape TPU programs in Switch and GShard), not of the weights. The three configs read above have no capacity field at all, and the Mixtral paper says its inference kernels handle experts that "get a variable number of tokens". **Check to run:** search the config for `capac` (the CLI section does), then ask whether your serving stack drops tokens or pads, because that decides whether the quality numbers in the paper apply to your deployment.
</details>

<details>
<summary><b>Scenario 3: You measure 8% dropped tokens in a Switch-style layer and someone proposes capacity factor 2.0 to "fix it". What does that cost, and what else could you do?</b></summary>

**Analysis:** Factor 2.0 would drop nothing but would double the slots, so half of the expert computation is padding when the load is even (Section 3 showed 64 of 128 slots empty). The alternative is to reduce the imbalance that causes the drops. **Check to run:** with your measured per-expert request counts, run the Step 2 search to see which factor gets under your tolerance and how many slots are empty at it, and compare with a re-run after raising the balancing coefficient. Keep in mind the Switch paper reports dropped tokens "typically < 1%" with a high enough auxiliary coefficient; 8% says the balancing is not working.
</details>

---

## Key takeaways

- **What does the Switch auxiliary loss compute?** $\alpha \cdot N \sum_i f_i P_i$, where $f_i$ is the fraction of tokens whose top choice is expert $i$ and $P_i$ is the mean router probability of expert $i$, so it is large when busy experts also get high probability.
- **What value does it take at perfect balance?** Without $\alpha$, exactly 1.0 for any number of experts, because $f_i = P_i = 1/N$ and the factor $N$ cancels the sum of $1/N$; routing everything to one of 4 experts scores 4.0.
- **Why is $f_i$ a constant in training?** It comes from an argmax with no gradient, so the router learns only through $P_i$.
- **What did training on the auxiliary loss alone do?** A random router that sent 9, 21, 24 and 10 tokens (loss 1.1361) sent exactly 16 to each expert after 200 steps (loss 1.0000), but only because there was no task to compete with.
- **What is expert capacity?** The number of tokens one expert accepts per batch, equal to the tokens per batch divided by the number of experts times the capacity factor; overflow tokens skip the layer via the residual connection.
- **What does the capacity factor trade?** Dropped tokens against wasted slots: on 3, 17, 18, 26 requested tokens, factor 1.0 dropped 13 of 64 (20.3%) and factor 2.0 dropped none but left 64 of 128 slots empty.
- **Where do you find a model's balancing setting?** In `config.json`: `router_aux_loss_coef` is 0.02 for Mixtral 8x7B, 0.001 for 8x22B and 0.01 for OLMoE-1B-7B, none of the three has a capacity field, and none of the three tells you what the publisher used for training.
- **Why must alpha stay small?** In the toy, any positive weight cut the share of tokens reaching their own expert (to 39% to 91%), so balance competes with specialisation, and Switch chose $10^{-2}$ after sweeping $10^{-1}$ to $10^{-5}$.

## Glossary: terms in one line

- **auxiliary (load-balancing) loss**: an extra training loss, lowest when tokens and router probability are spread evenly over experts.
- **$f_i$**: the fraction of a batch whose top choice is expert $i$; a constant in the gradient.
- **$P_i$**: the mean router probability given to expert $i$ over the batch; the part that carries gradient.
- **expert capacity**: the fixed number of token slots an expert has per batch.
- **capacity factor**: the multiplier on the even share (tokens per batch divided by experts) that sets the capacity.
- **dropped token**: a token that arrives at a full expert and skips that layer through the residual connection.
- **random routing (GShard)**: dispatching a token to its second expert only with a probability tied to that expert's gate weight, to save capacity.
- **expert collapse**: a router that sends most tokens to a few experts, starving the rest.

---

## Further Reading & Sources

- [Switch Transformers (Fedus, Zoph, Shazeer, 2021)](https://arxiv.org/abs/2101.03961) - Section 2.2: expert capacity, dropped tokens and the load-balancing loss (Equations 3 to 6), $\alpha = 10^{-2}$; Table 1 on capacity factors.
- [Outrageously Large Neural Networks (Shazeer et al., 2017)](https://arxiv.org/abs/1701.06538) - Section 4 on balancing expert utilization.
- [GShard (Lepikhin et al., 2020)](https://arxiv.org/abs/2006.16668) - Section 2.2 and Algorithm 1: expert capacity, auxiliary loss, random routing for the second expert.
- [Mixtral of Experts (Jiang et al., 2024)](https://arxiv.org/abs/2401.04088) - Section 2.1 on expert parallelism and load balancing, Section 5 on routing locality.
- [Mixtral-8x7B-v0.1 on the Hugging Face Hub](https://huggingface.co/mistralai/Mixtral-8x7B-v0.1) - `config.json` with `router_aux_loss_coef`.

---

## Next

Continue to **[14-mixtral-and-moe-in-practice](../14-mixtral-and-moe-in-practice/README.md)** to see Mixtral's configuration, what its router actually picks, and what MoE means for serving.
