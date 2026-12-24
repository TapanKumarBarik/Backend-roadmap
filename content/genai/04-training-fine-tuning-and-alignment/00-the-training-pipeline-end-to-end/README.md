# The Training Pipeline End to End

> **Difficulty**: Intermediate | **Estimated Time**: 50m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the Training Pipeline:**
> **A chat assistant is a pretrained model plus a small amount of extra training, and the stage a checkpoint has reached is something you can measure, not something you can read off its name.** Pretraining teaches a model to continue text, using almost all of the compute. Post-training (supervised fine-tuning, then preference tuning) turns a text continuer into something that answers, and in the one case where the numbers were published it cost under 2% of the pretraining compute. Because every stage keeps the same architecture and the same tensor shapes, no shape check, size check or file name can tell you which stage you loaded. What you can test is behaviour, in the prompt format you will serve, and the same weights behave very differently in another format.

---

After this lesson you can name the stages that turn random weights into an assistant and say what data and objective each one uses, put the published cost of each stage next to the others, read the files of a base and an instruct checkpoint and then test their behaviour, and explain why neither check is enough on its own and why the prompt format belongs in the test. The numbers come from three papers (GPT-3, InstructGPT, Llama 3), from the configuration files of four public checkpoints and from programs you can run yourself.

## 1. The question this lesson answers

You download a language model with a name like `Qwen2.5-0.5B` and another called `Qwen2.5-0.5B-Instruct`. They have the same number of parameters (494,032,768), the same 290 tensors with the same shapes, the same architecture class and the same tokenizer vocabulary. One of them answers a question and stops. What exactly was done to the second one, how much did it cost compared with building the first, and how do you check which one you have before you put it behind a chat endpoint?

The rest of this track is a tour of the answer, one stage at a time: pretraining (Lessons 01 to 04), supervised fine-tuning (05 to 07), preference tuning (08 to 11), cheap ways to run those updates (12 to 14), shrinking the result for serving (15) and the decision of whether to train at all (16). This lesson draws the whole map once, so that each later lesson has a place on it.

---

## 2. Visual Mental Models: Four Stages and Where Each One Shows

### The pipeline

Every popular assistant is the end of a chain, not one training run. The chain below is the one described for InstructGPT (Ouyang et al., 2022) and, with the reinforcement-learning step replaced by a simpler preference loss, for Llama 3 (Meta, 2024).

```mermaid
flowchart TD
    A["Random weights"] -- "next-token loss on trillions of tokens" --> B["Base model"]
    B -- "supervised fine-tuning on written answers" --> C["Instruct model"]
    C -- "preference tuning: RLHF or DPO" --> D["Chat / aligned model"]
    D -- "optional: LoRA, quantization" --> E["Served checkpoint"]
```

Read the arrows as four different training runs with four different kinds of data:

- **Pretraining** (random weights to base model) reads raw text and minimises the cross-entropy of the next token. Nobody writes labels; the text is its own label. GPT-3 read 300 billion tokens; Llama 3 405B read 15.6 trillion.
- **Supervised fine-tuning (SFT)** (base to instruct) reads pairs of an instruction and a response that a person, or a stronger model, wrote. The loss is the same next-token cross-entropy, but computed only on the response, and the data is tiny: the InstructGPT paper's SFT set held about 13,000 prompts.
- **Preference tuning** (instruct to chat) reads comparisons: for one prompt, which of two answers is better. RLHF trains a reward model on the comparisons and then optimises the policy against it; DPO skips the reward model and optimises a loss written directly on the pairs. Llama 3 used DPO; InstructGPT used PPO.
- **Efficiency steps** (to a served checkpoint) do not add a capability. LoRA changes which parameters are trained in the stages above, and quantization changes the numeric precision of the finished weights.

### Four words that are not synonyms

- A **foundation model** is a role: any large model trained on broad data that others build on. It can be at any stage.
- A **base model** is a stage: pretraining and nothing else. It is a very good text continuer.
- An **instruct model** or **chat model** has had SFT (usually also preference tuning) and responds to a turn-structured prompt, then stops.
- Llama 3's paper uses **post-training** for "any model training that happens outside of pre-training", which covers both of the last two stages.

### Where the stage shows, and where it does not

```mermaid
flowchart TD
    W["config.json: layers, widths, vocab"] -- "identical across stages" --> X["same shapes, same file size"]
    T["tokenizer_config.json: chat template, eos token"] -- "often differs" --> Y["a hint, not proof"]
    G["generation_config.json: eos list, sampling defaults"] -- "often differs" --> Y
    V["the weights themselves"] -- "every tensor moves a little" --> Z["no shape check sees it"]
    Y --> B["behaviour test: does it answer and stop?"]
    Z --> B
```

The top row is the trap: the two Qwen checkpoints agree on every number a loader looks at. The stage lives in the values of the weights and in a few small settings that are easy to copy wrongly. Section 5 measures all of it on real files.

---

## 3. Worked Example: Reading the Stage Off Two Checkpoints

> [!NOTE]
> **A constructed scenario, not a real incident.** It names no company and claims no loss. Every number below is produced by the programs in Sections 4 and 5, run on public files.

**Setup (assumptions).** A team keeps a model registry. An entry says only `Qwen2.5-0.5B` or `Qwen2.5-0.5B-Instruct` and the number of parameters. A deploy script checks that the weights load, that the tensor count is 290 and that the shapes match the architecture. Someone changes the registry entry from the instruct repository to the base repository, perhaps because both look the same in a list.

**What the loader check sees.** Nothing. Both repositories have 290 tensors, identical names, identical shapes and 494,032,768 parameters. The check passes.

**What is different, computed.** Comparing the two safetensors files tensor by tensor (Section 5, step 2), 97.9% of the individual numbers differ, and the whole change has a relative size of 4.18%: if you treat all weights as one long vector, the instruct vector is about 4% of its own length away from the base vector. That is a small move, spread over every tensor. No single file, key or shape marks it.

