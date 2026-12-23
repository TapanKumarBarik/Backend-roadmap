# Capstone Project: Build, Break, and Report on a Mini Transformer

> **Difficulty**: Advanced | **Estimated Time**: 90m | **Hands-On**: Mandatory

> [!TIP]
> **The question this lesson answers:** which parts of the Transformer are actually doing the work, in a model you can run yourself? You will build the baseline of lesson 17, remove one component at a time (positions, residual connections, the causal mask, normalization), predict what should happen, measure what does happen, and write a short report that says only what the measurements support.
> **Answer in one line:** a component is understood when you can predict the way the model fails without it, and the capstone's measurements agree with some predictions and contradict others: removing the residuals stalled training at the loss of a character-frequency table, removing the mask let the model read its answer, removing the norms slowed training sharply, and removing the position table changed almost nothing on this task.

---

## 1. The question this lesson answers

Lessons 05 to 17 each explained a component by itself: attention moves information (06 to 08), positions put order back (09 to 11), the feed-forward network transforms it (12), residuals and normalization keep deep stacks trainable (13), blocks stack into models (14, 15), and masks decide the family (16). A claim like "residual connections make deep models trainable" is easy to nod at. This capstone makes you test it: take the working model of lesson 17, break it in four ways, and see what the numbers say. Some results will match the lessons. One will not, and that is the most useful kind of result, because the report you write has to explain it.

> [!NOTE]
> This lesson needs PyTorch (`pip install torch`) and the `mini.py` file of lesson 17 in the same folder. All outputs were produced with torch 2.16.0 on a CPU, with fixed random seeds; another torch version or machine can give slightly different digits. The program of Section 4 uses only the standard library and runs in the browser.

---

## 2. Visual Mental Models

### The plan: one baseline, four removals

```mermaid
flowchart TD
    B["Baseline: lesson 17 model with 4 layers"] --> P["remove positions"]
    B --> R["remove residual adds"]
    B --> M["remove causal mask"]
    B --> N["remove all norms"]
```

Each run uses the same data, the same seed, the same 400 training steps, and differs from the baseline in one line of code. That is what makes the comparison fair: any difference in the table below is caused by the removed component and nothing else. (It is also its limit: a different step budget, depth or learning rate can change a result, and the lesson shows one case where it does.)

### What each run reports

```mermaid
flowchart TD
    T["train for 400 steps"] --> L["train loss, held-out loss, last-position loss"]
    T --> G["gradient norm at step 1 and its maximum"]
    T --> S["sample text: what fraction obeys the grammar"]
    L --> V["verdict compared with the prediction"]
    G --> V
    S --> V
```

The report columns are chosen to make each failure visible:

- **train loss** against the entropy floor of 0.1947 nats per character (lesson 17) and against the loss of guessing, $\ln 23 = 3.1355$;
- **held-out loss** on fresh sentences with the true next character as target;
- **last-position loss**: the cross-entropy at only the final position of each 64-character window. The last position has no future *inside* the window, so it cannot cheat even if the model has no mask; this is the honest number for a model whose mask you suspect;
- **gradient norm at step 1** (before clipping) and **the maximum over training**: the first shows whether signal reaches the early layers at all, the second whether training spikes;
- **grammatical fraction** of sampled sentences at temperature 0.5, with the number of sentences it is based on.

---

## 3. Worked Example: predictions first

> [!NOTE]
> **A constructed exercise: predictions written before the runs.** They come from the lessons of this track; the results in Section 5 then confirm or contradict them.

| Removal | Prediction from the lessons | Why |
| :--- | :--- | :--- |
| no positions | Little effect or a modest loss: attention sees a set (lesson 09) | Without positions a bidirectional layer cannot tell order, but a *causal* layer's softmax runs over a growing number of predecessors, which may leak position (Section 4) |
| no residuals | Training stalls or is much slower with depth | The identity term in the derivative disappears (lesson 13) |
| no causal mask | Train loss falls below the entropy floor, held-out and generation fail | Each position can read its answer (lessons 07 and 17) |
| no norms | Slower, spikier training, possibly divergence | The stream's size is no longer controlled (lesson 13) |

