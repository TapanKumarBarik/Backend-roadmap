# Module 04: BERT Variants: RoBERTa, DistilBERT, DeBERTa

> **Difficulty**: Advanced | **Estimated Time**: 55m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of BERT Descendants:**
> **Each variant changes one axis, and the tokenizer travels with the weights.** DistilBERT keeps the architecture and halves the depth by distillation (6 layers, 66,362,880 parameters). RoBERTa keeps the architecture and changes the recipe and the tokenizer (no next-sentence task, dynamic masking, big batches, 160 GB of text, byte-level BPE with 50,265 entries). DeBERTa changes the attention equation itself (separate content and relative-position terms). A checkpoint, its tokenizer and its input names are one unit: swapping one without the others fails silently or loudly, and only a held-out measurement tells you whether the swap helped.

**The question this lesson answers:** BERT was published in 2018; what did the three most-used descendants actually change, what did each change cost or buy according to its own paper, and how do you swap one for another without breaking a pipeline? You should leave able to read a config and say which variant it is, to run the distillation and disentangled-attention arithmetic by hand, to predict what happens when a tokenizer and a model are mismatched, and to decide when a bigger or smaller variant is worth measuring.

---

## 1. Visual Mental Models: Three Axes, Three Different Edits

**Step 1: what each descendant changed relative to BERT-base**

```mermaid
flowchart TD
    B["BERT-base<br/>12 layers, 109.5M, WordPiece 30,522<br/>masked words and next sentence"]
    B -- same recipe, fewer layers --> D["DistilBERT<br/>6 layers, 66.4M<br/>distilled from BERT"]
    B -- same architecture, new recipe --> R["RoBERTa<br/>no next-sentence task<br/>byte-level BPE 50,265"]
    B -- new attention equation --> V["DeBERTa<br/>content plus relative position<br/>kept apart"]
```

**Step 2: the attention score in BERT and in DeBERTa**

```mermaid
flowchart TD
    A["BERT: one vector per token<br/>content plus absolute position"] --> A1["One dot product<br/>score = q_i . k_j"]
    C["DeBERTa: two vectors per token<br/>content and relative position"] --> C1["Three terms added<br/>content-content<br/>content-position<br/>position-content"]
```

**Step 3: the contract between a tokenizer and its model**

```mermaid
flowchart TD
    T["Tokenizer<br/>text to ids"] --> I["input_ids<br/>meaningful only for this vocabulary"]
    I --> M["Model embedding table<br/>row k is the vector for token k"]
    M --> O["Outputs"]
    X["Different vocabulary, same id range"] -. runs without error, reads the wrong rows .-> M
```

Three small pictures hold the whole lesson. The first says that a variant is an edit along one axis, and that is how to read a model card: find the axis. The second says that DeBERTa's difference is in the equation, not in the data or size. The third says that the ids a tokenizer produces mean something only against the embedding table they were built for. Everything else, including the speed numbers, follows from those three.

**DistilBERT** (Sanh et al., Hugging Face, 2019) trains a smaller "student" to reproduce a larger "teacher". The student keeps BERT's design with the token-type embeddings and the pooler removed and the number of layers reduced by a factor of two; it is initialised "by taking one layer out of two" from the teacher. The training loss has three parts: a distillation loss on the teacher's softened output distribution, the usual masked-word loss, and a cosine loss that aligns the student's and teacher's hidden-state directions. The abstract's claim: 40% smaller, 97% of the language-understanding performance retained, 60% faster.

**RoBERTa** (Liu et al., Facebook AI and the University of Washington, 2019) is a replication study of BERT's pretraining. It keeps the architecture and changes how it is trained: masks generated anew each time a sequence is fed (dynamic masking), no next-sentence loss, much larger batches, much more text, longer training, and a byte-level BPE vocabulary of about 50,000 units instead of 30,000 WordPieces. Its headline finding is that "BERT was significantly undertrained".

**DeBERTa** (He et al., Microsoft, 2020) changes the architecture. Each token is represented by two vectors, content and position, and attention weights are computed from separate matrices over contents and relative positions. A second change, an "enhanced mask decoder", brings absolute positions in only in the decoding layer that predicts masked words. DeBERTaV3 (2021, ICLR 2023) replaces masked-language modelling by an ELECTRA-style replaced-token-detection task and a new way of sharing embeddings between generator and discriminator.

---

## 2. Reference: What Each Variant Is, From Its Config

Measured with `AutoConfig` and `AutoModel.from_pretrained` (transformers 5.27.1); embedding means the word-embedding table:

| Checkpoint | Layers | Hidden | Vocabulary | Segment types | Max positions | Parameters | Word table | Word table share |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `bert-base-uncased` | 12 | 768 | 30,522 | 2 | 512 | 109,482,240 | 23,440,896 | 21.4% |
| `distilbert-base-uncased` | 6 | 768 | 30,522 | none | 512 | 66,362,880 | 23,440,896 | 35.3% |
| `roberta-base` | 12 | 768 | 50,265 | 1 | 514 | 124,645,632 | 38,603,520 | 31.0% |
| `microsoft/deberta-v3-base` | 12 | 768 | 128,100 | 0 | 512 | 183,831,552 | 98,380,800 | 53.5% |

