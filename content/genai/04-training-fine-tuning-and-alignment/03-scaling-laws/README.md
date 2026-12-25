# Scaling Laws

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Scaling Laws:**
> **Held-out loss falls as a power law in model size, data and compute, a straight line on a log-log plot, and what you may do with that line is limited by how it was fitted.** Kaplan et al. (2020) measured exponents of about 0.076 for non-embedding parameters, 0.095 for tokens and 0.050 for compute on one dataset, one tokenizer and models from 768 to 1.5 billion parameters. Those numbers are measurements of that setup, not constants of nature: a later paper that changed the training schedule and fitted a loss floor reached a different allocation rule, and a fit without a floor, tried below on constructed data, predicted a loss of 0.4 where the truth could never go below 1.7.

---

After this lesson you can write down the Kaplan et al. laws and evaluate them, turn an exponent into "what does a 17% lower loss cost", fit a power law to your own runs with and without a loss floor and see how much the exponent moves, read the parameter count that a law actually uses (non-embedding, not total), and say what the 2020 paper fitted, what it extrapolated beyond its data, and what a 2022 paper changed. The numbers come from the paper text, from programs you can run, and from a small training run on this machine.

## 1. The question this lesson answers

Training a large model costs a large share of a project's budget and cannot be repeated. Before spending it, you would like to know what loss the run will reach, and whether a bigger model, more data or a longer run buys more. Scaling laws are the claim that small runs predict large ones. How good is that claim, what exactly was fitted, over what range, and what can you not conclude from it?

---

## 2. Visual Mental Models: Three Straight Lines and a Bottleneck

### Three single-factor laws

```mermaid
flowchart TD
    N["More parameters N, with data and compute unlimited"] -- "L(N) = (Nc/N)^0.076" --> L["Held-out loss L, in nats per token"]
    D["More tokens D, with a big enough model, early stopped"] -- "L(D) = (Dc/D)^0.095" --> L
    C["More compute C, spent on the best model size"] -- "L(Cmin) = (Cc/Cmin)^0.050" --> L
```

Each law holds *when the other two factors are not the bottleneck*, and each is a straight line on a log-log plot. Kaplan et al. (2020) fitted them on WebText2 (about 22 billion tokens), with a 50,257-token byte-pair vocabulary, a 1,024-token context and Transformers of 768 to 1.5 billion non-embedding parameters. Loss is cross-entropy in nats averaged over the context (Lesson 02). The constants $N_c = 8.8 \times 10^{13}$, $D_c = 5.4 \times 10^{13}$ and $C_c = 3.1 \times 10^{8}$ petaflop/s-days depend on the tokenizer and the data; the paper says so ("tokenization-dependent"). The exponents are the portable part, and even they come from one family of runs.

### One joint law: the smaller factor sets the loss

```mermaid
flowchart TD
    A["Model-size term: (Nc/N)^(aN/aD)"] --> S["Add the two terms"]
    B["Data term: Dc/D"] --> S
    S -- "raise to the power aD" --> L["L(N, D)"]
    L -- "D very large" --> O["only the model term is left: L(N)"]
    L -- "N very large" --> P["only the data term is left: L(D)"]
```

The paper's combined law is $L(N, D) = \left[ (N_c / N)^{\alpha_N / \alpha_D} + D_c / D \right]^{\alpha_D}$. Because the two terms add inside the brackets, the loss is limited by whichever is larger. Table 2 of the paper gives the fit as $\alpha_N = 0.076$, $\alpha_D = 0.103$, $N_c = 6.4 \times 10^{13}$ and $D_c = 1.8 \times 10^{13}$ (slightly different from the single-factor fits, which the paper notes). Section 4 evaluates this law on a grid.

### What a power law is, in one line

If $L \propto X^{-\alpha}$ then multiplying $X$ by 10 multiplies $L$ by $10^{-\alpha}$, whatever $X$ was: a constant *fraction* of the loss is removed per factor of 10. With $\alpha = 0.076$ that fraction is 16.1%, so every tenfold increase in parameters buys the same relative gain, and every one costs ten times as much. That is both the promise (smooth, predictable) and the cost (slow).

---

## 3. Worked Example: What Does a 17% Lower Loss Cost?

> [!NOTE]
> **A constructed scenario, not a real incident.** The team, its loss of 3.00 and its target of 2.50 are invented. The exponents are the paper's; the arithmetic is computed by the program below.

**Setup.** A model has a held-out loss of 3.00 and a team wants 2.50, a ratio of 0.8333. For a power law $L \propto X^{-\alpha}$, getting a loss ratio $r$ needs $X$ to grow by $r^{-1/\alpha}$. Only the exponent matters, not the unknown constant.

```python
import math

# CONSTRUCTED target: a team's model has validation loss 3.00 and wants 2.50 (a 16.7% reduction).
# Use only the EXPONENTS from Kaplan et al. (2020); a power law needs no other constant for a ratio.
start, goal = 3.00, 2.50
ratio = goal / start
print(f"loss ratio wanted: {ratio:.4f}")
for name, alpha in (("parameters N (alpha 0.076)", 0.076), ("tokens D (alpha 0.095)", 0.095), ("compute Cmin (alpha 0.050)", 0.050)):
    factor = ratio ** (-1 / alpha)                       # L ~ X^-alpha  =>  X2/X1 = (L2/L1)^(-1/alpha)
    print(f"  {name:<28} must grow by a factor of {factor:>10,.1f}")

# and the trade the other way: how much does the factor change if the exponent is 0.07 or 0.08 instead of 0.076?
print("\nsensitivity of the parameter factor to the exponent:")
for alpha in (0.070, 0.076, 0.080):
    print(f"  alpha = {alpha:.3f}  ->  factor {ratio ** (-1 / alpha):>8,.1f}")
```

