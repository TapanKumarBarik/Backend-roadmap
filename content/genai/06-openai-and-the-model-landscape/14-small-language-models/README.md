# Small Language Models

> **Difficulty**: Intermediate | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Small Language Models:**
> **"Small" is a cost and a deployment property, not a parameter count, and a small model is only useful where you have measured it on your own task.** Decoding a token reads every weight once, so on a given machine tokens per second is about memory bandwidth divided by model bytes. A small model can be cheap and fast and still be unsuitable, and a still smaller model fine-tuned for one task can match a general one: this lesson measures both. The pattern that follows is a cascade: let the cheap model answer when it is confident and escalate when it is not, then check on held-out data that the thresholds you chose still hold.

---

After this lesson you can compare small models by what they cost in memory (weights, embedding share, KV cache) and not just by their name; predict a CPU's decode speed from model bytes and a bandwidth measurement and check the prediction; measure a small model and a fine-tuned encoder on a labelled dataset; read a confidence calibration table; build a two-stage cascade, price it in measured seconds, and see why a threshold chosen on one set of reviews has to be re-checked on another; and say what a confident small model cannot catch. All measurements are from this machine on 2026-12-26 (a laptop CPU with 16 threads, with other work running at the same time; the numbers show the shape and are not benchmarks). All papers and model cards cited were opened the same day.

## 1. The question this lesson answers

Lesson 12 sized 7 to 72 billion parameter models. Below roughly 4 billion parameters a different set of questions applies. Which of these models is actually small in the dimension you care about (disk, RAM, per-token latency, long context)? What does a small model give up, and how would you find out for your task instead of trusting a benchmark table? When is a model of 67 million parameters, trained for one task, a better answer than one of 500 million that can do anything? And how do you combine a small model and a larger one so that most requests are cheap and the hard ones are still answered well?

---

## 2. Visual Mental Models

### Why decoding speed is set by bytes, not by FLOPs

```mermaid
flowchart TD
    A["One new token"] --> B["Read every weight once from memory"]
    B --> C["Few arithmetic operations per byte read"]
    C --> D["Time per token is about model bytes divided by memory bandwidth"]
```

A forward pass for one new token multiplies a vector by each weight matrix. Every weight is read once and used for about two operations (a multiply and an add), so the processor spends its time waiting for memory. That is why halving the bytes per weight (a lower precision) roughly doubles decode speed, and why the speed of a small model on a given machine is predicted by its size in bytes. Section 5 measures it.

### A cascade: the cheap model answers, the expensive one is the fallback

```mermaid
flowchart TD
    R["Request"] --> S["Small model answers with a confidence"]
    S -- "confidence at or above the threshold" --> K["Keep the small answer"]
    S -- "confidence below the threshold" --> L["Escalate to the larger model"]
```

Every request pays for the small model. Only the escalated share also pays for the large one, so the cost per request is the small model's cost plus the escalated share times the large model's cost. Whether this saves money and keeps accuracy depends on two things you must measure: how the small model's confidence is distributed, and whether its confidence means what it says.

---

## 3. Worked Example: What Fits and How Fast, From Numbers You Can Check

> [!NOTE]
> **A constructed scenario, not a real incident.** The product, the requirement and the machine budget are made up. The model sizes come from the Hub's metadata, and the bandwidth is the one measured on this machine in Section 5.

**Setup.** A tool must run a text classifier inside a desktop application, with no network and no GPU, on a laptop-class CPU. The candidates are Qwen2.5-0.5B-Instruct (494,032,768 parameters) and a 67-million-parameter encoder (DistilBERT fine-tuned for sentiment, 66,955,010 parameters).

**Weights.** At bf16 (2 bytes) the 0.5B model is 988,065,536 bytes, which is 0.99 GB, the figure Lesson 12 measured on its loaded tensors. At float32 it is 1,976,131,072 bytes. At 4 bits per parameter the arithmetic gives 247,016,384 bytes, a floor because real 4-bit formats add scales. The encoder is about 268 MB at float32.

**Decode speed ceiling.** On this machine a matrix-vector product over a 1 GiB matrix reads about 41.5 GB/s (Section 5). If decoding only waits for memory, the ceiling is bandwidth divided by bytes: 41.5e9 / 988,065,536 = 42 tokens per second at bf16, 41.5e9 / 1,976,131,072 = 21 at float32, and 41.5e9 / 247,016,384 = 168 at 4 bits (a ceiling, for the reason above). The measured float32 run reached 9.4 tokens per second, 45% of the 21 ceiling, because attention, normalisation, sampling and Python overhead all take time that is not weight reading. The ceiling is useful for ranking choices and spotting nonsense (a claim of 200 tokens per second at float32 on this machine would be impossible), not for predicting the exact speed.

**KV cache.** The 0.5B model's cache is 12,288 bytes per token (Lesson 12 verified this on the cache tensors), so a 4,096-token context is 50,331,648 bytes, 48 MiB. For this model the cache is small next to the weights. That is not true of every small model, and Section 5 shows a 1.7B model whose cache at 8k tokens is bigger than its 4-bit weights.

**What the numbers say, and what they do not.** The memory arithmetic says both candidates fit comfortably in a few GB of RAM. The speed arithmetic says the 0.5B model needs about a second for a 20-token answer at float32. Neither says the 0.5B model gives good answers for the application. That is a measurement, and Section 5 makes it: on a sentiment dataset the two candidates are within a point of each other, which changes what "small" should mean in your design.

---

## 4. Runnable Python Example: When Does a Cascade Pay?

The program below uses only the standard library, so the Run button works. It builds a **constructed** population of 20,000 requests, each with a small-model confidence between 0.5 and 1, and runs a cascade at several thresholds under two small models: a calibrated one (right with probability equal to its confidence) and an overconfident one (it claims 0.95 and is right about 66% of the time). The large model is right 95% of the time, independently. Costs are made-up units (1 for the small model, 10 for the large). None of these numbers is a measurement; Section 5 repeats the experiment on real models and real data.

