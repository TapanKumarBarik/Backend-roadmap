# Advanced RAG: GraphRAG and Agentic RAG

> **Difficulty**: Advanced | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Advanced RAG:**
> **A more elaborate retrieval design is a hypothesis about one failure, so name the failure and measure how often it happens before you build.** A second search helps when the answer needs a fact that the question does not mention. A graph helps when the missing paragraph is linked to one you already have, and a summary index helps when the question is about the whole corpus and not about a passage. Each costs extra model calls, extra latency and extra things to break. Adopt a design when it moves the measured failure by more than it costs, and keep the plain system as the baseline in every comparison.

---

After this lesson you can say which kind of question each design is for (multi-hop, global, uncertain retrieval), run one search, two searches and a graph step on 300 real multi-hop questions from HotpotQA and read the table, explain why the same loop that helps bridge questions hurts comparison questions, count how many searches and model calls a design costs before you run it, see in a toy corpus how an iterative loop can walk to a confident wrong answer when the question has none, and describe what GraphRAG, Self-RAG and CRAG claim in the words of their papers. The data are 300 random questions from the HotpotQA distractor validation split (CC BY-SA 4.0) and the 2,957 paragraphs of their contexts. The retriever is `all-MiniLM-L6-v2`. The graph is a **title-mention graph** that I build in a few lines, not the LLM-built entity graph of Microsoft's GraphRAG, which I did not run (it needs a hosted model and a key). Every number was produced on this machine on 2026-12-26.

## 1. The question this lesson answers

The plain pipeline does one search with the user's words and puts the top passages in the prompt. Some questions cannot be answered that way. "Where was the designer of the Harbor Bridge born?" shares words with the paragraph about the bridge and almost none with the paragraph about the designer. "What are the main themes in this corpus?" is not about any one passage. A retriever can also return the wrong thing with high confidence. What do the designs built for these cases (iterative and agentic retrieval, graph retrieval, summary indexes) do, which failures does each address, what do they cost, and how do you test whether you need one?

---

## 2. Visual Mental Models: Three Designs, Three Failures

### The failures and the designs that answer them

```mermaid
flowchart TD
    F1["Second hop not in the question"] --> D1["Loop: read, rewrite, search again"]
    F2["Missing paragraph linked to one you have"] --> D2["Graph step: follow links from top results"]
    F3["Question about the whole corpus"] --> D3["Summary index: community summaries"]
```

A fourth failure, retrieval that returns the wrong thing without anyone noticing, is the target of the evaluator designs below (CRAG). Each design is a patch for one named failure. The designs are not ordered by sophistication. A graph step (two lookups) is cheaper than a loop (several searches plus a model call per round), and a summary index (hundreds of model calls at index time) answers a different kind of question from either.

### Where the cost goes

```mermaid
flowchart TD
    A["Plain RAG: 1 embedding, 1 search, 1 generation"] --> B["Loop: n searches and n decisions, then 1 generation"]
    A --> C["Graph step: 1 search plus index lookups"]
    A --> E["Summary index: hundreds of calls at index time, many calls per global question"]
```

The cost differs in kind. A loop pays at query time, on every question, and its latency is the sum of its rounds. A graph or summary index pays at index time, once per document change, and then queries are cheap (graph step) or expensive (global map-reduce). A design is not good or bad: it is a trade of when you pay.

### Self-RAG and CRAG in one paragraph each

**Self-RAG** (Asai et al., 2023) trains one language model to decide on demand whether to retrieve and to write special reflection tokens as it generates: `Retrieve` (yes, no or continue), `ISREL` (is this passage relevant), `ISSUP` (is the statement fully, partially or not supported) and `ISUSE` (a 1 to 5 usefulness grade). **CRAG** (Yan et al., 2024) puts a lightweight retrieval evaluator in front of the generator; it quantifies the relevance of the retrieved documents into three confidence degrees that trigger the actions Correct, Incorrect and Ambiguous: refine the documents into smaller knowledge strips, discard them and search the web instead, or do both. Both are answers to "retrieval returned something and the generator will believe it".

---

## 3. Worked Example: A Two-Hop Question in Eight Paragraphs

> [!NOTE]
> **A constructed scenario, not a real incident.** The eight paragraphs are made up so that every step can be followed by hand. The retriever counts the words that a query and a paragraph share after dropping a short list of stop words, so no embedding model is involved. Section 5 repeats the experiment with a real model on real questions.

**Setup.** The question is "Where was the designer of the Harbor Bridge born?" The answer needs two paragraphs: `Harbor Bridge` ("Its designer was Ilse Marlowe") and `Ilse Marlowe` ("Ilse Marlowe was born in Tallin"). After dropping stop words the question is {designer, harbor, bridge, born}. The `Harbor Bridge` paragraph shares three of these (harbor, bridge, designer). The paragraph that holds the answer, `Ilse Marlowe`, shares only `born`, so it scores 1, the same as `Harbor Tunnel` (harbor), `Ferry Services` (harbor) and `Bridge Inspection` (bridge), and the tie is broken by the listing order of the corpus. With k = 2 the top results are `Harbor Bridge` and `Harbor Tunnel`; the answer is not in them.

**One more search.** The first paragraph contains the missing piece of information, the designer's name. Searching again with the question plus the text of the paragraph just read adds the words `ilse` and `marlowe`, and `Ilse Marlowe` now shares {ilse, marlowe, born} with the new query, three words, the best unread paragraph. That is the whole idea of iterative retrieval: the answer to the first hop becomes part of the query for the second.

**One graph step.** If paragraphs are linked whenever one mentions the title of another, `Harbor Bridge` links to `Ilse Marlowe` (its text contains "Ilse Marlowe"). Taking the neighbours of the top result adds the missing paragraph without a second search.

**What goes wrong.** Suppose the question is about a designer who does not exist in the corpus: "Where was the designer of the Harbor Ferry born?" The loop reads `Ferry Services`, then `Harbor Bridge` (it shares two words with the growing query), then `Ilse Marlowe`, and ends with a paragraph that names a birthplace, the birthplace of the wrong person. A relevance floor does not stop it because every step looks reasonable. The program below shows this.