Two observations from the table. DistilBERT shares BERT's table exactly (same vocabulary, so the same 23,440,896 numbers), which is why its tokenizer is BERT's tokenizer. DeBERTa-v3-base has the same 12 layers and 768 width as BERT-base but 183.8 million parameters: 98.4 million of them, more than half, are the word table. Its body (everything except the table) is 85.5 million, close to BERT's 86.0 million, so the parameter count rose because of the vocabulary and not because of a deeper model.

What each paper reports, in its own words and numbers:

| Variant | Claim | Where | Number |
| :--- | :--- | :--- | :--- |
| DistilBERT | GLUE macro-score vs BERT-base | Table 1 | 77.0 vs 79.5 (97%) |
| DistilBERT | IMDb accuracy, SQuAD v1.1 EM/F1 | Table 2 | 92.82 vs 93.46, 77.7/85.8 vs 81.2/88.5 |
| DistilBERT | CPU inference over the STS-B dev set, batch 1 | Table 3 | 410 s vs 668 s for BERT |
| DistilBERT | Training cost | Section 3 | 8 V100 GPUs (16 GB), about 90 hours |
| RoBERTa | Large-batch ablation, same compute | Table 3 | bsz 256: MNLI 84.7, 2K: 85.2, 8K: 84.6 |
| RoBERTa | More data and steps, BERT-large architecture | Table 4 | MNLI 89.0 (16 GB, 100K steps) to 90.2 (160 GB, 500K steps) vs 86.6 for BERT-large |
| DeBERTa | Large model on half RoBERTa-large's data | Abstract | MNLI 91.1 vs 90.2, SQuAD 2.0 90.7 vs 88.4 |

---

## 3. Worked Example: Swapping a Checkpoint and Keeping the Old Tokenizer

> [!NOTE]
> **A constructed scenario, not a real incident.** The pipeline is invented: no real company, team, cache or accuracy loss is claimed. The tokenizer behaviours and error messages below were produced by running the libraries named in the lab.

**Setup (assumptions).** A service tokenizes with `bert-base-uncased` and caches the `input_ids`. An engineer swaps the GPU worker's model to `roberta-base` because a leaderboard said it is better, and leaves the tokenizer and the cache as they are. Sometimes the engineer also forwards the tokenizer's `token_type_ids` to every model.

**What happens, measured.**

| Step | What was run | Result |
| :--- | :--- | :--- |
| 1 | `bert` tokenizer on "the weather is nice today" | ids `[101, 1996, 4633, 2003, 3835, 2651, 102]` |
| 2 | `roberta-base` reads those ids as text | tokens `Ġlike Ġasking Ġconcluded Ġbar Ġarmy ĠNick a`, decoded as "like asking concluded bar army Nicka" |
| 3 | `roberta-base` forward pass on those ids | runs without any error, output shape (1, 7, 768), because the largest id (4633) is below its vocabulary size 50,265 |
| 4 | `token_type_ids` from BERT's tokenizer passed to `roberta-base` | `IndexError: index out of range in self`, because RoBERTa has one segment type (`type_vocab_size` 1) and the pair input has ids 0 and 1 |
| 5 | same inputs passed to `distilbert-base-uncased` | accepted without error in this version of the library (whether it uses them was not tested) |

Step 3 is the dangerous one. Every id fits, so nothing fails, and the model processes a different sentence than the one the user wrote. Nobody sees an exception; the outputs are simply less accurate, and only a held-out measurement shows it. Step 4 is the harmless kind: it fails at the first request. The fix for both is structural: load the tokenizer and the model from the same checkpoint name, store them together, key any id cache by the tokenizer, and test that the decoded ids reproduce the text.

The same table explains a second surprise: the same text costs a different number of tokens in each family (lab step 3), which changes latency, cost and how much of the 512 limit a document uses.

---

## 4. Runnable Python Example: Two Mechanisms Without a Library

Two programs, both standard library only (Run button), one for each idea that is not obvious from a config: DeBERTa's attention and DistilBERT's soft targets. Every output line was produced by running the code.

### Program A: disentangled attention in 60 lines

The paper's equation 4 adds three terms: content-to-content, content-to-position and position-to-content, scaled by one over the square root of 3d. Position enters only through a bucketed relative distance. The program computes the score directly from the formula, then again with the paper's Algorithm 1 (one matrix product per term, then pick entries by index), and checks they agree. Then it moves the same two words five places to the right.

### Python (`disentangled_attention.py`)