```python
import random

# CONSTRUCTED data, not a measurement. Each request has a small-model confidence c in [0.5, 1].
# A calibrated small model is right with probability c. An overconfident one is right less often than it claims.
# The large model is right 95% of the time, independently of the small one. Costs are made-up units.
N, C_SMALL, C_LARGE, P_LARGE = 20000, 1.0, 10.0, 0.95
rng = random.Random(0)
requests = [(rng.uniform(0.5, 1.0), rng.random(), rng.random()) for _ in range(N)]   # (confidence, draw for small, draw for large)

def run(p_correct, threshold):
    right = escalated = 0
    for c, u_s, u_l in requests:
        if c < threshold:
            escalated += 1; right += u_l < P_LARGE            # the large model answers
        else:
            right += u_s < p_correct(c)                       # the small answer is kept
    share = escalated / N
    return right / N, share, C_SMALL + share * C_LARGE        # the small model always runs first

calibrated = lambda c: c
overconfident = lambda c: 0.5 + 0.35 * (c - 0.5)             # says 0.95, is right 0.66 of the time at the top

for name, f in (("calibrated small model", calibrated), ("overconfident small model", overconfident)):
    print(f"\n{name}: small alone {run(f, 0.0)[0]:.3f}, large alone {P_LARGE:.3f} (cost {C_LARGE:.0f})")
    print(f"{'threshold':>10}{'escalated':>11}{'accuracy':>10}{'cost':>8}")
    for t in (0.0, 0.6, 0.7, 0.8, 0.9, 0.95, 1.01):
        acc, share, cost = run(f, t)
        print(f"{t:>10.2f}{share:>10.1%}{acc:>10.3f}{cost:>8.2f}")
# Closed form for the cost: every request pays the small model, the escalated share also pays the large one
print(f"\ncost formula at threshold 0.8: {C_SMALL + (0.8 - 0.5) / 0.5 * C_LARGE:.2f} = small + escalated share x large (share = 0.6 since confidence is uniform on 0.5 to 1)")
```

**Output:**

```text

calibrated small model: small alone 0.747, large alone 0.950 (cost 10)
 threshold  escalated  accuracy    cost
      0.00      0.0%     0.747    1.00
      0.60     20.1%     0.827    3.01
      0.70     40.4%     0.888    5.04
      0.80     60.6%     0.926    7.06
      0.90     80.7%     0.947    9.07
      0.95     90.7%     0.950   10.07
      1.01    100.0%     0.948   11.00

overconfident small model: small alone 0.587, large alone 0.950 (cost 10)
 threshold  escalated  accuracy    cost
      0.00      0.0%     0.587    1.00
      0.60     20.1%     0.673    3.01
      0.70     40.4%     0.753    5.04
      0.80     60.6%     0.825    7.06
      0.90     80.7%     0.891    9.07
      0.95     90.7%     0.922   10.07
      1.01    100.0%     0.948   11.00

cost formula at threshold 0.8: 7.00 = small + escalated share x large (share = 0.6 since confidence is uniform on 0.5 to 1)
```

Reading it. **Calibrated.** With a calibrated small model the accuracy climbs with the threshold: 0.827 when 20% of requests escalate, 0.926 when 61% do, and the large model's 0.950 when about 90% do. The cost climbs with it, from 1.00 to 7.06 at 61% and 10.07 at 91%. The cascade is cheapest where it escalates the least, and it recovers most of the large model's accuracy at a threshold that is not the largest one. **Uniform confidence is the worst case for savings.** Here confidence is spread evenly from 0.5 to 1, so many requests are uncertain, and getting within one point of the large model (0.947 at 0.9) already costs 9.07 of the 10 for always using the large model. A cascade saves money when most requests are confident, which is a property of the model and the data. **Overconfident.** The same thresholds give much worse accuracy: 0.825 at the same 61% escalation instead of 0.926, and a threshold of 0.95 still leaves 0.922. The model's stated confidence was higher than its accuracy, so the filter let wrong answers through. Calibration is not a detail; it decides whether the rule works. **The cost formula** at the end is the whole cost model: small cost plus escalated share times large cost.

---

## 5. Practical CLI Workflows: Measure the Small Model

These ran on 2026-12-26 with Python 3.13, `torch` 2.16.0 (CPU build, 16 threads), `transformers` 5.27.1 and `huggingface_hub` 2.8.0. The network was slow that day (about 200 KB/s), so I used models that were already on the machine: Qwen2.5-0.5B-Instruct, `distilbert-base-uncased-finetuned-sst-2-english`, and the GPT-2 family. The programs need those libraries and files, so they are plain blocks. Nothing here used the GPU.

### Step 1: what "small" costs, from the Hub's metadata

```python
import json
from huggingface_hub import HfApi, hf_hub_download
api = HfApi()
repos = ["HuggingFaceTB/SmolLM2-135M-Instruct", "HuggingFaceTB/SmolLM2-360M-Instruct", "Qwen/Qwen2.5-0.5B-Instruct", "unsloth/Llama-3.2-1B-Instruct",
         "Qwen/Qwen2.5-1.5B-Instruct", "HuggingFaceTB/SmolLM2-1.7B-Instruct", "unsloth/Llama-3.2-3B-Instruct", "Qwen/Qwen2.5-3B-Instruct", "microsoft/Phi-3-mini-4k-instruct", "Qwen/Qwen2.5-7B-Instruct"]
print(f"{'model':<36}{'params':>14}{'embed share':>13}{'layers':>7}{'hidden':>7}{'kv heads':>9}{'vocab':>8}{'tied':>6}  license")
for r in repos:
    meta = api.get_safetensors_metadata(r); n = sum(meta.parameter_count.values())
    c = json.load(open(hf_hub_download(r, "config.json")))
    emb = c["vocab_size"] * c["hidden_size"] * (1 if c.get("tie_word_embeddings") else 2)
    lic = api.model_info(r).card_data.license
    print(f"{r.split('/')[-1]:<36}{n:>14,}{100 * emb / n:>12.1f}%{c['num_hidden_layers']:>7}{c['hidden_size']:>7}{c.get('num_key_value_heads', c['num_attention_heads']):>9}{c['vocab_size']:>8}{str(c.get('tie_word_embeddings', False)):>6}  {lic}")
```

