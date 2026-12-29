# Text Encoding: Bytes, Unicode, and UTF-8

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Text Encoding in GenAI:**
> **Never truncate text by raw byte offset.** In UTF-8, characters consume anywhere from $1$ to $4$ bytes. Slicing a string at an arbitrary byte index can split a 4-byte emoji or non-Latin glyph in half, leaving an invalid byte sequence that strict parsers reject and tolerant decoders turn into the replacement character `U+FFFD`. Always truncate along **valid UTF-8 codepoint boundaries** or grapheme clusters.

---

## 1. Visual Mental Models: The Encoding Stack

Text processing in computer systems occurs across three distinct conceptual layers:

```mermaid
flowchart TD
    subgraph HumanLayer["1. Human Visual Glyphs"]
        Glyph["Character: '🚀' (Rocket Emoji)"]
    end

    subgraph UnicodeLayer["2. Unicode Standard (Abstract Code Points)"]
        CodePoint["Code Point: U+1F680 (Decimal 128,640)"]
    end

    subgraph BinaryLayer["3. UTF-8 Physical Encoding (1 to 4 Bytes on Wire)"]
        Bytes["Byte Sequence: [0xF0, 0x9F, 0x9A, 0x80]<br/>Binary: 11110000 10011111 10011010 10000000"]
    end

    Glyph --> CodePoint --> Bytes
```

### The UTF-8 Variable-Length Bitmask Architecture

