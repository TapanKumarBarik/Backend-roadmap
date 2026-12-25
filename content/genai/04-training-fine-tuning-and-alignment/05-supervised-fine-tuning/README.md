# Supervised Fine-Tuning

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Supervised Fine-Tuning:**
> **SFT is the pretraining loss on a much smaller dataset, counted only on the tokens you want the model to produce.** The same cross-entropy, the same optimiser and the same architecture are used; what changes is the data (pairs of an instruction and a good response) and the labels (every prompt token is set to -100 so it carries no loss). That is enough to change *format and behaviour* quickly, which is why 1,000 examples were enough for LIMA's 65B model, but it is not a way to add knowledge, and three small details decide whether it works: where the prompt ends, whether the response ends with a stop token, and how the loss is averaged.

---

After this lesson you can build an SFT example and its label mask by hand and in code, say which tokens of a multi-turn chat carry loss and which do not, explain three bugs that never raise an error (a prompt boundary off by one token, a missing end-of-turn token, a loss denominator that weights short answers too much), run a real fine-tune of GPT-2 on 200 human-written pairs and read the before and after numbers, and cite what InstructGPT, LIMA, FLAN, Llama 3 and Tulu 3 did. The data in the run are from `databricks-dolly-15k`, written by Databricks employees and released under CC BY-SA 3.0.

## 1. The question this lesson answers

Lesson 00 showed GPT-2 failing to answer an instruction: fluent text that never stops. Lessons 01 to 04 were about how such a model is made. Now we change it. How exactly do you turn a base model into one that answers, what is trained and on what, how much data and how many steps does it take, what does it fix and what does it not, and what can go wrong without an error message?

---

## 2. Visual Mental Models: From a Pair to a Loss

### The data flow of one SFT example

```mermaid
flowchart TD
    A["Pair: instruction and response"] -- "template: Instruction: ... Response:" --> B["Text with a prompt part and an answer part"]
    B -- "tokenize, add the end-of-sequence token to the answer" --> C["input_ids"]
    C -- "copy, then set the prompt positions to -100" --> D["labels"]
    D -- "cross-entropy skips -100, averages the rest" --> E["Loss on the response tokens only"]
```

The model sees the whole sequence, prompt included, because attention needs it. The *loss* sees only the answer. If the prompt were included in the loss, the model would also be trained to predict the user's question, which wastes capacity on text it will never need to generate and, as the run below shows, changes how well it models prompts rather than how well it answers.

### What SFT changes and what it leaves

```mermaid
flowchart TD
    P["Pretraining: facts, language, style of the web"] --> M["Base model"]
    M -- "SFT: a few hundred to a few thousand pairs" --> I["Instruct model"]
    I --> F["Learned: format, tone, when to stop"]
    I --> K["Not learned: new facts, reliably"]
    I --> R["Risk: forgetting, imitation of mistakes"]
```

The LIMA paper (Zhou et al., 2023) states the idea as the Superficial Alignment Hypothesis: "a model's knowledge and capabilities are learnt almost entirely during pretraining, while alignment teaches it which subdistribution of formats should be used when interacting with users". Whether that is the whole truth is debated; what is measured below is narrower: a GPT-2 that was fine-tuned for 75 steps changes the *form* of its answers and its stopping, and does not become better informed.

---

## 3. Worked Example: One Pair, Token by Token

> [!NOTE]
> **A constructed scenario, not a real incident.** The two pairs below are made up and use a toy word-level "tokenizer" so the labels fit on a page. The mechanism is the one used with real tokenizers in Section 5.

**Setup.** Take the pair "What is the capital of France ?" and "The capital of France is Paris ." and render it as `Instruction: What is the capital of France ? Response:` followed by the answer and an end-of-sequence token. The prompt is 9 tokens (`Instruction:`, the 7 words and `Response:`), the answer is 8 tokens (7 words plus the end token). The labels are the input ids with the first 9 positions replaced by -100, so exactly 8 positions are scored. A second pair with a one-word answer gives a sequence 10 tokens long, of which 3 are scored. Padding a batch to the same length adds more positions, and they also get -100.

In the program below, 11 of the 27 real tokens in this two-example batch carry a label, 41%. With real data the share depends on the mix: in the 200 pairs used in Section 5 the response is 64% of the tokens of a pair (29.9 of 47.0), and in a four-message Qwen chat it is only 19%, mostly because the template adds a system prompt and role markers.

**What goes wrong, and the fix.** The flaw is that every one of the following gives a model that trains normally and a loss that falls: a prompt boundary computed from a separately tokenized prompt (Section 5, step 1, shows 0 of 200 pairs keep the prefix when the prompt ends in a space), an answer without an end-of-turn token (the model learns the answer but never learns to stop: 0 of 12 stops in Step 5, and Lesson 00 measured 0 of 6 for the Qwen instruct model outside its template), and a loss averaged per micro-batch (the program shows short answers getting four times the weight of long ones). The checks that do not catch these: the loss falls, and the sample looks good for one prompt. The checks that do: print the decoded *labelled* tokens of a few examples (as step 1 does), assert the last label of every example is the stop token, and compare the loss under gradient accumulation with the loss on one large batch.

---

## 4. Runnable Python Example: Labels, Padding and the Loss Denominator

The program below uses only the standard library, so the Run button works. It builds the examples of the worked example, pads a batch, counts the scored tokens, and then computes the three ways of averaging a loss over micro-batches. The per-token losses in the second half are constructed (a short answer the model finds hard, a long one it finds easy) to make the arithmetic visible.