```python
import math
import random

D, K = 4, 3                      # vector width, maximum relative distance: 2K position buckets
rng = random.Random(0)


def rand_matrix(rows, cols):
    return [[rng.uniform(-1, 1) for _ in range(cols)] for _ in range(rows)]


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def dot(u, v):
    return sum(x * y for x, y in zip(u, v))


Wqc, Wkc, Wqr, Wkr = (rand_matrix(D, D) for _ in range(4))
P = rand_matrix(2 * K, D)                         # relative-position embeddings, shared by all tokens
Qr, Kr = matmul(P, Wqr), matmul(P, Wkr)


def delta(i, j):
    """Bucket of the relative distance from i to j (equation 3 of the DeBERTa paper)."""
    if i - j <= -K:
        return 0
    if i - j >= K:
        return 2 * K - 1
    return i - j + K


def scores_direct(H):
    """Equation 4: content-to-content + content-to-position + position-to-content, scaled by sqrt(3d)."""
    Qc, Kc = matmul(H, Wqc), matmul(H, Wkc)
    n = len(H)
    out = []
    for i in range(n):
        row = []
        for j in range(n):
            c2c = dot(Qc[i], Kc[j])
            c2p = dot(Qc[i], Kr[delta(i, j)])
            p2c = dot(Kc[j], Qr[delta(j, i)])
            row.append((c2c + c2p + p2c) / math.sqrt(3 * D))
        out.append(row)
    return out


def scores_gather(H):
    """Algorithm 1: one matrix product per term, then pick entries with the relative-distance index."""
    Qc, Kc = matmul(H, Wqc), matmul(H, Wkc)
    n = len(H)
    c2p_all = matmul(Qc, [list(col) for col in zip(*Kr)])        # n x 2K: every query against every bucket
    p2c_all = matmul(Kc, [list(col) for col in zip(*Qr)])        # n x 2K: every key against every bucket
    return [[(dot(Qc[i], Kc[j]) + c2p_all[i][delta(i, j)] + p2c_all[j][delta(j, i)]) / math.sqrt(3 * D)
             for j in range(n)] for i in range(n)]


H = rand_matrix(6, D)                                              # six token vectors, content only
a, b = scores_direct(H), scores_gather(H)
print("largest gap between the direct formula and the gather algorithm:",
      f"{max(abs(a[i][j] - b[i][j]) for i in range(6) for j in range(6)):.1e}")

# Relative position only: the same two words, moved 5 places to the right, get the same position terms
pair = [rand_matrix(1, D)[0], rand_matrix(1, D)[0]]
pad = rand_matrix(1, D)[0]
early = scores_direct(pair + [pad] * 6)[0][1]
late = scores_direct([pad] * 5 + pair + [pad])[5][6]
print(f"score(word A -> word B) at positions 0,1: {early:.6f}   at positions 5,6: {late:.6f}")
print("bucket of the distance i - j for -4..4 with K=3:", [delta(d, 0) for d in range(-4, 5)])
print(f"position tables hold {2 * K} x {D} = {2 * K * D} numbers, whatever the sequence length")
```

**Output:**

```text
largest gap between the direct formula and the gather algorithm: 0.0e+00
score(word A -> word B) at positions 0,1: -0.451045   at positions 5,6: -0.451045
bucket of the distance i - j for -4..4 with K=3: [0, 0, 1, 2, 3, 4, 5, 5, 5]
position tables hold 6 x 4 = 24 numbers, whatever the sequence length
```

The direct formula and the gather version agree exactly, which is the point of Algorithm 1: it stores one table of 2K position vectors instead of one per query. The same two words get the identical raw score at positions (0, 1) and (5, 6), because the position terms see only the distance between them. BERT's learned absolute positions would not give that: they are added to the word vector once, and the model has to rediscover relative offsets from them. Distances beyond K collapse into the end buckets (0 and 5), which is how the table stays small.

### Program B: why a student learns from a soft target

```python
import math


def softmax(z, T=1.0):
    e = [math.exp(v / T) for v in z]
    s = sum(e)
    return [v / s for v in e]


def cross_entropy(target, probs):
    return -sum(t * math.log(p) for t, p in zip(target, probs) if t > 0)


words = ["day", "life", "future", "story", "world", "banana"]
teacher_logits = [6.0, 5.2, 3.4, 3.0, 2.6, -2.0]          # invented scores: two likely words and a plausible tail
student_logits = [5.0, 5.5, 2.0, 2.5, 3.0, -1.0]          # a student that is close, not identical
hard_label = [1, 0, 0, 0, 0, 0]                           # the word that was actually in the text: "day"

print("teacher probabilities at T=1:", [f"{p:.3f}" for p in softmax(teacher_logits, 1)])
print("teacher probabilities at T=3:", [f"{p:.3f}" for p in softmax(teacher_logits, 3)])
print("information in the tail: the teacher gives 'life' %.1f%% at T=1, a one-hot label gives it 0%%\n" % (100 * softmax(teacher_logits, 1)[1]))

for T in (1, 2, 4):
    t, s = softmax(teacher_logits, T), softmax(student_logits, T)
    print(f"T={T}: distillation loss (teacher vs student) = {cross_entropy(t, s):.3f}   entropy of teacher = {cross_entropy(t, t):.3f}   KL gap = {cross_entropy(t, s) - cross_entropy(t, t):.3f}")

student = softmax(student_logits, 1)
print(f"\nhard-label loss for the student: {cross_entropy(hard_label, student):.3f}")
print(f"soft-label loss for the student: {cross_entropy(softmax(teacher_logits, 1), student):.3f}")


def cosine(u, v):
    return sum(a * b for a, b in zip(u, v)) / math.sqrt(sum(a * a for a in u) * sum(b * b for b in v))


print(f"cosine between teacher and student hidden states (toy): {cosine([0.9, -0.2, 0.4, 0.1], [0.7, -0.1, 0.5, 0.3]):.3f}")
```

