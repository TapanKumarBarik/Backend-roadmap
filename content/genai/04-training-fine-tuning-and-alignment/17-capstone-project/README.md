# Module 17: Capstone Project: Fine-Tune, Evaluate, Shrink and Document a Small Model

> **Difficulty**: Advanced | **Estimated Time**: 120m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the Capstone:**
> **A model is not finished when training ends; it is finished when the file you will ship has been tested on a set that could have embarrassed it.** Every stage of this project leaves a number behind: a memory budget before you train, a baseline before you tune, an interval around every score, and a re-test after every change of file format (merge, 8-bit, 4-bit). If a test cannot tell your candidates apart, the test is the thing to fix, not the candidates.

**The question this lesson answers:** you have learned how to adapt a model (Modules 05 to 14), how to shrink it (Modules 13 and 15) and how to choose between adaptation tools (Module 16). Can you take one small task from a blank page to a documented, re-tested model file, and say what you did not check? You should leave able to run the five stages on `Qwen/Qwen2.5-0.5B`, to produce a model card in which every number has a source, and to recognise three failure modes that a single all-green test run hides: a test too easy to rank anything, a quantized file that quietly loses accuracy, and a stop-token mismatch that turns a working model into a failing one.

---

## 1. Visual Mental Models: Five Stages and One Gate

**Step 1: the five stages, each with a number that must exist before the next starts**

```mermaid
flowchart TD
    A["1. Task and test<br/>score, two test sets, leakage check"] --> B["2. Baselines<br/>base model and prompts, no training"]
    B --> C["3. Fine-tune<br/>LoRA adapter, loss and held-out curve"]
    C --> D["4. Evaluate<br/>easy and harder sets, intervals"]
    D --> E["5. Ship form<br/>merge, quantize, re-test, model card"]
```

**Step 2: what actually exists on disk at the end**

```mermaid
flowchart TD
    W["Base weights<br/>988 MB in 16-bit, never modified"] --> M["Merged 16-bit file<br/>same size as the base"]
    L["Adapter<br/>35 MB, the only thing trained"] --> M
    M --> Q8["8-bit file<br/>601 MiB in memory"]
    M --> Q4["4-bit NF4 file<br/>430 MiB in memory"]
```

**Step 3: the gate that decides whether a candidate may ship**

```mermaid
flowchart TD
    C["Candidate file"] --> E["Score on easy set<br/>and on harder set"]
    E --> I{"Lower end of the 95% interval<br/>above the bar on BOTH sets?"}
    I -- yes --> S["Candidate may ship<br/>write the model card"]
    I -- no --> R["Do not ship<br/>fix the model or the format"]
```

The first picture is a sequence of evidence, not of code. Stage 1 fixes the question, so that stage 4 can be honest: if you choose the test sets after you see the scores, they are no longer tests. Stage 2 is the cheapest stage and the one most often skipped; without it you cannot say that fine-tuning was needed (Module 16 showed that for a format task one example in the prompt can be enough). Stage 3 is Module 14. Stages 4 and 5 are where this module adds something new: a harder test, and a re-test after every change of file format.

The second picture is the reason stage 5 exists. The adapter is a small file that is trained; the base is a large file that is not. A merged file is a third file whose numbers are the sum of the two, rounded to the file's precision. Quantized files are fourth and fifth files that are rounded again. Each is a different model as far as the test is concerned, so each needs its own score. The third picture is the rule that keeps the process honest: a bar chosen in advance, and a comparison made on the lower end of an interval (Section 4), not on a point estimate.

Everything below was run on `Qwen/Qwen2.5-0.5B` with the task of Module 14 (turn a sentence about a person into compact JSON with four fields), using `torch 2.11.0+cu128`, `transformers 5.27.1`, `peft 0.22.0` and `bitsandbytes 0.51.0` on one RTX PRO 500 laptop GPU with 6,113 MiB, shared with other jobs, on 2026-12-24 and 2026-12-25. Each number comes from one run. Where a lesson of this module is cited, it is the number printed there.

---

## 2. Reference: The Five Stages and What You Hand In

| Stage | What you produce | The evidence a reviewer should be able to check | Measured here |
| :--- | :--- | :--- | :--- |
| 1. Task and test | A scorer, a training set, two held-out sets | 0 shared (name, city) pairs and 0 shared prompts between training and test | Section 5 |
| 2. Baselines | The base model alone and with 1 to 8 examples in the prompt | Exact match with a 95% interval for each | 0/100 with no examples; 48/100 with two on the harder set |
| 3. Fine-tune | One LoRA adapter, its configuration and seed | The loss curve, the held-out curve, the adapter size | Module 14 (8,798,208 trainable numbers, 35,237,104 bytes) |
| 4. Evaluate | Scores on an easy and a harder set, with intervals | A gate decided before the run | 100/100 on both easy sets; 100/100 on the harder one |
| 5. Ship form | The merged file, an 8-bit file and a 4-bit file, each re-tested | Memory of each file and its score on the same sets | 942, 601 and 430 MiB; 100, 100 and 76 of 100 on the harder set |
| Model card | One page with every number above and what was not measured | Each number traced to a command | Section 5 |

