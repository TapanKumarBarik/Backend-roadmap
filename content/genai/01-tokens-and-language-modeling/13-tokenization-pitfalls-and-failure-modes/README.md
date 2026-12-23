# Module 13: Tokenization Pitfalls and Failure Modes

> **Prerequisites:** [Module 03: Byte-Pair Encoding Explained](../03-byte-pair-encoding-explained/README.md), [Module 09: Special Tokens](../09-special-tokens/README.md)  
> **Estimated Reading Time:** 25 minutes  
> **Target Audience:** AI Backend Engineers, Prompt Infrastructure Architects, LLM Reliability Engineers

> [!TIP]
> **The Golden Rule of Tokenization Pitfalls**  
> What appears to be an LLM "reasoning failure" is frequently a **tokenization representation blindspot**. LLMs do not see characters, place-value digits, or cosmetic whitespace; they see integer token IDs. Do not make a model do character manipulation or multi-digit arithmetic directly on raw subwords where code can do it: pre-process numerical and character inputs, normalize whitespace, and know which tokens in your vocabulary are rarely trained.

---

## 1. Visual Mental Models: The Representation Blindspot

When software engineers interact with language models, they assume the model perceives text as a sequential stream of UTF-8 characters. In reality, the tokenizer sits between your text and the model, and the model never sees what it removed:

```mermaid
sequenceDiagram
    autonumber
    actor User as User Prompt
    participant Tok as BPE Tokenizer
    participant Model as Transformer

    User->>Tok: "How many 'r's are in strawberry?"
    Note over Tok: cl100k_base splits it into ['str', 'aw', 'berry']
    Tok->>Model: Token IDs [496, 675, 15717] (no separate 'r' symbols)
    Model-->>User: The model must infer the spelling from training, so some answers are wrong
```

Because characters are merged into larger subwords, individual letters are not separate inputs; the model has to learn spellings from text.

---

## 2. Taxonomy of Major Tokenization Failure Modes

```mermaid
flowchart TD
    P1["1. Character Blindness -> Fails letter counting & anagrams"] --> P2["2. Digit Chunking Chaos -> Fails multi-digit math & ledgers"]
    P2 --> P3["3. Whitespace & Case Drift -> Cache busting & API flakiness"]
    P3 --> P4["4. Glitch Tokens -> Loops & refusals ('SolidGoldMagikarp')"]
```

---

### Measured Tokenization Pitfall Grid

| Failure Vector | `r50k_base` (GPT-3 era) | `cl100k_base` (GPT-4) | `o200k_base` (GPT-4o), Llama 3, DeepSeek-V3 | Llama 1/2, Gemma 2 (SentencePiece) | Engineering Mitigation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Digit splitting** (`1234567890`) | `123` `45` `678` `90` (uneven) | `123` `456` `789` `0` | Same 3-digit groups from the left (checked for all of these) | One token per digit | Do arithmetic in code; canonicalize number formats |
| **Leading whitespace** | `hello` and ` hello` differ | `hello` and ` hello` differ (15339 vs 24748) | differ (24912 vs 40617 in `o200k_base`) | differ (a leading `▁` marks a space) | Normalize whitespace; keep prompts byte-identical across versions |
| **Character introspection** (`strawberry`) | merged into pieces | `str` `aw` `berry` | `st` `raw` `berry` in `o200k_base` | merged into pieces | Spell the word out first, or use code |
| **Glitch-token candidates** (` SolidGoldMagikarp`) | **1 token** (ID 43453) | 5 tokens | 5 tokens in `o200k_base` | not measured | Audit rarely-trained tokens (Lesson 08 cites the detection paper) |
| **Code indentation** (12 spaces + `return x`) | 14 tokens | 4 tokens | 4 tokens in `o200k_base` | not measured here | Use a current tokenizer; avoid pathological whitespace |

Facts above were measured with `tiktoken` 0.14.0 and the `transformers` tokenizers for Llama 3 and DeepSeek-V3. Two corrections to common belief: `o200k_base`, Llama 3 and DeepSeek-V3 do **not** split digits one by one (they use groups of up to three); one-digit-per-token is the SentencePiece Llama 1/2 and Gemma convention.

---

## 3. Deep Dive: The Arithmetic Digit-Chunking Chaos

Consider how `cl100k_base` tokenizes numbers of increasing length:

```python
# Real tokenization output under cl100k_base (see the Python example in Section 5 to reproduce)
"123"      -> ['123']
"1234"     -> ['123', '4']
"12345"    -> ['123', '45']
"123456"   -> ['123', '456']
"1234567"  -> ['123', '456', '7']
```

