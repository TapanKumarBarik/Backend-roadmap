# Module 02: BERT Architecture Deep Dive

> **Difficulty**: Intermediate | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of BERT's Architecture:**
> **A BERT input is three tables added together, and a BERT output is two tensors.** The word, position and segment embeddings are summed before layer 0. After 12 identical encoder layers you get one vector per token (`last_hidden_state`, for token tasks) and one vector for the whole input (`pooler_output`, built from `[CLS]`, for sequence tasks). Everything else, from the 109,482,240 parameters to the hard limit of 512 tokens, follows from those two facts and the config.

**The question this lesson answers:** what exactly is inside `bert-base-uncased`, where do its 109,482,240 parameters live, what must you feed it and what do you get back, and which limits (512 tokens, segment ids) will bite you in practice? You should leave able to rebuild the parameter count from six config numbers, to say when to use which output, and to build a sentence-pair input correctly.

---

## 1. Visual Mental Models: Three Embeddings In, Two Tensors Out

**Step 1: the input is a sum of three lookups**

```mermaid
flowchart TD
    W["Word embedding<br/>30,522 x 768"] --> S["Add, LayerNorm, dropout"]
    P["Position embedding<br/>512 x 768 (learned)"] --> S
    G["Segment embedding<br/>2 x 768"] --> S
    S --> E["12 encoder layers<br/>12 heads, 768 wide, 3072 inside"]
```

**Step 2: the stack gives two outputs**

```mermaid
flowchart TD
    E["Output of the 12th layer"] --> L["last_hidden_state<br/>(batch, length, 768)<br/>one vector per token"]
    E --> C["Take position 0, the [CLS] token"]
    C --> Q["Linear 768 to 768, then tanh"]
    Q --> O["pooler_output<br/>(batch, 768)<br/>one vector per input"]
```

**Step 3: how a sentence pair is laid out**

```mermaid
flowchart TD
    A["Segment 0<br/>[CLS] the weather is nice [SEP]"] --> B["Segment 1<br/>i agree with you [SEP]"]
```

The pair is one sequence of 11 pieces: `[CLS]`, four words, `[SEP]`, four words, `[SEP]`. A second input, `token_type_ids`, holds `0` for the first segment (including its `[SEP]`) and `1` for the second. The position table is *learned*, with exactly 512 rows, so position 512 does not exist.

The next-sentence task explains why `[CLS]` carries a summary. During pretraining the input is `[CLS] A [SEP] B [SEP]`, and for 50% of examples `B` really follows `A` while for the other 50% it is a random sentence; a small classifier on the pooled `[CLS]` vector predicts which (the paper calls this NSP). The pooler layer is trained by that task. Module 04 covers why later models dropped it.

---

## 2. Reference: `bert-base-uncased` Configuration

| Config key | Value | What it does |
| :--- | :--- | :--- |
| `num_hidden_layers` | 12 | Stacked encoder layers |
| `num_attention_heads` | 12 | 12 heads of width 64, since 12 x 64 = 768 |
| `hidden_size` | 768 | Width of every token vector |
| `intermediate_size` | 3072 | Inner width of the feed-forward layer, 4 x 768 |
| `vocab_size` | 30522 | WordPiece vocabulary |
| `max_position_embeddings` | 512 | Rows in the learned position table |
| `type_vocab_size` | 2 | Rows in the segment table |
| `hidden_act` | gelu | Activation inside the feed-forward layer |

| Tensor | Shape | Use |
| :--- | :--- | :--- |
| `input_ids` | (batch, length) | WordPiece ids, starting with `[CLS]` (id 101) |
| `token_type_ids` | (batch, length) | 0 or 1 per token: which segment |
| `attention_mask` | (batch, length) | 1 for real tokens, 0 for padding |
| `last_hidden_state` | (batch, length, 768) | Token tagging (NER), span extraction, masked-word prediction |
| `pooler_output` | (batch, 768) | Whole-input classification and the NSP head |

---

## 3. Worked Example: A Sentence-Pair Input Built the Wrong Way

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup is invented. It names no real company or team and claims no accuracy loss or crash rate from a real system. The probabilities below were produced by running `bert-base-uncased` with its pretrained next-sentence head, as in the lab.

**Setup (assumptions).** A team feeds BERT two support-ticket snippets to decide whether the second continues the first. To save work, they join the two strings as `A + " [SEP] " + B` before tokenizing, or they build the tensors by hand and leave `token_type_ids` as all zeros. Everything runs; nothing raises an error.

