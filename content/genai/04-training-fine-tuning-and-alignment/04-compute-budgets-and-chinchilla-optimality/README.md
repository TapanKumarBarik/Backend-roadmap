# Compute Budgets and Chinchilla Optimality

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Compute Budgets:**
> **Training costs about $6ND$ FLOPs, so a budget fixes the product of parameters and tokens, and the question is how to split it.** Hoffmann et al. (2022) found that, for minimum training loss, parameters and tokens should grow in equal proportion, which their Table 3 turns into roughly 20 tokens per parameter. That is the optimum for *training compute only*. A model that will answer billions of requests is cheaper over its life if it is smaller and trained far past that point: Llama 3 8B saw about 1,875 tokens per parameter, 94 times the Chinchilla ratio, and the loss near the optimum is flat enough that the choice costs little.

---

After this lesson you can estimate training compute from parameters and tokens, find the compute-optimal model size and token count for a budget from three published rules and see why they disagree, read the "20 tokens per parameter" rule off its source table and say what the paper does and does not claim, price the extra training compute of an over-trained model against its serving savings, and run a small iso-compute experiment of your own. The numbers come from the Kaplan, Hoffmann, Llama 3 and Sardana papers, from programs that apply their formulas, and from a small training run on this machine.

## 1. The question this lesson answers

Suppose you have exactly 10 to the power 22 floating-point operations to spend on training. You can build a small model and train it for a very long time, or a large one for a short time; the product $N \times D$ is fixed. Which split gives the best model? And is "best model for the training budget" even the right question, if the model will be used for years?

---

## 2. Visual Mental Models: One Budget, Many Splits

### The budget fixes a curve, and the loss has a minimum along it

```mermaid
flowchart TD
    C["Budget C = 6 N D"] -- "pick N" --> S["D = C / (6 N) follows"]
    S --> L["Predicted loss for this (N, D)"]
    L -- "small N, long run" --> A["data-rich, capacity-limited"]
    L -- "large N, short run" --> B["capacity-rich, data-limited"]
    A --> M["The minimum is in between"]
    B --> M
```

For every model size $N$ the budget fixes the number of tokens $D = C/(6N)$, so the possible runs form a one-dimensional family. A model that is too small cannot use the tokens it sees; one that is too large is trained on too few tokens to use its capacity. The loss along the family is U-shaped, and the question is where the bottom is and how flat it is. The estimate $C \approx 6ND$ counts two FLOPs per parameter per token for the forward pass and four for the backward pass, and ignores the attention-score terms that grow with context length (Kaplan et al. note that this is small when $d_{model} \gg n_{ctx}/12$).

### Three ways to find the bottom

```mermaid
flowchart TD
    A1["Approach 1: for each model size, take the lowest loss at each compute level"] --> R["Exponents a, b in N ~ C^a and D ~ C^b"]
    A2["Approach 2: at fixed compute, fit a parabola of loss against model size"] --> R
    A3["Approach 3: fit L = E + A/N^alpha + B/D^beta to all runs, then minimise"] --> R
```

Hoffmann et al. trained more than 400 models of 70 million to over 16 billion parameters on 5 to 500 billion tokens and applied three methods to the same runs. The exponents they report for $N_{opt} \propto C^a$ are 0.50, 0.49 and 0.46, and for $D_{opt} \propto C^b$ 0.50, 0.51 and 0.54, against Kaplan et al.'s 0.73 and 0.27. All three give "approximately equal proportions"; the third predicts smaller models than the other two at large budgets, and the paper says so.

---

## 3. Worked Example: One Budget, Five Choices

> [!NOTE]
> **A constructed scenario, not a real incident.** The team and its budget are invented. The predicted losses come from the Hoffmann et al. fitted formula, which was fitted on models up to 16 billion parameters and 500 billion tokens; for the largest and smallest options below it is being used outside that range, so treat the output as an illustration.

**Setup.** A team has $10^{22}$ FLOPs. For each model size, $D = C/(6N)$. The program evaluates the paper's fitted loss $L(N, D) = 1.69 + 406.4/N^{0.34} + 410.7/D^{0.28}$ and, for a column the paper does not discuss, the FLOPs needed to serve $10^{12}$ tokens (two FLOPs per parameter per token, forward only).

```python
import math

E, A, B, ALPHA, BETA = 1.69, 406.4, 410.7, 0.34, 0.28          # Hoffmann et al. (2022), Equation 10
loss = lambda N, D: E + A / N ** ALPHA + B / D ** BETA

# CONSTRUCTED: a team has a training budget of 1e22 FLOPs and must choose a model size.
C = 1e22
print(f"budget C = {C:.0e} FLOPs, so D = C / (6 N) tokens for a model of N parameters\n")
print(f"{'option':<26}{'N':>8}{'tokens D':>11}{'D / N':>7}{'predicted loss':>16}{'FLOPs to serve 1e12 tokens':>28}")
for label, N in (("3B: small, long run", 3e9), ("6B", 6e9), ("9.1B: D = 20 N", math.sqrt(C / 120)), ("15B", 15e9), ("30B: large, short run", 30e9)):
    D = C / (6 * N)
    print(f"{label:<26}{N / 1e9:>7.1f}B{D / 1e9:>10.0f}B{D / N:>7.0f}{loss(N, D):>16.3f}{2 * N * 1e12:>28.2e}")
```

**Output:**

```text
budget C = 1e+22 FLOPs, so D = C / (6 N) tokens for a model of N parameters

option                           N   tokens D  D / N  predicted loss  FLOPs to serve 1e12 tokens
3B: small, long run           3.0B       556B    185           2.145                    6.00e+21
6B                            6.0B       278B     46           2.139                    1.20e+22
9.1B: D = 20 N                9.1B       183B     20           2.146                    1.83e+22
15B                          15.0B       111B      7           2.163                    3.00e+22
30B: large, short run        30.0B        56B      2           2.204                    6.00e+22
```