```python
IGNORE = -100
EOS = "<eos>"

# A toy word-level "tokenizer", enough to show where the labels come from
vocab = {}
def encode(words):
    return [vocab.setdefault(w, len(vocab)) for w in words]

def build_example(instruction, response):
    prompt = encode(["Instruction:"] + instruction.split() + ["Response:"])
    answer = encode(response.split() + [EOS])               # the end-of-sequence token is part of the response
    input_ids = prompt + answer
    labels = [IGNORE] * len(prompt) + answer                # no loss on the prompt
    return input_ids, labels

def pad_batch(examples):
    width = max(len(i) for i, _ in examples)
    ids = [i + [0] * (width - len(i)) for i, _ in examples]
    lab = [l + [IGNORE] * (width - len(l)) for _, l in examples]          # padding carries no loss either
    return ids, lab

pairs = [("What is the capital of France ?", "The capital of France is Paris ."),
         ("Name a prime number .", "Seven .")]
batch = [build_example(*p) for p in pairs]
ids, lab = pad_batch(batch)
for row_i, row_l in zip(ids, lab):
    print("input_ids:", row_i)
    print("labels   :", row_l)
scored = sum(l != IGNORE for row in lab for l in row)
print(f"{scored} of {sum(len(i) for i, _ in batch)} real tokens carry a label ({100 * scored / sum(len(i) for i, _ in batch):.0f}%)\n")

# Three ways to average a loss over a batch that is split into micro-batches (gradient accumulation).
# CONSTRUCTED per-token losses: a short answer the model finds hard, a long answer it finds easy.
micro = [[2.0, 2.0, 2.0], [1.0] * 12]
all_tokens = [x for m in micro for x in m]
print("per-token losses: micro-batch A has 3 tokens at 2.0, micro-batch B has 12 tokens at 1.0")
print(f"  mean over all 15 tokens (what one big batch would compute): {sum(all_tokens) / len(all_tokens):.3f}")
print(f"  average of the two micro-batch means (naive accumulation):   {sum(sum(m) / len(m) for m in micro) / len(micro):.3f}")
print(f"  sum over all tokens (no denominator):                        {sum(all_tokens):.3f}")
w = [(1 / len(m)) / len(micro) for m in micro]
print(f"  weight each token gets under naive accumulation: A {w[0]:.3f}, B {w[1]:.3f}  (ratio {w[0] / w[1]:.0f} to 1)")
```

**Output:**

```text
input_ids: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 4, 5, 6, 2, 10, 11, 12]
labels   : [-100, -100, -100, -100, -100, -100, -100, -100, -100, 9, 4, 5, 6, 2, 10, 11, 12]
input_ids: [0, 13, 14, 15, 16, 11, 8, 17, 11, 12, 0, 0, 0, 0, 0, 0, 0]
labels   : [-100, -100, -100, -100, -100, -100, -100, 17, 11, 12, -100, -100, -100, -100, -100, -100, -100]
11 of 27 real tokens carry a label (41%)

per-token losses: micro-batch A has 3 tokens at 2.0, micro-batch B has 12 tokens at 1.0
  mean over all 15 tokens (what one big batch would compute): 1.200
  average of the two micro-batch means (naive accumulation):   1.500
  sum over all tokens (no denominator):                        18.000
  weight each token gets under naive accumulation: A 0.167, B 0.042  (ratio 4 to 1)
```

The first example has a prompt of 9 tokens and an answer of 8; its labels are -100 for the prompt and the answer's own ids afterwards, including the end token `12`. The second example is padded to 17 positions with the pad id 0 (which is also the toy id of `Instruction:`, a reminder that the *mask*, not the id, says what counts); its padding labels are -100, so padding is never scored.

In the denominators block, a single large batch of 15 tokens would average 1.200 per token. If the same batch is split into micro-batches (one with 3 tokens at loss 2.0 and one with 12 tokens at 1.0), computing each micro-batch's mean and averaging the means gives 1.500, and each token of the short micro-batch weighs four times as much as each token of the long one. This is the "gradient accumulation" discrepancy: the Tulu 3 paper describes it ("changing gradient accumulation can have large effects on performance due to effectively changing sample weightings"), and its fix was to use a **sum loss** with no denominator, which weights every token equally, together with an adjusted learning rate. The sum here is 18.000; with a sum, the learning rate must be rescaled because the gradient is no longer divided by the number of tokens.

<!-- play: genai-sft-label-mask -->

---

## 5. Practical CLI Workflows: Real Templates, Real Boundaries, a Real Fine-Tune

These ran on this machine on 2026-12-24 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1. They need those libraries and the dolly file, so they are plain blocks.

### Step 1: which tokens of a real chat get a label?

For a chat model the template decides the layout. The program renders a two-turn conversation with Qwen2.5-0.5B-Instruct's own template, finds the tokens after each `<|im_start|>assistant` line up to and including the next `<|im_end|>`, and gives only those a label.

```python
import transformers
from transformers import AutoTokenizer

print("transformers", transformers.__version__)
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
chat = [{"role": "user", "content": "What is the capital of France?"},
        {"role": "assistant", "content": "The capital of France is Paris."},
        {"role": "user", "content": "And of Italy?"},
        {"role": "assistant", "content": "Rome."}]
text = tok.apply_chat_template(chat, tokenize=False)
print(repr(text))

ids = tok(text, add_special_tokens=False)["input_ids"]
im_start, im_end = tok.convert_tokens_to_ids("<|im_start|>"), tok.convert_tokens_to_ids("<|im_end|>")
asst = tok("assistant\n", add_special_tokens=False)["input_ids"]
# which positions get a label: the tokens after "<|im_start|>assistant\n", up to and including the next <|im_end|>
labels = [-100] * len(ids); i = 0
while i < len(ids):
    if ids[i] == im_start and ids[i + 1:i + 1 + len(asst)] == asst:
        j = i + 1 + len(asst)
        while True:
            labels[j] = ids[j]
            if ids[j] == im_end: break
            j += 1
        i = j
    i += 1
scored = [k for k, l in enumerate(labels) if l != -100]
print(f"\n{len(ids)} tokens in total, {len(scored)} with a label ({100 * len(scored) / len(ids):.0f}%)")
for k in scored[:3] + scored[-2:]:
    print(f"  position {k}: {tok.decode([ids[k]])!r}")
print("scored text:", repr(tok.decode([l for l in labels if l != -100])))
print("the system prompt is added by the template:", repr(tok.apply_chat_template(chat[:1], tokenize=False).split("<|im_end|>")[0]))
```

**Output:**