**What the pretrained next-sentence head says** (probability that `B` follows `A`):

| Pair | Correct pair encoding | All-zero `token_type_ids` | One joined string |
| :--- | :--- | :--- | :--- |
| weather is nice / "I agree with you, it is a lovely day." (a continuation) | 1.0000 | 0.9999 | 0.9999 |
| weather is nice / "Quarterly revenue grew by four percent." (unrelated) | 0.0000 | 0.9998 | 0.9998 |
| "She opened the oven door." / "A smell of fresh bread filled the kitchen." | 1.0000 | 0.9991 | 0.9991 |
| "She opened the oven door." / "The treaty was signed in 1648." | 0.0000 | 0.9997 | 0.9997 |

With the correct encoding the head separates coherent from unrelated pairs. With every token labelled segment 0 it says "continuation" for everything with 0.999 or more, so it can no longer tell the pairs apart. A joined string gets all-zero segment ids too, because the tokenizer only assigns segment 1 when you pass the two texts as a pair. The model was pretrained with both segment embeddings in use, so its second-sentence rows are silently unused.

The same wiring mistake shows up at the other end: a text over 512 pieces raises an error from the position table (lab step 2), so truncation has to be set explicitly. The fix for both is a few lines: pass the two texts to the tokenizer as a pair, set `truncation=True, max_length=512`, and add a test that a known pair gets segment ids with both 0 and 1.

---

## 4. Runnable Python Example: Rebuild the Parameter Count From the Config

The program below uses only the standard library (Run button). It computes the weights of a BERT encoder from the six config numbers, with biases and LayerNorms included, and compares the total with the real checkpoint's 109,482,240. It also prices a larger vocabulary and counts attention scores. The output was produced by running it.

### Python (`bert_param_count.py`)

```python
def bert_params(vocab=30522, hidden=768, layers=12, heads=12, ffn=3072, max_pos=512, segments=2):
    """Count the weights of a BERT encoder from its config numbers (bias terms included)."""
    assert hidden % heads == 0
    ln = 2 * hidden                                              # LayerNorm: scale and shift
    embeddings = {
        "word": vocab * hidden,
        "position": max_pos * hidden,
        "segment": segments * hidden,
        "LayerNorm": ln,
    }
    attention = 4 * (hidden * hidden + hidden)                   # query, key, value, output (weights + biases)
    feed_forward = (hidden * ffn + ffn) + (ffn * hidden + hidden)
    one_layer = attention + feed_forward + 2 * ln                # two LayerNorms per layer
    pooler = hidden * hidden + hidden
    return embeddings, one_layer, layers, pooler, attention, feed_forward


emb, one_layer, layers, pooler, attention, ffn = bert_params()
emb_total = sum(emb.values())
total = emb_total + layers * one_layer + pooler
for name, n in emb.items():
    print(f"embedding {name:<12}{n:>12,}")
print(f"attention per layer   {attention:>12,}")
print(f"feed-forward per layer{ffn:>12,}")
print(f"one encoder layer     {one_layer:>12,}")
print(f"{layers} layers              {layers * one_layer:>12,}")
print(f"embeddings            {emb_total:>12,}")
print(f"pooler                {pooler:>12,}")
print(f"TOTAL                 {total:>12,}   (the Hugging Face checkpoint has 109,482,240)")
print(f"word-embedding share {100 * emb['word'] / total:.1f}%, feed-forward share {100 * layers * ffn / total:.1f}%, attention share {100 * layers * attention / total:.1f}%")

print("\nwhat a bigger vocabulary costs (everything else unchanged):")
for vocab in (30522, 50000, 120000):
    e, l, n, p, _, _ = bert_params(vocab=vocab)
    t = sum(e.values()) + n * l + p
    print(f"  vocab {vocab:>7,}: word table {e['word']:>11,}  total {t:>12,}")

print("\nattention scores per sequence (heads x length x length, summed over layers):")
for length in (128, 256, 512):
    print(f"  length {length:>3}: {12 * length * length * 12:>12,}")
```

**Output:**

