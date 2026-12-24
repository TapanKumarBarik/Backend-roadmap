# Module 05: Sentence Transformers and Bi-Encoders

> **Difficulty**: Advanced | **Estimated Time**: 55m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Semantic Retrieval:**
> **Encode once with a bi-encoder, re-rank a few with a cross-encoder, and never trust a raw BERT vector.** A bi-encoder turns each text into one vector independently, so a corpus is encoded once and every query is one encode plus a matrix product. A cross-encoder reads the query and one candidate together, which is more accurate per pair but needs a full forward pass for every pair, so it can only afford a short list. And the vector itself has to be trained for similarity: the `[CLS]` vector of a stock `bert-base-uncased` scored 31.7 on a sentence-similarity benchmark where a trained 22-million-parameter encoder scored 86.7.

**The question this lesson answers:** when the task is "which of these texts is closest in meaning to this one", how do you get from BERT's token vectors to something you can search, what does the sentence-transformers recipe add, what do the two architectures cost, and where does the whole thing silently break (padding, truncation, no-answer queries)? You should leave able to compute and rank cosine similarities, to read a sentence-transformers model's folder, to measure a bi-encoder against a cross-encoder on a benchmark you ran yourself, and to design the two-stage search that retrieval-augmented generation (RAG) systems use.

---

## 1. Visual Mental Models: Two Ways to Compare Two Texts

**Step 1: bi-encoder and cross-encoder side by side**

```mermaid
flowchart TD
    A1["Text A"] --> E1["Encoder"]
    B1["Text B"] --> E2["Same encoder"]
    E1 --> VA["Vector u"]
    E2 --> VB["Vector v"]
    VA --> S1["Bi-encoder score: cosine of u and v"]
    VB --> S1
    A2["Cross-encoder input: CLS A SEP B SEP"] --> E3["One encoder pass over the pair"]
    E3 --> S2["Cross-encoder score"]
```

**Step 2: how a sentence-transformers model is built from BERT**

```mermaid
flowchart TD
    T["Text"] --> B["Transformer<br/>token vectors, 384 wide"]
    B --> P["Mean pooling<br/>over real tokens only"]
    P --> N["Normalise<br/>length 1"]
    N --> V["Sentence vector<br/>384 numbers"]
    V --> D["Dot product = cosine"]
```

**Step 3: two-stage retrieval**

```mermaid
flowchart TD
    Q["Query"] --> E["Encode once"]
    E --> I["Search the vector index<br/>whole corpus, milliseconds"]
    I --> K["Top K candidates<br/>K around 50 to 200"]
    K --> R["Cross-encoder re-ranks<br/>K pairs"]
    R --> O["Final top 5 to 10"]
```

Module 02 ended with two outputs of BERT: a vector per token and a pooled `[CLS]` vector. The obvious plan for similarity is to take one of them as the sentence vector and compare with cosine. The Sentence-BERT paper (Reimers and Gurevych, 2019) says that plan "yields rather bad sentence embeddings, often worse than averaging GloVe embeddings", and the lab measures it: raw BERT vectors rank sentence pairs poorly because nothing in pretraining ever asked two similar sentences to land near each other. Sentence-BERT's fix is to put BERT in a siamese network (the same encoder applied to both sentences), add a pooling step, and fine-tune on pairs whose relationship is known so that cosine means similarity.

The alternative that the paper starts from is the cross-encoder, which feeds `[CLS] A [SEP] B [SEP]` through BERT and reads a score off the pair. It is the format of Module 02's worked example, and it is accurate because every token of A attends to every token of B from the first layer. The cost is that nothing about A can be computed in advance of B. The paper's example: finding the most similar pair among 10,000 sentences takes "about 50 million inference computations (~65 hours) with BERT", against embedding 10,000 sentences once (about 5 seconds) and comparing with cosine similarity (about 0.01 seconds).

**What changed in training since 2019.** The model used in this lesson, `sentence-transformers/all-MiniLM-L6-v2`, is a 6-layer, 384-wide BERT-style encoder (`nreimers/MiniLM-L6-H384-uncased`) fine-tuned with a contrastive objective on more than 1 billion sentence pairs: for each sentence in a batch the model must pick out its true partner from the other sentences in the batch, scored by cosine similarity and trained with cross-entropy. The model card gives the schedule (100,000 steps, batch size 1,024, learning rate 2e-5, sequences limited to 128 tokens). That is a very different recipe from the paper's one epoch on natural-language-inference pairs, and it is why a small model can do well.

---

## 2. Reference: Bi-Encoder Versus Cross-Encoder