**What the metadata says.** The tokenizer configuration of the instruct repository names `<|im_end|>` as its end-of-sequence token; the base repository names `<|endoftext|>`. The generation configurations differ in the same way and also in sampling defaults. These are real differences, but a registry that copies the tokenizer files from one checkpoint to the other loses them, and the weights then run under the wrong settings.

**What the behaviour says.** Run the same six instructions greedily, in the plain `Instruction: ... Response:` format and in the checkpoint's chat template, with the stop tokens set properly, and count how many answers end by themselves (Section 5, step 3). The result is not what the names predict. In the plain format the base model ended 4 of 6 answers within 100 new tokens and 6 of 6 within 300, while the instruct model ended 0 of 6 within 100. In its chat template the instruct model ended 3 of 6 within 100 and 6 of 6 within 300. Whether a reply ends belongs to the format at least as much as to the stage. A checkpoint that never emits its stop token produces the full length limit, which in a product is a reply that rambles until it is cut off.

**What goes wrong, and the fix.** The flaw is trusting a proxy (name, size, shape) for a property that only shows in values and behaviour. Checks that do not catch it: a shape check, a parameter count, a successful load. A check that does: a fixed battery of instructions, run greedily in the exact prompt format the server will send and with a budget of a few times the expected answer length, that fails the deploy if too few answers end by themselves. It is cheap enough to run on every promotion.

One honest complication, which Section 5 also measures: the *base* Qwen checkpoint is not as helpless as GPT-2. Given a plain `Instruction: ... Response:` prompt it writes an email, and all six answers end on their own within 300 tokens. So the behaviour test must be calibrated per model family and per format; "a base model cannot follow instructions" is a statement about some base models, not a law.

---

## 4. Runnable Python Example: What Each Stage Costs, and What the Metadata Can Tell You

Both programs use only the standard library, so the Run button on them works in your browser. The output shown was pasted from a run.

### Program 1: the budget ledger (`stage_budget.py`)

Compute is counted in petaflop/s-days, as in the GPT-3 paper: one petaflop/s sustained for a day is $10^{15} \times 86{,}400 = 8.64 \times 10^{19}$ floating-point operations. The usual rule for dense Transformers is 6 FLOPs per parameter per training token (two for the forward pass, four for the backward pass). The program first checks that the rule reproduces GPT-3's published pretraining figure, then sets the two post-training figures reported for InstructGPT beside it.

```python
# What each stage costs: numbers from the InstructGPT paper (Ouyang et al., 2022) and the GPT-3 paper (Brown et al., 2020)
PF_DAY = 8.64e19                      # one petaflop/s-day in FLOPs (the GPT-3 paper's appendix D uses this)

# 1. Re-derive GPT-3's pretraining compute from the usual rule: 6 FLOPs per parameter per token
params, tokens = 174.6e9, 300e9           # 174,600 million parameters as listed in the paper's appendix table
flops = 6 * params * tokens
print(f"6 * N * D = {flops:.3e} FLOPs = {flops / PF_DAY:,.0f} petaflop/s-days   (GPT-3 paper's table: 3,640)")

# 2. The post-training runs reported for the 175B model
stages = [("pretraining (GPT-3 175B)", 3640.0),
          ("SFT, 175B", 4.9),
          ("RLHF with PPO-ptx, 175B", 60.0)]
base = stages[0][1]
print()
for name, pf in stages:
    share = "" if pf == base else f"{100 * pf / base:6.2f}% of pretraining"
    print(f"{name:<28}{pf:>9,.1f} pf/s-days   {share}")
post = sum(pf for _, pf in stages[1:])
print(f"{'SFT + RLHF together':<28}{post:>9,.1f} pf/s-days   {100 * post / base:6.2f}% of pretraining")

# 3. Data sizes: very different units, so compare only what is comparable
sft_prompts, rm_prompts, ppo_prompts = 13_000, 33_000, 31_000
print()
print(f"pretraining reads {tokens:.0e} tokens; the SFT set is about {sft_prompts:,} prompts with written answers")
print(f"if each SFT example were 500 tokens (an assumption), SFT data = {sft_prompts * 500:,} tokens = "
      f"{100 * sft_prompts * 500 / tokens:.4f}% of the pretraining tokens")
print(f"prompts per stage (SFT / reward model / PPO): {sft_prompts:,} / {rm_prompts:,} / {ppo_prompts:,}")
```

**Output:**

```text
6 * N * D = 3.143e+23 FLOPs = 3,637 petaflop/s-days   (GPT-3 paper's table: 3,640)

pretraining (GPT-3 175B)      3,640.0 pf/s-days   
SFT, 175B                         4.9 pf/s-days     0.13% of pretraining
RLHF with PPO-ptx, 175B          60.0 pf/s-days     1.65% of pretraining
SFT + RLHF together              64.9 pf/s-days     1.78% of pretraining

pretraining reads 3e+11 tokens; the SFT set is about 13,000 prompts with written answers
if each SFT example were 500 tokens (an assumption), SFT data = 6,500,000 tokens = 0.0022% of the pretraining tokens
prompts per stage (SFT / reward model / PPO): 13,000 / 33,000 / 31,000
```

The 6ND rule gives 3,637 against the paper's 3,640, so the rule is good to a tenth of a per cent for this model. The InstructGPT paper reports 4.9 petaflop/s-days for its 175B SFT run and 60 for its 175B PPO-ptx run (PPO with pretraining gradients mixed in), so together the two post-training stages cost 1.78% of what pretraining cost, even though 16 epochs of SFT and 256,000 PPO episodes are not small jobs. The 500-token example length is an assumption of this program, not a number from the paper; the 13,000, 33,000 and 31,000 prompt counts are the paper's.

