# RNNs, LSTMs, and the Sequential Bottleneck

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Sequence Architectures:**
> **Recurrence is the enemy of parallelism across time.** An RNN or LSTM computes its hidden state $h_t$ from the preceding state $h_{t-1}$, so step 500 cannot start until steps 1 to 499 are done. The Transformer paper counts it in its Table 1: a recurrent layer needs $O(n)$ sequential operations over a sequence of length $n$, a self-attention layer needs $O(1)$ ([Vaswani et al., 2017](https://arxiv.org/abs/1706.03762)). That is the main reason attention-based models took over large-scale language modeling.

---

## 1. Visual Mental Models: The Recurrent State Loop

Language has temporal order: the meaning of a word depends on what came before it. Standard feed-forward networks (MLPs) accept only fixed-size inputs and possess no concept of sequential time.

**Recurrent Neural Networks (RNNs)** introduced a cyclical feedback loop where a persistent vector (**Hidden State** $h_t$) acts as a working memory passed from one time step to the next:

$$h_t = \tanh(W_{xh} x_t + W_{hh} h_{t-1} + b_h)$$

```mermaid
flowchart LR
    subgraph Folded["Folded RNN Representation"]
        In["Input: x_t"] --> Cell["RNN Cell<br/>(Hidden State: h_t)"]
        Cell -->|Output: y_t| Out["Output: y_t"]
        Cell -.->|Recurrent Loop: h_t-1| Cell
    end
```

### Unrolling an RNN Across Time

When training an RNN, we "unroll" the recurrence graph across the sequence length $T$:

```mermaid
flowchart TD
    C1["x_1 ('The') -> h_1 -> y_1"] --> C2["x_2 ('server') -> h_2 -> y_2"]
    C2 --> C3["x_3 ('timed') -> h_3 -> y_3"]
    C3 --> C4["x_4 ('out') -> h_4 -> y_4"]
```

---

## 2. The Vanishing & Exploding Gradient Trap

To update the shared weight matrix $W_{hh}$, the network calculates gradients via **Backpropagation Through Time (BPTT)**. The gradient of the loss at step $T$ with respect to the initial hidden state $h_0$ is a chain of Jacobians, one per step:

$$\frac{\partial \mathcal{L}_T}{\partial h_0} = \frac{\partial \mathcal{L}_T}{\partial h_T} \prod_{t=1}^{T} \frac{\partial h_t}{\partial h_{t-1}}, \qquad \frac{\partial h_t}{\partial h_{t-1}} = \text{diag}(1 - h_t^2)\, W_{hh}$$

Each factor is a matrix, and a product of $T$ of them either shrinks or grows roughly exponentially in $T$. The effect was analysed by Hochreiter in 1991 and by Bengio et al. in 1994, and Pascanu et al. later wrote the standard account ([arXiv:1211.5063](https://arxiv.org/abs/1211.5063)). For a *linear* recurrence they show that it is sufficient for the largest eigenvalue of the recurrent weight matrix to be below 1 for long-term gradient components to vanish, and necessary for it to be above 1 for gradients to explode. With $\tanh$ the factor $1 - h_t^2$ is at most 1, which pushes further towards vanishing.

- **Vanishing gradients**: when backpropagating across tens of tokens the gradient from distant steps shrinks towards zero, so the model cannot learn that a plural subject at word 1 must agree with a verb at word 40. Section 6 computes how fast with a constant factor of 0.8.
- **Exploding gradients**: the product grows without bound, and weights become `NaN`. Pascanu et al. describe **gradient clipping** (rescaling the gradient when its norm passes a threshold) as the remedy for explosions. Clipping cannot create a signal that has already vanished.

---

## 3. LSTMs and GRUs: Gating the Memory Pipeline

In 1997, Sepp Hochreiter and Jürgen Schmidhuber introduced **Long Short-Term Memory (LSTM)** to attack the vanishing-gradient problem ([Neural Computation 9(8)](https://doi.org/10.1162/neco.1997.9.8.1735)). Their abstract says LSTM can bridge time lags "in excess of 1000 discrete time steps" on artificial tasks by enforcing constant error flow through "constant error carrousels" inside special units, with multiplicative gate units that learn to open and close access to that flow.

Instead of passing the whole state through a squashing $\tanh$ at every step, an LSTM keeps an isolated **Cell State ($C_t$)** that is updated mainly through an **addition**.

> [!NOTE]
> **Which gates are original?** The 1997 paper has an input gate and an output gate. The **forget gate** used in the equations below was added three years later by Gers, Schmidhuber and Cummins in "Learning to Forget: Continual Prediction with LSTM" (Neural Computation 12, 2000), because without a way to reset, the cell state can grow without limit on a continuous input stream. What most libraries call an LSTM today is the version with all three gates.

**Step 1: Gate Computations**

```mermaid
flowchart LR
    PrevH["[h_t-1, x_t]"] --> Gates["Forget: f_t = σ(...)<br/>Input: i_t = σ(...)<br/>Cand: C~_t = tanh(...)<br/>Output: o_t = σ(...)"]
```

**Step 2: Cell State Update & Hidden State Output**

```mermaid
flowchart TD
    PrevC["C_t-1 ⊙ f_t"] --> Add(("＋"))
    InC["i_t ⊙ C~_t"] --> Add
    Add --> NewC["C_t"] --> Tanh["tanh(C_t) ⊙ o_t"] --> NewH["h_t"]
```

### The Three Gates of an LSTM

1. **Forget Gate ($f_t \in [0, 1]$)**: Decides what fraction of the old cell state to keep. If $f_t = 0$, old memories are wiped; if $f_t = 1$, they pass through unaltered.
2. **Input Gate ($i_t \in [0, 1]$)**: Decides how much of the new candidate to write into the cell state.
3. **Output Gate ($o_t \in [0, 1]$)**: Filters the cell state to produce the visible hidden state $h_t$.

Because $C_t = f_t \odot C_{t-1} + i_t \odot \tilde{C}_t$ is an **addition**, the gradient along the cell-state path is multiplied only by the forget gates, $\partial C_t / \partial C_{t-1} = f_t$ (the other paths through the gates add to it), instead of by a weight matrix and a $\tanh$ derivative at every step. When the forget gates stay near 1, that path decays slowly.

---

## 4. Worked Example: Why a Long Document Stalls an LSTM Stack

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show the mechanism. It names no real company, team or date, and no cost or accuracy figure is claimed. Every number shown is computed from the stated assumptions.

**Setup (assumptions).** A team wants to translate or classify 1,000-token documents with a 4-layer LSTM stack with a hidden width of 512, and compares it with a 4-layer Transformer on the same hardware.

**What can run at the same time?** In the unrolled graph, cell $(l, t)$ needs cell $(l, t-1)$ from the same layer and cell $(l-1, t)$ from the layer below. The longest chain of cells that must run one after another (counted by the second program in Section 5) is $L + T - 1$:

| Model | Cells or layers | Longest sequential chain |
| :--- | :--- | :--- |
| 4-layer LSTM, 1,000 tokens | 4 x 1,000 = 4,000 cells | 4 + 1,000 - 1 = **1,003** cells |
| 1-layer LSTM, 1,000 tokens | 1,000 cells | **1,000** cells |
| 4-layer LSTM, 100 tokens | 400 cells | **103** cells |
| 4-layer Transformer, 1,000 tokens | 4 layers | **4** layers (all tokens inside a layer at once) |

Layers can overlap in a wavefront, so stacking layers adds only $L - 1$ to the chain, but the sequence length $T$ is a hard floor. Making the document ten times longer makes the LSTM's chain ten times longer; it does not change the Transformer's chain, though the Transformer pays quadratic attention cost instead (Lesson 05).

**What gets compressed?** An encoder-decoder LSTM that summarises the whole document in its final state squeezes 1,000 x 512 = 512,000 numbers produced along the way into the 512 numbers of one state. That is the **information bottleneck** that Lesson 05 fixes with attention.

### What Goes Wrong, and the Fix

- **The flaw**: sequential dependence along the time axis (a chain of 1,000 cells that cannot be parallelised) and a fixed-size summary.
- **A check that does NOT show the problem**: model quality on 20-token examples. Both costs only appear as the sequence gets long.
- **Checks that do**: measure training throughput at several sequence lengths (expect the LSTM's to fall as length grows when the chain dominates), and evaluate on documents whose answer depends on the first paragraph.
- **The fix the field adopted**: attention over all positions ([Bahdanau et al., 2014](https://arxiv.org/abs/1409.0473)), then the Transformer ([Vaswani et al., 2017](https://arxiv.org/abs/1706.03762)).

---

## 5. Runnable Python Example: An LSTM Cell in Plain Python

The program below uses only the standard library, so the Run button on it runs it in your browser. It builds a 2-unit LSTM layer with fixed-seed weights, feeds it four inputs and prints the forget gate, the cell state and the hidden state at each step. The output shown was produced by running it.

### Python (`lstm_cell_simulation.py`)

```python
import math
import random


def sigmoid(x):
    return 1.0 / (1.0 + math.exp(-x))


def matvec(rows, vec):
    return [sum(w * v for w, v in zip(row, vec)) for row in rows]


class MinimalLSTMCell:
    """One LSTM layer step in plain Python: four gates computed from [h_prev, x]."""

    def __init__(self, input_dim, hidden_dim, seed=42):
        rng = random.Random(seed)
        self.hidden_dim = hidden_dim
        width = hidden_dim + input_dim
        # one weight matrix per gate: forget, input, candidate, output
        self.W = {g: [[rng.uniform(-0.5, 0.5) for _ in range(width)] for _ in range(hidden_dim)]
                  for g in "fico"}
        self.b = {g: [0.0] * hidden_dim for g in "fico"}
        self.b["f"] = [1.0] * hidden_dim      # a common choice: start with the forget gate mostly open

    def step(self, x, h_prev, c_prev):
        z = h_prev + x                         # concatenate [h_prev, x]
        pre = {g: [a + b for a, b in zip(matvec(self.W[g], z), self.b[g])] for g in "fico"}
        f = [sigmoid(v) for v in pre["f"]]     # forget gate
        i = [sigmoid(v) for v in pre["i"]]     # input gate
        cand = [math.tanh(v) for v in pre["c"]]  # candidate memory
        o = [sigmoid(v) for v in pre["o"]]     # output gate
        c = [fj * cp + ij * cj for fj, cp, ij, cj in zip(f, c_prev, i, cand)]   # additive update
        h = [oj * math.tanh(cj) for oj, cj in zip(o, c)]
        return h, c, f, i, o


if __name__ == "__main__":
    cell = MinimalLSTMCell(input_dim=3, hidden_dim=2)
    inputs = [[1.0, 0.0, 0.5], [0.0, 1.0, -0.5], [0.5, 0.5, 0.0], [0.0, 0.0, 0.0]]
    h, c = [0.0, 0.0], [0.0, 0.0]
    print("step  forget gate        c (cell state)      h (hidden state)")
    for t, x in enumerate(inputs, start=1):
        h, c, f, i, o = cell.step(x, h, c)
        print(f"{t:>4}  {[round(v, 3) for v in f]}  {[round(v, 3) for v in c]}  {[round(v, 3) for v in h]}")
```

**Output:**

```text
step  forget gate        c (cell state)      h (hidden state)
   1  [0.71, 0.587]  [0.028, -0.156]  [0.014, -0.083]
   2  [0.656, 0.755]  [-0.196, 0.085]  [-0.121, 0.049]
   3  [0.67, 0.68]  [-0.244, 0.043]  [-0.133, 0.024]
   4  [0.725, 0.728]  [-0.195, 0.037]  [-0.095, 0.019]
```

The weights are random (but seeded), so the numbers carry no meaning; the point is the structure: the new cell state is `f * c_prev + i * cand`, an addition of two terms, and the hidden state is a filtered view of it.

The table in Section 4 comes from a second small program, which counts the longest chain of cells in an unrolled stack:

```python
def longest_chain(layers, steps):
    """Longest chain of cells that must run one after another in an unrolled stacked RNN.
    Cell (l, t) needs cell (l, t-1) (same layer, previous step) and cell (l-1, t) (layer below)."""
    depth = [[0] * steps for _ in range(layers)]
    for l in range(layers):
        for t in range(steps):
            below = depth[l - 1][t] if l > 0 else 0
            before = depth[l][t - 1] if t > 0 else 0
            depth[l][t] = 1 + max(below, before)
    return depth[-1][-1]


for layers, steps in [(4, 1000), (1, 1000), (4, 100)]:
    chain = longest_chain(layers, steps)
    print(f"{layers} layers x {steps:>4} tokens: {layers * steps:>5} cells, longest chain {chain:>4} = {layers} + {steps} - 1")

print(f"Numbers one hidden state can hold vs numbers the 1000 tokens produced (width 512): {512} vs {1000 * 512:,}")
```

**Output:**

```text
4 layers x 1000 tokens:  4000 cells, longest chain 1003 = 4 + 1000 - 1
1 layers x 1000 tokens:  1000 cells, longest chain 1000 = 1 + 1000 - 1
4 layers x  100 tokens:   400 cells, longest chain  103 = 4 + 100 - 1
Numbers one hidden state can hold vs numbers the 1000 tokens produced (width 512): 512 vs 512,000
```

---

## 6. Practical CLI Workflows

Watch a gradient shrink when every step multiplies it by the same factor, here 0.8 (a stand-in for the Jacobian factor of Section 2). It is standard-library Python:

```bash
python -c "
steps = 30
w = 0.8
gradient = 1.0

print('Step  | Gradient Magnitude')
print('--------------------------')
for t in range(steps):
    if t % 5 == 0 or t == steps - 1:
        print(f'{t:4d}  | {gradient:12.8f}')
    gradient *= w
"
```

**Output:**

```text
Step  | Gradient Magnitude
--------------------------
   0  |   1.00000000
   5  |   0.32768000
  10  |   0.10737418
  15  |   0.03518437
  20  |   0.01152922
  25  |   0.00377789
  29  |   0.00154743
```

At step 29 the gradient is $0.8^{29} \approx 0.0015$, about 99.8% smaller than at the start. A real RNN's factor is not constant, so this is the shape of the effect, not a measurement of any network; the hands-on lab below computes the real thing for a small tanh RNN.

---

## Going deeper: the gradient through a tanh RNN, step by step

Section 2 wrote the gradient as a product of per-step factors. Here is one such product worked by hand for a single unit, so nothing is hidden behind a matrix.

**A worked trace.** Take $h_t = \tanh(w\,h_{t-1} + 0.25)$ with $w = 0.9$ and $h_0 = 0.3$ (the 0.25 is a constant input, $0.5 \times 0.5$). Each step contributes the factor $(1 - h_t^2)\,w$ to $\partial h_T / \partial h_0$:

| $t$ | $w\,h_{t-1} + 0.25$ | $h_t$ | $1 - h_t^2$ | factor $(1 - h_t^2)\,w$ | running product |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | 0.5200 | 0.4777 | 0.7718 | 0.6946 | 0.6946 |
| 2 | 0.6799 | 0.5915 | 0.6502 | 0.5851 | 0.4065 |
| 3 | 0.7823 | 0.6540 | 0.5722 | 0.5150 | 0.2093 |

Three steps in, the signal from $h_0$ has already lost about four fifths of its size, and each factor is *below* the weight itself (0.9) because $1 - h_t^2 < 1$. The lab's first step computes the same product for longer chains and checks it against a finite difference.

**A harder case: explosion that does not last.** A recurrent weight above 1 is supposed to explode the gradient. For a single saturating $\tanh$ unit it does, but only while the unit is still in its linear range. With $w = 3$, no input and $h_0 = 0.001$, the factors are about 3 each step, so the product climbs to 426 at $T = 6$, and then the unit saturates near $0.995$, where $1 - h^2$ is about $0.01$, and the product collapses to $10^{-6}$ by $T = 12$. Lab step 4 prints this. Real networks use matrices, where a few directions can explode while others vanish; that is why Pascanu et al. analyse eigenvalues and not single numbers.

**One honest limit.** The LSTM's cell-state path multiplies the gradient by the forget gate only, but that is *one* of several paths: the gates themselves depend on $h_{t-1}$, which depends on $c_{t-1}$. Lab step 2 shows the full derivative differing from the product of forget gates (larger, in that example). An LSTM does not remove the problem; it gives the gradient a path along which it decays at a rate the network can choose. A forget gate of 0.9 still shrinks a signal to $1.7 \times 10^{-46}$ over 1,000 steps.

---

## Hands-on lab: measure the vanishing gradient, then measure what the LSTM changes

**Goal.** By the end you will have computed $\partial h_T / \partial h_0$ for a tanh unit and checked it against a finite difference, seen that a recurrent weight above 1 still gave a tiny gradient, compared the cell-state path of an LSTM with the true derivative, and counted LSTM and GRU parameters.

**Setup.** Standard-library Python for steps 1, 2 and 4 (Run button). Step 3 is also standard library; it prints a cross-check against PyTorch only if PyTorch is installed (`pip install torch`; version 2.16.0 produced the cross-check shown).

### Step 1: The product against a finite difference

```python
import math

W = 0.9          # recurrent weight           (try 1.5)
U = 0.5          # input weight
X = 0.5          # the same input at every step
H0 = 0.3         # starting hidden state


def run(w, steps, h0=H0):
    """h_t = tanh(w * h_{t-1} + U * X); returns [h_0, h_1, ..., h_T]."""
    hs = [h0]
    for _ in range(steps):
        hs.append(math.tanh(w * hs[-1] + U * X))
    return hs


def gradient_h0(w, steps):
    """d h_T / d h_0 as the product of the per-step factors (1 - h_t^2) * w."""
    hs = run(w, steps)
    g = 1.0
    for t in range(1, steps + 1):
        g *= (1.0 - hs[t] ** 2) * w
    return g


# 1. the product against a finite difference (nudge h_0 by a tiny amount and see how h_T moves)
T = 10
eps = 1e-6
numeric = (run(W, T, H0 + eps)[-1] - run(W, T, H0 - eps)[-1]) / (2 * eps)
print(f"T={T}, w={W}: product {gradient_h0(W, T):.10f}   finite difference {numeric:.10f}")

# 2. how the gradient depends on the length of the chain
print()
print(f"{'w':>5} {'T=10':>12} {'T=50':>12} {'T=100':>12}")
for w in (0.5, 0.9, 1.5, 3.0):
    row = [gradient_h0(w, t) for t in (10, 50, 100)]
    print(f"{w:>5} " + " ".join(f"{g:>12.3e}" for g in row))
```

**Output:**

```text
T=10, w=0.9: product 0.0008166201   finite difference 0.0008166202

    w         T=10         T=50        T=100
  0.5    1.293e-04    2.452e-20    5.455e-40
  0.9    8.166e-04    6.559e-18    1.576e-35
  1.5    2.523e-06    1.644e-33    1.712e-67
  3.0    6.972e-16    2.289e-85   3.198e-172
```

The first line is the check: the product of per-step factors equals the numerical derivative to nine digits, so the formula in Section 2 is the gradient and not an approximation of it. Every row of the table is tiny, and it falls by tens of orders of magnitude between $T = 10$ and $T = 100$.

### Change one thing and predict

Set `W = 1.5` (the comment on the line shows where). **Before you run it**, predict: the weight is above 1, so is the gradient at $T = 10$ larger or smaller than with $w = 0.9$?

<details>
<summary>Answer</summary>

Smaller. The table already has it: at $T = 10$ the gradient is $2.5 \times 10^{-6}$ for $w = 1.5$ against $8.2 \times 10^{-4}$ for $w = 0.9$. With a constant positive input the unit is pushed towards saturation, $h_t$ gets close to 1, $1 - h_t^2$ gets small, and that factor beats the extra weight. "Weight above 1 means explosion" is a statement about a linear recurrence; a tanh unit can defeat it.
</details>

### Step 2: The cell-state path of an LSTM

```python
import math


def sigmoid(x):
    return 1.0 / (1.0 + math.exp(-x))


# Part A: along the cell-state path only, d c_T / d c_0 is the product of the forget gates
print("forget gate held constant: d c_T / d c_0 = f ** T")
print(f"{'f':>6} {'T=100':>12} {'T=1000':>12}")
for f in (0.5, 0.9, 0.99, 0.999):
    print(f"{f:>6} {f ** 100:>12.3e} {f ** 1000:>12.3e}")

# Part B: a one-unit LSTM whose forget gate depends on h, so the other paths matter too.
# Every weight is fixed and written out; the input is the same at each step.
WF, UF, BF = 0.8, 0.6, 2.0    # forget gate
WI, UI, BI = 0.5, 0.4, 0.0    # input gate
WC, UC, BC = 0.7, 0.9, 0.0    # candidate
WO, UO, BO = 0.3, 0.2, 0.0    # output gate
X = 1.0


def lstm_run(c0, steps, h0=0.1):
    c, h, fs = c0, h0, []
    for _ in range(steps):
        f = sigmoid(WF * h + UF * X + BF)
        i = sigmoid(WI * h + UI * X + BI)
        g = math.tanh(WC * h + UC * X + BC)
        o = sigmoid(WO * h + UO * X + BO)
        c = f * c + i * g
        h = o * math.tanh(c)
        fs.append(f)
    return c, fs


print()
print("one-unit LSTM, input 1.0 at every step, nudging c_0 by a tiny amount")
print(f"{'T':>4} {'product of f':>14} {'true d c_T/d c_0':>18}")
eps = 1e-6
for T in (5, 20, 50, 100):
    c_hi, fs = lstm_run(0.5 + eps, T)
    c_lo, _ = lstm_run(0.5 - eps, T)
    prod = 1.0
    for f in fs:
        prod *= f
    print(f"{T:>4} {prod:>14.6e} {(c_hi - c_lo) / (2 * eps):>18.6e}")
```

**Output:**

```text
forget gate held constant: d c_T / d c_0 = f ** T
     f        T=100       T=1000
   0.5    7.889e-31   9.333e-302
   0.9    2.656e-05    1.748e-46
  0.99    3.660e-01    4.317e-05
 0.999    9.048e-01    3.677e-01

one-unit LSTM, input 1.0 at every step, nudging c_0 by a tiny amount
   T   product of f   true d c_T/d c_0
   5   7.722103e-01       8.848749e-01
  20   3.920786e-01       4.517482e-01
  50   1.011341e-01       1.165255e-01
 100   1.057072e-02       1.217947e-02
```

With a forget gate held at 0.99 the signal after 100 steps is still 37% of its start, against $10^{-35}$ for the tanh RNN of step 1. In the one-unit LSTM the product of forget gates is a decent guide but not the answer: the true derivative is 0.885 where the product is 0.772 at $T = 5$, and 0.0122 against 0.0106 at $T = 100$, because the other paths add to it.

### Step 3: What a GRU saves

```python
def recurrent_params(blocks, input_dim, hidden_dim):
    """A layer with `blocks` weight blocks (4 for an LSTM, 3 for a GRU), each of shape
    hidden x (input + hidden), plus two bias vectors per block (the PyTorch convention)."""
    return blocks * (hidden_dim * (input_dim + hidden_dim) + 2 * hidden_dim)


for x, h in [(512, 512), (1024, 1024)]:
    lstm = recurrent_params(4, x, h)
    gru = recurrent_params(3, x, h)
    print(f"input {x}, hidden {h}: LSTM {lstm:,}  GRU {gru:,}  GRU/LSTM = {gru / lstm:.2f}")

try:
    import torch.nn as nn            # optional: only if PyTorch is installed
except ImportError:
    print("(PyTorch not installed: skipping the cross-check)")
else:
    for x, h in [(512, 512), (1024, 1024)]:
        count = lambda m: sum(p.numel() for p in m.parameters())
        print(f"PyTorch input {x}, hidden {h}: LSTM {count(nn.LSTM(x, h)):,}  GRU {count(nn.GRU(x, h)):,}")
```

**Output:**

```text
input 512, hidden 512: LSTM 2,101,248  GRU 1,575,936  GRU/LSTM = 0.75
input 1024, hidden 1024: LSTM 8,396,800  GRU 6,297,600  GRU/LSTM = 0.75
PyTorch input 512, hidden 512: LSTM 2,101,248  GRU 1,575,936
PyTorch input 1024, hidden 1024: LSTM 8,396,800  GRU 6,297,600
```

The formula and PyTorch agree. A GRU layer has three weight blocks where an LSTM has four, so it has exactly 75% of the parameters whatever the width.

### Step 4: Explosion that saturates

```python
import math


def gradient_after(w, steps, h0, x):
    """d h_T / d h_0 for h_t = tanh(w * h_{t-1} + x), with the final h_T."""
    h, g = h0, 1.0
    for _ in range(steps):
        h = math.tanh(w * h + x)
        g *= (1.0 - h * h) * w
    return g, h


print(f"{'T':>3} {'d h_T / d h_0':>14} {'h_T':>8}")
for T in (1, 2, 3, 4, 5, 6, 8, 12, 20, 50):
    g, h = gradient_after(w=3.0, steps=T, h0=0.001, x=0.0)
    print(f"{T:>3} {g:>14.4g} {h:>8.4f}")
```

**Output:**

```text
  T  d h_T / d h_0      h_T
  1              3   0.0030
  2          8.999   0.0090
  3          26.98   0.0270
  4          80.41   0.0808
  5          227.6   0.2378
  6          426.4   0.6127
  8          4.896   0.9934
 12      4.284e-06   0.9949
 20      3.219e-18   0.9949
 50      1.102e-63   0.9949
```

For six steps the gradient grows by about a factor of three each step, to 426. Then the unit saturates at 0.9949 and the product falls by about eight orders of magnitude within six more steps. This is why exploding gradients are fought with clipping (a cap on the norm) and vanishing ones with architecture.

### Stretch

Extend step 2 to two units that are coupled (each unit's gate sees both hidden values) and check the product of forget gates against the true derivative for $\partial c^{(1)}_T / \partial c^{(1)}_0$. Does the gap get bigger or smaller than in the one-unit case? No solution is given.

### What you should have noticed

The vanishing gradient is a property of a product of many factors below 1, and the product formula is exact (step 1 matched a finite difference). Saturation makes it worse in a tanh unit, so a weight above 1 is not a safe fix. The LSTM does not repair the product; it lets the network keep a path whose factor is close to 1 (step 2), and a GRU gets a similar effect for a quarter fewer parameters (step 3). None of it makes the computation parallel along time, which is the other half of the story and the reason Lesson 05 and Lesson 06 exist.

---

## 7. Operational Validation Checkpoints

Confirm your understanding of sequential neural networks and their limitations.

<details>
<summary><b>Checkpoint 1: Why does the LSTM's additive cell state help gradients, and why did LSTMs still lose to Transformers for large language models?</b></summary>

**Analysis:**
- **Why it helps:** along the cell-state path the gradient is multiplied only by the forget gates ($\partial C_t / \partial C_{t-1} = f_t$), not by a weight matrix and a $\tanh$ derivative at every step. With $f_t$ close to 1 the signal survives many steps; the 1997 paper reports bridging lags of more than 1,000 steps on artificial tasks.
- **Why it was not enough:**
  1. **Sequential computation:** the chain of $T$ cells in Section 4 cannot be parallelised along time, however good the gradient is.
  2. **A fixed-size summary:** in an encoder-decoder, one final state must carry the whole input; [Bahdanau et al. (2014)](https://arxiv.org/abs/1409.0473) conjectured that this is a bottleneck and showed the basic encoder-decoder's quality dropping as sentences got longer.
</details>

<details>
<summary><b>Checkpoint 2: What is the primary difference between an LSTM and a GRU (Gated Recurrent Unit)?</b></summary>

**Architecture Differences:**
- **GRU Simplification:** Proposed by Cho et al. in 2014 ([arXiv:1406.1078](https://arxiv.org/abs/1406.1078)), the GRU has no separate cell state: a single state vector $h_t$.
- **Gate Count:** a GRU has **two gates**, an **update gate** ($z_t$) and a **reset gate** ($r_t$), where the LSTM has three gates plus a candidate.
- **Operational Tradeoff:** a GRU layer of the same width has three weight blocks where an LSTM has four, so **25% fewer parameters** (the lab counts them). Which one is more accurate depends on the task. Both are sequential, so both have the limitation of Section 4.
</details>

<details>
<summary><b>Checkpoint 3: Explain why bidirectional RNNs (Bi-RNNs) cannot be used for autoregressive text generation.</b></summary>

**Causality Violation:**
- **Bidirectional RNN:** runs one RNN forward ($h_1 \to h_T$) and a second backward ($h_T \to h_1$), so the representation at each position depends on past and *future* tokens. It suits tagging and classification, where the whole input is known. (Encoder-only Transformers such as BERT get the same two-sided view from attention, not from recurrence.)
- **Autoregressive Generation:** requires predicting the *next* token when the future does not yet exist. Letting a model see the future during training would let it copy the answer instead of learning to predict it.
</details>

---

## Key takeaways

- **What does the gradient through time look like?** A product of per-step factors $(1 - h_t^2)\,w$; for $h_0 = 0.3$, $w = 0.9$ the product is 0.6946, then 0.4065, then 0.2093 after three steps, and it matched a finite difference to nine digits.
- **Does a recurrent weight above 1 make a tanh RNN explode?** Not reliably: with a constant input, $w = 1.5$ gave a smaller gradient ($2.5 \times 10^{-6}$ at $T = 10$) than $w = 0.9$ ($8.2 \times 10^{-4}$), because the unit saturates; the sufficient condition for vanishing (largest eigenvalue below 1) is for a linear recurrence.
- **What does the additive cell state buy?** A path whose factor is the forget gate: at $f = 0.99$ the signal after 100 steps is 0.366 of its start, where the tanh RNN of the lab kept $10^{-35}$.
- **Is the product of forget gates the whole gradient?** No: the gates depend on $h_{t-1}$, so other paths add; in the lab the true derivative was 0.885 against a product of 0.772 at $T = 5$.
- **Who added the forget gate?** Gers, Schmidhuber and Cummins in 2000; the 1997 LSTM had input and output gates and the constant error carrousel.
- **How much does a GRU save?** One weight block in four: exactly 75% of an LSTM's parameters, 1,575,936 against 2,101,248 at width 512.

## Glossary: terms in one line

- **BPTT**: backpropagation through time, gradient descent on the unrolled recurrence, one copy of the weights per step.
- **vanishing gradient**: a gradient that shrinks roughly exponentially with the number of steps it travels back.
- **exploding gradient**: the opposite, controlled in practice by clipping the gradient's norm.
- **cell state**: the LSTM's memory vector, updated by `f * c_prev + i * candidate` instead of being overwritten.
- **forget gate**: the sigmoid that scales the old cell state, added to the LSTM in 2000.
- **GRU**: a gated unit with an update gate and a reset gate and a single state, proposed in 2014.

---

## Further Reading & Sources

- [Long Short-Term Memory (Hochreiter and Schmidhuber, Neural Computation 9(8), 1997)](https://doi.org/10.1162/neco.1997.9.8.1735) - the original LSTM: constant error carrousels, input and output gates, lags over 1,000 steps on artificial tasks.
- [Learning to Forget: Continual Prediction with LSTM (Gers, Schmidhuber, Cummins, 2000)](https://mlanthology.org/neco/2000/gers2000neco-learning) - where the forget gate comes from.
- [On the difficulty of training Recurrent Neural Networks (Pascanu, Mikolov, Bengio)](https://arxiv.org/abs/1211.5063) - the vanishing and exploding gradient analysis and gradient clipping.
- [Learning Phrase Representations using RNN Encoder-Decoder (Cho et al., 2014)](https://arxiv.org/abs/1406.1078) - the GRU and the encoder-decoder.
- [Neural Machine Translation by Jointly Learning to Align and Translate (Bahdanau, Cho, Bengio)](https://arxiv.org/abs/1409.0473) - the fixed-length-vector bottleneck and the fix.
- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Table 1 compares sequential operations and path lengths of recurrent and self-attention layers.

---

## Next

Continue to **[05-the-attention-breakthrough](../05-the-attention-breakthrough/README.md)** to see how the attention mechanism solved the fixed-vector information bottleneck.
