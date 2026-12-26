# What an Embedding Is: Foundations of Dense Representation

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Embeddings:**
> **An embedding is a list of numbers that a model assigns to a piece of text so that texts the model treats alike get vectors that point alike.** The numbers have no meaning one by one; only the angles and distances between whole vectors do. A cosine of 0.6 is not a probability and not a percentage of similarity: it is a score that is only comparable with other scores from the same model on the same kind of text.

---

After this lesson you can say what an embedding is and is not, build a small one from nothing but counting and a matrix factorisation, run a real sentence-embedding model and read its output shape, norm and cosines, show by experiment that a single coordinate means nothing, explain why averaging word vectors loses word order, estimate the storage a million vectors need at three precisions, and read the folder of a real embedding model to see which steps turn text into a vector. Everything printed below comes from a run on this machine, with `all-MiniLM-L6-v2` as the real model (22.7 million parameters, 384 numbers per vector) and a 12-sentence corpus as the toy.

## 1. The question this lesson answers

A search box has to decide that "A kitten rested on the rug" is about the same thing as "A cat sat on the mat" although the two sentences share only the words "A", "on" and "the". A database can compare strings for equality, can compare numbers by size, and can match words with an inverted index, but none of those says that a kitten is like a cat. What object can you store for each text so that "like" becomes something a machine computes quickly, and where do the numbers in it come from?

The answer is an **embedding**: a fixed-length list of real numbers (for the model used here, 384 of them) produced by a trained model, such that the model's idea of "similar" turns into a geometric fact: similar texts have vectors that point in nearly the same direction. This lesson builds the idea from the bottom, first with counting (no neural network), then with a real transformer, and then spends most of its length on the ways the idea is misread: coordinates read as features, cosines read as probabilities, vectors averaged as if they were sentences.

---

## 2. Visual Mental Models

### Why a one-hot vector cannot say "like"

```mermaid
flowchart TD
    A["cat"] -- "one-hot: one 1 in a list as long as the vocabulary" --> B["0 0 1 0 0 ... 0"]
    C["dog"] -- "one-hot: a 1 in another place" --> D["0 1 0 0 0 ... 0"]
    B -- "dot product = 0" --> E["Every pair of different words looks equally unrelated"]
    D -- "dot product = 0" --> E
```

In a one-hot encoding every word is its own axis, so the dot product of two different words is exactly 0, whether the words are "cat" and "dog" or "cat" and "mortgage". The vector is as long as the vocabulary (30,522 word pieces in the model below) and says nothing but identity. A dense embedding replaces that identity with a position in a space of a few hundred dimensions, where the distance between two positions can be small.

### From text to one vector

```mermaid
flowchart TD
    T["Text: A cat sat on the mat."] -- "tokenizer" --> I["9 token ids: CLS, a, cat, sat, on, the, mat, dot, SEP"]
    I -- "6 transformer layers" --> H["9 vectors, 384 numbers each"]
    H -- "mean over the tokens" --> P["1 vector, 384 numbers, length about 6"]
    P -- "divide by its length" --> U["1 unit vector, length exactly 1"]
```

A sentence-embedding model does not look the sentence up in a table. It reads the tokens, produces one vector per token, and then **pools** them into one. The model used in this lesson (a BERT-style encoder) mean-pools, and a final normalise step rescales the result to length 1. Section 5 reproduces these steps by hand and matches the library's output to the last bit. The point of the picture: the vector for a sentence is computed from the whole sentence by a network, so the same word gets different contributions in different sentences, and the output has a fixed size however long the input is (up to the model's maximum, 256 tokens here).

### Where the geometry comes from

The idea behind all embeddings, old and new, is the **distributional hypothesis**: words that appear in similar contexts have similar meanings. Section 3 turns it into a procedure: count which words appear near which, convert the counts to a score of how surprising each pairing is, and compress the resulting table into a few numbers per word. Modern models replace the counting with a trained network and the sentence for the word, but the contract is the same: two inputs that appear in similar situations in the training data end up close.

---

## 3. Worked Example: Embeddings Made Only of Counting

> [!NOTE]
> **A constructed scenario, not a real incident.** The 12 sentences below were written for this lesson so that the arithmetic fits on a page. They are far too few to learn anything real, and the results show that honestly.

**The corpus.** Twelve short sentences about a cat, a dog, a car and a truck, 88 tokens in all, 30 distinct words. The sentences are listed in the program of Section 4. Take a window of two words on each side of every token and count how often each ordered pair of words appears together. The total of all counts is 280. The row of "cat" in the count table sums to 13, the row of "chased" to 8, and the pair (cat, chased) occurs once.

**From counts to a score.** Raw counts are dominated by common words: "the" sits next to everything. The **pointwise mutual information** (PMI) of a pair compares how often the pair occurs with how often it would occur if the two words were independent:

$$\text{PMI}(w, c) = \log \frac{P(w, c)}{P(w)\,P(c)}$$

For (cat, chased): $P(w,c) = 1/280$, $P(\text{cat}) = 13/280$, $P(\text{chased}) = 8/280$, so PMI = $\log\frac{1/280}{(13/280)(8/280)} = \log 2.69 = 0.990$. The program prints exactly that. For (cat, the), which co-occurs 6 times, PMI is only 0.455: a frequent pairing, but expected, because "the" is everywhere. Negative PMI values (pairs seen less than chance) are replaced by 0, which gives the **positive PMI** (PPMI) matrix, 30 by 30, with one row per word.