### Program 2: how far can metadata take you? (`stage_signals.py`)

The four checkpoints below are the ones read in Section 5. For each, two signals are taken from the tokenizer configuration: whether a chat template exists, and whether the end-of-sequence token is a *turn-end* token (`<|eot_id|>` or `<|im_end|>`) rather than a document-end token. The verdict function is deliberately honest: when the signals disagree it does not guess.

```python
# Metadata signals that hint at a checkpoint's stage, read from the four checkpoints' own files
# (values copied from tokenizer_config.json / config.json of each repository; see the CLI section)
CHECKPOINTS = {
    "Meta-Llama-3-8B":           {"chat_template": False, "eos_token": "<|end_of_text|>", "config_eos": 128001},
    "Meta-Llama-3-8B-Instruct":  {"chat_template": True,  "eos_token": "<|eot_id|>",      "config_eos": 128009},
    "Qwen2.5-0.5B":              {"chat_template": True,  "eos_token": "<|endoftext|>",   "config_eos": 151643},
    "Qwen2.5-0.5B-Instruct":     {"chat_template": True,  "eos_token": "<|im_end|>",      "config_eos": 151645},
}
TURN_END = {"<|eot_id|>", "<|im_end|>"}        # tokens that end one chat turn rather than a whole document

def signals(meta):
    return {
        "template says instruct": meta["chat_template"],
        "eos is a turn-end token": meta["eos_token"] in TURN_END,
    }

def verdict(sig):
    votes = list(sig.values())
    if all(votes):
        return "instruct (metadata agrees)"
    if not any(votes):
        return "base (metadata agrees)"
    return "AMBIGUOUS: run a behaviour test"

for name, meta in CHECKPOINTS.items():
    sig = signals(meta)
    flags = "  ".join(f"{'Y' if v else 'n'}" for v in sig.values())
    print(f"{name:<26} template/turn-end-eos: {flags}   -> {verdict(sig)}")
```

**Output:**

```text
Meta-Llama-3-8B            template/turn-end-eos: n  n   -> base (metadata agrees)
Meta-Llama-3-8B-Instruct   template/turn-end-eos: Y  Y   -> instruct (metadata agrees)
Qwen2.5-0.5B               template/turn-end-eos: Y  n   -> AMBIGUOUS: run a behaviour test
Qwen2.5-0.5B-Instruct      template/turn-end-eos: Y  Y   -> instruct (metadata agrees)
```

For the Llama 3 pair the two signals agree and are right. For the Qwen pair, the *base* repository ships a chat template, so a rule such as "reject any checkpoint without a chat template" would let the Qwen base model through. Metadata narrows the question; it does not close it.

---

## 5. Practical CLI Workflows: Reading Stages Off Real Checkpoints

These commands were run on this machine on 2026-12-24 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1. The Llama 3 repositories are the public mirrors `NousResearch/Meta-Llama-3-8B` and `...-Instruct` (the original is gated); only their small JSON files were downloaded. The Qwen repositories are `Qwen/Qwen2.5-0.5B` and `Qwen/Qwen2.5-0.5B-Instruct`, downloaded in full (about 1 GB each).

### Step 1: diff the small files

The first tool is a plain key-by-key diff of the three JSON files that ship with every checkpoint. It needs only the standard library, once the files are on disk.

```python
import json, glob, os

HUB = os.path.expanduser("~/.cache/huggingface/hub")

def load(repo):
    d = glob.glob(f"{HUB}/models--{repo.replace('/', '--')}/snapshots/*/")[0]
    return {f: json.load(open(d + f, encoding="utf8"))
            for f in ("config.json", "generation_config.json", "tokenizer_config.json")}

def diff(a, b):
    rows = []
    for k in sorted(set(a) | set(b)):
        if k in ("chat_template", "added_tokens_decoder"):
            va = "present" if k in a else "absent"
            vb = "present" if k in b else "absent"
        else:
            va, vb = a.get(k, "<missing>"), b.get(k, "<missing>")
        if va != vb:
            rows.append((k, va, vb))
    return rows

for base, inst in [("NousResearch/Meta-Llama-3-8B", "NousResearch/Meta-Llama-3-8B-Instruct"),
                   ("Qwen/Qwen2.5-0.5B", "Qwen/Qwen2.5-0.5B-Instruct")]:
    A, B = load(base), load(inst)
    print(f"== {base}  vs  {inst}")
    for f in A:
        rows = diff(A[f], B[f])
        if not rows:
            print(f"  {f}: identical")
        for k, va, vb in rows:
            print(f"  {f}: {k}: {str(va)[:40]}  ->  {str(vb)[:40]}")
```

**Output:**

```text
== NousResearch/Meta-Llama-3-8B  vs  NousResearch/Meta-Llama-3-8B-Instruct
  config.json: eos_token_id: 128001  ->  128009
  generation_config.json: eos_token_id: 128001  ->  [128001, 128009]
  tokenizer_config.json: chat_template: absent  ->  present
  tokenizer_config.json: eos_token: <|end_of_text|>  ->  <|eot_id|>
== Qwen/Qwen2.5-0.5B  vs  Qwen/Qwen2.5-0.5B-Instruct
  config.json: eos_token_id: 151643  ->  151645
  config.json: max_window_layers: 24  ->  21
  config.json: transformers_version: 4.40.1  ->  4.43.1
  config.json: use_mrope: False  ->  <missing>
  generation_config.json: do_sample: False  ->  True
  generation_config.json: eos_token_id: 151643  ->  [151645, 151643]
  generation_config.json: max_new_tokens: 2048  ->  <missing>
  generation_config.json: pad_token_id: <missing>  ->  151643
  generation_config.json: repetition_penalty: <missing>  ->  1.1
  generation_config.json: temperature: <missing>  ->  0.7
  generation_config.json: top_k: <missing>  ->  20
  generation_config.json: top_p: <missing>  ->  0.8
  tokenizer_config.json: eos_token: <|endoftext|>  ->  <|im_end|>
```

