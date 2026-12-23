# What Is a Token: The Atomic Currency of LLMs

> **Difficulty**: Beginner-Intermediate | **Estimated Time**: 30m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Tokenization:**
> **The model never sees letters or words; it sees discrete integer IDs.** An LLM does not read English or code; it processes a sequence of integers looked up from a fixed vocabulary table (e.g. `cl100k_base`, with 100,256 ordinary tokens; `tiktoken` reports 100,277 because the special tokens are numbered above them). Asking an LLM to count the letters in *"strawberry"* is hard because the word reaches the model as three opaque subword IDs (`['str', 'aw', 'berry']` in `cl100k_base`), not as ten letters.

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

The "about 4 characters" and "about three-quarters of a word" figures are OpenAI's own rules of thumb for English text ([What are tokens and how to count them](https://help.openai.com/en/articles/4936856-what-are-tokens-and-how-to-count-them)); they are estimates, and the lessons that follow measure the real ratio for specific text.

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

## Further Reading & Sources

- [What are tokens and how to count them (OpenAI Help Center)](https://help.openai.com/en/articles/4936856-what-are-tokens-and-how-to-count-them) - the "about 4 characters / three-quarters of a word" rules of thumb for English.
- [Neural Machine Translation of Rare Words with Subword Units (Sennrich, Haddow, Birch, 2015)](https://arxiv.org/abs/1508.07909) - the paper that brought byte-pair encoding to neural language models.
- [Prompt caching (OpenAI)](https://developers.openai.com/api/docs/guides/prompt-caching) and [Prompt caching (Anthropic)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) - both match an exact prompt prefix; used in the worked example.
- [tiktoken (OpenAI, GitHub)](https://github.com/openai/tiktoken) - the library every example here uses.

---

## Next

Continue to **[01-text-encoding-bytes-unicode-and-utf-8](../01-text-encoding-bytes-unicode-and-utf-8/README.md)** to master the underlying binary wire formats of text: ASCII, Unicode Code Points, and UTF-8 byte encoding.
