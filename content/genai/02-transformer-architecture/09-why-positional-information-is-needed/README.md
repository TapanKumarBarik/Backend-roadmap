# Why Positional Information Is Needed

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

**The question this lesson answers.** If every token can attend to every other token, why does the Transformer still need a separate signal for word order? After this lesson you can prove with numbers that bare attention cannot tell "dog bites man" from "man bites dog", say how a causal mask quietly changes that, and name the three places where position can be put in.

> [!TIP]
> **The Golden Rule of Positional Information:**
> **Attention reads a set, not a sequence.** Without a mask and without positions, shuffling the input rows only shuffles the output rows: each word gets exactly the same output vector wherever it stands. Order has to be put in by something other than the content of the tokens: added to the embeddings, added to the scores, or applied to the queries and keys.

---

## 1. Visual Mental Models: The Same Set in Two Orders

```mermaid
flowchart TD
    A["dog, bites, man"] --> Same["The same three embedding vectors, in a different row order"]
    B["man, bites, dog"] --> Same
    Same --> Att["Attention with no position signal"]
    Att --> Out["The same three output vectors, in a different row order"]
```

Order must come from somewhere. The three places it is added in practice:

```mermaid
flowchart TD
    E["1. To the embeddings: a learned table or a fixed formula"] --> S["2. To the scores: a bias that depends on the distance between i and j"]
    S --> R["3. To the queries and keys: a rotation that depends on the position"]
```

Lesson 10 builds the first with sinusoids, Lesson 11 the third with rotations.

---

## 2. Proof: Attention Is Permutation Equivariant

Let $X$ be the matrix whose rows are the token vectors and $P$ a permutation matrix, so $PX$ is $X$ with its rows reordered. Attention builds $Q = XW_Q$, $K = XW_K$ and $V = XW_V$ row by row, so $PX$ gives $PQ$, $PK$ and $PV$. Then:

$$\text{softmax}\left(\frac{(PQ)(PK)^T}{\sqrt{d_k}}\right)PV = P\,\text{softmax}\left(\frac{QK^T}{\sqrt{d_k}}\right)P^T P\,V = P\,\text{Attention}(X)$$

because $P^T P = I$ and the softmax is taken along each row, so reordering rows and columns together just relabels them. Row $i$ of the output depends on the *set* of key and value rows, not on where they sit.

So the output of the word "man" is the same vector in both sentences. Two limits matter for what follows. First, this holds only without a mask: a causal mask makes each row read a different subset of the rows, which is not symmetric under reordering (Section 4, part 3). Second, it is about the layer in isolation; stacking many such layers does not help, since each one is equivariant.

---

## 3. Worked Example: "Dog Bites Man" and "Man Bites Dog"

> [!NOTE]
> **A constructed example, not a real incident.** The older version of this lesson told of an insurance platform that cancelled hundreds of policies and refunded a stated sum of money because a classifier had no positional encoding; the story could not be checked and has been removed. The numbers below come from the program in Section 4: three random 4-dimensional word vectors and random weights, with no trained model.

Run the layer on both sentences without positions and look at the word "man":

| | Output vector for "man" |
| :--- | :--- |
| in "dog bites man" (last) | $[-0.1063,\ 0.3936,\ 1.2843,\ -1.7829]$ |
| in "man bites dog" (first) | $[-0.1063,\ 0.3936,\ 1.2843,\ -1.7829]$ |

They are identical, and so is the mean of the three output rows (the kind of sentence vector a classifier would pool). Now add a position vector to each word before the layer:

| | Output vector for "man" |
| :--- | :--- |
| in "dog bites man" (last) | $[-1.2472,\ -0.2437,\ 1.2698,\ -1.5864]$ |
| in "man bites dog" (first) | $[-0.3867,\ 0.0109,\ -0.0680,\ 0.0946]$ |

The vectors differ, with a cosine similarity of 0.251. Note what the example does and does not show: it shows that without positions the layer *cannot* tell the two sentences apart. It does not say a trained model would use positions well, and it claims nothing about any real classifier.

---

## 4. Runnable Python Example: Three Ways to Tell the Orderings Apart

The program uses only the standard library, so the Run button on it runs it in your browser. It runs the same attention layer under four conditions and counts how many of the 6 orderings of the three words give a different mean-pooled vector. The output shown was pasted from a run.