| Quantity | Value | How it is known |
| :--- | :--- | :--- |
| Qwen2.5-0.5B parameters | 494,032,768 | computed from `config.json` by Program 1 |
| Trainable numbers, LoRA r=16 on all linear layers | 8,798,208 (1.75% of 502,830,976) | printed by the Module 14 run |
| Adapter file | 35,237,104 bytes | `ls`, Section 5 |
| Merged 16-bit file | 988,097,824 bytes | `ls`, Section 5 |
| Memory of base, adapter on top, merged | 942, 976, 942 MiB | `get_memory_footprint()` |
| Memory of NF4 with double quantization, 8-bit | 430, 601 MiB | `get_memory_footprint()` |
| Base model, no examples, harder set | 0/100 | measured |
| Base model with 2 and 8 examples, harder set | 48/100 and 47/100 | measured |
| Adapter, merged 16-bit, 8-bit, harder set | 100/100 each | measured |
| Merged then NF4 with double quantization, harder set | 76/100 (all 24 errors in the role field) | measured |
| End-of-text id, base and Instruct models | 151643 and 151645 | tokenizer files |
| Exact match with the wrong stop id | 0/100 against 100/100 | measured |

---

## 3. Worked Example: One Small Task, Five Decisions

> [!NOTE]
> **A constructed scenario, not a real project.** The team and the product are invented. The task is the synthetic extraction task of Module 14. The numbers are real: they come from the programs and runs in Sections 4 and 5.

**Setup (assumptions).** A team needs a small model that reads one sentence about a person and returns `{"name":..,"age":..,"city":..,"role":..}` on a single line. They have a laptop GPU with 6,113 MiB and no budget for a larger one, and they want the smallest file that is still right.

**Decision 1: will it fit?** Before downloading anything, they compute a budget from the model's configuration (Program 1). Qwen2.5-0.5B needs 1,077 MiB for a 16-bit base plus a LoRA adapter with its optimizer state, and 570 MiB if the large matrices are quantized to NF4. TinyLlama-1.1B needs 2,291 and 919 MiB. Llama-3-8B needs 15,957 MiB in 16-bit, which is far over the card, and 6,078 MiB with NF4, which looks as if it just fits until the logits tensor for a batch of 8 sequences of 128 tokens (752 MiB) is added: 6,830 MiB, over the card before one activation is stored. They pick the 0.5B model.

**Decision 2: is fine-tuning needed?** With no examples the base model scores 0 of 100 on both test sets. With one example in the prompt it scores 100 and 90 of 100 on the two easy sets, and with two examples 100 and 98. A prompt-only system would already pass many gates. They continue, because they expect many requests and a prompt with examples costs tokens on every one (Module 16 measured 93 extra tokens per request for two examples), but they now know what the fine-tune has to beat.

**Decision 3: how do they train?** They reuse the Module 14 recipe: LoRA rank 16 on all linear layers, learning rate 2e-4, 250 steps, batch 8, seed 0. The adapter file is 35,237,104 bytes.

**Decision 4: how do they know it is good?** On the two easy held-out sets the adapter scores 100 of 100 and 100 of 100. So do the merged 16-bit file, the merged file loaded in 8-bit, and the merged file loaded in NF4. Nothing is separated. A test on which everything scores 100% is a smoke test. They write a harder set with names, cities and roles never seen in training and two sentence shapes the model never saw. On it the base model with two examples scores 48 of 100, the adapter 100, the merged 16-bit file 100, the 8-bit file 100, and the NF4 file 76 of 100.

**Decision 5: what do they ship?** The NF4 file is the smallest (430 MiB) and fails the gate on the harder set; its lower interval bound is 0.668. The 8-bit file (601 MiB) and the merged 16-bit file (942 MiB) both pass. They ship the 8-bit file, with a note in the model card that they did not measure its generation speed, and that the harder set is still a constructed test on the same four-field task. With 6,113 MiB on the card and a 942 MiB model, the choice between 601 and 942 MiB is about headroom for the key-value cache, not about fitting.

**What the team should take away.** The easy test said the three smallest options were equal. The harder test said one of them was not. The cost of finding out was one extra test set of 100 examples.

---

## 4. Runnable Python Example: Budget, Intervals and Ranking

Three standard-library programs: a memory budget computed from a model's configuration, a report that turns counts into intervals and a gate, and a ranking of candidates by whether their intervals separate. Each prints exactly what is pasted below it.

**Program 1: `capstone_budget.py`. Will the model fit before you download it?**

```python
# capstone_budget.py - will the model you picked fit your GPU for LoRA and QLoRA? Static memory plus the logits tensor, computed from the config.
MIB = 2 ** 20

def total_params(h, heads, kv, ffn, layers, vocab, qkv_bias, tied):
    kvd = kv * (h // heads)
    block = 2 * h * h + 2 * h * kvd + 3 * h * ffn + 2 * h + ((h + 2 * kvd) if qkv_bias else 0)
    return vocab * h * (1 if tied else 2) + layers * block + h

def block_params(h, heads, kv, ffn, layers):
    kvd = kv * (h // heads)
    return layers * (2 * h * h + 2 * h * kvd + 3 * h * ffn)

def adapter_params(h, heads, kv, ffn, layers, r):
    kvd = kv * (h // heads)
    return layers * sum(r * (i + o) for i, o in [(h, h), (h, kvd), (h, kvd), (h, h), (h, ffn), (h, ffn), (ffn, h)])

MODELS = {   # shapes from config.json (Qwen2.5-0.5B, TinyLlama-1.1B-Chat-v1.0, Meta-Llama-3-8B)
    "Qwen2.5-0.5B":  dict(h=896,  heads=14, kv=2, ffn=4864,  layers=24, vocab=151936, qkv_bias=True,  tied=True),
    "TinyLlama-1.1B": dict(h=2048, heads=32, kv=4, ffn=5632,  layers=22, vocab=32000,  qkv_bias=False, tied=False),
    "Llama-3-8B":    dict(h=4096, heads=32, kv=8, ffn=14336, layers=32, vocab=128256, qkv_bias=False, tied=False),
}
R, BATCH, SEQ = 16, 8, 128
print(f"LoRA r={R} on all linear layers; static memory = base + adapter (fp32 weights, grads, 2 Adam moments = 16 bytes each); batch {BATCH} x {SEQ} tokens\n")
print(f"{'model':<16}{'params':>15}{'adapter':>13}{'16-bit base':>13}{'NF4+DQ base':>13}{'logits (bf16+fp32)':>20}")
for name, c in MODELS.items():
    n = total_params(**c); bp = block_params(c["h"], c["heads"], c["kv"], c["ffn"], c["layers"])
    a = adapter_params(c["h"], c["heads"], c["kv"], c["ffn"], c["layers"], R)
    base16 = 2 * n
    nf4 = bp * (4 + 8 / 64 + 32 / (64 * 256)) / 8 + (n - bp) * 2      # block matrices quantized, everything else stays 16-bit
    logits = BATCH * SEQ * c["vocab"] * (2 + 4)                       # a bf16 logits tensor and its fp32 upcast
    print(f"{name:<16}{n:>15,}{a:>13,}{(base16 + a * 16) / MIB:>10,.0f} MiB{(nf4 + a * 16) / MIB:>10,.0f} MiB{logits / MIB:>17,.0f} MiB")
print("\nthe card has 6,113 MiB; measured peak of one LoRA step on Qwen2.5-0.5B at this batch was 5,141 MiB (Module 12)")
```