**From a table to a vector.** A row of that matrix is already a vector with 30 numbers, and it is already a representation of the word by its contexts. It is long (one number per vocabulary word) and mostly zeros. The compression step is a **low-rank factorisation**: find the four directions along which the matrix varies most, and describe every word by its four coordinates along them. The program does this with power iteration, a method that fits in a dozen lines of standard-library Python. The four largest eigenvalues (by size) of the PPMI matrix come out as 7.669, 6.406, 5.492 and -5.254, and each word's vector is its entry in each eigenvector scaled by the square root of the eigenvalue's size.

**What the result says.** In four numbers per word, the dense vectors of "cat" and "dog" have a cosine of 0.932: both appear with "chased", "fed", "slept" and "the", so their rows of the PPMI matrix overlap and their compressed vectors point together. "cat" and "car" come out at -0.091. Two things in the output deserve suspicion rather than applause. First, "car" and "truck" have a cosine of 1.000 to three decimals: they occur in sentences that differ only in one word each ("freight" and "passengers", each seen once), so the data give no way to tell them apart. Second, the nearest neighbours of "cat" are "purred", "mouse", "sofa" and "chased", all at 0.999 or more, and "dog" is further away at 0.932. With 88 tokens the compressed vectors still carry the first-order fact "these words appear next to each other" more strongly than the second-order fact "these words appear in the same kinds of places". Large corpora shift the balance toward the second, which is why embeddings trained on billions of words behave like synonym detectors. Nothing in the method changes; the statistics get dense enough to separate the two effects.

**The one-hot baseline for comparison.** The program also prints the dot products of the one-hot vectors: `dot(cat, dog) = 0` and `dot(cat, truck) = 0`. All the structure above is something one-hot vectors cannot express.

---

## 4. Runnable Python Example: Count, Score, Compress

The program below uses only the standard library, so the Run button works. It builds the toy corpus of the worked example, counts co-occurrences in a window of 2, computes PPMI, factorises the matrix with power iteration and deflation (the largest-magnitude eigenvector is found, subtracted from the matrix, and the next one is found), and prints cosines between the resulting 4-number word vectors.

```python
import math

corpus = [
    "the cat chased the mouse in the house",
    "the dog chased the ball across the park",
    "the cat purred on the sofa in the house",
    "the dog barked at the mailman near the gate",
    "the truck drove along the highway carrying freight",
    "the car drove along the highway carrying passengers",
    "we fed the cat in the house",
    "we fed the dog in the house",
    "the cat slept on the sofa",
    "the dog slept on the sofa",
    "the truck stopped at the gate",
    "the car stopped at the gate",
]
sents = [s.split() for s in corpus]
vocab = sorted({w for s in sents for w in s})
idx = {w: i for i, w in enumerate(vocab)}
V = len(vocab)
print(f"{len(corpus)} sentences, {sum(len(s) for s in sents)} tokens, {V} distinct words")

# 1. one-hot: every pair of different words has dot product 0
def one_hot(w):
    v = [0] * V
    v[idx[w]] = 1
    return v
dot = lambda a, b: sum(x * y for x, y in zip(a, b))
print("one-hot dot(cat, dog) =", dot(one_hot("cat"), one_hot("dog")), " dot(cat, truck) =", dot(one_hot("cat"), one_hot("truck")))

# 2. co-occurrence counts inside a window of 2 words on each side
W = 2
C = [[0.0] * V for _ in range(V)]
for s in sents:
    for p, w in enumerate(s):
        for q in range(max(0, p - W), min(len(s), p + W + 1)):
            if q != p:
                C[idx[w]][idx[s[q]]] += 1
total = sum(sum(r) for r in C)
row = [sum(r) for r in C]
print(f"total co-occurrence count {total:.0f}; count(cat, the) = {C[idx['cat']][idx['the']]:.0f}, count(cat, chased) = {C[idx['cat']][idx['chased']]:.0f}")

# 3. positive pointwise mutual information
def ppmi(i, j):
    if C[i][j] == 0:
        return 0.0
    pmi = math.log((C[i][j] / total) / ((row[i] / total) * (row[j] / total)))
    return max(0.0, pmi)
P = [[ppmi(i, j) for j in range(V)] for i in range(V)]
i, j = idx["cat"], idx["chased"]
print(f"PPMI(cat, chased) = log(({C[i][j]:.0f}/{total:.0f}) / (({row[i]:.0f}/{total:.0f}) * ({row[j]:.0f}/{total:.0f}))) = {P[i][j]:.3f}")
i, j = idx["cat"], idx["the"]
print(f"PPMI(cat, the)    = {P[i][j]:.3f}  (pmi before clipping: {math.log((C[i][j]/total)/((row[i]/total)*(row[j]/total))):.3f})")

# 4. low-rank factorisation of the symmetric PPMI matrix by power iteration with deflation
def matvec(M, v):
    return [sum(M[r][c] * v[c] for c in range(V)) for r in range(V)]
def top_eigs(M, k, iters=500):
    M = [r[:] for r in M]
    out = []
    for e in range(k):
        v = [math.sin(1.0 + 0.7 * i + 1.3 * e) for i in range(V)]
        for _ in range(iters):
            w = matvec(M, v)
            n = math.sqrt(sum(x * x for x in w))
            v = [x / n for x in w]
        lam = sum(a * b for a, b in zip(v, matvec(M, v)))
        out.append((lam, v))
        for r in range(V):
            for c in range(V):
                M[r][c] -= lam * v[r] * v[c]
    return out
K = 4
eig = top_eigs(P, K)
print("top eigenvalues of the PPMI matrix:", [round(l, 3) for l, _ in eig])
emb = {w: [math.sqrt(abs(l)) * v[idx[w]] for l, v in eig] for w in vocab}

def cos(a, b):
    return dot(a, b) / math.sqrt(dot(a, a) * dot(b, b))
print(f"\ndense vectors with {K} numbers per word:")
for w in ("cat", "dog", "car", "truck"):
    print(f"  {w:<6}", [round(x, 2) for x in emb[w]])
print("\ncosine between dense vectors:")
for a, b in (("cat", "dog"), ("cat", "mouse"), ("car", "truck"), ("cat", "car"), ("dog", "truck"), ("cat", "highway")):
    print(f"  cos({a}, {b}) = {cos(emb[a], emb[b]):.3f}")
print("\nnearest neighbours of cat among all other words:")
rank = sorted((w for w in vocab if w != "cat"), key=lambda w: -cos(emb["cat"], emb[w]))[:4]
print("  ", [(w, round(cos(emb["cat"], emb[w]), 3)) for w in rank])
```

