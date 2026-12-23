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

## Going deeper: where the digit groups come from

Section 3 shows that `cl100k_base` cuts `1234567` into `123`, `456`, `7`, but not why. The groups are not learned by BPE: they come from a regular expression that runs *before* BPE.

**Mechanism, step by step.**

1. **Pre-tokenization.** Before any merge is applied, the text is cut into pieces by a regular expression, the encoding's `pat_str` (tiktoken exposes it as the attribute `_pat_str`; it is a private name, so it may change). In `cl100k_base` and `o200k_base` one alternative of that pattern is `\p{N}{1,3}`: a run of one to three digits. Matching goes left to right, so a long run of digits is cut into groups of three from the left, and whatever is left over (1 or 2 digits) forms the last group.
2. **BPE inside each piece.** Merges are applied within a piece and never across the boundary between two pieces. Every one of the 1,000 strings `000` to `999` is a single token in both encodings (the lab checks it), so each three-digit group becomes exactly one token.
3. **Result.** A number of $d$ digits becomes $\lceil d/3 \rceil$ tokens, and the *last* group, the one holding the units digit, has $d \bmod 3$ digits (or 3 if that is 0). So the role of a given digit depends on how many digits come after it, modulo 3.

**A worked trace.** `4567` is cut as `456` + `7`: the digit `4` is the hundreds digit of the first group. In `234567` the pieces are `234` + `567`, and the same `4` is now the units digit of the first group. The model receives the identical character in a different position of a different token, and no token boundary marks a thousand or a million.

**A harder case: separators.** If the writer puts commas in (`1,234,567`) the pattern sees the digit runs `1`, `234` and `567` separately, so the groups are aligned from the right, whatever the number's length: the units digit is always in a group of three after a comma. The cost is extra tokens (the lab measures 5 instead of 3 for 7 to 9 digits). And it depends on the tokenizer: the older `r50k_base` pattern matches a whole digit run at once, leaving BPE to cut it, so `1234567` came out as `123` `45` `67`, and even `1,234,567` ended with `5` `67`.

**An honest limit.** This explains what the model *receives*. It does not show how well any particular model does arithmetic: that depends on the model and has to be measured on your own cases. The research the lesson cites (Singh and Strouse) reports that the direction of the grouping changes accuracy in the models they tested; the lab does not test a model.

---

## Hands-on lab: write the number rule, trace a real tokenizer, and see what spacing does

**Goal.** By the end you will have written the digit rule yourself and checked it against two real encodings on thousands of numbers, traced the pre-tokenizer and BPE step by step, measured what a trailing space does to a prompt, and counted the tokens that contain the letter `r` in `strawberry`.

**Setup.** Step 1 is standard-library Python (Run button). Steps 2 to 5 need `pip install tiktoken` (version 0.14.0 produced the output; it installs the `regex` package that Step 2 imports).

### Step 1: The number rule, by hand

```python
import re


def chunks(text):
    """The number rule of cl100k_base and o200k_base, by hand: runs of digits are cut into groups of up to 3 from the left."""
    return re.findall(r"\d{1,3}|\D+", text)


print(f"{'digits':>6}  {'chunk sizes, plain':<20} {'units digit in a group of':>25}   {'with commas':<24} {'units digit in a group of':>25}")
for d in range(1, 11):
    plain = "9" * d
    commas = f"{int(plain):,}"
    p = [len(c) for c in chunks(plain)]
    c = [len(x) for x in chunks(commas) if x.isdigit()]
    print(f"{d:>6}  {str(p):<20} {p[-1]:>25}   {str(c):<24} {c[-1]:>25}")
print()
for text in ["1234567", "234567", "1,234,567", "$1234567.89"]:
    print(f"{text!r:<14} -> {chunks(text)}")
```

**Output:**

```text
digits  chunk sizes, plain   units digit in a group of   with commas              units digit in a group of
     1  [1]                                          1   [1]                                              1
     2  [2]                                          2   [2]                                              2
     3  [3]                                          3   [3]                                              3
     4  [3, 1]                                       1   [1, 3]                                           3
     5  [3, 2]                                       2   [2, 3]                                           3
     6  [3, 3]                                       3   [3, 3]                                           3
     7  [3, 3, 1]                                    1   [1, 3, 3]                                        3
     8  [3, 3, 2]                                    2   [2, 3, 3]                                        3
     9  [3, 3, 3]                                    3   [3, 3, 3]                                        3
    10  [3, 3, 3, 1]                                 1   [1, 3, 3, 3]                                     3

'1234567'      -> ['123', '456', '7']
'234567'       -> ['234', '567']
'1,234,567'    -> ['1', ',', '234', ',', '567']
'$1234567.89'  -> ['$', '123', '456', '7', '.', '89']
```

