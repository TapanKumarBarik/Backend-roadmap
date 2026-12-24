# Why Decoder-Only Won

> **Difficulty**: Advanced | **Estimated Time**: 50m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the Decoder-Only Story:**
> **"Won" is a claim about one setting, and the evidence for it comes in separate pieces.** A causal decoder gets a training signal at almost every position, can be asked to do any task by writing the task as text, and generates with a cache of work it has already done. In a controlled comparison it also gave the best zero-shot results straight after pretraining. The same comparison, and another one, found that encoder-decoder models do better when the model is then fine-tuned. So the honest statement is: decoder-only became the default for general-purpose, prompt-driven language models, for several reasons that can each be measured, and it did not become better at everything.

---

After this lesson you can name the main pieces of evidence behind the shift to decoder-only models, reproduce the counts that support each, read two controlled comparisons (Wang et al., 2022 and T5) and say which setting each one tested, see on real weights what BERT does when forced to generate and what the key-value cache stores and saves, and spot a claim that goes beyond its evidence.

## 1. Visual Mental Models: Three Masks, Three Jobs

The three families differ in which tokens each position may read:

```mermaid
flowchart TD
    E["Encoder-only, like BERT: every position reads all positions"] --> EU["Output: a vector per token, used for classification, tagging and search"]
    D["Decoder-only, like GPT: position i reads positions up to i"] --> DU["Output: a distribution over the next token, used to generate"]
    ED["Encoder-decoder, like T5: encoder reads all, decoder reads its past and the encoder"] --> EDU["Output: a target text given a source text"]
```

A decoder-only model is one stack with one mask, trained on one objective. An encoder-decoder model has two stacks joined by cross-attention. The T5 authors count the difference like this: an encoder-decoder with $L$ layers in each stack has about the parameters of a single-stack language model with $2L$ layers, but about the compute of one with $L$ layers, because each stack only processes its own part of the text. That accounting is the reason the T5 comparison below is run at equal compute, not equal size.

The argument for decoder-only is not one argument. It is a bundle, and each piece has its own evidence:

```mermaid
flowchart TD
    A["Why decoder-only became the default"] --> B["Training signal: a loss at almost every position"]
    A --> C["Prompting: a task is just a prefix to continue"]
    A --> D["Controlled result: best zero-shot after pretraining"]
    A --> F["Serving: earlier keys and values can be reused"]
    A --> G["Scaling: the family whose scaling was measured most"]
```

Against it stand two results this lesson also checks: BERT-style masked models cannot generate text on their own, and encoder-decoder models win when a task-specific fine-tuning step is allowed. The sections below take the pieces one at a time.

---

## 2. Worked Example: Counting Supervised Positions and Attention Work

> [!NOTE]
> **A counting exercise, not a benchmark.** The counts follow from the definitions of the objectives and the sentence of BERT's authors quoted below. Nothing is measured on a model here.

**Training signal.** For a text of $n$ tokens a causal language model has a loss at $n - 1$ positions. BERT's masked language model picks 15% of the positions and computes the loss on those only; its authors note that "compared to standard language model training, the masked LM only make predictions on 15% of tokens in each batch, which suggests that more pre-training steps may be required". A prefix language model (the objective used for encoder-decoder and non-causal decoders in the comparison below) ignores the loss on the prefix, "as tokens in the prefix can attend to their targets", so a prefix chosen at random leaves about half of the text with a loss. The authors of the comparison say of the causal objective that it is "particularly efficient during pretraining: all tokens in a sequence can generate a loss signal in parallel".

**Generation.** To generate $g$ tokens after a prompt of $p$, a decoder must re-score a growing causal square at every step if it keeps nothing, or only one new row against the keys it already has if it keeps its earlier keys and values. The program counts attention score entries in both cases.

### Python (`supervised_positions_and_attention_work.py`)