**Output:**

```text
12 sentences, 88 tokens, 30 distinct words
one-hot dot(cat, dog) = 0  dot(cat, truck) = 0
total co-occurrence count 280; count(cat, the) = 6, count(cat, chased) = 1
PPMI(cat, chased) = log((1/280) / ((13/280) * (8/280))) = 0.990
PPMI(cat, the)    = 0.455  (pmi before clipping: 0.455)
top eigenvalues of the PPMI matrix: [7.669, 6.406, 5.492, -5.254]

dense vectors with 4 numbers per word:
  cat    [-0.03, 0.28, 0.64, 0.02]
  dog    [-0.05, 0.41, 0.41, 0.02]
  car    [-0.32, 0.77, -0.47, 0.4]
  truck  [-0.32, 0.77, -0.47, 0.4]

cosine between dense vectors:
  cos(cat, dog) = 0.932
  cos(cat, mouse) = 0.999
  cos(car, truck) = 1.000
  cos(cat, car) = -0.091
  cos(dog, truck) = 0.246
  cos(cat, highway) = 0.008

nearest neighbours of cat among all other words:
   [('purred', 1.0), ('mouse', 0.999), ('sofa', 0.999), ('chased', 0.999)]
```

Read the output against the worked example. The counts are the ones quoted there (280 in total, 6 for cat with "the", 1 for cat with "chased"). The two PPMI lines show the effect of the normalisation: the rare, specific pair scores 0.990 and the frequent, uninformative one 0.455. The three positive eigenvalues and one negative one are the four directions of largest magnitude; using the square root of the magnitude and keeping the eigenvector's own sign is the same as the `U * sqrt(S)` recipe of a singular value decomposition for a symmetric matrix. The cosines: cat and dog 0.932, cat and car -0.091, dog and truck 0.246. The last block shows the first-order effect described above: the words nearest to "cat" are the words that sit next to it.

Two limits to carry forward. The algorithm is *static*: "bank" would get one vector whether the sentence is about a river or a loan. And it is *count-based*: it needs a large corpus before the numbers mean anything. Lesson 01 shows how word2vec reached the same kind of vectors with a small network, and how sentence encoders give each occurrence its own vector.

---

## 5. Practical CLI Workflows: Reading a Real Embedding Model

These ran on this machine on 2026-12-26 with Python 3.13, `numpy` 2.5.5, `sentence-transformers` 6.3.0, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1, using the model `sentence-transformers/all-MiniLM-L6-v2` from the Hugging Face hub (Apache-2.0 licence per its model card). They need those libraries, so they are plain blocks. The first rule of working with an embedding model is to read its folder before running it, because the folder says what the output will be.

### Step 1: what is in the model folder, and what does it say about the vector?

```python
import json, os
from huggingface_hub import snapshot_download
root = snapshot_download("sentence-transformers/all-MiniLM-L6-v2", local_files_only=True)
print("files in the model folder (bytes):")
for dp, _, fs in os.walk(root):
    for f in sorted(fs):
        p = os.path.join(dp, f)
        print(f"  {os.path.relpath(p, root).replace(os.sep, '/'):<34}{os.path.getsize(p):>12,}")
print("\nmodules.json (the pipeline, in order):")
for m in json.load(open(os.path.join(root, "modules.json"))):
    print("  ", m["idx"], m["type"].split(".")[-1], "(folder: %r)" % m["path"])
print("\n1_Pooling/config.json:", {k: v for k, v in json.load(open(os.path.join(root, "1_Pooling/config.json"))).items() if v not in (False,)})
print("sentence_bert_config.json:", json.load(open(os.path.join(root, "sentence_bert_config.json"))))
cfg = json.load(open(os.path.join(root, "config.json")))
print("\nconfig.json, the fields that set the shapes:")
for k in ("architectures", "hidden_size", "num_hidden_layers", "num_attention_heads", "intermediate_size", "vocab_size", "max_position_embeddings"):
    print(f"  {k:<26}{cfg[k]}")
print("\nweights: 22,713,216 parameters x 4 bytes =", f"{22713216 * 4:,}", "bytes (float32); the file on disk has", f"{os.path.getsize(os.path.join(root, 'model.safetensors')):,}")
```

**Output:**

