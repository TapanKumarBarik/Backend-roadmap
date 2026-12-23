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
    participant Dec as Per-token decoder
    participant Down as Downstream system

    Model->>Dec: token 12906 (bytes E0 A5: half a character)
    Dec->>Down: decode([12906]) gives U+FFFD
    Model->>Dec: token 234 (byte 8C: the rest)
    Dec->>Down: decode([234]) gives U+FFFD
    Note over Down: Receives two replacement characters instead of one letter
```

### What Went Wrong, and the Fix

- **The flaw**: a token is not always a whole character. Decoding each token separately cuts a multi-byte character in half.
- **The fix**:
  1. Decode **bytes**, statefully: feed each token's bytes to an incremental UTF-8 decoder (`codecs.getincrementaldecoder("utf-8")` in Python, `StringDecoder` in Node.js), which holds back an unfinished character until the next token completes it. Section 4 shows the output is exactly `मौसम`.
  2. Many tokenizer libraries offer a streaming decode that does this for you; use it rather than writing your own where you can.
  3. Test with non-Latin text: a test that streams several languages and asserts the output contains no `U+FFFD`.

<!-- play: genai-utf8-stream -->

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

## Going deeper: how a stream decoder knows when to wait

Section 3's fix says "feed each token's bytes to an incremental UTF-8 decoder". This is what such a decoder does, and where it stops helping.

**Mechanism, step by step.** UTF-8 says how long a character is in its first byte:

1. A byte below `0x80` is a whole character (ASCII). A byte from `0xC2` to `0xDF` starts a 2-byte character, `0xE0` to `0xEF` a 3-byte one, `0xF0` to `0xF4` a 4-byte one. The remaining bytes of the character are continuation bytes of the form `10xxxxxx` (`0x80` to `0xBF`).
2. The decoder keeps a buffer. When a byte arrives and the buffer is empty, the first byte decides how many bytes are needed. It adds each byte to the buffer and, when the buffer holds the needed number, emits the character and empties the buffer. Until then it emits nothing.
3. The state that must survive between tokens is therefore tiny: the bytes held back so far.

**A worked trace.** The Hindi vowel sign `ौ` is `e0 a5 8c`. Token 12906 carries `e0 a5` and token 234 carries `8c`. The first byte `e0` says "3 bytes": after `e0 a5` the buffer holds 2 of 3, so the decoder emits nothing for token 12906 (the lab's Step 1 prints this); the byte `8c` completes it and `ौ` comes out with token 234. A decoder that decodes each token alone sees an incomplete 3-byte sequence in the first token and an orphan continuation byte in the second, and returns `U+FFFD` twice.

**A harder case: a character that spans three tokens, and a stream that ends early.** A 4-byte emoji can be cut into 3 tokens (in `cl100k_base`, the rocket `🚀` is `f0 9f`, `9a`, `80`). The same buffer handles it: two tokens give nothing, the third gives the emoji. If the stream stops while the buffer is not empty, the decoder has been promised bytes that never came: `final=True` with `errors="strict"` raises `UnicodeDecodeError`, and with `errors="replace"` it emits one `U+FFFD`.

**An honest limit.** The decoder turns bytes into code points; it does not turn them into what a reader sees as one character. The family emoji `👨‍👩‍👧` is 18 bytes and 5 code points (three people joined by two invisible joiners), so a client that draws the text after every emission can show parts of it before the whole. Nor can any decoder repair bytes that are invalid to begin with: every one of the 256 single bytes is a token in all three encodings (the lab checks it), so a sequence that is not valid UTF-8 can be produced in principle, and then the replacement character is the correct output, not a bug. The lab does not show a model doing so.

---

## Hands-on lab: build the buffer, measure the cut tokens, and run the streaming test

**Goal.** By the end you will have written the buffering rule yourself and tested it on every way of cutting a byte string into chunks, counted for three encodings how many tokens split a character, and run the lesson's "no U+FFFD" test on eight sentences and on six harder strings.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Steps 3 and 4 need `pip install tiktoken` (version 0.14.0 produced the output).

### Step 1: The lead byte and the buffer

```python
import codecs