**Output:**

```text
loss ratio wanted: 0.8333
  parameters N (alpha 0.076)   must grow by a factor of       11.0
  tokens D (alpha 0.095)       must grow by a factor of        6.8
  compute Cmin (alpha 0.050)   must grow by a factor of       38.3

sensitivity of the parameter factor to the exponent:
  alpha = 0.070  ->  factor     13.5
  alpha = 0.076  ->  factor     11.0
  alpha = 0.080  ->  factor      9.8
```

Reading the numbers: if only the parameters grow, they must grow 11.0 times; if only the data grows (and the model is big enough to use it), 6.8 times; if only compute grows, 38.3 times. These are different currencies, so they cannot be compared directly, but they show the shape: a 17% improvement is a factor of several in each resource, and the compute exponent is the flattest. The sensitivity block is the part to remember: moving the exponent from 0.076 to 0.070 or 0.080 changes the answer from 11.0 to 13.5 or 9.8, a swing of about 20% either way, from a change in the second decimal place. Exponents are measured with error, and a prediction that multiplies by a large factor inherits that error in the exponent.

**What goes wrong, and the fix.** The flaw is treating the fitted line as a law of nature and extrapolating beyond the range it was fitted on. The checks that do not catch it: a good fit on the range you have (any smooth curve fits), and a small residual. The checks that do: (1) leave out the largest runs, fit the rest, and predict them (Section 4 does this on constructed data); (2) compare fits with and without a floor term; (3) repeat with another random seed. A fit whose prediction changes a lot under any of these is not ready to be spent against.

---

## 4. Runnable Python Example: The Laws, and the Danger of Extrapolating a Fit

Both programs use only the standard library, so the Run button works. Outputs were pasted from runs.

### Program 1: Kaplan's laws, evaluated (`kaplan_laws.py`)

The constants are the paper's: Table 5 for the single-factor laws and Table 2 for the joint law. Section 1 shows what a power law means in relative terms, section 2 evaluates $L(N)$, section 3 evaluates the joint law on a grid of model and data sizes, and section 4 evaluates the paper's rule $D \gtrsim 5 \times 10^3 N^{0.74}$ for avoiding overfitting.

```python
import math

# Fits reported by Kaplan et al. (2020), Table 5 (single-factor laws) and Table 2 (the joint law)
aN, Nc = 0.076, 8.8e13            # L(N)  = (Nc/N)^aN        N in non-embedding parameters
aD, Dc = 0.095, 5.4e13            # L(D)  = (Dc/D)^aD        D in tokens
aC, Cc = 0.050, 3.1e8             # L(Cm) = (Cc/Cm)^aC       Cm in petaflop/s-days
aN2, aD2, Nc2, Dc2 = 0.076, 0.103, 6.4e13, 1.8e13          # L(N, D) = [ (Nc/N)^(aN/aD) + Dc/D ]^aD

L_N = lambda N: (Nc / N) ** aN
L_D = lambda D: (Dc / D) ** aD
L_C = lambda C: (Cc / C) ** aC
L_ND = lambda N, D: ((Nc2 / N) ** (aN2 / aD2) + Dc2 / D) ** aD2

print("1. What a power law says about 10x more of one thing (loss falls by a constant factor):")
for name, a in (("parameters N", aN), ("tokens D", aD), ("compute Cmin", aC)):
    f = 10 ** -a
    print(f"   10x {name:<13} multiplies the loss by {f:.3f} ({100 * (1 - f):.1f}% lower); halving the loss needs {2 ** (1 / a):,.0f}x")

print("\n2. L(N) evaluated at a few sizes (nats per token, the paper's WebText2 and its 50,257-token BPE):")
for N in (1e6, 1e7, 1e8, 1e9, 1e10, 1e11):
    note = "inside the fitted range" if N <= 1.5e9 else "OUTSIDE the range the paper fitted (768 to 1.5B)"
    print(f"   N = {N:>8.0e}   L(N) = {L_N(N):.3f}   {note}")

print("\n3. L(N, D): when is the data the limit?  (rows: parameters, columns: tokens)")
Ds = (1e8, 1e9, 1e10, 1e11)
print("   " + f"{'N / D':>9}" + "".join(f"{D:>9.0e}" for D in Ds) + f"{'N alone':>10}")
for N in (1e7, 1e8, 1e9, 1e10):
    print("   " + f"{N:>9.0e}" + "".join(f"{L_ND(N, D):>9.3f}" for D in Ds) + f"{L_ND(N, 1e18):>10.3f}")

print("\n4. The paper's rule to avoid overfitting: D >= 5e3 * N^0.74")
for N in (1e8, 1e9, 1e10, 1e11):
    D = 5e3 * N ** 0.74
    print(f"   N = {N:.0e}: D >= {D:.2e} tokens  ({D / N:.1f} tokens per parameter)")
```

**Output:**

