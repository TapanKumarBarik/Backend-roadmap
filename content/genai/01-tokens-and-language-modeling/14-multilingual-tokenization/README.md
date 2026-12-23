# Module 14: Multilingual Tokenization

> **Prerequisites:** [Module 01: Text Encoding, Bytes, Unicode, and UTF-8](../01-text-encoding-bytes-unicode-and-utf-8/README.md), [Module 08: Vocabulary Size Tradeoffs](../08-vocabulary-size-tradeoffs/README.md), [Module 12: Token Cost Economics](../12-token-cost-economics/README.md)  
> **Estimated Reading Time:** 25 minutes  
> **Target Audience:** AI Localization Engineers, Streaming Gateway Developers, Multilingual LLM Architects

> [!TIP]
> **The Golden Rule of Multilingual Tokenization**  
> Never decode streaming tokens in isolation, and never equate character counts to token budgets across languages. Byte-level BPE can split a multi-byte UTF-8 character across token boundaries, so decoding single tokens produces the replacement character (U+FFFD, “�”); and the same sentence can take several times as many tokens in one language as in another, depending on the tokenizer (Section 2 measures it). Use an incremental UTF-8 stream decoder and measure tokens per language for the tokenizer you use.

---

## 1. Visual Mental Models: The Multilingual Token Inflation

Byte-level tokenizers process text as UTF-8 bytes. English letters take 1 byte each, while Devanagari, CJK and many other scripts take 2 to 4 bytes per character. When a vocabulary was built mostly from English text, English words collapse into single tokens while words in other scripts break into small pieces and sometimes single bytes. Measured with `cl100k_base` on one short sentence each (the Section 4 program):

```
English: "The weather is pleasant today."   Chars: 30 | Bytes: 30 | Tokens:  6 | Chars/Token: 5.00
Hindi:   "आज मौसम अच्छा है।"                 Chars: 17 | Bytes: 45 | Tokens: 21 | Chars/Token: 0.81
```

The Hindi sentence has fewer characters but 3.5 times the tokens. The tokenizer matters a lot: the same Hindi sentence is 27 tokens in `r50k_base`, 21 in `cl100k_base` and 5 in `o200k_base` (Section 2).

### The Streaming Mojibake Trap: Split Multi-Byte UTF-8 Tokens

When an LLM streams tokens via Server-Sent Events (SSE), a multi-byte character can be split across two token IDs (measured below: a 3-byte Hindi vowel sign split as 2 bytes + 1 byte). Decoding individual token IDs in isolation yields the Unicode replacement character (`U+FFFD`, �):

**Step 1: Broken Single-Token Decoder (Mojibake)**

```mermaid
sequenceDiagram
    autonumber
    participant Eng as vLLM Engine
    participant Pipe as Broken Decoder
    participant UI as Client UI

    Eng->>Pipe: Token 12906 (bytes 0xE0 0xA5: incomplete UTF-8)
    Pipe-->>UI: decoded alone, emits U+FFFD (mojibake)
```

**Step 2: Hardened Incremental Decoder**

```mermaid
sequenceDiagram
    autonumber
    participant Eng as vLLM Engine
    participant Safe as Incremental Decoder
    participant UI as Client UI

    Eng->>Safe: Token 12906 (0xE0 0xA5) -> buffered
    Eng->>Safe: Token 234 (0x8C) -> completes the character
    Safe-->>UI: Emits the full character (clean stream)
```

---

## 2. Cross-Lingual Fertility & Token Tax Taxonomy

**Fertility** here means the number of tokens a text needs, compared with the same content in English. A high fertility inflates latency, context use and billing, because all three grow with the token count.

```mermaid
flowchart TD
    T1["1. Cost: you pay per token, so more tokens means a bigger bill"] --> T2["2. Context: a fixed token window holds fewer words"]
    T2 --> T3["3. Latency: more tokens to generate means more decoding steps"]
```

### Measured Token Counts for One Sentence per Language

The Section 4 program tokenizes one short sentence per language (my translations of "The weather is pleasant today."). Token counts, with the ratio to English under the same tokenizer in parentheses. **One sentence per language is a demonstration, not a benchmark**: sentence length differs across languages (the Spanish sentence is shorter than the English), so treat the ratios as rough.