**Output:**

```text
teacher probabilities at T=1: ['0.622', '0.280', '0.046', '0.031', '0.021', '0.000']
teacher probabilities at T=3: ['0.339', '0.260', '0.143', '0.125', '0.109', '0.024']
information in the tail: the teacher gives 'life' 28.0% at T=1, a one-hot label gives it 0%

T=1: distillation loss (teacher vs student) = 1.190   entropy of teacher = 0.983   KL gap = 0.207
T=2: distillation loss (teacher vs student) = 1.487   entropy of teacher = 1.428   KL gap = 0.059
T=4: distillation loss (teacher vs student) = 1.675   entropy of teacher = 1.658   KL gap = 0.017

hard-label loss for the student: 1.071
soft-label loss for the student: 1.190
cosine between teacher and student hidden states (toy): 0.951
```

The logits are invented to look like the paper's footnote (a masked blank with two likely words, `day` and `life`, and a tail of valid ones). A one-hot label says only "day"; the teacher also says `life` is nearly as good (28%) and `banana` is not, which is information a hard label cannot carry. A higher temperature flattens the distribution (the tail rises from 0.021 to 0.109 for `world`), so the student sees more of the teacher's ranking, and the KL gap between student and teacher shrinks as T grows because both are flattened. DistilBERT's ablation (Table 4) puts numbers on the three losses: dropping the distillation term costs 2.96 points of GLUE macro-score, dropping the cosine term 1.46, dropping the masked-word term 0.31, and initialising the student randomly instead of from the teacher's alternate layers 3.69.

---

## 5. Practical CLI Workflows: Read a Variant Before You Load It

All of the following were run on real artifacts.

**Read the configs.** The two lines that distinguish a family are `type_vocab_size` and the vocabulary. RoBERTa's config from the Hub:

```bash
curl -sL https://huggingface.co/roberta-base/resolve/main/config.json
```

```text
{
  "architectures": ["RobertaForMaskedLM"],
  "bos_token_id": 0,
  "eos_token_id": 2,
  "hidden_act": "gelu",
  "hidden_size": 768,
  "intermediate_size": 3072,
  "layer_norm_eps": 1e-05,
  "max_position_embeddings": 514,
  "model_type": "roberta",
  "num_attention_heads": 12,
  "num_hidden_layers": 12,
  "pad_token_id": 1,
  "type_vocab_size": 1,
  "vocab_size": 50265
}
```

(Dropout and initialiser lines omitted, and arrays compacted.) Same 12 layers, 768 wide and 3072 inside as BERT, but `type_vocab_size` is 1, `pad_token_id` is 1, the special ids are 0 and 2, and `max_position_embeddings` is 514: RoBERTa numbers its positions starting after the padding id, so the usable length stays 512 tokens: a 512-token input ran and a 513-token input failed with an index error on position 514.

DeBERTa-v3's config shows where the architecture changed:

```bash
curl -sL https://huggingface.co/microsoft/deberta-v3-base/resolve/main/config.json
```

```text
{
  "model_type": "deberta-v2",
  "hidden_size": 768,
  "intermediate_size": 3072,
  "max_position_embeddings": 512,
  "relative_attention": true,
  "position_buckets": 256,
  "pos_att_type": "p2c|c2p",
  "position_biased_input": false,
  "max_relative_positions": -1,
  "num_attention_heads": 12,
  "num_hidden_layers": 12,
  "type_vocab_size": 0,
  "vocab_size": 128100
}
```

`relative_attention` is the switch, `pos_att_type` says that the position-to-content and content-to-position terms are on (the content-to-content term is always there), `position_biased_input: false` means absolute positions are *not* added to the input embeddings, `position_buckets` is the bucketing of Program A (256 here, K = 3 in the toy), and `type_vocab_size` 0 means there is no segment embedding at all. The `model_type` string `deberta-v2` is what the library calls the architecture that DeBERTa-v3 checkpoints use, which is worth knowing when a code path names the model type.

**Compare how each family reads the same words.** Tokenizers differ in case handling, word boundaries and special tokens:

```python
from transformers import AutoTokenizer

bt = AutoTokenizer.from_pretrained("bert-base-uncased")
rt = AutoTokenizer.from_pretrained("roberta-base")
vt = AutoTokenizer.from_pretrained("microsoft/deberta-v3-base")
for w in ["unbelievable", "electroencephalography", "kubernetes", "Kubernetes"]:
    print(w, "| bert", bt.tokenize(w), "| roberta", rt.tokenize(w), "| deberta-v3", vt.tokenize(w))
```

```text
unbelievable | bert ['unbelievable'] | roberta ['un', 'bel', 'iev', 'able'] | deberta-v3 ['▁unbelievable']
electroencephalography | bert ['electro', '##ence', '##pha', '##log', '##raphy'] | roberta ['elect', 'ro', 'ence', 'phal', 'ography'] | deberta-v3 ['▁electro', 'encephalo', 'graphy']
kubernetes | bert ['ku', '##ber', '##net', '##es'] | roberta ['k', 'uber', 'net', 'es'] | deberta-v3 ['▁k', 'uber', 'net', 'es']
Kubernetes | bert ['ku', '##ber', '##net', '##es'] | roberta ['K', 'uber', 'net', 'es'] | deberta-v3 ['▁Kubernetes']
```