Without commas the units digit sits in a group of 1, 2 or 3 digits depending on the length (the pattern repeats every three digits); with commas it always sits in a group of three, from 4 digits on. This is the "digit chunking chaos" of Section 3 as a table.

### Step 2: Check the rule against the real tokenizers, and trace one

```python
import random
import re

import regex
import tiktoken

ENCODINGS = ["r50k_base", "cl100k_base", "o200k_base"]


def chunks(text):
    return re.findall(r"\d{1,3}|\D+", text)


rng = random.Random(1)
texts = [str(rng.randrange(10 ** rng.randint(1, 12))) for _ in range(5000)]
for name in ("cl100k_base", "o200k_base"):
    enc = tiktoken.get_encoding(name)
    bad = sum(1 for t in texts if [enc.decode([x]) for x in enc.encode(t)] != chunks(t))
    print(f"{name}: my rule differs from the real tokens on {bad} of {len(texts)} random integers (1 to 12 digits)")
print()


def trace(enc_name, text):
    enc = tiktoken.get_encoding(enc_name)
    pieces = regex.findall(enc._pat_str, text)                              # step 1: the pre-tokenizer cuts the text
    final = [[enc.decode([t]) for t in enc.encode(p)] for p in pieces]      # step 2: BPE inside each piece
    assert [x for p in final for x in p] == [enc.decode([t]) for t in enc.encode(text)]   # the two steps give the real answer
    return pieces, final


for text in ["1234567", "1,234,567"]:
    print(repr(text))
    for name in ENCODINGS:
        pieces, final = trace(name, text)
        print(f"  {name:<12} pre-tokenizer: {pieces}")
        print(f"  {'':<12} after BPE:     {final}")
```

**Output:**

```text
cl100k_base: my rule differs from the real tokens on 0 of 5000 random integers (1 to 12 digits)
o200k_base: my rule differs from the real tokens on 0 of 5000 random integers (1 to 12 digits)

'1234567'
  r50k_base    pre-tokenizer: ['1234567']
               after BPE:     [['123', '45', '67']]
  cl100k_base  pre-tokenizer: ['123', '456', '7']
               after BPE:     [['123'], ['456'], ['7']]
  o200k_base   pre-tokenizer: ['123', '456', '7']
               after BPE:     [['123'], ['456'], ['7']]
'1,234,567'
  r50k_base    pre-tokenizer: ['1', ',', '234', ',', '567']
               after BPE:     [['1'], [','], ['234'], [','], ['5', '67']]
  cl100k_base  pre-tokenizer: ['1', ',', '234', ',', '567']
               after BPE:     [['1'], [','], ['234'], [','], ['567']]
  o200k_base   pre-tokenizer: ['1', ',', '234', ',', '567']
               after BPE:     [['1'], [','], ['234'], [','], ['567']]
```

The three-line rule agrees with `cl100k_base` and `o200k_base` on all 5,000 random integers, so the grouping is the regular expression and nothing else. The trace shows the two stages: the pre-tokenizer cuts `1234567` into `123`, `456`, `7`, and BPE has nothing left to decide (each piece is one token). `r50k_base` keeps the whole run and lets BPE cut it into `123` `45` `67`, and with commas it still ends `5` `67`: separators do not give every encoding aligned groups.

### Step 3: Every group is one token, and what commas cost

```python
import random

import tiktoken

for name in ("cl100k_base", "o200k_base"):
    enc = tiktoken.get_encoding(name)
    one = sum(1 for n in range(1000) if len(enc.encode(f"{n:03d}")) == 1)
    rng = random.Random(0)
    nums = [rng.randrange(10 ** 6, 10 ** 9) for _ in range(10000)]
    plain = sum(len(enc.encode(str(n))) for n in nums) / len(nums)
    comma = sum(len(enc.encode(f"{n:,}")) for n in nums) / len(nums)
    print(f"{name}: {one} of 1000 strings '000' to '999' are one token; "
          f"10,000 random 7-9 digit integers average {plain:.2f} tokens plain and {comma:.2f} with commas")
```

