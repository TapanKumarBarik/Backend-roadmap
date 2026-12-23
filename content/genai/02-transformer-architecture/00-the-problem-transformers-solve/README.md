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

**Goal.** By the end you will have reproduced the three tables of Section 3, found the sequence length at which a fixed attention score stops dominating, and seen that the recurrent signal loss depends on $w$.

**Setup.** Python 3, standard library only. Paste the program of Section 4 into a file and run it, or press Run.

1. **Run it.** The output should match the one printed above, to the digits shown. If part 1 differs in the last digit, the cause is the version of the math library; the orders of magnitude should still agree.
2. **Read part 1 down a column.** For $w = 0.9$, divide the influence at $n = 64$ by the one at $n = 8$. The result is 0.0024, close to $0.9^{56} = 0.0027$, because 56 extra hops each multiply by about $0.9$ (the $\tanh$ slope shrinks the signal slightly more).
3. **Read part 2 across a row.** At $n = 512$ the weights are 0.2251, 0.9773 and 0.9998. Each extra 5 points of score multiplies the odds against position 0 by $e^{-5}$, which is about 0.0067.
4. **Read part 3.** Find the row where the two costs are equal. It is $n = d$.

### Change one thing and predict

Keep $s = 10$ and keep growing $n$. **Before you run it**, predict the length at which the weight on position 0 falls to exactly one half.

<details>
<summary>Answer</summary>

The weight is $e^{10} / (e^{10} + n - 1)$, which equals 0.5 when $n - 1 = e^{10} = 22,026.47$, so $n \approx 22,027$. Checking by running the formula at $n = 22{,}027$ gives 0.500005. A score of 10 is therefore plenty at $n = 4,096$ (0.8432) and only a coin flip at about 22,000 positions.
</details>

### Stretch

Change the recurrent network so that its decay is as slow as you can make it while the signal still reaches $n = 1,024$ at above $10^{-3}$ (try $w$ between 1.0 and 1.3, and try zeros after the first input versus small random inputs). What happens to the last state when $w$ is large? No solution is given.

### What you should have noticed

A recurrent signal has to survive every hop, and a slightly-less-than-1 factor per hop is a disaster after a thousand of them. An attention signal has one hop, but has to win a softmax against every other position, and a fixed score loses ground as the sequence lengthens. Neither architecture is "free": they move the difficulty somewhere else, and the cost of the Transformer's choice is the $n^2$ in the table.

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