```python
# Which positions of a text produce a training loss? Counts for a text of n tokens.
import random

n = 512
rng = random.Random(0)
causal = n - 1                                   # every position but the last has a next token to predict
mlm = round(0.15 * n)                            # BERT: 15% of positions are chosen, the loss is on those only
# Prefix language modeling (encoder-decoder or non-causal decoder): the prefix is visible and its loss is ignored.
samples = [n - rng.randint(1, n - 1) for _ in range(10_000)]     # the target part when the split point is chosen at random
prefix = sum(samples) / len(samples)

print(f"text of {n} tokens")
print(f"  full (causal) language modeling : {causal:>4} positions with a loss = {100 * causal / n:5.1f}% of the text")
print(f"  prefix language modeling        : {prefix:>6.1f} positions with a loss = {100 * prefix / n:5.1f}% of the text (random split, 10,000 samples)")
print(f"  masked language modeling (15%)  : {mlm:>4} positions with a loss = {100 * mlm / n:5.1f}% of the text")
print(f"\nmasked modeling reads about {causal / mlm:.1f} times as much text as causal modeling for the same number of supervised positions")

# Generation: attention score entries (summed over generated steps) with and without keeping earlier keys and values.
print(f"\n{'prompt':>7}{'new':>6}{'recompute all':>16}{'keep keys/values':>18}{'ratio':>8}")
for p, g in [(20, 100), (20, 500), (1000, 500)]:
    recompute = sum((p + t) * (p + t + 1) // 2 for t in range(g))          # step t re-scores a causal square of size p + t
    keep = sum(p + t + 1 for t in range(g))                                 # step t scores one new row against p + t + 1 keys
    print(f"{p:>7}{g:>6}{recompute:>16,}{keep:>18,}{recompute / keep:>8.1f}")
```

**Output:**

```text
text of 512 tokens
  full (causal) language modeling :  511 positions with a loss =  99.8% of the text
  prefix language modeling        :  255.3 positions with a loss =  49.9% of the text (random split, 10,000 samples)
  masked language modeling (15%)  :   77 positions with a loss =  15.0% of the text

masked modeling reads about 6.6 times as much text as causal modeling for the same number of supervised positions

 prompt   new   recompute all  keep keys/values   ratio
     20   100         286,650             7,050    40.7
     20   500      23,433,250           135,250   173.3
   1000   500     395,833,250           625,250   633.1
```

Two readings of the output:

- **99.8% against 49.9% against 15.0%.** Per token of text read, the causal objective supervises about twice as many positions as the prefix objective and about 6.6 times as many as masked modelling at BERT's rate. This is a statement about the amount of supervision in one pass over the text, not a statement about the quality of what is learned. BERT's authors argue that the bidirectional context is worth the slower convergence.
- **The cache turns a cubic total into a quadratic one.** Without it, 100 generated tokens after a 20-token prompt cost 286,650 score entries and with it 7,050, a ratio of 40.7. At 500 new tokens after a 1,000-token prompt the ratio is 633. The cache does not make attention free: each step still reads all earlier keys, so the total still grows with the square of the length.

<!-- play: genai-supervised-positions -->

---

## 3. Two Controlled Comparisons, and What Each One Measured

The claim "decoder-only is better" is tested directly in two papers. They ask different questions and reach different answers.

**Wang et al. (2022)** trained six combinations of architecture and objective with the same data and budget (models of over 5 billion parameters, 168 billion tokens, 11 billion parameters for the encoder-decoder). They evaluated them (a) right after pretraining, and (b) after multitask fine-tuning on prompted tasks. **T5 (Raffel et al., 2020)** compared architectures after fine-tuning each model on each downstream task, at matched compute.

### Python (`two_controlled_comparisons.py`)