**Output:**

```text
model                                       params  embed share layers hidden kv heads   vocab  tied  license
SmolLM2-135M-Instruct                  134,515,008        21.0%     30    576        3   49152  True  apache-2.0
SmolLM2-360M-Instruct                  361,821,120        13.0%     32    960        5   49152  True  apache-2.0
Qwen2.5-0.5B-Instruct                  494,032,768        27.6%     24    896        2  151936  True  apache-2.0
Llama-3.2-1B-Instruct                1,235,814,400        21.3%     16   2048        8  128256  True  llama3.2
Qwen2.5-1.5B-Instruct                1,543,714,304        15.1%     28   1536        2  151936  True  apache-2.0
SmolLM2-1.7B-Instruct                1,711,376,384         5.9%     24   2048       32   49152  True  apache-2.0
Llama-3.2-3B-Instruct                3,212,749,824        12.3%     28   3072        8  128256  True  llama3.2
Qwen2.5-3B-Instruct                  3,085,938,688        10.1%     36   2048        2  151936  True  other
Phi-3-mini-4k-instruct               3,821,079,552         5.2%     32   3072       32   32064 False  mit
Qwen2.5-7B-Instruct                  7,615,616,512        14.3%     28   3584        4  152064 False  apache-2.0
```

Three patterns. **The embedding share is large at the small end.** The embedding table is `vocab x hidden`; Qwen2.5-0.5B's table (151,936 x 896) is 27.6% of all its parameters, against 14.3% for its 7B sibling, and SmolLM2-135M's (49,152 x 576) is 21.0%. In every row except Qwen2.5-7B and Phi-3-mini the table is tied (shared between the input embedding and the output projection), which keeps it from being counted twice. **The vocabulary is a design choice that is paid in the small models first**: SmolLM2 uses 49,152 entries and Llama 3.2 128,256, so the same hidden size spends very different fractions on it, and Lesson 12 showed what the larger vocabulary buys in tokens per sentence. **The licences differ**: three of these are Apache-2.0, one MIT (Phi-3-mini), one `llama3.2` and one `other` (Qwen2.5-3B), so Lesson 12's rule about reading the file applies unchanged.

### Step 2: small is not the same as small in memory

```python
import json
from huggingface_hub import HfApi, hf_hub_download
api = HfApi()
print(f"{'model':<26}{'params':>14}{'KV heads':>9}{'KV B/token':>12}{'KV at 8k':>10}{'4-bit weights':>15}{'KV 8k / weights':>17}")
for r in ["HuggingFaceTB/SmolLM2-135M-Instruct", "Qwen/Qwen2.5-0.5B-Instruct", "unsloth/Llama-3.2-1B-Instruct", "Qwen/Qwen2.5-1.5B-Instruct", "HuggingFaceTB/SmolLM2-1.7B-Instruct", "Qwen/Qwen2.5-3B-Instruct", "microsoft/Phi-3-mini-4k-instruct"]:
    c = json.load(open(hf_hub_download(r, "config.json")))
    n = sum(api.get_safetensors_metadata(r).parameter_count.values())
    hd = c.get("head_dim") or c["hidden_size"] // c["num_attention_heads"]
    kv = 2 * c["num_hidden_layers"] * c.get("num_key_value_heads", c["num_attention_heads"]) * hd * 2
    w4 = n * 0.5
    print(f"{r.split('/')[-1][:25]:<26}{n:>14,}{c.get('num_key_value_heads', c['num_attention_heads']):>9}{kv:>12,}{kv * 8192 / 2**20:>8.0f}Mi{w4 / 2**20:>13.0f}Mi{kv * 8192 / w4:>16.2f}x")
```

**Output:**

```text
model                             params KV heads  KV B/token  KV at 8k  4-bit weights  KV 8k / weights
SmolLM2-135M-Instruct        134,515,008        3      23,040     180Mi           64Mi            2.81x
Qwen2.5-0.5B-Instruct        494,032,768        2      12,288      96Mi          236Mi            0.41x
Llama-3.2-1B-Instruct      1,235,814,400        8      32,768     256Mi          589Mi            0.43x
Qwen2.5-1.5B-Instruct      1,543,714,304        2      28,672     224Mi          736Mi            0.30x
SmolLM2-1.7B-Instruct      1,711,376,384       32     196,608    1536Mi          816Mi            1.88x
Qwen2.5-3B-Instruct        3,085,938,688        2      36,864     288Mi         1471Mi            0.20x
Phi-3-mini-4k-instruct     3,821,079,552       32     393,216    3072Mi         1822Mi            1.69x
```

The KV cache per token depends on the layers, the number of KV heads and the head dimension, not on the parameter count. Qwen2.5-1.5B (2 KV heads) needs 28,672 bytes per token; SmolLM2-1.7B, about the same size, has 32 KV heads and needs 196,608, seven times more. At an 8,192-token context SmolLM2-1.7B's cache is 1,536 MiB, 1.88 times its 4-bit weights, while Qwen2.5-1.5B's is 0.30 times. Phi-3-mini (3.8B) has 32 KV heads too and 3,072 MiB of cache at 8k against 1,822 MiB of 4-bit weights. So for long contexts the smaller of two similar models can be the one that runs out of memory first, and the number to compare is weights plus cache at the context you need, which is Lesson 12's budget applied to small models.

### Step 3: decode speed against the bandwidth ceiling