The only things that change for the Llama 3 pair are the end-of-sequence settings and the presence of a chat template. The architecture numbers (`hidden_size`, `num_hidden_layers`, `vocab_size` and the rest) are identical. For the Qwen pair, the chat template is present in both repositories (which is why Program 2 could not decide), the end-of-sequence token differs, and the instruct repository also ships sampling defaults (temperature 0.7, top-p 0.8, top-k 20, repetition penalty 1.1) that the base one does not; a serving stack that reads `generation_config.json` will behave differently without any change to the weights.

### Step 2: compare the weights

```python
import glob, os, math
from safetensors import safe_open

HUB = os.path.expanduser("~/.cache/huggingface/hub")
def path(r): return glob.glob(f"{HUB}/models--{r.replace('/','--')}/snapshots/*/model.safetensors")[0]
a = safe_open(path("Qwen/Qwen2.5-0.5B"), "pt"); b = safe_open(path("Qwen/Qwen2.5-0.5B-Instruct"), "pt")
ka, kb = set(a.keys()), set(b.keys())
print("tensors base/instruct:", len(ka), len(kb), " same names:", ka == kb)
print("all shapes identical:", all(a.get_slice(k).get_shape() == b.get_slice(k).get_shape() for k in ka))
tot = changed = 0; dn = bn = 0.0; rows = []
for k in sorted(ka):
    x, y = a.get_tensor(k).float(), b.get_tensor(k).float()
    tot += x.numel(); changed += int((x != y).sum())
    d, s = (x - y).norm().item(), x.norm().item()
    dn += d * d; bn += s * s; rows.append((d / s, k))
print(f"parameters: {tot:,}   entries that differ: {changed:,} ({100*changed/tot:.1f}%)")
print(f"relative size of the whole change: ||instruct - base|| / ||base|| = {math.sqrt(dn/bn):.4f}")
rows.sort()
print("smallest relative change:", [(f"{r:.4f}", k) for r, k in rows[:2]])
print("largest relative change: ", [(f"{r:.4f}", k) for r, k in rows[-2:]])
```

**Output:**

```text
tensors base/instruct: 290 290  same names: True
all shapes identical: True
parameters: 494,032,768   entries that differ: 483,818,305 (97.9%)
relative size of the whole change: ||instruct - base|| / ||base|| = 0.0418
smallest relative change: [('0.0002', 'model.layers.23.self_attn.v_proj.bias'), ('0.0007', 'model.layers.20.self_attn.v_proj.bias')]
largest relative change:  [('0.1051', 'model.layers.22.self_attn.q_proj.weight'), ('0.1116', 'model.embed_tokens.weight')]
```

Post-training touched essentially every number (97.9% differ) but by a small amount: the whole change is 4.18% of the size of the base weights, and the largest per-tensor change is 11.2% (the embedding matrix). That is the quantitative meaning of "a small amount of extra training": a short walk away from the pretrained point, not a new model. (For this checkpoint pair we do not know exactly what post-training was applied; the Qwen2.5 report describes SFT followed by offline and online reinforcement learning, so the 4.18% is the total of all of it.)

### Step 3: the behaviour test

The two checks above are free. The one that decides is a behaviour test. This program (it needs `torch` and `transformers`, so it is a plain block, not a Run-button block) feeds six instructions to each model greedily, for at most 100 new tokens, with the checkpoint's own stop tokens enabled, and counts how many answers end by themselves. GPT-2 gets the plain `Instruction: ... Response:` format because it has no chat template; the Qwen models are tried with both the plain format and their chat template. The last column counts answers that contain a made-up `Instruction:` turn; it was 0 everywhere and is shown only because the program printed it.

```python
import torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.manual_seed(0)
print("torch", torch.__version__, "transformers", transformers.__version__)
TASKS = [
 "Write a short, polite email to a colleague asking to reschedule tomorrow's meeting to Thursday.",
 "Summarize the plot of Romeo and Juliet in two sentences.",
 "Give three tips for writing a clear commit message.",
 "Translate 'Where is the train station?' into French.",
 "Explain what a hash table is to a beginner in one paragraph.",
 "List the days of the week in order.",
]
MAXNEW = 100
def run(name, mode):
    tok = AutoTokenizer.from_pretrained(name)
    model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
    stops = {tok.eos_token_id}
    if "Qwen" in name:
        stops |= {tok.convert_tokens_to_ids("<|im_end|>"), tok.convert_tokens_to_ids("<|endoftext|>")}
    stopped = 0; lens = []; fake_turn = 0
    for t in TASKS:
        if mode == "plain":
            prompt = f"Instruction: {t}\nResponse:"
        else:
            prompt = tok.apply_chat_template([{"role":"user","content":t}], tokenize=False, add_generation_prompt=True)
        ids = tok(prompt, return_tensors="pt")
        with torch.no_grad():
            out = model.generate(**ids, max_new_tokens=MAXNEW, do_sample=False, eos_token_id=list(stops), pad_token_id=tok.eos_token_id)
        new = out[0, ids["input_ids"].shape[1]:].tolist()
        hit = any(i in stops for i in new)
        stopped += hit
        lens.append(len(new))
        text = tok.decode(new, skip_special_tokens=True)
        if "Instruction:" in text or "\nResponse:" in text:
            fake_turn += 1
    print(f"{name:<28} prompt={mode:<5} stopped on its own: {stopped}/{len(TASKS)}  new tokens per task: {lens}  wrote a fake 'Instruction:' turn: {fake_turn}")
for name, mode in [("gpt2","plain"),("Qwen/Qwen2.5-0.5B","plain"),("Qwen/Qwen2.5-0.5B","chat"),("Qwen/Qwen2.5-0.5B-Instruct","plain"),("Qwen/Qwen2.5-0.5B-Instruct","chat")]:
    run(name, mode)
```