| Language | Script | `r50k_base` (GPT-3 era) | `cl100k_base` (GPT-4) | `o200k_base` (GPT-4o) | Llama 1/2 SentencePiece, 32k | Qwen 2.5 (151,665 entries) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| **English** | Latin | 6 (1.0x) | 6 (1.0x) | 6 (1.0x) | 6 (1.0x) | 6 (1.0x) |
| **Spanish** | Latin | 10 (1.7x) | 6 (1.0x) | 5 (0.8x) | 7 (1.2x) | 6 (1.0x) |
| **French** | Latin | 15 (2.5x) | 9 (1.5x) | 7 (1.2x) | 10 (1.7x) | 7 (1.2x) |
| **Russian** | Cyrillic | 27 (4.5x) | 13 (2.2x) | 6 (1.0x) | 10 (1.7x) | 8 (1.3x) |
| **Arabic** | Arabic | 18 (3.0x) | 13 (2.2x) | 7 (1.2x) | 14 (2.3x) | 8 (1.3x) |
| **Hindi** | Devanagari | 27 (4.5x) | 21 (3.5x) | 5 (0.8x) | 22 (3.7x) | 17 (2.8x) |
| **Mandarin** | Han | 11 (1.8x) | 9 (1.5x) | 5 (0.8x) | 12 (2.0x) | 4 (0.7x) |
| **Japanese** | Kanji and kana | 14 (2.3x) | 10 (1.7x) | 7 (1.2x) | 12 (2.0x) | 6 (1.0x) |

The pattern is clear even with that caveat: a newer, larger vocabulary (`o200k_base`, Qwen 2.5) shrinks the gap a lot, and the older ones leave it wide. For an independent, larger sample, OpenAI's GPT-4o announcement lists 20 languages with token counts under the old and new tokenizer (Hindi 90 to 31, Arabic 53 to 26, Japanese 37 to 26, English 27 to 24).

---
---

## 3. Worked Example: Garbled Characters in a Streaming Pipeline

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** A service streams a model's output token by token to a client and, in the same loop, passes each chunk of text to a second system that does not tolerate invalid characters (a speech synthesizer, a database, a strict JSON parser). The loop decodes each token ID on its own:

```python
for token_id in stream:
    text = tokenizer.decode([token_id])   # decodes ONE token in isolation
    downstream.feed(text)
```

**What happens, measured** (Section 4, `cl100k_base`). The Hindi word `मौसम` ("weather") is five tokens. The vowel sign `ौ` is three UTF-8 bytes (`0xE0 0xA5 0x8C`), and the tokenizer put the first two in token 12906 and the last in token 234. Decoded one at a time, those two tokens give `U+FFFD` (`�`) each, so the stream carries `म��सम` instead of `मौसम`. For one such word, 2 of the 5 tokens produce garbage. Any language whose characters take 2 to 4 bytes can show the same effect whenever a character straddles two tokens.

```mermaid
sequenceDiagram
    autonumber
    participant Model as Model stream
    participant Loop as Per-token decoder
    participant Down as Downstream system

    Model->>Loop: token 12906 (bytes E0 A5: half a character)
    Loop->>Down: decode([12906]) gives U+FFFD
    Model->>Loop: token 234 (byte 8C: the rest)
    Loop->>Down: decode([234]) gives U+FFFD
    Note over Down: Receives two replacement characters instead of one letter
```

### What Went Wrong, and the Fix

- **The flaw**: a token is not always a whole character. Decoding each token separately cuts a multi-byte character in half.
- **The fix**:
  1. Decode **bytes**, statefully: feed each token's bytes to an incremental UTF-8 decoder (`codecs.getincrementaldecoder("utf-8")` in Python, `StringDecoder` in Node.js), which holds back an unfinished character until the next token completes it. Section 4 shows the output is exactly `मौसम`.
  2. Many tokenizer libraries offer a streaming decode that does this for you; use it rather than writing your own where you can.
  3. Test with non-Latin text: a test that streams several languages and asserts the output contains no `U+FFFD`.
---

## 4. Runnable Python Example

The program below needs `tiktoken`, which the browser's Python does not have, so it has no Run button. Run it on your machine (`pip install tiktoken`; `codecs` is in the standard library); the output shown was produced by running it with tiktoken 0.14.0.

### Python (`multilingual_benchmark.py`)