| Property | Bi-encoder | Cross-encoder |
| :--- | :--- | :--- |
| **Library entry point** | `SentenceTransformer` | `CrossEncoder` |
| **Output** | One vector per text (384 numbers here) | One score per pair, no vector |
| **Comparison** | Cosine or dot product | The model's output |
| **Corpus can be precomputed** | Yes: the central advantage | No |
| **Cost per query over N documents** | 1 encode plus N dot products | N full forward passes |
| **Accuracy per pair** | Lower: everything is squeezed through one vector | Higher: tokens attend across the pair |
| **Index with an approximate-nearest-neighbour structure** | Yes (HNSW, IVF, `pgvector`, FAISS and others) | No |
| **Typical role** | Stage 1 over the whole corpus | Stage 2 over a short list |

| Pooling choice | What it does | Where it stands in this lesson's measurements |
| :--- | :--- | :--- |
| `[CLS]` vector | The first token's last-layer vector | 31.74 on STS-B (raw BERT) |
| `pooler_output` | `[CLS]` through tanh(dense), trained by NSP | 15.57 (raw BERT) |
| Mean of token vectors, padding masked | Average over real tokens | 59.32 (raw BERT), the paper's default |
| Mean including padding | Average over all positions, pad included | 57.22 (raw BERT): a silent bug |
| Max over tokens | Largest value per dimension | 62.10 (raw BERT) |
| Mean, after contrastive training | `all-MiniLM-L6-v2` | 86.72 |

---

## 3. Worked Example: A Search Box With No Good Answer

> [!NOTE]
> **A constructed scenario, not a real incident.** The product, team and queries are invented, and no traffic or satisfaction figures are claimed. Every score, ranking and timing below comes from the programs in the lab, run on a public sentence set.

**Setup (assumptions).** A team builds a similar-sentence search over a corpus of 1,000 short sentences (here, the first 1,000 distinct `sentence1` values of the STS-B training set, short sentences from captions, news and forums). They embed the corpus once with `all-MiniLM-L6-v2` and answer queries by taking the three nearest vectors by cosine.

**What the five queries returned (top 3, cosine in brackets):**

| Query | Best match | Score | Reading |
| :--- | :--- | :--- | :--- |
| a man plays a guitar | A man plays a guitar. | 0.997 | an exact paraphrase, ranked first |
| someone is cutting vegetables | someone is slicing a vegetable. | 0.849 | a paraphrase with different words |
| a plane is landing | A plane is taking off. | 0.754 | related, but the opposite event |
| a child is playing outside | A kid is playing an instrument. | 0.604 | related only through "kid playing" |
| stocks fell today | Someone fell off a horse. | 0.258 | the corpus has nothing relevant, and the search still returns three results |

Two lessons are in that table. First, similarity is not truth: "taking off" is the opposite of "landing" and still scores 0.754, because the vectors capture the topic (planes, airports) and not the direction of the event. Second, the last row: a nearest-neighbour search always returns its nearest neighbours, whether or not any of them is relevant. The only signal that nothing matched is the score itself (0.258 against 0.6 to 0.997 for the others), so a production system needs a threshold, chosen on held-out queries, below which it answers "no result". The 0.258 here comes from one corpus and one model; the threshold has to be re-measured for yours.

A cross-encoder re-ranking the top 10 for "a man plays a guitar" kept the same top three, which says the bi-encoder had already put the paraphrases first. Re-ranking earns its cost when the shortlist is noisy, not when it is clean.

<!-- play: genai-bi-vs-cross -->

---

## 4. Runnable Python Example: Pooling, Cosine, and the Cost Arithmetic

The program below uses only the standard library (Run button). It shows why padding must be masked out of the mean, that cosine equals the dot product after normalising, and the arithmetic that makes cross-encoders unaffordable as a first stage. The vectors in parts 1 and 2 are toy numbers; parts 3 to 5 are exact arithmetic. The output was produced by running it.

### Python (`pooling_cosine_cost.py`)

