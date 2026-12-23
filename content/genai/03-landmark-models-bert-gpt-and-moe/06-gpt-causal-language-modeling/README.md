# GPT: Causal Language Modeling

> **Difficulty**: Intermediate | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Causal Language Modeling:**
> **Train every position at once, generate one token at a time.** A GPT-style model is trained to predict token $i+1$ from tokens $1..i$ and nothing else. The causal mask guarantees that row $i$ of the output never looks at a later token, so one forward pass over a text of $N$ tokens yields $N$ predictions that are all valid training examples. Generation cannot copy that trick: the token you want to condition on does not exist until the previous step has produced it.

---

After this lesson you can explain how a GPT model learns from raw text without labels, compute the loss and the perplexity of a sentence by hand, and say why training is one forward pass while generation takes one pass per new token. You will also check, on the real GPT-2 weights, that editing the last token changes nothing before it.

## 1. Visual Mental Models: One Objective, Two Loops

The objective is the one Radford et al. wrote down for GPT-1 ([the 2018 paper](https://cdn.openai.com/research-covers/language-unsupervised/language_understanding_paper.pdf), Equation 1): maximise $\sum_i \log P(u_i \mid u_{i-k}, \dots, u_{i-1}; \Theta)$, where $k$ is the context window. Maximising the log-probability of every token given the tokens before it is the same as minimising the average negative log-probability, which is the cross-entropy **loss** used in practice. No label is needed: the text is its own answer key.

**Training: all positions in one pass**

```mermaid
flowchart TD
    A["Text of N tokens"] --> B["One forward pass with the causal mask"]
    B --> C["N rows of scores over the vocabulary"]
    C --> D["Row i is scored against token i+1"]
    D --> E["Average loss over the N-1 rows"]
```

**Generation: one new token per pass**

```mermaid
flowchart TD
    P["Prompt"] --> F["Forward pass"]
    F --> L["Read the last row of scores"]
    L --> S["Pick a token"]
    S --> AP["Append it to the prompt"]
    AP --> F
```

Both loops use the same network. What differs is where the targets come from. In training they are already in the text, so every row has a target. In generation the target is the very thing being produced, so the loop is sequential.

This objective belongs to the **decoder-only** family of Transformers: the blocks of the foundations track (Lesson 06) with a causal mask on self-attention and no encoder. BERT, covered earlier in this track, makes the opposite choices. It sees both sides of a position, hides about 15% of the tokens, and is trained to fill them in, so only those 15% produce a loss ([the BERT paper](https://arxiv.org/abs/1810.04805), Section 3.1 and Appendix A.1). A causal LM gets a loss from every position except the last, which is one reason the objective makes efficient use of each training text.

---

## 2. Worked Example: Loss and Perplexity of One Sentence, by Hand

> [!NOTE]
> **A constructed example, not a real model.** The "model" below is a table of which word followed which in a 20-word toy text, with add-one smoothing. It is far too small to be useful. It is here so that every number in the loss can be read and checked. Section 3 repeats the idea with the real GPT-2.

Take the test sentence `the dog sat on the mat .` (7 words). It supplies 6 training examples: the prefix `the` has target `dog`, the prefix `the dog` has target `sat`, and so on. For each one the model gives a probability to the target, and the loss of that position is $-\ln p$. The program prints the six rows, the mean loss, and the perplexity $e^{\text{mean loss}}$, which can be read as "the model was as unsure as if it had to choose between that many equally likely words".

### Python (`causal_lm_by_hand.py`)

```python
import math
from collections import Counter, defaultdict

CORPUS = "the cat sat on the mat . the dog sat on the rug . the cat saw the dog .".split()
VOCAB = sorted(set(CORPUS))

# A toy "language model": counts of which word follows which, with add-one smoothing.
follows = defaultdict(Counter)
for a, b in zip(CORPUS, CORPUS[1:]):
    follows[a][b] += 1


def next_word_probs(prefix):
    """p(next word | prefix). This toy only looks at the last word of the prefix."""
    c = follows[prefix[-1]]
    total = sum(c.values()) + len(VOCAB)
    return {w: (c[w] + 1) / total for w in VOCAB}


test = "the dog sat on the mat .".split()
print(f"{'prefix':<26}{'target':<9}{'p(target)':>10}{'-log p':>9}")
losses = []
for i in range(len(test) - 1):          # every position except the last has a target
    prefix, target = test[: i + 1], test[i + 1]
    p = next_word_probs(prefix)[target]
    losses.append(-math.log(p))
    print(f"{' '.join(prefix):<26}{target:<9}{p:10.4f}{-math.log(p):9.4f}")

mean_loss = sum(losses) / len(losses)
print(f"\n{len(losses)} next-word predictions from one sentence")
print(f"mean loss  = {mean_loss:.4f} nats per word")
print(f"perplexity = exp(mean loss) = {math.exp(mean_loss):.3f}   (a vocabulary of {len(VOCAB)} words would give {len(VOCAB)} if the model were clueless)")

# Chain rule: the probability of the whole sentence is the product of the per-position probabilities.
prob = 1.0
for i in range(len(test) - 1):
    prob *= next_word_probs(test[: i + 1])[test[i + 1]]
print(f"P(rest of sentence | 'the') = {prob:.3e};  exp(-sum of losses) = {math.exp(-sum(losses)):.3e}")

# Generation is a different loop: each word must exist before the next prediction can be made.
words = ["the"]
for _ in range(7):
    probs = next_word_probs(words)
    words.append(max(probs, key=probs.get))      # greedy: take the most probable word
print("\ngreedy generation from 'the':", " ".join(words))
```

**Output:**

```text
prefix                    target    p(target)   -log p
the                       dog          0.2000   1.6094
the dog                   sat          0.1818   1.7047
the dog sat               on           0.2727   1.2993
the dog sat on            the          0.2727   1.2993
the dog sat on the        mat          0.1333   2.0149
the dog sat on the mat    .            0.2000   1.6094

6 next-word predictions from one sentence
mean loss  = 1.5895 nats per word
perplexity = exp(mean loss) = 4.901   (a vocabulary of 9 words would give 9 if the model were clueless)
P(rest of sentence | 'the') = 7.213e-05;  exp(-sum of losses) = 7.213e-05

greedy generation from 'the': the cat sat on the cat sat on
```

Three things to notice. First, six predictions came from one sentence, and each is a separate row in the table. Second, the probability of the whole continuation is the product of the six row probabilities, and the last line of the first block confirms that $e^{-\sum \text{losses}}$ equals that product (the chain rule, which is why a sum of per-row losses is the right thing to minimise). Third, the greedy generation at the bottom falls into the loop `the cat sat on the cat sat on`, because this toy only looks at the previous word. A real GPT reads the whole prefix, but a deterministic "take the most probable token" rule can still repeat itself; Lesson 16 of the tokens track covers the sampling methods that reduce that.

---

## 3. The Same Thing on Real GPT-2

The toy computed row $i$ with a function of the prefix. A Transformer computes **all** rows at once, and the causal mask is what makes that safe: row $i$ is only allowed to attend to positions up to $i$ (the foundations track showed the mask and a leak test on four words). The program below uses the real GPT-2 small weights. It needs `torch` and `transformers` (it ran with `torch` 2.16.0 on CPU and `transformers` 5.27.1), so it is a plain block, not a Run-button block.

```python
import torch
import torch.nn.functional as F
from transformers import AutoTokenizer, AutoModelForCausalLM

tok = AutoTokenizer.from_pretrained("gpt2")
model = AutoModelForCausalLM.from_pretrained("gpt2").eval()

text = "The cat sat on the mat and looked out the window"
ids = tok(text, return_tensors="pt")["input_ids"]
print("tokens:", [tok.decode(i) for i in ids[0]])
print("input_ids shape:", tuple(ids.shape))

with torch.no_grad():
    out = model(ids, labels=ids)
logits = out.logits
print("logits shape   :", tuple(logits.shape), " (one row of 50,257 scores per input token, from ONE forward call)")

# Row i predicts token i+1. Shift by one and take the loss of every position.
per_token = F.cross_entropy(logits[0, :-1], ids[0, 1:], reduction="none")
for i, l in enumerate(per_token):
    print(f"  after {tok.decode(ids[0, :i + 1])!r:<44} target {tok.decode(ids[0, i + 1])!r:<10} loss {l:6.3f}")
print(f"mean of the {len(per_token)} per-position losses: {per_token.mean():.4f}")
print(f"loss returned by the model with labels=ids : {out.loss:.4f}")

# The causality test on real weights: change the LAST token and compare the earlier rows.
changed = ids.clone()
changed[0, -1] = tok.encode(" dog")[0]
with torch.no_grad():
    logits2 = model(changed).logits
earlier = (logits[0, :-1] - logits2[0, :-1]).abs().max().item()
last = (logits[0, -1] - logits2[0, -1]).abs().max().item()
print(f"\nlargest change in rows 0..{ids.shape[1] - 2} after editing the last token: {earlier:.1e}")
print(f"largest change in the last row                                : {last:.3f}")
```

**Output:**

```text
tokens: ['The', ' cat', ' sat', ' on', ' the', ' mat', ' and', ' looked', ' out', ' the', ' window']
input_ids shape: (1, 11)
logits shape   : (1, 11, 50257)  (one row of 50,257 scores per input token, from ONE forward call)
  after 'The'                                        target ' cat'     loss  9.196
  after 'The cat'                                    target ' sat'     loss  7.259
  after 'The cat sat'                                target ' on'      loss  1.496
  after 'The cat sat on'                             target ' the'     loss  0.790
  after 'The cat sat on the'                         target ' mat'     loss  5.511
  after 'The cat sat on the mat'                     target ' and'     loss  1.898
  after 'The cat sat on the mat and'                 target ' looked'  loss  2.926
  after 'The cat sat on the mat and looked'          target ' out'     loss  3.576
  after 'The cat sat on the mat and looked out'      target ' the'     loss  1.428
  after 'The cat sat on the mat and looked out the'  target ' window'  loss  0.112
mean of the 10 per-position losses: 3.4192
loss returned by the model with labels=ids : 3.4192

largest change in rows 0..9 after editing the last token: 0.0e+00
largest change in the last row                                : 26.122
```

Reading the output:

- **One call, eleven rows.** The input has 11 tokens and the logits have shape `(1, 11, 50257)`. Ten of the rows have a target in the text; the last row would predict the token after "window", which the text does not contain, so it carries no loss.
- **The loss is the mean of the rows.** The ten per-position losses average to the same number the model reports when given `labels`. Inside the library the labels are shifted by one position, exactly as in the hand-made version.
- **Rows differ a lot.** After "The" the real next word " cat" costs 9.2 nats (a probability near 0.0001), after "...looked out the" the word " window" costs 0.11. A single sentence is a very noisy estimate of a model's quality; perplexity is normally measured over many thousands of tokens.
- **The mask holds on real weights.** Replacing the last token changed rows 0 to 9 by exactly 0.0 and the last row by 26.1. Row $i$ really is a function of tokens up to $i$.

---

## 4. Worked Example: Batching Prompts of Different Lengths

> [!NOTE]
> **A constructed scenario, not a reported incident.** It names no company and no cost. The numbers are from the program below, run on GPT-2 small.

**Setup (assumptions).** You serve a decoder-only model and want to answer two prompts in one batch: `The capital of France is` (5 tokens) and `Once` (1 token). A batch must be a rectangle, so the shorter prompt is padded to length 5. Then you read the scores at the last position of each row to get the next token, which is correct only if the last position of every row is a real token.

Padding on the **right** puts pad tokens at the end of the short prompt, so "the last position" is a pad token. Padding on the **left** puts the real tokens at the end of every row. Left padding is not enough on its own for a model with learned absolute positions such as GPT-2: the token `Once` now sits at position 4 instead of position 0, and the model has only ever seen it at the start of a text. The attention mask hides the pad tokens from attention, but it does not move the position. The fix is to number positions by counting real tokens only (`position_ids`). The `generate()` method does that for you; a hand-written loop must do it itself.

```python
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM

tok = AutoTokenizer.from_pretrained("gpt2")
tok.pad_token = tok.eos_token
model = AutoModelForCausalLM.from_pretrained("gpt2").eval()
prompts = ["The capital of France is", "Once"]            # 5 tokens and 1 token


def top1(logits):
    return [tok.decode(t) for t in logits.argmax(-1)]


alone = []
for p in prompts:
    ids = tok(p, return_tensors="pt")["input_ids"]
    with torch.no_grad():
        alone.append(top1(model(ids).logits[0, -1:])[0])
print("each prompt alone                       :", alone)

for side in ("right", "left"):
    tok.padding_side = side
    enc = tok(prompts, return_tensors="pt", padding=True)
    with torch.no_grad():
        plain = model(**enc).logits[:, -1]                       # last row of every sequence
    print(f"pad {side:<5}, read row -1                 :", top1(plain), " mask rows:", enc["attention_mask"].tolist())

tok.padding_side = "left"
enc = tok(prompts, return_tensors="pt", padding=True)
pos = (enc["attention_mask"].cumsum(-1) - 1).clamp(min=0)         # positions count real tokens only
with torch.no_grad():
    fixed = model(**enc, position_ids=pos).logits[:, -1]
print("pad left,  read row -1 + position_ids   :", top1(fixed), " position_ids:", pos.tolist())

with torch.no_grad():
    gen = model.generate(**enc, max_new_tokens=1, do_sample=False, pad_token_id=tok.eos_token_id)
print("pad left,  generate() (builds positions):", [tok.decode(g[-1]) for g in gen])
```

**Output:**

```text
each prompt alone                       : [' the', ' the']
pad right, read row -1                 : [' the', 'The']  mask rows: [[1, 1, 1, 1, 1], [1, 0, 0, 0, 0]]
pad left , read row -1                 : [' the', 'Once']  mask rows: [[1, 1, 1, 1, 1], [0, 0, 0, 0, 1]]
pad left,  read row -1 + position_ids   : [' the', ' the']  position_ids: [[0, 1, 2, 3, 4], [0, 0, 0, 0, 0]]
pad left,  generate() (builds positions): [' the', ' the']
```

Alone, both prompts give the top-1 token ` the`. Right padding gives `The` for the second prompt (the model's guess after a pad token, which has nothing to do with the prompt). Left padding with no position fix gives `Once` (a repeat of the only real token, read from the wrong position). Only left padding **plus** positions that skip the pads reproduces the unbatched answers. A test that compares a batched answer with an unbatched one catches all three mistakes, and costs a few lines.

---

## 5. Practical CLI Workflows

Two inspections that take a minute each and answer, from the real artifacts, "what is this model and where is its causal mask?". Both need only `curl` and Python.

### Workflow 1: read the config that defines the model

```bash
# 1. The numbers that define the model: read config.json, keep five keys
curl -s https://huggingface.co/gpt2/resolve/main/config.json | python -c "
import json, sys
c = json.load(sys.stdin)
for k in ('n_layer', 'n_head', 'n_embd', 'n_positions', 'vocab_size'):
    print(f'{k:12} {c[k]}')
print('tie_word_embeddings in the file:', 'tie_word_embeddings' in c)"
```

**Output:**

```text
n_layer      12
n_head       12
n_embd       768
n_positions  1024
vocab_size   50257
tie_word_embeddings in the file: False
```

Five numbers define GPT-2 small: 12 layers, 12 heads, width 768, 1,024 positions and a 50,257-entry vocabulary. The file does not contain a `tie_word_embeddings` key. That is not evidence that the output layer is untied: the libraries default to tying for this model, and the next workflow shows what the weight file itself says.

### Workflow 2: list the tensors of the weight file, then fetch one

A `.safetensors` file starts with 8 bytes that give the size of a JSON header, and the header lists each tensor's name, dtype, shape and byte range. Two small range requests are enough to list the whole model without downloading 548 MB, and a third can fetch a single tensor. The tensor fetched below is the mask.

```bash
# 2. Read the tensor list of the weight file without downloading it, then download ONE tensor: the stored causal mask
python - <<'PY'
import json, struct, subprocess

URL = "https://huggingface.co/gpt2/resolve/main/model.safetensors"


def get(a, b):
    return subprocess.run(["curl", "-sL", "-r", f"{a}-{b}", URL], capture_output=True).stdout


(n,) = struct.unpack("<Q", get(0, 7))
header = json.loads(get(8, 7 + n))
print("tensors in the file:", len(header) - 1)
for name in sorted(k for k in header if k.startswith("h.0.")):
    print(f"  {name:<24}{str(header[name]["shape"]):<17}{header[name]['dtype']}")
print("outside the blocks:", sorted((k, header[k]["shape"]) for k in header if not k.startswith("h.") and k != "__metadata__"))
print("a separate output matrix (lm_head) in the file:", any("lm_head" in k for k in header))

mask = header["h.0.attn.bias"]
lo, hi = mask["data_offsets"]
raw = get(8 + n + lo, 8 + n + hi - 1)
values = struct.unpack(f"<{len(raw) // 4}f", raw)
size = mask["shape"][-1]
rows = [values[i * size:(i + 1) * size] for i in range(size)]
ones = sum(1 for v in values if v == 1.0)
lower = all(rows[i][j] == (1.0 if j <= i else 0.0) for i in range(size) for j in range(size))
print(f"\nh.0.attn.bias: {size} x {size}, {ones:,} ones (a lower triangle has {size * (size + 1) // 2:,}), exactly lower-triangular: {lower}")
PY
```

**Output:**

```text
tensors in the file: 160
  h.0.attn.bias           [1, 1, 1024, 1024]F32
  h.0.attn.c_attn.bias    [2304]           F32
  h.0.attn.c_attn.weight  [768, 2304]      F32
  h.0.attn.c_proj.bias    [768]            F32
  h.0.attn.c_proj.weight  [768, 768]       F32
  h.0.ln_1.bias           [768]            F32
  h.0.ln_1.weight         [768]            F32
  h.0.ln_2.bias           [768]            F32
  h.0.ln_2.weight         [768]            F32
  h.0.mlp.c_fc.bias       [3072]           F32
  h.0.mlp.c_fc.weight     [768, 3072]      F32
  h.0.mlp.c_proj.bias     [768]            F32
  h.0.mlp.c_proj.weight   [3072, 768]      F32
outside the blocks: [('ln_f.bias', [768]), ('ln_f.weight', [768]), ('wpe.weight', [1024, 768]), ('wte.weight', [50257, 768])]
a separate output matrix (lm_head) in the file: False

h.0.attn.bias: 1024 x 1024, 524,800 ones (a lower triangle has 524,800), exactly lower-triangular: True
```

What the output shows:

- **160 tensors.** Twelve identical blocks, each with the 13 tensors listed (LayerNorm scale and shift twice, the fused attention projection, its output projection and the three MLP tensors with their biases), plus the token table `wte`, the position table `wpe` and the final LayerNorm `ln_f`.
- **No output matrix.** There is no `lm_head` tensor in the file. The output layer is the transposed `wte`, so the weights counted in the Going deeper section are all the weights there are.
- **The mask is stored.** Every block carries `attn.bias`, a 1,024 x 1,024 tensor. Downloaded and checked, it has 524,800 ones, exactly the 1,024 x 1,025 / 2 of a lower triangle, and every entry above the diagonal is 0. Row $i$ of the mask has ones in columns $0..i$: the "causal" in causal language model is, in this implementation, a stored 0/1 matrix. It is not a learned weight, which is why the counts in the next section leave it out, and it is why the context length is a property of the file: 1,024 is baked into the mask and the position table.

---

## Going deeper: counting GPT-2's parameters, and why the output layer is free

GPT-2 small has $d = 768$, 12 layers, a vocabulary of 50,257 and 1,024 positions (its `config.json`). One block has two LayerNorms ($2d$ numbers each), the fused query/key/value projection ($3d^2 + 3d$), the attention output projection ($d^2 + d$), and the MLP with a hidden width of $4d$ ($4d^2 + 4d$ up, $4d^2 + d$ down). That sums to $12d^2 + 13d$ per block. The program uses only the standard library, so it runs in the browser.

### Python (`gpt2_parameter_count.py`)

```python
# GPT-2 small, from its config.json: n_layer 12, n_embd 768, n_positions 1024, vocab 50257, MLP width 4 * 768
d, layers, positions, vocab = 768, 12, 1024, 50257

wte = vocab * d                       # token embedding (also used, transposed, as the output layer)
wpe = positions * d                   # learned position embedding
per_block = (
    2 * d                             # LayerNorm before attention: scale and shift
    + d * 3 * d + 3 * d               # fused query, key, value projection with biases
    + d * d + d                       # attention output projection
    + 2 * d                           # LayerNorm before the MLP
    + d * 4 * d + 4 * d               # MLP up projection
    + 4 * d * d + d                   # MLP down projection
)
final_norm = 2 * d
total = wte + wpe + layers * per_block + final_norm

print(f"token embedding  {wte:>12,}")
print(f"position table   {wpe:>12,}")
print(f"one block        {per_block:>12,}   (12 d^2 + 13 d = {12 * d * d + 13 * d:,})")
print(f"12 blocks        {layers * per_block:>12,}")
print(f"final LayerNorm  {final_norm:>12,}")
print(f"TOTAL            {total:>12,}")
print(f"if the output layer were a separate matrix: {total + wte:,}")
```

**Output:**

```text
token embedding    38,597,376
position table        786,432
one block           7,087,872   (12 d^2 + 13 d = 7,087,872)
12 blocks          85,054,464
final LayerNorm         1,536
TOTAL             124,439,808
if the output layer were a separate matrix: 163,037,184
```

The count, 124,439,808, is exactly the number PyTorch reports when the real model is loaded (lab step 3). Two details matter:

- **The output layer costs nothing extra.** GPT-2 reuses the token-embedding matrix, transposed, to turn the last hidden state into 50,257 scores. GPT-1 wrote this down as $P(u) = \text{softmax}(h_n W_e^T)$. A separate output matrix would add 38,597,376 parameters, which is what the last line prints (163,037,184).
- **The embedding is a big share of a small model.** 38.6 million of 124.4 million parameters (31%) are the token table. That share shrinks as models grow, because the blocks scale with $d^2$ and the embedding only with $d$. Lesson 07 compares the four GPT-2 sizes.

### The price of the loop

Training reads a text once. Generation, done naively, re-reads the whole text so far at every step. The program counts the positions the network must process in each case. "With reuse" means the keys and values of earlier positions are kept and only the new token is processed at each step (the key-value cache; Lesson 10 measures it on a real model).

### Python (`generation_cost.py`)

```python
# Positions the network has to process to generate g tokens after a prompt of p tokens
def without_reuse(p, g):
    """Every step re-reads the whole text so far: p, p+1, ..., p+g-1 positions."""
    return sum(p + t for t in range(g))


def with_reuse(p, g):
    """Read the prompt once, then one new position per step (keys and values of earlier positions are kept)."""
    return p + (g - 1)


def scoring(n):
    """Training or scoring a text that already exists: one pass over n positions."""
    return n


print(f"{'prompt':>7}{'new':>6}{'no reuse':>10}{'with reuse':>12}{'ratio':>8}   scoring the same text")
for p, g in [(20, 10), (20, 100), (20, 500), (1000, 500)]:
    a, b = without_reuse(p, g), with_reuse(p, g)
    print(f"{p:>7}{g:>6}{a:>10,}{b:>12,}{a / b:>8.1f}   {scoring(p + g):,} positions in one pass")
```

**Output:**

```text
 prompt   new  no reuse  with reuse   ratio   scoring the same text
     20    10       245          29     8.4   30 positions in one pass
     20   100     6,950         119    58.4   120 positions in one pass
     20   500   134,750         519   259.6   520 positions in one pass
   1000   500   624,750       1,499   416.8   1,500 positions in one pass
```

Generating 100 tokens after a 20-token prompt processes 6,950 positions if each step starts from scratch and 119 if earlier work is kept, a ratio of 58. The ratio grows with length, because the naive total is quadratic in the number of generated tokens and the other is linear. The last column is the training side of the same coin: a text of 120 positions is scored in one pass over 120 positions. This is why the training objective can afford every position of every text, and why serving a decoder is organised around reusing earlier work.

What this lesson did not cover: how the next token is **chosen** from the 50,257 scores (greedy, temperature, top-p; see Lesson 16 of the tokens track), and how the real speed difference looks in seconds (Lesson 10 of this track).

---

## Hands-on lab: loss, perplexity and the causal contract

**Goal.** By the end you will have computed a loss and a perplexity by hand, shown that editing the last word of a sentence changes only the last row, confirmed the same on GPT-2, and rebuilt GPT-2's parameter count from its config, and read the causal mask out of the real weight file.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Step 3 needs `torch` and `transformers` (`pip install torch transformers`; GPT-2 small is a 548 MB download). Step 4 needs `curl` and network access.

### Step 1: The six rows

Run the program of Section 2. The first block of output is the table you will compare against in the next step.

### Change one thing and predict

Replace the last word of the test sentence, `.`, with `cat` (so `test = "the dog sat on the mat cat".split()`). **Before you run it**, predict which of the six rows change.

<details>
<summary>Answer</summary>

Only the last row changes: its target is now `cat` instead of `.`. The prefix of every earlier row ends before the edited word, and the toy model reads nothing but the prefix, so the five earlier rows are identical.

```text
prefix                    target    p(target)   -log p
the                       dog          0.2000   1.6094
the dog                   sat          0.1818   1.7047
the dog sat               on           0.2727   1.2993
the dog sat on            the          0.2727   1.2993
the dog sat on the        mat          0.1333   2.0149
the dog sat on the mat    cat          0.1000   2.3026

6 next-word predictions from one sentence
mean loss  = 1.7050 nats per word
perplexity = exp(mean loss) = 5.502   (a vocabulary of 9 words would give 9 if the model were clueless)
P(rest of sentence | 'the') = 3.606e-05;  exp(-sum of losses) = 3.606e-05

greedy generation from 'the': the cat sat on the cat sat on
```

The last row went from 0.2000 (target `.`) to 0.1000 (target `cat`), so its loss rose from 1.6094 to 2.3026, and nothing else moved. The same property, row $i$ depends on tokens up to $i$ only, is what the causal mask enforces in a Transformer, and Section 3 measured it on real weights.
</details>

### Step 2: Perplexity is a per-token average

Using the six losses from Step 1, check by hand that $e^{\text{mean loss}}$ equals the printed perplexity, and find the single row that contributes most. Then explain in one sentence why a clueless model over this 9-word vocabulary would have a perplexity of exactly 9.

### Step 3: GPT-2

Run the programs of Sections 3 and 4 and the check below, which compares the parameter formula with the loaded model.

```python
from transformers import AutoModelForCausalLM

model = AutoModelForCausalLM.from_pretrained("gpt2")
print("parameters counted by PyTorch:", f"{sum(p.numel() for p in model.parameters()):,}")
print("output layer shares the embedding matrix:", model.lm_head.weight is model.transformer.wte.weight)
```

**Output:**

```text
parameters counted by PyTorch: 124,439,808
output layer shares the embedding matrix: True
```

The formula of the previous section and the library agree to the last parameter, and the second line shows that the output matrix and the embedding are the same tensor.

### Step 4: Read the mask out of the weight file

Run the second CLI workflow of Section 5. Find the line that says how many ones the stored mask has, and compute from the context length of 1,024 how many it should have if row $i$ has ones in columns $0..i$. Then predict how the number would change for a model with 2,048 positions.

### Stretch

GPT-2 medium has 24 layers, $d = 1024$, the same vocabulary and 1,024 positions. Change the first line of the parameter-count program and predict the total before you run it. Then do the same for $d = 1280$ with 36 layers and compare each total with the published size name. No solution is given.

### What you should have noticed

A causal language model gets its training signal from every position of every text, and it gets it in one pass because row $i$ is forbidden from seeing anything after position $i$. That prohibition is also what makes generation a loop: each token has to exist before the row that conditions on it can be read. The same prohibition has a practical side effect in serving, where a batch of prompts of different lengths must be padded on the left and given positions that skip the padding, or the batched answer differs from the single one.

---

## Operational Validation Checkpoints

Confirm your understanding of causal language modelling with these scenarios.

<details>
<summary><b>Checkpoint 1: Why does training take one forward pass over a text while generating the same text takes one pass per token?</b></summary>

**Targets exist in training and not in generation:** during training every target token $x_2, \dots, x_N$ is already in the text. Feeding $[x_1, \dots, x_{N-1}]$ through the causal mask lets row $i$ compute the scores for $x_{i+1}$ at the same time as every other row, with no leakage from later tokens. During generation $x_{t+1}$ is the output of row $t$, so rows cannot be computed in parallel. (A key-value cache makes each of those passes cheap by reusing the earlier rows; it does not remove the loop.)
</details>

<details>
<summary><b>Checkpoint 2: GPT-2 small has 124,439,808 parameters. Why not 163,037,184?</b></summary>

**Weight tying:** the output layer is the token-embedding matrix used transposed, so the 38,597,376 numbers are stored and counted once. The larger number is what you would get with a separate output matrix. When you read a parameter count from a model card, check whether the embedding and the output layer are tied.
</details>

<details>
<summary><b>Checkpoint 3: A batched request returns a different answer from the same request alone. What do you check first?</b></summary>

**Padding side and positions:** a decoder that reads the last row of each sequence needs real tokens in the last position, so pad on the left, pass the attention mask, and for models with absolute positions make the position ids count real tokens only. Then compare the batched and unbatched logits. In the run above, right padding, left padding without positions, and left padding with positions gave three different answers for the short prompt, and only the last matched the unbatched one.
</details>

---

## Key takeaways

- **What is the training objective of a GPT model?** Predict token $i+1$ from tokens $1..i$ for every position, which GPT-1's Equation 1 writes as maximising $\sum_i \log P(u_i \mid u_{i-k}, \dots, u_{i-1})$; the text supplies its own labels.
- **How many predictions does one forward pass give in training?** One per input token: GPT-2 returned logits of shape (1, 11, 50257) for an 11-token sentence, ten of which had a target in the text.
- **Why can training use all positions at once?** Because the causal mask makes row $i$ depend only on tokens up to $i$; editing the last token changed rows 0 to 9 by exactly 0.0 and the last row by 26.1.
- **What is perplexity?** The exponential of the mean per-token loss; the toy model's mean loss of 1.5895 nats gives 4.901, against 9 for a uniform guess over its 9-word vocabulary.
- **Why must generation be a loop?** Because the token that row $t$ predicts is the input of the next step and does not exist before the step is run.
- **How do you batch prompts of different lengths for a decoder?** Pad on the left, pass the attention mask, and for GPT-2 give positions that skip the pads; only that variant matched the unbatched top-1 tokens in the lab.
- **Why does GPT-2 small have 124,439,808 parameters and not 163 million?** Its output layer reuses the 38,597,376-number token embedding, so a separate matrix would add that amount.

## Glossary: terms in one line

- **causal language model**: a model trained to predict each token from the tokens before it, with later tokens hidden by a mask.
- **cross-entropy loss**: the average of $-\ln p$ over the target tokens, where $p$ is the probability the model gave to each true next token.
- **perplexity**: $e^{\text{mean loss}}$, the effective number of equally likely choices the model was torn between per token.
- **teacher forcing**: training with the true previous tokens as input at every position instead of the model's own guesses.
- **autoregressive generation**: producing text one token at a time, feeding each chosen token back in as input.
- **weight tying**: using one matrix as both the input embedding and (transposed) the output layer.
- **left padding**: adding pad tokens before the real tokens so that the last position of every row in a batch is a real token.

---

## Further Reading & Sources

- [Improving Language Understanding by Generative Pre-Training (Radford et al., 2018)](https://cdn.openai.com/research-covers/language-unsupervised/language_understanding_paper.pdf) - the GPT-1 paper: Equation 1 (the objective), Equation 2 (the model, with tied embeddings), Section 4.1 (12 layers, 768 dimensions, 512-token sequences).
- [BERT: Pre-training of Deep Bidirectional Transformers (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - the masked-language-model contrast: 15% of the tokens are chosen for prediction.
- [What Language Model Architecture and Pretraining Objective Work Best for Zero-Shot Generalization? (Wang et al., 2022)](https://arxiv.org/abs/2204.05832) - Section 2 describes the full language modeling objective, where all tokens in a sequence can generate a loss signal in parallel.
- [GPT-2 `config.json` on the Hugging Face Hub](https://huggingface.co/gpt2/blob/main/config.json) - the layer, width, vocabulary and position numbers used in the parameter count.

---

## Next

Continue to **[07-gpt-1-and-gpt-2](../07-gpt-1-and-gpt-2/README.md)** to see how the same recipe was run at four sizes and what the zero-shot claim of GPT-2 actually showed.
