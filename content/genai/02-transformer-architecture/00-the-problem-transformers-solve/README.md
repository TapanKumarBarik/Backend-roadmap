# The Problem Transformers Solve

> **Difficulty**: Intermediate | **Estimated Time**: 30m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Sequence Architectures:**
> **A Transformer does not do less arithmetic than a recurrent network; it does the arithmetic in a different shape.** A recurrent layer has to run its $n$ steps one after another, and a signal from the first word reaches the last word through $n - 1$ of them. Self-attention connects every pair of positions directly and can compute all of them at once. The price is a cost that grows with $n^2$.

---

**The question this lesson answers.** Why did the field replace recurrent networks with attention, and what exactly did it gain and pay for? After it you can name the three measures the Transformer paper used to compare layer types (cost per layer, sequential steps, path length), compute them for a given sequence length, and say when attention is cheaper than recurrence and when it is not.

## 1. Visual Mental Models: Recurrence vs. Self-Attention

A recurrent network reads a sequence one position at a time. The state after position $t$ is a function of the state after $t - 1$ and the input at $t$:

$$h_t = f(h_{t-1}, x_t)$$

The Transformer paper ([arXiv:1706.03762](https://arxiv.org/abs/1706.03762)) puts the consequence this way: this "inherently sequential nature precludes parallelization within training examples, which becomes critical at longer sequence lengths". Attention was already used at the time, "in conjunction with a recurrent network" in all but a few cases; the paper's step was to drop the recurrence.

**Step 1: a recurrent layer. Each state waits for the one before it.**

```mermaid
flowchart TD
    X0["x0: first word"] --> H0["h0"]
    H0 --> H1["h1: needs h0"]
    H1 --> H2["h2: needs h1"]
    H2 --> HN["h(n-1): n - 1 hops after x0"]
```

**Step 2: a self-attention layer. Every position reads every other directly.**

```mermaid
flowchart TD
    A["All n positions go in together"] --> B["One matrix product gives all n x n scores"]
    B --> C["Softmax, then weighted sum of values"]
    C --> D["All n outputs come out together"]
```

The first word and the last word are one hop apart in step 2 (the score between them), however long the sequence is. In step 1 they are $n - 1$ hops apart.

---

**Reading the two pictures.** A "hop" is one use of a layer's weights to carry information from one place to another. In step 1 the only way for the first word to influence the state at position $n - 1$ is through every state in between, so the state has to be a summary of everything before it: whatever the network wants to remember about word 0 must survive $n - 1$ rewrites. In step 2 position $n - 1$ reads word 0's vector directly through one score, and nothing has to be kept alive in between. The cost of that directness is in the first box of step 2: *all* $n$ positions, and so $n \times n$ scores, go through the layer together.

The same two pictures answer a second question, which is what a GPU can do at once. In step 1 the arrow from $h_0$ to $h_1$ must finish before the arrow from $h_1$ to $h_2$ can start, so no matter how many cores there are, the number of rounds is at least $n$. In step 2 the $n^2$ scores are independent of each other, so they can be laid out over thousands of cores in a few large matrix products. Whether that makes a particular program faster on particular hardware has to be measured; the count of sequential rounds is what the pictures show.

---

## 2. The Three Measures the Paper Used

Section 4 of the paper compares layer types on three things. Here $n$ is the sequence length, $d$ the width of each position's vector, $k$ the kernel size of a convolution and $r$ the neighbourhood of "restricted" attention. The entries are from the paper's Table 1:

| Layer type | Cost per layer | Sequential operations | Maximum path length |
| :--- | :--- | :--- | :--- |
| Self-attention | $O(n^2 \cdot d)$ | $O(1)$ | $O(1)$ |
| Recurrent | $O(n \cdot d^2)$ | $O(n)$ | $O(n)$ |
| Convolutional | $O(k \cdot n \cdot d^2)$ | $O(1)$ | $O(\log_k n)$ with dilated kernels |
| Self-attention, restricted to a neighbourhood $r$ | $O(r \cdot n \cdot d)$ | $O(1)$ | $O(n/r)$ |

- **Cost per layer** is the work in one layer. Attention scores every pair of positions, which is $n^2$ pairs of $d$-dimensional vectors. The paper says self-attention is cheaper than recurrence "when the sequence length $n$ is smaller than the representation dimensionality $d$".
- **Sequential operations** is how many steps cannot start until an earlier one has finished. This is what decides how well the work spreads over a GPU's thousands of cores.
- **Maximum path length** is how many layer hops a signal needs between the farthest pair of positions. The paper's argument: "the shorter these paths... the easier it is to learn long-range dependencies".

The paper also names a cost of the new design: "reduced effective resolution due to averaging attention-weighted positions", which it counters with multiple heads (Lesson 08).

**Convolutions and restricted attention, in numbers.** The table's other two rows are worth a count. A stack of convolutions with kernel size $k$ widens what each position can see by $k - 1$ positions per layer, so reaching across $n$ positions takes about $(n - 1)/(k - 1)$ layers with contiguous kernels. With dilated kernels (each layer skips further than the last) the reach multiplies instead, and about $\log_k n$ layers are enough; this is the paper's $O(n/k)$ and $O(\log_k n)$. For $n = 1{,}024$ and $k = 3$ that is 512 layers against 7, and the second program of Section 4 prints the whole table. Restricted attention, where each position looks only at $r$ neighbours, pays $r \cdot n$ scores per layer instead of $n^2$, and needs about $n / r$ layers to connect the two ends. Each row of Table 1 is a different point on the same trade: fewer or cheaper connections per layer, more layers (a longer path) to cover the sequence.

```mermaid
flowchart TD
    A["Connect all n positions in every layer"] --> B["Self-attention: n x n scores, path 1"]
    C["Connect a few neighbours per layer"] --> D["Convolution or restricted attention: cheaper layer, path grows with n"]
    E["Connect each position to the one before"] --> F["Recurrence: cheapest links, path n - 1, steps cannot overlap"]
```

---

## 3. Worked Example: How Far Does a Signal Travel?

> [!NOTE]
> **A constructed example, not a real incident.** It uses a one-number recurrent network and hand-set attention scores, so that every number can be reproduced by the program in Section 4. It says nothing about any particular trained model, and no real system, company or measurement is described.

**Setup.** Take a recurrent network whose whole state is one number, $h_t = \tanh(w \, h_{t-1} + x_t)$. Feed it a first input of $0.5$ and zeros after that. Bump the first input by $10^{-6}$ and see how much the **last** state moves. That ratio is how much the last state depends on the first input: roughly, the size of the signal that survives the trip.

| Sequence length $n$ | Hops | Influence, $w = 0.9$ | Influence, $w = 1.0$ |
| ---: | ---: | ---: | ---: |
| 8 | 7 | 0.2096 | 0.2726 |
| 64 | 63 | 0.0005013 | 0.02431 |
| 256 | 255 | 8.2e-13 | 0.003368 |
| 1,024 | 1,023 | 5.9e-48 | 0.0004329 |

With $w = 0.9$ every hop shrinks the signal, so after 1,023 hops it is about $10^{-48}$ and no training signal could use it. With $w = 1.0$ the loss is slower, because the derivative of $\tanh$ is below 1 once the state is away from 0, but it still falls by a factor of 7 to 8 for every 4 times the length. (With a factor above 1 per hop the opposite happens and the signal blows up. Long recurrent networks have to live between the two.) The same recurrence is what the backward pass multiplies through, which is the vanishing-gradient problem; gated cells like the LSTM were built to ease it, and the paper's point is only that a path of length $n$ is harder to learn through than a path of length 1.

**Attention instead.** The last position sums over all $n$ positions in a single softmax, so position 0 is one hop away. Whether it receives weight depends on its score against the others. With the score of position 0 set by hand to $s$ and every other score 0, the weight on position 0 is $e^s / (e^s + n - 1)$:

| $n$ | $s = 5$ | $s = 10$ | $s = 15$ |
| ---: | ---: | ---: | ---: |
| 8 | 0.9550 | 0.9997 | 1.0000 |
| 64 | 0.7020 | 0.9971 | 1.0000 |
| 512 | 0.2251 | 0.9773 | 0.9998 |
| 4,096 | 0.0350 | 0.8432 | 0.9987 |

Two things to read off. The path is always one hop, so a high enough score reaches position 0 at any length. And the weight dilutes as $n$ grows: a score of 5 that dominates at $n = 8$ is nearly lost at $n = 4,096$, so a trained model has to learn to score what matters high enough. That is a different problem from vanishing signals, and an easier one to optimise.

<!-- play: genai-dilution -->

**Gated memory.** The best-known answer to the vanishing signal is the gate. Take the simplest cell with a forget gate $f$ between 0 and 1: $c_t = f \, c_{t-1} + x_t$. The effect of the first input on the last memory is then exactly $f^{n-1}$, because each hop multiplies by $f$. This is a simplified cell with constant gates, not a full LSTM (a real one computes its gates from the input), but it shows the arithmetic every gated design has to live with:

| $n$ | $f = 0.90$ | $f = 0.99$ | $f = 0.999$ |
| ---: | ---: | ---: | ---: |
| 8 | 0.4783 | 0.9321 | 0.9930 |
| 64 | 0.001310 | 0.5309 | 0.9389 |
| 512 | 4.1e-24 | 0.005883 | 0.5997 |
| 5,001 | 1.6e-229 | 1.5e-22 | 0.006721 |

A forget gate of 0.99 carries about half the signal across 64 positions and almost nothing across 5,000 (1.5e-22). Getting to 5,001 positions with half the signal intact needs $f = 0.5^{1/5000} = 0.99986$, a gate that almost never forgets, and a cell that almost never forgets cannot also react quickly to new input. Gates make long memory possible; they do not make the path short.

**The cost side.** With $d = 512$ (the width of the paper's base model), the attention layer's $n^2 d$ is 134,217,728 at $n = 512$, equal to the recurrent layer's $n d^2$, and 8 times larger at $n = 4,096$. Below $n = d$ attention is the cheaper layer, above it the more expensive one, exactly as the paper's sentence says.

---

## 4. Runnable Python Example: The Three Tables

The program below uses only the standard library, so the Run button runs it in your browser. It produces the three tables of Section 3; the output shown is pasted from a run.

```python
import math


def rnn_last_state(xs, w):
    """A one-number recurrent network: h_t = tanh(w * h_(t-1) + x_t), starting from h = 0."""
    h = 0.0
    for x in xs:
        h = math.tanh(w * h + x)
    return h


# 1. How much does the LAST state depend on the FIRST input after n steps?
print("influence of the first input on the last state (finite difference, bump of 1e-6):")
print(f"{'n':>6} {'path':>6} {'w=0.9':>12} {'w=1.0':>12}")
for n in (8, 64, 256, 1024):
    cells = []
    for w in (0.9, 1.0):
        xs = [0.5] + [0.0] * (n - 1)
        bumped = [0.5 + 1e-6] + [0.0] * (n - 1)
        slope = (rnn_last_state(bumped, w) - rnn_last_state(xs, w)) / 1e-6
        cells.append(slope)
    print(f"{n:>6} {n - 1:>6} {cells[0]:12.3e} {cells[1]:12.3e}")

# 2. Attention: one softmax over n scores. The last position looks back at position 0.
print()
print("weight the last position puts on position 0 (its score is s, every other score is 0):")
print(f"{'n':>6} {'s=5':>10} {'s=10':>10} {'s=15':>10}")
for n in (8, 64, 512, 4096):
    row = []
    for s in (5, 10, 15):
        row.append(math.exp(s) / (math.exp(s) + (n - 1)))
    print(f"{n:>6} " + " ".join(f"{v:10.4f}" for v in row))

# 3. Cost: n^2 * d for attention against n * d^2 for a recurrent layer (constants dropped)
d = 512
print()
print(f"per-layer cost with d = {d} (units of multiply-adds, constants dropped):")
print(f"{'n':>6} {'attention n^2*d':>18} {'recurrent n*d^2':>18} {'ratio n/d':>10}")
for n in (64, 512, 4096):
    print(f"{n:>6} {n * n * d:>18,} {n * d * d:>18,} {n / d:>10.3f}")
```

**Output:**

```text
influence of the first input on the last state (finite difference, bump of 1e-6):
     n   path        w=0.9        w=1.0
     8      7    2.096e-01    2.726e-01
    64     63    5.013e-04    2.431e-02
   256    255    8.215e-13    3.368e-03
  1024   1023    5.927e-48    4.329e-04

weight the last position puts on position 0 (its score is s, every other score is 0):
     n        s=5       s=10       s=15
     8     0.9550     0.9997     1.0000
    64     0.7020     0.9971     1.0000
   512     0.2251     0.9773     0.9998
  4096     0.0350     0.8432     0.9987

per-layer cost with d = 512 (units of multiply-adds, constants dropped):
     n    attention n^2*d    recurrent n*d^2  ratio n/d
    64          2,097,152         16,777,216      0.125
   512        134,217,728        134,217,728      1.000
  4096      8,589,934,592      1,073,741,824      8.000
```

The scores in part 2 are set by hand. A trained model's scores come from learned matrices (Lessons 03 to 06), so these numbers show the shape of the effect, not what any real model does.

**A second program: gates, convolution layers and restricted attention.** The first program measured one recurrent cell and one attention row. The second computes the other three things the section above quoted: the signal left after $n - 1$ hops through a forget gate, the number of convolution layers needed to connect the two ends of a sequence, and the cost of restricting attention to a neighbourhood. It is also standard-library Python.

```python
import math

# A gated recurrent cell with one number of memory: c_t = f * c_(t-1) + i * x_t.
# The derivative of the last memory with respect to the first input is i * f^(n-1).
print("signal left after n-1 hops with a forget gate f (input gate 1):")
print(f"{'n':>7} {'f=0.90':>12} {'f=0.99':>12} {'f=0.999':>12}")
for n in (8, 64, 512, 5001, 100001):
    print(f"{n:>7} " + " ".join(f"{f ** (n - 1):12.3e}" for f in (0.90, 0.99, 0.999)))

# How many convolution layers does it take for the first position to reach the last?
print()
print(f"{'n':>7} {'k':>3} {'plain stack (n-1)/(k-1)':>26} {'dilated stack ceil(log_k n)':>29}")
for n in (64, 1024, 65536):
    for k in (3, 5):
        plain = math.ceil((n - 1) / (k - 1))
        dilated = math.ceil(math.log(n) / math.log(k))
        print(f"{n:>7} {k:>3} {plain:>26} {dilated:>29}")

# Restricted attention: neighbourhood r gives a path of about n / r layers
print()
for n, r in ((4096, 64), (4096, 512), (131072, 512)):
    print(f"n={n:>7} r={r:>4}: scores per layer {r * n:>14,} instead of {n * n:>18,}; path length about {math.ceil(n / r)}")
```

**Output:**

```text
signal left after n-1 hops with a forget gate f (input gate 1):
      n       f=0.90       f=0.99      f=0.999
      8    4.783e-01    9.321e-01    9.930e-01
     64    1.310e-03    5.309e-01    9.389e-01
    512    4.149e-24    5.883e-03    5.997e-01
   5001   1.631e-229    1.500e-22    6.721e-03
 100001    0.000e+00    0.000e+00    3.539e-44

      n   k    plain stack (n-1)/(k-1)   dilated stack ceil(log_k n)
     64   3                         32                             4
     64   5                         16                             3
   1024   3                        512                             7
   1024   5                        256                             5
  65536   3                      32768                            11
  65536   5                      16384                             7

n=   4096 r=  64: scores per layer        262,144 instead of         16,777,216; path length about 64
n=   4096 r= 512: scores per layer      2,097,152 instead of         16,777,216; path length about 8
n= 131072 r= 512: scores per layer     67,108,864 instead of     17,179,869,184; path length about 256
```

Three things to read off. The gate rows reproduce the table in Section 3: $0.99^{5000} = 1.5 \times 10^{-22}$. The convolution rows show how much the dilated stack saves, 7 layers against 512 at $n = 1{,}024$ with $k = 3$, and at $n = 65{,}536$ it is 11 against 32,768. And at $n = 131{,}072$ restricting attention to $r = 512$ shrinks 17,179,869,184 scores to 67,108,864, at the price of a path of about 256 layers: the same trade as in the table, now with numbers.

---

## 5. Practical CLI Workflows

The cost model of this lesson can be checked against real models in a minute, because every model that publishes a `config.json` states its context length, number of heads and number of layers. The program below reads the config of a public Hugging Face repository and prints how many attention scores one layer builds when the context is full. It needs network access, so it is a plain code block, not for the Run button.

```python
import json
import sys
import urllib.request

# usage: python context_cost.py REPO   (reads config.json of a public Hugging Face repo)
repo = sys.argv[1]
cfg = json.load(urllib.request.urlopen(f"https://huggingface.co/{repo}/resolve/main/config.json"))
n = cfg.get("max_position_embeddings") or cfg.get("n_positions")
heads = cfg.get("num_attention_heads") or cfg.get("n_head")
layers = cfg.get("num_hidden_layers") or cfg.get("n_layer")
per_layer = heads * n * n
print(f"{repo}: context {n:,}, {heads} heads, {layers} layers")
print(f"  scores in one layer at full context: {per_layer:,}")
print(f"  as a 16-bit table: {per_layer * 2 / 2**30:.2f} GiB per layer")
```

Run it on the three models whose configs were opened for this lesson (GPT-2 small, Llama 2 7B and Llama 3 8B; the last two through public mirrors, since the original repositories are gated):

```bash
python context_cost.py openai-community/gpt2
python context_cost.py NousResearch/Llama-2-7b-hf
python context_cost.py NousResearch/Meta-Llama-3-8B
```

```text
openai-community/gpt2: context 1,024, 12 heads, 12 layers
  scores in one layer at full context: 12,582,912
  as a 16-bit table: 0.02 GiB per layer
NousResearch/Llama-2-7b-hf: context 4,096, 32 heads, 32 layers
  scores in one layer at full context: 536,870,912
  as a 16-bit table: 1.00 GiB per layer
NousResearch/Meta-Llama-3-8B: context 8,192, 32 heads, 32 layers
  scores in one layer at full context: 2,147,483,648
  as a 16-bit table: 4.00 GiB per layer
```

Going from a 1,024-token context to an 8,192-token one is 8 times longer and, with 32 heads against 12, 171 times as many scores per layer. These are scores in one layer; whether a given implementation ever stores the whole table at once is a property of its kernel, and this lesson does not cover that.

The same repositories show the cost in the weights file. The header of a `.safetensors` file lists every tensor's name, shape and type and can be read with two small range requests, without downloading the weights:

```python
import json, struct, urllib.request

url = "https://huggingface.co/openai-community/gpt2/resolve/main/model.safetensors"
def get(a, b):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes={a}-{b}"})).read()

n = struct.unpack("<Q", get(0, 7))[0]            # the first 8 bytes: length of the JSON header
header = json.loads(get(8, 7 + n))
for name in ("h.0.attn.bias", "h.0.attn.c_attn.weight", "wpe.weight"):
    print(name, header[name]["shape"], header[name]["dtype"])
```

```text
h.0.attn.bias [1, 1, 1024, 1024] F32
h.0.attn.c_attn.weight [768, 2304] F32
wpe.weight [1024, 768] F32
```

The first line is a 1,024 x 1,024 table stored once per layer: GPT-2 keeps a fixed grid of positions in the file because its attention is built for a context of exactly 1,024 positions. The third is the table of position vectors, one row per position (Lesson 09 onward).

---

---

## Going deeper: what the $n^2$ costs, and what stayed sequential

**The $n \times n$ score matrix.** Attention builds one score for every pair of positions, per head and per layer. If a program stores the full matrix in 16-bit numbers, one head of one layer needs $n^2 \times 2$ bytes:

| $n$ | Scores | Memory per head per layer |
| ---: | ---: | ---: |
| 512 | 262,144 | 0.5 MiB |
| 4,096 | 16,777,216 | 32 MiB |
| 32,768 | 1,073,741,824 | 2,048 MiB |
| 131,072 | 17,179,869,184 | 32,768 MiB |

Each factor of 8 in length is a factor of 64 in scores. This is why long context is expensive, and why the paper's restricted attention, with path length $O(n/r)$, is a trade it flagged as future work. (Some implementations avoid ever storing the whole matrix; this lesson does not cover them.)

**What attention does not fix.** Attention parallelises the pass over a sequence you already have, as in training and in reading a prompt. A decoder that generates text is still autoregressive: the paper says the decoder generates "one element at a time", each step consuming the previous outputs, so producing 500 tokens takes 500 sequential steps even in a Transformer.

**What attention loses.** Attention treats its input as a set: swap two words and the output rows swap with them, nothing else changes (Lesson 05 shows it). A recurrent network gets word order for free from its structure; the Transformer has to add it back (Lessons 09 to 11). It also gives up the recurrent network's built-in assumption that nearby words matter most, which has to be learned from data instead.

---

## Hands-on lab: measure the signal and the cost yourself

**Goal.** By the end you will have reproduced the first tables of this lesson, found the gate value a long memory needs, counted the layers a convolutional stack needs for a longer sequence, and priced the full-context score table of a model from its own config.

**Setup.** Python 3, standard library only for steps 1 to 3 (Run button); step 4 needs network access. Programs: the two of Section 4 and the script of Section 5.

### Step 1: Reproduce the first tables

Paste the first program of Section 4 into a file and run it. The output should match the one printed there to the digits shown. If part 1 differs in the last digit, the cause is the version of the math library; the orders of magnitude should still agree.

### Step 2: How slow must the gate be?

The gated cell loses a factor $f$ per hop. Find the $f$ that keeps half of the signal over $n = 5{,}001$ positions:

```python
n = 5001
f = 0.5 ** (1 / (n - 1))
print(f"f = {f:.7f}   check: f^(n-1) = {f ** (n - 1):.4f}")
print(f"a gate of 0.99 keeps {0.99 ** (n - 1):.2e}")
```

```text
f = 0.9998614   check: f^(n-1) = 0.5000
a gate of 0.99 keeps 1.50e-22
```

The gate has to be 0.9998614, forgetting about 1 part in 7,200 per step. Compare that with the 0.99 of the table.

### Step 3: Layers for a longer sequence

Change `n` in the second program's convolution loop to 10,000 and run both kernel sizes you like. For $k = 3$ the plain stack needs 5,000 layers and the dilated stack 9; for $k = 9$ they are 1,250 and 5.

```python
import math
for k in (3, 9):
    print(k, math.ceil((10000 - 1) / (k - 1)), math.ceil(math.log(10000) / math.log(k)))
```

```text
3 5000 9
9 1250 5
```

### Step 4: Price a context from a config

Run `context_cost.py` of Section 5 on a model of your choice and compare the scores per layer with $n^2$ times the number of heads. For Llama 2 7B the script printed 536,870,912 scores per layer, which is $32 \times 4096^2$: the 32 heads, each with a $4096 \times 4096$ table.

### Change one thing and predict

Keep $s = 10$ and keep growing $n$. **Before you run it**, predict the length at which the weight on position 0 falls to exactly one half.

<details>
<summary>Answer</summary>

The weight is $e^{10} / (e^{10} + n - 1)$, which equals 0.5 when $n - 1 = e^{10} = 22,026.47$, so $n \approx 22,027$. Checking by running the formula at $n = 22{,}027$ gives 0.500005. A score of 10 is therefore plenty at $n = 4,096$ (0.8432) and only a coin flip at about 22,000 positions.
</details>

### Stretch

Change the recurrent network of the first program so that its decay is as slow as you can make it while the signal still reaches $n = 1,024$ at above $10^{-3}$ (try $w$ between 1.0 and 1.3, and try zeros after the first input versus small random inputs). What happens to the last state when $w$ is large? No solution is given.

### What you should have noticed

A recurrent signal has to survive every hop, and a slightly-less-than-1 factor per hop is a disaster after a thousand of them. A gate can slow the loss, but only by remembering almost everything, which a cell cannot do while also reacting to new input. An attention signal has one hop, but has to win a softmax against every other position, and a fixed score loses ground as the sequence lengthens. Convolutions and restricted attention sit between the two. None of these is free: they move the difficulty somewhere else, and the cost of the Transformer's choice is the $n^2$ in the table, which the configs of real models turn into gigabytes.

---

## 6. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run for each. None is an incident report; each is a question whose answer the numbers of this lesson settle.

<details>
<summary><b>Checkpoint 1: "Attention is cheaper than an LSTM, so switch the 2,000-token log classifier to a Transformer."</b></summary>

**What to check.** Which side of $n = d$ the model is on. With $d = 512$ and $n = 2{,}000$, $n^2 d$ is 2,048,000,000 and $n d^2$ is 524,288,000, so the attention layer does about 3.9 times as many operations (the ratio is $n/d = 3.9$). The paper's claim of a cheaper layer holds below $n = d$, and this input is above it. That does not decide the matter, because a count of operations is not a measurement of time: sequential steps, memory use and the hardware all matter. **The check:** time both models on your hardware at your real sequence lengths, with a fixed batch size, before deciding; the count tells you which direction to expect, not the answer.
</details>

<details>
<summary><b>Checkpoint 2: "The service runs out of memory when users paste long documents."</b></summary>

**What to check.** The score table. From the model's config, the number of scores in one layer at length $n$ is heads times $n^2$: at Llama 3 8B's full 8,192 context that is 2,147,483,648 scores, 4.00 GiB as a 16-bit table, for one layer. If a kernel builds the whole table, memory grows with the square of the document length: doubling the length quadruples it. **The check:** run `context_cost.py` (Section 5) on your model, then measure peak memory at $n$, $2n$ and $4n$ with your serving stack. If the peak grows by 4 times per doubling, the table is being stored; if not, your kernel avoids it and the cause is elsewhere (the key-value cache, for one; Lesson 15).
</details>

<details>
<summary><b>Checkpoint 3: "Our recurrent model cannot learn that the answer depends on the first sentence."</b></summary>

**What to check.** How far the training signal has to travel and how much of it arrives. In the one-number cell of Section 3 the influence of an input 255 positions back was 8.2e-13 (with $w = 0.9$). For a gated cell with $f = 0.99$ and a dependency 500 positions back it is $0.99^{499} = 0.0066$. **The check:** take the model's hidden state at the end of a long example, change the first token, and measure how much the final state moves, as the first program does with its finite difference. If the change is orders of magnitude below what it is for a nearby token, the model cannot use that dependency however much data it sees. A shorter path (attention, or a window that restarts memory at the dependency) removes the cause.
</details>

---

## Key takeaways

- **What is the Transformer paper's complaint about recurrence?** Its "inherently sequential nature precludes parallelization within training examples", which gets worse at longer sequence lengths; a recurrent layer needs $O(n)$ sequential operations and has a maximum path length of $O(n)$.
- **What does self-attention give instead?** $O(1)$ sequential operations and $O(1)$ path length: every position reads every other in one step, at a cost of $O(n^2 \cdot d)$ per layer.
- **When is attention cheaper than a recurrent layer?** When $n$ is smaller than $d$, since $n^2 d$ against $n d^2$ has the ratio $n / d$; at $d = 512$ and $n = 4,096$ attention costs 8 times as much.
- **Why does a long path hurt?** In the one-number example a factor of 0.9 per hop leaves a signal of $5.9 \times 10^{-48}$ after 1,023 hops, so nothing can be learned through it.
- **Does attention fix every long-range problem?** No: the weight a fixed score earns shrinks as $n$ grows (0.9550 at $n = 8$ and 0.0350 at $n = 4,096$ for a score of 5), and the score matrix grows as $n^2$.
- **Does a Transformer generate text in parallel?** Only the pass over known text is parallel; a decoder still produces one token per step.

## Glossary: terms in one line

- **recurrent network**: a model that reads a sequence one position at a time, carrying a state from step to step.
- **sequential operations**: the number of steps in a layer that cannot start before an earlier step ends.
- **maximum path length**: the largest number of hops a signal needs between two positions in the layer.
- **self-attention**: a layer in which each position forms a weighted average of all positions, with weights from pairwise scores.
- **vanishing gradient**: a training signal that shrinks towards zero as it is multiplied through many steps.
- **autoregressive**: producing one output at a time, each depending on the ones before it.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Sections 1 and 4 and Table 1: the complaint about sequential computation and the comparison of layer types used in this lesson.

---

## Next

Continue to **[01-the-math-you-actually-need-vectors-matrices-dot-products](../01-the-math-you-actually-need-vectors-matrices-dot-products/README.md)** for the dot product and the matrix product, the two operations all the scores above are made of.