```text
LoRA r=16 on all linear layers; static memory = base + adapter (fp32 weights, grads, 2 Adam moments = 16 bytes each); batch 8 x 128 tokens

model                    params      adapter  16-bit base  NF4+DQ base  logits (bf16+fp32)
Qwen2.5-0.5B        494,032,768    8,798,208     1,077 MiB       570 MiB              890 MiB
TinyLlama-1.1B    1,100,048,384   12,615,680     2,291 MiB       919 MiB              188 MiB
Llama-3-8B        8,030,261,248   41,943,040    15,957 MiB     6,078 MiB              752 MiB

the card has 6,113 MiB; measured peak of one LoRA step on Qwen2.5-0.5B at this batch was 5,141 MiB (Module 12)
```

The adapter count for Qwen2.5-0.5B, 8,798,208, is the number the Module 14 run printed as trainable, which checks the formula. The static column is a lower bound, not a prediction: the measured peak of a LoRA step on this model at batch 8 and 128 tokens was 5,141 MiB, against 1,077 MiB static plus 890 MiB of logits, so about 3,200 MiB of the peak is something else (activations and temporary tensors, which I did not profile). The program says what cannot fit; it cannot say what will. A model whose static column already exceeds the card is ruled out, which is how Llama-3-8B in 16-bit is ruled out here at once.

**Program 2: `eval_report.py`. Turn counts into a table, a gate and a test-size check.**

```python
# eval_report.py - turn raw counts into a model-card table with intervals, a pass/fail gate, and a test-size check.
import math, json

def wilson(k, n, z=1.96):
    p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return round(c - h, 3), round(min(1.0, c + h), 3)

def needed_n(p1, p2, z_alpha=1.96, z_beta=0.84):           # examples per arm to tell p1 from p2 (two-sided 5%, power about 80%)
    return math.ceil((z_alpha + z_beta) ** 2 * (p1 * (1 - p1) + p2 * (1 - p2)) / (p1 - p2) ** 2)

# measured counts out of 100 held-out examples, from Modules 14 and 16 and the capstone evaluation
RESULTS = {
    "base, no examples":              {"pairs": 0,   "template": 0},
    "base + 1 example in the prompt": {"pairs": 100, "template": 90},
    "base + 2 examples in the prompt": {"pairs": 100, "template": 98},
    "LoRA adapter, unmerged":         {"pairs": 100, "template": 100},
    "merged, then NF4 + double quant": {"pairs": 100, "template": 100},
}
print(f"{'system':<34}{'new pairs':<24}{'new template'}")
for name, r in RESULTS.items():
    cells = [f"{r[k]}/100 {wilson(r[k], 100)}" for k in ("pairs", "template")]
    print(f"{name:<34}{cells[0]:<24}{cells[1]}")

# gate: accept a candidate only if its lower bound clears the bar on BOTH test sets
BAR = 0.90
def gate(r): return all(wilson(r[k], 100)[0] >= BAR for k in r)
print("\ngate (95% lower bound >= 0.90 on both sets):", {n: gate(r) for n, r in RESULTS.items()})

print("\nexamples per arm needed to tell two accuracies apart (5% two-sided, 80% power):")
for a, b in [(0.98, 0.96), (0.95, 0.90), (0.90, 0.80), (0.88, 0.55)]:
    print(f"  {a:.2f} vs {b:.2f}: {needed_n(a, b):>5}")

card = {"base_model": "Qwen/Qwen2.5-0.5B", "method": "LoRA r=16 alpha=32 all-linear, 250 steps, batch 8, lr 2e-4, seed 0",
        "task": "sentence to compact JSON (constructed, not real data)", "held_out": "100 + 100, no shared (name, city) pairs",
        "result": {k: f"{v['pairs']}/100 and {v['template']}/100" for k, v in RESULTS.items()}, "not_measured": ["generation speed", "other tasks (forgetting)", "harder or noisier inputs"]}
print("\n" + json.dumps(card, indent=2)[:420] + " ...")
```

