# From Word2Vec to Sentence Embeddings: Evolution of Semantic Representation

> **Difficulty**: Intermediate | **Estimated Time**: 70m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Sentence Embeddings:**
> **A good word vector, or a good transformer, is not automatically a good sentence vector.** Raw BERT's `[CLS]` vector scored 29.19 on average over seven similarity benchmarks in the Sentence-BERT paper, below the 61.32 of averaged GloVe word vectors, because nothing in its training asked for cosine to mean similarity. A sentence embedding is made good by the *objective it was trained on* (pairs that should be close, pairs that should be far), not by the size of the network under it.

---

After this lesson you can describe the three generations of embeddings (one static vector per word, one contextual vector per token, one pooled vector per sentence) and what each one fixed and broke; run a skip-gram model in 40 lines of standard-library Python and see a single vector for "bank" land between its two senses; show with a real BERT that the same word gets different vectors in different sentences; measure on 1,500 sentence pairs how much a contrastive sentence model beats raw BERT; explain why a cross-encoder cannot search a collection but can rerank the top of a list; and see for yourself, with numbers, where a bi-encoder is weak (negation, numbers). Every number below is from a run on this machine on 2026-12-26.

## 1. The question this lesson answers

Lesson 00 built embeddings by counting and then ran a finished sentence model. This lesson asks the question in between: how did we get from "one vector per word" to "one vector per sentence that you can compare with a cosine", why was the intermediate step (just use BERT) not good enough, and what does the fix cost? The practical stakes: the model you pick for a search index decides what "similar" means, and the choice between a bi-encoder, which embeds each text once, and a cross-encoder, which reads two texts together, decides whether your system can search a million documents or only rerank fifty.

---

## 2. Visual Mental Models

### Three generations

```mermaid
flowchart TD
    A["Static word vectors: word2vec, GloVe"] -- "one vector per word, whatever the sentence" --> B["Contextual token vectors: BERT"]
    B -- "one vector per token, depends on the whole sentence" --> C["Sentence vectors: SBERT and its descendants"]
    C -- "one pooled vector per text, trained so that cosine means similar" --> D["Search: embed once, compare by dot product"]
```

Each step fixes one defect of the previous one. A static vector cannot tell the two meanings of "bank" apart. A contextual token vector can, but a text is then a *list* of vectors (one per token), and nothing in BERT's pre-training made the average or the `[CLS]` vector a good summary. A sentence model fine-tunes on pairs so that the pooled vector is the summary.

### How skip-gram learns a word vector

```mermaid
flowchart TD
    S["Window over text: the bank approved the loan"] -- "centre word and a neighbour" --> P["Positive pair: bank and loan"]
    S -- "centre word and random words" --> N["Negative pairs: bank and zebra, bank and violin"]
    P -- "push the score up" --> U["Update the vector of the centre word and the context vectors"]
    N -- "push the scores down" --> U
```

The network is nothing but two tables of vectors, one for words and one for contexts. For a centre word and a neighbour it scores the pair as the dot product of the two vectors, and training pushes the score of real pairs up and the score of random pairs down. Whatever the word vectors must encode to do that well, they encode.

### Bi-encoder against cross-encoder

```mermaid
flowchart TD
    subgraph OFFLINE["Offline, once per document"]
        D["Document"] --> ED["Encoder"] --> VD["Stored vector"]
    end
    subgraph ONLINE["Online, once per query"]
        Q["Query"] --> EQ["Encoder"] --> VQ["Query vector"]
    end
    VD --> S["Dot product, thousands per millisecond"]
    VQ --> S
    X["Cross-encoder: query and document in ONE input"] -- "one full forward pass per pair, per query" --> R["A relevance score, no vector to store"]
```

The bi-encoder moves almost all the work offline: a document is encoded when it is added, and a query costs one encoding plus a scan of stored vectors. The cross-encoder lets query and document attend to each other, which usually ranks better, but there is nothing to store: every new query needs a pass over every candidate. The lesson's last measurements put numbers on that.

---

## 3. Worked Example: One Training Step, and the Count That Rules Out Cross-Encoder Search

> [!NOTE]
> **A constructed scenario, not a real incident.** The vectors below are made up and two-dimensional so that every number can be checked by hand. The pair counts come from arithmetic, and the 65-hours figure is quoted from the Sentence-BERT paper.

**One step of skip-gram with negative sampling.** Let the centre word "bank" have the vector $w = (0.10, 0.20)$. A real neighbour, "loan", has the context vector $c^+ = (0.30, -0.10)$, and two random words, "zebra" and "violin", have $c_1^- = (0.20, 0.40)$ and $c_2^- = (-0.30, 0.10)$. The score of a pair is the dot product: $+0.010$ for the real pair, $+0.100$ and $-0.010$ for the random ones. Passing a score $s$ through the sigmoid $\sigma(s) = 1/(1+e^{-s})$ gives 0.5025, 0.5250 and 0.4975: the untrained model has no opinion. The loss is

$$L = -\log\sigma(w \cdot c^+) - \sum_{j} \log\sigma(-\,w \cdot c_j^-)$$

which is 2.1207 here. The gradient with respect to $w$ is $\sum (\sigma(s) - y)\,c$ with $y = 1$ for the real pair and 0 for the random ones, which comes to $(-0.1935, +0.3095)$. A step of size 0.5 against the gradient gives $w = (0.1968, 0.0453)$. The real pair's score rises from $+0.010$ to $+0.055$, the first random pair falls from $+0.100$ to $+0.057$, the second from $-0.010$ to $-0.055$, and the loss falls to 2.0548. Training is a few hundred million of these steps. Nothing in them mentions meaning: a word ends up near "loan" only because it kept being asked to score high against "loan"'s company.

**Why a cross-encoder cannot be the index.** Finding the most similar pair in 10,000 sentences by feeding each pair through BERT means $10{,}000 \times 9{,}999 / 2 = 49{,}995{,}000$ forward passes, the "about 50 million inference computations (~65 hours)" of the Sentence-BERT paper, which is about 4.7 ms per pair on their setup. With embeddings you need 10,000 forward passes (about 5 seconds in the paper) and a table of dot products. At 1,000 sentences the numbers are 499,500 pairs against 1,000 embeddings, and at a million documents they are 499,999,500,000 pairs against 1,000,000 embeddings. The program in Section 4 prints these. The ratio grows with the collection: pairs grow with the square, embeddings linearly.