### Python (`why_positions.py`)

```python
import math
import random
from itertools import permutations

random.seed(3)
D = 4
WORDS = {w: [random.gauss(0, 1) for _ in range(D)] for w in ("dog", "bites", "man")}
POS = [[random.gauss(0, 1) for _ in range(D)] for _ in range(3)]          # a table of position vectors
W_Q, W_K, W_V = ([[random.gauss(0, 1) / 2 for _ in range(D)] for _ in range(D)] for _ in range(3))


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def attention(sentence, positions=False, causal=False, distance_bias=0.0):
    """Self-attention over a list of words; returns one output row per word."""
    x = [WORDS[w][:] for w in sentence]
    if positions:
        x = [[a + b for a, b in zip(row, POS[i])] for i, row in enumerate(x)]
    q, k, v = matmul(x, W_Q), matmul(x, W_K), matmul(x, W_V)
    out = []
    for i, qi in enumerate(q):
        scores = []
        for j, kj in enumerate(k):
            s = sum(a * b for a, b in zip(qi, kj)) / math.sqrt(D) - distance_bias * abs(i - j)
            scores.append(-math.inf if causal and j > i else s)
        top = max(scores)
        e = [math.exp(s - top) for s in scores]
        w = [t / sum(e) for t in e]
        out.append([sum(w[j] * v[j][c] for j in range(len(v))) for c in range(D)])
    return out


def mean_pool(rows):
    return [sum(r[c] for r in rows) / len(rows) for c in range(D)]


def gap(a, b):
    return max(abs(x - y) for x, y in zip(a, b))


s1, s2 = ["dog", "bites", "man"], ["man", "bites", "dog"]
print("1. no positions, no mask: the word 'man' in 'dog bites man' and in 'man bites dog'")
y1, y2 = attention(s1), attention(s2)
print("   output for man (as the object): ", [round(v, 4) for v in y1[2]])
print("   output for man (as the subject):", [round(v, 4) for v in y2[0]])
print(f"   largest difference: {gap(y1[2], y2[0]):.1e}      pooled sentence vectors differ by {gap(mean_pool(y1), mean_pool(y2)):.1e}")

print("\n2. the same, with a position vector added to each word")
y1, y2 = attention(s1, positions=True), attention(s2, positions=True)
print("   output for man (as the object): ", [round(v, 4) for v in y1[2]])
print("   output for man (as the subject):", [round(v, 4) for v in y2[0]])
cos = sum(a * b for a, b in zip(y1[2], y2[0])) / (math.hypot(*y1[2]) * math.hypot(*y2[0]))
print(f"   largest difference: {gap(y1[2], y2[0]):.3f}      cosine similarity of the two vectors: {cos:.3f}")

print("\n3. how many of the 6 orderings of dog, bites, man give a different pooled vector?")
orders = list(permutations(["dog", "bites", "man"]))
for label, kwargs in (("bare attention", {}),
                      ("causal mask only", {"causal": True}),
                      ("distance penalty |i - j|", {"distance_bias": 0.5}),
                      ("added position vectors", {"positions": True})):
    pooled = {tuple(round(v, 6) for v in mean_pool(attention(list(o), **kwargs))) for o in orders}
    print(f"   {label:<26} {len(pooled)} distinct")
```

**Output:**

```text
1. no positions, no mask: the word 'man' in 'dog bites man' and in 'man bites dog'
   output for man (as the object):  [-0.1063, 0.3936, 1.2843, -1.7829]
   output for man (as the subject): [-0.1063, 0.3936, 1.2843, -1.7829]
   largest difference: 0.0e+00      pooled sentence vectors differ by 0.0e+00

2. the same, with a position vector added to each word
   output for man (as the object):  [-1.2472, -0.2437, 1.2698, -1.5864]
   output for man (as the subject): [-0.3867, 0.0109, -0.068, 0.0946]
   largest difference: 1.681      cosine similarity of the two vectors: 0.251

3. how many of the 6 orderings of dog, bites, man give a different pooled vector?
   bare attention             1 distinct
   causal mask only           6 distinct
   distance penalty |i - j|   3 distinct
   added position vectors     6 distinct
```

Reading it:

- **Part 1.** The difference is exactly 0: the two "man" vectors and the two pooled vectors are the same numbers.
- **Part 2.** With a position vector added, the same word gets different outputs in the two sentences.
- **Part 3, bare attention.** All 6 orderings give one pooled vector: 1 distinct.
- **Part 3, causal mask only.** 6 distinct. A causal mask is not symmetric: the first word can see only itself and the last can see everything, so the layer is no longer blind to order. That is a hint of order, not a designed position signal; the Going deeper section covers a study of decoders with no explicit encoding at all (NoPE).
- **Part 3, a distance penalty $|i - j|$.** 3 distinct: it cannot tell a sentence from its reverse, because distances are symmetric. Lab step 3 shows the signed version.
- **Part 3, added position vectors.** 6 distinct.

<!-- play: genai-position-shuffle -->

## 5. Practical CLI Workflows: Where Position Lives in Real Models

Every claim of this lesson can be checked on published models. The questions are where a model keeps its position information, how much it costs, what a learned table looks like once trained, and whether the equivariance of Section 2 shows up in a real layer. The programs use only the standard library and read single tensors by byte range (the helper `gpt2_layer0.py` of Lesson 06 is needed for the last two).

**Step A: is there a table, and how big is it?** A model with learned absolute positions stores a table, and the tensor headers show its shape. A model with RoPE stores none, and its config holds a base frequency instead:

```python
import json
import math
import struct
import urllib.request


def header(url):
    def get(a, b):
        return urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes={a}-{b}", "User-Agent": "lesson-check"}), timeout=120).read()
    (n,) = struct.unpack("<Q", get(0, 7))
    return json.loads(get(8, 8 + n - 1))


HUB = "https://huggingface.co/"
for label, repo, position_tensor, skip in (("GPT-2 small", "openai-community/gpt2", "wpe.weight", "attn.bias"),
                                           ("BERT base", "google-bert/bert-base-uncased", "bert.embeddings.position_embeddings.weight", "")):
    h = header(HUB + repo + "/resolve/main/model.safetensors")
    sizes = {name: math.prod(info["shape"]) for name, info in h.items() if name != "__metadata__" and not (skip and name.endswith(skip))}
    pos = sizes[position_tensor]
    print(f"{label:<12} position table {position_tensor}: {h[position_tensor]['shape']} = {pos:,} numbers = {pos / sum(sizes.values()):.2%} of the {sum(sizes.values()):,} stored")

for repo in ("NousResearch/Meta-Llama-3-8B", "mistralai/Mistral-7B-v0.1"):
    cfg = json.load(urllib.request.urlopen(urllib.request.Request(HUB + repo + "/resolve/main/config.json", headers={"User-Agent": "lesson-check"}), timeout=60))
    print(f"{repo:<30} stored position table: none; rope_theta = {cfg['rope_theta']:,.0f}, max_position_embeddings = {cfg['max_position_embeddings']:,}")
```

**Output:**

```text
GPT-2 small  position table wpe.weight: [1024, 768] = 786,432 numbers = 0.63% of the 124,412,160 stored
BERT base    position table bert.embeddings.position_embeddings.weight: [512, 768] = 393,216 numbers = 0.36% of the 110,106,428 stored
NousResearch/Meta-Llama-3-8B   stored position table: none; rope_theta = 500,000, max_position_embeddings = 8,192
mistralai/Mistral-7B-v0.1      stored position table: none; rope_theta = 10,000, max_position_embeddings = 32,768
```

GPT-2 small keeps a 1,024 by 768 table, 786,432 numbers and 0.63% of what the file stores; BERT base keeps 512 by 768, 393,216 numbers and 0.36%. These tables are small next to the whole model, so the cost of learned positions is not memory. It is the limit: a token beyond row 1,023 of GPT-2 or row 511 of BERT has no vector, the failure of lab step 2. Llama 3 8B and Mistral 7B store no position table at all; their configs give `rope_theta` (500,000 and 10,000) and a maximum number of positions (8,192 and 32,768), and the rotation is computed from the position numbers.

**Step B: what a learned table looks like.** Nothing forces a learned table to be smooth, so the program measures it: the mean cosine similarity between the vector of position $p$ and that of position $p + k$, for both learned tables and for the sinusoidal one of Lesson 10 at the same width of 768:

```python
import array
import json
import math
import struct
import urllib.request
from gpt2_layer0 import WPE                                          # GPT-2's learned table: 1024 positions x 768, row-major


def read_tensor(url, name):
    def get(a, b):
        return urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes={a}-{b}", "User-Agent": "lesson-check"}), timeout=120).read()
    (n,) = struct.unpack("<Q", get(0, 7))
    info = json.loads(get(8, 8 + n - 1))[name]
    lo, hi = info["data_offsets"]
    out = array.array("f")
    out.frombytes(get(8 + n + lo, 8 + n + hi - 1))
    return out


def cos(a, b):
    return sum(x * y for x, y in zip(a, b)) / math.sqrt(sum(x * x for x in a) * sum(y * y for y in b))


def sinusoidal(pos, d=768):
    row = []
    for i in range(d // 2):
        angle = pos / 10000 ** (2 * i / d)
        row += [math.sin(angle), math.cos(angle)]
    return row


bert = read_tensor("https://huggingface.co/google-bert/bert-base-uncased/resolve/main/model.safetensors", "bert.embeddings.position_embeddings.weight")
tables = {"GPT-2 learned": ([WPE[p * 768:(p + 1) * 768] for p in range(1024)], 1024),
          "BERT learned": ([bert[p * 768:(p + 1) * 768] for p in range(512)], 512),
          "sinusoidal": ([sinusoidal(p) for p in range(512)], 512)}
print("mean cosine similarity between the vector of position p and position p + k (all tables 768 wide)")
print(f"{'k':>4}" + "".join(f"{name:>16}" for name in tables))
for k in (1, 2, 4, 8, 16, 64, 128, 256):
    cells = []
    for rows, n in tables.values():
        vals = [cos(rows[p], rows[p + k]) for p in range(0, n - k, 4)]
        cells.append(sum(vals) / len(vals))
    print(f"{k:>4}" + "".join(f"{c:>16.3f}" for c in cells))
gpt2 = tables["GPT-2 learned"][0]
print("GPT-2 row lengths at positions 0, 1, 100, 1000:", [round(math.sqrt(sum(x * x for x in gpt2[p])), 2) for p in (0, 1, 100, 1000)])
```

**Output:**

```text
mean cosine similarity between the vector of position p and position p + k (all tables 768 wide)
   k   GPT-2 learned    BERT learned      sinusoidal
   1           0.997           0.640           0.973
   2           0.997           0.512           0.906
   4           0.995           0.404           0.769
   8           0.990           0.199           0.723
  16           0.972           0.161           0.632
  64           0.730           0.031           0.486
 128           0.259          -0.024           0.408
 256          -0.446          -0.032           0.340
GPT-2 row lengths at positions 0, 1, 100, 1000: [9.88, 5.19, 3.36, 3.67]
```

The learned tables are not random: neighbours are similar and distant positions are not. In GPT-2 the similarity is 0.997 for neighbours, 0.972 at distance 16 and 0.730 at 64, then turns negative (-0.446 at 256). BERT's neighbours are less alike (0.640 at distance 1) and the similarity is near 0 from distance 64 on. The sinusoidal table falls smoothly from 0.973 to 0.340 and never turns negative at these distances. So the three tables share the property that near positions are similar, but they are not the same function, which fits the Transformer paper's finding that learned and sinusoidal embeddings gave nearly identical translation results while looking different. The row lengths of GPT-2 (9.88 at position 0, 5.19 at 1, and about 3.4 to 3.7 at 100 and 1,000) show that the first positions are unusually large, a feature of this one trained table that a formula would not produce. This describes two tables; it says nothing about how the models use them.

**Step C: the proof of Section 2 on real weights.** The equivariance was proved for any attention layer and checked on random vectors. The program runs layer 0 of GPT-2 small on "The cat sat on the mat", shuffles the tokens, and measures how far the shuffled output is from "shuffle the original output" under four conditions:

```python
from gpt2_layer0 import IDS, qkv, attend

ids = IDS[:6]                                    # The cat sat on the mat
order = [5, 3, 0, 4, 1, 2]                       # a shuffle: new position n holds the old token order[n]
shuffled = [ids[o] for o in order]
print("layer 0 of GPT-2 small, 6 tokens, shuffled. Equivariant means: row n of the shuffled output equals row order[n] of the original.")
for label, positions, mask in (("no positions, no mask", False, "none"), ("positions added, no mask", True, "none"),
                               ("no positions, causal mask", False, "causal"), ("positions + causal mask (as trained)", True, "causal")):
    _, before = attend(*qkv(ids, positions=positions), mask=mask)
    _, after = attend(*qkv(shuffled, positions=positions), mask=mask)
    gap = max(max(abs(a - b) for a, b in zip(after[n], before[order[n]])) for n in range(6))
    print(f"{label:<37} largest gap {gap:.2e}")
```

**Output:**

```text
layer 0 of GPT-2 small, 6 tokens, shuffled. Equivariant means: row n of the shuffled output equals row order[n] of the original.
no positions, no mask                 largest gap 0.00e+00
positions added, no mask              largest gap 5.39e-01
no positions, causal mask             largest gap 1.89e+00
positions + causal mask (as trained)  largest gap 9.70e-01
```

Without positions and without a mask the gap is exactly 0.0, on real trained weights: the layer cannot see the order. Adding the position embeddings makes the gap 0.539 and a causal mask alone makes it 1.89, so each of them breaks the symmetry, as the counts of Section 4 predicted. The condition the model was trained under, positions plus the causal mask, gives 0.970. The same experiment on any layer you can run is a quick way to confirm that your position mechanism is actually wired in: if the gap is 0 with positions switched on, they are not reaching the attention.

---

## Going deeper: three places to put position, and what is known about each

**Added to the embeddings.** The original Transformer adds a fixed sinusoidal vector to each input embedding and reports that learned position embeddings gave "nearly identical results" (its Table 3, row E: 25.7 BLEU against 25.8 for the base model on the development set). BERT sums token, segment and position embeddings, and its paper describes pre-training with sequences of 512 tokens, the longest it trained on, so a learned table for it needs rows only up to that length. A learned table of 512 positions and 512 dimensions holds 262,144 numbers, and a token beyond its last row has no vector (lab step 2).