```python
import time, torch, transformers, platform
from transformers import AutoTokenizer, AutoModelForCausalLM
print("torch", torch.__version__, "transformers", transformers.__version__, "threads", torch.get_num_threads())

# 1. The ceiling: how fast can this CPU stream a matrix once, the way a matrix-vector product does?
W = torch.randn(16384, 16384)            # 1 GiB in float32
x = torch.randn(16384)
for _ in range(3): torch.mv(W, x)
times = []
for _ in range(10):
    t0 = time.perf_counter(); torch.mv(W, x); times.append(time.perf_counter() - t0)
ceiling = W.numel() * 4 / min(times) / 1e9
print(f"matrix-vector product over {W.numel() * 4 / 2**30:.1f} GiB: best {min(times) * 1000:.0f} ms = {ceiling:.1f} GB/s read")
del W

# 2. Decode speed, batch 1, greedy, 40 new tokens, float32, raw text prompt
print(f"\n{'model':<28}{'parameters':>14}{'weights GB':>11}{'tokens/s':>10}{'bytes read/s':>14}{'of ceiling':>11}")
for name in ("gpt2", "gpt2-medium", "Qwen/Qwen2.5-0.5B-Instruct", "gpt2-large"):
    tok = AutoTokenizer.from_pretrained(name)
    model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
    ids = tok("The sky is blue because", return_tensors="pt")
    gen = lambda n: model.generate(**ids, max_new_tokens=n, min_new_tokens=n, do_sample=False, pad_token_id=tok.eos_token_id)
    with torch.no_grad():
        gen(4)
        rates = []
        for _ in range(3):
            t0 = time.perf_counter(); gen(40); rates.append(40 / (time.perf_counter() - t0))
    n = sum(p.numel() for p in model.parameters()); nbytes = n * 4; r = max(rates)
    print(f"{name.split('/')[-1]:<28}{n:>14,}{nbytes / 1e9:>11.2f}{r:>10.1f}{nbytes * r / 1e9:>11.1f} GB/s{100 * nbytes * r / 1e9 / ceiling:>9.0f}%", flush=True)
    del model
```

**Output:**

```text
torch 2.16.0+cpu transformers 5.27.1 threads 16
matrix-vector product over 1.0 GiB: best 26 ms = 41.5 GB/s read

model                           parameters weights GB  tokens/s  bytes read/s of ceiling
gpt2                           124,439,808       0.50      30.9       15.4 GB/s       37%
gpt2-medium                    354,823,168       1.42      12.0       17.0 GB/s       41%
Qwen2.5-0.5B-Instruct          494,032,768       1.98       9.4       18.6 GB/s       45%
gpt2-large                     774,030,080       3.10       5.7       17.5 GB/s       42%
```

The matrix-vector ceiling is 41.5 GB/s on this machine. The four models read between 15.4 and 18.6 GB/s of weights while decoding, 37% to 45% of that ceiling, and the speed falls as the bytes grow: 30.9 tokens per second for 0.50 GB, 12.0 for 1.42 GB, 9.4 for 1.98 GB and 5.7 for 3.10 GB. Tokens per second times bytes is nearly constant, which is the signature of a memory-bound loop. The fraction of the ceiling is below one because of everything that is not reading weights, and because 16 threads shared the machine with other work. Qwen2.5-0.5B reads 18.6 GB/s against `gpt2-medium`'s 17.0; I did not investigate why (the architectures and the kernels differ), and single noisy runs cannot separate the causes. These are single runs of 40 tokens at batch 1, the best of three, and I would not publish them as a benchmark.

### Step 4: how good is a 0.5B model at a task, zero-shot?

The task is sentiment on the 872 reviews of the GLUE SST-2 validation set (444 positive, 428 negative, real labels). The prompt asks for one word, and the program compares the logit of the single token `positive` with the single token `negative` at the answer position, so the answer is always one of the two and a confidence comes for free (the two-way softmax).

```python
import json, sys, time, torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
name = sys.argv[1]; out = sys.argv[2]; limit = int(sys.argv[3]) if len(sys.argv) > 3 else None
print("torch", torch.__version__, "transformers", transformers.__version__, "| model", name)
rows = [json.loads(l) for l in open("sst2_val.jsonl", encoding="utf8")][:limit]
tok = AutoTokenizer.from_pretrained(name); tok.padding_side = "left"
model = AutoModelForCausalLM.from_pretrained(name, dtype=getattr(torch, sys.argv[4] if len(sys.argv) > 4 else "float32")).eval()
pos, neg = tok.encode("positive", add_special_tokens=False), tok.encode("negative", add_special_tokens=False)
print("answer tokens:", pos, neg)
assert len(pos) == 1 and len(neg) == 1
def prompt(s):
    msg = f"Movie review: {s}\nIs the sentiment of this review positive or negative? Answer with one word: positive or negative."
    return tok.apply_chat_template([{"role": "user", "content": msg}], tokenize=False, add_generation_prompt=True)
res = []; t0 = time.time()
for i in range(0, len(rows), 16):
    batch = rows[i:i + 16]
    enc = tok([prompt(r["sentence"]) for r in batch], return_tensors="pt", padding=True)
    with torch.no_grad():
        logits = model(**enc).logits[:, -1, :]
    two = torch.stack([logits[:, pos[0]], logits[:, neg[0]]], dim=1).float()
    p_pos = torch.softmax(two, dim=1)[:, 0]
    for r, p in zip(batch, p_pos.tolist()):
        res.append({"idx": r["idx"], "label": r["label"], "p_pos": p})
print(f"scored {len(res)} reviews in {time.time() - t0:.0f} s")
json.dump(res, open(out, "w"))
acc = sum((r["p_pos"] > 0.5) == bool(r["label"]) for r in res) / len(res)
print(f"accuracy {acc:.3f}")
```

**Output:**

```text
torch 2.16.0+cpu transformers 5.27.1 | model Qwen/Qwen2.5-0.5B-Instruct
answer tokens: [30487] [42224]
scored 872 reviews in 373 s
accuracy 0.920
```