How to score a prediction: it is *confirmed* if the measured direction and rough size agree, *contradicted* if they do not, and *untested* if the run was too short to tell. Writing the table before looking is the discipline of the exercise: a prediction made after seeing a result is an explanation, not a test.

**A hand check of the no-positions prediction.** Take three tokens $a, b, c$ with no positions. Under a causal mask, row 2 is a softmax-weighted average of $a$, $b$ and $c$ where the weights depend on the dot products of $c$ with each of them, not on whether $a$ or $b$ came first: swapping $a$ and $b$ leaves row 2 unchanged. Row 0 can attend only to itself, so it is just token $a$. The model therefore loses the *order* of earlier tokens but not the *count* of them: the softmax for row $i$ divides by a sum of $i + 1$ terms. Haviv et al. (2022) report that causal language models without positional encodings are still competitive and conjecture that this is how they infer absolute position. Our prediction is therefore "little effect", not "word soup". Section 4 checks the hand argument.

---

## 4. Runnable Python Example: positions and the causal mask, with no libraries

This standard-library program tests the two claims about positions. Five token vectors, no position information added anywhere. First: without a mask, does shuffling the input just shuffle the output rows (permutation equivariance)? Second: does a causal mask break that, and what does it keep? The output was pasted from a run.

```python
import math

# Five token vectors (d = 2). No position information is added anywhere.
X = [(1.0, 0.0), (0.0, 1.0), (1.0, 1.0), (-1.0, 1.0), (0.5, -1.0)]


def attend(X, causal):
    d = len(X[0])
    out = []
    for i, q in enumerate(X):
        keys = range(i + 1) if causal else range(len(X))
        s = [sum(a * b for a, b in zip(q, X[j])) / math.sqrt(d) for j in keys]
        m = max(s)
        e = [math.exp(v - m) for v in s]
        w = [v / sum(e) for v in e]
        out.append([sum(w[k] * X[j][c] for k, j in enumerate(keys)) for c in range(d)])
    return out


def close(a, b):
    return max(abs(x - y) for x, y in zip(a, b)) < 1e-12


order = [3, 0, 4, 2, 1]                                   # a permutation of the five tokens
shuffled = [X[i] for i in order]
for causal in (False, True):
    out, out_shuffled = attend(X, causal), attend(shuffled, causal)
    # Without positions and without a mask, shuffling the input just shuffles the output rows.
    equivariant = all(close(out_shuffled[k], out[order[k]]) for k in range(len(X)))
    print(f"causal={causal!s:5}: output rows follow the shuffled tokens exactly: {equivariant}")

# With the mask, row i is a function of tokens 0..i. It still ignores the ORDER of the earlier tokens,
# but its softmax runs over exactly i + 1 scores, so the number of predecessors leaks in.
out = attend(X, True)
swapped_first_two = attend([X[1], X[0]] + X[2:], True)
print("row 0 is token 0 itself (it can attend to nothing else):", close(out[0], X[0]))
print("row 2 unchanged when tokens 0 and 1 trade places:", close(swapped_first_two[2], out[2]))
print("row 1 unchanged when tokens 0 and 1 trade places:", close(swapped_first_two[1], out[1]))
```

**Output:**

```text
causal=False: output rows follow the shuffled tokens exactly: True
causal=True : output rows follow the shuffled tokens exactly: False
row 0 is token 0 itself (it can attend to nothing else): True
row 2 unchanged when tokens 0 and 1 trade places: True
row 1 unchanged when tokens 0 and 1 trade places: False
```

Reading it. With no mask (`causal=False`), the outputs follow the shuffled tokens exactly: without positions an encoder-style layer cannot tell which token came first, which is lesson 09's point. With a causal mask (`causal=True`) they do not: row $i$ attends only to tokens $0..i$, so shuffling changes which tokens each row can see. Row 0 equals token 0 itself. Row 2 is unchanged when tokens 0 and 1 trade places, because it averages over the same *set* of tokens. Row 1 does change, but only because its own query token changed (position 1 now holds the other token). So causal attention without positions ignores the order of the earlier tokens and keeps the count, which is why the mask itself carries some position information.