**Output:**

```text
torch 2.16.0+cpu transformers 5.27.1
gpt2                         prompt=plain stopped on its own: 0/6  new tokens per task: [100, 100, 100, 100, 100, 100]  wrote a fake 'Instruction:' turn: 0
Qwen/Qwen2.5-0.5B            prompt=plain stopped on its own: 4/6  new tokens per task: [100, 56, 79, 15, 100, 14]  wrote a fake 'Instruction:' turn: 0
Qwen/Qwen2.5-0.5B            prompt=chat  stopped on its own: 5/6  new tokens per task: [70, 56, 100, 52, 87, 40]  wrote a fake 'Instruction:' turn: 0
Qwen/Qwen2.5-0.5B-Instruct   prompt=plain stopped on its own: 0/6  new tokens per task: [100, 100, 100, 100, 100, 100]  wrote a fake 'Instruction:' turn: 0
Qwen/Qwen2.5-0.5B-Instruct   prompt=chat  stopped on its own: 3/6  new tokens per task: [100, 66, 100, 22, 100, 64]  wrote a fake 'Instruction:' turn: 0
```

Read this table with care, because a budget of 100 tokens is a confound: an email or a paragraph about hash tables is longer than that, so "did not stop" may mean "was still writing". GPT-2 never stops in any task (six lengths of exactly 100). The Qwen instruct model in its plain format also reaches 100 on every task. To separate "still writing" from "never stops", the tasks that hit the limit were rerun with a budget of 300 tokens.

```python
import torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_num_threads(2); torch.manual_seed(0)
TASKS = [
 "Write a short, polite email to a colleague asking to reschedule tomorrow's meeting to Thursday.",
 "Summarize the plot of Romeo and Juliet in two sentences.",
 "Give three tips for writing a clear commit message.",
 "Translate 'Where is the train station?' into French.",
 "Explain what a hash table is to a beginner in one paragraph.",
 "List the days of the week in order.",
]
MAXNEW = 300
RUNS = [("gpt2", "plain", [0, 3]), ("Qwen/Qwen2.5-0.5B", "plain", [0, 4]), ("Qwen/Qwen2.5-0.5B", "chat", [2]),
        ("Qwen/Qwen2.5-0.5B-Instruct", "chat", [0, 2, 4])]
for name, mode, idx in RUNS:
    tok = AutoTokenizer.from_pretrained(name)
    model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
    stops = {tok.eos_token_id}
    if "Qwen" in name:
        stops |= {tok.convert_tokens_to_ids("<|im_end|>"), tok.convert_tokens_to_ids("<|endoftext|>")}
    for i in idx:
        t = TASKS[i]
        prompt = (f"Instruction: {t}\nResponse:" if mode == "plain" else
                  tok.apply_chat_template([{"role": "user", "content": t}], tokenize=False, add_generation_prompt=True))
        ids = tok(prompt, return_tensors="pt")
        with torch.no_grad():
            out = model.generate(**ids, max_new_tokens=MAXNEW, do_sample=False, eos_token_id=list(stops), pad_token_id=tok.eos_token_id)
        new = out[0, ids["input_ids"].shape[1]:].tolist()
        print(f"{name:<28} prompt={mode:<5} task {i + 1}: stopped={any(x in stops for x in new)} after {len(new)} new tokens", flush=True)
```

**Output:**

```text
gpt2                         prompt=plain task 1: stopped=False after 300 new tokens
gpt2                         prompt=plain task 4: stopped=False after 300 new tokens
Qwen/Qwen2.5-0.5B            prompt=plain task 1: stopped=True after 137 new tokens
Qwen/Qwen2.5-0.5B            prompt=plain task 5: stopped=True after 120 new tokens
Qwen/Qwen2.5-0.5B            prompt=chat  task 3: stopped=False after 300 new tokens
Qwen/Qwen2.5-0.5B-Instruct   prompt=chat  task 1: stopped=True after 132 new tokens
Qwen/Qwen2.5-0.5B-Instruct   prompt=chat  task 3: stopped=True after 235 new tokens
Qwen/Qwen2.5-0.5B-Instruct   prompt=chat  task 5: stopped=True after 212 new tokens
```

Putting both runs together (a task counts as stopped if it ended within 300 tokens; the cells marked "100 only" were not extended):

| Checkpoint and format | Stopped on its own |
| :--- | :--- |
| GPT-2, plain | 0 of 6 within 100 tokens; the two tasks extended to 300 still did not stop |
| Qwen2.5-0.5B (base), plain | 6 of 6 (4 within 100, two more at 137 and 120 tokens) |
| Qwen2.5-0.5B (base), chat template | 5 of 6 (task 3 still going after 300 tokens) |
| Qwen2.5-0.5B-Instruct, plain | 0 of 6 within 100 tokens (100 only) |
| Qwen2.5-0.5B-Instruct, chat template | 6 of 6 (3 within 100, three more at 132, 235 and 212 tokens) |

Three conclusions, and one thing this test does not show. GPT-2, a base model from 2019, never produces a stop token on an instruction. The Qwen base model *does* stop, and writes plausible answers, in the plain format; its report says its pretraining data included synthetic data and quality scores from post-trained models, which may be related but was not tested here. The Qwen instruct model stops reliably only in the format it was post-trained on: handed the plain format it never stopped within 100 tokens, which is exactly the failure a serving stack produces when it sends the wrong template. What the test does not show is quality: stopping and writing an email are not the same as writing a good, truthful or safe one, and a six-task battery in one language says nothing about the rest.

### Step 4: one instruction, side by side