```python
"""
multilingual_benchmark.py
1. Reproduce the streaming "mojibake" bug (decoding one token at a time).
2. Fix it with an incremental UTF-8 decoder from the standard library (codecs).
3. Measure how many tokens the same short sentence needs in several languages and encodings.
Needs: pip install tiktoken
"""

import codecs

import tiktoken

REPLACEMENT = "\ufffd"  # U+FFFD, shown as a question mark in a diamond


def verify_incremental_decoding() -> None:
    enc = tiktoken.get_encoding("cl100k_base")
    hindi_text = "मौसम"  # "weather"
    token_ids = enc.encode(hindi_text)

    print("=== 1. Naive isolated decoding (buggy) ===")
    print("Token IDs:", token_ids)
    for t in token_ids:
        print(f"  token {t:>6}: bytes {enc.decode_single_token_bytes(t)!r:<28} decoded alone -> {enc.decode([t])!r}")
    buggy = "".join(enc.decode([t]) for t in token_ids)
    print(f"Joined: {buggy!r}   contains U+FFFD: {REPLACEMENT in buggy}")

    print("\n=== 2. Incremental stream decoding ===")
    decoder = codecs.getincrementaldecoder("utf-8")(errors="replace")
    parts = []
    for t in token_ids:
        piece = decoder.decode(enc.decode_single_token_bytes(t), final=False)  # buffers an unfinished character
        parts.append(piece)
        print(f"  after token {t:>6}: emitted {piece!r}")
    parts.append(decoder.decode(b"", final=True))
    reconstructed = "".join(parts)
    print(f"Reconstructed: {reconstructed!r}   equals original: {reconstructed == hindi_text}")


def benchmark_cross_lingual_fertility() -> None:
    # One short sentence per language (the author's translations): a demonstration, not a benchmark.
    corpus = {
        "English": "The weather is pleasant today.",
        "Spanish": "Hoy hace buen tiempo.",
        "French": "Le temps est agréable aujourd'hui.",
        "Russian": "Сегодня хорошая погода.",
        "Arabic": "الطقس لطيف اليوم.",
        "Hindi": "आज मौसम अच्छा है।",
        "Mandarin": "今天天气很好。",
        "Japanese": "今日は天気がいいです。",
    }
    encodings = ["r50k_base", "cl100k_base", "o200k_base"]
    encoders = {name: tiktoken.get_encoding(name) for name in encodings}

    print("\n=== 3. Tokens for one sentence per language ===")
    print(f"{'Language':<9} | {'Chars':>5} | {'Bytes':>5} | " + " | ".join(f"{n:>11}" for n in encodings))
    print("-" * 66)
    for lang, text in corpus.items():
        counts = [len(encoders[n].encode(text)) for n in encodings]
        print(f"{lang:<9} | {len(text):>5} | {len(text.encode('utf-8')):>5} | " + " | ".join(f"{c:>11}" for c in counts))


if __name__ == "__main__":
    verify_incremental_decoding()
    benchmark_cross_lingual_fertility()
```

**Output:**

```text
=== 1. Naive isolated decoding (buggy) ===
Token IDs: [88344, 12906, 234, 79468, 88344]
  token  88344: bytes b'\xe0\xa4\xae'              decoded alone -> 'म'
  token  12906: bytes b'\xe0\xa5'                  decoded alone -> '�'
  token    234: bytes b'\x8c'                      decoded alone -> '�'
  token  79468: bytes b'\xe0\xa4\xb8'              decoded alone -> 'स'
  token  88344: bytes b'\xe0\xa4\xae'              decoded alone -> 'म'
Joined: 'म��सम'   contains U+FFFD: True

=== 2. Incremental stream decoding ===
  after token  88344: emitted 'म'
  after token  12906: emitted ''
  after token    234: emitted 'ौ'
  after token  79468: emitted 'स'
  after token  88344: emitted 'म'
Reconstructed: 'मौसम'   equals original: True

=== 3. Tokens for one sentence per language ===
Language  | Chars | Bytes |   r50k_base | cl100k_base |  o200k_base
------------------------------------------------------------------
English   |    30 |    30 |           6 |           6 |           6
Spanish   |    21 |    21 |          10 |           6 |           5
French    |    34 |    35 |          15 |           9 |           7
Russian   |    23 |    43 |          27 |          13 |           6
Arabic    |    17 |    31 |          18 |          13 |           7
Hindi     |    17 |    45 |          27 |          21 |           5
Mandarin  |     7 |    21 |          11 |           9 |           5
Japanese  |    11 |    33 |          14 |          10 |           7
```

In part 2, the second token produces nothing (the decoder is holding two bytes of an unfinished character) and the third emits the finished character.

## 5. Practical Hands-On Verification Workflows

### Verification 1: Reproducing Lone Multi-Byte Token Mojibake

Run this Python verification to witness byte-level BPE splitting a multi-byte character:

```bash
python -c "
import tiktoken
enc = tiktoken.get_encoding('cl100k_base')
word = 'मौसम'
ids = enc.encode(word)
print('Token IDs:     ', ids)
print('Buggy Decodes: ', [enc.decode([i]) for i in ids])
print('Correct Decode:', repr(enc.decode(ids)))
"
```

**Expected Output:**
```
Token IDs:      [88344, 12906, 234, 79468, 88344]
Buggy Decodes:  ['म', '�', '�', 'स', 'म']
Correct Decode: 'मौसम'
```

### Verification 2: Measuring Script Inflation

Count the tokens of the same idea in three scripts, with the `o200k_base` encoding:

```bash
python -c "
import tiktoken
enc = tiktoken.get_encoding('o200k_base') # GPT-4o Tokenizer
for phrase in ['Artificial Intelligence', 'कृत्रिम बुद्धिमत्ता', '人工智能']:
    print(f'{phrase:<22} -> {len(enc.encode(phrase))} tokens')
"
```