**Output:**

```text
cl100k_base: 1000 of 1000 strings '000' to '999' are one token; 10,000 random 7-9 digit integers average 3.00 tokens plain and 5.00 with commas
o200k_base: 1000 of 1000 strings '000' to '999' are one token; 10,000 random 7-9 digit integers average 3.00 tokens plain and 5.00 with commas
```

All 1,000 three-digit strings are single tokens in both encodings, which is why each group is exactly one token. Commas align the groups but cost two extra tokens on a 7 to 9 digit number (5 against 3): a trade, not a free fix.

### Change one thing and predict

Take the 20-digit number `12345678901234567890`. Predict how many tokens it is in `cl100k_base`, how many digits the last token holds, and how many tokens `f"{int(text):,}"` (with commas) needs. Run `enc.encode` on both to check.

<details>
<summary>Answer</summary>

7 tokens: `123` `456` `789` `012` `345` `678` `90`, because 20 = 6 x 3 + 2, so the last group has 2 digits. With commas it is 13 tokens: seven digit groups (`12`, `345`, `678`, `901`, `234`, `567`, `890`) and six commas. With commas the *first* group is the short one and every other group has three digits, which is the right-aligned reading a person uses.
</details>

### Step 4: Spaces belong to the next word

```python
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")


def show(text):
    return [enc.decode([t]) for t in enc.encode(text)]


print("the sentence as it is normally written:     ", show("The capital of France is Paris"))
print("a prompt that ends with a space, then Paris:", show("The capital of France is "), "+", show("Paris"))
print()
for w in ["Paris", " Paris", "paris", " paris", "PARIS", " PARIS"]:
    print(f"  {w!r:<9} -> {show(w)}")

# how common are vocabulary entries that start with a space? (entries that are not valid UTF-8 alone are skipped)
starts_space = starts_letter = total = 0
for i in range(enc.n_vocab):
    try:
        text = enc.decode_single_token_bytes(i).decode("utf-8")
    except (KeyError, UnicodeDecodeError):
        continue
    if not text.strip():
        continue
    total += 1
    if text.startswith(" ") and text[1:2].isalpha():
        starts_space += 1
    elif text[:1].isalpha():
        starts_letter += 1
print()
print(f"{total:,} decodable non-blank entries: {starts_space:,} are a space plus a letter ({starts_space / total:.1%}), "
      f"{starts_letter:,} start with a letter ({starts_letter / total:.1%})")
```

**Output:**

```text
the sentence as it is normally written:      ['The', ' capital', ' of', ' France', ' is', ' Paris']
a prompt that ends with a space, then Paris: ['The', ' capital', ' of', ' France', ' is', ' '] + ['Paris']

  'Paris'   -> ['Paris']
  ' Paris'  -> [' Paris']
  'paris'   -> ['par', 'is']
  ' paris'  -> [' paris']
  'PARIS'   -> ['PAR', 'IS']
  ' PARIS'  -> [' PAR', 'IS']

99,047 decodable non-blank entries: 42,605 are a space plus a letter (43.0%), 29,738 start with a letter (30.0%)
```

In ordinary text the space is part of the word that follows (` capital`, ` Paris`). A prompt that ends with a space makes the model see a lone ` ` token and then, if it continues, `Paris` without its space: a sequence the sentence would not normally produce. Of the vocabulary entries that decode on their own, 43.0% are a space followed by a letter and 30.0% start with a letter: the leading space is not an exception but the most common shape of a word token. Case changes the cut as well: `Paris` is one token, `paris` is two (`par` `is`). Whether a given model is sensitive to this is a matter for your own tests; what is measured here is the token sequence.

### Step 5: What the model gets for "strawberry"

```python
import tiktoken

word = "strawberry"
for name in ("cl100k_base", "o200k_base"):
    enc = tiktoken.get_encoding(name)
    print(name)
    for label, text in [("plain", word), ("with a leading space", " " + word),
                        ("hyphens", "-".join(word)), ("spaces", " ".join(word))]:
        ids = enc.encode(text)
        pieces = [enc.decode([t]) for t in ids]
        r_tokens = sum(1 for p in pieces if "r" in p)
        letters = sum(p.count("r") for p in pieces)
        print(f"  {label:<21} {len(ids):>2} token(s), {r_tokens} contain an 'r', {letters} r's in total  {pieces}")
```

**Output:**