```text
1. What a power law says about 10x more of one thing (loss falls by a constant factor):
   10x parameters N  multiplies the loss by 0.839 (16.1% lower); halving the loss needs 9,139x
   10x tokens D      multiplies the loss by 0.804 (19.6% lower); halving the loss needs 1,475x
   10x compute Cmin  multiplies the loss by 0.891 (10.9% lower); halving the loss needs 1,048,576x

2. L(N) evaluated at a few sizes (nats per token, the paper's WebText2 and its 50,257-token BPE):
   N =    1e+06   L(N) = 4.016   inside the fitted range
   N =    1e+07   L(N) = 3.371   inside the fitted range
   N =    1e+08   L(N) = 2.830   inside the fitted range
   N =    1e+09   L(N) = 2.376   inside the fitted range
   N =    1e+10   L(N) = 1.994   OUTSIDE the range the paper fitted (768 to 1.5B)
   N =    1e+11   L(N) = 1.674   OUTSIDE the range the paper fitted (768 to 1.5B)

3. L(N, D): when is the data the limit?  (rows: parameters, columns: tokens)
       N / D    1e+08    1e+09    1e+10    1e+11   N alone
       1e+07    3.647    3.345    3.296    3.291     3.291
       1e+08    3.514    2.957    2.788    2.765     2.762
       1e+09    3.485    2.794    2.420    2.331     2.319
       1e+10    3.479    2.753    2.233    1.997     1.947

4. The paper's rule to avoid overfitting: D >= 5e3 * N^0.74
   N = 1e+08: D >= 4.16e+09 tokens  (41.6 tokens per parameter)
   N = 1e+09: D >= 2.29e+10 tokens  (22.9 tokens per parameter)
   N = 1e+10: D >= 1.26e+11 tokens  (12.6 tokens per parameter)
   N = 1e+11: D >= 6.90e+11 tokens  (6.9 tokens per parameter)
```

Four readings. (1) Halving the loss would need about 9,139 times more parameters, 1,475 times more data or about a million times more compute, which is why the compute exponent looks small. (2) The $L(N)$ values for $N$ at and above $10^{10}$ are *outside the range the paper fitted* (it stopped at 1.5 billion non-embedding parameters), so they are extrapolations, and the program says so. (3) In the grid, a 10-million-parameter model gets almost nothing from more than $10^{9}$ tokens (3.296 at $10^{10}$ against 3.291 at infinity): it is parameter-limited. A $10^{10}$ model on $10^{8}$ tokens (3.479) is only 0.006 better than a $10^{9}$ model on the same data (3.485): it is data-limited. (4) The overfitting rule asks for 41.6 tokens per parameter at $10^8$ parameters, falling to 6.9 at $10^{11}$. That is a rule for *not overfitting* with a fixed budget of epochs and early stopping, not a rule for the best use of compute; Lesson 04 shows how it differs from the Chinchilla result.

### Program 2: fit a power law to constructed losses, then extrapolate (`fit_extrapolate.py`)

The data here are constructed, so the right answer is known. The true law has a loss floor: $L(N) = 1.7 + (N_c/N)^{0.34}$, with $N_c$ chosen so that $L(10^6) = 4.5$. Seven noisy "measurements" are drawn at sizes from $10^5$ to $10^8$. The program fits a plain power law (a straight line in log-log), then a power law plus a floor found by grid search, using only those seven points, and compares both with the truth at sizes beyond the data.

```python
import math, random

# CONSTRUCTED data: losses generated from a known law plus noise, so we know the right answer.
# Truth: L(N) = E + (Nc/N)^alpha with E = 1.7 (an irreducible part), alpha = 0.34, Nc chosen so that L(1e6) = 4.5
E, ALPHA = 1.7, 0.34
Nc = (4.5 - E) ** (1 / ALPHA) * 1e6
truth = lambda N: E + (Nc / N) ** ALPHA
rnd = random.Random(0)
sizes = [1e5, 3e5, 1e6, 3e6, 1e7, 3e7, 1e8]
data = [(N, truth(N) + rnd.gauss(0, 0.01)) for N in sizes]
print("measured (N, loss):", [(f"{N:.0e}", round(L, 3)) for N, L in data])

def fit_loglog(points):
    """Least squares of log L on log N: L = a * N^-b. Returns (a, b)."""
    xs = [math.log(N) for N, _ in points]; ys = [math.log(L) for _, L in points]
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
    return math.exp(my - slope * mx), -slope

def fit_with_floor(points):
    """Same, but with an unknown floor E: grid-search E and refit the power law to L - E."""
    best = None
    for k in range(0, 160):
        e = k * 0.01
        if any(L - e <= 0 for _, L in points): break
        a, b = fit_loglog([(N, L - e) for N, L in points])
        sse = sum((math.log(L - e) - math.log(a * N ** -b)) ** 2 for N, L in points)
        if best is None or sse < best[0]: best = (sse, e, a, b)
    return best[1:]

a, b = fit_loglog(data)
print(f"\nplain power law  L = {a:.2f} * N^-{b:.3f}   (true exponent {ALPHA}, but the truth has a floor of {E})")
e, a2, b2 = fit_with_floor(data)
print(f"power law + floor L = {e:.2f} + {a2:.1f} * N^-{b2:.3f}   (truth: floor {E}, exponent {ALPHA})")

print(f"\n{'N':>8}{'truth':>8}{'plain fit':>11}{'with floor':>12}   (fits use only N <= 1e8)")
for N in (1e8, 1e9, 1e10, 1e11, 1e12):
    print(f"{N:>8.0e}{truth(N):>8.3f}{a * N ** -b:>11.3f}{e + a2 * N ** -b2:>12.3f}")
```

**Output:**

```text
measured (N, loss): [('1e+05', 7.835), ('3e+05', 5.902), ('1e+06', 4.493), ('3e+06', 3.631), ('1e+07', 2.97), ('3e+07', 2.58), ('1e+08', 2.287)]

plain power law  L = 56.04 * N^-0.179   (true exponent 0.34, but the truth has a floor of 1.7)
power law + floor L = 1.59 + 239.0 * N^-0.318   (truth: floor 1.7, exponent 0.34)

       N   truth  plain fit  with floor   (fits use only N <= 1e8)
   1e+08   2.285      2.084       2.267
   1e+09   1.967      1.381       1.915
   1e+10   1.822      0.915       1.746
   1e+11   1.756      0.607       1.665
   1e+12   1.726      0.402       1.626
```