Zero-shot, Qwen2.5-0.5B-Instruct is right on 92.0% of the 872 reviews, in 373 seconds of CPU on a busy machine (0.43 s per review). I had expected a model this small to do worse. It is a very easy, very common task, and the prompt does the work of constraining the output to two tokens; do not read this as "0.5B models are as good as large ones". On a harder task or a different phrasing the number would move, and the point of the step is the method, not the figure.

### Step 5: a model a seventh of the size, trained for one task

The same 872 reviews through DistilBERT fine-tuned on SST-2: an encoder of 66,955,010 parameters whose classification head outputs two probabilities.

```python
import json, sys, time, torch, transformers
from transformers import AutoTokenizer, AutoModelForSequenceClassification
name = "distilbert-base-uncased-finetuned-sst-2-english"
print("torch", torch.__version__, "transformers", transformers.__version__, "| model", name)
rows = [json.loads(l) for l in open("sst2_val.jsonl", encoding="utf8")]
tok = AutoTokenizer.from_pretrained(name)
model = AutoModelForSequenceClassification.from_pretrained(name).eval()
print("labels:", model.config.id2label, "| parameters", f"{sum(p.numel() for p in model.parameters()):,}")
res = []; t0 = time.time()
for i in range(0, len(rows), 32):
    batch = rows[i:i + 32]
    enc = tok([r["sentence"] for r in batch], return_tensors="pt", padding=True, truncation=True)
    with torch.no_grad():
        p = torch.softmax(model(**enc).logits, dim=1)[:, 1]          # index 1 is POSITIVE
    res += [{"idx": r["idx"], "label": r["label"], "p_pos": float(x)} for r, x in zip(batch, p)]
print(f"scored {len(res)} reviews in {time.time() - t0:.0f} s")
json.dump(res, open("sst2_distilbert.json", "w"))
print(f"accuracy {sum((r['p_pos'] > 0.5) == bool(r['label']) for r in res) / len(res):.3f}")
```

**Output:**

```text
torch 2.16.0+cpu transformers 5.27.1 | model distilbert-base-uncased-finetuned-sst-2-english
labels: {0: 'NEGATIVE', 1: 'POSITIVE'} | parameters 66,955,010
scored 872 reviews in 11 s
accuracy 0.911
```

It scores 91.1% in 11 seconds for all 872, 0.013 s per review, about 34 times faster than the 0.5B model per review, and 0.9 points lower. Note that this number is the model's performance on the task it was fine-tuned for, on that task's own validation data; the encoder cannot do anything else, and the LLM can. "Small" can mean a model that has been narrowed to one job, and it is often the first thing to try for a classification or extraction task with labelled data.

### Step 6: how much does the small model's confidence mean?

The next program reads both result files and builds the cascade of Section 2: DistilBERT first, escalate to Qwen2.5-0.5B when DistilBERT's confidence is below a threshold. The cost is measured seconds of CPU per review from the two runs above (the large model's number includes the contention of that run).

```python
import json, random
small = json.load(open("sst2_distilbert.json")); large = json.load(open("sst2_qwen05.json"))
assert [r["idx"] for r in small] == [r["idx"] for r in large]
n = len(small)
def correct(r): return (r["p_pos"] > 0.5) == bool(r["label"])
conf = lambda r: max(r["p_pos"], 1 - r["p_pos"])
cs, cl = [correct(r) for r in small], [correct(r) for r in large]
print(f"{n} SST-2 validation reviews: DistilBERT (small) {sum(cs) / n:.3f} correct, Qwen2.5-0.5B-Instruct (large) {sum(cl) / n:.3f} correct")
print("answers that differ:", sum(a != b for a, b in zip(cs, cl)), "| small right and large wrong:", sum(a and not b for a, b in zip(cs, cl)), "| small wrong and large right:", sum(b and not a for a, b in zip(cs, cl)))

print("\naccuracy of the small model by its own confidence")
edges = [0.5, 0.7, 0.9, 0.99, 0.999, 1.0001]
for lo, hi in zip(edges, edges[1:]):
    idx = [i for i, r in enumerate(small) if lo <= conf(r) < hi]
    if idx: print(f"  confidence {lo:.3f} to {min(hi, 1):.3f}: {len(idx):>4} reviews, {sum(cs[i] for i in idx) / len(idx):.3f} correct")

# Cost = measured CPU seconds per review on this machine (11 s and 373 s for 872 reviews, batch runs, other work was running)
c_small, c_large = 11 / 872, 373 / 872
print(f"\ncascade: escalate to the large model when the small model's confidence is below the threshold (cost: seconds of CPU per review, small {c_small:.3f}, large {c_large:.3f})")
print(f"{'threshold':>9}{'escalated':>11}{'accuracy':>10}{'random escalation, same share':>31}{'cost s/review':>14}")
rng = random.Random(0)
for t in (0.5, 0.7, 0.8, 0.9, 0.95, 0.99, 0.999, 1.01):
    esc = [conf(r) < t for r in small]
    acc = sum(cl[i] if esc[i] else cs[i] for i in range(n)) / n
    frac = sum(esc) / n
    rnd = []
    for _ in range(200):
        e = [rng.random() < frac for _ in range(n)]
        rnd.append(sum(cl[i] if e[i] else cs[i] for i in range(n)) / n)
    cost = c_small + frac * c_large
    print(f"{t:>9.3f}{frac:>10.1%}{acc:>10.3f}{sum(rnd) / len(rnd):>31.3f}{cost:>14.3f}")
print(f"always large: accuracy {sum(cl) / n:.3f}, cost {c_large:.3f}")

# The threshold 0.99 was picked by looking at these same reviews, so check that it holds on each half separately
for label, sl in (("first 436 reviews", slice(0, 436)), ("last 436 reviews", slice(436, 872))):
    s_, l_ = small[sl], large[sl]; m = len(s_)
    cs_, cl_ = [correct(r) for r in s_], [correct(r) for r in l_]
    esc = [conf(r) < 0.99 for r in s_]
    print(f"{label}: DistilBERT {sum(cs_) / m:.3f}, Qwen {sum(cl_) / m:.3f}, cascade at 0.99 {sum(cl_[i] if esc[i] else cs_[i] for i in range(m)) / m:.3f} (escalated {sum(esc) / m:.1%})")
```

