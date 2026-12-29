# WordPiece and SentencePiece

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Language-Agnostic Tokenization:**
> **Never assume whitespace separates words, and never assume a tokenizer round-trips your text.** Classical BPE and WordPiece pipelines relied on splitting on spaces first, which breaks on languages written without them (Chinese, Japanese, Thai). **SentencePiece** works on the raw character stream and escapes each space as a visible meta-symbol (`▁`, U+2581), so decoding is a plain join. Whether a given model is actually lossless depends on its configuration: Section 3 measures a Llama-family model that is, and T5's that is not.

---

## 1. Visual Mental Models: The Three Modern Tokenizer Families

The deep learning industry has consolidated around three major subword tokenization frameworks:

```mermaid
flowchart TD
    BPE["1. BPE / byte-level BPE: merge the most frequent pair<br/>Leading space fused to the next word - GPT-2, GPT-4 (cl100k_base), Llama 3"] --> WP["2. WordPiece: merge by a likelihood-style score<br/>Continuation prefix '##' - BERT and its relatives"]
    WP --> SP["3. SentencePiece: a toolkit that trains BPE or unigram directly on raw text<br/>Space escaped as a visible meta-symbol - T5, Llama 1 and 2"]
```

---

## 2. Structural Comparison Matrix

| Feature | BPE (Byte-Pair Encoding) | WordPiece (Google) | SentencePiece (Language-Agnostic) |
| :--- | :--- | :--- | :--- |
| **Pioneering Paper** | Sennrich et al. (2015) for NLP | Schuster & Nakajima (2012) | Kudo & Richardson (2018) |
| **Selection Metric** | Highest pair frequency: $\text{Count}(A, B)$ | Pair score: $\frac{\text{Count}(A, B)}{\text{Count}(A) \times \text{Count}(B)}$ ([Hugging Face course](https://huggingface.co/learn/llm-course/chapter6/6)) | Either of the two, chosen when training: BPE frequency or a unigram language model |
| **Whitespace Treatment** | Bound to token start (`" apple"`) | Pre-split by spaces; the spaces are discarded | **Escaped as a visible symbol**: `▁` (`U+2581`) |
| **Subword Continuation Syntax** | None (a leading space marks a word start) | `##` prefix (e.g. `['token', '##ization']`) | `▁` marks the start of a word; its absence marks a continuation |
| **Requires Language Pre-Segmenter?** | Yes (Regex / Whitespace) | Yes (Whitespace / Punctuation) | **No** (Direct raw character/byte stream input) |
| **Lossless Reversibility?** | Byte-level BPE: yes (the pieces are the bytes) | No: spacing and case are lost | **By design a plain join**, but only if the model's normalizer leaves your text alone (T5's does not; see Section 3) |

---

## 3. SentencePiece: Spaces Become Part of the Text

Traditional tokenizers treat whitespace as a delimiter and throw it away:

```
Input:        "Hello,    world!"   (four spaces)
Split tokens: ["Hello", ",", "world", "!"]
Reconstruct:  "Hello , world !" or "Hello, world!"   <-- the original spacing cannot be recovered
```

SentencePiece escapes each space as `▁` (**U+2581, Lower One Eighth Block**) and tokenizes the whole string. Its README says this ensures "that detokenization is a simple, lossless string join operation". Real output from a Llama-family model (checked with `sentencepiece` 0.2.3):

```
Input:   "Hello,    world!"
Pieces:  ['▁Hello', ',', '▁▁▁', '▁world', '!']
Decoded: "Hello,    world!"     <-- identical
```

Two details in that output: the model adds one **dummy prefix** space at the start (`▁Hello`), which decoding drops, and the three spaces became the piece `▁▁▁`.

**But "lossless" is a property of the model's configuration, not of SentencePiece alone.** T5's model applies an NFKC-style normalizer and removes extra whitespace by default. Same input, T5's `spiece.model`:

```
Input:   "Hello,    world!"
Pieces:  ['▁Hello', ',', '▁world', '!']
Decoded: "Hello, world!"        <-- the extra spaces are gone, and a newline would be too
```

(Section 6 reproduces both. In the model files, the Llama-family model uses the `identity` normalizer with `remove_extra_whitespaces` off and byte fallback on, which is why newlines survive as `<0x0A>`; T5 uses `nmt_nfkc` with `remove_extra_whitespaces` on.) Whether that matters depends on your task: for code, where indentation counts, it does.

---

## 4. Worked Example: Japanese Text on an English-Centric Vocabulary

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** A support tool sends customer messages to a model whose SentencePiece vocabulary has 32,000 entries and was built mostly from English text. A Japanese message and its English counterpart are meant to cost about the same. The numbers below are **measured**, with the Llama-family 32,000-entry SentencePiece model (`hf-internal-testing/llama-tokenizer`, `sentencepiece` 0.2.3) and `tiktoken` 0.14.0, on one Japanese sentence of 43 characters and an English sentence of 93 characters that says roughly the same thing (my translation; one sample, not a benchmark):

| Tokenizer | Japanese (43 chars, 129 UTF-8 bytes) | English (93 chars) | Ratio |
| :--- | ---: | ---: | ---: |
| Llama-family SentencePiece, 32,000 entries | 54 tokens | 19 tokens | 2.8x |
| `cl100k_base` (100,256 ordinary tokens) | 43 tokens | 19 tokens | 2.3x |
| `o200k_base` (about 200,000 entries) | 25 tokens | 19 tokens | 1.3x |

Look inside the 54 tokens. Fifteen of them are byte-fallback pieces such as `<0xE5>`, `<0xB1>`, `<0x8A>`: five kanji that had no entry were spelled out as three UTF-8 bytes each (5 x 3 = 15), while the common characters have one piece each. Characters with no entry cost three tokens.

```mermaid
sequenceDiagram
    autonumber
    participant User as Japanese user
    participant Tok as 32k tokenizer
    participant Model as Model

    User->>Tok: 43-character message
    Note over Tok: 28 characters have a piece, 5 do not (3 byte tokens each), plus 1 dummy prefix
    Tok->>Model: 54 tokens (English equivalent: 19)
    Note over Model: Cost and generation time grow with token count
```

**The arithmetic.** If price and generation time are proportional to token count, the same request costs 54 / 19 = **2.8 times** as much in tokens in Japanese as in English on this tokenizer, and 25 / 19 = 1.3 times on `o200k_base`. The context window holds fewer Japanese characters too. Token counts for one sentence are not a language-wide rate; measure on your own text.

### What Went Wrong, and the Fix

- **The flaw**: the vocabulary was built mostly from English, so frequent English words get one token and many CJK characters get none. Lesson 14 measures this across languages.
- **Mitigations**:
  1. Measure tokens per character for each target language on real messages *before* choosing a model or a price.
  2. Prefer a tokenizer with a larger multilingual vocabulary (the table shows the same text at 54, 43 and 25 tokens).
  3. Budget context and cost per language, not with one English-based rule of thumb.
---

## 5. Runnable Python Example: Reversible Detokenization

The program below uses only the standard library, so the Run button on it runs it in your browser. The output shown was produced by running it.

### Python (`subword_reconstruction.py`, with a WordPiece matcher and both detokenizers)

```python
from typing import List, Set

META = chr(0x2581)  # "▁" (U+2581 LOWER ONE EIGHTH BLOCK), SentencePiece's visible space

# A handful of entries from bert-base-uncased's vocab.txt (30,522 entries): enough for the demo.
BERT_SUBSET: Set[str] = {"token", "##ization", "tensor", "##flow", "em", "##bed", "##ding", "##s", "playing", "with"}


def wordpiece_tokenize(word: str, vocab: Set[str]) -> List[str]:
    """Greedy longest-match-first, as WordPiece does at inference time."""
    pieces, start = [], 0
    while start < len(word):
        end, found = len(word), None
        while start < end:
            candidate = word[start:end] if start == 0 else "##" + word[start:end]
            if candidate in vocab:
                found = candidate
                break
            end -= 1
        if found is None:
            return ["[UNK]"]
        pieces.append(found)
        start = end
    return pieces


def wordpiece_detokenize(tokens: List[str]) -> str:
    """Glue '##' pieces onto the previous word and put one space between words."""
    words: List[str] = []
    for token in tokens:
        if token.startswith("##") and words:
            words[-1] += token[2:]
        else:
            words.append(token)
    return " ".join(words)


def sentencepiece_detokenize(pieces: List[str]) -> str:
    """Concatenate, turn the meta symbol back into a space, drop the one dummy space added at the start."""
    text = "".join(pieces).replace(META, " ")
    return text[1:] if text.startswith(" ") else text


if __name__ == "__main__":
    print("=== WORDPIECE (greedy longest match) ===")
    for word in ["tokenization", "tensorflow", "embeddings", "playing"]:
        print(f"  {word:<13} -> {wordpiece_tokenize(word, BERT_SUBSET)}")
    tokens = ["playing", "with", "tensor", "##flow"]
    print("  Tokens:  ", tokens)
    print("  Decoded: ", wordpiece_detokenize(tokens))

    original = "Hello,    world!"  # four spaces
    bert_like = ["hello", ",", "world", "!"]  # WordPiece pre-splits on spaces and punctuation, then lowercases
    print("\n=== WORDPIECE LOSES THE SPACING ===")
    print("  Original: ", repr(original))
    print("  Decoded:  ", repr(wordpiece_detokenize(bert_like)))

    # The pieces a Llama-family SentencePiece model produced for the same text (checked with sentencepiece 0.2.3).
    pieces = [META + "Hello", ",", META * 3, META + "world", "!"]
    print("\n=== SENTENCEPIECE (Llama-family model) ===")
    print("  Pieces:  ", pieces)
    print("  Decoded: ", repr(sentencepiece_detokenize(pieces)))
    print("  Identical to the original:", sentencepiece_detokenize(pieces) == original)
```

**Output:**

```text
=== WORDPIECE (greedy longest match) ===
  tokenization  -> ['token', '##ization']
  tensorflow    -> ['tensor', '##flow']
  embeddings    -> ['em', '##bed', '##ding', '##s']
  playing       -> ['playing']
  Tokens:   ['playing', 'with', 'tensor', '##flow']
  Decoded:  playing with tensorflow

=== WORDPIECE LOSES THE SPACING ===
  Original:  'Hello,    world!'
  Decoded:   'hello , world !'

=== SENTENCEPIECE (Llama-family model) ===
  Pieces:   ['▁Hello', ',', '▁▁▁', '▁world', '!']
  Decoded:  'Hello,    world!'
  Identical to the original: True
```

The WordPiece subset lists entries that really are in `bert-base-uncased`'s `vocab.txt` (checked). Note that `playing` is itself an entry there, so BERT does not split it into `play` and `##ing`.

---

## 6. Practical CLI Workflows

Compare how two real SentencePiece models treat spaces, a newline and Japanese text. This downloads two small model files from the Hugging Face Hub (about 0.8 MB and 0.5 MB) and needs `pip install sentencepiece`:

```bash
python -c "
import urllib.request, tempfile, os
import sentencepiece as spm

MODELS = {
    't5': 'https://huggingface.co/google-t5/t5-small/resolve/main/spiece.model',
    'llama': 'https://huggingface.co/hf-internal-testing/llama-tokenizer/resolve/main/tokenizer.model',
}
for name, url in MODELS.items():
    path = os.path.join(tempfile.gettempdir(), name + '.spm')
    urllib.request.urlretrieve(url, path)
    sp = spm.SentencePieceProcessor(model_file=path)
    print(name, '(vocab', sp.get_piece_size(), ')')
    for text in ['Hello,    world!', 'a\nb']:
        pieces = sp.encode(text, out_type=str)
        decoded = sp.decode(pieces)
        print('  ', repr(text), pieces, '->', repr(decoded), 'identical' if decoded == text else 'DIFFERENT')
"
```

**Expected Output:**
```
t5 (vocab 32000 )
   'Hello,    world!' ['▁Hello', ',', '▁world', '!'] -> 'Hello, world!' DIFFERENT
   'a\nb' ['▁', 'a', '▁', 'b'] -> 'a b' DIFFERENT
llama (vocab 32000 )
   'Hello,    world!' ['▁Hello', ',', '▁▁▁', '▁world', '!'] -> 'Hello,    world!' identical
   'a\nb' ['▁a', '<0x0A>', 'b'] -> 'a\nb' identical
```

Read the output rather than trusting the lesson: if either model file moves or changes, the pieces will too.

---

## Going deeper: three small decisions that change what a tokenizer can do

The lesson's table compares the families by name. The differences come down to three concrete decisions, each of which the lab lets you run.

1. **What to merge.** BPE picks the most frequent pair. WordPiece divides that frequency by the frequencies of the two parts, so a pair of very common pieces no longer wins just because both parts are common. The score is $\text{count}(AB) / (\text{count}(A) \times \text{count}(B))$.
2. **What to do at inference.** WordPiece does not replay merges. It takes the longest vocabulary entry that matches at the start of the word, then repeats on the rest. If any piece cannot be matched, the *whole word* becomes `[UNK]`. That is fast and simple, and it has two consequences: one odd character can erase a whole word, and "longest first" is not "fewest pieces".
3. **What to do with spaces and unusual characters.** SentencePiece turns spaces into `▁` and works on the raw string, so decoding is a join, but *what survives* depends on the model's normalizer and on its fallback (bytes or an unknown token). Two real models, T5's and a Llama-family one, make opposite choices.

### Open the real files: a BERT vocabulary and two SentencePiece models

A tokenizer is a file, and the quickest way to understand a family is to read the file. Two short programs follow (`huggingface_hub`, `sentencepiece` 0.2.3 with `protobuf`; the model files are public repositories and need no login; one run, this machine).

**BERT's `vocab.txt` and how greedy longest match behaves on it.** `bert-base-uncased` ships a plain text file with one entry per line. Count what is in it, then run the lesson's greedy matcher and the lesson's fewest-pieces search over every distinct word of the Python reference text (the same `pydoc_data.topics` text as lessons 02 and 04, lowercased, words made of the letters a to z).

```python
import re
from collections import Counter
from huggingface_hub import hf_hub_download
from pydoc_data.topics import topics

path = hf_hub_download("bert-base-uncased", "vocab.txt")
vocab_list = open(path, encoding="utf-8").read().split("\n")
if vocab_list[-1] == "":
    vocab_list.pop()
vocab = set(vocab_list)
cont = [t for t in vocab_list if t.startswith("##")]
unused = [t for t in vocab_list if re.fullmatch(r"\[unused\d+\]", t)]
single = [t for t in vocab_list if len(t) == 1]
print(f"vocab.txt: {len(vocab_list):,} lines, {len(vocab):,} distinct")
print(f"  continuation pieces (##...): {len(cont):,}   [unusedN] slots: {len(unused)}   one-character entries: {len(single):,}")
print(f"  longest entries: {sorted(vocab_list, key=len)[-3:]}")


def greedy(word):
    pieces, start = [], 0
    while start < len(word):
        end, found = len(word), None
        while start < end:
            cand = word[start:end] if start == 0 else "##" + word[start:end]
            if cand in vocab:
                found = cand
                break
            end -= 1
        if found is None:
            return None
        pieces.append(found)
        start = end
    return pieces


def fewest(word):
    best = [0] + [10**9] * len(word)
    for end in range(1, len(word) + 1):
        for start in range(end):
            cand = word[start:end] if start == 0 else "##" + word[start:end]
            if cand in vocab:
                best[end] = min(best[end], best[start] + 1)
    return best[-1]


text = "\n".join(topics[n] for n in sorted(topics)).lower()
words = Counter(re.findall(r"[a-z]+", text))
longer, unk, whole, examples = 0, 0, 0, []
for w in words:
    g = greedy(w)
    if g is None:
        unk += 1
        continue
    whole += len(g) == 1
    if len(g) > fewest(w):
        longer += 1
        if len(examples) < 4:
            examples.append((w, g))
print()
print(f"{len(words):,} distinct lowercase words in the reference text ({sum(words.values()):,} occurrences)")
print(f"  one piece (a whole entry): {whole:,}   [UNK]: {unk}   greedy longer than the minimum: {longer}")
for w, g in examples:
    print(f"    {w} -> {g}")
```

**Output:**

```text
vocab.txt: 30,522 lines, 30,522 distinct
  continuation pieces (##...): 5,828   [unusedN] slots: 994   one-character entries: 997
  longest entries: ['interdisciplinary', 'telecommunication', 'telecommunications']

3,197 distinct lowercase words in the reference text (69,428 occurrences)
  one piece (a whole entry): 2,255   [UNK]: 0   greedy longer than the minimum: 7
    aenter -> ['ae', '##nte', '##r']
    tbreak -> ['tb', '##rea', '##k']
    pprint -> ['pp', '##rin', '##t']
    lexically -> ['lexi', '##cal', '##ly']
```

Of the 30,522 entries, 5,828 are `##` continuations, 994 are placeholder entries named `[unused0]` to `[unused993]` and 997 are single characters. All 26 lowercase letters exist both bare and as `##` continuations (checked), which is why a word made only of those letters never becomes `[UNK]`: the worst case is a word spelled letter by letter. Of 3,197 distinct words, 2,255 (71%) are a single entry. The other 942 split into pieces, and for 7 of them (0.2%) greedy longest match uses more pieces than necessary: `aenter` becomes `ae` + `##nte` + `##r`, three pieces, although `a` + `##enter` is a two-piece spelling (both are entries in this vocabulary, checked). The four examples above were also checked against the real `BertTokenizer` from `transformers` 5.27.1 and it returns the same pieces. So the effect of Step 2 is real but rare on English text; the cost is that the split of a rare word is decided by whichever long entry happens to match first, not by anything meaningful, as `lexically` into `lexi` + `##cal` + `##ly` shows.

**What is inside a SentencePiece model.** The `.model` file is a protocol buffer. Reading it shows every decision the lesson described, as data.

```python
import os
import tempfile
import urllib.request
from collections import Counter

import sentencepiece as spm
from sentencepiece import sentencepiece_model_pb2 as pb

URLS = {
    "t5": "https://huggingface.co/google-t5/t5-small/resolve/main/spiece.model",
    "llama": "https://huggingface.co/hf-internal-testing/llama-tokenizer/resolve/main/tokenizer.model",
}
KIND = {1: "normal", 2: "unknown", 3: "control", 4: "user-defined", 5: "unused", 6: "byte"}
for name, url in URLS.items():
    path = os.path.join(tempfile.gettempdir(), name + ".spm")
    if not os.path.exists(path):
        urllib.request.urlretrieve(url, path)
    proto = pb.ModelProto()
    proto.ParseFromString(open(path, "rb").read())
    spec, norm = proto.trainer_spec, proto.normalizer_spec
    kinds = Counter(KIND[p.type] for p in proto.pieces)
    normal = [p.piece for p in proto.pieces if p.type == 1]
    starts = sum(p.startswith("\u2581") for p in normal)
    print(f"{name}: model_type={pb.TrainerSpec.ModelType.Name(spec.model_type)}, "
          f"vocab_size={spec.vocab_size}, byte_fallback={spec.byte_fallback}")
    print(f"   normalizer={norm.name!r}, add_dummy_prefix={norm.add_dummy_prefix}, "
          f"remove_extra_whitespaces={norm.remove_extra_whitespaces}")
    print(f"   piece kinds: {dict(kinds)}")
    print(f"   normal pieces starting with the space mark: {starts:,} of {len(normal):,}")
    print(f"   first normal pieces: {normal[:6]}")
```

**Output:**

```text
t5: model_type=UNIGRAM, vocab_size=32000, byte_fallback=False
   normalizer='nmt_nfkc', add_dummy_prefix=True, remove_extra_whitespaces=True
   piece kinds: {'control': 2, 'unknown': 1, 'normal': 31997}
   normal pieces starting with the space mark: 21,987 of 31,997
   first normal pieces: ['▁', 'X', '.', ',', 's', '▁the']
llama: model_type=BPE, vocab_size=32000, byte_fallback=True
   normalizer='identity', add_dummy_prefix=True, remove_extra_whitespaces=False
   piece kinds: {'unknown': 1, 'control': 2, 'byte': 256, 'normal': 31741}
   normal pieces starting with the space mark: 16,409 of 31,741
   first normal pieces: ['▁▁', '▁t', 'er', 'in', '▁a', 'en']
```

The two files confirm, from their own settings rather than from behaviour, what Section 3 measured. T5's model is a unigram model (lesson 06) with the `nmt_nfkc` normalizer, `remove_extra_whitespaces=True` and no byte fallback, so there is no way to spell an unseen character and it becomes the unknown piece. The Llama-family model is a BPE model with the `identity` normalizer, whitespace left alone and 256 byte pieces, which is how it spells any character that has no entry. Both have exactly 32,000 pieces, but they spend them differently: 256 slots of the Llama-family vocabulary are byte pieces, so it has 31,741 ordinary pieces against 31,997 in T5's, and 16,409 of the Llama-family ordinary pieces start with the space mark against 21,987 in T5. (Loaded through `transformers` 5.27.1, `google-t5/t5-small` reports 32,100 entries: 100 `<extra_id_N>` sentinel tokens are added on top of this file.) The first ordinary pieces of the Llama-family model, `▁▁`, `▁t`, `er`, `in`, are its first merges in order, the same whitespace-and-frequent-letters pattern you saw in the byte-level BPE of lesson 04.

---

## Hands-on lab: score pairs, match greedily, round-trip two real tokenizers

**Goal.** By the end you will have scored merge candidates both ways and seen WordPiece prefer a different pair from BPE, found a word that greedy longest match splits into more pieces than necessary and one it turns into `[UNK]`, tested which of eight awkward strings survive a round trip through T5's and a Llama-family tokenizer, and compared token counts on English, Japanese and Hindi.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Steps 3 and 4 need `pip install sentencepiece tiktoken` and download two small model files (about 0.8 MB and 0.5 MB) from the Hugging Face Hub the first time. `sentencepiece` 0.2.3 and `tiktoken` 0.14.0 produced the outputs.

### Step 1: Two ways to rank the same pairs

A small corpus of five words with their frequencies, in WordPiece's starting form (first letter bare, later letters marked `##`).

```python
from collections import Counter

WORDS = {"hug": 10, "pug": 5, "pun": 12, "bun": 4, "hugs": 5}   # word: how often it occurs   (try "hugs": 20)


def start_state():
    """WordPiece style: first letter bare, later letters marked ##."""
    return [([w[0]] + ["##" + c for c in w[1:]], f) for w, f in WORDS.items()]


def stats(corpus):
    unit, pair = Counter(), Counter()
    for symbols, f in corpus:
        for s in symbols:
            unit[s] += f
        for p in zip(symbols, symbols[1:]):
            pair[p] += f
    return unit, pair


unit, pair = stats(start_state())
rows = []
for (a, b), n in pair.items():
    rows.append((n, n / (unit[a] * unit[b]), (a, b)))

print("by frequency (BPE):")
for n, score, p in sorted(rows, reverse=True)[:4]:
    print(f"  {p!s:18} count {n:>2}   score {n}/({unit[p[0]]}*{unit[p[1]]}) = {score:.4f}")
print("by score (WordPiece):")
for n, score, p in sorted(rows, key=lambda r: r[1], reverse=True)[:4]:
    print(f"  {p!s:18} count {n:>2}   score {n}/({unit[p[0]]}*{unit[p[1]]}) = {score:.4f}")
```

**Output:**

```text
by frequency (BPE):
  ('##u', '##g')     count 20   score 20/(36*20) = 0.0278
  ('p', '##u')       count 17   score 17/(17*36) = 0.0278
  ('##u', '##n')     count 16   score 16/(36*16) = 0.0278
  ('h', '##u')       count 15   score 15/(15*36) = 0.0278
by score (WordPiece):
  ('##g', '##s')     count  5   score 5/(20*5) = 0.0500
  ('h', '##u')       count 15   score 15/(15*36) = 0.0278
  ('##u', '##g')     count 20   score 20/(36*20) = 0.0278
  ('p', '##u')       count 17   score 17/(17*36) = 0.0278
```

BPE's first choice is `##u` + `##g` (count 20), a pair that is frequent mostly because `##u` is everywhere (36 occurrences). WordPiece's choice is `##g` + `##s` with only 5 occurrences: `##s` occurs only after `##g`, so whenever you see one you also see the other, and the score $5 / (20 \times 5) = 0.05$ is the highest. Different rule, different first merge, therefore a different vocabulary.

### Change one thing and predict

Change the weight of `hugs` from 5 to 20 (the comment on the `WORDS` line shows how). **Before you run it**, predict two things: does WordPiece still pick `##g` + `##s` first, and what happens to its score?

<details>
<summary>Answer</summary>

by frequency (BPE):
  ('##u', '##g')     count 35   score 35/(51*35) = 0.0196
  ('h', '##u')       count 30   score 30/(30*51) = 0.0196
  ('##g', '##s')     count 20   score 20/(35*20) = 0.0286
  ('p', '##u')       count 17   score 17/(17*51) = 0.0196
by score (WordPiece):
  ('##g', '##s')     count 20   score 20/(35*20) = 0.0286
  ('h', '##u')       count 30   score 30/(30*51) = 0.0196
  ('##u', '##g')     count 35   score 35/(51*35) = 0.0196
  ('p', '##u')       count 17   score 17/(17*51) = 0.0196

Yes, WordPiece still picks `##g` + `##s`, but its score fell from 0.0500 to 0.0286, because `##g` is now much more common (35 occurrences) and the score divides by that. BPE still picks `##u` + `##g`, now with a count of 35. The two rules keep disagreeing: one is rewarded by how often the parts appear together, the other by how little they appear apart.
</details>

### Step 2: Greedy longest match

The lesson's WordPiece matcher, run on the words of its demo plus three awkward ones, next to a dynamic-programming search for the fewest possible pieces.

```python
def wordpiece(word, vocab):
    """Greedy longest match first, as in the lesson; one unmatched piece makes the whole word [UNK]."""
    pieces, start = [], 0
    while start < len(word):
        end, found = len(word), None
        while start < end:
            cand = word[start:end] if start == 0 else "##" + word[start:end]
            if cand in vocab:
                found = cand
                break
            end -= 1
        if found is None:
            return ["[UNK]"]
        pieces.append(found)
        start = end
    return pieces


def fewest_pieces(word, vocab):
    """Dynamic programming: the smallest number of vocabulary pieces that spell the word."""
    best = [0] + [10**9] * len(word)
    for end in range(1, len(word) + 1):
        for start in range(end):
            cand = word[start:end] if start == 0 else "##" + word[start:end]
            if cand in vocab:
                best[end] = min(best[end], best[start] + 1)
    return best[-1]


BERT_SUBSET = {"token", "##ization", "play", "##ing", "playing", "##s"}
for w in ["tokenization", "playings", "playing", "tokenizationq", "xyz"]:
    print(f"{w:14} -> {wordpiece(w, BERT_SUBSET)}")

toy = {"ab", "a", "##bcd", "##c", "##d"}
print()
got = wordpiece("abcd", toy)
print(f"'abcd' with {sorted(toy)}:")
print(f"  greedy longest match: {got} ({len(got)} pieces); the fewest possible is {fewest_pieces('abcd', toy)}")
```

**Output:**

```text
tokenization   -> ['token', '##ization']
playings       -> ['playing', '##s']
playing        -> ['playing']
tokenizationq  -> ['[UNK]']
xyz            -> ['[UNK]']

'abcd' with ['##bcd', '##c', '##d', 'a', 'ab']:
  greedy longest match: ['ab', '##c', '##d'] (3 pieces); the fewest possible is 2
```

`tokenizationq` has one unmatchable tail, so the whole word becomes `[UNK]`, including the perfectly good `token` and `##ization`. For `abcd` the vocabulary has a two-piece spelling (`a` + `##bcd`), but "longest first" grabs `ab` and is then forced into `##c` and `##d`. This is the same family of effect as greedy BPE in Lesson 03: a fast rule that is consistent with training, not a search for the best split.

### Step 3: Round-trip real models

Encode each awkward string to IDs (what a model would see), decode the IDs, and compare. Note the `sp.decode(sp.encode(text))` form: encoding to *strings* (`out_type=str`) returns the original characters for unknown pieces and would hide the loss.

```python
import os
import tempfile
import urllib.request

import sentencepiece as spm

URLS = {
    "t5": "https://huggingface.co/google-t5/t5-small/resolve/main/spiece.model",
    "llama": "https://huggingface.co/hf-internal-testing/llama-tokenizer/resolve/main/tokenizer.model",
}
models = {}
for name, url in URLS.items():
    path = os.path.join(tempfile.gettempdir(), name + ".spm")
    if not os.path.exists(path):
        urllib.request.urlretrieve(url, path)
    models[name] = spm.SentencePieceProcessor(model_file=path)

samples = {
    "double space": "a  b",
    "newline": "a\nb",
    "tab": "a\tb",
    "indented code": "if x:\n    return 1",
    "leading space": " hello",
    "literal U+2581": "a" + chr(0x2581) + "b",
    "emoji": "ok " + chr(0x1F680),
    "Japanese": "今日は",
}
for label, text in samples.items():
    row = []
    for name, sp in models.items():
        decoded = sp.decode(sp.encode(text))          # encode to IDs, as a model would see them
        row.append(f"{name}: {'same' if decoded == text else repr(decoded)}")
    print(f"{label:15} " + " | ".join(row))
```

**Output:**

```text
double space    t5: 'a b' | llama: same
newline         t5: 'a b' | llama: same
tab             t5: 'a b' | llama: same
indented code   t5: 'if x: return 1' | llama: same
leading space   t5: 'hello' | llama: same
literal U+2581  t5: 'a b' | llama: 'a b'
emoji           t5: 'ok  ⁇ ' | llama: same
Japanese        t5: ' ⁇ ' | llama: same
```

T5 loses the second space, the newline, the tab and the indentation (everything collapses to single spaces, so `if x:\n    return 1` becomes `if x: return 1`), drops a leading space, and turns the emoji and the Japanese text into `⁇`, its unknown token. The Llama-family model preserves all of them, using byte pieces where it has no entry (`<0x0A>` for a newline, `<0xF0>` and its three neighbours for the emoji). Both treat a literal `▁` in the input as a space, because the escape symbol cannot be told apart from an escaped space: "lossless" has a corner even in the lossless model.

### Step 4: Token counts

On your machine: the same three sentences, counted by the Llama-family SentencePiece model and by two tiktoken encodings.

```python
import os
import tempfile

import sentencepiece as spm
import tiktoken

llama = spm.SentencePieceProcessor(model_file=os.path.join(tempfile.gettempdir(), "llama.spm"))   # downloaded in Step 1
cl100k = tiktoken.get_encoding("cl100k_base")
o200k = tiktoken.get_encoding("o200k_base")

samples = {
    "English": "The capital of Japan is Tokyo, and it is a very large city.",
    "Japanese": "東京は日本の首都で、とても大きな都市です。",
    "Hindi": "टोक्यो जापान की राजधानी है और यह बहुत बड़ा शहर है।",
}
print(f"{'sample':9} {'chars':>5} {'llama SP':>8} {'(byte pieces)':>13} {'cl100k':>7} {'o200k':>6}")
for name, s in samples.items():
    pieces = llama.encode(s, out_type=str)
    fallback = sum(1 for p in pieces if p.startswith("<0x"))
    print(f"{name:9} {len(s):>5} {len(pieces):>8} {fallback:>13} {len(cl100k.encode(s)):>7} {len(o200k.encode(s)):>6}")
```

**Output:**

```text
sample    chars llama SP (byte pieces)  cl100k  o200k
English      59       15             0      15     15
Japanese     21       22             0      21     15
Hindi        50       53             3      54     15
```

English costs 15 tokens everywhere. The Japanese sentence is 21 characters and 22, 21 and 15 tokens. The Hindi sentence is 50 characters and costs 53 tokens in the Llama-family model (3 of them byte pieces), 54 in `cl100k_base` and 15 in `o200k_base`. These are single sentences, so treat them as illustrations; they agree with the lesson's point that a vocabulary built mostly on English text spends more tokens on other scripts, and that newer vocabularies have narrowed the gap.

### Stretch

Write a function that, given a SentencePiece model and a string, reports the first position where `decode(encode(text))` differs from the text and names the likely cause (normalizer, unknown token, escape symbol). Run it on a paragraph of your own code. No solution is given.

### What you should have noticed

"WordPiece", "BPE" and "SentencePiece" are not interchangeable labels: they differ in how pairs are scored, in whether encoding replays merges or matches greedily, and in what happens to whitespace and unknown characters. The last one is the one that bites in production, because a tokenizer that silently normalises your text (collapses whitespace, replaces characters with an unknown token) changes the prompt before the model sees it. Test the round trip on your own inputs, with IDs, not strings.

---

## 7. Operational Validation Checkpoints

Confirm your mastery of tokenizer family trade-offs.

<details>
<summary><b>Checkpoint 1: Why does WordPiece use a likelihood ratio rather than raw frequency count to select subword merges?</b></summary>

**Mutual Information vs Frequency:**
- In BPE, the most frequent pair merges first, even when its two parts are each very common on their own (which makes their pairing frequent by default).
- **WordPiece** computes:
  $$\text{Score} = \frac{\text{Count}(AB)}{\text{Count}(A) \times \text{Count}(B)}$$
  This is the pair's frequency divided by the product of its parts' frequencies, which has the shape of a pointwise-mutual-information score (the Hugging Face course describes it as favouring pairs whose parts are individually less frequent): it prioritizes pairs that appear together more often than their parts' frequencies would predict, rather than simply the most frequent pair.
</details>

<details>
<summary><b>Checkpoint 2: Why did SentencePiece matter for multilingual models?</b></summary>

**Universal Pre-Segmentation Elimination:**
Languages like Chinese and Japanese have no spaces between words:
- Traditional pipelines required running a language-specific morphological segmenter (like Jieba for Chinese or MeCab for Japanese) *before* tokenization.
- SentencePiece's README says it "does not require language-specific pre-tokenizers (such as Moses, MeCab, or KyTea)": it treats text as a raw character stream, with spaces escaped as `▁`, so one training pipeline works for any language. That is about the *pipeline*; the vocabulary still reflects whatever text it was trained on (T5's `spiece.model` maps the Japanese sentence `今日は` to the unknown token, id 2, in our check).
</details>