---

## 4. Runnable Python Example: Three Designs on Eight Paragraphs

The program is standard library only, so the Run button works. It prints the single search, the bounded loop, the graph neighbours and the connected components (the crude stand-in for communities), then the question with no answer.

```python
# Three retrieval designs on a CONSTRUCTED eight-paragraph corpus, standard library only.
import re
STOP = {"the", "a", "an", "of", "in", "is", "was", "where", "its", "and", "by", "for", "has", "are", "to", "every", "who", "which"}
words = lambda s: {w for w in re.findall(r"[a-z0-9]+", s.lower()) if w not in STOP}

corpus = {                                                     # title -> paragraph, listed in this order (ties are broken by it)
    "Harbor Tunnel":     "The Harbor Tunnel opened in 1975 and is 2 km long.",
    "Ferry Services":    "Ferries cross the harbor every hour.",
    "Harbor Bridge":     "The Harbor Bridge opened in 1932. Its designer was Ilse Marlowe.",
    "Ilse Marlowe":      "Ilse Marlowe was born in Tallin and trained as an engineer.",
    "Marlowe Prize":     "The Marlowe Prize is awarded for poetry.",
    "Tallin Museum":     "The Tallin Museum holds a collection of old maps.",
    "Bridge Inspection": "Bridges are inspected every two years by the city council.",
    "Old Town":          "Tallin has a walled old town.",
}
def search(query, k, skip=()):
    scored = [(len(words(query) & words(t + " " + p)), -i, t) for i, (t, p) in enumerate(corpus.items()) if t not in skip]
    return [(t, s) for s, _, t in sorted(scored, reverse=True)[:k]]

Q = "Where was the designer of the Harbor Bridge born?"
print("question:", Q, "| supporting paragraphs: Harbor Bridge (who designed it) and Ilse Marlowe (where she was born)\n")
print("1. one search, k = 2:      ", search(Q, 2))
ties = [t for t, s in search(Q, 8) if s == 1]
print(f"   (Ilse Marlowe shares only the word born with the question; {len(ties)} paragraphs score 1 and k = 2 has room for one of them: {ties})")

def iterative(q, rounds, floor):
    query, read, trace = q, [], []
    for r in range(1, rounds + 1):
        (best, score), = search(query, 1, skip=read)           # the best paragraph not read yet
        if score < floor:
            trace.append((r, f"stopped: best unread paragraph {best!r} scores {score}, below the floor of {floor}")); break
        read.append(best); trace.append((r, best, score))
        query = q + " " + corpus[best]                         # the next query adds the text of the paragraph just read
    return trace
print("\n2. read the best unread paragraph, search again with question + its text (cap 3 rounds, relevance floor 2):")
for step in iterative(Q, 3, 2): print("  ", step)

links = {t: {u for u in corpus if u != t and u.lower() in corpus[t].lower()} for t in corpus}
print("\n3. graph edges (a paragraph whose text mentions another paragraph's title):")
for t, ns in links.items():
    if ns: print(f"   {t} -> {sorted(ns)}")
top = search(Q, 1)[0][0]
print(f"   one search, k = 1 gives {top!r}; its graph neighbours are {sorted(links[top])}")

seen, comps = set(), []
undirected = {t: set(links[t]) | {u for u in corpus if t in links[u]} for t in corpus}
for t in corpus:
    if t in seen: continue
    stack, comp = [t], set()
    while stack:
        n = stack.pop()
        if n not in comp: comp.add(n); stack += undirected[n] - comp
    seen |= comp; comps.append(sorted(comp))
print("\nconnected components (the crude stand-in for communities):")
for c in comps: print("  ", c)

Q2 = "Where was the designer of the Harbor Ferry born?"
print("\nA question with no answer in the corpus:", Q2)
print("  loop with a cap of 3 rounds and no floor:")
for step in iterative(Q2, 3, 0): print("    ", step)
print("  loop with a relevance floor of 2:")
for step in iterative(Q2, 3, 2): print("    ", step)
```

**Output:**

```text
question: Where was the designer of the Harbor Bridge born? | supporting paragraphs: Harbor Bridge (who designed it) and Ilse Marlowe (where she was born)

1. one search, k = 2:       [('Harbor Bridge', 3), ('Harbor Tunnel', 1)]
   (Ilse Marlowe shares only the word born with the question; 4 paragraphs score 1 and k = 2 has room for one of them: ['Harbor Tunnel', 'Ferry Services', 'Ilse Marlowe', 'Bridge Inspection'])

2. read the best unread paragraph, search again with question + its text (cap 3 rounds, relevance floor 2):
   (1, 'Harbor Bridge', 3)
   (2, 'Ilse Marlowe', 3)
   (3, "stopped: best unread paragraph 'Harbor Tunnel' scores 1, below the floor of 2")

3. graph edges (a paragraph whose text mentions another paragraph's title):
   Harbor Bridge -> ['Ilse Marlowe']
   one search, k = 1 gives 'Harbor Bridge'; its graph neighbours are ['Ilse Marlowe']

connected components (the crude stand-in for communities):
   ['Harbor Tunnel']
   ['Ferry Services']
   ['Harbor Bridge', 'Ilse Marlowe']
   ['Marlowe Prize']
   ['Tallin Museum']
   ['Bridge Inspection']
   ['Old Town']

A question with no answer in the corpus: Where was the designer of the Harbor Ferry born?
  loop with a cap of 3 rounds and no floor:
     (1, 'Ferry Services', 2)
     (2, 'Harbor Bridge', 2)
     (3, 'Ilse Marlowe', 3)
  loop with a relevance floor of 2:
     (1, 'Ferry Services', 2)
     (2, 'Harbor Bridge', 2)
     (3, 'Ilse Marlowe', 3)
```