```text
system                            new pairs               new template
base, no examples                 0/100 (0.0, 0.037)      0/100 (0.0, 0.037)
base + 1 example in the prompt    100/100 (0.963, 1.0)    90/100 (0.826, 0.945)
base + 2 examples in the prompt   100/100 (0.963, 1.0)    98/100 (0.93, 0.994)
LoRA adapter, unmerged            100/100 (0.963, 1.0)    100/100 (0.963, 1.0)
merged, then NF4 + double quant   100/100 (0.963, 1.0)    100/100 (0.963, 1.0)

gate (95% lower bound >= 0.90 on both sets): {'base, no examples': False, 'base + 1 example in the prompt': False, 'base + 2 examples in the prompt': True, 'LoRA adapter, unmerged': True, 'merged, then NF4 + double quant': True}

examples per arm needed to tell two accuracies apart (5% two-sided, 80% power):
  0.98 vs 0.96:  1137
  0.95 vs 0.90:   432
  0.90 vs 0.80:   197
  0.88 vs 0.55:    26

{
  "base_model": "Qwen/Qwen2.5-0.5B",
  "method": "LoRA r=16 alpha=32 all-linear, 250 steps, batch 8, lr 2e-4, seed 0",
  "task": "sentence to compact JSON (constructed, not real data)",
  "held_out": "100 + 100, no shared (name, city) pairs",
  "result": {
    "base, no examples": "0/100 and 0/100",
    "base + 1 example in the prompt": "100/100 and 90/100",
    "base + 2 examples in the prompt": "100/100 and 98/10 ...
```

Read the gate line: on the two easy sets, a prompt with two examples passes a 0.90 gate, and so does the quantized file. Three systems pass and the test cannot rank them. The sample-size table says why more of the same would not help: telling 0.98 from 0.96 would take about 1,137 examples per arm, while telling 0.88 from 0.55 takes 26. The formula is the usual normal approximation for two proportions with a 5% two-sided level and about 80% power; it is a planning estimate, not a guarantee. The interval is the Wilson interval used in Modules 14 and 16.

**Program 3: `rank_candidates.py`. Which systems can the harder set tell apart?**

```python
# rank_candidates.py - which systems can the test tell apart? Counts are the measured results on the harder set (100 examples each).
import math

def wilson(k, n, z=1.96):
    p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return max(0.0, c - h), min(1.0, c + h)

HARD = {"base + 2 examples": 48, "base + 8 examples": 47, "LoRA unmerged": 100, "merged bf16": 100, "merged NF4+DQ": 76, "merged int8": 100}
N = 100
names = list(HARD)
print(f"{'system':<20}{'score':>7}{'95% interval':>18}")
for s in names:
    lo, hi = wilson(HARD[s], N); print(f"{s:<20}{HARD[s]/N:>7.2f}   {lo:.3f} to {hi:.3f}")

print("\npairs whose intervals do NOT overlap (the test can tell them apart):")
for i, a in enumerate(names):
    for b in names[i + 1:]:
        (alo, ahi), (blo, bhi) = wilson(HARD[a], N), wilson(HARD[b], N)
        if ahi < blo or bhi < alo: print(f"  {a} vs {b}")
print("\npairs whose intervals overlap (the test cannot separate them):")
for i, a in enumerate(names):
    for b in names[i + 1:]:
        (alo, ahi), (blo, bhi) = wilson(HARD[a], N), wilson(HARD[b], N)
        if not (ahi < blo or bhi < alo): print(f"  {a} vs {b}")

print("\nsame 100/100 result on a smaller test: lower bound of the interval")
for n in (10, 20, 30, 50, 100, 200):
    print(f"  {n:>3} of {n:<3} -> lower bound {wilson(n, n)[0]:.3f}, passes a 0.90 gate: {wilson(n, n)[0] >= 0.90}")
```

```text
system                score      95% interval
base + 2 examples      0.48   0.385 to 0.577
base + 8 examples      0.47   0.375 to 0.567
LoRA unmerged          1.00   0.963 to 1.000
merged bf16            1.00   0.963 to 1.000
merged NF4+DQ          0.76   0.668 to 0.833
merged int8            1.00   0.963 to 1.000

pairs whose intervals do NOT overlap (the test can tell them apart):
  base + 2 examples vs LoRA unmerged
  base + 2 examples vs merged bf16
  base + 2 examples vs merged NF4+DQ
  base + 2 examples vs merged int8
  base + 8 examples vs LoRA unmerged
  base + 8 examples vs merged bf16
  base + 8 examples vs merged NF4+DQ
  base + 8 examples vs merged int8
  LoRA unmerged vs merged NF4+DQ
  merged bf16 vs merged NF4+DQ
  merged NF4+DQ vs merged int8

pairs whose intervals overlap (the test cannot separate them):
  base + 2 examples vs base + 8 examples
  LoRA unmerged vs merged bf16
  LoRA unmerged vs merged int8
  merged bf16 vs merged int8

same 100/100 result on a smaller test: lower bound of the interval
   10 of 10  -> lower bound 0.722, passes a 0.90 gate: False
   20 of 20  -> lower bound 0.839, passes a 0.90 gate: False
   30 of 30  -> lower bound 0.886, passes a 0.90 gate: False
   50 of 50  -> lower bound 0.929, passes a 0.90 gate: True
  100 of 100 -> lower bound 0.963, passes a 0.90 gate: True
  200 of 200 -> lower bound 0.981, passes a 0.90 gate: True
```

Non-overlap of two 95% intervals is a conservative test: if they do not overlap the difference is real at about that level, but intervals that overlap slightly can still hide a difference. On the harder set, the NF4 file separates from the other three candidates, the prompt-only systems separate from every fine-tuned one, and the three 100/100 files and the two prompt-only systems stay mutually inseparable. The last table says what a perfect score means on a small test: 30 of 30 is not enough to pass a 0.90 gate, because the interval's lower bound is 0.886.

---

## 5. Practical CLI Workflows: Train, Merge, Quantize, Re-test

Versions: `torch 2.11.0+cu128`, `transformers 5.27.1`, `peft 0.22.0`, `bitsandbytes 0.51.0`, Python 3.13, one RTX PRO 500 laptop GPU shared with other jobs. The task generator and scorer are the `task.py` of Module 14 (four sentence templates, 24 names, 24 cities, 12 roles, exact match on the first output line).