**What breaks if you ignore it.** A system that fetches the 50 best vectors and then reranks them with a cross-encoder pays for 50 pair-passes per query. A system that runs the cross-encoder against the whole collection pays for a million. The measurement in Section 5, step 3, shows the cost per pair of a small cross-encoder is about the same as the cost of embedding one document: it is the *repetition for every query* that rules it out.

---

## 4. Runnable Python Example: Skip-Gram From Scratch

Two programs, both standard-library only, so the Run button works. The first repeats the arithmetic of the worked example exactly and prints the pair counts. The second trains skip-gram with negative sampling on a 14-sentence corpus in which "bank" has two meanings, in about two seconds, and prints what a *single* vector for "bank" ends up next to.

```python
import math
sig = lambda x: 1 / (1 + math.exp(-x))
dot = lambda a, b: sum(x * y for x, y in zip(a, b))

# One skip-gram training step with negative sampling, all numbers made up and 2-dimensional.
w = [0.10, 0.20]                      # vector of the centre word ("bank")
c_pos = [0.30, -0.10]                 # context vector of a word that really appeared next to it ("loan")
c_neg = [[0.20, 0.40], [-0.30, 0.10]] # context vectors of two random words that did not ("zebra", "violin")
lr = 0.5

def loss(w):
    return -math.log(sig(dot(w, c_pos))) - sum(math.log(sig(-dot(w, c))) for c in c_neg)

print(f"score(w, positive) = {dot(w, c_pos):+.3f}  sigmoid = {sig(dot(w, c_pos)):.4f}")
for n, c in enumerate(c_neg):
    print(f"score(w, negative {n}) = {dot(w, c):+.3f}  sigmoid = {sig(dot(w, c)):.4f}")
print(f"loss before = {loss(w):.4f}")

# gradient of the loss with respect to w: (sigmoid(score) - label) * context vector, summed over the pairs
grad = [0.0, 0.0]
for c, label in [(c_pos, 1)] + [(c, 0) for c in c_neg]:
    g = sig(dot(w, c)) - label
    grad = [gi + g * ci for gi, ci in zip(grad, c)]
print("gradient on w =", [round(x, 4) for x in grad])
w2 = [wi - lr * gi for wi, gi in zip(w, grad)]
print("w after one step =", [round(x, 4) for x in w2])
print(f"score(w, positive) = {dot(w2, c_pos):+.3f}  (was {dot(w, c_pos):+.3f})")
for n, c in enumerate(c_neg):
    print(f"score(w, negative {n}) = {dot(w2, c):+.3f}  (was {dot(w, c):+.3f})")
print(f"loss after  = {loss(w2):.4f}")

# why a cross-encoder cannot search a collection: how many pairs must be scored
for n in (1_000, 10_000, 1_000_000):
    print(f"{n:>9,} sentences: {n * (n - 1) // 2:>18,} pairs to compare, against {n:>9,} embeddings")
```

**Output:**

```text
score(w, positive) = +0.010  sigmoid = 0.5025
score(w, negative 0) = +0.100  sigmoid = 0.5250
score(w, negative 1) = -0.010  sigmoid = 0.4975
loss before = 2.1207
gradient on w = [-0.1935, 0.3095]
w after one step = [0.1968, 0.0453]
score(w, positive) = +0.055  (was +0.010)
score(w, negative 0) = +0.057  (was +0.100)
score(w, negative 1) = -0.055  (was -0.010)
loss after  = 2.0548
    1,000 sentences:            499,500 pairs to compare, against     1,000 embeddings
   10,000 sentences:         49,995,000 pairs to compare, against    10,000 embeddings
1,000,000 sentences:    499,999,500,000 pairs to compare, against 1,000,000 embeddings
```

The numbers are those of Section 3. Now the training program. Its corpus has 14 sentences: six use "bank" about money, four use it about a river bank, and four do not contain it (two about a boat on a river, one about a teller, one about a fish). It uses a window of 2 words, 4 negative samples per pair, noise words drawn in proportion to count to the power 0.75, vectors of 8 numbers, a learning rate of 0.05 and 300 passes over the 284 (word, context) pairs.

```python
import math, random

corpus = """
she deposited money at the bank
the bank approved the loan
the bank charged interest on the loan
he opened an account at the bank
the loan needs a bank account
the teller counted the money at the bank
the boat floated down the river
fish swam near the river bank
grass grew on the river bank
the muddy bank of the river flooded
they sat on the bank and watched the river
the farmer rowed his boat across the river
the teller approved the account
the fish hid under the boat
"""
sents = [s.split() for s in corpus.strip().split("\n")]
vocab = sorted({w for s in sents for w in s})
idx = {w: i for i, w in enumerate(vocab)}
V, D, WINDOW, NEG, LR, EPOCHS = len(vocab), 8, 2, 4, 0.05, 300
rng = random.Random(0)
W = [[(rng.random() - 0.5) / D for _ in range(D)] for _ in range(V)]      # the word vectors we keep
C = [[0.0] * D for _ in range(V)]                                         # context vectors, thrown away after training
freq = {w: sum(s.count(w) for s in sents) for w in vocab}
table = [idx[w] for w in vocab for _ in range(round(freq[w] ** 0.75))]    # negatives drawn in proportion to count^0.75
sig = lambda x: 1 / (1 + math.exp(-max(-30, min(30, x))))
pairs = [(idx[s[p]], idx[s[q]]) for s in sents for p in range(len(s))
         for q in range(max(0, p - WINDOW), min(len(s), p + WINDOW + 1)) if q != p]
print(f"{len(sents)} sentences, {V} distinct words, {len(pairs)} (word, context) pairs per epoch, dimension {D}")

for epoch in range(EPOCHS):
    rng.shuffle(pairs)
    for w, c in pairs:
        for target, label in [(c, 1.0)] + [(rng.choice(table), 0.0) for _ in range(NEG)]:
            score = sum(W[w][k] * C[target][k] for k in range(D))
            g = (sig(score) - label) * LR                                  # gradient of the logistic loss
            for k in range(D):
                W[w][k], C[target][k] = W[w][k] - g * C[target][k], C[target][k] - g * W[w][k]

dot = lambda a, b: sum(x * y for x, y in zip(a, b))
cos = lambda a, b: dot(a, b) / math.sqrt(dot(a, a) * dot(b, b))
print("\ncosine to 'bank' (one vector for the word, whatever the sentence):")
for w in ("loan", "money", "account", "river", "boat", "fish"):
    print(f"  {w:<8}{cos(W[idx['bank']], W[idx[w]]):6.3f}")
print("\nnearest words to 'bank':", [(w, round(cos(W[idx['bank']], W[idx[w]]), 2))
      for w in sorted((x for x in vocab if x != 'bank'), key=lambda x: -cos(W[idx['bank']], W[idx[x]]))[:5]])
print("nearest words to 'loan':", [(w, round(cos(W[idx['loan']], W[idx[w]]), 2))
      for w in sorted((x for x in vocab if x != 'loan'), key=lambda x: -cos(W[idx['loan']], W[idx[x]]))[:3]])
print("\ncosine between the two senses' typical words, for reference:")
print(f"  loan-money  {cos(W[idx['loan']], W[idx['money']]):6.3f}      river-boat  {cos(W[idx['river']], W[idx['boat']]):6.3f}      loan-river  {cos(W[idx['loan']], W[idx['river']]):6.3f}")
```