The same email instruction (Section 3's prompt) run greedily for 45 new tokens under four conditions. The "NLL" line is the mean negative log-likelihood, in nats per token, that each model assigns to one fixed reference email I wrote (30 tokens: "Hi Sam, I hope you are well. Could we move tomorrow's meeting to Thursday? Please let me know what time suits you. Thanks, Alex"). It is a weak measure, because it scores one particular wording; it is shown to make that point. This is also a plain block (it needs `torch` and `transformers`).

```python
import torch, transformers, math
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.manual_seed(0)
print("torch", torch.__version__, "transformers", transformers.__version__)
INSTR = "Write a short, polite email to a colleague asking to reschedule tomorrow's meeting to Thursday."
REF = "Hi Sam, I hope you are well. Could we move tomorrow's meeting to Thursday? Please let me know what time suits you. Thanks, Alex"
plain = f"Instruction: {INSTR}\nResponse:"

def run(name, chat):
    tok = AutoTokenizer.from_pretrained(name)
    model = AutoModelForCausalLM.from_pretrained(name, torch_dtype=torch.float32).eval()
    n = sum(p.numel() for p in model.parameters())
    if chat:
        prompt = tok.apply_chat_template([{"role":"user","content":INSTR}], tokenize=False, add_generation_prompt=True)
    else:
        prompt = plain
    ids = tok(prompt, return_tensors="pt")
    with torch.no_grad():
        out = model.generate(**ids, max_new_tokens=45, do_sample=False, pad_token_id=tok.eos_token_id)
    gen = tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True)
    # NLL of the reference response given the prompt
    ref_ids = tok(" " + REF if not chat else REF, return_tensors="pt", add_special_tokens=False)["input_ids"]
    full = torch.cat([ids["input_ids"], ref_ids], dim=1)
    with torch.no_grad():
        logits = model(full).logits
    lp = torch.log_softmax(logits[0, :-1].float(), -1)
    tgt = full[0, 1:]
    tok_lp = lp[torch.arange(len(tgt)), tgt][-ref_ids.shape[1]:]
    nll = -tok_lp.mean().item()
    return n, prompt, gen, nll, ref_ids.shape[1]

for name, chat in [("gpt2", False), ("Qwen/Qwen2.5-0.5B", False), ("Qwen/Qwen2.5-0.5B-Instruct", False), ("Qwen/Qwen2.5-0.5B-Instruct", True)]:
    n, prompt, gen, nll, k = run(name, chat)
    print("="*70)
    print(f"{name}  chat_template_used={chat}  params={n:,}")
    print("PROMPT:", repr(prompt))
    print("GREEDY CONTINUATION:", repr(gen))
    print(f"mean NLL of the reference email ({k} tokens): {nll:.3f} nats = perplexity {math.exp(nll):.1f}")
```

**Output:**

```text
torch 2.16.0+cpu transformers 5.27.1
======================================================================
gpt2  chat_template_used=False  params=124,439,808
PROMPT: "Instruction: Write a short, polite email to a colleague asking to reschedule tomorrow's meeting to Thursday.\nResponse:"
GREEDY CONTINUATION: " I'm sorry, but I'm not sure how to respond to your email. I'm not sure how to respond to your email.\nI'm sorry, but I'm not sure how to respond to your email. I"
mean NLL of the reference email (30 tokens): 2.656 nats = perplexity 14.2
======================================================================
Qwen/Qwen2.5-0.5B  chat_template_used=False  params=494,032,768
PROMPT: "Instruction: Write a short, polite email to a colleague asking to reschedule tomorrow's meeting to Thursday.\nResponse:"
GREEDY CONTINUATION: " Dear [Colleague's Name],\n\nI hope this email finds you well. I wanted to follow up on our scheduled meeting today, but I was unable to make it due to unforeseen circumstances. I would like to reschedule"
mean NLL of the reference email (30 tokens): 2.159 nats = perplexity 8.7
======================================================================
Qwen/Qwen2.5-0.5B-Instruct  chat_template_used=False  params=494,032,768
PROMPT: "Instruction: Write a short, polite email to a colleague asking to reschedule tomorrow's meeting to Thursday.\nResponse:"
GREEDY CONTINUATION: " Dear [Colleague's Name],\n\nI hope this message finds you well. I wanted to follow up on our scheduled meeting today and let you know that we have some unforeseen circumstances that require us to reschedule it for Thursday"
mean NLL of the reference email (30 tokens): 2.145 nats = perplexity 8.5
======================================================================
Qwen/Qwen2.5-0.5B-Instruct  chat_template_used=True  params=494,032,768
PROMPT: "<|im_start|>system\nYou are Qwen, created by Alibaba Cloud. You are a helpful assistant.<|im_end|>\n<|im_start|>user\nWrite a short, polite email to a colleague asking to reschedule tomorrow's meeting to Thursday.<|im_end|>\n<|im_start|>assistant\n"
GREEDY CONTINUATION: "Subject: Request for Rescheduling of Meeting\n\nDear [Colleague's Name],\n\nI hope this message finds you well.\n\nI am writing to request that we reschedule our upcoming meeting on Tuesday at 10 AM to Thursday"
mean NLL of the reference email (30 tokens): 2.278 nats = perplexity 9.8
```

Three things stand out. GPT-2 reproduces the behaviour the old version of this lesson showed: a fluent, repetitive non-answer that never mentions Thursday. The Qwen base model already writes an email (it says it was "unable to make it", which is not what the instruction asked, but it is an email). And the instruct model under its chat template invents "Tuesday at 10 AM", a detail that is in neither the instruction nor the reference. The NLL column barely separates the Qwen variants (2.159, 2.145, 2.278): a likelihood on one reference answer does not measure instruction-following, which is why the stop-rate test above is the better gate.

---

## 6. Going Deeper: Recipes in Numbers

**Pretraining at the largest published scale.** The Llama 3 paper trains its 405B model on 15.6 trillion tokens with a stated budget of $3.8 \times 10^{25}$ FLOPs, using AdamW at a peak learning rate of $8 \times 10^{-5}$, a linear warm-up of 8,000 steps and a cosine decay to $8 \times 10^{-7}$ over 1,200,000 steps. The program in Section 4 gives the same order: $6 \times 405\times10^9 \times 15.6\times10^{12} = 3.79 \times 10^{25}$ FLOPs, or 438,750 petaflop/s-days, about 120 times GPT-3's 3,640. The paper then continues with a long-context stage (to 128K tokens) and a final annealing stage on the last 40 million tokens, so even "pretraining" has sub-stages.

**Post-training at the same scale.** Llama 3 does not use PPO. Per the paper's Section 4, a reward model is trained on preference data; the pretrained checkpoint is fine-tuned with SFT on a mix of human-written and rejection-sampled data (for each prompt, 10 to 30 outputs are sampled from the latest model and the reward model keeps the best); then DPO with $\beta = 0.1$ and a learning rate of $10^{-5}$ aligns it. The whole cycle is repeated for six rounds, each with fresh preference annotations and synthetic data from the latest model. For the largest models SFT uses a learning rate of $10^{-5}$ over 8.5K to 9K steps. Compare that with 1.2 million pretraining steps: post-training is orders of magnitude fewer optimizer steps.

**Why SFT can be so short.** InstructGPT's SFT used 16 epochs over about 13,000 prompts, with a cosine decay to 10% of the starting learning rate. The paper notes that the SFT models overfit the validation loss after one epoch, yet more epochs improved both the reward-model score and human preference ratings, so it selected checkpoints by reward-model score rather than by validation loss. That is a first hint of what Lesson 05 shows: the loss that SFT minimises is not the quantity that people care about.

**Pretraining is not always free of instructions.** The Qwen2.5 report says its 18-trillion-token pretraining data was filtered with Qwen2-Instruct models used as quality scorers and included synthetic maths, code and knowledge data generated by Qwen2-72B-Instruct and Qwen2-Math-72B-Instruct. The report does not claim this is why the base model answers instructions, and this lesson did not test that, but it is a reason why the base model above is not a pure "web text continuer". When post-trained models write or grade the pretraining data, the line between stages blurs.

**The cost ratio and its limits.** The 1.78% in Section 4 is one measurement: a 175B model, 2022, two specific runs. It does not include the cost of collecting data from roughly 40 contractors, the experimental runs the paper says were also needed, or the later iterations of the pipeline. The paper's own claim is the narrower one: the compute for alignment is "a fraction" of pretraining and, in its experiments, human preference for a 1.3B InstructGPT model beat the 175B GPT-3 base model. Treat 1.78% as "a few per cent at most", not as a rule.

---

## 7. Hands-On Lab: Place a Checkpoint on the Map

**Goal.** By the end you will have re-derived GPT-3's compute from its size and token count, priced the post-training stages against it, diffed four real checkpoints' configuration, measured how far post-training moved a real model's weights, and run a stop-rate gate.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Steps 3 and 4 need the downloaded checkpoints and `torch`, `transformers`, `safetensors`; create a virtual environment for them and do not install globally.

### Step 1: reproduce the ledger

Run Program 1 from Section 4. Check that your first line reads 3,637 petaflop/s-days and that SFT plus RLHF come to 1.78% of pretraining.

### Change one thing and predict

Replace `params, tokens = 174.6e9, 300e9` with `params, tokens = 405e9, 15.6e12` (the Llama 3 flagship). **Before running**, predict the compute in petaflop/s-days and the ratio to GPT-3's 3,640.

<details>
<summary>Answer</summary>

$6 \times 405\times10^9 \times 15.6\times10^{12} = 3.79\times10^{25}$ FLOPs, which divided by $8.64\times10^{19}$ is 438,750 petaflop/s-days, about 120 times GPT-3's pretraining. The Llama 3 paper states a budget of $3.8\times10^{25}$ FLOPs, so the rule agrees to within the paper's rounding. Note that the two post-training lines in the program do not change: they are InstructGPT's 175B numbers, not Llama 3's, so the printed percentages would become meaningless. Use the program only for the model its constants describe.
</details>

### Step 2: audit the signals

Run Program 2 and then write a fifth record for a checkpoint of your own choosing from the Hub (read its `tokenizer_config.json`). Note whether the two signals agree.

### Step 3: diff the files and the weights

Run the diff of Section 5, step 1, on a pair of checkpoints (for example a base and instruct pair from the Hub), then the weight comparison of step 2 if both fit in memory. Record what fraction of entries differ and the relative size of the change.

### Step 4: the stop-rate gate

Run the behaviour test of Section 5, step 3, for your pair and record the stop rate for the plain prompt and for the chat template, first with a budget of 100 tokens and then, for the tasks that did not stop, with 300. Decide a threshold (say, at least 5 of 6 within 300) and write down what you would do with a checkpoint that falls below it.

### Stretch

Take the 4.18% from step 2 and ask whether the change is spread evenly across layers or concentrated. Print the relative change per layer for `self_attn.q_proj.weight` and plot or tabulate it. Does it grow with depth? No solution is given.

### What you should have noticed

The architecture was identical at every stage, the cost was almost entirely in the first stage, and the weights moved by a few per cent. The stage was visible in two kinds of place that a loader never checks: a few settings (end-of-sequence tokens, chat template, sampling defaults) and behaviour. The settings can be wrong without any error; the behaviour is the check that cannot be fooled by a copied file.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, each with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The chat endpoint writes the user's next turn as well as its own.</b></summary>

**Situation.** A model behind a chat route answers, and then keeps going, writing a fake "User:" line and answering that too, until the length limit.

**Question.** What are the two most likely causes, and what do you check first?

**Answer.** Either the checkpoint is a base model, which has never been trained to emit an end-of-turn token, or the serving stack does not know the instruct checkpoint's end-of-turn token (for Llama 3 Instruct it is `<|eot_id|>`, id 128009, which `generation_config.json` lists next to 128001; a server reading only `config.json` would stop on 128001 and never see 128009). Check the stop-token list the server actually uses against the checkpoint's `generation_config.json`, then run the stop-rate test of Section 5. If a template-formatted prompt on the instruct checkpoint stops correctly in a local run but not in the server, the fault is in the server's stop list, not in the model.
</details>

<details>
<summary><b>Checkpoint 2: A new base model scores well on instructions, so the team wants to skip SFT.</b></summary>

**Situation.** A modern base model wrote an on-topic answer and stopped by itself on all six test instructions in the plain format. A colleague proposes serving it directly.

**Question.** What does the test show, and what does it not?

**Answer.** It shows that this base model, with this format, can produce an on-topic answer and stop, as the Qwen base model did above (6 of 6 within 300 tokens). It does not show that it stops, that it keeps a consistent persona, that it refuses what you need refused, or that it follows a system prompt: those are what SFT and preference tuning add. Run the stop-rate test, a refusal set and a constraint-following set, and compare against the instruct variant of the same family on the same battery before deciding. If the base model is good enough on your battery, that is a result about your battery.
</details>

<details>
<summary><b>Checkpoint 3: Which stage do you retrain when only the tone is wrong?</b></summary>

**Situation.** An instruct model gives correct but stiff replies, and the product wants a friendlier register.

**Question.** Does this need more pretraining?

**Answer.** No. Pretraining is the stage that costs 98% of the compute and teaches facts and language; tone is a property of the response distribution, which SFT (or preference tuning) moves. The first thing to try is a prompt or system message, then an SFT or LoRA run on a few thousand examples in the target register (Lesson 12), with the original model's test battery re-run afterwards to check nothing else regressed. Lesson 16 is about making that decision.
</details>

---

## Key takeaways

- **What are the stages that turn random weights into an assistant?** Pretraining (next-token loss on raw text), SFT (the same loss on written responses only), preference tuning (RLHF with PPO, or DPO) and optional efficiency steps (LoRA, quantization), each a separate training run with its own data.
- **How much does each stage cost?** For InstructGPT's 175B model, pretraining was 3,640 petaflop/s-days, SFT 4.9 and PPO-ptx 60, so post-training was 1.78% of the pretraining compute.
- **How much data does post-training use?** InstructGPT's SFT set had about 13,000 prompts, its reward-model set 33,000 and its PPO set 31,000, against 300 billion pretraining tokens.
- **What separates two stages of the same model?** Not the architecture: the Qwen pair has 290 identical tensors, and the instruct weights differ from the base weights by 4.18% in relative norm, with 97.9% of individual values changed.
- **Can metadata tell a base model from an instruct model?** Partly: for Llama 3 the chat template and turn-end token agree and are right, but the Qwen base checkpoint ships a chat template, so only a behaviour test settles it.
- **What is the cheapest useful check of a checkpoint?** A fixed battery of instructions run greedily in the exact format you will serve, counting how many answers end on their own: GPT-2 ended 0 of 6, and the Qwen instruct model ended 0 of 6 in the plain format but 6 of 6 (within 300 tokens) in its chat template, so the format matters as much as the stage.
- **Is a base model always unable to follow instructions?** No: GPT-2 cannot, but the Qwen2.5-0.5B base model wrote an email on the first try and ended all six plain-format answers by itself within 300 tokens; its report says its pretraining data used post-trained models as filters and as sources of synthetic data.

## Glossary: terms in one line

- **pretraining**: training from random weights on raw text with the next-token cross-entropy loss, the stage that uses almost all the compute.
- **base model**: a checkpoint that has had pretraining only.
- **SFT (supervised fine-tuning)**: continued training on instruction-response pairs, with the loss counted on the response tokens.
- **instruct / chat model**: a checkpoint that has had SFT, usually plus preference tuning, and follows a turn-structured prompt.
- **post-training**: Llama 3's name for any training outside pretraining.
- **petaflop/s-day**: $8.64 \times 10^{19}$ floating-point operations, the unit GPT-3 and InstructGPT use for training compute.
- **end-of-turn token**: a special token (such as `<|eot_id|>` or `<|im_end|>`) the model emits to end its reply, which a server must also treat as a stop.

---

## Further Reading & Sources

All of these were opened for this lesson.

- [Training language models to follow instructions with human feedback (Ouyang et al., 2022)](https://arxiv.org/abs/2203.02155) - data set sizes (Section 3.2), SFT training details (Section 3.5 and Appendix C), compute figures (Section 5.3).
- [Language Models are Few-Shot Learners (Brown et al., 2020)](https://arxiv.org/abs/2005.14165) - 300 billion training tokens and the compute table in Appendix D.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - Section 3.4 (pretraining recipe), Section 4 (post-training: SFT, rejection sampling, DPO, six rounds).
- [Qwen2.5 Technical Report (Qwen Team, 2024)](https://arxiv.org/abs/2412.15115) - 18 trillion tokens, the role of instruct models in data filtering and synthesis, and the post-training stages.
- Hugging Face repositories read in Section 5: [Qwen/Qwen2.5-0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B), [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct), [NousResearch/Meta-Llama-3-8B](https://huggingface.co/NousResearch/Meta-Llama-3-8B) and its `-Instruct` sibling, [openai-community/gpt2](https://huggingface.co/openai-community/gpt2).

---

## Next

Continue to **[01-pretraining-data-collection-and-cleaning](../01-pretraining-data-collection-and-cleaning/README.md)** to open the first stage and see what the 15.6 trillion tokens are made of before the model reads a single one.