<details>
<summary><b>Checkpoint 3: What is the Unigram Language Model algorithm in SentencePiece, and how does it differ from BPE?</b></summary>

**Bottom-Up vs Top-Down:**
- **BPE (Bottom-Up):** Starts with a tiny vocabulary (individual characters) and **adds** merges iteratively until reaching target size $V$.
- **Unigram LM (Top-Down):** Starts with a **large** initial vocabulary (e.g. all frequent substrings) and iteratively **prunes** the tokens whose removal hurts the training-corpus likelihood the least.
- Unigram LM computes a probabilistic score for multiple possible segmentations of the same word, allowing **subword regularization** (stochastically sampling different tokenizations of the same text during training, so the network sees varied segmentations; Lesson 06).
</details>

---

## Key takeaways

- **How does WordPiece pick a pair differently from BPE?** It divides the pair count by the product of the part counts: on the lab corpus BPE chose `##u` + `##g` (count 20) while WordPiece chose `##g` + `##s` (count 5, score 0.05).
- **What happens when WordPiece cannot match part of a word?** The whole word becomes `[UNK]`: `tokenizationq` lost its good pieces `token` and `##ization`.
- **Is greedy longest match the fewest pieces?** No: with `ab`, `a`, `##bcd`, `##c` and `##d` the word `abcd` splits into 3 pieces under longest match, though 2 are possible.
- **Which normalisations does T5's SentencePiece apply?** It collapses repeated spaces, newlines, tabs and indentation to single spaces, drops a leading space and maps an emoji or Japanese text to its unknown token.
- **Is the Llama-family model lossless?** It round-tripped every lab string except a literal `▁`, which both models decode as a space, using one byte piece per byte (the newline is the piece for byte 0x0A) where it has no entry.
- **Why test a round trip with IDs, not strings?** Encoding to strings returns the original characters for unknown pieces, so T5's emoji loss only shows when you decode the IDs.
- **How often does greedy longest match use more pieces than needed on real BERT?** Rarely: 7 of 3,197 distinct words (0.2%) in the Python reference text, such as `aenter` into `ae`, `##nte`, `##r`; 2,255 words (71%) are a single vocabulary entry.
- **How do T5's and the Llama-family SentencePiece files differ in settings?** T5 is unigram with the `nmt_nfkc` normalizer, extra whitespace removal and no byte fallback; the Llama-family model is BPE with the `identity` normalizer, whitespace kept and 256 byte pieces.