**Output:**

```text
14 sentences, 41 distinct words, 284 (word, context) pairs per epoch, dimension 8

cosine to 'bank' (one vector for the word, whatever the sentence):
  loan     0.682
  money    0.506
  account  0.526
  river    0.298
  boat    -0.045
  fish    -0.069

nearest words to 'bank': [('loan', 0.68), ('flooded', 0.65), ('charged', 0.56), ('interest', 0.53), ('an', 0.53)]
nearest words to 'loan': [('teller', 0.73), ('bank', 0.68), ('account', 0.61)]

cosine between the two senses' typical words, for reference:
  loan-money   0.338      river-boat   0.583      loan-river   0.562
```

Read it with care, because a corpus this small is noisy. The vector for "bank" has a cosine of 0.682 with "loan", 0.526 with "account" and 0.506 with "money", and 0.298 with "river": it leans to the finance sense because six of its ten uses are about money, and the river sentences share fewer neighbours with it. Its nearest words are a mix: "loan", "charged" and "interest" belong to the money sentences, "flooded" to the river ones (0.65), and "an" is just a word that sat next to it. *One* vector had to serve both senses, so it ends up between them, and anything compared with it inherits the confusion. The same noise shows in the last line: loan-river (0.562) came out higher than loan-money (0.338), which no sensible reading supports; with 284 training pairs and 8 numbers per word the vectors are rough. The point of the program is the mechanism and the one-vector-per-word limit, not the quality of the vectors.

Two settings come from the word2vec papers. Mikolov et al. (2013) report that 5 to 20 negative samples per real pair work for small training sets and 2 to 5 for large ones (this program uses 4 on a tiny set, deliberately cheap), and that drawing the noise words from the unigram distribution raised to the 3/4 power beat both the plain unigram and the uniform distributions in their tests. They also discard frequent words at training time with probability $1 - \sqrt{t/f(w)}$, which this program does not do.

---

## 5. Practical CLI Workflows: Measuring What Each Generation Fixes

These ran on 2026-12-26 on this machine (CPU only) with Python 3.13, `numpy` 2.5.5, `scipy` 1.18.1, `torch` 2.16.0 (CPU build), `transformers` 5.27.1 and `sentence-transformers` 6.3.0. They need those libraries, so they are plain blocks. Models: `bert-base-uncased` (the original BERT base, 12 layers, 768 numbers per token, 110M parameters according to the BERT paper), `sentence-transformers/all-MiniLM-L6-v2` and `cross-encoder/ms-marco-MiniLM-L6-v2` from the Hugging Face hub.

### Step 1: the same word, four sentences

The program takes the vector of the token "bank" in four sentences, two about money and two about a river, at the input embedding (layer 0, where token, segment and position embeddings are summed and normalised) and at layers 4, 8 and 12, and compares them.

```python
import torch, numpy as np, transformers
from transformers import AutoTokenizer, AutoModel
print("torch", torch.__version__, "transformers", transformers.__version__)
tok = AutoTokenizer.from_pretrained("bert-base-uncased")
model = AutoModel.from_pretrained("bert-base-uncased").eval()
sents = [
    ("finance A", "She deposited the cheque at the bank."),
    ("finance B", "He opened a savings account at the bank."),
    ("river A  ", "They had a picnic on the river bank."),
    ("river B  ", "Reeds grew along the muddy bank of the stream."),
]
vecs = {}                                      # layer -> list of the vector of the word 'bank'
for name, s in sents:
    enc = tok(s, return_tensors="pt")
    pos = enc["input_ids"][0].tolist().index(tok.convert_tokens_to_ids("bank"))
    with torch.no_grad():
        hs = model(**enc, output_hidden_states=True).hidden_states   # 13 tensors: the input embeddings, then 12 layers
    for layer in (0, 4, 8, 12):
        vecs.setdefault(layer, []).append(hs[layer][0, pos].numpy())
cos = lambda a, b: float(a @ b / np.linalg.norm(a) / np.linalg.norm(b))
print("\nthe vector of the word 'bank' in four sentences (bert-base-uncased, 768 numbers), cosine between sentences")
print("layer   same-sense pairs (fin-fin, river-river)   cross-sense pairs (4 pairs, mean)")
for layer in (0, 4, 8, 12):
    v = vecs[layer]
    same = [cos(v[0], v[1]), cos(v[2], v[3])]
    cross = [cos(v[i], v[j]) for i in (0, 1) for j in (2, 3)]
    print(f"{layer:>4}    {same[0]:.3f}, {same[1]:.3f}                           {np.mean(cross):.3f}")
v = vecs[12]
print("\nlayer 12, all pairs:")
for i, (n, _) in enumerate(sents):
    print(f"  {n}", " ".join(f"{cos(v[i], v[j]):6.3f}" for j in range(4)))
```

