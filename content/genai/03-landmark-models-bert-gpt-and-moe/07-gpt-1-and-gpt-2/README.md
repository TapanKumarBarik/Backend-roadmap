# GPT-1 and GPT-2

> **Difficulty**: Intermediate | **Estimated Time**: 45m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the GPT-1 to GPT-2 Step:**
> **The architecture barely moved; the way the model is used did.** GPT-2 small has the same twelve blocks of width 768 as GPT-1. What changed is the data (books to a web scrape), the vocabulary and context window, a size ladder from 124 million to 1.56 billion parameters, and the claim that a language model can be pointed at a task with plain text and no fine-tuning. The paper's own verdict on the quality of that claim was cautious, and so is this lesson.

---

After this lesson you can say, with numbers, what separates GPT-1 from GPT-2, rebuild the parameter counts of all five models from five small configs, and explain what "zero-shot" meant in the GPT-2 paper and how far the results went. You will also reproduce, on the real weights, one of the zero-shot tricks GPT-1's authors described.

## 1. Visual Mental Models: Two Recipes for Using a Pretrained Decoder

**GPT-1 (2018): pretrain, then fine-tune on every task**

```mermaid
flowchart TD
    A["Pretrain on BooksCorpus"] --> B["Rewrite each task as one token sequence with delimiters"]
    B --> C["Add a linear layer, fine-tune on labelled data"]
    C --> D["One fine-tuned copy per task"]
```

**GPT-2 (2019): pretrain once, then put the task in the text**

```mermaid
flowchart TD
    A["Pretrain on WebText"] --> B["Write the task and the input as text"]
    B --> C["Read the model's continuation"]
    C --> D["Same weights for every task"]
```

The GPT-2 paper ([Radford et al., 2019](https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf), Section 2) states the idea as a change of what is modelled. A single task is $p(\text{output} \mid \text{input})$. A general system should model $p(\text{output} \mid \text{input}, \text{task})$, and "language provides a flexible way to specify tasks, inputs, and outputs all as a sequence of symbols". Their examples are a translation example written as the sequence (translate to french, english text, french text) and a reading-comprehension example written as (answer the question, document, question, answer). Because the model is trained to continue text, a prompt shaped like the first half of such a sequence is a request.

### What changed, from the two papers

| | GPT-1 (Radford et al., 2018) | GPT-2 (Radford et al., 2019) |
| :--- | :--- | :--- |
| Pretraining text | BooksCorpus, "over 7,000 unique unpublished books" | WebText: outbound Reddit links with at least 3 karma, Wikipedia removed; slightly over 8 million documents, 40 GB, links up to December 2017 |
| Model sizes | one: 12 layers, 768 wide, 12 heads, 3,072-wide MLP | four: 12/24/36/48 layers, widths 768/1,024/1,280/1,600 |
| Vocabulary | byte-pair encoding with 40,000 merges | byte-level BPE, vocabulary "expanded to 50,257" |
| Context | 512 tokens | 1,024 tokens |
| Layer norm | as in the original Transformer, after each sub-layer | moved to the input of each sub-block, plus one after the final block |
| Training batch | 64 sequences of 512 tokens, 100 epochs | batch size 512 |
| Using the model | fine-tune per task: lr 6.25e-5, batch 32, 3 epochs for most tasks | no fine-tuning: the task is written in the prompt |