```text
files in the model folder (bytes):
  README.md                               10,502
  config.json                                612
  config_sentence_transformers.json          116
  model.safetensors                   90,868,376
  modules.json                               349
  sentence_bert_config.json                   53
  special_tokens_map.json                    112
  tokenizer.json                         466,247
  tokenizer_config.json                      350
  vocab.txt                              231,508
  1_Pooling/config.json                      190

modules.json (the pipeline, in order):
   0 Transformer (folder: '')
   1 Pooling (folder: '1_Pooling')
   2 Normalize (folder: '2_Normalize')

1_Pooling/config.json: {'word_embedding_dimension': 384, 'pooling_mode_mean_tokens': True}
sentence_bert_config.json: {'max_seq_length': 256, 'do_lower_case': False}

config.json, the fields that set the shapes:
  architectures             ['BertModel']
  hidden_size               384
  num_hidden_layers         6
  num_attention_heads       12
  intermediate_size         1536
  vocab_size                30522
  max_position_embeddings   512

weights: 22,713,216 parameters x 4 bytes = 90,852,864 bytes (float32); the file on disk has 90,868,376
```

Four facts matter. `modules.json` lists three steps in order: a transformer, a pooling step and a normalise step; that is the pipeline of Section 2. `1_Pooling/config.json` says the pooling is the **mean** of the token vectors (the CLS-token, max and sqrt-length options are all false or absent), with 384 numbers per token, so the output is 384 numbers. `sentence_bert_config.json` says inputs longer than 256 tokens are cut: anything after token 256 does not influence the vector, which matters when you embed long documents (Lesson 05 returns to it). And `config.json` gives the network: 6 layers, hidden size 384, a 30,522-entry vocabulary. The weights are 22,713,216 parameters; at 4 bytes each that is 90,852,864 bytes, and the file on disk has 15,512 more, which is the safetensors header that lists the tensors. The model is 91 MB, small enough to run on a laptop CPU.

### Step 2: run the model and look at what comes out

```python
import numpy as np, sentence_transformers, torch, transformers, itertools
print("numpy", np.__version__, "sentence-transformers", sentence_transformers.__version__, "torch", torch.__version__, "transformers", transformers.__version__)
from sentence_transformers import SentenceTransformer
m = SentenceTransformer("all-MiniLM-L6-v2")

sents = [
    "A cat sat on the mat.",
    "A kitten rested on the rug.",
    "The stock market fell sharply today.",
    "Quarterly earnings dropped below forecasts.",
    "Dog bites man.",
    "Man bites dog.",
]
E = m.encode(sents)
print("\nshape", E.shape, "dtype", E.dtype)
print("norms:", np.round(np.linalg.norm(E, axis=1), 6))
print("first 6 numbers of the first vector:", np.round(E[0, :6], 4))

cosm = E @ E.T
print("\ncosine matrix (rows and columns in the order of the sentences):")
for i, row in enumerate(cosm):
    print(f"  {i}: " + " ".join(f"{x:6.3f}" for x in row))

# rotation invariance
rng = np.random.default_rng(0)
Q, _ = np.linalg.qr(rng.normal(size=(384, 384)))
R = E @ Q
print("\nafter a random rotation of all 384 axes:")
print("  max change in any cosine:", float(np.abs(R @ R.T - cosm).max()))
print("  coordinate 42 of sentence 0, before and after:", round(float(E[0, 42]), 4), round(float(R[0, 42]), 4))

# L2 distance and cosine for unit vectors
i, j = 0, 2
d2 = float(((E[i] - E[j]) ** 2).sum())
print(f"\nunit vectors 0 and 2: squared L2 = {d2:.5f}, 2 - 2*cos = {2 - 2 * cosm[i, j]:.5f}")

# bag of word-piece embeddings against the sentence model
tok = m.tokenizer
emb_table = m[0].auto_model.embeddings.word_embeddings.weight.detach().numpy()
print("\ninput embedding table:", emb_table.shape, "(rows = word pieces, columns = numbers per piece)")
def bag(s):
    ids = tok(s, add_special_tokens=False)["input_ids"]
    v = emb_table[ids].mean(axis=0)
    return v / np.linalg.norm(v), tok.convert_ids_to_tokens(ids)
b1, t1 = bag("Dog bites man."); b2, t2 = bag("Man bites dog.")
print("word pieces:", t1, t2)
print(f"cos(bag 'Dog bites man.', bag 'Man bites dog.') = {float(b1 @ b2):.4f}")
print(f"cos(model, same two sentences)                  = {float(cosm[4, 5]):.4f}")

# anisotropy: average cosine between unrelated sentences
pool = [
    "The train to Pune leaves at nine.", "Boil the pasta for ten minutes.", "She won the chess tournament.",
    "The server returned a 502 error.", "Rainfall was above average in June.", "He plays the violin every evening.",
    "The court dismissed the appeal.", "Add two cups of flour and mix.", "The satellite entered a polar orbit.",
    "Our flight was delayed by two hours.", "The patient reported mild headaches.", "Update the database schema first.",
    "The museum opens on Tuesdays.", "Tomatoes grow best in full sun.", "The bank raised interest rates.",
    "Press the red button to restart.", "A heron stood in the shallow river.", "The committee postponed the vote.",
    "He repaired the bicycle chain.", "The recipe needs fresh basil.",
]
P = m.encode(pool)
iu = np.triu_indices(len(pool), 1)
print(f"\n{len(pool)} unrelated sentences, {len(iu[0])} pairs")
print(f"  sentence model:  mean cos = {float((P @ P.T)[iu].mean()):.3f}, min = {float((P @ P.T)[iu].min()):.3f}, max = {float((P @ P.T)[iu].max()):.3f}")
S = P @ P.T
a, b = max(zip(*iu), key=lambda ij: S[ij])
print(f"  highest sentence-model pair ({S[a, b]:.3f}): {pool[a]!r} and {pool[b]!r}")
B = np.stack([bag(s)[0] for s in pool])
print(f"  bag of pieces:   mean cos = {float((B @ B.T)[iu].mean()):.3f}, min = {float((B @ B.T)[iu].min()):.3f}, max = {float((B @ B.T)[iu].max()):.3f}")

# storage
print("\nstorage for 1,000,000 vectors (vectors only, no index):")
for d in (384, 768, 1536, 3072):
    print(f"  d={d:<5} float32 {1_000_000 * d * 4 / 2**30:6.2f} GiB   float16 {1_000_000 * d * 2 / 2**30:6.2f} GiB   int8 {1_000_000 * d / 2**30:6.2f} GiB")
```