```python
# Two controlled comparisons, with the numbers each paper prints.

# 1. Wang et al. 2022, Table 3: after pretraining only (168B tokens, models of over 5B parameters), zero-shot average accuracy.
WANG = {"Causal decoder": (44.2, 42.4), "Non-causal decoder": (43.5, 41.8), "Encoder-decoder": (39.9, 41.7)}
RANDOM = (32.9, 41.7)
print("Wang et al., zero-shot after pretraining only (EAI-Eval, T0-Eval); random baseline", RANDOM)
for name, (eai, t0) in WANG.items():
    print(f"  {name:<20}{eai:>6.1f}{t0:>6.1f}   above random: {eai - RANDOM[0]:+5.1f} {t0 - RANDOM[1]:+5.1f}")
print(f"  on T0-Eval the three models are within {max(v[1] for v in WANG.values()) - min(v[1] for v in WANG.values()):.1f} points of each other and of the random baseline")

# 2. Raffel et al. 2020 (T5), Table 2: after pretraining, then fine-tuning on each task. P = parameters of one 12-layer stack, M = flops.
T5 = [  # architecture, objective, params, cost, GLUE, SQuAD, SuperGLUE
    ("Encoder-decoder", "denoising", "2P", "M", 83.28, 80.88, 71.36),
    ("Enc-dec, shared", "denoising", "P", "M", 82.81, 80.63, 70.73),
    ("Prefix LM", "denoising", "P", "M", 81.82, 78.94, 68.11),
    ("Language model", "denoising", "P", "M", 74.70, 61.14, 55.02),
    ("Language model", "LM", "P", "M", 73.78, 53.81, 56.51),
    ("Prefix LM", "LM", "P", "M", 79.68, 76.87, 64.86),
]
print("\nT5 comparison after fine-tuning (same compute M, decoder-only rows have P parameters)")
print(f"  {'architecture':<18}{'objective':<11}{'params':>7}{'GLUE':>8}{'SQuAD':>8}{'SuperGLUE':>11}")
for arch, obj, p, c, glue, squad, sg in T5:
    print(f"  {arch:<18}{obj:<11}{p:>7}{glue:>8.2f}{squad:>8.2f}{sg:>11.2f}")
best = max(T5, key=lambda r: r[4])
shared = T5[1]
causal_lm = T5[4]
print(f"  best GLUE: {best[0]}, {best[1]} ({best[4]}); with the same P parameters, shared encoder-decoder {shared[4]} against plain language model {causal_lm[4]}")
print(f"  gap, plain causal language model with the LM objective vs shared encoder-decoder with denoising: GLUE {shared[4] - causal_lm[4]:.2f}, SQuAD {shared[5] - causal_lm[5]:.2f}")
```

**Output:**

```text
Wang et al., zero-shot after pretraining only (EAI-Eval, T0-Eval); random baseline (32.9, 41.7)
  Causal decoder        44.2  42.4   above random: +11.3  +0.7
  Non-causal decoder    43.5  41.8   above random: +10.6  +0.1
  Encoder-decoder       39.9  41.7   above random:  +7.0  +0.0
  on T0-Eval the three models are within 0.7 points of each other and of the random baseline

T5 comparison after fine-tuning (same compute M, decoder-only rows have P parameters)
  architecture      objective   params    GLUE   SQuAD  SuperGLUE
  Encoder-decoder   denoising       2P   83.28   80.88      71.36
  Enc-dec, shared   denoising        P   82.81   80.63      70.73
  Prefix LM         denoising        P   81.82   78.94      68.11
  Language model    denoising        P   74.70   61.14      55.02
  Language model    LM               P   73.78   53.81      56.51
  Prefix LM         LM               P   79.68   76.87      64.86
  best GLUE: Encoder-decoder, denoising (83.28); with the same P parameters, shared encoder-decoder 82.81 against plain language model 73.78
  gap, plain causal language model with the LM objective vs shared encoder-decoder with denoising: GLUE 9.03, SQuAD 26.82
```

What each comparison establishes:

- **Right after pretraining, zero-shot:** the causal decoder was best (44.2 on EAI-Eval against 43.5 for the non-causal decoder and 39.9 for the encoder-decoder). The paper's first finding is that "causal decoder-only models pretrained with a full language modeling objective achieve best zero-shot generalization when evaluated immediately after unsupervised pre-training". Two limits are in the paper: the masked-language-modeling models were left out of this comparison because "masked language modeling does not yield a model appropriate for zero-shot prompted evaluation on its own", and on the other benchmark (T0-Eval) all three models were within 0.7 points of the random baseline, so only EAI-Eval separates them.
- **After multitask fine-tuning:** the order reverses. The paper's second finding is that "encoder-decoder models trained with masked language modeling achieve the best zero-shot performance after multitask finetuning".
- **After fine-tuning on each task (T5):** at matched compute, the encoder-decoder with a denoising objective reached 83.28 on GLUE and the version with shared parameters (the same $P$ parameters as the language model) 82.81, against 73.78 for a plain causal language model with the language-modeling objective. The T5 authors say their results confirm "the widely-held conception that using a denoising objective always results in better downstream task performance"; their own table has one exception, SuperGLUE for the plain language model, where denoising scored 55.02 and the language-modeling objective 56.51.
- **The middle ground exists.** A prefix language model, which is a decoder with full visibility over the input, reached 79.68 (with the language-modeling objective) in T5's table, much closer to the encoder-decoder. Wang et al. report a non-causal decoder within a percent of the causal one zero-shot.