---

## 5. Practical CLI Workflows: running the harness and reading its table

The harness is one file, `capstone.py`, that imports the data, `RMSNorm`, `SwiGLU` and `MiniTransformer` from lesson 17's `mini.py` and builds `Ablated`, the same model with four switches. Save it next to `mini.py`.

```python
import math

import torch
import torch.nn as nn
import torch.nn.functional as F

torch.set_num_threads(4)
import mini                                              # the data, RMSNorm, SwiGLU and MiniTransformer of lesson 17


class Attention(nn.Module):
    def __init__(self, d, heads, causal):
        super().__init__()
        self.heads, self.causal = heads, causal
        self.qkv, self.out = nn.Linear(d, 3 * d, bias=False), nn.Linear(d, d, bias=False)

    def forward(self, x):
        b, t, d = x.shape
        q, k, v = self.qkv(x).view(b, t, 3, self.heads, d // self.heads).permute(2, 0, 3, 1, 4)
        y = F.scaled_dot_product_attention(q, k, v, is_causal=self.causal)
        return self.out(y.transpose(1, 2).reshape(b, t, d))


class Block(nn.Module):
    def __init__(self, d, heads, d_ff, cfg):
        super().__init__()
        self.cfg = cfg
        self.norm1 = mini.RMSNorm(d) if cfg["norm"] else nn.Identity()
        self.norm2 = mini.RMSNorm(d) if cfg["norm"] else nn.Identity()
        self.attn, self.ffn = Attention(d, heads, cfg["causal"]), mini.SwiGLU(d, d_ff)

    def forward(self, x):
        a = self.attn(self.norm1(x))
        x = x + a if self.cfg["residual"] else a              # without the skip, each sub-layer REPLACES the stream
        f = self.ffn(self.norm2(x))
        return x + f if self.cfg["residual"] else f


class Ablated(mini.MiniTransformer):
    def __init__(self, vocab, cfg, layers=4):
        super().__init__(vocab, layers=layers)
        self.cfg = cfg
        self.blocks = nn.ModuleList(Block(64, 4, 176, cfg) for _ in range(layers))
        self.norm = mini.RMSNorm(64) if cfg["norm"] else nn.Identity()
        for name, p in self.named_parameters():               # same initialization rules as lesson 17
            if p.dim() > 1:
                nn.init.normal_(p, mean=0.0, std=0.02)
            if name.endswith(("attn.out.weight", "ffn.down.weight")):
                nn.init.normal_(p, mean=0.0, std=0.02 / math.sqrt(2 * layers))

    def forward(self, ids, targets=None):
        x = self.tok(ids)
        if self.cfg["pos"]:
            x = x + self.pos(torch.arange(ids.shape[1]))
        for block in self.blocks:
            x = block(x)
        logits = self.norm(x) @ self.tok.weight.T
        loss = None if targets is None else F.cross_entropy(logits.reshape(-1, logits.shape[-1]), targets.reshape(-1))
        return logits, loss


def run(name, cfg, steps=400, layers=4, lr=3e-3):
    torch.manual_seed(0)
    gen = torch.Generator().manual_seed(0)
    model = Ablated(mini.V, cfg, layers=layers)
    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.01)
    first_grad = max_grad = 0.0
    final_train = float("nan")
    for step in range(1, steps + 1):
        for g in opt.param_groups:
            g["lr"] = lr * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * (step - 1) / steps)))
        x, y = mini.get_batch(32, 64, gen)
        _, loss = model(x, y)
        opt.zero_grad()
        loss.backward()
        grad = torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0).item()
        first_grad = first_grad or grad
        max_grad = max(max_grad, grad)
        opt.step()
        final_train = loss.item()
        if not math.isfinite(final_train):
            break
    with torch.no_grad():
        xv, yv = mini.get_batch(512, 64, torch.Generator().manual_seed(123), 1, mini.val_data)
        logits, loss_all = model(xv, yv)
        last = F.cross_entropy(logits[:, -1], yv[:, -1]).item()      # the last position of a window has no future inside it
    frac, n, _ = mini.valid_fraction(model, gen, n_chars=2000, temperature=0.5)
    print(f"{name:<16} {final_train:8.4f} {loss_all.item():9.4f} {last:9.4f} {first_grad:9.2f} {max_grad:9.2f} {frac:8.1%} ({n})")


CONFIGS = {
    "baseline":      dict(norm=True,  pos=True,  residual=True,  causal=True),
    "no positions":  dict(norm=True,  pos=False, residual=True,  causal=True),
    "no residuals":  dict(norm=True,  pos=True,  residual=False, causal=True),
    "no causal mask": dict(norm=True, pos=True,  residual=True,  causal=False),
    "no norms":      dict(norm=False, pos=True,  residual=True,  causal=True),
}
if __name__ == "__main__":
    print(f"4 layers, 400 steps, entropy floor {math.log(240) * 4000 / len(mini.text):.4f}, ln(V) = {math.log(mini.V):.4f}")
    print(f"{'run':<16} {'train':>8} {'held-out':>9} {'last pos':>9} {'grad@1':>9} {'max grad':>9} {'grammatical':>8}")
    for name, cfg in CONFIGS.items():
        run(name, cfg)
```