Read it in order. The single search returns `Harbor Bridge` and `Harbor Tunnel`, and the line below it lists the four paragraphs that score 1, which is why the answer paragraph lost the tie. The loop reads `Harbor Bridge` (score 3), then `Ilse Marlowe` (score 3) and stops at round 3 because the best unread paragraph scores 1, below the floor of 2. The graph has exactly one edge, `Harbor Bridge` to `Ilse Marlowe`, and the neighbour of the top result is the missing paragraph. The components show what a summary index would be built from: there are seven groups, six of them single paragraphs, and only one pair is linked.

The last block is the one to keep. For the question with no answer the loop reads three paragraphs (`Ferry Services`, `Harbor Bridge`, `Ilse Marlowe`) and **the relevance floor never fires**, because each of them shares two or three words with the growing query. A generator given those three paragraphs would say "Tallin": a fluent, supported answer to a question about a different designer. A loop with a budget (a cap of three rounds) bounds the cost and does not detect that the chain went wrong; for that you need a check of the *question* against the final evidence, or an abstention test (Lesson 13).

---

## 5. Practical CLI Workflows: Multi-hop Retrieval on a Real Dataset

These ran on this machine on 2026-12-26 with Python 3.13, `sentence-transformers` 6.3.0, `datasets` 5.2.0, `networkx` 3.7, `torch` 2.16.0 (CPU) and `transformers` 5.27.1. They need those libraries, so they are plain code blocks. A problem you may meet: the machine was shared with other jobs and one run failed with "not enough memory" on a 6 MB allocation; setting `OPENBLAS_NUM_THREADS=4` and re-running worked, and the numbers below are the same in every complete run.

### Step 0: the commands

```bash
# a fresh environment (versions as used for this lesson, CPU only)
uv venv --python 3.13 .venv
uv pip install --python .venv sentence-transformers datasets networkx transformers torch

# the four programs of this lesson, in order (the first downloads HotpotQA and the models)
OPENBLAS_NUM_THREADS=4 python multihop.py          # about 1.5 minutes on a CPU
python index_cost.py                                # arithmetic only
python multihop_generate.py                         # 160 short generations, about 10 minutes on a CPU
```

### Step 1: the dataset

HotpotQA (Yang et al., 2018) has 113,000 Wikipedia-based question-answer pairs that need several supporting documents, with the supporting sentences marked. In its "distractor" setting each question comes with ten paragraphs, two of them the supporting ones. Questions are of two types: **bridge** (the second paragraph is found through an entity named in the first, like the designer of a bridge) and **comparison** (two entities are compared, and both are named in the question).

The program below prints the first bridge question of the sample and its ten paragraphs, with the two supporting ones starred.

```python
# One HotpotQA question: what a bridge question and its ten paragraphs look like.
import random
from datasets import load_dataset
ds = load_dataset("hotpotqa/hotpot_qa", "distractor", split="validation")
random.seed(0); idx = random.sample(range(len(ds)), 300)
r = next(ds[i] for i in idx if ds[i]["type"] == "bridge")
print("type:", r["type"], "| level:", r["level"])
print("question:", r["question"])
print("answer:", r["answer"])
print("supporting titles:", sorted(set(r["supporting_facts"]["title"])))
print("the ten paragraphs of the context:")
for t, s in zip(r["context"]["title"], r["context"]["sentences"]):
    mark = "*" if t in r["supporting_facts"]["title"] else " "
    print(f"  {mark} {t[:40]:<40} {len(' '.join(s).split()):>3} words  {' '.join(s)[:70]!r}")
```

**Output:**

```text
type: bridge | level: hard
question: Who set Nietzche's philosophical novel to music? 
answer: Richard Strauss
supporting titles: ['Also sprach Zarathustra (Strauss)', 'Thus Spoke Zarathustra']
the ten paragraphs of the context:
  * Thus Spoke Zarathustra                    85 words  'Thus Spoke Zarathustra: A Book for All and None (German: "Also sprach '
    Ishmael (novel)                          101 words  'Ishmael is a 1992 philosophical novel by Daniel Quinn.  It examines th'
    The Fall (Camus novel)                   135 words  'The Fall (French: La Chute ) is a philosophical novel by Albert Camus.'
    Sidney (novel)                            29 words  'Sidney is a philosophical novel by the American writer Margaret Deland'
    Theologus Autodidactus                   106 words  'Theologus Autodidactus ("The Self-taught Theologian"), originally titl'
    The Time of the Angels                    80 words  'The Time of the Angels is a philosophical novel by British novelist Ir'
  * Also sprach Zarathustra (Strauss)         53 words  'Also sprach Zarathustra , Op. 30 (Thus Spoke Zarathustra or Thus Spake'
    Marius the Epicurean                     108 words  'Marius the Epicurean: his sensations and ideas is a historical and phi'
    Hermsprong                                41 words  'Hermsprong: or, Man As He Is Not is a 1796 philosophical novel by Robe'
    The Cream of the Jest                     61 words  'The Cream of the Jest : A Comedy of Evasions is a comical and philosop'
```

The question says "philosophical novel" and names Nietzsche (the data keep the misspelling). The starred first paragraph is that novel; the answer, Richard Strauss, is in the second starred paragraph, a tone poem "inspired by Friedrich Nietzsche's philosophical novel of the same name". The other eight paragraphs are all philosophical novels by the look of their first words: distractors chosen to look similar. In our pool the distractors of all 300 questions are mixed together, so a search sees 2,957 paragraphs and not ten, which makes it harder than the original setting and makes every number in this lesson specific to that pool.

### Step 2: one search, two searches, a graph step, a loop

The program samples 300 questions (239 bridge and 61 comparison, seed 0), pools the paragraphs of all their contexts (2,957 unique paragraphs of about 90 words) and embeds them. It then tests four designs, always scoring the same event: **both supporting paragraphs are in the final list** (in the first 5 unless stated). The designs are:

1. One search with the question, top 5.
2. Two searches: the second query is the question plus the text of the best paragraph of the first, and the final list is the first search's best paragraph plus the top 4 new ones of the second.
3. One search plus a graph step: link two paragraphs when one's text mentions the other's title (without a trailing parenthesis, so "Ed Wood (film)" matches "Ed Wood"), take the neighbours of the top 3 of one search and add the 2 neighbours most similar to the question.
4. A bounded loop of up to three rounds that keeps adding the paragraphs of each new search to the list it has seen, stopping early when a round brings nothing new.

