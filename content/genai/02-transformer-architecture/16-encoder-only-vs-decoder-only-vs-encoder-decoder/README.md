# Encoder-Only vs. Decoder-Only vs. Encoder-Decoder

> **Difficulty**: Intermediate | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The question this lesson answers:** the Transformer comes in three shapes (encoder-only, decoder-only, encoder-decoder). What exactly differs between them, what does each one let you do, and what is known (and not known) about which to choose?
> **Answer in one line:** the block is the same. The families differ in two things: the **mask** (which tokens may look at which) and whether the decoder has an extra **cross-attention** layer that reads another sequence. Encoder-only models read in both directions, decoder-only models read left to right, and encoder-decoder models read a source fully and write a target left to right.

After this lesson you can draw the three masks, compute the attention weights for each on a small example, tell the families apart by looking at the tensors in a weight file, and say what published comparisons found.

---

## 1. Same block, three wirings

```mermaid
flowchart TD
    E["Encoder-only: every token sees every token"] --> D["Decoder-only: token i sees tokens 0 to i"]
    D --> ED["Encoder-decoder: encoder sees all, decoder sees its past plus the whole source"]
```

| | Encoder-only | Decoder-only | Encoder-decoder |
| :--- | :--- | :--- | :--- |
| Mask in self-attention | none (bidirectional) | causal (lower triangle) | encoder: none; decoder: causal |
| Extra layer | none | none | cross-attention in every decoder block |
| Pre-training task in the cited papers | masked tokens (BERT) | next token (GPT-3) | corrupted spans (T5) |
| Example | BERT | GPT-2, GPT-3, Llama 3 | the original 2017 model, T5, Whisper |

**Cross-attention.** In self-attention the queries, keys and values come from the same sequence. In cross-attention (called "encoder-decoder attention" in the 2017 paper) the queries come from the decoder and the keys and values from the encoder output. If the decoder has $S_{dec}$ positions and the encoder $S_{enc}$, the score matrix is $S_{dec} \times S_{enc}$ and the result has $S_{dec}$ rows, whatever $S_{enc}$ is:

$$\text{softmax}\!\left(\frac{Q K^\top}{\sqrt{d_k}}\right) V, \quad Q: S_{dec} \times d, \quad K, V: S_{enc} \times d \;\Rightarrow\; S_{dec} \times d$$

Where each paper says what it did: BERT trains by masking tokens: it chooses 15% of the positions and, of those, replaces 80% by `[MASK]`, 10% by a random token and leaves 10% unchanged. T5 corrupts spans: each consecutive run of corrupted tokens is replaced by a single sentinel token. GPT-3 is described in its paper as "an autoregressive language model with 175 billion parameters" with "the same model and architecture as GPT-2". The Llama 3 paper says it uses "a standard, dense Transformer architecture". Whisper is, per its paper, an "encoder-decoder Transformer".

---

## 2. Worked Example: the same four tokens under two masks

> [!NOTE]
> **A constructed example, not real embeddings.** Four tokens of two numbers each, with queries, keys and values all equal to the vectors themselves, so the arithmetic is easy to follow: $x_0 = (1, 0)$, $x_1 = (0, 1)$, $x_2 = (1, 1)$, $x_3 = (-1, 1)$. The program in Section 3 prints every number below.

Take token 1. Its dot products with the four tokens are $(0, 1, 1, 1)$, divided by $\sqrt{2}$ (the head width is 2): $(0, 0.7071, 0.7071, 0.7071)$.

- **Bidirectional (encoder).** Softmax over all four: $e^{0} = 1$ and $e^{0.7071} = 2.0281$ three times, total 7.0843, so the weights are $(0.1412, 0.2863, 0.2863, 0.2863)$. Token 1 pays 0.2863 of its attention to token 3, a token that comes after it.
- **Causal (decoder).** Positions 2 and 3 are set to $-\infty$ before the softmax, leaving $(0, 0.7071)$: $1 / 3.0281 = 0.3302$ and $2.0281 / 3.0281 = 0.6698$, so the weights are $(0.3302, 0.6698, 0, 0)$. The future gets weight exactly 0.

For the cross-attention case the program takes 3 decoder queries and 5 encoder tokens: the weight matrix is 3 by 5, each row sums to 1, and the output has 3 rows.

The practical test of the difference is the leak test of lesson 07: change the last token and see which output rows move. Bidirectional: all four rows. Causal: only the last.

---

## 3. Runnable Python Example: three masks on one set of vectors

