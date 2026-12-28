# What Is a Token: The Atomic Currency of LLMs

> **Difficulty**: Beginner-Intermediate | **Estimated Time**: 30m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Tokenization:**
> **The model never sees letters or words; it sees discrete integer IDs.** An LLM does not read English or code; it processes a sequence of integers looked up from a fixed vocabulary table (e.g. `cl100k_base`, with 100,256 ordinary tokens; `tiktoken` reports 100,277 because the special tokens are numbered above them). Asking an LLM to count the letters in *"strawberry"* is hard because the word reaches the model as three opaque subword IDs (`['str', 'aw', 'berry']` in `cl100k_base`), not as ten letters.

---

## Video workshop

**“I left my card by the bank.”** Would you search the cash desk downtown or the steps by the river? Add one clue, “We were feeding ducks.” Now ask where that clue first changes the calculation.

| Pause at | Try it above | Check your reasoning |
| --- | --- | --- |
| 05:11 | In **Train BPE**, step through four merges. Compare [Algorithm 1 and Figure 1](https://arxiv.org/pdf/1508.07909#page=4). | Both b + a and a + n receive nine votes. Our tie rule picks the first pair encountered. |
| 07:01 | In **Encode**, compare banks, bands and duck. | The toy vocabulary gives [8, 5] and [9, 5]. It cannot encode duck because it lacks u and c. |
| 10:25 | In **Three methods**, lower the probability of ds to 0.025. | The two Unigram paths tie at 0.005. The other methods use different decision rules. |
| 16:00 | In **Lookup**, swap the tokenizer IDs, then the embedding rows. | Changing just one side gives bank the wrong starting vector. Changing both restores the input lookup. |
| 25:40 | In **Context**, read from bank, then from the question. | A causal position can use earlier clues. A later mention of ducks can inform the question. |
| 27:36 | In **Pooling**, disable the mask. Compare the [Sentence-BERT inference diagram](https://arxiv.org/pdf/1908.10084#page=3). | A padding row shifts the mean from [3, 2] to about [5, 4.33]. |

<details>
<summary>Interview challenge · Why does the search engine pick the wrong bank?</summary>

Use **Vectors** with query [3, 4], river [4, 3] and cash desk [10, 0]. The dot products are 24 and 30. The longer cash vector wins. This example expects cosine, so divide by the products of the lengths. River gets 24/25 = 0.96 and cash gets 30/50 = 0.60. Check the riverside report for the small moon sticker before calling the card a match.

</details>

<details>
<summary>Migration challenge · Both models return two numbers. Can we reuse the old index?</summary>

Rotate only the query in **Migration**. It now points toward the old branch vector. Rotate the two reports as well and the river wins again. Equal widths alone say nothing about whether two vector spaces align. Use a matched query encoder and document index, and test known queries before switching.

</details>

Run `python workshop.py` with Python 3.9 or later. The script uses only the standard library. The **revision PDF** walks through the calculations, debugging cases and interview questions. **Offline labs** includes all 14 exercises, the guide, code, transcript and captions.

---

## 1. Visual Mental Models: The Token Pipeline

Before text enters a transformer, the **Tokenizer** breaks strings into subword chunks and maps each chunk to a unique integer index:

**Step 1: Text to Token IDs**

```mermaid
flowchart TD
    RawText["Raw Text: 'Tokenization is essential'"] --> TokenizerEngine["BPE Tokenizer (cl100k_base)"]
    TokenizerEngine --> Chunks["Chunks: ['Token', 'ization', ' is', ' essential']"]
    Chunks --> TokenIDs["Token IDs: [3404, 2065, 374, 7718]"]
```

**Step 2: Embedding Lookup & Transformer Core**

```mermaid
flowchart TD
    TokenIDs["Token IDs: [3404, 2065, 374, 7718]"] --> EmbeddingLookup["Embedding Matrix (Vocab x d_model)<br/>Row 3404 -> [0.21, -0.84, ...]"]
    EmbeddingLookup --> TransformerCore["Transformer Attention Blocks"]
```

(The embedding values `0.21, -0.84` are placeholders to show the shape of a row; a real row has thousands of numbers.)

### The Strawberry Problem Explained

Why can a model that passes a medical exam still miscount the `r`s in "strawberry"? Because it never receives the letters:

```
Human Perception:
  s - t - r - a - w - b - e - r - r - y   <-- 10 letters, exactly 3 'r's

LLM Perception (cl100k_base tokenizer, checked with tiktoken 0.14.0):
  ┌─────────┬─────────┬───────────┐
  │  "str"  │  "aw"   │  "berry"  │
  │ ID: 496 │ ID: 675 │ ID: 15717 │
  └─────────┴─────────┴───────────┘
  The model receives ONLY three IDs: [496, 675, 15717].
  It does NOT receive 10 individual character symbols.
```

The model can still *learn* facts about spelling from text that talks about spelling, which is why larger models often get such questions right. The point is that spelling is not given to it directly: it has to be inferred.

---

## 2. Words vs. Characters vs. Subword Tokens

Why did modern AI converge on **Subword Tokenization** rather than whole words or raw characters?

| Approach | Vocabulary Size ($|\mathcal{V}|$) | Average Sequence Length | Out-of-Vocabulary (OOV) | Hardware Efficiency |
| :--- | :--- | :--- | :--- | :--- |
| **Word-Level** | Massive ($> 500,000$ words) | Shortest ($1\times$) | **Catastrophic**: Any typo, slang, or new term becomes `<UNK>` (Unknown). | Poor; a large embedding table: $500{,}000 \times 4096 \times 4\text{ bytes (float32)} \approx 8.2\text{ GB}$ for that one matrix. |
| **Character-Level** | Tiny ($256$ bytes) | **Much longer** (about 4 characters per English token, so roughly $4\times$ more positions) | **Zero**: Can represent any byte sequence without `<UNK>`. | **Poor**: Self-attention compares every pair of positions ($O(N^2)$); $4\times$ more positions means about $16\times$ more pair comparisons. |
| **Subword-Level (BPE)** | **Practical ($32,000 - 200,000$)** | **Balanced** (about 1.3 tokens per English word) | **Zero** (byte-level BPE): frequent words are 1 token; rare words split into smaller pieces, down to single bytes. | **Good**: sequence length stays manageable while the vocabulary stays a few hundred thousand rows at most. |

The "about 4 characters" and "about three-quarters of a word" figures are OpenAI's own rules of thumb for English text ([Understanding and counting tokens](https://help.openai.com/en/articles/4936856-understanding-and-counting-tokens)); they are estimates, and the lessons that follow measure the real ratio for specific text.

---

## 3. The Leading Space Traps: Why `" word"` $\neq$ `"word"`

In Byte-Pair Encoding tokenizers (like GPT's `cl100k_base`), **spaces are not discarded**; they are fused into the beginning of the following word.

```
Text String              Token Representation        Token ID
"apple"               -> ["apple"]                -> [23182]
" apple" (with space) -> [" apple"]               -> [24149]   <-- ENTIRELY DIFFERENT ID
" apple " (trailing)  -> [" apple", " "]          -> [24149, 220]
```

Because `"apple"` and `" apple"` map to different IDs, they get different embedding rows. A single stray space changes the input the model sees.

<!-- play: genai-token-explorer -->

---

## 4. Worked Example: The Trailing Space That Defeats a Prompt Cache

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions, not measurements).** An application sends the same 12,000-token system prompt with every request, followed by a short user question. The provider offers prompt caching: cached input tokens are billed at a fraction of the normal input rate. For the arithmetic we assume cached tokens cost 10% of the normal rate. That is the multiplier [Anthropic documents for cache reads on most models](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) and a discount [OpenAI documents as "up to 95%"](https://developers.openai.com/api/docs/guides/prompt-caching); check the current multiplier for your model before you rely on it.

**The change.** A front-end change starts adding a trailing space to one line near the *top* of the system prompt template.

```mermaid
sequenceDiagram
    autonumber
    participant App as Application
    participant Prov as Model provider (prompt cache)

    Note over Prov: Cached prefix: 12,000 tokens
    App->>Prov: Request with the old template
    Prov-->>App: 12,000 tokens read from cache
    App->>Prov: Request with a stray space near the top
    Note over Prov: Token sequence differs at the first changed token
    Prov-->>App: Almost nothing matches, nearly all 12,000 tokens billed at the full rate
```

**Why it happens.** Both [OpenAI](https://developers.openai.com/api/docs/guides/prompt-caching) ("Cache reuse requires the entire rendered prefix to match") and [Anthropic](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) ("Cache hits require 100 percent identical prompt segments") match a **prefix**: the request is reused only up to the first token that differs. You can see the mechanism in the token IDs: `"apple"` is `[23182]`, but `"apple "` becomes `[23182, 220]`, an extra token. Everything after the first difference is a different sequence, even though it is textually the same.

**The arithmetic.** With the assumptions above, per request:

- before the change: 12,000 tokens x 0.10 = 1,200 full-rate-equivalent tokens;
- after the change, if the space is near the top and almost nothing matches: 12,000 x 1.00 = 12,000 full-rate-equivalent tokens;
- ratio: 12,000 / 1,200 = **10x** the input cost for the prompt part of every request, with no change in the output the user sees.

If the stray space were at the very end of the prompt instead, only the tokens after it would miss; position matters.

**What would catch it.**

1. Test that the rendered prompt prefix is byte-for-byte identical across template versions (hash the first N tokens in a unit test).
2. Normalize template text before sending (`prompt.strip()` on the pieces you control).
3. Watch the cached-token count the API returns in its usage fields; a sudden drop to zero is the alarm.

---

## 5. Runnable Python Example: Token Inspection

The program below needs `tiktoken`, which the browser's Python does not have, so it has no Run button. Run it on your machine (`pip install tiktoken`); the output shown was produced by running it with tiktoken 0.14.0.

### Python (`token_inspector.py`)

```python
import tiktoken
from typing import List, Tuple

def inspect_tokens(text: str, encoding_name: str = "cl100k_base") -> List[Tuple[int, bytes]]:
    """
    Encodes text and returns token IDs paired with their exact raw byte representations.
    """
    enc = tiktoken.get_encoding(encoding_name)
    token_ids = enc.encode(text)
    
    # Extract exact byte representation for each token ID
    token_bytes = [enc.decode_single_token_bytes(tid) for tid in token_ids]
    return list(zip(token_ids, token_bytes))

def normalize_prompt_for_caching(prompt: str) -> str:
    """Eliminates accidental whitespace boundaries that cause cache misses."""
    return prompt.strip()

if __name__ == "__main__":
    enc = tiktoken.get_encoding("cl100k_base")
    sample_text = "Tokenization is essential for strawberry"

    print(f"=== BPE TOKEN INSPECTION ({enc.name}) ===")
    print(f"Original Text: '{sample_text}'\n")
    
    token_details = inspect_tokens(sample_text)
    print(f"{'Token ID':<10} | {'Byte Content':<20} | {'Decoded String'}")
    print("-" * 50)
    for tid, b in token_details:
        decoded = b.decode("utf-8", errors="replace")
        print(f"{tid:<10} | {str(b):<20} | '{decoded}'")

    print(f"\nTotal Word Count:  {len(sample_text.split())} words")
    print(f"Total Token Count: {len(token_details)} tokens")
```

**Output:**

```text
=== BPE TOKEN INSPECTION (cl100k_base) ===
Original Text: 'Tokenization is essential for strawberry'

Token ID   | Byte Content         | Decoded String
--------------------------------------------------
3404       | b'Token'             | 'Token'
2065       | b'ization'           | 'ization'
374        | b' is'               | ' is'
7718       | b' essential'        | ' essential'
369        | b' for'              | ' for'
73700      | b' strawberry'       | ' strawberry'

Total Word Count:  5 words
Total Token Count: 6 tokens
```

Look at the last row: with a leading space, `' strawberry'` is a single token (73700), but the bare word `strawberry` at the start of a string is three tokens (`str`, `aw`, `berry`). Same word, different token boundaries, depending on the space in front of it.

---

## 6. Practical CLI Workflows: Inspecting Token Boundaries

Use Python directly from the terminal to inspect how tokenizers split technical terms and non-Latin scripts:

```bash
python -c "
import tiktoken
enc = tiktoken.get_encoding('cl100k_base')

def show(label, s):
    ids = enc.encode(s)
    print(f'{label:<20}: {len(ids)} tokens -> {ids}')

show('English', 'Hello world')
show('English (Space)', ' Hello world')
show('Strawberry', 'strawberry')
show('Code', 'def calculate_tax():')
show('Hindi', 'नमस्ते दुनिया')
"
```

**Expected Output** (tiktoken 0.14.0, `cl100k_base`):
```
English             : 2 tokens -> [9906, 1917]
English (Space)     : 2 tokens -> [22691, 1917]
Strawberry          : 3 tokens -> [496, 675, 15717]
Code                : 4 tokens -> [755, 11294, 25598, 4658]
Hindi               : 13 tokens -> [61196, 88344, 79468, 31584, 97, 35470, 15272, 99, 73753, 61196, 43411, 107, 24810]
```

`"नमस्ते दुनिया"` ("hello world" in Hindi, 13 characters, 37 bytes in UTF-8) needs **13 tokens**, against 2 for the English `Hello world`. That is the multilingual token tax, and Lesson 14 measures it properly.

---

## Hands-on lab: count tokens and watch one space break a cache

**Goal.** By the end you will have measured the characters-per-token ratio of a sentence, seen six spellings of one word get six different IDs, and computed how much of a prompt a prompt cache can still reuse after a single stray space.

**Setup.** Steps 1 to 3 need `tiktoken` (`pip install tiktoken`, version 0.14.0 produced the outputs below), so they are run on your machine. Step 4 is plain Python and has a Run button.

### Step 1: Measure a sentence

Save as `step1.py` and run it.

```python
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")

text = ("The cache only helps if the start of the prompt never changes. "
        "A stray space near the top changes every token after it.")

ids = enc.encode(text)
print("characters:", len(text))
print("words     :", len(text.split()))
print("tokens    :", len(ids))
print("chars per token:", round(len(text) / len(ids), 2))
print("tokens per word:", round(len(ids) / len(text.split()), 2))
print([enc.decode([i]) for i in ids])
```

**Output:**

```text
characters: 119
words     : 23
tokens    : 25
chars per token: 4.76
tokens per word: 1.09
['The', ' cache', ' only', ' helps', ' if', ' the', ' start', ' of', ' the', ' prompt', ' never', ' changes', '.', ' A', ' stray', ' space', ' near', ' the', ' top', ' changes', ' every', ' token', ' after', ' it', '.']
```

The ratio is a property of this sentence: 119 characters in 25 tokens is 4.76 characters per token, a little above the "about 4" rule of thumb. The tokens carry their leading space (`' cache'`, `' only'`), which is the idea of Section 3 in action.

### Step 2: Spell one word six ways

```python
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")
for s in ["apple", " apple", "apple ", "Apple", " Apple", "APPLE"]:
    print(f"{s!r:10} -> {enc.encode(s)}")
```

**Output:**

```text
'apple'    -> [23182]
' apple'   -> [24149]
'apple '   -> [23182, 220]
'Apple'    -> [27665]
' Apple'   -> [8325]
'APPLE'    -> [79099]
```

Every spelling has its own ID (so its own embedding row), and `'apple '` is the only one that is two tokens: the word, then a lone space (`220`).

### Step 3: Add one stray space to a prompt

A three-line system prompt, and the same prompt with one trailing space after the first full stop.

```python
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")
system = "You are a careful assistant.\nAnswer in one sentence.\nCite the source."
changed = system.replace("careful assistant.", "careful assistant. ", 1)   # one stray trailing space on line 1

a, b = enc.encode(system), enc.encode(changed)
print("original:", len(a), "tokens")
print("changed :", len(b), "tokens")
print("original ids:", a)
print("changed  ids:", b)
```

**Output:**

```text
original: 16 tokens
changed : 17 tokens
original ids: [2675, 527, 264, 16994, 18328, 627, 16533, 304, 832, 11914, 627, 34, 635, 279, 2592, 13]
changed  ids: [2675, 527, 264, 16994, 18328, 13, 720, 16533, 304, 832, 11914, 627, 34, 635, 279, 2592, 13]
```

The changed prompt has 17 tokens, not 16. Look at positions 5 to 6: the original has one token `627` for `.` followed by a newline, while the changed text has `13` (`.`) and `720` (a space followed by a newline). A merge that used to fire cannot fire any more, and every ID after that point shifts by one position.

### Step 4: How much of the prefix is still cached?

A prompt cache reuses the longest run of identical tokens from the start. This program is stdlib-only: press Run.

```python
# The two id lists are the output of Step 3.
original = [2675, 527, 264, 16994, 18328, 627, 16533, 304, 832, 11914, 627, 34, 635, 279, 2592, 13]
changed  = [2675, 527, 264, 16994, 18328, 13, 720, 16533, 304, 832, 11914, 627, 34, 635, 279, 2592, 13]

def shared_prefix(a, b):
    n = 0
    while n < min(len(a), len(b)) and a[n] == b[n]:
        n += 1
    return n

k = shared_prefix(original, changed)
print("tokens that still match from the start:", k, "of", len(original))

# Assumption from the lesson: cached tokens cost 10% of the normal rate.
before = len(original) * 0.10
after = k * 0.10 + (len(changed) - k) * 1.00
print("input cost before:", round(before, 2), "units")
print("input cost after :", round(after, 2), "units")
print("ratio:", round(after / before, 1), "x")
```

**Output:**

```text
tokens that still match from the start: 5 of 16
input cost before: 1.6 units
input cost after : 12.5 units
ratio: 7.8 x
```

Only 5 of the 16 tokens still match, so under the lesson's assumption (cached tokens cost 10% of the normal rate) the input cost of this toy prompt is 7.8 times higher, although the text looks the same to a person. A real system prompt is thousands of tokens long, so the loss is much larger in absolute terms; the toy prompt shows the shape, not the size.

### Change one thing and predict

In Step 3, move the stray space from the end of the first line to the end of the second line (`"sentence."` becomes `"sentence. "`). **Before you run it**, write down how many of the 16 tokens you expect to still match, and then what you expect if the space goes at the very end of the prompt.

<details>
<summary>Answer</summary>

```text
space at the end of line 1: 16 vs 17 tokens, first 5 identical -> 31% of the original prefix still matches
space at the end of line 2: 16 vs 17 tokens, first 10 identical -> 62% of the original prefix still matches
space at the very end     : 16 vs 17 tokens, first 16 identical -> 100% of the original prefix still matches
```

The later the change, the more of the prefix survives: 5 of 16 for a space on line 1, 10 of 16 on line 2, and all 16 when the space is appended at the end (the original is then a complete prefix of the changed prompt). A trailing space at the end of a prompt costs one extra token, while one near the top can cost almost the whole prefix. That is why the worked example in Section 4 put the stray space "near the top".
</details>

### Stretch

Replace the space with other invisible differences: a tab, a non-breaking space (`"\u00a0"`), `"\r\n"` instead of `"\n"`. For each, report the token count and the length of the shared prefix. Which of them would a code review of a prompt template miss, and which would a unit test that compares token IDs catch?

### What you should have noticed

The model and the cache both work on token IDs, not on the text you see. Two strings that differ by one invisible character are different inputs: they can have different token counts, different IDs from the first change onward, and (for a cache) a different bill. Counting tokens with the real tokenizer, instead of dividing the character count by four, is the habit this lesson is trying to build.

---

## 7. Operational Validation Checkpoints

Confirm your understanding of tokenization mechanics with these scenarios.

<details>
<summary><b>Checkpoint 1: Why does a short Hindi phrase need so many more tokens than its English translation?</b></summary>

**The Multilingual Token Tax:**
- **Vocabulary merges follow the training text.** A BPE vocabulary is built by merging the pairs that occur most often in the text it was trained on. Scripts that are rare in that text get fewer merges, so words split into smaller pieces. (OpenAI has not published the language mix used to train `cl100k_base`, so do not quote a percentage.)
- **Measured here:** `Hello world` is 2 tokens; `नमस्ते दुनिया` is 13 tokens, about one per character. That is roughly 6.5x for this one phrase. It is one sample, not a general rate.
- **Byte fallback:** in the Hindi run above, tokens 97, 99 and 107 are single bytes (`b'\xa4'`, `b'\xa6'`, `b'\xaf'`): a character cut in the middle of its three UTF-8 bytes. The tokenizer can always fall back to raw bytes, which is why it never needs an unknown token.
</details>

<details>
<summary><b>Checkpoint 2: Why can a trailing space in a prompt change the model's output?</b></summary>

**The Tokenizer Space Binding Effect:**
In `cl100k_base`, a space usually binds to the *beginning* of the next word (`" apple"` is one token), so text that *ends* in a space gets a token (`220`) that the model rarely sees at the end of natural text. Compare the real tokens: `"Answer:"` is `[16533, 25]`, while `"Answer: "` is `[16533, 25, 220]`. The model must now continue from a lone-space token instead of from the colon, which is a position training text almost never presents. (In `cl100k_base`, digits are split from a leading space, so even `"Answer: 4"` is `[16533, 25, 220, 19]`: the space is its own token there. Other tokenizers differ.) Remove trailing whitespace from a prompt unless you know the tokenizer.
</details>

<details>
<summary><b>Checkpoint 3: What happens when an LLM encounters a character that does not exist in its vocabulary?</b></summary>

**Byte-Level Fallback:**
In **byte-level BPE** tokenizers such as `cl100k_base` (GPT-4) there is no unknown token: all 256 single-byte values are in the vocabulary (checked: 256 of 256 present in `cl100k_base`).
- If an unseen emoji or rare symbol appears, the tokenizer breaks the character into its UTF-8 bytes and emits one token per byte (or per byte group that has a merge).
- Any byte sequence can therefore be encoded without an `<UNK>` token. (Other tokenizer families, such as WordPiece in BERT, do have an unknown token; Lesson 05 covers them.)
</details>

---

## Key takeaways

- **What does the model receive for `strawberry`?** Three integer IDs, `[496, 675, 15717]` in `cl100k_base`, not ten letters; with a leading space, ` strawberry` is a single token (`73700`).
- **Is the word apple the same input with and without a leading space?** No: with a leading space it is ID `24149`, without it `23182`, and with a trailing space it is two tokens, `[23182, 220]`.
- **How many tokens do `Hello world` and its Hindi translation take?** 2 against 13 in `cl100k_base`, because merges follow the training text, and scripts that are rare in it get fewer merges.
- **Where does a stray space hurt a prompt cache most?** Near the top: in the lab 5 of 16 tokens still matched, against all 16 for a space at the very end, because a cache matches only a prefix.
- **Does `cl100k_base` have an unknown token?** No: all 256 single-byte values are in its vocabulary, so any text can be encoded as bytes.
- **Is "four characters per token" a law?** No, it is OpenAI's rule of thumb for English; the lab sentence measured 4.76 (119 characters, 25 tokens), so count with the real tokenizer.

## Glossary: terms in one line

- **token**: a piece of text, often a word fragment together with its leading space, that the model reads as one integer ID.
- **vocabulary**: the fixed table of every token and its ID; `cl100k_base` has 100,256 ordinary tokens.
- **token ID**: the integer that picks a token's row in the embedding matrix.
- **byte-level BPE**: a tokenizer whose base alphabet is the 256 byte values, so it never needs an unknown token.
- **prompt cache**: a provider feature that reuses work on an identical prompt prefix, so the first changed token ends the reuse.

---

## Further Reading & Sources

- [Understanding and counting tokens (OpenAI Help Center)](https://help.openai.com/en/articles/4936856-understanding-and-counting-tokens) - the "about 4 characters / three-quarters of a word" rules of thumb for English.
- [Neural Machine Translation of Rare Words with Subword Units (Sennrich, Haddow, Birch, 2015)](https://arxiv.org/abs/1508.07909) - the paper that brought byte-pair encoding to neural language models.
- [Prompt caching (OpenAI)](https://developers.openai.com/api/docs/guides/prompt-caching) and [Prompt caching (Anthropic)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) - both match an exact prompt prefix; used in the worked example.
- [tiktoken (OpenAI, GitHub)](https://github.com/openai/tiktoken) - the library every example here uses.

---

## Next

Continue the standalone series with [FlashAttention](../../05-gpus-and-genai-hardware/08-flashattention-and-memory-efficient-kernels/README.md). Once the token rows are ready, how can attention process them while moving less data?

Continue to **[01-text-encoding-bytes-unicode-and-utf-8](../01-text-encoding-bytes-unicode-and-utf-8/README.md)** to master the underlying binary wire formats of text: ASCII, Unicode Code Points, and UTF-8 byte encoding.
