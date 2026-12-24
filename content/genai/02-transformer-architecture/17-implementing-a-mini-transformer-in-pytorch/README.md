# Implementing a Mini Transformer in PyTorch

> **Difficulty**: Intermediate | **Estimated Time**: 70m | **Hands-On**: Mandatory

> [!TIP]
> **The question this lesson answers:** how do the pieces of lessons 06 to 16 become one small PyTorch program that trains on text and then writes text, and which checks tell you, before and during training, that it is wired correctly?
> **Answer in one line:** about 100 lines: an embedding, a few blocks of norm, causal attention and a gated feed-forward network, a tied output head, and a training loop whose target is the input shifted by one character. Five cheap checks (shape, parameter count, initial loss, causal leak, held-out loss against a known floor) catch most wiring mistakes.

After this lesson you can read and run a complete mini Transformer, say what each part is for, inspect it from the command line, and tell a correct training run from one that only looks good.

> [!NOTE]
> This lesson needs PyTorch (`pip install torch`). The output shown was produced with torch 2.16.0 on a CPU; the Run button does not support torch, so the code is shown as plain blocks (two stdlib-only programs, in Sections 3 and 4, do run in the browser). Another torch version or machine can give slightly different digits.

---

## 1. The question: what has to be true for a model to train and to write?

Reading about attention, blocks and stacks is different from making them work together. A program of a hundred lines has many places where a wrong shape, a missing mask or a mis-shifted target does not crash anything: it only makes the loss number meaningless. This lesson builds one complete model and, more importantly, the checks that tell you it is right. The model is a character-level language model: the vocabulary is the 23 distinct characters of its training text, so there is no tokenizer to explain, and the text comes from a small grammar whose properties we can compute exactly.

---

## 2. Visual Mental Models

### The two loops

```mermaid
flowchart TD
    A["text as ids"] --> B["batch: x and y = x shifted by one"]
    B --> C["model: logits for every position"]
    C --> D["cross-entropy against y, update weights"]
    D --> E["generation: sample one id, append, repeat"]
```

**Training** looks at many positions at once. Input $x = (c_t, \dots, c_{t+T-1})$ and target $y = (c_{t+1}, \dots, c_{t+T})$: at every position the model is asked for the next character, and the causal mask (lesson 07) makes sure position $i$ cannot see $c_{i+1}$. One forward pass therefore gives $T$ training examples, which is what makes training parallel over positions.

**Generation** is a loop. Feed the text so far, take the logits of the last position, divide them by a temperature, turn them into probabilities, sample one character, append it and repeat. This lesson's `generate` re-reads the whole context at every step, which is simple but slow; real systems keep the keys and values of earlier tokens in a cache (Track 00, Lesson 06 priced it).

### The shapes inside one forward pass

```mermaid
flowchart TD
    I["ids: batch by T"] --> E["tok + pos: batch by T by d"]
    E --> Q["qkv: batch by T by 3d, split into 4 heads of 16"]
    Q --> F["attention and SwiGLU, twice: batch by T by d"]
    F --> L["tied head: batch by T by 23 logits"]
```

With a batch of 32, $T = 64$, $d = 64$ and 4 heads, the `qkv` layer outputs a tensor of shape (32, 64, 192). The code views it as (32, 64, 3, 4, 16) (batch, position, query/key/value, head, 16 numbers per head) and permutes it to (3, 32, 4, 64, 16), so that `q`, `k` and `v` each have shape (32, 4, 64, 16): for every sequence and head, 64 positions of 16 numbers. After attention the heads are moved back and merged into (32, 64, 64) and projected by `out`. Every tensor between sub-layers has shape (batch, T, d), which is what makes the residual additions legal (lesson 14). Section 5 prints these shapes from the real model.

---

## 3. Worked Example: what "shifted by one" means, and how low the loss can go

> [!NOTE]
> **A constructed example.** The text and window are chosen to be short.

Take the text `cat sat.` and a window of 6 characters starting at 0:

| position | 0 | 1 | 2 | 3 | 4 | 5 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| input $x$ | `c` | `a` | `t` | ` ` | `s` | `a` |
| target $y$ | `a` | `t` | ` ` | `s` | `a` | `t` |

Position 0 sees only `c` and must say `a`; position 5 sees `cat sa` and must say `t`. If the target were the input itself ($y = x$), position 2 would be asked to output `t` after reading `t`: the answer is in the input, the loss falls to nearly zero, and the model learns to copy. The lab shows this happening.

**The data.** Every sentence in the corpus is built from four independent choices: one of five subjects ("the cat", "the dog", "a bird", "the fox", "my friend"), one of four verbs, one of four objects and one of three endings (nothing, " today", " again"), for example `the fox hears a ball again.` followed by a newline. That is $5 \cdot 4 \cdot 4 \cdot 3 = 240$ possible sentences.

**The best possible loss, by hand.** Because the choices are independent and uniform, the information in one sentence is $\ln 5 + \ln 4 + \ln 4 + \ln 3 = 1.6094 + 1.3863 + 1.3863 + 1.0986 = 5.4806 = \ln 240$ nats. A sentence is on average 28.16 characters long (the newline included), so the lowest cross-entropy any model can honestly reach is $5.4806 / 28.16 = 0.1947$ nats per character. A model that knew nothing would have $\ln 23 = 3.1355$. So there is a measurable scale from 3.1355 (ignorant) to 0.1947 (perfect), and every sentence the model writes can be tested exactly against the grammar.