The plain power law fits the seven points tolerably and gets the exponent badly wrong (0.179 against the true 0.34), because it cannot represent a floor and flattens the curve to compensate. Inside the data range it is off by 0.2 at $10^8$ (2.084 against 2.285). Outside it, the error explodes: at $10^{10}$ it predicts a loss of 0.915 where the truth is 1.822, and at $10^{12}$ a loss of 0.402, which is below the floor of 1.7 that no model of this family can pass. The fit with a floor recovers an exponent of 0.318 and a floor of 1.59 and is off by 0.08 at $10^{10}$ (1.746 against 1.822) and 0.10 at $10^{12}$ (1.626 against 1.726), good enough to rank options, not to quote. The lesson is the one the papers drew: the choice of functional form decides the extrapolation, and a pure power law has no floor.

---

## 5. Practical CLI Workflows: Counting N Correctly, and a Small Scaling Run

These ran on this machine on 2026-12-24 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1, for the configuration reading only the standard library is needed.

### Step 1: which parameter count?

Kaplan et al. use the number of non-embedding parameters $N$, for which they give the approximation $12 \, n_{layer} d_{model}^2$. The program reads two public configs from the local Hugging Face cache and counts both ways.

```bash
python - <<'PY'
import glob, json, os
HUB = os.path.expanduser("~/.cache/huggingface/hub")
def cfg(repo):
    d = glob.glob(f"{HUB}/models--{repo.replace('/', '--')}/snapshots/*/config.json")[0]
    return json.load(open(d, encoding="utf8"))

# GPT-2 small: LayerNorm everywhere, biases everywhere, tied output head
g = cfg("gpt2"); d, n, V, ctx = g["n_embd"], g["n_layer"], g["vocab_size"], g["n_positions"]
embed = V * d + ctx * d
block = (d * 3 * d + 3 * d) + (d * d + d) + (d * 4 * d + 4 * d) + (4 * d * d + d) + 2 * (2 * d)
non_embed = n * block + 2 * d
print(f"GPT-2 small : total {embed + non_embed:>14,}  embedding {embed:>12,}  non-embedding {non_embed:>14,}  12*L*d^2 = {12 * n * d * d:>14,}")

# Llama 3 8B: RMSNorm, no biases, grouped-query attention, SwiGLU, output head NOT tied
c = cfg("NousResearch/Meta-Llama-3-8B"); d, n, V = c["hidden_size"], c["num_hidden_layers"], c["vocab_size"]
ffn, heads, kv = c["intermediate_size"], c["num_attention_heads"], c["num_key_value_heads"]
kvw = kv * (d // heads)
block = d * d + 2 * d * kvw + d * d + 3 * d * ffn + 2 * d
embed = 2 * V * d
non_embed = n * block + d
print(f"Llama 3 8B  : total {embed + non_embed:>14,}  embedding {embed:>12,}  non-embedding {non_embed:>14,}  12*L*d^2 = {12 * n * d * d:>14,}")
print(f"  a Llama 3 8B block has {(block - 2 * d) / (d * d):.2f} d^2 weights (GQA attention 2.50 + SwiGLU 10.50), not 12 d^2, so the shortcut is {100 * (12 * n * d * d / non_embed - 1):+.1f}% off")
PY
```

**Output:**

```text
GPT-2 small : total    124,439,808  embedding   39,383,808  non-embedding     85,056,000  12*L*d^2 =     84,934,656
Llama 3 8B  : total  8,030,261,248  embedding 1,050,673,152  non-embedding  6,979,588,096  12*L*d^2 =  6,442,450,944
  a Llama 3 8B block has 13.00 d^2 weights (GQA attention 2.50 + SwiGLU 10.50), not 12 d^2, so the shortcut is -7.7% off
```

For GPT-2 small the shortcut gives 84,934,656 against a real non-embedding count of 85,056,000, within 0.2%. The totals, 124,439,808 and 8,030,261,248, are the figures printed by the files' loaders, so the counting is right. For Llama 3 8B the shortcut is 7.7% low, because a block has 13 $d^2$ weights, not 12: the SwiGLU feed-forward layer of width 14,336 has three matrices (10.5 $d^2$) and grouped-query attention only 2.5 $d^2$. Two consequences. First, a "model size" on a scaling plot means different things in different papers, and 124M for GPT-2 includes 39 million embedding parameters (32%) that Kaplan's $N$ excludes. Second, the embedding share shrinks as models grow: 13.1% of Llama 3 8B is the vocabulary matrices, and about 1% of a 405B model (128,256 x 16,384 x 2 = 4.2 billion, if its output head is not tied to the input embedding).

### Step 2: a scaling run you can do on a laptop

The program trains 2-layer character-level Transformers of six widths (16 to 128) on the Python documentation text (540,933 characters, vocabulary 118) for 600 steps each, with batches of 32 sequences of 64 characters (1,228,800 tokens per run), the same cosine schedule, and two seeds per width. Every run sees the same number of tokens, so differences are from the model size. The reported loss is on held-out text.