BERT's uncased tokenizer gives `kubernetes` and `Kubernetes` the same four pieces, RoBERTa separates `k` from `K`, and DeBERTa-v3 has the capitalised word as a single piece. The `##` marks a continuation in WordPiece, `Ġ` a leading space in RoBERTa's byte-level vocabulary, and `▁` a leading space in DeBERTa's SentencePiece vocabulary. Which is best depends on your text; the table only shows that they differ.

**Special tokens and input names:**

```python
text = "The patient was prescribed electroencephalography on Tuesday."
for name, t in [("bert", bt), ("roberta", rt), ("deberta-v3", vt)]:
    ids = t(text)["input_ids"]
    print(name, len(ids), t.convert_ids_to_tokens(ids)[:3], t.convert_ids_to_tokens(ids)[-2:], ids[:3])
print("input names:", bt.model_input_names, rt.model_input_names)
```

```text
bert 14 ['[CLS]', 'the', 'patient'] ['.', '[SEP]'] [101, 1996, 5776]
roberta 13 ['<s>', 'The', 'Ġpatient'] ['.', '</s>'] [0, 133, 3186]
deberta-v3 12 ['[CLS]', '▁The', '▁patient'] ['.', '[SEP]'] [1, 279, 1799]
input names: ['input_ids', 'token_type_ids', 'attention_mask'] ['input_ids', 'attention_mask']
```

The same sentence is 14, 13 and 12 tokens, begins with ids 101, 0 and 1, and the RoBERTa tokenizer does not even emit `token_type_ids`. For a pair, RoBERTa's tokenizer uses `</s></s>` between the sentences instead of segment ids: `[0, 42891, 89, 2, 2, 15841, 449, 225, 15919, 2]` for "hello there" and "general kenobi".

**Measure latency on your own machine.** Latency depends on hardware, threads and load, so measure it:

```python
import time, statistics, torch
from transformers import AutoModel
torch.set_num_threads(4)

def median_ms(model, batch, length, reps=15):
    x = torch.randint(1000, 5000, (batch, length))
    with torch.no_grad():
        for _ in range(3):
            model(input_ids=x)                      # warm-up
        times = []
        for _ in range(reps):
            t0 = time.perf_counter(); model(input_ids=x); times.append((time.perf_counter() - t0) * 1000)
    return statistics.median(times)
```

```text
batch 1, length 128: bert-base-uncased   201.9 ms (1.00x)  distilbert-base-uncased    95.7 ms (0.47x)  roberta-base   188.8 ms (0.94x)  deberta-v3-base   425.5 ms (2.11x)
batch 8, length 128: bert-base-uncased  1651.6 ms (1.00x)  distilbert-base-uncased  1134.9 ms (0.69x)  roberta-base  2107.5 ms (1.28x)  deberta-v3-base  3137.2 ms (1.90x)
batch 1, length 512: bert-base-uncased   994.7 ms (1.00x)  distilbert-base-uncased   472.0 ms (0.47x)  roberta-base  1068.6 ms (1.07x)  deberta-v3-base  1647.0 ms (1.66x)
```

These medians come from a CPU that was shared with other jobs, so read the ratios, not the milliseconds, and expect the ratios themselves to move with load: DistilBERT came out at 0.47 of BERT's time at batch 1 and 0.69 at batch 8 on this run. The paper's batch-1 CPU run gives 410 s against 668 s, a ratio of 0.61. Halving the layers does not halve the time in a loaded run, and DeBERTa-v3 was the slowest of the four at every setting here, which is the cost of its extra attention terms and its larger embedding table. (The `deberta-v3-base` timing includes its relative-position computations on a CPU; a GPU run may differ.)

---

## Going deeper: what each paper actually changed, and what it found

**DistilBERT: depth is the cheap axis.** The paper explains why it cut layers and not width: "variations on the last dimension of the tensor (hidden size dimension) have a smaller impact on computation efficiency (for a fixed parameters budget) than variations on other factors like the number of layers". The student was trained on the same corpus as BERT, with dynamic masking, no next-sentence loss and batches of up to 4,000 examples via gradient accumulation, for about 90 hours on 8 16 GB V100 GPUs; the paper contrasts that with RoBERTa's one day on 1,024 32 GB V100s. The measured size of the saving is in its Table 3: 66 million parameters and 410 seconds against 110 million and 668 for BERT-base, a time ratio of 0.61, or about 1.6 times faster. The paper's "60% faster" is that speed ratio, not a 60% cut in time.

**What the quality cost looks like.** On GLUE the macro-score falls from 79.5 to 77.0, with the largest loss on RTE (69.3 to 59.9) and CoLA (56.3 to 51.3) and only 1.4 points on SST-2 (92.7 to 91.3). On SQuAD v1.1 the gap is 3.9 F1 points (88.5 to 85.8), narrowed to 1.6 by a second distillation step during fine-tuning. "97%" is an average; your task may be one of the ones that lose more. That is a reason to measure and not a reason to avoid the model.