---

## 4. Runnable Python Example: the data, the floor and a lookup-table baseline

Before any neural network, this standard-library program builds the corpus, validates sentences with a regular expression, computes the floor of Section 3, and scores a much simpler model on fresh sentences: a table that looks at the previous $k$ characters, counts what followed them in the training text and predicts by those counts (with a tiny smoothing so unseen cases never get probability zero). It runs in the browser; the output was pasted from a run.

```python
import math
import random
import re
from collections import Counter, defaultdict

SUBJECTS = ["the cat", "the dog", "a bird", "the fox", "my friend"]
VERBS = ["sees", "likes", "chases", "hears"]
OBJECTS = ["the mouse", "a ball", "the moon", "some food"]
ENDINGS = ["", " today", " again"]
VALID = re.compile("(%s) (%s) (%s)(%s)\\." % ("|".join(SUBJECTS), "|".join(VERBS), "|".join(OBJECTS),
                                              "|".join(e for e in ENDINGS if e)))


def make_corpus(n_sentences, seed):
    rng = random.Random(seed)
    return "".join(f"{rng.choice(SUBJECTS)} {rng.choice(VERBS)} {rng.choice(OBJECTS)}{rng.choice(ENDINGS)}.\n"
                   for _ in range(n_sentences))


train, held_out = make_corpus(4000, seed=0), make_corpus(500, seed=1)
print("first three training lines:", train.split("\n")[:3])
print("valid sentences:", [bool(VALID.fullmatch(s)) for s in ("the cat sees a ball today.", "the cat sees a ball today", "a cat sees a ball.")])

# The best possible loss: four independent choices per sentence.
entropy = math.log(5) + math.log(4) + math.log(4) + math.log(3)
mean_len = len(train) / 4000
print(f"\nln 5 + ln 4 + ln 4 + ln 3 = {entropy:.4f} = ln 240 = {math.log(240):.4f}")
print(f"{mean_len:.2f} characters per sentence (newline included) -> floor {entropy / mean_len:.4f} nats per character")
print(f"uniform guess over {len(set(train))} characters: {math.log(len(set(train))):.4f} nats per character")

# A baseline that looks at the previous k characters only (counts, smoothed), scored on fresh sentences.
alphabet = sorted(set(train))
print("\ncontext length k   held-out loss (nats per character)")
for k in (0, 1, 2, 3, 4, 6, 8, 12):
    counts = defaultdict(Counter)
    for i in range(len(train)):
        counts[train[max(0, i - k):i]][train[i]] += 1
    total = 0.0
    for i in range(len(held_out)):
        c = counts.get(held_out[max(0, i - k):i], Counter())
        p = (c[held_out[i]] + 0.01) / (sum(c.values()) + 0.01 * len(alphabet))
        total -= math.log(p)
    print(f"{k:16}   {total / len(held_out):.4f}")
```

**Output:**

```text
first three training lines: ['the fox hears the mouse today.', 'my friend hears some food today.', 'the fox chases a ball again.']
valid sentences: [True, False, False]

ln 5 + ln 4 + ln 4 + ln 3 = 5.4806 = ln 240 = 5.4806
28.16 characters per sentence (newline included) -> floor 0.1947 nats per character
uniform guess over 23 characters: 3.1355 nats per character

context length k   held-out loss (nats per character)
               0   2.8336
               1   1.3014
               2   0.4347
               3   0.2412
               4   0.2296
               6   0.1942
               8   0.1952
              12   0.1975
```

Three things to read. First, the floor reproduces: 5.4806 nats over 28.16 characters is 0.1947. Second, the lookup table improves as it sees more characters: from 2.8336 (no context) to 0.2412 at $k = 3$ and about the floor from $k = 6$. (Values slightly below 0.1947, like 0.1942, are sampling noise: the held-out text is only 500 sentences, so its average loss wobbles around the true floor.) Third, this is the yardstick for the neural model: **a plain count table with a 6-character window already reaches the floor on this grammar.** The Transformer below has to learn the same structure by gradient descent, from 106,240 parameters, in a few hundred steps. Do not expect it to beat the table; the point is to see whether the wiring is right.

---

## 5. Practical CLI Workflows: inspecting a model you built

A model is a Python object until you print what is inside it. Two commands I run on every new model, with the output of the lesson's model:

```bash
python -c "import torch; print(torch.__version__)"
python mini_inspect.py
```

The first line prints the torch version that produced the numbers (`2.16.0+cpu` here). `mini_inspect.py` is the next program. It builds the model without training it and prints the parameter tensors, a sample of the data as the model sees it, the shapes through the first block, and the size on disk:

```python
import io
import torch

import mini

torch.manual_seed(0)
gen = torch.Generator().manual_seed(0)
model = mini.MiniTransformer(mini.V)

print("parameter tensors (name, shape, count):")
for name, p in model.named_parameters():
    if name.startswith("blocks.1."):
        continue                                           # block 1 repeats block 0
    print(f"  {name:28} {str(tuple(p.shape)):12} {p.numel():>7,}")
print(f"  (blocks.1.* repeats blocks.0.*)   total {sum(p.numel() for p in model.parameters()):,}")

x, y = mini.get_batch(2, 64, gen)
print("\nwhat the model is asked to do (window 0, first 40 characters):")
print("  input  x:", repr(mini.decode(x[0, :40].tolist())))
print("  target y:", repr(mini.decode(y[0, :40].tolist())))

print("\nshapes through block 0 (batch 2, 64 positions):")
for name, module in model.blocks[0].named_modules():
    if name in ("norm1", "attn.qkv", "attn.out", "attn", "norm2", "ffn.gate", "ffn.down", "ffn"):
        module.register_forward_hook(lambda m, i, o, n=name: print(f"  {n:10} in {tuple(i[0].shape)} -> out {tuple(o.shape)}"))
logits, _ = model(x)
print(f"  logits {tuple(logits.shape)}")

buffer = io.BytesIO()
torch.save(model.state_dict(), buffer)
print(f"\nfloat32 weights: {sum(p.numel() for p in model.parameters()) * 4:,} bytes; torch.save wrote {buffer.getbuffer().nbytes:,} bytes")

try:
    model(torch.zeros(1, 65, dtype=torch.long))
except IndexError as e:
    print("65 characters in one window:", type(e).__name__ + ":", str(e).splitlines()[0])
```

**Output:**

```text
parameter tensors (name, shape, count):
  tok.weight                   (23, 64)       1,472
  pos.weight                   (64, 64)       4,096
  blocks.0.norm1.weight        (64,)             64
  blocks.0.attn.qkv.weight     (192, 64)     12,288
  blocks.0.attn.out.weight     (64, 64)       4,096
  blocks.0.norm2.weight        (64,)             64
  blocks.0.ffn.gate.weight     (176, 64)     11,264
  blocks.0.ffn.up.weight       (176, 64)     11,264
  blocks.0.ffn.down.weight     (64, 176)     11,264
  norm.weight                  (64,)             64
  (blocks.1.* repeats blocks.0.*)   total 106,240

what the model is asked to do (window 0, first 40 characters):
  input  x: 'e today.\nthe fox sees a ball today.\nthe '
  target y: ' today.\nthe fox sees a ball today.\nthe d'

shapes through block 0 (batch 2, 64 positions):
  norm1      in (2, 64, 64) -> out (2, 64, 64)
  attn.qkv   in (2, 64, 64) -> out (2, 64, 192)
  attn.out   in (2, 64, 64) -> out (2, 64, 64)
  attn       in (2, 64, 64) -> out (2, 64, 64)
  norm2      in (2, 64, 64) -> out (2, 64, 64)
  ffn.gate   in (2, 64, 64) -> out (2, 64, 176)
  ffn.down   in (2, 64, 176) -> out (2, 64, 64)
  ffn        in (2, 64, 64) -> out (2, 64, 64)
  logits (2, 64, 23)

float32 weights: 424,960 bytes; torch.save wrote 431,024 bytes
65 characters in one window: IndexError: index out of range in self
```

How to read it:

- **The parameter list is the architecture.** `tok.weight` (23, 64) is the embedding table and, because the head is tied, also the output matrix. `pos.weight` (64, 64) is the learned position table. In each block `attn.qkv.weight` is (192, 64): the three projections stacked, so 3 x 64 rows. `ffn.gate`, `ffn.up` and `ffn.down` are the three matrices of lesson 12, with width 176 (about $\frac{8}{3} \cdot 64$ rounded). The four-matrix attention of lesson 14 shows as one fused `qkv` plus `out`.
- **The data print is the shift check, in plain sight.** The input starts `'e today.\nthe fox ...'` and the target starts `' today.\nthe fox ...'`: the same text, one character to the left. A bug in the slicing would show here immediately and cost nothing to find.
- **The shapes through the block** are the ones the diagram of Section 2 promised: (2, 64, 64) in and out of the norms and attention, widening to (2, 64, 192) inside `qkv` and to (2, 64, 176) inside the feed-forward network, ending as logits (2, 64, 23).
- **The bytes**: 106,240 float32 numbers are 424,960 bytes, and `torch.save` wrote 431,024: the weights plus about 6 KB of bookkeeping. For a real model the same arithmetic gives the memory floor: 8 billion parameters at 2 bytes each is the 16 GB of the Llama 3 8B files (lesson 15).
- **The last line is a real failure.** A window of 65 characters raises `IndexError: index out of range in self` because the position table has only 64 rows. The message says nothing about positions; knowing the architecture is how you decode it. A model with learned positions cannot read a longer context than its table. Sinusoidal and rotary positions (lessons 10 and 11) have no table to run out of, though how well a model reads lengths it was not trained on is a separate question.

---

## 6. The program: a complete mini Transformer

Save as `mini.py` and run `python mini.py`. It uses the lessons' parts: pre-norm RMSNorm blocks (lesson 13), causal multi-head attention via PyTorch's fused function (lesson 14), a SwiGLU feed-forward network (lesson 12), learned positions, a tied output head and small initialization (lesson 15).

