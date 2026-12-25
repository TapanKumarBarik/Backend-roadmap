# Module 10: Model and Tensor Parallelism

> **Difficulty**: Advanced | **Estimated Time**: 55m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Tensor Parallelism**
> **Split each weight matrix so that every GPU computes a piece of the answer without waiting for the others, and communicate only where the pieces must be added.** In a transformer layer, cutting the first matrix of each block by *columns* and the second by *rows* needs just one all-reduce per block, two per layer in the forward pass and two in the backward pass. Those all-reduces move activations, not gradients, they sit between dependent matrix multiplies, and they happen at every layer of every micro-batch. That is why tensor parallelism belongs inside a server with a fast GPU-to-GPU link.

---

## 1. The question this lesson answers

[Module 09](../09-data-parallelism/README.md) ended with a wall: data parallelism puts the whole model, with all 16 bytes per parameter of its training states, on every GPU, so a model that does not fit on one GPU does not fit on any number of data-parallel ones. This module answers: **how do you split a model across GPUs, which split costs the least communication, and where does that communication become a problem?**

After this module you will be able to:

- Tell the two families of model parallelism apart (splitting by layers, splitting inside layers) and say why the first leaves GPUs idle.
- Derive the Megatron-LM split of the MLP block (first matrix by columns, second by rows) and of attention (by heads), and say why splitting the first matrix by rows would be wrong.
- Count the communication: 4 all-reduces per layer, each on a (tokens x hidden) tensor, and compute their size for a real model.
- Explain why tensor parallelism stays inside a server, how it combines with data parallelism, and what fraction of memory it saves.
- Check from a `config.json` whether a model can be split P ways, and read from a safetensors header which dimension of each weight a split would cut.

The code in this lesson was run on 2026-12-24. The pure-Python programs use only the standard library (Run button). One program starts two processes on this machine's CPU, connected with the `gloo` backend (the laptop has one GPU and the Windows PyTorch build used here has no NCCL), and runs a real tensor-parallel transformer layer with autograd on them. It was torch 2.14.1; its output is pasted from the run.

---

## 2. Visual Mental Models

### Two families

Model parallelism means the model is too big for one GPU, so its parts live on different GPUs. There are two ways to cut it.

```text
  by layers (pipeline / "naive" model parallelism)         inside layers (tensor parallelism)

  GPU 0: layers 1-16  ->  GPU 1: layers 17-32               every layer is on every GPU:
                                                             GPU 0: left half of each matrix
  one GPU works while the other waits                        GPU 1: right half of each matrix
  (1 / P of the time each, without micro-batching)           all GPUs work on the same tokens at once,
                                                             adding their partial results
```

Cutting by layers needs little communication (one activation tensor per stage boundary) but leaves GPUs idle unless the batch is split into micro-batches, which is Module 11's subject. Cutting inside layers keeps every GPU busy and needs communication inside every layer. This module is about the second.

### The MLP block, split across two GPUs

The MLP is $Y = \mathrm{GeLU}(XA)\,B$. Give each GPU a block of *columns* of $A$ and the matching *rows* of $B$. Each GPU then applies the non-linearity to its own columns and multiplies by its own rows of $B$, producing a partial result of the full output shape. One all-reduce adds the partials.

```mermaid
flowchart TD
    X["X (tokens x d)<br/>on every GPU"] --> A0["GPU 0: X A0<br/>GeLU, then times B0"]
    X --> A1["GPU 1: X A1<br/>GeLU, then times B1"]
    A0 -- partial Y0 --> AR["All-reduce:<br/>Y = Y0 + Y1"]
    A1 -- partial Y1 --> AR
```

### The four communications of one layer

Megatron-LM's two helper operators are conjugates. **f** is the identity in the forward pass and an all-reduce in the backward pass (it sits where the input enters a split block). **g** is an all-reduce in the forward pass and the identity in the backward pass (it sits where the partial results are summed). A layer has an attention block and an MLP block, each wrapped by one f and one g.

```mermaid
flowchart TD
    I["Input to the layer"] --> F1["f: all-reduce in backward"]
    F1 --> AT["Attention, heads split<br/>across GPUs"]
    AT --> G1["g: all-reduce in forward"]
    G1 --> F2["f: all-reduce in backward"]
    F2 --> ML["MLP, columns then rows"]
    ML --> G2["g: all-reduce in forward"]
```

---

## 3. The Mechanics

### Why layer-splitting alone wastes GPUs

If the model's first half is on GPU 0 and its second half on GPU 1, GPU 1 cannot start until GPU 0 has finished with the batch, and GPU 0 has nothing to do while GPU 1 works. With $P$ stages and one batch, each GPU is busy $1/P$ of the time. The program `mp_memory_util.py` below computes it for a forward-only schedule: 50%, 25% and 12.5% for 2, 4 and 8 stages, rising to 94%, 84% and 70% when the batch is cut into 16 micro-batches that flow through the stages. Pipeline parallelism, with its schedules and its bubble, is the next module. The rest of this module concerns the other cut.

### Tensor parallelism of the MLP: columns, then rows