Reading the table. The fitted formula puts the best choice near 6 billion parameters (2.139), but 3 billion parameters on 556 billion tokens (2.145) and the "20 tokens per parameter" model of 9.1 billion (2.146) are within 0.007 of it. The difference between the best and the worst reasonable choice (3B to 15B) is 0.024 in loss. Only at the extremes does the loss clearly suffer: 30 billion parameters on 56 billion tokens scores 2.204, 0.065 worse. Meanwhile the serving column differs by a factor of 3 between the 3B and 9.1B options. If the model will be served, that factor can matter more than a loss difference of 0.001. This flatness near the bottom is not an accident of one formula: the Llama 3 paper reports that its IsoFLOPs curves "become flatter around the minimum as the compute budget increases", so "performance of the flagship model is relatively robust to small changes in the trade-off between model size and training tokens".

**What goes wrong, and the fix.** The flaw is treating "compute-optimal" as a single number to hit exactly. The checks that do not catch it: matching 20 tokens per parameter, which says nothing about serving cost or about a model that will be used for years. The checks that do: (1) draw the loss against $N$ at your own budget, as in Section 4 and the lab, and see how wide the flat region is; (2) add the serving cost explicitly; (3) check that the data exists, since an optimum of 3 trillion tokens is no use with 300 billion good tokens (Lesson 03 on repeated epochs).

---

## 4. Runnable Python Example: Three Rules, One Curve, and the Price of Over-Training

All four programs use only the standard library, so the Run button works. Outputs were pasted from runs.

### Program 1: what each published rule recommends (`allocator.py`)