```python
import math

# 1. Mean pooling must ignore padding
tokens = {"cat": [1.0, 0.0, 2.0], "sat": [0.0, 1.0, 2.0], "down": [1.0, 1.0, 0.0]}
real = [tokens["cat"], tokens["sat"], tokens["down"]]
pad = [0.0, 0.0, 0.0]


def mean(vectors, mask=None):
    keep = [v for v, m in zip(vectors, mask or [1] * len(vectors)) if m]
    return [sum(col) / len(keep) for col in zip(*keep)]


alone = mean(real)
padded = real + [pad, pad]                       # the same sentence in a batch whose longest sentence has 5 tokens
print("sentence alone:                ", [round(x, 3) for x in alone])
print("padded to 5, mean over all 5:  ", [round(x, 3) for x in mean(padded)], " <- changes with batch composition")
print("padded to 5, masked mean:      ", [round(x, 3) for x in mean(padded, [1, 1, 1, 0, 0])], " <- stable")


# 2. Cosine, normalisation and brute-force search
def normalise(v):
    n = math.sqrt(sum(x * x for x in v))
    return [x / n for x in v]


def dot(u, v):
    return sum(a * b for a, b in zip(u, v))


docs = {"cat on mat": [0.9, 0.1, 0.0], "dog in park": [0.7, 0.6, 0.1], "stock market": [0.0, 0.1, 0.95], "kitten on rug": [0.8, 0.0, 0.1]}
query = [0.85, 0.05, 0.05]
q = normalise(query)
unit = {k: normalise(v) for k, v in docs.items()}
print("\ncosine == dot product after normalising:")
for name, v in sorted(unit.items(), key=lambda kv: -dot(q, kv[1])):
    raw_cos = dot(query, docs[name]) / (math.sqrt(dot(query, query)) * math.sqrt(dot(docs[name], docs[name])))
    print(f"  {name:<14} dot {dot(q, v):.4f}   cosine {raw_cos:.4f}")

# 3. Why pairs do not scale: cross-encoder work versus bi-encoder work
n = 10_000
pairs = n * (n - 1) // 2
print(f"\n{n:,} sentences: all-pairs cross-encoder passes = {pairs:,}; bi-encoder encodes = {n:,}")
print(f"  paper's figure: about 65 hours for those pairs -> {pairs / (65 * 3600):.0f} pairs per second")

# 4. Index memory
print("\nindex size for 1,000,000 documents:")
for dims in (384, 768, 1536):
    print(f"  {dims:>4} dims: float32 {1_000_000 * dims * 4 / 1e9:5.2f} GB   int8 {1_000_000 * dims / 1e9:5.2f} GB")

# 5. A latency budget: how many pairs can a cross-encoder score per query? (t_pair values are assumptions)
budget_ms = 200
for t_pair in (1, 5, 20):
    print(f"if one pair costs {t_pair:>2} ms, a {budget_ms} ms budget re-ranks {budget_ms // t_pair:>3} candidates, "
          f"and scores a 1,000,000-document corpus in {1_000_000 * t_pair / 3.6e6:,.1f} hours")
```

**Output:**

```text
sentence alone:                 [0.667, 0.667, 1.333]
padded to 5, mean over all 5:   [0.4, 0.4, 0.8]  <- changes with batch composition
padded to 5, masked mean:       [0.667, 0.667, 1.333]  <- stable

cosine == dot product after normalising:
  cat on mat     dot 0.9969   cosine 0.9969
  kitten on rug  dot 0.9961   cosine 0.9961
  dog in park    dot 0.7965   cosine 0.7965
  stock market   dot 0.0644   cosine 0.0644

10,000 sentences: all-pairs cross-encoder passes = 49,995,000; bi-encoder encodes = 10,000
  paper's figure: about 65 hours for those pairs -> 214 pairs per second

index size for 1,000,000 documents:
   384 dims: float32  1.54 GB   int8  0.38 GB
   768 dims: float32  3.07 GB   int8  0.77 GB
  1536 dims: float32  6.14 GB   int8  1.54 GB
if one pair costs  1 ms, a 200 ms budget re-ranks 200 candidates, and scores a 1,000,000-document corpus in 0.3 hours
if one pair costs  5 ms, a 200 ms budget re-ranks  40 candidates, and scores a 1,000,000-document corpus in 1.4 hours
if one pair costs 20 ms, a 200 ms budget re-ranks  10 candidates, and scores a 1,000,000-document corpus in 5.6 hours
```

Reading it. The same three-token sentence gets the vector (0.667, 0.667, 1.333) alone and (0.4, 0.4, 0.8) once two padding positions are averaged in: its embedding would depend on which other sentences share the batch. The paper's 10,000 sentences make 49,995,000 pairs, and 65 hours for them is 214 pairs per second; the bi-encoder does 10,000 encodes. A million 384-wide float32 vectors take 1.54 GB, and 8-bit storage quarters that (at some cost in accuracy that has to be measured). The last lines turn a latency budget into a candidate count: at the assumed 5 ms per pair, 200 ms re-ranks 40 documents, and scoring a million of them would take 1.4 hours. The toy `pad` in part 1 is zeros for clarity; in a real model padded positions hold non-zero vectors, which is why the lab finds the bug costs 2 points, not more.

---

## 5. Practical CLI Workflows: Read a Sentence-Transformers Model Before You Use It

A sentence-transformers checkpoint is a folder of small JSON files plus a transformer. Reading them tells you the three things that matter: how texts are pooled, whether vectors are normalised, and how long an input can be.

**The module list** (`modules.json`) shows the pipeline order:

```bash
curl -sL https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/main/modules.json
```

```text
[
  {"idx": 0, "name": "0", "path": "",           "type": "sentence_transformers.models.Transformer"},
  {"idx": 1, "name": "1", "path": "1_Pooling",  "type": "sentence_transformers.models.Pooling"},
  {"idx": 2, "name": "2", "path": "2_Normalize","type": "sentence_transformers.models.Normalize"}
]
```