```text
embedding word          23,440,896
embedding position         393,216
embedding segment            1,536
embedding LayerNorm          1,536
attention per layer      2,362,368
feed-forward per layer   4,722,432
one encoder layer        7,087,872
12 layers                85,054,464
embeddings              23,837,184
pooler                     590,592
TOTAL                  109,482,240   (the Hugging Face checkpoint has 109,482,240)
word-embedding share 21.4%, feed-forward share 51.8%, attention share 25.9%

what a bigger vocabulary costs (everything else unchanged):
  vocab  30,522: word table  23,440,896  total  109,482,240
  vocab  50,000: word table  38,400,000  total  124,441,344
  vocab 120,000: word table  92,160,000  total  178,201,344

attention scores per sequence (heads x length x length, summed over layers):
  length 128:    2,359,296
  length 256:    9,437,184
  length 512:   37,748,736
```

The formula matches the real checkpoint to the last parameter, so nothing in BERT-base is hidden outside these tables. The word table is 21.4% of the model, the feed-forward layers 51.8% and attention 25.9%. Doubling the sequence length quadruples the number of attention scores (2.4 million, 9.4 million, 37.7 million), which is why the 512 limit is a cost choice as well as a table size.

---

## 5. Practical CLI Workflows: Read the Checkpoint Without Loading It

A checkpoint is a file with a documented layout. Reading it directly answers "what is in here and how big is it" faster than loading it, and it is how you check a download.

**List the files and their sizes** from the Hub's public API:

```bash
curl -sL "https://huggingface.co/api/models/bert-base-uncased/tree/main"
```

```text
config.json 570
flax_model.msgpack 438064459
model.onnx 532091246
model.safetensors 440449768
pytorch_model.bin 440473133
rust_model.ot 534240408
tf_model.h5 536063208
tokenizer.json 466062
tokenizer_config.json 48
vocab.txt 231508
```

(The listing is trimmed to the files that matter and printed as name and size in bytes; it also holds a licence and readme.) The same model is stored in six formats of 438 to 536 million bytes each. The two PyTorch-side files, `model.safetensors` and `pytorch_model.bin`, differ by only 23,365 bytes. Tokenizer files are small: the vocabulary is 231,508 bytes.

**Read the header of the safetensors file.** A `.safetensors` file starts with 8 bytes giving the length of a JSON header, then the header (tensor names, shapes, dtypes, byte offsets), then raw numbers. Nothing needs to be loaded or unpickled to read it:

```python
import json, struct, glob, os
from huggingface_hub import hf_hub_download
path = hf_hub_download("bert-base-uncased", "model.safetensors")
with open(path, "rb") as f:
    n = struct.unpack("<Q", f.read(8))[0]
    header = json.loads(f.read(n))
meta = header.pop("__metadata__", None)
print("file bytes", os.path.getsize(path), "| header bytes", n, "| tensors", len(header), "| metadata", meta)
total = 0
dtypes = {}
for name, info in header.items():
    count = 1
    for d in info["shape"]: count *= d
    total += count; dtypes[info["dtype"]] = dtypes.get(info["dtype"], 0) + 1
print("dtypes", dtypes, "| parameters listed", f"{total:,}", "| bytes if 4 per number", f"{total*4:,}")
names = sorted(header)
for name in names[:3] + [n for n in names if "layer.0.attention.self" in n or "pooler" in n]:
    print(f"{name:<58}{str(header[name]['shape']):<14}{header[name]['dtype']}")
```

```text
file bytes 440449768 | header bytes 24048 | tensors 206 | metadata {'format': 'pt'}
dtypes {'F32': 206} | parameters listed 110,106,428 | bytes if 4 per number 440,425,712
bert.embeddings.LayerNorm.beta                            [768]         F32
bert.embeddings.LayerNorm.gamma                           [768]         F32
bert.embeddings.position_embeddings.weight                [512, 768]    F32
bert.encoder.layer.0.attention.self.key.bias              [768]         F32
bert.encoder.layer.0.attention.self.key.weight            [768, 768]    F32
bert.encoder.layer.0.attention.self.query.bias            [768]         F32
bert.encoder.layer.0.attention.self.query.weight          [768, 768]    F32
bert.encoder.layer.0.attention.self.value.bias            [768]         F32
bert.encoder.layer.0.attention.self.value.weight          [768, 768]    F32
bert.pooler.dense.bias                                    [768]         F32
bert.pooler.dense.weight                                  [768, 768]    F32
```