The commands:

```bash
python cap_params.py    # parameter counts per configuration (seconds)
python capstone.py      # the five runs (about a minute each on an idle CPU; slower on a busy machine)
python nomask.py        # the loss curve of the no-mask model (Section 7)
python ablate_depth.py  # no residuals at 1, 2 and 4 layers (Section 7)
```

The first, `cap_params.py`, checks that the removals are the only differences between the models:

```python
import capstone
import mini

for name, cfg in capstone.CONFIGS.items():
    model = capstone.Ablated(mini.V, cfg)
    total = sum(p.numel() for p in model.parameters())
    used = sum(p.numel() for n, p in model.named_parameters() if not (n.startswith("pos") and not cfg["pos"]))
    print(f"{name:<16} {total:>8,} parameters in the object, {used:>8,} that can receive a gradient")
```

```text
baseline          206,848 parameters in the object,  206,848 that can receive a gradient
no positions      206,848 parameters in the object,  202,752 that can receive a gradient
no residuals      206,848 parameters in the object,  206,848 that can receive a gradient
no causal mask    206,848 parameters in the object,  206,848 that can receive a gradient
no norms          206,272 parameters in the object,  206,272 that can receive a gradient
```

The five objects have the same 206,848 parameters except the no-norm model, which has 576 fewer: 9 RMSNorm weight vectors of 64 numbers (two per layer for 4 layers, plus the final norm). The no-position model keeps its position table in the object but never uses it, so 4,096 of its parameters receive no gradient. Reading this table first prevents a classic confusion: a result that "the model without X is just as good" is only meaningful if X was really removed from the computation.

Now the main run and its output:

```text
4 layers, 400 steps, entropy floor 0.1947, ln(V) = 3.1355
run                 train  held-out  last pos    grad@1  max grad grammatical
baseline           0.2249    0.2219    0.2113      1.19      3.87    75.4% (69)
no positions       0.2260    0.2230    0.2140      1.76      5.18    75.0% (68)
no residuals       2.8416    2.8321    2.8178      0.04      7.06     0.0% (38)
no causal mask     1.0032    0.9988    1.4080      1.15      5.65     0.0% (797)
no norms           0.6574    0.6406    0.8156      0.03     12.47     0.0% (71)
```

How to read the columns: `train` is the last training batch's loss, `held-out` the loss on 512 fresh windows with the true next character as target, `last pos` the loss at the final position only, `grad@1` the gradient norm before clipping at step 1, `max grad` the largest over the 400 steps, and `grammatical` the fraction of sampled sentences matching the grammar, with the number of sentences in brackets. The entropy floor is 0.1947 and a guess is 3.1355.

---

## 6. Going deeper: reading the results

**The baseline.** Train 0.2249, held-out 0.2219 and last-position 0.2113: all within a few hundredths of nats of the floor (the last-position figure is noisier, since it averages 512 numbers instead of 32,768). The first gradient norm is 1.19 and the largest is 3.87. 75.4% of 69 sampled sentences are grammatical at temperature 0.5. This is the reference every other row is compared with.