Notice that the exact same sequence of digits `"4567"` splits completely differently depending on surrounding numbers:
- On its own: `"4567"` $\rightarrow$ `['456', '7']`
- With preceding digits: `"234567"` $\rightarrow$ `['234', '567']`

The digit `4` shifts from being the *units place* of chunk 1 to being the *hundreds place* of chunk 2. Because the tokenizer does not align tokens to decimal place values ($10^0, 10^1, 10^2$), the transformer's attention heads cannot implement consistent carry-over addition or subtraction algorithms without massive chain-of-thought traces.

Some tokenizers avoid the problem by giving every digit its own token (Llama 1/2 and Gemma's SentencePiece models set `split_digits`), at the cost of longer sequences. Tokenizers in the GPT-4 family, Llama 3 and DeepSeek-V3 keep groups of up to three, as measured above. [Singh and Strouse](https://arxiv.org/abs/2402.14903) report that right-to-left grouping (forced by comma-separating the number) "leads to largely improved performance" on arithmetic for models that group digits left to right.

---

## 4. Worked Example: The Same Amount, Written Two Ways

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** An agent reads payment schedules from scanned documents and is asked to confirm whether each amount matches a ledger. The documents write the same amount in two styles: `1,000,000.00` and `1000000.00`. The prompt pastes the raw text of the amount into the prompt and lets the model do the comparison and any arithmetic itself.

**What the tokenizer does, measured** (`cl100k_base`, `tiktoken` 0.14.0):

| Written as | Tokens |
| :--- | :--- |
| `1,000,000.00` | `1` `,` `000` `,` `000` `.` `00` (7 tokens, chunks of three digits aligned to the commas) |
| `1000000.00` | `100` `000` `0` `.` `00` (5 tokens, chunks cut from the left, ending in a lone `0`) |

The same number reaches the model as two different token sequences. In the first, the grouping coincides with the thousands separators; in the second, a trailing `0` stands alone and the place value of each chunk is hidden. Whether a particular model then makes arithmetic mistakes is something to **measure on an evaluation set**, not something this example proves; research on number tokenization ([Singh and Strouse, 2024](https://arxiv.org/abs/2402.14903)) found that chunking direction changes arithmetic accuracy in frontier models.

```mermaid
sequenceDiagram
    autonumber
    participant Doc as Document text
    participant Tok as Tokenizer
    participant Agent as Model
    participant Check as Deterministic check

    Doc->>Tok: "1,000,000.00"
    Tok->>Agent: 1 , 000 , 000 . 00
    Doc->>Tok: "1000000.00"
    Tok->>Agent: 100 000 0 . 00
    Note over Agent: Same value, two different inputs
    Agent->>Check: Proposed amount
    Check-->>Agent: Compare as exact decimals in code, not in the model
```

### What Went Wrong, and the Fix

- **The flaw**: money was handled as text inside the prompt, and the model was trusted to compare and compute. Any difference in how a number is written changes what the model sees.
- **The fix**:
  1. Parse amounts in code into exact decimals (`decimal.Decimal`), normalize them, and do every comparison and sum in code. Give the model results, not arithmetic.
  2. If a number must appear in a prompt, canonicalize its format first (one style, one set of separators).
  3. Put tests around the boundary: the same amount in both styles must produce the same decision.
---

## 5. Runnable Python Example

The program below needs `tiktoken`, which the browser's Python does not have, so it has no Run button. Run it on your machine (`pip install tiktoken`); the output shown was produced by running it.

### Python (`glitch_token_scanner.py`)

```python
"""
glitch_token_scanner.py
Measures four tokenizer pitfalls with tiktoken: spelling (characters), digit chunking,
leading whitespace and indentation, and glitch-token candidates across encodings.
"""

import tiktoken


def pieces(enc: tiktoken.Encoding, text: str) -> list:
    return [enc.decode([t]) for t in enc.encode(text)]


def inspect_tokenization_pitfalls() -> None:
    cl = tiktoken.get_encoding("cl100k_base")
    r50 = tiktoken.get_encoding("r50k_base")
    o200 = tiktoken.get_encoding("o200k_base")

    print("=== 1. Character Introspection (Strawberry Test) ===")
    word = "strawberry"
    print(f"cl100k_base: '{word}' -> {pieces(cl, word)}")
    print(f"o200k_base:  '{word}' -> {pieces(o200, word)}")
    print("Neither tokenization has one token per letter, so the three r's are not separate symbols.\n")

    print("=== 2. Digit Chunking Inconsistency (cl100k_base) ===")
    for num in ["4567", "234567", "1000000"]:
        print(f"Number: {num:<10} -> Chunks: {pieces(cl, num)}")
    print("The digits 4567 are cut differently when '23' comes before them.\n")

    print("=== 3. Leading Whitespace Token Mutation (cl100k_base) ===")
    for v in ["hello", " hello", "Hello", " strawberry", "strawberry"]:
        ids = cl.encode(v)
        print(f"Text: {v!r:<15} -> Token IDs: {ids} -> Count: {len(ids)}")
    print("' strawberry' (with a space) is 1 token; 'strawberry' is 3.\n")

    print("=== 4. Indentation: tokens for '\\n' + 12 spaces + 'return x' ===")
    line = "\n" + " " * 12 + "return x"
    for name, enc in [("r50k_base", r50), ("cl100k_base", cl), ("o200k_base", o200)]:
        print(f"{name:<12} {len(enc.encode(line)):>2} tokens")
    print()

    print("=== 5. Glitch-token candidates: tokens needed for ' SolidGoldMagikarp' ===")
    for name, enc in [("r50k_base", r50), ("cl100k_base", cl), ("o200k_base", o200)]:
        print(f"{name:<12} {len(enc.encode(' SolidGoldMagikarp'))} token(s): {enc.encode(' SolidGoldMagikarp')}")


if __name__ == "__main__":
    inspect_tokenization_pitfalls()
```

**Output** (`tiktoken` 0.14.0):

```text
=== 1. Character Introspection (Strawberry Test) ===
cl100k_base: 'strawberry' -> ['str', 'aw', 'berry']
o200k_base:  'strawberry' -> ['st', 'raw', 'berry']
Neither tokenization has one token per letter, so the three r's are not separate symbols.

=== 2. Digit Chunking Inconsistency (cl100k_base) ===
Number: 4567       -> Chunks: ['456', '7']
Number: 234567     -> Chunks: ['234', '567']
Number: 1000000    -> Chunks: ['100', '000', '0']
The digits 4567 are cut differently when '23' comes before them.

=== 3. Leading Whitespace Token Mutation (cl100k_base) ===
Text: 'hello'         -> Token IDs: [15339] -> Count: 1
Text: ' hello'        -> Token IDs: [24748] -> Count: 1
Text: 'Hello'         -> Token IDs: [9906] -> Count: 1
Text: ' strawberry'   -> Token IDs: [73700] -> Count: 1
Text: 'strawberry'    -> Token IDs: [496, 675, 15717] -> Count: 3
' strawberry' (with a space) is 1 token; 'strawberry' is 3.

=== 4. Indentation: tokens for '\n' + 12 spaces + 'return x' ===
r50k_base    14 tokens
cl100k_base   4 tokens
o200k_base    4 tokens

=== 5. Glitch-token candidates: tokens needed for ' SolidGoldMagikarp' ===
r50k_base    1 token(s): [43453]
cl100k_base  5 token(s): [22925, 26509, 34015, 1609, 8035]
o200k_base   5 token(s): [35764, 30717, 20101, 507, 11784]
```

## 6. Practical Hands-On Verification Workflows

### Verification 1: Inspecting Digit Chunking via Python CLI

Verify how your target tokenizer splits numeric calculations:

```bash
python -c "
import tiktoken
enc = tiktoken.get_encoding('cl100k_base')
expr = '123456 + 789012'
print('Tokens:', [enc.decode([t]) for t in enc.encode(expr)])
"
```

**Expected Output:**
```
Tokens: ['123', '456', ' +', ' ', '789', '012']
```

### Verification 2: Demonstrating Leading Whitespace Token Drift

Observe how a missing leading space alters the generated token array:

```bash
python -c "
import tiktoken
enc = tiktoken.get_encoding('cl100k_base')
print('Without Space:', enc.encode('strawberry'))
print('With Space:   ', enc.encode(' strawberry'))
"
```

**Expected Output:**
```
Without Space: [496, 675, 15717]
With Space:    [73700]
```

### Verification 3: Verifying Glitch Tokens in Legacy Vocabularies

```bash
python -c "
import tiktoken
enc = tiktoken.get_encoding('r50k_base')
for token_str in [' SolidGoldMagikarp', ' TheNitromeFan']:
    print(token_str, '->', enc.encode(token_str))
"
```

**Expected Output:**
```
 SolidGoldMagikarp -> [43453]
 TheNitromeFan -> [42090]
```

In `r50k_base` each of these odd strings is a single token. Try the same strings with `cl100k_base`: they split into several ordinary tokens.

---

## 7. Operational Validation Checkpoints

### Scenario 1: The Strawberry Counting Anomaly
<details>
<summary><strong>Question:</strong> Some models answer "2" when asked "How many 'r's are in strawberry?", but get "3" when asked to "spell strawberry with hyphens and count the 'r's". (Newer models often answer both correctly; the mechanism is still worth understanding.) Why does altering the output format help?</summary>

**Answer:**
Under `cl100k_base`, `"strawberry"` is ingested as `['str', 'aw', 'berry']` (and as `['st', 'raw', 'berry']` under `o200k_base`). The attention heads cannot directly query the character representation because characters do not exist as independent tokens in the input tensor.

When the model is instructed to output the word hyphenated (`s - t - r - a - w - b - e - r - r - y`), the autoregressive decoder is forced to generate each letter individually into its own KV cache slot. 

Once those individual letter tokens exist in the generated prefix context, subsequent attention heads can attend to each distinct `'r'` token directly, turning a blind guessing task into an observable sequence counting task.
</details>

### Scenario 2: Indentation Token Inflation in Code Generation
<details>
<summary><strong>Question:</strong> A team compares two tokenizers on the same indented Python code and finds one needs several times as many tokens for the whitespace. What tokenization mechanism causes the difference, and how large is it?</summary>

**Answer:**
Older tokenizers have no vocabulary entries for runs of spaces, so each space of indentation becomes its own token. Measured: a newline, 12 spaces and `return x` is **14 tokens in `r50k_base`** and **4 tokens in `cl100k_base`** (and in `o200k_base`). `cl100k_base` has single tokens for long runs of spaces (a run of 12 is covered by one token plus the leading space of the next word).

Inflation like that fills the context window, raises cost, and slows generation, because each extra token is another decoding step. Check the token count of representative code before picking a model or a formatter.
</details>


### Scenario 3: Untrained Glitch Tokens in Embeddings
<details>
<summary><strong>Question:</strong> What is a "glitch token" such as <code>SolidGoldMagikarp</code>, and why can it make a model behave strangely?</summary>

**Answer:**
A glitch token is a vocabulary entry that the model's training barely touched. Land and Bartolo ([*Fishing for Magikarp*](https://arxiv.org/abs/2405.05417)) define it as a "token present in the tokenizer vocabulary but nearly or entirely absent during model training", and attribute the problem to tokenizers being built separately from model training. In `r50k_base`, ` SolidGoldMagikarp` is a single token (ID 43453, measured above). When a token's embedding was rarely or never updated, feeding it to the model gives an input the network has no learned meaning for, and the output can be erratic.

The first public write-up, by Rumbelow and Watkins ([LessWrong, 5 February 2023](https://www.lesswrong.com/posts/aPeJE8bSo6rAFoLqg/solidgoldmagikarp-plus-prompt-generation)), documented that GPT-2 and GPT-3 models evade, hallucinate or produce bizarre output when asked to repeat such tokens. Its own explanation of *why* those strings were in the vocabulary is labelled "A possible, partial explanation": treat claims about where specific tokens came from as hypotheses. In `cl100k_base` and `o200k_base` the same string splits into 5 ordinary tokens, so it is no longer a single rarely-trained entry.
</details>

---

## Further Reading & Sources

- [Tokenization counts: the impact of tokenization on arithmetic in frontier LLMs (Singh and Strouse, 2024)](https://arxiv.org/abs/2402.14903) - number chunking direction and accuracy.
- [Fishing for Magikarp: Automatically Detecting Under-trained Tokens in Large Language Models (Land and Bartolo, 2024)](https://arxiv.org/abs/2405.05417) - definition and detection of glitch tokens.
- [SolidGoldMagikarp (plus, prompt generation) (Rumbelow and Watkins, 2023)](https://www.lesswrong.com/posts/aPeJE8bSo6rAFoLqg/solidgoldmagikarp-plus-prompt-generation) - the first documentation of anomalous GPT-2/GPT-3 tokens.

---

## 8. Summary & Next Steps

Tokenization pitfalls represent the boundary where human textual intuition collides with tokenizer reality. Remember:
- LLMs do not see characters; character counting failures are structural subword blindspots.
- Digit grouping does not align with decimal place values; never rely on raw subwords for multi-digit calculations.
- Leading spaces and capitalization change token IDs; normalize prompts.
- Glitch tokens are vocabulary entries the model barely saw in training; scan for them (Land and Bartolo) before relying on a vocabulary.

Continue to [Module 14: Multilingual Tokenization](../14-multilingual-tokenization/README.md) to explore the multilingual token tax, fertility rates, and cross-lingual compression efficiency.