UTF-8 was designed by Ken Thompson, with Rob Pike, in September 1992 (Pike's [account](https://www.cl.cam.ac.uk/~mgk25/ucs/utf-8-history.txt)); it is standardized in [RFC 3629](https://www.rfc-editor.org/rfc/rfc3629). It is **self-synchronizing** and 100% backward-compatible with 7-bit ASCII:

```
+----------------+----------------+----------------------------------------------------+
| Byte Length    | Code Point Range| UTF-8 Binary Bit Pattern                           |
+----------------+----------------+----------------------------------------------------+
| 1 Byte (ASCII) | U+0000..U+007F | 0xxxxxxx                                           |
| 2 Bytes        | U+0080..U+07FF | 110xxxxx 10xxxxxx                                  |
| 3 Bytes (CJK)  | U+0800..U+FFFF | 1110xxxx 10xxxxxx 10xxxxxx                         |
| 4 Bytes (Emoji)| U+10000..10FFFF| 11110xxx 10xxxxxx 10xxxxxx 10xxxxxx                |
+----------------+----------------+----------------------------------------------------+
```

- **Leading Byte (`11...`)**: The count of leading `1`s indicates how many total bytes constitute this character.
- **Continuation Bytes (`10xxxxxx`)**: Always begin with the prefix `10`. If a parser starts reading in the middle of a stream, it instantly knows it is inside a multibyte character and seeks forward to the next `0xxxxxxx` or `11xxxxxx` boundary.

---

## 2. Text Representation Comparison Matrix

| Standard | Character Capacity | Wire Encoding Size | ASCII Compatible? | Primary Failure Mode |
| :--- | :--- | :--- | :--- | :--- |
| **ASCII (1963)** | 128 symbols | Fixed 1 Byte (7 bits) | Yes (It *is* ASCII) | Cannot represent accented letters, non-Latin alphabets, or emojis. |
| **Unicode (1991)** | 1,114,112 code points | Abstract standard (Not an encoding) | N/A | Not a wire format; requires an encoding (UTF-8, UTF-16, UTF-32). |
| **UTF-16** | 1.1M code points | Variable 2 or 4 Bytes | **No** (Null bytes in ASCII) | Endianness confusion (BOM required: Big-Endian vs Little-Endian). |
| **UTF-8 (Standard)** | **1.1M code points** | **Variable 1 to 4 Bytes** | **Yes (100% Native)** | Splitting multibyte characters at arbitrary byte offsets. |

---

## 3. Worked Example: Truncating a String in the Middle of an Emoji

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** A feedback form accepts free text. The backend keeps the first 255 *bytes* of each message (the column was sized that way) by slicing the encoded bytes, then decodes or stores the result in a UTF-8 database or JSON document.

**Concrete numbers.** Take a message of 253 ASCII letters followed by one rocket emoji:

- the text is 254 characters, but 253 x 1 byte + 1 x 4 bytes = **257 bytes** in UTF-8;
- cutting at 255 bytes keeps the 253 letters and only the first **2 of the emoji's 4 bytes** (`0xF0 0x9F`);
- those 2 bytes are the start of a character that never finishes, which is not valid UTF-8.

Run in Python, that cut produces exactly this (checked):

```text
UnicodeDecodeError: 'utf-8' codec can't decode bytes in position 253-254: unexpected end of data
```

A tolerant decoder does not fail but silently replaces the fragment with the replacement character `U+FFFD` (`'a\ufffd'` for the last two characters), so the stored text is quietly corrupted. A strict parser rejects it, as `json.loads` does with `invalid continuation byte` when the fragment is followed by the closing quote.

```mermaid
sequenceDiagram
    autonumber
    participant Client as Client
    participant Service as Backend service
    participant Store as UTF-8 store

    Client->>Service: Message of 257 bytes (253 letters + one emoji)
    Note over Service: Slice at byte 255: 2 of the emoji's 4 bytes kept
    Service->>Store: Bytes ending in 0xF0 0x9F
    Store-->>Service: Rejected as invalid UTF-8 (or stored with U+FFFD)
```

### What Went Wrong, and the Fix

- **The flaw**: slicing by raw byte index without checking that the cut falls on a character boundary. A UTF-8 character is 1 to 4 bytes, and the continuation bytes of a character (`10xxxxxx`) mean nothing on their own.
- **The fix**:
  1. Look at the first byte you are about to drop: while it is a continuation byte (`(b & 0xC0) == 0x80`), move the cut back. The program in Section 4 does exactly this.
  2. Test it with a fuzz: random strings, every possible cut, assert the result is valid, within the limit, and the longest whole-character prefix that fits (Section 4 runs 31,869 such cases).
  3. If users can see the text, consider cutting at grapheme-cluster boundaries too: a family emoji is several code points joined by zero-width joiners, and a code-point-safe cut can still separate them.

---

## 4. Runnable Python Example: Safe UTF-8 Truncator

The program below uses only the standard library, so the Run button on it runs it in your browser. The output shown was produced by running it.

### Python (`safe_utf8_truncator.py`)

```python
import random


def truncate_utf8_bytes(text: str, max_bytes: int) -> str:
    """Truncate text to at most max_bytes of UTF-8 without splitting a character."""
    encoded = text.encode("utf-8")
    if len(encoded) <= max_bytes:
        return text

    # The cut falls just before encoded[max_bytes]. If that byte is a continuation
    # byte (bit pattern 10xxxxxx), the cut is inside a character: move it back to the
    # character's first byte. A lead byte or an ASCII byte there means the cut is clean.
    cut = max_bytes
    while cut > 0 and (encoded[cut] & 0xC0) == 0x80:
        cut -= 1
    return encoded[:cut].decode("utf-8")


if __name__ == "__main__":
    test_string = "Hello World 🚀🔥"
    print("=== SAFE UTF-8 TRUNCATION TEST ===")
    print("Original String:      ", test_string)
    print("Original Byte Length: ", len(test_string.encode("utf-8")))

    # "Hello World " is 12 bytes; the rocket is bytes 12-15; the flame is bytes 16-19.
    for cut in [11, 12, 13, 14, 15, 16, 17, 19, 20]:
        safe_cut = truncate_utf8_bytes(test_string, cut)
        print(f"Max Bytes: {cut:2d} -> Result: '{safe_cut}' (Actual Bytes: {len(safe_cut.encode('utf-8'))})")

    # Fuzz it: for 2,000 random strings and every cut, the result must be valid,
    # within the limit, and the longest prefix of whole characters that fits.
    random.seed(7)
    alphabet = ["a", "Z", " ", "é", "字", "🚀", "🔥", "ñ", "₹"]
    checked = 0
    for _ in range(2000):
        s = "".join(random.choice(alphabet) for _ in range(random.randint(0, 12)))
        for limit in range(len(s.encode("utf-8")) + 2):
            out = truncate_utf8_bytes(s, limit)
            assert len(out.encode("utf-8")) <= limit
            expected = max((s[:i] for i in range(len(s) + 1) if len(s[:i].encode("utf-8")) <= limit), key=len)
            assert out == expected, (s, limit, out, expected)
            checked += 1
    print(f"Fuzz: {checked} (string, limit) pairs checked, 0 wrong")
```

**Output:**

```text
=== SAFE UTF-8 TRUNCATION TEST ===
Original String:       Hello World 🚀🔥
Original Byte Length:  20
Max Bytes: 11 -> Result: 'Hello World' (Actual Bytes: 11)
Max Bytes: 12 -> Result: 'Hello World ' (Actual Bytes: 12)
Max Bytes: 13 -> Result: 'Hello World ' (Actual Bytes: 12)
Max Bytes: 14 -> Result: 'Hello World ' (Actual Bytes: 12)
Max Bytes: 15 -> Result: 'Hello World ' (Actual Bytes: 12)
Max Bytes: 16 -> Result: 'Hello World 🚀' (Actual Bytes: 16)
Max Bytes: 17 -> Result: 'Hello World 🚀' (Actual Bytes: 16)
Max Bytes: 19 -> Result: 'Hello World 🚀' (Actual Bytes: 16)
Max Bytes: 20 -> Result: 'Hello World 🚀🔥' (Actual Bytes: 20)
Fuzz: 31869 (string, limit) pairs checked, 0 wrong
```

Note the result for `Max Bytes: 13` to `15`: the rocket needs all 4 of its bytes (12 to 15), so any cut inside it falls back to the byte before the emoji.

---

## 5. Practical CLI Workflows: Inspecting UTF-8 Bytes in the Terminal

Observe how common characters decompose into bytes in your terminal:

```bash
python -c "
def analyze(c):
    b = c.encode('utf-8')
    hex_str = ' '.join([f'0x{byte:02X}' for byte in b])
    bin_str = ' '.join([f'{byte:08b}' for byte in b])
    print(f'{c:<4} | Codepoint: {ord(c):<8X} | Bytes: {len(b)} | Hex: {hex_str:<18} | Binary: {bin_str}')

print('Char | Codepoint | Bytes | Hex Representation | Binary Bitmask')
print('-' * 75)
analyze('A')
analyze('é')
analyze('字')
analyze('🚀')
"
```

**Expected Output:**
```
Char | Codepoint | Bytes | Hex Representation | Binary Bitmask
---------------------------------------------------------------------------
A    | Codepoint: 41       | Bytes: 1 | Hex: 0x41               | Binary: 01000001
é    | Codepoint: E9       | Bytes: 2 | Hex: 0xC3 0xA9          | Binary: 11000011 10101001
字    | Codepoint: 5B57     | Bytes: 3 | Hex: 0xE5 0xAD 0x97     | Binary: 11100101 10101101 10010111
🚀    | Codepoint: 1F680    | Bytes: 4 | Hex: 0xF0 0x9F 0x9A 0x80 | Binary: 11110000 10011111 10011010 10000000
```

Notice how the binary prefixes strictly obey the UTF-8 specification: `0...`, `110...`, `1110...`, and `11110...`!

---

## Going deeper: encode a character by hand, and what a strict decoder refuses

The bit table in Section 1 is a recipe you can follow with a pencil. Take the rocket, code point `0x1F680`.

1. It is above `0xFFFF`, so it needs the 4-byte pattern `11110xxx 10xxxxxx 10xxxxxx 10xxxxxx`, which has 3 + 6 + 6 + 6 = 21 payload bits.
2. Write the code point in 21 bits: `0x1F680` is `000 011111 011010 000000`.
3. Drop the groups into the pattern: `11110` + `000`, `10` + `011111`, `10` + `011010`, `10` + `000000`.
4. Read the bytes: `11110000 10011111 10011010 10000000`, which is `F0 9F 9A 80`, the same four bytes the lesson printed for the rocket.

Nothing in that recipe needs a lookup table, which is why every language can implement it in a few lines, and why the lab below can check a hand-written encoder against Python for every code point.

A decoder is not allowed to accept just anything that looks like the pattern. [RFC 3629](https://www.rfc-editor.org/rfc/rfc3629) requires decoders to refuse overlong forms (the same code point written with more bytes than it needs) and the surrogate range `U+D800` to `U+DFFF`, which are not characters. Python's strict decoder does refuse them:

```python
# Invalid UTF-8 that a strict decoder refuses
tests = {
    "overlong NUL (C0 80)": bytes([0xC0, 0x80]),
    "lone continuation (80)": bytes([0x80]),
    "truncated rocket (F0 9F)": bytes([0xF0, 0x9F]),
    "encoded surrogate (ED A0 80)": bytes([0xED, 0xA0, 0x80]),
}
for name, raw in tests.items():
    try:
        raw.decode("utf-8")
        print(f"{name:30} decoded")
    except UnicodeDecodeError as e:
        print(f"{name:30} rejected: {e.reason}")
try:
    chr(0xD800).encode("utf-8")
except UnicodeEncodeError as e:
    print(f"{'chr(0xD800).encode':30} rejected: {e.reason}")
```

**Output:**

```text
overlong NUL (C0 80)           rejected: invalid start byte
lone continuation (80)         rejected: invalid start byte
truncated rocket (F0 9F)       rejected: unexpected end of data
encoded surrogate (ED A0 80)   rejected: invalid continuation byte
chr(0xD800).encode             rejected: surrogates not allowed
```

This is the other half of the truncation bug: a cut character is not "a bit wrong", it is invalid input, and a strict parser will say so. A tolerant decoder (`errors="replace"`) hides the damage, which is worse for a data pipeline than an exception.

### Where UTF-8 meets the tokenizer: a token can end inside a character

Everything above matters for GenAI because modern tokenizers work on exactly these bytes. A byte-level BPE tokenizer (lesson 04 builds one) first turns the text into UTF-8 bytes, then merges frequent byte sequences into tokens. A merge knows nothing about character boundaries, so a token is a run of bytes that may start or stop in the middle of a character.

```mermaid
flowchart TD
    A["Text: code points"] --> B["UTF-8 bytes"]
    B --> C["Merges over bytes"]
    C --> D["Token ids"]
    D -- "id to its bytes" --> E["Join the bytes"]
    E --> F["UTF-8 decode"]
```

The tokenizer only guarantees the round trip over the whole sequence: join the bytes of all the ids and the UTF-8 decode gives the text back. It does not guarantee that each token decodes on its own. Here is what three real vocabularies do with the strings from the lab (`tiktoken` 0.14.0, run for this lesson; the vocabulary files are downloaded by `tiktoken` from OpenAI's public blob storage on first use, no key involved):

```python
import tiktoken

samples = {
    "hello": "hello",
    "rocket": chr(0x1F680),
    "CJK character": chr(0x5B57),
    "e + combining acute": "e" + chr(0x301),
    "flag of India": chr(0x1F1EE) + chr(0x1F1F3),
    "family of three": chr(0x1F468) + chr(0x200D) + chr(0x1F469) + chr(0x200D) + chr(0x1F467),
}
print("tiktoken", tiktoken.__version__)
print(f"{'text':22} {'bytes':>5} {'gpt2':>5} {'cl100k':>6} {'o200k':>5}")
encs = {n: tiktoken.get_encoding(n) for n in ("gpt2", "cl100k_base", "o200k_base")}
for name, s in samples.items():
    row = [len(s.encode("utf-8"))] + [len(e.encode(s)) for e in encs.values()]
    print(f"{name:22} {row[0]:>5} {row[1]:>5} {row[2]:>6} {row[3]:>5}")

enc = encs["cl100k_base"]
ids = enc.encode(samples["rocket"])
print("cl100k_base rocket ids:", ids)
for i in ids:
    raw = enc.decode_single_token_bytes(i)
    try:
        raw.decode("utf-8")
        ok = "yes"
    except UnicodeDecodeError:
        ok = "no"
    print(f"  id {i:>5} = {raw!r:14} valid UTF-8 alone: {ok}")
print("decode(first id only):", ascii(enc.decode(ids[:1])))
print("decode(all ids):      ", ascii(enc.decode(ids)))
o = encs["o200k_base"].encode(samples["rocket"])
print("o200k_base rocket ids:", o, "->", [encs["o200k_base"].decode_single_token_bytes(i) for i in o])
```

**Output (tiktoken 0.14.0, this machine):**

```text
tiktoken 0.14.0
text                   bytes  gpt2 cl100k o200k
hello                      5     1      1     1
rocket                     4     3      3     2
CJK character              3     2      1     1
e + combining acute        3     3      2     2
flag of India              8     6      6     4
family of three           18    10     13     8
cl100k_base rocket ids: [9468, 248, 222]
  id  9468 = b'\xf0\x9f'    valid UTF-8 alone: no
  id   248 = b'\x9a'        valid UTF-8 alone: no
  id   222 = b'\x80'        valid UTF-8 alone: no
decode(first id only): '\ufffd'
decode(all ids):       '\U0001f680'
o200k_base rocket ids: [112927, 222] -> [b'\xf0\x9f\x9a', b'\x80']
```

Read it row by row. The four bytes of the rocket become three tokens in `gpt2` and `cl100k_base` (`F0 9F`, `9A`, `80`) and two in `o200k_base` (`F0 9F 9A`, `80`). None of those pieces is valid UTF-8 by itself, because a rocket needs all four bytes; the vocabulary simply had no merge that produced the whole character. Decoding only the first id returns `U+FFFD`, decoding all three returns the rocket. The same table shows why the byte view is useful: the CJK character costs 2 tokens in `gpt2` but 1 in the later two, and the cost of a character in tokens depends on the vocabulary and the script, not on its Unicode category.

The GPT-2 tokenizer in the `transformers` library prints these byte strings differently, which confuses people the first time. It maps each of the 256 byte values to a printable character so the vocabulary can be a text file (`transformers` 5.27.1, `tokenizers` 0.23.3):

```python
from transformers import AutoTokenizer

tok = AutoTokenizer.from_pretrained("gpt2")
for text in ["hello world", "é", "🚀"]:
    ids = tok(text)["input_ids"]
    print(f"{text!r:14} ids={ids} tokens={tok.convert_ids_to_tokens(ids)}")

def bytes_to_unicode():
    """The GPT-2 reference table: every byte gets a printable stand-in character."""
    bs = list(range(ord("!"), ord("~") + 1)) + list(range(0xA1, 0xAD)) + list(range(0xAE, 0x100))
    cs = bs[:]
    n = 0
    for b in range(256):
        if b not in bs:
            bs.append(b)
            cs.append(256 + n)
            n += 1
    return dict(zip(bs, map(chr, cs)))

table = bytes_to_unicode()
print("table size:", len(table), "distinct stand-ins:", len(set(table.values())))
for b in (0x20, 0x0A, 0x41, 0x80, 0x9A, 0x9F, 0xF0):
    print(f"byte 0x{b:02X} -> {table[b]!r} (U+{ord(table[b]):04X})")
rocket = "".join(table[b] for b in "🚀".encode("utf-8"))
print("rocket bytes as stand-ins:", rocket, "| same as the tokenizer's tokens:",
      rocket == "".join(tok.convert_ids_to_tokens(tok("🚀")["input_ids"])))
```

**Output:**

```text
'hello world'  ids=[31373, 995] tokens=['hello', 'Ġworld']
'é'            ids=[2634] tokens=['Ã©']
'🚀'            ids=[8582, 248, 222] tokens=['ðŁ', 'ļ', 'Ģ']
table size: 256 distinct stand-ins: 256
byte 0x20 -> 'Ġ' (U+0120)
byte 0x0A -> 'Ċ' (U+010A)
byte 0x41 -> 'A' (U+0041)
byte 0x80 -> 'Ģ' (U+0122)
byte 0x9A -> 'ļ' (U+013C)
byte 0x9F -> 'Ł' (U+0141)
byte 0xF0 -> 'ð' (U+00F0)
rocket bytes as stand-ins: ðŁļĢ | same as the tokenizer's tokens: True
```

So the odd `Ġ` in `Ġworld` is the stand-in for the space byte `0x20`, and `Ã©` is not a mis-decoded `é`: it is the two bytes `C3 A9` shown through the table. Printable ASCII keeps its own character, and the bytes that are control characters or unprintable in Latin-1 are moved to code points from `U+0100` upward. The table is a display convention for the vocabulary file; it has nothing to do with the model, which only sees ids.

This has a direct consequence for anything that streams tokens to a user. A client that decodes each arriving token separately will print garbage whenever a character is split across tokens, while a client that keeps decoder state shows the character as soon as its last byte arrives. Both are shown below on the string `ship it 🚀🚀 now`, followed by a count of how often a token is not valid UTF-8 on its own in four small samples (the Hindi and Chinese sentences are written for this lesson):

```python
import codecs
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")
text = "ship it 🚀🚀 now"
ids = enc.encode(text)
pieces = [enc.decode_single_token_bytes(i) for i in ids]
print("tokens:", len(ids))
print("pieces:", pieces)

naive = "".join(enc.decode([i]) for i in ids)
inc = codecs.getincrementaldecoder("utf-8")()
chunks = [inc.decode(p) for p in pieces] + [inc.decode(b"", final=True)]
print("per-token decode  :", ascii(naive))
print("incremental decode:", ascii("".join(chunks)))
print("chunks shown to the user:", [ascii(c) for c in chunks])

samples = {
    "English": "The quick brown fox jumps over the lazy dog near the river bank.",
    "Hindi": "भारत एक बड़ा देश है। यहाँ कई भाषाएँ बोली जाती हैं।",
    "Chinese": "我们今天在学习分词器如何处理字节",
    "emoji": "🚀🚀🚀🔥🔥🔥🧡🧡🧡",
}
for name in ("cl100k_base", "o200k_base"):
    e = tiktoken.get_encoding(name)
    print()
    print(name)
    print(f"{'sample':8} {'chars':>5} {'bytes':>5} {'tokens':>6} {'not valid alone':>15}")
    for label, s in samples.items():
        tids = e.encode(s)
        bad = 0
        for i in tids:
            try:
                e.decode_single_token_bytes(i).decode("utf-8")
            except UnicodeDecodeError:
                bad += 1
        print(f"{label:8} {len(s):>5} {len(s.encode()):>5} {len(tids):>6} {bad:>15}")
```

**Output:**

```text
tokens: 9
pieces: [b'ship', b' it', b' \xf0\x9f', b'\x9a', b'\x80', b'\xf0\x9f', b'\x9a', b'\x80', b' now']
per-token decode  : 'ship it \ufffd\ufffd\ufffd\ufffd\ufffd\ufffd now'
incremental decode: 'ship it \U0001f680\U0001f680 now'
chunks shown to the user: ["'ship'", "' it'", "' '", "''", "'\\U0001f680'", "''", "''", "'\\U0001f680'", "' now'", "''"]

cl100k_base
sample   chars bytes tokens not valid alone
English     64    64     14               0
Hindi       50   130     56              44
Chinese     16    48     16               4
emoji        9    36     27              27

o200k_base
sample   chars bytes tokens not valid alone
English     64    64     14               0
Hindi       50   130     15               0
Chinese     16    48     11               0
emoji        9    36     18              15
```

Three things stand out. First, the per-token decoder printed six replacement characters for two rockets and lost both emoji, while the incremental decoder printed nothing for the two fragments (`''`) and the full rocket on the third byte, which is how a chat UI should behave. Second, English never splits a character, because ASCII is one byte and every merge of ASCII bytes is valid text. Third, the split rate depends on the vocabulary and the script: with `cl100k_base`, 44 of the 56 tokens of the Hindi sentence are fragments (each Devanagari letter is 3 bytes and the vocabulary covers few of them), while `o200k_base` has 15 tokens for the same sentence and none is a fragment. These are four short samples, one run, so read them as an illustration of the mechanism, not as a ranking of tokenizers; lesson 14 measures scripts properly.

The practical rule follows from the diagram: never treat a single token as a string. Convert ids to bytes, join, and decode with a stateful decoder, or decode the whole sequence at the end.

---

## Hands-on lab: write the encoder, get lost in a byte stream, count three lengths

**Goal.** By the end you will have written a UTF-8 encoder from the bit table and proved it right for all 1,112,064 code points, watched a decoder recover after landing in the middle of a character, measured how many "lengths" a string has, and found a one-character bug in a truncator.

**Setup.** Everything here is standard-library Python, so every block has a Run button. Nothing needs installing.

### Step 1: The encoder from the bit table

```python
def utf8_encode(cp):
    """Pack one code point into UTF-8 by hand (surrogates excluded)."""
    if cp < 0x80:
        return bytes([cp])
    if cp < 0x800:
        return bytes([0xC0 | cp >> 6, 0x80 | cp & 0x3F])
    if cp < 0x10000:
        return bytes([0xE0 | cp >> 12, 0x80 | (cp >> 6) & 0x3F, 0x80 | cp & 0x3F])
    return bytes([0xF0 | cp >> 18, 0x80 | (cp >> 12) & 0x3F,
                  0x80 | (cp >> 6) & 0x3F, 0x80 | cp & 0x3F])


for ch in ["A", "é", "字", "🚀"]:
    b = utf8_encode(ord(ch))
    print(f"U+{ord(ch):04X} -> {len(b)} byte(s): " + " ".join(f"{x:08b}" for x in b))

checked = 0
for cp in range(0x110000):
    if 0xD800 <= cp <= 0xDFFF:      # surrogates are not characters
        continue
    assert utf8_encode(cp) == chr(cp).encode("utf-8"), hex(cp)
    checked += 1
print("hand-written encoder agrees with Python for", checked, "code points")
```

**Output:**

```text
U+0041 -> 1 byte(s): 01000001
U+00E9 -> 2 byte(s): 11000011 10101001
U+5B57 -> 3 byte(s): 11100101 10101101 10010111
U+1F680 -> 4 byte(s): 11110000 10011111 10011010 10000000
hand-written encoder agrees with Python for 1112064 code points
```

The four printed patterns are exactly the four rows of the table: `0xxxxxxx`, `110xxxxx 10xxxxxx`, and so on. The loop is the proof: one assertion per code point, 1,112,064 of them (1,114,112 code points minus the 2,048 surrogates).

### Step 2: Land in the middle of a character

A reader that joins a stream late, or a cut that falls inside a character, starts on a continuation byte. Decode the same seven bytes from every starting point.

```python
data = "A🚀é".encode("utf-8")
print("bytes:", list(data))
print("kinds:", ["lead" if b & 0xC0 != 0x80 else "cont" for b in data])
print()
for start in range(len(data)):
    print(f"decode from byte {start}:", repr(data[start:].decode("utf-8", errors="replace")))


def next_boundary(buf, i):
    """First index at or after i that is not a continuation byte (10xxxxxx)."""
    while i < len(buf) and buf[i] & 0xC0 == 0x80:
        i += 1
    return i


print()
print("a reader dropped into byte 2 resyncs at byte", next_boundary(data, 2))
print("decoding from there:", repr(data[next_boundary(data, 2):].decode("utf-8")))
```

**Output:**

```text
bytes: [65, 240, 159, 154, 128, 195, 169]
kinds: ['lead', 'lead', 'cont', 'cont', 'cont', 'lead', 'cont']

decode from byte 0: 'A🚀é'
decode from byte 1: '🚀é'
decode from byte 2: '���é'
decode from byte 3: '��é'
decode from byte 4: '�é'
decode from byte 5: 'é'
decode from byte 6: '�'

a reader dropped into byte 2 resyncs at byte 5
decoding from there: 'é'
```

Starting at byte 2, 3 or 4 gives one replacement character per orphaned continuation byte (`���`, `��`, `�`), then the next whole character decodes cleanly. That is the self-synchronizing property from Section 1: after at most three bytes the decoder is back on a boundary, and `next_boundary` finds it without decoding anything. Starting at byte 6 is the case of a truncated `é`: its second byte alone is only a continuation byte.

### Step 3: Three lengths, and an `é` that is two strings

```python
import unicodedata


def text(*code_points):
    """Build a string from code point numbers, so nothing invisible hides in the source."""
    return "".join(chr(c) for c in code_points)


samples = {
    "A": text(0x41),
    "e acute (one code point)": text(0xE9),
    "e + combining acute": text(0x65, 0x301),
    "CJK": text(0x5B57),
    "rocket": text(0x1F680),
    "flag of India": text(0x1F1EE, 0x1F1F3),
    "family of three": text(0x1F468, 0x200D, 0x1F469, 0x200D, 0x1F467),
}
print(f"{'sample':28} {'code points':>11} {'utf-8 bytes':>11} {'utf-16 units':>12}")
for name, s in samples.items():
    print(f"{name:28} {len(s):>11} {len(s.encode('utf-8')):>11} {len(s.encode('utf-16-le')) // 2:>12}")

a, b = samples["e acute (one code point)"], samples["e + combining acute"]
print()
print("they look the same, but a == b is", a == b)
print("after NFC normalisation they are equal:", unicodedata.normalize("NFC", b) == a)
```

**Output:**

```text
sample                       code points utf-8 bytes utf-16 units
A                                      1           1            1
e acute (one code point)               1           2            1
e + combining acute                    2           3            2
CJK                                    1           3            1
rocket                                 1           4            2
flag of India                          2           8            4
family of three                        5          18            8

they look the same, but a == b is False
after NFC normalisation they are equal: True
```

Read the table by column. The rocket is 1 code point, 4 bytes and 2 UTF-16 units. The flag is 2 code points (two regional-indicator letters that draw one flag) and 8 bytes. The family emoji is 5 code points (three people joined by two zero-width joiners) and 18 bytes, although you see one glyph. The two spellings of `é` print identically, have different lengths and compare unequal until they are normalised. A tokenizer sees bytes, so it sees these as different inputs unless the text is normalised first.

### Step 4: Find the bug

The second function below differs from the safe truncator by one character. Predict what it does at a limit of 13 and at a limit of 16 before you run it.

```python
def truncate_utf8_bytes(text, max_bytes):
    encoded = text.encode("utf-8")
    if len(encoded) <= max_bytes:
        return text
    cut = max_bytes
    while cut > 0 and (encoded[cut] & 0xC0) == 0x80:
        cut -= 1
    return encoded[:cut].decode("utf-8")


def truncate_buggy(text, max_bytes):
    encoded = text.encode("utf-8")
    if len(encoded) <= max_bytes:
        return text
    cut = max_bytes
    while cut > 0 and (encoded[cut - 1] & 0xC0) == 0x80:   # looks at the byte BEFORE the cut
        cut -= 1
    return encoded[:cut].decode("utf-8")


s = "Hello World 🚀🔥"            # the rocket is bytes 12-15, the flame 16-19
for limit in (13, 16):
    good = truncate_utf8_bytes(s, limit)
    try:
        bad = repr(truncate_buggy(s, limit))
    except UnicodeDecodeError as e:
        bad = "UnicodeDecodeError: " + e.reason
    print(f"limit {limit}: correct -> {good!r:16} buggy -> {bad}")

family = chr(0x1F468) + chr(0x200D) + chr(0x1F469) + chr(0x200D) + chr(0x1F467)
cut = truncate_utf8_bytes(family, 12)
print()
print("family emoji is", len(family.encode("utf-8")), "bytes; a 12-byte limit keeps", len(cut), "code points:",
      [hex(ord(c)) for c in cut])
```

**Output:**

```text
limit 13: correct -> 'Hello World '   buggy -> UnicodeDecodeError: unexpected end of data
limit 16: correct -> 'Hello World 🚀'  buggy -> UnicodeDecodeError: unexpected end of data

family emoji is 18 bytes; a 12-byte limit keeps 3 code points: ['0x1f468', '0x200d', '0x1f469']
```

<details>
<summary>Answer</summary>

The buggy loop looks at `encoded[cut - 1]`, the last byte it keeps, instead of `encoded[cut]`, the first byte it drops. The test is then about the wrong byte: at limit 13 the kept byte `0xF0` is a lead byte, so the loop stops at once and keeps a lone `0xF0` (an incomplete character, so the decode fails). At limit 16 the kept byte is the rocket's last byte, so the loop walks back through the continuation bytes but stops on the rocket's lead byte instead of before it, again leaving a half character. The correct rule inspects the byte at the cut: if it is a continuation byte, the cut is inside a character.
</details>

The last lines of the output show a limit that is safe at the code-point level and still wrong for a reader. A 12-byte cut of the family emoji keeps the man, the joiner and the woman, which is valid UTF-8 but no longer the family. If people read the text, a cut on a grapheme boundary (Unicode Annex 29) is the next step.

### Change one thing and predict

In Step 2, replace `"A🚀é"` with `"é🚀"` and decode from every start. **Before you run it**, write down which start positions give a clean decode and which give replacement characters.

<details>
<summary>Answer</summary>

The bytes are `C3 A9 F0 9F 9A 80`. Start 0 decodes both characters and start 2 decodes the rocket. Start 1 begins on `A9`, a continuation byte, so it gives one `�` and then the rocket. Starts 3, 4 and 5 begin on rocket continuation bytes and give 3, 2 and 1 replacement characters (the rocket's lead byte `F0` is dropped, so the rocket itself is lost). A clean decode needs a start on a lead byte; every other start costs the character it landed in.
</details>

### Stretch

Extend `utf8_encode` to raise `ValueError` for a surrogate or for a value above `0x10FFFF`, then write the matching `utf8_decode` for one character that rejects an overlong form such as `C0 80`. No solution is given: compare your decoder with `bytes.decode` on every 2-byte pair.

### What you should have noticed

UTF-8 is a small, regular bit-packing scheme, not a mystery: the lead byte says how long the character is and every continuation byte starts with `10`. That regularity is what makes it self-synchronizing, and it is also why a cut in the wrong place is detectable, but only if somebody checks. A string has at least three lengths (code points, UTF-8 bytes, UTF-16 units), and the one that matters is whichever your limit counts.

---

## 6. Operational Validation Checkpoints

Confirm your mastery of text encoding and byte mechanics.

<details>
<summary><b>Checkpoint 1: What is a Unicode Surrogate Pair, and why does UTF-8 avoid them?</b></summary>

**Analysis:**
- **Surrogate Pairs (UTF-16):** UTF-16 uses 16-bit code units. Because 16 bits can only represent $65,536$ characters, characters outside the Basic Multilingual Plane (like emojis and rare Han glyphs) must be encoded as a pair of two 16-bit words called **Surrogate Pairs** ($0xD800 - 0xDFFF$).
- **UTF-8 Superiority:** UTF-8 is a clean 1-to-4 byte stream that directly maps all 1.1 million code points without requiring artificial surrogate pairs or byte-order marks (BOM).
</details>

<details>
<summary><b>Checkpoint 2: Why did early tokenizers suffer from Out-Of-Vocabulary (OOV) errors while Byte-Level BPE tokenizers do not?</b></summary>

**The Byte-Level Solution:**
- **Character-Based Tokenizers:** Built their vocabulary from recognized Unicode characters. If an input contained an unlisted character (e.g. a newly released emoji or an ancient Egyptian hieroglyph), the tokenizer failed and emitted `<UNK>`.
- **Byte-Level BPE (BBPE):** Operates on the **256 base byte values** ($0x00$ to $0xFF$) of UTF-8. Because *every* string in digital computing is fundamentally a sequence of bytes, BBPE can represent any arbitrary text, binary file, or novel emoji with zero unknown tokens.
</details>

<details>
<summary><b>Checkpoint 3: Explain why the "length" of the string `"🚀"` is 1, 2 or 4 depending on what you count.</b></summary>

**Language Runtime Differences** (the Python figure is checked; the others follow from each language's string model):
- **UTF-8 bytes (4):** `len("🚀".encode("utf-8")) == 4`. This is what a database column limit or an HTTP body limit counts. Languages that store strings as bytes, such as Go, report this number for `len()`.
- **UTF-16 code units (2):** `len("🚀".encode("utf-16-le")) // 2 == 2`. The rocket is outside the Basic Multilingual Plane, so UTF-16 needs a surrogate pair. JavaScript's `.length` counts these units.
- **Code points (1):** Python's `len("🚀") == 1`.
Know which of the three your limit counts before you enforce an API payload limit or a token budget.
</details>

---

## Key takeaways

- **How many bytes is the rocket emoji, and what are they?** Four, `F0 9F 9A 80`, packing the 21 payload bits of code point `U+1F680` into the 4-byte pattern `11110xxx 10xxxxxx 10xxxxxx 10xxxxxx`.
- **How can one glyph have several lengths?** The family emoji is 5 code points, 18 UTF-8 bytes and 8 UTF-16 units, so a limit must say which of the three it counts.
- **What happens if you cut UTF-8 by raw byte offset?** A cut inside a character leaves an invalid fragment: a strict decoder raises `unexpected end of data`, a tolerant one stores `U+FFFD`.
- **How do you cut safely at a byte limit?** Look at the byte at the cut and, while it is a continuation byte (`b & 0xC0 == 0x80`), move the cut back; the fuzz test checked 31,869 cases with none wrong.
- **How does a decoder recover after landing mid-character?** Continuation bytes start with `10`, so it skips them: dropped into byte 2 of `A🚀é` it resyncs at byte 5.
- **Is `é` always one code point?** No: the single code point `U+00E9` and `e` plus a combining acute (2 code points, 3 bytes) look identical but compare unequal until NFC normalisation.
- **Does one token always decode to text on its own?** No: in `cl100k_base` the rocket is three tokens (`F0 9F`, `9A`, `80`), none valid UTF-8 alone, so a streaming client must keep decoder state instead of decoding token by token.

## Glossary: terms in one line

- **code point**: a number from `U+0000` to `U+10FFFF` that Unicode assigns to a character; there are 1,114,112 of them.
- **UTF-8**: the encoding that writes each code point as 1 to 4 bytes and is byte-for-byte compatible with ASCII.
- **continuation byte**: a UTF-8 byte of the form `10xxxxxx`, which can only appear inside a character, never start one.
- **grapheme cluster**: what a reader sees as one character, which can be several code points (a flag is 2, a family emoji is 5).
- **NFC normalisation**: rewriting text so equivalent spellings, such as `e` plus a combining accent and the single `é`, become the same string.
- **byte-level token**: a vocabulary entry that is a run of bytes, which may start or stop inside a character, so it need not be valid UTF-8 by itself.

---

## Further Reading & Sources

- [RFC 3629: UTF-8, a transformation format of ISO 10646](https://www.rfc-editor.org/rfc/rfc3629) - the byte-sequence table in Section 1 and the rule that decoders must protect against invalid sequences.
- [Rob Pike's account of the design of UTF-8 (hosted by Markus Kuhn)](https://www.cl.cam.ac.uk/~mgk25/ucs/utf-8-history.txt) - who designed it and when.
- [Unicode Standard Annex #29: Text Segmentation](https://www.unicode.org/reports/tr29/) - the rules for grapheme-cluster boundaries mentioned in the fix.

---

## Next

Continue to **[02-why-not-characters-why-not-words](../02-why-not-characters-why-not-words/README.md)** to analyze the mathematical and computational trade-offs that led the AI industry to subword tokenization.