def bytes_needed(first_byte):
    """How many bytes the character that starts with this byte has (None for a continuation or invalid byte)."""
    if first_byte < 0x80:
        return 1
    if 0xC2 <= first_byte <= 0xDF:
        return 2
    if 0xE0 <= first_byte <= 0xEF:
        return 3
    if 0xF0 <= first_byte <= 0xF4:
        return 4
    return None


for ch in ["a", "я", "म", "今", "🚀"]:
    b = ch.encode("utf-8")
    print(f"{ch}  U+{ord(ch):04X}  bytes {b.hex(' ')}  first byte says {bytes_needed(b[0])} bytes, actual {len(b)}")

print()
print("A stream decoder by hand, fed the three bytes of the Hindi vowel sign one at a time:")
buffer, needed = bytearray(), 0
for byte in "ौ".encode("utf-8"):
    if not buffer:
        needed = bytes_needed(byte)
    buffer.append(byte)
    done = len(buffer) == needed
    print(f"  got {byte:#04x}: buffer {bytes(buffer).hex(' ')}, needs {needed} -> {'emit ' + repr(bytes(buffer).decode('utf-8')) if done else 'wait'}")
    if done:
        buffer.clear()

print()
text = "मौसम 🚀 ok"
data = text.encode("utf-8")
failures = 0
for first in range(len(data) + 1):
    for second in range(first, len(data) + 1):
        pieces = [data[:first], data[first:second], data[second:]]          # every way to cut the bytes into 3 chunks
        dec = codecs.getincrementaldecoder("utf-8")()
        got = "".join(dec.decode(p) for p in pieces) + dec.decode(b"", final=True)
        failures += got != text
print(f"{text!r}: {len(data)} bytes, every way of cutting them into 3 chunks decodes correctly: {failures == 0}")
```

**Output:**

```text
a  U+0061  bytes 61  first byte says 1 bytes, actual 1
я  U+044F  bytes d1 8f  first byte says 2 bytes, actual 2
म  U+092E  bytes e0 a4 ae  first byte says 3 bytes, actual 3
今  U+4ECA  bytes e4 bb 8a  first byte says 3 bytes, actual 3
🚀  U+1F680  bytes f0 9f 9a 80  first byte says 4 bytes, actual 4

A stream decoder by hand, fed the three bytes of the Hindi vowel sign one at a time:
  got 0xe0: buffer e0, needs 3 -> wait
  got 0xa5: buffer e0 a5, needs 3 -> wait
  got 0x8c: buffer e0 a5 8c, needs 3 -> emit 'ौ'

'मौसम 🚀 ok': 20 bytes, every way of cutting them into 3 chunks decodes correctly: True
```

The first byte of each character announces its length (1, 2, 3 and 4 bytes for Latin, Cyrillic, Devanagari or Han, and emoji), the hand-written buffer waits for two bytes and emits at the third, and the standard-library decoder gives the right text for all 231 ways of cutting the 20 bytes into three chunks, including cuts inside the rocket and inside the vowel sign.

### Step 2: Code points are not what a reader sees

```python
import codecs
import unicodedata

family = "\U0001F468‍\U0001F469‍\U0001F467"          # man, joiner, woman, joiner, girl: ONE emoji on screen
data = family.encode("utf-8")
print(f"{len(data)} bytes, {len(family)} code points: " + " ".join(f"U+{ord(c):04X} {unicodedata.name(c)}" for c in family))
print()
dec = codecs.getincrementaldecoder("utf-8")()
shown = ""
for i, byte in enumerate(data):
    piece = dec.decode(bytes([byte]))
    if piece:
        shown += piece
        print(f"byte {i + 1:>2}/{len(data)}: emitted U+{ord(piece):04X}, text so far has {len(shown)} code point(s)")