(Compacted to one line per module.) Transformer, then pooling, then normalisation: the three boxes of the second diagram.

**The pooling and length settings:**

```bash
curl -sL https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/main/1_Pooling/config.json
curl -sL https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/main/sentence_bert_config.json
```

```text
{
  "word_embedding_dimension": 384,
  "pooling_mode_cls_token": false,
  "pooling_mode_mean_tokens": true,
  "pooling_mode_max_tokens": false,
  "pooling_mode_mean_sqrt_len_tokens": false
}
{
  "max_seq_length": 256,
  "do_lower_case": false
}
```

Mean pooling over tokens is on, `[CLS]` pooling is off, and the maximum sequence length is 256 word pieces. The model card says the same: "By default, input text longer than 256 word pieces is truncated", even though the underlying BERT body accepts 512 and the training sequences were limited to 128 tokens. Whatever the document, only its first 256 pieces are seen.

**The body's config** (`config.json`, abridged): `"hidden_size": 384`, `"intermediate_size": 1536`, `"num_attention_heads": 12`, `"num_hidden_layers": 6`, `"vocab_size": 30522`, `"type_vocab_size": 2`, `"max_position_embeddings": 512`, `"model_type": "bert"`. It is a BERT: 6 layers instead of 12, 384 wide instead of 768, the same vocabulary. Loaded with the library, the whole pipeline has 22,713,216 parameters, about a fifth of `bert-base-uncased`.

**Print the loaded model and one embedding:**

```python
from sentence_transformers import SentenceTransformer
import numpy as np

model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
print("max_seq_length", model.max_seq_length, "params", f"{sum(p.numel() for p in model.parameters()):,}")
print(model)
sentences = ["The cat sat on the mat.", "A dog is playing in the park.",
             "The stock market fell sharply today.", "Photosynthesis converts sunlight into chemical energy."]
emb = model.encode(sentences)
q = model.encode(["A feline is resting on a rug."])[0]
print(emb.shape, [round(float(np.dot(q, e)), 4) for e in emb], "norms", [round(float(np.linalg.norm(e)), 4) for e in emb])
```

```text
max_seq_length 256 params 22,713,216
SentenceTransformer(
  (0): Transformer({... 'architecture': 'BertModel'})
  (1): Pooling({'embedding_dimension': 384, 'pooling_mode': 'mean', 'include_prompt': True})
  (2): Normalize({...})
)
(4, 384) [0.5634, 0.1347, 0.0916, 0.0158] norms [1.0, 1.0, 1.0, 1.0]
```

The norms are 1.0 because of the `Normalize` module, so a plain dot product `np.dot(q, e)` is already the cosine: 0.5634 for the cat sentence against the paraphrase "A feline is resting on a rug.", and 0.0158 for photosynthesis. (The middle lines are abridged.) If you skip normalisation in your own pipeline, divide by the norms or the ranking changes.

**Drive the same checkpoint with plain `transformers` and verify the pooling yourself.** The model card shows the recipe: run `AutoModel`, take the mean of token vectors weighted by the attention mask, normalise. That reproduces `model.encode`, which is the check to run before moving a model into a different serving stack.

---

## Going deeper: why the stock vector fails, and what the training objectives are

**What the paper trains.** Sentence-BERT fine-tunes on the SNLI (570,000 sentence pairs) and Multi-Genre NLI (430,000) data sets, with sentence pairs labelled entailment, contradiction or neutral. Its default configuration is a siamese BERT with mean pooling. The classification objective concatenates the two sentence vectors with their element-wise difference, multiplies by a trainable matrix of shape 3n by k and applies a softmax: `o = softmax(W(u, v, |u - v|))`, trained with cross-entropy for one epoch (batch size 16, Adam at 2e-5, linear warm-up over 10% of the training data). At inference the difference vector is dropped and only cosine similarity is used. Two other objectives are described: regression on a similarity score with mean squared error on the cosine, and a triplet loss that makes an anchor closer to a positive than to a negative by a margin (Euclidean distance, margin 1 in the paper).

**What the paper measured.** Spearman correlation between cosine similarity and the human labels on seven semantic-similarity sets (Table 1). On the STS benchmark: averaged GloVe embeddings 58.02, averaged BERT embeddings 46.35, BERT `[CLS]` 16.50, SBERT-NLI-base 77.03. The averaged BERT embeddings of the paper average 54.81 over its seven sets and the `[CLS]` vector 29.19, which agrees in shape with this lesson's measurement on the 1,500-pair development set: 59.32 for the mean and 31.74 for `[CLS]`. (The two sets of numbers are not comparable digit for digit: the paper evaluates under its own protocol, and this lesson uses the 1,500-pair development split of the benchmark as distributed in GLUE.)