Standard library only (Run button). It prints the bidirectional and causal weight matrices, a cross-attention weight matrix, the output length for two different encoder lengths, and the leak test for both masks. The output was pasted from a run.

```python
import math

# Four token vectors, d = 2. Queries, keys and values are the vectors themselves (no projections), to keep it checkable.
X = [(1.0, 0.0), (0.0, 1.0), (1.0, 1.0), (-1.0, 1.0)]
ENC = X + [(0.0, -1.0)]                      # a 5-token "source" sequence for cross-attention


def attend(Q, K, V, mask=None):
    """softmax(Q K^T / sqrt(d)) V. mask[i][j] False means 'not allowed to look'. Returns (weights, output)."""
    d = len(Q[0])
    weights, out = [], []
    for i, q in enumerate(Q):
        s = [sum(a * b for a, b in zip(q, k)) / math.sqrt(d) for k in K]
        s = [v if (mask is None or mask[i][j]) else -math.inf for j, v in enumerate(s)]
        m = max(s)
        e = [math.exp(v - m) for v in s]
        w = [v / sum(e) for v in e]
        weights.append(w)
        out.append([sum(w[j] * V[j][c] for j in range(len(V))) for c in range(len(V[0]))])
    return weights, out


def show(title, rows):
    print(title)
    for r in rows:
        print("   " + "  ".join(f"{v:6.4f}" for v in r))


n = len(X)
causal = [[j <= i for j in range(n)] for i in range(n)]

wb, ob = attend(X, X, X)                              # encoder-style: every token sees every token
wc, oc = attend(X, X, X, causal)                      # decoder-style: token i sees tokens 0..i
show("bidirectional weights (rows = query token, columns = key token)", wb)
show("causal weights", wc)

wx, ox = attend(X[:3], ENC, ENC)                      # cross-attention: 3 decoder queries over 5 encoder tokens
show("cross-attention weights (3 decoder queries x 5 encoder keys)", wx)
print(f"cross-attention output has {len(ox)} rows (decoder length), whatever the encoder length:")
_, ox9 = attend(X[:3], ENC + ENC[:4], ENC + ENC[:4])
print(f"   5 encoder tokens -> {len(ox)} rows, 9 encoder tokens -> {len(ox9)} rows")

# Leak test: change the LAST token and see which output rows move.
X2 = X[:3] + [(5.0, -5.0)]
moved = lambda a, b: [max(abs(x - y) for x, y in zip(r1, r2)) > 0 for r1, r2 in zip(a, b)]
print()
print("change the last token; which output rows move?")
print("   bidirectional:", moved(ob, attend(X2, X2, X2)[1]))
print("   causal:       ", moved(oc, attend(X2, X2, X2, causal)[1]))
```

**Output:**

```text
bidirectional weights (rows = query token, columns = key token)
   0.3655  0.1802  0.3655  0.0889
   0.1412  0.2863  0.2863  0.2863
   0.2212  0.2212  0.4486  0.1091
   0.0646  0.2657  0.1310  0.5388
causal weights
   1.0000  0.0000  0.0000  0.0000
   0.3302  0.6698  0.0000  0.0000
   0.2483  0.2483  0.5035  0.0000
   0.0646  0.2657  0.1310  0.5388
cross-attention weights (3 decoder queries x 5 encoder keys)
   0.3097  0.1527  0.3097  0.0753  0.1527
   0.1320  0.2677  0.2677  0.2677  0.0651
   0.2099  0.2099  0.4257  0.1035  0.0510
cross-attention output has 3 rows (decoder length), whatever the encoder length:
   5 encoder tokens -> 3 rows, 9 encoder tokens -> 3 rows

change the last token; which output rows move?
   bidirectional: [True, True, True, True]
   causal:        [False, False, False, True]
```

Row 1 of the bidirectional matrix is the $(0.1412, 0.2863, 0.2863, 0.2863)$ you computed by hand, and row 1 of the causal one is $(0.3302, 0.6698, 0, 0)$. The last causal row equals the last bidirectional row: the final token may look at everything before it anyway, so the mask changes nothing for it.

---

## Going deeper: what the comparisons found

**Why masks decide what a model can do.** A bidirectional encoder produces, for every token, a vector that has read the whole input, so it can classify or tag a text it has been given. The BERT paper tests that on sentence and span tasks such as GLUE and SQuAD. A causal model's vector at position $i$ has read only positions up to $i$, which is exactly what is needed to predict token $i+1$ without seeing it, and so to generate. An encoder-decoder gets both: the source is read in both directions once, and the decoder writes the target with a causal mask and reads the source through cross-attention. The source's keys and values depend only on the encoder output, so they can be computed once and reused for every decoded token.