**Stage 3: train the adapter.** The loop is the one printed in Module 14; the run used my own script with these arguments, where `--save` writes the adapter. The script is not part of the repository, so the loop of Module 14 plus `task.py` is what you rebuild it from.

```text
python ft_run.py --mode lora --seed 0 --steps 250 --n_train 400 --lr 2e-4 --r 16 --save adapter_main_s0
```

```text
total 34424
-rw-r--r-- 1 tapan 197609     5188 Dec 24 08:28 README.md
-rw-r--r-- 1 tapan 197609     1247 Dec 24 08:28 adapter_config.json
-rw-r--r-- 1 tapan 197609 35237104 Dec 24 08:28 adapter_model.safetensors
```

**Stages 4 and 5: evaluate the adapter, merge it, quantize the merged file, evaluate each.** The evaluation function is the same for every file (greedy decoding, at most 64 new tokens, stop on the training end-of-text id, exact match on the first line, Wilson interval). The part that changes is how the model is loaded.

```python
# the loading code of l17_eval.py: one evaluate(model, label) call after each load
base = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.bfloat16, use_kernels=False).cuda()
evaluate(base, "base model, bf16, no adapter, no examples")
m = PeftModel.from_pretrained(base, "adapter_main_s0"); evaluate(m, "base + adapter (unmerged), bf16")
merged = m.merge_and_unload(); evaluate(merged, "merged in bf16")

# merge in float32 on the CPU, then cast to bf16
b32 = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32, use_kernels=False)
m32 = PeftModel.from_pretrained(b32, "adapter_main_s0").merge_and_unload().to(torch.bfloat16).cuda()
m32.save_pretrained("merged_fp32cast")

cfg = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16)
q4 = AutoModelForCausalLM.from_pretrained("merged_fp32cast", quantization_config=cfg, device_map={"": 0}, use_kernels=False)
q8 = AutoModelForCausalLM.from_pretrained("merged_fp32cast", quantization_config=BitsAndBytesConfig(load_in_8bit=True), device_map={"": 0}, use_kernels=False)
```

```text
torch 2.11.0+cu128 | transformers 5.27.1 | peft 0.22.0 | bitsandbytes 0.51.0 | NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU
leakage check, new name+city pairs: shared (name, city) pairs 0, shared prompts 0
leakage check, new sentence template: shared (name, city) pairs 0, shared prompts 0
base model, bf16, no adapter, no examples        942 MiB | new name+city pairs: 0/100 (95% 0.000-0.037) | new sentence template: 0/100 (95% 0.000-0.037)
base + adapter (unmerged), bf16                  976 MiB | new name+city pairs: 100/100 (95% 0.963-1.000) | new sentence template: 100/100 (95% 0.963-1.000)
merged in bf16                                   942 MiB | new name+city pairs: 100/100 (95% 0.963-1.000) | new sentence template: 100/100 (95% 0.963-1.000)
merged in fp32, cast to bf16                     942 MiB | new name+city pairs: 100/100 (95% 0.963-1.000) | new sentence template: 100/100 (95% 0.963-1.000)
fp32 merge -> NF4 + double quant                 430 MiB | new name+city pairs: 100/100 (95% 0.963-1.000) | new sentence template: 100/100 (95% 0.963-1.000)
bf16 merge -> NF4 + double quant                 430 MiB | new name+city pairs: 100/100 (95% 0.963-1.000) | new sentence template: 100/100 (95% 0.963-1.000)
fp32 merge -> int8 (LLM.int8)                    601 MiB | new name+city pairs: 100/100 (95% 0.963-1.000) | new sentence template: 100/100 (95% 0.963-1.000)
```

Read the memory column first: the adapter on top of the base adds 34 MiB (976 against 942), merging removes it again, NF4 with double quantization brings the model to 430 MiB, and 8-bit to 601 MiB. These are `get_memory_footprint()` values, which count the model's parameters and buffers and not activations or the key-value cache. Then read the scores: every row except the base is 100 of 100 on both sets, including the 4-bit file. If you stopped here you would ship the 430 MiB file. The merged files are stored as 988,097,824-byte `model.safetensors`; the 16-bit merge done in float32 first and the one done directly in bf16 both scored 100 of 100 here, although Module 12 measured a logit difference of 1.125 for a bf16 merge against 1.3e-4 for an fp32 merge on its test input, so "same score" on one task is not "same model".

**A harder held-out set.** The training names, cities and roles were drawn from fixed lists. The harder set uses 12 new names, 10 new cities, 8 new roles (none of the 12 training roles), and two sentence shapes that never appeared in training. Ages use the same range. One of its prompts reads: `Text: After years in Krakow, Florian (28) now works as a beekeeper, and enjoys hiking.` with the answer `{"name":"Florian","age":28,"city":"Krakow","role":"beekeeper"}`. The prompt-only baselines are given the first two or eight training examples as a prefix.

```text
example: Text: After years in Krakow, Florian (28) now works as a beekeeper, and enjoys hiking. | JSON: {"name":"Florian","age":28,"city":"Krakow","role":"beekeeper"}
base, 0 examples in the prompt             0/100 (95% 0.000-0.037)  wrong fields among failures: {'unparsed': 13, 'name': 9, 'age': 9, 'city': 66, 'role': 87, 'extra keys': 67}
base, 2 examples in the prompt            48/100 (95% 0.385-0.577)  wrong fields among failures: {'extra keys': 52}
base, 8 examples in the prompt            47/100 (95% 0.375-0.567)  wrong fields among failures: {'extra keys': 53}
LoRA adapter, unmerged                   100/100 (95% 0.963-1.000)  wrong fields among failures: {}
merged, bf16                             100/100 (95% 0.963-1.000)  wrong fields among failures: {}
merged -> NF4 + double quant              76/100 (95% 0.668-0.833)  wrong fields among failures: {'role': 24}
merged -> int8 (LLM.int8)                100/100 (95% 0.963-1.000)  wrong fields among failures: {}
```