**No positions: prediction confirmed (little effect).** Train 0.2260 against 0.2249, held-out 0.2230 against 0.2219, grammatical 75.0% against 75.4% (68 against 69 sentences): the differences are well inside the run-to-run noise of this lesson (several percentage points in the grammatical fraction for about 70 sentences). On this task, a model with no position information performs the same as one with it. That agrees with Haviv et al. and with Section 4, and it also depends on the task: the grammar's sentences are short, begin after a newline, and can be recognized from content. A task that depends on absolute position (for example "copy the 10th character") would be a different experiment, which this lesson did not run.

**No residuals: prediction confirmed, strongly.** Train 2.8416, held-out 2.8321. The model with the same weights but no skip connections did not learn the grammar at all: 2.83 is almost exactly the loss of a table that knows only how common each character is (2.8336 for the context-length-0 table of lesson 17). The first gradient norm is 0.04 against 1.19 for the baseline, about 30 times smaller: at step 1 almost no signal reaches the early layers, as lesson 13's toy predicted. Grammatical sentences: 0.0%. Section 7 shows that this depends on depth.

**No causal mask: the prediction is only half visible in this table.** After 400 steps the 4-layer model has a train loss of 1.0032 and a held-out loss of 0.9988, *worse* than the baseline, and a last-position loss of 1.4080, much worse than the baseline's 0.2113. That is not the "loss far below the floor" the prediction named: the shortcut (attend one position ahead and copy) has not been found yet in 400 steps with 4 layers. Section 7's run of a 2-layer model shows it found within 400 steps, and then the training loss goes to 0.0255, 0.0078 and 0.0029: an order of magnitude below the entropy floor, which no honest model can reach. The 4-layer run's samples match the grammar 0.0% of the time (797 lines); the 2-layer run's sample, shown in Section 7, begins with garbage. The lesson for the report: *the mask-free model's behaviour depends on how long you train and how deep it is; the unambiguous evidence is the last-position loss and the generation, not the training loss alone.*

**No norms: prediction partly confirmed.** The model trained (no divergence, no NaN) but much more slowly: train 0.6574 and held-out 0.6406 after 400 steps against 0.2249 for the baseline, and the first gradient norm is 0.03. The largest gradient norm, 12.47, is about 3 times the baseline's 3.87: the spikier training predicted. With more steps it might catch up; this lesson did not test that, so "slower" is the claim, not "worse in the end". Grammatical sentences at 400 steps: 0.0%.

**What the runs do not show.** Four layers, 206,848 parameters, 400 steps, one seed per configuration, one task. A difference of a few hundredths of nats is within what a change of seed produces; differences of a factor of ten (2.84 against 0.22) are not. Nothing here says that a 70-layer model without normalization diverges or that positions are never needed; it says what happened in this model.

---

## 7. Hands-on lab: predict, run, and write the report

**Goal.** By the end you will have run the five configurations, compared your table with the one above, followed two of the surprises with extra runs (the loss curve of the mask-free model and the depth dependence of the no-residual failure), and written a one-page report.

**Setup.** PyTorch (`pip install torch`), `mini.py` from lesson 17 and `capstone.py` from Section 5, saved in one folder. Each run takes about a minute on an idle CPU; on a loaded machine several times that.

### Step 1: Run the table and score the predictions

Run `python capstone.py`. Copy the table of Section 3 and fill a fourth column: *confirmed*, *contradicted* or *untested* for each removal, with one number as evidence.

### Step 2: Follow the mask-free model over time

The 4-layer run did not show the model below the floor. Save this as `nomask.py` and run it. It trains the mask-free model with 2 layers for 1,200 steps and prints the training loss every 200 steps, marking values below the entropy floor.