Four ways to turn a budget into $(N, D)$: Kaplan et al.'s Table 6 power laws ($N = 1.3 \times 10^9\, C_{min}^{0.73}$, $D = 2 \times 10^{10}\, C_{min}^{0.27}$ with $C_{min}$ in petaflop/s-days), a log-log interpolation of Hoffmann et al.'s Table 3, the closed-form minimum of their fitted loss with the constants as printed, and the plain rule $D = 20N$. It is run at four budgets: $10^{21}$ FLOPs (the paper's head-to-head), GPT-3's, Gopher's and Llama 3 405B's.

```python
import math

PF_DAY = 8.64e19

# Hoffmann et al. (2022), Table 3 (Approach 1): parameters, FLOPs, training tokens at the compute-optimal point
TABLE3 = [(400e6, 1.92e19, 8.0e9), (1e9, 1.21e20, 20.2e9), (10e9, 1.23e22, 205.1e9), (67e9, 5.76e23, 1.5e12),
          (175e9, 3.85e24, 3.7e12), (280e9, 9.90e24, 5.9e12), (520e9, 3.43e25, 11.0e12), (1e12, 1.27e26, 21.2e12), (10e12, 1.30e28, 216.2e12)]

def interpolate_table3(C):
    """Log-log interpolation (or extrapolation) between the rows of Table 3."""
    pts = [(math.log(c), math.log(n), math.log(d)) for n, c, d in TABLE3]
    lc = math.log(C)
    for (c0, n0, d0), (c1, n1, d1) in zip(pts, pts[1:]):
        if c0 <= lc <= c1 or (lc < pts[0][0] and c0 == pts[0][0]) or (lc > pts[-1][0] and c1 == pts[-1][0]):
            w = (lc - c0) / (c1 - c0)
            return math.exp(n0 + w * (n1 - n0)), math.exp(d0 + w * (d1 - d0))

def kaplan(C):
    """Kaplan et al. (2020), Table 6: N = 1.3e9 * Cmin^0.73 and D = 2e10 * Cmin^0.27, Cmin in petaflop/s-days."""
    c = C / PF_DAY
    return 1.3e9 * c ** 0.73, 2e10 * c ** 0.27

def parametric(C, E=1.69, A=406.4, B=410.7, alpha=0.34, beta=0.28):
    """Hoffmann et al., Equations 4 and 10, with the rounded constants printed in the paper."""
    G = (alpha * A / (beta * B)) ** (1 / (alpha + beta))
    a, b = beta / (alpha + beta), alpha / (alpha + beta)
    N = G * (C / 6) ** a
    return N, C / 6 / N

def twenty(C):
    """The rule of thumb read off Table 3: D = 20 N, so C = 6 N D = 120 N^2."""
    N = math.sqrt(C / 120)
    return N, 20 * N

print("tokens per parameter implied by Table 3:", ", ".join(f"{d / n:.1f}" for n, c, d in TABLE3))
print()
BUDGETS = [("1e21 FLOPs (the paper's head-to-head)", 1e21), ("GPT-3 (6 x 174.6B x 300B)", 6 * 174.6e9 * 300e9),
           ("Gopher (5.76e23)", 5.76e23), ("Llama 3 405B (3.8e25)", 3.8e25)]
for name, C in BUDGETS:
    print(f"{name}: C = {C:.3g} FLOPs = {C / PF_DAY:,.0f} petaflop/s-days")
    for label, f in (("Kaplan Table 6", kaplan), ("Chinchilla Table 3", interpolate_table3), ("Chinchilla parametric", parametric), ("D = 20 N rule", twenty)):
        N, D = f(C)
        print(f"   {label:<22} N = {N / 1e9:>8.1f}B   D = {D / 1e9:>9.1f}B tokens   D/N = {D / N:>6.1f}")
```

**Output:**

```text
tokens per parameter implied by Table 3: 20.0, 20.2, 20.5, 22.4, 21.1, 21.1, 21.2, 21.2, 21.6

1e21 FLOPs (the paper's head-to-head): C = 1e+21 FLOPs = 12 petaflop/s-days
   Kaplan Table 6         N =      7.8B   D =      38.7B tokens   D/N =    5.0
   Chinchilla Table 3     N =      2.9B   D =      58.3B tokens   D/N =   20.3
   Chinchilla parametric  N =      1.8B   D =      91.4B tokens   D/N =   50.1
   D = 20 N rule          N =      2.9B   D =      57.7B tokens   D/N =   20.0
GPT-3 (6 x 174.6B x 300B): C = 3.14e+23 FLOPs = 3,637 petaflop/s-days
   Kaplan Table 6         N =    516.8B   D =     183.0B tokens   D/N =    0.4
   Chinchilla Table 3     N =     49.7B   D =    1096.5B tokens   D/N =   22.1
   Chinchilla parametric  N =     24.5B   D =    2139.3B tokens   D/N =   87.4
   D = 20 N rule          N =     51.2B   D =    1023.5B tokens   D/N =   20.0
Gopher (5.76e23): C = 5.76e+23 FLOPs = 6,667 petaflop/s-days
   Kaplan Table 6         N =    804.3B   D =     215.5B tokens   D/N =    0.3
   Chinchilla Table 3     N =     67.0B   D =    1500.0B tokens   D/N =   22.4
   Chinchilla parametric  N =     32.2B   D =    2982.3B tokens   D/N =   92.6
   D = 20 N rule          N =     69.3B   D =    1385.6B tokens   D/N =   20.0
Llama 3 405B (3.8e25): C = 3.8e+25 FLOPs = 439,815 petaflop/s-days
   Kaplan Table 6         N =  17121.0B   D =     667.9B tokens   D/N =    0.0
   Chinchilla Table 3     N =    547.3B   D =   11579.5B tokens   D/N =   21.2
   Chinchilla parametric  N =    213.5B   D =   29666.5B tokens   D/N =  139.0
   D = 20 N rule          N =    562.7B   D =   11254.6B tokens   D/N =   20.0
```

Four things to read. (1) At every budget the Chinchilla Table 3 row and the $D = 20N$ rule agree closely (2.9B on 58B tokens against 2.9B on 58B at $10^{21}$; 67.0B on 1.5T against 69.3B on 1.39T at Gopher's budget), because the table's ratio is near 20 throughout (below). (2) The Kaplan row is far off: at Gopher's budget it recommends 804 billion parameters on 216 billion tokens, a ratio of 0.3. It is an upper estimate: $C_{min}$ in the paper is "an estimate of the minimum amount of non-embedding compute to reach a given value of the loss", never more than the compute actually used, and using $C$ in its place overstates it. Even so, the Chinchilla paper's own Appendix D.4 says that Kaplan's analysis gives 4.68 billion parameters at $10^{21}$ FLOPs against its own 2.86 billion; the direct use of Table 6 here gives 7.8 billion, and I could not reproduce 4.68, so the conventions differ in some way the programs here do not capture. (3) The parametric closed form gives smaller models still (1.8B at $10^{21}$, 32.2B at Gopher's budget, 213.5B at Llama 3's). The paper says its third approach "predicts even smaller models", and the rounding of the printed constants alone moves the answer: Table A3 of the paper, for the same approach, implies about 2.3B at $10^{21}$. (4) At Llama 3 405B's budget the Chinchilla rows suggest about 550 billion parameters on 11.6 trillion tokens; the Llama 3 paper chose 405 billion on 15.6 trillion and said that the size is "approximately compute-optimal according to scaling laws on our data", with its own fit (Lesson 03).

The first line of the output gives the tokens-per-parameter ratio in Chinchilla's Table 3, row by row: 20.0 for 400M parameters (8.0B tokens), 20.2 for 1B (20.2B), 20.5 for 10B (205.1B), 22.4 for 67B (1.5T), 21.1 for 175B (3.7T), 21.1 for 280B (5.9T), 21.2 for 520B (11.0T), 21.2 for 1T (21.2T) and 21.6 for 10T (216.2T). The paper never states "20 tokens per parameter" as a rule; that is a reading of this table, which holds to within about 10% over four orders of magnitude of model size.

<!-- play: genai-budget-split -->

### Program 2: the loss along a fixed budget, and what over-training buys (`loss_tradeoffs.py`)

Using the fitted formula, the program first checks the Gopher and Chinchilla pair, then scans model sizes at Gopher's budget, then asks what an 8B model trained on 15 trillion tokens is worth.

```python
import math

E, A, B, ALPHA, BETA = 1.69, 406.4, 410.7, 0.34, 0.28          # Hoffmann et al. (2022), Equation 10 (fitted on their data and tokenizer)
loss = lambda N, D: E + A / N ** ALPHA + B / D ** BETA

# 1. Same compute, two allocations: Gopher (280B on 300B tokens) against Chinchilla (70B on 1.4T tokens)
for name, N, D in (("Gopher", 280e9, 300e9), ("Chinchilla", 70e9, 1.4e12)):
    print(f"{name:<11} N = {N / 1e9:>4.0f}B  D = {D / 1e12:.2f}T  C = 6ND = {6 * N * D:.2e} FLOPs  predicted loss {loss(N, D):.3f}")

# 2. At a fixed compute budget, scan the model size: the loss is U-shaped in N
C = 5.76e23
print(f"\nfixed budget C = {C:.2e} FLOPs: loss against model size (D = C / 6N)")
best = None
for k in range(-6, 7):
    N = 70e9 * 2 ** (k / 2)
    D = C / (6 * N); L = loss(N, D)
    best = min(best or (9, 0, 0), (L, N, D))
    print(f"   N = {N / 1e9:>7.1f}B  D = {D / 1e12:>6.2f}T  tokens/param = {D / N:>6.1f}  loss {L:.3f}")
print(f"   lowest on this grid: N = {best[1] / 1e9:.1f}B, D = {best[2] / 1e12:.2f}T")

# 3. Over-training: what do 15T tokens buy a model of 8B parameters?
N8, D8 = 8.03e9, 15e12
print(f"\n8B model: {D8 / N8:,.0f} tokens per parameter, C = {6 * N8 * D8:.2e} FLOPs, predicted loss {loss(N8, D8):.3f}")
# the parameters a model would need to reach the same predicted loss at the same tokens-per-parameter ratio of 20
lo, hi = 1e9, 1e12
for _ in range(80):
    mid = math.sqrt(lo * hi)
    (lo, hi) = (mid, hi) if loss(mid, 20 * mid) > loss(N8, D8) else (lo, mid)
print(f"a 20-tokens-per-parameter model needs N = {lo / 1e9:.1f}B (D = {20 * lo / 1e12:.2f}T, C = {6 * lo * 20 * lo:.2e} FLOPs) for that loss")
```

**Output:**

```text
Gopher      N =  280B  D = 0.30T  C = 6ND = 5.04e+23 FLOPs  predicted loss 1.993
Chinchilla  N =   70B  D = 1.40T  C = 6ND = 5.88e+23 FLOPs  predicted loss 1.937

fixed budget C = 5.76e+23 FLOPs: loss against model size (D = C / 6N)
   N =     8.8B  D =  10.97T  tokens/param = 1253.9  loss 1.951
   N =    12.4B  D =   7.76T  tokens/param =  626.9  loss 1.942
   N =    17.5B  D =   5.49T  tokens/param =  313.5  loss 1.935
   N =    24.7B  D =   3.88T  tokens/param =  156.7  loss 1.932
   N =    35.0B  D =   2.74T  tokens/param =   78.4  loss 1.931
   N =    49.5B  D =   1.94T  tokens/param =   39.2  loss 1.933
   N =    70.0B  D =   1.37T  tokens/param =   19.6  loss 1.938
   N =    99.0B  D =   0.97T  tokens/param =    9.8  loss 1.945
   N =   140.0B  D =   0.69T  tokens/param =    4.9  loss 1.955
   N =   198.0B  D =   0.48T  tokens/param =    2.4  loss 1.968
   N =   280.0B  D =   0.34T  tokens/param =    1.2  loss 1.984
   N =   396.0B  D =   0.24T  tokens/param =    0.6  loss 2.003
   N =   560.0B  D =   0.17T  tokens/param =    0.3  loss 2.025
   lowest on this grid: N = 35.0B, D = 2.74T

8B model: 1,868 tokens per parameter, C = 7.23e+23 FLOPs, predicted loss 1.948
a 20-tokens-per-parameter model needs N = 60.0B (D = 1.20T, C = 4.32e+23 FLOPs) for that loss
```

(1) The formula predicts a lower loss for Chinchilla (1.937) than for Gopher (1.993) at about the same budget (5.88e23 against 5.04e23 FLOPs), which agrees in direction with the measured result. (2) Along Gopher's budget the loss bottoms out at about 35 billion parameters on 2.74 trillion tokens (1.931), and it is flat: between 25B and 70B the loss changes by 0.007, and 70B (the Chinchilla choice) is 1.938. The minimum of this formula is at a smaller model than the 67B of Table 3, which is the Approach 3 versus Approach 1 difference again. At the other end the loss rises slowly (1.984 at 280B, Gopher's size). (3) The 8B model trained on 15 trillion tokens has a predicted loss of 1.948. A model of 60 billion parameters trained at 20 tokens per parameter on 1.2 trillion tokens has the same predicted loss with 4.32e23 FLOPs, against 7.23e23 for the 8B run. So over-training costs about 1.7 times the training compute for the same quality, in exchange for a model about 7.5 times smaller to serve. These are extrapolations of a fit to 1,875 tokens per parameter, far outside the 5 to 500 billion tokens it was fitted on, so read them as an argument, not a measurement. The measurement is in Sardana and Frankle (2023): they trained 47 models of 150 million to 6 billion parameters on 10 to 10,000 tokens per parameter and found that quality keeps improving at those extreme ratios.

### Program 3: a lifetime cost view (`inference_aware.py`)

The idea of Sardana and Frankle is to minimise total FLOPs, training plus serving, for a given quality. This program applies the idea to the Hoffmann formula, which is a simplification of theirs. It fixes the quality of a 70B model trained on 1.4T tokens (predicted loss 1.937), and for each assumed number of tokens served over the model's life finds the model size that reaches that loss at least total compute, with training costing $6ND$ and serving costing $2N$ per token.

```python
import math

E, A, B, ALPHA, BETA = 1.69, 406.4, 410.7, 0.34, 0.28          # Hoffmann et al. (2022), Equation 10
loss = lambda N, D: E + A / N ** ALPHA + B / D ** BETA
TARGET = loss(70e9, 1.4e12)                                      # the quality of a 70B model trained on 1.4T tokens
print(f"target quality: predicted loss {TARGET:.3f} (70B on 1.4T tokens)")

def tokens_needed(N, target):
    """Tokens D that bring a model of N parameters down to the target loss (None if N alone cannot)."""
    gap = target - E - A / N ** ALPHA
    return None if gap <= 0 else (B / gap) ** (1 / BETA)

print(f"\ncost = 6*N*D (training) + 2*N*T (serving T tokens over the model's life), at the same predicted loss")
print(f"{'tokens served T':>16}{'best N':>9}{'tokens D':>11}{'D / N':>8}{'total FLOPs':>13}{'vs 70B on 1.4T':>16}")
ref = lambda T: 6 * 70e9 * 1.4e12 + 2 * 70e9 * T
for T in (0, 1e12, 1e13, 1e14):
    best = None
    for k in range(0, 400):
        N = 5e9 * 1.012 ** k
        D = tokens_needed(N, TARGET)
        if D is None: continue
        total = 6 * N * D + 2 * N * T
        if best is None or total < best[0]: best = (total, N, D)
    total, N, D = best
    print(f"{('none' if T == 0 else f'{T:.0e}'):>16}{N / 1e9:>8.1f}B{D / 1e12:>10.2f}T{D / N:>8.0f}{total:>13.2e}{100 * total / ref(T):>15.0f}%")
```

**Output:**

```text
target quality: predicted loss 1.937 (70B on 1.4T tokens)

cost = 6*N*D (training) + 2*N*T (serving T tokens over the model's life), at the same predicted loss
 tokens served T   best N   tokens D   D / N  total FLOPs  vs 70B on 1.4T
            none    29.9B      2.74T      92     4.92e+23             84%
           1e+12    25.6B      3.23T     126     5.47e+23             75%
           1e+13    15.9B      6.02T     378     8.92e+23             45%
           1e+14     8.8B     20.08T    2293     2.81e+24             19%
```

With no serving at all, the cheapest way to reach this loss is about 30 billion parameters on 2.7 trillion tokens, 84% of the reference cost (the formula's optimum, as in Program 2). As the serving volume grows, the best model shrinks: 15.9 billion parameters at $10^{13}$ tokens served, 8.8 billion on 20 trillion tokens at $10^{14}$, which costs 19% of the reference model's lifetime FLOPs. These are FLOPs, not money, and ignore the real-world constraints that the paper's second half takes up (hardware utilisation differs between training and serving, memory limits batch size, latency matters). The direction is the point: if inference is heavy, the compute-optimal model is a small one trained for a long time, which is how the Llama models are built.

### Program 4: tokens per parameter of published models (`ratios.py`)

Sizes and token counts are the ones stated in the papers (the Chinchilla paper's Table 1, the LLaMA paper, the Llama 2 and Llama 3 papers). Compute is $6ND$.

```python
# Tokens per parameter of published models: sizes and token counts as stated in each paper (Chinchilla Table 1, LLaMA Table 2 and text,
# Llama 2 and Llama 3 papers). 6ND is the usual estimate of training FLOPs.
MODELS = [
    ("LaMDA",              137e9, 168e9),  ("GPT-3",            175e9, 300e9),  ("Gopher",     280e9, 300e9),
    ("MT-NLG",             530e9, 270e9),  ("Chinchilla",       70e9, 1.4e12),
    ("LLaMA 7B",           6.7e9, 1.0e12), ("LLaMA 65B",        65.2e9, 1.4e12),
    ("Llama 2 7B",         7e9, 2.0e12),   ("Llama 2 70B",      70e9, 2.0e12),
    ("Llama 3 8B",         8e9, 15e12),    ("Llama 3 405B",     405e9, 15.6e12),
]
print(f"{'model':<14}{'params':>9}{'tokens':>9}{'tokens/param':>14}{'6ND FLOPs':>12}{'vs Chinchilla 20':>18}")
for name, N, D in MODELS:
    print(f"{name:<14}{N / 1e9:>8.1f}B{D / 1e12:>8.2f}T{D / N:>14.1f}{6 * N * D:>12.2e}{D / N / 20:>17.2f}x")
```

**Output:**

```text
model            params   tokens  tokens/param   6ND FLOPs  vs Chinchilla 20
LaMDA            137.0B    0.17T           1.2    1.38e+23             0.06x
GPT-3            175.0B    0.30T           1.7    3.15e+23             0.09x
Gopher           280.0B    0.30T           1.1    5.04e+23             0.05x
MT-NLG           530.0B    0.27T           0.5    8.59e+23             0.03x
Chinchilla        70.0B    1.40T          20.0    5.88e+23             1.00x
LLaMA 7B           6.7B    1.00T         149.3    4.02e+22             7.46x
LLaMA 65B         65.2B    1.40T          21.5    5.48e+23             1.07x
Llama 2 7B         7.0B    2.00T         285.7    8.40e+22            14.29x
Llama 2 70B       70.0B    2.00T          28.6    8.40e+23             1.43x
Llama 3 8B         8.0B   15.00T        1875.0    7.20e+23            93.75x
Llama 3 405B     405.0B   15.60T          38.5    3.79e+25             1.93x
```

The 2020 to 2022 models sit at 0.5 to 1.7 tokens per parameter (LaMDA, GPT-3, Gopher, MT-NLG), which is why Hoffmann et al. called them over-sized. Chinchilla is 20 by construction. LLaMA 7B at 149 and Llama 2 7B at 286 are already 7 and 14 times past it, and the LLaMA paper says why: "although Hoffmann et al. (2022) recommends training a 10B model on 200B tokens, we find that the performance of a 7B model continues to improve even after 1T tokens". Llama 3 8B is at about 1,900. The flagship Llama 3 405B is at 38.5, close to 2 times the Chinchilla ratio, and the smaller sizes are the over-trained ones.

---

## 5. Practical CLI Workflows: An Iso-Compute Experiment on a Laptop

These ran on this machine on 2026-12-24 with Python 3.13 and `torch` 2.16.0 (CPU build), one seed per row. The point is the procedure, not the numbers: you cannot learn Chinchilla's exponents from a 2-layer character model.

### Step 1: spend one budget on six model sizes

The program fixes a compute budget equal to the width-64 model's 600-step run, $C = 6 N_0 D_0 = 7.4 \times 10^{11}$ FLOPs counting non-embedding parameters only, and trains six widths (the same 2-layer character Transformers as Lesson 03) with the step count set so that $6ND = C$ for each. Each cosine learning-rate schedule is as long as its run, which is the change Hoffmann et al. made relative to Kaplan et al. The held-out loss is on text the models never saw.

```python
import math, sys, time, torch, torch.nn as nn, torch.nn.functional as F
import pydoc_data.topics

torch.set_num_threads(2)
text = "\n".join(pydoc_data.topics.topics[k] for k in sorted(pydoc_data.topics.topics))
chars = sorted(set(text)); V = len(chars); stoi = {c: i for i, c in enumerate(chars)}
data = torch.tensor([stoi[c] for c in text]); split = int(0.9 * len(data)); train, val = data[:split], data[split:]
T, L, B = 64, 2, 32
print(f"python {sys.version.split()[0]}, torch {torch.__version__}: {len(text):,} characters, V = {V}")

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


def run(D, steps, seed=0):
    torch.manual_seed(seed); g = torch.Generator().manual_seed(seed)
    m = LM(D); n = sum(p.numel() for p in m.blocks.parameters())              # non-embedding parameters
    opt = torch.optim.AdamW(m.parameters(), lr=3e-3)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, steps, eta_min=3e-4)    # the schedule is as long as the run
    for _ in range(steps):
        x, y = batch(train, g); loss = F.cross_entropy(m(x).reshape(-1, V), y.reshape(-1))
        opt.zero_grad(); loss.backward(); opt.step(); sched.step()
    gv = torch.Generator().manual_seed(999); tot = 0.0
    with torch.no_grad():
        for _ in range(30):
            x, y = batch(val, gv); tot += F.cross_entropy(m(x).reshape(-1, V), y.reshape(-1)).item()
    return n, tot / 30

# One fixed compute budget C = 6 * N0 * D0, spent on models of different sizes: bigger models get fewer steps.
N0, STEPS0 = 99_968, 600                       # the width-64 model of the scaling run, trained for 600 steps
C = 6 * N0 * STEPS0 * B * T
print(f"fixed budget C = 6 N D = {C:.2e} FLOPs (non-embedding parameters only), one seed per row")
print(f"{'width':>5}{'N (non-emb)':>13}{'steps':>7}{'tokens D':>12}{'D / N':>8}{'epochs':>8}{'val loss':>10}", flush=True)
for D_ in (16, 32, 48, 64, 96, 128):
    n = sum(p.numel() for p in LM(D_).blocks.parameters())
    steps = round(C / (6 * n * B * T))
    n, v = run(D_, steps)
    toks = steps * B * T
    print(f"{D_:>5}{n:>13,}{steps:>7,}{toks:>12,}{toks / n:>8.0f}{toks / len(train):>8.1f}{v:>10.3f}", flush=True)
```

**Output:**

```text
python 3.13.14, torch 2.16.0+cpu: 540,933 characters, V = 118
fixed budget C = 6 N D = 7.37e+11 FLOPs (non-embedding parameters only), one seed per row
width  N (non-emb)  steps    tokens D   D / N  epochs  val loss
   16        6,560  9,143  18,724,864    2854    38.5     1.792
   32       25,408  2,361   4,835,328     190     9.9     1.713
   48       56,544  1,061   2,172,928      38     4.5     1.782
   64       99,968    600   1,228,800      12     2.5     1.919
   96      223,680    268     548,864       2     1.1     2.110
  128      396,544    151     309,248       1     0.6     2.307
```

The loss is U-shaped in model size. It is lowest at width 32 (25,408 non-embedding parameters, 2,361 steps, 190 tokens per parameter, 9.9 epochs): 1.713. To the left, the width-16 model with 38.5 epochs of the data scores 1.792, to the right the loss climbs: 1.782 at width 48, 1.919 at width 64, 2.110 at width 96 and 2.307 at width 128, which got only 151 steps. Four things to read. (1) The basin is lopsided: moving four times *smaller* in parameters from the best costs 0.08, moving 15 times *larger* costs 0.59, because a model that gets 151 steps has barely begun to train. (2) The widths 16 and 48 differ by 0.010, and Lesson 03's two seeds differed by up to 0.033 at the smallest size, so the left side of the basin is flat within the noise of one seed. (3) The optimum is at 190 tokens per parameter, nothing like 20. That says little about Chinchilla: these models read characters (one token is one character), have 6,560 to 396,544 parameters, and are trained on 0.5 million characters repeated up to 38 times, which the Chinchilla runs never did (they used less than one epoch). The ratio belongs to the setup, as the paper's own caveats say about theirs. (4) The width-64 row, 1.919, is the same number Lesson 03's seed 0 gave, since it is the same run.

### Step 2: read the configuration of a real model for its tokens-per-parameter

The Llama 3 8B ratio of Program 4 depends on counting parameters correctly. The file `config.json` of the public mirror has the numbers, and Lesson 03's counting program turned them into the total of 8,030,261,248 parameters (6,979,588,096 non-embedding). For 15 trillion tokens, the ratio is 15e12 / 8.03e9 = 1,868 by total parameters, or 2,149 by non-embedding parameters: which count you use changes the ratio by 15%, a good reason to state it.

---

## 6. Going Deeper: What Chinchilla Showed and What It Did Not

**The headline.** Chinchilla (70B parameters, 1.4T tokens) used the same compute budget as Gopher (280B, 300B tokens), and the paper reports that it "uniformly and significantly outperforms Gopher (280B), GPT-3 (175B), Jurassic-1 (178B), and Megatron-Turing NLG (530B) on a large range of downstream evaluation tasks", with an average accuracy of 67.5% on MMLU, "greater than a 7% improvement over Gopher". The model is four times smaller, so fine-tuning and inference cost less. Its learning rate was $10^{-4}$ against Gopher's $4 \times 10^{-5}$ and its batch size 1.5 million tokens doubling to 3 million (Table 4 of the paper).

**The limitations the authors list.** There are only two comparable large-scale runs (Chinchilla and Gopher) and no tests at intermediate scales. The compute frontier is assumed to be a power law, but they "observe some concavity in $\log N_{opt}$ at high compute budgets", which "suggests that we may still be overestimating the optimal size of large models". And "the training runs for our analysis have all been trained on less than an epoch of data".

**Why Kaplan and Hoffmann disagree.** Section 2 of the Hoffmann paper identifies two reasons. Kaplan et al. used a fixed token budget and learning-rate schedule for all models, whereas Hoffmann et al. found that "setting the learning rate schedule to approximately match the number of training tokens results in the best final loss regardless of model size" (a cosine decay of 10 times over about $D$ tokens); intermediate checkpoints of a long schedule are overestimates of what a shorter, properly decayed run would reach. And the models they include are larger. The paper also compares the two predictions head-to-head at $10^{21}$ FLOPs: it trained 2.80B and 4.74B models, predicted optimal by its Approach 1 and by Kaplan et al., and found the smaller model more performant at the end of training. This is the evidence that the schedule matters, though it is one comparison at one budget.

**Compute-optimal is not the end of the story.** Llama 3 shows how a team uses the result. It runs its own IsoFLOPs experiments on its own data and tokenizer, fits an optimal token count, and chooses the flagship size from that fit and from how flat the curve is, then trains its smaller models far past their optimum because it will serve them widely. Sardana and Frankle formalise the second half: with inference demand of about $10^9$ requests, models should be "smaller and longer than Chinchilla-optimal".

**Data quality and quantity.** The Chinchilla paper speculates that "scaling to larger and larger datasets is only beneficial when the data is high-quality", which ties this lesson to Lesson 01: an optimum of 3 trillion tokens means 3 trillion distinct good tokens, and Muennighoff et al. (Lesson 03) found that repeating data for a few epochs costs little but that returns fall quickly beyond about 16 epochs.

**What a budget does not include.** $6ND$ leaves out attention at long contexts, the cost of data processing, failed runs and restarts, evaluation, and everything before and after pretraining. For Llama 3 405B the paper reports training on up to 16,000 H100 GPUs and a 54-day window in which unexpected interruptions were recorded, and 78% of them were attributed to hardware issues. Track 05 (GPUs and GenAI hardware) picks that up.

---

## 7. Hands-On Lab: Spend a Budget

**Goal.** By the end you will have applied the four rules to a budget of your own, drawn the loss along the fixed-compute curve and measured how flat it is, priced an over-trained model against a compute-optimal one, and run your own iso-compute experiment.

**Setup.** Steps 1 to 3 are standard-library Python (Run button). Step 4 needs `torch`; use a virtual environment.

### Step 1: your budget

In Program 1, replace the budgets with `("mine", 2e22)`. Record what each rule recommends and the tokens-per-parameter ratio.

### Change one thing and predict

Double the budget to `4e22`. **Before you run it**, predict by what factor $N$ and $D$ each grow under the $D = 20N$ rule, and under Kaplan et al.'s Table 6 power laws.

<details>
<summary>Answer</summary>

Under $D = 20N$ with $C = 120 N^2$, $N$ and $D$ each grow by $\sqrt{2} = 1.414$. Under Kaplan's Table 6, $N \propto C^{0.73}$ grows by $2^{0.73} = 1.66$ and $D \propto C^{0.27}$ by $2^{0.27} = 1.21$. So the Kaplan rule sends most of an extra budget into the model and the Chinchilla rule splits it evenly, which is the practical difference between the two papers. Chinchilla's three methods give exponents of 0.50, 0.49 and 0.46 for $N$, so about 1.41, 1.40 and 1.38.
</details>

### Step 2: the flat bottom

In Program 2, change the budget to `C = 1e22` and widen the scan to `range(-8, 9)`. Find the range of $N$ whose predicted loss is within 0.01 of the minimum. How many doublings does it span? Compare with the width of the range at $5.76 \times 10^{23}$.

### Step 3: serving changes the answer

In Program 3, change the target quality to a 30B model trained on 600B tokens (`loss(30e9, 600e9)`) and rerun. For which serving volumes is the cheapest model smaller than 30B? Decide what you would build if you expected $10^{13}$ tokens served.

### Step 4: your own iso-compute run

Run Section 5, step 1, and find the width with the lowest held-out loss. Then change the budget (use half the steps for the width-64 model, and recompute `C`) and see whether the best width moves, and by how much.

### Stretch

For the three runs nearest your minimum, repeat with a second seed. Is the ordering of the losses stable? If two sizes differ by less than the seed-to-seed spread, what does that say about how precisely a real compute-optimal model size can be known? No solution is given.

### What you should have noticed

The compute-optimal split is a broad basin rather than a point: in both the fitted formula and the small run, neighbouring sizes within a factor of two or more are within noise of each other, and the sides of the basin are not symmetric (too small a model with a long run loses less than too large a model with a short one, at least in the regimes tested). The rules disagree by factors of several about where the middle is, and the disagreement matters less than the question of what else you want from the model.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The scaling law says 3 trillion tokens and the team has 400 billion.</b></summary>

**Situation.** The compute-optimal token count for the planned model is far above the clean data available.

**Question.** What are the options?

**Answer.** Use a smaller model at the same budget (the basin is wide), repeat the data for a few epochs (Muennighoff et al. found little loss up to about four epochs for their 8.7B model), or add data. Re-deduplicate first: repeated documents already count as epochs. Re-draw the loss against model size at your actual data limit, with the repeated-data penalty included, before deciding.
</details>

<details>
<summary><b>Checkpoint 2: "Chinchilla-optimal" is used to reject a smaller, longer-trained model.</b></summary>

**Situation.** A reviewer says a 7B model trained on 2T tokens is "not compute-optimal" and should be a 40B model on 800B tokens for the same budget.

**Question.** What is the answer?

**Answer.** Both statements about training compute can be true, and neither settles the choice. The 7B model is 14 times past the 20-tokens-per-parameter point (286 tokens per parameter, as with Llama 2 7B). Ask for the expected serving volume and compute the total (Program 3): a model that serves $10^{13}$ tokens is cheaper small. The Chinchilla paper itself notes smaller models are cheaper to fine-tune and serve. Also check the loss near the optimum is flat for your budget.
</details>

<details>
<summary><b>Checkpoint 3: A fit on small runs predicts a large optimum.</b></summary>

**Situation.** An iso-compute experiment at $10^{19}$ FLOPs is extrapolated to $10^{25}$.

**Question.** How much do you trust the optimum?

**Answer.** Little, until you have checked three things: the learning-rate schedule length matched the token count in every run, the optimum moves smoothly across the budgets you did measure (Hoffmann et al. observed some concavity at high budgets, suggesting overestimated optimal sizes), and a different fitting method gives a similar answer (their three methods agreed on the exponents to within 0.04 but not on the sizes: Approach 3 gives smaller models). If two methods disagree by a factor of two in $N$, plan for the flat basin and choose the end that serves best.
</details>

---

## Key takeaways

- **How much compute does a training run cost?** About $6ND$ FLOPs: 3,637 petaflop/s-days for GPT-3's 174.6B parameters on 300B tokens against the paper's 3,640.
- **What did Chinchilla find?** For a fixed budget, parameters and tokens should grow in equal proportion: the exponents of three methods were 0.50, 0.49 and 0.46 for parameters and 0.50, 0.51 and 0.54 for tokens, against Kaplan's 0.73 and 0.27.
- **Where does "20 tokens per parameter" come from?** From the ratio implied by Table 3, 20.0 at 400M parameters and 21.2 at 1T; the paper does not state it as a rule.
- **Did Chinchilla beat Gopher?** Yes, at the same compute: 70B parameters on 1.4T tokens against 280B on 300B, with MMLU at 67.5%, over 7 points above Gopher.
- **Why do Kaplan and Hoffmann differ?** Kaplan used a fixed schedule and token count for all models, Hoffmann matched the schedule to the tokens and used larger models; the two rules recommend 7.8B and 2.9B parameters at $10^{21}$ FLOPs from the constants as printed.
- **What did a laptop iso-compute run show?** At a fixed $7.4 \times 10^{11}$ FLOPs the loss was lowest at 25,408 parameters (1.713, 190 tokens per parameter), 0.08 higher at one quarter of that size and 0.59 higher at 15 times that size, so the basin is real but lopsided and its location belongs to the setup.
- **Is the optimum a sharp point?** No: at the Gopher budget the fitted loss changed by only 0.007 between 25B and 70B parameters, and Llama 3 reports flatter IsoFLOPs curves at larger budgets.
- **Why train past the optimum?** Serving cost: in the lifetime-FLOPs sketch, the best model fell from 29.9B at no serving to 8.8B at $10^{14}$ tokens served, and Llama 3 8B saw about 1,875 tokens per parameter.
- **How far does it hold?** Sardana and Frankle trained 47 models of 150M to 6B parameters on 10 to 10,000 tokens per parameter and found quality kept improving, so the ratio has no sharp upper limit in that range.

## Glossary: terms in one line

- **compute budget**: the total training FLOPs available, about $6ND$ for a dense Transformer.
- **compute-optimal**: the model size and token count with the lowest loss for a given training budget.
- **tokens per parameter**: $D/N$; about 20 in Chinchilla's Table 3, about 1,875 for Llama 3 8B.
- **IsoFLOPs curve**: held-out loss against model size at a fixed budget, whose minimum marks the optimum.
- **over-training**: training a model on more tokens than the compute-optimal count, to get a smaller model of the same quality.
- **parametric loss**: the fitted form $E + A/N^{\alpha} + B/D^{\beta}$, with the constants of Hoffmann et al.
- **inference demand**: the number of tokens a model will serve over its life, which sets the serving half of the cost.

---

## Further Reading & Sources

All of these were opened for this lesson.

- [Training Compute-Optimal Large Language Models (Hoffmann et al., 2022)](https://arxiv.org/abs/2203.15556) - Table 1, Table 2, Table 3, Equation 10, Appendix D.3 and D.4, Section 5.
- [Scaling Laws for Neural Language Models (Kaplan et al., 2020)](https://arxiv.org/abs/2001.08361) - Table 6 (compute-efficient values) and the C = 6NBS estimate.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - Sections 3.2 and 3.2.1 on the choice of 405B parameters and 15.6T tokens, and Section 3.3 on the training infrastructure.
- [Beyond Chinchilla-Optimal: Accounting for Inference in Language Model Scaling Laws (Sardana and Frankle, 2023)](https://arxiv.org/abs/2401.00448) - the lifetime-cost argument and the 47-model experiment.
- [LLaMA: Open and Efficient Foundation Language Models (Touvron et al., 2023)](https://arxiv.org/abs/2302.13971) - token counts per size and the remark on training past the Chinchilla ratio.
- [Llama 2: Open Foundation and Fine-Tuned Chat Models (Touvron et al., 2023)](https://arxiv.org/abs/2307.09288) - 2 trillion training tokens.
- [Scaling Data-Constrained Language Models (Muennighoff et al., 2023)](https://arxiv.org/abs/2305.16264) - repeated epochs.

---

## Next

Continue to **[05-supervised-fine-tuning](../05-supervised-fine-tuning/README.md)** to leave pretraining and see how a base model is turned into one that answers.