```python
# Multi-hop retrieval on HotpotQA (distractor setting, validation split): one search, two searches, and a graph step.
# 300 random questions; the pool is every paragraph that appears in their 10-paragraph contexts.
import random, re, time, json
import numpy as np, networkx as nx
from datasets import load_dataset
from sentence_transformers import SentenceTransformer

random.seed(0)
ds = load_dataset("hotpotqa/hotpot_qa", "distractor", split="validation")
idx = random.sample(range(len(ds)), 300)
qs, pool = [], {}
for i in idx:
    r = ds[i]
    for t, sents in zip(r["context"]["title"], r["context"]["sentences"]):
        pool.setdefault(t, " ".join(s.strip() for s in sents))
    qs.append({"id": r["id"], "q": r["question"], "a": r["answer"], "type": r["type"], "gold": sorted(set(r["supporting_facts"]["title"]))})
titles = list(pool)
tpos = {t: i for i, t in enumerate(titles)}
print(f"{len(qs)} questions ({sum(q['type'] == 'bridge' for q in qs)} bridge, {sum(q['type'] == 'comparison' for q in qs)} comparison), pool of {len(titles)} paragraphs, "
      f"mean {np.mean([len(pool[t].split()) for t in titles]):.0f} words each, every question has {set(len(q['gold']) for q in qs)} supporting paragraphs")

model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
t0 = time.perf_counter()
E = model.encode([t + ". " + pool[t] for t in titles], batch_size=16, normalize_embeddings=True)
Q = model.encode([q["q"] for q in qs], batch_size=16, normalize_embeddings=True)
print(f"embedded {len(titles)} paragraphs and {len(qs)} questions in {time.perf_counter() - t0:.0f} s on this machine")

def search(vec, k, exclude=()):
    s = E @ vec; out = []
    for j in np.argsort(-s):
        if titles[j] not in exclude:
            out.append(titles[j])
        if len(out) == k: break
    return out

K = 5
def report(name, final, calls):
    both = np.array([set(q["gold"]) <= set(f[:K]) for q, f in zip(qs, final)])
    rec = np.array([len(set(q["gold"]) & set(f[:K])) / 2 for q, f in zip(qs, final)])
    bt = np.array([q["type"] == "bridge" for q in qs])
    print(f"{name:<42} both in top 5: {both.mean():.3f} (bridge {both[bt].mean():.3f}, comparison {both[~bt].mean():.3f})  recall@5 {rec.mean():.3f}  searches per question {calls:.1f}")
    return both

# 1. one search with the question
s1 = [search(Q[i], K) for i in range(len(qs))]
both1 = report("1. one search, question only", s1, 1)

# 2. two searches: the second query is the question plus the text of the best paragraph of the first search
s2 = []
for i, q in enumerate(qs):
    first = search(Q[i], K)
    v2 = model.encode(q["q"] + " " + pool[first[0]], normalize_embeddings=True)
    second = search(v2, K, exclude={first[0]})
    s2.append([first[0]] + second[:K - 1])
both2 = report("2. two searches (query + top paragraph)", s2, 2)

# 3. a graph step: edges join paragraphs whose text mentions another paragraph's title
low = {t: pool[t].lower() for t in titles}
G = nx.Graph(); G.add_nodes_from(titles)
bare = lambda t: re.sub(r"\s*\(.*?\)\s*$", "", t).lower()          # "Ed Wood (film)" is mentioned as "Ed Wood"
for a in titles:
    for b in titles:
        if a != b and len(bare(b)) >= 4 and bare(b) in low[a]:
            G.add_edge(a, b)
comp = list(nx.connected_components(G)); com = nx.community.louvain_communities(G, seed=0)
print(f"\ntitle-mention graph: {G.number_of_nodes()} nodes, {G.number_of_edges()} edges, {len(comp)} connected components (largest {max(map(len, comp))}), "
      f"{len(com)} Louvain communities (largest {max(map(len, com))}, median {int(np.median([len(c) for c in com]))})")
linked = np.array([G.has_edge(*q["gold"]) for q in qs]); bt = np.array([q["type"] == "bridge" for q in qs])
print(f"questions whose two supporting paragraphs are joined by an edge: {linked.mean():.3f} (bridge {linked[bt].mean():.3f}, comparison {linked[~bt].mean():.3f})")

s3 = []
for i, q in enumerate(qs):
    top = search(Q[i], 3)
    neigh = {n for t in top for n in G.neighbors(t)} - set(top)
    ranked = sorted(neigh, key=lambda n: -float(E[tpos[n]] @ Q[i]))
    s3.append(top + ranked[:K - 3] + [t for t in search(Q[i], K) if t not in top][:max(0, K - 3 - len(ranked))])
both3 = report("3. one search + graph neighbours of top 3", s3, 1)

# 4. a bounded loop: keep searching with the question plus the last top paragraph until nothing new appears or 3 rounds
rounds_used, per_round, final4 = [], {1: [], 2: [], 3: []}, []
for i, q in enumerate(qs):
    seen = []; cur = Q[i]; hits_by_round = []
    for r in range(1, 4):
        res = search(cur, K, exclude=set(seen[:1]) if r > 1 else ())
        new = [t for t in res if t not in seen]
        seen += new
        hits_by_round.append(set(q["gold"]) <= set(seen[:K + 2 * (r - 1)]))
        if not new or r == 3: break
        cur = model.encode(q["q"] + " " + pool[res[0]], normalize_embeddings=True)
    rounds_used.append(r); final4.append(seen)
    for rr in (1, 2, 3): per_round[rr].append(hits_by_round[min(rr, len(hits_by_round)) - 1])
s1_wide = [search(Q[i], 9) for i in range(len(qs))]
for kk in (5, 7, 9): print(f"for comparison, ONE search with k = {kk}: both supporting paragraphs in the list {np.mean([set(q['gold']) <= set(f[:kk]) for q, f in zip(qs, s1_wide)]):.3f}")
print(f"\nbounded loop: rounds used {dict(sorted({r: rounds_used.count(r) for r in set(rounds_used)}.items()))}, mean {np.mean(rounds_used):.2f} searches per question")
for rr in (1, 2, 3): print(f"  after round {rr}: both supporting paragraphs among the paragraphs seen so far {np.mean(per_round[rr]):.3f}")
json.dump({"qs": qs, "s1": s1, "s2": s2, "s3": s3, "pool": pool}, open("multihop_runs.json", "w"))
```