```python
import math, sys, time, torch, torch.nn as nn, torch.nn.functional as F
import pydoc_data.topics

torch.set_num_threads(2)
text = "\n".join(pydoc_data.topics.topics[k] for k in sorted(pydoc_data.topics.topics))
chars = sorted(set(text)); V = len(chars); stoi = {c: i for i, c in enumerate(chars)}
data = torch.tensor([stoi[c] for c in text]); split = int(0.9 * len(data)); train, val = data[:split], data[split:]
T, L, B, STEPS = 64, 2, 32, 600
print(f"python {sys.version.split()[0]}, torch {torch.__version__}: {len(text):,} characters, V = {V}, {STEPS} steps x {B} x {T} = {STEPS * B * T:,} tokens per run")

class Block(nn.Module):
    def __init__(s, D, H):
        super().__init__(); s.D, s.H = D, H
        s.ln1, s.ln2 = nn.LayerNorm(D), nn.LayerNorm(D); s.qkv, s.proj = nn.Linear(D, 3 * D), nn.Linear(D, D)
        s.mlp = nn.Sequential(nn.Linear(D, 4 * D), nn.GELU(), nn.Linear(4 * D, D))
    def forward(s, x):
        b, t, _ = x.shape
        q, k, v = s.qkv(s.ln1(x)).view(b, t, 3, s.H, s.D // s.H).permute(2, 0, 3, 1, 4)
        x = x + s.proj(F.scaled_dot_product_attention(q, k, v, is_causal=True).transpose(1, 2).reshape(b, t, s.D))
        return x + s.mlp(s.ln2(x))
class LM(nn.Module):
    def __init__(s, D):
        super().__init__(); s.tok, s.pos = nn.Embedding(V, D), nn.Embedding(T, D)
        s.blocks = nn.Sequential(*[Block(D, 4) for _ in range(L)]); s.ln, s.head = nn.LayerNorm(D), nn.Linear(D, V)
    def forward(s, ids): return s.head(s.ln(s.blocks(s.tok(ids) + s.pos(torch.arange(ids.shape[1])))))

def batch(src, g):
    ix = torch.randint(len(src) - T - 1, (B,), generator=g)
    return torch.stack([src[i:i + T] for i in ix]), torch.stack([src[i + 1:i + T + 1] for i in ix])

def run(D, seed):
    torch.manual_seed(seed); g = torch.Generator().manual_seed(seed)
    m = LM(D); n = sum(p.numel() for p in m.blocks.parameters())              # non-embedding parameters
    opt = torch.optim.AdamW(m.parameters(), lr=3e-3)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, STEPS, eta_min=3e-4)
    for _ in range(STEPS):
        x, y = batch(train, g); loss = F.cross_entropy(m(x).reshape(-1, V), y.reshape(-1))
        opt.zero_grad(); loss.backward(); opt.step(); sched.step()
    gv = torch.Generator().manual_seed(999); tot = 0.0
    with torch.no_grad():
        for _ in range(30):
            x, y = batch(val, gv); tot += F.cross_entropy(m(x).reshape(-1, V), y.reshape(-1)).item()
    return n, tot / 30

print(f"{'width':>5}{'non-embedding params':>22}{'seed 0 val loss':>17}{'seed 1 val loss':>17}", flush=True)
for D in (16, 32, 48, 64, 96, 128):
    n, a = run(D, 0); _, b = run(D, 1)
    print(f"{D:>5}{n:>22,}{a:>17.3f}{b:>17.3f}", flush=True)
```

**Output:**

```text
python 3.13.14, torch 2.16.0+cpu: 540,933 characters, V = 118, 600 steps x 32 x 64 = 1,228,800 tokens per run
width  non-embedding params  seed 0 val loss  seed 1 val loss
   16                 6,560            2.449            2.482
   32                25,408            2.313            2.322
   48                56,544            2.132            2.127
   64                99,968            1.919            1.933
   96               223,680            1.644            1.673
  128               396,544            1.548            1.552
```

The held-out loss falls from about 2.47 (6,560 non-embedding parameters) to about 1.55 (396,544), and the two seeds agree to within 0.04 at every size, so the ordering is real. It is a falling curve, but is it a straight line in log-log? The next program takes the table above (copied in as data) and asks.

### Step 3: fit it, and see how straight the line is

```python
import math

# The table printed by the scaling run in this lesson: non-embedding parameters and held-out loss for two seeds
RUNS = [(6560, 2.449, 2.482), (25408, 2.313, 2.322), (56544, 2.132, 2.127),
        (99968, 1.919, 1.933), (223680, 1.644, 1.673), (396544, 1.548, 1.552)]

def fit_loglog(points):
    xs = [math.log(N) for N, _ in points]; ys = [math.log(L) for _, L in points]
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
    return math.exp(my - slope * mx), -slope

def fit_with_floor(points):
    best = None
    for k in range(0, 160):
        e = k * 0.01
        if any(L - e <= 0 for _, L in points): break
        a, b = fit_loglog([(N, L - e) for N, L in points])
        sse = sum((math.log(L - e) - math.log(a * N ** -b)) ** 2 for N, L in points)
        if best is None or sse < best[0]: best = (sse, e, a, b)
    return best[1:]

for label, pick in (("seed 0", lambda r: r[1]), ("seed 1", lambda r: r[2]), ("mean of seeds", lambda r: (r[1] + r[2]) / 2)):
    pts = [(r[0], pick(r)) for r in RUNS]
    a, b = fit_loglog(pts); e, a2, b2 = fit_with_floor(pts)
    print(f"{label:<14} plain power law: exponent {b:.3f}   with a floor: exponent {b2:.3f}, floor {e:.2f}")

# the slope between neighbouring sizes: a straight line in log-log would have the same slope everywhere
mean = [(r[0], (r[1] + r[2]) / 2) for r in RUNS]
print("\nlocal exponent between neighbouring sizes (mean of the two seeds):")
for (n0, l0), (n1, l1) in zip(mean, mean[1:]):
    print(f"  {n0:>8,} -> {n1:>8,}: {math.log(l0 / l1) / math.log(n1 / n0):.3f}")

# leave the largest model out, fit the other five, and predict it
pts = [(r[0], (r[1] + r[2]) / 2) for r in RUNS]
train, (N_last, L_last) = pts[:-1], pts[-1]
a, b = fit_loglog(train); e, a2, b2 = fit_with_floor(train)
print(f"\nheld out: N = {N_last:,}, measured loss {L_last:.3f}")
print(f"  plain power law fitted on the other five predicts {a * N_last ** -b:.3f}   (error {a * N_last ** -b - L_last:+.3f})")
print(f"  power law with floor predicts                     {e + a2 * N_last ** -b2:.3f}   (error {e + a2 * N_last ** -b2 - L_last:+.3f})")
print(f"\nfor reference, Kaplan et al. fitted an exponent of 0.076 on WebText2 with models up to 1.5B parameters")
```