The Megatron-LM paper (Shoeybi et al., 2019, [arXiv:1909.08053](https://arxiv.org/abs/1909.08053), Section 3) gives the argument. Write the first multiplication as $Y = \mathrm{GeLU}(XA)$ and consider two ways of splitting $A$ across GPUs.

- **Split $A$ by rows** (and $X$ by columns): then $XA = X_1 A_1 + X_2 A_2$, a sum of partial products. The non-linearity needs the *whole* sum: $\mathrm{GeLU}(X_1A_1 + X_2A_2) \neq \mathrm{GeLU}(X_1A_1) + \mathrm{GeLU}(X_2A_2)$. So the GPUs must communicate before the GeLU.
- **Split $A$ by columns**, $A = [A_1, A_2]$: then $XA = [XA_1, XA_2]$ and each GPU can apply GeLU to its own columns independently. The paper says this "removes a synchronization point".

So $A$ is split by columns. The second multiplication then takes each GPU's GeLU output directly, so $B$ is split by *rows*: $Z = \mathrm{GeLU}(XA_1)B_1 + \mathrm{GeLU}(XA_2)B_2$. Each term is a full-shaped (tokens x $d$) partial result and their sum is the output, so one all-reduce is all that is needed: "a single all-reduce operation in the forward pass (g operator) and a single all-reduce in the backward pass (f operator)". The program `tp_mlp.py` checks this: the column-then-row split matches the unsplit MLP to $10^{-15}$ for $P$ = 1, 2, 4, 8, while splitting $A$ by rows gives a result that is off by 3.55.

### Tensor parallelism of attention: heads

Multi-head attention is already $H$ independent computations. The paper partitions the query, key and value matrices "in a column parallel fashion such that the matrix multiply corresponding to each attention head is done locally on one GPU", with no communication needed to complete the attention. The output projection after attention is split by rows and takes the parallel attention's output directly. The partial outputs are summed by one all-reduce. Together the attention block and the MLP block "perform all GEMMs in a simple transformer layer using only two all-reduces in the forward path and two in the backward path" (the paper's Figure 4: 4 total communication operations per layer). `tp_attention.py` checks the head split against unsplit attention to $4 \times 10^{-16}$.

### The vocabulary

The output embedding is $h \times v$ with $v$ in the tens of thousands (50,257 for GPT-2), so it is worth splitting along the vocabulary. The obvious next step, gathering the logits from all GPUs, would move $b \times s \times v$ numbers. The paper instead fuses the parallel output GEMM with the cross-entropy loss, so only $b \times s$ scalars are communicated. For the batch of 8 sequences of 1,024 tokens and the padded vocabulary of 51,200 from the paper's experiments, that is 419,430,400 numbers against 8,192, a factor of 51,200.

### What it costs

Per layer, per micro-batch, each of the 4 all-reduces moves a tensor of (tokens in the micro-batch) x (hidden size) numbers. With a ring all-reduce each GPU sends $2(P-1)/P$ of that. For Mistral-7B's shapes (hidden size 4,096, 32 layers) and a micro-batch of 8,192 tokens in BF16, one all-reduce tensor is 64 MiB, a layer's four cost 448 MiB per GPU at $P = 8$, and a full forward plus backward over the 32 layers moves 15.03 GB per GPU (`tp_comm.py`). Three differences from data parallelism's gradient all-reduce matter:

1. **It scales with tokens, not parameters.** Data parallelism's all-reduce is once per optimiser step and proportional to the parameter count (25.35 GB per GPU for this model at $P = 8$). Tensor parallelism's is proportional to the tokens processed, and recurs for every micro-batch.
2. **It sits on the critical path.** The next matrix multiply needs the all-reduced result, so unlike DDP's gradient buckets it cannot simply be hidden behind a long backward pass. (This is a property of the basic scheme described in the paper; implementations may overlap parts of it.)
3. **It is frequent and fine-grained**: 4 per layer, 128 per forward-backward for a 32-layer model.

So the link speed matters a great deal. The A100 data sheet lists NVLink at 600 GB/s and PCIe Gen4 at 64 GB/s (listed rates are ceilings). The 15.03 GB above would take at least 25.1 ms over NVLink and 234.9 ms over PCIe, for one micro-batch.

### Where tensor parallelism is placed

The Megatron-LM paper's hardware makes the point: 300 GB/s between GPUs inside a server via NVSwitch, 100 GB/s between servers over InfiniBand. Its model-parallel groups are "two or more GPUs within the same server" (Appendix B.1), and the data-parallel groups cut across servers: the 8.3-billion-parameter model uses "8 GPUs per model parallel group and 64-way data parallelism, for a total of 512 GPUs". The follow-up paper (Narayanan et al., 2021, [arXiv:2104.04473](https://arxiv.org/abs/2104.04473)) states it as a rule, "Takeaway #1: ... tensor model parallelism should generally be used up to degree $g$ when using $g$-GPU servers, and then pipeline model parallelism can be used to scale up to larger models across servers". Its introduction gives the reasons: across servers the tensor-parallel all-reduce "needs to go through inter-server links, which are slower than the high-bandwidth NVLink", and "a high degree of model parallelism can create small matrix multiplications (GEMMs), potentially decreasing GPU utilization".

### What the Megatron-LM paper measured

| Result | Number | Where in the paper |
| :--- | :--- | :--- |
| Largest configuration | 8.3 billion parameters on 512 V100 GPUs, 8-way model parallel x 64-way data parallel | Abstract, Section 5.1, Appendix B.1 |
| Sustained throughput | 15.1 PetaFLOPs, 76% scaling efficiency against a single-GPU baseline of 1.2B parameters that sustains 39 TFLOPs (30% of peak) | Abstract |
| Model parallel alone, 8.3B on 8 GPUs | 77% of linear scaling | Section 5.1.1 |
| Model + data parallel, 8.3B on 512 GPUs | 74% of linear scaling | Section 5.1.1 |
| Fewer, larger heads | efficiency 82%, 80%, 77% for 16, 24, 32 attention heads (hidden size per head 192, 128, 96) on the 8.3B model, 8-way | Appendix D, Table 7 |
| Strong scaling, 1.2B model, fixed batch | speed-up 1.0, 1.64, 2.34, 2.98 on 1, 2, 4, 8 GPUs | Appendix D, Table 8 |

The last two rows are the honest part: tensor parallelism is not free. The strong-scaling speed-up of 2.98 on 8 GPUs is well below 8, because the communication does not shrink with the work, and more heads means smaller matrix multiplies. The 77% figure is a *weak scaling* result in which the model grows with the number of GPUs, which is the case tensor parallelism exists for. The paper itself notes the strong baseline: 39 TFLOPs is 30% of one V100's peak.

### What it saves, and what it does not

With the Megatron plan, each GPU holds $1/P$ of every big matrix and so $1/P$ of the model states: 107.9 GiB becomes 54.0, 27.0 and 13.5 GiB per GPU at $P$ = 2, 4 and 8 for a 7.24-billion-parameter model, and 80 GiB of states holds up to 42.9 billion parameters at $P = 8$ (`mp_memory_util.py`, 16 bytes per parameter). Small tensors (layer-norm weights, some biases) are replicated, and the activations are not necessarily reduced by the same factor: the ZeRO paper (Section 4.2) notes that model parallelism "by design requires a replication of the activations", the problem its ZeRO-R part attacks. Memory is the reason to use tensor parallelism; communication is its price.

<!-- play: genai-tp-split -->

---

## 4. Worked Example

> [!NOTE]
> **Constructed, not a real incident.** The scenario is invented to put the numbers side by side. The shapes are from the real `config.json` and safetensors header of Mistral-7B-v0.1 (CLI section); every figure is computed by a program in this lesson.

**Setup.** A team has a node with 8 GPUs of 80 GiB each, connected at the A100 data sheet's 600 GB/s NVLink, and wants to train a model with Mistral-7B's shape. Data parallelism alone fails: 107.9 GiB of states per GPU does not fit (Module 09). What does tensor parallelism of degree 8 give?

**Memory.** Each of the 8 GPUs holds one eighth of every matrix: 13.5 GiB of states instead of 107.9. That leaves most of the 80 GiB for activations. The plan comes straight from the safetensors header: for layer 0, `q_proj`, `k_proj`, `v_proj`, `gate_proj` and `up_proj` are cut by output features (columns of the product), `o_proj` and `down_proj` by input features (rows), and the layer norms are replicated: 218,112,000 numbers in the layer become 27,271,168 on each GPU, 12.50% (the CLI program prints each tensor's shape before and after).

**Communication.** For a micro-batch of 8,192 tokens, each of the 4 all-reduces per layer moves a 64 MiB tensor, 448 MiB per GPU per layer at $P = 8$, 15.03 GB per GPU for the 32 layers' forward and backward pass. At the listed 600 GB/s that is at least 25.1 ms per micro-batch. If the same 8 GPUs were connected only by PCIe at 64 GB/s, it is at least 234.9 ms, nine times as long, and unlike a gradient all-reduce it cannot be pushed to once per optimiser step.

**Whether it divides.** Mistral-7B has 32 query heads, 8 key/value heads, an MLP inner size of 14,336 and a vocabulary of 32,000: all divisible by 2, 4 and 8. Qwen2.5-7B has 28 query heads and 4 key/value heads: it cannot be cut 8 ways with whole heads (28 / 8 = 3.5, 4 / 8 = 0.5), and a 4-way split leaves one key/value head per GPU. That is a hard constraint of the head split that no amount of memory arithmetic reveals; the CLI program checks it.

**Scaling beyond a node.** To use 64 GPUs, the team would keep tensor parallelism at degree 8 inside each node and use data parallelism across 8 such groups: 8 x 8 = 64, the Megatron-LM pattern (8-way x 64-way = 512 GPUs for the paper's largest run). Each data-parallel all-reduce then moves a gradient shard that is one eighth as large as the full gradient.

---

## 5. Runnable Python Example

Four pure-Python programs (Run button) and one PyTorch program on two CPU processes. All outputs are pasted from runs on 2026-12-24.

### Program 1: the MLP split, checked

The program builds a small MLP ($d = 8$, inner size 32, 5 tokens), runs it unsplit, then with $A$ cut by columns and $B$ by rows over $P$ simulated GPUs with the final sum standing in for the all-reduce, and finally with $A$ cut the wrong way (by rows). The last table gives the weights per GPU and the size of the one all-reduce for a real-size block.

```python
import math
import random

# Tensor parallelism of the MLP block y = GeLU(x A) B, simulated on one machine. A is d x 4d, B is 4d x d.
# "Column-parallel A": GPU p owns a block of columns A_p. "Row-parallel B": GPU p owns the matching rows B_p.
random.seed(0)
d, h, rows = 8, 32, 5                                   # hidden size 8, inner size 4d = 32, 5 tokens

def matmul(X, W):
    return [[sum(a * b for a, b in zip(r, col)) for col in zip(*W)] for r in X]

def gelu(v):
    return 0.5 * v * (1 + math.erf(v / math.sqrt(2)))

def apply(M, f):
    return [[f(v) for v in r] for r in M]

def add(*Ms):
    return [[sum(vs) for vs in zip(*rs)] for rs in zip(*Ms)]

X = [[random.gauss(0, 1) for _ in range(d)] for _ in range(rows)]
A = [[random.gauss(0, 0.5) for _ in range(h)] for _ in range(d)]
B = [[random.gauss(0, 0.5) for _ in range(d)] for _ in range(h)]
dense = matmul(apply(matmul(X, A), gelu), B)

def tp_mlp(P):
    w = h // P
    partial = []
    for p in range(P):
        A_p = [row[p * w:(p + 1) * w] for row in A]               # columns p*w .. (p+1)*w - 1 of A
        B_p = B[p * w:(p + 1) * w]                                # the matching rows of B
        partial.append(matmul(apply(matmul(X, A_p), gelu), B_p))  # no communication yet: GeLU acts on this GPU's columns
    return add(*partial)                                          # ONE all-reduce (sum) of rows x d numbers

def wrong_row_split_A(P):
    """Split A by ROWS instead (and X by columns): each GPU makes a partial pre-activation. GeLU of a partial sum is wrong."""
    w = d // P
    partial = []
    for p in range(P):
        X_p = [r[p * w:(p + 1) * w] for r in X]
        A_p = A[p * w:(p + 1) * w]
        partial.append(matmul(apply(matmul(X_p, A_p), gelu), B))   # GeLU applied BEFORE the sum over GPUs
    return add(*partial)

err = lambda M: max(abs(a - b) for r1, r2 in zip(M, dense) for a, b in zip(r1, r2))
print("max difference from the unsplit MLP")
for P in (1, 2, 4, 8):
    print(f"  column-parallel A + row-parallel B, P = {P}: {err(tp_mlp(P)):.1e}")
print(f"  A split by rows (partial sums before GeLU), P = 2: {err(wrong_row_split_A(2)):.2f}   <- not equal, GeLU(a + b) != GeLU(a) + GeLU(b)")

print("\nper-GPU weights of the block and the one all-reduce, for a real size (d = 4096, 4d = 16384, BF16)")
D, H = 4096, 16384
print(f"{'P':>3} {'weights per GPU':>16} {'MiB':>9} {'all-reduce payload (8,192 tokens)':>38}")
for P in (1, 2, 4, 8):
    n = 2 * D * H // P
    print(f"{P:>3} {n:>16,} {n * 2 / 2**20:>9,.0f} {8192 * D * 2 / 2**20:>34,.0f} MiB")
```

**Output:**

```text
max difference from the unsplit MLP
  column-parallel A + row-parallel B, P = 1: 0.0e+00
  column-parallel A + row-parallel B, P = 2: 8.9e-16
  column-parallel A + row-parallel B, P = 4: 8.9e-16
  column-parallel A + row-parallel B, P = 8: 8.9e-16
  A split by rows (partial sums before GeLU), P = 2: 3.55   <- not equal, GeLU(a + b) != GeLU(a) + GeLU(b)

per-GPU weights of the block and the one all-reduce, for a real size (d = 4096, 4d = 16384, BF16)
  P  weights per GPU       MiB      all-reduce payload (8,192 tokens)
  1      134,217,728       256                                 64 MiB
  2       67,108,864       128                                 64 MiB
  4       33,554,432        64                                 64 MiB
  8       16,777,216        32                                 64 MiB
```

The column-then-row split reproduces the unsplit output to $9 \times 10^{-16}$ for every $P$. Splitting $A$ by rows is wrong by 3.55 (an error of the same size as the output), because the GeLU was applied to partial sums. In the real-size block the weights per GPU fall as $1/P$ (256 MiB, 128, 64, 32 MiB), and the all-reduce payload stays at 64 MiB for 8,192 tokens whatever $P$ is, because it has the shape of the activation, not of the weights.

### Program 2: attention by heads, and why the loss is fused

```python
import math
import random

# Tensor parallelism of multi-head attention. Heads are independent, so give each GPU H / P whole heads:
# GPU p owns the columns of Wq, Wk, Wv for its heads (column-parallel) and the matching rows of the output projection Wo
# (row-parallel). The partial outputs are summed with ONE all-reduce.
random.seed(1)
d, H, seq = 8, 4, 6
dh = d // H
X = [[random.gauss(0, 1) for _ in range(d)] for _ in range(seq)]
W = {name: [[random.gauss(0, 0.5) for _ in range(d)] for _ in range(d)] for name in ("q", "k", "v", "o")}

def matmul(A, B):
    return [[sum(a * b for a, b in zip(r, col)) for col in zip(*B)] for r in A]

def head_attention(Q, K, V):
    out = []
    for i in range(len(Q)):
        s = [sum(a * b for a, b in zip(Q[i], K[j])) / math.sqrt(len(Q[0])) for j in range(len(K))]
        m = max(s); e = [math.exp(v - m) for v in s]; z = sum(e)
        out.append([sum(e[j] / z * V[j][t] for j in range(len(V))) for t in range(len(V[0]))])
    return out

def attention_for_heads(heads):
    """Run the given heads and multiply by the matching rows of Wo. Returns seq x d (a partial sum if not all heads)."""
    cols = [c for h in heads for c in range(h * dh, (h + 1) * dh)]
    Q, K, V = (matmul(X, [[row[c] for c in cols] for row in W[n]]) for n in "qkv")   # this GPU's columns of Wq, Wk, Wv
    outs = []
    for k in range(len(heads)):
        sl = slice(k * dh, (k + 1) * dh)
        outs.append(head_attention([r[sl] for r in Q], [r[sl] for r in K], [r[sl] for r in V]))
    concat = [sum((o[i] for o in outs), []) for i in range(seq)]
    return matmul(concat, [W["o"][c] for c in cols])                                  # rows of Wo for these heads

dense = attention_for_heads(list(range(H)))
print(f"d = {d}, {H} heads of width {dh}, {seq} tokens")
for P in (1, 2, 4):
    parts = [attention_for_heads(list(range(p * H // P, (p + 1) * H // P))) for p in range(P)]
    total = [[sum(vs) for vs in zip(*rs)] for rs in zip(*parts)]                       # the all-reduce
    print(f"  P = {P}: GPU p runs {H // P} head(s); max difference from the unsplit attention {max(abs(a - b) for r1, r2 in zip(total, dense) for a, b in zip(r1, r2)):.1e}")

# Why the loss is fused with the output projection (Megatron-LM, Section 3): gathering the logits is far larger.
b, s, v = 8, 1024, 51_200
print(f"\nvocabulary-parallel output layer, batch {b}, sequence {s}, vocabulary {v:,}:")
print(f"  all-gather of the logits moves b x s x v = {b * s * v:,} numbers")
print(f"  fusing the loss and communicating one scalar per token moves b x s = {b * s:,} numbers ({b * s * v // (b * s):,} times fewer)")
```

**Output:**

```text
d = 8, 4 heads of width 2, 6 tokens
  P = 1: GPU p runs 4 head(s); max difference from the unsplit attention 0.0e+00
  P = 2: GPU p runs 2 head(s); max difference from the unsplit attention 4.4e-16
  P = 4: GPU p runs 1 head(s); max difference from the unsplit attention 4.4e-16

vocabulary-parallel output layer, batch 8, sequence 1024, vocabulary 51,200:
  all-gather of the logits moves b x s x v = 419,430,400 numbers
  fusing the loss and communicating one scalar per token moves b x s = 8,192 numbers (51,200 times fewer)
```

Giving each GPU whole heads (and the matching rows of the output projection) reproduces the unsplit attention to $4 \times 10^{-16}$ for 1, 2 and 4 GPUs. The last block is the paper's reason for fusing the output layer with the loss: communicating one scalar per token instead of the logits is 51,200 times less.

### Program 3: how much communication, for real shapes

```python
# What tensor parallelism costs in communication, per transformer layer and per step, from the shapes of real models.
# Megatron-LM (Figure 4): 4 all-reduces per layer, 2 in the forward pass and 2 in the backward pass, each on a tensor of
# (tokens in the micro-batch) x (hidden size) numbers. A ring all-reduce sends 2 (P - 1) / P of that per GPU.
MODELS = {                                  # hidden size, layers, from config.json files read 2026-12-24
    "Mistral-7B-v0.1": (4096, 32),
    "Qwen2.5-7B": (3584, 28),
}
tokens = 8192                               # one micro-batch of 4 sequences x 2,048 tokens, an assumed example
bytes_per = 2                               # BF16 activations
print(f"tokens per micro-batch: {tokens:,}; activations in BF16")
print(f"{'model':<16} {'P':>3} {'one all-reduce tensor':>22} {'per layer, 4 all-reduces, per GPU':>34} {'whole step, per GPU':>20}")
for name, (h, layers) in MODELS.items():
    for P in (2, 4, 8):
        t = tokens * h * bytes_per
        per_layer = 4 * 2 * (P - 1) / P * t
        print(f"{name:<16} {P:>3} {t / 2**20:>17.0f} MiB {per_layer / 2**20:>29,.0f} MiB {per_layer * layers / 1e9:>16.2f} GB")

print("\nsame model, same bytes, but two very different links (A100 data sheet: NVLink 600 GB/s, PCIe Gen4 64 GB/s; listed rates are ceilings)")
h, layers = MODELS["Mistral-7B-v0.1"]
P = 8
step = 4 * 2 * (P - 1) / P * tokens * h * bytes_per * layers
for link, bw in (("NVLink 600 GB/s", 600e9), ("PCIe Gen4 64 GB/s", 64e9)):
    print(f"  {link:<18} at least {step / bw * 1e3:7.1f} ms per forward+backward of the micro-batch, and it sits on the critical path")

print("\nfor comparison, the data-parallel gradient all-reduce for the same model (BF16 gradients, once per step, can overlap with backward):")
G = 7_241_732_096 * 2
print(f"  P = 8: {2 * 7 / 8 * G / 1e9:.2f} GB per GPU")
```

**Output:**

```text
tokens per micro-batch: 8,192; activations in BF16
model              P  one all-reduce tensor  per layer, 4 all-reduces, per GPU  whole step, per GPU
Mistral-7B-v0.1    2                64 MiB                           256 MiB             8.59 GB
Mistral-7B-v0.1    4                64 MiB                           384 MiB            12.88 GB
Mistral-7B-v0.1    8                64 MiB                           448 MiB            15.03 GB
Qwen2.5-7B         2                56 MiB                           224 MiB             6.58 GB
Qwen2.5-7B         4                56 MiB                           336 MiB             9.87 GB
Qwen2.5-7B         8                56 MiB                           392 MiB            11.51 GB

same model, same bytes, but two very different links (A100 data sheet: NVLink 600 GB/s, PCIe Gen4 64 GB/s; listed rates are ceilings)
  NVLink 600 GB/s    at least    25.1 ms per forward+backward of the micro-batch, and it sits on the critical path
  PCIe Gen4 64 GB/s  at least   234.9 ms per forward+backward of the micro-batch, and it sits on the critical path

for comparison, the data-parallel gradient all-reduce for the same model (BF16 gradients, once per step, can overlap with backward):
  P = 8: 25.35 GB per GPU
```

For Mistral-7B at $P = 8$ and a micro-batch of 8,192 tokens, one all-reduce tensor is 64 MiB, a layer's four are 448 MiB per GPU, and the step is 15.03 GB per GPU. Qwen2.5-7B's smaller hidden size (3,584) gives 392 MiB per layer. The time is the ceiling arithmetic of the two listed link rates: 25.1 ms and 234.9 ms. The last line compares with data parallelism: 25.35 GB per GPU per *optimiser step*, against 15.03 GB per GPU per *micro-batch* here.

### Program 4: memory, idle time, and how the degrees multiply

```python
GiB = 2 ** 30
BYTES = 16                                           # mixed-precision Adam: 2 + 2 + 12 bytes per parameter (ZeRO paper, Section 3.1)

# 1. Splitting the model splits its states. Tensor parallelism of degree P gives each GPU 1/P of the matrices.
#    (Layer norms and a few biases are replicated, which this ignores: they are a tiny share of the parameters.)
print("model states per GPU with tensor parallelism of degree P (16 bytes per parameter, nothing else counted)")
print(f"{'model':<18} {'P=1':>10} {'P=2':>10} {'P=4':>10} {'P=8':>10}   fits in 80 GiB at")
for name, p in (("Mistral-7B", 7_241_732_096), ("13B", 13e9), ("70B", 70e9)):
    row = [p * BYTES / P / GiB for P in (1, 2, 4, 8)]
    fits = next((P for P, v in zip((1, 2, 4, 8), row) if v < 80), None)
    print(f"{name:<18} " + " ".join(f"{v:>7.1f} GiB" for v in row) + f"   {'P = ' + str(fits) if fits else 'more than P = 8'}")
print(f"with P = 8, 80 GiB of states holds up to {80 * GiB / BYTES * 8 / 1e9:.1f} billion parameters (nothing left for activations)")

# 2. Splitting by LAYERS without micro-batching ("naive model parallelism"): stage s can start only after stage s - 1 finishes.
def utilisation(stages, micro_batches):
    """Each stage takes 1 time unit per micro-batch for forward. Stage s runs micro-batch m at time m + s (the earliest it can)."""
    total_time = micro_batches + stages - 1
    busy = stages * micro_batches
    return busy / (stages * total_time)

print("\nlayers split over P stages, forward pass only: share of GPU-time spent computing")
print(f"{'stages P':>9} {'1 batch':>9} {'4 micro-batches':>17} {'16 micro-batches':>18}")
for P in (2, 4, 8):
    print(f"{P:>9} {utilisation(P, 1):>9.1%} {utilisation(P, 4):>17.1%} {utilisation(P, 16):>18.1%}")

# 3. The degrees multiply. Megatron-LM's largest run (Appendix B.1): 8-way model parallel groups, 64-way data parallel.
print("\nGPUs = tensor-parallel degree x data-parallel degree (x pipeline stages, if any)")
for tp, dp in ((8, 64), (4, 16), (2, 8)):
    print(f"  {tp}-way tensor parallel x {dp}-way data parallel = {tp * dp} GPUs; each model replica spans {tp} GPUs")
```

**Output:**

```text
model states per GPU with tensor parallelism of degree P (16 bytes per parameter, nothing else counted)
model                     P=1        P=2        P=4        P=8   fits in 80 GiB at
Mistral-7B           107.9 GiB    54.0 GiB    27.0 GiB    13.5 GiB   P = 2
13B                  193.7 GiB    96.9 GiB    48.4 GiB    24.2 GiB   P = 4
70B                 1043.1 GiB   521.5 GiB   260.8 GiB   130.4 GiB   more than P = 8
with P = 8, 80 GiB of states holds up to 42.9 billion parameters (nothing left for activations)

layers split over P stages, forward pass only: share of GPU-time spent computing
 stages P   1 batch   4 micro-batches   16 micro-batches
        2     50.0%             80.0%              94.1%
        4     25.0%             57.1%              84.2%
        8     12.5%             36.4%              69.6%

GPUs = tensor-parallel degree x data-parallel degree (x pipeline stages, if any)
  8-way tensor parallel x 64-way data parallel = 512 GPUs; each model replica spans 8 GPUs
  4-way tensor parallel x 16-way data parallel = 64 GPUs; each model replica spans 4 GPUs
  2-way tensor parallel x 8-way data parallel = 16 GPUs; each model replica spans 2 GPUs
```

The first table: tensor parallelism makes Mistral-7B's states fit in 80 GiB from $P = 2$ (54.0 GiB), a 13B model from $P = 4$ (48.4 GiB), and a 70B model not at all within 8 GPUs (130.4 GiB at $P = 8$): for that, the next modules add pipeline parallelism and ZeRO. The second table repeats the idle-GPU arithmetic of layer splitting (an idealised forward-only schedule, not Module 11's full treatment), and the last shows the product rule.

### Program 5: a real tensor-parallel transformer layer on two processes

This program runs one transformer layer (attention with 4 heads, then an MLP, with residuals) twice: dense on each process as a reference, and tensor-parallel across 2 processes connected with `gloo`. The parallel version implements Megatron's f and g operators as custom autograd functions, so the backward pass includes the all-reduces the paper describes. Each rank keeps only its columns of $W_q, W_k, W_v$ and $W_1$ and its rows of $W_o$ and $W_2$, and runs 2 of the 4 heads. The program compares the output, the gradient of the input and the gradients of four weight shards against the dense computation, and counts every all-reduce. It needs PyTorch, so it is a plain block with no Run button; it uses float64 so differences are rounding only.

```python
import math
import os
import tempfile

import torch
import torch.distributed as dist
import torch.multiprocessing as mp
import torch.nn.functional as F

P = 2                                              # tensor-parallel degree: two processes on this machine's CPU, gloo backend
D, HEADS, SEQ = 64, 4, 16                          # hidden size 64, 4 heads of width 16, 16 tokens
DH = D // HEADS
COMM = {"forward": [], "backward": []}             # numbers moved by each all-reduce, recorded below

class CopyToTP(torch.autograd.Function):
    """Megatron's f: identity in the forward pass, all-reduce in the backward pass."""
    @staticmethod
    def forward(ctx, x):
        return x
    @staticmethod
    def backward(ctx, g):
        g = g.clone(); dist.all_reduce(g); COMM["backward"].append(g.numel()); return g

class ReduceFromTP(torch.autograd.Function):
    """Megatron's g: all-reduce in the forward pass, identity in the backward pass."""
    @staticmethod
    def forward(ctx, x):
        x = x.clone(); dist.all_reduce(x); COMM["forward"].append(x.numel()); return x
    @staticmethod
    def backward(ctx, g):
        return g

def full_weights():
    g = torch.Generator().manual_seed(0)
    r = lambda *s: (torch.randn(*s, generator=g, dtype=torch.float64) * 0.2).requires_grad_()
    return dict(Wq=r(D, D), Wk=r(D, D), Wv=r(D, D), Wo=r(D, D), bo=r(D), W1=r(D, 4 * D), b1=r(4 * D), W2=r(4 * D, D), b2=r(D))

def attention(x, Wq, Wk, Wv, Wo, bo, heads, tp):
    h = CopyToTP.apply(x) if tp else x
    q, k, v = (h @ W for W in (Wq, Wk, Wv))                                   # this rank's heads only
    out = []
    for i in range(heads):
        s = slice(i * DH, (i + 1) * DH)
        att = torch.softmax(q[:, s] @ k[:, s].T / math.sqrt(DH), dim=-1)
        out.append(att @ v[:, s])
    y = torch.cat(out, dim=-1) @ Wo                                           # this rank's rows of Wo: a partial sum
    return (ReduceFromTP.apply(y) if tp else y) + bo

def mlp(x, W1, b1, W2, b2, tp):
    h = CopyToTP.apply(x) if tp else x
    y = F.gelu(h @ W1 + b1) @ W2                                              # column-parallel, GeLU, row-parallel: a partial sum
    return (ReduceFromTP.apply(y) if tp else y) + b2

def block(x, w, heads, tp):
    h = x + attention(x, w["Wq"], w["Wk"], w["Wv"], w["Wo"], w["bo"], heads, tp)
    return h + mlp(h, w["W1"], w["b1"], w["W2"], w["b2"], tp)

def worker(rank, init):
    dist.init_process_group("gloo", init_method=init, rank=rank, world_size=P)
    full = full_weights()
    x = torch.randn(SEQ, D, dtype=torch.float64, generator=torch.Generator().manual_seed(1))

    # dense reference: every process runs it, only rank 0 prints
    xd = x.clone().requires_grad_()
    out_d = block(xd, full, HEADS, tp=False)
    out_d.pow(2).sum().backward()

    # tensor-parallel copy: this rank keeps columns of Wq, Wk, Wv and W1, rows of Wo and W2, and its heads
    c, hc = D // P, 4 * D // P
    sh = {
        "Wq": full["Wq"][:, rank * c:(rank + 1) * c], "Wk": full["Wk"][:, rank * c:(rank + 1) * c], "Wv": full["Wv"][:, rank * c:(rank + 1) * c],
        "Wo": full["Wo"][rank * c:(rank + 1) * c], "bo": full["bo"],
        "W1": full["W1"][:, rank * hc:(rank + 1) * hc], "b1": full["b1"][rank * hc:(rank + 1) * hc],
        "W2": full["W2"][rank * hc:(rank + 1) * hc], "b2": full["b2"],
    }
    sh = {k: v.detach().clone().requires_grad_() for k, v in sh.items()}
    xt = x.clone().requires_grad_()
    out_t = block(xt, sh, HEADS // P, tp=True)
    out_t.pow(2).sum().backward()

    if rank == 0:
        print(f"{P} processes (gloo, CPU); hidden {D}, {HEADS} heads, {SEQ} tokens, float64")
        print(f"  output of the block: max |tensor-parallel - dense| = {(out_t - out_d).abs().max().item():.1e}")
        rel = lambda a, b: (a - b).abs().max().item() / a.abs().max().item()
        print(f"  gradient of the input: max difference            = {(xt.grad - xd.grad).abs().max().item():.1e} (relative to the largest entry {rel(xd.grad, xt.grad):.1e})")
        slices = {"Wq": (full["Wq"].grad[:, :c], sh["Wq"].grad), "Wo": (full["Wo"].grad[:c], sh["Wo"].grad),
                  "W1": (full["W1"].grad[:, :hc], sh["W1"].grad), "W2": (full["W2"].grad[:hc], sh["W2"].grad)}
        for name, (a, b) in slices.items():
            print(f"  gradient of rank 0's shard of {name}: max difference from the dense slice = {(a - b).abs().max().item():.1e} (relative {rel(a, b):.1e})")
        n_dense = sum(v.numel() for k, v in full.items() if k in ("Wq", "Wk", "Wv", "Wo", "W1", "W2"))
        n_rank = sum(v.numel() for k, v in sh.items() if k in ("Wq", "Wk", "Wv", "Wo", "W1", "W2"))
        print(f"  matrix weights: dense {n_dense:,}, per rank {n_rank:,} ({n_rank / n_dense:.0%})")
        print(f"  all-reduces in the forward pass: {len(COMM['forward'])} of {COMM['forward'][0]:,} numbers each; in the backward pass: {len(COMM['backward'])} of {COMM['backward'][0]:,} numbers each")
        print(f"  = 4 per layer, each on (tokens x hidden) = {SEQ} x {D} = {SEQ * D:,} numbers, {4 * SEQ * D * 8:,} bytes per layer in float64")
    dist.destroy_process_group()

if __name__ == "__main__":
    path = os.path.join(tempfile.mkdtemp(), "rendezvous")
    mp.spawn(worker, args=("file:///" + path.replace("\\", "/"),), nprocs=P)
```

**Output:**

```text
2 processes (gloo, CPU); hidden 64, 4 heads, 16 tokens, float64
  output of the block: max |tensor-parallel - dense| = 2.5e-14
  gradient of the input: max difference            = 1.1e-12 (relative to the largest entry 3.7e-16)
  gradient of rank 0's shard of Wq: max difference from the dense slice = 3.2e-12 (relative 8.4e-16)
  gradient of rank 0's shard of Wo: max difference from the dense slice = 1.1e-12 (relative 3.8e-16)
  gradient of rank 0's shard of W1: max difference from the dense slice = 8.0e-13 (relative 7.3e-16)
  gradient of rank 0's shard of W2: max difference from the dense slice = 8.0e-13 (relative 5.2e-16)
  matrix weights: dense 49,152, per rank 24,576 (50%)
  all-reduces in the forward pass: 2 of 1,024 numbers each; in the backward pass: 2 of 1,024 numbers each
  = 4 per layer, each on (tokens x hidden) = 16 x 64 = 1,024 numbers, 32,768 bytes per layer in float64
```

The tensor-parallel layer reproduces the dense one: the output differs by $2.5 \times 10^{-14}$, and the gradient of the input and of the four weight shards by relative errors of $10^{-16}$ to $10^{-15}$, so the f and g operators give the correct backward pass, not only the correct forward. Each rank holds 50% of the matrix weights (24,576 of 49,152). And the counter confirms the paper's figure: 2 all-reduces in the forward pass and 2 in the backward pass, 4 per layer, each of 1,024 numbers = 16 tokens x 64 hidden.

---

## 6. Practical CLI Workflows

### Can this model be split P ways, and how would each weight be cut?

Two questions before you launch a tensor-parallel job: does the model's shape divide, and what does the split plan look like. Both can be answered from files, without downloading weights. The first reads `config.json`; the second reads the first 200,000 bytes of a weight file (the header lists every tensor's shape) and applies the Megatron plan to layer 0.

```python
import json
import sys

# usage: python tp_check.py config.json [config.json ...]
# Can this model be split P ways with the Megatron-LM plan? Attention heads, key/value heads, the MLP's inner size and the
# vocabulary must divide evenly by P (or be padded, or replicated).
if len(sys.argv) < 2:
    print("usage: python tp_check.py config.json [config.json ...]")
for path in sys.argv[1:]:
    c = json.load(open(path))
    fields = {"heads": c["num_attention_heads"], "kv heads": c.get("num_key_value_heads", c["num_attention_heads"]),
              "mlp inner": c["intermediate_size"], "vocab": c["vocab_size"]}
    print(f"{path}: " + ", ".join(f"{k} {v:,}" for k, v in fields.items()))
    for P in (2, 4, 8):
        bad = [k for k, v in fields.items() if v % P]
        print(f"  P = {P}: " + ("all divide evenly" if not bad else "does NOT divide: " + ", ".join(f"{k} ({fields[k]:,} / {P} = {fields[k] / P:,.2f})" for k in bad)))
```

```python
import json
import struct
import sys

# usage: python shard_plan.py head.bin P
# Reads the tensor shapes of layer 0 from the first bytes of a .safetensors file and prints how the Megatron-LM plan would
# split each one P ways. In a Hugging Face checkpoint a linear layer's weight has shape [out_features, in_features].
if len(sys.argv) < 3:
    sys.exit("usage: python shard_plan.py head.bin P")
raw = open(sys.argv[1], "rb").read()
n = struct.unpack("<Q", raw[:8])[0]
header = json.loads(raw[8:8 + n])
P = int(sys.argv[2])
RULE = {"q_proj": "column", "k_proj": "column", "v_proj": "column", "o_proj": "row",
        "gate_proj": "column", "up_proj": "column", "down_proj": "row"}
total = split = 0
print(f"{'tensor (layer 0)':<42} {'shape':>16} {'rule':>10} {'shape on one of ' + str(P) + ' GPUs':>24}")
for name, t in header.items():
    if not name.startswith("model.layers.0."):
        continue
    shape = t["shape"]
    kind = next((k for k in RULE if k in name), None)
    rule = RULE.get(kind, "replicate")
    per = list(shape)
    if rule == "column":
        per[0] //= P                                  # split the output features
    elif rule == "row":
        per[1] //= P                                  # split the input features
    n_all = 1
    n_one = 1
    for a, b in zip(shape, per):
        n_all *= a
        n_one *= b
    total += n_all
    split += n_one
    print(f"{name.removeprefix('model.layers.0.'):<42} {str(shape):>16} {rule:>10} {str(per):>24}")
print(f"layer 0: {total:,} numbers in all, {split:,} per GPU = {split / total:.2%}")
```

```bash
for m in mistralai/Mistral-7B-v0.1 Qwen/Qwen2.5-7B EleutherAI/pythia-160m; do
  curl -sL https://huggingface.co/$m/raw/main/config.json -o cfg_$(basename $m).json
done
python tp_check.py cfg_Mistral-7B-v0.1.json cfg_Qwen2.5-7B.json cfg_pythia-160m.json
echo
# the first 200,000 bytes of a weight file hold its header; layer 0 is listed in it
curl -sL -r 0-199999 https://huggingface.co/mistralai/Mistral-7B-v0.1/resolve/main/model-00001-of-00002.safetensors -o head_mistral.bin
python shard_plan.py head_mistral.bin 8
```

```text
cfg_Mistral-7B-v0.1.json: heads 32, kv heads 8, mlp inner 14,336, vocab 32,000
  P = 2: all divide evenly
  P = 4: all divide evenly
  P = 8: all divide evenly
cfg_Qwen2.5-7B.json: heads 28, kv heads 4, mlp inner 18,944, vocab 152,064
  P = 2: all divide evenly
  P = 4: all divide evenly
  P = 8: does NOT divide: heads (28 / 8 = 3.50), kv heads (4 / 8 = 0.50)
cfg_pythia-160m.json: heads 12, kv heads 12, mlp inner 3,072, vocab 50,304
  P = 2: all divide evenly
  P = 4: all divide evenly
  P = 8: does NOT divide: heads (12 / 8 = 1.50), kv heads (12 / 8 = 1.50)

tensor (layer 0)                                      shape       rule   shape on one of 8 GPUs
input_layernorm.weight                               [4096]  replicate                   [4096]
mlp.down_proj.weight                          [4096, 14336]        row             [4096, 1792]
mlp.gate_proj.weight                          [14336, 4096]     column             [1792, 4096]
mlp.up_proj.weight                            [14336, 4096]     column             [1792, 4096]
post_attention_layernorm.weight                      [4096]  replicate                   [4096]
self_attn.k_proj.weight                        [1024, 4096]     column              [128, 4096]
self_attn.o_proj.weight                        [4096, 4096]        row              [4096, 512]
self_attn.q_proj.weight                        [4096, 4096]     column              [512, 4096]
self_attn.v_proj.weight                        [1024, 4096]     column              [128, 4096]
layer 0: 218,112,000 numbers in all, 27,271,168 per GPU = 12.50%
```

Three results. Mistral-7B divides evenly by 2, 4 and 8. Qwen2.5-7B divides by 2 and 4 but not by 8 (28 heads and 4 key/value heads), and Pythia-160M, with 12 heads, does not divide by 8 either: for those, a tensor-parallel degree of 8 does not exist without padding or replicating heads. The shard plan for Mistral-7B's layer 0 follows the paper: `q_proj`, `k_proj`, `v_proj`, `gate_proj` and `up_proj` are split by their output features (their first dimension, because a Hugging Face weight has shape `[out, in]`), `o_proj` and `down_proj` by their input features (the second dimension), and the layer norms are replicated. Mistral uses a gated MLP (`gate_proj` and `up_proj`, multiplied element by element, then `down_proj`) instead of the paper's single GeLU, and the same argument covers it: the element-wise product of two column-split outputs is local, and `down_proj` is cut by rows. Of the layer's 218,112,000 numbers, each of 8 GPUs holds 27,271,168, 12.50% (the replicated norms are why it is not exactly one eighth, 27,264,000). The `k_proj` and `v_proj` matrices have only 1,024 output features (8 heads of 128), so at $P = 8$ each GPU gets exactly one key/value head, which is the limit: $P = 16$ would need the key/value heads to be copied.

---

## Going deeper

**Why the second matrix is cut by rows.** After the column split each GPU holds a block of columns of the hidden activation, $\mathrm{GeLU}(XA_p)$, shaped (tokens x $4d/P$). To multiply by $B$ without first gathering the pieces, GPU $p$ needs the rows of $B$ that these columns multiply: rows $p \cdot 4d/P$ onward. Its product is (tokens x $d$), a full-size partial answer. That is why the cut that needs no communication in the middle is the one that leaves an all-reduce at the end.

**Conjugate operators, concretely.** The program defines `CopyToTP` (identity forward, all-reduce backward) and `ReduceFromTP` (all-reduce forward, identity backward). The backward all-reduce of f is needed because the input $X$ feeds *both* GPUs' column blocks, so its gradient is the sum of the two GPUs' contributions. This is the "two in the backward pass". The all-reduces of the weight gradients are not needed: each GPU's weight shard gets its own gradient, and nothing is replicated except the small tensors (biases and norms), which receive identical gradients from the same all-reduced signals.

**Choosing the degree.** The Megatron-LM scaling results suggest a rule of thumb rather than a formula: use the smallest tensor-parallel degree that makes the model fit (Narayanan et al., Takeaway #2: "a total model-parallel size of $M = t \cdot p$ should be used so that the model's parameters and intermediate metadata fit in GPU memory; data parallelism can be used to scale up training to more GPUs"), keep it within a server, and spend the rest of the GPUs on data parallelism. Every doubling of $P$ adds communication per token and shrinks the matrix multiplies.

**Interaction with attention variants.** Grouped-query attention (as in Mistral and Qwen, with 8 and 4 key/value heads) reduces the key/value cache, but it limits the tensor-parallel degree to the number of key/value heads unless they are replicated: a constraint visible in `tp_check.py`. This lesson does not claim how a particular serving framework handles it.

**What is not covered.** Sequence-dimension splitting of the activations, overlap of tensor-parallel communication with compute, and expert parallelism for mixture-of-experts models are real techniques that this lesson did not open sources for; pipeline parallelism and ZeRO follow in Module 11.

---

## Hands-on lab: split by hand, find the wrong cut, count what moves

**Goal.** By the end you will have verified the column-then-row split on the smallest example, shown that the wrong split is wrong by a computable amount, found which tensor-parallel degrees a model admits, and counted the bytes of a layer's all-reduces. Steps 1, 2 and 4 are standard-library Python (Run button).

### Step 1: a two-GPU MLP on numbers you can check

A $2 \times 2$ input, $A$ of shape $2 \times 4$ and $B$ of shape $4 \times 2$ with small integers, so the split can be done by hand.

```python
# Step 1: a two-GPU MLP on numbers you can check by hand. Y = relu(X A) B with X: 2 x 2, A: 2 x 4, B: 4 x 2.
X = [[1, -2], [3, 1]]
A = [[1, 2, -1, 0], [2, -1, 1, 1]]
B = [[1, 0], [0, 1], [1, 1], [2, -1]]

def matmul(M, N):
    return [[sum(a * b for a, b in zip(r, c)) for c in zip(*N)] for r in M]

relu = lambda M: [[max(v, 0) for v in r] for r in M]
dense = matmul(relu(matmul(X, A)), B)
print("unsplit: X A =", matmul(X, A), " relu ->", relu(matmul(X, A)), " times B ->", dense)

partials = []
for gpu, cols in enumerate(((0, 1), (2, 3))):
    A_p = [[row[c] for c in cols] for row in A]                  # this GPU's columns of A
    B_p = [B[c] for c in cols]                                   # the matching rows of B
    hidden = relu(matmul(X, A_p))
    partials.append(matmul(hidden, B_p))
    print(f"GPU {gpu}: columns {cols}: X A_p = {matmul(X, A_p)} -> relu {hidden} -> times B_p = {partials[-1]}")
total = [[a + b for a, b in zip(r1, r2)] for r1, r2 in zip(*partials)]
print("all-reduce (sum of the two partial outputs):", total, "   equals the unsplit result:", total == dense)
```

**Output:**

```text
unsplit: X A = [[-3, 4, -3, -2], [5, 5, -2, 1]]  relu -> [[0, 4, 0, 0], [5, 5, 0, 1]]  times B -> [[0, 4], [7, 4]]
GPU 0: columns (0, 1): X A_p = [[-3, 4], [5, 5]] -> relu [[0, 4], [5, 5]] -> times B_p = [[0, 4], [5, 5]]
GPU 1: columns (2, 3): X A_p = [[-3, -2], [-2, 1]] -> relu [[0, 0], [0, 1]] -> times B_p = [[0, 0], [2, -1]]
all-reduce (sum of the two partial outputs): [[0, 4], [7, 4]]    equals the unsplit result: True
```

GPU 0 holds columns 0-1 of $A$ and rows 0-1 of $B$; GPU 1 the rest. Neither needs the other until the final addition, and the sum equals the unsplit result exactly (ReLU is used here instead of GeLU so the arithmetic stays in integers; the argument is the same for any element-wise non-linearity).

### Step 2: the wrong cut is wrong by a computable amount

```python
import random

# Step 2: the wrong cut, measured. relu(a + b) = relu(a) + relu(b) only if a and b have the same sign.
# Compare, over `tokens` random tokens with d = 16 and inner size 64, the unsplit MLP with (i) A split by columns + B by rows and
# (ii) A split by rows (and X by columns), where each GPU applies relu to a partial sum before the all-reduce.
d, h, P = 16, 64, 2
random.seed(0)
A = [[random.gauss(0, 0.5) for _ in range(h)] for _ in range(d)]
B = [[random.gauss(0, 0.5) for _ in range(d)] for _ in range(h)]
relu = lambda v: max(v, 0.0)

def mlp(x, A_cols, B_rows, x_idx):
    """relu(x[x_idx] @ A[x_idx][:, A_cols]) @ B[A_cols]: whatever part of the work one GPU does."""
    hid = [relu(sum(x[i] * A[i][c] for i in x_idx)) for c in A_cols]
    return [sum(hid[k] * B[c][o] for k, c in enumerate(B_rows)) for o in range(d)]

def run(tokens):
    wrong_col = wrong_row = 0
    worst_row = 0.0
    for _ in range(tokens):
        x = [random.gauss(0, 1) for _ in range(d)]
        dense = mlp(x, range(h), range(h), range(d))
        col = [sum(v) for v in zip(*(mlp(x, range(p * h // P, (p + 1) * h // P), range(p * h // P, (p + 1) * h // P), range(d)) for p in range(P)))]
        row = [sum(v) for v in zip(*(mlp(x, range(h), range(h), range(p * d // P, (p + 1) * d // P)) for p in range(P)))]
        wrong_col += sum(abs(a - b) > 1e-9 for a, b in zip(col, dense))
        e = [abs(a - b) for a, b in zip(row, dense)]
        wrong_row += sum(v > 1e-9 for v in e)
        worst_row = max(worst_row, max(e))
    n = tokens * d
    return wrong_col / n, wrong_row / n, worst_row

print(f"{'tokens':>7} {'outputs wrong, columns then rows':>34} {'outputs wrong, A split by rows':>32} {'largest error of the row split':>32}")
for tokens in (10, 1000):
    c, r, w = run(tokens)
    print(f"{tokens:>7} {c:>33.1%} {r:>31.1%} {w:>32.2f}")
```

**Output:**

```text
 tokens   outputs wrong, columns then rows   outputs wrong, A split by rows   largest error of the row split
     10                              0.0%                          100.0%                             7.18
   1000                              0.0%                          100.0%                            11.51
```

Splitting $A$ by rows applies ReLU to each GPU's partial sum before they are added. For ReLU, $\mathrm{relu}(a + b) = \mathrm{relu}(a) + \mathrm{relu}(b)$ only when $a$ and $b$ have the same sign. The table counts the outputs that differ from the unsplit MLP by more than $10^{-9}$: none for the column-then-row split, and 100% for the row split. That is expected: each output adds up 64 hidden units, and with random data some of those units almost surely have partial sums of opposite signs, so every output is perturbed. The largest error of the row split is 7.18 over 10 tokens and 11.51 over 1,000.

### Change one thing and predict

In `lab_b.py`, change the inner size `h = 64` to `h = 2`. **Before you run it**, predict whether the share of wrong outputs for the row split stays near 100%, falls a lot or rises.

<details>
<summary>Answer</summary>

It falls, but not to zero: the run prints 70.0% of outputs still wrong (largest error 5.69) against 100%. With only 2 hidden units per output, an output is right only if neither unit has partial sums of opposite signs on the two GPUs, which happens for about 3 outputs in 10 here. With 64 hidden units the chance that no unit is affected is negligible, which is why the first run printed 100%. The error of the wrong cut is not a small perturbation that averages out; how often it shows depends on how many non-linear units feed each output.
</details>

### Step 3: which degrees does a model admit?

```python
import math

# Step 3: which tensor-parallel degrees does a model admit? Whole query heads AND whole key/value heads per GPU.
# (query heads, key/value heads) from config.json files read on 2026-12-24
MODELS = {"Mistral-7B-v0.1": (32, 8), "Qwen2.5-7B": (28, 4), "Pythia-160M": (12, 12)}
for name, (heads, kv) in MODELS.items():
    ok = [p for p in range(1, 33) if heads % p == 0 and kv % p == 0]
    print(f"{name:<16} heads {heads:>2}, kv heads {kv:>2}: admitted degrees {ok} (gcd = {math.gcd(heads, kv)})")
print("\nof the 8-GPU servers' usual degrees 2, 4, 8:", {n: [p for p in (2, 4, 8) if h % p == 0 and k % p == 0] for n, (h, k) in MODELS.items()})
```

**Output:**

```text
Mistral-7B-v0.1  heads 32, kv heads  8: admitted degrees [1, 2, 4, 8] (gcd = 8)
Qwen2.5-7B       heads 28, kv heads  4: admitted degrees [1, 2, 4] (gcd = 4)
Pythia-160M      heads 12, kv heads 12: admitted degrees [1, 2, 3, 4, 6, 12] (gcd = 12)

of the 8-GPU servers' usual degrees 2, 4, 8: {'Mistral-7B-v0.1': [2, 4, 8], 'Qwen2.5-7B': [2, 4], 'Pythia-160M': [2, 4]}
```

The admissible degrees are the common divisors of the head count and the key/value head count (when each GPU must hold whole key/value heads). For the shapes in the CLI section, Mistral-7B admits 1, 2, 4, 8 (the key/value heads limit it at 8), Qwen2.5-7B admits 1, 2, 4 and Pythia-160M admits 1, 2, 3, 4, 6, 12. A cluster of 8-GPU nodes is a poor match for a model with 28 heads.

### Step 4: bytes of a layer's all-reduces

```python
# Step 4: bytes of the all-reduces of one layer, per GPU. 4 per layer, each (tokens x hidden) in BF16, ring: 2 (P - 1) / P of it.
hidden = 4096
print(f"hidden size {hidden}, BF16, MiB sent per GPU per layer (4 all-reduces)")
print(f"{'tokens':>8} {'P = 2':>9} {'P = 4':>9} {'P = 8':>9} {'P = 16':>9}")
for tokens in (2048, 4096, 8192, 16384):
    t = tokens * hidden * 2
    print(f"{tokens:>8,} " + " ".join(f"{4 * 2 * (P - 1) / P * t / 2**20:>9,.0f}" for P in (2, 4, 8, 16)))
```

**Output:**

```text
hidden size 4096, BF16, MiB sent per GPU per layer (4 all-reduces)
  tokens     P = 2     P = 4     P = 8    P = 16
   2,048        64        96       112       120
   4,096       128       192       224       240
   8,192       256       384       448       480
  16,384       512       768       896       960
```

For hidden size 4,096 and 8,192 tokens in BF16 each tensor is 64 MiB; each layer has four, and a ring sends $2(P-1)/P$ of that per GPU. Doubling the tokens doubles the bytes, while going from $P = 4$ to $P = 8$ adds only 17% (384 to 448 MiB at 8,192 tokens) and from 8 to 16 adds 7% (448 to 480): the cost grows with the work done, not with the number of GPUs.

### Stretch

Extend `dist_tp.py` to run the layer for several layers in a loop and measure, on this machine's CPU, how the time of the all-reduces compares with the time of the matrix multiplies as you increase the hidden size. Then explain why, on a CPU connected through gloo, tensor parallelism is far slower than the single-process dense layer, and what link speed it would need to break even. No solution is given.

### What you should have noticed

Tensor parallelism is an exercise in choosing cuts so that nothing needs the other GPUs until the end of a block. The column-then-row cut does that: the non-linearity acts on whole columns, and the only thing left to do is add. The cuts are exact (differences of $10^{-16}$), the memory saving is $1/P$, and the price is four all-reduces per layer on the activations: a cost that grows with the tokens you process, sits on the critical path, and so demands a fast link.

---

## 7. Operational Validation Checkpoints

<details>
<summary><b>Scenario 1: A job with tensor-parallel degree 16 runs across two 8-GPU servers and is 3 to 5 times slower per token than the same model at degree 8 on one server. What is the likely cause, and what do you change?</b></summary>

**Analysis:** At degree 16 half of the ring's links are between servers, so each of the 4 all-reduces per layer crosses the slower inter-server network (the Megatron-LM paper's cluster: 300 GB/s inside a server, 100 GB/s between). Those all-reduces sit between dependent matrix multiplies, so the slow link is on the critical path, and the matrix multiplies get smaller (hidden $/16$), lowering GPU utilisation. The follow-up paper makes both points. **Check to run:** measure the time of one all-reduce of a (tokens x hidden) tensor over the group, compare with the same on one server, and compute the byte volume from `tp_comm.py`. **Change:** keep tensor parallelism within the server (degree 8) and use pipeline parallelism (Module 11) or data parallelism across servers.
</details>

<details>
<summary><b>Scenario 2: A launch script requests tensor-parallel size 8 for Qwen2.5-7B and fails with a shape or divisibility error. How do you confirm that the model, not the script, is the problem, and what are the options?</b></summary>

**Analysis:** The model has 28 attention heads and 4 key/value heads (config.json). The head split needs whole heads per GPU, and 28 / 8 = 3.5. **Check to run:** `tp_check.py` on the config: it prints that heads and kv heads do not divide by 8. **Options:** use degree 4 (7 query heads and 1 key/value head per GPU), use degree 2 with more data parallelism, or use a framework that replicates or pads heads, accepting the loss of efficiency; choose a model whose head count matches your server size if you have the choice.
</details>

<details>
<summary><b>Scenario 3: Someone proposes splitting the first MLP matrix by rows "because it reduces communication to one all-reduce anyway". How do you show it is wrong without training a model?</b></summary>

**Analysis:** With $A$ split by rows each GPU computes a partial pre-activation, and the non-linearity would be applied to partial sums, which is not the same function: $\mathrm{GeLU}(a + b) \neq \mathrm{GeLU}(a) + \mathrm{GeLU}(b)$. To fix it, the partial sums must be all-reduced *before* the non-linearity, adding a communication in the middle of the block, which is exactly what the column split avoids. **Check to run:** `tp_mlp.py` (the row split is off by 3.55 in that example) or Lab Step 2, with random inputs: the cut disagrees with the dense MLP in every output by an amount that is not rounding.
</details>

---

## Key takeaways

- **What are the two kinds of model parallelism?** Splitting by layers (stages that wait for each other, so 1/P utilisation on one batch) and splitting inside layers (tensor parallelism: every GPU holds a slice of every matrix and all work at once).
- **How is an MLP block split?** The first matrix by columns and the second by rows, so each GPU applies the non-linearity to its own columns and produces a full-shaped partial output; one all-reduce sums them, and the split matches the unsplit MLP to 1e-15.
- **Why not split the first matrix by rows?** The non-linearity needs the complete sum, and GeLU(a + b) is not GeLU(a) + GeLU(b); in the lesson's example the row split was wrong by 3.55 while the column split was exact.
- **How is attention split?** By heads: each GPU runs H/P whole heads with its columns of Q, K, V and its rows of the output projection, and the partial outputs are summed by one all-reduce.
- **How much communication per layer?** Four all-reduces (two forward, two backward), each on a (tokens x hidden) tensor: 448 MiB per GPU per layer at P = 8 for Mistral-7B with 8,192 tokens, 15.03 GB over 32 layers, and a measured 2 + 2 all-reduces of 1,024 numbers in the two-process layer.
- **Why does it stay inside a server?** Its all-reduces scale with tokens, repeat every micro-batch and sit between dependent matrix multiplies, so they need the fast link (the Megatron-LM paper used 300 GB/s inside a server and 100 GB/s between servers), and a rule from the follow-up paper: tensor parallelism up to the server's GPU count, then pipeline.
- **What does it save?** About 1/P of the model states per GPU (107.9 GiB becomes 13.5 GiB per GPU at P = 8 for a 7.24-billion-parameter model), but the activations are not necessarily reduced by the same factor and the matrix multiplies get smaller.
- **What limits the degree?** Whole heads per GPU: Mistral-7B (32 heads, 8 key/value heads) admits degrees up to 8, Qwen2.5-7B (28 heads, 4 key/value heads) admits 1, 2 and 4, and Pythia-160M's 12 heads do not divide by 8.

## Glossary: terms in one line

- **model parallelism**: splitting one model across several GPUs because it does not fit on one.
- **tensor (intra-layer) parallelism**: splitting the matrices inside each layer across GPUs, with all GPUs working on the same tokens.
- **pipeline (inter-layer) parallelism**: splitting the model into stages of consecutive layers, one per GPU.
- **column-parallel / row-parallel**: a weight matrix cut by output columns (each GPU produces part of the output) or by input rows (each GPU produces a partial sum of the output).
- **f and g operators**: Megatron-LM's conjugate pair; f is identity forward and all-reduce backward, g is all-reduce forward and identity backward.
- **all-reduce**: a collective that sums a tensor across GPUs and leaves the result on all of them.
- **model-parallel group**: the set of GPUs that together hold one copy of the model.
- **tensor-parallel degree**: the number of GPUs a layer is split across.
- **activation replication**: copies of activations that every tensor-parallel GPU holds, which the weight split does not shrink.
- **weak and strong scaling**: growing the model with the GPU count (weak) or keeping the model and batch fixed (strong).

---

## Further Reading & Sources

All of these were opened on 2026-12-24 for this lesson.

- [Megatron-LM: Training Multi-Billion Parameter Language Models Using Model Parallelism (Shoeybi et al., 2019)](https://arxiv.org/abs/1909.08053): Section 3 (MLP, attention, embeddings, Figures 3 and 4), Section 5.1 and Table 1 (scaling), Appendix B.1 (groups of GPUs), Appendix D (Tables 7 and 8).
- [Efficient Large-Scale Language Model Training on GPU Clusters Using Megatron-LM (Narayanan et al., 2021)](https://arxiv.org/abs/2104.04473): the abstract (1 trillion parameters, 3072 GPUs), the introduction on inter-server links and small GEMMs, Takeaways #1 and #2.
- [ZeRO: Memory Optimizations Toward Training Trillion Parameter Models (Rajbhandari et al., 2020)](https://arxiv.org/abs/1910.02054): Section 3.1 (16 bytes per parameter) and the statements on model parallelism and activation replication.
- [NVIDIA A100 Tensor Core GPU data sheet (Jun 2021)](https://www.nvidia.com/content/dam/en-zz/Solutions/Data-Center/a100/pdf/nvidia-a100-datasheet-us-nvidia-1758950-r4-web.pdf): NVLink 600 GB/s and PCIe Gen4 64 GB/s.
- The `config.json` files of Mistral-7B-v0.1, Qwen2.5-7B and Pythia-160M and the first bytes of Mistral-7B-v0.1's `model-00001-of-00002.safetensors` on the Hugging Face Hub, read on 2026-12-24.

## Next

[Module 11: Pipeline Parallelism and ZeRO](../11-pipeline-parallelism-and-zero/README.md)