**Output:**

```text
300 questions (239 bridge, 61 comparison), pool of 2957 paragraphs, mean 90 words each, every question has {2} supporting paragraphs
embedded 2957 paragraphs and 300 questions in 93 s on this machine
1. one search, question only               both in top 5: 0.583 (bridge 0.498, comparison 0.918)  recall@5 0.775  searches per question 1.0
2. two searches (query + top paragraph)    both in top 5: 0.573 (bridge 0.548, comparison 0.672)  recall@5 0.760  searches per question 2.0

title-mention graph: 2957 nodes, 3256 edges, 888 connected components (largest 1899), 927 Louvain communities (largest 150, median 1)
questions whose two supporting paragraphs are joined by an edge: 0.703 (bridge 0.883, comparison 0.000)
3. one search + graph neighbours of top 3  both in top 5: 0.763 (bridge 0.762, comparison 0.770)  recall@5 0.860  searches per question 1.0
for comparison, ONE search with k = 5: both supporting paragraphs in the list 0.583
for comparison, ONE search with k = 7: both supporting paragraphs in the list 0.663
for comparison, ONE search with k = 9: both supporting paragraphs in the list 0.713

bounded loop: rounds used {3: 300}, mean 3.00 searches per question
  after round 1: both supporting paragraphs among the paragraphs seen so far 0.583
  after round 2: both supporting paragraphs among the paragraphs seen so far 0.717
  after round 3: both supporting paragraphs among the paragraphs seen so far 0.743
```

The table of the first three designs carries the main lesson of the lesson.

- **One search** finds both supporting paragraphs for 0.583 of the questions, and the split by type is the point: 0.918 for comparison questions (the two entities are named in the question, so both paragraphs are near it) and 0.498 for bridge questions (the second paragraph is about an entity the question does not name).
- **Two searches** raise bridge questions to 0.548 and **lower comparison questions from 0.918 to 0.672**, for an overall 0.573, a net loss against one search at twice the number of searches. The second query, built from the best paragraph, drifts toward that paragraph's entity and away from the other one the question names. The same loop that helps one type of question hurts the other, and an average hides it.
- **The graph step** reaches 0.763 overall with one search (bridge 0.762, comparison 0.770): +0.264 on bridge questions at the cost of a lookup. The reason is in the graph statistics: **88.3% of bridge questions have their two supporting paragraphs joined by an edge**, and 0% of comparison questions do (comparison paragraphs do not mention each other). A graph cannot help a question whose paragraphs are not linked, which is why, when a top paragraph has too few neighbours, the graph design fills the leftover slots from positions 4 and 5 of the plain search.
- The graph itself has 3,256 edges over 2,957 paragraphs, 888 connected components (the largest holds 1,899 paragraphs) and 927 Louvain communities, of which most are single paragraphs; the median community has 1 paragraph. A graph of this kind is a few lines of string matching, and with a pool this small the title mentions are unusually informative; in a full Wikipedia many more titles would match.

A fair comparison for the loop needs the same number of paragraphs. The three "one search with k = 5, 7, 9" lines give 0.583, 0.663 and 0.713. The loop's three rounds read up to 5, 7 and 9 paragraphs and reach 0.583, 0.717 and 0.743, so at equal paragraphs the loop is ahead of one wider search by 0.054 at round 2 and 0.030 at round 3, for two or three times the searches. The loop used all three rounds for all 300 questions, which means the stopping rule "nothing new in the results" **never fired**: each query is different, so each search brings something new. In practice it is the cap that stops a loop, which is why the cap and a relevance or sufficiency test are the first things to specify.

### Step 3: does better retrieval change the answers?

On 40 bridge questions (random, seed 1) Qwen2.5-0.5B-Instruct answers with four different contexts: none, the top 5 of one search, the top 5 of the graph design, and the two supporting paragraphs themselves (an oracle, the best case for retrieval). Greedy decoding, `repetition_penalty=1.0` set explicitly, at most 16 new tokens, and the answer is scored as correct when the normalised gold answer occurs in the normalised reply. A 0.5B generator is far weaker than hosted models and is bad at multi-hop reasoning even with the right paragraphs, so the oracle row is the ceiling to compare against.