(The GPT-1 paper says it follows "the original transformer work", so the post-sub-layer norm is inferred from that sentence and from the GPT-2 paper's statement that it moved the norm. The weight files agree: the GPT-1 checkpoint has no final LayerNorm and the GPT-2 ones do. The GPT-1 paper does not state its parameter count.)

---

## 2. Worked Example: Rebuilding Five Parameter Counts From Five Configs

> [!NOTE]
> **This is a computation, not a story.** The "weight file" column was read from the headers of the real checkpoints (Section 3 shows how). The "formula" column is from the program below. The two agree exactly.

Using the block count from Lesson 06, $12d^2 + 13d$ per block, plus the two embedding tables, plus a final LayerNorm for GPT-2, the whole family follows from a few numbers. The program also checks the sizes against the GPT-2 paper's Table 2, and splits the gap between GPT-1 and GPT-2 small into its causes.

### Python (`gpt_family_parameter_counts.py`)

```python
def count(layers, d, positions, vocab, final_norm):
    """Parameters of a GPT-1/GPT-2 style model: embeddings, 12 d^2 + 13 d per block, optional final LayerNorm.
    The output layer reuses the token embedding, so it adds nothing."""
    block = 12 * d * d + 13 * d
    return vocab * d + positions * d + layers * block + (2 * d if final_norm else 0)


# (name, layers, width, positions, vocab, final LayerNorm?, count read from the published weight file, GPT-2 paper's Table 2)
MODELS = [
    ("GPT-1 (openai-gpt)", 12, 768, 512, 40478, False, 116_534_784, None),
    ("GPT-2 small", 12, 768, 1024, 50257, True, 124_439_808, 117),
    ("GPT-2 medium", 24, 1024, 1024, 50257, True, 354_823_168, 345),
    ("GPT-2 large", 36, 1280, 1024, 50257, True, 774_030_080, 762),
    ("GPT-2 XL", 48, 1600, 1024, 50257, True, 1_557_611_200, 1542),
]
print(f"{'model':<20}{'formula':>15}{'weight file':>15}{'diff':>6}{'paper Table 2':>15}{'file / paper':>14}")
for name, layers, d, positions, vocab, fn, file_count, paper in MODELS:
    n = count(layers, d, positions, vocab, fn)
    paper_txt = f"{paper}M" if paper else "(none)"
    ratio = f"{file_count / (paper * 1e6):.3f}" if paper else ""
    print(f"{name:<20}{n:>15,}{file_count:>15,}{n - file_count:>6}{paper_txt:>15}{ratio:>14}")

# Where does GPT-2 small's extra 7.9 million over GPT-1 come from? The 12 blocks are identical.
extra_vocab = (50257 - 40478) * 768
extra_positions = (1024 - 512) * 768
extra_norm = 2 * 768
print(f"\nGPT-2 small minus GPT-1 = {124_439_808 - 116_534_784:,}")
print(f"  larger vocabulary  (50,257 - 40,478) x 768 = {extra_vocab:>9,}")
print(f"  longer context     (1,024 - 512) x 768     = {extra_positions:>9,}")
print(f"  final LayerNorm    2 x 768                 = {extra_norm:>9,}")
print(f"  sum of the three                           = {extra_vocab + extra_positions + extra_norm:>9,}")
```

**Output:**

```text
model                       formula    weight file  diff  paper Table 2  file / paper
GPT-1 (openai-gpt)      116,534,784    116,534,784     0         (none)              
GPT-2 small             124,439,808    124,439,808     0           117M         1.064
GPT-2 medium            354,823,168    354,823,168     0           345M         1.028
GPT-2 large             774,030,080    774,030,080     0           762M         1.016
GPT-2 XL              1,557,611,200  1,557,611,200     0          1542M         1.010

GPT-2 small minus GPT-1 = 7,905,024
  larger vocabulary  (50,257 - 40,478) x 768 = 7,510,272
  longer context     (1,024 - 512) x 768     =   393,216
  final LayerNorm    2 x 768                 =     1,536
  sum of the three                           = 7,905,024
```

Three findings:

- **The formula is exact.** All five counts match the real files to the last parameter.
- **GPT-2 small is GPT-1 plus bookkeeping.** The 7,905,024 extra parameters are the larger vocabulary (7,510,272), the longer position table (393,216) and one final LayerNorm (1,536). The twelve blocks are the same size. A comparison that says "GPT-2 is bigger than GPT-1" without that decomposition hides that the small model is not a scale-up at all.
- **The paper's sizes are not the real sizes.** Table 2 of the GPT-2 paper lists 117M, 345M, 762M and 1,542M. Counting the released checkpoints gives 124.4M, 354.8M, 774.0M and 1,557.6M. OpenAI's own repository carries a note saying that "our original parameter counts were wrong due to an error (in our previous blog posts and paper)" and that small and medium had been called 117M and 345M ([README](https://github.com/openai/gpt-2/blob/master/README.md)); its model card lists the released models as 124 million, 355 million, 774 million and 1.5 billion parameters ([model card](https://github.com/openai/gpt-2/blob/master/model_card.md)). When you read a size from a paper, check it against the files.

<!-- play: genai-param-count -->

---

## 3. Real Weight Files: Counting Without Downloading

A `.safetensors` file begins with 8 bytes giving the length of a JSON header, and the header lists every tensor's name and shape. Two small HTTP range requests are enough to count a model's parameters without downloading its weights (the smallest of these files is 0.5 GB, the largest 6.4 GB). The program needs network access, so it is a plain block. One detail: the files also store the causal mask as a tensor named `attn.bias` of shape (1, 1, N, N) in every block. It is a fixed lower-triangular buffer, not a learned weight, so the count skips it.

```python
import http.client
import json
import struct
from urllib.parse import urljoin, urlsplit


def read_range(url, start, end):
    """GET only bytes start..end of a file, following the redirect to the file server."""
    for _ in range(5):
        parts = urlsplit(url)
        conn = http.client.HTTPSConnection(parts.netloc)
        conn.request("GET", parts.path + ("?" + parts.query if parts.query else ""), headers={"Range": f"bytes={start}-{end}"})
        resp = conn.getresponse()
        if resp.status in (301, 302, 303, 307, 308):
            url = urljoin(url, resp.getheader("Location"))
            continue
        return resp.read()
    raise RuntimeError("too many redirects")


def safetensors_header(repo):
    """Read only the JSON header of a .safetensors file (a few KB), not the weights."""
    url = f"https://huggingface.co/{repo}/resolve/main/model.safetensors"
    (n,) = struct.unpack("<Q", read_range(url, 0, 7))        # first 8 bytes: length of the header
    header = json.loads(read_range(url, 8, 7 + n))
    header.pop("__metadata__", None)
    return header


print(f"{'repo':<14}{'layers':>7}{'width':>7}{'positions':>10}{'vocab':>8}{'parameters':>15}{'embedding share':>17}")
for repo in ["openai-gpt", "gpt2", "gpt2-medium", "gpt2-large", "gpt2-xl"]:
    h = safetensors_header(repo)
    total = 0
    for name, t in h.items():
        if name.endswith(".attn.bias"):                     # the stored causal mask, not a learned weight
            continue
        n = 1
        for s in t["shape"]:
            n *= s
        total += n
    emb = h["tokens_embed.weight" if repo == "openai-gpt" else "wte.weight"]["shape"]
    pos = h["positions_embed.weight" if repo == "openai-gpt" else "wpe.weight"]["shape"]
    layers = len({k.split(".")[1] for k in h if k.startswith("h.")})
    print(f"{repo:<14}{layers:>7}{emb[1]:>7}{pos[0]:>10}{emb[0]:>8}{total:>15,}{100 * emb[0] * emb[1] / total:>16.1f}%")
```

**Output:**

```text
repo           layers  width positions   vocab     parameters  embedding share
openai-gpt         12    768       512   40478    116,534,784            26.7%
gpt2               12    768      1024   50257    124,439,808            31.0%
gpt2-medium        24   1024      1024   50257    354,823,168            14.5%
gpt2-large         36   1280      1024   50257    774,030,080             8.3%
gpt2-xl            48   1600      1024   50257  1,557,611,200             5.2%
```

The embedding share is the last column: 31% of GPT-2 small is the token table, and 5% of GPT-2 XL. Depth and width grow the blocks, the vocabulary does not, so scaling a model up mostly means making the blocks bigger. The heads, from each model's `config.json`, are 12, 16, 20 and 25 for the four GPT-2 sizes (12 for GPT-1), which gives 64 numbers per head in every GPT-2 size.

---

## 4. What "Zero-Shot" Showed: Scale Helped, and the Authors Said How Far It Went

Two kinds of evidence are in the GPT-2 paper, and they are easy to mix up.

**Language modeling, zero-shot.** The models were evaluated on text from standard benchmarks with no training on them. Perplexity fell with size on every dataset in Table 3. The abstract says the largest model reached the state of the art on 7 of 8 language-modeling datasets in this setting, and the table shows the exception: on the One Billion Word benchmark (1BW) the best GPT-2 perplexity was 42.16 against 21.8 for the best earlier result. The paper's abstract also claims that capacity improves performance "in a log-linear fashion across tasks". The program below fits that claim to the table's own numbers.

### Python (`gpt2_scaling_table.py`)

```python
import math

# GPT-2 paper, Table 3 (zero-shot, no fine-tuning). Sizes in millions of parameters as the paper lists them.
SIZES = [117, 345, 762, 1542]
TABLE = {
    "LAMBADA perplexity": [35.13, 15.60, 10.87, 8.63],
    "WikiText2 perplexity": [29.41, 22.76, 19.93, 18.34],
    "PTB perplexity": [65.85, 47.33, 40.31, 35.76],
    "1BW perplexity": [75.20, 55.72, 44.575, 42.16],
}
x = [math.log2(s) for s in SIZES]
print("size doublings between the four models:", [round(b - a, 2) for a, b in zip(x, x[1:])], " (total", round(x[-1] - x[0], 2), ")")
print(f"{'dataset':<22}{'117M':>8}{'1542M':>8}{'ratio':>8}{'ln-ppl slope per doubling':>28}{'R^2':>7}")
for name, ppl in TABLE.items():
    y = [math.log(p) for p in ppl]
    mx, my = sum(x) / 4, sum(y) / 4
    sxx = sum((a - mx) ** 2 for a in x)
    slope = sum((a - mx) * (b - my) for a, b in zip(x, y)) / sxx
    ss_res = sum((b - (my + slope * (a - mx))) ** 2 for a, b in zip(x, y))
    ss_tot = sum((b - my) ** 2 for b in y)
    print(f"{name:<22}{ppl[0]:>8.2f}{ppl[-1]:>8.2f}{ppl[0] / ppl[-1]:>8.2f}{slope:>28.4f}{1 - ss_res / ss_tot:>7.3f}")
```

**Output:**

```text
size doublings between the four models: [1.56, 1.14, 1.02]  (total 3.72 )
dataset                   117M   1542M   ratio   ln-ppl slope per doubling    R^2
LAMBADA perplexity       35.13    8.63    4.07                     -0.3788  0.967
WikiText2 perplexity     29.41   18.34    1.60                     -0.1279  0.978
PTB perplexity           65.85   35.76    1.84                     -0.1642  0.981
1BW perplexity           75.20   42.16    1.78                     -0.1618  0.966
```

The straight-line fit is a good description of four points per dataset (R-squared of 0.97 to 0.98) and each doubling of size cuts perplexity by a fixed *fraction*: on WikiText2 by about 12% (the natural log falls by 0.128). It is a description of four models trained one way. It says nothing about what happens at other sizes, and the paper itself notes that all models "still underfit" WebText.

**Tasks, zero-shot.** Here the evidence is thinner, and the paper is plain about it:

- **Reading comprehension (CoQA).** Greedy decoding after the document, the dialogue history and a final `A:` reached 55 F1 on the development set, which "matches or exceeds" 3 of 4 supervised baselines trained on more than 127,000 question-answer pairs.
- **Summarization (CNN and Daily Mail).** Adding `TL;DR:` after the article produced generations that "resemble summaries", but the ROUGE scores only "begin to approach" classic neural baselines and "just barely" beat picking 3 random sentences. Removing the `TL;DR:` hint cost 6.4 points, which shows that the text hint did change the behaviour.
- **Translation (WMT-14).** With example pairs in the context, English to French scored 5 BLEU, which the paper calls slightly worse than a word-by-word dictionary substitution, and French to English scored 11.5 BLEU, against 33.5 for the best unsupervised system the paper cites. The authors were surprised it worked at all, because they had filtered non-English pages out of WebText.
- **The paper's summary** of practical value: "the zero-shot performance of GPT-2 is still far from use-able".

So the defensible reading is narrow. A language model trained on web text can be steered by a text prompt toward several tasks with no gradient step, and the quality rises with size. That is the idea GPT-3 then tested at 175 billion parameters (next lesson). It is not evidence that GPT-2 was a good summarizer or translator.

---

## 5. Real Experiment: GPT-1's Sentiment Trick on Three GPT-2 Sizes

GPT-1's authors also looked at what the pretrained model could do before any fine-tuning, with hand-made scoring rules (Section 5 of their paper). For sentiment (SST-2) they appended the word "very" to the text and compared the model's probability for the next word being "positive" against "negative". The program does that with GPT-2 small, medium and large on 12 short reviews that I wrote for this lesson, six positive and six negative. The set is tiny and easy, so read it as a demonstration of the mechanism and of one bias, not as an accuracy benchmark. It needs `torch` and `transformers`.

```python
```python
import torch
import torch.nn.functional as F
from transformers import AutoTokenizer, AutoModelForCausalLM

# GPT-1 paper, Section 5: for sentiment, append the word "very" and compare the language model's
# probability of "positive" against "negative" as the next word. No training, no labels.
REVIEWS = [
    ("The plot was gripping and the acting was superb.", 1),
    ("A warm, funny film that I would happily watch again.", 1),
    ("Beautifully shot, and the ending moved me to tears.", 1),
    ("An absolute delight from the first scene to the last.", 1),
    ("Clever writing and a great cast make this a joy.", 1),
    ("One of the best movies I have seen this year.", 1),
    ("The story was dull and the dialogue was painful.", 0),
    ("A tedious mess that wasted two hours of my life.", 0),
    ("Poorly acted, badly written and far too long.", 0),
    ("I walked out halfway through because it was so boring.", 0),
    ("The jokes fall flat and the characters are lifeless.", 0),
    ("A clumsy, forgettable film with nothing to say.", 0),
]
tok = AutoTokenizer.from_pretrained("gpt2")
POS, NEG = tok.encode(" positive")[0], tok.encode(" negative")[0]
print("candidate words are single tokens:", len(tok.encode(" positive")) == 1 and len(tok.encode(" negative")) == 1)

for name in ["gpt2", "gpt2-medium", "gpt2-large"]:
    model = AutoModelForCausalLM.from_pretrained(name).eval()
    right, margins = 0, []
    for text, label in REVIEWS:
        ids = tok(text + " very", return_tensors="pt")["input_ids"]
        with torch.no_grad():
            logp = F.log_softmax(model(ids).logits[0, -1], dim=-1)
        margin = (logp[POS] - logp[NEG]).item()
        right += int((margin > 0) == bool(label))
        margins.append(margin)
    pos_m = sum(m for m, (_, y) in zip(margins, REVIEWS) if y) / 6
    neg_m = sum(m for m, (_, y) in zip(margins, REVIEWS) if not y) / 6
    print(f"{name:<12} correct {right}/12   mean margin on positive reviews {pos_m:+.2f}, on negative reviews {neg_m:+.2f}")
    print("             " + " ".join(f"{m:+.2f}" for m in margins))
```
```

**Output:**

```text
candidate words are single tokens: True
gpt2         correct 11/12   mean margin on positive reviews +2.94, on negative reviews -0.64
             +3.29 +3.11 +2.38 +3.16 +2.93 +2.77 -1.13 +0.44 -1.63 -0.32 -0.69 -0.52
gpt2-medium  correct 12/12   mean margin on positive reviews +2.98, on negative reviews -1.72
             +2.90 +2.49 +2.71 +3.67 +3.53 +2.57 -2.75 -1.17 -1.65 -0.70 -2.26 -1.80
gpt2-large   correct 12/12   mean margin on positive reviews +4.36, on negative reviews -0.85
             +4.28 +4.52 +3.91 +4.49 +5.04 +3.92 -1.59 -0.11 -0.59 -1.01 -1.34 -0.47
```

The model sizes get 11, 12 and 12 of 12 reviews right, so the accuracy is not what separates them on this set. The margins are more informative. Every model leans toward "positive": on positive reviews the mean margin is +2.9 to +4.4 nats, while on negative reviews it is only -0.6 to -1.7, and in GPT-2 small one negative review (`+0.44`) was scored positive. A bias that large is why such rules need a threshold chosen on labelled data, which is one reason GPT-1's fine-tuning step existed.

---

## 6. Practical CLI Workflows

Two quick inspections that a practitioner runs before downloading a model, and what each one can and cannot tell you.

### Workflow 1: compare the configs side by side

```bash
# one config.json per model: layers, heads, width, positions, vocabulary, activation function
python - <<'PY'
import json, urllib.request
print(f"{'repo':<13}{'layers':>7}{'heads':>6}{'width':>6}{'positions':>10}{'vocab':>7}  activation")
for repo in ["openai-gpt", "gpt2", "gpt2-medium", "gpt2-large", "gpt2-xl"]:
    with urllib.request.urlopen(f"https://huggingface.co/{repo}/resolve/main/config.json") as r:
        c = json.load(r)
    act = c.get("afn") or c.get("activation_function")
    print(f"{repo:<13}{c['n_layer']:>7}{c['n_head']:>6}{c['n_embd']:>6}{c['n_positions']:>10}{c['vocab_size']:>7}  {act}")
PY
```

**Output:**

```text
repo          layers heads width positions  vocab  activation
openai-gpt        12    12   768       512  40478  gelu
gpt2              12    12   768      1024  50257  gelu_new
gpt2-medium       24    16  1024      1024  50257  gelu_new
gpt2-large        36    20  1280      1024  50257  gelu_new
gpt2-xl           48    25  1600      1024  50257  gelu_new
```

The table is the whole architecture of the family in six columns. The depth goes 12, 24, 36, 48, the width 768, 1,024, 1,280, 1,600, the heads 12, 16, 20, 25 (always 64 numbers per head), and the context stays at 1,024 for all four GPT-2 sizes. GPT-1's row has the 512 positions and 40,478 entries already discussed. The last column is a naming difference worth a sentence: the GPT-1 config says `gelu` and the GPT-2 configs say `gelu_new`. In the Hugging Face library `gelu` is the exact GELU and `gelu_new` is its tanh approximation (read from the library's `activations.py`); the GPT-1 paper says only "Gaussian Error Linear Unit", so the table does not settle which variant the original OpenAI code computed, and this lesson does not claim one. When two configs differ in a field, find out what the field means before calling it an architecture change.

### Workflow 2: size on disk is not parameter count

```bash
# how big is each download, without downloading it: ask for the headers only
for repo in openai-gpt gpt2 gpt2-medium gpt2-large gpt2-xl; do
  size=$(curl -sIL "https://huggingface.co/$repo/resolve/main/model.safetensors" | grep -i '^x-linked-size' | head -1 | tr -dc '0-9')
  python -c "print(f'{\"$repo\":<13}{$size:>16,} bytes = {$size / 1e9:5.2f} GB = {$size / 4:>15,.0f} float32 numbers')"
done
```

**Output:**

```text
openai-gpt        478,736,214 bytes =  0.48 GB =     119,684,054 float32 numbers
gpt2              548,105,171 bytes =  0.55 GB =     137,026,293 float32 numbers
gpt2-medium     1,519,984,962 bytes =  1.52 GB =     379,996,240 float32 numbers
gpt2-large      3,247,159,078 bytes =  3.25 GB =     811,789,770 float32 numbers
gpt2-xl         6,431,829,964 bytes =  6.43 GB =   1,607,957,491 float32 numbers
```

Divide the file size by 4 (float32) and you get a number slightly larger than the parameter count of Section 3: 137,026,293 for GPT-2 small against 124,439,808. The difference is the 12 stored causal masks (12 x 1,024 x 1,024 = 12,582,912 numbers) plus the few thousand numbers' worth of JSON header. For GPT-2 XL, 1,607,957,491 numbers in the file against 1,557,611,200 parameters, a gap of 50,346,291, of which 48 masks of 1,024 x 1,024 are 50,331,648. A model card that quotes a size from the file or from a library's `numel` can therefore differ from the paper's count for reasons that are not training at all, so state which one you mean.

---

## Going deeper: tokenizers, and what the vocabulary files say

The vocabulary sizes in the table come with a detail that is easy to get wrong. The program reads the vocabulary and merge files of the two models (network needed).

```python
```python
import http.client
import json
from urllib.parse import urljoin, urlsplit


def fetch(repo, name):
    url = f"https://huggingface.co/{repo}/resolve/main/{name}"
    for _ in range(5):
        parts = urlsplit(url)
        conn = http.client.HTTPSConnection(parts.netloc)
        conn.request("GET", parts.path + ("?" + parts.query if parts.query else ""))
        resp = conn.getresponse()
        if resp.status in (301, 302, 303, 307, 308):
            url = urljoin(url, resp.getheader("Location"))
            continue
        return resp.read().decode("utf-8")
    raise RuntimeError("too many redirects")


for repo, special in [("openai-gpt", "<unk>"), ("gpt2", "<|endoftext|>")]:
    vocab = json.loads(fetch(repo, "vocab.json"))
    merges = [l for l in fetch(repo, "merges.txt").split("\n")[1:] if l.strip()]   # first line is a version header
    singles = [t for t in vocab if len(t.replace("</w>", "")) == 1]
    print(f"{repo:<11} vocabulary {len(vocab):,} = {len(merges):,} merges + {len(singles)} single-character entries + {len(vocab) - len(merges) - len(singles)} special ({special} in vocabulary: {special in vocab})")
```
```

**Output:**

```text
openai-gpt  vocabulary 40,478 = 40,000 merges + 477 single-character entries + 1 special (<unk> in vocabulary: True)
gpt2        vocabulary 50,257 = 50,000 merges + 256 single-character entries + 1 special (<|endoftext|> in vocabulary: True)
```

GPT-1's 40,478 entries are the paper's 40,000 merges plus 477 single characters plus an unknown token. GPT-2's 50,257 are 50,000 merges plus all 256 bytes plus one end-of-text token, which is what "byte-level" buys: any string can be encoded, so no unknown token exists. (Lesson 03 of the tokens track builds this.) The step from 40,478 to 50,257 entries costs 7,510,272 parameters in the embedding table, as the worked example showed.

One question this lesson leaves open is why the paper's own parameter counts were off. Neither paper nor repository says how they were produced, so no explanation is given here.

---

## Hands-on lab: count, scale, and try the pretrained model with no training

**Goal.** By the end you will have rebuilt the five parameter counts, found where GPT-2 small's extra 7.9 million parameters come from, fitted the paper's scaling claim to its own numbers, read two real weight files' headers and vocabularies, and measured the sentiment trick, including its bias.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Step 3 is standard-library Python and `curl` and needs network access. Step 4 needs `torch` and `transformers` and downloads about 5.3 GB for the three models (it ran on CPU in about 40 seconds once cached).

### Step 1: The counts

Run the program of Section 2.

### Change one thing and predict

Give GPT-2 small no final LayerNorm (change the `True` in its row to `False`). **Before you run it**, predict the value in the `diff` column of that row and what it tells you about the formula.

<details>
<summary>Answer</summary>

The formula now omits $2d = 1{,}536$ numbers, so the diff is -1,536 and nothing else moves:

```text
model                       formula    weight file  diff  paper Table 2  file / paper
GPT-1 (openai-gpt)      116,534,784    116,534,784     0         (none)              
GPT-2 small             124,438,272    124,439,808 -1536           117M         1.064
GPT-2 medium            354,823,168    354,823,168     0           345M         1.028
GPT-2 large             774,030,080    774,030,080     0           762M         1.016
GPT-2 XL              1,557,611,200  1,557,611,200     0          1542M         1.010

GPT-2 small minus GPT-1 = 7,905,024
  larger vocabulary  (50,257 - 40,478) x 768 = 7,510,272
  longer context     (1,024 - 512) x 768     =   393,216
  final LayerNorm    2 x 768                 =     1,536
  sum of the three                           = 7,905,024
```

A mismatch of exactly one small structure is how you find a missing piece when a count does not match: GPT-1's file really does have no final LayerNorm, GPT-2's does.
</details>

### Step 2: Is the scaling log-linear?

Run the program of Section 4. Which dataset has the steepest slope, and what does the slope mean in plain words (one doubling of size multiplies perplexity by what factor)? Compute the factor yourself from the printed slope with `math.exp`.

### Step 3: Read the weight files, the configs and the vocabularies

Run the program of Section 3, the two CLI workflows of Section 6 and the vocabulary program of the next section. Which of the five models has the smallest embedding share, and why? Does GPT-2 contain an unknown token? By how much does file size divided by four exceed the parameter count of the smallest model, and what explains the gap?

### Step 4: The sentiment trick

Run the program of Section 5. Then add three negative reviews that contain no obviously negative word (for example, "I kept checking my watch.") and see which model's margin falls on which side of zero. Write down your prediction first.

### Stretch

The GPT-2 paper trains all four models on the same data and finds all of them under-fit it. Use the program of Section 4 to extrapolate the LAMBADA perplexity to a model 8 times the size of GPT-2 XL (three more doublings) and say why that number should not be trusted. No solution is given.

### What you should have noticed

GPT-2 small is GPT-1's twelve blocks with a bigger vocabulary, a longer context and a different layer-norm placement, so the real step was in the data and in how the model was used. Parameter counts are arithmetic you can check, and the published sizes in the paper were off by up to 6% for the small model until the repository corrected them. The zero-shot results rose smoothly with size, but the ones that look most like products (summaries, translations) were weak, and the cheapest rule in this lesson, the sentiment trick, worked on an easy set while showing a clear bias.

---

## Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: GPT-2 small has more parameters than GPT-1 although both have 12 layers of width 768. Is that a scaling difference?</b></summary>

**No.** The 7,905,024 extra parameters are the larger vocabulary (50,257 against 40,478 entries, 7,510,272 numbers), the longer position table (1,024 against 512, 393,216 numbers) and one final LayerNorm (1,536). The blocks are the same size. The real scale-up begins at GPT-2 medium, which doubles the depth and widens the model to 1,024.
</details>

<details>
<summary><b>Checkpoint 2: Why can you not compare GPT-1's fine-tuned results with GPT-2's zero-shot results as if they were one scoreboard?</b></summary>

**They answer different questions.** GPT-1 was fine-tuned on each labelled task, so its scores say how good a pretrained start is after training on that task's data. GPT-2's zero-shot scores say what the pretrained model does when the task is only written in the prompt. The two papers also use different datasets, and GPT-2's own authors call its zero-shot summarization "rudimentary".
</details>

<details>
<summary><b>Checkpoint 3: The sentiment rule got 12 of 12 right for two of the models. What would you check before trusting it on real data?</b></summary>

**The bias and the threshold:** the mean margin was far from symmetric (positive reviews about +3, negative about -1), so a zero threshold favours "positive". Use labelled data to choose the threshold, test on reviews with no sentiment words, and measure on far more than 12 examples.
</details>

---

## Key takeaways

- **What stayed the same between GPT-1 and GPT-2 small?** Twelve blocks of width 768 with 12 heads: a block has the same 7,087,872 parameters in both.
- **Where do GPT-2 small's extra 7,905,024 parameters over GPT-1 come from?** The larger vocabulary (7,510,272), the longer position table (393,216) and one final LayerNorm (1,536).
- **How big are the four GPT-2 models?** Counted from the released files: 124,439,808, 354,823,168, 774,030,080 and 1,557,611,200, while the paper's Table 2 lists 117M, 345M, 762M and 1,542M and OpenAI's repository says the original counts were wrong.
- **What is the GPT-2 paper's idea of zero-shot?** Model $p(\text{output} \mid \text{input}, \text{task})$ by writing the task in the text, with no fine-tuning, so one set of weights serves every task.
- **How did zero-shot quality change with size?** Perplexity fell on every dataset of Table 3, and a straight line in log-size fits four points per dataset with R-squared 0.97 to 0.98 (WikiText2 perplexity fell about 12% per doubling).
- **How good were the zero-shot task results?** CoQA 55 F1 beat 3 of 4 supervised baselines, but summarization barely beat 3 random sentences, English to French was 5 BLEU, and the authors called it far from usable.
- **What is the vocabulary of each model made of?** GPT-1: 40,000 merges, 477 characters and an unknown token (40,478); GPT-2: 50,000 merges, 256 bytes and an end-of-text token (50,257).

## Glossary: terms in one line

- **zero-shot**: using a model on a task with no examples and no training on that task, only an instruction or a task-shaped prompt.
- **fine-tuning**: continuing training of a pretrained model on labelled data for one task.
- **WebText**: GPT-2's training set, about 8 million web pages (40 GB) reached through Reddit links with at least 3 karma.
- **byte-level BPE**: byte-pair encoding that starts from the 256 byte values, so every string can be encoded and no unknown token is needed.
- **pre-norm**: layer normalization applied to the input of each sub-block, as GPT-2 does, instead of after it.
- **safetensors header**: the JSON at the start of a weight file that lists every tensor's name and shape, enough to count parameters without the weights.
- **log-linear scaling**: an improvement that is a straight line when plotted against the logarithm of the model size.

---

## Further Reading & Sources

- [Improving Language Understanding by Generative Pre-Training (Radford et al., 2018)](https://cdn.openai.com/research-covers/language-unsupervised/language_understanding_paper.pdf) - GPT-1: BooksCorpus, 12 layers, 768 dimensions, 3,072-wide MLP, 40,000 BPE merges, fine-tuning details, and the zero-shot heuristics of Section 5.
- [Language Models are Unsupervised Multitask Learners (Radford et al., 2019)](https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf) - GPT-2: WebText (Section 2.1), the architecture changes and Table 2 (Section 2.3), Table 3 and the task sections 3.5 to 3.7.
- [openai/gpt-2 README](https://github.com/openai/gpt-2/blob/master/README.md) - the note about the original parameter counts.
- [openai/gpt-2 model card](https://github.com/openai/gpt-2/blob/master/model_card.md) - the model date, February 2019, and the four released sizes.
- [`gpt2` on the Hugging Face Hub](https://huggingface.co/gpt2/tree/main) and [`openai-gpt`](https://huggingface.co/openai-gpt/tree/main) - the `config.json`, `model.safetensors`, `vocab.json` and `merges.txt` files read in the lab.

---

## Next

Continue to **[08-gpt-3-and-in-context-learning](../08-gpt-3-and-in-context-learning/README.md)** to see what happened when the same recipe was scaled to 175 billion parameters and the task was written as examples inside the prompt.