The error breakdown is the useful part. Every failure of the two prompted baselines is a record with extra keys: the values it gets right are right. I did not read the 52 outputs one by one, so I do not claim a cause. All 24 failures of the 4-bit file are in the `role` field, and none in name, age or city; I did not investigate why the role field, so that is a measurement and not an explanation. The 8-bit file did not lose anything on this test. The counts in a row can overlap (a record can be wrong in two fields), so do not add them. The "merged, bf16" row in this table is the file produced by merging in float32 and casting to bf16, which was the file saved for the quantization runs; the file merged directly in bf16 was only scored on the two easy sets above.

**A stop-token mismatch.** The base and Instruct models of the Qwen2.5-0.5B family have the same architecture and different end-of-text ids. An adapter trained on the base accepts the sibling model without complaint, and generation stops on whichever id you pass.

```python
# eos_mismatch.py - the same adapter and the same 100 prompts, generated twice: once stopping on the training end-of-text id, once on the Instruct model's id.
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer
from peft import PeftModel
import task
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B"); tok.padding_side = "left"
inst = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
print("base eos", tok.eos_token_id, tok.eos_token, "| instruct eos", inst.eos_token_id, inst.eos_token)
rows = task.test_new_pairs(100)
base = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B", dtype=torch.bfloat16, use_kernels=False).cuda()
m = PeftModel.from_pretrained(base, "adapter_main_s0").eval()
for label, eos in [("stop id from the base tokenizer", tok.eos_token_id), ("stop id from the Instruct tokenizer", inst.eos_token_id)]:
    ok, lens, first = 0, [], None
    with torch.no_grad():
        for s in range(0, 100, 50):
            ch = rows[s:s + 50]; x = tok([r["prompt"] for r in ch], return_tensors="pt", padding=True).to("cuda")
            g = m.generate(**x, do_sample=False, max_new_tokens=64, eos_token_id=eos, pad_token_id=eos)
            for r, q in zip(ch, g):
                new = q[x["input_ids"].shape[1]:].tolist()
                text = tok.decode(new, skip_special_tokens=False)
                ok += task.score(tok.decode(new, skip_special_tokens=True), r["rec"])[0]
                lens.append(len([t for t in new if t != eos]))
                first = first or text
    print(f"{label:<38} exact match {ok}/100 | mean new tokens {sum(lens)/len(lens):.1f}")
    print("  first output:", repr(first.replace(tok.decode([tok.eos_token_id]), "<EOT>"))[:150])
```

```text
base eos 151643 <|endoftext|> | instruct eos 151645 <|im_end|>
stop id from the base tokenizer        exact match 100/100 | mean new tokens 20.6
  first output: '{"name":"Uma","age":22,"city":"Malmo","role":"welder"}<EOT><EOT>'
stop id from the Instruct tokenizer    exact match 0/100 | mean new tokens 64.0
  first output: '{"name":"Uma","age":22,"city":"Malmo","role":"welder"}<EOT>Human: Uma is a 22-year-old welder living in Malmo.<EOT>Human: The city of Malmo is the ca
```

The weights are identical in both rows. The only change is the id that tells `generate` to stop. The model emits its trained end-of-text token after the JSON, but the loop does not stop on it, so it runs to the 64-token limit and writes a continuation. The scorer, which reads the first line after removing special tokens, sees the JSON glued to the continuation and marks all 100 wrong. The second `<EOT>` in the first row is padding. A separate run of the earlier test, loading the same adapter on the Instruct sibling instead of the base and using the correct stop id, scored 100 of 100: the adapter loaded without an error in my run, so a shape match does not prove that you loaded the base it was trained on. Check `base_model_name_or_path` in `adapter_config.json`, and use the tokenizer of the model the adapter was trained with.

**The model card.** One page, every number copied from a command above, and a list of what was not measured.

```text
Model card: json-extractor-0.5b (the capstone adapter, merged)
Base: Qwen/Qwen2.5-0.5B  | Method: LoRA r=16 alpha=32, all linear layers, 250 steps, batch 8, lr 2e-4, seed 0
Task: sentence -> compact JSON {name, age, city, role}; constructed data, not real text
Training: 400 examples; held out: 100 new-pair + 100 new-template; 0 shared pairs; 0 shared prompts
Files: adapter 35,237,104 bytes | merged 16-bit 988,097,824 bytes (942 MiB) | 8-bit 601 MiB | NF4+DQ 430 MiB
Easy sets (both): adapter, merged, 8-bit, NF4 all 100/100 (95% 0.963-1.000)
Harder set: prompt only (2 examples) 48/100 | adapter 100/100 | merged 16-bit 100/100 | 8-bit 100/100 | NF4+DQ 76/100 (0.668-0.833)
Decision: ship 8-bit (601 MiB); do not ship NF4 (lower bound 0.668 on the harder set)
Stop token: id 151643 (not 151645). Use the base tokenizer's end-of-text id when generating.
Not measured: generation speed; behaviour on other tasks; real user text; more than one seed for the quantized files
```

---

## Going deeper: what these tests do and do not show

**The harder set is harder, not hard.** It still has four fields, an ASCII alphabet, two sentence shapes and no typos. A model that scores 100 of 100 on it may fail on noisy text, on a name with an accent, or on a sentence that gives two cities. Its job in this lesson is narrower: it separated two prompt-only systems (about 0.48) from three files at 1.00 and from one at 0.76. When you build your own, make it from the failures you expect in use, and keep the set fixed once you have seen the first scores.