**What the contrastive objective changes.** The batch-wise loss of `all-MiniLM-L6-v2` treats every other sentence in the batch as a negative, so a batch of 1,024 provides 1,023 negatives per sentence for free. The model card lists the data (726 million Reddit comment pairs, 116 million S2ORC citation pairs, 77 million WikiAnswers duplicate-question pairs, and many smaller sets) and states "the total number of sentence pairs is above 1 billion". Large batches make the objective harder and the vector space better organised; the card notes the project ran on TPU hardware (7 TPU v3-8) because of that batch size.

**Cosine, dot product and distance.** For unit vectors cosine similarity equals the dot product and the squared Euclidean distance is 2 minus twice the cosine, so the three rank documents identically. That is why a model with a `Normalize` module can be served with whichever your vector database does fastest. Without normalisation the three can disagree, because the vector lengths enter the dot product and the distance.

**Asymmetric search.** Queries and documents differ in length and style ("a man plays a guitar" against a paragraph). Models trained on question-and-answer pairs handle this, and some families add instruction prefixes to the text for queries and documents; the model card for the model you pick says whether to. A model trained on symmetric paraphrase pairs can do worse at retrieving a long passage for a short question, and only a held-out set of your own queries tells you.

**The 256-piece limit and long documents.** Anything past the limit is ignored (lab step 3 shows an exact cosine of 1.0 between a text and the same text with a different ending). Long documents are split into chunks of at most the limit, embedded separately and indexed as separate entries, usually with some overlap so that a sentence is not cut in half. The choice of chunk size is a modelling decision: small chunks match specific questions but lose context, large ones the reverse.

**Index size and speed.** Exact search is a matrix product, which the lab measured at 0.269 milliseconds for 1,000 documents and which grows linearly with the corpus (a million documents is roughly a thousand times that, about 270 milliseconds on that machine, if memory allows). Approximate indexes (HNSW graphs, inverted-file indexes) trade a small loss of recall for sub-linear time; the recall loss is measured against the exact search on your data, and the stage-2 re-ranker can repair some of it.

**What is not known from this lesson.** The model card does not report a retrieval benchmark score for the 6-layer model in the text opened here, so this lesson does not claim one; the 86.72 is the lesson's own measurement of the model on the STS-B development set, a similarity task and not a retrieval task.

---

## Hands-on lab: climb the ladder from raw BERT to a trained bi-encoder, break the pipeline, and time the two stages

**Goal.** By the end you will have scored five pooling choices of raw BERT, a trained bi-encoder and a cross-encoder on the same 1,500 sentence pairs, shown that padding in the mean and truncation at 256 pieces silently change results, run a nearest-neighbour search with an irrelevant query, and timed the two-stage pipeline.

**Setup.** Step 1 is the standard-library program of Section 4 (Run button). Steps 2 to 4 need `pip install torch transformers sentence-transformers datasets scipy` and download `bert-base-uncased`, `all-MiniLM-L6-v2` (a few hundred megabytes in total), the cross-encoders `cross-encoder/stsb-TinyBERT-L4` and `cross-encoder/ms-marco-MiniLM-L6-v2`, and the STS-B data from the GLUE benchmark. They are plain code blocks. Versions: transformers 5.27.1, torch 2.16.0 (CPU), sentence-transformers from the same environment. Timings are from a CPU that other jobs were also using, so read ratios; step 2 takes about 20 minutes on that machine.

### Step 1: Pooling, cosine and cost

Run the program of Section 4. Find (a) the two different means of the padded sentence, (b) the number of pairs among 10,000 sentences, and (c) how many candidates fit in 200 ms at 5 ms per pair.

### Change one thing and predict

In part 1, change `padded = real + [pad, pad]` to `padded = real + [pad] * 7`. **Before you run it**, predict the unmasked mean and the masked mean.

<details>
<summary>Answer</summary>

With ten positions of which seven are zeros, the unmasked mean is the sum of the three real vectors (2, 2, 4) divided by 10, which is (0.2, 0.2, 0.4): the more padding in the batch, the smaller the vector. The masked mean is unchanged at (0.667, 0.667, 1.333). A normalised embedding is less affected than this raw one (the direction stays the same for zero padding), but real padded positions are not zero, so the direction changes as well, which is why the next step finds the unmasked mean 2 points worse.
</details>

### Step 2: The ladder on the STS benchmark