```python
import math
import random
import re

import torch
import torch.nn as nn
import torch.nn.functional as F

# ---------------------------------------------------------------- data: a tiny grammar we can check exactly
SUBJECTS = ["the cat", "the dog", "a bird", "the fox", "my friend"]
VERBS = ["sees", "likes", "chases", "hears"]
OBJECTS = ["the mouse", "a ball", "the moon", "some food"]
ENDINGS = ["", " today", " again"]
VALID = re.compile("(%s) (%s) (%s)(%s)\\." % ("|".join(SUBJECTS), "|".join(VERBS), "|".join(OBJECTS),
                                              "|".join(e for e in ENDINGS if e)))


def make_corpus(n_sentences, seed):
    rng = random.Random(seed)
    return "".join(f"{rng.choice(SUBJECTS)} {rng.choice(VERBS)} {rng.choice(OBJECTS)}{rng.choice(ENDINGS)}.\n"
                   for _ in range(n_sentences))


text = make_corpus(4000, seed=0)
chars = sorted(set(text))
stoi = {c: i for i, c in enumerate(chars)}
V = len(chars)
data = torch.tensor([stoi[c] for c in text])
val_data = torch.tensor([stoi[c] for c in make_corpus(500, seed=1)])          # fresh sentences, same grammar


def decode(ids):
    return "".join(chars[i] for i in ids)


def get_batch(batch, block, gen, shift=1, source=None):
    source = data if source is None else source
    starts = torch.randint(0, len(source) - block - 1, (batch,), generator=gen)
    x = torch.stack([source[s:s + block] for s in starts])
    y = torch.stack([source[s + shift:s + shift + block] for s in starts])    # targets are the NEXT characters
    return x, y


# ---------------------------------------------------------------- model: lessons 12 to 15 in one file
class RMSNorm(nn.Module):
    def __init__(self, d, eps=1e-5):
        super().__init__()
        self.eps, self.weight = eps, nn.Parameter(torch.ones(d))

    def forward(self, x):
        return x * torch.rsqrt(x.pow(2).mean(-1, keepdim=True) + self.eps) * self.weight


class Attention(nn.Module):
    def __init__(self, d, heads):
        super().__init__()
        self.heads = heads
        self.qkv = nn.Linear(d, 3 * d, bias=False)
        self.out = nn.Linear(d, d, bias=False)

    def forward(self, x):
        b, t, d = x.shape
        q, k, v = self.qkv(x).view(b, t, 3, self.heads, d // self.heads).permute(2, 0, 3, 1, 4)
        y = F.scaled_dot_product_attention(q, k, v, is_causal=True)          # causal mask inside
        return self.out(y.transpose(1, 2).reshape(b, t, d))


class SwiGLU(nn.Module):
    def __init__(self, d, d_ff):
        super().__init__()
        self.gate, self.up, self.down = (nn.Linear(d, d_ff, bias=False), nn.Linear(d, d_ff, bias=False),
                                         nn.Linear(d_ff, d, bias=False))

    def forward(self, x):
        return self.down(F.silu(self.gate(x)) * self.up(x))


class Block(nn.Module):
    def __init__(self, d, heads, d_ff):
        super().__init__()
        self.norm1, self.attn, self.norm2, self.ffn = RMSNorm(d), Attention(d, heads), RMSNorm(d), SwiGLU(d, d_ff)

    def forward(self, x):
        x = x + self.attn(self.norm1(x))
        return x + self.ffn(self.norm2(x))


class MiniTransformer(nn.Module):
    def __init__(self, vocab, d=64, heads=4, d_ff=176, layers=2, max_len=64):
        super().__init__()
        self.tok, self.pos = nn.Embedding(vocab, d), nn.Embedding(max_len, d)
        self.blocks = nn.ModuleList(Block(d, heads, d_ff) for _ in range(layers))
        self.norm = RMSNorm(d)
        for p in self.parameters():                                           # lesson 15: small weights
            if p.dim() > 1:
                nn.init.normal_(p, mean=0.0, std=0.02)
        for name, p in self.named_parameters():                               # GPT-2 style: shrink the residual writers
            if name.endswith(("attn.out.weight", "ffn.down.weight")):
                nn.init.normal_(p, mean=0.0, std=0.02 / math.sqrt(2 * layers))

    def forward(self, ids, targets=None):
        x = self.tok(ids) + self.pos(torch.arange(ids.shape[1]))
        for block in self.blocks:
            x = block(x)
        logits = self.norm(x) @ self.tok.weight.T                             # tied output head
        loss = None if targets is None else F.cross_entropy(logits.reshape(-1, logits.shape[-1]), targets.reshape(-1))
        return logits, loss

    @torch.no_grad()
    def generate(self, ids, n, gen, temperature=1.0):
        for _ in range(n):
            logits, _ = self(ids[:, -64:])
            probs = F.softmax(logits[:, -1] / temperature, dim=-1)
            ids = torch.cat([ids, torch.multinomial(probs, 1, generator=gen)], dim=1)
        return ids


def valid_fraction(model, gen, n_chars=2000, temperature=1.0):
    out = decode(model.generate(torch.zeros(1, 1, dtype=torch.long) + stoi["\n"], n_chars, gen, temperature)[0].tolist())
    lines = out.split("\n")[1:-1]                                             # drop the seed and the cut-off last line
    return sum(bool(VALID.fullmatch(l)) for l in lines) / len(lines), len(lines), out


def main():
    torch.manual_seed(0)
    gen = torch.Generator().manual_seed(0)
    model = MiniTransformer(V)
    print(f"vocabulary {V} characters, corpus {len(text):,} characters, ln(V) = {math.log(V):.4f}")

    # ---- checks before training
    params = sum(p.numel() for p in model.parameters())
    d, f, L, T = 64, 176, 2, 64
    formula = V * d + T * d + L * (4 * d * d + 3 * d * f + 2 * d) + d
    print(f"parameters {params:,}   formula {formula:,}")
    x, y = get_batch(32, 64, gen)
    print(f"batch shapes x {tuple(x.shape)} y {tuple(y.shape)}   y[0, :5] is x[0, 1:6]: {bool((y[0, :5] == x[0, 1:6]).all())}")
    _, loss0 = model(x, y)
    print(f"initial loss {loss0.item():.4f}")
    x2 = x.clone()
    x2[:, -1] = (x2[:, -1] + 1) % V
    la, lb = model(x)[0], model(x2)[0]
    print(f"causal check: change the last input character -> earlier logits identical: {bool((la[:, :-1] == lb[:, :-1]).all())}")

    # ---- the entropy floor of this corpus: each sentence is 4 independent choices
    entropy = math.log(len(SUBJECTS)) + math.log(len(VERBS)) + math.log(len(OBJECTS)) + math.log(3)
    mean_len = len(text) / 4000
    print(f"entropy floor: ln(5*4*4*3) / {mean_len:.2f} characters per sentence = {entropy / mean_len:.4f} nats per character")

    # ---- train
    train(model, gen, steps=600)
    for temperature in (1.0, 0.7, 0.5):
        frac, n, sample = valid_fraction(model, gen, temperature=temperature)
        print(f"temperature {temperature}: {n} generated sentences, {frac:.1%} match the grammar")
    print("first three at temperature 0.5:", sample.split("\n")[1:4])


def train(model, gen, steps, shift=1, lr=3e-3, log=(1, 50, 100, 200, 400, 600)):
    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.01)
    check = torch.Generator().manual_seed(123)
    for step in range(1, steps + 1):
        for g in opt.param_groups:                                            # cosine decay to 10% of the peak
            g["lr"] = lr * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * (step - 1) / steps)))
        x, y = get_batch(32, 64, gen, shift)
        _, loss = model(x, y)
        opt.zero_grad()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step()
        if step in log:
            with torch.no_grad():
                xv, yv = get_batch(256, 64, check, 1, val_data)               # held-out loss always uses the true next character
                val = model(xv, yv)[1].item()
            print(f"step {step:4}  train loss {loss.item():.4f}   held-out loss {val:.4f}")


if __name__ == "__main__":
    main()
```