**Output:**

```text
torch 2.16.0+cpu transformers 5.27.1

the vector of the word 'bank' in four sentences (bert-base-uncased, 768 numbers), cosine between sentences
layer   same-sense pairs (fin-fin, river-river)   cross-sense pairs (4 pairs, mean)
   0    1.000, 0.971                           0.986
   4    0.909, 0.840                           0.555
   8    0.884, 0.778                           0.438
  12    0.803, 0.739                           0.484

layer 12, all pairs:
  finance A  1.000  0.803  0.542  0.462
  finance B  0.803  1.000  0.515  0.417
  river A    0.542  0.515  1.000  0.739
  river B    0.462  0.417  0.739  1.000
```

At layer 0, which has not yet read the rest of the sentence, the vector for "bank" is almost the same everywhere: 0.986 between senses, with the small differences coming from its position in the sentence. This is the static-vector situation. By layer 4 the same-sense pairs (0.909 and 0.840) are far above the cross-sense mean (0.555), and by layer 12 the picture is: finance-finance 0.803, river-river 0.739, and 0.417 to 0.542 across senses. The word has been *disambiguated by its neighbours*, which is what self-attention is for. Four sentences are an anecdote, not a benchmark, but the direction is the one the BERT paper's design predicts, and it shows what static vectors cannot do.

### Step 2: is a contextual model a good sentence model? Measure it.

The Sentence-BERT paper's central observation was that raw BERT gives poor sentence vectors. You can reproduce the shape of that result in a few lines on the STS Benchmark (pairs of sentences with a human similarity score from 0 to 5). The program uses the 1,500-pair validation split from the GLUE copy of STS-B (the paper's Table 1 reports the test split, so my numbers are not the paper's), computes the cosine of each pair under four ways of making a vector, and reports the Spearman correlation of those cosines with the human scores.

```python
import numpy as np, pandas as pd, torch, glob
from scipy.stats import spearmanr
from transformers import AutoTokenizer, AutoModel
from sentence_transformers import SentenceTransformer
path = glob.glob("C:/Users/tapan/.cache/huggingface/hub/datasets--nyu-mll--glue/snapshots/*/stsb/validation-*.parquet")[0]
df = pd.read_parquet(path)
print("STS-B validation:", len(df), "pairs, gold scores from", df.label.min(), "to", df.label.max(), "; first pair:", repr(df.sentence1[0]), repr(df.sentence2[0]), df.label[0])
tok = AutoTokenizer.from_pretrained("bert-base-uncased"); bert = AutoModel.from_pretrained("bert-base-uncased").eval()
def bert_vecs(texts, how):
    out = []
    for i in range(0, len(texts), 64):
        enc = tok(texts[i:i + 64], padding=True, truncation=True, max_length=128, return_tensors="pt")
        with torch.no_grad():
            h = bert(**enc).last_hidden_state
        if how == "cls":
            out.append(h[:, 0])
        else:
            m = enc["attention_mask"].unsqueeze(-1).float(); out.append((h * m).sum(1) / m.sum(1))
    return torch.cat(out).numpy()
def table_mean(texts):                              # average of the static word-piece vectors, no transformer layers
    T = bert.embeddings.word_embeddings.weight.detach().numpy()
    return np.stack([T[tok(t, add_special_tokens=False)["input_ids"]].mean(0) for t in texts])
def score(f):
    a, b = f(df.sentence1.tolist()), f(df.sentence2.tolist())
    c = (a * b).sum(1) / np.linalg.norm(a, axis=1) / np.linalg.norm(b, axis=1)
    return 100 * spearmanr(c, df.label).statistic
st = SentenceTransformer("all-MiniLM-L6-v2")
rows = [("average of BERT's static word-piece vectors", lambda t: table_mean(t)),
        ("bert-base-uncased, [CLS] vector", lambda t: bert_vecs(t, "cls")),
        ("bert-base-uncased, mean of last layer", lambda t: bert_vecs(t, "mean")),
        ("all-MiniLM-L6-v2 (contrastive sentence model)", lambda t: st.encode(t, batch_size=64))]
print(f"\nSpearman correlation x 100 between cosine and the gold score, all {len(df)} pairs")
for name, f in rows:
    print(f"  {name:<50}{score(f):6.2f}")
```

**Output:**

```text
STS-B validation: 1500 pairs, gold scores from 0.0 to 5.0 ; first pair: 'A man with a hard hat is dancing.' 'A man wearing a hard hat is dancing.' 5.0

Spearman correlation x 100 between cosine and the gold score, all 1500 pairs
  average of BERT's static word-piece vectors        66.95
  bert-base-uncased, [CLS] vector                    31.74
  bert-base-uncased, mean of last layer              59.32
  all-MiniLM-L6-v2 (contrastive sentence model)      86.72
```

Three things stand out. The `[CLS]` vector of raw BERT correlates at 31.74, mean pooling of the last layer at 59.32, and the contrastively trained MiniLM at 86.72. The paper's Table 1 shows the same ordering for the STSb column: 16.50 for the BERT `[CLS]` vector and 46.35 for averaged BERT outputs (on the test split, with its own pipeline), and 77.03 for its own SBERT-NLI-base. Second, *averaging BERT's static word-piece table*, with no transformer layers at all, scored 66.95, higher than mean pooling of the finished BERT (59.32); the paper likewise found average GloVe vectors (58.02 on the same column) above averaged BERT outputs (46.35). Third, the BERT paper itself says, in a footnote, that the vector $C$ (the final hidden state of `[CLS]`) "is not a meaningful sentence representation without fine-tuning, since it was trained with NSP", where NSP is the next-sentence-prediction task of pre-training. None of that means a transformer is bad: it means pre-training for masked words does not make the output space *metric*. The model card of `all-MiniLM-L6-v2` does not list STS-B among its training datasets, but its list is long, and I did not audit the overlap, so treat 86.72 as an indication, not a clean held-out benchmark.