**RoBERTa: a catalogue of small decisions.** The paper changes one factor at a time. Static against dynamic masking (Table 1): on a BERT-base re-implementation, SQuAD 2.0 F1 78.3 vs 78.7, MNLI 84.3 vs 84.0, SST-2 92.5 vs 92.9: no real difference, adopted for efficiency. Input format and the next-sentence loss (Table 2): single sentences hurt (the model cannot learn long-range dependencies), and removing the loss while packing full sentences "matches or slightly improves downstream task performance, in contrast to Devlin et al." The authors suggest the original implementation "may only have removed the loss term while still retaining the SEGMENT-PAIR input format". That is a direct disagreement with Table 5 of the BERT paper (Module 02) and it is hedged as a possibility, not a proven cause. Batch size (Table 3): 256 sequences for 1M steps, 2K for 125K and 8K for 31K cost the same compute and reached MNLI 84.7, 85.2 and 84.6, with the 2K setting best on perplexity (3.68). Text encoding: a byte-level BPE with 50K units "adds approximately 15M and 20M additional parameters for BERTBASE and BERTLARGE" (the table above shows 15.2 million), after early experiments "revealed only slight differences", with the byte-level encoding "achieving slightly worse end-task performance on some tasks"; the authors chose it because a universal encoding that never produces unknown tokens was worth that.

**RoBERTa: data and steps matter.** Table 4 isolates them on the BERT-large architecture: 16 GB of the original text for 100K steps with an 8K batch gives MNLI 89.0 against 86.6 for the published BERT-large (13 GB, 256-sequence batches, 1M steps); 160 GB at the same 100K steps gives 89.3; 300K steps gives 90.0; 500K steps gives 90.2. The paper notes that its experiments "conflate increases in data size and diversity", so the 16-to-160 GB row cannot say which of the two helped. The first 100K-step run used 1,024 V100 GPUs for approximately one day.

**DeBERTa: attention that knows the difference between "what" and "where".** The paper argues that adding a position vector to a content vector before attention mixes two things that should interact in specific ways: the strength with which word i attends to word j depends on what both words are, on how far apart they are, and on what word j is at that distance from i. The three terms of equation 4 cover those cases. The enhanced mask decoder then adds absolute positions late, in the decoding layer: the paper conjectures that "the early incorporation of absolute positions used by BERT might undesirably hamper the model from learning sufficient information of relative positions". On results it reports that a DeBERTa model "trained on half of the training data" beats RoBERTa-large on MNLI (+0.9), SQuAD 2.0 (+2.3) and RACE (+3.6), and that a 48-layer, 1.5-billion-parameter version surpassed the human baseline on SuperGLUE (89.9 against 89.8).

**DeBERTaV3: a different pretraining task.** V3 keeps the architecture and swaps masked-word prediction for replaced-token detection, where a small generator proposes plausible replacements and the main model decides for every token whether it was replaced. The paper's analysis is that the usual way of sharing embeddings between the two networks creates a "tug-of-war" between their losses, and proposes gradient-disentangled embedding sharing instead. It reports 91.37 average on GLUE for the large model, 1.37 above DeBERTa. The vocabulary of 128,100 pieces seen in the table is why its embedding table is half of the model.

**The common thread.** BERT's recipe was a starting point, not a design: much of the improvement of 2019 to 2021 came from training it better (RoBERTa), making it smaller (DistilBERT) or changing one equation and the pretraining task (DeBERTa). None of that tells you which variant is best for your task; it tells you which variable to look at when you measure.

---

## Hands-on lab: disentangle attention, distil a distribution, read three configs, break a swap

**Goal.** By the end you will have run the disentangled attention and the distillation arithmetic, measured parameter counts and tokenizations of four checkpoints, reproduced the ID scramble and the segment-id failure, and measured relative latency on your own machine.

**Setup.** Steps 1 and 2 use the standard-library programs of Section 4 (Run button). Steps 3 and 4 need `pip install torch transformers sentencepiece` and download `bert-base-uncased`, `distilbert-base-uncased`, `roberta-base` and `microsoft/deberta-v3-base` (about 2 GB together). They are plain code blocks. Versions: transformers 5.27.1, torch 2.16.0 (CPU). On Windows set `PYTHONUTF8=1` so that the `▁` character prints.

### Step 1: Disentangled attention, then moved

Run Program A. Find (a) the largest gap between the two implementations and (b) the two scores for the same word pair at positions (0, 1) and (5, 6).

### Change one thing and predict

In Program A, change `K = 3` to `K = 1` (only distances of 0 or 1 get their own bucket). **Before you run it**, predict what happens to (a) the gap between the two implementations, (b) the equality of the scores at positions (0, 1) and (5, 6), and (c) the number of position-table numbers printed.

<details>
<summary>Answer</summary>