**Output:**

```text
vocabulary 23 characters, corpus 112,621 characters, ln(V) = 3.1355
parameters 106,240   formula 106,240
batch shapes x (32, 64) y (32, 64)   y[0, :5] is x[0, 1:6]: True
initial loss 3.1711
causal check: change the last input character -> earlier logits identical: True
entropy floor: ln(5*4*4*3) / 28.16 characters per sentence = 0.1947 nats per character
step    1  train loss 3.1814   held-out loss 2.9699
step   50  train loss 1.0506   held-out loss 1.0342
step  100  train loss 0.3881   held-out loss 0.3802
step  200  train loss 0.2384   held-out loss 0.2365
step  400  train loss 0.2268   held-out loss 0.2261
step  600  train loss 0.2240   held-out loss 0.2179
temperature 1.0: 69 generated sentences, 71.0% match the grammar
temperature 0.7: 70 generated sentences, 75.7% match the grammar
temperature 0.5: 68 generated sentences, 85.3% match the grammar
first three at temperature 0.5: ['the fox chases the moon again.', 'the dog sees a ball.', 'the fox hears a ball again.']
```

What each line of output is telling you:

- **Parameters 106,240, formula 106,240.** The count from lesson 15's formula ($V d + T d + L(4d^2 + 3 d d_{ff} + 2d) + d$, with $V = 23$, $T = 64$, $d = 64$, $d_{ff} = 176$, $L = 2$) equals what PyTorch counted, so no matrix is missing or doubled.
- **Initial loss 3.1711 against $\ln 23 = 3.1355$.** Within 0.04 of the uniform guess: the initialization is sane.
- **Causal check True.** Changing the last input character left every earlier logit identical.
- **`y[0, :5]` is `x[0, 1:6]`: True.** The shift is right.
- **Held-out loss 0.2179 against the floor 0.1947.** The held-out text is fresh sentences from the same grammar, so the loss cannot be explained by memorization. The gap is 0.023 nats per character, about 0.65 nats per sentence of probability spent on characters the grammar never produces.
- **Validity 71.0%, 75.7%, 85.3% at temperatures 1.0, 0.7 and 0.5.** Lower temperature sharpens the distribution (it divides the logits), so the model more often takes its most likely character, and more sentences are grammatical. A trained model with a loss of 0.22 still wrote about 3 in 10 sentences wrong at temperature 1.0 in this run (the sample is small, so read this as a rough figure).