**Expected Output:**
```
Artificial Intelligence -> 2 tokens
कृत्रिम बुद्धिमत्ता    -> 7 tokens
人工智能                   -> 2 tokens
```

---

## 6. Operational Validation Checkpoints

### Scenario 1: The Multi-Byte SSE Streaming Bug
<details>
<summary><strong>Question:</strong> A backend developer writes an SSE streaming proxy in Node.js. In their stream chunk handler, they convert incoming token bytes to string with <code>chunk.toString('utf-8')</code>. Why does their chat UI intermittently display <code>�</code> characters when processing Chinese, Korean, or Arabic text?</summary>

**Answer:**
`chunk.toString('utf-8')` is a stateless decode. 

In byte-level BPE tokenizers, a token boundary can fall inside a UTF-8 character (spans 2 to 4 bytes). When the first 2 bytes of a 3-byte character arrive in `chunk1`, `chunk1.toString('utf-8')` meets an incomplete sequence and inserts the replacement character �. 

When the 3rd byte arrives in `chunk2`, it is decoded as another orphan byte, producing a second �. (Section 4 shows this with real tokens: one Hindi vowel sign split 2 + 1 bytes gave two replacement characters.)

The fix is using a stateful decoder (such as Node's `StringDecoder('utf8')` or Python's `codecs.getincrementaldecoder`), which buffers partial code points until subsequent tokens complete the sequence.
</details>

### Scenario 2: The Context Window Budget Shrinkage in Multilingual RAG
<details>
<summary><strong>Question:</strong> An international enterprise sizes its RAG retrieval context budget to 24,000 English words, calculating this as roughly 32,000 tokens using the 0.75 words per token rule. When launching in Japan and India, queries fail with <code>context_length_exceeded</code> even though the word counts are the same. Why?</summary>

**Answer:**
The 0.75 words-per-token rule (about 4 characters per token) is OpenAI's rule of thumb for English text only. 

With `cl100k_base`, the one Hindi sentence of Section 2 needed 3.5 times the tokens of its English counterpart. If that ratio held for a whole document (it is one sample), 32,000 tokens of English becomes about $32{,}000 \times 3.5 = 112{,}000$ tokens, far beyond a 32k window. With `o200k_base` the same sample was 0.8x. 

Architects must dynamically scale retrieval chunk sizes based on the detected language's fertility profile.
</details>

### Scenario 3: Vocabulary Size and Cross-Lingual Compression
<details>
<summary><strong>Question:</strong> What changed for non-English text when GPT-4o's tokenizer (<code>o200k_base</code>, about 200,000 entries) replaced GPT-4's (<code>cl100k_base</code>, about 100,000)?</summary>

**Answer:**
A larger vocabulary has room for more whole words and word-pieces in more scripts, so text in those scripts splits into fewer pieces. OpenAI's GPT-4o announcement ("Hello GPT-4o", language tokenization section) lists 20 languages with the token count of a sample text under the old and new tokenizer, for example Hindi 90 to 31 (2.9x fewer), Arabic 53 to 26 (2.0x), Japanese 37 to 26 (1.4x), English 27 to 24 (1.1x). Our own one-sentence check agrees: Hindi 21 tokens in `cl100k_base`, 5 in `o200k_base`. Fewer tokens means lower cost, lower latency and more text in the same context window.

The announcement does not say why the vocabulary doubled; the vocabulary size and the token counts are what is observable.
</details>

---

## Further Reading & Sources

- [Hello GPT-4o (OpenAI)](https://openai.com/index/hello-gpt-4o/) - "Language tokenization": token counts for 20 languages under the old and new tokenizer.
- [Python `codecs` module: incremental decoders](https://docs.python.org/3/library/codecs.html#incremental-decoding-and-encoding) - `getincrementaldecoder`.
- [Node.js `string_decoder`](https://nodejs.org/api/string_decoder.html) - the stateful decoder that buffers incomplete multi-byte characters.
- [RFC 3629 (UTF-8)](https://www.rfc-editor.org/rfc/rfc3629) - why a character can be 1 to 4 bytes.

---

## 7. Summary & Next Steps

Multilingual tokenization is a crucial dimension of global AI system reliability. Remember:
- Non-Latin scripts suffer significant token inflation (fertility tax) under English-centric tokenizers.
- Byte-level BPE splits multi-byte UTF-8 runes across token boundaries.
- Never decode individual tokens statelessly; use stateful incremental UTF-8 decoders.
- Newer, larger vocabularies (`o200k_base`, Qwen 2.5) reduce cross-lingual token inflation a lot in our one-sentence sample; measure your own languages.

Continue to [Module 15: Next-Token Prediction: From Logits to Probabilities](../15-next-token-prediction-from-logits-to-probabilities/README.md) to explore the mathematical mechanics of projection layers, logits distributions, and Softmax transformations.