**Output:**

```text
numpy 2.5.5 sentence-transformers 6.3.0 torch 2.16.0+cpu transformers 5.27.1

shape (6, 384) dtype float32
norms: [1. 1. 1. 1. 1. 1.]
first 6 numbers of the first vector: [ 0.1208 -0.0235 -0.0367  0.0565 -0.066   0.0289]

cosine matrix (rows and columns in the order of the sentences):
  0:  1.000  0.619  0.077 -0.017  0.179  0.160
  1:  0.619  1.000  0.073  0.009  0.104  0.079
  2:  0.077  0.073  1.000  0.393  0.046  0.054
  3: -0.017  0.009  0.393  1.000  0.013 -0.005
  4:  0.179  0.104  0.046  0.013  1.000  0.881
  5:  0.160  0.079  0.054 -0.005  0.881  1.000

after a random rotation of all 384 axes:
  max change in any cosine: 2.5524425684153584e-07
  coordinate 42 of sentence 0, before and after: -0.0067 -0.1622

unit vectors 0 and 2: squared L2 = 1.84516, 2 - 2*cos = 1.84516

input embedding table: (30522, 384) (rows = word pieces, columns = numbers per piece)
word pieces: ['dog', 'bites', 'man', '.'] ['man', 'bites', 'dog', '.']
cos(bag 'Dog bites man.', bag 'Man bites dog.') = 1.0000
cos(model, same two sentences)                  = 0.8812

20 unrelated sentences, 190 pairs
  sentence model:  mean cos = 0.067, min = -0.148, max = 0.483
  highest sentence-model pair (0.483): 'Boil the pasta for ten minutes.' and 'Add two cups of flour and mix.'
  bag of pieces:   mean cos = 0.398, min = 0.173, max = 0.582

storage for 1,000,000 vectors (vectors only, no index):
  d=384   float32   1.43 GiB   float16   0.72 GiB   int8   0.36 GiB
  d=768   float32   2.86 GiB   float16   1.43 GiB   int8   0.72 GiB
  d=1536  float32   5.72 GiB   float16   2.86 GiB   int8   1.43 GiB
  d=3072  float32  11.44 GiB   float16   5.72 GiB   int8   2.86 GiB
```

Everything in this block is a measured fact about one model, and five of them are the content of this lesson.

**Shape and norm.** Six sentences give a `(6, 384)` array of `float32`, and every row has norm 1.000000. The model itself ends in a normalise step, so this is guaranteed here. It is not guaranteed for every model: some return vectors of varying length and expect the caller or the database to deal with it (Lesson 03 measures what that does to a ranking).

**The cosines.** "A cat sat on the mat." and "A kitten rested on the rug." score 0.619, though they share only function words. "The stock market fell sharply today." and "Quarterly earnings dropped below forecasts." score 0.393, a related pair at a lower number than the cat pair. Cat against stock market is 0.077 and -0.017 against earnings. So the sign and rough size of the cosine is informative and the *absolute value* is not: a score of 0.393 is a related pair here, while the sentence-model mean for pairs I judged unrelated was 0.067. Do not set a threshold from one example.

**A coordinate has no meaning.** The code multiplies all six vectors by a random orthogonal matrix (a rotation of the 384 axes, with a fixed seed). The largest change in any cosine is 2.55e-07, float32 rounding, so the geometry is unchanged, while coordinate 42 of the first sentence changes from -0.0067 to -0.1622. A rotated copy of the model would be just as good, but "dimension 42" would then be a different quantity. Features in an embedding live in directions spread over many coordinates; a filter such as `vector[42] > 0.5` tests an accident of one training run.

**Unit vectors turn L2 distance into cosine.** For vectors of length 1, the squared Euclidean distance between sentences 0 and 2 is 1.84516 and $2 - 2\cos$ is 1.84516. This is why an index built on L2 and an index built on cosine rank unit vectors identically: $\lVert u - v\rVert^2 = \lVert u\rVert^2 + \lVert v\rVert^2 - 2\,u\cdot v = 2 - 2\cos$.

**Averaging word vectors loses order, and the model keeps some.** The model's input table has 30,522 rows (one per word piece) of 384 numbers. The cosine between the averaged piece vectors for "Dog bites man." and "Man bites dog." is 1.0000: the same bag of pieces, the same average, no way to see who bit whom. The full model gives these two sentences 0.8812. That number is lower than 1 but still high: the model does react to word order, weakly. If your application depends on who did what to whom, an embedding alone will not separate such pairs reliably, and a reranker that reads both texts together (covered in the RAG track) is the usual next stage.

