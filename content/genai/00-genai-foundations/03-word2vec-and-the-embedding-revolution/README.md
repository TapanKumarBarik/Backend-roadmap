# Word2Vec and the Embedding Revolution

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Vector Embeddings:**
> **Words used in similar contexts get similar vectors, and "similar" is measured by the angle between vectors, not by their length.** One-hot vectors make every pair of different words equally far apart, so a model reading them knows nothing about meaning. Word2Vec learns a short dense vector per word from nothing but which words occur near which, and the result is a space where neighbours tend to be related words. It is a strong statistical regularity, not a dictionary of meaning: the relations it shows depend on the training text, the size of the data and the way you query it.

---

## 1. Visual Mental Models: From Sparse Orthogonality to Dense Vectors

Before learned embeddings, a common way to feed words to a model was a **one-hot vector**: one position per vocabulary word, a 1 at the word's own position and 0 everywhere else. With a vocabulary of $|\mathcal{V}|$ words each vector has $|\mathcal{V}|$ entries and exactly one 1. Any two different words have dot product zero:

$$\mathbf{v}_{\text{cat}} \cdot \mathbf{v}_{\text{dog}} = 0, \qquad \mathbf{v}_{\text{cat}} \cdot \mathbf{v}_{\text{car}} = 0$$

So a model that reads one-hot vectors cannot tell, from the vectors alone, that "cat" and "dog" are more alike than "cat" and "car". Section 5 prints this: the one-hot cosine between *any* two different words is 0.0.

**Step 1: One-hot encoding (one dimension per word)**

```mermaid
flowchart TD
    OH["cat = 1,0,0,0 ... | dog = 0,1,0,0 ... | car = 0,0,1,0 ..."] --> OH_Dot["Every pair of different words has dot product 0: equally far apart"]
```

**Step 2: Dense learned vectors (a few hundred dimensions)**

```mermaid
flowchart TD
    DV["cat, dog and car each get a short vector of real numbers, learned from text"] --> D_Dot["cosine(cat, dog) can differ from cosine(cat, car): Section 5 measures it"]
```

### The Distributional Hypothesis