**Output:**

```text
seed 0         plain power law: exponent 0.120   with a floor: exponent 0.120, floor 0.00
seed 1         plain power law: exponent 0.120   with a floor: exponent 0.120, floor 0.00
mean of seeds  plain power law: exponent 0.120   with a floor: exponent 0.120, floor 0.00

local exponent between neighbouring sizes (mean of the two seeds):
     6,560 ->   25,408: 0.046
    25,408 ->   56,544: 0.106
    56,544 ->   99,968: 0.176
    99,968 ->  223,680: 0.186
   223,680 ->  396,544: 0.118

held out: N = 396,544, measured loss 1.550
  plain power law fitted on the other five predicts 1.638   (error +0.088)
  power law with floor predicts                     1.638   (error +0.088)

for reference, Kaplan et al. fitted an exponent of 0.076 on WebText2 with models up to 1.5B parameters
```

A plain power law fitted to the six points has an exponent of 0.120, the same for either seed, which is higher than Kaplan et al.'s 0.076 (their models were 3,000 times larger, trained to near convergence on far more data, with a different tokenizer, so the number does not transfer in either direction). The grid search for a floor chose a floor of 0.00: with this range of sizes the data do not call for one. But the line is not straight. The local exponent between neighbours is 0.046, then 0.106, 0.176, 0.186 and 0.118: the loss falls slowly at the very smallest sizes, fastest in the middle, and more slowly again at the largest. When one fit is made to such a curve its exponent is an average of a changing slope, and extrapolating that average is a guess about which part of the curve you are on. The leave-one-out test shows the cost: fitted on the five smaller models, the line predicts 1.638 for the largest, which actually reached 1.550, an error of 0.088, more than 20 times the seed-to-seed difference at that size (0.004). Two likely reasons are that the largest model, with 600 steps, is not trained to the point where size is the only limit, and that the smallest models are too small to be in the power-law regime at all; this run does not separate them. This is one run on one machine, on character-level text, and is not evidence for or against Kaplan's exponents; it is evidence that a fit made on a narrow range of small models is fragile.

<!-- play: genai-power-law-fit -->

---

## 6. Going Deeper: What the Papers Claim, and What Came Next

**The Kaplan et al. findings.** Beyond the three laws and the joint law, the paper reports that the performance penalty from too little data depends on the ratio $N^{0.74}/D$, so that "every time we increase the model size 8x, we only need to increase the data by roughly 5x"; that large models are more sample-efficient than small ones; and that, for a fixed compute budget, the best strategy is to train very large models and stop "significantly short of convergence". Their compute-efficient fits (Table 6) give $N_{opt} = 1.3 \times 10^{9} \, C_{min}^{0.73}$, $D_{opt} = 2 \times 10^{10} \, C_{min}^{0.27}$ (with $C_{min}$ in petaflop/s-days), and batch and step counts that barely grow. The practical reading in 2020 was: spend extra compute mostly on a bigger model. GPT-3 followed that recipe (175 billion parameters on 300 billion tokens).

**What Hoffmann et al. changed (2022).** They trained over 400 models from 70 million to over 16 billion parameters on 5 to 500 billion tokens and found a different allocation: parameters and tokens should grow in about equal proportions, each exponent about 0.5 (their three methods gave 0.50, 0.49 and 0.46 for parameters, against 0.73 for Kaplan). They name two differences from the earlier work. Kaplan et al. used a fixed number of training tokens and a fixed learning-rate schedule for all models, so intermediate losses of a long schedule overstate what a shorter, properly decayed run would reach; Hoffmann et al. set the cosine schedule's length to match the training tokens. And their models are larger, with the majority above 500 million parameters, where they saw some curvature in the loss-compute frontier. Lesson 04 is about the consequences.

**The parametric form.** Hoffmann et al. also fitted $L(N, D) = E + A/N^{\alpha} + B/D^{\beta}$ with $E = 1.69$, $A = 406.4$, $B = 410.7$, $\alpha = 0.34$, $\beta = 0.28$. They describe the first term as the loss of an ideal model on the true distribution, "the entropy of natural text", and the other two as the penalties for finite model size and finite data. This is the floor term that Program 2 shows a plain power law lacks. The constants belong to their data and tokenizer, as Kaplan's did.