**Anisotropy.** For 20 sentences I wrote on unrelated topics (190 pairs), the mean cosine under the sentence model is 0.067 with a range from -0.148 to 0.483. The highest pair is 'Boil the pasta for ten minutes.' and 'Add two cups of flour and mix.', which are both cooking instructions, so my "unrelated" set was not entirely unrelated, which is itself a fair warning about how fuzzy "related" is. Under the average of the raw input piece vectors the same pairs have a mean cosine of 0.398 and a *minimum* of 0.173: the average vectors all lie in a narrow cone, so even unrelated texts look similar. That is the effect Ethayarajh (2019) reported for the contextual representations of BERT, ELMo and GPT-2 in every layer he examined and called anisotropy: representations are not spread evenly over the space. A contrastively trained sentence model spreads them out much more, which is part of what the training is for.

### Step 3: reproduce the pipeline without the library

```python
import torch, numpy as np
from transformers import AutoTokenizer, AutoModel
from sentence_transformers import SentenceTransformer

name = "sentence-transformers/all-MiniLM-L6-v2"
tok = AutoTokenizer.from_pretrained(name)
model = AutoModel.from_pretrained(name).eval()
print("parameters:", sum(p.numel() for p in model.parameters()))
texts = ["A cat sat on the mat.", "Dog bites man."]
enc = tok(texts, padding=True, return_tensors="pt")
print("input_ids shape:", tuple(enc["input_ids"].shape), " tokens of text 0:", tok.convert_ids_to_tokens(enc["input_ids"][0]))
print("attention_mask:", enc["attention_mask"].tolist())
with torch.no_grad():
    h = model(**enc).last_hidden_state
print("last_hidden_state shape:", tuple(h.shape), "(batch, tokens, 384): one vector per token")
mask = enc["attention_mask"].unsqueeze(-1).float()
pooled = (h * mask).sum(1) / mask.sum(1)
print("mean pooled shape:", tuple(pooled.shape), "norms before normalising:", [round(x, 3) for x in pooled.norm(dim=1).tolist()])
unit = torch.nn.functional.normalize(pooled, dim=1)
ref = SentenceTransformer("all-MiniLM-L6-v2").encode(texts)
print("largest difference from SentenceTransformer.encode:", float(np.abs(unit.numpy() - ref).max()))
cls = torch.nn.functional.normalize(h[:, 0], dim=1)
print("cos between CLS-token vector and the pooled vector, text 0:", round(float(cls[0] @ unit[0]), 3))
```

**Output:**

```text
parameters: 22713216
input_ids shape: (2, 9)  tokens of text 0: ['[CLS]', 'a', 'cat', 'sat', 'on', 'the', 'mat', '.', '[SEP]']
attention_mask: [[1, 1, 1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1, 0, 0, 0]]
last_hidden_state shape: (2, 9, 384) (batch, tokens, 384): one vector per token
mean pooled shape: (2, 384) norms before normalising: [5.98, 6.096]
largest difference from SentenceTransformer.encode: 0.0
cos between CLS-token vector and the pooled vector, text 0: 0.659
```

The tokenizer adds `[CLS]` and `[SEP]` around the 7 word pieces of the first sentence, giving 9 tokens; the second sentence (shorter) is padded and its padding positions get mask 0. The transformer returns one 384-number vector per token (`(2, 9, 384)`). Mean pooling averages only over positions the mask marks, giving two vectors with norms of 5.98 and 6.096 before normalisation; dividing by those lengths gives unit vectors that differ from `SentenceTransformer.encode` by 0.0 at the largest. So the whole "sentence embedding" is those four lines of code, and a model that ignores the mask (averaging padded positions too) would give different vectors depending on what else is in the batch. The vector of the `[CLS]` token alone is a different vector: its cosine with the pooled one is only 0.659, which is why you must pool the way the model was trained to be pooled.

---

## 6. Going Deeper: What an Embedding Is Optimised For

**Counting and neural methods are close relatives.** Mikolov et al. (2013) trained small networks (continuous bag of words and skip-gram) to predict a word from its neighbours or the neighbours from a word, and reported word vectors learned from a 1.6 billion word set in under a day, with good scores on a test of syntactic and semantic word relations. Levy and Goldberg (2014) then showed that skip-gram with negative sampling is implicitly factorising a word-context matrix whose cells are the PMI of the pair shifted by a constant, and that a sparse shifted positive PMI matrix alone does well on word similarity tasks. So the program of Section 4 is not a toy of a different species; it is the same family at a tiny scale, with the factorisation done exactly instead of by stochastic gradient descent.

**A sentence model is trained on pairs.** Counting gives one vector per word. To get one vector per sentence, Reimers and Gurevych (2019) fine-tuned BERT in a siamese setup so that sentences can be compared by cosine. Their motivation was cost: finding the most similar pair among 10,000 sentences takes about 50 million BERT forward passes (about 65 hours in their account) when both sentences must be fed through the network together, but about 5 seconds when each sentence is embedded once and the vectors are compared. The model used in this lesson follows that recipe with a contrastive loss on over a billion sentence pairs from many sources (Reddit comments, S2ORC citation pairs, WikiAnswers duplicates, and others, listed in its model card). It was fine-tuned with training sequences limited to 128 tokens, which is one reason the 256-token inference limit is not a promise of quality out to 256.

**What an embedding is optimised for is what it is good at.** A model trained to put question and answer passages close is good at question-to-passage search. One trained on duplicate-question pairs is good at duplicate detection. "Similar" has no single meaning, so the same two sentences can be close under one model and far under another, and a number from one model means nothing in another's space. Two different models' vectors, even of equal length, are not comparable at all: there is no shared coordinate system.

**Dimension is a budget, not a quality.** The 384 in this lesson is the hidden size of a small model; larger models use 768, 1,024 or more numbers per vector. The storage block shows what that costs: a million vectors of 384 numbers take 1.43 GiB as float32, 0.72 GiB as float16 and 0.36 GiB as int8, and 3,072 numbers per vector take 11.44 GiB at float32. Those are the vectors only. An approximate-search index adds its own overhead, and Lesson 04 shows why more dimensions neither guarantee better ranking nor make distances easier to use.