```text
transformers 5.27.1
'<|im_start|>system\nYou are Qwen, created by Alibaba Cloud. You are a helpful assistant.<|im_end|>\n<|im_start|>user\nWhat is the capital of France?<|im_end|>\n<|im_start|>assistant\nThe capital of France is Paris.<|im_end|>\n<|im_start|>user\nAnd of Italy?<|im_end|>\n<|im_start|>assistant\nRome.<|im_end|>\n'

62 tokens in total, 12 with a label (19%)
  position 36: 'The'
  position 37: ' capital'
  position 38: ' of'
  position 59: '.'
  position 60: '<|im_end|>'
scored text: 'The capital of France is Paris.<|im_end|>Rome.<|im_end|>'
the system prompt is added by the template: '<|im_start|>system\nYou are Qwen, created by Alibaba Cloud. You are a helpful assistant.'
```

Only 12 of the 62 tokens (19%) are scored. The template added a system prompt ("You are Qwen, created by Alibaba Cloud. You are a helpful assistant.") that the conversation did not contain, and wrapped every turn in `<|im_start|>role` and `<|im_end|>` markers. The scored text is "The capital of France is Paris.<|im_end|>Rome.<|im_end|>": the end-of-turn marker is part of what the model is trained to produce, which is how it learns to stop. The newline after each `<|im_end|>` is not scored; at generation time the server stops at the marker and never needs it.

### Step 2: is the prompt really a prefix of the full text?

Many SFT scripts mask the first `len(prompt_ids)` tokens of the full sequence. That is only right if tokenizing the prompt alone gives the same tokens as the start of tokenizing prompt plus answer. The program checks this for 200 dolly pairs with the GPT-2 tokenizer, in three layouts.

```python
import json, random
from transformers import AutoTokenizer

tok = AutoTokenizer.from_pretrained("gpt2")
rows = [json.loads(l) for l in open("dolly.jsonl", encoding="utf8")]
pool = [r for r in rows if r["context"] == "" and r["category"] in ("open_qa", "general_qa", "brainstorming")
        and len(r["response"].split()) <= 50 and len(r["instruction"].split()) <= 25]
random.Random(0).shuffle(pool); pool = pool[:200]

def prefix_holds(prompt, response):
    """Is the tokenization of the prompt alone a prefix of the tokenization of prompt + response?"""
    p = tok(prompt)["input_ids"]; full = tok(prompt + response)["input_ids"]
    return full[:len(p)] == p

variants = {
    "prompt ends 'Response:' and the answer starts with a space": lambda r: (f"Instruction: {r['instruction'].strip()}\nResponse:", " " + r["response"].strip()),
    "prompt ends 'Response: ' (a trailing space) and the answer has none": lambda r: (f"Instruction: {r['instruction'].strip()}\nResponse: ", r["response"].strip()),
    "prompt ends with a newline after 'Response:'": lambda r: (f"Instruction: {r['instruction'].strip()}\nResponse:\n", r["response"].strip()),
}
for name, make in variants.items():
    ok = sum(prefix_holds(*make(r)) for r in pool)
    print(f"{ok:>3} of {len(pool)} pairs keep the prompt tokens as a prefix: {name}")
r = pool[0]; p, a = variants["prompt ends 'Response: ' (a trailing space) and the answer has none"](r)
print("\nexample with a trailing space:")
print("  prompt alone ends with tokens:", [tok.decode([t]) for t in tok(p)["input_ids"][-3:]])
full = tok(p + a)["input_ids"]; n = len(tok(p)["input_ids"])
print("  the same positions inside the full text:", [tok.decode([t]) for t in full[n - 3:n]], "then", [tok.decode([t]) for t in full[n:n + 2]])
```

**Output:**

```text
200 of 200 pairs keep the prompt tokens as a prefix: prompt ends 'Response:' and the answer starts with a space
  0 of 200 pairs keep the prompt tokens as a prefix: prompt ends 'Response: ' (a trailing space) and the answer has none
200 of 200 pairs keep the prompt tokens as a prefix: prompt ends with a newline after 'Response:'

example with a trailing space:
  prompt alone ends with tokens: ['Response', ':', ' ']
  the same positions inside the full text: ['Response', ':', ' 1'] then ['.', ' Bill']
```

With the answer starting with a space after `Response:` or following a newline, all 200 pairs keep the prompt as a prefix. When the *prompt* ends in a space and the answer begins without one, none of the 200 do: GPT-2's tokenizer merges the space with the first character of the answer (for example `' 1'`), so the prompt's last token is not in the full sequence at all. A script that masks `len(prompt_ids)` tokens would then mask one token too many (the first answer token, which is trained on nothing) or train on part of the prompt. The error is silent. The remedy is to build the prompt and the answer so that the boundary falls on a token boundary (a trailing newline, or a leading space on the answer), or to tokenize the pieces separately and concatenate the ids.

### Step 3: how big is a "small" SFT set?

Before training, count what the 200 pairs are. The program reads the dolly file with the GPT-2 tokenizer (about 15,000 records in all), applies the filter, and measures token lengths with the stop token counted in the response.

```python
import json, random, collections
from transformers import AutoTokenizer

tok = AutoTokenizer.from_pretrained("gpt2")
rows = [json.loads(l) for l in open("dolly.jsonl", encoding="utf8")]
pool = [r for r in rows if r["context"] == "" and r["category"] in ("open_qa", "general_qa", "brainstorming")
        and len(r["response"].split()) <= 50 and len(r["instruction"].split()) <= 25]
print(f"dolly-15k: {len(rows):,} records; {len(pool):,} pass the filter (no context, three categories, short)")
random.Random(0).shuffle(pool); train = pool[:200]
print("categories among the 200 training pairs:", dict(collections.Counter(r["category"] for r in train)))

def pct(xs, q): xs = sorted(xs); return xs[min(len(xs) - 1, int(q * len(xs)))]
P = [len(tok(f"Instruction: {r['instruction'].strip()}\nResponse:")["input_ids"]) for r in train]
A = [len(tok(" " + r["response"].strip())["input_ids"]) + 1 for r in train]         # +1 for the stop token
print(f"{'':<18}{'mean':>7}{'median':>8}{'90th':>6}{'max':>6}")
for name, xs in (("prompt tokens", P), ("response tokens", A), ("pair total", [p + a for p, a in zip(P, A)])):
    print(f"{name:<18}{sum(xs) / len(xs):>7.1f}{pct(xs, .5):>8}{pct(xs, .9):>6}{max(xs):>6}")
print(f"pairs longer than the 128-token limit: {sum(p + a > 128 for p, a in zip(P, A))} of {len(train)}")
print(f"tokens per epoch: {sum(P) + sum(A):,}, of which scored when the prompt is masked: {sum(A):,}")
```