The arithmetic closes exactly: 110,106,428 numbers at 4 bytes each is 440,425,712 bytes, plus the 8-byte length prefix and the 24,048-byte header is 440,449,768, the file size to the byte. Every tensor is 32-bit float (`F32`), so the file is about 440 MB, and a checkpoint in 16-bit would be half. The count is higher than the 109,482,240 of the encoder because this one file also holds the heads that pretraining used: the masked-word head (622,650 numbers, Module 01) and the next-sentence head (768 x 2 + 2 = 1,538), and 109,482,240 + 622,650 + 1,538 = 110,106,428. The tied output matrix is not stored twice. The tensor names also give the layout: `layer.0.attention.self.query.weight` is the 768 x 768 matrix that makes queries for all 12 heads at once, and the position table `[512, 768]` is the learned 512-row table of this lesson. (The older names `gamma` and `beta` are the LayerNorm scale and shift.)

**Count the attention scores and time the length.** With attention returned by the model, the tensors can be counted, and the cost of a longer input measured:

```python
import time, statistics, torch
from transformers import AutoTokenizer, AutoModel
torch.set_num_threads(4)
tok = AutoTokenizer.from_pretrained("bert-base-uncased")
model = AutoModel.from_pretrained("bert-base-uncased", attn_implementation="eager").eval()
enc = tok("the weather is nice", "i agree with you", return_tensors="pt")
with torch.no_grad():
    out = model(**enc, output_attentions=True, output_hidden_states=True)
a = out.attentions
print("layers", len(a), "| one layer's attention", tuple(a[0].shape), "| scores per sequence", sum(x.numel() for x in a))
print("row sums of layer 0, head 0:", [round(v, 4) for v in a[0][0, 0].sum(-1).tolist()][:4], "...")
print("hidden states returned:", len(out.hidden_states), "(embeddings + 12 layers)")
print("CLS attention to [SEP] in the last layer, mean over heads:", round(a[-1][0, :, 0, 5].mean().item(), 3), "and to itself:", round(a[-1][0, :, 0, 0].mean().item(), 3))
def median_ms(length, reps=9):
    x = torch.randint(1000, 5000, (1, length))
    with torch.no_grad():
        for _ in range(2): model(input_ids=x)
        ts = []
        for _ in range(reps):
            t0 = time.perf_counter(); model(input_ids=x); ts.append((time.perf_counter() - t0) * 1000)
    return statistics.median(ts)
base = None
for L in (32, 64, 128, 256, 512):
    ms = median_ms(L); base = base or ms
    print(f"length {L:>3}: {ms:7.1f} ms  ({ms / base:5.1f}x the length-32 time, tokens x{L // 32})")
```

```text
layers 12 | one layer's attention (1, 12, 11, 11) | scores per sequence 17424
row sums of layer 0, head 0: [1.0, 1.0, 1.0, 1.0] ...
hidden states returned: 13 (embeddings + 12 layers)
CLS attention to [SEP] in the last layer, mean over heads: 0.171 and to itself: 0.063
length  32:    31.5 ms  (  1.0x the length-32 time, tokens x1)
length  64:    48.6 ms  (  1.5x the length-32 time, tokens x2)
length 128:    76.1 ms  (  2.4x the length-32 time, tokens x4)
length 256:   152.4 ms  (  4.8x the length-32 time, tokens x8)
length 512:   332.0 ms  ( 10.5x the length-32 time, tokens x16)
```

For the 11-token pair the model returns 12 attention tensors, one per layer, each (batch 1, 12 heads, 11 x 11), which is 12 x 12 x 121 = 17,424 scores, and every row sums to 1.0 because each is a softmax. The hidden states come back 13 times (the embedding output plus one per layer). The last two lines show that the time grows roughly in proportion to the number of tokens (16 times the tokens took 10.5 times as long, on a CPU shared with other jobs) and not with the square of it. That is not a contradiction of the 16-fold growth of attention scores in Section 4: at 512 tokens the score computation is still a small part of the work, since each token also goes through the 768 x 768 projections and the 768 x 3,072 feed-forward matrices, whose cost is linear in length. The quadratic term takes over at lengths well beyond BERT's limit, which is why the long-context models of later lessons need other tricks. Read the measurement as a guide for sizing batches on your own hardware; the timings are medians of 9 runs.

---

## Going deeper: one encoder layer, and what the paper chose