### Step 3: what bi-encoder and cross-encoder cost on this machine

The program embeds 1,000 real sentences once with the bi-encoder, then answers one query two ways: dot products against the stored vectors, and a cross-encoder pass over every (query, sentence) pair. It repeats each timing three times and keeps the best. The machine was shared with other jobs while this ran, so read the *ratios*, not the absolute milliseconds.

```python
import time, glob, numpy as np, pandas as pd, torch
from sentence_transformers import SentenceTransformer, CrossEncoder
torch.set_num_threads(8)
path = glob.glob("C:/Users/tapan/.cache/huggingface/hub/datasets--nyu-mll--glue/snapshots/*/stsb/validation-*.parquet")[0]
docs = pd.read_parquet(path).sentence1.tolist()[:1000]
bi = SentenceTransformer("all-MiniLM-L6-v2"); ce = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2")
query = "a man is playing a guitar on stage"
bi.encode(["warm up"]); ce.predict([(query, "warm up")])                   # first calls pay one-off start-up costs
def best(f, n):
    ts = []
    for _ in range(n):
        t = time.perf_counter(); r = f(); ts.append(time.perf_counter() - t)
    return min(ts), r
t_docs, D = best(lambda: bi.encode(docs, batch_size=64), 3)
t_q, q = best(lambda: bi.encode([query])[0], 5)
t = time.perf_counter(); s_bi = D @ q; t_dot = time.perf_counter() - t
t_ce, s_ce = best(lambda: ce.predict([(query, d) for d in docs], batch_size=64), 3)
print(f"{len(docs)} documents (real sentences from STS-B), this machine's CPU, best of 3 runs (best of 5 for the query)")
print(f"bi-encoder: embed {len(docs)} documents once   {t_docs:7.2f} s  ({1000 * t_docs / len(docs):.2f} ms each)")
print(f"bi-encoder: embed one query              {1000 * t_q:7.1f} ms")
print(f"bi-encoder: {len(docs)} dot products           {1000 * t_dot:7.2f} ms")
print(f"cross-encoder: score {len(docs)} (query, doc) pairs {t_ce:7.2f} s  ({1000 * t_ce / len(docs):.2f} ms each), repeated for EVERY new query")
print(f"top 3 by bi-encoder:    {[docs[i][:40] for i in np.argsort(-s_bi)[:3]]}")
print(f"top 3 by cross-encoder: {[docs[i][:40] for i in np.argsort(-s_ce)[:3]]}")
print(f"overlap of the two top-10 lists: {len(set(np.argsort(-s_bi)[:10]) & set(np.argsort(-s_ce)[:10]))} of 10")
print("\nextrapolated to N documents and Q queries, per-item costs above (a linear estimate, not a measurement):")
for N, Q in ((1_000_000, 1), (1_000_000, 1000)):
    print(f"  N={N:>9,} Q={Q:>5}: bi-encoder {N * t_docs / len(docs) / 3600:5.1f} h once + {Q * (t_q + N * t_dot / len(docs)):6.1f} s of queries;  cross-encoder over everything {Q * N * t_ce / len(docs) / 3600:9.1f} h")
print("\nconstructed negation test (sentences written for this lesson):")
q2 = "Can I work remotely without VP authorization?"
cand = ["The company permits remote work with explicit VP authorization.",
        "The company does not permit remote work without explicit VP authorization.",
        "The cafeteria opens at eight every morning."]
e = bi.encode([q2] + cand); sc = ce.predict([(q2, c) for c in cand])
for c, b, x in zip(cand, e[1:] @ e[0], sc):
    print(f"  bi cos {b:6.3f}   cross score {x:7.3f}   {c}")
```

**Output:**

```text
1000 documents (real sentences from STS-B), this machine's CPU, best of 3 runs (best of 5 for the query)
bi-encoder: embed 1000 documents once     10.31 s  (10.31 ms each)
bi-encoder: embed one query                118.6 ms
bi-encoder: 1000 dot products              0.26 ms
cross-encoder: score 1000 (query, doc) pairs   12.61 s  (12.61 ms each), repeated for EVERY new query
top 3 by bi-encoder:    ['A man is playing a guitar and singing on', 'A man is playing a guitar.', 'A man is playing a guitar.']
top 3 by cross-encoder: ['A man is playing a guitar and singing on', 'A man is passionately playing a guitar i', 'A man is playing guitar.']
overlap of the two top-10 lists: 9 of 10

extrapolated to N documents and Q queries, per-item costs above (a linear estimate, not a measurement):
  N=1,000,000 Q=    1: bi-encoder   2.9 h once +    0.4 s of queries;  cross-encoder over everything       3.5 h
  N=1,000,000 Q= 1000: bi-encoder   2.9 h once +  374.8 s of queries;  cross-encoder over everything    3502.1 h

constructed negation test (sentences written for this lesson):
  bi cos  0.802   cross score   7.128   The company permits remote work with explicit VP authorization.
  bi cos  0.841   cross score   8.958   The company does not permit remote work without explicit VP authorization.
  bi cos -0.043   cross score -11.297   The cafeteria opens at eight every morning.
```

Per item the two models cost about the same: 10.31 ms to embed a document and 12.61 ms to score a pair, which is expected, since both are 6-layer, 384-wide transformers (22,713,216 and 22,713,601 parameters, shown in the next step). What differs is *when* the cost is paid. The embedding of the 1,000 documents is paid once. A query then costs one embedding (118.6 ms here, far more than a thousandth of the batch time, so per-call overhead seems to dominate for a single text) and a scan of 1,000 dot products in 0.26 ms. The cross-encoder pays its 12.61 s again for every new query. Linearly extrapolated (an estimate, not a measurement), for a million documents and a thousand queries: 2.9 hours of embedding once and 374.8 seconds of query work, against 3,502 hours for the cross-encoder. The two top-10 lists overlap in 9 of 10 sentences for this simple query, so the cheap first stage is not throwing away the good candidates here. That is the argument for the two-stage design: the bi-encoder narrows a million to fifty, the cross-encoder reorders the fifty.