---

## Going deeper: where each earlier lesson lives in the code, and what the toy leaves out

| Lesson | Where in `mini.py` |
| :--- | :--- |
| 02 embeddings | `nn.Embedding(vocab, d)` for characters and for positions |
| 06, 07 scaled dot-product attention and the mask | `F.scaled_dot_product_attention(q, k, v, is_causal=True)`; in PyTorch's documentation `is_causal` is an argument of this function and defaults to `False` |
| 08 multi-head attention | the `view(b, t, 3, heads, d // heads)` and the re-merge by `transpose(1, 2).reshape` |
| 09, 10, 11 positions | a learned table `self.pos`; lessons 10 and 11 describe the sinusoidal and rotary alternatives |
| 12 feed-forward network | `SwiGLU` |
| 13 residuals and normalization | `x = x + self.attn(self.norm1(x))` and `RMSNorm` |
| 14, 15 block and stack | `Block`, `MiniTransformer`, the tied head `self.norm(x) @ self.tok.weight.T` |

**Two details worth knowing.** The weights that write into the residual stream (`attn.out` and `ffn.down`) are initialized smaller, by $1/\sqrt{2L}$, in the spirit of the GPT-2 paper's $1/\sqrt{N}$ for the number of residual layers, so that the running sum does not grow with depth at the start. And the loss is averaged over all 64 positions of every sequence in the batch, so the batch of 32 sequences gives 2,048 predictions per step.

**The training loop in words.** AdamW with a peak learning rate of $3 \times 10^{-3}$ that decays by a cosine curve to 10% of the peak over the run; gradients are clipped to a norm of 1.0 before each step, which caps the damage of a single bad batch; weight decay 0.01. These are common defaults for small models, not tuned values; none of them was searched.

**What the toy does not have.** No dropout, no KV cache, no padding, no batching of different lengths, no learning-rate warm-up, a context window of 64 characters and a vocabulary with no tokenizer. Production code adds each for a reason; none changes the architecture.

**A careful reading of the 71%.** The model comes within 0.023 nats per character of the grammar's floor, yet in the two runs of this lesson between a quarter and over a third of the sentences were invalid at temperature 1.0. Per-character quality compounds over a sentence: this is the same reason sampling settings matter for real models, and why a loss figure alone does not tell you the quality of the text. The lookup table of Section 4 has no such problem at $k \geq 6$ because, on this grammar, six characters always determine the rest of the sentence's constraints; the Transformer must discover that and has had only 600 steps.

---

## Hands-on lab: run it, inspect it, compare it, break it

**Goal.** By the end you will have trained the model, confirmed each pre-training check, inspected its parameters and shapes from the command line, compared its loss with both the entropy floor and the lookup-table baseline, seen the effect of temperature, and reproduced the "unshifted target" mistake that gives a beautiful training loss and a useless model.

**Setup.** PyTorch (`pip install torch`) and `mini.py` from Section 6. About a minute of CPU time for step 1 on an unloaded machine; `mini_inspect.py` takes seconds.

### Step 1: Train and read the checks

Run `python mini.py`. Confirm that the parameter counts agree, the first loss is near 3.14, the causal check is True and the held-out loss ends near 0.22. Then compare the final held-out loss with the table of Section 4: the Transformer's 0.2179 is better than the order-4 lookup table (0.2296) and worse than the order-6 one (0.1942).

### Step 2: Inspect the model

Run the program of Section 5 (`mini_inspect.py`) and answer from its output alone: how many parameters sit in one block? How many in the embedding and position tables? What would the model cost in memory at 2 bytes per parameter?

<details>
<summary>Answer</summary>

One block: $64 + 12{,}288 + 4{,}096 + 64 + 3 \cdot 11{,}264 = 50{,}304$ (norm, qkv, out, norm, three FFN matrices). Two blocks: 100,608. Embedding and positions: $1{,}472 + 4{,}096 = 5{,}568$. The final norm adds 64: $100{,}608 + 5{,}568 + 64 = 106{,}240$. At 2 bytes per parameter: 212,480 bytes.

</details>

### Step 3: Look at the temperature

In `main`, the three temperatures 1.0, 0.7 and 0.5 gave 71.0%, 75.7% and 85.3% valid sentences, from about 70 sentences each, so each figure carries a sampling uncertainty of several points: only the trend is solid. Save the next file as `mini_temp.py` next to `mini.py`. It retrains with the same settings (the batches differ slightly from `main`, because `main` draws one batch for its checks first), then samples about 100 sentences at four temperatures and also counts how many *different* sentences come out. **Before you run it**, predict: does a lower temperature always help?