**One layer, shape by shape.** For a batch of one with 11 tokens the layer input is 11 x 768. Query, key and value are three 768 x 768 projections (each also adds a 768 bias), split into 12 heads of width 64, so each head works on 11 x 64 and produces an 11 x 11 score matrix, which makes 12 x 11 x 11 scores in the layer. The weighted values are joined back to 11 x 768 and passed through a 768 x 768 output projection, then added to the input and normalised. The feed-forward part is 768 to 3072, GELU, 3072 to 768, then add and normalise again. A layer holds 2,362,368 attention parameters, 4,722,432 feed-forward parameters and 3,072 LayerNorm parameters: 7,087,872 in all.

**Post-norm.** BERT normalises *after* adding each sub-layer's output (the original Transformer's order), unlike Llama 3, which normalises before each sub-layer. This is why the embedding block also ends in a LayerNorm.

<!-- play: genai-block-steps -->

**What the paper trained with.** For 90% of the steps the sequences were 128 tokens long, and only for the last 10% of the steps 512, "to learn the positional embeddings" (Appendix A.2). Attention cost grows with the square of the length, so most of the training used the cheap length. The paper gives BERT-base as 110M parameters and BERT-large (24 layers, 1024 wide, 16 heads) as 340M; this lesson's formula gives 109.5M for the base config, and 335.1M for the large one, so the 340M in the paper is a looser figure.

**Pooler versus mean.** The pooler is one dense layer and a `tanh`, 590,592 parameters, applied to the `[CLS]` vector only. It was trained by the next-sentence task. A pooled or averaged vector from an off-the-shelf BERT is not a good sentence embedding by default; Module 05 shows what changes with sentence-transformers training.

**Uncased means lower-cased and accent-stripped.** `Café Résumé NAÏVE` becomes `cafe`, `resume`, `naive` in the lab. If your task needs case or accents (names, code, some languages) use a cased checkpoint.

**What the checkpoint stores versus what the model uses.** The file holds the pretraining heads (the masked-word head and the next-sentence head) in addition to the encoder, which is why its tensor count (110,106,428) exceeds the encoder's (109,482,240). `AutoModel` loads only the encoder and pooler and ignores the rest; `BertForMaskedLM` and `BertForNextSentencePrediction` pick up the heads they need and drop the others, and the load report says which tensors were unused or newly initialised. Reading that report is the quickest way to notice that you loaded the wrong checkpoint for a task.

**Precision and size.** The tensors are stored as 32-bit floats, so 110 million numbers take 440 MB. Half-precision storage halves that and 8-bit quantisation quarters it, usually at a small accuracy cost that has to be measured on your task. The same arithmetic prices any checkpoint: parameters times bytes per number.

**Attention cost, measured and computed.** The lesson's formula counts attention scores, which grow with the square of the length (2.4 million, 9.4 million and 37.7 million at 128, 256 and 512 tokens). The CLI measurement shows that the wall-clock time at these lengths grows about linearly, because the projections and feed-forward layers dominate. Both are true: the count tells you the memory of the score tensors (they must be held to compute the softmax), the timing tells you the speed on your hardware.

**Why 512 is a hard limit.** The position table is a learned lookup with 512 rows. Unlike rotary positions, nothing here extrapolates: asking for position 512 does not degrade gracefully, it fails (lab step 2). A longer document has to be cut into windows.

---

## Hands-on lab: count it, read it, and break it

**Goal.** By the end you will have matched the parameter count from the config, found the two output tensors and reproduced the pooler by hand, hit the 512 limit on purpose and seen what all-zero segment ids do to the next-sentence head.

**Setup.** Step 1 is the standard-library program of Section 4 (Run button). Steps 2 and 3 need `pip install torch transformers` and download `bert-base-uncased`; they are plain code blocks. Versions: transformers 5.27.1, torch 2.16.0 (CPU).

### Step 1: The count from the config

Run the program of Section 4. Find the line that compares the total with the checkpoint.

### Change one thing and predict

In the function header change `vocab=30522` to `vocab=120000`, so the default BERT has a 120,000-word vocabulary. **Before you run it**, predict the word-table size and the new total.

<details>
<summary>Answer</summary>

120,000 x 768 = 92,160,000 for the word table, and the total rises from 109,482,240 to 178,201,344, as the last line of the vocabulary table shows. The embedding table alone is then 52% of the model, larger than the whole 12-layer encoder (85,054,464). A bigger vocabulary shortens sequences but moves parameters out of the layers that do the contextual work.
</details>