**Why one afternoon is not an evaluation.** Every score here is from one adapter, trained with seed 0, on 100 examples per set. Module 14 trained three seeds of the same recipe and all reached 1.00 on both easy sets by step 25, but the quantized and harder-set runs were done once, with the seed-0 adapter. The 4-bit result of 76 of 100 is therefore a measurement of one file. A second adapter might quantize better or worse, and I have not measured how much the 4-bit loss varies between seeds. Treat the NF4 result as a reason to test, not as a rate.

**Quantization after training versus training on a quantized base.** Module 13 trained LoRA on top of a 4-bit base (QLoRA). Here the order is different: train in 16-bit, merge, then quantize the merged file. These are different procedures with different error sources. The first lets the adapter learn to compensate for the base's rounding. The second rounds the adapter's contribution along with the base, so a small adapter delta can be lost in the rounding. I measured only the second; I did not run the capstone with QLoRA training, so I make no claim about which of the two would have scored better on the harder set.

**What 8-bit did and did not show.** The LLM.int8() file scored 100 of 100 on the harder set. That is a statement about this model and this task; the paper that introduced the method (Dettmers et al., 2022) reports that outlier features, which it handles by keeping them in 16-bit, emerge as models grow, so a 0.5B model is not a stress test for 8-bit. I did not measure the speed of the 8-bit or 4-bit files. Generation speed on a shared laptop GPU would not have been a meaningful number, and a file that is smaller but slower may be the wrong choice for a service.

**GGUF and preference tuning are not in this run.** Module 15 read two real GGUF files and reproduced the Q8_0 and Q4_0 block formats; I did not convert this adapter to GGUF and run it, so the card makes no claim about llama.cpp quality. Module 10 covers preference optimization (DPO and its relatives). I did not run a preference stage for this capstone, because the task has an exact-match answer and no preference signal that I could measure; a project that needs one should add it as a sixth stage with its own held-out comparison, and should keep the model card's rule that every number has a command behind it.

**Merging and rounding.** Merging adds the adapter's low-rank product to each base matrix. In float32 the merged model matches the unmerged one to about 1e-4 in the logits (Module 12); in bfloat16 the rounding of the sum can change logits by about one unit. Both merged files scored the same here, which says that this task is tolerant, not that merging is exact. If your task is sensitive, merge in float32 and cast once, or serve the adapter unmerged; the unmerged adapter costs 34 MiB in memory (976 against 942) and a small extra computation per layer.

---

## Hands-on lab: the whole project, with checks

**Goal.** By the end you will have a memory budget for your model, a leakage-checked task, baselines, a trained adapter, a table of scores with intervals for four file formats on two test sets, a stop-token test, and a model card in which each number has a command behind it.

**Setup.** Steps 1 and 2 use the standard-library programs of Section 4 (Run button). Steps 3 and 4 need `pip install torch transformers peft bitsandbytes`, a CUDA GPU with about 3 GB free, and the downloads of `Qwen/Qwen2.5-0.5B`. I did not time the whole lab; the training run alone took between 94 and 325 seconds on my shared GPU (Module 14).

### Step 1: Budget before you download

Run `capstone_budget.py`. Add a fourth model of your own choice, copying the shapes from its `config.json` (hidden size, number of heads, key-value heads, intermediate size, layers, vocabulary, whether embeddings are tied and whether the attention projections have a bias). Check that your parameter count matches the one on the model's page to within a few percent. State whether it fits your card with LoRA in 16-bit, and with NF4.

### Step 2: The gate and the sample size

Run `eval_report.py` and `rank_candidates.py`. Decide your own bar before running them (the lesson used 0.90 on the lower bound) and write it down. Find which of your candidates pass and how many test examples you would need to separate the two best ones.

### Change one thing and predict

In the last loop of `rank_candidates.py`, replace the list of test sizes `(10, 20, 30, 50, 100, 200)` with `(25, 34, 35, 40)`, keeping the 0.90 bar. **Before you run it**, predict for each size whether a model that answers every example correctly passes the gate, and the smallest such size.

<details>
<summary>Answer</summary>

I ran it: 25 of 25 gives a lower bound of 0.867 and fails, 34 of 34 gives 0.898 and fails, 35 of 35 gives 0.901 and passes, 40 of 40 gives 0.912 and passes, so the smallest size is 35 (I also computed every size from 30 to 44, and none of 30 to 34 passes). A perfect score on a test of fewer than 35 examples cannot clear a 0.90 gate at this confidence level, so "100% on my 20 test cases" is not evidence that a model is good enough, only that it is not obviously bad.
</details>

### Step 3: Train and evaluate on the easy sets

Rebuild the Module 14 recipe, train one adapter with seed 0 and save it. Evaluate the base, the unmerged adapter and the merged file on a new-pair set and a new-template set with 100 examples each. Print the leakage check first and confirm 0 shared pairs.

### Step 4: Harder set, quantize, stop token

Write your own harder set (new names, new cities, new roles, two new sentence shapes) and keep it fixed. Score the prompt-only baseline, the adapter, the merged 16-bit file, an 8-bit and a 4-bit file. Then run the stop-token test with the id of a sibling model and compare. Write the model card.

### Stretch

Add a sixth stage: a preference-tuning step (Module 10) on pairs where one JSON answer is correct and one has an extra key. Design the held-out comparison, the gate and the check that the stage did not damage the exact-match score. No solution is given.

### What you should have noticed