### Step 4: where a bi-encoder is weak

The last program probes the model on small variations, using sentences I wrote for the purpose, and prints what a raw BERT looks like when loaded as a sentence model.

```python
import numpy as np
from sentence_transformers import SentenceTransformer, CrossEncoder
bi = SentenceTransformer("all-MiniLM-L6-v2"); ce = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2")
pairs = [("The patient is allergic to penicillin.", "The patient is not allergic to penicillin."),
         ("The flight was delayed.", "The flight was not delayed."),
         ("Employees may work remotely.", "Employees may not work remotely."),
         ("The test passed.", "The test failed."),
         ("The store opens at nine.", "The store opens at five."),
         ("The store opens at nine.", "The shop starts trading at 9 am.")]
E = bi.encode([s for p in pairs for s in p]).reshape(len(pairs), 2, -1)
print("cosine between a sentence and a variant of it (all-MiniLM-L6-v2):")
for (a, b), e in zip(pairs, E):
    print(f"  {float(e[0] @ e[1]):.3f}  {a!r} / {b!r}")
docs = ["The company permits remote work with explicit VP authorization.",
        "The company does not permit remote work without explicit VP authorization."]
print("\nsame two documents, two opposite questions (constructed):")
for q in ("Can I work remotely without VP authorization?", "Can I work remotely with VP authorization?"):
    e = bi.encode([q] + docs); sc = ce.predict([(q, d) for d in docs])
    print(f"  {q}")
    for d, b, x in zip(docs, e[1:] @ e[0], sc):
        print(f"      bi {b:.3f}  cross {x:6.2f}  {d}")
print("\nwhat a raw BERT checkpoint looks like to sentence-transformers:")
m = SentenceTransformer("bert-base-uncased")
print(m)
print("parameters: bert-base-uncased", f"{sum(p.numel() for p in m[0].auto_model.parameters()):,}", "| all-MiniLM-L6-v2", f"{sum(p.numel() for p in bi[0].auto_model.parameters()):,}", "| cross-encoder", f"{sum(p.numel() for p in ce.model.parameters()):,}")
print("cross-encoder head:", ce.model.config.architectures, "num_labels", ce.model.config.num_labels, "hidden", ce.model.config.hidden_size, "layers", ce.model.config.num_hidden_layers)
```

**Output:**

```text
cosine between a sentence and a variant of it (all-MiniLM-L6-v2):
  0.907  'The patient is allergic to penicillin.' / 'The patient is not allergic to penicillin.'
  0.903  'The flight was delayed.' / 'The flight was not delayed.'
  0.848  'Employees may work remotely.' / 'Employees may not work remotely.'
  0.732  'The test passed.' / 'The test failed.'
  0.727  'The store opens at nine.' / 'The store opens at five.'
  0.650  'The store opens at nine.' / 'The shop starts trading at 9 am.'

same two documents, two opposite questions (constructed):
  Can I work remotely without VP authorization?
      bi 0.802  cross   7.13  The company permits remote work with explicit VP authorization.
      bi 0.841  cross   8.96  The company does not permit remote work without explicit VP authorization.
  Can I work remotely with VP authorization?
      bi 0.827  cross   8.05  The company permits remote work with explicit VP authorization.
      bi 0.806  cross   7.90  The company does not permit remote work without explicit VP authorization.

what a raw BERT checkpoint looks like to sentence-transformers:
SentenceTransformer(
  (0): Transformer({'transformer_task': 'feature-extraction', 'modality_config': {'text': {'method': 'forward', 'method_output_name': 'last_hidden_state'}}, 'module_output_name': 'token_embeddings', 'architecture': 'BertModel'})
  (1): Pooling({'embedding_dimension': 768, 'pooling_mode': 'mean', 'include_prompt': True})
)
parameters: bert-base-uncased 109,482,240 | all-MiniLM-L6-v2 22,713,216 | cross-encoder 22,713,601
cross-encoder head: ['BertForSequenceClassification'] num_labels 1 hidden 384 layers 6
```

A sentence and its *negation* score 0.907 ("allergic to penicillin" against "not allergic"), 0.903 and 0.848, and "The test passed." against "The test failed." scores 0.732. A changed *number* is worse: "The store opens at nine." against "The store opens at five." scores 0.727, which is higher than the 0.650 that a real paraphrase ("The shop starts trading at 9 am.") earns. The model is measuring topical overlap, which is what its training pairs rewarded, so a pair that says the opposite looks like a near-duplicate. In the two-document test with opposite questions, the bi-encoder prefers the right document in both cases ("without" question: 0.841 against 0.802; "with" question: 0.827 against 0.806), but the margins are 0.039 and 0.021, well within the noise of paraphrase, and the cross-encoder's margins (1.83 and 0.15 in score units) are not large either. In this constructed example neither stage fails, and neither can be trusted by margin alone: an answer that depends on a "not" needs a check that reads the words (a rule, a reranker trained for entailment, or the generator itself reading the passage).

The last lines of the output are a configuration lesson. Loading `bert-base-uncased` as a `SentenceTransformer` *works*: the library silently builds a model with a mean-pooling layer on top of the raw network (768 numbers, no normalise step) and warns only in the logs. Nothing fails, and you get the weak vectors of Step 2. The cross-encoder is `BertForSequenceClassification` with `num_labels` 1: the same transformer, plus a head of 385 parameters (the difference of 22,713,601 and 22,713,216) that turns the pair into a single number, and no vector exists to store.

---

## 6. Going Deeper: From Skip-Gram to Contrastive Training