```python
import numpy as np, torch
from scipy.stats import spearmanr
from datasets import load_dataset
from transformers import AutoTokenizer, AutoModel
from sentence_transformers import SentenceTransformer, CrossEncoder

dev = load_dataset("nyu-mll/glue", "stsb")["validation"]
s1, s2, gold = dev["sentence1"], dev["sentence2"], np.array(dev["label"])
print("pairs", len(gold), "gold range", gold.min(), gold.max())

tok = AutoTokenizer.from_pretrained("bert-base-uncased")
bert = AutoModel.from_pretrained("bert-base-uncased").eval()

def raw_bert(sentences, mode, bs=64):
    out = []
    for i in range(0, len(sentences), bs):
        enc = tok(sentences[i:i + bs], padding=True, truncation=True, max_length=128, return_tensors="pt")
        with torch.no_grad():
            o = bert(**enc)
        h, m = o.last_hidden_state, enc["attention_mask"].unsqueeze(-1).float()
        if mode == "cls": v = h[:, 0]
        elif mode == "pooler": v = o.pooler_output
        elif mode == "mean": v = (h * m).sum(1) / m.sum(1)
        elif mode == "mean_with_padding": v = h.mean(1)
        elif mode == "max": v = h.masked_fill(m == 0, -1e9).max(1).values
        out.append(v)
    return torch.cat(out).numpy()

def cos(a, b):
    a = a / np.linalg.norm(a, axis=1, keepdims=True); b = b / np.linalg.norm(b, axis=1, keepdims=True)
    return (a * b).sum(1)

def report(name, scores):
    print(f"{name:<42} Spearman x100 = {100 * spearmanr(scores, gold).correlation:6.2f}", flush=True)

for mode in ("cls", "pooler", "mean", "mean_with_padding", "max"):
    report(f"raw bert-base-uncased, {mode}", cos(raw_bert(s1, mode), raw_bert(s2, mode)))

st = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
report("all-MiniLM-L6-v2 (bi-encoder)", cos(st.encode(s1), st.encode(s2)))
ce = CrossEncoder("cross-encoder/stsb-TinyBERT-L4")
report("stsb-TinyBERT-L4 (cross-encoder)", np.array(ce.predict(list(zip(s1, s2)))))
```

**Output:**

```text
pairs 1500 gold range 0.0 5.0
raw bert-base-uncased, cls                 Spearman x100 =  31.74
raw bert-base-uncased, pooler              Spearman x100 =  15.57
raw bert-base-uncased, mean                Spearman x100 =  59.32
raw bert-base-uncased, mean_with_padding   Spearman x100 =  57.22
raw bert-base-uncased, max                 Spearman x100 =  62.10
all-MiniLM-L6-v2 (bi-encoder)              Spearman x100 =  86.72
stsb-TinyBERT-L4 (cross-encoder)           Spearman x100 =  88.87
```

Spearman correlation compares the ranking of the model's scores with the ranking of the 1,500 human similarity ratings (0 to 5), multiplied by 100. Read the ladder from the top. The pooled `[CLS]` vector of Module 02, the one the next-sentence task trained, is the worst at 15.57, because that training taught it to separate adjacent from random sentences and not to measure similarity. The raw `[CLS]` is 31.74, the mean over real tokens 59.32 and the max 62.10: any pooling of token vectors beats the special tokens, as the paper said. Averaging in the padding costs 2.10 points (57.22 against 59.32): a real but modest bug, invisible in any loss curve. Training for similarity moves the number to 86.72, with 22.7 million parameters instead of 109 million; and the cross-encoder, which its model card says was trained on the STS benchmark data, reaches 88.87, which is the price of reading the pair together, 2.15 points above the bi-encoder here. The cross-encoder had direct supervision on this task and the bi-encoder was not trained on it, so the gap is a floor on what direct training buys, not a fair accuracy comparison.

### Step 3: Break the pipeline: truncation, and a query with no answer

```python
import numpy as np
from datasets import load_dataset
from sentence_transformers import SentenceTransformer

model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
tk = model.tokenizer
head = "The cat sat on the mat and purred. " * 40
tail = "Meanwhile the stock market fell sharply and banks reported large losses."
a, b = head, head + tail
print("word pieces:", len(tk(a)["input_ids"]), len(tk(b)["input_ids"]))
ea, eb = model.encode([a, b])
print("cosine(head, head+tail) =", round(float(np.dot(ea, eb)), 6))
es = model.encode(["The stock market fell sharply and banks reported large losses."])[0]
print("cosine(head+tail, tail alone) =", round(float(np.dot(eb, es)), 4), " cosine(head, tail alone) =", round(float(np.dot(ea, es)), 4))

train = load_dataset("nyu-mll/glue", "stsb")["train"]
corpus = list(dict.fromkeys(train["sentence1"]))[:1000]
C = model.encode(corpus, batch_size=64)
for qu in ["a man plays a guitar", "someone is cutting vegetables", "a plane is landing", "stocks fell today", "a child is playing outside"]:
    sims = C @ model.encode([qu])[0]
    print(repr(qu), [(corpus[i][:55], round(float(sims[i]), 3)) for i in np.argsort(-sims)[:3]])
```

**Output:**