**Scaling laws in an industrial pipeline.** The Llama 3 paper fits IsoFLOPs curves for budgets between $6 \times 10^{18}$ and $10^{22}$ FLOPs with models of 40 million to 16 billion parameters, takes the minimum of a second-degree polynomial at each budget, and fits a power law for the optimal token count, $N^{\star}(C) = A\, C^{\alpha}$ with $(\alpha, A) = (0.53, 0.29)$. It reports that extrapolating to $3.8 \times 10^{25}$ FLOPs suggests "a 402B parameter model on 16.55T tokens", and that the IsoFLOPs curves get flatter near the minimum as budgets grow, which is why the final choice of 405B parameters was robust. A caution about reproducing it: with the printed constants and $C = 3.8 \times 10^{25}$, the formula gives $0.29 \times (3.8 \times 10^{25})^{0.53} = 1.05 \times 10^{13}$ tokens, 10.5 trillion rather than 16.55 trillion. An exponent printed to two digits cannot reproduce a value extrapolated across seven orders of magnitude: changing 0.53 to 0.54 multiplies the result by $(3.8 \times 10^{25})^{0.01} = 1.8$. Llama 3 also used the same machinery to relate loss to benchmark accuracy, with two stages: compute-optimal loss against FLOPs, then loss against accuracy.

**When the data runs out.** Muennighoff et al. (2023) trained over 400 models, from 10 million to 9 billion parameters, for up to 1,500 epochs. They found that repeating data is worth less than fresh data but that the loss difference for a few epochs is negligible: an 8.7 billion parameter model trained for four epochs (44 billion unique tokens) finished with only 0.5% higher validation loss than the same model on 178 billion unique tokens, with returns diminishing quickly beyond about 16 epochs. Kaplan's law and Hoffmann's law both assume fresh tokens.

**What the laws do not say.** They predict next-token loss on a held-out distribution. They do not say what capabilities appear, whether a benchmark score will follow the loss smoothly, or whether the next architecture will fall on the same line. The Llama 3 authors list the first of those as a challenge ("existing scaling laws typically predict only next-token prediction loss rather than specific benchmark performance") and the second ("scaling laws can be noisy and unreliable because they are developed based on pre-training runs conducted with small compute budgets").

---

## 7. Hands-On Lab: Fit, Extrapolate, Distrust

**Goal.** By the end you will have evaluated the Kaplan laws and turned an exponent into a resource factor, fitted constructed data with and without a floor and measured the extrapolation error, counted parameters the way the papers do, and repeated the fit on your own small scaling run, with two seeds, to see how much the exponent moves.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Step 3 reads two cached configs. Step 4 needs `torch`; use a virtual environment.

### Step 1: from exponent to factor

Run the worked example, then change the target loss to 2.0 (a ratio of 0.667) and predict the parameter factor before running.

### Change one thing and predict

With `goal = 2.00` and the parameter exponent 0.076, **predict** the factor by which $N$ must grow. Then predict the factor for $\alpha_N = 0.070$.

<details>
<summary>Answer</summary>

$r = 2.00 / 3.00 = 0.6667$, and $r^{-1/0.076} = e^{0.4055 / 0.076} = e^{5.335} = 207.5$, about 208 times more parameters. For $\alpha_N = 0.070$ the factor is $e^{0.4055 / 0.070} = e^{5.793} = 328$. A change of 0.006 in the exponent changes the answer by 58%, because the factor is exponential in $1/\alpha$. The further you extrapolate, the less the second decimal place of the exponent can be trusted.
</details>

### Step 2: the floor

Run Program 2, then change the noise `rnd.gauss(0, 0.01)` to `rnd.gauss(0, 0.05)` and rerun. **Predict** whether the floor fit still recovers an exponent near 0.34. Then change the largest training size from $10^8$ to $10^7$ (drop the last point) and see what happens to both fits.

### Step 3: count the parameters

Run the program of Section 5, step 1. Add Qwen2.5-0.5B's config (`hidden_size` 896, 24 layers, 14 query heads, 2 key-value heads, an intermediate size of 4,864, a vocabulary of 151,936 tied embeddings and biases on the query, key and value projections, as in its `config.json`) and compare your count with 494,032,768, the total reported by its loader in Lesson 00. It should match exactly.

### Step 4: your own scaling run

Run Section 5, step 2, copy your table into the program of step 3 and run it. Report the exponent for seed 0, seed 1 and the mean, the local exponents between neighbouring sizes, and the leave-the-largest-out error. Compare the exponent with Kaplan's 0.076 and with the 0.34 of the Chinchilla parametric fit, remembering that those are for other data, models of other sizes and a different tokenizer. Then decide how wide a size range you would need before you trusted an extrapolation.

### Stretch

Repeat the scaling run with 1,200 steps instead of 600 and see whether the larger models' advantage grows. Which regime of $L(N, D)$ were you in at 600 steps? No solution is given.

### What you should have noticed

A power law is an economical summary and a dangerous extrapolator. It tells you how much a factor of ten buys and how slowly it buys it. Two things set its reliability: whether the range you fitted covers the range you care about, and whether the functional form allows what you know must be true, such as a floor. The exponent itself is a measured quantity with an error bar, and the factors it implies are exponential in its inverse.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A fit on five small runs predicts the big run.</b></summary>

**Situation.** A team has five runs of 10M to 300M parameters, fits a straight line in log-log, and predicts a loss for a run 100 times larger.

**Question.** What do you check before spending the budget?

**Answer.** Hold out the largest of the five runs and predict it from the other four; if the error is as large as the improvement you hope to buy, the fit is not usable. Refit with a floor term and compare the predictions; if they differ by more than the effect you care about, the answer depends on the functional form (as in Program 2). Repeat the smallest runs with a second seed to see the noise. Check that the learning-rate schedule length matched the token count in every run, since Hoffmann et al. showed that mismatch biases the loss curves.
</details>