**Output:**

```text
872 SST-2 validation reviews: DistilBERT (small) 0.911 correct, Qwen2.5-0.5B-Instruct (large) 0.920 correct
answers that differ: 86 | small right and large wrong: 39 | small wrong and large right: 47

accuracy of the small model by its own confidence
  confidence 0.500 to 0.700:   14 reviews, 0.786 correct
  confidence 0.700 to 0.900:   26 reviews, 0.577 correct
  confidence 0.900 to 0.990:   96 reviews, 0.677 correct
  confidence 0.990 to 0.999:  200 reviews, 0.875 correct
  confidence 0.999 to 1.000:  536 reviews, 0.985 correct

cascade: escalate to the large model when the small model's confidence is below the threshold (cost: seconds of CPU per review, small 0.013, large 0.428)
threshold  escalated  accuracy  random escalation, same share cost s/review
    0.500      0.0%     0.911                          0.911         0.013
    0.700      1.6%     0.911                          0.911         0.019
    0.800      2.9%     0.912                          0.911         0.025
    0.900      4.6%     0.917                          0.911         0.032
    0.950      7.6%     0.922                          0.911         0.045
    0.990     15.6%     0.929                          0.912         0.079
    0.999     38.5%     0.931                          0.914         0.177
    1.010    100.0%     0.920                          0.920         0.440
always large: accuracy 0.920, cost 0.428
first 436 reviews: DistilBERT 0.915, Qwen 0.922, cascade at 0.99 0.940 (escalated 14.2%)
last 436 reviews: DistilBERT 0.906, Qwen 0.917, cascade at 0.99 0.917 (escalated 17.0%)
```

Reading it. **The two models disagree on 86 of 872 reviews**, and each is right where the other is wrong about equally often (39 against 47), so there is something for a cascade to use. **DistilBERT's confidence is informative at the extremes and not in the middle.** Its 536 answers with confidence above 0.999 are 98.5% correct; the 200 between 0.99 and 0.999 are 87.5% correct; the 96 between 0.9 and 0.99 are only 67.7% correct, and the 26 between 0.7 and 0.9 are 57.7%. The 14 in the lowest bin are 78.6% (a tiny bin; do not read a trend into it). **The cascade.** Escalating the 15.6% of reviews with confidence below 0.99 gives 92.9% accuracy at 0.079 s per review, against 92.0% at 0.428 s for always using the large model: 5.4 times cheaper and no worse. Random escalation of the same share gives 91.2%, so the confidence is selecting the right requests. **But the first half and last half disagree on how much it helps.** On the first 436 reviews the cascade is 94.0% against 92.2% for Qwen; on the last 436 it is 91.7% against 91.7%. The threshold of 0.99 was picked by looking at these same reviews, so the whole-set figure is optimistic. What survives on both halves is the cost saving at no loss; the accuracy gain over the large model does not reliably replicate, and a real deployment would choose the threshold on one set and report on another.

### Step 7: what a confidence filter cannot catch

```python
import json
rows = {json.loads(l)["idx"]: json.loads(l)["sentence"] for l in open("sst2_val.jsonl", encoding="utf8")}
small = json.load(open("sst2_distilbert.json")); large = json.load(open("sst2_qwen05.json"))
names = {0: "negative", 1: "positive"}
ok = lambda r: (r["p_pos"] > 0.5) == bool(r["label"])
shown = 0
for s, l in zip(small, large):
    conf = max(s["p_pos"], 1 - s["p_pos"])
    if conf >= 0.999 and not ok(s) and ok(l) and len(rows[s["idx"]]) < 90 and shown < 3:
        print(f"[{names[s['label']]}] {rows[s['idx']]!r}  DistilBERT said {names[int(s['p_pos'] > 0.5)]} at {conf:.4f}, Qwen said {names[int(l['p_pos'] > 0.5)]} at {max(l['p_pos'], 1 - l['p_pos']):.2f}")
        shown += 1
n_wrong_sure = sum(max(s["p_pos"], 1 - s["p_pos"]) >= 0.999 and not ok(s) for s in small)
print(f"DistilBERT wrong with confidence >= 0.999: {n_wrong_sure} of {len(small)} reviews; Qwen right on {sum(ok(l) for s, l in zip(small, large) if max(s['p_pos'], 1 - s['p_pos']) >= 0.999 and not ok(s))} of them")
```

**Output:**