### Step 2: The real model, its pieces and its limits

```python
import torch
from transformers import AutoTokenizer, AutoModel

model = AutoModel.from_pretrained("bert-base-uncased").eval()
tok = AutoTokenizer.from_pretrained("bert-base-uncased")

print("total", sum(p.numel() for p in model.parameters()))
for name, mod in [("embeddings", model.embeddings), ("encoder", model.encoder), ("pooler", model.pooler)]:
    print(name, sum(p.numel() for p in mod.parameters()))
print("one layer", sum(p.numel() for p in model.encoder.layer[0].parameters()))

enc = tok("the weather is nice", "i agree with you", return_tensors="pt")
print(tok.convert_ids_to_tokens(enc["input_ids"][0]))
print(enc["token_type_ids"][0].tolist())
with torch.no_grad():
    out = model(**enc)
print(out.last_hidden_state.shape, out.pooler_output.shape)

h_cls = out.last_hidden_state[0, 0]
print("pooler is tanh(dense(h_cls)):", torch.allclose(torch.tanh(model.pooler.dense(h_cls)), out.pooler_output[0], atol=1e-6))

try:
    model(input_ids=torch.randint(1000, 2000, (1, 513)))
except Exception as e:
    print(type(e).__name__, str(e)[:72])

text = "word " * 600
print("untruncated", tok(text, return_tensors="pt")["input_ids"].shape[1],
      "truncated", tok(text, return_tensors="pt", truncation=True, max_length=512)["input_ids"].shape[1])
print(tok.tokenize("Café Résumé NAÏVE"))
```

**Output:**

```text
total 109482240
embeddings 23837184
encoder 85054464
pooler 590592
one layer 7087872
['[CLS]', 'the', 'weather', 'is', 'nice', '[SEP]', 'i', 'agree', 'with', 'you', '[SEP]']
[0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1]
torch.Size([1, 11, 768]) torch.Size([1, 768])
pooler is tanh(dense(h_cls)): True
RuntimeError The expanded size of the tensor (513) must match the existing size (512)
untruncated 602 truncated 512
['cafe', 'resume', 'naive']
```

The real counts equal the program's (23,837,184 embeddings, 85,054,464 in the 12 layers, 590,592 in the pooler). The pooler output is exactly `tanh(dense(h_cls))`, so it is a function of one vector. Token 513 does not exist: the model fails with a shape error rather than quietly degrading, and the tokenizer will happily produce 602 pieces unless you ask for truncation. Segment ids come out as 0 for `[CLS]`, the first sentence and its `[SEP]`, and 1 for the second sentence and the last `[SEP]`.

### Step 3: What the segment ids do

```python
from transformers import BertForNextSentencePrediction

nsp = BertForNextSentencePrediction.from_pretrained("bert-base-uncased").eval()

def p_next(enc):
    with torch.no_grad():
        return torch.softmax(nsp(**enc).logits[0], -1)[0].item()     # index 0 = "B follows A"

pairs = [("The weather is nice today.", "I agree with you, it is a lovely day."),
         ("The weather is nice today.", "Quarterly revenue grew by four percent."),
         ("She opened the oven door.", "A smell of fresh bread filled the kitchen."),
         ("She opened the oven door.", "The treaty was signed in 1648.")]
print(f"{'pair':<6}{'paired':>8}{'zero ids':>10}{'one string':>12}")
for k, (a, b) in enumerate(pairs):
    e = tok(a, b, return_tensors="pt")
    zeros = dict(e); zeros["token_type_ids"] = torch.zeros_like(e["token_type_ids"])
    flat = tok(a + " [SEP] " + b, return_tensors="pt")
    print(f"{k:<6}{p_next(e):8.4f}{p_next(zeros):10.4f}{p_next(flat):12.4f}")
```

**Output:**

```text
pair    paired  zero ids  one string
0       1.0000    0.9999      0.9999
1       0.0000    0.9998      0.9998
2       1.0000    0.9991      0.9991
3       0.0000    0.9997      0.9997
```

Correctly encoded, the head separates the two continuations from the two unrelated pairs. With all-zero segment ids, or with the pair joined into one string, it gives every pair at least 0.999. The model's weights are unchanged; only the input contract was broken.

### Stretch