```text
word pieces: 402 414
cosine(head, head+tail) = 1.0
cosine(head+tail, tail alone) = -0.0316  cosine(head, tail alone) = -0.0316
'a man plays a guitar' [('A man plays a guitar.', 0.997), ('A man plays the guitar.', 0.992), ('A man is playing a guitar.', 0.981)]
'someone is cutting vegetables' [('someone is slicing a vegetable.', 0.849), ('A man is slicing vegetables.', 0.808), ('A woman cuts up a vegetable.', 0.775)]
'a plane is landing' [('A plane is taking off.', 0.754), ('An airplane is flying in the air.', 0.73), ('A plane flying at a distance.', 0.691)]
'stocks fell today' [('Someone fell off a horse.', 0.258), ('Meat is dropped into a pan.', 0.242), ('Train going down the tracks.', 0.229)]
'a child is playing outside' [('A kid is playing an instrument.', 0.604), ('A kid plays with a toy phone.', 0.581), ('A boy is playing with a toy.', 0.562)]
```

The two texts have 402 and 414 pieces and the tail about the stock market is in the part past 256, so the embeddings are identical: cosine 1.0, and the long text is exactly as far from its own tail (-0.0316) as the head alone is. A document whose key content is late is invisible to the index; the library prints a warning but does not stop. The five queries are the table of Section 3, including the one with no relevant answer.

### Step 4: The two-stage pipeline, timed

```python
import time, statistics
from sentence_transformers import CrossEncoder

t0 = time.perf_counter(); C = model.encode(corpus, batch_size=64); t_build = time.perf_counter() - t0
print(f"corpus {len(corpus)} docs, shape {C.shape}, build {t_build:.2f} s")
tq, ts = [], []
for qu in ["a man plays a guitar", "someone is cutting vegetables", "a plane is landing", "stocks fell today", "a child is playing outside"]:
    t0 = time.perf_counter(); qv = model.encode([qu])[0]; tq.append(time.perf_counter() - t0)
    t0 = time.perf_counter(); sims = C @ qv; top = np.argsort(-sims)[:3]; ts.append(time.perf_counter() - t0)
print(f"median query encode {1000 * statistics.median(tq):.1f} ms, median search over 1,000 docs {1000 * statistics.median(ts):.3f} ms")

ce = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2")
qu = "a man plays a guitar"
qv = model.encode([qu])[0]; sims = C @ qv; order = np.argsort(-sims)
for K in (10, 50, 200):
    pairs = [(qu, corpus[i]) for i in order[:K]]
    t0 = time.perf_counter(); sc = ce.predict(pairs); dt = time.perf_counter() - t0
    print(f"cross-encoder over top {K:>3}: {dt:.2f} s  ({1000 * dt / K:.1f} ms per pair)")
```

**Output:**

```text
corpus 1000 docs, shape (1000, 384), build 9.34 s
median query encode 63.6 ms, median search over 1,000 docs 0.269 ms
cross-encoder over top  10: 0.12 s  (12.4 ms per pair)
cross-encoder over top  50: 0.52 s  (10.5 ms per pair)
cross-encoder over top 200: 1.59 s  (7.9 ms per pair)
```

Encoding the 1,000-document corpus took 9.34 seconds once; after that a query costs one encode (63.6 ms median on this loaded CPU) and 0.269 ms to search all 1,000 vectors. The cross-encoder takes 7.9 to 12.4 ms per pair, so re-ranking the top 200 costs 1.59 s and scoring all 1,000 documents would cost about 8 to 12 s per query, against 64 ms for the bi-encoder path. The per-pair cost fell as the batch grew (12.4, 10.5, 7.9 ms): batching amortises overhead, which is also why the lesson's constant-per-pair assumption in Section 4 is a simplification. Re-ranking the top 10 for the guitar query did not change the top three; the cross-encoder is worth its cost when the shortlist is noisy.

### Stretch

Take 20 questions of your own and a corpus of 200 sentences you know the answers to. Measure recall at 3 (does the correct sentence appear in the top 3) for the bi-encoder alone, and for the bi-encoder with `ms-marco-MiniLM-L6-v2` re-ranking the top 10. Find a score threshold on the bi-encoder cosine that rejects your out-of-corpus questions. No solution is given.

### What you should have noticed

The leap from 31.74 to 86.72 came from training for similarity, not from a bigger model; a fifth of BERT's parameters beat it by 55 points. The two quiet bugs, padding in the mean and truncation past 256 pieces, changed results without any error. The search always answers, so "no answer" has to be defined by a threshold on the score. And the cost model is the whole reason for two stages: a dot product against the whole corpus is a fraction of a millisecond, a cross-encoder pair is about ten milliseconds.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: Your index was built with a library that padded batches and averaged all positions. Scores look slightly off but nothing fails. What do you do?</b></summary>

Recompute a few embeddings with the model's own pipeline (or `model.encode`) and compare with the stored vectors; the lab showed a 2.10-point drop on the STS benchmark from this bug alone, with no error. The check is cheap: embed the same sentence alone and inside a batch of different-length sentences and require identical vectors (up to floating-point noise). If they differ, re-index with masked mean pooling.
</details>

