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