**Added to the scores.** T5 uses a simplified relative position scheme: each "embedding" is a scalar, learned per attention head, that is added to the logit according to the offset between the key and the query, shared across layers. There are 32 of them, with offset ranges growing logarithmically up to 128, beyond which all offsets share one. ALiBi ([Press et al., 2021](https://arxiv.org/abs/2108.12409)) adds no vectors at all, and instead biases the scores with a penalty proportional to the distance. The paper reports that a 1.3 billion parameter model trained on length 1024 extrapolated to length 2048 with the same perplexity as a sinusoidal model trained on 2048, while training 11% faster and using 11% less memory.

**Applied to the queries and keys.** Rotary embeddings rotate the query and key vectors by an angle that grows with the position, so that their dot product depends on the offset. Lesson 11 builds it. The Llama 3 paper states that it uses RoPE, and that it raised the base frequency to 500,000 to support longer contexts.

**Whether explicit positions are needed at all in a decoder.** Kazemnejad et al. ([The Impact of Positional Encoding on Length Generalization in Transformers](https://arxiv.org/abs/2305.19466)) compared five position schemes, including absolute embeddings, T5's relative scheme, ALiBi and rotary, with no positional encoding (NoPE) in decoder-only Transformers on reasoning and mathematical tasks. They report that NoPE outperformed the explicit encodings on length generalization in their setting, and conclude that explicit position embeddings are not essential for decoder-only Transformers there. This matches the causal-mask row above, but it is one study on particular tasks and sizes, and models released today still use explicit schemes.

**One honest limit.** Extrapolation, meaning working at lengths longer than seen in training, depends on the scheme and on training, not on the scheme's name. The numbers above are what each paper reported for its own setup; none is a general ranking.

---

## Hands-on lab: Prove the Symmetry, Count the Orderings

**Goal.** By the end you will have checked the equivariance proof on all 120 orderings of five tokens, counted how many orderings each scheme can separate for four words, and seen the fixed-size position table run out.

**Setup.** All programs are standard-library Python (Run button). Outputs were pasted from runs.

### Step 1: Check the equivariance on every ordering

```python
import math
import random
from itertools import permutations

random.seed(5)
D, N = 6, 5
X = [[random.gauss(0, 1) for _ in range(D)] for _ in range(N)]
W_Q, W_K, W_V = ([[random.gauss(0, 1) / 2 for _ in range(D)] for _ in range(D)] for _ in range(3))


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def attention(x):
    q, k, v = matmul(x, W_Q), matmul(x, W_K), matmul(x, W_V)
    out = []
    for qi in q:
        s = [sum(a * b for a, b in zip(qi, kj)) / math.sqrt(D) for kj in k]
        top = max(s)
        e = [math.exp(t - top) for t in s]
        w = [t / sum(e) for t in e]
        out.append([sum(w[j] * v[j][c] for j in range(N)) for c in range(D)])
    return out


base = attention(X)
worst = 0.0
for perm in permutations(range(N)):                       # all 120 orderings of the 5 rows
    shuffled = attention([X[p] for p in perm])
    for new_row, old_row in enumerate(perm):              # row new_row of the result should equal row old_row of the base
        worst = max(worst, max(abs(a - b) for a, b in zip(shuffled[new_row], base[old_row])))
print(f"{len(list(permutations(range(N))))} orderings of {N} tokens; largest gap between 'shuffle then attend' and 'attend then shuffle': {worst:.1e}")
```

**Output:**

```text
120 orderings of 5 tokens; largest gap between 'shuffle then attend' and 'attend then shuffle': 0.0e+00
```

For each of the 120 orderings of 5 random token vectors the output of "shuffle, then attend" equals "attend, then shuffle" with a largest gap of 0.0, which is the identity of Section 2 checked on 120 cases.

### Step 2: Count the orderings of four words, and meet the end of a table

```python
import math
import random
from itertools import permutations

random.seed(3)
D = 4
WORDS = {w: [random.gauss(0, 1) for _ in range(D)] for w in ("dog", "bites", "man", "today")}
POS = [[random.gauss(0, 1) for _ in range(D)] for _ in range(3)]          # a position table with only 3 rows
W_Q, W_K, W_V = ([[random.gauss(0, 1) / 2 for _ in range(D)] for _ in range(D)] for _ in range(3))


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def attention(sentence, positions=False, causal=False, distance_bias=0.0):
    x = [WORDS[w][:] for w in sentence]
    if positions:
        x = [[a + b for a, b in zip(row, POS[i])] for i, row in enumerate(x)]    # fails for a 4th token
    q, k, v = matmul(x, W_Q), matmul(x, W_K), matmul(x, W_V)
    out = []
    for i, qi in enumerate(q):
        scores = []
        for j, kj in enumerate(k):
            s = sum(a * b for a, b in zip(qi, kj)) / math.sqrt(D) - distance_bias * abs(i - j)
            scores.append(-math.inf if causal and j > i else s)
        top = max(scores)
        e = [math.exp(s - top) for s in scores]
        w = [t / sum(e) for t in e]
        out.append([sum(w[j] * v[j][c] for j in range(len(v))) for c in range(D)])
    return out


def pooled(rows):
    return tuple(round(sum(r[c] for r in rows) / len(rows), 6) for c in range(D))


orders = list(permutations(["dog", "bites", "man", "today"]))           # 24 orderings of 4 words
for label, kwargs in (("bare attention", {}), ("causal mask only", {"causal": True}), ("distance penalty |i - j|", {"distance_bias": 0.5})):
    print(f"{label:<26} {len({pooled(attention(list(o), **kwargs)) for o in orders})} distinct of {len(orders)}")
try:
    attention(["dog", "bites", "man", "today"], positions=True)
except IndexError as err:
    print("position table with 3 rows, 4 tokens:", type(err).__name__, "-", err)
print("a table of 512 positions x 512 numbers holds", 512 * 512, "parameters")
```

**Output:**

```text
bare attention             1 distinct of 24
causal mask only           24 distinct of 24
distance penalty |i - j|   12 distinct of 24
position table with 3 rows, 4 tokens: IndexError - list index out of range
a table of 512 positions x 512 numbers holds 262144 parameters
```

Bare attention separates 1 of the 24 orderings of four words. The causal mask separates all 24, and the symmetric distance penalty 12: with $|i - j|$ a sentence and its reverse always give the same pooled vector, so $24 / 2 = 12$. A position table with 3 rows has nothing to give a fourth token.

### Change one thing and predict

Replace the distance penalty `abs(i - j)` in the program of Section 4 by the signed value `(i - j)`. **Before you run it**, predict how many of the 6 orderings of three words are now separated.

<details>
<summary>Answer</summary>

```text
3. how many of the 6 orderings of dog, bites, man give a different pooled vector?
   bare attention             1 distinct
   causal mask only           6 distinct
   signed penalty (i - j)     6 distinct
   added position vectors     6 distinct
```

All 6 (the row label was renamed to "signed penalty" for this run). A signed penalty gives the pair $(i, j)$ and the pair $(j, i)$ different biases, so a sentence and its reverse are no longer the same to the layer. A symmetric distance cannot tell left from right; a signed one can.
</details>

### Step 3: Five words, 120 orderings

The counting of Step 2 scales with the number of words, so five words show the pattern more sharply. The program is the one of Step 2 with a fifth word, a position table with five rows, and a fourth row in the output for added position vectors:

```python
import math
import random
from itertools import permutations

random.seed(3)
D = 4
WORDS = {w: [random.gauss(0, 1) for _ in range(D)] for w in ("dog", "bites", "man", "today", "loudly")}
POS = [[random.gauss(0, 1) for _ in range(D)] for _ in range(5)]
W_Q, W_K, W_V = ([[random.gauss(0, 1) / 2 for _ in range(D)] for _ in range(D)] for _ in range(3))


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def attention(sentence, positions=False, causal=False, distance_bias=0.0):
    x = [WORDS[w][:] for w in sentence]
    if positions:
        x = [[a + b for a, b in zip(row, POS[i])] for i, row in enumerate(x)]
    q, k, v = matmul(x, W_Q), matmul(x, W_K), matmul(x, W_V)
    out = []
    for i, qi in enumerate(q):
        scores = []
        for j, kj in enumerate(k):
            s = sum(a * b for a, b in zip(qi, kj)) / math.sqrt(D) - distance_bias * abs(i - j)
            scores.append(-math.inf if causal and j > i else s)
        top = max(scores)
        e = [math.exp(s - top) for s in scores]
        w = [t / sum(e) for t in e]
        out.append([sum(w[j] * v[j][c] for j in range(len(v))) for c in range(D)])
    return out


def pooled(rows):
    return tuple(round(sum(r[c] for r in rows) / len(rows), 6) for c in range(D))


orders = list(permutations(["dog", "bites", "man", "today", "loudly"]))   # 120 orderings of 5 words
for label, kwargs in (("bare attention", {}), ("causal mask only", {"causal": True}), ("distance penalty |i - j|", {"distance_bias": 0.5}), ("added position vectors", {"positions": True})):
    print(f"{label:<26} {len({pooled(attention(list(o), **kwargs)) for o in orders})} distinct of {len(orders)}")
```

**Output:**

```text
bare attention             1 distinct of 120
causal mask only           120 distinct of 120
distance penalty |i - j|   60 distinct of 120
added position vectors     120 distinct of 120
```

Bare attention separates 1 of the 120 orderings and the causal mask or added positions separate all 120, while the symmetric distance penalty separates 60: each ordering and its reverse look the same, so the count is $120 / 2$. The pattern (1, all, half, all) held for 3, 4 and 5 words.

### Stretch

For six words (720 orderings), what would you expect the four schemes to separate, and what changes if the distance penalty uses the signed distance? Predict first, then adapt the program of Step 3. No solution is given.

### What you should have noticed

Without positions the layer gave one answer to all 6 orderings (and to all 24), and the proof of Section 2 says it must. Position information can come from three places and from the mask, and they are not equal: a symmetric distance loses direction, a finite table loses the tokens beyond its end, and a causal mask carries order only as a side effect.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: An RNN processes tokens in order. Why does a Transformer need an extra signal?</b></summary>

**Analysis:** A recurrent network reads the tokens one after another, so order is part of its computation. Attention compares every pair of tokens at once and its output for a row depends on the set of other rows, so a layer with no mask and no positions gives each word the same vector in every ordering (part 1, and 120 orderings in lab step 1). The paper therefore adds a position signal, because the model contains "no recurrence and no convolution".


**Check to run:** the shuffle test of Step C on your own layer with positions switched on: a gap of exactly 0.0 means the position signal is not reaching the attention.
</details>

<details>
<summary><b>Checkpoint 2: A decoder with a causal mask and no positional encoding still separated all 6 orderings. Does that make positions unnecessary?</b></summary>

**Analysis:** It shows that a causal mask carries some order information, because rows differ in how much they can see. Whether that is enough is an empirical question: one study (Kazemnejad et al.) found no positional encoding competitive for length generalization on its tasks, while most released models still use explicit positions. A mean-pooled count over a toy layer is not evidence either way.


**Check to run:** the counting program of Step 2 with the causal mask on and the position vectors off; then read the model's config (Step A) to see what the real model uses.
</details>

<details>
<summary><b>Checkpoint 3: Why might a symmetric distance penalty be a problem in a bidirectional model?</b></summary>

**Analysis:** It depends only on $|i - j|$, so it cannot distinguish a token to the left from one to the right at the same distance. For three words that made a sentence and its reverse look identical (3 distinct of 6, then 12 of 24). A signed bias, or a decoder with a causal mask, removes the problem.


**Check to run:** count the distinct pooled vectors over all orderings of four words with the penalty written as $|i - j|$ and as $i - j$ (Step 2 and the change-one-thing task): 12 of 24 against 24 of 24.
</details>

---

## Key takeaways

- **Why does attention need position information?** Without a mask and positions it is permutation equivariant: the output for "man" was the same vector in "dog bites man" and "man bites dog", and the pooled vectors differed by exactly 0.
- **How general is that?** It held on all 120 orderings of 5 random tokens, with a largest gap of 0.0.
- **Does adding position vectors fix it?** For the same two sentences the vectors for "man" differed, with a cosine similarity of 0.251, and all 6 orderings were separated.
- **Does a causal mask carry order?** Partly: 6 of 6 and 24 of 24 orderings were separated with a causal mask alone, because the rows see different subsets. Whether that suffices is an empirical question.
- **What does a symmetric distance penalty lose?** Direction: 3 of 6 and 12 of 24 orderings, since a sentence and its reverse have the same distances; a signed penalty separated all 6.
- **What is the limit of a learned table?** Its size: 512 positions of 512 dimensions is 262,144 numbers, and a fourth token with a 3-row table raised an IndexError; GPT-2 small's real table is 1,024 by 768 (0.63% of its stored numbers) and BERT base's is 512 by 768.
- **Do the trained models store a position table?** GPT-2 and BERT do. Llama 3 8B and Mistral 7B store none and give `rope_theta` (500,000 and 10,000) in the config, and on real GPT-2 weights the shuffle test gave a gap of exactly 0.0 without positions and a mask, 0.539 with positions, and 1.89 with a causal mask alone.
- **Where else can position go?** Into the scores (T5's offset embeddings, ALiBi's distance penalty) or onto the queries and keys (RoPE, used by Llama 3), the topic of Lesson 11.

## Glossary: terms in one line

- **permutation equivariance**: reordering the input rows reorders the output rows in the same way and changes nothing else.
- **positional encoding**: a signal that tells the model where each token is.
- **absolute position**: the index of a token in the sequence, from a learned table or a formula.
- **relative position**: the offset between a query and a key, used by T5's biases and ALiBi's penalty.
- **ALiBi**: a penalty proportional to the distance, added to the attention scores, with no position vectors.
- **NoPE**: a Transformer with no explicit positional encoding.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Section 3.5 (why position is injected) and Table 3 row E (learned versus sinusoidal).
- [BERT (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - the input representation sums token, segment and position embeddings.
- [Exploring the Limits of Transfer Learning with a Unified Text-to-Text Transformer (T5)](https://arxiv.org/abs/1910.10683) - the relative position embeddings used there.
- [Train Short, Test Long: Attention with Linear Biases Enables Input Length Extrapolation (Press et al., 2021)](https://arxiv.org/abs/2108.12409) - ALiBi.
- [The Impact of Positional Encoding on Length Generalization in Transformers (Kazemnejad et al., 2023)](https://arxiv.org/abs/2305.19466) - a comparison including no positional encoding.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - RoPE with a base frequency of 500,000.

---

## Next

Continue to **[10-sinusoidal-positional-encoding](../10-sinusoidal-positional-encoding/README.md)** to see how the original Transformer builds its position vectors from sines and cosines.