```text
cl100k_base
  plain                  3 token(s), 2 contain an 'r', 3 r's in total  ['str', 'aw', 'berry']
  with a leading space   1 token(s), 1 contain an 'r', 3 r's in total  [' strawberry']
  hyphens               10 token(s), 3 contain an 'r', 3 r's in total  ['s', '-t', '-r', '-a', '-w', '-b', '-e', '-r', '-r', '-y']
  spaces                10 token(s), 3 contain an 'r', 3 r's in total  ['s', ' t', ' r', ' a', ' w', ' b', ' e', ' r', ' r', ' y']
o200k_base
  plain                  3 token(s), 2 contain an 'r', 3 r's in total  ['st', 'raw', 'berry']
  with a leading space   1 token(s), 1 contain an 'r', 3 r's in total  [' strawberry']
  hyphens               10 token(s), 3 contain an 'r', 3 r's in total  ['s', '-t', '-r', '-a', '-w', '-b', '-e', '-r', '-r', '-y']
  spaces                10 token(s), 3 contain an 'r', 3 r's in total  ['s', ' t', ' r', ' a', ' w', ' b', ' e', ' r', ' r', ' y']
```

Plain `strawberry` is 3 tokens in both encodings, and only 2 of them contain an `r`: `berry` holds two of the three. Counting the tokens that contain an `r` gives 2, which is the answer people report (whether a particular model counts that way is a hypothesis, not something this run shows). Spelled with hyphens or spaces, each letter is its own token (10 tokens) and the three `r` tokens are visible one by one. Note the extra detail: with a leading space the whole word is one token, ` strawberry`, so the same word is 1 token or 3 depending on a space.

### Stretch

Write a function that left-pads a digit string with zeros to a multiple of three digits (`1234567` becomes `001234567`) and use it to check, for random numbers, that every group is then a three-digit token and the units digit always sits in the last token. Then argue whether padding is safe for money amounts, and what you would do instead. No solution is given.

### What you should have noticed

A tokenizer is two machines in a row: a regular expression that decides where the pieces may end, then BPE inside each piece. Almost every pitfall of this lesson (digit groups, a space glued to the next word, a letter hidden inside a token) is a decision of the first machine or a merge of the second, and you can run both on your own inputs in a few lines. Before you blame a model for a "reasoning" failure, print the tokens it was given.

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

## Key takeaways

- **Where do the digit groups of `cl100k_base` come from?** From the pre-tokenizer's `\p{N}{1,3}` rule, not from BPE: a digit run is cut into groups of up to three from the left, and a hand-written rule matched the real tokens on 5,000 of 5,000 random integers in both `cl100k_base` and `o200k_base`.
- **Which group holds the units digit?** It depends on the length: one digit for 4, 7 and 10 digits, two for 5 and 8, three for 6 and 9; with commas it is always a group of three from 4 digits on.
- **What do thousands separators cost?** Two extra tokens on a 7 to 9 digit number (5 tokens against 3), and they did not help `r50k_base`, where `1,234,567` still ended `5` `67`.
- **Why is every group one token?** All 1,000 strings `000` to `999` are single tokens in both encodings, so BPE adds no further cuts inside a group.
- **How much does a leading space matter?** `Paris` and ` Paris` are different tokens, 43.0% of the decodable vocabulary entries of `cl100k_base` are a space plus a letter, and a prompt ending in a space gives the model a lone ` ` token.
- **What does the model receive for `strawberry`?** 3 tokens (`str` `aw` `berry`, or `st` `raw` `berry`), of which 2 contain an `r`; spelled with hyphens it is 10 tokens and each of the 3 `r`s is visible.

## Glossary: terms in one line

- **pre-tokenization**: the regular-expression step that cuts the text into pieces before BPE runs, so that merges never cross a piece boundary.
- **digit chunking**: cutting a run of digits into groups (up to three, from the left, in `cl100k_base` and `o200k_base`) that do not line up with place value.
- **place value**: the power of ten a digit stands for; digit groups are aligned with it only when the group boundaries fall every three digits from the right.
- **glitch token**: a vocabulary entry that was nearly or entirely absent from the model's training, such as ` SolidGoldMagikarp` in `r50k_base`.
- **leading-space token**: a vocabulary entry that begins with a space, the usual form of a word in the middle of a sentence.
- **canonicalization**: rewriting inputs (numbers, whitespace) into one fixed format before they reach the prompt, so the same value always gives the same tokens.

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
