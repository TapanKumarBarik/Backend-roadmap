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

## Further Reading & Sources

- [RFC 3629: UTF-8, a transformation format of ISO 10646](https://www.rfc-editor.org/rfc/rfc3629) - the byte-sequence table in Section 1 and the rule that decoders must protect against invalid sequences.
- [Rob Pike's account of the design of UTF-8 (hosted by Markus Kuhn)](https://www.cl.cam.ac.uk/~mgk25/ucs/utf-8-history.txt) - who designed it and when.
- [Unicode Standard Annex #29: Text Segmentation](https://www.unicode.org/reports/tr29/) - the rules for grapheme-cluster boundaries mentioned in the fix.

---

## Next

Continue to **[02-why-not-characters-why-not-words](../02-why-not-characters-why-not-words/README.md)** to analyze the mathematical and computational trade-offs that led the AI industry to subword tokenization.
