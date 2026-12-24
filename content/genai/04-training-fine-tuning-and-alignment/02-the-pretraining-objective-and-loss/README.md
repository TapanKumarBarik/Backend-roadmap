# The Pretraining Objective and Loss

> **Difficulty**: Intermediate | **Estimated Time**: 55m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the Pretraining Loss:**
> **The loss is the average of minus the log of the probability the model gave to the token that actually came next, and nothing else.** A model that knows nothing scores $\ln V$ (10.825 nats for GPT-2's 50,257 tokens), every extra bit of useful context pushes the number down, and a loss that falls too fast or too far is usually a bug, not a success: a mask that lets position $i$ see token $i+1$, or a missing label shift, took a tiny model to a training loss of 0.002 while its honest loss was 9.9, worse than guessing.

---

After this lesson you can compute the next-token loss and the perplexity of a sentence by hand and from logits, say why it starts at $\ln V$ and what a sensible value looks like, convert a loss in nats per token into bits per byte so that models with different tokenizers can be compared, explain which two lines of a training loop turn the loss into a leak when they are wrong and how to test for each, and read the published optimiser settings of GPT-3 and Llama 3. Every number below comes from a program you can run, from the GPT-3 and Llama 3 papers, or from GPT-2 and Qwen2.5 run on this machine.

## 1. The question this lesson answers

Lesson 00 said pretraining minimises "the next-token loss" and Lesson 01 described the tokens. What exactly is minimised? A training log prints one number per step. What does a value of 3.3 mean, how do you know whether it is good, why do two models with different tokenizers have losses you cannot compare, and what would the number look like if the training code were wrong in a way that never crashes?

---

## 2. Visual Mental Models: Shift, Mask, Score

### One forward pass makes $T - 1$ training examples

```mermaid
flowchart TD
    A["Tokens x0 x1 x2 x3 x4"] -- "inputs: drop the last" --> B["x0 x1 x2 x3"]
    A -- "targets: drop the first" --> C["x1 x2 x3 x4"]
    B -- "causal Transformer, mask on" --> D["Logits: 4 rows, V columns"]
    D -- "softmax, then -log p of the target" --> E["4 losses, averaged"]
    C --> E
```

A causal model reads the whole sequence at once, but position $i$ may only look at positions $0$ to $i$ (the lower-triangular mask of Track 02). Its output at position $i$ is a probability distribution over the $V$ possible next tokens. Position $i$ is scored against token $i + 1$. A sequence of $T$ tokens therefore yields $T - 1$ scored predictions from one pass, which is why pretraining is so data-efficient per forward pass.

The loss is

$$\mathcal{L} = -\frac{1}{N}\sum_{i} \log p_\theta\!\left(x_{i+1} \mid x_{\le i}\right), \qquad \text{perplexity} = e^{\mathcal{L}}, \qquad \text{bits per token} = \frac{\mathcal{L}}{\ln 2}$$

where $N$ is the number of scored positions. Perplexity is the geometric mean of $1/p$: a perplexity of 7 means the model was, on average, as uncertain as a fair choice among 7 equally likely tokens.

### Two ways to break it that never crash

```mermaid
flowchart TD
    OK["A: mask on, labels shifted"] -- "train 1.875, honest 2.175" --> G["a real model"]
    M["B: mask off, labels shifted"] -- "train 0.047, honest 7.213" --> L["leaks the NEXT token through attention"]
    S["C: mask on, labels NOT shifted"] -- "train 0.002, honest 9.886" --> I["learns to copy the CURRENT token"]
```

Both bugs make the training loss fall fast and far. Bug B lets position $i$ read token $i + 1$ through attention. Bug C asks the model to predict the token it was just given, which a network learns to copy in a few dozen steps. In both cases the *honest* loss, measured the correct way (mask on, targets shifted), is bad. Section 5 trains a small model all three ways, and the numbers in the diagram are the results.

---

## 3. Worked Example: Three Predictions by Hand

> [!NOTE]
> **A constructed scenario, not a real incident.** The three probabilities are invented to make the arithmetic visible; nothing is claimed about any real model.

**Setup.** A model reads "the cat sat on" and is scored on three positions. The probability it gave to the true next token was 0.20 for "cat" after "the", 0.05 for "sat" after "cat", and 0.30 for "on" after "sat". (It was surprised by "sat", which it thought unlikely.)

**The loss.** Each position costs $-\ln p$: $-\ln 0.20 = 1.609$, $-\ln 0.05 = 2.996$ and $-\ln 0.30 = 1.204$ nats. The mean is $5.809 / 3 = 1.936$ nats per token. The perplexity is $e^{1.936} = 6.93$, which is also the geometric mean of $1/0.20$, $1/0.05$ and $1/0.30$. In bits it is $1.936 / \ln 2 = 2.794$ bits per token.

Notice what dominated: the single surprising token cost 2.996, more than the other two together. The mean of $-\ln p$ is dominated by the tokens the model found hard, which is why training curves are noisy when a batch contains a few unusual passages.

**The reference points.** A model that spreads its probability uniformly over $V$ tokens gives each token $p = 1/V$, so its loss is exactly $\ln V$ and its perplexity is exactly $V$: 5.545 nats for a 256-symbol byte vocabulary, 10.825 for GPT-2's 50,257 tokens and 11.762 for Llama 3's 128,256. A freshly initialised network should start close to $\ln V$ (with small initial weights its outputs are nearly uniform), so *the loss at step 0 is a free test*: if it starts far below $\ln V$, information is leaking; if it starts far above, the output scale is wrong.

**What goes wrong, and the fix.** The flaw is trusting a falling curve. The checks that do not catch a leak: "the loss is going down", and shape and dtype checks. The checks that do: (1) the step-0 loss against $\ln V$; (2) a *prefix test*: change a later token and require that every earlier logit is bit-identical, which fails for bug B at once; (3) an honest evaluation that generates text or scores held-out text with the correct mask and shift, which exposes bug C. Section 4 runs the arithmetic above in code and Section 5 runs the three tests.

---

## 4. Runnable Python Example: The Loss, a Context Ladder and a Leak

Both programs use only the standard library, so the Run button works. Outputs were pasted from runs.

### Program 1: the loss by hand and why it uses log-sum-exp (`ce_basics.py`)

```python
import math

# 1. The loss by hand: three next-token predictions and the probability the model gave the true token each time
probs = {"the -> cat": 0.20, "cat -> sat": 0.05, "sat -> on": 0.30}
nll = [-math.log(p) for p in probs.values()]
loss = sum(nll) / len(nll)
print("per-position loss (nats):", [round(x, 3) for x in nll])
print(f"mean loss {loss:.3f} nats, perplexity {math.exp(loss):.2f}, bits per token {loss / math.log(2):.3f}")
geo = math.prod(1 / p for p in probs.values()) ** (1 / len(probs))
print(f"perplexity is also the geometric mean of 1/p: {geo:.2f}")

# 2. A model that knows nothing: uniform over V tokens
for V in (256, 50_257, 128_256):
    print(f"uniform over V={V:>7,}: loss ln V = {math.log(V):.3f} nats, perplexity = {math.exp(math.log(V)):,.0f}")

# 3. Why the loss is computed with log-sum-exp
def naive_logprob(logits, i):
    return math.log(math.exp(logits[i]) / sum(math.exp(v) for v in logits))
def stable_logprob(logits, i):
    m = max(logits)
    return (logits[i] - m) - math.log(sum(math.exp(v - m) for v in logits))
big = [1000.0, 1001.0, 999.0]
try:
    print("naive :", naive_logprob(big, 1))
except OverflowError as e:
    print("naive : OverflowError:", e)
print("stable:", round(stable_logprob(big, 1), 4))

# 4. Shifting: a sequence of T tokens gives T-1 training pairs
tokens = ["The", "quick", "brown", "fox", "jumps"]
for i in range(len(tokens) - 1):
    print(f"context {tokens[:i + 1]!s:<42} -> target {tokens[i + 1]!r}")
```

**Output:**

```text
per-position loss (nats): [1.609, 2.996, 1.204]
mean loss 1.936 nats, perplexity 6.93, bits per token 2.794
perplexity is also the geometric mean of 1/p: 6.93
uniform over V=    256: loss ln V = 5.545 nats, perplexity = 256
uniform over V= 50,257: loss ln V = 10.825 nats, perplexity = 50,257
uniform over V=128,256: loss ln V = 11.762 nats, perplexity = 128,256
naive : OverflowError: math range error
stable: -0.4076
context ['The']                                    -> target 'quick'
context ['The', 'quick']                           -> target 'brown'
context ['The', 'quick', 'brown']                  -> target 'fox'
context ['The', 'quick', 'brown', 'fox']           -> target 'jumps'
```

The first three lines reproduce the worked example. The uniform lines give the reference values. The naive formula fails: `exp(1000)` overflows a 64-bit float, so a softmax written as `exp(x_i) / sum(exp(x_j))` breaks for logits of the size trained models produce. The standard fix subtracts the largest logit, which does not change the probabilities and keeps every exponent at or below zero; deep-learning libraries compute the loss this way in a fused `log_softmax`. The last block shows the shift: five tokens give four (context, target) pairs.

### Program 2: more context, lower loss, and a "model" that peeks (`ngram_lm.py`)

The model here is a character n-gram trained by counting, on a synthetic corpus built from a small template grammar, so every number can be reproduced. It is evaluated on text it did not train on. Context length is the only thing that changes between rows. The last row is a fake model that has been told the answer and puts 99% of its probability on the true next character.

```python
import math, random
from collections import Counter

# A small synthetic corpus from a template grammar (so every number below can be reproduced)
rnd = random.Random(0)
SUBJ = ["the model", "the engineer", "a small team", "the cluster", "our tokenizer", "the optimizer"]
VERB = ["reads", "writes", "checks", "splits", "loads", "scores"]
OBJ = ["the text", "every batch", "a long document", "the next token", "the data shard", "each sentence"]
TAIL = ["before lunch", "twice a day", "without warning", "on the first try", "in under a second", "at every step"]
text = " ".join(f"{rnd.choice(SUBJ)} {rnd.choice(VERB)} {rnd.choice(OBJ)} {rnd.choice(TAIL)}." for _ in range(400))
cut = int(0.8 * len(text)); train, test = text[:cut], text[cut:]
chars = sorted(set(text)); V = len(chars)
print(f"{len(text):,} characters, vocabulary {V}; train {len(train):,}, test {len(test):,}")

def fit(order, k=0.1):
    """Character model with `order` characters of context; add-k smoothing."""
    ctx_counts, pair_counts = Counter(), Counter()
    for i in range(order, len(train)):
        c = train[i - order:i]
        ctx_counts[c] += 1; pair_counts[(c, train[i])] += 1
    def logp(c, ch):
        return math.log((pair_counts[(c, ch)] + k) / (ctx_counts[c] + k * V))
    return logp

def test_loss(order, logp):
    nll = [-logp(test[i - order:i], test[i]) for i in range(order, len(test))]
    return sum(nll) / len(nll)

print(f"{'model':<34}{'nats/char':>10}{'perplexity':>12}{'bits/char':>11}")
rows = [("uniform over the vocabulary", math.log(V))]
for order in (0, 1, 2, 4, 8):
    rows.append((f"{order} characters of context", test_loss(order, fit(order))))
for name, loss in rows:
    print(f"{name:<34}{loss:>10.3f}{math.exp(loss):>12.2f}{loss / math.log(2):>11.3f}")

# A "model" that is told the answer: it puts 99% of its probability on the true next character.
leak = -math.log(0.99 + 0.01 / V)
print(f"{'a model that sees the answer':<34}{leak:>10.3f}{math.exp(leak):>12.2f}{leak / math.log(2):>11.3f}   <- looks perfect, learns nothing")
```

**Output:**

```text
19,507 characters, vocabulary 26; train 15,605, test 3,902
model                              nats/char  perplexity  bits/char
uniform over the vocabulary            3.258       26.00      4.700
0 characters of context                2.835       17.02      4.089
1 characters of context                1.774        5.89      2.559
2 characters of context                0.744        2.10      1.073
4 characters of context                0.245        1.28      0.353
8 characters of context                0.258        1.29      0.372
a model that sees the answer           0.010        1.01      0.014   <- looks perfect, learns nothing
```

With no context at all (a unigram model) the loss is 2.835 nats against the uniform 3.258. One character of context takes it to 1.774, two to 0.744 and four to 0.245; going to eight characters does not help (0.258), because the counts for rare eight-character contexts are too sparse on a 15,605-character training set. That is a small version of what every language model does: loss falls as the model uses more context, then a limit (data or capacity) appears. The corpus is synthetic and very regular, so these loss values are far lower than real text would give; the *shape* is the point. The final row is the trap: 0.010 nats per character looks better than any honest model on this corpus, and it learned nothing.

---

## 5. Practical CLI Workflows: Losses of Real Models, and Three Training Loops

These programs ran on this machine on 2026-12-24 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1. They need those libraries, so they are plain blocks.

### Step 1: real losses, in nats per token and bits per byte

The program scores two texts with GPT-2 (124M parameters) and Qwen2.5-0.5B: the Zen of Python (PEP 20, 856 characters, a famous text that appears all over the web) and a paragraph I wrote for this lesson (606 characters, unlikely to be in any training set). A start token is prepended, so every token of the text is scored. Because the two models have different tokenizers, nats per token cannot be compared, so the program also reports bits per byte: total nats divided by (bytes of text times $\ln 2$). It then prints GPT-2's loss by position, scores a randomly initialised GPT-2, and repeats the "coherent against scrambled" test.

```python
import math, random, io, contextlib, sys, torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM, GPT2Config, GPT2LMHeadModel
torch.set_num_threads(2)
with contextlib.redirect_stdout(io.StringIO()):
    import this
ZEN = "".join(this.d.get(c, c) for c in this.s)                 # PEP 20, 857 characters
FRESH = ("Counting tokens is the first job of any training run. A team decides how many sequences fit in one batch, "
         "multiplies by the sequence length and then asks how many batches the budget allows. Every one of those numbers "
         "is chosen by hand, and each interacts with the others: a larger batch makes each step slower but the gradient "
         "less noisy, while a longer context makes each sequence more expensive without adding any new documents. "
         "Most of the arithmetic is simple multiplication, yet a mistake of a factor of two at this stage can hide for weeks, "
         "because nothing crashes and the loss curve still goes down.")
print("torch", torch.__version__, "transformers", transformers.__version__, "| text:", len(ZEN), "characters,", len(ZEN.encode()), "bytes")

def token_losses(model, tok, text, bos_id):
    ids = tok(text, return_tensors="pt", add_special_tokens=False)["input_ids"]
    ids = torch.cat([torch.tensor([[bos_id]]), ids], dim=1)       # a start token, so every text token is predicted
    with torch.no_grad():
        logits = model(ids).logits[0, :-1].float()
    nll = torch.nn.functional.cross_entropy(logits, ids[0, 1:], reduction="none")
    return ids.shape[1] - 1, nll

print(f"fresh paragraph: {len(FRESH)} characters")
print(f"\n{'model':<22}{'text':>6}{'tokens':>7}{'nats/token':>12}{'perplexity':>12}{'bits/byte':>11}")
saved = {}
for name in ("gpt2", "Qwen/Qwen2.5-0.5B"):
    tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name).eval()
    bos = tok.convert_tokens_to_ids("<|endoftext|>")
    for label, txt in (("Zen", ZEN), ("fresh", FRESH)):
        n, nll = token_losses(model, tok, txt, bos)
        total = nll.sum().item()
        print(f"{name:<22}{label:>6}{n:>7}{total / n:>12.3f}{math.exp(total / n):>12.2f}{total / (len(txt.encode()) * math.log(2)):>11.3f}")
        if label == "Zen": saved[name] = (n, nll)

n, nll = saved["gpt2"]
print("\nGPT-2 loss by position in the text (mean nats/token):")
for lo, hi in [(0, 1), (1, 5), (5, 17), (17, 65), (65, n)]:
    print(f"  tokens {lo + 1:>3}-{hi:<3} {nll[lo:hi].mean().item():6.3f}")

tok = AutoTokenizer.from_pretrained("gpt2")
torch.manual_seed(0)
fresh = GPT2LMHeadModel(GPT2Config()).eval()
n2, nll2 = token_losses(fresh, tok, ZEN, tok.eos_token_id)
print(f"\nrandom-init GPT-2: mean loss {nll2.mean().item():.3f} nats/token; ln(50257) = {math.log(50257):.3f}")

good = "The quick brown fox jumps over the lazy dog near the river bank."
words = good.rstrip(".").split(); random.seed(0); random.shuffle(words); bad = " ".join(words) + "."
model = AutoModelForCausalLM.from_pretrained("gpt2").eval()
for label, s in (("coherent", good), ("scrambled", bad)):
    n3, l3 = token_losses(model, tok, s, tok.eos_token_id)
    print(f"{label:>9}: {n3} tokens, mean loss {l3.mean().item():.3f}, perplexity {math.exp(l3.mean().item()):.1f}   {s!r}")
```

**Output:**

```text
torch 2.16.0+cpu transformers 5.27.1 | text: 856 characters, 856 bytes
fresh paragraph: 606 characters

model                   text tokens  nats/token  perplexity  bits/byte
gpt2                     Zen    206       3.288       26.78      1.141
gpt2                   fresh    119       4.284       72.53      1.214
Qwen/Qwen2.5-0.5B        Zen    181       0.175        1.19      0.053
Qwen/Qwen2.5-0.5B      fresh    119       3.797       44.56      1.076

GPT-2 loss by position in the text (mean nats/token):
  tokens   1-1    3.278
  tokens   2-5    6.637
  tokens   6-17   3.414
  tokens  18-65   3.402
  tokens  66-206  3.143

random-init GPT-2: mean loss 10.916 nats/token; ln(50257) = 10.825
 coherent: 14 tokens, mean loss 4.509, perplexity 90.8   'The quick brown fox jumps over the lazy dog near the river bank.'
scrambled: 14 tokens, mean loss 8.569, perplexity 5266.1   'quick the near over river brown fox lazy dog jumps The bank the.'
```

Reading the table. **Tokenizers.** Both models scored 119 tokens on the fresh paragraph, a coincidence, but their per-token losses (4.284 for GPT-2, 3.797 for Qwen) are not comparable in general, because their vocabularies cut the text differently. **Bits per byte** is the comparable figure: on the fresh paragraph Qwen2.5-0.5B scores 1.076 and GPT-2 1.214, so the newer model is about 11% better on this text, from one 606-character sample, which is far too small to rank models by. **A famous text.** On the Zen of Python, GPT-2 scores 1.141 bits per byte, about the same as on the fresh paragraph, while Qwen scores 0.053, twenty times lower, with a perplexity of 1.19: it predicts almost every token. The most likely explanation is that Qwen has seen this text many times (it is quoted all over the web), but this lesson did not test what is in Qwen's training data, so treat that as a reading and not a finding. **Position.** GPT-2's loss is 3.278 on the first token, 6.637 on tokens 2 to 5, and then 3.4 and 3.1 later. **Random weights.** A randomly initialised GPT-2 scored 10.916 nats per token against $\ln 50{,}257 = 10.825$, 0.8% above, which is the step-0 check. **Coherent against scrambled.** The same 14 tokens score a loss of 4.509 (perplexity 90.8) in order and 8.569 (perplexity 5,266.1) shuffled; the numbers differ from the older version of this lesson (4.71 and 8.61) because a start token is now prepended, so the first word is scored too.

### Step 2: three training loops, one honest evaluation

The program trains a 2-layer, 64-wide character-level Transformer (119,414 parameters) for 400 steps on 400,000 characters of Python's own documentation text (`pydoc_data.topics`), with batches of 32 sequences of 64 characters. The only differences between the three runs are the `is_causal` flag of attention and whether the labels are shifted. Every run is then evaluated the honest way (mask on, labels shifted) on held-out text. The seed is fixed, and this is one run per variant on one machine.

```python
import math, sys, torch, torch.nn as nn, torch.nn.functional as F
import pydoc_data.topics

torch.manual_seed(0)
torch.set_num_threads(2)
text = "\n".join(pydoc_data.topics.topics[k] for k in sorted(pydoc_data.topics.topics))[:400_000]
chars = sorted(set(text)); V = len(chars); stoi = {c: i for i, c in enumerate(chars)}
data = torch.tensor([stoi[c] for c in text])
split = int(0.9 * len(data)); train, val = data[:split], data[split:]
print(f"python {sys.version.split()[0]}, torch {torch.__version__}: {len(text):,} characters, vocabulary {V}, ln(V) = {math.log(V):.3f}")

T, D, H, L, B = 64, 64, 4, 2, 32
class Block(nn.Module):
    def __init__(s, causal):
        super().__init__(); s.causal = causal
        s.ln1, s.ln2 = nn.LayerNorm(D), nn.LayerNorm(D)
        s.qkv, s.proj = nn.Linear(D, 3 * D), nn.Linear(D, D)
        s.mlp = nn.Sequential(nn.Linear(D, 4 * D), nn.GELU(), nn.Linear(4 * D, D))
    def forward(s, x):
        b, t, _ = x.shape
        q, k, v = s.qkv(s.ln1(x)).view(b, t, 3, H, D // H).permute(2, 0, 3, 1, 4)
        a = F.scaled_dot_product_attention(q, k, v, is_causal=s.causal)       # the one flag that matters
        x = x + s.proj(a.transpose(1, 2).reshape(b, t, D))
        return x + s.mlp(s.ln2(x))
class TinyLM(nn.Module):
    def __init__(s, causal):
        super().__init__()
        s.tok, s.pos = nn.Embedding(V, D), nn.Embedding(T, D)
        s.blocks = nn.Sequential(*[Block(causal) for _ in range(L)])
        s.ln, s.head = nn.LayerNorm(D), nn.Linear(D, V)
    def forward(s, ids):
        x = s.tok(ids) + s.pos(torch.arange(ids.shape[1]))
        return s.head(s.ln(s.blocks(x)))

def batch(src, shift=True):
    ix = torch.randint(len(src) - T - 1, (B,))
    x = torch.stack([src[i:i + T] for i in ix])
    y = torch.stack([src[i + 1:i + T + 1] for i in ix]) if shift else x      # shift=False is the "forgot the shift" bug
    return x, y

@torch.no_grad()
def honest_val_loss(model, n=20):
    """Validation loss measured the only way that matters: causal mask on, labels = next character."""
    for blk in model.blocks: blk.causal = True
    torch.manual_seed(123)
    tot = 0.0
    for _ in range(n):
        x, y = batch(val)
        tot += F.cross_entropy(model(x).reshape(-1, V), y.reshape(-1)).item()
    return tot / n

def run(name, causal, shift, steps=400):
    torch.manual_seed(0)
    model = TinyLM(causal); opt = torch.optim.AdamW(model.parameters(), lr=3e-3)
    log = []
    for step in range(steps + 1):
        x, y = batch(train, shift)
        loss = F.cross_entropy(model(x).reshape(-1, V), y.reshape(-1))
        if step in (0, 50, 100, 200, 400): log.append(f"{loss.item():.3f}")
        opt.zero_grad(); loss.backward(); opt.step()
    print(f"{name:<34} train loss at steps 0/50/100/200/400: {' / '.join(log)}   honest validation loss: {honest_val_loss(model):.3f}")

run("A: causal mask, shifted labels", True, True)
run("B: NO causal mask, shifted labels", False, True)
run("C: causal mask, labels NOT shifted", True, False)
```

**Output:**

```text
python 3.13.14, torch 2.16.0+cpu: 400,000 characters, vocabulary 118, ln(V) = 4.771
A: causal mask, shifted labels     train loss at steps 0/50/100/200/400: 4.949 / 2.829 / 2.479 / 2.308 / 1.875   honest validation loss: 2.175
B: NO causal mask, shifted labels  train loss at steps 0/50/100/200/400: 4.949 / 2.800 / 2.414 / 0.107 / 0.047   honest validation loss: 7.213
C: causal mask, labels NOT shifted train loss at steps 0/50/100/200/400: 5.047 / 0.142 / 0.021 / 0.004 / 0.002   honest validation loss: 9.886
```

Run A is the correct loop: the loss starts at 4.949 (the uniform value is $\ln 118 = 4.771$, so the start is about 4% above it) and falls to 1.875, and its honest validation loss, 2.175, is close to the training value. Run B has no causal mask: its training loss drops to 0.107 by step 200 and 0.047 by step 400, and its honest validation loss is 7.213, far worse than the uniform 4.771, because the model learned to read the next character and has nothing to read at evaluation time when the mask is on. Run C shifts nothing: the model is asked to output the character it was just given, which it learns by step 50 (0.142) and gets to 0.002, and its honest loss is 9.886, more than twice the uniform value. In both buggy runs the training curve looks like a triumph.

### Step 3: the library's loss, the ignore index and the prefix test

Two short checks belong in any training repository's tests. The first confirms that what the library calls "the loss" is the formula above: Hugging Face's `labels=input_ids` shifts the labels inside the model, and a label of -100 removes a position from the mean. The second is the prefix test on a pretrained GPT-2.

```python
import torch, torch.nn.functional as F, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_num_threads(2)
print("torch", torch.__version__, "transformers", transformers.__version__)
tok = AutoTokenizer.from_pretrained("gpt2"); model = AutoModelForCausalLM.from_pretrained("gpt2").eval()
ids = tok("The quick brown fox jumps over the lazy dog near the river bank.", return_tensors="pt")["input_ids"]
with torch.no_grad():
    out = model(ids, labels=ids)                         # the library shifts the labels inside
    logits = model(ids).logits
manual = F.cross_entropy(logits[0, :-1], ids[0, 1:])    # position i scored on token i+1
unshifted = F.cross_entropy(logits[0], ids[0])           # the "forgot the shift" mistake, on a trained model
print(f"library loss {out.loss.item():.4f}   by hand {manual.item():.4f}   without the shift {unshifted.item():.4f}")

masked = ids.clone(); masked[0, :5] = -100              # ignore the first five targets, as a padding or prompt mask would
with torch.no_grad():
    ml = model(ids, labels=masked).loss.item()
by_hand = F.cross_entropy(logits[0, :-1], ids[0, 1:], reduction="none")[4:].mean().item()
print(f"loss with the first 5 labels = -100: {ml:.4f}   mean over the remaining {ids.shape[1] - 5} positions: {by_hand:.4f}")

# the prefix test: change the LAST token and compare every earlier logit
changed = ids.clone(); changed[0, -1] = tok.encode(" zebra")[0]
with torch.no_grad():
    other = model(changed).logits
print("GPT-2 (causal): largest change in logits at positions before the last =", (logits[0, :-1] - other[0, :-1]).abs().max().item())
print("GPT-2 (causal): change at the last position =", round((logits[0, -1] - other[0, -1]).abs().max().item(), 3))
```

**Output:**

```text
torch 2.16.0+cpu transformers 5.27.1
library loss 4.7145   by hand 4.7145   without the shift 8.0519
loss with the first 5 labels = -100: 3.6171   mean over the remaining 9 positions: 3.6171
GPT-2 (causal): largest change in logits at positions before the last = 0.0
GPT-2 (causal): change at the last position = 65.249
```

The library's 4.7145 equals the by-hand mean over the 13 shifted pairs, and omitting the shift on this *trained* model gives 8.0519, which is what run C's honest loss looks like at small scale: the model is scored on predicting the token it was given. Setting the first five labels to -100 removed four predictions (the target of the first position is never scored anyway) and the mean over the remaining 9 matched the library's 3.6171. In the prefix test, changing the last token to " zebra" changed the logits at the last position by up to 65.249, and changed every earlier logit by exactly 0.0.

The same test on an untrained layer shows what a broken mask looks like, with no training involved. It builds one attention layer twice, with `is_causal=True` and `False`, and changes only the last input token.

```python
import torch, torch.nn as nn, torch.nn.functional as F
torch.manual_seed(0); torch.set_num_threads(2)
V, D, H, T = 118, 64, 4, 16

class Attn(nn.Module):
    def __init__(s, causal):
        super().__init__(); s.causal = causal; s.qkv = nn.Linear(D, 3 * D); s.proj = nn.Linear(D, D)
    def forward(s, x):
        b, t, _ = x.shape
        q, k, v = s.qkv(x).view(b, t, 3, H, D // H).permute(2, 0, 3, 1, 4)
        a = F.scaled_dot_product_attention(q, k, v, is_causal=s.causal)
        return s.proj(a.transpose(1, 2).reshape(b, t, D))

emb = nn.Embedding(V, D)
x = torch.randint(V, (1, T)); y = x.clone(); y[0, -1] = (x[0, -1] + 1) % V      # same prefix, different LAST token
for causal in (True, False):
    layer = Attn(causal)
    with torch.no_grad():
        a, b = layer(emb(x)), layer(emb(y))
    early = (a[0, :-1] - b[0, :-1]).abs().max().item()
    print(f"is_causal={causal!s:<5}  largest change at positions before the last: {early:.6f}   "
          f"-> {'PASS' if early == 0.0 else 'FAIL: the future leaks into the past'}")
```

**Output:**

```text
is_causal=True   largest change at positions before the last: 0.000000   -> PASS
is_causal=False  largest change at positions before the last: 0.083887   -> FAIL: the future leaks into the past
```

With the mask the change before the last position is exactly zero. Without it the earlier outputs move by up to 0.083887 for this random layer, and a test asserting equality fails. This takes a few lines and milliseconds, and it catches bug B before a single step of training.

---

## 6. Going Deeper: Aggregation, Recipes and Comparing Models

**What the denominator is.** The mean is over *scored tokens*, not over sequences. Padding positions are given a label the loss ignores (PyTorch's default is -100), and in a packed batch (several documents concatenated to fill the context) the loss at a document boundary needs care: Llama 3 uses an attention mask that prevents self-attention between different documents within the same sequence. Averaging per sequence instead of per token gives short sequences more weight than long ones, which changes the optimum slightly and makes losses non-comparable between runs. Say which one you used.

**Why the first tokens cost more.** In step 1 the loss by position for GPT-2 on the Zen text starts at 3.278 for the first token, peaks at 6.637 for tokens 2 to 5 and settles near 3.4 and then 3.1 later. A model has the least context at the start of a document, and Kaplan et al. also report that loss falls as a power law in a token's position in the context (their Figure 20). Averaging over a long context hides how much of the loss is paid at the front.

**Comparing across tokenizers.** Loss per token depends on how finely the text is cut: a tokenizer with longer tokens makes each prediction harder and each token carry more bytes. The fair measure divides the total information by the bytes of the original text: bits per byte, $\text{BPB} = \frac{\sum_i -\ln p_i}{\ln 2 \cdot \text{bytes}}$. It needs only the loss, the token count and the byte count. The Pile paper chose it for this reason: "bits per byte is preferred over bits per character or perplexity ... due to its invariance to different tokenization schemes". It still depends on the text and, as step 1 shows, on whether the model has seen the text.

**Memorised text is not a test.** In step 1, Qwen2.5-0.5B scored 0.053 bits per byte on a widely copied text and 1.076 on a fresh paragraph. A loss measured on text the model has probably seen says little about how well it predicts new text, which is why Lesson 01 treated benchmark contamination as a data problem: GPT-3's authors searched for 13-gram overlaps, and Lee et al. found that over 4% of the validation sets of standard datasets overlapped with training data. If you evaluate your own model, hold out text that was never published.

**The recipes behind the number.** The GPT-3 paper trains every size with Adam ($\beta_1 = 0.9$, $\beta_2 = 0.95$, $\epsilon = 10^{-8}$), clips the global gradient norm at 1.0, warms up the learning rate linearly over the first 375 million tokens, decays it by cosine to 10% of its peak over 260 billion tokens, ramps the batch size linearly from 32,000 tokens over the first 4 to 12 billion tokens, and uses weight decay 0.1. The 175B model has a batch of 3.2 million tokens and a peak learning rate of $0.6 \times 10^{-4}$ (the paper's Table 2.1). Llama 3 405B uses AdamW with a peak of $8 \times 10^{-5}$, 8,000 warm-up steps and a cosine decay to $8 \times 10^{-7}$ over 1,200,000 steps; it starts with a batch of 4 million tokens at sequence length 4,096, doubles to 8 million at 8,192 after 252 million tokens, and doubles again to 16 million after 2.87 trillion tokens. The paper says this recipe was stable, with few loss spikes and no interventions needed. Note how little there is in a recipe: an optimiser, a learning-rate shape, a batch size schedule, a gradient clip and a decay.

**Perplexity is a monotone transform of the loss.** Because $e^{x}$ is increasing, the model with the lower loss always has the lower perplexity, but perplexity exaggerates gaps: coherent against scrambled text was a loss gap of 4.060 nats (4.509 against 8.569) and a perplexity ratio of 58 (90.8 against 5,266.1), the latter being the figure that makes headlines. Report the loss when you can, and say what text and which tokenizer.

**The objective is not the goal.** A loss of 3.1 nats per token says the model predicts the web well on average. It does not say the model follows instructions (Lesson 00: GPT-2 does not), tells the truth, or refuses harmful requests. Those are the properties the later stages of this track add.

---

## 7. Hands-On Lab: Break the Loss on Purpose

**Goal.** By the end you will have computed a loss by hand and in code, built a context ladder and seen its limit, reproduced the step-0 check on a real network, and run the three training loops of Section 5, including a prefix test that catches the mask leak.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Steps 3 and 4 need `torch` (and `transformers` for step 3); use a virtual environment.

### Step 1: the hand loss

Run Program 1. Check that your loss is 1.936 and your perplexity 6.93. Then change the three probabilities to 0.5, 0.5 and 0.5 and predict the loss before running.

### Change one thing and predict

Replace `probs` with three predictions that each gave probability 0.5 to the true token. **Before you run it**, predict the loss in nats and in bits, and the perplexity.

<details>
<summary>Answer</summary>

Each position costs $-\ln 0.5 = 0.693$ nats, so the mean is 0.693 nats, which is exactly 1 bit per token, and the perplexity is exactly 2: the model behaves like a fair coin flip between two tokens at every step. The example also shows the units: one bit of loss per token is a perplexity of 2, two bits a perplexity of 4, and so on.
</details>

### Step 2: the context ladder

Run Program 2. Then change `range(400)` to `range(100)` so the corpus has a quarter as many sentences. **Before you run it**, predict which context length has the lowest test loss and what happens to the gap between 4 and 8 characters of context.

<details>
<summary>Answer</summary>

The best context is still 4 characters, but its test loss rises from 0.245 to 0.425, and the 8-character row now loses clearly: 0.638 against 0.425, a gap of 0.213 where with 400 sentences it was only 0.013. With a corpus of 4,839 characters (3,871 for training) many eight-character contexts never occur in the training part, so the smoothing, not the data, decides their probabilities. The same thing limits large models at the scale of their data: more context helps only while there is enough text to learn what each context predicts.

```text
4,839 characters, vocabulary 26; train 3,871, test 968
4 characters of context                0.425        1.53      0.613
8 characters of context                0.638        1.89      0.920
```
</details>

### Step 3: real losses and the step-0 test

Run the program of Section 5, step 1. Confirm that the random-initialised GPT-2 gives a loss close to $\ln 50{,}257 = 10.825$ and that the pretrained model gives about 3.3 on the Zen text and about 4.284 on the fresh paragraph.

### Step 4: the three loops and the prefix test

Run the program of Section 5, step 2, and then the two programs of step 3. Then add the prefix test to the trained models of runs A and B: build a batch `x`, copy it, change the last token of the copy, run the model on both and compute the largest absolute difference between the two outputs at positions before the last. For run A it must be exactly 0.0; for run B it will not be.

### Stretch

Train run A for 2,000 steps instead of 400 and plot (or tabulate) train and validation loss every 200 steps. When does validation stop improving, and how does the gap between them behave? No solution is given.

### What you should have noticed

The loss has a floor of meaning: $\ln V$ at the top and the entropy of the text at the bottom. A number far outside that band, or one that falls faster than the context and the model size can explain, is a measurement problem before it is a modelling success. The two bugs that produce it are one flag and one slice, which is why they get through code review.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The loss curve is excellent and the samples are garbage.</b></summary>

**Situation.** A new training run reaches a loss under 0.1 within a few hundred steps, far below what the same architecture reached before, and generated text is nonsense.

**Question.** What do you check first?

**Answer.** The step-0 loss against $\ln V$, then the prefix test. If changing the last input token changes an earlier logit, the causal mask is wrong or inverted (mask conventions differ between libraries: in some `True` means "may attend", in others "is masked"). If the prefix test passes, check that the targets are the inputs shifted by one, as in run C. Never trust a loss that is lower than the entropy of the text can plausibly be.
</details>

<details>
<summary><b>Checkpoint 2: Two models' losses are compared and one is "better by 0.3".</b></summary>

**Situation.** A report says model X has a validation loss of 2.8 and model Y has 3.1 on "the same data".

**Question.** What must be true for the comparison to mean anything?

**Answer.** The same tokenizer (otherwise compare bits per byte), the same evaluation text, the same aggregation (per token, not per sequence), and no overlap between the evaluation text and either training set. Step 1 showed a 0.5B model scoring 0.175 nats per token on a famous text and a much higher figure on a fresh one: a loss on text a model has seen says little. Ask for bits per byte on held-out text that was checked against the training data.
</details>

<details>
<summary><b>Checkpoint 3: The first tokens of every document have a huge loss.</b></summary>

**Situation.** A per-position plot shows that the first few positions cost far more than the rest and a colleague proposes "fixing" it.

**Question.** Is that a bug?

**Answer.** No: step 1 measured exactly this pattern for GPT-2 (6.637 nats for tokens 2 to 5 against about 3.1 to 3.4 later). A model with no context cannot predict a document's opening. It is a property of the data, and it affects every comparison in the same way. The checks to run are whether the *rest* of the curve is in a plausible range and whether the per-position curve is smooth.
</details>

---

## Key takeaways

- **What is the pretraining loss?** The mean over scored positions of minus the log of the probability the model gave to the true next token, so $T$ tokens give $T - 1$ examples from one forward pass.
- **Where does it start?** At $\ln V$ for a model that knows nothing: 10.825 nats for 50,257 tokens, and a randomly initialised GPT-2 measured 10.916; a tiny model on 118 characters started at 4.949 against $\ln 118 = 4.771$.
- **How do you read perplexity?** As $e^{\text{loss}}$, the geometric mean of $1/p$: a loss of 1.936 nats is a perplexity of 6.93, and exactly one bit per token is a perplexity of 2.
- **Why is the loss computed with log-sum-exp?** Because `exp(1000)` overflows, and subtracting the largest logit gives the same probabilities with every exponent at or below zero.
- **What do the two leaks look like?** Without the causal mask the training loss reached 0.047 and the honest loss was 7.213; without the label shift they were 0.002 and 9.886, against 1.875 and 2.175 for the correct loop.
- **How do you compare models with different tokenizers?** With bits per byte, total nats divided by $\ln 2$ times the bytes of text, because loss per token depends on how the text is cut.
- **Does a low loss mean a good model?** Not by itself: Qwen2.5-0.5B scored 0.175 nats per token on a famous, widely copied text, a sign of memorisation rather than skill, and perplexity made scrambled text look 58 times worse than coherent text for a loss gap of 4.06 nats.

## Glossary: terms in one line

- **cross-entropy loss**: the mean of minus the log of the probability assigned to each true next token.
- **perplexity**: the exponential of the loss, the effective number of equally likely choices per token.
- **nat / bit**: units of information, using the natural logarithm or base 2; one nat is 1.4427 bits.
- **label shift**: using the input tokens moved by one position as the targets, so position $i$ is scored on token $i + 1$.
- **causal mask**: a mask that stops position $i$ from attending to positions after $i$.
- **bits per byte**: total loss in bits divided by the bytes of text, a tokenizer-independent measure.
- **ignore index**: the label value (-100 in PyTorch) that makes the loss skip padding positions.
- **prefix test**: changing a later token and checking that no earlier output changes.

---

## Further Reading & Sources

All of these were opened for this lesson.

- [Language Models are Few-Shot Learners (Brown et al., 2020)](https://arxiv.org/abs/2005.14165) - Table 2.1 (batch sizes and learning rates) and Appendix B (optimiser, warm-up, cosine decay, clipping, weight decay).
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - Section 3.4.1 (learning-rate schedule, batch-size schedule, stability).
- [Scaling Laws for Neural Language Models (Kaplan et al., 2020)](https://arxiv.org/abs/2001.08361) - the loss as cross-entropy in nats over a 1,024-token context and its per-token position dependence.
- [The Pile (Gao et al., 2020)](https://arxiv.org/abs/2101.00027) - bits-per-byte evaluation across tokenizers.
- [Decoupled Weight Decay Regularization (Loshchilov and Hutter, 2017)](https://arxiv.org/abs/1711.05101) - the AdamW update used in Llama 3.
- [SGDR: Stochastic Gradient Descent with Warm Restarts (Loshchilov and Hutter, 2016)](https://arxiv.org/abs/1608.03983) - the cosine learning-rate schedule.
- Models run in Section 5: [openai-community/gpt2](https://huggingface.co/openai-community/gpt2) and [Qwen/Qwen2.5-0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B).

---

## Next

Continue to **[03-scaling-laws](../03-scaling-laws/README.md)** to see how the loss you can now compute falls as models, data and compute grow, and what has been fitted from it.