print()
print("a stream that stops after 5 of the 18 bytes:")
for errors in ("strict", "replace"):
    dec = codecs.getincrementaldecoder("utf-8")(errors=errors)
    dec.decode(data[:5])
    try:
        print(f"  errors={errors!r}: final flush gives {dec.decode(b'', final=True)!r}")
    except UnicodeDecodeError as e:
        print(f"  errors={errors!r}: raises UnicodeDecodeError ({e.reason})")

print()
print("a byte string that is never valid UTF-8 (0xFF cannot appear in it at all):")
print(" ", repr(b"\xff\xe0".decode("utf-8", errors="replace")))
```

**Output:**

```text
18 bytes, 5 code points: U+1F468 MAN U+200D ZERO WIDTH JOINER U+1F469 WOMAN U+200D ZERO WIDTH JOINER U+1F467 GIRL

byte  4/18: emitted U+1F468, text so far has 1 code point(s)
byte  7/18: emitted U+200D, text so far has 2 code point(s)
byte 11/18: emitted U+1F469, text so far has 3 code point(s)
byte 14/18: emitted U+200D, text so far has 4 code point(s)
byte 18/18: emitted U+1F467, text so far has 5 code point(s)

a stream that stops after 5 of the 18 bytes:
  errors='strict': raises UnicodeDecodeError (unexpected end of data)
  errors='replace': final flush gives '�'

a byte string that is never valid UTF-8 (0xFF cannot appear in it at all):
  '��'
```

Five emissions for one picture on screen: the decoder is correct at every step, yet after the first emission the text is just a man. If a stream ends early, `strict` raises and `replace` leaves one `U+FFFD`.

### Step 3: Which tokens cut a character?

```python
import tiktoken

CORPUS = {
    "English": "The weather is pleasant today.",
    "Spanish": "Hoy hace buen tiempo.",
    "French": "Le temps est agréable aujourd'hui.",
    "Russian": "Сегодня хорошая погода.",
    "Arabic": "الطقس لطيف اليوم.",
    "Hindi": "आज मौसम अच्छा है।",
    "Mandarin": "今天天气很好。",
    "Japanese": "今日は天気がいいです。",
}
NAMES = ["r50k_base", "cl100k_base", "o200k_base"]
ENCODERS = {n: tiktoken.get_encoding(n) for n in NAMES}


def valid_alone(raw):
    try:
        raw.decode("utf-8")
        return True
    except UnicodeDecodeError:
        return False


for n, enc in ENCODERS.items():
    enc.encode_single_token(bytes([255]))            # raises KeyError if a single byte were not a token
print("every one of the 256 single bytes is a token in all three encodings (the check raised no error)")
print()
print(f"{'language':<9} {'bytes':>5} | " + " | ".join(f"{n:^23}" for n in NAMES))
print(f"{'':<9} {'':>5} | " + " | ".join(f"{'tokens  bytes/token  cut':^23}" for _ in NAMES))
for lang, text in CORPUS.items():
    row = []
    for n in NAMES:
        enc = ENCODERS[n]
        ids = enc.encode(text)
        cut = sum(1 for t in ids if not valid_alone(enc.decode_single_token_bytes(t)))   # tokens that break a character
        row.append(f"{len(ids):>6} {len(text.encode('utf-8')) / len(ids):>11.2f} {cut:>4} ")
    print(f"{lang:<9} {len(text.encode('utf-8')):>5} | " + " | ".join(row))
```

**Output:**

```text
every one of the 256 single bytes is a token in all three encodings (the check raised no error)

language  bytes |        r50k_base        |       cl100k_base       |       o200k_base       
                | tokens  bytes/token  cut | tokens  bytes/token  cut | tokens  bytes/token  cut