**What controlled comparisons say.** Two papers compared the families directly.

- T5 (Raffel et al., 2019, Section 3.2) compared an encoder-decoder, a decoder-only language model and a prefix variant, under one common setup. Its finding: "for all tasks, the encoder-decoder architecture with the denoising objective performed best", with the highest parameter count ($2P$) but the same computational cost as the $P$-parameter decoder-only models. In the same section it reports that sharing parameters between encoder and decoder performed nearly as well with half the parameters.
- Wang et al. (2022), training models of over 5 billion parameters on over 170 billion tokens: causal decoder-only models trained with an autoregressive objective had the strongest zero-shot generalization after purely unsupervised pre-training, but models with non-causal visibility on their input, trained with masked language modelling and then multitask-finetuned, performed best among all their experiments.

So there is no one winner: the result depends on the setting, and the two studies used different tasks. **Not established here:** statements that one family is cheaper to serve or has a more efficient cache, and statements about the architecture of products whose makers have not published it. The sources above document GPT-3, Llama 3, BERT, T5 and Whisper; for a model whose paper or code is not public, the family is a guess.

**What it costs in a file.** Lab step 2 reads three weight files. BERT base has 12 encoder blocks and no cross-attention tensors. GPT-2 small has 12 blocks, each with one attention. T5 base has 12 encoder blocks and 12 decoder blocks, and every decoder block holds a second attention (`EncDecAttention`, with its own $W_Q$, $W_K$, $W_V$, $W_O$). The T5 paper puts such a model at roughly 220 million parameters: 222,903,936 weights in the file.

---

## Hands-on lab: draw the masks, then find them in real files

**Goal.** By the end you will have computed attention under both masks by hand and by program, seen the output length of cross-attention depend only on the decoder, and used the tensor names in three real weight files to tell the families apart.

**Setup.** Step 1 is standard-library Python (Run button). Step 2 needs network access (it reads only the headers of three public files).

### Step 1: Run Section 3 and check row 1 by hand

Verify that every row of the causal matrix has zeros to the right of the diagonal, and that every row of every matrix sums to 1.

### Change one thing and predict

Change the mask line to `causal = [[j <= i + 1 for j in range(n)] for i in range(n)]`, so that each token may also look one token ahead. **Before you run it**, predict which rows move when the last token changes.

<details>
<summary>Answer</summary>

Rows 2 and 3 move (`[False, False, True, True]`). Row 3 contains token 3 itself, and row 2 can now see token 3 one step ahead; rows 0 and 1 still cannot reach token 3. A single token of look-ahead is enough to break the guarantee that makes next-token training honest: the output at position 2 now depends on token 3, which is the very token it is supposed to predict.

</details>

### Step 2: Tell the families apart from their weight files

```python
import json
import math
import re
import struct
import urllib.request


def header(url):
    """Read only the JSON header of a .safetensors file (names and shapes), not the weights."""
    def get(a, b):
        return urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes={a}-{b}"})).read()
    n = struct.unpack("<Q", get(0, 7))[0]
    h = json.loads(get(8, 7 + n))
    h.pop("__metadata__", None)
    return h


FILES = {
    "BERT base (encoder-only)": "https://huggingface.co/google-bert/bert-base-uncased/resolve/main/model.safetensors",
    "GPT-2 small (decoder-only)": "https://huggingface.co/openai-community/gpt2/resolve/main/model.safetensors",
    "T5 base (encoder-decoder)": "https://huggingface.co/google-t5/t5-base/resolve/main/model.safetensors",
}
for name, url in FILES.items():
    h = header(url)
    total = sum(math.prod(v["shape"]) for k, v in h.items() if not k.endswith(".attn.bias"))   # skip GPT-2's fixed mask buffers
    enc = {int(m.group(1)) for k in h if (m := re.search(r"(?:encoder\.layer|encoder\.block)\.(\d+)\.", k))}
    dec = {int(m.group(1)) for k in h if (m := re.search(r"decoder\.block\.(\d+)\.", k))}
    gpt = {int(m.group(1)) for k in h if (m := re.match(r"h\.(\d+)\.", k))}
    cross = [k for k in h if "EncDecAttention" in k and k.endswith(".q.weight")]
    print(f"{name}")
    print(f"   encoder blocks {len(enc)}, decoder blocks {len(dec) or len(gpt)}, cross-attention query matrices {len(cross)}, "
          f"total weights in the file {total:,}")
```