(a) The gap stays 0.0, because both implementations use the same buckets. (b) The two scores stay equal: the pair is always at distance 1, the same bucket, wherever it sits. (c) The position table shrinks to 2 x 4 = 8 numbers. What changes is the resolution: with K = 1 every distance of 1 or more falls into one bucket and every distance of -1 or less into another, so the model could no longer tell "next to" from "three words away". K = 3 resolves distances from -2 to +2 individually, and the real DeBERTa-v3 uses 256 buckets.
</details>

### Step 2: Soft targets

Run Program B. Find the teacher's probability for `life`, the loss the student gets from the hard label (1.071) and from the soft label (1.190), and what happens to the KL gap as T grows from 1 to 4.

### Step 3: The four checkpoints, measured

```python
from transformers import AutoConfig, AutoModel

for n in ["bert-base-uncased", "distilbert-base-uncased", "roberta-base", "microsoft/deberta-v3-base"]:
    c = AutoConfig.from_pretrained(n)
    m = AutoModel.from_pretrained(n).eval()
    tot = sum(p.numel() for p in m.parameters())
    emb = m.get_input_embeddings().weight.numel()
    layers = getattr(c, "num_hidden_layers", None) or c.n_layers
    print(f"{n:<28} layers={layers} hidden={getattr(c, 'hidden_size', None) or c.dim} vocab={c.vocab_size} "
          f"types={getattr(c, 'type_vocab_size', None)} maxpos={getattr(c, 'max_position_embeddings', None)} total={tot:,} embedding={emb:,}")
```

**Output:**

```text
bert-base-uncased            layers=12 hidden=768 vocab=30522 types=2 maxpos=512 total=109,482,240 embedding=23,440,896
distilbert-base-uncased      layers=6 hidden=768 vocab=30522 types=None maxpos=512 total=66,362,880 embedding=23,440,896
roberta-base                 layers=12 hidden=768 vocab=50265 types=1 maxpos=514 total=124,645,632 embedding=38,603,520
microsoft/deberta-v3-base    layers=12 hidden=768 vocab=128100 types=0 maxpos=512 total=183,831,552 embedding=98,380,800
```

This is the table of Section 2. Check two relations yourself. DistilBERT is BERT minus six layers, the segment table and the pooler: 109,482,240 - 6 x 7,087,872 - 1,536 - 590,592 = 66,362,880, which is why it is not simply 109,482,240 minus six layers. And RoBERTa's word table minus BERT's is 38,603,520 - 23,440,896 = 15,162,624 numbers, the "approximately 15M" of the paper.

### Step 4: Break the swap on purpose

```python
import torch
from transformers import AutoTokenizer, AutoModel

bt = AutoTokenizer.from_pretrained("bert-base-uncased")
rt = AutoTokenizer.from_pretrained("roberta-base")
rb = AutoModel.from_pretrained("roberta-base").eval()
db = AutoModel.from_pretrained("distilbert-base-uncased").eval()

ids = bt("the weather is nice today")["input_ids"]
print("bert ids", ids)
print("roberta reads them as:", rt.convert_ids_to_tokens(ids), "|", repr(rt.decode(ids)))
with torch.no_grad():
    out = rb(input_ids=torch.tensor([ids]))
print("roberta ran on bert ids:", tuple(out.last_hidden_state.shape), "max id", max(ids), "< vocab", rb.config.vocab_size)

enc = bt("hello there", "general kenobi", return_tensors="pt")
for name, m in [("distilbert", db), ("roberta", rb)]:
    try:
        with torch.no_grad():
            m(**enc)
        print(name, "accepted bert-style inputs", list(enc.keys()))
    except Exception as e:
        print(name, type(e).__name__, str(e)[:100])
```

**Output:**

```text
bert ids [101, 1996, 4633, 2003, 3835, 2651, 102]
roberta reads them as: ['Ġlike', 'Ġasking', 'Ġconcluded', 'Ġbar', 'Ġarmy', 'ĠNick', 'a'] | ' like asking concluded bar army Nicka'
roberta ran on bert ids: (1, 7, 768) max id 4633 < vocab 50265
distilbert accepted bert-style inputs ['input_ids', 'token_type_ids', 'attention_mask']
roberta IndexError index out of range in self
```

The silent failure and the loud one are both visible. Before this step you could not tell from the code that `roberta ran on bert ids` was wrong; the decode line is the check that exposes it, and it is a one-line assertion to put in a test.

### Stretch

Write a function `assert_matching(tokenizer, model, text)` that fails when the tokenizer's vocabulary size is larger than the model's embedding table, or when `tokenizer.decode(tokenizer(text)["input_ids"], skip_special_tokens=True)` does not reproduce the text up to case and whitespace. Run it on the four pairs and on the mismatched pair of Step 4. No solution is given.

### What you should have noticed

The three descendants differ along three different axes, and each axis shows up in a different artifact: depth in the config, recipe in the tokenizer and special tokens, attention in the architecture keys. The parameter count of DeBERTa-v3 looks like a bigger model but is mostly a bigger table. The dangerous failure was the quiet one: ids in range, no exception, wrong text. And the latency ratios were not the paper's ratios, because latency is a property of your machine.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A multi-model serving gateway caches token ids. A new model family is added. What must the cache key contain, and what is the cheapest test?</b></summary>