```python
# Does better retrieval change the answers?  Qwen2.5-0.5B-Instruct on 40 bridge questions with four different contexts.
import json, random, re, string, time, torch
from collections import Counter
import numpy as np
from transformers import AutoTokenizer, AutoModelForCausalLM
d = json.load(open("multihop_runs.json")); qs, pool = d["qs"], d["pool"]
random.seed(1); bridge = [i for i, q in enumerate(qs) if q["type"] == "bridge"]; pick = random.sample(bridge, 40)
name = "Qwen/Qwen2.5-0.5B-Instruct"
tk, lm = AutoTokenizer.from_pretrained(name), AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
def ask(question, titles):
    ctx = "\n\n".join(f"[{t}] {pool[t]}" for t in titles)
    msg = [{"role": "system", "content": "Answer the question using only the context. Reply with the shortest possible answer, a few words."},
           {"role": "user", "content": (f"Context:\n{ctx}\n\n" if titles else "") + f"Question: {question}"}]
    ids = tk.apply_chat_template(msg, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.no_grad():
        out = lm.generate(**ids, max_new_tokens=16, do_sample=False, repetition_penalty=1.0, pad_token_id=tk.eos_token_id)
    return tk.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip(), ids["input_ids"].shape[1]
norm = lambda s: " ".join(re.sub(r"\b(a|an|the)\b", " ", "".join(c for c in s.lower() if c not in set(string.punctuation))).split())
ok = lambda gold, ans: norm(gold) in norm(ans)
conds = {"no context": lambda i: [], "one search, top 5": lambda i: d["s1"][i], "one search + graph neighbours, top 5": lambda i: d["s3"][i], "the two supporting paragraphs (oracle)": lambda i: qs[i]["gold"]}
res = {c: [] for c in conds}; toks = {c: [] for c in conds}; t0 = time.perf_counter()
for i in pick:
    for c, f in conds.items():
        a, n = ask(qs[i]["q"], f(i)); res[c].append(ok(qs[i]["a"], a)); toks[c].append(n)
print(f"{len(pick)} bridge questions, 4 contexts each, {time.perf_counter() - t0:.0f} s on this machine")
print(f"{'context given to the model':<42} {'answer contains gold':>21} {'mean prompt tokens':>19}   both supporting paragraphs present")
for c in conds:
    present = np.mean([set(qs[i]["gold"]) <= set(conds[c](i)) for i in pick]) if c != "no context" else float("nan")
    print(f"{c:<42} {np.mean(res[c]):>21.3f} {np.mean(toks[c]):>19.0f}   {present:.3f}")
both = {c: np.array([set(qs[i]["gold"]) <= set(conds[c](i)) for i in pick]) for c in list(conds)[1:3]}
for c, b in both.items():
    r = np.array(res[c]); print(f"  {c}: answer correct when both paragraphs present {r[b].mean() if b.any() else float('nan'):.3f} (n={b.sum()}), when not {r[~b].mean() if (~b).any() else float('nan'):.3f} (n={(~b).sum()})")
```

**Output:**

```text
40 bridge questions, 4 contexts each, 578 s on this machine
context given to the model                  answer contains gold  mean prompt tokens   both supporting paragraphs present
no context                                                 0.025                  57   nan
one search, top 5                                          0.125                 719   0.475
one search + graph neighbours, top 5                       0.175                 703   0.775
the two supporting paragraphs (oracle)                     0.425                 284   1.000
  one search, top 5: answer correct when both paragraphs present 0.211 (n=19), when not 0.048 (n=21)
  one search + graph neighbours, top 5: answer correct when both paragraphs present 0.226 (n=31), when not 0.000 (n=9)
```

Read it with the size of the sample in mind: 40 questions, so one question is 2.5 points and a difference of two questions is not a finding.

- **No context** gives 0.025, one question out of 40 (a lucky guess or a fact the model knows).
- **One search** gives 0.125 (5 of 40) with both supporting paragraphs present for 0.475 of the questions (19 of 40).
- **The graph design** gives 0.175 (7 of 40) with both paragraphs present for 0.775 (31 of 40). The retrieval gain is large (+0.300 in "both present" on these 40 questions) and the answer gain is two questions, which this sample cannot separate from noise.
- **The oracle**, with exactly the two supporting paragraphs and 284 prompt tokens instead of about 710, gives 0.425 (17 of 40). **This is the ceiling for this generator**: even with perfect retrieval the 0.5B model finds the gold answer in the reply for fewer than half of the bridge questions, because it has to chain two facts. Hosted models are much better at this, and a fair test of a retrieval design needs a generator that can use perfect context.
- The two last lines split the questions by whether both paragraphs were present. For one search the answer was right for 0.211 of the 19 questions with both and 0.048 of the 21 without; for the graph design 0.226 (n = 31) and 0.000 (n = 9). The direction is the one the theory predicts (the answer is more often right when the evidence is there) and the counts are small.

Three things to take away. Retrieval quality was necessary and not sufficient: better paragraphs raised the share of answerable questions from 0.475 to 0.775 and the model could use only a part of that. A retrieval design is evaluated on retrieval metrics first (it is cheap and has a clean target) and on answers second, with a generator strong enough to show the effect. And a prompt of 700 tokens full of near-misses did not beat 284 tokens of the right evidence: more context is not the same as better context.

### Step 4: what would a summary index cost?

GraphRAG (Edge et al., 2024) builds its index with a language model: it extracts entities and relationships from each chunk of text, builds a graph, partitions it into hierarchical communities with the Leiden algorithm and pre-writes a summary for each community. The paper reports an indexing run with 600-token chunks on a podcast-transcript dataset of about 1 million tokens (a graph of 8,564 nodes and 20,691 edges) that took 281 minutes with gpt-4-turbo on a virtual machine with a public endpoint. The program below does arithmetic on this lesson's pool; it does not run GraphRAG.

```python
# What would a GraphRAG-style index cost to build for this pool?  Arithmetic on measured counts, not a run of GraphRAG.
import json, math, re
import networkx as nx
from transformers import AutoTokenizer
pool = json.load(open("multihop_runs.json"))["pool"]
tk = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
tokens = sum(len(tk.encode(t + ". " + p)) for t, p in pool.items())
titles = list(pool); low = {t: pool[t].lower() for t in titles}
bare = lambda t: re.sub(r"\s*\(.*?\)\s*$", "", t).lower()
G = nx.Graph(); G.add_nodes_from(titles)
for a in titles:
    for b in titles:
        if a != b and len(bare(b)) >= 4 and bare(b) in low[a]: G.add_edge(a, b)
com = nx.community.louvain_communities(G, seed=0)
multi = [c for c in com if len(c) >= 2]
print(f"pool: {len(titles)} paragraphs, {tokens:,} tokens (Qwen tokenizer)")
window = 600                                                    # the chunk size the GraphRAG paper used for its indexing run
chunks = math.ceil(tokens / window)
print(f"chunks of {window} tokens: {chunks}")
print(f"communities with at least 2 nodes: {len(multi)} of {len(com)} (the other {len(com) - len(multi)} are single paragraphs)")
print(f"LLM calls to build the index, if one call extracts entities per chunk and one call summarises each multi-node community: {chunks + len(multi):,}")
print(f"LLM calls for a vector index: 0 (one embedding pass over the same {tokens:,} tokens)")
print(f"query time, one vector search: 1 embedding; one global question answered map-reduce over every community summary: {len(multi)} partial answers + 1 final = {len(multi) + 1} LLM calls")
```