```python
import math

import torch

import capstone
import mini

torch.set_num_threads(4)
torch.manual_seed(0)
gen = torch.Generator().manual_seed(0)
cfg = dict(norm=True, pos=True, residual=True, causal=False)
model = capstone.Ablated(mini.V, cfg, layers=2)
opt = torch.optim.AdamW(model.parameters(), lr=3e-3, weight_decay=0.01)
floor = math.log(240) * 4000 / len(mini.text)
print(f"no causal mask, 2 layers; entropy floor {floor:.4f}")
for step in range(1, 1201):
    x, y = mini.get_batch(32, 64, gen)
    _, loss = model(x, y)
    opt.zero_grad()
    loss.backward()
    torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    opt.step()
    if step % 200 == 0:
        print(f"step {step:5}  train loss {loss.item():.4f}   {'BELOW the floor' if loss.item() < floor else ''}")
frac, n, sample = mini.valid_fraction(model, gen, n_chars=1000, temperature=0.5)
print(f"generation: {frac:.1%} of {n} lines match the grammar; first 60 characters: {sample[:60]!r}")
```

**Output:**

```text
no causal mask, 2 layers; entropy floor 0.1947
step   200  train loss 1.0335   
step   400  train loss 0.0255   BELOW the floor
step   600  train loss 0.0078   BELOW the floor
step   800  train loss 0.0192   BELOW the floor
step  1000  train loss 0.0043   BELOW the floor
step  1200  train loss 0.0029   BELOW the floor
generation: 84.8% of 33 lines match the grammar; first 60 characters: '\nl.\ntoy llllllll to ton a a a a a a a allllllikes s s seeses'
```

The loss is 1.0335 at step 200, then 0.0255 at step 400: below the floor of 0.1947, which no honest model can reach, so the answer is arriving through the input. By step 1,200 it is 0.0029. The generated sample begins `'\nl.\ntoy llllllll to ton a a a a a a a allllllikes s s seeses'`, which is not the grammar. The program also printed "84.8% of 33 lines match": that fraction is computed over only 33 lines, most of the 1,000 generated characters not being in any line, so **do not read it as a quality figure**; the sample shows the failure. Always print the base of a percentage next to it.

### Step 3: Follow the no-residual failure over depth

```python
import torch

import capstone

torch.set_num_threads(4)
print("no residuals, 400 steps, by depth")
print(f"{'run':<16} {'train':>8} {'held-out':>9} {'last pos':>9} {'grad@1':>9} {'max grad':>9} {'grammatical':>8}")
for layers in (1, 2, 4):
    capstone.run(f"{layers} layer(s)", dict(norm=True, pos=True, residual=False, causal=True), layers=layers)
```

```text
no residuals, 400 steps, by depth
run                 train  held-out  last pos    grad@1  max grad grammatical
1 layer(s)         0.2385    0.2389    0.2288      1.41      3.40    71.4% (70)
2 layer(s)         2.5065    2.5045    2.5134      1.56     90.57     0.0% (77)
4 layer(s)         2.8416    2.8321    2.8178      0.04      7.06     0.0% (38)
```

The 4-layer row reproduces the first run's `no residuals` row exactly (2.8416, 2.8321, 2.8178, 0.04, 7.06, 0.0% of 38), a check that the harness is deterministic. The 1-layer model, in which the two sub-layers are only one block deep, trains fine (0.2385, 71.4% of 70 grammatical): there is almost no depth for the signal to cross. At 2 layers it fails (train 2.5065, largest gradient norm 90.57, 0.0% grammatical); at 4 layers it fails more (2.8416, first gradient norm 0.04). So the damage grows with depth, which is what the skip connection's derivative argument predicts.

### Change one thing and predict

The no-norm model trained slowly at the peak learning rate of $3 \times 10^{-3}$, with a gradient spike of 12.47. Would a smaller learning rate steady it? Save this as `nonorm_lr.py` and **before you run it**, predict: after 400 steps, is the no-norm train loss with $3 \times 10^{-4}$ closer to the baseline's 0.2249 than 0.6574 was, or further?

```python
import torch

import capstone

torch.set_num_threads(4)
print("no norms, 400 steps, by peak learning rate")
print(f"{'run':<16} {'train':>8} {'held-out':>9} {'last pos':>9} {'grad@1':>9} {'max grad':>9} {'grammatical':>8}")
for lr in (3e-3, 1e-3, 3e-4):
    capstone.run(f"lr {lr:g}", dict(norm=False, pos=True, residual=True, causal=True), lr=lr)
```