The key must include the tokenizer identity (checkpoint name and revision, or a hash of its vocabulary file), not only the text. The cheapest test is a round trip: decode the cached ids with the tokenizer that belongs to the model about to consume them and require that the text comes back. In Step 4 the decode of BERT's ids by RoBERTa's tokenizer gave "like asking concluded bar army Nicka", which would fail that test immediately.
</details>

<details>
<summary><b>Checkpoint 2: A team wants to replace <code>bert-base-uncased</code> by <code>distilbert-base-uncased</code> for CPU cost. What do you measure before agreeing?</b></summary>

Held-out accuracy (or F1) on your own task, and latency on your own hardware and batch sizes. The paper reports 97% of BERT's GLUE macro-score on average but with task-level losses from 1.4 points (SST-2) to 9.4 points (RTE); the lab's latency ratio ranged from 0.47 to 0.69 depending on batch size on a loaded machine. Decide from a table of your task's numbers, not from the averages.
</details>

<details>
<summary><b>Checkpoint 3: <code>deberta-v3-base</code> has 184M parameters and the same 12 layers as BERT. A colleague says it is "a bigger model". Is that the right explanation for its cost?</b></summary>

Partly. 98.4 million of its parameters are the 128,100-entry word table, which costs memory and a lookup but not per-token compute. Its body is about 85.5 million parameters, close to BERT's 86.0 million, so the extra latency in the lab (1.7 to 2.1 times BERT's) comes mainly from the extra attention terms and the relative-position bookkeeping, not from extra layers. When sizing memory, count the table; when estimating speed, look at the architecture.
</details>

---

## Key takeaways

- **What did DistilBERT change?** The depth (12 to 6 layers) by distillation with a triple loss and a student initialised from every other teacher layer: 66,362,880 parameters, 97% of BERT's GLUE macro-score (77.0 against 79.5) and about 1.6 times faster on the paper's CPU test.
- **What did RoBERTa change?** The recipe and the tokenizer, not the architecture: dynamic masking, no next-sentence loss, large batches, 160 GB of text, 500K steps and a byte-level BPE vocabulary of 50,265 that adds about 15 million parameters; the paper's finding is that BERT was significantly undertrained.
- **What did DeBERTa change?** The attention equation: content and relative position are separate vectors and the score is the sum of content-content, content-position and position-content terms, scaled by one over the square root of 3d, with the same two words scoring the same wherever they sit.
- **Why are the parameter counts misleading?** DeBERTa-v3-base has 183.8 million parameters on the BERT-base body because 98.4 million are its 128,100-entry word table.
- **What is the dangerous swap failure?** Ids that are in range for the wrong vocabulary: RoBERTa ran without error on BERT's ids and read them as "like asking concluded bar army Nicka"; a round-trip decode test catches it.
- **How do you decide between variants?** By measuring your task's held-out score and your hardware's latency, since the paper averages hide task-level losses (RTE fell 9.4 points under distillation) and the lab's latency ratio changed from 0.47 to 0.69 with batch size.

## Glossary: terms in one line

- **knowledge distillation**: training a small student to match a large teacher's softened output distribution.
- **temperature (T)**: the divisor of the logits before the softmax; higher T flattens the distribution.
- **dynamic masking**: choosing the masked positions anew every time a sequence is fed to the model.
- **byte-level BPE**: a subword vocabulary built from bytes, so that no input is ever unknown.
- **disentangled attention**: attention scores built from separate content and relative-position terms.
- **relative position bucket**: the table row selected by the clipped distance between two tokens.
- **replaced token detection (RTD)**: deciding for each token whether a generator replaced it, the DeBERTaV3 and ELECTRA task.
- **type_vocab_size**: the number of segment ids a model accepts: 2 for BERT, 1 for RoBERTa, 0 for DeBERTa-v3.
- **tokenizer-model contract**: the rule that ids are valid only for the vocabulary the embedding table was trained on.

---

## Further Reading & Sources

- [DistilBERT, a distilled version of BERT (Sanh et al., 2019)](https://arxiv.org/abs/1910.01108) - the triple loss, the student initialisation, Tables 1 to 4.
- [RoBERTa: A Robustly Optimized BERT Pretraining Approach (Liu et al., 2019)](https://arxiv.org/abs/1907.11692) - Sections 4 and 5, Tables 1 to 4.
- [DeBERTa: Decoding-enhanced BERT with Disentangled Attention (He et al., 2020)](https://arxiv.org/abs/2006.03654) - equations 3 and 4, Algorithm 1, the enhanced mask decoder.
- [DeBERTaV3 (He et al., 2021)](https://arxiv.org/abs/2111.09543) - replaced token detection and gradient-disentangled embedding sharing.
- [BERT (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - the baseline and Table 5 for the next-sentence ablation.
- [roberta-base config](https://huggingface.co/roberta-base/resolve/main/config.json) and [deberta-v3-base config](https://huggingface.co/microsoft/deberta-v3-base/resolve/main/config.json) - the files read in Section 5.

---

## Next

[Module 05: Sentence Transformers and Bi-Encoders](../05-sentence-transformers-and-bi-encoders/README.md)