## Glossary: terms in one line

- **WordPiece**: a subword scheme that scores merges by pair count over the product of part counts and encodes by greedy longest match with `##` continuations.
- **SentencePiece**: a toolkit that trains BPE or unigram on raw text and writes the space as a visible `▁` symbol.
- **meta symbol**: the character `▁` (U+2581) that stands in for a space inside SentencePiece pieces.
- **dummy prefix**: the extra space SentencePiece adds at the start of the text so the first word is spelled like any other.
- **byte fallback**: spelling a character with no entry as its UTF-8 bytes, written as one piece per byte.
- **normalizer**: the text rewrite a SentencePiece model applies before splitting (for example NFKC and collapsing spaces), which decides what survives a round trip.

---

## Further Reading & Sources

- [SentencePiece README (Google)](https://github.com/google/sentencepiece) - no need for language-specific pre-tokenizers; whitespace escaped as `▁`; lossless join; BPE and unigram.
- [SentencePiece: A simple and language independent subword tokenizer and detokenizer (Kudo & Richardson, 2018)](https://arxiv.org/abs/1808.06226) - the paper.
- [WordPiece tokenization (Hugging Face LLM course, chapter 6)](https://huggingface.co/learn/llm-course/chapter6/6) - the pair score, the `##` continuation marker, longest-match tokenization.

---

## Next

Continue to **[06-unigram-language-model-tokenization](../06-unigram-language-model-tokenization/README.md)** to explore the Unigram Language Model tokenization algorithm and subword regularization.