**Output:**

```text
dolly-15k: 15,011 records; 4,183 pass the filter (no context, three categories, short)
categories among the 200 training pairs: {'brainstorming': 56, 'open_qa': 115, 'general_qa': 29}
                     mean  median  90th   max
prompt tokens        17.1      17    22    34
response tokens      29.9      28    57    84
pair total           47.0      46    76   106
pairs longer than the 128-token limit: 0 of 200
tokens per epoch: 9,405, of which scored when the prompt is masked: 5,985
```

The 200 training pairs are 9,405 tokens, of which 5,985 are scored when the prompt is masked, and three epochs read 28,215 tokens. GPT-3's pretraining read 300 billion tokens, so this fine-tune sees about one ten-millionth of that, and still changes the behaviour (Step 4). No pair exceeds the 128-token limit, so nothing is truncated; a longer-answer dataset would need a check that truncation does not cut the stop token off.

### Step 4: a real fine-tune of GPT-2 on 200 human-written pairs

The program selects 240 no-context, short pairs from `databricks-dolly-15k` (the categories open QA, general QA and brainstorming, with responses of at most 50 words and instructions of at most 25), shuffled with a fixed seed: 200 for training and 40 held out. It formats them as `Instruction: ... Response: ...` plus the end token, and fine-tunes a copy of GPT-2 (124,439,808 parameters) for 3 epochs, batch size 8, AdamW at $5 \times 10^{-5}$ with linear decay, which is 75 steps. It runs twice from the same start: once with the prompt masked and once with the loss on every token. Both are measured on the 40 held-out pairs: the mean loss on response tokens, the mean loss on prompt tokens, and how many of 12 held-out prompts end with the stop token within 80 greedy new tokens.

```python
import json, random, math, copy, time, torch, transformers, torch.nn.functional as F
from transformers import AutoTokenizer, AutoModelForCausalLM

torch.set_num_threads(4); torch.manual_seed(0)
print("torch", torch.__version__, "transformers", transformers.__version__)
rows = [json.loads(l) for l in open("dolly.jsonl", encoding="utf8")]
pool = [r for r in rows if r["context"] == "" and r["category"] in ("open_qa", "general_qa", "brainstorming")
        and len(r["response"].split()) <= 50 and len(r["instruction"].split()) <= 25]
random.Random(0).shuffle(pool)
train_rows, val_rows = pool[:200], pool[200:240]                  # 200 training pairs, 40 held-out pairs
tok = AutoTokenizer.from_pretrained("gpt2"); EOS = tok.eos_token_id

def encode(r, maxlen=128):
    p = tok(f"Instruction: {r['instruction'].strip()}\nResponse:")["input_ids"]
    a = tok(" " + r["response"].strip())["input_ids"] + [EOS]     # the end-of-sequence token is part of the response
    ids = (p + a)[:maxlen]
    return ids, len(p)

def batchify(items, masked):
    L = max(len(i) for i, _ in items)
    x = torch.full((len(items), L), EOS); y = torch.full((len(items), L), -100); m = torch.zeros((len(items), L), dtype=torch.long)
    for k, (ids, np_) in enumerate(items):
        x[k, :len(ids)] = torch.tensor(ids); m[k, :len(ids)] = 1
        y[k, :len(ids)] = torch.tensor(ids)
        if masked: y[k, :np_] = -100                                # prompt tokens carry no loss
    return x, y, m

train_enc = [encode(r) for r in train_rows]; val_enc = [encode(r) for r in val_rows]
pt = sum(n for _, n in train_enc) / len(train_enc); rt = sum(len(i) - n for i, n in train_enc) / len(train_enc)
print(f"{len(train_enc)} training pairs, {len(val_enc)} held out; mean tokens per pair: prompt {pt:.1f}, response {rt:.1f} ({100 * rt / (pt + rt):.0f}% of the tokens)")

@torch.no_grad()
def eval_losses(model):
    """Mean next-token loss on the held-out pairs, split into response tokens and prompt tokens."""
    model.eval(); tot = {"response": [0.0, 0], "prompt": [0.0, 0]}
    for k in range(0, len(val_enc), 8):
        items = val_enc[k:k + 8]; x, _, m = batchify(items, False)
        logits = model(x, attention_mask=m).logits[:, :-1]
        nll = F.cross_entropy(logits.reshape(-1, logits.shape[-1]), x[:, 1:].reshape(-1), reduction="none").view(x.shape[0], -1)
        for j, (ids, np_) in enumerate(items):
            for pos in range(1, len(ids)):                          # token at pos is predicted by pos - 1
                key = "prompt" if pos < np_ else "response"
                tot[key][0] += nll[j, pos - 1].item(); tot[key][1] += 1
    return {k: v[0] / v[1] for k, v in tot.items()}

@torch.no_grad()
def stop_rate(model, n=12, budget=80):
    model.eval(); stopped = 0
    for r in val_rows[:n]:
        ids = tok(f"Instruction: {r['instruction'].strip()}\nResponse:", return_tensors="pt")
        out = model.generate(**ids, max_new_tokens=budget, do_sample=False, eos_token_id=EOS, pad_token_id=EOS)
        stopped += int(EOS in out[0, ids["input_ids"].shape[1]:].tolist())
    return stopped, n

@torch.no_grad()
def sample(model, r, budget=60):
    model.eval(); ids = tok(f"Instruction: {r['instruction'].strip()}\nResponse:", return_tensors="pt")
    out = model.generate(**ids, max_new_tokens=budget, do_sample=False, eos_token_id=EOS, pad_token_id=EOS)
    return tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip().replace("\n", " ")

def finetune(base, masked, epochs=3, bs=8, lr=5e-5):
    model = copy.deepcopy(base); opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.0)
    steps = epochs * math.ceil(len(train_enc) / bs); sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: 1 - s / steps)
    rng = random.Random(1); log = []; step = 0
    for ep in range(epochs):
        order = list(range(len(train_enc))); rng.shuffle(order); model.train()
        for k in range(0, len(order), bs):
            x, y, m = batchify([train_enc[i] for i in order[k:k + bs]], masked)
            logits = model(x, attention_mask=m).logits[:, :-1]
            loss = F.cross_entropy(logits.reshape(-1, logits.shape[-1]), y[:, 1:].reshape(-1), ignore_index=-100)
            opt.zero_grad(); loss.backward(); opt.step(); sched.step(); step += 1
            if step in (1, steps // 3, 2 * steps // 3, steps): log.append(f"step {step}: {loss.item():.3f}")
    return model, steps, log

base = AutoModelForCausalLM.from_pretrained("gpt2")
b = eval_losses(base); s0 = stop_rate(base)
print(f"\n{'':<26}{'response loss':>14}{'prompt loss':>13}{'stopped':>10}")
print(f"{'base GPT-2':<26}{b['response']:>14.3f}{b['prompt']:>13.3f}{s0[0]:>7}/{s0[1]}")
results = {}
for name, masked in (("SFT, prompt masked", True), ("SFT, loss on all tokens", False)):
    t0 = time.time(); model, steps, log = finetune(base, masked)
    e = eval_losses(model); s = stop_rate(model); results[name] = model
    print(f"{name:<26}{e['response']:>14.3f}{e['prompt']:>13.3f}{s[0]:>7}/{s[1]}    ({steps} steps; {'; '.join(log)})", flush=True)

print("\nheld-out prompts, greedy, base against masked SFT:")
for r in val_rows[:3]:
    print(f"  Q: {r['instruction']}")
    print(f"     base : {sample(base, r)[:150]}")
    print(f"     SFT  : {sample(results['SFT, prompt masked'], r)[:150]}")
    print(f"     human: {r['response'][:150]}")
```