<details>
<summary>Answer</summary>

```text
no norms, 400 steps, by peak learning rate
run                 train  held-out  last pos    grad@1  max grad grammatical
lr 0.003           0.6574    0.6406    0.8156      0.03     12.47     0.0% (71)
lr 0.001           1.5202    1.5162    1.5492      0.03     12.88     0.0% (88)
lr 0.0003          2.4508    2.4282    2.4849      0.03      1.76     0.0% (96)
```

Further. The smaller the peak learning rate, the higher the loss after 400 steps: 0.6574 at $3 \times 10^{-3}$, 1.5202 at $10^{-3}$ and 2.4508 at $3 \times 10^{-4}$. The spike does shrink (largest gradient norm 12.47, 12.88, then 1.76), so a smaller step does calm training, but within a fixed 400-step budget the calm run has barely moved. The runs say "within 400 steps, the model without norms needed the large learning rate"; they do not say what a larger rate, a longer run or a warm-up would do, and they do not say a normalized model is better in the end. The first grammar-valid sample appeared in none of the three (0.0%).

</details>

### Step 4: Write the report

Write one page, using this template. A good report is mostly numbers copied from your own output.

```text
Setup:        model (layers, width, parameters), data (grammar, floor 0.1947), steps, seeds, torch version.
Baseline:     train / held-out / last-position loss, grammatical fraction with its sample size.
For each of the four removals:
  Prediction: what the lessons predicted, written before the run.
  Result:     two or three numbers from the table (and the extra run if you made one).
  Verdict:    confirmed / contradicted / untested.
  Why:        one paragraph of mechanism, tied to a lesson (09, 13, 07, 13).
Limits:       what the runs could not show (one seed, short training, one task, small sample of sentences).
```

### Stretch

Re-run the five configurations with two more seeds and report the spread of the held-out loss of the baseline and of the no-position model. Predict whether their difference (0.0011 in this lesson) is larger or smaller than the spread. No solution is given.

### What you should have noticed

The removals did not all fail the same way. Removing the residuals made the model *not learn* (loss at the unigram level, a tiny first gradient). Removing the mask made it *learn the wrong thing* (a loss below the floor, then garbage text). Removing the norms made it *learn slowly*. Removing the positions made it *do nothing different*. A single number, the training loss, would have hidden the difference between the mask run (suspiciously low) and the norm run (just high). That is why the table has six columns.

---

## 8. Operational Validation Checkpoints

### Scenario 1: The training loss is far below the entropy of the data

A run's training loss is 0.0029 on text whose entropy floor is 0.1947 nats per character. Your teammate wants to ship it. What do you ask for?

<details>
<summary>Diagnostic</summary>

Do not ship. A loss below the entropy of the data-generating process cannot come from understanding the data. In the lab the mask-free model reached 0.0255 at step 400 and 0.0029 at step 1,200 (Section 7, step 2) while its samples were garbage. Ask for: (1) the leak test of lesson 07 (change the last token, require every earlier output to be identical); (2) the loss at the last position of each window only (here 1.4080 for the 4-layer mask-free model against 0.2113 for the baseline); (3) a generated sample, printed with the number of lines it is based on. If you do not know the floor of your real data, you can still run checks (1) and (3).

</details>

### Scenario 2: Removing the position table changed nothing. Delete it?

Your ablation shows the model without positions matches the baseline (held-out 0.2230 against 0.2219). A teammate proposes deleting the position table from the production model to save parameters. Is the evidence enough?

<details>
<summary>Diagnostic</summary>

Not by itself. The evidence is: one task, short sentences that start after a newline, 400 steps, one seed. Haviv et al. found that causal models can infer position from the mask (the count of predecessors), and Section 4 reproduces the mechanism: the causal row ignores the order of earlier tokens but keeps their count. Whether that is enough for your task depends on whether the task needs absolute position (for example reading a field at a fixed offset). The check is to evaluate the no-position model on *your* task and metric, across several seeds, and at lengths longer than it trained on. Also confirm the removal was real: `cap_params.py` shows 4,096 parameters of the position table receiving no gradient.