**What this lesson did not check.** The numbers above come from one model and from sentences I chose. They show the mechanism, not a ranking of models, and not how well the model performs on your data; a retrieval test with your own queries and judged answers is the only way to know that.

---

## 7. Hands-On Lab: Build, Measure, Break

**Goal.** By the end you will have changed a toy embedding and seen the cosines move, rotated a real model's vectors without changing a ranking, and found a case where the model confuses two sentences with opposite meaning.

**Setup.** Step 1 is standard-library Python (Run button). Steps 2 to 4 need `sentence-transformers` and `numpy` in a virtual environment; the first call downloads about 91 MB.

```bash
uv venv venv-emb
uv pip install --python venv-emb sentence-transformers numpy
```

### Step 1: change the corpus

Run the program of Section 4. Delete the two sentences `"we fed the cat in the house"` and `"we fed the dog in the house"` (and nothing else), re-run, and write down `cos(cat, dog)` from the first run (0.932) next to the new value.

### Change one thing and predict

With those two sentences removed, **predict** whether `cos(cat, dog)` goes up, down, or stays the same, and say why before you run it.

<details>
<summary>Answer</summary>

It goes down. The deleted sentences were two of the places where "cat" and "dog" share the same neighbours ("fed", "in", "house"), so removing them removes evidence that the two words are interchangeable. Run on this machine, the corpus shrinks to 10 sentences, 74 tokens and 28 distinct words, and `cos(cat, dog)` falls from 0.932 to 0.876, while `cos(dog, truck)` rises from 0.246 to 0.358, a reminder that with so little data every number moves when any sentence does. In the first 6-sentence version of this toy (the corpus without its last six sentences), cat and dog had a cosine of only 0.066, the same effect taken further: similarity in a count-based embedding is built entirely from shared contexts, and fewer shared contexts leave less to compress. If you change anything else your numbers will differ from mine, but the direction of the cat-dog change should not.
</details>

### Step 2: your own cosine table

Embed six sentences of your own, three about one topic and three about another, with `all-MiniLM-L6-v2`, and print the 6 by 6 matrix. Do the three same-topic sentences have higher scores with each other than with the others? Report the lowest same-topic score and the highest cross-topic score. If the second is larger than the first, you have a pair where cosine ranks a wrong answer above a right one.

### Step 3: rotation

Run the rotation check from Section 5 with a different seed and confirm the largest cosine change is still of the order 1e-7. Then replace the rotation with a *non-orthogonal* matrix (for instance `rng.normal(size=(384, 384))` without the QR step) and print the largest change. What does that tell you about which transformations of an embedding space are safe?

### Step 4: opposite meanings

Embed "The treatment reduced the risk." and "The treatment increased the risk." and print their cosine. Then do the same for "I love this phone." and "I hate this phone.". Record both numbers and compare them with the 0.881 of "Dog bites man." and "Man bites dog.".

Steps 3 and 4 as one program, with the output of my run (the cosine of "Dog bites man." and "Man bites dog." is repeated to give you a fixed point):

```python
from sentence_transformers import SentenceTransformer
import numpy as np
m = SentenceTransformer("all-MiniLM-L6-v2")
for a, b in (("The treatment reduced the risk.", "The treatment increased the risk."), ("I love this phone.", "I hate this phone."), ("Dog bites man.", "Man bites dog.")):
    e = m.encode([a, b]); print(round(float(e[0] @ e[1]), 3), a, "|", b)
rng = np.random.default_rng(0)
E = m.encode(["A cat sat on the mat.", "A kitten rested on the rug.", "The stock market fell sharply today."])
c = E @ E.T
M = rng.normal(size=(384, 384)); F = E @ M
Fn = F / np.linalg.norm(F, axis=1, keepdims=True)
print("random non-orthogonal matrix, max change in cosine of normalised result:", float(np.abs(Fn @ Fn.T - c).max()))
```

**Output:**

```text
0.881 The treatment reduced the risk. | The treatment increased the risk.
0.811 I love this phone. | I hate this phone.
0.881 Dog bites man. | Man bites dog.
random non-orthogonal matrix, max change in cosine of normalised result: 0.021398414373965488
```

### Stretch

Take 50 sentences from any text you have, embed them, and compute the mean cosine over all 1,225 pairs. Then lowercase them, strip punctuation and embed again. How much does the mean move, and what would you conclude about preprocessing before embedding? No solution is given.

### What you should have noticed

The geometry of an embedding is in the angles between vectors and not in its coordinates. Cosines are meaningful as comparisons within one model and one corpus, and misleading as absolute numbers. Opposite meanings can be close, because the training objective rewards "about the same thing", and negation or role reversal can change the vector very little. In the run for this lesson, "The treatment reduced the risk." against "The treatment increased the risk." scored 0.881 and "I love this phone." against "I hate this phone." scored 0.811, close to the 0.881 of "Dog bites man." and "Man bites dog.". A non-orthogonal random matrix, tried in step 3, moved a cosine by up to 0.0214 after renormalising, against 2.55e-07 for the rotation: only rotations (and reflections) leave the geometry alone.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The score threshold that worked in testing does not work in production.</b></summary>

**Situation.** In testing, "show results with cosine above 0.5" gave good answers. On the production corpus the same threshold returns almost nothing for some queries and a long list for others.

**Question.** What do you check?