Word2Vec rests on an old idea in linguistics: words that occur in similar contexts have similar meanings. [Levy and Goldberg](https://papers.nips.cc/paper_files/paper/2014/file/b78666971ceae55a8e87efb7cbfd9ad4-Paper.pdf) trace it to Zellig Harris ("Distributional structure", *Word*, 1954), and it is often summed up in J. R. Firth's line:

> *"You shall know a word by the company it keeps."*

(Firth, *Studies in Linguistic Analysis*, 1957; the quote and citation are as given on [Firth's Wikipedia page](https://en.wikipedia.org/wiki/John_Rupert_Firth): I did not open the 1957 book.) Words that appear among *"vet"*, *"leash"* and *"fur"* are likely to be animals; a model that learns from those co-occurrences can place them near each other without ever being told what an animal is.

---

## 2. Word2Vec's Two Architectures: CBOW and Skip-Gram

Mikolov, Chen, Corrado and Dean described both in "[Efficient Estimation of Word Representations in Vector Space](https://arxiv.org/abs/1301.3781)" (arXiv, January 2013), and a second paper, "[Distributed Representations of Words and Phrases and their Compositionality](https://arxiv.org/abs/1310.4546)" (Mikolov, Sutskever, Chen, Corrado, Dean; October 2013), added subsampling of frequent words and negative sampling.

**Step 1: Continuous bag of words (CBOW)**

```mermaid
flowchart TD
    C_In["Context words around the position"] --> C_Hidden["Average the context vectors (word order is ignored)"]
    C_Hidden --> C_Out["Predict the word in the middle"]
```

**Step 2: Skip-gram**

```mermaid
flowchart TD
    S_In["The word in the middle"] --> S_Hidden["Look up its vector"]
    S_Hidden --> S_Out["Predict words within a window around it"]
```

| Dimension | CBOW | Skip-gram |
| :--- | :--- | :--- |
| **Task** | Predict the current word from the context: in the paper, four words before and four after, their vectors averaged, so order does not matter | Predict the context words from the current word, within a window (the paper samples nearby words more often than distant ones) |
| **Training cost** | Lower: one prediction per position. The paper trained its CBOW model in about one day and its skip-gram model in about three, on the same 783M-word data (Table 5) | Higher: one prediction per context word. The project page calls it "slower, better for infrequent words" |
| **Accuracy in the paper** (300 dimensions, 783M words, [Table 4](https://arxiv.org/abs/1301.3781)) | Semantic 15.5%, syntactic 53.1% | Semantic 50.0%, syntactic 55.9% |
(The paper's Table 3, with identical data and 640 dimensions, had CBOW ahead on syntactic questions, 64% against 59%, so "CBOW wins on syntax" is not a general rule.) The word2vec project page adds that "the hyper-parameter choice is crucial for performance".

---

## 3. Vector Arithmetic: What It Shows and What It Does Not

Mikolov and colleagues found that offsets between word vectors often line up with relations between words. The first paper reports that `vector("King") - vector("Man") + vector("Woman")` results in a vector closest to `Queen` (the result was first shown in [Mikolov, Yih and Zweig, NAACL 2013](https://aclanthology.org/N13-1090/)), and the second shows `vec("Madrid") - vec("Spain") + vec("France")` closer to `vec("Paris")` than to any other word.

```
          King  ●────────────────►  ?  (the answer is the vector nearest to King - Man + Woman)
                │
      - Man     │
                ▼
          Man   ●────────────────►  Woman
```

Three cautions:

1. **The query words are left out of the answer.** word2vec's and gensim's analogy search do not allow the three input words as answers, and [Nissim, van Noord and van der Goot (2020)](https://arxiv.org/abs/1905.09866) show that without that rule the answer is often one of the inputs (`man is to king as woman is to king`).2. **It needs enough data.** The project page says the regularities need "large data set, with sufficient vector dimensionality".3. **It fails on some relations.** Even a good model gets some relation types wrong; the relations in the original test set include verb tenses and plurals as well as capitals.
---

## 4. Worked Example: The Dot Product That Rewarded Length

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup is invented to show a mechanism. It names no company, case, date or money amount, and the vectors are made-up two-dimensional numbers chosen for the arithmetic. 
**Setup.** A search system scores each document by the dot product of the query vector and the document vector, and returns the top scores. One document is short and exactly on topic; two are long. The vectors:

```python
import math

query = (1.0, 0.0)                 # what the user asked about, length 1


def polar(length, degrees):
    a = math.radians(degrees)
    return (length * math.cos(a), length * math.sin(a))


docs = {
    "short, on topic (angle 8 degrees, length 1.0)": polar(1.0, 8),
    "long, mostly off topic (angle 60 degrees, length 20.0)": polar(20.0, 60),
    "long, on topic (angle 5 degrees, length 20.0)": polar(20.0, 5),
}


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def norm(a):
    return math.sqrt(dot(a, a))


print(f"{'document':56} {'length':>6} {'dot':>7} {'cosine':>7}")
for name, d in docs.items():
    print(f"{name:56} {norm(d):6.1f} {dot(query, d):7.2f} {dot(query, d) / (norm(query) * norm(d)):7.3f}")

print()
print("ranked by raw dot product :", [n.split(' (')[0] for n, d in sorted(docs.items(), key=lambda kv: -dot(query, kv[1]))])
print("ranked by cosine          :", [n.split(' (')[0] for n, d in sorted(docs.items(), key=lambda kv: -dot(query, kv[1]) / norm(kv[1]))])

unit = lambda v: tuple(x / norm(v) for x in v)
print()
print("after scaling every vector to length 1, dot product equals cosine:",
      all(abs(dot(unit(query), unit(d)) - dot(query, d) / (norm(query) * norm(d))) < 1e-12 for d in docs.values()))
```

**Output:**

```text
document                                                 length     dot  cosine
short, on topic (angle 8 degrees, length 1.0)               1.0    0.99   0.990
long, mostly off topic (angle 60 degrees, length 20.0)     20.0   10.00   0.500
long, on topic (angle 5 degrees, length 20.0)              20.0   19.92   0.996

ranked by raw dot product : ['long, on topic', 'long, mostly off topic', 'short, on topic']
ranked by cosine          : ['long, on topic', 'short, on topic', 'long, mostly off topic']

after scaling every vector to length 1, dot product equals cosine: True
```

**Why it happens.** The dot product is $\mathbf{u} \cdot \mathbf{v} = \lVert\mathbf{u}\rVert \, \lVert\mathbf{v}\rVert \cos\theta$, so it rewards length as much as direction. The long document that is mostly off topic (cosine 0.5) scores 10.00 and beats the short document that is on topic (cosine 0.990, dot 0.99) by a factor of ten; the long on-topic document scores highest of all. Ranking by cosine, $\cos\theta = \dfrac{\mathbf{u} \cdot \mathbf{v}}{\lVert\mathbf{u}\rVert \lVert\mathbf{v}\rVert}$, ranks the two on-topic documents first and the off-topic one last. The last line of the output shows the fix at ingestion: scale every vector to length 1 and the dot product *is* the cosine.

**When it matters in practice.** Whether lengths differ this much depends on how the vectors are made: a document vector built as the *sum* of its word vectors grows with the document, a *mean* does not , and some embedding models return vectors already scaled to length 1, in which case dot product and cosine agree. Check your model's documentation before choosing the metric.

---

## 5. Runnable Python Example: Skip-Gram With Negative Sampling, From Scratch

The program below is a complete, tiny word2vec in the standard library, so it has a Run button. It trains skip-gram with negative sampling on 240 made-up sentences about animals on a farm and vehicles on a road, and then measures whether words of the same group ended up closer than words of different groups.

For every pair (centre word, real context word) it does three things, the recipe of the second Mikolov paper: draw $k$ noise words from the unigram distribution raised to the 3/4 power, push the centre vector toward the real context vector, and push it away from the noise vectors, using a logistic (sigmoid) score instead of a softmax over the whole vocabulary.

### Python (`tiny_word2vec.py`)

```python
import math
import random

ANIMALS = ["cat", "dog", "horse", "cow"]
VEHICLES = ["car", "bus", "truck", "train"]
TEMPLATES = [
    ("the {} slept on the farm", ANIMALS),
    ("the {} ate the grass near the barn", ANIMALS),
    ("a {} ran across the field", ANIMALS),
    ("the {} drove down the road", VEHICLES),
    ("the {} stopped at the station", VEHICLES),
    ("a {} was parked near the road", VEHICLES),
]

rng = random.Random(0)
sentences = []
for _ in range(240):
    template, group = rng.choice(TEMPLATES)
    sentences.append(template.format(rng.choice(group)).split())
vocab = sorted({w for s in sentences for w in s})
index = {w: i for i, w in enumerate(vocab)}
freq = {w: sum(s.count(w) for s in sentences) for w in vocab}
noise_weights = [freq[w] ** 0.75 for w in vocab]          # unigram distribution to the power 3/4

DIM, WINDOW, NEG, LR, EPOCHS = 6, 2, 3, 0.05, 5
U = [[rng.uniform(-0.5, 0.5) / DIM for _ in range(DIM)] for _ in vocab]   # word vectors (the ones we keep)
V = [[0.0] * DIM for _ in vocab]                                           # context vectors


def sigmoid(x):
    return 1 / (1 + math.exp(-x))


def cosine(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    return dot / math.sqrt(sum(x * x for x in a) * sum(y * y for y in b))


def report(title):
    within_a = [cosine(U[index[a]], U[index[b]]) for i, a in enumerate(ANIMALS) for b in ANIMALS[i + 1:]]
    within_v = [cosine(U[index[a]], U[index[b]]) for i, a in enumerate(VEHICLES) for b in VEHICLES[i + 1:]]
    across = [cosine(U[index[a]], U[index[v]]) for a in ANIMALS for v in VEHICLES]
    mean = lambda xs: sum(xs) / len(xs)
    print(f"{title:15} animal-animal {mean(within_a):+.2f}   vehicle-vehicle {mean(within_v):+.2f}   animal-vehicle {mean(across):+.2f}")


report("before training")
for _ in range(EPOCHS):
    for s in sentences:
        for i, word in enumerate(s):
            c = index[word]
            for j in range(max(0, i - WINDOW), min(len(s), i + WINDOW + 1)):
                if j == i:
                    continue
                targets = [(index[s[j]], 1)] + [(n, 0) for n in rng.choices(range(len(vocab)), weights=noise_weights, k=NEG)]
                grad = [0.0] * DIM
                for t, label in targets:
                    g = LR * (label - sigmoid(sum(U[c][d] * V[t][d] for d in range(DIM))))
                    for d in range(DIM):
                        grad[d] += g * V[t][d]
                        V[t][d] += g * U[c][d]
                for d in range(DIM):
                    U[c][d] += grad[d]
report("after training")

print()
one_hot = lambda w: [1.0 if i == index[w] else 0.0 for i in range(len(vocab))]
print(f"one-hot cosine(cat, dog) = {cosine(one_hot('cat'), one_hot('dog')):.1f}, cosine(cat, car) = {cosine(one_hot('cat'), one_hot('car')):.1f}: every pair of different words is the same distance apart")
for w in ("cat", "car"):
    near = sorted((cosine(U[index[w]], U[index[o]]), o) for o in vocab if o != w)[-3:][::-1]
    print(f"nearest to {w!r}:", ", ".join(f"{o} {c:.2f}" for c, o in near))
```

**Output:**

```text
before training animal-animal -0.02   vehicle-vehicle -0.31   animal-vehicle +0.00
after training  animal-animal +0.98   vehicle-vehicle +0.98   animal-vehicle +0.11

one-hot cosine(cat, dog) = 0.0, cosine(cat, car) = 0.0: every pair of different words is the same distance apart
nearest to 'cat': dog 0.99, cow 0.99, horse 0.98
nearest to 'car': truck 0.99, train 0.98, bus 0.96
```

Before training, the six-dimensional vectors are random: the average cosine between two animals is $-0.02$ and between two vehicles $-0.31$. After five passes the animals are at $+0.98$ with each other and the vehicles at $+0.98$, while an animal and a vehicle are at only $+0.11$. The nearest neighbours of `cat` are `dog`, `cow` and `horse`, and those of `car` are `truck`, `train` and `bus`. The program was never told which words are animals: the sentences about animals share contexts (`slept on the farm`, `ran across the field`), and so do the sentences about vehicles. The corpus is a toy, built so the effect is easy to see.

---

## 6. Practical Workflows: Train and Query Word2Vec With gensim

The standard way to try Word2Vec is the open-source `gensim` library (this lesson used gensim 4.4.0). The program trains skip-gram and CBOW on `text8`, the first 100 million bytes of a cleaned English Wikipedia dump from March 2006 (17,005,207 words by my count; [description](https://mattmahoney.net/dc/textdata.html), [download](https://mattmahoney.net/dc/text8.zip)). It needs `pip install gensim` and has no Run button.

```python
from gensim.models import Word2Vec

words = open("text8").read().split()
sentences = [words[i:i + 1000] for i in range(0, len(words), 1000)]    # text8 has no sentence breaks
for name, sg in [("skipgram", 1), ("cbow", 0)]:
    model = Word2Vec(sentences, vector_size=100, window=5, min_count=5, sg=sg,
                     negative=5, epochs=5, workers=1, seed=1)
    model.save(f"{name}.model")
    print(name, "vocabulary", len(model.wv))
```

On the machine used for this lesson (one worker thread) skip-gram took 329 seconds and CBOW 116 seconds, with 71,290 words kept (`min_count=5`) out of 253,854 distinct ones. Your times will differ, and with several threads the vectors will differ slightly from run to run. Then look at neighbours:

```python
from gensim.models import Word2Vec

for name in ("skipgram", "cbow"):
    wv = Word2Vec.load(f"{name}.model").wv
    print(f"== {name}: {len(wv)} words, {wv.vector_size} dimensions")
    for word in ("cat", "paris", "january", "python"):
        near = ", ".join(f"{w} {s:.2f}" for w, s in wv.most_similar(word, topn=5))
        print(f"  {word:8} -> {near}")
```

**Output:**

```text
== skipgram: 71290 words, 100 dimensions
  cat      -> albino 0.70, felis 0.70, squirrel 0.69, bee 0.69, eared 0.69
  paris    -> universelle 0.76, conservatoire 0.75, brussels 0.74, rodin 0.72, montparnasse 0.72
  january  -> december 0.97, february 0.96, october 0.95, april 0.95, march 0.95
  python   -> monty 0.86, pythons 0.70, grail 0.67, gilliam 0.65, skit 0.64
== cbow: 71290 words, 100 dimensions
  cat      -> dog 0.82, panda 0.80, pig 0.79, goat 0.78, ass 0.77
  paris    -> vienna 0.73, venice 0.72, munich 0.71, leipzig 0.70, bologna 0.68
  january  -> february 0.97, december 0.97, november 0.96, october 0.96, june 0.95
  python   -> monty 0.89, animaniacs 0.71, doraemon 0.68, parodied 0.66, cartoon 0.66
```

Read the output critically. `january` has the months as neighbours in both models, and CBOW's `cat` list (dog, panda, pig, goat) is what you would hope for. Skip-gram's `cat` list (albino, felis, squirrel, bee) is stranger: `felis` is the cat genus, and these are rarer words from articles about animals. The `python` neighbours (`monty`, `grail`, `gilliam`) show that in this Wikipedia extract the word is mostly the comedy group, and that the model has **one vector per word**: it cannot separate the snake, the programming language and the comedy group.


## 7. Operational Validation Checkpoints

Confirm your understanding of vector representations and geometry.

<details>
<summary><b>Checkpoint 1: Why does negative sampling exist in Word2Vec, and what problem does it solve?</b></summary>

**Analysis:**
- **The problem:** training with a full softmax needs the denominator $\sum_{w \in \mathcal{V}} \exp(\mathbf{v}'^\top_w \mathbf{v})$ over the whole vocabulary: for each training pair, one dot product per vocabulary word, about 100,000 for a 100,000-word vocabulary.
- **The solution:** turn each training pair into a few binary classification problems: one real context word against $k$ noise words drawn from the unigram distribution raised to the 3/4 power. With $k = 5$ that is 6 dot products instead of 100,000, about 16,667 times fewer dot products per pair. The paper reports good values of $k$ of 5-20 for small data and 2-5 for large.
</details>

<details>
<summary><b>Checkpoint 2: What is the main practical difference between static Word2Vec vectors and the vectors inside a transformer?</b></summary>

**Distinction:**
- **Word2Vec (static):** one vector per word, whatever the sentence. The lesson's `python` neighbours were all about the comedy group, because one vector has to serve every sense.
- **Transformers (contextual):** the representation of a token is computed from its whole context, so "bank" beside "river" and "bank" beside "interest" can get different vectors. The attention lessons later in this track show how.
</details>

<details>
<summary><b>Checkpoint 3: If $A$ and $B$ both have length 1, what are the largest and smallest possible values of $A \cdot B$?</b></summary>

**Mathematical range:**
For unit vectors, $\mathbf{A} \cdot \mathbf{B} = \cos\theta$, so the maximum is $+1$ (same direction), the minimum is $-1$ (opposite directions), and 0 means perpendicular. That is why scaling vectors to length 1 makes the dot product equal to the cosine, as the last line of Section 4's output shows. (Word2Vec vectors themselves are not unit length, and nothing guarantees that unrelated words have a cosine of exactly 0.)
</details>

---


## Further Reading & Sources

- [Efficient Estimation of Word Representations in Vector Space (Mikolov, Chen, Corrado, Dean, 2013)](https://arxiv.org/abs/1301.3781) - CBOW, skip-gram, the semantic-syntactic test set and the tables quoted above.
- [Distributed Representations of Words and Phrases and their Compositionality (Mikolov, Sutskever, Chen, Corrado, Dean, 2013)](https://arxiv.org/abs/1310.4546) - negative sampling, subsampling and the range of $k$.
- [Linguistic Regularities in Continuous Space Word Representations (Mikolov, Yih, Zweig, NAACL 2013)](https://aclanthology.org/N13-1090/) - the source of the king-queen example (listing page opened; I read the claim as quoted in the first paper).
- [Neural Word Embedding as Implicit Matrix Factorization (Levy and Goldberg, NIPS 2014)](https://papers.nips.cc/paper_files/paper/2014/file/b78666971ceae55a8e87efb7cbfd9ad4-Paper.pdf) - skip-gram with negative sampling as a shifted PMI factorisation.
- [Fair is Better than Sensational: Man is to Doctor as Woman is to Doctor (Nissim, van Noord, van der Goot)](https://arxiv.org/abs/1905.09866) - why analogy results depend on excluding the query words.
- [word2vec project page (Google Code Archive)](https://code.google.com/archive/p/word2vec/) - the practical advice quoted above on architecture, sampling and data size.
- [gensim `Word2Vec`](https://radimrehurek.com/gensim/models/word2vec.html) and [text8](https://mattmahoney.net/dc/textdata.html) - the library and the corpus used in Section 6.

---

## Next

Continue to **[04-rnns-lstms-and-the-sequence-problem](../04-rnns-lstms-and-the-sequence-problem/README.md)** to see how neural networks handled sequential text before attention mechanisms existed.