English      30 |      6        5.00    0  |      6        5.00    0  |      6        5.00    0 
Spanish      21 |     10        2.10    0  |      6        3.50    0  |      5        4.20    0 
French       35 |     15        2.33    0  |      9        3.89    0  |      7        5.00    0 
Russian      43 |     27        1.59   16  |     13        3.31    0  |      6        7.17    0 
Arabic       31 |     18        1.72    8  |     13        2.38    0  |      7        4.43    0 
Hindi        45 |     27        1.67   26  |     21        2.14   16  |      5        9.00    0 
Mandarin     21 |     11        1.91    8  |      9        2.33    4  |      5        4.20    0 
Japanese     33 |     14        2.36    6  |     10        3.30    0  |      7        4.71    0 
```

A token is "cut" when its bytes are not valid UTF-8 on their own, so decoding it alone gives `U+FFFD`. `r50k_base` cuts 16 of the 27 Russian tokens and 26 of the 27 Hindi tokens; `cl100k_base` cuts none of the Russian tokens but 16 of the 21 Hindi and 4 of the 9 Mandarin ones; `o200k_base` cuts none in these eight sentences. The bytes-per-token column shows why: where a script gets few bytes per token (Hindi 1.67 and 2.14 in the older two) the vocabulary has few whole characters of it, so tokens fall inside characters; at 9.00 bytes per token for Hindi in `o200k_base` they do not. These are single sentences, as in Section 2: a demonstration, not a benchmark.

### Change one thing and predict

The rocket emoji `🚀` is 4 bytes, `f0 9f 9a 80`. Predict how many tokens it is in `o200k_base`, which bytes each carries, and what `"".join(enc.decode([t]) for t in enc.encode("🚀"))` returns. Run it to check.

<details>
<summary>Answer</summary>

2 tokens: the first carries `f0 9f 9a` (three bytes of the four) and the second the last byte `80`. Decoded one at a time each is an incomplete or orphan sequence, so the result is two replacement characters, `'��'`, for one emoji. In `cl100k_base` it is 3 tokens (`f0 9f`, `9a`, `80`). A bigger vocabulary changed where the cuts fall, not whether an emoji can be cut.
</details>

### Step 4: The streaming test

```python
import codecs

import tiktoken

CORPUS = {
    "English": "The weather is pleasant today.",
    "Spanish": "Hoy hace buen tiempo.",
    "French": "Le temps est agréable aujourd'hui.",
    "Russian": "Сегодня хорошая погода.",
    "Arabic": "الطقس لطيف اليوم.",
    "Hindi": "आज मौसम अच्छा है।",
    "Mandarin": "今天天气很好。",
    "Japanese": "今日は天気がいいです。",
}
MORE = {
    "rocket emoji": "\U0001F680",
    "family emoji": "\U0001F468‍\U0001F469‍\U0001F467",
    "Korean": "안녕하세요",
    "Kannada": "ಕನ್ನಡ",
    "Telugu": "తెలుగు",
    "Tamil": "தமிழ்",
}
NAMES = ["r50k_base", "cl100k_base", "o200k_base"]
ENCODERS = {n: tiktoken.get_encoding(n) for n in NAMES}


def stream(enc, text, incremental):
    ids = enc.encode(text)
    if not incremental:
        return "".join(enc.decode([t]) for t in ids)                       # the bug: one token at a time
    dec = codecs.getincrementaldecoder("utf-8")(errors="replace")
    out = "".join(dec.decode(enc.decode_single_token_bytes(t)) for t in ids) + dec.decode(b"", final=True)
    assert out == text                                                     # the fix gives the text back exactly
    return out


for title, group in (("the eight sentences", CORPUS), ("six more strings", MORE)):
    print(title + ": how many strings come out with U+FFFD in them?")
    print(f"{'':<13}" + "".join(f"{n:>14}" for n in NAMES))
    for label, inc in (("per token", False), ("incremental", True)):
        cells = [sum("�" in stream(ENCODERS[n], text, inc) for text in group.values()) for n in NAMES]
        print(f"{label:<13}" + "".join(f"{c:>9} of {len(group)}" for c in cells))
    print()