**Output:**

```text
torch 2.16.0+cpu transformers 5.27.1
200 training pairs, 40 held out; mean tokens per pair: prompt 17.1, response 29.9 (64% of the tokens)

                           response loss  prompt loss   stopped
base GPT-2                         3.094        4.984      0/12
SFT, prompt masked                 2.856        4.781     11/12    (75 steps; step 1: 3.934; step 25: 3.337; step 50: 2.299; step 75: 2.455)
SFT, loss on all tokens            2.859        2.616     11/12    (75 steps; step 1: 4.253; step 25: 3.268; step 50: 2.331; step 75: 2.499)

held-out prompts, greedy, base against masked SFT:
  Q: What kind of species is the Eulima venusta
     base : The Eulima venusta is a species of the genus Eulima venusta. It is a species of the genus Eulima venusta. It is a species of the genus Eulima venusta.
     SFT  : Eulima venusta is a genus of Eulima venusta.
     human: Eulima venusta is a species of sea snail, a marine gastropod mollusk in the family Eulimidae. The species is one of a number within the genus Eulima.
  Q: Which bird has the longest wingspan?
     base : The bird has the longest wingspan. Response: The bird has the longest wingspan. Response: The bird has the longest wingspan. Response: The bird has th
     SFT  : The longest wingpan is the bird that has the longest wingspan.
     human: Its the Wandering Albatross with wingspans ranging from 8 to 11 feet.
  Q: What are good plants to have in your home if you have cats?
     base : Cats are a great source of energy for your home. They are a great source of energy for your home. They are a great source of energy for your home. The
     SFT  : Good plants to have in your home include: - Cucumber - Cucumbers - Cucumbers - Cucumbers - Cucumbers - Cucumbers - Cucumbers - Cucumbers - Cucumbers -
     human: Many house plants are not cat safe. Some which are: rattlesnake plants, spider plants and African violets to name a few. Make sure you always check be
```

Reading the table. **Behaviour.** Base GPT-2 had a held-out response loss of 3.094 and ended none of 12 prompts with the stop token. After 75 steps the masked run's response loss is 2.856 and it stops on 11 of 12. **The mask.** The run with the loss on every token reached 2.859 on the response, a difference of 0.003 from the masked run, which is below what 40 held-out pairs can resolve, and the same 11 of 12 stops. What differs is the prompt loss: 2.616 for the unmasked run against 4.781 for the masked one (and 4.984 for the base model), because the unmasked run was trained to predict the instruction text. The masked run's prompt loss still fell by 0.2, since the response gradients move shared weights. So in this small run the mask changed *what the model learned to predict* without changing how well it answered. Do not read this as "masking does not matter": here 64% of every sequence is response, the prompts are short and share one template, and the run is 75 steps. Where most of the sequence is prompt (a long document, a few-shot context), the unmasked loss spends most of its signal on text the model never has to write. That is an argument, not something this run measured.

**The samples.** The three held-out prompts (greedy decoding, cut at 150 characters) show the typical effect on a 124M model. The base model repeats itself in every case ("The bird has the longest wingspan. Response: ..."). The fine-tuned model answers in one sentence and stops for the first two prompts, but the content is wrong: it says "Eulima venusta is a genus of Eulima venusta" where the human answer says it is a species of sea snail, and defines the longest wingspan circularly instead of naming the wandering albatross. On the third it starts a list and loops on "Cucumbers", the kind of repetition greedy decoding gives a small model; the printout is cut, so it cannot say whether that one ended. The form of an answer was learned from 200 pairs. The knowledge was not, and could not have been. A caveat on every number here: one seed, 75 steps, 40 held-out pairs; the per-step training losses in parentheses are single-batch values (2.299 at step 50, 2.455 at step 75) and are only illustrative.

### Step 5: leave out the stop token and see what happens

The worked example claimed that an answer without an end-of-sequence token teaches the answer but not the stop. This is a variant of the program of Step 4 that trains two masked runs from the same start: one with the stop token at the end of every answer and one without it. It reports three held-out numbers: the loss on the answer tokens (the stop token excluded), the loss on the stop token itself (the token after the last answer word), and how many of 12 held-out prompts end within 80 greedy tokens. Because the stop token is now measured separately, the answer-loss column differs slightly from Step 4's response loss, which included it.