**Why contrastive training works.** Skip-gram's recipe (raise the score of real pairs, lower the score of random ones) is a contrastive objective, and the sentence models of today use the same recipe on sentences. A training set holds pairs that should be close (a question and the passage that answers it, a title and its abstract, two duplicate questions, a hypothesis and the premise it follows from). A common way to supply the negatives is to treat the other pairs in the same batch as negatives, so the loss rewards the model for scoring the true partner above all of them; I did not verify which loss this particular model used. The model card of `all-MiniLM-L6-v2` lists the sources: Reddit comments, S2ORC citation pairs, WikiAnswers duplicate questions, Stack Exchange, MS MARCO, Natural Questions, SNLI and MultiNLI among them, over a billion pairs in all. Whatever kind of pair appears in the training mix is the kind of similarity the model has learned; negation, numbers and the order of roles rarely decide whether two sentences are a pair in such data, which fits what Step 4 measured.

**The Sentence-BERT recipe.** Reimers and Gurevych (2019) take a BERT, pass each of two sentences through the *same* network (a siamese arrangement), pool the outputs and train on the pair. They describe three objectives: a classification objective, a softmax over the concatenation of the two vectors and their element-wise difference (used with NLI data); a regression objective, the cosine of the two vectors against the gold score with a squared-error loss; and a triplet loss (Euclidean distance, a margin of 1 in their experiments) uses an anchor, a positive and a negative. They report that SBERT-NLI-base reaches an average of 74.89 over the seven similarity tasks of their Table 1, against 29.19 for the `[CLS]` vector, 54.81 for averaged BERT outputs and 61.32 for averaged GloVe vectors.

**Why the first-stage index and the reranker are trained differently.** The cross-encoder used here, `ms-marco-MiniLM-L6-v2`, was trained on the MS MARCO passage-ranking task according to its model card, to give a high score to passages relevant to a query. It is a relevance model, not a general similarity model: its scores (here -11.3 to +9.0) are not bounded and not comparable across models. A reranker is chosen on the task you will use it for.

**Where the old limits remain.** Word-order and negation blindness did not disappear with the bi-encoder; Step 4 shows how little they moved. What changed is that the model sees the whole sentence and was trained on whole-sentence pairs. Longer inputs are cut at the model's maximum length (256 for MiniLM per its configuration, and 512 positions for BERT base). Lesson 02 compares several recent embedding models, some of which add instruction prefixes, longer contexts or a different pooling; Lesson 03 covers the distance function; and Lesson 05 measures throughput properly, on a machine that is not shared.

**What this lesson did not establish.** The skip-gram corpus is 14 sentences. The BERT sense comparison used four sentences. The STS-B result is a single dataset's validation split. The timings come from one shared CPU. They show the shape of each effect, not its size on your data or your hardware.

---

## 7. Hands-On Lab: Train, Compare, Probe

**Goal.** By the end you will have taken one skip-gram step by hand, trained a tiny word2vec, seen a contextual model give one word two vectors, ranked pooling methods on a real benchmark, and written down three sentence pairs where a bi-encoder gives a misleading cosine.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Steps 3 and 4 need `torch`, `transformers`, `sentence-transformers`, `numpy`, `scipy` and `pandas` in a virtual environment; the models download about 90 MB (MiniLM), 440 MB (BERT base) and 90 MB (the cross-encoder). Step 3 needs the GLUE STS-B file (`datasets` can fetch it).

### Step 1: the gradient step by hand

Run the first program of Section 4. Check the sigmoid of the first score by hand ($\sigma(0.010) = 1/(1 + e^{-0.010}) = 0.5025$) and check the gradient's first component: $(0.5025 - 1)(0.30) + (0.5250)(0.20) + (0.4975)(-0.30) = -0.1493 + 0.1050 - 0.1493 = -0.1935$.

### Change one thing and predict

In that program change `lr = 0.5` to `lr = 2.0`. **Predict** whether the loss after one step is higher or lower than 2.0548, and whether a bigger step is therefore always better.

<details>
<summary>Answer</summary>

Lower. With `lr = 2.0` the new vector is $(0.487, -0.419)$ and the loss after the step is 1.8658 (and 1.5262 at `lr = 5`, 0.4924 at `lr = 20`). In this one-step example only $w$ moves and the context vectors are frozen, so a larger step keeps helping. That is not how real training behaves: every vector moves at the same time and the same words appear in millions of pairs, so a step that suits one pair can ruin another. Learning rates in real runs are chosen by trying them, and this example does not tell you one.
</details>

### Step 2: train word2vec yourself

Run the second program of Section 4. Then change `NEG = 4` to `NEG = 1` (the value 4 in the line that sets `V, D, WINDOW, NEG, LR, EPOCHS`) and record the cosine of "bank" with "loan" and with "river". With one negative sample per pair, my run gave 0.654 with "loan" and 0.094 with "river" (against 0.682 and 0.298 with four). Does the vector for "bank" still sit between the senses in your run? What does the number of random words the model is asked about do to the numbers?

### Step 3: your own pooling comparison

Run Section 5, step 2, and add a fifth row: the mean of the layer-8 hidden state of BERT (use `output_hidden_states=True`). Is an earlier layer better or worse than the last on STS-B? Report the number.

### Step 4: three misleading pairs

Write three sentence pairs of your own where the meaning differs sharply but the wording is almost the same (a negation, a changed number, a swapped role), and three genuine paraphrases with different wording. Print their cosines with `all-MiniLM-L6-v2`. How many of your three "opposite" pairs scored higher than your lowest paraphrase?

### Stretch

Take the 1,000 STS-B sentences of Section 5, step 3 and a query of your choice. Find a query where the top 3 of the bi-encoder and the cross-encoder disagree, and say which one you think is right and why. No solution is given.

### What you should have noticed

A training step moves a vector toward what it co-occurs with and away from random words, and nothing else. One vector per word cannot represent two senses, and a contextual model produces different vectors from the same word. The sentence-level quality of a vector depends on what the model was trained to do with sentences, not on the model's size or on how good its token vectors are. Cosine from a bi-encoder is a measure of topical closeness, which is useful for retrieval and misleading for deciding what a sentence *says*.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: "We embedded with plain BERT and search quality is poor."</b></summary>

**Situation.** A team loads `bert-base-uncased` into a sentence-embedding wrapper, indexes 200,000 support tickets and finds that obviously related tickets are not retrieved.

**Question.** What do you check, and what would a pass look like?