```python
import torch

import mini

torch.manual_seed(0)
gen = torch.Generator().manual_seed(0)
model = mini.MiniTransformer(mini.V)
mini.train(model, gen, steps=600, log=(600,))                              # the training settings of mini.py
print("temperature  sentences  grammatical  distinct sentences")
for temperature in (1.0, 0.5, 0.3, 0.1):
    frac, n, sample = mini.valid_fraction(model, gen, n_chars=3000, temperature=temperature)
    lines = sample.split("\n")[1:-1]
    print(f"{temperature:11}  {n:9}  {frac:10.1%}  {len(set(lines)):18}")
```

<details>
<summary>Answer</summary>

```text
step  600  train loss 0.2158   held-out loss 0.2215
temperature  sentences  grammatical  distinct sentences
        1.0        106       62.3%                  85
        0.5        102       82.4%                  77
        0.3         99       99.0%                  46
        0.1         99      100.0%                  30
```

Lower temperature raises the share of grammatical sentences (62.3% at 1.0, 99.0% at 0.3, 100% at 0.1) and shrinks the variety: only 30 different sentences in 99 at temperature 0.1, against 85 different in 106 at temperature 1.0. The grammar has 240 possible sentences. The model that is "always right" has collapsed onto the few most likely ones. Whether that is an improvement depends on what you wanted the text for. (The 62.3% at temperature 1.0 differs from the 71.0% above: another training run with other batches and another sampling stream; with about 100 sentences each, a gap of this size is within the noise.)

</details>

<!-- play: genai-next-token -->

### Step 4: Break it on purpose

Train for 150 steps with the target equal to the input (`shift=0`). Save this as `mini_shift.py` next to `mini.py`:

```python
import torch

import mini

torch.manual_seed(0)
gen = torch.Generator().manual_seed(0)
model = mini.MiniTransformer(mini.V)
mini.train(model, gen, steps=150, shift=0, log=(1, 50, 100, 150))        # shift=0: the target is the input itself
frac, n, sample = mini.valid_fraction(model, gen, n_chars=300)
print(f"{n} generated lines, {frac:.1%} match the grammar")
print("generated text:", repr(sample[:70]))
```

### Change one thing and predict

**Before you run step 4**, predict: the train loss, the held-out loss (which always asks for the true next character) and what the generated text looks like.

<details>
<summary>Answer</summary>

```text
step    1  train loss 2.3460   held-out loss 3.1636
step   50  train loss 0.0128   held-out loss 7.3896
step  100  train loss 0.0071   held-out loss 7.9455
step  150  train loss 0.0062   held-out loss 8.0542
2 generated lines, 0.0% match the grammar
generated text: '\n\n\n                                                                   '
```

The train loss falls to 0.006 within 150 steps, far below the entropy floor of 0.1947, which no honest model can reach. The held-out loss, which measures the real task, rises to 8.05, worse than the 3.1355 of guessing uniformly. The generated text is the newline character repeated: the model learned to copy the last character it was given. A near-zero training loss below the entropy floor is the alarm. It is not evidence of a good model.

</details>

### Stretch

Replace the learned position table by no positions at all (remove `self.pos(...)` from `forward`) and retrain for 600 steps. Predict the held-out loss before running it. No solution is given; lesson 18 does this experiment properly.

### What you should have noticed

The checks cost almost nothing and each found a different class of mistake: the parameter count a missing matrix, the initial loss a bad scale, the causal check a leaking mask, the shift check a bad target. The entropy floor turned the loss number from "is it small?" into "is it as small as it can honestly be?", and it exposed the unshifted-target run, whose training loss was *below* the floor. And the lookup table was a reminder that a neural model is judged against a simple baseline, not in a vacuum.

---

## Operational Validation Checkpoints

### Scenario 1: The first loss is 12.5, not 3.1

A colleague's character model has 23 symbols and a first training loss of 12.48. Is training worth starting? What do you check, and what do you expect to find?

<details>
<summary>Diagnostic</summary>