```python
import json, random, math, copy, time, torch, transformers, torch.nn.functional as F
from transformers import AutoTokenizer, AutoModelForCausalLM

torch.set_num_threads(4); torch.manual_seed(0)
print("torch", torch.__version__, "transformers", transformers.__version__)
rows = [json.loads(l) for l in open("dolly.jsonl", encoding="utf8")]
pool = [r for r in rows if r["context"] == "" and r["category"] in ("open_qa", "general_qa", "brainstorming")
        and len(r["response"].split()) <= 50 and len(r["instruction"].split()) <= 25]
random.Random(0).shuffle(pool)
train_rows, val_rows = pool[:200], pool[200:240]                  # 200 training pairs, 40 held-out pairs
tok = AutoTokenizer.from_pretrained("gpt2"); EOS = tok.eos_token_id

def encode(r, maxlen=128, with_eos=True):
    p = tok(f"Instruction: {r['instruction'].strip()}\nResponse:")["input_ids"]
    a = tok(" " + r["response"].strip())["input_ids"] + ([EOS] if with_eos else [])
    ids = (p + a)[:maxlen]
    return ids, len(p)

def batchify(items, masked):
    L = max(len(i) for i, _ in items)
    x = torch.full((len(items), L), EOS); y = torch.full((len(items), L), -100); m = torch.zeros((len(items), L), dtype=torch.long)
    for k, (ids, np_) in enumerate(items):
        x[k, :len(ids)] = torch.tensor(ids); m[k, :len(ids)] = 1
        y[k, :len(ids)] = torch.tensor(ids)
        if masked: y[k, :np_] = -100                                # prompt tokens carry no loss
    return x, y, m

val_enc = [encode(r) for r in val_rows]; train_enc = None
print(f"{len(train_rows)} training pairs, {len(val_enc)} held out")

@torch.no_grad()
def eval_losses(model):
    """Mean next-token loss on the held-out pairs, split into response tokens and prompt tokens."""
    model.eval(); tot = {"response": [0.0, 0], "prompt": [0.0, 0], "stop token": [0.0, 0]}
    for k in range(0, len(val_enc), 8):
        items = val_enc[k:k + 8]; x, _, m = batchify(items, False)
        logits = model(x, attention_mask=m).logits[:, :-1]
        nll = F.cross_entropy(logits.reshape(-1, logits.shape[-1]), x[:, 1:].reshape(-1), reduction="none").view(x.shape[0], -1)
        for j, (ids, np_) in enumerate(items):
            for pos in range(1, len(ids)):                          # token at pos is predicted by pos - 1
                key = "prompt" if pos < np_ else ("stop token" if ids[pos] == EOS and pos == len(ids) - 1 else "response")
                tot[key][0] += nll[j, pos - 1].item(); tot[key][1] += 1
    return {k: v[0] / v[1] for k, v in tot.items()}

@torch.no_grad()
def stop_rate(model, n=12, budget=80):
    model.eval(); stopped = 0
    for r in val_rows[:n]:
        ids = tok(f"Instruction: {r['instruction'].strip()}\nResponse:", return_tensors="pt")
        out = model.generate(**ids, max_new_tokens=budget, do_sample=False, eos_token_id=EOS, pad_token_id=EOS)
        stopped += int(EOS in out[0, ids["input_ids"].shape[1]:].tolist())
    return stopped, n

@torch.no_grad()
def sample(model, r, budget=60):
    model.eval(); ids = tok(f"Instruction: {r['instruction'].strip()}\nResponse:", return_tensors="pt")
    out = model.generate(**ids, max_new_tokens=budget, do_sample=False, eos_token_id=EOS, pad_token_id=EOS)
    return tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip().replace("\n", " ")

def finetune(base, masked, train_enc, epochs=3, bs=8, lr=5e-5):
    model = copy.deepcopy(base); opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.0)
    steps = epochs * math.ceil(len(train_enc) / bs); sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: 1 - s / steps)
    rng = random.Random(1); log = []; step = 0
    for ep in range(epochs):
        order = list(range(len(train_enc))); rng.shuffle(order); model.train()
        for k in range(0, len(order), bs):
            x, y, m = batchify([train_enc[i] for i in order[k:k + bs]], masked)
            logits = model(x, attention_mask=m).logits[:, :-1]
            loss = F.cross_entropy(logits.reshape(-1, logits.shape[-1]), y[:, 1:].reshape(-1), ignore_index=-100)
            opt.zero_grad(); loss.backward(); opt.step(); sched.step(); step += 1
            if step in (1, steps // 3, 2 * steps // 3, steps): log.append(f"step {step}: {loss.item():.3f}")
    return model, steps, log

base = AutoModelForCausalLM.from_pretrained("gpt2")
print(f"\n{'':<30}{'answer loss':>12}{'stop-token loss':>17}{'stopped':>10}")
b = eval_losses(base); s0 = stop_rate(base)
print(f"{'base GPT-2':<30}{b['response']:>12.3f}{b['stop token']:>17.3f}{s0[0]:>7}/{s0[1]}")
for name, with_eos in (("SFT, answers end with EOS", True), ("SFT, no EOS in the answers", False)):
    enc = [encode(r, with_eos=with_eos) for r in train_rows]
    model, steps, log = finetune(base, True, enc)
    e = eval_losses(model); st = stop_rate(model)
    print(f"{name:<30}{e['response']:>12.3f}{e['stop token']:>17.3f}{st[0]:>7}/{st[1]}    ({steps} steps)", flush=True)
```

**Output:**

```text
torch 2.16.0+cpu transformers 5.27.1
200 training pairs, 40 held out

                               answer loss  stop-token loss   stopped
base GPT-2                           2.974            6.238      0/12
SFT, answers end with EOS            2.891            1.948     11/12    (75 steps)
SFT, no EOS in the answers           2.884            7.502      0/12    (75 steps)
```