</details>

### Scenario 3: The loss is stuck at 2.84 and will not move

A deep model's loss sits at 2.84 for the whole run. Character frequencies alone give 2.8336 on this data. What does that suggest, and what do you run?

<details>
<summary>Diagnostic</summary>

The model has learned only the unigram distribution: it ignores its context. Look at the first-step gradient norm: 0.04 in the no-residual 4-layer run against 1.19 for the baseline means almost no signal reaches the early layers. Then vary depth, as in Section 7 step 3: the same model with 1 layer trained to 0.2385, with 2 layers stuck at 2.5065 (largest gradient norm 90.57) and with 4 layers stuck at 2.8416. If the loss is tied to depth like this, check that every sub-layer is wrapped in `x + f(norm(x))` and that no sub-layer replaces the stream. A comparison with the context-length-0 table of lesson 17 is what turns "stuck at 2.84" into "learned nothing".

</details>

---

## 9. Key takeaways

- **What does the capstone compare?** A 4-layer baseline (held-out loss 0.2219 against a floor of 0.1947) with four variants that each remove one component, all with the same data, seed and 400 steps.
- **What happened without residual connections?** Training stalled at 2.84, the loss of a character-frequency table (2.8336), with a first gradient norm of 0.04 against 1.19; at 1 layer the same model trained (0.2385), at 2 layers it did not (2.5065).
- **What happened without the causal mask?** The 2-layer run's training loss fell to 0.0255 at step 400 and 0.0029 at step 1,200, far below the entropy floor of 0.1947, and the generated text was not the grammar.
- **Which metric is honest for a mask-free model?** The loss at the last position of a window, which has no future inside the window: 1.4080 against the baseline's 0.2113.
- **What happened without normalization?** It trained, but slowly (0.6574 after 400 steps against 0.2249), with a gradient spike of 12.47 against 3.87.
- **What happened without positions?** Almost nothing on this task (held-out 0.2230 against 0.2219): a causal model keeps the count of predecessors, which Haviv et al. conjecture lets it infer absolute position.
- **What belongs in the report?** A prediction written before each run, two or three measured numbers, a verdict, one paragraph of mechanism, and a list of what the runs could not show.

## Glossary: terms in one line

- **ablation**: removing one component and measuring what changes.
- **entropy floor**: the lowest honest loss on data from a known random process (0.1947 nats per character here).
- **unigram loss**: the loss of a predictor that knows only how common each character is (2.8336 here).
- **last-position loss**: cross-entropy at only the final position of each window, which cannot see the future inside the window.
- **gradient norm at step 1**: the size of the gradient before any training, a test of whether signal reaches the early layers.
- **leak test**: changing a future token and requiring all earlier outputs to stay identical.
- **permutation equivariance**: shuffling the inputs shuffles the outputs the same way; true of attention without a mask and without positions.
- **seed**: the starting value of a random number generator, which fixes the initial weights and the batches.

---

## Further Reading & Sources

- [Transformer Language Models without Positional Encodings Still Learn Positional Information (Haviv et al., 2022)](https://arxiv.org/abs/2203.16634) - causal models without positions are competitive, and they infer position from the mask.
- [On Layer Normalization in the Transformer Architecture (Xiong et al., 2020)](https://arxiv.org/abs/2002.04745) - where the normalization sits and why it matters for training.
- [Deep Residual Learning for Image Recognition (He et al., 2015)](https://arxiv.org/abs/1512.03385) - residual learning in deep networks.
- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - the architecture whose parts were removed.
- [Language Models are Unsupervised Multitask Learners (GPT-2)](https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf) - Pre-LN and the residual-weight initialization used in the baseline.
- Lessons 07, 09, 13 and 17 of this track for the components and the baseline.

---

## Next Track

Congratulations! You have completed **Track 02: Transformer Architecture**. Proceed to [Track 03: Landmark Models — BERT, GPT and MoE](../../03-landmark-models-bert-gpt-and-moe/README.md) or [Track 04: Training, Fine-Tuning and Alignment](../../04-training-fine-tuning-and-alignment/README.md).