**Output:**

```text
pool: 2957 paragraphs, 404,360 tokens (Qwen tokenizer)
chunks of 600 tokens: 674
communities with at least 2 nodes: 121 of 927 (the other 806 are single paragraphs)
LLM calls to build the index, if one call extracts entities per chunk and one call summarises each multi-node community: 795
LLM calls for a vector index: 0 (one embedding pass over the same 404,360 tokens)
query time, one vector search: 1 embedding; one global question answered map-reduce over every community summary: 121 partial answers + 1 final = 122 LLM calls
```

The pool is 404,360 tokens, so 674 chunks of 600 tokens would be sent through an extraction prompt, and the 121 multi-paragraph communities of the title-mention graph would each need a summary: 795 model calls to build the index, against none for a vector index. A global question, answered the way the paper describes (each community summary produces a partial answer and the partial answers are summarised into a final one), would need 122 calls, against 1 for a plain RAG question. The numbers are a floor for a pipeline that really uses an entity extractor (it is a different graph, and extraction prompts can run more than once per chunk), but the shape is the point: the index is paid for by model calls per chunk, and a global answer by model calls per community.

---

## 6. Going Deeper: What the Papers Claim

**GraphRAG is for a different question.** The abstract of Edge et al. says RAG "fails on global questions directed at an entire text corpus, such as 'What are the main themes in the dataset?'" because these are query-focused summarisation tasks and not retrieval tasks. For "a class of global sensemaking questions over datasets in the 1 million token range" the paper reports substantial improvements over a vector-RAG baseline in the comprehensiveness and diversity of answers: win rates of 72 to 83% for comprehensiveness on the podcast dataset and 72 to 80% on the news dataset, judged by a language model, with vector RAG remaining the most direct (the paper's control criterion). Nothing in that result says GraphRAG beats a plain retriever on multi-hop factoid questions like the ones in Step 2, and the graph step of this lesson is a smaller idea (follow links from the top results) than the paper's pipeline. Use the right tool for the question: a summary index for "what are the themes", links or loops for "what is the birthplace of the designer".

**Self-RAG.** The paper's point is that retrieving a fixed number of passages "regardless of whether retrieval is necessary, or passages are relevant" can reduce quality. It trains one model (7B and 13B) with reflection tokens so that retrieval happens on demand and the model critiques its own output. The cost is a training run and a model you host; with a hosted model you cannot add the tokens, and you approximate the behaviour with separate prompts (a relevance grader, a support check), which is the pattern of Lesson 13's judges.

**CRAG.** The evaluator is lightweight by design and the three actions give the system a defined path when retrieval is poor. Two things to check before copying it: the evaluator needs calibrating on your data (a confidence threshold is a number you have to choose, with a labelled set), and the web-search fallback sends the query outside your system, which is a privacy decision.

**Agentic RAG, as a loop with a budget.** Whatever the framework, an agent that retrieves is a loop with four parts to specify: a decision (search again, answer, or abstain), a query rewrite, a budget (maximum rounds, maximum tokens, a deadline) and a trace (every query and result logged). Step 2 and the toy program measured three consequences. Rounds multiply latency and cost. A stopping rule based on "nothing new" does not fire. And a loop can follow a plausible chain to an answer to a different question; the safeguards are a cap, a check of the final evidence against the question, and an abstention path that is measured (Lesson 13).

**Evaluating a design.** The comparison that decides adoption is on your questions, by type, at equal budget: the same number of paragraphs in the prompt, the same latency budget, the failure counted by slice and an interval on the difference (Lesson 12). The Step 2 table is the template: overall, by type, searches per question, and the baseline widened to the same k.

**What stays simple.** Better chunking, hybrid search, a reranker and query rewriting (Lessons 03 to 09) fix most failures at a lower cost. Reach for a loop or a graph when the failure analysis of Lesson 16 shows the second hop is what is missing.

---

## 7. Hands-On Lab: Test a Design Before You Adopt It

**Goal.** By the end you will have changed one parameter of each design, predicted the effect and read the result by question type.

**Setup.** Step 1 is standard-library Python (Run button). Steps 2 to 4 need the libraries of Section 5 and the HotpotQA download.

### Step 1: break the toy loop

In `toy_hops.py` change the relevance floor in the first loop from 2 to 3 and, before running, **predict** what happens to the answerable question and to the unanswerable one.

### Change one thing and predict

With a floor of 3, which paragraphs does each loop read?

<details>
<summary>Answer</summary>

For the answerable question the loop reads `Harbor Bridge` (score 3) and `Ilse Marlowe` (score 3), the same as before, because both scores are at least 3, and stops at round 3 as before. For the question with no answer the first paragraph read is `Ferry Services` with a score of 2, which is below 3, so the loop stops in round 1 with nothing read. A higher floor stops the wrong chain, and would also stop a correct chain whose first hop is weakly related to the question, so a floor has to be chosen on labelled questions and not by looking at two examples.
</details>

### Step 2: change the merge of the two-search design

In `multihop.py` change design 2 so that the final list is the top 3 of the first search plus the top 2 new ones of the second. Report both-in-top-5 for bridge and for comparison questions. Does the loss on comparison questions shrink?

### Step 3: a different edge rule

Replace the title-mention edge by an edge between paragraphs that share at least two capitalised words. Report the share of bridge questions whose supporting paragraphs are joined, the number of edges, and both-in-top-5 for the graph design.

### Step 4: price your own corpus

Edit `index_cost.py` for a corpus of your own (the number of tokens and an assumed number of communities) and compute the model calls of the index and of one global question. Say what you assumed.

### Stretch

Add a router that sends a question to the graph step when its text contains a capitalised entity that is not a title in the pool, and to a plain search otherwise. Measure both-in-top-5 by type. No solution is given.

### What you should have noticed

The loop helped one type of question and hurt the other, and the overall number hid it. A graph can only help where the paragraphs are linked. A "nothing new" stopping rule never fires. The costs of the designs differ in kind: per query for a loop, per index build for a graph.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: An agentic loop raised average quality and some questions got worse.</b></summary>

**Situation.** Overall answer accuracy rose by 3 points after you replaced one search with a loop. A support lead says comparison-style questions are worse.

**Question.** What do you check?

**Answer.** Split the questions by type and compare per slice with a paired interval (Lesson 12): the Step 2 table shows the two-search design gaining 0.050 on bridge and losing 0.246 on comparison questions in the same run. A pass: no slice drops by more than your tolerance. A fail: one slice drops. A common remedy is a router that sends only the question types the loop helps to it.
</details>

<details>
<summary><b>Checkpoint 2: The loop never stops early.</b></summary>

**Situation.** Your agent is configured to stop when a round returns nothing new, and the logs show every question using the maximum number of rounds.

**Question.** Why, and what do you change?

**Answer.** Each round's query is different, so each search returns something new; in Step 2 all 300 questions used all three rounds. Replace "nothing new" by a test of sufficiency (a judge or an evaluator that says whether the evidence answers the question, calibrated as in Lesson 13) and keep the round cap and the deadline as the hard stop. Check the rounds-used histogram before and after.
</details>

<details>
<summary><b>Checkpoint 3: Someone proposes GraphRAG for a FAQ bot.</b></summary>

**Situation.** The corpus is 400 short FAQ entries, questions are about one entry each, and a graph index is proposed.

**Question.** What do you ask first?

**Answer.** Which failure it addresses. Questions about one entry are local, and a vector or hybrid index answers them with one search. A summary index addresses global questions, which this bot does not receive. Measure the failure the graph would fix (how often is the answer split across entries, how often is a global question asked) on a sample of real questions; if it is rare, do not build it. The arithmetic of Step 4 gives the build cost to weigh against that frequency.
</details>

---

## Key takeaways

- **What is each advanced design for?** A loop for a second hop that the question does not name, a graph step for a missing paragraph that is linked to one you have, a summary index for questions about the whole corpus, an evaluator for retrieval that returns the wrong thing.
- **Does a second search always help?** No: on 300 HotpotQA questions it lifted bridge questions from 0.498 to 0.548 and lowered comparison questions from 0.918 to 0.672, a net loss overall (0.583 to 0.573) at twice the searches.
- **When does a graph step work?** When the supporting paragraphs are linked: 88.3% of bridge pairs had a title-mention edge, 0% of comparison pairs, and the graph step raised bridge questions to 0.762 with one search.
- **Does a loop stop when nothing new appears?** Not in practice: all 300 questions used all three rounds, so the cap is the real stopping rule.
- **Is a loop honest about questions with no answer?** No: on the toy corpus it read three paragraphs and landed on the birthplace of the wrong designer, and a relevance floor of 2 did not stop it.
- **What is GraphRAG for?** Global sensemaking questions over a corpus; the paper reports comprehensiveness win rates of 72 to 83% on podcast transcripts, and an indexing run of 281 minutes for about 1 million tokens, which is why you price an index before building it.
- **How do you compare designs fairly?** By question type, at the same number of paragraphs and the same latency, with an interval on the difference; the loop's 0.743 at 9 paragraphs is compared with one search at k = 9 (0.713), not k = 5.
- **What do the costs look like?** A loop pays per query (searches and decisions), a graph or summary index pays per index build, and a global question pays one model call per community.

## Glossary: terms in one line

- **multi-hop question**: a question that needs facts from two or more documents, chained together.
- **bridge question**: a multi-hop question whose second document is reached through an entity named in the first.
- **comparison question**: a question that compares two entities, both named in the question.
- **iterative retrieval**: searching again with a query rewritten from what was just read.
- **agentic RAG**: retrieval driven by a loop with decisions, a query rewrite, a budget and a trace.
- **knowledge graph (here)**: nodes for paragraphs or entities and edges for links such as title mentions.
- **community detection**: partitioning a graph into groups of closely linked nodes (Leiden and Louvain are two algorithms).
- **community summary**: a model-written summary of one community, used to answer global questions.
- **global question**: a question about the whole corpus, such as its main themes.
- **reflection token**: a special token with which Self-RAG's model marks retrieval, relevance, support and usefulness.

---

## Further Reading & Sources

All of these were opened for this lesson.

- [From Local to Global: A Graph RAG Approach to Query-Focused Summarization (Edge et al., 2024)](https://arxiv.org/abs/2404.16130) - the abstract, the pipeline, the 600-token indexing run of 281 minutes, the graph sizes and the win rates; read from the PDF.
- [Self-RAG: Learning to Retrieve, Generate, and Critique through Self-Reflection (Asai et al., 2023)](https://arxiv.org/abs/2310.11511) - on-demand retrieval and the reflection tokens of Table 1.
- [Corrective Retrieval Augmented Generation (Yan et al., 2024)](https://arxiv.org/abs/2401.15884) - the lightweight evaluator and the actions Correct, Incorrect and Ambiguous.
- [HotpotQA: A Dataset for Diverse, Explainable Multi-hop Question Answering (Yang et al., 2018)](https://arxiv.org/abs/1809.09600) - 113k questions with supporting facts, comparison questions.
- [hotpotqa/hotpot_qa on Hugging Face](https://huggingface.co/datasets/hotpotqa/hotpot_qa) - the distractor configuration, 7,405 validation examples, CC BY-SA 4.0.
- [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) and [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the models used.
- [Lesson 12: Evaluating retrieval quality](../12-evaluating-retrieval-quality/README.md), [Lesson 13: Evaluating generation quality](../13-evaluating-generation-quality/README.md) and [Lesson 16: RAG failure modes](../16-rag-failure-modes/README.md).

---

## Next

Continue to **[16-rag-failure-modes](../16-rag-failure-modes/README.md)** to classify what goes wrong in a RAG system and which check finds it.