The two fine-tuned models learned the answers equally well: held-out answer loss 2.891 with the stop token in the training data and 2.884 without, against 2.974 for the base model (a smaller fall than Step 4 reports, because the stop token's loss is no longer averaged in). The difference is entirely in the stop token. The base model gave it a loss of 6.238 nats after an answer (a probability of about 0.2%). Trained with the stop token, the loss fell to 1.948 and 11 of 12 held-out prompts ended. Trained *without* it, the loss on the stop token *rose* to 7.502, worse than before any training, and 0 of 12 prompts ended. The model had been shown 200 answers that were never followed by the stop token, and learned that they are followed by something else. The same loss curve and the same held-out answer loss would have shown no sign of this, which is why the check is the stop count, not the loss.

---

## 6. Going Deeper: What the Published Recipes Do

**InstructGPT (2022).** The SFT set had about 13,000 prompts with demonstrations written by contractors; GPT-3 was trained for 16 epochs with a cosine learning rate decay to 10% of its start (for the 175B model, a start of $5.03 \times 10^{-6}$ and a batch size of 8), residual dropout of 0.2, and without warm-up. The authors note that the SFT models overfit the validation loss after one epoch, but "training for more epochs helps both the RM score and human preference ratings", so they chose checkpoints by reward-model score. The RLHF models were initialised from a *different* SFT run: 2 epochs, with 10% pretraining data mixed in.

**FLAN (2021).** Wei et al. fine-tuned a 137B model on over 60 NLP datasets rewritten as natural-language instruction templates, and tested on task types that were held out entirely. The ablations found that "number of finetuning datasets, model scale, and natural language instructions are key to the success of instruction tuning". The recipe is SFT too, but on reformatted academic tasks rather than conversations, and the InstructGPT paper reports that on its prompt distribution FLAN and T0 variants did slightly worse than its SFT baseline.

**LIMA (2023).** Zhou et al. fine-tuned LLaMA 65B on 1,000 curated prompt-response pairs for 15 epochs with AdamW ($\beta_1 = 0.9$, $\beta_2 = 0.95$, weight decay 0.1), a learning rate decaying linearly from $10^{-5}$ to $10^{-6}$, batch size 32, and residual dropout rising from 0 at the bottom layer to 0.3 at the top. Three details matter for practice. They added a special end-of-turn token to each utterance, "avoids conflation with any other meaning that the pretrained model may have imbued into the preexisting EOS token". They found that "perplexity does not correlate with generation quality", so they chose a checkpoint between epochs 5 and 10 by hand on a 50-example development set. And in their human study, LIMA's responses were equal to or preferred over GPT-4's in 43% of cases, 58% against Bard and 65% against the RLHF-trained DaVinci003. That is the result behind the Superficial Alignment Hypothesis; it is one 65B model with 1,000 examples written under one quality bar, and a caution that data quality matters at least as much as quantity.

**Llama 3 (2024).** SFT is one of three post-training ingredients (with rejection sampling and DPO). The largest models are fine-tuned "with a learning rate of $10^{-5}$ over the course of 8.5K to 9K steps", on a mix that includes human annotations, rejection-sampled outputs from earlier rounds and synthetic data, using, in the paper's words, "a standard cross entropy loss on the target tokens (while masking loss on prompt tokens)".

**Tulu 3 (2024).** Lambert et al. report an effective batch size of 128, a maximum length of 4,096 tokens, 2 epochs, a learning rate of $5 \times 10^{-6}$ for 8B models and $2 \times 10^{-6}$ for 70B, a linear schedule with a warm-up ratio of 0.03, and a **sum loss** rather than a mean loss, found best in a sweep on the Tulu 2 mixture; "training for longer did not yield further improvements".

**Hyperparameter patterns.** Across these, SFT learning rates are several times to ten times below the pretraining peaks ($10^{-5}$ for Llama 3 SFT against $8 \times 10^{-5}$ for its pretraining; $5.03 \times 10^{-6}$ for InstructGPT's 175B SFT against $0.6 \times 10^{-4}$ for GPT-3's pretraining), step counts are in the thousands to tens of thousands rather than the millions of pretraining, and epochs range from 2 to 16 depending on how small the set is. The papers do not agree on how many epochs, so treat the number as a tuning choice with a held-out check, not a constant.

**What SFT does not do.** It does not teach preferences between two acceptable answers (that is Lessons 08 to 11), it cannot fix facts the base model lacks reliably, and a small dataset of one style can narrow the model's range. A dataset's mistakes are also imitated: Lesson 07 is about building one.

---

## 7. Hands-On Lab: Mask, Check, Train

**Goal.** By the end you will have built labels by hand, checked a real chat template for which tokens are scored, found a boundary bug on real data, computed the three loss denominators, and run your own small SFT with and without the prompt mask.

**Setup.** Step 1 is standard-library Python (Run button). Steps 2 to 4 need `torch` and `transformers` and, for steps 3 and 4, `databricks-dolly-15k` (13 MB); use a virtual environment.

### Step 1: labels and denominators

Run the program of Section 4. Then change the constructed losses to `micro = [[2.0, 2.0, 2.0], [1.0] * 6]` and predict the three averages before running.

### Change one thing and predict

With micro-batch B shortened to 6 tokens at loss 1.0, **predict** the mean over all tokens, the average of the two micro-batch means, and the weight ratio between the tokens of A and B.

<details>
<summary>Answer</summary>

There are 9 tokens: three at 2.0 and six at 1.0, so the mean over all tokens is $(6 + 6)/9 = 1.333$. The average of the two micro-batch means is still $(2.0 + 1.0)/2 = 1.500$, since each micro-batch mean is unchanged. The weights are $1/(3 \cdot 2) = 0.167$ for A and $1/(6 \cdot 2) = 0.083$ for B, a ratio of 2 to 1 (the ratio equals the ratio of the micro-batch lengths). The naive average is therefore wrong by an amount that depends on how unequal the micro-batches are, and with real data the lengths vary much more than 3 against 6.
</details>

### Step 2: your template

Run Section 5, step 1 for another chat model whose tokenizer is on your disk (for example `TinyLlama/TinyLlama-1.1B-Chat-v1.0`, whose template is different). Report the share of tokens that get a label and what the template added that you did not write.

### Step 3: the boundary

Run Section 5, step 2. Add a fourth layout of your own (for example `Response:` followed by two spaces) and count how many of the 200 pairs keep the prefix.

### Step 4: your own fine-tune

Run Section 5, step 4. Then change `epochs=3` to `epochs=1` and record the held-out response loss and the stop count; then to `epochs=6`. Where is the loss lowest, and is the lowest held-out response loss the same epoch count that gives the best-looking generations? (LIMA found that perplexity did not track generation quality.)

### Stretch

Fine-tune on 50 pairs instead of 200 for the same number of steps and see whether the stop count changes. Is format learned from fewer examples than the loss needs? No solution is given.

### What you should have noticed

The mask is a one-line change that a run cannot reveal as wrong, so print the scored tokens. The shape of the answer, including its end, is learned from very little data; the model's knowledge does not change. The numbers that matter are measured on held-out pairs, and the loss alone does not say when to stop.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The fine-tuned model answers well and then keeps going.</b></summary>

**Situation.** After SFT the answers look right, but they run on until the length limit, sometimes writing a new "Instruction:" line.

**Question.** What do you check?

**Answer.** Whether the training examples ended with the stop token and whether that position carried a label (the last label of every example must be the stop token, not -100). Next, whether the server stops on that token (Lesson 00's Llama 3 Instruct has two stop ids in its generation config). Then whether the prompt format at serving time is exactly the training format: a model trained on a template only stops reliably inside it.
</details>

<details>
<summary><b>Checkpoint 2: The held-out loss gets worse while the samples get better.</b></summary>

**Situation.** After epoch 2 the validation loss rises, but reviewers prefer epoch 6.

**Question.** Which do you trust?

**Answer.** Neither blindly. InstructGPT saw the same pattern (validation loss overfit after one epoch, preference ratings kept improving) and chose checkpoints by reward-model score; LIMA found perplexity uncorrelated with quality and chose by hand on a small dev set. Keep a fixed held-out set of prompts, score them with the measure that matters (a human check, a reward model or a task metric) and use the loss only to detect divergence.
</details>

<details>
<summary><b>Checkpoint 3: The model got worse at something it used to do.</b></summary>

**Situation.** A base model that answered general-knowledge questions now refuses or invents answers after SFT on a narrow customer-support set.

**Question.** What are the likely causes and the first check?

**Answer.** A narrow set shifts the output distribution toward its style, and a high learning rate or many epochs makes the shift larger. The first check is a fixed general battery, run before and after, on the same prompts. InstructGPT mixed pretraining data into some runs to limit such regressions (10% in the SFT stage that initialises RLHF) and Llama 3 used low learning rates for a few thousand steps. Lower the rate, reduce the epochs, add diverse data, and consider parameter-efficient methods (Lesson 12).
</details>

---

## Key takeaways

- **What is SFT?** The pretraining cross-entropy on instruction-response pairs, with every prompt position set to -100 so only the response (and its stop token) is scored.
- **How much data does it need?** Few: InstructGPT's SFT set had about 13,000 prompts, LIMA fine-tuned a 65B model on 1,000, and the run here used 200 pairs for 75 steps on GPT-2, taking held-out response loss from 3.094 to 2.856 and stops from 0 of 12 to 11 of 12.
- **Why does the prompt boundary matter?** Because masking `len(prompt_ids)` tokens is wrong when the prompt ends in a space: 0 of 200 pairs kept the prompt as a prefix of the full text, against 200 of 200 with the space moved to the answer.
- **Which tokens carry loss in a chat, and why the stop token?** Only the assistant turns including their end marker: 12 of 62 tokens (19%) in a two-turn Qwen chat, because the template adds a system prompt and role markers; the end marker is what teaches the model to stop (trained without it, the held-out stop count was 0 of 12 and the loss on the stop token rose to 7.502).
- **Why does the loss denominator matter?** Averaging micro-batch means gave 1.500 where the token mean was 1.200 and weighted short answers four times as much; Tulu 3 used a sum loss with a lower learning rate.
- **Is held-out loss the right stopping rule?** Not alone: InstructGPT's SFT overfit the validation loss after one epoch yet improved in preference, and LIMA found perplexity uncorrelated with quality.
- **Did masking the prompt change the real run?** It changed the prompt loss (4.781 masked against 2.616 on all tokens) but not the held-out response loss (2.856 against 2.859) or the stops (11 of 12 for both).
- **What does SFT leave alone?** The model's knowledge: the tuned GPT-2 answered in one sentence and stopped, but called a sea snail a genus of itself.

## Glossary: terms in one line

- **SFT (supervised fine-tuning)**: continued training on instruction-response pairs with loss counted only on the response.
- **label mask / ignore index**: setting a label to -100 so the loss skips that position.
- **chat template**: the string layout (roles, markers, system prompt) a chat model was trained on.
- **end-of-turn token**: the special token that ends an assistant message, which SFT teaches the model to emit.
- **sum loss**: adding the per-token losses without dividing by their number, so every token weighs the same.
- **gradient accumulation**: summing the gradients of several micro-batches before one optimiser step.
- **Superficial Alignment Hypothesis**: the claim that knowledge comes from pretraining and alignment teaches format.
- **catastrophic forgetting**: loss of earlier abilities after fine-tuning on a narrow set.

---

## Further Reading & Sources

All of these were opened for this lesson.

- [Training language models to follow instructions with human feedback (Ouyang et al., 2022)](https://arxiv.org/abs/2203.02155) - Section 3.2 (data sizes), Section 3.5 and Appendix C (SFT settings, validation loss against RM score).
- [LIMA: Less Is More for Alignment (Zhou et al., 2023)](https://arxiv.org/abs/2305.11206) - Sections 2 and 3 (the Superficial Alignment Hypothesis, the training protocol, the end-of-turn token).
- [Finetuned Language Models Are Zero-Shot Learners (Wei et al., 2021)](https://arxiv.org/abs/2109.01652) - instruction tuning on 60+ datasets, ablations.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - Section 4.1.3 (SFT recipe: learning rate, steps) and 4.2 (data).
- [Tulu 3: Pushing Frontiers in Open Language Model Post-Training (Lambert et al., 2024)](https://arxiv.org/abs/2411.15124) - Section 4.3 (SFT hyperparameters, sum against mean loss).
- [databricks-dolly-15k](https://huggingface.co/datasets/databricks/databricks-dolly-15k) - the dataset used in Section 5, CC BY-SA 3.0.
- Models and tokenizers used: [openai-community/gpt2](https://huggingface.co/openai-community/gpt2) and [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct).

---

## Next

Continue to **[06-instruction-tuning](../06-instruction-tuning/README.md)** to see how SFT scales from a few hundred pairs to the mixtures used for released models.