Do not start. $\ln 23 = 3.1355$ is the loss of guessing, and a fresh model should be within a few tenths of it (the lesson's model gave 3.1789 on a fixed batch). A first loss far above it means the logits are large and wrong. The cheapest check is the initialization of the embedding, because it is tied to the output head. This program re-draws the embedding at three scales and also measures how often the highest logit is the very character that was just read:

```python
import math

import torch

import mini

gen = torch.Generator().manual_seed(0)
x, y = mini.get_batch(32, 64, gen)
print(f"ln(V) = {math.log(mini.V):.4f}")
for std in (0.02, 0.2, 1.0):
    torch.manual_seed(0)
    model = mini.MiniTransformer(mini.V)
    torch.nn.init.normal_(model.tok.weight, std=std)         # the tied embedding is also the output head
    logits, loss = model(x, y)
    own = (logits.argmax(-1) == x).float().mean().item()     # how often the top logit is the character just read
    print(f"embedding std {std:4}: initial loss {loss.item():8.4f}   top logit is the input character at {own:.0%} of positions")
```

**Output:**

```text
ln(V) = 3.1355
embedding std 0.02: initial loss   3.1789   top logit is the input character at 100% of positions
embedding std  0.2: initial loss  12.4812   top logit is the input character at 100% of positions
embedding std  1.0: initial loss  62.6914   top logit is the input character at 100% of positions
```

With the lesson's model, the embedding standard deviation 0.02 gives an initial loss of 3.1789 on a fixed batch, 0.2 gives 12.4812 and 1.0 gives 62.6914. The mechanism is specific to tied heads: the final normalized vector of a position is dominated by that position's own input embedding, and the tied head scores each token by its dot product with the embedding table, so the top logit is the character just read at 100% of positions, at every scale. At scale 0.02 the margin is tiny and the loss stays near $\ln V$; at larger scales the model confidently "predicts" its own input, which is the wrong answer in a next-character task, so the loss is large. The fix is the initialization rule of lesson 15 (standard deviation 0.02), or an untied head.

</details>

### Scenario 2: The training loss is 0.006

After 150 steps a run shows a training loss of 0.006 and a team member suggests stopping training early because "it has converged". What is wrong with that conclusion?

<details>
<summary>Diagnostic</summary>

The loss is below what is possible. For this grammar the entropy floor is 0.1947 nats per character, so a training loss of 0.006 cannot come from understanding the grammar: the answer must be reaching the model another way. Check, in this order: (1) decode one input window and its target (Section 5's print) and confirm that the target is the input moved one character left; (2) run the causal leak test (change the last input character and require earlier logits to be identical); (3) compute the held-out loss on fresh text with the true next character as the target. In the lab's `shift=0` run, check (1) fails by construction, and check (3) gives 8.05 at step 150, worse than guessing.

</details>

### Scenario 3: It trains, but it fails on long prompts

A model trained with a 64-character window is used on a prompt of 65 characters and crashes with `IndexError: index out of range in self`. A second team says: "just pad the table with zeros". Is that a fix?

<details>
<summary>Diagnostic</summary>

The error comes from the learned position table, which has 64 rows. Adding rows (zeros or random) makes the error disappear but not the problem: positions 64 and beyond were never trained, so the model has no meaning for them, and the first 64 are the only ones whose vectors it has learned. The honest options are to crop the context to the last 64 characters as `generate` does here, to train with a longer window, or to switch to a position scheme that does not need a table (sinusoidal or rotary, lessons 10 and 11), and then measure quality at the longer lengths instead of assuming it. Reproduce the failure in one line: `model(torch.zeros(1, 65, dtype=torch.long))`.

</details>

---

## Key takeaways

- **What are the training targets for next-character prediction?** The input shifted by one position: position $i$ reads characters up to $i$ and must predict character $i+1$, giving $T$ examples from one forward pass of $T$ positions.
- **Which five checks does the lesson run before trusting a model?** Shapes, the parameter count against the formula (106,240 = 106,240), the initial loss against $\ln V$ (3.1711 against 3.1355), the causal leak test, and the held-out loss against a known floor.
- **How can a loss be compared with a lower bound?** When the data is generated by a known process: this grammar has entropy 0.1947 nats per character, and the trained model reached a held-out loss of 0.2179.
- **What does the lookup-table baseline teach?** On this grammar a count table over the previous 6 characters reaches the floor (0.1942 on 500 held-out sentences), so a neural model is judged against a simple baseline.
- **What does the unshifted-target run show?** A training loss of 0.006 (below the floor), a held-out loss of 8.05 and generated text that is only newlines: the model copied its input.
- **What does temperature do?** It divides the logits before the softmax: lower values concentrate on likely characters, so in the second run grammatical sentences went from 62.3% at 1.0 to 100% at 0.1, while the number of different sentences fell from 85 to 30.
- **Why does a loss close to the floor not mean good text?** Errors compound over a sentence: 0.023 nats per character above the floor still left 29% of sentences invalid in one run and 38% in another at temperature 1.0.

## Glossary: terms in one line

- **teacher forcing**: training with the true previous tokens as input at every position, in one parallel pass.
- **next-token target**: the input sequence shifted left by one position.
- **entropy floor**: the lowest cross-entropy any model can reach on data generated by a known random process.
- **temperature**: a divisor applied to the logits before the softmax; below 1 it sharpens the distribution.
- **tied head**: the output matrix is the transpose of the embedding table.
- **gradient clipping**: rescaling the gradient so its norm is at most a limit (1.0 here).
- **held-out loss**: the loss on text the model never trained on.
- **count table (n-gram model)**: a predictor that counts what followed each context of $k$ characters in the training text.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - the architecture implemented here.
- [Language Models are Unsupervised Multitask Learners (GPT-2)](https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf) - Pre-LN, the final normalization and the $1/\sqrt{N}$ residual initialization.
- [GLU Variants Improve Transformer (Shazeer, 2020)](https://arxiv.org/abs/2002.05202) - SwiGLU.
- [Root Mean Square Layer Normalization (Zhang and Sennrich, 2019)](https://arxiv.org/abs/1910.07467) - RMSNorm.
- [PyTorch documentation: `torch.nn.functional.scaled_dot_product_attention`](https://docs.pytorch.org/docs/2.16/generated/torch.nn.functional.scaled_dot_product_attention.html) - the fused attention call, with its `is_causal` argument.

---

## Next

Continue to **[18-capstone-project](../18-capstone-project/README.md)**.
