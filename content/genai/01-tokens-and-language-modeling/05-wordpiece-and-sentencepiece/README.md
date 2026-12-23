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

## Further Reading & Sources

- [SentencePiece README (Google)](https://github.com/google/sentencepiece) - no need for language-specific pre-tokenizers; whitespace escaped as `▁`; lossless join; BPE and unigram.
- [SentencePiece: A simple and language independent subword tokenizer and detokenizer (Kudo & Richardson, 2018)](https://arxiv.org/abs/1808.06226) - the paper.
- [WordPiece tokenization (Hugging Face LLM course, chapter 6)](https://huggingface.co/learn/llm-course/chapter6/6) - the pair score, the `##` continuation marker, longest-match tokenization.

---

## Next

Continue to **[06-unigram-language-model-tokenization](../06-unigram-language-model-tokenization/README.md)** to explore the Unigram Language Model tokenization algorithm and subword regularization.