The easy sets could not rank anything: five different systems were at 1.00 or close. The harder set did, and it showed that the 4-bit file, the smallest, was the one that lost accuracy. A single wrong stop-token id destroyed a model that scored 100 of 100 a moment earlier, without an error message. None of the three problems appears in the training loss.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: Every candidate scores 100% on your test set. How do you pick one?</b></summary>

You cannot, and you should not pretend to. On 100 examples a perfect score only says that the lower end of the interval is 0.963, and in this capstone the adapter and its merged, 8-bit and 4-bit files all scored 100/100 on the easy sets while a prompt with two examples scored 100 and 98 of 100. Build a harder set from the failures you expect, keep it fixed, and re-score. On the harder set here the same candidates split into 0.47 to 0.48 (prompt only), 0.76 (4-bit) and 1.00 (the rest). If the harder set also gives ties, rank by what you can measure on the file: memory, size, and the speed you measure yourself.
</details>

<details>
<summary><b>Checkpoint 2: The quantized file is half the size and scored 100% on your standard test. Do you ship it?</b></summary>

Not yet. The standard test is the one that passed the unquantized file, which says nothing about what rounding costs on inputs outside it. In this capstone the 4-bit file scored 100 of 100 on both easy sets and 76 of 100 on the harder one, with all 24 errors in one field. Re-test every new file format on the harder set, report the interval (0.668 to 0.833 here), and compare it to your bar. If it fails, try the next larger format (the 8-bit file here passed) before you try to repair the model.
</details>

<details>
<summary><b>Checkpoint 3: The service returns long rambling text with the JSON at the start, but your offline evaluation said 100%. Where do you look first?</b></summary>

At the stop condition. Offline evaluation and the service may use different tokenizers or different generation settings. In the stop-token run the same weights scored 100 of 100 with the base model's end-of-text id (151643) and 0 of 100 with the Instruct model's (151645); the output was the correct JSON followed by an invented continuation up to the length limit. Compare `eos_token_id` and `pad_token_id` in the service's generation configuration with those used in training, and add a test that feeds the deployed endpoint the same prompts as the offline set and checks that the output is exactly the expected line.
</details>

---

## Key takeaways

- **What does a capstone hand in?** A budget, a leakage-checked task, baselines, an adapter, an evaluation on two sets with intervals, a re-test of every shipped file format and a model card, each number with a command behind it.
- **Does the memory budget predict the peak?** No: it is a lower bound. Static memory and logits for Qwen2.5-0.5B at batch 8 and 128 tokens came to 1,967 MiB while the measured LoRA peak was 5,141 MiB; the budget rules models out (Llama-3-8B in 16-bit needs 15,957 MiB) but cannot rule them in.
- **What did the test sets show?** The easy sets scored base 0/100, a two-example prompt 100 and 98, and every fine-tuned file 100/100, so they could not rank candidates; the harder set scored 48/100 for the two-example prompt, 100 for the adapter, the merged and the 8-bit files, and 76 for the 4-bit file.
- **What does a perfect score on a small test mean?** Less than it looks: 30 of 30 has a 95% lower bound of 0.886 and fails a 0.90 gate, while 35 of 35 passes it at 0.901.
- **Is quantizing after merging free?** Not for the 4-bit file here: all 24 errors were in the role field and the interval was 0.668 to 0.833, while the 8-bit file kept 100/100 on 601 MiB against 430 MiB; one adapter and one seed, so test your own file.
- **Which silent failure costs the most?** A wrong stop id: the same weights scored 100/100 with id 151643 and 0/100 with 151645, with no error raised, because generation ran to the length limit and the first line carried a continuation.
- **What does the model card have to say about what was not measured?** Generation speed, other tasks, real user text, multiple seeds for the quantized files and any preference stage; a card that lists only what passed is a sales page.

## Glossary: terms in one line

- **held-out set**: examples the model never saw in training or in the prompt, used to score it.
- **leakage check**: a test that no (name, city) pair or prompt appears in both the training set and a test set.
- **Wilson interval**: a 95% confidence interval for a proportion measured on a small test set.
- **gate**: a pass or fail rule fixed before the run, here that the lower end of the interval clears a bar on every test set.
- **merge**: adding the adapter's low-rank product into the base weights so that the result is a single ordinary model file.
- **NF4**: a 4-bit data type whose 16 levels are normal quantiles; with double quantization it costs about 4.13 bits per weight.
- **LLM.int8()**: 8-bit matrix multiplication that keeps outlier feature columns in 16-bit.
- **end-of-text token**: the special token that tells generation to stop; its id differs between sibling models.
- **model card**: a one-page description of a model, its data, its measured results and what was not measured.

---

## Further Reading & Sources

- [LoRA: Low-Rank Adaptation of Large Language Models (Hu et al., 2021)](https://arxiv.org/abs/2106.09685) - the adapter trained here; Module 12.
- [QLoRA: Efficient Finetuning of Quantized LLMs (Dettmers et al., 2023)](https://arxiv.org/abs/2305.14314) - NF4, double quantization and training on a 4-bit base; Module 13.
- [LLM.int8(): 8-bit Matrix Multiplication for Transformers at Scale (Dettmers et al., 2022)](https://arxiv.org/abs/2208.07339) - the 8-bit method used for the 601 MiB file, and the outlier analysis.
- [GPTQ: Accurate Post-Training Quantization for Generative Pre-trained Transformers (Frantar et al., 2022)](https://arxiv.org/abs/2210.17323) - one-shot weight quantization; Module 15.
- [ggml and llama.cpp quantization sources](https://github.com/ggml-org/llama.cpp/tree/master/ggml/src) - the Q8_0 and Q4_0 block formats read in Module 15.
- [Qwen2.5-0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B) - the base model in every measurement above.

---

## Next

[Track 05: GPUs & GenAI Hardware](../../05-gpus-and-genai-hardware/README.md)