```text
[positive] "if steven soderbergh 's ` solaris ' is a failure it is a glorious failure ."  DistilBERT said negative at 0.9994, Qwen said positive at 0.76
DistilBERT wrong with confidence >= 0.999: 8 of 872 reviews; Qwen right on 2 of them
```

Eight of the 872 reviews were answered wrongly by DistilBERT with a confidence above 0.999, which is why the top bin is 98.5% and not 100%. Qwen got only two of those eight right. The sentence shown is a hedged review ("if ... is a failure it is a glorious failure"): the encoder was certain and wrong. A cascade based on confidence passes such answers through by construction, so the error rate of the kept answers has a floor that the threshold cannot lower. If a confident wrong answer is expensive for your application, you need a different check (a second model that votes, a rule, a human review of a sample) and not a lower threshold.

---

## 6. Going Deeper: Why Small Models Are Better Than Their Size, and How They Get There

**Data over size.** The Phi-3 technical report describes `phi-3-mini` as a 3.8 billion parameter model trained on 3.3 trillion tokens of heavily filtered web data and synthetic data, and reports 69% on MMLU and 8.38 on MT-bench in its abstract, which it says is comparable to models such as Mixtral 8x7B and GPT-3.5, and "small enough to be deployed on a phone". The SmolLM2 paper describes a 1.7 billion parameter model trained on about 11 trillion tokens in several stages, with new datasets built where existing ones were too small or too poor (FineMath, Stack-Edu and SmolTalk), and says it outperforms Qwen2.5-1.5B and Llama3.2-1B. These are the authors' own reports on their own evaluations; the shared pattern is a small model trained for many more tokens than the size alone would suggest, on carefully selected data. This lesson did not re-run those benchmarks.

**Distillation and pruning.** One way to get a small model that is better than its size is to train it on the outputs of a larger one. Whatever the recipe, the evidence for a particular small model is a measurement on tasks like yours, and the families change from month to month: a name in this lesson's table is a date-stamped example, and I make no claim that any of them is the best choice today.

**Where small models help.** Latency (a 30-token answer from a 0.5B model is under 4 seconds at float32 on this machine without a GPU, by the measured 9.4 tokens per second), cost (the cascade in Step 6 cost 5.4 times less per review at the same accuracy), privacy and offline use (nothing leaves the machine), and as the first stage of a pipeline (routing, classification, extraction, guard checks). Where they struggle: tasks that need broad knowledge or long multi-step reasoning, long contexts (Step 2), and instruction following with many constraints, which is a claim about models of this size in general that you should check with your own prompts, not accept.

**Tied embeddings.** In Step 1 almost every model shares one table between input and output. That saves parameters and bytes, but every decode step still reads the whole table as the output projection, so in the speed model above the tied table counts in full as bytes read per token.

**Speculative decoding.** A small model can also speed up a large one: it proposes several tokens and the large model verifies them in one pass, keeping the ones it would have produced itself. That is a use of the same bandwidth argument from the other side, since the large model reads its weights once for several tokens. This lesson did not run it, so I give no speed-up figure.

**Where this goes next.** Lesson 15 puts a quantised small model on a laptop or a phone and looks at what changes (formats, memory, thermal limits). Lesson 17 builds the router that sends a request to a local model or a hosted API. The evaluation tracks come back to measuring a model on your own data, which is what the two programs in Steps 4 to 6 did on a small scale.

---

## 7. Hands-On Lab: Measure, Price, Re-check

**Goal.** By the end you will have predicted a decode speed from bytes, measured two small models on a labelled set, built a cascade and checked it on a second half.

**Setup.** `torch` and `transformers` on a CPU; Qwen2.5-0.5B-Instruct (about 1 GB) and the DistilBERT SST-2 model (about 260 MB) from the Hub; the GLUE SST-2 validation set as a JSONL file of `sentence` and `label`. The programs of Section 5 are the lab.

### Step 1: the toy cascade

Run the program of Section 4. Before reading the table for the overconfident model, predict which threshold first reaches accuracy 0.9.

### Change one thing and predict

In the program, change `P_LARGE = 0.95` to `0.80` and re-read the calibrated table. **Predict** what happens to the accuracy at the threshold 1.01 (everything escalated) and whether the cascade can still beat the large model alone.

<details>
<summary>Answer</summary>

At the threshold 1.01 every request goes to the large model, so the cascade's accuracy is the large model's, about 0.80. At lower thresholds the confident small answers are kept, and a calibrated small model with confidence above 0.8 is right more than 80% of the time on those, so the cascade can beat the large model alone. The run:

```text

calibrated small model: small alone 0.747, large alone 0.800 (cost 10)
 threshold  escalated  accuracy    cost
      0.00      0.0%     0.747    1.00
      0.60     20.1%     0.796    3.01
      0.70     40.4%     0.827    5.04
      0.80     60.6%     0.834    7.06
      0.90     80.7%     0.826    9.07
      0.95     90.7%     0.813   10.07
      1.01    100.0%     0.797   11.00