So "decoder-only won" cannot be justified by saying it is the best architecture in general: the two studies that tested that directly found it best only in the setting where nothing is trained after pretraining and the task is given as a prompt, which is how the GPT-2 and GPT-3 papers used their models (Lessons 07 and 08).

---

## 4. Real Weights: What BERT Does When Forced to Generate, and What the Cache Holds

### BERT as a generator

A masked model can be made to emit text by a trick: put a `[MASK]` after the text, take its top guess, append it, repeat. That is the nearest thing to "generate the next token" that its own objective allows. The program runs it on `bert-base-uncased` for 16 steps. It needs `torch` and `transformers`.

```python
import torch
from transformers import AutoTokenizer, BertForMaskedLM

tok = AutoTokenizer.from_pretrained("bert-base-uncased")
model = BertForMaskedLM.from_pretrained("bert-base-uncased").eval()

# The closest imitation of "generate the next token" that BERT's own objective allows:
# put a [MASK] after the text, take the model's top guess for it, append it, repeat.
text = "the history of artificial intelligence began"
ids = tok(text, return_tensors="pt")["input_ids"][:, :-1]        # drop the final [SEP]
for step in range(16):
    masked = torch.cat([ids, torch.tensor([[tok.mask_token_id]]), torch.tensor([[tok.sep_token_id]])], dim=1)
    with torch.no_grad():
        logits = model(masked).logits
    next_id = logits[0, -2].argmax().item()                     # the row of the [MASK] position
    ids = torch.cat([ids, torch.tensor([[next_id]])], dim=1)
    if step in (4, 7, 15):
        print(f"after {step + 1:>2} steps:", tok.decode(ids[0, 1:]))
```

**Output:**

```text
after  5 steps: the history of artificial intelligence began. '...
after  8 steps: the history of artificial intelligence began. '......
after 16 steps: the history of artificial intelligence began. '..............
```

After the first words, the model's top guess is punctuation, then the same punctuation again, and the output turns into a string of dots. The program is correct and the model is doing exactly what it was trained for: fill in a masked position given text on both sides. Here the right side is the lone end-of-text marker, so there is nothing to read to the right and the guess carries no content. The loss that trained BERT never asked for a continuation of unfinished text. This is the first concrete answer to why a masked model is a poor general generator, and the reason Wang et al. leave it out of the zero-shot comparison.

### The cache, on GPT-2

The second program shows that the key-value cache is a plain data structure (one key and one value tensor per layer, with a row for every token read so far), checks that using it does not change the output, and counts how many token positions the network is fed with and without it. Counting positions, unlike timing, gives the same answer on every machine. It also needs `torch` and `transformers`.