<details>
<summary><b>Checkpoint 2: A paper's "model size" does not match the checkpoint's parameter count.</b></summary>

**Situation.** A scaling plot labels a model "124M" and your own count of the same checkpoint's non-embedding parameters is 85M.

**Question.** Who is right?

**Answer.** Both, for different definitions. The GPT-2 small total is 124,439,808 parameters, 39,383,808 of which are embeddings (Step 1). Kaplan et al. count non-embedding parameters, 85,056,000 for this model. Always say which count a plot uses, and recount from the config for any model you are comparing, because the $12 n d^2$ shortcut is 7.7% low for Llama 3 8B.
</details>

<details>
<summary><b>Checkpoint 3: The dataset is smaller than the law asks for.</b></summary>

**Situation.** The scaling law says a 10B model wants 200B tokens and the team has 50B unique tokens.

**Question.** What are the options and what do the papers say?

**Answer.** Train on the data for several epochs, or use a smaller model. Muennighoff et al. found the loss for up to about four epochs is within 0.5% of fresh data for their 8.7B model, and returns fall sharply beyond about 16 epochs. Kaplan's rule $D \gtrsim 5 \times 10^3 N^{0.74}$ is for avoiding overfitting, not for the best loss; check on a held-out set that the validation loss is still falling when you repeat. Deduplicate first, since repeated *documents* already inside the corpus count as epochs you did not plan (Lesson 01).
</details>

---

## Key takeaways

- **What do scaling laws say?** Held-out loss falls as a power law in non-embedding parameters (exponent 0.076), tokens (0.095) and compute (0.050) in Kaplan et al.'s fits, a constant fraction per factor of ten.
- **What does an exponent cost?** Halving the loss needs about 9,139 times more parameters, 1,475 times more data or about a million times more compute under those exponents.
- **How sensitive are the predictions?** To reach a loss ratio of 0.8333 the parameters must grow 11.0 times at exponent 0.076, 13.5 times at 0.070 and 9.8 times at 0.080.
- **Over what range were they fitted?** 768 to 1.5 billion non-embedding parameters on about 22 billion tokens of WebText2, so a 175-billion-parameter prediction is an extrapolation.
- **Why does a floor term matter?** On constructed data with a floor of 1.7, a plain power law predicted a loss of 0.402 at $10^{12}$ parameters while the version with a floor predicted 1.626, against a truth of 1.726.
- **How straight was a real small run?** In the 6-width run the local exponent between neighbouring sizes was 0.046, 0.106, 0.176, 0.186 and 0.118, a single fit gave 0.120, and predicting the largest model from the other five was off by 0.088.
- **Which parameter count do the laws use?** Non-embedding: 85,056,000 for GPT-2 small, whose total is 124,439,808, and the $12 n d^2$ shortcut is 7.7% low for Llama 3 8B.
- **What changed in 2022?** Hoffmann et al. matched the schedule to the token count, used larger models, and found parameters and tokens should grow in equal proportion, with exponents near 0.5 instead of 0.73 and 0.27.
- **What is the Llama 3 caution?** An exponent printed as 0.53 gives 10.5 trillion tokens at $3.8 \times 10^{25}$ FLOPs, not the paper's 16.55 trillion, because a change of 0.01 in the exponent changes the extrapolation by a factor of 1.8.

## Glossary: terms in one line

- **power law**: a relation $y \propto x^{-\alpha}$, a straight line on a log-log plot.
- **non-embedding parameters**: all parameters except the token and position embeddings (and, conventionally, the output head), the $N$ of Kaplan et al.
- **compute-optimal**: the model size and token count that minimise loss for a fixed compute budget.
- **irreducible loss**: the floor $E$ that no model of any size reaches, the entropy of the text.
- **IsoFLOPs curve**: loss against model size at a fixed compute budget, whose minimum marks the best size.
- **petaflop/s-day**: $8.64 \times 10^{19}$ floating-point operations, the unit of the Kaplan and GPT-3 papers.
- **extrapolation**: predicting outside the range of the fitted data, where a fit can fail badly.
- **epoch**: one pass over the training tokens; repeated epochs are worth less than fresh data.

---

## Further Reading & Sources

All of these were opened for this lesson.

- [Scaling Laws for Neural Language Models (Kaplan et al., 2020)](https://arxiv.org/abs/2001.08361) - Table 5 (the fitted laws), Table 2 (the joint law), Table 6 (compute-efficient values), Sections 1 and 4, Equation 4.4.
- [Training Compute-Optimal Large Language Models (Hoffmann et al., 2022)](https://arxiv.org/abs/2203.15556) - Section 2 (differences from Kaplan et al.), Table 2 (exponents), Equation 10 (the parametric fit) and Appendix D.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - Section 3.2.1 (scaling laws, IsoFLOPs fits, the 402B and 16.55T figures).
- [Scaling Data-Constrained Language Models (Muennighoff et al., 2023)](https://arxiv.org/abs/2305.16264) - the effect of repeated epochs and the 8.7B four-epoch result.
- [Language Models are Few-Shot Learners (Brown et al., 2020)](https://arxiv.org/abs/2005.14165) - GPT-3 as a model trained in the Kaplan regime.
- Config files read in Section 5: [openai-community/gpt2](https://huggingface.co/openai-community/gpt2) and [NousResearch/Meta-Llama-3-8B](https://huggingface.co/NousResearch/Meta-Llama-3-8B).

---

## Next

Continue to **[04-compute-budgets-and-chinchilla-optimality](../04-compute-budgets-and-chinchilla-optimality/README.md)** to turn these laws into a decision: for a fixed compute budget, how large a model and how many tokens.