**Answer.** Plot the distribution of scores on real queries before choosing any threshold. Cosines are not calibrated: the sentence model above gave 0.393 for a related pair and up to 0.483 for two cooking sentences, so no value is a universal "related" line, and the distribution moves with the corpus, the query length and the model. Use rank (top-k) when you can, and a threshold only after measuring it on labelled queries from the target data. A pass is a threshold that holds precision on a held-out query set; a fail is one chosen from three examples.
</details>

<details>
<summary><b>Checkpoint 2: Results look random after changing the embedding model.</b></summary>

**Situation.** The team switches from one embedding model to another, but re-embeds only the new documents. Searches now return odd results and no error.

**Question.** What is wrong and how do you check?

**Answer.** The two models have different coordinate systems, so a query vector from the new model compared with stored vectors from the old one is a comparison between unrelated spaces. If the dimensions match, nothing even raises an error. Store the model name and version with every vector (or in the index metadata), and fail loudly when the query's model differs. The check: embed 20 documents with both models and compare the cosines between their vectors; they will look like noise, not like a rotation. The fix is a full re-embedding.
</details>

<details>
<summary><b>Checkpoint 3: Long documents are retrieved by their first page only.</b></summary>

**Situation.** Searching for a fact that appears on page 9 of a document never finds that document, though a search for page 1 content does.

**Question.** What do you check first?

**Answer.** The model's maximum sequence length. This model's `sentence_bert_config.json` says 256 tokens: the text after token 256 is cut before the network sees it, so it cannot change the vector. Print `model.max_seq_length`, tokenize a real document and count its tokens, and compare. The remedy is to split documents into chunks that fit (Lessons 06 to 08), embed each chunk, and keep the document id as metadata.
</details>

---

## Key takeaways

- **What is an embedding?** A fixed-length vector of real numbers (384 for the model used here) that a trained model produces for a text, so that texts it treats as alike get vectors that point alike.
- **Why not one-hot?** Because every pair of different words has dot product 0 in a one-hot encoding (the program prints `dot(cat, dog) = 0`), so it cannot express "like"; dense vectors can.
- **Where does the geometry come from?** From the distributional hypothesis: count which words share contexts, convert counts to PPMI (0.990 for the rare pair cat and chased, 0.455 for the common cat and the), and compress the table into a few numbers per word.
- **Does a single coordinate mean something?** No: a random rotation of all 384 axes changed no cosine by more than 2.55e-07 while moving coordinate 42 from -0.0067 to -0.1622, so features live in directions, not in axes.
- **Why is the vector length usually 1?** The model's last step normalises it, and for unit vectors the squared L2 distance is exactly 2 minus 2 times the cosine (1.84516 for both in the run), so L2, inner product and cosine rank them the same way.
- **Is averaging word vectors a sentence embedding?** No: "Dog bites man." and "Man bites dog." have cosine 1.0000 as averages of word-piece vectors and 0.8812 from the model, which reacts to order only weakly.
- **Can I trust a cosine as an absolute number?** No: the same model gave 0.393 for a related pair and up to 0.483 for two cooking sentences chosen as unrelated, and the mean over 190 mixed pairs was 0.067, so choose thresholds by measuring.
- **What does it cost to store?** A million 384-number float32 vectors take 1.43 GiB, float16 0.72 GiB and int8 0.36 GiB, before any index overhead.

## Glossary: terms in one line

- **embedding**: a fixed-length vector of real numbers that represents a text (or an image, an item) in a space where closeness means similarity.
- **one-hot vector**: a vector with a single 1 whose position is the identity of the word, so all different words are orthogonal.
- **distributional hypothesis**: the idea that words used in similar contexts have similar meanings.
- **PPMI**: positive pointwise mutual information, the log of how much more often two words co-occur than chance, with negative values set to 0.
- **pooling**: combining one vector per token into one vector per text, here by taking the mean over the real tokens.
- **L2 normalisation**: dividing a vector by its length so that its norm is 1.
- **cosine similarity**: the dot product of two vectors divided by the product of their lengths, equal to the plain dot product for unit vectors.
- **anisotropy**: the tendency of representations to occupy a narrow cone of the space, which makes unrelated items look similar.

---

## Further Reading & Sources

All of these were opened for this lesson (on 2026-12-26).

- [Efficient Estimation of Word Representations in Vector Space (Mikolov, Chen, Corrado and Dean, 2013)](https://arxiv.org/abs/1301.3781) - the abstract's claim about learning vectors from a 1.6 billion word set in less than a day.
- [Neural Word Embedding as Implicit Matrix Factorization (Levy and Goldberg, NIPS 2014)](https://proceedings.neurips.cc/paper/2014/hash/b78666971ceae55a8e87efb7cbfd9ad4-Abstract.html) - skip-gram with negative sampling as a factorisation of a shifted PMI matrix.
- [Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks (Reimers and Gurevych, 2019)](https://arxiv.org/abs/1908.10084) - the 65 hours against 5 seconds comparison and the siamese training.
- [How Contextual are Contextualized Word Representations? (Ethayarajh, 2019)](https://arxiv.org/abs/1909.00512) - the anisotropy finding for BERT, ELMo and GPT-2.
- [sentence-transformers/all-MiniLM-L6-v2 model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) - the model used here, its training data, 128-token training length and 384-number output.

---

## Next

Continue to **[01-from-word2vec-to-sentence-embeddings](../01-from-word2vec-to-sentence-embeddings/README.md)** to see how static word vectors were trained with a small network, why they fail on "bank", and how contextual and sentence encoders fixed it.