```

**Output:**

```text
the eight sentences: how many strings come out with U+FFFD in them?
                  r50k_base   cl100k_base    o200k_base
per token            5 of 8        2 of 8        0 of 8
incremental          0 of 8        0 of 8        0 of 8

six more strings: how many strings come out with U+FFFD in them?
                  r50k_base   cl100k_base    o200k_base
per token            6 of 6        6 of 6        2 of 6
incremental          0 of 6        0 of 6        0 of 6
```

The lesson's suggested test, run both ways. Token-by-token decoding breaks 5 of the 8 sentences in `r50k_base`, 2 in `cl100k_base` and none in `o200k_base`; the incremental decoder breaks none and reproduces every string exactly (the `assert`). On the six harder strings `o200k_base` still breaks 2 of 6 per-token decodes (the rocket and the family emoji), while the older encodings break all six. A test that passes on your languages with today's tokenizer can fail on the first emoji, so test with emoji and with the scripts your users write.

### Stretch

Extend the streaming test with a stateful decoder that also holds back combining marks and joiners until the next code point arrives (so the family emoji is emitted only once complete), and compare what the user sees with the plain incremental decoder on the family emoji. No solution is given.

### What you should have noticed

The streaming bug is a property of byte-level tokenizers in general: any token boundary can fall inside a character, and the fix is a few lines of state. A bigger vocabulary makes the bug rarer for the languages it was built for (`o200k_base`: 0 of 8 sentences) but not extinct (2 of 6 harder strings), so keep the incremental decoder and the test whatever the tokenizer, and keep the test strings in the languages and emoji your users use.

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

## Key takeaways

- **How does a decoder know to wait?** The first byte of a UTF-8 character gives its length (`0xE0` to `0xEF` means 3 bytes), so it buffers until that many bytes have arrived; the lab's decoder waited on `e0` and `e0 a5` and emitted `ौ` at `8c`.
- **How many ways of cutting a 20-byte string did the standard-library decoder handle?** All 231 ways of cutting it into three chunks, including cuts inside a 3-byte vowel sign and a 4-byte rocket, with the right text each time.
- **Which tokens cut a character, by encoding?** On eight one-sentence samples `r50k_base` cut tokens in 5 of the sentences (26 of 27 Hindi tokens), `cl100k_base` cut 16 of 21 Hindi tokens and 4 of 9 Mandarin ones, and `o200k_base` cut none.
- **Does a bigger vocabulary remove the streaming bug?** It made it rarer, not extinct: token-by-token decoding broke 0 of 8 sentences but still 2 of 6 harder strings (the rocket and the family emoji) in `o200k_base`; the incremental decoder broke none.
- **What does bytes per token say about a script?** Hindi got 1.67, 2.14 and 9.00 bytes per token in `r50k_base`, `cl100k_base` and `o200k_base`, against 5.00 for English in all three.
- **Is a code point what a reader sees?** Not always: the family emoji is 18 bytes and 5 code points, so a correct incremental decoder emits it in 5 steps.

## Glossary: terms in one line

- **fertility**: the number of tokens a text needs compared with the same content in English, which drives cost, context use and latency.
- **bytes per token**: the UTF-8 bytes of a text divided by its token count, a measure of how much of a script the vocabulary holds as whole units.
- **continuation byte**: a UTF-8 byte of the form `10xxxxxx` that follows the first byte of a multi-byte character and cannot start one.
- **incremental decoder**: a stateful decoder (`codecs.getincrementaldecoder`) that holds back an unfinished character until the next bytes complete it.
- **replacement character (U+FFFD)**: the character `�` a decoder inserts for bytes it cannot decode, which on a stream usually means a character was cut.
- **code point versus grapheme**: a code point is one Unicode value; a grapheme is what a reader sees as one character, and may be several code points (the 5-code-point family emoji).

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