<details>
<summary><b>Checkpoint 2: Users say a long policy document is never found for queries about its last section. What is the first suspect?</b></summary>

Truncation. Anything past 256 word pieces is dropped from the embedding (lab step 3 gave cosine 1.0 between a text and the same text with a different ending). Check the length of the indexed chunks in word pieces with the model's own tokenizer, split documents into chunks below the limit (with some overlap), and index each chunk separately.
</details>

<details>
<summary><b>Checkpoint 3: A query about a topic your corpus does not cover returns three confident-looking results. How do you prevent misleading answers?</b></summary>

A nearest-neighbour search always returns neighbours. Set a score threshold from a held-out set of in-scope and out-of-scope queries: in the lab, "stocks fell today" scored 0.258 for its best match against 0.604 to 0.997 for answerable queries. Below the threshold return "no result" (or fall back to another source), and re-measure the threshold whenever the corpus or model changes. For a cross-encoder stage, apply the same idea to its scores on a separate validation set.
</details>

---

## Key takeaways

- **Why not use BERT's `[CLS]` vector for similarity?** On 1,500 STS-B development pairs the raw `[CLS]` vector scored 31.74 and the pooled output 15.57 (Spearman x 100), against 59.32 for a mean of token vectors and 86.72 for the trained all-MiniLM-L6-v2.
- **What does sentence-transformers add?** A pooling layer (mean over real tokens), optional normalisation, and fine-tuning on sentence pairs (the paper: SNLI and MultiNLI, 1.0 million pairs; all-MiniLM-L6-v2: a contrastive objective on more than 1 billion pairs) so that cosine means similarity.
- **What is the cost difference?** Finding the most similar pair among 10,000 sentences is 49,995,000 pair computations (about 65 hours in the paper) for a cross-encoder and 10,000 encodes for a bi-encoder; the lab's search of 1,000 stored vectors took 0.269 ms while a cross-encoder pair took 8 to 12 ms.
- **What silently breaks a bi-encoder?** Padding averaged into the mean (2.10 points lost here) and truncation at 256 word pieces (a text and the same text with a different ending had cosine 1.0).
- **Why do you need a threshold?** Nearest-neighbour search always returns results: the best match for a query with no answer scored 0.258, against 0.604 to 0.997 for answerable queries.
- **What is the standard design?** Encode once, retrieve a few hundred candidates with the bi-encoder, re-rank them with a cross-encoder, and measure both stages on your own queries, because the re-ranker did not change the top three in the clean example.

## Glossary: terms in one line

- **bi-encoder (siamese encoder)**: one encoder applied to each text separately to give a vector, compared by cosine.
- **cross-encoder**: an encoder that reads both texts as one sequence and outputs a score for the pair.
- **mean pooling**: averaging the token vectors of a text, using the attention mask to skip padding.
- **cosine similarity**: the dot product of two vectors divided by their lengths; equal to the dot product for unit vectors.
- **contrastive loss (in-batch negatives)**: a loss that makes each pair's two texts closer than a text and the other texts in the batch.
- **Spearman correlation**: the correlation between two rankings, here model scores and human similarity ratings.
- **recall at K**: the share of queries whose correct document appears in the top K results.
- **approximate nearest neighbour (ANN)**: an index that finds close vectors faster than a full scan at some loss of recall.

---

## Further Reading & Sources

- [Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks (Reimers and Gurevych, 2019)](https://arxiv.org/abs/1908.10084) - the siamese architecture, pooling choices, training objectives, Table 1 (STS results) and the 65-hours figure.
- [all-MiniLM-L6-v2 model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) - the training recipe, the 256-piece truncation note and the files read in Section 5.
- [Sentence Transformers documentation](https://www.sbert.net) - `SentenceTransformer`, `CrossEncoder` and the retrieve-and-rerank pattern.
- [GLUE: A Multi-Task Benchmark and Analysis Platform for Natural Language Understanding (Wang et al., 2018)](https://arxiv.org/abs/1804.07461) - the benchmark that contains STS-B.
- [cross-encoder/stsb-TinyBERT-L4](https://huggingface.co/cross-encoder/stsb-TinyBERT-L4) and [cross-encoder/ms-marco-MiniLM-L6-v2](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2) - the model cards of the two cross-encoders used in the lab (trained on the STS benchmark and on MS MARCO passage ranking respectively).
- [SemEval-2017 Task 1: Semantic Textual Similarity (Cer et al., 2017)](https://arxiv.org/abs/1708.00055) - the STS benchmark's data and its 0 to 5 similarity scale.
- [BERT (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - the encoder the whole lesson starts from.

---

## Next

[Module 06: GPT: Causal Language Modeling](../06-gpt-causal-language-modeling/README.md)