**Answer.** Check what the model was trained to do: a raw masked-language-model checkpoint was never trained so that cosine means similarity, and the wrapper quietly added mean pooling (Section 5, step 4). Run a similarity benchmark that resembles your data, as in Step 2: here raw BERT's `[CLS]` scored 31.74 and its mean-pooled output 59.32, against 86.72 for a contrastive sentence model. A pass is a sentence-embedding model whose training data includes pairs like yours and which beats the baseline on a labelled sample of your own queries.
</details>

<details>
<summary><b>Checkpoint 2: "A reranker was added and latency tripled."</b></summary>

**Situation.** The team adds a cross-encoder after the vector search. Search latency rose from tens of milliseconds to several seconds.

**Question.** What is the first thing you compute?

**Answer.** The number of pair-passes per query and the cost of one. In the measurement above, a pair cost 12.61 ms on a loaded CPU, so reranking 100 candidates costs about 1.3 s of CPU time per query unless batched on a GPU, and reranking 1,000 costs about 12.6 s. Reduce the candidate count to the smallest number whose recall holds (measure recall of the first stage at 20, 50 and 100), truncate the documents to what the reranker needs, batch the pairs, and cache scores for repeated queries. The reranker must only ever see the first stage's shortlist.
</details>

<details>
<summary><b>Checkpoint 3: "The retrieved passage says the opposite of the answer."</b></summary>

**Situation.** A question about whether something is allowed retrieves a policy sentence that says it is not allowed, or retrieves the right topic with a different number than the user asked about.

**Question.** What do you check, and what is not the cause?

**Answer.** Not the index and not the distance function. The cosine between a sentence and its negation was 0.848 to 0.907 in the probes above, and between two different opening times 0.727, higher than a true paraphrase at 0.650. Retrieval finds the topic; reading the polarity or the number is a different job. Check that the answer step (a reranker trained on entailment, a rule on modal words, or the generator told to quote the passage and flag conflicts) reads the passage, and test the system with pairs of contradicting documents as part of your evaluation set.
</details>

---

## Key takeaways

- **What were the three generations?** Static word vectors (one vector per word), contextual token vectors (one per token, from the whole sentence) and sentence vectors (one pooled vector per text, trained so that cosine means similar).
- **What does skip-gram optimise?** The score (a dot product) of real word-context pairs against random pairs: in the worked step, one update moved the positive score from +0.010 to +0.055 and the loss from 2.1207 to 2.0548.
- **Why can a static vector not handle "bank"?** It is one point for every use: the toy model's "bank" was near "loan" (0.682) and "flooded" (0.65) at once, because the sentences of both senses pulled on the same vector.
- **Does BERT fix this?** For tokens, yes: the vector for "bank" at layer 12 had a cosine of 0.803 and 0.739 between sentences of the same sense and 0.417 to 0.542 across senses.
- **Is raw BERT a good sentence encoder?** No: on STS-B validation, its `[CLS]` vector scored 31.74 and its mean-pooled output 59.32, against 86.72 for the contrastively trained all-MiniLM-L6-v2, and the Sentence-BERT paper reports 29.19 for `[CLS]` as an average over seven tasks.
- **Why a bi-encoder and not a cross-encoder for search?** Pairs grow with the square: 49,995,000 pairs for 10,000 sentences, against 10,000 embeddings; the cross-encoder repeats its cost for every query, which the measurement extrapolates to 3,502 hours against 374.8 seconds for a million documents and a thousand queries.
- **Where is the bi-encoder weak?** Negation, numbers and roles: a sentence and its negation scored 0.848 to 0.907, and "opens at nine" against "opens at five" (0.727) beat a true paraphrase (0.650).
- **What is the practical recipe?** Use a first-stage model trained on pairs like your data, fetch a shortlist by dot product, rerank it with a cross-encoder, and test with contradicting documents.

## Glossary: terms in one line

- **static word embedding**: one fixed vector per vocabulary word, such as word2vec or GloVe.
- **skip-gram**: a model that predicts the neighbours of a word from the word.
- **negative sampling**: training against a few random words in place of the whole vocabulary, so each step is cheap.
- **contextual embedding**: a vector for a token that depends on the sentence around it, as in BERT.
- **[CLS] token**: BERT's special first token, whose final vector was trained for next-sentence prediction and is not a good sentence vector without fine-tuning.
- **bi-encoder**: a model that embeds two texts separately so that each can be stored and compared by cosine.
- **cross-encoder**: a model that reads two texts together and outputs one score, which cannot be precomputed.
- **STS Benchmark**: a set of sentence pairs with human similarity scores, used to test sentence embeddings by Spearman correlation.
- **contrastive loss**: a loss that raises the score of true pairs above the scores of other pairs.

---

## Further Reading & Sources

All of these were opened for this lesson (on 2026-12-26).

- [Distributed Representations of Words and Phrases and their Compositionality (Mikolov et al., 2013)](https://arxiv.org/abs/1310.4546) - negative sampling, the 3/4 power noise distribution, the 5 to 20 and 2 to 5 sample counts, frequent-word subsampling.
- [Efficient Estimation of Word Representations in Vector Space (Mikolov et al., 2013)](https://arxiv.org/abs/1301.3781) - the continuous bag-of-words and skip-gram models.
- [BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - the model sizes, the `[CLS]` vector and the footnote on its use without fine-tuning.
- [Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks (Reimers and Gurevych, 2019)](https://arxiv.org/abs/1908.10084) - Table 1 (the Spearman results for GloVe averages, BERT averages, the `[CLS]` vector and SBERT) and the 65 hours against 5 seconds comparison.
- [sentence-transformers/all-MiniLM-L6-v2 model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) - the training datasets of the sentence model used here.
- [cross-encoder/ms-marco-MiniLM-L6-v2 model card](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2) - the MS MARCO training task and its use as a reranker.
- [GLUE STS-B (nyu-mll/glue, config stsb)](https://huggingface.co/datasets/nyu-mll/glue) - the sentence-pair data of Step 2 and Step 3.

---

## Next

Continue to **[02-embedding-models-compared](../02-embedding-models-compared/README.md)** to compare several real embedding models on dimension, size, speed and ranking quality.