```

The calibrated cascade reaches 0.834 at threshold 0.80 (60.6% escalated, cost 7.06), above the large model's 0.800, and falls back to 0.797 when everything escalates. Keeping the small answers where the small model is more accurate than the large one is the whole point, and it means the threshold has to be chosen from the measured accuracies of both models. Cost does not change with the large model's accuracy, since it depends only on the escalated share.
</details>

### Step 2: your bandwidth

Run the first half of `decode_speed.py` on your machine (the matrix-vector test only). Divide by the bytes of a model you care about to get a ceiling in tokens per second, then run the model. What fraction of the ceiling do you reach, and does it change with the number of threads (`torch.set_num_threads`)?

### Step 3: your own task

Take 100 labelled examples of your own classification task. Score them with a small LLM using the two-token trick of Step 4 (pick two single-token answers) and with a small fine-tuned or classical model if you have one. Report accuracy and seconds per example.

### Step 4: the second half

Pick a threshold on the first half of your examples and report the cascade's accuracy and escalated share on the second half only. Does the cost saving survive? Does the accuracy?

### Stretch

Count how many examples both models answer wrongly with high confidence in your data. If the number is not zero, what check would you add to the cascade to catch them? No solution is given.

### What you should have noticed

Decode speed follows bytes, and the ceiling is a machine property you can measure in a second. A small model fine-tuned for one task can match a general model several times larger on that task. A cascade saves cost where most requests are confident, and only if confidence is calibrated. The threshold is a fitted parameter and needs held-out data like any other. And a confident wrong answer is invisible to a filter that looks only at confidence.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A small model "fits" on the device but runs out of memory on long inputs.</b></summary>

**Situation.** The model's 4-bit weights are well under the device's memory, yet requests with long documents fail with out-of-memory errors.

**Question.** What do you check?

**Answer.** The KV cache at the longest context you serve: `2 x layers x KV heads x head dim x 2 bytes x tokens x concurrent requests` (Step 2). A small model with many KV heads can have a cache larger than its weights (SmolLM2-1.7B at 8k tokens: 1,536 MiB against 816 MiB of 4-bit weights). A pass is weights plus cache plus working memory under the device limit at the largest planned load; a fail is a model chosen by its parameter count. Fixes in order of cost: shorter context, fewer concurrent requests, a model with fewer KV heads, or a cache stored at lower precision.
</details>

<details>
<summary><b>Checkpoint 2: The cascade saves money in the test and not in production.</b></summary>

**Situation.** A cascade was tuned on a sample, and in production the escalation rate is twice as high as planned.

**Question.** What do you check?

**Answer.** The distribution of the small model's confidence in production against the sample (a different mix of inputs shifts it, and Step 6 showed most of the saving comes from the share of requests with confidence near 1). Check the calibration table again on recent labelled traffic, and re-pick the threshold on a set that is separate from the one you report on. A pass is an escalated share and accuracy close to the held-out numbers; a fail is a table whose bins no longer match. If the traffic changed, the small model may need more training data, or the cascade needs a third stage.
</details>

<details>
<summary><b>Checkpoint 3: A confident wrong answer got through.</b></summary>

**Situation.** A small model returned a wrong label with 0.9994 confidence, the cascade kept it, and a user saw it.

**Question.** What do you do?

**Answer.** Accept that a confidence filter cannot catch this (Step 7: 8 of 872 reviews, 0.9%). Measure the rate of confident errors on labelled data, decide whether it is acceptable for the application, and if it is not add a check that does not share the small model's blind spot: a second, different model whose disagreement triggers escalation, a rule on known tricky patterns, or review of a sample. In Step 6 the two models disagreed on 86 reviews, and disagreement is a signal the confidence of one model does not give. A pass is a measured confident-error rate with a plan for it; a fail is a threshold raised to 0.9999 in the hope that it goes away.
</details>

---

## Key takeaways

- **What is a small language model?** One whose cost fits a constraint you have (RAM, latency, price): in this lesson 67 million to 3.8 billion parameters, and the useful measure is bytes read per token plus the cache, not the parameter count.
- **How fast can a CPU decode?** About bandwidth divided by model bytes: 41.5 GB/s over a 0.99 GB bf16 model gives a ceiling of 42 tokens per second, and the measured float32 runs reached 37% to 45% of their ceilings (30.9 to 5.7 tokens per second from 0.50 to 3.10 GB).
- **Why can a small model run out of memory?** The KV cache does not shrink with the parameter count: SmolLM2-1.7B needs 196,608 bytes per token (32 KV heads) against 28,672 for Qwen2.5-1.5B (2 KV heads), and at 8k tokens its cache is 1.88 times its 4-bit weights.
- **Why is the embedding table a big share of a small model?** `vocab x hidden` does not shrink with depth: 27.6% of Qwen2.5-0.5B and 21.0% of SmolLM2-135M, against 14.3% for Qwen2.5-7B.
- **Can a tiny specialised model match a general one?** On SST-2 a 67M DistilBERT scored 91.1% against 92.0% for zero-shot Qwen2.5-0.5B-Instruct, at 0.013 s against 0.43 s per review; it can do only that task.
- **When does a cascade pay?** When most requests are confident and the confidence is calibrated: escalating the 15.6% of reviews below confidence 0.99 gave 92.9% at 0.079 s per review against 92.0% at 0.428 s for the large model alone.
- **Can you trust the threshold you tuned?** Not on the data you tuned it on: the cascade beat the large model by 1.8 points on the first half and tied it on the second, so keep a held-out half.
- **What does a confidence filter miss?** Confident errors: DistilBERT was wrong on 8 of 872 reviews with confidence above 0.999 and Qwen fixed two of them, so a different check is needed where those matter.

## Glossary: terms in one line

- **small language model**: a model small enough to meet a latency, memory or price constraint, in this lesson under about 4 billion parameters.
- **memory-bound**: limited by how fast data moves from memory, not by arithmetic, as single-token decoding is.
- **bandwidth ceiling**: bytes of memory read per second divided by model bytes, an upper bound on tokens per second.
- **tied embeddings**: one table used for both the input embedding and the output projection.
- **KV cache per token**: 2 x layers x KV heads x head dim x bytes, independent of the parameter count.
- **zero-shot**: asking a model to do a task with an instruction and no examples.
- **calibration**: the match between a model's stated confidence and how often it is right.
- **cascade**: a small model answers first and a larger one handles the requests the small one is unsure about.
- **threshold**: the confidence below which a cascade escalates, a parameter to fit on held-out data.
- **distillation**: training a smaller model on the outputs of a larger one.

---

## Further Reading & Sources

Papers and pages were opened through WebFetch and repositories were read through the Hub API for this lesson (2026-12-26).

- [Phi-3 Technical Report: A Highly Capable Language Model Locally on Your Phone (Abdin et al., 2024)](https://arxiv.org/abs/2404.14219) - phi-3-mini: 3.8B parameters, 3.3T tokens, the data approach, the abstract's benchmark claims.
- [SmolLM2: When Smol Goes Big - Data-Centric Training of a Small Language Model (2025)](https://arxiv.org/abs/2502.02737) - a 1.7B model, about 11T tokens, the new datasets.
- Model repositories whose `config.json` and metadata were read for Step 1: [HuggingFaceTB/SmolLM2-135M-Instruct](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct), [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct), [Qwen/Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct), [HuggingFaceTB/SmolLM2-1.7B-Instruct](https://huggingface.co/HuggingFaceTB/SmolLM2-1.7B-Instruct), [microsoft/Phi-3-mini-4k-instruct](https://huggingface.co/microsoft/Phi-3-mini-4k-instruct), and the others in the table.
- [distilbert-base-uncased-finetuned-sst-2-english](https://huggingface.co/distilbert-base-uncased-finetuned-sst-2-english) - the fine-tuned encoder of Steps 5 and 6.
- [GLUE benchmark data on the Hub (nyu-mll/glue)](https://huggingface.co/datasets/nyu-mll/glue) - the SST-2 validation set used for Steps 4 to 7.

---

## Next

Continue to **[15-on-device-and-edge-inference](../15-on-device-and-edge-inference/README.md)** to move a small model onto a laptop or phone: the file formats, the memory limits and what changes when the machine is a battery-powered device.