**Output:**

```text
BERT base (encoder-only)
   encoder blocks 12, decoder blocks 0, cross-attention query matrices 0, total weights in the file 110,106,428
GPT-2 small (decoder-only)
   encoder blocks 0, decoder blocks 12, cross-attention query matrices 0, total weights in the file 124,439,808
T5 base (encoder-decoder)
   encoder blocks 12, decoder blocks 12, cross-attention query matrices 12, total weights in the file 222,903,936
```

Only T5 has cross-attention query matrices (one per decoder block). BERT and GPT-2 have the same kind of block, 12 of them; the mask is not stored in the weights, which is why a tensor listing cannot tell BERT from GPT-2 by itself: you need the model's code or paper to know which mask is applied. The totals match the papers' round numbers: 110M for BERT base, 220M for T5 base; GPT-2 small's 124,439,808 is the count of lesson 12.

### Stretch

Add a padding mask to the cross-attention: pretend the last encoder token is padding (set its column to `False` for every query) and check that the weights over the first 4 encoder tokens sum to 1 and the fifth is exactly 0. No solution is given.

### What you should have noticed

The three families are one block with three mask settings, and one extra attention layer for the third. Everything that distinguishes them in practice follows from who is allowed to read whom: whether you can generate token by token, whether a token's vector knows its future, and whether you pay for a second sequence. What is *better* is an empirical question, and the two controlled studies answer it for their own settings only.

---

## Key takeaways

- **What distinguishes the three families?** The mask (none, causal, or both) and the presence of cross-attention: the block itself is the same.
- **What does a causal mask guarantee?** Row $i$ depends only on tokens $0$ to $i$: changing the last token moved only the last row (`[False, False, False, True]`), while without the mask all four moved.
- **How long is the output of cross-attention?** As long as the decoder sequence: 3 rows for 3 decoder queries, whether the encoder had 5 tokens or 9.
- **What did T5's comparison find?** The encoder-decoder with the denoising objective performed best on all tasks, with $2P$ parameters at the computational cost of a $P$-parameter decoder-only model.
- **Is decoder-only simply the best?** Not in general: Wang et al. found it strongest for zero-shot generalization after unsupervised pre-training, while a masked-language-model model with multitask finetuning did best of all their experiments.
- **How do you recognize an encoder-decoder in a weight file?** Look for cross-attention tensors: T5 base has 12 `EncDecAttention` query matrices, BERT base and GPT-2 small have none.

## Glossary: terms in one line

- **encoder-only**: a stack of bidirectional blocks (BERT) whose outputs are a vector per input token.
- **decoder-only**: a stack of causal blocks (GPT-3, Llama 3) trained to predict the next token.
- **encoder-decoder**: a bidirectional encoder plus a causal decoder with cross-attention (T5, Whisper).
- **cross-attention**: attention whose queries come from the decoder and whose keys and values come from the encoder output.
- **masked language modelling**: training by hiding some input tokens and predicting them, as in BERT.
- **span corruption**: T5's objective, in which each run of corrupted tokens is replaced by one sentinel token.
- **bidirectional**: every position may attend to every other position.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - the encoder-decoder design and its encoder-decoder attention (Section 3.2.3).
- [BERT: Pre-training of Deep Bidirectional Transformers (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - the masked-language-model objective and BERT base (L=12, H=768, A=12, 110M).
- [Language Models are Few-Shot Learners (GPT-3, Brown et al., 2020)](https://arxiv.org/abs/2005.14165) - an autoregressive model with the architecture of GPT-2.
- [Exploring the Limits of Transfer Learning with a Unified Text-to-Text Transformer (T5)](https://arxiv.org/abs/1910.10683) - span corruption and the architecture comparison of Section 3.2.
- [What Language Model Architecture and Pretraining Objective Work Best for Zero-Shot Generalization? (Wang et al., 2022)](https://arxiv.org/abs/2204.05832) - the controlled comparison.
- [Robust Speech Recognition via Large-Scale Weak Supervision (Whisper)](https://arxiv.org/abs/2212.04356) - an encoder-decoder Transformer for speech.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - "a standard, dense Transformer architecture".

---

## Next

Continue to **[17-implementing-a-mini-transformer-in-pytorch](../17-implementing-a-mini-transformer-in-pytorch/README.md)**.