```python
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM

tok = AutoTokenizer.from_pretrained("gpt2")
model = AutoModelForCausalLM.from_pretrained("gpt2").eval()
ids = tok("The history of artificial intelligence began", return_tensors="pt")["input_ids"]

# 1. What the cache holds: one (key, value) pair per layer, one row per token read so far.
with torch.no_grad():
    out = model(ids, use_cache=True)
cache = out.past_key_values
k = cache.layers[0].keys
print("prompt tokens:", ids.shape[1], "  layers in the cache:", len(cache.layers), "  keys of layer 0:", tuple(k.shape), "(batch, heads, tokens, head width)")
per_token = sum(layer.keys[0, :, 0].numel() + layer.values[0, :, 0].numel() for layer in cache.layers) * k.element_size()
print(f"bytes per token: {per_token:,} = 2 x {len(cache.layers)} layers x 768 x {k.element_size()} bytes")

# 2. Count how many token positions the network is actually fed, with and without the cache.
fed = []
model.transformer.register_forward_pre_hook(lambda module, args, kwargs: fed.append(kwargs["input_ids"].shape[1] if "input_ids" in kwargs else args[0].shape[1]), with_kwargs=True)


def generate(use_cache, n_new):
    fed.clear()
    with torch.no_grad():
        out = model.generate(ids, max_new_tokens=n_new, use_cache=use_cache, do_sample=False, pad_token_id=tok.eos_token_id)
    return out, sum(fed), len(fed)


print(f"\n{'new tokens':>11}{'cache':>7}{'forward calls':>15}{'positions fed':>15}{'same tokens':>13}")
for n_new in (30, 90, 150):
    a, fed_a, calls_a = generate(True, n_new)
    b, fed_b, calls_b = generate(False, n_new)
    print(f"{n_new:>11}{'on':>7}{calls_a:>15}{fed_a:>15}{'':>13}")
    print(f"{'':>11}{'off':>7}{calls_b:>15}{fed_b:>15}{str(torch.equal(a, b)):>13}   ratio {fed_b / fed_a:.1f}")
```

**Output:**

```text
prompt tokens: 6   layers in the cache: 12   keys of layer 0: (1, 12, 6, 64) (batch, heads, tokens, head width)
bytes per token: 73,728 = 2 x 12 layers x 768 x 4 bytes

 new tokens  cache  forward calls  positions fed  same tokens
         30     on             30             35             
               off             30            615         True   ratio 17.6
         90     on             90             95             
               off             90           4545         True   ratio 47.8
        150     on            150            155             
               off            150          12075         True   ratio 77.9
```

What the run shows, and what it does not:

- **The cache is small and regular.** For the 6-token prompt there are 12 layers, each with keys of shape (1, 12, 6, 64): one entry of 12 heads x 64 numbers for each token. That is 2 x 12 x 768 x 4 bytes = 73,728 bytes per token in 32-bit numbers for GPT-2 small, the same formula Lesson 08 used for GPT-3's 4.5 MiB.
- **It changes nothing about the answer.** The cached and uncached runs returned the same tokens in every case (the `same tokens` column says `True`).
- **It changes the work, increasingly with length.** With the cache on, 30 new tokens fed the network 35 positions (the 6 of the prompt, then one per step after the first). With it off, the same 30 tokens fed it 615, because every step re-reads the whole text so far. The ratio is 17.6 at 30 new tokens, 47.8 at 90 and 77.9 at 150, the same shape as the count of Section 2. (An earlier version of this lesson's program timed the two runs. On a shared CPU the seconds varied by a factor of more than ten between repeats, so counts are used instead; timing a generator needs a quiet machine and repeated runs.)

---

## 5. Practical CLI Workflows

Two inspections to run on any model before deciding which family you are dealing with.

### Workflow 1: what the config says about the family

```bash
set -e
# the three families, side by side: what each config says about itself
python - <<'PY'
import json, urllib.request
for repo in ["bert-base-uncased", "gpt2", "t5-small"]:
    with urllib.request.urlopen(f"https://huggingface.co/{repo}/resolve/main/config.json") as r:
        c = json.load(r)
    print(f"{repo:<18} architectures={c['architectures']}  is_encoder_decoder={c.get('is_encoder_decoder', False)}")
    keys = {k: c[k] for k in ("num_hidden_layers", "n_layer", "num_layers", "num_decoder_layers", "vocab_size") if k in c}
    print(f"{'':<18} {keys}")
PY
```

**Output:**

```text
bert-base-uncased  architectures=['BertForMaskedLM']  is_encoder_decoder=False
                   {'num_hidden_layers': 12, 'vocab_size': 30522}
gpt2               architectures=['GPT2LMHeadModel']  is_encoder_decoder=False
                   {'n_layer': 12, 'vocab_size': 50257}
t5-small           architectures=['T5ForConditionalGeneration']  is_encoder_decoder=True
                   {'num_layers': 6, 'vocab_size': 32128}
```

The three configs name three families: `BertForMaskedLM` (encoder-only, trained to fill in masked tokens), `GPT2LMHeadModel` (decoder-only) and `T5ForConditionalGeneration`, whose `is_encoder_decoder` flag is true. T5-small has 6 layers in each stack. The `architectures` field is the quickest way to tell what a checkpoint was built to do, and a model card that does not state it should be checked against the config.

### Workflow 2: look for the extra machinery in the weight file

```bash
set -e
# find the extra machinery of an encoder-decoder in the weight file: cross-attention tensors
python - <<'PY'
import json, struct, subprocess


def tensors(repo):
    url = f"https://huggingface.co/{repo}/resolve/main/model.safetensors"
    get = lambda a, b: subprocess.run(["curl", "-sL", "-r", f"{a}-{b}", url], capture_output=True).stdout
    (n,) = struct.unpack("<Q", get(0, 7))
    header = json.loads(get(8, 7 + n))
    header.pop("__metadata__", None)
    return header


for repo, marker in [("t5-small", "EncDecAttention"), ("gpt2", "cross")]:
    h = tensors(repo)
    hits = sorted(k for k in h if marker in k)
    print(f"{repo:<9} {len(h):>4} tensors, {len(hits)} with '{marker}' in the name")
    for k in hits[:5]:
        print("   ", k, h[k]["shape"])
PY
```

**Output:**

```text
t5-small   132 tensors, 25 with 'EncDecAttention' in the name
    decoder.block.0.layer.1.EncDecAttention.k.weight [512, 512]
    decoder.block.0.layer.1.EncDecAttention.o.weight [512, 512]
    decoder.block.0.layer.1.EncDecAttention.q.weight [512, 512]
    decoder.block.0.layer.1.EncDecAttention.relative_attention_bias.weight [32, 8]
    decoder.block.0.layer.1.EncDecAttention.v.weight [512, 512]
gpt2       160 tensors, 0 with 'cross' in the name
```

The encoder-decoder carries 25 tensors with `EncDecAttention` in their names: cross-attention, with a query, key, value and output matrix in each of the 6 decoder blocks (24 matrices) plus one learned bias table in the first. GPT-2 has none. The decoder-only model has a single stack and no cross-attention, which is what "one stack with one mask" means in tensors. Looking for a named tensor family is a quick way to check a claim about an architecture.

---

## Going deeper: what can and cannot be said about "won"

**What is documented.** GPT-2 and GPT-3 are decoder-only (Lessons 07 and 08). The Llama 3 paper describes a "standard, dense Transformer" and Llama 2 a standard transformer with RMSNorm, SwiGLU, rotary embeddings and grouped-query attention, trained "auto-regressive" (Lesson 11). Kaplan et al. (2020), whose scaling laws GPT-3 followed, "primarily train decoder-only Transformer models", found that loss falls as a power law in model size, data and compute, and that network width and depth have minimal effects over a wide range. A line of models with published architectures, trained at increasing scale with that recipe, is part of why the family is the best-measured one. GPT-4's report says only "Transformer-style" (Lesson 09), so the statement "every frontier model is decoder-only" is not verifiable and this lesson does not make it.

**What the evidence does not show.**

- **No claim of better quality at scale.** Wang et al. tested models of 5 to 11 billion parameters, not 175 billion; they conclude only for their setting.
- **No measured serving advantage over encoder-decoder.** The cache argument is that a decoder reuses past work; an encoder-decoder also caches its decoder side and computes the encoder once. The sources used here do not compare their serving cost, so the lesson makes no claim either way.
- **No claim that encoder-only models are obsolete.** They remain the usual choice for embeddings and classification (Lessons 03 and 05), which need a vector for a whole text, not a continuation.
- **The decoder-only choice has costs the GPT-3 paper names.** It notes that its model lags on tasks that compare two passages or re-read a passage (WIC, ANLI, some reading comprehension) and conjectures that a bidirectional model would do better there, particularly after fine-tuning.

**A way to hold it.** If your task is "continue, answer or follow instructions, with no task-specific training", the zero-shot evidence and the ecosystem point to a decoder. If your task is "map one complete text to another, with training data for that task", an encoder-decoder is a documented strong choice. If your task is "turn a text into a vector or a label", an encoder is.

---

## Hands-on lab: counts, comparisons and a forced generator

**Goal.** By the end you will have counted supervised positions under three objectives, read two controlled comparisons against each other, watched a masked model fail to generate, and seen what the cache stores and saves.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Step 3 needs `torch` and `transformers`; BERT base and GPT-2 small are downloads of about 0.4 GB and 0.5 GB. Step 4 needs `curl` and network access.

### Step 1: Count the training signal

Run the program of Section 2.

### Change one thing and predict

Change the masking rate in the program from 0.15 to 0.40. **Before you run it**, predict how many of 512 positions have a loss, and how the "times as much text" ratio changes.

<details>
<summary>Answer</summary>

With a 40% rate the loss is on 205 positions (0.40 x 512, rounded), so the ratio of the 511 causal positions to the masked ones falls from 6.6 to 2.5, and the printed sentence says masked modeling reads about 2.5 times as much text:

```text
text of 512 tokens
  full (causal) language modeling :  511 positions with a loss =  99.8% of the text
  prefix language modeling        :  255.3 positions with a loss =  49.9% of the text (random split, 10,000 samples)
  masked language modeling (40%)  :  205 positions with a loss =  40.0% of the text

masked modeling reads about 2.5 times as much text as causal modeling for the same number of supervised positions

 prompt   new   recompute all  keep keys/values   ratio
     20   100         286,650             7,050    40.7
     20   500      23,433,250           135,250   173.3
   1000   500     395,833,250           625,250   633.1
```

A higher masking rate supervises more positions per pass, but a masked model then sees less of each text as context for the positions it must fill in. How much context the model needs, and how high a rate works, are questions the program cannot answer. The counts only fix the amount of supervision per token of text.
</details>

### Step 2: Read the comparisons against each other

Run the program of Section 3. Write one sentence that is true for the Wang et al. result and one that is true for the T5 result, and check that neither contradicts the other. Which result would you cite to someone planning to fine-tune a model for translation, and which to someone planning to prompt a model for a task nobody has labelled?

### Step 3: Run the two real programs

Run both programs of Section 4. Extend the BERT loop to 40 steps and describe what the last tokens look like. Then add 250 to the list of new-token counts in the cached-versus-uncached program, predict the ratio from the sum formula first, and check it.

### Step 4: Read the family from the artifacts

Run the two CLI workflows of Section 5. For a model of your choice, find the `architectures` entry in its config and decide which of the three families it belongs to; then name one tensor you would expect to find only in an encoder-decoder.

### Stretch

BERT's authors wrote that the masked LM "suggests that more pre-training steps may be required". Use the counts of Section 2 to estimate how much more text a masked model would need to read at a 15% rate to see as many supervised positions as a causal model sees in one pass. Then say what that estimate leaves out. No solution is given.

### What you should have noticed

Every piece of the decoder-only case can be checked, and none of them says "best for everything". The supervision count and the cache count are arithmetic. The BERT run shows a real failure of a family at one job. The two comparisons give opposite orderings in the two settings they test, and the lesson's statement is limited to the setting both papers agree on: prompting a pretrained model, with nothing trained after pretraining.

---

## Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: You must classify support tickets into 12 categories and have 20,000 labelled examples. Which family do you start with?</b></summary>

**An encoder, then compare.** The task needs a label for a whole text, you have task data, and the T5 and BERT-line evidence is that models trained with bidirectional visibility do better after fine-tuning. Fit an encoder (or an encoder-decoder with a classification prompt) and measure it. Compare with a prompted decoder on a held-out set: the prompt route needs no training but costs the demonstrations on every request (Lesson 08). Do not choose on the basis of a general statement that one family won.
</details>

<details>
<summary><b>Checkpoint 2: A slide says "decoder-only models are strictly better than encoder-decoder models". What do you check?</b></summary>

**The setting, the scale and the fine-tuning step.** Ask which comparison it rests on. Wang et al. found the causal decoder best only right after pretraining and found encoder-decoder models best after multitask fine-tuning; T5 found the encoder-decoder best at matched compute after fine-tuning. A claim without a setting is not supported by either. Also check that no claim about closed models is being made: the GPT-4 report does not state the architecture beyond "Transformer-style".
</details>

<details>
<summary><b>Checkpoint 3: Generation latency grows faster than linearly with output length in your service. What do you check first?</b></summary>

**Whether the cache is on, with a two-line test.** Generate the same prompt with the cache on and off and compare the tokens and the time. In the lab the outputs were identical (`True`) while the uncached run fed the network 77.9 times as many positions at 150 new tokens. If the outputs match and your service's latency tracks the uncached curve, a config or a wrapper has disabled the cache; if they do not match, the cache is being used incorrectly (for example with padded batches, Lesson 06).
</details>

---

## Key takeaways

- **What is the training-signal argument?** A causal LM has a loss at n-1 of n positions (99.8% for 512 tokens), a prefix LM about half (49.9%) and BERT's masked LM 15%, so one pass supervises about 6.6 times more positions causally than at BERT's rate.
- **What did Wang et al. find right after pretraining?** The causal decoder was best zero-shot (44.2 on EAI-Eval against 43.5 and 39.9), with masked models excluded because they are not usable zero-shot on their own and T0-Eval within 0.7 of random.
- **What did the same study find after multitask fine-tuning?** Encoder-decoder models pretrained with masked language modeling were best, which reverses the ordering.
- **What did T5 find at matched compute after fine-tuning?** The encoder-decoder with denoising reached 83.28 on GLUE, the shared version 82.81, against 73.78 for a plain causal LM (SQuAD 80.63 against 53.81).
- **What happens when BERT is forced to generate?** The lab's loop produced a string of dots after a few words, because masked training never asked for a continuation.
- **What does the key-value cache hold, and what does it save?** One key and one value per layer per token (73,728 bytes per token for GPT-2 small in 32-bit numbers), with identical output, while the positions fed to the network without it were 17.6, 47.8 and 77.9 times as many at 30, 90 and 150 new tokens.
- **What can you not claim?** That decoder-only is best at everything, that every frontier model is decoder-only (GPT-4's architecture is not disclosed), or that encoder-only models are obsolete.

## Glossary: terms in one line

- **decoder-only**: a stack with a causal mask and no encoder, trained to predict the next token.
- **encoder-decoder**: two stacks joined by cross-attention, mapping a source text to a target text.
- **masked language modeling**: hiding a share of tokens (15% in BERT) and training the model to fill them in from both sides.
- **prefix language modeling**: language modeling where a visible prefix gets full attention and the loss is on the rest.
- **zero-shot generalization**: doing a task from a prompt with no examples and no training on that task.
- **multitask fine-tuning**: training on a mixture of prompted tasks after pretraining so that unseen tasks work from a prompt.
- **key-value cache**: stored keys and values of tokens already read, reused at every generation step.
- **cross-attention**: attention in which a decoder's positions read the encoder's output.

---

## Further Reading & Sources

- [What Language Model Architecture and Pretraining Objective Work Best for Zero-Shot Generalization? (Wang et al., 2022)](https://arxiv.org/abs/2204.05832) - Sections 2 and 4, Table 3, Findings 1 and 2.
- [Exploring the Limits of Transfer Learning with a Unified Text-to-Text Transformer (Raffel et al., 2020)](https://arxiv.org/abs/1910.10683) - Section 3.2 and its Table 2, the architecture comparison.
- [BERT: Pre-training of Deep Bidirectional Transformers (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - Appendix A.1 (masking, the 15% rate and its consequence).
- [Scaling Laws for Neural Language Models (Kaplan et al., 2020)](https://arxiv.org/abs/2001.08361) - the power laws, and the use of decoder-only Transformers.
- [Language Models are Few-Shot Learners (Brown et al., 2020)](https://arxiv.org/abs/2005.14165) - Section 5, the limitation of a decoder-only design.
- Configs and weight-file headers of [`bert-base-uncased`](https://huggingface.co/bert-base-uncased), [`gpt2`](https://huggingface.co/gpt2) and [`t5-small`](https://huggingface.co/t5-small) on the Hugging Face Hub.

---

## Next

Continue to **[11-llama-and-the-open-weight-lineage](../11-llama-and-the-open-weight-lineage/README.md)** to read the Llama papers and their licences, and see how open-weight models changed what an engineer can inspect.