Use `bert_params` to count a BERT-large-style config (24 layers, 1024 hidden, 16 heads, 4096 inside) and compare with the 340M in the paper. Then find how many parameters of that model are in the word table and in the position table. No solution is given.

### What you should have noticed

BERT-base is small enough to account for completely: every one of 109,482,240 parameters sits in a table you can name. The input and output contracts matter more than the layers: a pair needs segment ids, the sequence needs to stop at 512, and token-level tasks need `last_hidden_state`, not `pooler_output`. The failures were quiet (the next-sentence head just said yes to everything) or abrupt (the 513th position), and neither is visible in a loss curve.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: You expand the vocabulary from 30,522 to 120,000 for a multilingual model. What happens to the size?</b></summary>

The word table grows from 23,440,896 to 92,160,000 and the total from 109,482,240 to 178,201,344. A masked-language-model head scores every vocabulary entry at each chosen position, so the cost of that softmax grows with it too.
</details>

<details>
<summary><b>Checkpoint 2: A named-entity tagger crashes when its linear layer (768 to 9 tags) is attached to <code>pooler_output</code>. Which output is needed?</b></summary>

`last_hidden_state`, shape (batch, length, 768), because NER needs one prediction per token. `pooler_output` is (batch, 768): one vector derived from `[CLS]` alone, with no token dimension to tag.
</details>

<details>
<summary><b>Checkpoint 3: Tickets over 512 pieces crash the service. What do you change?</b></summary>

Set `truncation=True, max_length=512` in the tokenizer, or split long documents into overlapping windows and combine the window results. The limit comes from the 512-row learned position table, so it cannot be raised without retraining or extending that table.
</details>

---

## Key takeaways

- **What goes into BERT?** The sum of a word, a learned position and a segment embedding, 30,522 x 768 + 512 x 768 + 2 x 768 numbers, then LayerNorm.
- **What comes out?** `last_hidden_state` (batch, length, 768) for token tasks and `pooler_output` (batch, 768), which is exactly `tanh(dense(h_cls))`, for whole-input tasks.
- **Where do the 109,482,240 parameters live?** 23,837,184 in the embeddings, 85,054,464 in 12 layers of 7,087,872 each, and 590,592 in the pooler; the word table alone is 21.4%.
- **What does the segment id do?** It tells the model which sentence a token belongs to: with all-zero ids the pretrained next-sentence head gave 0.999 or more to every pair, against 0.0000 for unrelated pairs when encoded correctly.
- **Why is 512 a hard limit?** The learned position table has 512 rows, so a 513-token input failed with a shape error, and the tokenizer will not truncate unless you ask.
- **What is inside the checkpoint file?** 206 float32 tensors, 110,106,428 numbers: the 109,482,240-parameter encoder plus the masked-word head (622,650) and next-sentence head (1,538), which closes to the file's 440,449,768 bytes exactly.
- **What does a longer sequence cost?** Attention scores grow with length squared: 2.4 million at 128, 9.4 million at 256 and 37.7 million at 512 per sequence across 12 layers of 12 heads.

## Glossary: terms in one line

- **`[CLS]`**: the special first token whose final vector is the input to the pooler.
- **`[SEP]`**: the special token that ends each segment.
- **segment embedding (`token_type_ids`)**: a 2-row table that marks tokens as first or second sentence.
- **learned position embedding**: a table with one trained vector per position, 512 rows in BERT.
- **`last_hidden_state`**: the final layer's output, one 768-vector per token.
- **`pooler_output`**: `tanh` of a dense layer applied to the `[CLS]` vector, trained by next-sentence prediction.
- **next-sentence prediction (NSP)**: the second pretraining task, a 50/50 choice between a true next sentence and a random one.
- **post-norm**: normalising after the residual addition, as in BERT and the original Transformer.

---

## Further Reading & Sources

- [BERT (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - Section 3 (model sizes, input representation, NSP), Appendix A.2 (128 then 512 token training), Table 5 (ablation including NSP).
- [bert-base-uncased model card](https://huggingface.co/bert-base-uncased) - the checkpoint and its `config.json` (12 layers, 12 heads, 768, 3072, 30522, 512).
- [Hugging Face documentation: BERT](https://huggingface.co/docs/transformers/en/model_doc/bert) - `BertModel`, `BertForNextSentencePrediction` and the input conventions.

---

## Next

[Module 03: Fine-Tuning BERT for Classification](../03-fine-tuning-bert-for-classification/README.md)
